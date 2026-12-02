// Package the collision raster and the existing packed mesh format together.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {gzipSync} = require('node:zlib');
const {pack} = require('../park-mesh-format.js');

const [jobFile,outDir] = process.argv.slice(2);
const jobs = JSON.parse(fs.readFileSync(jobFile,'utf8'));
const entries = jobs.map(({ix,iz,cx,cz,pixels,mask,mesh,uv:uvPath}) => {
  const maskBytes = fs.readFileSync(mask);
  const data = new Float32Array(Uint8Array.from(fs.readFileSync(mesh)).buffer);
  if (maskBytes.length !== pixels*pixels || data.length%30) throw new Error('Invalid city tile sources');
  const header = Buffer.alloc(16);
  header.write('CTY1');
  header.writeInt32LE(ix,4);
  header.writeInt32LE(iz,8);
  header.writeUInt32LE(pixels,12);
  const uv = new Float32Array(Uint8Array.from(fs.readFileSync(uvPath)).buffer);
  const models = pack({data,uv,n:data.length/10,center:[cx,0,cz],radius:400});
  const bytes = gzipSync(Buffer.concat([header,maskBytes,models]),{level:6});
  const hash = createHash('sha256').update(bytes).digest('hex').slice(0,12);
  const src = `tile-${ix}_${iz}-${hash}.bin.gz`;
  fs.writeFileSync(path.join(outDir,src),bytes);
  return {ix,iz,src,bytes:bytes.length};
});
process.stdout.write(JSON.stringify(entries));
