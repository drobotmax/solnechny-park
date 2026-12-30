// Web Worker: asynchronously fetches, gunzips, and builds Transferable PBR geometry
// for CityTile v3 (256x256m) tiles so main thread stays locked at 60 FPS while driving.

// Exact floor/bay grid synced 1:1 with city-materials.js (eliminates cut-off ground/corner windows!)
const STYLE_GRID = {
  private:    { cols: 3, rows: 2, bayW: 3.60, floorH: 3.05, plinthH: 0.65 },
  historic:   { cols: 4, rows: 3, bayW: 3.10, floorH: 3.35, plinthH: 0.95 },
  stalinist:  { cols: 4, rows: 4, bayW: 3.30, floorH: 3.35, plinthH: 1.00 },
  khrushchev: { cols: 4, rows: 4, bayW: 3.15, floorH: 2.95, plinthH: 0.95 },
  panel:      { cols: 4, rows: 4, bayW: 3.20, floorH: 2.95, plinthH: 0.95 },
  modern:     { cols: 4, rows: 4, bayW: 3.35, floorH: 3.10, plinthH: 0.85 },
  mall:       { cols: 6, rows: 4, bayW: 2.60, floorH: 3.50, plinthH: 0.35 },
  utility:    { cols: 3, rows: 2, bayW: 3.40, floorH: 3.20, plinthH: 0.40 },
};

// Authentic Krasnodar pitched roof palette (chocolate brown, dark slate, terracotta, Kuban green, deep burgundy)
const ROOF_PALETTES = [
  [0.42, 0.31, 0.26], // chocolate metal tile
  [0.42, 0.45, 0.49], // Soviet grey slate / zinc
  [0.64, 0.36, 0.28], // classic terracotta
  [0.29, 0.45, 0.34], // Kuban forest green
  [0.54, 0.28, 0.30], // deep burgundy
];

// Authentic Krasnodar street-level retail catalog for major avenues where OSM lacks shop nodes
const AVENUE_SHOPS = [
  { n: 'КОФЕЙНЯ',        sub: 'СВЕЖАЯ ОБЖАРКА · 07–22', cat: 'coffee',            rgb: [94, 58, 38] },
  { n: 'АПТЕКА 24',      sub: 'КРУГЛОСУТОЧНО',          cat: 'pharmacy',          rgb: [28, 132, 72] },
  { n: 'ХЛЕБНИЦА',       sub: 'ПЕКАРНЯ · ВЫПЕЧКА',      cat: 'bakery',            rgb: [168, 102, 42] },
  { n: 'МАГНИТ',         sub: 'У ДОМА · ПРОДУКТЫ',      cat: 'brand_magnit',      rgb: [188, 36, 44] },
  { n: 'ПЯТЁРОЧКА',      sub: 'СВЕЖИЕ ПРОДУКТЫ',        cat: 'brand_pyaterochka', rgb: [196, 42, 42] },
  { n: 'OZON',           sub: 'ПУНКТ ВЫДАЧИ',           cat: 'brand_ozon',        rgb: [24, 92, 212] },
  { n: 'WILDBERRIES',    sub: 'ПУНКТ ВЫДАЧИ',           cat: 'brand_wb',          rgb: [138, 42, 142] },
  { n: 'ТАБРИС',         sub: 'СУПЕРМАРКЕТ',            cat: 'brand_tabris',      rgb: [28, 92, 66] },
  { n: 'СБЕРБАНК',       sub: 'ОТДЕЛЕНИЕ · 24/7',       cat: 'brand_sber',        rgb: [32, 146, 72] },
  { n: 'ЦВЕТЫ 24',       sub: 'БУКЕТЫ · ДОСТАВКА',      cat: 'shop',              rgb: [164, 54, 96] },
  { n: 'БАРБЕРШОП',      sub: 'МУЖСКИЕ СТРИЖКИ',        cat: 'shop',              rgb: [44, 52, 68] },
  { n: 'ОПТИКА',         sub: 'ОЧКИ · ЛИНЗЫ',           cat: 'shop',              rgb: [38, 98, 136] },
  { n: 'ПЕКАРНЯ',        sub: 'ГОРЯЧИЙ ХЛЕБ · КОФЕ',    cat: 'bakery',            rgb: [148, 86, 40] },
  { n: 'КАФЕ',           sub: 'ЗАВТРАКИ · ОБЕДЫ',       cat: 'cafe',              rgb: [122, 62, 48] },
];

// Iconic Krasnodar tall-building rooftop illuminated signs (крышные вывески)
const ROOFTOP_SIGNS = [
  { n: 'КРАСНОДАР',       sub: 'ЮЖНАЯ СТОЛИЦА',       cat: 'roof_sign',         rgb: [24, 62, 114] },
  { n: 'СБЕРБАНК',        sub: 'ВСЕГДА РЯДОМ',        cat: 'brand_sber',        rgb: [26, 134, 64] },
  { n: 'МАГНИТ',          sub: 'РОЗНИЧНАЯ СЕТЬ',      cat: 'brand_magnit',      rgb: [186, 32, 42] },
  { n: 'КУБАНЬ КРЕДИТ',   sub: 'БАНК · КРАСНОДАР',    cat: 'roof_sign',         rgb: [26, 78, 126] },
  { n: 'РОСТЕЛЕКОМ',      sub: 'ИНТЕРНЕТ · СВЯЗЬ',    cat: 'roof_sign',         rgb: [112, 42, 152] },
  { n: 'ТАБРИС',          sub: 'СУПЕРМАРКЕТЫ',        cat: 'brand_tabris',      rgb: [24, 92, 64] },
  { n: 'АЛЬФА-БАНК',      sub: 'КРАСНОДАР',           cat: 'roof_sign',         rgb: [192, 34, 34] },
  { n: 'МТС',             sub: 'ЦИФРОВАЯ ЭКОСИСТЕМА', cat: 'roof_sign',         rgb: [204, 28, 36] },
  { n: 'OZON',            sub: 'ДОСТАВКА · 24/7',     cat: 'brand_ozon',        rgb: [22, 88, 206] },
];

// Handcrafted Hero Landmarks: suppress overlapping generic OSM boxes so landmarks never Z-fight!
const HERO_LANDMARK_ZONES = [
  [-1394.8,  -960.4, 32], // Bulgaria Cinema (TRUE South side of Stavropolskaya, 236A)
  [-1830.8, -1362.7, 36], // Kuban State University (KubSU)
  [-5168.8, -1247.8, 56], // Krasnodar-1 Railway Station
  [-6228.4, -3706.4, 38], // Krasnodar State Circus
  [-5841.6, -4604.9, 44], // Avrora Cinema
  [-6353.9, -1538.3, 36], // St. Catherine Cathedral
  [-6185.4, -3183.2, 42], // Krasnodar Drama Theatre
  [-1973.1, -4102.2, 126], // FC Krasnodar Stadium (Colosseum)
  [-1395.0, -4042.0, 68], // Japanese Garden West (Karamon, Torii, Karesansui, Koi Pond, Ryotei, Kissaten)
  [-1245.0, -4060.0, 74], // Japanese Garden East (Tea House, Noh Theatre, Kominka)
  [-4110.0, -4648.0, 95], // Chistyakovskaya Grove Core (Arch, Fountain, Memorial, Rotunda, Book Market)
  [-6360.0,  -985.0, 42], // Pushkin Square & Krasnodar Regional Pushkin Library
  [-6412.0, -1086.0, 24], // Catherine II Monument Square
  [-7080.0, -1483.0, 48], // Kissing Bridge & Kuban Zaton Lagoon
  [-10708.0, -2462.0, 38], // Christmas Cathedral (Khram Rozhdestva Khristova, YuMR)
];

function insideHeroLandmark(px, pz) {
  for (let i = 0; i < HERO_LANDMARK_ZONES.length; i++) {
    const z = HERO_LANDMARK_ZONES[i];
    const dx = px - z[0], dz = pz - z[1];
    if (dx * dx + dz * dz < z[2] * z[2]) return true;
  }
  return false;
}

let elev = null;
let heroInner = null;
let tramSegs = []; // flat [ax, az, bx, bz, ...] in park coordinates

function distSqToSegment(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  let t = lenSq > 1e-6 ? ((px - ax) * dx + (pz - az) * dz) / lenSq : 0;
  if (t < 0) t = 0; else if (t > 1) t = 1;
  const ex = ax + t * dx - px;
  const ez = az + t * dz - pz;
  return ex * ex + ez * ez;
}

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

// Authentic Krasnodar Cheryomushki per-building color tint palettes (multiplied over 1024px PBR facade maps!)
const STYLE_PALETTES = {
  khrushchev: [
    [0.98, 0.94, 0.86], // white-cream silicate brick
    [0.90, 0.68, 0.56], // Krasnodar warm red clay brick
    [0.95, 0.86, 0.72], // sunny ochre plaster renovation
    [0.85, 0.90, 0.84], // pale sage-mint Krasnodar paint
    [0.92, 0.76, 0.64], // soft terracotta brick
  ],
  panel: [
    [0.94, 0.95, 0.96], // Soviet light precast concrete
    [0.95, 0.90, 0.82], // warm beige mosaic tile panel
    [0.94, 0.83, 0.75], // dusty apricot Cheryomushki panel
    [0.86, 0.91, 0.95], // pale sky-grey panel
  ],
  modern: [
    [0.98, 0.98, 0.99], // pearl-white ventilated facade
    [0.96, 0.90, 0.82], // warm sandstone ЖК
    [0.87, 0.91, 0.95], // cool graphite-silver ЖК
    [0.94, 0.81, 0.73], // terracotta-accented modern tower
  ],
  stalinist: [
    [0.98, 0.92, 0.82], // imperial cream stucco
    [0.94, 0.84, 0.72], // warm sand limestone
    [0.92, 0.80, 0.72], // soft rose-ochre
  ],
  historic: [
    [0.92, 0.64, 0.54], // Ekaterinodar red brick
    [0.96, 0.88, 0.74], // classical yellow stucco
    [0.86, 0.90, 0.84], // heritage sage stucco
  ],
  private: [
    [0.98, 0.90, 0.80], // warm Kuban peach stucco
    [0.98, 0.96, 0.88], // sunlit cream cottage
    [0.91, 0.70, 0.58], // red brick Kuban house
    [0.88, 0.93, 0.86], // pale sage cottage
  ],
  mall:    [[0.96, 0.98, 1.00]],
  utility: [[0.92, 0.92, 0.90]],
};

// Realistic Russian apartment balcony siding variation (white PVC, cream, pale grey, sage, terracotta)
const BALCONY_COLORS = [
  [0.95, 0.94, 0.91],
  [0.88, 0.84, 0.76],
  [0.78, 0.82, 0.86],
  [0.80, 0.86, 0.78],
  [0.86, 0.74, 0.66],
];

function makeBucket(withCol = false) {
  return withCol ? { pos: [], norm: [], uv: [], col: [] } : { pos: [], norm: [], uv: [] };
}

function pushQuad(b, ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, nx, ny, nz, u0, v0, u1, v1, cBot = null, cTop = null) {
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
  if (b.col) {
    const cb = cBot || [1, 1, 1];
    const ct = cTop || cb;
    b.col.push(
      cb[0], cb[1], cb[2],  cb[0], cb[1], cb[2],  ct[0], ct[1], ct[2],
      cb[0], cb[1], cb[2],  ct[0], ct[1], ct[2],  ct[0], ct[1], ct[2]
    );
  }
}

function pushTri(b, ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz, u0, v0, u1, v1, u2, v2, rgb = null) {
  b.pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
  b.norm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
  b.uv.push(u0, v0, u1, v1, u2, v2);
  if (b.col) {
    const c = rgb || [1, 1, 1];
    b.col.push(c[0], c[1], c[2], c[0], c[1], c[2], c[0], c[1], c[2]);
  }
}

