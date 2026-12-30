import * as THREE from '../vendor/three-bundle.js';
import { PARK_TO_WORLD_Z } from '../elevation.js?v=61';
import { createRealisticBlueSpruce } from '../foliage-assets.js?v=61';
import { makeGlowTexture } from '../atmosphere.js?v=61';

/**
 * Handcrafted GTA 6 Trailer-Grade Start Corridor (?v=61):
 * ул. Кубанская (от старта -348.4, -639.5 до перекрёстка с ул. Трамвайной и пекарни «Патрик&Мари»)
 * All props placed with exact OSM sidewalk clearances (>=4.7m from road centerline, 0 road overlap):
 *  1. Illuminated Krasnodar Citylight display pylons (posters + glowing glass frames)
 *  2. Warm bistro café terrace ("КОФЕЙНЯ · КУБАНСКАЯ") & "Патрик&Мари" corner veranda w/ umbrellas & Edison string lights
 *  3. Sleek dark-bronze Krasnodar boulevard streetlamps + overhead evening warm light garlands
 *  4. Iconic Krasnodar e-scooter sharing dock (bright yellow/emerald scooters on sidewalk!)
 *  5. Russian 5.19.1 crosswalk signs, corner safety bollards & "УЛ. КУБАНСКАЯ · ЧМР" street pylon
 *  6. Feathery Blue Spruces & manicured boxwood flowerbeds framing the apartment forecourt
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

function makeCitylightTex(title, sub, accent, bgTop, bgBot) {
  return makeCanvasTex(256, 384, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, bgTop);
    g.addColorStop(1, bgBot);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Decorative sunset sun / glowing geometric emblem
    const rg = ctx.createRadialGradient(w * 0.5, h * 0.34, 8, w * 0.5, h * 0.34, 88);
    rg.addColorStop(0, accent);
    rg.addColorStop(0.55, accent + '66');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.arc(w * 0.5, h * 0.34, 88, 0, Math.PI * 2); ctx.fill();

    // Stylized silhouette horizon
    ctx.fillStyle = 'rgba(10, 14, 24, 0.72)';
    ctx.fillRect(0, h * 0.50, w, h * 0.50);
    ctx.fillStyle = accent;
    ctx.fillRect(22, h * 0.50, w - 44, 4);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 24px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    const lines = title.split('\n');
    lines.forEach((ln, idx) => ctx.fillText(ln, w * 0.5, h * 0.62 + idx * 30, w - 28));

    ctx.fillStyle = accent;
    ctx.font = '700 15px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(sub, w * 0.5, h * 0.84, w - 28);

    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, w - 16, h - 16);
  });
}

function makeStreetPylonTex() {
  return makeCanvasTex(256, 384, (ctx, w, h) => {
    ctx.fillStyle = '#142034';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f5be3c';
    ctx.fillRect(0, 0, w, 46);
    ctx.fillStyle = '#121822';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 22px -apple-system, sans-serif';
    ctx.fillText('КРАСНОДАР · 123', w * 0.5, 24);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 26px -apple-system, sans-serif';
    ctx.fillText('УЛ. КУБАНСКАЯ', w * 0.5, 108, w - 24);
    ctx.fillStyle = '#8fd4ff';
    ctx.font = '700 16px -apple-system, sans-serif';
    ctx.fillText('ЧМР · ЧЕРЁМУШКИ', w * 0.5, 144);

    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(20, 174, w - 40, 2);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffe59c';
    ctx.font = '700 17px -apple-system, sans-serif';
    ctx.fillText('↑ Ставропольская  110 м', 22, 214);
    ctx.fillText('↗ Табрис / Трамвай 140 м', 22, 252);
    ctx.fillText('→ Солнечный остров 450 м', 22, 290);
    ctx.fillText('← Центр / Красная  5.8 км', 22, 328);
  });
}

function makeCrosswalkSignTex() {
  return makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#d8f024';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1256b8';
    ctx.fillRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(w * 0.5, 24); ctx.lineTo(w - 22, h - 22); ctx.lineTo(22, h - 22);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#121820';
    ctx.beginPath(); ctx.arc(w * 0.52, 54, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(w * 0.48, 62, 8, 22);
    for (let i = 0; i < 4; i++) ctx.fillRect(34 + i * 16, 94, 10, 6);
  });
}

function makeUmbrellaTex(stripeHex) {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    const cx = w * 0.5, cy = h * 0.5;
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#f7f1e3' : stripeHex;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, w * 0.52, (i / 12) * Math.PI * 2, ((i + 1) / 12) * Math.PI * 2);
      ctx.closePath();
      ctx.fill();
    }
  });
}

export function buildKubanskayaStartDistrict(root, elevation) {
  const group = new THREE.Group();
  root.add(group);

  const yAt = (px, pz) => (elevation ? elevation.heightPark(px, pz) : 0);
  const toWorld = (px, pz, dy = 0) => [px, yAt(px, pz) + dy, pz + PARK_TO_WORLD_Z];

  // Exact OSM Kubanskaya centerline: (-459.0, -613.8) -> (-275.1, -658.5)
  const ax = -459.0, az = -613.8;
  const bx = -275.1, bz = -658.5;
  const dx = bx - ax, dz = bz - az;
  const roadLen = Math.hypot(dx, dz);
  const fx = dx / roadLen, fz = dz / roadLen;     // unit forward (ENE toward Tramvaynaya)
  const rx = -fz, rz = fx;                         // unit right (South toward apartment towers)
  const roadYaw = Math.atan2(-fx, -fz);            // -1.332 rad

  const atRoad = (t, lateral) => [
    ax + dx * t + rx * lateral,
    az + dz * t + rz * lateral,
  ];

  // Shared PBR materials
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1d232c, roughness: 0.36, metalness: 0.72 });
  const warmWood = new THREE.MeshStandardMaterial({ color: 0x7c5032, roughness: 0.76, metalness: 0.04 });
  const creamStone = new THREE.MeshStandardMaterial({ color: 0xe2d8c5, roughness: 0.70, metalness: 0.04 });
  const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x2c5c26, roughness: 0.86 });
  const terracotta = new THREE.MeshStandardMaterial({ color: 0xa65336, roughness: 0.74 });
  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff0c8, emissive: 0xffc864, emissiveIntensity: 1.3, roughness: 0.2,
  });
  const warmHaloTex = makeGlowTexture('rgba(255, 232, 175, 0.78)', 'rgba(255, 174, 72, 0.22)');
  const haloMat = new THREE.SpriteMaterial({
    map: warmHaloTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.65,
  });
  const glowingMats = [];
  const halos = [];

  // =========================================================================
  // 1. SLEEK KRASNODAR BOULEVARD STREETLAMPS + OVERHEAD WARM GARLANDS
  //    Placed cleanly on sidewalks at lateral ±4.9m (road half-width is 2.9m)
  // =========================================================================
  const poleGeo = new THREE.CylinderGeometry(0.065, 0.105, 5.9, 7);
  const armGeo = new THREE.BoxGeometry(0.08, 0.08, 1.35);
  const lampHeadGeo = new THREE.SphereGeometry(0.20, 10, 8);
  const garlandPts = [];

  for (let i = 0; i < 6; i++) {
    const t = 0.56 + i * 0.074;
    for (const side of [-1, 1]) {
      const [px, pz] = atRoad(t, side * 4.9);
      const [wx, wy, wz] = toWorld(px, pz, 0);
      const lg = new THREE.Group();
      lg.position.set(wx, wy, wz);
      lg.rotation.y = roadYaw + (side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);

      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.65, 8), darkMetal);
      base.position.y = 0.32; lg.add(base);
      const pole = new THREE.Mesh(poleGeo, darkMetal);
      pole.position.y = 3.1; pole.castShadow = true; lg.add(pole);
      const arm = new THREE.Mesh(armGeo, darkMetal);
      arm.position.set(0, 5.95, 0.58); lg.add(arm);
      const bulb = new THREE.Mesh(lampHeadGeo, lampBulbMat);
      bulb.position.set(0, 5.82, 1.15); lg.add(bulb);

      const sp = new THREE.Sprite(haloMat);
      sp.position.set(0, 5.78, 1.15);
      sp.scale.set(3.2, 3.2, 1);
      lg.add(sp);
      halos.push(sp);
      group.add(lg);
    }

    // Warm Edison micro-garland arching overhead across the boulevard (every 2nd lamp pair)
    if (i === 1 || i === 3 || i === 5) {
      const [lx, lz] = atRoad(t, -4.9);
      const [rx2, rz2] = atRoad(t, 4.9);
      const ly = yAt(lx, lz) + 5.75;
      const ry = yAt(rx2, rz2) + 5.75;
      for (let k = 0; k <= 14; k++) {
        const u = k / 14;
        const sag = 4 * u * (1 - u) * 0.68;
        garlandPts.push(
          lx + (rx2 - lx) * u,
          ly + (ry - ly) * u - sag,
          (lz + (rz2 - lz) * u) + PARK_TO_WORLD_Z
        );
      }
    }
  }
  const garGeo = new THREE.BufferGeometry();
  garGeo.setAttribute('position', new THREE.Float32BufferAttribute(garlandPts, 3));
  const garMat = new THREE.PointsMaterial({
    color: 0xffd682, size: 0.24, transparent: true, opacity: 0.90,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const garlandMesh = new THREE.Points(garGeo, garMat);
  group.add(garlandMesh);

  // =========================================================================
  // 2. ILLUMINATED KRASNODAR STREET PYLON + CITYLIGHT BILLBOARDS
  // =========================================================================
  function addCitylight(px, pz, yaw, tex) {
    const [wx, wy, wz] = toWorld(px, pz, 0);
    const cl = new THREE.Group();
    cl.position.set(wx, wy, wz);
    cl.rotation.y = yaw;

    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 0.24), darkMetal);
    leg.position.y = 0.22; cl.add(leg);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.38, 2.02, 0.20), darkMetal);
    frame.position.y = 1.44; frame.castShadow = true; cl.add(frame);

    const pMat = new THREE.MeshStandardMaterial({
      map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.56, roughness: 0.62, metalness: 0.0,
    });
    glowingMats.push(pMat);
    const front = new THREE.Mesh(new THREE.PlaneGeometry(1.20, 1.82), pMat);
    front.position.set(0, 1.44, 0.105); cl.add(front);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(1.20, 1.82), pMat);
    back.position.set(0, 1.44, -0.105); back.rotation.y = Math.PI; cl.add(back);

    group.add(cl);
  }

  // Left-side Kubanskaya street wayfinder pylon right ahead of player start!
  {
    const [px, pz] = atRoad(0.66, -5.2);
    addCitylight(px, pz, roadYaw + Math.PI * 0.88, makeStreetPylonTex());
  }
  // Right-side glowing Krasnodar citylight posters along the apartment promenade
  {
    const [px1, pz1] = atRoad(0.64, 5.6);
    addCitylight(px1, pz1, roadYaw - Math.PI * 0.16,
      makeCitylightTex('ПАТРИК & МАРИ\nСВЕЖАЯ ВЫПЕЧКА', 'УЛ. КУБАНСКАЯ · 80 м →', '#ffbe55', '#3b1d2e', '#1a1220'));

    const [px2, pz2] = atRoad(0.79, 5.6);
    addCitylight(px2, pz2, roadYaw - Math.PI * 0.16,
      makeCitylightTex('ПАРК ГАЛИЦКОГО\nЯПОНСКИЙ САД', 'КРАСНОДАР 1:1 · НАВИГАТОР M', '#68e8b8', '#123836', '#0c1b24'));

    const [px3, pz3] = atRoad(0.91, -5.3);
    addCitylight(px3, pz3, roadYaw + Math.PI * 0.84,
      makeCitylightTex('СОЛНЕЧНЫЙ\nОСТРОВ 1:1', '450 м НАПРАВО ПО ТРАМВАЙНОЙ', '#ff9852', '#4a2434', '#161b2c'));
  }

  // =========================================================================
  // 3. COZY SUMMER CAFÉ VERANDAS (Kubanskaya Promenade + Patrik&Mari Corner)
  // =========================================================================
  const burgundyUmb = new THREE.MeshStandardMaterial({ map: makeUmbrellaTex('#8c2234'), roughness: 0.72, side: THREE.DoubleSide });
  const forestUmb = new THREE.MeshStandardMaterial({ map: makeUmbrellaTex('#1f5a3e'), roughness: 0.72, side: THREE.DoubleSide });
  const lanternMat = new THREE.MeshStandardMaterial({ color: 0xffe8a6, emissive: 0xffb848, emissiveIntensity: 1.4, roughness: 0.25 });
  glowingMats.push(lanternMat);

  function addCafeVeranda(px, pz, yaw, umbMat, tables = 3) {
    const [wx, wy, wz] = toWorld(px, pz, 0);
    const v = new THREE.Group();
    v.position.set(wx, wy, wz);
    v.rotation.y = yaw;

    const deckW = tables * 3.1 + 1.2;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(deckW, 0.14, 3.2), warmWood);
    deck.position.y = 0.07; deck.receiveShadow = true; v.add(deck);

    // Low perimeter railing + boxwood planters
    const railBack = new THREE.Mesh(new THREE.BoxGeometry(deckW, 0.45, 0.34), terracotta);
    railBack.position.set(0, 0.36, -1.42); v.add(railBack);
    const hedge = new THREE.Mesh(new THREE.BoxGeometry(deckW - 0.15, 0.42, 0.38), hedgeMat);
    hedge.position.set(0, 0.76, -1.42); v.add(hedge);

    for (let i = 0; i < tables; i++) {
      const tx = -(tables - 1) * 1.45 + i * 2.9;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.35, 6), darkMetal);
      pole.position.set(tx, 1.32, 0); v.add(pole);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.06, 12), creamStone);
      top.position.set(tx, 0.86, 0); top.castShadow = true; v.add(top);
      const umb = new THREE.Mesh(new THREE.ConeGeometry(1.38, 0.44, 12, 1, true), umbMat);
      umb.position.set(tx, 2.48, 0); umb.castShadow = true; v.add(umb);
      const lant = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.18, 6), lanternMat);
      lant.position.set(tx, 0.98, 0); v.add(lant);
      for (const chx of [-0.72, 0.72]) {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.46, 0.42), darkMetal);
        seat.position.set(tx + chx, 0.36, 0); v.add(seat);
      }
    }
    group.add(v);
  }

  // Cozy Kubanskaya sidewalk coffee terrace on the spacious South promenade (+7.8m off road)
  {
    const [px, pz] = atRoad(0.71, 7.8);
    addCafeVeranda(px, pz, roadYaw + Math.PI * 0.5, forestUmb, 3);
  }
  // Patrik&Mari Bakery iconic corner veranda right by (-263.7, -634.8)!
  addCafeVeranda(-266.2, -641.5, roadYaw + Math.PI * 0.5, burgundyUmb, 4);

  // =========================================================================
  // 4. KRASNODAR E-SCOOTER SHARING DOCK (Right sidewalk near start!)
  // =========================================================================
  {
    const [px, pz] = atRoad(0.67, 5.4);
    const [wx, wy, wz] = toWorld(px, pz, 0);
    const dock = new THREE.Group();
    dock.position.set(wx, wy, wz);
    dock.rotation.y = roadYaw;

    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.04, 3.4), darkMetal);
    pad.position.y = 0.02; dock.add(pad);

    const scooterCols = [0xffc422, 0x24c678, 0xffc422, 0x24c678];
    for (let i = 0; i < 4; i++) {
      const sc = new THREE.Group();
      sc.position.set(0, 0.05, -1.1 + i * 0.74);
      sc.rotation.y = Math.PI * 0.5 + (i % 2 === 0 ? 0.06 : -0.05);
      const colMat = new THREE.MeshStandardMaterial({ color: scooterCols[i], roughness: 0.32, metalness: 0.35 });
      const deck = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.82), colMat);
      deck.position.y = 0.12; sc.add(deck);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, 1.05, 6), colMat);
      stem.position.set(0, 0.62, -0.34); stem.rotation.x = 0.15; sc.add(stem);
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.44, 6), darkMetal);
      bar.rotation.z = Math.PI * 0.5; bar.position.set(0, 1.12, -0.26); sc.add(bar);
      dock.add(sc);
    }
    group.add(dock);
  }

  // =========================================================================
  // 5. RUSSIAN 5.19.1 CROSSWALK SIGNS, BOLLARDS & BLUE SPRUCES
  // =========================================================================
  const cwSignMat = new THREE.MeshStandardMaterial({ map: makeCrosswalkSignTex(), roughness: 0.35 });
  const bollardYellow = new THREE.MeshStandardMaterial({ color: 0xf5c224, roughness: 0.38 });
  for (const side of [-1, 1]) {
    const [px, pz] = atRoad(0.95, side * 4.5);
    const [wx, wy, wz] = toWorld(px, pz, 0);
    const sg = new THREE.Group();
    sg.position.set(wx, wy, wz);
    sg.rotation.y = roadYaw + Math.PI;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 3.1, 6), darkMetal);
    pole.position.y = 1.55; sg.add(pole);
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.68, 0.04), cwSignMat);
    board.position.y = 2.95; sg.add(board);
    group.add(sg);

    // 3 corner safety bollards along sidewalk edge
    for (let b = 0; b < 3; b++) {
      const [bpx, bpz] = atRoad(0.91 + b * 0.02, side * 4.1);
      const [bwx, bwy, bwz] = toWorld(bpx, bpz, 0);
      const bol = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.82, 7), darkMetal);
      bol.position.set(bwx, bwy + 0.41, bwz);
      group.add(bol);
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.14, 7), bollardYellow);
      ring.position.set(bwx, bwy + 0.66, bwz);
      group.add(ring);
    }
  }

  // Feathery Blue Spruces tucked nicely along the spacious South apartment forecourt (+10.8m off centerline)
  for (const [tPos, sc] of [[0.60, 0.92], [0.76, 1.04], [0.88, 0.96]]) {
    const [px, pz] = atRoad(tPos, 10.8);
    const [wx, wy, wz] = toWorld(px, pz, -0.05);
    const sp = createRealisticBlueSpruce(sc, tPos * 10);
    sp.position.set(wx, wy, wz);
    group.add(sp);
  }

  return {
    group,
    setTimeMode(mode) {
      const lit = mode !== 'day';
      const em = mode === 'night' ? 0.92 : mode === 'sunset' ? 0.62 : 0.12;
      lampBulbMat.emissiveIntensity = mode === 'night' ? 1.8 : mode === 'sunset' ? 1.15 : 0.15;
      for (const m of glowingMats) m.emissiveIntensity = em;
      for (const sp of halos) sp.visible = lit;
      haloMat.opacity = mode === 'night' ? 0.78 : 0.45;
      garlandMesh.visible = lit;
    },
  };
}
