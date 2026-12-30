import * as THREE from './vendor/three-bundle.js';
import { makeGlowTexture } from './atmosphere.js?v=148';

const HEAD_POOL_MAT = new THREE.MeshBasicMaterial({
  map: makeGlowTexture('rgba(255, 242, 206, 0.55)', 'rgba(255, 224, 165, 0.16)'),
  transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
});
const TAIL_POOL_MAT = new THREE.MeshBasicMaterial({
  map: makeGlowTexture('rgba(255, 36, 22, 0.52)', 'rgba(220, 20, 14, 0.14)'),
  transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
});
const HEAD_POOL_GEO = new THREE.PlaneGeometry(3.4, 8.8);
HEAD_POOL_GEO.rotateX(-Math.PI / 2);
const TAIL_POOL_GEO = new THREE.PlaneGeometry(2.8, 4.4);
TAIL_POOL_GEO.rotateX(-Math.PI / 2);

const SHARED_GLASS = new THREE.MeshPhysicalMaterial({
  color: 0x09131f, metalness: 0.22, roughness: 0.04, clearcoat: 1.0, clearcoatRoughness: 0.04, transparent: true, opacity: 0.92,
});
const SHARED_TIRE = new THREE.MeshStandardMaterial({ color: 0x13161b, roughness: 0.84, metalness: 0.08 });
const SHARED_RIM = new THREE.MeshStandardMaterial({ color: 0xd0d8e2, roughness: 0.20, metalness: 0.92 });
const SHARED_TRIM = new THREE.MeshStandardMaterial({ color: 0x191d24, roughness: 0.42, metalness: 0.58 });
const SHARED_HEAD = new THREE.MeshBasicMaterial({ color: 0xfff5dc });
const SHARED_TAIL = new THREE.MeshBasicMaterial({ color: 0xff1e12 });
const SHARED_TAIL_DIM = new THREE.MeshBasicMaterial({ color: 0x4a0907 });
const SHARED_TAXI_SIGN = new THREE.MeshBasicMaterial({ color: 0xffc824 });
const SHARED_CHROME = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.14, metalness: 0.96 });
const SHARED_POLICE_BLUE = new THREE.MeshStandardMaterial({ color: 0x1652a8, roughness: 0.34, metalness: 0.25 });
const POLICE_STROBE_RED = new THREE.MeshBasicMaterial({ color: 0xff1e24 });
const POLICE_STROBE_BLUE = new THREE.MeshBasicMaterial({ color: 0x1c78ff });

// Authentic Yandex Go Krasnodar taxi checkered belt texture
const TAXI_CHECK_MAT = (() => {
  const c = document.createElement('canvas'); c.width = 256; c.height = 32;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f6bc18'; ctx.fillRect(0, 0, 256, 32);
  ctx.fillStyle = '#14161a';
  for (let i = 0; i < 16; i++) {
    ctx.fillRect(i * 16, (i % 2) * 10 + 4, 12, 10);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.32, metalness: 0.12 });
})();

// Authentic Krasnodar ДПС 123 patrol door emblem
const DPS_BADGE_MAT = (() => {
  const c = document.createElement('canvas'); c.width = 256; c.height = 48;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1652a8'; ctx.fillRect(0, 0, 256, 48);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 28px -apple-system, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('ДПС  ·  123', 128, 25);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.32, metalness: 0.12 });
})();

// Crisp Krasnodar Bus LED route destination display
const BUS_ROUTE_MAT = (() => {
  const c = document.createElement('canvas'); c.width = 256; c.height = 48;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#101418'; ctx.fillRect(0, 0, 256, 48);
  ctx.fillStyle = '#ff9c28';
  ctx.font = '800 26px -apple-system, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('2Е · ЦЕНТР · КРАСНАЯ', 128, 25);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: t });
})();
// Soft ambient occlusion ground contact shadow texture (glues vehicles onto asphalt so they NEVER look floating!)
const CONTACT_SHADOW_MAT = (() => {
  const s = 128, c = document.createElement('canvas'); c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(s * 0.5, s * 0.5, s * 0.12, s * 0.5, s * 0.5, s * 0.5);
  g.addColorStop(0.0, 'rgba(6, 9, 14, 0.72)');
  g.addColorStop(0.62, 'rgba(6, 9, 14, 0.42)');
  g.addColorStop(1.0, 'rgba(6, 9, 14, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const t = new THREE.CanvasTexture(c);
  return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false });
})();