function pushBox(b, cx, cy, cz, tx, tz, nx, nz, w, h, d, rgb = null) {
  const hw = w * 0.5, hh = h * 0.5, hd = d * 0.5;
  const pt = (u, v, n) => [cx + tx * u + nx * n, cy + v, cz + tz * u + nz * n];
  const fbl = pt(-hw, -hh, hd), fbr = pt(hw, -hh, hd), ftr = pt(hw, hh, hd), ftl = pt(-hw, hh, hd);
  const bbl = pt(-hw, -hh, -hd), bbr = pt(hw, -hh, -hd), btr = pt(hw, hh, -hd), btl = pt(-hw, hh, -hd);
  pushQuad(b, ...fbl, ...fbr, ...ftr, ...ftl, nx, 0, nz, 0, 0, 1, 1, rgb, rgb);
  pushQuad(b, ...bbr, ...bbl, ...btl, ...btr, -nx, 0, -nz, 0, 0, 1, 1, rgb, rgb);
  pushQuad(b, ...ftl, ...ftr, ...btr, ...btl, 0, 1, 0, 0, 0, 1, 1, rgb, rgb);
  pushQuad(b, ...bbl, ...bbr, ...fbr, ...fbl, 0, -1, 0, 0, 0, 1, 1, rgb, rgb);
  pushQuad(b, ...fbr, ...bbr, ...btr, ...ftr, tx, 0, tz, 0, 0, 1, 1, rgb, rgb);
  pushQuad(b, ...bbl, ...fbl, ...ftl, ...btl, -tx, 0, -tz, 0, 0, 1, 1, rgb, rgb);
}

/** Fast ear-clipping triangulation for simple 2D polygons (x, z) -> index triples */
function triangulate2D(pts) {
  const n = pts.length;
  if (n < 3) return [];
  if (n === 3) return [0, 1, 2];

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
      if (cross(a, b, c) >= -1e-6) continue;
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
      out.push(idx[0], idx[1], idx[2]);
      idx.splice(1, 1);
    }
  }
  if (idx.length === 3) out.push(idx[0], idx[1], idx[2]);
  return out;
}

/** Build a continuous mitered ribbon along a polyline hugging elevation (eliminates curve wedge gaps!) */
function buildRibbonTerrain(bucket, pts, width, cx, cz, yOff, uvScale, uRepeat = true) {
  if (pts.length < 2) return;
  const half = width * 0.5;
  const nPts = pts.length;

  // Precompute smooth mitered lateral offsets at each vertex
  const leftPts = new Array(nPts);
  const rightPts = new Array(nPts);
  for (let i = 0; i < nPts; i++) {
    let nx = 0, nz = 0;
    if (i === 0) {
      const dx = pts[1][0] - pts[0][0], dz = pts[1][1] - pts[0][1];
      const l = Math.hypot(dx, dz) || 1;
      nx = -dz / l; nz = dx / l;
    } else if (i === nPts - 1) {
      const dx = pts[i][0] - pts[i - 1][0], dz = pts[i][1] - pts[i - 1][1];
      const l = Math.hypot(dx, dz) || 1;
      nx = -dz / l; nz = dx / l;
    } else {
      const dx0 = pts[i][0] - pts[i - 1][0], dz0 = pts[i][1] - pts[i - 1][1];
      const l0 = Math.hypot(dx0, dz0) || 1;
      const dx1 = pts[i + 1][0] - pts[i][0], dz1 = pts[i + 1][1] - pts[i][1];
      const l1 = Math.hypot(dx1, dz1) || 1;
      const n0x = -dz0 / l0, n0z = dx0 / l0;
      const n1x = -dz1 / l1, n1z = dx1 / l1;
      let mx = n0x + n1x, mz = n0z + n1z;
      const ml = Math.hypot(mx, mz);
      if (ml < 0.25) {
        nx = n0x; nz = n0z;
      } else {
        mx /= ml; mz /= ml;
        const miterDot = Math.max(0.68, mx * n0x + mz * n0z);
        const scale = Math.min(1.45, 1.0 / miterDot);
        nx = mx * scale; nz = mz * scale;
      }
    }
    leftPts[i] = [pts[i][0] - nx * half, pts[i][1] - nz * half];
    rightPts[i] = [pts[i][0] + nx * half, pts[i][1] + nz * half];
  }

  let dist = 0;
  for (let i = 0; i < nPts - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.15) continue;

    const l0 = leftPts[i], l1 = leftPts[i + 1];
    const r0 = rightPts[i], r1 = rightPts[i + 1];
    const steps = Math.max(1, Math.ceil(len / 14.0));

    for (let s = 0; s < steps; s++) {
      const t0 = s / steps, t1 = (s + 1) / steps;
      const segLen = len / steps;

      const ax0 = l0[0] + (l1[0] - l0[0]) * t0, az0 = l0[1] + (l1[1] - l0[1]) * t0;
      const ax1 = r0[0] + (r1[0] - r0[0]) * t0, az1 = r0[1] + (r1[1] - r0[1]) * t0;
      const bx0 = l0[0] + (l1[0] - l0[0]) * t1, bz0 = l0[1] + (l1[1] - l0[1]) * t1;
      const bx1 = r0[0] + (r1[0] - r0[0]) * t1, bz1 = r0[1] + (r1[1] - r0[1]) * t1;

      const y00 = heightPark(cx + ax0, cz + az0) + yOff;
      const y01 = heightPark(cx + ax1, cz + az1) + yOff;
      const y10 = heightPark(cx + bx0, cz + bz0) + yOff;
      const y11 = heightPark(cx + bx1, cz + bz1) + yOff;

      const v0 = dist * uvScale, v1 = (dist + segLen) * uvScale;
      const u1 = uRepeat ? width * uvScale : 1;

      pushQuad(
        bucket,
        ax0, y00, az0,
        ax1, y01, az1,
        bx1, y11, bz1,
        bx0, y10, bz0,
        0, 1, 0,
        0, v0, u1, v0
      );
      const ul = bucket.uv.length;
      bucket.uv[ul - 12] = 0;  bucket.uv[ul - 11] = v0;
      bucket.uv[ul - 10] = u1; bucket.uv[ul - 9]  = v0;
      bucket.uv[ul - 8]  = u1; bucket.uv[ul - 7]  = v1;
      bucket.uv[ul - 6]  = 0;  bucket.uv[ul - 5]  = v0;
      bucket.uv[ul - 4]  = u1; bucket.uv[ul - 3]  = v1;
      bucket.uv[ul - 2]  = 0;  bucket.uv[ul - 1]  = v1;
      dist += segLen;
    }
  }
}

/** Shift polyline laterally by `offset` meters */
function offsetPolyline(pts, offset) {
  return pts.map((pt, i) => {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    const dx = next[0] - prev[0], dz = next[1] - prev[1];
    const l = Math.hypot(dx, dz) || 1;
    return [pt[0] + (-dz / l) * offset, pt[1] + (dx / l) * offset];
  });
}

/** Raised 3D granite curbs that cleanly break open at side-street mouths & intersections! */
function buildRaisedCurbsTerrain(bucket, pts, roadW, cx, cz, skipCurbFn) {
  const halfRoad = roadW * 0.5;
  const curbW = 0.28;
  const curbH = 0.16;
  const baseOff = 0.085;

  for (const side of [-1, 1]) {
    const inner = offsetPolyline(pts, (halfRoad + 0.02) * side);
    const outer = offsetPolyline(pts, (halfRoad + 0.02 + curbW) * side);

    for (let i = 0; i < pts.length - 1; i++) {
      const aIn = inner[i], bIn = inner[i + 1];
      const aOut = outer[i], bOut = outer[i + 1];
      const dx = bIn[0] - aIn[0], dz = bIn[1] - aIn[1];
      const len = Math.hypot(dx, dz);
      if (len < 0.2) continue;
      const rnx = (dz / len) * side, rnz = (-dx / len) * side;

      const steps = Math.max(1, Math.ceil(len / 6.5));
      for (let s = 0; s < steps; s++) {
        const t0 = s / steps, t1 = (s + 1) / steps;
        const ix0 = aIn[0] + (bIn[0] - aIn[0]) * t0, iz0 = aIn[1] + (bIn[1] - aIn[1]) * t0;
        const ix1 = aIn[0] + (bIn[0] - aIn[0]) * t1, iz1 = aIn[1] + (bIn[1] - aIn[1]) * t1;
        const ox0 = aOut[0] + (bOut[0] - aOut[0]) * t0, oz0 = aOut[1] + (bOut[1] - aOut[1]) * t0;
        const ox1 = aOut[0] + (bOut[0] - aOut[0]) * t1, oz1 = aOut[1] + (bOut[1] - aOut[1]) * t1;

        if (skipCurbFn && skipCurbFn((ix0 + ix1) * 0.5, (iz0 + iz1) * 0.5)) continue;

        const y0 = heightPark(cx + ix0, cz + iz0) + baseOff;
        const y1 = heightPark(cx + ix1, cz + iz1) + baseOff;

        if (side > 0) {
          pushQuad(bucket, ix0, y0 + curbH, iz0, ox0, y0 + curbH, oz0, ox1, y1 + curbH, oz1, ix1, y1 + curbH, iz1, 0, 1, 0, 0, 0, 1, 1);
          pushQuad(bucket, ix0, y0, iz0, ix1, y1, iz1, ix1, y1 + curbH, iz1, ix0, y0 + curbH, iz0, rnx, 0, rnz, 0, 0, 1, 1);
        } else {
          pushQuad(bucket, ox0, y0 + curbH, oz0, ix0, y0 + curbH, iz0, ix1, y1 + curbH, iz1, ox1, y1 + curbH, oz1, 0, 1, 0, 0, 0, 1, 1);
          pushQuad(bucket, ix1, y1, iz1, ix0, y0, iz0, ix0, y0 + curbH, iz0, ix1, y1 + curbH, iz1, rnx, 0, rnz, 0, 0, 1, 1);
        }
      }
    }
  }
}

/** Stamp a solid white stop-line bar across roadway ahead of a crosswalk */
function pushStopLineQuad(bucket, x, z, tx, tz, roadW, cx, cz) {
  const nx = -tz, nz = tx;
  const hw = Math.min(11.6, roadW * 0.45);
  const hl = 0.28;
  const ax = x - nx * hw - tx * hl, az = z - nz * hw - tz * hl;
  const bx = x + nx * hw - tx * hl, bz = z + nz * hw - tz * hl;
  const cx2 = x + nx * hw + tx * hl, cz2 = z + nz * hw + tz * hl;
  const dx = x - nx * hw + tx * hl, dz = z - nz * hw + tz * hl;
  const yOff = 0.130;
  const ya = heightPark(cx + ax, cz + az) + yOff;
  const yb = heightPark(cx + bx, cz + bz) + yOff;
  const yc = heightPark(cx + cx2, cz + cz2) + yOff;
  const yd = heightPark(cx + dx, cz + dz) + yOff;
  pushQuad(bucket, ax, ya, az, bx, yb, bz, cx2, yc, cz2, dx, yd, dz, 0, 1, 0, 0, 0, 1, 1);
}

