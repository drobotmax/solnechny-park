import { PARK_TO_WORLD_Z } from './elevation.js?v=196';

const STORAGE_KEY = 'krasnodar3d_trials_v1';

/**
 * 3 Official GTA 6 Time-Trial Speedrun Challenges across Krasnodar & Black Sea Riviera (?v=196):
 * Gold / Silver / Bronze medal tiers + persistent localStorage best times!
 */
export const TIME_TRIALS = [
  {
    id: 'krasnaya_sprint',
    name: 'Спринт по ул. Красной',
    sub: 'Пушкинская пл. → Аврора (3.7 км по прямой)',
    kind: 'point',
    start: { x: -6360, z: -985 + PARK_TO_WORLD_Z, yaw: 0.06, name: 'Старт: Пушкинская пл.' },
    goal:  { x: -5908, z: -4620 + PARK_TO_WORLD_Z, name: 'Финиш: Кинотеатр «Аврора»' },
    radius: 65,
    gold: 44, silver: 60, bronze: 85,
    rewards: { gold: 8000, silver: 4000, bronze: 2000 },
  },
  {
    id: 'krr_0_200',
    name: 'ВПП KRR · 0–200 км/ч',
    sub: 'Разгонись с места до 200 км/ч на ВПП Аэропорта (Shift = N2O)',
    kind: 'speed',
    start: { x: 6850, z: -2432 + PARK_TO_WORLD_Z, yaw: -0.920, name: 'ВПП Аэропорта KRR' },
    targetKmh: 200,
    gold: 8.5, silver: 12.5, bronze: 18.0,
    rewards: { gold: 10000, silver: 5000, bronze: 2500 },
  },
  {
    id: 'riviera_express',
    name: 'Ривьера-Экспресс',
    sub: 'Геленджик → Новороссийск · Крейсер «Кутузов»',
    kind: 'point',
    start: { x: -76930.9, z: 49455.0 + PARK_TO_WORLD_Z, yaw: 1.55, name: 'Старт: Геленджикская бухта' },
    goal:  { x: -100006.7, z: 32014.3 + PARK_TO_WORLD_Z, name: 'Финиш: Крейсер «Михаил Кутузов»' },
    radius: 260,
    gold: 260, silver: 360, bronze: 500,
    rewards: { gold: 20000, silver: 10000, bronze: 5000 },
  },
  {
    id: 'galitsky_krasnaya',
    name: 'Парк Галицкого → ул. Красная',
    sub: 'Скоростной прорыв от Стадиона Краснодар к Театральной площади (5.2 км)',
    kind: 'point',
    start: { x: -1820, z: -3975 + PARK_TO_WORLD_Z, yaw: 0.87, name: 'Старт: Парк Галицкого' },
    goal:  { x: -6185, z: -3102 + PARK_TO_WORLD_Z, name: 'Финиш: Театральная площадь' },
    radius: 85,
    gold: 68, silver: 92, bronze: 125,
    rewards: { gold: 12000, silver: 6000, bronze: 3000 },
  },
  {
    id: 'anapa_novoros_sunset',
    name: 'Анапа → Новороссийск · Закат',
    sub: 'Прибрежный спидран от Золотого пляжа к Цемесской бухте Чёрного моря',
    kind: 'point',
    start: { x: -137194.9, z: 12497.3 + PARK_TO_WORLD_Z, yaw: 1.55, name: 'Старт: Анапа · Золотой пляж' },
    goal:  { x: -100006.7, z: 32014.3 + PARK_TO_WORLD_Z, name: 'Финиш: Новороссийск · Набережная' },
    radius: 260,
    gold: 310, silver: 420, bronze: 580,
    rewards: { gold: 25000, silver: 12500, bronze: 6000 },
  },
  {
    id: 'krr_hyperspeed_250',
    name: 'ВПП KRR · Сверхзвук 0–250 км/ч',
    sub: 'Максимальный разгон до 250 км/ч на ВПП Аэропорта (тюнинг Stage 2–3 + N2O!)',
    kind: 'speed',
    start: { x: 6850, z: -2432 + PARK_TO_WORLD_Z, yaw: -0.920, name: 'ВПП Аэропорта KRR' },
    targetKmh: 250,
    gold: 11.5, silver: 16.0, bronze: 22.0,
    rewards: { gold: 18000, silver: 9000, bronze: 4500 },
  },
  {
    id: 'm4_caucasus_run',
    name: 'М-4 «Дон»: Адыгейск → Горячий Ключ',
    sub: 'Южный скоростной перегон 40 км по федеральной трассе к предгорьям Кавказа!',
    kind: 'point',
    start: { x: 10596.7, z: 13904.1 + PARK_TO_WORLD_Z, yaw: -0.007, name: 'Старт: г. Адыгейск (М-4 Дон)' },
    goal:  { x: 6421.8, z: 41273.7 + PARK_TO_WORLD_Z, name: 'Финиш: Горячий Ключ · Кавказ' },
    radius: 260,
    gold: 280, silver: 380, bronze: 520,
    rewards: { gold: 24000, silver: 12000, bronze: 6000 },
  },
];

