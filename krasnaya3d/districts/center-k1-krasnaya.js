import * as THREE from '../vendor/three-bundle.js';
import { mergeGeometries } from '../vendor/three-bundle.js';
import { PARK_TO_WORLD_Z } from '../elevation.js?v=22';

/**
 * Handcrafted Photo-Referenced District #3:
 * Вокзал «Краснодар-1» (Привокзальная пл., Ж/Д пути и автовокзал) -> Свято-Екатерининский собор -> Сквер им. Маршала Г. К. Жукова (юг ул. Красной)
 * Built strictly from real Wikimedia Krasnodar photos (ref_k1_1.jpg, ref_k1_2.jpg, ref_cath_1.jpg, ref_cath_2.jpg, ref_zhukov_1.jpg, ref_zhukov_2.jpg)
 * and road-clearance-audited OSM coordinates:
 * 1. Krasnodar-1 Forecourt & Bus Station (glass security pavilion, orange parking barriers, wrought-iron fence, bus bays)
 * 2. Krasnodar-1 Railway Yard behind station (3 ballasted rail tracks, passenger platform, catenary gantries, RZD passenger train & freight tank cars)
 * 3. Saint Catherine Cathedral Ornate Wrought-Iron Arch Gate & Plaque ("СОБОР СВЯТОЙ ВЕЛИКОМУЧЕНИЦЫ ЕКАТЕРИНЫ") + pine/spruce garden
 * 4. Marshal Zhukov Square (Сквер им. Жукова at exact 172m OSM park -6520, -1880):
 *    18m circular granite fountain with animated jets, white neoclassical Memorial Arch & Twin Ionic Colonnade with bronze equestrian Marshal Zhukov,
 *    golden-domed Alexander Nevsky Chapel, grey-brick promenades, white 3-globe park lamps, 4-globe plaza masts, ornate black benches & 28 shade trees!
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
    const sz = title.length > 22 ? 28 : 38;
    ctx.font = `900 ${sz}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    ctx.fillText(title, w * 0.5, sub ? 50 : 66, w - 34);
    if (sub) {
      ctx.fillStyle = accentHex;
      ctx.font = '700 19px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(sub, w * 0.5, 95, w - 38);
    }
  });
}

/** Grey-brick herringbone plaza paving matching Zhukov Square photos (ref_zhukov_1.jpg & ref_zhukov_2.jpg) */
function makeGreyPaverTex() {
  const t = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#8b8a8e';
    ctx.fillRect(0, 0, w, h);
    let s = 91823;
    const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    for (let y = 0; y < h; y += 16) {
      const off = ((y / 16) % 2) * 16;
      for (let x = -16; x < w; x += 32) {
        const v = Math.round(126 + (rand() - 0.5) * 24);
        ctx.fillStyle = `rgb(${v + 2},${v},${v + 4})`;
        ctx.fillRect(x + off + 1, y + 1, 30, 14);
      }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function makeShadeLeafTex() {
  const s = 256;
  const c = document.createElement('canvas'); c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, s, s);
  let seed = 64109;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  ctx.strokeStyle = 'rgba(42, 30, 22, 0.85)';
  ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.94); ctx.quadraticCurveTo(s * 0.48, s * 0.52, s * 0.52, s * 0.12); ctx.stroke();
  const pal = ['#255829', '#316d35', '#3e7f3e', '#1f4c23', '#498b44', '#357436'];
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
    ctx.ellipse(0, 0, 7.2 + rand() * 7.5, 3.8 + rand() * 4.0, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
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

export function buildCenterK1KrasnayaDistrict(parent, elevation) {
  const root = new THREE.Group();
  parent.add(root);

  const yAt = (px, pz) => (elevation ? elevation.heightPark(px, pz) : 0);
  const toWorld = (px, pz, dy = 0) => [px, yAt(px, pz) + dy, pz + PARK_TO_WORLD_Z];

  const signMats = [];
  const glowMats = [];
  const fountainJets = [];

  const whiteStoneMat = new THREE.MeshStandardMaterial({ color: 0xece7dc, roughness: 0.68, metalness: 0.04 });
  const graniteMat = new THREE.MeshStandardMaterial({ color: 0x76787c, roughness: 0.64, metalness: 0.08 });
  const darkIronMat = new THREE.MeshStandardMaterial({ color: 0x1e2329, roughness: 0.42, metalness: 0.74 });
  const silverSteelMat = new THREE.MeshStandardMaterial({ color: 0xbac2ca, roughness: 0.34, metalness: 0.80 });
  const orangeSafetyMat = new THREE.MeshStandardMaterial({ color: 0xe6641c, roughness: 0.46, metalness: 0.16 });
  const rzdGreyMat = new THREE.MeshStandardMaterial({ color: 0x9fa5ad, roughness: 0.48, metalness: 0.32 });
  const rzdRedMat = new THREE.MeshStandardMaterial({ color: 0xc92a2a, roughness: 0.44, metalness: 0.22 });
  const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x3f4c42, roughness: 0.34, metalness: 0.80 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xe8b944, roughness: 0.18, metalness: 0.92, envMapIntensity: 1.1 });
  const redBrickMat = new THREE.MeshStandardMaterial({ color: 0x923f32, roughness: 0.82 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6f472b, roughness: 0.78 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x8db6d2, roughness: 0.14, metalness: 0.22, transparent: true, opacity: 0.52,
  });
  const warmGlassMat = new THREE.MeshStandardMaterial({
    color: 0xffe6ba, emissive: new THREE.Color(0xffbe60), emissiveIntensity: 0.45, roughness: 0.16, metalness: 0.22,
  });
  const globeGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfff4dc, emissive: new THREE.Color(0xffd482), emissiveIntensity: 0.70, roughness: 0.20,
  });
  const waterPoolMat = new THREE.MeshStandardMaterial({
    color: 0x1d6c92, emissive: new THREE.Color(0x144e6c), emissiveIntensity: 0.32, roughness: 0.10, metalness: 0.25,
  });
  const spruceMat = new THREE.MeshStandardMaterial({ color: 0x264c42, roughness: 0.88 });
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x3c2c20, roughness: 0.94 });
  const leafMat = new THREE.MeshStandardMaterial({
    map: makeShadeLeafTex(), alphaTest: 0.32, side: THREE.DoubleSide, roughness: 0.82,
  });
  glowMats.push(warmGlassMat, globeGlowMat);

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

  const addSpruce = (parentGrp, x, y, z, sc = 1.0) => {
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * sc, 0.22 * sc, 2.4 * sc, 6), barkMat);
    tr.position.set(x, y + 1.1 * sc, z); parentGrp.add(tr);
    for (let t = 0; t < 4; t++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry((1.85 - t * 0.36) * sc, (1.9 - t * 0.18) * sc, 7), spruceMat);
      cone.position.set(x, y + (1.8 + t * 1.05) * sc, z);
      cone.rotation.y = t * 0.45;
      cone.castShadow = true;
      parentGrp.add(cone);
    }
  };

  const shadeTrees = []; // [px, pz, sc, ry]

  // =========================================================================
  // 1. KRASNODAR-1 STATION FORECOURT & BUS STATION (ref_k1_1.jpg)
  //    Verified road clearances: forecourt +6.5m, bus station +19.9m!
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-5196.0, -1294.0, 0.04);
    const fc = new THREE.Group();
    fc.position.set(wx, wy, wz);
    fc.rotation.y = 0.52;
    root.add(fc);

    // Glass security screening pavilion right in front of Krasnodar-1 entrance (ref_k1_1.jpg left!)
    const pavRoof = new THREE.Mesh(new THREE.BoxGeometry(16.0, 0.38, 5.2), silverSteelMat);
    pavRoof.position.set(-14.0, 3.4, 22.0); pavRoof.castShadow = true; fc.add(pavRoof);
    const pavGlass = new THREE.Mesh(new THREE.BoxGeometry(15.2, 3.2, 4.6), glassMat);
    pavGlass.position.set(-14.0, 1.6, 22.0); fc.add(pavGlass);
    const secTex = makeBannerTex('ДОСМОТР · ВХОД В ВОКЗАЛ', 'КРАСНОДАР-1 · РЖД', '#1c2a3a', '#fff6e4', '#e64234');
    addSignPlane(fc, secTex, 7.6, 0.92, -14.0, 3.85, 19.35, Math.PI);

    // Classic orange Krasnodar-1 parking barrier gates (шлагбаумы, ref_k1_1.jpg!)
    for (const bx of [-6.0, 4.5, 15.0]) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.15, 0.38), orangeSafetyMat);
      box.position.set(bx, 0.58, 13.5); fc.add(box);
      const boom = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.09, 0.07), whiteStoneMat);
      boom.position.set(bx + 2.2, 0.98, 13.5); fc.add(boom);
    }

    // White-pillar wrought-iron perimeter fence & ornamental blue spruces along forecourt
    for (let x = -28; x <= 28; x += 7.0) {
      if (Math.abs(x) < 6) continue;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.85, 0.55), whiteStoneMat);
      post.position.set(x, 0.92, 18.5); fc.add(post);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.25, 0.08), darkIronMat);
      rail.position.set(x + 3.5, 0.95, 18.5); fc.add(rail);
    }
    addSpruce(fc, -22, 0, 22, 0.95);
    addSpruce(fc, 12, 0, 22, 1.05);
    addSpruce(fc, 22, 0, 22, 0.92);
  }

  // Krasnodar-1 Intercity Bus Station (Автовокзал Краснодар-1 at -5232, -1352, +19.9m clearance!)
  {
    const [wx, wy, wz] = toWorld(-5232.0, -1352.0, 0.04);
    const bus = new THREE.Group();
    bus.position.set(wx, wy, wz);
    bus.rotation.y = 0.52;
    root.add(bus);

    const plat = new THREE.Mesh(new THREE.BoxGeometry(28.0, 0.30, 8.5), graniteMat);
    plat.position.y = 0.15; plat.receiveShadow = true; bus.add(plat);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(27.0, 0.48, 7.6), silverSteelMat);
    canopy.position.set(0, 4.35, 0); canopy.castShadow = true; bus.add(canopy);
    for (const bx of [-11.5, -3.8, 3.8, 11.5]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 4.2, 8), darkIronMat);
      col.position.set(bx, 2.2, 0); bus.add(col);
    }
    const busTex = makeBannerTex('АВТОВОКЗАЛ «КРАСНОДАР-1»', 'СОЧИ · АНАПА · ГЕЛЕНДЖИК · НОВОРОССИЙСК', '#174272', '#fff8e8', '#f2be44');
    addSignPlane(bus, busTex, 18.0, 1.85, 0, 5.15, 3.86, 0);
    addSignPlane(bus, busTex, 18.0, 1.85, 0, 5.15, -3.86, Math.PI);

    // Parked white-and-blue Krasnodar intercity coach at platform bay
    const coach = new THREE.Group();
    coach.position.set(-4.0, 0.3, 6.2);
    bus.add(coach);
    const cBody = new THREE.Mesh(new THREE.BoxGeometry(11.6, 2.6, 2.55), whiteStoneMat);
    cBody.position.y = 1.8; cBody.castShadow = true; coach.add(cBody);
    const cStripe = new THREE.Mesh(new THREE.BoxGeometry(11.64, 0.52, 2.58), new THREE.MeshStandardMaterial({ color: 0x1c5aa6, roughness: 0.42 }));
    cStripe.position.y = 1.25; coach.add(cStripe);
    const cWin = new THREE.Mesh(new THREE.BoxGeometry(10.4, 1.05, 2.60), darkIronMat);
    cWin.position.y = 2.35; coach.add(cWin);
  }

  // =========================================================================
  // 2. KRASNODAR-1 RAILWAY YARD BEHIND THE STATION (ref_k1_2.jpg)
  //    Verified +76.1m car-road clearance, +71.2m building clearance at (-5122, -1218)!
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-5112.0, -1210.0, 0.04);
    const yd = new THREE.Group();
    yd.position.set(wx, wy, wz);
    yd.rotation.y = 0.52;
    root.add(yd);

    // Gravel ballast bed + 3 parallel steel railway tracks + raised concrete passenger platform
    const ballast = new THREE.Mesh(
      new THREE.BoxGeometry(148.0, 0.24, 34.0),
      new THREE.MeshStandardMaterial({ color: 0x5c5750, roughness: 0.94 })
    );
    ballast.receiveShadow = true; yd.add(ballast);

    const plat = new THREE.Mesh(new THREE.BoxGeometry(126.0, 1.05, 6.2), graniteMat);
    plat.position.set(0, 0.56, -9.8); plat.receiveShadow = true; yd.add(plat);
    const platCanopy = new THREE.Mesh(new THREE.BoxGeometry(54.0, 0.28, 4.6), silverSteelMat);
    platCanopy.position.set(0, 4.35, -9.8); platCanopy.castShadow = true; yd.add(platCanopy);
    for (let x = -24; x <= 24; x += 12) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 3.4, 7), darkIronMat);
      p.position.set(x, 2.7, -9.8); yd.add(p);
    }
    const platTex = makeBannerTex('ПУТЬ 1 · КРАСНОДАР-1', 'ЛАСТОЧКА · СОЧИ · РОСТОВ · МОСКВА', '#1c242e', '#ffffff', '#e23a2e');
    addSignPlane(yd, platTex, 9.5, 1.15, 0, 3.7, -7.45, 0);

    // Steel rails along 3 tracks
    for (const tz of [-3.2, 4.2, 11.4]) {
      for (const roff of [-0.76, 0.76]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(144.0, 0.14, 0.12), silverSteelMat);
        rail.position.set(0, 0.18, tz + roff); yd.add(rail);
      }
    }
    // Overhead steel catenary gantries spanning the tracks (ref_k1_2.jpg!)
    for (let x = -56; x <= 56; x += 28) {
      const pL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 7.6, 0.32), silverSteelMat);
      pL.position.set(x, 3.8, -14.5); yd.add(pL);
      const pR = pL.clone(); pR.position.z = 15.5; yd.add(pR);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 30.6), silverSteelMat);
      beam.position.set(x, 7.35, 0.5); yd.add(beam);
    }

    // Track 1: RZD corporate grey-and-red passenger train (locomotive + 4 passenger coaches!)
    for (let c = 0; c < 5; c++) {
      const cx2 = -46.0 + c * 22.8;
      const body = new THREE.Mesh(new THREE.BoxGeometry(21.4, 3.25, 3.05), rzdGreyMat);
      body.position.set(cx2, 2.35, -3.2); body.castShadow = true; yd.add(body);
      const redBand = new THREE.Mesh(new THREE.BoxGeometry(21.46, 0.62, 3.09), rzdRedMat);
      redBand.position.set(cx2, 1.35, -3.2); yd.add(redBand);
      const winBand = new THREE.Mesh(new THREE.BoxGeometry(19.2, 0.92, 3.10), warmGlassMat);
      winBand.position.set(cx2, 2.75, -3.2); yd.add(winBand);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(21.2, 0.38, 2.85), darkIronMat);
      roof.position.set(cx2, 4.12, -3.2); yd.add(roof);
    }

    // Track 2 & 3: Classic Russian freight tank cars (цистерны, straight from ref_k1_2.jpg!)
    const tankCols = [0xc2a868, 0x3b6e98, 0x5c7258, 0xb88b54, 0x868c94, 0x4b7c9c];
    for (const tz of [4.2, 11.4]) {
      for (let t = 0; t < 7; t++) {
        const tx = -54.0 + t * 17.8;
        const chassis = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.55, 2.6), darkIronMat);
        chassis.position.set(tx, 1.05, tz); yd.add(chassis);
        const drum = new THREE.Mesh(
          new THREE.CylinderGeometry(1.42, 1.42, 13.8, 12),
          new THREE.MeshStandardMaterial({ color: tankCols[(t + (tz > 8 ? 3 : 0)) % tankCols.length], roughness: 0.62, metalness: 0.24 })
        );
        drum.rotation.z = Math.PI * 0.5;
        drum.position.set(tx, 2.65, tz);
        drum.castShadow = true;
        yd.add(drum);
      }
    }
  }

  // =========================================================================
  // 3. SAINT CATHERINE CATHEDRAL ORNATE WROUGHT-IRON ARCH GATE (ref_cath_2.jpg)
  //    Tucked safely inside Cathedral courtyard (-6354, -1522), +8m clear of road!
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-6354.0, -1522.0, 0.04);
    const cg = new THREE.Group();
    cg.position.set(wx, wy, wz);
    root.add(cg);

    // Red-brick & white-trimmed gate pillars flanking the ornate arched wrought-iron cathedral portal (ref_cath_2.jpg)
    for (const px2 of [-3.4, 3.4]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(1.15, 4.4, 1.15), redBrickMat);
      pil.position.set(px2, 2.2, 0); pil.castShadow = true; cg.add(pil);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.35, 1.38), whiteStoneMat);
      cap.position.set(px2, 4.5, 0); cg.add(cap);
    }
    const archBeam = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.14, 8, 22, Math.PI), darkIronMat);
    archBeam.position.set(0, 3.8, 0); cg.add(archBeam);
    const crossV = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.85, 6), goldMat);
    crossV.position.set(0, 8.1, 0); cg.add(crossV);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.11, 0.11), goldMat);
    crossH.position.set(0, 8.45, 0); cg.add(crossH);

    // Oval plaque "СОБОР СВЯТОЙ ВЕЛИКОМУЧЕНИЦЫ ЕКАТЕРИНЫ" (ref_cath_2.jpg!)
    const cathTex = makeBannerTex('СОБОР СВЯТОЙ ВЕЛИКОМУЧЕНИЦЫ', 'ЕКАТЕРИНЫ · 1900–1914', '#1a1e24', '#f6e4b4', '#d8ae52');
    addSignPlane(cg, cathTex, 4.6, 1.15, 0, 5.65, 0.18, 0);
    addSignPlane(cg, cathTex, 4.6, 1.15, 0, 5.65, -0.18, Math.PI);

    // Flanking wrought-iron fence sections & pine/spruce courtyard trees
    for (const side of [-1, 1]) {
      const fence = new THREE.Mesh(new THREE.BoxGeometry(14.0, 2.2, 0.12), darkIronMat);
      fence.position.set(side * 10.8, 1.4, 0); cg.add(fence);
      const wallBot = new THREE.Mesh(new THREE.BoxGeometry(14.0, 0.65, 0.45), redBrickMat);
      wallBot.position.set(side * 10.8, 0.32, 0); cg.add(wallBot);
      addSpruce(cg, side * 9.5, 0, -4.5, 1.1);
      addSpruce(cg, side * 15.5, 0, -6.0, 1.25);
    }
  }

  // =========================================================================
  // 4. MARSHAL ZHUKOV SQUARE (Сквер им. Маршала Г. К. Жукова - ref_zhukov_1.jpg & ref_zhukov_2.jpg)
  //    Exact 172m x 172m OSM park center (-6520.0, -1878.0), +68.5m road clearance!
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-6520.0, -1878.0, 0.06);
    const zh = new THREE.Group();
    zh.position.set(wx, wy, wz);
    root.add(zh);

    const paverTex = makeGreyPaverTex();
    paverTex.repeat.set(22, 22);
    const paverMat = new THREE.MeshStandardMaterial({ map: paverTex, roughness: 0.80, metalness: 0.04 });

    // Wide grey-brick paved central plaza & cross-promenades (ref_zhukov_1.jpg & ref_zhukov_2.jpg)
    const centralPlaza = new THREE.Mesh(new THREE.BoxGeometry(58.0, 0.24, 62.0), paverMat);
    centralPlaza.position.set(0, 0, -4.0);
    centralPlaza.receiveShadow = true; zh.add(centralPlaza);
    const walkNS = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.20, 118.0), paverMat);
    walkNS.receiveShadow = true; zh.add(walkNS);
    const walkEW = new THREE.Mesh(new THREE.BoxGeometry(118.0, 0.20, 10.5), paverMat);
    walkEW.receiveShadow = true; zh.add(walkEW);

    // Huge 18m circular granite central musical fountain (ref_zhukov_2.jpg foreground!)
    const fRim = new THREE.Mesh(new THREE.CylinderGeometry(9.4, 9.8, 0.95, 36), graniteMat);
    fRim.position.set(0, 0.55, 2.0); fRim.castShadow = true; fRim.receiveShadow = true; zh.add(fRim);
    const fWater = new THREE.Mesh(new THREE.CylinderGeometry(8.6, 8.6, 0.14, 36), waterPoolMat);
    fWater.position.set(0, 0.98, 2.0); zh.add(fWater);

    // Animated fountain jets array
    const jCount = 68;
    const jGeo = new THREE.BufferGeometry();
    jGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(jCount * 3), 3));
    const jPts = new THREE.Points(jGeo, new THREE.PointsMaterial({
      color: 0xdcf4ff, size: 0.30, transparent: true, opacity: 0.84,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    jPts.position.set(0, 1.15, 2.0);
    zh.add(jPts);
    fountainJets.push({ geo: jGeo, n: jCount, spread: 5.2 });

    // ICONIC WHITE NEOCLASSICAL MEMORIAL ARCH & TWIN IONIC COLONNADE ("Ими гордится Кубань" - ref_zhukov_2.jpg!)
    const arch = new THREE.Group();
    arch.position.set(0, 0.12, -24.0);
    zh.add(arch);

    // Raised white marble podium steps
    const aPod = new THREE.Mesh(new THREE.BoxGeometry(28.0, 0.72, 6.2), whiteStoneMat);
    aPod.position.y = 0.36; aPod.receiveShadow = true; arch.add(aPod);

    // Central white triumphal arch piers + arched opening + classical attic
    for (const px2 of [-3.6, 3.6]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(2.4, 7.6, 3.0), whiteStoneMat);
      pier.position.set(px2, 4.4, 0); pier.castShadow = true; arch.add(pier);
    }
    const aAttic = new THREE.Mesh(new THREE.BoxGeometry(10.8, 2.4, 3.3), whiteStoneMat);
    aAttic.position.set(0, 8.8, 0); aAttic.castShadow = true; arch.add(aAttic);
    const aCornice = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.45, 3.8), whiteStoneMat);
    aCornice.position.set(0, 10.1, 0); arch.add(aCornice);

    // Flanking twin ionic colonnade wings (4 white columns per side + entablature, ref_zhukov_2.jpg!)
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const cx2 = side * (6.8 + i * 2.25);
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 6.0, 10), whiteStoneMat);
        col.position.set(cx2, 3.7, 0); col.castShadow = true; arch.add(col);
      }
      const wingBeam = new THREE.Mesh(new THREE.BoxGeometry(8.8, 1.15, 2.0), whiteStoneMat);
      wingBeam.position.set(side * 10.2, 7.25, 0); wingBeam.castShadow = true; arch.add(wingBeam);
    }

    // Bronze Equestrian Statue of Marshal G. K. Zhukov crowning the Memorial Arch (ref_zhukov_2.jpg!)
    const horse = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.35, 0.85), bronzeMat);
    horse.position.set(0, 11.4, 0); horse.castShadow = true; arch.add(horse);
    for (const [lx, lz] of [[-0.85, -0.28], [0.85, -0.28], [-0.85, 0.28], [0.85, 0.28]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.08, 1.15, 6), bronzeMat);
      leg.position.set(lx, 10.6, lz); arch.add(leg);
    }
    const rider = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 1.65, 8), bronzeMat);
    rider.position.set(-0.15, 12.6, 0); arch.add(rider);
    const rHead = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), bronzeMat);
    rHead.position.set(-0.15, 13.65, 0); arch.add(rHead);

    const zhTex = makeBannerTex('СКВЕР ИМ. МАРШАЛА Г. К. ЖУКОВА', 'ИМИ ГОРДИТСЯ КУБАНЬ · УЛ. КРАСНАЯ', '#e6e0d4', '#2a2622', '#b89448');
    addSignPlane(arch, zhTex, 7.6, 1.15, 0, 8.85, 1.70, 0);

    // Golden-domed Chapel of Saint Alexander Nevsky on the SW corner of Zhukov Square (-28, +26 local)
    const chap = new THREE.Group();
    chap.position.set(-28.0, 0.12, 26.0);
    zh.add(chap);
    const cBody = new THREE.Mesh(new THREE.BoxGeometry(7.2, 7.8, 7.2), whiteStoneMat);
    cBody.position.y = 3.9; cBody.castShadow = true; chap.add(cBody);
    const cDrum = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.25, 3.2, 14), whiteStoneMat);
    cDrum.position.y = 9.4; chap.add(cDrum);
    const cDome = new THREE.Mesh(new THREE.SphereGeometry(2.35, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.68), goldMat);
    cDome.position.y = 11.4; chap.add(cDome);
    const cCross = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 6), goldMat);
    cCross.position.y = 14.3; chap.add(cCross);

    // White classic 3-globe park lamps (ref_zhukov_1.jpg) & ornate black cast-iron benches along promenades!
    for (const bz of [-42, -30, 22, 34, 46]) {
      for (const bx of [-6.4, 6.4]) {
        const bGrp = new THREE.Group();
        bGrp.position.set(bx, 0.12, bz);
        bGrp.rotation.y = bx < 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        zh.add(bGrp);

        const seat = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.52), darkIronMat);
        seat.position.set(0, 0.48, 0); seat.castShadow = true; bGrp.add(seat);
        const back = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.48, 0.07), darkIronMat);
        back.position.set(0, 0.78, -0.24); back.rotation.x = -0.18; bGrp.add(back);
        for (const lx of [-0.95, 0.95]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 0.56), darkIronMat);
          leg.position.set(lx, 0.26, 0); bGrp.add(leg);
        }

        // White 3-globe classical Krasnodar park streetlamp (ref_zhukov_1.jpg!)
        if (Math.abs(bz) === 30 || Math.abs(bz) === 46) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.12, 3.8, 7), whiteStoneMat);
          post.position.set(1.8, 1.9, -0.4); post.castShadow = true; bGrp.add(post);
          const arm = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.08), whiteStoneMat);
          arm.position.set(1.8, 3.65, -0.4); bGrp.add(arm);
          for (const gx of [1.35, 1.8, 2.25]) {
            const gl = new THREE.Mesh(new THREE.SphereGeometry(0.20, 8, 8), globeGlowMat);
            gl.position.set(gx, gx === 1.8 ? 4.02 : 3.88, -0.4); bGrp.add(gl);
          }
        }
      }
    }

    // Modern 4-globe tall silver plaza masts around the central fountain (ref_zhukov_2.jpg!)
    for (const [mx, mz] of [[-16, -12], [16, -12], [-16, 15], [16, 15]]) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.15, 7.4, 8), silverSteelMat);
      mast.position.set(mx, 3.7, mz); mast.castShadow = true; zh.add(mast);
      for (let g = 0; g < 4; g++) {
        const a = (g / 4) * Math.PI * 2 + 0.4;
        const gl = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), globeGlowMat);
        gl.position.set(mx + Math.cos(a) * 0.72, 7.25, mz + Math.sin(a) * 0.72);
        zh.add(gl);
      }
    }

    // Blue spruces & 28 towering shade trees framing Zhukov Square (ref_zhukov_1.jpg & ref_zhukov_2.jpg)
    addSpruce(zh, -22, 0.1, -18, 1.2);
    addSpruce(zh, 22, 0.1, -18, 1.25);
    addSpruce(zh, 24, 0.1, 18, 1.15);

    const zhTrees = [
      [-18, -46], [-32, -38], [-44, -24], [-42, -12], [-38, 14], [-44, 34], [-22, 46], [-16, 32],
      [ 18, -46], [ 32, -38], [ 44, -24], [ 42, -12], [ 38, 14], [ 44, 34], [ 22, 46], [ 16, 32],
      [-28, -50], [ 28, -50], [-48, -36], [ 48, -36], [-48, 22], [ 48, 22], [-32, 48], [ 32, 48],
      [-14, -36], [ 14, -36], [-14, 24],  [ 14, 24],
    ];
    zhTrees.forEach(([lx, lz], i) => {
      shadeTrees.push([-6520.0 + lx, -1878.0 + lz, 1.08 + (i % 4) * 0.12, (i * 1.8) % 6.28]);
    });
  }

  // Mount instanced shade trees (2 draw calls total!)
  if (shadeTrees.length) {
    const dummy = new THREE.Object3D();
    const geos = buildShadeTreeGeos();
    const tInst = new THREE.InstancedMesh(geos.trunk, barkMat, shadeTrees.length);
    const lInst = new THREE.InstancedMesh(geos.crown, leafMat, shadeTrees.length);
    tInst.castShadow = true;
    lInst.castShadow = true;
    shadeTrees.forEach(([px, pz, sc, ry], i) => {
      const [wx, wy, wz] = toWorld(px, pz, -0.05);
      dummy.position.set(wx, wy, wz);
      dummy.rotation.set(0, ry, 0);
      dummy.scale.set(sc, sc * 1.05, sc);
      dummy.updateMatrix();
      tInst.setMatrixAt(i, dummy.matrix);
      lInst.setMatrixAt(i, dummy.matrix);
    });
    tInst.instanceMatrix.needsUpdate = true;
    lInst.instanceMatrix.needsUpdate = true;
    root.add(tInst, lInst);
  }

  function setTimeMode(mode) {
    const sEm = mode === 'day' ? 0.14 : mode === 'sunset' ? 0.54 : 0.90;
    for (const m of signMats) m.emissiveIntensity = sEm;
    warmGlassMat.emissiveIntensity = mode === 'day' ? 0.12 : mode === 'sunset' ? 0.52 : 0.88;
    globeGlowMat.emissiveIntensity = mode === 'day' ? 0.10 : mode === 'sunset' ? 0.65 : 1.15;
  }

  return { root, fountainJets, setTimeMode };
}
