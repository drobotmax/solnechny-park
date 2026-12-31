import * as THREE from './vendor/three-bundle.js';

/**
 * GTA 6 Supercar Convoy Wingmen (🚗 Конвой 123) (?v=221):
 * Spawns 2 photorealistic Studio High-Poly GLB Wingmen (Nissan Skyline GT-R R34 + Lamborghini Centenario)
 * with matching glowing neon underglow that smoothly cruise in V-echelon formation beside/behind the player!
 */
export class SupercarConvoyManager {
  constructor(worldRoot, elevation, { loadGlbCar, onToast, onChime } = {}) {
    this.root = worldRoot;
    this.elevation = elevation;
    this.loadGlbCar = loadGlbCar || null;
    this.onToast = onToast || (() => {});
    this.onChime = onChime || (() => {});

    this.group = new THREE.Group();
    this.root.add(this.group);
    this.active = false;
    this.formation = 'echelon'; // 'echelon' | 'column' | 'escort'
    this.flashTimer = 0;
    this.wingmen = [];
  }

  getFormationLabel() {
    if (!this.active) return '🚗 Конвой 123 (2 GLB)';
    if (this.formation === 'echelon') return '🚗 Конвой: Клин';
    if (this.formation === 'column') return '🚗 Конвой: Колонна';
    return '🚗 Конвой: Кортеж VIP';
  }

  setElevation(elev) {
    this.elevation = elev;
  }

  _groundY(wx, wz) {
    return this.elevation ? this.elevation.heightWorld(wx, wz) : 0;
  }

  isActive() {
    return this.active;
  }

  clear(silent = false) {
    if (!this.active && !this.wingmen.length) return;
    while (this.group.children.length) this.group.remove(this.group.children[0]);
    this.wingmen = [];
    this.active = false;
    if (!silent) this.onToast('🚗 Конвой суперкаров 123 распущен');
  }

  async toggle(heroX, heroZ, heroYaw, force) {
    if (typeof force !== 'boolean' && this.active && this.formation === 'echelon') {
      this.formation = 'column';
      if (this.wingmen[0]) { this.wingmen[0].sideOff = 0.0; this.wingmen[0].backOff = 7.4; }
      if (this.wingmen[1]) { this.wingmen[1].sideOff = 0.0; this.wingmen[1].backOff = 14.8; }
      this.onToast('🚗 Конвой 123: строй КОЛОННА (1 полоса · ещё раз – VIP Кортеж)');
      return true;
    }
    if (typeof force !== 'boolean' && this.active && this.formation === 'column') {
      this.formation = 'escort';
      if (this.wingmen[0]) { this.wingmen[0].sideOff = 0.0; this.wingmen[0].backOff = -8.6; }
      if (this.wingmen[1]) { this.wingmen[1].sideOff = 0.0; this.wingmen[1].backOff = 8.2; }
      this.onToast('🚗 Конвой 123: VIP КОРТЕЖ (ведущий впереди + замыкающий · ещё раз – распустить)');
      return true;
    }
    const want = typeof force === 'boolean' ? force : !this.active;
    if (!want) {
      this.clear(false);
      return false;
    }
    this.clear(true);
    this.active = true;
    this.formation = 'echelon';

    const specs = [
      { id: 'skyline', paint: 0x16448a, neon: 0x26ecff, sideOff: -3.6, backOff: 6.8, name: 'GT-R R34' },
      { id: 'lambo',   paint: 0xe8a818, neon: 0xff36a8, sideOff:  3.6, backOff: 9.2, name: 'Centenario' },
    ];

    const fx = -Math.sin(heroYaw), fz = -Math.cos(heroYaw);
    const rx = Math.cos(heroYaw), rz = -Math.sin(heroYaw);

    for (const sp of specs) {
      const slot = new THREE.Group();
      const sx = heroX + rx * sp.sideOff - fx * sp.backOff;
      const sz = heroZ + rz * sp.sideOff - fz * sp.backOff;
      slot.position.set(sx, this._groundY(sx, sz), sz);
      slot.rotation.y = heroYaw;

      const nc = document.createElement('canvas'); nc.width = 128; nc.height = 128;
      const nctx = nc.getContext('2d');
      const ng = nctx.createRadialGradient(64, 64, 10, 64, 64, 62);
      const hexStr = '#' + sp.neon.toString(16).padStart(6, '0');
      ng.addColorStop(0.0, hexStr);
      ng.addColorStop(0.55, hexStr + '88');
      ng.addColorStop(1.0, hexStr + '00');
      nctx.fillStyle = ng; nctx.fillRect(0, 0, 128, 128);
      const glowMat = new THREE.MeshBasicMaterial({
        map: new THREE.CanvasTexture(nc), transparent: true, opacity: 0.72,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      const under = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 5.8), glowMat);
      under.rotation.x = -Math.PI * 0.5;
      under.position.y = 0.08;
      slot.add(under);
      // Warm night xenon headlight beam pool ahead of each convoy supercar!
      const hlMat = new THREE.MeshBasicMaterial({
        map: new THREE.CanvasTexture(nc), color: 0xeef6ff, transparent: true, opacity: 0.24,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      const hlPool = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 7.5), hlMat);
      hlPool.rotation.x = -Math.PI * 0.5;
      hlPool.position.set(0, 0.09, -5.6);
      slot.add(hlPool);
      this.group.add(slot);

      const wm = {
        slot,
        glowMat,
        hlMat,
        wheels: [],
        x: sx,
        z: sz,
        yaw: heroYaw,
        speed: 0,
        sideOff: sp.sideOff,
        backOff: sp.backOff,
      };
      this.wingmen.push(wm);

      if (this.loadGlbCar) {
        this.loadGlbCar(sp.id, sp.paint).then(inst => {
          if (!this.active || !inst?.car || !this.wingmen.includes(wm)) return;
          slot.add(inst.car);
          wm.wheels = inst.wheels || [];
        }).catch(() => {});
      }
    }

    this.onChime();
    this.onToast('🚗 Конвой 123 в строю! Skyline GT-R R34 + Lamborghini Centenario едут с тобой!');
    return true;
  }

