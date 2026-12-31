import { PARK_TO_WORLD_Z } from './elevation.js?v=214';

const STORAGE_KEY = 'krasnodar3d_story_v1';

/**
 * 8 Handcrafted GTA 6 Story Contracts spanning Krasnodar Center -> Airport KRR -> Black Sea Riviera!
 */
export const STORY_CONTRACTS = [
  {
    id: 'krasnaya_king',
    chapter: 'Глава 1',
    title: 'Король Красной',
    sub: 'Разгонись до 140+ км/ч и приедь на ночную сходку у Парка Галицкого',
    reward: 15000,
    gpsTarget: { x: -1830, z: -3945 + PARK_TO_WORLD_Z, name: 'Сходка 123 · Парк Галицкого' },
  },
  {
    id: 'dps_breakout',
    chapter: 'Глава 2',
    title: 'Прорыв кордона ДПС',
    sub: 'ДПС 123 объявила перехват 3★ – уйди от погони и сними розыск до 0★',
    reward: 20000,
    triggerWanted: 3,
  },
  {
    id: 'black_sea_vip',
    chapter: 'Глава 3',
    title: 'Экспресс к Чёрному морю',
    sub: 'Доставь VIP-кортеж к крейсеру «Михаил Кутузов» в Новороссийске',
    reward: 35000,
    gpsTarget: { x: -100006.7, z: 32014.3 + PARK_TO_WORLD_Z, name: 'Новороссийск · Крейсер «Михаил Кутузов»' },
  },
  {
    id: 'drift_legend',
    chapter: 'Глава 4',
    title: 'Дрифт-шоу 123',
    sub: 'Собери единую дрифт-серию на 1 200+ очков на любой улице города',
    reward: 18000,
  },
  {
    id: 'riviera_postcard',
    chapter: 'Глава 5',
    title: 'Открытка с Ривьеры',
    sub: 'Сделай открытку в Фото-режиме (P) у Чёрного моря (Новороссийск / Геленджик / Анапа)',
    reward: 25000,
  },
  {
    id: 'krr_supersonic',
    chapter: 'Глава 6',
    title: 'Сверхзвук ВПП KRR',
    sub: 'Выйди на ВПП Аэропорта Краснодар (KRR) и разгонись до 215+ км/ч (Shift = N2O)',
    reward: 22000,
    gpsTarget: { x: 6850, z: -2432 + PARK_TO_WORLD_Z, name: 'ВПП Аэропорта KRR' },
  },
  {
    id: 'gelendzhik_grand_tour',
    chapter: 'Глава 7',
    title: 'Закат в Геленджике',
    sub: 'Примчись на пальмовую набережную Геленджикской бухты (арка Ривьера)',
    reward: 30000,
    gpsTarget: { x: -76930.9, z: 49455.0 + PARK_TO_WORLD_Z, name: 'Геленджик · Бухта Ривьера' },
  },
  {
    id: 'anapa_finale',
    chapter: 'Глава 8',
    title: 'Легенда Золотого берега',
    sub: 'Примчись в Анапу на Золотой пляж и сними закатную открытку (P)',
    reward: 45000,
    gpsTarget: { x: -137194.9, z: 12497.3 + PARK_TO_WORLD_Z, name: 'Анапа · Золотой пляж' },
  },
  {
    id: 'caucasus_gateway',
    chapter: 'Глава 9',
    title: 'Ворота Кавказа',
    sub: 'Доберись по трассе М-4 «Дон» до арки Горячего Ключа у Кавказских гор',
    reward: 50000,
    gpsTarget: { x: 6421.8, z: 41273.7 + PARK_TO_WORLD_Z, name: 'Горячий Ключ · Ворота Кавказа' },
  },
  {
    id: 'kuban_king_finale',
    chapter: 'Глава 10 · Финал',
    title: 'Король Кубани 123 (Код Красный)',
    sub: 'Объявлен перехват 5★ (ОМОН + вертолёт ДПС)! Вырвись из луча прожектора и сбрось розыск до 0★',
    reward: 100000,
    triggerWanted: 5,
  },
];

function loadCompleted() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return new Set(parsed);
    }
  } catch {}
  return new Set();
}

