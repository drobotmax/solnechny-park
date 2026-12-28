import * as THREE from './vendor/three-bundle.js';
import { mergeGeometries } from './vendor/three-bundle.js';
import { makeGlowTexture } from './atmosphere.js';

function makeFoliageTex() {
  const s = 256;
  const c = document.createElement('canvas'); c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  let rng = 8821;
  const rand = () => { rng = (rng * 1664525 + 1013904223) >>> 0; return rng / 4294967296; };
  const pal = ['#142c1c', '#1c3e26', '#264d2e', '#102418', '#2f522a', '#183320'];
  for (let i = 0; i < 210; i++) {
    const a = rand() * Math.PI * 2, rad = Math.sqrt(rand()) * 104;
    ctx.save();
    ctx.translate(s / 2 + Math.cos(a) * rad, s / 2 + Math.sin(a) * rad);
    ctx.rotate(rand() * Math.PI * 2);
    ctx.fillStyle = pal[Math.floor(rand() * pal.length)];
    ctx.globalAlpha = 0.82 + rand() * 0.18;
    ctx.beginPath(); ctx.ellipse(0, 0, 6 + rand() * 8, 3.5 + rand() * 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeParkPavilionTex() {
  const w = 256, h = 256;
  const col = document.createElement('canvas'); col.width = w; col.height = h;
  const ctx = col.getContext('2d');
  const em = document.createElement('canvas'); em.width = w; em.height = h;
  const ectx = em.getContext('2d');

  ctx.fillStyle = '#474036'; ctx.fillRect(0, 0, w, h);
  ectx.fillStyle = '#000000'; ectx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#342e27'; ctx.fillRect(0, h - 42, w, 42);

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
    scene.add(new THREE.Mesh(mergeGeometries(wallGeos, false), new THREE.MeshStandardMaterial({
      map: tex.map, normalMap: wallPBR.normalMap, roughness: 0.80, metalness: 0.04,
      emissiveMap: tex.emMap, emissive: new THREE.Color(0xffb458), emissiveIntensity: 0.55,
    })));
  }
  if (roofGeos.length) {
    scene.add(new THREE.Mesh(mergeGeometries(roofGeos, false), new THREE.MeshStandardMaterial({ color: 0x242826, roughness: 0.88 })));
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

function buildParkRides(scene, rides = []) {
  const spinMeshes = [];
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xc2c8d0, roughness: 0.38, metalness: 0.62 });
  const accentMats = [0xd64838, 0x3268b8, 0xdba632, 0x2e8c68, 0x9c48a8].map(hex =>
    new THREE.MeshStandardMaterial({ color: hex, emissive: new THREE.Color(hex), emissiveIntensity: 0.42, roughness: 0.42 })
  );
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe09a });

  rides.forEach((r, idx) => {
    const name = (r.name || '').toLowerCase();
    const g = new THREE.Group();
    g.position.set(r.x, 0.04, r.z);
    const accent = accentMats[idx % accentMats.length];

    if (r.kind === 'coaster' || name.includes('американ')) {
      // Illuminated undulating roller coaster frame
      const pts = [];
      for (let i = 0; i <= 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * r.r * 0.78, 2.2 + Math.abs(Math.sin(a * 2)) * 5.8, Math.sin(a) * r.r * 0.48));
      }
      const curve = new THREE.CatmullRomCurve3(pts, true);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.16, 6, true), accent));
      for (let i = 0; i < 8; i++) {
        const pt = pts[i * 2];
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.14, pt.y, 6), steelMat);
        col.position.set(pt.x, pt.y * 0.5, pt.z); g.add(col);
      }
    } else if (name.includes('автодром')) {
      // Lit open-sided bumper-car pavilion
      const w = Math.min(20, r.r * 1.4), d = Math.min(14, r.r * 1.0);
      const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.25, d), steelMat);
      floor.position.y = 0.12; g.add(floor);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.65, d + 0.6), accent);
      roof.position.y = 4.2; g.add(roof);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.7, 0.12, d + 0.7), bulbMat);
      trim.position.y = 3.9; g.add(trim);
      [-w * 0.46, w * 0.46].forEach(px => [-d * 0.44, d * 0.44].forEach(pz => {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 4.0, 7), steelMat);
        p.position.set(px, 2.0, pz); g.add(p);
      }));
    } else {
      // Festive spinning park carousel / swing ride
      const rad = Math.max(3.5, Math.min(9.5, r.r * 0.75));
      const base = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad + 0.3, 0.35, 18), steelMat);
      base.position.y = 0.17; g.add(base);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.45, 4.6, 10), accent);
      mast.position.y = 2.3; g.add(mast);

      const spinner = new THREE.Group();
      spinner.position.y = 4.4;
      const canopy = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.96, 1.8, 16), accent);
      canopy.position.y = 0.9; spinner.add(canopy);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(rad * 0.92, 0.08, 6, 24), bulbMat);
      ring.rotation.x = Math.PI / 2; spinner.add(ring);
      g.add(spinner);
      spinMeshes.push(spinner);
    }
    scene.add(g);
  });
  return spinMeshes;
}

