import * as THREE from './vendor/three-bundle.js';
import { PARK_TO_WORLD_Z } from './elevation.js?v=100';
import { buildVehicle } from './vehicles.js?v=100';
import { MISSION_HUBS } from './missions.js?v=100';

/**
 * GTA 6 / Midnight Club Impromptu 1v1 Street Duels (K · Дуэль 1 на 1) (?v=100):
 * - Press K anywhere in Greater Krasnodar to challenge a live AI Rival Supercar!
 * - Picks a real Krasnodar landmark 1.4–3.4 km away along the real A* OSM road graph.
 * - Spawns a glowing magenta-underglow Rival AI racer that actually drives node-by-node
 *   along the exact street route with smart corner braking & rubber-banding!
 * - Live HUD position gap (`ТЫ 1-Й +45 м` vs `СОПЕРНИК -18 м`), checkered finish gate & +4 000 ₽ payout!
 */

const DUEL_KEY = 'krasnodar3d_duels_v1';

const RIVAL_NAMES = [
  'Артём · GT-R ЧМР',
  'Макс · Турбо Красная',
  'Денис · Ночной Дрифт 123',
  'Влад · ЮМР Спринт',
  'Илья · Ставропольский Экспресс',
];

function loadDuelStats() {
  try {
    const raw = localStorage.getItem(DUEL_KEY);
    if (raw) return { wins: Number(JSON.parse(raw).wins) || 0 };
  } catch {}
  return { wins: 0 };
}

function saveDuelStats(st) {
  try { localStorage.setItem(DUEL_KEY, JSON.stringify(st)); } catch {}
}

export class ImpromptuDuelManager {
  constructor(worldRoot, elevation, gpsNav, { addMoney, onToast, onChime, onUpdateGpsHud, loadGlbCar }) {
    this.root = worldRoot;
    this.elevation = elevation;
    this.gpsNav = gpsNav;
    this.addMoney = addMoney || (() => {});
    this.onToast = onToast || (() => {});
    this.onChime = onChime || (() => {});
    this.onUpdateGpsHud = onUpdateGpsHud || (() => {});
    this.loadGlbCar = loadGlbCar || null;

    this.group = new THREE.Group();
    this.root.add(this.group);

    this.stats = loadDuelStats();
    this.active = null; // { rival, path, cumDist, totalDist, rivalDist, rivalSpeed, destName, rivalName, finishGate, timer }
  }

  setElevation(elev) {
    this.elevation = elev;
  }

  _groundY(wx, wz) {
    return this.elevation ? this.elevation.heightWorld(wx, wz) : 0;
  }

  isActive() {
    return Boolean(this.active);
  }

  cancel(silent = false) {
    if (!this.active) return;
    this.group.remove(this.active.rival.group);
    this.group.remove(this.active.finishGate);
    this.active = null;
    if (!silent) this.onToast('Уличная дуэль отменена');
  }

