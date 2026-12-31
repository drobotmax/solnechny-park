import * as THREE from './vendor/three-bundle.js';
import { PARK_TO_WORLD_Z, KRASNAYA_PARK_X, KRASNAYA_PARK_Z } from './elevation.js?v=221';
import { createRealisticBlueSpruce } from './foliage-assets.js?v=221';
import { createShimmerWaterMaterial, registerEternalFlame } from './living-fx.js?v=221';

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
  const musicalFountainJets = [];
  const galitskyOrbs = [];
  let musicalFountainLight = null;
  let seaLighthouseBeam = null;
  const seaShips = [];
  const cableCars = [];
  let currentMode = 'day';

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
  const waterPoolMat = createShimmerWaterMaterial(0x90dcf0, 5, 0.90);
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

    // Iconic Animated Musical LED Dancing Fountain on Teatralnaya Square center (-6190, -3102, +31.4m off roads)!
    const [fx, fy, fz] = toWorld(-6190.0, -3102.0);
    const mf = new THREE.Group();
    mf.position.set(fx, fy + 0.08, fz);
    root.add(mf);

    const fountainPad = new THREE.Mesh(
      new THREE.CylinderGeometry(13.5, 14.0, 0.22, 32),
      new THREE.MeshStandardMaterial({ color: 0x263448, roughness: 0.28, metalness: 0.25 })
    );
    fountainPad.position.y = 0.05;
    mf.add(fountainPad);

    const jetGeo = new THREE.CylinderGeometry(0.10, 0.21, 1.0, 10, 1, true);
    jetGeo.translate(0, 0.5, 0);
    const baseLedGeo = new THREE.RingGeometry(0.28, 0.65, 12);
    baseLedGeo.rotateX(-Math.PI * 0.5);
    const mfPalette = [0x24e8ff, 0xff3ea8, 0xffc838, 0x28ff9c, 0x7c5cff];

    for (let gx = -2; gx <= 2; gx++) {
      for (let gz = -2; gz <= 2; gz++) {
        const px = gx * 4.2, pz = gz * 4.2;
        const radial = Math.hypot(gx, gz);
        const colHex = mfPalette[Math.abs(gx + gz) % mfPalette.length];
        const jMat = new THREE.MeshBasicMaterial({
          color: colHex, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false,
        });
        const jet = new THREE.Mesh(jetGeo, jMat);
        jet.position.set(px, 0.16, pz);
        mf.add(jet);

        const ledMat = new THREE.MeshBasicMaterial({ color: colHex, transparent: true, opacity: 0.9 });
        const led = new THREE.Mesh(baseLedGeo, ledMat);
        led.position.set(px, 0.18, pz);
        mf.add(led);

        musicalFountainJets.push({
          jet, jMat, ledMat, radial, isCenter: gx === 0 && gz === 0,
          phase: radial * 0.85 + (gx - gz) * 0.35,
        });
      }
    }
    const mfLight = new THREE.PointLight(0x38d8ff, 4.5, 36, 1.6);
    mfLight.position.set(0, 6.5, 0);
    mf.add(mfLight);
    musicalFountainLight = mfLight;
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
  // 5. KUBAN STATE UNIVERSITY (KubSU on Stavropolskaya, 149 - Photo-Matched to ref_kubsu_2.jpg!)
  //    Iconic Soviet-modernist white travertine palace: 14 full-height vertical white stone fins,
  //    4-story cantilevered glass curtain gallery, clean white top frieze with spaced bronze/silver
  //    lettering "КУБАНСКИЙ ГОСУДАРСТВЕННЫЙ УНИВЕРСИТЕТ", checkered student plaza & river-stone planters!
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-1830.8, -1362.7);
    const ku = new THREE.Group();
    ku.position.set(wx, wy - 0.4, wz);
    ku.rotation.y = 0.28;
    root.add(ku);

    const kuWhiteStone = new THREE.MeshStandardMaterial({
      color: 0xeae6de, normalMap: wallPBR?.normalMap || null, normalScale: new THREE.Vector2(0.25, 0.25),
      roughness: 0.66, metalness: 0.04, envMapIntensity: 0.26,
    });
    const kuSideMat = makeLandmarkFacadeMat({
      baseHex: '#e4dfd6', trimHex: '#f5f2ec', cols: 8, rows: 4, repeatX: 2.2, repeatY: 1,
    });
    const kuGlassMat = new THREE.MeshStandardMaterial({
      color: 0x3b586e, emissive: new THREE.Color(0xffcf88), emissiveIntensity: 0.14,
      roughness: 0.14, metalness: 0.34, envMapIntensity: 0.72,
    });
    glowMats.push(kuSideMat, kuGlassMat);

    // Granite base plinth & recessed ground-floor glass lobby (sunk -1.6m for sloped terrain)
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(66, 2.8, 30), granite);
    plinth.position.y = -0.3; plinth.receiveShadow = true; ku.add(plinth);

    const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(62, 4.8, 24), kuSideMat);
    lowerBody.position.set(0, 3.0, -1.2); lowerBody.castShadow = true; ku.add(lowerBody);
    const lobbyGlass = new THREE.Mesh(new THREE.BoxGeometry(56, 4.2, 0.8), kuGlassMat);
    lobbyGlass.position.set(0, 3.1, 10.95); ku.add(lobbyGlass);
    // Dark steel mullions & central university entrance doors on recessed ground lobby (ref_kubsu_2.jpg)
    for (let x = -27; x <= 27; x += 4.5) {
      const lm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 4.4, 0.95), darkSteel);
      lm.position.set(x, 3.1, 11.0); ku.add(lm);
    }
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(9.6, 3.6, 1.15), darkSteel);
    doorFrame.position.set(0, 2.7, 11.05); ku.add(doorFrame);
    const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(8.8, 3.2, 1.22), foyerGlassMat);
    doorGlass.position.set(0, 2.7, 11.08); ku.add(doorGlass);

    // Cantilevered upper 4-story glass-curtain palace volume (ref_kubsu_2.jpg!)
    const upperBody = new THREE.Mesh(new THREE.BoxGeometry(64, 11.8, 28), kuSideMat);
    upperBody.position.set(0, 11.2, 0.2); upperBody.castShadow = true; upperBody.receiveShadow = true; ku.add(upperBody);

    // Panoramic dark-blue daylight glass curtain behind the 14 iconic white stone fins
    const curtainGlass = new THREE.Mesh(new THREE.BoxGeometry(59.6, 10.6, 0.6), kuGlassMat);
    curtainGlass.position.set(0, 11.0, 14.05); ku.add(curtainGlass);

    // Crisp horizontal white spandrel floor ribbons dividing the 4 glass stories (ref_kubsu_2.jpg)
    for (const fy of [5.6, 8.6, 11.6, 14.6]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(64.2, 0.52, 1.35), kuWhiteStone);
      band.position.set(0, fy, 14.35); band.castShadow = true; ku.add(band);
    }
    // Fine vertical white aluminum window mullions between the main stone fins
    for (let x = -28.5; x <= 28.5; x += 1.5) {
      const mul = new THREE.Mesh(new THREE.BoxGeometry(0.10, 10.8, 0.24), kuWhiteStone);
      mul.position.set(x, 11.0, 14.32); ku.add(mul);
    }

    // 14 iconic tall white travertine vertical fins/pilasters (exact signature of KubSU in ref_kubsu_2.jpg!)
    for (let i = 0; i < 14; i++) {
      const fx = -29.25 + i * 4.5;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.72, 11.6, 1.85), kuWhiteStone);
      fin.position.set(fx, 11.1, 14.85); fin.castShadow = true; ku.add(fin);
    }
    // Solid white travertine side wing piers framing the glass facade
    for (const sx of [-31.1, 31.1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(2.6, 16.4, 29.4), kuWhiteStone);
      wing.position.set(sx, 9.2, 0.4); wing.castShadow = true; ku.add(wing);
    }

    // Iconic clean white travertine top frieze with wide-spaced dark lettering (ref_kubsu_2.jpg!)
    const frieze = new THREE.Mesh(new THREE.BoxGeometry(64.8, 3.1, 30.2), kuWhiteStone);
    frieze.position.set(0, 18.2, 0.5); frieze.castShadow = true; ku.add(frieze);

    const kuFriezeTex = (() => {
      const c = document.createElement('canvas'); c.width = 1024; c.height = 128;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#ece8e0';
      ctx.fillRect(0, 0, 1024, 128);
      // Subtle travertine stone seam grid
      ctx.strokeStyle = 'rgba(120,114,104,0.16)';
      ctx.lineWidth = 2;
      for (let x = 0; x < 1024; x += 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 128); ctx.stroke(); }
      ctx.fillStyle = '#3b3935';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '600 30px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      const spaced = 'КУБАНСКИЙ  ГОСУДАРСТВЕННЫЙ  УНИВЕРСИТЕТ'.split('').join(' ');
      ctx.fillText(spaced, 512, 66, 980);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      return t;
    })();
    const friezeFace = new THREE.Mesh(
      new THREE.PlaneGeometry(62.0, 2.85),
      new THREE.MeshStandardMaterial({ map: kuFriezeTex, roughness: 0.64, metalness: 0.06 })
    );
    friezeFace.position.set(0, 18.2, 15.64);
    ku.add(friezeFace);

    // Checkered beige/terracotta paved student plaza + low natural river-stone border walls (ref_kubsu_2.jpg!)
    const plazaTex = (() => {
      const c = document.createElement('canvas'); c.width = 256; c.height = 256;
      const ctx = c.getContext('2d');
      for (let y = 0; y < 256; y += 32) {
        for (let x = 0; x < 256; x += 32) {
          ctx.fillStyle = ((x / 32 + y / 32) % 2 === 0) ? '#cabca6' : '#b29d86';
          ctx.fillRect(x + 1, y + 1, 30, 30);
        }
      }
      const t = new THREE.CanvasTexture(c);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(16, 10);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    })();
    const studentPlaza = new THREE.Mesh(
      new THREE.BoxGeometry(62.0, 1.4, 24.0),
      new THREE.MeshStandardMaterial({ map: plazaTex, roughness: 0.80 })
    );
    studentPlaza.position.set(0, -0.78, 24.5); studentPlaza.receiveShadow = true; ku.add(studentPlaza);

    // Low natural river-stone garden curbs + manicured rose/shrub beds flanking the plaza (ref_kubsu_2.jpg)
    const cobbleMat = new THREE.MeshStandardMaterial({ color: 0x7c7468, roughness: 0.88 });
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x2e5e2e, roughness: 0.86 });
    const roseMat = new THREE.MeshStandardMaterial({ color: 0xd95674, roughness: 0.72 });
    for (const sx of [-21.5, 21.5]) {
      const curbWall = new THREE.Mesh(new THREE.BoxGeometry(15.0, 0.55, 6.2), cobbleMat);
      curbWall.position.set(sx, 0.16, 20.5); ku.add(curbWall);
      const lawn = new THREE.Mesh(new THREE.BoxGeometry(14.0, 0.18, 5.2), bushMat);
      lawn.position.set(sx, 0.44, 20.5); ku.add(lawn);
      for (let b = -4.5; b <= 4.5; b += 3.0) {
        const sh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65, 0), bushMat);
        sh.position.set(sx + b, 0.85, 20.5); ku.add(sh);
        const fl = new THREE.Mesh(new THREE.SphereGeometry(0.24, 6, 5), roseMat);
        fl.position.set(sx + b + 0.3, 1.15, 20.9); ku.add(fl);
      }
    }

    // Iconic granite campus fountain + decorative blue spruces
    const fRim = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 5.1, 1.5, 24), granite);
    fRim.position.set(0, 0.12, 26.5); fRim.castShadow = true; ku.add(fRim);
    const fW = new THREE.Mesh(new THREE.CylinderGeometry(4.1, 4.1, 0.12, 24), waterPoolMat);
    fW.position.set(0, 0.84, 26.5); ku.add(fW);
    addFountainJets(ku, 0, 0.96, 26.5, 42, 2.1);

    // Iconic realistic multi-whorl Krasnodar Blue Spruces flanking the KubSU fountain plaza!
    [[-18, 28, 1.15, 0.4], [-13, 30, 1.02, 1.9], [13, 30, 1.06, 3.1], [18, 28, 1.18, 4.7]].forEach(([sx, sz, sc, ry]) => {
      const sp = createRealisticBlueSpruce(sc, ry);
      sp.position.set(sx, -0.05, sz);
      ku.add(sp);
    });
  }

  // =========================================================================
  // 6. BULGARIA CINEMA (TRUE OSM location: South side of Stavropolskaya, 236A, facing NORTH!)
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-1394.8, -960.4);
    const bg = new THREE.Group();
    bg.position.set(wx, wy - 0.4, wz);
    // Exact OSM entrance normal (0.296, -0.955) -> +Z foyer faces NORTH across Stavropolskaya!
    bg.rotation.y = Math.atan2(0.296, -0.955);
    root.add(bg);

    const bgRibMat = makeLandmarkFacadeMat({
      baseHex: '#dbd2c2', trimHex: '#f0e8d8', ribbed: true, repeatX: 5, repeatY: 1,
    });

    // Stepped granite forecourt & wide entrance staircase (sunk -1.4m for sloped terrain)
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(40, 2.4, 46), granite);
    plinth.position.set(0, 0.2, 1.5); plinth.receiveShadow = true; bg.add(plinth);

    // Ribbed Soviet-modernist cinema auditorium hall
    const hall = new THREE.Mesh(new THREE.BoxGeometry(36, 13.0, 38), bgRibMat);
    hall.position.y = 7.4; hall.castShadow = true; hall.receiveShadow = true; bg.add(hall);
    const roofBand = new THREE.Mesh(new THREE.BoxGeometry(37.2, 1.0, 39.2), darkSteel);
    roofBand.position.y = 14.1; bg.add(roofBand);

    // Panoramic two-story glowing glass foyer + dark aluminum vertical mullions
    const glassFront = new THREE.Mesh(new THREE.BoxGeometry(32.0, 8.8, 1.2), foyerGlassMat);
    glassFront.position.set(0, 5.6, 19.1); bg.add(glassFront);
    for (let x = -14; x <= 14; x += 2.8) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.16, 9.0, 1.35), darkSteel);
      m.position.set(x, 5.6, 19.15); bg.add(m);
    }
    const midBar = new THREE.Mesh(new THREE.BoxGeometry(32.2, 0.22, 1.38), darkSteel);
    midBar.position.set(0, 5.6, 19.15); bg.add(midBar);

    // Dramatic cantilevered modernist canopy + slim support columns
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(38.4, 1.35, 8.6), creamPlaster);
    canopy.position.set(0, 10.6, 21.4); canopy.castShadow = true; bg.add(canopy);
    for (const sx of [-16.2, -5.4, 5.4, 16.2]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 9.4, 8), darkSteel);
      col.position.set(sx, 5.4, 24.6); col.castShadow = true; bg.add(col);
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
      box.position.set(p.x, 3.6, 20.2); bg.add(box);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 3.1), pMat);
      face.position.set(p.x, 3.6, 20.36); bg.add(face);
    }

    const sign = makeSignMesh('БОЛГАРИЯ', 'БОЛЬШЕ, ЧЕМ КИНО · СТАВРОПОЛЬСКАЯ, 236А', 22, 3.4, '#1d2d44', '#ffe8a8', '#e8a848', signMats);
    sign.position.set(0, 12.6, 25.8); bg.add(sign);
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

    // Central white Stalinist clock tower + pillared upper lantern + silver spire & golden star (ref_k1_1.jpg!)
    const tower = new THREE.Mesh(new THREE.BoxGeometry(11.0, 9.6, 11.0), creamPlaster);
    tower.position.y = 19.6 + 4.8; tower.castShadow = true; k1.add(tower);
    const towerCap = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.85, 12.2), limestone);
    towerCap.position.y = 29.4; k1.add(towerCap);
    // Pillared white lantern pavilion crowning the clock block (ref_k1_1.jpg!)
    const lanternCore = new THREE.Mesh(new THREE.BoxGeometry(6.8, 6.2, 6.8), creamPlaster);
    lanternCore.position.y = 32.9; lanternCore.castShadow = true; k1.add(lanternCore);
    for (const [lx, lz] of [[-3.5, -3.5], [3.5, -3.5], [-3.5, 3.5], [3.5, 3.5], [0, -3.6], [0, 3.6], [-3.6, 0], [3.6, 0]]) {
      const lc = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.30, 6.2, 8), limestone);
      lc.position.set(lx, 32.9, lz); k1.add(lc);
    }
    const lanternCap = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.8, 8.0), limestone);
    lanternCap.position.y = 36.2; k1.add(lanternCap);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(1.5, 9.2, 8), new THREE.MeshStandardMaterial({ color: 0xc8d0d8, roughness: 0.28, metalness: 0.82 }));
    spire.position.y = 36.6 + 4.6; k1.add(spire);
    const starWreath = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.16, 8, 16), goldMat);
    starWreath.position.y = 46.2; k1.add(starWreath);
    // Triangular classical pediment over the main arched entrance (ref_k1_1.jpg!)
    const ped = new THREE.Mesh(new THREE.ConeGeometry(9.8, 3.2, 4), creamPlaster);
    ped.rotation.y = Math.PI * 0.25;
    ped.scale.set(1.35, 1.0, 0.35);
    ped.position.set(0, 19.6, -14.2); k1.add(ped);
    // 8 classical Corinthian portico columns flanking the central portal
    for (const cx2 of [-28, -23.5, -19, -14.5, 14.5, 19, 23.5, 28]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 13.8, 10), limestone);
      col.position.set(cx2, 8.6, -12.6); col.castShadow = true; k1.add(col);
    }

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
    sign.position.set(0, 17.6, -15.05);
    sign.rotation.y = Math.PI;
    k1.add(sign);
  }

  // =========================================================================
  // 8. KRASNODAR STATE CIRCUS (Exact circular OSM rotunda at Rashpilevskaya / Severnaya)
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-6228.4, -3706.4);
    const circ = new THREE.Group();
    circ.position.set(wx, wy - 0.4, wz);
    circ.rotation.y = 0.22;
    root.add(circ);

    const podium = new THREE.Mesh(new THREE.CylinderGeometry(31.5, 33.0, 2.8, 32), granite);
    podium.position.y = 0.4; podium.receiveShadow = true; circ.add(podium);

    // Panoramic glazed circular lobby skirt + vertical white structural fins
    const lobby = new THREE.Mesh(new THREE.CylinderGeometry(28.0, 28.4, 7.6, 32), foyerGlassMat);
    lobby.position.y = 5.4; circ.add(lobby);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.65, 11.4, 2.4), limestone);
      fin.position.set(Math.sin(a) * 28.8, 7.2, Math.cos(a) * 28.8);
      fin.rotation.y = a;
      fin.castShadow = true;
      circ.add(fin);
    }

    // Iconic scalloped upper drum + sweeping silver-white circus dome + crimson/gold accent crown
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(30.4, 29.2, 4.6, 32), creamPlaster);
    drum.position.y = 11.4; drum.castShadow = true; circ.add(drum);
    const ringGlow = new THREE.Mesh(new THREE.TorusGeometry(30.5, 0.28, 8, 48), vermilionMat);
    ringGlow.rotation.x = Math.PI * 0.5;
    ringGlow.position.y = 13.7; circ.add(ringGlow);
    const circLedMat = new THREE.MeshBasicMaterial({ color: 0xffc842 });
    const circLed = new THREE.Mesh(new THREE.TorusGeometry(30.7, 0.22, 6, 48), circLedMat);
    circLed.rotation.x = Math.PI * 0.5;
    circLed.position.y = 14.3; circ.add(circLed);
    galitskyOrbs.push({ mesh: circLed, mat: new THREE.MeshStandardMaterial({ color: 0xffffff }), phase: 2.2, baseY: 14.3, ledRing: circLedMat });

    const dome = new THREE.Mesh(new THREE.SphereGeometry(28.8, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.42), canopyMat);
    dome.scale.set(1, 0.46, 1);
    dome.position.y = 12.6; circ.add(dome);
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 6.2, 3.4, 16), darkSteel);
    lantern.position.y = 24.4; circ.add(lantern);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.55, 6.2, 8), goldMat);
    spire.position.y = 29.0; circ.add(spire);

    // Glowing marquee sign facing Severnaya (+Z)
    const sign = makeSignMesh('КРАСНОДАРСКИЙ ЦИРК', 'РАШПИЛЕВСКАЯ, 147', 22.0, 3.6, '#8e1b24', '#fff5d4', '#f0c450', signMats);
    sign.position.set(0, 11.6, 30.8); circ.add(sign);
  }

  // =========================================================================
  // 9. AVRORA CINEMA & AURORA STATUE (Iconic 1967 Krasnodar Modernist Landmark at North Krasnaya)
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-5841.6, -4604.9);
    const av = new THREE.Group();
    av.position.set(wx, wy - 0.4, wz);
    // Face West-Northwest straight toward Krasnaya Street & Avrora Boulevard
    av.rotation.y = -1.79;
    root.add(av);

    const avRibMat = makeLandmarkFacadeMat({
      baseHex: '#e2dcd0', trimHex: '#f4f0e8', ribbed: true, repeatX: 6, repeatY: 1,
    });

    // Stepped granite stylobate
    const base = new THREE.Mesh(new THREE.BoxGeometry(44, 2.8, 56), granite);
    base.position.set(0, 0.4, 0); base.receiveShadow = true; av.add(base);

    // Auditorium hall + panoramic sweeping glazed front wall
    const hall = new THREE.Mesh(new THREE.BoxGeometry(36, 13.5, 42), avRibMat);
    hall.position.set(0, 8.2, -5.0); hall.castShadow = true; hall.receiveShadow = true; av.add(hall);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(34.5, 11.2, 1.4), foyerGlassMat);
    glass.position.set(0, 7.2, 16.2); av.add(glass);
    for (let x = -16; x <= 16; x += 3.2) {
      const mul = new THREE.Mesh(new THREE.BoxGeometry(0.18, 11.5, 1.6), darkSteel);
      mul.position.set(x, 7.2, 16.25); av.add(mul);
    }

    // Iconic dramatic upward-sweeping cantilevered concrete roof wing!
    const visor = new THREE.Mesh(new THREE.BoxGeometry(42.0, 1.8, 22.0), creamPlaster);
    visor.position.set(0, 14.8, 18.0);
    visor.rotation.x = -0.14;
    visor.castShadow = true;
    av.add(visor);
    for (const sx of [-18.5, 18.5]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(1.1, 13.8, 6.5), limestone);
      fin.position.set(sx, 8.0, 21.5); fin.castShadow = true; av.add(fin);
    }

    // Iconic Rooftop Backlit Sign «АВРОРА»
    const sign = makeSignMesh('АВРОРА', 'КИНОТЕАТР · КРАСНАЯ, 169', 22.0, 3.8, '#172e4c', '#fff6dc', '#e8ba58', signMats);
    sign.position.set(0, 18.4, 24.5); av.add(sign);

    // Iconic Statue of Aurora on tall granite pedestal + cascading fountain in front!
    const ped = new THREE.Mesh(new THREE.BoxGeometry(3.8, 5.4, 3.8), granite);
    ped.position.set(0, 3.2, 33.5); ped.castShadow = true; av.add(ped);
    const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x3b584d, roughness: 0.42, metalness: 0.72 });
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.95, 5.8, 10), bronzeMat);
    torso.position.set(0, 8.8, 33.5); torso.castShadow = true; av.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.46, 10, 8), bronzeMat);
    head.position.set(0, 12.1, 33.5); av.add(head);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 2.8, 6), bronzeMat);
    arm.position.set(0.45, 13.1, 33.9); arm.rotation.z = -0.28; av.add(arm);
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), goldMat);
    star.position.set(0.85, 14.7, 34.1); av.add(star);

    const pool = new THREE.Mesh(new THREE.BoxGeometry(16.0, 0.9, 8.5), granite);
    pool.position.set(0, 0.45, 42.5); pool.receiveShadow = true; av.add(pool);
    const water = new THREE.Mesh(new THREE.BoxGeometry(14.8, 0.12, 7.3), waterPoolMat);
    water.position.set(0, 0.92, 42.5); av.add(water);
    const rimLed = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.08, 7.7), new THREE.MeshBasicMaterial({ color: 0x38ecff }));
    rimLed.position.set(0, 0.96, 42.5); av.add(rimLed);
    addFountainJets(av, 0, 1.0, 42.5, 36, 2.4);
  }

  // =========================================================================
  // 10. SHUKHOV HYPERBOLOID WATER TOWER (1935 Steel Lattice Landmark at Golovatogo / Severnaya)
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-6504.0, -3656.0);
    const sh = new THREE.Group();
    sh.position.set(wx, wy - 0.2, wz);
    root.add(sh);

    const basePlinth = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 6.4, 1.6, 18), granite);
    basePlinth.position.y = 0.4; basePlinth.receiveShadow = true; sh.add(basePlinth);

    const steelLattice = new THREE.MeshStandardMaterial({ color: 0x3b444e, roughness: 0.46, metalness: 0.78 });
    // Iconic Shukhov 24-strut double-ruled hyperboloid diagrid (12 CW + 12 CCW)
    const H = 19.5, rBot = 4.9, rTop = 3.1, twist = 1.15;
    for (const dir of [-1, 1]) {
      for (let i = 0; i < 12; i++) {
        const a0 = (i / 12) * Math.PI * 2;
        const a1 = a0 + dir * twist;
        const p0 = new THREE.Vector3(Math.cos(a0) * rBot, 1.1, Math.sin(a0) * rBot);
        const p1 = new THREE.Vector3(Math.cos(a1) * rTop, 1.1 + H, Math.sin(a1) * rTop);
        const len = p0.distanceTo(p1);
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, len, 5), steelLattice);
        strut.position.copy(p0).add(p1).multiplyScalar(0.5);
        strut.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p1.clone().sub(p0).normalize());
        strut.castShadow = true;
        sh.add(strut);
      }
    }
    // Horizontal structural rings + upper riveted water tank + gallery rail
    for (const [ry, rad] of [[4.5, 4.1], [9.0, 3.45], [13.5, 3.15], [17.8, 3.05], [20.6, 3.4]]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.11, 6, 24), steelLattice);
      ring.rotation.x = Math.PI * 0.5;
      ring.position.y = ry; sh.add(ring);
    }
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(3.55, 3.55, 3.4, 20), steelLattice);
    tank.position.y = 22.4; tank.castShadow = true; sh.add(tank);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.9, 1.8, 20), darkSteel);
    roof.position.y = 25.0; sh.add(roof);
    const plaque = makeSignMesh('ШУХОВСКАЯ БАШНЯ', 'ПАМЯТНИК ИНЖЕНЕРИИ · 1935', 7.2, 1.5, '#1d2b3c', '#f8ecd0', '#d4aa54', signMats);
    plaque.position.set(0, 3.2, -5.4);
    plaque.rotation.y = Math.PI;
    sh.add(plaque);
  }

  // =========================================================================
  // 11. TRK GALEREYA KRASNODAR (Modern Glass & Terracotta Mall Atrium + Backlit Marquee!)
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-6446.0, -3616.0);
    const gal = new THREE.Group();
    gal.position.set(wx, wy - 0.3, wz);
    root.add(gal);

    const galFacadeMat = makeLandmarkFacadeMat({
      baseHex: '#25394f', trimHex: '#d8b482', cols: 8, rows: 3, repeatX: 3.0, repeatY: 1,
    });
    glowMats.push(galFacadeMat);

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(86, 2.2, 58), granite);
    plinth.position.y = 0.2; plinth.receiveShadow = true; gal.add(plinth);
    const mallBody = new THREE.Mesh(new THREE.BoxGeometry(84, 14.5, 56), galFacadeMat);
    mallBody.position.y = 1.2 + 7.25; mallBody.castShadow = true; mallBody.receiveShadow = true; gal.add(mallBody);
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(85.8, 1.2, 57.8), creamPlaster);
    cornice.position.y = 16.0; gal.add(cornice);

    // Panoramic curved glowing glass atrium entrance facing Severnaya (-Z)
    const atrium = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 13.8, 24, 1, false, Math.PI * 0.5, Math.PI), foyerGlassMat);
    atrium.position.set(-4, 8.2, -26); gal.add(atrium);
    const atriumCap = new THREE.Mesh(new THREE.CylinderGeometry(17.2, 17.2, 1.1, 24), darkSteel);
    atriumCap.position.set(-4, 15.6, -26); gal.add(atriumCap);

    // Iconic crimson-and-gold rooftop marquee signs facing Severnaya (-Z), Krasnaya (+X), and South (+Z)
    const signNorth = makeSignMesh('ГАЛЕРЕЯ КРАСНОДАР', 'ТОРГОВО-РАЗВЛЕКАТЕЛЬНЫЙ ЦЕНТР', 34.0, 5.2, '#8b2434', '#fff8ec', '#f0c464', signMats);
    signNorth.position.set(-4, 19.2, -29.2);
    signNorth.rotation.y = Math.PI;
    gal.add(signNorth);

    const signEast = makeSignMesh('ГАЛЕРЕЯ КРАСНОДАР', 'ВХОД · КРАСНАЯ / ГОЛОВАТОГО', 28.0, 4.6, '#8b2434', '#fff8ec', '#f0c464', signMats);
    signEast.position.set(42.4, 18.8, 0);
    signEast.rotation.y = Math.PI * 0.5;
    gal.add(signEast);

    const signSouth = makeSignMesh('ГАЛЕРЕЯ КРАСНОДАР', 'КИНО · РЕСТОРАНЫ · ШОПИНГ', 32.0, 4.8, '#8b2434', '#fff8ec', '#f0c464', signMats);
    signSouth.position.set(0, 18.8, 28.6);
    gal.add(signSouth);
  }

  // =========================================================================
  // 12. VISHNYAKOVSKY MARKET PORTICO (Backlit Entrance Archway off Stavropolskaya / Vishnyakovoy)
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-4288.0, -1530.0);
    const vm = new THREE.Group();
    vm.position.set(wx, wy, wz);
    vm.rotation.y = 0;
    root.add(vm);

    const colL = new THREE.Mesh(new THREE.BoxGeometry(1.4, 8.2, 1.4), creamPlaster);
    colL.position.set(-10.5, 4.1, 0); colL.castShadow = true; vm.add(colL);
    const colR = new THREE.Mesh(new THREE.BoxGeometry(1.4, 8.2, 1.4), creamPlaster);
    colR.position.set(10.5, 4.1, 0); colR.castShadow = true; vm.add(colR);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(23.2, 2.2, 2.0), darkSteel);
    beam.position.set(0, 8.6, 0); beam.castShadow = true; vm.add(beam);
    const sign = makeSignMesh('ВИШНЯКОВСКИЙ РЫНОК', 'ТОРГОВЫЙ КВАРТАЛ · СТАВРОПОЛЬСКАЯ', 21.5, 3.4, '#1b4a7a', '#fff6dc', '#f0be50', signMats);
    sign.position.set(0, 9.2, 1.15); vm.add(sign);
    const signBack = makeSignMesh('ВИШНЯКОВСКИЙ РЫНОК', 'ТОРГОВЫЙ КВАРТАЛ · СТАВРОПОЛЬСКАЯ', 21.5, 3.4, '#1b4a7a', '#fff6dc', '#f0be50', signMats);
    signBack.position.set(0, 9.2, -1.15);
    signBack.rotation.y = Math.PI;
    vm.add(signBack);
  }

  // =========================================================================
  // 11. PARK GALITSKY JAPANESE GARDEN TORII GATE & LANTERN ARCH
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-1290.0, -4180.0);
    const tg = new THREE.Group();
    tg.position.set(wx, wy, wz);
    tg.rotation.y = 0.52;
    root.add(tg);

    const vermilion = new THREE.MeshStandardMaterial({ color: 0xc8241c, roughness: 0.34, metalness: 0.08 });
    const ebony = new THREE.MeshStandardMaterial({ color: 0x16181e, roughness: 0.42, metalness: 0.12 });
    const lanternMat = new THREE.MeshStandardMaterial({
      color: 0xffe4a8, emissive: 0xff9830, emissiveIntensity: 0.85, roughness: 0.3,
    });
    glowMats.push(lanternMat);

    for (const sx of [-4.2, 4.2]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.44, 8.6, 12), vermilion);
      col.position.set(sx, 4.3, 0); col.castShadow = true; tg.add(col);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.62, 1.0, 12), ebony);
      base.position.set(sx, 0.5, 0); tg.add(base);
    }
    const lowerBeam = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.62, 0.65), vermilion);
    lowerBeam.position.set(0, 6.7, 0); tg.add(lowerBeam);
    const upperBeam = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.78, 0.95), vermilion);
    upperBeam.position.set(0, 8.35, 0); tg.add(upperBeam);
    const roofCap = new THREE.Mesh(new THREE.BoxGeometry(13.4, 0.42, 1.35), ebony);
    roofCap.position.set(0, 8.95, 0); tg.add(roofCap);

    // Glowing Japanese paper lanterns suspended from lower lintel
    for (const lx of [-2.4, 0, 2.4]) {
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), lanternMat);
      lantern.scale.set(0.85, 1.25, 0.85);
      lantern.position.set(lx, 5.75, 0);
      tg.add(lantern);
    }
    const sign = makeSignMesh('ЯПОНСКИЙ САД', 'ПАРК КРАСНОДАР · ГАЛИЦКОГО', 7.2, 1.45, '#181414', '#ffe8bc', '#e85234', signMats);
    sign.position.set(0, 7.55, 0.48);
    tg.add(sign);
  }

  // =========================================================================
  // 12. ILLUMINATED RUSSIAN HIGHWAY GANTRY PORTALS (М-4 «ДОН» & А-146)
  // =========================================================================
  for (const gp of [
    { px:  5145, pz:  -660, yaw: -0.47, title: 'М-4 «ДОН» · УСТЬ-ЛАБИНСК 60  КОРЕНОВСК 68', sub: 'АЭРОПОРТ KRR ✈ · МОСКВА ↑', bg: '#0c5c30' },
    { px:  4085, pz:  5890, yaw: -0.45, title: 'М-4 «ДОН» · АДЫГЕЙСК 15  ГОРЯЧИЙ КЛЮЧ 55', sub: 'К ЧЁРНОМУ МОРЮ ↓ · ДЖУБГА / СОЧИ', bg: '#0c5c30' },
    { px: -9180, pz:  -160, yaw:  1.15, title: 'А-146 · СЕВЕРСКАЯ 32  ИЛЬСКИЙ 58  АБИНСК 98', sub: 'НОВОРОССИЙСК / ГЕЛЕНДЖИК ←', bg: '#0e4884' },
  ]) {
    const [gx, gy, gz] = toWorld(gp.px, gp.pz);
    const gg = new THREE.Group();
    gg.position.set(gx, gy, gz);
    gg.rotation.y = gp.yaw;
    root.add(gg);

    for (const sx of [-9.5, 9.5]) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 7.8, 8), darkSteel);
      mast.position.set(sx, 3.9, 0); gg.add(mast);
    }
    const truss = new THREE.Mesh(new THREE.BoxGeometry(19.6, 0.45, 0.45), darkSteel);
    truss.position.set(0, 7.6, 0); gg.add(truss);
    const board = makeSignMesh(gp.title, gp.sub, 16.5, 2.45, gp.bg, '#ffffff', '#e8f4ff', signMats);
    board.position.set(0, 7.6, 0.32); gg.add(board);
    const boardB = makeSignMesh(gp.title, gp.sub, 16.5, 2.45, gp.bg, '#ffffff', '#e8f4ff', signMats);
    boardB.position.set(0, 7.6, -0.32); boardB.rotation.y = Math.PI; gg.add(boardB);
  }

  // =========================================================================
  // 13. BLACK SEA WATERFRONT IN NOVOROSSIYSK: TSEMESS BAY, CRUISER "MIKHAIL KUTUZOV" & LIGHTHOUSE!
  // =========================================================================
  {
    const [bx, by, bz] = toWorld(-98100.0, 32600.0);
    const seaGroup = new THREE.Group();
    seaGroup.position.set(bx, by - 0.15, bz);
    root.add(seaGroup);

    // Massive animated shimmering Black Sea water plane across Tsemess Bay!
    const blackSeaMat = createShimmerWaterMaterial(0x1f6e8c, 38, 0.94);
    const seaMesh = new THREE.Mesh(new THREE.PlaneGeometry(4200, 5600), blackSeaMat);
    seaMesh.rotation.x = -Math.PI * 0.5;
    seaMesh.position.set(200, 0, 200);
    seaGroup.add(seaMesh);

    // Iconic Museum Cruiser "Mikhail Kutuzov" moored right off Admiral Serebryakov Embankment!
    const [kx, ky, kz] = toWorld(-99865.0, 31905.0);
    const ship = new THREE.Group();
    ship.position.set(kx, ky + 0.1, kz);
    ship.rotation.y = 0.72;
    root.add(ship);

    const navalGrey = new THREE.MeshStandardMaterial({ color: 0x7a8896, roughness: 0.45, metalness: 0.35 });
    const deckDark = new THREE.MeshStandardMaterial({ color: 0x4a525a, roughness: 0.7, metalness: 0.15 });
    const portGlow = new THREE.MeshStandardMaterial({ color: 0xfff0c4, emissive: 0xffd078, emissiveIntensity: 0.85, roughness: 0.3 });
    glowMats.push(portGlow);

    const hull = new THREE.Mesh(new THREE.BoxGeometry(11.5, 5.2, 86), navalGrey);
    hull.position.y = 2.6; hull.castShadow = true; ship.add(hull);
    const bow = new THREE.Mesh(new THREE.ConeGeometry(6.8, 18, 4), navalGrey);
    bow.rotation.x = -Math.PI * 0.5; bow.rotation.z = Math.PI * 0.25;
    bow.position.set(0, 2.8, -51); ship.add(bow);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.4, 84), deckDark);
    deck.position.y = 5.3; ship.add(deck);

    // Multi-tier bridge superstructure + dual smokestacks + radar mast
    const super1 = new THREE.Mesh(new THREE.BoxGeometry(8.2, 6.2, 34), navalGrey);
    super1.position.set(0, 8.4, -2); ship.add(super1);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(7.2, 4.6, 12), navalGrey);
    bridge.position.set(0, 13.5, -10); ship.add(bridge);
    const bridgeWin = new THREE.Mesh(new THREE.BoxGeometry(7.4, 1.3, 4.2), portGlow);
    bridgeWin.position.set(0, 14.5, -14.2); ship.add(bridgeWin);
    for (const fz of [-4, 10]) {
      const funnel = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.9, 8.5, 10), navalGrey);
      funnel.position.set(0, 14.8, fz); ship.add(funnel);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.55, 1.4, 10), darkSteel);
      cap.position.set(0, 19.2, fz); ship.add(cap);
    }
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.45, 18, 8), navalGrey);
    mast.position.set(0, 23, -10); ship.add(mast);

    // 4 Main triple-barrel artillery turrets (fore & aft!)
    for (const tz of [-34, -24, 24, 34]) {
      const tur = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.2, 5.2), navalGrey);
      tur.position.set(0, tz === -24 || tz === 24 ? 8.2 : 6.4, tz);
      ship.add(tur);
      for (const bxo of [-0.9, 0, 0.9]) {
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 8.5, 6), darkSteel);
        barrel.rotation.x = Math.PI * 0.48;
        barrel.position.set(bxo, tur.position.y + 0.3, tz + (tz < 0 ? -5.6 : 5.6));
        ship.add(barrel);
      }
    }
    // Glowing deck string lights & waterfront sign
    const kSign = makeSignMesh('КРЕЙСЕР «МИХАИЛ КУТУЗОВ»', 'ЧЁРНОЕ МОРЕ · НОВОРОССИЙСК', 16, 2.6, '#14263c', '#fff4d4', '#56d4ff', signMats);
    kSign.position.set(-6.1, 7.6, 0);
    kSign.rotation.y = -Math.PI * 0.5;
    ship.add(kSign);

    // Novorossiysk Commercial Seaport (НМТП) Towering Harbour Gantry Cranes + Shipping Containers!
    const craneBlue = new THREE.MeshStandardMaterial({ color: 0x1a569e, roughness: 0.42, metalness: 0.45 });
    const craneYel = new THREE.MeshStandardMaterial({ color: 0xf2b824, roughness: 0.38, metalness: 0.35 });
    const contCols = [0xc83228, 0x1e60a4, 0x268a4c, 0xd8881e, 0xe4e8ee];
    for (const [ci, [cpx, cpz]] of [[-99765, 31740], [-99710, 31785], [-99655, 31830]].entries()) {
      const [pxc, pyc, pzc] = toWorld(cpx, cpz);
      const cg = new THREE.Group();
      cg.position.set(pxc, pyc, pzc);
      cg.rotation.y = 0.72;
      for (const lx of [-5.2, 5.2]) {
        for (const lz of [-3.2, 3.2]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.9, 34, 0.9), craneBlue);
          leg.position.set(lx, 17, lz); cg.add(leg);
        }
      }
      const girder = new THREE.Mesh(new THREE.BoxGeometry(12.2, 2.2, 8.2), craneBlue);
      girder.position.y = 33; cg.add(girder);
      const boom = new THREE.Mesh(new THREE.BoxGeometry(44, 1.8, 2.4), craneYel);
      boom.position.set(-7, 34.5, 0); cg.add(boom);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.2, 3.6), portGlow);
      cab.position.set(-14, 30.8, 0); cg.add(cab);
      const cBkn = new THREE.Mesh(new THREE.SphereGeometry(0.75, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff4238 }));
      cBkn.position.set(-28.5, 36.2, 0); cg.add(cBkn);
      // Stacked colourful 40ft containers on quay beside each crane
      for (let st = 0; st < 3; st++) {
        const cm = new THREE.MeshStandardMaterial({ color: contCols[(ci * 2 + st) % contCols.length], roughness: 0.65 });
        const box = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.7, 12.0), cm);
        box.position.set(14 + st * 3.1, 1.35 + (st % 2) * 2.7, -2 + st * 1.5);
        cg.add(box);
      }
      root.add(cg);
    }

    // Rotating Red-White Port Lighthouse Beacon on the Western Mole!
    const [lx, ly, lz] = toWorld(-99420.0, 32210.0);
    const lh = new THREE.Group();
    lh.position.set(lx, ly, lz);
    root.add(lh);
    const lhRed = new THREE.MeshStandardMaterial({ color: 0xd82828, roughness: 0.4 });
    const lhWhite = new THREE.MeshStandardMaterial({ color: 0xf4f6fa, roughness: 0.4 });
    for (let s = 0; s < 5; s++) {
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(2.1 - s * 0.2, 2.3 - s * 0.2, 3.6, 12), s % 2 === 0 ? lhWhite : lhRed);
      seg.position.y = 1.8 + s * 3.6;
      lh.add(seg);
    }
    const beaconBulb = new THREE.Mesh(new THREE.SphereGeometry(1.1, 10, 8), portGlow);
    beaconBulb.position.y = 19.2; lh.add(beaconBulb);
    const beamPivot = new THREE.Group();
    beamPivot.position.y = 19.2;
    const beamGeo = new THREE.ConeGeometry(8.5, 95, 12, 1, true);
    beamGeo.translate(0, -47.5, 0);
    beamGeo.rotateX(Math.PI * 0.5);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xffe49c, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    const b1 = new THREE.Mesh(beamGeo, beamMat);
    const b2 = new THREE.Mesh(beamGeo, beamMat); b2.rotation.y = Math.PI;
    beamPivot.add(b1, b2);
    lh.add(beamPivot);
    seaLighthouseBeam = beamPivot;

    // 2 Animated Sailing Black Sea Freighters gliding across Tsemess Bay!
    for (let si = 0; si < 2; si++) {
      const sg = new THREE.Group();
      const sHull = new THREE.Mesh(new THREE.BoxGeometry(14, 6, 72), new THREE.MeshStandardMaterial({ color: si === 0 ? 0x8e2420 : 0x1e3c62, roughness: 0.5 }));
      sHull.position.y = 3; sg.add(sHull);
      const sBridge = new THREE.Mesh(new THREE.BoxGeometry(11, 11, 12), lhWhite);
      sBridge.position.set(0, 11, 22); sg.add(sBridge);
      const c1 = new THREE.Mesh(new THREE.BoxGeometry(11, 4.5, 32), new THREE.MeshStandardMaterial({ color: si === 0 ? 0x2276a8 : 0xd68428, roughness: 0.6 }));
      c1.position.set(0, 8.2, -6); sg.add(c1);
      const [sx0, sy0, sz0] = toWorld(-99150 + si * 650, 32400 + si * 520);
      sg.position.set(sx0, sy0, sz0);
      root.add(sg);
      seaShips.push({ mesh: sg, cx: sx0, cz: sz0, y: sy0, rad: 320 + si * 180, speed: 0.055 + si * 0.02, phase: si * 2.8 });
    }
  }

  // =========================================================================
  // 14. GELENDZHIK BLACK SEA BAY + ICONIC "ГЕЛЕНДЖИК" RIDGE SIGN + CABLE CAR!
  // =========================================================================
  {
    const [gx, gy, gz] = toWorld(-78400.0, 49650.0);
    const gelSeaMat = createShimmerWaterMaterial(0x187c9c, 34, 0.94);
    const gelSea = new THREE.Mesh(new THREE.PlaneGeometry(3600, 4200), gelSeaMat);
    gelSea.rotation.x = -Math.PI * 0.5;
    gelSea.position.set(gx, gy - 0.15, gz);
    root.add(gelSea);

    // Iconic illuminated Hollywood-style "ГЕЛЕНДЖИК" ridge monument + Cableway towers overlooking the bay!
    const [sx, sy, sz] = toWorld(-76720.0, 49160.0);
    const ridge = new THREE.Group();
    ridge.position.set(sx, sy, sz);
    ridge.rotation.y = -0.65;
    root.add(ridge);

    const hill = new THREE.Mesh(
      new THREE.ConeGeometry(165, 68, 7),
      new THREE.MeshStandardMaterial({ color: 0x385234, roughness: 0.92 })
    );
    hill.scale.set(1.6, 1.0, 0.7);
    hill.position.set(0, 32, -85);
    ridge.add(hill);

    const gSign = makeSignMesh('ГЕЛЕНДЖИК', 'ЧЕРНОМОРСКАЯ РИВЬЕРА · 123', 64, 11.5, '#12324c', '#ffffff', '#ffd868', signMats);
    gSign.position.set(0, 52, -32);
    ridge.add(gSign);

    // Glowing Cable Car ("Олимп") cable line & 4 animated gondolas climbing the ridge!
    const cabGlow = new THREE.MeshStandardMaterial({ color: 0xffd868, emissive: 0xffa828, emissiveIntensity: 0.9, roughness: 0.3 });
    glowMats.push(cabGlow);
    for (let ci = 0; ci < 4; ci++) {
      const cab = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 2.0), cabGlow);
      ridge.add(cab);
      cableCars.push({ mesh: cab, phase: ci * 0.25 });
    }
  }

  // =========================================================================
  // 15. ANAPA RESORT: BLACK SEA GOLDEN SAND BEACH + ANAPA LIGHTHOUSE + PROMENADE ARCH!
  // =========================================================================
  {
    const [ax, ay, az] = toWorld(-139580.0, 11850.0);
    const anapaSeaMat = createShimmerWaterMaterial(0x1ba2be, 40, 0.94);
    const anapaSea = new THREE.Mesh(new THREE.PlaneGeometry(4200, 5800), anapaSeaMat);
    anapaSea.rotation.x = -Math.PI * 0.5;
    anapaSea.position.set(ax, ay - 0.15, az);
    root.add(anapaSea);

    // Golden sand beach edge cleanly offshore west of Anapa cliff
    const [bx, by, bz] = toWorld(-137480.0, 12490.0);
    const beach = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 950),
      new THREE.MeshStandardMaterial({ color: 0xe6c88a, roughness: 0.92 })
    );
    beach.rotation.x = -Math.PI * 0.5;
    beach.position.set(bx, by - 0.05, bz);
    root.add(beach);

    // Iconic Octagonal Black-White Striped Anapa Lighthouse cleanly on the cliff promenade!
    const [lx, ly, lz] = toWorld(-137410.0, 12540.0);
    const lh = new THREE.Group();
    lh.position.set(lx, ly, lz);
    root.add(lh);
    const lhBlk = new THREE.MeshStandardMaterial({ color: 0x1c2028, roughness: 0.45 });
    const lhWht = new THREE.MeshStandardMaterial({ color: 0xf4f6fa, roughness: 0.4 });
    const lhGlow = new THREE.MeshStandardMaterial({ color: 0xffe49c, emissive: 0xffb838, emissiveIntensity: 0.95, roughness: 0.25 });
    glowMats.push(lhGlow);
    for (let s = 0; s < 5; s++) {
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(1.8 - s * 0.12, 1.95 - s * 0.12, 3.8, 8), s % 2 === 0 ? lhWht : lhBlk);
      seg.position.y = 1.9 + s * 3.8; lh.add(seg);
    }
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(1.15, 10, 8), lhGlow);
    lamp.position.y = 20.0; lh.add(lamp);

    const aSign = makeSignMesh('АНАПА · ЧЁРНОЕ МОРЕ', 'ЗОЛОТОЙ ПЛЯЖ · КУРОРТ 123', 18, 3.2, '#143854', '#fff6dc', '#ffd868', signMats);
    aSign.position.set(16, 6.2, -55);
    aSign.rotation.y = Math.PI * 0.5;
    lh.add(aSign);

    // Luxury White Black Sea Motor Yachts & Animated Jet-Skis across Gelendzhik & Anapa Bays!
    const yachtHull = new THREE.MeshStandardMaterial({ color: 0xf4f7fc, roughness: 0.25, metalness: 0.15 });
    const yachtGlass = new THREE.MeshStandardMaterial({ color: 0x182636, emissive: 0xffd27a, emissiveIntensity: 0.65, roughness: 0.12 });
    const wakeMat = new THREE.MeshBasicMaterial({ color: 0xeaf6ff, transparent: true, opacity: 0.45, depthWrite: false });
    glowMats.push(yachtGlass);
    const yachtSpecs = [
      { px: -77350, pz: 49880, rad: 160, spd: 0.09, phase: 0.4, scale: 1.0 },   // Gelendzhik Bay Yacht 1
      { px: -77820, pz: 50320, rad: 220, spd: -0.07, phase: 2.1, scale: 1.25 }, // Gelendzhik Bay Yacht 2
      { px: -138250, pz: 12150, rad: 210, spd: 0.08, phase: 1.2, scale: 1.1 },  // Anapa Golden Beach Yacht
      { px: -137920, pz: 12650, rad: 95, spd: 0.32, phase: 3.4, scale: 0.38 },  // Anapa Zipping Jet-Ski
      { px: -77120, pz: 49640, rad: 85, spd: 0.36, phase: 5.0, scale: 0.38 },   // Gelendzhik Zipping Jet-Ski
    ];
    for (const ys of yachtSpecs) {
      const [ycx, ycy, ycz] = toWorld(ys.px, ys.pz);
      const yGrp = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.2, 16.5), yachtHull);
      hull.position.y = 1.1; yGrp.add(hull);
      const deck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.9, 9.2), yachtGlass);
      deck.position.set(0, 3.0, -1.2); yGrp.add(deck);
      const fly = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.5, 6.4), yachtHull);
      fly.position.set(0, 4.1, -1.4); yGrp.add(fly);
      const wake = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 18), wakeMat);
      wake.rotation.x = -Math.PI * 0.5;
      wake.position.set(0, 0.12, 15.5); yGrp.add(wake);
      yGrp.scale.setScalar(ys.scale);
      root.add(yGrp);
      seaShips.push({ mesh: yGrp, cx: ycx, cz: ycz, y: ycy - 0.12, rad: ys.rad, speed: ys.spd, phase: ys.phase });
    }

    // Lush Drooping Tropical Vice-Beach Palm Trees & Warm Promenade Lanterns along Gelendzhik Bay & Anapa Beach!
    const palmTrunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4f38, roughness: 0.88 });
    const palmLeafMat = new THREE.MeshStandardMaterial({ color: 0x226832, roughness: 0.62, side: THREE.DoubleSide });
    const pierLampMat = new THREE.MeshStandardMaterial({ color: 0xffe8a8, emissive: 0xffb848, emissiveIntensity: 0.95, roughness: 0.25 });
    glowMats.push(pierLampMat);
    const buildPalm = (px, pz, lean = 0.09) => {
      const [wx, wy, wz] = toWorld(px, pz);
      const pg = new THREE.Group();
      pg.position.set(wx, wy, wz);
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.28, 7.8, 7), palmTrunkMat);
      tr.position.y = 3.9; tr.rotation.z = lean; pg.add(tr);
      const crown = new THREE.Group();
      crown.position.set(-Math.sin(lean) * 7.4, 7.55, 0);
      for (let f = 0; f < 9; f++) {
        const ang = (f / 9) * Math.PI * 2;
        const arm = new THREE.Group();
        arm.rotation.y = ang;
        // Inner arching stem + drooping outer palm blade
        const inner = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 1.85), palmLeafMat);
        inner.position.set(0, 0.22, 0.92);
        inner.rotation.x = -0.26;
        const outer = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.25, 4), palmLeafMat);
        outer.scale.set(0.65, 1.0, 0.14);
        outer.position.set(0, -0.35, 2.55);
        outer.rotation.x = 2.22;
        arm.add(inner, outer);
        crown.add(arm);
      }
      pg.add(crown);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), pierLampMat);
      lamp.position.set(2.0, 3.3, 0);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 3.3, 6), darkSteel);
      post.position.set(2.0, 1.65, 0);
      pg.add(lamp, post);
      root.add(pg);
    };
    for (let i = 0; i < 8; i++) {
      // Dry shoreline promenade along Gelendzhik Bay (right beside CAFE DEL MAR!)
      buildPalm(-76926 + i * 16, 49472 + i * 14, (i % 2 === 0 ? 0.08 : -0.07));
      // Dry cliff promenade along Anapa Golden Beach
      buildPalm(-137205 - i * 4, 12440 + i * 24, (i % 2 === 0 ? 0.10 : -0.08));
    }
  }

  // =========================================================================
  // 16. ANIMATED LED DIGITAL KRASNODAR MEDIA SCREENS (Kubanskaya / Krasnaya / Galitsky)
  // =========================================================================
  const ledBillboards = [];
  {
    const ledSpecs = [
      { px: -522, pz: -582, yaw: 0.52, title: 'КРАСНОДАР 123', sub: 'СХОДКА СУПЕРКАРОВ · ПАРК ГАЛИЦКОГО 23:00' },
      { px: -6215, pz: -3060, yaw: -0.22, title: 'ЮЖНАЯ СТОЛИЦА', sub: 'ЧЁРНОЕ МОРЕ 170 КМ · АНАПА · ГЕЛЕНДЖИК' },
      { px: -1870, pz: -3915, yaw: 0.72, title: 'ФК КРАСНОДАР', sub: 'СТАДИОН ГАЛИЦКОГО · DRIFT & CAR MEET' },
    ];
    for (const ls of ledSpecs) {
      const [bx, by, bz] = toWorld(ls.px, ls.pz);
      const grp = new THREE.Group();
      grp.position.set(bx, by, bz);
      grp.rotation.y = ls.yaw;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.40, 8.2, 8), darkSteel);
      pole.position.y = 4.1; grp.add(pole);
      const scr = makeSignMesh(ls.title, ls.sub, 9.6, 3.6, '#0c1830', '#58f4ff', '#ffd868', signMats);
      scr.position.set(0, 9.2, 0);
      grp.add(scr);
      root.add(grp);
      ledBillboards.push({ mat: scr.material, phase: bx * 0.01 });
    }
  }

  // =========================================================================
  // 17. SWEEPING VIP NIGHTLIFE SKY SEARCHLIGHT BEAMS (Galitsky / Krasnaya / Black Sea!)
  // =========================================================================
  const skyBeams = [];
  {
    const beamSpots = [
      { px: -1820, pz: -3975, col: 0x38ecff },   // Park Galitsky Stadium
      { px: -1860, pz: -3940, col: 0xffbe55 },
      { px: -6185, pz: -3102, col: 0xff48a8 },   // Teatralnaya / Krasnaya Center
      { px: -6210, pz: -3130, col: 0x38ecff },
      { px: -100020, pz: 32020, col: 0x38ecff }, // Novorossiysk Black Sea Embankment
      { px: -76930, pz: 49455, col: 0xffbe55 },  // Gelendzhik Bay Riviera
      { px: -137390, pz: 12520, col: 0xff58b8 }, // Anapa Golden Beach
    ];
    const coneGeo = new THREE.CylinderGeometry(16, 1.4, 240, 12, 1, true);
    coneGeo.translate(0, 120, 0);
    for (let i = 0; i < beamSpots.length; i++) {
      const bs = beamSpots[i];
      const [bx, by, bz] = toWorld(bs.px, bs.pz);
      const bMat = new THREE.MeshBasicMaterial({
        color: bs.col, transparent: true, opacity: 0.08,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      });
      const cone = new THREE.Mesh(coneGeo, bMat);
      cone.position.set(bx, by + 4, bz);
      root.add(cone);
      skyBeams.push({ mesh: cone, mat: bMat, phase: i * 1.35 });
    }
  }

  // =========================================================================
  // 18. ILLUMINATED RUSSIAN CITY ENTRANCE STELES (Black Sea & Caucasus Gateway!)
  // =========================================================================
  {
    const steles = [
      { px: -99965, pz: 31960, yaw: -0.84, title: 'НОВОРОССИЙСК', sub: 'ГОРОД-ГЕРОЙ · ЧЁРНОЕ МОРЕ', accent: '#38ecff' },
      { px: -76895, pz: 49420, yaw:  1.55, title: 'ГЕЛЕНДЖИК',    sub: 'ЧЕРНОМОРСКАЯ РИВЬЕРА · 123', accent: '#ffd868' },
      { px: -137145, pz: 12465, yaw: 1.55, title: 'АНАПА',        sub: 'ЗОЛОТЫЕ ПЛЯЖИ · КУРОРТ 123', accent: '#ffbe55' },
      { px: 10945,  pz: 37490, yaw:  0.10, title: 'ГОРЯЧИЙ КЛЮЧ', sub: 'ПРЕДГОРЬЯ КАВКАЗА · М-4 ДОН', accent: '#58f7a6' },
    ];
    for (const st of steles) {
      const [sx, sy, sz] = toWorld(st.px, st.pz);
      const g = new THREE.Group();
      g.position.set(sx, sy, sz);
      g.rotation.y = st.yaw;
      const base = new THREE.Mesh(new THREE.BoxGeometry(10.5, 1.4, 2.2), travertine);
      base.position.y = 0.7; g.add(base);
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(1.1, 11.5, 1.1), darkSteel);
      pylon.position.set(-4.2, 5.75, 0); g.add(pylon);
      const board = makeSignMesh(st.title, st.sub, 9.2, 3.2, '#0e1d36', '#ffffff', st.accent, signMats);
      board.position.set(0.6, 7.6, 0);
      g.add(board);
      root.add(g);
    }
  }

  // =========================================================================
  // 19. PARK GALITSKY ICONIC GLOWING LED ART ORBS & LUMINOUS "ОБЛАКА" RING!
  // =========================================================================
  // Park Galitsky Floating Illuminated LED Orbs & Neon Art Rings!
  {
    const [gx, gy, gz] = toWorld(-1820, -3965);
    const artGrp = new THREE.Group();
    artGrp.position.set(gx, gy, gz);
    const orbGeo = new THREE.SphereGeometry(1.15, 14, 10);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const rad = 24 + (i % 3) * 6.5;
      const m = new THREE.MeshStandardMaterial({
        color: 0xffe4b8, emissive: 0x38ecff, emissiveIntensity: 0.9, roughness: 0.15, metalness: 0.2,
      });
      const orb = new THREE.Mesh(orbGeo, m);
      const oy = 1.65 + (i % 2) * 1.15;
      orb.position.set(Math.cos(a) * rad, oy, Math.sin(a) * rad);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, oy, 6), darkSteel);
      stem.position.set(Math.cos(a) * rad, oy * 0.5, Math.sin(a) * rad);
      artGrp.add(orb, stem);
      galitskyOrbs.push({ mesh: orb, mat: m, phase: i * 0.52, baseY: oy });
    }
    root.add(artGrp);
  }

  // =========================================================================
  // 20. ILLUMINATED INTERCITY MOTORWAY GANTRY SIGNBOARDS (Black Sea / M-4!)
  // =========================================================================
  {
    const gantries = [
      { px: -12850, pz: 4050,   yaw: 1.15,  title: 'А-146 · НОВОРОССИЙСК 98 КМ', sub: 'КРЫМСК · АНАПА 145 КМ · ЧЁРНОЕ МОРЕ', bg: '#0c3c8c' },
      { px:  5420,  pz: 1580,   yaw: -0.35, title: 'М-4 «ДОН» · ГОРЯЧИЙ КЛЮЧ 42 КМ', sub: 'АДЫГЕЙСК · ГЕЛЕНДЖИК 168 КМ · СОЧИ 295 КМ', bg: '#0e5c34' },
      { px: -91200, pz: 38800,  yaw: -0.78, title: 'ГЕЛЕНДЖИК 28 КМ · БУХТА', sub: 'КАБАРДИНКА · ЧЕРНОМОРСКАЯ РИВЬЕРА', bg: '#0c3c8c' },
      { px:  8950,  pz: -14800, yaw:  0.18, title: 'М-4 «ДОН» · МОСКВА 1345 КМ ↑', sub: 'ДИНСКАЯ · КОРЕНОВСК 54 КМ · РОСТОВ 260 КМ', bg: '#0e5c34' },
    ];
    for (const gt of gantries) {
      const [gx, gy, gz] = toWorld(gt.px, gt.pz);
      const grp = new THREE.Group();
      grp.position.set(gx, gy, gz);
      grp.rotation.y = gt.yaw;
      for (const sx of [-7.5, 7.5]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 8.6, 8), darkSteel);
        leg.position.set(sx, 4.3, 0); grp.add(leg);
      }
      const truss = new THREE.Mesh(new THREE.BoxGeometry(15.6, 0.55, 0.55), darkSteel);
      truss.position.set(0, 8.4, 0); grp.add(truss);
      const board = makeSignMesh(gt.title, gt.sub, 11.4, 2.7, gt.bg, '#ffffff', '#ffe48a', signMats);
      board.position.set(0, 8.5, 0.36);
      grp.add(board);
      root.add(grp);
    }
  }

  // =========================================================================
  // 21. ANIMATED KRASNODAR AIRPORT (KRR) TAKEOFF/LANDING PASSENGER JETLINER!
  // =========================================================================
  let krrJet = null;
  {
    const [jx, jy, jz] = toWorld(7650, -3040);
    const jet = new THREE.Group();
    const fuseMat = new THREE.MeshStandardMaterial({ color: 0xf4f7fc, roughness: 0.28, metalness: 0.22 });
    const tailMat = new THREE.MeshStandardMaterial({ color: 0x1652b8, roughness: 0.32, metalness: 0.25 });
    const engMat = new THREE.MeshStandardMaterial({ color: 0x2a3240, roughness: 0.4, metalness: 0.65 });
    const fuse = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.9, 34, 12), fuseMat);
    fuse.rotation.x = Math.PI * 0.5;
    jet.add(fuse);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(1.8, 6.2, 12), fuseMat);
    nose.rotation.x = -Math.PI * 0.5;
    nose.position.z = -20.1;
    jet.add(nose);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(32, 0.45, 5.2), fuseMat);
    wing.position.set(0, -0.35, -1.5);
    jet.add(wing);
    const hStab = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.32, 2.8), fuseMat);
    hStab.position.set(0, 0.5, 14.5);
    jet.add(hStab);
    const vStab = new THREE.Mesh(new THREE.BoxGeometry(0.42, 6.8, 4.6), tailMat);
    vStab.position.set(0, 3.8, 14.2);
    jet.add(vStab);
    for (const ex of [-6.8, 6.8]) {
      const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.85, 3.6, 10), engMat);
      eng.rotation.x = Math.PI * 0.5;
      eng.position.set(ex, -1.25, -2.6);
      jet.add(eng);
    }
    const navL = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2432 }));
    navL.position.set(-16.1, -0.2, -1.5);
    const navR = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 6), new THREE.MeshBasicMaterial({ color: 0x24ff68 }));
    navR.position.set(16.1, -0.2, -1.5);
    const landL = new THREE.Mesh(new THREE.SphereGeometry(0.65, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff4d4 }));
    landL.position.set(0, -1.6, -15.5);
    jet.add(navL, navR, landL);
    root.add(jet);
    krrJet = { mesh: jet, cx: jx, cy: jy, cz: jz, navL, navR };
  }

  // Airport KRR Glowing Runway Edge Lights + Animated Sequential Rabbit Strobes + ATC Control Tower Radar!
  let krrRadar = null;
  const krrRabbitStrobes = [];
  {
    const yaw = -0.92;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const bulbGeo = new THREE.SphereGeometry(0.42, 6, 5);
    const edgeWMat = new THREE.MeshBasicMaterial({ color: 0xfff0c8 });
    const edgeAMat = new THREE.MeshBasicMaterial({ color: 0xff9b28 });
    const threshMat = new THREE.MeshBasicMaterial({ color: 0x2cff7a });
    for (let i = 0; i < 30; i++) {
      const dist = i * 68;
      const mat = i === 0 ? threshMat : (i > 23 ? edgeAMat : edgeWMat);
      for (const side of [-23, 23]) {
        const px = 6895 + fx * dist + rx * side;
        const pz = -2465 + fz * dist + rz * side;
        const [wx, wy, wz] = toWorld(px, pz);
        const lamp = new THREE.Mesh(bulbGeo, mat);
        lamp.position.set(wx, wy + 0.55, wz);
        root.add(lamp);
      }
    }
    for (let s = 0; s < 8; s++) {
      const px = 6895 - fx * (45 + s * 32);
      const pz = -2465 - fz * (45 + s * 32);
      const [wx, wy, wz] = toWorld(px, pz);
      const sm = new THREE.MeshBasicMaterial({ color: 0x8ef8ff, transparent: true, opacity: 0.2 });
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.68, 8, 6), sm);
      orb.position.set(wx, wy + 1.1, wz);
      root.add(orb);
      krrRabbitStrobes.push({ mat: sm, idx: s });
    }
    // ATC Control Tower + Spinning Radar Dish beside Airport KRR apron
    const [tx, ty, tz] = toWorld(6820, -2660);
    const atc = new THREE.Group();
    atc.position.set(tx, ty, tz);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.4, 24, 12), creamPlaster);
    shaft.position.y = 12; atc.add(shaft);
    const cab = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 4.2, 4.6, 12), foyerGlassMat);
    cab.position.y = 26.2; atc.add(cab);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 5.8, 1.1, 12), darkSteel);
    cap.position.y = 29.0; atc.add(cap);
    const radar = new THREE.Group();
    radar.position.y = 31.2;
    const dish = new THREE.Mesh(new THREE.BoxGeometry(5.4, 1.2, 0.35), new THREE.MeshStandardMaterial({ color: 0xf0f4f8, metalness: 0.6, roughness: 0.3 }));
    const rTip = new THREE.Mesh(new THREE.SphereGeometry(0.45, 6, 5), new THREE.MeshBasicMaterial({ color: 0xff2838 }));
    rTip.position.y = 1.2;
    radar.add(dish, rTip);
    atc.add(radar);
    const atcSign = makeSignMesh('АЭРОПОРТ КРАСНОДАР · KRR', 'ПАШКОВСКИЙ · МЕЖДУНАРОДНЫЙ', 11.0, 2.4, '#0c2654', '#ffffff', '#68f2ff', signMats);
    atcSign.position.set(0, 17.5, 4.2);
    atc.add(atcSign);
    root.add(atc);
    krrRadar = radar;

    // Illuminated Airport KRR 402m Drag-Strip Motorsport Start Gantry ("DRAG 402M · KRR 123")!
    const [dx, dy, dz] = toWorld(6876, -2448);
    const dg = new THREE.Group();
    dg.position.set(dx, dy, dz);
    dg.rotation.y = -0.92;
    for (const sx of [-9.5, 9.5]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.30, 7.2, 8), darkSteel);
      col.position.set(sx, 3.6, 0); dg.add(col);
    }
    const dArch = makeSignMesh('DRAG 402M · ВПП KRR 123', 'СТАРТ ЗАЕЗДА НА 1/4 МИЛИ · SHIFT = N2O', 19.6, 2.2, '#101422', '#ffd858', '#3ef4ff', signMats);
    dArch.position.set(0, 7.2, 0); dg.add(dArch);
    // Glowing Drag Christmas-Tree staging lights flanking the gantry
    for (const sx of [-4.2, 4.2]) {
      const cG = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), new THREE.MeshBasicMaterial({ color: 0x26ff78 }));
      cG.position.set(sx, 5.7, 0); dg.add(cG);
      const cY = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffbe28 }));
      cY.position.set(sx, 6.25, 0); dg.add(cY);
    }
    root.add(dg);

    // Matching Illuminated 402m Finish Gantry Arch exactly 1/4 mile down Airport KRR Runway!
    const [fgx, fgy, fgz] = toWorld(7196, -2691);
    const fg = new THREE.Group();
    fg.position.set(fgx, fgy, fgz);
    fg.rotation.y = -0.92;
    for (const sx of [-9.5, 9.5]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.30, 7.2, 8), darkSteel);
      col.position.set(sx, 3.6, 0); fg.add(col);
    }
    const fArch = makeSignMesh('🏁 ФИНИШ 402 М · KRR', 'РЕКОРД ЧЕТВЕРТИ МИЛИ · КРАСНОДАР 123', 19.6, 2.2, '#141224', '#ffffff', '#ffbe38', signMats);
    fArch.position.set(0, 7.2, 0); fg.add(fArch);
    root.add(fg);
  }

  // Black Sea Vice-City Illuminated Resort Promenade Arches + Colorful Sun Umbrellas + Anapa Ferris Wheel!
  let anapaWheel = null;
  {
    const resorts = [
      { px: -76955,  pz: 49455,  yaw:  1.55, beach: true,  title: 'ГЕЛЕНДЖИК · РИВЬЕРА', sub: 'НАБЕРЕЖНАЯ БУХТЫ · 123 RUS', bg: '#161038', fg: '#ff8ad8', acc: '#4ef8ff' },
      { px: -137219, pz: 12497,  yaw:  1.55, beach: true,  title: 'АНАПА · ЗОЛОТОЙ ПЛЯЖ', sub: 'КУРОРТНЫЙ ПРОМЕНАД · ЧЁРНОЕ МОРЕ', bg: '#1a1230', fg: '#ffe47a', acc: '#ff64b8' },
      { px: -99983,  pz: 32008,  yaw: -0.84, beach: false, title: 'НОВОРОССИЙСК · ГОРОД-ГЕРОЙ', sub: 'НАБЕРЕЖНАЯ АДМИРАЛА СЕРЕБРЯКОВА', bg: '#0c2246', fg: '#ffffff', acc: '#ffd65c' },
      { px:  6442,   pz: 41280,  yaw: -1.85, beach: false, title: 'ГОРЯЧИЙ КЛЮЧ · КАВКАЗ', sub: 'КУРОРТНЫЙ ПРОСПЕКТ · ВОРОТА КАВКАЗА', bg: '#0d3624', fg: '#b8ffd6', acc: '#ffd65c' },
      { px:  31036,  pz: -50570, yaw:  2.98, beach: false, title: 'КОРЕНОВСК · М-4 «ДОН»', sub: 'КУБАНСКИЙ СЕВЕР · 123 RUS', bg: '#162848', fg: '#ffe49c', acc: '#58f2ff' },
      { px: -5750,   pz: -10366, yaw: -0.36, beach: false, title: 'ТРК «КРАСНАЯ ПЛОЩАДЬ»', sub: 'УЛ. ДЗЕРЖИНСКОГО · СЕВЕР КРАСНОДАРА', bg: '#260e20', fg: '#ffffff', acc: '#ff5c9c' },
      { px: -9586,   pz: -551,   yaw:  1.15, beach: false, title: 'МЕГА АДЫГЕЯ-КУБАНЬ', sub: 'НОВАЯ АДЫГЕЯ · ЮЖНЫЙ ВЫЕЗД', bg: '#0c2c68', fg: '#ffe658', acc: '#48e6ff' },
      { px:  5156,   pz: -741,   yaw: -0.47, beach: false, title: 'OZ МОЛЛ · КРАСНОДАР', sub: 'ТРАССА М-4 «ДОН» · АЭРОПОРТ KRR ✈', bg: '#141c2c', fg: '#ffd668', acc: '#54e8ff' },
      { px:  10597,  pz:  13880, yaw: -0.01, beach: false, title: 'АДЫГЕЙСК · М-4 «ДОН»', sub: 'РЕСПУБЛИКА АДЫГЕЯ · ЮЖНЫЙ КОРИДОР', bg: '#0c3820', fg: '#ffe478', acc: '#48f09c' },
      { px:  49919,  pz: -22579, yaw: -3.13, beach: false, title: 'УСТЬ-ЛАБИНСК · КУБАНЬ', sub: 'ОКТЯБРЬСКАЯ УЛИЦА · 123 RUS', bg: '#142648', fg: '#ffffff', acc: '#ffd65c' },
      { px: -70425,  pz:  15646, yaw: -2.72, beach: false, title: 'АБИНСК · ТРАССА А-146', sub: 'КУБАНСКИЕ ПРЕДГОРЬЯ · К МОРЮ', bg: '#1a283c', fg: '#92f0ff', acc: '#ffbe58' },
      { px: -8516,   pz: -67342, yaw: -2.49, beach: false, title: 'ТИМАШЁВСК · СЕВЕР 123', sub: 'СЕВЕРНЫЙ КУБАНСКИЙ УЗЕЛ', bg: '#1c1836', fg: '#ffd878', acc: '#58e4ff' },
      { px: -83696,  pz:  8630,  yaw: -0.46, beach: false, title: 'КРЫМСК · ВОРОТА ТАМАНИ', sub: 'ТРАССА А-146 · НА НОВОРОССИЙСК', bg: '#0e2c48', fg: '#ffffff', acc: '#4ef0ff' },
      { px: -73139,  pz: -27361, yaw:  2.06, beach: false, title: 'СЛАВЯНСК-НА-КУБАНИ', sub: 'ТРАССА А-289 · ДЕЛЬТА КУБАНИ', bg: '#123228', fg: '#ffe48c', acc: '#54f0b4' },
      { px:  8.2,    pz: -394.0, yaw:  3.14, beach: false, title: 'ПАРК «СОЛНЕЧНЫЙ ОСТРОВ»', sub: 'СТАРАЯ КУБАНЬ · ВЕРАНДА · САФАРИ-ПАРК', bg: '#142c1c', fg: '#ffe87c', acc: '#4cf4a6' },
      { px: -4420,   pz: -3238,  yaw:  1.38, beach: false, title: 'СЕВЕРНЫЕ МОСТЫ · 123', sub: 'ЦЕНТР КРАСНОДАРА ↔ ПАРК ГАЛИЦКОГО', bg: '#101c34', fg: '#ffffff', acc: '#4ef2ff' },
      { px: -7983,   pz:  193,   yaw: -2.71, beach: false, title: 'ПАРК 30-ЛЕТИЯ ПОБЕДЫ', sub: 'МЕМОРИАЛ Т-34 · НАБЕРЕЖНАЯ ЗАТОН', bg: '#281216', fg: '#ffe49c', acc: '#ff5248' },
      { px: -5580,   pz: -11265, yaw:  3.03, beach: false, title: 'БАСКЕТ-ХОЛЛ · ЛОКО 123', sub: 'ГОРОД СПОРТА · ПРИКУБАНСКИЙ ОКРУГ', bg: '#240c10', fg: '#ffffff', acc: '#42e884' },
      { px: -11314,  pz: -7626,  yaw:  2.73, beach: false, title: 'НЕМЕЦКАЯ ДЕРЕВНЯ', sub: 'ЕВРОПЕЯ · РАТУША И ЛЕБЕДИНОЕ ОЗЕРО', bg: '#1c1824', fg: '#ffe49c', acc: '#ff8a48' },
      { px: -6360,   pz: -984,   yaw:  0.00, beach: false, title: 'ЕКАТЕРИНОДАР · 1793', sub: 'ПУШКИНСКАЯ ПЛОЩАДЬ · НАЧАЛО КРАСНОЙ', bg: '#1c1428', fg: '#ffe89c', acc: '#ffbe48' },
      { px: -10721,  pz: -2438,  yaw: -0.62, beach: false, title: 'НАБЕРЕЖНАЯ ЮМР · 123', sub: 'ХРАМ РОЖДЕСТВА ХРИСТОВА · РЕКА КУБАНЬ', bg: '#10243c', fg: '#fff4d4', acc: '#ffd65c' },
      { px: -35,     pz: -2496,  yaw:  1.75, beach: false, title: 'ТРЦ «СБС МЕГАМОЛЛ»', sub: 'УЛ. УРАЛЬСКАЯ · КМР КРАСНОДАР', bg: '#141834', fg: '#ffffff', acc: '#ff52b4' },
      { px: -4138,   pz: -4649,  yaw:  1.52, beach: false, title: 'ЧИСТЯКОВСКАЯ РОЩА · 1900', sub: 'ПЕРВОМАЙСКИЙ ПАРК · ВЕЧНЫЙ ОГОНЬ', bg: '#122c1a', fg: '#ffe89c', acc: '#ff7838' },
      { px: -5186,   pz: -1280,  yaw: -2.64, beach: false, title: 'ВОКЗАЛ КРАСНОДАР-1', sub: 'ПРИВОКЗАЛЬНАЯ ПЛОЩАДЬ · ЛАСТОЧКА К МОРЮ', bg: '#121e38', fg: '#ffffff', acc: '#ffd65c' },
      { px: -6476,   pz: -3682,  yaw:  3.12, beach: false, title: 'ТРЦ «ГАЛЕРЕЯ КРАСНОДАР»', sub: 'УЛ. ГОЛОВАТОГО · ШУХОВСКАЯ БАШНЯ', bg: '#18102c', fg: '#ffffff', acc: '#ff64c4' },
      { px:  14436,  pz: -22841, yaw:  2.25, beach: false, title: 'СТ. ДИНСКАЯ · М-4 «ДОН»', sub: 'СЕВЕРНЫЕ ВОРОТА КРАСНОДАРА · 123 RUS', bg: '#142c1c', fg: '#ffe48c', acc: '#52f09c' },
      { px: -1635,   pz: -5360,  yaw: -1.58, beach: false, title: 'ЖК «ПАНОРАМА» · 123', sub: 'УЛ. 40-ЛЕТИЯ ПОБЕДЫ · ПАРК ГАЛИЦКОГО', bg: '#141c34', fg: '#ffffff', acc: '#52ecff' },
      { px: -7155,   pz: -5735,  yaw: -1.23, beach: false, title: 'ФМР · АТАРБЕКОВА 123', sub: 'ФЕСТИВАЛЬНЫЙ МИКРОРАЙОН · ЗАПАД', bg: '#1c1434', fg: '#ffe49c', acc: '#58e4ff' },
      { px:  2182,   pz:  672,   yaw: -0.28, beach: false, title: 'ГМР · ГИДРОСТРОЙ 123', sub: 'УЛ. БЛАГОЕВА · СТАРАЯ КУБАНЬ', bg: '#102c28', fg: '#d4ffe8', acc: '#48f0a4' },
      { px:  2006,   pz: -3292,  yaw: -1.43, beach: false, title: 'КМР · УРАЛЬСКАЯ 123', sub: 'КОМСОМОЛЬСКИЙ МИКРОРАЙОН · КАРАСУН', bg: '#122038', fg: '#ffffff', acc: '#4ef2ff' },
      { px: -4082,   pz: -5303,  yaw: -3.07, beach: false, title: 'ЗИП · МОСКОВСКАЯ 123', sub: 'ТРАМВАЙНАЯ ЛИНИЯ · КРАЕВАЯ БОЛЬНИЦА', bg: '#221428', fg: '#ffe49c', acc: '#ff64b8' },
      { px: -8560,   pz:  5143,  yaw:  0.15, beach: false, title: 'П. ЭНЕМ · АДЫГЕЯ', sub: 'ТРАССА А-146 · НА НОВОРОССИЙСК', bg: '#102e20', fg: '#d4ffe8', acc: '#48f0a4' },
      { px: -28083,  pz:  4905,  yaw: -1.10, beach: false, title: 'СТ. СЕВЕРСКАЯ · А-146', sub: 'КУБАНСКИЙ ПРЕДГОРНЫЙ КОРИДОР · 123', bg: '#162442', fg: '#ffe49c', acc: '#52e8ff' },
    ];
    const umbCols = [0xff4d7a, 0x38e4ff, 0xffbe38, 0x34e89a];
    const palmTrunkMat = new THREE.MeshStandardMaterial({ color: 0x7c5c3e, roughness: 0.85 });
    const palmFrondMat = new THREE.MeshStandardMaterial({ color: 0x248c44, emissive: 0x0a2e16, emissiveIntensity: 0.25, roughness: 0.65, side: THREE.DoubleSide });
    const palmGlowMat = new THREE.MeshBasicMaterial({ color: 0xffc864, transparent: true, opacity: 0.65 });
    for (const rs of resorts) {
      const [rx, ry, rz] = toWorld(rs.px, rs.pz);
      const rg = new THREE.Group();
      rg.position.set(rx, ry, rz);
      rg.rotation.y = rs.yaw;
      for (const sx of [-5.6, 5.6]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 6.2, 8), creamPlaster);
        col.position.set(sx, 3.1, 0); rg.add(col);
      }
      const arch = makeSignMesh(rs.title, rs.sub, 12.0, 2.4, rs.bg, rs.fg, rs.acc, signMats);
      arch.position.set(0, 6.4, 0); rg.add(arch);
      // Warm sidewalk lantern bollards placed strictly outside the road carriageway (±6.4m)!
      const bollardGlow = new THREE.MeshBasicMaterial({ color: 0xffd278 });
      for (const sx of [-6.4, 6.4]) {
        for (const sz of [-3.5, 3.5]) {
          const bPost = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.15, 6), darkSteel);
          bPost.position.set(sx, 0.58, sz);
          const bCap = new THREE.Mesh(new THREE.SphereGeometry(0.19, 6, 5), bollardGlow);
          bCap.position.set(sx, 1.24, sz);
          rg.add(bPost, bCap);
        }
      }
      // Colorful beach umbrellas & swaying Vice Riviera Palm Boulevards at Black Sea beaches (outside the road!)
      if (rs.beach) {
        for (const [u, ux] of [-11.5, -7.8, 7.8, 11.5].entries()) {
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 6), darkSteel);
          pole.position.set(ux, 1.3, 5.5);
          const top = new THREE.Mesh(new THREE.ConeGeometry(1.75, 0.65, 8), new THREE.MeshStandardMaterial({ color: umbCols[u % umbCols.length], roughness: 0.55 }));
          top.position.set(ux, 2.55, 5.5);
          rg.add(pole, top);
        }
        // Flickering Black Sea Night Beach Bonfire Lounge Pit beside the resort umbrellas!
        const pit = new THREE.Group();
        pit.position.set(9.8, 0.05, 9.2);
        const stones = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.22, 6, 12), granite);
        stones.rotation.x = Math.PI * 0.5; stones.position.y = 0.16; pit.add(stones);
        const fOuter = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.45, 7), new THREE.MeshBasicMaterial({ color: 0xff6218, transparent: true, opacity: 0.88 }));
        fOuter.position.y = 0.78;
        const fInner = new THREE.Mesh(new THREE.ConeGeometry(0.30, 0.95, 7), new THREE.MeshBasicMaterial({ color: 0xffe468, transparent: true, opacity: 0.95 }));
        fInner.position.y = 0.62;
        const fireLt = new THREE.PointLight(0xff7c28, 4.5, 18, 1.8);
        fireLt.position.set(0, 1.4, 0);
        pit.add(fOuter, fInner, fireLt);
        rg.add(pit);
        registerEternalFlame([fOuter, fInner], fireLt);
        // Swaying Vice-City Black Sea Palm Tree Boulevard along both landward promenade sidewalks (±8.4m!)
        for (const pzOff of [4, 14, 24, 34]) {
          for (const side of [-1, 1]) {
            const pg = new THREE.Group();
            pg.position.set(side * 8.4, 0, pzOff);
            const lean = side * 0.12;
            const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 7.6, 7), palmTrunkMat);
            trunk.position.set(lean * 2.2, 3.8, 0);
            trunk.rotation.z = -lean;
            pg.add(trunk);
            const uplight = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.58, 10), palmGlowMat);
            uplight.rotation.x = -Math.PI * 0.5;
            uplight.position.set(0, 0.06, 0);
            pg.add(uplight);
            const crown = new THREE.Group();
            crown.position.set(lean * 4.4, 7.55, 0);
            for (let f = 0; f < 7; f++) {
              const fa = (f / 7) * Math.PI * 2;
              const frond = new THREE.Mesh(new THREE.ConeGeometry(0.55, 3.2, 4), palmFrondMat);
              frond.scale.set(1.0, 1.0, 0.25);
              frond.position.set(Math.cos(fa) * 1.4, -0.25, Math.sin(fa) * 1.4);
              frond.rotation.set(0, -fa + Math.PI * 0.5, 1.18);
              crown.add(frond);
            }
            pg.add(crown);
            rg.add(pg);
          }
        }
      }
      root.add(rg);
    }
    // Anapa Golden Beach Illuminated Observation Ferris Wheel overlooking the Black Sea!
    const [awx, awy, awz] = toWorld(-137268, 12552);
    const awBase = new THREE.Group();
    awBase.position.set(awx, awy, awz);
    awBase.rotation.y = 0.35;
    for (const sx of [-5.2, 5.2]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.55, 22, 8), darkSteel);
      leg.position.set(sx * 0.55, 10.5, 0);
      leg.rotation.z = sx > 0 ? 0.24 : -0.24;
      awBase.add(leg);
    }
    const awRim = new THREE.Group();
    awRim.position.y = 21.5;
    const rimMat = new THREE.MeshBasicMaterial({ color: 0x4ef8ff });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(15.5, 0.36, 8, 32), rimMat);
    awRim.add(ring);
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.16, 31.0, 0.16), darkSteel);
      spoke.rotation.z = a;
      awRim.add(spoke);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.7, 1.5), new THREE.MeshStandardMaterial({
        color: 0xffffff, emissive: k % 2 ? 0xff54b8 : 0x38ecff, emissiveIntensity: 0.9, roughness: 0.25,
      }));
      cab.position.set(Math.cos(a) * 15.5, Math.sin(a) * 15.5, 0);
      awRim.add(cab);
    }
    awBase.add(awRim);
    root.add(awBase);
    anapaWheel = { rim: awRim, mat: rimMat };
  }

  // Pulsing Crimson Rooftop Aviation Obstruction Beacons atop tall Krasnodar & Riviera towers!
  const skyBeacons = [];
  {
    const beaconPts = [
      [-6504, -3656, 25.5],   // Shukhov Hyperboloid Tower
      [6820,  -2660, 32.8],   // Airport KRR ATC Control Tower
      [-1826, -3978, 36.0],   // Stadium Krasnodar Crown
      [-137268, 12552, 38.0], // Anapa Observation Wheel Crest
      [-6228, -3706, 32.4],   // Krasnodar Circus Spire
    ];
    const bGeo = new THREE.SphereGeometry(0.65, 8, 6);
    for (const [idx, [px, pz, hOff]] of beaconPts.entries()) {
      const [bx, by, bz] = toWorld(px, pz);
      const bm = new THREE.MeshBasicMaterial({ color: 0xff2036, transparent: true, opacity: 0.9 });
      const orb = new THREE.Mesh(bGeo, bm);
      orb.position.set(bx, by + hOff, bz);
      root.add(orb);
      skyBeacons.push({ mat: bm, phase: idx * 1.15 });
    }
  }

  // Black Sea Leaping Bottlenose Dolphin Pod (Gelendzhik Bay & Novorossiysk Waterfront)!
  const seaDolphins = [];
  {
    const dolMat = new THREE.MeshStandardMaterial({ color: 0x3a526c, roughness: 0.18, metalness: 0.35 });
    const bellyMat = new THREE.MeshStandardMaterial({ color: 0xc2d4e4, roughness: 0.25 });
    const pods = [
      { px: -77080,  pz: 49510, rad: 42, count: 4 }, // Gelendzhik Bay
      { px: -100160, pz: 32180, rad: 48, count: 4 }, // Novorossiysk Bay
      { px: -137340, pz: 12580, rad: 44, count: 3 }, // Anapa Golden Beach
    ];
    for (const pod of pods) {
      const [cx, cy, cz] = toWorld(pod.px, pod.pz);
      for (let i = 0; i < pod.count; i++) {
        const d = new THREE.Group();
        const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 1.85, 6, 8), dolMat);
        body.rotation.x = Math.PI * 0.5;
        const fin = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.55, 5), dolMat);
        fin.position.set(0, 0.36, 0.1);
        fin.rotation.x = -0.35;
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.38), bellyMat);
        tail.position.set(0, 0, 1.25);
        d.add(body, fin, tail);
        root.add(d);
        seaDolphins.push({
          mesh: d, cx, cz, y: cy - 0.1,
          rad: pod.rad + (i % 2) * 8,
          phase: i * 1.45,
          speed: 0.18 + (i % 3) * 0.03,
        });
      }
    }
  }

  // 6 Blinking Red/Green Maritime Navigation Channel Buoys bobbing in Black Sea Bays!
  const seaBuoys = [];
  {
    const buoyPts = [
      [-77025, 49488, 0xff2c42], [-77065, 49535, 0x2cff7a], // Gelendzhik Bay entrance
      [-100095, 32095, 0xff2c42], [-100140, 32145, 0x2cff7a], // Novorossiysk Tsemess Bay
      [-137290, 12525, 0xff2c42], [-137335, 12568, 0x2cff7a], // Anapa Harbor channel
    ];
    for (const [idx, [px, pz, col]] of buoyPts.entries()) {
      const [bx, by, bz] = toWorld(px, pz);
      const bg = new THREE.Group();
      bg.position.set(bx, by - 0.1, bz);
      const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, 1.4, 8), new THREE.MeshStandardMaterial({ color: col, roughness: 0.4 }));
      hull.position.y = 0.5;
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.24, 2.2, 6), darkSteel);
      mast.position.y = 2.0;
      const lm = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9 });
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), lm);
      lamp.position.y = 3.2;
      bg.add(hull, mast, lamp);
      root.add(bg);
      seaBuoys.push({ group: bg, lm, baseY: by - 0.1, phase: idx * 1.1 });
    }
  }

  // =========================================================================
  // 22. NIGHTTIME RAINBOW LED HALO BEACON AT SOLNECHNY OSTROV FERRIS WHEEL!
  // =========================================================================
  let parkWheelHalo = null;
  {
    const [wx, wy, wz] = toWorld(105, -245);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xff48b8, transparent: true, opacity: 0.55,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    const halo = new THREE.Mesh(new THREE.TorusGeometry(19.5, 0.45, 8, 36), haloMat);
    halo.position.set(wx, wy + 22.5, wz);
    halo.rotation.y = 0.65;
    root.add(halo);
    parkWheelHalo = { mesh: halo, mat: haloMat };
  }

  // =========================================================================
  // 23. PARK GALITSKY OUTDOOR AMPHITHEATER SCREEN & KUBAN RIVER STEAMBOAT!
  // =========================================================================
  {
    const [ax, ay, az] = toWorld(-1745, -3995);
    const amph = new THREE.Group();
    amph.position.set(ax, ay, az);
    amph.rotation.y = -0.45;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(15.2, 8.6, 0.9), darkSteel);
    frame.position.y = 6.2; amph.add(frame);
    const scr = makeSignMesh('ПАРК ГАЛИЦКОГО · КИНО', 'ВЕЧЕРНИЙ ПОКАЗ · КРАСНОДАР VI', 14.2, 7.6, '#0d1a34', '#ffe49c', '#58f4ff', signMats);
    scr.position.set(0, 6.2, 0.50);
    amph.add(scr);
    root.add(amph);

    // Park Galitsky Iconic Illuminated "Artificial Cloud" Floating LED Canopy (Арт-объект «Облако»!)
    const [clx, cly, clz] = toWorld(-1858, -3915);
    const cloudGrp = new THREE.Group();
    cloudGrp.position.set(clx, cly, clz);
    for (const [ox, oz] of [[-5.2, -3.4], [5.2, -3.4], [-5.2, 3.4], [5.2, 3.4]]) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.20, 7.2, 8), darkSteel);
      st.position.set(ox, 3.6, oz); cloudGrp.add(st);
    }
    for (let c = 0; c < 6; c++) {
      const ang = (c / 6) * Math.PI * 2;
      const cm = new THREE.MeshStandardMaterial({
        color: 0xf4f8ff, emissive: c % 2 ? 0x62e8ff : 0xc478ff, emissiveIntensity: 0.85, roughness: 0.25,
      });
      const puff = new THREE.Mesh(new THREE.SphereGeometry(2.8 + (c % 2) * 0.6, 12, 10), cm);
      puff.scale.set(1.3, 0.65, 1.15);
      puff.position.set(Math.cos(ang) * 3.4, 7.6 + (c % 2) * 0.5, Math.sin(ang) * 2.2);
      cloudGrp.add(puff);
      galitskyOrbs.push({ mesh: puff, mat: cm, phase: c * 0.85, baseY: puff.position.y });
    }
    root.add(cloudGrp);

    // Iconic Real-Life Krasnodar Overhead Golden Fairy-Light Garlands spanning ul. Krasnaya & Stavropolskaya!
    const garMat = new THREE.MeshBasicMaterial({ color: 0xffe08a });
    const garGeo = new THREE.SphereGeometry(0.14, 6, 5);
    for (const seg of [
      { px: KRASNAYA_PARK_X + 12, pz: KRASNAYA_PARK_Z - 48, yaw: -0.23, count: 7, step: 15, span: 15.5 }, // Krasnaya St Alexandrovsky Blvd!
      { px: -1832, pz: -1292, yaw:  1.52, count: 4, step: 18, span: 16.0 }, // Stavropolskaya / KubSU!
    ]) {
      const [gx, gy, gz] = toWorld(seg.px, seg.pz);
      const gg = new THREE.Group();
      gg.position.set(gx, gy, gz);
      gg.rotation.y = seg.yaw;
      for (let r = 0; r < seg.count; r++) {
        const zOff = (r - seg.count * 0.5) * seg.step;
        for (let b = 0; b <= 10; b++) {
          const u = b / 10;
          const bx = (u - 0.5) * seg.span;
          const sag = Math.sin(u * Math.PI) * 0.95;
          const bulb = new THREE.Mesh(garGeo, garMat);
          bulb.position.set(bx, 7.6 - sag, zOff);
          gg.add(bulb);
        }
      }
      root.add(gg);
    }

    // Iconic Illuminated «КубГУ · 1920» Campus Stele along Stavropolskaya Boulevard!
    const [kx, ky, kz] = toWorld(-1842, -1282);
    const kubsu = new THREE.Group();
    kubsu.position.set(kx, ky, kz);
    kubsu.rotation.y = 1.52;
    const kBase = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.2, 1.4), granite);
    kBase.position.y = 0.6; kubsu.add(kBase);
    const kPylon = new THREE.Mesh(new THREE.BoxGeometry(4.8, 5.2, 0.7), creamPlaster);
    kPylon.position.y = 3.8; kubsu.add(kPylon);
    const kSign = makeSignMesh('КубГУ · 1920', 'КУБАНСКИЙ ГОСУНИВЕРСИТЕТ · СТАВРОПОЛЬСКАЯ, 149', 4.6, 1.8, '#0e3672', '#ffffff', '#ffd468', signMats);
    kSign.position.set(0, 4.4, 0.39); kubsu.add(kSign);
    root.add(kubsu);

    // Iconic 180m Krasnodar TV Tower (Телебашня на ул. Радио) with Animated Multi-Color Night LED Spire!
    const [tvx, tvy, tvz] = toWorld(-5415, -2675);
    const tvTower = new THREE.Group();
    tvTower.position.set(tvx, tvy, tvz);
    const tvRed = new THREE.MeshStandardMaterial({ color: 0xd82828, roughness: 0.42 });
    const tvWht = new THREE.MeshStandardMaterial({ color: 0xf4f6fa, roughness: 0.42 });
    for (let s = 0; s < 9; s++) {
      const rBot = 9.5 * Math.pow(0.76, s);
      const rTop = 9.5 * Math.pow(0.76, s + 1);
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, 16, 4), s % 2 === 0 ? tvRed : tvWht);
      seg.position.y = 8 + s * 16;
      tvTower.add(seg);
      // Glowing horizontal LED accent ring between tower tiers
      const ledMat = new THREE.MeshBasicMaterial({ color: 0x38e8ff });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(rTop + 0.55, 0.28, 6, 16), ledMat);
      ring.rotation.x = Math.PI * 0.5;
      ring.position.y = 16 + s * 16;
      tvTower.add(ring);
      galitskyOrbs.push({ mesh: ring, mat: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x38e8ff, emissiveIntensity: 0.9 }), phase: s * 0.7, baseY: ring.position.y, ledRing: ledMat });
    }
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.85, 36, 8), tvWht);
    spire.position.y = 144 + 18;
    tvTower.add(spire);
    const tvBknMat = new THREE.MeshBasicMaterial({ color: 0xff2828, transparent: true, opacity: 0.95 });
    const tvBkn = new THREE.Mesh(new THREE.SphereGeometry(1.15, 8, 6), tvBknMat);
    tvBkn.position.y = 180.5;
    tvTower.add(tvBkn);
    skyBeacons.push({ mat: tvBknMat, phase: 0.4 });
    root.add(tvTower);

    // Illuminated Kuban River Bridge Lighting Arches (Тургеневский & Яблоновский мосты!)
    for (const br of [
      { px: -7265, pz: -955, yaw: 0.52, title: 'ТУРГЕНЕВСКИЙ МОСТ', sub: 'РЕКА КУБАНЬ · КРАСНОДАР ↔ АДЫГЕЯ' },
      { px: -7035, pz: -190, yaw: 0.18, title: 'ЯБЛОНОВСКИЙ МОСТ', sub: 'ЮЖНЫЙ ВЪЕЗД · К ЧЁРНОМУ МОРЮ' },
    ]) {
      const [bx, by, bz] = toWorld(br.px, br.pz);
      const bg = new THREE.Group();
      bg.position.set(bx, by, bz);
      bg.rotation.y = br.yaw;
      for (const sx of [-7.5, 7.5]) {
        const py = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 15.5, 8), creamPlaster);
        py.position.set(sx, 7.75, 0); bg.add(py);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.62, 8, 6), new THREE.MeshBasicMaterial({ color: 0x52ecff }));
        cap.position.set(sx, 15.8, 0); bg.add(cap);
      }
      const bArch = new THREE.Mesh(new THREE.TorusGeometry(7.5, 0.24, 8, 24, Math.PI), new THREE.MeshBasicMaterial({ color: 0x52ecff }));
      bArch.position.y = 11.5; bg.add(bArch);
      const bSign = makeSignMesh(br.title, br.sub, 12.6, 2.1, '#0c1c38', '#ffffff', '#52ecff', signMats);
      bSign.position.set(0, 8.2, 0); bg.add(bSign);
      root.add(bg);
    }

    // Iconic Illuminated «КРАСНОДАР · 123» Waterfront Landmark Monument at Kissing Bridge / Kuban Embankment!
    const [ex, ey, ez] = toWorld(-7022, -1495);
    const embSign = new THREE.Group();
    embSign.position.set(ex, ey, ez);
    embSign.rotation.y = 0.68;
    const ePlinth = new THREE.Mesh(new THREE.BoxGeometry(11.6, 1.1, 1.8), granite);
    ePlinth.position.y = 0.55; embSign.add(ePlinth);
    const eBoard = makeSignMesh('КРАСНОДАР · 123', 'НАБЕРЕЖНАЯ РЕКИ КУБАНЬ · МОСТ ПОЦЕЛУЕВ', 11.2, 2.5, '#12182c', '#ff74c4', '#4ef8ff', signMats);
    eBoard.position.set(0, 2.4, 0); embSign.add(eBoard);
    root.add(embSign);

    // Illuminated Kuban River Yacht Marina Pier («ЯХТ-КЛУБ ЗАТОН · 123») cleanly beside Kissing Bridge!
    const [mx, my, mz] = toWorld(-7108, -1445);
    const marina = new THREE.Group();
    marina.position.set(mx, my, mz);
    marina.rotation.y = 0.65;
    const dockMat = new THREE.MeshStandardMaterial({ color: 0x6c4c34, roughness: 0.8 });
    const dock = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.35, 34), dockMat);
    dock.position.set(0, 0.25, -14); marina.add(dock);
    const mSign = makeSignMesh('ЯХТ-КЛУБ «ЗАТОН · 123»', 'НАБЕРЕЖНАЯ КУБАНИ · ПРИЧАЛ', 5.4, 1.35, '#0c203c', '#ffffff', '#4ef8ff', signMats);
    mSign.position.set(0, 3.2, 2.2); marina.add(mSign);
    for (const sz of [-4, -14, -24]) {
      const lp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.4, 6), darkSteel);
      lp.position.set(-1.8, 1.4, sz);
      const lb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffdc88 }));
      lb.position.set(-1.8, 2.65, sz);
      marina.add(lp, lb);
      // Moored white-blue yacht alongside pier
      const yg = new THREE.Group();
      yg.position.set(4.8, 0.2, sz);
      const yh = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.1, 8.6), new THREE.MeshStandardMaterial({ color: 0xf4f7fc, roughness: 0.28 }));
      const yc = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.0, 4.4), new THREE.MeshStandardMaterial({ color: 0x164a84, emissive: 0xffd278, emissiveIntensity: 0.55, roughness: 0.2 }));
      yc.position.set(0, 1.0, -0.4);
      yg.add(yh, yc);
      marina.add(yg);
      seaBuoys.push({ group: yg, baseY: 0.2, phase: sz * 0.4, lm: { opacity: 1 } });
    }
    root.add(marina);

    // 18 Gentle Floating Golden Water-Lanterns drifting on Staraya Kuban Lake beside Solnechny Island!
    const lantMat = new THREE.MeshBasicMaterial({ color: 0xffd268, transparent: true, opacity: 0.92 });
    const lantGeo = new THREE.CylinderGeometry(0.28, 0.34, 0.42, 6);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const rad = 32 + (i % 4) * 14;
      const [lx, ly, lz] = toWorld(-55 + Math.cos(a) * rad, -235 + Math.sin(a) * rad);
      const lg = new THREE.Group();
      lg.position.set(lx, ly + 0.15, lz);
      const lm = new THREE.Mesh(lantGeo, lantMat);
      lg.add(lm);
      root.add(lg);
      seaBuoys.push({ group: lg, baseY: ly + 0.15, phase: i * 0.9, lm: { opacity: 1 } });
    }

    // Animated Kuban River Pleasure Steamboat ("Кубань") cruising past Kissing Bridge!
    const [rx, ry, rz] = toWorld(-7140, -1530);
    const boat = new THREE.Group();
    const bHull = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.0, 20.0), new THREE.MeshStandardMaterial({ color: 0xf4f6fa, roughness: 0.3 }));
    bHull.position.y = 1.0; boat.add(bHull);
    const bDeck = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.1, 13.5), new THREE.MeshStandardMaterial({ color: 0x1a283c, emissive: 0xffc864, emissiveIntensity: 0.72, roughness: 0.15 }));
    bDeck.position.set(0, 3.0, -0.5); boat.add(bDeck);
    const bRoof = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.35, 13.2), new THREE.MeshStandardMaterial({ color: 0x1c4a82, roughness: 0.4 }));
    bRoof.position.set(0, 4.2, -0.5); boat.add(bRoof);
    root.add(boat);
    seaShips.push({ mesh: boat, cx: rx, cz: rz, y: ry - 0.1, rad: 145, speed: 0.08, phase: 0.9 });

    // Illuminated Black Sea Cruise Liner ("Князь Владимир") gliding majestically off Gelendzhik Bay!
    const [lx, ly, lz] = toWorld(-77420, 49620);
    const liner = new THREE.Group();
    const lHull = new THREE.Mesh(new THREE.BoxGeometry(18, 8.5, 96), new THREE.MeshStandardMaterial({ color: 0xf4f7fc, roughness: 0.3 }));
    lHull.position.y = 4.2; liner.add(lHull);
    const lDeck1 = new THREE.Mesh(new THREE.BoxGeometry(16, 6.2, 74), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffd278, emissiveIntensity: 0.72, roughness: 0.25 }));
    lDeck1.position.set(0, 11.4, -2); liner.add(lDeck1);
    const lDeck2 = new THREE.Mesh(new THREE.BoxGeometry(12.5, 4.2, 54), new THREE.MeshStandardMaterial({ color: 0xeef4fa, emissive: 0x72ecff, emissiveIntensity: 0.55, roughness: 0.22 }));
    lDeck2.position.set(0, 16.5, -4); liner.add(lDeck2);
    const lFunnel = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.2, 7.2, 10), new THREE.MeshStandardMaterial({ color: 0x144c98, roughness: 0.38 }));
    lFunnel.position.set(0, 21.8, 12); liner.add(lFunnel);
    root.add(liner);
    seaShips.push({ mesh: liner, cx: lx, cz: lz, y: ly - 0.2, rad: 340, speed: 0.025, phase: 1.7 });
  }

  // 3 Live Interactive Russian LED Roadside Speed-Feedback Boards («ВАША СКОРОСТЬ: 164 КМ/Ч»)!
  const speedBoardCanvas = document.createElement('canvas');
  speedBoardCanvas.width = 256; speedBoardCanvas.height = 160;
  const speedBoardCtx = speedBoardCanvas.getContext('2d');
  const speedBoardTex = new THREE.CanvasTexture(speedBoardCanvas);
  speedBoardTex.colorSpace = THREE.SRGBColorSpace;
  let lastBoardKmh = -1;
  function drawSpeedBoard(kmh) {
    const k = Math.max(0, Math.min(399, Math.round(kmh || 0)));
    if (k === lastBoardKmh) return;
    lastBoardKmh = k;
    speedBoardCtx.fillStyle = '#090e18';
    speedBoardCtx.fillRect(0, 0, 256, 160);
    speedBoardCtx.strokeStyle = k > 110 ? '#ff3848' : k > 60 ? '#ffbe38' : '#2cf08a';
    speedBoardCtx.lineWidth = 7;
    speedBoardCtx.strokeRect(5, 5, 246, 150);
    speedBoardCtx.fillStyle = '#d4e2f4';
    speedBoardCtx.font = '700 18px -apple-system, sans-serif';
    speedBoardCtx.textAlign = 'center';
    speedBoardCtx.fillText('ВАША СКОРОСТЬ · 123', 128, 34);
    speedBoardCtx.fillStyle = k > 110 ? '#ff4252' : k > 60 ? '#ffd052' : '#38ff94';
    speedBoardCtx.font = '900 78px "SF Mono", Menlo, monospace';
    speedBoardCtx.fillText(String(k).padStart(2, '0'), 128, 114);
    speedBoardCtx.fillStyle = 'rgba(230,240,255,0.75)';
    speedBoardCtx.font = '700 16px -apple-system, sans-serif';
    speedBoardCtx.fillText(k > 110 ? '⚡ СБАВЬТЕ СКОРОСТЬ!' : 'КМ/Ч · КРАСНОДАР', 128, 144);
    speedBoardTex.needsUpdate = true;
  }
  drawSpeedBoard(0);
  {
    const sbMat = new THREE.MeshBasicMaterial({ map: speedBoardTex });
    for (const sb of [
      { px: -175,   pz: -658,  yaw:  1.08 }, // Right ahead on Kubanskaya / Stavropolskaya
      { px: -6178,  pz: -3295, yaw: -0.05 }, // Krasnaya Street Boulevard
      { px:  6895,  pz: -2462, yaw: -0.92 }, // Airport KRR Runway!
      { px: -99962, pz: 31982, yaw: -0.84 }, // Novorossiysk Seafront
      { px: -76985, pz: 49455, yaw:  1.55 }, // Gelendzhik Riviera
      { px:  6465,  pz: 41288, yaw: -1.85 }, // Goryachy Klyuch Caucasus Pass
    ]) {
      const [sx, sy, sz] = toWorld(sb.px, sb.pz);
      const sg = new THREE.Group();
      sg.position.set(sx, sy, sz);
      sg.rotation.y = sb.yaw;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.13, 4.4, 8), darkSteel);
      pole.position.set(6.6, 2.2, 0); sg.add(pole);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.55, 0.22), darkSteel);
      frame.position.set(6.6, 4.2, 0); sg.add(frame);
      const faceF = new THREE.Mesh(new THREE.PlaneGeometry(2.26, 1.42), sbMat);
      faceF.position.set(6.6, 4.2, 0.12); sg.add(faceF);
      const faceB = new THREE.Mesh(new THREE.PlaneGeometry(2.26, 1.42), sbMat);
      faceB.position.set(6.6, 4.2, -0.12); faceB.rotation.y = Math.PI; sg.add(faceB);
      root.add(sg);
    }
  }

  // 10 Authentic Russian GOST Cycling Traffic Light Gantries (Green -> Yellow -> Red -> Red+Yellow!)
  const trafficLights = [];
  {
    const tlSpecs = [
      { px: -348,   pz: -692,  yaw:  1.08 }, // Kubanskaya / Stavropolskaya entry
      { px: -1795,  pz: -1298, yaw:  1.52 }, // Stavropolskaya / KubSU
      { px: -2425,  pz: -1195, yaw:  1.45 }, // Stavropolskaya / Cinema Bolgariya
      { px: -6182,  pz: -3118, yaw: -1.81 }, // Teatralnaya Sq / Krasnaya St
      { px: -6172,  pz: -3448, yaw: -0.05 }, // Krasnaya St / Triumphal Arch
      { px: -1826,  pz: -3962, yaw:  0.87 }, // Park Galitskogo / Stadium
      { px: -10515, pz: -2948, yaw:  2.12 }, // YuMR Prospekt Chekistov
      { px: -7168,  pz: -5718, yaw: -1.23 }, // FMR Atarbekova
      { px: -100022,pz: 32030, yaw: -0.84 }, // Novorossiysk Promenade
      { px: -76918, pz: 49452, yaw:  1.55 }, // Gelendzhik Riviera
    ];
    const housingMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.5, metalness: 0.4 });
    for (const [ti, sp] of tlSpecs.entries()) {
      const [tx, ty, tz] = toWorld(sp.px, sp.pz);
      const tg = new THREE.Group();
      tg.position.set(tx, ty, tz);
      tg.rotation.y = sp.yaw;
      // Pole strictly on right sidewalk (+6.4m) with cantilevered overhead signal arm!
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 6.2, 8), darkSteel);
      pole.position.set(6.4, 3.1, 0); tg.add(pole);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 4.4, 6), darkSteel);
      arm.rotation.z = Math.PI * 0.5;
      arm.position.set(4.3, 6.0, 0); tg.add(arm);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.32, 0.36), housingMat);
      box.position.set(2.5, 5.55, 0); tg.add(box);
      const rMat = new THREE.MeshBasicMaterial({ color: 0xff2c38 });
      const yMat = new THREE.MeshBasicMaterial({ color: 0xffc428 });
      const gMat = new THREE.MeshBasicMaterial({ color: 0x24ff78 });
      for (const zFace of [-0.19, 0.19]) {
        const rL = new THREE.Mesh(new THREE.CircleGeometry(0.14, 10), rMat);
        rL.position.set(2.5, 5.95, zFace); if (zFace < 0) rL.rotation.y = Math.PI;
        const yL = new THREE.Mesh(new THREE.CircleGeometry(0.14, 10), yMat);
        yL.position.set(2.5, 5.55, zFace); if (zFace < 0) yL.rotation.y = Math.PI;
        const gL = new THREE.Mesh(new THREE.CircleGeometry(0.14, 10), gMat);
        gL.position.set(2.5, 5.15, zFace); if (zFace < 0) gL.rotation.y = Math.PI;
        tg.add(rL, yL, gL);
      }
      root.add(tg);
      trafficLights.push({ rMat, yMat, gMat, phase: ti * 3.7 });
    }
  }

  // Gelendzhik Толстый Мыс & Anapa Cape Striped Coastal Lighthouses with Rotating Night Beams!
  const extraLighthouses = [];
  {
    const lhRed = new THREE.MeshStandardMaterial({ color: 0xd82828, roughness: 0.4 });
    const lhWht = new THREE.MeshStandardMaterial({ color: 0xf4f6fa, roughness: 0.4 });
    const lhBulb = new THREE.MeshBasicMaterial({ color: 0xfff2be });
    const bGeo = new THREE.ConeGeometry(8.2, 110, 12, 1, true);
    bGeo.translate(0, -55, 0);
    bGeo.rotateX(Math.PI * 0.5);
    for (const [idx, [lpx, lpz]] of [[-77260, 49560], [-137480, 12540]].entries()) {
      const [lx, ly, lz] = toWorld(lpx, lpz);
      const lg = new THREE.Group();
      lg.position.set(lx, ly, lz);
      for (let s = 0; s < 5; s++) {
        const seg = new THREE.Mesh(new THREE.CylinderGeometry(2.0 - s * 0.2, 2.2 - s * 0.2, 3.8, 12), s % 2 === 0 ? lhWht : lhRed);
        seg.position.y = 1.9 + s * 3.8; lg.add(seg);
      }
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(1.15, 10, 8), lhBulb);
      bulb.position.y = 20.1; lg.add(bulb);
      const piv = new THREE.Group();
      piv.position.y = 20.1;
      const bMat = new THREE.MeshBasicMaterial({
        color: 0xffe8a4, transparent: true, opacity: 0.16,
        side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
      });
      piv.add(new THREE.Mesh(bGeo, bMat));
      lg.add(piv);
      root.add(lg);
      extraLighthouses.push({ piv, speed: idx === 0 ? 0.65 : -0.78 });
    }
  }

  // Majestic Distant Caucasus & Markotkh Mountain Ridge Panorama behind Gelendzhik, Novorossiysk & Goryachy Klyuch!
  let mountainMat = null;
  {
    mountainMat = new THREE.MeshStandardMaterial({
      color: 0x3b4866, roughness: 0.96, metalness: 0.0, flatShading: true,
    });
    const peaks = [
      // Markotkh Ridge rising majestically right behind Gelendzhik Bay & Novorossiysk!
      { px: -75400, pz: 48400, r: 950,  h: 460 },
      { px: -76800, pz: 47900, r: 1100, h: 540 },
      { px: -78400, pz: 48100, r: 980,  h: 480 },
      { px: -82000, pz: 46500, r: 1200, h: 520 },
      { px: -97800, pz: 30600, r: 1050, h: 440 },
      { px: -99200, pz: 29900, r: 1150, h: 510 },
      { px: -101200,pz: 30100, r: 980,  h: 430 },
      // Caucasus Foothills surrounding Goryachy Klyuch (M-4 Don South Gateway!)
      { px:  5400,  pz: 42400, r: 920,  h: 380 },
      { px:  7100,  pz: 42900, r: 1150, h: 490 },
      { px:  8800,  pz: 42200, r: 1020, h: 440 },
      { px: 10600,  pz: 43100, r: 1280, h: 560 },
      { px:  3800,  pz: 42800, r: 980,  h: 410 },
    ];
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xeaf2ff, roughness: 0.88, flatShading: true });
    for (const [pi, pk] of peaks.entries()) {
      const [mx, my, mz] = toWorld(pk.px, pk.pz);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(pk.r, pk.h, 7), mountainMat);
      cone.position.set(mx, my + pk.h * 0.44, mz);
      cone.rotation.y = pi * 0.7;
      cone.scale.set(1.25, 1.0, 0.85);
      root.add(cone);
      if (pk.h >= 480) {
        const capH = pk.h * 0.24;
        const cap = new THREE.Mesh(new THREE.ConeGeometry(pk.r * 0.24, capH, 7), snowMat);
        cap.position.set(mx, my + pk.h * 0.44 + pk.h * 0.5 - capH * 0.48, mz);
        cap.rotation.y = pi * 0.7;
        cap.scale.set(1.25, 1.0, 0.85);
        root.add(cap);
      }
    }
  }

  // Animated Gliding Black Sea Coastal Seagull Flocks soaring over Novorossiysk, Gelendzhik & Anapa!
  const seaGulls = [];
  {
    const gullMat = new THREE.MeshBasicMaterial({ color: 0xf6f9ff, side: THREE.DoubleSide });
    const wingGeo = new THREE.PlaneGeometry(0.95, 0.24);
    for (const [bIdx, [gx, gz]] of [[-99920, 31940], [-76960, 49510], [-137220, 12550]].entries()) {
      const [wx, wy, wz] = toWorld(gx, gz);
      for (let i = 0; i < 6; i++) {
        const g = new THREE.Group();
        const wl = new THREE.Mesh(wingGeo, gullMat);
        wl.position.x = -0.46;
        const wr = new THREE.Mesh(wingGeo, gullMat);
        wr.position.x = 0.46;
        g.add(wl, wr);
        root.add(g);
        seaGulls.push({
          mesh: g, wl, wr,
          cx: wx + (i - 2.5) * 22, cy: wy + 18 + (i % 3) * 6.5, cz: wz + (i % 2) * 18,
          rad: 42 + i * 11, speed: 0.22 + (i % 3) * 0.06, phase: bIdx * 2.1 + i * 1.15,
        });
      }
    }
  }

  // Animated Silver-Red «Ласточка» Coastal Express Train gliding past Krasnodar-1 Railway Station!
  let lastochkaTrain = null;
  {
    const [tx, ty, tz] = toWorld(-5165, -1355);
    const tr = new THREE.Group();
    const trBodyMat = new THREE.MeshStandardMaterial({ color: 0xeaf0f6, roughness: 0.25, metalness: 0.35 });
    const trStripeMat = new THREE.MeshStandardMaterial({ color: 0xd42228, roughness: 0.32 });
    const trWinMat = new THREE.MeshStandardMaterial({ color: 0x1a283c, emissive: 0xffd478, emissiveIntensity: 0.8, roughness: 0.15 });
    for (let c = 0; c < 4; c++) {
      const czOff = (c - 1.5) * 19.5;
      const car = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.4, 18.4), trBodyMat);
      car.position.set(0, 2.0, czOff);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.28, 0.52, 18.5), trStripeMat);
      stripe.position.set(0, 1.15, czOff);
      const win = new THREE.Mesh(new THREE.BoxGeometry(3.26, 1.1, 16.6), trWinMat);
      win.position.set(0, 2.45, czOff);
      tr.add(car, stripe, win);
    }
    tr.rotation.y = 1.48;
    root.add(tr);
    lastochkaTrain = { mesh: tr, cx: tx, cy: ty, cz: tz, winMat: trWinMat };
  }

  {

    // 2 Floating Illuminated Musical Water-Fountain Barges on Kuban River near Zaton / Kissing Bridge!
    for (const [bIdx, [bx, bz]] of [[-7145, -1425], [-7310, -1565]].entries()) {
      const [fx, fy, fz] = toWorld(bx, bz);
      const barge = new THREE.Group();
      barge.position.set(fx, fy - 0.25, fz);
      root.add(barge);
      const pontoon = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 5.2, 0.75, 16), darkSteel);
      pontoon.position.y = 0.2; barge.add(pontoon);
      for (let j = 0; j < 5; j++) {
        const isC = j === 0;
        const ang = (j / 4) * Math.PI * 2;
        const rad = isC ? 0 : 2.6;
        const jMat = new THREE.MeshBasicMaterial({ color: 0x62e8ff, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false });
        const ledMat = new THREE.MeshBasicMaterial({ color: 0x62e8ff });
        const jet = new THREE.Mesh(new THREE.CylinderGeometry(isC ? 0.22 : 0.14, isC ? 0.52 : 0.32, 1.0, 8), jMat);
        jet.position.set(Math.cos(ang) * rad, 0.65, Math.sin(ang) * rad);
        jet.geometry.translate(0, 0.5, 0);
        barge.add(jet);
        const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.24, 8), ledMat);
        nozzle.position.set(Math.cos(ang) * rad, 0.6, Math.sin(ang) * rad);
        barge.add(nozzle);
        musicalFountainJets.push({ jet, jMat, ledMat, radial: rad * 0.45, phase: j * 1.1 + bIdx * 2.1, isCenter: isC });
      }
    }
    // Iconic Krasnodar Plaza Monuments: "Я ♥ КРАСНОДАР" Stele (Teatralnaya Sq) & Catherine II Monument (Pushkin Sq Promenade)
    {
      const [sx, sy, sz] = toWorld(-6192.0, -3116.0);
      const stele = new THREE.Group();
      stele.position.set(sx, sy, sz);
      stele.rotation.y = -0.65;
      root.add(stele);
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.85, 2.2), granite);
      plinth.position.y = 0.42; stele.add(plinth);
      const signF = makeSignMesh('Я ♥ КРАСНОДАР', 'ТЕАТРАЛЬНАЯ ПЛОЩАДЬ · 1793', 8.4, 2.35, '#121828', '#ffffff', '#ff3b6b', signMats);
      signF.position.set(0, 2.15, 0.22); stele.add(signF);
      const signB = makeSignMesh('Я ♥ КРАСНОДАР', 'ТЕАТРАЛЬНАЯ ПЛОЩАДЬ · 1793', 8.4, 2.35, '#121828', '#ffffff', '#ff3b6b', signMats);
      signB.position.set(0, 2.15, -0.22); signB.rotation.y = Math.PI; stele.add(signB);
      const heartMat = new THREE.MeshStandardMaterial({ color: 0xff2d55, emissive: 0xff2850, emissiveIntensity: 0.95, roughness: 0.22 });
      glowMats.push(heartMat);
      const heartOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.72, 1), heartMat);
      heartOrb.scale.set(1.15, 1.0, 0.45);
      heartOrb.position.set(0, 4.15, 0);
      stele.add(heartOrb);
    }
    {
      const [cx, cy, cz] = toWorld(-6344.0, -976.0);
      const mon = new THREE.Group();
      mon.position.set(cx, cy, cz);
      mon.rotation.y = -0.65;
      root.add(mon);
      const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x8a6d3b, metalness: 0.68, roughness: 0.32 });
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xf4c856, emissive: 0xffb830, emissiveIntensity: 0.35, metalness: 0.85, roughness: 0.22 });
      glowMats.push(goldMat);
      const step1 = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.3, 0.55, 16), granite);
      step1.position.y = 0.27; mon.add(step1);
      const step2 = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.0, 1.0, 16), granite);
      step2.position.y = 1.05; mon.add(step2);
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.85, 3.8, 12), travertine);
      ped.position.y = 3.45; ped.castShadow = true; mon.add(ped);
      const statue = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 1.05, 3.0, 12), bronzeMat);
      statue.position.y = 6.85; statue.castShadow = true; mon.add(statue);
      const crown = new THREE.Mesh(new THREE.SphereGeometry(0.48, 12, 10), goldMat);
      crown.position.y = 8.75; mon.add(crown);
      const plaque = makeSignMesh('ЕКАТЕРИНА II', 'ЕКАТЕРИНОДАР · 1793', 4.4, 1.1, '#1c1814', '#ffe7a8', '#e8b84b', signMats);
      plaque.position.set(0, 2.55, 1.9); mon.add(plaque);
    }
  }

  function setTimeMode(mode) {
    currentMode = mode;
    const sEm = mode === 'day' ? 0.14 : mode === 'sunset' ? 0.55 : 0.92;
    const gEm = mode === 'day' ? 0.10 : mode === 'sunset' ? 0.48 : 0.85;
    for (const m of signMats) m.emissiveIntensity = sEm;
    for (const m of glowMats) m.emissiveIntensity = gEm;
    stadiumGlowMat.emissiveIntensity = mode === 'day' ? 0.20 : mode === 'sunset' ? 0.65 : 1.05;
    travertine.color.setHex(mode === 'night' ? 0x8e8678 : 0xe0d5c0);
    limestone.color.setHex(mode === 'night' ? 0x7e8088 : 0xded8cc);
    creamPlaster.color.setHex(mode === 'night' ? 0x848078 : 0xe6dac2);
    if (mountainMat) {
      mountainMat.color.setHex(mode === 'night' ? 0x162036 : mode === 'sunset' ? 0x5c3e5e : mode === 'dawn' ? 0x62506e : 0x4b647e);
    }
    if (musicalFountainLight) {
      musicalFountainLight.intensity = mode === 'night' ? 6.5 : mode === 'sunset' ? 4.2 : 1.2;
    }
  }

  function update(t, playerKmh = 0) {
    drawSpeedBoard(playerKmh);
    if (currentMode !== 'day') {
      stadiumGlowMat.emissiveIntensity = (currentMode === 'night' ? 1.0 : 0.62) + 0.22 * Math.sin(t * 2.8);
    }
    if (!musicalFountainJets.length) return;
    const nightBoost = currentMode === 'night' ? 1.0 : currentMode === 'sunset' ? 0.88 : 0.62;
    const tmpCol = new THREE.Color();
    for (const mj of musicalFountainJets) {
      const wave = 0.5 + 0.5 * Math.sin(t * 2.6 - mj.radial * 1.15);
      const pulse = 0.5 + 0.5 * Math.sin(t * 5.2 + mj.phase);
      const maxH = mj.isCenter ? 14.5 : (mj.radial < 1.5 ? 9.5 : 6.2);
      const h = 1.1 + (wave * 0.68 + pulse * 0.32) * maxH;
      mj.jet.scale.set(1 + wave * 0.22, h, 1 + wave * 0.22);
      if (currentMode === 'day') {
        mj.jMat.color.setHex(0xc8f4ff);
        mj.jMat.opacity = 0.55;
      } else {
        const hue = ((t * 0.08 + mj.radial * 0.14) % 1 + 1) % 1;
        tmpCol.setHSL(hue, 0.92, 0.62);
        mj.jMat.color.copy(tmpCol);
        mj.ledMat.color.copy(tmpCol);
        mj.jMat.opacity = 0.78 * nightBoost;
      }
    }
    if (musicalFountainLight && currentMode !== 'day') {
      musicalFountainLight.color.setHSL((t * 0.08) % 1, 0.9, 0.58);
    }
    if (seaLighthouseBeam) {
      seaLighthouseBeam.rotation.y = t * 0.85;
      seaLighthouseBeam.visible = currentMode !== 'day';
    }
    for (const elh of extraLighthouses) {
      elh.piv.rotation.y = t * elh.speed;
      elh.piv.visible = currentMode !== 'day';
    }
    for (const tl of trafficLights) {
      const cyc = (t + tl.phase) % 16.0;
      // Authentic Russian GOST sequence: 0..7 Green, 7..9 Yellow, 9..15 Red, 15..16 Red+Yellow
      const isGreen = cyc < 7.0;
      const isYellow = (cyc >= 7.0 && cyc < 9.0) || cyc >= 15.0;
      const isRed = cyc >= 9.0;
      tl.rMat.color.setHex(isRed ? 0xff2838 : 0x2a0c10);
      tl.yMat.color.setHex(isYellow ? 0xffc824 : 0x2a2008);
      tl.gMat.color.setHex(isGreen ? 0x22ff78 : 0x0a2614);
    }
    for (const sh of seaShips) {
      const a = t * sh.speed + sh.phase;
      sh.mesh.position.set(sh.cx + Math.cos(a) * sh.rad, sh.y + Math.sin(t * 1.3 + sh.phase) * 0.18, sh.cz + Math.sin(a) * sh.rad);
      sh.mesh.rotation.y = -a;
    }
    for (const cc of cableCars) {
      const u = (t * 0.055 + cc.phase) % 1;
      const p = u < 0.5 ? u * 2 : (1 - u) * 2;
      cc.mesh.position.set(-45 + p * 90, 14 + p * 46, -15 - p * 42);
    }
    for (const lb of ledBillboards) {
      if (currentMode !== 'day') {
        lb.mat.emissiveIntensity = 0.72 + 0.28 * Math.sin(t * 2.4 + lb.phase);
      }
    }
    const showBeams = currentMode === 'night' || currentMode === 'sunset';
    for (const sb of skyBeams) {
      sb.mesh.visible = showBeams;
      if (showBeams) {
        sb.mesh.rotation.x = Math.sin(t * 0.48 + sb.phase) * 0.32;
        sb.mesh.rotation.z = Math.cos(t * 0.39 + sb.phase * 1.2) * 0.32;
        sb.mat.opacity = currentMode === 'night' ? 0.095 : 0.045;
      }
    }
    const orbCol = new THREE.Color();
    for (const go of galitskyOrbs) {
      const hue = ((t * 0.05 + go.phase * 0.12) % 1 + 1) % 1;
      orbCol.setHSL(hue, 0.85, 0.62);
      if (go.ledRing) {
        go.ledRing.color.copy(orbCol);
        go.mesh.visible = currentMode !== 'day';
      } else {
        go.mat.emissive.copy(orbCol);
        go.mat.emissiveIntensity = currentMode === 'day' ? 0.18 : currentMode === 'night' ? 1.15 : 0.72;
        go.mesh.position.y = go.baseY + Math.sin(t * 1.8 + go.phase) * 0.14;
      }
    }
    if (krrJet) {
      // Smooth low-altitude takeoff & climb pass right over Airport KRR runway (yaw -0.92)!
      const cycle = (t * 0.042) % 1;
      const dist = -850 + cycle * 2600;
      const fwdX = -Math.sin(-0.92), fwdZ = -Math.cos(-0.92);
      const climbAlt = cycle < 0.25 ? 24 : 24 + Math.pow((cycle - 0.25) / 0.75, 1.35) * 165;
      krrJet.mesh.position.set(krrJet.cx + fwdX * dist, krrJet.cy + climbAlt, krrJet.cz + fwdZ * dist);
      krrJet.mesh.rotation.set(cycle < 0.25 ? 0.04 : 0.14, -0.92, 0);
      const strobeOn = Math.sin(t * 9) > 0.2;
      krrJet.navL.visible = strobeOn;
      krrJet.navR.visible = strobeOn;
    }
    if (krrRadar) krrRadar.rotation.y = t * 1.45;
    if (anapaWheel) {
      anapaWheel.rim.rotation.z = t * 0.18;
      anapaWheel.mat.color.setHSL((t * 0.07 + 0.5) % 1, 0.92, 0.62);
    }
    for (const bk of skyBeacons) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 3.4 + bk.phase);
      bk.mat.opacity = currentMode === 'day' ? 0.15 : (0.18 + pulse * 0.82);
    }
    for (const dp of seaDolphins) {
      const a = t * dp.speed + dp.phase;
      const leapPhase = (t * 2.4 + dp.phase * 2.1) % (Math.PI * 2);
      const leapY = Math.sin(leapPhase) > 0 ? Math.sin(leapPhase) * 2.35 : -0.75;
      dp.mesh.position.set(dp.cx + Math.cos(a) * dp.rad, dp.y + leapY, dp.cz + Math.sin(a) * dp.rad);
      dp.mesh.rotation.set(Math.cos(leapPhase) * 0.52, -a, 0);
    }
    for (const sb of seaBuoys) {
      sb.group.position.y = sb.baseY + Math.sin(t * 2.1 + sb.phase) * 0.22;
      sb.group.rotation.z = Math.sin(t * 1.7 + sb.phase) * 0.12;
      sb.lm.opacity = Math.sin(t * 4.5 + sb.phase) > 0 ? 0.98 : 0.15;
    }
    for (const sg of seaGulls) {
      const a = t * sg.speed + sg.phase;
      sg.mesh.position.set(sg.cx + Math.cos(a) * sg.rad, sg.cy + Math.sin(t * 1.4 + sg.phase) * 1.8, sg.cz + Math.sin(a) * sg.rad);
      sg.mesh.rotation.y = -a;
      const flap = Math.sin(t * 7.8 + sg.phase) * 0.48;
      sg.wl.rotation.z = flap;
      sg.wr.rotation.z = -flap;
    }
    if (lastochkaTrain) {
      const cyc = (t * 0.032) % 2;
      const u = cyc <= 1 ? cyc : (2 - cyc);
      const offset = -280 + u * 560;
      const fx = -Math.sin(1.48), fz = -Math.cos(1.48);
      lastochkaTrain.mesh.position.set(lastochkaTrain.cx + fx * offset, lastochkaTrain.cy, lastochkaTrain.cz + fz * offset);
      lastochkaTrain.winMat.emissiveIntensity = currentMode === 'day' ? 0.12 : 0.85;
    }
    if (krrRabbitStrobes.length) {
      const activeIdx = Math.floor(t * 14) % krrRabbitStrobes.length;
      for (const rs of krrRabbitStrobes) {
        rs.mat.opacity = rs.idx === activeIdx ? 0.98 : 0.14;
      }
    }
    if (parkWheelHalo) {
      parkWheelHalo.mesh.visible = currentMode !== 'day';
      if (parkWheelHalo.mesh.visible) {
        parkWheelHalo.mesh.rotation.z = t * 0.24;
        parkWheelHalo.mat.color.setHSL((t * 0.06) % 1, 0.92, 0.62);
        parkWheelHalo.mat.opacity = currentMode === 'night' ? 0.58 : 0.28;
      }
    }
  }

  return { root, fountainJets, setTimeMode, update };
}
