// Real Krasnodar ground elevation field (GEDTM30 baked at 8m grid in park/city/elevation-*.bin.gz)
// Shared across Solnechny Island, all 154 city tiles, player/car physics, and Hero Krasnaya plateau.

export const PARK_TO_WORLD_Z = 415.0;

// Hero Krasnaya 3D district center in park coordinates (Triumphal Arch)
export const KRASNAYA_PARK_X = -6002.0;
export const KRASNAYA_PARK_Z = -4286.0;
export const KRASNAYA_WORLD_X = KRASNAYA_PARK_X;
export const KRASNAYA_WORLD_Z = KRASNAYA_PARK_Z + PARK_TO_WORLD_Z; // -3871.0

// Inner rectangle where Hero Krasnaya 3D replaces CTY3 meshes/ground (park coords)
export const KRASNAYA_HERO_INNER = {
  minX: KRASNAYA_PARK_X - 420,
  maxX: KRASNAYA_PARK_X + 420,
  minZ: KRASNAYA_PARK_Z - 810,
  maxZ: KRASNAYA_PARK_Z + 810,
};

const KRASNAYA_BLEND_MARGIN = 75.0;

function smoothstep(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

async function fetchGunzip(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const ds = new DecompressionStream('gzip');
  return await new Response(res.body.pipeThrough(ds)).arrayBuffer();
}

export class CityElevation {
  constructor(manifest, buffer) {
    const { size, origin, limits, elevation } = manifest;
    const [left, top, right, bottom] = limits;
    this.step = elevation.step;
    this.cols = elevation.cols;
    this.rows = elevation.rows;
    this.bounds = {
      minX: origin[0] + left * size,
      minZ: origin[1] + top * size,
      maxX: origin[0] + right * size,
      maxZ: origin[1] + bottom * size,
    };

    const view = new DataView(buffer);
    const n = this.cols * this.rows;
    this.cm = new Int16Array(n);
    for (let i = 0; i < n; i++) {
      this.cm[i] = view.getInt16(i * 2, true);
    }

    // Hero Krasnaya plateau height anchored at Triumphal Arch
    this.krasnayaBaseY = this.rawHeightPark(KRASNAYA_PARK_X, KRASNAYA_PARK_Z);
    this.useKrasnayaPlateau = true;
  }

  static async load(manifest, baseUrl = '../park/city/') {
    if (!manifest?.elevation?.src) return null;
    const buf = await fetchGunzip(`${baseUrl}${manifest.elevation.src}`);
    return new CityElevation(manifest, buf);
  }

  containsPark(px, pz) {
    return (
      px >= this.bounds.minX &&
      px <= this.bounds.maxX &&
      pz >= this.bounds.minZ &&
      pz <= this.bounds.maxZ
    );
  }

  rawHeightPark(px, pz) {
    // Smoothly clamp outside legacy GEDTM30 raster bounds so expanded YuMR / SBS / KMR districts stay level with city edges
    const cpx = Math.min(this.bounds.maxX, Math.max(this.bounds.minX, px));
    const cpz = Math.min(this.bounds.maxZ, Math.max(this.bounds.minZ, pz));
    const col = (cpx - this.bounds.minX) / this.step;
    const row = (cpz - this.bounds.minZ) / this.step;
    const i = Math.min(this.cols - 2, Math.max(0, Math.floor(col)));
    const j = Math.min(this.rows - 2, Math.max(0, Math.floor(row)));
    const u = Math.min(1, Math.max(0, col - i));
    const v = Math.min(1, Math.max(0, row - j));
    const k = j * this.cols + i;
    const a = this.cm[k];
    const b = this.cm[k + 1];
    const c = this.cm[k + this.cols];
    const d = this.cm[k + this.cols + 1];
    return (u + v <= 1 ? a + u * (b - a) + v * (c - a) : d + (1 - u) * (c - d) + (1 - v) * (b - d)) / 100;
  }

  /** Blend raw Krasnodar elevation smoothly into Hero Krasnaya plateau at the district seam */
  heightPark(px, pz) {
    const raw = this.rawHeightPark(px, pz);
    if (!this.useKrasnayaPlateau) return raw;
    const r = KRASNAYA_HERO_INNER;
    const dx = Math.max(0, Math.max(r.minX - px, px - r.maxX));
    const dz = Math.max(0, Math.max(r.minZ - pz, pz - r.maxZ));
    const dist = Math.hypot(dx, dz);
    if (dist <= 0) return this.krasnayaBaseY;
    if (dist < KRASNAYA_BLEND_MARGIN) {
      const t = smoothstep(dist / KRASNAYA_BLEND_MARGIN);
      return this.krasnayaBaseY * (1 - t) + raw * t;
    }
    return raw;
  }

  heightWorld(wx, wz) {
    return this.heightPark(wx, wz - PARK_TO_WORLD_Z);
  }

  /** Approximate terrain slope vector (dx, dz) in world coords for vehicle pitch/roll */
  slopeWorld(wx, wz, delta = 3.0) {
    const hL = this.heightWorld(wx - delta, wz);
    const hR = this.heightWorld(wx + delta, wz);
    const hD = this.heightWorld(wx, wz - delta);
    const hU = this.heightWorld(wx, wz + delta);
    return {
      dhdx: (hR - hL) / (2 * delta),
      dhdz: (hU - hD) / (2 * delta),
    };
  }
}
