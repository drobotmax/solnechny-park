"""Exercise the infected mode through desktop and touch input in Chrome."""
import json
import math
import os
from pathlib import Path
import tempfile

from playwright.sync_api import sync_playwright

from audio_trace import TRACE


base = os.environ.get("PARK_URL", "http://127.0.0.1:8791") + "/park.html"
out = Path(os.environ.get("PARK_SHOOTER_OUT") or tempfile.mkdtemp(prefix="park-shooter-"))
out.mkdir(parents=True, exist_ok=True)
errors = []


def open_mode(page, touch=False):
    page.add_init_script(TRACE)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(base + "?outingtest=1&grain=0&sound=1", wait_until="domcontentloaded")
    page.wait_for_function("window.__survival && !document.querySelector('#survive').disabled", timeout=60000)
    if not touch:
        page.evaluate("""() => {
          window.__lockRequests=0;
          document.querySelector('#stage').requestPointerLock=()=>{
            __lockRequests++;
            return Promise.reject(new DOMException('Pointer capture denied by host','SecurityError'));
          };
        }""")
    start = page.locator("#survive")
    start.tap() if touch else start.click()
    if not touch:
        page.locator('#survivalPointerHelp[data-capture="fallback"]').wait_for()
        assert page.evaluate('__lockRequests') == 1
    assert ammo(page,"pistol") == 10
    ready = page.locator("#survivalNext")
    ready.tap() if touch else ready.click()
    page.wait_for_function("__survival.state.enemies.length>0", timeout=12000)
    page.evaluate("""() => {
      window.__testInfected=Object.fromEntries(__survival.state.enemies.map(e=>[e.kind,{...e}]));
      __survival.state.enemies.forEach(e=>e.pace=0);
    }""")
    assert page.locator("#survivalPulse").count() == 0
    assert page.locator("#survivalAim").is_visible()


def center(page, kind="visitor", depth=4.4, ndc_x=0):
    page.evaluate("""({kind,depth,ndcX})=>{
      const e={...__testInfected[kind]}, yaw=__cam.yaw+__cam.orbit;
      const canvas=document.querySelector('#c');
      const side=depth*Math.tan(__cam.fov/2)*canvas.width/canvas.height*ndcX;
      Object.assign(e,{pace:0,x:__car.x+Math.sin(yaw)*depth+Math.cos(yaw)*side,
        z:__car.z-Math.cos(yaw)*depth+Math.sin(yaw)*side,heading:yaw+Math.PI});
      Object.assign(__survival.state,{enemies:[e],wait:0,left:35,rest:null,shot:null,hit:0});
    }""", {"kind": kind,"depth": depth,"ndcX": ndc_x})


def ammo(page, key):
    return page.evaluate("key=>__survival.state.ammo[key].rounds", key)


def wait_ready(page):
    page.wait_for_function("__survival.state.cooldown===0 && __survival.state.equip===0", timeout=4000)


def touch_event(session, type, x=0, y=0):
    points = [] if type in ("touchEnd", "touchCancel") else [{"x": x, "y": y, "id": 1}]
    session.send("Input.dispatchTouchEvent", {"type": type, "touchPoints": points})


def touch_points(session, type, *touches):
    session.send("Input.dispatchTouchEvent", {"type":type, "touchPoints":[{"id":i,"x":x,"y":y} for i,x,y in touches]})


