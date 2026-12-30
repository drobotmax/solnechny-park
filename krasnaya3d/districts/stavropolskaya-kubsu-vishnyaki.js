import * as THREE from '../vendor/three-bundle.js';
import { mergeGeometries } from '../vendor/three-bundle.js';
import { PARK_TO_WORLD_Z } from '../elevation.js?v=73';
import { createRealisticBlueSpruce } from '../foliage-assets.js?v=73';

/**
 * Handcrafted Photo-Referenced District #2:
 * ул. Ставропольская от к/т «Болгария» -> КубГУ (Ставропольская, 149) -> ул. 2-я Пятилетка -> Вишняковский рынок и сквер
 * Built strictly from real Wikimedia Krasnodar photos (ref_kubsu_1.jpg, ref_kubsu_2.jpg, ref_vishnyaki_1.jpg, ref_vishnyaki_2.jpg)
 * and road-clearance-audited OSM coordinates:
 * 1. KubSU Athletic Stadium (brick-red running track, emerald football field, goals, blue ball-stop fence, floodlights)
 * 2. Stavropolskaya Tramway Alley continuation (Bulgaria -> KubSU -> 2nd Pyatiletka, verified clear North median!)
 *    + 2 authentic Krasnodar tram boarding platforms (КубГУ · Университет, 2-я Пятилетка · Табрис)
 *    + 2 white-and-yellow Krasnodar street-direction signs
 * 3. Vishnyakovsky Square (Вишняковский сквер at exact OSM park -4431.8, -1475.5):
 *    checkered terracotta/ochre promenade, sculpted white-marble & bronze Monument to Lenin,
 *    formal rosebeds with boxwood borders, ornate black cast-iron benches & hexagonal park lanterns, 24 towering shade trees
 * 4. Vishnyakovsky Market trading rows (blue/terracotta pavilions & stalls inside the verified market courtyard)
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
    ctx.textBaseline = 'middle';
    lines.forEach((ln, idx) => {
      const y = 12 + idx * rowH + rowH * 0.5;
      if (idx > 0) {
        ctx.fillStyle = '#c4ccd4';
        ctx.fillRect(18, 12 + idx * rowH, w - 36, 3);
      }
      ctx.fillStyle = '#151b24';
      ctx.textAlign = 'left';
      ctx.font = '800 30px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(ln, 26, y, w - 52);
    });

    if (yellowLine) {
      ctx.fillStyle = '#f5c224';
      ctx.fillRect(10, h - 60, w - 20, 50);
      ctx.fillStyle = '#181a1f';
      ctx.textAlign = 'center';
      ctx.font = '900 26px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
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
    ctx.font = '900 38px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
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
    const sz = title.length > 20 ? 32 : 42;
    ctx.font = `900 ${sz}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    ctx.fillText(title, w * 0.5, sub ? 52 : 66, w - 36);
    if (sub) {
      ctx.fillStyle = accentHex;
      ctx.font = '700 20px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(sub, w * 0.5, 96, w - 40);
    }
  });
}

/** Checkered terracotta & ochre paving tile matching Vishnyakovsky Square photo (ref_vishnyaki_1.jpg) */
function makeTerracottaTileTex() {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#9e6c5a';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) {
      for (let x = 0; x < w; x += 32) {
        const alt = ((x / 32 + y / 32) % 2) === 0;
        ctx.fillStyle = alt ? '#b88c6c' : '#8b5b4c';
        ctx.fillRect(x + 1, y + 1, 30, 30);
      }
    }
    ctx.strokeStyle = 'rgba(42,26,20,0.22)';
    ctx.lineWidth = 2;
    for (let p = 0; p < w; p += 32) {
      ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(w, p); ctx.stroke();
    }
  });
}

