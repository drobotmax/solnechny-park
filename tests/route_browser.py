"""Check on-demand fountain loading and the optional outing route in Chrome."""
import json
import os
from pathlib import Path

from playwright.sync_api import sync_playwright


BASE = os.environ.get("PARK_URL", "http://127.0.0.1:8791")
OUT = os.environ.get("PARK_ROUTE_OUT")


def ready(page, tour):
    page.goto(f"{BASE}/park.html?tour={tour}&outingtest=1&sound=0", wait_until="domcontentloaded")
    page.wait_for_function("window.__stats?.car && window.__stats.streaming.pending===0", timeout=60000)
    assert page.locator("#status").is_hidden()


def move_to(page, x, z, heading=0):
    page.evaluate("""([x,z,heading]) => {
      Object.assign(__car,{x,z,heading,v:0});
      Object.assign(__cam,{yaw:heading,orbit:0});
    }""", [x, z, heading])


def click_action(page, label):
    button = page.locator("#outingAction")
    page.wait_for_function("label => document.querySelector('#outingAction').textContent.includes(label)", arg=label)
    button.click()


def task(page, text):
    page.wait_for_function("text=>document.querySelector('#outingTask').textContent.includes(text)", arg=text)


with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True)
    page = b.new_page(viewport={"width": 1180, "height": 750})
    errors, requests = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda request: requests.append(request.url) if "fountain-" in request.url
            and request.url.endswith(".spz") else None)

    ready(page, "forest")
    assert not requests and page.evaluate("__stats.scanStreaming.chunks===0")
    assert page.evaluate("__stats.scans.length===2")
    page.locator("#outingRoute").click()
    task(page, "1/4")
    assert page.locator("#outingGoal").is_visible()
    move_to(page, -21, -315.54, -1.57)
    task(page, "2/4")
    page.wait_for_function("__stats.scanStreaming.chunks===2")
    assert len(requests) == 2, requests
    move_to(page, 116.04, 189)
    page.wait_for_function("__stats.scanStreaming.chunks===0 && __stats.scanStreaming.evicted===2")
    move_to(page, -21, -315.54, -1.57)
    page.wait_for_function("__stats.scanStreaming.chunks===2")
    assert page.evaluate("__stats.scanStreaming.loaded===4")
    print("no fountain downloads on the forest tour; nearby scans reload after eviction", flush=True)

    ready(page, "route")
    task(page, "1/4")
    if OUT:
        path = Path(OUT)
        path.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=str(path / "route-start.png"))
    move_to(page, -21, -315.54, -1.57)
    task(page, "2/4")
    food = page.evaluate("__outing.destinations().find(d=>d.id==='food-avenue')")
    move_to(page, food["x"], food["z"])
    click_action(page, "Купить хот-дог")
    task(page, "3/4")
    gate = page.evaluate("__outing.rideGate")
    move_to(page, gate["x"], gate["z"])
    click_action(page, "На карусель")
    assert page.evaluate("__outing.state.mode==='carousel'")
    page.evaluate("__outing.tick(17,4)")
    click_action(page, "Сойти с карусели")
    task(page, "4/4")
    page.keyboard.press("Escape")
    page.locator("#walk").click()
    task(page, "4/4")
    cast = page.evaluate("__outing.cast")
    move_to(page, cast["x"], cast["z"])
    click_action(page, "Забросить удочку")
    page.evaluate("__outing.tick(__outing.state.biteAt+.05,4)")
    click_action(page, "Клюёт")
    task(page, "Маршрут пройден")
    assert page.evaluate("__outing.state.caught===1 && __outing.state.money===705")
    assert page.locator("#outingRoute").is_hidden()
    assert page.evaluate("document.querySelector('#c').getContext('webgl2').getError()===0")
    if OUT:
        page.screenshot(path=str(path / "route-finished.png"))
        (path / "result.json").write_text(json.dumps({"route": "passed", "scanStreaming": "passed"}))
    assert not errors, errors
    b.close()
    print("route advances through four stages, resumes after pause and pays one reward", flush=True)
