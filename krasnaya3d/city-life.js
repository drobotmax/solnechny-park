import * as THREE from './vendor/three-bundle.js';
import { mergeGeometries } from './vendor/three-bundle.js';
import { buildVehicle, setVehicleTimeMode, updateVehicleFX, samplePolylineOffset } from './vehicles.js?v=167';
import { getSignalState } from './street-details.js?v=167';
import { PARK_TO_WORLD_Z, KRASNAYA_WORLD_X, KRASNAYA_WORLD_Z } from './elevation.js?v=167';

const BRAKE_GLOW_MAT = new THREE.MeshBasicMaterial({ color: 0xff1e12 });
const BRAKE_BAR_GEO = new THREE.BoxGeometry(1.55, 0.14, 0.08);
const BUS_BRAKE_GEO = new THREE.BoxGeometry(2.10, 0.22, 0.08);

const CAR_COLORS = [0x1c2838, 0xd4dae2, 0x3b4450, 0x8e2428, 0x1e4a7c, 0x565c64, 0xc2b8a4, 0x264c3e, 0xd93828, 0xf2b824];
const CAR_KINDS = ['sedan', 'suv', 'taxi', 'police', 'sport', 'van', 'ambulance', 'bus', 'taxi', 'suv', 'sport', 'sedan'];
const PARKED_KINDS = ['sedan', 'suv', 'sedan', 'van', 'suv', 'taxi'];
const JACKET_COLORS = [0x2a3b52, 0x7c2e2e, 0x2f5440, 0x4b4258, 0xa8743c, 0x242830, 0xb8b2a6, 0x365b78];
const PANTS_COLORS = [0x1e242e, 0x2b323e, 0x3a3530, 0x181c22];

function makeTramLedTex(routeNum) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 48;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#12161c';
  ctx.fillRect(0, 0, 128, 48);
  ctx.fillStyle = '#ffae34';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 34px -apple-system, sans-serif';
  ctx.fillText(String(routeNum), 64, 25);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Crushed-stone ballast + concrete sleepers texture for Krasnodar tramway beds */
function makeTramBallastTex() {
  const w = 128, h = 128;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#4e4c49';
  ctx.fillRect(0, 0, w, h);
  let rng = 7711;
  const rand = () => { rng = (rng * 1664525 + 1013904223) >>> 0; return rng / 4294967296; };
  // Crushed gravel aggregate
  for (let i = 0; i < 900; i++) {
    const shade = Math.round(52 + rand() * 58);
    ctx.fillStyle = `rgb(${shade},${shade - 2},${shade - 4})`;
    ctx.fillRect(rand() * w, rand() * h, 2 + rand() * 3, 2 + rand() * 3);
  }
  // Concrete/wood sleepers spaced evenly along V
  for (let y = 8; y < h; y += 32) {
    ctx.fillStyle = 'rgba(20, 18, 16, 0.45)';
    ctx.fillRect(10, y + 10, w - 20, 4);
    ctx.fillStyle = '#7c766e';
    ctx.fillRect(10, y, w - 20, 10);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(12, y + 1, w - 24, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Push a ribbon quad strip along world polyline hugging elevation */
function appendWorldRibbon(pos, norm, uv, pts, width, elevation, yOff, vScale, uRepeat = false, latOffset = 0) {
  const half = width * 0.5;
  let dist = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    if (len < 0.2) continue;
    const perpX = -dz / len, perpZ = dx / len;
    const ox = perpX * latOffset, oz = perpZ * latOffset;
    const nx = perpX * half, nz = perpZ * half;

    const steps = Math.max(1, Math.ceil(len / 12.0));
    for (let s = 0; s < steps; s++) {
      const t0 = s / steps, t1 = (s + 1) / steps;
      const p0x = a[0] + dx * t0 + ox, p0z = a[1] + dz * t0 + oz;
      const p1x = a[0] + dx * t1 + ox, p1z = a[1] + dz * t1 + oz;
      const segLen = len / steps;

      const ax0 = p0x - nx, az0 = p0z - nz;
      const ax1 = p0x + nx, az1 = p0z + nz;
      const bx0 = p1x - nx, bz0 = p1z - nz;
      const bx1 = p1x + nx, bz1 = p1z + nz;

      const y00 = (elevation ? elevation.heightWorld(ax0, az0) : 0) + yOff;
      const y01 = (elevation ? elevation.heightWorld(ax1, az1) : 0) + yOff;
      const y10 = (elevation ? elevation.heightWorld(bx0, bz0) : 0) + yOff;
      const y11 = (elevation ? elevation.heightWorld(bx1, bz1) : 0) + yOff;

      const v0 = dist * vScale, v1 = (dist + segLen) * vScale;
      const u1 = uRepeat ? width * vScale : 1;

      // CCW from +Y so tram ballast, concrete sleepers & twin steel rails face UP (+Y)!
      pos.push(
        ax0, y00, az0,  ax1, y01, az1,  bx1, y11, bz1,
        ax0, y00, az0,  bx1, y11, bz1,  bx0, y10, bz0
      );
      for (let k = 0; k < 6; k++) norm.push(0, 1, 0);
      uv.push(0, v0, u1, v0, u1, v1, 0, v0, u1, v1, 0, v1);
      dist += segLen;
    }
  }
}

/** Build authentic 3D Krasnodar tramway infrastructure: ballast + sleepers + twin 1524mm steel rails + catenary poles & wires */
function buildTramwayInfrastructure(parent, routesWorld, elevation) {
  const infra = new THREE.Group();
  parent.add(infra);

  const bedPos = [], bedNorm = [], bedUv = [];
  const railPos = [], railNorm = [], railUv = [];
  const wirePos = [], wireNorm = [], wireUv = [];
  const poleAnchors = [];

  for (let rIdx = 0; rIdx < routesWorld.length; rIdx++) {
    const { pts, len } = routesWorld[rIdx];
    // 1. Crushed stone ballast + concrete sleepers bed (2.6m wide, clear above asphalt)
    appendWorldRibbon(bedPos, bedNorm, bedUv, pts, 2.60, elevation, 0.125, 0.34, false, 0);

    // 2. Two gleaming 1524mm Russian broad-gauge steel rails (+-0.76m from track center)
    appendWorldRibbon(railPos, railNorm, railUv, pts, 0.15, elevation, 0.165, 0.2, false, -0.76);
    appendWorldRibbon(railPos, railNorm, railUv, pts, 0.15, elevation, 0.165, 0.2, false,  0.76);

    // 3. Overhead contact wire ribbon (5.55m above track)
    appendWorldRibbon(wirePos, wireNorm, wireUv, pts, 0.055, elevation, 5.55, 0.1, false, 0);

    // 4. Catenary masts every ~44m along every even route (covers Stavropolskaya & Stasova corridors cleanly)
    if (rIdx % 2 === 0) {
      for (let d = 18; d < len - 18; d += 44) {
        const p = samplePolylineOffset(pts, d, 2.65);
        const gy = elevation ? elevation.heightWorld(p.x, p.z) : 0;
        poleAnchors.push({ x: p.x, y: gy, z: p.z, yaw: p.yaw });
      }
    }
  }

  if (bedPos.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(bedPos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(bedNorm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(bedUv, 2));
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({
      map: makeTramBallastTex(), roughness: 0.90, metalness: 0.04,
    }));
    m.receiveShadow = true;
    infra.add(m);
  }

  if (railPos.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(railPos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(railNorm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(railUv, 2));
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({
      color: 0xaeb6be, roughness: 0.24, metalness: 0.88, envMapIntensity: 0.85,
    }));
    m.receiveShadow = true;
    infra.add(m);
  }

  if (wirePos.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(wirePos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(wireNorm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(wireUv, 2));
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({
      color: 0x262c34, roughness: 0.42, metalness: 0.72, side: THREE.DoubleSide,
    }));
    infra.add(m);
  }

  if (poleAnchors.length) {
    // Tall steel catenary mast + double cantilevered cross-arm spanning over the tram tracks
    const mast = new THREE.CylinderGeometry(0.11, 0.16, 7.6, 6);
    mast.translate(0, 3.8, 0);
    const armTop = new THREE.BoxGeometry(4.4, 0.10, 0.10);
    armTop.translate(-2.1, 6.25, 0);
    const armBot = new THREE.BoxGeometry(4.1, 0.07, 0.07);
    armBot.translate(-1.95, 5.55, 0);
    const strut = new THREE.BoxGeometry(0.08, 0.80, 0.08);
    strut.translate(-2.65, 5.90, 0);
    const poleGeo = mergeGeometries([mast, armTop, armBot, strut], false);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x3b444e, roughness: 0.50, metalness: 0.62 });

    const inst = new THREE.InstancedMesh(poleGeo, poleMat, poleAnchors.length);
    inst.castShadow = true;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < poleAnchors.length; i++) {
      const a = poleAnchors[i];
      dummy.position.set(a.x, a.y - 0.1, a.z);
      dummy.rotation.set(0, a.yaw, 0);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    infra.add(inst);
  }
}

