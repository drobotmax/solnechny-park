import * as THREE from './vendor/three-bundle.js';
import { PARK_TO_WORLD_Z } from './elevation.js?v=29';

/**
 * Krasnodar Garage, Fleet Builder (5 Playable Cars), Live Paint Shop,
 * Drift-Combo Scoring & 6-District Discovery Quest (?v=29).
 */

const GARAGE_KEY = 'krasnodar3d_garage_v1';

export const PAINT_COLORS = [
  { id: 'sapphire', name: 'Сапфир',          hex: 0x16448a, css: '#16448a' },
  { id: 'ferrari',  name: 'Рубин',           hex: 0xb81820, css: '#b81820' },
  { id: 'black',    name: 'Чёрный БПАН',     hex: 0x14171e, css: '#14171e' },
  { id: 'pearl',    name: 'Белый перламутр', hex: 0xeef1f5, css: '#eef1f5' },
  { id: 'krasnodar',name: 'Изумруд ФК',      hex: 0x146c3e, css: '#146c3e' },
  { id: 'graphite', name: 'Графит',          hex: 0x454d59, css: '#454d59' },
  { id: 'solar',    name: 'Солнечный',       hex: 0xe8a818, css: '#e8a818' },
  { id: 'violet',   name: 'Неон-фиолет',     hex: 0x6426a8, css: '#6426a8' },
];

export const GARAGE_CARS = [
  {
    id: 'ferrari',
    name: 'Ferrari 458 Spider',
    tag: 'СУПЕРКАР · GLB',
    price: 0,
    maxSpeed: 29.0,
    turboSpeed: 47.0,
    accel: 21.0,
    turboAccel: 30.0,
    driftMult: 2.55,
    desc: 'Флагманский родстер с острой управляемостью и турбо до 170 км/ч.',
  },
  {
    id: 'priora',
    name: 'Lada Priora «БПАН 123»',
    tag: 'КЛАССИКА ЧМР · ДРИФТ',
    price: 0,
    maxSpeed: 26.5,
    turboSpeed: 41.5,
    accel: 19.5,
    turboAccel: 27.5,
    driftMult: 2.95,
    desc: 'Заниженная тонированная легенда Ставропольской с лёгким заносом.',
  },
  {
    id: 'camry',
    name: 'Toyota Camry 3.5 «Красная»',
    tag: 'БИЗНЕС-СЕДАН · 123 RUS',
    price: 2500,
    maxSpeed: 28.0,
    turboSpeed: 44.5,
    accel: 20.5,
    turboAccel: 28.5,
    driftMult: 2.45,
    desc: 'Быстрый бизнес-седан для прострелов по Красной и Северным мостам.',
  },
  {
    id: 'gelik',
    name: 'Mercedes G-Class «Гелик»',
    tag: 'ВНЕДОРОЖНИК · ПРЕМИУМ',
    price: 5000,
    maxSpeed: 27.2,
    turboSpeed: 43.0,
    accel: 20.0,
    turboAccel: 28.0,
    driftMult: 2.35,
    desc: 'Брутальный кубик с круглыми LED-фарами, запаской и мощным стартом.',
  },
  {
    id: 'cyber',
    name: 'Krasnodar GT Hyper',
    tag: 'ГИПЕРКАР · 195 КМ/Ч',
    price: 10000,
    maxSpeed: 33.0,
    turboSpeed: 54.0,
    accel: 24.5,
    turboAccel: 35.0,
    driftMult: 2.75,
    desc: 'Широкий среднемоторный гиперкар с карбоновым антикрылом и LED-полосой.',
  },
];

