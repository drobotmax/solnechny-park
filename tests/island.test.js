const { test } = require('node:test');
const assert = require('node:assert/strict');
const Island = require('../park-island.js');
const Meshes = require('../park-meshes.js');
const park = require('../park/park.json');

function indexAt(x, z) {
  return Math.floor((z - park.z0) / park.mpp)*park.w + Math.floor((x - park.x0) / park.mpp);
}

test('island materials preserve the category and reachability of the original ground', () => {
  const cat = new Uint8Array(park.w*park.h);
  const cases = [
    [285.87,-15.6,66,1], [115.9,187.7,98,2], [-121.35,61.78,67,3],
    [283.15,-15.6,75,4], [12,409.94,66,5], [285.87,-17.6,68,0],
    [285.87,-19.6,77,0], [285.87,-21.6,2,0], [0,0,72,0]
  ];
  for (const [x,z,value] of cases) cat[indexAt(x,z)] = value;
  const before = cat.slice();
  const image = Island.groundImage(cat,park);
  assert.deepEqual(cat,before);
  for (const [x,z,value,style] of cases) {
    const index = indexAt(x,z);
    assert.equal(cat[index],value);
    assert.equal(image[index] & 31,value & 31);
    assert.equal(image[index] >> 5,style);
  }
});

test('authored island obstacles leave the trail, planter gaps and bridge approach open', () => {
  for (const point of [[115.82,185.39],[8.48,404.64],[-119.05,56.67],[164.22,550.68]]) {
    assert(Island.solid(...point,.29));
  }
  for (const point of [[114.83,185.52],[116.81,185.25],[-14.16,432.42], ...Object.values(Island.tours)]) {
    assert(!Island.solid(point[0],point[1],.29));
  }
});

test('the panorama furniture and vegetation build into bounded stream sectors', () => {
  const raster = new Uint8Array(park.w*park.h).fill(72);
  const entries = Island.entries(park,raster);
  assert.equal(new Set(entries.map(entry => entry.id)).size,entries.length);
  const parts = new Set(entries.flatMap(entry => entry.parts.map(([part]) => part)));
  for (const part of ['reeds','planter','gate','speedHump','bracedPole','timberGrid','fencePanel','wire'])
    assert(parts.has(part),part);
  for (const entry of entries) {
    const mesh = Meshes.build(entry);
    assert(mesh.data.every(Number.isFinite));
    assert(mesh.n > 0 && mesh.n < 25000,entry.id);
    assert(mesh.radius < 55,entry.id);
  }
});
