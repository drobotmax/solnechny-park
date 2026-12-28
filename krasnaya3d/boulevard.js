import * as THREE from './vendor/three-bundle.js';

/**
 * Alexandrovsky Boulevard: continuous 16m PBR cobblestone promenade,
 * granite curbs, 14.5m circular granite plaza uniting the sculpted
 * Triumphal Arch (with real vaulted archway & columns) and 4 corner fountains.
 */
export function buildBoulevardAndArch(scene, wallPBR, pavePBR, fountains = []) {
  const axAngle = -0.23;
  const blvd = new THREE.Group();
  blvd.rotation.y = axAngle;

  // 1. Continuous 16m-wide PBR cobblestone promenade along Krasnaya axis
  const promLen = 700;
  const promW = 16.0;
  const promGeo = new THREE.PlaneGeometry(promW, promLen, 1, 1);
  promGeo.rotateX(-Math.PI / 2);
  const uvAttr = promGeo.attributes.uv;
  for (let i = 0; i < uvAttr.count; i++) {
    uvAttr.setXY(i, uvAttr.getX(i) * (promW / 3.2), uvAttr.getY(i) * (promLen / 3.2));
  }
  const paveMat = new THREE.MeshStandardMaterial({
    map: pavePBR.map,
    normalMap: pavePBR.normalMap,
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughnessMap: pavePBR.roughnessMap,
    roughness: 0.36,
    metalness: 0.08,
    color: 0x8e867c,
  });
  const promenade = new THREE.Mesh(promGeo, paveMat);
  promenade.position.y = 0.044;
  blvd.add(promenade);

  // Raised granite curbs flanking the promenade + warm decorative center granite runner
  const graniteMat = new THREE.MeshStandardMaterial({
    map: wallPBR.map,
    normalMap: wallPBR.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    color: 0x9c968d,
    roughness: 0.44,
    metalness: 0.10,
  });
  [-8.2, 8.2].forEach(x => {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.15, promLen), graniteMat);
    curb.position.set(x, 0.075, 0);
    blvd.add(curb);
  });
  // Central light-stone inlay strip down the promenade
  const centerStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, promLen),
    new THREE.MeshStandardMaterial({
      map: pavePBR.map, normalMap: pavePBR.normalMap, color: 0xb6aa98, roughness: 0.40, metalness: 0.08,
    })
  );
  centerStrip.rotation.x = -Math.PI / 2;
  centerStrip.position.y = 0.049;
  blvd.add(centerStrip);

  // 2. Circular granite plaza (radius 14.5m) tying the Triumphal Arch and 4 fountains together
  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(14.5, 14.8, 0.12, 48), graniteMat);
  plaza.position.y = 0.06;
  blvd.add(plaza);
  const innerRing = new THREE.Mesh(
    new THREE.RingGeometry(11.4, 12.1, 48),
    new THREE.MeshStandardMaterial({ color: 0xd8cbb6, roughness: 0.45 })
  );
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.y = 0.126;
  blvd.add(innerRing);

  // 3. Sculpted Neo-Russian Alexandrovskaya Triumphal Arch with real semicircular vaulted archway
  const archGroup = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    map: wallPBR.map, normalMap: wallPBR.normalMap, normalScale: new THREE.Vector2(0.45, 0.45),
    color: 0xf0e4d0, roughness: 0.48, metalness: 0.04,
  });
  const brickMat = new THREE.MeshStandardMaterial({
    map: wallPBR.map, normalMap: wallPBR.normalMap, normalScale: new THREE.Vector2(0.85, 0.85),
    color: 0xa63428, roughness: 0.56, metalness: 0.04,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xffd268, emissive: new THREE.Color(0xffa828), emissiveIntensity: 0.65,
    metalness: 0.88, roughness: 0.18,
  });
  const roofGreenMat = new THREE.MeshStandardMaterial({ color: 0x264b3c, roughness: 0.42, metalness: 0.25 });

  // Stepped granite foundation podium under both piers (keeping center passage open!)
  [-4.4, 4.4].forEach(x => {
    const step1 = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.35, 3.8), graniteMat);
    step1.position.set(x, 0.28, 0); archGroup.add(step1);
    const step2 = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.85, 3.45), stoneMat);
    step2.position.set(x, 0.88, 0); archGroup.add(step2);
  });

  // Main red-brick body with REAL semicircular archway cutout (ExtrudeGeometry)
  const archShape = new THREE.Shape();
  archShape.moveTo(-5.85, 1.3);
  archShape.lineTo(-5.85, 8.8);
  archShape.lineTo(5.85, 8.8);
  archShape.lineTo(5.85, 1.3);
  archShape.lineTo(2.75, 1.3);
  archShape.lineTo(2.75, 4.6);
  archShape.absarc(0, 4.6, 2.75, 0, Math.PI, false);
  archShape.lineTo(-2.75, 1.3);
  archShape.closePath();

  const extrudeGeo = new THREE.ExtrudeGeometry(archShape, {
    depth: 2.8, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 2, curveSegments: 24,
  });
  extrudeGeo.translate(0, 0, -1.4);
  archGroup.add(new THREE.Mesh(extrudeGeo, brickMat));

  // White stone archivolts (molded rim framing the semicircular arch on both front & back)
  [-1.46, 1.46].forEach(z => {
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(2.82, 0.16, 10, 28, Math.PI),
      stoneMat
    );
    rim.position.set(0, 4.6, z);
    archGroup.add(rim);
  });

  // 4 pairs of cylindrical classical columns with plinths & capitals flanking the archway
  for (const x of [-5.2, -3.45, 3.45, 5.2]) {
    for (const z of [-1.52, 1.52]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 6.2, 14), stoneMat);
      col.position.set(x, 4.4, z); archGroup.add(col);
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.34, 0.66), stoneMat);
      base.position.set(x, 1.45, z); archGroup.add(base);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.36, 0.68), stoneMat);
      cap.position.set(x, 7.62, z); archGroup.add(cap);
    }
  }

  // Multi-tier entablature & cornice
  const frieze = new THREE.Mesh(new THREE.BoxGeometry(12.3, 0.55, 3.3), stoneMat);
  frieze.position.set(0, 8.95, 0); archGroup.add(frieze);
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(12.9, 0.38, 3.7), stoneMat);
  cornice.position.set(0, 9.42, 0); archGroup.add(cornice);

  // Decorative side turrets with green hipped roofs & golden finials
  [-4.6, 4.6].forEach(x => {
    const tur = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.65, 1.45), stoneMat);
    tur.position.set(x, 10.4, 0); archGroup.add(tur);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.12, 1.35, 4), roofGreenMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.set(x, 11.9, 0); archGroup.add(roof);
    const fin = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), goldMat);
    fin.position.set(x, 12.65, 0); archGroup.add(fin);
  });

  // Central sculpted kokoshnik attic + golden cupola + spire
  const attic = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.7, 2.3), brickMat);
  attic.position.set(0, 10.45, 0); archGroup.add(attic);
  const atticCap = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.32, 2.6), stoneMat);
  atticCap.position.set(0, 11.42, 0); archGroup.add(atticCap);
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.55, 1.1, 20), stoneMat);
  drum.position.set(0, 12.1, 0); archGroup.add(drum);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.55, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.58), goldMat);
  dome.position.set(0, 12.6, 0); archGroup.add(dome);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.16, 2.1, 10), goldMat);
  spire.position.set(0, 15.1, 0); archGroup.add(spire);

  // Warm architectural uplighting inside the vault and on front facade
  const vaultLight = new THREE.PointLight(0xffb452, 46, 36, 1.45);
  vaultLight.position.set(0, 5.2, 0); archGroup.add(vaultLight);
  const frontLight = new THREE.PointLight(0xffc272, 34, 34, 1.5);
  frontLight.position.set(0, 4.0, 5.2); archGroup.add(frontLight);

  blvd.add(archGroup);
  scene.add(blvd);

  // 4. Upgraded 4 corner fountains anchored cleanly onto the granite plaza
  const fountainJets = [];
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x2682b8, emissive: new THREE.Color(0x186694), emissiveIntensity: 0.95, roughness: 0.08, metalness: 0.25,
  });
  for (const [fx, fz] of fountains) {
    const fg = new THREE.Group();
    fg.position.set(fx, 0.11, fz);
    const outerBasin = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.55, 0.58, 24), graniteMat);
    outerBasin.position.y = 0.29; fg.add(outerBasin);
    const coping = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.12, 8, 24), stoneMat);
    coping.rotation.x = Math.PI / 2; coping.position.y = 0.58; fg.add(coping);
    const water = new THREE.Mesh(new THREE.CylinderGeometry(2.12, 2.12, 0.08, 24), waterMat);
    water.position.y = 0.54; fg.add(water);
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.45, 12), stoneMat);
    nozzle.position.y = 0.62; fg.add(nozzle);

    const jetN = 48, jetPos = new Float32Array(jetN * 3);
    const jGeo = new THREE.BufferGeometry();
    jGeo.setAttribute('position', new THREE.BufferAttribute(jetPos, 3));
    const jPts = new THREE.Points(jGeo, new THREE.PointsMaterial({
      color: 0xc8eeff, size: 0.20, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    fg.add(jPts);
    fountainJets.push({ geo: jGeo, n: jetN });
    scene.add(fg);
  }

  return fountainJets;
}
