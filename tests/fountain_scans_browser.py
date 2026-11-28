"""Verify the photographed fountains and the point fallback in the park's WebGL page."""

import json
import math
import os
from pathlib import Path

from playwright.sync_api import sync_playwright


BASE = os.environ.get("PARK_URL", "http://127.0.0.1:8791").rstrip("/")
OUT = os.environ.get("PARK_FOUNTAIN_OUT")
SITES = {"a": ("cascade", -40.2, -308.6), "b": ("round", -20.66, -314.62)}
DRAW_PROBE = """(() => {
    const proto = WebGL2RenderingContext.prototype;
    const draw = proto.drawArraysInstanced;
    proto.drawArraysInstanced = function(mode, first, vertices, count) {
        if (window.scanCalls && mode === this.TRIANGLE_STRIP && vertices === 4 && count > 100000) {
            scanCalls.push([count, this.isEnabled(this.DEPTH_TEST), this.isEnabled(this.BLEND),
                this.getParameter(this.DEPTH_WRITEMASK)]);
        }
        return draw.call(this, mode, first, vertices, count);
    };
})()"""


def open_park(page, extra=""):
    page.goto(f"{BASE}/park.html?tour=fountains&outingtest=1&sound=0{extra}")
    page.wait_for_function("__stats.car && __stats.gaussianScans", timeout=60_000)
    assert page.locator("#status").is_hidden()
    assert page.evaluate("__game.mode === 'walk'")
    assert page.evaluate("__stats.scans.every(scan => __outing.walkBlocked(...scan.at))")
    return page.evaluate("Object.fromEntries(__stats.scans.map(scan => [scan.id, scan.at]))")


def aim(page, at, x, z):
    heading = math.atan2(at[0] - x, z - at[1])
    page.evaluate("""([x,z,heading]) => {
        Object.assign(__car, {x, z, heading, v: 0});
        Object.assign(__cam, {yaw: heading, orbit: 0});
        window.__calibrationCamera = {x, z, heading, y: 1.59, pitch: -.09};
    }""", [x, z, heading])


def detailed(page, scan_id, minimum_sorts=1):
    page.wait_for_function("""([id,sorts]) => __stats.gaussianScans.some(scan =>
        scan.id === id && scan.splats > 100000 && scan.sorts >= sorts)""",
        arg=[scan_id, minimum_sorts], timeout=15_000)
    return page.evaluate("id => __stats.gaussianScans.find(scan => scan.id === id).sorts", scan_id)


def capture(page, name):
    page.wait_for_function("__stats.streaming.chunks > 0 && __stats.streaming.pending === 0", timeout=40_000)
    assert page.evaluate("""() => {
        const gl = document.querySelector('#c').getContext('webgl2');
        return gl.getError() === 0 && gl.isEnabled(gl.DEPTH_TEST) &&
            gl.getParameter(gl.DEPTH_WRITEMASK) && !gl.isEnabled(gl.BLEND) && !gl.isContextLost();
    }""")
    if OUT:
        output = Path(OUT)
        output.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=str(output / f"fidelity-{name}.png"))


def check_draw_order(page, expected):
    calls = page.evaluate("""() => new Promise(resolve => {
        window.scanCalls = [];
        requestAnimationFrame(() => {
            resolve(window.scanCalls);
            window.scanCalls = null;
        });
    })""")
    assert calls == [[count, True, True, False] for count in expected], calls


def frame_times(page):
    return page.evaluate("""() => new Promise(resolve => {
        const times = [];
        requestAnimationFrame(function step(now) {
            times.push(now);
            if (times.length < 42) return requestAnimationFrame(step);
            const gaps = times.slice(12).map((time,i) => time - times[i+11]).sort((a,b) => a-b);
            resolve({p50: gaps[15], p95: gaps[28]});
        });
    })""")


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel="chrome", headless=True)
    errors = []
    desktop = {"viewport": {"width": 1100, "height": 745}}
    phone = {"viewport": {"width": 390, "height": 844}, "device_scale_factor": 2,
             "is_mobile": True, "has_touch": True}
    results = {}
    for form, config in (("desktop", desktop), ("mobile", phone)):
        page = browser.new_page(**config)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.add_init_script(DRAW_PROBE)
        results[form] = {}
        for mode, extra in (("scan", ""), ("points", "&scan=points")):
            sites = open_park(page, f"&calibrate=1{extra}")
            scan_ids = SITES if form == "desktop" else ("b",)
            for scan_id in scan_ids:
                name, x, z = SITES[scan_id]
                aim(page, sites[scan_id], x, z)
                if mode == "scan":
                    detailed(page, scan_id)
                else:
                    assert page.evaluate("__stats.gaussianScans.length === 0 && __stats.scans.length === 2")
                capture(page, f"{name}-{form}-{mode}")
            results[form][mode] = frame_times(page)
            if mode == "scan" and form == "desktop":
                ax, az = sites["b"]
                _, bx, bz = SITES["b"]
                revision = detailed(page, "b")
                aim(page, (ax, az), 2 * ax - bx, 2 * az - bz)
                detailed(page, "b", revision + 1)
                capture(page, "round-orbit")
                aim(page, (ax, az), ax + 45, az)
                page.wait_for_function("__stats.gaussianScans.length === 0")
                aim(page, (ax, az), bx, bz)
                detailed(page, "b")
                aim(page, sites["a"], -22.7, -317.86)
                detailed(page, "a")
                detailed(page, "b")
                check_draw_order(page, [149597, 101060])
                aim(page, sites["b"], -54.6, -303.9)
                detailed(page, "a")
                detailed(page, "b")
                check_draw_order(page, [101060, 149597])
        page.close()
        print(form, json.dumps(results[form]), flush=True)
    browser.close()

assert not errors, errors
print("Fountain source, blend order, approach, orbit, retreat, collision and point fallback: PASS")
