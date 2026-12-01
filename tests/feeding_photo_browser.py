"""Capture native feeding photographs through the desktop and touch camera UI."""
import base64
import io
import json
import os
import tempfile
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

OUT = Path(os.environ.get('PARK_FEEDING_PHOTO_OUT') or tempfile.mkdtemp(prefix='park-feeding-photo-'))
URL = os.environ.get('PARK_URL', 'http://127.0.0.1:8791').rstrip('/')
OUT.mkdir(parents=True, exist_ok=True)
ALBUM_ENTRY = '#photoAlbumList li:has(a[download="solnechny-park-elephant-feeding.jpg"])'


def state(page):
    return page.evaluate("""() => ({
      mode:__stats.game.mode, money:__outing.state.money,
      completed:__outing.state.photo.completed, active:__outing.state.photo.active,
      phase:__zoo().feeding.phase, age:__zoo().feeding.age, travel:__zoo().feeding.travel})""")


def open_album(page, touch=False):
    if touch:
        page.tap('#photoAlbumOpen')
    else:
        page.click('#photoAlbumOpen')
    page.wait_for_selector('#photoAlbum[open]')


def read_jpeg(page, name, subject='elephant-feeding'):
    entry = f'#photoAlbumList li:has(a[download="solnechny-park-{subject}.jpg"])'
    assert page.locator(entry).count() == 1
    download = page.locator(entry + ' a')
    jpeg = download.get_attribute('href')
    src = page.locator(entry + ' img').get_attribute('src')
    assert src == jpeg and src.startswith('data:image/jpeg;base64,')
    pixels = base64.b64decode(src.split(',', 1)[1], validate=True)
    with Image.open(io.BytesIO(pixels)) as image:
        image.load()
        size = image.size
        assert image.format == 'JPEG'
        assert min(size) > 230 and max(size) <= 960
        assert len(image.convert('L').getcolors(256)) > 80
    (OUT / name).write_bytes(pixels)
    return {'size': size, 'bytes': len(pixels), 'src': src}


def assert_no_bonus(page):
    visible = page.evaluate("""() => localStorage.getItem('solnechny-park-elephant-photo-v1')""")
    assert visible is None
    assert state(page)['money'] == 600


def wait_world(page, mode):
    page.wait_for_function(
        'mode => window.__outing && window.__zoo?.().feeding && __stats?.game?.mode===mode',
        arg=mode, timeout=75000,
    )


def ready(page):
    page.wait_for_function('document.querySelector("#photoView").dataset.ready==="true"', timeout=75000)


def position(page, location):
    page.evaluate("""where => {
      const at = where==='feeding' ? ParkZooFeeding.start : ParkOuting.photoCourse[where];
      const heading = at.heading ?? ParkOuting.photoCourse.heading;
      Object.assign(__car,{x:at.x,z:at.z,heading,v:0});
      Object.assign(__cam,{yaw:heading,orbit:0,top:false});
      __setKeys({});
    }""", location)


def aim_shore(page, target):
    # Place the test lens at a known reproducible angle; the public shutter,
    # rendering, framing rules, task order and rewards remain untouched.
    page.evaluate("""target => {
      const course=ParkOuting.photoCourse, camera=__photoUI.camera;
      let point;
      if(target==='buoy') point=[course.buoy.x,.50,course.buoy.z];
      if(target==='gull') point=[course.buoy.x,2.16,course.buoy.z];
      if(target==='pier') point=course.pierEnds[0].map((coord,i)=>(coord+course.pierEnds[1][i])*.5);
      const y=__outing.seat() ? __outing.seat().y+1.02 : ParkMeshes.terrainHeight(__car.x,__car.z)+1.63;
      camera.yaw=Math.atan2(point[0]-__car.x,__car.z-point[2]);
      camera.pitch=Math.atan2(point[1]-y,Math.hypot(point[0]-__car.x,point[2]-__car.z));
    }""", target)


