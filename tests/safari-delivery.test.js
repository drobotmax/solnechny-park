const { test } = require('node:test');
const assert = require('node:assert/strict');
const Outing = require('../park-outing.js');
const Train = require('../park-avenue-train.js');

function makeWalk() {
  const actor = {};
  const walk = Outing.create(actor, Train.make(), { cx:36, cz:-375 }, {
    blocked: () => false, height: () => 0, surface: () => 2, changed: () => {},
    fountain: [-27.997, -315.54]
  });
  walk.begin();
  return { walk, move: point => Object.assign(actor, point) };
}

test('Safari delivery times the trip, allows retry and pays once per order', () => {
  const { walk, move } = makeWalk();
  const food = walk.destinations().find(place => place.id === 'food');
  assert(walk.trackDelivery());
  const pickup = walk.deliveryStep().point;
  walk.tick(50,4);
  assert.equal(walk.state.delivery.remaining,0);
  move(food);
  assert.equal(walk.prompt().id,'food');
  walk.act();
  assert.equal(walk.state.hotDogs,1);
  assert.equal(walk.state.money,480);
  move(pickup);
  assert.equal(walk.prompt().id,'order-pickup');
  walk.act();
  assert.equal(walk.state.delivery.remaining,30);
  const dropoff = walk.deliveryStep().point;
  assert(!walk.startRoute());

  move(dropoff);
  walk.tick(30,4);
  assert.equal(walk.state.delivery.remaining,0);
  assert.notEqual(walk.prompt()?.id,'order-dropoff');
  walk.act();
  assert.equal(walk.state.money,480);
  assert.equal(walk.deliveryStep().point,pickup);
  move(pickup);
  walk.act();
  assert.equal(walk.state.delivery.remaining,30);
  move(dropoff);
  assert.equal(walk.prompt().id,'order-dropoff');
  walk.act();
  walk.act();
  assert.equal(walk.state.money,580);
  assert.equal(walk.deliveryStep(),null);
});

test('the Safari order can be dismissed and leaves the four-stop route in control', () => {
  const { walk, move } = makeWalk();
  assert(walk.trackDelivery());
  move(walk.deliveryStep().point);
  walk.act();
  assert.equal(walk.state.delivery.phase,'carrying');
  walk.cancelDelivery();
  assert.equal(walk.deliveryStep(),null);
  assert(walk.startRoute());
  assert(!walk.trackDelivery());
  assert.notEqual(walk.prompt()?.id,'order-pickup');
  assert.equal(walk.routeStep().id,'fountain');
});
