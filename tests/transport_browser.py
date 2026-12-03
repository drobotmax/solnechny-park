"""Ride both vehicles across the park boundary, reload, and return using normal controls."""

import json
import math
import os
from pathlib import Path
import tempfile

from playwright.sync_api import expect, sync_playwright

from profile_browser import enter_walk, open_map, read_record, wait_record


out=Path(os.environ.get('PARK_TRANSPORT_OUT') or tempfile.mkdtemp(prefix='park-transport-'))
out.mkdir(parents=True,exist_ok=True)


def walk(page,x,z):
    point=[x,z]
    page.evaluate('([x,z])=>{__cam.yaw=Math.atan2(x-__car.x,__car.z-z);__cam.orbit=0}',point)
    page.keyboard.down('w')
    try:
        page.wait_for_function('([x,z])=>Math.hypot(__car.x-x,__car.z-z)<.45',arg=point,timeout=9000)
    finally:
        page.keyboard.up('w')
    page.wait_for_function('__car.v<.07')


def follow(page, points, speed=8, timeout=100000):
    page.evaluate('''({route,speed})=>{
      const valid=ParkCityLife.route([[__car.x,__car.z],...route]);
      const pilot=window.transportPilot={at:0,done:false,max:0,frames:0,stuck:0,trace:[]};
      const held={};
      function key(code,down){
        if(!!held[code]===down)return;
        held[code]=down;
        document.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,bubbles:true}));
      }
      pilot.cancel=()=>{
        Object.keys(held).forEach(code=>key(code,false));
        pilot.done=true;
      };
      const end=route.at(-1);
      function turn(){
        if(pilot.done)return;
        const {x,z,heading,v}=__car;
        const projected=valid.closest(x,z);
        pilot.stuck=projected>pilot.at+.006 || Math.abs(v)>.25 ? 0 : pilot.stuck+1;
        pilot.at=Math.max(pilot.at,projected);
        if(pilot.stuck>400){pilot.blocked=true;pilot.cancel();return;}
        pilot.max=Math.max(pilot.max,v);
        if(pilot.frames++%120===0)pilot.trace.push([x,z,v,heading,__catAt(x,z)]);
        const gap=Math.hypot(end[0]-x,end[1]-z);
        if(gap<1.7 && pilot.at>valid.length-3) pilot.stopping=true;
        if(pilot.stopping){
          key('KeyW',false);key('KeyA',false);key('KeyD',false);key('KeyS',v>.28);
          if(v<.29){pilot.cancel();return;}
          requestAnimationFrame(turn);return;
        }
        const look=4.6+Math.min(3,Math.max(0,v)*.38);
        const next=valid.at(pilot.at+look);
        const headingTo=Math.atan2(next.x-x,z-next.z);
        const error=Math.atan2(Math.sin(headingTo-heading),Math.cos(headingTo-heading));
        const max=gap<9 ? Math.min(speed,Math.max(1.7,gap*.56)) : speed;
        const limit=Math.min(max,Math.max(1.65,7.5-9*Math.abs(error)));
        key('KeyW',v<limit+.14);
        key('KeyS',v>limit+1.5);
        key('KeyA',error<-.032);
        key('KeyD',error>.032);
        requestAnimationFrame(turn);
      }
      requestAnimationFrame(turn);
    }''',{'route':points,'speed':speed})
    try:
        page.wait_for_function('transportPilot.done',timeout=timeout)
    except Exception:
        print(json.dumps(page.evaluate('({pilot:transportPilot,actor:__stats.car,city:__stats.city,mode:__outing.state.mode})')),flush=True)
        raise
    finally:
        page.evaluate('transportPilot.cancel()')
    return page.evaluate('({pose:__stats.car,max:transportPilot.max,stream:__stats.city,blocked:transportPilot.blocked||false})')