export const QUEST_DISTRICTS = [
  { id: 'd1', name: '1. Ставропольская и ЧМР',      sub: 'Табрис · Стасова · к/т Болгария',   px: -1020, pz:  -995, rad: 460 },
  { id: 'd2', name: '2. КубГУ и Вишняки',           sub: 'Университет · Вишняковский сквер',  px: -2800, pz: -1380, rad: 620 },
  { id: 'd3', name: '3. Краснодар-1 и Сквер Жукова',sub: 'Вокзал · Собор · Триумфальная ось', px: -6000, pz: -1650, rad: 560 },
  { id: 'd4', name: '4. Центр ул. Красной',         sub: 'Театральная · Галерея · Цирк · Аврора', px: -6150, pz: -3780, rad: 680 },
  { id: 'd5', name: '5. Парк Галицкого и Японский сад', sub: 'Стадион · Кратер · Парк облаков', px: -1580, pz: -4060, rad: 540 },
  { id: 'd6', name: '6. Чистяковская роща и Северная',  sub: 'Входная арка · Ярмарка · Мосты', px: -4260, pz: -3950, rad: 820 },
];

function loadGarageState() {
  try {
    const raw = localStorage.getItem(GARAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return {
        carId: GARAGE_CARS.some(c => c.id === p.carId) ? p.carId : 'ferrari',
        paintId: PAINT_COLORS.some(c => c.id === p.paintId) ? p.paintId : 'sapphire',
        owned: Array.isArray(p.owned) ? Array.from(new Set(['ferrari', 'priora', ...p.owned])) : ['ferrari', 'priora'],
        visited: Array.isArray(p.visited) ? p.visited : [],
        allBonusClaimed: Boolean(p.allBonusClaimed),
        bestDrift: Number(p.bestDrift) || 0,
      };
    }
  } catch {}
  return {
    carId: 'ferrari',
    paintId: 'sapphire',
    owned: ['ferrari', 'priora'],
    visited: [],
    allBonusClaimed: false,
    bestDrift: 0,
  };
}

function saveGarageState(st) {
  try { localStorage.setItem(GARAGE_KEY, JSON.stringify(st)); } catch {}
}

/** Shared high-contrast Russian 123 RUS hero license plate */
function makeHeroPlateMat(text = 'К 777 КК') {
  const c = document.createElement('canvas'); c.width = 192; c.height = 44;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f4f6fa'; ctx.fillRect(0, 0, 192, 44);
  ctx.strokeStyle = '#14181e'; ctx.lineWidth = 4; ctx.strokeRect(2, 2, 188, 40);
  ctx.fillStyle = '#14181e'; ctx.fillRect(138, 2, 3, 40);
  ctx.font = '800 24px -apple-system, sans-serif'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 12, 23);
  ctx.font = '800 17px -apple-system, sans-serif';
  ctx.fillText('123', 147, 16);
  ctx.fillStyle = '#1a4ca8'; ctx.fillRect(149, 29, 28, 4);
  ctx.fillStyle = '#cc2824'; ctx.fillRect(149, 33, 28, 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: t });
}

function makeExtrudedProfile(points, width, bevel = 0.11) {
  const sh = new THREE.Shape();
  sh.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    const p = points[i];
    if (p.length === 4) sh.quadraticCurveTo(p[0], p[1], p[2], p[3]);
    else sh.lineTo(p[0], p[1]);
  }
  sh.closePath();
  const innerW = Math.max(0.4, width - bevel * 2);
  const g = new THREE.ExtrudeGeometry(sh, {
    depth: innerW,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.82,
    bevelSegments: 4,
    curveSegments: 14,
  });
  g.translate(0, 0, -innerW * 0.5);
  g.rotateY(Math.PI * 0.5);
  g.computeVertexNormals();
  return g;
}

