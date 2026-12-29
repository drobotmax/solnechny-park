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
 * Add batched LOD0 street micro-details for a CityTile v3 using pre-validated sidewalk positions
 * (zero benches, bus stops, lamps or traffic lights on road asphalt!):
 */
export function buildTileStreetDetails({ lamps, benches, stops, signals, names, isSafeWorld }, assets, signAtlas) {
  const group = new THREE.Group();
  const dummy = new THREE.Object3D();
  const safe = (x, z) => (!isSafeWorld || isSafeWorld(x, z));

  // 1. Streetlight halos (1 Points call, strictly filtered!)
  if (lamps && lamps.length >= 3) {
    const valid = [];
    for (let i = 0; i < lamps.length; i += 3) {
      if (safe(lamps[i], lamps[i + 2])) valid.push(lamps[i], lamps[i + 1] + 6.70, lamps[i + 2]);
    }
    if (valid.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(valid), 3));
      group.add(new THREE.Points(g, assets.haloMat));
    }
  }

  // 2. Sidewalk benches & trash bins (strictly off road asphalt & oriented facing roadway!)
  if (benches && benches.length >= 4) {
    const valid = [];
    for (let i = 0; i < benches.length; i += 4) {
      if (safe(benches[i], benches[i + 2])) valid.push([benches[i], benches[i + 1], benches[i + 2], benches[i + 3]]);
    }
    if (valid.length) {
      const woodInst = new THREE.InstancedMesh(assets.woodGeo, assets.woodMat, valid.length);
      const metalInst = new THREE.InstancedMesh(assets.metalGeo, assets.metalMat, valid.length);
      woodInst.castShadow = true;
      metalInst.castShadow = true;
      for (let i = 0; i < valid.length; i++) {
        const [bx, by, bz, yaw] = valid[i];
        dummy.position.set(bx, by, bz);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        woodInst.setMatrixAt(i, dummy.matrix);
        metalInst.setMatrixAt(i, dummy.matrix);
      }
      woodInst.instanceMatrix.needsUpdate = true;
      metalInst.instanceMatrix.needsUpdate = true;
      group.add(woodInst, metalInst);
    }
  }

  // 3. Glass-and-steel Krasnodar transit stops (3-point road-cleared on outer sidewalks!)
  if (stops && stops.length >= 4) {
    const valid = [];
    for (let i = 0; i < stops.length; i += 4) {
      if (safe(stops[i], stops[i + 2])) valid.push([stops[i], stops[i + 1], stops[i + 2], stops[i + 3]]);
    }
    if (valid.length) {
      const frameInst = new THREE.InstancedMesh(assets.shelterFrameGeo, assets.metalMat, valid.length);
      const glassInst = new THREE.InstancedMesh(assets.shelterGlassGeo, assets.shelterGlassMat, valid.length);
      frameInst.castShadow = true;
      for (let i = 0; i < valid.length; i++) {
        const [sx, sy, sz, yaw] = valid[i];
        dummy.position.set(sx, sy, sz);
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

  // 4. Live 2-phase cycling traffic lights strictly on verified outer curb corners!
  if (signals && signals.length >= 5) {
    const ewPts = [], nsPts = [];
    for (let i = 0; i < signals.length; i += 5) {
      const sx = signals[i], sy = signals[i + 1], sz = signals[i + 2], yaw = signals[i + 3], ph = signals[i + 4];
      if (!safe(sx, sz)) continue;
      if (ph === 0) ewPts.push([sx, sy, sz, yaw]);
      else nsPts.push([sx, sy, sz, yaw]);
    }
    const allSig = [...ewPts, ...nsPts];
    if (allSig.length) {
      const bodyInst = new THREE.InstancedMesh(assets.tlBodyGeo, assets.metalMat, allSig.length);
      bodyInst.castShadow = true;
      for (let i = 0; i < allSig.length; i++) {
        const [sx, sy, sz, yaw] = allSig[i];
        dummy.position.set(sx, sy, sz);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bodyInst.setMatrixAt(i, dummy.matrix);
      }
      bodyInst.instanceMatrix.needsUpdate = true;
      group.add(bodyInst);

      const addPhaseLenses = (pts, mats) => {
        if (!pts.length) return;
        const rI = new THREE.InstancedMesh(assets.tlRedGeo, mats.red, pts.length);
        const yI = new THREE.InstancedMesh(assets.tlYellowGeo, mats.yellow, pts.length);
        const gI = new THREE.InstancedMesh(assets.tlGreenGeo, mats.green, pts.length);
        for (let i = 0; i < pts.length; i++) {
          const [sx, sy, sz, yaw] = pts[i];
          dummy.position.set(sx, sy, sz);
          dummy.rotation.set(0, yaw, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          rI.setMatrixAt(i, dummy.matrix);
          yI.setMatrixAt(i, dummy.matrix);
          gI.setMatrixAt(i, dummy.matrix);
        }
        rI.instanceMatrix.needsUpdate = true;
        yI.instanceMatrix.needsUpdate = true;
        gI.instanceMatrix.needsUpdate = true;
        group.add(rI, yI, gI);
      };
      addPhaseLenses(ewPts, assets.ewMats);
      addPhaseLenses(nsPts, assets.nsMats);
    }

    // Blue street-name plaque mounted neatly on the first valid signal pole
    if (names && names.length && signAtlas && allSig.length) {
      const [sx, sy, sz] = allSig[0];
      const streetLabel = names[0].toUpperCase().slice(0, 24);
      const [u0, v0, u1, v1] = signAtlas.acquire(streetLabel, 'КРАСНОДАР', 'street_sign', [27, 74, 122]);
      signAtlas.flush();
      const g = new THREE.PlaneGeometry(2.4, 0.62);
      const uv = g.attributes.uv;
      uv.setXY(0, u0, v0); uv.setXY(1, u1, v0); uv.setXY(2, u0, v1); uv.setXY(3, u1, v1);
      const front = new THREE.Mesh(g, signAtlas.material);
      front.position.set(sx, sy + 3.55, sz + 0.14);
      group.add(front);
    }
  }

  return group.children.length ? group : null;
}
