"""Exercise city starts, wayfinding, streaming and saved walk recovery."""

import json
import os
from pathlib import Path
import tempfile

from playwright.sync_api import Error, expect, sync_playwright

from city_pilot_browser import ride, same_pose
from profile_browser import enter_walk, open_map, read_record, wait_record


def wait_start(page, district, previous):
    page.wait_for_function("__game.mode==='walk' && __stats.city?.total>15")
    saved = wait_record(page, after=previous)
    assert saved["data"]["preset"] == district and saved["data"]["world"] == "city", saved
    expect(page.locator("#cancelCityLoad")).to_be_hidden()
    return saved


def street_life(page, district):
    page.wait_for_function("""district=>{
        const scene=__stats.cityLife;
        return scene?.district===district && scene.tram>0 && scene.car>0 && scene.person>0;
    }""",arg=district,timeout=14000)
    return page.evaluate("__stats.cityLife")


def run(browser, out):
    page = browser.new_page(viewport={"width":1100,"height":650})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    open_map(page, "city")
    page.wait_for_function("__game.mode==='walk'")
    baseline = wait_record(page)
    manifest = page.evaluate("async()=>await (await fetch('park/city/manifest.json')).json()")
    tile = next(t for t in manifest["tiles"] if t["ix"] == -2 and t["iz"] == -3)
    pattern = "**/park/city/" + tile["src"]
    held = []
    page.route(pattern, lambda route: held.append(route))
    open_map(page, "city-selezneva")
    expect(page.locator("#cancelCityLoad")).to_be_visible()
    page.locator("#cancelCityLoad").click()
    for route in held:
        try:
            route.continue_()
        except Error:
            pass
    page.unroute(pattern)
    page.wait_for_function("__stats.city.pending===0")
    assert held and read_record(page) == baseline and page.evaluate("__game.mode") == "menu"
    expect(page.locator("#cancelCityLoad")).to_be_hidden()

    page.route(pattern, lambda route: route.fulfill(status=503, body="tile unavailable"))
    open_map(page, "city-selezneva")
    expect(page.locator("#status")).to_contain_text("Квартал не загрузился", timeout=14000)
    assert read_record(page) == baseline and page.evaluate("__game.mode") == "menu"
    expect(page.locator("#cancelCityLoad")).to_be_hidden()
    page.unroute(pattern)
    open_map(page)
    enter_walk(page)
    same_pose(page, baseline["data"]["position"])

    page.keyboard.press("Escape")
    current = read_record(page)
    page.locator("#newGame").click()
    page.locator('[data-start-tour="city-selezneva"]').click()
    north = wait_start(page, "city-selezneva", current["revision"])
    exact = manifest["starts"]["city-selezneva"]
    same_pose(page, dict(x=exact[0], z=exact[1], heading=exact[2]))
    page.wait_for_function("getComputedStyle(document.querySelector('#c')).opacity==='1'")
    north_life = street_life(page,"city-selezneva")
    page.screenshot(path=str(out/"selezneva.png"))
    places = page.locator("#outingPlaces")
    assert places.locator("optgroup[label='Город'] option").all_text_contents() == [
        "Мост к парку", "Айвазовского", "Селезнёва",
    ]
    places.select_option("city-selezneva")
    expect(page.locator("#outingDistance")).to_have_text("Вы на месте")
    expect(page.locator("#outingArrow")).to_be_hidden()
    places.select_option("city-aivazovsky")
    distance = page.evaluate("([x,z])=>Math.round(Math.hypot(__car.x-x,__car.z-z))",
                             manifest["starts"]["city-aivazovsky"])
    expect(page.locator("#outingDistance")).to_have_text(f"{distance} м")
    expect(page.locator("#outingArrow")).to_be_visible()
    expect(page.locator("#outingRoute")).to_be_hidden()
    page.locator("#outingRoute").evaluate("button=>button.click()")
    expect(places).to_have_value("city-aivazovsky")
    page.evaluate("()=>__outing.club.restore({version:1,owned:true,equipped:true,bearings:true})")
    crossed = ride(page, [[-899,-1760.5],[-895.3,-1768.8],[-890.8,-1779.2]])
    assert crossed["car"]["z"] < -1776 and crossed["maxSpeed"] > 4, crossed

    west_last = read_record(page)["revision"]
    open_map(page, "city-aivazovsky")
    west = wait_start(page, "city-aivazovsky", west_last)
    exact = manifest["starts"]["city-aivazovsky"]
    same_pose(page, dict(x=exact[0], z=exact[1], heading=exact[2]))
    page.wait_for_function("getComputedStyle(document.querySelector('#c')).opacity==='1'")
    west_life = street_life(page,"city-aivazovsky")
    page.screenshot(path=str(out/"aivazovsky.png"))
    assert page.evaluate("__stats.city.resident<__stats.city.total && __catAt(__car.x,__car.z)===2")
    assert page.evaluate("document.querySelector('#c').getContext('webgl2').getError()") == 0 and not errors, errors
    open_map(page, "walk")
    page.wait_for_function("__game.mode==='walk'")
    expect(page.locator("#outingRoute")).to_be_visible()
    page.locator("#outingRoute").click()
    expect(page.locator("#outingTask")).to_contain_text("1/")
    page.close()
    return {"tiles":len(manifest["tiles"]),"north":north["data"]["position"],"west":west["data"]["position"],
            "crossed":crossed,"streetLife":[north_life,west_life],"preservedCheckpoint":baseline["revision"]}


if __name__ == "__main__":
    output = Path(os.environ.get("PARK_CITY_OUT") or tempfile.mkdtemp(prefix="park-city-districts-"))
    output.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as pw:
        chrome = pw.chromium.launch(channel="chrome",headless=True)
        results = run(chrome,output)
        chrome.close()
    (output/"report.json").write_text(json.dumps(results,indent=2))
    print(json.dumps(results,ensure_ascii=False))
