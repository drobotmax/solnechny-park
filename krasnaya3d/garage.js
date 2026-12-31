import * as THREE from './vendor/three-bundle.js';
import { PARK_TO_WORLD_Z } from './elevation.js?v=205';

/**
 * Krasnodar Garage, Studio PBR GLB Fleet Loader (5 High-Detail 3D Cars),
 * Performance Tuning Shop, Live Clearcoat Paint & Underglow Neon,
 * Drift-Combo Scoring & 16-District Discovery Quest (?v=205).
 */

const GARAGE_KEY = 'krasnodar3d_garage_v2';

export const TUNING_UPGRADES = [
  {
    id: 'engine',
    name: 'Чип-тюнинг ECU',
    stages: ['Сток', 'Stage 1 (+10%)', 'Stage 2 (+20%)', 'Stage 3 (+32%)'],
    prices: [0, 2000, 4500, 8500],
    mults: [1.0, 1.10, 1.20, 1.32],
    desc: 'Увеличивает макс. скорость и ускорение всех машин.',
  },
  {
    id: 'nitro',
    name: 'Баллон N2O Pro',
    stages: ['Сток', 'Twin-Bottle', 'Cryo-N2O Max'],
    prices: [0, 2000, 4500],
    burnMults: [1.0, 0.74, 0.54],
    regenMults: [1.0, 1.35, 1.80],
    desc: 'Дольше держит турбо-нитро и быстрее заряжается в дрифте.',
  },
  {
    id: 'drift',
    name: 'Дрифт-подвеска',
    stages: ['Сток', 'Pro-Angle Kit'],
    prices: [0, 3000],
    driftMults: [1.0, 1.18],
    cashMults: [1.0, 1.35],
    desc: 'Больше угол заноса и +35% к выплатам за дрифт-комбо.',
  },
];

export const NEON_SWATCHES = [
  { id: 'off',     name: 'Без неона',    css: 'repeating-linear-gradient(45deg,#1d2330,#1d2330 4px,#2b3344 4px,#2b3344 8px)' },
  { id: 'cyan',    name: 'Неон-Циан',    css: '#24e8ff' },
  { id: 'ruby',    name: 'Рубин',        css: '#ff2858' },
  { id: 'gold',    name: 'Золото 123',   css: '#ffbe38' },
  { id: 'emerald', name: 'Изумруд ФК',   css: '#22f088' },
  { id: 'violet',  name: 'Ультрафиолет', css: '#a642ff' },
];

export const SMOKE_COLORS = [
  { id: 'stock',  name: 'Дым: Белый',        hex: null,     css: '#eef3fa' },
  { id: 'vice',   name: 'Дым: Розовый Vice', hex: 0xff46a8, css: '#ff46a8' },
  { id: 'cyan',   name: 'Дым: Неон-Циан',    hex: 0x28ecff, css: '#28ecff' },
  { id: 'gold',   name: 'Дым: Золото 123',   hex: 0xffc636, css: '#ffc636' },
  { id: 'violet', name: 'Дым: Ультрафиолет', hex: 0xa446ff, css: '#a446ff' },
];

export const TINT_LEVELS = [
  { id: 'stock',  name: 'Аквариум',  color: 0x243448, opacity: 0.36, rough: 0.08 },
  { id: 'mid50',  name: 'Тонир 50%', color: 0x101620, opacity: 0.68, rough: 0.06 },
  { id: 'bunker', name: 'Бункер 5%', color: 0x05070a, opacity: 0.94, rough: 0.04 },
];

export const HEADLIGHT_TINTS = [
  { id: 'stock',    name: 'Фары: 6000K',    hex: null },
  { id: 'jdm_yel',  name: 'Фары: JDM 3000K',hex: 0xffd23a },
  { id: 'ice_blue', name: 'Фары: Лёд 8000K',hex: 0x62d6ff },
  { id: 'vice_pnk', name: 'Фары: Неон Vice',hex: 0xff52c8 },
];

export const PAINT_FINISHES = [
  { id: 'gloss',    name: 'Глянец',     metal: 0.52, rough: 0.14, clearcoat: 1.0,  ccRough: 0.05 },
  { id: 'metallic', name: 'Металлик',   metal: 0.84, rough: 0.22, clearcoat: 0.95, ccRough: 0.08 },
  { id: 'chrome',   name: 'Хром-Перл',  metal: 0.98, rough: 0.07, clearcoat: 1.0,  ccRough: 0.03 },
  { id: 'matte',    name: 'Мат Сатин',  metal: 0.22, rough: 0.56, clearcoat: 0.08, ccRough: 0.48 },
];

export const EXHAUST_MODES = [
  { id: 'stock',    name: 'Выхлоп: V8',      pitchMult: 1.0,  harm2: 1.498, filtBoost: 0,   gainBoost: 0.0 },
  { id: 'straight', name: 'Выхлоп: Прямоток', pitchMult: 0.92, harm2: 1.333, filtBoost: 340, gainBoost: 0.045 },
  { id: 'v12',      name: 'Выхлоп: V12 Титан',pitchMult: 1.24, harm2: 1.995, filtBoost: 520, gainBoost: 0.055 },
];

export const LIVERY_STYLES = [
  { id: 'none',       name: 'Без полос',     stripes: [] },
  { id: 'dual_white', name: 'Полосы Спорт',  stripes: [{ x: -0.15, w: 0.14, col: 0xf4f7fc }, { x: 0.15, w: 0.14, col: 0xf4f7fc }] },
  { id: 'gold_gt',    name: 'Золото GT3',    stripes: [{ x: -0.16, w: 0.15, col: 0xe6b638 }, { x: 0.16, w: 0.15, col: 0xe6b638 }] },
  { id: 'tricolor',   name: 'Триколор 123',  stripes: [{ x: -0.16, w: 0.11, col: 0xffffff }, { x: 0.0, w: 0.11, col: 0x1652c8 }, { x: 0.16, w: 0.11, col: 0xd82028 }] },
  { id: 'vice_neon',  name: 'Vice Неон',     stripes: [{ x: -0.15, w: 0.14, col: 0xff36a8 }, { x: 0.15, w: 0.14, col: 0x26ecff }] },
];

export const RIM_FINISHES = [
  { id: 'stock',       name: 'Диски: Завод',     hex: null,     metal: 0.82, rough: 0.22, css: 'linear-gradient(135deg,#8c96a6,#dde4f0)' },
  { id: 'matte_black', name: 'Диски: Чёрный мат', hex: 0x161920, metal: 0.55, rough: 0.42, css: '#181c24' },
  { id: 'gold_bbs',    name: 'Диски: Золото BBS', hex: 0xd8a832, metal: 0.92, rough: 0.18, css: 'linear-gradient(135deg,#966c18,#f2cf62)' },
  { id: 'bronze',      name: 'Диски: Бронза',     hex: 0x7d5634, metal: 0.85, rough: 0.26, css: '#8a5e38' },
  { id: 'white_jdm',   name: 'Диски: Белый JDM',  hex: 0xf0f3f8, metal: 0.35, rough: 0.24, css: '#edf1f7' },
];

