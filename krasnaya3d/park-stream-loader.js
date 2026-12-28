import * as THREE from './vendor/three-bundle.js';

const MAGIC_1 = 0x3148534d; // 'MSH1' (20-byte stride)
const MAGIC_2 = 0x3248534d; // 'MSH2' (28-byte stride with bark/facade UVs)
const HEADER = 32;

const SIGN_MATS = new Set([6, 9, 13, 15, 19, 78, 79]);
const GLASS_MATS = new Set([3]);
const METAL_MATS = new Set([2]);
const BARK_MATS = new Set([24]);
const EMISSIVE_MATS = new Set([77]);

async function fetchGunzip(url, signal) {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const ds = new DecompressionStream('gzip');
  const decompressed = res.body.pipeThrough(ds);
  return await new Response(decompressed).arrayBuffer();
}

function makeLeafSpriteTex() {
  const s = 64;
  const c = document.createElement('canvas'); c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(s / 2, s / 2, 4, s / 2, s / 2, s / 2);
  g.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  g.addColorStop(0.65, 'rgba(235,245,235,0.88)');
  g.addColorStop(1.0, 'rgba(200,220,200,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function createPbrMaterials(wallPBR) {
  const barkTex = new THREE.TextureLoader().load('../park/bark-relief.webp');
  barkTex.wrapS = barkTex.wrapT = THREE.RepeatWrapping;

  return {
    matte: new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.78, metalness: 0.04, envMapIntensity: 0.45,
    }),
    metal: new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.28, metalness: 0.68, envMapIntensity: 0.90,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      vertexColors: true, roughness: 0.08, metalness: 0.18, clearcoat: 1.0, clearcoatRoughness: 0.06, envMapIntensity: 1.35,
    }),
    // Note: materialId 24 packs UV into vertex RGB, so do NOT use vertexColors on bark!
    bark: new THREE.MeshStandardMaterial({
      color: 0x3b2d22, bumpMap: barkTex, bumpScale: 0.16, roughness: 0.92, metalness: 0.02, envMapIntensity: 0.22,
    }),
    emissive: new THREE.MeshBasicMaterial({
      vertexColors: true,
    }),
    sign: new THREE.MeshStandardMaterial({
      color: 0x263240, roughness: 0.45, metalness: 0.25,
    }),
    foliage: new THREE.PointsMaterial({
      size: 1.85,
      map: makeLeafSpriteTex(),
      vertexColors: true,
      color: new THREE.Color(0xffffff),
      alphaTest: 0.28,
      transparent: false,
      sizeAttenuation: true,
    }),
  };
}

function decodePcpToPoints(buf, foliageMat, offsetX, offsetZ) {
  const v = new DataView(buf);
  if (buf.byteLength < 16 || v.getUint32(0, true) !== 0x31504350) return null;
  const n = v.getUint32(4, true);
  if (buf.byteLength !== 16 + n * 20) return null;
  const rawPos = new Float32Array(buf, 16, n * 3);
  const rawCol = new Uint8Array(buf, 16 + n * 12, n * 4);

  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    pos[i * 3]     = rawPos[i * 3] + offsetX;
    pos[i * 3 + 1] = rawPos[i * 3 + 1];
    pos[i * 3 + 2] = rawPos[i * 3 + 2] + offsetZ;
    // Store full natural foliage color so foliageMat.color can tint cleanly for Day / Sunset / Night
    col[i * 3]     = rawCol[i * 4] / 255;
    col[i * 3 + 1] = rawCol[i * 4 + 1] / 255;
    col[i * 3 + 2] = rawCol[i * 4 + 2] / 255;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return new THREE.Points(geo, foliageMat);
}

