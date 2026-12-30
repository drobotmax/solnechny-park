import * as THREE from './vendor/three-bundle.js';
import { CityElevation, PARK_TO_WORLD_Z } from './elevation.js?v=104';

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

// Ground cell category colors for CTY3 elevation-displaced city terrain
const CELL_RGB = {
  1:  [62, 92, 50],   // LAWN
  2:  [132, 128, 120],// PATH / sidewalk
  3:  [48, 54, 64],   // ROAD asphalt
  4:  [20, 56, 84],   // WATER
  5:  [66, 64, 60],   // BUILDING footprint
  6:  [174, 154, 120],// SAND
  8:  [44, 72, 38],   // WOOD
  9:  [64, 70, 80],   // PARKING
  10: [68, 86, 58],   // OUTSIDE (urban soil / courtyards / verges outside park bounds)
  13: [88, 84, 78],   // FENCE
  40: [76, 80, 88],   // ASPHALT_PATH
  41: [138, 134, 126],// CONCRETE_PATH
};

let sharedGroundDetailBump = null;
let sharedGroundDetailDiff = null;
function getGroundDetailBump() {
  if (sharedGroundDetailBump) return sharedGroundDetailBump;
  const s = 512;
  const c = document.createElement('canvas'); c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgb(128,128,128)';
  ctx.fillRect(0, 0, s, s);
  let rng = 55109;
  const rand = () => { rng = (rng * 1664525 + 1013904223) >>> 0; return rng / 4294967296; };
  // Crisp organic turf blades, soil pebbles & micro-relief so 512m CTY3 ground NEVER looks like blurry 2m pixels!
  for (let i = 0; i < 14000; i++) {
    const v = Math.round(74 + rand() * 116);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(rand() * s, rand() * s, 1 + rand() * 2.5, 2 + rand() * 6);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(112, 112);
  t.anisotropy = 8;
  sharedGroundDetailBump = t;
  return t;
}

function getGroundDetailDiff() {
  if (sharedGroundDetailDiff) return sharedGroundDetailDiff;
  const s = 512;
  const c = document.createElement('canvas'); c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c8c8c8';
  ctx.fillRect(0, 0, s, s);
  let rng = 88421;
  const rand = () => { rng = (rng * 1664525 + 1013904223) >>> 0; return rng / 4294967296; };
  // Multi-scale organic patches + crisp grass-blade / pebble texture (centered around 0.80 brightness -> multiplied over CTY3!)
  for (let i = 0; i < 900; i++) {
    const v = Math.round(176 + (rand() - 0.5) * 44);
    ctx.fillStyle = `rgba(${v},${v + 4},${v - 4},0.16)`;
    ctx.beginPath();
    ctx.arc(rand() * s, rand() * s, 6 + rand() * 22, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 18000; i++) {
    const v = Math.round(156 + rand() * 94);
    ctx.fillStyle = `rgba(${v},${Math.min(255, v + 8)},${Math.max(0, v - 8)},0.48)`;
    ctx.fillRect(rand() * s, rand() * s, 1.4, 3 + rand() * 6);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  sharedGroundDetailDiff = t;
  return t;
}

// Exact Solnechny Island Park bounds minus parkCut (park coordinates from park.json + city/manifest.json)
function isInsideParkBounds(px, pz) {
  const inPark = px >= -541.554 && px <= 481.246 && pz >= -607.097 && pz <= 752.503;
  if (!inPark) return false;
  const inCut = px < -148.0 && pz < -386.0;
  return !inCut;
}

async function fetchGunzip(url, signal) {
  const res = await fetch(url, { signal, credentials: 'same-origin' });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const rawBuf = await res.arrayBuffer();
  const bytes = new Uint8Array(rawBuf);
  if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
    const ds = new DecompressionStream('gzip');
    return await new Response(new Blob([rawBuf]).stream().pipeThrough(ds)).arrayBuffer();
  }
  return rawBuf;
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

function makeAtlasMat(canvas, emissiveIntensity = 0.18) {
  if (!canvas) return new THREE.MeshStandardMaterial({ color: 0x263240, roughness: 0.45 });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  tex.anisotropy = 8;
  return new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.42,
    metalness: 0.08,
    emissiveMap: tex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity,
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
      vertexColors: true, roughness: 0.88, metalness: 0.02, envMapIntensity: 0.22,
    }),
    metal: new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.62, metalness: 0.14, envMapIntensity: 0.28,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      vertexColors: true, roughness: 0.14, metalness: 0.12, clearcoat: 0.45, clearcoatRoughness: 0.16, envMapIntensity: 0.55,
    }),
    bark: new THREE.MeshStandardMaterial({
      color: 0x3b2d22, bumpMap: barkTex, bumpScale: 0.16, roughness: 0.94, metalness: 0.0, envMapIntensity: 0.12,
    }),
    emissive: new THREE.MeshBasicMaterial({ vertexColors: true }),
    ticket: makeAtlasMat(window.ParkTicketOffice?.atlas?.()),
    citySign: null, // Populated in init() once city manifest placards load
    ride: makeAtlasMat(window.ParkTransylvania?.atlas?.()),
    shore: makeAtlasMat(window.ParkHouseSurroundings?.atlas?.()),
    veranda: makeAtlasMat(window.ParkVeranda?.atlas?.()),
    planetarium: makeAtlasMat(window.ParkPlanetarium?.atlas?.()),
    foliage: foliageShader,
  };
}

