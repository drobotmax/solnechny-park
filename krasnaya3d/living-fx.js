import * as THREE from './vendor/three-bundle.js';

/**
 * Shared Living World FX & Photorealism Module (?v=220):
 * 1. Animated shimmering water surfaces (dual-layer rippling normal + caustic shimmer texture)
 *    for ALL Krasnodar fountains, ponds & pools across Districts 1-6 + landmarks.
 * 2. Swimming Koi fish orbital animation (Japanese Garden Oike Pond + Mirror Labyrinth).
 * 3. Drifting pink Sakura cherry-blossom petals across the Japanese Garden.
 * 4. Flickering Eternal Flame at Chistyakovskaya Grove Memorial.
 * 5. Gently waving flags on Teatralnaya Square 42m flagpole & Circus flagpoles.
 * 6. Realistic night/sunset Ferrari headlight beams & red brake-light asphalt glow!
 */

const animatedWaterMaps = [];
const swimmingKoi = [];
const petalSystems = [];
const flickeringFlames = [];
const wavingFlags = [];

let cachedWaterBumpTex = null;
let cachedWaterCausticTex = null;
let cachedPetalTex = null;

function makeWaterTextures() {
  if (cachedWaterBumpTex && cachedWaterCausticTex) {
    return { bump: cachedWaterBumpTex, caustic: cachedWaterCausticTex };
  }
  const s = 256;
  // Seamless multi-frequency ripple bump map
  const cb = document.createElement('canvas'); cb.width = s; cb.height = s;
  const ctxB = cb.getContext('2d');
  const imgB = ctxB.createImageData(s, s);
  const dB = imgB.data;

  // Seamless shimmering caustic / specular glint overlay
  const cc = document.createElement('canvas'); cc.width = s; cc.height = s;
  const ctxC = cc.getContext('2d');
  const imgC = ctxC.createImageData(s, s);
  const dC = imgC.data;

  for (let y = 0; y < s; y++) {
    const v = (y / s) * Math.PI * 2;
    for (let x = 0; x < s; x++) {
      const u = (x / s) * Math.PI * 2;
      const w1 = Math.sin(u * 3 + v * 2) * 0.35 + Math.cos(u * 5 - v * 4) * 0.25;
      const w2 = Math.sin(u * 8 + v * 7 + Math.sin(u * 2)) * 0.22 + Math.cos(u * 11 - v * 9) * 0.18;
      const h = Math.max(0, Math.min(255, Math.round(128 + (w1 + w2) * 115)));
      const idx = (y * s + x) * 4;
      dB[idx] = h; dB[idx + 1] = h; dB[idx + 2] = h; dB[idx + 3] = 255;

      // Bright sunlit turquoise-cyan water surface with crisp caustic ridge highlights
      const ridge = Math.pow(Math.max(0, 1.0 - Math.abs(w1 + w2 * 0.7) * 2.4), 3.0);
      const r = Math.min(255, Math.round(38 + ridge * 175));
      const g = Math.min(255, Math.round(126 + ridge * 118));
      const b = Math.min(255, Math.round(154 + ridge * 96));
      dC[idx] = r; dC[idx + 1] = g; dC[idx + 2] = b; dC[idx + 3] = 255;
    }
  }
  ctxB.putImageData(imgB, 0, 0);
  ctxC.putImageData(imgC, 0, 0);

  cachedWaterBumpTex = new THREE.CanvasTexture(cb);
  cachedWaterBumpTex.wrapS = cachedWaterBumpTex.wrapT = THREE.RepeatWrapping;

  cachedWaterCausticTex = new THREE.CanvasTexture(cc);
  cachedWaterCausticTex.wrapS = cachedWaterCausticTex.wrapT = THREE.RepeatWrapping;
  cachedWaterCausticTex.colorSpace = THREE.SRGBColorSpace;
  return { bump: cachedWaterBumpTex, caustic: cachedWaterCausticTex };
}

