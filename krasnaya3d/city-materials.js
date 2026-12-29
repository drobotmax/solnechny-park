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
  // Neutral bright base tones for vertex-colored per-building Krasnodar residential diversity!
  private:    { bg: '#e8e0d2', trim: '#f6f0e4', cols: 3, rows: 2, lit: 0.45, band: '#b8a48c', wallRough: 222, tileW: 9.8,  tileH: 6.6 },
  historic:   { bg: '#d4b4a2', trim: '#f2eadc', cols: 4, rows: 3, lit: 0.50, band: '#e6dac6', wallRough: 218, tileW: 11.4, tileH: 10.4 },
  stalinist:  { bg: '#e2d4ba', trim: '#f5eee0', cols: 4, rows: 4, lit: 0.46, band: '#ede2ce', wallRough: 214, tileW: 12.8, tileH: 14.0 },
  khrushchev: { bg: '#d8ccc0', trim: '#ece6dc', cols: 4, rows: 4, lit: 0.42, band: '#bdb2a6', wallRough: 228, tileW: 11.6, tileH: 11.8 },
  panel:      { bg: '#d4d8de', trim: '#e4e8ee', cols: 4, rows: 4, lit: 0.38, band: '#a8b0ba', wallRough: 228, tileW: 12.2, tileH: 12.0 },
  modern:     { bg: '#e4e2dc', trim: '#4b5563', cols: 5, rows: 4, lit: 0.48, band: '#6c7582', wallRough: 168, tileW: 14.8, tileH: 12.6 },
  mall:       { bg: '#1e2f42', trim: '#6e88a4', cols: 6, rows: 4, lit: 0.68, band: '#2e4660', wallRough: 82,  tileW: 15.0, tileH: 14.0 },
  utility:    { bg: '#86857f', trim: '#585854', cols: 3, rows: 2, lit: 0.14, band: '#686762', wallRough: 236, tileW: 10.0, tileH: 6.5 },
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

  // Masonry / brick / panel relief in BOTH diffuse & bump/roughness maps
  if (style === 'historic' || style === 'khrushchev') {
    bctx.fillStyle = 'rgb(108,108,108)';
    bctx.fillRect(0, 0, W, H);
    // Faint mortar lines + individual brick shade variation (silicate / clay brick Cheryomushki masonry)
    for (let y = 0; y < H; y += 8) {
      const off = ((y / 8) % 2) ? 10 : 0;
      for (let x = -10; x < W; x += 20) {
        const d = Math.round((rand() - 0.5) * 28);
        ctx.fillStyle = d > 0 ? `rgba(255,248,238,${(d / 210).toFixed(3)})` : `rgba(24,18,14,${(-d / 185).toFixed(3)})`;
        ctx.fillRect(x + off, y, 18.5, 6.8);
        const bh = 162 + Math.round((rand() - 0.5) * 22);
        bctx.fillStyle = `rgb(${bh},${bh},${bh})`;
        bctx.fillRect(x + off + 0.6, y + 0.6, 17.8, 6.0);
      }
    }
    // Subtle vertical weathering stains under cornices/sills
    for (let i = 0; i < 40; i++) {
      const sx = rand() * W, sy = rand() * H;
      ctx.fillStyle = 'rgba(26,22,18,0.035)';
      ctx.fillRect(sx, sy, 4 + rand() * 14, 16 + rand() * 44);
    }
  } else if (style === 'panel' || style === 'modern') {
    // Realistic Soviet precast panel seams (vertical + horizontal caulked joints) or ventilated facade cassette grid
    const subX = style === 'modern' ? W / (cfg.cols * 2) : W / cfg.cols;
    const subY = style === 'modern' ? H / (cfg.rows * 3) : H / cfg.rows;
    ctx.strokeStyle = style === 'modern' ? 'rgba(30,36,46,0.22)' : 'rgba(24,28,34,0.44)';
    ctx.lineWidth = style === 'modern' ? 1.5 : 3.2;
    bctx.strokeStyle = 'rgb(64,64,64)';
    bctx.lineWidth = style === 'modern' ? 2.0 : 4.2;
    for (let y = 0; y < H; y += subY) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      bctx.beginPath(); bctx.moveTo(0, y); bctx.lineTo(W, y); bctx.stroke();
    }
    for (let x = 0; x < W; x += subX) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
      bctx.beginPath(); bctx.moveTo(x, 0); bctx.lineTo(x, H); bctx.stroke();
    }
    // Subtle precast concrete aggregate / ceramic tile grain
    for (let i = 0; i < 520; i++) {
      const gx = rand() * W, gy = rand() * H, gw = 3 + rand() * 12, gh = 3 + rand() * 9;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(18,22,28,0.05)';
      ctx.fillRect(gx, gy, gw, gh);
    }
  } else {
    // Subtle Kuban plaster / stucco grain + bump noise
    for (let i = 0; i < 820; i++) {
      const gx = rand() * W, gy = rand() * H, gw = 3 + rand() * 14, gh = 3 + rand() * 14;
      const hi = rand() > 0.5;
      ctx.fillStyle = hi ? 'rgba(255,250,240,0.05)' : 'rgba(28,22,16,0.055)';
      ctx.fillRect(gx, gy, gw, gh);
      bctx.fillStyle = hi ? 'rgb(172,172,172)' : 'rgb(142,142,142)';
      bctx.fillRect(gx, gy, gw * 0.7, gh * 0.7);
    }
  }

  const cols = cfg.cols, rows = cfg.rows;
  const cw = W / cols, rh = H / rows;

  for (let r = 0; r < rows; r++) {
    const y0 = r * rh;

    // Horizontal cornice / floor belt + contact shadow + raised bump
    if (r > 0) {
      const bh = (style === 'stalinist' || style === 'historic') ? 8 : style === 'khrushchev' ? 4 : 5;
      ctx.fillStyle = cfg.band;
      ctx.fillRect(0, y0, W, bh);
      const ao = ctx.createLinearGradient(0, y0 + bh, 0, y0 + bh + 11);
      ao.addColorStop(0, 'rgba(12,10,8,0.26)');
      ao.addColorStop(1, 'rgba(12,10,8,0.0)');
      ctx.fillStyle = ao;
      ctx.fillRect(0, y0 + bh, W, 11);
      bctx.fillStyle = 'rgb(228,228,228)';
      bctx.fillRect(0, y0, W, bh);
    }

    // Rusticated stone base on ground row of stalinist/historic buildings
    if ((style === 'stalinist' || style === 'historic') && r === rows - 1) {
      ctx.fillStyle = 'rgba(20,16,12,0.12)';
      ctx.fillRect(0, y0, W, rh);
      for (let ry = y0 + 14; ry < y0 + rh; ry += 16) {
        ctx.fillStyle = 'rgba(18,14,10,0.16)';
        ctx.fillRect(0, ry, W, 2);
        bctx.fillStyle = 'rgb(110,110,110)';
        bctx.fillRect(0, ry, W, 2);
      }
    }

    // Modern Krasnodar ЖК: alternating architectural facade bands (cream + slate/terracotta accent)
    if (style === 'modern' && r % 2 === 1) {
      ctx.fillStyle = 'rgba(56, 66, 78, 0.28)';
      ctx.fillRect(0, y0 + 4, W, rh - 4);
      rctx.fillStyle = 'rgb(142,142,142)';
      rctx.fillRect(0, y0 + 4, W, rh - 4);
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

      // Authentic Krasnodar window proportions (proper brick/concrete wall piers — NOT oversized cartoon holes!)
      const isShopRow = (style === 'historic' || style === 'stalinist' || style === 'mall') && r === rows - 1;
      const px = isShopRow ? 10 : style === 'mall' ? 6 : style === 'modern' ? 14 : style === 'private' ? 42 : style === 'khrushchev' ? 24 : 22;
      const py = isShopRow ? 12 : style === 'mall' ? 9 : style === 'modern' ? 16 : style === 'private' ? 44 : style === 'khrushchev' ? 24 : 22;
      const ww = cw - px * 2;
      const wh = rh - py * 2;

      // Window surround / architectural pediment / stone lintel & projecting sill
      if (style === 'historic' || style === 'stalinist' || style === 'private') {
        ctx.fillStyle = cfg.trim;
        ctx.fillRect(x0 + px - 7, y0 + py - 8, ww + 14, wh + 14);
        bctx.fillStyle = 'rgb(228,228,228)';
        bctx.fillRect(x0 + px - 7, y0 + py - 8, ww + 14, wh + 14);

        // Top lintel cornice + dark shadow beneath
        ctx.fillStyle = 'rgba(24,16,10,0.34)';
        ctx.fillRect(x0 + px - 9, y0 + py - 12, ww + 18, 4);
        bctx.fillStyle = 'rgb(250,250,250)';
        bctx.fillRect(x0 + px - 9, y0 + py - 10, ww + 18, 5);

        // Projecting window sill + under-sill shadow
        ctx.fillStyle = cfg.trim;
        ctx.fillRect(x0 + px - 9, y0 + py + wh + 3, ww + 18, 6);
        ctx.fillStyle = 'rgba(18,14,10,0.32)';
        ctx.fillRect(x0 + px - 8, y0 + py + wh + 9, ww + 16, 4);
        bctx.fillStyle = 'rgb(252,252,252)';
        bctx.fillRect(x0 + px - 9, y0 + py + wh + 3, ww + 18, 6);

        // Kuban private house painted wooden shutters
        if (style === 'private') {
          ctx.fillStyle = (c + r) % 2 === 0 ? '#365842' : '#5c4230';
          ctx.fillRect(x0 + px - 18, y0 + py - 2, 12, wh + 4);
          ctx.fillRect(x0 + px + ww + 6, y0 + py - 2, 12, wh + 4);
          bctx.fillStyle = 'rgb(212,212,212)';
          bctx.fillRect(x0 + px - 18, y0 + py - 2, 12, wh + 4);
          bctx.fillRect(x0 + px + ww + 6, y0 + py - 2, 12, wh + 4);
        }
      } else {
        // Deep concrete recess reveal + stone sill
        ctx.fillStyle = 'rgba(14,18,24,0.48)';
        ctx.fillRect(x0 + px - 4, y0 + py - 4, ww + 8, wh + 8);
        ctx.fillStyle = '#c8c4bc';
        ctx.fillRect(x0 + px - 4, y0 + py + wh + 1, ww + 8, 5);
        ctx.fillStyle = 'rgba(10,12,16,0.34)';
        ctx.fillRect(x0 + px - 3, y0 + py + wh + 6, ww + 6, 4);
        bctx.fillStyle = 'rgb(88,88,88)';
        bctx.fillRect(x0 + px - 4, y0 + py - 4, ww + 8, wh + 8);
        bctx.fillStyle = 'rgb(240,240,240)';
        bctx.fillRect(x0 + px - 4, y0 + py + wh + 1, ww + 8, 5);
      }

      // Recessed window pane in bump & glossy reflective glass in roughnessMap!
      bctx.fillStyle = 'rgb(22,22,22)';
      bctx.fillRect(x0 + px, y0 + py, ww, wh);
      const glassR = (style === 'mall' || style === 'modern') ? 22 : 34;
      rctx.fillStyle = `rgb(${glassR},${glassR},${glassR})`;
      rctx.fillRect(x0 + px, y0 + py, ww, wh);

      // Realistic daylight glass on diffuse map + warm interior glow on emissiveMap (so daytime windows are reflective glass, NOT yellow!)
      const lit = rand() < (isShopRow ? 0.85 : cfg.lit);
      const dg = ctx.createLinearGradient(x0 + px, y0 + py, x0 + px + ww, y0 + py + wh);
      if (isShopRow) {
        dg.addColorStop(0, '#3a4b5c'); dg.addColorStop(0.55, '#5c5246'); dg.addColorStop(1, '#262b32');
      } else if (style === 'mall' || style === 'modern') {
        dg.addColorStop(0, '#44688e'); dg.addColorStop(0.45, '#1e3248'); dg.addColorStop(0.60, '#345272'); dg.addColorStop(1, '#142232');
      } else {
        dg.addColorStop(0, '#2c4158'); dg.addColorStop(0.48, '#192736'); dg.addColorStop(0.58, '#2b3f54'); dg.addColorStop(1, '#141e2a');
      }
      ctx.fillStyle = dg;
      ctx.fillRect(x0 + px, y0 + py, ww, wh);

      // Subtle diagonal sky reflection sheen on glass
      ctx.fillStyle = 'rgba(210,232,255,0.14)';
      ctx.beginPath();
      ctx.moveTo(x0 + px + 3, y0 + py + wh * 0.42);
      ctx.lineTo(x0 + px + ww * 0.44, y0 + py + 2);
      ctx.lineTo(x0 + px + ww * 0.68, y0 + py + 2);
      ctx.lineTo(x0 + px + 3, y0 + py + wh * 0.64);
      ctx.closePath();
      ctx.fill();

      // Soft curtains / blinds behind glass visible even in daytime
      if (!isShopRow && style !== 'mall' && rand() < 0.65) {
        const curt = ww * (0.16 + rand() * 0.16);
        const cCol = rand() > 0.5 ? 'rgba(225,218,204,0.34)' : 'rgba(42,36,34,0.44)';
        ctx.fillStyle = cCol;
        ctx.fillRect(x0 + px, y0 + py, curt, wh);
        ctx.fillRect(x0 + px + ww - curt, y0 + py, curt, wh);
      }

      if (lit) {
        const tone = rand();
        const eg = ectx.createLinearGradient(0, y0 + py, 0, y0 + py + wh);
        if (isShopRow) {
          eg.addColorStop(0, '#ffe4ae'); eg.addColorStop(0.65, '#d88e34'); eg.addColorStop(1, '#583414');
        } else if (style === 'mall') {
          eg.addColorStop(0, '#b8d4f4'); eg.addColorStop(1, '#446894');
        } else if (tone > 0.82) {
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

      // Crisp white PVC / aluminum window perimeter frame + mullions (iconic Russian double-pane windows!)
      const frameCol = style === 'modern' || style === 'mall' ? '#2c3644' : '#f0ede6';
      ctx.strokeStyle = frameCol;
      ctx.lineWidth = 3.2;
      ctx.strokeRect(x0 + px + 1.5, y0 + py + 1.5, ww - 3, wh - 3);
      ectx.strokeStyle = '#000000';
      ectx.lineWidth = 3.2;
      ectx.strokeRect(x0 + px + 1.5, y0 + py + 1.5, ww - 3, wh - 3);
      ctx.fillStyle = frameCol;
      ectx.fillStyle = '#000000';
      rctx.fillStyle = 'rgb(190,190,190)';
      bctx.fillStyle = 'rgb(140,140,140)';
      if (style === 'mall') {
        ctx.fillRect(x0 + px, y0 + py + wh * 0.5 - 1, ww, 3);
        ectx.fillRect(x0 + px, y0 + py + wh * 0.5 - 1, ww, 3);
        rctx.fillRect(x0 + px, y0 + py + wh * 0.5 - 1, ww, 3);
        bctx.fillRect(x0 + px, y0 + py + wh * 0.5 - 1, ww, 3);
      } else {
        // Vertical mullion + upper transom (classic Russian форточка / tilt-turn PVC sash)
        ctx.fillRect(x0 + cw * 0.5 - 1.5, y0 + py, 3.2, wh);
        ectx.fillRect(x0 + cw * 0.5 - 1.5, y0 + py, 3.2, wh);
        rctx.fillRect(x0 + cw * 0.5 - 1.5, y0 + py, 3.2, wh);
        bctx.fillRect(x0 + cw * 0.5 - 1.5, y0 + py, 3.2, wh);

        ctx.fillRect(x0 + px, y0 + py + wh * 0.30, ww, 2.8);
        ectx.fillRect(x0 + px, y0 + py + wh * 0.30, ww, 2.8);
        rctx.fillRect(x0 + px, y0 + py + wh * 0.30, ww, 2.8);
        bctx.fillRect(x0 + px, y0 + py + wh * 0.30, ww, 2.8);

        // Occasional small window-sill flowerpot or blinds accent on residential windows
        if ((style === 'khrushchev' || style === 'panel' || style === 'private') && rand() < 0.28) {
          ctx.fillStyle = '#366832';
          ctx.fillRect(x0 + px + ww * 0.22, y0 + py + wh - 10, ww * 0.24, 7);
          ctx.fillStyle = '#9c4e32';
          ctx.fillRect(x0 + px + ww * 0.24, y0 + py + wh - 5, ww * 0.20, 4);
        }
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

  // Classic Kuban terracotta metal tile roof + matching bump relief
  ctx.fillStyle = '#823f2e';
  ctx.fillRect(0, 0, s, s);
  bctx.fillStyle = 'rgb(145,145,145)';
  bctx.fillRect(0, 0, s, s);

  for (let y = 0; y < s; y += 16) {
    ctx.fillStyle = 'rgba(18,8,6,0.32)';
    ctx.fillRect(0, y, s, 3);
    ctx.fillStyle = 'rgba(255,215,185,0.12)';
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

  // Authentic Russian PVC glazed balcony / stairwell window panel texture (3-pane white PVC frame + reflective glass)
  const balconyGlassTex = (() => {
    const w = 256, h = 128;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#54789c'); g.addColorStop(0.45, '#2b445e'); g.addColorStop(0.60, '#44688c'); g.addColorStop(1, '#1d2f42');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // Subtle curtains inside glazed loggia
    ctx.fillStyle = 'rgba(232,226,214,0.28)';
    ctx.fillRect(10, 8, 34, h - 16);
    ctx.fillRect(w - 44, 8, 34, h - 16);
    // Diagonal daylight sky sheen
    ctx.fillStyle = 'rgba(220,238,255,0.18)';
    ctx.beginPath(); ctx.moveTo(40, 0); ctx.lineTo(105, 0); ctx.lineTo(65, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill();
    // Crisp white PVC outer frame + 3 vertical mullions + top rail
    ctx.strokeStyle = '#f2efe8'; ctx.lineWidth = 8; ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = '#f2efe8';
    ctx.fillRect(w * 0.33 - 3, 0, 6, h);
    ctx.fillRect(w * 0.66 - 3, 0, 6, h);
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
    roughness: 0.62, metalness: 0.18, envMapIntensity: 0.30,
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

  const roadMajor = new THREE.MeshStandardMaterial({
    map: asphPBR?.map || null,
    normalMap: asphPBR?.normalMap || null,
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughnessMap: asphPBR?.roughnessMap || null,
    roughness: 0.78,
    metalness: 0.04,
    envMapIntensity: 0.24,
    color: 0x3b424d,
  });
  const roadMinor = new THREE.MeshStandardMaterial({
    map: asphPBR?.map || null,
    normalMap: asphPBR?.normalMap || null,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.80,
    metalness: 0.04,
    color: 0x525963,
  });
  const walk = new THREE.MeshStandardMaterial({
    map: pavePBR?.map || null,
    normalMap: pavePBR?.normalMap || null,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughness: 0.72,
    metalness: 0.04,
    color: 0x948e84,
  });
  const curb = new THREE.MeshStandardMaterial({
    color: 0x8c8880, normalMap: wallPBR?.normalMap || null, normalScale: new THREE.Vector2(0.4, 0.4),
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
  const crosswalk = new THREE.MeshStandardMaterial({
    map: makeCrosswalkTex(), alphaTest: 0.15, transparent: true, opacity: 0.90, roughness: 0.40,
    polygonOffset: true, polygonOffsetFactor: -2,
  });

  const grassTex = (() => {
    const s = 256, c = document.createElement('canvas'); c.width = s; c.height = s;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#3b5a30'; ctx.fillRect(0, 0, s, s);
    const rand = seededRand(6123);
    const pal = ['#2d4824', '#38582d', '#466836', '#50723c', '#2f4c28', '#5b7642'];
    for (let i = 0; i < 2400; i++) {
      ctx.fillStyle = pal[Math.floor(rand() * pal.length)];
      ctx.fillRect(rand() * s, rand() * s, 2 + rand() * 5, 2 + rand() * 5);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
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

  const grass = new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.94, envMapIntensity: 0.14 });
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

  function setTimeMode(mode) {
    const emVal = mode === 'day' ? 0.04 : mode === 'sunset' ? 0.42 : 0.86;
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
    roadMajor.roughness = mode === 'night' ? 0.28 : 0.74;
    lampBulb.color.setHex(mode === 'day' ? 0xc8ccd0 : 0xffe098);
    lod2Skyline.color.setHex(mode === 'day' ? 0xb4bcc8 : mode === 'sunset' ? 0x8a7678 : 0x1e2838);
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
  };
}
