"""Exercise the shipped WebGL page with standard Gamepad API snapshots."""
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

BASE = os.environ.get('PARK_URL', 'http://127.0.0.1:8791').rstrip('/')
DRIVER = """() => {
  const buttons = () => Array.from({length:17}, () => ({pressed:false, touched:false, value:0}));
  const slots = [null, null];
  Object.defineProperty(navigator, 'getGamepads', {value: () => slots.slice()});
  window.testPad = async ({connect, disconnect, axes, button, down}) => {
    if (connect) slots[1] = {id:'Virtual standard controller', index:1, connected:true,
      mapping:'standard', axes:[0,0,0,0], buttons:buttons()};
    if (axes) slots[1].axes = axes;
    if (button != null) slots[1].buttons[button] = {pressed:down, touched:down, value:Number(down)};
    if (disconnect) slots[1] = null;
    for (let i=0; i<2; i++) await new Promise(requestAnimationFrame);
  };
}"""


def update(page, **sample):
    page.evaluate('sample => testPad(sample)', sample)


def tap(page, button):
    update(page, button=button, down=True)
    update(page, button=button, down=False)


def select_control(page, selector, direction=13):
    for _ in range(55):
        if page.locator(selector).evaluate('e => e === document.activeElement'):
            return
        tap(page, direction)
    raise AssertionError(f'Cannot reach {selector} with the D-pad')


def open_park(page, extra=''):
    page.goto(f'{BASE}/park.html?outingtest=1&grain=0&sound=0{extra}')
    page.wait_for_function("window.__outing && __stats.car && !document.querySelector('#walk').disabled",
                           timeout=120_000)


def gl_ok(page):
    assert page.evaluate("""() => { const gl = document.querySelector('#c').getContext('webgl2');
      return !gl.isContextLost() && !gl.getError() && !__stats.streaming.failures; }""")


def play(page):
    open_park(page)
    update(page, connect=True, button=0, down=True)
    expect(page.locator('#padMenuHint')).to_be_visible()
    assert page.evaluate('__game.mode') == 'menu'
    update(page, button=0, down=False)
    select_control(page, '[data-menu-view="controls"]', 12)
    tap(page, 0)
    expect(page.locator('#menuControls')).to_be_visible()
    screenshot = os.environ.get('PARK_GAMEPAD_SCREENSHOT')
    if screenshot:
        Path(screenshot).parent.mkdir(parents=True, exist_ok=True)
        help_section = page.locator('#menuControls')
        help_section.locator('h3').first.scroll_into_view_if_needed()
        help_section.locator('dl').first.screenshot(path=screenshot)
    tap(page, 1)
    select_control(page, '[data-menu-view="settings"]', 15)
    tap(page, 0)
    select_control(page, '#pix')
    page_value = page.locator('#pix').input_value()
    tap(page, 14 if page_value == '6' else 15)
    assert page.locator('#pix').input_value() != page_value
    tap(page, 1)
    select_control(page, '#walk')
    tap(page, 0)
    assert page.evaluate('__game.mode') == 'walk'

    initial = page.evaluate('__car.odo')
    update(page, axes=[.08, -.06, .08, .06])
    assert abs(page.evaluate('__car.odo') - initial) < .001
    angle = page.evaluate('__cam.orbit')
    update(page, axes=[0, -.59, .8, .2])
    page.wait_for_function('odo => __car.odo > odo + .25', arg=initial)
    assert .2 < page.evaluate('__car.v') < 2
    assert page.evaluate('__cam.orbit') > angle
    update(page, axes=[0, -1, 0, 0], button=10, down=True)
    page.wait_for_function('__outing.state.sprinting')
    tap(page, 9)
    expect(page.locator('#title')).to_have_text('Пауза')
    update(page, axes=[0]*4, button=10, down=False)
    tap(page, 9)
    assert page.evaluate('__game.mode') == 'walk'
    tap(page, 8)
    expect(page.locator('#outingPlaces')).to_be_focused()
    tap(page, 15)
    assert page.locator('#outingPlaces').input_value()
    tap(page, 1)
    expect(page.locator('#stage')).to_be_focused()

    # Place the walker at the cart. Boarding, driving and leaving use the controller.
    page.evaluate("""() => {const cart=__outing.state.cart;
      Object.assign(__car,{x:cart.x-1.43,z:cart.z,heading:cart.heading,v:0});}""")
    update(page, button=0, down=True)
    page.wait_for_function("__outing.state.mode === 'drive'")
    update(page)  # A held button must not dismount on the next frame.
    assert page.evaluate('__outing.state.mode') == 'drive'
    update(page, button=0, down=False)
    update(page, axes=[.55, -.65, 0, 0])
    page.wait_for_function('__car.v > .3 && __car.steer > .1')
    update(page, axes=[0]*4)
    page.wait_for_function('Math.abs(__car.v) < .05')
    tap(page, 0)
    assert page.evaluate('__outing.state.mode') == 'walk'

    # Removing the controller must not release a real keyboard key.
    page.keyboard.down('w')
    update(page, disconnect=True)
    odo = page.evaluate('__car.odo')
    page.wait_for_function('odo => __car.odo > odo + .15', arg=odo)
    page.keyboard.up('w')
    page.wait_for_function('__car.v < .01')
    update(page, connect=True, axes=[0, -1, 0, 0])
    assert page.evaluate('__car.v') < .01
    update(page, axes=[0]*4)
    update(page, axes=[0, -1, 0, 0])
    page.wait_for_function('__car.v > .25')
    page.evaluate("window.dispatchEvent(new Event('blur'))")
    update(page)
    assert page.evaluate('__car.v') < .01
    update(page, axes=[0]*4)
    tap(page, 9)
    select_control(page, '#switchMode')
    tap(page, 0)
    assert page.evaluate('__game.mode') == 'survival'
    update(page, button=6, down=True)
    expect(page.locator('#survivalPrecision')).to_have_attribute('aria-pressed', 'true')
    rounds = page.evaluate('__survival.state.ammo.pistol.rounds')
    update(page, axes=[0, 0, .7, 0], button=7, down=True)
    page.wait_for_function('n => __survival.state.ammo.pistol.rounds < n', arg=rounds)
    update(page, disconnect=True)
    expect(page.locator('#survivalPrecision')).to_have_attribute('aria-pressed', 'false')
    left = page.evaluate('__survival.state.ammo.pistol.rounds')
    page.wait_for_function('__survival.state.cooldown === 0')
    assert page.evaluate('__survival.state.ammo.pistol.rounds') == left
    gl_ok(page)