/** Create an animated shimmering water material automatically updated each frame */
export function createShimmerWaterMaterial(tintHex = 0x9ce2f2, repeat = 4, opacity = 0.90) {
  const { bump, caustic } = makeWaterTextures();
  const map = caustic.clone();
  map.needsUpdate = true;
  map.repeat.set(repeat, repeat);
  const bumpMap = bump.clone();
  bumpMap.needsUpdate = true;
  bumpMap.repeat.set(repeat * 1.4, repeat * 1.4);

  const mat = new THREE.MeshStandardMaterial({
    color: tintHex,
    map,
    bumpMap,
    bumpScale: 0.08,
    roughness: 0.11,
    metalness: 0.24,
    envMapIntensity: 1.25,
    transparent: opacity < 0.99,
    opacity,
  });
  animatedWaterMaps.push({
    map,
    bumpMap,
    mat,
    speedX: 0.032 + (animatedWaterMaps.length % 3) * 0.008,
    speedY: 0.024 - (animatedWaterMaps.length % 2) * 0.012,
  });
  return mat;
}

/** Register a Koi fish mesh to swim in a graceful orbital path inside a pond */
export function registerSwimmingKoi(mesh, cx, cz, radius, y, speed = 0.24, phase = 0) {
  swimmingKoi.push({ mesh, cx, cz, radius, y, speed, phase });
}

function getPetalTex() {
  if (cachedPetalTex) return cachedPetalTex;
  const s = 64;
  const c = document.createElement('canvas'); c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, s, s);
  const grad = ctx.createRadialGradient(s * 0.5, s * 0.5, 2, s * 0.5, s * 0.5, s * 0.44);
  grad.addColorStop(0, 'rgba(255,228,238,1.0)');
  grad.addColorStop(0.65, 'rgba(246,166,194,0.92)');
  grad.addColorStop(1, 'rgba(242,144,178,0.0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(s * 0.5, s * 0.5, s * 0.42, s * 0.26, 0.35, 0, Math.PI * 2);
  ctx.fill();
  cachedPetalTex = new THREE.CanvasTexture(c);
  cachedPetalTex.colorSpace = THREE.SRGBColorSpace;
  return cachedPetalTex;
}

/** Create gently drifting pink Sakura petals across the Japanese Garden */
export function createSakuraPetalSystem(parent, cx, cy, cz, spread = 38, height = 9.5, count = 140) {
  const pos = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * spread;
    pos[i * 3 + 1] = Math.random() * height;
    pos[i * 3 + 2] = (Math.random() - 0.5) * spread;
    seeds[i * 3] = 0.45 + Math.random() * 0.65;      // fall speed
    seeds[i * 3 + 1] = Math.random() * Math.PI * 2;  // sway phase
    seeds[i * 3 + 2] = 0.35 + Math.random() * 0.55;  // breeze drift
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    map: getPetalTex(),
    size: 0.44,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const pts = new THREE.Points(geo, mat);
  pts.position.set(cx, cy, cz);
  parent.add(pts);
  petalSystems.push({ geo, seeds, count, spread, height });
  return pts;
}

/** Register Eternal Flame cones & optional warm PointLight for organic flickering */
export function registerEternalFlame(meshes, light = null) {
  flickeringFlames.push({
    meshes: meshes.map((m, idx) => ({ mesh: m, baseY: m.position.y, phase: idx * 2.1 })),
    light,
  });
}

/** Register a subdivided flag mesh for continuous breeze waving */
export function registerWavingFlag(mesh, width) {
  const pos = mesh.geometry.attributes.position;
  const baseZ = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) baseZ[i] = pos.getZ(i);
  wavingFlags.push({ mesh, width, baseZ, phase: wavingFlags.length * 1.4 });
}

