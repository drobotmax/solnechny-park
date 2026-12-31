/**
 * Cinematic Photo Mode & Krasnodar Postcard Studio (?v=221):
 * - Free 360° orbit, height, zoom & lens FOV (28°..75°) around your car or walker
 * - Live Time-of-Day toggle (День / Закат / Ночь) right inside Photo Mode
 * - 4 color-grading presets (Оригинал / 35мм Плёнка / Тёплый Юг / Неон Ночь)
 * - 3 postcard frames:
 *     1. «Открытка Краснодар 1:1» (Polaroid white frame, gold rule, auto landmark/car stamp & 123 RUS postmark)
 *     2. «Обложка Южная Столица» (automotive magazine layout)
 *     3. «Чистый кадр» (full-bleed wallpaper PNG)
 * - Renders crisp Hi-Res PNG directly from WebGL canvas -> instant Download + saved Postcard Album!
 */

const ALBUM_KEY = 'krasnodar3d_postcards_v1';
const SAFARI_KEY = 'krasnodar3d_photo_safari_v1';

export const PHOTO_SAFARI_SPOTS = [
  { id: 'solnechny',  name: 'Солнечный остров',        wx:    0, wz:   425, rad: 380 },
  { id: 'galitsky',   name: 'Парк Галицкого',          wx: -1580, wz: -3635, rad: 460 },
  { id: 'teatr',      name: 'Театральная площадь',     wx: -6190, wz: -2677, rad: 280 },
  { id: 'aurora',     name: 'Кинотеатр «Аврора»',      wx: -6085, wz: -4430, rad: 280 },
  { id: 'arch',       name: 'Триумфальная арка',       wx: -6175, wz: -3445, rad: 260 },
  { id: 'kissbridge', name: 'Мост Поцелуев',           wx: -6890, wz:  -885, rad: 340 },
  { id: 'ekaterina',  name: 'Памятник Екатерине II',   wx: -6445, wz: -1020, rad: 260 },
  { id: 'airport',    name: 'Аэропорт Краснодар KRR',  wx:  7400, wz: -2475, rad: 950 },
  { id: 'kutuzov',    name: 'Крейсер «Михаил Кутузов»', wx: -100007, wz: 32439, rad: 450 },
  { id: 'gelendzhik', name: 'Геленджик · Бухта Ривьера',wx: -76931,  wz: 49880, rad: 450 },
  { id: 'anapa',      name: 'Анапа · Золотой пляж',     wx: -137195, wz: 12922, rad: 480 },
  { id: 'goryachy',   name: 'Горячий Ключ · Кавказ',    wx:  6422,   wz: 41699, rad: 480 },
];

function loadSafari() {
  try { return JSON.parse(localStorage.getItem(SAFARI_KEY) || '[]'); } catch { return []; }
}
function saveSafari(arr) {
  try { localStorage.setItem(SAFARI_KEY, JSON.stringify(arr)); } catch {}
}

const FILTERS = [
  { id: 'none',   name: 'Оригинал',    css: 'none' },
  { id: 'vice',   name: 'Vice Sunset', css: 'contrast(1.16) saturate(1.42) hue-rotate(-10deg) sepia(0.14) brightness(1.04)' },
  { id: 'film',   name: '35мм Плёнка', css: 'contrast(1.12) saturate(0.90) sepia(0.14) brightness(1.02)' },
  { id: 'south',  name: 'Тёплый Юг',   css: 'contrast(1.08) saturate(1.26) sepia(0.10) brightness(1.05)' },
  { id: 'neon',   name: 'Неон Ночь',   css: 'contrast(1.22) saturate(1.38) hue-rotate(-6deg) brightness(1.04)' },
  { id: 'noir',   name: 'Нуар Ч/Б',    css: 'grayscale(1) contrast(1.32) brightness(1.02)' },
];

const FRAMES = [
  { id: 'postcard', name: 'Открытка 123' },
  { id: 'gta6',     name: 'GTA VI · 21:9' },
  { id: 'magazine', name: 'Журнал' },
  { id: 'clean',    name: 'Без рамки' },
];

