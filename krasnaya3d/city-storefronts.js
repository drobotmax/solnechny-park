import * as THREE from './vendor/three-bundle.js';

const PATIO_CATS = new Set(['cafe', 'restaurant', 'coffee', 'bakery', 'bar', 'fastfood']);

function makeShowcaseTexture() {
  const w = 256, h = 128;
  const col = document.createElement('canvas'); col.width = w; col.height = h;
  const ctx = col.getContext('2d');
  const em = document.createElement('canvas'); em.width = w; em.height = h;
  const ectx = em.getContext('2d');

  // Warm interior display background gradient
  const cg = ctx.createLinearGradient(0, 0, 0, h);
  cg.addColorStop(0.0, '#fff2d4');
  cg.addColorStop(0.45, '#e8b66c');
  cg.addColorStop(0.82, '#825732');
  cg.addColorStop(1.0, '#443020');
  ctx.fillStyle = cg;
  ctx.fillRect(0, 0, w, h);

  const eg = ectx.createLinearGradient(0, 0, 0, h);
  eg.addColorStop(0.0, '#ffe4a8');
  eg.addColorStop(0.55, '#c88032');
  eg.addColorStop(1.0, '#3a200c');
  ectx.fillStyle = eg;
  ectx.fillRect(0, 0, w, h);

  // Subtle interior ceiling spotlights
  for (let i = 0; i < 4; i++) {
    const sx = 32 + i * 64;
    const rad = ctx.createRadialGradient(sx, 14, 2, sx, 28, 36);
    rad.addColorStop(0, 'rgba(255,252,235,0.85)');
    rad.addColorStop(1, 'rgba(255,220,160,0.0)');
    ctx.fillStyle = rad;
    ctx.fillRect(sx - 36, 0, 72, 68);
  }

  // Interior display shelves / shop silhouettes (gives depth without extra geometry)
  ctx.fillStyle = 'rgba(42, 28, 20, 0.42)';
  ectx.fillStyle = 'rgba(0, 0, 0, 0.48)';
  for (let sy = 56; sy <= 98; sy += 20) {
    ctx.fillRect(10, sy, w - 20, 4);
    ectx.fillRect(10, sy, w - 20, 4);
  }
  const items = [
    [22, 42, 16, 14], [48, 38, 12, 18], [76, 44, 22, 12], [116, 36, 18, 20],
    [152, 42, 24, 14], [192, 38, 16, 18], [220, 44, 18, 12],
    [28, 62, 20, 14], [64, 60, 14, 16], [104, 64, 26, 12], [150, 58, 16, 18], [196, 62, 24, 14],
  ];
  for (const [ix, iy, iw, ih] of items) {
    ctx.fillRect(ix, iy, iw, ih);
    ectx.fillRect(ix, iy, iw, ih);
  }

  // Hanging warm café pendant lamps across upper window
  for (let i = 0; i < 3; i++) {
    const px = 86 + i * 62;
    ctx.strokeStyle = 'rgba(30,24,20,0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, 24); ctx.stroke();
    ctx.fillStyle = '#24201c';
    ctx.beginPath(); ctx.arc(px, 26, 9, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#fff5d6';
    ctx.beginPath(); ctx.arc(px, 28, 4, 0, Math.PI * 2); ctx.fill();
  }

  // Entrance glass door bay on left side with chrome pull handle & bottom kickplate
  ctx.fillStyle = 'rgba(24, 34, 48, 0.36)';
  ctx.fillRect(8, 16, 46, h - 16);
  ctx.fillStyle = 'rgba(22, 26, 32, 0.72)';
  ctx.fillRect(8, h - 18, 46, 18);
  ctx.fillStyle = '#d4dce6';
  ctx.fillRect(46, 56, 4, 24);
  ctx.strokeStyle = '#1e242c';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 16, 46, h - 16);

  // Diagonal glass reflection sheen
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.moveTo(90, 0); ctx.lineTo(135, 0); ctx.lineTo(85, h); ctx.lineTo(40, h);
  ctx.closePath();
  ctx.fill();

  const map = new THREE.CanvasTexture(col);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const emMap = new THREE.CanvasTexture(em);
  emMap.colorSpace = THREE.SRGBColorSpace;
  return { map, emMap };
}

