import * as THREE from './vendor/three-bundle.js';
import { mergeGeometries } from './vendor/three-bundle.js';

function createBranchingTreeParts(x, z, scale, seed, trunkGeos, canopyGeos) {
  let s = seed * 7919 + 104729;
  const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

  const h = (3.4 + rand() * 1.4) * scale;
  const trunk = new THREE.CylinderGeometry(0.11 * scale, 0.21 * scale, h, 6);
  trunk.translate(x, h * 0.5, z);
  trunkGeos.push(trunk);

  const branches = 4;
  for (let b = 0; b < branches; b++) {
    const ang = (b / branches) * Math.PI * 2 + rand() * 0.7;
    const blen = (1.65 + rand() * 0.65) * scale;
    const tilt = 0.52 + rand() * 0.28;
    const br = new THREE.CylinderGeometry(0.04 * scale, 0.09 * scale, blen, 5);
    br.translate(0, blen * 0.5, 0);
    br.rotateZ(tilt);
    br.rotateY(ang);
    const by = h * (0.64 + rand() * 0.24);
    br.translate(x, by, z);
    trunkGeos.push(br);

    // Foliage cluster at branch tip
    const tipR = Math.sin(tilt) * blen;
    const tipY = by + Math.cos(tilt) * blen;
    const rad = (0.95 + rand() * 0.45) * scale;
    const leaf = new THREE.DodecahedronGeometry(rad, 0);
    leaf.scale(1.15, 0.78, 1.15);
    leaf.translate(x + Math.cos(-ang) * tipR, tipY + 0.15 * scale, z + Math.sin(-ang) * tipR);
    canopyGeos.push(leaf);
  }

  // Crown foliage cap
  const crown = new THREE.DodecahedronGeometry((1.25 + rand() * 0.35) * scale, 0);
  crown.scale(1.15, 0.85, 1.15);
  crown.translate(x, h + 0.55 * scale, z);
  canopyGeos.push(crown);
}

export function buildBoulevardTreesAndBenches(scene, osmParks = []) {
  const trunkGeos = [];
  const canopyGeos = [];
  const woodGeos = [];
  const ironGeos = [];

  const axCos = Math.cos(0.23), axSin = Math.sin(0.23);
  let seed = 1;

  // 1. Branching boulevard trees + wooden benches flanking Alexandrovsky Boulevard
  for (let s = -320; s <= 320; s += 24) {
    if (Math.abs(s) < 22) continue; // Keep Triumphal Arch square open
    const cx = -s * axSin, cz = s * axCos;

    [-7.6, 7.6].forEach(lat => {
      const tx = cx + lat * axCos, tz = cz + lat * axSin;
      createBranchingTreeParts(tx, tz, 1.05 + (seed % 3) * 0.12, seed++, trunkGeos, canopyGeos);
    });

    // Boulevard bench facing center promenade
    if (Math.abs(s) % 48 === 0) {
      [-4.6, 4.6].forEach(lat => {
        const bx = cx + lat * axCos, bz = cz + lat * axSin;
        const rotY = -0.23 + (lat > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
        const seat = new THREE.BoxGeometry(2.1, 0.08, 0.50);
        seat.rotateY(rotY); seat.translate(bx, 0.48, bz);
        woodGeos.push(seat);
        const back = new THREE.BoxGeometry(2.1, 0.42, 0.07);
        back.translate(0, 0.24, -0.22);
        back.rotateY(rotY); back.translate(bx, 0.48, bz);
        woodGeos.push(back);
        [-0.85, 0.85].forEach(lx => {
          const leg = new THREE.BoxGeometry(0.08, 0.48, 0.46);
          leg.translate(lx, 0.24, 0);
          leg.rotateY(rotY); leg.translate(bx, 0, bz);
          ironGeos.push(leg);
        });
      });
    }
  }

  // 2. Park trees inside real OSM park polygons (centroids + perimeter offsets)
  for (const pts of osmParks) {
    if (!pts || pts.length < 3) continue;
    let cx = 0, cz = 0;
    for (const [x, z] of pts) { cx += x; cz += z; }
    cx /= pts.length; cz /= pts.length;
    if (Math.abs(cx) > 340 || Math.abs(cz) > 520) continue;
    if (Math.hypot(cx, cz) < 24) continue;
    createBranchingTreeParts(cx, cz, 1.15, seed++, trunkGeos, canopyGeos);
    if (pts.length >= 4) {
      const p0 = pts[0];
      const mx = (cx + p0[0]) * 0.5, mz = (cz + p0[1]) * 0.5;
      if (Math.hypot(mx - cx, mz - cz) > 4.5) {
        createBranchingTreeParts(mx, mz, 0.95, seed++, trunkGeos, canopyGeos);
      }
    }
  }

  if (trunkGeos.length) {
    scene.add(new THREE.Mesh(
      mergeGeometries(trunkGeos, false),
      new THREE.MeshStandardMaterial({ color: 0x352920, roughness: 0.90 })
    ));
  }
  if (canopyGeos.length) {
    scene.add(new THREE.Mesh(
      mergeGeometries(canopyGeos, false),
      new THREE.MeshStandardMaterial({ color: 0x1b3420, roughness: 0.84, metalness: 0.04 })
    ));
  }
  if (woodGeos.length) {
    scene.add(new THREE.Mesh(
      mergeGeometries(woodGeos, false),
      new THREE.MeshStandardMaterial({ color: 0x724b2e, roughness: 0.72 })
    ));
  }
  if (ironGeos.length) {
    scene.add(new THREE.Mesh(
      mergeGeometries(ironGeos, false),
      new THREE.MeshStandardMaterial({ color: 0x1e242b, roughness: 0.45, metalness: 0.70 })
    ));
  }
}

const COAT_COLORS = [0x1c2838, 0x7c322a, 0x3b4836, 0x8a6d4b, 0x26262b, 0x523654, 0xc2b8a8];
const UMBRELLA_COLORS = [0x1b2432, 0x8e2428, 0x244c6e, 0xc89a32];
const SKIN_MAT = new THREE.MeshStandardMaterial({ color: 0xdcb496, roughness: 0.75 });
const PANTS_MAT = new THREE.MeshStandardMaterial({ color: 0x1d222b, roughness: 0.85 });

function makePedestrian(coatHex, hasUmbrella, umbHex) {
  const g = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({ color: coatHex, roughness: 0.78 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.68, 0.24), coatMat);
  torso.position.y = 1.12; g.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), SKIN_MAT);
  head.position.y = 1.60; g.add(head);

  const legGeo = new THREE.BoxGeometry(0.14, 0.76, 0.16);
  legGeo.translate(0, -0.38, 0);
  const legL = new THREE.Mesh(legGeo, PANTS_MAT); legL.position.set(-0.11, 0.78, 0); g.add(legL);
  const legR = new THREE.Mesh(legGeo, PANTS_MAT); legR.position.set(0.11, 0.78, 0); g.add(legR);

  const armGeo = new THREE.BoxGeometry(0.11, 0.56, 0.12);
  armGeo.translate(0, -0.28, 0);
  const armL = new THREE.Mesh(armGeo, coatMat); armL.position.set(-0.27, 1.38, 0); g.add(armL);
  const armR = new THREE.Mesh(armGeo, coatMat); armR.position.set(0.27, 1.38, 0); g.add(armR);

  if (hasUmbrella) {
    const umbMat = new THREE.MeshStandardMaterial({ color: umbHex, roughness: 0.45, metalness: 0.12, side: THREE.DoubleSide });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.85, 5), PANTS_MAT);
    shaft.position.set(0.22, 1.65, -0.08); g.add(shaft);
    const dome = new THREE.Mesh(new THREE.ConeGeometry(0.58, 0.24, 10, 1, true), umbMat);
    dome.position.set(0.22, 2.08, -0.08); g.add(dome);
    armR.rotation.x = 0.65;
  }

  return { group: g, legL, legR, armL, armR, hasUmbrella };
}

