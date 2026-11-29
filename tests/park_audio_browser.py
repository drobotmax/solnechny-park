"""Exercise real Web Audio playback, late loads, mobile unlock and the mixer."""
import json
import os

from playwright.sync_api import sync_playwright

from audio_trace import TRACE


base = os.environ.get("PARK_URL", "http://127.0.0.1:8791") + "/park.html"
query = "outingtest=1&sound=1&grain=0"
errors = []


def load(page, location=""):
    page.add_init_script(TRACE)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(f"{base}?{query}{location}")
    page.wait_for_function("__stats?.car && !document.querySelector('#walk').disabled", timeout=60000)
    assert page.evaluate("__audioTrace.files.length===0 && __audioTrace.clips.length===0")


def move(page, distance):
    start = page.evaluate("__car.odo")
    page.keyboard.down("w")
    page.wait_for_function("start => __car.odo > start + " + str(distance), arg=start, timeout=9000)
    page.keyboard.up("w")


with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", headless=True)
    page = browser.new_page(viewport={"width":1280,"height":800})
    load(page)
    page.locator("#walk").click()
    page.wait_for_function("__game.mode==='walk'")
    move(page, 3.2)
    page.wait_for_timeout(300)
    steps = page.evaluate("__audioTrace.clips.filter(item=>item.name?.startsWith('step-hard-'))")
    assert len(steps) >= 4, steps
    assert len({item["name"] for item in steps}) >= 3, steps
    assert page.evaluate("__audioTrace.oscillators.length") == 0
    assert page.evaluate(".04 < __audioTrace.peak && __audioTrace.peak < .82")
    page.wait_for_function("__parkAudio.stats().loops.includes('wind')")

    # Mute and unmute before the first decoded one-shot reaches the mixer.
    stale = page.evaluate("""async () => {
      const trace=__audioTrace, audio=__parkAudio, start=performance.now();
      const options={visible:true,active:true,volume:82,ambience:72};
      const delay=await new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(Error('Cafe cue did not decode')),3500);
        trace.onDecode=name=>{
          if (name!=='serve-1.mp3') return;
          clearTimeout(timer);
          delete trace.onDecode;
          audio.configure({...options,enabled:false});
          audio.configure({...options,enabled:true});
          resolve(performance.now()-start);
        };
        audio.shot('serve');
      });
      await new Promise(resolve=>setTimeout(resolve,80));
      const plays=trace.events('serve').length;
      audio.shot('serve');
      return {delay,plays};
    }""")
    assert stale["delay"] < 260 and stale["plays"] == 0, stale
    page.wait_for_function("__audioTrace.level('serve')>.003")

    page.locator("#menu").click()
    page.wait_for_function("__parkAudio.stats().voices===0 && __parkAudio.stats().loops.length===0")
    page.wait_for_timeout(400)
    assert page.evaluate("__audioMeter()") < .001
    page.locator('[data-menu-view="settings"]').click()
    page.locator("#masterVolume").fill("57")
    page.locator("#environmentVolume").fill("38")
    saved = page.evaluate("JSON.parse(localStorage.getItem('pixel-park'))")
    assert (saved["masterVolume"],saved["environmentVolume"]) == (57,38)
    page.locator('[data-menu-view="home"]').click()
    page.locator("#walk").click()
    page.wait_for_function("__parkAudio.stats().loops.includes('wind')")
    page.locator("#menu").click()
    page.locator('[data-menu-view="settings"]').click()
    page.locator("#sound").uncheck()
    page.locator('[data-menu-view="home"]').click()
    page.locator("#walk").click()
    before = page.evaluate("__audioTrace.clips.length")
    move(page, 1.6)
    assert page.evaluate("__audioTrace.clips.length") == before
    assert page.evaluate("__audioMeter()") < .001
    page.close()

    # The first trusted gesture unlocks directly at the pier, including on touch.
    phone = browser.new_page(viewport={"width":390,"height":844},is_mobile=True,has_touch=True,device_scale_factor=3)
    late = []
    phone.route("**/assets/audio/park/shore.mp3", lambda route: late.append(route))
    load(phone, "&tour=catamarans")
    phone.locator("#outingAction").tap()
    phone.wait_for_function("__outing.state.mode==='sail'")
    phone.wait_for_function("__audioTrace.clips.some(c=>c.name==='board-1.mp3')")
    assert late
    phone.locator("#menu").tap()
    late[0].continue_()
    phone.wait_for_function("__audioTrace.files.includes('shore.mp3')")
    phone.wait_for_timeout(400)
    assert not phone.evaluate("__audioTrace.clips.some(c=>c.name==='shore.mp3')")
    assert phone.evaluate("__audioMeter()") < .001
    phone.locator("#walk").tap()
    phone.wait_for_function("__parkAudio.stats().loops.includes('shore')")
    phone.locator("#outingAction").tap()
    phone.wait_for_function("__outing.state.mode==='walk'")
    phone.wait_for_function("__audioTrace.clips.some(c=>c.name==='latch-1.mp3')")
    # A suspended context must preserve the sound of the action that resumes it.
    before = phone.evaluate("__audioTrace.events('board').length")
    phone.evaluate("__audioTrace.context.suspend()")
    phone.keyboard.press("e")
    phone.wait_for_function("__outing.state.mode==='sail'")
    phone.wait_for_function("n=>__audioTrace.events('board').length===n+1", arg=before, timeout=3500)
    assert phone.evaluate("document.documentElement.scrollWidth===innerWidth")
    assert not errors, errors
    browser.close()
print(json.dumps({"steps":len(steps),"distinct":len({item["name"] for item in steps}),
                  "menuMute":True,"soundOff":True,"touch":True,"lateShorePaused":True,
                  "resumeAction":True,"staleCue":stale}))
