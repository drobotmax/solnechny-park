"""Exercise the walk, vehicle transitions and activities in the shipped WebGL page."""

import json
import math
import os
from pathlib import Path
import tempfile

from playwright.sync_api import sync_playwright


BASE = os.environ.get("PARK_URL", "http://127.0.0.1:8791")
OUT = Path(os.environ.get("PARK_OUTING_OUT", tempfile.mkdtemp(prefix="park-outing-")))
OUT.mkdir(parents=True, exist_ok=True)
ERRORS = []


def open_park(page, query=""):
    page.goto(f"{BASE}/park.html?outingtest=1&grain=0&sound=0{query}")
    page.wait_for_function("window.__outing && window.__stats?.car", timeout=60_000)
    assert page.locator("#status").is_hidden()


def check_gl(page):
    result = page.evaluate("""() => {
      const gl = document.querySelector('#c').getContext('webgl2');
      return [gl.getError(), gl.isContextLost(), __stats.streaming.failures];
    }""")
    assert result == [0, False, 0], result


def activity(page):
    return page.evaluate("__outing.state.mode")


def move_to(page, x, z, heading=0):
    page.evaluate("""([x,z,heading]) => {
      Object.assign(__car, {x,z,heading,v:0,steer:0});
      Object.assign(__cam, {yaw:heading,orbit:0});
    }""", [x, z, heading])


def position(page):
    return page.evaluate("[__car.x,__car.z]")


def screenshot(page, name):
    page.wait_for_function("__stats.streaming.pending===0", timeout=35_000)
    page.screenshot(path=str(OUT / f"{name}.png"))


