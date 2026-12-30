import * as THREE from '../vendor/three-bundle.js';
import { mergeGeometries } from '../vendor/three-bundle.js';
import { PARK_TO_WORLD_Z } from '../elevation.js?v=33';
import { createRealisticBlueSpruce } from '../foliage-assets.js?v=33';
import { createShimmerWaterMaterial, registerEternalFlame } from '../living-fx.js?v=33';

/**
 * Handcrafted Photo-Referenced District #6:
 * Чистяковская роща (5-пролётная триумфальная входная арка с балюстрадой и табличкой 1900 г.,
 * центральный гранитный фонтан и аллея вековых дубов, Свадебная аллея с белой ротондой и
 * «Столом заказов малышей» с гнездом аиста, Мемориал жертвам фашизма с Вечным огнём,
 * легендарная Книжная ярмарка) + ул. Северная и Северные мосты (двойной путепровод над ж/д,
 * перила, двухрожковые опоры освещения, ж/д контактные порталы, дорожная арка-указатель и остановка).
 *
 * Built strictly from real Wikimedia Krasnodar photos:
 *   ref_chist_pano.jpg, ref_chist_01.jpg, ref_chist_arch.jpg, ref_chist_grove_1.jpg
 * and road-clearance-audited OSM coordinates (100% road-free park core + exact +12.4° Severnaya twin bridge axis!).
 */

function makeCanvasTex(w, h, drawFn, repeatX = 1, repeatY = 1) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  drawFn(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeatX !== 1 || repeatY !== 1) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
  }
  return t;
}

/** Iconic geometric diamond-and-border paver pattern of Chistyakovskaya Grove entrance (ref_chist_pano.jpg!) */
function makeChistPlazaTex(rx = 8, ry = 8) {
  return makeCanvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#9a968e';
    ctx.fillRect(0, 0, w, h);
    const cell = 128;
    for (let y = 0; y < h; y += cell) {
      for (let x = 0; x < w; x += cell) {
        ctx.fillStyle = '#8b877f';
        ctx.fillRect(x + 4, y + 4, cell - 8, cell - 8);
        ctx.strokeStyle = '#bcb6aa';
        ctx.lineWidth = 10;
        ctx.strokeRect(x + 18, y + 18, cell - 36, cell - 36);
        ctx.fillStyle = '#b4aea2';
        ctx.fillRect(x + 44, y + 44, cell - 88, cell - 88);
      }
    }
    ctx.strokeStyle = 'rgba(54,52,48,0.22)';
    ctx.lineWidth = 2;
    for (let p = 0; p < w; p += 16) {
      ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(w, p); ctx.stroke();
    }
  }, rx, ry);
}

/** Colorful vintage book-fair display shelves texture for Chistyakovskaya Book Market! */
function makeBookStallTex() {
  return makeCanvasTex(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#2d241c';
    ctx.fillRect(0, 0, w, h);
    let seed = 77411;
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const spines = [
      '#a82824', '#1f5488', '#2a6c3c', '#c88824', '#6c346e',
      '#d8ccb4', '#8e4422', '#266a6a', '#485260', '#b84c36',
    ];
    for (let row = 0; row < 4; row++) {
      const sy = 14 + row * 60;
      // Wooden shelf plank
      ctx.fillStyle = '#6c4b2e';
      ctx.fillRect(8, sy + 46, w - 16, 8);
      // Packed rows of colorful books
      let x = 14;
      while (x < w - 20) {
        const bw = 9 + Math.floor(rand() * 12);
        const bh = 32 + Math.floor(rand() * 14);
        ctx.fillStyle = spines[Math.floor(rand() * spines.length)];
        ctx.fillRect(x, sy + 46 - bh, bw - 1, bh);
        // Subtle gold title band on book spine
        ctx.fillStyle = 'rgba(244,218,142,0.55)';
        ctx.fillRect(x + 2, sy + 46 - bh + 6, bw - 5, 3);
        x += bw;
      }
    }
  });
}

/** Feathery alpha-painted botanical oak/park leaf spray (matches Park Galitskogo & CTY3 realism!) */
function makeBotanicalLeafTex(palette, seedInit = 8811) {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, s, s);
  let seed = seedInit;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

  ctx.strokeStyle = 'rgba(46,32,20,0.55)';
  ctx.lineWidth = 3;
  for (let b = 0; b < 5; b++) {
    const ang = (b / 5) * Math.PI * 2 + rand() * 0.4;
    ctx.beginPath();
    ctx.moveTo(s * 0.5, s * 0.55);
    ctx.lineTo(s * 0.5 + Math.cos(ang) * s * 0.34, s * 0.5 + Math.sin(ang) * s * 0.34);
    ctx.stroke();
  }
  for (let i = 0; i < 235; i++) {
    const a = rand() * Math.PI * 2;
    const rad = Math.pow(rand(), 0.62) * s * 0.43;
    const lx = s * 0.5 + Math.cos(a) * rad;
    const ly = s * 0.5 + Math.sin(a) * rad;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rand() * Math.PI * 2);
    ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
    ctx.beginPath();
    ctx.ellipse(0, 0, 6.5 + rand() * 6.5, 4.0 + rand() * 3.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function makeFeatheryCrownGeo(radiusX, radiusY, cardCount = 24, seedInit = 73) {
  let seed = seedInit;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const pos = [], norm = [], uv = [];
  const half = Math.max(radiusX, radiusY) * 0.58;
  for (let i = 0; i < cardCount; i++) {
    const phi = Math.acos(1 - 2 * (i + 0.5) / cardCount);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i + rand() * 0.35;
    const rF = 0.28 + 0.56 * Math.pow(rand(), 0.45);
    const cx = Math.sin(phi) * Math.cos(theta) * radiusX * rF;
    const cy = Math.cos(phi) * radiusY * rF;
    const cz = Math.sin(phi) * Math.sin(theta) * radiusX * rF;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(
      (rand() - 0.5) * 1.15, theta + (rand() - 0.5) * 0.8, (rand() - 0.5) * 0.85
    ));
    const sc = 0.72 + rand() * 0.46;
    const hw = half * sc;
    const hh = half * sc * (radiusY / Math.max(0.4, radiusX) * 0.45 + 0.55);
    const corners = [
      new THREE.Vector3(-hw, -hh, 0), new THREE.Vector3(hw, -hh, 0),
      new THREE.Vector3(hw, hh, 0),   new THREE.Vector3(-hw, hh, 0),
    ].map(v => v.applyQuaternion(q).add(new THREE.Vector3(cx, cy, cz)));
    const pushV = v => {
      pos.push(v.x, v.y, v.z);
      const nx = v.x, ny = v.y + radiusY * 0.45, nz = v.z;
      const len = Math.hypot(nx, ny, nz) || 1;
      norm.push(nx / len, ny / len, nz / len);
    };
    pushV(corners[0]); pushV(corners[1]); pushV(corners[2]);
    pushV(corners[0]); pushV(corners[2]); pushV(corners[3]);
    uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeBoundingSphere();
  return g;
}

/** Auto-fitted architectural signage texture (zero text clipping!) */
function makeSignTex(title, subtitle, bg, fg, accent, cw = 640, ch = 192) {
  return makeCanvasTex(cw, ch, (ctx, w, h) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = fg;
    ctx.font = '700 40px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, w * 0.5, subtitle ? h * 0.39 : h * 0.50, w - 52);
    if (subtitle) {
      ctx.fillStyle = accent;
      ctx.font = '600 23px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(subtitle, w * 0.5, h * 0.72, w - 52);
    }
  });
}

