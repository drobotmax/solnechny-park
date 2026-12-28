import * as THREE from './vendor/three-bundle.js';

function buildLocomotive() {
  const g = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: 0xa82820, roughness: 0.35, metalness: 0.35 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd4a23c, roughness: 0.25, metalness: 0.85 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x22282c, roughness: 0.45, metalness: 0.65 });
  const lamp = new THREE.MeshBasicMaterial({ color: 0xfff0c0 });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.26, 3.1), dark);
  chassis.position.y = 0.36; chassis.castShadow = true; g.add(chassis);

  const boiler = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 1.65, 14), red);
  boiler.rotation.x = Math.PI / 2; boiler.position.set(0, 0.92, -0.55); boiler.castShadow = true; g.add(boiler);

  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.12, 0.72, 10), gold);
  funnel.position.set(0, 1.56, -1.05); g.add(funnel);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.45, 1.15), red);
  cab.position.set(0, 1.22, 0.78); cab.castShadow = true; g.add(cab);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.14, 1.38), dark);
  roof.position.set(0, 2.02, 0.78); g.add(roof);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), lamp);
  head.position.set(0, 0.92, -1.42); g.add(head);

  const wheels = [];
  const wGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.16, 12);
  wGeo.rotateZ(Math.PI / 2);
  for (const x of [-0.74, 0.74]) {
    for (const z of [-0.95, 0, 0.96]) {
      const w = new THREE.Mesh(wGeo, dark);
      w.position.set(x, 0.24, z); g.add(w);
      wheels.push(w);
    }
  }
  return { group: g, wheels };
}

function buildCoach(hex) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.42, metalness: 0.20 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8a5228, roughness: 0.72 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x22282c, roughness: 0.45, metalness: 0.65 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd4a23c, roughness: 0.28, metalness: 0.80 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.18, 2.1), dark);
  base.position.y = 0.34; g.add(base);
  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.62, 2.02), bodyMat);
  hull.position.y = 0.74; hull.castShadow = true; g.add(hull);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.12, 2.26), dark);
  roof.position.y = 2.08; roof.castShadow = true; g.add(roof);

  for (const x of [-0.64, 0.64]) {
    for (const z of [-0.88, 0, 0.88]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.05, 0.08), woodMat);
      post.position.set(x, 1.52, z); g.add(post);
    }
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 2.06), gold);
    trim.position.set(x * 1.08, 1.05, 0); g.add(trim);
  }
  const wheels = [];
  const wGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.16, 12);
  wGeo.rotateZ(Math.PI / 2);
  for (const x of [-0.72, 0.72]) {
    for (const z of [-0.66, 0.66]) {
      const w = new THREE.Mesh(wGeo, dark);
      w.position.set(x, 0.24, z); g.add(w);
      wheels.push(w);
    }
  }
  return { group: g, wheels };
}

function buildCatamaran(hex) {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.32, metalness: 0.15 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0xe6e2d8, roughness: 0.65 });
  [-0.58, 0.58].forEach(x => {
    const pont = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 3.1), hullMat);
    pont.position.set(x, 0.16, 0); pont.castShadow = true; g.add(pont);
  });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.14, 1.9), seatMat);
  deck.position.set(0, 0.36, 0.1); g.add(deck);
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.06, 1.65), hullMat);
  canopy.position.set(0, 1.48, 0.15); g.add(canopy);
  [-0.62, 0.62].forEach(x => [-0.6, 0.75].forEach(z => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.12, 6), seatMat);
    p.position.set(x, 0.92, z); g.add(p);
  }));
  return g;
}

/**
 * Spawns dynamic Solnechny Island actors:
 * 1. Real avenue trackless park train (locomotive + 3 coaches) on its exact park-avenue-train.js loop.
 * 2. 4 pedal catamarans gently cruising on Staraya Kuban lake.
 */
export function buildParkActors(scene) {
  // Real park-avenue-train.js route shifted by +415 on Z
  const rawPts = [
    new THREE.Vector3(22.4, 0.05, 61.0),
    new THREE.Vector3(27.6, 0.05, 87.2),
    new THREE.Vector3(36.0, 0.05, 120.0),
    new THREE.Vector3(41.0, 0.05, 141.0),
    new THREE.Vector3(49.2, 0.05, 176.0),
    new THREE.Vector3(53.0, 0.05, 174.0),
    new THREE.Vector3(44.8, 0.05, 140.0),
    new THREE.Vector3(39.8, 0.05, 119.0),
    new THREE.Vector3(31.4, 0.05, 86.5),
    new THREE.Vector3(26.2, 0.05, 60.0),
  ];
  const trainCurve = new THREE.CatmullRomCurve3(rawPts, true);
  const trainLen = trainCurve.getLength();

  const offsets = [0, 3.35, 5.95, 8.55];
  const units = [
    buildLocomotive(),
    buildCoach(0x28529e),
    buildCoach(0xd88822),
    buildCoach(0x267456),
  ];
  units.forEach(u => scene.add(u.group));

  // Pedal catamarans on Staraya Kuban lake near shoreMooring (-25.4, -12.5)
  const catColors = [0xd84638, 0x2c74b8, 0xe2a826, 0x2a8e62];
  const catamarans = catColors.map((hex, i) => {
    const mesh = buildCatamaran(hex);
    scene.add(mesh);
    return {
      mesh,
      cx: -65 + i * 38,
      cz: -52 - (i % 2) * 18,
      rx: 18 + i * 4,
      rz: 8 + (i % 2) * 5,
      speed: 0.11 + i * 0.02,
      phase: i * 1.55,
    };
  });

  let trainDist = 18.0;

  return {
    update(dt, t) {
      trainDist = (trainDist + dt * 2.1) % trainLen;
      for (let i = 0; i < units.length; i++) {
        const d = ((trainDist - offsets[i]) % trainLen + trainLen) % trainLen;
        const u = d / trainLen;
        const pos = trainCurve.getPointAt(u);
        const tan = trainCurve.getTangentAt(u);
        units[i].group.position.copy(pos);
        units[i].group.rotation.y = Math.atan2(-tan.x, -tan.z);
        for (const w of units[i].wheels) w.rotation.x -= dt * 8.5;
      }

      for (const c of catamarans) {
        const a = t * c.speed + c.phase;
        const x = c.cx + Math.cos(a) * c.rx;
        const z = c.cz + Math.sin(a) * c.rz;
        const dx = -Math.sin(a) * c.rx;
        const dz = Math.cos(a) * c.rz;
        c.mesh.position.set(x, 0.04 + Math.sin(t * 2.2 + c.phase) * 0.04, z);
        c.mesh.rotation.y = Math.atan2(-dx, -dz);
        c.mesh.rotation.z = Math.sin(t * 1.8 + c.phase) * 0.03;
      }
    },
  };
}
