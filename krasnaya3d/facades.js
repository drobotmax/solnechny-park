import * as THREE from './vendor/three-bundle.js';
import { mergeGeometries } from './vendor/three-bundle.js';

function makeFacadeAtlas(seed, style) {
  const w = 512, h = 512;
  const col = document.createElement('canvas'); col.width = w; col.height = h;
  const ctx = col.getContext('2d');
  const em = document.createElement('canvas'); em.width = w; em.height = h;
  const ectx = em.getContext('2d');

  const wallBg = {
    stalinist: '#cbb48e',
    historic: '#9b4a3a',
    mall: '#1e2b3a',
    brick: '#a87d64',
    panel: '#8e9299',
  }[style] || '#9a9690';

  ctx.fillStyle = wallBg;
  ctx.fillRect(0, 0, w, h);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, w, h);

  let s = seed * 9301 + 49297;
  const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

  // Subtle horizontal masonry/panel joints
  const cols = style === 'mall' ? 6 : 4;
  const rows = 4;
  const cw = w / cols, rh = h / rows;

  for (let r = 0; r < rows; r++) {
    const y0 = r * rh;
    // Floor belt / seam
    ctx.fillStyle = style === 'historic' ? 'rgba(244,236,220,0.42)'
      : style === 'stalinist' ? 'rgba(255,246,228,0.34)'
      : style === 'mall' ? 'rgba(130,165,195,0.28)'
      : 'rgba(25,28,34,0.22)';
    ctx.fillRect(0, y0, w, style === 'mall' ? 6 : 5);
    ctx.fillStyle = 'rgba(15,12,10,0.20)';
    ctx.fillRect(0, y0 + 5, w, 3);

    for (let c = 0; c < cols; c++) {
      const x0 = c * cw;
      const isShop = (style === 'historic' || style === 'stalinist' || style === 'mall') && r === rows - 1;
      const px = isShop ? 8 : style === 'mall' ? 6 : style === 'stalinist' ? 20 : 22;
      const py = isShop ? 10 : style === 'mall' ? 10 : 22;
      const ww = cw - px * 2, wh = rh - py * 2;

      // Stone window surround / trim
      if (style === 'historic' || style === 'stalinist') {
        ctx.fillStyle = style === 'historic' ? '#e8dfd0' : '#efe4cf';
        ctx.fillRect(x0 + px - 6, y0 + py - 7, ww + 12, wh + 13);
        // Pediment / lintel shadow
        ctx.fillStyle = 'rgba(30,22,16,0.32)';
        ctx.fillRect(x0 + px - 6, y0 + py - 10, ww + 12, 3);
      } else if (style === 'panel' || style === 'brick') {
        ctx.fillStyle = 'rgba(20,22,26,0.38)';
        ctx.fillRect(x0 + px - 3, y0 + py - 3, ww + 6, wh + 6);
      }

      // Realistic night lit probability (contrast makes night city look real, not neon boxes)
      const litChance = isShop ? 0.84 : style === 'mall' ? 0.62 : style === 'stalinist' ? 0.44 : style === 'historic' ? 0.48 : 0.34;
      const lit = rand() < litChance;
      if (lit) {
        const tone = rand();
        const g = ectx.createLinearGradient(0, y0 + py, 0, y0 + py + wh);
        const cg = ctx.createLinearGradient(0, y0 + py, 0, y0 + py + wh);
        if (isShop) {
          g.addColorStop(0, '#ffe6b8'); g.addColorStop(1, '#e89b3c');
          cg.addColorStop(0, '#ffebc4'); cg.addColorStop(1, '#e29e4a');
        } else if (style === 'mall') {
          g.addColorStop(0, '#d8e8ff'); g.addColorStop(1, '#789cc8');
          cg.addColorStop(0, '#c8dcf4'); cg.addColorStop(1, '#6688b4');
        } else if (tone > 0.84) {
          // Cool TV / desk lamp room
          g.addColorStop(0, '#8fb8f0'); g.addColorStop(1, '#446aa8');
          cg.addColorStop(0, '#88b0e8'); cg.addColorStop(1, '#3c5e98');
        } else if (tone > 0.45) {
          // Warm cozy tungsten
          g.addColorStop(0, '#ffd07c'); g.addColorStop(1, '#c46c20');
          cg.addColorStop(0, '#f4c06c'); cg.addColorStop(1, '#b86824');
        } else {
          // Dim ambient room
          g.addColorStop(0, '#9e6c38'); g.addColorStop(1, '#583418');
          cg.addColorStop(0, '#9c7040'); cg.addColorStop(1, '#50321c');
        }
        ctx.fillStyle = cg;
        ctx.fillRect(x0 + px, y0 + py, ww, wh);
        ectx.fillStyle = g;
        ectx.fillRect(x0 + px, y0 + py, ww, wh);

        // Subtle curtain / interior silhouette on residential windows
        if (!isShop && style !== 'mall' && rand() < 0.55) {
          const curtW = ww * (0.18 + rand() * 0.16);
          ctx.fillStyle = 'rgba(20,16,14,0.35)';
          ectx.fillStyle = 'rgba(0,0,0,0.45)';
          ctx.fillRect(x0 + px, y0 + py, curtW, wh);
          ectx.fillRect(x0 + px, y0 + py, curtW, wh);
          ctx.fillRect(x0 + px + ww - curtW, y0 + py, curtW, wh);
          ectx.fillRect(x0 + px + ww - curtW, y0 + py, curtW, wh);
        }
      } else {
        // Dark reflective glass
        const dg = ctx.createLinearGradient(0, y0 + py, 0, y0 + py + wh);
        dg.addColorStop(0, '#101926');
        dg.addColorStop(1, '#1c2a3e');
        ctx.fillStyle = dg;
        ctx.fillRect(x0 + px, y0 + py, ww, wh);
      }

      // Crisp window mullions
      ctx.fillStyle = style === 'mall' ? '#2c3a4c' : '#241e19';
      ectx.fillStyle = '#000000';
      if (style === 'mall') {
        ctx.fillRect(x0 + px, y0 + py + wh * 0.5 - 1, ww, 2);
        ectx.fillRect(x0 + px, y0 + py + wh * 0.5 - 1, ww, 2);
      } else {
        ctx.fillRect(x0 + cw * 0.5 - 2, y0 + py, 4, wh);
        ectx.fillRect(x0 + cw * 0.5 - 2, y0 + py, 4, wh);
        ctx.fillRect(x0 + px, y0 + py + wh * 0.34, ww, 3);
        ectx.fillRect(x0 + px, y0 + py + wh * 0.34, ww, 3);
      }
    }
  }

  const map = new THREE.CanvasTexture(col);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const emMap = new THREE.CanvasTexture(em);
  emMap.wrapS = emMap.wrapT = THREE.RepeatWrapping;
  emMap.colorSpace = THREE.SRGBColorSpace;
  emMap.anisotropy = 8;
  return { map, emMap };
}

