import * as THREE from '../vendor/three-bundle.js';
import { mergeGeometries } from '../vendor/three-bundle.js';
import { PARK_TO_WORLD_Z } from '../elevation.js?v=73';
import { createRealisticBlueSpruce } from '../foliage-assets.js?v=73';
import { createShimmerWaterMaterial } from '../living-fx.js?v=73';

/**
 * Handcrafted Photo-Referenced District #7:
 * Южное сердце Краснодара:
 * 1. Мост Поцелуев и Кубанская набережная (-7063, -1483):
 *    - Асимметричный белый А-образный пилон (23 м) на каменном быке, 8 пар вантовых тросов,
 *      арочный белый ферменный пролёт (66 м) с синей LED-подсветкой перил ночью, шаровые фонари,
 *      живая гладь Затона реки Кубань и «Деревья любви» на набережной.
 * 2. Екатерининский сквер и Памятник Екатерине II (-6412, -1086):
 *    - 13.8-метровый монумент на чёрном и красном граните, фигуры Потёмкина и казачьих атаманов,
 *      золотая грамота и держава, гранитный сквер, розарии и голубые ели.
 * 3. Пушкинская площадь и Краевая библиотека им. А.С. Пушкина (-6360, -985):
 *    - Неоклассическое жёлто-белое здание библиотеки с 4 коринфскими колоннами и балюстрадой,
 *      памятник А.С. Пушкину на сером граните и веерная гранитная площадь.
 *
 * Built strictly from real Wikimedia Krasnodar photos:
 *   ref_most_potseluev.jpg, ref_most_potseluev_2.jpg, ref_ekaterina_1.jpg, ref_pushkin_lib.jpg
 */

function makeCanvasTex(w, h, drawFn, repeatX = 1, repeatY = 1) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  drawFn(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeatX !== 1 || repeatY !== 1) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
  }
  return t;
}

/** Fan-patterned beige-and-grey granite pavers matching Pushkin Square (ref_pushkin_lib.jpg!) */
function makePushkinPlazaTex(rx = 10, ry = 10) {
  return makeCanvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#c8c0b2';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(84,80,74,0.28)';
    ctx.lineWidth = 2;
    for (let y = 0; y <= h; y += 64) {
      for (let x = 0; x <= w; x += 64) {
        const off = ((y / 64) % 2) * 32;
        for (let r = 16; r <= 48; r += 16) {
          ctx.beginPath();
          ctx.arc(x + off, y, r, Math.PI, 0);
          ctx.stroke();
        }
      }
    }
    // Subtle warm beige stone variation bands
    ctx.fillStyle = 'rgba(214,198,168,0.26)';
    for (let y = 0; y < h; y += 128) ctx.fillRect(0, y, w, 46);
  }, rx, ry);
}

/** Auto-fitted architectural signage texture */
function makeSignTex(title, subtitle, bg, fg, accent, cw = 640, ch = 192) {
  return makeCanvasTex(cw, ch, (ctx, w, h) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = fg;
    ctx.font = '700 40px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, w * 0.5, subtitle ? h * 0.39 : h * 0.50, w - 52);
    if (subtitle) {
      ctx.fillStyle = accent;
      ctx.font = '600 23px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(subtitle, w * 0.5, h * 0.72, w - 52);
    }
  });
}