/** Build detailed custom playable Krasnodar car mesh (returns { car, wheels, frontWheels, setPaint }) */
export function buildPlayableVehicle(carId, paintHex, ferrariTemplate, makeFerrariInstance) {
  if (carId === 'ferrari' && ferrariTemplate && makeFerrariInstance) {
    const inst = makeFerrariInstance(ferrariTemplate, paintHex, true);
    inst.setPaint = hex => {
      inst.car.traverse(n => {
        if (n.isMesh && n.material && !Array.isArray(n.material)) {
          const mat = n.material;
          if (mat.clearcoat >= 0.8 && mat.color) mat.color.setHex(hex);
        }
      });
    };
    return inst;
  }

  const root = new THREE.Group();
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: paintHex, metalness: 0.48, roughness: 0.20, clearcoat: 1.0, clearcoatRoughness: 0.08,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x070d16, metalness: 0.25, roughness: 0.04, clearcoat: 1.0, transparent: true, opacity: 0.94,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x161a20, roughness: 0.44, metalness: 0.55 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdce4ee, roughness: 0.16, metalness: 0.94 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x12151a, roughness: 0.85, metalness: 0.08 });
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff8e4 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2218 });
  const plateMat = makeHeroPlateMat(carId === 'priora' ? 'В 123 ОР' : carId === 'gelik' ? 'А 777 МР' : 'К 123 КК');

  const wheels = [];
  const frontWheels = [];

  const addWheelSet = (halfW, zFront, zRear, radius, width, rimMat = chromeMat) => {
    const tGeo = new THREE.CylinderGeometry(radius, radius, width, 18);
    tGeo.rotateZ(Math.PI * 0.5);
    const rGeo = new THREE.CylinderGeometry(radius * 0.66, radius * 0.66, width + 0.02, 12);
    rGeo.rotateZ(Math.PI * 0.5);
    for (const [x, z, isFront] of [[-halfW, zFront, true], [halfW, zFront, true], [-halfW, zRear, false], [halfW, zRear, false]]) {
      const piv = new THREE.Group();
      piv.position.set(x, radius, z);
      const wg = new THREE.Group();
      wg.add(new THREE.Mesh(tGeo, tireMat), new THREE.Mesh(rGeo, rimMat));
      wg.children[0].castShadow = true;
      piv.add(wg);
      root.add(piv);
      wheels.push(wg);
      if (isFront) frontWheels.push(piv);
    }
  };

  // Soft dark contact shadow under chassis
  const shC = document.createElement('canvas'); shC.width = 64; shC.height = 64;
  const shCtx = shC.getContext('2d');
  const shG = shCtx.createRadialGradient(32, 32, 6, 32, 32, 32);
  shG.addColorStop(0, 'rgba(5,8,12,0.78)'); shG.addColorStop(0.65, 'rgba(5,8,12,0.40)'); shG.addColorStop(1, 'rgba(5,8,12,0)');
  shCtx.fillStyle = shG; shCtx.fillRect(0, 0, 64, 64);
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.55, 5.15),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shC), transparent: true, depthWrite: false })
  );
  shadowPlane.rotation.x = -Math.PI * 0.5;
  shadowPlane.position.y = 0.04;
  root.add(shadowPlane);

  if (carId === 'priora') {
    // Lowered Lada Priora "BPAN 123" sedan!
    const body = new THREE.Mesh(makeExtrudedProfile([
      [-2.14, 0.24], [-2.18, 0.60, -1.96, 0.74], [-1.35, 0.80, -0.96, 0.84],
      [-0.68, 1.15, -0.35, 1.32], [0.18, 1.36, 0.68, 1.30], [1.06, 1.10, 1.42, 0.88],
      [1.86, 0.86, 2.10, 0.82], [2.16, 0.62, 2.12, 0.24],
    ], 1.74, 0.11), paintMat);
    body.castShadow = true; root.add(body);
    const glass = new THREE.Mesh(makeExtrudedProfile([
      [-0.92, 0.85], [-0.65, 1.13, -0.34, 1.28], [0.18, 1.32, 0.64, 1.26], [0.98, 1.07, 1.32, 0.87],
    ], 1.48, 0.04), glassMat);
    root.add(glass);
    // Black BPAN front grille + subtle trunk lip spoiler + dual tips
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.22, 0.08), trimMat);
    grille.position.set(0, 0.56, -2.14); root.add(grille);
    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.07, 0.24), trimMat);
    spoiler.position.set(0, 0.92, 2.02); root.add(spoiler);
    for (const sx of [-0.60, 0.60]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.15, 0.08), headMat);
      hl.position.set(sx, 0.60, -2.14); root.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.08), tailMat);
      tl.position.set(sx, 0.68, 2.13); root.add(tl);
    }
    const pB = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.13), plateMat);
    pB.position.set(0, 0.50, 2.17); root.add(pB);
    addWheelSet(0.84, -1.32, 1.30, 0.32, 0.24, chromeMat);
  } else if (carId === 'camry') {
    // Sleek Toyota Camry 3.5 executive sedan
    const body = new THREE.Mesh(makeExtrudedProfile([
      [-2.38, 0.30], [-2.42, 0.64, -2.16, 0.78], [-1.52, 0.88, -1.08, 0.92],
      [-0.74, 1.24, -0.38, 1.40], [0.22, 1.44, 0.78, 1.38], [1.22, 1.18, 1.62, 0.96],
      [2.05, 0.94, 2.32, 0.88], [2.40, 0.66, 2.34, 0.30],
    ], 1.88, 0.12), paintMat);
    body.castShadow = true; root.add(body);
    const glass = new THREE.Mesh(makeExtrudedProfile([
      [-1.02, 0.93], [-0.70, 1.21, -0.36, 1.36], [0.22, 1.40, 0.74, 1.34], [1.14, 1.15, 1.52, 0.95],
    ], 1.60, 0.04), glassMat);
    root.add(glass);
    // Wide Camry chrome-slatted lower grille + sleek LED strips
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.30, 0.10), trimMat);
    grille.position.set(0, 0.52, -2.38); root.add(grille);
    const cBar = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.06, 0.12), chromeMat);
    cBar.position.set(0, 0.66, -2.38); root.add(cBar);
    for (const sx of [-0.68, 0.68]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.08), headMat);
      hl.position.set(sx, 0.68, -2.38); root.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.15, 0.08), tailMat);
      tl.position.set(sx, 0.76, 2.36); root.add(tl);
      const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.22, 8), chromeMat);
      ex.rotation.x = Math.PI * 0.5; ex.position.set(sx * 0.85, 0.34, 2.36); root.add(ex);
    }
    const pB = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.14), plateMat);
    pB.position.set(0, 0.54, 2.40); root.add(pB);
    addWheelSet(0.92, -1.46, 1.44, 0.35, 0.26, chromeMat);
  } else if (carId === 'gelik') {
    // Iconic Boxy Mercedes G-Class ("Гелик")!
    const body = new THREE.Mesh(makeExtrudedProfile([
      [-2.32, 0.48], [-2.34, 1.18], [-1.15, 1.24], [-0.95, 1.96],
      [2.16, 1.96], [2.26, 1.20], [2.28, 0.48],
    ], 1.98, 0.09), paintMat);
    body.castShadow = true; root.add(body);
    // Tinted boxy G-Class greenhouse
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.64, 2.95), glassMat);
    cab.position.set(0, 1.56, 0.62); root.add(cab);
    // Brushed steel bumper guard + classic G-Wagon round LED headlights + hood turn signals!
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.42, 0.12), trimMat);
    grille.position.set(0, 0.94, -2.32); root.add(grille);
    const bullbar = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.24, 0.18), trimMat);
    bullbar.position.set(0, 0.56, -2.40); root.add(bullbar);
    for (const sx of [-0.74, 0.74]) {
      const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.10, 14), headMat);
      hl.rotation.x = Math.PI * 0.5; hl.position.set(sx, 0.95, -2.34); root.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.08), tailMat);
      tl.position.set(sx, 0.74, 2.28); root.add(tl);
    }
    // Signature rear door spare wheel case with chrome ring!
    const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.28, 18), paintMat);
    spare.rotation.x = Math.PI * 0.5; spare.position.set(0, 1.18, 2.40); spare.castShadow = true; root.add(spare);
    const spareRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.04, 8, 24), chromeMat);
    spareRing.position.set(0, 1.18, 2.42); root.add(spareRing);
    const pB = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.14), plateMat);
    pB.position.set(0, 0.56, 2.34); root.add(pB);
    addWheelSet(0.98, -1.46, 1.44, 0.44, 0.30, chromeMat);
  } else {
    // Krasnodar GT Widebody Hypercar!
    const body = new THREE.Mesh(makeExtrudedProfile([
      [-2.36, 0.22], [-2.40, 0.50, -2.05, 0.66], [-1.35, 0.74, -0.95, 0.80],
      [-0.55, 1.12, -0.05, 1.18], [0.55, 1.16, 1.15, 0.94], [1.75, 0.92, 2.28, 0.88],
      [2.36, 0.56, 2.30, 0.22],
    ], 2.08, 0.11), paintMat);
    body.castShadow = true; root.add(body);
    const canopy = new THREE.Mesh(makeExtrudedProfile([
      [-0.90, 0.80], [-0.52, 1.09, -0.04, 1.15], [0.52, 1.13, 1.06, 0.92],
    ], 1.54, 0.04), glassMat);
    root.add(canopy);
    // Carbon rear GT wing + full-width glowing crimson taillight bar!
    const wing = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.07, 0.36), trimMat);
    wing.position.set(0, 1.18, 2.16); wing.castShadow = true; root.add(wing);
    for (const sx of [-0.62, 0.62]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.24), trimMat);
      strut.position.set(sx, 1.00, 2.14); root.add(strut);
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.09, 0.08), headMat);
      hl.position.set(sx * 1.15, 0.58, -2.35); root.add(hl);
    }
    const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.10, 0.08), tailMat);
    tailBar.position.set(0, 0.74, 2.34); root.add(tailBar);
    const pB = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.14), plateMat);
    pB.position.set(0, 0.44, 2.38); root.add(pB);
    addWheelSet(1.02, -1.42, 1.40, 0.35, 0.30, new THREE.MeshStandardMaterial({ color: 0xe6be56, roughness: 0.22, metalness: 0.90 }));
  }

  return {
    car: root,
    wheels,
    frontWheels,
    setPaint(hex) { paintMat.color.setHex(hex); },
  };
}