/** Photorealistic painted side & front livery/window textures for Krasnodar KTM-23 & Tatra T3 trams */
function makeTramSideTex(modern) {
  const w = 1024, h = 256;
  const col = document.createElement('canvas'); col.width = w; col.height = h;
  const ctx = col.getContext('2d');
  const em = document.createElement('canvas'); em.width = w; em.height = h;
  const ectx = em.getContext('2d');
  ectx.fillStyle = '#000000'; ectx.fillRect(0, 0, w, h);

  // Body livery: modern Krasnodar KTM-23 (pearl white + deep cobalt skirt/stripe) or classic Tatra T3 (crimson + warm cream)
  ctx.fillStyle = modern ? '#eaeef2' : '#efe3ca';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = modern ? '#17447a' : '#b22422';
  ctx.fillRect(0, h * 0.58, w, h * 0.42);
  ctx.fillStyle = modern ? '#2a6bb8' : '#d6a446';
  ctx.fillRect(0, h * 0.55, w, 9);
  ctx.fillStyle = '#242930';
  ctx.fillRect(0, h * 0.90, w, h * 0.10);

  // 7 dark tinted panoramic passenger windows + 3 double-leaf boarding doors with subtle interior depth & mullions
  const bays = 9;
  const bw = (w - 48) / bays;
  for (let i = 0; i < bays; i++) {
    const x = 24 + i * bw + 6;
    const isDoor = (i === 0 || i === 4 || i === 8);
    const wy = 24;
    const wh = isDoor ? h * 0.72 : h * 0.42;
    const ww = bw - 12;

    // Dark rubber gasket frame
    ctx.fillStyle = '#181c22';
    ctx.fillRect(x - 3, wy - 3, ww + 6, wh + 6);

    // Realistic shaded dark tinted glass gradient (NOT flat yellow!)
    const g = ctx.createLinearGradient(x, wy, x, wy + wh);
    g.addColorStop(0, '#182430');
    g.addColorStop(0.55, '#253848');
    g.addColorStop(1, '#121a22');
    ctx.fillStyle = g;
    ctx.fillRect(x, wy, ww, wh);

    // Subtle diagonal daylight sky reflection sheen
    ctx.fillStyle = 'rgba(205,228,248,0.14)';
    ctx.beginPath();
    ctx.moveTo(x + 4, wy + 4); ctx.lineTo(x + ww * 0.48, wy + 4);
    ctx.lineTo(x + ww * 0.18, wy + wh * 0.65); ctx.lineTo(x + 4, wy + wh * 0.65);
    ctx.closePath(); ctx.fill();

    // Door center seam & safety grab bar OR window top transom hopper
    ctx.fillStyle = '#14181e';
    if (isDoor) {
      ctx.fillRect(x + ww * 0.5 - 2, wy, 4, wh);
      ctx.fillStyle = '#f2c230';
      ctx.fillRect(x + 4, wy + wh - 10, ww - 8, 6);
    } else {
      ctx.fillRect(x, wy + 24, ww, 4);
    }

    // Warm golden cabin interior glow map (controlled by setTimeMode: 0.04 day, 0.85 night!)
    ectx.fillStyle = '#ffc66e';
    ectx.fillRect(x + 3, wy + 3, ww - 6, wh - 6);
  }

  const map = new THREE.CanvasTexture(col);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const emissiveMap = new THREE.CanvasTexture(em);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  return { map, emissiveMap };
}

function makeTramFrontTex(modern, routeNum) {
  const w = 256, h = 256;
  const col = document.createElement('canvas'); col.width = w; col.height = h;
  const ctx = col.getContext('2d');
  const em = document.createElement('canvas'); em.width = w; em.height = h;
  const ectx = em.getContext('2d');
  ectx.fillStyle = '#000000'; ectx.fillRect(0, 0, w, h);

  ctx.fillStyle = modern ? '#eaeef2' : '#efe3ca';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = modern ? '#17447a' : '#b22422';
  ctx.fillRect(0, h * 0.60, w, h * 0.40);
  // Dark front bumper skirt
  ctx.fillStyle = '#20242a';
  ctx.fillRect(0, h * 0.86, w, h * 0.14);

  // Glowing amber LED route display header box
  ctx.fillStyle = '#10141a';
  ctx.fillRect(42, 10, w - 84, 34);
  ctx.fillStyle = '#ffae34';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 24px -apple-system, sans-serif';
  ctx.fillText(`№ ${routeNum}`, w * 0.5, 28);
  ectx.fillStyle = '#ffae34';
  ectx.fillRect(58, 14, w - 116, 26);

  // Dark panoramic tinted windshield with subtle sky reflection + wiper blades!
  ctx.fillStyle = '#14181e';
  ctx.fillRect(16, 48, w - 32, 108);
  const wg = ctx.createLinearGradient(0, 52, 0, 152);
  wg.addColorStop(0, '#16222e'); wg.addColorStop(0.6, '#283d50'); wg.addColorStop(1, '#121820');
  ctx.fillStyle = wg;
  ctx.fillRect(22, 54, w - 44, 96);
  ctx.fillStyle = 'rgba(208,230,250,0.16)';
  ctx.beginPath(); ctx.moveTo(26, 58); ctx.lineTo(140, 58); ctx.lineTo(84, 146); ctx.lineTo(26, 146); ctx.closePath(); ctx.fill();
  // Windshield wipers
  ctx.strokeStyle = '#0e1116'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(76, 148); ctx.lineTo(116, 98); ctx.moveTo(180, 148); ctx.lineTo(142, 98); ctx.stroke();

  // Headlight pods + amber turn signals
  ctx.fillStyle = '#1a1e24';
  ctx.fillRect(20, 182, 46, 22); ctx.fillRect(w - 66, 182, 46, 22);
  ctx.fillStyle = '#fff5dc';
  ctx.fillRect(25, 186, 24, 14); ctx.fillRect(w - 49, 186, 24, 14);
  ctx.fillStyle = '#ff9d28';
  ctx.fillRect(51, 186, 11, 14); ctx.fillRect(w - 62, 186, 11, 14);
  ectx.fillStyle = '#fff2cc';
  ectx.fillRect(25, 186, 24, 14); ectx.fillRect(w - 49, 186, 24, 14);

  const map = new THREE.CanvasTexture(col);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const emissiveMap = new THREE.CanvasTexture(em);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  return { map, emissiveMap };
}

