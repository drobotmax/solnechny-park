import * as THREE from './vendor/three-bundle.js';
import { PARK_TO_WORLD_Z } from './elevation.js?v=187';

/**
 * GTA 6 Open-World Activities, Living Sky, Collectibles & 3rd-Person Playable Walker (?v=187):
 * 1. 14 Stunt Jumps (Безумные прыжки) across Krasnodar with glowing launch ramps,
 *    physical airborne arcs, GTA slow-motion jump camera, air distance & cash payouts!
 * 2. 12 Roadside Speed Traps (Радары скорости) with record tracking & speed-flash rewards!
 * 3. 25 Collectible «Золотых Солнц Краснодара» scattered at iconic city landmarks (+1 000 ₽ each, +25 000 ₽ bonus)!
 * 4. Living Krasnodar Sky: circling Police/News Helicopter with spinning rotors & sweeping
 *    night searchlight (tracks player during >=3-star police chases!) + soaring bird flocks!
 * 5. Stylized 3rd-person animated player avatar when walking on foot (E).
 */

const STORAGE_KEY = 'krasnodar3d_activities_v1';

// 25 Collectible «Золотых Солнц Краснодара» across all 16 districts
export const GOLDEN_SUNS = [
  { id: 'sun-01', name: 'ул. Кубанская · Патрик&Мари',     px: -336.0,   pz: -636.0 },
  { id: 'sun-02', name: 'Парк «Солнечный остров» · Мост',   px: -12.0,    pz: -468.0 },
  { id: 'sun-03', name: 'Солнечный остров · Колесо',        px: 98.0,     pz: -118.0 },
  { id: 'sun-04', name: 'Кинотеатр «Болгария»',             px: -1025.0,  pz: -992.0 },
  { id: 'sun-05', name: 'КубГУ · Площадь у фонтана',        px: -1835.0,  pz: -1300.0 },
  { id: 'sun-06', name: 'Вишняковский сквер',               px: -4185.0,  pz: -1488.0 },
  { id: 'sun-07', name: 'Вокзал «Краснодар-1»',             px: -5180.0,  pz: -1296.0 },
  { id: 'sun-08', name: 'Пушкинская площадь',               px: -6475.0,  pz: -1198.0 },
  { id: 'sun-09', name: 'Мост Поцелуев · Набережная',       px: -7035.0,  pz: -1512.0 },
  { id: 'sun-10', name: 'Театральная площадь · Арка',       px: -6180.0,  pz: -3190.0 },
  { id: 'sun-11', name: 'ТРЦ «Галерея Краснодар»',          px: -6105.0,  pz: -3620.0 },
  { id: 'sun-12', name: 'Кинотеатр «Аврора» · Бульвар',     px: -5985.0,  pz: -4540.0 },
  { id: 'sun-13', name: 'Чистяковская роща · Арка',         px: -4545.0,  pz: -4210.0 },
  { id: 'sun-14', name: 'Парк Галицкого · Стадион',         px: -1815.0,  pz: -3965.0 },
  { id: 'sun-15', name: 'Японский сад · Озеро',             px: -1430.0,  pz: -4180.0 },
  { id: 'sun-16', name: 'Храм Рождества Христова · ЮМР',    px: -10725.0, pz: -2825.0 },
  { id: 'sun-17', name: 'СБС Мегамолл · Уральская',         px: 455.0,    pz: -2518.0 },
  { id: 'sun-18', name: 'ТРК «Галактика»',                  px: 915.0,    pz: -2540.0 },
  { id: 'sun-19', name: 'ФМР · ул. Атарбекова',             px: -7135.0,  pz: -5718.0 },
  { id: 'sun-20', name: 'ГМР · ул. Благоева',               px: 2178.0,   pz: 685.0 },
  { id: 'sun-21', name: 'ТРК «Красная Площадь»',            px: -5758.0,  pz: -10280.0 },
  { id: 'sun-22', name: 'ЖК Панорама · Аллея',              px: -1440.0,  pz: -5820.0 },
  { id: 'sun-23', name: 'Парк 30-летия Победы · Т-34',      px: -7755.0,  pz: -1158.0 },
  { id: 'sun-24', name: 'OZ Молл · Восточный портал',       px: 5150.0,   pz: -715.0 },
  { id: 'sun-25', name: 'ЖК Немецкая деревня · Ратуша',     px: -11290.0, pz: -7620.0 },
  { id: 'sun-26', name: 'Аэропорт Краснодар (KRR) · ВПП',   px: 6890.0,   pz: -2462.0 },
  { id: 'sun-27', name: 'Новороссийск · Крейсер «Кутузов»', px: -100018.0,pz: 32025.0 },
  { id: 'sun-28', name: 'Геленджик · Бухта Ривьера',        px: -76932.0, pz: 49468.0 },
  { id: 'sun-29', name: 'Анапа · Золотой пляж и Маяк',      px: -137205.0,pz: 12505.0 },
  { id: 'sun-30', name: 'Горячий Ключ · Предгорья Кавказа', px: 10960.0,  pz: 37520.0 },
];

// 8 Interactive Drive-Through Pit-Stop Gas Stations (Instant Car Repair + 100% N2O Refill!)
export const PIT_STOPS = [
  { id: 'pit-kubanskaya', name: 'АЗС «Лукойл 123» · ЧМР / Кубанская',   brand: 'lukoil',  px: -395.0,   pz: -725.0,   yaw: 1.08 },
  { id: 'pit-kubsu',      name: 'АЗС «Газпромнефть» · Ставропольская',  brand: 'gazprom', px: -1810.0,  pz: -1305.0,  yaw: 1.52 },
  { id: 'pit-severnaya',  name: 'АЗС «Лукойл 123» · Северные мосты',    brand: 'lukoil',  px: -4400.0,  pz: -3225.0,  yaw: 1.38 },
  { id: 'pit-galitsky',   name: 'АЗС «Газпромнефть» · Парк Галицкого',  brand: 'gazprom', px: -1800.0,  pz: -3965.0,  yaw: 0.87 },
  { id: 'pit-yumr',       name: 'АЗС «Лукойл 123» · ЮМР Чекистов',      brand: 'lukoil',  px: -10505.0, pz: -2940.0,  yaw: 2.12 },
  { id: 'pit-fmr',        name: 'АЗС «Газпромнефть» · ФМР Атарбекова',  brand: 'gazprom', px: -7160.0,  pz: -5710.0,  yaw: -1.23 },
  { id: 'pit-ozmall',     name: 'АЗС «Лукойл 123» · OZ Молл / М-4',     brand: 'lukoil',  px: 5130.0,   pz: -705.0,   yaw: -0.47 },
  { id: 'pit-airport',    name: 'Пит-стоп KRR · Аэропорт Краснодар',    brand: 'gazprom', px: 6645.0,   pz: -2942.0,  yaw: -1.57 },
  { id: 'pit-novoros',    name: 'АЗС «Лукойл 123» · Новороссийск Море', brand: 'lukoil',  px: -100060.0,pz: 32075.0,  yaw: -0.84 },
  { id: 'pit-gelendzhik', name: 'АЗС «Газпромнефть» · Геленджик Бухта', brand: 'gazprom', px: -76880.0, pz: 49455.0,  yaw:  1.55 },
  { id: 'pit-anapa',      name: 'АЗС «Лукойл 123» · Анапа Ривьера',     brand: 'lukoil',  px: -137145.0,pz: 12497.0,  yaw:  1.55 },
];

// 5 Scored Street Drift Zones with glowing magenta neon entry gates
export const DRIFT_ZONES = [
  { id: 'dz-stavrop',  name: 'Дрифт-зона · Ставропольская',     px: -885.0,   pz: -982.0,  yaw: 1.24, target: 1800, reward: 2200 },
  { id: 'dz-galitsky', name: 'Дрифт-зона · Стадион Краснодар',  px: -1820.0,  pz: -3975.0, yaw: 0.87, target: 2200, reward: 2600 },
  { id: 'dz-yumr',     name: 'Дрифт-зона · Проспект Чекистов',  px: -10525.0, pz: -2958.0, yaw: 2.12, target: 2000, reward: 2500 },
  { id: 'dz-fmr',      name: 'Дрифт-зона · ФМР Атарбекова',     px: -7176.0,  pz: -5727.0, yaw: -1.23, target: 2000, reward: 2500 },
  { id: 'dz-airport',  name: 'Дрифт-зона · ВПП Аэропорта KRR',  px: 7020.0,   pz: -2562.0, yaw: -0.92, target: 2600, reward: 3200 },
  { id: 'dz-novoros',  name: 'Дрифт-зона · Новороссийск Море',  px: -100025.0,pz: 32040.0, yaw: -0.84, target: 2200, reward: 3000 },
  { id: 'dz-gelendzh', name: 'Дрифт-зона · Бухта Геленджик',    px: -76910.0, pz: 49440.0, yaw:  1.55, target: 2200, reward: 3000 },
  { id: 'dz-anapa',    name: 'Дрифт-зона · Анапа Золотой пляж', px: -137180.0,pz: 12485.0, yaw:  1.55, target: 2200, reward: 3000 },
];

