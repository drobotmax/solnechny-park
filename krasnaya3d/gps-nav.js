import * as THREE from './vendor/three-bundle.js';
import { PARK_TO_WORLD_Z } from './elevation.js?v=207';

/** Crisp animated chevron texture for the 3D holographic GPS road ribbon */
function makeGpsRibbonTex() {
  const w = 128, h = 256;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  // Soft glowing side rails
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0.0, 'rgba(30, 198, 255, 0.0)');
  g.addColorStop(0.14, 'rgba(38, 214, 255, 0.42)');
  g.addColorStop(0.5, 'rgba(64, 228, 255, 0.24)');
  g.addColorStop(0.86, 'rgba(38, 214, 255, 0.42)');
  g.addColorStop(1.0, 'rgba(30, 198, 255, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Bright forward chevron arrows pointing along +V (flipY=true -> smaller canvas Y is higher V = forward!)
  ctx.strokeStyle = 'rgba(218, 252, 255, 0.96)';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const cy of [74, 202]) {
    ctx.beginPath();
    ctx.moveTo(26, cy + 30);
    ctx.lineTo(64, cy - 22);
    ctx.lineTo(102, cy + 30);
    ctx.stroke();
  }

  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

class MinHeap {
  constructor() { this.a = []; }
  push(node, f) {
    const a = this.a;
    a.push({ node, f });
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].f <= a[i].f) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop() {
    const a = this.a;
    if (!a.length) return null;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      const n = a.length;
      while (true) {
        let s = i, l = i * 2 + 1, r = l + 1;
        if (l < n && a[l].f < a[s].f) s = l;
        if (r < n && a[r].f < a[s].f) s = r;
        if (s === i) break;
        [a[i], a[s]] = [a[s], a[i]];
        i = s;
      }
    }
    return top;
  }
  get size() { return this.a.length; }
}

/**
 * 54 km^2 Road-Snapped GPS Navigator for Krasnodar:
 * - Instant A* shortest-path over 7,693 real OSM road nodes (park/city-v3/road-graph.json.gz)
 * - 3D animated cyan chevron ribbon hugging GEDTM30 elevation + tall destination beacon
 * - Turn-by-turn HUD instructions, remaining distance, ETA & arrival detection
 * - Live route rendering on both the full M city map and the HUD circular minimap
 */
