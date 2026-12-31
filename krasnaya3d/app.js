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
import { buildDistrictBuildings } from './facades.js?v=228';
import { buildKrasnayaStorefronts, buildStreetfrontRetailBays } from './storefronts.js?v=228';
import { buildBoulevardAndArch } from './boulevard.js?v=228';
import { spawnCityTraffic, spawnParkedCars, samplePolylineOffset } from './vehicles.js?v=228';
import { buildBoulevardTreesAndBenches } from './living-street.js?v=228';
import { buildNightSkyDome, makeSkyTexture, buildLampHalos, buildStreetMicroDetails } from './atmosphere.js?v=228';
import { buildSolnechnyDistrict, spawnRealTrees } from './solnechny-district.js?v=228';
import { buildKrasnodarLandmarks } from './landmarks.js?v=228';
import { buildStavropolskayaCmrDistrict } from './districts/stavropolskaya-cmr.js?v=228';
import { buildStavropolskayaKubsuVishnyakiDistrict } from './districts/stavropolskaya-kubsu-vishnyaki.js?v=228';
import { buildCenterK1KrasnayaDistrict } from './districts/center-k1-krasnaya.js?v=228';
import { buildKrasnayaCenterDistrict } from './districts/krasnaya-center.js?v=228';
import { buildParkGalitskogoDistrict } from './districts/park-galitskogo.js?v=228';
import { buildChistyakovskayaSevernayaDistrict } from './districts/chistyakovskaya-severnaya.js?v=228';
import { buildKubanEmbankmentDistrict } from './districts/kuban-embankment.js?v=228';
import { buildKubanskayaStartDistrict } from './districts/kubanskaya-start.js?v=228';
import { buildYumrSbsExpansionDistricts } from './districts/yumr-sbs-expansion.js?v=228';
import { CityLifeManager } from './city-life.js?v=228';
import { ParkStreamLoader } from './park-stream-loader.js?v=228';
import { CityStreamerV3 } from './city-streamer.js?v=228';
import { createAudioSystem, bindTouchControls } from './audio-mobile.js?v=228';
import {
  PARK_TO_WORLD_Z,
  KRASNAYA_PARK_X,
  KRASNAYA_PARK_Z,
  KRASNAYA_WORLD_X,
  KRASNAYA_WORLD_Z,
  KRASNAYA_HERO_INNER,
} from './elevation.js?v=228';
import { CITY_TELEPORTS, createCityMapOverlay } from './city-map.js?v=228';
import { GpsNavigator } from './gps-nav.js?v=228';
import { MissionManager } from './missions.js?v=228';
import { FastSSAOPass } from './ssao-pass.js?v=228';
import { createCarHeadlightRig, updateLivingWorldFX, setLivingWaterTimeMode } from './living-fx.js?v=228';
import { GarageAndQuestManager, loadPlayableGlbCar, EXHAUST_MODES } from './garage.js?v=228';
import { PhotoModeManager, PHOTO_SAFARI_SPOTS } from './photo-mode.js?v=228';
import { StreetRaceManager, STREET_RACES } from './street-races.js?v=228';
import {
  GtaAtmospherePass, TireSkidmarkPool, ExhaustNitroRig, WeatherController, WEATHER_LABELS,
  UnderglowNeonRig, NitroAndStatsManager, CrashSparkPool, DriftSmokePool, CelestialDisc,
  SkyCloudLayer, AchievementManager, ACHIEVEMENTS, RainRipplePool, FireworkShowPool,
} from './gta-fx.js?v=228';
import { WantedChaseManager } from './wanted-system.js?v=228';
import { KrasnodarRadio, RADIO_STATIONS } from './radio-system.js?v=228';
import { OpenWorldActivitiesManager, PIT_STOPS } from './open-world-activities.js?v=228';
import { ImpromptuDuelManager } from './street-duels.js?v=228';
import { StoryContractManager, STORY_CONTRACTS } from './story-contracts.js?v=228';
import { SupercarConvoyManager } from './convoy.js?v=228';
import { TimeTrialManager, TIME_TRIALS } from './time-trials.js?v=228';

const params = new URLSearchParams(location.search);
const INITIAL_DISTRICT = params.get('district') === 'krasnaya' ? 'krasnaya' : 'solnechny';
const INITIAL_PLACE = params.get('place');
const START_AT_KRASNAYA = INITIAL_DISTRICT === 'krasnaya' && !INITIAL_PLACE;

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = START_AT_KRASNAYA ? 0.92 : 1.02;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const TIME_MODES = ['day', 'sunset', 'night', 'dawn'];
const TIME_LABELS = { day: 'T · День', sunset: 'T · Закат', night: 'T · Ночь', dawn: 'T · Рассвет' };
const paramTime = params.get('time');
let timeMode = TIME_MODES.includes(paramTime) ? paramTime : (START_AT_KRASNAYA ? 'night' : 'sunset');
const skyTextures = { day: null, sunset: null, night: null };

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x071022);
scene.fog = new THREE.FogExp2(0x0b1529, 0.0022);

// Unified world root with Floating Origin (snapped in 512m steps to eliminate float32 jitter across 54 km^2)
const worldRoot = new THREE.Group();
scene.add(worldRoot);
let originX = 0;
let originZ = 0;

function rebaseOriginIfNeeded(wx, wz, force = false) {
  if (force || Math.abs(wx - originX) > 480 || Math.abs(wz - originZ) > 480) {
    originX = Math.round(wx / 512) * 512;
    originZ = Math.round(wz / 512) * 512;
    worldRoot.position.set(-originX, 0, -originZ);
  }
}

const skyDome = buildNightSkyDome(scene, timeMode);
skyTextures[timeMode] = skyDome.material.map;
const meteorMat = new THREE.MeshBasicMaterial({
  color: 0xd8f8ff, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false,
});
const nightMeteor = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 2.2, 76, 6), meteorMat);
nightMeteor.rotation.set(0.45, 0.3, 1.18);
nightMeteor.visible = false;
scene.add(nightMeteor);

const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.15, 2600);

const pr = renderer.getPixelRatio();
const rtW = Math.floor(window.innerWidth * pr);
const rtH = Math.floor(window.innerHeight * pr);
const makeDepthTex = () => {
  const dt = new THREE.DepthTexture(rtW, rtH);
  dt.format = THREE.DepthFormat;
  dt.type = THREE.UnsignedIntType;
  return dt;
};
const composerRT = new THREE.WebGLRenderTarget(rtW, rtH, {
  type: THREE.HalfFloatType,
  depthBuffer: true,
  samples: 0,
});
const composer = new EffectComposer(renderer, composerRT);
// Give each ping-pong renderTarget its OWN independent DepthTexture (zero WebGL2 feedback loop on every frame!)
composer.renderTarget1.depthTexture = makeDepthTex();
composer.renderTarget2.depthTexture = makeDepthTex();
composer.addPass(new RenderPass(scene, camera));
const ssaoPass = new FastSSAOPass(camera, rtW, rtH);
composer.addPass(ssaoPass);
const bloom = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  START_AT_KRASNAYA ? 0.36 : 0.22,
  0.44,
  0.88
);
composer.addPass(bloom);
const gtaPass = new GtaAtmospherePass();
composer.addPass(gtaPass);
composer.addPass(new OutputPass());

// Dynamic PMREM sky environments per time-of-day (eliminates fake night-city purple glare in daytime!)
const pmrem = new THREE.PMREMGenerator(renderer);
const envMaps = { day: null, sunset: null, night: null };

function buildSkyEnvMap(mode) {
  const envScene = new THREE.Scene();
  const skyTex = makeSkyTexture(mode);
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(40, 24, 16),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide })
  );
  envScene.add(dome);
  // Bright physical sun disc in the PMREM map so glass, Ferrari paint & wet asphalt catch real specular sunlight!
  const sunCol = mode === 'day' ? 0xfff6dc : 0xffb268;
  const sunMesh = new THREE.Mesh(
    new THREE.SphereGeometry(3.2, 12, 12),
    new THREE.MeshBasicMaterial({ color: sunCol })
  );
  sunMesh.position.set(22, mode === 'day' ? 28 : 10, 24);
  envScene.add(sunMesh);
  // Warm ground bounce hemisphere
  const groundBounce = new THREE.Mesh(
    new THREE.SphereGeometry(39, 16, 8, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5),
    new THREE.MeshBasicMaterial({ color: mode === 'day' ? 0x5c5b50 : 0x3b2c26, side: THREE.BackSide })
  );
  envScene.add(groundBounce);
  const rt = pmrem.fromScene(envScene, 0.035);
  skyTex.dispose();
  return rt.texture;
}

envMaps.day = buildSkyEnvMap('day');
envMaps.sunset = buildSkyEnvMap('sunset');
scene.environment = envMaps[timeMode] || envMaps.day;
scene.environmentIntensity = timeMode === 'night' ? 0.30 : timeMode === 'sunset' ? 0.52 : 0.62;

new RGBELoader().load('./assets/night_city.hdr', hdr => {
  envMaps.night = pmrem.fromEquirectangular(hdr).texture;
  if (timeMode === 'night') {
    scene.environment = envMaps.night;
    scene.environmentIntensity = 0.30;
  }
  hdr.dispose();
  pmrem.dispose();
});

const hemiLight = new THREE.HemisphereLight(0x486ba8, 0x1a1510, 0.65);
scene.add(hemiLight);
const moon = new THREE.DirectionalLight(0xffd6a6, 0.85);
moon.position.set(45, 72, 55);
moon.castShadow = true;
moon.shadow.mapSize.set(2048, 2048);
moon.shadow.camera.near = 10;
moon.shadow.camera.far = 260;
moon.shadow.camera.left = -70; moon.shadow.camera.right = 70;
moon.shadow.camera.top = 70; moon.shadow.camera.bottom = -70;
moon.shadow.bias = -0.0003;
moon.shadow.normalBias = 0.03;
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

const wallPBR = loadPBR('wall', 1, 1);
const pavePBR = loadPBR('pave', 1, 1);
const asphPBR = loadPBR('asphalt', 1, 1);

const poleMat = new THREE.MeshStandardMaterial({ color: 0x222830, metalness: 0.78, roughness: 0.30 });
const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe4a8 });

// Rain + tire spray (render-relative in scene)
const rainN = 2200, rainPos = new Float32Array(rainN * 6);
for (let i = 0; i < rainN; i++) {
  const x = (Math.random() - .5) * 48, y = Math.random() * 20, z = (Math.random() - .5) * 60;
  rainPos.set([x, y, z, x - 0.07, y - 0.62, z], i * 6);
}
const rainGeo = new THREE.BufferGeometry();
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rainLines = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0x9ab4d8, transparent: true, opacity: 0.28 }));
scene.add(rainLines);

const sprayN = 90, sprayGeo = new THREE.BufferGeometry(), sprayPos = new Float32Array(sprayN * 3);
sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3));
const spraySpriteCanvas = document.createElement('canvas');
spraySpriteCanvas.width = 64; spraySpriteCanvas.height = 64;
const spCtx = spraySpriteCanvas.getContext('2d');
const spGrad = spCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
spGrad.addColorStop(0, 'rgba(220,234,248,0.65)');
spGrad.addColorStop(0.5, 'rgba(195,214,235,0.22)');
spGrad.addColorStop(1, 'rgba(180,200,224,0)');
spCtx.fillStyle = spGrad;
spCtx.fillRect(0, 0, 64, 64);
const sprayPoints = new THREE.Points(sprayGeo, new THREE.PointsMaterial({
  color: 0xd6e4f2, map: new THREE.CanvasTexture(spraySpriteCanvas), size: 0.42, transparent: true, opacity: 0.22, depthWrite: false,
}));
worldRoot.add(sprayPoints);

const followLamps = [];
for (let i = 0; i < 6; i++) {
  const pl = new THREE.PointLight(0xffdca8, 8, 24, 2.2);
  pl.position.set(0, 7.6, 0);
  scene.add(pl);
  followLamps.push(pl);
}

const tlRedMeshes = [], tlYellowMeshes = [], tlGreenMeshes = [];
let fountainJets = [];

function buildTrafficLight(parent, x, z, phase) {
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
  parent.add(g);
}

function buildBusStop(parent, x, z, yaw) {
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
  parent.add(g);
}

// World state
let parkOsmData = null;
let krasnayaOsmData = null;
let krasnayaGroup = null;
let krasnayaReflector = null;
let krasnayaLoadPromise = null;
let parkBBoxes = [];
let krasnayaBBoxes = [];
let traffic = [];
let krasnayaParked = [];
let ferrisRotor = null;
let ferrisCabins = [];
let parkWater = null;
let parkActors = null;
let cityLandmarks = null;
let stavropolskayaCmr = null;
let stavropolskayaKubsu = null;
let centerK1Krasnaya = null;
let krasnayaCenter = null;
let parkGalitskogo = null;
let chistyakovskayaSevernaya = null;
let kubanEmbankment = null;
let kubanskayaStart = null;
let yumrSbsExpansion = null;
let cityLife = null;
let elevation = null;

// CityTile v3 Web Worker streamer (8 Krasnodar PBR styles + 3-level LOD + 2.5km LOD2 skyline)
const cityV3 = new CityStreamerV3(worldRoot, wallPBR, asphPBR, pavePBR, {
  offsetX: 0,
  offsetZ: PARK_TO_WORLD_Z,
  loadRadius: 520,
  lod0Radius: 310,
  workerCount: 2,
});

// Exact center-point CTY3 safety check (worker already clears full road widths; avoids killing sidewalk lamps/signs!)
cityV3.isBlockedGroundWorld = (wx, wz) => {
  const cell = parkStream.sampleCityCellWorld(wx, wz);
  return cell === 3 || cell === 4 || cell === 5 || cell === 9;
};

// Unified streamer: Solnechny Island (905 MSH + 322 PCP1) + CTY3 seamless terrain + outer city fallback
const parkStream = new ParkStreamLoader(worldRoot, wallPBR, {
  offsetX: 0,
  offsetZ: PARK_TO_WORLD_Z,
  radius: 290,
  cityRadius: 780,
  concurrency: 10,
  excludeBox: KRASNAYA_HERO_INNER,
  isCoveredByV3: (px, pz) => cityV3.coversParkPoint(px, pz),
});

// Hero car & walker state (world coordinates)
const PARK_BRIDGE = { x0: -11.9, z0: -112.8, x1: 7.9, z1: -17.9 };
const hero = new THREE.Group();
hero.rotation.order = 'YXZ';
hero.position.set(-14.2, 0, -120.0);
hero.rotation.y = 3.347;
worldRoot.add(hero);

// Inner chassis pivot for physical suspension roll, squat/dive pitch & visual drift slip angle!
const heroBodyPivot = new THREE.Group();
heroBodyPivot.rotation.order = 'YXZ';
hero.add(heroBodyPivot);
const heroHeadlights = createCarHeadlightRig(hero);
const exhaustNitro = new ExhaustNitroRig(heroBodyPivot);
const underglowNeon = new UnderglowNeonRig(heroBodyPivot);
// Glowing hot carbon-ceramic brake discs inside all 4 wheel arches during high-speed hard braking!
const brakeHeatMat = new THREE.MeshBasicMaterial({
  color: 0xff4218, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
});
const brakeHeatDiscs = [];
for (const [bx, bz] of [[-0.86, -1.32], [0.86, -1.32], [-0.88, 1.38], [0.88, 1.38]]) {
  const bd = new THREE.Mesh(new THREE.RingGeometry(0.11, 0.24, 14), brakeHeatMat);
  bd.rotation.y = Math.PI * 0.5;
  bd.position.set(bx, 0.34, bz);
  heroBodyPivot.add(bd);
  brakeHeatDiscs.push(bd);
}
let brakeHeat = 0;

// Dedicated Studio 2-Point Showroom Lighting Rig (ONLY active while Garage Turntable is open!)
const garageKeyLight = new THREE.PointLight(0xfff0d6, 0, 16, 1.5);
const garageRimLight = new THREE.PointLight(0x52dcff, 0, 16, 1.5);
scene.add(garageKeyLight, garageRimLight);
const cockpitDashLight = new THREE.PointLight(0x3a88c0, 0, 1.4, 2.2);
cockpitDashLight.position.set(-0.34, 0.88, -0.42);
heroBodyPivot.add(cockpitDashLight);

// Live Customizable Russian GOST 123 RUS License Plate mounted on rear bumper of every Garage Supercar!
const PLATE_STORAGE_KEY = 'krasnodar3d_plate_v1';
const PLATE_REGIONS = ['123', '93', '23', '193'];
let customPlateText = 'К 123 МД';
let customPlateRegion = '123';
try { customPlateText = localStorage.getItem(PLATE_STORAGE_KEY) || 'К 123 МД'; } catch {}
try { customPlateRegion = localStorage.getItem('krasnodar3d_plate_reg_v1') || '123'; } catch {}
const plateCanvas = document.createElement('canvas');
plateCanvas.width = 256; plateCanvas.height = 64;
const plateCtx = plateCanvas.getContext('2d');
const plateTex = new THREE.CanvasTexture(plateCanvas);
plateTex.colorSpace = THREE.SRGBColorSpace;
function renderHeroPlate(txt, reg = customPlateRegion) {
  const clean = (String(txt || 'К 123 МД').toUpperCase().trim() || 'К 123 МД').slice(0, 9);
  customPlateText = clean;
  customPlateRegion = reg || '123';
  try { localStorage.setItem(PLATE_STORAGE_KEY, clean); localStorage.setItem('krasnodar3d_plate_reg_v1', customPlateRegion); } catch {}
  plateCtx.fillStyle = '#f6f8fc';
  plateCtx.fillRect(0, 0, 256, 64);
  plateCtx.strokeStyle = '#12151c';
  plateCtx.lineWidth = 4;
  plateCtx.strokeRect(3, 3, 250, 58);
  plateCtx.beginPath(); plateCtx.moveTo(194, 3); plateCtx.lineTo(194, 61); plateCtx.stroke();
  plateCtx.fillStyle = '#10141c';
  plateCtx.textAlign = 'center'; plateCtx.textBaseline = 'middle';
  plateCtx.font = '900 34px -apple-system, sans-serif';
  plateCtx.fillText(clean, 98, 34, 178);
  plateCtx.font = '900 24px -apple-system, sans-serif';
  plateCtx.fillText(customPlateRegion, 224, 24);
  plateCtx.font = '800 10px -apple-system, sans-serif';
  plateCtx.fillText('RUS', 214, 48);
  // Mini Russian tricolor flag
  plateCtx.fillStyle = '#ffffff'; plateCtx.fillRect(228, 42, 18, 3);
  plateCtx.fillStyle = '#0055cc'; plateCtx.fillRect(228, 45, 18, 3);
  plateCtx.fillStyle = '#d82028'; plateCtx.fillRect(228, 48, 18, 3);
  plateTex.needsUpdate = true;
  const rBtn = document.getElementById('garagePlateRegionBtn');
  if (rBtn) rBtn.textContent = `${customPlateRegion} RUS`;
}
renderHeroPlate(customPlateText, customPlateRegion);
const heroPlateMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(0.54, 0.135),
  new THREE.MeshBasicMaterial({ map: plateTex })
);
heroPlateMesh.position.set(0, 0.56, 2.34);
heroBodyPivot.add(heroPlateMesh);

// Dynamic GTA 6 Brake-Light & Reverse-Light Lens Flares (per-car aligned!)
function makeLensFlareTex(r, g, b) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  const gr = ctx.createRadialGradient(32, 32, 3, 32, 32, 30);
  gr.addColorStop(0.0, `rgba(255,255,255,1)`);
  gr.addColorStop(0.32, `rgba(${r},${g},${b},0.92)`);
  gr.addColorStop(1.0, `rgba(${r},${g},${b},0)`);
  ctx.fillStyle = gr; ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const brakeFlareMat = new THREE.SpriteMaterial({
  map: makeLensFlareTex(255, 28, 18), transparent: true, opacity: 0.0,
  blending: THREE.AdditiveBlending, depthWrite: false,
});
// Heated Carbon-Ceramic Brake Rotor Glow (illuminates bright fiery orange-red during hard braking from >65 km/h!)
const hotBrakeMat = new THREE.MeshBasicMaterial({
  color: 0xff5a18, transparent: true, opacity: 0.0,
  blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
});
const hotBrakeGeo = new THREE.RingGeometry(0.09, 0.19, 16);
const caliperMat = new THREE.MeshStandardMaterial({ color: 0xd81e24, roughness: 0.22, metalness: 0.45 });
const caliperGeo = new THREE.BoxGeometry(0.06, 0.14, 0.11);
for (const [bx, bz] of [[-0.78, -1.36], [0.78, -1.36], [-0.80, 1.34], [0.80, 1.34]]) {
  const disc = new THREE.Mesh(hotBrakeGeo, hotBrakeMat);
  disc.rotation.y = Math.PI * 0.5;
  disc.position.set(bx, 0.35, bz);
  heroBodyPivot.add(disc);
  const cal = new THREE.Mesh(caliperGeo, caliperMat);
  cal.position.set(bx * 0.99, 0.36, bz + (bz < 0 ? 0.11 : -0.11));
  heroBodyPivot.add(cal);
}
let brakeDiscHeat = 0;
const revFlareMat = new THREE.SpriteMaterial({
  map: makeLensFlareTex(220, 240, 255), transparent: true, opacity: 0.0,
  blending: THREE.AdditiveBlending, depthWrite: false,
});
const heroBrakeSprites = [-0.78, 0.78].map(x => {
  const sp = new THREE.Sprite(brakeFlareMat);
  sp.scale.set(0.38, 0.24, 1);
  sp.position.set(x, 0.90, 2.28);
  heroBodyPivot.add(sp);
  return sp;
});
const heroRevSprites = [-0.46, 0.46].map(x => {
  const sp = new THREE.Sprite(revFlareMat);
  sp.scale.set(0.24, 0.18, 1);
  sp.position.set(x, 0.82, 2.28);
  heroBodyPivot.add(sp);
  return sp;
});
const plateInputEl = document.getElementById('garagePlateInput');
if (plateInputEl) {
  plateInputEl.value = customPlateText;
  plateInputEl.addEventListener('input', () => renderHeroPlate(plateInputEl.value, customPlateRegion));
}
document.getElementById('garagePlateRegionBtn')?.addEventListener('click', () => {
  const idx = PLATE_REGIONS.indexOf(customPlateRegion);
  const nextReg = PLATE_REGIONS[(idx + 1) % PLATE_REGIONS.length];
  renderHeroPlate(customPlateText, nextReg);
  showGpsToast(`Госномер обновлён: ${customPlateText} | ${nextReg} RUS`);
});
const tireSkids = new TireSkidmarkPool(worldRoot, 320);
const driftSmoke = new DriftSmokePool(worldRoot, 44);
const crashSparks = new CrashSparkPool(worldRoot, 72);
const rainRipples = new RainRipplePool(worldRoot, 32);
const fireworkShow = new FireworkShowPool(worldRoot, PARK_TO_WORLD_Z, () => audioSys?.playFireworkBoom?.());
const celestialDisc = new CelestialDisc(scene);
const skyClouds = new SkyCloudLayer(scene, 26);
const weatherCtrl = new WeatherController({
  onThunder: s => audioSys?.playThunder?.(s),
});
let smoothTurboFx = 0;
let focusActive = false;
let focusEnergy = 100;
let smoothFocusFx = 0;
let launchCharge = 0;
let launchBoostTimer = 0;
let carHealth = 100;
let gpsAutopilot = false;
let autoDayCycle = false;
let dayCycleTimer = 0;

let lowHpWarned = false;
function updateCarHealthUi() {
  const row = document.getElementById('hpRow');
  const bar = document.getElementById('hpBar');
  const spdBox = document.getElementById('speedBox');
  if (row) row.classList.toggle('show', carHealth < 99);
  if (bar) bar.style.width = `${Math.max(0, Math.min(100, Math.round(carHealth)))}%`;
  if (spdBox) spdBox.classList.toggle('low-hp', carHealth < 40);
  if (carHealth < 40 && !lowHpWarned) {
    lowHpWarned = true;
    showGpsToast('🔧 Авто повреждено! Заедь на АЗС 123 (зелёный маячок на компасе) или I → Ремонт');
  } else if (carHealth >= 60) {
    lowHpWarned = false;
  }
}
function repairCar() {
  carHealth = 100;
  updateCarHealthUi();
}

let heroWheels = [], heroFrontWheels = [];
let ferrariTemplate = null;
let heroCarInst = null;
let onFoot = !START_AT_KRASNAYA;
const walker = { x: 8.2, z: -2.0, yaw: 3.14, jumpY: 0, jumpVel: 0, waveTimer: 0 };
let camOrbit = 0, speed = 0, steer = 0, autoCruise = START_AT_KRASNAYA;
let driftAngle = 0, bodyRoll = 0, bodyPitch = 0, camShake = 0, smoothCamYaw = 3.347;
let teleportPullIn = 0;
let autoDirector = false;
let autoDirectorTimer = 0;
const CAM_MODES = ['chase', 'cockpit', 'bumper', 'hood', 'drone', 'cinematic'];
const CAM_LABELS = { chase: 'C · Сзади', cockpit: 'C · Салон', bumper: 'C · Бампер', hood: 'C · Капот', drone: 'C · Дрон', cinematic: 'C · Кино' };
let camMode = 'chase';
let lastKnownPlace = 'Парк «Солнечный остров» · Веранда';
let lastDistrictBanner = '';
let districtBannerTimer = null;
const compassTrackEl = document.getElementById('compassTrack');
const compassPipEl = document.getElementById('compassPip');
const compassSunPipEl = document.getElementById('compassSunPip');
const compassMeetPipEl = document.getElementById('compassMeetPip');
const compassPitPipEl = document.getElementById('compassPitPip');
const COMPASS_MARKS = [
  [0, 'С', true], [45, 'СВ', false], [90, 'В', true], [135, 'ЮВ', false],
  [180, 'Ю', true], [225, 'ЮЗ', false], [270, 'З', true], [315, 'СЗ', false],
];
const compassNodes = compassTrackEl ? COMPASS_MARKS.map(([deg, lbl, card]) => {
  const s = document.createElement('span');
  s.className = 'compass-tick' + (card ? ' card' : '');
  s.textContent = lbl;
  compassTrackEl.appendChild(s);
  return { deg, el: s };
}) : [];

function updateCompassHud(yawRad, wx, wz) {
  if (!compassNodes.length) return;
  // In our world: -Z is North (yaw=0 -> heading 0 deg), +X is East (yaw=-PI/2 -> heading 90 deg)
  let hdg = ((-yawRad * 180) / Math.PI) % 360;
  if (hdg < 0) hdg += 360;
  for (const n of compassNodes) {
    let diff = n.deg - hdg;
    while (diff > 180) diff -= 360;
    while (diff < -180) diff += 360;
    if (Math.abs(diff) > 78) {
      n.el.style.display = 'none';
    } else {
      n.el.style.display = 'block';
      n.el.style.left = `${50 + (diff / 78) * 50}%`;
    }
  }
  const placePip = (el, tx, tz) => {
    if (!el) return;
    if (tx == null || tz == null) { el.style.display = 'none'; return; }
    const bRad = Math.atan2(tx - wx, -(tz - wz));
    let bDeg = (bRad * 180) / Math.PI;
    if (bDeg < 0) bDeg += 360;
    let diff = bDeg - hdg;
    while (diff > 180) diff -= 360;
    while (diff < -180) diff += 360;
    const clamped = Math.max(-74, Math.min(74, diff));
    el.style.display = 'block';
    el.style.left = `${50 + (clamped / 78) * 50}%`;
  };
  const rt = gpsNav.activeRoute;
  placePip(compassPipEl, rt ? rt.destWx : null, rt ? rt.destWz : null);

  // Nearest uncollected Golden Sun (<650m) & nearest Car Meet (<950m) on Compass Ribbon!
  let nearSun = null, bestSunD = 650;
  if (activitiesSys?.suns) {
    for (const s of activitiesSys.suns) {
      if (s.collected) continue;
      const d = Math.hypot(s.wx - wx, s.wz - wz);
      if (d < bestSunD) { bestSunD = d; nearSun = s; }
    }
  }
  placePip(compassSunPipEl, nearSun ? nearSun.wx : null, nearSun ? nearSun.wz : null);

  let nearMeet = null, bestMeetD = 950;
  if (activitiesSys?.carMeets) {
    for (const cm of activitiesSys.carMeets) {
      const d = Math.hypot(cm.wx - wx, cm.wz - wz);
      if (d < bestMeetD) { bestMeetD = d; nearMeet = cm; }
    }
  }
  placePip(compassMeetPipEl, nearMeet ? nearMeet.wx : null, nearMeet ? nearMeet.wz : null);

  let nearPit = null, bestPitD = 1200;
  for (const ps of PIT_STOPS) {
    const pwx = ps.px, pwz = ps.pz + PARK_TO_WORLD_Z;
    const d = Math.hypot(pwx - wx, pwz - wz);
    if (d < bestPitD) { bestPitD = d; nearPit = { wx: pwx, wz: pwz }; }
  }
  placePip(compassPitPipEl, nearPit ? nearPit.wx : null, nearPit ? nearPit.wz : null);
}