// Curated Stunt Jump ramps (park coords -> world via +PARK_TO_WORLD_Z)
export const STUNT_JUMPS = [
  { id: 'jump-kubanskaya', name: 'Прыжок · Кубанская',           px: -302.0,   pz: -651.5, yaw: -1.33 },
  { id: 'jump-stavrop',    name: 'Прыжок · Ставропольская',      px: -760.0,   pz: -932.0, yaw: 1.18 },
  { id: 'jump-kubsu',      name: 'Прыжок · Площадь КубГУ',       px: -1832.0,  pz: -1298.0, yaw: 1.52 },
  { id: 'jump-vishnyaki',  name: 'Прыжок · Вишняки',             px: -4310.0,  pz: -1482.0, yaw: 1.62 },
  { id: 'jump-krasnaya',   name: 'Прыжок · ул. Красная',         px: -6190.0,  pz: -3180.0, yaw: -0.23 },
  { id: 'jump-embankment', name: 'Прыжок · Набережная Кубани',   px: -7032.0,  pz: -1495.0, yaw: 0.05 },
  { id: 'jump-galitsky',   name: 'Прыжок · Стадион Краснодар',   px: -1805.0,  pz: -3955.0, yaw: 0.85 },
  { id: 'jump-severnaya',  name: 'Прыжок · Северные мосты',      px: -4405.0,  pz: -3238.0, yaw: 1.40 },
  { id: 'jump-yumr',       name: 'Прыжок · Проспект Чекистов',   px: -10525.0, pz: -2958.0, yaw: 2.12 },
  { id: 'jump-sbs',        name: 'Прыжок · СБС / Уральская',     px: 20.0,     pz: -2510.0, yaw: -1.42 },
  { id: 'jump-fmr',        name: 'Прыжок · ФМР / Атарбекова',    px: -7145.0,  pz: -5715.0, yaw: -1.23 },
  { id: 'jump-kraspl',     name: 'Прыжок · ТРК Красная Площадь', px: -5750.0,  pz: -10310.0, yaw: -0.36 },
  { id: 'jump-panorama',   name: 'Прыжок · ЖК Панорама',         px: -1630.0,  pz: -5360.0, yaw: -1.58 },
  { id: 'jump-gmr',        name: 'Прыжок · ГМР / Благоева',      px: 2170.0,   pz: 660.0,   yaw: -0.28 },
  { id: 'jump-novoros',    name: 'Прыжок · Новороссийск Набережная', px: -100035.0, pz: 32032.0, yaw: -0.84 },
  { id: 'jump-gelendzh',   name: 'Прыжок · Геленджик Ривьера',   px: -76880.0, pz: 49435.0, yaw:  1.55 },
  { id: 'jump-anapa',      name: 'Прыжок · Анапа Маяк',          px: -137150.0,pz: 12510.0, yaw:  1.55 },
];

// Roadside Speed Traps across the 165 km^2 city
export const SPEED_TRAPS = [
  { id: 'trap-kubanskaya', name: 'Радар · ул. Кубанская',        px: -390.0,   pz: -630.0,  targetKmh: 75 },
  { id: 'trap-stavrop',    name: 'Радар · ул. Ставропольская',   px: -1120.0,  pz: -1045.0, targetKmh: 110 },
  { id: 'trap-krasnodar1', name: 'Радар · Вокзал Краснодар-1',   px: -5180.0,  pz: -1296.0, targetKmh: 95 },
  { id: 'trap-krasnaya',   name: 'Радар · ул. Красная',          px: -6005.0,  pz: -4180.0, targetKmh: 115 },
  { id: 'trap-severnaya',  name: 'Радар · ул. Северная',         px: -4420.0,  pz: -3238.0, targetKmh: 120 },
  { id: 'trap-galitsky',   name: 'Радар · Восточно-Кругликовская', px: -1820.0, pz: -3975.0, targetKmh: 105 },
  { id: 'trap-yumr',       name: 'Радар · ЮМР / Чекистов',       px: -10560.0, pz: -2935.0, targetKmh: 100 },
  { id: 'trap-uralskaya',  name: 'Радар · ул. Уральская / КМР',  px: 1960.0,   pz: -3285.0, targetKmh: 115 },
  { id: 'trap-dzerzh',     name: 'Радар · ул. Дзержинского',     px: -6439.0,  pz: -6814.0, targetKmh: 125 },
  { id: 'trap-moskov',     name: 'Радар · ул. Московская / ЗИП', px: -4084.0,  pz: -5325.0, targetKmh: 110 },
  { id: 'trap-partizan',   name: 'Радар · ул. Красных Партизан', px: -7208.0,  pz: -4739.0, targetKmh: 115 },
  { id: 'trap-machugi',    name: 'Радар · ул. Мачуги / ГМР',     px: 1071.0,   pz: -565.0,  targetKmh: 120 },
  { id: 'trap-novoros',    name: 'Радар · Новороссийск Набережная', px: -100060.0, pz: 32060.0, targetKmh: 105 },
  { id: 'trap-gelendzh',   name: 'Радар · Геленджик Прибойная',  px: -76945.0, pz: 49465.0, targetKmh: 100 },
  { id: 'trap-anapa',      name: 'Радар · Анапа Променад',       px: -137210.0,pz: 12525.0, targetKmh: 100 },
];

function makeHazardStripeTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#202630';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#f5be28';
  for (let i = -256; i < 512; i += 48) {
    ctx.beginPath();
    ctx.moveTo(i, 0); ctx.lineTo(i + 24, 0); ctx.lineTo(i - 104, 256); ctx.lineTo(i - 128, 256);
    ctx.closePath(); ctx.fill();
  }
  // Glowing cyan launch chevron down the middle
  ctx.fillStyle = '#4ef2ff';
  for (let y = 32; y < 230; y += 64) {
    ctx.beginPath();
    ctx.moveTo(128, y); ctx.lineTo(176, y + 36); ctx.lineTo(154, y + 36);
    ctx.lineTo(128, y + 16); ctx.lineTo(102, y + 36); ctx.lineTo(80, y + 36);
    ctx.closePath(); ctx.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class OpenWorldActivitiesManager {
  constructor(worldRoot, elevation, callbacks = {}) {
    this.root = worldRoot;
    this.elevation = elevation;
    this.addMoney = callbacks.addMoney || (() => {});
    this.onToast = callbacks.onToast || (() => {});
    this.onChime = callbacks.onChime || (() => {});
    this.onRadarBeep = callbacks.onRadarBeep || (() => {});
    this.onPitStop = callbacks.onPitStop || (() => {});
    this.onMegaJump = callbacks.onMegaJump || (() => {});
    this.loadGlbCar = callbacks.loadGlbCar || null;

    this.group = new THREE.Group();
    this.root.add(this.group);

    this.state = this._loadState();
    this.ramps = [];
    this.traps = [];
    this.suns = [];
    this.pitStops = [];
    this.driftZones = [];
    this.activeDriftZone = null;
    this.randomEvent = null;
    this.randomEventCooldown = 48.0;
    this.beaconMats = [];

    // Airborne jump physics state
    this.airborne = false;
    this.velY = 0;
    this.airHeight = 0;
    this.jumpStartX = 0;
    this.jumpStartZ = 0;
    this.activeJump = null;
    this.jumpCooldown = 0;

    this._buildRampsAndTraps();
    this._buildGoldenSuns();
    this._buildPitStopsAndDriftZones();
    this.eventBeacon = this._buildEventBeacon();
    this.boats = this._buildRiverBoats();
    this.balloons = this._buildHotAirBalloons();
    this.carMeets = this._buildCarMeets();
    this.heli = this._buildHelicopter();
    this.birds = this._buildBirdFlock();
    this.avatar = this._buildPlayerAvatar();
    this.timeMode = 'sunset';
  }

  _loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        return {
          jumps: p.jumps || {},
          traps: p.traps || {},
          suns: Array.isArray(p.suns) ? p.suns : [],
          driftZones: p.driftZones || {},
        };
      }
    } catch {}
    return { jumps: {}, traps: {}, suns: [], driftZones: {} };
  }

  _saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {}
  }

  setElevation(elev) {
    this.elevation = elev;
    this._repositionProps();
  }

  _groundY(wx, wz) {
    return this.elevation ? this.elevation.heightWorld(wx, wz) : 0;
  }

  _repositionProps() {
    for (const r of this.ramps) {
      const gy = this._groundY(r.wx, r.wz);
      r.group.position.set(r.wx, gy, r.wz);
    }
    for (const tr of this.traps) {
      const gy = this._groundY(tr.wx, tr.wz);
      tr.group.position.set(tr.wx, gy, tr.wz);
    }
    for (const s of this.suns) {
      const gy = this._groundY(s.wx, s.wz);
      s.group.position.set(s.wx, gy, s.wz);
    }
    for (const ps of this.pitStops) {
      const gy = this._groundY(ps.wx, ps.wz);
      ps.group.position.set(ps.wx, gy, ps.wz);
    }
    for (const dz of this.driftZones) {
      const gy = this._groundY(dz.wx, dz.wz);
      dz.group.position.set(dz.wx, gy, dz.wz);
    }
    if (this.carMeets) {
      for (const cm of this.carMeets) {
        const gy = this._groundY(cm.wx, cm.wz);
        cm.group.position.set(cm.wx, gy, cm.wz);
        const cy = Math.cos(cm.spec.yaw), sy = Math.sin(cm.spec.yaw);
        for (const item of [...cm.cars, ...cm.spectators]) {
          const lx = item.position.x, lz = item.position.z;
          const cwx = cm.wx + lx * cy + lz * sy;
          const cwz = cm.wz - lx * sy + lz * cy;
          item.position.y = this._groundY(cwx, cwz) - gy;
          if (item.userData) item.userData.baseY = item.position.y;
        }
      }
    }
  }

  _buildPitStopsAndDriftZones() {
    const padMat = new THREE.MeshBasicMaterial({
      color: 0x26f598, transparent: true, opacity: 0.42, side: THREE.DoubleSide,
    });
    const lukoilMat = new THREE.MeshStandardMaterial({
      color: 0xd81e2c, emissive: 0xaa1420, emissiveIntensity: 0.55, roughness: 0.42,
    });
    const gazpromMat = new THREE.MeshStandardMaterial({
      color: 0x1674d6, emissive: 0x1254a8, emissiveIntensity: 0.55, roughness: 0.42,
    });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0xeaf0f8, roughness: 0.36, metalness: 0.45 });
    this.beaconMats.push(padMat);

    for (const spec of PIT_STOPS) {
      const wx = spec.px;
      const wz = spec.pz + PARK_TO_WORLD_Z;
      const g = new THREE.Group();
      g.position.set(wx, this._groundY(wx, wz), wz);
      g.rotation.y = spec.yaw;

      // Drive-through illuminated canopy positioned cleanly off to roadside + green pit-stop ring on road
      const brandMat = spec.brand === 'lukoil' ? lukoilMat : gazpromMat;
      const canopy = new THREE.Group();
      canopy.position.set(8.2, 0, 0);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.72, 10.5), steelMat);
      roof.position.y = 5.4; roof.castShadow = true; canopy.add(roof);
      const fascia = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.65, 10.7), brandMat);
      fascia.position.y = 5.55; canopy.add(fascia);
      for (const sx of [-2.8, 2.8]) {
        for (const sz of [-4.2, 4.2]) {
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 5.2, 8), steelMat);
          col.position.set(sx, 2.6, sz); canopy.add(col);
        }
      }
      // Two glowing fuel dispensers
      for (const sz of [-2.1, 2.1]) {
        const pump = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.8, 0.65), brandMat);
        pump.position.set(0, 0.9, sz); canopy.add(pump);
      }
      g.add(canopy);

      // Glowing green drive-through Repair + Car Wash Mist Arch + N2O Pit-Stop ring on the lane
      const pad = new THREE.Mesh(new THREE.RingGeometry(3.4, 4.0, 28), padMat);
      pad.rotation.x = -Math.PI * 0.5;
      pad.position.y = 0.09;
      g.add(pad);

      // Sleek Neon Car Wash & Coffee Drive-Thru Arch spanning the pit-stop lane!
      const washArchMat = new THREE.MeshStandardMaterial({
        color: 0x24e8ff, emissive: 0x16b8e8, emissiveIntensity: 0.72, roughness: 0.25,
      });
      const mistMat = new THREE.MeshBasicMaterial({
        color: 0x9cf4ff, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false,
      });
      for (const sx of [-4.6, 4.6]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 4.2, 8), washArchMat);
        p.position.set(sx, 2.1, 0);
        g.add(p);
      }
      const bar = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.34, 0.42), washArchMat);
      bar.position.set(0, 4.2, 0);
      g.add(bar);
      const mist = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 3.6), mistMat);
      mist.position.set(0, 2.2, 0);
      g.add(mist);
      const pulseMat = new THREE.MeshBasicMaterial({
        color: 0x38ffaa, transparent: true, opacity: 0.0, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      const pulseRing = new THREE.Mesh(new THREE.RingGeometry(2.2, 3.2, 24), pulseMat);
      pulseRing.rotation.x = -Math.PI * 0.5;
      pulseRing.position.y = 0.14;
      g.add(pulseRing);

      this.group.add(g);
      this.pitStops.push({ spec, wx, wz, group: g, mist, pulseRing, pulseMat, cooldown: 0 });
    }

    // 5 Glowing Magenta-Gold Street Drift Zone Arches
    const driftPostMat = new THREE.MeshStandardMaterial({
      color: 0xff2ea8, emissive: 0xff2ea8, emissiveIntensity: 0.78, roughness: 0.3,
    });
    const driftTopMat = new THREE.MeshBasicMaterial({
      color: 0xffbe3b, transparent: true, opacity: 0.82,
    });
    this.beaconMats.push(driftTopMat);

    for (const spec of DRIFT_ZONES) {
      const wx = spec.px;
      const wz = spec.pz + PARK_TO_WORLD_Z;
      const g = new THREE.Group();
      g.position.set(wx, this._groundY(wx, wz), wz);
      g.rotation.y = spec.yaw;
      for (const sx of [-5.8, 5.8]) {
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.8, 0.45), driftPostMat);
        pylon.position.set(sx, 2.9, 0); g.add(pylon);
      }
      const bar = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.42, 0.42), driftTopMat);
      bar.position.y = 5.8; g.add(bar);
      this.group.add(g);
      this.driftZones.push({ spec, wx, wz, group: g, cooldown: 0 });
    }
  }

  _buildGoldenSuns() {
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xffd048, emissive: 0xff9d18, emissiveIntensity: 0.95,
      roughness: 0.22, metalness: 0.85,
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffe47a, transparent: true, opacity: 0.85, side: THREE.DoubleSide,
    });
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xffcc42, transparent: true, opacity: 0.09,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    const coreGeo = new THREE.OctahedronGeometry(0.56, 0);
    const ringGeo = new THREE.TorusGeometry(0.88, 0.065, 8, 20);
    const beamGeo = new THREE.CylinderGeometry(0.14, 0.52, 11.5, 10, 1, true);
    beamGeo.translate(0, 5.75, 0);

    for (const spec of GOLDEN_SUNS) {
      const wx = spec.px;
      const wz = spec.pz + PARK_TO_WORLD_Z;
      const collected = this.state.suns.includes(spec.id);
      const g = new THREE.Group();
      g.position.set(wx, this._groundY(wx, wz), wz);
      g.visible = !collected;

      const spinner = new THREE.Group();
      spinner.position.y = 1.65;
      const core = new THREE.Mesh(coreGeo, coreMat);
      const ring = new THREE.Mesh(ringGeo, ringMat);
      spinner.add(core, ring);
      g.add(spinner);

      const beam = new THREE.Mesh(beamGeo, beamMat);
      g.add(beam);

      this.group.add(g);
      this.suns.push({ spec, wx, wz, group: g, spinner, collected });
    }
  }

  _buildRampsAndTraps() {
    const rampTex = makeHazardStripeTex();
    const rampMat = new THREE.MeshStandardMaterial({
      map: rampTex, roughness: 0.42, metalness: 0.25,
      emissive: 0x164252, emissiveIntensity: 0.35,
    });
    const railMat = new THREE.MeshStandardMaterial({ color: 0xf5be28, roughness: 0.38, metalness: 0.45 });
    const beaconMat = new THREE.MeshBasicMaterial({
      color: 0x3ef0ff, transparent: true, opacity: 0.72, side: THREE.DoubleSide,
    });
    this.beaconMats.push(beaconMat);

    // Wedge ramp geometry (3.6m wide, 6.2m long, 1.55m launch height, ramp slopes UP toward -Z!)
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(6.2, 0);
    shape.lineTo(6.2, 1.55);
    shape.closePath();
    const wedgeGeo = new THREE.ExtrudeGeometry(shape, { depth: 3.6, bevelEnabled: false });
    wedgeGeo.rotateY(Math.PI * 0.5); // extrude along X, slope rises toward -Z
    wedgeGeo.translate(-1.8, 0, 3.1);

    for (const spec of STUNT_JUMPS) {
      const wx = spec.px;
      const wz = spec.pz + PARK_TO_WORLD_Z;
      const g = new THREE.Group();
      g.position.set(wx, this._groundY(wx, wz), wz);
      g.rotation.y = spec.yaw;

      const rampMesh = new THREE.Mesh(wedgeGeo, rampMat);
      rampMesh.castShadow = true; rampMesh.receiveShadow = true;
      g.add(rampMesh);

      // Glowing side chevron rails + vertical launch marker ring
      for (const sx of [-1.85, 1.85]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 6.3), railMat);
        rail.position.set(sx, 0.85, 0);
        rail.rotation.x = 0.245;
        g.add(rail);
      }
      const halo = new THREE.Mesh(new THREE.RingGeometry(1.4, 1.75, 24), beaconMat);
      halo.position.set(0, 2.9, -3.1);
      g.add(halo);

      this.group.add(g);
      this.ramps.push({ spec, wx, wz, group: g, halo });
    }

    // Speed trap masts + glowing roadside radar ring
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x262e3a, roughness: 0.4, metalness: 0.68 });
    const camBoxMat = new THREE.MeshStandardMaterial({ color: 0xe6ecf4, roughness: 0.35, metalness: 0.22 });
    const lensMat = new THREE.MeshBasicMaterial({ color: 0xff3b3b });
    const radarRingMat = new THREE.MeshBasicMaterial({
      color: 0xffbe42, transparent: true, opacity: 0.65, side: THREE.DoubleSide,
    });
    this.beaconMats.push(radarRingMat);

    for (const spec of SPEED_TRAPS) {
      const wx = spec.px;
      const wz = spec.pz + PARK_TO_WORLD_Z;
      const g = new THREE.Group();
      g.position.set(wx, this._groundY(wx, wz), wz);

      // Roadside camera mast offset 4.8m off centerline so cars never collide with it
      const mast = new THREE.Group();
      mast.position.set(4.8, 0, 0);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 5.2, 8), poleMat);
      pole.position.y = 2.6; mast.add(pole);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.72, 0.42), camBoxMat);
      box.position.set(-0.22, 4.9, 0); mast.add(box);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.14, 10), lensMat);
      lens.position.set(-0.49, 4.95, 0); lens.rotation.y = -Math.PI * 0.5; mast.add(lens);
      g.add(mast);

      // Subtle golden ground sensor ring across road
      const sensor = new THREE.Mesh(new THREE.RingGeometry(4.0, 4.45, 28), radarRingMat);
      sensor.rotation.x = -Math.PI * 0.5;
      sensor.position.y = 0.08;
      g.add(sensor);

      this.group.add(g);
      this.traps.push({ spec, wx, wz, group: g, sensor, cooldown: 0 });
    }
  }

  _buildEventBeacon() {
    const g = new THREE.Group();
    g.visible = false;
    const caseMat = new THREE.MeshStandardMaterial({
      color: 0xffd242, emissive: 0xff9a18, emissiveIntensity: 0.9, roughness: 0.25, metalness: 0.8,
    });
    const brief = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.72, 0.36), caseMat);
    brief.position.y = 1.6;
    g.add(brief);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 1.35, 42, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x42f0ff, transparent: true, opacity: 0.22,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      })
    );
    beam.position.y = 21;
    g.add(beam);
    this.group.add(g);
    return { group: g, brief };
  }

  /** Trigger a GTA 6 dynamic freeroam world event right near the player! */
  triggerRandomEvent(playerX, playerZ, kind = null) {
    if (this.randomEvent) return this.randomEvent;
    const types = ['speed_burst', 'drift_burst', 'cache_drop'];
    const pick = kind && types.includes(kind) ? kind : types[Math.floor(Math.random() * types.length)];
    if (pick === 'speed_burst') {
      this.randomEvent = { type: 'speed_burst', target: 145, timeLeft: 24.0, reward: 2000 };
      this.onToast('⚡ СОБЫТИЕ ГОРОДА: Разгонись до 145 км/ч за 24с! Приз +2 000 ₽');
    } else if (pick === 'drift_burst') {
      this.randomEvent = { type: 'drift_burst', score: 0, target: 600, timeLeft: 26.0, reward: 2000 };
      this.onToast('⚡ СОБЫТИЕ ГОРОДА: Набери 600 очк. дрифта (Space) за 26с! Приз +2 000 ₽');
    } else {
      // Spawn glowing cash drop 140..220m ahead in a clear direction
      const ang = Math.random() * Math.PI * 2;
      const dist = 150 + Math.random() * 80;
      const wx = playerX + Math.cos(ang) * dist;
      const wz = playerZ + Math.sin(ang) * dist;
      this.eventBeacon.group.position.set(wx, this._groundY(wx, wz), wz);
      this.eventBeacon.group.visible = true;
      this.randomEvent = { type: 'cache_drop', wx, wz, timeLeft: 42.0, reward: 2500 };
      this.onToast('⚡ СОБЫТИЕ ГОРОДА: Найди синий маяк с кейсом (200 м) за 42с! Приз +2 500 ₽');
    }
    return this.randomEvent;
  }

  _buildRiverBoats() {
    const hullMat = new THREE.MeshStandardMaterial({ color: 0xf4f7fb, roughness: 0.28, metalness: 0.22 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x164a84, roughness: 0.34, metalness: 0.32 });
    const deckMat = new THREE.MeshStandardMaterial({ color: 0xc2925a, roughness: 0.65 });
    const winMat = new THREE.MeshStandardMaterial({
      color: 0x182638, emissive: 0xffd27a, emissiveIntensity: 0.55, roughness: 0.16, metalness: 0.6,
    });
    const wakeMat = new THREE.MeshBasicMaterial({
      color: 0xd8f4ff, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide,
    });

    // 4 real Kuban River & Staraya Kuban cruise tracks (park coords)
    const tracks = [
      { pts: [[-7220, -1420], [-7460, -1160], [-7820, -680], [-8160, -320]], speed: 5.8, phase: 0.0 },
      { pts: [[-10820, -2520], [-10450, -2140], [-9820, -1980], [-9150, -2060]], speed: 6.4, phase: 0.35 },
      { pts: [[-6620, -560], [-7020, -220], [-7480, 180], [-7880, 520]], speed: 5.2, phase: 0.7 },
      { pts: [[-220, -180], [280, -360], [720, -180], [340, 220]], speed: 4.4, phase: 0.2 },
    ];
    const boats = [];
    for (const tr of tracks) {
      const b = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.1, 9.2), hullMat);
      hull.position.y = 0.55; hull.castShadow = true; b.add(hull);
      const bow = new THREE.Mesh(new THREE.ConeGeometry(1.55, 2.8, 4), hullMat);
      bow.rotation.x = -Math.PI * 0.5; bow.rotation.y = Math.PI * 0.25;
      bow.scale.set(1.15, 1.0, 0.55); bow.position.set(0, 0.65, -5.8); b.add(bow);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.88, 0.26, 9.25), trimMat);
      stripe.position.y = 0.82; b.add(stripe);
      const deck = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.12, 8.2), deckMat);
      deck.position.y = 1.14; b.add(deck);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.25, 4.2), hullMat);
      cabin.position.set(0, 1.78, -0.4); cabin.castShadow = true; b.add(cabin);
      const wins = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.52, 3.6), winMat);
      wins.position.set(0, 1.92, -0.4); b.add(wins);
      const wake = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 12.0), wakeMat);
      wake.rotation.x = -Math.PI * 0.5; wake.position.set(0, 0.08, 10.2); b.add(wake);

      this.group.add(b);
      boats.push({ group: b, pts: tr.pts, speed: tr.speed, phase: tr.phase, winMat });
    }
    return boats;
  }

  _buildHotAirBalloons() {
    const spots = [
      { px: -120,  pz: -520,  alt: 78, c1: '#ff6628', c2: '#ffd448' }, // Over Solnechny / Kubanskaya!
      { px: -1750, pz: -4050, alt: 92, c1: '#168848', c2: '#f4f8fc' }, // FC Krasnodar over Park Galitskogo!
      { px: -6850, pz: -1450, alt: 86, c1: '#2874e8', c2: '#68f0ff' }, // Over Kuban Embankment!
      { px: -6080,   pz: -3950, alt: 98,  c1: '#c82442', c2: '#ffbe55' }, // Over Krasnaya Center!
      { px:  7600,   pz: -2850, alt: 105, c1: '#7e36e8', c2: '#ff68a8' }, // Near Airport KRR!
      { px: -100080, pz: 32120, alt: 96,  c1: '#1888e8', c2: '#ffe478' }, // Novorossiysk Bay!
      { px: -77020,  pz: 49520, alt: 92,  c1: '#ff4898', c2: '#38ecff' }, // Gelendzhik Bay!
      { px: -137290, pz: 12560, alt: 88,  c1: '#ff9628', c2: '#fff0a8' }, // Anapa Golden Beach!
    ];
    const basketMat = new THREE.MeshStandardMaterial({ color: 0x6b4426, roughness: 0.85 });
    const ropeMat = new THREE.MeshBasicMaterial({ color: 0x2a2420 });
    const balloons = [];
    for (let i = 0; i < spots.length; i++) {
      const sp = spots[i];
      const c = document.createElement('canvas'); c.width = 256; c.height = 128;
      const ctx = c.getContext('2d');
      for (let s = 0; s < 12; s++) {
        ctx.fillStyle = s % 2 === 0 ? sp.c1 : sp.c2;
        ctx.fillRect((s / 12) * 256, 0, 256 / 12 + 1, 128);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const envMat = new THREE.MeshStandardMaterial({
        map: tex, emissive: 0xffa838, emissiveIntensity: 0.25, roughness: 0.55,
      });

      const g = new THREE.Group();
      const env = new THREE.Mesh(new THREE.SphereGeometry(6.8, 16, 12), envMat);
      env.scale.set(1.0, 1.22, 1.0); env.position.y = 10.5; g.add(env);
      const throat = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 1.5, 3.2, 12), envMat);
      throat.position.y = 2.6; g.add(throat);
      const flame = new THREE.Mesh(new THREE.SphereGeometry(0.95, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffcc48 }));
      flame.position.y = 1.4; g.add(flame);
      const basket = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.6, 2.2), basketMat);
      basket.position.y = -1.8; g.add(basket);
      for (const [rx, rz] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) {
        const rp = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3.4, 4), ropeMat);
        rp.position.set(rx, 0.1, rz); g.add(rp);
      }
      this.group.add(g);
      balloons.push({ group: g, envMat, flame, px: sp.px, pz: sp.pz, alt: sp.alt, phase: i * 1.4 });
    }
    return balloons;
  }

  /** 4 Interactive Krasnodar Street Car Meets («Сходка 123»): parked neon supercars + VIP photo spot! */
  _buildCarMeets() {
    const spots = [
      { id: 'meet-galitsky',    name: 'Сходка 123 · Парк Галицкого',       px: -1838.0,  pz:  -3952.0, yaw:  0.87 },
      { id: 'meet-teatralnaya', name: 'Сходка 123 · Театральная пл.',      px: -6172.0,  pz:  -3118.0, yaw: -1.81 },
      { id: 'meet-ozmall',      name: 'Сходка 123 · OZ Молл',              px:  5140.0,  pz:   -712.0, yaw: -0.47 },
      { id: 'meet-yumr',        name: 'Сходка 123 · Набережная ЮМР',       px: -10540.0, pz:  -2942.0, yaw:  2.12 },
      { id: 'meet-kraspl',      name: 'Сходка 123 · ТРК Красная Площадь',  px: -5745.0,  pz: -10325.0, yaw: -0.36 },
      { id: 'meet-mega',        name: 'Сходка 123 · МЕГА Адыгея',          px: -9550.0,  pz:   -530.0, yaw:  1.15 },
      { id: 'meet-airport',     name: 'Сходка 123 · Аэропорт KRR',         px:  6635.0,   pz:  -2950.0, yaw: -1.57 },
      { id: 'meet-nemetskaya',  name: 'Сходка 123 · Немецкая деревня',     px: -11290.0,  pz:  -7635.0, yaw:  2.73 },
      { id: 'meet-novoros',     name: 'Сходка 123 · Новороссийск Море',    px: -100048.0, pz:  32048.0, yaw: -0.84 },
      { id: 'meet-gelendzhik',  name: 'Сходка 123 · Геленджик Ривьера',    px: -76902.0,  pz:  49448.0, yaw:  1.55 },
      { id: 'meet-anapa',       name: 'Сходка 123 · Анапа Золотой пляж',   px: -137168.0, pz:  12492.0, yaw:  1.55 },
    ];
    const palette = [
      { body: 0xd91c34, neon: 0xff2858 },
      { body: 0x1688ff, neon: 0x24e8ff },
      { body: 0xffb818, neon: 0xffd242 },
      { body: 0x9b30ff, neon: 0xc848ff },
    ];
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x111926, roughness: 0.14, metalness: 0.82 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.82 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xe6eef8, roughness: 0.25, metalness: 0.85 });
    const headMat = new THREE.MeshBasicMaterial({ color: 0xe8f6ff });
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2438 });
    const meets = [];

    for (const sp of spots) {
      const wx = sp.px;
      const wz = sp.pz + PARK_TO_WORLD_Z;
      const g = new THREE.Group();
      g.position.set(wx, this._groundY(wx, wz), wz);
      g.rotation.y = sp.yaw;

      // Glowing purple-gold VIP Car Meet parking ring in center
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xb848ff, transparent: true, opacity: 0.42, side: THREE.DoubleSide,
      });
      this.beaconMats.push(ringMat);
      const ring = new THREE.Mesh(new THREE.RingGeometry(3.4, 4.1, 32), ringMat);
      ring.rotation.x = -Math.PI * 0.5;
      ring.position.y = 0.14;
      g.add(ring);

      // 4 custom supercars arranged in a sleek semi-circle fan facing the VIP spot!
      const fanAngles = [-1.15, -0.45, 0.45, 1.15];
      const neonMats = [];
      const cars = [];
      for (let i = 0; i < 4; i++) {
        const ang = fanAngles[i];
        const col = palette[i];
        const car = new THREE.Group();
        const r = 7.4;
        car.position.set(Math.sin(ang) * r, 0, -Math.cos(ang) * r + 2.2);
        car.rotation.y = -ang + Math.PI;

        const bMat = new THREE.MeshStandardMaterial({ color: col.body, roughness: 0.22, metalness: 0.72 });
        const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.54, 4.35), bMat);
        chassis.position.y = 0.52; car.add(chassis);
        const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.42, 1.95), glassMat);
        cabin.position.set(0, 0.96, 0.18); car.add(cabin);
        const wing = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.08, 0.34), bMat);
        wing.position.set(0, 1.02, 1.98); car.add(wing);
        const hl = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.12, 0.08), headMat);
        hl.position.set(0, 0.56, -2.18); car.add(hl);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.11, 0.08), tailMat);
        tl.position.set(0, 0.60, 2.18); car.add(tl);
        for (const [wxp, wzp] of [[-0.94, -1.32], [0.94, -1.32], [-0.94, 1.32], [0.94, 1.32]]) {
          const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 12), tireMat);
          wh.rotation.z = Math.PI * 0.5; wh.position.set(wxp, 0.34, wzp); car.add(wh);
          const rm = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.26, 8), rimMat);
          rm.rotation.z = Math.PI * 0.5; rm.position.set(wxp, 0.34, wzp); car.add(rm);
        }
        // Soft radial feathered neon underglow halo under every meet supercar!
        const nc = document.createElement('canvas'); nc.width = 128; nc.height = 128;
        const nctx = nc.getContext('2d');
        const hexStr = '#' + col.neon.toString(16).padStart(6, '0');
        const ng = nctx.createRadialGradient(64, 64, 10, 64, 64, 62);
        ng.addColorStop(0.0, hexStr);
        ng.addColorStop(0.55, hexStr + '88');
        ng.addColorStop(1.0, hexStr + '00');
        nctx.fillStyle = ng; nctx.fillRect(0, 0, 128, 128);
        const nMat = new THREE.MeshBasicMaterial({
          map: new THREE.CanvasTexture(nc), transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
        });
        const neon = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 5.8), nMat);
        neon.rotation.x = -Math.PI * 0.5; neon.position.y = 0.09; car.add(neon);
        neonMats.push(nMat);
        cars.push(car);
        g.add(car);
      }

      // 3 spectators standing & admiring the cars
      const specColors = [0x24344c, 0x8a2c38, 0x1c5c40];
      const spectators = [];
      for (let s = 0; s < 3; s++) {
        const spG = new THREE.Group();
        const sa = -0.7 + s * 0.7;
        spG.position.set(Math.sin(sa) * 4.9, 0, -Math.cos(sa) * 4.9 + 2.2);
        const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.72, 0.26), new THREE.MeshStandardMaterial({ color: specColors[s], roughness: 0.75 }));
        torso.position.y = 1.05; spG.add(torso);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), new THREE.MeshStandardMaterial({ color: 0xebb89a, roughness: 0.65 }));
        head.position.y = 1.56; spG.add(head);
        const legs = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.72, 0.24), new THREE.MeshStandardMaterial({ color: 0x1c222c, roughness: 0.85 }));
        legs.position.y = 0.36; spG.add(legs);
        g.add(spG);
        spectators.push(spG);
      }

      this.group.add(g);
      meets.push({ spec: sp, wx, wz, group: g, cars, neonMats, spectators, visited: false, glbUpgraded: false });
    }
    return meets;
  }

  _buildHelicopter() {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1e2c44, roughness: 0.34, metalness: 0.55 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf4f7fc, roughness: 0.4, metalness: 0.25 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x7ac4f8, roughness: 0.15, metalness: 0.65 });
    const rotorMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.5, metalness: 0.7 });

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.6, 4.6), bodyMat);
    g.add(cabin);
    const nose = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.2, 1.4), glassMat);
    nose.position.set(0, -0.1, -2.7); g.add(nose);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.32, 4.65), stripeMat);
    stripe.position.y = -0.15; g.add(stripe);
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.42, 5.4, 8), bodyMat);
    boom.rotation.x = Math.PI * 0.5; boom.position.set(0, 0.22, 4.8); g.add(boom);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.5, 0.9), stripeMat);
    fin.position.set(0, 0.7, 7.2); g.add(fin);

    // Main spinning rotor
    const mainRotor = new THREE.Group();
    mainRotor.position.set(0, 1.18, -0.1);
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.06, 0.32), rotorMat);
    const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 9.6), rotorMat);
    mainRotor.add(b1, b2);
    g.add(mainRotor);

    // Tail spinning rotor
    const tailRotor = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.55, 0.18), rotorMat);
    tailRotor.position.set(0.24, 0.72, 7.3);
    g.add(tailRotor);

    // Blinking aviation beacon + sweeping volumetric searchlight cone
    const strobeMat = new THREE.MeshBasicMaterial({ color: 0xff2838 });
    const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), strobeMat);
    strobe.position.set(0, -0.92, 0.6); g.add(strobe);

    const beamGeo = new THREE.ConeGeometry(9.5, 68, 16, 1, true);
    beamGeo.translate(0, -34, 0);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xdff2ff, transparent: true, opacity: 0.13,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(0, -0.8, -1.8);
    beam.rotation.x = 0.28;
    g.add(beam);

    // Sweeping ground searchlight pool on the asphalt during Wanted >= 2★ police chases!
    const sc = document.createElement('canvas'); sc.width = 128; sc.height = 128;
    const sctx = sc.getContext('2d');
    const sg = sctx.createRadialGradient(64, 64, 8, 64, 64, 62);
    sg.addColorStop(0.0, 'rgba(235, 248, 255, 0.85)');
    sg.addColorStop(0.45, 'rgba(145, 215, 255, 0.42)');
    sg.addColorStop(1.0, 'rgba(95, 180, 255, 0.0)');
    sctx.fillStyle = sg; sctx.fillRect(0, 0, 128, 128);
    const groundSpotMat = new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(sc), transparent: true, opacity: 0.0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const groundSpot = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), groundSpotMat);
    groundSpot.rotation.x = -Math.PI * 0.5;
    groundSpot.visible = false;
    this.group.add(groundSpot);

    this.group.add(g);
    return { group: g, mainRotor, tailRotor, strobe, beam, beamMat, groundSpot, groundSpotMat, x: -350, z: -220, yaw: 0, orbitAngle: 0 };
  }

  _buildBirdFlock() {
    const g = new THREE.Group();
    const birdMat = new THREE.MeshBasicMaterial({ color: 0xf6f8fc, side: THREE.DoubleSide });
    const birds = [];
    for (let i = 0; i < 14; i++) {
      const b = new THREE.Group();
      const wingL = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.22), birdMat);
      wingL.rotation.x = -Math.PI * 0.5; wingL.position.x = -0.26;
      const wingR = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.22), birdMat);
      wingR.rotation.x = -Math.PI * 0.5; wingR.position.x = 0.26;
      b.add(wingL, wingR);
      g.add(b);
      birds.push({
        group: b, wingL, wingR,
        phase: i * 1.37,
        radius: 24 + (i % 5) * 14,
        alt: 22 + (i % 4) * 7,
        speed: 0.26 + (i % 3) * 0.08,
      });
    }
    this.group.add(g);
    return { group: g, birds };
  }

  _buildPlayerAvatar() {
    const g = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({ color: 0xe8b48e, roughness: 0.68 });
    const hair = new THREE.MeshStandardMaterial({ color: 0x221b16, roughness: 0.82 });
    const jacket = new THREE.MeshStandardMaterial({ color: 0x1a3052, roughness: 0.56, metalness: 0.08 });
    const accent = new THREE.MeshStandardMaterial({ color: 0xe85838, roughness: 0.58 });
    const shirt = new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.72 });
    const jeans = new THREE.MeshStandardMaterial({ color: 0x242d3b, roughness: 0.78 });
    const packMat = new THREE.MeshStandardMaterial({ color: 0x1b2028, roughness: 0.65 });
    const shoe = new THREE.MeshStandardMaterial({ color: 0xf4f6fa, roughness: 0.48 });
    const shades = new THREE.MeshStandardMaterial({ color: 0x0c1018, roughness: 0.14, metalness: 0.8 });

    // Sculpted athletic streetwear torso (rounded shoulders + bomber jacket + backpack)
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.19, 0.58, 12), jacket);
    torso.scale.set(1.15, 1, 0.68);
    torso.position.y = 1.18; torso.castShadow = true; g.add(torso);
    const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), jacket);
    shoulders.scale.set(1.22, 0.52, 0.72);
    shoulders.position.y = 1.44; g.add(shoulders);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.46, 0.28), shirt);
    stripe.position.set(0, 1.18, -0.02); g.add(stripe);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.13, 0.10, 10), accent);
    collar.position.y = 1.50; g.add(collar);
    // Sleek urban backpack (great GTA 6 3rd-person back silhouette!)
    const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.15), packMat);
    backpack.position.set(0, 1.22, 0.19); backpack.castShadow = true; g.add(backpack);
    const packTrim = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 0.16), accent);
    packTrim.position.set(0, 1.32, 0.195); g.add(packTrim);

    // Neck, sculpted head, styled hair & dark sunglasses
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.12, 8), skin);
    neck.position.y = 1.55; g.add(neck);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), skin);
    head.scale.set(0.92, 1.08, 0.96);
    head.position.y = 1.68; head.castShadow = true; g.add(head);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.154, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), hair);
    cap.scale.set(0.94, 1.06, 1.0);
    cap.position.y = 1.71; g.add(cap);
    const glasses = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.052, 0.05), shades);
    glasses.position.set(0, 1.69, -0.12); g.add(glasses);

    const makeLimb = (rTop, rBot, h, mat, yOff) => {
      const p = new THREE.Group();
      const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, 8), mat);
      m.position.y = -h * 0.5; m.castShadow = true;
      p.add(m);
      p.position.y = yOff;
      return p;
    };

    const legL = makeLimb(0.095, 0.072, 0.78, jeans, 0.86); legL.position.x = -0.115;
    const legR = makeLimb(0.095, 0.072, 0.78, jeans, 0.86); legR.position.x = 0.115;
    const sL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, 0.25), shoe); sL.position.set(0, -0.80, -0.04); legL.add(sL);
    const sR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, 0.25), shoe); sR.position.set(0, -0.80, -0.04); legR.add(sR);

    const armL = makeLimb(0.068, 0.054, 0.52, jacket, 1.44); armL.position.x = -0.285;
    const armR = makeLimb(0.068, 0.054, 0.52, jacket, 1.44); armR.position.x = 0.285;
    const handL = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), skin); handL.position.y = -0.54; armL.add(handL);
    const handR = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), skin); handR.position.y = -0.54; armR.add(handR);

    g.add(legL, legR, armL, armR);
    g.visible = false;
    this.group.add(g);
    this.outfitIdx = 0;
    try { this.outfitIdx = Number(localStorage.getItem('krasnodar3d_outfit_v1')) || 0; } catch {}
    const res = { group: g, legL, legR, armL, armR, jacket, accent, jeans, packMat };
    this._applyOutfit(res);
    return res;
  }

  _applyOutfit(av = this.avatar) {
    const OUTFITS = [
      { name: 'Бомбер 123',    jacket: 0x1a3052, accent: 0xe85838, jeans: 0x242d3b, pack: 0x1b2028 },
      { name: 'Ночной Стрит',  jacket: 0x181b22, accent: 0x26e8ff, jeans: 0x151820, pack: 0x2a1c38 },
      { name: 'ФК Краснодар',  jacket: 0x146c3e, accent: 0xffd248, jeans: 0x1c2026, pack: 0x0f4c2c },
      { name: 'VIP Белый',     jacket: 0xeef1f6, accent: 0xd4a438, jeans: 0x2a3444, pack: 0x242a34 },
    ];
    const o = OUTFITS[this.outfitIdx % OUTFITS.length];
    if (av) {
      av.jacket.color.setHex(o.jacket);
      av.accent.color.setHex(o.accent);
      av.jeans.color.setHex(o.jeans);
      av.packMat.color.setHex(o.pack);
    }
    return o;
  }

  cycleOutfit() {
    this.outfitIdx = (this.outfitIdx + 1) % 4;
    try { localStorage.setItem('krasnodar3d_outfit_v1', String(this.outfitIdx)); } catch {}
    return this._applyOutfit();
  }

  setTimeMode(mode) {
    this.timeMode = mode;
    this.heli.beam.visible = mode !== 'day';
    this.heli.beamMat.opacity = mode === 'night' ? 0.16 : 0.08;
    this.birds.group.visible = mode !== 'night';
    if (this.boats) {
      for (const bt of this.boats) {
        bt.winMat.emissiveIntensity = mode === 'night' ? 1.15 : mode === 'sunset' ? 0.65 : 0.05;
      }
    }
    if (this.balloons) {
      for (const bl of this.balloons) {
        bl.envMat.emissiveIntensity = mode === 'night' ? 0.62 : mode === 'sunset' ? 0.34 : 0.04;
      }
    }
  }

  /** Returns { airHeight, jumpPitch, timeScale, driftZoneText } to blend into hero car physics & camera! */
  update(dt, t, { x, z, yaw, speed, onFoot, isDrifting = false, wantedStars = 0, camMode = 'chase', radioBeat = 0, walkJumpY = 0, walkWave = false }) {
    if (this.jumpCooldown > 0) this.jumpCooldown = Math.max(0, this.jumpCooldown - dt);

    // 1. Pulse stunt ramp & speed trap beacons
    const pulse = 0.52 + 0.30 * Math.sin(t * 4.5);
    for (const bm of this.beaconMats) bm.opacity = pulse;

    // 2. Check Stunt Jump launch & airborne parabolic arc
    if (!onFoot && !this.airborne && this.jumpCooldown <= 0 && speed > 12.5) {
      for (const r of this.ramps) {
        const dx = x - r.wx, dz = z - r.wz;
        if (dx * dx + dz * dz < 14.5) {
          this.airborne = true;
          this.activeJump = r.spec;
          this.velY = Math.min(13.8, 5.8 + speed * 0.24);
          this.airHeight = 0.85;
          this.jumpStartX = x;
          this.jumpStartZ = z;
          this.jumpMaxH = 0.85;
          this.jumpCooldown = 3.2;
          this.onToast(`🚀 ${r.spec.name}!`);
          break;
        }
      }
    }

    let jumpPitch = 0;
    let timeScale = 1.0;
    if (this.airborne) {
      if (onFoot) {
        this.airborne = false;
        this.airHeight = 0;
      } else {
        this.velY -= 16.5 * dt;
        this.airHeight += this.velY * dt;
        if (this.airHeight > (this.jumpMaxH || 0)) this.jumpMaxH = this.airHeight;
        jumpPitch = Math.max(-0.28, Math.min(0.32, this.velY * 0.035));
        timeScale = 0.52; // GTA slow-motion stunt camera feel!
        if (this.airHeight <= 0) {
          this.airHeight = 0;
          this.airborne = false;
          const flyDist = Math.round(Math.hypot(x - this.jumpStartX, z - this.jumpStartZ));
          if (flyDist >= 12 && this.activeJump) {
            const prevBest = this.state.jumps[this.activeJump.id] || 0;
            const isNew = prevBest === 0;
            const distBonus = Math.round(flyDist * 28 / 50) * 50;
            const reward = (isNew ? 1500 : (flyDist > prevBest ? 600 : 250)) + distBonus;
            if (flyDist > prevBest) {
              this.state.jumps[this.activeJump.id] = flyDist;
              this._saveState();
            }
            const doneCount = Object.keys(this.state.jumps).length;
            this.addMoney(reward);
            this.onChime();
            if (flyDist >= 42) this.onMegaJump(x, z);
            const maxH = (this.jumpMaxH || 1.2).toFixed(1);
            this.onToast(`★ ${flyDist >= 42 ? 'МЕГА-ПРЫЖОК' : 'ПРЫЖОК'}: ${flyDist} м · Высота ${maxH} м! +${reward.toLocaleString('ru-RU')} ₽ (${doneCount}/${STUNT_JUMPS.length})`);
          }
          this.activeJump = null;
        }
      }
    }

    // 3. Check Roadside Speed Traps
    const kmh = Math.round(Math.abs(speed) * 3.6);
    for (const tr of this.traps) {
      if (tr.cooldown > 0) tr.cooldown = Math.max(0, tr.cooldown - dt);
      if (tr.warnCd > 0) tr.warnCd = Math.max(0, tr.warnCd - dt);
      if (onFoot || tr.cooldown > 0 || kmh < 50) continue;
      const dx = x - tr.wx, dz = z - tr.wz;
      const d2 = dx * dx + dz * dz;
      if (d2 < 145 * 145 && d2 >= 49.0 && !tr.warnCd && kmh >= 60) {
        tr.warnCd = 16.0;
        this.onRadarBeep();
        this.onToast(`📡 Радар-детектор: ${tr.spec.name} через ${Math.round(Math.sqrt(d2))} м (цель ${tr.spec.targetKmh} км/ч · жми Shift!)`);
      }
      if (d2 < 49.0) {
        tr.cooldown = 12.0;
        const fl = document.getElementById('photoFlash');
        if (fl) { fl.classList.add('flash'); setTimeout(() => fl.classList.remove('flash'), 120); }
        const prev = this.state.traps[tr.spec.id] || 0;
        if (kmh > prev) {
          this.state.traps[tr.spec.id] = kmh;
          this._saveState();
          const bonus = kmh >= tr.spec.targetKmh ? 850 : 350;
          this.addMoney(bonus);
          this.onChime();
          const doneN = Object.keys(this.state.traps).length;
          this.onToast(`📸 ${tr.spec.name}: РЕКОРД ${kmh} км/ч! (${doneN}/${SPEED_TRAPS.length}) +${bonus} ₽`);
        } else {
          this.onToast(`📸 ${tr.spec.name}: ${kmh} км/ч (рекорд ${prev} км/ч)`);
        }
      }
    }

    // 3.5. Collectible «Золотых Солнц Краснодара» (25 golden spinning emblems!)
    for (const s of this.suns) {
      if (s.collected) continue;
      const dx = x - s.wx, dz = z - s.wz;
      const d2 = dx * dx + dz * dz;
      if (d2 < 320 * 320) {
        s.spinner.rotation.y = t * 2.1;
        s.spinner.position.y = 1.65 + Math.sin(t * 3.0 + s.wx) * 0.25;
      }
      if (d2 < 18.5) {
        s.collected = true;
        s.group.visible = false;
        if (!this.state.suns.includes(s.spec.id)) {
          this.state.suns.push(s.spec.id);
          this._saveState();
        }
        const n = this.state.suns.length;
        const allDone = n >= GOLDEN_SUNS.length;
        const reward = allDone ? 26000 : 1000;
        this.addMoney(reward);
        this.onChime();
        this.onToast(
          allDone
            ? `☀ ВСЕ ${GOLDEN_SUNS.length} ЗОЛОТЫХ СОЛНЦ КУБАНИ И РИВЬЕРЫ СОБРАНЫ! Супербонус +26 000 ₽!`
            : `☀ Золотое Солнце (${n}/${GOLDEN_SUNS.length}): ${s.spec.name} · +1 000 ₽!`
        );
      }
    }

    // 3.6. Drive-Through Pit-Stop Gas Stations + Car Wash & Coffee Drive-Thru (Instant Repair + Wash + 100% N2O!)
    for (const ps of this.pitStops) {
      if (ps.cooldown > 0) ps.cooldown = Math.max(0, ps.cooldown - dt);
      if (ps.mist) {
        ps.mist.material.opacity = ps.cooldown > 13.5
          ? 0.55 + Math.sin(t * 28) * 0.20
          : 0.16 + Math.sin(t * 3.5 + ps.wx) * 0.05;
      }
      if (ps.pulseRing && ps.pulseMat) {
        if (ps.cooldown > 13.0) {
          const p = (15.0 - ps.cooldown) / 2.0;
          const sc = 1.0 + p * 4.2;
          ps.pulseRing.scale.set(sc, sc, 1);
          ps.pulseMat.opacity = Math.max(0, (1.0 - p) * 0.85);
        } else {
          ps.pulseMat.opacity = 0;
        }
      }
      if (onFoot || ps.cooldown > 0) continue;
      const dx = x - ps.wx, dz = z - ps.wz;
      if (dx * dx + dz * dz < 46.0) {
        ps.cooldown = 16.0;
        this.onPitStop(ps.spec);
        this.addMoney(200);
        this.onChime();
        this.onToast(`🚿 ${ps.spec.name} · Автомойка & Кофе-драйв: кузов блестит, N2O 100%, +200 ₽!`);
      }
    }

    // 3.7. Scored Street Drift Zones (14s challenge with bonus cash!)
    let driftZoneText = '';
    for (const dz of this.driftZones) {
      if (dz.cooldown > 0) dz.cooldown = Math.max(0, dz.cooldown - dt);
      if (!onFoot && !this.activeDriftZone && dz.cooldown <= 0 && Math.abs(speed) > 8) {
        const dx = x - dz.wx, dzz = z - dz.wz;
        if (dx * dx + dzz * dzz < 56.0) {
          this.activeDriftZone = { dz, score: 0, timeLeft: 14.0 };
          this.onToast(`🔥 ${dz.spec.name}! Набери ${dz.spec.target} очк. в дрифте (Space) за 14с!`);
        }
      }
    }
    if (this.activeDriftZone) {
      const a = this.activeDriftZone;
      a.timeLeft -= dt;
      if (!onFoot && isDrifting && Math.abs(speed) > 5.5) {
        a.score += Math.abs(speed) * 24.0 * dt;
      }
      driftZoneText = `🔥 ${a.dz.spec.name}: ${Math.round(a.score)} / ${a.dz.spec.target} (${Math.max(0, a.timeLeft).toFixed(1)}с)`;
      if (a.timeLeft <= 0 || a.score >= a.dz.spec.target) {
        const pts = Math.round(a.score);
        a.dz.cooldown = 25.0;
        if (pts >= a.dz.spec.target) {
          const prev = this.state.driftZones[a.dz.spec.id] || 0;
          if (pts > prev) {
            this.state.driftZones[a.dz.spec.id] = pts;
            this._saveState();
          }
          this.addMoney(a.dz.spec.reward);
          this.onChime();
          this.onToast(`🏆 ${a.dz.spec.name} ПРОЙДЕНА (${pts} очк.)! +${a.dz.spec.reward.toLocaleString('ru-RU')} ₽!`);
        } else {
          this.onToast(`Дрифт-зона завершена: ${pts} / ${a.dz.spec.target} очк.`);
        }
        this.activeDriftZone = null;
        driftZoneText = '';
      }
    }

    // 3.8. GTA 6 Dynamic Random Freeroam World Events (spawn periodically while cruising!)
    if (!this.randomEvent) {
      if (!onFoot && Math.abs(speed) > 8) this.randomEventCooldown -= dt;
      if (this.randomEventCooldown <= 0 && !this.activeDriftZone) {
        this.randomEventCooldown = 78.0;
        this.triggerRandomEvent(x, z);
      }
    } else {
      const ev = this.randomEvent;
      ev.timeLeft -= dt;
      if (ev.type === 'speed_burst') {
        if (!driftZoneText) driftZoneText = `⚡ СОБЫТИЕ: ${kmh} / ${ev.target} км/ч (${Math.max(0, ev.timeLeft).toFixed(0)}с)`;
        if (kmh >= ev.target) {
          this.addMoney(ev.reward); this.onChime();
          this.onToast(`🏆 Событие выполнено (${kmh} км/ч)! +${ev.reward.toLocaleString('ru-RU')} ₽`);
          this.randomEvent = null;
        }
      } else if (ev.type === 'drift_burst') {
        if (!onFoot && isDrifting && Math.abs(speed) > 5.5) ev.score += Math.abs(speed) * 24.0 * dt;
        if (!driftZoneText) driftZoneText = `⚡ СОБЫТИЕ ДРИФТ: ${Math.round(ev.score)} / ${ev.target} (${Math.max(0, ev.timeLeft).toFixed(0)}с)`;
        if (ev.score >= ev.target) {
          this.addMoney(ev.reward); this.onChime();
          this.onToast(`🏆 Дрифт-событие выполнено! +${ev.reward.toLocaleString('ru-RU')} ₽`);
          this.randomEvent = null;
        }
      } else if (ev.type === 'cache_drop') {
        this.eventBeacon.brief.rotation.y = t * 2.4;
        const remD = Math.round(Math.hypot(x - ev.wx, z - ev.wz));
        if (!driftZoneText) driftZoneText = `⚡ КЕЙС 123: ${remD} м (${Math.max(0, ev.timeLeft).toFixed(0)}с)`;
        if (remD < 14) {
          this.eventBeacon.group.visible = false;
          this.addMoney(ev.reward); this.onChime();
          this.onToast(`💼 Кейс 123 забран! +${ev.reward.toLocaleString('ru-RU')} ₽`);
          this.randomEvent = null;
        }
      }
      if (this.randomEvent && this.randomEvent.timeLeft <= 0) {
        this.eventBeacon.group.visible = false;
        this.randomEvent = null;
      }
    }

    // 4. Living Krasnodar River Boats & Cruise Yachts gliding along Kuban River & Staraya Kuban!
    if (this.boats) {
      for (const bt of this.boats) {
        const pts = bt.pts;
        const nSeg = pts.length - 1;
        const cyc = (t * 0.022 * (bt.speed / 5.5) + bt.phase) % 2;
        const prog = cyc <= 1 ? cyc : (2 - cyc);
        const fIdx = prog * nSeg;
        const i0 = Math.min(nSeg - 1, Math.floor(fIdx));
        const u = fIdx - i0;
        const p0 = pts[i0], p1 = pts[i0 + 1];
        const px = p0[0] + (p1[0] - p0[0]) * u;
        const pz = p0[1] + (p1[1] - p0[1]) * u;
        const wx = px, wz = pz + PARK_TO_WORLD_Z;
        const dir = cyc <= 1 ? 1 : -1;
        const yaw = Math.atan2(-(p1[0] - p0[0]) * dir, -(p1[1] - p0[1]) * dir);
        bt.group.position.set(wx, this._groundY(wx, wz) + 0.05 + Math.sin(t * 2.4 + bt.phase * 6) * 0.08, wz);
        bt.group.rotation.set(Math.sin(t * 1.9 + bt.phase * 5) * 0.025, yaw, Math.cos(t * 1.6) * 0.03);
      }
    }

    // 4.2. Iconic Krasnodar Hot-Air Balloons drifting high with warm burner glow!
    if (this.balloons) {
      for (const bl of this.balloons) {
        const wx = bl.px + Math.sin(t * 0.06 + bl.phase) * 42;
        const wz = bl.pz + PARK_TO_WORLD_Z + Math.cos(t * 0.05 + bl.phase) * 34;
        const wy = this._groundY(wx, wz) + bl.alt + Math.sin(t * 0.25 + bl.phase) * 4.5;
        bl.group.position.set(wx, wy, wz);
        bl.group.rotation.y = t * 0.08 + bl.phase;
        const burn = Math.sin(t * 1.4 + bl.phase * 3) > 0.35;
        bl.flame.visible = burn;
      }
    }

    // 4.25. Interactive Street Car Meets («Сходка 123»): neon pulse + visit bonus!
    if (this.carMeets) {
      for (const cm of this.carMeets) {
        const dx = x - cm.wx, dz = z - cm.wz;
        const d2 = dx * dx + dz * dz;
        if (d2 < 240 * 240) {
          // Lazily upgrade all 4 parked meet cars to photorealistic Studio High-Poly GLB Supercars!
          if (!cm.glbUpgraded && this.loadGlbCar) {
            cm.glbUpgraded = true;
            const meetIds = ['skyline', 'silvia', 'porsche', 'lambo'];
            const meetPaints = [0x16448a, 0xb81820, 0xe8a818, 0x6426a8];
            cm.cars.forEach((slotGrp, idx) => {
              this.loadGlbCar(meetIds[idx % meetIds.length], meetPaints[idx]).then(inst => {
                if (!inst?.car) return;
                // Keep only the neon underglow slab (last child) & swap in high-poly Studio GLB!
                const neonMesh = slotGrp.children[slotGrp.children.length - 1];
                while (slotGrp.children.length) slotGrp.remove(slotGrp.children[0]);
                slotGrp.add(inst.car);
                if (neonMesh) slotGrp.add(neonMesh);
              }).catch(() => {});
            });
          }
          const beatBoost = radioBeat > 0 ? radioBeat * 0.34 : 0;
          const glow = Math.min(1.0, (this.timeMode === 'day' ? 0.22 : 0.62 + 0.16 * Math.sin(t * 3.8)) + beatBoost);
          for (const nm of cm.neonMats) nm.opacity = glow;
          for (let i = 0; i < cm.spectators.length; i++) {
            const by = cm.spectators[i].userData?.baseY || 0;
            const hop = Math.max(0, Math.sin(t * 5.2 + i * 2.1)) * (0.14 + beatBoost * 0.42);
            cm.spectators[i].position.y = by + hop;
          }
        }
        if (!cm.visited && d2 < 225) {
          cm.visited = true;
          this.addMoney(1500);
          this.onChime();
          if (this.timeMode !== 'day') this.onMegaJump(cm.wx, cm.wz);
          this.onToast(`🏎 ${cm.spec.name}! +1 500 ₽ · Салют в честь заезда · Фото (P)!`);
        }
      }
    }

    // 4.5. Living Krasnodar Helicopter (circles nearby, or tracks player closely when Wanted >= 3★!)
    const h = this.heli;
    h.orbitAngle += dt * (wantedStars >= 3 ? 0.42 : 0.16);
    const orbitR = wantedStars >= 3 ? 34 : 115;
    const targetHx = x + Math.cos(h.orbitAngle) * orbitR;
    const targetHz = z + Math.sin(h.orbitAngle) * orbitR;
    h.x += (targetHx - h.x) * Math.min(1, dt * 1.4);
    h.z += (targetHz - h.z) * Math.min(1, dt * 1.4);
    const hy = this._groundY(x, z) + (wantedStars >= 3 ? 44 : 68) + Math.sin(t * 0.9) * 2.2;
    h.yaw = Math.atan2(-(targetHx - h.x), -(targetHz - h.z));
    h.group.position.set(h.x, hy, h.z);
    h.group.rotation.set(0.08, h.yaw, 0.06);
    h.mainRotor.rotation.y += dt * 22;
    h.tailRotor.rotation.x += dt * 28;
    h.strobe.visible = Math.sin(t * 8) > 0.35;
    // Sweep Police Helicopter ground searchlight pool across player's car during 2★+ chase!
    const spotActive = wantedStars >= 2 && this.timeMode !== 'day';
    if (h.groundSpot) {
      h.groundSpot.visible = spotActive;
      if (spotActive) {
        const swayX = Math.sin(t * 1.9) * 3.8;
        const swayZ = Math.cos(t * 1.5) * 3.8;
        const sx = x + swayX, sz = z + swayZ;
        h.groundSpot.position.set(sx, this._groundY(sx, sz) + 0.14, sz);
        h.groundSpotMat.opacity = this.timeMode === 'night' ? 0.52 : 0.32;
      }
    }

    // 5. Soaring Bird Flock circling gently above the player
    if (this.birds.group.visible) {
      const baseAlt = this._groundY(x, z);
      for (const b of this.birds.birds) {
        const ang = t * b.speed + b.phase;
        const bx = x + Math.cos(ang) * b.radius;
        const bz = z + Math.sin(ang) * b.radius;
        const by = baseAlt + b.alt + Math.sin(t * 1.5 + b.phase) * 2.0;
        b.group.position.set(bx, by, bz);
        b.group.rotation.y = -ang;
        const flap = Math.sin(t * 8.5 + b.phase) * 0.45;
        b.wingL.rotation.z = flap;
        b.wingR.rotation.z = -flap;
      }
    }

    // 6. 3rd-Person Playable Avatar when on foot (visible in Chase & Drone camera modes!)
    const showAvatar = onFoot && camMode !== 'hood';
    this.avatar.group.visible = showAvatar;
    if (showAvatar) {
      const gy = this._groundY(x, z) + walkJumpY;
      this.avatar.group.position.set(x, gy, z);
      this.avatar.group.rotation.y = yaw;
      const moveAmt = Math.min(1, Math.abs(speed) / 3.2);
      const stride = walkJumpY > 0.08 ? 0.45 : (moveAmt > 0.05 ? Math.sin(t * (Math.abs(speed) > 4 ? 12 : 8)) * 0.65 * moveAmt : 0);
      this.avatar.legL.rotation.x = stride;
      this.avatar.legR.rotation.x = -stride;
      this.avatar.armL.rotation.x = -stride * 0.75;
      if (walkWave) {
        this.avatar.armR.rotation.x = -2.65;
        this.avatar.armR.rotation.z = 0.25 + Math.sin(t * 14) * 0.35;
      } else {
        this.avatar.armR.rotation.x = stride * 0.75;
        this.avatar.armR.rotation.z = 0;
      }
    }

    return { airHeight: this.airHeight, jumpPitch, timeScale, airborne: this.airborne, driftZoneText };
  }

  /** Draw nearby stunt jumps (cyan ▲), speed traps (amber ◉), Golden Suns (gold ★), Pit-Stops (green +) & Drift Zones (magenta) on minimap */
  drawOnMinimap(ctx, activeX, activeZ, sc) {
    if (this.randomEvent && this.randomEvent.type === 'cache_drop') {
      const mx = (this.randomEvent.wx - activeX) * sc;
      const my = (this.randomEvent.wz - activeZ) * sc;
      const cl = Math.hypot(mx, my);
      const ux = cl > 62 ? (mx / cl) * 62 : mx;
      const uy = cl > 62 ? (my / cl) * 62 : my;
      ctx.fillStyle = '#40f2ff';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(ux, uy, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    for (const ps of this.pitStops) {
      const mx = (ps.wx - activeX) * sc;
      const my = (ps.wz - activeZ) * sc;
      if (mx * mx + my * my > 85 * 85) continue;
      ctx.fillStyle = '#28f59a';
      ctx.fillRect(mx - 3, my - 1, 6, 2);
      ctx.fillRect(mx - 1, my - 3, 2, 6);
    }
    for (const dz of this.driftZones) {
      const mx = (dz.wx - activeX) * sc;
      const my = (dz.wz - activeZ) * sc;
      if (mx * mx + my * my > 85 * 85) continue;
      ctx.fillStyle = '#ff38b8';
      ctx.beginPath(); ctx.arc(mx, my, 3.2, 0, Math.PI * 2); ctx.fill();
    }
    if (this.carMeets) {
      for (const cm of this.carMeets) {
        const mx = (cm.wx - activeX) * sc;
        const my = (cm.wz - activeZ) * sc;
        if (mx * mx + my * my > 95 * 95) continue;
        ctx.fillStyle = '#c858ff';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(mx, my - 4.2); ctx.lineTo(mx + 4.2, my); ctx.lineTo(mx, my + 4.2); ctx.lineTo(mx - 4.2, my);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
    }
    for (const r of this.ramps) {
      const mx = (r.wx - activeX) * sc;
      const my = (r.wz - activeZ) * sc;
      if (mx * mx + my * my > 75 * 75) continue;
      ctx.fillStyle = this.state.jumps[r.spec.id] ? '#58f4a2' : '#40e8ff';
      ctx.beginPath();
      ctx.moveTo(mx, my - 4); ctx.lineTo(mx + 3.5, my + 3); ctx.lineTo(mx - 3.5, my + 3);
      ctx.closePath(); ctx.fill();
    }
    for (const tr of this.traps) {
      const mx = (tr.wx - activeX) * sc;
      const my = (tr.wz - activeZ) * sc;
      if (mx * mx + my * my > 75 * 75) continue;
      ctx.fillStyle = '#ffbe42';
      ctx.beginPath(); ctx.arc(mx, my, 2.8, 0, Math.PI * 2); ctx.fill();
    }
    for (const s of this.suns) {
      if (s.collected) continue;
      const mx = (s.wx - activeX) * sc;
      const my = (s.wz - activeZ) * sc;
      if (mx * mx + my * my > 85 * 85) continue;
      ctx.fillStyle = '#ffe55c';
      ctx.strokeStyle = '#ff8a00';
      ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.arc(mx, my, 3.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  }

  getNearestUncollectedSun(x, z) {
    let best = null, bestD = Infinity;
    for (const s of this.suns) {
      if (s.collected) continue;
      const d = Math.hypot(s.wx - x, s.wz - z);
      if (d < bestD) { bestD = d; best = { wx: s.wx, wz: s.wz, dist: d, name: s.spec.name }; }
    }
    return best;
  }

  getNearestUncompletedJump(x, z) {
    let best = null, bestD = Infinity;
    for (const j of STUNT_JUMPS) {
      if (this.state.jumps[j.id]) continue;
      const wx = j.px, wz = j.pz + PARK_TO_WORLD_Z;
      const d = Math.hypot(wx - x, wz - z);
      if (d < bestD) { bestD = d; best = { wx, wz, dist: d, name: j.name }; }
    }
    return best;
  }

  getNearestUncompletedTrap(x, z) {
    let best = null, bestD = Infinity;
    for (const t of SPEED_TRAPS) {
      if (this.state.traps[t.id]) continue;
      const wx = t.px, wz = t.pz + PARK_TO_WORLD_Z;
      const d = Math.hypot(wx - x, wz - z);
      if (d < bestD) { bestD = d; best = { wx, wz, dist: d, name: `${t.name} (${t.targetKmh} км/ч)` }; }
    }
    return best;
  }

  getNearestUncompletedDriftZone(x, z) {
    let best = null, bestD = Infinity;
    for (const dz of DRIFT_ZONES) {
      if (this.state.driftZones[dz.id]) continue;
      const wx = dz.px, wz = dz.pz + PARK_TO_WORLD_Z;
      const d = Math.hypot(wx - x, wz - z);
      if (d < bestD) { bestD = d; best = { wx, wz, dist: d, name: dz.name }; }
    }
    return best;
  }
}
