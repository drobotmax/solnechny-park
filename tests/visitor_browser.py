"""Meet and talk to a moving visitor on the forest trail in desktop and touch Chrome."""
import json
import os
from playwright.sync_api import sync_playwright

base = os.environ.get("PARK_URL", "http://127.0.0.1:8791")


def encounter(browser, touch):
    page = browser.new_page(viewport={"width": 390 if touch else 1140, "height": 844 if touch else 720},
                            is_mobile=touch, has_touch=touch)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(base + "/park.html?tour=forest&outingtest=1&sound=0", wait_until="domcontentloaded")
    page.wait_for_function("window.__visitorCrowd && __stats?.game?.mode==='walk' && __stats.streaming.pending===0",
                           timeout=100_000)
    # Start ahead of a walker on the straight, paved approach. They must have room to pass on both sides.
    page.wait_for_function("""() => {
      const candidates = [];
      for (const visitor of __visitors) {
        const a=__visitorCrowd.pose(visitor);
        if (!a || a.z<145 || a.z>214 || a.x<101 || a.x>122 || a.speed<.6) continue;
        const forward=Math.sin(a.heading)*visitor.dx-Math.cos(a.heading)*visitor.dz;
        if (Math.abs(forward)<.98) continue;
        const along=(a.x-visitor.x)*visitor.dx+(a.z-visitor.z)*visitor.dz;
        const remaining=forward>0 ? visitor.length-along : along;
        if (remaining<6) continue;
        const dx=visitor.dx*Math.sign(forward), dz=visitor.dz*Math.sign(forward);
        const x=a.x+dx*1.65, z=a.z+dz*1.65;
        if (__outing.walkBlocked(x,z) || Math.hypot(x-116.51,z-189.64)<5) continue;
        candidates.push({visitor,dx,dz,x,z});
      }
      candidates.sort((a,b)=>Math.abs(a.z-155)-Math.abs(b.z-155));
      if (!candidates.length) return false;
      const pick=candidates[0];
      Object.assign(__car,{x:pick.x,z:pick.z,heading:Math.atan2(-pick.dx,pick.dz),v:0});
      Object.assign(__cam,{yaw:__car.heading,orbit:0,pitch:.16,dist:4.4});
      window.encounter={...pick,min:Infinity,look:0,passed:false};
      function sample() {
        const e=window.encounter, a=__visitorCrowd.pose(e.visitor);
        const dx=a.x-__car.x, dz=a.z-__car.z;
        e.min=Math.min(e.min,Math.hypot(dx,dz));
        e.look=Math.max(e.look,Math.abs(a.lookYaw));
        e.passed=dx*e.dx+dz*e.dz>.46;
        if (!e.passed) requestAnimationFrame(sample);
      }
      sample();
      return true;
    }""", timeout=10_000)
    action = page.locator("#outingAction").filter(has_text="Поговорить")
    action.wait_for(timeout=14_000)
    line = page.evaluate("__outing.prompt().visitor")
    if touch:
        action.tap()
    else:
        page.keyboard.press("e")
    page.wait_for_function("line=>__outing.state.message===line", arg=line, timeout=4000)
    page.wait_for_function("encounter.passed", timeout=16_000)
    result = page.evaluate("""() => {
      const e=encounter, gl=document.querySelector('#c').getContext('webgl2');
      return {id:e.visitor.id, clearance:e.min, headTurn:e.look, gl:gl.getError(),
              lost:gl.isContextLost(), failures:__stats.streaming.failures};
    }""")
    assert result["clearance"] >= .56 and result["headTurn"] > .28, result
    assert result["gl"] == 0 and not result["lost"] and not result["failures"] and not errors, (result, errors)
    page.close()
    return result


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome", headless=True)
    for mode in ["desktop", "touch"]:
        print(json.dumps({mode: encounter(browser, mode == "touch")}), flush=True)
    browser.close()