def board(page,mode):
    open_map(page,'transport')
    page.wait_for_function('__game.mode==="walk" && __stats.city?.total===35')
    expect(page.locator('#outingPlaces')).to_have_value('city-road')
    page.wait_for_function("getComputedStyle(document.querySelector('#c')).opacity==='1'")
    page.screenshot(path=str(out/'bridge-pickup.png'))
    point=(8.85,-421.4) if mode=='scooter' else (13.4,-420.4)
    walk(page,*point)
    label='Арендовать самокат' if mode=='scooter' else 'Сесть за руль машины'
    expect(page.locator('#outingAction')).to_contain_text(label)
    page.keyboard.press('e')
    page.wait_for_function('mode=>__outing.state.mode===mode',arg=mode)
    page.wait_for_function('__stats.car && Math.abs(__stats.car.x-__car.x)<.05')
    page.screenshot(path=str(out/(mode+'-mounted.png')))


def turnaround(page):
    page.evaluate('''() => {
      const start=__car.heading;
      const turn=window.transportTurn={done:false};
      let powered=false;
      function key(code,down){document.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,bubbles:true}));}
      key('KeyD',true);
      function loop(){
        if(turn.done)return;
        const diff=__car.heading-start;
        if(diff>Math.PI-.09){key('KeyD',false);key('KeyW',false);turn.done=true;return;}
        const up=__car.v<1.75;
        if(up!==powered){key('KeyW',up);powered=up;}
        requestAnimationFrame(loop);
      }
      requestAnimationFrame(loop);
    }''')
    try:
        page.wait_for_function('transportTurn.done',timeout=12000)
    finally:
        page.evaluate('''()=>{
            transportTurn.done=true;
            for(const code of ['KeyD','KeyW'])document.dispatchEvent(new KeyboardEvent('keyup',{code,bubbles:true}));
        }''')
    page.wait_for_function('Math.abs(__car.v)<.07')


if __name__ == "__main__":
    with sync_playwright() as pw:
        with pw.chromium.launch(channel='chrome',headless=True) as chrome:
            for mode,money in [('drive',600),('scooter',565)]:
                page=chrome.new_page(viewport={'width':1180,'height':700})
                errors=[]
                page.on('pageerror',lambda error:errors.append(str(error)))
                board(page,mode)
                forward=page.evaluate('ParkOuting.transport.road.slice(1)')
                arrival=follow(page,[*forward,[147,-627.4],[175,-636.9]],speed=9 if mode=='drive' else 6.7)
                assert arrival['pose']['z']<-634 and not arrival['blocked'],arrival
                assert arrival['stream']['failures']==0,arrival
                snapshot=read_record(page)['revision']
                page.keyboard.press('Escape')
                page.locator('#saveWalk').click()
                saved=wait_record(page,after=snapshot,money=money)
                assert saved['data']['mode']==mode and saved['data']['world']=='city',saved
                assert saved['data']['vehicle']=={'mode':mode,'id':'bridge'},saved
                print(mode,'saved',saved['data']['position'],flush=True)
                open_map(page)
                enter_walk(page)
                page.wait_for_function('mode=>__outing.state.mode===mode && Math.abs(__car.v)<.01',arg=mode)
                checkpoint=page.evaluate('({x:__car.x,z:__car.z,money:__outing.state.money,id:__outing.state.vehicle.id})')
                target=saved['data']['position']
                assert math.hypot(checkpoint['x']-target['x'],checkpoint['z']-target['z'])<.08,checkpoint
                assert checkpoint['money']==money and checkpoint['id']=='bridge',checkpoint
                print(mode,'resumed',checkpoint,flush=True)
                page.screenshot(path=str(out/(mode+'-city-trip.png')))
                turnaround(page)
                expect(page.locator('#outingPlaces')).to_have_value('city-road')
                page.locator('#outingPlaces').select_option('transport')
                result=follow(page,[[149,-627.9],*forward[::-1],[11,-423],[12.4,-415]],speed=9 if mode=='drive' else 6.7)
                assert result['pose']['z']>-420 and not result['blocked'],result
                expect(page.locator('#outingAction')).to_contain_text('Завершить аренду' if mode=='scooter' else 'Выйти из машины')
                page.keyboard.press('e')
                page.wait_for_function('__outing.state.mode==="walk"')
                assert page.evaluate('!__outing.walkBlocked(__car.x,__car.z) && document.querySelector("#c").getContext("webgl2").getError()===0'),errors
                assert not errors,errors
                page.screenshot(path=str(out/(mode+'-park-return.png')))
                print(mode,'back in the park',json.dumps(result,ensure_ascii=False),flush=True)
                page.close()