// Authentic Krasnodar Russian license plate texture (123 RUS!)
const PLATE_MAT = (() => {
  const c = document.createElement('canvas'); c.width = 128; c.height = 32;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f2f4f8'; ctx.fillRect(0, 0, 128, 32);
  ctx.strokeStyle = '#181c22'; ctx.lineWidth = 3; ctx.strokeRect(2, 2, 124, 28);
  ctx.fillStyle = '#14181e'; ctx.fillRect(92, 2, 2, 28);
  ctx.font = '800 18px sans-serif'; ctx.textBaseline = 'middle';
  ctx.fillText('К 777 КК', 8, 17);
  ctx.font = '800 13px sans-serif';
  ctx.fillText('123', 98, 12);
  ctx.fillStyle = '#1a4ca8'; ctx.fillRect(100, 21, 18, 3);
  ctx.fillStyle = '#cc2824'; ctx.fillRect(100, 24, 18, 3);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: t });
})();
const PLATE_GEO = new THREE.PlaneGeometry(0.52, 0.13);

const SHARED_BUS_WIN = new THREE.MeshStandardMaterial({
  color: 0x1a2836, emissive: new THREE.Color(0xffb858), emissiveIntensity: 0.08, roughness: 0.12, metalness: 0.32, envMapIntensity: 0.85,
});
const SHARED_BUS_LED = new THREE.MeshBasicMaterial({ color: 0xff9220 });

const WHEEL_GEO = new THREE.CylinderGeometry(0.34, 0.34, 0.25, 16);
WHEEL_GEO.rotateZ(Math.PI / 2);
const RIM_GEO = new THREE.CylinderGeometry(0.22, 0.22, 0.265, 12);
RIM_GEO.rotateZ(Math.PI / 2);
const BUS_WHEEL_GEO = new THREE.CylinderGeometry(0.48, 0.48, 0.30, 16);
BUS_WHEEL_GEO.rotateZ(Math.PI / 2);

// Build smooth beveled side-profile extruded bodies (cached once per vehicle class!)
function makeProfileGeo(points, width, bevel = 0.13) {
  const sh = new THREE.Shape();
  sh.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    const p = points[i];
    if (p.length === 4) sh.quadraticCurveTo(p[0], p[1], p[2], p[3]);
    else sh.lineTo(p[0], p[1]);
  }
  sh.closePath();
  const innerW = Math.max(0.4, width - bevel * 2);
  const g = new THREE.ExtrudeGeometry(sh, {
    depth: innerW,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.85,
    bevelSegments: 4,
    curveSegments: 14,
  });
  // Extrude is in XY (+Z depth); rotateY(-PI/2) maps profile X -> +Z (-front .. +rear) and depth Z -> -X (width)!
  g.translate(0, 0, -innerW * 0.5);
  g.rotateY(-Math.PI / 2);
  g.computeVertexNormals();
  return g;
}

// Smooth aerodynamic silhouettes (profile coords: x = z-along-car [-front..+back], y = height)
const SEDAN_BODY_GEO = makeProfileGeo([
  [-2.22, 0.36],
  [-2.26, 0.68, -2.02, 0.82],   // curved front bumper & hood lip
  [-1.45, 0.90, -1.06, 0.96],   // sleek sloped hood
  [-0.78, 1.24, -0.45, 1.44],   // raked windshield
  [0.10, 1.49, 0.62, 1.43],     // curved roofline
  [1.06, 1.24, 1.48, 1.00],     // fastback rear glass
  [1.92, 0.98, 2.18, 0.92],     // trunk deck
  [2.26, 0.72, 2.20, 0.36],     // rear bumper
], 1.84, 0.13);

const SEDAN_GLASS_GEO = makeProfileGeo([
  [-1.00, 0.97],
  [-0.74, 1.22, -0.43, 1.40],
  [0.10, 1.44, 0.58, 1.39],
  [1.00, 1.20, 1.38, 0.99],
], 1.56, 0.05);

