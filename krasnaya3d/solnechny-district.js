import * as THREE from './vendor/three-bundle.js';
import { mergeGeometries } from './vendor/three-bundle.js';
import { makeGlowTexture } from './atmosphere.js';

function makeParkSignTex(text) {
  const w = 512, h = 112;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#142622'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#d8b46c'; ctx.lineWidth = 5; ctx.strokeRect(5, 5, w - 10, h - 10);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '700 38px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#f8eed6';
  ctx.fillText(text, w / 2, h / 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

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

  // Quiet natural park wood/stucco walls instead of bright city retail walls
  ctx.fillStyle = '#4a4339'; ctx.fillRect(0, 0, w, h);
  ectx.fillStyle = '#000000'; ectx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#38322a'; ctx.fillRect(0, h - 42, w, 42);

  // Small cozy warm cafe windows (low brightness, natural night park mood)
  for (let c = 0; c < 3; c++) {
    const x = 18 + c * 80;
    ctx.fillStyle = '#241f1a'; ctx.fillRect(x - 4, 88, 56, 76);
    if (c !== 1) {
      ctx.fillStyle = '#8c6b42'; ctx.fillRect(x, 92, 48, 68);
      ectx.fillStyle = '#7a5426'; ectx.fillRect(x, 92, 48, 68);
    } else {
      ctx.fillStyle = '#182028'; ctx.fillRect(x, 92, 48, 68);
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
      map: tex.map, normalMap: wallPBR.normalMap, roughness: 0.78, metalness: 0.04,
      emissiveMap: tex.emMap, emissive: new THREE.Color(0xffb458), emissiveIntensity: 0.65,
    })));
  }
  if (roofGeos.length) {
    scene.add(new THREE.Mesh(mergeGeometries(roofGeos, false), new THREE.MeshStandardMaterial({ color: 0x262a28, roughness: 0.85 })));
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

export function buildSolnechnyDistrict(scene, data, wallPBR, asphPBR, pavePBR) {
  const bBoxes = buildParkPavilions(scene, data.buildings || [], wallPBR);
  const animated = { ferrisWheel: null, ferrisCabins: [], fountainJets: [] };

  // 1. Calm Staraya Kuban Lake channel (z = -106 .. -24) with real night reflections
  const waterOverlay = new THREE.Mesh(
    new THREE.PlaneGeometry(920, 86),
    new THREE.MeshStandardMaterial({
      color: 0x0a1c2e, roughness: 0.10, metalness: 0.30, transparent: true, opacity: 0.68,
    })
  );
  waterOverlay.rotation.x = -Math.PI / 2;
  waterOverlay.position.set(0, 0.015, -65);
  scene.add(waterOverlay);

  // Lush dark-emerald island & north bank ground
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x15271a, roughness: 0.92, metalness: 0.02 });
  const northBank = new THREE.Mesh(new THREE.PlaneGeometry(920, 420), grassMat);
  northBank.rotation.x = -Math.PI / 2; northBank.position.set(0, 0.022, -318); scene.add(northBank);
  const islandGround = new THREE.Mesh(new THREE.PlaneGeometry(920, 560), grassMat);
  islandGround.rotation.x = -Math.PI / 2; islandGround.position.set(0, 0.022, 258); scene.add(islandGround);

  // Sloped stone/earth riverbanks
  const graniteMat = new THREE.MeshStandardMaterial({
    map: wallPBR.map, normalMap: wallPBR.normalMap, color: 0x7c7870, roughness: 0.62,
  });
  [-108, -22].forEach(z => {
    const emb = new THREE.Mesh(new THREE.BoxGeometry(920, 0.38, 1.4), graniteMat);
    emb.position.set(0, 0.14, z); scene.add(emb);
  });

  // 2. Real OSM roads & paved park alleys
  const roadGeos = [], walkGeos = [];
  for (const r of (data.roads || [])) roadGeos.push(buildRibbon(r.pts, r.w, 0.036, 0.14));
  for (const w of (data.walks || [])) walkGeos.push(buildRibbon(w.pts, w.w, 0.040, 0.24));
  if (roadGeos.length) {
    scene.add(new THREE.Mesh(mergeGeometries(roadGeos, false), new THREE.MeshStandardMaterial({
      map: asphPBR.map, normalMap: asphPBR.normalMap, roughnessMap: asphPBR.roughnessMap,
      roughness: 0.24, metalness: 0.18, color: 0x3b424c, transparent: true, opacity: 0.80,
    })));
  }
  if (walkGeos.length) {
    scene.add(new THREE.Mesh(mergeGeometries(walkGeos, false), new THREE.MeshStandardMaterial({
      map: pavePBR.map, normalMap: pavePBR.normalMap, roughnessMap: pavePBR.roughnessMap,
      roughness: 0.38, metalness: 0.06, color: 0x9c9488,
    })));
  }

  // 3. Realistic Krasnodar Solnechny Island Entrance Bridge (low concrete road+footpath bridge, NO fake skyscrapers/towers)
  const br = data.bridge || { x0: -11.9, z0: -112.8, x1: 7.9, z1: -17.9 };
  const bx = (br.x0 + br.x1) * 0.5, bz = (br.z0 + br.z1) * 0.5;
  const bdx = br.x1 - br.x0, bdz = br.z1 - br.z0;
  const bLen = Math.hypot(bdx, bdz);
  const bYaw = Math.atan2(bdx, bdz);

  const bridgeG = new THREE.Group();
  bridgeG.position.set(bx, 0, bz);
  bridgeG.rotation.y = bYaw;

  const railDark = new THREE.MeshStandardMaterial({ color: 0x222830, roughness: 0.45, metalness: 0.68 });
  const warmLed = new THREE.MeshBasicMaterial({ color: 0xffd688 });
  const haloTex = makeGlowTexture('rgba(255, 224, 160, 0.65)', 'rgba(255, 174, 82, 0.18)');
  const haloMat = new THREE.SpriteMaterial({
    map: haloTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.65,
  });

  // Wet PBR asphalt roadway deck + flanking pedestrian sidewalks
  const deckMap = asphPBR.map.clone(); deckMap.needsUpdate = true; deckMap.repeat.set(3, 24);
  const deckNor = asphPBR.normalMap.clone(); deckNor.needsUpdate = true; deckNor.repeat.set(3, 24);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.42, bLen + 6), new THREE.MeshStandardMaterial({
    map: deckMap, normalMap: deckNor, color: 0x383f4a, roughness: 0.28, metalness: 0.16,
  }));
  deck.position.y = 0.22; bridgeG.add(deck);

  [-4.6, 4.6].forEach(sx => {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.48, bLen + 6), graniteMat);
    sw.position.set(sx, 0.26, 0); bridgeG.add(sw);
    // Open cast-iron bridge railing (top rail + bottom rail + posts every 2.5m)
    const rx = sx + (sx > 0 ? 1.0 : -1.0);
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.08, bLen + 4), railDark);
    topBar.position.set(rx, 1.32, 0); bridgeG.add(topBar);
    const midBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, bLen + 4), railDark);
    midBar.position.set(rx, 0.88, 0); bridgeG.add(midBar);
    for (let z = -bLen * 0.48; z <= bLen * 0.48; z += 3.0) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.88, 0.08), railDark);
      st.position.set(rx, 0.90, z); bridgeG.add(st);
    }
  });

  // Concrete bridge support piers in the water
  for (let z = -bLen * 0.34; z <= bLen * 0.34; z += bLen * 0.34) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(10.8, 1.4, 1.4), graniteMat);
    pier.position.set(0, -0.45, z); bridgeG.add(pier);
  }

  // Classical park lampposts along the bridge
  for (let z = -bLen * 0.44; z <= bLen * 0.44; z += 15) {
    [-5.1, 5.1].forEach(px => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, 4.6, 7), railDark);
      post.position.set(px, 2.6, z); bridgeG.add(post);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 8), warmLed);
      bulb.position.set(px, 4.95, z); bridgeG.add(bulb);
      const sp = new THREE.Sprite(haloMat);
      sp.position.set(px, 4.95, z); sp.scale.set(2.8, 2.8, 1); bridgeG.add(sp);
    });
  }
  scene.add(bridgeG);

  // 4. Park Entrance Plaza + Modest Welcome Sign + Fountain
  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(22, 22.5, 0.14, 48), new THREE.MeshStandardMaterial({
    map: pavePBR.map, normalMap: pavePBR.normalMap, color: 0x9e968a, roughness: 0.40,
  }));
  plaza.position.set(10, 0.07, 4); scene.add(plaza);

  const archSignG = new THREE.Group();
  archSignG.position.set(8.5, 0, -14.5);
  archSignG.rotation.y = bYaw;
  [-5.2, 5.2].forEach(px => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.30, 5.4, 10), railDark);
    col.position.set(px, 2.7, 0); archSignG.add(col);
  });
  const signTex = makeParkSignTex('СОЛНЕЧНЫЙ ОСТРОВ');
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(11.0, 1.25, 0.34), new THREE.MeshStandardMaterial({
    map: signTex, emissiveMap: signTex, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.72, roughness: 0.32,
  }));
  signBoard.position.set(0, 5.3, 0); archSignG.add(signBoard);
  scene.add(archSignG);

  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x2682b8, emissive: new THREE.Color(0x186694), emissiveIntensity: 0.85, roughness: 0.08,
  });
  for (const [fx, fz] of (data.landmarks?.fountains || [])) {
    const fg = new THREE.Group();
    fg.position.set(fx, 0.12, fz);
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

  // 5. Real Solnechny Island 20-Gondola Ferris Wheel (matching park-ferris.js: red/blue/green/yellow upright gondolas)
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
    color: 0xe6e8e0, emissive: new THREE.Color(0xffd280), emissiveIntensity: 0.55, roughness: 0.3,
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
    spoke.rotation.z = a;
    rotor.add(spoke);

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

  // 6. Lush Green Shoreline + 340 Real Park Trees (so the island reads as a real green forest park!)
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
  const allTrees = [...(data.trees || [])];
  // Add lush trees right along the island riverfront on both sides of the bridgehead
  for (let x = -160; x <= 160; x += 13) {
    if (x > -10 && x < 28) continue; // keep bridge landing open
    allTrees.push([x, -16 + (Math.abs(x) % 5), 1.15 + (Math.abs(x) % 3) * 0.12]);
    allTrees.push([x + 6, -4 + (Math.abs(x) % 7), 1.25]);
  }
  allTrees.forEach(([tx, tz, sc], idx) => {
    const h = 4.6 * sc;
    const tr = new THREE.CylinderGeometry(0.13 * sc, 0.25 * sc, h, 6);
    tr.translate(tx, h * 0.5, tz);
    trunkGeos.push(tr);
    const sz = 5.4 * sc;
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