with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", headless=True)
    page = browser.new_page(viewport={"width": 1280, "height": 800})
    open_mode(page)
    page.screenshot(path=str(out / "pistol.png"))

    yaw=page.evaluate("__cam.yaw")
    page.mouse.move(1220, 370)
    page.wait_for_function("yaw=>__cam.yaw-yaw>.15",arg=yaw)
    page.mouse.move(640, 378)
    still=page.evaluate("__cam.yaw")
    page.wait_for_timeout(180)
    assert abs(page.evaluate("__cam.yaw")-still)<.035
    page.mouse.wheel(0,120)
    page.wait_for_function("__survival.state.weapon==='shotgun'")
    page.wait_for_timeout(220)
    page.mouse.wheel(0,-120)
    page.wait_for_function("__survival.state.weapon==='pistol'")
    wait_ready(page)
    page.keyboard.press("f")
    page.wait_for_function("__cam.fov<.75")
    assert page.locator("#survivalPrecision").get_attribute('aria-pressed')=='true'
    page.keyboard.press("f")
    page.wait_for_function("__cam.fov>.93")

    # Visible-cursor aiming with a target offset from the camera's central ray.
    center(page, ndc_x=.24)
    x = page.viewport_size["width"] * .62
    y = page.viewport_size["height"] / 2
    page.mouse.move(x, y)
    page.wait_for_function("x=>Math.abs(document.querySelector('#survivalAim').getBoundingClientRect().left-x)<2", arg=x)
    page.mouse.click(x, y)
    page.wait_for_function("__survival.state.enemies[0].hp<100")
    page.wait_for_function("__audioTrace.level('pistol')>.004")
    assert ammo(page, "pistol") == 9
    page.keyboard.press("r")
    page.locator("#survivalReloadProgress").wait_for()
    page.wait_for_function("__survival.state.ammo.pistol.rounds===10 && __survival.state.ammo.pistol.reserve===29")
    page.mouse.click(x, y)
    page.wait_for_function("__survival.state.fallen.length===1")
    thrown = page.evaluate("""() => {
      const e=__survival.state.fallen[0];return {x:e.x,z:e.z,velocity:Math.hypot(e.vx,e.vz)};
    }""")
    assert thrown["velocity"] > 1
    page.wait_for_function("""from=>{
      const e=__survival.state.fallen[0];
      return Math.hypot(e.x-from.x,e.z-from.z)>.25 && e.fall>.5;
    }""", arg=thrown)

    # The break has an ammo action and can be skipped without waiting out its timer.
    page.locator("#survivalRearm").click()
    page.wait_for_function("__survival.state.ammo.pistol.rounds===10")
    assert page.evaluate('__survival.state.wait>5')
    page.keyboard.press("Enter")
    page.wait_for_function("__survival.state.wave===2 && !__survival.state.rest")

    # A deliberate retry leaves the cursor and the current magazine usable.
    before = ammo(page, "pistol")
    page.locator("#survivalMouse").click()
    assert page.evaluate('__lockRequests') == 2
    assert ammo(page, "pistol") == before
    yaw = page.evaluate("__cam.yaw")
    page.mouse.move(x,y)
    page.mouse.down(button="right")
    page.mouse.move(x+65,y+10)
    page.mouse.up(button="right")
    page.wait_for_function("yaw=>Math.abs(__cam.yaw-yaw)>.02", arg=yaw)
    page.keyboard.press("Escape")
    page.locator("#overlay").wait_for()
    assert page.evaluate("!document.pointerLockElement")
    page.locator('[data-menu-view="settings"]').click()
    page.locator("#aimSensitivity").fill("130")
    assert page.evaluate("JSON.parse(localStorage.getItem('pixel-park')).aimSensitivity") == 130
    page.locator('[data-menu-view="home"]').click()
    page.locator("#walk").click()
    assert ammo(page, "pistol") == before

    page.keyboard.press("1")
    wait_ready(page)
    center(page, depth=1.53)
    page.mouse.move(page.viewport_size["width"]/2, y)
    page.screenshot(path=str(out / "axe.png"))
    page.keyboard.press("Space")
    page.wait_for_function("__survival.state.enemies.length===0")
    page.wait_for_function("__audioTrace.level('swing')>.003")
    assert ammo(page, "pistol") == before

    page.keyboard.press("2")
    wait_ready(page)
    page.keyboard.down("Space")
    page.wait_for_function("before=>__survival.state.ammo.pistol.rounds<before", arg=before)
    page.evaluate("window.dispatchEvent(new Event('blur'))")
    after_blur = ammo(page, "pistol")
    page.wait_for_timeout(520)
    page.keyboard.up("Space")
    assert ammo(page, "pistol") == after_blur

    # Deliver the browser's blur event while the movement key is still held.
    page.keyboard.down("w")
    page.wait_for_function("__car.v>.35",timeout=3000)
    position=page.evaluate("() => {window.dispatchEvent(new Event('blur'));return __car.odo;}")
    page.wait_for_timeout(300)
    assert page.evaluate("__car.v") == 0 and abs(page.evaluate("__car.odo")-position)<.01
    page.keyboard.up("w")
    assert page.evaluate("document.querySelector('#c').getContext('webgl2').getError()===0")
    page.close()

    phone = browser.new_page(viewport={"width":390,"height":844},is_mobile=True,has_touch=True,device_scale_factor=2)
    open_mode(phone,touch=True)
    session = phone.context.new_cdp_session(phone)
    yaw = phone.evaluate("__cam.yaw")
    touch_event(session, "touchStart", 191, 375)
    touch_event(session, "touchMove", 228, 378)
    touch_event(session, "touchEnd")
    phone.wait_for_function("yaw=>Math.abs(__cam.yaw-yaw)>.04", arg=yaw)
    phone.locator('#survivalWeapons [data-weapon="shotgun"]').tap()
    wait_ready(phone)
    phone.locator('#survivalPrecision').tap()
    phone.wait_for_function("__cam.fov<.75")
    phone.locator('#survivalPrecision').tap()
    phone.wait_for_function("__cam.fov>.93")
    center(phone,depth=2.85)
    phone.screenshot(path=str(out / "shotgun-mobile.png"))
    first = ammo(phone, "shotgun")
    rect = phone.locator("#survivalFire").bounding_box()
    touch_event(session, "touchStart", math.floor(rect["x"]+rect["width"]/2),
                math.floor(rect["y"]+rect["height"]/2))
    phone.wait_for_function("first=>__survival.state.ammo.shotgun.rounds===first-1",arg=first)
    touch_event(session, "touchCancel")
    phone.wait_for_function("__survival.state.fallen.length>0")
    phone.wait_for_function("__audioTrace.level('shotgun')>.004")
    phone.screenshot(path=str(out / "shotgun-impact.png"))
    phone.wait_for_timeout(810)
    assert ammo(phone, "shotgun") == first-1

    # The left thumb can keep walking as the right thumb aims and fires.
    phone.evaluate("""() => {
      const fire=document.querySelector('#survivalFire');
      fire.addEventListener('gotpointercapture',event=>window.__firePointer=event.pointerId);
      fire.addEventListener('lostpointercapture',()=>window.__fireCaptureLost=true);
    }""")
    stick=phone.locator("#survivalStick").bounding_box()
    sx=math.floor(stick["x"]+stick["width"]/2)
    sy=math.floor(stick["y"]+stick["height"]/2)
    fx=math.floor(rect["x"]+rect["width"]/2)
    fy=math.floor(rect["y"]+rect["height"]/2)
    touch_points(session,"touchStart",(1,sx,sy))
    touch_points(session,"touchMove",(1,sx,sy-25))
    phone.wait_for_function("__car.v>.35")
    yaw=phone.evaluate("__cam.yaw")
    past=phone.evaluate("__car.odo")
    touch_points(session,"touchStart",(1,sx,sy-25),(2,fx,fy))
    touch_points(session,"touchMove",(1,sx,sy-25),(2,fx+20,fy))
    phone.wait_for_function("Number.isInteger(window.__firePointer)")
    phone.wait_for_function("yaw=>__cam.yaw-yaw>.045",arg=yaw)
    phone.wait_for_function("first=>__survival.state.ammo.shotgun.rounds===first-2",arg=first)
    assert phone.evaluate("__car.odo")>past

    # Releasing the right capture stops its actions while the left contact keeps moving.
    phone.evaluate("document.querySelector('#survivalFire').releasePointerCapture(__firePointer)")
    touch_points(session,"touchMove",(1,sx,sy-25),(2,215,425))
    phone.wait_for_function("window.__fireCaptureLost===true")
    past=phone.evaluate("__car.odo")
    yaw=phone.evaluate("__cam.yaw")
    phone.wait_for_timeout(800)
    assert ammo(phone, "shotgun") == first-2
    assert phone.evaluate("__car.odo")>past+.15
    assert abs(phone.evaluate("__cam.yaw")-yaw)<.01

    # Pausing releases the remaining movement, even while the finger stays down.
    phone.keyboard.press("Escape")
    phone.locator("#overlay").wait_for()
    past=phone.evaluate("__car.odo")
    phone.keyboard.press("Escape")
    phone.wait_for_function("__game.mode==='survival'")
    touch_points(session,"touchMove",(1,sx+6,sy-31),(2,229,412))
    phone.wait_for_timeout(330)
    assert abs(phone.evaluate("__car.odo")-past)<.01
    assert ammo(phone,"shotgun") == first-2
    touch_event(session, "touchEnd")

    fit_controls="""() => {
      const a=document.querySelector('#survivalWeapons').getBoundingClientRect();
      const b=document.querySelector('#survivalFire').getBoundingClientRect();
      const d=document.querySelector('#survivalStick').getBoundingClientRect();
      return a.left>=0 && b.right<=innerWidth && a.bottom<=b.top && d.right<=b.left &&
        d.width>80 && document.documentElement.scrollWidth===innerWidth;
    }"""
    assert phone.evaluate(fit_controls)
    phone.set_viewport_size({"width":844,"height":390})
    phone.wait_for_function(fit_controls)
    assert not errors, errors
    browser.close()

print(json.dumps({"mouseRay":True,"lockDeniedFallback":True,"edgeLook":True,"wheelSwap":True,
                  "precisionAndSensitivity":True,"wavePrep":True,"pauseAndBlur":True,"movementBlur":True,"axe":True,
                  "twoThumbs":True,"lostFireCapture":True,"shotgun":True,"screenshots":str(out)}))