const SUV_BODY_GEO = makeProfileGeo([
  [-2.28, 0.42],
  [-2.32, 0.82, -2.10, 1.04],   // tall SUV nose
  [-1.55, 1.12, -1.12, 1.15],   // hood
  [-0.86, 1.48, -0.58, 1.72],   // windshield
  [0.35, 1.76, 1.58, 1.72],     // long SUV roof
  [1.92, 1.55, 2.16, 1.18],     // angled tailgate
  [2.26, 0.82, 2.22, 0.42],     // rear bumper
], 1.96, 0.14);

const SUV_GLASS_GEO = makeProfileGeo([
  [-1.04, 1.16],
  [-0.80, 1.46, -0.54, 1.66],
  [0.45, 1.69, 1.54, 1.65],
  [1.82, 1.46, 2.02, 1.16],
], 1.70, 0.05);

const VAN_BODY_GEO = makeProfileGeo([
  [-2.42, 0.40],
  [-2.46, 0.82, -2.26, 1.06],
  [-1.92, 1.15, -1.68, 1.22],
  [-1.40, 1.76, -1.06, 2.14],
  [0.65, 2.18, 2.28, 2.14],
  [2.44, 1.98, 2.44, 0.40],
], 2.02, 0.13);

const BUS_BODY_GEO = makeProfileGeo([
  [-5.05, 0.46],
  [-5.12, 1.40, -4.96, 2.78],
  [-4.80, 2.98, 4.88, 2.98],
  [5.08, 2.86, 5.06, 0.46],
], 2.48, 0.12);

const PAINT_CACHE = new Map();
function getPaintMat(hex) {
  if (!PAINT_CACHE.has(hex)) {
    PAINT_CACHE.set(hex, new THREE.MeshPhysicalMaterial({
      color: hex, metalness: 0.76, roughness: 0.18, clearcoat: 1.0, clearcoatRoughness: 0.06,
    }));
  }
  return PAINT_CACHE.get(hex);
}

function addWheels(group, xs, zs, y, isBus = false) {
  const wheels = [];
  const geo = isBus ? BUS_WHEEL_GEO : WHEEL_GEO;
  const hubGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.28, 8);
  hubGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.27, 0.36, 0.055);
  for (const x of xs) {
    for (const z of zs) {
      const wg = new THREE.Group();
      wg.position.set(x, y, z);
      wg.add(new THREE.Mesh(geo, SHARED_TIRE));
      if (!isBus) {
        wg.add(new THREE.Mesh(RIM_GEO, SHARED_TRIM));
        wg.add(new THREE.Mesh(hubGeo, SHARED_CHROME));
        for (let s = 0; s < 3; s++) {
          const sp = new THREE.Mesh(spokeGeo, SHARED_RIM);
          sp.rotation.x = (s / 3) * Math.PI;
          wg.add(sp);
        }
      } else {
        const busRim = new THREE.Mesh(RIM_GEO, SHARED_RIM);
        busRim.scale.set(1.2, 1.35, 1.35);
        wg.add(busRim);
      }
      group.add(wg);
      wheels.push(wg);
    }
  }
  return wheels;
}

export function setVehicleTimeMode(mode) {
  const isNight = mode === 'night';
  const isSunset = mode === 'sunset';
  HEAD_POOL_MAT.opacity = isNight ? 0.16 : isSunset ? 0.08 : 0.0;
  TAIL_POOL_MAT.opacity = isNight ? 0.24 : isSunset ? 0.10 : 0.0;
  SHARED_BUS_WIN.emissiveIntensity = isNight ? 0.72 : isSunset ? 0.36 : 0.04;
}

/** Animate alternating red/blue police DPS strobe lightbars once per frame */
export function updateVehicleFX(t) {
  const phase = Math.floor(t * 7.5) % 2 === 0;
  POLICE_STROBE_RED.color.setHex(phase ? 0xff2228 : 0x3a080a);
  POLICE_STROBE_BLUE.color.setHex(phase ? 0x0a1c44 : 0x2488ff);
}

