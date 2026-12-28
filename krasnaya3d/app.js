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
import { buildDistrictBuildings } from './facades.js';
import { buildKrasnayaStorefronts, buildStreetfrontRetailBays } from './storefronts.js';
import { buildBoulevardAndArch } from './boulevard.js';
import { spawnCityTraffic, spawnParkedCars, samplePolylineOffset } from './vehicles.js';
import { buildBoulevardTreesAndBenches } from './living-street.js';
import { buildNightSkyDome, makeSkyTexture, buildLampHalos, buildStreetMicroDetails } from './atmosphere.js';
import { buildSolnechnyDistrict, spawnRealTrees } from './solnechny-district.js';
import { createAudioSystem, bindTouchControls } from './audio-mobile.js';

const params = new URLSearchParams(location.search);
const DISTRICT = params.get('district') === 'solnechny' ? 'solnechny' : 'krasnaya';
const IS_PARK = DISTRICT === 'solnechny';

document.getElementById(IS_PARK ? 'tabSolnechny' : 'tabKrasnaya')?.classList.add('active');
if (IS_PARK) {
  document.getElementById('districtTitle').textContent = 'Краснодар 1:1 · Солнечный остров';
  document.getElementById('streetName').textContent = 'Подвесной мост · Парк «Солнечный остров»';
}

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = IS_PARK ? 1.02 : 0.92;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const TIME_MODES = ['day', 'sunset', 'night'];
const TIME_LABELS = { day: 'T · День', sunset: 'T · Закат', night: 'T · Ночь' };
const paramTime = params.get('time');
let timeMode = TIME_MODES.includes(paramTime) ? paramTime : (IS_PARK ? 'sunset' : 'night');
const skyTextures = { day: null, sunset: null, night: null };

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x071022);
scene.fog = new THREE.FogExp2(0x0b1529, 0.0042);
const skyDome = buildNightSkyDome(scene, timeMode);
skyTextures[timeMode] = skyDome.material.map;

const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.15, 420);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), IS_PARK ? 0.22 : 0.36, 0.44, 0.88);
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

const hemiLight = new THREE.HemisphereLight(0x486ba8, 0x1a1510, 0.65);
scene.add(hemiLight);
const moon = new THREE.DirectionalLight(0xffd6a6, 0.85);
moon.position.set(45, 72, 55);
moon.castShadow = true;
moon.shadow.mapSize.set(1024, 1024);
moon.shadow.camera.near = 10;
moon.shadow.camera.far = 260;
moon.shadow.camera.left = -95; moon.shadow.camera.right = 95;
moon.shadow.camera.top = 95; moon.shadow.camera.bottom = -95;
moon.shadow.bias = -0.0005;
scene.add(moon);
scene.add(moon.target);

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

// Global wet planar reflector under Krasnaya (Solnechny uses real Three.js Water shader!)
if (!IS_PARK) {
  const reflector = new Reflector(new THREE.PlaneGeometry(960, 1780), {
    clipBias: 0.004,
    textureWidth: Math.min(window.innerWidth, 1024),
    textureHeight: Math.min(window.innerHeight, 1024),
    color: 0x5c6a80,
  });
  reflector.rotation.x = -Math.PI / 2;
  reflector.position.y = 0.0;
  scene.add(reflector);
}

// Subtle dark earth/urban base below roads and sidewalks (Krasnaya only; Solnechny has river channel + island ground)
if (!IS_PARK) {
  const baseGround = new THREE.Mesh(
    new THREE.PlaneGeometry(1000, 1820),
    new THREE.MeshStandardMaterial({ color: 0x161a20, roughness: 0.88, metalness: 0.05, transparent: true, opacity: 0.88 })
  );
  baseGround.rotation.x = -Math.PI / 2;
  baseGround.position.y = 0.006;
  scene.add(baseGround);
}

const wallPBR = loadPBR('wall', 1, 1);
const pavePBR = loadPBR('pave', 1, 1);
const asphPBR = loadPBR('asphalt', 1, 1);

