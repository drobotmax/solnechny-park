import * as THREE from './vendor/three-bundle.js';
import { mergeGeometries } from './vendor/three-bundle.js';

function makeFoliageTexture() {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, s, s);

  let rng = 4219;
  const rand = () => { rng = (rng * 1664525 + 1013904223) >>> 0; return rng / 4294967296; };

  // Delicate dark twigs radiating from center
  ctx.strokeStyle = 'rgba(34, 24, 18, 0.78)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + rand() * 0.4;
    const r = 65 + rand() * 42;
    ctx.beginPath();
    ctx.moveTo(s * 0.5, s * 0.5);
    ctx.lineTo(s * 0.5 + Math.cos(a) * r, s * 0.5 + Math.sin(a) * r);
    ctx.stroke();
  }

  // Soft cluster of organic painted leaves (deep night greens + subtle warm autumn tips)
  const palette = ['#162c1c', '#1e3c24', '#264a2c', '#122418', '#334d28', '#424c24'];
  for (let i = 0; i < 190; i++) {
    const a = rand() * Math.PI * 2;
    const rad = Math.sqrt(rand()) * 102;
    const lx = s * 0.5 + Math.cos(a) * rad;
    const ly = s * 0.5 + Math.sin(a) * rad;
    const lw = 11 + rand() * 14;
    const lh = 6 + rand() * 8;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rand() * Math.PI * 2);
    ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
    ctx.globalAlpha = 0.78 + rand() * 0.22;
    ctx.beginPath();
    ctx.ellipse(0, 0, lw * 0.5, lh * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function addOrganicTree(x, z, scale, seed, trunkGeos, leafPos, leafNorm, leafUv) {
  let s = seed * 7919 + 104729;
  const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

  const h = (3.6 + rand() * 1.4) * scale;
  const trunk = new THREE.CylinderGeometry(0.10 * scale, 0.22 * scale, h, 8);
  trunk.translate(x, h * 0.5, z);
  trunkGeos.push(trunk);

  const pushCard = (cx, cy, cz, size, rotY, tiltX) => {
    const hs = size * 0.5;
    const cyA = Math.cos(rotY), syA = Math.sin(rotY);
    const cxA = Math.cos(tiltX), sxA = Math.sin(tiltX);
    const local = [[-hs, -hs], [hs, -hs], [hs, hs], [-hs, hs]];
    const pts = local.map(([lx, ly]) => {
      const y1 = ly * cxA;
      const z1 = ly * sxA;
      return [
        cx + lx * cyA + z1 * syA,
        cy + y1,
        cz - lx * syA + z1 * cyA,
      ];
    });
    leafPos.push(...pts[0], ...pts[1], ...pts[2], ...pts[0], ...pts[2], ...pts[3]);
    for (let k = 0; k < 6; k++) leafNorm.push(0, 1, 0);
    leafUv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  };

  const branches = 5;
  for (let b = 0; b < branches; b++) {
    const ang = (b / branches) * Math.PI * 2 + rand() * 0.55;
    const blen = (1.7 + rand() * 0.6) * scale;
    const tilt = 0.50 + rand() * 0.25;
    const br = new THREE.CylinderGeometry(0.035 * scale, 0.085 * scale, blen, 6);
    br.translate(0, blen * 0.5, 0);
    br.rotateZ(tilt);
    br.rotateY(ang);
    const by = h * (0.62 + rand() * 0.24);
    br.translate(x, by, z);
    trunkGeos.push(br);

    const tipR = Math.sin(tilt) * blen;
    const tipY = by + Math.cos(tilt) * blen;
    const fx = x + Math.cos(-ang) * tipR;
    const fz = z + Math.sin(-ang) * tipR;
    const cardSz = (2.6 + rand() * 0.8) * scale;
    // Crossed organic foliage cards (soft silhouette from every angle)
    pushCard(fx, tipY, fz, cardSz, ang, 0.22);
    pushCard(fx, tipY, fz, cardSz, ang + Math.PI * 0.5, -0.18);
  }

  // Crown canopy cards
  const crownSz = (3.1 + rand() * 0.6) * scale;
  pushCard(x, h + 0.7 * scale, z, crownSz, rand() * Math.PI, 0.15);
  pushCard(x, h + 0.7 * scale, z, crownSz, rand() * Math.PI + Math.PI * 0.5, -0.15);
}

export function buildBoulevardTreesAndBenches(scene, osmParks = []) {
  const trunkGeos = [];
  const leafPos = [], leafNorm = [], leafUv = [];
  const woodGeos = [];
  const ironGeos = [];

  const axCos = Math.cos(0.23), axSin = Math.sin(0.23);
  let seed = 1;

  // 1. Organic branching trees + classical benches along the 16m Alexandrovsky Boulevard
  for (let s = -320; s <= 320; s += 24) {
    if (Math.abs(s) < 22) continue;
    const cx = -s * axSin, cz = s * axCos;

    [-10.2, 10.2].forEach(lat => {
      const tx = cx + lat * axCos, tz = cz + lat * axSin;
      addOrganicTree(tx, tz, 1.05 + (seed % 3) * 0.10, seed++, trunkGeos, leafPos, leafNorm, leafUv);
    });

    if (Math.abs(s) % 48 === 0) {
      [-6.2, 6.2].forEach(lat => {
        const bx = cx + lat * axCos, bz = cz + lat * axSin;
        const rotY = -0.23 + (lat > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
        const seat = new THREE.BoxGeometry(2.1, 0.08, 0.50);
        seat.rotateY(rotY); seat.translate(bx, 0.50, bz);
        woodGeos.push(seat);
        const back = new THREE.BoxGeometry(2.1, 0.42, 0.07);
        back.translate(0, 0.24, -0.22);
        back.rotateY(rotY); back.translate(bx, 0.50, bz);
        woodGeos.push(back);
        [-0.85, 0.85].forEach(lx => {
          const leg = new THREE.BoxGeometry(0.08, 0.50, 0.46);
          leg.translate(lx, 0.25, 0);
          leg.rotateY(rotY); leg.translate(bx, 0, bz);
          ironGeos.push(leg);
        });
      });
    }
  }

  // 2. Park trees inside real OSM park polygons
  for (const pts of osmParks) {
    if (!pts || pts.length < 3) continue;
    let cx = 0, cz = 0;
    for (const [x, z] of pts) { cx += x; cz += z; }
    cx /= pts.length; cz /= pts.length;
    if (Math.abs(cx) > 340 || Math.abs(cz) > 520 || Math.hypot(cx, cz) < 24) continue;
    addOrganicTree(cx, cz, 1.15, seed++, trunkGeos, leafPos, leafNorm, leafUv);
  }

  if (trunkGeos.length) {
    scene.add(new THREE.Mesh(
      mergeGeometries(trunkGeos, false),
      new THREE.MeshStandardMaterial({ color: 0x352920, roughness: 0.90 })
    ));
  }
  if (leafPos.length) {
    const leafGeo = new THREE.BufferGeometry();
    leafGeo.setAttribute('position', new THREE.Float32BufferAttribute(leafPos, 3));
    leafGeo.setAttribute('normal', new THREE.Float32BufferAttribute(leafNorm, 3));
    leafGeo.setAttribute('uv', new THREE.Float32BufferAttribute(leafUv, 2));
    scene.add(new THREE.Mesh(leafGeo, new THREE.MeshStandardMaterial({
      map: makeFoliageTexture(),
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      roughness: 0.82,
      metalness: 0.02,
    })));
  }
  if (woodGeos.length) {
    scene.add(new THREE.Mesh(
      mergeGeometries(woodGeos, false),
      new THREE.MeshStandardMaterial({ color: 0x724b2e, roughness: 0.72 })
    ));
  }
  if (ironGeos.length) {
    scene.add(new THREE.Mesh(
      mergeGeometries(ironGeos, false),
      new THREE.MeshStandardMaterial({ color: 0x1e242b, roughness: 0.45, metalness: 0.70 })
    ));
  }
}

const PED_TINTS = [0x38465a, 0x6e322e, 0x3b4a38, 0x7c6248, 0x2e323c, 0x563c58, 0x4a5868];

/**
 * Real rigged GLB pedestrians (CesiumMan.glb) with skeletal walk animation
 * strolling along the wide Alexandrovsky Boulevard sidewalk & Arch plaza.
 */
export async function spawnGlbPedestrians(scene, gltfLoader) {
  const buf = await fetch('./assets/pedestrian.glb').then(r => r.arrayBuffer());
  const axCos = Math.cos(0.23), axSin = Math.sin(0.23);

  // Strolling lanes on the wide Alexandrovsky Boulevard sidewalk
  const specs = [
    { lat:  4.2, s: -28, dir:  1, sp: 1.25 },
    { lat:  5.0, s: -12, dir: -1, sp: 1.18 },
    { lat:  3.2, s:  14, dir:  1, sp: 1.32 },
    { lat:  5.4, s:  36, dir: -1, sp: 1.20 },
    { lat:  1.8, s: -52, dir:  1, sp: 1.28 },
    { lat: -3.4, s: -38, dir: -1, sp: 1.22 },
    { lat: -4.8, s:  -8, dir:  1, sp: 1.30 },
    { lat: -2.6, s:  24, dir: -1, sp: 1.15 },
    { lat:  4.6, s: -78, dir:  1, sp: 1.24 },
    { lat: -4.2, s: -68, dir: -1, sp: 1.26 },
    { lat:  3.8, s:  64, dir:  1, sp: 1.18 },
    { lat: -3.8, s:  56, dir: -1, sp: 1.28 },
    { lat: 12.2, s: -18, dir:  1, sp: 1.22 },
    { lat: 12.6, s:  22, dir: -1, sp: 1.16 },
    { lat: 12.0, s: -54, dir:  1, sp: 1.30 },
    { lat: -12.0, s: 10, dir: -1, sp: 1.20 },
  ];

  const peds = [];
  for (let i = 0; i < specs.length; i++) {
    const sp = specs[i];
    const gltf = await new Promise((res, rej) => gltfLoader.parse(buf.slice(0), '', res, rej));
    const root = gltf.scene;
    const scale = 1.0 + (i % 3 - 1) * 0.045;
    root.scale.setScalar(scale);

    // Natural night-lit clothing material (avoid ghostly bright HDRI reflection)
    const tint = new THREE.Color(PED_TINTS[i % PED_TINTS.length]);
    root.traverse(obj => {
      if (obj.isMesh && obj.material) {
        obj.material = obj.material.clone();
        if (obj.material.color) obj.material.color.multiply(tint);
        if ('roughness' in obj.material) obj.material.roughness = 0.88;
        if ('metalness' in obj.material) obj.material.metalness = 0.02;
        if ('envMapIntensity' in obj.material) obj.material.envMapIntensity = 0.32;
      }
    });

    const mixer = new THREE.AnimationMixer(root);
    if (gltf.animations && gltf.animations.length) {
      const action = mixer.clipAction(gltf.animations[0]);
      action.timeScale = sp.sp / 1.2;
      action.play();
      mixer.setTime((i * 0.37) % 1.2);
    }

    const x = -sp.s * axSin + sp.lat * axCos;
    const z = sp.s * axCos + sp.lat * axSin;
    root.position.set(x, 0.06, z);
    root.rotation.y = sp.dir > 0 ? -0.23 : (-0.23 + Math.PI);
    scene.add(root);

    peds.push({
      root, mixer, lat: sp.lat, s: sp.s, dir: sp.dir, sp: sp.sp, axCos, axSin,
    });
  }
  return peds;
}

export function updateGlbPedestrians(peds, dt) {
  for (const p of peds) {
    p.s += p.dir * p.sp * dt;
    if (p.s > 130) { p.s = 130; p.dir = -1; }
    else if (p.s < -130) { p.s = -130; p.dir = 1; }
    p.root.position.set(
      -p.s * p.axSin + p.lat * p.axCos,
      0.06,
      p.s * p.axCos + p.lat * p.axSin
    );
    p.root.rotation.y = p.dir > 0 ? -0.23 : (-0.23 + Math.PI);
    p.mixer.update(dt);
  }
}