function walkLen(pts) {
  let l = 0;
  for (let i = 0; i < pts.length - 1; i++) l += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
  return l;
}

function sampleWalk(pts, d) {
  let acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const dx = b[0] - a[0], dz = b[1] - a[1], seg = Math.hypot(dx, dz);
    if (acc + seg >= d || i === pts.length - 2) {
      const u = seg > 0.01 ? Math.max(0, Math.min(1, (d - acc) / seg)) : 0;
      return { x: a[0] + dx * u, z: a[1] + dz * u, yaw: Math.atan2(-dx, -dz) };
    }
    acc += seg;
  }
  return { x: pts[0][0], z: pts[0][1], yaw: 0 };
}

export function spawnPedestrians(scene, osmWalks = []) {
  const peds = [];
  const paths = [];

  // Dedicated central Alexandrovsky Boulevard promenade paths
  const axCos = Math.cos(0.23), axSin = Math.sin(0.23);
  [-2.6, 2.6].forEach(lat => {
    const pts = [];
    for (let s = -220; s <= 220; s += 20) {
      pts.push([-s * axSin + lat * axCos, s * axCos + lat * axSin]);
    }
    paths.push({ pts, len: walkLen(pts) });
  });

  // Nearby OSM sidewalks
  for (const w of osmWalks) {
    if (!w.pts || w.pts.length < 2) continue;
    const p0 = w.pts[0];
    if (Math.abs(p0[0]) > 180 || Math.abs(p0[1]) > 280) continue;
    const len = walkLen(w.pts);
    if (len >= 24) paths.push({ pts: w.pts, len });
  }

  let idx = 0;
  const maxPeds = 44;
  for (const path of paths) {
    const perPath = idx < 16 ? 8 : 2;
    for (let k = 0; k < perPath && peds.length < maxPeds; k++) {
      const hasUmb = (idx % 3 !== 0); // Most carry umbrellas in the rain
      const ped = makePedestrian(
        COAT_COLORS[idx % COAT_COLORS.length],
        hasUmb,
        UMBRELLA_COLORS[idx % UMBRELLA_COLORS.length]
      );
      scene.add(ped.group);
      peds.push({
        ...ped,
        pts: path.pts,
        len: path.len,
        dist: ((k + 0.25) / perPath) * path.len,
        dir: idx % 2 === 0 ? 1 : -1,
        speed: 1.15 + (idx % 4) * 0.16,
        phase: idx * 1.7,
      });
      idx++;
    }
  }
  return peds;
}

export function updatePedestrians(peds, dt, t) {
  for (const p of peds) {
    p.dist += p.dir * p.speed * dt;
    if (p.dist >= p.len) { p.dist = p.len; p.dir = -1; }
    else if (p.dist <= 0) { p.dist = 0; p.dir = 1; }
    const pos = sampleWalk(p.pts, p.dist);
    p.group.position.set(pos.x, 0.03, pos.z);
    p.group.rotation.y = pos.yaw + (p.dir < 0 ? Math.PI : 0);

    const swing = Math.sin(t * p.speed * 5.2 + p.phase) * 0.45;
    p.legL.rotation.x = swing;
    p.legR.rotation.x = -swing;
    p.armL.rotation.x = -swing * 0.7;
    if (!p.hasUmbrella) p.armR.rotation.x = swing * 0.7;
  }
}