export const CALIPER_COLORS = [
  { id: 'brembo_red', name: 'Суппорты: Brembo Red',  hex: 0xd81e24, css: '#d81e24' },
  { id: 'ferrari_yel',name: 'Суппорты: Жёлтый GT',   hex: 0xf2c218, css: '#f2c218' },
  { id: 'acid_green', name: 'Суппорты: Кислотный',   hex: 0x36e854, css: '#36e854' },
  { id: 'cyan_neon',  name: 'Суппорты: Неон-Циан',   hex: 0x26ecff, css: '#26ecff' },
];

export const PAINT_COLORS = [
  { id: 'stock',    name: 'Заводской цвет',  hex: null,     css: 'linear-gradient(135deg,#2a3444,#b8c4d8)' },
  { id: 'sapphire', name: 'Сапфир',          hex: 0x16448a, css: '#16448a' },
  { id: 'ferrari',  name: 'Рубин',           hex: 0xb81820, css: '#b81820' },
  { id: 'black',    name: 'Чёрный глянец',   hex: 0x14171e, css: '#14171e' },
  { id: 'pearl',    name: 'Белый перламутр', hex: 0xeef1f5, css: '#eef1f5' },
  { id: 'krasnodar',name: 'Изумруд ФК',      hex: 0x146c3e, css: '#146c3e' },
  { id: 'graphite', name: 'Графит титан',    hex: 0x454d59, css: '#454d59' },
  { id: 'solar',    name: 'Солнечный жёлтый',hex: 0xe8a818, css: '#e8a818' },
  { id: 'violet',   name: 'Неон-фиолет',     hex: 0x6426a8, css: '#6426a8' },
];

export const GARAGE_PRESETS = [
  {
    id: 'stock_clean', name: 'Сток',
    paintId: 'stock', finishId: 'gloss', rimId: 'stock', caliperId: 'brembo_red',
    tintId: 'stock', bulbId: 'stock', liveryId: 'none', spoilerOn: false, smokeId: 'stock', exhaustId: 'stock', neonId: 'off',
  },
  {
    id: 'bpan_123', name: '🔥 Ночной БПАН',
    paintId: 'black', finishId: 'matte', rimId: 'gold_bbs', caliperId: 'ferrari_yel',
    tintId: 'bunker', bulbId: 'ice_blue', liveryId: 'none', spoilerOn: false, smokeId: 'cyan', exhaustId: 'straight', neonId: 'cyan',
  },
  {
    id: 'track_gt3', name: '🏁 Трековый GT3',
    paintId: 'ferrari', finishId: 'chrome', rimId: 'matte_black', caliperId: 'brembo_red',
    tintId: 'mid50', bulbId: 'jdm_yel', liveryId: 'gold_gt', spoilerOn: true, smokeId: 'gold', exhaustId: 'v12', neonId: 'ruby',
  },
  {
    id: 'vice_neon', name: '🌴 Vice Неон VI',
    paintId: 'violet', finishId: 'metallic', rimId: 'white_jdm', caliperId: 'cyan_neon',
    tintId: 'mid50', bulbId: 'vice_pnk', liveryId: 'vice_neon', spoilerOn: true, smokeId: 'vice', exhaustId: 'v12', neonId: 'violet',
  },
  {
    id: 'fc_krasnodar', name: '💚 ФК Краснодар',
    paintId: 'krasnodar', finishId: 'metallic', rimId: 'gold_bbs', caliperId: 'acid_green',
    tintId: 'bunker', bulbId: 'ice_blue', liveryId: 'gold_gt', spoilerOn: true, smokeId: 'gold', exhaustId: 'v12', neonId: 'emerald',
  },
  {
    id: 'riviera_pearl', name: '🌊 Ривьера Pearl',
    paintId: 'pearl', finishId: 'chrome', rimId: 'bronze', caliperId: 'cyan_neon',
    tintId: 'mid50', bulbId: 'ice_blue', liveryId: 'vice_neon', spoilerOn: false, smokeId: 'cyan', exhaustId: 'straight', neonId: 'cyan',
  },
];

export const GARAGE_CARS = [
  {
    id: 'ferrari',
    name: 'Ferrari 458 Spider',
    tag: 'СУПЕРКАР · STUDIO GLB',
    glb: './assets/ferrari.glb',
    targetLength: 4.55,
    rotY: 0,
    price: 0,
    hp: 570,
    maxSpeed: 29.0,
    turboSpeed: 47.0,
    accel: 21.0,
    turboAccel: 30.0,
    driftMult: 2.55,
    desc: 'Флагманский родстер с открытым верхом, салоном и турбо до 170 км/ч.',
  },
  {
    id: 'skyline',
    name: 'Nissan Skyline GT-R R34',
    tag: 'ЛЕГЕНДА ДРИФТА · STUDIO GLB',
    glb: './assets/cars/skyline-r34.glb',
    targetLength: 4.62,
    rotY: 0,
    price: 0,
    hp: 340,
    maxSpeed: 28.0,
    turboSpeed: 45.5,
    accel: 21.5,
    turboAccel: 30.5,
    driftMult: 2.95,
    desc: 'Культовый GT-R R34 с фирменной круглой оптикой, спойлером и лёгким заносом.',
  },
  {
    id: 'silvia',
    name: 'Nissan Silvia S15 Spec-R',
    tag: 'JDM ДРИФТ · STUDIO GLB',
    glb: './assets/cars/silvia-s15.glb',
    targetLength: 4.52,
    rotY: 0,
    price: 2500,
    hp: 290,
    maxSpeed: 27.5,
    turboSpeed: 44.5,
    accel: 21.0,
    turboAccel: 29.5,
    driftMult: 3.10,
    desc: 'Дрифт-купе на дисках Blitz 03 с каркасом безопасности и синей алькантарой.',
  },
  {
    id: 'porsche',
    name: 'Porsche 911 Carrera',
    tag: 'СПОРТКУПЕ · STUDIO GLB',
    glb: './assets/cars/porsche-911.glb',
    targetLength: 4.54,
    rotY: 0,
    price: 5000,
    hp: 480,
    maxSpeed: 30.5,
    turboSpeed: 49.0,
    accel: 22.5,
    turboAccel: 32.0,
    driftMult: 2.60,
    desc: 'Отточенная 911 Carrera с панорамной крышей и четырьмя выхлопными трубами.',
  },
  {
    id: 'lambo',
    name: 'Lamborghini Centenario',
    tag: 'ГИПЕРКАР V12 · STUDIO GLB',
    glb: './assets/cars/lambo-centenario.glb',
    targetLength: 4.92,
    rotY: 0,
    price: 10000,
    hp: 770,
    maxSpeed: 33.5,
    turboSpeed: 54.5,
    accel: 25.0,
    turboAccel: 35.5,
    driftMult: 2.75,
    desc: 'Карбоновый гиперкар V12 с жёлтым диффузором и разгоном до 196 км/ч.',
  },
];

