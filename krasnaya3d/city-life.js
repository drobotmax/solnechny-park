import * as THREE from './vendor/three-bundle.js';
import { mergeGeometries } from './vendor/three-bundle.js';
import { buildVehicle, samplePolylineOffset } from './vehicles.js';
import { PARK_TO_WORLD_Z, KRASNAYA_WORLD_X, KRASNAYA_WORLD_Z } from './elevation.js';

const CAR_COLORS = [0x1c2838, 0xd4dae2, 0x3b4450, 0x8e2428, 0x1e4a7c, 0x565c64, 0xc2b8a4, 0x264c3e];
const CAR_KINDS = ['sedan', 'suv', 'taxi', 'sedan', 'van', 'suv', 'bus', 'sedan'];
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

/** Iconic Krasnodar Tram (classic red/cream Tatra T3 or modern white/blue KTM-23) with glowing windows & pantograph */
function buildKrasnodarTram(routeNum, modern = false) {
  const g = new THREE.Group();
  const bodyHex = modern ? 0xe6ecf2 : 0xb82824;
  const upperHex = modern ? 0x1e4d82 : 0xefe2c6;

  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.36, metalness: 0.25 });
  const upperMat = new THREE.MeshStandardMaterial({ color: upperHex, roughness: 0.42, metalness: 0.14 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x4a5058, roughness: 0.68, metalness: 0.32 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x20252c, roughness: 0.42, metalness: 0.72 });
  const winMat = new THREE.MeshStandardMaterial({
    color: 0xffe4b0, emissive: new THREE.Color(0xffbe62), emissiveIntensity: 0.62,
    roughness: 0.14, metalness: 0.22,
  });
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff4d4 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2818 });

  const lower = new THREE.Mesh(new THREE.BoxGeometry(2.50, 1.15, 14.2), bodyMat);
  lower.position.y = 0.92; lower.castShadow = true; g.add(lower);
  const upper = new THREE.Mesh(new THREE.BoxGeometry(2.46, 1.65, 14.0), upperMat);
  upper.position.y = 2.30; upper.castShadow = true; g.add(upper);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.24, 13.4), roofMat);
  roof.position.y = 3.22; g.add(roof);

  const sideWin = new THREE.Mesh(new THREE.BoxGeometry(2.50, 1.05, 11.8), winMat);
  sideWin.position.y = 2.24; g.add(sideWin);
  const frontWin = new THREE.Mesh(new THREE.BoxGeometry(2.12, 1.24, 0.12), winMat);
  frontWin.position.set(0, 2.22, -7.02); g.add(frontWin);
  const rearWin = new THREE.Mesh(new THREE.BoxGeometry(2.12, 1.15, 0.12), winMat);
  rearWin.position.set(0, 2.22, 7.02); g.add(rearWin);

  const ledTex = makeTramLedTex(routeNum);
  const ledMat = new THREE.MeshBasicMaterial({ map: ledTex });
  const ledFront = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.42), ledMat);
  ledFront.position.set(0, 2.98, -7.06);
  ledFront.rotation.y = Math.PI;
  g.add(ledFront);

  for (const bz of [-4.2, 4.2]) {
    const bogie = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.48, 2.4), steelMat);
    bogie.position.set(0, 0.30, bz); g.add(bogie);
  }

  const pBase = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.18, 1.2), steelMat);
  pBase.position.set(0, 3.42, -1.2); g.add(pBase);
  const arm1 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.85, 5), steelMat);
  arm1.position.set(0, 4.18, -0.8); arm1.rotation.x = 0.50; g.add(arm1);
  const arm2 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.85, 5), steelMat);
  arm2.position.set(0, 4.18, -1.6); arm2.rotation.x = -0.50; g.add(arm2);
  const shoe = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.06, 0.14), steelMat);
  shoe.position.set(0, 5.05, -1.2); g.add(shoe);

  for (const sx of [-0.82, 0.82]) {
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), headMat);
    hl.position.set(sx, 0.92, -7.12); g.add(hl);
    const tl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), tailMat);
    tl.position.set(sx, 1.05, 7.12); g.add(tl);
  }

  return { group: g, winMat };
}

