const {test}=require('node:test');
const assert=require('node:assert/strict');
const {pack,decode,stride}=require('../park-mesh-format.js');

test('packed meshes share identical vertices and preserve quantized attributes',()=>{
 const data=new Float32Array([
  0,0,0, 0,1,0, 1,.5,.25, 7,
  1,0,0, 0,1,0, 1,.5,.25, 7,
  0,1,0, 0,1,0, 1,.5,.25, 7,
  0,0,0, 0,1,0, 1,.5,.25, 7,
  0,1,0, 0,1,0, 1,.5,.25, 7,
  1,1,0, 0,1,0, 1,.5,.25, 7
 ]);
 const source={data,n:6,center:[4,5,-2],radius:8};
 const packed=pack(source),mesh=decode(packed);
 assert.equal(mesh.vertexCount,4);assert.equal(mesh.n,6);assert.equal(stride,20);
 assert.deepEqual([...mesh.indices],[0,1,2,0,2,3]);
 assert.deepEqual(mesh.center,[4,5,-2]);assert.equal(mesh.radius,8);
 const view=new DataView(mesh.data.buffer,mesh.data.byteOffset);
 assert.equal(view.getFloat32(stride,true),1);
 assert.equal(view.getInt8(13,true),127);
 assert.equal(view.getUint8(15,true),255);
 assert.equal(view.getUint8(16,true),128);
 assert.equal(view.getUint8(18,true),7);
 assert(packed.byteLength<data.byteLength);
});

test('packed forest metadata retains the continuous trunk index range',()=>{
 const data=new Float32Array(30);data[4]=1;data[14]=1;data[24]=1;
 const mesh=decode(pack({data,n:3,forestLod:{trunkVertices:3,branchWidth:.2}}));
 assert.deepEqual(mesh.forestLod,{trunkVertices:3,branchWidth:mesh.forestLod.branchWidth});
 assert(Math.abs(mesh.forestLod.branchWidth-.2)<1e-7);
});

test('malformed meshes fail before GPU upload',()=>{
 assert.throws(()=>decode(new Uint8Array(4)),/header/);
 const bytes=new Uint8Array(32),view=new DataView(bytes.buffer);view.setUint32(0,0x3148534d,true);view.setUint32(4,1,true);
 assert.throws(()=>decode(bytes),/length/);
});

test('packed bark preserves repeating UVs across adjacent rings and the seam',()=>{
 const data=new Float32Array([
  0,0,0, 0,1,0, .82,2.4,.82, 24,
  1,0,0, 0,1,0, 3.47,2.4,.82, 24,
  1,1,0, 0,1,0, 3.47,4.8,.82, 24,
 ]);
 const mesh=decode(pack({data,n:3}));
 const view=new DataView(mesh.data.buffer,mesh.data.byteOffset);
 for(let i=0;i<3;i++){
  const v=mesh.indices[i]*mesh.vertexStride;
  assert.equal(view.getFloat32(v+20,true),data[i*10+6]);
  assert.equal(view.getFloat32(v+24,true),data[i*10+7]);
  assert.equal(view.getUint8(v+17),Math.round(data[i*10+8]*255));
 }
});