export const QUEST_DISTRICTS = [
  { id: 'd1', name: '1. Ставропольская и ЧМР',      sub: 'Кубанская · Табрис · Стасова · Болгария', px: -1020, pz:  -995, rad: 460 },
  { id: 'd2', name: '2. КубГУ и Вишняки',           sub: 'Университет · Вишняковский сквер',  px: -2800, pz: -1380, rad: 620 },
  { id: 'd3', name: '3. Краснодар-1 и Сквер Жукова',sub: 'Вокзал · Собор · Триумфальная ось', px: -6000, pz: -1650, rad: 560 },
  { id: 'd4', name: '4. Центр ул. Красной',         sub: 'Театральная · Галерея · Цирк · Аврора', px: -6150, pz: -3780, rad: 680 },
  { id: 'd5', name: '5. Парк Галицкого и Японский сад', sub: 'Стадион · Кратер · Парк облаков', px: -1580, pz: -4060, rad: 540 },
  { id: 'd6', name: '6. Чистяковская роща и Северная',  sub: 'Входная арка · Ярмарка · Мосты', px: -4260, pz: -3950, rad: 820 },
  { id: 'd7', name: '7. Мост Поцелуев и Пушкинская пл.',sub: 'Набережная · Екатерина II · Библиотека', px: -6700, pz: -1240, rad: 680 },
  { id: 'd8', name: '8. ЮМР и Храм Рождества Христова', sub: 'Проспект Чекистов · Рождественская наб.', px: -10620, pz: -2680, rad: 780 },
  { id: 'd9', name: '9. СБС Мегамолл и ТРК Галактика',  sub: 'ул. Уральская · КМР · Карасунские озёра', px: 680, pz: -2860, rad: 820 },
  { id: 'd10', name: '10. Фестивальный (ФМР)',          sub: 'ул. Атарбекова · Монтажников · Дзержинского', px: -6900, pz: -6100, rad: 860 },
  { id: 'd11', name: '11. Гидрострой (ГМР) и Пашковский', sub: 'ул. Благоева · Автолюбителей · Мачуги', px: 1680, pz: 180, rad: 880 },
  { id: 'd12', name: '12. ТРК «Красная Площадь» и Энка',  sub: 'ул. Дзержинского Север · Мегацентр', px: -5758, pz: -10280, rad: 950 },
  { id: 'd13', name: '13. ЖК Панорама и Губернский',      sub: '40-летия Победы · Восточно-Кругликовская', px: -1450, pz: -5850, rad: 950 },
  { id: 'd14', name: '14. OZ Молл и трасса М-4 «Дон»',    sub: 'Восточный выезд · Аэропорт', px: 5150, pz: -700, rad: 1050 },
  { id: 'd15', name: '15. Баскет-Холл · Город Спорта',    sub: 'Арена Локомотив-Кубань · Север', px: -5590, pz: -11295, rad: 950 },
  { id: 'd16', name: '16. ЖК Немецкая деревня',           sub: 'Европея · Баварская ратуша · Западный обход', px: -11290, pz: -7620, rad: 1050 },
  { id: 'd17', name: '17. Аэропорт Краснодар (KRR)',      sub: 'Пашковский · Терминал и ВПП 3 км', px: 7400, pz: -2900, rad: 1650 },
  { id: 'd18', name: '18. МЕГА Адыгея и Яблоновский',     sub: 'Яблоновский мост · Новая Адыгея', px: -9200, pz: -200, rad: 1450 },
  { id: 'd19', name: '19. г. Адыгейск и трасса М-4 «Дон»', sub: 'Дамба Кубанского моря · Южный выезд', px: 10597, pz: 13904, rad: 1550 },
  { id: 'd20', name: '20. пгт. Ильский · Трасса А-146',    sub: 'Дальний ЮЗ · Предгорье Кавказа', px: -38732, pz: 17830, rad: 1650 },
  { id: 'd21', name: '21. г. Усть-Лабинск · Центр',         sub: 'Октябрьская ул. · 100 км Восток', px: 49919, pz: -22603, rad: 1750 },
  { id: 'd22', name: '22. ст. Саратовская · М-4 «Дон»',     sub: 'Трасса к Чёрному морю · 42 км Юг', px: 12691, pz: 31164, rad: 1650 },
  { id: 'd23', name: '23. г. Горячий Ключ · Ворота Кавказа',sub: 'ул. Революции · Курорт предгорья', px: 6422, pz: 41274, rad: 1850 },
  { id: 'd24', name: '24. ст. Медведовская · Ейское ш.',    sub: 'Северная магистраль · 55 км Север', px: -4696, pz: -48850, rad: 1750 },
  { id: 'd25', name: '25. г. Кореновск · М-4 «Дон» Север',  sub: 'Красная ул. · 69 км Север', px: 31032, pz: -50591, rad: 1950 },
  { id: 'd26', name: '26. г. Абинск · Трасса А-146',        sub: 'Путь к Чёрному морю · 99 км Запад', px: -70435, pz: 15624, rad: 2100 },
  { id: 'd27', name: '27. г. Тимашёвск · Север Кубани',     sub: 'ул. Дружбы · 74 км Север', px: -8530, pz: -67362, rad: 2100 },
  { id: 'd28', name: '28. г. Крымск · Трасса А-146',        sub: 'Адагумская ул. · 118 км Запад', px: -83707, pz: 8652, rad: 2200 },
  { id: 'd29', name: '29. г. Славянск-на-Кубани · А-289',   sub: 'Путь к Крыму · 88 км СЗ', px: -73118, pz: -27372, rad: 2300 },
  { id: 'd30', name: '30. 🌊 г. Новороссийск · Чёрное море', sub: 'Цемесская бухта · 155 км ЮЗ', px: -100217, pz: 31953, rad: 2800 },
  { id: 'd31', name: '31. 🌴 г. Геленджик · Бухта Ривьера',  sub: 'Прибойная ул. · 176 км ЮЗ', px: -76931, pz: 49455, rad: 2800 },
  { id: 'd32', name: '32. 🏖 г. Анапа · Золотой пляж',       sub: 'Анапский маяк · 177 км Запад', px: -137195, pz: 12497, rad: 2800 },
];

