const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib');
const Converter=require('../tools/convert-polyfork.cjs'),Models=require('../park-polyfork-models.js'),Polyfork=require('../park-polyfork.js'),Meshes=require('../park-meshes.js'),MeshFormat=require('../park-mesh-format.js'),park=require('../park/park.json'),catalog=Converter.loadCatalog();
const root=path.resolve(__dirname,'..');

test('local Polyfork GLBs retain their identity and static vertex geometry',()=>{
 for(const asset of catalog.models){
  const bytes=fs.readFileSync(path.join(root,asset.file));
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),asset.sha256,asset.id);
  const mesh=Converter.convertGlb(bytes);
  assert.equal(mesh.triangles,asset.triangles,asset.id);
  assert.equal(mesh.n,mesh.triangles*3,asset.id);
  assert(mesh.data.every(Number.isFinite),asset.id);
  for(let i=0;i<mesh.data.length;i+=10){
   assert(Math.abs(Math.hypot(...mesh.data.subarray(i+3,i+6))-1)<1e-6,asset.id);
   for(let c=6;c<9;c++)assert(mesh.data[i+c]>=0&&mesh.data[i+c]<=1,asset.id);
  }
 }
});

test('generated Polyfork geometry is reproducible without network or dependencies',()=>{
 assert.equal(fs.readFileSync(Converter.outputPath,'utf8'),Converter.renderModels(catalog));
 assert.equal(Models.reduce((sum,model)=>sum+model.triangles,0),1288);
});

test('imported models join ordinary landmark entries with working collisions and clear approaches',()=>{
 const entries=Polyfork.entries();
 assert.deepEqual(entries.map(entry=>entry.id),['polyfork-trail-map','polyfork-hot-dog-cart']);
 for(const entry of entries){
  assert.equal(Meshes.build(entry).n/3,Models.find(model=>model.key===entry.model).triangles);
  assert(Polyfork.solid(entry.cx,entry.cz,.29),entry.id);
  assert(Meshes.entries(park).filter(other=>other.id===entry.id).length===1,entry.id);
 }
 assert(!Polyfork.solid(116.04,189,.29),'the forest tour start stays open');
 assert(!Polyfork.solid(63.5,-203.2,.29),'the hot-dog order point stays open');
 assert(!Polyfork.solid(57.5,-206.4,.29),'the main avenue stays open');
 assert(!Meshes.visibleTrees(park,[]).some(([x,z])=>Polyfork.clearsTree(x,z)),'mapped trees do not intersect imported models');
});

test('shipped packed sectors contain both converted models',()=>{
 const manifest=require('../park/stream-manifest.json');
 for(const entry of Polyfork.entries()){
  const asset=manifest.meshes.find(other=>other.id===entry.id);
  assert(asset,entry.id);
  assert.equal(asset.n,Models.find(model=>model.key===entry.model).triangles*3);
  const decoded=MeshFormat.decode(zlib.gunzipSync(fs.readFileSync(path.join(root,asset.src))));
  assert.equal(decoded.n,asset.n);
  assert(asset.downloadBytes<15000,entry.id);
 }
});