function showDistrictBanner(title, sub) {
  const el = document.getElementById('districtBanner');
  if (!el || title === lastDistrictBanner) return;
  lastDistrictBanner = title;
  const tEl = document.getElementById('distBanTitle');
  const sEl = document.getElementById('distBanSub');
  if (tEl) tEl.textContent = title;
  if (sEl) sEl.textContent = sub;
  el.classList.add('show');
  if (districtBannerTimer) clearTimeout(districtBannerTimer);
  districtBannerTimer = setTimeout(() => el.classList.remove('show'), 3200);
}
let currentStartPose = { x: 8.2, z: -2.0, yaw: 3.14, mode: 'foot' };

let gpsToastTimer = null;
function showGpsToast(msg) {
  const el = document.getElementById('gpsToast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  if (gpsToastTimer) clearTimeout(gpsToastTimer);
  gpsToastTimer = setTimeout(() => el.classList.remove('show'), 3600);
}

const gpsNav = new GpsNavigator(worldRoot, null, {
  onArrive: destName => {
    if (gpsAutopilot) gpsAutopilot = false;
    if (missions?.active) return; // MissionManager handles mission arrival & payout!
    audioSys?.playArrivalChime?.();
    showGpsToast(`Вы прибыли: ${destName}`);
    updateGpsHud(null);
  },
});

function toggleAutopilot(force) {
  const next = typeof force === 'boolean' ? force : !gpsAutopilot;
  if (next) {
    if (onFoot) toggleWalkMode();
    if (!gpsNav.activeRoute) {
      const scenicIds = ['city-alexandrovsky', 'city-galitsky', 'city-christmas-cathedral', 'city-oz-mall', 'city-airport-krr', 'city-krasnaya-ploshchad'];
      const pickId = scenicIds[Math.floor(Math.random() * scenicIds.length)];
      const tp = CITY_TELEPORTS.find(t => t.id === pickId);
      if (tp) buildGpsRouteTo({ x: tp.parkX, z: tp.parkZ + PARK_TO_WORLD_Z, name: tp.name });
    }
    if (!gpsNav.activeRoute) {
      showGpsToast('Сначала укажите цель на карте (M) или дождитесь загрузки графа');
      return false;
    }
    gpsAutopilot = true;
    autoCruise = false;
    showGpsToast(`🤖 Автопилот включён → ${gpsNav.activeRoute.destName} (WASD или O – отключить)`);
  } else {
    gpsAutopilot = false;
    showGpsToast('Автопилот отключён — ручное управление');
  }
  refreshPhoneUi();
  return gpsAutopilot;
}

function formatTimer(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function renderMissionHud(snap) {
  if (!snap) return;
  const { career, active } = snap;
  const moneyEl = document.getElementById('mMoney');
  const rankEl = document.getElementById('mRank');
  const bodyEl = document.getElementById('mBody');
  const tagEl = document.getElementById('mTag');
  const timerEl = document.getElementById('mTimer');
  const destEl = document.getElementById('mDest');
  const fareEl = document.getElementById('mFare');
  const cleanEl = document.getElementById('mClean');
  const startBtn = document.getElementById('mStartBtn');
  const cancelBtn = document.getElementById('mCancelBtn');

  if (moneyEl) moneyEl.textContent = `${career.money.toLocaleString('ru-RU')} ₽`;
  const rFill = document.getElementById('rankProgFill');
  if (rFill && typeof career.rankPct === 'number') rFill.style.width = `${career.rankPct}%`;
  if (rankEl) {
    const streakTxt = career.streak > 1 ? ` · 🔥x${Math.min(2, 1 + (career.streak - 1) * 0.25).toFixed(2)}` : '';
    rankEl.textContent = `${career.rank} · ${career.completed}${streakTxt}`;
  }
  if (!active) {
    bodyEl?.classList.remove('show');
    if (startBtn) startBtn.textContent = 'G · Взять заказ';
    if (cancelBtn) cancelBtn.style.display = 'none';
    return;
  }
  bodyEl?.classList.add('show');
  if (tagEl) {
    tagEl.textContent = active.phase === 'pickup' ? 'ПОДАЧА' : active.tag;
    tagEl.className = 'mission-tag' + (active.phase === 'pickup' ? ' pickup' : '');
  }
  if (timerEl) {
    timerEl.textContent = formatTimer(active.timeLeft);
    timerEl.className = 'mission-timer' + (active.timeLeft < 10 ? ' crit' : active.timeLeft < 22 ? ' warn' : '');
  }
  if (destEl) {
    destEl.textContent = active.phase === 'pickup' ? `Забрать: ${active.pickup.name}` : `→ ${active.dest.name}`;
  }
  if (fareEl) fareEl.textContent = `~${active.baseFare} ₽ + бонус`;
  if (cleanEl) cleanEl.textContent = active.crashes === 0 ? 'Без ДТП (+250 ₽)' : `ДТП: ${active.crashes}`;
  if (startBtn) startBtn.textContent = 'G · Новый заказ';
  if (cancelBtn) cancelBtn.style.display = 'inline-block';
}

const missions = new MissionManager(worldRoot, null, gpsNav, {
  onToast: msg => showGpsToast(msg),
  onChime: () => audioSys?.playArrivalChime?.(),
  onStateChange: snap => {
    renderMissionHud(snap);
    updateGpsHud(gpsNav.activeRoute);
    cityMap?.redraw?.();
  },
});

function startMissionOrder() {
  // Automatically put player in car if currently on foot in the city
  if (onFoot && !isNearPark(walker.x, walker.z)) {
    toggleWalkMode();
  }
  const px = onFoot ? walker.x : hero.position.x;
  const pz = onFoot ? walker.z : hero.position.z;
  missions.startNewOrder(px, pz);
}
document.getElementById('mStartBtn')?.addEventListener('click', startMissionOrder);
document.getElementById('missionNavBtn')?.addEventListener('click', startMissionOrder);
document.getElementById('mCancelBtn')?.addEventListener('click', () => missions.cancelOrder());
renderMissionHud(missions.getSnapshot());

function formatDistM(m) {
  if (m >= 1000) return `${(m / 1000).toFixed(1)} км`;
  return `${Math.max(10, Math.round(m / 10) * 10)} м`;
}

function updateGpsHud(rt) {
  const hud = document.getElementById('gpsHud');
  if (!hud) return;
  if (!rt) {
    hud.classList.remove('show');
    return;
  }
  hud.classList.add('show');
  const iconEl = document.getElementById('gpsTurnIcon');
  const stepEl = document.getElementById('gpsStepText');
  const metaEl = document.getElementById('gpsMetaText');
  const t = rt.nextTurn || { icon: '⬆', distM: rt.remainingDist, street: rt.destName };
  if (iconEl) iconEl.textContent = t.icon;
  if (stepEl) {
    const dirWord = t.icon === '⬅' ? 'Налево' : t.icon === '➡' ? 'Направо' : t.icon === '🏁' ? 'Финиш' : 'Прямо';
    stepEl.textContent = `${dirWord} · ${formatDistM(t.distM)}`;
  }
  const estMps = Math.max(18, Math.min(58, (typeof speed === 'number' && Math.abs(speed) > 10) ? Math.abs(speed) * 0.85 : 22));
  const etaSec = Math.max(5, Math.round(rt.remainingDist / estMps));
  const etaStr = etaSec >= 3600
    ? `~${Math.floor(etaSec / 3600)} ч ${String(Math.floor((etaSec % 3600) / 60)).padStart(2, '0')} мин`
    : etaSec >= 90
      ? `~${Math.floor(etaSec / 60)} мин ${String(etaSec % 60).padStart(2, '0')} с`
      : `~${etaSec} с`;
  if (metaEl) metaEl.textContent = `${rt.destName} · ${etaStr}`;
}

function buildGpsRouteTo(target) {
  const startX = onFoot ? walker.x : hero.position.x;
  const startZ = onFoot ? walker.z : hero.position.z;
  const rt = gpsNav.setRoute(startX, startZ, target.x, target.z, target.name || 'Точка на карте');
  if (rt) {
    updateGpsHud(rt);
    showGpsToast(`Маршрут: ${rt.destName} (${formatDistM(rt.totalDist)})`);
  } else {
    showGpsToast('Дорожный граф ещё загружается…');
  }
  return rt;
}

const heroLiveryGroup = new THREE.Group();
heroBodyPivot.add(heroLiveryGroup);
const liveryRaycaster = new THREE.Raycaster();
const liveryDown = new THREE.Vector3(0, -1, 0);
function applyHeroLivery(spec, carId = 'ferrari') {
  while (heroLiveryGroup.children.length) heroLiveryGroup.remove(heroLiveryGroup.children[0]);
  if (!spec || !spec.stripes || !spec.stripes.length || !heroCarInst?.car) return;

  // Collect only opaque exterior body meshes of the active Studio GLB car for 100% flush surface draping!
  heroCarInst.car.updateMatrixWorld(true);
  const bodyMeshes = [];
  heroCarInst.car.traverse(n => {
    if (!n.isMesh || !n.material || Array.isArray(n.material)) return;
    if (n.material.transparent && n.material.opacity < 0.85) return;
    const nm = (n.name || '').toLowerCase();
    const mn = (n.material.name || '').toLowerCase();
    if (nm.includes('glass') || nm.includes('wind') || nm.includes('seat') || nm.includes('interior') || nm.includes('steer') || nm.includes('wheel') || nm.includes('tire') || mn.includes('glass') || mn.includes('window')) return;
    bodyMeshes.push(n);
  });
  if (!bodyMeshes.length) return;

  const pivotInv = new THREE.Matrix4().copy(heroBodyPivot.matrixWorld).invert();
  const pivotMat = heroBodyPivot.matrixWorld;
  const originW = new THREE.Vector3();
  const hitLocal = new THREE.Vector3();

  // Sample front hood (stopping flush at windshield cowl -1.08!) and rear deck (+0.96..+2.02) + roof for coupes
  const zones = carId === 'ferrari'
    ? [[-2.02, -1.08, 16], [0.96, 2.02, 14]]
    : [[-2.02, -1.04, 16], [-0.42, 0.56, 14], [0.98, 2.02, 14]];

  for (const st of spec.stripes) {
    const mat = new THREE.MeshStandardMaterial({
      color: st.col, roughness: 0.18, metalness: 0.42,
      emissive: spec.id === 'vice_neon' ? st.col : 0x000000,
      emissiveIntensity: spec.id === 'vice_neon' ? 0.55 : 0,
      side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4,
    });
    for (const [z0, z1, steps] of zones) {
      const pts = [];
      for (let i = 0; i <= steps; i++) {
        const z = z0 + (z1 - z0) * (i / steps);
        originW.set(st.x, 2.6, z).applyMatrix4(pivotMat);
        liveryRaycaster.set(originW, liveryDown);
        const hits = liveryRaycaster.intersectObjects(bodyMeshes, false);
        if (hits.length) {
          hitLocal.copy(hits[0].point).applyMatrix4(pivotInv);
          if (hitLocal.y > 0.45 && hitLocal.y < 1.48) {
            pts.push({ x: st.x, y: hitLocal.y + 0.010, z });
          }
        }
      }
      if (pts.length < 3) continue;
      const hw = st.w * 0.5;
      const pos = [];
      const idx = [];
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        pos.push(p.x - hw, p.y, p.z, p.x + hw, p.y, p.z);
        if (i < pts.length - 1) {
          const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
          idx.push(a, c, b, b, c, d);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      heroLiveryGroup.add(new THREE.Mesh(geo, mat));
    }
  }
}

const heroSpoilerGroup = new THREE.Group();
heroBodyPivot.add(heroSpoilerGroup);
let heroSpoilerBlade = null;
function applyHeroSpoiler(enabled, carId = 'ferrari') {
  while (heroSpoilerGroup.children.length) heroSpoilerGroup.remove(heroSpoilerGroup.children[0]);
  heroSpoilerBlade = null;
  if (!enabled) return;
  const carbonMat = new THREE.MeshStandardMaterial({ color: 0x161920, roughness: 0.28, metalness: 0.65 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xffbe38, roughness: 0.25, metalness: 0.72 });
  const yBase = carId === 'lambo' ? 0.96 : carId === 'porsche' ? 1.02 : 0.98;
  const zBase = carId === 'silvia' ? 2.02 : 1.98;
  // Twin sculpted swan-neck struts
  for (const sx of [-0.46, 0.46]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.34, 0.22), carbonMat);
    strut.position.set(sx, yBase + 0.14, zBase);
    strut.rotation.x = -0.18;
    heroSpoilerGroup.add(strut);
  }
  // Wide GT3 airfoil blade + side endplates with gold accent strip
  const blade = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.045, 0.30), carbonMat);
  blade.position.set(0, yBase + 0.31, zBase + 0.05);
  blade.rotation.x = 0.08;
  heroSpoilerBlade = blade;
  heroSpoilerGroup.add(blade);
  for (const ex of [-0.94, 0.94]) {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.20, 0.38), carbonMat);
    plate.position.set(ex, yBase + 0.31, zBase + 0.06);
    heroSpoilerGroup.add(plate);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.03, 0.34), accentMat);
    trim.position.set(ex, yBase + 0.23, zBase + 0.06);
    heroSpoilerGroup.add(trim);
  }
}

const CAR_PLATE_MOUNTS = {
  ferrari: [0, 0.56, 2.34],
  skyline: [0, 0.54, 2.37],
  silvia:  [0, 0.46, 2.33],
  porsche: [0, 0.55, 2.33],
  lambo:   [0, 0.62, 2.52],
};

let mountSeq = 0;
async function mountHeroCar(carId, paintHex) {
  const seq = ++mountSeq;
  try {
    const inst = await loadPlayableGlbCar(carId, paintHex, gltfLoader, ferrariTemplate, makeCarInstance);
    if (seq !== mountSeq) return; // Superseded by newer click
    if (heroCarInst && heroCarInst.car) {
      heroBodyPivot.remove(heroCarInst.car);
    }
    heroCarInst = inst;
    heroBodyPivot.add(heroCarInst.car);
    heroWheels = heroCarInst.wheels;
    heroFrontWheels = heroCarInst.frontWheels;
    if (heroCarInst.setRim && typeof garage !== 'undefined') heroCarInst.setRim(garage.getActiveRimSpec());
    if (heroCarInst.setTint && typeof garage !== 'undefined') heroCarInst.setTint(garage.getActiveTintSpec());
    if (heroCarInst.setFinish && typeof garage !== 'undefined') heroCarInst.setFinish(garage.getActiveFinishSpec());
    if (typeof garage !== 'undefined') {
      applyHeroLivery(garage.getActiveLiverySpec(), carId);
      applyHeroSpoiler(garage.state.spoilerOn, carId);
    }
    const pm = CAR_PLATE_MOUNTS[carId] || [0, 0.56, 2.34];
    heroPlateMesh.position.set(pm[0], pm[1], pm[2]);
    const lz = pm[2] - 0.05;
    const ly = pm[1] + 0.34;
    heroBrakeSprites[0].position.set(-0.78, ly, lz);
    heroBrakeSprites[1].position.set( 0.78, ly, lz);
    heroRevSprites[0].position.set(-0.46, ly - 0.08, lz);
    heroRevSprites[1].position.set( 0.46, ly - 0.08, lz);
  } catch (err) {
    console.error('Failed to load GLB car:', carId, err);
    showGpsToast(`Не удалось загрузить модель ${carId}`);
  }
}

const garage = new GarageAndQuestManager({
  onSelectCar: (spec, paint) => {
    mountHeroCar(spec.id, paint.hex);
    repairCar();
    audioSys?.playEngineStart?.();
    if (onFoot) toggleWalkMode();
  },
  onSelectPaint: paint => {
    if (heroCarInst && heroCarInst.setPaint) heroCarInst.setPaint(paint.hex);
    if (heroCarInst && heroCarInst.setFinish) heroCarInst.setFinish(garage.getActiveFinishSpec());
    repairCar();
    wantedSys?.onRepaintCar?.();
  },
  onSelectFinish: fin => {
    if (heroCarInst && heroCarInst.setFinish) heroCarInst.setFinish(fin);
  },
  onSelectLivery: liv => {
    applyHeroLivery(liv, garage.state.carId);
  },
  onToggleSpoiler: on => {
    applyHeroSpoiler(on, garage.state.carId);
  },
  onSelectCaliper: cal => {
    if (cal) caliperMat.color.setHex(cal.hex);
  },
  onSelectBulb: bulb => {
    if (bulb) heroHeadlights.setBulbTint(bulb.hex);
  },
  onSelectRim: rim => {
    if (heroCarInst && heroCarInst.setRim) heroCarInst.setRim(rim);
  },
  onSelectTint: tint => {
    if (heroCarInst && heroCarInst.setTint) heroCarInst.setTint(tint);
  },
  onSelectNeon: neonId => {
    underglowNeon.setById(neonId, timeMode);
    refreshPhoneUi();
    showGpsToast(`Неон днища: ${underglowNeon.getPreset().name}`);
  },
  getActiveNeonId: () => underglowNeon.getPreset().id,
  onRouteDistrict: target => {
    buildGpsRouteTo(target);
  },
  getMoney: () => missions.career.money,
  addMoney: delta => missions.addMoney(delta),
  onToast: msg => showGpsToast(msg),
  onChime: () => audioSys?.playArrivalChime?.(),
  onWhoosh: () => audioSys?.playNearMissWhoosh?.(),
});

const photoMode = new PhotoModeManager({
  renderer,
  renderNow: () => composer.render(),
  getPlaceName: () => document.getElementById('streetName')?.textContent || lastKnownPlace,
  getCarName: () => garage.getActiveCarSpec().name,
  getTimeMode: () => timeMode,
  getWeatherLabel: () => (WEATHER_LABELS[weatherCtrl.mode] || 'Ясно').replace('Y · ', ''),
  getWorldPos: () => ({ x: onFoot ? walker.x : hero.position.x, z: onFoot ? walker.z : hero.position.z }),
  addMoney: delta => missions.addMoney(delta),
  cycleTimeMode: () => applyTimeOfDay(TIME_MODES[(TIME_MODES.indexOf(timeMode) + 1) % TIME_MODES.length]),
  cycleWeatherMode: () => applyWeather(weatherCtrl.cycle()),
  onToggleHideCar: hide => { hero.visible = !hide; },
  onRevExhaust: () => {
    backfireTimer = 1.65;
    exhaustNitro.triggerBackfire();
    audioSys?.playBackfirePop?.();
    audioSys?.playTurboFlutter?.();
  },
  onCapture: (wx, wz) => {
    storySys?.onPhotoCaptured?.(wx, wz);
    achSys?.unlock?.('photo_pro');
  },
  onToast: msg => showGpsToast(msg),
  onChime: () => audioSys?.playArrivalChime?.(),
  onWhoosh: () => audioSys?.playNearMissWhoosh?.(),
});

const streetRaces = new StreetRaceManager(worldRoot, elevation, gpsNav, {
  onTeleportStart: target => teleportTo(target),
  onSetTime: mode => applyTimeOfDay(mode),
  addMoney: delta => missions.addMoney(delta),
  onToast: msg => showGpsToast(msg),
  onChime: () => audioSys?.playArrivalChime?.(),
  onRadarBeep: () => audioSys?.playRadarBeep?.(),
  onVictoryFireworks: (wx, wz) => fireworkShow?.triggerSalvo?.(wx, wz),
  loadGlbCar: (id, hex) => loadPlayableGlbCar(id, hex, gltfLoader, ferrariTemplate, makeCarInstance),
});

const wantedSys = new WantedChaseManager(worldRoot, elevation, {
  isBlocked: (wx, wz) => isBlockedWorld(wx, wz),
  onToast: msg => showGpsToast(msg),
  addMoney: delta => missions.addMoney(delta),
  onChime: () => audioSys?.playArrivalChime?.(),
  onStarUp: () => audioSys?.playPoliceRadioBlip?.(),
  onEscaped: stars => {
    achSys?.unlock?.('wanted_ok');
    if (stars >= 3) achSys?.unlock?.('heli_escape');
  },
  getAudioContext: () => audioSys?.getAudioContext?.(),
  getMasterNode: () => audioSys?.getMasterNode?.(),
  isMuted: () => Boolean(audioSys?.isMuted?.()),
});

const radioSys = new KrasnodarRadio({
  getAudioContext: () => audioSys?.getAudioContext?.(),
  getMasterNode: () => audioSys?.getMasterNode?.(),
  isMuted: () => Boolean(audioSys?.isMuted?.()),
  onToast: msg => showGpsToast(msg),
});
document.getElementById('radioBtn')?.addEventListener('click', () => { radioSys.cycleStation(); achSys.unlock('radio_dj'); refreshPhoneUi(); });
document.getElementById('radioNextBtn')?.addEventListener('click', () => { radioSys.cycleStation(); refreshPhoneUi(); });
document.getElementById('radioMiniText')?.addEventListener('click', () => { radioSys.cycleStation(); refreshPhoneUi(); });
document.getElementById('radioPrevBtn')?.addEventListener('click', () => {
  const n = RADIO_STATIONS.length;
  const prev = radioSys.stationIndex <= 0 ? n - 1 : radioSys.stationIndex - 1;
  radioSys.selectStation(prev);
  refreshPhoneUi();
});

const activitiesSys = new OpenWorldActivitiesManager(worldRoot, elevation, {
  addMoney: delta => missions.addMoney(delta),
  onToast: msg => showGpsToast(msg),
  onChime: () => audioSys?.playArrivalChime?.(),
  onRadarBeep: () => audioSys?.playRadarBeep?.(),
  onVictoryFireworks: (wx, wz) => fireworkShow?.triggerSalvo?.(wx, wz),
  loadGlbCar: (id, hex) => loadPlayableGlbCar(id, hex, gltfLoader, ferrariTemplate, makeCarInstance),
  onPitStop: () => {
    repairCar();
    nitroStats.refillNitro();
  },
  onMegaJump: (jx, jz) => fireworkShow.triggerSalvo(jx, jz),
});
const duelSys = new ImpromptuDuelManager(worldRoot, elevation, gpsNav, {
  addMoney: delta => missions.addMoney(delta),
  onToast: msg => showGpsToast(msg),
  onChime: () => audioSys?.playArrivalChime?.(),
  onUpdateGpsHud: rt => updateGpsHud(rt),
  loadGlbCar: (id, hex) => loadPlayableGlbCar(id, hex, gltfLoader, ferrariTemplate, makeCarInstance),
});

const convoySys = new SupercarConvoyManager(worldRoot, elevation, {
  loadGlbCar: (id, hex) => loadPlayableGlbCar(id, hex, gltfLoader, ferrariTemplate, makeCarInstance),
  onToast: msg => showGpsToast(msg),
  onChime: () => audioSys?.playArrivalChime?.(),
  onWhoosh: () => audioSys?.playNearMissWhoosh?.(),
});
const nitroStats = new NitroAndStatsManager({
  addMoney: delta => missions.addMoney(delta),
  onToast: msg => showGpsToast(msg),
  onChime: () => audioSys?.playArrivalChime?.(),
  onWhoosh: () => audioSys?.playNearMissWhoosh?.(),
});
const achSys = new AchievementManager({
  addMoney: delta => missions.addMoney(delta),
  onChime: () => audioSys?.playArrivalChime?.(),
  onWhoosh: () => audioSys?.playNearMissWhoosh?.(),
});
let stuntState = { airHeight: 0, jumpPitch: 0, timeScale: 1.0, airborne: false };

const storySys = new StoryContractManager({
  onRoute: target => buildGpsRouteTo(target),
  onSetWanted: (stars, reason) => wantedSys.setWanted(stars, reason),
  addMoney: delta => missions.addMoney(delta),
  onToast: msg => showGpsToast(msg),
  onChime: () => audioSys?.playArrivalChime?.(),
  onFireworks: (fx, fz) => {
    fireworkShow.triggerSalvo(fx, fz);
  },
  onStateChange: () => refreshPhoneUi(),
});
document.getElementById('storyCancelBtn')?.addEventListener('click', () => storySys.cancel());

const trialSys = new TimeTrialManager({
  onTeleport: pose => { speed = 0; teleportTo(pose); },
  onRoute: target => buildGpsRouteTo(target),
  addMoney: delta => missions.addMoney(delta),
  onToast: msg => showGpsToast(msg),
  onChime: () => audioSys?.playArrivalChime?.(),
  onFireworks: (fx, fz) => fireworkShow.triggerSalvo(fx, fz),
  onStateChange: () => refreshPhoneUi(),
});