/** Iconic Krasnodar Tram (classic red/cream Tatra T3 or modern white/blue KTM-23) with photorealistic livery, dark tinted glass, AC pods & pantograph */
function buildKrasnodarTram(routeNum, modern = false) {
  const g = new THREE.Group();
  const sideTex = makeTramSideTex(modern);
  const frontTex = makeTramFrontTex(modern, routeNum);

  const sideMat = new THREE.MeshStandardMaterial({
    map: sideTex.map, emissiveMap: sideTex.emissiveMap, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.04,
    roughness: 0.34, metalness: 0.24, envMapIntensity: 0.72,
  });
  const frontMat = new THREE.MeshStandardMaterial({
    map: frontTex.map, emissiveMap: frontTex.emissiveMap, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.14,
    roughness: 0.30, metalness: 0.28, envMapIntensity: 0.78,
  });
  const roofMat = new THREE.MeshStandardMaterial({ color: modern ? 0xd2d8e0 : 0x565c64, roughness: 0.62, metalness: 0.24 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x20252c, roughness: 0.42, metalness: 0.72 });
  const acMat = new THREE.MeshStandardMaterial({ color: 0xe2e6ec, roughness: 0.48, metalness: 0.18 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2818 });

  // Multi-material tram chassis (sides = livery+windows+doors, front/back = windshield+LED+headlights, top = roof)
  const hullMats = [sideMat, sideMat, roofMat, steelMat, frontMat, frontMat];
  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.52, 2.74, 14.4), hullMats);
  hull.position.y = 1.72;
  hull.castShadow = true;
  hull.receiveShadow = true;
  g.add(hull);

  // Rooftop streamlined shroud + 2 modern Krasnodar roof AC pods (кондиционеры)
  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.22, 13.6), roofMat);
  roofCap.position.y = 3.16; g.add(roofCap);
  for (const az of [-3.6, 3.2]) {
    const ac = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.34, 2.45), acMat);
    ac.position.set(0, 3.38, az); ac.castShadow = true; g.add(ac);
  }

  // Side rear-view mirrors at front cab
  for (const sx of [-1.36, 1.36]) {
    const mir = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.36, 0.18), steelMat);
    mir.position.set(sx, 2.15, -6.95); g.add(mir);
  }

  // Detailed undercarriage wheel bogies & dark skirts
  for (const bz of [-4.4, 4.4]) {
    const bogie = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.48, 2.55), steelMat);
    bogie.position.set(0, 0.30, bz); g.add(bogie);
  }

  // Articulated diamond pantograph contacting overhead wire
  const pBase = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.18, 1.25), steelMat);
  pBase.position.set(0, 3.36, -0.4); g.add(pBase);
  const arm1 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.85, 5), steelMat);
  arm1.position.set(0, 4.14, 0.0); arm1.rotation.x = 0.50; g.add(arm1);
  const arm2 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.85, 5), steelMat);
  arm2.position.set(0, 4.14, -0.8); arm2.rotation.x = -0.50; g.add(arm2);
  const shoe = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.06, 0.14), steelMat);
  shoe.position.set(0, 5.02, -0.4); g.add(shoe);

  // Rear red brake lamps + warm front rail headlight beam pool (illuminated at sunset/night/rain!)
  for (const sx of [-0.88, 0.88]) {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.08), tailMat);
    tl.position.set(sx, 1.05, 7.22); g.add(tl);
  }
  const hlC = document.createElement('canvas'); hlC.width = 64; hlC.height = 128;
  const hlCtx = hlC.getContext('2d');
  const hlG = hlCtx.createRadialGradient(32, 118, 4, 32, 64, 62);
  hlG.addColorStop(0.0, 'rgba(255,244,210,0.85)');
  hlG.addColorStop(0.45, 'rgba(255,224,160,0.32)');
  hlG.addColorStop(1.0, 'rgba(255,220,150,0.0)');
  hlCtx.fillStyle = hlG; hlCtx.fillRect(0, 0, 64, 128);
  const hlMat = new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(hlC), transparent: true, opacity: 0.25,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const hlPool = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 9.5), hlMat);
  hlPool.rotation.x = -Math.PI * 0.5;
  hlPool.position.set(0, 0.07, -11.4);
  g.add(hlPool);
  g.userData.hlMat = hlMat;

  // Soft AO ground contact shadow beneath tram chassis (glues tram cleanly onto the rails!)
  const shTex = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 64;
    const ctx = c.getContext('2d');
    const rg = ctx.createRadialGradient(32, 32, 8, 32, 32, 32);
    rg.addColorStop(0, 'rgba(6,9,14,0.72)'); rg.addColorStop(0.65, 'rgba(6,9,14,0.38)'); rg.addColorStop(1, 'rgba(6,9,14,0)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const tramShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 15.2),
    new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false })
  );
  tramShadow.rotation.x = -Math.PI * 0.5;
  tramShadow.position.y = 0.05;
  g.add(tramShadow);

  return { group: g, winMat: sideMat };
}

const PED_SHADOW_MAT = (() => {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  const rg = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  rg.addColorStop(0, 'rgba(8,10,14,0.58)'); rg.addColorStop(1, 'rgba(8,10,14,0)');
  ctx.fillStyle = rg; ctx.fillRect(0, 0, 64, 64);
  return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false });
})();
const PED_SHADOW_GEO = new THREE.PlaneGeometry(0.92, 0.92);
PED_SHADOW_GEO.rotateX(-Math.PI * 0.5);

/** Articulated procedural walking pedestrian (smooth cylindrical limbs, shoes & ground contact shadow) */
function buildWalkingPedestrian(seed) {
  const g = new THREE.Group();
  const jacketMat = new THREE.MeshStandardMaterial({ color: JACKET_COLORS[seed % JACKET_COLORS.length], roughness: 0.78 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: PANTS_COLORS[seed % PANTS_COLORS.length], roughness: 0.85 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.65 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe2b896, roughness: 0.68 });
  const hairMat = new THREE.MeshStandardMaterial({ color: seed % 3 === 0 ? 0x221b16 : seed % 3 === 1 ? 0x5c3e26 : 0x8e6b44, roughness: 0.82 });

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.56, 8), jacketMat);
  torso.scale.set(1.18, 1.0, 0.72);
  torso.position.y = 1.15; torso.castShadow = true; g.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 8), skinMat);
  head.position.y = 1.59; head.castShadow = true; g.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.132, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
  hair.position.y = 1.61; g.add(hair);

  const mkLimb = (rTop, rBot, h, mat, ox, oy, withShoe = false) => {
    const pivot = new THREE.Group();
    pivot.position.set(ox, oy, 0);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, 7), mat);
    m.position.y = -h * 0.5;
    m.castShadow = true;
    pivot.add(m);
    if (withShoe) {
      const sh = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.22), shoeMat);
      sh.position.set(0, -h + 0.04, -0.04);
      pivot.add(sh);
    }
    g.add(pivot);
    return pivot;
  };

  const legL = mkLimb(0.072, 0.056, 0.84, pantsMat, -0.10, 0.86, true);
  const legR = mkLimb(0.072, 0.056, 0.84, pantsMat,  0.10, 0.86, true);
  const armL = mkLimb(0.055, 0.044, 0.56, jacketMat, -0.25, 1.38);
  const armR = mkLimb(0.055, 0.044, 0.56, jacketMat,  0.25, 1.38);

  const shadow = new THREE.Mesh(PED_SHADOW_GEO, PED_SHADOW_MAT);
  shadow.position.y = 0.03;
  g.add(shadow);

  return { group: g, legL, legR, armL, armR };
}

