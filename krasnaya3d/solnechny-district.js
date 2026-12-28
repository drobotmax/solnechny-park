import * as THREE from './vendor/three-bundle.js';
import { Water, mergeGeometries } from './vendor/three-bundle.js';
import { makeGlowTexture } from './atmosphere.js';
import { ParkStreamLoader } from './park-stream-loader.js';

function makeParkPavilionTex() {
  const w = 256, h = 256;
  const col = document.createElement('canvas'); col.width = w; col.height = h;
  const ctx = col.getContext('2d');
  const em = document.createElement('canvas'); em.width = w; em.height = h;
  const ectx = em.getContext('2d');

  ctx.fillStyle = '#4a4339'; ctx.fillRect(0, 0, w, h);
  ectx.fillStyle = '#000000'; ectx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#363028'; ctx.fillRect(0, h - 42, w, 42);

  for (let c = 0; c < 3; c++) {
    const x = 18 + c * 80;
    ctx.fillStyle = '#221d18'; ctx.fillRect(x - 4, 92, 54, 72);
    if (c !== 1) {
      ctx.fillStyle = '#84643c'; ctx.fillRect(x, 96, 46, 64);
      ectx.fillStyle = '#6c481e'; ectx.fillRect(x, 96, 46, 64);
    } else {
      ctx.fillStyle = '#182028'; ctx.fillRect(x, 96, 46, 64);
    }
  }
  const map = new THREE.CanvasTexture(col); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace;
  const emMap = new THREE.CanvasTexture(em); emMap.wrapS = emMap.wrapT = THREE.RepeatWrapping; emMap.colorSpace = THREE.SRGBColorSpace;
  return { map, emMap };
}

function buildParkPavilions(scene, buildings, wallPBR) {
  const bBoxes = [];
  const wallGeos = [], roofGeos = [];
  for (const b of buildings) {
    if (!b.pts || b.pts.length < 3) continue;
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (const [x, z] of b.pts) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
    bBoxes.push({ minX: minX - 1.0, maxX: maxX + 1.0, minZ: minZ - 1.0, maxZ: maxZ + 1.0 });

    let signed = 0;
    for (let i = 0; i < b.pts.length; i++) {
      const a = b.pts[i], c = b.pts[(i + 1) % b.pts.length];
      signed += a[0] * c[1] - c[0] * a[1];
    }
    const ring = signed > 0 ? [...b.pts].reverse() : b.pts;
    const h = b.h || 4.5;
    const pos = [], norm = [], uv = [];
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], c = ring[(i + 1) % ring.length];
      const dx = c[0] - a[0], dz = c[1] - a[1], len = Math.hypot(dx, dz);
      if (len < 0.2) continue;
      const nx = dz / len, nz = -dx / len;
      const u1 = len / 8.0, v1 = h / 4.5;
      pos.push(a[0], 0, a[1], c[0], 0, c[1], c[0], h, c[1], a[0], 0, a[1], c[0], h, c[1], a[0], h, a[1]);
      for (let k = 0; k < 6; k++) norm.push(nx, 0, nz);
      uv.push(0, 0, u1, 0, u1, v1, 0, 0, u1, v1, 0, v1);
    }
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    wg.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    wg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    wallGeos.push(wg);

    const sh = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z)));
    const rg = new THREE.ShapeGeometry(sh); rg.rotateX(-Math.PI / 2); rg.translate(0, h + 0.02, 0);
    roofGeos.push(rg);
  }
  if (wallGeos.length) {
    const tex = makeParkPavilionTex();
    const m = new THREE.Mesh(mergeGeometries(wallGeos, false), new THREE.MeshStandardMaterial({
      map: tex.map, normalMap: wallPBR.normalMap, roughness: 0.80, metalness: 0.04,
      emissiveMap: tex.emMap, emissive: new THREE.Color(0xffb458), emissiveIntensity: 0.50,
    }));
    m.castShadow = true; m.receiveShadow = true;
    scene.add(m);
  }
  if (roofGeos.length) {
    const rm = new THREE.Mesh(mergeGeometries(roofGeos, false), new THREE.MeshStandardMaterial({ color: 0x262a28, roughness: 0.88 }));
    rm.castShadow = true; rm.receiveShadow = true;
    scene.add(rm);
  }
  return bBoxes;
}

