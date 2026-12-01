const { test } = require('node:test');
const assert = require('node:assert/strict');
const Outing = require('../park-outing.js');
const Train = require('../park-avenue-train.js');
const Venues = require('../park-venues.js');

function walking(blocked = () => false, pedestrianBlocked) {
  const actor = { odo:0, stamina:4 };
  const outing = Outing.create(actor,Train.make(),{cx:36,cz:-375},{
    blocked, pedestrianBlocked, height:() => 0, surface:() => 3, changed:() => {}
  });
  outing.begin();
  Object.assign(actor,{x:0,z:0,heading:0});
  function step(keys, frames) {
    for (let i = 0; i < frames; i++) outing.motion(1/120,keys,0,1,4);
  }
  return { actor, outing, step };
}

test('foot movement accelerates, normalizes diagonals and brakes within a short step', () => {
  const {actor,outing,step} = walking();
  outing.motion(0,{},0,1,4);
  step({up:true},1);
  assert(actor.v > 0 && actor.v < .3);
  step({up:true,right:true},60);
  assert(Math.abs(actor.v-2.4)<.001);
  const release = [actor.x,actor.z], phase = outing.state.gaitPhase;
  step({},30);
  const coast = Math.hypot(actor.x-release[0],actor.z-release[1]);
  assert(coast > .04 && coast < .2);
  assert.equal(actor.v,0);
  assert(outing.state.gaitPhase !== phase);
  const stoppedPhase = outing.state.gaitPhase;
  step({},40);
  assert.equal(outing.state.gaitPhase,stoppedPhase);
});

test('a held sprint settles into a walk until enough stamina returns', () => {
  const {actor,outing,step} = walking();
  const sprint = {up:true,turbo:true};
  step(sprint,560);
  assert(outing.state.exhausted);
  assert(Math.abs(actor.v-2.4)<.001);
  for (let i = 0; i < 60; i++) {
    step(sprint,1);
    assert(actor.v <= 2.401);
  }
  step(sprint,140);
  assert(!outing.state.exhausted);
  assert(outing.state.sprinting && actor.v > 3);
});

test('partial stick input walks slowly while a diagonal push stays within full speed', () => {
  const {actor,step} = walking();
  step({moveForward:.4},84);
  assert(Math.abs(actor.v-.96)<.001);
  step({moveForward:1,moveRight:1},84);
  assert(Math.abs(actor.v-2.4)<.001);
  step({},30);
  assert.equal(actor.v,0);
});

test('wall sliding and input cancellation discard impact and drift', () => {
  const {actor,outing,step} = walking((x,z) => x > .6);
  step({up:true,right:true},120);
  assert(actor.x <= .6 && actor.z < -1);
  assert(actor.v > 1 && actor.v < 2);
  outing.stopWalking();
  const position = [actor.x,actor.z];
  step({},50);
  assert.deepEqual([actor.x,actor.z],position);
  assert.equal(actor.v,0);
});

test('sprinting cannot push through a visitor and a teleport inside one can walk out', () => {
  const [visitor]=Venues.makeVisitors([[[0,0],[0,-7]]],()=>false);
  const crowd=Venues.createVisitorCrowd([visitor],()=>false);
  const {actor,outing,step}=walking(()=>false,crowd.blocked);
  const pose=crowd.pose(visitor);
  Object.assign(actor,{x:pose.x,z:pose.z+1.4});
  step({up:true,turbo:true},120);
  assert(actor.z-pose.z >= .57-1e-6 && actor.z-pose.z < .61);
  assert(outing.walkBlocked(pose.x,pose.z));
  Object.assign(actor,{x:pose.x,z:pose.z+.03});
  step({down:true},85);
  assert(actor.z > pose.z+.8);
});

test('camera sampling catches a thin obstruction and keeps clear framing at full reach', () => {
  const target = [0,1,0], eye = [5,1.5,0];
  assert.equal(Outing.cameraClearance(target,eye,()=>false),1);
  const limit = Outing.cameraClearance(target,eye,(x,y,z,radius) =>
    x + radius >= 1.98 && x - radius <= 2.0);
  assert(limit * 5 > 1.4 && limit * 5 < 1.98);
  assert.equal(Outing.cameraClearance(target,target,()=>true),1);
});
