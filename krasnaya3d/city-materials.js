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
  private:    { bg: '#dfd0b4', trim: '#f2e8d4', cols: 3, rows: 2, lit: 0.48, band: '#8d5b42', rough: 0.86, tileW: 9.0,  tileH: 6.4 },
  historic:   { bg: '#9e4e3c', trim: '#efe6d6', cols: 4, rows: 3, lit: 0.52, band: '#e8dcc8', rough: 0.82, tileW: 11.2, tileH: 10.2 },
  stalinist:  { bg: '#d4be98', trim: '#f2ead8', cols: 4, rows: 4, lit: 0.46, band: '#ebe0ca', rough: 0.80, tileW: 12.8, tileH: 14.0 },
  khrushchev: { bg: '#b4876c', trim: '#dfd6c8', cols: 4, rows: 4, lit: 0.42, band: '#9b7159', rough: 0.85, tileW: 11.5, tileH: 12.2 },
  panel:      { bg: '#9ca2aa', trim: '#bfc5cc', cols: 4, rows: 4, lit: 0.38, band: '#79808a', rough: 0.86, tileW: 12.0, tileH: 12.0 },
  modern:     { bg: '#d8d5ce', trim: '#4b5563', cols: 5, rows: 4, lit: 0.50, band: '#576170', rough: 0.56, tileW: 14.5, tileH: 12.4 },
  mall:       { bg: '#1e2f42', trim: '#6e88a4', cols: 6, rows: 4, lit: 0.68, band: '#2e4660', rough: 0.24, tileW: 15.0, tileH: 14.0 },
  utility:    { bg: '#7e7d78', trim: '#585854', cols: 3, rows: 2, lit: 0.14, band: '#63625e', rough: 0.90, tileW: 10.0, tileH: 6.5 },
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
  const w = 512, h = 512;
  const col = document.createElement('canvas'); col.width = w; col.height = h;
  const ctx = col.getContext('2d');
  const em = document.createElement('canvas'); em.width = w; em.height = h;
  const ectx = em.getContext('2d');

  const rand = seededRand(seed);

  // Base wall color + subtle plaster/brick noise
  ctx.fillStyle = cfg.bg;
  ctx.fillRect(0, 0, w, h);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, w, h);

  // Masonry / brick / panel texture detail
  if (style === 'historic' || style === 'khrushchev') {
    for (let y = 0; y < h; y += 12) {
      const off = (y / 12) % 2 ? 12 : 0;
      for (let x = -12; x < w; x += 26) {
        const d = Math.round((rand() - 0.5) * 20);
        ctx.fillStyle = d > 0 ? `rgba(255,245,230,${(d / 280).toFixed(3)})` : `rgba(30,18,12,${(-d / 240).toFixed(3)})`;
        ctx.fillRect(x + off, y, 24, 10);
      }
    }
  } else if (style === 'panel' || style === 'modern') {
    ctx.strokeStyle = style === 'modern' ? 'rgba(38,44,54,0.22)' : 'rgba(28,32,38,0.28)';
    ctx.lineWidth = 2;
    for (let y = 0; y < h; y += h / cfg.rows) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    for (let x = 0; x < w; x += w / cfg.cols) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
  } else {
    // Subtle plaster grain
    for (let i = 0; i < 650; i++) {
      const gx = rand() * w, gy = rand() * h, gw = 4 + rand() * 14, gh = 4 + rand() * 14;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,250,240,0.045)' : 'rgba(30,24,18,0.05)';
      ctx.fillRect(gx, gy, gw, gh);
    }
  }

  const cols = cfg.cols, rows = cfg.rows;
  const cw = w / cols, rh = h / rows;

  // Horizontal cornice / floor belt (skip row 0 top 2px to avoid wrap seam)
  for (let r = 0; r < rows; r++) {
    const y0 = r * rh;

    if (r > 0) {
      ctx.fillStyle = cfg.band;
      ctx.fillRect(0, y0, w, style === 'stalinist' || style === 'historic' ? 6 : 4);
      ctx.fillStyle = 'rgba(15,12,10,0.16)';
      ctx.fillRect(0, y0 + (style === 'stalinist' ? 6 : 4), w, 2);
    }

    // Modern Krasnodar ЖК: alternating horizontal accent band every 2nd floor
    if (style === 'modern' && r % 2 === 1) {
      ctx.fillStyle = 'rgba(58, 66, 78, 0.28)';
      ctx.fillRect(0, y0 + 5, w, rh - 5);
    }

    for (let c = 0; c < cols; c++) {
      const x0 = c * cw;
      if (style === 'utility') {
        if (r === rows - 1 && c === 1) {
          // Garage / service roll door
          ctx.fillStyle = '#4e5256';
          ctx.fillRect(x0 + 18, y0 + 28, cw - 36, rh - 34);
          ctx.fillStyle = 'rgba(0,0,0,0.22)';
          for (let ly = y0 + 40; ly < y0 + rh - 8; ly += 14) ctx.fillRect(x0 + 20, ly, cw - 40, 3);
        } else if (rand() < 0.45) {
          ctx.fillStyle = '#242b33';
          ctx.fillRect(x0 + 36, y0 + 40, cw - 72, rh * 0.36);
        }
        continue;
      }

      const isShopRow = (style === 'historic' || style === 'stalinist' || style === 'mall') && r === rows - 1;
      const px = isShopRow ? 8 : style === 'mall' ? 5 : style === 'modern' ? 10 : style === 'private' ? 28 : 19;
      const py = isShopRow ? 10 : style === 'mall' ? 8 : style === 'modern' ? 12 : style === 'private' ? 32 : 20;
      const ww = cw - px * 2;
      const wh = rh - py * 2;

      // Window surround / architectural frame
      if (style === 'historic' || style === 'stalinist' || style === 'private') {
        ctx.fillStyle = cfg.trim;
        ctx.fillRect(x0 + px - 6, y0 + py - 7, ww + 12, wh + 13);
        ctx.fillStyle = 'rgba(28,20,14,0.26)';
        ctx.fillRect(x0 + px - 6, y0 + py - 10, ww + 12, 3);
        // Kuban private house shutters
        if (style === 'private') {
          ctx.fillStyle = (c + r) % 2 === 0 ? '#3d5e48' : '#5e4634';
          ctx.fillRect(x0 + px - 16, y0 + py - 2, 11, wh + 4);
          ctx.fillRect(x0 + px + ww + 5, y0 + py - 2, 11, wh + 4);
        }
      } else {
        ctx.fillStyle = 'rgba(18,22,28,0.34)';
        ctx.fillRect(x0 + px - 3, y0 + py - 3, ww + 6, wh + 6);
      }

      // Interior room illumination (parallax-friendly vertical ceiling-to-floor gradient!)
      const lit = rand() < (isShopRow ? 0.85 : cfg.lit);
      if (lit) {
        const tone = rand();
        const cg = ctx.createLinearGradient(0, y0 + py, 0, y0 + py + wh);
        const eg = ectx.createLinearGradient(0, y0 + py, 0, y0 + py + wh);
        if (isShopRow) {
          cg.addColorStop(0, '#fff0ce'); cg.addColorStop(0.55, '#e8ae5e'); cg.addColorStop(1, '#7c5228');
          eg.addColorStop(0, '#ffe4ae'); eg.addColorStop(0.65, '#d88e34'); eg.addColorStop(1, '#583414');
        } else if (style === 'mall') {
          cg.addColorStop(0, '#d2e4fa'); cg.addColorStop(1, '#5478a4');
          eg.addColorStop(0, '#b8d4f4'); eg.addColorStop(1, '#446894');
        } else if (tone > 0.82) {
          cg.addColorStop(0, '#96bef4'); cg.addColorStop(1, '#365486');
          eg.addColorStop(0, '#88b4f0'); eg.addColorStop(1, '#2c4878');
        } else if (tone > 0.38) {
          cg.addColorStop(0, '#ffd488'); cg.addColorStop(0.6, '#c6782e'); cg.addColorStop(1, '#4a2b14');
          eg.addColorStop(0, '#ffc870'); eg.addColorStop(0.6, '#b8641e'); eg.addColorStop(1, '#381e0c');
        } else {
          cg.addColorStop(0, '#a87a44'); cg.addColorStop(1, '#3c2514');
          eg.addColorStop(0, '#96642e'); eg.addColorStop(1, '#2c180a');
        }
        ctx.fillStyle = cg;
        ctx.fillRect(x0 + px, y0 + py, ww, wh);
        ectx.fillStyle = eg;
        ectx.fillRect(x0 + px, y0 + py, ww, wh);

        // Interior depth cue: ceiling band + curtains / furniture silhouette
        ctx.fillStyle = 'rgba(20,16,14,0.22)';
        ctx.fillRect(x0 + px, y0 + py + wh * 0.72, ww, wh * 0.28);
        if (!isShopRow && style !== 'mall' && rand() < 0.58) {
          const curt = ww * (0.16 + rand() * 0.14);
          ctx.fillStyle = 'rgba(24,18,16,0.42)';
          ectx.fillStyle = 'rgba(0,0,0,0.52)';
          ctx.fillRect(x0 + px, y0 + py, curt, wh);
          ectx.fillRect(x0 + px, y0 + py, curt, wh);
          ctx.fillRect(x0 + px + ww - curt, y0 + py, curt, wh);
          ectx.fillRect(x0 + px + ww - curt, y0 + py, curt, wh);
        }
      } else {
        // Reflective daytime/nighttime unlit glass with subtle sky reflection gradient
        const dg = ctx.createLinearGradient(0, y0 + py, 0, y0 + py + wh);
        dg.addColorStop(0, style === 'modern' || style === 'mall' ? '#243a54' : '#1b2b3e');
        dg.addColorStop(0.5, '#131f2e');
        dg.addColorStop(1, '#26384c');
        ctx.fillStyle = dg;
        ctx.fillRect(x0 + px, y0 + py, ww, wh);
      }

      // Crisp window mullions / transoms
      ctx.fillStyle = style === 'modern' || style === 'mall' ? '#2c3644' : style === 'private' ? '#f0e8dc' : '#2c2622';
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

  return { map, emMap, cfg };
}

/**
 * Inject subtle tangent-space parallax interior offset into emissive window samples
 * so lit rooms & storefronts shift with camera angle like true 3D recessed interiors.
 */
function attachParallaxWindowShader(mat) {
  mat.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vParallaxWorldPos;
        varying vec3 vParallaxWorldNorm;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vParallaxWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vParallaxWorldNorm = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vParallaxWorldPos;
        varying vec3 vParallaxWorldNorm;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#ifdef USE_EMISSIVEMAP
          vec3 pView = normalize(cameraPosition - vParallaxWorldPos);
          vec3 pNorm = normalize(vParallaxWorldNorm);
          vec3 pTang = normalize(vec3(-pNorm.z, 0.0, pNorm.x) + vec3(0.0001, 0.0, 0.0));
          vec2 pShift = vec2(dot(pView, pTang), pView.y) * 0.018;
          vec4 emBase = texture2D(emissiveMap, vEmissiveMapUv);
          vec4 emDeep = texture2D(emissiveMap, vEmissiveMapUv + pShift);
          float winMask = step(0.04, emBase.r + emBase.g + emBase.b);
          vec3 roomCol = mix(emBase.rgb, emDeep.rgb * 1.12, winMask * 0.65);
          totalEmissiveRadiance *= roomCol;
        #endif`
      );
  };
}

