import io,json,os,tempfile
from pathlib import Path
from PIL import Image,ImageChops,ImageStat
from playwright.sync_api import sync_playwright

base=os.environ.get('PARK_URL','http://127.0.0.1:8791')
out=Path(os.environ.get('PARK_POLYFORK_OUT',tempfile.mkdtemp(prefix='polyfork-')));out.mkdir(parents=True,exist_ok=True)
report={};errors=[]
assets={'map':524,'hotdog':764}

def ready(page,asset):
 page.goto(base+'/park.html?preview=polyfork&asset='+asset+'&grain=0&sound=0',wait_until='domcontentloaded')
 try:page.wait_for_function('window.__stats?.train&&__stats.streaming.pending===0',timeout=240000)
 except Exception:
  print('load diagnostics:',page.evaluate('({stats:window.__stats,status:document.querySelector("#status")?.textContent})'),errors,flush=True);raise
 page.wait_for_timeout(1000);page.evaluate('Object.assign(__train,ParkAvenueTrain.make(0),{paused:true})');assert page.locator('#status').is_hidden()

def omit_models(route):
 response=route.fetch();manifest=response.json()
 manifest['meshes']=[mesh for mesh in manifest['meshes'] if not mesh['id'].startswith('polyfork-')]
 route.fulfill(response=response,json=manifest)

def frame(page):return Image.open(io.BytesIO(page.locator('#c').screenshot(timeout=120000))).convert('RGB')
def difference(a,b):return sum(ImageStat.Stat(ImageChops.difference(a,b)).mean)/3

def check(page):
 result=page.evaluate("()=>{const g=document.querySelector('#c').getContext('webgl2');return {error:g.getError(),lost:g.isContextLost(),failures:__stats.streaming.failures}}")
 assert result=={'error':0,'lost':False,'failures':0},result

with sync_playwright() as p:
 browser=p.chromium.launch(channel='chrome',headless=True,timeout=60000)
 page=browser.new_page(viewport={'width':1440,'height':900});page.set_default_timeout(240000);page.on('pageerror',lambda e:errors.append(str(e)))
 for asset,triangles in assets.items():
  print('desktop:',asset,flush=True);ready(page,asset);original=frame(page);original.save(out/(asset+'.png'))
  stats=page.evaluate('JSON.parse(JSON.stringify(__stats))');check(page)
  page.route('**/park/stream-manifest.json*',omit_models);ready(page,asset)
  omitted=frame(page);omitted.save(out/(asset+'-omitted.png'))
  roi={'map':(880,170,1140,530),'hotdog':(650,180,1250,750)}[asset]
  delta=difference(original.crop(roi),omitted.crop(roi));assert delta>.5,(asset,delta)
  check(page);page.unroute('**/park/stream-manifest.json*',omit_models)
  report[asset]={'triangles':triangles,'pixel_delta':delta,'stats':stats}
 page.close()
 phone=browser.new_page(viewport={'width':390,'height':844},device_scale_factor=3,is_mobile=True,has_touch=True);phone.set_default_timeout(240000);phone.on('pageerror',lambda e:errors.append(str(e)))
 print('mobile: hotdog',flush=True);ready(phone,'hotdog');assert phone.locator('#pad [data-k="up"]').is_visible();assert phone.evaluate('document.documentElement.scrollWidth<=innerWidth')
 phone.locator('#c').screenshot(path=str(out/'hotdog-mobile.png'),timeout=120000);check(phone);phone.close();browser.close()
assert not errors,errors
report['page_errors']=errors;(out/'validation.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps({'screenshots':str(out),**report},indent=2))
