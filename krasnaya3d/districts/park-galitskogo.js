import * as THREE from '../vendor/three-bundle.js';
import { mergeGeometries } from '../vendor/three-bundle.js';
import { PARK_TO_WORLD_Z } from '../elevation.js?v=48';
import { createRealisticBlueSpruce } from '../foliage-assets.js?v=48';
import { createShimmerWaterMaterial, registerSwimmingKoi, createSakuraPetalSystem } from '../living-fx.js?v=48';

/**
 * Handcrafted Photo-Referenced District #5:
 * Парк Галицкого (Парк «Краснодар»): Променад у стадиона, Зеркальные клумбы,
 * арт-объекты («Геолокация / Капля», «Внутренний ребёнок»), «Кратер Бесконечность»,
 * «Зеркальный лабиринт» с делониксом, «Спиральный холм»,
 * Японский сад (ворота Карамон, стена с черепицей, сухой сад Карэсансуй, ниваки-сосны,
 * пруд с камнями, сакурой, карпами кои, фонарями торо и бамбуковой рощей)
 * и «Парк облаков» (террасированный холм, облачные павильоны, фонтан и световые камыши).
 *
 * Built strictly from real Wikimedia Krasnodar photos:
 *   ref_galitsky_1.jpg, ref_galitsky_2.jpg, ref_jgarden_1.jpg, ref_pond_1.jpg, ref_karesansui_1.jpg
 * and road-clearance-audited OSM coordinates (+3.0m..+289.9m off car roads, zero overlap with landmarks.js!).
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

/** Iconic large-format light-cream travertine tiles of Park Galitskogo plazas (ref_galitsky_1.jpg) */
function makeTravertinePlazaTex(rx = 8, ry = 8) {
  return makeCanvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#d6d1c6';
    ctx.fillRect(0, 0, w, h);
    let seed = 91823;
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const cols = 4, rows = 8;
    const tw = w / cols, th = h / rows;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (tw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const shade = Math.round(206 + (rand() - 0.5) * 16);
        ctx.fillStyle = `rgb(${shade + 5},${shade + 1},${shade - 8})`;
        ctx.fillRect(c * tw + off + 2, r * th + 2, tw - 3, th - 3);
      }
    }
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(130,122,110,0.09)' : 'rgba(250,246,238,0.08)';
      ctx.fillRect(rand() * w, rand() * h, 2 + rand() * 8, 1 + rand() * 2);
    }
  }, rx, ry);
}

/** Japanese Karesansui raked white pearl-gravel with concentric zen wave grooves (ref_karesansui_1.jpg) */
function makeRakedGravelTex() {
  return makeCanvasTex(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#e6e4de';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 10) {
      ctx.fillStyle = 'rgba(155,152,144,0.36)';
      ctx.fillRect(0, y, w, 4);
      ctx.fillStyle = 'rgba(254,252,248,0.52)';
      ctx.fillRect(0, y + 4, w, 3);
    }
    for (const [cx, cy, maxR] of [[310, 440, 210], [720, 560, 240]]) {
      for (let r = 36; r < maxR; r += 11) {
        ctx.strokeStyle = 'rgba(145,142,134,0.44)';
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,254,250,0.55)';
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(cx, cy, r + 4, 0, Math.PI * 2); ctx.stroke();
      }
    }
    let seed = 31337;
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < 4500; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(115,112,106,0.15)' : 'rgba(255,255,252,0.20)';
      ctx.fillRect(rand() * w, rand() * h, 2, 2);
    }
  });
}

/** Crazy-paved grey natural Japanese flagstone ground (ref_jgarden_1.jpg & ref_pond_1.jpg) */
function makeFlagstoneTex(rx = 6, ry = 6) {
  return makeCanvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#6f7270';
    ctx.fillRect(0, 0, w, h);
    let seed = 55123;
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const pts = [];
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        pts.push([(x + 0.18 + rand() * 0.64) * 64, (y + 0.18 + rand() * 0.64) * 64]);
      }
    }
    for (const [cx, cy] of pts) {
      const shade = Math.round(138 + (rand() - 0.5) * 34);
      ctx.fillStyle = `rgb(${shade},${shade + 2},${shade - 2})`;
      ctx.beginPath();
      const sides = 5 + Math.floor(rand() * 3);
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2 + rand() * 0.25;
        const r = 24 + rand() * 14;
        const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#525654';
      ctx.lineWidth = 3.5;
      ctx.stroke();
    }
  }, rx, ry);
}

/**
 * Photorealistic alpha-painted botanical leaf/blossom spray texture (eliminates low-poly toy balls!)
 * Matches crispness of CTY3 city foliage & Blue Spruces with rich multi-tone leaf clusters.
 */
function makeBotanicalLeafTex(palette, seedInit = 1337, isBlossom = false) {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, s, s);

  let seed = seedInit;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

  // Subtle dark woody inner twigs
  ctx.strokeStyle = 'rgba(46,32,22,0.55)';
  ctx.lineWidth = 3;
  for (let b = 0; b < 5; b++) {
    const ang = (b / 5) * Math.PI * 2 + rand() * 0.4;
    ctx.beginPath();
    ctx.moveTo(s * 0.5, s * 0.55);
    ctx.lineTo(s * 0.5 + Math.cos(ang) * s * 0.34, s * 0.5 + Math.sin(ang) * s * 0.34);
    ctx.stroke();
  }

  // Dense layered individual leaves/petals clustered organically inside circular spray
  const count = isBlossom ? 260 : 230;
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2;
    const rad = Math.pow(rand(), 0.62) * s * 0.43;
    const lx = s * 0.5 + Math.cos(a) * rad;
    const ly = s * 0.5 + Math.sin(a) * rad;
    const rot = rand() * Math.PI * 2;
    const rx = isBlossom ? (5.5 + rand() * 5.5) : (6.5 + rand() * 6.5);
    const ry = isBlossom ? (4.8 + rand() * 4.5) : (3.8 + rand() * 3.8);
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rot);
    ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/**
 * Multi-card feathery volumetric botanical crown (24 intersecting tilted leaf sprays with outward
 * spherical normals!) -> looks lush, sunlit, natural & crisp from every camera angle!
 */