// GTA 6 Smartphone Career & Settings Overlay (I)
const phoneModal = document.getElementById('phoneModal');
function refreshPhoneUi() {
  if (!phoneModal) return;
  const setT = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setT('phKm', `${nitroStats.stats.totalKm.toFixed(1)} км`);
  setT('phTopKmh', `${nitroStats.stats.topKmh} км/ч`);
  setT('phNearMiss', String(nitroStats.stats.nearMisses));
  setT('phDistricts', `${garage.state.visited.length} / 32`);
  setT('phJumps', `${Object.keys(activitiesSys.state.jumps).length} / 17`);
  setT('phTraps', `${Object.keys(activitiesSys.state.traps).length} / 15`);
  setT('phSuns', `${activitiesSys.state.suns.length} / 30`);
  setT('phSafari', `${photoMode.safari?.length || 0} / 12`);
  setT('phDriftZ', `${Object.keys(activitiesSys.state.driftZones || {}).length} / 8`);
  setT('phDuels', String(duelSys.stats.wins));
  setT('phZero100', nitroStats.stats.bestZero100 > 0 ? `${nitroStats.stats.bestZero100.toFixed(2)} с` : '–');
  setT('phBestDrift', String(garage.state.bestDrift || 0));
  const dBtn = document.getElementById('phDuelBtn');
  if (dBtn) {
    dBtn.textContent = duelSys.isActive() ? 'K · Стоп дуэли' : 'K · Дуэль 1v1';
    dBtn.classList.toggle('active', duelSys.isActive());
  }
  const aBtn = document.getElementById('phAutoBtn');
  if (aBtn) {
    aBtn.textContent = gpsAutopilot ? 'O · Автопилот: ВКЛ' : 'O · Автопилот';
    aBtn.classList.toggle('active', gpsAutopilot);
  }
  const achBtn = document.getElementById('phAchToggleBtn');
  const achList = document.getElementById('phoneAchList');
  if (achBtn) achBtn.textContent = `🏆 Достижения (${achSys.getCount()} / ${ACHIEVEMENTS.length})`;
  const storyBtn = document.getElementById('phStoryBtn');
  const storyList = document.getElementById('phoneStoryList');
  if (storyBtn) {
    storyBtn.textContent = `📜 Сюжет (${storySys.getCount()}/${STORY_CONTRACTS.length})`;
    storyBtn.classList.toggle('active', Boolean(storySys.active));
  }
  const trialBtn = document.getElementById('phTrialBtn');
  const trialList = document.getElementById('phoneTrialList');
  if (trialBtn) {
    trialBtn.textContent = `⏱ Триал (${trialSys.getMedalCount()}/${TIME_TRIALS.length})`;
    trialBtn.classList.toggle('active', Boolean(trialSys.active));
  }
  if (trialList) {
    trialList.innerHTML = TIME_TRIALS.map(tr => {
      const b = trialSys.best[tr.id];
      const isAct = trialSys.active?.spec?.id === tr.id;
      const medal = b ? (b.medal === 'gold' ? '🥇 ' : b.medal === 'silver' ? '🥈 ' : '🥉 ') : '';
      const bestTxt = b ? ` · Рекорд ${b.time}с` : ` · Золото <${tr.gold}с`;
      return `<div class="p-story-row${isAct ? ' active' : b ? ' done' : ''}"><div class="p-story-info"><b>${medal}${tr.name}${bestTxt}</b><span>${tr.sub}</span></div><button class="p-story-go" type="button" data-trial-id="${tr.id}">${isAct ? 'Стоп' : 'Старт'}</button></div>`;
    }).join('');
    trialList.querySelectorAll('[data-trial-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        togglePhone(false);
        if (trialSys.active?.spec?.id === btn.dataset.trialId) trialSys.cancel();
        else trialSys.start(btn.dataset.trialId);
      });
    });
  }
  if (storyList) {
    storyList.innerHTML = STORY_CONTRACTS.map(c => {
      const done = storySys.completed.has(c.id);
      const isAct = storySys.active?.spec?.id === c.id;
      const cls = isAct ? ' active' : done ? ' done' : '';
      const btnLabel = isAct ? 'Активен' : done ? 'Повтор' : 'Начать';
      return `<div class="p-story-row${cls}"><div class="p-story-info"><b>${done ? '✓ ' : ''}${c.chapter}: ${c.title} (+${c.reward.toLocaleString('ru-RU')} ₽)</b><span>${c.sub}</span></div><button class="p-story-go" type="button" data-story-id="${c.id}">${btnLabel}</button></div>`;
    }).join('');
    storyList.querySelectorAll('.p-story-go').forEach(btn => {
      btn.addEventListener('click', () => {
        togglePhone(false);
        storySys.startContract(btn.dataset.storyId);
      });
    });
  }
  const safariBtn = document.getElementById('phSafariBtn');
  const safariList = document.getElementById('phoneSafariList');
  if (safariBtn) safariBtn.textContent = `📸 ${photoMode.safari?.length || 0}/${PHOTO_SAFARI_SPOTS.length}`;
  if (safariList) {
    safariList.innerHTML = PHOTO_SAFARI_SPOTS.map(sp => {
      const done = photoMode.safari?.includes(sp.id);
      return `<div class="p-story-row${done ? ' done' : ''}"><div class="p-story-info"><b>${done ? '✓ ' : '📸 '}${sp.name} (+1 500 ₽)</b><span>Сними кадр в Фото-режиме (P) рядом с ориентиром</span></div><button class="p-story-go" type="button" data-saf-id="${sp.id}">GPS →</button></div>`;
    }).join('');
    safariList.querySelectorAll('[data-saf-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const sp = PHOTO_SAFARI_SPOTS.find(x => x.id === btn.dataset.safId);
        if (sp) {
          togglePhone(false);
          buildGpsRouteTo({ x: sp.wx, z: sp.wz, name: `📸 ${sp.name}` });
        }
      });
    });
  }
  // Compute overall GTA 100% World Completion % (Districts + Suns + Jumps + Traps + Photo-Safari + Achievements + Story + Time-Trials)
  const compDone = garage.state.visited.length + activitiesSys.state.suns.length +
    Object.keys(activitiesSys.state.jumps).length + Object.keys(activitiesSys.state.traps).length +
    (photoMode.safari?.length || 0) + achSys.getCount() + storySys.getCount() + trialSys.getMedalCount();
  const compTotal = 32 + 30 + 17 + 15 + PHOTO_SAFARI_SPOTS.length + ACHIEVEMENTS.length + STORY_CONTRACTS.length + TIME_TRIALS.length;
  const compPct = Math.min(100, Math.round((compDone / compTotal) * 100));
  const progFill = document.getElementById('phoneProgFill');
  if (progFill) progFill.style.width = `${compPct}%`;
  const phHead = document.getElementById('phoneHeadTitle');
  if (phHead) {
    const baseMin = timeMode === 'day' ? 13 * 60 + 20 : timeMode === 'sunset' ? 19 * 60 + 35 : timeMode === 'dawn' ? 6 * 60 + 15 : 23 * 60 + 10;
    const mins = (baseMin + Math.floor(clock.elapsedTime * 0.4)) % (24 * 60);
    const hh = String(Math.floor(mins / 60)).padStart(2, '0');
    const mm = String(mins % 60).padStart(2, '0');
    const atSea = hero.position.x < -68000;
    const baseTemp = timeMode === 'day' ? 29 : timeMode === 'sunset' ? 25 : timeMode === 'dawn' ? 20 : 18;
    const tempC = baseTemp + (atSea ? 2 : 0) - (weatherCtrl.isWet() ? 5 : 0);
    phHead.textContent = `123 OS · ${hh}:${mm} · +${tempC}°C · ${compPct}%`;
  }
  const locSub = document.getElementById('phLocSub');
  if (locSub) {
    const px = onFoot ? walker.x : hero.position.x;
    const pz = onFoot ? walker.z : hero.position.z;
    const st = document.getElementById('streetName')?.textContent || 'Краснодар';
    const dSea = Math.min(
      Math.hypot(px + 100006, pz - 32014 - PARK_TO_WORLD_Z),
      Math.hypot(px + 76931, pz - 49455 - PARK_TO_WORLD_Z),
      Math.hypot(px + 137195, pz - 12497 - PARK_TO_WORLD_Z)
    ) / 1000;
    const hp = Math.round((garage.getActiveCarSpec().hp || 570) * [1, 1.1, 1.2, 1.32][garage.state.stage || 0]);
    const stg = garage.state.stage ? ` · St.${garage.state.stage}` : '';
    locSub.textContent = `📍 ${st} · ${hp} л.с.${stg} · Море: ${dSea.toFixed(1)} км`;
  }
  const recSub = document.getElementById('phRecordsSub');
  if (recSub) {
    const s = nitroStats.stats;
    const z100 = s.bestZero100 > 0 ? `${s.bestZero100.toFixed(2)}с` : '–';
    const bDrift = garage.state.bestDrift || 0;
    recSub.textContent = `🏆 0–100: ${z100} · Топ: ${s.topKmh || 0} км/ч · Дрифт: ${bDrift} · ${achSys.unlocked.size}/${ACHIEVEMENTS.length}`;
  }
  if (achList) {
    achList.innerHTML = ACHIEVEMENTS.map(a => {
      const done = achSys.unlocked.has(a.id);
      return `<div class="p-ach${done ? ' done' : ''}"><b>${done ? '✓ ' : '○ '}${a.title} (+${a.reward.toLocaleString('ru-RU')} ₽)</b><span>${a.sub}</span></div>`;
    }).join('');
  }
  const rList = document.getElementById('phoneRadioList');
  if (rList) {
    const curIdx = radioSys.stationIndex;
    rList.innerHTML = RADIO_STATIONS.map((st, idx) => {
      const act = idx === curIdx;
      return `<div class="p-story-row${act ? ' active' : ''}"><div class="p-story-info"><b>${st.freq} · ${st.name}</b><span>${st.track}</span></div><button class="p-story-go" type="button" data-rad-idx="${idx}">${act ? '♪ Эфир' : 'Вкл'}</button></div>`;
    }).join('');
    rList.querySelectorAll('[data-rad-idx]').forEach(btn => {
      btn.addEventListener('click', () => {
        radioSys.selectStation(Number(btn.dataset.radIdx));
        refreshPhoneUi();
      });
    });
  }
  document.querySelectorAll('#phQuickCars button').forEach(b => {
    b.classList.toggle('active', b.dataset.qcar === garage.state.carId);
  });
  document.querySelectorAll('#phQuickMood button').forEach(b => {
    b.classList.toggle('active', b.dataset.qtime === timeMode);
  });
  document.querySelectorAll('#phQuickWeather button').forEach(b => {
    b.classList.toggle('active', b.dataset.qweather === weatherCtrl.mode);
  });
  const nBtn = document.getElementById('phNeonBtn');
  if (nBtn) {
    const np = underglowNeon.getPreset();
    nBtn.textContent = `U · Неон: ${np.name}`;
    nBtn.classList.toggle('active', np.hex !== null);
  }
  const cBtn = document.getElementById('phAutoCycleBtn');
  if (cBtn) {
    cBtn.textContent = `Цикл дня: ${autoDayCycle ? 'Вкл' : 'Выкл'}`;
    cBtn.classList.toggle('active', autoDayCycle);
  }
  const wBtn = document.getElementById('phAutoWeatherBtn');
  if (wBtn) {
    wBtn.textContent = `Погода авто: ${autoWeatherCycle ? 'Вкл' : 'Выкл'}`;
    wBtn.classList.toggle('active', autoWeatherCycle);
  }
  const radBtn = document.getElementById('phRadioBtn');
  if (radBtn) {
    const st = radioSys.stationIndex > 0 ? RADIO_STATIONS[radioSys.stationIndex] : null;
    radBtn.textContent = st ? `🎵 ${st.freq} · Эфир` : '🎵 Радио (10 FM)';
    radBtn.classList.toggle('active', !!st);
  }
  const rcEl = document.getElementById('phRaces');
  if (rcEl) rcEl.textContent = `${streetRaces.getCompletedCount()} / ${STREET_RACES.length}`;
  const exBtn = document.getElementById('phExhaustBtn');
  if (exBtn) exBtn.textContent = `🔊 ${garage.getActiveExhaustSpec().name}`;
  document.getElementById('phDuelBtn')?.classList.toggle('active', duelSys.isActive());
  document.getElementById('phDonutBtn')?.classList.toggle('active', donutMode);
  document.getElementById('phFsoBtn')?.classList.toggle('active', heroHeadlights?.getBeamMode?.() === 'fso');
}
function togglePhone(force) {
  if (!phoneModal) return;
  const show = typeof force === 'boolean' ? force : !phoneModal.classList.contains('show');
  phoneModal.classList.toggle('show', show);
  if (show) refreshPhoneUi();
}
// GTA 6 Controls Cheat Sheet (?)
const helpModal = document.getElementById('helpModal');
function toggleHelp(force) {
  if (!helpModal) return false;
  const show = typeof force === 'boolean' ? force : !helpModal.classList.contains('open');
  helpModal.classList.toggle('open', show);
  return show;
}
document.getElementById('helpBtn')?.addEventListener('click', () => toggleHelp());
document.getElementById('helpCloseBtn')?.addEventListener('click', () => toggleHelp(false));
helpModal?.addEventListener('click', e => { if (e.target === helpModal) toggleHelp(false); });

// GTA 6 Circular Radial Quick-Action Wheel (Tab)
const wheelModal = document.getElementById('wheelModal');
function toggleWheel(force) {
  if (!wheelModal) return false;
  const show = typeof force === 'boolean' ? force : !wheelModal.classList.contains('open');
  wheelModal.classList.toggle('open', show);
  return show;
}
wheelModal?.addEventListener('click', e => { if (e.target === wheelModal) toggleWheel(false); });
document.querySelectorAll('#wheelModal .wheel-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const act = btn.dataset.w;
    toggleWheel(false);
    if (act === 'garage') garage.toggle(true);
    else if (act === 'duel') { if (onFoot) toggleWalkMode(); duelSys.startDuel(hero.position.x, hero.position.z); }
    else if (act === 'autopilot') toggleAutopilot();
    else if (act === 'neon') { const p = underglowNeon.cycle(timeMode); showGpsToast(`Неон днища: ${p.name}`); refreshPhoneUi(); }
    else if (act === 'time') applyTimeOfDay(TIME_MODES[(TIME_MODES.indexOf(timeMode) + 1) % TIME_MODES.length]);
    else if (act === 'weather') { applyWeather(weatherCtrl.cycle()); showGpsToast(`Погода: ${WEATHER_LABELS[weatherCtrl.mode].replace('Y · ', '')}`); }
    else if (act === 'radio') radioSys.cycleStation();
    else if (act === 'photo') photoMode.toggle(true);
  });
});
document.querySelectorAll('#wheelModal .wheel-dock button').forEach(btn => {
  btn.addEventListener('click', () => {
    const act = btn.dataset.wd;
    toggleWheel(false);
    if (act === 'drag402') document.getElementById('phDragBtn')?.click();
    else if (act === 'convoy') document.getElementById('phConvoyBtn')?.click();
    else if (act === 'fso') document.getElementById('phFsoBtn')?.click();
    else if (act === 'donut') document.getElementById('phDonutBtn')?.click();
    else if (act === 'drone') document.getElementById('phDroneBtn')?.click();
    else if (act === 'riviera') document.getElementById('phRivieraBtn')?.click();
    else if (act === 'vice') document.getElementById('phViceBtn')?.click();
    else if (act === 'tour') document.getElementById('phTourBtn')?.click();
  });
});
let ultraGraphics = true;
try { ultraGraphics = localStorage.getItem('krasnodar3d_ultra_v1') !== '0'; } catch {}
if (!ultraGraphics) {
  ssaoPass.enabled = false;
  renderer.setPixelRatio(1.0);
  const qbInit = document.getElementById('phQualBtn');
  if (qbInit) qbInit.textContent = '⚡ Графика: 60 FPS';
}
document.getElementById('phQualBtn')?.addEventListener('click', () => {
  ultraGraphics = !ultraGraphics;
  try { localStorage.setItem('krasnodar3d_ultra_v1', ultraGraphics ? '1' : '0'); } catch {}
  ssaoPass.enabled = ultraGraphics;
  renderer.setPixelRatio(ultraGraphics ? Math.min(window.devicePixelRatio, 2) : 1.0);
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
  const qb = document.getElementById('phQualBtn');
  if (qb) {
    qb.textContent = ultraGraphics ? '💎 Графика: Ультра' : '⚡ Графика: 60 FPS';
    qb.classList.toggle('active', !ultraGraphics);
  }
  showGpsToast(ultraGraphics ? '💎 Графика: Ультра (SSAO + Retina PBR)' : '⚡ Графика: 60 FPS Баланс (макс. плавность)');
});
document.getElementById('fpsBadge')?.addEventListener('click', () => document.getElementById('phQualBtn')?.click());
document.getElementById('phoneBtn')?.addEventListener('click', () => togglePhone());
document.getElementById('phoneCloseBtn')?.addEventListener('click', () => togglePhone(false));
document.getElementById('phAutoBtn')?.addEventListener('click', () => {
  togglePhone(false);
  toggleAutopilot();
});
document.getElementById('phStoryBtn')?.addEventListener('click', () => {
  document.getElementById('phoneTrialList')?.classList.remove('show');
  document.getElementById('phoneSafariList')?.classList.remove('show');
  const list = document.getElementById('phoneStoryList');
  if (list) list.classList.toggle('show');
  refreshPhoneUi();
});
document.getElementById('phTrialBtn')?.addEventListener('click', () => {
  document.getElementById('phoneStoryList')?.classList.remove('show');
  document.getElementById('phoneSafariList')?.classList.remove('show');
  const list = document.getElementById('phoneTrialList');
  if (list) list.classList.toggle('show');
  refreshPhoneUi();
});
document.getElementById('phSafariBtn')?.addEventListener('click', () => {
  document.getElementById('phoneStoryList')?.classList.remove('show');
  document.getElementById('phoneTrialList')?.classList.remove('show');
  const list = document.getElementById('phoneSafariList');
  if (list) list.classList.toggle('show');
  refreshPhoneUi();
});
document.getElementById('phAchToggleBtn')?.addEventListener('click', () => {
  const list = document.getElementById('phoneAchList');
  if (list) list.classList.toggle('show');
  refreshPhoneUi();
});
document.getElementById('phShareStatsBtn')?.addEventListener('click', () => {
  const s = nitroStats.stats;
  const txt = [
    `🏎 КРАСНОДАР VI (25 230 км² · Краснодар → Чёрное море)`,
    `Баланс: ${missions.career.money.toLocaleString('ru-RU')} ₽ · Авто: ${garage.getActiveCarSpec().name}`,
    `Пробег: ${s.totalKm.toFixed(1)} км · Макс: ${s.topKmh} км/ч · 0–100: ${s.bestZero100 > 0 ? s.bestZero100.toFixed(2) + 'с' : '–'}`,
    `Районы: ${garage.state.visited.length}/32 · Солнца: ${activitiesSys.state.suns.length}/30 · Гонки: ${streetRaces.getCompletedCount()}/${STREET_RACES.length}`,
    `Сюжет: ${storySys.getCount()}/${STORY_CONTRACTS.length} · Триалы: ${trialSys.getCompletedCount()}/${TIME_TRIALS.length} · Сафари: ${photoMode.safari?.length || 0}/12 · Трофеи: ${achSys.getCount()}/${ACHIEVEMENTS.length}`,
  ].join('\n');
  navigator.clipboard?.writeText?.(txt).catch(() => {});
  showGpsToast('📋 Карточка рекордов Краснодар VI скопирована в буфер!');
});
document.getElementById('phSnap219Btn')?.addEventListener('click', () => {
  togglePhone(false);
  const prevFrame = photoMode.frameId;
  photoMode.frameId = 'gta6';
  photoMode.capturePostcard();
  photoMode.frameId = prevFrame;
});
document.getElementById('phCallCarBtn')?.addEventListener('click', () => {
  togglePhone(false);
  const px = onFoot ? walker.x : hero.position.x;
  const pz = onFoot ? walker.z : hero.position.z;
  const rp = gpsNav.getNearestRoadPose(px, pz);
  const cx = rp ? rp.x : px + 3.2;
  const cz = rp ? rp.z : pz;
  hero.position.set(cx, groundYAt(cx, cz), cz);
  hero.rotation.set(0, rp ? rp.yaw : walker.yaw, 0);
  speed = 0;
  repairCar();
  audioSys?.playHorn?.(false);
  showGpsToast(`🚗 Механик 123: ${garage.getActiveCarSpec().name} доставлен рядом на ${rp ? rp.street : 'дорогу'}!`);
});
function toggleFocus(force) {
  if (onFoot) {
    focusActive = false;
    return false;
  }
  const want = typeof force === 'boolean' ? force : !focusActive;
  if (want && focusEnergy < 12) {
    showGpsToast('⚡ Фокус восстанавливается…');
    return false;
  }
  focusActive = want;
  showGpsToast(focusActive ? '⚡ ФОКУС ВОЖДЕНИЯ (Slow-Mo 0.38x · N – выкл)' : '⚡ Фокус вождения выключен');
  refreshPhoneUi();
  return focusActive;
}

