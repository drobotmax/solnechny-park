const { test } = require('node:test');
const assert = require('node:assert/strict');
const Challenges = require('../park-challenges.js');
const Outing = require('../park-outing.js');
const Train = require('../park-avenue-train.js');

function setup(world = {}) {
  const actor = {stamina:4};
  const outing = Outing.create(actor,Train.make(),{cx:36,cz:-375},{
    blocked:() => false, height:() => 0, surface:() => 2, changed:() => {}, fountain:[-28,-316], ...world
  });
  outing.begin();
  return {actor,outing,state:outing.state};
}

test('mushroom clues track uncollected areas and a full basket pays once', () => {
  const {actor,outing,state} = setup();
  Object.assign(actor,Challenges.basket);
  assert.equal(outing.prompt().id,'hunt-start');
  outing.act();
  assert(!outing.startRoute());
  assert(!outing.trackDelivery());
  assert.equal(outing.challengeStep().point,Challenges.groves[0]);

  for (const index of [4,0,1,3,2,5]) {
    Object.assign(actor,Challenges.mushrooms[index]);
    assert.equal(outing.prompt().id,'mushroom');
    outing.act();
    assert.notEqual(outing.prompt()?.id,'mushroom');
    if (index === 1) assert.equal(outing.challengeStep().point,Challenges.groves[1]);
  }
  assert.equal(state.money,600);
  assert.equal(outing.challengeStep().point,Challenges.basket);
  Object.assign(actor,Challenges.basket);
  assert.equal(outing.prompt().id,'hunt-finish');
  outing.act();
  outing.act();
  assert.equal(state.money,780);
  assert.equal(outing.challengeStep(),null);
  assert(outing.trackDelivery());
});

test('ordinary cart rental preserves the hunt and cancellation frees the quest slot', () => {
  const {actor,outing,state} = setup();
  Object.assign(actor,Challenges.basket);
  outing.act();
  Object.assign(actor,Challenges.mushrooms[0]);
  outing.act();
  Object.assign(actor,{x:state.cart.x-1.45,z:state.cart.z});
  assert.equal(outing.prompt().id,'drive');
  outing.act();
  assert.equal(state.mode,'drive');
  outing.act();
  assert.equal(state.mode,'walk');
  assert.deepEqual(state.hunt.picked,[0]);
  Object.assign(actor,Challenges.raceSign);
  assert.notEqual(outing.prompt()?.id,'race-start');
  outing.challengeAction();
  assert.deepEqual(state.hunt.picked,[]);
  assert.equal(outing.prompt().id,'race-start');
});

function driveAcross(outing,actor,gate,{reverse = false, side = 0} = {}) {
  const facing = reverse ? -1 : 1;
  Object.assign(actor,{
    x:gate.x - facing*.10*gate.forwardX - side*gate.forwardZ,
    z:gate.z - facing*.10*gate.forwardZ + side*gate.forwardX,
    heading:gate.heading + (reverse ? Math.PI : 0), v:4, steer:0
  });
  outing.motion(.04,{up:true},0,16,4);
}

test('the race starts on a clear grid, uses fixed-step time, and counts ordered forward crossings', () => {
  let blocked = true;
  const {actor,outing,state} = setup({blocked:() => blocked});
  const fleet = state.carts.map(cart => ({...cart}));
  Object.assign(actor,Challenges.raceSign);
  assert.equal(outing.prompt().id,'race-start');
  outing.act();
  assert.equal(state.mode,'walk');
  assert.equal(state.race.phase,'idle');
  blocked = false;
  outing.act();
  assert.equal(state.vehicle,state.raceCart);
  outing.motion(2.4,{up:true},0,4,4);
  assert.equal(actor.v,0);
  outing.tick(30,4);
  assert.equal(state.race.phase,'countdown');
  outing.motion(.6,{},0,4,4);
  assert.equal(state.race.phase,'running');
  assert.equal(state.race.elapsed,0);
  for (let i=0; i<120; i++) outing.motion(1/60,{up:true},0,4,4);
  assert(Math.abs(actor.v-7.4) < 1e-9);
  assert(Math.abs(state.race.elapsed-2) < 1e-9);

  const gates = Challenges.gates;
  driveAcross(outing,actor,gates[1]);
  driveAcross(outing,actor,gates[0],{reverse:true});
  driveAcross(outing,actor,gates[0],{side:Challenges.gateHalfWidth+.1});
  assert.equal(state.race.passed,0);
  driveAcross(outing,actor,gates[0]);
  assert.equal(state.race.passed,1);
  assert.deepEqual(state.carts,fleet);
  assert.equal(state.money,600);
});

test('race retry and reset preserve the best, and dismount only cancels the active attempt', () => {
  const records = [];
  const {actor,outing,state} = setup({raceBest:36,saveRaceBest:time => records.push(time)});
  Object.assign(actor,Challenges.raceSign);
  outing.act();
  outing.act();
  assert.equal(state.mode,'walk');
  assert.equal(state.race.phase,'cancelled');
  assert.equal(state.race.best,36);

  Object.assign(actor,Challenges.raceSign);
  outing.act();
  outing.motion(3,{},0,1,4);
  for (const gate of Challenges.gates) driveAcross(outing,actor,gate);
  assert.equal(state.race.phase,'finished');
  assert.equal(state.money,740);
  assert.deepEqual(records,[state.race.best]);
  assert(outing.challengeControl().disabled);
  outing.motion(1.2,{},0,1,4);
  outing.challengeAction();
  assert.equal(state.race.phase,'countdown');
  assert.equal(state.race.passed,0);
  outing.motion(3,{},0,1,4);
  for (const gate of Challenges.gates) driveAcross(outing,actor,gate);
  assert.equal(state.money,740);
  assert.equal(records.length,1);
  assert.equal(state.race.record,false);
  outing.begin();
  assert.equal(state.race.best,records[0]);
  assert.equal(state.race.paid,false);
  assert.equal(state.money,600);
});