  startDuel(playerX, playerZ) {
    if (this.active) {
      this.cancel(false);
      return false;
    }
    if (!this.gpsNav || !this.gpsNav.ready) {
      this.onToast('Дорожный граф ещё загружается…');
      return false;
    }

    // Pick a real Krasnodar landmark 1.3–3.6 km away (fallback to closest >800m)
    const candidates = [];
    for (const h of MISSION_HUBS) {
      const wx = h.px;
      const wz = h.pz + PARK_TO_WORLD_Z;
      const d = Math.hypot(wx - playerX, wz - playerZ);
      if (d >= 1200 && d <= 3800) candidates.push({ wx, wz, name: h.name, d });
    }
    if (!candidates.length) {
      for (const h of MISSION_HUBS) {
        const wx = h.px;
        const wz = h.pz + PARK_TO_WORLD_Z;
        const d = Math.hypot(wx - playerX, wz - playerZ);
        if (d >= 650) candidates.push({ wx, wz, name: h.name, d });
      }
      candidates.sort((a, b) => a.d - b.d);
      candidates.splice(4);
    }
    if (!candidates.length) return false;

    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    const rt = this.gpsNav.setRoute(playerX, playerZ, pick.wx, pick.wz, `⚔ Финиш дуэли: ${pick.name}`);
    const routePts = rt?.pts;
    if (!rt || !routePts || routePts.length < 3) {
      this.onToast('Не удалось построить маршрут дуэли отсюда');
      return false;
    }
    this.onUpdateGpsHud(rt);

    // Build Rival AI Supercar with glowing magenta underglow + pulsing roof marker!
    const rivalGrp = new THREE.Group();
    const veh = buildVehicle('sport', 0xff2878);
    rivalGrp.add(veh.car);

    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xff28a8, transparent: true, opacity: 0.72,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const under = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 5.2), glowMat);
    under.rotation.x = -Math.PI * 0.5;
    under.position.y = 0.08;
    rivalGrp.add(under);

    const arrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.55, 1.3, 4),
      new THREE.MeshBasicMaterial({ color: 0xff42b8 })
    );
    arrow.rotation.x = Math.PI;
    arrow.position.y = 3.2;
    rivalGrp.add(arrow);

    const p0 = routePts[0];
    const p1 = routePts[1];
    const initYaw = Math.atan2(-(p1.wx - p0.wx), -(p1.wz - p0.wz));
    rivalGrp.position.set(p0.wx, this._groundY(p0.wx, p0.wz), p0.wz);
    rivalGrp.rotation.y = initYaw;
    this.group.add(rivalGrp);

    // Checkered glowing finish arch at destination
    const dest = routePts[routePts.length - 1];
    const prev = routePts[routePts.length - 2];
    const finYaw = Math.atan2(-(dest.wx - prev.wx), -(dest.wz - prev.wz));
    const finishGate = new THREE.Group();
    finishGate.position.set(dest.wx, this._groundY(dest.wx, dest.wz), dest.wz);
    finishGate.rotation.y = finYaw;
    const postMat = new THREE.MeshBasicMaterial({ color: 0xffd848 });
    for (const sx of [-6.5, 6.5]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.55, 7.2, 0.55), postMat);
      p.position.set(sx, 3.6, 0);
      finishGate.add(p);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(13.6, 0.9, 0.45), new THREE.MeshBasicMaterial({ color: 0xff2ea8 }));
    bar.position.y = 7.2;
    finishGate.add(bar);
    this.group.add(finishGate);

    const rivalName = RIVAL_NAMES[Math.floor(Math.random() * RIVAL_NAMES.length)];
    const duelRef = {
      rival: { group: rivalGrp, wheels: veh.wheels, arrow, x: p0.wx, z: p0.wz, yaw: initYaw },
      path: routePts.map(p => ({ wx: p.wx, wz: p.wz })),
      cumDist: [...rt.cumDist],
      totalDist: rt.totalDist,
      rivalDist: 10.0, // slight rolling start beside player
      rivalSpeed: 14.0,
      destName: pick.name,
      destWx: dest.wx,
      destWz: dest.wz,
      rivalName,
      finishGate,
      timer: 0,
    };
    this.active = duelRef;

    // Upgrade Rival car asynchronously to a photorealistic Studio High-Poly GLB Supercar!
    if (this.loadGlbCar) {
      const rivalGlbs = ['porsche', 'skyline', 'lambo', 'silvia'];
      const glbId = rivalGlbs[Math.floor(Math.random() * rivalGlbs.length)];
      this.loadGlbCar(glbId, null).then(inst => {
        if (this.active !== duelRef || !inst?.car) return;
        rivalGrp.remove(veh.car);
        rivalGrp.add(inst.car);
        duelRef.rival.wheels = inst.wheels || [];
      }).catch(() => {});
    }

    this.onChime();
    this.onToast(`⚔ ДУЭЛЬ 1v1: ${rivalName} → ${pick.name} (${(rt.totalDist / 1000).toFixed(1)} км) · Приз +4 000 ₽!`);
    return true;
  }

  _samplePath(dist) {
    const a = this.active;
    const d = Math.max(0, Math.min(a.totalDist, dist));
    const cd = a.cumDist;
    let i = 0;
    while (i < cd.length - 2 && cd[i + 1] < d) i++;
    const segLen = Math.max(0.01, cd[i + 1] - cd[i]);
    const u = Math.max(0, Math.min(1, (d - cd[i]) / segLen));
    const p0 = a.path[i], p1 = a.path[i + 1];
    const wx = p0.wx + (p1.wx - p0.wx) * u;
    const wz = p0.wz + (p1.wz - p0.wz) * u;
    const yaw = Math.atan2(-(p1.wx - p0.wx), -(p1.wz - p0.wz));
    return { wx, wz, yaw, segIdx: i };
  }

  update(dt, t, playerX, playerZ) {
    if (!this.active) return '';
    const a = this.active;
    a.timer += dt;

    // Compare road-path remaining distance for both player & rival (exact to the meter!)
    const straightRem = Math.hypot(playerX - a.destWx, playerZ - a.destWz);
    const playerRem = this.gpsNav.activeRoute ? this.gpsNav.activeRoute.remainingDist : straightRem;
    const rivalRem = Math.max(0, a.totalDist - a.rivalDist);
    const gap = Math.round(rivalRem - playerRem); // >0 means player leads!

    // Competitive rubber-banding AI speed (22..35 m/s = 80..126 km/h city sprint!)
    const targetSpeed = gap > 80 ? 35.5 : gap > 20 ? 31.0 : gap < -120 ? 22.0 : 27.5;
    a.rivalSpeed += (targetSpeed - a.rivalSpeed) * Math.min(1, dt * 2.2);
    a.rivalDist += a.rivalSpeed * dt;

    const sp = this._samplePath(a.rivalDist);
    // Offset rival 2.1m to the right lane so player can overtake cleanly!
    const rx = Math.cos(sp.yaw), rz = -Math.sin(sp.yaw);
    const wx = sp.wx + rx * 2.1;
    const wz = sp.wz + rz * 2.1;
    a.rival.x = wx; a.rival.z = wz; a.rival.yaw = sp.yaw;
    a.rival.group.position.set(wx, this._groundY(wx, wz), wz);
    a.rival.group.rotation.y = sp.yaw;
    a.rival.arrow.position.y = 3.2 + Math.sin(t * 7.0) * 0.35;
    a.rival.arrow.rotation.y = t * 3.0;
    for (const w of a.rival.wheels) w.rotation.x -= a.rivalSpeed * dt * 2.6;

    // Check finish conditions
    if (straightRem < 28) {
      this.stats.wins++;
      saveDuelStats(this.stats);
      this.addMoney(4000);
      this.onChime();
      this.onToast(`🏆 ПОБЕДА В ДУЭЛИ против ${a.rivalName} за ${a.timer.toFixed(1)}с! +4 000 ₽ (Побед: ${this.stats.wins})`);
      this.cancel(true);
      this.gpsNav.clearRoute();
      this.onUpdateGpsHud(null);
      return '';
    }
    if (a.rivalDist >= a.totalDist) {
      this.addMoney(500);
      this.onToast(`⚔ ${a.rivalName} финишировал первым! Утешительный приз +500 ₽ · Жми K для реванша!`);
      this.cancel(true);
      this.gpsNav.clearRoute();
      this.onUpdateGpsHud(null);
      return '';
    }

    const posStr = gap >= 0 ? `ТЫ 1-Й (+${gap} м)` : `ТЫ 2-Й (${gap} м)`;
    const remStr = playerRem >= 1000 ? `${(playerRem / 1000).toFixed(1)} км` : `${Math.round(playerRem)} м`;
    return `⚔ ДУЭЛЬ · ${posStr} · Финиш ${remStr}`;
  }

  drawOnMinimap(ctx, activeX, activeZ, sc) {
    if (!this.active) return;
    const mx = (this.active.rival.x - activeX) * sc;
    const my = (this.active.rival.z - activeZ) * sc;
    if (mx * mx + my * my > 95 * 95) return;
    ctx.fillStyle = '#ff38b8';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(mx, my, 4.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
}