function loadGarageState() {
  try {
    const raw = localStorage.getItem(GARAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return {
        carId: GARAGE_CARS.some(c => c.id === p.carId) ? p.carId : 'ferrari',
        paintId: PAINT_COLORS.some(c => c.id === p.paintId) ? p.paintId : 'stock',
        rimId: RIM_FINISHES.some(r => r.id === p.rimId) ? p.rimId : 'stock',
        tintId: TINT_LEVELS.some(t => t.id === p.tintId) ? p.tintId : 'stock',
        smokeId: SMOKE_COLORS.some(s => s.id === p.smokeId) ? p.smokeId : 'stock',
        finishId: PAINT_FINISHES.some(f => f.id === p.finishId) ? p.finishId : 'gloss',
        exhaustId: EXHAUST_MODES.some(e => e.id === p.exhaustId) ? p.exhaustId : 'stock',
        liveryId: LIVERY_STYLES.some(l => l.id === p.liveryId) ? p.liveryId : 'none',
        spoilerOn: Boolean(p.spoilerOn),
        caliperId: CALIPER_COLORS.some(c => c.id === p.caliperId) ? p.caliperId : 'brembo_red',
        bulbId: HEADLIGHT_TINTS.some(b => b.id === p.bulbId) ? p.bulbId : 'stock',
        owned: Array.isArray(p.owned) ? Array.from(new Set(['ferrari', 'skyline', ...p.owned])) : ['ferrari', 'skyline'],
        visited: Array.isArray(p.visited) ? p.visited : [],
        allBonusClaimed: Boolean(p.allBonusClaimed),
        bestDrift: Number(p.bestDrift) || 0,
        tuning: {
          engine: Math.max(0, Math.min(3, Number(p.tuning?.engine) || 0)),
          nitro: Math.max(0, Math.min(2, Number(p.tuning?.nitro) || 0)),
          drift: Math.max(0, Math.min(1, Number(p.tuning?.drift) || 0)),
        },
      };
    }
  } catch {}
  return {
    carId: 'ferrari',
    paintId: 'stock',
    rimId: 'stock',
    tintId: 'stock',
    smokeId: 'stock',
    finishId: 'gloss',
    exhaustId: 'stock',
    liveryId: 'none',
    spoilerOn: false,
    caliperId: 'brembo_red',
    bulbId: 'stock',
    owned: ['ferrari', 'skyline'],
    visited: [],
    allBonusClaimed: false,
    bestDrift: 0,
    tuning: { engine: 0, nitro: 0, drift: 0 },
  };
}

function saveGarageState(st) {
  try { localStorage.setItem(GARAGE_KEY, JSON.stringify(st)); } catch {}
}

// Cache loaded studio GLB scenes so switching cars in Garage is instant after first load!
const glbCache = new Map();
let cachedShadowMat = null;

function getShadowMat() {
  if (cachedShadowMat) return cachedShadowMat;
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 14, 64, 64, 64);
  g.addColorStop(0.0, 'rgba(4,7,12,0.82)');
  g.addColorStop(0.62, 'rgba(4,7,12,0.44)');
  g.addColorStop(1.0, 'rgba(4,7,12,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  cachedShadowMat = new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(c),
    transparent: true,
    depthWrite: false,
  });
  return cachedShadowMat;
}

/**
 * Load & normalize a real high-poly Studio PBR GLB car model:
 * - Scales to exact real-world length (4.52m..4.92m) and aligns tires flush to y=0
 * - Preserves all sculpted details, clearcoat paint, glass, interior, brake discs & rims
 * - Exposes live repainting (`setPaint(hexOrNull)`) & wheel spin/steering nodes!
 */