/** Helper: crisp side wing mirrors + B-pillar window dividers + dual chrome exhausts */
function addCarMicroDetails(g, halfW, mirrorY, mirrorZ, pillarY, pillarZ, rearZ, isSuv = false) {
  // Wing mirrors (left & right)
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.10), SHARED_TRIM);
    arm.position.set(sx * (halfW + 0.05), mirrorY, mirrorZ); g.add(arm);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.15), SHARED_TRIM);
    cap.position.set(sx * (halfW + 0.13), mirrorY + 0.02, mirrorZ + 0.03); g.add(cap);
    // Crisp dark B-pillar dividing front & rear side windows
    const bp = new THREE.Mesh(new THREE.BoxGeometry(0.06, isSuv ? 0.48 : 0.40, 0.11), SHARED_TRIM);
    bp.position.set(sx * (halfW - 0.04), pillarY, pillarZ); g.add(bp);
    // Dual chrome exhaust tips tucked into rear diffuser
    const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.18, 8), SHARED_CHROME);
    ex.rotation.x = Math.PI * 0.5;
    ex.position.set(sx * (halfW * 0.64), 0.36, rearZ + 0.02); g.add(ex);
  }
  // Rear lower dark bumper diffuser
  const diff = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.62, 0.16, 0.08), SHARED_TRIM);
  diff.position.set(0, 0.38, rearZ); g.add(diff);
}

