import * as THREE from './vendor/three-bundle.js';

export const ARCH_STYLES = [
  'private',
  'historic',
  'stalinist',
  'khrushchev',
  'panel',
  'modern',
  'mall',
  'utility',
];

const STYLE_CONFIG = {
  // Exact real-world bay & floor proportions (matched to Krasnodar photos: 1 tile = cols bays x rows floors!)
  private:    { bg: '#e6ded0', trim: '#f2ece2', cols: 3, rows: 2, lit: 0.36, band: '#c4b8a6', wallRough: 226, bayW: 3.60, floorH: 3.05 },
  historic:   { bg: '#d4b8a6', trim: '#f0e8da', cols: 4, rows: 3, lit: 0.44, band: '#e4d8c4', wallRough: 220, bayW: 3.10, floorH: 3.35 },
  stalinist:  { bg: '#e2d6c0', trim: '#f4ede0', cols: 4, rows: 4, lit: 0.42, band: '#eae0cc', wallRough: 216, bayW: 3.30, floorH: 3.35 },
  khrushchev: { bg: '#d8cec2', trim: '#eae5dc', cols: 4, rows: 4, lit: 0.38, band: '#c2b9ad', wallRough: 232, bayW: 3.15, floorH: 2.95 },
  panel:      { bg: '#d6dade', trim: '#e4e7ec', cols: 4, rows: 4, lit: 0.36, band: '#aeb5be', wallRough: 232, bayW: 3.20, floorH: 2.95 },
  modern:     { bg: '#dfd4c4', trim: '#c27a58', cols: 4, rows: 4, lit: 0.42, band: '#ece6dc', wallRough: 196, bayW: 3.35, floorH: 3.10 },
  mall:       { bg: '#1e2f42', trim: '#6e88a4', cols: 6, rows: 4, lit: 0.65, band: '#2e4660', wallRough: 88,  bayW: 2.60, floorH: 3.50 },
  utility:    { bg: '#86857f', trim: '#585854', cols: 3, rows: 2, lit: 0.12, band: '#686762', wallRough: 236, bayW: 3.40, floorH: 3.20 },
};

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeStyleAtlas(style, seed) {
  const cfg = STYLE_CONFIG[style] || STYLE_CONFIG.khrushchev;
  // Crisp 1024x1024 residential facade PBR atlases for authentic window proportions, PVC frames & brick/panel detail!
  const hiRes = style === 'khrushchev' || style === 'panel' || style === 'modern' || style === 'private';
  const w = hiRes ? 1024 : 512;
  const h = hiRes ? 1024 : 512;
  const S = w / 512;
  const col = document.createElement('canvas'); col.width = w; col.height = h;
  const ctx = col.getContext('2d');
  const em = document.createElement('canvas'); em.width = w; em.height = h;
  const ectx = em.getContext('2d');
  const rough = document.createElement('canvas'); rough.width = w; rough.height = h;
  const rctx = rough.getContext('2d');
  const bump = document.createElement('canvas'); bump.width = w; bump.height = h;
  const bctx = bump.getContext('2d');
  if (S !== 1) {
    ctx.scale(S, S); ectx.scale(S, S); rctx.scale(S, S); bctx.scale(S, S);
  }
  const W = 512, H = 512;

  const rand = seededRand(seed);

  // Base wall color + roughness + mid-height bump
  ctx.fillStyle = cfg.bg;
  ctx.fillRect(0, 0, W, H);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, W, H);
  const wr = cfg.wallRough;
  rctx.fillStyle = `rgb(${wr},${wr},${wr})`;
  rctx.fillRect(0, 0, W, H);
  bctx.fillStyle = 'rgb(156,156,156)';
  bctx.fillRect(0, 0, W, H);

  // Masonry / brick / panel relief in BOTH diffuse & bump/roughness maps (realistic subtle micro-texture!)
  if (style === 'historic' || style === 'khrushchev' || style === 'modern') {
    // Subtle realistic brick courses (Krasnodar silicate/clay brick or brick-monolith ЖК!)
    bctx.fillStyle = 'rgb(124,124,124)';
    bctx.fillRect(0, 0, W, H);
    const stepY = style === 'modern' ? 7 : 6;
    const stepX = style === 'modern' ? 18 : 16;
    for (let y = 0; y < H; y += stepY) {
      const off = ((y / stepY) % 2) ? (stepX * 0.5) : 0;
      for (let x = -stepX; x < W; x += stepX) {
        const d = Math.round((rand() - 0.5) * 18);
        ctx.fillStyle = d > 0 ? `rgba(255,250,242,${(d / 240).toFixed(3)})` : `rgba(28,20,14,${(-d / 210).toFixed(3)})`;
        ctx.fillRect(x + off, y, stepX - 1.2, stepY - 1.0);
        const bh = 158 + Math.round((rand() - 0.5) * 16);
        bctx.fillStyle = `rgb(${bh},${bh},${bh})`;
        bctx.fillRect(x + off + 0.5, y + 0.5, stepX - 1.6, stepY - 1.4);
      }
    }
    // Soft realistic urban patina / subtle weathering streaks
    for (let i = 0; i < 48; i++) {
      ctx.fillStyle = rand() > 0.4 ? 'rgba(26,22,18,0.025)' : 'rgba(255,252,246,0.025)';
      ctx.fillRect(rand() * W, rand() * H, 6 + rand() * 20, 14 + rand() * 52);
    }
  } else if (style === 'panel') {
    // Realistic Soviet precast panel caulked joints (subtle, NOT black marker lines!)
    const subX = W / cfg.cols;
    const subY = H / cfg.rows;
    ctx.strokeStyle = 'rgba(32,36,42,0.24)';
    ctx.lineWidth = 2.0;
    bctx.strokeStyle = 'rgb(88,88,88)';
    bctx.lineWidth = 2.6;
    for (let y = 0; y < H; y += subY) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      bctx.beginPath(); bctx.moveTo(0, y); bctx.lineTo(W, y); bctx.stroke();
    }
    for (let x = 0; x < W; x += subX) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
      bctx.beginPath(); bctx.moveTo(x, 0); bctx.lineTo(x, H); bctx.stroke();
    }
    // Subtle precast concrete aggregate grain
    for (let i = 0; i < 700; i++) {
      const gx = rand() * W, gy = rand() * H, gw = 2 + rand() * 10, gh = 2 + rand() * 8;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.032)' : 'rgba(20,24,30,0.038)';
      ctx.fillRect(gx, gy, gw, gh);
    }
  } else {
    // Subtle Kuban plaster / stucco grain + bump noise
    for (let i = 0; i < 900; i++) {
      const gx = rand() * W, gy = rand() * H, gw = 3 + rand() * 14, gh = 3 + rand() * 14;
      const hi = rand() > 0.5;
      ctx.fillStyle = hi ? 'rgba(255,250,240,0.042)' : 'rgba(28,22,16,0.045)';
      ctx.fillRect(gx, gy, gw, gh);
      bctx.fillStyle = hi ? 'rgb(168,168,168)' : 'rgb(144,144,144)';
      bctx.fillRect(gx, gy, gw * 0.7, gh * 0.7);
    }
  }

  const cols = cfg.cols, rows = cfg.rows;
  const cw = W / cols, rh = H / rows;

  // Modern Krasnodar brick-monolith ЖК (ref_facade_1.jpg): vertical terracotta-brown brick pilasters & light cream floor slabs!
  if (style === 'modern') {
    for (let c = 0; c < cols; c++) {
      const x0 = c * cw;
      // Warm terracotta-brown vertical masonry pilaster pier separating bays
      ctx.fillStyle = (c % 2 === 0) ? 'rgba(156, 94, 68, 0.42)' : 'rgba(182, 134, 98, 0.24)';
      ctx.fillRect(x0, 0, cw * 0.22, H);
      ctx.fillRect(x0 + cw * 0.78, 0, cw * 0.22, H);
      bctx.fillStyle = 'rgb(198,198,198)';
      bctx.fillRect(x0, 0, cw * 0.16, H);
    }
  }

  for (let r = 0; r < rows; r++) {
    const y0 = r * rh;

    // Subtle floor belt / concrete slab edge + soft AO beneath
    if (r > 0) {
      const bh = (style === 'stalinist' || style === 'historic') ? 7 : style === 'modern' ? 8 : 3;
      ctx.fillStyle = style === 'modern' ? '#ece6dc' : cfg.band;
      ctx.fillRect(0, y0, W, bh);
      const ao = ctx.createLinearGradient(0, y0 + bh, 0, y0 + bh + 9);
      ao.addColorStop(0, 'rgba(14,12,10,0.20)');
      ao.addColorStop(1, 'rgba(14,12,10,0.0)');
      ctx.fillStyle = ao;
      ctx.fillRect(0, y0 + bh, W, 9);
      bctx.fillStyle = 'rgb(220,220,220)';
      bctx.fillRect(0, y0, W, bh);
    }

    // Rusticated stone base on ground row of stalinist/historic buildings
    if ((style === 'stalinist' || style === 'historic') && r === rows - 1) {
      ctx.fillStyle = 'rgba(20,16,12,0.10)';
      ctx.fillRect(0, y0, W, rh);
      for (let ry = y0 + 14; ry < y0 + rh; ry += 16) {
        ctx.fillStyle = 'rgba(18,14,10,0.14)';
        ctx.fillRect(0, ry, W, 2);
        bctx.fillStyle = 'rgb(112,112,112)';
        bctx.fillRect(0, ry, W, 2);
      }
    }

    for (let c = 0; c < cols; c++) {
      const x0 = c * cw;
      if (style === 'utility') {
        if (r === rows - 1 && c === 1) {
          ctx.fillStyle = '#484d52';
          ctx.fillRect(x0 + 18, y0 + 26, cw - 36, rh - 32);
          bctx.fillStyle = 'rgb(75,75,75)';
          bctx.fillRect(x0 + 18, y0 + 26, cw - 36, rh - 32);
          rctx.fillStyle = 'rgb(145,145,145)';
          rctx.fillRect(x0 + 18, y0 + 26, cw - 36, rh - 32);
          ctx.fillStyle = 'rgba(0,0,0,0.28)';
          for (let ly = y0 + 36; ly < y0 + rh - 8; ly += 12) {
            ctx.fillRect(x0 + 20, ly, cw - 40, 3);
            bctx.fillStyle = 'rgb(185,185,185)';
            bctx.fillRect(x0 + 20, ly + 3, cw - 40, 6);
          }
        } else if (rand() < 0.45) {
          ctx.fillStyle = '#202832';
          ctx.fillRect(x0 + 36, y0 + 40, cw - 72, rh * 0.36);
          bctx.fillStyle = 'rgb(40,40,40)';
          bctx.fillRect(x0 + 36, y0 + 40, cw - 72, rh * 0.36);
          rctx.fillStyle = 'rgb(42,42,42)';
          rctx.fillRect(x0 + 36, y0 + 40, cw - 72, rh * 0.36);
        }
        continue;
      }

      // Photo-matched real Krasnodar window-to-wall ratios (solid brick/plaster piers around crisp recessed windows!)
      const isShopRow = (style === 'historic' || style === 'stalinist' || style === 'mall') && r === rows - 1;
      const px = isShopRow ? 10 : style === 'mall' ? 6 : style === 'modern' ? 24 : style === 'private' ? 54 : style === 'khrushchev' ? 32 : 30;
      const py = isShopRow ? 12 : style === 'mall' ? 10 : style === 'modern' ? 22 : style === 'private' ? 64 : style === 'khrushchev' ? 30 : 28;
      const ww = cw - px * 2;
      const wh = rh - py * 2;

      // Window architectural surround / deep 40cm brick reveal & metallic drip sill (отлив)
      if (style === 'historic' || style === 'stalinist') {
        ctx.fillStyle = cfg.trim;
        ctx.fillRect(x0 + px - 6, y0 + py - 7, ww + 12, wh + 12);
        bctx.fillStyle = 'rgb(228,228,228)';
        bctx.fillRect(x0 + px - 6, y0 + py - 7, ww + 12, wh + 12);
        ctx.fillStyle = 'rgba(20,16,12,0.28)';
        ctx.fillRect(x0 + px - 8, y0 + py - 10, ww + 16, 3);
        ctx.fillStyle = cfg.trim;
        ctx.fillRect(x0 + px - 8, y0 + py + wh + 3, ww + 16, 5);
        ctx.fillStyle = 'rgba(18,14,10,0.26)';
        ctx.fillRect(x0 + px - 7, y0 + py + wh + 8, ww + 14, 4);
      } else {
        // Real recessed masonry/concrete wall opening (deep shadow at top & sides + light galvanized drip sill below!)
        // Light plastered window reveal bevel on right & bottom; deep shadow on top & left (sunlight depth!)
        ctx.fillStyle = 'rgba(232,228,220,0.62)';
        ctx.fillRect(x0 + px - 3, y0 + py - 3, ww + 6, wh + 6);
        ctx.fillStyle = 'rgba(18,20,24,0.52)';
        ctx.fillRect(x0 + px - 3, y0 + py - 3, ww + 6, 6); // deep lintel shadow
        ctx.fillRect(x0 + px - 3, y0 + py - 3, 4, wh + 6); // left reveal shadow
        // Subtle pale metal sill + soft under-sill shadow
        ctx.fillStyle = '#d8d6d0';
        ctx.fillRect(x0 + px - 4, y0 + py + wh + 1, ww + 8, 3.5);
        ctx.fillStyle = 'rgba(14,16,20,0.26)';
        ctx.fillRect(x0 + px - 3, y0 + py + wh + 4.5, ww + 6, 4);
        bctx.fillStyle = 'rgb(72,72,72)';
        bctx.fillRect(x0 + px - 3, y0 + py - 3, ww + 6, wh + 6);
        bctx.fillStyle = 'rgb(236,236,236)';
        bctx.fillRect(x0 + px - 4, y0 + py + wh + 1, ww + 8, 4);
      }

      // Recessed window pane in bump & glossy reflective glass in roughnessMap
      bctx.fillStyle = 'rgb(20,20,20)';
      bctx.fillRect(x0 + px, y0 + py, ww, wh);
      const glassR = (style === 'mall' || style === 'modern') ? 20 : 30;
      rctx.fillStyle = `rgb(${glassR},${glassR},${glassR})`;
      rctx.fillRect(x0 + px, y0 + py, ww, wh);

      // Photorealistic daylight interior glass: deep dark charcoal-slate interior (NOT bright cartoon blue!)
      const lit = rand() < (isShopRow ? 0.85 : cfg.lit);
      const dg = ctx.createLinearGradient(x0 + px, y0 + py, x0 + px, y0 + py + wh);
      if (isShopRow) {
        dg.addColorStop(0, '#2a333c'); dg.addColorStop(0.55, '#463f36'); dg.addColorStop(1, '#1d2126');
      } else if (style === 'mall') {
        dg.addColorStop(0, '#3a5674'); dg.addColorStop(0.50, '#1c2b3c'); dg.addColorStop(1, '#121b26');
      } else {
        // Real photo daylight apartment glass: subtle cool sky tint near top, dark shaded room depth below!
        dg.addColorStop(0.0, '#2c3844');
        dg.addColorStop(0.32, '#1b232c');
        dg.addColorStop(0.70, '#151a20');
        dg.addColorStop(1.0, '#1d242b');
      }
      ctx.fillStyle = dg;
      ctx.fillRect(x0 + px, y0 + py, ww, wh);

      // Deep lintel shadow cast INSIDE upper 18% of glass (gives real 3D recessed window depth!)
      const topSh = ctx.createLinearGradient(0, y0 + py, 0, y0 + py + wh * 0.24);
      topSh.addColorStop(0, 'rgba(6,8,10,0.68)');
      topSh.addColorStop(1, 'rgba(6,8,10,0.0)');
      ctx.fillStyle = topSh;
      ctx.fillRect(x0 + px, y0 + py, ww, wh * 0.24);

      // Subtle soft sky reflection band (low alpha so it reads like glass, NOT painted stripes!)
      ctx.fillStyle = 'rgba(185,205,225,0.10)';
      ctx.beginPath();
      ctx.moveTo(x0 + px + 2, y0 + py + wh * 0.36);
      ctx.lineTo(x0 + px + ww * 0.42, y0 + py + 2);
      ctx.lineTo(x0 + px + ww * 0.62, y0 + py + 2);
      ctx.lineTo(x0 + px + 2, y0 + py + wh * 0.56);
      ctx.closePath();
      ctx.fill();

      // Subtle real apartment interior hints (soft tulle curtain / horizontal blinds behind glass)
      if (!isShopRow && style !== 'mall') {
        const dec = rand();
        if (dec < 0.42) {
          // Sheer white/ivory tulle curtains on sides
          const curt = ww * (0.18 + rand() * 0.14);
          ctx.fillStyle = 'rgba(216,212,202,0.22)';
          ctx.fillRect(x0 + px + 2, y0 + py + 4, curt, wh - 6);
          ctx.fillRect(x0 + px + ww - curt - 2, y0 + py + 4, curt, wh - 6);
        } else if (dec < 0.62) {
          // Half-lowered venetian blinds at top of window
          ctx.fillStyle = 'rgba(196,192,184,0.26)';
          ctx.fillRect(x0 + px + 2, y0 + py + 4, ww - 4, wh * 0.32);
        }
      }

      if (lit) {
        const tone = rand();
        const eg = ectx.createLinearGradient(0, y0 + py, 0, y0 + py + wh);
        if (isShopRow) {
          eg.addColorStop(0, '#ffe4ae'); eg.addColorStop(0.65, '#d88e34'); eg.addColorStop(1, '#583414');
        } else if (style === 'mall') {
          eg.addColorStop(0, '#b8d4f4'); eg.addColorStop(1, '#446894');
        } else if (tone > 0.84) {
          eg.addColorStop(0, '#88b4f0'); eg.addColorStop(1, '#2c4878');
        } else if (tone > 0.38) {
          eg.addColorStop(0, '#ffc870'); eg.addColorStop(0.6, '#b8641e'); eg.addColorStop(1, '#381e0c');
        } else {
          eg.addColorStop(0, '#96642e'); eg.addColorStop(1, '#2c180a');
        }
        ectx.fillStyle = eg;
        ectx.fillRect(x0 + px, y0 + py, ww, wh);
        if (!isShopRow && style !== 'mall' && rand() < 0.58) {
          const curt = ww * (0.16 + rand() * 0.14);
          ectx.fillStyle = 'rgba(0,0,0,0.56)';
          ectx.fillRect(x0 + px, y0 + py, curt, wh);
          ectx.fillRect(x0 + px + ww - curt, y0 + py, curt, wh);
        }
      }

      // Realistic THIN off-white PVC window casement frame & mullions (1.6-2px crisp, NOT chunky cartoon borders!)
      const frameCol = style === 'mall' ? '#2c3644' : style === 'modern' ? '#d8d5ce' : '#e6e3dc';
      ctx.strokeStyle = frameCol;
      ctx.lineWidth = 2.0;
      ctx.strokeRect(x0 + px + 1.0, y0 + py + 1.0, ww - 2, wh - 2);
      ectx.strokeStyle = '#000000';
      ectx.lineWidth = 2.2;
      ectx.strokeRect(x0 + px + 1.0, y0 + py + 1.0, ww - 2, wh - 2);
      ctx.fillStyle = frameCol;
      ectx.fillStyle = '#000000';
      rctx.fillStyle = 'rgb(190,190,190)';
      bctx.fillStyle = 'rgb(148,148,148)';
      if (style === 'mall') {
        ctx.fillRect(x0 + px, y0 + py + wh * 0.5 - 1, ww, 2);
        ectx.fillRect(x0 + px, y0 + py + wh * 0.5 - 1, ww, 2);
      } else {
        // Real Russian 2-leaf or 3-leaf PVC window sash (asymmetric or symmetric vertical mullion + thin transom)
        const isThreeLeaf = (style === 'khrushchev' || style === 'panel') && ww > 58;
        if (isThreeLeaf) {
          const x1 = x0 + px + ww * 0.33, x2 = x0 + px + ww * 0.67;
          ctx.fillRect(x1 - 1, y0 + py, 2.0, wh);
          ctx.fillRect(x2 - 1, y0 + py, 2.0, wh);
          ectx.fillRect(x1 - 1, y0 + py, 2.2, wh);
          ectx.fillRect(x2 - 1, y0 + py, 2.2, wh);
        } else {
          ctx.fillRect(x0 + cw * 0.5 - 1, y0 + py, 2.0, wh);
          ectx.fillRect(x0 + cw * 0.5 - 1, y0 + py, 2.2, wh);
        }
        // Subtle upper transom (форточка) on right sash
        ctx.fillRect(x0 + cw * 0.5, y0 + py + wh * 0.28, ww * 0.5, 1.8);
        ectx.fillRect(x0 + cw * 0.5, y0 + py + wh * 0.28, ww * 0.5, 2.0);
      }
    }
  }

  const mkTex = (canvas, srgb) => {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };

  return {
    map: mkTex(col, true),
    emMap: mkTex(em, true),
    roughMap: mkTex(rough, false),
    bumpMap: mkTex(bump, false),
    cfg,
  };
}