export class GpsNavigator {
  constructor(parent, elevation, { onArrive = null } = {}) {
    this.parent = parent;
    this.elevation = elevation;
    this.onArrive = onArrive;

    this.root = new THREE.Group();
    parent.add(this.root);

    this.ready = false;
    this.nodes = null;   // Float32Array [x0, z0, ...] in park coords
    this.nodeCount = 0;
    this.adj = null;     // Array<Array<{ to, dist, cost, nameIdx }>>
    this.names = [];

    this.ribbonTex = makeGpsRibbonTex();
    this.ribbonMat = new THREE.MeshBasicMaterial({
      map: this.ribbonTex,
      color: 0x8ce8ff,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
    });
    this.ribbonMesh = null;

    // Destination beacon (tall glowing sky column + pulsing ring)
    this.beaconGroup = new THREE.Group();
    this.beaconGroup.visible = false;
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x38d8ff,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.2, 54, 16, 1, true), beamMat);
    beam.position.y = 27;
    this.beaconGroup.add(beam);

    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xdaf8ff,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.45, 54, 10, 1, true), coreMat);
    core.position.y = 27;
    this.beaconGroup.add(core);

    this.beaconRing = new THREE.Mesh(
      new THREE.RingGeometry(2.4, 3.6, 28),
      new THREE.MeshBasicMaterial({ color: 0x4ce2ff, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false })
    );
    this.beaconRing.rotation.x = -Math.PI / 2;
    this.beaconRing.position.y = 0.35;
    this.beaconGroup.add(this.beaconRing);
    this.root.add(this.beaconGroup);

    this.activeRoute = null; // { destName, destWx, destWz, pts: [{wx,wz,name}], cumDist: [], totalDist, curSeg }
  }

  setElevation(elevation) {
    this.elevation = elevation;
  }

  async init() {
    try {
      const res = await fetch('../park/city-v3/road-graph.json.gz');
      if (!res.ok) return false;
      const ds = new DecompressionStream('gzip');
      const text = await new Response(res.body.pipeThrough(ds)).text();
      const data = JSON.parse(text);
      this.nodeCount = data.nodeCount || (data.nodes.length / 2);
      this.nodes = new Float32Array(data.nodes);
      this.names = data.names || [];

      const adj = Array.from({ length: this.nodeCount }, () => []);
      const edges = data.edges || [];
      for (let i = 0; i < edges.length; i += 6) {
        const u = edges[i];
        const v = edges[i + 1];
        const dist = edges[i + 2];
        const cost = edges[i + 3];
        const ow = edges[i + 4];
        const nameIdx = edges[i + 5];
        adj[u].push({ to: v, dist, cost, nameIdx });
        if (ow === 0) {
          adj[v].push({ to: u, dist, cost, nameIdx });
        } else {
          // Soft high-penalty reverse fallback so one-way dead-ends never break routing
          adj[v].push({ to: u, dist, cost: cost * 6.5, nameIdx });
        }
      }
      this.adj = adj;
      // Build real Krasnodar street search index (every named OSM street -> midpoint park coords & yaw!)
      const stAcc = new Map();
      for (let i = 0; i < edges.length; i += 6) {
        const u = edges[i], v = edges[i + 1], nameIdx = edges[i + 5];
        if (nameIdx < 0 || !this.names[nameIdx]) continue;
        let rec = stAcc.get(nameIdx);
        if (!rec) {
          const ux = this.nodes[u * 2], uz = this.nodes[u * 2 + 1];
          const vx = this.nodes[v * 2], vz = this.nodes[v * 2 + 1];
          rec = { name: this.names[nameIdx], sumX: 0, sumZ: 0, n: 0, sampleX: ux, sampleZ: uz, yaw: Math.atan2(-(vx - ux), -(vz - uz)) };
          stAcc.set(nameIdx, rec);
        }
        rec.sumX += this.nodes[u * 2];
        rec.sumZ += this.nodes[u * 2 + 1];
        rec.n++;
      }
      this.streetIndex = [];
      for (const rec of stAcc.values()) {
        // Snap midpoint to actual road node on that street
        const mx = rec.sumX / rec.n, mz = rec.sumZ / rec.n;
        const ni = this._nearestNode(mx, mz);
        const px = ni >= 0 ? this.nodes[ni * 2] : rec.sampleX;
        const pz = ni >= 0 ? this.nodes[ni * 2 + 1] : rec.sampleZ;
        this.streetIndex.push({ name: rec.name, lower: rec.name.toLowerCase(), parkX: px, parkZ: pz, yaw: rec.yaw });
      }
      this.streetIndex.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
      this.ready = true;
      return true;
    } catch (err) {
      console.error('GPS road-graph load error:', err);
      return false;
    }
  }

  searchStreets(query, limit = 18) {
    if (!this.streetIndex || !query) return [];
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    const starts = [], contains = [];
    for (const st of this.streetIndex) {
      if (st.lower.startsWith(q)) starts.push(st);
      else if (st.lower.includes(q)) contains.push(st);
      if (starts.length + contains.length >= limit * 2) break;
    }
    return [...starts, ...contains].slice(0, limit);
  }

  _nearestNode(px, pz) {
    let best = -1, bestD2 = Infinity;
    const nd = this.nodes;
    for (let i = 0; i < this.nodeCount; i++) {
      const dx = nd[i * 2] - px;
      const dz = nd[i * 2 + 1] - pz;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) { bestD2 = d2; best = i; }
    }
    return best;
  }

  /** Return exact nearest real OSM road pose { x, z, yaw, street } for instant Unstuck / Snap-to-Road (J) */
  getNearestRoadPose(wx, wz) {
    if (!this.ready) return null;
    const ni = this._nearestNode(wx, wz - PARK_TO_WORLD_Z);
    if (ni < 0) return null;
    const px = this.nodes[ni * 2], pz = this.nodes[ni * 2 + 1];
    let yaw = 0;
    let street = 'Ближайшая дорога';
    const edges = this.adj[ni];
    if (edges && edges.length) {
      const e = edges[0];
      const tx = this.nodes[e.to * 2], tz = this.nodes[e.to * 2 + 1];
      yaw = Math.atan2(-(tx - px), -(tz - pz));
      if (e.nameIdx >= 0 && this.names[e.nameIdx]) street = this.names[e.nameIdx];
    }
    return { x: px, z: pz + PARK_TO_WORLD_Z, yaw, street };
  }

  _astar(startIdx, goalIdx) {
    const n = this.nodeCount;
    const nd = this.nodes;
    const gx = nd[goalIdx * 2], gz = nd[goalIdx * 2 + 1];

    const gScore = new Float32Array(n);
    gScore.fill(Infinity);
    const prevNode = new Int32Array(n);
    prevNode.fill(-1);
    const prevName = new Int16Array(n);
    prevName.fill(-1);
    const closed = new Uint8Array(n);

    gScore[startIdx] = 0;
    const heap = new MinHeap();
    heap.push(startIdx, Math.hypot(nd[startIdx * 2] - gx, nd[startIdx * 2 + 1] - gz) * 0.9);

    while (heap.size) {
      const cur = heap.pop().node;
      if (cur === goalIdx) break;
      if (closed[cur]) continue;
      closed[cur] = 1;

      const curG = gScore[cur];
      const edges = this.adj[cur];
      for (let i = 0; i < edges.length; i++) {
        const e = edges[i];
        if (closed[e.to]) continue;
        const cand = curG + e.cost;
        if (cand < gScore[e.to]) {
          gScore[e.to] = cand;
          prevNode[e.to] = cur;
          prevName[e.to] = e.nameIdx;
          const h = Math.hypot(nd[e.to * 2] - gx, nd[e.to * 2 + 1] - gz) * 0.92;
          heap.push(e.to, cand + h);
        }
      }
    }

    if (prevNode[goalIdx] === -1 && startIdx !== goalIdx) return null;

    const path = [];
    let c = goalIdx;
    while (c !== -1) {
      const nmIdx = prevName[c];
      path.push({
        wx: nd[c * 2],
        wz: nd[c * 2 + 1] + PARK_TO_WORLD_Z,
        name: nmIdx >= 0 ? this.names[nmIdx] : '',
      });
      if (c === startIdx) break;
      c = prevNode[c];
    }
    path.reverse();
    return path;
  }

  /** Build a real road-snapped route from player's world coords to target world coords */
  setRoute(startWx, startWz, destWx, destWz, destName = 'Точка назначения') {
    if (!this.ready) return null;
    const sIdx = this._nearestNode(startWx, startWz - PARK_TO_WORLD_Z);
    const gIdx = this._nearestNode(destWx, destWz - PARK_TO_WORLD_Z);
    if (sIdx < 0 || gIdx < 0) return null;

    const path = this._astar(sIdx, gIdx);
    if (!path || path.length < 2) return null;

    // Append exact clicked destination point at end
    const last = path[path.length - 1];
    if (Math.hypot(last.wx - destWx, last.wz - destWz) > 5) {
      path.push({ wx: destWx, wz: destWz, name: destName });
    }

    const cumDist = [0];
    let total = 0;
    for (let i = 1; i < path.length; i++) {
      total += Math.hypot(path[i].wx - path[i - 1].wx, path[i].wz - path[i - 1].wz);
      cumDist.push(total);
    }

    this.activeRoute = {
      destName,
      destWx,
      destWz,
      pts: path,
      cumDist,
      totalDist: total,
      curSeg: 0,
      remainingDist: total,
      nextTurn: { icon: '⬆', distM: Math.round(total), street: path[1]?.name || destName },
    };

    this._rebuild3DRibbon(path);

    const gy = this.elevation ? this.elevation.heightWorld(destWx, destWz) : 0;
    this.beaconGroup.position.set(destWx, gy, destWz);
    this.beaconGroup.visible = true;

    return this.activeRoute;
  }

  clearRoute() {
    this.activeRoute = null;
    this.beaconGroup.visible = false;
    if (this.ribbonMesh) {
      this.root.remove(this.ribbonMesh);
      this.ribbonMesh.geometry.dispose();
      this.ribbonMesh = null;
    }
  }

  _rebuild3DRibbon(pts) {
    if (this.ribbonMesh) {
      this.root.remove(this.ribbonMesh);
      this.ribbonMesh.geometry.dispose();
      this.ribbonMesh = null;
    }
    const pos = [], uv = [];
    const halfW = 1.45;
    let dist = 0;

    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const dx = b.wx - a.wx, dz = b.wz - a.wz;
      const len = Math.hypot(dx, dz);
      if (len < 0.3) continue;
      const nx = (-dz / len) * halfW, nz = (dx / len) * halfW;

      const steps = Math.max(1, Math.ceil(len / 10.0));
      for (let s = 0; s < steps; s++) {
        const t0 = s / steps, t1 = (s + 1) / steps;
        const p0x = a.wx + dx * t0, p0z = a.wz + dz * t0;
        const p1x = a.wx + dx * t1, p1z = a.wz + dz * t1;
        const segLen = len / steps;

        const ax0 = p0x - nx, az0 = p0z - nz;
        const ax1 = p0x + nx, az1 = p0z + nz;
        const bx0 = p1x - nx, bz0 = p1z - nz;
        const bx1 = p1x + nx, bz1 = p1z + nz;

        const y00 = (this.elevation ? this.elevation.heightWorld(ax0, az0) : 0) + 0.24;
        const y01 = (this.elevation ? this.elevation.heightWorld(ax1, az1) : 0) + 0.24;
        const y10 = (this.elevation ? this.elevation.heightWorld(bx0, bz0) : 0) + 0.24;
        const y11 = (this.elevation ? this.elevation.heightWorld(bx1, bz1) : 0) + 0.24;

        const v0 = dist * 0.12, v1 = (dist + segLen) * 0.12;
        // CCW from +Y so holographic chevron ribbon faces strictly UP!
        pos.push(
          ax0, y00, az0,  ax1, y01, az1,  bx1, y11, bz1,
          ax0, y00, az0,  bx1, y11, bz1,  bx0, y10, bz0
        );
        uv.push(0, v0, 1, v0, 1, v1, 0, v0, 1, v1, 0, v1);
        dist += segLen;
      }
    }

    if (!pos.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    this.ribbonMesh = new THREE.Mesh(g, this.ribbonMat);
    this.ribbonMesh.frustumCulled = false;
    this.root.add(this.ribbonMesh);
  }

  update(dt, t, playerX, playerZ) {
    if (!this.activeRoute) return null;

    // Animate chevron arrows scrolling forward along route + pulsing destination ring
    this.ribbonTex.offset.y = -(t * 1.45) % 1;
    const pulse = 1.0 + Math.sin(t * 4.0) * 0.18;
    this.beaconRing.scale.set(pulse, pulse, 1);

    const rt = this.activeRoute;
    const pts = rt.pts;

    // Check arrival
    const directDist = Math.hypot(rt.destWx - playerX, rt.destWz - playerZ);
    if (directDist < 28) {
      const arrivedName = rt.destName;
      this.clearRoute();
      if (this.onArrive) this.onArrive(arrivedName);
      return null;
    }

    // Find closest segment along route to track live remaining distance & next turn
    let bestSeg = rt.curSeg;
    let bestD2 = Infinity;
    let bestT = 0;
    const searchStart = Math.max(0, rt.curSeg - 3);
    const searchEnd = Math.min(pts.length - 2, rt.curSeg + 35);
    for (let i = searchStart; i <= searchEnd; i++) {
      const a = pts[i], b = pts[i + 1];
      const dx = b.wx - a.wx, dz = b.wz - a.wz;
      const lsq = dx * dx + dz * dz;
      const u = lsq > 1e-4 ? Math.max(0, Math.min(1, ((playerX - a.wx) * dx + (playerZ - a.wz) * dz) / lsq)) : 0;
      const px = a.wx + dx * u - playerX;
      const pz = a.wz + dz * u - playerZ;
      const d2 = px * px + pz * pz;
      if (d2 < bestD2) { bestD2 = d2; bestSeg = i; bestT = u; }
    }
    // If player strayed >140m off the route, silently re-route from current position!
    if (bestD2 > 140 * 140) {
      return this.setRoute(playerX, playerZ, rt.destWx, rt.destWz, rt.destName);
    }

    rt.curSeg = bestSeg;
    const segLen = rt.cumDist[bestSeg + 1] - rt.cumDist[bestSeg];
    const progressDist = rt.cumDist[bestSeg] + segLen * bestT;
    rt.remainingDist = Math.max(0, rt.totalDist - progressDist);

    // Scan ahead for next meaningful turn (>32 deg)
    let turnIcon = '⬆';
    let turnDist = rt.remainingDist;
    let turnStreet = rt.destName;
    for (let i = bestSeg + 1; i < pts.length - 1; i++) {
      const dAhead = rt.cumDist[i] - progressDist;
      if (dAhead < 12) continue;
      if (dAhead > 450) break;
      const a = pts[i - 1], b = pts[i], c = pts[i + 1];
      const ux = b.wx - a.wx, uz = b.wz - a.wz;
      const vx = c.wx - b.wx, vz = c.wz - b.wz;
      const lu = Math.hypot(ux, uz), lv = Math.hypot(vx, vz);
      if (lu < 3 || lv < 3) continue;
      const cross = (ux * vz - uz * vx) / (lu * lv);
      const dot = (ux * vx + uz * vz) / (lu * lv);
      const ang = Math.atan2(cross, dot);
      if (Math.abs(ang) > 0.56) {
        // In Three.js XZ (+X right, +Z down), cross > 0 means turning RIGHT, cross < 0 means turning LEFT
        turnIcon = ang > 0 ? '➡' : '⬅';
        turnDist = dAhead;
        turnStreet = c.name || b.name || rt.destName;
        break;
      }
    }
    if (rt.remainingDist < 90) {
      turnIcon = '🏁';
      turnDist = rt.remainingDist;
      turnStreet = rt.destName;
    }

    rt.nextTurn = { icon: turnIcon, distM: Math.round(turnDist), street: turnStreet };
    return rt;
  }

  /** Return a smooth look-ahead road target along the active GPS route for GTA Cinematic Autopilot (O) */
  getAutopilotTarget(wx, wz, lookAhead = 22) {
    const rt = this.activeRoute;
    if (!rt || !rt.pts || rt.pts.length < 2) return null;
    const pts = rt.pts;
    const seg = Math.min(rt.curSeg || 0, pts.length - 2);
    const curDist = rt.cumDist[seg] || 0;
    const targetDist = Math.min(rt.totalDist, curDist + lookAhead);
    let i = seg;
    while (i < pts.length - 2 && rt.cumDist[i + 1] < targetDist) i++;
    const segLen = Math.max(0.01, rt.cumDist[i + 1] - rt.cumDist[i]);
    const u = Math.max(0, Math.min(1, (targetDist - rt.cumDist[i]) / segLen));
    const a = pts[i], b = pts[i + 1];
    return {
      wx: a.wx + (b.wx - a.wx) * u,
      wz: a.wz + (b.wz - a.wz) * u,
      remainingDist: rt.remainingDist,
    };
  }

  /** Draw glowing cyan GPS route onto circular HUD minimap */
  drawOnMinimap(ctx, centerX, centerZ, sc) {
    if (!this.activeRoute) return;
    const pts = this.activeRoute.pts;
    ctx.save();
    ctx.strokeStyle = '#36e0ff';
    ctx.lineWidth = 3.2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    let started = false;
    for (let i = Math.max(0, this.activeRoute.curSeg); i < pts.length; i++) {
      const mx = (pts[i].wx - centerX) * sc;
      const my = (pts[i].wz - centerZ) * sc;
      if (!started) { ctx.moveTo(mx, my); started = true; }
      else ctx.lineTo(mx, my);
    }
    ctx.stroke();

    // Destination dot on minimap
    const dx = (this.activeRoute.destWx - centerX) * sc;
    const dy = (this.activeRoute.destWz - centerZ) * sc;
    if (dx * dx + dy * dy < 78 * 78) {
      ctx.fillStyle = '#38f0ff';
      ctx.beginPath(); ctx.arc(dx, dy, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    ctx.restore();
  }

  /** Draw glowing cyan GPS route onto the full-screen M city map */
  drawOnCityMap(ctx, toCanvas) {
    if (!this.activeRoute) return;
    const pts = this.activeRoute.pts;
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 224, 255, 0.95)';
    ctx.lineWidth = 3.4;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.shadowColor = '#38e0ff';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const [cx, cy] = toCanvas(pts[i].wx, pts[i].wz - PARK_TO_WORLD_Z);
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Destination beacon pin
    const [fx, fy] = toCanvas(this.activeRoute.destWx, this.activeRoute.destWz - PARK_TO_WORLD_Z);
    ctx.fillStyle = '#38f0ff';
    ctx.beginPath(); ctx.arc(fx, fy, 7, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
  }
}
