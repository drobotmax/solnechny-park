"""Play two native WebGL feeding cycles from the public walking shortcut."""
import json
import os
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright

out = Path(os.environ.get('PARK_FEEDING_OUT') or tempfile.mkdtemp(prefix='park-feeding-'))
out.mkdir(parents=True, exist_ok=True)
errors = []
url = os.environ.get('PARK_URL', 'http://127.0.0.1:8791').rstrip('/')

with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome', headless=True)
    page = browser.new_page(viewport={'width': 1160, 'height': 730})
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(url + '/park.html?tour=feeding&outingtest=1&sound=1')
    page.wait_for_function(
        'window.__outing && window.__zoo?.().feeding && __stats?.game?.mode==="walk"',
        timeout=90000,
    )
    entrance = page.evaluate("""() => {
        const expected = ParkZooFeeding.start;
        const start = ParkZoo.start;
        const approach = [[start.x,start.z],[-98,-152],[-98,-142],[-113,-133],[-115,-110],
          [-95,-75],[-95,-60],[-112.5,-60],[expected.x,expected.z]];
        const closed=[];
        for (let i=1;i<approach.length;i++) {
          const [x,z]=approach[i-1], [a,b]=approach[i], steps=Math.ceil(Math.hypot(a-x,b-z)/.22);
          for (let n=0;n<=steps;n++) {
            const nx=x+(a-x)*n/steps,nz=z+(b-z)*n/steps;
            if (__outing.walkBlocked(nx,nz)) closed.push([nx,nz]);
          }
        }
        const trace={audio:null,keeper:null,cycles:{},phases:[]};
        window.__feedingTrace=trace;
        let last='';
        function sample(time) {
          const zoo=__zoo(), event=zoo.feeding;
          if (!trace.audio && __parkAudio.stats().loops.includes('zoo-cart')) {
            trace.audio={time,waypoint:event.index,drawn:__stats.zoo.keeperVisible};
          }
          if (!trace.keeper && __stats.zoo.keeperVisible) trace.keeper={time,waypoint:event.index};
          const key=event.cycle+':'+event.phase;
          if (key!==last) {trace.phases.push(key);last=key;}
          if (event.phase==='take' && !trace.cycles[event.cycle]) {
            const spectators=__visitors.map(v=>({id:v.id,pose:__visitorCrowd.pose(v)}))
              .filter(v=>v.pose?.activity==='watch');
            const photo=ParkZooFeeding.photo(zoo);
            trace.cycles[event.cycle]={time,spectators:spectators.map(v=>({
              id:v.id,place:v.pose.activityPlace,x:v.pose.x,z:v.pose.z})),photo};
          }
          requestAnimationFrame(sample);
        }
        requestAnimationFrame(sample);
        return {gap:Math.hypot(__car.x-expected.x,__car.z-expected.z),closed};
    }""")
    assert entrance['gap'] < .1 and not entrance['closed'], entrance
    # Unlock Web Audio through the same real gesture used by other sound tests.
    page.keyboard.press('Shift')
    page.wait_for_function('window.__feedingTrace.cycles[1]', timeout=65000)
    page.screenshot(path=str(out / 'feeding-first-take.png'))
    page.wait_for_function('window.__feedingTrace.cycles[2]', timeout=95000)
    trace = page.evaluate('window.__feedingTrace')
    trace['gl'] = page.evaluate("document.querySelector('#c').getContext('webgl2').getError()")
    trace['errors'] = errors
    (out / 'feeding-trace.json').write_text(json.dumps(trace, ensure_ascii=False, indent=2))
    assert trace['audio'] and trace['keeper'], trace
    assert trace['audio']['time'] < trace['keeper']['time'] and not trace['audio']['drawn'], trace
    assert '1:depart' in trace['phases'] and '1:idle' in trace['phases'], trace
    for cycle in trace['cycles'].values():
        assert len(cycle['spectators']) == 2, trace
        assert len({v['place'] for v in cycle['spectators']}) == 2, trace
        assert cycle['photo']['taking'] and cycle['photo']['tip'] == cycle['photo']['branch'], trace
    assert trace['gl'] == 0 and not errors, trace
    browser.close()

print(f"Two feeding cycles, the cart sound and both visitors passed. {out}")
