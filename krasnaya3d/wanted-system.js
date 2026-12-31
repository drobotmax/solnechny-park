import * as THREE from './vendor/three-bundle.js';
import { buildVehicle } from './vehicles.js?v=193';

/**
 * GTA 6 Wanted Level & Krasnodar DPS 123 Police Pursuit System (?v=193):
 * - 1..5 Wanted Stars triggered by traffic collisions, hitting police, or reckless speeding (>130 km/h)
 * - Live DPS 123 Interceptor sedans with flashing red/blue lightbars & road-cast strobe pools
 * - Distance-attenuated procedural Russian DPS wail/yelp siren
 * - GTA-style Escape / Cooldown phase (blinking stars when out of sight > 115m -> cash escape bonus!)
 * - GTA Pay 'n' Spray mechanic: repainting car in Garage immediately clears Wanted Level!
 * - Flashing red/blue radar cones & blips on the HUD minimap
 */
export class WantedChaseManager {
  constructor(worldRoot, elevation, callbacks = {}) {
    this.root = worldRoot;
    this.elevation = elevation;
    this.isBlocked = callbacks.isBlocked || (() => false);
    this.onToast = callbacks.onToast || (() => {});
    this.addMoney = callbacks.addMoney || (() => {});
    this.onChime = callbacks.onChime || (() => {});
    this.onStarUp = callbacks.onStarUp || (() => {});
    this.onEscaped = callbacks.onEscaped || (() => {});
    this.getAudioContext = callbacks.getAudioContext || (() => null);
    this.getMasterNode = callbacks.getMasterNode || (() => null);
    this.isMuted = callbacks.isMuted || (() => false);

    this.stars = 0;            // 0..5
    this.heat = 0;             // continuous escalation meter
    this.evading = false;      // blinking stars when out of sight
    this.evadeTimer = 0;       // counts down to 0 -> wanted cleared!
    this.evadeDuration = 12.0;
    this.speedingTimer = 0;
    this.bustedTimer = 0;
    this.cooldownGrace = 0;

    this.units = [];           // active DPS interceptor units
    this.heli = null;          // 3★-5★ DPS/OMON chase helicopter with sweeping searchlight!
    this.group = new THREE.Group();
    this.root.add(this.group);

    // Procedural DPS wail/yelp siren oscillator nodes (lazily created on first chase)
    this.sirenOsc = null;
    this.sirenGain = null;

    this.hudEl = document.getElementById('wantedHud');
    this.starsEl = document.getElementById('wantedStars');
    this.statusEl = document.getElementById('wantedStatus');
    this.barFillEl = document.getElementById('wantedBarFill');
    this.mmBox = document.getElementById('minimapBox');
    this._renderHud();
  }

  setElevation(elev) {
    this.elevation = elev;
  }

  _groundY(wx, wz) {
    return this.elevation ? this.elevation.heightWorld(wx, wz) : 0;
  }

  _ensureSiren() {
    if (this.sirenOsc) return;
    const ctx = this.getAudioContext();
    const master = this.getMasterNode();
    if (!ctx || !master) return;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 680;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1100;
    bp.Q.value = 1.8;
    const g = ctx.createGain();
    g.gain.value = 0.0;
    osc.connect(bp); bp.connect(g); g.connect(master);
    osc.start();
    this.sirenOsc = osc;
    this.sirenGain = g;
  }

  _updateSiren(t, minDist) {
    if (this.stars <= 0 || this.isMuted() || minDist > 160) {
      if (this.sirenGain) {
        const ctx = this.getAudioContext();
        if (ctx) this.sirenGain.gain.setTargetAtTime(0.0, ctx.currentTime, 0.08);
      }
      return;
    }
    this._ensureSiren();
    const ctx = this.getAudioContext();
    if (!ctx || ctx.state !== 'running' || !this.sirenOsc || !this.sirenGain) return;
    // Authentic alternating Russian DPS siren (yelp at 3+ stars, wail at 1-2 stars)
    const rate = this.stars >= 3 ? 5.2 : 2.1;
    const wave = 0.5 + 0.5 * Math.sin(t * rate * Math.PI);
    const freq = 640 + wave * 340;
    const prox = Math.max(0, 1 - minDist / 150);
    const vol = Math.min(0.11, prox * prox * 0.12);
    this.sirenOsc.frequency.setTargetAtTime(freq, ctx.currentTime, 0.04);
    this.sirenGain.gain.setTargetAtTime(vol, ctx.currentTime, 0.06);
  }

