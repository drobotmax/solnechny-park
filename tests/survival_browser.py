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
    start = page.locator("#survive")
    start.tap() if touch else start.click()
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
      Object.assign(__survival.state,{enemies:[e],wait:0,left:35,shot:null,hit:0});
    }""", {"kind": kind,"depth": depth,"ndcX": ndc_x})


def ammo(page, key):
    return page.evaluate("key=>__survival.state.ammo[key].rounds", key)


def wait_ready(page):
    page.wait_for_function("__survival.state.cooldown===0 && __survival.state.equip===0", timeout=4000)


def touch_event(session, type, x=0, y=0):
    points = [] if type in ("touchEnd", "touchCancel") else [{"x": x, "y": y, "id": 1}]
    session.send("Input.dispatchTouchEvent", {"type": type, "touchPoints": points})


with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", headless=True)
    page = browser.new_page(viewport={"width": 1280, "height": 800})
    open_mode(page)
    page.screenshot(path=str(out / "pistol.png"))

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

    # Capture is explicit and stays usable alongside ordinary cursor input.
    before = ammo(page, "pistol")
    page.locator("#survivalMouse").click()
    page.wait_for_function("document.pointerLockElement===document.querySelector('#stage') || document.querySelector('#survivalMouse').hidden", timeout=3500)
    locked = page.evaluate("document.pointerLockElement===document.querySelector('#stage')")
    assert ammo(page, "pistol") == before
    yaw = page.evaluate("__cam.yaw")
    if not locked:
        page.mouse.move(x, y)
        page.mouse.down(button="right")
    page.mouse.move(x+65,y+10)
    if not locked:
        page.mouse.up(button="right")
    page.wait_for_function("yaw=>Math.abs(__cam.yaw-yaw)>.02", arg=yaw)
    page.keyboard.press("Escape")
    page.locator("#overlay").wait_for()
    assert page.evaluate("!document.pointerLockElement")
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

    # Losing the fire button's capture while the finger is still down stops the hold.
    phone.evaluate("""() => {
      const fire=document.querySelector('#survivalFire');
      fire.addEventListener('gotpointercapture',event=>window.__firePointer=event.pointerId);
      fire.addEventListener('lostpointercapture',()=>window.__fireCaptureLost=true);
    }""")
    touch_event(session, "touchStart", math.floor(rect["x"]+rect["width"]/2),
                math.floor(rect["y"]+rect["height"]/2))
    touch_event(session, "touchMove", math.floor(rect["x"]+rect["width"]/2)+13,
                math.floor(rect["y"]+rect["height"]/2))
    phone.wait_for_function("Number.isInteger(window.__firePointer)")
    phone.wait_for_function("first=>__survival.state.ammo.shotgun.rounds===first-2",arg=first)
    phone.evaluate("document.querySelector('#survivalFire').releasePointerCapture(__firePointer)")
    touch_event(session, "touchMove", 215, 425)
    phone.wait_for_function("window.__fireCaptureLost===true")
    phone.wait_for_timeout(800)
    assert ammo(phone, "shotgun") == first-2
    touch_event(session, "touchEnd")

    assert phone.evaluate("""() => {
      const a=document.querySelector('#survivalWeapons').getBoundingClientRect();
      const b=document.querySelector('#survivalFire').getBoundingClientRect();
      const d=document.querySelector('#pad').getBoundingClientRect();
      return a.left>=0 && b.right<=innerWidth && a.bottom<=b.top && d.right<=b.left &&
        document.documentElement.scrollWidth===innerWidth;
    }""")
    assert not errors, errors
    browser.close()

print(json.dumps({"mouseRay":True,"mouseLock":locked,"pauseAndBlur":True,"axe":True,
                  "touchDragAndCancel":True,"lostFireCapture":True,"shotgun":True,"screenshots":str(out)}))
