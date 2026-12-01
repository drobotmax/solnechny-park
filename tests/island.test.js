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
  const {pixels:image} = Island.pavementMap(cat,park);
  assert.deepEqual(cat,before);
  for (const [x,z,value,style] of cases) {
    const index = indexAt(x,z);
    assert.equal(cat[index],value);
    assert.equal(image[index] & 31,value & 31);
    assert.equal(image[index] >> 5,style);
  }
});

function sampleDistance(field, mpp, px, pz) {
  const u = (px-field.x0)/mpp-.5, v = (pz-field.z0)/mpp-.5;
  const col=Math.floor(u), row=Math.floor(v), fx=u-col, fz=v-row;
  const i=row*field.w+col, data=field.data;
  const top=data[i]*(1-fx)+data[i+1]*fx;
  const bottom=data[i+field.w]*(1-fx)+data[i+field.w+1]*fx;
  return 2*(top*(1-fz)+bottom*fz)/255-1;
}

test('each calibrated trail uses its continuous width through the terrain grid', () => {
  for (const route of Island.routes) {
    const [a,b]=route.points;
    const x=(a[0]+b[0])/2, z=(a[1]+b[1])/2;
    const length=Math.hypot(b[0]-a[0],b[1]-a[1]), nx=(b[1]-a[1])/length, nz=(a[0]-b[0])/length;
    const grid={x0:x-7.13,z0:z-6.24,mpp:.4,w:36,h:31};
    const field=Island.pavementMap(new Uint8Array(grid.w*grid.h).fill(72),grid);
    for(const side of [-1,1])for(const offset of [-.25,0,.25]){
      const d=side*(route.width/2+offset);
      assert(Math.abs(sampleDistance(field,grid.mpp,x+nx*d,z+nz*d)+offset)<.035,route.material);
    }
  }
});

test('the distance field respects water and ground outside the park', () => {
  const route=Island.routes.find(({material}) => material === 2);
  const [a,b] = route.points.slice(2,4);
  const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2;
  const grid = {x0:x - 6.15,z0:z - 4.08,mpp:.4,w:32,h:24};
  const cats = new Uint8Array(grid.w * grid.h).fill(72);
  const water = [12,10], outsidePark = [16,11];
  cats[water[1] * grid.w + water[0]] = 68;
  cats[outsidePark[1] * grid.w + outsidePark[0]] = 8;
  const original = cats.slice();
  const field = Island.pavementMap(cats,grid);
  assert.deepEqual(cats,original);
  for (const [col,row] of [water,outsidePark]) {
    const distance = sampleDistance(field,grid.mpp,grid.x0+(col+.5)*grid.mpp,grid.z0+(row+.5)*grid.mpp);
    assert(Math.abs(distance + 1) < 1e-9);
  }
});

test('pedestrians have room to pass on the paved forest trail', () => {
  const [x,z,halfWidth]=Island.forestJunction.frame;
  const [northX,northZ,southX,southZ]=Island.forestJunction.through;
  for (const [px,pz] of Island.forestWalk) {
    const offset=pz<z ? (px-x)*northZ-(pz-z)*northX : (px-x)*southZ-(pz-z)*southX;
    assert(Math.abs(offset)+.82+.28 <= halfWidth,'passing lane and body must fit on the asphalt');
  }
});

test('an asphalt road and a tiled path share a crossing without a verge through the junction', () => {
  const grid={x0:-5,z0:-100,mpp:.4,w:25,h:25};
  const cats=new Uint8Array(grid.w*grid.h).fill(65);
  for(let row=9;row<=15;row++)for(let col=1;col<24;col++)cats[row*grid.w+col]=67;
  for(let row=0;row<12;row++)for(let col=9;col<=15;col++)cats[row*grid.w+col]=66;
  const field=Island.pavementMap(cats,grid);
  assert.equal(field.pixels[10*grid.w+12]>>5,0);
  assert.equal(field.pixels[12*grid.w+12]>>5,0);
  assert.equal(field.data[10*grid.w+12],255);
  assert.equal(field.data[12*grid.w+12],255);
  assert.equal(field.pixels[15*grid.w+8]>>5,6);
  assert.equal(field.pixels[16*grid.w+8]>>5,6);
  assert(field.data[15*grid.w+8]>127 && field.data[16*grid.w+8]<127);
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