function makePitchedRoofTex() {
  const s = 256;
  const c = document.createElement('canvas'); c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  // Classic Kuban terracotta metal tile roof
  ctx.fillStyle = '#7e3c2c';
  ctx.fillRect(0, 0, s, s);
  for (let y = 0; y < s; y += 16) {
    ctx.fillStyle = 'rgba(20,10,8,0.24)';
    ctx.fillRect(0, y, s, 3);
    ctx.fillStyle = 'rgba(255,210,180,0.08)';
    ctx.fillRect(0, y + 3, s, 2);
  }
  for (let x = 0; x < s; x += 24) {
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(x, 0, 3, s);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeLeafCanopyTex() {
  const s = 128;
  const c = document.createElement('canvas'); c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, s, s);
  const rand = seededRand(8123);
  const pal = ['#1f4624', '#2a5a2f', '#356b34', '#18381d', '#3f763a'];
  for (let i = 0; i < 110; i++) {
    const a = rand() * Math.PI * 2;
    const rad = Math.sqrt(rand()) * 52;
    ctx.save();
    ctx.translate(s * 0.5 + Math.cos(a) * rad, s * 0.5 + Math.sin(a) * rad);
    ctx.rotate(rand() * Math.PI * 2);
    ctx.fillStyle = pal[Math.floor(rand() * pal.length)];
    ctx.beginPath();
    ctx.ellipse(0, 0, 7 + rand() * 6, 4 + rand() * 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCityMaterials(wallPBR, asphPBR, pavePBR) {
  const walls = {};
  ARCH_STYLES.forEach((style, idx) => {
    const { map, emMap, cfg } = makeStyleAtlas(style, 1007 + idx * 7919);
    const mat = new THREE.MeshStandardMaterial({
      map,
      roughness: cfg.rough,
      metalness: style === 'mall' ? 0.36 : style === 'modern' ? 0.14 : 0.04,
      emissiveMap: emMap,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.55,
      envMapIntensity: style === 'mall' ? 0.65 : 0.22,
    });
    walls[style] = mat;
  });

  const roofFlat = new THREE.MeshStandardMaterial({
    color: 0x3b3e44, roughness: 0.90, metalness: 0.04, envMapIntensity: 0.18,
  });
  const roofPitched = new THREE.MeshStandardMaterial({
    map: makePitchedRoofTex(), roughness: 0.68, metalness: 0.16, envMapIntensity: 0.30,
  });
  const trim = new THREE.MeshStandardMaterial({
    color: 0xd8cfc0, roughness: 0.74, metalness: 0.06, envMapIntensity: 0.22,
  });

  const roadMajor = new THREE.MeshStandardMaterial({
    map: asphPBR?.map || null,
    normalMap: asphPBR?.normalMap || null,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: asphPBR?.roughnessMap || null,
    roughness: 0.58,
    metalness: 0.10,
    color: 0x3c434e,
  });
  const roadMinor = new THREE.MeshStandardMaterial({
    map: asphPBR?.map || null,
    roughness: 0.78,
    metalness: 0.05,
    color: 0x4b515a,
  });
  const walk = new THREE.MeshStandardMaterial({
    map: pavePBR?.map || null,
    normalMap: pavePBR?.normalMap || null,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.74,
    metalness: 0.04,
    color: 0x908a82,
  });
  const curb = new THREE.MeshStandardMaterial({ color: 0x807c76, roughness: 0.78 });
  const marking = new THREE.MeshStandardMaterial({
    color: 0xe6eaf0, roughness: 0.48, transparent: true, opacity: 0.82,
  });

  const grass = new THREE.MeshStandardMaterial({ color: 0x3d5c32, roughness: 0.92, envMapIntensity: 0.15 });
  const parking = new THREE.MeshStandardMaterial({ color: 0x444b54, roughness: 0.82 });
  const water = new THREE.MeshStandardMaterial({ color: 0x184260, roughness: 0.18, metalness: 0.22, envMapIntensity: 0.65 });

  const treeTrunk = new THREE.MeshStandardMaterial({ color: 0x453528, roughness: 0.94, envMapIntensity: 0.12 });
  const treeLeaf = new THREE.MeshStandardMaterial({
    map: makeLeafCanopyTex(),
    alphaTest: 0.34,
    side: THREE.DoubleSide,
    roughness: 0.84,
    metalness: 0.02,
    envMapIntensity: 0.18,
  });
  const lampPole = new THREE.MeshStandardMaterial({ color: 0x262c34, roughness: 0.46, metalness: 0.64 });
  const lampBulb = new THREE.MeshBasicMaterial({ color: 0xffe0a0 });

  const lod2Skyline = new THREE.MeshStandardMaterial({
    color: 0x8e95a0, roughness: 0.88, metalness: 0.05, envMapIntensity: 0.20,
  });

  function setTimeMode(mode) {
    const emVal = mode === 'day' ? 0.04 : mode === 'sunset' ? 0.42 : 0.86;
    for (const style of ARCH_STYLES) {
      walls[style].emissiveIntensity = style === 'utility' ? emVal * 0.2 : emVal;
      walls[style].envMapIntensity = mode === 'night'
        ? (style === 'mall' ? 0.48 : 0.07)
        : (style === 'mall' ? 0.50 : 0.18);
      // Darken raw plaster/brick albedo slightly at night so lit windows & neon signs pop with real city contrast
      walls[style].color.setHex(mode === 'night' ? 0x626c7e : 0xffffff);
    }
    trim.color.setHex(mode === 'night' ? 0x525864 : 0xd8cfc0);
    roofPitched.color.setHex(mode === 'night' ? 0x586070 : 0xffffff);
    roadMajor.roughness = mode === 'night' ? 0.26 : 0.62;
    lampBulb.color.setHex(mode === 'day' ? 0xc8ccd0 : 0xffe098);
    lod2Skyline.color.setHex(mode === 'day' ? 0xb4bcc8 : mode === 'sunset' ? 0x8a7678 : 0x1e2838);
  }

  return {
    walls,
    roofFlat,
    roofPitched,
    trim,
    roadMajor,
    roadMinor,
    walk,
    curb,
    marking,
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