function makeFlatRoofTex() {
  const s = 256;
  const c = document.createElement('canvas'); c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#40444b';
  ctx.fillRect(0, 0, s, s);
  const rand = seededRand(4421);
  // Tar paper rolls & gravel flecks
  for (let y = 0; y < s; y += 32) {
    ctx.fillStyle = 'rgba(18,20,24,0.28)';
    ctx.fillRect(0, y, s, 2);
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    ctx.fillRect(0, y + 2, s, 14);
  }
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(210,215,220,0.07)' : 'rgba(14,16,20,0.09)';
    ctx.fillRect(rand() * s, rand() * s, 2 + rand() * 4, 2 + rand() * 4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makePitchedRoofTex() {
  const s = 256;
  const c = document.createElement('canvas'); c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  const b = document.createElement('canvas'); b.width = s; b.height = s;
  const bctx = b.getContext('2d');

  // Neutral light metal-tile base for vertex-colored per-house Krasnodar roof variety (brown, slate, green, terracotta!)
  ctx.fillStyle = '#c8c4be';
  ctx.fillRect(0, 0, s, s);
  bctx.fillStyle = 'rgb(145,145,145)';
  bctx.fillRect(0, 0, s, s);

  for (let y = 0; y < s; y += 16) {
    ctx.fillStyle = 'rgba(18,14,12,0.28)';
    ctx.fillRect(0, y, s, 3);
    ctx.fillStyle = 'rgba(255,250,244,0.12)';
    ctx.fillRect(0, y + 3, s, 3);
    bctx.fillStyle = 'rgb(65,65,65)';
    bctx.fillRect(0, y, s, 3);
    bctx.fillStyle = 'rgb(225,225,225)';
    bctx.fillRect(0, y + 3, s, 6);
  }
  for (let x = 0; x < s; x += 24) {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(x, 0, 3, s);
    bctx.fillStyle = 'rgb(90,90,90)';
    bctx.fillRect(x, 0, 4, s);
    bctx.fillStyle = 'rgb(210,210,210)';
    bctx.fillRect(x + 8, 0, 8, s);
  }
  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  return { map, bumpMap };
}

/** Crisp dashed road lane marking texture (UV V runs along the road) */
function makeRoadMarkingTex() {
  const w = 64, h = 256;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  // Crisp dashed white lane stripe
  ctx.fillStyle = 'rgba(238, 242, 248, 0.90)';
  ctx.fillRect(10, 18, w - 20, 136);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Russian white & yellow high-visibility zebra crosswalk texture */
function makeCrosswalkTex() {
  const w = 256, h = 128;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  const stripes = 6;
  const step = w / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(242, 245, 250, 0.92)' : 'rgba(246, 198, 44, 0.88)';
    ctx.fillRect(i * step + 5, 10, step * 0.56, h - 20);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Dense painted leafy branch frond texture for branching 3D city trees */
function makeBranchFrondTex() {
  const s = 256;
  const c = document.createElement('canvas'); c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, s, s);
  const rand = seededRand(9413);

  // Woody central twig + side shoots
  ctx.strokeStyle = 'rgba(46, 32, 22, 0.88)';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(s * 0.5, s * 0.92); ctx.quadraticCurveTo(s * 0.48, s * 0.5, s * 0.52, s * 0.12); ctx.stroke();
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    const y = s * (0.24 + i * 0.11);
    const side = i % 2 === 0 ? 1 : -1;
    ctx.beginPath(); ctx.moveTo(s * 0.5, y); ctx.lineTo(s * 0.5 + side * (38 + rand() * 44), y - 22 - rand() * 18); ctx.stroke();
  }

  const pal = ['#1a3a20', '#234c29', '#2e6032', '#16311b', '#3a6d36', '#27532c'];
  for (let i = 0; i < 250; i++) {
    const a = rand() * Math.PI * 2;
    const rad = Math.sqrt(rand()) * 108;
    const lx = s * 0.5 + Math.cos(a) * rad;
    const ly = s * 0.48 + Math.sin(a) * rad * 0.92;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rand() * Math.PI * 2);
    ctx.fillStyle = pal[Math.floor(rand() * pal.length)];
    ctx.globalAlpha = 0.88 + rand() * 0.12;
    ctx.beginPath();
    ctx.ellipse(0, 0, 7 + rand() * 8, 3.8 + rand() * 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createCityMaterials(wallPBR, asphPBR, pavePBR) {
  const walls = {};
  ARCH_STYLES.forEach((style, idx) => {
    const { map, emMap, roughMap, bumpMap } = makeStyleAtlas(style, 1007 + idx * 7919);
    const mat = new THREE.MeshStandardMaterial({
      map,
      vertexColors: true,
      roughnessMap: roughMap,
      roughness: 1.0,
      bumpMap,
      bumpScale: style === 'mall' ? 0.12 : 0.28,
      metalness: style === 'mall' ? 0.36 : style === 'modern' ? 0.16 : 0.05,
      emissiveMap: emMap,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.55,
      envMapIntensity: style === 'mall' ? 0.68 : style === 'modern' ? 0.36 : 0.22,
    });
    walls[style] = mat;
  });

  // Photorealistic Russian PVC glazed loggia window panel (deep dark shaded interior + thin crisp white PVC mullions!)
  const balconyGlassTex = (() => {
    const w = 256, h = 128;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0.0, '#2a3642');
    g.addColorStop(0.32, '#1b242e');
    g.addColorStop(0.75, '#141a22');
    g.addColorStop(1.0, '#1c242c');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // Top roof-slab shadow inside loggia
    const ts = ctx.createLinearGradient(0, 0, 0, 32);
    ts.addColorStop(0, 'rgba(5,7,10,0.65)'); ts.addColorStop(1, 'rgba(5,7,10,0)');
    ctx.fillStyle = ts; ctx.fillRect(0, 0, w, 32);
    // Subtle sheer tulle drape inside
    ctx.fillStyle = 'rgba(218,214,204,0.18)';
    ctx.fillRect(8, 8, 28, h - 16);
    ctx.fillRect(w - 36, 8, 28, h - 16);
    // Soft diagonal daylight reflection
    ctx.fillStyle = 'rgba(190,210,232,0.10)';
    ctx.beginPath(); ctx.moveTo(35, 0); ctx.lineTo(95, 0); ctx.lineTo(55, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill();
    // Realistic THIN off-white PVC outer frame & 3 vertical casement mullions (3.5px, NOT thick white bars!)
    ctx.strokeStyle = '#e4e1da'; ctx.lineWidth = 5; ctx.strokeRect(2.5, 2.5, w - 5, h - 5);
    ctx.fillStyle = '#e4e1da';
    ctx.fillRect(w * 0.25 - 1.5, 0, 3.2, h);
    ctx.fillRect(w * 0.50 - 1.5, 0, 3.2, h);
    ctx.fillRect(w * 0.75 - 1.5, 0, 3.2, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  })();

  // Corrugated / ribbed Russian balcony siding & painted parapet texture (vertex-colored per apartment!)
  const balconySidingTex = (() => {
    const s = 128;
    const c = document.createElement('canvas'); c.width = s; c.height = s;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ece9e2'; ctx.fillRect(0, 0, s, s);
    for (let x = 0; x < s; x += 12) {
      ctx.fillStyle = 'rgba(20,24,30,0.14)'; ctx.fillRect(x, 0, 4, s);
      ctx.fillStyle = 'rgba(255,255,255,0.20)'; ctx.fillRect(x + 4, 0, 3, s);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();

  const balconyGlass = new THREE.MeshStandardMaterial({
    map: balconyGlassTex, roughness: 0.16, metalness: 0.24, envMapIntensity: 0.55,
  });
  const balconySiding = new THREE.MeshStandardMaterial({
    map: balconySidingTex, vertexColors: true, roughness: 0.68, metalness: 0.12, envMapIntensity: 0.22,
  });

  const pitchedTex = makePitchedRoofTex();
  const roofFlat = new THREE.MeshStandardMaterial({
    map: makeFlatRoofTex(), roughness: 0.90, metalness: 0.04, envMapIntensity: 0.16,
  });
  const roofPitched = new THREE.MeshStandardMaterial({
    map: pitchedTex.map, bumpMap: pitchedTex.bumpMap, bumpScale: 0.18,
    vertexColors: true,
    roughness: 0.64, metalness: 0.16, envMapIntensity: 0.28,
  });
  const trim = new THREE.MeshStandardMaterial({
    color: 0xdad2c4, normalMap: wallPBR?.normalMap || null, normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.74, metalness: 0.06, envMapIntensity: 0.22,
  });
  const plinth = new THREE.MeshStandardMaterial({
    color: 0x5c5b58, normalMap: wallPBR?.normalMap || null, normalScale: new THREE.Vector2(0.6, 0.6),
    roughness: 0.76, metalness: 0.08, envMapIntensity: 0.20,
  });
  const detailDark = new THREE.MeshStandardMaterial({
    color: 0x262c34, roughness: 0.44, metalness: 0.58, envMapIntensity: 0.35,
  });
  const detailLight = new THREE.MeshStandardMaterial({
    color: 0xd8d5ce, roughness: 0.54, metalness: 0.14, envMapIntensity: 0.24,
  });

  // Photorealistic 512px Krasnodar weathered asphalt with wheel-rut wear tracks, fine granite aggregate & subtle bitumen cracks!
  const asphaltPack = (() => {
    const s = 512;
    const c = document.createElement('canvas'); c.width = s; c.height = s;
    const ctx = c.getContext('2d');
    const r = document.createElement('canvas'); r.width = s; r.height = s;
    const rctx = r.getContext('2d');
    const b = document.createElement('canvas'); b.width = s; b.height = s;
    const bctx = b.getContext('2d');

    ctx.fillStyle = '#4e545d'; ctx.fillRect(0, 0, s, s);
    rctx.fillStyle = 'rgb(208,208,208)'; rctx.fillRect(0, 0, s, s);
    bctx.fillStyle = 'rgb(128,128,128)'; bctx.fillRect(0, 0, s, s);

    // Subtle longitudinal wheel-rut tire wear bands (darker & slightly smoother where car tires polish the asphalt)
    for (const wx of [s * 0.24, s * 0.76]) {
      const wg = ctx.createLinearGradient(wx - 75, 0, wx + 75, 0);
      wg.addColorStop(0, 'rgba(26,30,36,0.0)');
      wg.addColorStop(0.5, 'rgba(26,30,36,0.22)');
      wg.addColorStop(1, 'rgba(26,30,36,0.0)');
      ctx.fillStyle = wg; ctx.fillRect(wx - 75, 0, 150, s);

      const rg = rctx.createLinearGradient(wx - 65, 0, wx + 65, 0);
      rg.addColorStop(0, 'rgba(150,150,150,0.0)');
      rg.addColorStop(0.5, 'rgba(148,148,148,0.55)');
      rg.addColorStop(1, 'rgba(150,150,150,0.0)');
      rctx.fillStyle = rg; rctx.fillRect(wx - 65, 0, 130, s);
    }

    const rand = seededRand(90210);
    // Fine granite aggregate speckle (gives tactile road grain up close!)
    for (let i = 0; i < 18000; i++) {
      const x = rand() * s, y = rand() * s;
      const v = Math.round(58 + rand() * 54);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      ctx.fillRect(x, y, 1.2 + rand() * 1.8, 1.2 + rand() * 1.8);
      const bv = Math.round(92 + rand() * 76);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(x, y, 1.4, 1.4);
    }
    // Subtle sealed tar cracks
    ctx.strokeStyle = 'rgba(22,25,30,0.42)';
    ctx.lineWidth = 1.6;
    for (let k = 0; k < 5; k++) {
      let cx = rand() * s, cy = rand() * s;
      ctx.beginPath(); ctx.moveTo(cx, cy);
      for (let st = 0; st < 8; st++) {
        cx += (rand() - 0.5) * 44; cy += 18 + rand() * 24;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }

    const mkT = (cv, srgb) => {
      const t = new THREE.CanvasTexture(cv);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 16;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    return { map: mkT(c, true), roughnessMap: mkT(r, false), bumpMap: mkT(b, false) };
  })();

  // Photorealistic 512px Russian interlocking concrete sidewalk pavers (тротуарная плитка!)
  const paverPack = (() => {
    const s = 512;
    const c = document.createElement('canvas'); c.width = s; c.height = s;
    const ctx = c.getContext('2d');
    const b = document.createElement('canvas'); b.width = s; b.height = s;
    const bctx = b.getContext('2d');

    ctx.fillStyle = '#5c5852'; ctx.fillRect(0, 0, s, s);
    bctx.fillStyle = 'rgb(70,70,70)'; bctx.fillRect(0, 0, s, s);
    const rand = seededRand(41209);
    const pw = 64, ph = 32;
    for (let row = 0; row < s / ph; row++) {
      const off = (row % 2) * (pw * 0.5);
      for (let col = -1; col <= s / pw; col++) {
        const x = col * pw + off, y = row * ph;
        const base = 148 + Math.round((rand() - 0.5) * 26);
        const warm = Math.round((rand() - 0.4) * 10);
        ctx.fillStyle = `rgb(${base + warm},${base},${base - 6})`;
        ctx.fillRect(x + 2, y + 2, pw - 4, ph - 4);
        bctx.fillStyle = `rgb(${176 + Math.round((rand() - 0.5) * 16)},176,176)`;
        bctx.fillRect(x + 2, y + 2, pw - 4, ph - 4);
      }
    }
    for (let i = 0; i < 6500; i++) {
      const v = rand() > 0.5 ? 'rgba(255,250,242,0.06)' : 'rgba(28,24,20,0.08)';
      ctx.fillStyle = v;
      ctx.fillRect(rand() * s, rand() * s, 2, 2);
    }
    const mkT = (cv, srgb) => {
      const t = new THREE.CanvasTexture(cv);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 16;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    return { map: mkT(c, true), bumpMap: mkT(b, false) };
  })();

  const roadMajor = new THREE.MeshStandardMaterial({
    map: asphaltPack.map,
    bumpMap: asphaltPack.bumpMap,
    bumpScale: 0.08,
    roughnessMap: asphaltPack.roughnessMap,
    roughness: 0.78,
    metalness: 0.05,
    envMapIntensity: 0.36,
    color: 0xffffff,
  });
  const roadMinor = new THREE.MeshStandardMaterial({
    map: asphaltPack.map,
    bumpMap: asphaltPack.bumpMap,
    bumpScale: 0.09,
    roughnessMap: asphaltPack.roughnessMap,
    roughness: 0.82,
    metalness: 0.04,
    envMapIntensity: 0.28,
    color: 0xd4d6da,
  });
  const walk = new THREE.MeshStandardMaterial({
    map: paverPack.map,
    bumpMap: paverPack.bumpMap,
    bumpScale: 0.12,
    roughness: 0.74,
    metalness: 0.04,
    envMapIntensity: 0.24,
    color: 0xe6e0d6,
  });
  const curb = new THREE.MeshStandardMaterial({
    color: 0x9c9890, normalMap: wallPBR?.normalMap || null, normalScale: new THREE.Vector2(0.4, 0.4),
    roughness: 0.74, metalness: 0.05,
  });
  const marking = new THREE.MeshStandardMaterial({
    map: makeRoadMarkingTex(), alphaTest: 0.15, transparent: true, opacity: 0.90, roughness: 0.42,
    polygonOffset: true, polygonOffsetFactor: -1,
  });
  const solidMarking = new THREE.MeshStandardMaterial({
    color: 0xeaf0f6, roughness: 0.44, metalness: 0.04,
    polygonOffset: true, polygonOffsetFactor: -1,
  });
  const skyCrown = new THREE.MeshStandardMaterial({
    color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.45,
    vertexColors: true, roughness: 0.30, metalness: 0.25,
  });
  const crosswalk = new THREE.MeshStandardMaterial({
    map: makeCrosswalkTex(), alphaTest: 0.15, transparent: true, opacity: 0.90, roughness: 0.40,
    polygonOffset: true, polygonOffsetFactor: -2,
  });

  // High-res 512px photorealistic Southern Kuban meadow/park turf + bump relief (eliminates blocky 20cm pixels!)
  const grassPack = (() => {
    const s = 512;
    const c = document.createElement('canvas'); c.width = s; c.height = s;
    const ctx = c.getContext('2d');
    const b = document.createElement('canvas'); b.width = s; b.height = s;
    const bctx = b.getContext('2d');
    ctx.fillStyle = '#3f5f30'; ctx.fillRect(0, 0, s, s);
    bctx.fillStyle = 'rgb(118,118,118)'; bctx.fillRect(0, 0, s, s);
    const rand = seededRand(6123);
    // Soft organic sun-dappled turf patches (clover, warm olive grass, shaded emerald)
    for (let i = 0; i < 420; i++) {
      const gx = rand() * s, gy = rand() * s, rad = 10 + rand() * 32;
      const g = ctx.createRadialGradient(gx, gy, 1, gx, gy, rad);
      const warm = rand() > 0.45;
      g.addColorStop(0, warm ? 'rgba(92,122,56,0.22)' : 'rgba(38,68,30,0.24)');
      g.addColorStop(1, 'rgba(60,92,46,0.0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(gx, gy, rad, 0, Math.PI * 2); ctx.fill();
    }
    // Fine 1-2px grass blades & natural clover speckles
    const pal = ['#2f5025', '#3d612e', '#4d7337', '#5a803f', '#345529', '#678646', '#4a6432'];
    for (let i = 0; i < 24000; i++) {
      const x = rand() * s, y = rand() * s;
      ctx.fillStyle = pal[Math.floor(rand() * pal.length)];
      ctx.fillRect(x, y, 1.1 + rand() * 0.9, 3 + rand() * 5);
      const bv = Math.round(92 + rand() * 98);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(x, y, 1.3, 4);
    }
    const mkT = (cv, srgb) => {
      const t = new THREE.CanvasTexture(cv);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(3.5, 3.5);
      t.anisotropy = 16;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    return { map: mkT(c, true), bumpMap: mkT(b, false) };
  })();

  const parkingTex = (() => {
    const s = 256, c = document.createElement('canvas'); c.width = s; c.height = s;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#404650'; ctx.fillRect(0, 0, s, s);
    const rand = seededRand(3319);
    for (let i = 0; i < 900; i++) {
      const v = Math.round(52 + rand() * 34);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
      ctx.fillRect(rand() * s, rand() * s, 2 + rand() * 3, 2 + rand() * 3);
    }
    ctx.fillStyle = 'rgba(232,236,242,0.55)';
    for (let x = 0; x < s; x += 64) ctx.fillRect(x, 12, 4, s - 24);
    ctx.fillRect(0, s * 0.5 - 2, s, 4);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  })();

  const grass = new THREE.MeshStandardMaterial({
    map: grassPack.map, bumpMap: grassPack.bumpMap, bumpScale: 0.16, roughness: 0.94, envMapIntensity: 0.14,
    polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 4,
  });
  const parking = new THREE.MeshStandardMaterial({ map: parkingTex, roughness: 0.80 });
  const water = new THREE.MeshStandardMaterial({ color: 0x184260, roughness: 0.30, metalness: 0.16, envMapIntensity: 0.30 });

  const barkTex = new THREE.TextureLoader().load('../park/bark-relief.webp');
  barkTex.wrapS = barkTex.wrapT = THREE.RepeatWrapping;
  const treeTrunk = new THREE.MeshStandardMaterial({
    color: 0x423225, bumpMap: barkTex, bumpScale: 0.16, roughness: 0.94, envMapIntensity: 0.12,
  });
  const treeLeaf = new THREE.MeshStandardMaterial({
    map: makeBranchFrondTex(),
    alphaTest: 0.32,
    side: THREE.DoubleSide,
    roughness: 0.82,
    metalness: 0.02,
    envMapIntensity: 0.18,
  });
  const lampPole = new THREE.MeshStandardMaterial({ color: 0x242a32, roughness: 0.44, metalness: 0.68 });
  const lampBulb = new THREE.MeshBasicMaterial({ color: 0xffe0a0 });

  // Textured distant-horizon skyline facade so even 1-2.5km LOD2 towers always have realistic windows!
  const lod2Tex = (() => {
    const s = 256, c = document.createElement('canvas'); c.width = s; c.height = s;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#c4c9d0'; ctx.fillRect(0, 0, s, s);
    for (let r = 0; r < 8; r++) {
      const y = r * 32;
      ctx.fillStyle = 'rgba(20,26,34,0.12)'; ctx.fillRect(0, y, s, 3);
      for (let col = 0; col < 6; col++) {
        const x = col * 42 + 7;
        ctx.fillStyle = ((r + col) % 5 === 0) ? '#46607a' : '#2b3d52';
        ctx.fillRect(x, y + 6, 28, 20);
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2, 2);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();

  const lod2Skyline = new THREE.MeshStandardMaterial({
    map: lod2Tex, color: 0xc2c8d0, roughness: 0.84, metalness: 0.08, envMapIntensity: 0.22,
  });

  let lastTimeMode = 'sunset';
  let lastWeather = 'clear';

  // Organic GTA 6 Rain Puddle Roughness Map (mirror-smooth puddle pools inside damp gritty asphalt!)
  const wetPuddleRoughTex = (() => {
    const s = 512;
    const c = document.createElement('canvas'); c.width = s; c.height = s;
    const ctx = c.getContext('2d');
    const rand = seededRand(8821);
    ctx.fillStyle = 'rgb(198,198,198)';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 4200; i++) {
      const v = Math.round(168 + rand() * 58);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(rand() * s, rand() * s, 2 + rand() * 4, 2 + rand() * 4);
    }
    // 26 organic rainwater puddles with soft feathered damp rims and mirror-smooth centers (roughness ~0.07)
    for (let i = 0; i < 26; i++) {
      const px = rand() * s, py = rand() * s;
      const rx = 24 + rand() * 68, ry = 18 + rand() * 54;
      for (const ox of [-s, 0, s]) {
        for (const oy of [-s, 0, s]) {
          ctx.save();
          ctx.translate(px + ox, py + oy);
          ctx.scale(1, ry / rx);
          const g = ctx.createRadialGradient(0, 0, rx * 0.12, 0, 0, rx);
          g.addColorStop(0.0, 'rgba(16,16,16,0.96)');
          g.addColorStop(0.58, 'rgba(32,32,32,0.88)');
          g.addColorStop(0.84, 'rgba(128,128,128,0.45)');
          g.addColorStop(1.0, 'rgba(198,198,198,0.0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 16;
    return t;
  })();

  function applySurfaceConditions() {
    const mode = lastTimeMode;
    const wet = lastWeather === 'rain' || lastWeather === 'storm';
    const storm = lastWeather === 'storm';
    if (wet) {
      roadMajor.roughnessMap = wetPuddleRoughTex;
      roadMinor.roughnessMap = wetPuddleRoughTex;
      roadMajor.roughness = mode === 'night' ? 0.68 : 0.62;
      roadMajor.metalness = 0.14;
      roadMajor.color.setHex(mode === 'night' ? 0x1a2230 : (storm ? 0x4c5868 : 0x5c6878));
      roadMajor.envMapIntensity = mode === 'night' ? 0.34 : 0.85;
      roadMinor.roughness = mode === 'night' ? 0.72 : 0.68;
      roadMinor.metalness = 0.12;
      roadMinor.color.setHex(mode === 'night' ? 0x18202c : 0x566272);
      roadMinor.envMapIntensity = mode === 'night' ? 0.28 : 0.68;
      roadMajor.needsUpdate = true;
      roadMinor.needsUpdate = true;
      walk.roughness = 0.36;
      walk.color.setHex(mode === 'night' ? 0x343b46 : 0x909ca8);
    } else {
      roadMajor.roughnessMap = asphaltPack.roughnessMap;
      roadMinor.roughnessMap = asphaltPack.roughnessMap;
      roadMajor.roughness = mode === 'night' ? 0.72 : 0.74;
      roadMajor.metalness = 0.05;
      roadMajor.color.setHex(mode === 'night' ? 0x1e242e : 0xffffff);
      roadMajor.envMapIntensity = mode === 'night' ? 0.08 : 0.22;
      roadMinor.roughness = mode === 'night' ? 0.76 : 0.82;
      roadMinor.metalness = 0.04;
      roadMinor.color.setHex(mode === 'night' ? 0x1c222c : 0xffffff);
      roadMinor.envMapIntensity = mode === 'night' ? 0.07 : 0.18;
      roadMajor.needsUpdate = true;
      roadMinor.needsUpdate = true;
      walk.roughness = 0.74;
      walk.color.setHex(mode === 'night' ? 0x5a606a : 0xffffff);
    }
  }

  function setTimeMode(mode) {
    lastTimeMode = mode;
    const emVal = mode === 'day' ? 0.04 : mode === 'sunset' ? 0.42 : 0.86;
    skyCrown.emissiveIntensity = mode === 'day' ? 0.06 : mode === 'sunset' ? 0.58 : 1.05;
    for (const style of ARCH_STYLES) {
      walls[style].emissiveIntensity = style === 'utility' ? emVal * 0.2 : emVal;
      walls[style].envMapIntensity = mode === 'night'
        ? (style === 'mall' ? 0.48 : 0.08)
        : (style === 'mall' ? 0.56 : style === 'modern' ? 0.34 : 0.22);
      walls[style].color.setHex(mode === 'night' ? 0x626c7e : 0xffffff);
    }
    trim.color.setHex(mode === 'night' ? 0x525864 : 0xdad2c4);
    plinth.color.setHex(mode === 'night' ? 0x363a42 : 0x5c5b58);
    detailLight.color.setHex(mode === 'night' ? 0x5c626e : 0xd8d5ce);
    roofPitched.color.setHex(mode === 'night' ? 0x586070 : 0xffffff);
    applySurfaceConditions();
    curb.color.setHex(mode === 'night' ? 0x5e646e : 0xd2d0ca);
    lampBulb.color.setHex(mode === 'day' ? 0xc8ccd0 : 0xffe098);
    lod2Skyline.color.setHex(mode === 'day' ? 0xb4bcc8 : mode === 'sunset' ? 0x8a7678 : 0x1e2838);
  }

  function setWeather(weather) {
    lastWeather = weather || 'clear';
    applySurfaceConditions();
  }

  return {
    walls,
    roofFlat,
    roofPitched,
    trim,
    plinth,
    detailDark,
    detailLight,
    balconyGlass,
    balconySiding,
    skyCrown,
    roadMajor,
    roadMinor,
    walk,
    curb,
    marking,
    solidMarking,
    crosswalk,
    grass,
    parking,
    water,
    treeTrunk,
    treeLeaf,
    lampPole,
    lampBulb,
    lod2Skyline,
    setTimeMode,
    setWeather,
  };
}
