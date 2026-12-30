import * as THREE from './vendor/three-bundle.js';
import { mergeGeometries } from './vendor/three-bundle.js';
import { ARCH_STYLES, createCityMaterials } from './city-materials.js?v=133';
import { DynamicSignAtlas } from './sign-atlas.js?v=133';
import { createStorefrontMaterials, buildTileStorefronts } from './city-storefronts.js?v=133';
import { createStreetDetailAssets, buildTileStreetDetails } from './street-details.js?v=133';
import { PARK_TO_WORLD_Z, KRASNAYA_HERO_INNER } from './elevation.js?v=133';

function makeGeoFromArrays(pos, norm, uv, col = null) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (col && col.length) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}

/** Branching 3D tree template (tapered trunk + 6 angled limbs + 16 painted leaf frond clusters in 2 draw calls!) */
function buildTreeTemplateGeos() {
  const barkGeos = [];
  const trunk = new THREE.CylinderGeometry(0.13, 0.25, 4.2, 7);
  trunk.translate(0, 2.1, 0);
  barkGeos.push(trunk);

  const frondPos = [], frondNorm = [], frondUv = [];
  const pushFrond = (cx, cy, cz, sz, ry, rx) => {
    const hs = sz * 0.5;
    const cyA = Math.cos(ry), syA = Math.sin(ry), cxA = Math.cos(rx), sxA = Math.sin(rx);
    const pts = [[-hs, -hs], [hs, -hs], [hs, hs], [-hs, hs]].map(([lx, ly]) => {
      const y1 = ly * cxA, z1 = ly * sxA;
      return [cx + lx * cyA + z1 * syA, cy + y1, cz - lx * syA + z1 * cyA];
    });
    const pushPt = p => {
      frondPos.push(p[0], p[1], p[2]);
      // Volumetric radial spherical normal from crown center (0, 4.1, 0) -> real sunlit top & deep shaded underside!
      const dx = p[0], dy = (p[1] - 4.1) * 0.85 + 0.75, dz = p[2];
      const nl = Math.hypot(dx, dy, dz) || 1;
      frondNorm.push(dx / nl, dy / nl, dz / nl);
    };
    pushPt(pts[0]); pushPt(pts[1]); pushPt(pts[2]);
    pushPt(pts[0]); pushPt(pts[2]); pushPt(pts[3]);
    frondUv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  };

  for (let b = 0; b < 6; b++) {
    const ang = (b / 6) * Math.PI * 2 + 0.35;
    const blen = 2.15 + (b % 2) * 0.45;
    const tilt = 0.58 + (b % 3) * 0.08;
    const br = new THREE.CylinderGeometry(0.045, 0.10, blen, 5);
    br.translate(0, blen * 0.5, 0);
    br.rotateZ(tilt);
    br.rotateY(ang);
    const by = 2.75 + (b % 3) * 0.42;
    br.translate(0, by, 0);
    barkGeos.push(br);

    const tipR = Math.sin(tilt) * blen;
    const tipY = by + Math.cos(tilt) * blen;
    const fx = Math.cos(-ang) * tipR, fz = Math.sin(-ang) * tipR;
    pushFrond(fx, tipY, fz, 2.9, ang, 0.24);
    pushFrond(fx, tipY, fz, 2.9, ang + Math.PI * 0.5, -0.22);
  }
  for (let k = 0; k < 2; k++) {
    const a = (k / 2) * Math.PI + 0.4;
    pushFrond(0, 5.15 + k * 0.38, 0, 3.5, a, 0.16);
    pushFrond(0, 5.15 + k * 0.38, 0, 3.5, a + Math.PI * 0.5, -0.16);
  }

  const trunkGeo = mergeGeometries(barkGeos, false);
  const crownGeo = new THREE.BufferGeometry();
  crownGeo.setAttribute('position', new THREE.Float32BufferAttribute(frondPos, 3));
  crownGeo.setAttribute('normal', new THREE.Float32BufferAttribute(frondNorm, 3));
  crownGeo.setAttribute('uv', new THREE.Float32BufferAttribute(frondUv, 2));
  crownGeo.computeBoundingSphere();

  return { trunk: trunkGeo, crown: crownGeo };
}