  snapToHero(heroX, heroZ, heroYaw) {
    if (!this.active) return;
    const fx = -Math.sin(heroYaw), fz = -Math.cos(heroYaw);
    const rx = Math.cos(heroYaw), rz = -Math.sin(heroYaw);
    for (const wm of this.wingmen) {
      wm.x = heroX + rx * wm.sideOff - fx * wm.backOff;
      wm.z = heroZ + rz * wm.sideOff - fz * wm.backOff;
      wm.yaw = heroYaw;
      wm.slot.position.set(wm.x, this._groundY(wm.x, wm.z), wm.z);
      wm.slot.rotation.y = wm.yaw;
    }
  }

  flashWave() {
    if (!this.active) return false;
    this.flashTimer = 1.15;
    return true;
  }

  update(dt, t, { heroX, heroZ, heroYaw, heroSpeed, timeMode }) {
    if (!this.active || !this.wingmen.length) return;
    if (this.flashTimer > 0) this.flashTimer = Math.max(0, this.flashTimer - dt);
    const fx = -Math.sin(heroYaw), fz = -Math.cos(heroYaw);
    const rx = Math.cos(heroYaw), rz = -Math.sin(heroYaw);
    const neonAlpha = timeMode === 'day' ? 0.16 : timeMode === 'sunset' ? 0.46 : 0.72;

    for (let i = 0; i < this.wingmen.length; i++) {
      const wm = this.wingmen[i];
      wm.glowMat.opacity = neonAlpha + 0.10 * Math.sin(t * 4.2 + i * 1.8);
      if (wm.hlMat) {
        const flashBoost = this.flashTimer > 0 && Math.sin(t * 26) > 0 ? 0.56 : 0;
        const baseHl = timeMode === 'day' ? 0.0 : timeMode === 'sunset' ? 0.16 : 0.30;
        wm.hlMat.opacity = Math.min(0.88, baseHl + flashBoost);
      }

      // Dynamic formation target smoothly stretches slightly at high speeds
      const stretch = Math.min(4.0, Math.abs(heroSpeed) * 0.12);
      const dynBack = wm.backOff >= 0 ? (wm.backOff + stretch) : (wm.backOff - stretch * 0.65);
      const tx = heroX + rx * wm.sideOff - fx * dynBack;
      const tz = heroZ + rz * wm.sideOff - fz * dynBack;
      const dx = tx - wm.x;
      const dz = tz - wm.z;
      const dist = Math.hypot(dx, dz);

      if (dist > 140) {
        // Auto-rejoin cleanly after a teleport!
        wm.x = tx; wm.z = tz; wm.yaw = heroYaw; wm.speed = Math.abs(heroSpeed);
      } else {
        const followRate = Math.min(1, dt * (dist > 14 ? 4.6 : 3.2));
        const nx = wm.x + dx * followRate;
        const nz = wm.z + dz * followRate;
        const stepDist = Math.hypot(nx - wm.x, nz - wm.z);
        wm.speed = stepDist / Math.max(0.008, dt);
        if (stepDist > 0.04) {
          const moveYaw = Math.atan2(-(nx - wm.x), -(nz - wm.z));
          const blend = Math.min(1, dist / 9.0);
          let targetYaw = heroYaw;
          if (blend > 0.25) {
            let dAng = moveYaw - heroYaw;
            while (dAng > Math.PI) dAng -= Math.PI * 2;
            while (dAng < -Math.PI) dAng += Math.PI * 2;
            targetYaw = heroYaw + dAng * blend;
          }
          let yDiff = targetYaw - wm.yaw;
          while (yDiff > Math.PI) yDiff -= Math.PI * 2;
          while (yDiff < -Math.PI) yDiff += Math.PI * 2;
          wm.yaw += yDiff * Math.min(1, dt * 6.5);
        } else {
          let yDiff = heroYaw - wm.yaw;
          while (yDiff > Math.PI) yDiff -= Math.PI * 2;
          while (yDiff < -Math.PI) yDiff += Math.PI * 2;
          wm.yaw += yDiff * Math.min(1, dt * 5.0);
        }
        wm.x = nx;
        wm.z = nz;
      }

      const gy = this._groundY(wm.x, wm.z);
      wm.slot.position.set(wm.x, gy, wm.z);
      wm.slot.rotation.y = wm.yaw;
      for (const w of wm.wheels) w.rotation.x -= wm.speed * dt * 2.6;
    }
  }
}
