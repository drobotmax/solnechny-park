"""Observe visitors using the real benches and counters in an unaccelerated WebGL walk."""
import json
import os
from playwright.sync_api import sync_playwright

base = os.environ.get("PARK_URL", "http://127.0.0.1:8791")
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome", headless=True)
    page = browser.new_page(viewport={"width": 1050, "height": 690})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(base + "/park.html?tour=visitors&outingtest=1&sound=0", wait_until="domcontentloaded")
    page.wait_for_function("window.__visitorCrowd && __stats?.car", timeout=100_000)
    assert page.evaluate("Array.isArray(window.__visitorPlaces) && __visitorPlaces.length>=5")
    assert page.evaluate("__stats.game.mode==='walk' && Math.hypot(__car.x-113.45,__car.z-162.25)<1.3")
    initial_money = page.evaluate("__outing.state.money")
    page.evaluate("""() => {
      const ids = new Map(__visitors.map(v=>[v.id,v]));
      const pose = id=>__visitorCrowd.pose(ids.get(id));
      const report = {seat:null,chat:null,coffee:null,stood:false,parted:false,walkedWithCup:false};
      const drawn={};
      const write=ParkVisitorModel.writePose;
      ParkVisitorModel.writePose=function(out,p,id) {
        write(out,p,id);
        if (p.sit>.93 || p.chat>.4 || p.hasCup && p.sip>.65) {
          drawn[id]={activity:p.activity,sit:p.sit,chat:p.chat,sip:p.sip,cup:p.hasCup};
        }
      };
      function sample() {
        const rows=__visitors.map(v=>({id:v.id,p:pose(v.id)})).filter(v=>v.p);
        for (const {id,p} of rows) {
          if (report.seat===null && p.activity==='sit' && p.sit>.98 && p.activityPlace==='forest-bench-1') {
            const seat=__visitorPlaces.find(s=>s.id===p.activityPlace);
            if (Math.hypot(p.x-seat.seatX,p.z-seat.seatZ)<.04) report.seat=id;
          }
          if (report.coffee===null && p.activity==='coffeeDrink' && p.hasCup && p.sip>.65) {
            const counter=__visitorPlaces.find(s=>s.id===p.activityPlace);
            if (counter?.kind==='coffee' && Math.hypot(p.x-counter.x,p.z-counter.z)<.16) {
              report.coffee=id; report.counter=counter.id;
            }
          }
          if (!report.chat && p.activity==='chat') {
            for (const {id:other,p:q} of rows) {
              if (id>=other || q.activity!=='chat') continue;
              const dx=q.x-p.x,dz=q.z-p.z, gap=Math.hypot(dx,dz);
              const facing=(s,sign)=>sign*(Math.sin(s.heading)*dx-Math.cos(s.heading)*dz)/gap;
              if (gap>.55 && gap<1.6 && facing(p,1)>.87 && facing(q,-1)>.87) report.chat=[id,other];
            }
          }
          if (id===report.seat && p.activity==='walk' && p.sit<.05 && p.speed>.1) report.stood=true;
          if (id===report.coffee && p.activity==='walk' && p.hasCup && p.speed>.1) report.walkedWithCup=true;
        }
        if (report.chat?.every(id=>pose(id).activity==='walk')) report.parted=true;
        requestAnimationFrame(sample);
      }
      window.routines={report,drawn,pose};
      sample();
    }""")
    page.wait_for_function("routines.report.seat!==null && routines.drawn[routines.report.seat]?.sit>.93",
                           timeout=50_000)
    page.evaluate("""() => {
      const p=routines.pose(routines.report.seat);
      for (const angle of [p.heading,p.heading+.48,p.heading-.48,p.heading+1.0]) {
        const x=p.x+Math.sin(angle)*1.08, z=p.z-Math.cos(angle)*1.08;
        if (__outing.walkBlocked(x,z)) continue;
        Object.assign(__car,{x,z,heading:angle+Math.PI,v:0});
        if (__outing.prompt()?.id==='visitor') return;
      }
      throw Error('No walkable approach to talk to seated visitor');
    }""")
    page.keyboard.press("e")
    page.wait_for_function("__outing.state.message.includes('скамейка')", timeout=3000)
    # Step away so the person can stand up and rejoin the public path.
    page.evaluate("Object.assign(__car,{x:113.45,z:162.25,v:0})")
    page.wait_for_function("routines.report.chat && routines.report.coffee!==null", timeout=110_000)
    page.evaluate("""() => {
      const p=routines.pose(routines.report.coffee);
      for (const turn of [-.45,.45,-1,1,Math.PI]) {
        const h=p.heading+Math.PI+turn, x=p.x+Math.sin(h)*3.2, z=p.z-Math.cos(h)*3.2;
        if (__outing.walkBlocked(x,z)) continue;
        const yaw=Math.atan2(p.x-x,z-p.z);
        Object.assign(__car,{x,z,heading:yaw,v:0});
        Object.assign(__cam,{yaw,orbit:.10,pitch:.14,dist:2.65,top:false});
        return;
      }
      throw Error('No vantage at the counter');
    }""")
    page.wait_for_function("routines.drawn[routines.report.coffee]?.cup", timeout=20_000)
    page.wait_for_function("routines.report.stood && routines.report.parted && routines.report.walkedWithCup",
                           timeout=130_000)
    result = page.evaluate("""() => ({...routines.report, places:__visitorPlaces.map(p=>p.id),
      money:__outing.state.money,gl:document.querySelector('#c').getContext('webgl2').getError(),
      lost:document.querySelector('#c').getContext('webgl2').isContextLost(),failures:__stats.streaming.failures})""")
    assert not errors and result["gl"] == 0 and not result["lost"] and result["failures"] == 0, (errors, result)
    assert result["money"] == initial_money, result
    print(json.dumps(result, ensure_ascii=False), flush=True)
    browser.close()
