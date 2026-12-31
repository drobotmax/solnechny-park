import * as THREE from './vendor/three-bundle.js';
import { PARK_TO_WORLD_Z } from './elevation.js?v=221';

const STORAGE_KEY = 'krasnodar3d_career_v1';

/** Road-accessible Krasnodar pickup/dropoff hubs (park coordinates -> converted via +PARK_TO_WORLD_Z) */
export const MISSION_HUBS = [
  { id: 'kubanskaya',   name: 'Ставропольская / Кубанская', px: -476.5,  pz: -549.8 },
  { id: 'bulgaria',     name: 'к/т «Болгария» (южн.)',      px: -1374.0, pz: -1012.0 },
  { id: 'kubsu',        name: 'КубГУ · Ставропольская',     px: -1835.0, pz: -1295.0 },
  { id: 'market',       name: 'Восточный рынок · Стасова',  px: -957.5,  pz: -1332.7 },
  { id: 'vishnyaki',    name: 'Вишняковский рынок',         px: -4329.0, pz: -1498.5 },
  { id: 'krasnodar1',   name: 'Вокзал Краснодар-1',         px: -5175.0, pz: -1292.0 },
  { id: 'cathedral',    name: 'Свято-Екатерининский собор', px: -6345.0, pz: -1525.0 },
  { id: 'pushkin',      name: 'Пушкинская пл. · Екатерина II', px: -6360.0, pz: -985.0 },
  { id: 'kissing_br',   name: 'Мост Поцелуев · Набережная', px: -7030.0, pz: -1485.0 },
  { id: 'krasnaya_s',   name: 'ул. Красная · Центр',        px: -6518.0, pz: -1832.0 },
  { id: 'teatralnaya',  name: 'Театральная площадь',        px: -6185.0, pz: -3102.0 },
  { id: 'galereya',     name: 'ТРК «Галерея Краснодар»',    px: -6468.0, pz: -3668.0 },
  { id: 'circus',       name: 'Краснодарский цирк',         px: -6218.0, pz: -3648.0 },
  { id: 'arch',         name: 'Триумфальная арка · Красная',px: -5984.0, pz: -4250.0 },
  { id: 'avrora',       name: 'Кинотеатр «Аврора»',         px: -5908.0, pz: -4620.0 },
  { id: 'severnaya',    name: 'ул. Северная · Мосты',       px: -4420.0, pz: -3238.0 },
  { id: 'chistyakov',   name: 'Чистяковская роща',          px: -4118.0, pz: -4648.0 },
  { id: 'galitsky',     name: 'Парк Галицкого · Стадион',   px: -1820.0, pz: -3975.0 },
  { id: 'japan',        name: 'Японский сад',               px: -1404.0, pz: -4012.0 },
  { id: 'chekistov',    name: 'ЮМР · Проспект Чекистов',    px: -10525.0, pz: -2957.9 },
  { id: 'yumr_church',  name: 'Храм Рождества Христова',    px: -10736.0, pz: -2421.6 },
  { id: 'sbs_mall',     name: 'СБС Мегамолл · Уральская',   px: -13.5,   pz: -2499.5 },
  { id: 'galaktika',    name: 'ТРК «Галактика» · Уральская',px: 697.8,   pz: -2930.8 },
  { id: 'kmr_ural',     name: 'КМР · ул. Уральская',        px: 1983.8,  pz: -3289.0 },
  { id: 'fmr_atar',     name: 'ФМР · ул. Атарбекова',       px: -7175.9, pz: -5727.5 },
  { id: 'fmr_dzerzh',   name: 'ул. Дзержинского · Север',   px: -6439.1, pz: -6813.8 },
  { id: 'gmr_blagoeva', name: 'ГМР (Гидрострой) · Благоева',px: 2175.9,  pz: 693.1 },
  { id: 'gmr_machugi',  name: 'Пашковский · ул. Мачуги',    px: 1071.2,  pz: -565.0 },
  { id: 'kras_plosh',   name: 'ТРК «Красная Площадь»',      px: -5758.1, pz: -10343.5 },
  { id: 'panorama',     name: 'ЖК Панорама · 40 лет Победы',px: -1657.2, pz: -5360.6 },
  { id: 'gubernsky',    name: 'ЖК Губернский · Черкасская', px: -1208.2, pz: -6492.0 },
  { id: 'oz_mall',      name: 'OZ Молл · М-4 «Дон»',        px: 5145.4,  pz: -719.5 },
  { id: 'basket_hall',  name: 'Баскет-Холл · Город Спорта', px: -5576.9, pz: -11298.0 },
  { id: 'nemetskaya',   name: 'ЖК Немецкая деревня',        px: -11304.7, pz: -7646.2 },
  { id: 'airport_krr',  name: 'Аэропорт Краснодар (KRR)',   px: 6627.3,  pz: -2965.7 },
  { id: 'mega_adygeya', name: 'МЕГА Адыгея-Кубань',         px: -9564.3, pz: -541.2 },
  { id: 'samolet',      name: 'ЖК «Самолёт» · Запад',       px: -12760.3, pz: -5588.3 },
  { id: 'rossiyskaya',  name: 'ул. Российская · Север',     px: -2618.5, pz: -8598.2 },
  { id: 'kras_sea',     name: 'Кубанское море · Дамба',     px: 4694.4,  pz: 1246.2 },
  { id: 'goryachy_kl',  name: 'Горячий Ключ · Ворота Кавказа', px: 6421.8, pz: 41273.7 },
  { id: 'novorossiysk', name: 'Новороссийск · Набережная',  px: -100006.7, pz: 32014.3 },
  { id: 'gelendzhik',   name: 'Геленджик · Бухта Ривьера',  px: -76930.9,  pz: 49455.0 },
  { id: 'anapa_beach',  name: 'Анапа · Золотой пляж',       px: -137194.9, pz: 12497.3 },
  { id: 'timashevsk',   name: 'г. Тимашёвск · Центр 123',   px: -8530.2,   pz: -67361.6 },
  { id: 'slavyansk',    name: 'г. Славянск-на-Кубани',      px: -73118.2,  pz: -27371.8 },
  { id: 'korenovsk',    name: 'г. Кореновск · М-4 «Дон»',   px: 31031.6,   pz: -50591.4 },
  { id: 'ust_labinsk',  name: 'г. Усть-Лабинск · Центр',    px: 49918.6,   pz: -22602.7 },
];