def photo_and_stroller(page):
    open_park(page, '&tour=feeding')
    update(page, connect=True)
    tap(page, 3)
    expect(page.locator('#photoView')).to_be_visible()
    angle = page.evaluate('__photoUI.camera.yaw')
    update(page, axes=[0, 0, 1, -.7])
    assert page.evaluate('__photoUI.camera.yaw') > angle
    update(page, axes=[0]*4)
    tap(page, 5)
    assert page.evaluate('__photoUI.camera.zoom') == 2
    tap(page, 0)
    expect(page.locator('#photoFeedback')).not_to_be_empty()
    tap(page, 1)
    expect(page.locator('#photoView')).to_be_hidden()
    tap(page, 9)
    select_control(page, '#newGame')
    tap(page, 0)
    select_control(page, '#free')
    tap(page, 0)
    assert page.evaluate('__game.mode') == 'free'
    update(page, axes=[.55, -.85, 0, 0], button=7, down=True)
    page.wait_for_function('__car.v > .3 && __car.steer > .1 && __car.stamina < 4')
    gl_ok(page)


def boat(page):
    open_park(page, '&tour=boats')
    update(page, connect=True)
    page.wait_for_function("__outing.prompt()?.id === 'catamaran'")
    tap(page, 0)
    assert page.evaluate('__outing.state.mode') == 'sail'
    update(page, axes=[.4, -.75, 0, 0])
    page.wait_for_function('__car.v > .2 && __car.steer > .1')
    update(page, button=7, down=True)
    page.wait_for_function('__car.v === 0')
    gl_ok(page)


if __name__ == '__main__':
    with sync_playwright() as p:
        browser = p.chromium.launch(channel='chrome', headless=True)
        errors = []
        for scenario in (play, photo_and_stroller, boat):
            page = browser.new_page(viewport={'width':1150, 'height':780})
            page.add_init_script(f'({DRIVER})()')
            page.on('pageerror', lambda error: errors.append(str(error)))
            scenario(page)
            page.close()
            print(scenario.__name__, 'passed', flush=True)
        browser.close()
        assert not errors, errors