document.getElementById('phFocusBtn')?.addEventListener('click', () => {
  togglePhone(false);
  toggleFocus();
});
let lastContestAt = -999;
document.getElementById('phContestBtn')?.addEventListener('click', () => {
  togglePhone(false);
  const nowS = clock.elapsedTime;
  if (nowS - lastContestAt < 35) {
    showGpsToast(`🏆 Жюри Сходки 123: следующий зачёт через ${Math.ceil(35 - (nowS - lastContestAt))}с`);
    return;
  }
  lastContestAt = nowS;
  const gs = garage.state;
  let pts = 25; // Base Studio High-Poly Supercar
  if (gs.paintId && gs.paintId !== 'stock') pts += 12;
  if (gs.rimId && gs.rimId !== 'stock') pts += 14;
  if (gs.tintId && gs.tintId !== 'stock') pts += 12;
  if (gs.smokeId && gs.smokeId !== 'stock') pts += 10;
  if (gs.liveryId && gs.liveryId !== 'none') pts += 10;
  if (gs.spoilerOn) pts += 8;
  if (underglowNeon.getPreset().id !== 'off') pts += 12;
  if (stanceIdx !== 0) pts += 10;
  const tuneLvls = (gs.tuning?.engine || 0) + (gs.tuning?.nitro || 0) + (gs.tuning?.drift || 0);
  pts = Math.min(100, pts + Math.min(15, tuneLvls * 4));
  const prize = pts >= 85 ? 5000 : pts >= 65 ? 3000 : 1500;
  const rank = pts >= 85 ? 'КОРОЛЬ СХОДКИ 123!' : pts >= 65 ? 'СТИЛЬНЫЙ ПРОЕКТ!' : 'БАЗОВЫЙ СТОК';
  missions.addMoney(prize);
  audioSys?.playArrivalChime?.();
  if (pts >= 75) {
    fireworkShow.triggerSalvo(hero.position.x, hero.position.z);
  }
  showGpsToast(`🏆 Конкурс стиля: ${pts}/100 · ${rank} +${prize.toLocaleString('ru-RU')} ₽!`);
});
const CAR_MEET_TOUR = [
  { x: -1830,   z: -3945 + PARK_TO_WORLD_Z, yaw:  0.87, name: 'Сходка 123 · Парк Галицкого' },
  { x: -6172,   z: -3118 + PARK_TO_WORLD_Z, yaw: -1.81, name: 'Сходка 123 · Театральная пл.' },
  { x: -76902,  z: 49448 + PARK_TO_WORLD_Z, yaw:  1.55, name: 'Сходка 123 · Геленджик Ривьера' },
  { x: -100048, z: 32048 + PARK_TO_WORLD_Z, yaw: -0.84, name: 'Сходка 123 · Новороссийск Море' },
  { x:  5140,   z:  -712 + PARK_TO_WORLD_Z, yaw: -0.47, name: 'Сходка 123 · OZ Молл' },
  { x:  6635,   z: -2950 + PARK_TO_WORLD_Z, yaw: -1.57, name: 'Сходка 123 · Аэропорт KRR' },
];
let meetTourIdx = 0;
document.getElementById('phMeetBtn')?.addEventListener('click', () => {
  togglePhone(false);
  applyTimeOfDay('night');
  const m = CAR_MEET_TOUR[meetTourIdx % CAR_MEET_TOUR.length];
  meetTourIdx = (meetTourIdx + 1) % CAR_MEET_TOUR.length;
  teleportTo({ x: m.x, z: m.z, yaw: m.yaw, name: m.name, mode: 'car' });
});
document.getElementById('phRunwayBtn')?.addEventListener('click', () => {
  togglePhone(false);
  teleportById('city-airport-runway');
});
document.getElementById('phDragBtn')?.addEventListener('click', () => {
  togglePhone(false);
  teleportById('city-airport-runway');
  speed = 0;
  achSys.unlock('drag_402m');
  duelSys.startDrag402(hero.position.x, hero.position.z, hero.rotation.y);
  refreshPhoneUi();
});
document.getElementById('phSeaBtn')?.addEventListener('click', () => {
  togglePhone(false);
  teleportById('city-novorossiysk');
});
document.getElementById('phGelBtn')?.addEventListener('click', () => {
  togglePhone(false);
  teleportById('city-gelendzhik');
});
document.getElementById('phAnapaBtn')?.addEventListener('click', () => {
  togglePhone(false);
  teleportById('city-anapa');
});
document.getElementById('compassBar')?.addEventListener('click', () => {
  const px = onFoot ? walker.x : hero.position.x;
  const pz = onFoot ? walker.z : hero.position.z;
  const st = document.getElementById('streetName')?.textContent || 'Краснодар';
  const dSea = Math.min(
    Math.hypot(px + 100006, pz - 32014 - PARK_TO_WORLD_Z),
    Math.hypot(px + 76931, pz - 49455 - PARK_TO_WORLD_Z),
    Math.hypot(px + 137195, pz - 12497 - PARK_TO_WORLD_Z)
  ) / 1000;
  const alt = groundYAt(px, pz);
  showGpsToast(`🧭 ${st} · Высота ${alt.toFixed(1)} м · До Чёрного моря: ${dSea.toFixed(1)} км`);
});
document.getElementById('phFireworkBtn')?.addEventListener('click', () => {
  togglePhone(false);
  const px = onFoot ? walker.x : hero.position.x;
  const pz = onFoot ? walker.z : hero.position.z;
  const yaw = onFoot ? walker.yaw : hero.rotation.y;
  const fx = px - Math.sin(yaw) * 72, fz = pz - Math.cos(yaw) * 72;
  fireworkShow.triggerSalvo(fx, fz);
  setTimeout(() => fireworkShow.triggerSalvo(fx + 26, fz - 18), 550);
  setTimeout(() => fireworkShow.triggerSalvo(fx - 26, fz + 18), 1150);
  showGpsToast('🎆 Праздничный 3-волновой Салют 123 в небе!');
});
let garageCamView = 'orbit';
let garageRevTimer = 0;
let autoWeatherCycle = false;
let weatherCycleTimer = 0;
let donutMode = false;
let useMph = false;
document.getElementById('speedBox')?.addEventListener('click', () => {
  useMph = !useMph;
  const uEl = document.getElementById('spUnit');
  if (uEl) uEl.textContent = useMph ? 'MPH' : 'КМ/Ч';
  showGpsToast(useMph ? 'Спидометр: MPH (миль/ч · Vice Style)' : 'Спидометр: КМ/Ч (метрический)');
});
document.getElementById('phDonutBtn')?.addEventListener('click', () => {
  togglePhone(false);
  if (onFoot) toggleWalkMode();
  donutMode = !donutMode;
  document.getElementById('phDonutBtn')?.classList.toggle('active', donutMode);
  if (donutMode) {
    achSys.unlock('donut_king');
    showGpsToast('🍩 Шоу Пятаков 123! Жми W/S или Esc чтобы остановить');
  } else {
    showGpsToast('🍩 Шоу Пятаков завершено');
  }
});
document.querySelectorAll('#garageCamBar button[data-gcam]').forEach(btn => {
  btn.addEventListener('click', () => {
    garageCamView = btn.dataset.gcam || 'orbit';
    document.querySelectorAll('#garageCamBar button[data-gcam]').forEach(b => b.classList.toggle('active', b === btn));
  });
});
document.querySelectorAll('#garageTabBar button[data-gtab]').forEach(btn => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.gtab;
    document.querySelectorAll('#garageTabBar button[data-gtab]').forEach(b => b.classList.toggle('active', b === btn));
    document.getElementById('gPaneCars')?.classList.toggle('show', tab === 'cars');
    document.getElementById('gPaneStyle')?.classList.toggle('show', tab === 'style');
    document.getElementById('gPaneTune')?.classList.toggle('show', tab === 'tune');
  });
});
document.getElementById('garageRevBtn')?.addEventListener('click', () => {
  garageRevTimer = 1.35;
  backfireTimer = 0.65;
  audioSys?.playTurboFlutter?.();
  audioSys?.playBackfirePop?.();
  setTimeout(() => audioSys?.playBackfirePop?.(), 220);
  setTimeout(() => audioSys?.playBackfirePop?.(), 440);
  showGpsToast(`🔊 ${garage.getActiveExhaustSpec().name}: прогазовка на стенде!`);
});
document.getElementById('garagePhotoBtn')?.addEventListener('click', () => {
  garage.toggle(false);
  photoMode.toggle(true);
  document.querySelector('#photoPresets button[data-ppr="hero"]')?.click();
});
document.getElementById('phAutoWeatherBtn')?.addEventListener('click', () => {
  autoWeatherCycle = !autoWeatherCycle;
  weatherCycleTimer = 0;
  refreshPhoneUi();
  showGpsToast(autoWeatherCycle ? '🌦 Динамическая погода Кубани ВКЛ' : '🌦 Авто-смена погоды выкл');
});
let telemOpen = false;
let prevSpeedForG = 0;
let smoothLatG = 0, smoothLongG = 0;
let fpvDrone = { active: false, x: 0, y: 18, z: 0, yaw: 0, pitch: -0.22 };
function toggleFpvDrone(force) {
  const next = typeof force === 'boolean' ? force : !fpvDrone.active;
  fpvDrone.active = next;
  if (next) {
    const px = onFoot ? walker.x : hero.position.x;
    const pz = onFoot ? walker.z : hero.position.z;
    const py = groundYAt(px, pz);
    fpvDrone.x = px;
    fpvDrone.y = py + 16;
    fpvDrone.z = pz;
    fpvDrone.yaw = onFoot ? walker.yaw : hero.rotation.y;
    fpvDrone.pitch = -0.24;
    achSys.unlock('drone_fpv');
    showGpsToast('🛸 FPV Дрон-камера: WASD полёт · Space/Shift высота · Мышь обзор · Esc выход');
  } else {
    document.getElementById('driftPill')?.classList.remove('show');
    showGpsToast('🛸 Дрон-камера выключена');
  }
  const db = document.getElementById('phDroneBtn');
  if (db) db.classList.toggle('active', fpvDrone.active);
}
document.getElementById('phDroneBtn')?.addEventListener('click', () => {
  togglePhone(false);
  toggleFpvDrone();
});
document.getElementById('phTelemBtn')?.addEventListener('click', () => {
  telemOpen = !telemOpen;
  document.getElementById('telemHud')?.classList.toggle('show', telemOpen);
  const tb = document.getElementById('phTelemBtn');
  if (tb) tb.classList.toggle('active', telemOpen);
  showGpsToast(telemOpen ? '📊 Телеметрия 123 включена (G-Force + RPM)' : '📊 Телеметрия скрыта');
});
document.getElementById('phHudBtn')?.addEventListener('click', () => {
  togglePhone(false);
  document.body.classList.toggle('hud-hidden');
  showGpsToast(document.body.classList.contains('hud-hidden') ? 'Кино-режим: HUD скрыт (H – вернуть)' : 'HUD включён');
});
document.querySelectorAll('#phQuickCars button').forEach(btn => {
  btn.addEventListener('click', () => {
    const id = btn.dataset.qcar;
    if (!id) return;
    const isOwned = garage.state.owned.includes(id);
    garage.selectCar(id, !isOwned);
    refreshPhoneUi();
  });
});
document.querySelectorAll('#phQuickMood button').forEach(btn => {
  btn.addEventListener('click', () => {
    if (btn.dataset.qtime) {
      applyTimeOfDay(btn.dataset.qtime);
      refreshPhoneUi();
    }
  });
});
document.querySelectorAll('#phQuickWeather button').forEach(btn => {
  btn.addEventListener('click', () => {
    if (btn.dataset.qweather) {
      applyWeather(btn.dataset.qweather);
      refreshPhoneUi();
      showGpsToast(`Погода: ${(WEATHER_LABELS[btn.dataset.qweather] || btn.dataset.qweather).replace('Y · ', '')}`);
    }
  });
});
document.getElementById('phSunCard')?.addEventListener('click', () => {
  togglePhone(false);
  const px = onFoot ? walker.x : hero.position.x;
  const pz = onFoot ? walker.z : hero.position.z;
  const ns = activitiesSys.getNearestUncollectedSun?.(px, pz);
  if (!ns) {
    showGpsToast('☀ Все 30 Золотых Солнц Кубани уже собраны!');
    return;
  }
  buildGpsRouteTo({ x: ns.wx, z: ns.wz, name: `☀ ${ns.name}` });
});
document.getElementById('phDistCard')?.addEventListener('click', () => {
  togglePhone(false);
  const px = onFoot ? walker.x : hero.position.x;
  const pz = onFoot ? walker.z : hero.position.z;
  const nd = garage.getNearestUnvisitedDistrict?.(px, pz);
  if (!nd) {
    showGpsToast('📍 Все 32 района Кубани и Ривьеры уже открыты!');
    return;
  }
  buildGpsRouteTo({ x: nd.wx, z: nd.wz, name: `📍 ${nd.name}` });
});
document.getElementById('phJumpCard')?.addEventListener('click', () => {
  togglePhone(false);
  const px = onFoot ? walker.x : hero.position.x;
  const pz = onFoot ? walker.z : hero.position.z;
  const nj = activitiesSys.getNearestUncompletedJump?.(px, pz);
  if (!nj) {
    showGpsToast('🚀 Все 17 трамплинов пройдены!');
    return;
  }
  buildGpsRouteTo({ x: nj.wx, z: nj.wz, name: `🚀 ${nj.name}` });
});
document.getElementById('phTrapCard')?.addEventListener('click', () => {
  togglePhone(false);
  const px = onFoot ? walker.x : hero.position.x;
  const pz = onFoot ? walker.z : hero.position.z;
  const nt = activitiesSys.getNearestUncompletedTrap?.(px, pz);
  if (!nt) {
    showGpsToast('⚡ Все 15 радаров скорости пробиты!');
    return;
  }
  buildGpsRouteTo({ x: nt.wx, z: nt.wz, name: `⚡ ${nt.name}` });
});
document.getElementById('phRacesCard')?.addEventListener('click', () => {
  togglePhone(false);
  streetRaces.toggleModal(true);
});
document.getElementById('phSafariCard')?.addEventListener('click', () => {
  togglePhone(false);
  const px = onFoot ? walker.x : hero.position.x;
  const pz = onFoot ? walker.z : hero.position.z;
  const sp = photoMode.getNearestUnphotographedSpot?.(px, pz);
  if (!sp) { showGpsToast('📸 Все 12 точек Фото-Сафари отсняты!'); return; }
  buildGpsRouteTo({ x: sp.wx, z: sp.wz, name: `📸 Фото-Сафари: ${sp.name}` });
});
document.getElementById('phDriftZCard')?.addEventListener('click', () => {
  togglePhone(false);
  const px = onFoot ? walker.x : hero.position.x;
  const pz = onFoot ? walker.z : hero.position.z;
  const dz = activitiesSys.getNearestUncompletedDriftZone?.(px, pz);
  if (!dz) { showGpsToast('💨 Все 8 дрифт-зон покорены!'); return; }
  buildGpsRouteTo({ x: dz.wx, z: dz.wz, name: `💨 ${dz.name}` });
});
document.getElementById('phHomeCard')?.addEventListener('click', () => {
  togglePhone(false);
  const homeTp = CITY_TELEPORTS.find(t => t.id === 'city-kubanskaya-street');
  if (homeTp) buildGpsRouteTo({ x: homeTp.parkX, z: homeTp.parkZ + PARK_TO_WORLD_Z, name: '🏠 Дом · ул. Кубанская' });
});
document.getElementById('phSeaCard')?.addEventListener('click', () => {
  togglePhone(false);
  const seaTp = CITY_TELEPORTS.find(t => t.id === 'city-novorossiysk');
  if (seaTp) buildGpsRouteTo({ x: seaTp.parkX, z: seaTp.parkZ + PARK_TO_WORLD_Z, name: '🌊 Чёрное море · Новороссийск' });
});
document.getElementById('phPitCard')?.addEventListener('click', () => {
  togglePhone(false);
  const px = onFoot ? walker.x : hero.position.x;
  const pz = onFoot ? walker.z : hero.position.z;
  let best = null, bestD = Infinity;
  for (const ps of PIT_STOPS) {
    const wx = ps.px, wz = ps.pz + PARK_TO_WORLD_Z;
    const d = Math.hypot(wx - px, wz - pz);
    if (d < bestD) { bestD = d; best = { wx, wz, name: ps.name }; }
  }
  if (best) buildGpsRouteTo({ x: best.wx, z: best.wz, name: `⛽ ${best.name}` });
});
document.getElementById('phRandBtn')?.addEventListener('click', () => {
  togglePhone(false);
  const pool = CITY_TELEPORTS.filter(tp => tp.hero);
  const pick = pool[Math.floor(Math.random() * pool.length)];
  if (pick) {
    teleportById(pick.id);
    showGpsToast(`🎲 Телепорт по краю: ${pick.name}!`);
  }
});
document.getElementById('phEventBtn')?.addEventListener('click', () => {
  togglePhone(false);
  activitiesSys.triggerRandomEvent(hero.position.x, hero.position.z);
});
document.getElementById('phRepairBtn')?.addEventListener('click', () => {
  togglePhone(false);
  const cost = 500;
  if (missions.career.money >= cost) missions.addMoney(-cost);
  repairCar();
  nitroStats.refillNitro();
  focusEnergy = 100;
  audioSys?.playTurboFlutter?.();
  showGpsToast('🛠 Мобильный Пит-Стоп 123: Авто 100% + Полный N2O и Фокус!');
});
document.getElementById('phFsoBtn')?.addEventListener('click', () => {
  togglePhone(false);
  const next = heroHeadlights.getBeamMode() === 'fso' ? 'auto' : 'fso';
  heroHeadlights.setBeamMode(next);
  document.getElementById('phFsoBtn')?.classList.toggle('active', next === 'fso');
  showGpsToast(next === 'fso' ? '🚨 Вспышки ФСО 123 ВКЛ · трафик уступает полосу!' : 'Фары: Авто');
});
document.getElementById('phConvoyBtn')?.addEventListener('click', () => {
  togglePhone(false);
  if (onFoot) toggleWalkMode();
  convoySys.toggle(hero.position.x, hero.position.z, hero.rotation.y).then(() => {
    const cb = document.getElementById('phConvoyBtn');
    if (cb) {
      cb.classList.toggle('active', convoySys.isActive());
      cb.textContent = convoySys.getFormationLabel();
    }
  });
});
document.getElementById('phRivieraBtn')?.addEventListener('click', () => {
  togglePhone(false);
  applyTimeOfDay('sunset');
  applyWeather('clear');
  teleportById('city-gelendzhik');
  convoySys.toggle(hero.position.x, hero.position.z, hero.rotation.y, true).then(() => {
    const cb = document.getElementById('phConvoyBtn');
    if (cb) {
      cb.classList.toggle('active', convoySys.isActive());
      cb.textContent = convoySys.getFormationLabel();
    }
  });
  setCameraMode('cinematic');
  buildGpsRouteTo({ x: -100006.7, z: 32014.3 + PARK_TO_WORLD_Z, name: 'Новороссийск · Крейсер «Михаил Кутузов»' });
  toggleAutopilot(true);
  showGpsToast('🌴 Тур по Черноморской Ривьере: Геленджик → Новороссийск в конвое суперкаров 123!');
});
document.getElementById('phViceBtn')?.addEventListener('click', () => {
  togglePhone(false);
  applyTimeOfDay('night');
  applyWeather('rain');
  underglowNeon.setById('cyan', 'night');
  if (radioSys.stationIndex <= 0) radioSys.setStationById('synthwave');
  heroHeadlights?.setBulbTint?.(0xff48c8);
  refreshPhoneUi();
  showGpsToast('🌴 Вайб GTA VI активирован: Ночь · Мокрый неон · 102.7 FM Synthwave!');
});
document.getElementById('phDirBtn')?.addEventListener('click', () => {
  togglePhone(false);
  autoDirector = !autoDirector;
  autoDirectorTimer = 0;
  document.getElementById('phDirBtn')?.classList.toggle('active', autoDirector);
  showGpsToast(autoDirector ? '🎬 Режиссёр GTA VI ВКЛ: авто-смена ракурсов каждые 8с (F8 – выкл)' : '🎬 Режиссёр GTA VI выключен');
});
document.getElementById('phTourBtn')?.addEventListener('click', () => {
  togglePhone(false);
  if (onFoot) toggleWalkMode();
  const atSea = hero.position.x < -68000;
  const tourIds = atSea
    ? ['city-novorossiysk', 'city-gelendzhik', 'city-anapa']
    : ['city-galitsky', 'city-alexandrovsky', 'city-kissing-bridge', 'city-avrora', 'city-christmas-cathedral', 'city-airport-krr', 'city-mega-adygeya', 'city-krasnaya-ploshchad'];
  const pickId = tourIds[Math.floor(Math.random() * tourIds.length)];
  const tp = CITY_TELEPORTS.find(t => t.id === pickId);
  if (tp) {
    buildGpsRouteTo({ x: tp.parkX, z: tp.parkZ + PARK_TO_WORLD_Z, name: tp.name });
    setCameraMode('cinematic');
    toggleAutopilot(true);
    if (radioSys.getStation().id === 'off') radioSys.setStationById('synthwave');
    showGpsToast(`🎬 Авто-экскурсия в «${tp.name}» (Кино-камера + Автопилот + 102.7 FM)`);
  }
});
document.getElementById('phOutfitBtn')?.addEventListener('click', () => {
  const o = activitiesSys.cycleOutfit();
  showGpsToast(`👕 Образ персонажа: ${o.name}`);
});
document.getElementById('phDuelBtn')?.addEventListener('click', () => {
  togglePhone(false);
  if (onFoot) toggleWalkMode();
  duelSys.startDuel(hero.position.x, hero.position.z);
  refreshPhoneUi();
});
document.getElementById('phNeonBtn')?.addEventListener('click', () => {
  const p = underglowNeon.cycle(timeMode);
  showGpsToast(`Неон днища: ${p.name}`);
  refreshPhoneUi();
});
document.getElementById('phAutoCycleBtn')?.addEventListener('click', () => {
  autoDayCycle = !autoDayCycle;
  dayCycleTimer = 0;
  showGpsToast(autoDayCycle ? 'Авто-цикл дня и ночи включён (смена каждые 75с)' : 'Авто-цикл дня выключен');
  refreshPhoneUi();
});
document.getElementById('phRadioBtn')?.addEventListener('click', () => {
  const rl = document.getElementById('phoneRadioList');
  if (rl) rl.classList.toggle('show');
  refreshPhoneUi();
});
document.getElementById('phRadioVolBtn')?.addEventListener('click', () => {
  const lbl = radioSys.cycleVolume();
  const b = document.getElementById('phRadioVolBtn');
  if (b) b.textContent = `🔊 Громк.: ${lbl}`;
  showGpsToast(`Громкость радио: ${lbl}`);
});
const CRUISE_SPEEDS = [0, 60, 90, 120, 150];
let cruiseIdx = 0;
function updateCruisePill() {
  const kmh = CRUISE_SPEEDS[cruiseIdx];
  const pill = document.getElementById('cruisePill');
  const txt = document.getElementById('cruiseValTxt');
  if (pill) pill.classList.toggle('show', kmh > 0 && !onFoot);
  if (txt) txt.textContent = `🛣 ${kmh}`;
}
function cycleCruiseControl(step = 1) {
  cruiseIdx = (cruiseIdx + step + CRUISE_SPEEDS.length) % CRUISE_SPEEDS.length;
  const kmh = CRUISE_SPEEDS[cruiseIdx];
  const btn = document.getElementById('phCruiseBtn');
  if (btn) btn.textContent = kmh > 0 ? `🛣 Круиз: ${kmh} км/ч` : '🛣 Круиз: Выкл';
  updateCruisePill();
  showGpsToast(kmh > 0 ? `🛣 Круиз-контроль: ${kmh} км/ч (тормоз сбрасывает)` : '🛣 Круиз-контроль выключен');
}
document.getElementById('phCruiseBtn')?.addEventListener('click', () => cycleCruiseControl(1));
document.getElementById('phExhaustBtn')?.addEventListener('click', () => {
  const curIdx = EXHAUST_MODES.findIndex(e => e.id === (garage.state.exhaustId || 'stock'));
  const next = EXHAUST_MODES[(curIdx + 1) % EXHAUST_MODES.length];
  garage.selectExhaust(next.id);
  backfireTimer = 0.45;
  audioSys?.playBackfirePop?.();
  refreshPhoneUi();
});
document.getElementById('cruiseMinusBtn')?.addEventListener('click', () => cycleCruiseControl(-1));
document.getElementById('cruisePlusBtn')?.addEventListener('click', () => cycleCruiseControl(1));

const STANCE_MODES = [
  { id: 'stock', name: 'Сток',        y:  0.00  },
  { id: 'sport', name: 'Спорт -7 см', y: -0.07  },
  { id: 'bpan',  name: 'БПАН 123',    y: -0.13  },
  { id: 'cross', name: 'Кросс +11 см',y:  0.11  },
];
let stanceIdx = 0;
let backfireTimer = 0;
let wasHighGas = false;
function cycleAirSuspension() {
  stanceIdx = (stanceIdx + 1) % STANCE_MODES.length;
  const st = STANCE_MODES[stanceIdx];
  audioSys?.playAirSuspensionHiss?.();
  const btn = document.getElementById('phStanceBtn');
  if (btn) btn.textContent = `⬇ Пневма: ${st.name}`;
  showGpsToast(`💨 Пневмоподвеска 123: ${st.name}`);
}

document.getElementById('phStanceBtn')?.addEventListener('click', cycleAirSuspension);
document.getElementById('phTrafficBtn')?.addEventListener('click', () => {
  if (!cityLife) return;
  const m = cityLife.cycleTrafficMode();
  const lbl = m === 'light' ? 'Свободно' : m === 'rush' ? 'Час пик' : 'Норма';
  const btn = document.getElementById('phTrafficBtn');
  if (btn) btn.textContent = `🚦 Трафик: ${lbl}`;
  showGpsToast(`🚦 Плотность трафика: ${lbl}`);
});
document.getElementById('phWeatherBtn')?.addEventListener('click', () => {
  applyWeather(weatherCtrl.cycle());
  showGpsToast(`Погода: ${WEATHER_LABELS[weatherCtrl.mode].replace('Y · ', '')}`);
});
document.getElementById('phPoliceBtn')?.addEventListener('click', () => {
  togglePhone(false);
  const nextW = wantedSys.stars === 0 ? 2 : wantedSys.stars < 4 ? 4 : wantedSys.stars === 4 ? 5 : 0;
  if (nextW === 0) {
    wantedSys.clearWanted('Розыск снят (Смартфон 123)');
  } else {
    wantedSys.setWanted(nextW, nextW === 5 ? '🚨 КОД КРАСНЫЙ 5★: ОМОН + ВЕРТОЛЁТ ДПС!' : `Вызов экипажей ДПС ${nextW}★`);
  }
  const pb = document.getElementById('phPoliceBtn');
  if (pb) pb.textContent = nextW === 0 ? '★ Тест ДПС 2★' : nextW < 5 ? `★ Усилить ДПС (${nextW}★)` : '★ Снять розыск 0★';
});

function isOnSolnechnyBridge(wx, wz) {
  const dx = PARK_BRIDGE.x1 - PARK_BRIDGE.x0;
  const dz = PARK_BRIDGE.z1 - PARK_BRIDGE.z0;
  const lenSq = dx * dx + dz * dz;
  const t = ((wx - PARK_BRIDGE.x0) * dx + (wz - PARK_BRIDGE.z0) * dz) / lenSq;
  if (t < -0.10 || t > 1.08) return false;
  const px = PARK_BRIDGE.x0 + t * dx;
  const pz = PARK_BRIDGE.z0 + t * dz;
  return Math.hypot(wx - px, wz - pz) < 7.8;
}

function isNearPark(wx, wz) {
  const inPark = wx > -520 && wx < 490 && wz > -192 && wz < 520;
  if (!inPark) return false;
  return !(wx < -148 && wz < 29);
}

function isNearKrasnaya(wx, wz) {
  return Math.abs(wx - KRASNAYA_WORLD_X) < 440 && Math.abs(wz - KRASNAYA_WORLD_Z) < 840;
}

function groundYAt(wx, wz) {
  if (isOnSolnechnyBridge(wx, wz)) {
    // Smoothly ramp onto bridge deck height (0.43m) over Staraya Kuban
    const dx = PARK_BRIDGE.x1 - PARK_BRIDGE.x0;
    const dz = PARK_BRIDGE.z1 - PARK_BRIDGE.z0;
    const t = Math.max(0, Math.min(1, ((wx - PARK_BRIDGE.x0) * dx + (wz - PARK_BRIDGE.z0) * dz) / (dx * dx + dz * dz)));
    const edge = Math.min(t, 1 - t) * 8.0;
    const ramp = Math.max(0, Math.min(1, edge));
    const base = elevation ? elevation.heightWorld(wx, wz) : 0;
    return Math.max(base, 0.43 * ramp);
  }
  return elevation ? elevation.heightWorld(wx, wz) : 0;
}

function isBlockedWorld(wx, wz) {
  // Overall expanded ~25,230 km^2 (197x128 km! Black Sea Golden Triangle!) Anapa -141824 .. Ust-Labinsk +55296, Timashevsk -73728 .. Gelendzhik +54272
  if (wx < -141800 || wx > 55270 || wz < -73400 || wz > 54700) return true;
  if (isOnSolnechnyBridge(wx, wz)) return false;

  if (isNearPark(wx, wz)) {
    for (const b of parkBBoxes) {
      if (wx > b.minX && wx < b.maxX && wz > b.minZ && wz < b.maxZ) return true;
    }
    return false;
  }

  if (krasnayaGroup && isNearKrasnaya(wx, wz)) {
    const lx = wx - KRASNAYA_WORLD_X;
    const lz = wz - KRASNAYA_WORLD_Z;
    for (const b of krasnayaBBoxes) {
      if (lx > b.minX && lx < b.maxX && lz > b.minZ && lz < b.maxZ) return true;
    }
    return false;
  }

  if (cityV3.coversParkPoint(wx, wz - PARK_TO_WORLD_Z)) {
    if (cityV3.isBlockedWorld(wx, wz, onFoot ? 0.55 : 0.95)) return true;
    // Inside CityTile v3 coverage, rely on exact polygonal buildings + water only (no coarse CTY3 AABB/fence ghost walls!)
    return parkStream.sampleCityCellWorld(wx, wz) === 4;
  }

  if (cityV3.isBlockedWorld(wx, wz, onFoot ? 0.55 : 0.95)) return true;
  return parkStream.isBlockedWorld(wx, wz);
}

/** Lazily load & mount the detailed PBR Krasnaya Street Hero district at (-6002, y, -3871) */
function ensureKrasnayaHero() {
  if (krasnayaLoadPromise) return krasnayaLoadPromise;
  krasnayaLoadPromise = fetch('./assets/krasnaya-real-osm.json')
    .then(r => r.json())
    .then(osm => {
      krasnayaOsmData = osm;
      const g = new THREE.Group();
      const baseY = elevation ? elevation.krasnayaBaseY : 7.61;
      g.position.set(KRASNAYA_WORLD_X, baseY, KRASNAYA_WORLD_Z);
      worldRoot.add(g);
      krasnayaGroup = g;

      // Wet planar reflector scoped to Krasnaya Street (toggled visible only when nearby)
      const reflector = new Reflector(new THREE.PlaneGeometry(840, 1620), {
        clipBias: 0.004,
        textureWidth: Math.min(window.innerWidth, 1024),
        textureHeight: Math.min(window.innerHeight, 1024),
        color: 0x5c6a80,
      });
      reflector.rotation.x = -Math.PI / 2;
      reflector.position.y = 0.0;
      g.add(reflector);
      krasnayaReflector = reflector;

      const baseGround = new THREE.Mesh(
        new THREE.PlaneGeometry(840, 1620),
        new THREE.MeshStandardMaterial({ color: 0x161a20, roughness: 0.88, metalness: 0.05, transparent: true, opacity: 0.88 })
      );
      baseGround.rotation.x = -Math.PI / 2;
      baseGround.position.y = 0.006;
      g.add(baseGround);

      // Suppress generic Hero Krasnaya OSM boxes where handcrafted Hero Landmarks (Circus, Avrora) stand
      const heroLandmarkExcl = [
        [-6228.4 - KRASNAYA_PARK_X, -3706.4 - KRASNAYA_PARK_Z, 48], // Krasnodar State Circus
        [-5841.6 - KRASNAYA_PARK_X, -4604.9 - KRASNAYA_PARK_Z, 58], // Avrora Cinema & Aurora plaza
      ];
      const filteredKrasnayaBlds = (osm.buildings || []).filter(b => {
        if (!b.pts || !b.pts.length) return true;
        let sx = 0, sz = 0;
        for (const p of b.pts) { sx += p[0]; sz += p[1]; }
        const bx = sx / b.pts.length, bz = sz / b.pts.length;
        for (const [ex, ez, er] of heroLandmarkExcl) {
          if ((bx - ex) ** 2 + (bz - ez) ** 2 < er * er) return false;
        }
        return true;
      });

      // Detailed PBR facades + 20 real storefronts + retail bays
      krasnayaBBoxes = buildDistrictBuildings(g, filteredKrasnayaBlds, wallPBR);
      buildKrasnayaStorefronts(g, osm.storefronts);
      buildStreetfrontRetailBays(g, filteredKrasnayaBlds, osm.storefronts);

      // OSM roads, curbs, lane markings, sidewalks, zebra crossings, parks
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
          map: asphPBR.map, normalMap: asphPBR.normalMap, normalScale: new THREE.Vector2(1.3, 1.3),
          roughnessMap: asphPBR.roughnessMap, roughness: 0.20, metalness: 0.22,
          color: 0x3b424e, transparent: true, opacity: 0.68,
        });
        g.add(new THREE.Mesh(mergeGeometries(roadGeos, false), rMat));
      }
      if (curbGeos.length) {
        g.add(new THREE.Mesh(mergeGeometries(curbGeos, false), new THREE.MeshStandardMaterial({ color: 0x625e59, roughness: 0.52 })));
      }
      if (markGeos.length) {
        g.add(new THREE.Mesh(mergeGeometries(markGeos, false), new THREE.MeshStandardMaterial({ color: 0xe6ebf2, roughness: 0.34, transparent: true, opacity: 0.78 })));
      }
      for (const w of osm.walks) walkGeos.push(buildRibbon(w.pts, w.w, 0.030, 0.24));
      if (walkGeos.length) {
        const wMat = new THREE.MeshStandardMaterial({
          map: pavePBR.map, normalMap: pavePBR.normalMap, normalScale: new THREE.Vector2(1.2, 1.2),
          roughnessMap: pavePBR.roughnessMap, roughness: 0.34, metalness: 0.10,
          color: 0x686460, transparent: true, opacity: 0.84,
        });
        g.add(new THREE.Mesh(mergeGeometries(walkGeos, false), wMat));
      }
      for (const cr of osm.crossings) crossGeos.push(buildRibbon(cr.pts, cr.w, 0.036, 0.25));
      if (crossGeos.length) {
        const zCan = document.createElement('canvas'); zCan.width = 64; zCan.height = 64;
        const zCtx = zCan.getContext('2d');
        zCtx.fillStyle = 'rgba(0,0,0,0)'; zCtx.fillRect(0, 0, 64, 64);
        zCtx.fillStyle = '#edf1f7'; zCtx.fillRect(0, 0, 32, 64);
        const zTex = new THREE.CanvasTexture(zCan); zTex.wrapS = zTex.wrapT = THREE.RepeatWrapping;
        g.add(new THREE.Mesh(mergeGeometries(crossGeos, false), new THREE.MeshStandardMaterial({ map: zTex, transparent: true, opacity: 0.86, roughness: 0.3 })));
      }
      for (const pts of osm.parks) {
        if (pts.length < 3) continue;
        const sh = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
        const pg = new THREE.ShapeGeometry(sh); pg.rotateX(-Math.PI / 2); pg.translate(0, 0.016, 0);
        parkGeos.push(pg);
      }
      if (parkGeos.length) {
        g.add(new THREE.Mesh(mergeGeometries(parkGeos, false), new THREE.MeshStandardMaterial({ color: 0x162618, roughness: 0.86 })));
      }

      // Festive garlands along Alexandrovsky Boulevard
      const garlandPts = [];
      const axCos = Math.cos(0.23), axSin = Math.sin(0.23);
      for (let s = -340; s <= 340; s += 20) {
        const cx = -s * axSin, cz = s * axCos;
        [-15.5, 15.5].forEach(lat => {
          const px = cx + lat * axCos, pz = cz + lat * axSin;
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 8.0, 7), poleMat);
          pole.position.set(px, 4.0, pz); g.add(pole);
          const globe = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), bulbMat);
          globe.position.set(px, 8.1, pz); g.add(globe);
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
      g.add(new THREE.Points(gGeo, new THREE.PointsMaterial({ color: 0xffd27a, size: 0.24, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false })));

      (osm.junctions || []).forEach(([jx, jz], idx) => {
        buildTrafficLight(g, jx + 7.5, jz + 7.5, idx % 2);
        buildTrafficLight(g, jx - 7.5, jz - 7.5, (idx + 1) % 2);
      });
      (osm.stops || []).forEach(st => buildBusStop(g, st.x, st.z, st.yaw));
      const kJets = buildBoulevardAndArch(g, wallPBR, pavePBR, osm.fountains || []);
      fountainJets.push(...kJets);
      buildLampHalos(g);
      buildStreetMicroDetails(g, osm.crossings || [], osm.junctions || [], {
        red: tlRedMeshes, yellow: tlYellowMeshes, green: tlGreenMeshes,
      });
      traffic = spawnCityTraffic(g, osm.roads);
      krasnayaParked = spawnParkedCars(g, osm.roads, osm.junctions, osm.crossings);
      buildBoulevardTreesAndBenches(g, osm.parks);

      const blvdTrees = [];
      for (let s = -220; s <= 220; s += 26) {
        if (Math.abs(s) < 22) continue;
        blvdTrees.push([-s * axSin - 10.2 * axCos, s * axCos - 10.2 * axSin, 0.88]);
        blvdTrees.push([-s * axSin + 10.2 * axCos, s * axCos + 10.2 * axSin, 0.88]);
      }
      spawnRealTrees(g, gltfLoader, blvdTrees).catch(() => {});
      return g;
    })
    .catch(err => {
      console.error('Failed to mount Krasnaya Hero district:', err);
      krasnayaLoadPromise = null;
      return null;
    });
  return krasnayaLoadPromise;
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
  if (isHero) {
    const tailGlow = new THREE.PointLight(0xff1e10, 3.2, 7.5, 2.0);
    tailGlow.position.set(0, 0.72, 2.45); car.add(tailGlow);
    const headSpot = new THREE.SpotLight(0xeef4ff, 14, 38, Math.PI / 4.4, 0.72, 1.7);
    headSpot.position.set(0, 0.74, -2.1);
    headSpot.target.position.set(0, 0.0, -26);
    car.add(headSpot); car.add(headSpot.target);
  }
  return { car, wheels, frontWheels };
}

