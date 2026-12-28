import * as THREE from './vendor/three-bundle.js';
import {
  Reflector,
  GLTFLoader,
  DRACOLoader,
  RGBELoader,
  mergeGeometries,
  EffectComposer,
  RenderPass,
  UnrealBloomPass,
  OutputPass,
} from './vendor/three-bundle.js';

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x050914);
scene.fog = new THREE.FogExp2(0x070d1d, 0.0050);

const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.15, 420);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.36, 0.44, 0.85);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// Real night city HDRI environment map (Poly Haven CC0)
const pmrem = new THREE.PMREMGenerator(renderer);
new RGBELoader().load('./assets/night_city.hdr', hdr => {
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  scene.environmentIntensity = 0.92;
  hdr.dispose();
  pmrem.dispose();
});

scene.add(new THREE.HemisphereLight(0x2e4c88, 0x16100a, 0.48));
const moon = new THREE.DirectionalLight(0x88a8e6, 0.38);
moon.position.set(45, 80, 50);
scene.add(moon);

const texLoader = new THREE.TextureLoader();
function loadPBR(prefix, rx, ry) {
  const mk = (file, srgb) => {
    const t = texLoader.load(`./assets/${prefix}_${file}.jpg`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.anisotropy = 16;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  return { map: mk('diff', true), normalMap: mk('nor', false), roughnessMap: mk('rough', false) };
}

function makeWindowAtlas(seed, style) {
  const w = 512, h = 512;
  const col = document.createElement('canvas'); col.width = w; col.height = h;
  const ctx = col.getContext('2d');
  const em = document.createElement('canvas'); em.width = w; em.height = h;
  const ectx = em.getContext('2d');
  ctx.fillStyle = style === 'mall' ? '#2c3848' : style === 'historic' ? '#cbb28c' : '#b8b0a4';
  ctx.fillRect(0, 0, w, h);
  ectx.fillStyle = '#000000'; ectx.fillRect(0, 0, w, h);

  let s = seed * 9301 + 49297;
  const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

  const cols = 4, rows = 4, cw = w / cols, rh = h / rows;
  for (let r = 0; r < rows; r++) {
    const y0 = r * rh;
    ctx.fillStyle = 'rgba(255,248,232,0.22)';
    ctx.fillRect(0, y0, w, 5);
    ctx.fillStyle = 'rgba(20,14,10,0.18)';
    ctx.fillRect(0, y0 + 5, w, 3);
    for (let c = 0; c < cols; c++) {
      const x0 = c * cw;
      const isShop = (style === 'historic' || style === 'mall') && r === rows - 1;
      const px = isShop ? 10 : style === 'mall' ? 12 : 22;
      const py = isShop ? 10 : style === 'mall' ? 14 : 20;
      const ww = cw - px * 2, wh = rh - py * 2;
      ctx.fillStyle = 'rgba(245,235,216,0.34)';
      ctx.fillRect(x0 + px - 5, y0 + py - 5, ww + 10, wh + 10);
      const lit = rand() < (isShop ? 0.86 : style === 'mall' ? 0.72 : 0.54);
      if (lit) {
        const warm = rand();
        const g = ectx.createLinearGradient(0, y0 + py, 0, y0 + py + wh);
        if (isShop) { g.addColorStop(0, '#ffe8b8'); g.addColorStop(1, '#ffb852'); }
        else if (warm > 0.84) { g.addColorStop(0, '#9bc4ff'); g.addColorStop(1, '#5882c8'); }
        else { g.addColorStop(0, '#ffd484'); g.addColorStop(1, '#d67e28'); }
        ctx.fillStyle = isShop ? '#ffe5b0' : '#f4be68';
        ctx.fillRect(x0 + px, y0 + py, ww, wh);
        ectx.fillStyle = g;
        ectx.fillRect(x0 + px, y0 + py, ww, wh);
      } else {
        ctx.fillStyle = '#141d2b';
        ctx.fillRect(x0 + px, y0 + py, ww, wh);
      }
      ctx.fillStyle = '#241e19'; ectx.fillStyle = '#000';
      ctx.fillRect(x0 + cw * 0.5 - 2, y0 + py, 4, wh);
      ectx.fillRect(x0 + cw * 0.5 - 2, y0 + py, 4, wh);
      ctx.fillRect(x0 + px, y0 + py + wh * 0.36, ww, 3);
      ectx.fillRect(x0 + px, y0 + py + wh * 0.36, ww, 3);
    }
  }
  const map = new THREE.CanvasTexture(col);
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const emMap = new THREE.CanvasTexture(em);
  emMap.wrapS = emMap.wrapT = THREE.RepeatWrapping; emMap.colorSpace = THREE.SRGBColorSpace; emMap.anisotropy = 8;
  return { map, emMap };
}

function buildBuildingParts(pts, h) {
  const pos = [], norm = [], uv = [];
  let signed = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    signed += a[0] * b[1] - b[0] * a[1];
  }
  const ring = signed > 0 ? [...pts].reverse() : pts;
  const U_SCALE = 1 / 12.8, V_SCALE = 1 / 12.8;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
    if (len < 0.2) continue;
    const nx = dz / len, nz = -dx / len;
    const u1 = len * U_SCALE, v1 = h * V_SCALE;
    pos.push(a[0], 0, a[1],  b[0], 0, b[1],  b[0], h, b[1]);
    pos.push(a[0], 0, a[1],  b[0], h, b[1],  a[0], h, a[1]);
    for (let k = 0; k < 6; k++) norm.push(nx, 0, nz);
    uv.push(0, 0,  u1, 0,  u1, v1,   0, 0,  u1, v1,  0, v1);
  }
  const wallGeo = new THREE.BufferGeometry();
  wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  wallGeo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  wallGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));

  const shape = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z)));
  const roofGeo = new THREE.ShapeGeometry(shape);
  roofGeo.rotateX(-Math.PI / 2);
  roofGeo.translate(0, h + 0.02, 0);
  return { wallGeo, roofGeo };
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
    const ax0 = a[0] - nx, az0 = a[1] - nz, ax1 = a[0] + nx, az1 = a[1] + nz;
    const bx0 = b[0] - nx, bz0 = b[1] - nz, bx1 = b[0] + nx, bz1 = b[1] + nz;
    const v0 = dist * uvScale, v1 = (dist + len) * uvScale;
    const u1 = width * uvScale;
    pos.push(ax0, y, az0,  bx0, y, bz0,  bx1, y, bz1);
    pos.push(ax0, y, az0,  bx1, y, bz1,  ax1, y, az1);
    for (let k = 0; k < 6; k++) norm.push(0, 1, 0);
    uv.push(0, v0,  0, v1,  u1, v1,   0, v0,  u1, v1,  u1, v0);
    dist += len;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