export function buildVehicle(kind, bodyHex, lightsOn = true) {
  const g = new THREE.Group();
  const paint = getPaintMat(bodyHex);
  const headMat = lightsOn ? SHARED_HEAD : SHARED_TRIM;
  const tailMat = lightsOn ? SHARED_TAIL : SHARED_TAIL_DIM;
  let wheels = [];

  if (kind === 'bus') {
    g.add(new THREE.Mesh(BUS_BODY_GEO, getPaintMat(0xdde6ef)));
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.50, 0.42, 10.0), getPaintMat(0x1f6b48));
    stripe.position.set(0, 0.85, 0); g.add(stripe);
    const sideWins = new THREE.Mesh(new THREE.BoxGeometry(2.50, 1.12, 8.6), SHARED_BUS_WIN);
    sideWins.position.set(0, 2.02, 0.20); g.add(sideWins);
    // Vertical bus window pillar mullions + passenger door seams
    for (let bz = -3.4; bz <= 3.8; bz += 1.44) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(2.52, 1.14, 0.08), SHARED_TRIM);
      m.position.set(0, 2.02, bz); g.add(m);
    }
    const frontWin = new THREE.Mesh(new THREE.BoxGeometry(2.22, 1.38, 0.12), SHARED_GLASS);
    frontWin.position.set(0, 2.02, -5.06); g.add(frontWin);
    const routeBoard = new THREE.Mesh(new THREE.PlaneGeometry(1.58, 0.28), BUS_ROUTE_MAT);
    routeBoard.position.set(0, 2.76, -5.12); routeBoard.rotation.y = Math.PI; g.add(routeBoard);
    // Rooftop AC pods + wide bus side mirrors
    for (const az of [-2.1, 1.8]) {
      const ac = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.26, 2.2), getPaintMat(0xc8d2dc));
      ac.position.set(0, 3.08, az); g.add(ac);
    }
    for (const sx of [-1.32, 1.32]) {
      const mir = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.14), SHARED_TRIM);
      mir.position.set(sx, 2.15, -4.92); g.add(mir);
    }
    [-0.92, 0.92].forEach(x => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.08), headMat);
      hl.position.set(x, 0.85, -5.12); g.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.08), tailMat);
      tl.position.set(x, 1.05, 5.10); g.add(tl);
    });
    wheels = addWheels(g, [-1.14, 1.14], [-3.15, 2.95], 0.48, true);
  } else if (kind === 'van' || kind === 'ambulance') {
    const isAmb = kind === 'ambulance';
    g.add(new THREE.Mesh(VAN_BODY_GEO, isAmb ? getPaintMat(0xf4f7fc) : paint));
    const ws = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.86, 0.12), SHARED_GLASS);
    ws.position.set(0, 1.66, -1.52); ws.rotation.x = -0.42; g.add(ws);
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.62, 1.45), SHARED_GLASS);
    sideGlass.position.set(0, 1.72, -0.78); g.add(sideGlass);
    if (isAmb) {
      const redMat = getPaintMat(0xe6242c);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.24, 4.78), redMat);
      stripe.position.set(0, 1.08, 0); g.add(stripe);
      for (const sx of [-1.04, 1.04]) {
        const cV = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.56, 0.16), redMat);
        cV.position.set(sx, 1.56, 0.85); g.add(cV);
        const cH = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.56), redMat);
        cH.position.set(sx, 1.56, 0.85); g.add(cH);
      }
      const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.12, 0.28), SHARED_TRIM);
      barBase.position.set(0, 2.34, -0.65); g.add(barBase);
      const lbL = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.24), POLICE_STROBE_BLUE);
      lbL.position.set(-0.34, 2.40, -0.65); g.add(lbL);
      const lbR = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.24), POLICE_STROBE_BLUE);
      lbR.position.set(0.34, 2.40, -0.65); g.add(lbR);
    }
    // Front black grille + van bumper + side cargo trim + rear barn door seam
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.32, 0.08), SHARED_TRIM);
    grille.position.set(0, 0.78, -2.44); g.add(grille);
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.48, 0.06), SHARED_TRIM);
    seam.position.set(0, 1.24, 2.45); g.add(seam);
    addCarMicroDetails(g, 1.01, 1.38, -1.48, 1.66, -0.65, 2.44, true);
    [-0.72, 0.72].forEach(x => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.15, 0.08), headMat);
      hl.position.set(x, 0.84, -2.44); g.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.44, 0.08), tailMat);
      tl.position.set(x, 1.04, 2.44); g.add(tl);
    });
    wheels = addWheels(g, [-0.94, 0.94], [-1.52, 1.56], 0.35);
  } else if (kind === 'suv' || kind === 'omon') {
    const isOmon = kind === 'omon';
    g.add(new THREE.Mesh(SUV_BODY_GEO, isOmon ? getPaintMat(0x141820) : paint));
    const gl = new THREE.Mesh(SUV_GLASS_GEO, SHARED_GLASS);
    gl.scale.set(1.16, 1.01, 1.02); g.add(gl);
    // SUV roof luggage rails, rear roof spoiler, chrome-slatted grille & black fender flares!
    for (const sx of [-0.68, 0.68]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 2.05), isOmon ? SHARED_TRIM : SHARED_CHROME);
      rail.position.set(sx, 1.84, 0.45); g.add(rail);
    }
    if (isOmon) {
      const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.08, 0.28), SHARED_TRIM);
      barBase.position.set(0, 1.88, -0.15); g.add(barBase);
      const redS = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.14, 0.26), POLICE_STROBE_RED);
      redS.position.set(-0.34, 1.96, -0.15); g.add(redS);
      const blueS = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.14, 0.26), POLICE_STROBE_BLUE);
      blueS.position.set(0.34, 1.96, -0.15); g.add(blueS);
      const bullbar = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.48, 0.14), SHARED_TRIM);
      bullbar.position.set(0, 0.78, -2.44); g.add(bullbar);
    }
    const rSpoiler = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.09, 0.28), SHARED_TRIM);
    rSpoiler.position.set(0, 1.78, 1.94); g.add(rSpoiler);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.34, 0.10), SHARED_TRIM);
    grille.position.set(0, 0.84, -2.38); g.add(grille);
    const gBar = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.06, 0.12), isOmon ? SHARED_TRIM : SHARED_CHROME);
    gBar.position.set(0, 0.90, -2.40); g.add(gBar);
    const skid = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.14, 0.10), SHARED_RIM);
    skid.position.set(0, 0.46, -2.38); g.add(skid);
    addCarMicroDetails(g, 0.99, 1.24, -0.82, 1.44, 0.22, 2.34, true);
    [-0.72, 0.72].forEach(x => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.10), headMat);
      hl.position.set(x, 0.96, -2.36); g.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.10), tailMat);
      tl.position.set(x, 1.06, 2.33); g.add(tl);
    });
    if (lightsOn) {
      const suvBar = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.045, 0.08), tailMat);
      suvBar.position.set(0, 1.06, 2.34); g.add(suvBar);
    }
    wheels = addWheels(g, [-0.94, 0.94], [-1.42, 1.44], 0.36);
  } else {
    const isTaxi = kind === 'taxi';
    const isPolice = kind === 'police';
    const isSport = kind === 'sport';
    g.add(new THREE.Mesh(SEDAN_BODY_GEO, (isTaxi || isPolice) ? getPaintMat(0xf4f6fa) : paint));
    const gl = new THREE.Mesh(SEDAN_GLASS_GEO, SHARED_GLASS);
    gl.scale.set(1.16, 0.99, 1.01); g.add(gl);
    if (isSport) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.08, 0.30), SHARED_TRIM);
      wing.position.set(0, 1.08, 2.02); g.add(wing);
      for (const sx of [-0.62, 0.62]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.18), SHARED_TRIM);
        strut.position.set(sx, 0.94, 2.02); g.add(strut);
      }
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.02, 4.25), SHARED_CHROME);
      stripe.position.set(0, 0.92, -0.05); g.add(stripe);
    }

    // Front radiator grille with chrome slat + emblem
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.24, 0.08), SHARED_TRIM);
    grille.position.set(0, 0.66, -2.24); g.add(grille);
    const cBar = new THREE.Mesh(new THREE.BoxGeometry(1.00, 0.045, 0.10), SHARED_CHROME);
    cBar.position.set(0, 0.70, -2.25); g.add(cBar);

    if (isTaxi) {
      // Authentic Yandex Go Krasnodar taxi livery + checkered belt + glowing roof lightbox
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.22, 4.30), TAXI_CHECK_MAT);
      stripe.position.set(0, 0.58, 0); g.add(stripe);
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.24), lightsOn ? SHARED_TAXI_SIGN : SHARED_TRIM);
      sign.position.set(0, 1.56, 0.05); g.add(sign);
    } else if (isPolice) {
      // Authentic Russian DPS 123 Patrol Sedan with blue livery + animated red/blue strobe lightbar!
      const pStripe = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.24, 4.28), SHARED_POLICE_BLUE);
      pStripe.position.set(0, 0.60, 0); g.add(pStripe);
      for (const sx of [-0.945, 0.945]) {
        const badge = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.22), DPS_BADGE_MAT);
        badge.position.set(sx, 0.60, 0.0);
        badge.rotation.y = sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        g.add(badge);
      }
      const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.07, 0.26), SHARED_TRIM);
      barBase.position.set(0, 1.51, 0.04); g.add(barBase);
      const redStrobe = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.13, 0.24), POLICE_STROBE_RED);
      redStrobe.position.set(-0.30, 1.59, 0.04); g.add(redStrobe);
      const blueStrobe = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.13, 0.24), POLICE_STROBE_BLUE);
      blueStrobe.position.set(0.30, 1.59, 0.04); g.add(blueStrobe);
    }

    addCarMicroDetails(g, 0.94, 1.02, -0.78, 1.22, 0.12, 2.31, false);

    [-0.66, 0.66].forEach(x => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.10), headMat);
      hl.position.set(x, 0.72, -2.32); g.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.10), tailMat);
      tl.position.set(x, 0.80, 2.32); g.add(tl);
    });
    if (!isTaxi && !isPolice && lightsOn) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.04, 0.08), tailMat);
      bar.position.set(0, 0.80, 2.33); g.add(bar);
    }
    wheels = addWheels(g, [-0.89, 0.89], [-1.38, 1.40], 0.34);
  }

  // Cast shadows on vehicle hull + soft AO ground contact shadow + Krasnodar 123 RUS plates!
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const shW = kind === 'bus' ? 3.2 : 2.45;
  const shL = kind === 'bus' ? 11.2 : 5.15;
  const shPlane = new THREE.Mesh(new THREE.PlaneGeometry(shW, shL), CONTACT_SHADOW_MAT);
  shPlane.rotation.x = -Math.PI * 0.5;
  shPlane.position.y = 0.032;
  g.add(shPlane);

  const pzF = kind === 'bus' ? -5.18 : (kind === 'van' || kind === 'ambulance') ? -2.54 : (kind === 'suv' || kind === 'omon') ? -2.42 : -2.35;
  const pzR = kind === 'bus' ?  5.16 : (kind === 'van' || kind === 'ambulance') ?  2.54 : (kind === 'suv' || kind === 'omon') ?  2.36 :  2.35;
  const pyP = kind === 'bus' ? 0.62 : 0.56;
  const pF = new THREE.Mesh(PLATE_GEO, PLATE_MAT);
  pF.position.set(0, pyP, pzF); pF.rotation.y = Math.PI; g.add(pF);
  const pR = new THREE.Mesh(PLATE_GEO, PLATE_MAT);
  pR.position.set(0, pyP, pzR); g.add(pR);

  if (lightsOn) {
    const zF = kind === 'bus' ? -8.8 : -6.0;
    const zR = kind === 'bus' ? 6.6 : 3.7;
    const hPool = new THREE.Mesh(HEAD_POOL_GEO, HEAD_POOL_MAT);
    hPool.position.set(0, 0.045, zF);
    g.add(hPool);
    const tPool = new THREE.Mesh(TAIL_POOL_GEO, TAIL_POOL_MAT);
    tPool.position.set(0, 0.045, zR);
    g.add(tPool);
  }

  return { car: g, wheels };
}

