import * as THREE from './vendor/three-bundle.js';
import { mergeGeometries } from './vendor/three-bundle.js';
import { makeGlowTexture } from './atmosphere.js';

export function createStreetDetailAssets() {
  // Bench geometry (wood slats + metal frame)
  const seat = new THREE.BoxGeometry(1.75, 0.08, 0.48);
  seat.translate(0, 0.48, 0);
  const back = new THREE.BoxGeometry(1.75, 0.36, 0.07);
  back.translate(0, 0.72, -0.22);
  const woodGeo = mergeGeometries([seat, back], false);

  const legL = new THREE.BoxGeometry(0.08, 0.48, 0.44); legL.translate(-0.76, 0.24, 0);
  const legR = new THREE.BoxGeometry(0.08, 0.48, 0.44); legR.translate(0.76, 0.24, 0);
  const bin = new THREE.CylinderGeometry(0.18, 0.15, 0.62, 7); bin.translate(1.18, 0.31, 0);
  const metalGeo = mergeGeometries([legL, legR, bin], false);

  // Traffic light template (pole + signal box)
  const tlPole = new THREE.CylinderGeometry(0.07, 0.10, 5.2, 6); tlPole.translate(0, 2.6, 0);
  const tlHead = new THREE.BoxGeometry(0.36, 0.98, 0.32); tlHead.translate(0, 4.95, 0);
  const tlBodyGeo = mergeGeometries([tlPole, tlHead], false);
  const tlLensGeo = new THREE.SphereGeometry(0.11, 6, 6); tlLensGeo.translate(0, 5.18, 0.17);

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x704c2e, roughness: 0.78 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x252c36, roughness: 0.48, metalness: 0.62 });
  const tlLensMat = new THREE.MeshBasicMaterial({ color: 0x22e874 });

  const haloMat = new THREE.PointsMaterial({
    map: makeGlowTexture('rgba(255, 224, 152, 0.72)', 'rgba(255, 168, 72, 0.18)'),
    size: 4.2,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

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
    tlLensGeo,
    woodMat,
    metalMat,
    tlLensMat,
    haloMat,
    sharedGeos: new Set([woodGeo, metalGeo, tlBodyGeo, tlLensGeo]),
    setTimeMode,
  };
}

/**
 * Add batched LOD0 street micro-details for a CityTile v3:
 * - Warm night/sunset lamp halos (1 Points draw call)
 * - Instanced traffic lights at OSM road junctions
 * - Instanced benches & trash bins along main avenues
 * - Blue Krasnodar street-name plaques using the shared DynamicSignAtlas
 */
export function buildTileStreetDetails({ lamps, junctions, names }, assets, signAtlas) {
  const group = new THREE.Group();
  const dummy = new THREE.Object3D();

  // 1. Streetlight halos (1 Points call)
  if (lamps && lamps.length >= 3) {
    const n = lamps.length / 3;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3]     = lamps[i * 3];
      pos[i * 3 + 1] = lamps[i * 3 + 1] + 6.85;
      pos[i * 3 + 2] = lamps[i * 3 + 2];
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    group.add(new THREE.Points(g, assets.haloMat));

    // 2. Benches + trash bins beside every 2nd streetlamp
    const benchCount = Math.min(18, Math.floor(n / 2));
    if (benchCount > 0) {
      const woodInst = new THREE.InstancedMesh(assets.woodGeo, assets.woodMat, benchCount);
      const metalInst = new THREE.InstancedMesh(assets.metalGeo, assets.metalMat, benchCount);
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
      group.add(woodInst);
      group.add(metalInst);
    }
  }

  // 3. Traffic lights at OSM road junctions
  if (junctions && junctions.length >= 3) {
    const n = Math.min(8, junctions.length / 3);
    const bodyInst = new THREE.InstancedMesh(assets.tlBodyGeo, assets.metalMat, n);
    const lensInst = new THREE.InstancedMesh(assets.tlLensGeo, assets.tlLensMat, n);
    for (let i = 0; i < n; i++) {
      dummy.position.set(junctions[i * 3] + 4.4, junctions[i * 3 + 1], junctions[i * 3 + 2] + 4.4);
      dummy.rotation.set(0, (i * Math.PI) * 0.5, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bodyInst.setMatrixAt(i, dummy.matrix);
      lensInst.setMatrixAt(i, dummy.matrix);
    }
    bodyInst.instanceMatrix.needsUpdate = true;
    lensInst.instanceMatrix.needsUpdate = true;
    group.add(bodyInst);
    group.add(lensInst);
  }

  // 4. Real Krasnodar blue street-name sign on the first junction or lamp
  if (names && names.length && signAtlas) {
    const streetLabel = names[0].toUpperCase().slice(0, 24);
    let sx = 0, sy = 0, sz = 0, hasAnchor = false;
    if (junctions && junctions.length >= 3) {
      sx = junctions[0] + 4.4; sy = junctions[1]; sz = junctions[2] + 4.4; hasAnchor = true;
    } else if (lamps && lamps.length >= 3) {
      sx = lamps[0]; sy = lamps[1]; sz = lamps[2]; hasAnchor = true;
    }
    if (hasAnchor) {
      const [u0, v0, u1, v1] = signAtlas.acquire(streetLabel, 'КРАСНОДАР', 'street_sign', [27, 74, 122]);
      signAtlas.flush();
      const pw = 2.4, ph = 0.62;
      const g = new THREE.PlaneGeometry(pw, ph);
      const uv = g.attributes.uv;
      // flipY=false canvas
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
