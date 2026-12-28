import * as THREE from './vendor/three-bundle.js';

const MAGIC_1 = 0x3148534d; // 'MSH1' (20-byte stride)
const MAGIC_2 = 0x3248534d; // 'MSH2' (28-byte stride)
const HEADER = 32;

const GLASS_MATS = new Set([3]);
const METAL_MATS = new Set([2]);
const BARK_MATS = new Set([24]);
const EMISSIVE_MATS = new Set([77]);

// Map materialId -> sign atlas key
const SIGN_MAP = {
  6: 'ticket',
  78: 'ticketUv',
  9: 'ride',
  13: 'shore',
  15: 'veranda',
  19: 'planetarium',
};

async function fetchGunzip(url, signal) {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const ds = new DecompressionStream('gzip');
  return await new Response(res.body.pipeThrough(ds)).arrayBuffer();
}

/** Painted organic multi-leaf cluster sprite (replaces uniform round dots on PCP1 tree canopies) */
function makeOrganicLeafClusterTex() {
  const s = 128;
  const c = document.createElement('canvas'); c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, s, s);

  let rng = 31415;
  const rand = () => { rng = (rng * 1664525 + 1013904223) >>> 0; return rng / 4294967296; };
  for (let i = 0; i < 42; i++) {
    const a = rand() * Math.PI * 2;
    const rad = Math.sqrt(rand()) * 44;
    const lx = s * 0.5 + Math.cos(a) * rad;
    const ly = s * 0.5 + Math.sin(a) * rad;
    const shade = Math.round(175 + rand() * 80);
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rand() * Math.PI * 2);
    ctx.fillStyle = `rgba(${shade}, ${Math.min(255, shade + 12)}, ${Math.max(120, shade - 15)}, ${(0.72 + rand() * 0.28).toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, 10 + rand() * 8, 5.5 + rand() * 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeAtlasMat(canvas) {
  if (!canvas) return new THREE.MeshStandardMaterial({ color: 0x263240, roughness: 0.45 });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  tex.anisotropy = 8;
  return new THREE.MeshStandardMaterial({
    map: tex, roughness: 0.42, metalness: 0.08, emissiveMap: tex, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.18,
  });
}

function createPbrMaterials() {
  const barkTex = new THREE.TextureLoader().load('../park/bark-relief.webp');
  barkTex.wrapS = barkTex.wrapT = THREE.RepeatWrapping;

  const foliageShader = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: makeOrganicLeafClusterTex() },
      uTint: { value: new THREE.Color(0xffe0b8) },
      uScale: { value: window.innerHeight * 0.62 },
    },
    vertexShader: `
      attribute float aSize;
      varying vec3 vColor;
      varying float vRot;
      uniform float uScale;
      void main() {
        vColor = color;
        vRot = fract(sin(dot(position.xz, vec2(12.9898, 78.233))) * 43758.5453) * 6.2831;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(aSize * uScale / max(1.0, -mvPosition.z), 2.0, 96.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform vec3 uTint;
      varying vec3 vColor;
      varying float vRot;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float c = cos(vRot), s = sin(vRot);
        vec2 ruv = vec2(uv.x * c - uv.y * s, uv.x * s + uv.y * c) + 0.5;
        vec4 tex = texture2D(uMap, ruv);
        if (tex.a < 0.28) discard;
        gl_FragColor = vec4(vColor * tex.rgb * uTint, 1.0);
      }
    `,
    vertexColors: true,
    transparent: false,
  });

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
    bark: new THREE.MeshStandardMaterial({
      color: 0x3b2d22, bumpMap: barkTex, bumpScale: 0.16, roughness: 0.92, metalness: 0.02, envMapIntensity: 0.22,
    }),
    emissive: new THREE.MeshBasicMaterial({ vertexColors: true }),
    ticket: makeAtlasMat(window.ParkTicketOffice?.atlas?.()),
    ride: makeAtlasMat(window.ParkTransylvania?.atlas?.()),
    shore: makeAtlasMat(window.ParkHouseSurroundings?.atlas?.()),
    veranda: makeAtlasMat(window.ParkVeranda?.atlas?.()),
    planetarium: makeAtlasMat(window.ParkPlanetarium?.atlas?.()),
    foliage: foliageShader,
  };
}

function decodeMshBuffer(buf, byteOffset, byteLength, mats, offsetX, offsetZ) {
  const view = new DataView(buf, byteOffset, byteLength);
  const magic = view.getUint32(0, true);
  if (magic !== MAGIC_1 && magic !== MAGIC_2) return null;
  const stride = magic === MAGIC_2 ? 28 : 20;
  const vCount = view.getUint32(4, true);
  const iCount = view.getUint32(8, true);
  if (byteLength !== HEADER + vCount * stride + iCount * 4) return null;

  const idxOffset = byteOffset + HEADER + vCount * stride;
  const indices = new Uint32Array(buf, idxOffset, iCount);

  const buckets = {
    matte: [], metal: [], glass: [], bark: [], emissive: [],
    ticket: [], ride: [], shore: [], veranda: [], planetarium: [],
  };
  for (let t = 0; t < iCount; t += 3) {
    const i0 = indices[t];
    const mId = view.getUint8(HEADER + i0 * stride + 18);
    let key = 'matte';
    if (EMISSIVE_MATS.has(mId)) key = 'emissive';
    else if (GLASS_MATS.has(mId)) key = 'glass';
    else if (METAL_MATS.has(mId)) key = 'metal';
    else if (BARK_MATS.has(mId)) key = 'bark';
    else if (SIGN_MAP[mId]) key = SIGN_MAP[mId] === 'ticketUv' ? 'ticket' : SIGN_MAP[mId];
    buckets[key].push(indices[t], indices[t + 1], indices[t + 2]);
  }

  const pos = new Float32Array(vCount * 3);
  const norm = new Float32Array(vCount * 3);
  const col = new Float32Array(vCount * 3);
  const uv = new Float32Array(vCount * 2);

  for (let i = 0; i < vCount; i++) {
    const at = HEADER + i * stride;
    pos[i * 3]     = view.getFloat32(at, true) + offsetX;
    pos[i * 3 + 1] = view.getFloat32(at + 4, true);
    pos[i * 3 + 2] = view.getFloat32(at + 8, true) + offsetZ;

    norm[i * 3]     = view.getInt8(at + 12) / 127;
    norm[i * 3 + 1] = view.getInt8(at + 13) / 127;
    norm[i * 3 + 2] = view.getInt8(at + 14) / 127;

    const r = view.getUint8(at + 15) / 255;
    const g = view.getUint8(at + 16) / 255;
    const b = view.getUint8(at + 17) / 255;
    const mId = view.getUint8(at + 18);
    const ao = view.getUint8(at + 19) / 255;

    col[i * 3]     = r * ao;
    col[i * 3 + 1] = g * ao;
    col[i * 3 + 2] = b * ao;

    if (mId === 6 || mId === 9 || mId === 13 || mId === 15 || mId === 19) {
      // Legacy sign materials encode atlas UV directly in vertex R, G!
      uv[i * 2] = r;
      uv[i * 2 + 1] = g;
    } else if (magic === MAGIC_2) {
      uv[i * 2]     = view.getFloat32(at + 20, true);
      uv[i * 2 + 1] = view.getFloat32(at + 24, true);
    }
  }

  const posAttr = new THREE.BufferAttribute(pos, 3);
  const normAttr = new THREE.BufferAttribute(norm, 3);
  const colAttr = new THREE.BufferAttribute(col, 3);
  const uvAttr = new THREE.BufferAttribute(uv, 2);

  const group = new THREE.Group();
  for (const [key, triIdx] of Object.entries(buckets)) {
    if (!triIdx.length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', posAttr);
    geo.setAttribute('normal', normAttr);
    geo.setAttribute('color', colAttr);
    geo.setAttribute('uv', uvAttr);
    geo.setIndex(triIdx);
    const mesh = new THREE.Mesh(geo, mats[key]);
    mesh.castShadow = key !== 'emissive';
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

/** Decode city tile (CTY1/CTY2/CTY3 header + embedded MSH1/MSH2 mesh) */
function decodeCityTileToGroup(buf, pixels, mats, offsetX, offsetZ) {
  if (buf.byteLength < 48) return null;
  const header = new DataView(buf, 0, 16);
  const format = header.getUint32(0, true);
  const coverageStart = 16 + pixels * pixels;
  const hasAppearance = format === 0x33595443;
  const coverageSize = (hasAppearance || format === 0x32595443) ? (pixels + 2) ** 2 * 2 : 0;
  const appearanceStart = coverageStart + coverageSize;
  const meshOffset = appearanceStart + (hasAppearance ? (pixels / 2 + 2) ** 2 * 3 : 0);
  if (buf.byteLength < meshOffset + 32) return null;
  const aligned = (meshOffset % 4 === 0) ? buf : buf.slice(meshOffset);
  const off = (meshOffset % 4 === 0) ? meshOffset : 0;
  const len = (meshOffset % 4 === 0) ? (buf.byteLength - meshOffset) : aligned.byteLength;
  return decodeMshBuffer(aligned, off, len, mats, offsetX, offsetZ);
}

/** Decode PCP1 foliage point cloud with REAL per-leaf-cluster size attribute */
function decodePcpToPoints(buf, foliageMat, offsetX, offsetZ) {
  const v = new DataView(buf);
  if (buf.byteLength < 16 || v.getUint32(0, true) !== 0x31504350) return null;
  const n = v.getUint32(4, true);
  if (buf.byteLength !== 16 + n * 20) return null;
  const rawPos = new Float32Array(buf, 16, n * 3);
  const rawCol = new Uint8Array(buf, 16 + n * 12, n * 4);
  const rawSize = new Float32Array(buf, 16 + n * 16, n);

  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const sizes = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    pos[i * 3]     = rawPos[i * 3] + offsetX;
    pos[i * 3 + 1] = rawPos[i * 3 + 1];
    pos[i * 3 + 2] = rawPos[i * 3 + 2] + offsetZ;
    col[i * 3]     = rawCol[i * 4] / 255;
    col[i * 3 + 1] = rawCol[i * 4 + 1] / 255;
    col[i * 3 + 2] = rawCol[i * 4 + 2] / 255;
    sizes[i]       = Math.max(0.45, Math.min(3.2, rawSize[i] * 1.45));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  return new THREE.Points(geo, foliageMat);
}

/**
 * Streams ALL 905 real Solnechny Island meshes, 322 foliage clouds, AND 154 Krasnodar
 * city tiles (Stavropolskaya -> Kubanskaya -> Krasnaya) directly into Three.js PBR.
 */
export class ParkStreamLoader {
  constructor(scene, _wallPBR, { offsetX = 0, offsetZ = 415, radius = 280, concurrency = 10 } = {}) {
    this.scene = scene;
    this.offsetX = offsetX;
    this.offsetZ = offsetZ;
    this.radius = radius;
    this.concurrency = concurrency;
    this.mats = createPbrMaterials();
    this.entries = [];
    this.resident = new Map();
    this.pending = new Map();
    this.failed = new Set();
    this.ready = false;
    this.loadedCount = 0;
    this.cityPixels = 512;

    window.addEventListener('resize', () => {
      if (this.mats?.foliage?.uniforms?.uScale) {
        this.mats.foliage.uniforms.uScale.value = window.innerHeight * 0.62;
      }
    });
  }

  setTimeMode(mode) {
    if (!this.mats?.foliage?.uniforms?.uTint) return;
    if (mode === 'day') this.mats.foliage.uniforms.uTint.value.setHex(0xffffff);
    else if (mode === 'sunset') this.mats.foliage.uniforms.uTint.value.setHex(0xffddb0);
    else this.mats.foliage.uniforms.uTint.value.setHex(0x6c7872);
  }

  async init() {
    const [manifest, cityManifest] = await Promise.all([
      fetch('../park/stream-manifest.json').then(r => r.json()),
      fetch('../park/city/manifest.json').then(r => r.json()).catch(() => null),
    ]);

    const meshes = (manifest.meshes || []).map(e => ({
      ...e,
      streamType: 'mesh',
      url: `../${e.src}`,
      lx: e.cx + this.offsetX,
      lz: e.cz + this.offsetZ,
      loadR: this.radius,
    }));
    const clouds = (manifest.chunks || []).map(e => ({
      ...e,
      id: 'cloud_' + e.id,
      streamType: 'cloud',
      url: `../${e.src}`,
      lx: e.cx + this.offsetX,
      lz: e.cz + this.offsetZ,
      loadR: this.radius,
    }));

    const cityTiles = [];
    if (cityManifest && Array.isArray(cityManifest.tiles)) {
      this.cityPixels = cityManifest.pixels || 512;
      const tileSz = cityManifest.size || 512;
      for (const t of cityManifest.tiles) {
        const cx = (t.ix + 0.5) * tileSz;
        const cz = (t.iz + 0.5) * tileSz;
        cityTiles.push({
          id: `city_${t.ix}_${t.iz}`,
          streamType: 'city',
          url: `../park/city/${t.src}`,
          lx: cx + this.offsetX,
          lz: cz + this.offsetZ,
          loadR: 520,
        });
      }
    }

    this.entries = [...meshes, ...clouds, ...cityTiles];
    this.ready = true;
  }

  update(playerX, playerZ) {
    if (!this.ready) return;

    for (const [id, rec] of this.resident.entries()) {
      const evictR = rec.entry.loadR + 120;
      const d = Math.hypot(rec.entry.lx - playerX, rec.entry.lz - playerZ);
      if (d > evictR) {
        this.scene.remove(rec.group);
        rec.group.traverse(o => { if (o.isMesh || o.isPoints) o.geometry.dispose(); });
        this.resident.delete(id);
      }
    }

    if (this.pending.size >= this.concurrency) return;
    const wanted = [];
    for (const e of this.entries) {
      if (this.resident.has(e.id) || this.pending.has(e.id) || this.failed.has(e.id)) continue;
      const d = Math.hypot(e.lx - playerX, e.lz - playerZ);
      if (d <= e.loadR) wanted.push({ e, d });
    }
    wanted.sort((a, b) => a.d - b.d);

    while (this.pending.size < this.concurrency && wanted.length) {
      this._loadEntry(wanted.shift().e);
    }
  }

  async _loadEntry(entry) {
    const ctrl = new AbortController();
    this.pending.set(entry.id, ctrl);
    try {
      const buf = await fetchGunzip(entry.url, ctrl.signal);
      let obj = null;
      if (entry.streamType === 'cloud') {
        obj = decodePcpToPoints(buf, this.mats.foliage, this.offsetX, this.offsetZ);
      } else if (entry.streamType === 'city') {
        obj = decodeCityTileToGroup(buf, this.cityPixels, this.mats, this.offsetX, this.offsetZ);
      } else {
        obj = decodeMshBuffer(buf, 0, buf.byteLength, this.mats, this.offsetX, this.offsetZ);
      }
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
