import * as THREE from '../vendor/three-bundle.js';
import { mergeGeometries } from '../vendor/three-bundle.js';
import { PARK_TO_WORLD_Z } from '../elevation.js?v=74';
import { createRealisticBlueSpruce } from '../foliage-assets.js?v=74';

/**
 * Handcrafted Photo-Referenced District #1:
 * ЧМР (Черёмушки) · ул. Трамвайная -> ул. Ставропольская -> ул. Стасова -> пл. Димитрова и к/т «Болгария»
 * Built from real Wikimedia/Krasnodar reference photos + exact OSM coordinates:
 * 1. Continuous trimmed boxwood hedges + famous Stavropolskaya pink-blossom & lush green tramway alley
 * 2. 3 authentic Krasnodar tram boarding platforms (Трамвайная/Табрис, ул. Стасова, к/т «Болгария»)
 *    with granite edges, yellow tactile stripes, silver galvanized guardrails & route shelters
 * 3. White-and-yellow Krasnodar street-direction road signs (Старокубанская, Селезнёва, Бургасская, Солнечный остров)
 * 4. 1943 Krasnodar Liberation Memorial Obelisk (46th Army stele & map relief wall) near Tramvaynaya
 * 5. Tabris Supermarket + Patrik&Mari + Mir Okhoty corner showcase at Stavropolskaya / Tramvaynaya
 * 6. Tsvetochny Rynok (Flower Market) pavilion at Stasova / Stavropolskaya
 * 7. Renovated Georgi Dimitrov Square in front of Cinema Bulgaria (tiled plaza, monument, benches, bollards, blooms)
 *    + Vkusnolyubov / Burgas / Tanuki corner across Stavropolskaya
 */

function makeCanvasTex(w, h, drawFn) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  drawFn(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function makeDirectionSignTex(lines, yellowLine) {
  return makeCanvasTex(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#f4f6f8';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#1d242e';
    ctx.lineWidth = 8;
    ctx.strokeRect(5, 5, w - 10, h - 10);

    const rowH = yellowLine ? (h - 68) / lines.length : (h - 20) / lines.length;
    ctx.fillStyle = '#151b24';
    ctx.textBaseline = 'middle';
    lines.forEach((ln, idx) => {
      const y = 12 + idx * rowH + rowH * 0.5;
      if (idx > 0) {
        ctx.fillStyle = '#c4ccd4';
        ctx.fillRect(18, 12 + idx * rowH, w - 36, 3);
      }
      ctx.fillStyle = '#151b24';
      ctx.textAlign = 'left';
      ctx.font = '800 32px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(ln, 26, y, w - 52);
    });

    if (yellowLine) {
      ctx.fillStyle = '#f5c224';
      ctx.fillRect(10, h - 60, w - 20, 50);
      ctx.fillStyle = '#181a1f';
      ctx.textAlign = 'center';
      ctx.font = '900 28px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(yellowLine, w * 0.5, h - 35, w - 40);
    }
  });
}

function makeTramStopSignTex(name, routes) {
  return makeCanvasTex(512, 128, (ctx, w, h) => {
    ctx.fillStyle = '#154e92';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f5c224';
    ctx.fillRect(0, 0, w, 16);
    ctx.fillRect(0, h - 12, w, 12);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 40px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(name, w * 0.5, 56, w - 36);
    ctx.fillStyle = '#ffe58c';
    ctx.font = '700 22px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(routes, w * 0.5, 96, w - 40);
  });
}

