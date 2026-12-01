const {test} = require('node:test');
const assert = require('node:assert/strict');
const {shadowMap, sceneShadeMap, contactMap, foliageMask} = require('../park-atmosphere.js');
const {forestEntries, bridgeEntries, bridgeFrame,bridgeSurface, bridgeSpec, bridgeWalkRise, applyBridgeGround, build, terrainHeight, entries, shadowCasters} = require('../park-meshes.js');
const park = require('../park/park.json');

test('contact shadows follow rotated footprints and take the strongest overlap', () => {
  const footprint = [5,10,1,.28,Math.PI / 2,.32];
  const single = contactMap([footprint]);
  const overlap = contactMap([footprint,[...footprint.slice(0,5),.20]]);
  assert.deepEqual(overlap,single);
  const {data,width,height,x0,z0,mpp} = single;
  const at = (x,z) => data[Math.floor((z - z0) / mpp) * width + Math.floor((x - x0) / mpp)];
  assert.equal(at(5,10),Math.round(.32 * 255));
  assert(at(5,10.70) > 0);
  assert(at(5,10.70) < at(5,10));
  assert.equal(at(5.70,10),0);
  for (let x = 0; x < width; x++) {
    assert.equal(data[x],0);
    assert.equal(data[(height - 1) * width + x],0);
  }
  for (let z = 0; z < height; z++) {
    assert.equal(data[z * width],0);
    assert.equal(data[z * width + width - 1],0);
  }
});

test('canopy shade projects away from the sun, has soft edges and capped overlap', () => {
  const frame = {x0: -50, z0: -50, w: 100, h: 100, mpp: 1};
  const tree = [0, 0, 20, 5];
  const one = shadowMap(frame, [tree], 200);
  const two = shadowMap(frame, [tree, tree], 200);
  assert.deepEqual(one.data, two.data, 'overlapping crowns must not make black ground');
  const sample = (x, z) => one.data[Math.floor((z + 50) * 2) * 200 + Math.floor((x + 50) * 2)];
  const x = .45 / .82 * 20 * .65, z = .32 / .82 * 20 * .65;
  assert(sample(x, z) > 180);
  assert.equal(sample(-12, -12), 0, 'shade cannot fall toward the sun');
  assert(sample(x + 4.5, z) > 0 && sample(x + 4.5, z) < sample(x, z));
  assert.equal(sample(x + 9, z), 0);
  assert(one.data.every(v => v <= 190));
  assert(shadowMap(frame, [], 32).data.every(v => v === 0));
});

test('building shadows follow their height and keep canopy and contact shade independent', () => {
  const frame={x0:-10,z0:-10,w:20,h:20,mpp:1};
  const trees=[[3,-3,4,1.5]];
  const outer={pts:[[-1,-1],[1,-1],[1,1],[-1,1]],h:4};
  const beyondTexture={pts:[[-11,4],[-10.2,4],[-10.2,4.9],[-11,4.9]],h:3};
  const contacts=[[0,0,1.1,1.1]];
  const map=sceneShadeMap(frame,trees,[outer,beyondTexture],contacts,120);
  const {data,width}=map;
  const at=(x,z,channel)=>(Math.floor((z+10)*6)*width+Math.floor((x+10)*6))*3+channel;
  assert.deepEqual(data.filter((_,i)=>i%3===0),shadowMap(frame,trees,120).data);
  assert.equal(data[at(2.25,1.5,1)],160);
  assert.equal(data[at(-1.7,-1.7,1)],0);
  assert.equal(data[at(3.5,2,1)],0);
  assert(data[at(-9.4,5.1,1)]>0,'a caster whose base is outside the texture can shade inside');
  assert.equal(data[at(0,0,2)],51);
  assert(data[at(3,-3,2)]>65,'contact stays directly under the mapped trunk');
  assert(data[at(3.7,-2.5,1)]>40,'the narrower trunk cast joins the base to the canopy shade');
  assert.equal(data[at(2.25,1.5,2)],0,'static contacts cannot extend along the sun projection');
  assert(data.some((value,index)=>index%3===1&&value>0&&value<160),'the edges retain partial coverage');
});

test('solid shade uses the relocated facade footprints and clears the former rink', () => {
  const models=entries(park), casts=shadowCasters(park,models);
  const house=models.find(e=>e.kind==='upsideDownHouse');
  assert.deepEqual(casts.find(e=>e.id===house.id).pts,require('../park-upside-down-house').footprint(house));
  assert.deepEqual(casts.find(e=>e.id==='b68').pts,models.find(e=>e.id==='b68').pts);
  assert(!casts.some(e=>e.id==='b2'));
  assert(casts.some(e=>e.id==='planetarium-entry'&&e.h>2));
});

test('the park-facing coast keeps a low silhouette within the distant geometry budget', () => {
  const bank=require('../park-opposite-bank.js');
  const {data,n}=build({kind:'outingHorizon',cx:624,cz:-126});
  const ids=bank.buildings.map(([id])=>id);
  assert.equal(new Set(ids).size,ids.length);
  assert(bank.buildings.some(([id,,,shelter])=>id===1003883213&&shelter===1));
  assert(bank.paths.some(path=>path.length>=19));
  assert(n/3<5200);
  assert(data.every(Number.isFinite));
  for(let i=1;i<data.length;i+=10)assert(data[i]<12,'this part of the shore is low-rise');
});

