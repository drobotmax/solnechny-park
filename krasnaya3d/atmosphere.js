import * as THREE from './vendor/three-bundle.js';
import { mergeGeometries } from './vendor/three-bundle.js';

/**
 * Procedural night sky dome with deep navy zenith, Krasnodar warm city light-pollution
 * horizon glow, and soft layered night clouds.
 */
export function makeSkyTexture(mode = 'night') {
  const w = 1024, h = 512;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');

  const g = ctx.createLinearGradient(0, 0, 0, h);
  if (mode === 'day') {
    g.addColorStop(0.00, '#2a62b8');
    g.addColorStop(0.28, '#5898dc');
    g.addColorStop(0.45, '#9ec9f2');
    g.addColorStop(0.51, '#d8e9f8');
    g.addColorStop(0.56, '#7a9ab8');
    g.addColorStop(1.00, '#3a546c');
  } else if (mode === 'dawn') {
    g.addColorStop(0.00, '#1e3564');
    g.addColorStop(0.24, '#5a6a9c');
    g.addColorStop(0.41, '#c8889a');
    g.addColorStop(0.48, '#f6b88e');
    g.addColorStop(0.515, '#ffe0a8');
    g.addColorStop(0.56, '#7a6872');
    g.addColorStop(1.00, '#2a2836');
  } else if (mode === 'sunset') {
    g.addColorStop(0.00, '#142048');
    g.addColorStop(0.24, '#363b6e');
    g.addColorStop(0.41, '#9c5258');
    g.addColorStop(0.48, '#e88b52');
    g.addColorStop(0.515, '#ffbe6e');
    g.addColorStop(0.56, '#5a3a3c');
    g.addColorStop(1.00, '#16141e');
  } else {
    g.addColorStop(0.00, '#040916');
    g.addColorStop(0.24, '#09152c');
    g.addColorStop(0.40, '#14233f');
    g.addColorStop(0.47, '#28263b');
    g.addColorStop(0.505, '#46312d');
    g.addColorStop(0.54, '#1b161c');
    g.addColorStop(1.00, '#050810');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  let s = 13379;
  const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

  if (mode === 'day') {
    // Realistic sunlit Krasnodar sky: deep azure zenith, warm horizon haze & sculpted sunlit cumulus clouds!
    // Soft glowing sun halo in SW sky
    const sunG = ctx.createRadialGradient(w * 0.24, h * 0.26, 4, w * 0.24, h * 0.26, 170);
    sunG.addColorStop(0.0, 'rgba(255, 252, 236, 0.92)');
    sunG.addColorStop(0.16, 'rgba(255, 244, 212, 0.42)');
    sunG.addColorStop(0.55, 'rgba(220, 238, 255, 0.10)');
    sunG.addColorStop(1.0, 'rgba(200, 225, 255, 0.0)');
    ctx.fillStyle = sunG;
    ctx.fillRect(0, 0, w, h * 0.55);

    // Sculpted layered cumulus cloud banks (bright white sunlit crowns + soft cool-blue bases!)
    for (let i = 0; i < 42; i++) {
      const cx = rand() * w;
      const cy = h * (0.14 + rand() * 0.30);
      const scale = 0.65 + rand() * 1.35;
      const puffs = 4 + Math.floor(rand() * 5);
      for (let p = 0; p < puffs; p++) {
        const ox = (p - puffs * 0.5) * 26 * scale + (rand() - 0.5) * 14;
        const oy = (rand() - 0.5) * 12 * scale;
        const rx = (28 + rand() * 34) * scale;
        const ry = (11 + rand() * 14) * scale;
        // Soft cool-grey shadow underbelly
        ctx.save();
        ctx.translate(cx + ox, cy + oy + ry * 0.28);
        ctx.scale(1, ry / rx);
        const sg = ctx.createRadialGradient(0, 0, 2, 0, 0, rx);
        sg.addColorStop(0, 'rgba(155, 178, 206, 0.32)');
        sg.addColorStop(1, 'rgba(155, 178, 206, 0.0)');
        ctx.fillStyle = sg;
        ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        // Bright sunlit cumulus puff top
        ctx.save();
        ctx.translate(cx + ox, cy + oy - ry * 0.12);
        ctx.scale(1, ry / rx);
        const cg = ctx.createRadialGradient(-rx * 0.12, -rx * 0.15, 2, 0, 0, rx);
        cg.addColorStop(0, 'rgba(255, 255, 255, 0.78)');
        cg.addColorStop(0.55, 'rgba(244, 250, 255, 0.36)');
        cg.addColorStop(1, 'rgba(220, 236, 252, 0.0)');
        ctx.fillStyle = cg;
        ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }
  } else {
    for (let i = 0; i < 65; i++) {
      const cx = rand() * w;
      const cy = h * (0.16 + rand() * 0.30);
      const rx = 55 + rand() * 145;
      const ry = 10 + rand() * 26;
      const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
      if (mode === 'sunset') {
        cg.addColorStop(0, 'rgba(255, 186, 126, 0.48)');
        cg.addColorStop(0.55, 'rgba(182, 92, 96, 0.22)');
        cg.addColorStop(1, 'rgba(60, 42, 72, 0.0)');
      } else if ((cy / h) > 0.36) {
        cg.addColorStop(0, 'rgba(116, 86, 78, 0.22)');
        cg.addColorStop(0.55, 'rgba(54, 58, 84, 0.12)');
        cg.addColorStop(1, 'rgba(20, 26, 48, 0.0)');
      } else {
        cg.addColorStop(0, 'rgba(42, 62, 98, 0.20)');
        cg.addColorStop(0.6, 'rgba(22, 36, 66, 0.08)');
        cg.addColorStop(1, 'rgba(10, 18, 36, 0.0)');
      }
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / rx);
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  if (mode === 'night') {
    // Warm Krasnodar urban horizon glow dome + crisp stars
    const hg = ctx.createLinearGradient(0, h * 0.42, 0, h * 0.54);
    hg.addColorStop(0.0, 'rgba(255, 168, 92, 0.0)');
    hg.addColorStop(0.65, 'rgba(255, 152, 78, 0.16)');
    hg.addColorStop(1.0, 'rgba(180, 96, 62, 0.0)');
    ctx.fillStyle = hg;
    ctx.fillRect(0, h * 0.42, w, h * 0.12);
    for (let i = 0; i < 180; i++) {
      const sx = rand() * w;
      const sy = rand() * h * 0.30;
      const a = 0.16 + rand() * 0.52;
      const sz = rand() > 0.88 ? 2.1 : 1.3;
      ctx.fillStyle = `rgba(218, 232, 255, ${a.toFixed(2)})`;
      ctx.fillRect(sx, sy, sz, sz);
    }
  } else if (mode === 'dawn') {
    const dg = ctx.createRadialGradient(w * 0.72, h * 0.49, 10, w * 0.72, h * 0.49, 260);
    dg.addColorStop(0.0, 'rgba(255, 224, 152, 0.72)');
    dg.addColorStop(0.45, 'rgba(248, 154, 128, 0.28)');
    dg.addColorStop(1.0, 'rgba(200, 120, 148, 0.0)');
    ctx.fillStyle = dg;
    ctx.fillRect(0, h * 0.20, w, h * 0.36);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

export function buildNightSkyDome(scene, initialMode = 'night') {
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(2400, 32, 20),
    new THREE.MeshBasicMaterial({ map: makeSkyTexture(initialMode), side: THREE.BackSide, fog: false, depthWrite: false })
  );
  dome.renderOrder = -10;
  scene.add(dome);
  return dome;
}

/** Soft radial glow texture with optional subtle GTA 6 anamorphic horizontal streak */
export function makeGlowTexture(innerRgba, midRgba, anamorphic = false) {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2);
  g.addColorStop(0.0, innerRgba);
  g.addColorStop(0.35, midRgba);
  g.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  if (anamorphic) {
    ctx.save();
    ctx.translate(s / 2, s / 2);
    ctx.scale(1.0, 0.12);
    const ag = ctx.createRadialGradient(0, 0, 2, 0, 0, s * 0.48);
    ag.addColorStop(0.0, innerRgba);
    ag.addColorStop(0.45, midRgba);
    ag.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = ag;
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.48, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Add soft atmospheric halos + GTA 6 anamorphic lens starbursts to Krasnaya streetlamps */
export function buildLampHalos(scene) {
  const haloTex = makeGlowTexture('rgba(255, 236, 186, 0.78)', 'rgba(255, 188, 96, 0.28)', true);
  const mat = new THREE.SpriteMaterial({
    map: haloTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.82,
  });
  const axCos = Math.cos(0.23), axSin = Math.sin(0.23);
  for (let s = -320; s <= 320; s += 20) {
    const cx = -s * axSin, cz = s * axCos;
    [-15.5, 15.5].forEach(lat => {
      const sp = new THREE.Sprite(mat);
      sp.position.set(cx + lat * axCos, 8.1, cz + lat * axSin);
      sp.scale.set(5.4, 3.6, 1);
      scene.add(sp);
    });
    if (Math.abs(s) >= 22 && Math.abs(s) % 24 === 0) {
      [-6.6, 6.6].forEach(lat => {
        const sp = new THREE.Sprite(mat);
        sp.position.set(cx + lat * axCos, 4.35, cz + lat * axSin);
        sp.scale.set(3.4, 2.5, 1);
        scene.add(sp);
      });
    }
  }
}

function makeRoadSignTexture(kind) {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s; c.height = s;
  const ctx = c.getContext('2d');

  if (kind === 'crosswalk') {
    // Russian 5.19.1 pedestrian crossing sign with fluorescent yellow-green border
    ctx.fillStyle = '#d4ef24';
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = '#1256b8';
    ctx.fillRect(10, 10, s - 20, s - 20);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(s / 2, 22);
    ctx.lineTo(s - 20, s - 22);
    ctx.lineTo(20, s - 22);
    ctx.closePath();
    ctx.fill();
    // Simple zebra stripes & walker silhouette
    ctx.fillStyle = '#14181e';
    for (let i = 0; i < 4; i++) ctx.fillRect(34 + i * 16, s - 32, 10, 8);
    ctx.beginPath(); ctx.arc(64, 52, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(59, 60, 10, 22);
    ctx.lineWidth = 5; ctx.strokeStyle = '#14181e';
    ctx.beginPath(); ctx.moveTo(62, 80); ctx.lineTo(52, 95); ctx.moveTo(66, 80); ctx.lineTo(76, 95); ctx.stroke();
  } else {
    // Russian 2.1 main road yellow diamond sign
    ctx.clearRect(0, 0, s, s);
    ctx.save();
    ctx.translate(s / 2, s / 2);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-42, -42, 84, 84);
    ctx.strokeStyle = '#14181e';
    ctx.lineWidth = 4;
    ctx.strokeRect(-40, -40, 80, 80);
    ctx.fillStyle = '#f6b818';
    ctx.fillRect(-28, -28, 56, 56);
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Street micro-details: cantilevered overhead traffic lights, Russian road signs
 * at crosswalks/junctions, cast-iron boulevard bollards, and litter bins.
 */
export function buildStreetMicroDetails(scene, crossings = [], junctions = [], tlRefs = null) {
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x262d36, metalness: 0.78, roughness: 0.30 });
  const crossTex = makeRoadSignTexture('crosswalk');
  const mainRoadTex = makeRoadSignTexture('main');
  const crossMat = new THREE.MeshStandardMaterial({
    map: crossTex, emissiveMap: crossTex, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.28, roughness: 0.35,
  });
  const mainMat = new THREE.MeshStandardMaterial({
    map: mainRoadTex, emissiveMap: mainRoadTex, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.25, roughness: 0.35, transparent: true,
  });

  // 1. Pedestrian crossing signs at real OSM crossings near central district
  let signCount = 0;
  for (const cr of crossings) {
    if (!cr.pts || cr.pts.length < 2 || signCount >= 22) continue;
    const p0 = cr.pts[0];
    if (Math.abs(p0[0]) > 260 || Math.abs(p0[1]) > 420) continue;
    const g = new THREE.Group();
    g.position.set(p0[0], 0, p0[1]);
    const dx = cr.pts[1][0] - p0[0], dz = cr.pts[1][1] - p0[1];
    g.rotation.y = Math.atan2(dx, dz) + Math.PI * 0.5;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 3.2, 6), poleMat);
    pole.position.y = 1.6; g.add(pole);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.72, 0.04), crossMat);
    plate.position.y = 2.85; g.add(plate);
    scene.add(g);
    signCount++;
  }

  // 2. Cantilevered overhead traffic-light arms + main-road signs at junctions
  (junctions || []).forEach(([jx, jz], idx) => {
    if (Math.abs(jx) > 320 || Math.abs(jz) > 480) return;
    const g = new THREE.Group();
    g.position.set(jx + 8.5, 0, jz + 8.5);
    g.rotation.y = -0.23;

    // Tall vertical mast + horizontal cantilever arm spanning over the carriageway
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.14, 6.2, 8), poleMat);
    mast.position.y = 3.1; g.add(mast);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 5.2, 7), poleMat);
    arm.rotation.z = Math.PI / 2;
    arm.position.set(-2.5, 5.85, 0); g.add(arm);

    // Overhead traffic light box hanging over the lane
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.05, 0.34), poleMat);
    head.position.set(-4.2, 5.45, 0); g.add(head);
    const rMat = new THREE.MeshBasicMaterial({ color: 0xff2418 });
    const yMat = new THREE.MeshBasicMaterial({ color: 0x332200 });
    const gMat = new THREE.MeshBasicMaterial({ color: 0x003318 });
    const mkLens = (yOff, mat) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), mat);
      m.position.set(-4.2, 5.45 + yOff, 0.17);
      g.add(m);
    };
    mkLens(0.30, rMat); mkLens(0.0, yMat); mkLens(-0.30, gMat);
    if (tlRefs) {
      tlRefs.red.push({ mat: rMat, phase: idx % 2 });
      tlRefs.yellow.push({ mat: yMat, phase: idx % 2 });
      tlRefs.green.push({ mat: gMat, phase: idx % 2 });
    }

    // Main-road diamond sign mounted on mast
    const mSign = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.68), mainMat);
    mSign.position.set(0, 3.6, 0.16); g.add(mSign);
    scene.add(g);
  });

  // 3. Batched cast-iron bollards & boulevard litter bins along the 28m central sidewalk curbs
  const bollardGeos = [];
  const binGeos = [];
  const axCos = Math.cos(0.23), axSin = Math.sin(0.23);
  for (let s = -260; s <= 260; s += 8) {
    if (Math.abs(s) < 18) continue;
    const cx = -s * axSin, cz = s * axCos;
    [-13.5, 13.9].forEach(lat => {
      const bx = cx + lat * axCos, bz = cz + lat * axSin;
      const b = new THREE.CylinderGeometry(0.065, 0.085, 0.82, 7);
      b.translate(bx, 0.46, bz);
      bollardGeos.push(b);
    });
    if (Math.abs(s) % 32 === 0) {
      [-6.2, 6.2].forEach(lat => {
        const ux = cx + lat * axCos, uz = cz + lat * axSin;
        const bin = new THREE.CylinderGeometry(0.22, 0.18, 0.72, 8);
        bin.translate(ux, 0.40, uz);
        binGeos.push(bin);
      });
    }
  }
  if (bollardGeos.length) {
    scene.add(new THREE.Mesh(mergeGeometries(bollardGeos, false), poleMat));
  }
  if (binGeos.length) {
    scene.add(new THREE.Mesh(
      mergeGeometries(binGeos, false),
      new THREE.MeshStandardMaterial({ color: 0x25382e, metalness: 0.45, roughness: 0.55 })
    ));
  }
}
