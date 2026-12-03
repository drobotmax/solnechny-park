// Package the collision raster, street appearance layers and indexed meshes.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {gzipSync} = require('node:zlib');
const {pack} = require('../park-mesh-format.js');

const [jobFile,outDir] = process.argv.slice(2);
const jobs = JSON.parse(fs.readFileSync(jobFile,'utf8'));

function floats(file) {
  return new Float32Array(Uint8Array.from(fs.readFileSync(file)).buffer);
}

function save(name,bytes) {
  const zipped = gzipSync(bytes,{level:6});
  const hash = createHash('sha256').update(zipped).digest('hex').slice(0,12);
  const src = `${name}-${hash}.bin.gz`;
  fs.writeFileSync(path.join(outDir,src),zipped);
  return {src,bytes:zipped.length};
}

const tiles = jobs.tiles.map(({ix,iz,cx,cz,pixels,mask,paving,appearance,mesh,uv:uvPath}) => {
  const maskBytes = fs.readFileSync(mask);
  const coverage = paving ? fs.readFileSync(paving) : Buffer.alloc(0);
  const street = appearance ? fs.readFileSync(appearance) : Buffer.alloc(0);
  const data = floats(mesh);
  if (maskBytes.length !== pixels*pixels || data.length%30) throw new Error('Invalid city tile sources');
  if (paving && coverage.length !== (pixels+2)**2*2) throw new Error('Invalid city paving coverage');
  if (appearance && (!paving || pixels%4!==0 || street.length !== (pixels/2+2)**2*3)) {
    throw new Error('Invalid city appearance');
  }
  const header = Buffer.alloc(16);
  header.write(appearance ? 'CTY3' : paving ? 'CTY2' : 'CTY1');
  header.writeInt32LE(ix,4);
  header.writeInt32LE(iz,8);
  header.writeUInt32LE(pixels,12);
  const uv = floats(uvPath);
  const models = pack({data,uv,n:data.length/10,center:[cx,0,cz],radius:400});
  return {ix,iz,...save(`tile-${ix}_${iz}`,Buffer.concat([header,maskBytes,coverage,street,models]))};
});
const beetle = Object.fromEntries(jobs.beetle.map(({id,mesh,radius})=>{
  const data = floats(mesh);
  const model = pack({data,n:data.length/10,center:[0,0,0],radius});
  return [id,save(`beetle-${id}`,model)];
}));
process.stdout.write(JSON.stringify({tiles,beetle}));