/**
 * Manages Garage UI, car unlocks/test-drives, paint selection, live Drift-Combo banking & 6-District Quest!
 */
export class GarageAndQuestManager {
  constructor({ onSelectCar, onSelectPaint, onRouteDistrict, getMoney, addMoney, onToast, onChime }) {
    this.state = loadGarageState();
    this.onSelectCar = onSelectCar;
    this.onSelectPaint = onSelectPaint;
    this.onRouteDistrict = onRouteDistrict;
    this.getMoney = getMoney;
    this.addMoney = addMoney;
    this.onToast = onToast || (() => {});
    this.onChime = onChime || (() => {});

    this.modal = document.getElementById('garageModal');
    this.open = false;

    // Live drift-combo runtime state
    this.driftScore = 0;
    this.driftTime = 0;
    this.driftIdle = 0;
    this.driftMult = 1;
    this.questCheckAcc = 0;

    this._bindUI();
    this.render();
  }

  getActiveCarSpec() {
    return GARAGE_CARS.find(c => c.id === this.state.carId) || GARAGE_CARS[0];
  }

  getActivePaintSpec() {
    return PAINT_COLORS.find(p => p.id === this.state.paintId) || PAINT_COLORS[0];
  }

  toggle(force) {
    this.open = typeof force === 'boolean' ? force : !this.open;
    if (this.modal) this.modal.classList.toggle('open', this.open);
    if (this.open) this.render();
  }