function makeBannerTex(title, sub, bgHex, fgHex, accentHex) {
  return makeCanvasTex(512, 128, (ctx, w, h) => {
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 7;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.fillStyle = fgHex;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const sz = title.length > 18 ? 34 : 46;
    ctx.font = `900 ${sz}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    ctx.fillText(title, w * 0.5, sub ? 52 : 66, w - 36);
    if (sub) {
      ctx.fillStyle = accentHex;
      ctx.font = '700 20px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(sub, w * 0.5, 96, w - 40);
    }
  });
}

/** Painted pink-blossom plum (слива Писсарди) & lush green foliage frond texture for Stavropolskaya tram alley */
function makeBlossomFrondTex(isPink) {
  const s = 256;
  const c = document.createElement('canvas'); c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, s, s);
  let seed = isPink ? 77123 : 51923;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

  // Delicate dark branching twigs
  ctx.strokeStyle = 'rgba(46, 32, 26, 0.85)';
  ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.94); ctx.quadraticCurveTo(s * 0.48, s * 0.52, s * 0.52, s * 0.12); ctx.stroke();
  ctx.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    const y = s * (0.20 + i * 0.10);
    const side = i % 2 === 0 ? 1 : -1;
    ctx.beginPath(); ctx.moveTo(s * 0.5, y); ctx.lineTo(s * 0.5 + side * (42 + rand() * 44), y - 24 - rand() * 18); ctx.stroke();
  }

  const pal = isPink
    ? ['#e9a4c4', '#f2bdd6', '#d984ad', '#f7d4e4', '#c96d98', '#f0c2d8']
    : ['#265c2c', '#337238', '#428442', '#204f25', '#4c8e45', '#377739'];

  for (let i = 0; i < 310; i++) {
    const a = rand() * Math.PI * 2;
    const rad = Math.sqrt(rand()) * 108;
    const lx = s * 0.5 + Math.cos(a) * rad;
    const ly = s * 0.46 + Math.sin(a) * rad * 0.90;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rand() * Math.PI * 2);
    ctx.fillStyle = pal[Math.floor(rand() * pal.length)];
    ctx.globalAlpha = 0.88 + rand() * 0.12;
    ctx.beginPath();
    if (isPink) ctx.arc(0, 0, 4.5 + rand() * 5.2, 0, Math.PI * 2);
    else ctx.ellipse(0, 0, 7 + rand() * 7.5, 3.8 + rand() * 4.0, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Crisp trimmed boxwood hedge foliage texture (like Stavropolskaya tramway median in ref_stavrop_4.jpg) */
function makeHedgeTex() {
  const s = 256;
  const c = document.createElement('canvas'); c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2d5c24';
  ctx.fillRect(0, 0, s, s);
  let seed = 88211;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const pal = ['#1f4618', '#2a5a21', '#386e2b', '#467f33', '#234e1c', '#538c39'];
  for (let i = 0; i < 3600; i++) {
    ctx.fillStyle = pal[Math.floor(rand() * pal.length)];
    ctx.fillRect(rand() * s, rand() * s, 2 + rand() * 5, 2 + rand() * 5);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Geometric light-and-graphite paving tile texture for Georgi Dimitrov Square (Bulgaria Cinema) */
function makePlazaTileTex() {
  const s = 256;
  const c = document.createElement('canvas'); c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#b9b4aa';
  ctx.fillRect(0, 0, s, s);
  for (let y = 0; y < s; y += 32) {
    for (let x = 0; x < s; x += 32) {
      const alt = ((x / 32 + y / 32) % 2) === 0;
      ctx.fillStyle = alt ? '#c4bfb5' : '#aca79d';
      ctx.fillRect(x + 1, y + 1, 30, 30);
    }
  }
  ctx.strokeStyle = 'rgba(40,42,46,0.22)';
  ctx.lineWidth = 2;
  for (let p = 0; p < s; p += 32) {
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(s, p); ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(14, 14);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function buildAlleyTreeGeos() {
  const barkGeos = [];
  const trunk = new THREE.CylinderGeometry(0.10, 0.20, 3.3, 6);
  trunk.translate(0, 1.65, 0);
  barkGeos.push(trunk);

  const fPos = [], fNorm = [], fUv = [];
  const pushFrond = (cx, cy, cz, sz, ry, rx) => {
    const hs = sz * 0.5;
    const cyA = Math.cos(ry), syA = Math.sin(ry), cxA = Math.cos(rx), sxA = Math.sin(rx);
    const pts = [[-hs, -hs], [hs, -hs], [hs, hs], [-hs, hs]].map(([lx, ly]) => {
      const y1 = ly * cxA, z1 = ly * sxA;
      return [cx + lx * cyA + z1 * syA, cy + y1, cz - lx * syA + z1 * cyA];
    });
    const pushPt = p => {
      fPos.push(p[0], p[1], p[2]);
      const dx = p[0], dy = (p[1] - 4.0) * 0.85 + 0.75, dz = p[2];
      const nl = Math.hypot(dx, dy, dz) || 1;
      fNorm.push(dx / nl, dy / nl, dz / nl);
    };
    pushPt(pts[0]); pushPt(pts[1]); pushPt(pts[2]);
    pushPt(pts[0]); pushPt(pts[2]); pushPt(pts[3]);
    fUv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  };

  for (let b = 0; b < 5; b++) {
    const ang = (b / 5) * Math.PI * 2 + 0.25;
    const blen = 1.9 + (b % 2) * 0.35;
    const tilt = 0.55 + (b % 3) * 0.07;
    const br = new THREE.CylinderGeometry(0.035, 0.08, blen, 5);
    br.translate(0, blen * 0.5, 0);
    br.rotateZ(tilt);
    br.rotateY(ang);
    const by = 2.1 + (b % 3) * 0.32;
    br.translate(0, by, 0);
    barkGeos.push(br);

    const tipR = Math.sin(tilt) * blen;
    const tipY = by + Math.cos(tilt) * blen;
    const fx = Math.cos(-ang) * tipR, fz = Math.sin(-ang) * tipR;
    pushFrond(fx, tipY, fz, 2.55, ang, 0.22);
    pushFrond(fx, tipY, fz, 2.55, ang + Math.PI * 0.5, -0.22);
  }
  pushFrond(0, 4.35, 0, 3.0, 0.4, 0.14);
  pushFrond(0, 4.35, 0, 3.0, 1.97, -0.14);

  const crown = new THREE.BufferGeometry();
  crown.setAttribute('position', new THREE.Float32BufferAttribute(fPos, 3));
  crown.setAttribute('normal', new THREE.Float32BufferAttribute(fNorm, 3));
  crown.setAttribute('uv', new THREE.Float32BufferAttribute(fUv, 2));
  crown.computeBoundingSphere();

  return { trunk: mergeGeometries(barkGeos, false), crown };
}

function buildGalvanizedRailGeo(len = 2.4) {
  const top = new THREE.BoxGeometry(len, 0.055, 0.055); top.translate(0, 0.92, 0);
  const mid = new THREE.BoxGeometry(len, 0.04, 0.04); mid.translate(0, 0.50, 0);
  const pL = new THREE.CylinderGeometry(0.032, 0.032, 0.96, 6); pL.translate(-len * 0.46, 0.48, 0);
  const pR = new THREE.CylinderGeometry(0.032, 0.032, 0.96, 6); pR.translate(len * 0.46, 0.48, 0);
  const pM = new THREE.CylinderGeometry(0.024, 0.024, 0.88, 5); pM.translate(0, 0.46, 0);
  return mergeGeometries([top, mid, pL, pR, pM], false);
}

/**
 * Build the handcrafted photo-referenced Stavropolskaya CMR corridor
 * (Solnechny Island exit -> Tramvaynaya -> Tabris -> Stasova Flower Market -> Dimitrov Square & Cinema Bulgaria).
 */
export function buildStavropolskayaCmrDistrict(parent, elevation) {
  const root = new THREE.Group();
  parent.add(root);

  const yAt = (px, pz) => (elevation ? elevation.heightPark(px, pz) : 0);
  const toWorld = (px, pz, dy = 0) => [px, yAt(px, pz) + dy, pz + PARK_TO_WORLD_Z];

  const signMats = [];
  const glowMats = [];

  // Shared PBR materials
  const hedgeTex = makeHedgeTex();
  const hedgeMat = new THREE.MeshStandardMaterial({ map: hedgeTex, roughness: 0.90, metalness: 0.02 });
  const graniteMat = new THREE.MeshStandardMaterial({ color: 0x86837c, roughness: 0.72, metalness: 0.06 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xd6d2c8, roughness: 0.78, metalness: 0.04 });
  const yellowSafeMat = new THREE.MeshStandardMaterial({ color: 0xf4c422, roughness: 0.46, metalness: 0.08 });
  const silverSteelMat = new THREE.MeshStandardMaterial({ color: 0xbec6ce, roughness: 0.34, metalness: 0.78 });
  const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x242a32, roughness: 0.42, metalness: 0.68 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x845732, roughness: 0.76 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x98bed8, roughness: 0.12, metalness: 0.20, transparent: true, opacity: 0.48,
  });
  const warmGlassMat = new THREE.MeshStandardMaterial({
    color: 0xffe6ba, emissive: new THREE.Color(0xffbe60), emissiveIntensity: 0.45, roughness: 0.16, metalness: 0.22,
  });
  const bollardGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfff0c8, emissive: new THREE.Color(0xffcf74), emissiveIntensity: 0.75, roughness: 0.25,
  });
  const tabrisGreenMat = new THREE.MeshStandardMaterial({ color: 0x164a35, roughness: 0.46, metalness: 0.18 });
  const creamStoneMat = new THREE.MeshStandardMaterial({ color: 0xe6decb, roughness: 0.72 });
  const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x42574a, roughness: 0.38, metalness: 0.76 });
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x3f2e22, roughness: 0.94 });
  const pinkLeafMat = new THREE.MeshStandardMaterial({
    map: makeBlossomFrondTex(true), alphaTest: 0.32, side: THREE.DoubleSide, roughness: 0.80,
  });
  const greenLeafMat = new THREE.MeshStandardMaterial({
    map: makeBlossomFrondTex(false), alphaTest: 0.32, side: THREE.DoubleSide, roughness: 0.82,
  });
  glowMats.push(warmGlassMat, bollardGlowMat);

  const addSignPlane = (parentGrp, tex, w, h, x, y, z, ry = 0) => {
    const m = new THREE.MeshStandardMaterial({
      map: tex, emissiveMap: tex, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.28, roughness: 0.30,
    });
    signMats.push(m);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    parentGrp.add(mesh);
    return mesh;
  };

  // =========================================================================
  // 1. ICONIC STAVROPOLSKAYA TRAMWAY ALLEY (ref_stavrop_4.jpg + ref_stavrop_3.jpg):
  //    Continuous trimmed green boxwood hedges + pink-blossoming & lush green trees + silver guardrails!
  //    Verified spans (0 road overlap!): North (-side) full corridor; South (+side) Stasova -> Kubanskaya
  // =========================================================================
  const tramSpans = [
    // [ax, az, bx, bz, hasNorthHedge, hasSouthHedge, hasSouthRail]
    [-1318, -1122, -1045, -1041, true,  false, true ], // Bulgaria -> Stasova (north lush alley, south curb silver rail)
    [ -932, -1004,  -694,  -931, true,  true,  false], // Stasova -> Starokubanskaya (BOTH sides iconic blossom alley + hedges!)
    [ -664,  -917,  -558,  -851, true,  true,  false], // Starokubanskaya -> Kubanskaya (wide boulevard median, BOTH sides!)
  ];

  // Crosswalk / tram-stop exclusion points where hedges & rails break open cleanly
  const breakPts = [
    [-1339.3, -1129.1, 20],
    [-1180.0, -1080.0, 14],
    [ -972.5, -1017.9, 24],
    [ -812.0,  -968.0, 14],
    [ -680.0,  -924.0, 18],
  ];
  const isBreak = (px, pz) => breakPts.some(([bx, bz, r]) => (px - bx) ** 2 + (pz - bz) ** 2 < r * r);

  const hedgeBlocks = []; // [px, pz, yaw]
  const pinkTrees = [];   // [px, pz, scale, yaw]
  const greenTrees = [];  // [px, pz, scale, yaw]
  const railSegs = [];    // [px, pz, yaw]

  let seq = 0;
  for (const [ax, az, bx, bz, hasN, hasS, hasSRail] of tramSpans) {
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    const ux = dx / len, uz = dz / len;
    const nx = -uz, nz = ux; // +n = south side, -n = north side
    const yawAlong = Math.atan2(ux, uz);

    // Hedges every 4.2m along clean median spans
    for (let d = 3.0; d < len - 3.0; d += 4.15) {
      const mx = ax + ux * d, mz = az + uz * d;
      if (isBreak(mx, mz)) continue;
      if (hasN) hedgeBlocks.push([mx - nx * 2.55, mz - nz * 2.55, yawAlong]);
      if (hasS) hedgeBlocks.push([mx + nx * 2.55, mz + nz * 2.55, yawAlong]);
      if (hasSRail && (Math.floor(d / 4.15) % 1 === 0)) {
        railSegs.push([mx + nx * 2.35, mz + nz * 2.35, yawAlong + Math.PI * 0.5]);
      }
    }

    // Iconic Stavropolskaya flowering plum (pink) & lush Kuban green trees every 13.5m right behind the hedge!
    for (let d = 7.0; d < len - 7.0; d += 13.5) {
      const mx = ax + ux * d, mz = az + uz * d;
      if (isBreak(mx, mz)) continue;
      const sc = 0.88 + (seq % 4) * 0.09;
      if (hasN) {
        const arr = (seq % 3 !== 2) ? pinkTrees : greenTrees;
        arr.push([mx - nx * 3.55, mz - nz * 3.55, sc, (seq * 2.1) % 6.28]);
      }
      if (hasS) {
        const arr = ((seq + 1) % 3 !== 2) ? pinkTrees : greenTrees;
        arr.push([mx + nx * 3.55, mz + nz * 3.55, sc, (seq * 1.7 + 1.1) % 6.28]);
      }
      seq++;
    }
  }

  // Also add lush boulevard trees & hedges lining Georgi Dimitrov Square (Bulgaria Cinema!)
  const squareTrees = [
    [-1416, -985], [-1412, -1005], [-1408, -1026],
    [-1362, -974], [-1358, -996],  [-1354, -1018],
  ];
  squareTrees.forEach(([tx, tz], i) => {
    (i % 2 === 0 ? pinkTrees : greenTrees).push([tx, tz, 0.96 + (i % 3) * 0.08, i * 1.3]);
  });

  const dummy = new THREE.Object3D();

  // Instanced trimmed green boxwood hedges (1 draw call!)
  if (hedgeBlocks.length) {
    const hGeo = new THREE.BoxGeometry(0.92, 0.96, 4.18);
    hGeo.translate(0, 0.48, 0);
    const hInst = new THREE.InstancedMesh(hGeo, hedgeMat, hedgeBlocks.length);
    hInst.castShadow = true;
    hInst.receiveShadow = true;
    hedgeBlocks.forEach(([px, pz, yaw], i) => {
      const [wx, wy, wz] = toWorld(px, pz, 0.04);
      dummy.position.set(wx, wy, wz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      hInst.setMatrixAt(i, dummy.matrix);
    });
    hInst.instanceMatrix.needsUpdate = true;
    root.add(hInst);
  }

  // Instanced iconic pink-blossom & green Stavropolskaya trees (4 draw calls total!)
  const treeGeos = buildAlleyTreeGeos();
  const mountTreeBatch = (list, leafMat) => {
    if (!list.length) return;
    const tInst = new THREE.InstancedMesh(treeGeos.trunk, barkMat, list.length);
    const lInst = new THREE.InstancedMesh(treeGeos.crown, leafMat, list.length);
    tInst.castShadow = true;
    lInst.castShadow = true;
    list.forEach(([px, pz, sc, ry], i) => {
      const [wx, wy, wz] = toWorld(px, pz, -0.05);
      dummy.position.set(wx, wy, wz);
      dummy.rotation.set(0, ry, 0);
      dummy.scale.set(sc, sc * 1.04, sc);
      dummy.updateMatrix();
      tInst.setMatrixAt(i, dummy.matrix);
      lInst.setMatrixAt(i, dummy.matrix);
    });
    tInst.instanceMatrix.needsUpdate = true;
    lInst.instanceMatrix.needsUpdate = true;
    root.add(tInst, lInst);
  };
  mountTreeBatch(pinkTrees, pinkLeafMat);
  mountTreeBatch(greenTrees, greenLeafMat);

  // Instanced silver galvanized pedestrian guardrails (ref_stavrop_3.jpg)
  if (railSegs.length) {
    const rGeo = buildGalvanizedRailGeo(4.1);
    const rInst = new THREE.InstancedMesh(rGeo, silverSteelMat, railSegs.length);
    railSegs.forEach(([px, pz, yaw], i) => {
      const [wx, wy, wz] = toWorld(px, pz, 0.05);
      dummy.position.set(wx, wy, wz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      rInst.setMatrixAt(i, dummy.matrix);
    });
    rInst.instanceMatrix.needsUpdate = true;
    root.add(rInst);
  }

  // =========================================================================
  // 2. THREE AUTHENTIC KRASNODAR TRAM STOPS ALONG STAVROPOLSKAYA (ref_stavrop_3.jpg)
  // =========================================================================
  const tramStops = [
    { name: 'ТРАМВАЙНАЯ · ПАРК',  routes: 'ТРАМВАИ 4 · 5 · 6 · 7 · 8 · 12 · 20', px: -402.8,  pz: -757.4,  ux: 0.856, uz: 0.518, side: -1 },
    { name: 'УЛИЦА СТАСОВА',      routes: 'ТРАМВАИ 4 · 5 · 6 · 7 · 8 · 12 · 20', px: -972.5,  pz: -1017.9, ux: 0.950, uz: 0.313, side: -1 },
    { name: 'К/Т «БОЛГАРИЯ»',     routes: 'ТРАМВАИ 4 · 5 · 6 · 7 · 8 · 12 · 20', px: -1339.3, pz: -1129.1, ux: 0.956, uz: 0.295, side: -1 },
  ];

  const stopRailGeo = buildGalvanizedRailGeo(3.0);
  for (const st of tramStops) {
    const nx = -st.uz, nz = st.ux;
    const ox = st.px + nx * 3.15 * st.side;
    const oz = st.pz + nz * 3.15 * st.side;
    const [wx, wy, wz] = toWorld(ox, oz, 0.04);

    const g = new THREE.Group();
    g.position.set(wx, wy, wz);
    g.rotation.y = Math.atan2(st.ux, st.uz);
    root.add(g);

    // Raised concrete & granite boarding platform (20m long x 2.0m wide) + yellow tactile edge strip facing rails
    const plat = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.26, 20.0), graniteMat);
    plat.position.set(0, 0.13, 0); plat.receiveShadow = true; g.add(plat);
    const safetyStrip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 19.8), yellowSafeMat);
    safetyStrip.position.set(-0.84 * st.side, 0.14, 0); g.add(safetyStrip);

    // Silver galvanized back guardrails protecting passengers from car carriageway
    for (let z = -8.2; z <= 8.2; z += 3.2) {
      if (Math.abs(z) < 2.6) continue; // opening behind shelter
      const rail = new THREE.Mesh(stopRailGeo, silverSteelMat);
      rail.position.set(0.95 * st.side, 0.26, z);
      rail.rotation.y = Math.PI * 0.5;
      g.add(rail);
    }

    // Krasnodar yellow-accented glass & steel tram shelter
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.14, 5.2), darkSteelMat);
    roof.position.set(0.15 * st.side, 2.75, 0); roof.castShadow = true; g.add(roof);
    const roofAccent = new THREE.Mesh(new THREE.BoxGeometry(1.80, 0.10, 5.26), yellowSafeMat);
    roofAccent.position.set(0.15 * st.side, 2.86, 0); g.add(roofAccent);
    for (const pz2 of [-2.35, 0, 2.35]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.6, 6), silverSteelMat);
      post.position.set(0.85 * st.side, 1.45, pz2); g.add(post);
    }
    const backGlass = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.1, 4.7), glassMat);
    backGlass.position.set(0.85 * st.side, 1.48, 0); g.add(backGlass);
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.10, 3.2), woodMat);
    bench.position.set(0.50 * st.side, 0.72, 0); g.add(bench);

    // Illuminated double-sided blue & yellow tram stop signplate
    const stopTex = makeTramStopSignTex(st.name, st.routes);
    addSignPlane(g, stopTex, 4.2, 0.92, -0.74 * st.side, 3.38, 0, -Math.PI * 0.5 * st.side);
    addSignPlane(g, stopTex, 4.2, 0.92,  0.74 * st.side, 3.38, 0,  Math.PI * 0.5 * st.side);
  }

  // =========================================================================
  // 3. REAL WHITE & YELLOW KRASNODAR STREET DIRECTION SIGNS (ref_stavrop_4.jpg)
  // =========================================================================
  const dirSigns = [
    {
      px: -595, pz: -878, yaw: 1.02,
      lines: ['← СТАРОКУБАНСКАЯ', '← УЛ. СЕЛЕЗНЁВА', '→ ПАРК «СОЛНЕЧНЫЙ ОСТРОВ»'],
      yellow: '↑ ЦЕНТР · КУБГУ · К/Т «БОЛГАРИЯ»',
    },
    {
      px: -926, pz: -1007, yaw: 1.25,
      lines: ['← УЛ. СТАСОВА · ВОСТОЧНЫЙ РЫНОК', '→ УЛ. БУРГАССКАЯ', '↑ КУБГУ · К/Т «БОЛГАРИЯ»'],
      yellow: 'ТРАМВАИ 4 · 5 · 6 · 7 · 8 · 12 · 20',
    },
    {
      px: -1302, pz: -1122, yaw: 1.27,
      lines: ['← УЛ. БУРГАССКАЯ', '→ К/Т «БОЛГАРИЯ» · ПЛ. ДИМИТРОВА', '↑ КУБГУ · ВИШНЯКОВСКИЙ РЫНОК'],
      yellow: 'ЦЕНТР ГОРОДА · УЛ. КРАСНАЯ',
    },
  ];
  for (const ds of dirSigns) {
    const [wx, wy, wz] = toWorld(ds.px, ds.pz, 0.02);
    const g = new THREE.Group();
    g.position.set(wx, wy, wz);
    g.rotation.y = ds.yaw;
    root.add(g);

    for (const px2 of [-0.95, 0.95]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 4.4, 7), silverSteelMat);
      pole.position.set(px2, 2.2, 0); pole.castShadow = true; g.add(pole);
    }
    const boardBack = new THREE.Mesh(new THREE.BoxGeometry(2.75, 1.42, 0.08), silverSteelMat);
    boardBack.position.set(0, 3.65, 0); g.add(boardBack);
    const tex = makeDirectionSignTex(ds.lines, ds.yellow);
    addSignPlane(g, tex, 2.68, 1.36, 0, 3.65,  0.05, 0);
    addSignPlane(g, tex, 2.68, 1.36, 0, 3.65, -0.05, Math.PI);
  }

  // =========================================================================
  // 4. 1943 KRASNODAR LIBERATION MEMORIAL OBELISK (ref_stavrop_1.jpg)
  //    Right near the Solnechny Island / Tramvaynaya river overlook
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-276.0, -592.0, -0.2);
    const ob = new THREE.Group();
    ob.position.set(wx, wy, wz);
    ob.rotation.y = 0.55;
    root.add(ob);

    // Wide light-grey ceremonial granite steps (ref_stavrop_1.jpg)
    for (let s = 0; s < 5; s++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(16.5 + s * 0.8, 0.45, 7.5 + s * 1.15), concreteMat);
      step.position.set(0, 0.22 + (4 - s) * 0.24, 2.2 + s * 0.52);
      step.receiveShadow = true;
      ob.add(step);
    }
    // Tall slender stepped white obelisk (16.5m)
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(1.15, 16.5, 1.15), concreteMat);
    shaft.position.set(0, 9.4, 0); shaft.castShadow = true; ob.add(shaft);
    // Flanking white concrete relief walls with 1943 inscription & blue Kuban River map!
    const wall = new THREE.Mesh(new THREE.BoxGeometry(13.2, 3.3, 0.65), concreteMat);
    wall.position.set(0, 2.8, -0.25); wall.castShadow = true; ob.add(wall);

    const mapTex = makeCanvasTex(256, 160, (ctx, w, h) => {
      ctx.fillStyle = '#dcd9d2'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#333'; ctx.lineWidth = 4; ctx.strokeRect(4, 4, w - 8, h - 8);
      // Blue Kuban river bend (ref_stavrop_1.jpg)
      ctx.strokeStyle = '#2458a8'; ctx.lineWidth = 14;
      ctx.beginPath(); ctx.moveTo(18, 42); ctx.bezierCurveTo(95, 22, 150, 92, 238, 46); ctx.stroke();
      ctx.fillStyle = '#1d2228'; ctx.font = '800 18px sans-serif';
      ctx.fillText('СХЕМА ОСВОБОЖДЕНИЯ', 22, 118);
      ctx.fillText('КРАСНОДАРА · 1943', 22, 142);
    });
    addSignPlane(ob, mapTex, 3.6, 2.1, 3.8, 2.9, 0.10, 0);

    const txtTex = makeCanvasTex(256, 160, (ctx, w, h) => {
      ctx.fillStyle = '#d6d2c8'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#24282e'; ctx.font = '700 17px sans-serif';
      const ls = ['С ЭТОГО РУБЕЖА', 'ЧАСТИ 46-Й АРМИИ', 'В НОЧЬ С 11 НА 12', 'ФЕВРАЛЯ 1943 Г.', 'ОСВОБОДИЛИ', 'ГОРОД КРАСНОДАР'];
      ls.forEach((l, i) => ctx.fillText(l, 20, 28 + i * 22));
    });
    addSignPlane(ob, txtTex, 4.2, 2.2, -3.7, 2.9, 0.10, 0);

    // Red floral wreath at the foot of the obelisk + feathery Blue Spruces & warm monument uplight!
    const wreath = new THREE.Mesh(
      new THREE.TorusGeometry(0.48, 0.18, 7, 14),
      new THREE.MeshStandardMaterial({ color: 0xb8222a, roughness: 0.75 })
    );
    wreath.position.set(0, 1.55, 0.75); wreath.rotation.x = 0.35; ob.add(wreath);
    const obGlow = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.07, 6, 24), bollardGlowMat);
    obGlow.rotation.x = Math.PI * 0.5; obGlow.position.set(0, 1.18, 0); ob.add(obGlow);
    for (const sx of [-8.2, 8.2]) {
      const sp = createRealisticBlueSpruce(1.05, sx * 0.3);
      sp.position.set(sx, 0.0, -1.8); ob.add(sp);
    }
  }

  // =========================================================================
  // 5. TABRIS SUPERMARKET ENTRANCE PORTICO (Stavropolskaya, 222)
  //    Flushed cleanly onto the true south facade of OSM building (-306.2, -745.0):
  //    edge (-278.1, -719.3) -> (-341.5, -759.6), outward normal (-0.536, +0.844), +7m off road!
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-310.8, -737.9, 0.0);
    const tb = new THREE.Group();
    tb.position.set(wx, wy, wz);
    tb.rotation.y = -0.566;
    root.add(tb);

    // Forest-green modernist entrance portico hugging the real Tabris building facade
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(24.0, 1.25, 2.8), tabrisGreenMat);
    canopy.position.set(0, 4.45, 0); canopy.castShadow = true; tb.add(canopy);
    for (const cx2 of [-10.8, -3.6, 3.6, 10.8]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.42, 4.45, 0.42), creamStoneMat);
      col.position.set(cx2, 2.22, 1.15); col.castShadow = true; tb.add(col);
    }
    const showcase = new THREE.Mesh(new THREE.BoxGeometry(22.4, 3.6, 0.28), warmGlassMat);
    showcase.position.set(0, 1.9, -1.18); tb.add(showcase);

    const tabrisTex = makeBannerTex('ТАБРИС', 'СУПЕРМАРКЕТ · СТАВРОПОЛЬСКАЯ, 222', '#134430', '#f6efe0', '#d4b26a');
    addSignPlane(tb, tabrisTex, 15.5, 2.0, 0, 5.15, 1.46, 0);
  }

  // =========================================================================
  // 6. TSVETOCHNY RYNOK (FLOWER MARKET PAVILION at Stasova / Stavropolskaya)
  //    Tucked safely back off the side street (+5m clearance!)
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-930.0, -1045.0, 0.0);
    const fm = new THREE.Group();
    fm.position.set(wx, wy, wz);
    fm.rotation.y = 0.30;
    root.add(fm);

    const awning = new THREE.Mesh(new THREE.BoxGeometry(15.0, 0.42, 3.6), new THREE.MeshStandardMaterial({ color: 0x265c42, roughness: 0.65 }));
    awning.position.set(0, 3.25, 0); awning.castShadow = true; fm.add(awning);
    for (const fx of [-6.9, -2.3, 2.3, 6.9]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.25, 6), darkSteelMat);
      p.position.set(fx, 1.62, 1.55); fm.add(p);
    }
    // Tiered flower buckets bursting with bright Kuban roses, tulips & chrysanthemums!
    const flowerCols = [0xe63946, 0xf6c938, 0xd862b4, 0xf48436, 0xf8f4ec];
    for (let i = 0; i < 10; i++) {
      const x = -5.85 + i * 1.30;
      const stand = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.70, 1.0), woodMat);
      stand.position.set(x, 0.35, 0.65); fm.add(stand);
      const blooms = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.44, 0),
        new THREE.MeshStandardMaterial({ color: flowerCols[i % flowerCols.length], roughness: 0.68 })
      );
      blooms.scale.set(1.2, 0.76, 1.05);
      blooms.position.set(x, 0.94, 0.65); fm.add(blooms);
    }
    const fmTex = makeBannerTex('ЦВЕТОЧНЫЙ РЫНОК', 'СВЕЖИЕ БУКЕТЫ · 24 ЧАСА · СТАСОВА', '#7d2048', '#fff5f8', '#f5c656');
    addSignPlane(fm, fmTex, 10.8, 1.6, 0, 4.05, 1.84, 0);
  }

  // =========================================================================
  // 7. GEORGI DIMITROV SQUARE & RENOVATED BULGARIA CINEMA FORECOURT
  //    Paved geometric plaza, Monument to Georgi Dimitrov, benches, flowerbeds & warm bollard lanterns!
  //    Exact OSM center right in front of Bulgaria Cinema (-1394.8, -960.4, facing North toward Stavropolskaya)
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-1383.5, -1006.0, 0.06);
    const sq = new THREE.Group();
    sq.position.set(wx, wy, wz);
    sq.rotation.y = Math.atan2(0.296, -0.955); // aligned cleanly with Bulgaria Cinema facade!
    root.add(sq);

    // Geometric paved tile plaza (46m wide x 48m deep) with raised granite perimeter border
    const plazaMat = new THREE.MeshStandardMaterial({ map: makePlazaTileTex(), roughness: 0.78, metalness: 0.04 });
    const plaza = new THREE.Mesh(new THREE.BoxGeometry(46.0, 0.24, 48.0), plazaMat);
    plaza.position.set(0, 0.0, 0); plaza.receiveShadow = true; sq.add(plaza);

    // Monument to Georgi Dimitrov (Памятник Георгию Димитрову) on polished granite pedestal!
    const pedBase = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.65, 3.8), graniteMat);
    pedBase.position.set(-12.5, 0.42, 8.5); pedBase.receiveShadow = true; sq.add(pedBase);
    const pedCol = new THREE.Mesh(new THREE.BoxGeometry(1.65, 3.1, 1.65), new THREE.MeshStandardMaterial({ color: 0x5c3630, roughness: 0.38, metalness: 0.14 }));
    pedCol.position.set(-12.5, 2.25, 8.5); pedCol.castShadow = true; sq.add(pedCol);
    const bust = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.68, 1.25, 10), bronzeMat);
    bust.position.set(-12.5, 4.35, 8.5); bust.castShadow = true; sq.add(bust);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 8), bronzeMat);
    head.position.set(-12.5, 5.22, 8.5); sq.add(head);
    const monTex = makeBannerTex('ГЕОРГИЙ ДИМИТРОВ', 'ПЛОЩАДЬ ИМ. ДИМИТРОВА', '#2c1e1c', '#f8e6be', '#d8ae56');
    addSignPlane(sq, monTex, 1.5, 0.48, -12.5, 2.4, 9.35, 0);
    // Feathery Blue Spruces framing Georgi Dimitrov Square & Bulgaria Cinema forecourt!
    for (const [sx, sz, sc] of [[-18.5, 12.5, 1.08], [18.5, 12.5, 1.05], [-18.5, -14.5, 1.12], [18.5, -14.5, 1.10]]) {
      const sp = createRealisticBlueSpruce(sc, sx + sz);
      sp.position.set(sx, 0.10, sz); sq.add(sp);
    }

    // Terraced granite flowerbeds with bright blooms flanking the main entrance promenade
    for (const fx of [-15.5, 15.5]) {
      for (const fz of [-8.0, 10.0]) {
        const bed = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.48, 4.2), graniteMat);
        bed.position.set(fx, 0.32, fz); bed.receiveShadow = true; sq.add(bed);
        const shrub = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.36, 3.6), hedgeMat);
        shrub.position.set(fx, 0.68, fz); sq.add(shrub);
        for (let b = 0; b < 5; b++) {
          const bl = new THREE.Mesh(
            new THREE.SphereGeometry(0.24, 6, 5),
            new THREE.MeshStandardMaterial({ color: (b % 2 === 0 ? 0xe84855 : 0xf6c938), roughness: 0.65 })
          );
          bl.position.set(fx - 1.8 + b * 0.9, 0.95, fz + ((b % 2) ? 0.5 : -0.5));
          sq.add(bl);
        }
      }
    }

    // Modern wooden-slat benches + warm glowing architectural park bollards lining the plaza
    for (const bx of [-11.0, 11.0]) {
      for (const bz of [-12.0, -2.0, 8.0, 17.0]) {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.10, 2.4), woodMat);
        seat.position.set(bx, 0.58, bz); seat.castShadow = true; sq.add(seat);
        const leg1 = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.48, 0.12), darkSteelMat);
        leg1.position.set(bx, 0.32, bz - 0.95); sq.add(leg1);
        const leg2 = leg1.clone(); leg2.position.z = bz + 0.95; sq.add(leg2);

        // Glowing park bollard lantern beside each bench
        const bolBody = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 1.05, 8), darkSteelMat);
        bolBody.position.set(bx + (bx < 0 ? -1.2 : 1.2), 0.62, bz); sq.add(bolBody);
        const bolCap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.24, 8), bollardGlowMat);
        bolCap.position.set(bx + (bx < 0 ? -1.2 : 1.2), 1.18, bz); sq.add(bolCap);
      }
    }
  }

  // =========================================================================
  // 8. VKUSNOLYUBOV & BURGAS / TANUKI FACADE SIGNAGE ACROSS STAVROPOLSKAYA
  //    Flushed strictly onto south wall of OSM corner building (-1309.2, -1159.4), zero road overhang!
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-1311.2, -1152.2, 0.0);
    const vk = new THREE.Group();
    vk.position.set(wx, wy, wz);
    vk.rotation.y = -0.276;
    root.add(vk);

    const kRoof = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.28, 1.6), darkSteelMat);
    kRoof.position.set(0, 3.6, 0.6); vk.add(kRoof);
    const vkTex = makeBannerTex('ВКУСНОЛЮБОВ', 'КУБАНСКИЕ БЛИНЫ · КОФЕ', '#a83c18', '#fff4d4', '#f6c844');
    addSignPlane(vk, vkTex, 5.2, 1.05, -3.1, 4.2, 1.44, 0);
    const bgTex = makeBannerTex('РЕСТОРАН БУРГАС · ТАНУКИ', 'СТАВРОПОЛЬСКАЯ / БУРГАССКАЯ', '#2a1d2e', '#fff2d8', '#e4a652');
    addSignPlane(vk, bgTex, 6.4, 1.15, 2.9, 4.25, 1.44, 0);
  }

  // =========================================================================
  // 9. CHERYOMUSHKI RESIDENTIAL FRONT-YARD PALISADNIKS (палисадники под окнами хрущёвок)
  //    Low classic green metal yard fences + lush flowering lilac/rose bushes along Dimitrov Sq & Stavropolskaya!
  // =========================================================================
  {
    const palFenceMat = new THREE.MeshStandardMaterial({ color: 0x2a5438, roughness: 0.56, metalness: 0.42 });
    const palZones = [
      // Brick Khrushchevkas framing Bulgaria / Georgi Dimitrov Square
      { px: -1352, pz: -942,  yaw: 0.28, len: 22 },
      { px: -1442, pz: -992,  yaw: 1.85, len: 28 },
      { px: -1344, pz: -1042, yaw: 0.28, len: 22 },
      // Residential front yards along Stavropolskaya near Stasova & Kubanskaya
      { px: -858,  pz: -944,  yaw: 1.24, len: 28 },
      { px: -788,  pz: -918,  yaw: 1.24, len: 24 },
      { px: -642,  pz: -862,  yaw: 1.08, len: 24 },
    ];
    const lilacCols = [0xc27ce0, 0xf27894, 0xf6c938, 0xf5eff7, 0xe84855];
    const postGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.68, 5);
    const shrubGeo = new THREE.DodecahedronGeometry(0.68, 0);
    const bloomGeo = new THREE.SphereGeometry(0.16, 5, 5);

    palZones.forEach((pz, zi) => {
      const [wx, wy, wz] = toWorld(pz.px, pz.pz, 0.02);
      const grp = new THREE.Group();
      grp.position.set(wx, wy, wz);
      grp.rotation.y = pz.yaw;
      root.add(grp);

      // Low classic Soviet green horizontal palisadnik rail & posts
      const railTop = new THREE.Mesh(new THREE.BoxGeometry(pz.len, 0.05, 0.05), palFenceMat);
      railTop.position.set(0, 0.62, 0); grp.add(railTop);
      const railBot = new THREE.Mesh(new THREE.BoxGeometry(pz.len, 0.04, 0.04), palFenceMat);
      railBot.position.set(0, 0.28, 0); grp.add(railBot);
      for (let x = -pz.len * 0.5; x <= pz.len * 0.5 + 0.1; x += 2.6) {
        const p = new THREE.Mesh(postGeo, palFenceMat);
        p.position.set(x, 0.34, 0); grp.add(p);
      }

      // Lush flowering bushes (lilac, roses, boxwood) tucked behind the low yard fence
      for (let x = -pz.len * 0.44; x <= pz.len * 0.44; x += 3.2) {
        const sh = new THREE.Mesh(shrubGeo, hedgeMat);
        sh.scale.set(1.25, 0.85, 1.1);
        sh.position.set(x, 0.52, -0.95);
        sh.castShadow = true;
        grp.add(sh);

        const bMat = new THREE.MeshStandardMaterial({ color: lilacCols[(zi + Math.abs(Math.round(x))) % lilacCols.length], roughness: 0.68 });
        for (const [bx, by, bz] of [[-0.28, 0.92, -0.82], [0.24, 0.86, -1.04], [0.02, 1.02, -0.92]]) {
          const fl = new THREE.Mesh(bloomGeo, bMat);
          fl.position.set(x + bx, by, bz);
          grp.add(fl);
        }
      }
    });
  }

  function setTimeMode(mode) {
    const sEm = mode === 'day' ? 0.14 : mode === 'sunset' ? 0.56 : 0.92;
    for (const m of signMats) m.emissiveIntensity = sEm;
    warmGlassMat.emissiveIntensity = mode === 'day' ? 0.10 : mode === 'sunset' ? 0.50 : 0.85;
    bollardGlowMat.emissiveIntensity = mode === 'day' ? 0.12 : mode === 'sunset' ? 0.65 : 1.10;
  }

  return { root, setTimeMode };
}