function buildRibbon(pts, width, y, uvScale = 0.14) {
  const pos = [], norm = [], uv = [];
  const half = width * 0.5;
  let dist = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
    if (len < 0.1) continue;
    const nx = (-dz / len) * half, nz = (dx / len) * half;
    const v0 = dist * uvScale, v1 = (dist + len) * uvScale, u1 = width * uvScale;
    pos.push(a[0] - nx, y, a[1] - nz, b[0] - nx, y, b[1] - nz, b[0] + nx, y, b[1] + nz);
    pos.push(a[0] - nx, y, a[1] - nz, b[0] + nx, y, b[1] + nz, a[0] + nx, y, a[1] + nz);
    for (let k = 0; k < 6; k++) norm.push(0, 1, 0);
    uv.push(0, v0, 0, v1, u1, v1, 0, v0, u1, v1, u1, v0);
    dist += len;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

function makeBranchFrondTexture() {
  const s = 256;
  const c = document.createElement('canvas'); c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, s, s);
  let rng = 9413;
  const rand = () => { rng = (rng * 1664525 + 1013904223) >>> 0; return rng / 4294967296; };

  // Central woody twig + side shoots
  ctx.strokeStyle = 'rgba(42, 30, 20, 0.85)';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.92); ctx.quadraticCurveTo(s * 0.48, s * 0.5, s * 0.52, s * 0.12); ctx.stroke();
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    const y = s * (0.25 + i * 0.11);
    const side = i % 2 === 0 ? 1 : -1;
    ctx.beginPath(); ctx.moveTo(s * 0.5, y); ctx.lineTo(s * 0.5 + side * (40 + rand() * 45), y - 24 - rand() * 20); ctx.stroke();
  }

  // Dense realistic painted foliage leaves
  const pal = ['#17321d', '#1f4226', '#28522f', '#132818', '#335a32', '#234729'];
  for (let i = 0; i < 240; i++) {
    const a = rand() * Math.PI * 2;
    const rad = Math.sqrt(rand()) * 106;
    const lx = s * 0.5 + Math.cos(a) * rad;
    const ly = s * 0.48 + Math.sin(a) * rad * 0.92;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rand() * Math.PI * 2);
    ctx.fillStyle = pal[Math.floor(rand() * pal.length)];
    ctx.globalAlpha = 0.86 + rand() * 0.14;
    ctx.beginPath();
    ctx.ellipse(0, 0, 7 + rand() * 8, 3.8 + rand() * 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Instanced high-density branching 3D trees with real bark PBR texture & 18 angled
 * foliage frond clusters per tree, casting real PCFSoftShadowMap shadows in 2 draw calls.
 */
export async function spawnRealTrees(scene, _gltfLoader, coords) {
  if (!coords || !coords.length) return;

  // Build 1 detailed template tree (branching trunk + 18 volumetric frond cards)
  const barkGeos = [];
  const trunk = new THREE.CylinderGeometry(0.14, 0.28, 4.6, 8);
  trunk.translate(0, 2.3, 0);
  barkGeos.push(trunk);

  const frondPos = [], frondNorm = [], frondUv = [];
  const pushFrond = (cx, cy, cz, sz, ry, rx) => {
    const hs = sz * 0.5;
    const cyA = Math.cos(ry), syA = Math.sin(ry), cxA = Math.cos(rx), sxA = Math.sin(rx);
    const pts = [[-hs, -hs], [hs, -hs], [hs, hs], [-hs, hs]].map(([lx, ly]) => {
      const y1 = ly * cxA, z1 = ly * sxA;
      return [cx + lx * cyA + z1 * syA, cy + y1, cz - lx * syA + z1 * cyA];
    });
    frondPos.push(...pts[0], ...pts[1], ...pts[2], ...pts[0], ...pts[2], ...pts[3]);
    for (let k = 0; k < 6; k++) frondNorm.push(0, 1, 0);
    frondUv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  };

  for (let b = 0; b < 6; b++) {
    const ang = (b / 6) * Math.PI * 2 + 0.3;
    const blen = 2.4 + (b % 2) * 0.5;
    const tilt = 0.58 + (b % 3) * 0.08;
    const br = new THREE.CylinderGeometry(0.05, 0.11, blen, 6);
    br.translate(0, blen * 0.5, 0);
    br.rotateZ(tilt); br.rotateY(ang);
    const by = 3.0 + (b % 3) * 0.45;
    br.translate(0, by, 0);
    barkGeos.push(br);

    const tipR = Math.sin(tilt) * blen;
    const tipY = by + Math.cos(tilt) * blen;
    const fx = Math.cos(-ang) * tipR, fz = Math.sin(-ang) * tipR;
    pushFrond(fx, tipY, fz, 3.2, ang, 0.25);
    pushFrond(fx, tipY, fz, 3.2, ang + Math.PI * 0.5, -0.22);
  }
  // Crown canopy volume (6 layered crossed fronds)
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI;
    pushFrond(0, 5.6 + k * 0.35, 0, 3.8, a, 0.18);
    pushFrond(0, 5.6 + k * 0.35, 0, 3.8, a + Math.PI * 0.5, -0.18);
  }

  const barkGeo = mergeGeometries(barkGeos, false);
  const barkTex = new THREE.TextureLoader().load('../park/bark-relief.webp');
  barkTex.wrapS = barkTex.wrapT = THREE.RepeatWrapping;
  const barkMat = new THREE.MeshStandardMaterial({
    color: 0x3b2d22, bumpMap: barkTex, bumpScale: 0.15, roughness: 0.92,
  });

  const frondGeo = new THREE.BufferGeometry();
  frondGeo.setAttribute('position', new THREE.Float32BufferAttribute(frondPos, 3));
  frondGeo.setAttribute('normal', new THREE.Float32BufferAttribute(frondNorm, 3));
  frondGeo.setAttribute('uv', new THREE.Float32BufferAttribute(frondUv, 2));
  const frondMat = new THREE.MeshStandardMaterial({
    map: makeBranchFrondTexture(), alphaTest: 0.32, side: THREE.DoubleSide, roughness: 0.82, metalness: 0.02,
  });

  const barkInst = new THREE.InstancedMesh(barkGeo, barkMat, coords.length);
  const frondInst = new THREE.InstancedMesh(frondGeo, frondMat, coords.length);
  barkInst.castShadow = true; barkInst.receiveShadow = true;
  frondInst.castShadow = true; frondInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  coords.forEach(([x, z, sc], i) => {
    dummy.position.set(x, 0.02, z);
    dummy.rotation.set(0, (i * 2.399) % (Math.PI * 2), 0);
    const s = sc || 1.0;
    dummy.scale.set(s, s * (0.92 + (i % 3) * 0.08), s);
    dummy.updateMatrix();
    barkInst.setMatrixAt(i, dummy.matrix);
    frondInst.setMatrixAt(i, dummy.matrix);
  });
  barkInst.instanceMatrix.needsUpdate = true;
  frondInst.instanceMatrix.needsUpdate = true;
  scene.add(barkInst);
  scene.add(frondInst);
}

