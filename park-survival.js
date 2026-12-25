// State and hit detection for the park's fictional infected mode.
(function (root) {
  'use strict';

  const TAU=2*Math.PI;
  const forms=[
    {kind:'visitor',pace:1.48,points:60,radius:.44,maxHp:100,body:[.88,.34,.85,.28]},
    {kind:'dog',pace:2.31,points:90,radius:.39,maxHp:65,body:[.39,.35,.41,.58]},
    {kind:'bird',pace:2.74,points:110,radius:.31,maxHp:48,body:[.035,.30,.28,.39]}
  ];
  const health=5;
  const weapons={
    axe:{range:2.34,interval:.65,damage:135,impulse:4.8,spread:0},
    pistol:{capacity:10,supply:30,reload:1.08,range:36,interval:.26,damage:58,impulse:2.7,spread:0},
    shotgun:{capacity:4,supply:12,reload:1.60,range:24,interval:.70,damage:32,impulse:8.3,spread:.108}
  };
  const slots=Object.keys(weapons);
  const breakTime=12;
  const shotPattern=[[0,0],[-.86,-.22],[.71,.28],[-.33,.67],[.43,-.67],[.15,.89],[-.57,-.65]];
  const normal=(x,y,z)=>{const l=Math.hypot(x,y,z)||1;return [x/l,y/l,z/l];};
  const clamp=(value,lo,hi)=>Math.max(lo,Math.min(hi,value));

  function cameraRay(yaw,pitch,screenX,screenY,fov,aspect) {
    const sy=Math.sin(yaw), cy=Math.cos(yaw), sp=Math.sin(pitch), cp=Math.cos(pitch);
    const half=Math.tan(fov/2), x=screenX*half*aspect, y=screenY*half;
    return normal(sy*cp+x*cy-y*sy*sp,sp+y*cp,-cy*cp+x*sy+y*cy*sp);
  }

  function birdLift(e,time) { return .99+Math.sin(time*4.6+e.travel*.64)*.33; }

  function hitDistance(origin,ray,enemy,y) {
    const [center,rx,ry,rz]=enemy.body, c=Math.cos(enemy.heading),s=Math.sin(enemy.heading);
    const dx=origin[0]-enemy.x,dz=origin[2]-enemy.z;
    const x=(dx*c+dz*s)/rx, v=(origin[1]-y-center)/ry, z=(-dx*s+dz*c)/rz;
    const a=(ray[0]*c+ray[2]*s)/rx, b=ray[1]/ry, d=(-ray[0]*s+ray[2]*c)/rz;
    const scale=a*a+b*b+d*d, dot=x*a+v*b+z*d, offset=x*x+v*v+z*z-1;
    const discriminant=dot*dot-scale*offset;
    if (discriminant<0) return Infinity;
    const root=Math.sqrt(discriminant);
    return -dot+root<0 ? Infinity : Math.max(0,(-dot-root)/scale);
  }

  function create(world) {
    const initial=Number.isFinite(world.best) && world.best>0 ? world.best : 0;
    const state={best:initial};
    const terrain=world.height || (()=>0);
    const occludes=world.occludes || ((x,y,z)=>world.blocked(x,z,.04));
    const attackTime=.105;
    let angle=0;

    function begin() {
      const ammo=Object.fromEntries(slots.filter(id=>weapons[id].capacity).map(id=>{
        const spec=weapons[id];
        return [id,{rounds:spec.capacity,reserve:spec.supply}];
      }));
      Object.assign(state,{wave:0,wait:6,left:0,health,score:0,time:0,shield:0,impact:0,rest:null,
        weapon:'pistol',ammo,cooldown:0,reloading:0,equip:0,windup:0,shot:null,hit:0,down:false,
        enemies:[],fallen:[],pickups:[],particles:[],banner:'',bannerTime:0,over:false});
      angle=0;
    }
    begin();

    function select(id) {
      if (state.over || !Object.hasOwn(weapons,id) || id===state.weapon) return false;
      state.weapon=id;
      state.reloading=state.windup=0;
      state.equip=.21;
      state.cooldown=Math.max(state.cooldown,.21);
      return true;
    }

    function reload() {
      const spec=weapons[state.weapon], ammo=state.ammo[state.weapon];
      if (!ammo || ammo.rounds>=spec.capacity || !ammo.reserve || state.over || state.reloading || state.equip>0) return false;
      state.reloading=spec.reload;
      world.signal?.('reload');
      return true;
    }

    function fillMagazine(id) {
      const ammo=state.ammo[id], rounds=Math.min(ammo.reserve,weapons[id].capacity-ammo.rounds);
      ammo.rounds+=rounds;
      ammo.reserve-=rounds;
      return rounds;
    }

    function canRearm() {
      return !!state.rest && state.wait>0 && !state.over && Object.entries(state.ammo).some(([id,ammo])=>ammo.reserve && ammo.rounds<weapons[id].capacity);
    }

    function rearm() {
      if (!canRearm()) return false;
      for (const id of Object.keys(state.ammo)) fillMagazine(id);
      state.reloading=0;
      world.signal?.('latch',{volume:.68});
      return true;
    }

    function nextWave() {
      if (state.over || state.wait<=.10) return false;
      state.wait=.10;
      return true;
    }

    function spawnPickup(actor, forcedKind) {
      if (state.pickups.length >= 3) return;
      const kind = forcedKind || (state.health < health && state.pickups.every(p => p.kind !== 'medkit') ? 'medkit' : 'ammo');
      for (let attempt = 0; attempt < 24; attempt++) {
        angle = (angle + 2.3999632297) % TAU;
        const ring = 9.5 + (attempt % 4) * 3.1;
        const x = actor.x + Math.sin(angle) * ring, z = actor.z - Math.cos(angle) * ring;
        const surface = world.surface(x, z);
        if (world.blocked(x, z, .45) || !surface || surface === 10) continue;
        state.pickups.push({ kind, x, z, age: 0 });
        break;
      }
    }

    function spawn(actor) {
      const wave=++state.wave, size=Math.min(18,5+wave*2);
      state.rest=null;
      state.left=44;
      for (let i=0;i<size;i++) {
        const form=forms[i%forms.length];
        for (let attempt=0;attempt<36;attempt++) {
          angle=(angle+2.3999632297)%TAU;
          const ring=11.8+(i%4)*2.3+attempt%3, x=actor.x+Math.sin(angle)*ring,z=actor.z-Math.cos(angle)*ring;
          const surface=world.surface(x,z);
          if (world.blocked(x,z,form.radius) || !surface || surface===10) continue;
          if (state.enemies.some(e=>Math.hypot(e.x-x,e.z-z)<1.35)) continue;
          const maxHp=form.maxHp+Math.min(41,(wave-1)*5);
          state.enemies.push({...form,maxHp,hp:maxHp,x,z,heading:angle+Math.PI,travel:i*.47,
            pace:form.pace+Math.min(.8,(wave-1)*.087),vx:0,vz:0,stagger:0});
          break;
        }
      }
      if (wave % 3 === 0) {
        for (let attempt = 0; attempt < 36; attempt++) {
          angle = (angle + 2.3999632297) % TAU;
          const ring = 15.5 + (attempt % 4) * 2.5;
          const x = actor.x + Math.sin(angle) * ring, z = actor.z - Math.cos(angle) * ring;
          const surface = world.surface(x, z);
          if (world.blocked(x, z, .58) || !surface || surface === 10) continue;
          const bossHp = 280 + wave * 25;
          state.enemies.push({
            kind: 'visitor', boss: true, pace: 1.32 + Math.min(.45, wave * .04), points: 300,
            radius: .58, maxHp: bossHp, hp: bossHp, body: [1.18, .48, 1.15, .40],
            x, z, heading: angle + Math.PI, travel: 0, vx: 0, vz: 0, stagger: 0
          });
          state.banner = 'Волна ' + wave + ': Вожак!';
          state.bannerTime = 4.2;
          break;
        }
      }
      spawnPickup(actor);
      if (!state.enemies.length) state.wait=1.2;
    }

    function finishWave(cleared) {
      state.enemies.length=0;
      state.left=0;
      state.score+=state.wave*(cleared?35:12);
      const healed=cleared && state.health<health;
      if (healed) state.health++;
      let refilled=0;
      for (const [id,ammo] of Object.entries(state.ammo)) {
        const supply=weapons[id].supply;
        const added=Math.min(supply-ammo.reserve,Math.ceil(supply*(cleared?.28:.14)));
        ammo.reserve+=added;
        refilled+=added;
      }
      state.rest={cleared,healed,refilled};
      state.wait=breakTime;
    }

    function stopAt(origin,direction,limit) {
      for (let t=.10;t<limit;t+=.23) {
        if (occludes(origin[0]+direction[0]*t,origin[1]+direction[1]*t,origin[2]+direction[2]*t)) return t;
      }
      return limit;
    }

    function heightAt(enemy) {
      return terrain(enemy.x,enemy.z)+(enemy.kind==='bird'?birdLift(enemy,state.time):0);
    }

    function nearest(aim,ray,limit) {
      let thing=null, distance=limit;
      for (const enemy of state.enemies) {
        if (Math.abs(enemy.x-aim.origin[0])>limit || Math.abs(enemy.z-aim.origin[2])>limit) continue;
        const t=hitDistance(aim.origin,ray,enemy,heightAt(enemy));
        if (t<distance) { thing=enemy;distance=t; }
      }
      const wall=stopAt(aim.origin,ray,distance);
      return wall<distance ? {enemy:null,distance:wall} : {enemy:thing,distance};
    }

    function hurt(enemy,damage,dx,dz,push) {
      const length=Math.hypot(dx,dz)||1, speed=(enemy.boss ? push * .42 : push)/length;
      enemy.hp=Math.max(0,enemy.hp-damage);
      enemy.vx=dx*speed;
      enemy.vz=dz*speed;
      enemy.stagger=(enemy.boss ? .08 : .15)+push*(enemy.boss ? .01 : .023);
      state.hit=.18;
      const py = heightAt(enemy) + enemy.body[0] * .75;
      for (let p = 0; p < 3; p++) {
        const a = (state.time * 13 + p * 2.1 + enemy.x) % TAU;
        state.particles.push({
          x: enemy.x, y: py, z: enemy.z,
          vx: Math.sin(a) * 1.9 + dx / length * 1.4,
          vy: 1.5 + (p % 2) * 1.1,
          vz: Math.cos(a) * 1.9 + dz / length * 1.4,
          age: 0
        });
      }
      if (state.particles.length > 42) state.particles.splice(0, state.particles.length - 42);
      if (enemy.hp>0) return;
      state.score+=enemy.points;
      state.down=true;
      state.enemies.splice(state.enemies.indexOf(enemy),1);
      if (enemy.boss) {
        state.pickups.push({ kind: state.health < health ? 'medkit' : 'ammo', x: enemy.x, z: enemy.z, age: 0 });
        state.banner = 'Вожак повержен · +300';
        state.bannerTime = 3.2;
      }
      const lift=enemy.kind==='bird'?birdLift(enemy,state.time):.03;
      state.fallen.push({...enemy,lift,vy:.72+push*.21,fall:0,age:0,resting:false,
        tumble:(enemy.travel%1<.5?-1:1)});
      if (state.fallen.length>28) state.fallen.shift();
    }

    function swing(aim) {
      const spec=weapons.axe, candidates=[];
      for (const enemy of state.enemies) {
        const dx=enemy.x-aim.origin[0],dz=enemy.z-aim.origin[2];
        const y=heightAt(enemy)+enemy.body[0],dy=y-aim.origin[1];
        const length=Math.hypot(dx,dy,dz), reach=Math.hypot(dx,dz);
        if (reach>spec.range+enemy.radius || length<.05) continue;
        const direction=[dx/length,dy/length,dz/length];
        const facing=direction[0]*aim.direction[0]+direction[1]*aim.direction[1]+direction[2]*aim.direction[2];
        if (facing<.66 || stopAt(aim.origin,direction,length)<length) continue;
        candidates.push({enemy,dx,dz,length});
      }
      candidates.sort((a,b)=>a.length-b.length).slice(0,2).forEach(({enemy,dx,dz})=>{
        hurt(enemy,spec.damage,dx,dz,spec.impulse);
      });
      if (candidates.length) world.signal?.('contact',{volume:.80});
    }

    function fire(aim,spec) {
      const gun=state.weapon, ammo=state.ammo[gun];
      if (!ammo.rounds) {
        if (!reload()) { state.cooldown=.32; world.signal?.('tick',{volume:.68}); }
        return;
      }
      ammo.rounds--;
      state.cooldown=spec.interval;
      state.down=false;
      const f=aim.direction, side=normal(-f[2],0,f[0]);
      const up=[-side[2]*f[1],side[2]*f[0]-side[0]*f[2],side[0]*f[1]];
      const targets=new Map(), ends=[];
      for (const [x,y] of gun==='shotgun'?shotPattern:[shotPattern[0]]) {
        const dx=x*spec.spread,dy=y*spec.spread;
        const ray=normal(f[0]+side[0]*dx+up[0]*dy,f[1]+up[1]*dy,f[2]+side[2]*dx+up[2]*dy);
        const hit=nearest(aim,ray,spec.range);
        if (hit.enemy) targets.set(hit.enemy,(targets.get(hit.enemy)||0)+1);
        ends.push({point:aim.origin.map((p,i)=>p+ray[i]*hit.distance),impact:hit.distance<spec.range});
      }
      state.shot={weapon:gun,age:0,ends};
      for (const [enemy,count] of targets) {
        const dx=enemy.x-aim.origin[0],dz=enemy.z-aim.origin[2];
        const push=gun==='shotgun' ? spec.impulse*Math.min(1,.27+count*.15) : spec.impulse;
        hurt(enemy,spec.damage*count,dx,dz,push);
      }
      world.signal?.(gun);
      if (targets.size) world.signal?.('contact',{volume:.46});
    }

    function attack(aim) {
      if (!aim || state.cooldown>0 || state.reloading>0 || state.equip>0) return;
      const spec=weapons[state.weapon];
      if (state.weapon==='axe') {
        state.cooldown=spec.interval;
        state.windup=attackTime;
        state.shot={weapon:'axe',age:0,ends:[]};
        world.signal?.('swing');
      } else fire(aim,spec);
    }

    function stepImpulse(e,dt,drag) {
      if (Math.abs(e.vx)+Math.abs(e.vz)<.015) return;
      const x=e.x+e.vx*dt,z=e.z+e.vz*dt;
      if (!world.blocked(x,z,e.radius)) {e.x=x;e.z=z;}
      else {e.vx*=.12;e.vz*=.12;}
      const decay=Math.exp(-dt*drag);
      e.vx*=decay;e.vz*=decay;
    }

    function updateFallen(dt) {
      state.fallen=state.fallen.filter(e=>{
        e.age+=dt;
        if (e.age>5.2) return false;
        stepImpulse(e,dt,e.resting?5.5:1.9);
        e.fall=Math.min(1.55,e.fall+dt*(e.resting?3:5.3));
        if (!e.resting) {
          e.vy-=dt*8.4;
          e.lift+=e.vy*dt;
          if (e.lift<=0) { e.lift=0;e.vy=0;e.resting=true; }
        }
        return true;
      });
    }

    function clearPath(actor,thing) {
      const d=Math.hypot(thing.x-actor.x,thing.z-actor.z), steps=Math.ceil(d/.72);
      for (let step=1;step<steps;step++) {
        const t=step/steps;
        if (world.blocked(actor.x+(thing.x-actor.x)*t,actor.z+(thing.z-actor.z)*t,.08)) return false;
      }
      return true;
    }

    function approach(e,actor,dt) {
      if (e.stagger>0) {
        e.stagger=Math.max(0,e.stagger-dt);
        stepImpulse(e,dt,6);
        return;
      }
      const dx=actor.x-e.x,dz=actor.z-e.z,distance=Math.hypot(dx,dz);
      const bearing=Math.atan2(dx,-dz),d=Math.min(distance,e.pace*dt);
      for (const turn of [0,.56,-.56,1.05,-1.05,1.69,-1.69,2.35,-2.35]) {
        const heading=bearing+turn,x=e.x+Math.sin(heading)*d,z=e.z-Math.cos(heading)*d;
        if (world.blocked(x,z,e.radius)) continue;
        e.x=x;e.z=z;e.heading=heading;e.travel+=d;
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

    function tick(dt,actor,aim,pressed) {
      if (state.over) return;
      state.time+=dt;
      state.cooldown=Math.max(0,state.cooldown-dt);
      state.equip=Math.max(0,state.equip-dt);
      state.shield=Math.max(0,state.shield-dt);
      state.impact=Math.max(0,state.impact-dt);
      state.hit=Math.max(0,state.hit-dt);
      if (state.shot) {
        state.shot.age+=dt;
        if (state.shot.age>.53) state.shot=null;
      }
      if (state.reloading>0) {
        state.reloading=Math.max(0,state.reloading-dt);
        if (!state.reloading) {
          fillMagazine(state.weapon);
          world.signal?.('latch',{volume:.68});
        }
      }
      if (state.wait>0) {
        state.wait=Math.max(0,state.wait-dt);
        if (!state.wait) spawn(actor);
      } else if (state.enemies.length) {
        state.left=Math.max(0,state.left-dt);
        if (!state.left) finishWave(false);
      }
      const before=state.enemies.length;
      if (state.windup>0) {
        state.windup=Math.max(0,state.windup-dt);
        if (!state.windup && aim) {state.down=false;swing(aim);}
      }
      if (pressed) attack(aim);
      if (before && !state.enemies.length) finishWave(true);
      for (const enemy of state.enemies) {
        approach(enemy,actor,dt);
        if (state.over) break;
      }
      updateFallen(dt);
      state.bannerTime = Math.max(0, state.bannerTime - dt);
      state.particles = state.particles.filter(p => {
        p.age += dt;
        if (p.age > .65) return false;
        p.vy -= 9.5 * dt;
        p.x += p.vx * dt; p.y = Math.max(terrain(p.x, p.z) + .03, p.y + p.vy * dt); p.z += p.vz * dt;
        return true;
      });
      state.pickups = state.pickups.filter(item => {
        item.age += dt;
        if (item.age > 45) return false;
        if (Math.hypot(item.x - actor.x, item.z - actor.z) > 1.45) return true;
        if (item.kind === 'medkit' && state.health < health) {
          state.health = Math.min(health, state.health + 1);
          state.banner = 'Аптечка · здоровье +1';
        } else {
          state.ammo.pistol.reserve = Math.min(weapons.pistol.supply, state.ammo.pistol.reserve + 10);
          state.ammo.shotgun.reserve = Math.min(weapons.shotgun.supply, state.ammo.shotgun.reserve + 4);
          state.score += 40;
          state.banner = 'Боезапас · патроны +40 очк.';
        }
        state.bannerTime = 2.8;
        world.signal?.('coin', { volume: .72 });
        return false;
      });
    }

    function cancelAttack() {
      if (state.windup>0) { state.windup=0;state.shot=null; }
    }
    return {state,begin,tick,select,reload,canRearm,rearm,nextWave,cancelAttack};
  }

  const api={create,health,weapons,slots,cameraRay,birdLift};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else root.ParkSurvival=api;
})(typeof window!=='undefined'?window:globalThis);