function buildCurbEdges(pts, roadWidth) {
  const geos = [];
  const off = roadWidth * 0.5 + 0.22;
  for (const side of [-1, 1]) {
    const shifted = pts.map((pt, i) => {
      const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(pts.length - 1, i + 1)];
      const dx = next[0] - prev[0], dz = next[1] - prev[1], l = Math.hypot(dx, dz) || 1;
      return [pt[0] + (-dz / l) * off * side, pt[1] + (dx / l) * off * side];
    });
    geos.push(buildRibbon(shifted, 0.34, 0.055, 0.2));
  }
  return geos;
}

// Global wet planar reflector under the district
const reflector = new Reflector(new THREE.PlaneGeometry(920, 1120), {
  clipBias: 0.004,
  textureWidth: Math.min(window.innerWidth, 1024),
  textureHeight: Math.min(window.innerHeight, 1024),
  color: 0x5c6a80,
});
reflector.rotation.x = -Math.PI / 2;
reflector.position.y = 0.0;
scene.add(reflector);

// Subtle dark earth/urban base below roads and sidewalks
const baseGround = new THREE.Mesh(
  new THREE.PlaneGeometry(960, 1160),
  new THREE.MeshStandardMaterial({ color: 0x161a20, roughness: 0.88, metalness: 0.05, transparent: true, opacity: 0.88 })
);
baseGround.rotation.x = -Math.PI / 2;
baseGround.position.y = 0.006;
scene.add(baseGround);

const wallPBR = loadPBR('wall', 1, 1);
const stoneMat = new THREE.MeshStandardMaterial({ map: wallPBR.map, normalMap: wallPBR.normalMap, color: 0xeee2cc, roughness: 0.52 });