/** Sleek tapered Krasnodar cobra-head LED streetlight (pedestal base, mast, angled cantilever arm, luminaire head) */
function buildLampTemplateGeos() {
  const base = new THREE.CylinderGeometry(0.14, 0.21, 0.85, 8);
  base.translate(0, 0.425, 0);
  const collar = new THREE.CylinderGeometry(0.10, 0.14, 0.24, 8);
  collar.translate(0, 0.96, 0);
  const pole = new THREE.CylinderGeometry(0.065, 0.105, 6.25, 7);
  pole.translate(0, 3.98, 0);
  const arm = new THREE.CylinderGeometry(0.042, 0.055, 1.55, 6);
  arm.rotateX(Math.PI * 0.42);
  arm.translate(0, 7.05, 0.72);
  const housing = new THREE.BoxGeometry(0.32, 0.11, 0.62);
  housing.translate(0, 7.22, 1.44);
  const poleFull = mergeGeometries([base, collar, pole, arm, housing], false);
  const bulb = new THREE.BoxGeometry(0.24, 0.06, 0.46);
  bulb.translate(0, 7.15, 1.44);
  return { pole: poleFull, bulb };
}

/** Exact 2D point-in-polygon + edge clearance check against packed Float32Array colliders */
function pointHitsPackedColliders(buf, lx, lz, pad) {
  const padSq = pad * pad;
  let i = 0;
  const n = buf.length;
  while (i + 5 <= n) {
    const minX = buf[i];
    const maxX = buf[i + 1];
    const minZ = buf[i + 2];
    const maxZ = buf[i + 3];
    const count = buf[i + 4] | 0;
    const ptsStart = i + 5;
    i = ptsStart + count * 2;
    if (count < 3) continue;
    if (lx < minX || lx > maxX || lz < minZ || lz > maxZ) continue;

    let inside = false;
    let prevX = buf[ptsStart + (count - 1) * 2];
    let prevZ = buf[ptsStart + (count - 1) * 2 + 1];
    for (let k = 0; k < count; k++) {
      const curX = buf[ptsStart + k * 2];
      const curZ = buf[ptsStart + k * 2 + 1];

      // 1. Point-to-segment distance check (gives exact `pad` buffer around angled walls)
      const dx = curX - prevX, dz = curZ - prevZ;
      const lenSq = dx * dx + dz * dz;
      let t = lenSq > 1e-6 ? ((lx - prevX) * dx + (lz - prevZ) * dz) / lenSq : 0;
      if (t < 0) t = 0; else if (t > 1) t = 1;
      const px = prevX + t * dx - lx;
      const pz = prevZ + t * dz - lz;
      if (px * px + pz * pz < padSq) return true;

      // 2. Ray-casting even-odd point-in-polygon test
      if (((curZ > lz) !== (prevZ > lz)) &&
          (lx < ((prevX - curX) * (lz - curZ)) / ((prevZ - curZ) || 1e-9) + curX)) {
        inside = !inside;
      }
      prevX = curX;
      prevZ = curZ;
    }
    if (inside) return true;
  }
  return false;
}

const ZERO_MAT = new THREE.Matrix4().makeScale(0, 0, 0);

/**
 * 3-Level LOD CityTile v3 Streamer backed by a pool of Web Workers:
 * - LOD0 (0..320m): Full 8-style Krasnodar PBR facades (bump + roughness), plinths, parapets, 3D balconies,
 *   entrance canopies, AC units, raised curbs, dashed lanes, crosswalks, branching 3D trees, storefronts & street furniture
 * - LOD1 (320..520m): Batched PBR buildings + roads
 * - LOD2 (0..2500m): Global 1-draw-call InstancedMesh skyline across all 54 km^2
 */
