const {test}=require('node:test');
const assert=require('node:assert/strict');
const Survival=require('../park-survival.js');

const actor={x:0,z:0};
const step=1/120;
const aim=(pitch=0,x=0,y=1.61)=>({origin:[0,y,0],direction:Survival.cameraRay(0,pitch,x,0,Math.PI/3,1.5)});
const open={blocked:()=>false,surface:()=>2};

function advance(run,time,look=null) {
  for(let remaining=time;remaining>0;remaining-=step)run.tick(Math.min(remaining,step),actor,look,false);
}

function wave(options={}) {
  const run=Survival.create({...open,...options});
  advance(run,run.state.wait+.05);
  return run;
}

function isolate(run,kind,x,z) {
  const enemy=run.state.enemies.find(e=>e.kind===kind);
  Object.assign(enemy,{x,z,heading:0,pace:0});
  run.state.enemies=[enemy];
  return enemy;
}

test('waves spawn infected people, birds and dogs and clearing the wave restores one health',()=>{
  const run=wave(), state=run.state;
  assert.equal(state.wave,1);
  assert.deepEqual([...new Set(state.enemies.map(e=>e.kind))].sort(),['bird','dog','visitor']);
  const enemy=isolate(run,'visitor',0,-4);
  state.health=3;
  run.tick(step,actor,aim(-.12),true);
  assert.equal(enemy.hp,42);
  assert.equal(state.ammo.pistol.rounds,9);
  advance(run,.27);
  run.tick(step,actor,aim(-.12),true);
  assert.equal(state.enemies.length,0);
  assert.equal(state.score,95);
  assert.equal(state.health,4);
  assert(state.fallen[0].lift>0);
  assert(state.wait>0);
  advance(run,state.wait+step);
  assert.equal(state.wave,2);
});

test('pistol ray hits off center at the right height and scenery stops it',()=>{
  const look=aim(-.12,.35);
  assert(Math.abs(Math.hypot(...look.direction)-1)<1e-8);
  const x=look.direction[0]/-look.direction[2]*5;
  const run=wave(), enemy=isolate(run,'visitor',x,-5);
  run.tick(step,actor,aim(-.12),true);
  assert.equal(enemy.hp,100);
  advance(run,.27);
  run.tick(step,actor,look,true);
  assert.equal(enemy.hp,42);

  const covered=wave({occludes:(x,y,z)=>z< -1.9&&z> -2.24});
  const shelter=isolate(covered,'visitor',x,-5);
  covered.tick(step,actor,look,true);
  assert.equal(shelter.hp,100);
  assert(covered.state.shot.ends[0].point[2]> -2.3);
});

test('the shotgun damages several targets and defeated bodies move and settle',()=>{
  const run=wave(), state=run.state;
  const dogs=state.enemies.filter(e=>e.kind==='dog').slice(0,2);
  dogs.forEach((e,i)=>Object.assign(e,{x:i?.38:-.38,z:-2.8,heading:0,pace:0,hp:45}));
  state.enemies=dogs;
  run.select('shotgun');
  advance(run,.23);
  run.tick(step,actor,aim(-.39),true);
  assert.equal(state.ammo.shotgun.rounds,3);
  assert.equal(state.shot.ends.length,7);
  assert(dogs.every(e=>e.hp<45));
  assert(state.fallen.length>0);
  const body=state.fallen[0];
  assert(Math.hypot(body.vx,body.vz)>3);
  advance(run,.32);
  assert(body.z< -3.5 && body.fall>1);
  advance(run,1);
  assert.equal(body.lift,0);
  assert(body.resting);
  advance(run,4);
  assert(!state.fallen.includes(body));
});

test('the axe has a wind-up and short reach and a cancelled swing deals no damage',()=>{
  const run=wave(), state=run.state;
  const enemy=isolate(run,'visitor',0,-4), look=aim(-.27);
  run.select('axe');
  advance(run,.23);
  run.tick(step,actor,look,true);
  assert(state.windup>0);
  advance(run,.16,look);
  assert.equal(enemy.hp,100);
  Object.assign(enemy,{x:0,z:-1.5});
  advance(run,.55);
  run.tick(step,actor,look,true);
  run.cancelAttack();
  advance(run,.68,look);
  assert.equal(enemy.hp,100);
  run.tick(step,actor,look,true);
  advance(run,.16,look);
  assert.equal(state.enemies.length,0);
  assert.equal(state.ammo.pistol.rounds,10);
});

test('a reload transfers reserve after its full timer and switching cancels it',()=>{
  const run=wave(), state=run.state;
  run.tick(step,actor,aim(),true);
  assert(run.reload());
  advance(run,.45);
  assert.deepEqual(state.ammo.pistol,{rounds:9,reserve:30});
  assert(run.select('shotgun'));
  advance(run,.35);
  assert(run.select('pistol'));
  advance(run,.25);
  assert.deepEqual(state.ammo.pistol,{rounds:9,reserve:30});
  assert(run.reload());
  advance(run,Survival.weapons.pistol.reload+step);
  assert.deepEqual(state.ammo.pistol,{rounds:10,reserve:29});
  assert(!run.reload());
});

test('contact ends a run, updates the record once and a restart preserves it',()=>{
  const saved=[];
  const run=wave({best:90,saveBest:value=>saved.push(value)}), state=run.state;
  state.score=240;
  state.enemies.forEach(e=>{e.x=0;e.z=0;});
  advance(run,8);
  assert(state.over);
  assert.equal(state.health,0);
  advance(run,.4);
  assert.deepEqual(saved,[240]);
  run.begin();
  assert(!state.over);
  assert.equal(state.health,Survival.health);
  assert.equal(state.score,0);
  assert.equal(state.best,240);
});

test('outrunning a wave can advance play when some infected remain behind scenery',()=>{
  const run=wave(), state=run.state;
  state.enemies.forEach(e=>e.pace=0);
  advance(run,state.left+step);
  assert.equal(state.enemies.length,0);
  assert.equal(state.score,12);
  advance(run,state.wait+step);
  assert.equal(state.wave,2);
});

test('the player can start early and refill both magazines from one intermission',()=>{
  const run=Survival.create(open), state=run.state;
  advance(run,3);
  assert.equal(state.wave,0);
  assert(run.nextWave());
  assert(!run.nextWave());
  advance(run,.13);
  assert.equal(state.wave,1);
  assert(!run.rearm());
  Object.assign(state.ammo.pistol,{rounds:5,reserve:1});
  Object.assign(state.ammo.shotgun,{rounds:1,reserve:0});
  state.left=.02;
  advance(run,.04);
  assert(state.wait>11);
  assert.deepEqual(state.rest,{cleared:false,healed:false,refilled:7});
  assert(run.reload());
  assert(run.rearm());
  assert.equal(state.reloading,0);
  assert.deepEqual(state.ammo.pistol,{rounds:10,reserve:1});
  assert.deepEqual(state.ammo.shotgun,{rounds:3,reserve:0});
  assert(!run.rearm());
  assert(run.nextWave());
  advance(run,.12);
  assert.equal(state.wave,2);
  assert.equal(state.rest,null);
  assert.equal(state.ammo.pistol.reserve,1);
});