// Detailed Triumphal Arch at (0, 0) rotated along Krasnaya axis (0.23 rad)
const archGroup = new THREE.Group();
archGroup.rotation.y = -0.23;
const archBrick = new THREE.MeshStandardMaterial({ map: wallPBR.map, normalMap: wallPBR.normalMap, color: 0xa43428, roughness: 0.58 });
const archGold = new THREE.MeshStandardMaterial({ color: 0xffd26a, emissive: 0xffaa33, emissiveIntensity: 0.78, metalness: 0.85, roughness: 0.20 });
[-4.6, 4.6].forEach(x => {
  const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.1, 3.5), stoneMat);
  base.position.set(x, 0.55, 0); archGroup.add(base);
  const pier = new THREE.Mesh(new THREE.BoxGeometry(2.7, 6.6, 3.0), archBrick);
  pier.position.set(x, 4.4, 0); archGroup.add(pier);
  const band = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.42, 3.35), stoneMat);
  band.position.set(x, 4.6, 0); archGroup.add(band);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.55, 3.45), stoneMat);
  cap.position.set(x, 7.6, 0); archGroup.add(cap);
  // Decorative side turret
  const tur = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.8, 1.1), stoneMat);
  tur.position.set(x, 8.7, 0); archGroup.add(tur);
  const turDome = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), archGold);
  turDome.position.set(x, 9.6, 0); archGroup.add(turDome);
});
const aBeam = new THREE.Mesh(new THREE.BoxGeometry(12.2, 2.5, 3.2), archBrick);
aBeam.position.set(0, 8.9, 0); archGroup.add(aBeam);
const aCornice = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.55, 3.6), stoneMat);
aCornice.position.set(0, 10.3, 0); archGroup.add(aCornice);
const aAttic = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.6, 2.4), stoneMat);
aAttic.position.set(0, 11.2, 0); archGroup.add(aAttic);
const aDome = new THREE.Mesh(new THREE.SphereGeometry(1.75, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), archGold);
aDome.position.set(0, 12.0, 0); archGroup.add(aDome);
const aSpire = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.8, 8), archGold);
aSpire.position.set(0, 14.3, 0); archGroup.add(aSpire);
const aLight = new THREE.PointLight(0xffb452, 48, 40, 1.5);
aLight.position.set(0, 6.2, 4.5); archGroup.add(aLight);
scene.add(archGroup);

// Festive lights & branching LED trees along Krasnaya axis
const poleMat = new THREE.MeshStandardMaterial({ color: 0x222830, metalness: 0.78, roughness: 0.30 });
const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe4a8 });
const garlandPts = [];
const axCos = Math.cos(0.23), axSin = Math.sin(0.23);
for (let s = -340; s <= 340; s += 20) {
  const cx = -s * axSin, cz = s * axCos;
  [-15.5, 15.5].forEach(lat => {
    const px = cx + lat * axCos, pz = cz + lat * axSin;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 8.0, 7), poleMat);
    pole.position.set(px, 4.0, pz); scene.add(pole);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), bulbMat);
    globe.position.set(px, 8.1, pz); scene.add(globe);
  });
  if (Math.abs(s) > 16) {
    for (let i = 0; i <= 20; i++) {
      const u = (i / 20) * 2 - 1;
      const lat = u * 16.5;
      garlandPts.push(cx + lat * axCos, 8.0 - (1 - u * u) * 1.15, cz + lat * axSin);
    }
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3;
      for (let r = 0.25; r <= 1.1; r += 0.35) {
        garlandPts.push(cx + Math.cos(a) * r * axCos, 6.85 + Math.sin(a) * r, cz + Math.cos(a) * r * axSin);
      }
    }
    [-6.2, 6.2].forEach(lat => {
      const tx = cx + lat * axCos, tz = cz + lat * axSin;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.16, 2.5, 6), poleMat);
      trunk.position.set(tx, 1.25, tz); scene.add(trunk);
      for (let b = 0; b < 5; b++) {
        const ang = b * (Math.PI * 2 / 5) + s * 0.1;
        const len = 1.8 + (b % 2) * 0.4;
        for (let t = 0.2; t <= 1.0; t += 0.22) {
          garlandPts.push(tx + Math.cos(ang) * len * 0.7 * t, 2.3 + len * 0.8 * t, tz + Math.sin(ang) * len * 0.7 * t);
        }
      }
    });
  }
}
const gGeo = new THREE.BufferGeometry();
gGeo.setAttribute('position', new THREE.Float32BufferAttribute(garlandPts, 3));
scene.add(new THREE.Points(gGeo, new THREE.PointsMaterial({ color: 0xffd27a, size: 0.24, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false })));

// Rain + tire spray + fountain jets
const rainN = 2200, rainPos = new Float32Array(rainN * 6);
for (let i = 0; i < rainN; i++) {
  const x = (Math.random() - .5) * 48, y = Math.random() * 20, z = (Math.random() - .5) * 60;
  rainPos.set([x, y, z, x - 0.07, y - 0.62, z], i * 6);
}
const rainGeo = new THREE.BufferGeometry();
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rainLines = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0x9ab4d8, transparent: true, opacity: 0.28 }));
scene.add(rainLines);

const sprayN = 120, sprayGeo = new THREE.BufferGeometry(), sprayPos = new Float32Array(sprayN * 3);
sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3));
scene.add(new THREE.Points(sprayGeo, new THREE.PointsMaterial({ color: 0xd0dce8, size: 0.24, transparent: true, opacity: 0.34, depthWrite: false })));

const followLamps = [];
for (let i = 0; i < 6; i++) {
  const pl = new THREE.PointLight(0xffb454, 24, 34, 1.6);
  pl.position.set(0, 7.6, 0);
  scene.add(pl);
  followLamps.push(pl);
}

