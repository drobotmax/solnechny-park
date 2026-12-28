import * as THREE from './vendor/three-bundle.js';

const SHARED_GLASS = new THREE.MeshPhysicalMaterial({
  color: 0x0b1522, metalness: 0.25, roughness: 0.06, clearcoat: 1.0, transparent: true, opacity: 0.90,
});
const SHARED_TIRE = new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.85, metalness: 0.08 });
const SHARED_RIM = new THREE.MeshStandardMaterial({ color: 0xc8d0da, roughness: 0.24, metalness: 0.88 });
const SHARED_TRIM = new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.45, metalness: 0.55 });
const SHARED_HEAD = new THREE.MeshBasicMaterial({ color: 0xfff5dc });
const SHARED_TAIL = new THREE.MeshBasicMaterial({ color: 0xff1e12 });
const SHARED_TAIL_DIM = new THREE.MeshBasicMaterial({ color: 0x520a08 });
const SHARED_TAXI_SIGN = new THREE.MeshBasicMaterial({ color: 0xffc824 });
const SHARED_BUS_WIN = new THREE.MeshStandardMaterial({
  color: 0xffe4b0, emissive: new THREE.Color(0xffb858), emissiveIntensity: 1.05, roughness: 0.15, metalness: 0.2,
});
const SHARED_BUS_LED = new THREE.MeshBasicMaterial({ color: 0xff9220 });

const WHEEL_GEO = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 12);
WHEEL_GEO.rotateZ(Math.PI / 2);
const RIM_GEO = new THREE.CylinderGeometry(0.21, 0.21, 0.255, 10);
RIM_GEO.rotateZ(Math.PI / 2);
const BUS_WHEEL_GEO = new THREE.CylinderGeometry(0.48, 0.48, 0.30, 12);
BUS_WHEEL_GEO.rotateZ(Math.PI / 2);

const PAINT_CACHE = new Map();
function getPaintMat(hex) {
  if (!PAINT_CACHE.has(hex)) {
    PAINT_CACHE.set(hex, new THREE.MeshPhysicalMaterial({
      color: hex, metalness: 0.72, roughness: 0.22, clearcoat: 0.95, clearcoatRoughness: 0.08,
    }));
  }
  return PAINT_CACHE.get(hex);
}

function addWheels(group, xs, zs, y, isBus = false) {
  const wheels = [];
  const geo = isBus ? BUS_WHEEL_GEO : WHEEL_GEO;
  for (const x of xs) {
    for (const z of zs) {
      const wg = new THREE.Group();
      wg.position.set(x, y, z);
      wg.add(new THREE.Mesh(geo, SHARED_TIRE));
      if (!isBus) wg.add(new THREE.Mesh(RIM_GEO, SHARED_RIM));
      group.add(wg);
      wheels.push(wg);
    }
  }
  return wheels;
}