function pushOrientedBox(pos, norm, uv, cx, cy, cz, tx, tz, nx, nz, w, h, d) {
  const hw = w * 0.5, hh = h * 0.5, hd = d * 0.5;
  const p = (u, v, n) => [
    cx + tx * u + nx * n,
    cy + v,
    cz + tz * u + nz * n,
  ];
  const quad = (a, b, c, dPt, fnx, fny, fnz) => {
    pos.push(...a, ...b, ...c, ...a, ...c, ...dPt);
    for (let i = 0; i < 6; i++) norm.push(fnx, fny, fnz);
    uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  };
  // Front (+n), Back (-n), Top (+y), Bottom (-y), Right (+t), Left (-t)
  const fbl = p(-hw, -hh, hd), fbr = p(hw, -hh, hd), ftr = p(hw, hh, hd), ftl = p(-hw, hh, hd);
  const bbl = p(-hw, -hh, -hd), bbr = p(hw, -hh, -hd), btr = p(hw, hh, -hd), btl = p(-hw, hh, -hd);
  quad(fbl, fbr, ftr, ftl, nx, 0, nz);
  quad(bbr, bbl, btl, btr, -nx, 0, -nz);
  quad(ftl, ftr, btr, btl, 0, 1, 0);
  quad(bbl, bbr, fbr, fbl, 0, -1, 0);
  quad(fbr, bbr, btr, ftr, tx, 0, tz);
  quad(bbl, fbl, ftl, btl, -tx, 0, -tz);
}

function buildBufferFromArrays(pos, norm, uv) {
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

function ensureCCW(pts) {
  let signed = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    signed += a[0] * b[1] - b[0] * a[1];
  }
  return signed > 0 ? [...pts].reverse() : pts;
}

