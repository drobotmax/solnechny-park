import * as THREE from './vendor/three-bundle.js';

function makeBoulevardTileTexture() {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#8b8378';
  ctx.fillRect(0, 0, s, s);

  const cols = 8, rows = 16;
  const cw = s / cols, rh = s / rows;
  const shades = ['#9b9387', '#8e867a', '#a69d90', '#847d72', '#958d81'];
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * cw + off;
      const y = r * rh;
      ctx.fillStyle = shades[(r * 7 + col * 3 + 100) % shades.length];
      ctx.fillRect(x + 2, y + 2, cw - 4, rh - 4);
      ctx.strokeStyle = 'rgba(34, 30, 26, 0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, cw - 2, rh - 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

function makeLightPoolTexture() {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(s / 2, s / 2, 4, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(255, 212, 138, 0.42)');
  g.addColorStop(0.5, 'rgba(255, 192, 108, 0.16)');
  g.addColorStop(1, 'rgba(255, 180, 90, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Alexandrovsky Boulevard: full 28m-wide paved cobblestone sidewalk spanning
 * flush between both Krasnaya carriageways, granite curbs, bordered lawn
 * islands, warm boulevard lantern pools, circular granite plaza, sculpted
 * Triumphal Arch with vaulted archway & 4 fountains.
 */
export function buildBoulevardAndArch(scene, wallPBR, pavePBR, fountains = []) {
  const axAngle = -0.23;
  const blvd = new THREE.Group();
  blvd.rotation.y = axAngle;

  // 1. Full-width 28m cobblestone sidewalk spanning flush between east & west carriageways
  const promLen = 700;
  const promW = 28.0;
  const promGeo = new THREE.PlaneGeometry(promW, promLen, 1, 1);
  promGeo.rotateX(-Math.PI / 2);
  const uvAttr = promGeo.attributes.uv;
  for (let i = 0; i < uvAttr.count; i++) {
    uvAttr.setXY(i, uvAttr.getX(i) * (promW / 2.6), uvAttr.getY(i) * (promLen / 2.6));
  }
  const tileTex = makeBoulevardTileTexture();
  const paveMat = new THREE.MeshStandardMaterial({
    map: tileTex,
    normalMap: pavePBR.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: pavePBR.roughnessMap,
    roughness: 0.34,
    metalness: 0.08,
    color: 0xc2b8aa,
  });
  const promenade = new THREE.Mesh(promGeo, paveMat);
  promenade.position.set(0.2, 0.048, 0);
  blvd.add(promenade);

  const graniteMat = new THREE.MeshStandardMaterial({
    map: wallPBR.map,
    normalMap: wallPBR.normalMap,
    normalScale: new THREE.Vector2(0.5, 0.5),
    color: 0xb0a89d,
    roughness: 0.42,
    metalness: 0.10,
  });
  const lightStoneMat = new THREE.MeshStandardMaterial({
    map: wallPBR.map, normalMap: wallPBR.normalMap, color: 0xd6cab8, roughness: 0.44, metalness: 0.06,
  });

  // Raised granite road-edge curbs flush against both carriageways
  [-13.8, 14.2].forEach(x => {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, promLen), graniteMat);
    curb.position.set(x, 0.09, 0);
    blvd.add(curb);
  });

  // Geometric light-stone promenade runner & inner border bands
  [-6.8, 6.8].forEach(x => {
    const band = new THREE.Mesh(new THREE.PlaneGeometry(0.65, promLen), lightStoneMat);
    band.rotation.x = -Math.PI / 2;
    band.position.set(x, 0.054, 0);
    blvd.add(band);
  });
  const centerStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, promLen),
    new THREE.MeshStandardMaterial({
      map: tileTex, normalMap: pavePBR.normalMap, color: 0xd6cbb8, roughness: 0.36, metalness: 0.08,
    })
  );
  centerStrip.rotation.x = -Math.PI / 2;
  centerStrip.position.set(0, 0.053, 0);
  blvd.add(centerStrip);

  // Bordered lawn / flowerbed islands along the tree rows (lat = +-10.2m) + warm lantern light pools
  const lawnMat = new THREE.MeshStandardMaterial({ color: 0x1a321e, roughness: 0.92 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x20262e, metalness: 0.80, roughness: 0.28 });
  const globeMat = new THREE.MeshBasicMaterial({ color: 0xffe6b0 });
  const poolMat = new THREE.MeshBasicMaterial({
    map: makeLightPoolTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const poolGeo = new THREE.PlaneGeometry(11.5, 11.5);
  poolGeo.rotateX(-Math.PI / 2);

  for (let s = -312; s <= 312; s += 24) {
    if (Math.abs(s) < 22) continue;
    // Segmented granite-bordered lawn islands for trees
    [-10.2, 10.2].forEach(x => {
      const border = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.20, 16.5), graniteMat);
      border.position.set(x, 0.10, s);
      blvd.add(border);
      const grass = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, 16.1), lawnMat);
      grass.position.set(x, 0.11, s);
      blvd.add(grass);
    });
    // Classical Krasnodar boulevard pedestrian lanterns + warm light pools on the tiles
    [-6.6, 6.6].forEach(x => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.10, 4.2, 7), ironMat);
      post.position.set(x, 2.1, s); blvd.add(post);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.06, 0.06), ironMat);
      arm.position.set(x, 4.15, s); blvd.add(arm);
      [-0.45, 0.45].forEach(dx => {
        const g = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), globeMat);
        g.position.set(x + dx, 4.32, s); blvd.add(g);
      });
      const pool = new THREE.Mesh(poolGeo, poolMat);
      pool.position.set(x, 0.058, s);
      blvd.add(pool);
    });
  }

  // 2. Circular granite plaza (radius 14.8m) tying the Triumphal Arch and 4 fountains together
  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(14.8, 15.1, 0.12, 48), graniteMat);
  plaza.position.y = 0.065;
  blvd.add(plaza);
  const innerRing = new THREE.Mesh(
    new THREE.RingGeometry(11.4, 12.2, 48),
    new THREE.MeshStandardMaterial({ color: 0xe2d5c0, roughness: 0.42 })
  );
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.y = 0.132;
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

  [-4.4, 4.4].forEach(x => {
    const step1 = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.35, 3.8), graniteMat);
    step1.position.set(x, 0.28, 0); archGroup.add(step1);
    const step2 = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.85, 3.45), stoneMat);
    step2.position.set(x, 0.88, 0); archGroup.add(step2);
  });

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

  [-1.46, 1.46].forEach(z => {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(2.82, 0.16, 10, 28, Math.PI), stoneMat);
    rim.position.set(0, 4.6, z);
    archGroup.add(rim);
  });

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

  const frieze = new THREE.Mesh(new THREE.BoxGeometry(12.3, 0.55, 3.3), stoneMat);
  frieze.position.set(0, 8.95, 0); archGroup.add(frieze);
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(12.9, 0.38, 3.7), stoneMat);
  cornice.position.set(0, 9.42, 0); archGroup.add(cornice);

  [-4.6, 4.6].forEach(x => {
    const tur = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.65, 1.45), stoneMat);
    tur.position.set(x, 10.4, 0); archGroup.add(tur);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.12, 1.35, 4), roofGreenMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.set(x, 11.9, 0); archGroup.add(roof);
    const fin = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), goldMat);
    fin.position.set(x, 12.65, 0); archGroup.add(fin);
  });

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
    fg.position.set(fx, 0.12, fz);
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