// Festive lights along Krasnaya boulevard
const poleMat = new THREE.MeshStandardMaterial({ color: 0x222830, metalness: 0.78, roughness: 0.30 });
const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe4a8 });
if (!IS_PARK) {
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
      [-7.6, 7.6].forEach(lat => {
        const tx = cx + lat * axCos, tz = cz + lat * axSin;
        for (let b = 0; b < 5; b++) {
          const ang = b * (Math.PI * 2 / 5) + s * 0.1;
          const len = 1.8 + (b % 2) * 0.4;
          for (let t = 0.2; t <= 1.0; t += 0.22) {
            garlandPts.push(tx + Math.cos(ang) * len * 0.7 * t, 2.5 + len * 0.8 * t, tz + Math.sin(ang) * len * 0.7 * t);
          }
        }
      });
    }
  }
  const gGeo = new THREE.BufferGeometry();
  gGeo.setAttribute('position', new THREE.Float32BufferAttribute(garlandPts, 3));
  scene.add(new THREE.Points(gGeo, new THREE.PointsMaterial({ color: 0xffd27a, size: 0.24, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false })));
}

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
  const pl = new THREE.PointLight(0xffb454, IS_PARK ? 6 : 24, 34, 1.6);
  pl.position.set(0, 7.6, 0);
  scene.add(pl);
  followLamps.push(pl);
}

// Traffic light lenses to animate
const tlRedMeshes = [], tlYellowMeshes = [], tlGreenMeshes = [];
let fountainJets = [];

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

let osmData = null;
const hero = new THREE.Group();
// On Solnechny Island: car is parked before the bridge (Tramvaynaya), player starts on foot strolling across the bridge!
const START_POS = IS_PARK
  ? { x: -14.2, z: -120.0, yaw: 3.347 }
  : { x: 18.0, z: 36.0, yaw: -0.23 };
hero.position.set(START_POS.x, 0, START_POS.z);
hero.rotation.y = START_POS.yaw;
scene.add(hero);
let heroWheels = [], heroFrontWheels = [];
let traffic = [];
let bBoxes = [];
let ferrisRotor = null;
let ferrisCabins = [];
let parkWater = null;
let parkStream = null;
let parkActors = null;
let onFoot = IS_PARK;

const PARK_TELEPORTS = [
  { x: 8.2,   z: -2.0,   yaw: 3.14,  name: 'Вход · Веранда и главная аллея' },
  { x: -8.6,  z: -94.0,  yaw: 3.35,  name: 'Мост через Старую Кубань' },
  { x: 24.0,  z: 74.0,   yaw: 3.30,  name: 'Аллея · Парковый паровозик' },
  { x: -34.0, z: 112.0,  yaw: 2.65,  name: 'Колесо обозрения и аттракционы' },
  { x: -78.0, z: 252.0,  yaw: 2.85,  name: 'Сафари-парк · Зоопарк' },
];
function teleportPark(idx) {
  const tp = PARK_TELEPORTS[idx];
  if (!tp || !IS_PARK) return;
  onFoot = true;
  walker.x = tp.x; walker.z = tp.z; walker.yaw = tp.yaw;
  speed = 0; camOrbit = 0;
  document.getElementById('streetName').textContent = tp.name;
  const btn = document.getElementById('modeBtn');
  if (btn) btn.textContent = 'E · В машину';
  if (parkStream) parkStream.update(walker.x, walker.z);
}
if (IS_PARK) {
  const bar = document.getElementById('tpBar');
  bar?.classList.add('show');
  bar?.querySelectorAll('button[data-tp]').forEach(b =>
    b.addEventListener('click', () => teleportPark(Number(b.dataset.tp)))
  );
}
// Start right on the island entrance plaza looking down the detailed park (Veranda, Fountain, Alley, Ferris Wheel!)
const walker = IS_PARK
  ? { x: 8.2, z: -2.0, yaw: 3.14 }
  : { x: START_POS.x, z: START_POS.z, yaw: START_POS.yaw };
if (IS_PARK) {
  const btn = document.getElementById('modeBtn');
  if (btn) btn.textContent = 'E · В машину';
}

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

const DATA_URL = IS_PARK ? './assets/solnechny-real-osm.json' : './assets/krasnaya-real-osm.json';