// Traffic light lenses to animate
const tlRedMeshes = [], tlYellowMeshes = [], tlGreenMeshes = [];
const fountainJets = [];

function buildTrafficLight(x, z, phase) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 5.4, 7), poleMat);
  pole.position.y = 2.7; g.add(pole);
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.05, 0.34), poleMat);
  box.position.set(0, 5.1, 0); g.add(box);
  const rMat = new THREE.MeshBasicMaterial({ color: 0xff2418 });
  const yMat = new THREE.MeshBasicMaterial({ color: 0x332200 });
  const gMat = new THREE.MeshBasicMaterial({ color: 0x003318 });
  const rLens = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), rMat); rLens.position.set(0, 5.40, 0.16); g.add(rLens);
  const yLens = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), yMat); yLens.position.set(0, 5.10, 0.16); g.add(yLens);
  const gLens = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), gMat); gLens.position.set(0, 4.80, 0.16); g.add(gLens);
  tlRedMeshes.push({ mat: rMat, phase });
  tlYellowMeshes.push({ mat: yMat, phase });
  tlGreenMeshes.push({ mat: gMat, phase });
  scene.add(g);
}

function buildBusStop(x, z, yaw) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = yaw;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.14, 1.7), poleMat);
  roof.position.set(0, 2.55, 0); g.add(roof);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.06, 0.25), new THREE.MeshBasicMaterial({ color: 0xffe4a8 }));
  strip.position.set(0, 2.45, 0); g.add(strip);
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(4.1, 2.1, 0.06),
    new THREE.MeshPhysicalMaterial({ color: 0x88b4cc, roughness: 0.1, transmission: 0.55, transparent: true, opacity: 0.45 })
  );
  glass.position.set(0, 1.35, -0.75); g.add(glass);
  [-2.05, 2.05].forEach(px => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.55, 6), poleMat);
    post.position.set(px, 1.27, -0.75); g.add(post);
  });
  const bench = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 0.45), new THREE.MeshStandardMaterial({ color: 0x6b472a, roughness: 0.7 }));
  bench.position.set(0, 0.52, -0.42); g.add(bench);
  scene.add(g);
}

function buildFountain(fx, fz) {
  const g = new THREE.Group();
  g.position.set(fx, 0, fz);
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.5, 0.62, 16), stoneMat);
  basin.position.y = 0.31; g.add(basin);
  const water = new THREE.Mesh(
    new THREE.CylinderGeometry(1.95, 1.95, 0.08, 16),
    new THREE.MeshStandardMaterial({ color: 0x2678a8, emissive: 0x165678, emissiveIntensity: 0.85, roughness: 0.1, metalness: 0.2 })
  );
  water.position.y = 0.60; g.add(water);
  const jetN = 36, jetPos = new Float32Array(jetN * 3);
  const jGeo = new THREE.BufferGeometry();
  jGeo.setAttribute('position', new THREE.BufferAttribute(jetPos, 3));
  const jPts = new THREE.Points(jGeo, new THREE.PointsMaterial({ color: 0xbce6ff, size: 0.22, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false }));
  g.add(jPts);
  fountainJets.push({ geo: jGeo, n: jetN });
  scene.add(g);
}

let osmData = null;
const hero = new THREE.Group();
const START_POS = { x: 18.0, z: 36.0, yaw: -0.23 };
hero.position.set(START_POS.x, 0, START_POS.z);
hero.rotation.y = START_POS.yaw;
scene.add(hero);
let heroWheels = [], heroFrontWheels = [];
const traffic = [];
let bBoxes = [];

function makeCarInstance(template, bodyHex, isHero) {
  const car = template.clone(true);
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: bodyHex, metalness: 0.82, roughness: 0.16, clearcoat: 1.0, clearcoatRoughness: 0.06,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b131e, metalness: 0.15, roughness: 0.04, clearcoat: 1.0, transparent: true, opacity: 0.88,
  });
  const detailsMat = new THREE.MeshStandardMaterial({ color: 0xd8dde4, metalness: 0.92, roughness: 0.22 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff1e10 });
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff4d6 });
  const wheels = [], frontWheels = [];

  car.traverse(obj => {
    if (!obj.isMesh) return;
    const n = obj.name.toLowerCase();
    if (n.includes('body')) obj.material = bodyMat;
    else if (n.includes('glass')) obj.material = glassMat;
    else if (n.includes('rim') || n.includes('trim')) obj.material = detailsMat;
    if (n.includes('wheel_')) {
      wheels.push(obj);
      if (n.includes('fl') || n.includes('fr')) frontWheels.push(obj);
    }
  });
  if (!isHero) {
    [-0.68, 0.68].forEach(x => {
      const tl = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), tailMat);
      tl.position.set(x, 0.80, 2.04); car.add(tl);
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.06), headMat);
      hl.position.set(x * 0.95, 0.65, -2.06); car.add(hl);
    });
  }
  if (isHero) {
    const tailGlow = new THREE.PointLight(0xff1e10, 12, 12, 1.8);
    tailGlow.position.set(0, 0.72, 2.45); car.add(tailGlow);
    const headSpot = new THREE.SpotLight(0xfff1d0, 115, 62, Math.PI / 3.8, 0.55, 1.3);
    headSpot.position.set(0, 0.74, -2.1);
    headSpot.target.position.set(0, 0.0, -28);
    car.add(headSpot); car.add(headSpot.target);
  }
  return { car, wheels, frontWheels };
}