export function createStorefrontMaterials(signAtlas) {
  const showcase = makeShowcaseTexture();
  const frame = new THREE.MeshStandardMaterial({
    color: 0x222831, roughness: 0.44, metalness: 0.56, envMapIntensity: 0.35,
  });
  const glass = new THREE.MeshStandardMaterial({
    map: showcase.map,
    emissiveMap: showcase.emMap,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.55,
    roughness: 0.16,
    metalness: 0.18,
    envMapIntensity: 0.48,
  });
  const awning = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.72, metalness: 0.06, envMapIntensity: 0.18,
  });

  function setTimeMode(mode) {
    glass.emissiveIntensity = mode === 'day' ? 0.08 : mode === 'sunset' ? 0.45 : 0.68;
    signAtlas.setTimeMode(mode);
  }

  return { frame, glass, awning, sign: signAtlas.material, setTimeMode };
}

function makeBucket(withColor = false) {
  return withColor ? { pos: [], norm: [], uv: [], col: [] } : { pos: [], norm: [], uv: [] };
}

function pushQuad(b, ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, nx, ny, nz, u0, v0, u1, v1, rgb) {
  b.pos.push(ax, ay, az, bx, by, bz, cx, cy, cz, ax, ay, az, cx, cy, cz, dx, dy, dz);
  for (let i = 0; i < 6; i++) b.norm.push(nx, ny, nz);
  b.uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
  if (b.col) {
    const r = rgb[0], g = rgb[1], bl = rgb[2];
    for (let i = 0; i < 6; i++) b.col.push(r, g, bl);
  }
}

function pushLocalBox(b, ox, oy, oz, tx, tz, nx, nz, lx, ly, lz, w, h, d, rgb) {
  const hw = w * 0.5, hh = h * 0.5, hd = d * 0.5;
  const pt = (u, v, n) => [
    ox + tx * (lx + u) + nx * (lz + n),
    oy + ly + v,
    oz + tz * (lx + u) + nz * (lz + n),
  ];
  const fbl = pt(-hw, -hh, hd), fbr = pt(hw, -hh, hd), ftr = pt(hw, hh, hd), ftl = pt(-hw, hh, hd);
  const bbl = pt(-hw, -hh, -hd), bbr = pt(hw, -hh, -hd), btr = pt(hw, hh, -hd), btl = pt(-hw, hh, -hd);
  pushQuad(b, ...fbl, ...fbr, ...ftr, ...ftl, nx, 0, nz, 0, 0, 1, 1, rgb);
  pushQuad(b, ...bbr, ...bbl, ...btl, ...btr, -nx, 0, -nz, 0, 0, 1, 1, rgb);
  pushQuad(b, ...ftl, ...ftr, ...btr, ...btl, 0, 1, 0, 0, 0, 1, 1, rgb);
  pushQuad(b, ...bbl, ...bbr, ...fbr, ...fbl, 0, -1, 0, 0, 0, 1, 1, rgb);
  pushQuad(b, ...fbr, ...bbr, ...btr, ...ftr, tx, 0, tz, 0, 0, 1, 1, rgb);
  pushQuad(b, ...bbl, ...fbl, ...ftl, ...btl, -tx, 0, -tz, 0, 0, 1, 1, rgb);
}

