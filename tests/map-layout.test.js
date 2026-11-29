const { test } = require('node:test');
const assert = require('node:assert/strict');
const park = require('../park/park.json');
const Meshes = require('../park-meshes.js');
const Administration = require('../park-administration.js');
const Rink = require('../park-rink-site.js');
const ShoreRoof = require('../park-shore-roof.js');
const Ferris = require('../park-ferris.js');
const EastCourts = require('../park-east-courts.js');

function raster(x0,z0,w,h,category) {
  const grid = {x0,z0,w,h,mpp:.4};
  const cells = new Uint8Array(w*h).fill(64|category);
  const index = (x,z) => Math.floor((z-z0)/grid.mpp)*w + Math.floor((x-x0)/grid.mpp);
  return {grid,cells,get:(x,z)=>cells[index(x,z)],set:(x,z,value)=>{cells[index(x,z)]=value;}};
}

function model(id) {
  const entry = Meshes.entries(park).find(candidate=>candidate.id===id);
  const {data} = Meshes.build(entry);
  const vertices = [];
  for (let i=0; i<data.length; i+=10) vertices.push(data.subarray(i,i+10));
  assert(data.length && data.every(Number.isFinite));
  return {entry,vertices};
}

test('the administration keeps its mapped lot, with windows opening south onto a narrow landscaped approach', () => {
  const {entry,vertices} = model('b26');
  assert.deepEqual(entry.pts,park.buildings[26].pts);
  assert.equal(entry.kind,'administration');
  assert(vertices.some(point=>point[1]>6.25));
  const {x,z,heading} = Administration.entrance;
  const south = (u,v) => -Math.sin(heading)*(u-x)+Math.cos(heading)*(v-z);
  const glazing = vertices.filter(point=>point[9]===3);
  assert(glazing.length >= 18);
  assert(glazing.every(([x0,y,z0])=>south(x0,z0)>.1 && y<2.4));
  const ground = raster(-78,-240,55,50,11);
  ground.set(-67.95,-234.75,64|5);
  Administration.applyGround(ground.cells,ground.grid);
  assert.equal(ground.get(...Administration.tour),64|11);
  assert.equal(ground.get(-72,-231),64|1);
  assert.equal(ground.get(-67.95,-234.75),64|5);
});

test('the former rink opens its old building polygon without clearing nearby structures or paths', () => {
  const {entry,vertices} = model('b2');
  assert.deepEqual(entry.pts,park.buildings[2].pts);
  assert.equal(entry.kind,'rinkSite');
  assert(vertices.every(point=>point[1]>=0 && point[1]<.55));
  const ground = raster(-306,-272,235,155,5);
  ground.set(-266,-218.5,64|2);
  Rink.applyGround(ground.cells,ground.grid,entry.pts);
  assert.equal(ground.get(-245,-245),64|3);
  assert.equal(ground.get(-286.35,-257.85),64|13);
  assert.equal(ground.get(-215.2,-242),64|5);
  assert.equal(ground.get(-266,-218.5),64|2);
});

test('the east-bank roof follows the mapped eaves while the forecourt preserves water and walls', () => {
  const {entry,vertices} = model('shore-roof');
  assert.deepEqual(entry.pts,park.buildings[10].pts);
  assert(vertices.some(point=>point[1]>entry.h+1.9));
  assert(vertices.every(point=>point[1]>entry.h-.2));
  const ground = raster(202,-248,55,48,1);
  ground.set(211,-239,64|4);
  ground.set(213,-239,64|5);
  ShoreRoof.applyGround(ground.cells,ground.grid);
  assert.equal(ground.get(214,-238),64|3);
  assert.equal(ground.get(211,-239),64|4);
  assert.equal(ground.get(213,-239),64|5);
  assert.equal(ground.get(220,-244),64|1);
});

test('the Ferris wheel reuses four open gondolas at evenly spaced points on the turning rim', () => {
  const parts = Ferris.build(Meshes.Geometry,16);
  assert.equal(parts.cabins.length,4);
  assert.equal(Ferris.cabinCount,20);
  assert.equal(parts.hub,18);
  for (const cabin of parts.cabins) {
    assert.equal(cabin.n%3,0);
    const corners=Array.from({length:cabin.n},(_,i)=>cabin.data.slice(i*10,i*10+3));
    assert(corners.some(([x,y,z])=>Math.hypot(x,z)<.4 && y>.40));
    assert(corners.some(([x,y,z])=>Math.hypot(x,z)<.4 && y<-1.60));
    assert(corners.every(([x,y,z])=>[x,y,z].every(Number.isFinite) && !(y>-.85 && y<.12 && Math.hypot(x,z)<.65)));
  }
  const offsets = Array.from({length:Ferris.cabinCount},(_,i)=>Ferris.cabinOffset(parts.radius,1.2,i));
  const gap = 2*parts.radius*Math.sin(Math.PI/Ferris.cabinCount);
  offsets.forEach(([x,y],i)=>{
    const [nextX,nextY]=offsets[(i+1)%offsets.length];
    assert(Math.abs(Math.hypot(x,y)-parts.radius)<1e-8);
    assert(Math.abs(Math.hypot(x-nextX,y-nextY)-gap)<1e-8);
  });
});

test('the east-bank basketball court faces the walkway with a single solid western goalpost', () => {
  const {entry,vertices} = model('east-courts');
  assert.deepEqual(entry.pts,EastCourts.outline);
  const glazing = vertices.filter(point=>point[9]===3);
  assert.equal(glazing.length,6);
  assert(glazing.every(point=>point[0]<233 && point[1]>2.8));
  assert(vertices.some(point=>point[1]>.035 && point[1]<.052 && point[9]===1));
  const ground = raster(218,-190,95,110,7);
  ground.set(237,-161,64|2);
  EastCourts.applyGround(ground.cells,ground.grid);
  assert.equal(ground.get(...EastCourts.hoop),64|13);
  assert.equal(ground.get(235,-162),64|7);
  assert.equal(ground.get(237,-161),64|2);
});
