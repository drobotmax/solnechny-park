import * as THREE from './vendor/three-bundle.js';
import { mergeGeometries } from './vendor/three-bundle.js';
import { ARCH_STYLES, createCityMaterials } from './city-materials.js';
import { DynamicSignAtlas } from './sign-atlas.js';
import { createStorefrontMaterials, buildTileStorefronts } from './city-storefronts.js';
import { createStreetDetailAssets, buildTileStreetDetails } from './street-details.js';
import { PARK_TO_WORLD_Z, KRASNAYA_HERO_INNER } from './elevation.js';

function makeGeoFromArrays(pos, norm, uv) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.computeBoundingSphere();
  return g;
}

function buildTreeTemplateGeos() {
  const trunk = new THREE.CylinderGeometry(0.11, 0.22, 3.6, 6);
  trunk.translate(0, 1.8, 0);

  // 4 crossed foliage cards forming a lush volumetric crown (only 8 triangles per tree!)
  const fronds = [];
  for (let i = 0; i < 4; i++) {
    const p = new THREE.PlaneGeometry(4.4, 4.4);
    p.rotateY((i / 4) * Math.PI);
    p.rotateX((i % 2 === 0 ? 0.14 : -0.14));
    p.translate(0, 4.6 + (i % 2) * 0.25, 0);
    fronds.push(p);
  }
  const crown = mergeGeometries(fronds, false);
  return { trunk, crown };
}

function buildLampTemplateGeos() {
  const pole = new THREE.CylinderGeometry(0.06, 0.10, 6.8, 6);
  pole.translate(0, 3.4, 0);
  const bulb = new THREE.SphereGeometry(0.22, 7, 6);
  bulb.translate(0, 6.85, 0);
  return { pole, bulb };
}

const ZERO_MAT = new THREE.Matrix4().makeScale(0, 0, 0);

/**
 * 3-Level LOD CityTile v3 Streamer backed by a pool of Web Workers:
 * - LOD0 (0..380m): Full 8-style Krasnodar PBR facades, balconies, cornices, 3D pitched roofs, roads, sidewalks, instanced trees & lamps
 * - LOD1 (380..720m): Batched PBR buildings + roads (micro-details hidden automatically)
 * - LOD2 (0..2500m): Global 1-draw-call InstancedMesh skyline across all 54 km^2 (2,447 blocks), auto-masked where LOD0/1 tiles are loaded
 */