def shore_progress(page):
    page.goto(URL + '/park.html?tour=photo&outingtest=1&sound=0')
    wait_world(page, 'walk')
    position(page, 'station')
    page.keyboard.press('e')
    page.wait_for_function('__outing.photoTask()?.id==="buoy"')
    position(page, 'tip')
    page.keyboard.press('f')
    aim_shore(page, 'buoy')
    page.click('#photoView [data-zoom="4"]')
    ready(page)
    page.keyboard.press('e')
    page.wait_for_function('__outing.photoTask()?.id==="gull"')
    page.keyboard.press('f')
    before = state(page)
    assert before['completed'] == 1 and before['active']
    position(page, 'feeding')
    page.keyboard.press('f')
    ready(page)
    page.keyboard.press('e')
    page.wait_for_selector('#photoView', state='hidden')
    after = state(page)
    assert after['completed'] == before['completed'] and after['active']
    assert after['money'] == before['money']
    open_album(page)
    assert page.locator('#photoAlbumList a[download="solnechny-park-buoy.jpg"]').count() == 1
    assert page.locator(ALBUM_ENTRY).count() == 1
    page.locator('#photoAlbum form button').click()
    position(page, 'tip')
    page.keyboard.press('f')
    aim_shore(page, 'gull')
    ready(page)
    page.keyboard.press('e')
    page.wait_for_function('__outing.photoTask()?.id==="pier"')
    page.keyboard.press('f')
    page.evaluate("""() => {
      const berth=__outing.state.vessels[1];
      Object.assign(__car,{x:berth.board.x,z:berth.board.z,v:0});
    }""")
    page.keyboard.press('e')
    page.wait_for_function('__outing.state.mode==="sail"')
    page.evaluate("""() => {
      const { x,z }=ParkOuting.photoCourse.water;
      Object.assign(__outing.state.vehicle,{x,z});
      Object.assign(__car,{x,z,v:0});
    }""")
    boat_cost=state(page)['money']
    page.keyboard.press('f')
    aim_shore(page, 'pier')
    ready(page)
    page.keyboard.press('e')
    page.wait_for_function('__outing.state.photo.completed===3')
    assert state(page)['money'] == boat_cost + 220
    assert not state(page)['active']
    page.keyboard.press('e')
    assert state(page)['money'] == boat_cost + 220
    open_album(page)
    assert page.locator('#photoAlbumList a[download]').count() == 4
    subjects = ('buoy', 'gull', 'pier')
    originals = {subject:read_jpeg(page, f'shore-{subject}.jpg', subject) for subject in subjects}
    final = state(page)['money']
    # Wait for the real transaction to commit all three distinct JPEGs with
    # the reward before navigating away from the capture tab.
    page.wait_for_function('''() => new Promise(resolve=>{
      const request=indexedDB.open('solnechny-park-walk');
      request.onerror=()=>resolve(false);
      request.onsuccess=()=>{
        const db=request.result, tx=db.transaction(['walk','photos'],'readonly');
        const record=tx.objectStore('walk').get('current'), album=tx.objectStore('photos').getAll();
        tx.oncomplete=()=>{
          db.close();
          resolve(record.result?.data?.photo?.completed===3 &&
            ['buoy','gull','pier'].every(id=>album.result.some(item=>
              item.id===id&&item.src.startsWith('data:image/jpeg;base64,'))));
        };
        tx.onabort=()=>{db.close();resolve(false);};
      };
    })''', timeout=20000, polling=120)
    page.goto(URL + '/park.html?outingtest=1&sound=0')
    wait_world(page, 'menu')
    page.click('#walk')
    wait_world(page, 'walk')
    open_album(page)
    assert page.locator('#photoAlbumList a[download]').count() == 4
    for subject in subjects:
        restored = read_jpeg(page, f'shore-{subject}-restored.jpg', subject)
        assert restored['src'] == originals[subject]['src'], subject
    assert state(page)['completed'] == 3 and state(page)['money'] == final
    return {'before_bonus': before['money'], 'after_bonus': after['money'],
            'boat_cost_balance': boat_cost, 'final': final,
            'restored_bytes': {subject:originals[subject]['bytes'] for subject in subjects}}


