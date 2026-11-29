const { test } = require('node:test');
const assert = require('node:assert/strict');
const Outing = require('../park-outing.js');
const Train = require('../park-avenue-train.js');

function board(kind = 'boat', entrance = false) {
  const actor = { odo:0, stamina:4 };
  const rules = { blockExit:false, blockWater:false };
  const outing = Outing.create(actor,Train.make(),{cx:36,cz:-375},{
    blocked:() => rules.blockExit, height:() => 0, surface:() => 3,
    changed:() => {}, water:() => !rules.blockWater
  });
  outing.begin();
  const vessel = outing.state.vessels.find(item => item.kind === kind && !!item.entrancePier === entrance);
  Object.assign(actor,vessel.board);
  outing.act();
  assert.equal(outing.state.vehicle,vessel);
  return {actor, outing, vessel, rules};
}

function moveToBuoy(actor, vessel) {
  const point = Outing.local(Outing.dock,vessel.side * 2.6,-42);
  Object.assign(actor,point,{heading:Outing.dock.heading,v:0});
  Object.assign(vessel,point,{heading:actor.heading});
}

function hook(outing) {
  assert.equal(outing.prompt().id,'water-cast');
  outing.act();
  outing.tick(outing.state.biteAt,4);
  assert.equal(outing.prompt().id,'hook');
  outing.act();
  assert.equal(outing.state.angling.phase,'reeling');
}

function pull(outing, seconds, up) {
  for (let i = 0; i < Math.round(seconds * 120); i++) {
    if (outing.state.angling.phase !== 'reeling') return;
    outing.motion(1/120,{up},0,1,4);
  }
}

function cruise(kind, speed) {
  const scenario = board(kind);
  const { actor, outing, vessel } = scenario;
  const point = Outing.local(Outing.dock, 9, -55);
  Object.assign(actor, point, { v: speed });
  Object.assign(vessel, point);
  function advance(keys, seconds) {
    for (let i = 0; i < Math.round(seconds * 120); i++) outing.motion(1 / 120, keys, 0, 1, 4);
  }
  return { ...scenario, point, advance };
}

test('the rowboat coasts farther than the catamaran at equal entry speed', () => {
  const row = cruise('boat', 3);
  const cat = cruise('catamaran', 3);
  const braking = cruise('boat', 3);
  for (const item of [row, cat]) item.advance({}, 1.25);
  braking.advance({ turbo:true }, 1.25);
  const traveled = ({ actor, point }) => Math.hypot(actor.x - point.x, actor.z - point.z);
  assert(traveled(row) > traveled(cat) + .3);
  assert(row.actor.v > cat.actor.v && cat.actor.v > 0);
  assert.equal(braking.actor.v, 0);
  assert(traveled(cat) > traveled(braking) + 1);
});

test('the entrance catamaran docks at its own berth only at low speed', () => {
  const {actor,outing,vessel,rules}=board('catamaran',true);
  const far=Outing.local(vessel.home,0,-8);
  Object.assign(actor,far);
  assert.equal(outing.sailingGoal(),vessel.home);
  assert(outing.prompt().disabled);
  assert(!outing.leaveActivity());
  const adjacent=Outing.entranceBerths[1], wrongBerth=Outing.local(adjacent,2.1,0);
  Object.assign(actor,wrongBerth,{v:0});
  assert(Math.hypot(actor.x-adjacent.x,actor.z-adjacent.z)<2.75);
  assert(Math.hypot(actor.x-vessel.home.x,actor.z-vessel.home.z)>2.75);
  assert(outing.prompt().disabled);
  outing.act();
  assert.equal(outing.state.vehicle,vessel);
  Object.assign(actor,vessel.home,{v:1.05});
  assert(outing.prompt().disabled);
  outing.act();
  assert.equal(outing.state.vehicle,vessel);
  actor.v=.3;
  rules.blockExit=true;
  assert(!outing.leaveActivity());
  rules.blockExit=false;
  assert(outing.leaveActivity());
  assert.equal(outing.state.mode,'walk');
  assert.deepEqual([actor.x,actor.z],[vessel.board.x,vessel.board.z]);
  assert.deepEqual([vessel.x,vessel.z],[vessel.home.x,vessel.home.z]);
  assert.equal(outing.state.money,600-vessel.price);
});