  isOpen() { return this.open; }

  _bindUI() {
    document.getElementById('garageBtn')?.addEventListener('click', () => this.toggle());
    document.getElementById('garageCloseBtn')?.addEventListener('click', () => this.toggle(false));
    this.modal?.addEventListener('click', e => { if (e.target === this.modal) this.toggle(false); });
  }

  selectCar(carId, isTestDrive = false) {
    const spec = GARAGE_CARS.find(c => c.id === carId);
    if (!spec) return;
    const isOwned = this.state.owned.includes(carId);
    if (!isOwned && !isTestDrive) {
      const bal = this.getMoney();
      if (bal < spec.price) {
        this.onToast(`Нужно ${spec.price.toLocaleString('ru-RU')} ₽ (у вас ${bal.toLocaleString('ru-RU')} ₽) — или нажмите «Тест-драйв»!`);
        return;
      }
      this.addMoney(-spec.price);
      this.state.owned.push(carId);
      this.onChime();
      this.onToast(`Куплено в гараж: ${spec.name}!`);
    } else if (isTestDrive) {
      this.onToast(`Тест-драйв: ${spec.name}`);
    }
    this.state.carId = carId;
    saveGarageState(this.state);
    this.onSelectCar(spec, this.getActivePaintSpec());
    this.render();
  }

