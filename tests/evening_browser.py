"""Native Chrome evidence for the ordinary evening walk and the pier reflections."""
import io
import json
import math
import os
import tempfile
from pathlib import Path

from PIL import Image, ImageChops, ImageStat
from playwright.sync_api import sync_playwright


BASE = os.environ.get("PARK_URL", "http://127.0.0.1:8791").rstrip("/")
OUT = Path(os.environ.get("PARK_EVENING_OUT") or tempfile.mkdtemp(prefix="park-evening-"))
CLOCK = """Object.defineProperty(window,'ParkAtmosphere',{configurable:true,set(value){
  const build=value.eveningClock;
  value.eveningClock=()=>window.eveningProbe=build();
  Object.defineProperty(this,'ParkAtmosphere',{value,configurable:true});
}})"""


def open_evening(page, options=""):
    page.add_init_script(CLOCK)
    page.goto(BASE + "/park.html?tour=evening&outingtest=1&sound=0" + options, wait_until="domcontentloaded")
    page.wait_for_function("window.__stats?.car && window.__game?.mode==='walk' && __stats.evening?.seconds>=60",
                           timeout=90000)


def set_time(page, seconds):
    page.evaluate("""seconds=>{
      eveningProbe.reset();
      for(let i=0;i<seconds*10;i++) eveningProbe.tick(.1,true);
    }""", seconds)
    page.wait_for_timeout(140)


def image(page, name):
    data = page.locator("#c").screenshot()
    (OUT / (name + ".png")).write_bytes(data)
    return Image.open(io.BytesIO(data)).convert("RGB")


def walk_to(page, target, tolerance=.65, timeout=20000):
    x, z = target
    page.evaluate("Object.assign(__cam,{orbit:0,pitch:.07})")
    page.keyboard.down("w")
    try:
        page.wait_for_function("""([x,z,limit])=>{
          const dx=x-__car.x,dz=z-__car.z;
          if(Math.hypot(dx,dz)<limit)return true;
          __cam.yaw=Math.atan2(dx,-dz);
          return false;
        }""", arg=[x, z, tolerance], timeout=timeout, polling=50)
    except Exception as error:
        raise AssertionError({"waypoint":target,"position":page.evaluate("[__car.x,__car.z]")}) from error
    finally:
        page.keyboard.up("w")
    print("Walked to", target, flush=True)


def point_boat_at_shore(page):
    page.evaluate("""() => {
      const aim=Math.atan2(220-__car.x,__car.z+240)-.50;
      Object.assign(__cam,{yaw:__car.heading,orbit:aim-__car.heading,pitch:.19,dist:4.1,top:false});
    }""")


def board(page):
    # The live boarding point is a spot on the pier; use the same E action as a player.
    page.wait_for_function("__outing.prompt()?.id==='boat'",timeout=6000)
    page.keyboard.press("e")
    page.wait_for_function("__outing.state.mode==='sail'")


def move_boat_out(page):
    # At the mooring the hull hides the nearest reflections. Use the normal
    # paddle and brake actions before orbiting back toward the shore.
    page.keyboard.down("w")
    try:
        page.wait_for_function("__car.x>=248",timeout=18000)
    finally:
        page.keyboard.up("w")
    page.keyboard.down("Shift")
    try:
        page.wait_for_function("Math.abs(__car.v)<.1",timeout=10000)
    finally:
        page.keyboard.up("Shift")
    point_boat_at_shore(page)


def warm_pixels(frame, region, minimum=110):
    return sum(r>minimum and r>g*1.29 and r>b*1.62 for r,g,b in frame.crop(region).getdata())


def gl_ok(page):
    status=page.evaluate("""() => {
      const gl=document.querySelector('#c').getContext('webgl2');
      return [gl.getError(),gl.isContextLost(),__stats.streaming.failures];
    }""")
    assert status==[0,False,0],status


