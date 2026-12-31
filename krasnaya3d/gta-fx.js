import * as THREE from './vendor/three-bundle.js';

/**
 * GTA 6 Visual Polish & Driving Juice Module (?v=215):
 * 1. GtaAtmospherePass: Filmic Vice-City / Kuban split-tone color grading per time-of-day,
 *    subtle cinema vignette, turbo radial chromatic-edge speed sense, lens raindrops & storm flash.
 * 2. TireSkidmarkPool: Persistent asphalt rubber skidmarks laid beneath rear tires on drift/hard brake.
 * 3. ExhaustNitroRig: Animated twin blue-orange exhaust flames + gear-shift backfire pop on hero car.
 * 4. WeatherController: Clear / Rain / Kuban Thunderstorm with wet road sheen & lightning flashes.
 */

export class GtaAtmospherePass {
  constructor() {
    this.enabled = true;
    this.needsSwap = true;
    this.clear = false;
    this.renderToScreen = false;

    this.uniforms = {
      tDiffuse: { value: null },
      uTime: { value: 0 },
      uSpeedNorm: { value: 0 },      // 0..1 above 85 km/h
      uTurbo: { value: 0 },          // 0..1 smooth turbo intensity
      uRain: { value: 0 },           // 0..1 lens droplets
      uLightning: { value: 0 },      // 0..1 brief sky flash
      uFocus: { value: 0 },          // 0..1 GTA Franklin Driving Focus slow-mo tint
      uTimeMode: { value: 1 },       // 0=day, 1=sunset, 2=night
      uVignette: { value: 0.24 },
    };

    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse;
        uniform float uTime;
        uniform float uSpeedNorm;
        uniform float uTurbo;
        uniform float uRain;
        uniform float uLightning;
        uniform float uFocus;
        uniform float uTimeMode;
        uniform float uVignette;
        varying vec2 vUv;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        // Subtle screen-space camera raindrop streaks when raining
        vec2 rainWarp(vec2 uv, float t) {
          vec2 g = uv * vec2(18.0, 9.0);
          g.y += t * 0.55;
          vec2 id = floor(g);
          vec2 f = fract(g) - 0.5;
          float n = hash21(id);
          if (n < 0.72) return vec2(0.0);
          float dropY = fract(t * (0.28 + n * 0.35) + n * 6.28) - 0.5;
          vec2 d = f - vec2((n - 0.86) * 1.4, -dropY * 0.65);
          d.y *= 0.45;
          float r = length(d);
          float mask = smoothstep(0.16, 0.04, r);
          return d * mask * 0.018;
        }

        void main() {
          vec2 uv = vUv;
          vec2 center = uv - 0.5;
          float dist = length(center);

          if (uRain > 0.05) {
            uv = clamp(uv + rainWarp(uv, uTime * (1.0 + uSpeedNorm * 1.4)) * uRain, 0.001, 0.999);
          }

          // Subtle GTA-style high-speed edge chromatic aberration + 3-tap radial motion blur (>125 km/h)
          float ca = (uSpeedNorm * 0.0018 + uTurbo * 0.0028) * smoothstep(0.22, 0.78, dist);
          vec2 dir = center * ca;
          vec3 col;
          if (ca > 0.0001) {
            col.r = texture2D(tDiffuse, clamp(uv + dir, 0.001, 0.999)).r;
            col.g = texture2D(tDiffuse, uv).g;
            col.b = texture2D(tDiffuse, clamp(uv - dir, 0.001, 0.999)).b;
            float mb = smoothstep(0.32, 0.95, uSpeedNorm + uTurbo * 0.35) * smoothstep(0.26, 0.76, dist) * 0.012;
            if (mb > 0.0004) {
              vec3 b1 = texture2D(tDiffuse, clamp(uv - center * mb, 0.001, 0.999)).rgb;
              vec3 b2 = texture2D(tDiffuse, clamp(uv - center * mb * 2.0, 0.001, 0.999)).rgb;
              col = col * 0.56 + b1 * 0.28 + b2 * 0.16;
            }
          } else {
            col = texture2D(tDiffuse, uv).rgb;
          }

          // GTA 6 Filmic Split-Tone Grade (subtle, preserves realistic daylight & night contrast)
          float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
          if (uTimeMode < 0.5) {
            // Day: crisp Mediterranean Kuban sunshine (warm highlights, gentle cool shadow depth)
            vec3 shadowTint = vec3(0.95, 0.98, 1.04);
            vec3 hiTint = vec3(1.04, 1.01, 0.95);
            col *= mix(shadowTint, hiTint, smoothstep(0.15, 0.85, luma));
            col = mix(vec3(luma), col, 1.08);
          } else if (uTimeMode < 1.5) {
            // Sunset: Vice-City golden-hour amber highlights + volumetric horizon scattering!
            vec3 shadowTint = vec3(0.92, 0.94, 1.08);
            vec3 hiTint = vec3(1.11, 1.00, 0.89);
            col *= mix(shadowTint, hiTint, smoothstep(0.10, 0.82, luma));
            col = mix(vec3(luma), col, 1.13);
            float horizonGlow = exp(-pow((uv.y - 0.56) * 4.4, 2.0)) * (1.0 - smoothstep(0.0, 0.85, abs(uv.x - 0.5)));
            col += vec3(0.11, 0.055, 0.025) * horizonGlow * (0.45 + 0.55 * smoothstep(0.15, 0.8, luma));
          } else {
            // Night: deep cinema navy shadows + vivid neon warm/cyan punch
            vec3 shadowTint = vec3(0.90, 0.95, 1.08);
            vec3 hiTint = vec3(1.08, 1.02, 0.98);
            col *= mix(shadowTint, hiTint, smoothstep(0.08, 0.75, luma));
            col = mix(vec3(luma), col, 1.14);
          }

          // Rain cool moody atmospheric pull + wet-night Vice neon mirror contrast
          if (uRain > 0.01) {
            col = mix(col, col * vec3(0.90, 0.96, 1.07), uRain * 0.44);
            if (uTimeMode > 0.5) {
              float wetHi = smoothstep(0.42, 0.95, luma);
              col += col * vec3(0.08, 0.12, 0.18) * wetHi * uRain;
              float roadMask = smoothstep(0.54, 0.14, uv.y);
              col = mix(col, col * col * 1.18, roadMask * uRain * 0.16);
            }
          }

          // Distant storm lightning sky flash
          if (uLightning > 0.005) {
            col += vec3(0.24, 0.30, 0.42) * uLightning * (0.45 + 0.55 * smoothstep(0.35, 1.0, uv.y));
          }

          // GTA 6 Franklin Driving Focus (N) bullet-time electric cyan-gold filmic tint!
          if (uFocus > 0.01) {
            vec3 focusTint = mix(vec3(0.84, 0.98, 1.14), vec3(1.02, 1.08, 1.18), luma);
            col = mix(col, col * focusTint, uFocus * 0.72);
            col *= 1.0 - smoothstep(0.32, 0.90, dist) * (uFocus * 0.28);
          }

          // Gentle cinema vignette (slightly stronger at turbo speeds)
          float vigAmt = uVignette + uTurbo * 0.14 + uSpeedNorm * 0.08;
          float vig = 1.0 - smoothstep(0.46, 0.96, dist) * vigAmt;
          col *= vig;

          // Extreme-speed peripheral GTA radial motion streaks (>145 km/h or turbo runway sprint!)
          if (uSpeedNorm > 0.45) {
            float ang = atan(center.y, center.x);
            float streak = pow(max(0.0, sin(ang * 34.0 + uTime * 18.0) * sin(ang * 19.0 - uTime * 11.0)), 4.0);
            float edge = smoothstep(0.36, 0.78, dist) * smoothstep(0.45, 1.0, uSpeedNorm);
            col += vec3(0.75, 0.90, 1.0) * streak * edge * (0.14 + uTurbo * 0.12);
          }

          gl_FragColor = vec4(max(col, 0.0), 1.0);
        }
      `,
    });

    this.fsScene = new THREE.Scene();
    this.fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.fsScene.add(new THREE.Mesh(tri, this.material));
  }

  setSize() {}

  render(renderer, writeBuffer, readBuffer) {
    this.uniforms.tDiffuse.value = readBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    renderer.render(this.fsScene, this.fsCam);
  }
}

/** Persistent dark-rubber tire skidmark pool laid directly onto asphalt during drift / hard braking */
export class TireSkidmarkPool {
  constructor(parent, maxMarks = 320) {
    this.max = maxMarks;
    this.cursor = 0;
    this.lastX = 0;
    this.lastZ = 0;
    this.hasLast = false;

    const geo = new THREE.PlaneGeometry(0.34, 1.15);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x0d0e11,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, maxMarks);
    this.mesh.frustumCulled = false;
    this.dummy = new THREE.Object3D();
    // Hide all slots initially far below terrain
    this.dummy.position.set(0, -500, 0);
    this.dummy.scale.set(0.001, 0.001, 0.001);
    this.dummy.updateMatrix();
    for (let i = 0; i < maxMarks; i++) this.mesh.setMatrixAt(i, this.dummy.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
    parent.add(this.mesh);
  }

  clear() {
    this.hasLast = false;
    this.dummy.position.set(0, -500, 0);
    this.dummy.scale.set(0.001, 0.001, 0.001);
    this.dummy.updateMatrix();
    for (let i = 0; i < this.max; i++) this.mesh.setMatrixAt(i, this.dummy.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  stamp(wx, wy, wz, yaw, active) {
    if (!active) {
      this.hasLast = false;
      return;
    }
    const dist = this.hasLast ? Math.hypot(wx - this.lastX, wz - this.lastZ) : 99;
    if (dist < 0.72) return;
    this.lastX = wx;
    this.lastZ = wz;
    this.hasLast = true;

    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    // Rear axle ~1.48m behind center, track half-width ~0.82m
    for (const side of [-0.82, 0.82]) {
      const px = wx - fx * 1.48 + rx * side;
      const pz = wz - fz * 1.48 + rz * side;
      this.dummy.position.set(px, wy + 0.045, pz);
      this.dummy.rotation.set(0, yaw, 0);
      this.dummy.scale.set(1, 1, Math.min(1.6, Math.max(0.85, dist * 0.95)));
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(this.cursor, this.dummy.matrix);
      this.cursor = (this.cursor + 1) % this.max;
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Twin exhaust turbo flames + gear-shift backfire pop mounted to heroBodyPivot */
export class ExhaustNitroRig {
  constructor(heroBodyPivot) {
    this.group = new THREE.Group();
    this.group.position.set(0, 0.30, 2.12);
    heroBodyPivot.add(this.group);

    this.flames = [];
    const outerGeo = new THREE.ConeGeometry(0.068, 0.62, 8, 1, true);
    outerGeo.rotateX(Math.PI / 2);
    outerGeo.translate(0, 0, 0.31);
    const innerGeo = new THREE.ConeGeometry(0.036, 0.38, 7, 1, true);
    innerGeo.rotateX(Math.PI / 2);
    innerGeo.translate(0, 0, 0.19);

    this.outerMat = new THREE.MeshBasicMaterial({
      color: 0xff7824,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.innerMat = new THREE.MeshBasicMaterial({
      color: 0x62d8ff,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    for (const xOff of [-0.15, 0.0, 0.15]) {
      const pair = new THREE.Group();
      pair.position.set(xOff, 0, 0);
      const outer = new THREE.Mesh(outerGeo, this.outerMat);
      const inner = new THREE.Mesh(innerGeo, this.innerMat);
      pair.add(outer);
      pair.add(inner);
      this.group.add(pair);
      this.flames.push(pair);
    }

    this.light = new THREE.PointLight(0xff8438, 0, 9.0, 2.0);
    this.light.position.set(0, 0.12, 0.45);
    this.group.add(this.light);

    this.popTimer = 0;
    this.wasTurbo = false;
  }

  triggerBackfire() {
    this.popTimer = 0.20;
  }

  update(dt, t, { active, onFoot, speed }) {
    if (this.wasTurbo && !active && speed > 14 && !onFoot) {
      this.popTimer = 0.22;
    }
    this.wasTurbo = active;
    if (this.popTimer > 0) this.popTimer = Math.max(0, this.popTimer - dt);

    const flameOn = !onFoot && ((active && speed > 3.5) || this.popTimer > 0);
    if (!flameOn) {
      this.group.visible = false;
      this.light.intensity = 0;
      return;
    }
    this.group.visible = true;
    const flicker = 0.72 + Math.sin(t * 58) * 0.20 + Math.cos(t * 97) * 0.14;
    const power = active ? Math.min(1.25, 0.55 + speed * 0.022) : (this.popTimer / 0.22) * 1.15;
    this.outerMat.opacity = Math.min(0.88, power * 0.78 * flicker);
    this.innerMat.opacity = Math.min(0.95, power * 0.90 * flicker);
    const lenScale = Math.max(0.35, power * (0.85 + Math.sin(t * 72) * 0.25));
    for (let i = 0; i < this.flames.length; i++) {
      const f = this.flames[i];
      f.scale.set(0.85 + 0.2 * flicker, 0.85 + 0.2 * flicker, lenScale * (i === 0 ? 1.0 : 0.94));
      f.rotation.z = t * 14 * (i === 0 ? 1 : -1);
    }
    this.light.intensity = 4.2 * power * flicker;
  }
}

export const WEATHER_MODES = ['clear', 'rain', 'storm'];
export const WEATHER_LABELS = {
  clear: 'Y · Ясно',
  rain: 'Y · Дождь',
  storm: 'Y · Гроза',
};

/** Dynamic Krasnodar Weather Controller (Clear / Rain / Tropical Storm w/ Lightning & Thunder) */
export class WeatherController {
  constructor({ onThunder = null }) {
    this.mode = 'clear';
    this.onThunder = onThunder;
    this.lightningVal = 0;
    this.nextFlashIn = 6.5;
    this.doubleFlashAt = -1;
  }

  setMode(mode) {
    if (!WEATHER_MODES.includes(mode)) return;
    this.mode = mode;
    if (mode === 'storm') {
      this.nextFlashIn = 2.2;
      this.doubleFlashAt = -1;
    } else {
      this.lightningVal = 0;
      this.doubleFlashAt = -1;
    }
  }

  cycle() {
    const idx = (WEATHER_MODES.indexOf(this.mode) + 1) % WEATHER_MODES.length;
    this.setMode(WEATHER_MODES[idx]);
    return this.mode;
  }

  isWet() {
    return this.mode === 'rain' || this.mode === 'storm';
  }

  update(dt) {
    if (this.lightningVal > 0) {
      this.lightningVal = Math.max(0, this.lightningVal - dt * 4.2);
    }
    if (this.mode !== 'storm') return 0;

    if (this.doubleFlashAt > 0) {
      this.doubleFlashAt -= dt;
      if (this.doubleFlashAt <= 0) {
        this.lightningVal = 0.85;
        this.doubleFlashAt = -1;
      }
    }

    this.nextFlashIn -= dt;
    if (this.nextFlashIn <= 0) {
      this.lightningVal = 1.0;
      this.doubleFlashAt = 0.16;
      this.nextFlashIn = 6.0 + Math.random() * 7.5;
      if (this.onThunder) this.onThunder(0.7 + Math.random() * 0.3);
    }
    return this.lightningVal;
  }
}

export const NEON_PRESETS = [
  { id: 'off',     name: 'Выкл',       hex: null },
  { id: 'cyan',    name: 'Неон-Циан',  hex: 0x24e8ff },
  { id: 'ruby',    name: 'Рубин',      hex: 0xff2858 },
  { id: 'gold',    name: 'Золото 123', hex: 0xffbe38 },
  { id: 'emerald', name: 'Изумруд ФК', hex: 0x22f088 },
  { id: 'violet',  name: 'Ультрафиолет', hex: 0xa642ff },
];

/** GTA / Underground street-racer underglow neon projected directly beneath hero car */
export class UnderglowNeonRig {
  constructor(heroBodyPivot) {
    this.idx = 0;
    try {
      const saved = localStorage.getItem('krasnodar3d_neon_v1');
      const found = NEON_PRESETS.findIndex(p => p.id === saved);
      if (found >= 0) this.idx = found;
    } catch {}

    const c = document.createElement('canvas'); c.width = 256; c.height = 512;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(128, 256, 26, 128, 256, 128);
    g.addColorStop(0.0, 'rgba(255,255,255,0.92)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.44)');
    g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 512);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;

    this.mat = new THREE.MeshBasicMaterial({
      map: tex,
      color: 0x24e8ff,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.plane = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 5.8), this.mat);
    this.plane.rotation.x = -Math.PI * 0.5;
    this.plane.position.set(0, 0.06, 0.02);
    heroBodyPivot.add(this.plane);

    this.light = new THREE.PointLight(0x24e8ff, 0, 7.5, 2.0);
    this.light.position.set(0, 0.25, 0);
    heroBodyPivot.add(this.light);

    this._apply('sunset');
  }

  getPreset() {
    return NEON_PRESETS[this.idx];
  }

  cycle(timeMode = 'sunset') {
    this.idx = (this.idx + 1) % NEON_PRESETS.length;
    try { localStorage.setItem('krasnodar3d_neon_v1', this.getPreset().id); } catch {}
    this._apply(timeMode);
    return this.getPreset();
  }

  setById(id, timeMode = 'sunset') {
    const f = NEON_PRESETS.findIndex(p => p.id === id);
    if (f >= 0) {
      this.idx = f;
      try { localStorage.setItem('krasnodar3d_neon_v1', this.getPreset().id); } catch {}
      this._apply(timeMode);
    }
  }

  _apply(timeMode) {
    const p = this.getPreset();
    const on = p.hex !== null;
    this.plane.visible = on;
    if (!on) {
      this.light.intensity = 0;
      return;
    }
    this.mat.color.setHex(p.hex);
    this.light.color.setHex(p.hex);
    this.mat.opacity = timeMode === 'night' ? 0.86 : timeMode === 'sunset' ? 0.68 : 0.34;
    this.light.intensity = timeMode === 'night' ? 4.4 : timeMode === 'sunset' ? 2.4 : 0.6;
  }

  setTimeMode(mode) {
    this._apply(mode);
  }

  pulse(beat, timeMode) {
    if (!this.plane.visible) return;
    const baseOp = timeMode === 'night' ? 0.84 : timeMode === 'sunset' ? 0.66 : 0.34;
    const baseL = timeMode === 'night' ? 4.4 : timeMode === 'sunset' ? 2.4 : 0.6;
    this.mat.opacity = Math.min(1.0, baseOp + beat * 0.18);
    this.light.intensity = baseL * (1.0 + beat * 0.45);
  }
}

/** GTA 6 Nitro N2O Boost Meter + High-Speed Traffic Near-Miss Combo + Career Stats Tracker */
export class NitroAndStatsManager {
  constructor({ addMoney, onToast, onChime, onWhoosh }) {
    this.addMoney = addMoney || (() => {});
    this.onToast = onToast || (() => {});
    this.onChime = onChime || (() => {});
    this.onWhoosh = onWhoosh || (() => {});

    this.nitro = 100;           // 0..100%
    this.nearMissCombo = 0;
    this.nearMissComboTimer = 0;
    this.nearMissCooldown = 0;
    this.lastX = null;
    this.lastZ = null;

    this.stats = { totalKm: 0, topKmh: 0, nearMisses: 0, bestZero100: 0 };
    try {
      const raw = localStorage.getItem('krasnodar3d_stats_v1');
      if (raw) {
        const p = JSON.parse(raw);
        this.stats.totalKm = Number(p.totalKm) || 0;
        this.stats.topKmh = Number(p.topKmh) || 0;
        this.stats.nearMisses = Number(p.nearMisses) || 0;
        this.stats.bestZero100 = Number(p.bestZero100) || 0;
      }
    } catch {}
    this.dragActive = false;
    this.dragTime = 0;
    this.dragHit100 = false;
    this.saveAcc = 0;
    this.barEl = document.getElementById('nitroBar');
  }

  _save() {
    try { localStorage.setItem('krasnodar3d_stats_v1', JSON.stringify(this.stats)); } catch {}
  }

  canBoost() {
    return this.nitro > 4.0;
  }

  refillNitro() {
    this.nitro = 100;
    if (this.barEl) this.barEl.style.width = '100%';
  }

  update(dt, { x, z, speed, onFoot, isTurbo, isDrifting, nearestMovingDist = 999, burnMult = 1.0, regenMult = 1.0 }) {
    if (this.lastX !== null) {
      const d = Math.hypot(x - this.lastX, z - this.lastZ);
      if (d > 0.05 && d < 35) {
        const prev5 = Math.floor(this.stats.totalKm / 5);
        this.stats.totalKm += d / 1000;
        const next5 = Math.floor(this.stats.totalKm / 5);
        if (next5 > prev5 && !onFoot) {
          this.addMoney(500);
          this.onChime();
          this.onToast(`🛣 Пробег ${next5 * 5} км по Кубани! Бонус дальнобойщика +500 ₽`);
          this._save();
        }
      }
    }
    this.lastX = x;
    this.lastZ = z;

    const kmh = Math.round(Math.abs(speed) * 3.6);
    if (!onFoot && kmh > this.stats.topKmh && kmh < 340) {
      const prevTop = this.stats.topKmh;
      this.stats.topKmh = kmh;
      if (prevTop < 240 && kmh >= 240) {
        this.addMoney(2000); this.onChime();
        this.onToast('🚀 СВЕРХСКОРОСТЬ 240+ КМ/Ч! Рекорд шоссе · +2 000 ₽!');
      } else if (prevTop < 280 && kmh >= 280) {
        this.addMoney(5000); this.onChime();
        this.onToast('⚡ ГИПЕРСКОРОСТЬ 280+ КМ/Ч! Абсолютный рекорд Кубани · +5 000 ₽!');
      }
    }

    // Live 0–100, 0–200 km/h & 402m (Quarter-Mile) Drag-Strip Telemetry Timer!
    if (!onFoot) {
      if (kmh <= 2) {
        this.dragActive = false;
        this.dragTime = 0;
        this.dragDist = 0;
        this.dragHit100 = false;
        this.dragHit402 = false;
      } else if (!this.dragActive && kmh > 3 && kmh < 22 && speed > 0) {
        this.dragActive = true;
        this.dragTime = 0;
        this.dragDist = 0;
        this.dragHit100 = false;
        this.dragHit402 = false;
      } else if (this.dragActive) {
        this.dragTime += dt;
        this.dragDist += Math.max(0, speed) * dt;
        if (this.dragTime > 24 || speed < 1) {
          this.dragActive = false;
        } else {
          if (!this.dragHit100 && kmh >= 100) {
            this.dragHit100 = true;
            const t100 = Number(this.dragTime.toFixed(2));
            const isRec = this.stats.bestZero100 <= 0 || t100 < this.stats.bestZero100;
            if (isRec) { this.stats.bestZero100 = t100; this._save(); }
            this.onToast(`⏱ Разгон 0–100 км/ч: ${t100.toFixed(2)}с${isRec ? ' · НОВЫЙ РЕКОРД!' : ''}`);
          }
          if (!this.dragHit402 && this.dragDist >= 402) {
            this.dragHit402 = true;
            this.onChime();
            this.onToast(`🏁 Квотер 402 м: ${this.dragTime.toFixed(2)}с · Финиш ${kmh} км/ч!`);
          }
          if (this.dragHit100 && kmh >= 200) {
            this.dragActive = false;
            this.onChime();
            this.onToast(`🚀 ГИПЕРРАЗГОН 0–200 км/ч: ${this.dragTime.toFixed(2)}с!`);
          }
        }
      }
    }

    if (this.nearMissCooldown > 0) this.nearMissCooldown = Math.max(0, this.nearMissCooldown - dt);
    if (this.nearMissComboTimer > 0) {
      this.nearMissComboTimer -= dt;
      if (this.nearMissComboTimer <= 0) {
        this.nearMissCombo = 0;
        document.getElementById('comboPill')?.classList.remove('show');
      }
    }

    // Burn / recharge Nitro N2O (scaled by Garage N2O Tuning!)
    const prevNitro = this.nitro;
    if (!onFoot && isTurbo && Math.abs(speed) > 4.5 && this.nitro > 0) {
      this.nitro = Math.max(0, this.nitro - dt * 20.0 * burnMult);
      if (this.nitro < 40) this._nitroWasLow = true;
    } else {
      const regen = ((!onFoot && isDrifting) ? 20.0 : 4.2) * regenMult;
      this.nitro = Math.min(100, this.nitro + dt * regen);
      if (this._nitroWasLow && prevNitro < 100 && this.nitro >= 100) {
        this._nitroWasLow = false;
        if (this.barEl) {
          this.barEl.style.boxShadow = '0 0 14px #38ecff';
          setTimeout(() => { if (this.barEl) this.barEl.style.boxShadow = ''; }, 900);
        }
      }
    }

    // High-speed traffic Near-Miss detection (>74 km/h passing within 4.1m of moving AI car without colliding!)
    if (!onFoot && kmh >= 74 && nearestMovingDist < 4.1 && nearestMovingDist > 1.75 && this.nearMissCooldown <= 0) {
      this.nearMissCooldown = 1.65;
      this.nearMissCombo = Math.min(8, this.nearMissCombo + 1);
      this.nearMissComboTimer = 5.5;
      this.stats.nearMisses++;
      this.nitro = Math.min(100, this.nitro + 26);
      const reward = 150 * this.nearMissCombo;
      this.addMoney(reward);
      this.onWhoosh();
      this.onChime();
      const cp = document.getElementById('comboPill');
      if (cp) {
        cp.textContent = `⚡ РАЗЪЕЗД x${this.nearMissCombo} · +${reward} ₽ · +N2O`;
        cp.classList.add('show');
      }
      this.onToast(`⚡ БЛИЗКИЙ РАЗЪЕЗД x${this.nearMissCombo}! +${reward} ₽ · +N2O`);
      this._save();
    }

    if (this.barEl) {
      this.barEl.style.width = `${Math.round(this.nitro)}%`;
    }

    this.saveAcc += dt;
    if (this.saveAcc > 8.0) {
      this.saveAcc = 0;
      this._save();
    }
  }
}

/** Ballistic orange-gold crash spark shower on high-speed collisions */
export class CrashSparkPool {
  constructor(parent, count = 72) {
    this.count = count;
    this.pos = new Float32Array(count * 3);
    this.vel = new Float32Array(count * 3);
    this.life = new Float32Array(count);
    for (let i = 0; i < count; i++) this.pos[i * 3 + 1] = -999;

    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffb83c,
      size: 0.26,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.mesh = new THREE.Points(this.geo, mat);
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
  }

  emit(wx, wy, wz, intensity = 0.8) {
    const n = Math.min(this.count, Math.max(18, Math.round(intensity * 54)));
    for (let i = 0; i < n; i++) {
      const idx = i % this.count;
      const ang = Math.random() * Math.PI * 2;
      const spd = (3.5 + Math.random() * 9.5) * Math.max(0.5, intensity);
      this.pos[idx * 3] = wx + (Math.random() - 0.5) * 0.7;
      this.pos[idx * 3 + 1] = wy + 0.55 + Math.random() * 0.4;
      this.pos[idx * 3 + 2] = wz + (Math.random() - 0.5) * 0.7;
      this.vel[idx * 3] = Math.cos(ang) * spd;
      this.vel[idx * 3 + 1] = 2.8 + Math.random() * 5.2;
      this.vel[idx * 3 + 2] = Math.sin(ang) * spd;
      this.life[idx] = 0.35 + Math.random() * 0.45;
    }
    this.geo.attributes.position.needsUpdate = true;
  }

  update(dt) {
    let any = false;
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] <= 0) continue;
      any = true;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.pos[i * 3 + 1] = -999;
      } else {
        this.vel[i * 3 + 1] -= 14.5 * dt;
        this.pos[i * 3] += this.vel[i * 3] * dt;
        this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
        this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      }
    }
    if (any) this.geo.attributes.position.needsUpdate = true;
  }
}

/** Volumetric billowing tire drift & burnout smoke sprites rising behind both rear wheels */
export class DriftSmokePool {
  constructor(parent, count = 44) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
    g.addColorStop(0.0, 'rgba(235, 240, 248, 0.85)');
    g.addColorStop(0.45, 'rgba(210, 218, 232, 0.42)');
    g.addColorStop(1.0, 'rgba(195, 205, 220, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;

    this.puffs = [];
    this.cursor = 0;
    this.emitAcc = 0;
    this.group = new THREE.Group();
    parent.add(this.group);

    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: tex,
        color: 0xeaf0f8,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(mat);
      sp.visible = false;
      this.group.add(sp);
      this.puffs.push({ sp, mat, vx: 0, vy: 0, vz: 0, age: 99, maxAge: 1.0, baseScale: 0.7 });
    }
  }

  _spawn(wx, wy, wz, vx, vy, vz, scale) {
    const p = this.puffs[this.cursor];
    this.cursor = (this.cursor + 1) % this.puffs.length;
    p.sp.position.set(wx, wy, wz);
    p.sp.scale.set(scale, scale, 1);
    p.sp.visible = true;
    p.vx = vx; p.vy = vy; p.vz = vz;
    p.age = 0;
    p.maxAge = 0.75 + Math.random() * 0.45;
    p.baseScale = scale;
    p.mat.opacity = 0.56;
  }

  update(dt, { wx, wy, wz, yaw, active, wetSpray = false, smokeColor = null, intensity = 1.0, isNight = false, hoodDamage = false }) {
    if (active || wetSpray) {
      const rate = active ? (24 + intensity * 14) : 18;
      this.emitAcc += dt * rate;
      const rx = Math.cos(yaw), rz = -Math.sin(yaw);
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      while (this.emitAcc >= 1) {
        this.emitAcc -= 1;
        for (const side of [-0.82, 0.82]) {
          const px = wx - fx * 1.62 + rx * (side + (Math.random() - 0.5) * 0.16);
          const pz = wz - fz * 1.62 + rz * (side + (Math.random() - 0.5) * 0.16);
          this._spawn(
            px, wy + 0.24, pz,
            (Math.random() - 0.5) * (wetSpray && !active ? 0.9 : 1.4) - fx * (wetSpray && !active ? 2.4 : 0.8),
            (wetSpray && !active ? 1.25 : 0.95) + Math.random() * 0.75,
            (Math.random() - 0.5) * (wetSpray && !active ? 0.9 : 1.4) - fz * (wetSpray && !active ? 2.4 : 0.8),
            (wetSpray && !active ? 0.52 : 0.65) + Math.random() * 0.35
          );
        }
      }
    }
    if (hoodDamage && Math.random() < dt * 11) {
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      this._spawn(
        wx + fx * 1.55 + (Math.random() - 0.5) * 0.45,
        wy + 0.95,
        wz + fz * 1.55 + (Math.random() - 0.5) * 0.45,
        (Math.random() - 0.5) * 0.6,
        1.55 + Math.random() * 0.65,
        (Math.random() - 0.5) * 0.6,
        0.58 + Math.random() * 0.28
      );
    }

    const tint = (active && smokeColor != null) ? smokeColor : (isNight ? 0x8ea4c4 : 0xeef3fa);
    const customBoost = (active && smokeColor != null) ? 0.54 : (isNight ? 0.28 : 0.38);
    for (const p of this.puffs) {
      if (p.age >= p.maxAge) {
        if (p.sp.visible) p.sp.visible = false;
        continue;
      }
      p.age += dt;
      const u = Math.min(1, p.age / p.maxAge);
      p.sp.position.x += p.vx * dt;
      p.sp.position.y += p.vy * dt;
      p.sp.position.z += p.vz * dt;
      p.vx *= 1 - dt * 1.8;
      p.vz *= 1 - dt * 1.8;
      const sc = p.baseScale * (1.0 + u * 2.15);
      p.sp.scale.set(sc, sc, 1);
      p.mat.color.setHex(tint);
      p.mat.opacity = (1 - u) * (1 - u) * customBoost;
    }
  }
}

/** Visible Sun corona / Moon disc high in the Krasnodar sky (follows camera in render space) */
export class CelestialDisc {
  constructor(scene) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(128, 128, 14, 128, 128, 126);
    g.addColorStop(0.0, 'rgba(255, 255, 245, 1.0)');
    g.addColorStop(0.18, 'rgba(255, 242, 200, 0.96)');
    g.addColorStop(0.38, 'rgba(255, 198, 118, 0.42)');
    g.addColorStop(0.72, 'rgba(255, 152, 74, 0.12)');
    g.addColorStop(1.0, 'rgba(255, 130, 50, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;

    this.mat = new THREE.SpriteMaterial({
      map: tex,
      color: 0xffd290,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.sprite = new THREE.Sprite(this.mat);
    this.sprite.scale.set(170, 170, 1);
    this.dir = new THREE.Vector3(62, 58, 44).normalize();
    scene.add(this.sprite);

    // Subtle wide anamorphic sunset horizon flare streak
    this.flareMat = new THREE.SpriteMaterial({
      map: tex,
      color: 0xff8c48,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.flare = new THREE.Sprite(this.flareMat);
    this.flare.scale.set(520, 42, 1);
    scene.add(this.flare);

    // 900-star Krasnodar Night Sky Dome (follows camera cleanly, zero drift!)
    const starN = 900;
    const pos = new Float32Array(starN * 3);
    const cols = new Float32Array(starN * 3);
    const tmp = new THREE.Color();
    for (let i = 0; i < starN; i++) {
      const u = Math.random() * Math.PI * 2;
      const v = 0.08 + Math.pow(Math.random(), 0.72) * 0.88; // upper hemisphere above horizon
      const elev = v * Math.PI * 0.48;
      const r = 710;
      pos[i * 3]     = Math.cos(u) * Math.cos(elev) * r;
      pos[i * 3 + 1] = Math.sin(elev) * r;
      pos[i * 3 + 2] = Math.sin(u) * Math.cos(elev) * r;
      const tint = Math.random();
      tmp.setHex(tint < 0.65 ? 0xe8f2ff : tint < 0.88 ? 0xffe6ba : 0x9ecaff);
      const b = 0.45 + Math.random() * 0.55;
      cols[i * 3] = tmp.r * b; cols[i * 3 + 1] = tmp.g * b; cols[i * 3 + 2] = tmp.b * b;
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    sGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    this.starMat = new THREE.PointsMaterial({
      size: 2.8,
      sizeAttenuation: false,
      vertexColors: true,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      fog: false,
    });
    this.stars = new THREE.Points(sGeo, this.starMat);
    scene.add(this.stars);

    // 3D Forked Electric Storm Lightning Bolt streaking down from Kuban storm clouds!
    const boltPts = [];
    let bx = 0, by = 290, bz = 0;
    for (let k = 0; k < 11; k++) {
      boltPts.push(new THREE.Vector3(bx, by, bz));
      bx += (k % 2 === 0 ? 1 : -1) * (12 + (k % 3) * 8);
      by -= 26;
      bz += ((k % 3) - 1) * 7;
    }
    const boltGeo = new THREE.BufferGeometry().setFromPoints(boltPts);
    this.boltMat = new THREE.LineBasicMaterial({ color: 0xd8f4ff, transparent: true, opacity: 0.0, fog: false });
    this.bolt = new THREE.Line(boltGeo, this.boltMat);
    this.bolt.visible = false;
    this.boltAngle = 0.4;
    this.wasLit = false;
    scene.add(this.bolt);

    // Subtle periodic shooting star streaking gracefully across clear Kuban night skies!
    const mGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(-28, 12, -16)]);
    this.meteorMat = new THREE.LineBasicMaterial({ color: 0xe6f8ff, transparent: true, opacity: 0.0, fog: false });
    this.meteor = new THREE.Line(mGeo, this.meteorMat);
    this.meteor.visible = false;
    scene.add(this.meteor);
  }

  setTimeMode(mode) {
    if (mode === 'day') {
      this.dir.set(0.54, 0.68, 0.49).normalize();
      this.mat.color.setHex(0xfff4d4);
      this.mat.opacity = 0.88;
      this.sprite.scale.set(160, 160, 1);
      this.flareMat.opacity = 0.08;
      this.starMat.opacity = 0.0;
    } else if (mode === 'dawn') {
      this.dir.set(0.82, 0.22, -0.52).normalize();
      this.mat.color.setHex(0xffd088);
      this.mat.opacity = 0.94;
      this.sprite.scale.set(205, 205, 1);
      this.flareMat.opacity = 0.28;
      this.starMat.opacity = 0.14;
    } else if (mode === 'sunset') {
      this.dir.set(-0.76, 0.24, -0.60).normalize();
      this.mat.color.setHex(0xffa04a);
      this.mat.opacity = 0.96;
      this.sprite.scale.set(220, 220, 1);
      this.flareMat.opacity = 0.34;
      this.starMat.opacity = 0.22;
    } else {
      this.dir.set(0.45, 0.62, 0.64).normalize();
      this.mat.color.setHex(0xc8e0ff);
      this.mat.opacity = 0.84;
      this.sprite.scale.set(105, 105, 1);
      this.flareMat.opacity = 0.0;
      this.starMat.opacity = 0.88;
    }
  }

  update(camPos, lightningVal = 0) {
    const sx = camPos.x + this.dir.x * 780;
    const sy = camPos.y + this.dir.y * 780;
    const sz = camPos.z + this.dir.z * 780;
    this.sprite.position.set(sx, sy, sz);
    this.flare.position.set(sx, sy, sz);
    this.stars.position.copy(camPos);
    if (this.starMat.opacity > 0.4) {
      this.starMat.opacity = 0.78 + 0.14 * Math.sin(performance.now() * 0.0022);
    }
    if (this.bolt) {
      const lit = lightningVal > 0.22;
      if (lit && !this.wasLit) {
        this.boltAngle = Math.random() * Math.PI * 2;
        this.bolt.rotation.y = this.boltAngle;
      }
      this.wasLit = lit;
      this.bolt.visible = lit;
      if (lit) {
        this.boltMat.opacity = Math.min(1.0, lightningVal * 1.25);
        this.bolt.position.set(
          camPos.x + Math.cos(this.boltAngle) * 520,
          camPos.y - 10,
          camPos.z + Math.sin(this.boltAngle) * 520
        );
      }
    }
    if (this.meteor) {
      const isNight = this.starMat.opacity > 0.5;
      const cyc = (performance.now() * 0.001) % 14.0;
      const showM = isNight && cyc < 1.1;
      this.meteor.visible = showM;
      if (showM) {
        const u = cyc / 1.1;
        this.meteorMat.opacity = Math.sin(u * Math.PI) * 0.85;
        this.meteor.position.set(
          camPos.x + 280 - u * 420,
          camPos.y + 340 - u * 110,
          camPos.z - 520 + u * 180
        );
      }
    }
  }
}

/** Volumetric drifting Krasnodar cumulus cloud layer (follows camera smoothly in render space) */
export class SkyCloudLayer {
  constructor(scene, count = 26) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const ctx = c.getContext('2d');
    const blobs = [
      [128, 70, 64, 0.78], [80, 78, 48, 0.68], [176, 78, 50, 0.68], [108, 54, 46, 0.74], [152, 56, 44, 0.74],
      [54, 86, 34, 0.45], [202, 86, 34, 0.45],
    ];
    for (const [bx, by, br, a] of blobs) {
      const g = ctx.createRadialGradient(bx, by - br * 0.14, br * 0.10, bx, by, br);
      g.addColorStop(0.0, `rgba(255, 252, 246, ${a})`);
      g.addColorStop(0.50, `rgba(244, 232, 236, ${a * 0.48})`);
      g.addColorStop(1.0, 'rgba(230, 218, 232, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 128);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;

    this.group = new THREE.Group();
    this.mat = new THREE.SpriteMaterial({
      map: tex,
      color: 0xffc8a2,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      fog: false,
    });
    this.clouds = [];
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (i % 3) * 0.21;
      const dist = 360 + (i % 5) * 145;
      const alt = 145 + (i % 4) * 44;
      const w = 175 + (i % 4) * 58;
      const sp = new THREE.Sprite(this.mat);
      sp.scale.set(w, w * 0.46, 1);
      this.group.add(sp);
      this.clouds.push({ sp, ang, dist, alt, speed: 0.0028 + (i % 3) * 0.0012 });
    }
    scene.add(this.group);
    this.setTimeAndWeather('sunset', 'clear');
  }

  setTimeAndWeather(timeMode, weatherMode = 'clear') {
    const wet = weatherMode === 'rain' || weatherMode === 'storm';
    if (wet) {
      this.mat.color.setHex(timeMode === 'night' ? 0x263248 : 0x7c8ca2);
      this.mat.opacity = timeMode === 'night' ? 0.38 : 0.66;
    } else if (timeMode === 'day') {
      this.mat.color.setHex(0xffffff);
      this.mat.opacity = 0.56;
    } else if (timeMode === 'dawn') {
      this.mat.color.setHex(0xffd2b8);
      this.mat.opacity = 0.50;
    } else if (timeMode === 'sunset') {
      this.mat.color.setHex(0xffb484);
      this.mat.opacity = 0.52;
    } else {
      this.mat.color.setHex(0x3a4d74);
      this.mat.opacity = 0.30;
    }
  }

  update(t, camPos) {
    for (const cl of this.clouds) {
      const a = cl.ang + t * cl.speed;
      cl.sp.position.set(
        camPos.x + Math.cos(a) * cl.dist,
        camPos.y + cl.alt,
        camPos.z + Math.sin(a) * cl.dist
      );
    }
  }
}

const ACH_KEY = 'krasnodar3d_achievements_v1';

export const ACHIEVEMENTS = [
  { id: 'speed_200', title: 'Звуковой барьер',       sub: 'Разогнаться свыше 200 км/ч по Краснодару!',      reward: 2500 },
  { id: 'drift_500', title: 'Король дрифта 123',     sub: 'Набрать 500+ очков в одном дрифте',              reward: 2500 },
  { id: 'duel_win',  title: 'Уличный чемпион',       sub: 'Победить соперника в дуэли 1v1 (K)',             reward: 2500 },
  { id: 'tuning',    title: 'Тюнинг-мастер',         sub: 'Установить первый апгрейд в Тюнинг-ателье',      reward: 2000 },
  { id: 'pilot_krr', title: 'Пилот Пашковского',     sub: 'Выехать на ВПП Аэропорта Краснодар (KRR)',       reward: 2500 },
  { id: 'sun_3',     title: 'Охотник за Солнцами',   sub: 'Собрать 3 Золотых Солнца Краснодара',            reward: 2500 },
  { id: 'dist_5',    title: 'Знаток мегаполиса',     sub: 'Открыть 5 районов Большого Краснодара',          reward: 3000 },
  { id: 'wanted_ok', title: 'Неуловимый 123',        sub: 'Уйти от погони ДПС и очистить розыск',           reward: 3000 },
  { id: 'car_meet',  title: 'Тусовщик Сходки 123',   sub: 'Приехать на любую ночную авто-сходку суперкаров',reward: 2500 },
  { id: 'drag_fast', title: 'Драг-Король 0–100',     sub: 'Поставить рекорд разгона 0–100 км/ч (< 4.5с)',   reward: 2500 },
  { id: 'riviera_sea',title: 'Курортник Ривьеры',    sub: 'Добраться до Чёрного моря (Новороссийск/Геленджик/Анапа)', reward: 3500 },
  { id: 'convoy_123',title: 'Лидер Конвоя 123',      sub: 'Собрать кортеж из 3 суперкаров GLB в городе',    reward: 2500 },
  { id: 'story_hero',title: 'Герой Сюжета 123',      sub: 'Выполнить первую главу Сюжета Краснодара',       reward: 3500 },
  { id: 'donut_king',title: 'Мастер Пятаков',        sub: 'Устроить дымное шоу дрифт-донатов (I → Пятаки)', reward: 2000 },
  { id: 'custom_gt3',title: 'Стиль GT3 Challenge',   sub: 'Установить гоночные полосы или спойлер GT3',     reward: 2500 },
  { id: 'photo_pro', title: 'Фотограф 123',          sub: 'Снять первую открытку в Фото-режиме (P)',        reward: 2000 },
  { id: 'drag_402m', title: 'Звезда Драга 402м',     sub: 'Выйти на старт Драг-рейсинга 402м на ВПП KRR',   reward: 3000 },
  { id: 'drone_fpv', title: 'Пилот Дрона FPV',       sub: 'Запустить свободную FPV Дрон-камеру над городом',reward: 2000 },
  { id: 'drift_1k',      title: 'Бог Заноса 1 000+',   sub: 'Набрать 1 000+ очков в одном непрерывном дрифте',  reward: 4000 },
  { id: 'radio_dj',      title: 'Волна 9 FM',          sub: 'Настроить любимую радиостанцию Краснодар FM (Q)',  reward: 1500 },
  { id: 'heli_escape',   title: 'В луче вертолёта',    sub: 'Уйти от погони ДПС 3★+ с вертолётом перехвата',    reward: 4000 },
  { id: 'caucasus_pass', title: 'Покоритель Кавказа',  sub: 'Добраться до предгорий Горячего Ключа (М-4 Дон)',  reward: 3000 },
];

/** Persistent GTA 6 Trophy / Achievement Unlock Popups */
export class AchievementManager {
  constructor({ addMoney, onChime }) {
    this.addMoney = addMoney || (() => {});
    this.onChime = onChime || (() => {});
    this.unlocked = new Set();
    try {
      const raw = localStorage.getItem(ACH_KEY);
      if (raw) for (const id of JSON.parse(raw)) this.unlocked.add(id);
    } catch {}
    this.banner = document.getElementById('achBanner');
    this.titleEl = document.getElementById('achTitle');
    this.subEl = document.getElementById('achSub');
    this.hideTimer = null;
  }

  unlock(id) {
    if (this.unlocked.has(id)) return false;
    const spec = ACHIEVEMENTS.find(a => a.id === id);
    if (!spec) return false;
    this.unlocked.add(id);
    try { localStorage.setItem(ACH_KEY, JSON.stringify([...this.unlocked])); } catch {}
    this.addMoney(spec.reward);
    this.onChime();
    if (this.banner && this.titleEl && this.subEl) {
      this.titleEl.textContent = `🏆 ${spec.title} · +${spec.reward.toLocaleString('ru-RU')} ₽`;
      this.subEl.textContent = spec.sub;
      this.banner.classList.add('show');
      if (this.hideTimer) clearTimeout(this.hideTimer);
      this.hideTimer = setTimeout(() => this.banner.classList.remove('show'), 4600);
    }
    return true;
  }

  getCount() { return this.unlocked.size; }
}

/** Dynamic expanding raindrop splash rings on wet asphalt around the player car during Rain / Storm */
export class RainRipplePool {
  constructor(parent, count = 32) {
    const geo = new THREE.RingGeometry(0.18, 0.25, 16);
    geo.rotateX(-Math.PI * 0.5);
    this.group = new THREE.Group();
    this.group.visible = false;
    parent.add(this.group);
    this.items = [];
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xb8dcff, transparent: true, opacity: 0.0,
        depthWrite: false, side: THREE.DoubleSide,
      });
      const m = new THREE.Mesh(geo, mat);
      this.group.add(m);
      this.items.push({ m, mat, phase: Math.random(), dur: 0.45 + Math.random() * 0.35, ox: 0, oz: 0 });
    }
  }

  update(dt, { wx, wy, wz, active }) {
    this.group.visible = active;
    if (!active) return;
    for (const it of this.items) {
      it.phase += dt / it.dur;
      if (it.phase >= 1) {
        it.phase = 0;
        it.ox = (Math.random() - 0.5) * 26;
        it.oz = (Math.random() - 0.5) * 26;
        it.m.position.set(wx + it.ox, wy + 0.07, wz + it.oz);
      }
      const sc = 0.5 + it.phase * 2.2;
      it.m.scale.set(sc, 1, sc);
      it.mat.opacity = (1 - it.phase) * 0.38;
    }
  }
}

/** Festive Night Fireworks Show bursting high over Park Galitskogo, Teatralnaya & Solnechny Island! */
export class FireworkShowPool {
  constructor(parent, parkToWorldZ = 415, onBoom = null) {
    this.onBoom = onBoom;
    this.sites = [
      { wx: -1760, wz: -4020 + parkToWorldZ }, // Park Galitskogo / Stadium
      { wx: -6185, wz: -3102 + parkToWorldZ }, // Teatralnaya Square / Krasnaya
      { wx: -20,   wz: -280  + parkToWorldZ }, // Solnechny Island
      { wx: -348,  wz: -640  + parkToWorldZ }, // Kubanskaya / ChMR
    ];
    this.colors = [0xffd248, 0x3ef0ff, 0xff3ea8, 0x42ff8c, 0xff7838];
    this.count = 84;
    this.pos = new Float32Array(this.count * 3);
    this.vel = new Float32Array(this.count * 3);
    this.life = new Float32Array(this.count);
    for (let i = 0; i < this.count; i++) this.pos[i * 3 + 1] = -999;

    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.mat = new THREE.PointsMaterial({
      color: 0xffd248,
      size: 2.8,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.mesh = new THREE.Points(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
    this.burstTimer = 1.4;
    this.siteIdx = 0;
  }

  _burst(wx, wy, wz) {
    if (this.onBoom) this.onBoom();
    const col = this.colors[Math.floor(Math.random() * this.colors.length)];
    this.mat.color.setHex(col);
    for (let i = 0; i < this.count; i++) {
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      const spd = 14 + Math.random() * 18;
      this.pos[i * 3] = wx;
      this.pos[i * 3 + 1] = wy;
      this.pos[i * 3 + 2] = wz;
      this.vel[i * 3] = Math.sin(ph) * Math.cos(th) * spd;
      this.vel[i * 3 + 1] = Math.cos(ph) * spd;
      this.vel[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * spd;
      this.life[i] = 1.1 + Math.random() * 0.7;
    }
    this.geo.attributes.position.needsUpdate = true;
  }

  triggerSalvo(wx, wz) {
    this.mesh.visible = true;
    this.forceShowTimer = 9.0;
    this._burst(wx, 72, wz);
    this.burstTimer = 0.9;
  }

  update(dt, { isNight, playerX, playerZ }) {
    if (this.forceShowTimer > 0) this.forceShowTimer = Math.max(0, this.forceShowTimer - dt);
    const show = isNight || this.forceShowTimer > 0;
    this.mesh.visible = show;
    if (!show) return;
    this.burstTimer -= dt;
    if (this.burstTimer <= 0) {
      this.burstTimer = 3.2 + Math.random() * 2.5;
      // Pick site closest to player (so fireworks are always visible on night horizon!)
      let best = this.sites[this.siteIdx % this.sites.length];
      let bestD = 1e9;
      for (const s of this.sites) {
        const d = Math.hypot(s.wx - playerX, s.wz - playerZ);
        if (d < bestD) { bestD = d; best = s; }
      }
      this.siteIdx++;
      const ox = (Math.random() - 0.5) * 90;
      const oz = (Math.random() - 0.5) * 90;
      if (bestD > 1200) {
        this._burst(playerX + (Math.random() - 0.5) * 180, 74 + Math.random() * 34, playerZ + (Math.random() - 0.5) * 180);
      } else {
        this._burst(best.wx + ox, 78 + Math.random() * 38, best.wz + oz);
      }
    }
    let any = false;
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] <= 0) continue;
      any = true;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.pos[i * 3 + 1] = -999;
      } else {
        this.vel[i * 3 + 1] -= 9.5 * dt;
        this.vel[i * 3] *= 1 - dt * 0.9;
        this.vel[i * 3 + 2] *= 1 - dt * 0.9;
        this.pos[i * 3] += this.vel[i * 3] * dt;
        this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
        this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      }
    }
    if (any) this.geo.attributes.position.needsUpdate = true;
  }
}