  setWanted(level, reason = '') {
    const next = Math.max(0, Math.min(5, Math.round(level)));
    if (next === 0) {
      this.clearWanted(reason);
      return;
    }
    const raised = next > this.stars;
    this.stars = next;
    this.evading = false;
    this.evadeDuration = 10 + this.stars * 2.5;
    this.evadeTimer = this.evadeDuration;
    this.bustedTimer = 0;
    if (raised) this.onStarUp(this.stars);
    if (raised && reason) {
      const dispatch = this.stars >= 4
        ? `📻 ДПС-123 (${this.stars}★): ${reason} · Вызван спецназ ОМОН и вертолёт!`
        : this.stars >= 3
          ? `📻 ДПС-123 (${this.stars}★): ${reason} · Поднят вертолёт перехвата!`
          : `★ Розыск ДПС (${this.stars}★): ${reason}`;
      this.onToast(dispatch);
    }
    this._renderHud();
  }

  addStar(delta = 1, reason = '') {
    if (this.cooldownGrace > 0 && this.stars === 0) return;
    const target = Math.min(5, this.stars + delta);
    if (target > this.stars) {
      this.setWanted(target, reason);
    } else if (this.stars > 0) {
      this.evading = false;
      this.evadeTimer = this.evadeDuration;
    }
  }

  clearWanted(toastMsg = '') {
    this.stars = 0;
    this.heat = 0;
    this.evading = false;
    this.evadeTimer = 0;
    this.bustedTimer = 0;
    this.cooldownGrace = 4.0;
    for (const u of this.units) this.group.remove(u.mesh);
    this.units.length = 0;
    this._clearRoadblock();
    this._clearHeli();
    this._updateSiren(0, 999);
    if (toastMsg) this.onToast(toastMsg);
    this._renderHud();
  }

  onRepaintCar() {
    if (this.stars > 0) {
      this.clearWanted('Покраска в Гараже сбросила розыск ДПС 123!');
      this.onChime();
    }
  }

  onTrafficCrash(impact, isPolice = false) {
    if (isPolice) {
      this.addStar(this.stars < 2 ? 2 : 1, 'Столкновение с патрулём ДПС 123!');
      return;
    }
    if (impact > 0.34) {
      this.heat += impact * 1.45;
      if (this.stars === 0 && this.heat >= 0.85) {
        this.heat = 0;
        this.addStar(1, 'ДТП с транспортом');
      } else if (this.stars > 0 && this.heat >= 1.35) {
        this.heat = 0;
        this.addStar(1, 'Опасное вождение и таран');
      }
    }
  }

