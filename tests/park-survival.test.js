const {test}=require('node:test');
const assert=require('node:assert/strict');
const Survival=require('../park-survival.js');

test('waves include people, birds and dogs and award a break after clearing the wave',()=>{
  const run=Survival.create({blocked:()=>false,surface:()=>2});
  const actor={x:0,z:0};
  run.tick(2.8,actor,0,false);
  const state=run.state;
  assert.equal(state.wave,1);
  assert.deepEqual([...new Set(state.enemies.map(e=>e.kind))].sort(),['bird','dog','visitor']);
  state.health=3;
  while(state.enemies.length) {
    const e=state.enemies[0];
    run.tick(.39,actor,Math.atan2(e.x,-e.z),true);
  }
  assert(state.score>500);
  assert.equal(state.health,4);
  assert(state.wait>0);
  run.tick(state.wait,actor,0,false);
  assert.equal(state.wave,2);
});

test('contact ends a run, updates the record once and a restart preserves it',()=>{
  const saved=[];
  const run=Survival.create({blocked:()=>false,surface:()=>2,best:90,saveBest:value=>saved.push(value)});
  const actor={x:0,z:0};
  run.tick(2.8,actor,0,false);
  const state=run.state;
  state.score=240;
  state.enemies.forEach(e=>{e.x=0;e.z=0;});
  for(let i=0;i<1200 && !state.over;i++)run.tick(1/120,actor,0,false);
  assert(state.over);
  assert.equal(state.health,0);
  run.tick(1,actor,0,false);
  assert.deepEqual(saved,[240]);
  run.begin();
  assert(!state.over);
  assert.equal(state.health,Survival.health);
  assert.equal(state.score,0);
  assert.equal(state.best,240);
});

test('outrunning a wave can advance play when some infected remain behind scenery',()=>{
  const run=Survival.create({blocked:()=>false,surface:()=>2});
  const actor={x:0,z:0};
  run.tick(2.8,actor,0,false);
  const state=run.state;
  run.tick(state.left,actor,0,false);
  assert.equal(state.enemies.length,0);
  assert.equal(state.score,12);
  run.tick(state.wait,actor,0,false);
  assert.equal(state.wave,2);
});
