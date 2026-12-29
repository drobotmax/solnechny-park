// Web Worker: asynchronously fetches, gunzips, and builds Transferable PBR geometry
// for CityTile v3 (256x256m) tiles so main thread stays locked at 60 FPS while driving.

const STYLE_UV_SCALE = {
  private:    [9.0,  6.4],
  historic:   [11.2, 10.2],
  stalinist:  [12.8, 14.0],
  khrushchev: [11.5, 12.2],
  panel:      [12.0, 12.0],
  modern:     [14.5, 12.4],
  mall:       [15.0, 14.0],
  utility:    [10.0, 6.5],
};

let elev = null;
let heroInner = null;

function heightPark(px, pz) {
  if (!elev) return 0;
  const col = (px - elev.minX) / elev.step;
  const row = (pz - elev.minZ) / elev.step;
  const i = Math.min(elev.cols - 2, Math.max(0, Math.floor(col)));
  const j = Math.min(elev.rows - 2, Math.max(0, Math.floor(row)));
  const u = Math.min(1, Math.max(0, col - i));
  const v = Math.min(1, Math.max(0, row - j));
  const k = j * elev.cols + i;
  const a = elev.cm[k];
  const b = elev.cm[k + 1];
  const c = elev.cm[k + elev.cols];
  const d = elev.cm[k + elev.cols + 1];
  return (u + v <= 1 ? a + u * (b - a) + v * (c - a) : d + (1 - u) * (c - d) + (1 - v) * (b - d)) / 100;
}

function insideHero(px, pz) {
  return !!heroInner &&
    px >= heroInner.minX && px <= heroInner.maxX &&
    pz >= heroInner.minZ && pz <= heroInner.maxZ;
}

function makeBucket() {
  return { pos: [], norm: [], uv: [] };
}

function pushQuad(b, ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, nx, ny, nz, u0, v0, u1, v1) {
  b.pos.push(
    ax, ay, az,  bx, by, bz,  cx, cy, cz,
    ax, ay, az,  cx, cy, cz,  dx, dy, dz
  );
  b.norm.push(
    nx, ny, nz,  nx, ny, nz,  nx, ny, nz,
    nx, ny, nz,  nx, ny, nz,  nx, ny, nz
  );
  b.uv.push(
    u0, v0,  u1, v0,  u1, v1,
    u0, v0,  u1, v1,  u0, v1
  );
}

function pushTri(b, ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz, u0, v0, u1, v1, u2, v2) {
  b.pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
  b.norm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
  b.uv.push(u0, v0, u1, v1, u2, v2);
}

function pushBox(b, cx, cy, cz, tx, tz, nx, nz, w, h, d) {
  const hw = w * 0.5, hh = h * 0.5, hd = d * 0.5;
  const pt = (u, v, n) => [cx + tx * u + nx * n, cy + v, cz + tz * u + nz * n];
  const fbl = pt(-hw, -hh, hd), fbr = pt(hw, -hh, hd), ftr = pt(hw, hh, hd), ftl = pt(-hw, hh, hd);
  const bbl = pt(-hw, -hh, -hd), bbr = pt(hw, -hh, -hd), btr = pt(hw, hh, -hd), btl = pt(-hw, hh, -hd);
  pushQuad(b, ...fbl, ...fbr, ...ftr, ...ftl, nx, 0, nz, 0, 0, 1, 1);
  pushQuad(b, ...bbr, ...bbl, ...btl, ...btr, -nx, 0, -nz, 0, 0, 1, 1);
  pushQuad(b, ...ftl, ...ftr, ...btr, ...btl, 0, 1, 0, 0, 0, 1, 1);
  pushQuad(b, ...bbl, ...bbr, ...fbr, ...fbl, 0, -1, 0, 0, 0, 1, 1);
  pushQuad(b, ...fbr, ...bbr, ...btr, ...ftr, tx, 0, tz, 0, 0, 1, 1);
  pushQuad(b, ...bbl, ...fbl, ...ftl, ...btl, -tx, 0, -tz, 0, 0, 1, 1);
}

