"""Use the club's public buttons, native keys and the real map in Chromium."""
import json
import math
import os
from pathlib import Path

from playwright.sync_api import TimeoutError, sync_playwright

URL = os.environ.get('PARK_URL', 'http://127.0.0.1:8929').rstrip('/')
OUT = Path(os.environ.get('PARK_SKATING_OUT', '/tmp/park-skating-evidence'))
OUT.mkdir(parents=True, exist_ok=True)


def wait_outing(page):
    page.wait_for_function('!!window.__outing?.club && !!__stats?.game', timeout=75000)


def landing(page, place):
    page.goto(URL + f'/park.html?tour={place}&outingtest=1&sound=0')
    wait_outing(page)
    page.wait_for_function('__stats.game.mode==="walk"')
    if place == 'skating':
        assert page.evaluate('Math.hypot(__car.x-ParkSkating.station.x,__car.z-ParkSkating.station.z)<.1')


def club_state(page):
    return page.evaluate("""() => ({
      mode:__outing.state.mode,game:__stats.game.mode,money:__outing.state.money,
      club:structuredClone(__outing.club.state),actor:{x:__car.x,z:__car.z,v:__car.v}
    })""")


def club_menu(page):
    page.keyboard.press('e')
    page.wait_for_selector('#menuClub', timeout=8000)


def resume_if_needed(page):
    for _ in range(2):
        if not page.evaluate('__game.mode==="menu"'):
            break
        page.keyboard.press('Escape')
    page.wait_for_function('__stats.game.mode==="walk"', timeout=8000)


def steer(page, kind, target=None, turbo=False):
    # The fixture continuously re-aims the normal camera. Only real key input
    # moves the player, so collision, gait, timer and gate crossing run normally.
    page.evaluate("""({kind,target}) => {
      const token={done:false,stop:false,max:0};
      window.__skatingTestSteer=token;
      function frame() {
        if (!token.stop && window.__skatingTestSteer===token) {
          const trial=__outing.club.state.trial, a=__car;
          let x=target?.x,z=target?.z;
          if(kind==='slalom') {
            if(!__outing.club.activeTrial()){token.done=true;return;}
            const gate=ParkSkating.gates[trial.passed], fx=Math.sin(gate.heading),fz=-Math.cos(gate.heading);
            const ahead=fx*(a.x-gate.x)+fz*(a.z-gate.z),gap=Math.hypot(a.x-gate.x,a.z-gate.z);
            const delta=ahead>.48 && gap>1.15 ? -1.4 : .52;
            x=gate.x+fx*delta;z=gate.z+fz*delta;
          } else if(Math.hypot(a.x-x,a.z-z)<.65) {
            token.done=true;
          }
          const facing=Math.atan2(x-a.x,a.z-z);
          const looks=[0,.55,-.55,1.0,-1.0].map(turn=>facing+turn);
          const open=looks.find(yaw=>!__outing.walkBlocked(a.x+Math.sin(yaw)*.63,a.z-Math.cos(yaw)*.63));
          __cam.yaw=open??facing;
          __cam.orbit=0;
          token.max=Math.max(token.max,Math.abs(a.v));
          requestAnimationFrame(frame);
        }
      }
      frame();
    }""", {'kind': kind, 'target': target})
    if turbo:
        page.keyboard.down('Shift')
    page.keyboard.down('w')
    try:
        page.wait_for_function('__skatingTestSteer.done', timeout=30000)
    except TimeoutError as error:
        raise AssertionError({'kind': kind, 'target': target, 'play': club_state(page)}) from error
    finally:
        page.keyboard.up('w')
        page.evaluate('window.__skatingTestSteer.stop=true')
        if turbo:
            page.keyboard.up('Shift')
    return page.evaluate('__skatingTestSteer.max')


def collect_errand(page):
    landing(page, 'skating')
    club_menu(page)
    page.click('#clubErrand')
    resume_if_needed(page)
    stops = page.evaluate('[...ParkSkating.errand, ParkSkating.station]')
    for progress, target in enumerate(stops):
        steer(page, 'walk', target)
        page.wait_for_function('__car.v<.4', timeout=3000)
        page.keyboard.press('e')
        if progress < len(stops) - 1:
            assert club_state(page)['club']['errand']['index'] == progress + 1, {
                'target': target, 'prompt': page.evaluate('__outing.prompt()'),
                'state': club_state(page),
            }
    completed = club_state(page)
    assert completed['club']['owned'] and completed['club']['errand']['cleared']
    assert completed['money'] == 600
    club_menu(page)
    page.click('#clubBuyBearings')
    assert club_state(page)['club']['bearings'] and club_state(page)['money'] == 420
    assert page.locator('#clubBuyBearings').is_disabled()
    page.click('#clubEquip')
    resume_if_needed(page)
    speed = steer(page, 'skate', page.evaluate('ParkSkating.gates[1]'))
    assert math.isclose(speed, 6.30, abs_tol=.12), speed
    return {'cones': completed['club']['errand']['index'], 'cleared_balance': completed['money'],
            'upgraded_balance': club_state(page)['money'], 'upgraded_speed': speed}


