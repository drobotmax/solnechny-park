// Bake the existing procedural geometry and crop once, outside the browser.
// Requires Node.js and Python 3 with Pillow (also used by gen_park.py).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const zlib=require('node:zlib'),crypto=require('node:crypto'),cp=require('node:child_process');
const ParkMeshFormat=require('../park-mesh-format.js');
process.chdir(path.resolve(__dirname,'..'));
const source=fs.readFileSync('park.js','utf8');
const park=JSON.parse(fs.readFileSync('park/park.json'));
park.streetFurniture=JSON.parse(fs.readFileSync('park/street-furniture.json')).items;
const scans=JSON.parse(fs.readFileSync('park/scans.json')).scans;
park.landmarks=park.landmarks.filter(l=>l.kind!=='fountain');
park.trees=park.trees.filter(t=>!scans.some(s=>Math.hypot(t[0]-s.at[0],t[1]-s.at[1])<9));
const raster=cp.execFileSync('python3',['-c',"from PIL import Image; import sys; sys.stdout.buffer.write(Image.open('park/ground.png').convert('RGB').getchannel('R').tobytes())"],{maxBuffer:32*1024*1024});
const ctx={ParkMeshes:require('../park-meshes.js'),ParkOuting:require('../park-outing.js'),ParkIsland:require('../park-island.js'),console,Float32Array,Float64Array,Uint8Array,Map,Math,MIN_ALPHA:.1,WATER:4,window:{},
 catRaw(x,z){const ix=Math.floor((x-park.x0)/park.mpp),iz=Math.floor((z-park.z0)/park.mpp);return ix>=0&&iz>=0&&ix<park.w&&iz<park.h?raster[iz*park.w+ix]:0;}};
vm.createContext(ctx);
// Reuse the same geometry and crop functions rather than maintain a second model.
vm.runInContext(source.slice(source.indexOf('  function Cloud()'),source.indexOf('  var cloudId')),ctx);
vm.runInContext(source.slice(source.indexOf('  function extractStroller'),source.indexOf('  // The Ferris wheel turns')),ctx);
vm.runInContext(fs.readFileSync('spz.js','utf8'),ctx);
const out='park/stream';fs.mkdirSync(out,{recursive:true});
// Reuse identical payloads across zlib versions, which can compress them differently.
const previous=new Map();
const previousForests=new Map();
if(fs.existsSync('park/stream-manifest.json')){
 const manifest=JSON.parse(fs.readFileSync('park/stream-manifest.json'));
 for(const mesh of manifest.meshes||[]) if(mesh.kind==='forest') previousForests.set(mesh.id,mesh);
 for(const asset of [...manifest.chunks,manifest.stroller,...(manifest.meshes||[]),...(manifest.treePrototype?[manifest.treePrototype]:[]),...(manifest.treeHighPrototype?[manifest.treeHighPrototype]:[]),...Object.values(manifest.scanPreviews||{})])if(fs.existsSync(asset.src)){
  const packed=fs.readFileSync(asset.src),raw=zlib.gunzipSync(packed);
  previous.set(crypto.createHash('sha256').update(raw).digest('hex'),{src:asset.src,n:asset.n,bytes:raw.length,downloadBytes:packed.length});
 }
}
function writeRaw(buf){
 const existing=previous.get(crypto.createHash('sha256').update(buf).digest('hex'));
 if(existing)return existing;
 const packed=zlib.gzipSync(buf),hash=crypto.createHash('sha256').update(packed).digest('hex').slice(0,16),file=hash+'.bin.gz';
 fs.writeFileSync(path.join(out,file),packed);return {src:'park/stream/'+file,bytes:buf.length,downloadBytes:packed.length};
}
function writeCloud(c){
 const n=c.size.length,buf=Buffer.alloc(16+n*20);
 buf.writeUInt32LE(0x31504350,0);buf.writeUInt32LE(n,4);buf.writeFloatLE(c.length||0,8);buf.writeFloatLE(c.width||0,12);
 Buffer.from(c.pos.buffer,c.pos.byteOffset,c.pos.byteLength).copy(buf,16);
 Buffer.from(c.col.buffer,c.col.byteOffset,c.col.byteLength).copy(buf,16+n*12);
 Buffer.from(c.size.buffer,c.size.byteOffset,c.size.byteLength).copy(buf,16+n*16);
 return Object.assign({n},writeRaw(buf));
}
ctx.cloudVAO=(pos,col,size)=>({pos,col,size,n:size.length});
const stageFootprint=ctx.ParkMeshes.entries(park).find(e=>e.kind==='plazaStage').pts;
park.props=park.props.filter(p=>!ctx.inside(stageFootprint,p[1],p[2])&&!scans.some(s=>ctx.inside(s.footprint,p[1],p[2])));
const world=ctx.buildWorld(park);
const chunks=world.chunks.map((c,i)=>Object.assign({id:String(i),cx:c.cx,cz:c.cz},writeCloud(c)));
const raw=ctx.window.SPZ.parse(new Uint8Array(zlib.gunzipSync(fs.readFileSync('karasunsky.spz'))));
const stroller=writeCloud(ctx.extractStroller(raw));
require('../park-water.js').applyBeach(park,raster);
const modelEntries=ctx.ParkMeshes.entries(park).concat(
 ctx.ParkMeshes.facadeEntries(park,world.buildingFinishes),ctx.ParkMeshes.forestEntries(ctx.ParkMeshes.visibleTrees(park,scans)),ctx.ParkMeshes.bridgeEntries(park),
 require('../park-zoo.js').entries(),ctx.ParkIsland.entries(park,raster));
