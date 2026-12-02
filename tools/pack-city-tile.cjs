// Package the collision raster, street appearance layers and indexed meshes.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {gzipSync} = require('node:zlib');
const {pack} = require('../park-mesh-format.js');

const [jobFile,outDir] = process.argv.slice(2);
const jobs = JSON.parse(fs.readFileSync(jobFile,'utf8'));
const entries = jobs.map(({ix,iz,cx,cz,pixels,mask,paving,appearance,mesh,uv:uvPath}) => {
  const maskBytes = fs.readFileSync(mask);
  const coverage = paving ? fs.readFileSync(paving) : Buffer.alloc(0);
  const street = appearance ? fs.readFileSync(appearance) : Buffer.alloc(0);
  const data = new Float32Array(Uint8Array.from(fs.readFileSync(mesh)).buffer);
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
  const uv = new Float32Array(Uint8Array.from(fs.readFileSync(uvPath)).buffer);
  const models = pack({data,uv,n:data.length/10,center:[cx,0,cz],radius:400});
  const bytes = gzipSync(Buffer.concat([header,maskBytes,coverage,street,models]),{level:6});
  const hash = createHash('sha256').update(bytes).digest('hex').slice(0,12);
  const src = `tile-${ix}_${iz}-${hash}.bin.gz`;
  fs.writeFileSync(path.join(outDir,src),bytes);
  return {ix,iz,src,bytes:bytes.length};
});
process.stdout.write(JSON.stringify(entries));
