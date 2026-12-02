"""Exercise park menu entry points, paused sessions and touch layout."""

import json
import math
import os
from pathlib import Path
import tempfile

from playwright.sync_api import sync_playwright


base = os.environ.get("PARK_URL", "http://127.0.0.1:8791")
out = Path(os.environ["PARK_MENU_OUT"]) if "PARK_MENU_OUT" in os.environ else Path(tempfile.mkdtemp(prefix="park-menu-"))
out.mkdir(parents=True, exist_ok=True)
errors = []


def attach(page):
    page.on("pageerror", lambda error: errors.append(str(error)))


def home(page):
    page.goto(base + "/park.html?outingtest=1&sound=0&grain=0", wait_until="domcontentloaded")
    page.wait_for_function(
        "window.__stats?.car && getComputedStyle(document.querySelector('#c')).opacity === '1'",
        timeout=50000,
    )
    assert page.locator("#status").is_hidden()
    assert page.locator("#overlay").is_visible()


def cold_start(page):
    root = Path(__file__).resolve().parents[1]
    start = json.loads((root / "park/park.json").read_text())["start"]
    chunks = json.loads((root / "park/stream-manifest.json").read_text())["chunks"]
    distant = next(entry["src"] for entry in chunks
                   if 150 <= math.hypot(entry["cx"] - start[0], entry["cz"] - start[1]) <= 170)
    pattern = "**/" + distant
    held = []
    page.route(pattern, lambda route: held.append(route))
    try:
        with page.expect_request(pattern, timeout=60000):
            page.goto(base + "/park.html?outingtest=1&sound=0&grain=0", wait_until="commit")
        page.locator("#walk:enabled").wait_for(timeout=10000)
        assert page.locator("#overlay").is_visible()
        assert held, distant
    finally:
        for route in held:
            route.continue_()
        page.unroute(pattern)


def view(page, name):
    return page.locator(f'[data-menu-view="{name}"]')


def shortcut(page, tour):
    page.locator(f'[data-start-tour="{tour}"]').click()
    assert page.evaluate("""name => {
      const [x,z] = ParkOuting.tours[name];
      return __game.mode==='walk' && Math.hypot(__car.x-x,__car.z-z)<.01;
    }""", tour)
    assert page.locator("#overlay").is_hidden()
    assert page.locator("#menu").is_visible()


def boat_state(page):
    return page.evaluate("""() => [
      __car.x,__car.z,__car.heading,__outing.state.money,__outing.state.mode,
      __outing.state.vehicle.kind,__cam.orbit,__cam.dist,__cam.pitch
    ]""")


def timed_state(page):
    return page.evaluate("() => [__game.milk,__game.time,__game.starveT,__game.bottles,__car.x,__car.z]")