function updateActiveTab(wx, wz) {
  const tSol = document.getElementById('tabSolnechny');
  const tKras = document.getElementById('tabKrasnaya');
  const tGal = document.getElementById('tabGalitsky');
  const tSea = document.getElementById('tabSea');
  [tSol, tKras, tGal, tSea].forEach(el => el?.classList.remove('active'));
  if (wx < -68000) tSea?.classList.add('active');
  else if (isNearPark(wx, wz)) tSol?.classList.add('active');
  else if (Math.hypot(wx - KRASNAYA_WORLD_X, wz - KRASNAYA_WORLD_Z) < 1300) tKras?.classList.add('active');
  else if (Math.hypot(wx - (-1826), wz - (-3978 + PARK_TO_WORLD_Z)) < 1100) tGal?.classList.add('active');
}

async function teleportTo({ x, z, yaw = 0, name = '', mode = null, time = null }) {
  teleportPullIn = 1.0;
  autoCruise = false;
  if (cruiseIdx !== 0) {
    cruiseIdx = 0;
    const cbtn = document.getElementById('phCruiseBtn');
    if (cbtn) cbtn.textContent = '🛣 Круиз: Выкл';
    updateCruisePill();
  }
  donutMode = false;
  document.getElementById('phDonutBtn')?.classList.remove('active');
  speed = 0;
  driftAngle = 0;
  bodyRoll = 0;
  bodyPitch = 0;
  camOrbit = 0;
  smoothCamYaw = yaw;
  if (mode === 'foot') onFoot = true;
  else if (mode === 'car') onFoot = false;

  rebaseOriginIfNeeded(x, z, true);
  const gy = groundYAt(x, z);

  if (onFoot) {
    walker.x = x;
    walker.z = z;
    walker.yaw = yaw;
    // Keep hero car nearby (except when inside Solnechny Island where car stays before bridge)
    if (!isNearPark(x, z)) {
      hero.position.set(x + Math.cos(yaw) * 3.0, gy, z - Math.sin(yaw) * 3.0);
      hero.rotation.set(0, yaw, 0);
    }
  } else {
    hero.position.set(x, gy, z);
    hero.rotation.set(0, yaw, 0);
    walker.x = x;
    walker.z = z;
    walker.yaw = yaw;
  }

  currentStartPose = { x, z, yaw, mode: onFoot ? 'foot' : 'car' };
  const btn = document.getElementById('modeBtn');
  if (btn) btn.textContent = onFoot ? 'E · В машину' : 'E · Пешком';
  if (name) {
    lastKnownPlace = name;
    document.getElementById('streetName').textContent = name;
  }
  const altEl = document.getElementById('altVal');
  if (altEl) altEl.textContent = `${gy >= 0 ? '+' : ''}${gy.toFixed(1)} м рельеф`;
  updateActiveTab(x, z);

  if (time && TIME_MODES.includes(time)) applyTimeOfDay(time);
  if (Math.hypot(x - KRASNAYA_WORLD_X, z - KRASNAYA_WORLD_Z) < 1500) {
    await ensureKrasnayaHero();
  }
  await Promise.all([
    parkStream.ensureReadyAround(x, z, 2200),
    cityV3.ensureReadyAround(x, z, 2400),
  ]);
}

function teleportById(id) {
  const tp = CITY_TELEPORTS.find(t => t.id === id);
  if (!tp) return Promise.resolve();
  return teleportTo({
    x: tp.parkX,
    z: tp.parkZ + PARK_TO_WORLD_Z,
    yaw: tp.yaw,
    name: tp.name,
    mode: tp.mode,
  });
}

const cityMap = createCityMapOverlay({
  onTeleport: target => { teleportTo(target); },
  onRoute: target => { buildGpsRouteTo(target); },
  getPlayerPose: () => (onFoot
    ? { x: walker.x, z: walker.z, yaw: walker.yaw }
    : { x: hero.position.x, z: hero.position.z, yaw: hero.rotation.y }),
  drawRouteOverlay: (ctx, toCanvas) => gpsNav.drawOnCityMap(ctx, toCanvas),
  onClearRoute: () => { gpsNav.clearRoute(); updateGpsHud(null); },
  searchStreets: (q, lim) => gpsNav.searchStreets(q, lim),
  getStatsSummary: () => `📍 ${garage.state.visited.length}/32 · ☀ ${activitiesSys.state.suns.length}/30 · 🚀 ${Object.keys(activitiesSys.state.jumps).length}/17 · 🏁 ${streetRaces.getCompletedCount()}/${STREET_RACES.length} · 📜 ${storySys.getCount()}/${STORY_CONTRACTS.length}`,
  getStoryTarget: () => storySys.active?.spec?.gpsTarget || null,
});

document.getElementById('gpsClearBtn')?.addEventListener('click', () => {
  gpsNav.clearRoute();
  updateGpsHud(null);
  cityMap.redraw();
});

function setCameraMode(mode) {
  if (!CAM_MODES.includes(mode)) return;
  camMode = mode;
  camOrbit = 0;
  document.body.classList.toggle('cinema-bars', mode === 'cinematic');
  const el = document.getElementById('camBtn');
  if (el) el.textContent = CAM_LABELS[camMode];
}
document.getElementById('camBtn')?.addEventListener('click', () => {
  setCameraMode(CAM_MODES[(CAM_MODES.indexOf(camMode) + 1) % CAM_MODES.length]);
});

// Top nav & quick teleport bindings
document.getElementById('tabSolnechny')?.addEventListener('click', () => teleportById('park-entrance'));
document.getElementById('tabKrasnaya')?.addEventListener('click', () => teleportById('city-alexandrovsky'));
document.getElementById('tabGalitsky')?.addEventListener('click', () => teleportById('city-galitsky'));
const SEA_CYCLE = ['city-gelendzhik', 'city-novorossiysk', 'city-anapa'];
let seaCycleIdx = 0;
document.getElementById('tabSea')?.addEventListener('click', () => {
  teleportById(SEA_CYCLE[seaCycleIdx % SEA_CYCLE.length]);
  seaCycleIdx = (seaCycleIdx + 1) % SEA_CYCLE.length;
});
document.getElementById('mapBtn')?.addEventListener('click', () => cityMap.toggle());
document.getElementById('minimapBox')?.addEventListener('click', () => cityMap.toggle());
document.getElementById('minimapBox')?.addEventListener('contextmenu', e => {
  e.preventDefault();
  const box = document.getElementById('minimapBox');
  const exp = box?.classList.toggle('expanded');
  document.body.classList.toggle('mm-expanded', !!exp);
});

const tpButtons = Array.from(document.querySelectorAll('#tpBar button[data-tp]'));
tpButtons.forEach(b => b.addEventListener('click', () => teleportById(b.dataset.tp)));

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
    // Summon car to walker if car is far away (e.g. walked across island or teleported on foot)
    if (Math.hypot(hero.position.x - walker.x, hero.position.z - walker.z) > 120) {
      hero.position.set(walker.x, groundYAt(walker.x, walker.z), walker.z);
      hero.rotation.set(0, walker.yaw, 0);
    }
    onFoot = false;
    audioSys?.playEngineStart?.();
    heroHeadlights?.triggerFlash?.();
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
    ssaoPass.uniforms.uStrength.value = 0.46;
    scene.fog.color.setHex(weatherCtrl.isWet() ? 0x8ea6be : 0xb8d4ee);
    scene.fog.density = weatherCtrl.mode === 'storm' ? 0.00125 : weatherCtrl.isWet() ? 0.00086 : 0.00052;
    if (envMaps.day) scene.environment = envMaps.day;
    scene.environmentIntensity = weatherCtrl.isWet() ? 0.50 : 0.62;
    hemiLight.color.setHex(weatherCtrl.isWet() ? 0x7ba0c4 : 0x8ec4f8); hemiLight.groundColor.setHex(0x4c483e); hemiLight.intensity = weatherCtrl.isWet() ? 0.72 : 0.82;
    moon.color.setHex(weatherCtrl.isWet() ? 0xdce6f2 : 0xfff3d8); moon.intensity = weatherCtrl.mode === 'storm' ? 1.05 : weatherCtrl.isWet() ? 1.45 : 2.25;
    renderer.toneMappingExposure = weatherCtrl.mode === 'storm' ? 0.88 : 0.96;
    bloom.strength = 0.03;
    bloom.threshold = 0.96;
  } else if (mode === 'dawn') {
    ssaoPass.uniforms.uStrength.value = 0.40;
    scene.fog.color.setHex(weatherCtrl.isWet() ? 0x8a92a8 : 0xd8a8a2);
    scene.fog.density = weatherCtrl.mode === 'storm' ? 0.00135 : weatherCtrl.isWet() ? 0.00095 : 0.00072;
    if (envMaps.sunset) scene.environment = envMaps.sunset;
    scene.environmentIntensity = 0.58;
    hemiLight.color.setHex(0xffd2b8); hemiLight.groundColor.setHex(0x463a3e); hemiLight.intensity = 0.78;
    moon.color.setHex(0xffcf8e); moon.intensity = weatherCtrl.mode === 'storm' ? 1.0 : 1.92;
    renderer.toneMappingExposure = 0.99;
    bloom.strength = 0.09;
    bloom.threshold = 0.93;
  } else if (mode === 'sunset') {
    ssaoPass.uniforms.uStrength.value = 0.36;
    scene.fog.color.setHex(weatherCtrl.isWet() ? 0x4b4354 : 0x6e4a4e);
    scene.fog.density = weatherCtrl.mode === 'storm' ? 0.00145 : weatherCtrl.isWet() ? 0.00105 : 0.00084;
    if (envMaps.sunset) scene.environment = envMaps.sunset;
    scene.environmentIntensity = 0.54;
    hemiLight.color.setHex(weatherCtrl.isWet() ? 0xc49492 : 0xffb484); hemiLight.groundColor.setHex(0x2e2422); hemiLight.intensity = 0.72;
    moon.color.setHex(0xffa452); moon.intensity = weatherCtrl.mode === 'storm' ? 0.95 : 1.75;
    renderer.toneMappingExposure = 0.98;
    bloom.strength = 0.14;
    bloom.threshold = 0.92;
  } else {
    ssaoPass.uniforms.uStrength.value = 0.22;
    scene.fog.color.setHex(0x0b1529);
    scene.fog.density = weatherCtrl.mode === 'storm' ? 0.0019 : 0.00145;
    if (envMaps.night) scene.environment = envMaps.night;
    scene.environmentIntensity = 0.30;
    hemiLight.color.setHex(0x2e4c88); hemiLight.groundColor.setHex(0x16100a); hemiLight.intensity = 0.48;
    moon.color.setHex(0x88a8e6); moon.intensity = 0.48;
    renderer.toneMappingExposure = 0.86;
    bloom.strength = 0.14;
    bloom.threshold = 0.94;
  }
  rainLines.visible = weatherCtrl.isWet() || mode === 'night';
  rainLines.material.opacity = weatherCtrl.mode === 'storm' ? 0.52 : weatherCtrl.isWet() ? 0.40 : 0.24;
  gtaPass.uniforms.uTimeMode.value = mode === 'day' ? 0 : (mode === 'sunset' || mode === 'dawn') ? 1 : 2;
  gtaPass.uniforms.uRain.value = weatherCtrl.mode === 'storm' ? 0.95 : weatherCtrl.isWet() ? 0.65 : 0.0;
  if (parkWater) {
    parkWater.material.uniforms['waterColor'].value.setHex(mode === 'day' ? 0x164a6c : mode === 'sunset' ? 0x162a3e : 0x0b2236);
    parkWater.material.uniforms['sunColor'].value.setHex(mode === 'day' ? 0xffffff : mode === 'sunset' ? 0xffb86c : 0x88a8d8);
  }
  parkStream.setTimeMode(mode);
  cityV3.setTimeMode(mode);
  cityV3.setWeather(weatherCtrl.mode);
  if (cityLife && cityLife.setWeather) cityLife.setWeather(weatherCtrl.mode);
  if (cityLandmarks) cityLandmarks.setTimeMode(mode);
  if (stavropolskayaCmr) stavropolskayaCmr.setTimeMode(mode);
  if (stavropolskayaKubsu) stavropolskayaKubsu.setTimeMode(mode);
  if (centerK1Krasnaya) centerK1Krasnaya.setTimeMode(mode);
  if (krasnayaCenter) krasnayaCenter.setTimeMode(mode);
  if (parkGalitskogo) parkGalitskogo.setTimeMode(mode);
  if (chistyakovskayaSevernaya) chistyakovskayaSevernaya.setTimeMode(mode);
  if (kubanEmbankment) kubanEmbankment.setTimeMode(mode);
  if (kubanskayaStart) kubanskayaStart.setTimeMode(mode);
  if (yumrSbsExpansion) yumrSbsExpansion.setTimeMode(mode);
  if (activitiesSys) activitiesSys.setTimeMode(mode);
  if (underglowNeon) underglowNeon.setTimeMode(mode);
  if (celestialDisc) celestialDisc.setTimeMode(mode);
  if (skyClouds) skyClouds.setTimeAndWeather(mode, weatherCtrl.mode);
  if (cityLife) cityLife.setTimeMode(mode);
  setLivingWaterTimeMode(mode);
  heroHeadlights.setTimeMode(mode);
  const tBtn = document.getElementById('timeBtn');
  if (tBtn) tBtn.textContent = TIME_LABELS[mode];
}
document.getElementById('timeBtn')?.addEventListener('click', () => {
  applyTimeOfDay(TIME_MODES[(TIME_MODES.indexOf(timeMode) + 1) % TIME_MODES.length]);
});
function applyWeather(mode) {
  weatherCtrl.setMode(mode);
  heroHeadlights?.setWeatherWet?.(weatherCtrl.isWet());
  const wBtn = document.getElementById('weatherBtn');
  if (wBtn) wBtn.textContent = WEATHER_LABELS[weatherCtrl.mode];
  applyTimeOfDay(timeMode);
}
document.getElementById('weatherBtn')?.addEventListener('click', () => {
  applyWeather(weatherCtrl.cycle());
  showGpsToast(`Погода: ${WEATHER_LABELS[weatherCtrl.mode].replace('Y · ', '')}`);
});
applyTimeOfDay(timeMode);

const draco = new DRACOLoader();
draco.setDecoderPath('./vendor/draco/');
const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(draco);

// Boot unified Krasnodar world
Promise.all([
  fetch('./assets/solnechny-real-osm.json').then(r => r.json()),
  new Promise((res, rej) => gltfLoader.load('./assets/ferrari.glb', res, undefined, rej)),
  parkStream.init(),
]).then(async ([parkOsm, gltf, streamMeta]) => {
  parkOsmData = parkOsm;
  elevation = streamMeta.elevation;
  gpsNav.setElevation(elevation);
  missions.setElevation(elevation);
  streetRaces.setElevation(elevation);
  wantedSys.setElevation(elevation);
  activitiesSys.setElevation(elevation);
  duelSys.setElevation(elevation);
  convoySys.setElevation(elevation);
  gpsNav.init();
  if (streamMeta.cityManifest) cityMap.setManifest(streamMeta.cityManifest);
  await cityV3.init(elevation, streamMeta.cityManifest?.tramRoutes || []);

  // Build Solnechny Island district + iconic Krasnodar PBR Hero Landmarks inside worldRoot
  const res = buildSolnechnyDistrict(worldRoot, parkOsm, wallPBR, asphPBR, pavePBR, gltfLoader);
  parkBBoxes = res.bBoxes;
  fountainJets.push(...res.animated.fountainJets);
  ferrisRotor = res.animated.ferrisWheel;
  ferrisCabins = res.animated.ferrisCabins || [];
  parkWater = res.animated.water;
  parkActors = res.animated.parkActors || null;

  cityLandmarks = buildKrasnodarLandmarks(worldRoot, elevation, wallPBR);
  fountainJets.push(...cityLandmarks.fountainJets);
  stavropolskayaCmr = buildStavropolskayaCmrDistrict(worldRoot, elevation);
  stavropolskayaKubsu = buildStavropolskayaKubsuVishnyakiDistrict(worldRoot, elevation);
  centerK1Krasnaya = buildCenterK1KrasnayaDistrict(worldRoot, elevation);
  fountainJets.push(...centerK1Krasnaya.fountainJets);
  krasnayaCenter = buildKrasnayaCenterDistrict(worldRoot, elevation);
  fountainJets.push(...krasnayaCenter.fountainJets);
  parkGalitskogo = buildParkGalitskogoDistrict(worldRoot, elevation);
  fountainJets.push(...parkGalitskogo.fountainJets);
  chistyakovskayaSevernaya = buildChistyakovskayaSevernayaDistrict(worldRoot, elevation);
  fountainJets.push(...chistyakovskayaSevernaya.fountainJets);
  kubanEmbankment = buildKubanEmbankmentDistrict(worldRoot, elevation);
  fountainJets.push(...kubanEmbankment.fountainJets);
  kubanskayaStart = buildKubanskayaStartDistrict(worldRoot, elevation);
  yumrSbsExpansion = buildYumrSbsExpansionDistricts(worldRoot, elevation);
  fountainJets.push(...yumrSbsExpansion.fountainJets);

  cityLife = new CityLifeManager(worldRoot, elevation);
  if (streamMeta.cityManifest?.tramRoutes) cityLife.initTrams(streamMeta.cityManifest.tramRoutes);
  cityLife.initPools(11, 24, 14);
  cityV3.onTileChange = () => { if (cityLife) cityLife.roadPoolDirty = true; };

  // Hero Playable Studio GLB Car inside chassis suspension pivot (supports live Garage switching!)
  ferrariTemplate = gltf.scene.children[0];
  const lb = document.getElementById('loadBarFill');
  if (lb) lb.style.width = '78%';
  await mountHeroCar(garage.getActiveCarSpec().id, garage.getActivePaintSpec().hex);
  applyHeroLivery(garage.getActiveLiverySpec(), garage.state.carId);
  applyHeroSpoiler(garage.state.spoilerOn, garage.state.carId);
  caliperMat.color.setHex(garage.getActiveCaliperSpec().hex);
  heroHeadlights.setBulbTint(garage.getActiveBulbSpec().hex);
  // Quietly pre-warm Porsche, Skyline & Lambo Studio GLB caches so 3-Car Races, Duels & Convoy spawn with 0ms delay!
  setTimeout(() => {
    ['porsche', 'skyline', 'lambo'].forEach((id, i) => {
      setTimeout(() => {
        loadPlayableGlbCar(id, null, gltfLoader, ferrariTemplate, makeCarInstance).catch(() => {});
      }, i * 1600);
    });
  }, 4500);

  // Initial spawn point (supports ?place=..., ?district=krasnaya, or default ul. Kubanskaya)
  if (INITIAL_PLACE && CITY_TELEPORTS.some(t => t.id === INITIAL_PLACE)) {
    await teleportById(INITIAL_PLACE);
  } else if (START_AT_KRASNAYA) {
    await teleportById('city-alexandrovsky');
    autoCruise = true;
  } else {
    await teleportById('city-kubanskaya-street');
  }

  applyTimeOfDay(timeMode);
  const lbDone = document.getElementById('loadBarFill');
  if (lbDone) lbDone.style.width = '100%';
  document.getElementById('loading').classList.add('hide');
  window.__demoReady = true;
});

// Expose debug/testing hooks
window.__teleportTo = idOrObj => (typeof idOrObj === 'string' ? teleportById(idOrObj) : teleportTo(idOrObj));
window.__toggleMap = () => cityMap.toggle();
window.__toggleGarage = () => garage.toggle();
window.__selectCar = (id, testDrive = true) => garage.selectCar(id, testDrive);
window.__selectPaint = id => garage.selectPaint(id);
window.__buyUpgrade = (id, freeTest = true) => {
  const ok = garage.buyUpgrade(id, freeTest);
  if (ok) achSys.unlock('tuning');
  return ok;
};
window.__setCarHealth = v => { carHealth = Math.max(0, Math.min(100, v)); updateCarHealthUi(); };
window.__startDuel = () => { if (onFoot) toggleWalkMode(); return duelSys.startDuel(hero.position.x, hero.position.z); };
window.__toggleAutopilot = force => toggleAutopilot(force);
window.__toggleFocus = force => toggleFocus(force);
window.__toggleWheel = force => toggleWheel(force);
window.__toggleHelp = force => toggleHelp(force);
window.__triggerRandomEvent = kind => activitiesSys.triggerRandomEvent(hero.position.x, hero.position.z, kind);
window.__togglePhotoMode = force => photoMode.toggle(force);
window.__snapPostcard = () => photoMode.capturePostcard();
window.__toggleRaces = force => streetRaces.toggleModal(force);
window.__startRace = id => streetRaces.startRace(id);
window.__setWeather = mode => applyWeather(mode);
window.__setTime = mode => applyTimeOfDay(mode);
window.__setWanted = n => wantedSys.setWanted(n, 'Тест перехвата ДПС');
window.__cycleRadio = () => radioSys.cycleStation();
window.__setNeon = id => { underglowNeon.setById(id, timeMode); refreshPhoneUi(); };
window.__togglePhone = force => togglePhone(force);
window.__setCameraMode = mode => setCameraMode(mode);
window.__setRouteToId = id => {
  const tp = CITY_TELEPORTS.find(t => t.id === id);
  if (!tp) return null;
  return buildGpsRouteTo({ x: tp.parkX, z: tp.parkZ + PARK_TO_WORLD_Z, name: tp.name });
};
window.__gpsState = () => ({
  ready: gpsNav.ready,
  nodes: gpsNav.nodeCount,
  active: !!gpsNav.activeRoute,
  dest: gpsNav.activeRoute?.destName || null,
  remainingDist: gpsNav.activeRoute?.remainingDist || 0,
  nextTurn: gpsNav.activeRoute?.nextTurn || null,
  camMode,
});
window.__isBlockedWorld = (wx, wz) => isBlockedWorld(wx, wz);
window.__startMission = () => startMissionOrder();
window.__missionState = () => missions.getSnapshot();
window.__nearestVehicles = () => (cityLife ? cityLife.findNearestVehicles(hero.position.x, hero.position.z) : null);
window.__driveStats = () => ({ speed, kmh: Math.round(Math.abs(speed) * 3.6), camShake, pos: [hero.position.x, hero.position.y, hero.position.z], yaw: hero.rotation.y });
window.__cityState = () => ({
  onFoot,
  timeMode,
  origin: [originX, originZ],
  pos: onFoot
    ? [walker.x, groundYAt(walker.x, walker.z), walker.z]
    : [hero.position.x, hero.position.y, hero.position.z],
  residentChunks: parkStream.resident.size,
  residentCityTiles: parkStream.cityGrid.size,
  v3Tiles: cityV3.resident.size,
  v3Storefronts: cityV3.totalStorefronts,
  v3Lod2Blocks: cityV3.lod2Transforms.length,
  life: cityLife ? cityLife.stats(clock.elapsedTime) : null,
  krasnayaLoaded: !!krasnayaGroup,
  elevationLoaded: !!elevation,
  mapOpen: cityMap.isOpen(),
});

const keys = {};
const audioSys = createAudioSystem();
bindTouchControls(keys, {
  onCam: () => setCameraMode(CAM_MODES[(CAM_MODES.indexOf(camMode) + 1) % CAM_MODES.length]),
  onHorn: () => {
    if (heroHeadlights?.getBeamMode?.() === 'fso') audioSys?.playSguChirp?.();
    else audioSys?.playHorn?.(true, garage.state.carId);
    heroHeadlights?.triggerFlash?.();
    cityLife?.honkAtTraffic?.(hero.position.x, hero.position.z, hero.rotation.y);
  },
  onMap: () => cityMap.toggle(),
});
function toggleMuteUi() {
  const m = audioSys.toggleMute();
  const el = document.getElementById('muteBtn');
  if (el) el.textContent = m ? 'V · Без звука' : 'V · Звук';
}
document.getElementById('muteBtn')?.addEventListener('click', toggleMuteUi);