function polylineLength(pts) {
  let len = 0;
  for (let i = 0; i < pts.length - 1; i++) len += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
  return len;
}

export function samplePolylineOffset(pts, targetDist, laneOffset = 0) {
  let acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const dx = b[0] - a[0], dz = b[1] - a[1], seg = Math.hypot(dx, dz);
    if (acc + seg >= targetDist || i === pts.length - 2) {
      const u = seg > 0.01 ? Math.max(0, Math.min(1, (targetDist - acc) / seg)) : 0;
      const nx = seg > 0.01 ? (-dz / seg) : 0;
      const nz = seg > 0.01 ? (dx / seg) : 0;
      return {
        x: a[0] + dx * u + nx * laneOffset,
        z: a[1] + dz * u + nz * laneOffset,
        yaw: Math.atan2(-dx, -dz),
      };
    }
    acc += seg;
  }
  return { x: pts[0][0], z: pts[0][1], yaw: 0 };
}

const CAR_COLORS = [0xe8ecf2, 0x161b22, 0x384352, 0x8e1b22, 0x1e3858, 0x626b75, 0x22463a, 0xb89458];
const TRAFFIC_KINDS = ['sedan', 'suv', 'taxi', 'sedan', 'suv', 'van', 'taxi', 'bus'];