with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome', headless=True)
    errors = []
    desktop = browser.new_page(viewport={'width': 1440, 'height': 810})
    desktop.on('pageerror', lambda error: errors.append(str(error)))
    desktop.goto(URL + '/park.html?tour=feeding&outingtest=1&sound=0')
    wait_world(desktop, 'walk')
    desktop.keyboard.press('f')
    desktop.wait_for_selector('#photoView')
    desktop.keyboard.press('e')
    desktop.wait_for_function('document.querySelector("#photoFeedback").textContent.startsWith("Кадр не засчитан")')
    assert_no_bonus(desktop)
    desktop.wait_for_function('__zoo().feeding.phase==="approach" && __zoo().feeding.age>.8')
    desktop.keyboard.press('Escape')
    desktop.keyboard.press('Escape')
    wait_world(desktop, 'menu')
    frozen = state(desktop)
    assert frozen['phase'] == 'approach' and frozen['travel'] > 0
    desktop.wait_for_timeout(850)
    assert state(desktop) == frozen
    desktop.keyboard.press('Escape')
    wait_world(desktop, 'walk')
    desktop.keyboard.press('f')
    desktop.keyboard.down('ArrowRight')
    desktop.wait_for_timeout(810)
    desktop.keyboard.up('ArrowRight')
    desktop.wait_for_function('__zoo().feeding.phase==="take"', timeout=75000)
    assert desktop.locator('#photoView').get_attribute('data-ready') == 'false'
    desktop.keyboard.press('e')
    desktop.wait_for_function('document.querySelector("#photoFeedback").textContent.startsWith("Кадр не засчитан")')
    assert_no_bonus(desktop)
    desktop.keyboard.press('f')
    desktop.keyboard.press('f')
    ready(desktop)
    desktop.keyboard.press('e')
    desktop.wait_for_selector('#photoView', state='hidden')
    assert state(desktop)['money'] == 600
    desktop.keyboard.press('f')
    ready(desktop)
    desktop.keyboard.press('e')
    desktop.wait_for_selector('#photoView', state='hidden')
    assert state(desktop)['money'] == 600
    open_album(desktop)
    wide = read_jpeg(desktop, 'elephant-winning.jpg')
    assert wide['size'][0] > wide['size'][1]
    desktop.reload()
    wait_world(desktop, 'walk')
    open_album(desktop)
    assert read_jpeg(desktop, 'elephant-reloaded.jpg')['src'] == wide['src']
    assert state(desktop)['money'] == 600
    desktop.close()

    mobile = browser.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                              is_mobile=True, has_touch=True)
    mobile.on('pageerror', lambda error: errors.append(str(error)))
    mobile.goto(URL + '/park.html?outingtest=1&sound=0')
    wait_world(mobile, 'menu')
    mobile.tap('[data-start-tour=feeding]')
    wait_world(mobile, 'walk')
    mobile.tap('#photoOpen')
    ready(mobile)
    mobile.screenshot(path=str(OUT / 'elephant-mobile-viewfinder.png'))
    mobile.tap('#photoShoot')
    mobile.wait_for_selector('#photoView', state='hidden')
    open_album(mobile, touch=True)
    narrow = read_jpeg(mobile, 'elephant-mobile.jpg')
    mobile.screenshot(path=str(OUT / 'elephant-mobile-album.png'))
    assert narrow['size'][0] < narrow['size'][1]
    assert state(mobile)['money'] == 600
    mobile.close()

    shore = browser.new_page(viewport={'width': 1280, 'height': 720})
    shore.on('pageerror', lambda error: errors.append(str(error)))
    shoreline = shore_progress(shore)
    shore.close()

    legacy = browser.new_page(viewport={'width': 1100, 'height': 750})
    legacy.on('pageerror', lambda error: errors.append(str(error)))
    legacy.add_init_script("localStorage.setItem('solnechny-park-elephant-photo-v1'," + json.dumps(wide['src']) + ")")
    legacy.goto(URL + '/park.html?outingtest=1&sound=0')
    wait_world(legacy, 'menu')
    legacy.click('#visitZoo')
    wait_world(legacy, 'free')
    open_album(legacy)
    assert read_jpeg(legacy, 'elephant-legacy-restored.jpg')['src'] == wide['src']
    legacy.locator('#photoAlbum form button').click()
    position(legacy, 'feeding')
    legacy.keyboard.press('f')
    ready(legacy)
    legacy.keyboard.press('e')
    legacy.wait_for_selector('#photoView', state='hidden')
    open_album(legacy)
    assert read_jpeg(legacy, 'elephant-legacy.jpg')['bytes'] > 10_000
    assert state(legacy)['mode'] == 'free'
    legacy.close()

    assert not errors, errors
    (OUT / 'capture.json').write_text(json.dumps({
        'wide': {k: v for k, v in wide.items() if k != 'src'},
        'narrow': {k: v for k, v in narrow.items() if k != 'src'},
        'paused': frozen,
        'shore': shoreline,
        'errors': errors,
    }, ensure_ascii=False, indent=2))
    browser.close()

print(f"Desktop, touch and legacy zoo photos, album persistence and shore rewards passed. {OUT}")