window.addEventListener('keydown', e => {
  // Never hijack typing inside Map Street Search or Garage License Plate input (except Escape!)
  if (document.activeElement && document.activeElement.tagName === 'INPUT') {
    if (e.code === 'Escape') {
      document.activeElement.blur();
      if (cityMap.isOpen()) cityMap.close();
      if (garage.isOpen()) garage.toggle(false);
    }
    return;
  }
  if (e.code === 'Tab') {
    e.preventDefault();
    toggleWheel();
    return;
  }
  if (e.code === 'Escape' && helpModal?.classList.contains('open')) {
    toggleHelp(false);
    return;
  }
  if (e.code === 'Escape' && wheelModal?.classList.contains('open')) {
    toggleWheel(false);
    return;
  }
  if (e.code === 'Escape' && photoMode.isActive()) {
    photoMode.toggle(false);
    return;
  }
  if (e.code === 'Escape' && streetRaces.isOpen()) {
    streetRaces.toggleModal(false);
    return;
  }
  if (e.code === 'Escape' && donutMode) {
    donutMode = false;
    document.getElementById('phDonutBtn')?.classList.remove('active');
    return;
  }
  if (e.code === 'Escape' && fpvDrone.active) {
    toggleFpvDrone(false);
    return;
  }
  if (e.code === 'Escape' && garage.isOpen()) {
    garage.toggle(false);
    return;
  }
  if (e.code === 'Escape' && cityMap.isOpen()) {
    cityMap.close();
    return;
  }
  if (e.code === 'KeyP' && !cityMap.isOpen() && !garage.isOpen() && !streetRaces.isOpen()) {
    photoMode.toggle();
    return;
  }
  if (photoMode.isActive()) {
    keys[e.code] = true;
    if (e.code === 'Space') { e.preventDefault(); photoMode.capturePostcard(); }
    if (e.code === 'KeyT') applyTimeOfDay(TIME_MODES[(TIME_MODES.indexOf(timeMode) + 1) % TIME_MODES.length]);
    return;
  }
  if (e.code === 'KeyF') {
    if (cityMap.isOpen()) cityMap.close();
    if (garage.isOpen()) garage.toggle(false);
    streetRaces.toggleModal();
    return;
  }
  if (e.code === 'Slash' || e.key === '?') {
    toggleHelp();
    return;
  }
  if (e.code === 'KeyB') {
    if (cityMap.isOpen()) cityMap.close();
    if (streetRaces.isOpen()) streetRaces.toggleModal(false);
    garage.toggle();
    return;
  }
  if (e.code === 'KeyM') {
    if (garage.isOpen()) garage.toggle(false);
    if (streetRaces.isOpen()) streetRaces.toggleModal(false);
    cityMap.toggle();
    return;
  }
  if (cityMap.isOpen() || garage.isOpen() || streetRaces.isOpen()) return;

  keys[e.code] = true;
  if (e.code === 'Space') e.preventDefault();
  if (['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) {
    autoCruise = false;
    if (gpsAutopilot) gpsAutopilot = false;
    if (donutMode) { donutMode = false; document.getElementById('phDonutBtn')?.classList.remove('active'); }
  }
  if (e.code === 'F2' && !onFoot) {
    donutMode = !donutMode;
    document.getElementById('phDonutBtn')?.classList.toggle('active', donutMode);
    if (donutMode) { achSys.unlock('donut_king'); showGpsToast('🍩 Шоу Пятаков 123! (F2 / W / Esc – стоп)'); }
    return;
  }
  if (e.code === 'F3') {
    e.preventDefault();
    if (onFoot) toggleWalkMode();
    const pick = STREET_RACES[Math.floor(Math.random() * STREET_RACES.length)];
    if (pick) streetRaces.startRace(pick.id);
    return;
  }
  if (e.code === 'F4') {
    e.preventDefault();
    document.getElementById('phViceBtn')?.click();
    return;
  }
  if (e.code === 'F5') {
    e.preventDefault();
    garage.cycleOwnedCar(1);
    audioSys?.playEngineStart?.();
    heroHeadlights.flashHighBeam(0.35);
    return;
  }
  if (e.code === 'F6') {
    e.preventDefault();
    document.getElementById('phFireworkBtn')?.click();
    return;
  }
  if (e.code === 'F7') {
    e.preventDefault();
    document.getElementById('mapRandTp')?.click();
    return;
  }
  if (e.code === 'F8') {
    e.preventDefault();
    autoDirector = !autoDirector;
    autoDirectorTimer = 0;
    document.getElementById('phDirBtn')?.classList.toggle('active', autoDirector);
    showGpsToast(autoDirector ? '🎬 Режиссёр GTA VI ВКЛ: авто-смена ракурсов каждые 8с (F8 – выкл)' : '🎬 Режиссёр GTA VI выключен');
    return;
  }
  if (e.code === 'F9') {
    e.preventDefault();
    const prevFrame = photoMode.frameId;
    photoMode.frameId = 'gta6';
    photoMode.capturePostcard();
    photoMode.frameId = prevFrame;
    return;
  }
  if (e.code === 'KeyO') toggleAutopilot();
  if (e.code === 'KeyN') toggleFocus();
  if (e.code === 'KeyE') toggleWalkMode();
  if (e.code === 'KeyG') startMissionOrder();
  if (e.code === 'KeyK') {
    if (onFoot) toggleWalkMode();
    duelSys.startDuel(hero.position.x, hero.position.z);
    refreshPhoneUi();
  }
  if (e.code === 'KeyC') setCameraMode(CAM_MODES[(CAM_MODES.indexOf(camMode) + 1) % CAM_MODES.length]);
  if (e.code === 'KeyV') toggleMuteUi();
  if (e.code === 'KeyT') applyTimeOfDay(TIME_MODES[(TIME_MODES.indexOf(timeMode) + 1) % TIME_MODES.length]);
  if (e.code === 'KeyY') {
    applyWeather(weatherCtrl.cycle());
    showGpsToast(`Погода: ${WEATHER_LABELS[weatherCtrl.mode].replace('Y · ', '')}`);
  }
  if (e.code === 'KeyX' && onFoot) {
    walker.emoteIdx = ((walker.emoteIdx || 0) + 1) % 3;
    walker.waveTimer = 2.0;
    if (walker.emoteIdx === 1 && walker.jumpY <= 0.02) walker.jumpVel = 5.8;
    const msgs = ['👋 Привет, Краснодар 123!', '🙌 Ура! Победа на Кубани!', '📸 Фото-поза для открытки 123!'];
    showGpsToast(msgs[walker.emoteIdx]);
  }
  if (e.code === 'Space' && onFoot && walker.jumpY <= 0.02) {
    walker.jumpVel = 5.4;
  }
  if (e.code === 'KeyX' && !onFoot) {
    const fsoOn = heroHeadlights.getBeamMode() === 'fso';
    heroHeadlights.flashHighBeam(0.45);
    const nv = cityLife ? cityLife.findNearestVehicles(hero.position.x, hero.position.z) : null;
    const yielded = cityLife ? cityLife.honkAtTraffic(hero.position.x, hero.position.z, hero.rotation.y) : 0;
    const closeCar = yielded > 0 || Boolean(nv?.moving && nv.moving.d < 18);
    if (fsoOn) audioSys.playSguChirp();
    else audioSys.playHorn(closeCar || convoySys.isActive(), garage.state.carId);
    if (convoySys.flashWave()) showGpsToast('🚗 Конвой 123 мигнул дальним в ответ!');
    if (yielded > 0) showGpsToast(fsoOn ? `🚨 СГУ «Крякалка» 123: поток (${yielded}) уступил полосу!` : `📯 Поток впереди (${yielded}) уступил полосу!`);
    else if (fsoOn) showGpsToast('🚨 СГУ «Крякалка» 123!');
    else if (closeCar) showGpsToast('📯 Поток впереди посигналил в ответ!');
  }
  if (e.code === 'KeyQ') {
    if (e.shiftKey) {
      const n = RADIO_STATIONS.length;
      const prev = radioSys.stationIndex <= 0 ? n - 1 : radioSys.stationIndex - 1;
      radioSys.selectStation(prev);
    } else {
      radioSys.cycleStation();
    }
    achSys.unlock('radio_dj');
    refreshPhoneUi();
  }
  if (e.code === 'KeyU') {
    const p = underglowNeon.cycle(timeMode);
    showGpsToast(`Неон днища: ${p.name}`);
    refreshPhoneUi();
  }
  if (e.code === 'BracketLeft') garage.cycleOwnedCar(-1);
  if (e.code === 'BracketRight') garage.cycleOwnedCar(1);
  if (e.code === 'Backslash' && !onFoot) cycleAirSuspension();
  if (e.code === 'Equal' && !onFoot) cycleCruiseControl(1);
  if (e.code === 'Minus' && !onFoot) cycleCruiseControl(-1);
  if (e.code === 'KeyI') togglePhone();
  if (e.code === 'KeyL' && !onFoot) {
    const bm = heroHeadlights.cycleBeamMode();
    document.getElementById('phFsoBtn')?.classList.toggle('active', bm === 'fso');
    showGpsToast(`Фары: ${bm === 'high' ? 'Дальний ксенон' : bm === 'fso' ? '🚨 Вспышки ФСО 123 (трафик уступает!)' : bm === 'off' ? 'Выкл' : 'Авто'}`);
  }
  if (e.code === 'KeyH') {
    document.body.classList.toggle('hud-hidden');
    showGpsToast(document.body.classList.contains('hud-hidden') ? 'Кино-режим: HUD скрыт (H – вернуть)' : 'HUD включён');
  }
  if (e.code.startsWith('Digit')) {
    const raw = Number(e.code.slice(5));
    const n = raw === 0 ? 9 : raw - 1;
    if (n >= 0 && n < tpButtons.length) teleportById(tpButtons[n].dataset.tp);
  }
  if (e.code === 'KeyR') {
    if (streetRaces.active?.race?.id) {
      streetRaces.startRace(streetRaces.active.race.id);
      showGpsToast('🔄 Быстрый рестарт гонки!');
    } else if (trialSys.active?.spec?.id) {
      trialSys.start(trialSys.active.spec.id);
      showGpsToast('🔄 Быстрый рестарт триала!');
    } else {
      teleportTo(currentStartPose);
    }
  }
  if (e.code === 'KeyJ') {
    const rp = gpsNav.getNearestRoadPose(onFoot ? walker.x : hero.position.x, onFoot ? walker.z : hero.position.z);
    if (rp) {
      teleportTo({ x: rp.x, z: rp.z, yaw: rp.yaw, name: rp.street, mode: 'car' });
      showGpsToast(`🛣 Авто возвращено на дорогу: ${rp.street}`);
    }
  }
});
window.addEventListener('keyup', e => { keys[e.code] = false; });

let drag = false, lastX = 0;
window.addEventListener('pointerdown', e => {
  if (cityMap.isOpen() || e.target.closest('nav, button, .minimap, .tp-bar, .touch-pad')) return;
  drag = true; lastX = e.clientX;
});
window.addEventListener('pointerup', () => { drag = false; });
window.addEventListener('pointermove', e => {
  if (drag) { camOrbit -= (e.clientX - lastX) * 0.005; lastX = e.clientX; }
});

const mmCanvas = document.getElementById('mm');
const mmCtx = mmCanvas.getContext('2d');
let mmScaleSmooth = 0.45;
function drawMM(activeX, activeZ, activeYaw) {
  const mw = mmCanvas.width, mh = mmCanvas.height;
  const cx = mw * 0.5, cy = mh * 0.56;
  mmCtx.fillStyle = '#09101e';
  mmCtx.fillRect(0, 0, mw, mh);
  mmCtx.save();
  mmCtx.translate(cx, cy);
  mmCtx.rotate(activeYaw);
  // GTA 6 Speed-Adaptive Minimap Zoom: smoothly zooms out at highway speeds so turns appear 350m ahead!
  const kmhNow = Math.abs(speed) * 3.6;
  const targetSc = onFoot ? 0.54 : Math.max(0.24, Math.min(0.46, 0.46 - Math.max(0, kmhNow - 45) * 0.0018));
  mmScaleSmooth += (targetSc - mmScaleSmooth) * 0.08;
  const sc = mmScaleSmooth;

  // 1. City-wide CTY3 ground raster + Live OSM CityTile v3 vector roads/buildings across ALL 105 km^2!
  parkStream.drawCityMinimap(mmCtx, activeX, activeZ, sc);
  cityV3.drawOnMinimap(mmCtx, activeX, activeZ, sc);

  // 2. Solnechny Island vector overlay when near the park
  if (parkOsmData && isNearPark(activeX, activeZ)) {
    mmCtx.fillStyle = '#1d3247';
    for (const b of parkOsmData.buildings) {
      const p0 = b.pts[0];
      if (Math.abs(p0[0] - activeX) > 190 || Math.abs(p0[1] - activeZ) > 190) continue;
      mmCtx.beginPath();
      b.pts.forEach(([x, z], i) => {
        const mx = (x - activeX) * sc, my = (z - activeZ) * sc;
        if (i === 0) mmCtx.moveTo(mx, my); else mmCtx.lineTo(mx, my);
      });
      mmCtx.closePath(); mmCtx.fill();
    }
    mmCtx.strokeStyle = '#5a7896'; mmCtx.lineCap = 'round';
    for (const r of parkOsmData.roads) {
      const p0 = r.pts[0];
      if (Math.abs(p0[0] - activeX) > 220 && Math.abs(p0[1] - activeZ) > 220) continue;
      mmCtx.lineWidth = Math.max(1.5, r.w * sc * 0.65);
      mmCtx.beginPath();
      r.pts.forEach(([x, z], i) => {
        const mx = (x - activeX) * sc, my = (z - activeZ) * sc;
        if (i === 0) mmCtx.moveTo(mx, my); else mmCtx.lineTo(mx, my);
      });
      mmCtx.stroke();
    }
  }

  // 3. Hero Krasnaya vector overlay & traffic when near Krasnaya Street
  if (krasnayaOsmData && isNearKrasnaya(activeX, activeZ)) {
    const lx = activeX - KRASNAYA_WORLD_X;
    const lz = activeZ - KRASNAYA_WORLD_Z;
    mmCtx.fillStyle = '#243550';
    for (const b of krasnayaOsmData.buildings) {
      const p0 = b.pts[0];
      if (Math.abs(p0[0] - lx) > 190 || Math.abs(p0[1] - lz) > 190) continue;
      mmCtx.beginPath();
      b.pts.forEach(([x, z], i) => {
        const mx = (x - lx) * sc, my = (z - lz) * sc;
        if (i === 0) mmCtx.moveTo(mx, my); else mmCtx.lineTo(mx, my);
      });
      mmCtx.closePath(); mmCtx.fill();
    }
    mmCtx.strokeStyle = '#5c759a'; mmCtx.lineCap = 'round';
    for (const r of krasnayaOsmData.roads) {
      const p0 = r.pts[0];
      if (Math.abs(p0[0] - lx) > 220 && Math.abs(p0[1] - lz) > 220) continue;
      mmCtx.lineWidth = Math.max(1.5, r.w * sc * 0.65);
      mmCtx.beginPath();
      r.pts.forEach(([x, z], i) => {
        const mx = (x - lx) * sc, my = (z - lz) * sc;
        if (i === 0) mmCtx.moveTo(mx, my); else mmCtx.lineTo(mx, my);
      });
      mmCtx.stroke();
    }
    mmCtx.fillStyle = '#ff5442';
    for (const tr of traffic) {
      const mx = (tr.mesh.position.x - lx) * sc, my = (tr.mesh.position.z - lz) * sc;
      if (mx * mx + my * my < 76 * 76) {
        mmCtx.beginPath(); mmCtx.arc(mx, my, 2.4, 0, Math.PI * 2); mmCtx.fill();
      }
    }
  }

  // 4. Active GPS route line, stunt/radar blips & flashing DPS police interceptors on HUD minimap
  gpsNav.drawOnMinimap(mmCtx, activeX, activeZ, sc);
  activitiesSys.drawOnMinimap(mmCtx, activeX, activeZ, sc);
  duelSys.drawOnMinimap(mmCtx, activeX, activeZ, sc);
  wantedSys.drawOnMinimap(mmCtx, activeX, activeZ, sc, clock.elapsedTime);

  mmCtx.restore();
  // Rotating Gold North 'N' compass badge along minimap rim
  const nAng = activeYaw - Math.PI * 0.5;
  const nx = cx + Math.cos(nAng) * Math.min(cx - 12, cy - 12);
  const ny = cy + Math.sin(nAng) * Math.min(cx - 12, cy - 12);
  mmCtx.fillStyle = 'rgba(10,16,28,0.88)';
  mmCtx.beginPath(); mmCtx.arc(nx, ny, 8.5, 0, Math.PI * 2); mmCtx.fill();
  mmCtx.strokeStyle = '#ffd86e'; mmCtx.lineWidth = 1.2; mmCtx.stroke();
  mmCtx.fillStyle = '#ffe58f'; mmCtx.font = 'bold 9.5px -apple-system, sans-serif';
  mmCtx.textAlign = 'center'; mmCtx.textBaseline = 'middle';
  mmCtx.fillText('С', nx, ny + 0.5);

  mmCtx.fillStyle = '#53b6ff';
  mmCtx.beginPath();
  mmCtx.moveTo(cx, cy - 9); mmCtx.lineTo(cx - 6, cy + 6); mmCtx.lineTo(cx + 6, cy + 6);
  mmCtx.closePath(); mmCtx.fill();
  mmCtx.strokeStyle = '#ffffff'; mmCtx.lineWidth = 1.2; mmCtx.stroke();
}

// Native HTML5 Gamepad API support (Xbox / PlayStation / DualSense controllers!)
let gpPrevBtns = {};
window.addEventListener('gamepadconnected', (e) => {
  showGpsToast(`🎮 Геймпад подключён: ${e.gamepad.id.slice(0, 28)} · RT газ · LT тормоз · A дрифт · B N2O`);
});
window.addEventListener('gamepaddisconnected', () => {
  showGpsToast('🎮 Геймпад отключён · управление с клавиатуры WASD');
});
function readGamepadInput() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  let gp = null;
  for (let i = 0; i < pads.length; i++) { if (pads[i] && pads[i].connected) { gp = pads[i]; break; } }
  if (!gp) return null;
  const ax0 = gp.axes[0] || 0;
  const steer = Math.abs(ax0) > 0.12 ? -ax0 : 0;
  const btn = (idx) => gp.buttons[idx] ? (gp.buttons[idx].pressed || gp.buttons[idx].value > 0.25) : false;
  const edge = (idx) => {
    const cur = btn(idx);
    const prev = Boolean(gpPrevBtns[idx]);
    gpPrevBtns[idx] = cur;
    return cur && !prev;
  };
  if (edge(3)) setCameraMode(CAM_MODES[(CAM_MODES.indexOf(camMode) + 1) % CAM_MODES.length]);
  if (edge(2)) { audioSys?.playHorn?.(); policeSirensOn = !policeSirensOn; }
  if (edge(5)) { radioSys.cycleStation(); refreshPhoneUi(); }
  if (edge(4)) {
    const n = RADIO_STATIONS.length;
    const prev = radioSys.stationIndex <= 0 ? n - 1 : radioSys.stationIndex - 1;
    radioSys.selectStation(prev);
    refreshPhoneUi();
  }
  if (edge(9)) cityMap.toggle();
  return {
    steer,
    gas: btn(7),
    brake: btn(6),
    handbrake: btn(0),
    turbo: btn(1),
  };
}

const clock = new THREE.Clock();
let frames = 0, fpsAcc = 0, streetAcc = 0;

