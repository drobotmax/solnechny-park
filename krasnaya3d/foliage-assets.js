import * as THREE from './vendor/three-bundle.js';

/**
 * Shared photorealistic Krasnodar Blue Spruce (голубая ель) asset builder.
 * Replaces stacked ConeGeometry Christmas-tree primitives with 7 tiered whorls of
 * feathery alpha-painted pine-needle boughs & volumetric outward spherical normals!
 */

let cachedSpruceAssets = null;

function makeSpruceBoughTex() {
  const s = 256;
  const c = document.createElement('canvas'); c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, s, s);

  let seed = 44291;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

  // Central woody spruce branch spine + radiating secondary shoots
  ctx.strokeStyle = 'rgba(54, 38, 28, 0.90)';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.96); ctx.lineTo(s * 0.5, s * 0.08); ctx.stroke();

  const pal = [
    '#1c443b', '#235248', '#2d6458', '#397668',
    '#468678', '#529487', '#1a3a32', '#2f6b5e',
  ];

  // Layered feathery pine-needle sprays tapering naturally toward branch tip!
  for (let row = 0; row < 28; row++) {
    const t = row / 27; // 0 = base, 1 = tip
    const y = s * (0.92 - t * 0.84);
    const halfSpread = s * (0.44 * (1.0 - t * 0.78) + 0.06);
    for (let side of [-1, 1]) {
      const subLen = halfSpread * (0.72 + rand() * 0.34);
      const ang = side * (0.62 + t * 0.25 + (rand() - 0.5) * 0.16);
      const ex = s * 0.5 + Math.sin(ang) * subLen;
      const ey = y - Math.cos(ang) * subLen * 0.58;

      // Sub-shoot twig
      ctx.strokeStyle = 'rgba(44, 34, 26, 0.65)';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(s * 0.5, y); ctx.lineTo(ex, ey); ctx.stroke();

      // Dense radiating silver-blue spruce needles along each sub-shoot
      const needles = Math.max(8, Math.round(subLen * 0.32));
      for (let n = 0; n < needles; n++) {
        const u = n / needles;
        const nx = s * 0.5 + (ex - s * 0.5) * u + (rand() - 0.5) * 4;
        const ny = y + (ey - y) * u + (rand() - 0.5) * 4;
        const na = ang + (rand() - 0.5) * 1.45;
        const nl = 8 + rand() * 11 * (1.0 - t * 0.35);
        ctx.strokeStyle = pal[Math.floor(rand() * pal.length)];
        ctx.lineWidth = 2.0 + rand() * 1.3;
        ctx.beginPath();
        ctx.moveTo(nx, ny);
        ctx.lineTo(nx + Math.sin(na) * nl, ny - Math.cos(na) * nl);
        ctx.stroke();
      }
    }
  }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function getSpruceAssets() {
  if (cachedSpruceAssets) return cachedSpruceAssets;

  const barkTex = new THREE.TextureLoader().load('../park/bark-relief.webp');
  barkTex.wrapS = barkTex.wrapT = THREE.RepeatWrapping;

  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x3f2e22, bumpMap: barkTex, bumpScale: 0.14, roughness: 0.94, metalness: 0.0,
  });
  const boughMat = new THREE.MeshStandardMaterial({
    map: makeSpruceBoughTex(),
    alphaTest: 0.30,
    side: THREE.DoubleSide,
    roughness: 0.84,
    metalness: 0.02,
    envMapIntensity: 0.18,
  });

  // Tapered natural spruce trunk (5.8m tall)
  const trunkGeo = new THREE.CylinderGeometry(0.06, 0.24, 5.8, 7);
  trunkGeo.translate(0, 2.9, 0);

  // 8 tiered whorls of drooping feathered pine boughs (54 bough quads merged into 1 single draw call!)
  const pos = [], norm = [], uv = [];
  const pushBough = (y, len, wid, yaw, droop) => {
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cd = Math.cos(droop), sd = Math.sin(droop);
    const hw = wid * 0.5;
    // Local bough quad extending from trunk (z=0.05) outward to (z=len) with natural downward droop
    const localPts = [
      [-hw * 0.65, 0.18, 0.04],
      [ hw * 0.65, 0.18, 0.04],
      [ hw,       -sd * len, cd * len],
      [-hw,       -sd * len, cd * len],
    ];
    const worldPts = localPts.map(([lx, ly, lz]) => [
      lx * cy + lz * sy,
      y + ly,
      -lx * sy + lz * cy,
    ]);
    const pushV = p => {
      pos.push(p[0], p[1], p[2]);
      // Volumetric outward spherical normal (bright sunlit top boughs, deep shaded underside!)
      const dx = p[0], dy = (p[1] - 3.6) * 0.72 + 1.0, dz = p[2];
      const nl = Math.hypot(dx, dy, dz) || 1;
      norm.push(dx / nl, dy / nl, dz / nl);
    };
    pushV(worldPts[0]); pushV(worldPts[1]); pushV(worldPts[2]);
    pushV(worldPts[0]); pushV(worldPts[2]); pushV(worldPts[3]);
    uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  };

  // Tier specs: [height, radius/length, boughWidth, boughCount, droopAngle]
  const tiers = [
    [1.15, 2.35, 1.85, 8, 0.42],
    [1.85, 2.10, 1.70, 8, 0.38],
    [2.55, 1.82, 1.52, 7, 0.34],
    [3.22, 1.55, 1.35, 7, 0.30],
    [3.88, 1.28, 1.18, 6, 0.25],
    [4.48, 1.00, 0.98, 6, 0.20],
    [5.05, 0.74, 0.78, 5, 0.14],
    [5.55, 0.50, 0.56, 4, 0.05],
  ];
  tiers.forEach(([y, len, wid, count, droop], ti) => {
    const phase = ti * 0.47;
    for (let i = 0; i < count; i++) {
      const yaw = phase + (i / count) * Math.PI * 2;
      pushBough(y + (i % 2) * 0.10, len, wid, yaw, droop);
    }
  });
  // Upright crown leader spire tip (crossed vertical fronds)
  for (const yaw of [0, Math.PI * 0.5]) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const pts = [
      [-0.45 * cy, 5.45,  0.45 * sy],
      [ 0.45 * cy, 5.45, -0.45 * sy],
      [ 0.25 * cy, 6.55, -0.25 * sy],
      [-0.25 * cy, 6.55,  0.25 * sy],
    ];
    for (const idx of [0, 1, 2, 0, 2, 3]) {
      pos.push(...pts[idx]);
      norm.push(0, 1, 0);
    }
    uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  }

  const boughGeo = new THREE.BufferGeometry();
  boughGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  boughGeo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  boughGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  boughGeo.computeBoundingSphere();

  cachedSpruceAssets = { trunkGeo, boughGeo, trunkMat, boughMat };
  return cachedSpruceAssets;
}

/** Create a realistic branching Krasnodar Blue Spruce (2 meshes sharing cached GPU buffers!) */
export function createRealisticBlueSpruce(scale = 1.0, yaw = 0) {
  const { trunkGeo, boughGeo, trunkMat, boughMat } = getSpruceAssets();
  const g = new THREE.Group();
  const tr = new THREE.Mesh(trunkGeo, trunkMat);
  tr.castShadow = true; tr.receiveShadow = true;
  const br = new THREE.Mesh(boughGeo, boughMat);
  br.castShadow = true; br.receiveShadow = true;
  g.add(tr, br);
  g.scale.set(scale, scale, scale);
  g.rotation.y = yaw;
  return g;
}