export function buildSolnechnyDistrict(scene, data, wallPBR, asphPBR, pavePBR, _gltfLoader) {
  const bBoxes = [];
  const animated = { ferrisWheel: null, ferrisCabins: [], water: null, fountainJets: [], parkStream: null };

  // Stream ALL 905 real detailed Solnechny Island meshes (Veranda, Khutorok, Yesenin, Zoo, rides, 16k trees, furniture!)
  const parkStream = new ParkStreamLoader(scene, wallPBR, { offsetX: 0, offsetZ: 415, radius: 280, concurrency: 10 });
  parkStream.init().then(() => parkStream.update(8.0, 0.0)).catch(() => {});
  animated.parkStream = parkStream;

  const [rx, rz] = data.bounds || [460, 480];

  // 1. REAL Three.js Water shader on Staraya Kuban Lake (animated ripples + real reflections!)
  const waterNormals = new THREE.TextureLoader().load('./assets/waternormals.jpg', t => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
  });
  const waterGeo = new THREE.PlaneGeometry(rx * 2, rz * 2);
  const water = new Water(waterGeo, {
    textureWidth: 512,
    textureHeight: 512,
    waterNormals,
    sunDirection: new THREE.Vector3(0.4, 0.35, 0.85).normalize(),
    sunColor: 0xffc680,
    waterColor: 0x0b2236,
    distortionScale: 1.8,
    fog: scene.fog !== undefined,
  });
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.0;
  scene.add(water);
  animated.water = water;

  // REAL curved Solnechny Island & Staraya Kuban shoreline mask from park/albedo.webp + park/ground.png
  const islandTex = new THREE.TextureLoader().load('./assets/solnechny-island-ground.webp');
  islandTex.colorSpace = THREE.SRGBColorSpace;
  islandTex.anisotropy = 16;
  const islandMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(rx * 2, rz * 2),
    new THREE.MeshStandardMaterial({
      map: islandTex,
      transparent: true,
      alphaTest: 0.35,
      roughness: 0.88,
      metalness: 0.02,
      color: 0xd8dfd8,
    })
  );
  islandMesh.rotation.x = -Math.PI / 2;
  islandMesh.position.y = 0.035;
  islandMesh.receiveShadow = true;
  scene.add(islandMesh);

  // 2. Real OSM roads, park alleys & entrance alley (approach.alley)
  const roadGeos = [], walkGeos = [];
  for (const r of (data.roads || [])) roadGeos.push(buildRibbon(r.pts, r.w, 0.044, 0.14));
  for (const w of (data.walks || [])) walkGeos.push(buildRibbon(w.pts, w.w, 0.048, 0.24));
  const br = data.bridge || { x0: -11.9, z0: -112.8, x1: 7.9, z1: -17.9 };
  if (data.alley && data.alley.length >= 2) {
    walkGeos.push(buildRibbon([[br.x1, br.z1], ...data.alley], 7.8, 0.052, 0.22));
  }
  if (roadGeos.length) {
    const rm = new THREE.Mesh(mergeGeometries(roadGeos, false), new THREE.MeshStandardMaterial({
      map: asphPBR.map, normalMap: asphPBR.normalMap, roughnessMap: asphPBR.roughnessMap,
      roughness: 0.32, metalness: 0.14, color: 0x3b424c,
    }));
    rm.receiveShadow = true;
    scene.add(rm);
  }
  if (walkGeos.length) {
    const wm = new THREE.Mesh(mergeGeometries(walkGeos, false), new THREE.MeshStandardMaterial({
      map: pavePBR.map, normalMap: pavePBR.normalMap, roughnessMap: pavePBR.roughnessMap,
      roughness: 0.42, metalness: 0.05, color: 0x989084,
    }));
    wm.receiveShadow = true;
    scene.add(wm);
  }

  // 3. Real Krasnodar Solnechny Island Entrance Bridge (wet PBR asphalt + open cast-iron railings + warm lamps)
  const bx = (br.x0 + br.x1) * 0.5, bz = (br.z0 + br.z1) * 0.5;
  const bdx = br.x1 - br.x0, bdz = br.z1 - br.z0;
  const bLen = Math.hypot(bdx, bdz);
  const bYaw = Math.atan2(bdx, bdz);

  const bridgeG = new THREE.Group();
  bridgeG.position.set(bx, 0, bz);
  bridgeG.rotation.y = bYaw;

  const graniteMat = new THREE.MeshStandardMaterial({ map: wallPBR.map, normalMap: wallPBR.normalMap, color: 0x7c766e, roughness: 0.62 });
  const railDark = new THREE.MeshStandardMaterial({ color: 0x222830, roughness: 0.46, metalness: 0.65 });
  const warmLed = new THREE.MeshBasicMaterial({ color: 0xffd280 });
  const haloTex = makeGlowTexture('rgba(255, 220, 152, 0.55)', 'rgba(255, 170, 78, 0.15)');
  const haloMat = new THREE.SpriteMaterial({
    map: haloTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.58,
  });

  const deckMap = asphPBR.map.clone(); deckMap.needsUpdate = true; deckMap.repeat.set(3, 24);
  const deckNor = asphPBR.normalMap.clone(); deckNor.needsUpdate = true; deckNor.repeat.set(3, 24);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.42, bLen + 6), new THREE.MeshStandardMaterial({
    map: deckMap, normalMap: deckNor, color: 0x353b45, roughness: 0.36, metalness: 0.12, envMapIntensity: 0.25,
  }));
  deck.position.y = 0.22; deck.receiveShadow = true; deck.castShadow = true;
  bridgeG.add(deck);

  [-4.5, 4.5].forEach(sx => {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.48, bLen + 6), graniteMat);
    sw.position.set(sx, 0.26, 0); sw.receiveShadow = true; bridgeG.add(sw);
    const rx = sx + (sx > 0 ? 0.95 : -0.95);
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.08, bLen + 4), railDark);
    topBar.position.set(rx, 1.30, 0); topBar.castShadow = true; bridgeG.add(topBar);
    const midBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, bLen + 4), railDark);
    midBar.position.set(rx, 0.86, 0); bridgeG.add(midBar);
    for (let z = -bLen * 0.48; z <= bLen * 0.48; z += 3.0) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.86, 0.08), railDark);
      st.position.set(rx, 0.88, z); st.castShadow = true; bridgeG.add(st);
    }
  });

  for (let z = -bLen * 0.34; z <= bLen * 0.34; z += bLen * 0.34) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(10.6, 1.4, 1.3), graniteMat);
    pier.position.set(0, -0.45, z); bridgeG.add(pier);
  }

  for (let z = -bLen * 0.44; z <= bLen * 0.44; z += 16) {
    [-5.0, 5.0].forEach(px => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, 4.5, 7), railDark);
      post.position.set(px, 2.55, z); post.castShadow = true; bridgeG.add(post);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), warmLed);
      bulb.position.set(px, 4.85, z); bridgeG.add(bulb);
      const sp = new THREE.Sprite(haloMat);
      sp.position.set(px, 4.85, z); sp.scale.set(2.4, 2.4, 1); bridgeG.add(sp);
    });
  }
  scene.add(bridgeG);

  // Warm lanterns lining the real main alley into the park
  if (data.alley && data.alley.length >= 2) {
    for (let i = 0; i < data.alley.length; i++) {
      const [ax, az] = data.alley[i];
      [-5.2, 5.2].forEach(ox => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 4.2, 7), railDark);
        post.position.set(ax + ox, 2.1, az); post.castShadow = true; scene.add(post);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), warmLed);
        bulb.position.set(ax + ox, 4.25, az); scene.add(bulb);
        const sp = new THREE.Sprite(haloMat);
        sp.position.set(ax + ox, 4.25, az); sp.scale.set(2.4, 2.4, 1); scene.add(sp);
      });
    }
  }

  // 4. Real Entrance Fountain
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x2682b8, emissive: new THREE.Color(0x186694), emissiveIntensity: 0.70, roughness: 0.08,
  });
  for (const [fx, fz] of (data.landmarks?.fountains || [])) {
    const fg = new THREE.Group();
    fg.position.set(fx, 0.08, fz);
    fg.add(new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.5, 0.65, 24), graniteMat));
    const w = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 2.9, 0.08, 24), waterMat);
    w.position.y = 0.32; fg.add(w);
    const jetN = 48, jGeo = new THREE.BufferGeometry();
    jGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(jetN * 3), 3));
    fg.add(new THREE.Points(jGeo, new THREE.PointsMaterial({
      color: 0xc8eeff, size: 0.22, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false,
    })));
    animated.fountainJets.push({ geo: jGeo, n: jetN });
    scene.add(fg);
  }

  // 5. Real Solnechny Island 20-Gondola Ferris Wheel
  const wh = data.landmarks?.wheel || { x: -58.3, z: 154.6, d: 32 };
  const radius = (wh.d || 32) * 0.5;
  const hubY = radius + 3.0;
  const wheelRoot = new THREE.Group();
  wheelRoot.position.set(wh.x, 0, wh.z);
  wheelRoot.rotation.y = -0.087;

  const steelMat = new THREE.MeshStandardMaterial({ color: 0xc8ccc6, roughness: 0.38, metalness: 0.58 });
  [-2.2, 2.2].forEach(z => {
    [-1, 1].forEach(side => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, hubY + 1.5, 8), steelMat);
      leg.position.set(side * 5.0, hubY * 0.5, z);
      leg.rotation.z = side * 0.26;
      wheelRoot.add(leg);
    });
  });

  const rotor = new THREE.Group();
  rotor.position.set(0, hubY, 0);
  const rimLit = new THREE.MeshStandardMaterial({
    color: 0xe6e8e0, emissive: new THREE.Color(0xffd280), emissiveIntensity: 0.45, roughness: 0.3,
  });
  [-1.22, 1.22].forEach(z => {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.16, 10, 48), rimLit);
    rim.position.z = z; rotor.add(rim);
  });

  const cabColors = [0xb22e2e, 0x2a4b9e, 0x26825a, 0xcfab2e].map(hex => new THREE.MeshStandardMaterial({
    color: hex, emissive: new THREE.Color(hex), emissiveIntensity: 0.32, roughness: 0.45,
  }));
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, radius * 2, 6), steelMat);
    spoke.rotation.z = a; rotor.add(spoke);

    const cab = new THREE.Group();
    cab.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.42, 10), cabColors[i % 4]);
    roof.position.y = 0.25; cab.add(roof);
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.85, 0.95, 10), cabColors[i % 4]);
    basket.position.y = -1.15; cab.add(basket);
    rotor.add(cab);
    animated.ferrisCabins.push(cab);
  }
  wheelRoot.add(rotor);
  scene.add(wheelRoot);
  animated.ferrisWheel = rotor;

  // Real detailed trees, venues, rides and street furniture now stream directly from park/stream-manifest.json via ParkStreamLoader!
  return { bBoxes, animated };
}