const ORDER_FLAVORS = [
  { kind: 'Такси Бизнес',        tag: 'ТАКСИ',       mult: 1.0, lines: ['Пассажир опаздывает на встречу', 'Поездка по комфорту', 'Успеть до начала сеанса', 'Трансфер по городу'] },
  { kind: 'Экспресс-доставка',   tag: 'ДОСТАВКА',    mult: 1.0, lines: ['Горячий заказ, вези аккуратно', 'Срочные документы в офис', 'Букет цветов к подъезду', 'Посылка без задержек'] },
  { kind: 'VIP Экспорт-перегон', tag: 'ЭКСПОРТ VIP', mult: 2.1, lines: ['Доставь суперкар без единой царапины!', 'Срочный VIP-перегон коллекционного авто', 'Премиум-клиент платит x2 за чистую езду'] },
  { kind: 'Курортный VIP-трансфер', tag: 'РИВЬЕРА VIP', mult: 1.8, lines: ['VIP-гость едет на вечерний променад', 'Бизнес-класс с ветерком без пробок', 'Премиум-трансфер по Краснодару и краю'] },
];

const RANKS = [
  { min: 0,      title: 'Новичок' },
  { min: 2500,   title: 'Знаток ЧМР' },
  { min: 7000,   title: 'Профи Ставропольской' },
  { min: 15000,  title: 'Ас Краснодара' },
  { min: 30000,  title: 'Легенда 1:1' },
  { min: 60000,  title: 'Король Кубани 123' },
  { min: 120000, title: 'Легенда Краснодара VI' },
];

function loadCareer() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        money: Number(parsed.money) || 0,
        completed: Number(parsed.completed) || 0,
        streak: Number(parsed.streak) || 0,
        bestStreak: Number(parsed.bestStreak) || 0,
      };
    }
  } catch {}
  return { money: 0, completed: 0, streak: 0, bestStreak: 0 };
}

function saveCareer(c) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(c)); } catch {}
}

export function getRankProgress(money) {
  let cur = RANKS[0], next = RANKS[1] || null;
  for (let i = 0; i < RANKS.length; i++) {
    if (money >= RANKS[i].min) { cur = RANKS[i]; next = RANKS[i + 1] || null; }
  }
  if (!next) return { pct: 100, nextTitle: null };
  const pct = Math.max(0, Math.min(100, Math.round(((money - cur.min) / (next.min - cur.min)) * 100)));
  return { pct, nextTitle: next.title };
}