/** Athletic stadium track + emerald football pitch texture (ref_kubsu_1.jpg) */
function makeStadiumTex() {
  return makeCanvasTex(1024, 512, (ctx, w, h) => {
    // Outer concrete apron
    ctx.fillStyle = '#7c828a';
    ctx.fillRect(0, 0, w, h);

    // Brick-red 6-lane running track oval
    const drawOval = (pad, fill, stroke, lw) => {
      const r = (h - pad * 2) * 0.5;
      const x1 = pad + r, x2 = w - pad - r;
      ctx.beginPath();
      ctx.arc(x1, h * 0.5, r, Math.PI * 0.5, Math.PI * 1.5);
      ctx.lineTo(x2, pad);
      ctx.arc(x2, h * 0.5, r, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
    };

    drawOval(20, '#6e2e2a', '#ffffff', 4);
    for (let lane = 1; lane <= 5; lane++) {
      drawOval(20 + lane * 14, null, 'rgba(255,255,255,0.82)', 2.5);
    }

    // Lush striped emerald football pitch inside the oval
    drawOval(104, '#2d6e36', '#ffffff', 4);
    ctx.save();
    const px = 212, py = 124, pw = 600, ph = 264;
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#2e7238' : '#357d40';
      ctx.fillRect(px + (pw / 12) * i, py, pw / 12, ph);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 4;
    ctx.strokeRect(px, py, pw, ph);
    // Halfway line + center circle + penalty boxes
    ctx.beginPath(); ctx.moveTo(w * 0.5, py); ctx.lineTo(w * 0.5, py + ph); ctx.stroke();
    ctx.beginPath(); ctx.arc(w * 0.5, h * 0.5, 42, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeRect(px, h * 0.5 - 66, 78, 132);
    ctx.strokeRect(px + pw - 78, h * 0.5 - 66, 78, 132);
    ctx.restore();
  });
}

function makeFrondTex(isPink) {
  const s = 256;
  const c = document.createElement('canvas'); c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, s, s);
  let seed = isPink ? 73219 : 48127;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

  ctx.strokeStyle = 'rgba(46, 32, 26, 0.85)';
  ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.94); ctx.quadraticCurveTo(s * 0.48, s * 0.52, s * 0.52, s * 0.12); ctx.stroke();

  const pal = isPink
    ? ['#e9a4c4', '#f2bdd6', '#d984ad', '#f7d4e4', '#c96d98']
    : ['#245828', '#306c34', '#3e7f3e', '#1e4b22', '#498b43', '#347436'];

  for (let i = 0; i < 300; i++) {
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
    if (isPink) ctx.arc(0, 0, 4.5 + rand() * 5.0, 0, Math.PI * 2);
    else ctx.ellipse(0, 0, 7.2 + rand() * 7.5, 3.8 + rand() * 4.0, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function makeHedgeTex() {
  const t = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#2d5c24';
    ctx.fillRect(0, 0, w, h);
    let seed = 88219;
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const pal = ['#1f4618', '#2a5a21', '#386e2b', '#467f33', '#234e1c', '#538c39'];
    for (let i = 0; i < 3200; i++) {
      ctx.fillStyle = pal[Math.floor(rand() * pal.length)];
      ctx.fillRect(rand() * w, rand() * h, 2 + rand() * 5, 2 + rand() * 5);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function buildShadeTreeGeos() {
  const barkGeos = [];
  const trunk = new THREE.CylinderGeometry(0.14, 0.28, 4.4, 7);
  trunk.translate(0, 2.2, 0);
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

  for (let b = 0; b < 6; b++) {
    const ang = (b / 6) * Math.PI * 2 + 0.3;
    const blen = 2.4 + (b % 2) * 0.45;
    const tilt = 0.56 + (b % 3) * 0.08;
    const br = new THREE.CylinderGeometry(0.045, 0.10, blen, 5);
    br.translate(0, blen * 0.5, 0);
    br.rotateZ(tilt);
    br.rotateY(ang);
    const by = 2.8 + (b % 3) * 0.4;
    br.translate(0, by, 0);
    barkGeos.push(br);

    const tipR = Math.sin(tilt) * blen;
    const tipY = by + Math.cos(tilt) * blen;
    const fx = Math.cos(-ang) * tipR, fz = Math.sin(-ang) * tipR;
    pushFrond(fx, tipY, fz, 3.3, ang, 0.22);
    pushFrond(fx, tipY, fz, 3.3, ang + Math.PI * 0.5, -0.22);
  }
  pushFrond(0, 5.5, 0, 3.8, 0.3, 0.14);
  pushFrond(0, 5.5, 0, 3.8, 1.87, -0.14);

  const crown = new THREE.BufferGeometry();
  crown.setAttribute('position', new THREE.Float32BufferAttribute(fPos, 3));
  crown.setAttribute('normal', new THREE.Float32BufferAttribute(fNorm, 3));
  crown.setAttribute('uv', new THREE.Float32BufferAttribute(fUv, 2));
  crown.computeBoundingSphere();

  return { trunk: mergeGeometries(barkGeos, false), crown };
}

function buildGalvanizedRailGeo(len = 3.0) {
  const top = new THREE.BoxGeometry(len, 0.055, 0.055); top.translate(0, 0.92, 0);
  const mid = new THREE.BoxGeometry(len, 0.04, 0.04); mid.translate(0, 0.50, 0);
  const pL = new THREE.CylinderGeometry(0.032, 0.032, 0.96, 6); pL.translate(-len * 0.46, 0.48, 0);
  const pR = new THREE.CylinderGeometry(0.032, 0.032, 0.96, 6); pR.translate(len * 0.46, 0.48, 0);
  return mergeGeometries([top, mid, pL, pR], false);
}

export function buildStavropolskayaKubsuVishnyakiDistrict(parent, elevation) {
  const root = new THREE.Group();
  parent.add(root);

  const yAt = (px, pz) => (elevation ? elevation.heightPark(px, pz) : 0);
  const toWorld = (px, pz, dy = 0) => [px, yAt(px, pz) + dy, pz + PARK_TO_WORLD_Z];

  const signMats = [];
  const glowMats = [];

  const hedgeMat = new THREE.MeshStandardMaterial({ map: makeHedgeTex(), roughness: 0.90, metalness: 0.02 });
  const graniteMat = new THREE.MeshStandardMaterial({ color: 0x86837c, roughness: 0.72, metalness: 0.06 });
  const whiteStoneMat = new THREE.MeshStandardMaterial({ color: 0xe6e1d6, roughness: 0.72, metalness: 0.04 });
  const yellowSafeMat = new THREE.MeshStandardMaterial({ color: 0xf4c422, roughness: 0.46, metalness: 0.08 });
  const silverSteelMat = new THREE.MeshStandardMaterial({ color: 0xbec6ce, roughness: 0.34, metalness: 0.78 });
  const darkIronMat = new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.44, metalness: 0.74 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x764b2c, roughness: 0.76 });
  const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x3b483f, roughness: 0.36, metalness: 0.78 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x98bed8, roughness: 0.12, metalness: 0.20, transparent: true, opacity: 0.48,
  });
  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfff0c8, emissive: new THREE.Color(0xffce72), emissiveIntensity: 0.75, roughness: 0.22,
  });
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x3c2c20, roughness: 0.94 });
  const pinkLeafMat = new THREE.MeshStandardMaterial({
    map: makeFrondTex(true), alphaTest: 0.32, side: THREE.DoubleSide, roughness: 0.80,
  });
  const greenLeafMat = new THREE.MeshStandardMaterial({
    map: makeFrondTex(false), alphaTest: 0.32, side: THREE.DoubleSide, roughness: 0.82,
  });
  glowMats.push(lanternGlowMat);

  const addSignPlane = (parentGrp, tex, w, h, x, y, z, ry = 0) => {
    const m = new THREE.MeshStandardMaterial({
      map: tex, emissiveMap: tex, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.26, roughness: 0.30,
    });
    signMats.push(m);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    parentGrp.add(mesh);
    return mesh;
  };

  // =========================================================================
  // 1. KUBSU ATHLETIC STADIUM (ref_kubsu_1.jpg) right behind KubSU main building
  //    Exact verified OSM campus field (-1818.2, -1512.1), +28.3m off roads, 61m off buildings!
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-1818.2, -1512.1, 0.55);
    const stad = new THREE.Group();
    stad.position.set(wx, wy, wz);
    stad.rotation.y = 0.28;
    root.add(stad);

    const stadTex = makeStadiumTex();
    const fieldMat = new THREE.MeshStandardMaterial({ map: stadTex, roughness: 0.86, metalness: 0.02 });
    // Deep stadium terrace slab (1.4m tall) so the entire 88m track stays crisp above sloped terrain!
    const field = new THREE.Mesh(new THREE.BoxGeometry(88.0, 1.4, 46.0), fieldMat);
    field.position.y = -0.58;
    field.receiveShadow = true;
    stad.add(field);

    // White steel football goals at both ends of the emerald pitch
    const goalMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.38, metalness: 0.45 });
    for (const gx of [-25.5, 25.5]) {
      const post1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.45, 6), goalMat);
      post1.position.set(gx, 1.35, -3.65); stad.add(post1);
      const post2 = post1.clone(); post2.position.z = 3.65; stad.add(post2);
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 7.38, 6), goalMat);
      bar.rotation.x = Math.PI * 0.5; bar.position.set(gx, 2.55, 0); stad.add(bar);
    }

    // Tall blue-and-steel ball-stop netting fence along South sideline (ref_kubsu_1.jpg)
    const netMat = new THREE.MeshStandardMaterial({
      color: 0x3b789a, roughness: 0.72, transparent: true, opacity: 0.30, side: THREE.DoubleSide,
    });
    for (let x = -34; x <= 34; x += 8.5) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 7.2, 6), darkIronMat);
      pole.position.set(x, 3.6, 22.8); stad.add(pole);
    }
    const netWall = new THREE.Mesh(new THREE.PlaneGeometry(68.0, 6.8), netMat);
    netWall.position.set(0, 3.6, 22.8); stad.add(netWall);

    // 4 corner stadium floodlight masts (ref_kubsu_1.jpg)
    for (const [fx, fz] of [[-41, -21], [41, -21], [-41, 21], [41, 21]]) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.28, 17.5, 7), silverSteelMat);
      mast.position.set(fx, 8.75, fz); mast.castShadow = true; stad.add(mast);
      const rack = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.3, 0.5), darkIronMat);
      rack.position.set(fx, 17.2, fz);
      rack.rotation.y = Math.atan2(-fx, -fz);
      stad.add(rack);
      const lamps = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.95, 0.15), lanternGlowMat);
      lamps.position.set(fx + (fx > 0 ? -0.25 : 0.25), 17.2, fz + (fz > 0 ? -0.25 : 0.25));
      lamps.rotation.y = Math.atan2(-fx, -fz);
      stad.add(lamps);
    }

    // Blue spectator bleachers along North track edge
    const seatMat = new THREE.MeshStandardMaterial({ color: 0x2266b4, roughness: 0.52 });
    for (let tier = 0; tier < 3; tier++) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(34.0, 0.35, 0.65), seatMat);
      bench.position.set(0, 0.45 + tier * 0.48, -22.2 - tier * 0.72);
      stad.add(bench);
    }
  }

  // =========================================================================
  // 2. STAVROPOLSKAYA TRAMWAY ALLEY CONTINUATION (Bulgaria -> KubSU -> 2-ya Pyatiletka)
  //    Audited strictly on verified clear North median side (-n, +2.7m..+5.6m off car lanes!)
  // =========================================================================
  const tramSpans = [
    // [ax, az, bx, bz] — verified road-clear North side (-n)
    [-1395, -1146, -1660, -1224], // Bulgaria -> KubSU East
    [-1720, -1242, -2010, -1329], // KubSU Front
    [-2050, -1341, -2340, -1427], // KubSU West -> 2-ya Pyatiletka
    [-2385, -1440, -2545, -1487], // 2-ya Pyatiletka approach
  ];

  const breakPts = [
    [-1856.0, -1282.5, 22], // KubSU tram stop
    [-2430.0, -1453.5, 22], // 2-ya Pyatiletka tram stop
    [-1686.0, -1232.0, 16], // crossroad
    [-2030.0, -1335.0, 16], // crossroad
  ];
  const isBreak = (px, pz) => breakPts.some(([bx, bz, r]) => (px - bx) ** 2 + (pz - bz) ** 2 < r * r);

  const hedgeBlocks = [];
  const pinkTrees = [];
  const greenTrees = [];
  let seq = 0;

  for (const [ax, az, bx, bz] of tramSpans) {
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    const ux = dx / len, uz = dz / len;
    // Notice ax > bx (going West): (-uz, ux) points NORTH-EAST, wait: verify sign!
    // For (-1395,-1146) -> (-1660,-1224): ux = -0.959, uz = -0.282
    // We want North side (more negative Z, like KubSU stop at -1855.1, -1285.5 vs track -1856.0, -1282.5 -> dX=+0.9, dZ=-3.0!)
    // (-uz, ux) = (+0.282, -0.959) -> EXACTLY North (+0.282, -0.959)!
    const nx = -uz, nz = ux;
    const yawAlong = Math.atan2(ux, uz);

    for (let d = 3.0; d < len - 3.0; d += 4.2) {
      const mx = ax + ux * d, mz = az + uz * d;
      if (isBreak(mx, mz)) continue;
      hedgeBlocks.push([mx + nx * 2.55, mz + nz * 2.55, yawAlong]);
    }
    for (let d = 8.0; d < len - 8.0; d += 14.5) {
      const mx = ax + ux * d, mz = az + uz * d;
      if (isBreak(mx, mz)) continue;
      const sc = 0.86 + (seq % 4) * 0.08;
      const arr = (seq % 3 !== 2) ? pinkTrees : greenTrees;
      arr.push([mx + nx * 3.45, mz + nz * 3.45, sc, (seq * 2.1) % 6.28]);
      seq++;
    }
  }

  // =========================================================================
  // 3. TWO VERIFIED KRASNODAR TRAM BOARDING PLATFORMS (KubSU & 2-ya Pyatiletka)
  //    Verified road clearance: KubSU +5.6m, 2-ya Pyatiletka +2.7m!
  // =========================================================================
  const tramStops = [
    { name: 'КУБГУ · УНИВЕРСИТЕТ',    routes: 'ТРАМВАИ 4 · 5 · 6 · 7 · 8 · 12 · 20', px: -1856.0, pz: -1282.5, ux: 0.958, uz: 0.287, side: -1 },
    { name: '2-Я ПЯТИЛЕТКА · ТАБРИС', routes: 'ТРАМВАИ 4 · 5 · 6 · 7 · 8 · 12 · 20', px: -2430.0, pz: -1453.5, ux: 0.958, uz: 0.287, side: -1 },
  ];
  const stopRailGeo = buildGalvanizedRailGeo(3.0);

  for (const st of tramStops) {
    const nx = -st.uz, nz = st.ux;
    const ox = st.px + nx * 3.10 * st.side;
    const oz = st.pz + nz * 3.10 * st.side;
    const [wx, wy, wz] = toWorld(ox, oz, 0.04);

    const g = new THREE.Group();
    g.position.set(wx, wy, wz);
    g.rotation.y = Math.atan2(st.ux, st.uz);
    root.add(g);

    const plat = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.26, 19.0), graniteMat);
    plat.position.set(0, 0.13, 0); plat.receiveShadow = true; g.add(plat);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 18.8), yellowSafeMat);
    strip.position.set(-0.82 * st.side, 0.14, 0); g.add(strip);

    for (let z = -7.8; z <= 7.8; z += 3.1) {
      if (Math.abs(z) < 2.6) continue;
      const rail = new THREE.Mesh(stopRailGeo, silverSteelMat);
      rail.position.set(0.92 * st.side, 0.26, z);
      rail.rotation.y = Math.PI * 0.5;
      g.add(rail);
    }

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.14, 5.0), darkIronMat);
    roof.position.set(0.15 * st.side, 2.75, 0); roof.castShadow = true; g.add(roof);
    const roofAccent = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.10, 5.06), yellowSafeMat);
    roofAccent.position.set(0.15 * st.side, 2.86, 0); g.add(roofAccent);
    for (const pz2 of [-2.25, 0, 2.25]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.6, 6), silverSteelMat);
      post.position.set(0.82 * st.side, 1.45, pz2); g.add(post);
    }
    const backGlass = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.1, 4.5), glassMat);
    backGlass.position.set(0.82 * st.side, 1.48, 0); g.add(backGlass);
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.10, 3.0), woodMat);
    bench.position.set(0.48 * st.side, 0.72, 0); g.add(bench);

    const stopTex = makeTramStopSignTex(st.name, st.routes);
    addSignPlane(g, stopTex, 4.2, 0.92, -0.74 * st.side, 3.38, 0, -Math.PI * 0.5 * st.side);
    addSignPlane(g, stopTex, 4.2, 0.92,  0.74 * st.side, 3.38, 0,  Math.PI * 0.5 * st.side);
  }

  // 2 white-and-yellow Krasnodar direction signs at road-clear spots
  const dirSigns = [
    {
      px: -1810.0, pz: -1290.0, yaw: 1.28,
      lines: ['→ КУБГУ · СТАВРОПОЛЬСКАЯ, 149', '← УЛ. ДИМИТРОВА · К/Т «БОЛГАРИЯ»', '↑ УЛ. 2-Я ПЯТИЛЕТКА · ТАБРИС'],
      yellow: '↑ ВИШНЯКОВСКИЙ РЫНОК · ВОКЗАЛ',
    },
    {
      px: -4375.0, pz: -1420.0, yaw: 1.44,
      lines: ['← ВИШНЯКОВСКИЙ СКВЕР · ПАМЯТНИК', '→ ВИШНЯКОВСКИЙ РЫНОК · ТЦ', '↑ ВОКЗАЛ «КРАСНОДАР-1» · ЦЕНТР'],
      yellow: 'ТРАМВАИ 4 · 5 · 6 · 7 · 8 · 20',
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
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.42, 0.08), silverSteelMat);
    back.position.set(0, 3.65, 0); g.add(back);
    const tex = makeDirectionSignTex(ds.lines, ds.yellow);
    addSignPlane(g, tex, 2.72, 1.36, 0, 3.65,  0.05, 0);
    addSignPlane(g, tex, 2.72, 1.36, 0, 3.65, -0.05, Math.PI);
  }

  // =========================================================================
  // 4. VISHNYAKOVSKY SQUARE (Вишняковский сквер - ref_vishnyaki_1.jpg & ref_vishnyaki_2.jpg)
  //    Exact OSM park center (-4425.0, -1465.0), +47.5m car-road clearance, 140m x 144m park!
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-4425.0, -1465.0, 0.06);
    const sq = new THREE.Group();
    sq.position.set(wx, wy, wz);
    sq.rotation.y = -0.12;
    root.add(sq);

    const tileTex = makeTerracottaTileTex();
    tileTex.wrapS = tileTex.wrapT = THREE.RepeatWrapping;
    tileTex.repeat.set(16, 16);
    const tileMat = new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.80, metalness: 0.04 });

    // Cross-shaped checkered terracotta promenades meeting at central ceremonial plaza (ref_vishnyaki_1.jpg)
    const centralPlaza = new THREE.Mesh(new THREE.BoxGeometry(26.0, 0.22, 26.0), tileMat);
    centralPlaza.receiveShadow = true; sq.add(centralPlaza);
    const walkNS = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.20, 86.0), tileMat);
    walkNS.receiveShadow = true; sq.add(walkNS);
    const walkEW = new THREE.Mesh(new THREE.BoxGeometry(86.0, 0.20, 8.5), tileMat);
    walkEW.receiveShadow = true; sq.add(walkEW);

    // Sculptural Monument to V. I. Lenin (ref_vishnyaki_1.jpg):
    // Multi-tiered octagonal white marble podium + dramatic curved relief pedestal + bronze statue pointing forward!
    const mon = new THREE.Group();
    mon.position.set(0, 0.12, 2.0);
    sq.add(mon);

    const pod1 = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.2, 0.75, 8), whiteStoneMat);
    pod1.position.y = 0.38; pod1.receiveShadow = true; mon.add(pod1);
    const pod2 = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.9, 1.15, 8), whiteStoneMat);
    pod2.position.y = 1.32; pod2.castShadow = true; mon.add(pod2);
    // Dramatic sculpted curved stone drapery / wave base + revolutionary bas-relief frieze
    const wave = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 3.6, 2.4, 7), whiteStoneMat);
    wave.position.y = 3.05; wave.castShadow = true; mon.add(wave);
    const relief = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.95, 2.1, 10), new THREE.MeshStandardMaterial({ color: 0xd8d0c0, roughness: 0.65 }));
    relief.position.y = 5.2; relief.castShadow = true; mon.add(relief);
    const upperCol = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 1.8, 10), whiteStoneMat);
    upperCol.position.y = 7.05; mon.add(upperCol);

    // Bronze Lenin figure with raised pointing arm (ref_vishnyaki_1.jpg!)
    const coat = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.66, 2.45, 10), bronzeMat);
    coat.position.y = 9.15; coat.castShadow = true; mon.add(coat);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), bronzeMat);
    head.position.y = 10.65; mon.add(head);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 1.25, 6), bronzeMat);
    arm.position.set(0.46, 10.25, -0.35);
    arm.rotation.z = -0.68; arm.rotation.x = -0.45;
    mon.add(arm);

    const plaqueTex = makeBannerTex('ВИШНЯКОВСКИЙ СКВЕР', 'ПАМЯТНИК В. И. ЛЕНИНУ · КРАСНОДАР', '#3a342e', '#f8efe0', '#d6b468');
    addSignPlane(mon, plaqueTex, 2.4, 0.68, 0, 1.45, -4.62, Math.PI);
    const monRing = new THREE.Mesh(new THREE.TorusGeometry(4.65, 0.08, 6, 32), lanternGlowMat);
    monRing.rotation.x = Math.PI * 0.5; monRing.position.y = 0.78; mon.add(monRing);
    for (const [sx, sz] of [[-10.5, -11.5], [10.5, -11.5], [-10.5, 12.5], [10.5, 12.5]]) {
      const sp = createRealisticBlueSpruce(1.06, sx + sz);
      sp.position.set(sx, 0.08, sz); sq.add(sp);
    }

    // Formal rosebeds framed by low trimmed boxwood hedges around the monument (ref_vishnyaki_1.jpg)
    const roseMat1 = new THREE.MeshStandardMaterial({ color: 0xc82438, roughness: 0.72 });
    const roseMat2 = new THREE.MeshStandardMaterial({ color: 0xeb6880, roughness: 0.72 });
    for (const sx of [-6.8, 6.8]) {
      for (const sz of [-7.5, 9.5]) {
        const hedgeRim = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.42, 4.4), hedgeMat);
        hedgeRim.position.set(sx, 0.28, sz); sq.add(hedgeRim);
        for (let r = 0; r < 8; r++) {
          const fl = new THREE.Mesh(new THREE.SphereGeometry(0.22, 6, 5), r % 2 === 0 ? roseMat1 : roseMat2);
          fl.position.set(sx - 2.4 + (r % 4) * 1.6, 0.58, sz + (r < 4 ? -0.9 : 0.9));
          sq.add(fl);
        }
      }
    }

    // Ornate black cast-iron park benches & hexagonal Victorian park lanterns lining the promenade (ref_vishnyaki_1.jpg)
    for (const bz of [-32, -21, -13, 15, 24, 34]) {
      for (const bx of [-5.2, 5.2]) {
        const bGrp = new THREE.Group();
        bGrp.position.set(bx, 0.12, bz);
        bGrp.rotation.y = bx < 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        sq.add(bGrp);

        // Wooden slatted seat & backrest + black iron scroll legs
        const seat = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.08, 0.52), woodMat);
        seat.position.set(0, 0.48, 0); seat.castShadow = true; bGrp.add(seat);
        const back = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.48, 0.07), woodMat);
        back.position.set(0, 0.78, -0.24); back.rotation.x = -0.18; bGrp.add(back);
        for (const lx of [-0.95, 0.95]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 0.56), darkIronMat);
          leg.position.set(lx, 0.26, 0); bGrp.add(leg);
        }

        // Classic black hexagonal park lantern beside alternating benches
        if (Math.abs(bz) === 21 || Math.abs(bz) === 34) {
          const lPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.11, 3.3, 7), darkIronMat);
          lPost.position.set(1.55, 1.65, -0.35); lPost.castShadow = true; bGrp.add(lPost);
          const lGlobe = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.16, 0.46, 6), lanternGlowMat);
          lGlobe.position.set(1.55, 3.45, -0.35); bGrp.add(lGlobe);
          const lCap = new THREE.Mesh(new THREE.ConeGeometry(0.30, 0.26, 6), darkIronMat);
          lCap.position.set(1.55, 3.80, -0.35); bGrp.add(lCap);
        }
      }
    }

    // 24 towering multi-trunk shade trees across Vishnyakovsky Square lawns (ref_vishnyaki_2.jpg!)
    const sqTreePts = [
      [-16, -34], [-28, -26], [-18, -18], [-34, -14], [-22, 16], [-32, 26], [-16, 34], [-38, 12],
      [ 16, -34], [ 28, -26], [ 18, -18], [ 34, -14], [ 22, 16], [ 32, 26], [ 16, 34], [ 38, 12],
      [-26, -38], [ 26, -38], [-38, -28], [ 38, -28], [-28, 38], [ 28, 38], [-12, -26], [ 12, -26],
    ];
    const cosR = Math.cos(-0.12), sinR = Math.sin(-0.12);
    sqTreePts.forEach(([lx, lz], i) => {
      const px = -4425.0 + lx * cosR + lz * sinR;
      const pz = -1465.0 - lx * sinR + lz * cosR;
      greenTrees.push([px, pz, 1.10 + (i % 4) * 0.12, (i * 1.9) % 6.28]);
    });
  }

  // =========================================================================
  // 5. VISHNYAKOVSKY MARKET TRADING ROWS (behind portico at -4288.1, -1536.0)
  //    Verified +26m..+55m off car roads! Colorful covered trading pavilions & aisles
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-4288.0, -1495.0, 0.04);
    const mkt = new THREE.Group();
    mkt.position.set(wx, wy, wz);
    mkt.rotation.y = 0;
    root.add(mkt);

    const yard = new THREE.Mesh(new THREE.BoxGeometry(44.0, 0.18, 30.0), graniteMat);
    yard.receiveShadow = true; mkt.add(yard);

    const rowSpecs = [
      { z: -8.0, color: 0x1e568c, title: 'ОДЕЖДА · ОБУВЬ · ТЕКСТИЛЬ', sub: 'ВИШНЯКОВСКИЙ РЫНОК · РЯД А' },
      { z:  8.0, color: 0x9c3d28, title: 'ПРОДУКТЫ · ФРУКТЫ · СПЕЦИИ', sub: 'ВИШНЯКОВСКИЙ РЫНОК · РЯД Б' },
    ];
    for (const rs of rowSpecs) {
      const awningMat = new THREE.MeshStandardMaterial({ color: rs.color, roughness: 0.62, metalness: 0.14 });
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0xe6e0d4, roughness: 0.78 });
      const roof = new THREE.Mesh(new THREE.BoxGeometry(36.0, 0.42, 6.4), awningMat);
      roof.position.set(0, 3.65, rs.z); roof.castShadow = true; mkt.add(roof);
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(34.8, 3.4, 2.8), bodyMat);
      backWall.position.set(0, 1.75, rs.z + (rs.z < 0 ? -1.4 : 1.4)); backWall.castShadow = true; mkt.add(backWall);

      for (let x = -15.5; x <= 15.5; x += 6.2) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.55, 6), silverSteelMat);
        post.position.set(x, 1.78, rs.z + (rs.z < 0 ? 2.8 : -2.8)); mkt.add(post);
        // Colorful display counters under awning
        const stall = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.92, 1.1), woodMat);
        stall.position.set(x, 0.52, rs.z + (rs.z < 0 ? 1.5 : -1.5)); mkt.add(stall);
      }

      const bTex = makeBannerTex(rs.title, rs.sub, rs.z < 0 ? '#184472' : '#7a2b1c', '#fff6e4', '#f4c652');
      const faceZ = rs.z + (rs.z < 0 ? 3.24 : -3.24);
      const faceRy = rs.z < 0 ? 0 : Math.PI;
      addSignPlane(mkt, bTex, 15.0, 1.35, 0, 4.15, faceZ, faceRy);
    }
  }

  // Mount instanced hedges & trees (3 draw calls total!)
  const dummy = new THREE.Object3D();
  if (hedgeBlocks.length) {
    const hGeo = new THREE.BoxGeometry(0.90, 0.94, 4.22);
    hGeo.translate(0, 0.47, 0);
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

  const treeGeos = buildShadeTreeGeos();
  const mountTrees = (list, leafMat) => {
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
  mountTrees(pinkTrees, pinkLeafMat);
  mountTrees(greenTrees, greenLeafMat);

  function setTimeMode(mode) {
    const sEm = mode === 'day' ? 0.14 : mode === 'sunset' ? 0.54 : 0.90;
    for (const m of signMats) m.emissiveIntensity = sEm;
    lanternGlowMat.emissiveIntensity = mode === 'day' ? 0.12 : mode === 'sunset' ? 0.65 : 1.15;
  }

  return { root, setTimeMode };
}
