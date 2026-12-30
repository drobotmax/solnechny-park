import * as THREE from '../vendor/three-bundle.js';
import { mergeGeometries } from '../vendor/three-bundle.js';
import { PARK_TO_WORLD_Z } from '../elevation.js?v=76';
import { createRealisticBlueSpruce } from '../foliage-assets.js?v=76';
import { createShimmerWaterMaterial, registerWavingFlag } from '../living-fx.js?v=76';

/**
 * Handcrafted Photo-Referenced District #4:
 * Центр ул. Красной: Театральная площадь (Драмтеатр, сухой фонтан и 42м флагшток) ->
 * Сквер Шуховской башни и ТРК «Галерея» -> Краснодарский цирк (лестница, флагштоки и сквер) ->
 * Александровский бульвар и каскадный поющий фонтан к/т «Аврора»
 * Built strictly from real Wikimedia Krasnodar photos (ref_teatr.jpg, ref_circus.jpg, ref_avrora_2.jpg)
 * and road-clearance-audited OSM coordinates (+2.9m..+33.7m off car roads!).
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

/** Iconic Teatralnaya Square geometric granite dry-fountain pavement (ref_teatr.jpg!) */
function makeTeatralnayaPlazaTex() {
  return makeCanvasTex(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#c8c4bc';
    ctx.fillRect(0, 0, w, h);
    // Subtle granite tile grid
    ctx.strokeStyle = 'rgba(70,74,80,0.16)';
    ctx.lineWidth = 2;
    for (let p = 0; p < w; p += 32) {
      ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(w, p); ctx.stroke();
    }
    // Outer dark granite frame border
    ctx.strokeStyle = '#6c7078';
    ctx.lineWidth = 26;
    ctx.strokeRect(96, 96, w - 192, h - 192);

    // Signature concentric rings + radial spokes + 4 corner medallions of Teatralnaya Square dry fountain (ref_teatr.jpg!)
    const cx = w * 0.5, cy = h * 0.5;
    ctx.strokeStyle = '#5c6068';
    ctx.lineWidth = 18;
    for (const r of [110, 210, 310]) {
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.lineWidth = 14;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 110, cy + Math.sin(a) * 110);
      ctx.lineTo(cx + Math.cos(a) * 340, cy + Math.sin(a) * 340);
      ctx.stroke();
    }
    // 4 corner circular medallions
    for (const [mx, my] of [[240, 240], [784, 240], [240, 784], [784, 784]]) {
      ctx.fillStyle = '#d4d0c8';
      ctx.beginPath(); ctx.arc(mx, my, 62, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#5c6068';
      ctx.lineWidth = 14;
      ctx.stroke();
    }
    // Central dark wet nozzle basin ring
    ctx.fillStyle = '#4c5e6c';
    ctx.beginPath(); ctx.arc(cx, cy, 88, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8fa4b4';
    ctx.lineWidth = 8;
    ctx.stroke();
  });
}