test('moving boats bank with accepted steering and carry the rider through the same roll', () => {
  const row = cruise('boat', 4.2);
  const cat = cruise('catamaran', 3.5);
  const reverse = cruise('boat', -1.45);
  const stationary = cruise('boat', 0);
  for (const item of [row, cat]) item.advance({ up:true, right:true }, .85);
  reverse.advance({ down:true, right:true }, .85);
  stationary.advance({ right:true }, .85);
  assert(row.vessel.roll < -.15 && cat.vessel.roll < -.04);
  assert(Math.abs(row.vessel.roll) > 2 * Math.abs(cat.vessel.roll));
  assert(reverse.vessel.roll > .02);
  assert.equal(stationary.vessel.roll, 0);
  assert(stationary.actor.heading > Outing.dock.heading);
  const sit = row.outing.seat();
  const expected = Outing.local(row.vessel, -row.vessel.seat * Math.sin(row.vessel.roll), .33);
  assert.equal(sit.roll, row.vessel.roll);
  assert(Math.hypot(sit.x - expected.x, sit.z - expected.z) < 1e-8);
  assert(Math.abs(sit.y - row.vessel.seat * Math.cos(row.vessel.roll)) < 1e-8);
  const heading = cat.actor.heading;
  cat.rules.blockWater = true;
  cat.advance({ up:true, right:true }, .5);
  assert.equal(cat.actor.heading, heading);
  assert(Math.abs(cat.vessel.roll) < .004);
  row.advance({ turbo:true }, 1.5);
  assert(Math.abs(row.vessel.roll) < .006);
  assert(row.outing.leaveActivity());
  assert.equal(row.vessel.roll, 0);
});

test('both vessels brake at the buoy without changing seats or reversing', () => {
  for (const kind of ['boat','catamaran']) {
    const {actor, outing, vessel} = board(kind);
    moveToBuoy(actor,vessel);
    actor.v = 1.7;
    assert.equal(outing.prompt().id,'water-cast');
    assert(outing.prompt().disabled);
    outing.act();
    assert.equal(outing.state.angling.phase,'idle');
    for (let i = 0; i < 56; i++) outing.motion(1/120,{up:true,turbo:true},0,1,4);
    assert.equal(actor.v,0);
    assert(!outing.prompt().disabled);
    assert.equal(outing.state.vehicle,vessel);
  }
});

test('waiting, hooking and tension fishing keep the boat mounted and pay one catch', () => {
  const {actor, outing, vessel, rules} = board();
  const balance = outing.state.money;
  moveToBuoy(actor,vessel);
  hook(outing);
  const water = {x:vessel.x,z:vessel.z};
  pull(outing,1.35,true);
  const high = outing.state.angling.tension;
  pull(outing,1.2,false);
  assert(outing.state.angling.tension < high);
  pull(outing,1.4,true);
  pull(outing,.5,false);
  pull(outing,1,true);
  assert.equal(vessel.x,water.x);
  assert.equal(vessel.z,water.z);
  assert.equal(outing.state.angling.phase,'idle');
  assert.equal(outing.state.mode,'sail');
  assert.equal(outing.state.caught,1);
  assert.equal(outing.state.money,balance + 100);
  outing.tick(20,4);
  assert.equal(outing.state.money,balance + 100);
  rules.blockExit = true;
  assert(!outing.leaveActivity());
  assert.equal(outing.state.vehicle,vessel);
  rules.blockExit = false;
  assert(outing.leaveActivity());
  assert.equal(outing.state.mode,'walk');
  assert.deepEqual({x:vessel.x,z:vessel.z},{x:vessel.home.x,z:vessel.home.z});
});

test('a missed bite or a snapped line leaves the boat ready for a retry', () => {
  const {actor, outing, vessel} = board();
  moveToBuoy(actor,vessel);
  outing.act();
  outing.tick(outing.state.biteAt + 2.3,4);
  assert.equal(outing.state.angling.phase,'idle');
  assert.equal(outing.state.vehicle,vessel);
  hook(outing);
  pull(outing,3,true);
  assert.match(outing.state.message,/леск/i);
  assert.equal(outing.state.angling.phase,'idle');
  assert.equal(outing.state.caught,0);
  assert.equal(outing.state.money,600-vessel.price);
  assert.equal(outing.prompt().id,'water-cast');
});
