const {test}=require('node:test');
const assert=require('node:assert/strict');
const P=require('../park-performance.js');
const view=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
test('frustum culls behind, side and far clouds but keeps intersecting spheres',()=>{
 assert(P.visible(view,0,0,-10,1,Math.PI/2,1,100));
 assert(!P.visible(view,0,0,10,1,Math.PI/2,1,100));
 assert(!P.visible(view,30,0,-10,1,Math.PI/2,1,100));
 assert(P.visible(view,11,0,-10,2,Math.PI/2,1,100));
 assert(P.visible(view,0,0,-101,2,Math.PI/2,1,100));
 assert(!P.visible(view,0,0,-103,2,Math.PI/2,1,100));
});
test('LOD thresholds retain near geometry and use shared-buffer strides',()=>{
 assert.deepEqual([0,65,65.01,120,120.01].map(P.stride),[1,1,2,2,4]);
});

test('automatic resolution drops only for sustained slow frames and recovers gradually', () => {
 const quality = P.adaptiveResolution();
 for (let i = 0; i < 150; i++) quality.sample(i%12 === 0 ? 200 : 16.7);
 assert.equal(quality.scale(),1);
 const changes = [];
 for (let i = 0; i < 140; i++) if (quality.sample(42)) changes.push(quality.scale());
 assert.deepEqual(changes,[.85,.72,.60]);
 assert.equal(quality.sample(300),false);
 for (let i = 0; i < 180; i++) quality.sample(16.7);
 assert.equal(quality.scale(),.60);
 for (let i = 0; i < 150; i++) quality.sample(16.7);
 assert.equal(quality.scale(),.72);
 quality.reset();
 assert.equal(quality.scale(),1);
});

test('distant tree detail is reduced only outside the whole sector and switches back with hysteresis',()=>{
 assert(!P.trunksOnly(65,30,1,false),'near edge should keep full detail');
 assert(P.trunksOnly(85,40,100,false),'small far branches can be omitted');
 assert(!P.trunksOnly(85,40,130,false),'full detail near the hysteresis boundary');
 assert(P.trunksOnly(85,40,130,true),'reduced detail holds near the same boundary');
 assert(!P.trunksOnly(85,40,151,true),'growing branches restore full detail');
});
