const assert = require('node:assert/strict');
const fs = require('node:fs');
const {gunzipSync} = require('node:zlib');
const {test} = require('node:test');
const {Elevation,terrainIndices} = require('../park-city.js');
const {decode,pack,barkStride} = require('../park-mesh-format.js');
const manifest = require('../park/city/manifest.json');
const park = require('../park/park.json');

test('city height sampling follows the triangles used for rendering',()=>{
  const floor=new Elevation({cols:2,rows:2,step:8},{minX:0,minZ:0,maxX:8,maxZ:8},
    Buffer.from([0,0,0,0,0,0,200,0]));
  assert.deepEqual([...terrainIndices(2)],[0,2,1,1,2,3]);
  assert.equal(floor.height(4,4),0);
  assert.equal(floor.height(6,6),1);
  assert.equal(floor.height(8,8),2);
});

test('the baked ground has relief, identical shared edges, and a level connection into the old park',()=>{
  const {size,origin,limits,elevation}=manifest;
  const [left,top,right,bottom]=limits;
  const bounds={minX:origin[0]+left*size,minZ:origin[1]+top*size,
    maxX:origin[0]+right*size,maxZ:origin[1]+bottom*size};
  const bytes=gunzipSync(fs.readFileSync(require.resolve('../park/city/'+elevation.src)));
  const floor=new Elevation(elevation,bounds,bytes);
  const stepIndex=size/elevation.step,side=stepIndex+1;
  const first=floor.patch(-size,-768,side),second=floor.patch(0,-768,side);
  for(let row=0;row<side;row++) assert.equal(first[row*side+stepIndex],second[row*side]);
  for(let x=-480;x<450;x+=24) {
    assert.equal(floor.height(x,park.z0-1),0);
    assert.equal(floor.height(x,park.z0+1),0);
  }
  assert.ok(floor.height(18,-782)>4,'street climbs from the legacy park grade');
});

test('packed façades keep separate UVs when two wall bays share a vertex',()=>{
  const vertex=[2,3,4,0,1,0,1,1,1,64];
  const data=new Float32Array([...vertex,...vertex,...vertex]);
  const uv=new Float32Array([0,0,0,1,0,0]);
  const mesh=decode(pack({data,uv,n:3}));
  assert.equal(mesh.vertexStride,barkStride);
  assert.equal(mesh.vertexCount,2);
  assert.deepEqual([...mesh.indices],[0,1,0]);
  const bytes=new DataView(mesh.data.buffer,mesh.data.byteOffset);
  assert.equal(bytes.getFloat32(barkStride+24,true),1);
});