function loadAlbum() {
  try {
    const raw = localStorage.getItem(ALBUM_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return [];
}

function saveAlbum(list) {
  try { localStorage.setItem(ALBUM_KEY, JSON.stringify(list.slice(0, 6))); } catch {}
}

export class PhotoModeManager {
  constructor({ renderer, renderNow, getPlaceName, getCarName, getTimeMode, getWeatherLabel, getWorldPos, addMoney, cycleTimeMode, cycleWeatherMode, onToggleHideCar, onRevExhaust, onCapture, onToast, onChime }) {
    this.renderer = renderer;
    this.renderNow = renderNow;
    this.getPlaceName = getPlaceName;
    this.getCarName = getCarName;
    this.getTimeMode = getTimeMode;
    this.getWeatherLabel = getWeatherLabel || (() => 'Ясно');
    this.getWorldPos = getWorldPos || (() => ({ x: 0, z: 0 }));
    this.addMoney = addMoney || (() => {});
    this.safari = loadSafari();
    this.cycleTimeMode = cycleTimeMode;
    this.cycleWeatherMode = cycleWeatherMode || (() => {});
    this.onToggleHideCar = onToggleHideCar || (() => {});
    this.onRevExhaust = onRevExhaust || (() => {});
    this.onCapture = onCapture || (() => {});
    this.carHidden = false;
    this.onToast = onToast || (() => {});
    this.onChime = onChime || (() => {});

    this.active = false;
    this.orbitYaw = 0.55;
    this.orbitPitch = 0.22;
    this.dist = 6.8;
    this.fov = 44;
    this.heightOff = 1.25;
    this.rollDeg = 0;
    this.autoOrbit = false;
    this.vignette = true;
    this.showGrid = false;
    this.filterId = 'none';
    this.frameId = 'postcard';
    this.dragging = false;
    this.lastX = 0;
    this.lastY = 0;
    this.lastPngDataUrl = null;
    this.album = loadAlbum();

    this.rootEl = document.getElementById('photoOverlay');
    this.previewEl = document.getElementById('photoPreviewCard');
    this.previewImg = document.getElementById('photoPreviewImg');
    this.albumEl = document.getElementById('photoAlbumStrip');
    this.flashEl = document.getElementById('photoFlash');

    this._bindUI();
    this._renderAlbum();
  }

  isActive() { return this.active; }

  toggle(force) {
    const next = typeof force === 'boolean' ? force : !this.active;
    if (next === this.active) return;
    this.active = next;
    document.body.classList.toggle('photo-mode', this.active);
    if (this.rootEl) this.rootEl.classList.toggle('open', this.active);
    if (this.active) {
      this.orbitYaw = 0.58;
      this.orbitPitch = 0.20;
      this.dist = 6.8;
      this.fov = 44;
      this.heightOff = 1.18;
      this.rollDeg = 0;
      this.autoOrbit = false;
      this._syncControls();
      this._applyLiveFilter();
      this._renderAlbum();
    } else {
      this.renderer.domElement.style.filter = '';
      document.getElementById('photoGridOverlay')?.classList.remove('show');
      if (this.carHidden) {
        this.carHidden = false;
        this.onToggleHideCar(false);
      }
      if (this.previewEl) this.previewEl.classList.remove('open');
    }
  }

  _bindUI() {
    document.getElementById('photoBtn')?.addEventListener('click', () => this.toggle());
    document.getElementById('photoCloseBtn')?.addEventListener('click', () => this.toggle(false));
    document.getElementById('photoSnapBtn')?.addEventListener('click', () => this.capturePostcard());
    document.getElementById('photoTimeBtn')?.addEventListener('click', () => {
      this.cycleTimeMode();
      this._syncControls();
    });
    document.getElementById('photoWeatherBtn')?.addEventListener('click', () => {
      this.cycleWeatherMode();
      this._syncControls();
    });
    document.querySelectorAll('#photoPresets button').forEach(btn => {
      btn.addEventListener('click', () => {
        const pr = btn.dataset.ppr;
        if (pr === 'hero') { this.orbitYaw = 2.52; this.orbitPitch = 0.14; this.dist = 5.4; this.fov = 38; this.heightOff = 0.95; }
        else if (pr === 'low') { this.orbitYaw = 0.62; this.orbitPitch = 0.06; this.dist = 4.6; this.fov = 48; this.heightOff = 0.55; }
        else if (pr === 'drone') { this.orbitYaw = 0.85; this.orbitPitch = 0.78; this.dist = 16.5; this.fov = 46; this.heightOff = 4.2; }
        else if (pr === 'wheel') { this.orbitYaw = 1.62; this.orbitPitch = 0.08; this.dist = 3.2; this.fov = 34; this.heightOff = 0.55; }
        this._syncControls();
      });
    });
    document.getElementById('photoHideCarBtn')?.addEventListener('click', () => {
      this.carHidden = !this.carHidden;
      this.onToggleHideCar(this.carHidden);
      this._syncControls();
    });
    document.getElementById('photoAutoOrbitBtn')?.addEventListener('click', () => {
      this.autoOrbit = !this.autoOrbit;
      this._syncControls();
    });
    document.getElementById('photoVigBtn')?.addEventListener('click', () => {
      this.vignette = !this.vignette;
      this._syncControls();
    });
    document.getElementById('photoGridBtn')?.addEventListener('click', () => {
      this.showGrid = !this.showGrid;
      this._syncControls();
    });
    document.getElementById('photoResetBtn')?.addEventListener('click', () => {
      this.orbitYaw = 0.58; this.orbitPitch = 0.20; this.dist = 6.8; this.fov = 44; this.heightOff = 1.18; this.rollDeg = 0;
      this._syncControls();
    });
    document.getElementById('photoRevBtn')?.addEventListener('click', () => {
      this.onRevExhaust();
    });
    document.getElementById('photoRoll')?.addEventListener('input', e => {
      this.rollDeg = Number(e.target.value) || 0;
    });
    document.getElementById('photoDownloadBtn')?.addEventListener('click', () => this.downloadLast());
    document.getElementById('photoPreviewClose')?.addEventListener('click', () => {
      this.previewEl?.classList.remove('open');
    });

    const bindSlider = (id, prop) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('input', () => {
        this[prop] = Number(el.value);
      });
    };
    bindSlider('photoDist', 'dist');
    bindSlider('photoFov', 'fov');
    bindSlider('photoHeight', 'heightOff');

    // Filter pills
    const fWrap = document.getElementById('photoFilters');
    if (fWrap) {
      fWrap.innerHTML = '';
      for (const f of FILTERS) {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.fid = f.id;
        b.textContent = f.name;
        b.onclick = () => {
          this.filterId = f.id;
          this._applyLiveFilter();
          this._syncControls();
        };
        fWrap.appendChild(b);
      }
    }

    // Frame pills
    const frWrap = document.getElementById('photoFrames');
    if (frWrap) {
      frWrap.innerHTML = '';
      for (const fr of FRAMES) {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.frid = fr.id;
        b.textContent = fr.name;
        b.onclick = () => {
          this.frameId = fr.id;
          this._syncControls();
        };
        frWrap.appendChild(b);
      }
    }

    // Mouse / Touch free-orbit dragging on the WebGL canvas while in Photo Mode
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', e => {
      if (!this.active) return;
      this.dragging = true;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    });
    window.addEventListener('pointermove', e => {
      if (!this.active || !this.dragging) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.orbitYaw -= dx * 0.0075;
      this.orbitPitch = Math.max(-0.08, Math.min(1.15, this.orbitPitch + dy * 0.006));
    });
    window.addEventListener('pointerup', () => { this.dragging = false; });
    dom.addEventListener('wheel', e => {
      if (!this.active) return;
      this.dist = Math.max(3.2, Math.min(26.0, this.dist + e.deltaY * 0.01));
      this._syncControls();
    }, { passive: true });
  }

  _applyLiveFilter() {
    const f = FILTERS.find(x => x.id === this.filterId) || FILTERS[0];
    this.renderer.domElement.style.filter = f.css === 'none' ? '' : f.css;
  }

  _syncControls() {
    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = String(v); };
    setVal('photoDist', this.dist.toFixed(1));
    setVal('photoFov', Math.round(this.fov));
    setVal('photoHeight', this.heightOff.toFixed(2));
    setVal('photoRoll', Math.round(this.rollDeg));
    const aoBtn = document.getElementById('photoAutoOrbitBtn');
    if (aoBtn) {
      aoBtn.classList.toggle('active', this.autoOrbit);
      aoBtn.textContent = this.autoOrbit ? '⏸ Орбита' : '↻ Орбита';
    }
    const vigBtn = document.getElementById('photoVigBtn');
    if (vigBtn) {
      vigBtn.classList.toggle('active', this.vignette);
      vigBtn.textContent = this.vignette ? '🎞 Виньетка' : '🎞 Без виньетки';
    }
    const gridBtn = document.getElementById('photoGridBtn');
    if (gridBtn) gridBtn.classList.toggle('active', this.showGrid);
    document.getElementById('photoGridOverlay')?.classList.toggle('show', this.active && this.showGrid);
    document.querySelectorAll('#photoFilters button').forEach(b => b.classList.toggle('active', b.dataset.fid === this.filterId));
    document.querySelectorAll('#photoFrames button').forEach(b => b.classList.toggle('active', b.dataset.frid === this.frameId));
    const tBtn = document.getElementById('photoTimeBtn');
    if (tBtn) {
      const m = this.getTimeMode();
      tBtn.textContent = m === 'day' ? 'Свет: День' : m === 'sunset' ? 'Свет: Закат' : m === 'dawn' ? 'Свет: Рассвет' : 'Свет: Ночь';
    }
    const wBtn = document.getElementById('photoWeatherBtn');
    if (wBtn) {
      wBtn.textContent = `Погода: ${this.getWeatherLabel()}`;
    }
    const hcBtn = document.getElementById('photoHideCarBtn');
    if (hcBtn) hcBtn.textContent = this.carHidden ? 'Показать авто' : 'Скрыть авто';
  }

  /** Keyboard orbit + camera placement inside animate() */
  updateCamera(camera, dt, keys, relX, activeY, relZ, activeYaw) {
    const turn = (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0);
    const zoom = (keys.KeyW || keys.ArrowUp ? -1 : 0) + (keys.KeyS || keys.ArrowDown ? 1 : 0);
    const elev = (keys.KeyE ? 1 : 0) - (keys.KeyQ ? 1 : 0);
    if (turn) this.orbitYaw += turn * dt * 1.45;
    else if (this.autoOrbit && !this.dragging) this.orbitYaw += dt * 0.42;
    if (zoom) this.dist = Math.max(3.2, Math.min(26.0, this.dist + zoom * dt * 7.5));
    if (elev) this.heightOff = Math.max(0.35, Math.min(12.0, this.heightOff + elev * dt * 4.5));

    if (Math.abs(camera.fov - this.fov) > 0.1) {
      camera.fov = this.fov;
      camera.updateProjectionMatrix();
    }

    const yaw = activeYaw + this.orbitYaw;
    const horiz = Math.cos(this.orbitPitch) * this.dist;
    const vert = Math.sin(this.orbitPitch) * this.dist;
    const lookY = activeY + this.heightOff;
    camera.position.set(
      relX + Math.sin(yaw) * horiz,
      Math.max(activeY + 0.35, lookY + vert),
      relZ + Math.cos(yaw) * horiz
    );
    const rr = (this.rollDeg * Math.PI) / 180;
    camera.up.set(Math.sin(rr) * Math.cos(yaw), Math.cos(rr), -Math.sin(rr) * Math.sin(yaw));
    camera.lookAt(relX, lookY, relZ);
  }

  /** Render crisp Hi-Res Krasnodar Postcard PNG right from the live WebGL frame! */
  capturePostcard() {
    // Trigger authentic camera shutter flash
    if (this.flashEl) {
      this.flashEl.classList.add('flash');
      setTimeout(() => this.flashEl.classList.remove('flash'), 220);
    }
    this.onChime();

    // Force synchronous WebGL frame right before grabbing canvas pixels
    this.renderNow();

    const src = this.renderer.domElement;
    const sw = src.width || 1280;
    const sh = src.height || 720;

    const out = document.createElement('canvas');
    const padX = this.frameId === 'postcard' ? Math.round(sw * 0.045) : 0;
    const padTop = this.frameId === 'postcard' ? Math.round(sw * 0.045) : 0;
    const padBot = this.frameId === 'postcard' ? Math.round(sw * 0.145) : 0;
    out.width = sw + padX * 2;
    out.height = sh + padTop + padBot;
    const ctx = out.getContext('2d');

    if (this.frameId === 'postcard') {
      // Warm cream archival postcard paper background
      ctx.fillStyle = '#f6f2e8';
      ctx.fillRect(0, 0, out.width, out.height);
    }

    // Apply selected color grading filter onto captured WebGL canvas
    const filt = FILTERS.find(x => x.id === this.filterId) || FILTERS[0];
    ctx.save();
    ctx.filter = filt.css;
    ctx.drawImage(src, padX, padTop, sw, sh);
    ctx.restore();

    if (this.vignette) {
      const vg = ctx.createRadialGradient(
        padX + sw * 0.5, padTop + sh * 0.5, Math.min(sw, sh) * 0.36,
        padX + sw * 0.5, padTop + sh * 0.5, Math.hypot(sw, sh) * 0.56
      );
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(5,8,16,0.46)');
      ctx.fillStyle = vg;
      ctx.fillRect(padX, padTop, sw, sh);
    }

    const place = this.getPlaceName() || 'Краснодар 1:1';
    const carName = this.getCarName() || 'Краснодар 1:1';
    const timeLabel = this.getTimeMode() === 'night' ? 'Ночной Краснодар' : this.getTimeMode() === 'sunset' ? 'Южный закат' : this.getTimeMode() === 'dawn' ? 'Кубанский рассвет' : 'Солнечный день';

    if (this.frameId === 'postcard') {
      // Subtle crisp inner gold frame border
      ctx.strokeStyle = '#c8a65a';
      ctx.lineWidth = Math.max(3, Math.round(sw * 0.0025));
      ctx.strokeRect(padX, padTop, sw, sh);

      // Postcard caption typography on bottom white margin
      const baseY = padTop + sh;
      ctx.fillStyle = '#1b2230';
      ctx.font = `800 ${Math.round(sw * 0.030)}px Georgia, "Times New Roman", serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`ПРИВЕТ ИЗ КРАСНОДАРА · ${place.toUpperCase()}`, padX, baseY + padBot * 0.38, sw * 0.72);

      ctx.fillStyle = '#687284';
      ctx.font = `600 ${Math.round(sw * 0.017)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.fillText(`${carName}  ·  ${timeLabel}  ·  Большой Краснодар 1:1`, padX, baseY + padBot * 0.72, sw * 0.72);

      // Vintage circular Russian postmark stamp on right margin ("КРАСНОДАР · 123 RUS")
      const sx = out.width - padX - padBot * 0.52;
      const sy = baseY + padBot * 0.52;
      const sr = padBot * 0.36;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(-0.14);
      ctx.strokeStyle = '#9a362c';
      ctx.lineWidth = Math.max(2, Math.round(sw * 0.0022));
      ctx.beginPath(); ctx.arc(0, 0, sr, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, sr * 0.80, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#9a362c';
      ctx.font = `800 ${Math.round(sr * 0.34)}px -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('КРАСНОДАР', 0, -sr * 0.16);
      ctx.font = `700 ${Math.round(sr * 0.38)}px -apple-system, sans-serif`;
      ctx.fillText('123 RUS', 0, sr * 0.24);
      ctx.restore();
    } else if (this.frameId === 'magazine') {
      // Sleek automotive magazine cover overlay ("ЮЖНАЯ СТОЛИЦА")
      const grad = ctx.createLinearGradient(0, 0, 0, sh * 0.30);
      grad.addColorStop(0, 'rgba(6,10,18,0.72)');
      grad.addColorStop(1, 'rgba(6,10,18,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, sw, sh * 0.30);

      const bGrad = ctx.createLinearGradient(0, sh * 0.72, 0, sh);
      bGrad.addColorStop(0, 'rgba(6,10,18,0)');
      bGrad.addColorStop(1, 'rgba(6,10,18,0.78)');
      ctx.fillStyle = bGrad;
      ctx.fillRect(0, sh * 0.72, sw, sh * 0.28);

      ctx.fillStyle = '#ffe09a';
      ctx.font = `900 ${Math.round(sw * 0.068)}px Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('ЮЖНАЯ СТОЛИЦА', sw * 0.5, sh * 0.035);

      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.round(sw * 0.026)}px -apple-system, sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(carName.toUpperCase(), sw * 0.04, sh * 0.90);
      ctx.fillStyle = '#a8d8ff';
      ctx.font = `600 ${Math.round(sw * 0.017)}px -apple-system, sans-serif`;
      ctx.fillText(`${place} · ${timeLabel}`, sw * 0.04, sh * 0.945);
    } else if (this.frameId === 'gta6') {
      // Authentic 21:9 GTA VI Vice/Riviera Widescreen Cinema Trailer Frame!
      const barH = Math.round(sh * 0.115);
      ctx.fillStyle = '#03050a';
      ctx.fillRect(0, 0, sw, barH);
      ctx.fillRect(0, sh - barH, sw, barH);

      // Subtle glowing sunset horizon accent line along bottom bar edge
      const lineGrad = ctx.createLinearGradient(0, 0, sw, 0);
      lineGrad.addColorStop(0, '#ff48a4');
      lineGrad.addColorStop(0.5, '#ffbe55');
      lineGrad.addColorStop(1, '#38ecff');
      ctx.fillStyle = lineGrad;
      ctx.fillRect(0, sh - barH, sw, Math.max(2, Math.round(sh * 0.003)));

      // Iconic glowing neon gradient title stamp
      ctx.font = `900 ${Math.round(sw * 0.032)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = lineGrad;
      ctx.fillText('КРАСНОДАР VI', sw * 0.04, sh - barH * 0.5);

      ctx.fillStyle = '#e8f4ff';
      ctx.font = `700 ${Math.round(sw * 0.016)}px -apple-system, sans-serif`;
      ctx.textAlign = 'right';
      ctx.fillText(`${carName.toUpperCase()}  ·  ${place.toUpperCase()}  ·  25 230 КМ²`, sw * 0.96, sh - barH * 0.5);
    }

    const dataUrl = out.toDataURL('image/png');
    this.lastPngDataUrl = dataUrl;

    if (this.previewImg) this.previewImg.src = dataUrl;
    if (this.previewEl) this.previewEl.classList.add('open');

    // Save compact JPEG thumbnail to in-browser Postcard Album
    const thumb = document.createElement('canvas');
    thumb.width = 320;
    thumb.height = Math.round(320 * (out.height / out.width));
    thumb.getContext('2d').drawImage(out, 0, 0, thumb.width, thumb.height);
    this.album.unshift({
      thumb: thumb.toDataURL('image/jpeg', 0.72),
      place,
      car: carName,
    });
    this.album = this.album.slice(0, 6);
    saveAlbum(this.album);
    this._renderAlbum();

    // Check GTA 6 Landmark Photo-Safari bonus!
    const wp = this.getWorldPos();
    let safariHit = null;
    for (const sp of PHOTO_SAFARI_SPOTS) {
      if (this.safari.includes(sp.id)) continue;
      if (Math.hypot(wp.x - sp.wx, wp.z - sp.wz) <= sp.rad) {
        this.safari.push(sp.id);
        saveSafari(this.safari);
        this.addMoney(1500);
        safariHit = sp;
        break;
      }
    }
    if (safariHit) {
      this.onToast(`📸 Фото-охота: «${safariHit.name}» (${this.safari.length}/${PHOTO_SAFARI_SPOTS.length}) · +1 500 ₽!`);
    } else {
      this.onToast(`Открытка снята: «${place}»!`);
    }
    this.onCapture(wp.x, wp.z, place);
    return dataUrl;
  }

  downloadLast() {
    if (!this.lastPngDataUrl) return;
    const a = document.createElement('a');
    a.href = this.lastPngDataUrl;
    a.download = `krasnodar-postcard-${Date.now()}.png`;
    a.click();
  }

  _renderAlbum() {
    if (!this.albumEl) return;
    this.albumEl.innerHTML = '';
    for (const item of this.album) {
      const img = document.createElement('img');
      img.src = item.thumb;
      img.title = `${item.place} (${item.car})`;
      img.onclick = () => {
        if (this.previewImg) this.previewImg.src = item.thumb;
        this.lastPngDataUrl = item.thumb;
        this.previewEl?.classList.add('open');
      };
      this.albumEl.appendChild(img);
    }
    if (this.album.length) {
      const clr = document.createElement('button');
      clr.type = 'button';
      clr.className = 'g-btn';
      clr.style.fontSize = '10.5px';
      clr.style.padding = '4px 9px';
      clr.textContent = '🗑 Очистить';
      clr.onclick = () => {
        this.album = [];
        saveAlbum([]);
        this._renderAlbum();
        this.onToast('Альбом открыток очищен');
      };
      this.albumEl.appendChild(clr);
    }
  }

  getNearestUnphotographedSpot(wx, wz) {
    let best = null, bestD = Infinity;
    for (const sp of PHOTO_SAFARI_SPOTS) {
      if (this.safari.includes(sp.id)) continue;
      const d = Math.hypot(sp.wx - wx, sp.wz - wz);
      if (d < bestD) { bestD = d; best = { ...sp, dist: d }; }
    }
    return best;
  }
}