function saveCompleted(set) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify([...set])); } catch {}
}

export class StoryContractManager {
  constructor({ onRoute, onSetWanted, addMoney, onToast, onChime, onFireworks, onStateChange } = {}) {
    this.onRoute = onRoute || (() => {});
    this.onSetWanted = onSetWanted || (() => {});
    this.addMoney = addMoney || (() => {});
    this.onToast = onToast || (() => {});
    this.onChime = onChime || (() => {});
    this.onFireworks = onFireworks || (() => {});
    this.onStateChange = onStateChange || (() => {});

    this.completed = loadCompleted();
    this.active = null; // { spec, speedHit, wantedArmed, bestSessionDrift }
  }

  getCount() {
    return this.completed.size;
  }

  startContract(id) {
    const spec = STORY_CONTRACTS.find(c => c.id === id);
    if (!spec) return false;
    this.active = {
      spec,
      speedHit: false,
      wantedArmed: false,
      bestSessionDrift: 0,
    };
    if (spec.gpsTarget) {
      this.onRoute(spec.gpsTarget);
    }
    if (spec.triggerWanted) {
      this.onSetWanted(spec.triggerWanted, `${spec.chapter}: ${spec.title}`);
      this.active.wantedArmed = true;
    }
    this.onChime();
    this.onToast(`📜 ${spec.chapter} · «${spec.title}»: ${spec.sub}`);
    this._syncBanner();
    this.onStateChange();
    return true;
  }

  cancel() {
    if (!this.active) return;
    const title = this.active.spec.title;
    this.active = null;
    this._syncBanner();
    this.onToast(`Сюжетный контракт «${title}» снят`);
    this.onStateChange();
  }

  onPhotoCaptured(wx, wz) {
    if (!this.active) return;
    if (this.active.spec.id === 'riviera_postcard') {
      if (wx < -68000) this._completeActive(wx, wz);
      else this.onToast('📜 Для «Открытки с Ривьеры» сними фото у Чёрного моря (Новороссийск, Геленджик или Анапа)!');
    } else if (this.active.spec.id === 'anapa_finale') {
      const dist = Math.hypot(wx - this.active.spec.gpsTarget.x, wz - this.active.spec.gpsTarget.z);
      if (dist < 1600) this._completeActive(wx, wz);
      else this.onToast('📜 Для Финала сними открытку в Анапе у Золотого пляжа!');
    }
  }