  _spawnInterceptor(px, pz, pyaw) {
    const useOmon = this.stars >= 4 && this.units.length >= 1;
    const v = buildVehicle(useOmon ? 'omon' : 'police', useOmon ? 0x141820 : 0xf6f8fc, true);
    const carMesh = v.car;
    // Add glowing red/blue strobe ground pools under the police interceptor
    const redGlow = new THREE.PointLight(0xff2030, 5.5, 16, 1.8);
    redGlow.position.set(-0.45, 1.95, 0.05);
    const blueGlow = new THREE.PointLight(0x2078ff, 5.5, 16, 1.8);
    blueGlow.position.set(0.45, 1.95, 0.05);
    carMesh.add(redGlow);
    carMesh.add(blueGlow);
    // Wide radial additive siren ground reflection pool splashing red/blue across wet asphalt!
    const pc = document.createElement('canvas'); pc.width = 64; pc.height = 64;
    const pctx = pc.getContext('2d');
    const pg = pctx.createRadialGradient(32, 32, 4, 32, 32, 31);
    pg.addColorStop(0.0, 'rgba(255,255,255,0.9)'); pg.addColorStop(0.5, 'rgba(255,255,255,0.35)'); pg.addColorStop(1.0, 'rgba(255,255,255,0)');
    pctx.fillStyle = pg; pctx.fillRect(0, 0, 64, 64);
    const sirenPoolMat = new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(pc), color: 0xff2030, transparent: true, opacity: 0.42,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const sirenPool = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 8.6), sirenPoolMat);
    sirenPool.rotation.x = -Math.PI * 0.5;
    sirenPool.position.y = 0.09;
    carMesh.add(sirenPool);

    // Pick a clear spawn point 78..105m behind or ahead-side of the player
    let sx = px, sz = pz;
    const baseAngles = [Math.PI, 0.25, -0.25, Math.PI * 0.72, -Math.PI * 0.72, Math.PI * 0.45];
    for (let k = 0; k < baseAngles.length; k++) {
      const ang = pyaw + baseAngles[(k + this.units.length) % baseAngles.length] + (Math.random() - 0.5) * 0.25;
      const dist = 74 + Math.random() * 26;
      const cx = px - Math.sin(ang) * dist;
      const cz = pz - Math.cos(ang) * dist;
      if (!this.isBlocked(cx, cz)) {
        sx = cx; sz = cz;
        break;
      }
    }
    const sy = this._groundY(sx, sz);
    const yawToPlayer = Math.atan2(-(px - sx), -(pz - sz));
    carMesh.position.set(sx, sy, sz);
    carMesh.rotation.y = yawToPlayer;
    this.group.add(carMesh);

    this.units.push({
      mesh: carMesh,
      wheels: v.wheels || [],
      redGlow,
      blueGlow,
      sirenPoolMat,
      x: sx,
      z: sz,
      yaw: yawToPlayer,
      speed: 14,
      stuckTime: 0,
      phase: this.units.length * 1.9,
    });
  }

  _clearRoadblock() {
    if (this.roadblock) {
      this.group.remove(this.roadblock.group);
      this.roadblock = null;
    }
  }

  _clearHeli() {
    if (this.heli) {
      this.group.remove(this.heli.group);
      this.group.remove(this.heli.spotPool);
      this.heli = null;
    }
  }

  _spawnHeli(px, pz) {
    this._clearHeli();
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x18263c, roughness: 0.35, metalness: 0.45 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.3 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x52c8ff, emissive: 0x144c78, emissiveIntensity: 0.65, roughness: 0.15, metalness: 0.6 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x16181e, roughness: 0.5 });

    // Fuselage + white DPS stripe + glazed nose canopy
    const fuse = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.2, 7.6), bodyMat);
    g.add(fuse);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.56, 0.55, 7.4), stripeMat);
    stripe.position.y = -0.1; g.add(stripe);
    const nose = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.5, 2.4), glassMat);
    nose.position.set(0, 0.1, -4.1); g.add(nose);
    // Tail boom & stabilizer
    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.65, 7.2), bodyMat);
    boom.position.set(0, 0.35, 6.8); g.add(boom);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.2, 1.4), stripeMat);
    fin.position.set(0, 1.1, 10.1); g.add(fin);
    // Landing skids
    for (const sx of [-1.25, 1.25]) {
      const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 6.2, 6), darkMat);
      skid.rotation.x = Math.PI * 0.5; skid.position.set(sx, -1.65, -0.4); g.add(skid);
    }
    // Spinning 4-blade overhead main rotor
    const mainRotor = new THREE.Group();
    mainRotor.position.set(0, 1.55, -0.3);
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(12.4, 0.08, 0.44), darkMat);
    const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.08, 12.4), darkMat);
    mainRotor.add(b1, b2);
    g.add(mainRotor);
    // Spinning tail rotor
    const tailRotor = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.4, 0.24), darkMat);
    tailRotor.position.set(0.46, 1.1, 10.1);
    g.add(tailRotor);
    // Red/blue belly strobe bulbs
    const redStrobe = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2838 }));
    redStrobe.position.set(-1.3, -0.95, 0);
    const blueStrobe = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), new THREE.MeshBasicMaterial({ color: 0x3298ff }));
    blueStrobe.position.set(1.3, -0.95, 0);
    g.add(redStrobe, blueStrobe);

    // Soft gradient volumetric searchlight cone pointing downward toward the player's supercar!
    const beamPivot = new THREE.Group();
    beamPivot.position.set(0, -1.1, -3.5);
    const cg = document.createElement('canvas'); cg.width = 32; cg.height = 128;
    const cctx = cg.getContext('2d');
    const cgrad = cctx.createLinearGradient(0, 0, 0, 128);
    cgrad.addColorStop(0.0, 'rgba(235,248,255,0.85)');
    cgrad.addColorStop(0.55, 'rgba(185,232,255,0.38)');
    cgrad.addColorStop(1.0, 'rgba(160,220,255,0.0)');
    cctx.fillStyle = cgrad; cctx.fillRect(0, 0, 32, 128);
    const coneGeo = new THREE.ConeGeometry(7.2, 42, 20, 1, true);
    coneGeo.translate(0, -21, 0);
    coneGeo.rotateX(-Math.PI * 0.5);
    const coneMat = new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(cg), color: 0xdcf4ff, transparent: true, opacity: 0.14,
      side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const beamCone = new THREE.Mesh(coneGeo, coneMat);
    beamPivot.add(beamCone);
    g.add(beamPivot);

    // Bright additive searchlight ground pool sweeping over the player's supercar
    const sc = document.createElement('canvas'); sc.width = 64; sc.height = 64;
    const sctx = sc.getContext('2d');
    const sg = sctx.createRadialGradient(32, 32, 2, 32, 32, 31);
    sg.addColorStop(0.0, 'rgba(230,248,255,0.68)');
    sg.addColorStop(0.55, 'rgba(180,232,255,0.22)');
    sg.addColorStop(1.0, 'rgba(160,224,255,0)');
    sctx.fillStyle = sg; sctx.fillRect(0, 0, 64, 64);
    const spotPoolMat = new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(sc), transparent: true, opacity: 0.42,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const spotPool = new THREE.Mesh(new THREE.PlaneGeometry(15.5, 15.5), spotPoolMat);
    spotPool.rotation.x = -Math.PI * 0.5;
    this.group.add(spotPool);

    const gy = this._groundY(px, pz);
    g.position.set(px + 28, gy + 28, pz - 28);
    this.group.add(g);
    this.heli = {
      group: g, mainRotor, tailRotor, redStrobe, blueStrobe,
      beamPivot, coneMat, spotPool, spotPoolMat,
      x: px + 28, y: gy + 28, z: pz - 28,
    };
  }

  _spawnRoadblock(px, pz, pyaw) {
    this._clearRoadblock();
    const dist = 108;
    const rx = px - Math.sin(pyaw) * dist;
    const rz = pz - Math.cos(pyaw) * dist;
    if (this.isBlocked(rx, rz)) return;
    const ry = this._groundY(rx, rz);

    const g = new THREE.Group();
    g.position.set(rx, ry, rz);
    g.rotation.y = pyaw;

    const barrierMat = new THREE.MeshStandardMaterial({ color: 0xe62c38, emissive: 0x550810, emissiveIntensity: 0.45, roughness: 0.35 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f7fc, roughness: 0.35 });
    const coneMat = new THREE.MeshStandardMaterial({ color: 0xff6218, emissive: 0x661a00, emissiveIntensity: 0.35, roughness: 0.4 });
    const cones = [];

    // 5 smashable roadblock cones across the avenue
    for (let i = -2; i <= 2; i++) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.85, 8), coneMat);
      c.position.set(i * 1.55, 0.42, 0);
      c.userData = { vx: 0, vy: 0, vz: 0, flying: false };
      g.add(c);
      cones.push(c);
    }

    // Police barrier beam + strobe lights
    const beam = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.28, 0.22), barrierMat);
    beam.position.set(0, 1.02, -0.5);
    g.add(beam);
    for (const sx of [-2.4, 0, 2.4]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.30, 0.24), whiteMat);
      stripe.position.set(sx, 1.02, -0.5);
      g.add(stripe);
    }

    const rLight = new THREE.PointLight(0xff2030, 6.0, 22, 1.7);
    rLight.position.set(-3.2, 2.1, -0.6);
    const bLight = new THREE.PointLight(0x2482ff, 6.0, 22, 1.7);
    bLight.position.set(3.2, 2.1, -0.6);
    g.add(rLight, bLight);

    // Two flanking parked DPS interceptors angling inward
    for (const side of [-1, 1]) {
      const v = buildVehicle('police', 0xf6f8fc, true);
      v.car.position.set(side * 5.2, 0, -1.6);
      v.car.rotation.y = side * 0.65;
      g.add(v.car);
    }

    this.group.add(g);
    this.roadblock = { group: g, x: rx, z: rz, yaw: pyaw, cones, beam, rLight, bLight, smashed: false, smashAge: 0 };
    this.onToast('🚧 Впереди кордон ДПС 123! Прорвись на скорости!');
  }

  _renderHud() {
    if (!this.hudEl || !this.starsEl) return;
    if (this.stars <= 0) {
      this.hudEl.classList.remove('show', 'evading', 'busted');
      this.mmBox?.classList.remove('wanted-flash');
      return;
    }
    this.hudEl.classList.add('show');
    this.hudEl.classList.toggle('evading', this.evading);
    this.hudEl.classList.toggle('busted', this.bustedTimer > 0.6);
    this.mmBox?.classList.toggle('wanted-flash', !this.evading);
    if (this.barFillEl) {
      if (this.bustedTimer > 0.6) {
        this.barFillEl.style.width = `${Math.min(100, Math.round((this.bustedTimer / 3.5) * 100))}%`;
      } else if (this.evading) {
        const pct = Math.max(0, Math.min(100, Math.round((1 - this.evadeTimer / Math.max(1, this.evadeDuration)) * 100)));
        this.barFillEl.style.width = `${pct}%`;
      }
    }

    let html = '';
    for (let i = 1; i <= 5; i++) {
      html += `<span class="w-star${i <= this.stars ? ' on' : ''}">★</span>`;
    }
    this.starsEl.innerHTML = html;
    if (this.statusEl) {
      if (this.bustedTimer > 0.6) {
        this.statusEl.textContent = `ОСТАНОВИТЕСЬ! ДПС (${Math.ceil(3.5 - this.bustedTimer)}с)`;
      } else if (this.evading) {
        this.statusEl.textContent = `УХОД ОТ ПОГОНИ · ${Math.ceil(this.evadeTimer)}с`;
      } else {
        const dTxt = this.lastMinDist < 900 ? ` · ${Math.round(this.lastMinDist)} м` : '';
        this.statusEl.textContent = `ПОГОНЯ ДПС 123 · ${this.units.length} экипаж${this.units.length > 1 ? 'а' : ''}${dTxt}`;
      }
    }
  }

  update(dt, t, { x, z, yaw, speed, onFoot, isRacing }) {
    if (this.cooldownGrace > 0) this.cooldownGrace = Math.max(0, this.cooldownGrace - dt);
    if (this.heat > 0) this.heat = Math.max(0, this.heat - dt * 0.08);

    // Reckless speeding > 135 km/h outside official street races can trigger a 1-star pursuit!
    const kmh = Math.abs(speed) * 3.6;
    if (!onFoot && !isRacing && kmh > 136 && this.stars === 0 && this.cooldownGrace <= 0) {
      this.speedingTimer += dt;
      if (this.speedingTimer > 5.0) {
        this.speedingTimer = 0;
        this.addStar(1, 'Превышение скорости >135 км/ч');
      }
    } else {
      this.speedingTimer = Math.max(0, this.speedingTimer - dt * 1.4);
    }

    if (this.stars <= 0) return;

    // 3-5★ Dynamic Police Roadblock Barricade ahead on the road!
    if (this.stars >= 3 && !this.evading && !onFoot) {
      if (!this.roadblock) {
        this._spawnRoadblock(x, z, yaw);
      } else {
        const rb = this.roadblock;
        const rbDist = Math.hypot(x - rb.x, z - rb.z);
        const st = Math.sin(t * 17) > 0;
        rb.rLight.intensity = st ? 6.5 : 0.4;
        rb.bLight.intensity = st ? 0.4 : 6.5;

        if (!rb.smashed && rbDist < 5.2 && Math.abs(speed) > 6.5) {
          rb.smashed = true;
          rb.beam.visible = false;
          for (const c of rb.cones) {
            c.userData.flying = true;
            c.userData.vx = (Math.random() - 0.5) * 14;
            c.userData.vy = 5.5 + Math.random() * 5.0;
            c.userData.vz = -10 - Math.random() * 12;
          }
          this.addMoney(1000);
          this.onChime();
          this.onToast('💥 ПРОРЫВ КОРДОНА ДПС 123! +1 000 ₽!');
        }
        if (rb.smashed) {
          rb.smashAge += dt;
          for (const c of rb.cones) {
            if (!c.userData.flying) continue;
            c.position.x += c.userData.vx * dt;
            c.position.y += c.userData.vy * dt;
            c.position.z += c.userData.vz * dt;
            c.userData.vy -= 14 * dt;
            c.rotation.x += 9 * dt;
            c.rotation.z += 7 * dt;
            if (c.position.y < 0.15) { c.position.y = 0.15; c.userData.flying = false; }
          }
        }
        if (rbDist > 240 || rb.smashAge > 6.0) {
          this._clearRoadblock();
        }
      }
    } else if (this.roadblock) {
      this._clearRoadblock();
    }

    // 3-5★ Police Chase Helicopter ("Борт-123") with spinning rotors & sweeping searchlight!
    if (this.stars >= 3) {
      if (!this.heli) this._spawnHeli(x, z);
      const h = this.heli;
      const orbAng = t * 0.52;
      const leadX = x - Math.sin(yaw) * 20;
      const leadZ = z - Math.cos(yaw) * 20;
      const tx = leadX + Math.cos(orbAng) * 26;
      const tz = leadZ + Math.sin(orbAng) * 26;
      const gyP = this._groundY(x, z);
      const ty = gyP + (this.evading ? 44 : 26) + Math.sin(t * 1.4) * 2.2;
      h.x += (tx - h.x) * Math.min(1, dt * 1.8);
      h.y += (ty - h.y) * Math.min(1, dt * 1.8);
      h.z += (tz - h.z) * Math.min(1, dt * 1.8);
      h.group.position.set(h.x, h.y, h.z);
      const hYaw = Math.atan2(-(x - h.x), -(z - h.z));
      h.group.rotation.set(0.14, hYaw, Math.sin(t * 0.9) * 0.12);
      h.mainRotor.rotation.y += dt * 26.0;
      h.tailRotor.rotation.x += dt * 34.0;
      const hs = Math.sin(t * 14) > 0;
      h.redStrobe.visible = hs;
      h.blueStrobe.visible = !hs;
      const sweepX = x + Math.sin(t * 1.7) * (this.evading ? 10.0 : 2.2);
      const sweepZ = z + Math.cos(t * 1.3) * (this.evading ? 10.0 : 2.2);
      h.beamPivot.lookAt(sweepX + this.root.position.x, gyP + 0.5, sweepZ + this.root.position.z);
      h.spotPool.position.set(sweepX, gyP + 0.14, sweepZ);
      h.spotPool.visible = !this.evading;
      h.coneMat.opacity = this.evading ? 0.05 : 0.11;
    } else if (this.heli) {
      this._clearHeli();
    }

    const desiredUnits = this.stars >= 4 ? 3 : this.stars >= 2 ? 2 : 1;
    while (this.units.length < desiredUnits) {
      this._spawnInterceptor(x, z, yaw);
    }
    while (this.units.length > desiredUnits) {
      const rem = this.units.pop();
      this.group.remove(rem.mesh);
    }

    let minDist = 1e9;
    let closeBlocking = false;
    const maxChaseSpeed = 24 + this.stars * 4.2; // up to ~162 km/h at 5 stars

    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      // Flank offset so multiple interceptors don't stack on top of each other
      const flank = i === 0 ? 0 : (i % 2 === 1 ? 4.2 : -4.2);
      const tx = x + Math.cos(yaw) * flank;
      const tz = z - Math.sin(yaw) * flank;
      const dx = tx - u.x;
      const dz = tz - u.z;
      const dist = Math.hypot(dx, dz);
      const realDist = Math.hypot(x - u.x, z - u.z);
      if (realDist < minDist) minDist = realDist;

      // Relocate stuck or ultra-far units ahead of player if still actively pursued
      if (realDist > 260 && !this.evading) {
        const ang = yaw + (Math.random() - 0.5) * 0.7;
        const nx = x - Math.sin(ang) * 115;
        const nz = z - Math.cos(ang) * 115;
        if (!this.isBlocked(nx, nz)) {
          u.x = nx; u.z = nz; u.stuckTime = 0;
        }
      }

      const desiredYaw = Math.atan2(-dx, -dz);
      let dYaw = desiredYaw - u.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      u.yaw += Math.max(-2.6 * dt, Math.min(2.6 * dt, dYaw * 3.4 * dt));

      const targetSp = realDist < 8.5 ? Math.max(2.0, Math.abs(speed) * 0.9) : maxChaseSpeed;
      u.speed += (targetSp - u.speed) * Math.min(1, dt * 2.8);

      const fx = -Math.sin(u.yaw), fz = -Math.cos(u.yaw);
      const candX = u.x + fx * u.speed * dt;
      const candZ = u.z + fz * u.speed * dt;

      if (!this.isBlocked(candX, candZ)) {
        u.x = candX; u.z = candZ;
        u.stuckTime = Math.max(0, u.stuckTime - dt * 2);
      } else {
        // Steer cleanly around building/curb obstacle
        const altYaw = u.yaw + (i % 2 === 0 ? 1.05 : -1.05);
        const ax = u.x - Math.sin(altYaw) * u.speed * 0.65 * dt;
        const az = u.z - Math.cos(altYaw) * u.speed * 0.65 * dt;
        if (!this.isBlocked(ax, az)) {
          u.x = ax; u.z = az; u.yaw = altYaw;
        } else {
          u.yaw += 1.8 * dt;
          u.speed *= 0.6;
          u.stuckTime += dt;
        }
      }

      // Soft separation between police cars
      for (let j = i + 1; j < this.units.length; j++) {
        const o = this.units[j];
        const sdx = u.x - o.x, sdz = u.z - o.z;
        const sd = Math.hypot(sdx, sdz);
        if (sd > 0.01 && sd < 4.5) {
          const push = (4.5 - sd) * 0.5;
          u.x += (sdx / sd) * push; u.z += (sdz / sd) * push;
          o.x -= (sdx / sd) * push; o.z -= (sdz / sd) * push;
        }
      }

      const gy = this._groundY(u.x, u.z);
      u.mesh.position.set(u.x, gy, u.z);
      u.mesh.rotation.y = u.yaw;
      for (const w of u.wheels) w.rotation.x -= u.speed * dt * 2.6;

      // Alternate red/blue roof & ground glow strobe!
      const strobe = Math.sin(t * 15 + u.phase) > 0;
      u.redGlow.intensity = strobe ? 6.2 : 0.4;
      u.blueGlow.intensity = strobe ? 0.4 : 6.2;
      if (u.sirenPoolMat) {
        u.sirenPoolMat.color.setHex(strobe ? 0xff2438 : 0x2484ff);
      }

      if (realDist < 7.8) closeBlocking = true;
    }

    // Escape / Evade timer when >112m away from all DPS units
    if (minDist > 112) {
      this.evading = true;
      this.evadeTimer -= dt;
      if (this.evadeTimer <= 0) {
        const bonus = this.stars * 500;
        this.addMoney(bonus);
        this.onChime();
        this.onEscaped(this.stars);
        this.clearWanted(`Ушёл от погони ДПС! +${bonus.toLocaleString('ru-RU')} ₽`);
        return;
      }
    } else {
      this.evading = false;
      this.evadeTimer = Math.min(this.evadeDuration, this.evadeTimer + dt * 2.5);
    }

    // Busted / Fine if pinned stationary right next to a DPS unit
    if (closeBlocking && Math.abs(speed) < 1.8) {
      this.bustedTimer += dt;
      if (this.bustedTimer >= 3.5) {
        const fine = this.stars * 300;
        this.addMoney(-fine);
        this.clearWanted(`Остановлен ДПС 123 · Штраф -${fine.toLocaleString('ru-RU')} ₽`);
        return;
      }
    } else {
      this.bustedTimer = Math.max(0, this.bustedTimer - dt * 1.6);
    }

    this.lastMinDist = minDist;
    // Periodic atmospheric Krasnodar DPS 123 police scanner chatter during high-star chases!
    this.chatterTimer = (this.chatterTimer || 0) - dt;
    if (this.stars >= 2 && !this.evading && this.chatterTimer <= 0) {
      this.chatterTimer = 14.0 + Math.random() * 6.0;
      const lines = this.stars >= 4
        ? [
            `📻 Борт-123: «Цель идёт ${Math.round(kmh)} км/ч, держим в луче прожектора!»`,
            '📻 Диспетчер ДПС: «Броневикам ОМОН перекрыть проспект впереди!»',
          ]
        : [
            `📻 ДПС-123: «Нарушитель на суперкаре (${Math.round(kmh)} км/ч), всем постам перехват!»`,
            '📻 Диспетчер-123: «Подключаем дополнительный экипаж к погоне!»',
          ];
      this.onToast(lines[Math.floor(Math.random() * lines.length)]);
    }
    this._updateSiren(t, minDist);
    this._renderHud();
  }

  /** Draw live flashing red/blue DPS units and vision cones on the HUD minimap */
  drawOnMinimap(ctx, activeX, activeZ, sc, t) {
    if (this.stars <= 0 || !this.units.length) return;
    const redPhase = Math.sin(t * 14) > 0;
    for (const u of this.units) {
      const mx = (u.x - activeX) * sc;
      const my = (u.z - activeZ) * sc;
      if (mx * mx + my * my > 78 * 78) continue;

      // Vision cone
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(-u.yaw - Math.PI * 0.5);
      ctx.fillStyle = redPhase ? 'rgba(255, 58, 72, 0.24)' : 'rgba(56, 152, 255, 0.24)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 26, -0.45, 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Pulsing police blip
      ctx.fillStyle = redPhase ? '#ff3044' : '#389cff';
      ctx.beginPath();
      ctx.arc(mx, my, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    if (this.roadblock && !this.roadblock.smashed) {
      const rx = (this.roadblock.x - activeX) * sc;
      const ry = (this.roadblock.z - activeZ) * sc;
      if (rx * rx + ry * ry <= 76 * 76) {
        ctx.strokeStyle = redPhase ? '#ff3a48' : '#38b2ff';
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        ctx.moveTo(rx - 6, ry);
        ctx.lineTo(rx + 6, ry);
        ctx.stroke();
      }
    }
    if (this.heli) {
      const hx = (this.heli.x - activeX) * sc;
      const hy = (this.heli.z - activeZ) * sc;
      if (hx * hx + hy * hy <= 76 * 76) {
        ctx.save();
        ctx.translate(hx, hy);
        ctx.rotate(t * 14);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-6, 0); ctx.lineTo(6, 0);
        ctx.moveTo(0, -6); ctx.lineTo(0, 6);
        ctx.stroke();
        ctx.fillStyle = redPhase ? '#ff2c40' : '#38a4ff';
        ctx.beginPath(); ctx.arc(0, 0, 2.8, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }
  }

  getState() {
    return { stars: this.stars, evading: this.evading, units: this.units.length };
  }
}
