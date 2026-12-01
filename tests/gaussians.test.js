const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { gunzipSync } = require('node:zlib');
const {createSorter,unpackRotation,floatToHalf}=require('../park-gaussians.js');

test('SPZ v3 preserves recorded opacity, rotation, scales and view-dependent colour', () => {
  const context = { window: {} };
  vm.runInNewContext(fs.readFileSync(require.resolve('../spz.js'), 'utf8'), context);
  const scan = gunzipSync(fs.readFileSync(require.resolve('../captures/2026-10-19/fountain-a-crop.spz')));
  const parse = context.window.SPZ.parse;
  const legacy = parse(scan);
  const detailed = parse(scan, true);
  const { n, splats } = detailed;
  assert.equal(splats.coefficientCount, 15);
  assert.equal(splats.bands.length, n * 45);
  assert.equal(splats.colour.length, n * 3);
  assert.equal(splats.scale.length, n * 3);
  assert.equal(splats.rotation.byteLength, n * 4);
  assert.equal(splats.antialias, true);
  assert.equal(legacy.splats, undefined);
  assert.deepEqual(detailed.col, legacy.col);
  assert.equal(detailed.col[3], scan[16 + n * 9]);
  assert.notEqual(detailed.col[3], 255);
  assert.equal(parse(scan.subarray(0, 16 + n * 16), true).splats, undefined);
});

test('SPZ v3 rotations decode the signed components and reconstruct the largest component', () => {
  const rotation = new Float32Array(4);
  unpackRotation(3 << 30, rotation);
  assert.deepEqual([...rotation], [0, 0, 0, 1]);

  unpackRotation((1 << 30) | (256 << 20) | ((512 | 128) << 10) | 64, rotation);
  assert(Math.abs(rotation[0] - 256 / (511 * Math.SQRT2)) < 1e-6);
  assert(Math.abs(rotation[2] + 128 / (511 * Math.SQRT2)) < 1e-6);
  assert(Math.abs(rotation[3] - 64 / (511 * Math.SQRT2)) < 1e-6);
  assert(Math.abs(Math.hypot(...rotation) - 1) < 1e-6);
});

test('splat order is stable at equal depth and reverses when the camera turns around', () => {
  const sorter = createSorter(Float32Array.of(0, 0, 2, 0, 0, -5, 1, 0, 2, 0, 0, -1));
  assert.deepEqual([...sorter.sort(0, 0, 1)], [1, 3, 0, 2]);
  assert.equal(sorter.sort(0, 0, 1), null);
  assert.deepEqual([...sorter.sort(0, 0, -1)], [0, 2, 3, 1]);
  assert.equal(sorter.revisions(), 2);
});

test('half-float splat attributes preserve signs, local positions and colour precision',()=>{
 assert.equal(floatToHalf(0),0);assert.equal(floatToHalf(-2),0xc000);
 assert.equal(floatToHalf(1),0x3c00);assert.equal(floatToHalf(.5),0x3800);
 const value=new Float32Array(1),bits=new Uint16Array(1);
 bits[0]=floatToHalf(12.345);const exponent=(bits[0]>>10)&31,mantissa=bits[0]&1023;
 value[0]=2**(exponent-15)*(1+mantissa/1024);
 assert(Math.abs(value[0]-12.345)<.01);
});