  selectPaint(paintId) {
    const p = PAINT_COLORS.find(x => x.id === paintId);
    if (!p) return;
    this.state.paintId = paintId;
    saveGarageState(this.state);
    this.onSelectPaint(p);
    this.render();
  }

  onCrash() {
    if (this.driftScore > 80) {
      this.onToast(`Дрифт-комбо ${Math.round(this.driftScore)} сорвалось из-за ДТП!`);
    }
    this.driftScore = 0;
    this.driftTime = 0;
    this.driftIdle = 0;
    this.driftMult = 1;
    this._updateDriftHUD();
  }

  /** Called every animation frame with player world coords, speed & drift state */
  update(dt, wx, wz, speed, isDrifting, onFoot) {
    // 1. Live Drift-Combo Scoring!
    if (!onFoot && isDrifting && Math.abs(speed) > 6.5) {
      this.driftIdle = 0;
      this.driftTime += dt;
      this.driftMult = Math.min(5, 1 + Math.floor(this.driftTime / 1.4));
      this.driftScore += Math.abs(speed) * 14.5 * this.driftMult * dt;
      this._updateDriftHUD();
    } else if (this.driftScore > 0) {
      this.driftIdle += dt;
      if (this.driftIdle > 1.35) {
        const pts = Math.round(this.driftScore);
        if (pts >= 120) {
          const payout = Math.max(50, Math.round((pts * 0.35) / 10) * 10);
          this.addMoney(payout);
          if (pts > this.state.bestDrift) {
            this.state.bestDrift = pts;
            saveGarageState(this.state);
          }
          this.onChime();
          this.onToast(`Чистый дрифт x${this.driftMult}: ${pts} очк. · +${payout.toLocaleString('ru-RU')} ₽!`);
        }
        this.driftScore = 0;
        this.driftTime = 0;
        this.driftIdle = 0;
        this.driftMult = 1;
        this._updateDriftHUD();
      }
    }

    // 2. 6-District Discovery Quest proximity check (every 0.6s)
    this.questCheckAcc += dt;
    if (this.questCheckAcc >= 0.6) {
      this.questCheckAcc = 0;
      const px = wx;
      const pz = wz - PARK_TO_WORLD_Z;
      let changed = false;
      for (const d of QUEST_DISTRICTS) {
        if (this.state.visited.includes(d.id)) continue;
        if (Math.hypot(px - d.px, pz - d.pz) <= d.rad) {
          this.state.visited.push(d.id);
          this.addMoney(1000);
          this.onChime();
          this.onToast(`Открыт район: ${d.name} (${this.state.visited.length}/6) · +1 000 ₽!`);
          changed = true;
        }
      }
      if (changed && this.state.visited.length >= QUEST_DISTRICTS.length && !this.state.allBonusClaimed) {
        this.state.allBonusClaimed = true;
        this.addMoney(5000);
        this.onToast(`ВСЕ 6 РАЙОНОВ КРАСНОДАРА ОТКРЫТЫ! Бонус +5 000 ₽!`);
      }
      if (changed) {
        saveGarageState(this.state);
        if (this.open) this.render();
      }
    }
  }