const draco = new DRACOLoader();
draco.setDecoderPath('./vendor/draco/');
const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(draco);

Promise.all([
  fetch('./assets/krasnaya-real-osm.json').then(r => r.json()),
  new Promise((res, rej) => gltfLoader.load('./assets/ferrari.glb', res, undefined, rej)),
]).then(([osm, gltf]) => {
  osmData = osm;

  // 1. Batched REAL OSM buildings (4 architectural styles)
  const buckets = [[], [], [], []], roofs = [];
  for (let i = 0; i < osm.buildings.length; i++) {
    const b = osm.buildings[i];
    if (b.pts.length < 3) continue;
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (const [x, z] of b.pts) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (z < minZ) minZ = z; if (z > maxZ) maxZ = z; }
    bBoxes.push({ minX: minX - 1.2, maxX: maxX + 1.2, minZ: minZ - 1.2, maxZ: maxZ + 1.2 });

    const { wallGeo, roofGeo } = buildBuildingParts(b.pts, b.h);
    const bi = (b.kind === 'commercial' || b.kind === 'retail') ? 0
      : (b.h <= 14 && Math.abs(minX) < 120) ? 1
      : (i % 2 === 0 ? 2 : 3);
    buckets[bi].push(wallGeo);
    roofs.push(roofGeo);
  }
  const styles = ['mall', 'historic', 'residential', 'residential'];
  const tints = [0xd6dce4, 0xdac19c, 0xc9b08e, 0xbba48c];
  buckets.forEach((arr, idx) => {
    if (!arr.length) return;
    const merged = mergeGeometries(arr, false);
    const atlas = makeWindowAtlas(idx + 1, styles[idx]);
    const mat = new THREE.MeshStandardMaterial({
      map: atlas.map, normalMap: wallPBR.normalMap, normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: wallPBR.roughnessMap, roughness: idx === 0 ? 0.35 : 0.68, metalness: idx === 0 ? 0.35 : 0.05,
      emissiveMap: atlas.emMap, emissive: new THREE.Color(0xffb85e), emissiveIntensity: 1.55,
      color: tints[idx],
    });
    scene.add(new THREE.Mesh(merged, mat));
  });
  if (roofs.length) {
    scene.add(new THREE.Mesh(mergeGeometries(roofs, false), new THREE.MeshStandardMaterial({ color: 0x1d222c, roughness: 0.78 })));
  }

  // 2. Separate REAL OSM surfaces: Wet PBR Asphalt (roads) vs PBR Cobblestone (walks/boulevard) + Curbs + Markings + Crossings
  const asph = loadPBR('asphalt', 1, 1);
  const pave = loadPBR('pave', 1, 1);
  const roadGeos = [], curbGeos = [], markGeos = [], walkGeos = [], crossGeos = [], parkGeos = [];
  const mainRoads = [];
  for (const r of osm.roads) {
    roadGeos.push(buildRibbon(r.pts, r.w, 0.024, 0.14));
    if (r.w >= 7.5) {
      markGeos.push(buildRibbon(r.pts, 0.18, 0.032, 0.1));
      curbGeos.push(...buildCurbEdges(r.pts, r.w));
      let totalLen = 0;
      for (let i = 0; i < r.pts.length - 1; i++) totalLen += Math.hypot(r.pts[i+1][0]-r.pts[i][0], r.pts[i+1][1]-r.pts[i][1]);
      if (totalLen > 65) mainRoads.push({ pts: r.pts, len: totalLen, name: r.name });
    }
  }
  if (roadGeos.length) {
    const rMat = new THREE.MeshStandardMaterial({
      map: asph.map, normalMap: asph.normalMap, normalScale: new THREE.Vector2(1.3, 1.3),
      roughnessMap: asph.roughnessMap, roughness: 0.20, metalness: 0.22,
      color: 0x3b424e, transparent: true, opacity: 0.68,
    });
    scene.add(new THREE.Mesh(mergeGeometries(roadGeos, false), rMat));
  }
  if (curbGeos.length) {
    scene.add(new THREE.Mesh(mergeGeometries(curbGeos, false), new THREE.MeshStandardMaterial({ color: 0x625e59, roughness: 0.52 })));
  }
  if (markGeos.length) {
    scene.add(new THREE.Mesh(mergeGeometries(markGeos, false), new THREE.MeshStandardMaterial({ color: 0xe6ebf2, roughness: 0.34, transparent: true, opacity: 0.78 })));
  }
  for (const w of osm.walks) walkGeos.push(buildRibbon(w.pts, w.w, 0.030, 0.24));
  if (walkGeos.length) {
    const wMat = new THREE.MeshStandardMaterial({
      map: pave.map, normalMap: pave.normalMap, normalScale: new THREE.Vector2(1.2, 1.2),
      roughnessMap: pave.roughnessMap, roughness: 0.34, metalness: 0.10,
      color: 0x686460, transparent: true, opacity: 0.84,
    });
    scene.add(new THREE.Mesh(mergeGeometries(walkGeos, false), wMat));
  }
  for (const cr of osm.crossings) crossGeos.push(buildRibbon(cr.pts, cr.w, 0.036, 0.25));
  if (crossGeos.length) {
    const zCan = document.createElement('canvas'); zCan.width = 64; zCan.height = 64;
    const zCtx = zCan.getContext('2d');
    zCtx.fillStyle = 'rgba(0,0,0,0)'; zCtx.fillRect(0, 0, 64, 64);
    zCtx.fillStyle = '#edf1f7'; zCtx.fillRect(0, 0, 32, 64);
    const zTex = new THREE.CanvasTexture(zCan); zTex.wrapS = zTex.wrapT = THREE.RepeatWrapping;
    scene.add(new THREE.Mesh(mergeGeometries(crossGeos, false), new THREE.MeshStandardMaterial({ map: zTex, transparent: true, opacity: 0.86, roughness: 0.3 })));
  }
  for (const pts of osm.parks) {
    if (pts.length < 3) continue;
    const sh = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
    const pg = new THREE.ShapeGeometry(sh); pg.rotateX(-Math.PI / 2); pg.translate(0, 0.016, 0);
    parkGeos.push(pg);
  }
  if (parkGeos.length) {
    scene.add(new THREE.Mesh(mergeGeometries(parkGeos, false), new THREE.MeshStandardMaterial({ color: 0x162618, roughness: 0.86 })));
  }

  // 3. Real junctions with animated traffic lights, bus stops & 4 Arch fountains
  (osm.junctions || []).forEach(([jx, jz], idx) => {
    buildTrafficLight(jx + 7.5, jz + 7.5, idx % 2);
    buildTrafficLight(jx - 7.5, jz - 7.5, (idx + 1) % 2);
  });
  (osm.stops || []).forEach(st => buildBusStop(st.x, st.z, st.yaw));
  (osm.fountains || []).forEach(([fx, fz]) => buildFountain(fx, fz));

  // 4. Real GLB Hero Car + AI Traffic on REAL OSM roads
  const carTemplate = gltf.scene.children[0];
  const hInst = makeCarInstance(carTemplate, 0x16448a, true);
  hero.add(hInst.car);
  heroWheels = hInst.wheels;
  heroFrontWheels = hInst.frontWheels;

  const palette = [0xebeef2, 0x151920, 0x9e1818, 0x2e3b48, 0xd4a428, 0x1e4d3a];
  mainRoads.sort((a, b) => b.len - a.len);
  mainRoads.slice(0, 16).forEach((mr, ri) => {
    const inst = makeCarInstance(carTemplate, palette[ri % palette.length], false);
    scene.add(inst.car);
    traffic.push({
      mesh: inst.car, wheels: inst.wheels, pts: mr.pts, len: mr.len,
      dist: (ri * 37) % mr.len, speed: 8.5 + (ri % 4) * 1.4, dir: ri % 2 === 0 ? 1 : -1,
    });
  });

  document.getElementById('loading').classList.add('hide');
  window.__demoReady = true;
});