export function spawnCityTraffic(scene, osmRoads) {
  const traffic = [];
  const axCos = Math.cos(0.23), axSin = Math.sin(0.23);

  // 1. Dedicated dense Krasnaya St two-carriageway flow right past the Triumphal Arch & storefronts
  const eastLane = [];
  const westLane = [];
  for (let s = 320; s >= -320; s -= 20) {
    eastLane.push([-s * axSin + 21.5 * axCos, s * axCos + 21.5 * axSin]);
    westLane.push([-s * axSin - 19.5 * axCos, s * axCos - 19.5 * axSin]);
  }
  const eastLen = polylineLength(eastLane);
  const westLen = polylineLength(westLane);
  const krasnayaSpecs = [
    { pts: eastLane, len: eastLen, dir: 1,  dist: 245, kind: 'taxi',  col: 0xf2f4f8, sp: 10.5 },
    { pts: eastLane, len: eastLen, dir: 1,  dist: 120, kind: 'bus',   col: 0xdde6ef, sp: 8.2  },
    { pts: eastLane, len: eastLen, dir: 1,  dist: 430, kind: 'sedan', col: 0x8e1b22, sp: 10.8 },
    { pts: westLane, len: westLen, dir: -1, dist: 270, kind: 'suv',   col: 0xe8ecf2, sp: 10.4 },
    { pts: westLane, len: westLen, dir: -1, dist: 440, kind: 'sedan', col: 0x1e3858, sp: 10.1 },
    { pts: westLane, len: westLen, dir: -1, dist: 140, kind: 'taxi',  col: 0xf2f4f8, sp: 11.0 },
  ];
  for (const ks of krasnayaSpecs) {
    const { car, wheels } = buildVehicle(ks.kind, ks.col, true);
    scene.add(car);
    traffic.push({
      mesh: car, wheels, pts: ks.pts, len: ks.len, laneOff: 0,
      dist: ks.dist % ks.len, speed: ks.sp, dir: ks.dir,
    });
  }

  // 2. Additional AI traffic on surrounding major OSM roads
  const candidates = [];
  for (const r of osmRoads) {
    if (r.w < 7.0 || !r.pts || r.pts.length < 2) continue;
    const len = polylineLength(r.pts);
    if (len < 65) continue;
    if ((r.name || '').includes('Красная')) continue;
    candidates.push({ pts: r.pts, len, w: r.w, name: r.name || '' });
  }
  candidates.sort((a, b) => b.len - a.len);

  let idx = 0;
  for (const mr of candidates.slice(0, 12)) {
    const carsOnRoad = 1;
    for (let c = 0; c < carsOnRoad && traffic.length < 18; c++) {
      const kind = TRAFFIC_KINDS[idx % TRAFFIC_KINDS.length];
      const color = CAR_COLORS[idx % CAR_COLORS.length];
      const dir = (idx % 2 === 0) ? 1 : -1;
      const laneOff = dir * Math.min(2.3, mr.w * 0.24);
      const { car, wheels } = buildVehicle(kind, color, true);
      scene.add(car);
      traffic.push({
        mesh: car, wheels, pts: mr.pts, len: mr.len, laneOff,
        dist: ((c + 0.35) / carsOnRoad) * mr.len,
        speed: kind === 'bus' ? 7.2 : (8.5 + (idx % 5) * 1.35),
        dir,
      });
      idx++;
    }
  }
  return traffic;
}

