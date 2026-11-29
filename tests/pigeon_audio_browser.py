"""Regression: quiet recorded pigeon calls have long gaps and respect mute."""

import os
from itertools import pairwise

from playwright.sync_api import sync_playwright

from audio_trace import TRACE


with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", headless=True)
    page = browser.new_page()
    page.add_init_script(TRACE)
    page.goto(os.environ.get("PARK_URL", "http://127.0.0.1:8791") + "/park.html")
    page.wait_for_function("window.__stats?.car", timeout=90000)
    page.click("#free")
    page.evaluate("""() => {
      const pop=__pigeons(), dogs=window.__dogs?.().dogs || [];
      dogs.forEach(d=>d.pause=1000);
      const g=pop.groups.find(g=>g.size==='large' && dogs.every(d=>Math.hypot(d.x-g.x,d.z-g.z)>40));
      pop.groups=[g];pop.birds=g.birds;g.birds.forEach(d=>{d.flock=0;d.pause=1000;d.flight=null;});
      __car.x=g.x-18;__car.z=g.z;__car.v=0;
    }""")
    page.wait_for_function("__audioTrace.events('pigeon').length>=2", timeout=28000)
    calls = page.evaluate("__audioTrace.events('pigeon')")
    names = {clip["name"] for clip in calls}
    assert names == {"pigeon-1.mp3", "pigeon-2.mp3"}, calls
    assert all(7.5 <= b["at"] - a["at"] <= 15 for a, b in pairwise(calls)), calls
    assert all(1 <= clip["length"] <= 1.2 for clip in calls), calls
    peak = page.evaluate("__audioTrace.level('pigeon')")
    assert 0.005 <= peak <= 0.065, f"Recorded coo peak at 18 m: {peak:.5f}"
    page.uncheck("#sound")
    before = page.evaluate("__audioTrace.clips.length")
    page.wait_for_timeout(450)
    assert page.evaluate("__audioMeter()") < .001
    page.wait_for_timeout(1800)
    assert page.evaluate("__audioTrace.clips.length") == before
    print("PASS: two quiet recorded coos at 18 m, 8–14 second gaps and mute", peak, flush=True)
    browser.close()