function samplePolyline(pts, targetDist) {
  let acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const dx = b[0] - a[0], dz = b[1] - a[1], seg = Math.hypot(dx, dz);
    if (acc + seg >= targetDist || i === pts.length - 2) {
      const u = seg > 0.01 ? Math.max(0, Math.min(1, (targetDist - acc) / seg)) : 0;
      return { x: a[0] + dx * u, z: a[1] + dz * u, yaw: Math.atan2(-dx, -dz) };
    }
    acc += seg;
  }
  return { x: pts[0][0], z: pts[0][1], yaw: 0 };
}

const keys = {};
let camOrbit = 0, speed = 0, steer = 0, autoCruise = true;
window.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) autoCruise = false;
  if (e.code === 'KeyR') { hero.position.set(START_POS.x, 0, START_POS.z); hero.rotation.y = START_POS.yaw; speed = 0; }
});
window.addEventListener('keyup', e => keys[e.code] = false);
let drag = false, lastX = 0;
window.addEventListener('pointerdown', e => { drag = true; lastX = e.clientX; });
window.addEventListener('pointerup', () => drag = false);
window.addEventListener('pointermove', e => { if (drag) { camOrbit -= (e.clientX - lastX) * 0.005; lastX = e.clientX; } });

const mmCtx = document.getElementById('mm').getContext('2d');
function drawMM() {
  mmCtx.fillStyle = '#09101e'; mmCtx.fillRect(0, 0, 160, 160);
  if (!osmData) return;
  mmCtx.save();
  mmCtx.translate(80, 80);
  mmCtx.rotate(hero.rotation.y);
  const sc = 0.52;
  mmCtx.fillStyle = '#1b263b';
  for (const b of osmData.buildings) {
    const p0 = b.pts[0];
    if (Math.abs(p0[0] - hero.position.x) > 170 || Math.abs(p0[1] - hero.position.z) > 170) continue;
    mmCtx.beginPath();
    b.pts.forEach(([x, z], i) => {
      const mx = (x - hero.position.x) * sc, my = (z - hero.position.z) * sc;
      if (i === 0) mmCtx.moveTo(mx, my); else mmCtx.lineTo(mx, my);
    });
    mmCtx.closePath(); mmCtx.fill();
  }
  mmCtx.strokeStyle = '#475c7d'; mmCtx.lineCap = 'round';
  for (const r of osmData.roads) {
    const p0 = r.pts[0];
    if (Math.abs(p0[0] - hero.position.x) > 220 && Math.abs(p0[1] - hero.position.z) > 220) continue;
    mmCtx.lineWidth = Math.max(1.5, r.w * sc * 0.65);
    mmCtx.beginPath();
    r.pts.forEach(([x, z], i) => {
      const mx = (x - hero.position.x) * sc, my = (z - hero.position.z) * sc;
      if (i === 0) mmCtx.moveTo(mx, my); else mmCtx.lineTo(mx, my);
    });
    mmCtx.stroke();
  }
  mmCtx.fillStyle = '#ff5442';
  for (const tr of traffic) {
    const mx = (tr.mesh.position.x - hero.position.x) * sc, my = (tr.mesh.position.z - hero.position.z) * sc;
    if (mx*mx + my*my < 76*76) { mmCtx.beginPath(); mmCtx.arc(mx, my, 2.6, 0, Math.PI*2); mmCtx.fill(); }
  }
  mmCtx.restore();
  mmCtx.fillStyle = '#53b6ff';
  mmCtx.beginPath(); mmCtx.moveTo(80, 71); mmCtx.lineTo(74, 86); mmCtx.lineTo(86, 86); mmCtx.closePath(); mmCtx.fill();
}

