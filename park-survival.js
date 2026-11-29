// Fictional arcade survival. Pulses clear infected creatures of the park.
(function (root) {
  'use strict';

  const TAU=2*Math.PI;
  const forms=[
    {kind:'visitor',pace:1.56,points:60,radius:.53},
    {kind:'dog',pace:2.38,points:90,radius:.44},
    {kind:'bird',pace:2.82,points:110,radius:.36}
  ];
  const health=5;

  function create(world) {
    const initial=Number.isFinite(world.best) && world.best>0 ? world.best : 0;
    const state={wave:0,wait:2.8,left:0,health,score:0,best:initial,time:0,shield:0,charge:1,flash:0,impact:0,
      pulse:null,enemies:[],over:false};
    let angle=0;

    function begin() {
      Object.assign(state,{wave:0,wait:2.8,left:0,health,score:0,time:0,shield:0,charge:1,flash:0,impact:0,pulse:null,enemies:[],over:false});
      angle=0;
    }

    function spawn(actor) {
      const wave=++state.wave, size=Math.min(18,6+wave*2);
      state.left=38;
      for (let i=0;i<size;i++) {
        const form=forms[i%forms.length];
        for (let attempt=0;attempt<36;attempt++) {
          angle=(angle+2.3999632297)%TAU;
          const ring=13.3+(i%4)*2.4+attempt%3;
          const x=actor.x+Math.sin(angle)*ring,z=actor.z-Math.cos(angle)*ring;
          if (world.blocked(x,z,form.radius) || world.surface(x,z)===0 || world.surface(x,z)===10) continue;
          if (state.enemies.some(e=>Math.hypot(e.x-x,e.z-z)<1.4)) continue;
          state.enemies.push({...form,x,z,heading:angle+Math.PI,travel:i*.47,pace:form.pace+Math.min(.9,(wave-1)*.095)});
          break;
        }
      }
      if (!state.enemies.length) state.wait=1.2;
    }

    function clearPath(actor, thing) {
      const d=Math.hypot(thing.x-actor.x,thing.z-actor.z), steps=Math.ceil(d/1.3);
      for (let step=1;step<steps;step++) {
        const t=step/steps;
        if (world.blocked(actor.x+(thing.x-actor.x)*t,actor.z+(thing.z-actor.z)*t,.08)) return false;
      }
      return true;
    }

    function pulse(actor, bearing) {
      if (state.charge < 1) return;
      state.charge=0;
      state.flash=.16;
      world.signal?.('pulse');
      const sx=Math.sin(bearing),sz=-Math.cos(bearing);
      let target=-1, nearest=22;
      for (let i=0;i<state.enemies.length;i++) {
        const e=state.enemies[i],dx=e.x-actor.x,dz=e.z-actor.z;
        const along=dx*sx+dz*sz, across=Math.abs(dx*sz-dz*sx);
        if (along<0 || along>=nearest || across>e.radius+.32+along*.083 || !clearPath(actor,e)) continue;
        target=i;
        nearest=along;
      }
      state.pulse={x:actor.x,z:actor.z,heading:bearing,length:nearest};
      if (target<0) return;
      state.score+=state.enemies[target].points;
      state.enemies.splice(target,1);
      world.signal?.('point');
      if (!state.enemies.length) finishWave(true);
    }

    function finishWave(cleared) {
      state.enemies.length=0;
      state.left=0;
      state.score+=state.wave*(cleared ? 35 : 12);
      if (cleared) state.health=Math.min(health,state.health+1);
      state.wait=3.6;
    }

    function approach(e, actor, dt) {
      const dx=actor.x-e.x,dz=actor.z-e.z,distance=Math.hypot(dx,dz);
      const bearing=Math.atan2(dx,-dz),d=Math.min(distance,e.pace*dt);
      for (const turn of [0,.56,-.56,1.05,-1.05,1.69,-1.69,2.35,-2.35]) {
        const a=bearing+turn,x=e.x+Math.sin(a)*d,z=e.z-Math.cos(a)*d;
        if (world.blocked(x,z,e.radius)) continue;
        e.x=x; e.z=z; e.heading=a; e.travel+=d;
        break;
      }
      if (state.shield>0 || distance>e.radius+.44 || !clearPath(actor,e)) return;
      state.health--;
      state.shield=1.15;
      state.impact=.34;
      world.signal?.('contact');
      if (state.health>0) return;
      state.over=true;
      if (state.score>state.best) {
        state.best=state.score;
        world.saveBest?.(state.best);
      }
    }

    function tick(dt, actor, bearing, pressed) {
      if (state.over) return;
      state.time+=dt;
      state.charge=Math.min(1,state.charge+dt/.39);
      state.shield=Math.max(0,state.shield-dt);
      state.flash=Math.max(0,state.flash-dt);
      state.impact=Math.max(0,state.impact-dt);
      if (state.wait>0) {
        state.wait=Math.max(0,state.wait-dt);
        if (state.wait===0) spawn(actor);
      } else if (state.enemies.length) {
        state.left=Math.max(0,state.left-dt);
        if (!state.left) finishWave(false);
      }
      if (pressed) pulse(actor,bearing);
      for (const enemy of state.enemies) {
        approach(enemy,actor,dt);
        if (state.over) break;
      }
    }

    return {state,begin,tick};
  }

  const api={create,health};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else root.ParkSurvival=api;
})(typeof window!=='undefined'?window:globalThis);
