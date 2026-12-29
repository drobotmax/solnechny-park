import * as THREE from './vendor/three-bundle.js';
import { PARK_TO_WORLD_Z } from './elevation.js';

function makeLandmarkSignTex(title, sub, bgHex = '#1b3556', fgHex = '#fff6e0', borderHex = '#e6c278') {
  const w = 512, h = 112;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, w - 10, h - 10);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = fgHex;
  const sz = title.length > 22 ? 26 : title.length > 14 ? 34 : 44;
  ctx.font = `800 ${sz}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  ctx.fillText(title, w * 0.5, sub ? h * 0.42 : h * 0.52, w - 36);
  if (sub) {
    ctx.font = '600 18px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = 'rgba(255,244,218,0.86)';
    ctx.fillText(sub, w * 0.5, h * 0.78, w - 42);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeClockFaceTex() {
  const s = 128;
  const c = document.createElement('canvas'); c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff5dc';
  ctx.beginPath(); ctx.arc(64, 64, 60, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#c89b3c'; ctx.lineWidth = 6; ctx.stroke();
  ctx.strokeStyle = '#1c222a'; ctx.lineWidth = 4;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(64 + Math.cos(a) * 44, 64 + Math.sin(a) * 44);
    ctx.lineTo(64 + Math.cos(a) * 53, 64 + Math.sin(a) * 53);
    ctx.stroke();
  }
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(64, 64); ctx.lineTo(64, 28); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(64, 64); ctx.lineTo(90, 56); ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSignMesh(title, sub, w, h, bgHex, fgHex, borderHex, signMats) {
  const tex = makeLandmarkSignTex(title, sub, bgHex, fgHex, borderHex);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    emissiveMap: tex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.55,
    roughness: 0.30,
  });
  signMats.push(mat);
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
}

/**
 * Build all 7 iconic sculptural PBR Hero Landmarks of Krasnodar on their exact OSM coordinates:
 * 1. FC Krasnodar Stadium + Park Galitskogo Amphitheatre & Mirror Art Object
 * 2. Japanese Garden (Torii Gate + 5 cedar pavilions + arched red bridge & koi pond)
 * 3. Krasnodar Drama Theatre + Teatralnaya Square musical fountain
 * 4. St. Catherine Cathedral (5 golden domes)
 * 5. Kuban State University (KubSU) + campus fountain
 * 6. Bulgaria Cinema (Soviet modernist glass pavilion)
 * 7. Krasnodar-1 Railway Station (Stalinist terminal + 32m clock spire)
 */
export function buildKrasnodarLandmarks(parent, elevation, wallPBR) {
  const root = new THREE.Group();
  parent.add(root);

  const yAt = (px, pz) => (elevation ? elevation.heightPark(px, pz) : 0);
  const toWorld = (px, pz) => [px, yAt(px, pz), pz + PARK_TO_WORLD_Z];

  const signMats = [];
  const glowMats = [];
  const fountainJets = [];

  // Shared architectural PBR materials
  const travertine = new THREE.MeshStandardMaterial({
    color: 0xe0d5c0, normalMap: wallPBR?.normalMap || null, normalScale: new THREE.Vector2(0.4, 0.4),
    roughness: 0.72, metalness: 0.04, envMapIntensity: 0.25,
  });
  const travertineDark = new THREE.MeshStandardMaterial({
    color: 0xb0a48e, roughness: 0.80, metalness: 0.04, envMapIntensity: 0.20,
  });
  const limestone = new THREE.MeshStandardMaterial({
    color: 0xded8cc, roughness: 0.74, metalness: 0.04, envMapIntensity: 0.22,
  });
  const granite = new THREE.MeshStandardMaterial({
    color: 0x727478, roughness: 0.64, metalness: 0.08,
  });
  const redBrick = new THREE.MeshStandardMaterial({
    color: 0x9b4234, normalMap: wallPBR?.normalMap || null, normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.82, metalness: 0.04,
  });
  const creamPlaster = new THREE.MeshStandardMaterial({
    color: 0xe6dac2, roughness: 0.76, metalness: 0.04,
  });
  const darkSteel = new THREE.MeshStandardMaterial({
    color: 0x262d36, roughness: 0.42, metalness: 0.68,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe8b944, roughness: 0.18, metalness: 0.92, envMapIntensity: 1.1,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd8e0e8, roughness: 0.05, metalness: 0.98, envMapIntensity: 1.35,
  });
  const cedarMat = new THREE.MeshStandardMaterial({ color: 0x7c4b2c, roughness: 0.78 });
  const vermilionMat = new THREE.MeshStandardMaterial({ color: 0xc22b22, roughness: 0.52 });
  const pagodaRoofMat = new THREE.MeshStandardMaterial({ color: 0x2d343d, roughness: 0.62, metalness: 0.22 });
  const foyerGlassMat = new THREE.MeshStandardMaterial({
    color: 0xffe4b4, emissive: new THREE.Color(0xffbd64), emissiveIntensity: 0.55,
    roughness: 0.14, metalness: 0.28, envMapIntensity: 0.65,
  });
  const shojiMat = new THREE.MeshStandardMaterial({
    color: 0xfff0d4, emissive: new THREE.Color(0xffc978), emissiveIntensity: 0.60, roughness: 0.55,
  });
  const stadiumGlowMat = new THREE.MeshStandardMaterial({
    color: 0x3ad870, emissive: new THREE.Color(0x28c860), emissiveIntensity: 0.85, roughness: 0.35,
  });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xeaf0f6, emissive: new THREE.Color(0xffdfa8), emissiveIntensity: 0.22,
    roughness: 0.36, metalness: 0.12, side: THREE.DoubleSide,
  });
  const waterPoolMat = new THREE.MeshStandardMaterial({
    color: 0x1d6c92, emissive: new THREE.Color(0x144e6c), emissiveIntensity: 0.35, roughness: 0.10, metalness: 0.25,
  });
  glowMats.push(foyerGlassMat, shojiMat, stadiumGlowMat, canopyMat);

  function addFountainJets(parentGroup, x, y, z, count = 44, spread = 2.6) {
    const jGeo = new THREE.BufferGeometry();
    jGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    const pts = new THREE.Points(jGeo, new THREE.PointsMaterial({
      color: 0xd4f2ff, size: 0.28, transparent: true, opacity: 0.82,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    pts.position.set(x, y, z);
    parentGroup.add(pts);
    fountainJets.push({ geo: jGeo, n: count, spread });
  }

  // =========================================================================
  // 1. FC KRASNODAR STADIUM (22m Italian Travertine Colosseum) & PARK GALITSKOGO
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-1973.1, -4102.2);
    const st = new THREE.Group();
    st.position.set(wx, wy - 0.6, wz);
    st.rotation.y = 0.08;
    root.add(st);

    const rx = 94, rz = 122;
    const scaleZ = rz / rx;

    // Stepped elliptical travertine podium & concourse rings
    const podium = new THREE.Mesh(new THREE.CylinderGeometry(rx + 6, rx + 9, 2.2, 64), granite);
    podium.scale.set(1, 1, scaleZ);
    podium.position.y = 1.1;
    st.add(podium);

    // Dark recessed inner bronze bowl wall (creates true colonnade depth behind pillars!)
    const innerBowl = new THREE.Mesh(new THREE.CylinderGeometry(rx - 3.5, rx - 3.5, 22.0, 64, 1, true), darkSteel);
    innerBowl.scale.set(1, 1, scaleZ);
    innerBowl.position.y = 13.0;
    st.add(innerBowl);

    // Glowing inner stadium light band (visible between colonnade arches at dusk/night)
    const lightBand = new THREE.Mesh(new THREE.CylinderGeometry(rx - 4.2, rx - 4.2, 18.0, 64, 1, true), foyerGlassMat);
    lightBand.scale.set(1, 1, scaleZ);
    lightBand.position.y = 13.0;
    st.add(lightBand);

    // 3 horizontal travertine cornice rings dividing the 3 classical tiers
    for (const ty of [2.5, 9.6, 16.6, 23.6]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(rx, 1.35, 10, 72), travertine);
      ring.rotation.x = Math.PI / 2;
      ring.scale.set(1, scaleZ, 1);
      ring.position.y = ty;
      st.add(ring);
    }

    // 72 sculpted travertine pilasters x 3 tiers = 216 columns in 1 InstancedMesh draw call!
    const colCount = 72;
    const pilGeo = new THREE.BoxGeometry(2.1, 21.6, 2.8);
    const pilInst = new THREE.InstancedMesh(pilGeo, travertine, colCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < colCount; i++) {
      const a = (i / colCount) * Math.PI * 2;
      const px = Math.cos(a) * rx;
      const pz = Math.sin(a) * rz;
      dummy.position.set(px, 13.0, pz);
      dummy.rotation.set(0, -a, 0);
      dummy.updateMatrix();
      pilInst.setMatrixAt(i, dummy.matrix);
    }
    pilInst.instanceMatrix.needsUpdate = true;
    st.add(pilInst);

    // Cantilevered white stadium roof canopy ring + emerald pitch glow
    const roof = new THREE.Mesh(new THREE.RingGeometry(rx * 0.56, rx + 3.0, 64), canopyMat);
    roof.rotation.x = -Math.PI / 2;
    roof.scale.set(1, scaleZ, 1);
    roof.position.y = 24.4;
    st.add(roof);

    const pitch = new THREE.Mesh(new THREE.PlaneGeometry(74, 110), stadiumGlowMat);
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.y = 3.2;
    st.add(pitch);

    // Illuminated FC KRASNODAR signboard facing the Park Galitskogo promenade (East)
    const sign = makeSignMesh('СТАДИОН «КРАСНОДАР»', 'ПАРК ГАЛИЦКОГО', 26, 5.4, '#1b4a30', '#fff8e8', '#d4b464', signMats);
    sign.position.set(rx + 2.2, 13.5, 18);
    sign.rotation.y = Math.PI * 0.5;
    st.add(sign);

    // Park Galitskogo Amphitheatre & Chrome Mirror Art Object near promenade (-1858, -3996)
    const [ax, ay, az] = toWorld(-1858.0, -3996.0);
    const amp = new THREE.Group();
    amp.position.set(ax, ay, az);
    root.add(amp);

    for (let tier = 0; tier < 5; tier++) {
      const rT = 13 + tier * 2.6;
      const stepArc = new THREE.Mesh(
        new THREE.CylinderGeometry(rT, rT + 0.5, 0.85, 28, 1, false, -0.4, Math.PI * 1.25),
        tier % 2 === 0 ? travertine : travertineDark
      );
      stepArc.position.y = 0.42 + tier * 0.85;
      amp.add(stepArc);
    }
    // Iconic reflective chrome sphere art sculpture tucked to the side of the Amphitheatre
    const orb = new THREE.Mesh(new THREE.SphereGeometry(2.2, 20, 16), chromeMat);
    orb.position.set(24, 2.2, -26);
    amp.add(orb);
  }

  // =========================================================================
  // 2. JAPANESE GARDEN (Torii Gate + 5 Cedar Pavilions + Koi Pond & Red Bridge)
  // =========================================================================
  {
    const [tx, ty, tz] = toWorld(-1414.0, -4026.0);
    const torii = new THREE.Group();
    torii.position.set(tx, ty, tz);
    torii.rotation.y = 1.48;
    root.add(torii);

    // Classic Vermilion Torii Gate
    [-2.4, 2.4].forEach(sx => {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.30, 6.4, 12), vermilionMat);
      p.position.set(sx, 3.2, 0); torii.add(p);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.7, 12), darkSteel);
      base.position.set(sx, 0.35, 0); torii.add(base);
    });
    const kasagi = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.48, 0.65), pagodaRoofMat);
    kasagi.position.set(0, 6.45, 0); torii.add(kasagi);
    const shimaki = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.36, 0.52), vermilionMat);
    shimaki.position.set(0, 6.08, 0); torii.add(shimaki);
    const nuki = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.34, 0.36), vermilionMat);
    nuki.position.set(0, 5.05, 0); torii.add(nuki);
    const plaque = makeSignMesh('ЯПОНСКИЙ САД', 'КРАСНОДАР', 1.4, 0.9, '#1b2028', '#f4d482', '#d2a854', signMats);
    plaque.position.set(0, 5.55, 0.24); torii.add(plaque);

    // 5 Real Japanese Garden Pavilions on exact OSM coordinates
    const pavilions = [
      { px: -1441.6, pz: -4051.7, w: 22, d: 18, h: 6.8, yaw: 0.05, tiers: 2 },   // Ryotei
      { px: -1381.4, pz: -4083.0, w: 18, d: 11, h: 5.4, yaw: 0.14, tiers: 1 },   // Kissaten
      { px: -1245.9, pz: -4124.3, w: 12, d: 9,  h: 4.8, yaw: -0.04, tiers: 2 },  // Tea House
      { px: -1212.5, pz: -4059.6, w: 20, d: 15, h: 6.5, yaw: 0.95, tiers: 2 },   // Noh Theatre
      { px: -1260.1, pz: -4002.9, w: 20, d: 16, h: 5.8, yaw: -0.71, tiers: 1 },  // Kominka
    ];
    for (const pv of pavilions) {
      const [px, py, pz] = toWorld(pv.px, pv.pz);
      const pg = new THREE.Group();
      pg.position.set(px, py - 0.3, pz);
      pg.rotation.y = pv.yaw;
      root.add(pg);

      const plinth = new THREE.Mesh(new THREE.BoxGeometry(pv.w + 1.4, 0.9, pv.d + 1.4), granite);
      plinth.position.y = 0.45; pg.add(plinth);
      const core = new THREE.Mesh(new THREE.BoxGeometry(pv.w, pv.h, pv.d), shojiMat);
      core.position.y = 0.9 + pv.h * 0.5; pg.add(core);
      // Cedar corner timber columns
      for (const sx of [-pv.w * 0.5, 0, pv.w * 0.5]) {
        for (const sz of [-pv.d * 0.5, pv.d * 0.5]) {
          const col = new THREE.Mesh(new THREE.BoxGeometry(0.38, pv.h + 0.3, 0.38), cedarMat);
          col.position.set(sx, 0.9 + pv.h * 0.5, sz); pg.add(col);
        }
      }
      // Overhanging sweeping pagoda roof(s)
      const roof1 = new THREE.Mesh(new THREE.ConeGeometry(Math.max(pv.w, pv.d) * 0.82, 2.8, 4), pagodaRoofMat);
      roof1.rotation.y = Math.PI * 0.25;
      roof1.scale.set(pv.w / Math.max(pv.w, pv.d), 1, pv.d / Math.max(pv.w, pv.d));
      roof1.position.y = 0.9 + pv.h + 1.3;
      pg.add(roof1);
      if (pv.tiers === 2) {
        const upper = new THREE.Mesh(new THREE.BoxGeometry(pv.w * 0.56, 2.4, pv.d * 0.56), shojiMat);
        upper.position.y = 0.9 + pv.h + 2.4; pg.add(upper);
        const roof2 = new THREE.Mesh(new THREE.ConeGeometry(Math.max(pv.w, pv.d) * 0.54, 2.2, 4), pagodaRoofMat);
        roof2.rotation.y = Math.PI * 0.25;
        roof2.position.y = 0.9 + pv.h + 4.4;
        pg.add(roof2);
      }
    }

    // Koi pond + arched crimson bridge near Kissaten/Ryotei
    const [bx, by, bz] = toWorld(-1395.0, -4055.0);
    const pond = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 0.14, 28), waterPoolMat);
    pond.position.set(bx, by + 0.06, bz);
    root.add(pond);
    const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.32, 2.6), vermilionMat);
    bridgeDeck.position.set(bx, by + 1.15, bz);
    root.add(bridgeDeck);
  }

  // =========================================================================
  // 3. KRASNODAR DRAMA THEATRE & TEATRALNAYA SQUARE FOUNTAIN
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-6069.0, -3073.8);
    const dt = new THREE.Group();
    dt.position.set(wx, wy - 0.5, wz);
    dt.rotation.y = -0.24;
    root.add(dt);

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(92, 1.8, 66), granite);
    plinth.position.y = 0.9; dt.add(plinth);

    // Main theatre volume + elevated stage fly-tower
    const hall = new THREE.Mesh(new THREE.BoxGeometry(84, 16.5, 58), limestone);
    hall.position.y = 1.8 + 8.25; dt.add(hall);
    const flyTower = new THREE.Mesh(new THREE.BoxGeometry(36, 9.0, 28), limestone);
    flyTower.position.set(10, 1.8 + 16.5 + 4.5, 0); dt.add(flyTower);

    // Warm glowing glass foyer facing West (toward Teatralnaya Square)
    const foyer = new THREE.Mesh(new THREE.BoxGeometry(1.2, 12.5, 52), foyerGlassMat);
    foyer.position.set(-42.1, 8.2, 0); dt.add(foyer);

    // 13 monumental white vertical colonnade pylons across the western facade
    for (let i = 0; i < 13; i++) {
      const pz = -26.5 + (i / 12) * 53.0;
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(2.2, 17.0, 1.15), limestone);
      pylon.position.set(-44.0, 10.2, pz);
      dt.add(pylon);
    }
    // Deep overhanging roof slab
    const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(90, 1.6, 63), limestone);
    roofSlab.position.set(-1.5, 19.0, 0); dt.add(roofSlab);

    const sign = makeSignMesh('ТЕАТР ДРАМЫ', 'ТЕАТРАЛЬНАЯ ПЛОЩАДЬ', 22, 3.6, '#203248', '#fff4d6', '#e0ba68', signMats);
    sign.position.set(-46.8, 19.6, 0);
    sign.rotation.y = -Math.PI * 0.5;
    dt.add(sign);

    // Famous flat illuminated fountain on Teatralnaya Square (-6155, -3098)
    const [fx, fy, fz] = toWorld(-6155.0, -3098.0);
    const fBase = new THREE.Mesh(new THREE.BoxGeometry(28, 0.22, 22), granite);
    fBase.position.set(fx, fy + 0.11, fz); root.add(fBase);
    const fWater = new THREE.Mesh(new THREE.BoxGeometry(25, 0.26, 19), waterPoolMat);
    fWater.position.set(fx, fy + 0.13, fz); root.add(fWater);
    addFountainJets(root, fx, fy + 0.3, fz, 64, 8.5);
  }

  // =========================================================================
  // 4. ST. CATHERINE CATHEDRAL (5 Gleaming Golden Domes)
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-6268.0, -1463.2);
    const cat = new THREE.Group();
    cat.position.set(wx, wy - 0.5, wz);
    cat.rotation.y = -0.22;
    root.add(cat);

    const base = new THREE.Mesh(new THREE.BoxGeometry(44, 15.0, 34), redBrick);
    base.position.y = 7.5; cat.add(base);
    const transept = new THREE.Mesh(new THREE.BoxGeometry(24, 17.5, 42), redBrick);
    transept.position.y = 8.75; cat.add(transept);
    const trimBand = new THREE.Mesh(new THREE.BoxGeometry(45, 0.9, 35), limestone);
    trimBand.position.y = 15.2; cat.add(trimBand);

    // Classical white limestone pilasters & tall arched windows around the brick cathedral facades
    for (const side of [-1, 1]) {
      for (let i = -3; i <= 3; i++) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.9, 14.8, 0.9), limestone);
        pil.position.set(i * 6.5, 7.4, side * 17.2); cat.add(pil);
        if (i < 3) {
          const winFrame = new THREE.Mesh(new THREE.BoxGeometry(2.6, 7.2, 0.5), limestone);
          winFrame.position.set(i * 6.5 + 3.25, 8.6, side * 17.15); cat.add(winFrame);
          const winGlass = new THREE.Mesh(new THREE.BoxGeometry(1.8, 6.2, 0.6), foyerGlassMat);
          winGlass.position.set(i * 6.5 + 3.25, 8.6, side * 17.2); cat.add(winGlass);
        }
      }
      for (let i = -2; i <= 2; i++) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.9, 14.8, 0.9), limestone);
        pil.position.set(side * 22.2, 7.4, i * 7.2); cat.add(pil);
        if (i < 2) {
          const winFrame = new THREE.Mesh(new THREE.BoxGeometry(0.5, 7.2, 2.6), limestone);
          winFrame.position.set(side * 22.15, 8.6, i * 7.2 + 3.6); cat.add(winFrame);
          const winGlass = new THREE.Mesh(new THREE.BoxGeometry(0.6, 6.2, 1.8), foyerGlassMat);
          winGlass.position.set(side * 22.2, 8.6, i * 7.2 + 3.6); cat.add(winGlass);
        }
      }
    }

    // Central + 4 corner drums with golden domes and crosses
    const domes = [
      { x: 0, z: 0, r: 6.2, h: 11.0, y: 17.5 },
      { x: -13, z: -10, r: 3.4, h: 7.0, y: 15.0 },
      { x: 13, z: -10, r: 3.4, h: 7.0, y: 15.0 },
      { x: -13, z: 10, r: 3.4, h: 7.0, y: 15.0 },
      { x: 13, z: 10, r: 3.4, h: 7.0, y: 15.0 },
    ];
    for (const d of domes) {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(d.r, d.r * 1.05, d.h, 18), limestone);
      drum.position.set(d.x, d.y + d.h * 0.5, d.z); cat.add(drum);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(d.r * 1.06, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.65), goldMat);
      dome.position.set(d.x, d.y + d.h + d.r * 0.35, d.z); cat.add(dome);
      const crossV = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.6, 6), goldMat);
      crossV.position.set(d.x, d.y + d.h + d.r * 1.35 + 1.4, d.z); cat.add(crossV);
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.22, 0.22), goldMat);
      crossH.position.set(d.x, d.y + d.h + d.r * 1.35 + 2.0, d.z); cat.add(crossH);
    }
  }

  // =========================================================================
  // 5. KUBAN STATE UNIVERSITY (KubSU on Stavropolskaya)
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-1830.8, -1362.7);
    const ku = new THREE.Group();
    ku.position.set(wx, wy - 0.5, wz);
    ku.rotation.y = 0.28;
    root.add(ku);

    const body = new THREE.Mesh(new THREE.BoxGeometry(60, 17.0, 28), limestone);
    body.position.y = 8.5; ku.add(body);
    const lobby = new THREE.Mesh(new THREE.BoxGeometry(24, 12.0, 1.0), foyerGlassMat);
    lobby.position.set(0, 6.5, 14.1); ku.add(lobby);

    // Classical 8-column front portico facing Stavropolskaya (+Z)
    for (let i = 0; i < 8; i++) {
      const cx = -12 + (i / 7) * 24;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 15.0, 10), creamPlaster);
      col.position.set(cx, 8.2, 16.2); ku.add(col);
    }
    const pediment = new THREE.Mesh(new THREE.BoxGeometry(28, 2.2, 4.5), creamPlaster);
    pediment.position.set(0, 16.5, 15.0); ku.add(pediment);

    const sign = makeSignMesh('КУБАНСКИЙ ГОСУДАРСТВЕННЫЙ УНИВЕРСИТЕТ', 'КубГУ · СТАВРОПОЛЬСКАЯ, 149', 24, 3.2, '#1c3a62', '#fff8e8', '#d8b464', signMats);
    sign.position.set(0, 16.6, 17.35); ku.add(sign);

    // Campus fountain in front of KubSU
    const fRim = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.6, 0.7, 20), granite);
    fRim.position.set(0, 0.4, 24.0); ku.add(fRim);
    const fW = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 3.8, 0.1, 20), waterPoolMat);
    fW.position.set(0, 0.72, 24.0); ku.add(fW);
    addFountainJets(ku, 0, 0.85, 24.0, 32, 1.8);
  }

  // =========================================================================
  // 6. BULGARIA CINEMA (Stavropolskaya Soviet Modernism)
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-1327.4, -1200.1);
    const bg = new THREE.Group();
    bg.position.set(wx, wy - 0.5, wz);
    bg.rotation.y = -0.24;
    root.add(bg);

    const hall = new THREE.Mesh(new THREE.BoxGeometry(34, 13.0, 44), limestone);
    hall.position.y = 6.5; bg.add(hall);
    const glassFront = new THREE.Mesh(new THREE.BoxGeometry(30, 8.5, 1.2), foyerGlassMat);
    glassFront.position.set(0, 4.8, 22.1); bg.add(glassFront);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(36, 1.4, 8.5), creamPlaster);
    canopy.position.set(0, 10.6, 24.2); bg.add(canopy);
    const sign = makeSignMesh('БОЛГАРИЯ', 'КИНОТЕАТР · СТАВРОПОЛЬСКАЯ', 18, 3.2, '#1d2d44', '#ffe8a8', '#e8a848', signMats);
    sign.position.set(0, 12.6, 26.8); bg.add(sign);
  }

  // =========================================================================
  // 7. KRASNODAR-1 RAILWAY STATION (Stalinist Terminal + 32m Clock Spire)
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-5168.8, -1247.8);
    const k1 = new THREE.Group();
    k1.position.set(wx, wy - 0.5, wz);
    k1.rotation.y = 0.52;
    root.add(k1);

    const mainWing = new THREE.Mesh(new THREE.BoxGeometry(108, 14.5, 24), creamPlaster);
    mainWing.position.y = 7.25; k1.add(mainWing);
    const centerBlock = new THREE.Mesh(new THREE.BoxGeometry(32, 18.5, 28), creamPlaster);
    centerBlock.position.y = 9.25; k1.add(centerBlock);

    // Illuminated triple entrance arches facing Station Square (-Z)
    for (const ax of [-7.5, 0, 7.5]) {
      const arch = new THREE.Mesh(new THREE.BoxGeometry(5.2, 9.5, 1.0), foyerGlassMat);
      arch.position.set(ax, 4.9, -14.1); k1.add(arch);
    }

    // Central clock tower + golden spire (32m tall!)
    const tower = new THREE.Mesh(new THREE.BoxGeometry(10.5, 10.0, 10.5), creamPlaster);
    tower.position.y = 18.5 + 5.0; k1.add(tower);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(2.6, 9.5, 8), goldMat);
    spire.position.y = 28.5 + 4.75; k1.add(spire);

    const clockTex = makeClockFaceTex();
    const clockMat = new THREE.MeshStandardMaterial({
      map: clockTex, emissiveMap: clockTex, emissive: new THREE.Color(0xfff2cc), emissiveIntensity: 0.65, roughness: 0.25,
    });
    signMats.push(clockMat);
    const clockFace = new THREE.Mesh(new THREE.CircleGeometry(2.8, 24), clockMat);
    clockFace.position.set(0, 23.8, -5.35);
    clockFace.rotation.y = Math.PI;
    k1.add(clockFace);

    const sign = makeSignMesh('КРАСНОДАР-1', 'ЖЕЛЕЗНОДОРОЖНЫЙ ВОКЗАЛ', 22, 3.6, '#1f3452', '#fff8e2', '#e2bc62', signMats);
    sign.position.set(0, 16.5, -14.2);
    sign.rotation.y = Math.PI;
    k1.add(sign);
  }

  function setTimeMode(mode) {
    const sEm = mode === 'day' ? 0.14 : mode === 'sunset' ? 0.55 : 0.92;
    const gEm = mode === 'day' ? 0.10 : mode === 'sunset' ? 0.48 : 0.85;
    for (const m of signMats) m.emissiveIntensity = sEm;
    for (const m of glowMats) m.emissiveIntensity = gEm;
    stadiumGlowMat.emissiveIntensity = mode === 'day' ? 0.20 : mode === 'sunset' ? 0.65 : 1.05;
    travertine.color.setHex(mode === 'night' ? 0x8e8678 : 0xe0d5c0);
    limestone.color.setHex(mode === 'night' ? 0x7e8088 : 0xded8cc);
    creamPlaster.color.setHex(mode === 'night' ? 0x848078 : 0xe6dac2);
  }

  return { root, fountainJets, setTimeMode };
}