/** Exact arched bronze «ЧИСТЯКОВСКАЯ РОЩА» pediment frieze matching ref_chist_pano.jpg & ref_chist_01.jpg! */
function makeChistArchPedimentTex() {
  return makeCanvasTex(768, 320, (ctx, w, h) => {
    ctx.fillStyle = '#f2f0ec';
    ctx.fillRect(0, 0, w, h);
    // Subtle plaster relief frame
    ctx.strokeStyle = '#d4d0c8';
    ctx.lineWidth = 6;
    ctx.strokeRect(16, 16, w - 32, h - 32);
    // Top line: ЧИСТЯКОВСКАЯ
    ctx.fillStyle = '#4a3626';
    ctx.font = '800 46px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ЧИСТЯКОВСКАЯ', w * 0.5, 92, w - 90);
    // Large arched letters: Р О Щ А (matching ref_chist_pano.jpg!)
    const letters = [
      ['Р', w * 0.27, 212, -0.22],
      ['О', w * 0.42, 182, -0.08],
      ['Щ', w * 0.58, 182,  0.08],
      ['А', w * 0.73, 212,  0.22],
    ];
    ctx.font = '900 104px Georgia, "Times New Roman", serif';
    for (const [ch, lx, ly, rot] of letters) {
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(rot);
      ctx.fillStyle = 'rgba(20,14,10,0.22)';
      ctx.fillText(ch, 4, 5);
      ctx.fillStyle = '#4c3826';
      ctx.fillText(ch, 0, 0);
      ctx.restore();
    }
  });
}

/** Grey-veined marble historical plaque (ref_chist_arch.jpg!) */
function makeChistPlaqueTex() {
  return makeCanvasTex(384, 256, (ctx, w, h) => {
    ctx.fillStyle = '#b4b8bc';
    ctx.fillRect(0, 0, w, h);
    // Marble veins
    ctx.strokeStyle = 'rgba(72,78,86,0.28)';
    ctx.lineWidth = 5;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath(); ctx.moveTo(0, i * 48); ctx.bezierCurveTo(120, i * 44 + 20, 260, i * 50 - 15, w, i * 42 + 12); ctx.stroke();
    }
    ctx.fillStyle = '#262420';
    ctx.font = '700 22px Georgia, serif';
    ctx.textAlign = 'center';
    const lines = [
      'ГОРОДСКАЯ РОЩА',
      'ЗАЛОЖЕНА В 1900 Г.',
      'ПО ИНИЦИАТИВЕ ГЛАВЫ',
      'Г.С. ЧИСТЯКОВА',
      'В 1907 Г. ПРИСВОЕНО',
      'ИМЯ ЧИСТЯКОВА',
    ];
    lines.forEach((ln, idx) => ctx.fillText(ln, w * 0.5, 42 + idx * 34, w - 34));
  });
}

/** Semicircular classical arch spandrel wall (ExtrudeGeometry with semicircular opening!) */
function makeArchSpandrelGeo(spanW, archR, topH, depth) {
  const hw = spanW * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(-archR, 0);
  shape.absarc(0, 0, archR, Math.PI, 0, true);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, topH);
  shape.lineTo(-hw, topH);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 20 });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

function pushGeom(arr, geo, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz)
  );
  g.applyMatrix4(m);
  arr.push(g);
}