with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", headless=True)
    page = browser.new_page(viewport={"width": 1280, "height": 800})
    attach(page)
    cold_start(page)
    assert page.evaluate("document.querySelector('#gameUI').inert")
    assert page.evaluate("document.activeElement.id") == "walk"
    page.screenshot(path=str(out / "desktop.png"))

    view(page, "home").focus()
    page.keyboard.press("Shift+Tab")
    assert page.evaluate("document.activeElement.id") == "survive"
    page.keyboard.press("Tab")
    assert page.evaluate("document.activeElement.dataset.menuView") == "home"

    view(page, "settings").click()
    assert page.locator("#settingsSlot #panel").is_visible()
    map_control = page.locator("#miniOn")
    original_map = map_control.is_checked()
    map_control.focus()
    page.keyboard.press("Space")
    assert map_control.is_checked() != original_map
    assert page.evaluate("JSON.parse(localStorage.getItem('pixel-park')).mini") != original_map
    page.keyboard.press("Space")
    assert map_control.is_checked() == original_map
    page.screenshot(path=str(out / "settings-desktop.png"))
    page.keyboard.press("Escape")
    assert page.locator("#panelHome #panel").count() == 1
    assert page.locator("#overlay").is_visible()
    view(page, "controls").click()
    assert page.locator("#menuControls").is_visible()
    page.keyboard.press("Escape")
    shortcut(page, "rentals")
    page.locator("#outingAction").get_by_text("Сесть в электромобиль", exact=False).wait_for()

    home(page)
    shortcut(page, "chase")
    page.wait_for_function("__outing.prompt()?.id==='chase'")
    home(page)
    shortcut(page, "boats")
    page.wait_for_function("__outing.prompt()?.id==='catamaran'")
    page.keyboard.press("e")
    assert page.evaluate("__outing.state.mode") == "sail"
    page.evaluate("Object.assign(__cam,{orbit:.42,dist:7.2,pitch:.24})")
    page.keyboard.press("Escape")
    aboard = boat_state(page)
    assert page.locator("#title").inner_text() == "Пауза"
    assert page.locator("#body").inner_text() == "Катамаран"
    assert page.locator("#walk").inner_text() == "Продолжить прогулку"
    assert page.locator("#menuQuickStart").is_hidden()
    page.screenshot(path=str(out / "pause.png"))
    page.locator("#newGame").click()
    assert page.locator("#newWalk").is_visible()
    assert boat_state(page) == aboard
    page.locator("#newGame").click()
    assert page.locator("#menuStarts").is_hidden()
    view(page, "settings").click()
    page.locator("#pix").focus()
    page.keyboard.press("Escape")
    assert page.locator("#overlay").is_visible()
    assert boat_state(page) == aboard
    page.keyboard.press("Escape")
    assert boat_state(page) == aboard
    assert page.evaluate("__game.mode==='walk' && !document.querySelector('#gameUI').inert")
    assert page.locator("#panel").evaluate("el=>el.classList.contains('hidden')")

    page.keyboard.press("Escape")
    page.locator("#newGame").click()
    page.locator("#play").click()
    page.evaluate("""() => {
      __game.milk = .075;
      __game.starveT = .57;
      document.querySelector('#menu').click();
    }""")
    saved = timed_state(page)
    assert len(saved[3]) == 5
    assert page.locator("#walk").inner_text() == "Продолжить заезд"
    view(page, "settings").click()
    page.wait_for_timeout(400)
    page.keyboard.press("Escape")
    assert timed_state(page) == saved
    assert page.evaluate("__game.mode") == "menu"
    page.locator("#walk").click()
    page.wait_for_function("__game.mode==='over'")
    assert page.locator("#title").inner_text() == "Малыш проголодался"
    assert page.locator("#play").inner_text() == "Ещё раз"
    page.keyboard.press("Escape")
    assert page.locator("#walk").inner_text() == "Продолжить прогулку"
    view(page, "settings").click()
    page.keyboard.press("Escape")
    assert page.evaluate("__game.mode") == "menu"
    assert page.locator("#walk").inner_text() == "Продолжить прогулку"
    page.close()

    phone = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    attach(phone)
    home(phone)
    assert phone.evaluate("document.documentElement.scrollWidth === innerWidth")
    phone.screenshot(path=str(out / "phone.png"))
    view(phone, "controls").tap()
    assert phone.get_by_text("Экранные стрелки", exact=True).is_visible()
    phone.screenshot(path=str(out / "controls-phone.png"))
    phone.set_viewport_size({"width": 844, "height": 390})
    view(phone, "home").tap()
    assert phone.locator("#overlay").evaluate("el => el.scrollHeight > el.clientHeight")
    phone.locator("#visitBridge").scroll_into_view_if_needed()
    bridge_button = phone.locator("#visitBridge").bounding_box()
    assert bridge_button["y"] >= 0 and bridge_button["y"] + bridge_button["height"] <= 390
    phone.set_viewport_size({"width": 390, "height": 844})
    phone.locator("#walk").tap()
    assert phone.locator("#panel").evaluate("el=>el.classList.contains('hidden')")
    assert phone.locator("#menu").bounding_box()["height"] >= 44
    phone.locator("#menu").tap()
    assert phone.locator("#walk").inner_text() == "Продолжить прогулку"
    view(phone, "settings").tap()
    assert phone.locator("#settingsSlot #panel").is_visible()
    phone.screenshot(path=str(out / "settings-phone.png"))
    view(phone, "home").tap()
    phone.locator("#walk").tap()
    assert phone.locator('#pad [data-k="up"]').is_visible()
    assert phone.evaluate("document.querySelector('#c').getContext('webgl2').getError()") == 0

    phone.set_viewport_size({"width": 320, "height": 640})
    home(phone)
    phone.locator('[data-start-tour="race"]').tap()
    phone.locator("#outingAction").get_by_text("Старт гонки", exact=False).tap()
    phone.locator("#outingRaceClock").wait_for(state="visible")
    phone.wait_for_function("""() => {
      const panel = document.querySelector('#panel').getBoundingClientRect();
      const hud = document.querySelector('#hud').getBoundingClientRect();
      return panel.top >= hud.bottom + 10 && panel.bottom <= innerHeight;
    }""")
    phone.close()
    browser.close()

assert not errors, errors
print(f"Menu shortcuts, settings, keyboard focus, paused rides and touch layout passed. {out}")
