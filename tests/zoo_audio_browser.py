"""Measure the zoo models and real Web Audio playback in desktop and touch Chrome."""

import json
import os
from pathlib import Path
import tempfile

from playwright.sync_api import TimeoutError as PlaywrightTimeout, expect, sync_playwright


BASE = os.environ.get("PARK_URL", "http://127.0.0.1:8791").rstrip("/")
OUT = Path(os.environ.get("PARK_ZOO_AUDIO_OUT", tempfile.mkdtemp(prefix="park-zoo-audio-")))
APPROACHES = {
    "giraffe": (-120, -181),
    "zebra": (-145, -129),
    "lion": (-69, -121),
    "elephant": (-125, -57),
    "monkey": (-48, -49),
    "flamingo": (0, -166),
}

# Observe the browser's real source, stereo panner and bus. An unconnected analyser
# can read the individual call without picking up footsteps or the ambient bed.
AUDIO_PROBE = """() => {
  const edges = new WeakMap(), fingerprints = new Map(), calls = [];
  const connect = AudioNode.prototype.connect, start = AudioBufferSourceNode.prototype.start;
  AudioNode.prototype.connect = function(destination, ...args) {
    edges.set(this, destination);
    return connect.call(this, destination, ...args);
  };
  AudioBufferSourceNode.prototype.start = function(...args) {
    if (this.buffer && window.ParkZoo?.voices) {
      const {sampleRate, length} = this.buffer;
      const samples = this.buffer.getChannelData(0);
      for (const [kind, spec] of Object.entries(ParkZoo.voices)) {
        if (Math.abs(length - Math.ceil(spec.duration * sampleRate)) > 1) continue;
        const key = kind + ':' + sampleRate;
        if (!fingerprints.has(key)) {
          const voice = ParkZoo.voice(kind, sampleRate);
          fingerprints.set(key, Array.from({length:16}, (_, i) => voice[Math.floor(voice.length*(i+1)/17)]));
        }
        const matches = fingerprints.get(key).every((sample, i) =>
          Math.abs(sample - samples[Math.floor(length*(i+1)/17)]) < .00001);
        if (!matches) continue;
        const gain = edges.get(this), panner = edges.get(gain);
        const wildlife = edges.get(panner), master = edges.get(wildlife);
        const analyser = this.context.createAnalyser();
        analyser.fftSize = 512;
        connect.call(panner, analyser);
        const call = {kind, gain, panner, wildlife, master, peak:0, ended:false,
          started:this.context.currentTime, endedAt:null, duration:this.buffer.duration};
        calls.push(call);
        const wave = new Float32Array(analyser.fftSize);
        const measure = setInterval(() => {
          analyser.getFloatTimeDomainData(wave);
          for (const value of wave) call.peak = Math.max(call.peak, Math.abs(value));
        }, 16);
        this.addEventListener('ended', () => {
          call.ended = true;
          call.endedAt = this.context.currentTime;
          clearInterval(measure);
        }, {once:true});
        break;
      }
    }
    return start.apply(this, args);
  };
  window.zooProbe = {
    calls,
    read(index) {
      const {kind, gain, panner, wildlife, master, peak, ended, started, endedAt, duration} = calls[index];
      return {kind, gain:gain.gain.value, pan:panner.pan.value, wildlife:wildlife.gain.value,
        master:master.gain.value, peak, ended, played:endedAt === null ? null : endedAt-started, duration};
    },
  };
}"""


def gl_ok(page):
    status = page.evaluate("""() => {
      const gl = document.querySelector('#c').getContext('webgl2');
      return {lost:gl.isContextLost(), error:gl.getError(), failures:__stats.streaming.failures};
    }""")
    assert status == {"lost": False, "error": 0, "failures": 0}, status


def position(page, kind, spot=None, heading=None):
    page.evaluate("""({kind, spot, heading}) => {
      const pen = ParkZoo.pens.find(p => p.id === kind);
      const [x,z] = spot;
      const yaw = heading ?? Math.atan2(pen.x-x, z-pen.z);
      Object.assign(__car,{x,z,heading:yaw,v:0,steer:0});
      Object.assign(__cam,{yaw,orbit:0,dist:5,pitch:.10,top:false});
      __zoo().voiceWait.fill(1000);
    }""", {"kind": kind, "spot": spot or APPROACHES[kind], "heading": heading})
    page.wait_for_timeout(220)  # Allow the mixer to update its listener orientation.


