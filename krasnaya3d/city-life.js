import * as THREE from './vendor/three-bundle.js';
import { buildVehicle, samplePolylineOffset } from './vehicles.js';
import { PARK_TO_WORLD_Z, KRASNAYA_WORLD_X, KRASNAYA_WORLD_Z } from './elevation.js';

const CAR_COLORS = [0x1c2838, 0xd4dae2, 0x3b4450, 0x8e2428, 0x1e4a7c, 0x565c64, 0xc2b8a4, 0x264c3e];
const CAR_KINDS = ['sedan', 'suv', 'taxi', 'sedan', 'van', 'suv', 'bus', 'sedan'];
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

  // Lower skirt & upper body (14.4m long, 2.5m wide, 3.2m tall)
  const lower = new THREE.Mesh(new THREE.BoxGeometry(2.50, 1.15, 14.2), bodyMat);
  lower.position.y = 0.92; g.add(lower);
  const upper = new THREE.Mesh(new THREE.BoxGeometry(2.46, 1.65, 14.0), upperMat);
  upper.position.y = 2.30; g.add(upper);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.24, 13.4), roofMat);
  roof.position.y = 3.22; g.add(roof);

  // Warm illuminated passenger windows along sides + windshield
  const sideWin = new THREE.Mesh(new THREE.BoxGeometry(2.50, 1.05, 11.8), winMat);
  sideWin.position.y = 2.24; g.add(sideWin);
  const frontWin = new THREE.Mesh(new THREE.BoxGeometry(2.12, 1.24, 0.12), winMat);
  frontWin.position.set(0, 2.22, -7.02); g.add(frontWin);
  const rearWin = new THREE.Mesh(new THREE.BoxGeometry(2.12, 1.15, 0.12), winMat);
  rearWin.position.set(0, 2.22, 7.02); g.add(rearWin);

  // Glowing amber LED route number board (4, 5, 6, 7, 8, 20, 22)
  const ledTex = makeTramLedTex(routeNum);
  const ledMat = new THREE.MeshBasicMaterial({ map: ledTex });
  const ledFront = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.42), ledMat);
  ledFront.position.set(0, 2.98, -7.06);
  ledFront.rotation.y = Math.PI;
  g.add(ledFront);

  // Bogies & dark steel undercarriage
  for (const bz of [-4.2, 4.2]) {
    const bogie = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.48, 2.4), steelMat);
    bogie.position.set(0, 0.30, bz); g.add(bogie);
  }

  // Pantograph diamond arm on roof
  const pBase = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.18, 1.2), steelMat);
  pBase.position.set(0, 3.42, -1.2); g.add(pBase);
  const arm1 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.65, 5), steelMat);
  arm1.position.set(0, 4.05, -0.8); arm1.rotation.x = 0.55; g.add(arm1);
  const arm2 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.65, 5), steelMat);
  arm2.position.set(0, 4.05, -1.6); arm2.rotation.x = -0.55; g.add(arm2);
  const shoe = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.06, 0.14), steelMat);
  shoe.position.set(0, 4.72, -1.2); g.add(shoe);

  // Headlights & taillights
  for (const sx of [-0.82, 0.82]) {
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), headMat);
    hl.position.set(sx, 0.92, -7.12); g.add(hl);
    const tl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), tailMat);
    tl.position.set(sx, 1.05, 7.12); g.add(tl);
  }

  return { group: g, winMat };
}