/** Build realistic Ferrari night/sunset headlight road-projection beams + red taillight asphalt glow */
export function createCarHeadlightRig(heroGroup) {
  const rig = new THREE.Group();
  rig.position.set(0, 0.08, 0);
  heroGroup.add(rig);

  // Soft radial headlight beam pool projected onto the asphalt ahead (-Z forward!)
  const beamTex = (() => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 512;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 512);
    // Twin converging xenon headlight cones
    for (const cx of [84, 172]) {
      const g = ctx.createRadialGradient(cx, 485, 8, cx, 240, 230);
      g.addColorStop(0.0, 'rgba(255,248,225,0.88)');
      g.addColorStop(0.28, 'rgba(255,242,205,0.46)');
      g.addColorStop(0.68, 'rgba(220,234,255,0.14)');
      g.addColorStop(1.0, 'rgba(180,210,255,0.0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(cx - 12, 504);
      ctx.lineTo(cx - 98, 12);
      ctx.lineTo(cx + 98, 12);
      ctx.lineTo(cx + 12, 504);
      ctx.closePath();
      ctx.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();

  const brakeTex = (() => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);
    const g = ctx.createRadialGradient(128, 60, 8, 128, 118, 122);
    g.addColorStop(0.0, 'rgba(255,44,32,0.85)');
    g.addColorStop(0.45, 'rgba(235,24,18,0.34)');
    g.addColorStop(1.0, 'rgba(180,10,10,0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();

  const beamMat = new THREE.MeshBasicMaterial({
    map: beamTex,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const roadBeam = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 24.0), beamMat);
  roadBeam.rotation.x = -Math.PI * 0.5;
  roadBeam.position.set(0, 0.05, -14.0);
  rig.add(roadBeam);

  // Soft gradient air-haze glow planes out of the left & right Ferrari headlamps (zero hard cone edges!)
  const hazeTex = (() => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 128, 256);
    const g = ctx.createRadialGradient(64, 240, 4, 64, 130, 124);
    g.addColorStop(0.0, 'rgba(255,248,225,0.55)');
    g.addColorStop(0.35, 'rgba(255,242,208,0.18)');
    g.addColorStop(1.0, 'rgba(200,224,255,0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const coneMat = new THREE.MeshBasicMaterial({
    map: hazeTex,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const coneMeshes = [];
  for (const sx of [-0.62, 0.62]) {
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 6.2), coneMat);
    glow.rotation.x = -Math.PI * 0.46;
    glow.position.set(sx, 0.36, -5.8);
    rig.add(glow);
    coneMeshes.push(glow);
  }

  // Balanced dynamic PointLight casting warm illumination onto facades/signs/asphalt ahead at night!
  const frontLight = new THREE.PointLight(0xfff0cc, 0, 22, 1.8);
  frontLight.position.set(0, 1.15, -6.5);
  rig.add(frontLight);

  // Rear red taillight / brake-light ground reflection behind Ferrari
  const brakeMat = new THREE.MeshBasicMaterial({
    map: brakeTex,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const brakePool = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 5.2), brakeMat);
  brakePool.rotation.x = -Math.PI * 0.5;
  brakePool.position.set(0, 0.05, 4.4);
  rig.add(brakePool);

  // Amber hazard & dynamic turn-signal corner indicators (left & right groups)
  const hazMatL = new THREE.MeshBasicMaterial({ color: 0xffa618, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false });
  const hazMatR = new THREE.MeshBasicMaterial({ color: 0xffa618, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false });
  const revMat = new THREE.MeshBasicMaterial({ color: 0xeef6ff, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false });
  const hazGeo = new THREE.SphereGeometry(0.085, 8, 8);
  for (const hz of [-2.06, 2.12]) {
    const ml = new THREE.Mesh(hazGeo, hazMatL); ml.position.set(-0.78, 0.62, hz); rig.add(ml);
    const mr = new THREE.Mesh(hazGeo, hazMatR); mr.position.set(0.78, 0.62, hz); rig.add(mr);
  }
  const revGeo = new THREE.PlaneGeometry(0.22, 0.055);
  for (const rx of [-0.46, 0.46]) {
    const rv = new THREE.Mesh(revGeo, revMat);
    rv.position.set(rx, 0.62, 2.24); rig.add(rv);
  }

  // Authentic Krasnodar 123 FSO Front-Grille Alternating Xenon/Crimson/Blue Strobes!
  const fsoMatL = new THREE.MeshBasicMaterial({ color: 0x38b6ff, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false });
  const fsoMatR = new THREE.MeshBasicMaterial({ color: 0xff2842, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false });
  const fsoGeo = new THREE.PlaneGeometry(0.62, 0.36);
  const fsoL = new THREE.Mesh(fsoGeo, fsoMatL); fsoL.position.set(-0.42, 0.54, -2.26); fsoL.rotation.y = Math.PI; rig.add(fsoL);
  const fsoR = new THREE.Mesh(fsoGeo, fsoMatR); fsoR.position.set( 0.42, 0.54, -2.26); fsoR.rotation.y = Math.PI; rig.add(fsoR);
  const fsoGlowGeo = new THREE.PlaneGeometry(2.8, 4.4);
  fsoGlowGeo.rotateX(-Math.PI * 0.5);
  const fsoPoolMat = new THREE.MeshBasicMaterial({ color: 0x38b6ff, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false });
  const fsoPool = new THREE.Mesh(fsoGlowGeo, fsoPoolMat);
  fsoPool.position.set(0, 0.08, -4.4);
  rig.add(fsoPool);

  let modeFactor = 0.0;
  let weatherWet = false;
  let beamOverride = 'auto'; // 'auto' | 'high' | 'fso' | 'off'
  let hazardTimer = 0;
  let flashTimer = 0;
  let bulbHex = null; // custom xenon tint hex or null for stock

  function applyBeam() {
    const isHigh = beamOverride === 'high' || beamOverride === 'fso' || flashTimer > 0;
    const wetBase = weatherWet ? Math.max(modeFactor, 0.72) : modeFactor;
    const eff = beamOverride === 'off' && flashTimer <= 0 ? 0.0 : isHigh ? 1.65 : wetBase;
    const colHex = bulbHex != null ? bulbHex : (isHigh ? 0xdceeff : 0xfff0cc);
    beamMat.color.setHex(colHex);
    coneMat.color.setHex(colHex);
    beamMat.opacity = Math.min(0.36, eff * (weatherWet ? 0.21 : 0.16));
    coneMat.opacity = Math.min(0.34, eff * (weatherWet ? 0.18 : 0.12));
    for (const cm of coneMeshes) {
      cm.scale.set(isHigh ? 1.18 : 1.0, isHigh ? 1.65 : 1.0, 1);
      cm.position.z = isHigh ? -7.6 : -5.8;
    }
    frontLight.color.setHex(colHex);
    frontLight.intensity = eff * (isHigh ? 2.25 : 1.65);
    frontLight.distance = isHigh ? 38 : 20;
    rig.visible = eff > 0.01 || hazardTimer > 0 || beamOverride === 'fso' || flashTimer > 0;
  }

  return {
    setTimeMode(mode) {
      modeFactor = mode === 'night' ? 1.0 : mode === 'dawn' ? 0.42 : (mode === 'sunset' ? 0.36 : 0.0);
      applyBeam();
    },
    setWeatherWet(wet) {
      weatherWet = !!wet;
      applyBeam();
    },
    setBulbTint(hex) {
      bulbHex = hex ?? null;
      applyBeam();
    },
    flashHighBeam(sec = 0.42) {
      flashTimer = Math.max(flashTimer, sec);
      applyBeam();
    },
    getBeamMode() { return beamOverride; },
    setBeamMode(mode) {
      beamOverride = mode;
      applyBeam();
      return beamOverride;
    },
    cycleBeamMode() {
      beamOverride = beamOverride === 'auto' ? 'high' : beamOverride === 'high' ? 'fso' : beamOverride === 'fso' ? 'off' : 'auto';
      applyBeam();
      return beamOverride;
    },
    triggerHazard(sec = 4.0) {
      hazardTimer = Math.max(hazardTimer, sec);
      applyBeam();
    },
    update(isBraking, isParked = false, dt = 0.016, t = 0, steer = 0, isReversing = false) {
      if (flashTimer > 0) {
        flashTimer = Math.max(0, flashTimer - dt);
        if (flashTimer <= 0) applyBeam();
      }
      const blink = Math.sin(t * 11) > 0;
      if (hazardTimer > 0) {
        hazardTimer = Math.max(0, hazardTimer - dt);
        hazMatL.opacity = blink ? 0.92 : 0.0;
        hazMatR.opacity = blink ? 0.92 : 0.0;
      } else {
        hazMatL.opacity = (!isParked && steer > 0.55 && blink) ? 0.85 : 0.0;
        hazMatR.opacity = (!isParked && steer < -0.55 && blink) ? 0.85 : 0.0;
      }
      revMat.opacity = (!isParked && isReversing) ? 0.72 : 0.0;
      const fsoOn = beamOverride === 'fso' && !isParked;
      if (fsoOn) {
        // Authentic double-tap alternating blue/white & red/white FSO grille strobes!
        const cyc = (t * 6.5) % 2.0;
        const leftHit = (cyc < 0.22) || (cyc > 0.36 && cyc < 0.58);
        const rightHit = (cyc > 1.0 && cyc < 1.22) || (cyc > 1.36 && cyc < 1.58);
        fsoMatL.opacity = leftHit ? 0.98 : 0.0;
        fsoMatR.opacity = rightHit ? 0.98 : 0.0;
        fsoPoolMat.color.setHex(leftHit ? 0x38b6ff : 0xff2842);
        fsoPoolMat.opacity = (leftHit || rightHit) ? 0.26 : 0.0;
        frontLight.color.setHex(leftHit ? 0x8ad8ff : rightHit ? 0xff7888 : 0xdceeff);
      } else {
        fsoMatL.opacity = 0.0;
        fsoMatR.opacity = 0.0;
        fsoPoolMat.opacity = 0.0;
      }
      const eff = beamOverride === 'off' ? 0.0 : (beamOverride === 'high' || beamOverride === 'fso') ? 1.55 : modeFactor;
      const anySignal = hazMatL.opacity > 0 || hazMatR.opacity > 0 || revMat.opacity > 0 || isBraking || fsoOn;
      rig.visible = ((eff > 0.01 || anySignal) && !isParked) || hazardTimer > 0;
      if (!rig.visible) return;
      const targetBrake = isBraking ? 0.88 : Math.max(0.14, eff) * 0.28;
      brakeMat.opacity += (targetBrake - brakeMat.opacity) * 0.25;
    },
  };
}

/** Update all living world animations once per frame (very lightweight!) */
export function updateLivingWorldFX(dt, t) {
  // 1. Scroll animated water ripples & caustics
  for (let i = 0; i < animatedWaterMaps.length; i++) {
    const w = animatedWaterMaps[i];
    w.map.offset.x = (t * w.speedX) % 1;
    w.map.offset.y = (t * w.speedY) % 1;
    w.bumpMap.offset.x = (-t * w.speedX * 1.35) % 1;
    w.bumpMap.offset.y = (t * w.speedY * 1.5) % 1;
  }

  // 2. Swim Koi fish smoothly in circles with subtle tail wiggle
  for (let i = 0; i < swimmingKoi.length; i++) {
    const k = swimmingKoi[i];
    const a = t * k.speed + k.phase;
    const r = k.radius + Math.sin(t * 0.9 + k.phase) * 0.35;
    k.mesh.position.set(k.cx + Math.cos(a) * r, k.y, k.cz + Math.sin(a) * r);
    // Heading tangent along circle + gentle swimming body sway
    k.mesh.rotation.y = -a + Math.sin(t * 6.5 + k.phase) * 0.14;
  }

  // 3. Drift Sakura petals softly on a breeze
  for (let i = 0; i < petalSystems.length; i++) {
    const ps = petalSystems[i];
    const arr = ps.geo.attributes.position.array;
    const half = ps.spread * 0.5;
    for (let j = 0; j < ps.count; j++) {
      const sp = ps.seeds[j * 3];
      const ph = ps.seeds[j * 3 + 1];
      const dr = ps.seeds[j * 3 + 2];
      let y = arr[j * 3 + 1] - dt * sp;
      let x = arr[j * 3] + Math.sin(t * 1.2 + ph) * dt * dr;
      let z = arr[j * 3 + 2] + Math.cos(t * 0.9 + ph) * dt * dr * 0.7;
      if (y < 0.12) {
        y = ps.height;
        x = ((j * 7.31 % 1) - 0.5) * ps.spread;
        z = ((j * 13.17 % 1) - 0.5) * ps.spread;
      }
      if (x > half) x -= ps.spread; else if (x < -half) x += ps.spread;
      if (z > half) z -= ps.spread; else if (z < -half) z += ps.spread;
      arr[j * 3] = x; arr[j * 3 + 1] = y; arr[j * 3 + 2] = z;
    }
    ps.geo.attributes.position.needsUpdate = true;
  }

  // 4. Flicker Eternal Flame organically
  for (let i = 0; i < flickeringFlames.length; i++) {
    const f = flickeringFlames[i];
    for (let j = 0; j < f.meshes.length; j++) {
      const fm = f.meshes[j];
      const flick = 0.86 + 0.24 * Math.sin(t * 11.5 + fm.phase) + 0.12 * Math.cos(t * 19.3 - fm.phase);
      fm.mesh.scale.set(0.92 + 0.12 * Math.sin(t * 9.0 + fm.phase), flick, 0.92 + 0.12 * Math.cos(t * 8.2 + fm.phase));
      fm.mesh.position.y = fm.baseY + (flick - 1.0) * 0.28;
    }
    if (f.light) {
      f.light.intensity = 10.5 + 3.2 * Math.sin(t * 12.0) + 1.8 * Math.cos(t * 21.0);
    }
  }

  // 5. Gently wave flags in Krasnodar breeze
  for (let i = 0; i < wavingFlags.length; i++) {
    const fl = wavingFlags[i];
    const pos = fl.mesh.geometry.attributes.position;
    for (let j = 0; j < pos.count; j++) {
      const x = pos.getX(j);
      // Pin left edge (x = -width/2) to mast, wave smoothly toward tip!
      const u = Math.max(0, (x + fl.width * 0.5) / fl.width);
      const wave = Math.sin(u * 5.2 - t * 4.4 + fl.phase) * 0.22 * u;
      pos.setZ(j, fl.baseZ[j] + wave);
    }
    pos.needsUpdate = true;
  }
}

export function setLivingWaterTimeMode(mode) {
  const isNight = mode === 'night';
  const isSunset = mode === 'sunset';
  const isDawn = mode === 'dawn';
  for (const w of animatedWaterMaps) {
    w.mat.color.setHex(isNight ? 0x265e78 : isSunset ? 0x7aa4c0 : isDawn ? 0x9ac2dc : 0x9ce2f2);
    w.mat.emissive.setHex(isNight ? 0x0c3448 : isSunset ? 0x24140a : isDawn ? 0x1e1614 : 0x000000);
    w.mat.emissiveIntensity = isNight ? 0.55 : (isSunset || isDawn) ? 0.28 : 0.0;
  }
}
