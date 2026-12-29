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

/** Procedural multi-story classical stone/modernist window facade PBR material for Hero Landmarks */
function makeLandmarkFacadeMat({
  baseHex = '#ddd6c8',
  trimHex = '#f2ece0',
  cols = 6,
  rows = 4,
  arched = false,
  ribbed = false,
  repeatX = 2,
  repeatY = 1,
}) {
  const w = 512, h = 512;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const em = document.createElement('canvas'); em.width = w; em.height = h;
  const ectx = em.getContext('2d');
  const b = document.createElement('canvas'); b.width = w; b.height = h;
  const bctx = b.getContext('2d');

  ctx.fillStyle = baseHex; ctx.fillRect(0, 0, w, h);
  ectx.fillStyle = '#000000'; ectx.fillRect(0, 0, w, h);
  bctx.fillStyle = 'rgb(160,160,160)'; bctx.fillRect(0, 0, w, h);

  // Subtle ashlar stone block joints or Soviet modernist vertical stone flutes
  if (ribbed) {
    for (let x = 0; x < w; x += 16) {
      ctx.fillStyle = 'rgba(20,18,16,0.16)'; ctx.fillRect(x, 0, 5, h);
      ctx.fillStyle = 'rgba(255,252,246,0.18)'; ctx.fillRect(x + 5, 0, 4, h);
      bctx.fillStyle = 'rgb(88,88,88)'; bctx.fillRect(x, 0, 5, h);
      bctx.fillStyle = 'rgb(232,232,232)'; bctx.fillRect(x + 5, 0, 9, h);
    }
  } else {
    for (let y = 0; y < h; y += 24) {
      ctx.fillStyle = 'rgba(22,18,14,0.08)'; ctx.fillRect(0, y, w, 2);
      bctx.fillStyle = 'rgb(122,122,122)'; bctx.fillRect(0, y, w, 2);
    }
    const cw = w / cols, rh = h / rows;
    for (let r = 0; r < rows; r++) {
      const y0 = r * rh;
      // Floor cornice belt
      ctx.fillStyle = trimHex; ctx.fillRect(0, y0, w, 7);
      ctx.fillStyle = 'rgba(18,14,10,0.22)'; ctx.fillRect(0, y0 + 7, w, 5);
      bctx.fillStyle = 'rgb(238,238,238)'; bctx.fillRect(0, y0, w, 7);

      for (let col = 0; col < cols; col++) {
        const x0 = col * cw;
        const px = 14, py = 18;
        const ww = cw - px * 2, wh = rh - py * 2;

        // Stone surround + sill
        ctx.fillStyle = trimHex; ctx.fillRect(x0 + px - 5, y0 + py - 6, ww + 10, wh + 12);
        ctx.fillStyle = 'rgba(18,14,10,0.28)'; ctx.fillRect(x0 + px - 6, y0 + py + wh + 6, ww + 12, 4);
        bctx.fillStyle = 'rgb(236,236,236)'; bctx.fillRect(x0 + px - 5, y0 + py - 6, ww + 10, wh + 12);

        // Recessed glass pane (warm lit or sky-reflective dark)
        const lit = ((r * 7 + col * 3) % 5) !== 0;
        const drawPane = (target, fill) => {
          target.fillStyle = fill;
          if (arched) {
            const rad = ww * 0.5;
            target.beginPath();
            target.arc(x0 + px + rad, y0 + py + rad, rad, Math.PI, 0);
            target.lineTo(x0 + px + ww, y0 + py + wh);
            target.lineTo(x0 + px, y0 + py + wh);
            target.closePath();
            target.fill();
          } else {
            target.fillRect(x0 + px, y0 + py, ww, wh);
          }
        };
        if (lit) {
          const g = ctx.createLinearGradient(0, y0 + py, 0, y0 + py + wh);
          g.addColorStop(0, '#ffe8ba'); g.addColorStop(0.65, '#cfa05e'); g.addColorStop(1, '#5c3f20');
          drawPane(ctx, g);
          drawPane(ectx, '#d69c46');
        } else {
          drawPane(ctx, '#203246');
        }
        drawPane(bctx, 'rgb(30,30,30)');

        // Crisp window mullions
        ctx.fillStyle = trimHex; ectx.fillStyle = '#000000';
        ctx.fillRect(x0 + cw * 0.5 - 2, y0 + py, 4, wh);
        ectx.fillRect(x0 + cw * 0.5 - 2, y0 + py, 4, wh);
        ctx.fillRect(x0 + px, y0 + py + wh * 0.42, ww, 3);
        ectx.fillRect(x0 + px, y0 + py + wh * 0.42, ww, 3);
      }
    }
  }

  const mk = (canvas, srgb) => {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  return new THREE.MeshStandardMaterial({
    map: mk(c, true),
    emissiveMap: mk(em, true),
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.42,
    bumpMap: mk(b, false),
    bumpScale: 0.22,
    roughness: 0.68,
    metalness: 0.06,
    envMapIntensity: 0.26,
  });
}

function makeCinemaPosterTex(title, bg1, bg2) {
  const c = document.createElement('canvas'); c.width = 160; c.height = 240;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 240);
  g.addColorStop(0, bg1); g.addColorStop(1, bg2);
  ctx.fillStyle = g; ctx.fillRect(0, 0, 160, 240);
  ctx.strokeStyle = '#ffe8a8'; ctx.lineWidth = 6; ctx.strokeRect(8, 8, 144, 224);
  ctx.fillStyle = '#fff8e8'; ctx.textAlign = 'center';
  ctx.font = '800 22px -apple-system, sans-serif';
  ctx.fillText(title, 80, 128, 126);
  ctx.font = '600 14px -apple-system, sans-serif';
  ctx.fillStyle = '#ffd57a';
  ctx.fillText('КИНО · СЕГОДНЯ', 80, 198);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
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
  // 5. KUBAN STATE UNIVERSITY (KubSU on Stavropolskaya, 149 - Full Architectural Upgrade)
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-1830.8, -1362.7);
    const ku = new THREE.Group();
    ku.position.set(wx, wy - 0.4, wz);
    ku.rotation.y = 0.28;
    root.add(ku);

    const kuFacadeMat = makeLandmarkFacadeMat({
      baseHex: '#dbd4c6', trimHex: '#f2ece0', cols: 8, rows: 4, repeatX: 2.2, repeatY: 1,
    });
    glowMats.push(kuFacadeMat);

    // Granite plinth & ceremonial entrance steps (sunk -1.6m below datum so sloped Krasnodar terrain never shows gaps)
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(62, 3.4, 30), granite);
    plinth.position.y = 0.1; plinth.castShadow = true; plinth.receiveShadow = true; ku.add(plinth);
    for (let s = 0; s < 4; s++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(27 + s * 1.4, 1.5, 3.6 + s * 1.1), granite);
      step.position.set(0, -0.35 + (3 - s) * 0.36, 16.4 + s * 0.55);
      step.receiveShadow = true; ku.add(step);
    }

    // Main textured 4-story university building + cornice + roof balustrade
    const body = new THREE.Mesh(new THREE.BoxGeometry(60, 16.4, 28), kuFacadeMat);
    body.position.y = 1.6 + 8.2; body.castShadow = true; body.receiveShadow = true; ku.add(body);
    const roofCornice = new THREE.Mesh(new THREE.BoxGeometry(61.4, 0.85, 29.4), limestone);
    roofCornice.position.y = 18.2; ku.add(roofCornice);
    const roofParapet = new THREE.Mesh(new THREE.BoxGeometry(60.6, 0.9, 28.6), creamPlaster);
    roofParapet.position.y = 19.0; ku.add(roofParapet);

    // Illuminated panoramic lobby + dark steel vertical mullions
    const lobby = new THREE.Mesh(new THREE.BoxGeometry(24, 12.2, 1.0), foyerGlassMat);
    lobby.position.set(0, 7.6, 14.1); ku.add(lobby);
    for (let m = -10; m <= 10; m += 2.5) {
      const mul = new THREE.Mesh(new THREE.BoxGeometry(0.16, 12.4, 1.18), darkSteel);
      mul.position.set(m, 7.6, 14.15); ku.add(mul);
    }
    for (const ty of [4.8, 8.6, 12.0]) {
      const trans = new THREE.Mesh(new THREE.BoxGeometry(24.2, 0.18, 1.18), darkSteel);
      trans.position.set(0, ty, 14.15); ku.add(trans);
    }

    // Classical 8-column portico with bases, shafts & sculpted capitals facing Stavropolskaya (+Z)
    for (let i = 0; i < 8; i++) {
      const cx = -12.6 + (i / 7) * 25.2;
      const baseB = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.1, 1.35), granite);
      baseB.position.set(cx, 2.0, 16.4); ku.add(baseB);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.50, 13.8, 12), creamPlaster);
      col.position.set(cx, 9.4, 16.4); col.castShadow = true; ku.add(col);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.65, 1.28), limestone);
      cap.position.set(cx, 16.45, 16.4); ku.add(cap);
    }
    const entablature = new THREE.Mesh(new THREE.BoxGeometry(29.2, 2.6, 5.2), creamPlaster);
    entablature.position.set(0, 17.8, 15.2); entablature.castShadow = true; ku.add(entablature);

    const sign = makeSignMesh('КУБАНСКИЙ ГОСУДАРСТВЕННЫЙ УНИВЕРСИТЕТ', 'КубГУ · СТАВРОПОЛЬСКАЯ, 149', 24.5, 3.1, '#1c3a62', '#fff8e8', '#d8b464', signMats);
    sign.position.set(0, 17.8, 17.88); ku.add(sign);

    // Paved campus plaza + granite fountain + decorative blue spruces (flush with sloped terrain)
    const plaza = new THREE.Mesh(new THREE.CylinderGeometry(14.5, 15.2, 1.4, 32), granite);
    plaza.position.set(0, -0.82, 24.5); plaza.receiveShadow = true; ku.add(plaza);
    const fRim = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 5.1, 1.5, 24), granite);
    fRim.position.set(0, 0.12, 24.5); fRim.castShadow = true; ku.add(fRim);
    const fW = new THREE.Mesh(new THREE.CylinderGeometry(4.1, 4.1, 0.12, 24), waterPoolMat);
    fW.position.set(0, 0.84, 24.5); ku.add(fW);
    addFountainJets(ku, 0, 0.96, 24.5, 42, 2.1);

    const spruceMat = new THREE.MeshStandardMaterial({ color: 0x264c42, roughness: 0.88 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x423124, roughness: 0.92 });
    for (const [sx, sz] of [[-18, 20], [-14, 24], [14, 24], [18, 20]]) {
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 3.0, 6), trunkMat);
      tr.position.set(sx, 0.3, sz); ku.add(tr);
      for (let tier = 0; tier < 4; tier++) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(2.0 - tier * 0.38, 2.1 - tier * 0.2, 7), spruceMat);
        cone.position.set(sx, 2.0 + tier * 1.15, sz); cone.rotation.y = tier * 0.5; cone.castShadow = true; ku.add(cone);
      }
    }
  }

  // =========================================================================
  // 6. BULGARIA CINEMA (Stavropolskaya Soviet Modernism - Full Architectural Upgrade)
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-1327.4, -1200.1);
    const bg = new THREE.Group();
    bg.position.set(wx, wy - 0.4, wz);
    bg.rotation.y = -0.24;
    root.add(bg);

    const bgRibMat = makeLandmarkFacadeMat({
      baseHex: '#dbd2c2', trimHex: '#f0e8d8', ribbed: true, repeatX: 5, repeatY: 1,
    });

    // Stepped granite forecourt & wide entrance staircase
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(38, 1.4, 52), granite);
    plinth.position.set(0, 0.7, 2.0); plinth.receiveShadow = true; bg.add(plinth);

    // Ribbed Soviet-modernist cinema auditorium hall
    const hall = new THREE.Mesh(new THREE.BoxGeometry(34, 13.0, 44), bgRibMat);
    hall.position.y = 7.4; hall.castShadow = true; hall.receiveShadow = true; bg.add(hall);
    const roofBand = new THREE.Mesh(new THREE.BoxGeometry(35.2, 1.0, 45.2), darkSteel);
    roofBand.position.y = 14.1; bg.add(roofBand);

    // Panoramic two-story glowing glass foyer + dark aluminum vertical mullions
    const glassFront = new THREE.Mesh(new THREE.BoxGeometry(30.6, 8.8, 1.2), foyerGlassMat);
    glassFront.position.set(0, 5.6, 22.1); bg.add(glassFront);
    for (let x = -14; x <= 14; x += 2.8) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.16, 9.0, 1.35), darkSteel);
      m.position.set(x, 5.6, 22.15); bg.add(m);
    }
    const midBar = new THREE.Mesh(new THREE.BoxGeometry(30.8, 0.22, 1.38), darkSteel);
    midBar.position.set(0, 5.6, 22.15); bg.add(midBar);

    // Dramatic cantilevered modernist canopy + slim support columns
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(36.8, 1.35, 9.2), creamPlaster);
    canopy.position.set(0, 10.6, 24.4); canopy.castShadow = true; bg.add(canopy);
    for (const sx of [-15.5, -5.2, 5.2, 15.5]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 9.4, 8), darkSteel);
      col.position.set(sx, 5.4, 27.8); col.castShadow = true; bg.add(col);
    }

    // Illuminated Cinema Poster Lightboxes under the canopy!
    const posters = [
      { title: 'ПРЕМЬЕРА', c1: '#8e1c28', c2: '#221018', x: -11.5 },
      { title: 'КРАСНОДАР', c1: '#1a4c78', c2: '#0f2036', x: 0 },
      { title: 'ФЕСТИВАЛЬ', c1: '#7e4e18', c2: '#24180c', x: 11.5 },
    ];
    for (const p of posters) {
      const pTex = makeCinemaPosterTex(p.title, p.c1, p.c2);
      const pMat = new THREE.MeshStandardMaterial({
        map: pTex, emissiveMap: pTex, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.62, roughness: 0.22,
      });
      signMats.push(pMat);
      const box = new THREE.Mesh(new THREE.BoxGeometry(2.4, 3.4, 0.25), darkSteel);
      box.position.set(p.x, 3.6, 23.2); bg.add(box);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 3.1), pMat);
      face.position.set(p.x, 3.6, 23.36); bg.add(face);
    }

    const sign = makeSignMesh('БОЛГАРИЯ', 'КИНОТЕАТР · СТАВРОПОЛЬСКАЯ', 19, 3.2, '#1d2d44', '#ffe8a8', '#e8a848', signMats);
    sign.position.set(0, 12.6, 29.1); bg.add(sign);
  }

  // =========================================================================
  // 7. KRASNODAR-1 RAILWAY STATION (Stalinist Terminal + 32m Clock Spire - Upgraded)
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-5168.8, -1247.8);
    const k1 = new THREE.Group();
    k1.position.set(wx, wy - 0.4, wz);
    k1.rotation.y = 0.52;
    root.add(k1);

    const k1WingMat = makeLandmarkFacadeMat({
      baseHex: '#e4d6ba', trimHex: '#f5efe2', cols: 10, rows: 3, arched: true, repeatX: 3.5, repeatY: 1,
    });
    const k1CenterMat = makeLandmarkFacadeMat({
      baseHex: '#e4d6ba', trimHex: '#f5efe2', cols: 4, rows: 4, arched: true, repeatX: 1.4, repeatY: 1,
    });
    glowMats.push(k1WingMat, k1CenterMat);

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(110, 1.5, 29), granite);
    plinth.position.y = 0.75; plinth.receiveShadow = true; k1.add(plinth);
    const mainWing = new THREE.Mesh(new THREE.BoxGeometry(108, 14.2, 24), k1WingMat);
    mainWing.position.y = 1.4 + 7.1; mainWing.castShadow = true; mainWing.receiveShadow = true; k1.add(mainWing);
    const wingCornice = new THREE.Mesh(new THREE.BoxGeometry(109.6, 0.9, 25.4), limestone);
    wingCornice.position.y = 15.8; k1.add(wingCornice);

    const centerBlock = new THREE.Mesh(new THREE.BoxGeometry(32, 18.2, 28), k1CenterMat);
    centerBlock.position.y = 1.4 + 9.1; centerBlock.castShadow = true; centerBlock.receiveShadow = true; k1.add(centerBlock);

    // Illuminated triple Stalinist entrance arches + limestone pilasters facing Station Square (-Z)
    for (const ax of [-11.5, -3.8, 3.8, 11.5]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(1.2, 17.5, 1.2), limestone);
      pil.position.set(ax, 10.2, -14.2); k1.add(pil);
    }
    for (const ax of [-7.6, 0, 7.6]) {
      const arch = new THREE.Mesh(new THREE.BoxGeometry(5.2, 10.0, 1.0), foyerGlassMat);
      arch.position.set(ax, 6.2, -14.1); k1.add(arch);
    }

    // Central clock tower + golden spire (33m tall!)
    const tower = new THREE.Mesh(new THREE.BoxGeometry(10.8, 10.2, 10.8), creamPlaster);
    tower.position.y = 19.6 + 5.1; tower.castShadow = true; k1.add(tower);
    const towerCap = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.8, 11.8), limestone);
    towerCap.position.y = 29.8; k1.add(towerCap);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(2.6, 9.5, 8), goldMat);
    spire.position.y = 30.2 + 4.75; k1.add(spire);

    const clockTex = makeClockFaceTex();
    const clockMat = new THREE.MeshStandardMaterial({
      map: clockTex, emissiveMap: clockTex, emissive: new THREE.Color(0xfff2cc), emissiveIntensity: 0.65, roughness: 0.25,
    });
    signMats.push(clockMat);
    const clockFace = new THREE.Mesh(new THREE.CircleGeometry(2.9, 24), clockMat);
    clockFace.position.set(0, 24.8, -5.52);
    clockFace.rotation.y = Math.PI;
    k1.add(clockFace);

    const sign = makeSignMesh('КРАСНОДАР-1', 'ЖЕЛЕЗНОДОРОЖНЫЙ ВОКЗАЛ', 22.5, 3.6, '#1f3452', '#fff8e2', '#e2bc62', signMats);
    sign.position.set(0, 17.6, -14.4);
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