export async function loadPlayableGlbCar(carId, paintHex, gltfLoader, ferrariTemplate, makeFerrariInstance) {
  const spec = GARAGE_CARS.find(c => c.id === carId) || GARAGE_CARS[0];

  if (spec.id === 'ferrari' && ferrariTemplate && makeFerrariInstance) {
    const defaultHex = 0x16448a;
    const inst = makeFerrariInstance(ferrariTemplate, paintHex ?? defaultHex, true);
    inst.setPaint = hex => {
      const col = hex ?? defaultHex;
      inst.car.traverse(n => {
        if (n.isMesh && n.material && !Array.isArray(n.material)) {
          if (n.material.color && n.name.toLowerCase().includes('body')) {
            n.material.color.setHex(col);
          }
        }
      });
    };
    inst.setFinish = fin => {
      if (!fin) return;
      inst.car.traverse(n => {
        if (n.isMesh && n.material && !Array.isArray(n.material) && n.name.toLowerCase().includes('body')) {
          if ('metalness' in n.material) n.material.metalness = fin.metal;
          if ('roughness' in n.material) n.material.roughness = fin.rough;
          if ('clearcoat' in n.material) n.material.clearcoat = fin.clearcoat;
          if ('clearcoatRoughness' in n.material) n.material.clearcoatRoughness = fin.ccRough;
          n.material.needsUpdate = true;
        }
      });
    };
    inst.setRim = rim => {
      inst.car.traverse(n => {
        if (!n.isMesh || !n.material || Array.isArray(n.material)) return;
        const nm = (n.name || '').toLowerCase();
        const mn = (n.material.name || '').toLowerCase();
        if ((nm.includes('rim') || nm.includes('wheel') || mn.includes('rim') || mn.includes('alloy')) &&
            !nm.includes('tire') && !nm.includes('tyre') && !mn.includes('tire') && !mn.includes('rubber')) {
          if (!n.userData._origRimCol && n.material.color) n.userData._origRimCol = n.material.color.clone();
          if (rim?.hex == null) {
            if (n.userData._origRimCol) n.material.color.copy(n.userData._origRimCol);
          } else {
            n.material.color.setHex(rim.hex);
            if ('metalness' in n.material) n.material.metalness = rim.metal;
            if ('roughness' in n.material) n.material.roughness = rim.rough;
          }
        }
      });
    };
    inst.setTint = tint => {
      inst.car.traverse(n => {
        if (!n.isMesh || !n.material || Array.isArray(n.material)) return;
        const nm = (n.name || '').toLowerCase();
        const mn = (n.material.name || '').toLowerCase();
        if (nm.includes('glass') || nm.includes('wind') || mn.includes('glass') || mn.includes('window')) {
          if (n.material.color) n.material.color.setHex(tint.color);
          n.material.transparent = true;
          n.material.opacity = tint.opacity;
          if ('roughness' in n.material) n.material.roughness = tint.rough;
        }
      });
    };
    return inst;
  }

  let baseScene = glbCache.get(spec.id);
  if (!baseScene) {
    const gltf = await new Promise((res, rej) => gltfLoader.load(spec.glb, res, undefined, rej));
    baseScene = gltf.scene;
    glbCache.set(spec.id, baseScene);
  }

  const clone = baseScene.clone(true);
  // Clone materials so repainting one car never mutates the cached template
  const paintMaterials = [];
  const rimMaterials = [];
  const glassMaterials = [];
  const origColors = new Map();
  const wheels = [];
  const frontWheels = [];
  const seenWheelObjs = new Set();

  clone.traverse(obj => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      if (obj.material) {
        if (Array.isArray(obj.material)) {
          obj.material = obj.material.map(m => m.clone());
        } else {
          obj.material = obj.material.clone();
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        const onm = (obj.name || '').toLowerCase();
        for (const m of mats) {
          const mn = (m.name || '').toLowerCase();
          // Identify studio body clearcoat paint material (`paint-0`, `body`, etc.)
          if (mn === 'paint-0' || mn.startsWith('paint') || mn === 'body') {
            if (!origColors.has(m)) {
              origColors.set(m, m.color.clone());
              paintMaterials.push(m);
            }
            // Enhance clearcoat brilliance under our Krasnodar daytime/night PMREM sky
            if ('clearcoat' in m) {
              m.clearcoat = Math.max(m.clearcoat || 0, 0.95);
              m.clearcoatRoughness = Math.min(m.clearcoatRoughness ?? 0.1, 0.08);
            }
            m.envMapIntensity = Math.max(m.envMapIntensity ?? 1.0, 1.15);
          } else if (
            (mn.includes('rim') || mn.includes('alloy') || mn.includes('wheel') || mn.includes('chrome') || onm.includes('rim')) &&
            !mn.includes('tire') && !mn.includes('tyre') && !mn.includes('rubber') && !onm.includes('tire') && !onm.includes('tyre')
          ) {
            if (!origColors.has(m) && m.color) {
              origColors.set(m, m.color.clone());
              rimMaterials.push(m);
            }
          } else if (
            (mn.includes('glass') || mn.includes('window') || mn.includes('windshield') || onm.includes('glass') || onm.includes('window')) &&
            !mn.includes('headlight') && !mn.includes('taillight') && !mn.includes('lamp')
          ) {
            glassMaterials.push(m);
          }
        }
      }
    }
    const nm = (obj.name || '').toLowerCase();
    if ((nm.startsWith('wheel') || nm.includes('wheel_') || nm.includes('wheel-')) && !seenWheelObjs.has(obj)) {
      // Only animate wheels whose local geometry pivot is actually centered on the wheel axle (prevents baked-origin GLB wheels from orbiting through the roof!)
      let centeredPivot = false;
      if (obj.isMesh && obj.geometry) {
        obj.geometry.computeBoundingBox();
        const bb = obj.geometry.boundingBox;
        if (bb) {
          const c = bb.getCenter(new THREE.Vector3());
          const sz = bb.getSize(new THREE.Vector3());
          if (c.length() < Math.max(sz.x, sz.y, sz.z) * 0.32) centeredPivot = true;
        }
      }
      if (centeredPivot) {
        seenWheelObjs.add(obj);
        wheels.push(obj);
        if (nm.includes('fl') || nm.includes('fr') || nm.includes('front')) frontWheels.push(obj);
      }
    }
  });

  // Normalize exact scale & ground placement using Box3 so tires sit flush on y = 0!
  clone.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(clone);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const maxHoriz = Math.max(size.x, size.z) || 1;
  const scale = spec.targetLength / maxHoriz;

  const root = new THREE.Group();
  const inner = new THREE.Group();
  clone.scale.setScalar(scale);
  clone.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
  inner.add(clone);
  inner.rotation.y = spec.rotY || 0;
  root.add(inner);

  // Soft AO ground contact shadow gluing tires to the road
  const shW = Math.min(2.65, (Math.min(size.x, size.z) * scale) * 1.24);
  const shL = spec.targetLength * 1.12;
  const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(shW, shL), getShadowMat());
  shadowPlane.rotation.x = -Math.PI * 0.5;
  shadowPlane.position.y = 0.035;
  root.add(shadowPlane);

  // Subtle balanced rear taillight glow (no blinding ground blowout!)
  const tailGlow = new THREE.PointLight(0xff1e10, 2.8, 6.5, 2.0);
  tailGlow.position.set(0, 0.72, spec.targetLength * 0.52);
  root.add(tailGlow);

  const setPaint = hex => {
    for (const m of paintMaterials) {
      if (hex == null) {
        const orig = origColors.get(m);
        if (orig) m.color.copy(orig);
      } else {
        m.color.setHex(hex);
      }
    }
  };

  const setRim = rim => {
    for (const m of rimMaterials) {
      if (!rim || rim.hex == null) {
        const orig = origColors.get(m);
        if (orig) m.color.copy(orig);
      } else {
        m.color.setHex(rim.hex);
        if ('metalness' in m) m.metalness = rim.metal;
        if ('roughness' in m) m.roughness = rim.rough;
      }
    }
  };

  const setTint = tint => {
    for (const m of glassMaterials) {
      if (m.color) m.color.setHex(tint.color);
      m.transparent = true;
      m.opacity = tint.opacity;
      if ('roughness' in m) m.roughness = tint.rough;
    }
  };
  const setFinish = fin => {
    if (!fin) return;
    for (const m of paintMaterials) {
      if ('metalness' in m) m.metalness = fin.metal;
      if ('roughness' in m) m.roughness = fin.rough;
      if ('clearcoat' in m) m.clearcoat = fin.clearcoat;
      if ('clearcoatRoughness' in m) m.clearcoatRoughness = fin.ccRough;
      m.needsUpdate = true;
    }
  };

  if (paintHex != null) setPaint(paintHex);

  return {
    car: root,
    wheels,
    frontWheels,
    setPaint,
    setRim,
    setTint,
    setFinish,
  };
}

/**
 * Manages Garage UI, car unlocks/test-drives, paint & rim styling, live Drift-Combo banking & 25-District Quest!
 */
export class GarageAndQuestManager {
  constructor({ onSelectCar, onSelectPaint, onSelectFinish, onSelectLivery, onToggleSpoiler, onSelectCaliper, onSelectBulb, onSelectRim, onSelectTint, onSelectNeon, getActiveNeonId, onRouteDistrict, getMoney, addMoney, onToast, onChime }) {
    this.state = loadGarageState();
    this.onSelectCar = onSelectCar;
    this.onSelectPaint = onSelectPaint;
    this.onSelectFinish = onSelectFinish || (() => {});
    this.onSelectLivery = onSelectLivery || (() => {});
    this.onToggleSpoiler = onToggleSpoiler || (() => {});
    this.onSelectCaliper = onSelectCaliper || (() => {});
    this.onSelectBulb = onSelectBulb || (() => {});
    this.onSelectRim = onSelectRim || (() => {});
    this.onSelectTint = onSelectTint || (() => {});
    this.onSelectNeon = onSelectNeon || (() => {});
    this.getActiveNeonId = getActiveNeonId || (() => 'off');
    this.onRouteDistrict = onRouteDistrict;
    this.getMoney = getMoney;
    this.addMoney = addMoney;
    this.onToast = onToast || (() => {});
    this.onChime = onChime || (() => {});

    this.modal = document.getElementById('garageModal');
    this.open = false;

    this.driftScore = 0;
    this.driftTime = 0;
    this.driftIdle = 0;
    this.driftMult = 1;
    this.questCheckAcc = 0;

    this._bindUI();
    this.render();
  }