  update({ x, z, kmh, wantedStars, driftScore, bestDrift }) {
    if (!this.active) return;
    const id = this.active.spec.id;
    let progressText = this.active.spec.sub;

    if (id === 'krasnaya_king') {
      if (kmh >= 140) this.active.speedHit = true;
      const dist = Math.hypot(x - this.active.spec.gpsTarget.x, z - this.active.spec.gpsTarget.z);
      progressText = `${this.active.speedHit ? '✓' : '○'} 140 км/ч · ${dist < 95 ? '✓' : `${Math.round(dist)} м`} до Сходки Галицкого`;
      if (this.active.speedHit && dist < 95) {
        this._completeActive(x, z);
        return;
      }
    } else if (id === 'dps_breakout') {
      if (wantedStars >= 2) this.active.wantedArmed = true;
      progressText = wantedStars > 0
        ? `Розыск ${'★'.repeat(wantedStars)} – оторвись от ДПС или перекрасься в Гараже (B)`
        : 'Оторвался! Засчитываем прорыв…';
      if (this.active.wantedArmed && wantedStars === 0) {
        this._completeActive(x, z);
        return;
      }
    } else if (id === 'black_sea_vip') {
      const dist = Math.hypot(x - this.active.spec.gpsTarget.x, z - this.active.spec.gpsTarget.z);
      progressText = `До крейсера «Михаил Кутузов»: ${(dist / 1000).toFixed(1)} км`;
      if (dist < 280) {
        this._completeActive(x, z);
        return;
      }
    } else if (id === 'drift_legend') {
      const cur = Math.max(driftScore || 0, this.active.bestSessionDrift);
      this.active.bestSessionDrift = cur;
      progressText = `Дрифт-серия: ${Math.min(1200, Math.round(cur))} / 1 200 очк. (Space в повороте)`;
      if (cur >= 1200 || (bestDrift || 0) >= 1200) {
        this._completeActive(x, z);
        return;
      }
    } else if (id === 'riviera_postcard') {
      const atSea = x < -68000;
      progressText = atSea
        ? '✓ Вы на Чёрном море! Нажми P и сними открытку'
        : 'Отправляйся к морю (I → Новороссийск / Геленджик / Анапа) и нажми P';
    } else if (id === 'krr_supersonic') {
      const onRwy = x > 6500 && x < 11900 && z < -1800 && z > -3700;
      progressText = onRwy
        ? `На ВПП KRR · Скорость: ${Math.round(kmh)} / 215 км/ч (Shift = N2O)`
        : 'Езжай на ВПП Аэропорта KRR (или I → ВПП KRR) и разгонись до 215+ км/ч';
      if (onRwy && kmh >= 215) { this._completeActive(x, z); return; }
    } else if (id === 'gelendzhik_grand_tour') {
      const dist = Math.hypot(x - this.active.spec.gpsTarget.x, z - this.active.spec.gpsTarget.z);
      progressText = `До Геленджикской бухты: ${(dist / 1000).toFixed(1)} км`;
      if (dist < 280) { this._completeActive(x, z); return; }
    } else if (id === 'anapa_finale') {
      const dist = Math.hypot(x - this.active.spec.gpsTarget.x, z - this.active.spec.gpsTarget.z);
      progressText = dist < 1600
        ? '✓ Вы в Анапе! Нажми P и сними открытку у Золотого пляжа!'
        : `До Анапы · Золотой пляж: ${(dist / 1000).toFixed(1)} км`;
    } else if (id === 'caucasus_gateway') {
      const dist = Math.hypot(x - this.active.spec.gpsTarget.x, z - this.active.spec.gpsTarget.z);
      progressText = `До Горячего Ключа (Ворота Кавказа): ${(dist / 1000).toFixed(1)} км`;
      if (dist < 320) { this._completeActive(x, z); return; }
    } else if (id === 'kuban_king_finale') {
      if (wantedStars > 0) this.active.wantedArmed = true;
      progressText = wantedStars > 0
        ? `🚁 КОД КРАСНЫЙ ${'★'.repeat(wantedStars)} – уйди от вертолёта и ОМОН до 0★!`
        : 'Вырвался из окружения! Финал засчитан…';
      if (this.active.wantedArmed && wantedStars === 0) { this._completeActive(x, z); return; }
    }

    const subEl = document.getElementById('storyBannerSub');
    if (subEl && subEl.textContent !== progressText) subEl.textContent = progressText;
  }

  _completeActive(x, z) {
    const spec = this.active.spec;
    const firstTime = !this.completed.has(spec.id);
    this.completed.add(spec.id);
    saveCompleted(this.completed);
    this.active = null;
    this._syncBanner();

    const reward = firstTime ? spec.reward : Math.round(spec.reward * 0.35);
    this.addMoney(reward);
    this.onChime();
    this.onFireworks(x, z);

    if (firstTime && this.completed.size === STORY_CONTRACTS.length) {
      this.addMoney(50000);
      this.onToast(`👑 СЮЖЕТ 123 ПРОЙДЕН! «${spec.title}» +${reward.toLocaleString('ru-RU')} ₽ + 50 000 ₽ БОНУС ЛЕГЕНДЫ!`);
    } else {
      this.onToast(`🏆 ${spec.chapter} выполнена: «${spec.title}» · +${reward.toLocaleString('ru-RU')} ₽!`);
    }
    this.onStateChange();
  }

  _syncBanner() {
    const el = document.getElementById('storyBanner');
    if (!el) return;
    if (!this.active) {
      el.classList.remove('show');
      return;
    }
    el.classList.add('show');
    const tEl = document.getElementById('storyBannerTitle');
    const sEl = document.getElementById('storyBannerSub');
    if (tEl) tEl.textContent = `📜 ${this.active.spec.chapter}: ${this.active.spec.title} (+${this.active.spec.reward.toLocaleString('ru-RU')} ₽)`;
    if (sEl) sEl.textContent = this.active.spec.sub;
  }
}
