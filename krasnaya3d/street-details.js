import * as THREE from './vendor/three-bundle.js';
import { mergeGeometries } from './vendor/three-bundle.js';
import { makeGlowTexture } from './atmosphere.js';

/**
 * Shared deterministic Russian traffic-light cycle (14s total):
 * axisPhase = 0 -> East-West avenues (e.g. Stavropolskaya, Severnaya)
 * axisPhase = 1 -> North-South avenues (e.g. Krasnaya, Stasova, Selezneva cross)
 * Returns 'green' | 'yellow' | 'red' | 'red-yellow'
 */
export function getSignalState(t, axisPhase = 0) {
  const cyc = ((t % 14) + 14 + axisPhase * 7) % 14;
  if (cyc < 5.8) return 'green';
  if (cyc < 7.0) return 'yellow';
  if (cyc < 13.1) return 'red';
  return 'red-yellow';
}

/** Iconic Russian blue/yellow pedestrian crosswalk road sign (5.19.1) */
function makeCrosswalkSignTex() {
  const s = 128;
  const c = document.createElement('canvas'); c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f4d41c';
  ctx.fillRect(0, 0, s, s);
  ctx.fillStyle = '#15549c';
  ctx.fillRect(10, 10, s - 20, s - 20);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(64, 22); ctx.lineTo(106, 104); ctx.lineTo(22, 104);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#161b22';
  ctx.beginPath(); ctx.arc(64, 48, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(60, 56, 8, 18);
  ctx.fillRect(54, 72, 6, 18);
  ctx.fillRect(68, 72, 6, 18);
  for (let i = 0; i < 4; i++) ctx.fillRect(36 + i * 16, 94, 10, 6);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createStreetDetailAssets() {
  // 1. Bench + trash bin geometry
  const seat = new THREE.BoxGeometry(1.75, 0.08, 0.48);
  seat.translate(0, 0.48, 0);
  const back = new THREE.BoxGeometry(1.75, 0.36, 0.07);
  back.translate(0, 0.72, -0.22);
  const woodGeo = mergeGeometries([seat, back], false);

  const legL = new THREE.BoxGeometry(0.08, 0.48, 0.44); legL.translate(-0.76, 0.24, 0);
  const legR = new THREE.BoxGeometry(0.08, 0.48, 0.44); legR.translate(0.76, 0.24, 0);
  const bin = new THREE.CylinderGeometry(0.18, 0.15, 0.62, 7); bin.translate(1.18, 0.31, 0);
  const metalGeo = mergeGeometries([legL, legR, bin], false);

  // 2. Traffic light template (pole + signal housing + double-sided 3 lenses: red / yellow / green)
  const tlPole = new THREE.CylinderGeometry(0.07, 0.11, 5.5, 6); tlPole.translate(0, 2.75, 0);
  const tlHead = new THREE.BoxGeometry(0.40, 1.18, 0.34); tlHead.translate(0, 5.10, 0);
  const tlBodyGeo = mergeGeometries([tlPole, tlHead], false);

  // Front + back lenses so both approaches on the axis clearly see red/yellow/green!
  const mkLensPair = y => {
    const f = new THREE.SphereGeometry(0.11, 6, 6); f.translate(0, y, 0.18);
    const b = new THREE.SphereGeometry(0.11, 6, 6); b.translate(0, y, -0.18);
    return mergeGeometries([f, b], false);
  };
  const tlRedGeo = mkLensPair(5.44);
  const tlYellowGeo = mkLensPair(5.10);
  const tlGreenGeo = mkLensPair(4.76);

  // 3. Glass-and-steel Krasnodar transit shelter
  const shRoof = new THREE.BoxGeometry(4.4, 0.16, 1.8); shRoof.translate(0, 2.62, 0);
  const shPostL = new THREE.CylinderGeometry(0.06, 0.06, 2.62, 6); shPostL.translate(-2.05, 1.31, -0.75);
  const shPostR = new THREE.CylinderGeometry(0.06, 0.06, 2.62, 6); shPostR.translate(2.05, 1.31, -0.75);
  const shPostM = new THREE.CylinderGeometry(0.06, 0.06, 2.62, 6); shPostM.translate(0, 1.31, -0.75);
  const shBench = new THREE.BoxGeometry(2.8, 0.10, 0.48); shBench.translate(0, 0.52, -0.38);
  const shelterFrameGeo = mergeGeometries([shRoof, shPostL, shPostR, shPostM, shBench], false);

  const shBack = new THREE.BoxGeometry(4.06, 2.15, 0.06); shBack.translate(0, 1.42, -0.75);
  const shSide = new THREE.BoxGeometry(0.06, 2.15, 1.55); shSide.translate(-2.05, 1.42, 0);
  const shelterGlassGeo = mergeGeometries([shBack, shSide], false);

  // 4. Pedestrian crosswalk road sign
  const signPoleGeo = new THREE.CylinderGeometry(0.045, 0.055, 3.2, 6);
  signPoleGeo.translate(0, 1.6, 0);
  const signPlateGeo = new THREE.BoxGeometry(0.72, 0.72, 0.05);
  signPlateGeo.translate(0, 3.15, 0);

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x704c2e, roughness: 0.78 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x252c36, roughness: 0.44, metalness: 0.66 });
  const shelterGlassMat = new THREE.MeshStandardMaterial({
    color: 0x92b8d4, roughness: 0.12, metalness: 0.18, transparent: true, opacity: 0.46, envMapIntensity: 0.8,
  });

  // Two synchronized signal phase material sets: EW (axisPhase=0) & NS (axisPhase=1)
  const makePhaseMats = () => ({
    red: new THREE.MeshBasicMaterial({ color: 0x2a0806 }),
    yellow: new THREE.MeshBasicMaterial({ color: 0x261c04 }),
    green: new THREE.MeshBasicMaterial({ color: 0x062412 }),
  });
  const ewMats = makePhaseMats();
  const nsMats = makePhaseMats();

  const crosswalkSignMat = new THREE.MeshStandardMaterial({
    map: makeCrosswalkSignTex(), roughness: 0.36, metalness: 0.12,
  });

  const haloMat = new THREE.PointsMaterial({
    map: makeGlowTexture('rgba(255, 224, 152, 0.72)', 'rgba(255, 168, 72, 0.18)'),
    size: 4.2,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  function applyPhaseToMats(mats, state) {
    mats.red.color.setHex((state === 'red' || state === 'red-yellow') ? 0xff2818 : 0x2a0806);
    mats.yellow.color.setHex((state === 'yellow' || state === 'red-yellow') ? 0xffbe24 : 0x261c04);
    mats.green.color.setHex(state === 'green' ? 0x20f078 : 0x062412);
  }

  function updateSignals(t) {
    applyPhaseToMats(ewMats, getSignalState(t, 0));
    applyPhaseToMats(nsMats, getSignalState(t, 1));
  }

  function setTimeMode(mode) {
    if (mode === 'day') {
      haloMat.visible = false;
    } else if (mode === 'sunset') {
      haloMat.visible = true;
      haloMat.opacity = 0.42;
    } else {
      haloMat.visible = true;
      haloMat.opacity = 0.86;
    }
  }

  return {
    woodGeo,
    metalGeo,
    tlBodyGeo,
    tlRedGeo,
    tlYellowGeo,
    tlGreenGeo,
    shelterFrameGeo,
    shelterGlassGeo,
    signPoleGeo,
    signPlateGeo,
    woodMat,
    metalMat,
    shelterGlassMat,
    ewMats,
    nsMats,
    crosswalkSignMat,
    haloMat,
    sharedGeos: new Set([
      woodGeo, metalGeo, tlBodyGeo, tlRedGeo, tlYellowGeo, tlGreenGeo,
      shelterFrameGeo, shelterGlassGeo, signPoleGeo, signPlateGeo,
    ]),
    updateSignals,
    setTimeMode,
  };
}

/**
 * Add batched LOD0 street micro-details for a CityTile v3:
 * - Warm night/sunset lamp halos
 * - Live cycling 2-phase (EW + NS) traffic lights + pedestrian crossing signs at OSM junctions
 * - Instanced glass-and-steel Krasnodar transit stops
 * - Instanced benches & trash bins along main avenues
 * - Blue Krasnodar street-name plaques
 */
export function buildTileStreetDetails({ lamps, junctions, names }, assets, signAtlas) {
  const group = new THREE.Group();
  const dummy = new THREE.Object3D();

  // 1. Streetlight halos + benches/bins + glass transit shelter
  if (lamps && lamps.length >= 3) {
    const n = lamps.length / 3;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3]     = lamps[i * 3];
      pos[i * 3 + 1] = lamps[i * 3 + 1] + 6.70;
      pos[i * 3 + 2] = lamps[i * 3 + 2];
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    group.add(new THREE.Points(g, assets.haloMat));

    const benchCount = Math.min(18, Math.floor(n / 2));
    if (benchCount > 0) {
      const woodInst = new THREE.InstancedMesh(assets.woodGeo, assets.woodMat, benchCount);
      const metalInst = new THREE.InstancedMesh(assets.metalGeo, assets.metalMat, benchCount);
      woodInst.castShadow = true;
      metalInst.castShadow = true;
      for (let i = 0; i < benchCount; i++) {
        const idx = i * 2;
        dummy.position.set(lamps[idx * 3] + 1.2, lamps[idx * 3 + 1], lamps[idx * 3 + 2] + 0.8);
        dummy.rotation.set(0, (i * 1.57) % (Math.PI * 2), 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        woodInst.setMatrixAt(i, dummy.matrix);
        metalInst.setMatrixAt(i, dummy.matrix);
      }
      woodInst.instanceMatrix.needsUpdate = true;
      metalInst.instanceMatrix.needsUpdate = true;
      group.add(woodInst, metalInst);
    }

    const stopCount = n >= 8 ? 2 : n >= 4 ? 1 : 0;
    if (stopCount > 0) {
      const frameInst = new THREE.InstancedMesh(assets.shelterFrameGeo, assets.metalMat, stopCount);
      const glassInst = new THREE.InstancedMesh(assets.shelterGlassGeo, assets.shelterGlassMat, stopCount);
      frameInst.castShadow = true;
      for (let i = 0; i < stopCount; i++) {
        const idx = Math.min(n - 1, Math.floor((i + 0.4) * (n / stopCount)));
        const nextIdx = Math.min(n - 1, idx + 1);
        const dx = lamps[nextIdx * 3] - lamps[idx * 3];
        const dz = lamps[nextIdx * 3 + 2] - lamps[idx * 3 + 2];
        const yaw = Math.hypot(dx, dz) > 0.5 ? Math.atan2(dx, dz) : 0;
        dummy.position.set(lamps[idx * 3] + 1.6, lamps[idx * 3 + 1], lamps[idx * 3 + 2] + 1.6);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        frameInst.setMatrixAt(i, dummy.matrix);
        glassInst.setMatrixAt(i, dummy.matrix);
      }
      frameInst.instanceMatrix.needsUpdate = true;
      glassInst.instanceMatrix.needsUpdate = true;
      group.add(frameInst, glassInst);
    }
  }

  // 2. Live 2-phase cycling traffic lights (EW + NS poles at each OSM junction!) + crosswalk signs
  if (junctions && junctions.length >= 3) {
    const n = Math.min(8, junctions.length / 3);
    const bodyInst = new THREE.InstancedMesh(assets.tlBodyGeo, assets.metalMat, n * 2);
    const ewR = new THREE.InstancedMesh(assets.tlRedGeo, assets.ewMats.red, n);
    const ewY = new THREE.InstancedMesh(assets.tlYellowGeo, assets.ewMats.yellow, n);
    const ewG = new THREE.InstancedMesh(assets.tlGreenGeo, assets.ewMats.green, n);
    const nsR = new THREE.InstancedMesh(assets.tlRedGeo, assets.nsMats.red, n);
    const nsY = new THREE.InstancedMesh(assets.tlYellowGeo, assets.nsMats.yellow, n);
    const nsG = new THREE.InstancedMesh(assets.tlGreenGeo, assets.nsMats.green, n);
    const sPoleInst = new THREE.InstancedMesh(assets.signPoleGeo, assets.metalMat, n);
    const sPlateInst = new THREE.InstancedMesh(assets.signPlateGeo, assets.crosswalkSignMat, n);
    bodyInst.castShadow = true;
    sPoleInst.castShadow = true;

    for (let i = 0; i < n; i++) {
      const jx = junctions[i * 3], jy = junctions[i * 3 + 1], jz = junctions[i * 3 + 2];

      // Pole A: East-West traffic light (lenses face +-X -> rotation.y = PI/2)
      dummy.position.set(jx + 5.2, jy, jz + 5.2);
      dummy.rotation.set(0, Math.PI * 0.5, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bodyInst.setMatrixAt(i * 2, dummy.matrix);
      ewR.setMatrixAt(i, dummy.matrix);
      ewY.setMatrixAt(i, dummy.matrix);
      ewG.setMatrixAt(i, dummy.matrix);

      // Pole B: North-South traffic light (lenses face +-Z -> rotation.y = 0)
      dummy.position.set(jx - 5.2, jy, jz - 5.2);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      bodyInst.setMatrixAt(i * 2 + 1, dummy.matrix);
      nsR.setMatrixAt(i, dummy.matrix);
      nsY.setMatrixAt(i, dummy.matrix);
      nsG.setMatrixAt(i, dummy.matrix);

      // Pedestrian crosswalk sign on opposite corner
      dummy.position.set(jx - 5.4, jy, jz + 5.0);
      dummy.rotation.set(0, Math.PI * 0.25, 0);
      dummy.updateMatrix();
      sPoleInst.setMatrixAt(i, dummy.matrix);
      sPlateInst.setMatrixAt(i, dummy.matrix);
    }
    [bodyInst, ewR, ewY, ewG, nsR, nsY, nsG, sPoleInst, sPlateInst].forEach(inst => {
      inst.instanceMatrix.needsUpdate = true;
    });
    group.add(bodyInst, ewR, ewY, ewG, nsR, nsY, nsG, sPoleInst, sPlateInst);
  }

  // 3. Real Krasnodar blue street-name sign on the first junction or lamp
  if (names && names.length && signAtlas) {
    const streetLabel = names[0].toUpperCase().slice(0, 24);
    let sx = 0, sy = 0, sz = 0, hasAnchor = false;
    if (junctions && junctions.length >= 3) {
      sx = junctions[0] + 5.2; sy = junctions[1]; sz = junctions[2] + 5.2; hasAnchor = true;
    } else if (lamps && lamps.length >= 3) {
      sx = lamps[0]; sy = lamps[1]; sz = lamps[2]; hasAnchor = true;
    }
    if (hasAnchor) {
      const [u0, v0, u1, v1] = signAtlas.acquire(streetLabel, 'КРАСНОДАР', 'street_sign', [27, 74, 122]);
      signAtlas.flush();
      const pw = 2.4, ph = 0.62;
      const g = new THREE.PlaneGeometry(pw, ph);
      const uv = g.attributes.uv;
      uv.setXY(0, u0, v0);
      uv.setXY(1, u1, v0);
      uv.setXY(2, u0, v1);
      uv.setXY(3, u1, v1);
      const front = new THREE.Mesh(g, signAtlas.material);
      front.position.set(sx, sy + 3.55, sz + 0.14);
      group.add(front);
    }
  }

  return group.children.length ? group : null;
}