def arm(page, kind):
    return page.evaluate("""kind => {
      const index = zooProbe.calls.length;
      const pen = ParkZoo.pens.findIndex(p => p.id === kind);
      __zoo().voiceWait.fill(1000);
      __zoo().voiceWait[pen] = 0;
      return index;
    }""", kind)


def hear(page, kind):
    index = arm(page, kind)
    try:
        page.wait_for_function("""([i,k]) => {
          const call = zooProbe.calls[i];
          return call?.kind === k && call.peak > .0003;
        }""", arg=[index, kind], timeout=7000)
    except PlaywrightTimeout as error:
        actual = page.evaluate("""([i,k]) => ({mode:__game.mode, ready:__parkAudio.ready(),
          position:[__car.x,__car.z], calls:zooProbe.calls.slice(i).map(c=>[c.kind,c.peak]),
          distances:__zoo().animals.filter(a=>a.species===k)
            .map(a=>Math.hypot(a.x-__car.x,a.z-__car.z))})""", [index, kind])
        raise AssertionError({"expected_voice":kind,"actual":actual}) from error
    return index, page.evaluate("i=>zooProbe.read(i)", index)


def ended(page, index, interrupted=False):
    page.wait_for_function("i=>zooProbe.calls[i]?.ended", arg=index, timeout=5000)
    result = page.evaluate("i=>zooProbe.read(i)", index)
    if interrupted:
        assert result["played"] < result["duration"] * .8, result
    return result


def slider(page, name, value):
    # Native keyboard input exercises the same handler as dragging the slider.
    locator = page.locator("#" + name)
    if value == 20:
        for _ in range(8):
            locator.press("PageDown")
    else:
        locator.press("End" if value == 100 else "Home")
    expect(locator).to_have_value(str(value))
    expect(page.locator("#" + name + "V")).to_have_text(f"{value}%")
    locator.blur()


def quiet(page, kind):
    index = arm(page, kind)
    page.wait_for_timeout(450)
    assert page.evaluate("zooProbe.calls.length") == index
    # Remove the forced attempt before enabling sound again. Otherwise the next
    # frame can start it before hear() records the initial call count.
    page.evaluate("__zoo().voiceWait.fill(1000)")


def report_gains(page, index, master=None, wildlife=None):
    try:
        page.wait_for_function("""({i,master,wildlife}) => {
          const state=zooProbe.read(i);
          return (master==null||Math.abs(state.master-master)<.025) &&
            (wildlife==null||Math.abs(state.wildlife-wildlife)<.025);
        }""", arg={"i": index, "master": master, "wildlife": wildlife}, timeout=2500)
    except PlaywrightTimeout as error:
        actual = page.evaluate("""i=>({call:zooProbe.read(i), mode:__game.mode,
          master:document.querySelector('#masterVolume').value,
          environment:document.querySelector('#environmentVolume').value})""", index)
        raise AssertionError({"expected_master":master,"expected_environment":wildlife,"actual":actual}) from error
    return page.evaluate("i=>zooProbe.read(i)", index)