/** Stamp a zebra crosswalk quad aligned to road heading */
function pushCrosswalkQuad(bucket, x, z, tx, tz, roadW, cx, cz) {
  const nx = -tz, nz = tx;
  const hw = Math.min(12.0, roadW * 0.46);
  const hl = 1.9;
  const ax = x - nx * hw - tx * hl, az = z - nz * hw - tz * hl;
  const bx = x + nx * hw - tx * hl, bz = z + nz * hw - tz * hl;
  const cx2 = x + nx * hw + tx * hl, cz2 = z + nz * hw + tz * hl;
  const dx = x - nx * hw + tx * hl, dz = z - nz * hw + tz * hl;
  const yOff = 0.135;
  const ya = heightPark(cx + ax, cz + az) + yOff;
  const yb = heightPark(cx + bx, cz + bz) + yOff;
  const yc = heightPark(cx + cx2, cz + cz2) + yOff;
  const yd = heightPark(cx + dx, cz + dz) + yOff;
  pushQuad(bucket, ax, ya, az, bx, yb, bz, cx2, yc, cz2, dx, yd, dz, 0, 1, 0, 0, 0, 1, 1);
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
    roofPitched: makeBucket(true),
    trim: makeBucket(),
    plinth: makeBucket(),
    detailDark: makeBucket(),
    detailLight: makeBucket(),
    balconyGlass: makeBucket(),
    balconySiding: makeBucket(true),
    skyCrown: makeBucket(true),
    roadMajor: makeBucket(),
    roadMinor: makeBucket(),
    walk: makeBucket(),
    curb: makeBucket(),
    marking: makeBucket(),
    solidMarking: makeBucket(),
    crosswalk: makeBucket(),
    grass: makeBucket(),
    parking: makeBucket(),
    water: makeBucket(),
  };
  for (const s of Object.keys(STYLE_GRID)) buckets[`w_${s}`] = makeBucket(true);

  // Exact polygonal collider buffer: [minX, maxX, minZ, maxZ, count, x0, z0, x1, z1, ...]
  const polyColliders = [];
  // Candidate multi-story ground-floor wall segments for automatic avenue storefronts
  const facadeWalls = [];

  // 1. Buildings (8 styles + plinths + parapets + rooftop HVAC/elevator rooms + 3D balconies + canopies + AC units + yard fences)
  let bIdx = 0;
  for (const bld of (tile.b || [])) {
    if (!bld.p || bld.p.length < 3) continue;
    let sumX = 0, sumZ = 0, minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (const [x, z] of bld.p) {
      sumX += x; sumZ += z;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
    const bcx = sumX / bld.p.length;
    const bcz = sumZ / bld.p.length;
    if (insideHero(cx + bcx, cz + bcz) || insideHeroLandmark(cx + bcx, cz + bcz)) continue;

    const ring = ensureCCW(bld.p);
    // Pack exact building polygon for zero-false-positive diagonal street collisions!
    polyColliders.push(minX - 1.15, maxX + 1.15, minZ - 1.15, maxZ + 1.15, ring.length);
    for (let k = 0; k < ring.length; k++) {
      polyColliders.push(ring[k][0], ring[k][1]);
    }

    const style = STYLE_GRID[bld.s] ? bld.s : 'khrushchev';
    const grid = STYLE_GRID[style];
    const wallBucket = buckets[`w_${style}`];

    const baseY = typeof bld.y === 'number' ? bld.y : heightPark(cx + bcx, cz + bcz);
    const botY = baseY - 1.8;
    const topY = baseY + bld.h;
    const wallBotY = Math.min(topY - 2.2, baseY + grid.plinthH);
    const wallH = Math.max(2.2, topY - wallBotY);
    // Exact integer floor count so windows NEVER slice into ground or roofline & 3D balconies lock 1:1 to floors!
    const numFloors = Math.max(1, Math.round(wallH / grid.floorH));
    const actualFloorH = wallH / numFloors;
    const v1 = numFloors / grid.rows;

    const spanX = maxX - minX, spanZ = maxZ - minZ;
    const minSpan = Math.min(spanX, spanZ);
    // Authentic Cheryomushki 5-story brick Khrushchevkas also have 4-slope pitched roofs!
    const isKhrushPitched = style === 'khrushchev' && bld.h >= 10.5 && bld.h <= 17.8 && ring.length <= 10 && minSpan <= 18.5;
    const isPitched = isKhrushPitched || (bld.r === 1 && ring.length <= 12 && spanX < 28 && spanZ < 28);

    // Deterministic per-building Krasnodar color tint + rich grounded bottom ambient occlusion gradient
    const pal = STYLE_PALETTES[style] || STYLE_PALETTES.khrushchev;
    const bHash = Math.abs(((tile.ix || 0) * 73856093) ^ ((tile.iz || 0) * 19349663) ^ (bIdx * 83492791));
    const tint = pal[bHash % pal.length];
    const cBot = [tint[0] * 0.78, tint[1] * 0.78, tint[2] * 0.79];
    const cTop = [tint[0], tint[1], tint[2]];

    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], c = ring[(i + 1) % ring.length];
      const dx = c[0] - a[0], dz = c[1] - a[1];
      const len = Math.hypot(dx, dz);
      if (len < 0.25) continue;
      const tx = dx / len, tz = dz / len;
      // For CCW ring in Three.js XZ (+X right, +Z down), outward normal is (-dz/len, dx/len)
      const nx = -dz / len, nz = dx / len;

      // Exact integer window-bay quantization -> ZERO chopped half-windows at building corners!
      const numBays = Math.max(1, Math.round(len / grid.bayW));
      const actualBayW = len / numBays;
      const u1 = numBays / grid.cols;

      // 1a. Solid stone/concrete foundation socle from underground (-1.8m) up to wallBotY (ZERO underground windows!)
      pushQuad(
        buckets.plinth,
        a[0] + nx * 0.04, botY, a[1] + nz * 0.04,
        c[0] + nx * 0.04, botY, c[1] + nz * 0.04,
        c[0] + nx * 0.04, wallBotY + 0.04, c[1] + nz * 0.04,
        a[0] + nx * 0.04, wallBotY + 0.04, a[1] + nz * 0.04,
        nx, 0, nz,
        0, 0, len * 0.35, 1
      );

      // 1b. Above-ground floor-locked & bay-locked textured facade wall (wallBotY .. topY)
      pushQuad(
        wallBucket,
        a[0], wallBotY, a[1],
        c[0], wallBotY, c[1],
        c[0], topY, c[1],
        a[0], topY, a[1],
        nx, 0, nz,
        0, 0, u1, v1,
        cBot, cTop
      );

      const mx = (a[0] + c[0]) * 0.5;
      const mz = (a[1] + c[1]) * 0.5;

      // Crisp stone socle water-table ledge separating basement plinth from 1st-floor wall
      if (len >= 3.2 && style !== 'utility') {
        pushBox(buckets.trim, mx + nx * 0.09, wallBotY + 0.02, mz + nz * 0.09, tx, tz, nx, nz, len + 0.16, 0.14, 0.18);
      }

      // Small recessed dark basement vents along residential plinths
      if (len >= 9.0 && bld.h >= 8.0 && (style === 'khrushchev' || style === 'panel' || style === 'stalinist')) {
        for (let b = 1; b < numBays - 1; b += 3) {
          const vx = a[0] + tx * ((b + 0.5) * actualBayW) + nx * 0.08;
          const vz = a[1] + tz * ((b + 0.5) * actualBayW) + nz * 0.08;
          pushBox(buckets.detailDark, vx, baseY + 0.38, vz, tx, tz, nx, nz, 0.72, 0.32, 0.08);
        }
      }

      // Record street-frontable multi-story facade walls for avenue retail, address plaques & rooftop signs
      if (len >= 6.5 && bld.h >= 3.8 && style !== 'utility') {
        facadeWalls.push({ ax: a[0], az: a[1], tx, tz, nx, nz, len, baseY, topY, h: bld.h, isPitched, style, bIdx });
      }

      // Roofline parapet rim on flat-roofed buildings OR white eaves soffit trim on pitched roofs!
      if (!isPitched && len >= 3.0 && style !== 'utility') {
        pushBox(buckets.trim, mx - nx * 0.14, topY + 0.34, mz - nz * 0.14, tx, tz, nx, nz, len + 0.28, 0.72, 0.36);
      } else if (isPitched && len >= 3.0) {
        pushBox(buckets.detailLight, mx + nx * 0.22, topY - 0.06, mz + nz * 0.22, tx, tz, nx, nz, len + 0.58, 0.22, 0.44);
      }

      // Vertical rainwater downspout pipe at residential building corners (водосточные трубы)
      if (len >= 9.0 && bld.h >= 6.0 && style !== 'utility' && style !== 'mall') {
        const px = a[0] + tx * 0.45 + nx * 0.12;
        const pz = a[1] + tz * 0.45 + nz * 0.12;
        pushBox(buckets.detailDark, px, baseY + bld.h * 0.5, pz, tx, tz, nx, nz, 0.11, bld.h, 0.11);
      }

      // Cornice belts, floor-locked 3D Russian balconies, stairwell shafts, entrance porches & AC units
      if (len >= 5.5 && style !== 'utility' && style !== 'private') {
        if (style === 'stalinist' || style === 'historic' || style === 'khrushchev') {
          pushBox(buckets.trim, mx + nx * 0.16, topY + 0.04, mz + nz * 0.16, tx, tz, nx, nz, len + 0.42, 0.30, 0.52);
          if (numFloors >= 3) {
            pushBox(buckets.trim, mx + nx * 0.09, wallBotY + actualFloorH, mz + nz * 0.09, tx, tz, nx, nz, len + 0.20, 0.18, 0.28);
          }
        }

        // Track stairwell bay indices so balconies never collide with stairwells!
        const stairwellBays = new Set();

        // Ground-floor 3D entrance porches (подъезды) + steel intercom door + concrete canopy + vertical stairwell glass shaft!
        if (len >= 12.0 && numFloors >= 3 && (i % 2 === 0)) {
          const doors = Math.min(3, Math.floor((len - 4.0) / 17.5) + 1);
          for (let d = 0; d < doors; d++) {
            const bayIdx = Math.max(1, Math.min(numBays - 2, Math.floor(((d + 0.5) / doors) * numBays)));
            stairwellBays.add(bayIdx);
            const ex = a[0] + tx * ((bayIdx + 0.5) * actualBayW);
            const ez = a[1] + tz * ((bayIdx + 0.5) * actualBayW);
            // Recessed dark steel intercom door + twin concrete steps + handrails + concrete porch canopy + lantern!
            pushBox(buckets.detailDark, ex + nx * 0.06, baseY + 1.12, ez + nz * 0.06, tx, tz, nx, nz, 1.44, 2.18, 0.18);
            pushBox(buckets.plinth, ex + nx * 0.52, baseY + 0.14, ez + nz * 0.52, tx, tz, nx, nz, 2.40, 0.28, 1.15);
            pushBox(buckets.trim, ex + nx * 0.68, baseY + 2.46, ez + nz * 0.68, tx, tz, nx, nz, 2.50, 0.15, 1.38);
            pushBox(buckets.detailLight, ex + nx * 0.42, baseY + 2.34, ez + nz * 0.42, tx, tz, nx, nz, 0.42, 0.10, 0.24);
            for (const sgn of [-1, 1]) {
              pushBox(buckets.detailDark, ex + tx * (sgn * 1.02) + nx * 1.16, baseY + 1.30, ez + tz * (sgn * 1.02) + nz * 1.16, tx, tz, nx, nz, 0.07, 2.20, 0.07);
              pushBox(buckets.detailDark, ex + tx * (sgn * 1.08) + nx * 0.68, baseY + 0.72, ez + tz * (sgn * 1.08) + nz * 0.68, tx, tz, nx, nz, 0.05, 0.05, 0.96);
            }
            // Vertical offset stairwell window shaft aligned to floor landings!
            if (style === 'khrushchev' || style === 'panel' || style === 'stalinist') {
              const stFloors = Math.min(9, numFloors - 1);
              for (let sf = 1; sf <= stFloors; sf++) {
                const sy = wallBotY + sf * actualFloorH + actualFloorH * 0.12;
                if (sy + 1.2 > topY - 0.35) break;
                pushBox(buckets.trim, ex + nx * 0.07, sy, ez + nz * 0.07, tx, tz, nx, nz, 1.54, actualFloorH * 0.62, 0.14);
                pushBox(buckets.balconyGlass, ex + nx * 0.12, sy, ez + nz * 0.12, tx, tz, nx, nz, 1.30, actualFloorH * 0.54, 0.07);
              }
            }
          }
        }

        // Exact FLOOR-LOCKED & BAY-LOCKED 3D Balconies & Modern Krasnodar ЖК Recessed Loggia Columns!
        if ((style === 'stalinist' || style === 'panel' || style === 'modern' || style === 'khrushchev') && numFloors >= 3 && numBays >= 3) {
          const maxF = style === 'modern' ? Math.min(12, numFloors) : Math.min(8, numFloors);
          const balW = Math.min(2.90, actualBayW * 0.88);
          const halfBal = balW * 0.5;
          for (let k = 1; k < numBays - 1; k += 2) {
            if (stairwellBays.has(k)) continue;
            const bx = a[0] + tx * ((k + 0.5) * actualBayW);
            const bz = a[1] + tz * ((k + 0.5) * actualBayW);

            // Modern Krasnodar ЖК (ref_facade_1.jpg): continuous vertical brick-monolith pilasters flanking each loggia column!
            if (style === 'modern') {
              const colH = (maxF - 1) * actualFloorH;
              const colCy = wallBotY + actualFloorH + colH * 0.5;
              const pilCol = (k % 4 === 1) ? [0.76, 0.46, 0.34] : [0.90, 0.84, 0.74];
              for (const sgn of [-1, 1]) {
                pushBox(buckets.balconySiding, bx + tx * (sgn * (halfBal + 0.10)) + nx * 0.46, colCy, bz + tz * (sgn * (halfBal + 0.10)) + nz * 0.46, tx, tz, nx, nz, 0.22, colH + 0.2, 0.96, pilCol);
              }
            }

            for (let f = 1; f < maxF; f++) {
              const fy = wallBotY + f * actualFloorH; // MILLIMETER-EXACT floor slab height!
              const aptHash = (bHash + f * 31 + k * 17 + i * 7) >>> 0;
              const bCol = BALCONY_COLORS[aptHash % BALCONY_COLORS.length];

              if (style === 'modern') {
                // Continuous recessed glazed ЖК loggia bay: cream floor slab + muted terracotta/cream spandrel + dark reflective glazing!
                const spCol = (bHash % 2 === 0) ? [0.92, 0.88, 0.81] : [0.82, 0.58, 0.46];
                pushBox(buckets.trim, bx + nx * 0.48, fy + 0.06, bz + nz * 0.48, tx, tz, nx, nz, balW + 0.28, 0.14, 1.02);
                pushBox(buckets.balconySiding, bx + nx * 0.90, fy + 0.56, bz + nz * 0.90, tx, tz, nx, nz, balW, 0.94, 0.12, spCol);
                pushBox(buckets.balconyGlass, bx + nx * 0.84, fy + 1.03 + (actualFloorH - 1.15) * 0.5, bz + nz * 0.84, tx, tz, nx, nz, balW - 0.06, actualFloorH - 1.15, 0.08);
                continue;
              }

              // Khrushchevka / Panel / Stalinist concrete floor slab locked to exact floor line
              pushBox(buckets.trim, bx + nx * 0.52, fy + 0.06, bz + nz * 0.52, tx, tz, nx, nz, balW + 0.06, 0.15, 1.06);

              if ((aptHash % 10) < 5) {
                // 50% Glazed Russian PVC loggia: realistic corrugated siding lower screen + dark shaded 3-pane PVC glass + slim white visor
                const glassH = Math.min(1.38, actualFloorH - 1.24);
                pushBox(buckets.balconySiding, bx + nx * 0.98, fy + 0.58, bz + nz * 0.98, tx, tz, nx, nz, balW, 0.96, 0.10, bCol);
                pushBox(buckets.balconyGlass, bx + nx * 0.94, fy + 1.06 + glassH * 0.5, bz + nz * 0.94, tx, tz, nx, nz, balW - 0.06, glassH, 0.08);
                for (const sgn of [-1, 1]) {
                  pushBox(buckets.balconySiding, bx + tx * (sgn * (halfBal - 0.04)) + nx * 0.52, fy + 0.58, bz + tz * (sgn * (halfBal - 0.04)) + nz * 0.52, tx, tz, nx, nz, 0.08, 0.96, 1.00, bCol);
                  pushBox(buckets.balconyGlass, bx + tx * (sgn * (halfBal - 0.04)) + nx * 0.52, fy + 1.06 + glassH * 0.5, bz + tz * (sgn * (halfBal - 0.04)) + nz * 0.52, tx, tz, nx, nz, 0.08, glassH, 0.98);
                }
                pushBox(buckets.detailLight, bx + nx * 0.56, fy + 1.10 + glassH, bz + nz * 0.56, tx, tz, nx, nz, balW + 0.14, 0.08, 1.16);
              } else {
                // 50% Open Krasnodar balcony: REAL recessed dark balcony door behind it + slim iron railing & optional side screen!
                pushBox(buckets.balconyGlass, bx + nx * 0.05, fy + 1.15, bz + nz * 0.05, tx, tz, nx, nz, Math.min(1.85, balW * 0.68), Math.min(2.15, actualFloorH - 0.55), 0.06);
                pushBox(buckets.detailDark, bx + nx * 0.98, fy + 1.00, bz + nz * 0.98, tx, tz, nx, nz, balW, 0.05, 0.06);
                pushBox(buckets.detailDark, bx + nx * 0.98, fy + 0.20, bz + nz * 0.98, tx, tz, nx, nz, balW - 0.04, 0.04, 0.04);
                for (let p = -halfBal + 0.14; p <= halfBal - 0.10; p += 0.48) {
                  pushBox(buckets.detailDark, bx + tx * p + nx * 0.98, fy + 0.60, bz + tz * p + nz * 0.98, tx, tz, nx, nz, 0.036, 0.80, 0.036);
                }
                for (const sgn of [-1, 1]) {
                  pushBox(buckets.detailDark, bx + tx * (sgn * (halfBal - 0.02)) + nx * 0.52, fy + 1.00, bz + tz * (sgn * (halfBal - 0.02)) + nz * 0.52, tx, tz, nx, nz, 0.045, 0.05, 1.00);
                  pushBox(buckets.detailDark, bx + tx * (sgn * (halfBal - 0.02)) + nx * 0.52, fy + 0.60, bz + tz * (sgn * (halfBal - 0.02)) + nz * 0.52, tx, tz, nx, nz, 0.036, 0.80, 0.036);
                }
                if ((aptHash % 3) === 0) {
                  pushBox(buckets.balconySiding, bx + nx * 1.04, fy + 0.92, bz + nz * 1.04, tx, tz, nx, nz, 0.95, 0.18, 0.20, [0.34, 0.58, 0.28]);
                }
              }
            }
          }
        }

        // Iconic Krasnodar 3D facade micro-details: window drip sills (отливы), split-system AC units with fan grilles & satellite dishes!
        if ((style === 'khrushchev' || style === 'panel' || style === 'stalinist' || style === 'historic' || style === 'modern') && numFloors >= 2 && numBays >= 3) {
          const maxDetailF = Math.min(7, numFloors);
          for (let k = 0; k < numBays; k++) {
            const hasBalcCol = (style !== 'historic') && (k >= 1 && k < numBays - 1 && (k % 2 === 1) && !stairwellBays.has(k));
            if (stairwellBays.has(k) || hasBalcCol) continue;
            const bx = a[0] + tx * ((k + 0.5) * actualBayW);
            const bz = a[1] + tz * ((k + 0.5) * actualBayW);

            // 1. Real 3D galvanized window drip sills (подоконные отливы) catching sun & SSAO under-shadow!
            if (style !== 'modern' && len >= 9.0) {
              const sillW = Math.min(1.85, actualBayW * 0.54);
              for (let fl = 0; fl < maxDetailF; fl++) {
                const sy = wallBotY + fl * actualFloorH + actualFloorH * 0.22;
                if (sy + 0.4 >= topY) break;
                pushBox(buckets.detailLight, bx + nx * 0.09, sy, bz + nz * 0.09, tx, tz, nx, nz, sillW, 0.07, 0.16);
              }
            }

            // 2. Detailed split-system AC outdoor unit (white housing + dark fan grille + brackets)
            if (((bIdx + i + k) % 3) === 1) {
              const flr = 1 + ((bIdx + k) % Math.max(1, numFloors - 1));
              const ay = wallBotY + flr * actualFloorH + 0.52;
              if (ay + 0.5 < topY) {
                const ax = a[0] + tx * ((k + 0.78) * actualBayW);
                const az = a[1] + tz * ((k + 0.78) * actualBayW);
                pushBox(buckets.detailLight, ax + nx * 0.18, ay, az + nz * 0.18, tx, tz, nx, nz, 0.74, 0.50, 0.30);
                pushBox(buckets.detailDark,  ax + nx * 0.34, ay, az + nz * 0.34, tx, tz, nx, nz, 0.38, 0.38, 0.04);
                pushBox(buckets.detailDark,  ax + nx * 0.14, ay - 0.28, az + nz * 0.14, tx, tz, nx, nz, 0.60, 0.04, 0.26);
              }
            }

            // 3. Classic Russian satellite TV dish (Триколор / НТВ+ wall bracket + dish) on select upper walls!
            if (style !== 'modern' && ((bIdx + k * 7 + i * 3) % 11) === 2 && numFloors >= 3) {
              const flr = Math.min(numFloors - 1, 2 + (k % 3));
              const dy = wallBotY + flr * actualFloorH + 1.25;
              if (dy + 0.6 < topY) {
                const sx2 = a[0] + tx * ((k + 0.18) * actualBayW);
                const sz2 = a[1] + tz * ((k + 0.18) * actualBayW);
                pushBox(buckets.detailDark,  sx2 + nx * 0.22, dy, sz2 + nz * 0.22, tx, tz, nx, nz, 0.06, 0.06, 0.42);
                pushBox(buckets.detailLight, sx2 + nx * 0.46, dy + 0.12, sz2 + nz * 0.46, tx, tz, nx, nz, 0.58, 0.64, 0.10);
              }
            }
          }
        }
      }

      // Low yard fence segment along the longest street-facing side of Kuban private houses
      if (style === 'private' && len >= 6.5 && i === 0) {
        const fx = mx + nx * 1.35;
        const fz = mz + nz * 1.35;
        pushBox(buckets.detailDark, fx, baseY + 0.72, fz, tx, tz, nx, nz, len + 1.4, 1.45, 0.10);
        pushBox(buckets.plinth, fx, baseY + 0.16, fz, tx, tz, nx, nz, len + 1.5, 0.34, 0.20);
      }
    }

    // Roofs: 3D pitched Krasnodar metal-tile/slate roofs with per-house color variety OR flat roof + penthouse
    if (isPitched) {
      const span = Math.min(spanX, spanZ);
      const peakH = Math.max(1.3, Math.min(3.4, span * 0.23));
      const peakY = topY + peakH;
      const roofCol = isKhrushPitched
        ? (bHash % 2 === 0 ? [0.46, 0.48, 0.51] : [0.54, 0.36, 0.28])
        : ROOF_PALETTES[(bHash >> 3) % ROOF_PALETTES.length];
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], c = ring[(i + 1) % ring.length];
        const daLen = Math.hypot(a[0] - bcx, a[1] - bcz) || 1;
        const dcLen = Math.hypot(c[0] - bcx, c[1] - bcz) || 1;
        const ax = a[0] + ((a[0] - bcx) / daLen) * 0.44;
        const az = a[1] + ((a[1] - bcz) / daLen) * 0.44;
        const cx2 = c[0] + ((c[0] - bcx) / dcLen) * 0.44;
        const cz2 = c[1] + ((c[1] - bcz) / dcLen) * 0.44;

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
          ax, topY - 0.06, az,
          cx2, topY - 0.06, cz2,
          bcx, peakY, bcz,
          nx, ny, nz,
          0, 0, eLen * 0.35, 0, eLen * 0.175, peakH * 0.55,
          roofCol
        );
      }
      // Brick chimney stack near roof ridge
      pushBox(buckets.plinth, bcx + span * 0.14, topY + peakH * 0.72, bcz, 1, 0, 0, 1, 0.62, 1.45, 0.62);
    } else {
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
      // Rooftop elevator penthouse, HVAC units & comms antenna mast on multi-story flat roofs
      if (bld.h >= 9.0 && Math.min(spanX, spanZ) >= 9.5) {
        pushBox(buckets.detailLight, bcx, topY + 1.15, bcz, 1, 0, 0, 1, 3.6, 2.3, 3.0);
        pushBox(buckets.detailDark, bcx + 3.2, topY + 0.55, bcz - 1.8, 1, 0, 0, 1, 1.6, 1.1, 1.4);
        if (bld.h >= 16.0 && (bIdx % 2 === 0)) {
          // Slender rooftop telecom mast + crossbar
          pushBox(buckets.detailDark, bcx - 1.6, topY + 3.1, bcz + 1.2, 1, 0, 0, 1, 0.14, 4.4, 0.14);
          pushBox(buckets.detailLight, bcx - 1.6, topY + 4.4, bcz + 1.2, 1, 0, 0, 1, 1.4, 0.12, 0.12);
        }
      }
      // GTA 6 Illuminated Architectural LED Rooftop Crown Trim on tall skyscrapers (>=26m) & major malls!
      if ((bld.h >= 26.0 || (style === 'mall' && bld.h >= 7.5)) && ring.length <= 16) {
        const CROWN_PAL = [
          [1.00, 0.82, 0.44], // Krasnodar warm gold
          [0.34, 0.90, 1.00], // Vice-City cyan
          [0.32, 0.95, 0.62], // FC Krasnodar emerald
          [1.00, 0.56, 0.44], // Kuban sunset coral
        ];
        const cCol = CROWN_PAL[bHash % CROWN_PAL.length];
        for (let i = 0; i < ring.length; i++) {
          const a = ring[i], c = ring[(i + 1) % ring.length];
          const dx = c[0] - a[0], dz = c[1] - a[1];
          const eLen = Math.hypot(dx, dz);
          if (eLen < 4.0) continue;
          const tx = dx / eLen, tz = dz / eLen;
          const nx = tz, nz = -tx;
          pushBox(buckets.skyCrown, (a[0] + c[0]) * 0.5 + nx * 0.16, topY - 0.18, (a[1] + c[1]) * 0.5 + nz * 0.16, tx, tz, nx, nz, eLen + 0.12, 0.34, 0.24, cCol);
        }
      }
    }
    bIdx++;
  }

  // 2. Collect ALL car roads first so curbs, lanes, trees & street furniture can check every crossing street!
  const driveRoads = [];
  const walkPaths = [];
  const majorSegs = [];
  const minorStreetSegs = [];
  const allCarRoads = []; // [{ pts, w, cls, ux, uz, mx, mz, len }]

  // Pre-filter tram track segments overlapping this 256m tile
  const localTramSegs = [];
  for (let i = 0; i < tramSegs.length; i += 4) {
    const ax = tramSegs[i] - cx, az = tramSegs[i + 1] - cz;
    const bx = tramSegs[i + 2] - cx, bz = tramSegs[i + 3] - cz;
    if (Math.min(ax, bx) > 145 || Math.max(ax, bx) < -145 || Math.min(az, bz) > 145 || Math.max(az, bz) < -145) continue;
    localTramSegs.push(ax, az, bx, bz);
  }

  for (const rd of (tile.rd || [])) {
    const [pts, w, cls] = rd;
    if (!pts || pts.length < 2) continue;
    const mid = pts[Math.floor(pts.length / 2)];
    if (insideHero(cx + mid[0], cz + mid[1])) continue;

    if (cls <= 4) {
      const dx = pts[pts.length - 1][0] - pts[0][0];
      const dz = pts[pts.length - 1][1] - pts[0][1];
      const len = Math.hypot(dx, dz) || 1;
      allCarRoads.push({
        pts, w, cls,
        ux: dx / len, uz: dz / len,
        mx: (pts[0][0] + pts[pts.length - 1][0]) * 0.5,
        mz: (pts[0][1] + pts[pts.length - 1][1]) * 0.5,
        len,
      });
    } else {
      // Sidewalks sit BELOW asphalt roads (yOff=0.056 < roadMinor 0.078 < roadMajor 0.098) so footpaths NEVER slice across roads!
      buildRibbonTerrain(buckets.walk, pts, w, cx, cz, 0.056, 0.25);
      if (walkPaths.length < 24) walkPaths.push(pts);
    }
  }

  // Build road geometry with strict elevation layering + curb breaks at every crossroad / side street!
  for (let rIdx = 0; rIdx < allCarRoads.length; rIdx++) {
    const r = allCarRoads[rIdx];
    const { pts, w, cls } = r;
    const makeSkipCurb = () => (qx, qz) => {
      for (let j = 0; j < allCarRoads.length; j++) {
        if (j === rIdx) continue;
        const o = allCarRoads[j];
        const lim = o.w * 0.5 + 1.1;
        const limSq = lim * lim;
        for (let k = 0; k < o.pts.length - 1; k++) {
          if (distSqToSegment(qx, qz, o.pts[k][0], o.pts[k][1], o.pts[k + 1][0], o.pts[k + 1][1]) < limSq) return true;
        }
      }
      const tramSq = 3.0 * 3.0;
      for (let k = 0; k < localTramSegs.length; k += 4) {
        if (distSqToSegment(qx, qz, localTramSegs[k], localTramSegs[k + 1], localTramSegs[k + 2], localTramSegs[k + 3]) < tramSq) return true;
      }
      return false;
    };

    if (cls <= 2) {
      buildRibbonTerrain(buckets.roadMajor, pts, w, cx, cz, 0.098, 0.14);
      if (w >= 24) {
        // Real Krasnodar Airport Runway: crisp aviation centerline & wide edge stripes, zero curbs!
        buildRibbonTerrain(buckets.marking, pts, 0.55, cx, cz, 0.122, 0.08, false);
        buildRibbonTerrain(buckets.solidMarking, offsetPolyline(pts, -(w * 0.5 - 0.85)), 0.45, cx, cz, 0.118, 0.10, false);
        buildRibbonTerrain(buckets.solidMarking, offsetPolyline(pts,  (w * 0.5 - 0.85)), 0.45, cx, cz, 0.118, 0.10, false);
      } else {
        buildRaisedCurbsTerrain(buckets.curb, pts, w, cx, cz, makeSkipCurb());
        if (w >= 7.2) {
          if (w >= 11.5) {
            buildRibbonTerrain(buckets.marking, offsetPolyline(pts, -0.18), 0.15, cx, cz, 0.120, 0.16, false);
            buildRibbonTerrain(buckets.marking, offsetPolyline(pts,  0.18), 0.15, cx, cz, 0.120, 0.16, false);
            buildRibbonTerrain(buckets.marking, offsetPolyline(pts, -3.4), 0.13, cx, cz, 0.118, 0.14, false);
            buildRibbonTerrain(buckets.marking, offsetPolyline(pts,  3.4), 0.13, cx, cz, 0.118, 0.14, false);
          } else {
            buildRibbonTerrain(buckets.marking, pts, 0.16, cx, cz, 0.118, 0.15, false);
          }
          // Crisp solid white road-edge striping (1.2) on wide boulevards
          if (w >= 9.0) {
            buildRibbonTerrain(buckets.solidMarking, offsetPolyline(pts, -(w * 0.5 - 0.30)), 0.14, cx, cz, 0.116, 0.15, false);
            buildRibbonTerrain(buckets.solidMarking, offsetPolyline(pts,  (w * 0.5 - 0.30)), 0.14, cx, cz, 0.116, 0.15, false);
          }
        }
      }
      majorSegs.push({ pts, w });
    } else {
      buildRibbonTerrain(buckets.roadMinor, pts, w, cx, cz, 0.078, 0.16);
      if (cls === 3) {
        // Real Krasnodar residential streets (e.g. Kubanskaya, Stasova): granite curbs, paved sidewalks & centerline!
        buildRaisedCurbsTerrain(buckets.curb, pts, w, cx, cz, makeSkipCurb());
        buildRibbonTerrain(buckets.walk, offsetPolyline(pts, -(w * 0.5 + 1.15)), 1.9, cx, cz, 0.058, 0.25);
        buildRibbonTerrain(buckets.walk, offsetPolyline(pts,  (w * 0.5 + 1.15)), 1.9, cx, cz, 0.058, 0.25);
        if (w >= 5.2) {
          buildRibbonTerrain(buckets.marking, pts, 0.13, cx, cz, 0.098, 0.15, false);
        }
        minorStreetSegs.push({ pts, w });
      }
    }
  }

  // Classify divided one-way carriageways (e.g., Stavropolskaya, Severnaya, Uralskaya) so AI traffic NEVER drives oncoming!
  for (let i = 0; i < allCarRoads.length && driveRoads.length < 26; i++) {
    const a = allCarRoads[i];
    if (a.cls > 3) continue;
    let oneway = false;
    if (a.cls <= 2 && a.len >= 24) {
      // Opposite-direction parallel carriageway within 6..34m -> divided boulevard (strictly one-way in OSM direction!)
      for (let j = 0; j < allCarRoads.length; j++) {
        if (i === j) continue;
        const b = allCarRoads[j];
        if (b.cls > 2 || b.len < 24) continue;
        const dot = a.ux * b.ux + a.uz * b.uz;
        if (dot > -0.68) continue;
        const dMid = Math.hypot(a.mx - b.mx, a.mz - b.mz);
        if (dMid > 75) continue;
        // Lateral (perpendicular) distance between the two carriageways
        const lat = Math.abs((b.mx - a.mx) * (-a.uz) + (b.mz - a.mz) * a.ux);
        if (lat >= 5.5 && lat <= 34.0) {
          oneway = true;
          break;
        }
      }
      // Also check if this avenue runs alongside a tram corridor -> always a divided one-way carriageway!
      if (!oneway && localTramSegs.length) {
        const nearSq = 18.0 * 18.0;
        for (let k = 0; k < localTramSegs.length; k += 4) {
          if (distSqToSegment(a.mx, a.mz, localTramSegs[k], localTramSegs[k + 1], localTramSegs[k + 2], localTramSegs[k + 3]) < nearSq) {
            oneway = true;
            break;
          }
        }
      }
    }
    driveRoads.push({ pts: a.pts, w: a.w, oneway });
  }

  // Stamp zebra crosswalks near road junctions (combine OSM traffic_signals + detected major/side road crossroads!)
  const rawJns = (tile.jn || []).filter(([x, , z]) => !insideHero(cx + x, cz + z));
  if (rawJns.length < 4 && allCarRoads.length >= 2) {
    const segInter = (ax, az, bx, bz, cx2, cz2, dx, dz) => {
      const rX = bx - ax, rZ = bz - az;
      const sX = dx - cx2, sZ = dz - cz2;
      const denom = rX * sZ - rZ * sX;
      if (Math.abs(denom) < 1e-4) return null;
      const qpX = cx2 - ax, qpZ = cz2 - az;
      const t = (qpX * sZ - qpZ * sX) / denom;
      const u = (qpX * rZ - qpZ * rX) / denom;
      if (t >= -0.05 && t <= 1.05 && u >= -0.05 && u <= 1.05) {
        return [ax + t * rX, az + t * rZ];
      }
      return null;
    };

    for (let i = 0; i < allCarRoads.length && rawJns.length < 5; i++) {
      const a = allCarRoads[i];
      if (a.cls > 2) continue;
      for (let j = 0; j < allCarRoads.length && rawJns.length < 5; j++) {
        if (i === j) continue;
        const b = allCarRoads[j];
        if (b.cls > 4) continue;
        if (Math.abs(a.ux * b.ux + a.uz * b.uz) > 0.65) continue; // must be roughly perpendicular
        let found = null;
        for (let pa = 0; pa < a.pts.length - 1 && !found; pa++) {
          for (let pb = 0; pb < b.pts.length - 1 && !found; pb++) {
            found = segInter(
              a.pts[pa][0], a.pts[pa][1], a.pts[pa + 1][0], a.pts[pa + 1][1],
              b.pts[pb][0], b.pts[pb][1], b.pts[pb + 1][0], b.pts[pb + 1][1]
            );
          }
        }
        if (!found) continue;
        const [jx, jz] = found;
        if (Math.abs(jx) > 116 || Math.abs(jz) > 116) continue;
        if (insideHero(cx + jx, cz + jz)) continue;
        if (rawJns.some(([ox, , oz]) => Math.hypot(ox - jx, oz - jz) < 58)) continue;
        rawJns.push([jx, heightPark(cx + jx, cz + jz), jz]);
      }
    }
    // Ensure every major avenue tile (e.g. Stavropolskaya at Bulgaria/KubSU) gets at least 1 regulated crosswalk + signal (never on airport runways!)
    const nonAirMaj = majorSegs.filter(m => m.w < 24);
    if (rawJns.length === 0 && nonAirMaj.length) {
      const longest = nonAirMaj.reduce((best, cur) => (cur.pts.length > best.pts.length ? cur : best), nonAirMaj[0]);
      const mid = longest.pts[Math.floor(longest.pts.length / 2)];
      if (mid && Math.abs(mid[0]) < 105 && Math.abs(mid[1]) < 105 && !insideHero(cx + mid[0], cz + mid[1])) {
        rawJns.push([mid[0], heightPark(cx + mid[0], cz + mid[1]), mid[1]]);
      }
    }
  }
  const cwCandidates = []; // [{ x, z, tx, tz, w }]
  for (let j = 0; j < Math.min(8, rawJns.length); j++) {
    const [jx, , jz] = rawJns[j];
    let bestD = 1e9, bestTx = 1, bestTz = 0, bestW = 9.0;
    for (const ms of majorSegs) {
      if (ms.w >= 24) continue;
      for (let i = 0; i < ms.pts.length - 1; i++) {
        const a = ms.pts[i], b = ms.pts[i + 1];
        const mx = (a[0] + b[0]) * 0.5, mz = (a[1] + b[1]) * 0.5;
        const d = Math.hypot(mx - jx, mz - jz);
        if (d < bestD) {
          const dl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          bestD = d; bestTx = (b[0] - a[0]) / dl; bestTz = (b[1] - a[1]) / dl; bestW = ms.w;
        }
      }
    }
    if (bestD < 45) {
      const c1x = jx + bestTx * 6.5, c1z = jz + bestTz * 6.5;
      const c2x = jx - bestTx * 6.5, c2z = jz - bestTz * 6.5;
      pushCrosswalkQuad(buckets.crosswalk, c1x, c1z, bestTx, bestTz, bestW, cx, cz);
      pushCrosswalkQuad(buckets.crosswalk, c2x, c2z, bestTx, bestTz, bestW, cx, cz);
      // White stop-lines ahead of each zebra crosswalk
      pushStopLineQuad(buckets.solidMarking, c1x + bestTx * 2.8, c1z + bestTz * 2.8, bestTx, bestTz, bestW, cx, cz);
      pushStopLineQuad(buckets.solidMarking, c2x - bestTx * 2.8, c2z - bestTz * 2.8, bestTx, bestTz, bestW, cx, cz);
      cwCandidates.push({ x: c1x, z: c1z, tx: bestTx, tz: bestTz, w: bestW });
      cwCandidates.push({ x: c2x, z: c2z, tx: bestTx, tz: bestTz, w: bestW });
    }
  }

  // 3. Context polygons (parks, grass, parking, water) + track parking/water boxes to keep furniture & trees out
  // Expanded tiles & eastern SBS edge outside legacy CTY3 coverage get a continuous 256x256m ground base!
  if (cx < -7168 || cx > -512 || cz < -4864 || cz > 768) {
    const step = 32;
    for (let gx = -128; gx < 128; gx += step) {
      for (let gz = -128; gz < 128; gz += step) {
        buildPolygonFlat(
          buckets.grass,
          [[gx, gz], [gx + step, gz], [gx + step, gz + step], [gx, gz + step]],
          cx, cz, -0.18, 0.05
        );
      }
    }
  }

  const blockedGroundBoxes = [];
  for (const gr of (tile.gr || [])) {
    const [kind, pts] = gr;
    if (!pts || pts.length < 3) continue;
    if (insideHero(cx + pts[0][0], cz + pts[0][1])) continue;
    if (kind === 'water' || kind === 'parking') {
      let gx0 = 1e9, gx1 = -1e9, gz0 = 1e9, gz1 = -1e9;
      for (const [px, pz] of pts) {
        if (px < gx0) gx0 = px; if (px > gx1) gx1 = px;
        if (pz < gz0) gz0 = pz; if (pz > gz1) gz1 = pz;
      }
      blockedGroundBoxes.push(gx0 - 1.0, gx1 + 1.0, gz0 - 1.0, gz1 + 1.0);
    }
    // Keep grass/water well BELOW asphalt roads (+0.078..0.098) even across concave terrain valleys!
    if (kind === 'water') buildPolygonFlat(buckets.water, pts, cx, cz, -0.04, 0.05);
    else if (kind === 'parking') buildPolygonFlat(buckets.parking, pts, cx, cz, 0.015, 0.12);
    else buildPolygonFlat(buckets.grass, pts, cx, cz, -0.12, 0.08);
  }

  // 4. Pack non-empty geometry buckets into Transferable Float32Arrays
  const geomOut = {};
  const transfer = [];
  for (const [key, b] of Object.entries(buckets)) {
    if (!b.pos.length) continue;
    const pos = new Float32Array(b.pos);
    const norm = new Float32Array(b.norm);
    const uv = new Float32Array(b.uv);
    const out = { pos, norm, uv };
    transfer.push(pos.buffer, norm.buffer, uv.buffer);
    if (b.col && b.col.length) {
      const col = new Float32Array(b.col);
      out.col = col;
      transfer.push(col.buffer);
    }
    geomOut[key] = out;
  }

  // Unified clearance helpers so ZERO trees, lamps, benches, bus stops or traffic lights EVER stand on roads or tramways!
  const hitsAnyRoadOrTram = (tx, tz, extraPad, maxCls = 4) => {
    for (let r = 0; r < allCarRoads.length; r++) {
      const rd = allCarRoads[r];
      if (rd.cls > maxCls) continue;
      const minClear = rd.w * 0.5 + extraPad;
      const clearSq = minClear * minClear;
      const pts = rd.pts;
      for (let i = 0; i < pts.length - 1; i++) {
        if (distSqToSegment(tx, tz, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]) < clearSq) {
          return true;
        }
      }
    }
    const tramPad = Math.max(3.6, 2.2 + extraPad);
    const tramSq = tramPad * tramPad;
    for (let i = 0; i < localTramSegs.length; i += 4) {
      if (distSqToSegment(tx, tz, localTramSegs[i], localTramSegs[i + 1], localTramSegs[i + 2], localTramSegs[i + 3]) < tramSq) {
        return true;
      }
    }
    for (let i = 0; i < blockedGroundBoxes.length; i += 4) {
      if (tx >= blockedGroundBoxes[i] && tx <= blockedGroundBoxes[i + 1] &&
          tz >= blockedGroundBoxes[i + 2] && tz <= blockedGroundBoxes[i + 3]) {
        return true;
      }
    }
    return false;
  };

  const hitsBuildingBox = (tx, tz, pad) => {
    let i = 0;
    while (i + 5 <= polyColliders.length) {
      const cnt = polyColliders[i + 4] | 0;
      if (tx >= polyColliders[i] - pad && tx <= polyColliders[i + 1] + pad &&
          tz >= polyColliders[i + 2] - pad && tz <= polyColliders[i + 3] + pad) {
        return true;
      }
      i += 5 + cnt * 2;
    }
    return false;
  };

  const nearAnyJunction = (tx, tz, minR) => {
    for (let i = 0; i < rawJns.length; i++) {
      if (Math.hypot(rawJns[i][0] - tx, rawJns[i][2] - tz) < minR) return true;
    }
    return false;
  };

  // A) Trees: strictly off ALL roads (w/2 + 2.35m), tramways, parking lots, buildings & tile edges!
  const rawTrees = (tile.tr || []).filter(([x, , z]) =>
    !insideHero(cx + x, cz + z) && !hitsAnyRoadOrTram(x, z, 2.0) && !hitsBuildingBox(x, z, 1.2)
  );

  // B) Sidewalk street furniture (trees, benches, transit stops, granite flower planters) along exact outer sidewalk vectors!
  const benches = [];  // [x, y, z, yaw]
  const stops = [];    // [x, y, z, yaw]
  const planters = []; // [x, y, z, yaw]

  if (majorSegs.length) {
    let treeSeq = 0;
    let benchSeq = 0;
    for (const ms of majorSegs) {
      if (ms.w >= 24) continue; // Keep airport runways 100% clear of trees, benches & bus stops!
      let acc = 14;
      for (let i = 0; i < ms.pts.length - 1; i++) {
        const a = ms.pts[i], b = ms.pts[i + 1];
        const dx = b[0] - a[0], dz = b[1] - a[1];
        const len = Math.hypot(dx, dz);
        if (len < 1.5) continue;
        const ux = dx / len, uz = dz / len;
        const nx = -uz, nz = ux;
        let d = acc;
        while (d < len) {
          const px = a[0] + ux * d;
          const pz = a[1] + uz * d;
          for (const side of [-1, 1]) {
            // 1. Boulevard tree (w/2 + 3.0m off asphalt, safely inside tile bounds)
            if (rawTrees.length < 48) {
              const tx = px + nx * (ms.w * 0.5 + 3.0) * side;
              const tz = pz + nz * (ms.w * 0.5 + 3.0) * side;
              if (Math.abs(tx) < 116 && Math.abs(tz) < 116 && !insideHero(cx + tx, cz + tz) &&
                  !hitsAnyRoadOrTram(tx, tz, 2.35) && !hitsBuildingBox(tx, tz, 1.6) && !nearAnyJunction(tx, tz, 18)) {
                rawTrees.push([tx, heightPark(cx + tx, cz + tz), tz, 0.88 + (treeSeq % 4) * 0.11]);
                treeSeq++;
              }
            }
            // 2. Sidewalk bench + bin (every 2nd step, facing the roadway, strictly off asphalt!)
            if (benches.length < 10 && (benchSeq % 2 === 1)) {
              const bx = px + nx * (ms.w * 0.5 + 2.3) * side;
              const bz = pz + nz * (ms.w * 0.5 + 2.3) * side;
              if (Math.abs(bx) < 116 && Math.abs(bz) < 116 && !insideHero(cx + bx, cz + bz) &&
                  !hitsAnyRoadOrTram(bx, bz, 1.85) && !hitsBuildingBox(bx, bz, 1.2) && !nearAnyJunction(bx, bz, 18)) {
                const faceYaw = Math.atan2(-nx * side, -nz * side);
                benches.push([bx, heightPark(cx + bx, cz + bz), bz, faceYaw]);
              }
            }
            // 3. Granite boulevard flower planters (even steps, strictly off road/building)
            if (planters.length < 10 && (benchSeq % 2 === 0)) {
              const fx = px + nx * (ms.w * 0.5 + 2.15) * side;
              const fz = pz + nz * (ms.w * 0.5 + 2.15) * side;
              if (Math.abs(fx) < 116 && Math.abs(fz) < 116 && !insideHero(cx + fx, cz + fz) &&
                  !hitsAnyRoadOrTram(fx, fz, 1.75) && !hitsBuildingBox(fx, fz, 1.15) && !nearAnyJunction(fx, fz, 14)) {
                const faceYaw = Math.atan2(-nx * side, -nz * side);
                planters.push([fx, heightPark(cx + fx, cz + fz), fz, faceYaw]);
              }
            }
            // 4. Glass transit shelter (max 2 per tile, 3-point clearance check across full 4.4m width!)
            if (stops.length < 2 && (benchSeq === 2 || benchSeq === 8)) {
              const sx = px + nx * (ms.w * 0.5 + 3.2) * side;
              const sz = pz + nz * (ms.w * 0.5 + 3.2) * side;
              const clearAll =
                Math.abs(sx) < 112 && Math.abs(sz) < 112 && !insideHero(cx + sx, cz + sz) &&
                !nearAnyJunction(sx, sz, 24) &&
                !hitsAnyRoadOrTram(sx, sz, 2.3) &&
                !hitsAnyRoadOrTram(sx + ux * 2.2, sz + uz * 2.2, 2.0) &&
                !hitsAnyRoadOrTram(sx - ux * 2.2, sz - uz * 2.2, 2.0) &&
                !hitsBuildingBox(sx, sz, 2.2) &&
                !stops.some(os => Math.hypot(os[0] - sx, os[2] - sz) < 65);
              if (clearAll) {
                const faceYaw = Math.atan2(-nx * side, -nz * side);
                stops.push([sx, heightPark(cx + sx, cz + sz), sz, faceYaw]);
              }
            }
            benchSeq++;
          }
          d += 28;
        }
        acc = Math.max(6, d - len);
      }
    }
  }

  // B1) Residential street trees, benches & flower planters along cls===3 streets (e.g. Kubanskaya!)
  if (minorStreetSegs.length) {
    let mSeq = 0;
    for (const ms of minorStreetSegs) {
      let acc = 10;
      for (let i = 0; i < ms.pts.length - 1; i++) {
        const a = ms.pts[i], b = ms.pts[i + 1];
        const dx = b[0] - a[0], dz = b[1] - a[1];
        const len = Math.hypot(dx, dz);
        if (len < 1.5) continue;
        const ux = dx / len, uz = dz / len;
        const nx = -uz, nz = ux;
        let d = acc;
        while (d < len) {
          const px = a[0] + ux * d;
          const pz = a[1] + uz * d;
          for (const side of [-1, 1]) {
            if (rawTrees.length < 62) {
              const tx = px + nx * (ms.w * 0.5 + 2.35) * side;
              const tz = pz + nz * (ms.w * 0.5 + 2.35) * side;
              if (Math.abs(tx) < 118 && Math.abs(tz) < 118 && !insideHero(cx + tx, cz + tz) &&
                  !hitsAnyRoadOrTram(tx, tz, 1.55, 3) && !hitsAnyRoadOrTram(tx, tz, 0.45, 4) &&
                  !hitsBuildingBox(tx, tz, 1.15) && !nearAnyJunction(tx, tz, 11) &&
                  !rawTrees.some(ot => Math.hypot(ot[0] - tx, ot[2] - tz) < 8.5)) {
                rawTrees.push([tx, heightPark(cx + tx, cz + tz), tz, 0.84 + (mSeq % 4) * 0.10]);
              }
            }
            if (benches.length < 14 && (mSeq % 3 === 1)) {
              const bx = px + nx * (ms.w * 0.5 + 1.85) * side;
              const bz = pz + nz * (ms.w * 0.5 + 1.85) * side;
              if (Math.abs(bx) < 118 && Math.abs(bz) < 118 && !insideHero(cx + bx, cz + bz) &&
                  !hitsAnyRoadOrTram(bx, bz, 1.35, 3) && !hitsAnyRoadOrTram(bx, bz, 0.35, 4) &&
                  !hitsBuildingBox(bx, bz, 0.85) && !nearAnyJunction(bx, bz, 11)) {
                benches.push([bx, heightPark(cx + bx, cz + bz), bz, Math.atan2(-nx * side, -nz * side)]);
              }
            }
            if (planters.length < 14 && (mSeq % 3 === 2)) {
              const fx = px + nx * (ms.w * 0.5 + 1.80) * side;
              const fz = pz + nz * (ms.w * 0.5 + 1.80) * side;
              if (Math.abs(fx) < 118 && Math.abs(fz) < 118 && !insideHero(cx + fx, cz + fz) &&
                  !hitsAnyRoadOrTram(fx, fz, 1.30, 3) && !hitsAnyRoadOrTram(fx, fz, 0.35, 4) &&
                  !hitsBuildingBox(fx, fz, 0.85) && !nearAnyJunction(fx, fz, 10)) {
                planters.push([fx, heightPark(cx + fx, cz + fz), fz, Math.atan2(-nx * side, -nz * side)]);
              }
            }
            mSeq++;
          }
          d += 20;
        }
        acc = Math.max(5, d - len);
      }
    }
  }

  // B2) Russian 5.19.1 pedestrian crosswalk signs flanking every zebra crosswalk on the outer curb!
  const cwSigns = []; // [x, y, z, yaw]
  for (const cw of cwCandidates) {
    const rnx = -cw.tz, rnz = cw.tx;
    for (const side of [-1, 1]) {
      const sx = cw.x + rnx * (cw.w * 0.5 + 1.35) * side;
      const sz = cw.z + rnz * (cw.w * 0.5 + 1.35) * side;
      if (Math.abs(sx) < 118 && Math.abs(sz) < 118 && !insideHero(cx + sx, cz + sz) &&
          !hitsAnyRoadOrTram(sx, sz, 0.85) && !hitsBuildingBox(sx, sz, 0.55) &&
          !cwSigns.some(os => Math.hypot(os[0] - sx, os[2] - sz) < 4.5)) {
        // Face approaching drivers along the avenue
        const yaw = Math.atan2(cw.tx * side, cw.tz * side);
        cwSigns.push([sx, heightPark(cx + sx, cz + sz), sz, yaw]);
      }
    }
  }

  const treesArr = new Float32Array(rawTrees.length * 4);
  for (let i = 0; i < rawTrees.length; i++) {
    treesArr[i * 4]     = rawTrees[i][0];
    treesArr[i * 4 + 1] = rawTrees[i][1];
    treesArr[i * 4 + 2] = rawTrees[i][2];
    treesArr[i * 4 + 3] = rawTrees[i][3] || 1.0;
  }
  transfer.push(treesArr.buffer);

  // C) Filter streetlamps + fill residential cls===3 streets (e.g. Kubanskaya) & orient every arm over the curb!
  const rawLamps = (tile.lm || []).filter(([x, , z]) =>
    !insideHero(cx + x, cz + z) && !hitsAnyRoadOrTram(x, z, 0.95) && !hitsBuildingBox(x, z, 0.6)
  );
  if (minorStreetSegs.length && rawLamps.length < 40) {
    let lSide = 1;
    for (const ms of minorStreetSegs) {
      let acc = 10;
      for (let i = 0; i < ms.pts.length - 1; i++) {
        const a = ms.pts[i], b = ms.pts[i + 1];
        const dx = b[0] - a[0], dz = b[1] - a[1];
        const len = Math.hypot(dx, dz);
        if (len < 1.5) continue;
        const ux = dx / len, uz = dz / len;
        const nx = -uz, nz = ux;
        let d = acc;
        while (d < len && rawLamps.length < 40) {
          const px = a[0] + ux * d;
          const pz = a[1] + uz * d;
          lSide = -lSide;
          const lx = px + nx * (ms.w * 0.5 + 1.25) * lSide;
          const lz = pz + nz * (ms.w * 0.5 + 1.25) * lSide;
          if (Math.abs(lx) < 118 && Math.abs(lz) < 118 && !insideHero(cx + lx, cz + lz) &&
              !hitsAnyRoadOrTram(lx, lz, 0.85, 3) && !hitsAnyRoadOrTram(lx, lz, 0.3, 4) && !hitsBuildingBox(lx, lz, 0.55) &&
              !rawLamps.some(ol => Math.hypot(ol[0] - lx, ol[2] - lz) < 20.0)) {
            rawLamps.push([lx, heightPark(cx + lx, cz + lz), lz]);
          }
          d += 25;
        }
        acc = Math.max(6, d - len);
      }
    }
  }
  const lampsArr = new Float32Array(rawLamps.length * 4);
  for (let i = 0; i < rawLamps.length; i++) {
    const lx = rawLamps[i][0], ly = rawLamps[i][1], lz = rawLamps[i][2];
    // Find closest point on nearest car road so the cobra-head arm reaches over the curb!
    let bestD2 = 1e9, bestDx = 0, bestDz = 1;
    for (let r = 0; r < allCarRoads.length; r++) {
      const pts = allCarRoads[r].pts;
      for (let k = 0; k < pts.length - 1; k++) {
        const ax = pts[k][0], az = pts[k][1], bx = pts[k + 1][0], bz = pts[k + 1][1];
        const dx = bx - ax, dz = bz - az;
        const l2 = dx * dx + dz * dz;
        let t = l2 > 1e-6 ? ((lx - ax) * dx + (lz - az) * dz) / l2 : 0;
        if (t < 0) t = 0; else if (t > 1) t = 1;
        const rx = ax + t * dx - lx, rz = az + t * dz - lz;
        const d2 = rx * rx + rz * rz;
        if (d2 < bestD2) { bestD2 = d2; bestDx = rx; bestDz = rz; }
      }
    }
    const yaw = bestD2 < 900 ? Math.atan2(bestDx, bestDz) : ((i * 1.57) % (Math.PI * 2));
    lampsArr[i * 4]     = lx;
    lampsArr[i * 4 + 1] = ly;
    lampsArr[i * 4 + 2] = lz;
    lampsArr[i * 4 + 3] = yaw;
  }
  transfer.push(lampsArr.buffer);

  const benchesArr = new Float32Array(benches.length * 4);
  for (let i = 0; i < benches.length; i++) {
    benchesArr[i * 4]     = benches[i][0];
    benchesArr[i * 4 + 1] = benches[i][1];
    benchesArr[i * 4 + 2] = benches[i][2];
    benchesArr[i * 4 + 3] = benches[i][3];
  }
  transfer.push(benchesArr.buffer);

  const stopsArr = new Float32Array(stops.length * 4);
  for (let i = 0; i < stops.length; i++) {
    stopsArr[i * 4]     = stops[i][0];
    stopsArr[i * 4 + 1] = stops[i][1];
    stopsArr[i * 4 + 2] = stops[i][2];
    stopsArr[i * 4 + 3] = stops[i][3];
  }
  transfer.push(stopsArr.buffer);

  const plantersArr = new Float32Array(planters.length * 4);
  for (let i = 0; i < planters.length; i++) {
    plantersArr[i * 4]     = planters[i][0];
    plantersArr[i * 4 + 1] = planters[i][1];
    plantersArr[i * 4 + 2] = planters[i][2];
    plantersArr[i * 4 + 3] = planters[i][3];
  }
  transfer.push(plantersArr.buffer);

  const cwSignsArr = new Float32Array(cwSigns.length * 4);
  for (let i = 0; i < cwSigns.length; i++) {
    cwSignsArr[i * 4]     = cwSigns[i][0];
    cwSignsArr[i * 4 + 1] = cwSigns[i][1];
    cwSignsArr[i * 4 + 2] = cwSigns[i][2];
    cwSignsArr[i * 4 + 3] = cwSigns[i][3];
  }
  transfer.push(cwSignsArr.buffer);

  // D) Validated traffic-light pole positions strictly on curb corners outside all crossing asphalt!
  const signals = []; // [x, y, z, yaw, axisPhase]
  const findSafeCurbCorner = (jx, jz, dxSign, dzSign) => {
    for (const r of [5.8, 7.4, 9.2, 11.0]) {
      const px = jx + dxSign * r;
      const pz = jz + dzSign * r;
      if (Math.abs(px) < 120 && Math.abs(pz) < 120 &&
          !hitsAnyRoadOrTram(px, pz, 0.75) && !hitsBuildingBox(px, pz, 0.6)) {
        return [px, heightPark(cx + px, cz + pz), pz];
      }
    }
    return null;
  };
  for (let i = 0; i < Math.min(8, rawJns.length); i++) {
    const [jx, , jz] = rawJns[i];
    const pEW = findSafeCurbCorner(jx, jz, 1, 1);
    if (pEW) signals.push([pEW[0], pEW[1], pEW[2], Math.PI * 0.5, 0]);
    const pNS = findSafeCurbCorner(jx, jz, -1, -1);
    if (pNS) signals.push([pNS[0], pNS[1], pNS[2], 0, 1]);
  }
  const signalsArr = new Float32Array(signals.length * 5);
  for (let i = 0; i < signals.length; i++) {
    signalsArr[i * 5]     = signals[i][0];
    signalsArr[i * 5 + 1] = signals[i][1];
    signalsArr[i * 5 + 2] = signals[i][2];
    signalsArr[i * 5 + 3] = signals[i][3];
    signalsArr[i * 5 + 4] = signals[i][4];
  }
  transfer.push(signalsArr.buffer);

  const jnsArr = new Float32Array(rawJns.length * 3);
  for (let i = 0; i < rawJns.length; i++) {
    jnsArr[i * 3]     = rawJns[i][0];
    jnsArr[i * 3 + 1] = rawJns[i][1];
    jnsArr[i * 3 + 2] = rawJns[i][2];
  }
  transfer.push(jnsArr.buffer);

  const collidersArr = new Float32Array(polyColliders);
  transfer.push(collidersArr.buffer);

  const storefronts = (tile.sf || []).filter(sf =>
    !insideHero(cx + sf.x, cz + sf.z) && !hitsAnyRoadOrTram(sf.x, sf.z, 0.35, 3)
  );

  // E) Synthesize realistic Krasnodar ground-floor retail storefronts along avenues & tall residential ЖК (incl. Kubanskaya frontage!)
  if (allCarRoads.length && facadeWalls.length && storefronts.length < 28) {
    let shopHash = Math.abs(((tile.ix || 0) * 73856093) ^ ((tile.iz || 0) * 19349663));
    for (const fw of facadeWalls) {
      if (storefronts.length >= 28) break;
      if (fw.len < 7.8 || fw.h < 6.4 || fw.style === 'private') continue;
      const bays = Math.min(4, Math.floor((fw.len - 2.0) / 8.0));
      for (let bi = 0; bi < bays && storefronts.length < 28; bi++) {
        const along = ((bi + 0.5) / bays) * fw.len;
        const sx = fw.ax + fw.tx * along;
        const sz = fw.az + fw.tz * along;
        if (Math.abs(sx) > 122 || Math.abs(sz) > 122 || insideHero(cx + sx, cz + sz)) continue;
        // Must face a major avenue (within 28m), cls=3 street (for ЖК >= 9m within 34m), or cls=4 frontage (for tall ЖК >= 14m within 22m)
        let facesRoad = false;
        for (let m = 0; m < allCarRoads.length && !facesRoad; m++) {
          const rd = allCarRoads[m];
          if (rd.cls === 3 && fw.h < 9.0) continue;
          if (rd.cls === 4 && fw.h < 14.0) continue;
          const maxDist = rd.cls <= 2 ? 28.0 : rd.cls === 3 ? 34.0 : 22.0;
          const pts = rd.pts;
          for (let k = 0; k < pts.length - 1; k++) {
            const ax = pts[k][0], az = pts[k][1], bx = pts[k + 1][0], bz = pts[k + 1][1];
            const dx = bx - ax, dz = bz - az;
            const l2 = dx * dx + dz * dz;
            let t = l2 > 1e-6 ? ((sx - ax) * dx + (sz - az) * dz) / l2 : 0;
            if (t < 0) t = 0; else if (t > 1) t = 1;
            const rx = ax + t * dx - sx, rz = az + t * dz - sz;
            const dist = Math.hypot(rx, rz);
            if (dist >= 3.8 && dist <= maxDist && (rx * fw.nx + rz * fw.nz) / dist > 0.35) {
              facesRoad = true;
              break;
            }
          }
        }
        if (!facesRoad) continue;
        // Skip if another storefront is already nearby or if patio/awning would touch asphalt
        if (storefronts.some(o => Math.hypot(o.x - sx, o.z - sz) < 7.2)) continue;
        if (hitsAnyRoadOrTram(sx + fw.nx * 1.4, sz + fw.nz * 1.4, 0.95, 3)) continue;

        const tpl = AVENUE_SHOPS[shopHash % AVENUE_SHOPS.length];
        shopHash = (shopHash * 1664525 + 1013904223) >>> 0;
        storefronts.push({
          x: sx,
          y: fw.baseY,
          z: sz,
          nx: fw.nx,
          nz: fw.nz,
          w: Math.min(6.4, Math.max(4.4, fw.len / bays - 1.8)),
          n: tpl.n,
          sub: tpl.sub,
          cat: tpl.cat,
          rgb: tpl.rgb,
        });
      }
    }
  }

  // F) Building-mounted street address plaques (аншлаги) & tall-building rooftop signs (крышные вывески)!
  const buildingSigns = [];
  const rawNames = (tile.names || []).filter(Boolean);
  const cleanStreetLabel = raw => {
    let s = String(raw || '').trim();
    s = s.replace(/^улица\s+/i, 'УЛ. ').replace(/\s+улица$/i, '');
    s = s.replace(/^проспект\s+/i, 'ПР. ').replace(/\s+проспект$/i, '');
    s = s.replace(/^переулок\s+/i, 'ПЕР. ').replace(/\s+переулок$/i, '');
    return s.toUpperCase().slice(0, 18);
  };
  const streetLabels = rawNames.length ? rawNames.map(cleanStreetLabel) : ['КРАСНОДАР'];

  let signSeed = Math.abs(((tile.ix || 0) * 2654435761) ^ ((tile.iz || 0) * 1597334677));
  let houseCount = 0;
  let roofCount = 0;
  const usedBldForHouse = new Set();
  const usedBldForRoof = new Set();

  for (const fw of facadeWalls) {
    if (houseCount >= 14 && roofCount >= 2) break;
    // Check if wall faces ANY nearby car road (cls <= 3) within 32m
    const midX = fw.ax + fw.tx * (fw.len * 0.5);
    const midZ = fw.az + fw.tz * (fw.len * 0.5);
    if (Math.abs(midX) > 122 || Math.abs(midZ) > 122 || insideHero(cx + midX, cz + midZ)) continue;

    let bestRoadCls = 99;
    for (let r = 0; r < allCarRoads.length; r++) {
      const rd = allCarRoads[r];
      if (rd.cls > 3) continue;
      const pts = rd.pts;
      for (let k = 0; k < pts.length - 1; k++) {
        const ax = pts[k][0], az = pts[k][1], bx = pts[k + 1][0], bz = pts[k + 1][1];
        const dx = bx - ax, dz = bz - az;
        const l2 = dx * dx + dz * dz;
        let t = l2 > 1e-6 ? ((midX - ax) * dx + (midZ - az) * dz) / l2 : 0;
        if (t < 0) t = 0; else if (t > 1) t = 1;
        const rx = ax + t * dx - midX, rz = az + t * dz - midZ;
        const dist = Math.hypot(rx, rz);
        if (dist >= 3.5 && dist <= 32.0 && (rx * fw.nx + rz * fw.nz) / dist > 0.35) {
          if (rd.cls < bestRoadCls) bestRoadCls = rd.cls;
        }
      }
    }
    if (bestRoadCls > 3) continue;

    // 1. Enameled Krasnodar corner street-address plaque (аншлаг) at y = baseY + 3.2m
    if (houseCount < 14 && !usedBldForHouse.has(fw.bIdx)) {
      const cornerOff = Math.min(2.1, fw.len * 0.22);
      const hx = fw.ax + fw.tx * cornerOff;
      const hz = fw.az + fw.tz * cornerOff;
      const label = streetLabels[signSeed % streetLabels.length];
      const houseNum = String(1 + (signSeed % 248));
      signSeed = (signSeed * 1664525 + 1013904223) >>> 0;
      buildingSigns.push({
        kind: 'house',
        x: hx,
        y: fw.baseY + Math.min(3.35, fw.h - 0.6),
        z: hz,
        nx: fw.nx,
        nz: fw.nz,
        w: 1.55,
        h: 0.44,
        n: label,
        sub: houseNum,
        cat: 'house_plaque',
        rgb: [21, 68, 124],
      });
      usedBldForHouse.add(fw.bIdx);
      houseCount++;
    }

    // 2. Tall-building rooftop illuminated marquee sign (крышная вывеска) along major avenues!
    if (roofCount < 2 && bestRoadCls <= 2 && !fw.isPitched && fw.h >= 14.5 && fw.len >= 13.5 && !usedBldForRoof.has(fw.bIdx)) {
      const tpl = ROOFTOP_SIGNS[signSeed % ROOFTOP_SIGNS.length];
      signSeed = (signSeed * 1664525 + 1013904223) >>> 0;
      buildingSigns.push({
        kind: 'roof',
        x: midX,
        y: fw.topY + 0.3,
        z: midZ,
        nx: fw.nx,
        nz: fw.nz,
        w: Math.min(13.5, fw.len * 0.68),
        h: 2.25,
        n: tpl.n,
        sub: tpl.sub,
        cat: tpl.cat,
        rgb: tpl.rgb,
      });
      usedBldForRoof.add(fw.bIdx);
      roofCount++;
    }
  }

  return {
    geomOut,
    treesArr,
    lampsArr,
    benchesArr,
    stopsArr,
    plantersArr,
    cwSignsArr,
    signalsArr,
    jnsArr,
    collidersArr,
    storefronts,
    buildingSigns,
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
    tramSegs = [];
    for (const r of (msg.tramRoutes || [])) {
      const pts = r.points || r.pts || [];
      for (let i = 0; i < pts.length - 1; i++) {
        tramSegs.push(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
      }
    }
    self.postMessage({ type: 'ready' });
    return;
  }
  if (msg.type === 'build') {
    try {
      const res = await fetch(msg.url, { credentials: 'same-origin' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      // Read ArrayBuffer first (avoids Firefox/Safari 304 cached ReadableStream pipeThrough bug inside Workers!)
      const rawBuf = await res.arrayBuffer();
      const bytes = new Uint8Array(rawBuf);
      let text;
      if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
        const ds = new DecompressionStream('gzip');
        text = await new Response(new Blob([rawBuf]).stream().pipeThrough(ds)).text();
      } else {
        text = new TextDecoder('utf-8').decode(bytes);
      }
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
          benches: built.benchesArr,
          stops: built.stopsArr,
          planters: built.plantersArr,
          cwSigns: built.cwSignsArr,
          signals: built.signalsArr,
          junctions: built.jnsArr,
          colliders: built.collidersArr,
          storefronts: built.storefronts,
          buildingSigns: built.buildingSigns,
          driveRoads: built.driveRoads,
          walkPaths: built.walkPaths,
          names: built.names,
        },
        built.transfer
      );
    } catch (err) {
      self.postMessage({ type: 'error', id: msg.id, error: String(err && err.stack ? err.stack : err) });
    }
  }
};