export class CityStreamerV3 {
  constructor(parent, wallPBR, asphPBR, pavePBR, {
    offsetX = 0,
    offsetZ = PARK_TO_WORLD_Z,
    loadRadius = 520,
    lod0Radius = 330,
    workerCount = 2,
  } = {}) {
    this.parent = parent;
    this.offsetX = offsetX;
    this.offsetZ = offsetZ;
    this.loadRadius = loadRadius;
    this.lod0Radius = lod0Radius;

    this.mats = createCityMaterials(wallPBR, asphPBR, pavePBR);
    this.signAtlas = new DynamicSignAtlas();
    this.sfMats = createStorefrontMaterials(this.signAtlas);
    this.streetAssets = createStreetDetailAssets();
    this.treeGeo = buildTreeTemplateGeos();
    this.lampGeo = buildLampTemplateGeos();
    this.sharedGeos = new Set([
      this.treeGeo.trunk,
      this.treeGeo.crown,
      this.lampGeo.pole,
      this.lampGeo.bulb,
      ...this.streetAssets.sharedGeos,
    ]);
    this.totalStorefronts = 0;

    this.manifest = null;
    this.tileSize = 256;
    this.entries = [];
    this.coveredSet = new Set();
    this.resident = new Map();
    this.pending = new Set();
    this.failed = new Set();
    this.ready = false;

    this.lod2Mesh = null;
    this.lod2Transforms = [];
    this.lod2ByTile = new Map();
    this.aviationBeacons = null;
    this.aviationMat = null;

    this.workers = [];
    this.workerNext = 0;
    this.workerCount = workerCount;
    this.inflight = new Map();
    this.onTileChange = null;
    this.isBlockedGroundWorld = null; // optional CTY3 raster safety check: (wx, wz) => true if road/parking/water/building
  }

  coversParkPoint(px, pz) {
    if (!this.coveredSet.size) return false;
    const ix = Math.floor(px / this.tileSize);
    const iz = Math.floor(pz / this.tileSize);
    return this.coveredSet.has(`${ix},${iz}`);
  }

  setTimeMode(mode) {
    this.mats.setTimeMode(mode);
    this.sfMats.setTimeMode(mode);
    this.streetAssets.setTimeMode(mode);
    if (this.aviationBeacons) this.aviationBeacons.visible = mode !== 'day';
  }

  setWeather(weather) {
    if (this.mats.setWeather) this.mats.setWeather(weather);
  }

  updateSignals(t) {
    this.streetAssets.updateSignals(t);
    if (this.aviationMat && this.aviationBeacons?.visible) {
      this.aviationMat.opacity = 0.25 + 0.72 * (0.5 + 0.5 * Math.sin(t * 3.2));
    }
  }

  async init(elevation, tramRoutes = []) {
    const manifest = await fetch('../park/city-v3/manifest.json', { credentials: 'same-origin' }).then(r => (r.ok ? r.json() : null)).catch(() => null);
    if (!manifest || !Array.isArray(manifest.tiles)) return null;

    this.manifest = manifest;
    this.tileSize = manifest.tileSize || 256;

    for (const t of manifest.tiles) {
      const key = `${t.ix},${t.iz}`;
      this.coveredSet.add(key);
      this.entries.push({
        id: `v3_${t.ix}_${t.iz}`,
        key,
        ix: t.ix,
        iz: t.iz,
        cx: t.cx,
        cz: t.cz,
        lx: t.cx + this.offsetX,
        lz: t.cz + this.offsetZ,
        url: new URL(`../park/city-v3/${t.src}`, location.href).href,
        bCount: t.b || 0,
        sfCount: t.sf || 0,
      });
    }

    const elevPayload = elevation ? {
      cm: elevation.cm,
      cols: elevation.cols,
      rows: elevation.rows,
      step: elevation.step,
      minX: elevation.bounds.minX,
      minZ: elevation.bounds.minZ,
    } : null;

    for (let i = 0; i < this.workerCount; i++) {
      // Classic Worker (no ES imports in city-worker.js): 100% Safari/iPadOS compatible & always sends same-origin cookies
      const w = new Worker('./city-worker.js?v=133');
      w.onmessage = ev => this._onWorkerMessage(ev.data);
      w.onerror = err => console.error('CityWorker error:', err);
      w.postMessage({ type: 'init', elevation: elevPayload, heroInner: KRASNAYA_HERO_INNER, tramRoutes });
      this.workers.push(w);
    }

    if (manifest.lod2?.src) {
      this._loadLod2Skyline(`../park/city-v3/${manifest.lod2.src}`).catch(() => {});
    }

    this.ready = true;
    return manifest;
  }

