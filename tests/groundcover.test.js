const {test} = require('node:test');
const assert = require('node:assert/strict');
const {surfaceSampler, createField, templates} = require('../park-groundcover.js');

function instances(field) {
  const result = new Map();
  field.groups.forEach((g, k) => {
    for (let i = 0; i < g.count * 8; i += 8) {
      const data = Array.from(g.data.subarray(i, i + 8));
      const key = data[0] + ',' + data[2];
      assert(!result.has(key));
      result.set(key, [k, ...data]);
    }
  });
  return result;
}

test('plant footprints avoid obstacles, painted pavement, water and the park boundary', () => {
  const park = {w:12,h:12,x0:-6,z0:-6,mpp:1};
  const cats = new Uint8Array(144).fill(64 | 8);
  const pavement = {x0:-3,z0:-3,w:6,h:6,pixels:new Uint8Array(144),data:new Uint8Array(36)};
  const cell = (x,z) => (z+6)*12+x+6;
  cats[cell(1,1)] = 64 | 1;
  cats[cell(-3,-3)] = 64 | 4;
  cats[cell(-2,-3)] = 8;
  cats[cell(-1,-3)] = 96 | 8;
  cats[cell(0,-3)] = 64 | 13;
  pavement.pixels[cell(1,-1)] = 8 | (2 << 5);
  pavement.data[2*6+4] = 255;
  const sample = surfaceSampler(park,cats,pavement,[{x:4.5,z:4.5}]);
  assert.equal(sample(4.5,4.5),0);
  assert.equal(sample(1.5,1.5),1);
  assert.equal(sample(0.5,-1.5),8);
  assert.equal(sample(0.9,-0.5,.2),0);
  for (const x of [-2.5,-1.5,-.5,.5]) assert.equal(sample(x,-2.5),0);
  assert.equal(sample(-5.8,2,.3),0);
  assert.equal(sample(8,0),0);
});

test('crossing a tile seam, teleporting and returning preserve every overlapping plant', () => {
  const surface = (x,z,r=0) => Math.abs(z) < 1 + r || x + r >= 96 ? 0 : 8;
  const height = (x,z) => x*.03 + z*.008;
  const field = createField(surface,height,false);
  assert(field.update(-.01,0));
  const before = instances(field);
  assert(!field.update(-.9,.5));
  assert(field.update(.01,0));
  const after = instances(field);
  let overlap = 0;
  for (const [key,data] of before) if (after.has(key)) {
    assert.deepEqual(after.get(key),data);
    overlap++;
  }
  assert(overlap>before.size*.7);
  assert(before.size<49*49);
  assert(field.groups.every(g=>g.count>0));
  assert(field.update(160,0));
  assert.equal(instances(field).size,0);
  assert(field.update(-.01,0));
  assert.deepEqual(instances(field),before);
  const phone = createField(surface,height,true);
  phone.update(-.01,0);
  const mobile = instances(phone);
  assert(mobile.size>30 && mobile.size<before.size*.55);
  for(const [key,data] of mobile)assert.deepEqual(before.get(key),data);
});

test('the rotating and swaying silhouettes fit inside their placement footprints', () => {
  const radialBounds = [.39,.59,.68];
  templates().forEach((model, kind) => {
    assert.equal(model.length % 18,0);
    assert(model.every(Number.isFinite));
    for(let i=0;i<model.length;i+=6){
      const [x,y,z] = model.subarray(i,i+3);
      assert(y>=0);
      assert(Math.hypot(x,z)+.05*y*y < radialBounds[kind]+.04/1.43);
    }
  });
});