  getTuningBonus() {
    const t = this.state.tuning || { engine: 0, nitro: 0, drift: 0 };
    const eng = TUNING_UPGRADES[0];
    const nit = TUNING_UPGRADES[1];
    const drf = TUNING_UPGRADES[2];
    return {
      engineMult: eng.mults[t.engine] || 1.0,
      nitroBurnMult: nit.burnMults[t.nitro] || 1.0,
      nitroRegenMult: nit.regenMults[t.nitro] || 1.0,
      driftAngleMult: drf.driftMults[t.drift] || 1.0,
      driftCashMult: drf.cashMults[t.drift] || 1.0,
    };
  }

  getActiveCarSpec() {
    const base = GARAGE_CARS.find(c => c.id === this.state.carId) || GARAGE_CARS[0];
    const b = this.getTuningBonus();
    return {
      ...base,
      maxSpeed: base.maxSpeed * b.engineMult,
      turboSpeed: base.turboSpeed * b.engineMult,
      accel: base.accel * b.engineMult,
      turboAccel: base.turboAccel * b.engineMult,
      driftMult: base.driftMult * b.driftAngleMult,
    };
  }

  buyUpgrade(upgradeId, freeTest = false) {
    const up = TUNING_UPGRADES.find(u => u.id === upgradeId);
    if (!up) return false;
    const cur = this.state.tuning[upgradeId] || 0;
    const next = cur + 1;
    if (next >= up.stages.length) {
      this.onToast(`${up.name}: уже установлен максимум (${up.stages[cur]})!`);
      return false;
    }
    const cost = up.prices[next];
    if (!freeTest) {
      const bal = this.getMoney();
      if (bal < cost) {
        this.onToast(`Для «${up.stages[next]}» нужно ${cost.toLocaleString('ru-RU')} ₽ (у вас ${bal.toLocaleString('ru-RU')} ₽)`);
        return false;
      }
      this.addMoney(-cost);
    }
    this.state.tuning[upgradeId] = next;
    saveGarageState(this.state);
    this.onChime();
    this.onToast(`Тюнинг установлен: ${up.name} · ${up.stages[next]}!`);
    this.render();
    return true;
  }

  getActivePaintSpec() {
    return PAINT_COLORS.find(p => p.id === this.state.paintId) || PAINT_COLORS[0];
  }

  getActiveRimSpec() {
    return RIM_FINISHES.find(r => r.id === this.state.rimId) || RIM_FINISHES[0];
  }

  getActiveTintSpec() {
    return TINT_LEVELS.find(t => t.id === this.state.tintId) || TINT_LEVELS[0];
  }

  getActiveSmokeHex() {
    return (SMOKE_COLORS.find(s => s.id === this.state.smokeId) || SMOKE_COLORS[0]).hex;
  }

  getActiveFinishSpec() {
    return PAINT_FINISHES.find(f => f.id === this.state.finishId) || PAINT_FINISHES[0];
  }

  getActiveExhaustSpec() {
    return EXHAUST_MODES.find(e => e.id === this.state.exhaustId) || EXHAUST_MODES[0];
  }

  getActiveLiverySpec() {
    return LIVERY_STYLES.find(l => l.id === this.state.liveryId) || LIVERY_STYLES[0];
  }

  getActiveCaliperSpec() {
    return CALIPER_COLORS.find(c => c.id === this.state.caliperId) || CALIPER_COLORS[0];
  }

