"""Native Chrome audio and actual dog/gull motion; start the local server first."""

import os
import tempfile
from itertools import pairwise
from pathlib import Path

from playwright.sync_api import sync_playwright

from audio_trace import TRACE

out = Path(tempfile.mkdtemp(prefix="park-animals-"))
print("Screenshots:", out, flush=True)
with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.add_init_script(TRACE)
    page.goto(os.environ.get("PARK_URL", "http://127.0.0.1:8791") + "/park.html")
    page.wait_for_function("window.__stats?.car", timeout=90000)
    page.click("#free")
    assert page.evaluate("__gulls().birds.length === __mallards().groups.length * 24 && __gulls().birds.length >= 72")
    assert page.evaluate(
        "async () => (await (await fetch('park/park.json')).json()).props.every(p=>p[0]!=='bench')"
    )
    page.evaluate("""() => {
      __dogs().dogs.forEach(d=>d.pause=1000);
      const d=__dogs().dogs[0];__car.x=d.x-7;__car.z=d.z;__car.v=0;
    }""")
    page.wait_for_timeout(400)
    pant_before = page.evaluate("__audioTrace.events('pant').length")
    page.wait_for_function("__audioTrace.events('bark').length>0", timeout=15000)
    page.wait_for_timeout(500)
    assert page.evaluate("__audioTrace.level('bark')") > 0.005
    page.wait_for_function(
        "!__dogs().dogs[0].barkSeries && __audioTrace.events('bark').length>=1", timeout=15000
    )
    barks = page.evaluate("__audioTrace.events('bark').map(clip=>clip.at)")
    bursts = [1]
    for a, b in pairwise(barks):
        if b - a > 0.95:
            bursts.append(1)
        else:
            bursts[-1] += 1
    assert 1 <= len(bursts) <= 2 and all(1 <= n <= 2 for n in bursts), bursts
    assert page.evaluate("__audioTrace.events('pant').length") == pant_before
    page.evaluate("__dogs().dogs[0].pause=0")
    page.wait_for_function(
        "n=>__audioTrace.events('pant').length>=n+3", arg=pant_before, timeout=10000
    )
    page.wait_for_timeout(300)
    pant_peak = page.evaluate("__audioTrace.level('pant')")
    assert 0.005 < pant_peak < 0.2, pant_peak
    intervals = page.evaluate(
        "__audioTrace.events('pant').slice(-3).map(clip=>clip.at)"
    )
    assert all(0.8 < b - a < 2.5 for a, b in pairwise(intervals)), intervals
    assert page.evaluate("__audioTrace.events('pant').every(clip=>.5<clip.length&&clip.length<.7)")
    page.evaluate("__dogs().dogs[0].pause=1000")
    page.wait_for_timeout(400)
    before = page.evaluate("__audioTrace.events('pant').length")
    page.wait_for_timeout(1800)
    assert page.evaluate("__audioTrace.events('pant').length") == before
    # Approaching a grounded flock starts a bark series immediately.
    barks_before_flock = page.evaluate("__audioTrace.events('bark').length")
    page.evaluate("""() => {
      const g=__pigeons().groups.find(g=>g.size==='large');
      const d=__dogs().dogs[0];d.x=g.x+3;d.z=g.z;d.pause=1000;d.barkWait=0;d.barkSeries=null;
      g.birds.forEach(b=>{b.flight=null;b.walk=null;b.x=b.homeX;b.z=b.homeZ;b.y=0;b.pause=1000;});
      __car.x=g.x-12;__car.z=g.z;__car.v=0;
    }""")
    page.wait_for_function(
        "n=>__audioTrace.events('bark').length>n && __dogs().dogs[0].barkWait>0",
        arg=barks_before_flock, timeout=2000,
    )
    # Isolate the next dive after the shared call cooldown expires.
    page.evaluate("__gulls().birds.forEach(d=>{d.wait=1000;d.dive=null;})")
    page.wait_for_timeout(8500)
    # A real gull enters a full dive, cries, touches water, and climbs again.
    page.evaluate("""() => {
      __gulls().birds.forEach(d=>{d.wait=1000;d.dive=null;});
      const d=__gulls().birds[0],g=__mallards().groups[0];d.wait=0;d.plunge=false;
      __car.x=g.shore[0];__car.z=g.shore[1];__car.v=0;
      __car.heading=Math.atan2(g.x-__car.x,-(g.z-__car.z));
      __cam.yaw=__car.heading;__cam.orbit=0;__cam.dist=3;__cam.pitch=-.12;
    }""")
    page.wait_for_function("__audioTrace.events('gull').length>0", timeout=5000)
    page.wait_for_timeout(800)
    assert page.evaluate("__audioTrace.level('gull')") > 0.0001
    page.screenshot(path=str(out / "gulls-diving.png"))
    page.wait_for_function("__gulls().birds[0].y<0", timeout=5000)
    page.screenshot(path=str(out / "gull-water.png"))
    page.wait_for_function(
        "__gulls().birds[0].dive===null && __gulls().birds[0].y>6", timeout=10000
    )
    page.set_viewport_size({"width": 390, "height": 844})
    page.screenshot(path=str(out / "gulls-mobile.png"))
    # Stand at the takeoff site: the birds must circle continuously, then return.
    page.evaluate("""() => {
      const dogs=__dogs().dogs;dogs.forEach(d=>d.pause=1000);
      const g=__pigeons().groups.find(g=>g.size==='large'&&dogs.every(d=>Math.hypot(d.x-g.x,d.z-g.z)>40));
      g.birds.forEach(d=>{d.flight=null;d.x=d.homeX;d.z=d.homeZ;d.y=0;d.pause=1000;d.walk=null;});
      window.__circlingGroup=g;window.__circlingBird=g.birds[0];
      window.__takeoffHome=[g.birds[0].x,g.birds[0].z];
      __car.x=g.x;__car.z=g.z;__car.v=0;
    }""")
    page.wait_for_function("__circlingBird.flight?.mode==='circle'", timeout=10000)
    positions = []
    for _ in range(5):
        positions.append(page.evaluate("[__circlingBird.x,__circlingBird.z]"))
        page.wait_for_timeout(500)
    assert all(
        ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) ** 0.5 > 1
        for a, b in pairwise(positions)
    ), positions
    page.wait_for_function("__circlingBird.flight?.angle>Math.PI*2", timeout=15000)
    page.evaluate("__car.x=__circlingGroup.x-30;__car.z=__circlingGroup.z;__car.v=0")
    page.wait_for_function("__circlingGroup.birds.every(d=>!d.flight)", timeout=15000)
    assert page.evaluate(
        "Math.hypot(__circlingBird.x-__takeoffHome[0],__circlingBird.z-__takeoffHome[1])<.05"
    )
    # Mute must suppress new animal voices, even with a dive due now.
    page.uncheck("#sound")
    before = page.evaluate("__audioTrace.clips.length")
    page.evaluate("__gulls().birds[0].wait=0;__dogs().dogs[0].pause=0")
    page.wait_for_timeout(2000)
    assert page.evaluate("__audioTrace.clips.length") == before
    page.check("#sound")
    page.click("#menu")
    before = page.evaluate("__audioTrace.clips.length")
    page.wait_for_timeout(1500)
    assert page.evaluate("__audioTrace.clips.length") == before
    assert not errors, errors
    print(
        "PASS: rare bark, breathing only while running, gull diving/cry/climb, mute/menu, no benches",
        flush=True,
    )
    print(page.evaluate("Object.fromEntries(['bark','pant','gull'].map(k=>[k,__audioTrace.level(k)]))"), flush=True)
    browser.close()