export function buildChistyakovskayaSevernayaDistrict(worldRoot, elevation) {
  const root = new THREE.Group();
  root.name = 'district_chistyakovskaya_severnaya';
  worldRoot.add(root);

  const hAt = (px, pz) => (elevation ? elevation.heightPark(px, pz) : 0);
  const toWorld = (px, pz) => [px, hAt(px, pz), pz + PARK_TO_WORLD_Z];

  const fountainJets = [];
  const warmLedMats = [];
  const signMats = [];

  // Shared photo-matched PBR Materials
  const whitePlasterMat = new THREE.MeshStandardMaterial({ color: 0xf0eee8, roughness: 0.72, metalness: 0.03 });
  const peachStuccoMat = new THREE.MeshStandardMaterial({ color: 0xcba17a, roughness: 0.78, metalness: 0.02 });
  const burgundyPlinthMat = new THREE.MeshStandardMaterial({ color: 0x4b2a24, roughness: 0.70, metalness: 0.05 });
  const graniteMat = new THREE.MeshStandardMaterial({ color: 0x84888e, roughness: 0.80, metalness: 0.06 });
  const redGraniteMat = new THREE.MeshStandardMaterial({ color: 0x6f2c28, roughness: 0.42, metalness: 0.14 });
  const darkIronMat = new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.46, metalness: 0.68 });
  const bridgeSteelMat = new THREE.MeshStandardMaterial({ color: 0x4c6278, roughness: 0.44, metalness: 0.62 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xb6b8bc, roughness: 0.86, metalness: 0.03 });
  const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x8b6b38, roughness: 0.34, metalness: 0.78 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xe6be56, roughness: 0.24, metalness: 0.88 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6c482c, roughness: 0.82, metalness: 0.04 });
  const stallGreenMat = new THREE.MeshStandardMaterial({ color: 0x26543a, roughness: 0.66, metalness: 0.10 });
  const stallNavyMat = new THREE.MeshStandardMaterial({ color: 0x263f62, roughness: 0.66, metalness: 0.10 });
  const roofSlateMat = new THREE.MeshStandardMaterial({ color: 0x3b444e, roughness: 0.62, metalness: 0.22 });
  const waterMat = createShimmerWaterMaterial(0x90def2, 4, 0.90);
  const chistPlazaMat = new THREE.MeshStandardMaterial({
    map: makeChistPlazaTex(8, 8), roughness: 0.84, metalness: 0.03,
  });
  const bookStallMat = new THREE.MeshStandardMaterial({
    map: makeBookStallTex(), roughness: 0.72, metalness: 0.04,
  });
  const glassShelterMat = new THREE.MeshStandardMaterial({
    color: 0xaad4ec, roughness: 0.12, metalness: 0.25, transparent: true, opacity: 0.42,
  });
  const warmGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfff2cc, emissive: 0xffc660, emissiveIntensity: 1.45, roughness: 0.22,
  });
  warmLedMats.push(warmGlowMat);

  const flameMat = new THREE.MeshStandardMaterial({
    color: 0xffaa28, emissive: 0xff6210, emissiveIntensity: 2.8, roughness: 0.15,
  });

  // Feathery botanical oak & golden foliage
  const makeFolMat = (pal, seed) => new THREE.MeshStandardMaterial({
    map: makeBotanicalLeafTex(pal, seed),
    alphaTest: 0.36,
    side: THREE.DoubleSide,
    roughness: 0.86,
    metalness: 0.0,
    envMapIntensity: 0.18,
  });
  const oakGreenMat = makeFolMat(['#244c20', '#2e5e28', '#3c7232', '#4c863c', '#1c3e18'], 701);
  const oakGoldMat = makeFolMat(['#8c4a12', '#b06418', '#cf8422', '#e4a22c', '#743c0e'], 702);
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x4a3828, roughness: 0.94, metalness: 0.0 });
  const oakCrownGeo = makeFeatheryCrownGeo(2.85, 2.55, 24, 51);

  const addCenturyOak = (parent, x, y, z, scale = 1.0, mat = oakGreenMat) => {
    const tg = new THREE.Group();
    tg.position.set(x, y, z);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * scale, 0.32 * scale, 3.8 * scale, 8), barkMat);
    trunk.position.y = 1.9 * scale; trunk.castShadow = true; tg.add(trunk);
    for (let b = 0; b < 3; b++) {
      const a = b * 2.094 + x * 0.2;
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.06 * scale, 0.12 * scale, 1.8 * scale, 6), barkMat);
      br.position.set(Math.cos(a) * 0.55 * scale, 3.9 * scale, Math.sin(a) * 0.55 * scale);
      br.rotation.z = -Math.cos(a) * 0.58; br.rotation.x = Math.sin(a) * 0.58;
      tg.add(br);
    }
    const crown = new THREE.Mesh(oakCrownGeo, mat);
    crown.position.y = 5.1 * scale; crown.rotation.y = (x + z) * 0.4;
    crown.scale.setScalar(scale); crown.castShadow = true; crown.receiveShadow = true;
    tg.add(crown);
    parent.add(tg);
  };

  const addParkLamp = (parent, x, y, z) => {
    const lg = new THREE.Group();
    lg.position.set(x, y, z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.11, 3.9, 8), darkIronMat);
    pole.position.y = 1.95; pole.castShadow = true; lg.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.07, 0.07), darkIronMat);
    arm.position.y = 3.88; lg.add(arm);
    for (const sx of [-0.52, 0.52]) {
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.20, 10, 8), warmGlowMat);
      globe.position.set(sx, 4.10, 0); lg.add(globe);
    }
    parent.add(lg);
  };

  const addParkBench = (parent, x, y, z, yaw = 0) => {
    const bg = new THREE.Group();
    bg.position.set(x, y, z); bg.rotation.y = yaw;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.09, 0.52), woodMat);
    seat.position.set(0, 0.48, 0); seat.castShadow = true; bg.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.42, 0.08), woodMat);
    back.position.set(0, 0.78, -0.24); back.rotation.x = -0.18; bg.add(back);
    for (const sx of [-0.85, 0.85]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.48, 0.50), darkIronMat);
      leg.position.set(sx, 0.24, 0); bg.add(leg);
    }
    parent.add(bg);
  };

  const addFountainJet = (parent, lx, ly, lz, count = 36, spread = 2.2) => {
    const jGeo = new THREE.BufferGeometry();
    jGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    const pts = new THREE.Points(jGeo, new THREE.PointsMaterial({
      color: 0xdcf6ff, size: 0.30, transparent: true, opacity: 0.86,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    pts.position.set(lx, ly, lz);
    parent.add(pts);
    fountainJets.push({ geo: jGeo, n: count, spread });
  };

  // =========================================================================
  // 1. ЧИСТЯКОВСКАЯ РОЩА — ГЛАВНЫЙ ВХОД (5-ПРОЛЁТНАЯ ТРИУМФАЛЬНАЯ АРКА)
  //    AND ЦЕНТРАЛЬНЫЙ ФОНТАН along main promenade (-4148..-4105, -4648)
  //    Exact match to ref_chist_pano.jpg, ref_chist_01.jpg & ref_chist_arch.jpg!
  // =========================================================================
  {
    const basePx = -4148.0, basePz = -4648.0;
    const [wx, wy, wz] = toWorld(basePx, basePz);
    const archZone = new THREE.Group();
    archZone.position.set(wx, wy, wz);
    root.add(archZone);
    const dyAt = (lx, lz) => hAt(basePx + lx, basePz + lz) - wy;

    // Deep sunken geometric tiled entrance plaza extending from Arch to Fountain!
    const plaza = new THREE.Mesh(new THREE.BoxGeometry(58, 2.6, 30), chistPlazaMat);
    plaza.position.set(18, -1.16, 0);
    plaza.receiveShadow = true;
    archZone.add(plaza);

    // 5-Bay Triumphal Colonnade Arch facing East/West (rotated Y=PI/2 so it spans North-South across main alley!)
    const arch = new THREE.Group();
    arch.position.set(0, 0.14, 0);
    arch.rotation.y = Math.PI * 0.5;
    archZone.add(arch);

    // 6 Pillars: inner pair (±2.7m, white plaster, H=7.6m), middle pair (±6.5m, peach stucco, H=6.5m), outer pair (±10.3m, peach stucco, H=6.5m)
    const pillars = [
      { x: -10.3, h: 6.4, w: 1.55, d: 1.55, mat: peachStuccoMat },
      { x:  -6.5, h: 6.4, w: 1.55, d: 1.55, mat: peachStuccoMat },
      { x:  -2.7, h: 7.6, w: 1.75, d: 1.75, mat: whitePlasterMat },
      { x:   2.7, h: 7.6, w: 1.75, d: 1.75, mat: whitePlasterMat },
      { x:   6.5, h: 6.4, w: 1.55, d: 1.55, mat: peachStuccoMat },
      { x:  10.3, h: 6.4, w: 1.55, d: 1.55, mat: peachStuccoMat },
    ];
    for (const p of pillars) {
      // Dark chocolate-burgundy stepped masonry base (ref_chist_pano.jpg!)
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(p.w + 0.36, 0.55, p.d + 0.36), burgundyPlinthMat);
      b1.position.set(p.x, 0.27, 0); b1.castShadow = true; arch.add(b1);
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(p.w + 0.20, 0.35, p.d + 0.20), burgundyPlinthMat);
      b2.position.set(p.x, 0.72, 0); arch.add(b2);
      // Main shaft
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(p.w, p.h - 0.9, p.d), p.mat);
      shaft.position.set(p.x, 0.9 + (p.h - 0.9) * 0.5, 0);
      shaft.castShadow = true; shaft.receiveShadow = true;
      arch.add(shaft);
      // Crisp white vertical corner pilasters on peach wings (ref_chist_pano.jpg!)
      if (p.mat === peachStuccoMat) {
        const trimF = new THREE.Mesh(new THREE.BoxGeometry(0.32, p.h - 0.9, p.d + 0.08), whitePlasterMat);
        trimF.position.set(p.x - p.w * 0.42, 0.9 + (p.h - 0.9) * 0.5, 0); arch.add(trimF);
        const trimR = trimF.clone(); trimR.position.x = p.x + p.w * 0.42; arch.add(trimR);
      }
      // White capital band
      const cap = new THREE.Mesh(new THREE.BoxGeometry(p.w + 0.28, 0.32, p.d + 0.28), whitePlasterMat);
      cap.position.set(p.x, p.h - 0.16, 0); arch.add(cap);
    }

    // Semicircular Arches: 1 Tall Central White Arch (x=0) + 4 Side Peach Arches (x=±4.6, ±8.4)
    const centerSpandrel = new THREE.Mesh(makeArchSpandrelGeo(4.2, 1.85, 2.55, 1.45), whitePlasterMat);
    centerSpandrel.position.set(0, 5.15, 0); centerSpandrel.castShadow = true; arch.add(centerSpandrel);

    for (const sx of [-8.4, -4.6, 4.6, 8.4]) {
      const sp = new THREE.Mesh(makeArchSpandrelGeo(2.8, 1.18, 1.85, 1.35), peachStuccoMat);
      sp.position.set(sx, 4.65, 0); sp.castShadow = true; arch.add(sp);
    }

    // Moulded white classical entablature cornices across both wings & tall central attic pediment!
    for (const side of [-1, 1]) {
      const cornice = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.42, 1.95), whitePlasterMat);
      cornice.position.set(side * 6.95, 6.65, 0); cornice.castShadow = true; arch.add(cornice);
      // Iconic white neoclassical rooftop balustrade (ref_chist_pano.jpg!)
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(8.1, 0.18, 0.44), whitePlasterMat);
      topRail.position.set(side * 6.95, 7.62, 0); arch.add(topRail);
      for (let bx = 3.2; bx <= 10.6; bx += 0.48) {
        const bal = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.72, 6), whitePlasterMat);
        bal.position.set(side * bx, 7.22, 0); arch.add(bal);
      }
    }

    // Central raised stepped attic pediment with «ЧИСТЯКОВСКАЯ РОЩА» arched bronze lettering on BOTH sides!
    const pedBox = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.35, 1.82), whitePlasterMat);
    pedBox.position.set(0, 8.65, 0); pedBox.castShadow = true; arch.add(pedBox);
    const pedCrown = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.52, 1.95), whitePlasterMat);
    pedCrown.position.set(0, 9.95, 0); arch.add(pedCrown);

    const pedTex = makeChistArchPedimentTex();
    const pedMat = new THREE.MeshStandardMaterial({ map: pedTex, roughness: 0.62, metalness: 0.05 });
    for (const [pz, ry] of [[0.92, 0], [-0.92, Math.PI]]) {
      const face = new THREE.Mesh(new THREE.PlaneGeometry(6.1, 2.15), pedMat);
      face.position.set(0, 8.55, pz); face.rotation.y = ry; arch.add(face);
    }

    // Hanging decorative black wrought-iron chandelier inside central arch + marble 1900 plaque (ref_chist_arch.jpg!)
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 6), darkIronMat);
    chain.position.set(0, 6.45, 0); arch.add(chain);
    const lampBody = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), warmGlowMat);
    lampBody.position.set(0, 5.75, 0); arch.add(lampBody);

    const plaqueMat = new THREE.MeshStandardMaterial({ map: makeChistPlaqueTex(), roughness: 0.48, metalness: 0.06 });
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.65), plaqueMat);
    plaque.position.set(-2.7, 2.35, 0.90); arch.add(plaque);
    const plaqueBack = plaque.clone(); plaqueBack.position.z = -0.90; plaqueBack.rotation.y = Math.PI; arch.add(plaqueBack);

    // 1B. Central Circular Granite Fountain of Chistyakovskaya Grove at local (+32, 0, 0) -> (-4116, -4648)
    //     Right next to spawn (-4118, -4648) so the player stands between the Fountain and the Arch!
    {
      const fG = new THREE.Group();
      fG.position.set(36, 0.14, 0);
      archZone.add(fG);

      const outerRim = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 8.6, 0.72, 36), graniteMat);
      outerRim.position.y = 0.36; outerRim.castShadow = true; outerRim.receiveShadow = true; fG.add(outerRim);
      const water = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 7.5, 0.14, 36), waterMat);
      water.position.y = 0.66; fG.add(water);

      // Two-tier sculpted classical fountain pedestal & scalloped bowls
      const ped1 = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.6, 1.5, 20), graniteMat);
      ped1.position.y = 1.35; fG.add(ped1);
      const bowl1 = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 1.3, 0.55, 24), whitePlasterMat);
      bowl1.position.y = 2.15; bowl1.castShadow = true; fG.add(bowl1);
      const ped2 = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.9, 1.25, 16), graniteMat);
      ped2.position.y = 2.95; fG.add(ped2);
      const bowl2 = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 0.75, 0.42, 20), whitePlasterMat);
      bowl2.position.y = 3.65; fG.add(bowl2);

      // Sparkling central plume + 6 surrounding water jets!
      addFountainJet(fG, 0, 3.75, 0, 46, 2.4);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        addFountainJet(fG, Math.cos(a) * 4.6, 0.70, Math.sin(a) * 4.6, 22, 1.15);
      }

      // Classical benches & double-globe lamps ringing the fountain plaza
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.5;
        addParkBench(fG, Math.cos(a) * 10.6, 0, Math.sin(a) * 10.6, -a + Math.PI * 0.5);
        addParkLamp(fG, Math.cos(a + 0.52) * 11.2, 0, Math.sin(a + 0.52) * 11.2);
      }
    }

    // Framing century-old oaks (deep oak green + golden autumn accents!) & lamps along the entrance alley
    for (const [tx, tz, sc, mat] of [
      [-6, -15, 1.25, oakGreenMat], [-6, 15, 1.18, oakGoldMat],
      [14, -14, 1.28, oakGoldMat],  [14, 14, 1.22, oakGreenMat],
      [26, -16, 1.15, oakGreenMat], [26, 16, 1.25, oakGoldMat],
      [48, -14, 1.22, oakGreenMat], [48, 14, 1.18, oakGoldMat],
    ]) {
      addCenturyOak(archZone, tx, dyAt(tx, tz), tz, sc, mat);
    }
    for (const [lx, lz] of [[8, -7.5], [8, 7.5], [20, -7.5], [20, 7.5]]) {
      addParkLamp(archZone, lx, 0.14, lz);
    }
  }

  // =========================================================================
  // 2. МЕМОРИАЛ ЖЕРТВАМ ФАШИЗМА («ВЕЧНЫЙ ОГОНЬ · 1942–1943»)
  //    at (-4068.0, -4696.0), ~100m road-clear!
  // =========================================================================
  {
    const basePx = -4068.0, basePz = -4696.0;
    const [wx, wy, wz] = toWorld(basePx, basePz);
    const mem = new THREE.Group();
    mem.position.set(wx, wy, wz);
    root.add(mem);
    const dyAt = (lx, lz) => hAt(basePx + lx, basePz + lz) - wy;

    // Stepped solemn grey & red granite memorial podium (deep sunken 2.8m!)
    const base = new THREE.Mesh(new THREE.BoxGeometry(26, 2.8, 24), graniteMat);
    base.position.y = -1.16; base.receiveShadow = true; mem.add(base);
    const step = new THREE.Mesh(new THREE.BoxGeometry(22, 0.36, 20), concreteMat);
    step.position.y = 0.42; step.receiveShadow = true; mem.add(step);

    // Monumental twin white-marble pylons + carved memorial memory wall (North edge, z = -6.5)
    const wall = new THREE.Mesh(new THREE.BoxGeometry(15.5, 4.4, 1.35), whitePlasterMat);
    wall.position.set(0, 2.8, -6.5); wall.castShadow = true; wall.receiveShadow = true; mem.add(wall);
    const wallCap = new THREE.Mesh(new THREE.BoxGeometry(16.2, 0.45, 1.75), redGraniteMat);
    wallCap.position.set(0, 5.15, -6.5); mem.add(wallCap);

    for (const sx of [-6.8, 6.8]) {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(2.1, 8.8, 2.0), whitePlasterMat);
      pylon.position.set(sx, 5.0, -6.5); pylon.castShadow = true; mem.add(pylon);
      const pylonTrim = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.55, 2.2), redGraniteMat);
      pylonTrim.position.set(sx, 9.55, -6.5); mem.add(pylonTrim);
    }

    const memTex = makeSignTex('ВЕЧНАЯ ПАМЯТЬ ЖЕРТВАМ ФАШИЗМА', '1942–1943 · ЧИСТЯКОВСКАЯ РОЩА', '#382220', '#f6efe4', '#d8b468', 768, 224);
    const memSignMat = new THREE.MeshStandardMaterial({ map: memTex, roughness: 0.45, metalness: 0.12 });
    signMats.push(memSignMat);
    const memBoard = new THREE.Mesh(new THREE.PlaneGeometry(11.0, 2.8), memSignMat);
    memBoard.position.set(0, 3.05, -5.80); mem.add(memBoard);

    // Central Red Granite Pedestal + Bronze 5-Pointed Star + Glowing Eternal Flame (Вечный огонь!)
    const fireBase = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.65, 4.4), redGraniteMat);
    fireBase.position.set(0, 0.92, 1.2); fireBase.castShadow = true; mem.add(fireBase);
    const starShape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI * 0.5;
      const r = i % 2 === 0 ? 1.55 : 0.68;
      if (i === 0) starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    starShape.closePath();
    const starGeo = new THREE.ExtrudeGeometry(starShape, { depth: 0.22, bevelEnabled: false });
    starGeo.rotateX(-Math.PI * 0.5);
    const starMesh = new THREE.Mesh(starGeo, bronzeMat);
    starMesh.position.set(0, 1.26, 1.2); mem.add(starMesh);

    // Sculpted glowing eternal flame tongues + organic flickering animation & warm point light!
    const flameMeshes = [];
    for (const [fx, fz, h, r] of [[0, 0, 1.35, 0.24], [-0.12, 0.08, 0.95, 0.16], [0.14, -0.06, 0.88, 0.15]]) {
      const flame = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), flameMat);
      flame.position.set(fx, 1.48 + h * 0.5, 1.2 + fz);
      mem.add(flame);
      flameMeshes.push(flame);
    }
    const flameLight = new THREE.PointLight(0xff8424, 10, 16, 1.5);
    flameLight.position.set(0, 2.45, 1.2);
    mem.add(flameLight);
    registerEternalFlame(flameMeshes, flameLight);

    // Honor avenue of Krasnodar feathery Blue Spruces flanking the Memorial!
    for (const [sx, sz, sc] of [
      [-14.5, -8, 1.25], [-14.5, 0, 1.18], [-14.5, 8, 1.15],
      [ 14.5, -8, 1.25], [ 14.5, 0, 1.18], [ 14.5, 8, 1.15],
    ]) {
      const sp = createRealisticBlueSpruce(sc);
      sp.position.set(sx, dyAt(sx, sz), sz);
      mem.add(sp);
    }
  }

  // =========================================================================
  // 3. СВАДЕБНАЯ АЛЛЕЯ: БЕЛАЯ РОТОНДА И «СТОЛ ЗАКАЗОВ МАЛЫШЕЙ» (ГНЕЗДО АИСТА)
  //    at (-4070.0, -4606.0), ~130m road-clear! (Matches ref_chist_grove_1.jpg!)
  // =========================================================================
  {
    const basePx = -4070.0, basePz = -4606.0;
    const [wx, wy, wz] = toWorld(basePx, basePz);
    const wed = new THREE.Group();
    wed.position.set(wx, wy, wz);
    root.add(wed);

    // Circular marble-tiled wedding terrace
    const terrace = new THREE.Mesh(new THREE.CylinderGeometry(10.5, 11.2, 2.4, 36), chistPlazaMat);
    terrace.position.y = -1.04; terrace.receiveShadow = true; wed.add(terrace);
    const rotBase = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.6, 0.58, 32), whitePlasterMat);
    rotBase.position.y = 0.45; rotBase.receiveShadow = true; wed.add(rotBase);

    // 8 Neoclassical White Fluted Columns + Entablature Ring + Cream Dome + Golden Spire!
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const cx = Math.cos(a) * 4.35, cz = Math.sin(a) * 4.35;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 4.1, 14), whitePlasterMat);
      col.position.set(cx, 2.75, cz); col.castShadow = true; wed.add(col);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.26, 0.72), whitePlasterMat);
      cap.position.set(cx, 4.88, cz); wed.add(cap);
    }
    const entab = new THREE.Mesh(new THREE.CylinderGeometry(4.95, 4.85, 0.68, 32), whitePlasterMat);
    entab.position.y = 5.28; entab.castShadow = true; wed.add(entab);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(4.55, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), whitePlasterMat);
    dome.scale.set(1, 0.62, 1); dome.position.y = 5.58; dome.castShadow = true; wed.add(dome);
    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.15, 8), goldMat);
    finial.position.y = 8.95; wed.add(finial);

    // Iconic Chistyakovskaya Grove «Стол заказов малышей» (Stork Nest on Oak Trunk + Ribbon Branches, ref_chist_grove_1.jpg!)
    const storkG = new THREE.Group();
    storkG.position.set(-12.5, 0.14, 4.5);
    wed.add(storkG);
    const sTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 4.2, 10), barkMat);
    sTrunk.position.y = 2.1; sTrunk.castShadow = true; storkG.add(sTrunk);
    const nest = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.72, 0.48, 12), woodMat);
    nest.position.y = 4.35; storkG.add(nest);
    // White stork figure standing in the nest
    const sBody = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), whitePlasterMat);
    sBody.scale.set(1.3, 0.85, 0.85); sBody.position.set(0, 4.92, 0); storkG.add(sBody);
    const sNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.52, 6), whitePlasterMat);
    sNeck.position.set(0.26, 5.22, 0); sNeck.rotation.z = -0.35; storkG.add(sNeck);
    const sBeak = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.34, 6), redGraniteMat);
    sBeak.position.set(0.48, 5.42, 0); sBeak.rotation.z = -Math.PI * 0.45; storkG.add(sBeak);
    // Wooden sign «СТОЛ ЗАКАЗОВ МАЛЫШЕЙ»
    const stSignMat = new THREE.MeshStandardMaterial({
      map: makeSignTex('СТОЛ ЗАКАЗОВ МАЛЫШЕЙ', 'ЧИСТЯКОВСКАЯ РОЩА', '#e2cfa8', '#422814', '#8c5624', 512, 160),
      roughness: 0.72,
    });
    const stSign = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.65), stSignMat);
    stSign.position.set(0, 2.3, 0.42); storkG.add(stSign);

    addCenturyOak(wed, 12, 0, -10, 1.25, oakGoldMat);
    addCenturyOak(wed, -11, 0, -11, 1.20, oakGreenMat);
    addParkBench(wed, 0, 0.16, 8.8, 0);
    addParkLamp(wed, -7.8, 0.16, 6.2);
    addParkLamp(wed,  7.8, 0.16, 6.2);
  }

  // =========================================================================
  // 4. ЛЕГЕНДАРНАЯ КНИЖНАЯ ЯРМАРКА (БУКИНИСТИЧЕСКИЙ РЫНОК)
  //    at (-4118.0, -4590.0), ~92m road-clear!
  // =========================================================================
  {
    const basePx = -4118.0, basePz = -4590.0;
    const [wx, wy, wz] = toWorld(basePx, basePz);
    const books = new THREE.Group();
    books.position.set(wx, wy, wz);
    root.add(books);

    // Paved book-market alley (28m long, 14m wide, deep sunken!)
    const alley = new THREE.Mesh(new THREE.BoxGeometry(30, 2.4, 15), chistPlazaMat);
    alley.position.y = -1.06; alley.receiveShadow = true; books.add(alley);

    // Entry arch sign «КНИЖНАЯ ЯРМАРКА · ЧИСТЯКОВСКАЯ РОЩА» facing South toward central fountain
    for (const sx of [-4.2, 4.2]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.24, 4.4, 0.24), stallGreenMat);
      p.position.set(sx, 2.2, 7.2); p.castShadow = true; books.add(p);
    }
    const bfMat = new THREE.MeshStandardMaterial({
      map: makeSignTex('КНИЖНАЯ ЯРМАРКА', 'БУКИНИСТ · ВИНИЛ · АНТИКВАРИАТ', '#1f4430', '#fff6e4', '#e0b860', 640, 176),
      roughness: 0.45,
    });
    signMats.push(bfMat);
    const bfBoard = new THREE.Mesh(new THREE.BoxGeometry(9.0, 1.35, 0.18), stallGreenMat);
    bfBoard.position.set(0, 4.35, 7.2); books.add(bfBoard);
    const bfFront = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 1.22), bfMat);
    bfFront.position.set(0, 4.35, 7.30); books.add(bfFront);
    const bfBack = bfFront.clone(); bfBack.position.z = 7.10; bfBack.rotation.y = Math.PI; books.add(bfBack);

    // 8 cozy Krasnodar book-stall kiosks (4 on North side, 4 on South-West/North-East rows) with colorful book shelves!
    for (let row = 0; row < 2; row++) {
      const sz = row === 0 ? -5.2 : 5.2;
      const faceYaw = row === 0 ? 0 : Math.PI;
      for (let i = 0; i < 4; i++) {
        const kx = -9.6 + i * 6.4;
        if (row === 1 && (i === 1 || i === 2)) continue; // Leave wide central South entry open!
        const kg = new THREE.Group();
        kg.position.set(kx, 0.14, sz);
        kg.rotation.y = faceYaw;
        books.add(kg);

        const wallM = (i + row) % 2 === 0 ? stallGreenMat : stallNavyMat;
        const body = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.75, 2.6), wallM);
        body.position.y = 1.38; body.castShadow = true; body.receiveShadow = true; kg.add(body);
        // Sloped overhanging corrugated canopy roof
        const roof = new THREE.Mesh(new THREE.BoxGeometry(5.7, 0.16, 3.6), roofSlateMat);
        roof.position.set(0, 2.86, 0.32); roof.rotation.x = 0.14; roof.castShadow = true; kg.add(roof);
        // Colorful book-spine display showcase facing the alley!
        const shelves = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.15), bookStallMat);
        shelves.position.set(0, 1.48, 1.32); kg.add(shelves);
        // Wooden outdoor browsing counter table packed with books
        const table = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.78, 0.85), woodMat);
        table.position.set(0, 0.39, 1.82); table.castShadow = true; kg.add(table);
      }
    }
    addCenturyOak(books, -16, 0, -2, 1.18, oakGreenMat);
    addCenturyOak(books,  16, 0, -2, 1.22, oakGoldMat);
  }

  // =========================================================================
  // 5. УЛ. СЕВЕРНАЯ И СЕВЕРНЫЕ МОСТЫ (Твин-путепровод над ж/д путями!)
  //    Aligned strictly to EXACT OSM Severnaya carriageways:
  //      North carriageway: (-4467.6, -3252.4) -> (-4291.8, -3215.4) (ang = +12.4°)
  //      South carriageway: (-4465.7, -3262.0) -> (-4275.2, -3220.0) (parallel ~12m south!)
  //    100% road-clear: guardrails sit strictly on outer flanks & central median!
  // =========================================================================
  {
    // Exact centerline midpoint between the twin Severnaya viaduct carriageways
    const midPx = -4385.0, midPz = -3240.0;
    const axisAng = 12.4 * Math.PI / 180; // dx>0, dz>0 -> +12.4°
    const dirX = Math.cos(axisAng), dirZ = Math.sin(axisAng); // along bridge Eastward
    const nrmX = -dirZ, nrmZ = dirX; // perpendicular Southward (toward South carriageway)

    const [wx, wy, wz] = toWorld(midPx, midPz);
    const sev = new THREE.Group();
    sev.position.set(wx, wy, wz);
    root.add(sev);

    const ptOnBridge = (s, off) => {
      const px = midPx + dirX * s + nrmX * off;
      const pz = midPz + dirZ * s + nrmZ * off;
      return [px - midPx, hAt(px, pz) - wy, pz - midPz];
    };

    const bridgeYaw = -axisAng; // Three.js Y rotation aligning local +X with (dirX, dirZ)

    // Guardrail lines strictly OUTSIDE car lanes:
    //   North outer parapet (off = -13.5m), Central median barrier (off = +0.8m), South outer parapet (off = +15.2m)
    const railGeo = new THREE.BoxGeometry(10.2, 0.14, 0.14);
    const postGeo = new THREE.BoxGeometry(0.18, 1.15, 0.22);
    const curbGeo = new THREE.BoxGeometry(10.2, 0.48, 0.52);
    const beamGeos = [], steelGeos = [];

    for (let s = -75; s <= 75; s += 10) {
      for (const off of [-13.8, 15.2]) {
        const [lx, ly, lz] = ptOnBridge(s, off);
        // Reinforced concrete bridge parapet curb + edge girder
        pushGeom(beamGeos, curbGeo, lx, ly + 0.22, lz, 0, bridgeYaw, 0);
        // Classic Krasnodar blue-grey steel viaduct handrails (top & mid bars + posts)
        pushGeom(steelGeos, railGeo, lx, ly + 1.18, lz, 0, bridgeYaw, 0);
        pushGeom(steelGeos, railGeo, lx, ly + 0.80, lz, 0, bridgeYaw, 0);
        for (const ds of [-3.3, 0, 3.3]) {
          const [px2, py2, pz2] = ptOnBridge(s + ds, off);
          pushGeom(steelGeos, postGeo, px2, py2 + 0.72, pz2, 0, bridgeYaw, 0);
        }
      }
      // Low central concrete median Jersey divider + twin-arm streetlamps every 24m (safe between the 2 bridges!)
      const [mx, my, mz] = ptOnBridge(s, 0.8);
      pushGeom(beamGeos, curbGeo, mx, my + 0.24, mz, 0, bridgeYaw, 0);
    }
    const concreteMesh = new THREE.Mesh(mergeGeometries(beamGeos, false), concreteMat);
    concreteMesh.castShadow = true; concreteMesh.receiveShadow = true; sev.add(concreteMesh);
    const steelMesh = new THREE.Mesh(mergeGeometries(steelGeos, false), bridgeSteelMat);
    steelMesh.castShadow = true; sev.add(steelMesh);

    // Tall Twin-Arm Krasnodar Viaduct Streetlamps along the central median (s = -60..+60 every 24m)
    for (let s = -60; s <= 60; s += 24) {
      const [mx, my, mz] = ptOnBridge(s, 0.8);
      const lamp = new THREE.Group();
      lamp.position.set(mx, my + 0.35, mz);
      lamp.rotation.y = bridgeYaw;
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.17, 9.2, 8), concreteMat);
      mast.position.y = 4.6; mast.castShadow = true; lamp.add(mast);
      const cross = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 4.4), bridgeSteelMat);
      cross.position.y = 9.05; lamp.add(cross);
      for (const sz of [-2.1, 2.1]) {
        const lum = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 0.85), warmGlowMat);
        lum.position.set(0, 8.95, sz); lamp.add(lum);
      }
      sev.add(lamp);
    }

    // Iconic Overhead Highway Portal Gantry «УЛ. СЕВЕРНАЯ · СЕВЕРНЫЕ МОСТЫ» (clear height 6.4m above road!)
    // Placed right in view of city-severnaya spawn (-4420, -3238) looking West & East!
    for (const sPortal of [-58, 12]) {
      const [pxL, pyL, pzL] = ptOnBridge(sPortal, -14.8);
      const [pxR, pyR, pzR] = ptOnBridge(sPortal,  16.2);
      const yTop = Math.max(pyL, pyR) + 6.9;

      const pg = new THREE.Group();
      pg.position.set((pxL + pxR) * 0.5, Math.max(pyL, pyR), (pzL + pzR) * 0.5);
      pg.rotation.y = bridgeYaw;
      sev.add(pg);

      const span = 31.0;
      for (const sz of [-span * 0.5, span * 0.5]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 7.6, 10), bridgeSteelMat);
        col.position.set(0, 3.6, sz); col.castShadow = true; pg.add(col);
      }
      // Steel truss overhead bridge beam
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.35, span + 0.6), bridgeSteelMat);
      topBar.position.set(0, 7.15, 0); pg.add(topBar);
      const botBar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, span + 0.6), bridgeSteelMat);
      botBar.position.set(0, 6.25, 0); pg.add(botBar);

      // Authentic blue-and-white Russian road gantry signs on BOTH faces!
      const sTex1 = makeSignTex('СЕВЕРНЫЕ МОСТЫ', '← ЦЕНТР · УЛ. КРАСНАЯ', '#165296', '#ffffff', '#7cc0ff', 640, 176);
      const sTex2 = makeSignTex('УЛ. СЕВЕРНАЯ', 'ПАРК ГАЛИЦКОГО · ЧМР →', '#165296', '#ffffff', '#7cc0ff', 640, 176);
      const m1 = new THREE.MeshStandardMaterial({ map: sTex1, emissive: 0xd8ecff, emissiveMap: sTex1, emissiveIntensity: 0.25, roughness: 0.35 });
      const m2 = new THREE.MeshStandardMaterial({ map: sTex2, emissive: 0xd8ecff, emissiveMap: sTex2, emissiveIntensity: 0.25, roughness: 0.35 });
      signMats.push(m1, m2);

      for (const [signZ, matF, matB] of [[-7.2, m1, m2], [7.8, m2, m1]]) {
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.85, 7.2), bridgeSteelMat);
        box.position.set(0, 6.72, signZ); pg.add(box);
        const f = new THREE.Mesh(new THREE.PlaneGeometry(7.0, 1.72), matF);
        f.position.set(0.13, 6.72, signZ); f.rotation.y = Math.PI * 0.5; pg.add(f);
        const b = new THREE.Mesh(new THREE.PlaneGeometry(7.0, 1.72), matB);
        b.position.set(-0.13, 6.72, signZ); b.rotation.y = -Math.PI * 0.5; pg.add(b);
      }
    }

    // Steel Railway Catenary Portals crossing perpendicularly beside the viaduct (visual cue of Krasnodar rail corridor!)
    for (const sRail of [-24, -4]) {
      for (const off of [-20.5, 22.0]) {
        const [rx, ry, rz] = ptOnBridge(sRail, off);
        const mast = new THREE.Mesh(new THREE.BoxGeometry(0.32, 10.5, 0.32), darkIronMat);
        mast.position.set(rx, ry + 4.8, rz); mast.castShadow = true; sev.add(mast);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.16, 0.18), darkIronMat);
        arm.position.set(rx, ry + 9.6, rz); arm.rotation.y = bridgeYaw; sev.add(arm);
      }
    }

    // Modern Krasnodar Glass Transit Shelter «ОСТ. СЕВЕРНЫЕ МОСТЫ» safely outside North sidewalk (s=-40, off=-17.8m)
    {
      const [sx, sy, sz] = ptOnBridge(-40, -17.8);
      const stop = new THREE.Group();
      stop.position.set(sx, sy, sz);
      stop.rotation.y = bridgeYaw;
      sev.add(stop);

      const pad = new THREE.Mesh(new THREE.BoxGeometry(7.4, 1.2, 3.2), concreteMat);
      pad.position.y = -0.52; pad.receiveShadow = true; stop.add(pad);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.14, 2.2), darkIronMat);
      roof.position.set(0, 2.72, 0); roof.castShadow = true; stop.add(roof);
      const glassBack = new THREE.Mesh(new THREE.BoxGeometry(5.8, 2.35, 0.08), glassShelterMat);
      glassBack.position.set(0, 1.45, -0.92); stop.add(glassBack);
      for (const lx of [-2.9, 0, 2.9]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.7, 0.12), darkIronMat);
        p.position.set(lx, 1.35, -0.92); stop.add(p);
      }
      const stTex = makeSignTex('ОСТ. СЕВЕРНЫЕ МОСТЫ', 'ТРОЛЛЕЙБУС 13, 14 · АВТОБУС 2Е, 26', '#1c2632', '#f4f8ff', '#5cb4ff', 512, 128);
      const stMat = new THREE.MeshStandardMaterial({ map: stTex, roughness: 0.35 });
      signMats.push(stMat);
      const fascia = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 0.62), stMat);
      fascia.position.set(0, 2.78, 1.12); stop.add(fascia);
      addParkBench(stop, 0, 0.08, -0.42, 0);
    }
  }

  return {
    group: root,
    fountainJets,
    setTimeMode(mode) {
      const isNight = mode === 'night';
      const isSunset = mode === 'sunset';
      for (const m of warmLedMats) m.emissiveIntensity = isNight ? 2.5 : (isSunset ? 1.65 : 0.72);
      for (const m of signMats) m.emissiveIntensity = isNight ? 0.72 : (isSunset ? 0.38 : 0.14);
      flameMat.emissiveIntensity = isNight ? 3.8 : (isSunset ? 3.1 : 2.2);
    },
  };
}