def set_hidden(page, hidden):
    # Chrome headless may keep both Playwright pages visible. Override only the
    # read-only browser property to exercise the production visibility handler.
    page.evaluate("""hidden => {
      if (hidden) Object.defineProperty(document, 'hidden', {configurable:true,get:()=>true});
      else delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    }""", hidden)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    errors = []
    report = {"species": {}}
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="chrome", headless=True)
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.add_init_script("(" + AUDIO_PROBE + ")()")
        page.goto(BASE + "/park.html?outingtest=1", wait_until="domcontentloaded")
        page.wait_for_function("window.__stats?.car && __stats.streaming.pending===0", timeout=90000)
        species = page.evaluate("Object.keys(window.ParkZoo?.voices || {})")
        assert set(species) == set(APPROACHES), species
        page.locator("#sound").check()
        if not page.locator("#visitZoo").is_visible():
            page.locator("#newGame").click()
        page.locator("#visitZoo").click()
        page.wait_for_function("__game.mode==='free' && __parkAudio.ready()")
        assert page.evaluate("__zoo().animals.length") == 25
        slider(page, "masterVolume", 100)
        slider(page, "environmentVolume", 100)

        for kind in APPROACHES:
            position(page, kind)
            page.wait_for_function("__stats.zoo.visible>0 && __stats.zoo.triangles>0")
            index, sound = hear(page, kind)
            assert sound["gain"] > 0 and sound["master"] > 0 and sound["wildlife"] > 0, sound
            report["species"][kind] = sound
            if kind in {"giraffe", "zebra", "elephant"}:
                page.screenshot(path=str(OUT / (kind + ".png")))
            ended(page, index)
            print("Audible model:", kind, flush=True)

        # Rotate and then move during the same roar so gain and pan cannot pass
        # merely because the next source was initialized in another position.
        position(page, "lion", heading=0)
        index, report["near"] = hear(page, "lion")
        assert report["near"]["pan"] > .15, report["near"]
        page.evaluate("__cam.orbit=Math.PI")
        page.wait_for_function("i=>!zooProbe.calls[i].ended && zooProbe.read(i).pan < -.15", arg=index, timeout=2200)
        report["turned"] = page.evaluate("i=>zooProbe.read(i)", index)
        page.evaluate("Object.assign(__car,{x:-94,z:-111})")
        page.wait_for_function("""([i,near]) =>
            !zooProbe.calls[i].ended && zooProbe.read(i).gain < near*.75""",
            arg=[index, report["near"]["gain"]], timeout=2200)
        report["far"] = page.evaluate("i=>zooProbe.read(i)", index)
        assert page.evaluate("zooProbe.calls.length") == index + 1
        ended(page, index)
        print("Same roar pans and attenuates", flush=True)

        position(page, "lion")
        index, _ = hear(page, "lion")
        slider(page, "masterVolume", 20)
        reduced = report_gains(page, index, master=.176)
        ended(page, index)
        slider(page, "masterVolume", 100)

        index, _ = hear(page, "lion")
        slider(page, "environmentVolume", 0)
        report["volume"] = {"master_reduced": reduced, "environment_muted": report_gains(page, index, wildlife=0)}
        print("Master and environment gains verified", flush=True)
        quiet(page, "lion")
        slider(page, "environmentVolume", 100)
        ended(page, index)

        position(page, "lion")
        index, _ = hear(page, "lion")
        slider(page, "masterVolume", 0)
        report["master_off"] = ended(page, index, interrupted=True)
        report_gains(page, index, master=0)
        quiet(page, "lion")
        slider(page, "masterVolume", 100)

        index, _ = hear(page, "lion")
        page.locator("#sound").uncheck()
        report["sound_off"] = ended(page, index, interrupted=True)
        report_gains(page, index, master=0)
        quiet(page, "lion")
        page.locator("#sound").check()
        index, _ = hear(page, "lion")
        ended(page, index)

        index, _ = hear(page, "lion")
        page.locator("#menu").click()
        expect(page.locator("#overlay")).to_be_visible()
        report["menu"] = ended(page, index, interrupted=True)
        report_gains(page, index, master=0)
        quiet(page, "lion")
        page.locator("#walk").click()
        page.wait_for_function("__game.mode==='free' && __parkAudio.ready()")
        index, _ = hear(page, "lion")
        ended(page, index)

        index, _ = hear(page, "lion")
        set_hidden(page, True)
        report["visibility"] = ended(page, index, interrupted=True)
        report_gains(page, index, master=0)
        quiet(page, "lion")
        set_hidden(page, False)
        index, _ = hear(page, "lion")
        ended(page, index)

        page.locator("#menu").click()
        page.locator("#newGame").click()
        page.locator("#newWalk").click()
        page.wait_for_function("__game.mode==='walk'")
        position(page, "lion", heading=0)
        before = page.evaluate("[__car.x,__car.z]")
        page.keyboard.down("w")
        try:
            page.wait_for_function("p=>Math.hypot(__car.x-p[0],__car.z-p[1])>.35", arg=before)
            index, report["while_walking"] = hear(page, "lion")
        finally:
            page.keyboard.up("w")
        ended(page, index)
        gl_ok(page)
        page.close()

        phone = browser.new_page(viewport={"width":390,"height":844}, is_mobile=True, has_touch=True)
        phone.on("pageerror", lambda error: errors.append(str(error)))
        phone.goto(BASE + "/park.html?preview=zoo&sound=0")
        phone.wait_for_function("__stats?.zoo?.visible>0", timeout=60000)
        expect(phone.locator('#pad [data-k="up"]')).to_be_visible()
        assert phone.evaluate("document.documentElement.scrollWidth <= innerWidth")
        gl_ok(phone)
        phone.screenshot(path=str(OUT / "mobile.png"))
        assert not errors, errors
        browser.close()

    (OUT / "audio.json").write_text(json.dumps(report, indent=2) + "\n")
    print("PASS: six zoo voices, spatial audio, volume, mute, menu, visibility, walking and mobile", OUT, flush=True)


if __name__ == "__main__":
    main()
