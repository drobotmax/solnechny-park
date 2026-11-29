const { test } = require('node:test');
const assert = require('node:assert/strict');
const park = require('../park/park.json');
const Meshes = require('../park-meshes.js');
const Planetarium = require('../park-planetarium.js');

test('the metal dome and painted north entrance use the mapped planetarium, with a separate bust', () => {
  const entries = Meshes.entries(park);
  const building = entries.find(entry => entry.id === 'b16');
  const statue = entries.find(entry => entry.id === 'gagarin-bust');
  assert.equal(building.kind, 'planetarium');
  assert.deepEqual(building.pts, park.buildings[16].pts);
  const landmark = park.landmarks.find(Planetarium.isBust);
  assert.deepEqual([statue.cx, statue.cz], landmark.at);
  assert(Math.hypot(statue.cx - building.cx, statue.cz - building.cz) > 10);
  for (const entry of [building, statue]) {
    const { data, n } = Meshes.build(entry);
    assert(data.every(Number.isFinite));
    assert(data.some((value, index) => index % 10 === 9 && value === 19));
    assert(n / 3 < 4000);
  }
});

test('the mapped apron and corners remain open while the vestibule and bust occupy their visible footprints', () => {
  const grid = { x0:230, z0:-107, mpp:.4, w:100, h:120 };
  const cats = new Uint8Array(grid.w * grid.h).fill(65);
  const category = (x,z) => cats[Math.floor((z-grid.z0)/grid.mpp)*grid.w+Math.floor((x-grid.x0)/grid.mpp)];
  Planetarium.applyGround(cats,grid,park.buildings[16]);
  const { dome, porch, bust, tour } = Planetarium;
  const at = (u,v) => [dome.x + Math.cos(dome.heading)*u - Math.sin(dome.heading)*v,
    dome.z + Math.sin(dome.heading)*u + Math.cos(dome.heading)*v];
  assert.equal(category(...tour),64|3);
  assert.equal(category(dome.x,dome.z),64|5);
  assert.equal(category(...at(0,porch.front + .6)),64|5);
  assert.notEqual(category(...at(5.1,porch.front + .3)) & 31,5);
  assert.equal(category(bust.x,bust.z),64|5);
  assert(Planetarium.clearsTree(...tour));
});