function makeFeatheryCrownGeo(radiusX, radiusY, cardCount = 22, seedInit = 42) {
  let seed = seedInit;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

  const pos = [], norm = [], uv = [];
  const half = Math.max(radiusX, radiusY) * 0.58;

  for (let i = 0; i < cardCount; i++) {
    // Fibonacci sphere distribution for balanced full crown with zero hollow gaps
    const phi = Math.acos(1 - 2 * (i + 0.5) / cardCount);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i + rand() * 0.35;
    const rFactor = 0.28 + 0.56 * Math.pow(rand(), 0.45);
    const cx = Math.sin(phi) * Math.cos(theta) * radiusX * rFactor;
    const cy = Math.cos(phi) * radiusY * rFactor;
    const cz = Math.sin(phi) * Math.sin(theta) * radiusX * rFactor;

    const e = new THREE.Euler(
      (rand() - 0.5) * 1.15,
      theta + (rand() - 0.5) * 0.8,
      (rand() - 0.5) * 0.85
    );
    const q = new THREE.Quaternion().setFromEuler(e);
    const sc = 0.72 + rand() * 0.46;
    const hw = half * sc;
    const hh = half * sc * (radiusY / Math.max(0.4, radiusX) * 0.45 + 0.55);

    const corners = [
      new THREE.Vector3(-hw, -hh, 0),
      new THREE.Vector3( hw, -hh, 0),
      new THREE.Vector3( hw,  hh, 0),
      new THREE.Vector3(-hw,  hh, 0),
    ].map(v => v.applyQuaternion(q).add(new THREE.Vector3(cx, cy, cz)));

    const pushV = v => {
      pos.push(v.x, v.y, v.z);
      // Outward spherical normal biased slightly upward so crown tops catch golden sunlight!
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

/** Helper to stamp a geometry into a batch array with world transform */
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

/** Symmetric 4-sloped Japanese hipped roof geometry (zero skew!) */
function makeHipRoofGeo(bottomW, bottomD, topW, topD, height) {
  const hw = bottomW * 0.5, hd = bottomD * 0.5;
  const tw = topW * 0.5, td = topD * 0.5;
  const b0 = [-hw, 0, -hd], b1 = [hw, 0, -hd], b2 = [hw, 0, hd], b3 = [-hw, 0, hd];
  const t0 = [-tw, height, -td], t1 = [tw, height, -td], t2 = [tw, height, td], t3 = [-tw, height, td];
  const pos = [];
  const quad = (a, b, c, d) => {
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  };
  quad(b0, b1, t1, t0); // North slope
  quad(b1, b2, t2, t1); // East slope
  quad(b2, b3, t3, t2); // South slope
  quad(b3, b0, t0, t3); // West slope
  quad(t0, t1, t2, t3); // Top ridge flat
  quad(b3, b2, b1, b0); // Underside soffit
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Clean modern architectural park sign plaque with auto-fitted text (never clips!) + dark posts */
function makeParkSignGroup(title, subtitle, w, h, bg = '#22262c', fg = '#f2ede2', accent = '#d8b66c', matsArr, postMat) {
  const tex = makeCanvasTex(640, 200, (ctx, cw, ch) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cw, ch);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, cw - 20, ch - 20);
    ctx.fillStyle = fg;
    ctx.font = '700 38px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, cw * 0.5, subtitle ? ch * 0.40 : ch * 0.50, cw - 56);
    if (subtitle) {
      ctx.fillStyle = accent;
      ctx.font = '600 22px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(subtitle, cw * 0.5, ch * 0.72, cw - 56);
    }
  });
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    emissive: new THREE.Color(0xfff2dc),
    emissiveMap: tex,
    emissiveIntensity: 0.25,
    roughness: 0.42,
    metalness: 0.08,
  });
  matsArr.push(mat);

  const sg = new THREE.Group();
  const board = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.12), postMat);
  board.position.y = h * 0.5 + 0.68;
  board.castShadow = true;
  sg.add(board);

  const front = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.08, h - 0.08), mat);
  front.position.set(0, h * 0.5 + 0.68, 0.07);
  sg.add(front);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.08, h - 0.08), mat);
  back.position.set(0, h * 0.5 + 0.68, -0.07);
  back.rotation.y = Math.PI;
  sg.add(back);

  for (const sx of [-w * 0.36, w * 0.36]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.3, 0.11), postMat);
    leg.position.set(sx, 0.55, 0);
    leg.castShadow = true;
    sg.add(leg);
  }
  return sg;
}