Promise.all([
  fetch(DATA_URL).then(r => r.json()),
  new Promise((res, rej) => gltfLoader.load('./assets/ferrari.glb', res, undefined, rej)),
]).then(([osm, gltf]) => {
  osmData = osm;

  if (IS_PARK) {
    const res = buildSolnechnyDistrict(scene, osm, wallPBR, asphPBR, pavePBR, gltfLoader);
    bBoxes = res.bBoxes;
    fountainJets = res.animated.fountainJets;
    ferrisRotor = res.animated.ferrisWheel;
    ferrisCabins = res.animated.ferrisCabins || [];
    parkWater = res.animated.water;
    parkStream = res.animated.parkStream || null;
    parkActors = res.animated.parkActors || null;
    applyTimeOfDay(timeMode);
  } else {
    // 1. Detailed REAL OSM buildings + real Krasnaya storefronts & retail bays
    bBoxes = buildDistrictBuildings(scene, osm.buildings, wallPBR);
    buildKrasnayaStorefronts(scene, osm.storefronts);
    buildStreetfrontRetailBays(scene, osm.buildings, osm.storefronts);

    // 2. Separate REAL OSM surfaces
    const asph = asphPBR;
    const pave = pavePBR;
    const roadGeos = [], curbGeos = [], markGeos = [], walkGeos = [], crossGeos = [], parkGeos = [];
    for (const r of osm.roads) {
      roadGeos.push(buildRibbon(r.pts, r.w, 0.024, 0.14));
      if (r.w >= 7.5) {
        markGeos.push(buildRibbon(r.pts, 0.18, 0.032, 0.1));
        curbGeos.push(...buildCurbEdges(r.pts, r.w));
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

    (osm.junctions || []).forEach(([jx, jz], idx) => {
      buildTrafficLight(jx + 7.5, jz + 7.5, idx % 2);
      buildTrafficLight(jx - 7.5, jz - 7.5, (idx + 1) % 2);
    });
    (osm.stops || []).forEach(st => buildBusStop(st.x, st.z, st.yaw));
    fountainJets = buildBoulevardAndArch(scene, wallPBR, pavePBR, osm.fountains || []);
    buildLampHalos(scene);
    buildStreetMicroDetails(scene, osm.crossings || [], osm.junctions || [], {
      red: tlRedMeshes, yellow: tlYellowMeshes, green: tlGreenMeshes,
    });
    traffic = spawnCityTraffic(scene, osm.roads);
    spawnParkedCars(scene, osm.roads, osm.junctions, osm.crossings);
    buildBoulevardTreesAndBenches(scene, osm.parks);
    // Real Poly Haven CC0 3D trees flanking Alexandrovsky Boulevard
    const blvdTrees = [];
    const axC = Math.cos(0.23), axS = Math.sin(0.23);
    for (let s = -220; s <= 220; s += 26) {
      if (Math.abs(s) < 22) continue;
      blvdTrees.push([-s * axS - 10.2 * axC, s * axC - 10.2 * axS, 0.88]);
      blvdTrees.push([-s * axS + 10.2 * axC, s * axC + 10.2 * axS, 0.88]);
    }
    spawnRealTrees(scene, gltfLoader, blvdTrees).catch(() => {});
  }

  // Hero GLB Car
  const carTemplate = gltf.scene.children[0];
  const hInst = makeCarInstance(carTemplate, 0x16448a, true);
  hero.add(hInst.car);
  heroWheels = hInst.wheels;
  heroFrontWheels = hInst.frontWheels;

  document.getElementById('loading').classList.add('hide');
  window.__demoReady = true;
});

function toggleWalkMode() {
  autoCruise = false;
  if (!onFoot) {
    onFoot = true;
    const rx = Math.cos(hero.rotation.y), rz = -Math.sin(hero.rotation.y);
    walker.x = hero.position.x - rx * 2.2;
    walker.z = hero.position.z - rz * 2.2;
    walker.yaw = hero.rotation.y;
    speed = 0;
  } else {
    onFoot = false;
  }
  const btn = document.getElementById('modeBtn');
  if (btn) btn.textContent = onFoot ? 'E · В машину' : 'E · Пешком';
}
document.getElementById('modeBtn')?.addEventListener('click', toggleWalkMode);

function applyTimeOfDay(mode) {
  timeMode = mode;
  if (!skyTextures[mode]) skyTextures[mode] = makeSkyTexture(mode);
  skyDome.material.map = skyTextures[mode];
  skyDome.material.needsUpdate = true;

  if (mode === 'day') {
    scene.fog.color.setHex(0xa8c8e8);
    scene.fog.density = 0.0016;
    hemiLight.color.setHex(0xb8dcff); hemiLight.groundColor.setHex(0x4c5844); hemiLight.intensity = 1.25;
    moon.color.setHex(0xfff6e4); moon.intensity = 2.15;
    renderer.toneMappingExposure = 1.04;
    bloom.strength = 0.08;
    rainLines.visible = false;
  } else if (mode === 'sunset') {
    scene.fog.color.setHex(0x523b44);
    scene.fog.density = 0.0024;
    hemiLight.color.setHex(0xffb484); hemiLight.groundColor.setHex(0x2e2624); hemiLight.intensity = 0.92;
    moon.color.setHex(0xffb468); moon.intensity = 1.65;
    renderer.toneMappingExposure = 1.02;
    bloom.strength = 0.22;
    rainLines.visible = false;
  } else {
    scene.fog.color.setHex(0x0b1529);
    scene.fog.density = 0.0042;
    hemiLight.color.setHex(0x2e4c88); hemiLight.groundColor.setHex(0x16100a); hemiLight.intensity = 0.48;
    moon.color.setHex(0x88a8e6); moon.intensity = 0.48;
    renderer.toneMappingExposure = 0.92;
    bloom.strength = IS_PARK ? 0.22 : 0.36;
    rainLines.visible = true;
  }
  if (parkWater) {
    parkWater.material.uniforms['waterColor'].value.setHex(mode === 'day' ? 0x164a6c : mode === 'sunset' ? 0x162a3e : 0x0b2236);
    parkWater.material.uniforms['sunColor'].value.setHex(mode === 'day' ? 0xffffff : mode === 'sunset' ? 0xffb86c : 0x88a8d8);
  }
  if (parkStream) parkStream.setTimeMode(mode);
  const tBtn = document.getElementById('timeBtn');
  if (tBtn) tBtn.textContent = TIME_LABELS[mode];
}
document.getElementById('timeBtn')?.addEventListener('click', () => {
  applyTimeOfDay(TIME_MODES[(TIME_MODES.indexOf(timeMode) + 1) % TIME_MODES.length]);
});
applyTimeOfDay(timeMode);

const keys = {};
const audioSys = createAudioSystem();
bindTouchControls(keys);
document.getElementById('muteBtn')?.addEventListener('click', () => {
  const m = audioSys.toggleMute();
  const el = document.getElementById('muteBtn');
  if (el) el.textContent = m ? 'M · Без звука' : 'M · Звук';
});
let camOrbit = 0, speed = 0, steer = 0, autoCruise = true;
window.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) autoCruise = false;
  if (e.code === 'KeyE') toggleWalkMode();
  if (e.code === 'KeyM') {
    const m = audioSys.toggleMute();
    const el = document.getElementById('muteBtn');
    if (el) el.textContent = m ? 'M · Без звука' : 'M · Звук';
  }
  if (e.code === 'KeyT') applyTimeOfDay(TIME_MODES[(TIME_MODES.indexOf(timeMode) + 1) % TIME_MODES.length]);
  if (IS_PARK && e.code.startsWith('Digit')) {
    const n = Number(e.code.slice(5)) - 1;
    if (n >= 0 && n < PARK_TELEPORTS.length) teleportPark(n);
  }
  if (e.code === 'KeyR') {
    onFoot = false;
    const btn = document.getElementById('modeBtn');
    if (btn) btn.textContent = 'E · Пешком';
    hero.position.set(START_POS.x, 0, START_POS.z); hero.rotation.y = START_POS.yaw; speed = 0;
  }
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
    const label = IS_PARK && parkStream
      ? `${parkStream.resident.size} мешей парка · ${Math.round(frames / fpsAcc)} FPS`
      : `${osmData ? osmData.buildings.length : 933} зданий OSM · ${Math.round(frames / fpsAcc)} FPS`;
    document.getElementById('fpsBadge').textContent = label;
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

  if (ferrisRotor) {
    ferrisRotor.rotation.z += dt * 0.14;
    for (const c of ferrisCabins) c.rotation.z = -ferrisRotor.rotation.z;
  }
  if (parkWater) parkWater.material.uniforms['time'].value += dt * 0.45;
  if (parkActors) parkActors.update(dt, t);
  audioSys.update(dt, { onFoot, speed, isPark: IS_PARK, timeMode });

  let fx = -Math.sin(hero.rotation.y), fz = -Math.cos(hero.rotation.y);
  let activeX = hero.position.x, activeZ = hero.position.z, activeYaw = hero.rotation.y;

  if (onFoot) {
    const turn = (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0);
    walker.yaw += turn * dt * 2.1;
    const walkSp = (keys.ShiftLeft || keys.ShiftRight ? 4.2 : 2.1);
    const move = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    fx = -Math.sin(walker.yaw); fz = -Math.cos(walker.yaw);
    const nx = walker.x + fx * move * walkSp * dt, nz = walker.z + fz * move * walkSp * dt;
    const hit = bBoxes.some(b => nx > b.minX && nx < b.maxX && nz > b.minZ && nz < b.maxZ);
    if (!hit && Math.abs(nx) < 6200 && Math.abs(nz) < 4600) { walker.x = nx; walker.z = nz; }
    speed = move * walkSp;
    activeX = walker.x; activeZ = walker.z; activeYaw = walker.yaw;
  } else {
    const maxSp = keys.ShiftLeft || keys.ShiftRight ? 26 : 16;
    if (keys.KeyW || keys.ArrowUp) speed = Math.min(maxSp, speed + dt * 11);
    else if (keys.KeyS || keys.ArrowDown) speed = Math.max(-7, speed - dt * 15);
    else if (autoCruise) speed += ((IS_PARK ? 6.2 : 8.8) - speed) * dt * 1.4;
    else speed *= Math.max(0, 1 - dt * 1.8);

    const steerTarget = (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0);
    steer += (steerTarget - steer) * Math.min(1, dt * 8);
    if (Math.abs(speed) > 0.2) {
      hero.rotation.y += steer * dt * 1.85 * (speed >= 0 ? 1 : -1) * Math.min(1, Math.abs(speed) / 4);
    }
    fx = -Math.sin(hero.rotation.y); fz = -Math.cos(hero.rotation.y);
    const nx = hero.position.x + fx * speed * dt, nz = hero.position.z + fz * speed * dt;
    const hit = bBoxes.some(b => nx > b.minX && nx < b.maxX && nz > b.minZ && nz < b.maxZ);
    if (!hit && Math.abs(nx) < 6200 && Math.abs(nz) < 4600) {
      hero.position.x = nx; hero.position.z = nz;
    } else {
      speed *= -0.25;
    }
    if (autoCruise && ((!IS_PARK && hero.position.z < -160) || (IS_PARK && hero.position.z > 20))) {
      hero.position.set(START_POS.x, 0, START_POS.z); hero.rotation.y = START_POS.yaw;
    }
    for (const w of heroWheels) w.rotation.x -= speed * dt * 2.8;
    for (const fw of heroFrontWheels) fw.rotation.y = steer * 0.35;
    activeX = hero.position.x; activeZ = hero.position.z; activeYaw = hero.rotation.y;
  }

  for (let i = 0; i < followLamps.length; i++) {
    const ahead = (i - 1) * 18;
    followLamps[i].position.set(activeX + fx * ahead, 7.6, activeZ + fz * ahead);
  }
  moon.position.set(activeX + 45, 72, activeZ + 55);
  moon.target.position.set(activeX, 0, activeZ);
  if (parkStream) parkStream.update(activeX, activeZ);

  for (const tr of traffic) {
    tr.dist = (tr.dist + tr.dir * tr.speed * dt + tr.len) % tr.len;
    const p = samplePolylineOffset(tr.pts, tr.dist, tr.laneOff || 0);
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

  if (onFoot) {
    const cyaw = activeYaw + camOrbit;
    const bob = Math.abs(speed) > 0.2 ? Math.sin(t * 9) * 0.05 : 0;
    const baseEye = (IS_PARK && activeZ > -115 && activeZ < -16 && Math.abs(activeX) < 16) ? 2.15 : 1.72;
    camera.position.set(activeX, baseEye + bob, activeZ);
    camera.lookAt(activeX - Math.sin(cyaw) * 14, baseEye - 0.10, activeZ - Math.cos(cyaw) * 14);
  } else {
    const dist = 6.2;
    const cyaw = activeYaw + camOrbit;
    camera.position.set(activeX + Math.sin(cyaw) * dist, 2.2, activeZ + Math.cos(cyaw) * dist);
    camera.lookAt(activeX + fx * 14, 1.2, activeZ + fz * 14);
  }

  const kmh = Math.round(Math.abs(speed) * 3.6);
  document.getElementById('spVal').textContent = kmh;
  document.getElementById('spBar').style.width = Math.min(100, Math.round(kmh / 90 * 100)) + '%';
  drawMM();
  skyDome.position.set(activeX, 0, activeZ);
  skyDome.rotation.y += dt * 0.0025;
  composer.render();
}
animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});