function bucketToMesh(b, mat) {
  if (!b.pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(b.norm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
  if (b.col) g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, mat);
  m.castShadow = false;
  m.receiveShadow = true;
  return m;
}

/**
 * Batch ALL real storefronts & signs of a CityTile v3 into 4 draw calls total:
 * frames (plinth, mullions, lightbox case, cafe tables), showcase glass, colored awnings, and atlas signs!
 */
export function buildTileStorefronts(storefronts, signAtlas, sfMats, buildingSigns = null) {
  if ((!storefronts || !storefronts.length) && (!buildingSigns || !buildingSigns.length)) return null;

  const frames = makeBucket(false);
  const glass = makeBucket(false);
  const awnings = makeBucket(true);
  const signs = makeBucket(false);

  for (const sf of (storefronts || [])) {
    const ox = sf.x;
    const oy = sf.y;
    const oz = sf.z;
    const nx = sf.nx || 0;
    const nz = sf.nz || 1;
    // Right tangent along storefront wall when looking out along (nx, nz)
    const tx = nz;
    const tz = -nx;
    const w = Math.max(3.2, Math.min(7.2, sf.w || 5.0));
    const [r8, g8, b8] = sf.rgb || [52, 72, 102];
    const rgb = [r8 / 255, g8 / 255, b8 / 255];

    // 1. Dark plinth base + top/bottom showcase frame + vertical steel mullions
    pushLocalBox(frames, ox, oy, oz, tx, tz, nx, nz, 0, 0.22, 0.14, w + 0.1, 0.46, 0.28);
    pushLocalBox(frames, ox, oy, oz, tx, tz, nx, nz, 0, 2.58, 0.14, w + 0.1, 0.14, 0.28);

    const mulCount = w > 5.4 ? 4 : 3;
    for (let i = 0; i < mulCount; i++) {
      const mx = -w * 0.48 + (i / (mulCount - 1)) * (w * 0.96);
      pushLocalBox(frames, ox, oy, oz, tx, tz, nx, nz, mx, 1.48, 0.16, 0.09, 2.16, 0.20);
    }

    // 2. Recessed lit shopfront glass display panel (faces outward along +n)
    const gw = w - 0.18;
    const gbl = [ox - tx * gw * 0.5 + nx * 0.12, oy + 0.44, oz - tz * gw * 0.5 + nz * 0.12];
    const gbr = [ox + tx * gw * 0.5 + nx * 0.12, oy + 0.44, oz + tz * gw * 0.5 + nz * 0.12];
    const gtr = [ox + tx * gw * 0.5 + nx * 0.12, oy + 2.52, oz + tz * gw * 0.5 + nz * 0.12];
    const gtl = [ox - tx * gw * 0.5 + nx * 0.12, oy + 2.52, oz - tz * gw * 0.5 + nz * 0.12];
    pushQuad(glass, ...gbl, ...gbr, ...gtr, ...gtl, nx, 0, nz, 0, 1, 1, 0);

    // 3. Branded sloping awning (маркиза) + warm underside LED accent strip
    pushLocalBox(awnings, ox, oy, oz, tx, tz, nx, nz, 0, 2.74, 0.52, w + 0.16, 0.22, 0.88, rgb);
    pushLocalBox(awnings, ox, oy, oz, tx, tz, nx, nz, 0, 2.61, 0.62, w - 0.18, 0.05, 0.10, [1.0, 0.92, 0.74]);

    // 3b. Projecting perpendicular 3D blade sign (консольная вывеска) on right fascia edge!
    const bladeX = w * 0.5 - 0.12;
    pushLocalBox(frames, ox, oy, oz, tx, tz, nx, nz, bladeX, 3.22, 0.28, 0.06, 0.06, 0.36);
    pushLocalBox(frames, ox, oy, oz, tx, tz, nx, nz, bladeX, 3.62, 0.28, 0.06, 0.06, 0.36);
    pushLocalBox(frames, ox, oy, oz, tx, tz, nx, nz, bladeX, 3.42, 0.72, 0.12, 0.64, 0.64);
    pushLocalBox(awnings, ox, oy, oz, tx, tz, nx, nz, bladeX, 3.42, 0.72, 0.15, 0.54, 0.54, [
      Math.min(1, rgb[0] * 1.25 + 0.12),
      Math.min(1, rgb[1] * 1.25 + 0.12),
      Math.min(1, rgb[2] * 1.25 + 0.12),
    ]);

    // 4. Backlit signboard box + atlas-mapped Russian typography face
    const signW = Math.min(w * 0.90, 6.2);
    const signH = 0.88;
    pushLocalBox(frames, ox, oy, oz, tx, tz, nx, nz, 0, 3.40, 0.16, signW + 0.14, signH + 0.12, 0.20);

    const [u0, v0, u1, v1] = signAtlas.acquire(sf.n, sf.sub, sf.cat, sf.rgb);
    const sbl = [ox - tx * signW * 0.5 + nx * 0.28, oy + 3.40 - signH * 0.5, oz - tz * signW * 0.5 + nz * 0.28];
    const sbr = [ox + tx * signW * 0.5 + nx * 0.28, oy + 3.40 - signH * 0.5, oz + tz * signW * 0.5 + nz * 0.28];
    const str = [ox + tx * signW * 0.5 + nx * 0.28, oy + 3.40 + signH * 0.5, oz + tz * signW * 0.5 + nz * 0.28];
    const stl = [ox - tx * signW * 0.5 + nx * 0.28, oy + 3.40 + signH * 0.5, oz - tz * signW * 0.5 + nz * 0.28];
    // flipY=false canvas: v0 is top, v1 is bottom
    pushQuad(signs, ...sbl, ...sbr, ...str, ...stl, nx, 0, nz, u0, v1, u1, v0);

    // 5. Cozy outdoor cafe table + chairs + umbrella on cafes/bakeries/restaurants!
    if (PATIO_CATS.has(sf.cat) && w >= 4.0) {
      const tableOff = w > 5.5 ? [-1.3, 1.3] : [0.0];
      for (const side of tableOff) {
        // Table top & central leg
        pushLocalBox(frames, ox, oy, oz, tx, tz, nx, nz, side, 0.74, 1.65, 0.76, 0.06, 0.76);
        pushLocalBox(frames, ox, oy, oz, tx, tz, nx, nz, side, 0.37, 1.65, 0.08, 0.74, 0.08);
        // 2 chairs flanking the table
        pushLocalBox(frames, ox, oy, oz, tx, tz, nx, nz, side - 0.58, 0.44, 1.65, 0.38, 0.06, 0.38);
        pushLocalBox(frames, ox, oy, oz, tx, tz, nx, nz, side + 0.58, 0.44, 1.65, 0.38, 0.06, 0.38);
        // Umbrella pole + warm colored canopy
        pushLocalBox(frames, ox, oy, oz, tx, tz, nx, nz, side, 1.55, 1.65, 0.05, 1.70, 0.05);
        pushLocalBox(awnings, ox, oy, oz, tx, tz, nx, nz, side, 2.38, 1.65, 1.48, 0.14, 1.48, rgb);
      }
    }
  }

  // Building-mounted street address plaques (аншлаги) & tall rooftop marquee signs (крышные вывески)!
  for (const bs of (buildingSigns || [])) {
    const ox = bs.x, oy = bs.y, oz = bs.z;
    const nx = bs.nx || 0, nz = bs.nz || 1;
    const tx = nz, tz = -nx;
    const sw = bs.w || 1.5;
    const sh = bs.h || 0.44;
    const [u0, v0, u1, v1] = signAtlas.acquire(bs.n, bs.sub, bs.cat, bs.rgb);

    if (bs.kind === 'roof') {
      // Steel rooftop mounting truss legs + backlit marquee housing above roof parapet
      const legOff = Math.max(1.2, sw * 0.34);
      pushLocalBox(frames, ox, oy, oz, tx, tz, nx, nz, -legOff, 0.75, 0.0, 0.18, 1.6, 0.24);
      pushLocalBox(frames, ox, oy, oz, tx, tz, nx, nz,  legOff, 0.75, 0.0, 0.18, 1.6, 0.24);
      pushLocalBox(frames, ox, oy, oz, tx, tz, nx, nz, 0, 1.2 + sh * 0.5, 0.02, sw + 0.3, sh + 0.22, 0.36);
      const yc = oy + 1.2 + sh * 0.5;
      const fz = 0.24;
      const sbl = [ox - tx * sw * 0.5 + nx * fz, yc - sh * 0.5, oz - tz * sw * 0.5 + nz * fz];
      const sbr = [ox + tx * sw * 0.5 + nx * fz, yc - sh * 0.5, oz + tz * sw * 0.5 + nz * fz];
      const str = [ox + tx * sw * 0.5 + nx * fz, yc + sh * 0.5, oz + tz * sw * 0.5 + nz * fz];
      const stl = [ox - tx * sw * 0.5 + nx * fz, yc + sh * 0.5, oz - tz * sw * 0.5 + nz * fz];
      pushQuad(signs, ...sbl, ...sbr, ...str, ...stl, nx, 0, nz, u0, v1, u1, v0);
    } else {
      // Enameled building-corner address plaque (аншлаг) flush on wall at y ~ 3.2m
      pushLocalBox(frames, ox, oy, oz, tx, tz, nx, nz, 0, 0, 0.08, sw + 0.08, sh + 0.08, 0.10);
      const fz = 0.15;
      const sbl = [ox - tx * sw * 0.5 + nx * fz, oy - sh * 0.5, oz - tz * sw * 0.5 + nz * fz];
      const sbr = [ox + tx * sw * 0.5 + nx * fz, oy - sh * 0.5, oz + tz * sw * 0.5 + nz * fz];
      const str = [ox + tx * sw * 0.5 + nx * fz, oy + sh * 0.5, oz + tz * sw * 0.5 + nz * fz];
      const stl = [ox - tx * sw * 0.5 + nx * fz, oy + sh * 0.5, oz - tz * sw * 0.5 + nz * fz];
      pushQuad(signs, ...sbl, ...sbr, ...str, ...stl, nx, 0, nz, u0, v1, u1, v0);
    }
  }

  signAtlas.flush();

  const group = new THREE.Group();
  const mF = bucketToMesh(frames, sfMats.frame);
  const mG = bucketToMesh(glass, sfMats.glass);
  const mA = bucketToMesh(awnings, sfMats.awning);
  const mS = bucketToMesh(signs, sfMats.sign);
  if (mF) group.add(mF);
  if (mG) group.add(mG);
  if (mA) group.add(mA);
  if (mS) group.add(mS);
  return group.children.length ? group : null;
}