export function buildSolnechnyDistrict(scene, data, wallPBR, asphPBR, pavePBR) {
  const bBoxes = buildParkPavilions(scene, data.buildings || [], wallPBR);
  const animated = { ferrisWheel: null, ferrisCabins: [], spinRides: [], fountainJets: [] };

  const [rx, rz] = data.bounds || [460, 480];

  // 1. Calm dark Staraya Kuban water over planar Reflector (BasicMaterial avoids white specular washout!)
  const waterTint = new THREE.Mesh(
    new THREE.PlaneGeometry(rx * 2, rz * 2),
    new THREE.MeshBasicMaterial({
      color: 0x061322, transparent: true, opacity: 0.76,
    })
  );
  waterTint.rotation.x = -Math.PI / 2;
  waterTint.position.y = 0.012;
  scene.add(waterTint);

  // REAL curved Solnechny Island & Staraya Kuban shoreline mask from park/albedo.webp + park/ground.png!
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
    })
  );
  islandMesh.rotation.x = -Math.PI / 2;
  islandMesh.position.y = 0.025;
  scene.add(islandMesh);

  // 2. Real OSM roads, park alleys & the REAL entrance alley (approach.alley)
  const roadGeos = [], walkGeos = [];
  for (const r of (data.roads || [])) roadGeos.push(buildRibbon(r.pts, r.w, 0.036, 0.14));
  for (const w of (data.walks || [])) walkGeos.push(buildRibbon(w.pts, w.w, 0.042, 0.24));
  const br = data.bridge || { x0: -11.9, z0: -112.8, x1: 7.9, z1: -17.9 };
  if (data.alley && data.alley.length >= 2) {
    walkGeos.push(buildRibbon([[br.x1, br.z1], ...data.alley], 7.8, 0.046, 0.22));
  }
  if (roadGeos.length) {
    scene.add(new THREE.Mesh(mergeGeometries(roadGeos, false), new THREE.MeshStandardMaterial({
      map: asphPBR.map, normalMap: asphPBR.normalMap, roughnessMap: asphPBR.roughnessMap,
      roughness: 0.30, metalness: 0.14, color: 0x363d46, transparent: true, opacity: 0.82,
    })));
  }
  if (walkGeos.length) {
    scene.add(new THREE.Mesh(mergeGeometries(walkGeos, false), new THREE.MeshStandardMaterial({
      map: pavePBR.map, normalMap: pavePBR.normalMap, roughnessMap: pavePBR.roughnessMap,
      roughness: 0.42, metalness: 0.05, color: 0x948c80,
    })));
  }

  // 3. Realistic Krasnodar Solnechny Island Entrance Bridge (low concrete + cast-iron railings)
  const bx = (br.x0 + br.x1) * 0.5, bz = (br.z0 + br.z1) * 0.5;
  const bdx = br.x1 - br.x0, bdz = br.z1 - br.z0;
  const bLen = Math.hypot(bdx, bdz);
  const bYaw = Math.atan2(bdx, bdz);

  const bridgeG = new THREE.Group();
  bridgeG.position.set(bx, 0, bz);
  bridgeG.rotation.y = bYaw;

  const graniteMat = new THREE.MeshStandardMaterial({ map: wallPBR.map, normalMap: wallPBR.normalMap, color: 0x747068, roughness: 0.65 });
  const railDark = new THREE.MeshStandardMaterial({ color: 0x222830, roughness: 0.46, metalness: 0.65 });
  const warmLed = new THREE.MeshBasicMaterial({ color: 0xffd280 });
  const haloTex = makeGlowTexture('rgba(255, 220, 152, 0.52)', 'rgba(255, 170, 78, 0.14)');
  const haloMat = new THREE.SpriteMaterial({
    map: haloTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55,
  });

  const deckMap = asphPBR.map.clone(); deckMap.needsUpdate = true; deckMap.repeat.set(3, 24);
  const deckNor = asphPBR.normalMap.clone(); deckNor.needsUpdate = true; deckNor.repeat.set(3, 24);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.40, bLen + 6), new THREE.MeshStandardMaterial({
    map: deckMap, normalMap: deckNor, color: 0x2e343d, roughness: 0.42, metalness: 0.08, envMapIntensity: 0.22,
  }));
  deck.position.y = 0.22; bridgeG.add(deck);

  [-4.5, 4.5].forEach(sx => {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.46, bLen + 6), graniteMat);
    sw.position.set(sx, 0.26, 0); bridgeG.add(sw);
    const rx = sx + (sx > 0 ? 0.95 : -0.95);
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.08, bLen + 4), railDark);
    topBar.position.set(rx, 1.30, 0); bridgeG.add(topBar);
    const midBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, bLen + 4), railDark);
    midBar.position.set(rx, 0.86, 0); bridgeG.add(midBar);
    for (let z = -bLen * 0.48; z <= bLen * 0.48; z += 3.0) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.86, 0.08), railDark);
      st.position.set(rx, 0.88, z); bridgeG.add(st);
    }
  });

  for (let z = -bLen * 0.34; z <= bLen * 0.34; z += bLen * 0.34) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(10.6, 1.4, 1.3), graniteMat);
    pier.position.set(0, -0.45, z); bridgeG.add(pier);
  }

  for (let z = -bLen * 0.44; z <= bLen * 0.44; z += 16) {
    [-5.0, 5.0].forEach(px => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, 4.5, 7), railDark);
      post.position.set(px, 2.55, z); bridgeG.add(post);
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
        post.position.set(ax + ox, 2.1, az); scene.add(post);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), warmLed);
        bulb.position.set(ax + ox, 4.25, az); scene.add(bulb);
        const sp = new THREE.Sprite(haloMat);
        sp.position.set(ax + ox, 4.25, az); sp.scale.set(2.4, 2.4, 1); scene.add(sp);
      });
    }
  }

  // 4. Real Entrance Fountain (NO fake welcome arch or round pancake plaza!)
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x2682b8, emissive: new THREE.Color(0x186694), emissiveIntensity: 0.75, roughness: 0.08,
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

  // 5. Real Solnechny Island 20-Gondola Ferris Wheel + 47 Illuminated Park Rides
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
    color: 0xe6e8e0, emissive: new THREE.Color(0xffd280), emissiveIntensity: 0.50, roughness: 0.3,
  });
  [-1.22, 1.22].forEach(z => {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.16, 10, 48), rimLit);
    rim.position.z = z; rotor.add(rim);
  });

  const cabColors = [0xb22e2e, 0x2a4b9e, 0x26825a, 0xcfab2e].map(hex => new THREE.MeshStandardMaterial({
    color: hex, emissive: new THREE.Color(hex), emissiveIntensity: 0.35, roughness: 0.45,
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

  animated.spinRides = buildParkRides(scene, data.rides || []);

  // 6. 380 Real Organic Park Trees (exact real coordinates from park.json!)
  const trunkGeos = [], leafPos = [], leafNorm = [], leafUv = [];
  const pushCard = (cx, cy, cz, sz, rotY) => {
    const hs = sz * 0.5, c = Math.cos(rotY), s = Math.sin(rotY);
    const p0 = [cx - hs * c, cy - hs, cz + hs * s];
    const p1 = [cx + hs * c, cy - hs, cz - hs * s];
    const p2 = [cx + hs * c, cy + hs, cz - hs * s];
    const p3 = [cx - hs * c, cy + hs, cz + hs * s];
    leafPos.push(...p0, ...p1, ...p2, ...p0, ...p2, ...p3);
    for (let k = 0; k < 6; k++) leafNorm.push(0, 1, 0);
    leafUv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  };
  (data.trees || []).forEach(([tx, tz, sc], idx) => {
    const h = 4.6 * sc;
    const tr = new THREE.CylinderGeometry(0.13 * sc, 0.25 * sc, h, 6);
    tr.translate(tx, h * 0.5, tz);
    trunkGeos.push(tr);
    const sz = 5.6 * sc;
    const a = (idx * 1.17) % Math.PI;
    pushCard(tx, h + 1.2 * sc, tz, sz, a);
    pushCard(tx, h + 1.2 * sc, tz, sz, a + Math.PI * 0.5);
  });
  if (trunkGeos.length) {
    scene.add(new THREE.Mesh(mergeGeometries(trunkGeos, false), new THREE.MeshStandardMaterial({ color: 0x33271e, roughness: 0.92 })));
  }
  if (leafPos.length) {
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(leafPos, 3));
    lg.setAttribute('normal', new THREE.Float32BufferAttribute(leafNorm, 3));
    lg.setAttribute('uv', new THREE.Float32BufferAttribute(leafUv, 2));
    scene.add(new THREE.Mesh(lg, new THREE.MeshStandardMaterial({
      map: makeFoliageTex(), alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.84,
    })));
  }

  return { bBoxes, animated };
}

const PARK_PED_TINTS = [0x38465a, 0x6e322e, 0x3b4a38, 0x7c6248, 0x2e323c, 0x563c58];

/** Real rigged 3D pedestrians strolling across the Solnechny Island bridge & main entrance alley */
export async function spawnParkPedestrians(scene, gltfLoader, data) {
  const buf = await fetch('./assets/pedestrian.glb').then(r => r.arrayBuffer());
  const br = data.bridge || { x0: -11.9, z0: -112.8, x1: 7.9, z1: -17.9 };
  const dx = br.x1 - br.x0, dz = br.z1 - br.z0;
  const len = Math.hypot(dx, dz);
  const ux = dx / len, uz = dz / len;
  const nx = -uz, nz = ux;

  // Two bridge sidewalks + main alley into the park
  const paths = [
    [[br.x0 + nx * 4.4, br.z0 + nz * 4.4], [br.x1 + nx * 4.4, br.z1 + nz * 4.4]],
    [[br.x0 - nx * 4.4, br.z0 - nz * 4.4], [br.x1 - nx * 4.4, br.z1 - nz * 4.4]],
  ];
  if (data.alley && data.alley.length >= 2) {
    paths.push([[br.x1, br.z1], ...data.alley]);
  }

  const peds = [];
  for (let i = 0; i < 12; i++) {
    const pts = paths[i % paths.length];
    let pLen = 0;
    for (let k = 0; k < pts.length - 1; k++) pLen += Math.hypot(pts[k + 1][0] - pts[k][0], pts[k + 1][1] - pts[k][1]);
    const gltf = await new Promise((res, rej) => gltfLoader.parse(buf.slice(0), '', res, rej));
    const root = gltf.scene;
    const tint = new THREE.Color(PARK_PED_TINTS[i % PARK_PED_TINTS.length]);
    root.traverse(obj => {
      if (obj.isMesh && obj.material) {
        obj.material = obj.material.clone();
        if (obj.material.color) obj.material.color.multiply(tint);
        if ('roughness' in obj.material) obj.material.roughness = 0.88;
        if ('metalness' in obj.material) obj.material.metalness = 0.02;
        if ('envMapIntensity' in obj.material) obj.material.envMapIntensity = 0.30;
      }
    });
    const mixer = new THREE.AnimationMixer(root);
    if (gltf.animations?.length) {
      const act = mixer.clipAction(gltf.animations[0]);
      act.play();
      mixer.setTime((i * 0.41) % 1.2);
    }
    scene.add(root);
    peds.push({
      root, mixer, pts, len: pLen, dist: ((i * 19 + 12) % Math.max(10, pLen)),
      dir: i % 2 === 0 ? 1 : -1, sp: 1.15 + (i % 3) * 0.14, y: (i % paths.length) < 2 ? 0.50 : 0.06,
    });
  }
  return peds;
}

export function updateParkPedestrians(peds, dt) {
  for (const p of peds) {
    p.dist += p.dir * p.sp * dt;
    if (p.dist >= p.len) { p.dist = p.len; p.dir = -1; }
    else if (p.dist <= 0) { p.dist = 0; p.dir = 1; }
    let acc = 0;
    for (let i = 0; i < p.pts.length - 1; i++) {
      const a = p.pts[i], b = p.pts[i + 1];
      const dx = b[0] - a[0], dz = b[1] - a[1], seg = Math.hypot(dx, dz);
      if (acc + seg >= p.dist || i === p.pts.length - 2) {
        const u = seg > 0.01 ? Math.max(0, Math.min(1, (p.dist - acc) / seg)) : 0;
        p.root.position.set(a[0] + dx * u, p.y, a[1] + dz * u);
        p.root.rotation.y = Math.atan2(dx * p.dir, dz * p.dir);
        break;
      }
      acc += seg;
    }
    p.mixer.update(dt);
  }
}
