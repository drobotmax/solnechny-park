"""Ride out of the original park and check streamed surfaces and saves in Chrome."""
import json
import math
import os
from pathlib import Path
import tempfile

from playwright.sync_api import expect, sync_playwright

from profile_browser import enter_walk, open_map, read_record, wait_record


CITY_ROUTE = [
    [0, -475], [-8, -510], [-12, -537], [-7, -556], [-3, -568], [7, -579],
    [17, -601], [22, -608], [19, -620], [17, -628], [7, -641], [-3, -668],
    [5, -666], [27, -676], [21, -700], [20, -708], [39, -742], [30, -759],
    [18, -773], [17.5, -780],
]


def ride(page, route):
    # Rotate the camera toward the next mapped point. Keyboard input alone moves the player.
    page.evaluate("""route=>{
      const state=window.cityRide={step:0,maxSpeed:0,peakTiles:0,peakBytes:0,frames:[]};
      let previous=performance.now();
      function turn(now){
        if(window.cityRide!==state || state.step===route.length)return;
        if(state.frames.length<2000)state.frames.push(now-previous);
        previous=now;
        const [x,z]=route[state.step], car=__car;
        if(Math.hypot(car.x-x,car.z-z)<1.45 && ++state.step===route.length)return;
        const [tx,tz]=route[state.step], facing=Math.atan2(tx-car.x,car.z-tz);
        const open=[0,.58,-.58,1.05,-1.05].map(a=>facing+a).find(a=>
          !__outing.walkBlocked(car.x+Math.sin(a)*.67,car.z-Math.cos(a)*.67));
        __cam.yaw=open??facing;__cam.orbit=0;
        state.maxSpeed=Math.max(state.maxSpeed,car.v);
        state.peakTiles=Math.max(state.peakTiles,__stats.city.resident);
        state.peakBytes=Math.max(state.peakBytes,__stats.city.bytes);
        requestAnimationFrame(turn);
      }
      requestAnimationFrame(turn);
    }""", route)
    page.keyboard.down("w")
    try:
        page.wait_for_function("count=>cityRide.step===count", arg=len(route), timeout=120000)
    finally:
        page.keyboard.up("w")
    page.wait_for_function("__car.v<.05")
    return page.evaluate("""()=>{
      const {frames,...stats}=cityRide, ordered=frames.sort((a,b)=>a-b);
      return {...stats,p95FrameMs:ordered[Math.floor(ordered.length*.95)],car:__stats.car,city:__stats.city};
    }""")


def same_pose(page, saved):
    pose = page.evaluate("()=>({x:__car.x,z:__car.z,heading:__car.heading})")
    assert math.dist((pose["x"], pose["z"]), (saved["x"], saved["z"])) < .025, (pose, saved)
    assert abs(pose["heading"]-saved["heading"]) < .002, (pose, saved)
    return pose


def run(browser, out):
    context = browser.new_context(viewport={"width":960,"height":580})
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    open_map(page, "city")
    page.wait_for_function("__stats.city?.resident>=2 && __game.mode==='walk'")
    assert page.evaluate("__stats.car.cat") == 3
    page.evaluate("()=>__outing.club.restore({version:1,owned:true,equipped:true,bearings:true,trial:{won:true,best:10}})")
    outbound = ride(page, CITY_ROUTE)
    assert outbound["car"]["z"] < -768 and outbound["maxSpeed"] > 5
    assert outbound["car"]["y"] > 4, outbound
    assert outbound["peakTiles"] < outbound["city"]["total"]
    assert outbound["city"]["evicted"] > 0 and not outbound["city"]["failures"], outbound
    page.screenshot(path=str(out / "city-outbound.png"))
    page.keyboard.press("Escape")
    previous_revision = read_record(page)["revision"]
    page.locator("#saveWalk").click()
    saved = wait_record(page, equipped=True, after=previous_revision)
    assert saved["data"]["world"] == "city" and saved["data"]["position"]["z"] < -768
    tile = page.evaluate("""async ({x,z})=>{
      const m=await (await fetch('park/city/manifest.json')).json();
      const ix=Math.floor((x-m.origin[0])/m.size),iz=Math.floor((z-m.origin[1])/m.size);
      return m.tiles.find(t=>t.ix===ix && t.iz===iz).src;
    }""", saved["data"]["position"])
    print("Rode through the old map edge and loaded further city tiles.", flush=True)

    pattern = "**/park/city/" + tile
    page.route(pattern, lambda route: route.fulfill(status=503, body="tile unavailable"))
    open_map(page)
    assert page.evaluate("__catAt(18,-780)") == 13
    page.locator("#walk").click()
    expect(page.locator("#status")).to_contain_text("Квартал не загрузился", timeout=14000)
    assert read_record(page)["revision"] == saved["revision"]
    page.unroute(pattern)
    enter_walk(page)
    resumed = same_pose(page, saved["data"]["position"])
    assert page.evaluate("__outing.club.onSkates()")
    print("A failed tile kept the save intact. Retrying restored position and skates.", flush=True)

    page.keyboard.press("Escape")
    saved = read_record(page)
    open_map(page)
    other_tab = context.new_page()
    other_tab.goto(page.url.split("/park.html")[0]+"/park/city/manifest.json")
    newer = dict(saved["data"]["position"])
    newer["heading"] += .5 if newer["heading"] < 2.5 else -.5

    def update_during_load(route):
        other_tab.evaluate("""async pose=>{
          const profile=await new Promise((resolve,reject)=>{
            const request=indexedDB.open('solnechny-park-walk');
            request.onerror=()=>reject(request.error);
            request.onsuccess=()=>resolve(request.result);
          });
          await new Promise((resolve,reject)=>{
            const tx=profile.transaction('walk','readwrite'), store=tx.objectStore('walk'), get=store.get('current');
            get.onsuccess=()=>store.put({...get.result,revision:get.result.revision+1,
              data:{...get.result.data,position:pose}},'current');
            tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);
          });
          profile.close();
        }""", newer)
        route.continue_()

    page.route(pattern, update_during_load, times=1)
    enter_walk(page)
    same_pose(page, newer)
    other_tab.close()
    print("Resuming used the revision committed by the other tab during loading.", flush=True)

    inbound = ride(page, [*CITY_ROUTE[7:-1][::-1], [18,-604]])
    assert inbound["car"]["z"] > -607
    assert abs(inbound["car"]["y"]) < .02, inbound
    page.screenshot(path=str(out / "city-return.png"))
    quality = page.evaluate("""()=>{
      const gl=document.querySelector('#c').getContext('webgl2');
      return [gl.getError(),gl.isContextLost(),__stats.city.failures];
    }""")
    assert quality == [0, False, 0] and not errors, (quality, errors)
    context.close()
    return {"outbound":outbound,"resumed":resumed,"inbound":inbound}


if __name__ == "__main__":
    configured = os.environ.get("PARK_CITY_OUT")
    out = Path(configured or tempfile.mkdtemp(prefix="park-city-"))
    out.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="chrome", headless=True)
        report = run(browser, out)
        browser.close()
    (out / "report.json").write_text(json.dumps(report, indent=2))
    print(json.dumps(report, ensure_ascii=False))