export class CityStreamerV3 {
  constructor(parent, wallPBR, asphPBR, pavePBR, {
    offsetX = 0,
    offsetZ = PARK_TO_WORLD_Z,
    loadRadius = 520,
    lod0Radius = 310,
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
    this.coveredSet = new Set(); // "ix,iz" of 256x256m tiles present in v3 manifest
    this.resident = new Map();   // id -> { entry, group, detailGroup, boxes, storefronts, names }
    this.pending = new Set();
    this.failed = new Set();
    this.ready = false;

    // Global LOD2 skyline InstancedMesh
    this.lod2Mesh = null;
    this.lod2Transforms = [];    // original Matrix4 per instance
    this.lod2ByTile = new Map(); // "ix,iz" -> [instanceIdx, ...]

    // Worker pool
    this.workers = [];
    this.workerNext = 0;
    this.workerCount = workerCount;
    this.inflight = new Map(); // id -> entry
    this.onTileChange = null;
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
  }

  async init(elevation) {
    const manifest = await fetch('../park/city-v3/manifest.json').then(r => (r.ok ? r.json() : null)).catch(() => null);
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

    // Boot Web Worker pool with shared elevation grid
    const elevPayload = elevation ? {
      cm: elevation.cm,
      cols: elevation.cols,
      rows: elevation.rows,
      step: elevation.step,
      minX: elevation.bounds.minX,
      minZ: elevation.bounds.minZ,
    } : null;

    for (let i = 0; i < this.workerCount; i++) {
      const w = new Worker('./city-worker.js', { type: 'module' });
      w.onmessage = ev => this._onWorkerMessage(ev.data);
      w.onerror = err => console.error('CityWorker error:', err);
      w.postMessage({ type: 'init', elevation: elevPayload, heroInner: KRASNAYA_HERO_INNER });
      this.workers.push(w);
    }

    // Load global LOD2 skyline in background (33 KB -> 2,447 blocks in 1 draw call!)
    if (manifest.lod2?.src) {
      this._loadLod2Skyline(`../park/city-v3/${manifest.lod2.src}`).catch(() => {});
    }

    this.ready = true;
    return manifest;
  }

  async _loadLod2Skyline(url) {
    const res = await fetch(url);
    if (!res.ok) return;
    const ds = new DecompressionStream('gzip');
    const text = await new Response(res.body.pipeThrough(ds)).text();
    const data = JSON.parse(text);
    const blocks = data.blocks || [];
    if (!blocks.length) return;

    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mesh = new THREE.InstancedMesh(geo, this.mats.lod2Skyline, blocks.length);
    mesh.frustumCulled = false;

    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const styleTint = {
      m: 0xd0d6de, // modern
      p: 0xa6aeb8, // panel
      k: 0xb69c8a, // khrushchev
      s: 0xc8b99e, // stalinist
      h: 0xb47e6a, // historic
      l: 0x627890, // mall
    };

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

    const group = new THREE.Group();
    group.position.set(entry.lx, 0, entry.lz);

    const detailGroup = new THREE.Group();
    group.add(detailGroup);

    const geom = msg.geom || {};
    const addMesh = (key, mat, target, receiveShadow = false) => {
      const b = geom[key];
      if (!b || !b.pos.length) return;
      const g = makeGeoFromArrays(b.pos, b.norm, b.uv);
      const m = new THREE.Mesh(g, mat);
      m.castShadow = false;
      m.receiveShadow = receiveShadow;
      target.add(m);
    };

    for (const style of ARCH_STYLES) {
      addMesh(`w_${style}`, this.mats.walls[style], group, false);
    }
    addMesh('roofFlat', this.mats.roofFlat, group, false);
    addMesh('roofPitched', this.mats.roofPitched, group, false);
    addMesh('roadMajor', this.mats.roadMajor, group, true);
    addMesh('roadMinor', this.mats.roadMinor, group, true);
    addMesh('walk', this.mats.walk, group, true);
    addMesh('grass', this.mats.grass, group, false);
    addMesh('parking', this.mats.parking, group, false);
    addMesh('water', this.mats.water, group, false);

    // LOD0 detail sub-meshes (hidden automatically beyond lod0Radius)
    addMesh('trim', this.mats.trim, detailGroup, false);
    addMesh('curb', this.mats.curb, detailGroup, false);
    addMesh('marking', this.mats.marking, detailGroup, false);

    // Instanced 3D trees in LOD0 detailGroup
    if (msg.trees && msg.trees.length >= 4) {
      const n = msg.trees.length / 4;
      const trunkInst = new THREE.InstancedMesh(this.treeGeo.trunk, this.mats.treeTrunk, n);
      const leafInst = new THREE.InstancedMesh(this.treeGeo.crown, this.mats.treeLeaf, n);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < n; i++) {
        const tx = msg.trees[i * 4];
        const ty = msg.trees[i * 4 + 1];
        const tz = msg.trees[i * 4 + 2];
        const sc = msg.trees[i * 4 + 3] || 1.0;
        dummy.position.set(tx, ty - 0.1, tz);
        dummy.rotation.set(0, (i * 2.399) % (Math.PI * 2), 0);
        dummy.scale.set(sc, sc * (0.9 + (i % 3) * 0.08), sc);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(i, dummy.matrix);
        leafInst.setMatrixAt(i, dummy.matrix);
      }
      trunkInst.instanceMatrix.needsUpdate = true;
      leafInst.instanceMatrix.needsUpdate = true;
      detailGroup.add(trunkInst);
      detailGroup.add(leafInst);
    }

    // Instanced streetlamps in LOD0 detailGroup
    if (msg.lamps && msg.lamps.length >= 3) {
      const n = msg.lamps.length / 3;
      const poleInst = new THREE.InstancedMesh(this.lampGeo.pole, this.mats.lampPole, n);
      const bulbInst = new THREE.InstancedMesh(this.lampGeo.bulb, this.mats.lampBulb, n);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < n; i++) {
        dummy.position.set(msg.lamps[i * 3], msg.lamps[i * 3 + 1] - 0.1, msg.lamps[i * 3 + 2]);
        dummy.rotation.set(0, 0, 0);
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

    // Batched real storefronts, backlit signs, awnings & outdoor cafe patios (4 draw calls per tile)
    const sfGroup = buildTileStorefronts(msg.storefronts, this.signAtlas, this.sfMats);
    if (sfGroup) detailGroup.add(sfGroup);

    // Street micro-details: night lamp halos, traffic lights, benches, trash bins, blue street-name plaques
    const stGroup = buildTileStreetDetails(
      { lamps: msg.lamps, junctions: msg.junctions, names: msg.names },
      this.streetAssets,
      this.signAtlas
    );
    if (stGroup) detailGroup.add(stGroup);

    this.parent.add(group);
    this._setLod2TileVisible(entry.key, false);

    const sfList = msg.storefronts || [];
    this.totalStorefronts += sfList.length;
    const rec = {
      entry,
      group,
      detailGroup,
      boxes: msg.boxes || new Float32Array(0),
      storefronts: sfList,
      driveRoads: msg.driveRoads || [],
      walkPaths: msg.walkPaths || [],
      names: msg.names || [],
    };
    this.resident.set(entry.id, rec);
    if (this.onTileChange) this.onTileChange('add', rec);
  }

  /** Fast AABB building collision check against resident CityTile v3 tiles */
  isBlockedWorld(wx, wz) {
    const px = wx - this.offsetX;
    const pz = wz - this.offsetZ;
    const ix = Math.floor(px / this.tileSize);
    const iz = Math.floor(pz / this.tileSize);
    // Check own tile + immediate neighbor if near edge
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const rec = this.resident.get(`v3_${ix + dx}_${iz + dz}`);
        if (!rec || !rec.boxes.length) continue;
        const lx = wx - rec.entry.lx;
        const lz = wz - rec.entry.lz;
        if (Math.abs(lx) > this.tileSize * 0.65 || Math.abs(lz) > this.tileSize * 0.65) continue;
        const b = rec.boxes;
        for (let i = 0; i < b.length; i += 4) {
          if (lx > b[i] && lx < b[i + 1] && lz > b[i + 2] && lz < b[i + 3]) return true;
        }
      }
    }
    return false;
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

    // 1. Evict far tiles & update LOD0/LOD1 visibility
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

    // 2. Dispatch closest missing tiles to Web Workers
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