function polylineLength(pts) {
  let len = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    len += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
  }
  return len;
}

/**
 * Living Krasnodar Manager:
 * - Real 3D tramway infrastructure (ballast, sleepers, twin 1524mm steel rails, catenary poles & wires)
 * - 32 Krasnodar trams cruising along all 4 routes from park/city/manifest.json
 * - 24 pooled 3D moving vehicles + 28 curb-parked 3D cars along resident CityTile v3 avenues
 * - 34 animated walking pedestrians strolling along resident sidewalks
 */
export class CityLifeManager {
  constructor(parent, elevation) {
    this.parent = parent;
    this.elevation = elevation;
    this.root = new THREE.Group();
    parent.add(this.root);

    this.trams = [];
    this.tramRoutesWorld = [];
    this.tramWinMats = [];
    this.cars = [];
    this.parkedCars = [];
    this.peds = [];
    this.crossPeds = [];
    this.activeRoads = [];
    this.activeWalks = [];
    this.activeJunctions = [];
    this.roadPoolDirty = true;
    this.parkedDirty = true;
    this.lastParkedAnchor = { x: 1e9, z: 1e9 };
    this.reseedAcc = 0;
    this.trafficMode = 'normal'; // 'light' | 'normal' | 'rush'
  }

  cycleTrafficMode() {
    const order = ['normal', 'light', 'rush'];
    this.trafficMode = order[(order.indexOf(this.trafficMode) + 1) % order.length];
    return this.trafficMode;
  }

  initTrams(tramRoutes) {
    if (!Array.isArray(tramRoutes) || !tramRoutes.length) return;
    const routeNums = ['5', '4', '20', '7', '8', '22', '6'];
    const routesWorld = [];
    let idx = 0;

    for (const route of tramRoutes) {
      const rawPts = route.points || route.pts || [];
      if (rawPts.length < 2) continue;
      const pts = rawPts.map(([px, pz]) => [px, pz + PARK_TO_WORLD_Z]);
      const len = polylineLength(pts);
      if (len < 120) continue;
      routesWorld.push({ pts, len });

      const spacing = Math.max(360, route.spacing || 520);
      const count = Math.min(8, Math.max(2, Math.floor(len / spacing)));
      for (let k = 0; k < count; k++) {
        const modern = (idx % 3 === 0);
        const rNum = routeNums[idx % routeNums.length];
        const { group, winMat } = buildKrasnodarTram(rNum, modern);
        this.root.add(group);
        this.tramWinMats.push(winMat);
        this.trams.push({
          group,
          pts,
          len,
          dist: (k / count) * len + ((route.seed || 0) * 37) % 120,
          maxSpeed: 7.5 + (idx % 3) * 1.1,
          curSpeed: 7.5 + (idx % 3) * 1.1,
          wx: 0,
          wz: 0,
          yaw: 0,
        });
        idx++;
      }
    }

    if (routesWorld.length) {
      this.tramRoutesWorld = routesWorld;
      buildTramwayInfrastructure(this.root, routesWorld, this.elevation);
    }
  }