export function buildParkGalitskogoDistrict(worldRoot, elevation) {
  const root = new THREE.Group();
  root.name = 'district_park_galitskogo';
  worldRoot.add(root);

  const hAt = (px, pz) => (elevation ? elevation.heightPark(px, pz) : 0);
  const toWorld = (px, pz) => [px, hAt(px, pz), pz + PARK_TO_WORLD_Z];

  const fountainJets = [];
  const warmLedMats = [];
  const coolLedMats = [];
  const signMats = [];

  // Shared PBR Materials matched to real Wikimedia reference photos
  const travertinePlazaTex = makeTravertinePlazaTex(10, 10);
  const travertinePlazaMat = new THREE.MeshStandardMaterial({
    map: travertinePlazaTex, roughness: 0.78, metalness: 0.03,
  });
  const travertineMat = new THREE.MeshStandardMaterial({
    color: 0xdad4c8, roughness: 0.74, metalness: 0.04,
  });
  const travertineWarmMat = new THREE.MeshStandardMaterial({
    color: 0xcfc7b8, roughness: 0.80, metalness: 0.03,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: 0x4d3a2c, roughness: 0.84, metalness: 0.04,
  });
  const cedarMat = new THREE.MeshStandardMaterial({
    color: 0x6b472b, roughness: 0.82, metalness: 0.04,
  });
  const ochreWallMat = new THREE.MeshStandardMaterial({
    color: 0xd5c489, roughness: 0.88, metalness: 0.02,
  });
  const kawaraRoofMat = new THREE.MeshStandardMaterial({
    color: 0x393c44, roughness: 0.68, metalness: 0.14,
  });
  const flagstoneMat = new THREE.MeshStandardMaterial({
    map: makeFlagstoneTex(6, 6), roughness: 0.86, metalness: 0.04,
  });
  const rakedGravelMat = new THREE.MeshStandardMaterial({
    map: makeRakedGravelTex(), roughness: 0.94, metalness: 0.0,
  });
  const chromeMirrorMat = new THREE.MeshStandardMaterial({
    color: 0xeaf0f6, roughness: 0.05, metalness: 0.98, envMapIntensity: 1.45,
  });
  const brushedSteelMat = new THREE.MeshStandardMaterial({
    color: 0xbac2ca, roughness: 0.28, metalness: 0.86,
  });
  const charcoalPoleMat = new THREE.MeshStandardMaterial({
    color: 0x20242a, roughness: 0.48, metalness: 0.62,
  });
  const graniteMat = new THREE.MeshStandardMaterial({
    color: 0x868a8e, roughness: 0.86, metalness: 0.05,
  });
  const darkBasaltMat = new THREE.MeshStandardMaterial({
    color: 0x484d52, roughness: 0.90, metalness: 0.06,
  });
  const lushTurfMat = new THREE.MeshStandardMaterial({
    color: 0x3e7432, roughness: 0.92, metalness: 0.0, envMapIntensity: 0.20,
  });
  const mossTurfMat = new THREE.MeshStandardMaterial({
    color: 0x4a7b34, roughness: 0.94, metalness: 0.0, envMapIntensity: 0.18,
  });
  const lavenderMat = new THREE.MeshStandardMaterial({
    color: 0x7a5ca8, roughness: 0.88, metalness: 0.0,
  });
  const waterTurquoiseMat = createShimmerWaterMaterial(0x90def2, 5, 0.90);
  const waterCurtainMat = new THREE.MeshStandardMaterial({
    color: 0xc2effa, emissive: 0x52b8d8, emissiveIntensity: 0.22,
    roughness: 0.14, metalness: 0.10, transparent: true, opacity: 0.56, side: THREE.DoubleSide,
  });
  const crimsonLacquerMat = new THREE.MeshStandardMaterial({
    color: 0xb62822, roughness: 0.36, metalness: 0.08,
  });
  const whiteCloudMat = new THREE.MeshStandardMaterial({
    color: 0xf4f6fa, emissive: 0xdce8f8, emissiveIntensity: 0.18,
    roughness: 0.42, metalness: 0.04, transparent: true, opacity: 0.92,
  });

  const warmLedMat = new THREE.MeshStandardMaterial({
    color: 0xfff0d0, emissive: 0xffc668, emissiveIntensity: 1.4, roughness: 0.25,
  });
  warmLedMats.push(warmLedMat);

  const craterLedMat = new THREE.MeshStandardMaterial({
    color: 0xc6ffda, emissive: 0x48e08e, emissiveIntensity: 1.15, roughness: 0.25,
  });
  coolLedMats.push(craterLedMat);

  const cloudReedMat = new THREE.MeshStandardMaterial({
    color: 0xfff6e0, emissive: 0xffe09a, emissiveIntensity: 1.55, roughness: 0.20,
  });
  warmLedMats.push(cloudReedMat);

  // Photorealistic alpha-painted feathery foliage materials!
  const makeFolMat = (pal, seed, isBlossom = false) => new THREE.MeshStandardMaterial({
    map: makeBotanicalLeafTex(pal, seed, isBlossom),
    alphaTest: 0.36,
    side: THREE.DoubleSide,
    roughness: 0.86,
    metalness: 0.0,
    envMapIntensity: 0.18,
  });

  const folGreenMat = makeFolMat(['#264f22', '#31622a', '#3d7432', '#4c883c', '#20421c'], 101);
  const folAmberMat = makeFolMat(['#8c3810', '#a94b16', '#c6621c', '#dc7d26', '#742c0c'], 202);
  const folCrimsonMat = makeFolMat(['#6e1818', '#8e2220', '#ab2d28', '#c63b30', '#581214'], 303);
  const folSakuraMat = makeFolMat(['#e68ca8', '#f2a9c0', '#f9c8d7', '#ffdde8', '#d67494'], 404, true);
  const folPineDarkMat = makeFolMat(['#193c22', '#224c2b', '#2b5d34', '#346c3c', '#14301b'], 505);
  const folFlameMat = makeFolMat(['#b62214', '#d43618', '#eb4e1e', '#f67028', '#8f1a10'], 606, true);
  const bambooMat = new THREE.MeshStandardMaterial({ color: 0x568c3e, roughness: 0.62, metalness: 0.04 });
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x4b382a, roughness: 0.94, metalness: 0.0 });
  const koiOrangeMat = new THREE.MeshStandardMaterial({ color: 0xf0641e, roughness: 0.32, metalness: 0.05 });

  // Helper: sparkling animated water jet + soft mist plume (matches app.js fountainJets contract!)
  const addFountainJet = (parent, lx, ly, lz, radius, height, colorHex = 0xd8f6ff) => {
    const jetMat = new THREE.MeshStandardMaterial({
      color: colorHex, emissive: colorHex, emissiveIntensity: 0.30,
      transparent: true, opacity: 0.34, roughness: 0.2, depthWrite: false,
    });
    const m = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.55, radius, height, 10, 1, true), jetMat);
    m.position.set(lx, ly + height * 0.5, lz);
    parent.add(m);

    const count = 26;
    const jGeo = new THREE.BufferGeometry();
    jGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    const pts = new THREE.Points(jGeo, new THREE.PointsMaterial({
      color: colorHex, size: 0.28, transparent: true, opacity: 0.85,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    pts.position.set(lx, ly, lz);
    parent.add(pts);
    fountainJets.push({ geo: jGeo, n: count, spread: Math.max(0.85, radius * 2.2) });
  };

  // Shared feathery crown geometries
  const fullTreeCrownGeo = makeFeatheryCrownGeo(2.45, 2.25, 24, 17);
  const niwakiPadGeo = makeFeatheryCrownGeo(1.45, 0.52, 12, 83);
  const pyramidLowGeo = makeFeatheryCrownGeo(1.25, 1.35, 14, 91);
  const pyramidTopGeo = makeFeatheryCrownGeo(0.82, 1.15, 10, 99);
  const bambooLeafGeo = makeFeatheryCrownGeo(1.15, 0.72, 8, 123);

  // Helper: photorealistic feathery volumetric broad-leaf tree (autumn oak, sakura, maple, flame delonix!)
  const addFeatheryTree = (parent, x, y, z, scale = 1.0, folMat = folGreenMat, trunkH = 3.1) => {
    const tg = new THREE.Group();
    tg.position.set(x, y, z);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.10 * scale, 0.19 * scale, trunkH * scale, 7), barkMat);
    trunk.position.y = trunkH * scale * 0.5;
    trunk.castShadow = true;
    tg.add(trunk);

    // 3 subtle upper woody branches for silhouette realism
    for (let b = 0; b < 3; b++) {
      const a = b * 2.094 + x * 0.25;
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.04 * scale, 0.08 * scale, 1.35 * scale, 5), barkMat);
      br.position.set(Math.cos(a) * 0.42 * scale, (trunkH + 0.35) * scale, Math.sin(a) * 0.42 * scale);
      br.rotation.z = -Math.cos(a) * 0.55;
      br.rotation.x = Math.sin(a) * 0.55;
      tg.add(br);
    }

    const crown = new THREE.Mesh(fullTreeCrownGeo, folMat);
    crown.position.y = (trunkH + 1.35) * scale;
    crown.rotation.y = (x * 0.7 + z * 0.3) % (Math.PI * 2);
    crown.scale.setScalar(scale);
    crown.castShadow = true;
    crown.receiveShadow = true;
    tg.add(crown);

    parent.add(tg);
    return tg;
  };

  // Helper: sculpted Japanese Niwaki cloud-pruned black pine with feathery needle pads (ref_karesansui_1.jpg!)
  const addNiwakiPine = (parent, x, y, z, scale = 1.0, yaw = 0) => {
    const pg = new THREE.Group();
    pg.position.set(x, y, z);
    pg.rotation.y = yaw;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.10 * scale, 0.19 * scale, 2.4 * scale, 7), barkMat);
    trunk.position.set(0, 1.15 * scale, 0);
    trunk.rotation.z = 0.14;
    pg.add(trunk);

    const pads = [
      [ 1.05, 1.55,  0.30, 1.00],
      [-0.95, 1.85, -0.25, 0.92],
      [ 0.40, 2.35, -0.80, 0.86],
      [-0.40, 2.55,  0.70, 0.82],
      [ 0.05, 3.10,  0.00, 1.06],
    ];
    for (const [px, py, pz, ps] of pads) {
      const brLen = Math.hypot(px, pz) * scale;
      if (brLen > 0.25) {
        const br = new THREE.Mesh(new THREE.CylinderGeometry(0.045 * scale, 0.065 * scale, brLen, 5), barkMat);
        br.position.set(px * 0.5 * scale, (py - 0.15) * scale, pz * 0.5 * scale);
        br.rotation.z = Math.PI * 0.5;
        br.rotation.y = -Math.atan2(pz, px);
        pg.add(br);
      }
      const pad = new THREE.Mesh(niwakiPadGeo, folPineDarkMat);
      pad.position.set(px * scale, py * scale, pz * scale);
      pad.rotation.y = px * 1.3 + pz;
      pad.scale.setScalar(ps * scale);
      pad.castShadow = true; pad.receiveShadow = true;
      pg.add(pad);
    }
    parent.add(pg);
  };

  // Helper: sleek charcoal T-head Park Galitskogo light pole (ref_galitsky_1.jpg)
  const addGalitskyLamp = (parent, x, y, z, yaw = 0) => {
    const lg = new THREE.Group();
    lg.position.set(x, y, z);
    lg.rotation.y = yaw;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 4.6, 0.22), charcoalPoleMat);
    post.position.y = 2.3; post.castShadow = true; lg.add(post);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.12, 0.28), charcoalPoleMat);
    bar.position.y = 4.62; lg.add(bar);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.04, 0.18), warmLedMat);
    led.position.y = 4.55; lg.add(led);
    parent.add(lg);
  };

  // =========================================================================
  // 1. ПРОМЕНАД ПАРКА ГАЛИЦКОГО, ЗЕРКАЛЬНЫЕ КЛУМБЫ И АРТ-ОБЪЕКТЫ
  //    (Centered around (-1812, -3992), respecting Stadium & Amphitheatre!)
  // =========================================================================
  {
    const basePx = -1812.0, basePz = -3992.0;
    const [wx, wy, wz] = toWorld(basePx, basePz);
    const prom = new THREE.Group();
    prom.position.set(wx, wy, wz);
    root.add(prom);
    const dyAt = (lx, lz) => hAt(basePx + lx, basePz + lz) - wy;

    // Deep sunken grand travertine promenade plaza (2.2m thick so GEDTM30 terrain never pokes through!)
    const mainPlaza = new THREE.Mesh(new THREE.BoxGeometry(74, 2.2, 62), travertinePlazaMat);
    mainPlaza.position.set(16, -0.96, -18);
    mainPlaza.receiveShadow = true;
    prom.add(mainPlaza);

    // Signature square travertine tree planters with dark-wood slatted bench tops (ref_galitsky_1.jpg!)
    const benchPlanters = [
      [-10,  14, folAmberMat],
      [  2,  14, folAmberMat],
      [ 14,  14, folGreenMat],
      [ 26,  14, folAmberMat],
      [ 38,  14, folGreenMat],
      [ -4, -34, folAmberMat],
      [ 10, -34, folGreenMat],
      [ 24, -34, folAmberMat],
      [ 38, -34, folGreenMat],
    ];
    for (const [bx, bz, fMat] of benchPlanters) {
      const ly = Math.max(0.14, dyAt(bx, bz) + 0.08);
      const pBase = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.90, 3.5), travertineMat);
      pBase.position.set(bx, ly + 0.14, bz); pBase.castShadow = true; pBase.receiveShadow = true;
      prom.add(pBase);
      const pTop = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.08, 3.2), darkWoodMat);
      pTop.position.set(bx, ly + 0.62, bz); pTop.receiveShadow = true;
      prom.add(pTop);
      addFeatheryTree(prom, bx, ly + 0.60, bz, 1.08, fMat, 2.8);
    }

    // Signature Mirror-Clad Cubic Planters with feathery manicured pyramidal magnolias (ref_galitsky_2.jpg!)
    const mirrorPlanters = [
      [-18, -14], [-10, -20], [ -2, -14], [ 6, -20],
      [ 14, -14], [ 22, -20], [ 30, -14],
    ];
    for (const [mx, mz] of mirrorPlanters) {
      const ly = Math.max(0.14, dyAt(mx, mz) + 0.06);
      const mBox = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.25, 2.35), chromeMirrorMat);
      mBox.position.set(mx, ly + 0.56, mz); mBox.castShadow = true; mBox.receiveShadow = true;
      prom.add(mBox);
      const mTrim = new THREE.Mesh(new THREE.BoxGeometry(2.39, 0.09, 2.39), charcoalPoleMat);
      mTrim.position.set(mx, ly + 0.58, mz);
      prom.add(mTrim);
      const cLow = new THREE.Mesh(pyramidLowGeo, folPineDarkMat);
      cLow.position.set(mx, ly + 2.05, mz); cLow.rotation.y = mx; cLow.castShadow = true; prom.add(cLow);
      const cTop = new THREE.Mesh(pyramidTopGeo, folPineDarkMat);
      cTop.position.set(mx, ly + 3.25, mz); cTop.rotation.y = mz; cTop.castShadow = true; prom.add(cTop);
    }

    // Iconic Art Object #1: «Геолокация / Капля» (Polished Chrome Map-Pin / Teardrop Sculpture)
    {
      const drop = new THREE.Group();
      drop.position.set(6, 0.14, 1);
      prom.add(drop);

      const basin = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 6.2, 0.55, 32), darkBasaltMat);
      basin.position.y = 0.22; drop.add(basin);
      const water = new THREE.Mesh(new THREE.CylinderGeometry(5.3, 5.3, 0.08, 32), waterTurquoiseMat);
      water.position.y = 0.49; drop.add(water);
      const ringLed = new THREE.Mesh(new THREE.TorusGeometry(5.55, 0.07, 8, 40), warmLedMat);
      ringLed.rotation.x = Math.PI * 0.5; ringLed.position.y = 0.51; drop.add(ringLed);

      const pinPts = [
        new THREE.Vector2(0.01, 0.0),
        new THREE.Vector2(0.24, 0.65),
        new THREE.Vector2(0.62, 1.55),
        new THREE.Vector2(1.22, 2.65),
        new THREE.Vector2(1.62, 3.65),
        new THREE.Vector2(1.66, 4.45),
        new THREE.Vector2(1.32, 5.20),
        new THREE.Vector2(0.68, 5.65),
        new THREE.Vector2(0.01, 5.82),
      ];
      const pinMesh = new THREE.Mesh(new THREE.LatheGeometry(pinPts, 28), chromeMirrorMat);
      pinMesh.position.y = 0.52;
      pinMesh.castShadow = true;
      drop.add(pinMesh);

      const plaque = makeParkSignGroup('ПАРК «КРАСНОДАР»', 'ГЕОЛОКАЦИЯ · АМФИТЕАТР', 4.6, 1.45, '#1d2228', '#f5f0e4', '#d8b66c', signMats, charcoalPoleMat);
      plaque.position.set(0, 0.0, 6.45);
      drop.add(plaque);
    }

    // Iconic Art Object #2: «Внутренний ребёнок» (4 gleaming chrome sculptural pedestals)
    {
      const ic = new THREE.Group();
      ic.position.set(34, 0.14, -4);
      prom.add(ic);
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.6, 0.40, 32), travertineWarmMat);
      pad.position.y = 0.20; pad.receiveShadow = true; ic.add(pad);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        const cx = Math.cos(a) * 3.8, cz = Math.sin(a) * 3.8;
        const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, 0.85, 16), travertineMat);
        ped.position.set(cx, 0.80, cz); ic.add(ped);
        const head = new THREE.Mesh(new THREE.SphereGeometry(1.18, 22, 18), chromeMirrorMat);
        head.scale.set(0.92, 1.12, 0.96);
        head.position.set(cx, 2.24, cz); head.castShadow = true; ic.add(head);
      }
      const ringBench = new THREE.Mesh(new THREE.TorusGeometry(6.8, 0.34, 10, 36), travertineMat);
      ringBench.rotation.x = Math.PI * 0.5; ringBench.position.y = 0.54; ic.add(ringBench);
    }

    // Charcoal T-head lamps lining the promenade
    for (const [lx, lz, yaw] of [
      [-14, 7, 0], [0, 7, 0], [16, 7, 0], [32, 7, 0], [46, 7, 0],
      [-10, -26, Math.PI], [12, -26, Math.PI], [34, -26, Math.PI],
    ]) {
      addGalitskyLamp(prom, lx, Math.max(0.14, dyAt(lx, lz)), lz, yaw);
    }

    // Real feathery Blue Spruces framing the eastern approach toward the Stadium & Amphitheatre
    for (const [sx, sz, sc] of [
      [-22, 22, 1.15], [-28, 12, 1.05], [-24, -28, 1.20], [48, -28, 1.12], [50, 12, 1.08],
    ]) {
      const sp = createRealisticBlueSpruce(sc);
      sp.position.set(sx, dyAt(sx, sz), sz);
      prom.add(sp);
    }
  }

  // =========================================================================
  // 2. «КРАТЕР БЕСКОНЕЧНОСТЬ» (Infinity Crater Waterfall & Hanging Terraces)
  //    at (-1735.0, -3960.0), +125.7m road-clear!
  // =========================================================================
  {
    const basePx = -1735.0, basePz = -3960.0;
    const [wx, wy, wz] = toWorld(basePx, basePz);
    const crater = new THREE.Group();
    crater.position.set(wx, wy, wz);
    root.add(crater);

    const apron = new THREE.Mesh(new THREE.CylinderGeometry(28, 30, 3.0, 40), travertinePlazaMat);
    apron.position.y = -1.30; apron.receiveShadow = true; crater.add(apron);

    const tierRadii = [24.0, 20.8, 17.6, 14.5, 11.4];
    tierRadii.forEach((r, idx) => {
      const h = 1.15 + idx * 0.95;
      const wall = new THREE.Mesh(
        new THREE.CylinderGeometry(r, r + 0.55, 1.08, 40, 1, true),
        idx % 2 === 0 ? travertineMat : travertineWarmMat
      );
      wall.position.y = h - 0.52;
      wall.castShadow = true; wall.receiveShadow = true;
      crater.add(wall);

      const cap = new THREE.Mesh(new THREE.RingGeometry(r - 1.8, r + 0.08, 40), travertineMat);
      cap.rotation.x = -Math.PI * 0.5;
      cap.position.y = h;
      crater.add(cap);

      const turfRing = new THREE.Mesh(new THREE.TorusGeometry(r - 0.9, 0.52, 8, 36), idx % 2 === 0 ? lushTurfMat : mossTurfMat);
      turfRing.rotation.x = Math.PI * 0.5;
      turfRing.position.y = h + 0.16;
      crater.add(turfRing);

      const ledRing = new THREE.Mesh(
        new THREE.TorusGeometry(r + 0.12, 0.08, 8, 44),
        idx % 2 === 0 ? craterLedMat : warmLedMat
      );
      ledRing.rotation.x = Math.PI * 0.5;
      ledRing.position.y = h - 0.12;
      crater.add(ledRing);
    });

    const pool = new THREE.Mesh(new THREE.CylinderGeometry(11.2, 11.2, 0.35, 36), waterTurquoiseMat);
    pool.position.y = 0.30; crater.add(pool);
    const curtain = new THREE.Mesh(new THREE.CylinderGeometry(11.0, 10.6, 4.6, 36, 1, true), waterCurtainMat);
    curtain.position.y = 2.60; crater.add(curtain);

    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      addFountainJet(crater, Math.cos(a) * 9.8, 0.40, Math.sin(a) * 9.8, 0.55, 2.8 + (i % 2) * 0.9, 0xc8f4ff);
    }

    const island = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 5.2, 1.3, 24), lushTurfMat);
    island.position.y = 0.70; crater.add(island);
    const centerSpruce = createRealisticBlueSpruce(1.25);
    centerSpruce.position.set(0, 1.20, 0);
    crater.add(centerSpruce);

    // Non-clipped sign on posts facing West approach!
    const cSign = makeParkSignGroup('КРАТЕР «БЕСКОНЕЧНОСТЬ»', 'ВОДОПАД · ВИСЯЧИЕ САДЫ', 5.8, 1.55, '#192622', '#e8fff2', '#52e098', signMats, charcoalPoleMat);
    cSign.position.set(-26.8, Math.max(0.15, hAt(basePx - 26.8, basePz) - wy), 0);
    cSign.rotation.y = -Math.PI * 0.5;
    crater.add(cSign);
  }

  // =========================================================================
  // 3. «ЗЕРКАЛЬНЫЙ ЛАБИРИНТ» (Mirror Labyrinth + Royal Delonix Flame Tree)
  //    & «СПИРАЛЬНЫЙ ХОЛМ» (Terraced Spiral Viewing Hill)
  // =========================================================================
  {
    const basePx = -1640.0, basePz = -4020.0;
    const [wx, wy, wz] = toWorld(basePx, basePz);
    const lab = new THREE.Group();
    lab.position.set(wx, wy, wz);
    root.add(lab);

    const deck = new THREE.Mesh(new THREE.CylinderGeometry(18.5, 19.5, 2.6, 36), travertinePlazaMat);
    deck.position.y = -1.14; deck.receiveShadow = true; lab.add(deck);

    const doubleChromeMat = chromeMirrorMat.clone();
    doubleChromeMat.side = THREE.DoubleSide;
    const segs = 4;
    for (let ring = 0; ring < 2; ring++) {
      const r = ring === 0 ? 15.2 : 10.6;
      const h = ring === 0 ? 3.8 : 3.2;
      const arcLen = Math.PI * 0.38;
      for (let s = 0; s < segs; s++) {
        const startA = s * (Math.PI * 0.5) + (ring * Math.PI * 0.25) + 0.14;
        const mWall = new THREE.Mesh(
          new THREE.CylinderGeometry(r, r, h, 20, 1, true, startA, arcLen),
          doubleChromeMat
        );
        mWall.position.y = 0.16 + h * 0.5;
        mWall.castShadow = true;
        lab.add(mWall);

        const topRim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.08, 6, 20, arcLen), warmLedMat);
        topRim.rotation.x = Math.PI * 0.5;
        topRim.rotation.z = -startA;
        topRim.position.y = 0.16 + h;
        lab.add(topRim);
      }
    }

    // Center koi reflecting pool & fiery crimson feathery Royal Delonix (Королевский делоникс!)
    const koiPool = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.5, 0.35, 32), waterTurquoiseMat);
    koiPool.position.y = 0.28; lab.add(koiPool);
    const island = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.0, 0.55, 24), darkWoodMat);
    island.position.y = 0.42; lab.add(island);
    addFeatheryTree(lab, 0, 0.65, 0, 1.48, folFlameMat, 3.3);

    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const koi = new THREE.Mesh(new THREE.CapsuleGeometry(0.10, 0.36, 4, 8), koiOrangeMat);
      koi.rotation.z = Math.PI * 0.5;
      koi.rotation.y = a + Math.PI * 0.5;
      koi.position.set(Math.cos(a) * 4.4, 0.42, Math.sin(a) * 4.4);
      lab.add(koi);
      registerSwimmingKoi(koi, 0, 0, 4.1 + (k % 2) * 0.7, 0.42, 0.28 + (k % 3) * 0.05, a);
    }

    // Non-clipped sign on sturdy posts facing West approach!
    const labSign = makeParkSignGroup('ЗЕРКАЛЬНЫЙ ЛАБИРИНТ', 'КОРОЛЕВСКИЙ ДЕЛОНИКС', 5.6, 1.45, '#1b1f26', '#fff2e6', '#e66c44', signMats, charcoalPoleMat);
    labSign.position.set(-18.2, Math.max(0.16, hAt(basePx - 18.2, basePz) - wy), 0);
    labSign.rotation.y = -Math.PI * 0.5;
    lab.add(labSign);
  }

  {
    // 3B. Spiral Viewing Hill (Спиральный холм с лавандовыми террасами) at (-1680.0, -4160.0)
    const basePx = -1680.0, basePz = -4160.0;
    const [wx, wy, wz] = toWorld(basePx, basePz);
    const hill = new THREE.Group();
    hill.position.set(wx, wy, wz);
    root.add(hill);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(27, 29, 3.0, 40), travertinePlazaMat);
    base.position.y = -1.35; base.receiveShadow = true; hill.add(base);

    for (let t = 0; t < 6; t++) {
      const r = 24.5 - t * 3.1;
      const y = t * 1.18;
      const wall = new THREE.Mesh(new THREE.CylinderGeometry(r, r + 0.35, 1.25, 36), travertineMat);
      wall.position.y = y + 0.62; wall.castShadow = true; wall.receiveShadow = true;
      hill.add(wall);
      const plantMat = (t === 1 || t === 3) ? lavenderMat : lushTurfMat;
      const ledge = new THREE.Mesh(new THREE.CylinderGeometry(r - 0.35, r - 0.35, 0.22, 36), plantMat);
      ledge.position.y = y + 1.28; ledge.receiveShadow = true;
      hill.add(ledge);
      const led = new THREE.Mesh(new THREE.TorusGeometry(r + 0.08, 0.06, 6, 40), warmLedMat);
      led.rotation.x = Math.PI * 0.5; led.position.y = y + 1.22;
      hill.add(led);
    }

    const summitDeck = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 8.5, 0.32, 32), travertinePlazaMat);
    summitDeck.position.y = 7.32; summitDeck.receiveShadow = true; hill.add(summitDeck);
    const summitRail = new THREE.Mesh(new THREE.TorusGeometry(7.9, 0.06, 8, 36), brushedSteelMat);
    summitRail.rotation.x = Math.PI * 0.5; summitRail.position.y = 8.45; hill.add(summitRail);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.0, 6), brushedSteelMat);
      post.position.set(Math.cos(a) * 7.9, 7.95, Math.sin(a) * 7.9);
      hill.add(post);
    }
    for (const side of [-1, 1]) {
      const ramp = new THREE.Mesh(new THREE.BoxGeometry(18.5, 0.65, 3.8), travertineMat);
      ramp.position.set(side * 16.5, 3.8, 0);
      ramp.rotation.z = -side * 0.38;
      ramp.castShadow = true; ramp.receiveShadow = true;
      hill.add(ramp);
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.35;
      const lx = Math.cos(a) * 28.5, lz = Math.sin(a) * 28.5;
      const dy = hAt(basePx + lx, basePz + lz) - wy;
      if (i % 2 === 0) {
        const sp = createRealisticBlueSpruce(1.12);
        sp.position.set(lx, dy, lz);
        hill.add(sp);
      } else {
        addFeatheryTree(hill, lx, dy, lz, 1.15, folAmberMat, 3.0);
      }
    }
  }

  // =========================================================================
  // 4. ЯПОНСКИЙ САД ПАРКА ГАЛИЦКОГО
  //    (Karamon Gate & Ochre Clay-Tile Wall [ref_jgarden_1.jpg],
  //     Karesansui Zen Dry Rock Garden + Feathery Niwaki Pines [ref_karesansui_1.jpg],
  //     Oike/Kagemike Pond Boulders + Arched Red Bridge + Koi + Sakura + Tōrō + Bamboo [ref_pond_1.jpg])
  // =========================================================================
  const addJapaneseWall = (parent, x1, z1, x2, z2, yBase = 0.12) => {
    const dx = x2 - x1, dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const yaw = -Math.atan2(dz, dx);
    const wg = new THREE.Group();
    wg.position.set((x1 + x2) * 0.5, yBase, (z1 + z2) * 0.5);
    wg.rotation.y = yaw;
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(len, 0.85, 0.44), graniteMat);
    plinth.position.y = 0.15; wg.add(plinth);
    const body = new THREE.Mesh(new THREE.BoxGeometry(len, 2.05, 0.28), ochreWallMat);
    body.position.y = 1.55; body.castShadow = true; body.receiveShadow = true; wg.add(body);
    const posts = Math.max(2, Math.round(len / 2.4));
    for (let i = 0; i <= posts; i++) {
      const px = -len * 0.5 + (i / posts) * len;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.15, 0.34), cedarMat);
      post.position.set(px, 1.58, 0); wg.add(post);
    }
    const cap = new THREE.Mesh(new THREE.BoxGeometry(len + 0.3, 0.24, 0.68), kawaraRoofMat);
    cap.position.y = 2.68; cap.castShadow = true; wg.add(cap);
    parent.add(wg);
  };

  {
    // 4A. Karamon Wooden Gate Courtyard & Traditional Ochre Wall at (-1400, -4018)
    const [wx, wy, wz] = toWorld(-1400.0, -4018.0);
    const jg = new THREE.Group();
    jg.position.set(wx, wy, wz);
    root.add(jg);

    const court = new THREE.Mesh(new THREE.BoxGeometry(28, 2.2, 18), flagstoneMat);
    court.position.set(0, -0.96, 2);
    court.receiveShadow = true;
    jg.add(court);

    // Traditional Karamon hip-roofed wooden entrance gate (symmetric 4-sloped hip roof!)
    const gate = new THREE.Group();
    gate.position.set(0, 0.14, -2.5);
    jg.add(gate);
    for (const sx of [-2.8, -1.65, 1.65, 2.8]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.3, 0.28), cedarMat);
      p.position.set(sx, 1.65, 0); p.castShadow = true; gate.add(p);
    }
    for (const sx of [-2.22, 2.22]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.5, 0.16), cedarMat);
      panel.position.set(sx, 1.35, 0); gate.add(panel);
      const upperWall = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.65, 0.18), ochreWallMat);
      upperWall.position.set(sx, 2.95, 0); gate.add(upperWall);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.34, 0.44), cedarMat);
    lintel.position.set(0, 3.22, 0); gate.add(lintel);

    // Symmetric Japanese kawara hip roof (exact overhang matching ref_jgarden_1.jpg!)
    const hipRoof = new THREE.Mesh(makeHipRoofGeo(8.2, 3.8, 3.8, 0.45, 1.55), kawaraRoofMat);
    hipRoof.position.set(0, 3.36, 0);
    hipRoof.castShadow = true;
    gate.add(hipRoof);
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.22, 0.32), kawaraRoofMat);
    ridge.position.set(0, 4.92, 0); gate.add(ridge);

    addJapaneseWall(jg, -13.5, -2.5, -2.9, -2.5);
    addJapaneseWall(jg,   2.9, -2.5, 13.5, -2.5);
  }

  {
    // 4B. Karesansui Zen Dry Rock Garden (OWN terrain height sample at (-1364, -4026)!)
    const [wx, wy, wz] = toWorld(-1364.0, -4026.0);
    const kz = new THREE.Group();
    kz.position.set(wx, wy, wz);
    root.add(kz);

    // Deep sunken raked white pearl-gravel zen court (proud +0.28m above local ground so gravel is 100% crisp!)
    const gravel = new THREE.Mesh(new THREE.BoxGeometry(24, 2.6, 20), rakedGravelMat);
    gravel.position.y = -1.02; gravel.receiveShadow = true; kz.add(gravel);
    // Low granite coping curb framing the zen gravel court
    for (const [bx, bz, bw, bd] of [[0, 10.15, 24.6, 0.36], [-12.15, 0, 0.36, 20.4]]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.45, bd), graniteMat);
      curb.position.set(bx, 0.26, bz); kz.add(curb);
    }

    addJapaneseWall(kz, -12.0, -10.0, 12.0, -10.0, 0.26);
    addJapaneseWall(kz,  12.0, -10.0, 12.0,  10.0, 0.26);

    // Mossy emerald hillocks + sculptural dark-basalt & warm-granite zen boulders (ref_karesansui_1.jpg!)
    for (const [mx, mz, mr, mh] of [[-5.2, -2.2, 4.4, 0.65], [5.8, 1.4, 5.2, 0.78]]) {
      const mound = new THREE.Mesh(new THREE.SphereGeometry(mr, 18, 12), mossTurfMat);
      mound.scale.set(1.1, mh / mr, 0.88);
      mound.position.set(mx, 0.24, mz); mound.receiveShadow = true;
      kz.add(mound);
    }
    const rocks = [
      [-4.2, -1.5, 1.15, 0.95, 1.05, darkBasaltMat],
      [-0.8, -0.4, 0.75, 1.35, 0.68, travertineWarmMat],
      [ 5.6,  1.8, 1.55, 1.08, 1.25, darkBasaltMat],
      [ 7.4,  0.4, 0.85, 0.70, 0.80, graniteMat],
    ];
    for (const [rx, rz, sx, sy, sz, mat] of rocks) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.0, 1), mat);
      rock.scale.set(sx, sy, sz);
      rock.position.set(rx, 0.26 + sy * 0.45, rz);
      rock.rotation.set(rx * 0.4, rz * 0.7, 0.2);
      rock.castShadow = true; rock.receiveShadow = true;
      kz.add(rock);
    }

    // 4 Feathery Niwaki Japanese Black Pines + 2 Crimson Japanese Maples (ref_karesansui_1.jpg!)
    addNiwakiPine(kz, -7.2, 0.34, -4.4, 1.22, 0.4);
    addNiwakiPine(kz,  2.8, 0.38, -4.6, 1.32, 2.1);
    addNiwakiPine(kz,  8.6, 0.40, -3.5, 1.15, 3.8);
    addNiwakiPine(kz, -1.8, 0.30, -6.2, 0.88, 1.2);
    addFeatheryTree(kz, -4.5, 0.28, -7.4, 0.82, folCrimsonMat, 2.0);
    addFeatheryTree(kz,  5.5, 0.28, -7.2, 0.88, folCrimsonMat, 2.2);
  }

  {
    // 4C. Oike / Kagemike Mirror Koi Pond Enhancement at (-1395, -4055) (ref_pond_1.jpg!)
    const basePx = -1395.0, basePz = -4055.0;
    const [px, py, pz] = toWorld(basePx, basePz);
    const pondG = new THREE.Group();
    pondG.position.set(px, py, pz);
    root.add(pondG);

    const boulderGeos = [];
    const bSrc = new THREE.DodecahedronGeometry(1.0, 1);
    for (let i = 0; i < 38; i++) {
      const a = (i / 38) * Math.PI * 2;
      if (Math.abs(Math.sin(a)) < 0.22) continue;
      const r = 13.8 + Math.sin(i * 2.7) * 0.85;
      const sx = 0.75 + (i % 3) * 0.35;
      const sy = 0.45 + (i % 2) * 0.28;
      const sz = 0.70 + ((i + 1) % 3) * 0.32;
      pushGeom(boulderGeos, bSrc, Math.cos(a) * r, sy * 0.35, Math.sin(a) * r, i * 0.5, a, 0.2, sx, sy, sz);
    }
    const boulderMesh = new THREE.Mesh(mergeGeometries(boulderGeos, false), darkBasaltMat);
    boulderMesh.castShadow = true; boulderMesh.receiveShadow = true;
    pondG.add(boulderMesh);

    // Traditional Crimson Wooden Bridge Railings & Giboshi Brass Finials over bridge deck
    for (const sz of [-1.22, 1.22]) {
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.14, 0.14), crimsonLacquerMat);
      topRail.position.set(0, 2.15, sz); pondG.add(topRail);
      const midRail = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.09, 0.10), crimsonLacquerMat);
      midRail.position.set(0, 1.68, sz); pondG.add(midRail);
      for (let pxB = -5.2; pxB <= 5.21; pxB += 2.6) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.15, 0.16), crimsonLacquerMat);
        post.position.set(pxB, 1.72, sz); pondG.add(post);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), warmLedMat);
        cap.position.set(pxB, 2.34, sz); pondG.add(cap);
      }
    }
    for (const side of [-1, 1]) {
      const ramp = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.28, 2.6), cedarMat);
      ramp.position.set(side * 6.8, 0.62, 0);
      ramp.rotation.z = -side * 0.34;
      pondG.add(ramp);
    }

    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.3;
      const r = 4.2 + (i % 3) * 2.4;
      const koi = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.42, 4, 8), koiOrangeMat);
      koi.rotation.z = Math.PI * 0.5;
      koi.rotation.y = a + Math.PI * 0.5;
      koi.position.set(Math.cos(a) * r, 0.18, Math.sin(a) * r);
      pondG.add(koi);
      registerSwimmingKoi(koi, 0, 0, r, 0.18, (i % 2 === 0 ? 1 : -1) * (0.18 + (i % 3) * 0.05), a);
    }
    // Gently drifting pink Sakura cherry-blossom petals floating across the Japanese Garden!
    createSakuraPetalSystem(pondG, 0, 0.4, 0, 44, 9.5, 140);
    for (let i = 0; i < 18; i++) {
      const a = i * 1.618;
      const r = 5.5 + (i % 4) * 1.65;
      if (Math.abs(Math.sin(a) * r) < 2.4) continue;
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 12), lushTurfMat);
      pad.position.set(Math.cos(a) * r, 0.16, Math.sin(a) * r);
      pondG.add(pad);
    }
    addFountainJet(pondG, -3.5, 0.16, -6.5, 0.38, 0.85, 0xe8fbff);
    addFountainJet(pondG,  4.2, 0.16,  6.2, 0.38, 0.90, 0xe8fbff);

    const addToroLantern = (lx, lz) => {
      const t = new THREE.Group();
      t.position.set(lx, hAt(basePx + lx, basePz + lz) - py, lz);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.28, 6), graniteMat);
      base.position.y = 0.14; t.add(base);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.05, 6), graniteMat);
      shaft.position.y = 0.80; t.add(shaft);
      const shelf = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.32, 0.22, 6), graniteMat);
      shelf.position.y = 1.42; t.add(shelf);
      const fire = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.42, 6), warmLedMat);
      fire.position.y = 1.74; t.add(fire);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.66, 0.44, 6), graniteMat);
      roof.position.y = 2.16; roof.castShadow = true; t.add(roof);
      const jewel = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), graniteMat);
      jewel.position.y = 2.42; t.add(jewel);
      pondG.add(t);
    };
    for (const [lx, lz] of [[-12, -11], [12, -10], [-11, 12], [11, 11], [0, -16], [0, 16]]) {
      addToroLantern(lx, lz);
    }

    // Feathery Blossoming Pink Sakura Trees & Crimson Japanese Maples framing the pond!
    const sakuraSpots = [
      [-16, -9, 1.18, folSakuraMat],
      [-15,  8, 1.05, folSakuraMat],
      [ 15, -8, 1.22, folSakuraMat],
      [ 16,  9, 1.10, folSakuraMat],
      [ -4, 17, 1.14, folSakuraMat],
      [  7, 17, 0.96, folCrimsonMat],
      [ -8,-17, 1.02, folCrimsonMat],
      [  9,-16, 1.12, folSakuraMat],
    ];
    for (const [sx, sz, sc, fm] of sakuraSpots) {
      addFeatheryTree(pondG, sx, hAt(basePx + sx, basePz + sz) - py, sz, sc, fm, 2.7);
    }

    // Dense Emerald Bamboo Grove with feathery bamboo leaf canopies!
    const stalkGeos = [];
    const stalkSrc = new THREE.CylinderGeometry(0.065, 0.085, 7.2, 6);
    const leafGeos = [];
    for (let i = 0; i < 42; i++) {
      const bx = 20 + (i % 7) * 1.9 + Math.sin(i * 3.1) * 0.65;
      const bz = -14 + Math.floor(i / 7) * 2.1 + Math.cos(i * 2.3) * 0.65;
      const by = hAt(basePx + bx, basePz + bz) - py;
      const bh = 0.85 + (i % 4) * 0.16;
      pushGeom(stalkGeos, stalkSrc, bx, by + 3.6 * bh, bz, Math.sin(i) * 0.06, 0, Math.cos(i) * 0.06, 1, bh, 1);
      if (i % 2 === 0) {
        pushGeom(leafGeos, bambooLeafGeo, bx, by + 6.9 * bh, bz, 0, i * 0.8, 0, 1.2, 0.9, 1.2);
      }
    }
    const bamStalks = new THREE.Mesh(mergeGeometries(stalkGeos, false), bambooMat);
    bamStalks.castShadow = true; pondG.add(bamStalks);
    const bamLeaves = new THREE.Mesh(mergeGeometries(leafGeos, false), folGreenMat);
    bamLeaves.castShadow = true; pondG.add(bamLeaves);
  }

  // =========================================================================
  // 5. «ПАРК ОБЛАКОВ» (Cloud Park: Terraced White Cloud Hill, Glowing Cloud Canopies,
  //    Misty Mirror Fountain Pool & Light-Reed Meadow) at (-1092.0, -4280.0), +289.9m road-clear!
  //    Every sub-zone samples its OWN terrain height so hillside slope never buries columns/pools!
  // =========================================================================
  {
    const basePx = -1092.0, basePz = -4280.0;
    const [wx, wy, wz] = toWorld(basePx, basePz);
    const cloud = new THREE.Group();
    cloud.position.set(wx, wy, wz);
    root.add(cloud);
    const dyAt = (lx, lz) => hAt(basePx + lx, basePz + lz) - wy;

    // Sculpted 5-tier terraced Cloud Hill mound on the North-East side (local x=+16, z=-14)
    const hillG = new THREE.Group();
    const hillDy = dyAt(16, -14);
    hillG.position.set(16, hillDy, -14);
    cloud.add(hillG);
    // Deep sunken white skirt under hill so hillside never exposes gap
    const hillSkirt = new THREE.Mesh(new THREE.CylinderGeometry(22.2, 23.5, 3.0, 36), whiteCloudMat);
    hillSkirt.position.y = -1.35; hillG.add(hillSkirt);
    for (let t = 0; t < 5; t++) {
      const r = 21.0 - t * 3.2;
      const y = t * 1.45;
      const tierWall = new THREE.Mesh(new THREE.CylinderGeometry(r, r + 0.65, 1.50, 36), whiteCloudMat);
      tierWall.position.y = y + 0.75; tierWall.castShadow = true; tierWall.receiveShadow = true;
      hillG.add(tierWall);
      const lawnCap = new THREE.Mesh(new THREE.CylinderGeometry(r - 0.5, r - 0.5, 0.22, 36), lushTurfMat);
      lawnCap.position.y = y + 1.52; lawnCap.receiveShadow = true;
      hillG.add(lawnCap);
      const contourLed = new THREE.Mesh(new THREE.TorusGeometry(r + 0.12, 0.07, 6, 40), warmLedMat);
      contourLed.rotation.x = Math.PI * 0.5; contourLed.position.y = y + 1.48;
      hillG.add(contourLed);
    }

    // 3 Iconic Translucent Floating «Cloud Canopy» Art Pavilions — each terrain-snapped cleanly!
    const westDy = Math.max(dyAt(-16, -12), dyAt(-20, -10), dyAt(-12, -16)) + 0.35;
    const southDy = Math.max(dyAt(14, 16), dyAt(10, 18), dyAt(18, 12), dyAt(14, 21)) + 0.45;
    const cloudCanopies = [
      { cx:  16, cy: hillDy + 7.35, cz: -14, sc: 1.35, plinth: false }, // Summit cloud pavilion
      { cx: -16, cy: westDy,        cz: -12, sc: 1.15, plinth: true },  // West promenade cloud pavilion
      { cx:  14, cy: southDy,       cz:  16, sc: 1.05, plinth: true },  // South cloud lounge pavilion
    ];
    for (const cp of cloudCanopies) {
      const cg = new THREE.Group();
      cg.position.set(cp.cx, cp.cy, cp.cz);
      cloud.add(cg);

      if (cp.plinth) {
        const deck = new THREE.Mesh(new THREE.CylinderGeometry(5.6 * cp.sc, 6.2 * cp.sc, 3.4, 28), travertinePlazaMat);
        deck.position.y = -1.65; deck.receiveShadow = true; cg.add(deck);
      }

      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 4.4 * cp.sc, 8), travertineMat);
        col.position.set(Math.cos(a) * 3.8 * cp.sc, 2.2 * cp.sc, Math.sin(a) * 3.8 * cp.sc);
        col.castShadow = true;
        cg.add(col);
      }
      const lobes = [
        [ 0.0, 4.75,  0.0, 3.6, 1.35, 3.2],
        [-2.8, 4.45,  1.2, 2.6, 1.10, 2.4],
        [ 2.7, 4.50, -1.1, 2.7, 1.15, 2.5],
        [ 1.2, 4.60,  2.3, 2.4, 1.05, 2.3],
        [-1.6, 4.55, -2.2, 2.5, 1.08, 2.2],
      ];
      for (const [lx, ly, lz, sx, sy, sz] of lobes) {
        const lobe = new THREE.Mesh(new THREE.SphereGeometry(1.0, 18, 14), whiteCloudMat);
        lobe.scale.set(sx * cp.sc, sy * cp.sc, sz * cp.sc);
        lobe.position.set(lx * cp.sc, ly * cp.sc, lz * cp.sc);
        lobe.castShadow = true;
        cg.add(lobe);
      }
      const glowRing = new THREE.Mesh(new THREE.TorusGeometry(3.5 * cp.sc, 0.09, 8, 32), warmLedMat);
      glowRing.rotation.x = Math.PI * 0.5;
      glowRing.position.y = 3.85 * cp.sc;
      cg.add(glowRing);
    }

    // Central Misty Mirror Fountain Pool — terrain-snapped to HIGHEST rim point so hillside never cuts pool!
    {
      const poolDy = Math.max(
        dyAt(-4, 6), dyAt(-14, 6), dyAt(6, 6), dyAt(-4, 16), dyAt(-4, -4), dyAt(-10, 14)
      ) + 0.28;
      const poolG = new THREE.Group();
      poolG.position.set(-4, poolDy, 6);
      cloud.add(poolG);

      const poolApron = new THREE.Mesh(new THREE.CylinderGeometry(14.5, 16.0, 4.2, 36), travertinePlazaMat);
      poolApron.position.y = -2.05; poolApron.receiveShadow = true; poolG.add(poolApron);

      const rim = new THREE.Mesh(new THREE.CylinderGeometry(10.8, 11.4, 0.65, 36), travertineMat);
      rim.position.y = 0.30; rim.receiveShadow = true; poolG.add(rim);
      const water = new THREE.Mesh(new THREE.CylinderGeometry(10.1, 10.1, 0.14, 36), waterTurquoiseMat);
      water.position.y = 0.60; poolG.add(water);
      const ledRing = new THREE.Mesh(new THREE.TorusGeometry(10.35, 0.07, 8, 40), warmLedMat);
      ledRing.rotation.x = Math.PI * 0.5; ledRing.position.y = 0.64; poolG.add(ledRing);

      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        addFountainJet(poolG, Math.cos(a) * 5.6, 0.62, Math.sin(a) * 5.6, 0.38, 3.2 + (i % 2) * 1.1, 0xeaf8ff);
      }
      addFountainJet(poolG, 0, 0.62, 0, 0.62, 4.8, 0xf2fbff);

      const cpSign = makeParkSignGroup('ПАРК ОБЛАКОВ', 'КРАСНОДАР · СМОТРОВАЯ ТЕРРАСА', 5.6, 1.45, '#1d242e', '#f5f8ff', '#a8d0ff', signMats, charcoalPoleMat);
      cpSign.position.set(0, 0.05, 12.2);
      poolG.add(cpSign);
    }

    // Glowing Architectural Light-Reed Meadow — each stalk terrain-snapped cleanly!
    {
      const stemGeos = [];
      const orbGeos = [];
      const sSrc = new THREE.CylinderGeometry(0.03, 0.04, 2.2, 5);
      const oSrc = new THREE.SphereGeometry(0.16, 8, 8);
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * Math.PI * 2;
        const r = 13.8 + (i % 3) * 1.65;
        const rx = -4 + Math.cos(a) * r;
        const rz =  6 + Math.sin(a) * r;
        if (rx > 4 && rz < -2) continue;
        const ry = dyAt(rx, rz);
        const hScale = 0.78 + (i % 4) * 0.18;
        pushGeom(stemGeos, sSrc, rx, ry + 1.1 * hScale, rz, Math.sin(i) * 0.10, 0, Math.cos(i) * 0.10, 1, hScale, 1);
        pushGeom(orbGeos, oSrc, rx + Math.cos(i) * 0.18, ry + 2.22 * hScale, rz + Math.sin(i) * 0.18);
      }
      cloud.add(new THREE.Mesh(mergeGeometries(stemGeos, false), brushedSteelMat));
      cloud.add(new THREE.Mesh(mergeGeometries(orbGeos, false), cloudReedMat));
    }

    // Lush framing groves (Blue Spruces + feathery sunlit park maples) — terrain-snapped!
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const r = 34.5;
      const tx = Math.cos(a) * r, tz = Math.sin(a) * r;
      const ty = dyAt(tx, tz);
      if (i % 2 === 0) {
        const sp = createRealisticBlueSpruce(1.15);
        sp.position.set(tx, ty, tz);
        cloud.add(sp);
      } else {
        addFeatheryTree(cloud, tx, ty, tz, 1.18, i % 3 === 0 ? folAmberMat : folGreenMat, 3.0);
      }
    }
    for (const [lx, lz, yaw] of [[-22, 12, 0.4], [-22, -4, 0.1], [2, 22, -0.3], [26, 8, -0.6]]) {
      addGalitskyLamp(cloud, lx, dyAt(lx, lz), lz, yaw);
    }
  }

  return {
    group: root,
    fountainJets,
    setTimeMode(mode) {
      const isNight = mode === 'night';
      const isSunset = mode === 'sunset';
      for (const m of warmLedMats) m.emissiveIntensity = isNight ? 2.4 : (isSunset ? 1.55 : 0.65);
      for (const m of coolLedMats) m.emissiveIntensity = isNight ? 2.1 : (isSunset ? 1.25 : 0.55);
      for (const m of signMats) m.emissiveIntensity = isNight ? 0.72 : (isSunset ? 0.38 : 0.14);
      whiteCloudMat.emissiveIntensity = isNight ? 0.48 : (isSunset ? 0.25 : 0.10);
    },
  };
}