function decodeMshToGroup(buf, mats, offsetX, offsetZ) {
  const view = new DataView(buf);
  const magic = view.getUint32(0, true);
  if (magic !== MAGIC_1 && magic !== MAGIC_2) return null;
  const stride = magic === MAGIC_2 ? 28 : 20;
  const vCount = view.getUint32(4, true);
  const iCount = view.getUint32(8, true);
  if (buf.byteLength !== HEADER + vCount * stride + iCount * 4) return null;

  const idxOffset = HEADER + vCount * stride;
  const indices = new Uint32Array(buf, idxOffset, iCount);

  // Bucket triangles by PBR material class
  const buckets = { matte: [], metal: [], glass: [], bark: [], emissive: [], sign: [] };
  for (let t = 0; t < iCount; t += 3) {
    const i0 = indices[t];
    const mId = view.getUint8(HEADER + i0 * stride + 18);
    const key = EMISSIVE_MATS.has(mId) ? 'emissive'
      : GLASS_MATS.has(mId) ? 'glass'
      : METAL_MATS.has(mId) ? 'metal'
      : BARK_MATS.has(mId) ? 'bark'
      : SIGN_MATS.has(mId) ? 'sign'
      : 'matte';
    buckets[key].push(indices[t], indices[t + 1], indices[t + 2]);
  }

  // Decode shared vertex attributes once
  const pos = new Float32Array(vCount * 3);
  const norm = new Float32Array(vCount * 3);
  const col = new Float32Array(vCount * 3);
  const uv = magic === MAGIC_2 ? new Float32Array(vCount * 2) : null;

  for (let i = 0; i < vCount; i++) {
    const at = HEADER + i * stride;
    pos[i * 3]     = view.getFloat32(at, true) + offsetX;
    pos[i * 3 + 1] = view.getFloat32(at + 4, true);
    pos[i * 3 + 2] = view.getFloat32(at + 8, true) + offsetZ;

    norm[i * 3]     = view.getInt8(at + 12) / 127;
    norm[i * 3 + 1] = view.getInt8(at + 13) / 127;
    norm[i * 3 + 2] = view.getInt8(at + 14) / 127;

    const ao = view.getUint8(at + 19) / 255;
    col[i * 3]     = (view.getUint8(at + 15) / 255) * ao;
    col[i * 3 + 1] = (view.getUint8(at + 16) / 255) * ao;
    col[i * 3 + 2] = (view.getUint8(at + 17) / 255) * ao;

    if (uv) {
      uv[i * 2]     = view.getFloat32(at + 20, true);
      uv[i * 2 + 1] = view.getFloat32(at + 24, true);
    }
  }

  const posAttr = new THREE.BufferAttribute(pos, 3);
  const normAttr = new THREE.BufferAttribute(norm, 3);
  const colAttr = new THREE.BufferAttribute(col, 3);
  const uvAttr = uv ? new THREE.BufferAttribute(uv, 2) : null;

  const group = new THREE.Group();
  for (const [key, triIdx] of Object.entries(buckets)) {
    if (!triIdx.length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', posAttr);
    geo.setAttribute('normal', normAttr);
    geo.setAttribute('color', colAttr);
    if (uvAttr) geo.setAttribute('uv', uvAttr);
    geo.setIndex(triIdx);
    const mesh = new THREE.Mesh(geo, mats[key]);
    mesh.castShadow = key !== 'emissive';
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

/**
 * Streams ALL 905 pre-baked detailed Solnechny Island meshes from park/stream-manifest.json
 * directly into Three.js PBR around the player's position.
 */
export class ParkStreamLoader {
  constructor(scene, wallPBR, { offsetX = 0, offsetZ = 415, radius = 260, concurrency = 8 } = {}) {
    this.scene = scene;
    this.offsetX = offsetX;
    this.offsetZ = offsetZ;
    this.radius = radius;
    this.concurrency = concurrency;
    this.mats = createPbrMaterials(wallPBR);
    this.entries = [];
    this.resident = new Map();
    this.pending = new Map();
    this.failed = new Set();
    this.ready = false;
    this.loadedCount = 0;
  }

  setTimeMode(mode) {
    if (!this.mats?.foliage) return;
    if (mode === 'day') this.mats.foliage.color.setHex(0xffffff);
    else if (mode === 'sunset') this.mats.foliage.color.setHex(0xffe0b8);
    else this.mats.foliage.color.setHex(0x6e7a74);
  }

  async init() {
    const manifest = await fetch('../park/stream-manifest.json').then(r => r.json());
    const meshes = (manifest.meshes || []).map(e => ({
      ...e,
      streamType: 'mesh',
      lx: e.cx + this.offsetX,
      lz: e.cz + this.offsetZ,
    }));
    const clouds = (manifest.chunks || []).map(e => ({
      ...e,
      id: 'cloud_' + e.id,
      streamType: 'cloud',
      lx: e.cx + this.offsetX,
      lz: e.cz + this.offsetZ,
    }));
    this.entries = [...meshes, ...clouds];
    this.ready = true;
  }

  update(playerX, playerZ) {
    if (!this.ready) return;
    const evictR = this.radius + 90;

    // Unload distant meshes
    for (const [id, rec] of this.resident.entries()) {
      const d = Math.hypot(rec.entry.lx - playerX, rec.entry.lz - playerZ);
      if (d > evictR) {
        this.scene.remove(rec.group);
        rec.group.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
        this.resident.delete(id);
      }
    }

    // Queue nearest meshes within radius
    if (this.pending.size >= this.concurrency) return;
    const wanted = [];
    for (const e of this.entries) {
      if (this.resident.has(e.id) || this.pending.has(e.id) || this.failed.has(e.id)) continue;
      const d = Math.hypot(e.lx - playerX, e.lz - playerZ);
      if (d <= this.radius) wanted.push({ e, d });
    }
    wanted.sort((a, b) => a.d - b.d);

    while (this.pending.size < this.concurrency && wanted.length) {
      const { e } = wanted.shift();
      this._loadEntry(e);
    }
  }

  async _loadEntry(entry) {
    const ctrl = new AbortController();
    this.pending.set(entry.id, ctrl);
    try {
      const buf = await fetchGunzip(`../${entry.src}`, ctrl.signal);
      const obj = entry.streamType === 'cloud'
        ? decodePcpToPoints(buf, this.mats.foliage, this.offsetX, this.offsetZ)
        : decodeMshToGroup(buf, this.mats, this.offsetX, this.offsetZ);
      if (obj) {
        this.scene.add(obj);
        this.resident.set(entry.id, { entry, group: obj });
        this.loadedCount++;
      }
    } catch (err) {
      if (err.name !== 'AbortError') this.failed.add(entry.id);
    } finally {
      this.pending.delete(entry.id);
    }
  }
}