  async _loadLod2Skyline(url) {
    const res = await fetch(url, { credentials: 'same-origin' });
    if (!res.ok) return;
    const rawBuf = await res.arrayBuffer();
    const bytes = new Uint8Array(rawBuf);
    let text;
    if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
      const ds = new DecompressionStream('gzip');
      text = await new Response(new Blob([rawBuf]).stream().pipeThrough(ds)).text();
    } else {
      text = new TextDecoder('utf-8').decode(bytes);
    }
    const data = JSON.parse(text);
    const blocks = data.blocks || [];
    if (!blocks.length) return;

    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mesh = new THREE.InstancedMesh(geo, this.mats.lod2Skyline, blocks.length);
    mesh.frustumCulled = false;

    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const styleTint = {
      m: 0xd0d6de,
      p: 0xa6aeb8,
      k: 0xb69c8a,
      s: 0xc8b99e,
      h: 0xb47e6a,
      l: 0x627890,
    };

    const beaconPts = [];
    for (let i = 0; i < blocks.length; i++) {
      const [bx, by, bz, sx, sy, sz, stChar] = blocks[i];
      const inHero =
        bx >= KRASNAYA_HERO_INNER.minX && bx <= KRASNAYA_HERO_INNER.maxX &&
        bz >= KRASNAYA_HERO_INNER.minZ && bz <= KRASNAYA_HERO_INNER.maxZ;

      dummy.position.set(bx + this.offsetX, by + sy * 0.5 - 0.8, bz + this.offsetZ);
      dummy.scale.set(Math.max(4, sx * 0.94), sy + 0.8, Math.max(4, sz * 0.94));
      dummy.updateMatrix();
      const mat4 = dummy.matrix.clone();
      this.lod2Transforms.push(mat4);

      if (sy >= 38.0) {
        beaconPts.push(bx + this.offsetX, by + sy + 1.2, bz + this.offsetZ);
      }

      const tix = Math.floor(bx / this.tileSize);
      const tiz = Math.floor(bz / this.tileSize);
      const tKey = `${tix},${tiz}`;
      if (!this.lod2ByTile.has(tKey)) this.lod2ByTile.set(tKey, []);
      this.lod2ByTile.get(tKey).push(i);

      const hideNow = inHero || this.resident.has(`v3_${tix}_${tiz}`);
      mesh.setMatrixAt(i, hideNow ? ZERO_MAT : mat4);
      col.setHex(styleTint[stChar] || 0xaeb4bc);
      mesh.setColorAt(i, col);
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    this.parent.add(mesh);
    this.lod2Mesh = mesh;

    // 1-draw-call blinking red aviation warning beacons atop all >=38m Krasnodar skyscrapers!
    if (beaconPts.length >= 3) {
      const bGeo = new THREE.BufferGeometry();
      bGeo.setAttribute('position', new THREE.Float32BufferAttribute(beaconPts, 3));
      this.aviationMat = new THREE.PointsMaterial({
        color: 0xff2838,
        size: 3.4,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.aviationBeacons = new THREE.Points(bGeo, this.aviationMat);
      this.aviationBeacons.frustumCulled = false;
      this.parent.add(this.aviationBeacons);
    }
  }

  _setLod2TileVisible(tileKey, visible) {
    if (!this.lod2Mesh) return;
    const indices = this.lod2ByTile.get(tileKey);
    if (!indices || !indices.length) return;
    for (const idx of indices) {
      this.lod2Mesh.setMatrixAt(idx, visible ? this.lod2Transforms[idx] : ZERO_MAT);
    }
    this.lod2Mesh.instanceMatrix.needsUpdate = true;
  }

  _onWorkerMessage(msg) {
    if (msg.type === 'error') {
      console.error('CityWorker tile error:', msg.id, msg.error);
      this.pending.delete(msg.id);
      this.inflight.delete(msg.id);
      this.failed.add(msg.id);
      return;
    }
    if (msg.type !== 'built') return;

    const entry = this.inflight.get(msg.id);
    this.pending.delete(msg.id);
    this.inflight.delete(msg.id);
    if (!entry) return;

    try {
      const group = new THREE.Group();
      group.position.set(entry.lx, 0, entry.lz);

      const detailGroup = new THREE.Group();
      group.add(detailGroup);

      const geom = msg.geom || {};
      const addMesh = (key, mat, target, castShadow = false, receiveShadow = false) => {
        const b = geom[key];
        if (!b || !b.pos.length || !mat) return;
        const g = makeGeoFromArrays(b.pos, b.norm, b.uv, b.col || null);
        const m = new THREE.Mesh(g, mat);
        m.castShadow = castShadow;
        m.receiveShadow = receiveShadow;
        target.add(m);
      };

      for (const style of ARCH_STYLES) {
        addMesh(`w_${style}`, this.mats.walls[style], group, true, true);
      }
      addMesh('roofFlat', this.mats.roofFlat, group, true, true);
      addMesh('roofPitched', this.mats.roofPitched, group, true, true);
      addMesh('roadMajor', this.mats.roadMajor, group, false, true);
      addMesh('roadMinor', this.mats.roadMinor, group, false, true);
      addMesh('walk', this.mats.walk, group, false, true);
      addMesh('grass', this.mats.grass, group, false, true);
      addMesh('parking', this.mats.parking, group, false, true);
      addMesh('water', this.mats.water, group, false, false);

      addMesh('plinth', this.mats.plinth, detailGroup, true, true);
      addMesh('trim', this.mats.trim, detailGroup, true, true);
      addMesh('detailDark', this.mats.detailDark, detailGroup, true, true);
      addMesh('detailLight', this.mats.detailLight, detailGroup, true, true);
      addMesh('balconyGlass', this.mats.balconyGlass, detailGroup, false, true);
      addMesh('balconySiding', this.mats.balconySiding, detailGroup, true, true);
      addMesh('skyCrown', this.mats.skyCrown, group, false, false);
      addMesh('curb', this.mats.curb, detailGroup, false, true);
      addMesh('marking', this.mats.marking, detailGroup, false, true);
      addMesh('solidMarking', this.mats.solidMarking, detailGroup, false, true);
      addMesh('crosswalk', this.mats.crosswalk, detailGroup, false, true);

      const isSafeLocal = (lx, lz) => {
        if (!this.isBlockedGroundWorld) return true;
        return !this.isBlockedGroundWorld(entry.lx + lx, entry.lz + lz);
      };

      if (msg.trees && msg.trees.length >= 4) {
        const validTrees = [];
        for (let i = 0; i < msg.trees.length; i += 4) {
          if (isSafeLocal(msg.trees[i], msg.trees[i + 2])) {
            validTrees.push([msg.trees[i], msg.trees[i + 1], msg.trees[i + 2], msg.trees[i + 3] || 1.0]);
          }
        }
        if (validTrees.length) {
          const trunkInst = new THREE.InstancedMesh(this.treeGeo.trunk, this.mats.treeTrunk, validTrees.length);
          const leafInst = new THREE.InstancedMesh(this.treeGeo.crown, this.mats.treeLeaf, validTrees.length);
          trunkInst.castShadow = true;
          trunkInst.receiveShadow = true;
          leafInst.castShadow = true;
          leafInst.receiveShadow = true;
          const dummy = new THREE.Object3D();
          const treeTint = new THREE.Color();
          const TREE_TINTS = [0xffffff, 0xe8f6d4, 0xd8ecc8, 0xf2f0c8, 0xcce4bc];
          for (let i = 0; i < validTrees.length; i++) {
            const [tx, ty, tz, rawSc] = validTrees[i];
            const sc = rawSc * 1.08;
            dummy.position.set(tx, ty - 0.1, tz);
            dummy.rotation.set(0, (i * 2.399) % (Math.PI * 2), 0);
            dummy.scale.set(sc, sc * (0.88 + (i % 4) * 0.08), sc);
            dummy.updateMatrix();
            trunkInst.setMatrixAt(i, dummy.matrix);
            leafInst.setMatrixAt(i, dummy.matrix);
            treeTint.setHex(TREE_TINTS[i % TREE_TINTS.length]);
            leafInst.setColorAt(i, treeTint);
          }
          trunkInst.instanceMatrix.needsUpdate = true;
          leafInst.instanceMatrix.needsUpdate = true;
          if (leafInst.instanceColor) leafInst.instanceColor.needsUpdate = true;
          detailGroup.add(trunkInst);
          detailGroup.add(leafInst);
        }
      }

      if (msg.lamps && msg.lamps.length >= 4) {
        const validLamps = [];
        for (let i = 0; i < msg.lamps.length; i += 4) {
          if (isSafeLocal(msg.lamps[i], msg.lamps[i + 2])) {
            validLamps.push([msg.lamps[i], msg.lamps[i + 1], msg.lamps[i + 2], msg.lamps[i + 3]]);
          }
        }
        if (validLamps.length) {
          const poleInst = new THREE.InstancedMesh(this.lampGeo.pole, this.mats.lampPole, validLamps.length);
          const bulbInst = new THREE.InstancedMesh(this.lampGeo.bulb, this.mats.lampBulb, validLamps.length);
          poleInst.castShadow = true;
          const dummy = new THREE.Object3D();
          for (let i = 0; i < validLamps.length; i++) {
            const [lx, ly, lz, yaw] = validLamps[i];
            dummy.position.set(lx, ly - 0.1, lz);
            dummy.rotation.set(0, yaw, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            poleInst.setMatrixAt(i, dummy.matrix);
            bulbInst.setMatrixAt(i, dummy.matrix);
          }
          poleInst.instanceMatrix.needsUpdate = true;
          bulbInst.instanceMatrix.needsUpdate = true;
          detailGroup.add(poleInst);
          detailGroup.add(bulbInst);
        }
      }

      try {
        const sfGroup = buildTileStorefronts(msg.storefronts, this.signAtlas, this.sfMats, msg.buildingSigns);
        if (sfGroup) detailGroup.add(sfGroup);
      } catch (e) {
        console.error('Storefront mount error:', entry.id, e);
      }

      try {
        const stGroup = buildTileStreetDetails(
          {
            lamps: msg.lamps,
            benches: msg.benches,
            stops: msg.stops,
            planters: msg.planters,
            cwSigns: msg.cwSigns,
            signals: msg.signals,
            names: msg.names,
            isSafeWorld: isSafeLocal,
          },
          this.streetAssets,
          this.signAtlas
        );
        if (stGroup) detailGroup.add(stGroup);
      } catch (e) {
        console.error('StreetDetails mount error:', entry.id, e);
      }

      this.parent.add(group);
      this._setLod2TileVisible(entry.key, false);

      const sfList = msg.storefronts || [];
      this.totalStorefronts += sfList.length;
      const jnWorld = [];
      if (msg.junctions && msg.junctions.length >= 3) {
        for (let i = 0; i < msg.junctions.length; i += 3) {
          jnWorld.push({ wx: entry.lx + msg.junctions[i], wz: entry.lz + msg.junctions[i + 2] });
        }
      }
      const rec = {
        entry,
        group,
        detailGroup,
        colliders: msg.colliders || new Float32Array(0),
        storefronts: sfList,
        driveRoads: msg.driveRoads || [],
        walkPaths: msg.walkPaths || [],
        junctions: jnWorld,
        names: msg.names || [],
      };
      this.resident.set(entry.id, rec);
      if (this.onTileChange) this.onTileChange('add', rec);
    } catch (err) {
      console.error('CityStreamer mount error:', entry.id, err);
      this.failed.add(entry.id);
    }
  }

  /** Exact polygonal building collision check against resident CityTile v3 tiles (zero false walls on diagonal streets!) */
  isBlockedWorld(wx, wz, pad = 0.95) {
    const px = wx - this.offsetX;
    const pz = wz - this.offsetZ;
    const ix = Math.floor(px / this.tileSize);
    const iz = Math.floor(pz / this.tileSize);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const rec = this.resident.get(`v3_${ix + dx}_${iz + dz}`);
        if (!rec || !rec.colliders.length) continue;
        const lx = wx - rec.entry.lx;
        const lz = wz - rec.entry.lz;
        if (Math.abs(lx) > this.tileSize * 0.65 || Math.abs(lz) > this.tileSize * 0.65) continue;
        if (pointHitsPackedColliders(rec.colliders, lx, lz, pad)) return true;
      }
    }
    return false;
  }

  /** Draw live OSM vector roads & building silhouettes on the GTA HUD minimap across all 105 km^2 */
  drawOnMinimap(ctx, activeX, activeZ, sc) {
    if (!this.resident.size) return;
    const maxR = 260;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const rec of this.resident.values()) {
      const ox = rec.entry.lx;
      const oz = rec.entry.lz;
      if (Math.abs(ox - activeX) > maxR + 140 || Math.abs(oz - activeZ) > maxR + 140) continue;

      // Subtle building footprint shadows from packed colliders [minX,maxX,minZ,maxZ,n,...]
      const c = rec.colliders;
      if (c && c.length >= 5) {
        ctx.fillStyle = 'rgba(42, 56, 78, 0.72)';
        let i = 0;
        while (i + 4 < c.length) {
          const minX = ox + c[i], maxX = ox + c[i + 1];
          const minZ = oz + c[i + 2], maxZ = oz + c[i + 3];
          const n = c[i + 4] | 0;
          if (Math.abs((minX + maxX) * 0.5 - activeX) < maxR && Math.abs((minZ + maxZ) * 0.5 - activeZ) < maxR) {
            ctx.fillRect((minX - activeX) * sc, (minZ - activeZ) * sc, Math.max(1.5, (maxX - minX) * sc), Math.max(1.5, (maxZ - minZ) * sc));
          }
          i += 5 + n * 2;
        }
      }

      // Crisp drivable street network
      for (const r of (rec.driveRoads || [])) {
        const pts = Array.isArray(r) ? r : r.pts;
        if (!pts || pts.length < 2) continue;
        const w = Array.isArray(r) ? 7.0 : (r.w || 7.0);
        ctx.strokeStyle = w >= 9.5 ? '#8ca8c8' : '#58708e';
        ctx.lineWidth = Math.max(1.4, w * sc * 0.62);
        ctx.beginPath();
        for (let k = 0; k < pts.length; k++) {
          const mx = (ox + pts[k][0] - activeX) * sc;
          const my = (oz + pts[k][1] - activeZ) * sc;
          if (k === 0) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  async ensureReadyAround(wx, wz, timeoutMs = 2600) {
    if (!this.ready) return;
    this.update(wx, wz);
    const px = wx - this.offsetX;
    const pz = wz - this.offsetZ;
    const ix = Math.floor(px / this.tileSize);
    const iz = Math.floor(pz / this.tileSize);
    const targetId = `v3_${ix}_${iz}`;
    if (!this.coveredSet.has(`${ix},${iz}`)) return;
    const deadline = performance.now() + timeoutMs;
    while (performance.now() < deadline) {
      this.update(wx, wz);
      if (this.resident.has(targetId) || this.failed.has(targetId)) {
        if (this.pending.size <= 3) break;
      }
      await new Promise(r => setTimeout(r, 35));
    }
  }

  update(playerX, playerZ) {
    if (!this.ready) return;

    const evictR = this.loadRadius + 180;
    for (const [id, rec] of this.resident.entries()) {
      const d = Math.hypot(rec.entry.lx - playerX, rec.entry.lz - playerZ);
      if (d > evictR) {
        this.parent.remove(rec.group);
        rec.group.traverse(o => {
          if ((o.isMesh || o.isPoints) && !this.sharedGeos.has(o.geometry)) {
            o.geometry.dispose();
          }
        });
        this.totalStorefronts = Math.max(0, this.totalStorefronts - rec.storefronts.length);
        this.resident.delete(id);
        this._setLod2TileVisible(rec.entry.key, true);
        if (this.onTileChange) this.onTileChange('remove', rec);
      } else {
        rec.detailGroup.visible = d <= this.lod0Radius;
      }
    }

    const maxPending = this.workerCount * 4;
    if (this.pending.size >= maxPending) return;

    const wanted = [];
    for (const e of this.entries) {
      if (this.resident.has(e.id) || this.pending.has(e.id) || this.failed.has(e.id)) continue;
      const d = Math.hypot(e.lx - playerX, e.lz - playerZ);
      if (d <= this.loadRadius) wanted.push({ e, d });
    }
    wanted.sort((a, b) => a.d - b.d);

    while (this.pending.size < maxPending && wanted.length) {
      const { e } = wanted.shift();
      this.pending.add(e.id);
      this.inflight.set(e.id, e);
      const w = this.workers[this.workerNext % this.workers.length];
      this.workerNext++;
      w.postMessage({ type: 'build', id: e.id, url: e.url });
    }
  }
}