const meshes=modelEntries.map(entry=>{
 const source=ctx.ParkMeshes.build(entry),asset=writeRaw(Buffer.from(ParkMeshFormat.pack(source)));
 const mesh={id:entry.id,cx:entry.cx,cz:entry.cz,kind:entry.kind,loadRadius:entry.loadRadius,n:source.n,...asset};
 // An already-open walk still loads sectors named by its original manifest.
 const prior=previousForests.get(entry.id);
 if(prior){
  const previousSrc=prior.src===asset.src ? prior.previousSrc : prior.src;
  if(previousSrc && previousSrc!==asset.src && fs.existsSync(previousSrc)) mesh.previousSrc=previousSrc;
 }
 return mesh;
});
const scanPreviews={};
for(const scan of scans){
 const source=ctx.window.SPZ.parse(new Uint8Array(zlib.gunzipSync(fs.readFileSync(scan.src)))),n=Math.ceil(source.n/2);
 const pos=new Float32Array(n*3),col=new Uint8Array(n*4),size=new Float32Array(n);
 for(let i=0;i<n;i++){
  const from=i*2;pos.set(source.pos.subarray(from*3,from*3+3),i*3);col.set(source.col.subarray(from*4,from*4+4),i*4);size[i]=source.size[from];
 }
 scanPreviews[scan.id]=writeCloud({pos,col,size});
}
const inputHashes=Object.fromEntries(['park.js','park-meshes.js','park-mesh-format.js','park-facades.js','park-island.js','park-street-furniture.js','park-zoo.js','park-zoo-feeding.js','park-surface-details.js','park-atmosphere.js','park-audio.js','park-suspension-bridge.js','park-stroller.js','park-yesenin-shape.js','park-scanned-landmarks.js','park-ticket-office.js','park-transylvania.js','park-upside-down-house.js','park-house-surroundings.js','park-veranda.js','park-central-alley.js','park-avenue-gardens.js','park-avenue-train.js','park-challenges.js','park-photo.js','park-water.js','park-photo-ui.js','park-venues.js','park-skating.js','park-skate-art.js','park-profile.js','park-walk-checkpoint.js','park-journal.js','park-performance.js','park-visitor-model.js','park-visitor-places.js','park-polyfork.js','park-polyfork-models.js','park-survival.js','park-world-ui.js','park-outing.js','park-outing-meshes.js','park-opposite-bank.js','park-avenue-junction.js','park-safari-avenue.js','park-avenue-picnic.js','park-khutorok.js','park-yesenin-garden.js','park-garden-junction.js','park-khutorok-lane.js','park-khutorok-toilet.js','park-planetarium.js','park-shore-roof.js','park-administration.js','park-rink-site.js','park-ferris.js','park-east-courts.js','park/park.json','park/scans.json','park/ground.png','park/street-furniture.json','karasunsky.spz','spz.js','tools/build-stream-assets.cjs'].concat(scans.map(s=>s.src)).map(f=>[f,crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')]));
const manifest={inputHashes,version:2,chunkSize:64,worldPoints:world.n,chunks,stroller,meshes,scanPreviews,buildingFinishes:world.buildingFinishes};
fs.writeFileSync('park/stream-manifest.json',JSON.stringify(manifest));
// Remove only obsolete generated assets, never source scans.
const keep=new Set([...chunks,stroller,...meshes,...Object.values(scanPreviews)].map(c=>path.basename(c.src)));
for(const mesh of meshes) if(mesh.previousSrc) keep.add(path.basename(mesh.previousSrc));
for(const file of fs.readdirSync(out)) if(/^[a-f0-9]{16}\.bin\.gz$/.test(file)&&!keep.has(file)) fs.unlinkSync(path.join(out,file));
console.log(JSON.stringify({chunks:chunks.length,worldPoints:world.n,worldBytes:world.n*20,downloadBytes:chunks.reduce((s,c)=>s+c.downloadBytes,0),stroller,meshes:meshes.length,meshDownloadBytes:meshes.reduce((n,m)=>n+m.downloadBytes,0)},null,2));
