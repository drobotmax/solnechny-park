const {test}=require('node:test'),assert=require('node:assert/strict');
const details=require('../park-surface-details');
const zoo=require('../park-zoo'),alley=require('../park-central-alley');
const meshes=require('../park-meshes'),park=require('../park/park.json');
const raster=new Uint8Array(park.w*park.h).fill(65);
alley.applyGround(raster,park,meshes.entries(park));
const positions=details.layout(zoo.pens);

test('the water trough and browse rack fit their existing enclosures',()=>{
 for (const [id,at] of [['elephant',positions.trough],['giraffe',positions.feeder]]) {
  const pen=zoo.pens.find(p=>p.id===id);
  assert.ok(Math.abs(at[0]-pen.x)+3<pen.w/2);
  assert.ok(Math.abs(at[1]-pen.z)+3<pen.d/2);
 }
 const [trough,feeder]=details.meshes(meshes.Geometry,meshes.terrainHeight,raster,park,alley,positions);
 const heights=mesh=>Array.from(mesh.data).filter((_,i)=>i%10===1);
 assert.ok(Math.max(...heights(trough))>.70);
 assert.ok(Math.max(...heights(feeder))>3.7);
});

test('leaf clusters follow the stone bed on paved cells, leaving the avenue axis clear',()=>{
 const litter=details.leaves(raster,park,alley);
 assert.deepEqual(litter,details.leaves(raster,park,alley));
 assert.ok(litter.length>140&&litter.length<600,litter.length);
 const [a,b]=alley.bed;
 const gaps=[];
 for (const leaf of litter) {
  const row=Math.floor((leaf.z-park.z0)/park.mpp),col=Math.floor((leaf.x-park.x0)/park.mpp);
  assert.equal(raster[row*park.w+col]&31,3);
  const next=alley.axis.findIndex(p=>p[1]>leaf.z),p=alley.axis[next-1],q=alley.axis[next];
  const axis=p[0]+(leaf.z-p[1])*(q[0]-p[0])/(q[1]-p[1]);
  assert.ok(axis-leaf.x>=2.2);
  gaps.push(leaf.x-a[0]-(leaf.z-a[1])*(b[0]-a[0])/(b[1]-a[1]));
 }
 assert.ok(gaps.filter(gap=>gap<1).length>litter.length*.55);
 assert.ok(gaps.some(gap=>gap>1.25));
});

test('the shipped elephant forest sector keeps trunks outside the zoo clearings',()=>{
 const fs=require('node:fs'),zlib=require('node:zlib');
 const asset=require('../park/stream-manifest.json').meshes.find(e=>e.id==='forest:-2,-1');
 const packed=zlib.gunzipSync(fs.readFileSync(require.resolve('../'+asset.src)));
 const forest=require('../park-mesh-format').decode(packed);
 const vertex=new DataView(forest.data.buffer,forest.data.byteOffset,forest.data.byteLength);
 let cleared=0,retained=0;
 // An opposite pair of root vertices gives the centre of each packed trunk.
 for (let i=0;i<forest.forestLod.trunkVertices;i+=8*6) {
  const a=forest.indices[i]*forest.vertexStride,b=forest.indices[i+4*6]*forest.vertexStride;
  const x=(vertex.getFloat32(a,true)+vertex.getFloat32(b,true))*.5;
  const z=(vertex.getFloat32(a+8,true)+vertex.getFloat32(b+8,true))*.5;
  if(zoo.clearsTree(x,z))cleared++;
  else retained++;
 }
 assert.equal(cleared,0,'visitor and enclosure clearings contain baked trunks');
 assert.ok(retained>30,'the wooded margins are kept');
});