/** Checkered wet granite dry-fountain deck matching Avrora Cinema photo (ref_avrora_2.jpg!) */
function makeAvroraDeckTex() {
  const t = makeCanvasTex(256, 256, (ctx, w, h) => {
    for (let y = 0; y < h; y += 32) {
      for (let x = 0; x < w; x += 32) {
        const alt = ((x / 32 + y / 32) % 2) === 0;
        ctx.fillStyle = alt ? '#4a4e54' : '#7a7874';
        ctx.fillRect(x + 1, y + 1, 30, 30);
      }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(14, 10);
  return t;
}

function makeFlagTex(kind) {
  return makeCanvasTex(256, 160, (ctx, w, h) => {
    if (kind === 'kuban') {
      // Krasnodar Krai flag: blue / crimson-raspberry / green + golden coat of arms (ref_teatr.jpg & ref_circus.jpg!)
      ctx.fillStyle = '#1b5fa8'; ctx.fillRect(0, 0, w, h * 0.28);
      ctx.fillStyle = '#9c2356'; ctx.fillRect(0, h * 0.28, w, h * 0.44);
      ctx.fillStyle = '#247a3c'; ctx.fillRect(0, h * 0.72, w, h * 0.28);
      ctx.fillStyle = '#ecc244';
      ctx.beginPath(); ctx.arc(w * 0.5, h * 0.5, 28, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#6c4c12'; ctx.lineWidth = 3; ctx.stroke();
    } else {
      // Russian tricolor
      ctx.fillStyle = '#f4f6f8'; ctx.fillRect(0, 0, w, h / 3);
      ctx.fillStyle = '#1a4ca8'; ctx.fillRect(0, h / 3, w, h / 3);
      ctx.fillStyle = '#cc2824'; ctx.fillRect(0, (h * 2) / 3, w, h / 3);
    }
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
    const sz = title.length > 20 ? 30 : 40;
    ctx.font = `900 ${sz}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    ctx.fillText(title, w * 0.5, sub ? 50 : 66, w - 34);
    if (sub) {
      ctx.fillStyle = accentHex;
      ctx.font = '700 19px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(sub, w * 0.5, 96, w - 38);
    }
  });
}

function makeLeafTex() {
  const s = 256;
  const c = document.createElement('canvas'); c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, s, s);
  let seed = 59123;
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

export function buildKrasnayaCenterDistrict(parent, elevation) {
  const root = new THREE.Group();
  parent.add(root);

  const yAt = (px, pz) => (elevation ? elevation.heightPark(px, pz) : 0);
  const toWorld = (px, pz, dy = 0) => [px, yAt(px, pz) + dy, pz + PARK_TO_WORLD_Z];

  const signMats = [];
  const glowMats = [];
  const fountainJets = [];

  const graniteMat = new THREE.MeshStandardMaterial({ color: 0x76787e, roughness: 0.66, metalness: 0.08 });
  const lightGraniteMat = new THREE.MeshStandardMaterial({ color: 0xbcb8b0, roughness: 0.72, metalness: 0.05 });
  const whiteStoneMat = new THREE.MeshStandardMaterial({ color: 0xeae5da, roughness: 0.68, metalness: 0.04 });
  const darkIronMat = new THREE.MeshStandardMaterial({ color: 0x20252c, roughness: 0.42, metalness: 0.72 });
  const silverSteelMat = new THREE.MeshStandardMaterial({ color: 0xc2cad2, roughness: 0.30, metalness: 0.82 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7d5130, roughness: 0.76 });
  const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x2c5c26, roughness: 0.88 });
  const warmGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfff0c8, emissive: new THREE.Color(0xffcd70), emissiveIntensity: 0.72, roughness: 0.22,
  });
  const archGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffeec2, emissive: new THREE.Color(0xffc864), emissiveIntensity: 0.68, roughness: 0.26,
  });
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x3c2c20, roughness: 0.94 });
  const leafMat = new THREE.MeshStandardMaterial({
    map: makeLeafTex(), alphaTest: 0.32, side: THREE.DoubleSide, roughness: 0.82,
  });
  const kubanFlagMat = new THREE.MeshStandardMaterial({ map: makeFlagTex('kuban'), side: THREE.DoubleSide, roughness: 0.58 });
  const ruFlagMat = new THREE.MeshStandardMaterial({ map: makeFlagTex('ru'), side: THREE.DoubleSide, roughness: 0.58 });
  glowMats.push(warmGlowMat, archGlowMat);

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

  const addJets = (parentGrp, x, y, z, count, spread) => {
    const jGeo = new THREE.BufferGeometry();
    jGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    const pts = new THREE.Points(jGeo, new THREE.PointsMaterial({
      color: 0xdcf4ff, size: 0.30, transparent: true, opacity: 0.84,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    pts.position.set(x, y, z);
    parentGrp.add(pts);
    fountainJets.push({ geo: jGeo, n: count, spread });
  };

  const shadeTrees = [];

  // =========================================================================
  // 1. TEATRALNAYA SQUARE (ref_teatr.jpg)
  //    Exact verified open plaza center (-6190, -3102), +31.4m car-road clearance!
  //    Iconic geometric dry-fountain granite deck, perimeter benches/planters & 42m Kuban Flagpole!
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-6190.0, -3102.0, 0.72);
    const sq = new THREE.Group();
    sq.position.set(wx, wy, wz);
    sq.rotation.y = -0.24;
    root.add(sq);

    // 58m x 58m signature concentric-circle granite plaza (deep 1.8m slab so sloped terrain never pokes through!)
    const plazaMat = new THREE.MeshStandardMaterial({ map: makeTeatralnayaPlazaTex(), roughness: 0.70, metalness: 0.08 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(58.0, 1.8, 58.0), plazaMat);
    deck.position.y = -0.80; deck.receiveShadow = true; sq.add(deck);

    // Multi-ring animated dry musical fountain jets right from the granite deck!
    addJets(sq, 0, 0.20, 0, 84, 11.5);

    // Perimeter granite flower planters & wooden slatted benches framing the fountain square (ref_teatr.jpg!)
    for (const side of [-1, 1]) {
      for (let i = -2; i <= 2; i++) {
        const pos = i * 9.5;
        // North & South rows
        const pNS = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.65, 1.45), graniteMat);
        pNS.position.set(pos, 0.38, side * 24.5); pNS.castShadow = true; sq.add(pNS);
        const sNS = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.38, 1.05), hedgeMat);
        sNS.position.set(pos, 0.80, side * 24.5); sq.add(sNS);
        const bNS = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.12, 0.58), woodMat);
        bNS.position.set(pos, 0.54, side * 22.8); sq.add(bNS);

        // East & West rows
        if (Math.abs(i) <= 1) {
          const pEW = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.65, 4.6), graniteMat);
          pEW.position.set(side * 24.5, 0.38, pos); pEW.castShadow = true; sq.add(pEW);
          const sEW = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.38, 4.1), hedgeMat);
          sEW.position.set(side * 24.5, 0.80, pos); sq.add(sEW);
        }
      }
    }

    // Tall 42m Kuban / Krasnodar Krai Flagpole on the North-West corner of Teatralnaya Square (ref_teatr.jpg!)
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.42, 42.0, 12), silverSteelMat);
    pole.position.set(-22.0, 21.0, -22.0); pole.castShadow = true; sq.add(pole);
    const poleBase = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.8, 1.2, 12), graniteMat);
    poleBase.position.set(-22.0, 0.6, -22.0); sq.add(poleBase);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 6.4, 12, 2), kubanFlagMat);
    flag.position.set(-16.6, 38.4, -22.0); sq.add(flag);
    registerWavingFlag(flag, 10.5);

    // Glistening wet-mirror shimmer disc over the Teatralnaya Square dry-fountain central nozzle basin!
    const wetSheen = new THREE.Mesh(new THREE.CylinderGeometry(10.8, 10.8, 0.04, 32), createShimmerWaterMaterial(0x7ac6df, 4, 0.42));
    wetSheen.position.set(0, 0.19, 0); sq.add(wetSheen);

    // Feathery Blue Spruces framing Teatralnaya Square corners
    for (const [sx, sz] of [[-28.5, -28.5], [28.5, -28.5], [-28.5, 28.5], [28.5, 28.5]]) {
      const sp = createRealisticBlueSpruce(1.12, sx + sz);
      sp.position.set(sx, 0.05, sz); sq.add(sp);
    }

    // 4 tall multi-globe architectural square floodlight masts at corners
    for (const [lx, lz] of [[-26, -26], [26, -26], [-26, 26], [26, 26]]) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.16, 8.8, 8), silverSteelMat);
      m.position.set(lx, 4.4, lz); m.castShadow = true; sq.add(m);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 8, 8), warmGlowMat);
      head.position.set(lx, 8.9, lz); sq.add(head);
    }
  }

  // =========================================================================
  // 2. SHUKHOV TOWER PAVED GARDEN (at -6504, -3656, +12.2m clearance!)
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-6504.0, -3656.0, 0.05);
    const sg = new THREE.Group();
    sg.position.set(wx, wy, wz);
    root.add(sg);

    const disc = new THREE.Mesh(new THREE.CylinderGeometry(12.2, 12.6, 0.24, 28), lightGraniteMat);
    disc.receiveShadow = true; sg.add(disc);
    const ringBorder = new THREE.Mesh(new THREE.TorusGeometry(12.0, 0.22, 6, 32), graniteMat);
    ringBorder.rotation.x = Math.PI * 0.5; ringBorder.position.y = 0.22; sg.add(ringBorder);

    // 6 curved park benches & warm uplight bollards circling Shukhov Tower
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const bx = Math.cos(a) * 9.8, bz = Math.sin(a) * 9.8;
      const b = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.46, 0.58), woodMat);
      b.position.set(bx, 0.35, bz);
      b.rotation.y = -a + Math.PI * 0.5;
      b.castShadow = true; sg.add(b);

      const bol = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.95, 7), darkIronMat);
      bol.position.set(Math.cos(a + 0.28) * 7.6, 0.52, Math.sin(a + 0.28) * 7.6); sg.add(bol);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.22, 7), warmGlowMat);
      cap.position.set(Math.cos(a + 0.28) * 7.6, 1.05, Math.sin(a + 0.28) * 7.6); sg.add(cap);
    }
  }

  // =========================================================================
  // 3. KRASNODAR STATE CIRCUS STEPPED FORECOURT, FLAGPOLES & PARK (ref_circus.jpg)
  //    Verified road clearances: forecourt +2.1m, Circus Park (-6278, -3650) +2.9m!
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-6228.4, -3706.4, 0.04);
    const cf = new THREE.Group();
    cf.position.set(wx, wy, wz);
    cf.rotation.y = 0.22;
    root.add(cf);

    // Wide stepped granite ceremonial staircase leading up to the Circus plaza (ref_circus.jpg foreground!)
    for (let s = 0; s < 5; s++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(36.0 + s * 1.4, 0.28, 3.2 + s * 0.7), graniteMat);
      step.position.set(0, 0.14 + (4 - s) * 0.24, 34.5 + s * 0.85);
      step.receiveShadow = true; cf.add(step);
    }

    // 4 tall silver flagpoles on the right of Circus entrance flying Russian & Kuban flags (ref_circus.jpg!)
    const poleSpecs = [
      { x: 16.5, z: 33.0, h: 11.5, mat: null },
      { x: 19.5, z: 33.8, h: 13.5, mat: ruFlagMat },
      { x: 22.5, z: 34.6, h: 15.0, mat: kubanFlagMat },
      { x: 25.5, z: 35.4, h: 13.0, mat: null },
    ];
    for (const ps of poleSpecs) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.12, ps.h, 8), silverSteelMat);
      p.position.set(ps.x, ps.h * 0.5, ps.z); p.castShadow = true; cf.add(p);
      if (ps.mat) {
        const fl = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.95, 10, 2), ps.mat);
        fl.position.set(ps.x + 1.65, ps.h - 1.15, ps.z); cf.add(fl);
        registerWavingFlag(fl, 3.2);
      }
    }

    // Illuminated Circus Show Poster Billboards flanking the glazed lobby (ref_circus.jpg!)
    const showTex1 = makeBannerTex('КРАСНОДАРСКИЙ ЦИРК', 'НОВАЯ ПРОГРАММА · БИЛЕТЫ В КАССЕ', '#8c1d2c', '#fff6dc', '#f5c244');
    const showTex2 = makeBannerTex('ЦИРКОВОЕ ШОУ', 'АКРОБАТЫ · ЖОНГЛЁРЫ · КАЖДЫЕ ВЫХОДНЫЕ', '#184478', '#fff6dc', '#f5c244');
    addSignPlane(cf, showTex1, 7.6, 2.5, -14.5, 4.4, 28.8, -0.35);
    addSignPlane(cf, showTex2, 7.6, 2.5,  14.5, 4.4, 28.8,  0.35);
  }

  // Lush Circus Park Strip at (-6278, -3650) with shade trees & benches
  for (let i = -3; i <= 3; i++) {
    shadeTrees.push([-6278.0 + i * 16.0, -3650.0 + (i % 2) * 4.5, 0.96 + (Math.abs(i) % 3) * 0.10, i * 1.4]);
  }

  // =========================================================================
  // 4. ALEXANDROVSKY BOULEVARD & AVRORA CINEMA SINGING FOUNTAIN (ref_avrora_2.jpg)
  //    Aligned 1:1 with Hero boulevard centerline (-6002,-4286, axAngle=-0.23, 28m pedestrian median) -> ZERO road overlap!
  // =========================================================================
  {
    const axAngle = -0.23;
    const fxAxis = -Math.sin(axAngle); // +0.22798 (East-North along Krasnaya!)
    const fzAxis = -Math.cos(axAngle); // -0.97367
    const blvdPt = s => [-6002.0 + fxAxis * s, -4286.0 + fzAxis * s];

    // 9 illuminated Krasnodar Alexandrovsky Boulevard light-arch pergolas along the 28m pedestrian median (s = 50..250m)
    for (let i = 0; i < 9; i++) {
      const s = 50.0 + i * 24.5;
      const [px, pz] = blvdPt(s);
      const [wx, wy, wz] = toWorld(px, pz, 0.06);

      const ag = new THREE.Group();
      ag.position.set(wx, wy, wz);
      ag.rotation.y = axAngle;
      root.add(ag);

      for (const side of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 4.4, 7), darkIronMat);
        leg.position.set(side * 4.2, 2.2, 0); leg.castShadow = true; ag.add(leg);
        if (i % 2 === 0) {
          const bench = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 2.2), woodMat);
          bench.position.set(side * 5.4, 0.35, 0); ag.add(bench);
        }
      }
      const archRing = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.16, 8, 24, Math.PI), archGlowMat);
      archRing.position.set(0, 4.4, 0); ag.add(archRing);
    }

    // AVRORA CINEMA CHECKERBOARD SINGING FOUNTAIN DECK (ref_avrora_2.jpg foreground!)
    // Centered cleanly inside the 28m Alexandrovsky Boulevard median at s = 290m (-5935.9, -4568.5)
    const [apx, apz] = blvdPt(290.0);
    const [fx, fy, fz] = toWorld(apx, apz, 0.12);
    const avF = new THREE.Group();
    avF.position.set(fx, fy, fz);
    avF.rotation.y = axAngle;
    root.add(avF);

    const avDeckMat = new THREE.MeshStandardMaterial({ map: makeAvroraDeckTex(), roughness: 0.24, metalness: 0.22 });
    const avDeck = new THREE.Mesh(new THREE.BoxGeometry(16.0, 0.36, 32.0), avDeckMat);
    avDeck.receiveShadow = true; avF.add(avDeck);
    const avRim = new THREE.Mesh(new THREE.BoxGeometry(17.6, 0.24, 33.6), lightGraniteMat);
    avRim.position.y = -0.08; avRim.receiveShadow = true; avF.add(avRim);

    // 3 cascading rows of vertical white singing water jets + wet glistening mirror film across Avrora deck!
    const avWet = new THREE.Mesh(new THREE.PlaneGeometry(15.2, 31.2), createShimmerWaterMaterial(0x7ac6df, 6, 0.36));
    avWet.rotation.x = -Math.PI * 0.5; avWet.position.y = 0.21; avF.add(avWet);
    addJets(avF, 0, 0.26, -9.5, 42, 5.8);
    addJets(avF, 0, 0.26,  0.0, 48, 5.8);
    addJets(avF, 0, 0.26,  9.5, 42, 5.8);

    // Festive Krasnodar greeting banner at the south entry of Avrora fountain deck
    const avTex = makeBannerTex('КРАСНОДАР - ЛЮБИМЫЙ ГОРОД', 'АЛЕКСАНДРОВСКИЙ БУЛЬВАР · К/Т «АВРОРА»', '#fff6e8', '#8a1e38', '#e6a834');
    addSignPlane(avF, avTex, 9.6, 1.35, 0, 2.2, 17.6, 0);
    for (const px2 of [-4.4, 4.4]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.9, 6), silverSteelMat);
      p.position.set(px2, 1.45, 17.6); avF.add(p);
    }

    // Lush park trees framing Avrora Park Plaza (-5905, -4625, +11.5m clearance)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      shadeTrees.push([-5905.0 + Math.cos(a) * 18.0, -4625.0 + Math.sin(a) * 18.0, 1.05 + (i % 3) * 0.1, i * 1.3]);
    }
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
    const sEm = mode === 'day' ? 0.14 : mode === 'sunset' ? 0.54 : 0.92;
    for (const m of signMats) m.emissiveIntensity = sEm;
    warmGlowMat.emissiveIntensity = mode === 'day' ? 0.12 : mode === 'sunset' ? 0.65 : 1.15;
    archGlowMat.emissiveIntensity = mode === 'day' ? 0.14 : mode === 'sunset' ? 0.68 : 1.25;
  }

  return { root, fountainJets, setTimeMode };
}