/** Fast ear-clipping triangulation for simple 2D polygons (x, z) -> index triples */
function triangulate2D(pts) {
  const n = pts.length;
  if (n < 3) return [];
  if (n === 3) return [0, 1, 2];

  // Ensure CCW winding in (x, z) where signedArea = sum(x1*z2 - x2*z1) < 0 means CCW in Three.js XZ (+X right, +Z down)
  let area = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    area += a[0] * b[1] - b[0] * a[1];
  }
  const idx = [];
  for (let i = 0; i < n; i++) idx.push(area > 0 ? (n - 1 - i) : i);

  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const ptInTri = (p, a, b, c) => {
    const d1 = cross(a, b, p), d2 = cross(b, c, p), d3 = cross(c, a, p);
    return (d1 <= 1e-6 && d2 <= 1e-6 && d3 <= 1e-6);
  };

  const out = [];
  let guard = n * n + 8;
  while (idx.length > 3 && guard-- > 0) {
    let clipped = false;
    const m = idx.length;
    for (let i = 0; i < m; i++) {
      const i0 = idx[(i - 1 + m) % m];
      const i1 = idx[i];
      const i2 = idx[(i + 1) % m];
      const a = pts[i0], b = pts[i1], c = pts[i2];
      if (cross(a, b, c) >= -1e-6) continue; // reflex or collinear
      let hasInside = false;
      for (let j = 0; j < m; j++) {
        const k = idx[j];
        if (k === i0 || k === i1 || k === i2) continue;
        if (ptInTri(pts[k], a, b, c)) { hasInside = true; break; }
      }
      if (!hasInside) {
        out.push(i0, i1, i2);
        idx.splice(i, 1);
        clipped = true;
        break;
      }
    }
    if (!clipped) {
      // Degenerate fallback fan
      out.push(idx[0], idx[1], idx[2]);
      idx.splice(1, 1);
    }
  }
  if (idx.length === 3) out.push(idx[0], idx[1], idx[2]);
  return out;
}

function buildRibbonTerrain(bucket, pts, width, cx, cz, yOff, uvScale) {
  const half = width * 0.5;
  let dist = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    if (len < 0.15) continue;
    const nx = (-dz / len) * half, nz = (dx / len) * half;

    // Subdivide long road segments every ~14m so asphalt hugs Krasnodar hills smoothly
    const steps = Math.max(1, Math.ceil(len / 14.0));
    for (let s = 0; s < steps; s++) {
      const t0 = s / steps, t1 = (s + 1) / steps;
      const p0x = a[0] + dx * t0, p0z = a[1] + dz * t0;
      const p1x = a[0] + dx * t1, p1z = a[1] + dz * t1;
      const segLen = len / steps;

      const ax0 = p0x - nx, az0 = p0z - nz;
      const ax1 = p0x + nx, az1 = p0z + nz;
      const bx0 = p1x - nx, bz0 = p1z - nz;
      const bx1 = p1x + nx, bz1 = p1z + nz;

      const y00 = heightPark(cx + ax0, cz + az0) + yOff;
      const y01 = heightPark(cx + ax1, cz + az1) + yOff;
      const y10 = heightPark(cx + bx0, cz + bz0) + yOff;
      const y11 = heightPark(cx + bx1, cz + bz1) + yOff;

      const v0 = dist * uvScale, v1 = (dist + segLen) * uvScale;
      const u1 = width * uvScale;

      pushQuad(
        bucket,
        ax0, y00, az0,
        bx0, y10, bz0,
        bx1, y11, bz1,
        ax1, y01, az1,
        0, 1, 0,
        0, v0, u1, v1
      );
      dist += segLen;
    }
  }
}

function buildCurbsTerrain(bucket, pts, roadW, cx, cz) {
  const off = roadW * 0.5 + 0.18;
  for (const side of [-1, 1]) {
    const shifted = pts.map((pt, i) => {
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      const dx = next[0] - prev[0], dz = next[1] - prev[1];
      const l = Math.hypot(dx, dz) || 1;
      return [pt[0] + (-dz / l) * off * side, pt[1] + (dx / l) * off * side];
    });
    buildRibbonTerrain(bucket, shifted, 0.30, cx, cz, 0.085, 0.25);
  }
}