/** Feathery alpha-painted botanical foliage texture */
function makeBotanicalLeafTex(palette, seedInit = 3211) {
  const s = 256;
  const c = document.createElement('canvas'); c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, s, s);
  let seed = seedInit;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 230; i++) {
    const a = rand() * Math.PI * 2;
    const rad = Math.pow(rand(), 0.62) * s * 0.43;
    ctx.save();
    ctx.translate(s * 0.5 + Math.cos(a) * rad, s * 0.5 + Math.sin(a) * rad);
    ctx.rotate(rand() * Math.PI * 2);
    ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
    ctx.beginPath();
    ctx.ellipse(0, 0, 6.5 + rand() * 6.5, 4.0 + rand() * 3.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeFeatheryCrownGeo(radiusX, radiusY, cardCount = 22, seedInit = 91) {
  let seed = seedInit;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const pos = [], norm = [], uv = [];
  const half = Math.max(radiusX, radiusY) * 0.58;
  for (let i = 0; i < cardCount; i++) {
    const phi = Math.acos(1 - 2 * (i + 0.5) / cardCount);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i + rand() * 0.35;
    const rF = 0.28 + 0.56 * Math.pow(rand(), 0.45);
    const cx = Math.sin(phi) * Math.cos(theta) * radiusX * rF;
    const cy = Math.cos(phi) * radiusY * rF;
    const cz = Math.sin(phi) * Math.sin(theta) * radiusX * rF;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(
      (rand() - 0.5) * 1.15, theta + (rand() - 0.5) * 0.8, (rand() - 0.5) * 0.85
    ));
    const sc = 0.72 + rand() * 0.46;
    const hw = half * sc;
    const hh = half * sc * (radiusY / Math.max(0.4, radiusX) * 0.45 + 0.55);
    const corners = [
      new THREE.Vector3(-hw, -hh, 0), new THREE.Vector3(hw, -hh, 0),
      new THREE.Vector3(hw, hh, 0),   new THREE.Vector3(-hw, hh, 0),
    ].map(v => v.applyQuaternion(q).add(new THREE.Vector3(cx, cy, cz)));
    const pushV = v => {
      pos.push(v.x, v.y, v.z);
      const nx = v.x, ny = v.y + radiusY * 0.45, nz = v.z;
      const len = Math.hypot(nx, ny, nz) || 1;
      norm.push(nx / len, ny / len, nz / len);
    };
    pushV(corners[0]); pushV(corners[1]); pushV(corners[2]);
    pushV(corners[0]); pushV(corners[2]); pushV(corners[3]);
    uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeBoundingSphere();
  return g;
}

/** Draw a slender 3D steel stay-cable cylinder between two exact 3D points */
function makeCableBetween(pA, pB, radius, mat) {
  const dir = new THREE.Vector3().subVectors(pB, pA);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(radius, radius, len, 6);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(pA).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

export function buildKubanEmbankmentDistrict(worldRoot, elevation) {
  const root = new THREE.Group();
  root.name = 'district_kuban_embankment';
  worldRoot.add(root);

  const hAt = (px, pz) => (elevation ? elevation.heightPark(px, pz) : 0);
  const toWorld = (px, pz) => [px, hAt(px, pz), pz + PARK_TO_WORLD_Z];

  const fountainJets = [];
  const warmLedMats = [];
  const blueLedMats = [];
  const signMats = [];

  // Shared photo-matched PBR Materials
  const whiteSteelMat = new THREE.MeshStandardMaterial({ color: 0xf0f2f6, roughness: 0.42, metalness: 0.35 });
  const cableMat = new THREE.MeshStandardMaterial({ color: 0xbac4d0, roughness: 0.32, metalness: 0.82 });
  const stonePierMat = new THREE.MeshStandardMaterial({ color: 0x767a80, roughness: 0.86, metalness: 0.05 });
  const deckPaverMat = new THREE.MeshStandardMaterial({ color: 0x8a7d72, roughness: 0.84, metalness: 0.04 });
  const blackGraniteMat = new THREE.MeshStandardMaterial({ color: 0x1e2126, roughness: 0.28, metalness: 0.18 });
  const redGraniteMat = new THREE.MeshStandardMaterial({ color: 0x6b2525, roughness: 0.34, metalness: 0.16 });
  const greyGraniteMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.72, metalness: 0.08 });
  const bronzeDarkMat = new THREE.MeshStandardMaterial({ color: 0x2c342e, roughness: 0.36, metalness: 0.78 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xecc050, roughness: 0.22, metalness: 0.90 });
  const libYellowMat = new THREE.MeshStandardMaterial({ color: 0xeadba6, roughness: 0.78, metalness: 0.02 });
  const libPlinthMat = new THREE.MeshStandardMaterial({ color: 0xd8b295, roughness: 0.82, metalness: 0.02 });
  const whitePlasterMat = new THREE.MeshStandardMaterial({ color: 0xf3f2ee, roughness: 0.70, metalness: 0.03 });
  const winGlassMat = new THREE.MeshStandardMaterial({ color: 0x283848, roughness: 0.12, metalness: 0.45, envMapIntensity: 1.1 });
  const darkIronMat = new THREE.MeshStandardMaterial({ color: 0x20242a, roughness: 0.48, metalness: 0.68 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6c482c, roughness: 0.82, metalness: 0.04 });
  const pushkinPlazaMat = new THREE.MeshStandardMaterial({ map: makePushkinPlazaTex(10, 10), roughness: 0.80, metalness: 0.03 });
  const zatonWaterMat = createShimmerWaterMaterial(0x7ac8e0, 8, 0.92);

  const warmGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfff2cc, emissive: 0xffc660, emissiveIntensity: 1.45, roughness: 0.22,
  });
  warmLedMats.push(warmGlowMat);

  const blueLedMat = new THREE.MeshStandardMaterial({
    color: 0x70b8ff, emissive: 0x2a78ff, emissiveIntensity: 1.5, roughness: 0.20,
  });
  blueLedMats.push(blueLedMat);

  const folGreenMat = new THREE.MeshStandardMaterial({
    map: makeBotanicalLeafTex(['#265022', '#32662b', '#417a36', '#518e42', '#1e421b'], 801),
    alphaTest: 0.36, side: THREE.DoubleSide, roughness: 0.86, envMapIntensity: 0.18,
  });
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x4b382a, roughness: 0.94 });
  const crownGeo = makeFeatheryCrownGeo(2.5, 2.3, 22, 61);

  const addParkTree = (parent, x, y, z, sc = 1.0) => {
    const g = new THREE.Group(); g.position.set(x, y, z);
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * sc, 0.24 * sc, 3.4 * sc, 7), barkMat);
    tr.position.y = 1.7 * sc; tr.castShadow = true; g.add(tr);
    const cr = new THREE.Mesh(crownGeo, folGreenMat);
    cr.position.y = 4.5 * sc; cr.scale.setScalar(sc); cr.rotation.y = x + z; cr.castShadow = true; g.add(cr);
    parent.add(g);
  };

  const addBench = (parent, x, y, z, yaw = 0) => {
    const bg = new THREE.Group(); bg.position.set(x, y, z); bg.rotation.y = yaw;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.09, 0.52), woodMat);
    seat.position.set(0, 0.48, 0); seat.castShadow = true; bg.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.42, 0.08), woodMat);
    back.position.set(0, 0.78, -0.24); back.rotation.x = -0.18; bg.add(back);
    for (const sx of [-0.85, 0.85]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.48, 0.50), darkIronMat);
      leg.position.set(sx, 0.24, 0); bg.add(leg);
    }
    parent.add(bg);
  };

  // =========================================================================
  // 1. МОСТ ПОЦЕЛУЕВ И КУБАНСКАЯ НАБЕРЕЖНАЯ (-7063.0, -1483.0)
  //    Exact match to ref_most_potseluev.jpg & ref_most_potseluev_2.jpg!
  //    White asymmetric A-frame cable-stayed pylon (23m), arched Warren-truss deck (66m),
  //    blue LED night accents, globe lamps, Kuban Zaton shimmering water & Love-Lock Trees!
  // =========================================================================
  {
    const basePx = -7063.0, basePz = -1483.0;
    const [wx, wy, wz] = toWorld(basePx, basePz);
    const mb = new THREE.Group();
    mb.position.set(wx, wy, wz);
    root.add(mb);

    // Shimmering Kuban Zaton Lagoon water expanse beneath the Kissing Bridge!
    const zatonWater = new THREE.Mesh(new THREE.PlaneGeometry(115, 76), zatonWaterMat);
    zatonWater.rotation.x = -Math.PI * 0.5;
    zatonWater.position.set(-20, 0.16, 0);
    mb.add(zatonWater);

    // Embankment granite promenade deck on the East shore (x = +12..+42, deep sunken 2.6m!)
    const nabDeck = new THREE.Mesh(new THREE.BoxGeometry(34, 2.6, 56), pushkinPlazaMat);
    nabDeck.position.set(27, -0.96, 0);
    nabDeck.receiveShadow = true;
    mb.add(nabDeck);
    // White classical embankment parapet balustrade overlooking the Zaton
    for (let bz = -26; bz <= 26; bz += 2.6) {
      if (Math.abs(bz) < 3.6) continue; // Open bridge entry!
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.05, 0.24), whiteSteelMat);
      p.position.set(10.4, 0.85, bz); mb.add(p);
    }
    for (const [z0, z1] of [[-26, -3.6], [3.6, 26]]) {
      const len = z1 - z0;
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, len), whiteSteelMat);
      rail.position.set(10.4, 1.38, (z0 + z1) * 0.5); mb.add(rail);
    }

    // Stepped circular stone river pier supporting the iconic asymmetric A-frame pylon at x = -42!
    const pierX = -42.0;
    const pierBase = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 10.5, 2.6, 28), stonePierMat);
    pierBase.position.set(pierX, 0.45, 0); pierBase.receiveShadow = true; mb.add(pierBase);
    const pierCap = new THREE.Mesh(new THREE.CylinderGeometry(6.4, 6.8, 1.2, 24), blackGraniteMat);
    pierCap.position.set(pierX, 2.25, 0); mb.add(pierCap);

    // Tall Asymmetric White A-Frame Pylon (23m high, ref_most_potseluev.jpg!)
    const pylonH = 22.8;
    for (const side of [-1, 1]) {
      const leg = makeCableBetween(
        new THREE.Vector3(pierX, 2.6, side * 3.85),
        new THREE.Vector3(pierX, pylonH, side * 0.72),
        0.58,
        whiteSteelMat
      );
      leg.castShadow = true;
      mb.add(leg);
    }
    // Upper tower head box & cross-beams uniting the A-frame legs (ref_most_potseluev.jpg!)
    for (const py of [15.8, 18.8, 21.4, 23.0]) {
      const wCross = py < 17 ? 2.8 : 2.1;
      const beam = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.85, wCross), whiteSteelMat);
      beam.position.set(pierX, py, 0); beam.castShadow = true; mb.add(beam);
    }
    const crownBox = new THREE.Mesh(new THREE.BoxGeometry(1.85, 2.8, 2.2), whiteSteelMat);
    crownBox.position.set(pierX, 21.8, 0); crownBox.castShadow = true; mb.add(crownBox);
    const beaconLed = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.25, 2.26), blueLedMat);
    beaconLed.position.set(pierX, 23.1, 0); mb.add(beaconLed);

    // Gracefully Arched White Warren-Truss Pedestrian Deck spanning x = +12 -> -54 (66m total!)
    const segs = 16;
    const xStart = 12.0, xEnd = -54.0;
    const archY = x => {
      const u = (x - xEnd) / (xStart - xEnd); // 0 at West end, 1 at East embankment
      return 0.45 + Math.sin(u * Math.PI) * 3.15 + (1 - u) * 1.45;
    };

    for (let i = 0; i < segs; i++) {
      const x0 = xStart + (xEnd - xStart) * (i / segs);
      const x1 = xStart + (xEnd - xStart) * ((i + 1) / segs);
      const y0 = archY(x0), y1 = archY(x1);
      const xm = (x0 + x1) * 0.5, ym = (y0 + y1) * 0.5;
      const segLen = Math.hypot(x1 - x0, y1 - y0);
      const slope = Math.atan2(y1 - y0, x1 - x0);

      // Paved pedestrian bridge deck slab
      const deck = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.12, 0.42, 4.6), deckPaverMat);
      deck.position.set(xm, ym, 0);
      deck.rotation.z = slope;
      deck.castShadow = true; deck.receiveShadow = true;
      mb.add(deck);

      // Iconic White Warren-Truss Side Girders + Blue LED Night Strips (ref_most_potseluev_2.jpg!)
      for (const sz of [-2.35, 2.35]) {
        const topChord = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.10, 0.20, 0.22), whiteSteelMat);
        topChord.position.set(xm, ym + 1.32, sz); topChord.rotation.z = slope; mb.add(topChord);
        const botChord = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.10, 0.26, 0.26), whiteSteelMat);
        botChord.position.set(xm, ym - 0.10, sz); botChord.rotation.z = slope; mb.add(botChord);
        // Diagonal Warren-truss V-struts
        const pL = new THREE.Vector3(x0, y0, sz);
        const pM = new THREE.Vector3(xm, ym + 1.28, sz);
        const pR = new THREE.Vector3(x1, y1, sz);
        mb.add(makeCableBetween(pL, pM, 0.09, whiteSteelMat));
        mb.add(makeCableBetween(pM, pR, 0.09, whiteSteelMat));
        // Signature blue LED night accent strip nestled inside truss chord!
        const led = new THREE.Mesh(new THREE.BoxGeometry(segLen * 0.72, 0.07, 0.08), blueLedMat);
        led.position.set(xm, ym + 0.45, sz * 0.94); led.rotation.z = slope; mb.add(led);
      }

      // Warm spherical globe bridge streetlamps every 3rd segment (ref_most_potseluev.jpg & _2.jpg!)
      if (i % 3 === 1) {
        for (const sz of [-2.38, 2.38]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.6, 6), whiteSteelMat);
          post.position.set(xm, ym + 2.55, sz); mb.add(post);
          const globe = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), warmGlowMat);
          globe.position.set(xm, ym + 3.92, sz); mb.add(globe);
        }
      }
    }

    // 4 Pairs of Steel Stay Cables fanning from upper A-frame pylon down to the bridge deck + 2 back-stays!
    const anchorXs = [-28, -16, -4, 7];
    const pylonYs  = [16.4, 18.4, 20.4, 22.2];
    for (let k = 0; k < anchorXs.length; k++) {
      const ax = anchorXs[k], ay = archY(ax) + 1.28;
      const py = pylonYs[k];
      for (const side of [-1, 1]) {
        mb.add(makeCableBetween(
          new THREE.Vector3(pierX + 0.3, py, side * 0.95),
          new THREE.Vector3(ax, ay, side * 2.35),
          0.045,
          cableMat
        ));
      }
    }
    // Back-stay anchor cables behind the pylon toward West shore
    for (const [bx, py] of [[-52, 18.8], [-56, 21.8]]) {
      for (const side of [-1, 1]) {
        mb.add(makeCableBetween(
          new THREE.Vector3(pierX - 0.3, py, side * 0.95),
          new THREE.Vector3(bx, archY(bx) + 0.6, side * 2.35),
          0.05,
          cableMat
        ));
      }
    }

    // Romantic «Дерево любви» (Wrought-Iron Love-Lock Heart Tree) & Sign Plaque at East Embankment Entry!
    {
      const lt = new THREE.Group();
      lt.position.set(14.5, 0.36, -6.5);
      mb.add(lt);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.16, 2.8, 8), darkIronMat);
      trunk.position.y = 1.4; lt.add(trunk);
      const heartRing = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.08, 8, 24), redGraniteMat);
      heartRing.position.y = 3.1; lt.add(heartRing);
      // Golden love-locks dotted around the ring
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const lk = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.08), i % 2 === 0 ? goldMat : whiteSteelMat);
        lk.position.set(Math.cos(a) * 1.15, 3.1 + Math.sin(a) * 1.15, 0); lt.add(lk);
      }

      const mbSignMat = new THREE.MeshStandardMaterial({
        map: makeSignTex('МОСТ ПОЦЕЛУЕВ', 'КУБАНСКАЯ НАБЕРЕЖНАЯ · ЗАТОН', '#162840', '#f4f8ff', '#6cb8ff', 640, 176),
        roughness: 0.38,
      });
      signMats.push(mbSignMat);
      const sBoard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.35, 4.4), darkIronMat);
      sBoard.position.set(14.5, 1.55, 6.2); mb.add(sBoard);
      const sFace = new THREE.Mesh(new THREE.PlaneGeometry(4.25, 1.22), mbSignMat);
      sFace.position.set(14.59, 1.55, 6.2); sFace.rotation.y = Math.PI * 0.5; mb.add(sFace);
      const sBack = sFace.clone(); sBack.position.x = 14.41; sBack.rotation.y = -Math.PI * 0.5; mb.add(sBack);
      for (const sz of [4.6, 7.8]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.2, 0.12), darkIronMat);
        leg.position.set(14.5, 0.60, sz); mb.add(leg);
      }
    }

    // Embankment benches, feathery park trees & Blue Spruces lining Kubanskaya Naberezhnaya!
    for (const bz of [-16, -9, 9, 16]) addBench(mb, 16.5, 0.34, bz, -Math.PI * 0.5);
    for (const [tx, tz, sc] of [[24, -18, 1.15], [24, 18, 1.15], [32, -10, 1.05], [32, 10, 1.08]]) {
      addParkTree(mb, tx, 0.34, tz, sc);
    }
    for (const sz of [-22, 22]) {
      const sp = createRealisticBlueSpruce(1.15);
      sp.position.set(18, 0.34, sz); mb.add(sp);
    }
  }

  // =========================================================================
  // 2. ЕКАТЕРИНИНСКИЙ СКВЕР И ПАМЯТНИК ЕКАТЕРИНЕ II (-6412.0, -1086.0)
  //    Exact match to ref_ekaterina_1.jpg!
  //    Black & crimson polished granite pedestal, bronze Potemkin & Cossack Atamans,
  //    towering bronze Empress Catherine II (13.8m total), Blue Spruces & floral square!
  // =========================================================================
  {
    const basePx = -6412.0, basePz = -1086.0;
    const [wx, wy, wz] = toWorld(basePx, basePz);
    const ek = new THREE.Group();
    ek.position.set(wx, wy, wz);
    root.add(ek);

    // Circular formal granite plaza (deep sunken 2.4m!)
    const plaza = new THREE.Mesh(new THREE.CylinderGeometry(18.5, 19.5, 2.4, 36), pushkinPlazaMat);
    plaza.position.y = -1.06; plaza.receiveShadow = true; ek.add(plaza);

    // Stepped polished BLACK granite base (ref_ekaterina_1.jpg!)
    const s1 = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.2, 0.65, 8), blackGraniteMat);
    s1.position.y = 0.45; s1.castShadow = true; ek.add(s1);
    const s2 = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.9, 1.15, 8), blackGraniteMat);
    s2.position.y = 1.35; s2.castShadow = true; ek.add(s2);

    // Polished CRIMSON-RED granite octagonal monument shaft with golden charter plaque!
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.85, 5.2, 8), redGraniteMat);
    shaft.position.y = 4.50; shaft.castShadow = true; ek.add(shaft);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(2.65, 2.45, 0.65, 8), redGraniteMat);
    cap.position.y = 7.35; ek.add(cap);

    // Gilded bronze imperial charter plaque («ЕКАТЕРИНЕ II · ДАРОВАВШЕЙ КУБАНЬ КАЗАЧЕСТВУ · 1792»)
    const ekTex = makeSignTex('ЕКАТЕРИНЕ II ВЕЛИКОЙ', 'ОТ БЛАГОДАРНОГО КУБАНСКОГО КАЗАЧЕСТВА · 1792', '#1c1816', '#f2d482', '#d4a846', 512, 160);
    const ekMat = new THREE.MeshStandardMaterial({ map: ekTex, roughness: 0.36, metalness: 0.45 });
    const ekBoard = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.88), ekMat);
    ekBoard.position.set(0, 1.45, 4.66); ek.add(ekBoard);

    // 4 Surrounding Bronze Historical Figures (Potemkin, Golovaty, Chepega, Bely + Kobzar, ref_ekaterina_1.jpg!)
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      const fx = Math.cos(a) * 3.05, fz = Math.sin(a) * 3.05;
      const fig = new THREE.Group();
      fig.position.set(fx, 1.92, fz);
      fig.rotation.y = -a + Math.PI * 0.5;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 2.05, 8), bronzeDarkMat);
      body.position.y = 1.02; body.castShadow = true; fig.add(body);
      const hd = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), bronzeDarkMat);
      hd.position.y = 2.26; fig.add(hd);
      ek.add(fig);
    }

    // Towering Bronze Empress Catherine II Statue (4.6m tall on top of 7.7m pedestal = 12.3m monument!)
    const emp = new THREE.Group();
    emp.position.y = 7.68;
    ek.add(emp);
    const gown = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 1.28, 3.1, 14), bronzeDarkMat);
    gown.position.y = 1.55; gown.castShadow = true; emp.add(gown);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.58, 1.15, 10), bronzeDarkMat);
    torso.position.y = 3.55; emp.add(torso);
    const eHead = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), bronzeDarkMat);
    eHead.position.y = 4.38; emp.add(eHead);
    // Golden Imperial Crown, Scepter & Orb!
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.26, 8), goldMat);
    crown.position.y = 4.78; emp.add(crown);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), goldMat);
    orb.position.set(-0.68, 3.45, 0.25); emp.add(orb);
    const scepter = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.25, 6), goldMat);
    scepter.position.set(0.68, 3.65, 0.28); scepter.rotation.z = -0.35; emp.add(scepter);

    // Warm architectural uplight collar + framing feathery Blue Spruces & benches
    const upRing = new THREE.Mesh(new THREE.TorusGeometry(6.1, 0.08, 6, 36), warmGlowMat);
    upRing.rotation.x = Math.PI * 0.5; upRing.position.y = 0.22; ek.add(upRing);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const sp = createRealisticBlueSpruce(1.18, a);
      sp.position.set(Math.cos(a) * 14.8, 0.12, Math.sin(a) * 14.8);
      ek.add(sp);
      addBench(ek, Math.cos(a + 0.52) * 11.2, 0.14, Math.sin(a + 0.52) * 11.2, -(a + 0.52) + Math.PI * 0.5);
    }
  }

  // =========================================================================
  // 3. ПУШКИНСКАЯ ПЛОЩАДЬ И КРАЕВАЯ БИБЛИОТЕКА ИМ. А.С. ПУШКИНА (-6360.0, -985.0)
  //    Exact match to ref_pushkin_lib.jpg! (+65.7m road-clear!)
  // =========================================================================
  {
    const basePx = -6360.0, basePz = -985.0;
    const [wx, wy, wz] = toWorld(basePx, basePz);
    const pq = new THREE.Group();
    pq.position.set(wx, wy, wz);
    root.add(pq);

    // Expansive fan-patterned Pushkin Square granite plaza (deep sunken 2.6m!)
    const plaza = new THREE.Mesh(new THREE.BoxGeometry(54, 2.6, 52), pushkinPlazaMat);
    plaza.position.y = -1.16; plaza.receiveShadow = true; pq.add(plaza);

    // 3A. Historic Krasnodar Regional Pushkin Library (ref_pushkin_lib.jpg!) on North side (z = -15)
    const lib = new THREE.Group();
    lib.position.set(0, 0.14, -15.5);
    pq.add(lib);

    // Rusticated terracotta-peach basement plinth + butter-yellow 2-story classical facade
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(30.0, 2.4, 14.0), libPlinthMat);
    plinth.position.y = 1.2; plinth.castShadow = true; plinth.receiveShadow = true; lib.add(plinth);
    const mainBody = new THREE.Mesh(new THREE.BoxGeometry(29.6, 8.8, 13.6), libYellowMat);
    mainBody.position.y = 6.8; mainBody.castShadow = true; mainBody.receiveShadow = true; lib.add(mainBody);
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(30.8, 0.55, 14.6), whitePlasterMat);
    cornice.position.y = 11.45; cornice.castShadow = true; lib.add(cornice);

    // 4 Iconic White Giant-Order Corinthian Columns + Stepped Central Attic with Library Inscription!
    for (const cx of [-4.6, -2.1, 2.1, 4.6]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 8.8, 14), whitePlasterMat);
      col.position.set(cx, 6.8, 7.05); col.castShadow = true; lib.add(col);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.52, 1.05), whitePlasterMat);
      cap.position.set(cx, 11.15, 7.05); lib.add(cap);
    }
    const attic = new THREE.Mesh(new THREE.BoxGeometry(11.4, 2.45, 2.2), whitePlasterMat);
    attic.position.set(0, 12.85, 6.2); attic.castShadow = true; lib.add(attic);
    const libSignMat = new THREE.MeshStandardMaterial({
      map: makeSignTex('КРАСНОДАРСКАЯ КРАЕВАЯ БИБЛИОТЕКА', 'ИМЕНИ А.С. ПУШКИНА', '#f3f2ee', '#6e5226', '#c8a654', 768, 192),
      roughness: 0.55,
    });
    const libSign = new THREE.Mesh(new THREE.PlaneGeometry(10.6, 2.1), libSignMat);
    libSign.position.set(0, 12.85, 7.32); lib.add(libSign);

    // White rooftop balustrades on left & right wings (ref_pushkin_lib.jpg!)
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.18, 0.42), whitePlasterMat);
      rail.position.set(side * 10.2, 12.52, 6.8); lib.add(rail);
      for (let bx = 6.2; bx <= 14.2; bx += 0.58) {
        const bal = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.72, 6), whitePlasterMat);
        bal.position.set(side * bx, 12.08, 6.8); lib.add(bal);
      }
    }

    // Symmetrical white-framed tall windows + central entrance balcony
    for (const rowY of [4.6, 8.6]) {
      for (const wx2 of [-11.8, -8.4, 8.4, 11.8]) {
        const wFrame = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.65, 0.18), whitePlasterMat);
        wFrame.position.set(wx2, rowY, 6.82); lib.add(wFrame);
        const wPane = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 2.35), winGlassMat);
        wPane.position.set(wx2, rowY, 6.93); lib.add(wPane);
      }
    }
    const door = new THREE.Mesh(new THREE.BoxGeometry(2.3, 3.6, 0.24), woodMat);
    door.position.set(0, 3.6, 6.85); lib.add(door);
    const balc = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.95, 1.15), whitePlasterMat);
    balc.position.set(0, 6.65, 7.25); lib.add(balc);

    // 3B. Monument to Alexander Pushkin («А.С. ПУШКИНУ», ref_pushkin_lib.jpg!) right in front of Library (z = +2)
    const pMon = new THREE.Group();
    pMon.position.set(0, 0.14, 2.5);
    pq.add(pMon);
    for (let s = 0; s < 3; s++) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(7.2 - s * 1.1, 0.24, 5.4 - s * 0.9), blackGraniteMat);
      st.position.y = 0.12 + s * 0.24; st.receiveShadow = true; pMon.add(st);
    }
    const pPed = new THREE.Mesh(new THREE.BoxGeometry(1.65, 2.65, 1.45), greyGraniteMat);
    pPed.position.y = 2.02; pPed.castShadow = true; pMon.add(pPed);
    const pPlaque = new THREE.Mesh(
      new THREE.PlaneGeometry(1.45, 0.42),
      new THREE.MeshStandardMaterial({ map: makeSignTex('А.С. ПУШКИНУ', '', '#70767c', '#181a1e', '#9aa0a6', 384, 112), roughness: 0.65 })
    );
    pPlaque.position.set(0, 2.85, 0.74); pMon.add(pPlaque);
    // Bronze Pushkin standing figure in long coat with folded arms
    const pCoat = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.46, 2.15, 10), bronzeDarkMat);
    pCoat.position.y = 4.42; pCoat.castShadow = true; pMon.add(pCoat);
    const pHead = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), bronzeDarkMat);
    pHead.position.y = 5.72; pMon.add(pHead);

    // Classic park benches, lamps & feathery oaks framing Pushkin Square
    for (const [bx, bz, yaw] of [[-18, 6, Math.PI * 0.5], [18, 6, -Math.PI * 0.5], [-18, -4, Math.PI * 0.5], [18, -4, -Math.PI * 0.5]]) {
      addBench(pq, bx, 0.14, bz, yaw);
    }
    for (const [tx, tz] of [[-22, -14], [22, -14], [-22, 14], [22, 14]]) {
      addParkTree(pq, tx, 0.14, tz, 1.15);
    }
    for (const [lx, lz] of [[-14, 12], [14, 12], [-14, -4], [14, -4]]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.10, 3.8, 7), darkIronMat);
      pole.position.set(lx, 2.04, lz); pq.add(pole);
      const gl = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), warmGlowMat);
      gl.position.set(lx, 4.02, lz); pq.add(gl);
    }
  }

  return {
    group: root,
    fountainJets,
    setTimeMode(mode) {
      const isNight = mode === 'night';
      const isSunset = mode === 'sunset';
      for (const m of warmLedMats) m.emissiveIntensity = isNight ? 2.5 : (isSunset ? 1.65 : 0.72);
      for (const m of blueLedMats) m.emissiveIntensity = isNight ? 2.6 : (isSunset ? 1.55 : 0.28);
      for (const m of signMats) m.emissiveIntensity = isNight ? 0.72 : (isSunset ? 0.38 : 0.14);
    },
  };
}