/** Articulated procedural walking pedestrian (natural leg/arm stride, zero samba dance, ultra-fast!) */
function buildWalkingPedestrian(seed) {
  const g = new THREE.Group();
  const jacketMat = new THREE.MeshStandardMaterial({ color: JACKET_COLORS[seed % JACKET_COLORS.length], roughness: 0.78 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: PANTS_COLORS[seed % PANTS_COLORS.length], roughness: 0.85 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe2b896, roughness: 0.68 });
  const hairMat = new THREE.MeshStandardMaterial({ color: seed % 3 === 0 ? 0x221b16 : seed % 3 === 1 ? 0x5c3e26 : 0x8e6b44, roughness: 0.82 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.58, 0.24), jacketMat);
  torso.position.y = 1.16; g.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 7), skinMat);
  head.position.y = 1.60; g.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.135, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
  hair.position.y = 1.62; g.add(hair);

  const mkLimb = (w, h, d, mat, ox, oy) => {
    const pivot = new THREE.Group();
    pivot.position.set(ox, oy, 0);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.y = -h * 0.5;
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
 * Living Krasnodar Manager (Phase 6):
 * - Real Krasnodar trams cruising along all 4 routes from park/city/manifest.json
 * - 24 pooled 3D city vehicles dynamically spawning on resident CityTile v3 roads around the player
 * - 36 animated walking pedestrians strolling along resident sidewalks & park alleys
 */
export class CityLifeManager {
  constructor(parent, elevation) {
    this.parent = parent;
    this.elevation = elevation;
    this.root = new THREE.Group();
    parent.add(this.root);

    this.trams = [];
    this.tramWinMats = [];
    this.cars = [];
    this.peds = [];
    this.activeRoads = []; // [{ pts: [[wx, wz],...], len, cx, cz }]
    this.activeWalks = [];
    this.roadPoolDirty = true;
    this.reseedAcc = 0;
  }

  initTrams(tramRoutes) {
    if (!Array.isArray(tramRoutes) || !tramRoutes.length) return;
    const routeNums = ['5', '4', '20', '7', '8', '22', '6'];
    let idx = 0;

    for (const route of tramRoutes) {
      const rawPts = route.points || route.pts || [];
      if (rawPts.length < 2) continue;
      // Convert park coords -> world coords (+415 on Z)
      const pts = rawPts.map(([px, pz]) => [px, pz + PARK_TO_WORLD_Z]);
      const len = polylineLength(pts);
      if (len < 120) continue;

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
          speed: 7.5 + (idx % 3) * 1.1, // ~27-35 km/h real tram speed
        });
        idx++;
      }
    }
  }

  initPools(carCount = 24, pedCount = 34) {
    for (let i = 0; i < carCount; i++) {
      const kind = CAR_KINDS[i % CAR_KINDS.length];
      const hex = CAR_COLORS[(i * 3) % CAR_COLORS.length];
      const { car, wheels } = buildVehicle(kind, hex, true);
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
        const pts = r.map(([x, z]) => [ox + x, oz + z]);
        const len = polylineLength(pts);
        if (len >= 28) {
          const mid = pts[Math.floor(pts.length / 2)];
          // Skip inside Hero Krasnaya box where dedicated boulevard traffic runs
          if (Math.abs(mid[0] - KRASNAYA_WORLD_X) < 420 && Math.abs(mid[1] - KRASNAYA_WORLD_Z) < 810) continue;
          roads.push({ pts, len, cx: mid[0], cz: mid[1] });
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
  }

  update(dt, t, playerX, playerZ, cityV3) {
    this.reseedAcc += dt;
    if (this.roadPoolDirty || this.reseedAcc > 1.8) {
      this.reseedAcc = 0;
      if (cityV3) this.rebuildPathPoolsFromStreamer(cityV3);
    }

    const elev = this.elevation;

    // 1. Update Krasnodar trams along all 4 real routes (hide far trams for 0 GPU cost)
    for (const tr of this.trams) {
      tr.dist = (tr.dist + tr.speed * dt) % tr.len;
      const p = samplePolylineOffset(tr.pts, tr.dist, 0);
      const dPlayer = Math.hypot(p.x - playerX, p.z - playerZ);
      tr.group.visible = dPlayer < 750;
      if (!tr.group.visible) continue;
      const gy = elev ? elev.heightWorld(p.x, p.z) : 0;
      tr.group.position.set(p.x, gy + 0.08, p.z);
      tr.group.rotation.y = p.yaw;
    }

    // 2. Update pooled city traffic on nearby active CityTile v3 roads
    if (this.activeRoads.length) {
      const nearRoads = this.activeRoads.filter(r => Math.hypot(r.cx - playerX, r.cz - playerZ) < 460);
      const pool = nearRoads.length ? nearRoads : this.activeRoads;

      for (let i = 0; i < this.cars.length; i++) {
        const c = this.cars[i];
        const needsAssign = !c.road || Math.hypot(c.road.cx - playerX, c.road.cz - playerZ) > 520;
        if (needsAssign) {
          c.road = pool[(i * 7 + Math.floor(t * 3)) % pool.length];
          c.dist = ((i * 0.23) % 1) * c.road.len;
          c.mesh.visible = true;
        }
        c.dist += c.dir * c.speed * dt;
        if (c.dist < 0 || c.dist > c.road.len) {
          // Pick a fresh nearby road segment seamlessly
          c.road = pool[(i * 11 + Math.floor(t * 5)) % pool.length];
          c.dist = c.dir > 0 ? 0 : c.road.len;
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
      pedsVisible: this.peds.filter(p => p.group.visible).length,
      activeRoads: this.activeRoads.length,
      activeWalks: this.activeWalks.length,
    };
  }
}
