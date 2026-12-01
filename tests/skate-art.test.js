const {test}=require('node:test');
const assert=require('node:assert/strict');
const art=require('../park-skate-art');
const {Geometry}=require('../park-meshes');
const vertex=(data,i)=>[data[i],data[i+1],data[i+2]];
const close=(a,b)=>Math.abs(a-b)<1e-5;

test('the loan and equipped boots each have four inline wheels above the pavement',()=>{
 const {skateBoot,loanBoot}=art.actors(Geometry);
 assert.notDeepEqual(skateBoot.data,loanBoot.data);
 for(const {data,n} of [skateBoot,loanBoot]){
  const hubs=new Set();
  for(let i=0;i<data.length;i+=10){
   const [x,y,z]=vertex(data,i);
   assert.ok(y>=0);
   if(close(x,.023)&&close(y,art.wheelRadius)&&art.wheelZ.some(wheel=>close(z,wheel)))hubs.add(z);
  }
  assert.equal(hubs.size,4);
  assert.ok(n/3<400);
 }
 assert.ok(art.wheelZ.every((z,i)=>i===0||z-art.wheelZ[i-1]>2*art.wheelRadius));
});

test('the glide alternates a grounded boot and leaves trousers joined to each boot and hip',()=>{
 const waist=.90;
 for(let i=0;i<64;i++){
  const phase=i/9;
  const shoes=[-1,1].map(side=>art.step(side,phase,1,waist));
  assert.ok(shoes.every((shoe,j)=>shoe.x*(j?1:-1)>=.14));
  assert.ok(Math.min(...shoes.map(shoe=>shoe.y))+waist<1e-5);
  shoes.forEach((shoe,i)=>{
   const transform=art.legTransform(shoe,i?1:-1);
   assert.ok(transform.every(Number.isFinite));
   assert.ok(close(transform[13],shoe.y+.252));
   assert.ok(close(transform[13]+.70*transform[5],.022));
  });
 }
});

test('the course fixtures follow game headings and keep the centre of each gate open',()=>{
 const station={x:44.3,z:-252,heading:2.86};
 const gates=[{x:46,z:-246,heading:2.94},{x:50,z:-230,heading:2.94}];
 const {fixtures,course}=art.site(Geometry,()=>0,station,gates);
 assert.ok(fixtures.center[0]<station.x-2);
 assert.ok(fixtures.n/3<3500);
 assert.ok(art.solid(fixtures.center[0],station.z,.12,station));
 assert.ok(art.solid(fixtures.center[0],station.z+1.94,.12,station));
 assert.ok(!art.solid(fixtures.center[0],station.z+1.94,.12,station,1.2));
 assert.ok(!art.solid(station.x,station.z,.64,station));
 assert.ok(gates.every(({x,z})=>!art.solid(x,z,.64,station)));
 const posts=gates.map(()=>new Set());
 for(let i=0;i<course.data.length;i+=10){
  const [x,y,z]=vertex(course.data,i);
  if(y<.333)continue;
  const at=gates.findIndex(gate=>Math.hypot(x-gate.x,z-gate.z)<1.3);
  assert.ok(at>=0);
  const gate=gates[at];
  assert.ok(Math.hypot(x-gate.x,z-gate.z)>.78);
  posts[at].add(Math.sign((x-gate.x)*Math.cos(gate.heading)+(z-gate.z)*Math.sin(gate.heading)));
 }
 assert.ok(posts.every(sides=>sides.size===2));
});