function decodeMshBuffer(buf, byteOffset, byteLength, mats, offsetX, offsetZ, { isCity = false, excludeBox = null, isCoveredByV3 = null } = {}) {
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
    ticket: [], citySign: [], ride: [], shore: [], veranda: [], planetarium: [],
  };

  for (let t = 0; t < iCount; t += 3) {
    const i0 = indices[t];
    const i1 = indices[t + 1];
    const i2 = indices[t + 2];

    if (excludeBox || isCoveredByV3) {
      const a0 = HEADER + i0 * stride;
      const a1 = HEADER + i1 * stride;
      const a2 = HEADER + i2 * stride;
      const cx = (view.getFloat32(a0, true) + view.getFloat32(a1, true) + view.getFloat32(a2, true)) / 3;
      const cz = (view.getFloat32(a0 + 8, true) + view.getFloat32(a1 + 8, true) + view.getFloat32(a2 + 8, true)) / 3;
      if (excludeBox && cx >= excludeBox.minX && cx <= excludeBox.maxX && cz >= excludeBox.minZ && cz <= excludeBox.maxZ) {
        continue;
      }
      if (isCoveredByV3 && isCoveredByV3(cx, cz)) {
        continue;
      }
    }

    const mId = view.getUint8(HEADER + i0 * stride + 18);
    let key = 'matte';
    if (EMISSIVE_MATS.has(mId)) key = 'emissive';
    else if (GLASS_MATS.has(mId)) key = 'glass';
    else if (METAL_MATS.has(mId)) key = 'metal';
    else if (BARK_MATS.has(mId)) key = 'bark';
    else if (SIGN_MAP[mId]) {
      if (SIGN_MAP[mId] === 'ticketUv') {
        key = isCity && mats.citySign ? 'citySign' : 'ticket';
      } else {
        key = SIGN_MAP[mId];
      }
    }
    buckets[key].push(i0, i1, i2);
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
    if (!triIdx.length || !mats[key]) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', posAttr);
    geo.setAttribute('normal', normAttr);
    geo.setAttribute('color', colAttr);
    geo.setAttribute('uv', uvAttr);
    geo.setIndex(triIdx);
    const mesh = new THREE.Mesh(geo, mats[key]);
    mesh.castShadow = !isCity && key !== 'emissive';
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

/** Build an elevation-displaced seamless terrain mesh from CTY3 cells & appearance layers */
function buildCityTileGround(cells, appearance, pixels, tileX0, tileZ0, tileSize, offsetX, offsetZ, elevation, excludeBox) {
  const texSize = 256;
  const stride = Math.max(1, Math.floor(pixels / texSize));
  const rgba = new Uint8Array(texSize * texSize * 4);
  const miniCells = new Uint8Array(texSize * texSize);
  const appSide = (pixels >> 1) + 2;
  const hasApp = !!appearance && appearance.length === appSide * appSide * 3;
  let visiblePixels = 0;

  for (let row = 0; row < texSize; row++) {
    const srcRow = Math.min(pixels - 1, row * stride);
    const pz = tileZ0 + ((row + 0.5) / texSize) * tileSize;
    for (let col = 0; col < texSize; col++) {
      const srcCol = Math.min(pixels - 1, col * stride);
      const px = tileX0 + ((col + 0.5) / texSize) * tileSize;
      const cell = cells[srcRow * pixels + srcCol];
      const idx = row * texSize + col;
      miniCells[idx] = cell;

      const out = idx * 4;
      const inHero = excludeBox &&
        px >= excludeBox.minX && px <= excludeBox.maxX &&
        pz >= excludeBox.minZ && pz <= excludeBox.maxZ;

      if (isInsideParkBounds(px, pz) || inHero) {
        rgba[out + 3] = 0;
        continue;
      }

      visiblePixels++;
      const base = CELL_RGB[cell] || CELL_RGB[10];
      let r = base[0], g = base[1], b = base[2];

      if (hasApp) {
        const ar = (srcRow >> 1) + 1;
        const ac = (srcCol >> 1) + 1;
        const ai = (ar * appSide + ac) * 3;
        const shade = 0.72 + (appearance[ai + 2] / 255) * 0.36;
        const wear = (appearance[ai] / 255 - 0.5) * 14;
        r = Math.max(0, Math.min(255, Math.round(r * shade + wear)));
        g = Math.max(0, Math.min(255, Math.round(g * shade + wear)));
        b = Math.max(0, Math.min(255, Math.round(b * shade + wear)));
      }
      rgba[out] = r;
      rgba[out + 1] = g;
      rgba[out + 2] = b;
      rgba[out + 3] = 255;
    }
  }

  if (visiblePixels === 0) return { mesh: null, miniCells, texSize };

  // Smooth 3x3 Gaussian blur on organic ground pixels (lawn/wood/outside) ONLY so 2m CTY3 cells NEVER show blocky Minecraft squares!
  const blurred = new Uint8Array(rgba);
  for (let row = 1; row < texSize - 1; row++) {
    for (let col = 1; col < texSize - 1; col++) {
      const idx = row * texSize + col;
      const cell = miniCells[idx];
      if (cell !== 1 && cell !== 8 && cell !== 10) continue;
      if (rgba[idx * 4 + 3] < 128) continue;
      let sr = 0, sg = 0, sb = 0, wSum = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nIdx = (row + dr) * texSize + (col + dc);
          const nCell = miniCells[nIdx];
          if (rgba[nIdx * 4 + 3] < 128) continue;
          if (nCell !== 1 && nCell !== 8 && nCell !== 10) continue;
          const wt = (dr === 0 && dc === 0) ? 4 : (dr === 0 || dc === 0) ? 2 : 1;
          sr += rgba[nIdx * 4] * wt;
          sg += rgba[nIdx * 4 + 1] * wt;
          sb += rgba[nIdx * 4 + 2] * wt;
          wSum += wt;
        }
      }
      if (wSum > 0) {
        blurred[idx * 4]     = Math.round(sr / wSum);
        blurred[idx * 4 + 1] = Math.round(sg / wSum);
        blurred[idx * 4 + 2] = Math.round(sb / wSum);
      }
    }
  }

  const tex = new THREE.DataTexture(blurred, texSize, texSize, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;

  const segs = 48;
  const geo = new THREE.PlaneGeometry(tileSize, tileSize, segs, segs);
  geo.rotateX(-Math.PI / 2);

  // Keep vertices local around (0,0) and position mesh in world space for accurate frustum culling
  const uv = geo.attributes.uv;
  const pos = geo.attributes.position;
  const cx = tileX0 + tileSize * 0.5;
  const cz = tileZ0 + tileSize * 0.5;

  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i);
    const lz = pos.getZ(i);
    const px = cx + lx;
    const pz = cz + lz;
    // Sit slightly beneath CityTile v3 PBR roads/sidewalks/tram ballast so coarse terrain never pokes through asphalt!
    const y = elevation ? elevation.heightPark(px, pz) - 0.22 : -0.22;
    pos.setXYZ(i, lx, y, lz);
    uv.setXY(i, (px - tileX0) / tileSize, (pz - tileZ0) / tileSize);
  }
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    bumpMap: getGroundDetailBump(),
    bumpScale: 0.22,
    roughness: 0.92,
    metalness: 0.02,
    alphaTest: 0.5,
  });
  const detailTex = getGroundDetailDiff();
  mat.onBeforeCompile = shader => {
    shader.uniforms.uDetailTex = { value: detailTex };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uDetailTex;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec3 detHi = texture2D(uDetailTex, vMapUv * 128.0).rgb;
        vec3 detLo = texture2D(uDetailTex, vMapUv * 24.0).rgb;
        diffuseColor.rgb *= mix(vec3(1.0), detHi * 1.18, 0.72) * mix(vec3(1.0), detLo * 1.12, 0.45);`
      );
  };
  mat.customProgramCacheKey = () => 'cty3_detail_ground_v1';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(cx + offsetX, 0, cz + offsetZ);
  mesh.receiveShadow = true;
  mesh.userData.ownsTexture = tex;
  mesh.userData.ownsMaterial = mat;
  return { mesh, miniCells, texSize };
}

/** Decode city tile (CTY1/CTY2/CTY3 header + ground raster + embedded MSH1/MSH2 mesh) */
function decodeCityTileToGroup(buf, entry, pixels, mats, offsetX, offsetZ, elevation, excludeBox, isCoveredByV3) {
  if (buf.byteLength < 48) return null;
  const header = new DataView(buf, 0, 16);
  const format = header.getUint32(0, true);
  const coverageStart = 16 + pixels * pixels;
  const hasAppearance = format === 0x33595443;
  const coverageSize = (hasAppearance || format === 0x32595443) ? (pixels + 2) ** 2 * 2 : 0;
  const appearanceStart = coverageStart + coverageSize;
  const meshOffset = appearanceStart + (hasAppearance ? (pixels / 2 + 2) ** 2 * 3 : 0);
  if (buf.byteLength < meshOffset + 32) return null;

  const cells = new Uint8Array(buf, 16, pixels * pixels);
  const appearance = hasAppearance ? new Uint8Array(buf, appearanceStart, (pixels / 2 + 2) ** 2 * 3) : null;

  const root = new THREE.Group();
  const ground = buildCityTileGround(
    cells, appearance, pixels,
    entry.x0, entry.z0, entry.tileSize,
    offsetX, offsetZ, elevation, excludeBox
  );
  if (ground.mesh) root.add(ground.mesh);

  const aligned = (meshOffset % 4 === 0) ? buf : buf.slice(meshOffset);
  const off = (meshOffset % 4 === 0) ? meshOffset : 0;
  const len = (meshOffset % 4 === 0) ? (buf.byteLength - meshOffset) : aligned.byteLength;
  const buildings = decodeMshBuffer(aligned, off, len, mats, offsetX, offsetZ, { isCity: true, excludeBox, isCoveredByV3 });
  if (buildings) root.add(buildings);

  return { group: root, miniCells: ground.miniCells, texSize: ground.texSize };
}

/** Decode PCP1 foliage point cloud with REAL per-leaf-cluster size attribute */
function decodePcpToPoints(buf, foliageMat, offsetX, offsetZ, cutFilter = null) {
  const v = new DataView(buf);
  if (buf.byteLength < 16 || v.getUint32(0, true) !== 0x31504350) return null;
  const n = v.getUint32(4, true);
  if (buf.byteLength !== 16 + n * 20) return null;
  const rawPos = new Float32Array(buf, 16, n * 3);
  const rawCol = new Uint8Array(buf, 16 + n * 12, n * 4);
  const rawSize = new Float32Array(buf, 16 + n * 16, n);

  const pos = [];
  const col = [];
  const sizes = [];
  for (let i = 0; i < n; i++) {
    const px = rawPos[i * 3];
    const py = rawPos[i * 3 + 1];
    const pz = rawPos[i * 3 + 2];
    if (cutFilter && cutFilter(px, pz)) continue;
    pos.push(px + offsetX, py, pz + offsetZ);
    col.push(rawCol[i * 4] / 255, rawCol[i * 4 + 1] / 255, rawCol[i * 4 + 2] / 255);
    sizes.push(Math.max(0.45, Math.min(3.2, rawSize[i] * 1.45)));
  }
  if (!sizes.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(sizes), 1));
  return new THREE.Points(geo, foliageMat);
}

/**
 * Unified streamer for ALL 905 real Solnechny Island meshes, 322 foliage clouds,
 * AND 154 Krasnodar city tiles (54 km^2) with elevation-displaced seamless ground,
 * 305-sign city atlas, city-wide collisions, and minimap sampling.
 */
export class ParkStreamLoader {
  constructor(parent, _wallPBR, {
    offsetX = 0,
    offsetZ = PARK_TO_WORLD_Z,
    radius = 290,
    cityRadius = 780,
    concurrency = 10,
    excludeBox = null,
    isCoveredByV3 = null,
  } = {}) {
    this.parent = parent;
    this.offsetX = offsetX;
    this.offsetZ = offsetZ;
    this.radius = radius;
    this.cityRadius = cityRadius;
    this.concurrency = concurrency;
    this.excludeBox = excludeBox;
    this.isCoveredByV3 = isCoveredByV3;

    this.mats = createPbrMaterials();
    this.entries = [];
    this.resident = new Map();
    this.cityGrid = new Map(); // "ix,iz" -> { entry, miniCells, texSize }
    this.pending = new Map();
    this.failed = new Set();
    this.ready = false;
    this.loadedCount = 0;
    this.cityPixels = 1024;
    this.cityTileSize = 512;
    this.cityOrigin = [0, -256];
    this.cityManifest = null;
    this.elevation = null;

    window.addEventListener('resize', () => {
      if (this.mats?.foliage?.uniforms?.uScale) {
        this.mats.foliage.uniforms.uScale.value = window.innerHeight * 0.62;
      }
    });
  }

  setTimeMode(mode) {
    if (this.mats?.foliage?.uniforms?.uTint) {
      if (mode === 'day') this.mats.foliage.uniforms.uTint.value.setHex(0xffffff);
      else if (mode === 'sunset') this.mats.foliage.uniforms.uTint.value.setHex(0xffddb0);
      else this.mats.foliage.uniforms.uTint.value.setHex(0x6c7872);
    }
    if (this.mats?.citySign) {
      this.mats.citySign.emissiveIntensity = mode === 'night' ? 0.62 : mode === 'sunset' ? 0.34 : 0.10;
    }
  }

  async init() {
    const [manifest, cityManifest] = await Promise.all([
      fetch('../park/stream-manifest.json', { credentials: 'same-origin' }).then(r => r.json()),
      fetch('../park/city/manifest.json', { credentials: 'same-origin' }).then(r => r.json()).catch(() => null),
    ]);
    this.cityManifest = cityManifest;

    if (cityManifest) {
      this.elevation = await CityElevation.load(cityManifest, '../park/city/').catch(() => null);
      const placards = [...(cityManifest.streets || []), ...(cityManifest.placards || [])];
      if (placards.length && window.ParkCity?.signAtlas) {
        this.mats.citySign = makeAtlasMat(window.ParkCity.signAtlas(placards, 4096), 0.30);
      }
    }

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
      this.cityPixels = cityManifest.pixels || 1024;
      this.cityTileSize = cityManifest.size || 512;
      this.cityOrigin = cityManifest.origin || [0, -256];
      const [ox, oz] = this.cityOrigin;
      const tileSz = this.cityTileSize;
      for (const t of cityManifest.tiles) {
        const x0 = ox + t.ix * tileSz;
        const z0 = oz + t.iz * tileSz;
        const cx = x0 + tileSz * 0.5;
        const cz = z0 + tileSz * 0.5;
        cityTiles.push({
          id: `city_${t.ix}_${t.iz}`,
          gridKey: `${t.ix},${t.iz}`,
          ix: t.ix,
          iz: t.iz,
          x0,
          z0,
          tileSize: tileSz,
          streamType: 'city',
          url: `../park/city/${t.src}`,
          lx: cx + this.offsetX,
          lz: cz + this.offsetZ,
          loadR: this.cityRadius,
        });
      }
    }

    this.entries = [...meshes, ...clouds, ...cityTiles];
    this.ready = true;
    return { cityManifest: this.cityManifest, elevation: this.elevation };
  }

  /** Query city ground raster category at world (wx, wz). Returns null if tile not resident or OUTSIDE (10). */
  sampleCityCellWorld(wx, wz) {
    const px = wx - this.offsetX;
    const pz = wz - this.offsetZ;
    const [ox, oz] = this.cityOrigin;
    const sz = this.cityTileSize;
    const ix = Math.floor((px - ox) / sz);
    const iz = Math.floor((pz - oz) / sz);
    const rec = this.cityGrid.get(`${ix},${iz}`);
    if (!rec || !rec.miniCells) return null;
    const u = (px - rec.entry.x0) / sz;
    const v = (pz - rec.entry.z0) / sz;
    if (u < 0 || u >= 1 || v < 0 || v >= 1) return null;
    const col = Math.min(rec.texSize - 1, Math.floor(u * rec.texSize));
    const row = Math.min(rec.texSize - 1, Math.floor(v * rec.texSize));
    const cell = rec.miniCells[row * rec.texSize + col];
    return cell === 10 ? null : cell;
  }

  isBlockedWorld(wx, wz) {
    const cell = this.sampleCityCellWorld(wx, wz);
    return cell === 5 || cell === 4 || cell === 13;
  }

  /** Draw resident city ground raster onto the HUD minimap canvas */
  drawCityMinimap(ctx, centerX, centerZ, sc) {
    const stepPx = 4;
    const half = 80;
    for (let my = -half; my <= half; my += stepPx) {
      const wz = centerZ + my / sc;
      for (let mx = -half; mx <= half; mx += stepPx) {
        if (mx * mx + my * my > half * half) continue;
        const wx = centerX + mx / sc;
        const cell = this.sampleCityCellWorld(wx, wz);
        if (cell === null) continue;
        if (cell === 3 || cell === 9) ctx.fillStyle = '#4f6484';
        else if (cell === 5) ctx.fillStyle = '#25344f';
        else if (cell === 4) ctx.fillStyle = '#123a5c';
        else if (cell === 2 || cell === 40 || cell === 41) ctx.fillStyle = '#334258';
        else continue;
        ctx.fillRect(mx, my, stepPx, stepPx);
      }
    }
  }

  /** Ensure tiles around a teleport target are loaded (with timeout) */
  async ensureReadyAround(wx, wz, timeoutMs = 2600) {
    if (!this.ready) return;
    this.update(wx, wz);
    const deadline = performance.now() + timeoutMs;
    while (performance.now() < deadline) {
      this.update(wx, wz);
      const px = wx - this.offsetX;
      const pz = wz - this.offsetZ;
      const [ox, oz] = this.cityOrigin;
      const ix = Math.floor((px - ox) / this.cityTileSize);
      const iz = Math.floor((pz - oz) / this.cityTileSize);
      const targetId = `city_${ix}_${iz}`;
      const exists = this.entries.some(e => e.id === targetId);
      if (!exists || this.resident.has(targetId) || this.failed.has(targetId)) {
        if (this.pending.size <= 2) break;
      }
      await new Promise(r => setTimeout(r, 40));
    }
  }

  update(playerX, playerZ) {
    if (!this.ready) return;

    for (const [id, rec] of this.resident.entries()) {
      const evictR = rec.entry.loadR + 220;
      const d = Math.hypot(rec.entry.lx - playerX, rec.entry.lz - playerZ);
      if (d > evictR) {
        this.parent.remove(rec.group);
        rec.group.traverse(o => {
          if (o.isMesh || o.isPoints) o.geometry.dispose();
          if (o.userData?.ownsTexture) o.userData.ownsTexture.dispose();
          if (o.userData?.ownsMaterial) o.userData.ownsMaterial.dispose();
        });
        this.resident.delete(id);
        if (rec.entry.gridKey) this.cityGrid.delete(rec.entry.gridKey);
      }
    }

    if (this.pending.size >= this.concurrency) return;
    const wanted = [];
    for (const e of this.entries) {
      if (this.resident.has(e.id) || this.pending.has(e.id) || this.failed.has(e.id)) continue;
      const d = Math.hypot(e.lx - playerX, e.lz - playerZ);
      if (d <= e.loadR) {
        // Prioritize city ground/building tiles right under the player before distant props
        const prio = e.streamType === 'city' ? d - 420 : d;
        wanted.push({ e, prio });
      }
    }
    wanted.sort((a, b) => a.prio - b.prio);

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
      let miniCells = null;
      let texSize = 0;
      if (entry.streamType === 'cloud') {
        const cutFilter = this.isCoveredByV3
          ? (px, pz) => (!isInsideParkBounds(px, pz) && this.isCoveredByV3(px, pz))
          : null;
        obj = decodePcpToPoints(buf, this.mats.foliage, this.offsetX, this.offsetZ, cutFilter);
      } else if (entry.streamType === 'city') {
        const res = decodeCityTileToGroup(
          buf, entry, this.cityPixels, this.mats,
          this.offsetX, this.offsetZ, this.elevation, this.excludeBox, this.isCoveredByV3
        );
        if (res) {
          obj = res.group;
          miniCells = res.miniCells;
          texSize = res.texSize;
        }
      } else {
        // Clip legacy city street/facade meshes & everything outside Solnechny Island where CityTile v3 takes over
        const isLegacyCityMesh = typeof entry.id === 'string' &&
          (entry.id.startsWith('street:') || entry.id.startsWith('facades-'));
        const cutFilter = this.isCoveredByV3
          ? (px, pz) => ((isLegacyCityMesh || !isInsideParkBounds(px, pz)) && this.isCoveredByV3(px, pz))
          : null;
        obj = decodeMshBuffer(buf, 0, buf.byteLength, this.mats, this.offsetX, this.offsetZ, {
          isCity: false,
          isCoveredByV3: cutFilter,
        });
      }
      if (obj) {
        this.parent.add(obj);
        this.resident.set(entry.id, { entry, group: obj });
        if (entry.gridKey && miniCells) {
          this.cityGrid.set(entry.gridKey, { entry, miniCells, texSize });
        }
        this.loadedCount++;
      }
    } catch (err) {
      if (err.name !== 'AbortError') this.failed.add(entry.id);
    } finally {
      this.pending.delete(entry.id);
    }
  }
}
