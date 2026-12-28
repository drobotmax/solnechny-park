import * as THREE from './vendor/three-bundle.js';
import { mergeGeometries } from './vendor/three-bundle.js';
import { buildDistrictBuildings } from './facades.js';
import { makeGlowTexture } from './atmosphere.js';

function makeParkSignTex(text) {
  const w = 512, h = 112;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#142622'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#ffcf70'; ctx.lineWidth = 6; ctx.strokeRect(5, 5, w - 10, h - 10);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '800 40px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#fff5dc';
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
  const pal = ['#142c1c', '#1c3e26', '#264d2e', '#102418', '#2f522a'];
  for (let i = 0; i < 190; i++) {
    const a = rand() * Math.PI * 2, rad = Math.sqrt(rand()) * 102;
    ctx.save();
    ctx.translate(s / 2 + Math.cos(a) * rad, s / 2 + Math.sin(a) * rad);
    ctx.rotate(rand() * Math.PI * 2);
    ctx.fillStyle = pal[Math.floor(rand() * pal.length)];
    ctx.globalAlpha = 0.8 + rand() * 0.2;
    ctx.beginPath(); ctx.ellipse(0, 0, 6 + rand() * 7, 3 + rand() * 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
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
  const bBoxes = buildDistrictBuildings(scene, data.buildings || [], wallPBR);
  const animated = { ferrisWheel: null, fountainJets: [] };

  // 1. Staraya Kuban Lake / River channel (z = -106 .. -24) letting the planar Reflector shine through!
  const waterOverlay = new THREE.Mesh(
    new THREE.PlaneGeometry(920, 86),
    new THREE.MeshStandardMaterial({
      color: 0x0b2238, roughness: 0.08, metalness: 0.35, transparent: true, opacity: 0.56,
    })
  );
  waterOverlay.rotation.x = -Math.PI / 2;
  waterOverlay.position.set(0, 0.015, -65);
  scene.add(waterOverlay);

  // Lush dark-emerald island & north bank ground (leaving river channel open for reflections)
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x16291b, roughness: 0.90, metalness: 0.02 });
  const northBank = new THREE.Mesh(new THREE.PlaneGeometry(920, 420), grassMat);
  northBank.rotation.x = -Math.PI / 2; northBank.position.set(0, 0.022, -318); scene.add(northBank);
  const islandGround = new THREE.Mesh(new THREE.PlaneGeometry(920, 560), grassMat);
  islandGround.rotation.x = -Math.PI / 2; islandGround.position.set(0, 0.022, 258); scene.add(islandGround);

  // Granite embankment walls along north & south riverbanks
  const graniteMat = new THREE.MeshStandardMaterial({
    map: wallPBR.map, normalMap: wallPBR.normalMap, color: 0x9c958b, roughness: 0.48,
  });
  [-108, -22].forEach(z => {
    const emb = new THREE.Mesh(new THREE.BoxGeometry(920, 0.45, 1.4), graniteMat);
    emb.position.set(0, 0.16, z); scene.add(emb);
  });

  // 2. Real OSM roads & paved park alleys
  const roadGeos = [], walkGeos = [];
  for (const r of (data.roads || [])) roadGeos.push(buildRibbon(r.pts, r.w, 0.036, 0.14));
  for (const w of (data.walks || [])) walkGeos.push(buildRibbon(w.pts, w.w, 0.040, 0.24));
  if (roadGeos.length) {
    scene.add(new THREE.Mesh(mergeGeometries(roadGeos, false), new THREE.MeshStandardMaterial({
      map: asphPBR.map, normalMap: asphPBR.normalMap, roughnessMap: asphPBR.roughnessMap,
      roughness: 0.22, metalness: 0.20, color: 0x3e4552, transparent: true, opacity: 0.78,
    })));
  }
  if (walkGeos.length) {
    scene.add(new THREE.Mesh(mergeGeometries(walkGeos, false), new THREE.MeshStandardMaterial({
      map: pavePBR.map, normalMap: pavePBR.normalMap, roughnessMap: pavePBR.roughnessMap,
      roughness: 0.36, metalness: 0.08, color: 0xb4aa9c,
    })));
  }

  // 3. Iconic Solnechny Island Suspension Bridge spanning Staraya Kuban
  const br = data.bridge || { x0: -11.9, z0: -112.8, x1: 7.9, z1: -17.9 };
  const bx = (br.x0 + br.x1) * 0.5, bz = (br.z0 + br.z1) * 0.5;
  const bdx = br.x1 - br.x0, bdz = br.z1 - br.z0;
  const bLen = Math.hypot(bdx, bdz);
  const bYaw = Math.atan2(bdx, bdz);

  const bridgeG = new THREE.Group();
  bridgeG.position.set(bx, 0, bz);
  bridgeG.rotation.y = bYaw;

  const steelWhite = new THREE.MeshStandardMaterial({ color: 0xb6c0cc, roughness: 0.42, metalness: 0.52 });
  const railDark = new THREE.MeshStandardMaterial({ color: 0x242c36, roughness: 0.40, metalness: 0.72 });
  const warmLed = new THREE.MeshBasicMaterial({ color: 0xffd688 });
  const haloTex = makeGlowTexture('rgba(255, 226, 162, 0.75)', 'rgba(255, 178, 84, 0.22)');
  const haloMat = new THREE.SpriteMaterial({
    map: haloTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.72,
  });

  // Bridge deck: central roadway + two side pedestrian walks with proper tiled UVs
  const deckGeo = new THREE.BoxGeometry(11.6, 0.36, bLen + 6);
  const deckMap = asphPBR.map.clone(); deckMap.needsUpdate = true; deckMap.repeat.set(3, 24);
  const deckNor = asphPBR.normalMap.clone(); deckNor.needsUpdate = true; deckNor.repeat.set(3, 24);
  const deck = new THREE.Mesh(deckGeo, new THREE.MeshStandardMaterial({
    map: deckMap, normalMap: deckNor, color: 0x3b424d, roughness: 0.28, metalness: 0.16,
  }));
  deck.position.y = 0.22; bridgeG.add(deck);
  [-4.6, 4.6].forEach(sx => {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.42, bLen + 6), graniteMat);
    sw.position.set(sx, 0.26, 0); bridgeG.add(sw);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.05, bLen + 4), railDark);
    rail.position.set(sx + (sx > 0 ? 1.0 : -1.0), 0.92, 0); bridgeG.add(rail);
  });

  // Twin tall suspension bridge pylons + parabolic cables + hanging lamps
  const pylonZ = [-bLen * 0.26, bLen * 0.26];
  pylonZ.forEach(pz => {
    [-5.6, 5.6].forEach(px => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.75, 16.5, 0.85), steelWhite);
      col.position.set(px, 8.4, pz); bridgeG.add(col);
    });
    const beam1 = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.85, 0.85), steelWhite);
    beam1.position.set(0, 15.8, pz); bridgeG.add(beam1);
    const beam2 = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.55, 0.65), steelWhite);
    beam2.position.set(0, 11.2, pz); bridgeG.add(beam2);
    const pl = new THREE.PointLight(0xffbe68, 14, 34, 1.6);
    pl.position.set(0, 10.2, pz); bridgeG.add(pl);
  });

  // Parabolic suspension cables & vertical hangers
  [-5.6, 5.6].forEach(px => {
    const cablePts = [];
    for (let i = 0; i <= 32; i++) {
      const u = (i / 32) * 2 - 1;
      const z = u * (bLen * 0.5);
      const y = (Math.abs(z) <= bLen * 0.26)
        ? 4.2 + Math.pow(z / (bLen * 0.26), 2) * 11.6
        : Math.max(1.2, 15.8 - ((Math.abs(z) - bLen * 0.26) / (bLen * 0.24)) * 14.2);
      cablePts.push(new THREE.Vector3(px, y, z));
      if (i % 2 === 0 && i > 1 && i < 31) {
        const hanger = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, y - 0.5, 5), steelWhite);
        hanger.position.set(px, (y + 0.5) * 0.5, z);
        bridgeG.add(hanger);
      }
    }
    const curve = new THREE.CatmullRomCurve3(cablePts);
    bridgeG.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 36, 0.09, 6, false), steelWhite));
  });

  // Warm bridge lampposts + halos
  for (let z = -bLen * 0.45; z <= bLen * 0.45; z += 14) {
    [-5.2, 5.2].forEach(px => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 4.4, 6), railDark);
      post.position.set(px, 2.5, z); bridgeG.add(post);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), warmLed);
      bulb.position.set(px, 4.75, z); bridgeG.add(bulb);
      const sp = new THREE.Sprite(haloMat);
      sp.position.set(px, 4.75, z); sp.scale.set(3.2, 3.2, 1); bridgeG.add(sp);
    });
  }
  scene.add(bridgeG);

  // 4. Island Entrance Plaza + Welcome Arch ("СОЛНЕЧНЫЙ ОСТРОВ") + Fountain
  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(24, 24.5, 0.14, 48), new THREE.MeshStandardMaterial({
    map: pavePBR.map, normalMap: pavePBR.normalMap, color: 0xc8beb0, roughness: 0.36,
  }));
  plaza.position.set(10, 0.07, 4); scene.add(plaza);

  const archSignG = new THREE.Group();
  archSignG.position.set(8.5, 0, -14.5);
  archSignG.rotation.y = bYaw;
  [-5.2, 5.2].forEach(px => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 6.2, 12), steelWhite);
    col.position.set(px, 3.1, 0); archSignG.add(col);
  });
  const signTex = makeParkSignTex('СОЛНЕЧНЫЙ ОСТРОВ');
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(11.4, 1.5, 0.42), new THREE.MeshStandardMaterial({
    map: signTex, emissiveMap: signTex, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.95, roughness: 0.25,
  }));
  signBoard.position.set(0, 6.1, 0); archSignG.add(signBoard);
  scene.add(archSignG);

  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x2682b8, emissive: new THREE.Color(0x186694), emissiveIntensity: 0.95, roughness: 0.08,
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
      color: 0xc8eeff, size: 0.24, transparent: true, opacity: 0.80, blending: THREE.AdditiveBlending, depthWrite: false,
    })));
    animated.fountainJets.push({ geo: jGeo, n: jetN });
    scene.add(fg);
  }

  // 5. Iconic 32m Illuminated Ferris Wheel (Колесо обозрения)
  const wh = data.landmarks?.wheel || { x: -58.3, z: 154.6, d: 32 };
  const radius = (wh.d || 32) * 0.5;
  const hubY = radius + 4.5;
  const wheelRoot = new THREE.Group();
  wheelRoot.position.set(wh.x, 0, wh.z);
  wheelRoot.rotation.y = 0.35;

  // Support A-frame legs
  [-2.6, 2.6].forEach(z => {
    [-1, 1].forEach(side => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, hubY + 1.5, 8), steelWhite);
      leg.position.set(side * 5.2, hubY * 0.5, z);
      leg.rotation.z = side * 0.25;
      wheelRoot.add(leg);
    });
  });

  const rotor = new THREE.Group();
  rotor.position.set(0, hubY, 0);
  const neonGold = new THREE.MeshBasicMaterial({ color: 0xffd268 });
  const neonCyan = new THREE.MeshBasicMaterial({ color: 0x58dcff });
  const cabinMat = new THREE.MeshStandardMaterial({
    color: 0xffe4b8, emissive: new THREE.Color(0xffb44c), emissiveIntensity: 1.1, roughness: 0.25,
  });

  [-1.6, 1.6].forEach(z => {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.24, 10, 48), neonGold);
    rim.position.z = z; rotor.add(rim);
    const inner = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.62, 0.14, 8, 36), neonCyan);
    inner.position.z = z; rotor.add(inner);
  });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, radius * 2, 6), steelWhite);
    spoke.rotation.z = a;
    rotor.add(spoke);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.85, 2.2), cabinMat);
    cab.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0);
    rotor.add(cab);
  }
  const wheelGlow = new THREE.PointLight(0xffb858, 55, 75, 1.3);
  wheelGlow.position.set(0, hubY, 6);
  wheelRoot.add(wheelGlow);
  wheelRoot.add(rotor);
  scene.add(wheelRoot);
  animated.ferrisWheel = rotor;

  // 6. 340 Real Organic Park Trees (batched into 2 draw calls!)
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
    const h = 4.2 * sc;
    const tr = new THREE.CylinderGeometry(0.12 * sc, 0.24 * sc, h, 6);
    tr.translate(tx, h * 0.5, tz);
    trunkGeos.push(tr);
    const sz = 4.4 * sc;
    const a = (idx * 1.17) % Math.PI;
    pushCard(tx, h + 1.0 * sc, tz, sz, a);
    pushCard(tx, h + 1.0 * sc, tz, sz, a + Math.PI * 0.5);
  });
  if (trunkGeos.length) {
    scene.add(new THREE.Mesh(mergeGeometries(trunkGeos, false), new THREE.MeshStandardMaterial({ color: 0x352920, roughness: 0.9 })));
  }
  if (leafPos.length) {
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(leafPos, 3));
    lg.setAttribute('normal', new THREE.Float32BufferAttribute(leafNorm, 3));
    lg.setAttribute('uv', new THREE.Float32BufferAttribute(leafUv, 2));
    scene.add(new THREE.Mesh(lg, new THREE.MeshStandardMaterial({
      map: makeFoliageTex(), alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.82,
    })));
  }

  return { bBoxes, animated };
}
