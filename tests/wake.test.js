const {test}=require('node:test');
const assert=require('node:assert/strict');
const Wake=require('../park-wake.js');

test('wake crests follow travelled water and stay behind after steering and braking',()=>{
  const wake=Wake.create(), boat={kind:'boat',x:0,z:0};
  wake.update(1,boat,0);
  boat.z=-.4;
  wake.update(1.2,boat,2.4);
  assert.equal(wake.region[3],1);
  assert(Math.abs(wake.samples[1]-1.06)<.001);
  const first=wake.samples.slice(0,3);
  boat.x=.5;
  wake.update(1.4,boat,2.4);
  assert.equal(wake.region[3],2);
  assert.deepEqual(wake.samples.slice(0,3),first);
  assert(Math.abs(wake.samples[6]-Math.PI/2)<.001);
  wake.update(1.8,boat,0);
  assert.equal(wake.region[3],2);
  assert(wake.samples[3]>.5 && wake.samples[7]>.35);
  wake.update(4,null,0);
  assert.equal(wake.region[3],0);
});

test('stationary, respawned and blocked vessels do not leave new wake crests',()=>{
  const wake=Wake.create(), boat={kind:'catamaran',x:0,z:0};
  wake.update(1,boat,0);
  wake.update(1.2,boat,2);
  boat.x=50;
  wake.update(1.4,boat,2);
  wake.update(1.6,null,0);
  assert.equal(wake.region[3],0);
  wake.update(1.8,boat,2);
  assert.equal(wake.region[3],0);
  boat.z+=.5;
  wake.update(2,boat,-2);
  assert.equal(wake.region[3],1);
  assert(Math.abs(wake.samples[1]+.83)<.001);
});