  _updateDriftHUD() {
    const el = document.getElementById('driftPill');
    if (!el) return;
    if (this.driftScore > 25) {
      el.classList.add('show');
      el.textContent = `ДРИФТ x${this.driftMult} · ${Math.round(this.driftScore)} очк.`;
    } else {
      el.classList.remove('show');
    }
  }

  render() {
    const balEl = document.getElementById('garageBalance');
    const carsEl = document.getElementById('garageCars');
    const paintsEl = document.getElementById('garagePaints');
    const questEl = document.getElementById('garageQuests');
    const questProgEl = document.getElementById('garageQuestProg');
    if (!carsEl || !paintsEl || !questEl) return;

    const money = this.getMoney();
    if (balEl) balEl.textContent = `${money.toLocaleString('ru-RU')} ₽ · Рекорд дрифта: ${this.state.bestDrift}`;
    if (questProgEl) questProgEl.textContent = `${this.state.visited.length} / ${QUEST_DISTRICTS.length} районов`;

    // Render 5 Playable Cars
    carsEl.innerHTML = '';
    for (const c of GARAGE_CARS) {
      const owned = this.state.owned.includes(c.id);
      const active = this.state.carId === c.id;
      const card = document.createElement('div');
      card.className = 'g-car' + (active ? ' active' : '');
      const topKmh = Math.round(c.turboSpeed * 3.6);
      card.innerHTML = `
        <div class="g-car-top">
          <div><div class="g-car-name">${c.name}</div><div class="g-car-tag">${c.tag}</div></div>
          <div class="g-car-spd">${topKmh} км/ч</div>
        </div>
        <div class="g-car-desc">${c.desc}</div>
        <div class="g-car-acts"></div>
      `;
      const acts = card.querySelector('.g-car-acts');
      if (active) {
        const b = document.createElement('button');
        b.className = 'g-btn active'; b.textContent = '✓ Выбрана';
        acts.appendChild(b);
      } else if (owned) {
        const b = document.createElement('button');
        b.className = 'g-btn primary'; b.textContent = 'Выехать';
        b.onclick = () => this.selectCar(c.id, false);
        acts.appendChild(b);
      } else {
        const buy = document.createElement('button');
        buy.className = 'g-btn primary';
        buy.textContent = `Купить · ${c.price.toLocaleString('ru-RU')} ₽`;
        buy.onclick = () => this.selectCar(c.id, false);
        const test = document.createElement('button');
        test.className = 'g-btn';
        test.textContent = 'Тест-драйв';
        test.onclick = () => this.selectCar(c.id, true);
        acts.append(buy, test);
      }
      carsEl.appendChild(card);
    }

    // Render 8 Live Paint Swatches
    paintsEl.innerHTML = '';
    for (const p of PAINT_COLORS) {
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.className = 'g-swatch' + (this.state.paintId === p.id ? ' active' : '');
      sw.style.background = p.css;
      sw.title = p.name;
      sw.onclick = () => this.selectPaint(p.id);
      paintsEl.appendChild(sw);
    }

    // Render 6-District Discovery Quest
    questEl.innerHTML = '';
    for (const d of QUEST_DISTRICTS) {
      const done = this.state.visited.includes(d.id);
      const row = document.createElement('div');
      row.className = 'g-quest' + (done ? ' done' : '');
      row.innerHTML = `
        <div><div class="g-q-name">${done ? '✓ ' : ''}${d.name}</div><div class="g-q-sub">${d.sub}</div></div>
      `;
      const btn = document.createElement('button');
      btn.className = 'g-btn';
      btn.textContent = done ? '+1 000 ₽ ✓' : 'GPS →';
      btn.onclick = () => {
        this.toggle(false);
        this.onRouteDistrict({ x: d.px, z: d.pz + PARK_TO_WORLD_Z, name: d.name });
      };
      row.appendChild(btn);
      questEl.appendChild(row);
    }
  }
}