def buy_and_roll(page):
    landing(page, 'skating')
    club_menu(page)
    page.click('#clubBuySkates')
    assert club_state(page)['money'] == 240
    assert page.locator('#clubBuySkates').is_disabled()
    if not page.locator('#menuClub').is_visible():
        club_menu(page)
    page.click('#clubEquip')
    resume_if_needed(page)
    target = page.evaluate('ParkSkating.gates[1]')
    speed = steer(page, 'skate', target)
    assert math.isclose(speed, 5.45, abs_tol=.12), speed
    assert club_state(page)['club']['equipped']
    return speed


def loaned_slalom(page):
    landing(page, 'skating')
    page.evaluate("""() => {
      // Pin the crowd while keeping its collision checks active.
      __visitorCrowd.update = () => {};
      const {x,z} = ParkSkating.gates[1];
      Object.assign(__visitorCrowd.pose(__visitors[0]), {x,z});
    }""")
    gate_blocked = """() => {
      const {x,z} = ParkSkating.gates[1];
      return __outing.walkBlocked(x,z);
    }"""
    assert page.evaluate(gate_blocked)
    club_menu(page)
    page.click('#clubSlalom')
    resume_if_needed(page)
    page.wait_for_function("document.querySelector('#outingTitle').textContent==='На роликах'")
    assert not page.evaluate(gate_blocked)
    page.wait_for_function("__outing.club.state.trial.phase==='running'")
    assert page.evaluate("""() => {
      const {club,walkBlocked} = __outing, crowd = __visitorCrowd;
      const inside = 50.775, outside = 50.795, z = -242;
      const blocked = crowd.blocked;
      try {
        crowd.blocked = () => false;
        if (walkBlocked(inside,z) || walkBlocked(outside,z) ||
            !club.inTrialLane(inside,z) || club.inTrialLane(outside,z)) {
          throw new Error('Invalid lane boundary test points');
        }
        crowd.blocked = () => true;
        return walkBlocked(outside,z,inside,z) && !walkBlocked(inside,z,outside,z);
      } finally {
        crowd.blocked = blocked;
      }
    }""")
    speed = steer(page, 'slalom')
    result = club_state(page)
    assert result['club']['trial']['phase'] == 'finished', result
    assert result['club']['trial']['passed'] == 7 and result['club']['trial']['best'] < 14
    assert result['club']['owned'] and not result['club']['loaned']
    assert result['money'] == 600
    assert page.evaluate(gate_blocked)
    return {'best': result['club']['trial']['best'], 'speed': speed}


def retry_slalom(page):
    result = loaned_slalom(page)

    def verify_start():
        assert page.evaluate("""() => {
          const {x,z,heading} = ParkSkating.station;
          const {trial,loaned} = __outing.club.state;
          return loaned && trial.phase==='countdown' && trial.passed===0 &&
            Math.hypot(__car.x-x,__car.z-z)<.02 && Math.abs(__cam.yaw-heading)<.02;
        }""")
        assert club_state(page)['club']['trial']['best'] == result['best']

    retry = page.get_by_role('button', name='Ещё заезд', exact=True)
    retry.wait_for()
    retry.evaluate("""button => {
      button.click();
      button.click();
    }""")
    verify_start()

    page.get_by_role('button', name='Прервать слалом', exact=True).wait_for()
    page.evaluate("""() => {
      const club=__outing.club;
      club.timeBeforeMove(2);
      __car.x+=9;
      club.trialStep(ParkSkating.duration,__car);
      document.querySelector('#outingChallengeControl').click();
    }""")
    assert club_state(page)['club']['trial']['phase'] == 'failed'
    retry.click()
    verify_start()
    result['retries'] = 2
    return result


def paid_reload(page):
    from profile_browser import wait_record

    landing(page, 'boats')
    assert page.evaluate('__outing.prompt()?.id') == 'catamaran'
    page.keyboard.press('e')
    boarded = club_state(page)
    assert boarded['mode'] == 'sail' and boarded['money'] == 510, boarded
    for _ in range(2):
        # Reload a committed checkpoint rather than racing the IndexedDB write.
        saved = wait_record(page, money=510)
        assert saved['data']['mode'] == 'sail', saved
        page.goto(URL + '/park.html?outingtest=1&sound=0')
        wait_outing(page)
        page.click('#walk')
        page.wait_for_function('__game.mode==="walk"')
        restored = club_state(page)
        assert restored['mode'] == 'sail' and restored['money'] == 510, restored
        assert math.hypot(restored['actor']['x']-boarded['actor']['x'],
                          restored['actor']['z']-boarded['actor']['z']) < .25
    return {'new': 600, 'paid': boarded['money'], 'restored': restored['money']}


with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome', headless=True)
    errors, results = [], {}
    for name, check in [('purchase', buy_and_roll), ('errand', collect_errand),
                        ('slalom', retry_slalom), ('rental_reload', paid_reload)]:
        page = browser.new_page(viewport={'width': 1120, 'height': 700})
        page.on('pageerror', lambda error: errors.append(str(error)))
        results[name] = check(page)
        print(name, json.dumps(results[name], ensure_ascii=False), flush=True)
        assert page.evaluate("document.querySelector('#c').getContext('webgl2').getError()") == 0
        page.screenshot(path=str(OUT / (name + '.png')))
        page.close()
    assert not errors, errors
    (OUT / 'result.json').write_text(json.dumps(results, ensure_ascii=False, indent=2))
    browser.close()