export function getRankTitle(money) {
  let title = RANKS[0].title;
  for (const r of RANKS) {
    if (money >= r.min) title = r.title;
  }
  return title;
}

/**
 * Krasnodar Taxi & Express Delivery Mission Manager (Step 3):
 * - Chains real road-snapped A* GPS orders across 14 iconic Krasnodar hubs
 * - Live countdown timer, clean-driving bonus (0 crashes), speed bonus & streak multiplier
 * - 3D glowing checkpoint zone ring + floating animated marker
 * - Persistent localStorage career progression
 */
export class MissionManager {
  constructor(parent, elevation, gpsNav, { onToast, onChime, onStateChange } = {}) {
    this.parent = parent;
    this.elevation = elevation;
    this.gpsNav = gpsNav;
    this.onToast = onToast || (() => {});
    this.onChime = onChime || (() => {});
    this.onStateChange = onStateChange || (() => {});

    this.career = loadCareer();
    this.active = null; // { kind, tag, flavor, phase: 'pickup'|'deliver', pickup, dest, timeLeft, timeTotal, baseFare, crashes, distM }
    this.lastHubId = null;

    // 3D glowing checkpoint ring + rotating floating diamond marker
    this.zoneGroup = new THREE.Group();
    this.zoneGroup.visible = false;
    this.ringMat = new THREE.MeshBasicMaterial({
      color: 0xffc83d, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false,
    });
    this.ringMesh = new THREE.Mesh(new THREE.RingGeometry(4.2, 5.4, 32), this.ringMat);
    this.ringMesh.rotation.x = -Math.PI / 2;
    this.ringMesh.position.y = 0.28;
    this.zoneGroup.add(this.ringMesh);

    this.diamondMat = new THREE.MeshBasicMaterial({
      color: 0xffe484, transparent: true, opacity: 0.92,
    });
    this.diamondMesh = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), this.diamondMat);
    this.diamondMesh.position.y = 5.4;
    this.zoneGroup.add(this.diamondMesh);

    // Tall translucent sky beacon so the pickup/dropoff is visible down the avenue!
    this.beamMat = new THREE.MeshBasicMaterial({
      color: 0xffc83d, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 2.2, 48, 12, 1, true), this.beamMat);
    beam.position.y = 24;
    this.zoneGroup.add(beam);

    // 3D Animated Waving VIP Passenger Avatar standing beside the pickup ring!
    this.passenger = new THREE.Group();
    this.passenger.position.set(2.4, 0, 0);
    const suitMat = new THREE.MeshStandardMaterial({ color: 0x1b273c, roughness: 0.55 });
    const tieMat = new THREE.MeshStandardMaterial({ color: 0xe6363c, roughness: 0.5 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xedb99c, roughness: 0.6 });
    const legs = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.78, 0.24), suitMat);
    legs.position.y = 0.39; this.passenger.add(legs);
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.66, 0.26), suitMat);
    torso.position.y = 1.11; this.passenger.add(torso);
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.04), tieMat);
    tie.position.set(0, 1.14, 0.14); this.passenger.add(tie);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), skinMat);
    head.position.y = 1.62; this.passenger.add(head);
    this.waveArm = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.54, 0.13), suitMat);
    this.waveArm.position.set(0.30, 1.48, 0);
    this.passenger.add(this.waveArm);
    const brief = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.32, 0.42), new THREE.MeshStandardMaterial({ color: 0x6b3e1e, roughness: 0.5 }));
    brief.position.set(-0.30, 0.72, 0); this.passenger.add(brief);
    this.zoneGroup.add(this.passenger);

    parent.add(this.zoneGroup);
  }

  setElevation(elevation) {
    this.elevation = elevation;
  }

  _hubWorld(hub) {
    return { wx: hub.px, wz: hub.pz + PARK_TO_WORLD_Z };
  }

  _placeZone(hub, isPickup) {
    const { wx, wz } = this._hubWorld(hub);
    const gy = this.elevation ? this.elevation.heightWorld(wx, wz) : 0;
    this.zoneGroup.position.set(wx, gy, wz);
    this.ringMat.color.setHex(isPickup ? 0xffbe3b : 0x26f0a8);
    this.diamondMat.color.setHex(isPickup ? 0xffe68a : 0x8effd4);
    if (this.beamMat) this.beamMat.color.setHex(isPickup ? 0xffbe3b : 0x26f0a8);
    if (this.passenger) this.passenger.visible = isPickup;
    this.zoneGroup.visible = true;
  }

  /** Start a new taxi or delivery mission anchored cleanly near the player's current position */
  startNewOrder(playerX, playerZ) {
    if (!this.gpsNav || !this.gpsNav.ready) {
      this.onToast('Дорожный граф ещё загружается…');
      return null;
    }

    const withDist = MISSION_HUBS.map(h => {
      const { wx, wz } = this._hubWorld(h);
      return { hub: h, wx, wz, d: Math.hypot(wx - playerX, wz - playerZ) };
    }).sort((a, b) => a.d - b.d);

    // If close to a hub (<360m), pick up right away; otherwise set nearest hub as quick pickup first
    const nearest = withDist[0];
    const instantPickup = nearest.d < 360;
    const pickupHub = nearest.hub;

    // Pick a fun destination 1.1 km .. 5.2 km away (different from pickup & last destination)
    const destCandidates = withDist.filter(
      item => item.hub.id !== pickupHub.id && item.hub.id !== this.lastHubId && item.d >= 900 && item.d <= 5400
    );
    const pool = destCandidates.length ? destCandidates : withDist.filter(item => item.hub.id !== pickupHub.id);
    const destItem = pool[Math.floor(Math.random() * Math.min(pool.length, 6))];
    const destHub = destItem.hub;
    this.lastHubId = destHub.id;

    const fl = ORDER_FLAVORS[Math.floor(Math.random() * ORDER_FLAVORS.length)];
    const line = fl.lines[Math.floor(Math.random() * fl.lines.length)];

    const targetHub = instantPickup ? destHub : pickupHub;
    const targetW = this._hubWorld(targetHub);
    const rt = this.gpsNav.setRoute(playerX, playerZ, targetW.wx, targetW.wz, targetHub.name);
    const routeDist = rt ? rt.totalDist : Math.hypot(targetW.wx - playerX, targetW.wz - playerZ);

    // Calculate realistic fun timer (~19 m/s average + 26s city-traffic buffer)
    const totalSec = Math.max(45, Math.round(routeDist / 19.5) + 26);
    const baseFare = Math.round(((350 + routeDist * 0.24) * (fl.mult || 1.0)) / 10) * 10;

    this.active = {
      kind: fl.kind,
      tag: fl.tag,
      flavor: line,
      phase: instantPickup ? 'deliver' : 'pickup',
      pickup: pickupHub,
      dest: destHub,
      timeLeft: totalSec,
      timeTotal: totalSec,
      baseFare,
      crashes: 0,
      distM: Math.round(routeDist),
    };

    this._placeZone(targetHub, !instantPickup);
    this.onToast(
      instantPickup
        ? `${fl.tag}: вези в «${destHub.name}» (${(routeDist / 1000).toFixed(1)} км · ${baseFare} ₽)`
        : `${fl.tag}: забери клиента у «${pickupHub.name}»`
    );
    this.onStateChange(this.getSnapshot());
    return this.active;
  }

  cancelOrder() {
    if (!this.active) return;
    this.active = null;
    this.zoneGroup.visible = false;
    this.gpsNav.clearRoute();
    this.career.streak = 0;
    saveCareer(this.career);
    this.onToast('Заказ отменён');
    this.onStateChange(this.getSnapshot());
  }

  /** Called from app.js when Ferrari bumps into another car/tram during an active order */
  onVehicleCrash(impact = 0.5) {
    if (!this.active || impact < 0.16) return;
    this.active.crashes++;
    this.onToast(`ДТП во время заказа! (-100 ₽, аккуратнее)`);
    this.onStateChange(this.getSnapshot());
  }

  update(dt, t, playerX, playerZ) {
    if (!this.active) return;

    // Animate 3D zone ring, floating diamond & waving VIP passenger!
    const pulse = 1.0 + Math.sin(t * 4.5) * 0.12;
    this.ringMesh.scale.set(pulse, pulse, 1);
    this.diamondMesh.rotation.y = t * 2.2;
    this.diamondMesh.position.y = 5.2 + Math.sin(t * 3.4) * 0.65;
    if (this.passenger && this.passenger.visible) {
      this.passenger.rotation.y = Math.atan2(playerX - this.zoneGroup.position.x, playerZ - this.zoneGroup.position.z);
      this.waveArm.rotation.z = 2.45 + Math.sin(t * 8.5) * 0.45;
    }

    this.active.timeLeft = Math.max(0, this.active.timeLeft - dt);
    if (this.active.timeLeft <= 0) {
      this.active = null;
      this.zoneGroup.visible = false;
      this.gpsNav.clearRoute();
      this.career.streak = 0;
      saveCareer(this.career);
      this.onToast('Время заказа вышло! Нажми G для нового заказа');
      this.onStateChange(this.getSnapshot());
      return;
    }

    const curHub = this.active.phase === 'pickup' ? this.active.pickup : this.active.dest;
    const { wx, wz } = this._hubWorld(curHub);
    const d = Math.hypot(wx - playerX, wz - playerZ);

    if (d < 28) {
      if (this.active.phase === 'pickup') {
        // Transition to delivery phase!
        this.active.phase = 'deliver';
        const destW = this._hubWorld(this.active.dest);
        const rt = this.gpsNav.setRoute(playerX, playerZ, destW.wx, destW.wz, this.active.dest.name);
        const distM = rt ? rt.totalDist : Math.hypot(destW.wx - playerX, destW.wz - playerZ);
        const extraSec = Math.max(45, Math.round(distM / 19.5) + 26);
        this.active.timeLeft = extraSec;
        this.active.timeTotal = extraSec;
        this.active.distM = Math.round(distM);
        this.active.baseFare = Math.round((420 + distM * 0.26) / 10) * 10;
        this._placeZone(this.active.dest, false);
        this.onChime();
        this.onToast(`Клиент на борту! Едем в «${this.active.dest.name}» (${(distM / 1000).toFixed(1)} км)`);
        this.onStateChange(this.getSnapshot());
      } else {
        // Order Completed! Calculate payout with speed bonus, clean-drive bonus & streak multiplier
        const speedBonus = Math.round(this.active.timeLeft * 12);
        const cleanBonus = this.active.crashes === 0 ? 250 : 0;
        const crashPenalty = Math.min(this.active.baseFare * 0.5, this.active.crashes * 100);
        this.career.streak++;
        this.career.bestStreak = Math.max(this.career.bestStreak, this.career.streak);
        const mult = Math.min(2.0, 1.0 + (this.career.streak - 1) * 0.25);
        const payout = Math.max(150, Math.round(((this.active.baseFare + speedBonus + cleanBonus - crashPenalty) * mult) / 10) * 10);

        this.career.money += payout;
        this.career.completed++;
        saveCareer(this.career);

        const doneName = this.active.dest.name;
        this.active = null;
        this.zoneGroup.visible = false;
        this.gpsNav.clearRoute();
        this.onChime();
        this.onToast(`Заказ выполнен: «${doneName}» · +${payout.toLocaleString('ru-RU')} ₽ (серия x${mult.toFixed(2)})!`);
        this.onStateChange(this.getSnapshot());
      }
    }
  }

  addMoney(delta) {
    const prevRank = getRankTitle(this.career.money);
    this.career.money = Math.max(0, Math.round(this.career.money + delta));
    saveCareer(this.career);
    if (Math.abs(delta) >= 10 && typeof document !== 'undefined') {
      const pop = document.createElement('div');
      pop.className = 'cash-float-pop' + (delta < 0 ? ' neg' : '');
      pop.textContent = `${delta > 0 ? '+' : ''}${Math.round(delta).toLocaleString('ru-RU')} ₽`;
      document.body.appendChild(pop);
      setTimeout(() => pop.remove(), 1450);
    }
    const nextRank = getRankTitle(this.career.money);
    if (delta > 0 && nextRank !== prevRank) {
      this.onChime();
      this.onToast(`⭐ НОВЫЙ РАНГ КАРЬЕРЫ: «${nextRank}»!`);
    }
    this.onStateChange(this.getSnapshot());
  }

  getSnapshot() {
    return {
      career: { ...this.career, rank: getRankTitle(this.career.money), rankPct: getRankProgress(this.career.money).pct },
      active: this.active ? {
        ...this.active,
        targetName: this.active.phase === 'pickup' ? this.active.pickup.name : this.active.dest.name,
        targetWorld: this._hubWorld(this.active.phase === 'pickup' ? this.active.pickup : this.active.dest),
      } : null,
    };
  }
}