function buildPolygonFlat(bucket, pts, cx, cz, yOff, uvScale = 0.08) {
  if (pts.length < 3) return;
  const tris = triangulate2D(pts);
  for (let i = 0; i < tris.length; i += 3) {
    const a = pts[tris[i]], b = pts[tris[i + 1]], c = pts[tris[i + 2]];
    const ya = heightPark(cx + a[0], cz + a[1]) + yOff;
    const yb = heightPark(cx + b[0], cz + b[1]) + yOff;
    const yc = heightPark(cx + c[0], cz + c[1]) + yOff;
    pushTri(
      bucket,
      a[0], ya, a[1],
      b[0], yb, b[1],
      c[0], yc, c[1],
      0, 1, 0,
      a[0] * uvScale, a[1] * uvScale,
      b[0] * uvScale, b[1] * uvScale,
      c[0] * uvScale, c[1] * uvScale
    );
  }
}

function ensureCCW(pts) {
  let signed = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    signed += a[0] * b[1] - b[0] * a[1];
  }
  return signed > 0 ? [...pts].reverse() : pts;
}

function buildTileGeometry(tile) {
  const cx = tile.cx;
  const cz = tile.cz;

  const buckets = {
    roofFlat: makeBucket(),
    roofPitched: makeBucket(),
    trim: makeBucket(),
    roadMajor: makeBucket(),
    roadMinor: makeBucket(),
    walk: makeBucket(),
    curb: makeBucket(),
    marking: makeBucket(),
    grass: makeBucket(),
    parking: makeBucket(),
    water: makeBucket(),
  };
  for (const s of Object.keys(STYLE_UV_SCALE)) buckets[`w_${s}`] = makeBucket();

  const bBoxes = [];

  // 1. Buildings (8 architectural styles + 3D pitched roofs + cornices + balconies)
  for (const bld of (tile.b || [])) {
    if (!bld.p || bld.p.length < 3) continue;
    // Skip buildings inside Hero Krasnaya 3D district (no double buildings!)
    let sumX = 0, sumZ = 0, minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (const [x, z] of bld.p) {
      sumX += x; sumZ += z;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
    const bcx = sumX / bld.p.length;
    const bcz = sumZ / bld.p.length;
    if (insideHero(cx + bcx, cz + bcz)) continue;

    bBoxes.push(minX - 0.6, maxX + 0.6, minZ - 0.6, maxZ + 0.6);

    const ring = ensureCCW(bld.p);
    const style = STYLE_UV_SCALE[bld.s] ? bld.s : 'khrushchev';
    const [tileW, tileH] = STYLE_UV_SCALE[style];
    const wallBucket = buckets[`w_${style}`];

    // Extend foundation 1.8m below terrain so sloped ground never leaves floating corners
    const baseY = typeof bld.y === 'number' ? bld.y : heightPark(cx + bcx, cz + bcz);
    const botY = baseY - 1.8;
    const topY = baseY + bld.h;
    const fullH = topY - botY;

    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], c = ring[(i + 1) % ring.length];
      const dx = c[0] - a[0], dz = c[1] - a[1];
      const len = Math.hypot(dx, dz);
      if (len < 0.25) continue;
      const tx = dx / len, tz = dz / len;
      const nx = dz / len, nz = -dx / len;

      const u1 = len / tileW;
      const v0 = 0;
      const v1 = fullH / tileH;

      pushQuad(
        wallBucket,
        a[0], botY, a[1],
        c[0], botY, c[1],
        c[0], topY, c[1],
        a[0], topY, a[1],
        nx, 0, nz,
        0, v0, u1, v1
      );

      // Architectural trim: cornice + balconies on larger walls
      if (len >= 5.5 && style !== 'utility' && style !== 'private') {
        const mx = (a[0] + c[0]) * 0.5;
        const mz = (a[1] + c[1]) * 0.5;
        if (style === 'stalinist' || style === 'historic' || style === 'khrushchev') {
          pushBox(buckets.trim, mx, topY + 0.14, mz, tx, tz, nx, nz, len + 0.4, 0.34, 0.55);
          if (bld.h >= 9.5) {
            pushBox(buckets.trim, mx, baseY + 3.6, mz, tx, tz, nx, nz, len + 0.2, 0.22, 0.32);
          }
        }
        // Balconies on taller residential blocks (stalinist / panel / modern)
        if ((style === 'stalinist' || style === 'panel' || style === 'modern') && bld.h >= 12.0 && len >= 12.0) {
          const floors = Math.min(4, Math.floor((bld.h - 5.0) / 5.5));
          const cols = Math.min(3, Math.floor((len - 4.0) / 6.5));
          for (let f = 0; f < floors; f++) {
            const fy = baseY + 5.0 + f * 5.2;
            for (let k = 0; k < cols; k++) {
              const along = ((k + 0.5) / cols - 0.5) * (len - 4.0);
              const bx = mx + tx * along + nx * 0.45;
              const bz = mz + tz * along + nz * 0.45;
              pushBox(buckets.trim, bx, fy + 0.35, bz, tx, tz, nx, nz, 2.8, 0.95, 0.95);
            }
          }
        }
      }
    }

    // Roofs: genuine 3D pitched/hipped roofs for Kuban private houses & historic mansions!
    if (bld.r === 1 && ring.length <= 12 && (maxX - minX) < 28 && (maxZ - minZ) < 28) {
      const span = Math.min(maxX - minX, maxZ - minZ);
      const peakH = Math.max(1.3, Math.min(3.4, span * 0.24));
      const peakY = topY + peakH;
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], c = ring[(i + 1) % ring.length];
        // Slight 0.32m eave overhang outward from centroid
        const daLen = Math.hypot(a[0] - bcx, a[1] - bcz) || 1;
        const dcLen = Math.hypot(c[0] - bcx, c[1] - bcz) || 1;
        const ax = a[0] + ((a[0] - bcx) / daLen) * 0.35;
        const az = a[1] + ((a[1] - bcz) / daLen) * 0.35;
        const cx2 = c[0] + ((c[0] - bcx) / dcLen) * 0.35;
        const cz2 = c[1] + ((c[1] - bcz) / dcLen) * 0.35;

        const ux = cx2 - ax, uy = 0, uz = cz2 - az;
        const vx = bcx - ax, vy = peakY - (topY - 0.08), vz = bcz - az;
        let nx = uy * vz - uz * vy;
        let ny = uz * vx - ux * vz;
        let nz = ux * vy - uy * vx;
        const nl = Math.hypot(nx, ny, nz) || 1;
        nx /= nl; ny /= nl; nz /= nl;
        if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }

        const eLen = Math.hypot(ux, uz);
        pushTri(
          buckets.roofPitched,
          ax, topY - 0.08, az,
          cx2, topY - 0.08, cz2,
          bcx, peakY, bcz,
          nx, ny, nz,
          0, 0, eLen * 0.35, 0, eLen * 0.175, peakH * 0.55
        );
      }
    } else {
      // Flat roof via ear-clipping triangulation
      const tris = triangulate2D(ring);
      for (let i = 0; i < tris.length; i += 3) {
        const a = ring[tris[i]], b = ring[tris[i + 1]], c = ring[tris[i + 2]];
        pushTri(
          buckets.roofFlat,
          a[0], topY + 0.02, a[1],
          b[0], topY + 0.02, b[1],
          c[0], topY + 0.02, c[1],
          0, 1, 0,
          a[0] * 0.1, a[1] * 0.1,
          b[0] * 0.1, b[1] * 0.1,
          c[0] * 0.1, c[1] * 0.1
        );
      }
    }
  }

  // 2. Roads, alleys, sidewalks, curbs, and lane markings (+ extract driving & walking paths for city traffic & pedestrians)
  const driveRoads = [];
  const walkPaths = [];
  for (const rd of (tile.rd || [])) {
    const [pts, w, cls] = rd;
    if (!pts || pts.length < 2) continue;
    const mid = pts[Math.floor(pts.length / 2)];
    if (insideHero(cx + mid[0], cz + mid[1])) continue;

    if (cls <= 2) {
      buildRibbonTerrain(buckets.roadMajor, pts, w, cx, cz, 0.055, 0.14);
      buildCurbsTerrain(buckets.curb, pts, w, cx, cz);
      if (w >= 7.2) {
        buildRibbonTerrain(buckets.marking, pts, 0.18, cx, cz, 0.072, 0.12);
      }
      if (driveRoads.length < 20) driveRoads.push(pts);
    } else if (cls === 3 || cls === 4) {
      buildRibbonTerrain(buckets.roadMinor, pts, w, cx, cz, 0.048, 0.16);
      if (cls === 3 && driveRoads.length < 24) driveRoads.push(pts);
    } else {
      buildRibbonTerrain(buckets.walk, pts, w, cx, cz, 0.062, 0.25);
      if (walkPaths.length < 24) walkPaths.push(pts);
    }
  }

  // 3. Context polygons (parks, grass, parking, water)
  for (const gr of (tile.gr || [])) {
    const [kind, pts] = gr;
    if (!pts || pts.length < 3) continue;
    if (insideHero(cx + pts[0][0], cz + pts[0][1])) continue;
    if (kind === 'water') buildPolygonFlat(buckets.water, pts, cx, cz, 0.02, 0.05);
    else if (kind === 'parking') buildPolygonFlat(buckets.parking, pts, cx, cz, 0.032, 0.12);
    else buildPolygonFlat(buckets.grass, pts, cx, cz, 0.024, 0.08);
  }

  // 4. Pack non-empty geometry buckets into Transferable Float32Arrays
  const geomOut = {};
  const transfer = [];
  for (const [key, b] of Object.entries(buckets)) {
    if (!b.pos.length) continue;
    const pos = new Float32Array(b.pos);
    const norm = new Float32Array(b.norm);
    const uv = new Float32Array(b.uv);
    geomOut[key] = { pos, norm, uv };
    transfer.push(pos.buffer, norm.buffer, uv.buffer);
  }

  // Filter trees & lamps outside Hero Krasnaya
  const rawTrees = (tile.tr || []).filter(([x, , z]) => !insideHero(cx + x, cz + z));
  const treesArr = new Float32Array(rawTrees.length * 4);
  for (let i = 0; i < rawTrees.length; i++) {
    treesArr[i * 4]     = rawTrees[i][0];
    treesArr[i * 4 + 1] = rawTrees[i][1];
    treesArr[i * 4 + 2] = rawTrees[i][2];
    treesArr[i * 4 + 3] = rawTrees[i][3] || 1.0;
  }
  transfer.push(treesArr.buffer);

  const rawLamps = (tile.lm || []).filter(([x, , z]) => !insideHero(cx + x, cz + z));
  const lampsArr = new Float32Array(rawLamps.length * 3);
  for (let i = 0; i < rawLamps.length; i++) {
    lampsArr[i * 3]     = rawLamps[i][0];
    lampsArr[i * 3 + 1] = rawLamps[i][1];
    lampsArr[i * 3 + 2] = rawLamps[i][2];
  }
  transfer.push(lampsArr.buffer);

  const rawJns = (tile.jn || []).filter(([x, , z]) => !insideHero(cx + x, cz + z));
  const jnsArr = new Float32Array(rawJns.length * 3);
  for (let i = 0; i < rawJns.length; i++) {
    jnsArr[i * 3]     = rawJns[i][0];
    jnsArr[i * 3 + 1] = rawJns[i][1];
    jnsArr[i * 3 + 2] = rawJns[i][2];
  }
  transfer.push(jnsArr.buffer);

  const boxesArr = new Float32Array(bBoxes);
  transfer.push(boxesArr.buffer);

  const storefronts = (tile.sf || []).filter(sf => !insideHero(cx + sf.x, cz + sf.z));

  return {
    geomOut,
    treesArr,
    lampsArr,
    jnsArr,
    boxesArr,
    storefronts,
    driveRoads,
    walkPaths,
    names: tile.names || [],
    transfer,
  };
}

self.onmessage = async ev => {
  const msg = ev.data;
  if (msg.type === 'init') {
    elev = msg.elevation;
    heroInner = msg.heroInner || null;
    self.postMessage({ type: 'ready' });
    return;
  }
  if (msg.type === 'build') {
    try {
      const res = await fetch(msg.url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const ds = new DecompressionStream('gzip');
      const text = await new Response(res.body.pipeThrough(ds)).text();
      const tile = JSON.parse(text);
      const built = buildTileGeometry(tile);
      self.postMessage(
        {
          type: 'built',
          id: msg.id,
          ix: tile.ix,
          iz: tile.iz,
          cx: tile.cx,
          cz: tile.cz,
          geom: built.geomOut,
          trees: built.treesArr,
          lamps: built.lampsArr,
          junctions: built.jnsArr,
          boxes: built.boxesArr,
          storefronts: built.storefronts,
          driveRoads: built.driveRoads,
          walkPaths: built.walkPaths,
          names: built.names,
        },
        built.transfer
      );
    } catch (err) {
      self.postMessage({ type: 'error', id: msg.id, error: String(err) });
    }
  }
};