function loadBest() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return {};
}

function saveBest(obj) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(obj)); } catch {}
}

export class TimeTrialManager {
  constructor({ onTeleport, onRoute, addMoney, onToast, onChime, onFireworks, onStateChange } = {}) {
    this.onTeleport = onTeleport || (() => {});
    this.onRoute = onRoute || (() => {});
    this.addMoney = addMoney || (() => {});
    this.onToast = onToast || (() => {});
    this.onChime = onChime || (() => {});
    this.onFireworks = onFireworks || (() => {});
    this.onStateChange = onStateChange || (() => {});

    this.best = loadBest(); // { [id]: { time, medal } }
    this.active = null;     // { spec, elapsed, started }
  }

  getMedalCount() {
    return Object.keys(this.best).length;
  }

  start(id) {
    const spec = TIME_TRIALS.find(t => t.id === id);
    if (!spec) return false;
    this.onTeleport({ ...spec.start, mode: 'car' });
    if (spec.goal) this.onRoute(spec.goal);
    this.active = { spec, elapsed: 0, started: spec.kind !== 'speed' };
    this.onChime();
    this.onToast(`⏱ ИСПЫТАНИЕ «${spec.name}»! Золото < ${spec.gold}с · Поехали!`);
    this.onStateChange();
    return true;
  }

  cancel(silent = false) {
    if (!this.active) return;
    const n = this.active.spec.name;
    this.active = null;
    if (!silent) this.onToast(`Испытание «${n}» отменено`);
    this.onStateChange();
  }

  update(dt, { x, z, kmh }) {
    if (!this.active) return '';
    const a = this.active;
    const sp = a.spec;

    if (sp.kind === 'speed') {
      if (!a.started) {
        if (kmh > 6) a.started = true;
        else return `⏱ ${sp.name} · ГАЗ В ПОЛ до ${sp.targetKmh} км/ч! (Золото < ${sp.gold}с)`;
      }
      a.elapsed += dt;
      if (kmh >= sp.targetKmh) {
        this._finish(x, z);
        return '';
      }
      if (a.elapsed > sp.bronze + 10) {
        this.onToast(`⏱ Время испытания «${sp.name}» вышло! Попробуй с N2O и Чип-тюнингом!`);
        this.cancel(true);
        return '';
      }
      return `⏱ 0–200 км/ч · ${a.elapsed.toFixed(2)}с · ${Math.round(kmh)} / ${sp.targetKmh} км/ч`;
    }

    a.elapsed += dt;
    const dist = Math.hypot(x - sp.goal.x, z - sp.goal.z);
    if (dist <= sp.radius) {
      this._finish(x, z);
      return '';
    }
    if (a.elapsed > sp.bronze + 30) {
      this.onToast(`⏱ Время испытания «${sp.name}» вышло!`);
      this.cancel(true);
      return '';
    }
    const distTxt = dist >= 1000 ? `${(dist / 1000).toFixed(1)} км` : `${Math.round(dist)} м`;
    const medalNow = a.elapsed <= sp.gold ? '🥇' : a.elapsed <= sp.silver ? '🥈' : '🥉';
    return `⏱ ${medalNow} ${a.elapsed.toFixed(1)}с · ${sp.name} (${distTxt})`;
  }

  _finish(x, z) {
    const a = this.active;
    const sp = a.spec;
    const t = a.elapsed;
    const medal = t <= sp.gold ? 'gold' : t <= sp.silver ? 'silver' : 'bronze';
    const icon = medal === 'gold' ? '🥇 ЗОЛОТО' : medal === 'silver' ? '🥈 СЕРЕБРО' : '🥉 БРОНЗА';
    const prize = sp.rewards[medal];
    const prev = this.best[sp.id];
    const isPb = !prev || t < prev.time;
    if (isPb) {
      this.best[sp.id] = { time: Number(t.toFixed(2)), medal };
      saveBest(this.best);
    }
    this.active = null;
    this.addMoney(prize);
    this.onChime();
    if (medal === 'gold') this.onFireworks(x, z);
    this.onToast(`⏱ ${icon} · «${sp.name}»: ${t.toFixed(2)}с${isPb ? ' (РЕКОРД!)' : ''} · +${prize.toLocaleString('ru-RU')} ₽!`);
    this.onStateChange();
  }
}
