const {test} = require('node:test');
const assert = require('node:assert/strict');
const Gamepad = require('../park-gamepad.js');

function controller(index = 1) {
  return {id:'test pad', index, connected:true, mapping:'standard', axes:[0, 0, 0, 0],
    buttons:Array.from({length:17}, () => ({pressed:false, value:0}))};
}

test('a stick has a radial dead zone and scales partial and diagonal movement', () => {
  const pad = controller(), input = Gamepad.create({getGamepads:() => [null, pad]});
  input.poll(0);
  pad.axes = [.10, .10, .07, -.04];
  let sample = input.poll(16);
  assert.deepEqual([sample.x, sample.y, sample.look.x, sample.look.y], [0, 0, 0, 0]);
  pad.axes = [0, -.59, 1, 1];
  sample = input.poll(32);
  assert.ok(Math.abs(sample.y + .5) < 1e-9);
  assert.ok(Math.abs(Math.hypot(sample.look.x, sample.look.y) - 1) < 1e-9);
  const keyboard = {left:true, moveSprint:true};
  const mixed = Gamepad.movement(keyboard, sample, true);
  assert.equal(mixed.left, 1);
  assert.ok(Math.abs(mixed.up - .5) < 1e-9);
  assert.ok(mixed.turbo && mixed.moveSprint);
  assert.deepEqual(keyboard, {left:true, moveSprint:true});
});

test('held inputs cannot start a second action on connect, reset or replacement', () => {
  const pad = controller(), spare = controller(2), pads = [null, pad, spare];
  const input = Gamepad.create({getGamepads:() => pads});
  pad.buttons[0].pressed = true;
  assert.equal(input.poll(0), null);
  assert.ok(input.connected);
  pad.buttons[0].pressed = false;
  assert.equal(input.poll(1).pressed('confirm'), false);
  pad.buttons[0].pressed = true;
  assert.ok(input.poll(2).pressed('confirm'));
  assert.equal(input.poll(3).pressed('confirm'), false);
  input.reset();
  assert.equal(input.poll(4), null);
  pads[1] = null;
  spare.axes[1] = -1;
  assert.equal(input.poll(5), null);
  spare.axes[1] = 0;
  input.poll(6);
  spare.buttons[7].value = .85;
  assert.ok(input.poll(7).pressed('rt'));
  input.disconnect(2);
  assert.equal(input.poll(8), null);
  pads[2] = null;
  assert.equal(input.poll(9), null);
  assert.equal(input.connected, false);
});

test('the D-pad repeats menu navigation but confirmation is edge-triggered', () => {
  const pad = controller(0), input = Gamepad.create({getGamepads:() => [pad]});
  input.poll(0);
  pad.buttons[13].pressed = true;
  pad.buttons[0].pressed = true;
  assert.equal(input.poll(10).direction, 'down');
  assert.equal(input.poll(240).direction, '');
  const repeated = input.poll(401);
  assert.equal(repeated.direction, 'down');
  assert.ok(repeated.held('confirm') && !repeated.pressed('confirm'));
  pad.buttons[13].pressed = false;
  pad.axes[0] = 1;
  assert.equal(input.poll(410).direction, 'right');
});

test('absent or denied APIs and nonstandard devices leave other inputs available', () => {
  let calls = 0;
  const denied = Gamepad.create({getGamepads() { calls++; throw new DOMException('Blocked', 'SecurityError'); }});
  assert.equal(denied.poll(0), null);
  assert.equal(denied.poll(100), null);
  assert.equal(calls, 1);
  assert.equal(Gamepad.create({}).poll(0), null);
  const pad = {...controller(0), mapping:''};
  assert.equal(Gamepad.create({getGamepads:() => [pad, null]}).poll(0), null);
});