/** Articulated procedural walking pedestrian (natural leg/arm stride) */
function buildWalkingPedestrian(seed) {
  const g = new THREE.Group();
  const jacketMat = new THREE.MeshStandardMaterial({ color: JACKET_COLORS[seed % JACKET_COLORS.length], roughness: 0.78 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: PANTS_COLORS[seed % PANTS_COLORS.length], roughness: 0.85 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe2b896, roughness: 0.68 });
  const hairMat = new THREE.MeshStandardMaterial({ color: seed % 3 === 0 ? 0x221b16 : seed % 3 === 1 ? 0x5c3e26 : 0x8e6b44, roughness: 0.82 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.58, 0.24), jacketMat);
  torso.position.y = 1.16; torso.castShadow = true; g.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 7), skinMat);
  head.position.y = 1.60; g.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.135, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
  hair.position.y = 1.62; g.add(hair);

  const mkLimb = (w, h, d, mat, ox, oy) => {
    const pivot = new THREE.Group();
    pivot.position.set(ox, oy, 0);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.y = -h * 0.5;
    m.castShadow = true;
    pivot.add(m);
    g.add(pivot);
    return pivot;
  };

  const legL = mkLimb(0.15, 0.84, 0.16, pantsMat, -0.11, 0.86);
  const legR = mkLimb(0.15, 0.84, 0.16, pantsMat, 0.11, 0.86);
  const armL = mkLimb(0.11, 0.56, 0.12, jacketMat, -0.27, 1.40);
  const armR = mkLimb(0.11, 0.56, 0.12, jacketMat, 0.27, 1.40);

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
    this.activeRoads = [];
    this.activeWalks = [];
    this.roadPoolDirty = true;
    this.parkedDirty = true;
    this.lastParkedAnchor = { x: 1e9, z: 1e9 };
    this.reseedAcc = 0;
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
          speed: 7.5 + (idx % 3) * 1.1,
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
      this.root.add(car);
      this.cars.push({
        mesh: car,
        wheels,
        road: null,
        dist: 0,
        dir: i % 2 === 0 ? 1 : -1,
        laneOff: i % 2 === 0 ? 1.85 : -1.85,
        speed: kind === 'bus' ? 7.8 : 9.5 + (i % 5) * 1.6,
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

    for (let i = 0; i < pedCount; i++) {
      const ped = buildWalkingPedestrian(i);
      ped.group.visible = false;
      this.root.add(ped.group);
      this.peds.push({
        ...ped,
        path: null,
        dist: 0,
        dir: i % 2 === 0 ? 1 : -1,
        speed: 1.25 + (i % 5) * 0.14,
        phase: i * 1.37,
      });
    }
  }

  setTimeMode(mode) {
    const winEm = mode === 'day' ? 0.08 : mode === 'sunset' ? 0.52 : 0.92;
    for (const m of this.tramWinMats) m.emissiveIntensity = winEm;
  }

  rebuildPathPoolsFromStreamer(cityV3) {
    const roads = [];
    const walks = [];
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
          roads.push({ pts, w, oneway, len, cx: mid[0], cz: mid[1] });
        }
      }
      for (const w of (rec.walkPaths || [])) {
        const pts = w.map(([x, z]) => [ox + x, oz + z]);
        const len = polylineLength(pts);
        if (len >= 18) {
          const mid = pts[Math.floor(pts.length / 2)];
          if (Math.abs(mid[0] - KRASNAYA_WORLD_X) < 420 && Math.abs(mid[1] - KRASNAYA_WORLD_Z) < 810) continue;
          walks.push({ pts, len, cx: mid[0], cz: mid[1] });
        }
      }
    }
    this.activeRoads = roads;
    this.activeWalks = walks;
    this.roadPoolDirty = false;
    this.parkedDirty = true;
  }

  _assignCarToRoad(car, road, idx, startAtEdge = false) {
    car.road = road;
    // Strict Russian right-hand traffic: divided one-way carriageways ONLY flow forward (dir=+1) in OSM direction!
    if (road.oneway) {
      car.dir = 1;
      const halfLane = Math.max(1.2, Math.min(2.2, road.w * 0.22));
      car.laneOff = (idx % 2 === 0) ? halfLane : -halfLane * 0.65;
    } else {
      car.dir = (idx % 2 === 0) ? 1 : -1;
      const halfLane = Math.max(1.35, Math.min(2.3, road.w * 0.24));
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

  /** Place curb-parked 3D cars neatly along outer right-hand curbs of nearby resident streets */
  _layoutParkedCars(playerX, playerZ, cityV3) {
    this.parkedDirty = false;
    this.lastParkedAnchor.x = playerX;
    this.lastParkedAnchor.z = playerZ;

    const nearRoads = this.activeRoads
      .filter(r => r.len >= 34 && Math.hypot(r.cx - playerX, r.cz - playerZ) < 280)
      .sort((a, b) => Math.hypot(a.cx - playerX, a.cz - playerZ) - Math.hypot(b.cx - playerX, b.cz - playerZ));

    let placed = 0;
    const elev = this.elevation;

    for (let rIdx = 0; rIdx < nearRoads.length && placed < this.parkedCars.length; rIdx++) {
      const road = nearRoads[rIdx];
      const curbOff = Math.max(2.7, road.w * 0.5 - 1.05);
      for (let d = 12; d < road.len - 12 && placed < this.parkedCars.length; d += 19) {
        // On divided one-way avenues, park strictly on the outer right-hand curb (+1), facing forward!
        const side = road.oneway ? 1 : (((placed + rIdx) % 2 === 0) ? 1 : -1);
        const p = samplePolylineOffset(road.pts, d, side * curbOff);
        if (Math.hypot(p.x - playerX, p.z - playerZ) < 10) continue;
        if (this._nearTramTrack(p.x, p.z, 3.3)) continue;
        if (cityV3 && cityV3.isBlockedWorld(p.x, p.z, 1.4)) continue;

        const car = this.parkedCars[placed];
        const gy = elev ? elev.heightWorld(p.x, p.z) : 0;
        car.position.set(p.x, gy + 0.06, p.z);
        car.rotation.set(0, p.yaw + (side < 0 ? Math.PI : 0), 0);
        car.visible = true;
        placed++;
      }
    }
    for (let i = placed; i < this.parkedCars.length; i++) {
      this.parkedCars[i].visible = false;
    }
  }

  update(dt, t, playerX, playerZ, cityV3) {
    this.reseedAcc += dt;
    if (this.roadPoolDirty || this.reseedAcc > 1.8) {
      this.reseedAcc = 0;
      if (cityV3) this.rebuildPathPoolsFromStreamer(cityV3);
    }
    if (this.parkedDirty || Math.hypot(playerX - this.lastParkedAnchor.x, playerZ - this.lastParkedAnchor.z) > 95) {
      if (this.activeRoads.length) this._layoutParkedCars(playerX, playerZ, cityV3);
    }

    const elev = this.elevation;

    // 1. Update Krasnodar trams along all 4 real routes
    for (const tr of this.trams) {
      tr.dist = (tr.dist + tr.speed * dt) % tr.len;
      const p = samplePolylineOffset(tr.pts, tr.dist, 0);
      const dPlayer = Math.hypot(p.x - playerX, p.z - playerZ);
      tr.group.visible = dPlayer < 750;
      if (!tr.group.visible) continue;
      const gy = elev ? elev.heightWorld(p.x, p.z) : 0;
      tr.group.position.set(p.x, gy + 0.12, p.z);
      tr.group.rotation.y = p.yaw;
    }

    // 2. Update pooled moving city traffic on nearby active CityTile v3 roads
    if (this.activeRoads.length) {
      const nearRoads = this.activeRoads.filter(r => Math.hypot(r.cx - playerX, r.cz - playerZ) < 460);
      const pool = nearRoads.length ? nearRoads : this.activeRoads;

      for (let i = 0; i < this.cars.length; i++) {
        const c = this.cars[i];
        const needsAssign = !c.road || Math.hypot(c.road.cx - playerX, c.road.cz - playerZ) > 520;
        if (needsAssign) {
          this._assignCarToRoad(c, pool[(i * 7 + Math.floor(t * 3)) % pool.length], i, false);
          c.mesh.visible = true;
        }
        c.dist += c.dir * c.speed * dt;
        if (c.dist < 0 || c.dist > c.road.len) {
          this._assignCarToRoad(c, pool[(i * 11 + Math.floor(t * 5)) % pool.length], i, true);
        }
        const p = samplePolylineOffset(c.road.pts, Math.max(0, Math.min(c.road.len, c.dist)), c.laneOff);
        const dP = Math.hypot(p.x - playerX, p.z - playerZ);
        c.mesh.visible = dP < 480 && dP > 5.5;
        if (!c.mesh.visible) continue;
        const gy = elev ? elev.heightWorld(p.x, p.z) : 0;
        c.mesh.position.set(p.x, gy + 0.06, p.z);
        c.mesh.rotation.y = p.yaw + (c.dir < 0 ? Math.PI : 0);
        for (const w of c.wheels) w.rotation.x -= c.speed * dt * 2.8;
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

  stats() {
    return {
      tramsTotal: this.trams.length,
      tramsVisible: this.trams.filter(tr => tr.group.visible).length,
      carsVisible: this.cars.filter(c => c.mesh.visible).length,
      parkedVisible: this.parkedCars.filter(c => c.visible).length,
      pedsVisible: this.peds.filter(p => p.group.visible).length,
      activeRoads: this.activeRoads.length,
      activeWalks: this.activeWalks.length,
    };
  }
}