  getActiveBulbSpec() {
    return HEADLIGHT_TINTS.find(b => b.id === this.state.bulbId) || HEADLIGHT_TINTS[0];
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
      this.onToast(`Загрузка тест-драйва: ${spec.name}…`);
    }
    this.state.carId = carId;
    saveGarageState(this.state);
    this.onSelectCar(spec, this.getActivePaintSpec());
    this.render();
  }

  cycleOwnedCar(dir = 1) {
    const ownedIds = this.state.owned.filter(id => GARAGE_CARS.some(c => c.id === id));
    if (ownedIds.length <= 1) {
      this.onToast('Откройте ещё авто в Гараже (B) для быстрого переключения [ / ]');
      return;
    }
    const cur = ownedIds.indexOf(this.state.carId);
    const nextIdx = (cur >= 0 ? cur + dir + ownedIds.length : 0) % ownedIds.length;
    const nextId = ownedIds[nextIdx];
    const spec = GARAGE_CARS.find(c => c.id === nextId);
    this.selectCar(nextId, false);
    if (spec) this.onToast(`Авто [${nextIdx + 1}/${ownedIds.length}]: ${spec.name}`);
  }

  selectPaint(paintId) {
    const p = PAINT_COLORS.find(x => x.id === paintId);
    if (!p) return;
    this.state.paintId = paintId;
    saveGarageState(this.state);
    this.onSelectPaint(p);
    this.render();
  }

  selectRim(rimId) {
    const r = RIM_FINISHES.find(x => x.id === rimId);
    if (!r) return;
    this.state.rimId = rimId;
    saveGarageState(this.state);
    this.onSelectRim(r);
    this.onToast(r.name);
    this.render();
  }

  selectTint(tintId) {
    const t = TINT_LEVELS.find(x => x.id === tintId);
    if (!t) return;
    this.state.tintId = tintId;
    saveGarageState(this.state);
    this.onSelectTint(t);
    this.onToast(`Тонировка 123: ${t.name}`);
    this.render();
  }

  selectSmoke(smokeId) {
    const s = SMOKE_COLORS.find(x => x.id === smokeId);
    if (!s) return;
    this.state.smokeId = smokeId;
    saveGarageState(this.state);
    this.onToast(s.name);
    this.render();
  }

  selectFinish(finishId) {
    const f = PAINT_FINISHES.find(x => x.id === finishId);
    if (!f) return;
    this.state.finishId = finishId;
    saveGarageState(this.state);
    this.onSelectFinish(f);
    this.onToast(`Покрытие кузова: ${f.name}`);
    this.render();
  }

  selectExhaust(exhaustId) {
    const e = EXHAUST_MODES.find(x => x.id === exhaustId);
    if (!e) return;
    this.state.exhaustId = exhaustId;
    saveGarageState(this.state);
    this.onToast(`Звук мотора: ${e.name}`);
    this.render();
  }

  selectLivery(liveryId) {
    const l = LIVERY_STYLES.find(x => x.id === liveryId);
    if (!l) return;
    this.state.liveryId = liveryId;
    saveGarageState(this.state);
    this.onSelectLivery(l);
    this.onToast(`Винил / Полосы: ${l.name}`);
    this.render();
  }

  toggleSpoiler() {
    this.state.spoilerOn = !this.state.spoilerOn;
    saveGarageState(this.state);
    this.onToggleSpoiler(this.state.spoilerOn);
    this.onToast(this.state.spoilerOn ? 'Аэродинамика: Карбон GT3 Спойлер установлен!' : 'Спойлер снят (Сток)');
    this.render();
  }

  selectCaliper(caliperId) {
    const c = CALIPER_COLORS.find(x => x.id === caliperId);
    if (!c) return;
    this.state.caliperId = caliperId;
    saveGarageState(this.state);
    this.onSelectCaliper(c);
    this.onToast(c.name);
    this.render();
  }

  selectBulb(bulbId) {
    const b = HEADLIGHT_TINTS.find(x => x.id === bulbId);
    if (!b) return;
    this.state.bulbId = bulbId;
    saveGarageState(this.state);
    this.onSelectBulb(b);
    this.onToast(b.name);
    this.render();
  }

  applyPreset(presetId) {
    const pr = GARAGE_PRESETS.find(p => p.id === presetId);
    if (!pr) return;
    this.state.paintId = pr.paintId;
    this.state.finishId = pr.finishId;
    this.state.rimId = pr.rimId;
    this.state.caliperId = pr.caliperId;
    this.state.tintId = pr.tintId;
    this.state.bulbId = pr.bulbId;
    this.state.liveryId = pr.liveryId;
    this.state.spoilerOn = pr.spoilerOn;
    this.state.smokeId = pr.smokeId;
    this.state.exhaustId = pr.exhaustId;
    saveGarageState(this.state);
    this.onSelectPaint(this.getActivePaintSpec());
    this.onSelectFinish(this.getActiveFinishSpec());
    this.onSelectRim(this.getActiveRimSpec());
    this.onSelectCaliper(this.getActiveCaliperSpec());
    this.onSelectTint(this.getActiveTintSpec());
    this.onSelectBulb(this.getActiveBulbSpec());
    this.onSelectLivery(this.getActiveLiverySpec());
    this.onToggleSpoiler(this.state.spoilerOn);
    this.onSelectNeon(pr.neonId);
    this.onChime();
    this.onToast(`✨ Пресет Гаража 123 применён: ${pr.name}!`);
    this.render();
  }

  randomizeBuild() {
    const pick = arr => arr[Math.floor(Math.random() * arr.length)];
    this.state.paintId = pick(PAINT_COLORS).id;
    this.state.finishId = pick(PAINT_FINISHES).id;
    this.state.rimId = pick(RIM_FINISHES).id;
    this.state.caliperId = pick(CALIPER_COLORS).id;
    this.state.tintId = pick(TINT_LEVELS).id;
    this.state.bulbId = pick(HEADLIGHT_TINTS).id;
    this.state.liveryId = pick(LIVERY_STYLES).id;
    this.state.spoilerOn = Math.random() > 0.45;
    this.state.smokeId = pick(SMOKE_COLORS).id;
    this.state.exhaustId = pick(EXHAUST_MODES).id;
    const neonPick = pick(NEON_SWATCHES);
    saveGarageState(this.state);
    this.onSelectPaint(this.getActivePaintSpec());
    this.onSelectFinish(this.getActiveFinishSpec());
    this.onSelectRim(this.getActiveRimSpec());
    this.onSelectCaliper(this.getActiveCaliperSpec());
    this.onSelectTint(this.getActiveTintSpec());
    this.onSelectBulb(this.getActiveBulbSpec());
    this.onSelectLivery(this.getActiveLiverySpec());
    this.onToggleSpoiler(this.state.spoilerOn);
    this.onSelectNeon(neonPick.id);
    this.onChime();
    this.onToast(`🎲 Случайный шоу-билд: ${this.getActivePaintSpec().name} + ${this.getActiveFinishSpec().name}!`);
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

  update(dt, wx, wz, speed, isDrifting, onFoot, driftAngle = 0) {
    this.driftAngleDeg = Math.round(Math.abs(driftAngle) * (180 / Math.PI));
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
          const bonus = this.getTuningBonus().driftCashMult;
          const payout = Math.max(50, Math.round((pts * 0.35 * bonus) / 10) * 10);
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
          this.onToast(`Открыт район: ${d.name} (${this.state.visited.length}/${QUEST_DISTRICTS.length}) · +1 000 ₽!`);
          changed = true;
        }
      }
      if (changed && this.state.visited.length >= QUEST_DISTRICTS.length && !this.state.allBonusClaimed) {
        this.state.allBonusClaimed = true;
        this.addMoney(5000);
        this.onToast(`ВСЕ ${QUEST_DISTRICTS.length} РАЙОНОВ КРАСНОДАРА ОТКРЫТЫ! Бонус +5 000 ₽!`);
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
      el.classList.toggle('fever', this.driftMult >= 3);
      const ang = this.driftAngleDeg ? ` · ${this.driftAngleDeg}°` : '';
      el.textContent = `🔥 ДРИФТ x${this.driftMult}${ang} · ${Math.round(this.driftScore)} очк.`;
    } else {
      el.classList.remove('show', 'fever');
    }
  }

  render() {
    const balEl = document.getElementById('garageBalance');
    const carsEl = document.getElementById('garageCars');
    const paintsEl = document.getElementById('garagePaints');
    const rimsEl = document.getElementById('garageRims');
    const neonsEl = document.getElementById('garageNeons');
    const smokesEl = document.getElementById('garageSmokes');
    const tintsEl = document.getElementById('garageTints');
    const tuneEl = document.getElementById('garageTuning');
    const questEl = document.getElementById('garageQuests');
    const questProgEl = document.getElementById('garageQuestProg');
    if (!carsEl || !paintsEl || !questEl) return;

    const money = this.getMoney();
    const engMult = this.getTuningBonus().engineMult;
    if (balEl) balEl.textContent = `${money.toLocaleString('ru-RU')} ₽ · Рекорд дрифта: ${this.state.bestDrift}`;
    if (questProgEl) questProgEl.textContent = `${this.state.visited.length} / ${QUEST_DISTRICTS.length} районов`;

    carsEl.innerHTML = '';
    for (const c of GARAGE_CARS) {
      const owned = this.state.owned.includes(c.id);
      const active = this.state.carId === c.id;
      const card = document.createElement('div');
      card.className = 'g-car' + (active ? ' active' : '');
      const topKmh = Math.round(c.turboSpeed * engMult * 3.6);
      const liveHp = Math.round((c.hp || 450) * engMult);
      const driftB = this.getTuningBonus().driftAngleMult;
      const spdBase = Math.min(100, Math.round((c.turboSpeed / 56) * 76));
      const spdTune = Math.min(100 - spdBase, Math.round((engMult - 1) * 75));
      const accBase = Math.min(100, Math.round((c.turboAccel / 36) * 76));
      const accTune = Math.min(100 - accBase, Math.round((engMult - 1) * 75));
      const drfBase = Math.min(100, Math.round((c.driftMult / 3.2) * 80));
      const drfTune = Math.min(100 - drfBase, Math.round((driftB - 1) * 90));
      card.innerHTML = `
        <div class="g-car-top">
          <div><div class="g-car-name">${c.name}</div><div class="g-car-tag">${c.tag}</div></div>
          <div class="g-car-spd">${liveHp} л.с. · ${topKmh} км/ч</div>
        </div>
        <div class="g-car-desc">${c.desc}</div>
        <div class="g-bars">
          <div class="g-bar-row"><span>Скорость</span><div class="g-bar-tr"><i style="width:${spdBase}%"></i><b style="left:${spdBase}%;width:${spdTune}%"></b></div></div>
          <div class="g-bar-row"><span>Разгон</span><div class="g-bar-tr"><i style="width:${accBase}%"></i><b style="left:${accBase}%;width:${accTune}%"></b></div></div>
          <div class="g-bar-row"><span>Дрифт</span><div class="g-bar-tr"><i style="width:${drfBase}%"></i><b style="left:${drfBase}%;width:${drfTune}%"></b></div></div>
        </div>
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

    const presEl = document.getElementById('garagePresets');
    if (presEl) {
      presEl.innerHTML = '';
      for (const pr of GARAGE_PRESETS) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'g-btn';
        b.style.borderColor = 'rgba(255,214,110,.45)';
        b.textContent = pr.name;
        b.onclick = () => this.applyPreset(pr.id);
        presEl.appendChild(b);
      }
      const rnd = document.createElement('button');
      rnd.type = 'button';
      rnd.className = 'g-btn';
      rnd.style.borderColor = 'rgba(56,224,255,.55)';
      rnd.style.color = '#9ef4ff';
      rnd.textContent = '🎲 Случайный билд';
      rnd.onclick = () => this.randomizeBuild();
      presEl.appendChild(rnd);
    }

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

    if (rimsEl) {
      rimsEl.innerHTML = '';
      for (const r of RIM_FINISHES) {
        const sw = document.createElement('button');
        sw.type = 'button';
        sw.className = 'g-swatch' + (this.state.rimId === r.id ? ' active' : '');
        sw.style.background = r.css;
        sw.title = r.name;
        sw.onclick = () => this.selectRim(r.id);
        rimsEl.appendChild(sw);
      }
      for (const cal of CALIPER_COLORS) {
        const sw = document.createElement('button');
        sw.type = 'button';
        sw.className = 'g-swatch' + (this.state.caliperId === cal.id ? ' active' : '');
        sw.style.background = cal.css;
        sw.style.borderRadius = '6px';
        sw.title = cal.name;
        sw.onclick = () => this.selectCaliper(cal.id);
        rimsEl.appendChild(sw);
      }
    }

    if (neonsEl) {
      neonsEl.innerHTML = '';
      const activeNeon = this.getActiveNeonId();
      for (const n of NEON_SWATCHES) {
        const sw = document.createElement('button');
        sw.type = 'button';
        sw.className = 'g-swatch' + (activeNeon === n.id ? ' active' : '');
        sw.style.background = n.css;
        sw.title = n.name;
        sw.onclick = () => {
          this.onSelectNeon(n.id);
          this.render();
        };
        neonsEl.appendChild(sw);
      }
    }

    if (smokesEl) {
      smokesEl.innerHTML = '';
      for (const s of SMOKE_COLORS) {
        const sw = document.createElement('button');
        sw.type = 'button';
        sw.className = 'g-swatch' + (this.state.smokeId === s.id ? ' active' : '');
        sw.style.background = s.css;
        sw.title = s.name;
        sw.onclick = () => this.selectSmoke(s.id);
        smokesEl.appendChild(sw);
      }
    }

    if (tintsEl) {
      tintsEl.innerHTML = '';
      for (const tl of TINT_LEVELS) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'g-btn' + (this.state.tintId === tl.id ? ' active' : '');
        b.textContent = tl.name;
        b.onclick = () => this.selectTint(tl.id);
        tintsEl.appendChild(b);
      }
      for (const hb of HEADLIGHT_TINTS) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'g-btn' + (this.state.bulbId === hb.id ? ' active' : '');
        b.textContent = hb.name;
        b.onclick = () => this.selectBulb(hb.id);
        tintsEl.appendChild(b);
      }
    }

    const finEl = document.getElementById('garageFinishes');
    if (finEl) {
      finEl.innerHTML = '';
      for (const f of PAINT_FINISHES) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'g-btn' + (this.state.finishId === f.id ? ' active' : '');
        b.textContent = f.name;
        b.onclick = () => this.selectFinish(f.id);
        finEl.appendChild(b);
      }
    }

    const exhEl = document.getElementById('garageExhausts');
    if (exhEl) {
      exhEl.innerHTML = '';
      for (const ex of EXHAUST_MODES) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'g-btn' + (this.state.exhaustId === ex.id ? ' active' : '');
        b.textContent = ex.name;
        b.onclick = () => this.selectExhaust(ex.id);
        exhEl.appendChild(b);
      }
    }

    const livEl = document.getElementById('garageLiveries');
    if (livEl) {
      livEl.innerHTML = '';
      for (const lv of LIVERY_STYLES) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'g-btn' + (this.state.liveryId === lv.id ? ' active' : '');
        b.textContent = lv.name;
        b.onclick = () => this.selectLivery(lv.id);
        livEl.appendChild(b);
      }
      const spBtn = document.createElement('button');
      spBtn.type = 'button';
      spBtn.className = 'g-btn' + (this.state.spoilerOn ? ' active' : '');
      spBtn.textContent = this.state.spoilerOn ? '✓ Спойлер GT3' : '+ Спойлер GT3';
      spBtn.onclick = () => this.toggleSpoiler();
      livEl.appendChild(spBtn);
    }

    if (tuneEl) {
      tuneEl.innerHTML = '';
      for (const u of TUNING_UPGRADES) {
        const lvl = this.state.tuning[u.id] || 0;
        const maxLvl = u.stages.length - 1;
        const card = document.createElement('div');
        card.className = 'g-tune' + (lvl >= maxLvl ? ' maxed' : '');
        card.innerHTML = `
          <div class="g-tune-top">
            <span class="g-tune-name">${u.name}</span>
            <span class="g-tune-lvl">${u.stages[lvl]}</span>
          </div>
          <div class="g-tune-desc">${u.desc}</div>
        `;
        const btn = document.createElement('button');
        btn.type = 'button';
        if (lvl >= maxLvl) {
          btn.className = 'g-btn active';
          btn.textContent = '✓ МАКС';
        } else {
          const nextCost = u.prices[lvl + 1];
          btn.className = 'g-btn primary';
          btn.textContent = `${u.stages[lvl + 1]} · ${nextCost.toLocaleString('ru-RU')} ₽`;
          btn.onclick = () => this.buyUpgrade(u.id, false);
        }
        card.appendChild(btn);
        tuneEl.appendChild(card);
      }
    }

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

  getNearestUnvisitedDistrict(x, z) {
    let best = null, bestD = Infinity;
    for (const d of QUEST_DISTRICTS) {
      if (this.state.visited.includes(d.id)) continue;
      const wx = d.px, wz = d.pz + PARK_TO_WORLD_Z;
      const dist = Math.hypot(wx - x, wz - z);
      if (dist < bestD) { bestD = dist; best = { wx, wz, dist, name: d.name }; }
    }
    return best;
  }
}
