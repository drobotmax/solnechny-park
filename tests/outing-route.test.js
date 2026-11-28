const { test } = require('node:test');
const assert = require('node:assert/strict');
const Outing = require('../park-outing.js');
const Train = require('../park-avenue-train.js');

test('the outing guide credits in-order, completed activities and pays its reward once', () => {
  const actor = {};
  let blocked = false;
  const walk = Outing.create(actor, Train.make(), {cx:36,cz:-375}, {
    blocked: () => blocked, height: () => 0, surface: () => 2, changed: () => {}, fountain: [-27.997,-315.54]
  });
  walk.begin();
  const food = walk.destinations().find(d => d.id === 'food-avenue');
  function move(point) { Object.assign(actor, point); }
  assert.equal(walk.routeStep(),null);
  assert(walk.startRoute());

  // Buying a snack before reaching the first checkpoint does not advance the route.
  move(food);
  walk.act();
  assert.equal(walk.state.hotDogs,1);
  assert.equal(walk.routeStep().id,'fountain');
  move({x:-20,z:-315.54});
  walk.tick(.02,4);
  assert.equal(walk.routeStep().id,'food');
  walk.tick(3.6,4);
  move(food);
  walk.act();
  assert.equal(walk.state.hotDogs,2);
  assert.equal(walk.routeStep().id,'carousel');

  move(walk.rideGate);
  walk.act();
  walk.act();
  assert.equal(walk.state.mode,'carousel');
  assert.equal(walk.route.completed,2);
  walk.tick(17.2,4);
  blocked=true;
  walk.act();
  assert.equal(walk.route.completed,2);
  blocked=false;
  walk.act();
  assert.equal(walk.state.mode,'walk');
  assert.equal(walk.routeStep().id,'fish');

  move(walk.cast);
  walk.act();
  walk.act();
  assert.equal(walk.route.completed,3);
  assert.equal(walk.state.caught,0);
  walk.act();
  walk.tick(walk.state.biteAt+.02,4);
  walk.act();
  assert.equal(walk.route.completed,walk.routeLength);
  assert.equal(walk.state.money,585);
  assert(!walk.startRoute());

  walk.act();
  walk.tick(walk.state.biteAt+.02,4);
  walk.act();
  assert.equal(walk.state.money,640);
  walk.begin();
  assert.equal(walk.state.money,600);
  assert.equal(walk.route.completed,0);
  assert.equal(walk.route.started,false);
});
