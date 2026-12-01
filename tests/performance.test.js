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

test('automatic resolution responds to stable 30 fps but not to a CPU-bound frame',()=>{
 const quality=P.adaptiveResolution(60);
 for(let i=0;i<45;i++)quality.sample(1000/30);
 assert.equal(quality.scale(),.72);
 const cpuBound=P.adaptiveResolution(60);
 for(let i=0;i<90;i++)cpuBound.sample(1000/30,5);
 assert.equal(cpuBound.scale(),1);
});

test('GPU timer does not block and discards disjoint measurements',()=>{
 let next=0,available=false,disjoint=false;
 const gl={
  getExtension:()=>({TIME_ELAPSED_EXT:1,GPU_DISJOINT_EXT:2}),
  createQuery:()=>++next,deleteQuery:()=>{},beginQuery:()=>{},endQuery:()=>{},
  getQueryParameter:(query,kind)=>kind===gl.QUERY_RESULT_AVAILABLE?available:4200000,
  getParameter:()=>disjoint,QUERY_RESULT_AVAILABLE:3,QUERY_RESULT:4
 };
 const timer=P.gpuTimer(gl);
 assert.equal(timer.supported,true);
 timer.begin();timer.end();assert.equal(timer.poll(),null);
 available=true;assert.equal(timer.poll(),4.2);
 timer.begin();timer.end();disjoint=true;assert.equal(timer.poll(),null);
});

test('trunk cells preserve strict collision radii and work across negative boundaries',()=>{
 const trees=[[-16.1,-8.2],[-8,-8],[0,0],[7.99,.2],[8.02,-7.9],[16.1,16.1],[31,0]];
 const near=P.trunkIndex(trees);
 assert(!near(3,4,5));
 assert(near(3,4,5.00001));
 assert(!near(0,0,0));
 assert(!near(0,0,-1));
 assert(near(5,0,27));
 for(let x=-24.3;x<35;x+=.57)for(let z=-23.1;z<29;z+=.79){
  for(const radius of [.25,.55,.87,1.2,8]){
   assert.equal(near(x,z,radius),trees.some(([px,pz])=>Math.hypot(px-x,pz-z)<radius));
  }
 }
});