def action(page, expected):
    page.wait_for_function("label => document.querySelector('#outingAction').textContent.includes(label)", arg=expected)
    page.keyboard.press("e")


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel="chrome", headless=True)
    page = browser.new_page(viewport={"width": 1180, "height": 760})
    page.on("pageerror", lambda error: ERRORS.append(str(error)))
    open_park(page)
    page.locator("#walk").click()
    assert page.evaluate("__game.mode") == "walk"
    assert activity(page) == "walk"
    assert not page.evaluate("__outing.walkBlocked(__car.x,__car.z)")
    initial = position(page)
    page.keyboard.down("w")
    page.wait_for_timeout(900)
    page.keyboard.up("w")
    assert math.dist(initial, position(page)) > 1, (initial, position(page))
    page.select_option("#outingPlaces", "drive")
    page.locator("#outingGoal").wait_for(state="visible")
    screenshot(page, "park-walk")

    # Rent the parked car, drive and steer, then test the dismount transaction.
    cart = page.evaluate("__outing.state.cart")
    move_to(page, cart["x"] - 1.43, cart["z"], cart["heading"])
    action(page, "Сесть в электромобиль")
    assert activity(page) == "drive"
    assert page.evaluate("__outing.state.money") == 500
    initial = position(page)
    initial_heading = page.evaluate("__car.heading")
    page.keyboard.down("w")
    page.keyboard.down("d")
    page.wait_for_function("h=>Math.abs(__car.heading-h)>.035&&__car.v>1.2", arg=initial_heading, timeout=7000)
    page.keyboard.up("d")
    page.keyboard.press("e")
    assert activity(page) == "drive"
    page.wait_for_function("p=>Math.hypot(__car.x-p[0],__car.z-p[1])>.6", arg=initial, timeout=7000)
    page.keyboard.up("w")
    page.wait_for_function("Math.abs(__car.v) < .35")
    assert math.dist(initial, position(page)) > .5
    assert abs(page.evaluate("__car.heading") - initial_heading) > .03
    screenshot(page, "park-electric-car")
    action(page, "Выйти из машинки")
    assert activity(page) == "walk"
    assert not page.evaluate("__outing.walkBlocked(__car.x,__car.z)")
    assert math.dist(position(page), page.evaluate("[__outing.state.cart.x,__outing.state.cart.z]")) > .9
    check_gl(page)
    print("walk and electric car", flush=True)

    # Boarding uses the platform, not merely low speed. An obstructed exit
    # retains the live seat pose. A request made in motion exits at a real stop.
    page.evaluate("""() => Object.assign(__train, ParkAvenueTrain.make(ParkOuting.stops[0]),
      {stopIndex:0,dwell:15})""")
    platform = page.evaluate("__outing.trainStations[0][1]")
    move_to(page, platform["x"], platform["z"])
    action(page, "Сесть в паровозик")
    assert activity(page) == "train"
    assert page.evaluate("__outing.state.money") == 440
    page.evaluate("window.originalZooSolid=ParkZoo.solid; ParkZoo.solid=()=>true")
    action(page, "Выйти из паровозика")
    assert activity(page) == "train"
    assert page.evaluate("Math.hypot(__car.x-__outing.seat().x,__car.z-__outing.seat().z)<.001")
    page.evaluate("ParkZoo.solid=window.originalZooSolid")
    page.evaluate("""() => Object.assign(__train, ParkAvenueTrain.make(ParkOuting.stops[1]-2),
      {speed:.22})""")
    page.wait_for_function("__train.stopIndex===-1&&__car.v>0")
    action(page, "Выйти на следующей остановке")
    assert page.evaluate("__outing.state.requestStop")
    assert activity(page) == "train"
    screenshot(page, "park-train")
    page.wait_for_function("__outing.state.mode==='walk'&&__train.stopIndex===1")
    assert page.evaluate("__car.v===0 && !__outing.walkBlocked(__car.x,__car.z)")
    print("train boarding, blocked exit and scheduled exit", flush=True)

    gate = page.evaluate("__outing.rideGate")
    move_to(page, gate["x"], gate["z"], math.pi)
    action(page, "На карусель")
    assert activity(page) == "carousel"
    assert page.evaluate("__outing.state.money") == 360
    initial = position(page)
    page.wait_for_function("__outing.state.angle > .45")
    assert math.dist(position(page), initial) > .5
    assert page.locator("#outingAction").is_disabled()
    screenshot(page, "park-carousel")
    page.wait_for_function("__outing.state.angle >= 2*Math.PI", timeout=32_000)
    action(page, "Сойти с карусели")
    assert activity(page) == "walk"
    assert not page.evaluate("__outing.walkBlocked(__car.x,__car.z)")
    print("carousel full cycle", flush=True)

    food = page.evaluate("__outing.destinations().find(p=>p.id==='food')")
    move_to(page, food["x"], food["z"], math.pi / 2)
    page.evaluate("__car.stamina=.5")
    action(page, "Купить хот-дог")
    assert page.evaluate("__outing.state.hotDogs===1 && __outing.state.money===240")
    page.wait_for_function("__outing.state.snackTime===0&&__car.stamina===4")
    page.keyboard.press("Escape")
    assert page.locator("#walk").inner_text() == "Продолжить прогулку"
    page.locator("#walk").click()
    assert page.evaluate("__outing.state.money") == 240
    print("hot dog and pause/resume", flush=True)

    dock = page.evaluate("ParkOuting.dock")
    assert page.evaluate("""() => Array.from({length:26}, (_,i)=>ParkOuting.local(ParkOuting.dock,0,-i))
      .every(p=>!__outing.walkBlocked(p.x,p.z))""")
    assert page.evaluate("""() => {
      const p=ParkOuting.local(ParkOuting.dock,0,-23);
      return __outing.cartBlocked(p.x,p.z,ParkOuting.dock.heading);
    }""")
    near = page.evaluate("ParkOuting.local(ParkOuting.dock,0,-23.5)")
    move_to(page, near["x"], near["z"], dock["heading"])
    page.keyboard.down("w")
    page.wait_for_function("__outing.prompt()?.id==='fish'")
    page.keyboard.up("w")
    action(page, "Забросить удочку")
    assert activity(page) == "fish"
    action(page, "Смотать леску")
    assert activity(page) == "walk"
    assert page.evaluate("__outing.state.caught") == 0
    action(page, "Забросить удочку")
    screenshot(page, "park-shore")
    page.wait_for_function("__outing.prompt()?.bite")
    action(page, "Клюёт")
    assert page.evaluate("__outing.state.caught===1 && __outing.state.money===295")
    check_gl(page)
    print("dock, casting and timed catch", flush=True)

    avenue_food = page.evaluate("__outing.destinations().find(p=>p.id==='food-avenue')")
    assert page.evaluate("p=>!__outing.walkBlocked(p.x,p.z)", avenue_food)
    assert page.evaluate("__outing.walkBlocked(ParkCentralAlley.hotdog.x,ParkCentralAlley.hotdog.z)")
    move_to(page, avenue_food["x"] - 2.3, avenue_food["z"], math.pi / 2)
    page.keyboard.down("w")
    page.wait_for_function("__outing.prompt()?.id==='food'", timeout=6000)
    page.keyboard.up("w")
    action(page, "Купить хот-дог")
    assert page.evaluate("__outing.state.hotDogs===2 && __outing.state.money===175")
    screenshot(page, "park-alley-hotdog")
    print("walk up to the avenue counter, obstacle and purchase", flush=True)

    page.keyboard.press("Escape")
    page.locator("#newGame").click()
    page.locator("#play").click()
    assert page.evaluate("__game.mode==='play'&&__game.bottles.length===5")
    if not page.locator("#visitScans").is_visible():
        page.locator("#toggle").click()
    page.locator("#visitScans").click()
    assert page.evaluate("__game.mode") == "free"
    open_park(page, "&tour=fountains")
    assert page.evaluate("__game.mode") == "walk"
    assert page.evaluate("__stats.scans.length") == 2
    assert page.evaluate("__stats.scans.some(s=>Math.hypot(s.at[0]-__car.x,s.at[1]-__car.z)<23)")
    assert not page.evaluate("__outing.walkBlocked(__car.x,__car.z)")
    from_fountain = position(page)
    page.keyboard.down("w")
    page.wait_for_function("p=>Math.hypot(__car.x-p[0],__car.z-p[1])>.45", arg=from_fountain, timeout=6000)
    page.keyboard.up("w")
    check_gl(page)
    print("legacy stroller and fountains link", flush=True)
    page.close()

    phone = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    phone.on("pageerror", lambda error: ERRORS.append(str(error)))
    open_park(phone)
    phone.locator("#walk").tap()
    cart = phone.evaluate("__outing.state.cart")
    move_to(phone, cart["x"] - 1.45, cart["z"], math.pi / 2)
    phone.locator("#outingAction").tap()
    assert activity(phone) == "drive"
    phone.locator("#outingAction").tap()
    assert activity(phone) == "walk"
    assert phone.locator("#pad [data-k=up]").is_visible()
    assert phone.evaluate("document.documentElement.scrollWidth <= innerWidth")
    screenshot(phone, "park-mobile")
    check_gl(phone)
    browser.close()

assert not ERRORS, ERRORS
(OUT / "park-outing-result.json").write_text(json.dumps({"result": "passed", "page_errors": ERRORS}) + "\n")
print("mobile touch control and WebGL: PASS", OUT)
