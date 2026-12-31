import * as THREE from './vendor/three-bundle.js';
import { PARK_TO_WORLD_Z } from './elevation.js?v=221';

/**
 * Krasnodar Street Racing & Time-Trial Checkpoints (?v=221):
 * - 4 real road-snapped Krasnodar street circuits routed along the real A* OSM road graph!
 * - Giant glowing 3D holographic checkpoint arch gates + vertical sky-beam beacons
 * - 3-2-1-GO start countdown, live stopwatch, Gold/Silver/Bronze medals & Garage ruble payouts!
 */

const RACE_KEY = 'krasnodar3d_races_v1';
const GHOST_KEY = 'krasnodar3d_ghosts_v1';

function loadGhosts() {
  try {
    const raw = localStorage.getItem(GHOST_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return {};
}
function saveGhosts(g) {
  try { localStorage.setItem(GHOST_KEY, JSON.stringify(g)); } catch {}
}

function buildGhostSupercarMesh() {
  const g = new THREE.Group();
  const holoMat = new THREE.MeshBasicMaterial({
    color: 0x3ef4ff,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const wireMat = new THREE.MeshBasicMaterial({
    color: 0x8efaff,
    wireframe: true,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const bodyGeo = new THREE.BoxGeometry(1.94, 0.62, 4.45);
  const body = new THREE.Mesh(bodyGeo, holoMat);
  body.position.y = 0.56;
  const bodyWire = new THREE.Mesh(bodyGeo, wireMat);
  bodyWire.position.y = 0.56;
  const cabGeo = new THREE.BoxGeometry(1.52, 0.48, 2.05);
  const cab = new THREE.Mesh(cabGeo, holoMat);
  cab.position.set(0, 1.04, 0.12);
  const cabWire = new THREE.Mesh(cabGeo, wireMat);
  cabWire.position.set(0, 1.04, 0.12);
  const tail = new THREE.Mesh(
    new THREE.BoxGeometry(1.74, 0.12, 0.14),
    new THREE.MeshBasicMaterial({ color: 0xff3b6e, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending })
  );
  tail.position.set(0, 0.66, 2.24);
  const beacon = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.32, 0),
    new THREE.MeshBasicMaterial({ color: 0x3ef4ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending })
  );
  beacon.position.set(0, 1.95, 0);
  g.add(body, bodyWire, cab, cabWire, tail, beacon);
  g.userData.beacon = beacon;
  return g;
}

export const STREET_RACES = [
  {
    id: 'krasnaya_sprint',
    name: 'Прострел по Красной',
    sub: 'Пушкинская пл. → Театральная → Цирк → Арка → Аврора',
    timeOfDay: 'night',
    goldSec: 115,
    silverSec: 145,
    bronzeSec: 185,
    reward: 3500,
    waypoints: [
      { px: -6360, pz: -1025 },
      { px: -6185, pz: -3102 },
      { px: -6218, pz: -3648 },
      { px: -5984, pz: -4250 },
      { px: -5908, pz: -4620 },
    ],
  },
  {
    id: 'stavropolskaya_run',
    name: 'Ставропольский экспресс',
    sub: 'Табрис ЧМР → к/т Болгария → КубГУ → Вишняки',
    timeOfDay: 'sunset',
    goldSec: 120,
    silverSec: 155,
    bronzeSec: 195,
    reward: 3500,
    waypoints: [
      { px:  -476, pz:  -550 },
      { px: -1374, pz: -1012 },
      { px: -1835, pz: -1295 },
      { px: -4329, pz: -1498 },
    ],
  },
  {
    id: 'north_galitsky',
    name: 'Северное кольцо Галицкого',
    sub: 'Чистяковская роща → Северные мосты → Парк Галицкого',
    timeOfDay: 'day',
    goldSec: 105,
    silverSec: 135,
    bronzeSec: 175,
    reward: 3000,
    waypoints: [
      { px: -4210, pz: -4640 },
      { px: -4420, pz: -3238 },
      { px: -1820, pz: -3975 },
    ],
  },
  {
    id: 'grand_krasnodar',
    name: 'Гран-при «Большой Краснодар»',
    sub: 'ЧМР → Краснодар-1 → Красная → Северные мосты → Парк Галицкого',
    timeOfDay: 'sunset',
    goldSec: 235,
    silverSec: 295,
    bronzeSec: 360,
    reward: 7500,
    waypoints: [
      { px:  -476, pz:  -550 },
      { px: -5175, pz: -1292 },
      { px: -6185, pz: -3102 },
      { px: -4420, pz: -3238 },
      { px: -1820, pz: -3975 },
    ],
  },
  {
    id: 'fmr_night_run',
    name: 'Ночной ФМР → Красная',
    sub: 'ул. Дзержинского → ФМР Атарбекова → Аврора → Триумфальная арка',
    timeOfDay: 'night',
    goldSec: 118,
    silverSec: 150,
    bronzeSec: 195,
    reward: 4500,
    waypoints: [
      { px: -6439, pz: -6814 },
      { px: -7176, pz: -5727 },
      { px: -5908, pz: -4620 },
      { px: -5984, pz: -4250 },
    ],
  },
  {
    id: 'trans_krasnodar',
    name: 'Транс-Краснодар (СБС → ЮМР)',
    sub: '13 км через весь город: СБС Мегамолл → Северная → Центр → Проспект Чекистов',
    timeOfDay: 'sunset',
    goldSec: 340,
    silverSec: 420,
    bronzeSec: 520,
    reward: 12000,
    waypoints: [
      { px:   -14, pz: -2500 },
      { px: -4420, pz: -3238 },
      { px: -6476, pz: -3704 },
      { px: -8046, pz: -2148 },
      { px: -10525, pz: -2958 },
    ],
  },
  {
    id: 'krasnodar_cannonball',
    name: 'Кэннонбол 123 (OZ Молл → Немецкая деревня)',
    sub: '22+ км через весь Большой Краснодар: М-4 Дон → Ставропольская → Центр → ФМР → Европея!',
    timeOfDay: 'sunset',
    goldSec: 520,
    silverSec: 640,
    bronzeSec: 780,
    reward: 25000,
    waypoints: [
      { px:  5145, pz:  -720 },
      { px:  1071, pz:  -565 },
      { px: -4420, pz: -3238 },
      { px: -7176, pz: -5727 },
      { px: -11305, pz: -7646 },
    ],
  },
  {
    id: 'airport_krr_express',
    name: 'Аэроэкспресс (Аэропорт KRR → ул. Красная)',
    sub: '16 км VIP-трансфер на предельной скорости: Пашковский KRR → Уральская → Северная → Центр!',
    timeOfDay: 'night',
    goldSec: 360,
    silverSec: 450,
    bronzeSec: 560,
    reward: 18000,
    waypoints: [
      { px:  6627, pz: -2966 },
      { px:  1984, pz: -3289 },
      { px: -1820, pz: -3975 },
      { px: -4420, pz: -3238 },
      { px: -6185, pz: -3102 },
    ],
  },
  {
    id: 'mega_adygeya_run',
    name: 'Южный мост (МЕГА Адыгея → Парк Галицкого)',
    sub: '14 км через Яблоновский мост и центр Краснодара до стадиона «Краснодар»!',
    timeOfDay: 'day',
    goldSec: 320,
    silverSec: 400,
    bronzeSec: 500,
    reward: 15000,
    waypoints: [
      { px: -9564, pz:  -541 },
      { px: -7439, pz:   350 },
      { px: -6360, pz:  -962 },
      { px: -4420, pz: -3238 },
      { px: -1820, pz: -3975 },
    ],
  },
  {
    id: 'coast_to_coast_37km',
    name: 'Транс-Агломерация 123 (Елизаветинская → Хутор Ленина)',
    sub: '37 км через ВСЮ агломерацию 720 км²: Запад → Центр → Ставропольская → OZ Молл → Восток!',
    timeOfDay: 'sunset',
    goldSec: 840,
    silverSec: 1020,
    bronzeSec: 1250,
    reward: 40000,
    waypoints: [
      { px: -15703, pz: -3092 },
      { px:  -6185, pz: -3102 },
      { px:  -1835, pz: -1295 },
      { px:   5145, pz:  -720 },
      { px:  14181, pz: -1729 },
    ],
  },
  {
    id: 'north_south_meridian',
    name: 'Меридиан Краснодара (п. Берёзовый → Центр → п. Энем)',
    sub: '26 км с крайнего Севера на крайний Юг через Красную и Яблоновский мост!',
    timeOfDay: 'day',
    goldSec: 600,
    silverSec: 740,
    bronzeSec: 920,
    reward: 30000,
    waypoints: [
      { px: -5983, pz: -13146 },
      { px: -5758, pz: -10343 },
      { px: -6185, pz:  -3102 },
      { px: -7439, pz:    350 },
      { px: -8557, pz:   5165 },
    ],
  },
  {
    id: 'grand_tour_kuban_45km',
    name: 'Гран-Тур Кубань 123 (Афипский → Центр → ст. Динская)',
    sub: '45+ км мега-марафон через весь мегаполис 1 250 км²: ЮЗ А-146 → Яблоновский → Центр → М-4 → Динская!',
    timeOfDay: 'sunset',
    goldSec: 1020,
    silverSec: 1260,
    bronzeSec: 1520,
    reward: 65000,
    waypoints: [
      { px: -13254, pz:   4202 },
      { px:  -7439, pz:    350 },
      { px:  -6185, pz:  -3102 },
      { px:   6635, pz: -11399 },
      { px:  14453, pz: -22855 },
    ],
  },
  {
    id: 'kuban_express_60km',
    name: 'Кубанский Экспресс 60 км (Северская → Центр → Пластуновская)',
    sub: '58+ км рекордный марафон через весь край 1 750 км²: ЮЗ А-146 → Яблоновский → Красная → М-4 → Пластуновская!',
    timeOfDay: 'day',
    goldSec: 1280,
    silverSec: 1560,
    bronzeSec: 1900,
    reward: 85000,
    waypoints: [
      { px: -17549, pz:   7747 },
      { px:  -7439, pz:    350 },
      { px:  -6185, pz:  -3102 },
      { px:  14453, pz: -22855 },
      { px:  20972, pz: -21444 },
    ],
  },
  {
    id: 'great_kuban_73km',
    name: 'Великий Кубанский Путь 73 км (Северская → Центр → Усть-Лабинск)',
    sub: '73+ км легендарный автопробег через 2 550 км² Краснодарского края: А-146 → Яблоновский → Центр → Усть-Лабинск!',
    timeOfDay: 'sunset',
    goldSec: 1620,
    silverSec: 1980,
    bronzeSec: 2400,
    reward: 120000,
    waypoints: [
      { px: -28102, pz:   4915 },
      { px:  -7439, pz:    350 },
      { px:  -6185, pz:  -3102 },
      { px:   6627, pz:  -2966 },
      { px:  31002, pz: -12075 },
    ],
  },
  {
    id: 'm4_don_adygeysk',
    name: 'М-4 «Дон» Юг: Краснодар → Адыгейск (25 км)',
    sub: 'Скоростной прострел через дамбу Кубанского моря и Тлюстенхабль прямо в центр г. Адыгейска!',
    timeOfDay: 'sunset',
    goldSec: 540,
    silverSec: 690,
    bronzeSec: 860,
    reward: 45000,
    waypoints: [
      { px: -2531, pz:   306 },
      { px:  4085, pz:  5935 },
      { px: 10597, pz: 13904 },
    ],
  },
  {
    id: 'trans_kuban_126km',
    name: 'Транс-Кубань 126 км (Ильский → Краснодар → Усть-Лабинск)',
    sub: 'Абсолютный марафон через 4 930 км² края (100 км от края до края!): Ильский → А-146 → Центр → Р-251 → Усть-Лабинск!',
    timeOfDay: 'sunset',
    goldSec: 2700,
    silverSec: 3300,
    bronzeSec: 4000,
    reward: 250000,
    waypoints: [
      { px: -38732, pz:  17830 },
      { px:  -7439, pz:    350 },
      { px:  -6185, pz:  -3102 },
      { px:   6627, pz:  -2966 },
      { px:  49919, pz: -22603 },
    ],
  },
  {
    id: 'm4_goryachy_klyuch_55km',
    name: 'М-4 «Дон» к Чёрному морю 55 км (Краснодар → Горячий Ключ)',
    sub: 'Легендарный прострел по трассе М-4 «Дон» через Адыгейск и Саратовскую к предгорьям Кавказа!',
    timeOfDay: 'sunset',
    goldSec: 1180,
    silverSec: 1460,
    bronzeSec: 1820,
    reward: 110000,
    waypoints: [
      { px:  -2531, pz:    306 },
      { px:  10597, pz:  13904 },
      { px:  12691, pz:  31164 },
      { px:   6422, pz:  41274 },
    ],
  },
  {
    id: 'm4_autobahn_111km',
    name: 'Автобан М-4 «Дон» 111 км (Кореновск → Краснодар → Горячий Ключ)',
    sub: 'Сквозной 111-километровый север-юг марафон через 10 070 км² края от Кореновска до ворот Кавказа!',
    timeOfDay: 'sunset',
    goldSec: 2400,
    silverSec: 2950,
    bronzeSec: 3600,
    reward: 220000,
    waypoints: [
      { px:  31032, pz: -50591 },
      { px:  14453, pz: -22855 },
      { px:   5150, pz:   -700 },
      { px:  10597, pz:  13904 },
      { px:   6422, pz:  41274 },
    ],
  },
  {
    id: 'mega_kuban_161km',
    name: 'Мега-Кубань 161 км (Абинск → Краснодар → Усть-Лабинск)',
    sub: 'Абсолютный 161-километровый кросс через 15 570 км² края от Абинска через Краснодар до центра Усть-Лабинска!',
    timeOfDay: 'sunset',
    goldSec: 3400,
    silverSec: 4200,
    bronzeSec: 5100,
    reward: 350000,
    waypoints: [
      { px: -70435, pz:  15624 },
      { px: -38732, pz:  17830 },
      { px:  -6185, pz:  -3102 },
      { px:   6627, pz:  -2966 },
      { px:  49919, pz: -22603 },
    ],
  },
  {
    id: 'krasnodar_black_sea_155km',
    name: '🌊 Краснодар → Чёрное море 155 км (Новороссийск)',
    sub: 'Легендарный 155-километровый Гран-Тур от ул. Кубанской через Абинск и Крымск к Цемесской бухте Чёрного моря!',
    timeOfDay: 'sunset',
    goldSec: 3200,
    silverSec: 3950,
    bronzeSec: 4800,
    reward: 500000,
    waypoints: [
      { px:   -2531, pz:   306 },
      { px:  -38732, pz: 17830 },
      { px:  -70435, pz: 15624 },
      { px:  -83707, pz:  8652 },
      { px: -100217, pz: 31953 },
    ],
  },
  {
    id: 'black_sea_riviera_38km',
    name: '🌴 Черноморский серпантин 38 км (Новороссийск → Геленджик)',
    sub: 'Живописная прибрежная гонка вдоль Чёрного моря через Кабардинку в Геленджикскую бухту!',
    timeOfDay: 'sunset',
    goldSec: 840,
    silverSec: 1060,
    bronzeSec: 1320,
    reward: 150000,
    waypoints: [
      { px: -100007, pz: 32014 },
      { px:  -88140, pz: 39331 },
      { px:  -76931, pz: 49455 },
    ],
  },
  {
    id: 'black_sea_golden_triangle_116km',
    name: '🏖 Золотой треугольник Чёрного моря 116 км (Геленджик → Новороссийск → Анапа)',
    sub: 'Все 3 жемчужины Черноморского побережья в одной 116-километровой прибрежной гонке!',
    timeOfDay: 'sunset',
    goldSec: 2550,
    silverSec: 3150,
    bronzeSec: 3850,
    reward: 400000,
    waypoints: [
      { px:  -76931, pz: 49455 },
      { px: -100007, pz: 32014 },
      { px: -137195, pz: 12497 },
    ],
  },
  {
    id: 'novorossiysk_coastal_sprint',
    name: '🌊 Новороссийск: Цемесский спринт',
    sub: 'Быстрый прибрежный заезд вдоль Чёрного моря и крейсера «Михаил Кутузов»!',
    timeOfDay: 'sunset',
    goldSec: 88,
    silverSec: 112,
    bronzeSec: 145,
    reward: 12000,
    waypoints: [
      { px: -100007, pz: 32014 },
      { px: -101250, pz: 31120 },
      { px: -102650, pz: 30150 },
    ],
  },
  {
    id: 'gelendzhik_bay_sprint',
    name: '🌴 Геленджик: Бухта Ривьера',
    sub: 'Закатный спринт вдоль пальмовой набережной Геленджикской бухты!',
    timeOfDay: 'sunset',
    goldSec: 85,
    silverSec: 110,
    bronzeSec: 140,
    reward: 12000,
    waypoints: [
      { px: -76931, pz: 49455 },
      { px: -78120, pz: 48620 },
      { px: -79350, pz: 47780 },
    ],
  },
  {
    id: 'anapa_golden_beach_sprint',
    name: '🏖 Анапа: Золотой берег',
    sub: 'Курортный спринт у Золотого пляжа, Маяка и Колеса обозрения на закате!',
    timeOfDay: 'sunset',
    goldSec: 86,
    silverSec: 112,
    bronzeSec: 142,
    reward: 12000,
    waypoints: [
      { px: -137195, pz: 12497 },
      { px: -136120, pz: 11420 },
      { px: -134950, pz: 10350 },
    ],
  },
  {
    id: 'goryachy_klyuch_caucasus_sprint',
    name: '🏔 Горячий Ключ: Ворота Кавказа',
    sub: 'Динамичный спринт по Курортному проспекту предгорий Кавказа на закате!',
    timeOfDay: 'sunset',
    goldSec: 92,
    silverSec: 118,
    bronzeSec: 148,
    reward: 14000,
    waypoints: [
      { px: 6422, pz: 41274 },
      { px: 7680, pz: 40350 },
      { px: 9120, pz: 39220 },
    ],
  },
  {
    id: 'timashevsk_north_sprint',
    name: '🌾 Тимашёвск: Северный экспресс',
    sub: 'Ночной скоростной спринт по северному узлу Кубани (74 км от Краснодара)!',
    timeOfDay: 'night',
    goldSec: 90,
    silverSec: 115,
    bronzeSec: 145,
    reward: 13500,
    waypoints: [
      { px: -8530, pz: -67362 },
      { px: -7420, pz: -66180 },
      { px: -6280, pz: -64950 },
    ],
  },
  {
    id: 'slavyansk_delta_sprint',
    name: '🌊 Славянск-на-Кубани: Дельта А-289',
    sub: 'Быстрый заезд через центр Славянска-на-Кубани по западной трассе к морю!',
    timeOfDay: 'sunset',
    goldSec: 88,
    silverSec: 114,
    bronzeSec: 144,
    reward: 13500,
    waypoints: [
      { px: -73118, pz: -27372 },
      { px: -74350, pz: -26420 },
      { px: -75620, pz: -25480 },
    ],
  },
  {
    id: 'yumr_kissing_embankment',
    name: '🌊 ЮМР → Мост Поцелуев: Набережная',
    sub: 'Закатный спринт вдоль реки Кубань: Проспект Чекистов → Парк Победы → Затон!',
    timeOfDay: 'sunset',
    goldSec: 108,
    silverSec: 138,
    bronzeSec: 175,
    reward: 8500,
    waypoints: [
      { px: -9620, pz: -1195 },
      { px: -7610, pz: -1310 },
      { px: -7045, pz: -1483 },
    ],
  },
  {
    id: 'mega_rally_kuban_123',
    name: '🏆 Мега-Ралли Кубань 123 (Финал)',
    sub: 'Знаковый круг по всему Краснодару: ВПП KRR → Парк Галицкого → Красная → Солнечный!',
    timeOfDay: 'sunset',
    goldSec: 320,
    silverSec: 400,
    bronzeSec: 495,
    reward: 35000,
    waypoints: [
      { px:  6480, pz: -2840 },
      { px: -1820, pz: -3975 },
      { px: -6185, pz: -3102 },
      { px: -7045, pz: -1483 },
      { px:     8, pz:  -417 },
    ],
  },
];

function loadRecords() {
  try {
    const raw = localStorage.getItem(RACE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return {};
}

function saveRecords(rec) {
  try { localStorage.setItem(RACE_KEY, JSON.stringify(rec)); } catch {}
}

export function formatRaceTime(sec) {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const rem = Math.floor(s % 60);
  const ms = Math.floor((s - Math.floor(s)) * 10);
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}.${ms}`;
}

export class StreetRaceManager {
  constructor(worldRoot, elevation, gpsNav, { onTeleportStart, onSetTime, addMoney, onToast, onChime, loadGlbCar, onVictoryFireworks }) {
    this.worldRoot = worldRoot;
    this.elevation = elevation;
    this.gpsNav = gpsNav;
    this.onTeleportStart = onTeleportStart;
    this.onSetTime = onSetTime;
    this.addMoney = addMoney;
    this.onToast = onToast || (() => {});
    this.onChime = onChime || (() => {});
    this.loadGlbCar = loadGlbCar || null;
    this.onVictoryFireworks = onVictoryFireworks || null;
    this.ghostGlbLoaded = false;

    this.records = loadRecords();
    this.ghosts = loadGhosts();
    this.modal = document.getElementById('raceModal');
    this.hud = document.getElementById('raceHud');
    this.countdownEl = document.getElementById('raceCountdown');
    this.open = false;

    this.active = null; // { race, checkpoints: [{wx,wz,yaw}], idx, elapsed, countdown, finished }

    // 3D Holographic Active Checkpoint Arch Gate + Vertical Sky Beacon + Next-Gate Preview Ring!
    this.gateGroup = new THREE.Group();
    this.gateGroup.visible = false;
    worldRoot.add(this.gateGroup);

    this.gateMat = new THREE.MeshBasicMaterial({
      color: 0x26f0ff, transparent: true, opacity: 0.86, side: THREE.DoubleSide,
    });
    this.beamMat = new THREE.MeshBasicMaterial({
      color: 0x26f0ff, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });

    // Twin vertical holographic gate pylons (11.5m wide clear opening so cars blast straight through!)
    const pylonGeo = new THREE.BoxGeometry(0.45, 7.2, 0.45);
    const pL = new THREE.Mesh(pylonGeo, this.gateMat); pL.position.set(-5.8, 3.6, 0);
    const pR = new THREE.Mesh(pylonGeo, this.gateMat); pR.position.set( 5.8, 3.6, 0);
    const topArch = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.65, 0.55), this.gateMat);
    topArch.position.set(0, 7.2, 0);
    this.gateGroup.add(pL, pR, topArch);

    // Floating rotating chevron diamond at top center
    this.gateDiamond = new THREE.Mesh(new THREE.OctahedronGeometry(1.05, 0), new THREE.MeshBasicMaterial({ color: 0xffe46b }));
    this.gateDiamond.position.set(0, 8.9, 0);
    this.gateGroup.add(this.gateDiamond);

    // Tall vertical sky-beam beacon visible 1 km down the avenue!
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 3.2, 68, 12, 1, true), this.beamMat);
    beam.position.set(0, 34, 0);
    this.gateGroup.add(beam);

    // Ground ring marking the checkpoint trigger radius
    const ring = new THREE.Mesh(new THREE.RingGeometry(5.6, 6.4, 32), this.gateMat);
    ring.rotation.x = -Math.PI * 0.5;
    ring.position.y = 0.24;
    this.gateGroup.add(ring);

    // Subtle preview beacon for checkpoint (idx + 1) so the driver sees the next turn early!
    this.nextBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 1.8, 42, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffc842, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    this.nextBeam.visible = false;
    worldRoot.add(this.nextBeam);

    // Holographic Cyan Ghost Supercar (replays your PB run or Gold-medal Pace Ghost!)
    this.ghostMesh = buildGhostSupercarMesh();
    this.ghostMesh.visible = false;
    this.ghostEnabled = true;
    worldRoot.add(this.ghostMesh);

    // Live 2-Car Studio High-Poly GLB AI Rival Pack for full 3-car street racing!
    this.aiPackGroup = new THREE.Group();
    this.aiPackGroup.visible = false;
    worldRoot.add(this.aiPackGroup);
    this.aiRacers = [];

    this._bindUI();
    this.renderModal();
  }

  _clearAiPack() {
    while (this.aiPackGroup.children.length) this.aiPackGroup.remove(this.aiPackGroup.children[0]);
    this.aiRacers = [];
    this.aiPackGroup.visible = false;
  }

  _spawnAiPack(routePts, goldSec) {
    this._clearAiPack();
    if (!routePts || routePts.length < 2) return;
    let totalLen = 0;
    const cum = [0];
    for (let i = 1; i < routePts.length; i++) {
      totalLen += Math.hypot(routePts[i].x - routePts[i - 1].x, routePts[i].z - routePts[i - 1].z);
      cum.push(totalLen);
    }
    const baseSpeed = Math.max(20, Math.min(44, totalLen / Math.max(20, goldSec)));
    const p0 = routePts[0], p1 = routePts[1];
    const startYaw = Math.atan2(-(p1.x - p0.x), -(p1.z - p0.z));
    const rx = Math.cos(startYaw), rz = -Math.sin(startYaw);
    const fx = -Math.sin(startYaw), fz = -Math.cos(startYaw);

    const specs = [
      { id: 'porsche', paint: 0xe8a818, neon: '#ffbe38', lane: -2.6, startOff: 4.5, paceMult: 0.94, name: 'Porsche 911 GT3' },
      { id: 'skyline', paint: 0xb81820, neon: '#ff2858', lane:  2.6, startOff: 2.2, paceMult: 1.03, name: 'Skyline GT-R R34' },
    ];
    this.aiPackGroup.visible = true;
    for (const sp of specs) {
      const grp = new THREE.Group();
      const sx = p0.x + rx * sp.lane + fx * sp.startOff;
      const sz = p0.z + rz * sp.lane + fz * sp.startOff;
      grp.position.set(sx, this.elevation ? this.elevation.heightWorld(sx, sz) : 0, sz);
      grp.rotation.y = startYaw;

      const nc = document.createElement('canvas'); nc.width = 128; nc.height = 128;
      const nctx = nc.getContext('2d');
      const ng = nctx.createRadialGradient(64, 64, 10, 64, 64, 62);
      ng.addColorStop(0.0, sp.neon); ng.addColorStop(0.55, sp.neon + '88'); ng.addColorStop(1.0, sp.neon + '00');
      nctx.fillStyle = ng; nctx.fillRect(0, 0, 128, 128);
      const under = new THREE.Mesh(
        new THREE.PlaneGeometry(3.4, 5.6),
        new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(nc), transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      under.rotation.x = -Math.PI * 0.5; under.position.y = 0.08;
      grp.add(under);

      const arrow = new THREE.Mesh(
        new THREE.ConeGeometry(0.24, 0.56, 4),
        new THREE.MeshBasicMaterial({ color: sp.neon })
      );
      arrow.rotation.x = Math.PI; arrow.position.y = 2.45;
      grp.add(arrow);
      this.aiPackGroup.add(grp);

      const racer = {
        group: grp, wheels: [], arrow, routePts, cum, totalLen,
        dist: sp.startOff, speed: 0, targetSpeed: baseSpeed * sp.paceMult, lane: sp.lane, name: sp.name,
      };
      this.aiRacers.push(racer);

      if (this.loadGlbCar) {
        this.loadGlbCar(sp.id, sp.paint).then(inst => {
          if (!this.aiRacers.includes(racer) || !inst?.car) return;
          grp.add(inst.car);
          racer.wheels = inst.wheels || [];
        }).catch(() => {});
      }
    }
  }

  setElevation(e) { this.elevation = e; }
  isOpen() { return this.open; }
  isRacing() { return Boolean(this.active); }
  isCountingDown() { return Boolean(this.active && this.active.countdown > 0); }

  toggleModal(force) {
    this.open = typeof force === 'boolean' ? force : !this.open;
    if (this.modal) this.modal.classList.toggle('open', this.open);
    if (this.open) this.renderModal();
  }

  _bindUI() {
    document.getElementById('raceNavBtn')?.addEventListener('click', () => this.toggleModal());
    document.getElementById('raceCloseBtn')?.addEventListener('click', () => this.toggleModal(false));
    document.getElementById('raceRandomBtn')?.addEventListener('click', () => {
      const pick = STREET_RACES[Math.floor(Math.random() * STREET_RACES.length)];
      if (pick) this.startRace(pick.id);
    });
    document.getElementById('raceGhostBtn')?.addEventListener('click', e => {
      this.ghostEnabled = !this.ghostEnabled;
      e.currentTarget.classList.toggle('active', this.ghostEnabled);
      e.currentTarget.textContent = this.ghostEnabled ? '👻 Призрак: Вкл' : '👻 Призрак: Выкл';
      if (!this.ghostEnabled) this.ghostMesh.visible = false;
    });
    this.raceFilter = 'all';
    document.querySelectorAll('#raceFilterBar button[data-rf]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.raceFilter = btn.dataset.rf || 'all';
        document.querySelectorAll('#raceFilterBar button[data-rf]').forEach(b => b.classList.toggle('active', b === btn));
        this.renderModal();
      });
    });
    document.getElementById('raceQuitBtn')?.addEventListener('click', () => this.cancelRace());
    this.modal?.addEventListener('click', e => { if (e.target === this.modal) this.toggleModal(false); });
  }

  /** Build road-snapped checkpoints (~280m spacing) by chaining real A* road routes between waypoints! */
  _buildCheckpoints(race) {
    const pts = [];
    for (let i = 0; i < race.waypoints.length - 1; i++) {
      const a = race.waypoints[i], b = race.waypoints[i + 1];
      const awx = a.px, awz = a.pz + PARK_TO_WORLD_Z;
      const bwx = b.px, bwz = b.pz + PARK_TO_WORLD_Z;
      const rt = this.gpsNav && this.gpsNav.ready ? this.gpsNav.setRoute(awx, awz, bwx, bwz, race.name) : null;
      if (rt && rt.pts && rt.pts.length >= 2) {
        for (const p of rt.pts) {
          const px = p.wx ?? p.x;
          const pz = p.wz ?? p.z;
          if (!Number.isFinite(px) || !Number.isFinite(pz)) continue;
          if (!pts.length || Math.hypot(px - pts[pts.length - 1].x, pz - pts[pts.length - 1].z) > 10) {
            pts.push({ x: px, z: pz });
          }
        }
      } else {
        pts.push({ x: awx, z: awz }, { x: bwx, z: bwz });
      }
    }
    this.gpsNav?.clearRoute();
    if (pts.length < 2) return null;

    // Sample checkpoints: first gate ~110m right ahead of start line, then every ~260m + exact finish gate!
    const checkpoints = [];
    let acc = 0;
    const startYaw = Math.atan2(-(pts[1].x - pts[0].x), -(pts[1].z - pts[0].z));
    for (let i = 1; i < pts.length; i++) {
      const seg = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
      acc += seg;
      const step = checkpoints.length === 0 ? 110 : 260;
      if (acc >= step || i === pts.length - 1) {
        acc = 0;
        const prev = pts[Math.max(0, i - 1)];
        const yaw = Math.atan2(-(pts[i].x - prev.x), -(pts[i].z - prev.z));
        checkpoints.push({ wx: pts[i].x, wz: pts[i].z, yaw });
      }
    }
    return { start: { wx: pts[0].x, wz: pts[0].z, yaw: startYaw }, checkpoints, routePts: pts };
  }

  async startRace(raceId) {
    const race = STREET_RACES.find(r => r.id === raceId);
    if (!race) return;
    if (!this.gpsNav || !this.gpsNav.ready) {
      this.onToast('Дорожный граф ещё загружается…');
      return;
    }

    const built = this._buildCheckpoints(race);
    if (!built || !built.checkpoints.length) {
      this.onToast('Не удалось построить трассу гонки');
      return;
    }

    this.toggleModal(false);
    if (race.timeOfDay && this.onSetTime) this.onSetTime(race.timeOfDay);

    await this.onTeleportStart({
      x: built.start.wx,
      z: built.start.wz,
      yaw: built.start.yaw,
      name: `Гонка: ${race.name}`,
      mode: 'car',
    });

    // Prepare either saved PB Ghost replay or synthetic Gold-medal Pace Ghost along real road polyline!
    let ghostTrack = this.ghosts[race.id] || null;
    let ghostLabel = 'Рекорд';
    if (!ghostTrack && built.routePts && built.routePts.length >= 2) {
      ghostLabel = 'Золото';
      let totalLen = 0;
      const cum = [0];
      for (let i = 1; i < built.routePts.length; i++) {
        totalLen += Math.hypot(built.routePts[i].x - built.routePts[i - 1].x, built.routePts[i].z - built.routePts[i - 1].z);
        cum.push(totalLen);
      }
      const nSamples = Math.min(320, Math.max(40, Math.round(race.goldSec * 2)));
      ghostTrack = [];
      let segIdx = 0;
      for (let s = 0; s <= nSamples; s++) {
        const u = s / nSamples;
        const targetD = u * totalLen;
        while (segIdx < cum.length - 2 && cum[segIdx + 1] < targetD) segIdx++;
        const segLen = Math.max(0.01, cum[segIdx + 1] - cum[segIdx]);
        const frac = Math.max(0, Math.min(1, (targetD - cum[segIdx]) / segLen));
        const a = built.routePts[segIdx], b = built.routePts[segIdx + 1];
        const gx = a.x + (b.x - a.x) * frac;
        const gz = a.z + (b.z - a.z) * frac;
        const gyaw = Math.atan2(-(b.x - a.x), -(b.z - a.z));
        ghostTrack.push([Number((u * race.goldSec).toFixed(2)), Number(gx.toFixed(1)), Number(gz.toFixed(1)), Number(gyaw.toFixed(3))]);
      }
    }

    this.active = {
      race,
      checkpoints: built.checkpoints,
      routePts: built.routePts,
      idx: 0,
      elapsed: 0,
      countdown: 3.1,
      ghostTrack,
      ghostLabel,
      recSamples: [],
      recAcc: 0,
      posRank: 3,
    };
    this._spawnAiPack(built.routePts, race.goldSec);

    if (ghostTrack && ghostTrack.length) {
      const g0 = ghostTrack[0];
      const gy0 = this.elevation ? this.elevation.heightWorld(g0[1], g0[2]) : 0;
      this.ghostMesh.position.set(g0[1], gy0, g0[2]);
      this.ghostMesh.rotation.y = g0[3];
      this.ghostMesh.visible = false; // Stay hidden during 3..2..1 countdown so Ferrari sits clean on grid!
      // Upgrade Ghost Car to glowing cyan translucent Studio GLB Lamborghini Centenario!
      if (!this.ghostGlbLoaded && this.loadGlbCar) {
        this.ghostGlbLoaded = true;
        this.loadGlbCar('lambo', null).then(inst => {
          if (!inst?.car) return;
          const holoMat = new THREE.MeshBasicMaterial({
            color: 0x3ef4ff, transparent: true, opacity: 0.36, blending: THREE.AdditiveBlending, depthWrite: false,
          });
          inst.car.traverse(o => { if (o.isMesh) { o.material = holoMat; o.castShadow = false; } });
          const beacon = this.ghostMesh.userData.beacon;
          while (this.ghostMesh.children.length) this.ghostMesh.remove(this.ghostMesh.children[0]);
          this.ghostMesh.add(inst.car);
          if (beacon) this.ghostMesh.add(beacon);
        }).catch(() => {});
      }
    }

    this._positionGates();
    this._updateRaceHud();
    if (this.hud) this.hud.classList.add('open');
    document.body.classList.add('racing-active');
    this.onToast(`🏁 ГОНКА 3 АВТО «${race.name}»: ${built.checkpoints.length} КП vs Porsche 911 & Skyline GT-R!`);
  }

  cancelRace() {
    this.active = null;
    this.gateGroup.visible = false;
    this.nextBeam.visible = false;
    this.ghostMesh.visible = false;
    this._clearAiPack();
    if (this.hud) this.hud.classList.remove('open');
    document.body.classList.remove('racing-active');
    if (this.countdownEl) this.countdownEl.classList.remove('show');
    this.gpsNav?.clearRoute();
    this.onToast('Гонка отменена');
  }

  _positionGates() {
    if (!this.active) return;
    const cp = this.active.checkpoints[this.active.idx];
    const isFinish = this.active.idx === this.active.checkpoints.length - 1;
    const gy = this.elevation ? this.elevation.heightWorld(cp.wx, cp.wz) : 0;

    this.gateGroup.position.set(cp.wx, gy, cp.wz);
    this.gateGroup.rotation.y = cp.yaw;
    this.gateMat.color.setHex(isFinish ? 0xffc832 : 0x26f0ff);
    this.beamMat.color.setHex(isFinish ? 0xffc832 : 0x26f0ff);
    this.gateGroup.visible = true;

    // Guide GPS line cleanly to the active checkpoint!
    const next = this.active.checkpoints[this.active.idx + 1];
    if (next) {
      const ny = this.elevation ? this.elevation.heightWorld(next.wx, next.wz) : 0;
      this.nextBeam.position.set(next.wx, ny + 21, next.wz);
      this.nextBeam.visible = true;
    } else {
      this.nextBeam.visible = false;
    }
  }

  update(dt, t, wx, wz, wyaw = 0) {
    if (!this.active) return;
    this.gateDiamond.rotation.y = t * 2.6;
    this.gateDiamond.position.y = 8.9 + Math.sin(t * 4.2) * 0.45;
    if (this.ghostMesh.visible && this.ghostMesh.userData.beacon) {
      this.ghostMesh.userData.beacon.rotation.y = t * 3.2;
    }

    if (this.active.countdown > 0) {
      this.active.countdown -= dt;
      if (this.countdownEl) {
        this.countdownEl.classList.add('show');
        if (this.active.countdown > 2) this.countdownEl.textContent = '3';
        else if (this.active.countdown > 1) this.countdownEl.textContent = '2';
        else if (this.active.countdown > 0) this.countdownEl.textContent = '1';
        else {
          this.countdownEl.textContent = 'СТАРТ!';
          this.onChime();
          const cp = this.active.checkpoints[0];
          this.gpsNav?.setRoute(wx, wz, cp.wx, cp.wz, `КП 1 / ${this.active.checkpoints.length}`);
          setTimeout(() => this.countdownEl?.classList.remove('show'), 650);
        }
      }
      return;
    }

    this.active.elapsed += dt;

    // Record player ghost track at 4 Hz (capped at 600 points for compact localStorage)
    this.active.recAcc += dt;
    if (this.active.recAcc >= 0.25 && this.active.recSamples.length < 600) {
      this.active.recAcc = 0;
      this.active.recSamples.push([
        Number(this.active.elapsed.toFixed(2)),
        Number(wx.toFixed(1)),
        Number(wz.toFixed(1)),
        Number(wyaw.toFixed(3)),
      ]);
    }

    // Interpolate Holographic Ghost Supercar along its recorded/Gold-pace track!
    const gt = this.active.ghostTrack;
    if (gt && gt.length >= 2) {
      const et = this.active.elapsed;
      let gi = 0;
      while (gi < gt.length - 2 && gt[gi + 1][0] < et) gi++;
      const a = gt[gi], b = gt[gi + 1];
      const span = Math.max(0.01, b[0] - a[0]);
      const u = Math.max(0, Math.min(1, (et - a[0]) / span));
      const gx = a[1] + (b[1] - a[1]) * u;
      const gz = a[2] + (b[2] - a[2]) * u;
      let dYaw = b[3] - a[3];
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      const gyaw = a[3] + dYaw * u;
      const gy = this.elevation ? this.elevation.heightWorld(gx, gz) : 0;
      this.ghostMesh.position.set(gx, gy, gz);
      this.ghostMesh.rotation.y = gyaw;
      this.ghostMesh.visible = this.ghostEnabled && this.active.elapsed > 0.45;
    }

    // Advance Live 2-Car Studio GLB AI Opponent Pack along the real road polyline & compute live 1/3..3/3 rank!
    let playerProgDist = 0;
    if (this.aiRacers.length) {
      const rpts = this.aiRacers[0].routePts;
      const rcum = this.aiRacers[0].cum;
      let bestI = 0, bestD2 = Infinity;
      for (let i = 0; i < rpts.length; i++) {
        const dx = rpts[i].x - wx, dz = rpts[i].z - wz;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestD2) { bestD2 = d2; bestI = i; }
      }
      playerProgDist = rcum[bestI] || 0;

      let aheadCount = 0;
      for (const ar of this.aiRacers) {
        ar.speed += (ar.targetSpeed - ar.speed) * Math.min(1, dt * 1.4);
        ar.dist = Math.min(ar.totalLen, ar.dist + ar.speed * dt);
        if (ar.dist > playerProgDist) aheadCount++;

        let si = 0;
        while (si < ar.cum.length - 2 && ar.cum[si + 1] < ar.dist) si++;
        const segLen = Math.max(0.01, ar.cum[si + 1] - ar.cum[si]);
        const u = Math.max(0, Math.min(1, (ar.dist - ar.cum[si]) / segLen));
        const p0 = ar.routePts[si], p1 = ar.routePts[si + 1];
        const ayaw = Math.atan2(-(p1.x - p0.x), -(p1.z - p0.z));
        const rx = Math.cos(ayaw), rz = -Math.sin(ayaw);
        const ax = p0.x + (p1.x - p0.x) * u + rx * ar.lane;
        const az = p0.z + (p1.z - p0.z) * u + rz * ar.lane;
        const ay = this.elevation ? this.elevation.heightWorld(ax, az) : 0;
        ar.group.position.set(ax, ay, az);
        ar.group.rotation.y = ayaw;
        ar.arrow.position.y = 2.45 + Math.sin(t * 6.5) * 0.16;
        ar.arrow.rotation.y = t * 3.0;
        for (const w of ar.wheels) w.rotation.x -= ar.speed * dt * 2.6;
      }
      this.active.posRank = 1 + aheadCount;
    }

    const cp = this.active.checkpoints[this.active.idx];
    const dist = Math.hypot(wx - cp.wx, wz - cp.wz);

    if (dist < 16.5) {
      this.onChime();
      this.active.idx++;
      if (this.active.idx >= this.active.checkpoints.length) {
        // Race Finished! Compute medal & payout
        const r = this.active.race;
        const sec = this.active.elapsed;
        let medal = 'Бронза', mult = 0.5;
        if (sec <= r.goldSec) { medal = 'Золото'; mult = 1.0; }
        else if (sec <= r.silverSec) { medal = 'Серебро'; mult = 0.75; }
        const payout = Math.round((r.reward * mult) / 10) * 10;

        const prevBest = this.records[r.id];
        const isRecord = !prevBest || sec < prevBest;
        if (isRecord) {
          this.records[r.id] = Number(sec.toFixed(2));
          saveRecords(this.records);
          if (this.active.recSamples.length >= 8) {
            this.ghosts[r.id] = this.active.recSamples;
            saveGhosts(this.ghosts);
          }
        }

        this.addMoney(payout);
        const finalRank = this.active.posRank || 1;
        if (finalRank === 1 && this.onVictoryFireworks) this.onVictoryFireworks(wx, wz);
        this.active = null;
        this.gateGroup.visible = false;
        this.nextBeam.visible = false;
        this.ghostMesh.visible = false;
        this._clearAiPack();
        if (this.hud) this.hud.classList.remove('open');
        document.body.classList.remove('racing-active');
        this.gpsNav?.clearRoute();
        this.onToast(`🏆 ФИНИШ ${finalRank}-Й «${r.name}»! ${formatRaceTime(sec)} (${medal}${isRecord ? ' · РЕКОРД!' : ''}) · +${payout.toLocaleString('ru-RU')} ₽!`);
        return;
      } else {
        this._positionGates();
        const nextCp = this.active.checkpoints[this.active.idx];
        this.gpsNav?.setRoute(wx, wz, nextCp.wx, nextCp.wz, `КП ${this.active.idx + 1} / ${this.active.checkpoints.length}`);
      }
    }

    // Compute live Forza/GTA-style Split-Time Delta vs Holographic Ghost Supercar!
    let ghostDeltaSec = null;
    if (gt && gt.length >= 2) {
      let bestI = 0, bestD2 = Infinity;
      for (let i = 0; i < gt.length; i++) {
        const dx = gt[i][1] - wx, dz = gt[i][2] - wz;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestD2) { bestD2 = d2; bestI = i; }
      }
      if (bestD2 < 160 * 160) {
        ghostDeltaSec = this.active.elapsed - gt[bestI][0];
      }
    }

    this._updateRaceHud(dist, ghostDeltaSec);
  }

  _updateRaceHud(dist = 0, ghostDeltaSec = null) {
    if (!this.active) return;
    const tEl = document.getElementById('raceTimerVal');
    const cpEl = document.getElementById('raceCpVal');
    const nmEl = document.getElementById('raceTitleVal');
    const dEl = document.getElementById('raceDistVal');
    const deltaEl = document.getElementById('raceDeltaVal');
    if (nmEl) nmEl.textContent = this.active.race.name;
    if (tEl) tEl.textContent = formatRaceTime(this.active.elapsed);
    if (cpEl) cpEl.textContent = `ПОЗ ${this.active.posRank || 1}/3 · КП ${this.active.idx + 1}/${this.active.checkpoints.length}`;
    if (dEl) dEl.textContent = `${Math.round(dist)} м · Золото < ${formatRaceTime(this.active.race.goldSec)}`;
    if (deltaEl) {
      if (ghostDeltaSec === null || this.active.elapsed < 0.8) {
        deltaEl.textContent = `Призрак: ${this.active.ghostLabel}`;
        deltaEl.style.color = '#7ae8ff';
        deltaEl.style.borderColor = 'rgba(56,224,255,.35)';
      } else {
        const ahead = ghostDeltaSec <= 0;
        const sign = ahead ? '-' : '+';
        deltaEl.textContent = `${sign}${Math.abs(ghostDeltaSec).toFixed(1)}с vs ${this.active.ghostLabel}`;
        deltaEl.style.color = ahead ? '#58f7a6' : '#ff7b8a';
        deltaEl.style.borderColor = ahead ? 'rgba(88,247,166,.48)' : 'rgba(255,108,128,.48)';
      }
    }
  }

  getCompletedCount() {
    return STREET_RACES.filter(r => this.records[r.id]).length;
  }

  renderModal() {
    const listEl = document.getElementById('raceList');
    if (!listEl) return;
    const cupEl = document.getElementById('raceCupCount');
    if (cupEl) {
      const done = STREET_RACES.filter(r => this.records[r.id]).length;
      cupEl.textContent = `🏆 Кубок 123: ${done} / ${STREET_RACES.length}`;
    }
    listEl.innerHTML = '';
    const rf = this.raceFilter || 'all';
    for (const r of STREET_RACES) {
      const txt = (r.name + ' ' + r.sub).toLowerCase();
      if (rf === 'sea' && !(txt.includes('море') || txt.includes('новороссийск') || txt.includes('геленджик') || txt.includes('анапа') || txt.includes('ривьер'))) continue;
      if (rf === 'tour' && r.goldSec < 500) continue;
      if (rf === 'city' && (r.goldSec >= 500 || txt.includes('новороссийск') || txt.includes('геленджик') || txt.includes('анапа'))) continue;
      const best = this.records[r.id];
      const card = document.createElement('div');
      card.className = 'g-car';
      card.innerHTML = `
        <div class="g-car-top">
          <div><div class="g-car-name">${r.name}</div><div class="g-car-tag">ЗОЛОТО &lt; ${formatRaceTime(r.goldSec)} · ПРИЗ ДО ${r.reward.toLocaleString('ru-RU')} ₽</div></div>
          <div class="g-car-spd">${best ? 'Рекорд ' + formatRaceTime(best) : 'Новая трасса'}</div>
        </div>
        <div class="g-car-desc">${r.sub}</div>
        <div class="g-car-acts"></div>
      `;
      const btn = document.createElement('button');
      btn.className = 'g-btn primary';
      btn.textContent = 'Старт гонки →';
      btn.onclick = () => this.startRace(r.id);
      card.querySelector('.g-car-acts').appendChild(btn);
      listEl.appendChild(card);
    }
  }

  /** Detect high-speed GTA/NFS aerodynamic slipstream drafting tucked behind an AI race rival! */
  isSlipstreaming(wx, wz, wyaw, speed) {
    if (!this.active || !this.aiRacers.length || speed < 16) return false;
    const fx = -Math.sin(wyaw), fz = -Math.cos(wyaw);
    for (const r of this.aiRacers) {
      const dx = r.group.position.x - wx;
      const dz = r.group.position.z - wz;
      const dist = Math.hypot(dx, dz);
      if (dist > 5.0 && dist < 24.0) {
        const dot = (dx * fx + dz * fz) / dist;
        if (dot > 0.88) return true;
      }
    }
    return false;
  }
}