const clock = new THREE.Clock();
let frames = 0, fpsAcc = 0, streetAcc = 0;
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  const t = clock.elapsedTime;
  frames++; fpsAcc += dt; streetAcc += dt;
  if (fpsAcc >= 0.5) {
    document.getElementById('fpsBadge').textContent = `513 зданий OSM · ${Math.round(frames / fpsAcc)} FPS`;
    frames = 0; fpsAcc = 0;
  }

  // Traffic lights cycle (12s period)
  const cyc = t % 12;
  for (let i = 0; i < tlRedMeshes.length; i++) {
    const ph = (cyc + tlRedMeshes[i].phase * 6) % 12;
    tlRedMeshes[i].mat.color.setHex(ph < 5.5 ? 0xff2418 : 0x2a0806);
    tlYellowMeshes[i].mat.color.setHex((ph >= 5.5 && ph < 6.5) || ph >= 11.2 ? 0xffb824 : 0x261c04);
    tlGreenMeshes[i].mat.color.setHex(ph >= 6.5 && ph < 11.2 ? 0x1ee870 : 0x062412);
  }
  // Fountain water jets
  for (const fj of fountainJets) {
    const arr = fj.geo.attributes.position.array;
    for (let i = 0; i < fj.n; i++) {
      const life = (t * 1.4 + i / fj.n) % 1;
      const ang = i * 2.399;
      const rad = 0.25 + life * 1.25;
      arr[i * 3] = Math.cos(ang) * rad;
      arr[i * 3 + 1] = 0.65 + (life * 3.8 - life * life * 3.6);
      arr[i * 3 + 2] = Math.sin(ang) * rad;
    }
    fj.geo.attributes.position.needsUpdate = true;
  }

  const maxSp = keys.ShiftLeft || keys.ShiftRight ? 26 : 16;
  if (keys.KeyW || keys.ArrowUp) speed = Math.min(maxSp, speed + dt * 11);
  else if (keys.KeyS || keys.ArrowDown) speed = Math.max(-7, speed - dt * 15);
  else if (autoCruise) speed += (8.8 - speed) * dt * 1.4;
  else speed *= Math.max(0, 1 - dt * 1.8);

  const steerTarget = (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0);
  steer += (steerTarget - steer) * Math.min(1, dt * 8);
  if (Math.abs(speed) > 0.2) {
    hero.rotation.y += steer * dt * 1.85 * (speed >= 0 ? 1 : -1) * Math.min(1, Math.abs(speed) / 4);
  }
  const fx = -Math.sin(hero.rotation.y), fz = -Math.cos(hero.rotation.y);
  const nx = hero.position.x + fx * speed * dt, nz = hero.position.z + fz * speed * dt;
  const hit = bBoxes.some(b => nx > b.minX && nx < b.maxX && nz > b.minZ && nz < b.maxZ);
  if (!hit && Math.abs(nx) < 420 && Math.abs(nz) < 510) {
    hero.position.x = nx; hero.position.z = nz;
  } else {
    speed *= -0.25;
  }
  if (autoCruise && hero.position.z < -160) {
    hero.position.set(START_POS.x, 0, START_POS.z); hero.rotation.y = START_POS.yaw;
  }

  for (const w of heroWheels) w.rotation.x -= speed * dt * 2.8;
  for (const fw of heroFrontWheels) fw.rotation.y = steer * 0.35;

  for (let i = 0; i < followLamps.length; i++) {
    const ahead = (i - 1) * 18;
    followLamps[i].position.set(hero.position.x + fx * ahead, 7.6, hero.position.z + fz * ahead);
  }

  for (const tr of traffic) {
    tr.dist = (tr.dist + tr.dir * tr.speed * dt + tr.len) % tr.len;
    const p = samplePolyline(tr.pts, tr.dist);
    tr.mesh.position.set(p.x, 0, p.z);
    tr.mesh.rotation.y = p.yaw + (tr.dir < 0 ? Math.PI : 0);
    for (const w of tr.wheels) w.rotation.x -= tr.speed * dt * 2.8;
  }

  if (osmData && streetAcc > 0.4) {
    streetAcc = 0;
    let bestName = 'Красная улица', bestD = 1e9;
    for (const r of osmData.roads) {
      if (!r.name) continue;
      for (const [x, z] of r.pts) {
        const d = (x - hero.position.x)**2 + (z - hero.position.z)**2;
        if (d < bestD) { bestD = d; bestName = r.name; }
      }
    }
    document.getElementById('streetName').textContent = bestName;
  }

  const rp = rainGeo.attributes.position.array;
  for (let i = 0; i < rainN; i++) {
    let y = rp[i * 6 + 1] - dt * 18;
    if (y < 0) y = 20;
    rp[i * 6 + 1] = y; rp[i * 6 + 4] = y - 0.62;
  }
  rainGeo.attributes.position.needsUpdate = true;
  rainLines.position.set(hero.position.x, 0, hero.position.z);

  const rx = Math.cos(hero.rotation.y), rz = -Math.sin(hero.rotation.y);
  const sp = sprayGeo.attributes.position.array;
  for (let i = 0; i < sprayN; i++) {
    const side = i % 2 === 0 ? -0.82 : 0.82;
    const life = (t * 3.4 + i * 0.13) % 1;
    const back = 1.85 + life * (1.8 + Math.abs(speed) * 0.16);
    sp[i * 3] = hero.position.x + rx * side - fx * back;
    sp[i * 3 + 1] = Math.abs(speed) > 1.5 ? (0.12 + life * 0.68 - life * life * 0.5) : -5;
    sp[i * 3 + 2] = hero.position.z + rz * side - fz * back;
  }
  sprayGeo.attributes.position.needsUpdate = true;

  const dist = 6.2;
  const cyaw = hero.rotation.y + camOrbit;
  camera.position.set(hero.position.x + Math.sin(cyaw) * dist, 2.2, hero.position.z + Math.cos(cyaw) * dist);
  camera.lookAt(hero.position.x + fx * 14, 1.2, hero.position.z + fz * 14);

  const kmh = Math.round(Math.abs(speed) * 3.6);
  document.getElementById('spVal').textContent = kmh;
  document.getElementById('spBar').style.width = Math.min(100, Math.round(kmh / 90 * 100)) + '%';
  drawMM();
  composer.render();
}
animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});
