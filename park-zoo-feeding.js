// Keeper, cart and elephant choreography at the open north side of the pen.
(function (root) {
  'use strict';
  const start={x:-112.5,z:-58,heading:-2.64};
  const route=[[-135,-60],[-129,-60],[-121,-60],[-118,-57.5],[-116,-53.58]];
  const returnRoute=[...route].reverse();
  const audience=[
    {id:'elephant-rail-east',x:-113.7,z:-54.4,heading:-2.65},
    {id:'elephant-rail-west',x:-118.6,z:-54.55,heading:2.65}
  ];
  const stand={x:-116,z:-49.33};
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const mix=(a,b,t)=>a+(b-a)*t;
  const ease=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
  const heading=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z);
  const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const turn=(from,to)=>Math.atan2(Math.sin(to-from),Math.cos(to-from));
  const point=([x,z])=>({x,z});
  const offered={x:-116,y:2.03,z:-52.38};
  const idleTrunk=[[0,2.50,-1.79],[0,2.19,-1.96],[0,1.84,-2.04],[0,1.48,-2.10],
    [0,1.12,-2.18],[0,.82,-2.34],[0,.74,-2.58],[0,.88,-2.72]];
  const reachTrunk=[[0,2.50,-1.79],[0,2.31,-1.98],[0,2.12,-2.18],[0,1.99,-2.37],
    [0,1.93,-2.57],[0,1.95,-2.76],[0,2.01,-2.95],[0,2.03,-3.05]];

  function local(a,x,y,z) {
    const c=Math.cos(a.heading),s=Math.sin(a.heading);
    return [a.x+c*x-s*z,y,a.z+s*x+c*z];
  }

  function trunk(zoo,animal) {
    const event=zoo.feeding, amount=event?.animal===animal ? event.reach : 0;
    return idleTrunk.map(([x,y,z],i)=>{
      const [a,b,c]=reachTrunk[i];
      return local(animal,mix(x,a,amount),mix(y,b,amount),mix(z,c,amount));
    });
  }

  function create() {
    return {phase:'idle',age:0,rest:1.4,index:0,cycle:0,travel:0,reach:0,animal:null,
      keeper:{...point(route[0]),heading:Math.PI/2,speed:0,travel:0,strideWeight:0,
        sit:0,chat:0,sip:0,lookYaw:0,orderReach:0},cart:{...point(route[0]),heading:Math.PI/2},
      branch:{...offered},rolling:false,visible:false,raised:0};
  }

  function phase(event,name) {
    event.phase=name;
    event.age=0;
  }

  function placeCart(event) {
    const [x,,z]=local(event.keeper,0,0,-.84);
    Object.assign(event.cart,{x,z,heading:event.keeper.heading});
  }

  function moveKeeper(event,path,dt,obstructed) {
    const {keeper}=event, target=point(path[event.index]), distance=gap(keeper,target);
    if (distance<.035) {
      event.index++;
      return event.index===path.length;
    }
    const desired=heading(keeper,target), angles=[0,.5,-.5];
    for (const offset of angles) {
      const h=desired+offset, stride=Math.min(distance,dt*1.48);
      const x=keeper.x+Math.sin(h)*stride,z=keeper.z-Math.cos(h)*stride;
      if (obstructed(x,z,.57,keeper.x,keeper.z)) continue;
      const a=keeper.heading+clamp(turn(keeper.heading,h),-dt*2.7,dt*2.7);
      const cx=x+Math.sin(a)*.84,cz=z-Math.cos(a)*.84;
      if (obstructed(cx,cz,.58,event.cart.x,event.cart.z)) continue;
      Object.assign(keeper,{x,z,heading:a,speed:stride/dt});
      event.travel+=stride;
      placeCart(event);
      return false;
    }
    return false;
  }

  function moveElephant(zoo,event,dt) {
    const a=event.animal;
    if (!a) return false;
    const distance=gap(a,stand);
    const h=distance>.035 ? heading(a,stand) : 0;
    a.heading+=clamp(turn(a.heading,h),-dt*1.65,dt*1.65);
    a.v=0;
    if (distance>.035 && Math.abs(turn(a.heading,h))<.8) {
      for (const offset of [0,.62,-.62,1.05,-1.05]) {
        const angle=h+offset,d=Math.min(distance,.95*dt);
        const x=a.x+Math.sin(angle)*d,z=a.z-Math.cos(angle)*d;
        if (x<-142 || x>-108 || z<-49.45 || z>-20 ||
            zoo.animals.some(other=>other!==a && other.pen===a.pen && Math.hypot(x-other.x,z-other.z)<2.75)) continue;
        a.x=x;a.z=z;a.v=d/dt;a.phase+=dt*5;
        break;
      }
    }
    return distance<.06 && Math.abs(turn(a.heading,0))<.055;
  }

  function update(zoo,dt,player,obstructed=()=>false) {
    const e=zoo.feeding??(zoo.feeding=create());
    if (e.phase==='idle') {
      if (!player || gap(player,start)>38) return;
      e.rest-=dt;
      if (e.rest>0) return;
      e.animal=zoo.animals.filter(a=>a.species==='elephant').sort((a,b)=>gap(a,stand)-gap(b,stand))[0];
      if (!e.animal) return;
      e.animal.feeding=true;
      e.cycle++;
      e.index=0;
      e.visible=false;
      e.ready=false;
      placeCart(e);
      phase(e,'approach');
    }
    e.age+=dt;
    e.keeper.speed=0;
    if (e.phase==='approach') {
      const arrived=moveKeeper(e,route,dt,obstructed);
      e.visible=true;
      if (arrived) phase(e,'present');
    } else if (e.phase==='present') {
      e.keeper.heading+=clamp(turn(e.keeper.heading,Math.PI),-dt*2.4,dt*2.4);
      placeCart(e);
      e.raised=ease((e.age-.4)/1.2);
      if (e.raised===1 && e.ready) phase(e,'stretch');
    } else if (e.phase==='stretch') {
      e.reach=ease(e.age/1.7);
      if (e.age>=1.7) phase(e,'take');
    } else if (e.phase==='take') {
      e.reach=1-.19*ease((e.age-1.4)/2.4);
      if (e.age>=4.6) phase(e,'lower');
    } else if (e.phase==='lower') {
      e.reach=.81*(1-ease(e.age/1.6));
      e.raised=1-ease(e.age/1.6);
      if (e.age>=1.6) {
        e.animal.feeding=false;
        e.animal.target=null;
        e.animal.wait=.7;
        e.index=0;
        phase(e,'depart');
      }
    } else if (e.phase==='depart') {
      if (moveKeeper(e,returnRoute,dt,obstructed)) {
        e.visible=false;
        e.rest=4.8;
        phase(e,'idle');
      }

    }
    if (e.animal.feeding) e.ready=moveElephant(zoo,e,dt);
    e.rolling=e.keeper.speed>0 && (e.phase==='approach'||e.phase==='depart');
    e.keeper.travel=e.travel;
    e.keeper.strideWeight+=(clamp(e.keeper.speed/1.48,0,1)-e.keeper.strideWeight)*.14;
    const handing=e.phase==='present'||e.phase==='stretch' ? e.raised :
      e.phase==='take' ? 1-ease(e.age/.65) : 0;
    e.keeper.orderReach=Math.max(e.rolling ? .30 : 0,handing);
    if (e.phase==='take'||e.phase==='lower') {
      const [x,y,z]=trunk(zoo,e.animal).at(-1);
      Object.assign(e.branch,{x,y,z});
    } else {
      const [x,y,z]=local(e.cart,-.44,.83,-.07);
      Object.assign(e.branch,{x:mix(x,offered.x,e.raised),y:mix(y,offered.y,e.raised),z:mix(z,offered.z,e.raised)});
    }
  }

  function photo(zoo) {
    const e=zoo?.feeding;
    if (!e || !['stretch','take','lower'].includes(e.phase)) return null;
    return {taking:e.phase==='take',head:local(e.animal,0,2.58,-1.33),
      tip:trunk(zoo,e.animal).at(-1),branch:[e.branch.x,e.branch.y,e.branch.z]};
  }

  function blocked(zoo,x,z,radius,fromX,fromZ) {
    const e=zoo?.feeding;
    if (!e || e.phase==='idle') return false;
    return [[e.keeper,.29],[e.cart,.48]].some(([a,body])=>{
      const d=Math.hypot(x-a.x,z-a.z), previous=Math.hypot(fromX-a.x,fromZ-a.z);
      return d<radius+body && (!Number.isFinite(previous)||previous>=radius+body||d<=previous);
    });
  }

  function model(g,part) {
    const steel=[.24,.33,.30],tire=[.105,.12,.11],wood=[.48,.33,.20];
    if (part==='cart') {
      g.box(0,.53,.02,.93,.12,1.13,wood,12);
      for (const side of [-1,1]) g.box(side*.43,.64,.02,.08,.14,1.12,steel,2);
      for (const end of [-1,1]) g.box(0,.65,end*.54,.91,.14,.08,steel,2);
      g.beam([-.46,.28,.09],[.46,.28,.09],.05,steel,2,5);
      g.beam([-.34,.55,.51],[-.26,1.10,.92],.034,steel,2,6);
      g.beam([.34,.55,.51],[.26,1.10,.92],.034,steel,2,6);
      g.beam([-.26,1.10,.92],[.26,1.10,.92],.039,wood,12,6);
    } else if (part==='wheel') {
      g.beam([-.062,0,0],[.062,0,0],.235,tire,7,16);
      g.beam([-.074,0,0],[.074,0,0],.17,steel,2,16);
      for(let i=0;i<6;i++){
        const a=i*Math.PI/3;
        g.beam([.082,0,0],[.082,.15*Math.cos(a),.15*Math.sin(a)],.013,wood,12,5);
      }
    } else if (part==='branch') {
      const bark=[.35,.24,.12],leaf=[.40,.55,.22];
      g.beam([-.12,0,0],[.92,.045,0],.032,bark,12,7);
      for(let i=0;i<8;i++){
        const x=-.11+i*.106,sign=i%2?1:-1;
        const end=[x+.15,.024+i*.007,sign*(.18+(i%4)*.05)];
        g.beam([x,0,0],end,.011,bark,12,5);
        g.tri(end,[end[0]+.12,end[1]+.045,end[2]+sign*.09],[end[0]+.16,end[1],end[2]-sign*.037],leaf,16);
        g.tri(end,[end[0]+.16,end[1],end[2]-sign*.037],[end[0]+.12,end[1]-.045,end[2]+sign*.09],leaf,16);
      }
    } else {
      g.beam([0,0,-.12],[0,0,1.1],1,[.47,.49,.47],7,9);
    }
  }

  const api={start,audience,create,update,trunk,photo,blocked,model,route};
  if (typeof module!=='undefined'&&module.exports) module.exports=api;
  else root.ParkZooFeeding=api;
})(typeof window!=='undefined'?window:globalThis);
