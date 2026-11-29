"""Solitary jays: recorded calls, 20-second meows and sound controls."""
import os
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright

from audio_trace import TRACE

out = Path(tempfile.mkdtemp(prefix='park-jays-'))
print('Screenshots:', out, flush=True)
with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome', headless=True)
    page = browser.new_page(viewport={'width':1440,'height':900})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.add_init_script(TRACE)
    page.goto(os.environ.get('PARK_URL','http://127.0.0.1:8791')+'/park.html')
    page.wait_for_function('window.__stats?.car',timeout=90000)
    assert page.evaluate('__forestBirds().jays.length')==30
    assert page.evaluate('__forestBirds().jays.every(d=>d.group===-1&&__forestBirds().canForage(d.x,d.z))')
    page.click('#free')
    page.evaluate("""()=>{
      const p=__forestBirds();p.birds.forEach(d=>d.wait=1000);__dogs().dogs.forEach(d=>d.pause=1000);
      for(const d of p.jays)for(let a=0;a<6.28;a+=.3){let ok=true;
        for(let r=.2;r<=13;r+=.2)if(!p.canFly(d.x+Math.cos(a)*r,d.z+Math.sin(a)*r)){ok=false;break;}
        if(!ok)continue;window.__testJay=d;__car.x=d.x+Math.cos(a)*10;__car.z=d.z+Math.sin(a)*10;__car.v=0;
        __car.heading=Math.atan2(d.x-__car.x,-(d.z-__car.z));__cam.yaw=__car.heading;__cam.orbit=.35;__cam.dist=2;__cam.pitch=.25;return;
      }throw Error('No jay viewpoint');
    }""")
    page.wait_for_function("__audioTrace.events('jay').length>=2",timeout=14000)
    assert page.evaluate("__audioTrace.level('jay')")>.001
    starts=page.evaluate("__audioTrace.events('jay').map(clip=>clip.at)")
    assert 3.5 < starts[1]-starts[0] < 7.3, starts
    page.screenshot(path=str(out/'jay.png'))
    page.wait_for_function("__audioTrace.events('mimic').length>=2",timeout=48000)
    meows=page.evaluate("__audioTrace.events('mimic').map(clip=>clip.at)")
    assert 19.8<meows[1]-meows[0]<21,meows
    assert page.evaluate("__audioTrace.level('mimic')")>.001
    page.evaluate('__car.x=__testJay.x+2;__car.z=__testJay.z;__car.v=0')
    page.wait_for_function('__testJay.flight!==null&&__testJay.y>0',timeout=5000)
    assert page.evaluate('__testJay.y<2.5')
    page.uncheck('#sound');before=page.evaluate('__audioTrace.clips.length')
    page.wait_for_timeout(800)
    assert page.evaluate('__audioTrace.clips.length')==before
    page.check('#sound');page.click('#menu');before=page.evaluate('__audioTrace.clips.length')
    page.wait_for_timeout(800)
    assert page.evaluate('__audioTrace.clips.length')==before
    assert page.evaluate("document.querySelector('#c').getContext('webgl2').getError()") == 0
    assert not errors,errors
    print('PASS: 30 solitary jays, recorded calls and 20-second mimicry, flight, mute/menu/WebGL',meows,flush=True)
    browser.close()