  initPools(carCount = 24, pedCount = 34, parkedCount = 28) {
    for (let i = 0; i < carCount; i++) {
      const kind = CAR_KINDS[i % CAR_KINDS.length];
      const hex = CAR_COLORS[(i * 3) % CAR_COLORS.length];
      const { car, wheels } = buildVehicle(kind, hex, true);
      car.traverse(o => { if (o.isMesh) o.castShadow = true; });
      car.rotation.order = 'YXZ';
      car.visible = false;

      // Bright rear brake light bar illuminated whenever car yields or stops at a red light
      const brakeBar = new THREE.Mesh(kind === 'bus' ? BUS_BRAKE_GEO : BRAKE_BAR_GEO, BRAKE_GLOW_MAT);
      brakeBar.position.set(0, kind === 'bus' ? 1.05 : 0.84, kind === 'bus' ? 5.10 : 2.28);
      brakeBar.visible = false;
      car.add(brakeBar);

      this.root.add(car);
      const maxSp = kind === 'bus' ? 8.2 : 10.2 + (i % 5) * 1.5;
      this.cars.push({
        mesh: car,
        wheels,
        brakeBar,
        kind,
        halfW: kind === 'bus' ? 1.30 : 0.98,
        halfL: kind === 'bus' ? 5.15 : 2.32,
        road: null,
        dist: 0,
        dir: i % 2 === 0 ? 1 : -1,
        laneOff: i % 2 === 0 ? 1.85 : -1.85,
        maxSpeed: maxSp,
        curSpeed: maxSp,
        braking: false,
        stoppedAtRed: false,
        crashPause: 0,
        wx: 0,
        wz: 0,
        yaw: 0,
        fx: 0,
        fz: -1,
      });
    }

    for (let i = 0; i < parkedCount; i++) {
      const kind = PARKED_KINDS[i % PARKED_KINDS.length];
      const hex = CAR_COLORS[(i * 5 + 1) % CAR_COLORS.length];
      const { car } = buildVehicle(kind, hex, false);
      car.traverse(o => { if (o.isMesh) o.castShadow = true; });
      car.rotation.order = 'YXZ';
      car.visible = false;
      this.root.add(car);
      this.parkedCars.push(car);
    }

    const crossCount = Math.min(10, Math.floor(pedCount * 0.3));
    const walkCount = pedCount - crossCount;
    const umbColors = [0xd62839, 0x1e4e8c, 0xf2b428, 0x1c8c6e, 0xe8e4dc, 0x7a349c];
    const makeUmbrella = idx => {
      const u = new THREE.Group();
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.92, 5), new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.5 }));
      stick.position.y = 0.46; u.add(stick);
      const canopy = new THREE.Mesh(
        new THREE.ConeGeometry(0.62, 0.24, 8, 1, true),
        new THREE.MeshStandardMaterial({ color: umbColors[idx % umbColors.length], roughness: 0.55, side: THREE.DoubleSide })
      );
      canopy.position.y = 0.92; u.add(canopy);
      u.position.set(0.24, 1.18, -0.08);
      u.rotation.x = 0.14;
      u.visible = false;
      return u;
    };
    this.umbrellas = [];

    const makeScooter = idx => {
      const sg = new THREE.Group();
      const deckCol = idx % 8 === 0 ? 0xf5c418 : 0x52e838; // Whoosh yellow & Urent lime!
      const deckMat = new THREE.MeshStandardMaterial({ color: deckCol, roughness: 0.35, metalness: 0.3 });
      const darkMat = new THREE.MeshStandardMaterial({ color: 0x1a1e26, roughness: 0.5, metalness: 0.65 });
      const deck = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.92), deckMat);
      deck.position.set(0, 0.12, -0.05); sg.add(deck);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.05, 6), deckMat);
      stem.position.set(0, 0.64, -0.44); stem.rotation.x = 0.12; sg.add(stem);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.04), darkMat);
      bar.position.set(0, 1.15, -0.38); sg.add(bar);
      const headLed = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), new THREE.MeshBasicMaterial({ color: 0xf4fcff }));
      headLed.position.set(0, 1.08, -0.46); sg.add(headLed);
      const tailLed = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), new THREE.MeshBasicMaterial({ color: 0xff2424 }));
      tailLed.position.set(0, 0.16, 0.43); sg.add(tailLed);
      return sg;
    };

    for (let i = 0; i < walkCount; i++) {
      const ped = buildWalkingPedestrian(i);
      const isScooter = i % 4 === 0;
      if (isScooter) {
        ped.group.add(makeScooter(i));
      } else {
        const umb = makeUmbrella(i);
        ped.group.add(umb);
        this.umbrellas.push(umb);
      }
      ped.group.visible = false;
      this.root.add(ped.group);
      this.peds.push({
        ...ped,
        isScooter,
        path: null,
        dist: 0,
        dir: i % 2 === 0 ? 1 : -1,
        speed: isScooter ? (3.8 + (i % 3) * 0.45) : (1.25 + (i % 5) * 0.14),
        phase: i * 1.37,
      });
    }

    // Dedicated crosswalk pedestrians waiting at curb on green & crossing zebra on red!
    for (let i = 0; i < crossCount; i++) {
      const ped = buildWalkingPedestrian(walkCount + i);
      const umb = makeUmbrella(walkCount + i);
      ped.group.add(umb);
      this.umbrellas.push(umb);
      ped.group.visible = false;
      this.root.add(ped.group);
      this.crossPeds.push({
        ...ped,
        jn: null,
        axis: i % 2, // 0 -> crosses EW road (walks N-S when EW has RED), 1 -> crosses NS road
        prog: (i % 2 === 0) ? 0 : 1,
        dir: (i % 2 === 0) ? 1 : -1,
        speed: 1.35 + (i % 3) * 0.15,
        phase: i * 2.1,
      });
    }
  }

  setTimeMode(mode) {
    this._timeMode = mode;
    const effMode = (this._isWet && mode === 'day') ? 'sunset' : mode;
    const winEm = effMode === 'day' ? 0.04 : (effMode === 'sunset' || effMode === 'dawn') ? 0.44 : 0.88;
    for (const m of this.tramWinMats) m.emissiveIntensity = winEm;
    const tramHl = effMode === 'day' ? 0.0 : (effMode === 'sunset' || effMode === 'dawn') ? 0.22 : 0.44;
    for (const tr of this.trams) {
      if (tr.group.userData?.hlMat) tr.group.userData.hlMat.opacity = tramHl;
    }
    setVehicleTimeMode(effMode);
  }

  setWeather(weather) {
    const wet = weather === 'rain' || weather === 'storm';
    this._isWet = wet;
    if (this._timeMode) this.setTimeMode(this._timeMode);
    if (this.umbrellas) {
      for (let i = 0; i < this.umbrellas.length; i++) {
        this.umbrellas[i].visible = wet;
      }
    }
  }

  rebuildPathPoolsFromStreamer(cityV3) {
    const roads = [];
    const walks = [];
    const junctions = [];
    for (const rec of cityV3.resident.values()) {
      const ox = rec.entry.lx;
      const oz = rec.entry.lz;
      for (const r of (rec.driveRoads || [])) {
        const rawPts = Array.isArray(r) ? r : r.pts;
        const w = Array.isArray(r) ? 9.0 : (r.w || 9.0);
        const oneway = Array.isArray(r) ? false : Boolean(r.oneway);
        const pts = rawPts.map(([x, z]) => [ox + x, oz + z]);
        const len = polylineLength(pts);
        if (len >= 28) {
          const mid = pts[Math.floor(pts.length / 2)];
          if (Math.abs(mid[0] - KRASNAYA_WORLD_X) < 420 && Math.abs(mid[1] - KRASNAYA_WORLD_Z) < 810) continue;
          // Keep Krasnodar International Airport (KRR) runways & apron free of civilian road traffic!
          if (w >= 24 || (mid[0] > 6740 && mid[0] < 11850 && mid[1] > -3550 && mid[1] < -1550)) continue;
          roads.push({ pts, w, oneway, len, cx: mid[0], cz: mid[1] });
        }
      }
      for (const w of (rec.walkPaths || [])) {
        const pts = w.map(([x, z]) => [ox + x, oz + z]);
        const len = polylineLength(pts);
        if (len >= 18) {
          const mid = pts[Math.floor(pts.length / 2)];
          if (Math.abs(mid[0] - KRASNAYA_WORLD_X) < 420 && Math.abs(mid[1] - KRASNAYA_WORLD_Z) < 810) continue;
          if (mid[0] > 6740 && mid[0] < 11850 && mid[1] > -3550 && mid[1] < -1550) continue;
          walks.push({ pts, len, cx: mid[0], cz: mid[1] });
        }
      }
      for (const jn of (rec.junctions || [])) {
        if (Math.abs(jn.wx - KRASNAYA_WORLD_X) < 420 && Math.abs(jn.wz - KRASNAYA_WORLD_Z) < 810) continue;
        if (jn.wx > 6740 && jn.wx < 11850 && jn.wz > -3550 && jn.wz < -1550) continue;
        junctions.push(jn);
      }
    }
    this.activeRoads = roads;
    this.activeWalks = walks;
    this.activeJunctions = junctions;
    this.roadPoolDirty = false;
    this.parkedDirty = true;
  }

  _assignCarToRoad(car, road, idx, startAtEdge = false) {
    car.road = road;
    // Strict Russian right-hand traffic: divided one-way carriageways flow forward in inner lanes clear of right-curb parked cars!
    if (road.oneway) {
      car.dir = 1;
      car.laneOff = (idx % 2 === 0) ? 0.55 : -1.85;
    } else {
      car.dir = (idx % 2 === 0) ? 1 : -1;
      const halfLane = Math.max(1.25, Math.min(2.1, road.w * 0.22));
      car.laneOff = car.dir * halfLane;
    }
    if (startAtEdge) {
      car.dist = car.dir > 0 ? 0 : road.len;
    } else {
      car.dist = ((idx * 0.23) % 1) * road.len;
    }
  }

  _nearTramTrack(wx, wz, pad = 3.1) {
    const padSq = pad * pad;
    for (const tr of this.tramRoutesWorld) {
      const pts = tr.pts;
      for (let i = 0; i < pts.length - 1; i++) {
        const ax = pts[i][0], az = pts[i][1], bx = pts[i + 1][0], bz = pts[i + 1][1];
        const dx = bx - ax, dz = bz - az;
        const lsq = dx * dx + dz * dz;
        let t = lsq > 1e-6 ? ((wx - ax) * dx + (wz - az) * dz) / lsq : 0;
        if (t < 0) t = 0; else if (t > 1) t = 1;
        const ex = ax + t * dx - wx, ez = az + t * dz - wz;
        if (ex * ex + ez * ez < padSq) return true;
      }
    }
    return false;
  }

  /**
   * Maintain curb-parked 3D cars along outer right-hand curbs:
   * NEVER move or vanish a visible parked car within 260m of the player (even right after a crash!);
   * only recycle far (>260m) or unplaced slots onto fresh curb bays ahead.
   */
  _layoutParkedCars(playerX, playerZ, cityV3) {
    this.parkedDirty = false;
    this.lastParkedAnchor.x = playerX;
    this.lastParkedAnchor.z = playerZ;

    // 1. Keep every currently visible parked car within 260m untouched!
    const keptPts = [];
    const freeSlots = [];
    for (let i = 0; i < this.parkedCars.length; i++) {
      const car = this.parkedCars[i];
      if (car.visible && Math.hypot(car.position.x - playerX, car.position.z - playerZ) < 260) {
        keptPts.push([car.position.x, car.position.z]);
      } else {
        freeSlots.push(car);
      }
    }
    if (!freeSlots.length) return;

    const nearRoads = this.activeRoads
      .filter(r => r.len >= 34 && Math.hypot(r.cx - playerX, r.cz - playerZ) < 260)
      .sort((a, b) => Math.hypot(a.cx - playerX, a.cz - playerZ) - Math.hypot(b.cx - playerX, b.cz - playerZ));

    let fIdx = 0;
    const elev = this.elevation;

    for (let rIdx = 0; rIdx < nearRoads.length && fIdx < freeSlots.length; rIdx++) {
      const road = nearRoads[rIdx];
      const curbOff = Math.max(2.7, road.w * 0.5 - 1.05);
      for (let d = 12; d < road.len - 12 && fIdx < freeSlots.length; d += 19) {
        const side = road.oneway ? 1 : (((fIdx + rIdx) % 2 === 0) ? 1 : -1);
        const p = samplePolylineOffset(road.pts, d, side * curbOff);
        // Only spawn NEW recycled cars at least 16m away from the player so nothing pops in on top of you
        if (Math.hypot(p.x - playerX, p.z - playerZ) < 16) continue;
        if (keptPts.some(([kx, kz]) => Math.hypot(p.x - kx, p.z - kz) < 9.5)) continue;
        if (this._nearTramTrack(p.x, p.z, 3.3)) continue;
        if (cityV3 && cityV3.isBlockedWorld(p.x, p.z, 1.4)) continue;

        const car = freeSlots[fIdx++];
        const gy = elev ? elev.heightWorld(p.x, p.z) : 0;
        car.position.set(p.x, gy + 0.06, p.z);
        car.rotation.set(0, p.yaw + (side < 0 ? Math.PI : 0), 0);
        car.visible = true;
        keptPts.push([p.x, p.z]);
      }
    }
    for (let i = fIdx; i < freeSlots.length; i++) {
      freeSlots[i].visible = false;
    }
  }

  /** Exact circle-vs-OBB helper returning push normal & penetration depth */
  _testOBB(px, pz, radius, vx, vz, yaw, halfW, halfL, kind, ref = null) {
    const dx = px - vx, dz = pz - vz;
    const maxR = halfL + radius + 1.0;
    if (dx * dx + dz * dz > maxR * maxR) return null;
    // Vehicle local basis: forward = (-sin(yaw), -cos(yaw)), right = (cos(yaw), -sin(yaw))
    const sy = Math.sin(yaw), cy = Math.cos(yaw);
    const localRight = dx * cy - dz * sy;
    const localFwd = -dx * sy - dz * cy;
    const bw = halfW + radius;
    const bl = halfL + radius;
    if (Math.abs(localRight) < bw && Math.abs(localFwd) < bl) {
      const penW = bw - Math.abs(localRight);
      const penL = bl - Math.abs(localFwd);
      let nx, nz, pen;
      if (penW < penL) {
        const s = localRight >= 0 ? 1 : -1;
        nx = cy * s; nz = -sy * s; pen = penW;
      } else {
        const s = localFwd >= 0 ? 1 : -1;
        nx = -sy * s; nz = -cy * s; pen = penL;
      }
      return { hit: true, nx, nz, pen, kind, ref };
    }
    return null;
  }

  /** Point-vs-vehicles collision (for walking mode) */
  checkVehicleCollision(wx, wz, playerRadius = 0.65, extraVehicles = null) {
    let best = null;
    const consider = h => { if (h && (!best || h.pen > best.pen)) best = h; };

    for (const c of this.cars) {
      if (!c.mesh.visible) continue;
      consider(this._testOBB(wx, wz, playerRadius, c.wx, c.wz, c.yaw, c.halfW, c.halfL, c.kind, c));
    }
    for (const car of this.parkedCars) {
      if (!car.visible) continue;
      consider(this._testOBB(wx, wz, playerRadius, car.position.x, car.position.z, car.rotation.y, 0.98, 2.32, 'parked', null));
    }
    for (const tr of this.trams) {
      if (!tr.group.visible) continue;
      consider(this._testOBB(wx, wz, playerRadius, tr.wx, tr.wz, tr.yaw, 1.32, 7.20, 'tram', tr));
    }
    if (extraVehicles) {
      for (let i = 0; i < extraVehicles.length; i++) {
        const v = extraVehicles[i];
        consider(this._testOBB(wx, wz, playerRadius, v.wx, v.wz, v.yaw, v.halfW, v.halfL, v.kind, v.ref || null));
      }
    }
    return best;
  }

  /** Full 3-circle Ferrari capsule collision (front bumper + mid + rear bumper) so cars can NEVER clip or pass through! */
  checkCarCapsuleCollision(cx, cz, yaw, extraVehicles = null) {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const offsets = [1.35, 0.0, -1.35];
    let best = null;
    for (let k = 0; k < 3; k++) {
      const h = this.checkVehicleCollision(cx + fx * offsets[k], cz + fz * offsets[k], 0.98, extraVehicles);
      if (h && (!best || h.pen > best.pen)) best = h;
    }
    return best;
  }

  /** Freeze a struck AI vehicle briefly with brake lights on so it never keeps rolling through the player after a crash */
  registerCrash(hit) {
    if (!hit || !hit.ref) return;
    if (typeof hit.ref.crashPause === 'number') {
      hit.ref.curSpeed = 0;
      hit.ref.crashPause = 2.0;
      hit.ref.braking = true;
      if (hit.ref.brakeBar) hit.ref.brakeBar.visible = true;
    } else if (typeof hit.ref.curSpeed === 'number') {
      hit.ref.curSpeed = 0;
    }
  }

  /** Debug helper: find nearest visible parked & moving vehicle around player */
  findNearestVehicles(px, pz) {
    let bestParked = null, bestMoving = null;
    for (const car of this.parkedCars) {
      if (!car.visible) continue;
      const d = Math.hypot(car.position.x - px, car.position.z - pz);
      if (!bestParked || d < bestParked.d) bestParked = { x: car.position.x, z: car.position.z, yaw: car.rotation.y, d };
    }
    for (const c of this.cars) {
      if (!c.mesh.visible) continue;
      const d = Math.hypot(c.wx - px, c.wz - pz);
      if (!bestMoving || d < bestMoving.d) bestMoving = { x: c.wx, z: c.wz, yaw: c.yaw, d };
    }
    return { parked: bestParked, moving: bestMoving };
  }

  /** Honking horn (X) makes nearby AI vehicles ahead politely pull right and yield! */
  honkAtTraffic(px, pz, pyaw) {
    const pfx = -Math.sin(pyaw), pfz = -Math.cos(pyaw);
    let yielded = 0;
    for (const c of this.cars) {
      if (!c.mesh.visible) continue;
      const dx = c.wx - px, dz = c.wz - pz;
      const d = Math.hypot(dx, dz);
      if (d > 28 || d < 2.2) continue;
      const fwd = dx * pfx + dz * pfz;
      if (fwd > 1.5) {
        c.yieldTimer = 4.2;
        yielded++;
      }
    }
    return yielded;
  }

  update(dt, t, playerX, playerZ, cityV3, playerInCar = true) {
    updateVehicleFX(t);
    this.reseedAcc += dt;
    if (this.roadPoolDirty || (!this.activeRoads.length && this.reseedAcc > 0.8)) {
      this.reseedAcc = 0;
      if (cityV3) this.rebuildPathPoolsFromStreamer(cityV3);
    }
    if (this.parkedDirty || Math.hypot(playerX - this.lastParkedAnchor.x, playerZ - this.lastParkedAnchor.z) > 85) {
      if (this.activeRoads.length) this._layoutParkedCars(playerX, playerZ, cityV3);
    }

    const elev = this.elevation;
    const sigEW = getSignalState(t, 0);
    const sigNS = getSignalState(t, 1);

    // 1. Update Krasnodar trams (with smooth braking if player's car blocks the rails ahead!)
    for (const tr of this.trams) {
      const peek = samplePolylineOffset(tr.pts, tr.dist, 0);
      const dPlayer = Math.hypot(peek.x - playerX, peek.z - playerZ);
      tr.group.visible = dPlayer < 750;
      if (!tr.group.visible) {
        tr.dist = (tr.dist + tr.maxSpeed * dt) % tr.len;
        continue;
      }

      const tfx = -Math.sin(peek.yaw), tfz = -Math.cos(peek.yaw);
      let targetSp = tr.maxSpeed;
      if (playerInCar && dPlayer < 26) {
        const dx = playerX - peek.x, dz = playerZ - peek.z;
        const fwd = dx * tfx + dz * tfz;
        const lat = Math.abs(dx * (-tfz) + dz * tfx);
        if (fwd > 6.5 && fwd < 21.0 && lat < 2.2) targetSp = 0;
      }
      const rate = targetSp < tr.curSpeed ? 11.0 : 4.8;
      tr.curSpeed += Math.sign(targetSp - tr.curSpeed) * Math.min(Math.abs(targetSp - tr.curSpeed), rate * dt);
      tr.dist = (tr.dist + tr.curSpeed * dt) % tr.len;

      const p = samplePolylineOffset(tr.pts, tr.dist, 0);
      const gy = elev ? elev.heightWorld(p.x, p.z) : 0;
      tr.wx = p.x; tr.wz = p.z; tr.yaw = p.yaw;
      tr.group.position.set(p.x, gy + 0.12, p.z);
      tr.group.rotation.y = p.yaw;
    }

    // 2. Update smart AI traffic: red-light stops, car-following distance, obstacle yielding & brake lights
    if (this.activeRoads.length) {
      const nearRoads = this.activeRoads.filter(r => Math.hypot(r.cx - playerX, r.cz - playerZ) < 460);
      const pool = nearRoads.length ? nearRoads : this.activeRoads;

      const activeLimit = this.trafficMode === 'light'
        ? Math.max(4, Math.floor(this.cars.length * 0.35))
        : this.trafficMode === 'rush'
          ? this.cars.length
          : Math.max(8, Math.floor(this.cars.length * 0.72));

      for (let i = 0; i < this.cars.length; i++) {
        const c = this.cars[i];
        if (i >= activeLimit) {
          c.mesh.visible = false;
          continue;
        }
        const needsAssign = !c.road || Math.hypot(c.road.cx - playerX, c.road.cz - playerZ) > 520;
        if (needsAssign) {
          this._assignCarToRoad(c, pool[(i * 7 + Math.floor(t * 3)) % pool.length], i, false);
          c.curSpeed = c.maxSpeed * 0.7;
          c.mesh.visible = true;
        }

        const pNow = samplePolylineOffset(c.road.pts, Math.max(0, Math.min(c.road.len, c.dist)), c.laneOff);
        const yawNow = pNow.yaw + (c.dir < 0 ? Math.PI : 0);
        const fx = -Math.sin(yawNow), fz = -Math.cos(yawNow);
        const rx = -fz, rz = fx;
        const dP = Math.hypot(pNow.x - playerX, pNow.z - playerZ);
        c.mesh.visible = dP < 480;

        let targetSp = c.maxSpeed;
        c.stoppedAtRed = false;
        if (c.crashPause > 0) {
          c.crashPause = Math.max(0, c.crashPause - dt);
          targetSp = 0;
        }

        if (c.mesh.visible && dP < 340 && targetSp > 0) {
          // A) Red / yellow traffic-light stop check at upcoming resident junctions
          const axisEW = Math.abs(fx) >= Math.abs(fz);
          const mySig = axisEW ? sigEW : sigNS;
          if (mySig !== 'green' && this.activeJunctions.length) {
            for (let j = 0; j < this.activeJunctions.length; j++) {
              const jn = this.activeJunctions[j];
              const dx = jn.wx - pNow.x, dz = jn.wz - pNow.z;
              if (dx * dx + dz * dz > 24 * 24) continue;
              const fwd = dx * fx + dz * fz;
              const lat = Math.abs(dx * rx + dz * rz);
              // Stop cleanly before the crosswalk (7..18m before junction center)
              if (fwd >= 7.5 && fwd <= 18.5 && lat < 7.2) {
                targetSp = 0;
                c.stoppedAtRed = true;
                break;
              }
            }
          }

          // B) Forward distance yield behind player car, other AI cars & trams (never ghost through!)
          const stopGap = c.halfL + 4.4;
          const slowGap = c.halfL + 13.5;

          const checkObstacleAhead = (ox, oz, extraL = 2.2) => {
            const dx = ox - pNow.x, dz = oz - pNow.z;
            if (dx * dx + dz * dz > (slowGap + extraL) * (slowGap + extraL)) return;
            const fwd = dx * fx + dz * fz - extraL;
            const lat = Math.abs(dx * rx + dz * rz);
            if (fwd > 0.5 && fwd < slowGap && lat < 2.15) {
              if (fwd <= stopGap) {
                targetSp = 0;
              } else {
                const frac = (fwd - stopGap) / (slowGap - stopGap);
                targetSp = Math.min(targetSp, c.maxSpeed * frac);
              }
            }
          };

          if (playerInCar) checkObstacleAhead(playerX, playerZ, 3.0);
          // Hard safety stop if player's car is right in front of AI nose within 5.4m
          if (playerInCar && dP < 5.8) {
            const dxP = playerX - pNow.x, dzP = playerZ - pNow.z;
            if (dxP * fx + dzP * fz > 0.2 && Math.abs(dxP * rx + dzP * rz) < 2.25) targetSp = 0;
          }
          for (let j = 0; j < this.cars.length; j++) {
            if (j === i || !this.cars[j].mesh.visible) continue;
            const other = this.cars[j];
            // Only yield to cars moving roughly same way or crossing right in front
            const align = fx * other.fx + fz * other.fz;
            if (align > -0.35) checkObstacleAhead(other.wx, other.wz, other.halfL);
          }
          for (let j = 0; j < this.trams.length; j++) {
            const tr = this.trams[j];
            if (!tr.group.visible) continue;
            checkObstacleAhead(tr.wx, tr.wz, 6.8);
          }
        }

        // Smooth physical acceleration / braking
        const accel = targetSp < c.curSpeed ? 16.5 : 6.8;
        c.curSpeed += Math.sign(targetSp - c.curSpeed) * Math.min(Math.abs(targetSp - c.curSpeed), accel * dt);
        c.braking = (targetSp < c.curSpeed - 0.6) || c.curSpeed < 0.35;
        if (c.brakeBar) c.brakeBar.visible = c.braking;

        c.dist += c.dir * c.curSpeed * dt;
        if (c.dist < 0 || c.dist > c.road.len) {
          this._assignCarToRoad(c, pool[(i * 11 + Math.floor(t * 5)) % pool.length], i, true);
          c.curSpeed = c.maxSpeed * 0.65;
        }

        if (c.yieldTimer > 0) {
          c.yieldTimer = Math.max(0, c.yieldTimer - dt);
          targetSp = Math.min(targetSp, c.maxSpeed * 0.55);
        }
        const yieldTarget = c.yieldTimer > 0 ? 1.25 * (c.dir >= 0 ? 1 : -1) : 0;
        c.yieldOff = (c.yieldOff || 0) + (yieldTarget - (c.yieldOff || 0)) * Math.min(1, dt * 3.5);

        const p = samplePolylineOffset(c.road.pts, Math.max(0, Math.min(c.road.len, c.dist)), c.laneOff + c.yieldOff);
        c.wx = p.x; c.wz = p.z;
        c.yaw = p.yaw + (c.dir < 0 ? Math.PI : 0);
        c.fx = -Math.sin(c.yaw); c.fz = -Math.cos(c.yaw);
        if (!c.mesh.visible) continue;
        const gy = elev ? elev.heightWorld(p.x, p.z) : 0;
        c.mesh.position.set(p.x, gy + 0.06, p.z);
        c.mesh.rotation.y = c.yaw;
        for (const w of c.wheels) w.rotation.x -= c.curSpeed * dt * 2.8;
      }
    }

    // 3. Update animated walking pedestrians along active sidewalks & alleys
    if (this.activeWalks.length) {
      const nearWalks = this.activeWalks.filter(w => Math.hypot(w.cx - playerX, w.cz - playerZ) < 280);
      const wPool = nearWalks.length ? nearWalks : this.activeWalks;

      for (let i = 0; i < this.peds.length; i++) {
        const ped = this.peds[i];
        const needsAssign = !ped.path || Math.hypot(ped.path.cx - playerX, ped.path.cz - playerZ) > 320;
        if (needsAssign) {
          ped.path = wPool[(i * 5 + Math.floor(t * 2)) % wPool.length];
          ped.dist = ((i * 0.31) % 1) * ped.path.len;
        }
        ped.dist += ped.dir * ped.speed * dt;
        if (ped.dist <= 0) { ped.dist = 0; ped.dir = 1; }
        else if (ped.dist >= ped.path.len) { ped.dist = ped.path.len; ped.dir = -1; }

        const p = samplePolylineOffset(ped.path.pts, ped.dist, 0);
        const dP = Math.hypot(p.x - playerX, p.z - playerZ);
        ped.group.visible = dP < 240;
        if (!ped.group.visible) continue;

        const gy = elev ? elev.heightWorld(p.x, p.z) : 0;
        if (ped.isScooter) {
          ped.group.position.set(p.x, gy + 0.14, p.z);
          ped.group.rotation.y = p.yaw + (ped.dir < 0 ? Math.PI : 0);
          ped.legL.rotation.x = 0.08;
          ped.legR.rotation.x = -0.14;
          ped.armL.rotation.x = 0.72;
          ped.armR.rotation.x = 0.72;
        } else {
          const stride = Math.sin(t * ped.speed * 5.2 + ped.phase);
          ped.group.position.set(p.x, gy + 0.05 + Math.abs(stride) * 0.035, p.z);
          ped.group.rotation.y = p.yaw + (ped.dir < 0 ? Math.PI : 0);
          ped.legL.rotation.x = stride * 0.52;
          ped.legR.rotation.x = -stride * 0.52;
          ped.armL.rotation.x = -stride * 0.42;
          ped.armR.rotation.x = stride * 0.42;
        }
      }
    }

    // 4. Update crosswalk pedestrians at live intersections (wait at curb on car green, cross zebra on car red!)
    if (this.activeJunctions.length) {
      const nearJns = this.activeJunctions.filter(j => Math.hypot(j.wx - playerX, j.wz - playerZ) < 260);
      for (let i = 0; i < this.crossPeds.length; i++) {
        const cp = this.crossPeds[i];
        if (!nearJns.length) { cp.group.visible = false; continue; }
        if (!cp.jn || Math.hypot(cp.jn.wx - playerX, cp.jn.wz - playerZ) > 290) {
          cp.jn = nearJns[i % nearJns.length];
        }
        const carSig = cp.axis === 0 ? sigEW : sigNS;
        const canCross = carSig === 'red';
        const inMiddle = cp.prog > 0.06 && cp.prog < 0.94;
        const walking = canCross || inMiddle;

        if (walking) {
          cp.prog += (cp.dir * cp.speed * dt) / 10.5;
          if (cp.prog >= 1) { cp.prog = 1; cp.dir = -1; }
          else if (cp.prog <= 0) { cp.prog = 0; cp.dir = 1; }
        }

        // Crosswalk strip sits 6.5m off junction center, spanning +-5.2m across the carriageway
        const span = (cp.prog - 0.5) * 10.4;
        const px = cp.axis === 0 ? (cp.jn.wx + 6.5) : (cp.jn.wx + span);
        const pz = cp.axis === 0 ? (cp.jn.wz + span) : (cp.jn.wz + 6.5);
        cp.group.visible = Math.hypot(px - playerX, pz - playerZ) < 220;
        if (!cp.group.visible) continue;

        const gy = elev ? elev.heightWorld(px, pz) : 0;
        const stride = walking ? Math.sin(t * cp.speed * 5.2 + cp.phase) : 0;
        cp.group.position.set(px, gy + 0.08 + Math.abs(stride) * 0.03, pz);
        cp.group.rotation.y = cp.axis === 0 ? (cp.dir > 0 ? Math.PI : 0) : (cp.dir > 0 ? -Math.PI * 0.5 : Math.PI * 0.5);
        cp.legL.rotation.x = stride * 0.52;
        cp.legR.rotation.x = -stride * 0.52;
        cp.armL.rotation.x = -stride * 0.42;
        cp.armR.rotation.x = stride * 0.42;
      }
    }
  }

  stats(t = 0) {
    const visibleCars = this.cars.filter(c => c.mesh.visible);
    return {
      tramsTotal: this.trams.length,
      tramsVisible: this.trams.filter(tr => tr.group.visible).length,
      carsVisible: visibleCars.length,
      carsBraking: visibleCars.filter(c => c.braking).length,
      carsStoppedAtRed: visibleCars.filter(c => c.stoppedAtRed).length,
      parkedVisible: this.parkedCars.filter(c => c.visible).length,
      pedsVisible: this.peds.filter(p => p.group.visible).length,
      crossPedsVisible: this.crossPeds.filter(p => p.group.visible).length,
      activeRoads: this.activeRoads.length,
      activeJunctions: this.activeJunctions.length,
      signals: { ew: getSignalState(t, 0), ns: getSignalState(t, 1) },
    };
  }
}