test('foliage texture contains separate leaves, soft coverage and stable lighting', () => {
  const mask = foliageMask();
  assert.deepEqual(mask, foliageMask());
  const alpha = mask.data.filter((v, i) => i % 2 === 0);
  const covered = alpha.filter(v => v > 128).length / alpha.length;
  assert(covered > .2 && covered < .7, 'leaves need both substance and visible gaps');
  assert(alpha.some(v => v > 0 && v < 255), 'edges need partial coverage');
  assert(alpha.slice(0, mask.width).every(v => v === 0));
  assert(mask.data.some((v, i) => i % 2 === 1 && v > 180));
});

test('streamed forest meshes retain every mapped trunk and have bounded finite geometry', () => {
  const entries = forestEntries(park.trees);
  assert.equal(entries.reduce((n, e) => n + e.trees.length, 0), park.trees.length);
  assert.equal(new Set(entries.map(e => e.id)).size, entries.length);
  const single = [8, -448, 18, 4];
  for (const e of [forestEntries([single])[0], ...entries.filter((_, i) => i % 40 === 0)]) {
    const g = build(e);
    assert(g.n > 0 && g.n % 3 === 0);
    for (let i = 0; i < g.data.length; i += 10) {
      const v = Array.from(g.data.subarray(i, i + 10));
      assert(v.every(Number.isFinite), e.id);
      assert(Math.abs(Math.hypot(...v.slice(3, 6)) - 1) < 1e-5);
      assert(Math.hypot(v[0] - e.cx, v[1] - 5, v[2] - e.cz) <= g.radius + .001);
    }
  }
  const trunk = build(forestEntries([single])[0]);
  const heights = Array.from(trunk.data).filter((_, i) => i % 10 === 1);
  assert(Math.abs(Math.min(...heights) - terrainHeight(single[0], single[1])) < .02);
  assert.deepEqual(build(entries[0]).data, build(entries[0]).data);
});

test('solid entrance rails flank the road and follow sloped terrain', () => {
  const entries = bridgeEntries(park);
  assert.equal(entries.length, 2);
  let total = 0;
  for (const e of entries) {
    const source = park.bridges.find(b => 'bridge:' + b.osm_id === e.id);
    assert.deepEqual(e.pts, source.pts);
    const mesh = build(e);
    const frame = bridgeFrame();
    const hoops = { inner: 0, outer: 0 };
    total += mesh.data.byteLength;
    assert(mesh.n > 1000);
    for (let i = 0; i < mesh.data.length; i += 10) {
      const [x, y, z] = mesh.data.subarray(i, i + 3);
      assert(Number.isFinite(x + y + z));
      const height = y - terrainHeight(x, z) + bridgeWalkRise(x,z);
      assert(height >= -.02 && height < 1.3, 'rails must follow the bridge rather than float');
      const across = Math.abs(frame.local(x, z).l);
      if (height > .69 && height < .87 && mesh.data[i+9] === 2) {
        if (Math.abs(across - 3.1) < .001) hoops.inner++;
        if (Math.abs(across - 4.6) < .001) hoops.outer++;
      }
    }
    assert(hoops.inner > 500 && hoops.outer > 500, 'both railings have a run of painted hoops');
  }
  assert(total < 4 * 1024 * 1024);
});

test('the full entrance bridge has a continuous six-metre road without a median or converging curbs',()=>{
 const f=bridgeFrame();
 for(const e of bridgeEntries(park)){
  const mesh=build(e);
  for(let i=0;i<mesh.data.length;i+=10){
   const {s,l}=f.local(mesh.data[i],mesh.data[i+2]);
   assert(Math.abs(l)>=3-1e-4,`bridge furniture intrudes into the carriageway at ${s}, ${l}`);
  }
 }
 const cats=new Uint8Array(park.w*park.h).fill(68),index=(p)=>Math.floor((p[2]-park.z0)/park.mpp)*park.w+Math.floor((p[0]-park.x0)/park.mpp);
 applyBridgeGround(cats,park);
 const surface=(s,l)=>{const [x,,z]=f.at(s,l);return bridgeSurface(x,z);};
 for(let s=.5;s<f.length;s+=.5)for(let l=-2.5;l<=2.5;l+=.5)assert.equal(surface(s,l),3,`road must be continuous at ${s}, ${l}`);
 for(const side of [-1,1]){
  for(const s of [8,f.length/2,f.length-8]){
   assert.equal(surface(s,side*3.85),2,'sidewalk is passable');
   assert.equal(surface(s,side*3.1),13,'pedestrian guard belongs at the road edge');
   assert.equal(surface(s,side*4.6),13,'outer parapet blocks the water edge');
  }
  const ramp=f.at(1,side*3.85);
  assert(bridgeWalkRise(ramp[0],ramp[2])<.12,'walk has a low access ramp');
 }
 for(let l=-9;l<=9;l+=.25)assert.equal(cats[index(f.at(f.length/2,l))]&31,4,'the lake stays connected below the deck');
 assert.equal(cats[index(f.at(3,0))]&31,3,'the city approach remains on land');
 assert.equal(cats[index(f.at(f.length-3,0))]&31,3,'the park approach remains on land');
 const middle=f.at(20,0);
 assert.equal(bridgeSpec.roadWidth,6);assert.equal(bridgeWalkRise(middle[0],middle[2]),0);
});