def main():
    OUT.mkdir(parents=True,exist_ok=True)
    errors=[]
    report={}
    with sync_playwright() as p:
        browser=p.chromium.launch(channel="chrome",headless=True)
        desktop=browser.new_page(viewport={"width":1280,"height":800})
        desktop.on("pageerror",lambda e:errors.append(str(e)))
        open_evening(desktop)
        start=desktop.evaluate("[__car.x,__car.z,__stats.evening.seconds]")
        assert math.hypot(start[0]-139,start[1]+238)<.8 and start[2]<71,start
        report["start"]=start

        # Keep the same café camera for daylight, early sunset and lit panes.
        set_time(desktop,0)
        day=image(desktop,"cafe-day")
        set_time(desktop,60)
        early=image(desktop,"cafe-early")
        set_time(desktop,126)
        late=image(desktop,"cafe-dusk")
        region=(392,127,1020,368)
        report["cafe_warm_pixels"]=[warm_pixels(frame,region) for frame in (day,early,late)]
        assert report["cafe_warm_pixels"][2]-report["cafe_warm_pixels"][0]>1000,report
        difference=ImageStat.Stat(ImageChops.difference(day,early).crop((420,400,850,700))).mean
        assert sum(difference)>3,difference

        set_time(desktop,60)
        # Keep moving on the public paths around the southern side of the café.
        for target in [(139,-250.5),(138.5,-251),(139.5,-252),(157,-252),(170.5,-252.5),
                       (188,-252.5),(205.5,-252),(218,-240)]:
            walk_to(desktop,target,tolerance=.29)
            desktop.wait_for_timeout(150)
        report["walk_end"]=desktop.evaluate("[__car.x,__car.z,__stats.evening.seconds]")
        assert report["walk_end"][2]>80,report
        image(desktop,"approach")

        dock_route=desktop.evaluate("""() => {
          const d=ParkOuting.dock,v=__outing.state.vessels.find(v=>v.kind==='boat');
          return [ParkOuting.local(d,0,-.8),ParkOuting.local(d,0,-8),ParkOuting.local(d,0,-16),v.board]
            .map(p=>[p.x,p.z]);
        }""")
        for target in dock_route:
            walk_to(desktop,target,tolerance=.48)
        board(desktop)
        move_boat_out(desktop)
        desktop.wait_for_function("__stats.reflection?.calls>0")
        set_time(desktop,0)
        boat_day=image(desktop,"boat-day")
        set_time(desktop,126)
        boat=image(desktop,"boat-reflections")
        report["mirror"]=desktop.evaluate("__stats.reflection")
        assert report["mirror"]["triangles"]>0
        desktop.locator("#menu").click()
        before=desktop.evaluate("eveningProbe.time()")
        desktop.wait_for_timeout(350)
        assert desktop.evaluate("eveningProbe.time()")==before
        desktop.locator("#walk").click()
        desktop.wait_for_function("time=>eveningProbe.time()>time",arg=before)
        print("Walk resumed", flush=True)
        if not desktop.locator("#night").is_visible():
            desktop.locator("#toggle").click()
        desktop.locator("#night").check()
        night=desktop.evaluate("({sample:__stats.evening,seconds:eveningProbe.time()})")
        desktop.wait_for_timeout(220)
        assert desktop.evaluate("eveningProbe.time()")==night["seconds"]
        desktop.locator("#night").uncheck()
        desktop.evaluate("""() => {
          Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});
          document.dispatchEvent(new Event('visibilitychange'));
        }""")
        hidden_time=desktop.evaluate("eveningProbe.time()")
        desktop.wait_for_timeout(280)
        assert desktop.evaluate("eveningProbe.time()")==hidden_time
        desktop.evaluate("""() => {
          delete document.hidden;
          document.dispatchEvent(new Event('visibilitychange'));
        }""")
        desktop.wait_for_function("t=>eveningProbe.time()>t",arg=hidden_time)
        gl_ok(desktop)
        print("Night and visibility checks passed", flush=True)
        desktop.close()

        # Recreate the same docked boat view using the standard boarding action.
        # This comparison does not duplicate the actual keyboard walk above.
        without=browser.new_page(viewport={"width":1280,"height":800})
        without.on("pageerror",lambda e:errors.append(str(e)))
        open_evening(without,"&reflections=0")
        without.evaluate("""() => {
          const vessel=__outing.state.vessels.find(v=>v.kind==='boat');
          Object.assign(__car,vessel.board,{heading:vessel.heading,v:0});
        }""")
        board(without)
        move_boat_out(without)
        set_time(without,126)
        no_mirror=image(without,"boat-reflections-off")
        assert without.evaluate("__stats.reflection===null")
        region=(780,370,1100,640)
        report["water_warm_pixels"]=[warm_pixels(frame,region,100) for frame in (boat_day,boat,no_mirror)]
        day_pixels, glow_pixels, disabled_pixels=report["water_warm_pixels"]
        assert glow_pixels>max(day_pixels,disabled_pixels)+1000,report
        windows=(550,200,850,255)
        report["facade_warm_pixels"]=[warm_pixels(frame,windows) for frame in (boat_day,boat,no_mirror)]
        assert min(report["facade_warm_pixels"][1:])>report["facade_warm_pixels"][0]+500,report
        gl_ok(without)
        without.close()

        phone=browser.new_page(viewport={"width":390,"height":844},is_mobile=True,has_touch=True,
                               device_scale_factor=2)
        phone.on("pageerror",lambda e:errors.append(str(e)))
        open_evening(phone)
        set_time(phone,126)
        assert phone.locator('#pad [data-k="up"]').is_visible()
        assert phone.evaluate("document.documentElement.scrollWidth<=innerWidth")
        image(phone,"cafe-mobile")
        gl_ok(phone)
        phone.close()
        assert not errors,errors
        browser.close()
    (OUT / "validation.json").write_text(json.dumps(report,indent=2)+"\n")
    print(json.dumps(report),OUT,flush=True)


if __name__=="__main__":
    main()