function animate() {
  requestAnimationFrame(animate);
  const rawDt = Math.min(0.05, clock.getDelta());
  if (focusActive) {
    if (onFoot) {
      focusActive = false;
    } else {
      focusEnergy = Math.max(0, focusEnergy - rawDt * 24);
      if (focusEnergy <= 0) {
        focusActive = false;
        showGpsToast('⚡ Заряд фокуса иссяк');
      }
    }
  } else {
    focusEnergy = Math.min(100, focusEnergy + rawDt * 15);
  }
  const focusScale = focusActive ? 0.38 : 1.0;
  const dt = rawDt * Math.min(stuntState.timeScale || 1.0, focusScale);
  const t = clock.elapsedTime;
  frames++; fpsAcc += rawDt; streetAcc += rawDt;

  if (fpsAcc >= 0.5) {
    const fps = Math.round(frames / fpsAcc);
    const v3N = cityV3.resident.size;
    document.getElementById('fpsBadge').textContent = `${v3N} PBR · ${fps} FPS`;
    frames = 0; fpsAcc = 0;
  }

  // Traffic lights cycle (12s Hero Krasnaya + 14s city-wide CityTile v3 intersections!)
  cityV3.updateSignals(t);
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
    const sp = fj.spread || 1.25;
    for (let i = 0; i < fj.n; i++) {
      const life = (t * 1.4 + i / fj.n) % 1;
      const ang = i * 2.399;
      const rad = 0.25 + life * sp;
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
  if (parkWater && parkWater.visible) parkWater.material.uniforms['time'].value += dt * 0.45;
  if (cityLandmarks && cityLandmarks.update) cityLandmarks.update(t, onFoot ? 0 : Math.abs(speed) * 3.6);
  if (parkActors) parkActors.update(dt, t);
  updateLivingWorldFX(dt, t);
  heroHeadlights.update(Boolean(!onFoot && (keys['KeyS'] || keys['ArrowDown'] || keys['Space'])), onFoot, rawDt, t, steer, speed < -0.5);
  crashSparks.update(rawDt);

  let fx = -Math.sin(hero.rotation.y), fz = -Math.cos(hero.rotation.y);
  let activeX = hero.position.x, activeZ = hero.position.z, activeYaw = hero.rotation.y;
  let isDrifting = false;
  let isTurbo = false;

  // Build extra Hero Krasnaya vehicle collider list only when near Krasnaya Street
  const krasVehicles = [];
  if (krasnayaGroup && isNearKrasnaya(activeX, activeZ)) {
    for (let i = 0; i < traffic.length; i++) {
      const tr = traffic[i];
      krasVehicles.push({
        wx: KRASNAYA_WORLD_X + tr.mesh.position.x,
        wz: KRASNAYA_WORLD_Z + tr.mesh.position.z,
        yaw: tr.mesh.rotation.y,
        halfW: 1.05,
        halfL: 2.55,
        kind: 'krasnaya-traffic',
      });
    }
    for (let i = 0; i < krasnayaParked.length; i++) {
      const pk = krasnayaParked[i];
      krasVehicles.push({
        wx: KRASNAYA_WORLD_X + pk.x,
        wz: KRASNAYA_WORLD_Z + pk.z,
        yaw: pk.yaw,
        halfW: pk.halfW,
        halfL: pk.halfL,
        kind: 'krasnaya-parked',
      });
    }
  }
  const extraVehArg = krasVehicles.length ? krasVehicles : null;

  if (photoMode.isActive()) {
    // Freeze physics while framing cinematic Photo Mode shots (still allowing live exhaust flames!)
    if (backfireTimer > 0) backfireTimer = Math.max(0, backfireTimer - rawDt);
    exhaustNitro.update(rawDt, t, { active: backfireTimer > 0, onFoot, speed: 34 });
    const slC = document.getElementById('speedLinesCanvas');
    if (slC) slC.style.opacity = '0';
    const pX = onFoot ? walker.x : hero.position.x;
    const pZ = onFoot ? walker.z : hero.position.z;
    const pYaw = onFoot ? walker.yaw : hero.rotation.y;
    const activeY = groundYAt(pX, pZ);
    const relX = pX - originX;
    const relZ = pZ - originZ;
    photoMode.updateCamera(camera, dt, keys, relX, activeY, relZ, pYaw);
    composer.render();
    return;
  }

  if (onFoot) {
    const turn = (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0);
    walker.yaw += turn * dt * 2.1;
    const walkSp = (keys.ShiftLeft || keys.ShiftRight ? 5.8 : 2.5);
    const move = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    fx = -Math.sin(walker.yaw); fz = -Math.cos(walker.yaw);
    const nx = walker.x + fx * move * walkSp * dt, nz = walker.z + fz * move * walkSp * dt;
    const blockedWalk = (wx, wz) => isBlockedWorld(wx, wz) || Boolean(cityLife && cityLife.checkVehicleCollision(wx, wz, 0.55, extraVehArg));
    if (!blockedWalk(nx, nz)) {
      walker.x = nx; walker.z = nz;
    } else if (!blockedWalk(nx, walker.z)) {
      walker.x = nx;
    } else if (!blockedWalk(walker.x, nz)) {
      walker.z = nz;
    }
    if (walker.jumpY > 0 || walker.jumpVel > 0) {
      walker.jumpVel -= 15.5 * dt;
      walker.jumpY = Math.max(0, walker.jumpY + walker.jumpVel * dt);
      if (walker.jumpY === 0) walker.jumpVel = 0;
    }
    if (walker.waveTimer > 0) walker.waveTimer = Math.max(0, walker.waveTimer - dt);
    speed = move * walkSp;
    activeX = walker.x; activeZ = walker.z; activeYaw = walker.yaw;
  } else {
    const gpIn = readGamepadInput();
    isTurbo = Boolean(keys.ShiftLeft || keys.ShiftRight || gpIn?.turbo) && nitroStats.canBoost();
    const handbrake = Boolean(keys.Space || gpIn?.handbrake);
    const gas = !streetRaces.isCountingDown() && Boolean(keys.KeyW || keys.ArrowUp || gpIn?.gas);
    const brake = !streetRaces.isCountingDown() && Boolean(keys.KeyS || keys.ArrowDown || gpIn?.brake);
    const carSpec = garage.getActiveCarSpec();
    const slipstream = streetRaces.isSlipstreaming(hero.position.x, hero.position.z, hero.rotation.y, speed);
    const maxSp = (isTurbo ? carSpec.turboSpeed : carSpec.maxSpeed) * (slipstream ? 1.14 : 1.0);
    if (launchBoostTimer > 0) launchBoostTimer = Math.max(0, launchBoostTimer - dt);
    const launchMult = (launchBoostTimer > 0 ? 1.42 : 1.0) * (slipstream ? 1.18 : 1.0);
    if (slipstream) {
      nitroStats.addNitro?.(dt * 12);
      const dpSlip = document.getElementById('driftPill');
      if (dpSlip && !garage.driftScore) {
        dpSlip.classList.add('show');
        dpSlip.textContent = '💨 СЛИПСТРИМ +14% · Заряд N2O!';
      }
    }
    const accelRate = (isTurbo ? carSpec.turboAccel : carSpec.accel) * launchMult;
    const prevSpeed = speed;

    // GTA 6 Launch Control: hold Space + W at standstill to build boost, release Space to rocket off!
    const launching = handbrake && gas && Math.abs(speed) < 2.2;
    if (isTurbo && Math.abs(speed) > 12) {
      camShake = Math.max(camShake, 0.028);
    }
    if (launching) {
      launchCharge = Math.min(1, launchCharge + dt * 1.15);
      speed *= Math.max(0, 1 - dt * 8.0);
    } else if (launchCharge > 0.55 && gas && !handbrake) {
      launchBoostTimer = 1.85;
      launchCharge = 0;
      camShake = Math.max(camShake, 0.16);
      audioSys?.playTurboFlutter?.();
      showGpsToast('🔥 ЛАУНЧ-КОНТРОЛЬ! Макс. ускорение!');
    } else if (!handbrake) {
      launchCharge = Math.max(0, launchCharge - dt * 2.5);
    }

    if (brake || handbrake) {
      if (cruiseIdx !== 0) {
        cruiseIdx = 0;
        const cbtn = document.getElementById('phCruiseBtn');
        if (cbtn) cbtn.textContent = '🛣 Круиз: Выкл';
        updateCruisePill();
      }
    }
    if (donutMode) {
      // Tight on-the-spot smoky burnout donut spin (radius ~1.4m so car stays cleanly inside lane!)
      speed = 3.4;
      steer = 0.96;
      isDrifting = true;
      isTurbo = true;
      hero.rotation.y += dt * 2.85;
      driftAngle += (0.52 - driftAngle) * Math.min(1, dt * 8);
      bodyRoll += (-0.068 - bodyRoll) * Math.min(1, dt * 8);
      if (Math.random() < dt * 3.0) {
        backfireTimer = 0.24;
        audioSys?.playBackfirePop?.();
      }
    } else if (launching) {
      // Hold on brake while revving
    } else if (handbrake && Math.abs(speed) > 4.0) {
      speed *= Math.max(0, 1 - dt * 1.15);
    } else if (gas) {
      speed = Math.min(maxSp, speed + dt * accelRate);
    } else if (brake) {
      speed = Math.max(-11, speed - dt * (speed > 0 ? 34.0 : 16.0));
    } else if (cruiseIdx > 0) {
      const targetSp = Math.min(maxSp, CRUISE_SPEEDS[cruiseIdx] / 3.6);
      speed += (targetSp - speed) * Math.min(1, dt * 2.2);
    } else if (autoCruise) {
      speed += (10.5 - speed) * dt * 1.4;
    } else {
      speed *= Math.max(0, 1 - dt * 1.45);
    }

    let steerInput = (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0);
    if (gpIn && Math.abs(gpIn.steer) > 0.01) steerInput = Math.max(-1, Math.min(1, steerInput + gpIn.steer));
    if (gpsAutopilot) {
      const ap = gpsNav.getAutopilotTarget(hero.position.x, hero.position.z, 22);
      if (!ap) {
        gpsAutopilot = false;
      } else {
        const wantYaw = Math.atan2(-(ap.wx - hero.position.x), -(ap.wz - hero.position.z));
        let diff = wantYaw - hero.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        steerInput = Math.max(-1, Math.min(1, diff * 1.85));
        const turnSlow = Math.max(0.45, 1.0 - Math.abs(diff) * 0.65);
        const targetSp = Math.min(carSpec.maxSpeed * 0.78, 22.5 * turnSlow);
        speed += (targetSp - speed) * Math.min(1, dt * 2.4);
      }
    }
    steer += (steerInput - steer) * Math.min(1, dt * 9.5);
    isDrifting = handbrake && Math.abs(speed) > 6.5 && Math.abs(steer) > 0.12;

    // Speed-sensitive steering (steady at 140+ km/h, nimble in city turns, sharp in Space drift!)
    const speedFactor = Math.min(1, Math.abs(speed) / 4.2);
    const highSpeedDamp = 1 / (1 + Math.abs(speed) * 0.018);
    const turnMult = (isDrifting ? carSpec.driftMult : 1.95) * (focusActive ? 1.65 : 1.0);
    if (Math.abs(speed) > 0.2) {
      hero.rotation.y += steer * dt * turnMult * highSpeedDamp * (speed >= 0 ? 1 : -1) * speedFactor;
    }

    // Rear slip angle during handbrake drift + physical chassis suspension roll & squat/dive
    const targetDrift = isDrifting ? steer * 0.36 * (speed >= 0 ? 1 : -1) : 0;
    driftAngle += (targetDrift - driftAngle) * Math.min(1, dt * 7.5);
    const longAccel = (speed - prevSpeed) / Math.max(0.008, dt);
    const targetPitch = Math.max(-0.055, Math.min(0.055, longAccel * 0.0016));
    const targetRoll = Math.max(-0.085, Math.min(0.085, -steer * Math.min(1, Math.abs(speed) / 18) * (isDrifting ? 0.08 : 0.05)));
    bodyPitch += (targetPitch - bodyPitch) * Math.min(1, dt * 10);
    bodyRoll += (targetRoll - bodyRoll) * Math.min(1, dt * 10);
    if (backfireTimer > 0) backfireTimer = Math.max(0, backfireTimer - dt);
    const exhId = garage.state.exhaustId || 'stock';
    if (!gas && wasHighGas && speed > (exhId === 'stock' ? 22 : 16)) {
      backfireTimer = exhId === 'stock' ? 0.24 : 0.42;
      audioSys?.playBackfirePop?.();
      if (exhId !== 'stock') setTimeout(() => audioSys?.playBackfirePop?.(), 145);
    }
    wasHighGas = gas && speed > (exhId === 'stock' ? 24 : 18);

    const idleRumble = (exhId !== 'stock' && Math.abs(speed) < 1.5) ? Math.sin(t * 42) * 0.0022 : 0;
    heroBodyPivot.rotation.set(bodyPitch, driftAngle, bodyRoll + idleRumble);
    const stTargetY = STANCE_MODES[stanceIdx].y;
    heroBodyPivot.position.y += (stTargetY - heroBodyPivot.position.y) * Math.min(1, dt * 6.5);
    const brakingNow = (brake && speed > 1.2) || (handbrake && Math.abs(speed) > 2.0);
    const reversingNow = speed < -0.4;
    // Heat carbon-ceramic brake discs glowing orange-red on hard braking from >65 km/h!
    const hardBrakeHeat = (brakingNow && Math.abs(speed) > 16) || launchCharge > 0.25;
    brakeDiscHeat = Math.max(0, Math.min(1, brakeDiscHeat + (hardBrakeHeat ? dt * 1.45 : -dt * 0.34)));
    hotBrakeMat.opacity = brakeDiscHeat * (timeMode === 'day' ? 0.45 : 0.85);
    // Active Aero GT3 Airbrake Wing tilts upright on hard braking above 80 km/h!
    if (heroSpoilerBlade) {
      const targetWingTilt = (brakingNow && Math.abs(speed) > 22) ? 0.46 : (isTurbo ? 0.03 : 0.09);
      heroSpoilerBlade.rotation.x += (targetWingTilt - heroSpoilerBlade.rotation.x) * Math.min(1, dt * 10);
    }
    const targetBrakeOp = brakingNow ? 0.62 : (timeMode === 'night' ? 0.14 : 0.0);
    const targetRevOp = reversingNow ? 0.56 : 0.0;
    brakeFlareMat.opacity += (targetBrakeOp - brakeFlareMat.opacity) * Math.min(1, dt * 16);
    revFlareMat.opacity += (targetRevOp - revFlareMat.opacity) * Math.min(1, dt * 16);

    // Move along actual travel vector with swept micro-substeps (<=0.42m/step) so even at 165 km/h you NEVER tunnel through a car!
    const moveYaw = hero.rotation.y - driftAngle * 0.45;
    fx = -Math.sin(moveYaw); fz = -Math.cos(moveYaw);
    const totalDx = fx * speed * dt;
    const totalDz = fz * speed * dt;
    const stepDist = Math.hypot(totalDx, totalDz);
    const substeps = Math.max(1, Math.min(8, Math.ceil(stepDist / 0.42)));
    const subDx = totalDx / substeps;
    const subDz = totalDz / substeps;

    let crashedVeh = null;
    for (let s = 0; s < substeps; s++) {
      const candX = hero.position.x + subDx;
      const candZ = hero.position.z + subDz;
      const vehHit = cityLife ? cityLife.checkCarCapsuleCollision(candX, candZ, hero.rotation.y, extraVehArg) : null;
      if (vehHit) {
        // Compute glancing vs head-on angle against the vehicle's collision normal
        const vLen = Math.hypot(subDx, subDz) || 1;
        const approach = -((subDx / vLen) * vehHit.nx + (subDz / vLen) * vehHit.nz);
        if (approach < 0.42) {
          // Glancing scrape along the side of a car: slide purely along tangent if clear!
          const tx = -vehHit.nz, tz = vehHit.nx;
          const tDot = subDx * tx + subDz * tz;
          const slideX = hero.position.x + tx * tDot;
          const slideZ = hero.position.z + tz * tDot;
          if (!cityLife.checkCarCapsuleCollision(slideX, slideZ, hero.rotation.y, extraVehArg) && !isBlockedWorld(slideX, slideZ)) {
            hero.position.x = slideX;
            hero.position.z = slideZ;
            speed *= 0.94;
            continue;
          }
        }
        // Solid crash: stay outside the struck vehicle, freeze the AI vehicle, recoil & shake!
        crashedVeh = vehHit;
        cityLife.registerCrash(vehHit);
        // Push safely out along normal only by a tiny margin away from the struck vehicle
        const pushX = hero.position.x + vehHit.nx * Math.min(0.28, vehHit.pen * 0.5 + 0.04);
        const pushZ = hero.position.z + vehHit.nz * Math.min(0.28, vehHit.pen * 0.5 + 0.04);
        if (!isBlockedWorld(pushX, pushZ)) {
          hero.position.x = pushX;
          hero.position.z = pushZ;
        }
        const impact = Math.min(1, Math.abs(speed) / 16);
        if (impact > 0.08) {
          audioSys.playBump(impact);
          missions.onVehicleCrash(impact);
          garage.onCrash();
          wantedSys.onTrafficCrash(impact, vehHit.kind === 'police');
          crashSparks.emit(hero.position.x, hero.position.y, hero.position.z, impact);
          if (impact > 0.22) {
            carHealth = Math.max(12, carHealth - impact * 22);
            updateCarHealthUi();
          }
          if (impact > 0.35) heroHeadlights.triggerHazard(3.5);
          camShake = Math.max(camShake, Math.min(0.42, impact * 0.36));
          bodyPitch += (speed >= 0 ? -0.075 : 0.055) * impact;
        }
        const recoil = Math.min(6.5, Math.max(1.2, Math.abs(speed) * 0.34));
        speed = speed >= 0 ? -recoil : recoil;
        break;
      }

      if (!isBlockedWorld(candX, candZ)) {
        hero.position.x = candX; hero.position.z = candZ;
      } else if (!isBlockedWorld(candX, hero.position.z) && !(cityLife && cityLife.checkCarCapsuleCollision(candX, hero.position.z, hero.rotation.y, extraVehArg))) {
        hero.position.x = candX;
        speed *= 0.88;
      } else if (!isBlockedWorld(hero.position.x, candZ) && !(cityLife && cityLife.checkCarCapsuleCollision(hero.position.x, candZ, hero.rotation.y, extraVehArg))) {
        hero.position.z = candZ;
        speed *= 0.88;
      } else {
        speed *= -0.18;
        break;
      }
    }

    // Safety depenetration if an external vehicle/tram nudged a stationary player
    if (!crashedVeh && cityLife) {
      const dep = cityLife.checkCarCapsuleCollision(hero.position.x, hero.position.z, hero.rotation.y, extraVehArg);
      if (dep && dep.pen < 1.6) {
        const px = hero.position.x + dep.nx * (dep.pen + 0.05);
        const pz = hero.position.z + dep.nz * (dep.pen + 0.05);
        if (!isBlockedWorld(px, pz)) {
          hero.position.x = px;
          hero.position.z = pz;
        }
        cityLife.registerCrash(dep);
      }
    }
    camShake = Math.max(0, camShake - dt * 1.9);
    const gyCar = groundYAt(hero.position.x, hero.position.z) + (stuntState.airHeight || 0);
    hero.position.y += (gyCar - hero.position.y) * Math.min(1, dt * (stuntState.airborne ? 24 : 14));
    if (stuntState.airborne) {
      hero.rotation.x += (stuntState.jumpPitch - hero.rotation.x) * Math.min(1, dt * 8);
    } else if (elevation && !isOnSolnechnyBridge(hero.position.x, hero.position.z)) {
      const { dhdx, dhdz } = elevation.slopeWorld(hero.position.x, hero.position.z);
      const slopeFwd = dhdx * fx + dhdz * fz;
      const targetSlope = Math.max(-0.20, Math.min(0.20, Math.atan(slopeFwd)));
      hero.rotation.x += (targetSlope - hero.rotation.x) * Math.min(1, dt * 8);
    } else {
      hero.rotation.x *= Math.max(0, 1 - dt * 8);
    }

    if (autoCruise && Math.hypot(hero.position.x - KRASNAYA_WORLD_X, hero.position.z - KRASNAYA_WORLD_Z) > 220) {
      hero.position.set(KRASNAYA_WORLD_X + 18, groundYAt(KRASNAYA_WORLD_X + 18, KRASNAYA_WORLD_Z + 36), KRASNAYA_WORLD_Z + 36);
      hero.rotation.set(0, -0.23, 0);
    }
    for (const w of heroWheels) w.rotation.x -= speed * dt * 2.8;
    for (const fw of heroFrontWheels) fw.rotation.y = steer * 0.38;
    activeX = hero.position.x; activeZ = hero.position.z; activeYaw = hero.rotation.y;
  }

  // Update GPS navigator, active taxi/delivery mission, Garage drift-combo, 7-District quest & Street Races!
  const gpsRt = gpsNav.update(dt, t, activeX, activeZ);
  missions.update(dt, t, activeX, activeZ);
  const prevDriftMult = garage.driftMult || 1;
  garage.update(dt, activeX, activeZ, speed, isDrifting, onFoot, driftAngle);
  if ((garage.driftMult || 1) > prevDriftMult) audioSys?.playDriftMultUp?.(garage.driftMult);
  streetRaces.update(dt, t, activeX, activeZ, activeYaw);
  wantedSys.update(dt, t, { x: activeX, z: activeZ, yaw: activeYaw, speed, onFoot, isRacing: Boolean(streetRaces.active) });
  const radioBeat = radioSys.update(rawDt, onFoot);
  if (radioBeat > 0) {
    underglowNeon.pulse(radioBeat, timeMode);
    const eqBars = document.querySelectorAll('#radioMiniPill .eq-bars i');
    eqBars.forEach((bar, idx) => {
      const h = Math.round(3 + Math.min(1, radioBeat * (0.75 + 0.35 * Math.sin(t * 9 + idx * 1.7))) * 9);
      bar.style.height = `${h}px`;
      bar.style.animation = 'none';
    });
  }
  stuntState = activitiesSys.update(rawDt, t, {
    x: activeX, z: activeZ, yaw: activeYaw, speed, onFoot, isDrifting,
    wantedStars: wantedSys.stars, camMode, radioBeat,
    walkJumpY: walker.jumpY, walkWave: walker.waveTimer > 0,
  });
  const duelHudText = duelSys.update(dt, t, activeX, activeZ, speed);
  const trialHudText = trialSys.update(dt, { x: activeX, z: activeZ, kmh: Math.abs(speed) * 3.6 });
  convoySys.update(dt, t, { heroX: hero.position.x, heroZ: hero.position.z, heroYaw: hero.rotation.y, heroSpeed: speed, timeMode });
  if (trialHudText || duelHudText) {
    const dp = document.getElementById('driftPill');
    if (dp) { dp.classList.add('show'); dp.textContent = trialHudText || duelHudText; }
  }
  if (stuntState.driftZoneText) {
    const dp = document.getElementById('driftPill');
    if (dp) { dp.classList.add('show'); dp.textContent = stuntState.driftZoneText; }
  } else if (!duelHudText && !garage.driftScore) {
    // Live Golden Sun treasure-hunter proximity alert (<145m)
    const ns = activitiesSys.getNearestUncollectedSun?.(activeX, activeZ);
    const dp = document.getElementById('driftPill');
    if (ns && ns.dist < 145 && dp) {
      dp.classList.add('show');
      dp.textContent = `☀ Золотое Солнце рядом: ${Math.round(ns.dist)} м`;
    } else if (dp && dp.textContent.startsWith('☀')) {
      dp.classList.remove('show');
    }
  }
  const nearVeh = cityLife ? cityLife.findNearestVehicles(activeX, activeZ) : null;
  if (nearVeh?.moving && nearVeh.moving.kind === 'tram' && nearVeh.moving.d < 24) {
    audioSys?.playTramBell?.();
  }
  const tuneB = garage.getTuningBonus();
  nitroStats.update(rawDt, {
    x: activeX, z: activeZ, speed, onFoot, isTurbo, isDrifting,
    nearestMovingDist: nearVeh?.moving ? nearVeh.moving.d : 999,
    burnMult: tuneB.nitroBurnMult,
    regenMult: tuneB.nitroRegenMult,
  });
  if (autoDayCycle) {
    dayCycleTimer += rawDt;
    if (dayCycleTimer >= 75) {
      dayCycleTimer = 0;
      applyTimeOfDay(TIME_MODES[(TIME_MODES.indexOf(timeMode) + 1) % TIME_MODES.length]);
    }
  }
  if (autoWeatherCycle) {
    weatherCycleTimer += rawDt;
    if (weatherCycleTimer >= 85) {
      weatherCycleTimer = 0;
      applyWeather(weatherCtrl.cycle());
    }
  }
  if (garageRevTimer > 0) garageRevTimer = Math.max(0, garageRevTimer - rawDt);
  if (streetAcc > 0.25) {
    if (gpsRt) updateGpsHud(gpsRt);
    if (missions.active) renderMissionHud(missions.getSnapshot());
    if (!onFoot && heroHeadlights.getBeamMode() === 'fso' && Math.abs(speed) > 8 && cityLife) {
      cityLife.honkAtTraffic(hero.position.x, hero.position.z, hero.rotation.y);
    }
    storySys.update({
      x: activeX, z: activeZ, kmh: Math.abs(speed) * 3.6,
      wantedStars: wantedSys.stars, driftScore: garage.driftScore || 0, bestDrift: garage.state.bestDrift || 0,
    });
    // Check live GTA Achievement unlocks!
    if (nitroStats.stats.topKmh >= 200) achSys.unlock('speed_200');
    if (garage.state.bestDrift >= 500) achSys.unlock('drift_500');
    if (garage.state.bestDrift >= 1000) achSys.unlock('drift_1k');
    if (duelSys.stats.wins >= 1) achSys.unlock('duel_win');
    if (activitiesSys.state.suns.length >= 3) achSys.unlock('sun_3');
    if (garage.state.visited.length >= 5) achSys.unlock('dist_5');
    if (garage.state.tuning && (garage.state.tuning.engine > 0 || garage.state.tuning.nitro > 0 || garage.state.tuning.drift > 0)) achSys.unlock('tuning');
    if (!onFoot && activeX > 6780 && activeX < 11750 && activeZ < -1950 && activeZ > -3600) achSys.unlock('pilot_krr');
    if (activitiesSys.carMeets?.some(m => m.visited)) achSys.unlock('car_meet');
    if (nitroStats.stats.bestZero100 > 0 && nitroStats.stats.bestZero100 < 4.5) achSys.unlock('drag_fast');
    if (activeX < -68000) achSys.unlock('riviera_sea');
    if (activeZ > 36000 && activeX > 1500) achSys.unlock('caucasus_pass');
    if (convoySys.isActive()) achSys.unlock('convoy_123');
    if (storySys.getCount() >= 1) achSys.unlock('story_hero');
    if (garage.state.spoilerOn || (garage.state.liveryId && garage.state.liveryId !== 'none')) achSys.unlock('custom_gt3');
  }

  // Rebase floating origin & stream chunks/tiles + lazy-load Krasnaya Hero when approaching center
  rebaseOriginIfNeeded(activeX, activeZ);
  if (cityV3.ready) parkStream.update(activeX, activeZ);
  cityV3.update(activeX, activeZ);
  if (cityLife) cityLife.update(dt, t, activeX, activeZ, cityV3, !onFoot);
  if (yumrSbsExpansion && yumrSbsExpansion.update) yumrSbsExpansion.update(rawDt, t);

  const distKras = Math.hypot(activeX - KRASNAYA_WORLD_X, activeZ - KRASNAYA_WORLD_Z);
  const distPark = Math.hypot(activeX, activeZ);
  if (distKras < 1350 && !krasnayaLoadPromise) ensureKrasnayaHero();
  if (krasnayaReflector) krasnayaReflector.visible = distKras < 920;
  if (parkWater) parkWater.visible = distPark < 920;

  const activeY = groundYAt(activeX, activeZ);
  const relX = activeX - originX;
  const relZ = activeZ - originZ;

  const nearAirport = activeX > 5200 && activeX < 12400 && activeZ > -4200 && activeZ < -800;
  const nearSea = Math.hypot(activeX + 99500, activeZ - 32400) < 3200 || Math.hypot(activeX + 77500, activeZ - 49800) < 3200 || Math.hypot(activeX + 137800, activeZ - 12900) < 3400;
  audioSys.update(dt, {
    onFoot, speed, isPark: distPark < 550 || Math.hypot(activeX + 1820, activeZ + 3560) < 550, nearAirport, nearSea, timeMode,
    drifting: isDrifting, turbo: isTurbo && Math.abs(speed) > 4, weather: weatherCtrl.mode,
    exhaust: garage.getActiveExhaustSpec(),
    carId: garage.state.carId,
  });

  // GTA 6 Post-Process, Weather Lightning, Exhaust Nitro Flames & Persistent Drift Tire Skidmarks
  const lightning = weatherCtrl.update(dt);
  const kmhLive = Math.abs(speed) * 3.6;
  const speedNorm = Math.max(0, Math.min(1, (kmhLive - 85) / 110));
  smoothTurboFx += ((isTurbo && !onFoot && kmhLive > 25 ? 1 : 0) - smoothTurboFx) * Math.min(1, rawDt * 6);
  smoothFocusFx += ((focusActive ? 1 : 0) - smoothFocusFx) * Math.min(1, rawDt * 8);
  gtaPass.uniforms.uTime.value = t;
  gtaPass.uniforms.uSpeedNorm.value = speedNorm;
  gtaPass.uniforms.uTurbo.value = smoothTurboFx;
  gtaPass.uniforms.uFocus.value = smoothFocusFx;
  gtaPass.uniforms.uLightning.value = lightning;
  fireworkShow.update(rawDt, { isNight: timeMode === 'night', playerX: activeX, playerZ: activeZ });

  exhaustNitro.update(dt, t, { active: (isTurbo && !onFoot && (keys.KeyW || keys.ArrowUp)) || backfireTimer > 0 || garageRevTimer > 0, onFoot, speed: garageRevTimer > 0 ? 32 : speed });
  const hardBrake = !onFoot && speed > 11 && Boolean(keys.KeyS || keys.ArrowDown || keys.Space);
  if (hardBrake && speed > 18) brakeHeat = Math.min(1, brakeHeat + rawDt * 2.4);
  else brakeHeat = Math.max(0, brakeHeat - rawDt * 0.42);
  brakeHeatMat.opacity = brakeHeat * 0.72;
  const burnout = !onFoot && ((isTurbo && Boolean(keys.KeyW || keys.ArrowUp) && speed > 0.5 && speed < 14) || launchCharge > 0.15);
  tireSkids.stamp(hero.position.x, hero.position.y, hero.position.z, hero.rotation.y, !onFoot && (isDrifting || hardBrake));
  rainRipples.update(dt, { wx: activeX, wy: activeY, wz: activeZ, active: weatherCtrl.isWet() });
  driftSmoke.update(dt, {
    wx: hero.position.x, wy: hero.position.y, wz: hero.position.z, yaw: hero.rotation.y,
    active: !onFoot && (isDrifting || hardBrake || burnout || donutMode),
    wetSpray: !onFoot && weatherCtrl.isWet() && Math.abs(speed) > 12,
    smokeColor: garage.getActiveSmokeHex(),
    intensity: donutMode ? 2.1 : isDrifting ? 1.2 : 0.75,
    isNight: timeMode === 'night',
    hoodDamage: !onFoot && carHealth < 48,
  });

  for (let i = 0; i < followLamps.length; i++) {
    const ahead = (i - 1) * 18;
    followLamps[i].position.set(relX + fx * ahead, activeY + 7.6, relZ + fz * ahead);
    followLamps[i].intensity = timeMode === 'night' ? (distKras < 900 ? 0.48 : 0.46) : 0;
  }
  moon.position.set(relX + 62, activeY + 58, relZ + 44);
  moon.target.position.set(relX, activeY, relZ);

  // Animate Krasnaya local traffic when nearby
  if (krasnayaGroup && distKras < 1100) {
    for (const tr of traffic) {
      tr.dist = (tr.dist + tr.dir * tr.speed * dt + tr.len) % tr.len;
      const p = samplePolylineOffset(tr.pts, tr.dist, tr.laneOff || 0);
      tr.mesh.position.set(p.x, 0, p.z);
      tr.mesh.rotation.y = p.yaw + (tr.dir < 0 ? Math.PI : 0);
      for (const w of tr.wheels) w.rotation.x -= tr.speed * dt * 2.8;
    }
  }

  // Update street / district HUD label
  if (streetAcc > 0.45) {
    streetAcc = 0;
    updateActiveTab(activeX, activeZ);
    let label = lastKnownPlace;
    if (krasnayaOsmData && distKras < 860) {
      const lx = activeX - KRASNAYA_WORLD_X, lz = activeZ - KRASNAYA_WORLD_Z;
      let bestD = 900;
      for (const r of krasnayaOsmData.roads) {
        if (!r.name) continue;
        for (const [x, z] of r.pts) {
          const d = (x - lx) ** 2 + (z - lz) ** 2;
          if (d < bestD) { bestD = d; label = r.name; }
        }
      }
    } else if (isNearPark(activeX, activeZ) || isOnSolnechnyBridge(activeX, activeZ)) {
      label = isOnSolnechnyBridge(activeX, activeZ)
        ? 'Мост через Старую Кубань · Выезд на Ставропольскую'
        : 'Парк «Солнечный остров»';
    } else {
      // Query real OSM street name from 2,800+ Krasnodar road-graph streets before falling back to landmark!
      const nrp = gpsNav?.ready ? gpsNav.getNearestRoadPose(activeX, activeZ) : null;
      if (nrp && nrp.street && nrp.street !== 'Дорога Краснодара' && Math.hypot(nrp.x - activeX, nrp.z - activeZ) < 95) {
        label = nrp.street;
      } else {
        let bestD = 1e9;
        for (const tp of CITY_TELEPORTS) {
          const d = Math.hypot(tp.parkX - activeX, (tp.parkZ + PARK_TO_WORLD_Z) - activeZ);
          if (d < bestD) { bestD = d; label = tp.name; }
        }
      }
    }
    document.getElementById('streetName').textContent = label;
    // Show GTA-style District Crossing cinema subtitle when moving into a new district!
    const nearestTp = CITY_TELEPORTS.reduce((best, tp) => {
      const d = Math.hypot(tp.parkX - activeX, (tp.parkZ + PARK_TO_WORLD_Z) - activeZ);
      return d < best.d ? { d, tp } : best;
    }, { d: 1e9, tp: null }).tp;
    if (nearestTp) showDistrictBanner(nearestTp.group, nearestTp.name);
    const altEl = document.getElementById('altVal');
    if (altEl) altEl.textContent = `${activeY >= 0 ? '+' : ''}${activeY.toFixed(1)} м рельеф`;
  }

  // Rain around camera (render-relative; angled faster during Kuban thunderstorm!)
  if (rainLines.visible) {
    const rp = rainGeo.attributes.position.array;
    const rainFall = weatherCtrl.mode === 'storm' ? 28 : weatherCtrl.isWet() ? 22 : 18;
    const rainWind = weatherCtrl.mode === 'storm' ? 0.24 : weatherCtrl.isWet() ? 0.14 : 0.07;
    for (let i = 0; i < rainN; i++) {
      let y = rp[i * 6 + 1] - dt * rainFall;
      if (y < 0) y = 20;
      rp[i * 6 + 1] = y;
      rp[i * 6 + 3] = rp[i * 6] - rainWind;
      rp[i * 6 + 4] = y - (weatherCtrl.mode === 'storm' ? 0.88 : 0.62);
    }
    rainGeo.attributes.position.needsUpdate = true;
    rainLines.position.set(relX, activeY, relZ);
  }

  // Soft wet-road fine mist spray (only on wet asphalt — dry driving uses clean TireSkidmarkPool & DriftSmokePool!)
  const rx = Math.cos(hero.rotation.y), rz = -Math.sin(hero.rotation.y);
  const showWetMist = !onFoot && weatherCtrl.isWet() && Math.abs(speed) > 9;
  sprayPoints.visible = showWetMist;
  if (showWetMist) {
    const sp = sprayGeo.attributes.position.array;
    const carY = hero.position.y;
    sprayPoints.material.size = isDrifting ? 0.62 : 0.44;
    sprayPoints.material.opacity = isDrifting ? 0.34 : 0.22;
    for (let i = 0; i < sprayN; i++) {
      const side = i % 2 === 0 ? -0.82 : 0.82;
      const life = (t * 3.8 + i * 0.17) % 1;
      const back = 1.85 + life * (1.6 + Math.abs(speed) * 0.12);
      const scatter = Math.sin(i * 4.3 + t * 2) * life * 0.55;
      sp[i * 3] = hero.position.x + rx * (side + scatter) - fx * back;
      sp[i * 3 + 1] = carY + 0.16 + life * 0.82 - life * life * 0.38;
      sp[i * 3 + 2] = hero.position.z + rz * (side + scatter) - fz * back;
    }
    sprayGeo.attributes.position.needsUpdate = true;
  }

  // Dynamic speed + N2O turbo FOV surge across all driving camera modes
  const targetFov = (!onFoot && camMode !== 'drone')
    ? 52 + Math.min(13, Math.max(0, (Math.abs(speed) - 12) * 0.42)) + smoothTurboFx * 5.0
    : 52;
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6);
    camera.updateProjectionMatrix();
  }

  // Smooth chase yaw follow
  let yawDiff = activeYaw - smoothCamYaw;
  while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
  while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
  smoothCamYaw += yawDiff * Math.min(1, dt * 7.5);

  const lookBack = !onFoot && Boolean(keys.KeyZ);
  document.getElementById('rearMirrorPill')?.classList.toggle('show', lookBack && !photoMode.isActive() && !garage.isOpen());
  if (autoDirector && !onFoot && !garage.isOpen() && !photoMode.isActive() && !fpvDrone.active) {
    autoDirectorTimer += rawDt;
    if (autoDirectorTimer >= 8.0) {
      autoDirectorTimer = 0;
      const dirModes = ['chase', 'cockpit', 'bumper', 'cinematic'];
      const nextIdx = (dirModes.indexOf(camMode) + 1) % dirModes.length;
      setCameraMode(dirModes[nextIdx]);
    }
  }
  if (garage.isOpen() && !onFoot) {
    // GTA 6 Live Showroom Camera Presets (road-corridor framed so sidewalk trees never clip!) + 2-Point Studio Spotlight!
    let orb = activeYaw + t * 0.38;
    let camDist = 4.45, camH = 1.52, lookY = -0.52, lookFwd = 0, lookSide = 0;
    if (garageCamView === 'front') {
      orb = activeYaw + Math.PI + 0.44; camDist = 4.25; camH = 1.36; lookY = -0.44;
    } else if (garageCamView === 'wheel') {
      orb = activeYaw + Math.PI * 0.56; camDist = 2.85; camH = 0.72; lookY = -0.22; lookFwd = 1.15;
    } else if (garageCamView === 'cabin') {
      orb = activeYaw + Math.PI * 0.68; camDist = 2.65; camH = 1.92; lookY = 0.35; lookFwd = 0.25;
    } else if (garageCamView === 'rear') {
      orb = activeYaw + 0.28; camDist = 4.35; camH = 1.24; lookY = -0.42;
    }
    const hFx = -Math.sin(activeYaw), hFz = -Math.cos(activeYaw);
    const hRx = Math.cos(activeYaw), hRz = -Math.sin(activeYaw);
    const lx = relX + hFx * lookFwd + hRx * lookSide;
    const lz = relZ + hFz * lookFwd + hRz * lookSide;
    camera.position.set(lx + Math.sin(orb) * camDist, hero.position.y + camH, lz + Math.cos(orb) * camDist);
    camera.lookAt(lx, hero.position.y + lookY, lz);
    garageKeyLight.position.set(relX + Math.sin(orb + 0.65) * 4.8, hero.position.y + 3.2, relZ + Math.cos(orb + 0.65) * 4.8);
    garageRimLight.position.set(relX + Math.sin(orb - 2.3) * 4.6, hero.position.y + 2.4, relZ + Math.cos(orb - 2.3) * 4.6);
    garageRimLight.color.setHSL(((t * 0.06) % 1 + 1) % 1, 0.88, 0.62);
    garageKeyLight.intensity = 18.0;
    garageRimLight.intensity = 13.5;
  } else {
    garageKeyLight.intensity = 0;
    garageRimLight.intensity = 0;
  }
  if (garage.isOpen() && !onFoot) {
    // handled above
  } else if (fpvDrone.active) {
    // Free-flying GTA 6 FPV City Drone (WASD move, Space/Shift altitude, Mouse orbit!)
    const flySpd = (keys.KeyE ? 65 : 28) * rawDt;
    const dyaw = fpvDrone.yaw + camOrbit;
    const dfx = -Math.sin(dyaw), dfz = -Math.cos(dyaw);
    const drx = Math.cos(dyaw), drz = -Math.sin(dyaw);
    if (keys.KeyW || keys.ArrowUp) { fpvDrone.x += dfx * flySpd; fpvDrone.z += dfz * flySpd; }
    if (keys.KeyS || keys.ArrowDown) { fpvDrone.x -= dfx * flySpd; fpvDrone.z -= dfz * flySpd; }
    if (keys.KeyA || keys.ArrowLeft) { fpvDrone.x -= drx * flySpd; fpvDrone.z -= drz * flySpd; }
    if (keys.KeyD || keys.ArrowRight) { fpvDrone.x += drx * flySpd; fpvDrone.z += drz * flySpd; }
    if (keys.Space) fpvDrone.y += 18 * rawDt;
    if (keys.ShiftLeft || keys.ShiftRight) fpvDrone.y -= 18 * rawDt;
    const floorY = groundYAt(fpvDrone.x, fpvDrone.z) + 2.5;
    fpvDrone.y = Math.max(floorY, Math.min(floorY + 260, fpvDrone.y));
    const droneAlt = Math.max(0, Math.round(fpvDrone.y - (floorY - 2.5)));
    const droneDist = Math.round(Math.hypot(fpvDrone.x - hero.position.x, fpvDrone.z - hero.position.z));
    const dpDrone = document.getElementById('driftPill');
    if (dpDrone) {
      dpDrone.classList.add('show');
      dpDrone.textContent = `🛸 FPV ДРОН · Высота ${droneAlt} м · ${droneDist} м от авто · E форсаж`;
    }
    const dxRel = fpvDrone.x - originX;
    const dzRel = fpvDrone.z - originZ;
    camera.position.set(dxRel, fpvDrone.y, dzRel);
    camera.lookAt(dxRel + dfx * 32, fpvDrone.y + Math.sin(fpvDrone.pitch) * 32, dzRel + dfz * 32);
  } else if (onFoot) {
    const cyaw = activeYaw + camOrbit;
    const bob = Math.abs(speed) > 0.2 ? Math.sin(t * 9) * 0.05 : 0;
    const eyeH = activeY + 1.72 + bob;
    if (camMode === 'drone') {
      camera.position.set(relX + Math.sin(cyaw) * 26, activeY + 30, relZ + Math.cos(cyaw) * 26);
      camera.lookAt(relX, activeY + 1.2, relZ);
    } else if (camMode === 'hood' || camMode === 'bumper') {
      // First-person walking view
      camera.position.set(relX, eyeH, relZ);
      camera.lookAt(relX - Math.sin(cyaw) * 14, eyeH - 0.10, relZ - Math.cos(cyaw) * 14);
    } else {
      // GTA 6 3rd-person over-the-shoulder walking camera showing our animated avatar!
      const dist = 3.6;
      camera.position.set(relX + Math.sin(cyaw) * dist, activeY + 2.15 + bob * 0.5, relZ + Math.cos(cyaw) * dist);
      camera.lookAt(relX - Math.sin(cyaw) * 6, activeY + 1.48, relZ - Math.cos(cyaw) * 6);
    }
  } else if (lookBack) {
    // Hold Z: instant GTA Look-Back Rearview Mirror camera (watch pursuing DPS 123 cars!)
    const dist = 5.8;
    const byaw = activeYaw + Math.PI;
    camera.position.set(relX + Math.sin(byaw) * dist, hero.position.y + 2.05, relZ + Math.cos(byaw) * dist);
    camera.lookAt(relX - Math.sin(byaw) * 18, hero.position.y + 1.15, relZ - Math.cos(byaw) * 18);
  } else if (camMode === 'cockpit') {
    // Realistic Driver-Seat First-Person Cockpit Cam w/ G-Force cornering lean, accel pushback & apex look!
    const cyaw = activeYaw + camOrbit * 0.55 + steer * 0.14;
    const hFx = -Math.sin(activeYaw), hFz = -Math.cos(activeYaw);
    const hRx = Math.cos(activeYaw), hRz = -Math.sin(activeYaw);
    const gLat = steer * Math.min(1, Math.abs(speed) / 22) * 0.065;
    const gLong = bodyPitch * 2.0;
    const vib = Math.abs(speed) > 25 ? Math.sin(t * 52) * 0.004 * Math.min(1, (Math.abs(speed) - 25) / 35) : 0;
    camera.position.set(
      relX - hRx * (0.36 + gLat) - hFx * (0.05 + gLong),
      hero.position.y + 1.03 + heroBodyPivot.position.y + vib,
      relZ - hRz * (0.36 + gLat) - hFz * (0.05 + gLong)
    );
    camera.lookAt(
      relX - hRx * 0.28 - Math.sin(cyaw) * 26,
      hero.position.y + 1.00 + heroBodyPivot.position.y - bodyPitch * 3.2,
      relZ - hRz * 0.28 - Math.cos(cyaw) * 26
    );
  } else if (camMode === 'bumper') {
    // Low road-hugging high-speed Bumper Cam (0.72m above asphalt!)
    const cyaw = activeYaw + camOrbit * 0.35;
    const hFx = -Math.sin(activeYaw), hFz = -Math.cos(activeYaw);
    camera.position.set(relX + hFx * 2.25, hero.position.y + 0.72, relZ + hFz * 2.25);
    camera.lookAt(relX - Math.sin(cyaw) * 28, hero.position.y + 0.78, relZ - Math.cos(cyaw) * 28);
  } else if (camMode === 'hood') {
    const cyaw = activeYaw + camOrbit * 0.4;
    const hFx = -Math.sin(activeYaw), hFz = -Math.cos(activeYaw);
    camera.position.set(relX + hFx * 0.35, hero.position.y + 1.26, relZ + hFz * 0.35);
    camera.lookAt(relX - Math.sin(cyaw) * 24, hero.position.y + 1.15, relZ - Math.cos(cyaw) * 24);
  } else if (camMode === 'cinematic') {
    // GTA 6 Dynamic Multi-Angle Sweeping Cinematic Camera (road-corridor framed so trees never clip!)
    const shot = Math.floor(t / 6.0) % 3;
    if (shot === 0) {
      // Dramatic low hero front-3/4 tracking shot staying within lane width
      const a = activeYaw + Math.PI + 0.36 + Math.sin(t * 0.35) * 0.10;
      camera.position.set(relX + Math.sin(a) * 5.8, hero.position.y + 1.18, relZ + Math.cos(a) * 5.8);
      camera.lookAt(relX, hero.position.y + 0.85, relZ);
    } else if (shot === 1) {
      // Low rear-3/4 quarter-panel action chase sweep (stays cleanly on asphalt!)
      const a = activeYaw - 0.34 + Math.sin(t * 0.4) * 0.12;
      camera.position.set(relX + Math.sin(a) * 5.2, hero.position.y + 1.02, relZ + Math.cos(a) * 5.2);
      camera.lookAt(relX - Math.sin(activeYaw) * 6.5, hero.position.y + 0.92, relZ - Math.cos(activeYaw) * 6.5);
    } else {
      // Sweeping elevated vice-city helicopter follow angle
      const a = smoothCamYaw + 0.30 + Math.sin(t * 0.25) * 0.18;
      camera.position.set(relX + Math.sin(a) * 13.5, hero.position.y + 7.4, relZ + Math.cos(a) * 13.5);
      camera.lookAt(relX - Math.sin(activeYaw) * 8, hero.position.y + 1.0, relZ - Math.cos(activeYaw) * 8);
    }
  } else if (camMode === 'drone') {
    const cyaw = smoothCamYaw + camOrbit;
    camera.position.set(relX + Math.sin(cyaw) * 26, hero.position.y + 32, relZ + Math.cos(cyaw) * 26);
    camera.lookAt(relX - Math.sin(activeYaw) * 10, hero.position.y + 1.0, relZ - Math.cos(activeYaw) * 10);
  } else {
    if (teleportPullIn > 0) teleportPullIn = Math.max(0, teleportPullIn - rawDt * 1.25);
    const pullEase = teleportPullIn * teleportPullIn;
    const dist = 6.1 + Math.min(1.6, Math.abs(speed) * 0.036) + pullEase * 8.5;
    const cyaw = smoothCamYaw + camOrbit;
    camera.position.set(relX + Math.sin(cyaw) * dist, hero.position.y + 2.22 + pullEase * 5.2, relZ + Math.cos(cyaw) * dist);
    camera.lookAt(relX - Math.sin(activeYaw) * 14, hero.position.y + 1.18, relZ - Math.cos(activeYaw) * 14);
  }
  celestialDisc.update(camera.position, weatherCtrl.lightningVal);
  const srf = document.getElementById('stormRimFlash');
  if (srf) srf.style.opacity = weatherCtrl.lightningVal > 0.2 ? String(Math.min(0.85, weatherCtrl.lightningVal * 0.72).toFixed(2)) : '0';
  skyClouds.update(t, camera.position);
  updateCompassHud(activeYaw, activeX, activeZ);

  if (camShake > 0.005) {
    const sx = (Math.sin(t * 73) * 0.5 + Math.cos(t * 41) * 0.5) * camShake;
    const sy = Math.sin(t * 59) * camShake * 0.6;
    camera.position.x += sx;
    camera.position.y += sy;
  }
  // Terrain ground-clearance guard so steep Black Sea / Caucasus hills never clip camera underground!
  if (!photoMode.isActive() && !fpvDrone.active) {
    camera.up.set(0, 1, 0);
    const camFloor = groundYAt(camera.position.x + originX, camera.position.z + originZ) + 0.52;
    if (camera.position.y < camFloor) camera.position.y = camFloor;
  }

  const kmh = Math.round(Math.abs(speed) * 3.6);
  // GTA VI High-Speed N2O Radial Streaks OR Cockpit Cam Wet Windshield Raindrops + Sweeping Wipers!
  const slCanvas = document.getElementById('speedLinesCanvas');
  if (slCanvas) {
    const showWipers = !onFoot && !fpvDrone.active && camMode === 'cockpit' && weatherCtrl.isWet();
    const showLines = !onFoot && !fpvDrone.active && !showWipers && ((isTurbo && kmh > 92) || kmh > 158);
    if (showWipers) {
      slCanvas.style.opacity = '0.92';
      const sctx = slCanvas.getContext('2d');
      const sw = slCanvas.width, sh = slCanvas.height;
      sctx.clearRect(0, 0, sw, sh);
      // Clip strictly to the upper windshield glass above the Ferrari dashboard cowl (0..66% height)!
      const cowlY = sh * 0.66;
      sctx.save();
      sctx.beginPath(); sctx.rect(0, 0, sw, cowlY); sctx.clip();
      const isStorm = weatherCtrl.mode === 'storm';
      const dropN = isStorm ? 68 : 42;
      const wiperSpd = isStorm ? 4.4 : 2.8;
      const sweep = 0.5 + 0.5 * Math.sin(t * wiperSpd);
      const bladeAng = -1.22 + sweep * 1.12;
      for (let i = 0; i < dropN; i++) {
        const dx = ((i * 197.3) % sw);
        const dy = ((i * 91.7 + t * (48 + (i % 5) * 18)) % cowlY);
        const aL = Math.atan2(dy - cowlY, dx - sw * 0.34);
        const aR = Math.atan2(dy - cowlY, dx - sw * 0.68);
        const inWipe = (Math.hypot(dx - sw * 0.34, dy - cowlY) < sh * 0.48 && Math.abs(aL - (bladeAng - Math.PI * 0.5)) < 0.26)
          || (Math.hypot(dx - sw * 0.68, dy - cowlY) < sh * 0.48 && Math.abs(aR - (bladeAng - Math.PI * 0.5)) < 0.26);
        if (inWipe) continue;
        sctx.fillStyle = 'rgba(205, 236, 255, 0.36)';
        sctx.beginPath();
        sctx.ellipse(dx, dy, 2.2, 4.4 + Math.min(8, kmh * 0.04), 0, 0, Math.PI * 2);
        sctx.fill();
      }
      // Dual realistic sweeping black rubber wiper blades rooted cleanly at the windshield cowl!
      sctx.lineCap = 'round';
      for (const pivX of [sw * 0.30, sw * 0.66]) {
        const pivY = cowlY + 4;
        const len = sh * 0.44;
        const tipX = pivX + Math.sin(bladeAng) * len;
        const tipY = pivY - Math.cos(bladeAng) * len;
        sctx.strokeStyle = 'rgba(14, 18, 26, 0.84)';
        sctx.lineWidth = 6.5;
        sctx.beginPath(); sctx.moveTo(pivX, pivY); sctx.lineTo(tipX, tipY); sctx.stroke();
        sctx.strokeStyle = 'rgba(130, 175, 215, 0.32)';
        sctx.lineWidth = 1.4;
        sctx.beginPath(); sctx.moveTo(pivX, pivY); sctx.lineTo(tipX, tipY); sctx.stroke();
      }
      sctx.restore();
    } else if (showLines) {
      const intensity = Math.min(1, isTurbo ? (kmh - 85) / 140 : (kmh - 150) / 110);
      slCanvas.style.opacity = String((0.18 + intensity * 0.56).toFixed(2));
      const sctx = slCanvas.getContext('2d');
      const sw = slCanvas.width, sh = slCanvas.height;
      sctx.clearRect(0, 0, sw, sh);
      const cx = sw * 0.5, cy = sh * 0.48;
      const lines = Math.round(14 + intensity * 20);
      sctx.lineWidth = isTurbo ? 2.0 : 1.4;
      for (let i = 0; i < lines; i++) {
        const ang = (i / lines) * Math.PI * 2 + Math.sin(t * 17 + i * 3.1) * 0.08;
        const rIn = Math.min(sw, sh) * (0.37 - intensity * 0.05 + ((i * 37) % 10) * 0.012);
        const rOut = Math.hypot(sw, sh) * 0.55;
        sctx.strokeStyle = isTurbo && i % 3 === 0 ? 'rgba(98, 240, 255, 0.72)' : 'rgba(255, 246, 232, 0.58)';
        sctx.beginPath();
        sctx.moveTo(cx + Math.cos(ang) * rIn, cy + Math.sin(ang) * rIn);
        sctx.lineTo(cx + Math.cos(ang) * rOut, cy + Math.sin(ang) * rOut);
        sctx.stroke();
      }
    } else if (slCanvas.style.opacity !== '0') {
      slCanvas.style.opacity = '0';
    }
  }
  const spValEl = document.getElementById('spVal');
  if (spValEl) {
    spValEl.textContent = useMph ? Math.round(kmh * 0.621371) : kmh;
    spValEl.classList.toggle('hyperspeed', !onFoot && kmh >= 190);
  }
  document.getElementById('spBar').style.width = Math.min(100, Math.round(kmh / 240 * 100)) + '%';
  const focusBarEl = document.getElementById('focusBar');
  if (focusBarEl) focusBarEl.style.width = `${Math.round(focusEnergy)}%`;
  const gearEl = document.getElementById('gearVal');
  let rpmFrac = 0.08;
  if (gearEl) {
    const gTxt = onFoot ? '' : (speed < -0.5 ? 'R' : kmh < 2 ? 'N' : kmh < 44 ? '1' : kmh < 82 ? '2' : kmh < 120 ? '3' : kmh < 158 ? '4' : kmh < 196 ? '5' : '6');
    if (gTxt !== gearEl.textContent) {
      if (gTxt >= '1' && gTxt <= '6' && gearEl.textContent >= '1' && gearEl.textContent <= '6') {
        gearEl.classList.add('shift-pop');
        setTimeout(() => gearEl.classList.remove('shift-pop'), 150);
        // Motorsport high-RPM upshift exhaust crackle flame burst!
        if (Number(gTxt) > Number(gearEl.textContent) && kmh >= 80 && !onFoot) {
          backfireTimer = Math.max(backfireTimer, 0.28);
          exhaustNitro.triggerBackfire();
        }
      }
      gearEl.textContent = gTxt;
    }
    const gMin = kmh < 44 ? 0 : kmh < 82 ? 30 : kmh < 120 ? 66 : kmh < 158 ? 104 : kmh < 196 ? 140 : 178;
    const gMax = kmh < 44 ? 44 : kmh < 82 ? 82 : kmh < 120 ? 120 : kmh < 158 ? 158 : kmh < 196 ? 196 : 250;
    rpmFrac = onFoot ? 0 : (launchCharge > 0.05 ? 0.55 + launchCharge * 0.43 : Math.max(0.10, Math.min(1, (kmh - gMin) / Math.max(14, gMax - gMin))));
    const nearRedline = !onFoot && rpmFrac > 0.87;
    gearEl.style.color = nearRedline ? '#ff4a3d' : '#ffd978';
  }
  const rpmArc = document.getElementById('rpmArcPath');
  if (rpmArc) {
    rpmArc.setAttribute('stroke-dashoffset', String((116 * (1 - rpmFrac)).toFixed(1)));
    rpmArc.setAttribute('stroke', rpmFrac > 0.87 ? '#ff3c38' : rpmFrac > 0.62 ? '#ffbe38' : '#38e0ff');
  }
  const ckEl = document.getElementById('cockpitHud');
  if (ckEl) {
    const showCk = !onFoot && camMode === 'cockpit' && !garage.isOpen();
    ckEl.classList.toggle('show', showCk);
    cockpitDashLight.intensity = showCk ? (timeMode === 'night' ? 0.16 : timeMode === 'sunset' ? 0.08 : 0.0) : 0.0;
    if (showCk) {
      const ckSpd = document.getElementById('ckSpd');
      const ckGear = document.getElementById('ckGear');
      const ckRpm = document.getElementById('ckRpm');
      if (ckSpd) ckSpd.textContent = `${useMph ? Math.round(kmh * 0.621371) : kmh} ${useMph ? 'MPH' : 'КМ/Ч'}`;
      if (ckGear && gearEl) ckGear.textContent = gearEl.textContent || 'N';
      if (ckRpm) ckRpm.style.width = `${Math.round(rpmFrac * 100)}%`;
    }
  }
  const shiftLedRow = document.getElementById('shiftLeds');
  if (shiftLedRow) {
    const leds = shiftLedRow.children;
    const flash = !onFoot && rpmFrac > 0.89 && Math.sin(t * 28) > 0;
    const thres = [0.42, 0.58, 0.72, 0.82, 0.89];
    const cls = ['g', 'g', 'y', 'y', 'r'];
    for (let i = 0; i < leds.length; i++) {
      const lit = !onFoot && (flash ? true : rpmFrac >= thres[i]);
      leds[i].className = lit ? (flash ? 'r' : cls[i]) : '';
    }
  }
  // GTA 6 On-Foot Floating Entry Prompt when near parked hero supercar!
  const enterPill = document.getElementById('enterCarPill');
  const nearHeroCar = onFoot && Math.hypot(walker.x - hero.position.x, walker.z - hero.position.z) < 7.2;
  if (enterPill) {
    enterPill.classList.toggle('show', nearHeroCar);
    if (nearHeroCar) enterPill.textContent = `E · Сесть в ${garage.getActiveCarSpec().name}`;
  }
  const launchPill = document.getElementById('launchPill');
  if (launchPill) {
    const showL = !onFoot && launchCharge > 0.05 && !photoMode.isActive();
    launchPill.classList.toggle('show', showL);
    if (showL) {
      const pct = Math.min(100, Math.round(launchCharge * 100));
      const lb = document.getElementById('launchBarFill');
      const lp = document.getElementById('launchPct');
      if (lb) lb.style.width = `${pct}%`;
      if (lp) lp.textContent = pct >= 95 ? 'ГОТОВ!' : `${pct}%`;
    }
  }
  const footHint = document.getElementById('footHintPill');
  if (footHint) {
    footHint.classList.toggle('show', onFoot && !nearHeroCar && !photoMode.isActive());
  }
  // Authentic Russian Speed-Limit Road Sign (60 city / 90 suburban / 110 M-4 & Runway) + KoAP +20 flash!
  const slEl = document.getElementById('speedLimitSign');
  if (slEl) {
    const stTxt = (document.getElementById('streetName')?.textContent || '').toLowerCase();
    const isRunway = activeX > 6600 && activeX < 11800 && activeZ < -1850 && activeZ > -3650;
    const isHighway = isRunway || stTxt.includes('м-4') || stTxt.includes('дон') || stTxt.includes('обход');
    const isSuburban = !isHighway && (stTxt.includes('шоссе') || stTxt.includes('трасса') || stTxt.includes('а-146') || Math.hypot(activeX + 3500, activeZ + 2500) > 15000);
    const limit = isHighway ? 110 : isSuburban ? 90 : 60;
    if (slEl.textContent !== String(limit)) slEl.textContent = String(limit);
    slEl.style.display = onFoot ? 'none' : 'flex';
    slEl.classList.toggle('over', !onFoot && kmh > limit + 20);
  }
  // Live Forza/GTA G-Force & Supercar Telemetry HUD update
  if (telemOpen) {
    const rawLongG = Math.max(-2.2, Math.min(2.2, (speed - prevSpeedForG) / Math.max(0.012, dt) / 9.81));
    const rawLatG = Math.max(-2.2, Math.min(2.2, (steer * Math.abs(speed) * 0.085) + (driftAngle * 1.4)));
    smoothLongG += (rawLongG - smoothLongG) * Math.min(1, rawDt * 8);
    smoothLatG += (rawLatG - smoothLatG) * Math.min(1, rawDt * 8);
    const dot = document.getElementById('gforceDot');
    if (dot) {
      const dx = Math.max(-18, Math.min(18, smoothLatG * 12));
      const dy = Math.max(-18, Math.min(18, smoothLongG * 12));
      dot.style.transform = `translate(calc(-50% + ${dx.toFixed(1)}px), calc(-50% + ${dy.toFixed(1)}px))`;
    }
    const gMag = Math.hypot(smoothLatG, smoothLongG);
    const gEl = document.getElementById('telemGVal');
    if (gEl) gEl.textContent = `${gMag.toFixed(2)} G · ${Math.round(rpmFrac * 100)}% RPM`;
    const pEl = document.getElementById('telemPerfVal');
    if (pEl) {
      const z100 = nitroStats.stats.bestZero100 > 0 ? `${nitroStats.stats.bestZero100.toFixed(2)}с` : '–';
      pEl.textContent = `0–100: ${z100} · Макс: ${nitroStats.stats.topKmh} км/ч`;
    }
    const sEl = document.getElementById('telemSlipVal');
    if (sEl) {
      const grip = Math.max(18, Math.round(100 - Math.abs(driftAngle) * 75 - (weatherCtrl.isWet() ? 14 : 0)));
      sEl.textContent = `Зацеп шин: ${grip}%${weatherCtrl.isWet() ? ' (Мокро)' : ''}`;
    }
  }
  prevSpeedForG = speed;
  const blL = document.getElementById('blL');
  const blR = document.getElementById('blR');
  if (blL && blR) {
    const blinkOn = Math.floor(t * 2.8) % 2 === 0;
    blL.classList.toggle('on', !onFoot && blinkOn && steer > 0.25);
    blR.classList.toggle('on', !onFoot && blinkOn && steer < -0.25);
  }
  const tagEl = document.getElementById('driveTag');
  if (tagEl) {
    const slipDeg = Math.round(Math.abs(driftAngle) * 57.3);
    const hazardAhead = !onFoot && kmh > 105 && nearVeh?.moving && nearVeh.moving.d < 26;
    if (hazardAhead) { tagEl.textContent = '⚠ ТРАФИК'; tagEl.className = 'tag drift'; }
    else if (!onFoot && focusActive) { tagEl.textContent = 'FOCUS'; tagEl.className = 'tag turbo'; }
    else if (!onFoot && (launchCharge > 0.2 || launchBoostTimer > 0)) { tagEl.textContent = launchBoostTimer > 0 ? 'LAUNCH!' : 'REV HOLD'; tagEl.className = 'tag drift'; }
    else if (!onFoot && isDrifting) { tagEl.textContent = slipDeg > 4 ? `DRIFT ${slipDeg}°` : 'DRIFT'; tagEl.className = 'tag drift'; }
    else if (!onFoot && isTurbo && kmh > 45) { tagEl.textContent = 'TURBO'; tagEl.className = 'tag turbo'; }
    else if (!onFoot && cruiseIdx > 0) { tagEl.textContent = `CRUISE ${CRUISE_SPEEDS[cruiseIdx]}`; tagEl.className = 'tag turbo'; }
    else { tagEl.className = 'tag'; }
  }
  drawMM(activeX, activeZ, activeYaw);
  skyDome.position.set(relX, activeY, relZ);
  skyDome.rotation.y += dt * 0.0025;
  if (timeMode === 'night' || timeMode === 'dawn') {
    const cyc = t % 11.0;
    const showM = cyc < 1.35;
    nightMeteor.visible = showM;
    if (showM) {
      const u = cyc / 1.35;
      const sector = Math.floor(t / 11.0) * 1.9;
      const baseAng = sector % (Math.PI * 2);
      const rad = 1150;
      const mx = relX + Math.cos(baseAng) * rad + (u - 0.5) * 420;
      const mz = relZ + Math.sin(baseAng) * rad - (u - 0.5) * 260;
      const my = activeY + 560 - u * 210;
      nightMeteor.position.set(mx, my, mz);
      meteorMat.opacity = Math.sin(u * Math.PI) * 0.78;
    }
  } else {
    nightMeteor.visible = false;
  }
  composer.render();
}
animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});