export function buildDistrictBuildings(scene, buildings, wallPBR) {
  const bBoxes = [];
  const wallBuckets = { stalinist: [], historic: [], mall: [], brick: [], panel: [] };
  const roofs = [];

  // Shared 3D architectural relief buffers (3 draw calls for the whole city!)
  const stonePos = [], stoneNorm = [], stoneUv = [];
  const metalPos = [], metalNorm = [], metalUv = [];
  const roofDetPos = [], roofDetNorm = [], roofDetUv = [];

  const U_SCALE = 1 / 12.8;
  const V_SCALE = 1 / 13.0;

  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    if (!b.pts || b.pts.length < 3) continue;

    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    let cx = 0, cz = 0;
    for (const [x, z] of b.pts) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
      cx += x; cz += z;
    }
    cx /= b.pts.length; cz /= b.pts.length;
    bBoxes.push({ minX: minX - 1.2, maxX: maxX + 1.2, minZ: minZ - 1.2, maxZ: maxZ + 1.2 });

    const ring = ensureCCW(b.pts);
    const h = b.h;
    const arch = b.arch || 'panel';
    const isNear = !!b.near;
    const isClassical = arch === 'stalinist' || arch === 'historic';

    // Main wall geometry
    const pos = [], norm = [], uv = [];
    for (let j = 0; j < ring.length; j++) {
      const a = ring[j], c = ring[(j + 1) % ring.length];
      const dx = c[0] - a[0], dz = c[1] - a[1], len = Math.hypot(dx, dz);
      if (len < 0.25) continue;
      const tx = dx / len, tz = dz / len;
      const nx = dz / len, nz = -dx / len;
      const mx = (a[0] + c[0]) * 0.5, mz = (a[1] + c[1]) * 0.5;
      const u1 = len * U_SCALE, v1 = h * V_SCALE;

      pos.push(a[0], 0, a[1], c[0], 0, c[1], c[0], h, c[1]);
      pos.push(a[0], 0, a[1], c[0], h, c[1], a[0], h, a[1]);
      for (let k = 0; k < 6; k++) norm.push(nx, 0, nz);
      uv.push(0, 0, u1, 0, u1, v1, 0, 0, u1, v1, 0, v1);

      // 1. Roof cornice / parapet on every wall > 2m
      if (len >= 2.0) {
        const cornD = isClassical ? 0.42 : 0.22;
        const cornH = isClassical ? 0.58 : 0.36;
        pushOrientedBox(
          stonePos, stoneNorm, stoneUv,
          mx + nx * (cornD * 0.5), h - cornH * 0.25, mz + nz * (cornD * 0.5),
          tx, tz, nx, nz, len + 0.18, cornH, cornD
        );
      }

      // 2. Detailed 3D architectural relief for Krasnaya-front & classical buildings
      if ((isNear || isClassical || arch === 'mall') && len >= 4.0) {
        // Granite ground plinth (цоколь)
        pushOrientedBox(
          metalPos, metalNorm, metalUv,
          mx + nx * 0.08, 0.45, mz + nz * 0.08,
          tx, tz, nx, nz, len + 0.06, 0.90, 0.16
        );

        // First-floor retail belt / stringcourse
        if (h >= 6.5) {
          pushOrientedBox(
            stonePos, stoneNorm, stoneUv,
            mx + nx * 0.14, 3.85, mz + nz * 0.14,
            tx, tz, nx, nz, len + 0.12, 0.28, 0.28
          );
        }

        // Classical vertical pilasters on stalinist & historic facades
        if (isClassical && len >= 7.0) {
          const count = Math.min(8, Math.floor(len / 6.4));
          for (let pIdx = 0; pIdx <= count; pIdx++) {
            const frac = pIdx / Math.max(1, count);
            const px = a[0] + dx * frac, pz = a[1] + dz * frac;
            pushOrientedBox(
              stonePos, stoneNorm, stoneUv,
              px + nx * 0.09, h * 0.5, pz + nz * 0.09,
              tx, tz, nx, nz, 0.44, h - 0.4, 0.18
            );
          }
        }

        // 3D Balconies on upper floors of Krasnaya-front residential/stalinist buildings
        if (isNear && (arch === 'stalinist' || arch === 'panel' || arch === 'brick') && h >= 9.8 && len >= 9.0) {
          const floors = Math.min(5, Math.floor((h - 4.0) / 3.25));
          const colsB = Math.min(4, Math.floor((len - 3.0) / 6.2));
          for (let f = 1; f < floors; f++) {
            const by = 4.1 + f * 3.25;
            if (by > h - 1.8) break;
            for (let bc = 0; bc < colsB; bc++) {
              const frac = (bc + 0.5) / colsB;
              const bx = a[0] + dx * frac, bz = a[1] + dz * frac;
              // Concrete balcony slab
              pushOrientedBox(
                stonePos, stoneNorm, stoneUv,
                bx + nx * 0.45, by, bz + nz * 0.45,
                tx, tz, nx, nz, 2.7, 0.16, 0.90
              );
              // Dark metal top handrail + front parapet bar
              pushOrientedBox(
                metalPos, metalNorm, metalUv,
                bx + nx * 0.86, by + 0.52, bz + nz * 0.86,
                tx, tz, nx, nz, 2.66, 0.92, 0.08
              );
            }
          }
        }
      }
    }

    const wallGeo = new THREE.BufferGeometry();
    wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    wallGeo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    wallGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    (wallBuckets[arch] || wallBuckets.panel).push(wallGeo);

    // Roof cap
    const shape = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z)));
    const roofGeo = new THREE.ShapeGeometry(shape);
    roofGeo.rotateX(-Math.PI / 2);
    roofGeo.translate(0, h + 0.02, 0);
    roofs.push(roofGeo);

    // Rooftop penthouse / HVAC block on taller buildings for realistic skyline silhouette
    if (h >= 12.0 && (maxX - minX) > 10 && (maxZ - minZ) > 10) {
      const rw = Math.min(6.5, (maxX - minX) * 0.25);
      const rd = Math.min(5.0, (maxZ - minZ) * 0.25);
      pushOrientedBox(roofDetPos, roofDetNorm, roofDetUv, cx, h + 1.1, cz, 1, 0, 0, 1, rw, 2.2, rd);
    }
  }

  // Merge and add the 5 architectural wall styles
  const styleCfg = {
    stalinist: { seed: 11, tint: 0xe4cfa8, rough: 0.66, metal: 0.04, emInt: 1.35 },
    historic:  { seed: 23, tint: 0xd8a898, rough: 0.72, metal: 0.04, emInt: 1.30 },
    mall:      { seed: 37, tint: 0xb8cde0, rough: 0.22, metal: 0.55, emInt: 1.45 },
    brick:     { seed: 53, tint: 0xcab09e, rough: 0.74, metal: 0.04, emInt: 1.15 },
    panel:     { seed: 71, tint: 0xb2b6be, rough: 0.78, metal: 0.05, emInt: 1.10 },
  };

  for (const [style, arr] of Object.entries(wallBuckets)) {
    if (!arr.length) continue;
    const cfg = styleCfg[style];
    const merged = mergeGeometries(arr, false);
    const atlas = makeFacadeAtlas(cfg.seed, style);
    const mat = new THREE.MeshStandardMaterial({
      map: atlas.map,
      normalMap: wallPBR.normalMap,
      normalScale: new THREE.Vector2(style === 'mall' ? 0.18 : 0.72, style === 'mall' ? 0.18 : 0.72),
      roughnessMap: wallPBR.roughnessMap,
      roughness: cfg.rough,
      metalness: cfg.metal,
      emissiveMap: atlas.emMap,
      emissive: new THREE.Color(style === 'mall' ? 0xddeeff : 0xffbe68),
      emissiveIntensity: cfg.emInt,
      color: cfg.tint,
    });
    scene.add(new THREE.Mesh(merged, mat));
  }

  if (roofs.length) {
    scene.add(new THREE.Mesh(
      mergeGeometries(roofs, false),
      new THREE.MeshStandardMaterial({ color: 0x1b202a, roughness: 0.82 })
    ));
  }

  const stoneGeo = buildBufferFromArrays(stonePos, stoneNorm, stoneUv);
  if (stoneGeo) {
    scene.add(new THREE.Mesh(stoneGeo, new THREE.MeshStandardMaterial({
      map: wallPBR.map, normalMap: wallPBR.normalMap, color: 0xdcd0bc, roughness: 0.62, metalness: 0.04,
    })));
  }

  const metalGeo = buildBufferFromArrays(metalPos, metalNorm, metalUv);
  if (metalGeo) {
    scene.add(new THREE.Mesh(metalGeo, new THREE.MeshStandardMaterial({
      color: 0x262c34, roughness: 0.42, metalness: 0.62,
    })));
  }

  const roofDetGeo = buildBufferFromArrays(roofDetPos, roofDetNorm, roofDetUv);
  if (roofDetGeo) {
    scene.add(new THREE.Mesh(roofDetGeo, new THREE.MeshStandardMaterial({
      color: 0x242a35, roughness: 0.75, metalness: 0.15,
    })));
  }

  return bBoxes;
}