export function spawnParkedCars(scene, osmRoads, junctions = [], crossings = []) {
  const parkedKinds = ['sedan', 'suv', 'sedan', 'taxi', 'suv', 'van'];
  const blocked = [];
  for (const [jx, jz] of junctions) blocked.push([jx, jz, 16.0]);
  for (const cr of crossings) {
    if (cr.pts && cr.pts.length) blocked.push([cr.pts[0][0], cr.pts[0][1], 8.5]);
  }
  blocked.push([18.0, 36.0, 14.0]);

  let count = 0;
  const maxParked = 34;
  const placed = [];
  const parkedColliders = [];

  // 1. Prioritize curbside parking bays along Krasnaya Street right beside storefronts
  const axCos = Math.cos(0.23), axSin = Math.sin(0.23);
  for (let s = -220; s <= 220 && count < 18; s += 26) {
    if (Math.abs(s) < 16) continue;
    for (const lat of [27.5, -24.5]) {
      const px = -s * axSin + lat * axCos;
      const pz = s * axCos + lat * axSin;
      if (blocked.some(([bx, bz, rad]) => Math.hypot(px - bx, pz - bz) < rad)) continue;
      if (placed.some(([ox, oz]) => Math.hypot(px - ox, pz - oz) < 7.0)) continue;
      const kind = parkedKinds[count % parkedKinds.length];
      const color = CAR_COLORS[(count * 3 + 1) % CAR_COLORS.length];
      const { car } = buildVehicle(kind, color, false);
      const yaw = lat > 0 ? -0.23 : (-0.23 + Math.PI);
      car.position.set(px, 0, pz);
      car.rotation.y = yaw;
      scene.add(car);
      placed.push([px, pz]);
      parkedColliders.push({ x: px, z: pz, yaw, halfW: 0.98, halfL: 2.30 });
      count++;
    }
  }

  // 2. Remaining parked cars on surrounding streets
  const sortedRoads = [...osmRoads].sort((a, b) => ((b.name || '').includes('Красная') ? 1 : 0) - ((a.name || '').includes('Красная') ? 1 : 0));
  for (const r of sortedRoads) {
    if (count >= maxParked) break;
    if (r.w < 7.5 || !r.pts || r.pts.length < 2) continue;
    const len = polylineLength(r.pts);
    if (len < 45) continue;
    const curbOff = r.w * 0.5 - 1.15;
    for (let d = 14; d < len - 14 && count < maxParked; d += 17.5) {
      const side = (count % 2 === 0) ? 1 : -1;
      const p = samplePolylineOffset(r.pts, d, side * curbOff);
      if (Math.abs(p.x) > 260 || Math.abs(p.z) > 460) continue;
      if (blocked.some(([bx, bz, rad]) => Math.hypot(p.x - bx, p.z - bz) < rad)) continue;
      if (placed.some(([px, pz]) => Math.hypot(p.x - px, p.z - pz) < 7.2)) continue;

      const kind = parkedKinds[count % parkedKinds.length];
      const color = CAR_COLORS[(count * 3 + 1) % CAR_COLORS.length];
      const { car } = buildVehicle(kind, color, false);
      const yaw = p.yaw + (side < 0 ? Math.PI : 0);
      car.position.set(p.x, 0, p.z);
      car.rotation.y = yaw;
      scene.add(car);
      placed.push([p.x, p.z]);
      parkedColliders.push({ x: p.x, z: p.z, yaw, halfW: 0.98, halfL: 2.30 });
      count++;
    }
  }
  return parkedColliders;
}
