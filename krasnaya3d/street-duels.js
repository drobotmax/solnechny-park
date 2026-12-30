import * as THREE from './vendor/three-bundle.js';
import { PARK_TO_WORLD_Z } from './elevation.js?v=179';
import { buildVehicle } from './vehicles.js?v=179';
import { MISSION_HUBS } from './missions.js?v=179';

/**
 * GTA 6 / Midnight Club Impromptu 1v1 Street Duels (K · Дуэль 1 на 1) (?v=179):
 * - Press K anywhere in Greater Krasnodar to challenge a live AI Rival Supercar!
 * - Picks a real Krasnodar landmark 1.4–3.4 km away along the real A* OSM road graph.
 * - Spawns a glowing magenta-underglow Rival AI racer that actually drives node-by-node
 *   along the exact street route with smart corner braking & rubber-banding!
 * - Live HUD position gap (`ТЫ 1-Й +45 м` vs `СОПЕРНИК -18 м`), checkered finish gate & +4 000 ₽ payout!
 */

const DUEL_KEY = 'krasnodar3d_duels_v1';

const RIVAL_ROSTER = [
  { name: 'Артём · Skyline GT-R 123',    glbId: 'skyline', paint: 0x16448a },
  { name: 'Макс · 911 GT3 Красная',      glbId: 'porsche', paint: 0xe8a818 },
  { name: 'Денис · Silvia S15 Дрифт',    glbId: 'silvia',  paint: 0xc21b26 },
  { name: 'Влад · Centenario VI Ривьера',glbId: 'lambo',   paint: 0x6a18cc },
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
    if (this.active.christmasTree) this.group.remove(this.active.christmasTree);
    const wasDrag = this.active.mode === 'drag402';
    this.active = null;
    if (!silent) this.onToast(wasDrag ? 'Драг-заезд 402м отменён' : 'Уличная дуэль отменена');
  }

  /**
   * GTA 6 Airport KRR 402m (1/4 Mile) 1v1 Drag-Strip Showdown with 3D Christmas-Tree Lights!
   * Spawns a Studio High-Poly GLB Lamborghini Centenario Rival right in the adjacent lane!
   */
  startDrag402(startWx, startWz, yaw = -0.920) {
    if (this.active) this.cancel(true);
    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    // 402m straight runway strip
    const totalDist = 402;
    const endWx = startWx + fwdX * totalDist;
    const endWz = startWz + fwdZ * totalDist;

    // Rival Lamborghini Centenario in right lane (+4.8m right of player!)
    const rivalGrp = new THREE.Group();
    const veh = buildVehicle('sport', 0x6a18cc);
    rivalGrp.add(veh.car);
    const dnc = document.createElement('canvas'); dnc.width = 128; dnc.height = 128;
    const dnctx = dnc.getContext('2d');
    const dng = dnctx.createRadialGradient(64, 64, 10, 64, 64, 62);
    dng.addColorStop(0.0, '#26f4ff'); dng.addColorStop(0.55, '#26f4ff88'); dng.addColorStop(1.0, '#26f4ff00');
    dnctx.fillStyle = dng; dnctx.fillRect(0, 0, 128, 128);
    const glowMat = new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(dnc), transparent: true, opacity: 0.82,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const under = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 5.8), glowMat);
    under.rotation.x = -Math.PI * 0.5;
    under.position.y = 0.08;
    rivalGrp.add(under);
    const arrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.50, 1.2, 4),
      new THREE.MeshBasicMaterial({ color: 0x38f2ff })
    );
    arrow.rotation.x = Math.PI;
    arrow.position.y = 3.1;
    rivalGrp.add(arrow);

    const rStartX = startWx + rightX * 4.8;
    const rStartZ = startWz + rightZ * 4.8;
    rivalGrp.position.set(rStartX, this._groundY(rStartX, rStartZ), rStartZ);
    rivalGrp.rotation.y = yaw;
    this.group.add(rivalGrp);

    // 3D Glowing NHRA Drag-Strip Christmas Tree positioned 15m ahead between both lanes!
    const treeGrp = new THREE.Group();
    const tx = startWx + fwdX * 15 + rightX * 2.4;
    const tz = startWz + fwdZ * 15 + rightZ * 2.4;
    treeGrp.position.set(tx, this._groundY(tx, tz), tz);
    treeGrp.rotation.y = yaw;
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x1a202c, metalness: 0.7, roughness: 0.3 });
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.32, 4.6, 0.32), poleMat);
    pole.position.y = 2.3;
    treeGrp.add(pole);
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.95, 3.2, 0.24), poleMat);
    board.position.y = 3.1;
    treeGrp.add(board);
    const bulbs = [];
    const bulbSpecs = [
      { y: 4.15, col: 0xffb820 }, // Amber 1
      { y: 3.45, col: 0xffb820 }, // Amber 2
      { y: 2.75, col: 0xffb820 }, // Amber 3
      { y: 1.98, col: 0x22ff78 }, // GREEN GO!
    ];
    for (const bs of bulbSpecs) {
      const m = new THREE.MeshBasicMaterial({ color: 0x282828 });
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), m);
      orb.position.set(0, bs.y, 0.16);
      treeGrp.add(orb);
      bulbs.push({ mat: m, onColor: bs.col });
    }
    this.group.add(treeGrp);

    // 402m Glowing Checkered Finish Arch!
    const finishGate = new THREE.Group();
    finishGate.position.set(endWx + rightX * 2.4, this._groundY(endWx, endWz), endWz + rightZ * 2.4);
    finishGate.rotation.y = yaw;
    const postMat = new THREE.MeshBasicMaterial({ color: 0x38f2ff });
    for (const sx of [-7.5, 7.5]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.65, 8.5, 0.65), postMat);
      p.position.set(sx, 4.25, 0);
      finishGate.add(p);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(15.8, 1.1, 0.5), new THREE.MeshBasicMaterial({ color: 0xffd848 }));
    bar.position.y = 8.4;
    finishGate.add(bar);
    this.group.add(finishGate);

    const duelRef = {
      mode: 'drag402',
      rival: { group: rivalGrp, wheels: veh.wheels, arrow, x: rStartX, z: rStartZ, yaw },
      startWx, startWz, fwdX, fwdZ, rightX, rightZ, yaw,
      totalDist,
      rivalDist: 0,
      rivalSpeed: 0,
      destName: 'ВПП Аэропорта KRR · 402м',
      destWx: endWx,
      destWz: endWz,
      rivalName: 'Lamborghini Centenario 123',
      finishGate,
      christmasTree: treeGrp,
      bulbs,
      countdown: 2.8,
      stageIdx: -1,
      launched: false,
      timer: 0,
    };
    this.active = duelRef;

    // Immediately load Studio High-Poly GLB Lamborghini Centenario into rival slot!
    if (this.loadGlbCar) {
      this.loadGlbCar('lambo', 0x6a18cc).then(inst => {
        if (this.active !== duelRef || !inst?.car) return;
        rivalGrp.remove(veh.car);
        rivalGrp.add(inst.car);
        duelRef.rival.wheels = inst.wheels || [];
      }).catch(() => {});
    }

    this.onChime();
    this.onToast('🏁 ДРАГ 402м KRR vs Lamborghini Centenario! Зажми Space+W (Лаунч-контроль) и жди ЗЕЛЁНЫЙ! Приз +10 000 ₽');
    return true;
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

    const snc = document.createElement('canvas'); snc.width = 128; snc.height = 128;
    const snctx = snc.getContext('2d');
    const sng = snctx.createRadialGradient(64, 64, 10, 64, 64, 62);
    sng.addColorStop(0.0, '#ff28a8'); sng.addColorStop(0.55, '#ff28a888'); sng.addColorStop(1.0, '#ff28a800');
    snctx.fillStyle = sng; snctx.fillRect(0, 0, 128, 128);
    const glowMat = new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(snc), transparent: true, opacity: 0.78,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const under = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 5.8), glowMat);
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

    const rivalSpec = RIVAL_ROSTER[Math.floor(Math.random() * RIVAL_ROSTER.length)];
    const rivalName = rivalSpec.name;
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

    // Upgrade Rival car asynchronously to exact matching photorealistic Studio High-Poly GLB Supercar!
    if (this.loadGlbCar) {
      this.loadGlbCar(rivalSpec.glbId, rivalSpec.paint).then(inst => {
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

  update(dt, t, playerX, playerZ, playerSpeed = 0) {
    if (!this.active) return '';
    const a = this.active;

    // Special 402m Airport KRR Drag-Strip Showdown mode with Christmas-Tree countdown!
    if (a.mode === 'drag402') {
      const playerProj = (playerX - a.startWx) * a.fwdX + (playerZ - a.startWz) * a.fwdZ;
      a.rival.arrow.position.y = 3.1 + Math.sin(t * 7.0) * 0.3;
      a.rival.arrow.rotation.y = t * 3.0;

      if (!a.launched) {
        a.countdown -= dt;
        const elapsed = 2.8 - a.countdown;
        const nextStage = elapsed >= 2.8 ? 3 : elapsed >= 2.1 ? 2 : elapsed >= 1.4 ? 1 : elapsed >= 0.7 ? 0 : -1;
        if (nextStage > a.stageIdx) {
          a.stageIdx = nextStage;
          if (nextStage >= 0 && nextStage <= 2) {
            a.bulbs[nextStage].mat.color.setHex(a.bulbs[nextStage].onColor);
            this.onChime();
          } else if (nextStage === 3) {
            a.bulbs[3].mat.color.setHex(a.bulbs[3].onColor);
            a.launched = true;
            this.onChime();
            this.onToast('🟢 ЗЕЛЁНЫЙ! ГАЗ В ПОЛ (Shift = N2O)!');
          }
        }
        return `🚦 ДРАГ 402м · ЖДИ ЗЕЛЁНЫЙ (${Math.max(0, a.countdown).toFixed(1)}с) · Space+W Лаунч!`;
      }

      a.timer += dt;
      // Competitive Lamborghini Centenario 402m curve (~10.9s quarter-mile, top ~65 m/s)
      const accel = a.rivalSpeed < 28 ? 11.2 : a.rivalSpeed < 48 ? 6.8 : 3.2;
      a.rivalSpeed = Math.min(65.0, a.rivalSpeed + accel * dt);
      a.rivalDist += a.rivalSpeed * dt;

      const wx = a.startWx + a.fwdX * a.rivalDist + a.rightX * 4.8;
      const wz = a.startWz + a.fwdZ * a.rivalDist + a.rightZ * 4.8;
      a.rival.x = wx; a.rival.z = wz;
      a.rival.group.position.set(wx, this._groundY(wx, wz), wz);
      for (const w of a.rival.wheels) w.rotation.x -= a.rivalSpeed * dt * 2.6;

      const gap = Math.round(playerProj - a.rivalDist);
      const rem = Math.max(0, Math.round(a.totalDist - playerProj));
      if (playerProj >= a.totalDist) {
        this.stats.wins++;
        saveDuelStats(this.stats);
        this.addMoney(10000);
        this.onChime();
        const trapKmh = Math.round(Math.abs(playerSpeed) * 3.6);
        this.onToast(`🏆 ПОБЕДА НА 402м vs Lamborghini! ${a.timer.toFixed(2)}с · Финиш ${trapKmh} км/ч · +10 000 ₽!`);
        this.cancel(true);
        return '';
      }
      if (a.rivalDist >= a.totalDist) {
        this.addMoney(1000);
        this.onToast(`🏁 Lamborghini прошёл 402м за ${a.timer.toFixed(2)}с! Утешительный +1 000 ₽ · Прокачай N2O в Гараже!`);
        this.cancel(true);
        return '';
      }
      const posStr = gap >= 0 ? `ТЫ 1-Й (+${gap} м)` : `ТЫ 2-Й (${gap} м)`;
      return `🏁 ДРАГ 402м · ${a.timer.toFixed(1)}с · ${posStr} · Финиш ${rem} м`;
    }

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