export function buildVehicle(kind, bodyHex, lightsOn = true) {
  const g = new THREE.Group();
  const paint = getPaintMat(bodyHex);
  const headMat = lightsOn ? SHARED_HEAD : SHARED_TRIM;
  const tailMat = lightsOn ? SHARED_TAIL : SHARED_TAIL_DIM;
  let wheels = [];

  if (kind === 'bus') {
    // Low-floor Krasnodar city bus (10.2m long)
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.45, 2.55, 10.2), getPaintMat(0xdde6ef));
    body.position.set(0, 1.72, 0); g.add(body);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.49, 0.42, 10.22), getPaintMat(0x1f6b48));
    stripe.position.set(0, 0.85, 0); g.add(stripe);
    const sideWins = new THREE.Mesh(new THREE.BoxGeometry(2.48, 1.12, 8.6), SHARED_BUS_WIN);
    sideWins.position.set(0, 2.02, 0.25); g.add(sideWins);
    const frontWin = new THREE.Mesh(new THREE.BoxGeometry(2.22, 1.35, 0.12), SHARED_GLASS);
    frontWin.position.set(0, 2.02, -5.08); g.add(frontWin);
    // Glowing route LED board above windshield
    const routeBoard = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.24, 0.08), SHARED_BUS_LED);
    routeBoard.position.set(0, 2.82, -5.09); g.add(routeBoard);
    const ac = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.28, 3.2), SHARED_TRIM);
    ac.position.set(0, 3.12, -0.4); g.add(ac);
    [-0.92, 0.92].forEach(x => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.08), headMat);
      hl.position.set(x, 0.85, -5.12); g.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.08), tailMat);
      tl.position.set(x, 1.05, 5.12); g.add(tl);
    });
    wheels = addWheels(g, [-1.14, 1.14], [-3.15, 2.95], 0.48, true);
  } else if (kind === 'van') {
    const lower = new THREE.Mesh(new THREE.BoxGeometry(1.98, 1.02, 4.95), paint);
    lower.position.set(0, 0.84, 0); g.add(lower);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(1.90, 0.92, 3.85), paint);
    upper.position.set(0, 1.76, 0.42); g.add(upper);
    const ws = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.78, 0.14), SHARED_GLASS);
    ws.position.set(0, 1.70, -1.62); ws.rotation.x = -0.34; g.add(ws);
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.62, 2.55), SHARED_GLASS);
    sideGlass.position.set(0, 1.74, -0.10); g.add(sideGlass);
    const bumperF = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.26, 0.24), SHARED_TRIM);
    bumperF.position.set(0, 0.44, -2.42); g.add(bumperF);
    [-0.72, 0.72].forEach(x => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.14, 0.08), headMat);
      hl.position.set(x, 0.82, -2.48); g.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.42, 0.08), tailMat);
      tl.position.set(x, 0.98, 2.48); g.add(tl);
    });
    wheels = addWheels(g, [-0.92, 0.92], [-1.52, 1.56], 0.34);
  } else if (kind === 'suv') {
    const lower = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.78, 4.65), paint);
    lower.position.set(0, 0.76, 0); g.add(lower);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.68, 2.62), paint);
    cabin.position.set(0, 1.46, 0.26); g.add(cabin);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.80, 0.56, 2.38), SHARED_GLASS);
    glass.position.set(0, 1.46, 0.24); g.add(glass);
    const ws = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.68, 0.12), SHARED_GLASS);
    ws.position.set(0, 1.42, -1.16); ws.rotation.x = -0.45; g.add(ws);
    [-0.68, 0.68].forEach(x => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 2.1), SHARED_TRIM);
      rail.position.set(x, 1.83, 0.28); g.add(rail);
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.08), headMat);
      hl.position.set(x * 1.08, 0.84, -2.33); g.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.08), tailMat);
      tl.position.set(x * 1.06, 0.92, 2.33); g.add(tl);
    });
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.30, 0.08), SHARED_TRIM);
    grille.position.set(0, 0.72, -2.33); g.add(grille);
    wheels = addWheels(g, [-0.91, 0.91], [-1.42, 1.44], 0.36);
  } else {
    // Modern sedan or Yandex-style Krasnodar taxi
    const isTaxi = kind === 'taxi';
    const basePaint = isTaxi ? getPaintMat(0xf2f4f8) : paint;
    const lower = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.62, 4.58), basePaint);
    lower.position.set(0, 0.62, 0); g.add(lower);
    if (isTaxi) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.87, 0.22, 4.60), getPaintMat(0xf4b81a));
      stripe.position.set(0, 0.56, 0); g.add(stripe);
    }
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.60, 0.56, 2.15), basePaint);
    cabin.position.set(0, 1.18, 0.12); g.add(cabin);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.44, 1.92), SHARED_GLASS);
    glass.position.set(0, 1.17, 0.12); g.add(glass);
    const ws = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.62, 0.10), SHARED_GLASS);
    ws.position.set(0, 1.14, -1.06); ws.rotation.x = -0.58; g.add(ws);
    const rw = new THREE.Mesh(new THREE.BoxGeometry(1.50, 0.58, 0.10), SHARED_GLASS);
    rw.position.set(0, 1.14, 1.28); rw.rotation.x = 0.55; g.add(rw);
    if (isTaxi) {
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.22), lightsOn ? SHARED_TAXI_SIGN : SHARED_TRIM);
      sign.position.set(0, 1.54, -0.05); g.add(sign);
    }
    [-0.66, 0.66].forEach(x => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.10, 0.08), headMat);
      hl.position.set(x, 0.68, -2.30); g.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.10, 0.08), tailMat);
      tl.position.set(x, 0.72, 2.30); g.add(tl);
    });
    // Full-width subtle rear LED light bar on modern sedans
    if (!isTaxi && lightsOn) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.04, 0.06), tailMat);
      bar.position.set(0, 0.72, 2.30); g.add(bar);
    }
    wheels = addWheels(g, [-0.86, 0.86], [-1.38, 1.40], 0.34);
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
    eastLane.push([-s * axSin + 19.2 * axCos, s * axCos + 19.2 * axSin]);
    westLane.push([-s * axSin - 15.8 * axCos, s * axCos - 15.8 * axSin]);
  }
  const eastLen = polylineLength(eastLane);
  const westLen = polylineLength(westLane);
  const krasnayaSpecs = [
    { pts: eastLane, len: eastLen, dir: 1,  dist: 245, kind: 'taxi',  col: 0xf2f4f8, sp: 10.5 },
    { pts: eastLane, len: eastLen, dir: 1,  dist: 190, kind: 'suv',   col: 0x161b22, sp: 10.2 },
    { pts: eastLane, len: eastLen, dir: 1,  dist: 130, kind: 'bus',   col: 0xdde6ef, sp: 8.2  },
    { pts: eastLane, len: eastLen, dir: 1,  dist: 65,  kind: 'sedan', col: 0x8e1b22, sp: 10.8 },
    { pts: eastLane, len: eastLen, dir: 1,  dist: 390, kind: 'van',   col: 0xe8ecf2, sp: 9.4  },
    { pts: eastLane, len: eastLen, dir: 1,  dist: 480, kind: 'sedan', col: 0x384352, sp: 10.6 },
    { pts: westLane, len: westLen, dir: -1, dist: 270, kind: 'suv',   col: 0xe8ecf2, sp: 10.4 },
    { pts: westLane, len: westLen, dir: -1, dist: 340, kind: 'taxi',  col: 0xf2f4f8, sp: 11.0 },
    { pts: westLane, len: westLen, dir: -1, dist: 420, kind: 'sedan', col: 0x1e3858, sp: 10.1 },
    { pts: westLane, len: westLen, dir: -1, dist: 160, kind: 'bus',   col: 0xdde6ef, sp: 8.0  },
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
    const isKrasnaya = (r.name || '').includes('Красная');
    if (isKrasnaya) continue;
    candidates.push({ pts: r.pts, len, w: r.w, name: r.name || '' });
  }
  candidates.sort((a, b) => b.len - a.len);

  let idx = 0;
  for (const mr of candidates.slice(0, 18)) {
    const carsOnRoad = mr.len > 220 ? 2 : 1;
    for (let c = 0; c < carsOnRoad && traffic.length < 44; c++) {
      const kind = TRAFFIC_KINDS[idx % TRAFFIC_KINDS.length];
      const color = CAR_COLORS[idx % CAR_COLORS.length];
      const dir = (idx % 2 === 0) ? 1 : -1;
      const laneOff = dir * Math.min(2.3, mr.w * 0.24);
      const { car, wheels } = buildVehicle(kind, color, true);
      scene.add(car);
      traffic.push({
        mesh: car,
        wheels,
        pts: mr.pts,
        len: mr.len,
        laneOff,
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
  // Keep start hero lane clear
  blocked.push([18.0, 36.0, 14.0]);

  let count = 0;
  const maxParked = 76;
  const placed = [];

  // 1. Prioritize curbside parking bays along Krasnaya Street right beside storefronts
  const axCos = Math.cos(0.23), axSin = Math.sin(0.23);
  for (let s = -220; s <= 220 && count < 34; s += 16) {
    if (Math.abs(s) < 16) continue;
    for (const lat of [24.2, -21.8]) {
      const px = -s * axSin + lat * axCos;
      const pz = s * axCos + lat * axSin;
      if (blocked.some(([bx, bz, rad]) => Math.hypot(px - bx, pz - bz) < rad)) continue;
      if (placed.some(([ox, oz]) => Math.hypot(px - ox, pz - oz) < 7.0)) continue;
      const kind = parkedKinds[count % parkedKinds.length];
      const color = CAR_COLORS[(count * 3 + 1) % CAR_COLORS.length];
      const { car } = buildVehicle(kind, color, false);
      car.position.set(px, 0, pz);
      car.rotation.y = lat > 0 ? -0.23 : (-0.23 + Math.PI);
      scene.add(car);
      placed.push([px, pz]);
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
    const step = 17.5;
    for (let d = 14; d < len - 14 && count < maxParked; d += step) {
      const side = (count % 2 === 0) ? 1 : -1;
      const p = samplePolylineOffset(r.pts, d, side * curbOff);
      if (Math.abs(p.x) > 260 || Math.abs(p.z) > 460) continue;
      if (blocked.some(([bx, bz, rad]) => Math.hypot(p.x - bx, p.z - bz) < rad)) continue;
      if (placed.some(([px, pz]) => Math.hypot(p.x - px, p.z - pz) < 7.2)) continue;

      const kind = parkedKinds[count % parkedKinds.length];
      const color = CAR_COLORS[(count * 3 + 1) % CAR_COLORS.length];
      const { car } = buildVehicle(kind, color, false);
      car.position.set(p.x, 0, p.z);
      car.rotation.y = p.yaw + (side < 0 ? Math.PI : 0);
      scene.add(car);
      placed.push([p.x, p.z]);
      count++;
    }
  }
  return count;
}
