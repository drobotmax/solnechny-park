import * as THREE from '../vendor/three-bundle.js';
import { PARK_TO_WORLD_Z } from '../elevation.js?v=76';
import { createRealisticBlueSpruce } from '../foliage-assets.js?v=76';
import { createShimmerWaterMaterial } from '../living-fx.js?v=76';

/**
 * Handcrafted Expansion Districts #8 & #9 (?v=76):
 * - District 8 (West): ЮМР (Юбилейный микрорайон) – Храм Рождества Христова (5 golden onion domes),
 *   Рождественская набережная promenade & Проспект Чекистов boulevard pylon.
 * - District 9 (East): СБС Мегамолл glowing LED pylon & portal + ТРК «Галактика» / Океанариум
 *   + КМР / ул. Уральская illuminated gateway pylon.
 */

function makeSignTex(w, h, drawFn) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  drawFn(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function makeOnionDome(radius, height, goldMat) {
  const g = new THREE.Group();
  // Sculpted lathe onion dome profile
  const pts = [];
  for (let i = 0; i <= 16; i++) {
    const u = i / 16;
    const y = u * height;
    const r = u < 0.42
      ? radius * Math.sin((u / 0.42) * Math.PI * 0.5) * 1.05
      : radius * 1.05 * Math.pow(Math.max(0, 1 - (u - 0.42) / 0.58), 1.55);
    pts.push(new THREE.Vector2(Math.max(0.04, r), y));
  }
  const dome = new THREE.Mesh(new THREE.LatheGeometry(pts, 18), goldMat);
  dome.castShadow = true;
  g.add(dome);
  // Spire + Orthodox cross
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, height * 0.48, 6), goldMat);
  spire.position.y = height + height * 0.22;
  g.add(spire);
  const bar1 = new THREE.Mesh(new THREE.BoxGeometry(height * 0.26, 0.09, 0.09), goldMat);
  bar1.position.y = height + height * 0.34;
  g.add(bar1);
  const bar2 = new THREE.Mesh(new THREE.BoxGeometry(height * 0.16, 0.07, 0.07), goldMat);
  bar2.position.y = height + height * 0.42;
  g.add(bar2);
  return g;
}

export function buildYumrSbsExpansionDistricts(root, elevation) {
  const group = new THREE.Group();
  root.add(group);
  const fountainJets = [];
  const emissiveMats = [];

  const yAt = (px, pz) => (elevation ? elevation.heightPark(px, pz) : 0);
  const toWorld = (px, pz, dy = 0) => [px, yAt(px, pz) + dy, pz + PARK_TO_WORLD_Z];

  const whiteStone = new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.56, metalness: 0.04 });
  const creamTrim = new THREE.MeshStandardMaterial({ color: 0xe6dac4, roughness: 0.62, metalness: 0.06 });
  const darkRoof = new THREE.MeshStandardMaterial({ color: 0x224c38, roughness: 0.46, metalness: 0.28 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf5c842, roughness: 0.18, metalness: 0.90, envMapIntensity: 1.4 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x1e2530, roughness: 0.36, metalness: 0.72 });
  const stainedGlass = new THREE.MeshStandardMaterial({
    color: 0x3a6494, emissive: 0xffc66e, emissiveIntensity: 0.45, roughness: 0.18, metalness: 0.35,
  });
  emissiveMats.push(stainedGlass);

  // =========================================================================
  // 1. ХРАМ РОЖДЕСТВА ХРИСТОВА (ЮМР · Рождественская набережная, на сухом берегу)
  //    Park coords: (-10708.0, -2462.0) — directly on Rozhdestvenskaya Naberezhnaya bank!
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-10708.0, -2462.0, 0);
    const ch = new THREE.Group();
    ch.position.set(wx, wy, wz);
    ch.rotation.y = 0.55;
    group.add(ch);

    // Raised granite plaza & steps
    const plaza = new THREE.Mesh(new THREE.BoxGeometry(44, 0.45, 44), creamTrim);
    plaza.position.y = 0.22; plaza.receiveShadow = true; ch.add(plaza);
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(24, 1.4, 24), creamTrim);
    plinth.position.y = 1.1; plinth.receiveShadow = true; ch.add(plinth);

    // Main cross-in-square white cathedral nave
    const mainHall = new THREE.Mesh(new THREE.BoxGeometry(19.5, 13.5, 19.5), whiteStone);
    mainHall.position.y = 8.4; mainHall.castShadow = true; mainHall.receiveShadow = true; ch.add(mainHall);
    const transeptA = new THREE.Mesh(new THREE.BoxGeometry(22.5, 11.2, 11.5), whiteStone);
    transeptA.position.y = 7.3; transeptA.castShadow = true; ch.add(transeptA);
    const transeptB = new THREE.Mesh(new THREE.BoxGeometry(11.5, 11.2, 22.5), whiteStone);
    transeptB.position.y = 7.3; transeptB.castShadow = true; ch.add(transeptB);

    // Emerald copper hipped roof cornice
    const roofCap = new THREE.Mesh(new THREE.BoxGeometry(20.6, 0.85, 20.6), darkRoof);
    roofCap.position.y = 15.3; ch.add(roofCap);

    // Tall glowing arched cathedral windows proudly visible on all 4 outer facades
    for (let s = 0; s < 4; s++) {
      const sideG = new THREE.Group();
      sideG.rotation.y = (s * Math.PI) / 2;
      for (const wx2 of [-3.4, 0, 3.4]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(1.45, 5.4, 0.22), stainedGlass);
        win.position.set(wx2, 8.2, 11.34);
        sideG.add(win);
      }
      ch.add(sideG);
    }

    // Central soaring drum + main golden onion dome
    const mainDrum = new THREE.Mesh(new THREE.CylinderGeometry(4.1, 4.4, 7.6, 16), whiteStone);
    mainDrum.position.y = 19.1; mainDrum.castShadow = true; ch.add(mainDrum);
    const mainDome = makeOnionDome(4.2, 6.2, goldMat);
    mainDome.position.y = 22.8;
    ch.add(mainDome);

    // 4 Corner drums + golden onion domes
    for (const [dx2, dz2] of [[-6.8, -6.8], [6.8, -6.8], [-6.8, 6.8], [6.8, 6.8]]) {
      const d = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.3, 5.2, 12), whiteStone);
      d.position.set(dx2, 17.8, dz2); d.castShadow = true; ch.add(d);
      const dm = makeOnionDome(2.25, 3.6, goldMat);
      dm.position.set(dx2, 20.3, dz2);
      ch.add(dm);
    }

    // Entrance bell-tower portico facing Rozhdestvenskaya Naberezhnaya
    const porch = new THREE.Mesh(new THREE.BoxGeometry(6.8, 16.5, 6.8), whiteStone);
    porch.position.set(0, 9.8, 13.6); porch.castShadow = true; ch.add(porch);
    const bellDome = makeOnionDome(2.1, 3.5, goldMat);
    bellDome.position.set(0, 18.0, 13.6);
    ch.add(bellDome);

    // Surrounding Blue Spruces framing the cathedral square
    for (const [sx, sz] of [[-17, 16], [17, 16], [-17, -16], [17, -16]]) {
      const sp = createRealisticBlueSpruce(1.18, sx + sz);
      sp.position.set(sx, 0.45, sz);
      ch.add(sp);
    }
  }

  // =========================================================================
  // 2. РОЖДЕСТВЕНСКАЯ НАБЕРЕЖНАЯ & ПРОСПЕКТ ЧЕКИСТОВ PYLON (ЮМР)
  // =========================================================================
  {
    // Cozy riverfront fountain plaza near (-10748, -2440) right beside Rozhdestvenskaya Naberezhnaya
    const [wx, wy, wz] = toWorld(-10748.0, -2440.0, 0);
    const nb = new THREE.Group();
    nb.position.set(wx, wy, wz);
    group.add(nb);

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.9, 0.55, 24), creamTrim);
    rim.position.y = 0.28; nb.add(rim);
    const waterDisc = new THREE.Mesh(
      new THREE.CircleGeometry(5.1, 24),
      createShimmerWaterMaterial(0x7ad6f2, 3, 0.92)
    );
    waterDisc.rotation.x = -Math.PI / 2;
    waterDisc.position.y = 0.52;
    nb.add(waterDisc);

    // Fountain particle jet registered for main loop animation
    const jN = 90;
    const jGeo = new THREE.BufferGeometry();
    jGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(jN * 3), 3));
    const jPts = new THREE.Points(jGeo, new THREE.PointsMaterial({ color: 0xe2f6ff, size: 0.22, transparent: true, opacity: 0.85 }));
    jPts.position.y = 0.35;
    nb.add(jPts);
    fountainJets.push({ geo: jGeo, n: jN, spread: 2.6 });

    // Glowing "ЮМР · РОЖДЕСТВЕНСКАЯ НАБЕРЕЖНАЯ" entrance stele
    const yumrTex = makeSignTex(512, 256, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#122c52'); g.addColorStop(1, '#1d4c78');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#f5c842'; ctx.lineWidth = 8; ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 44px -apple-system, sans-serif';
      ctx.fillText('ЮБИЛЕЙНЫЙ (ЮМР)', w * 0.5, 92);
      ctx.fillStyle = '#ffd978'; ctx.font = '700 24px -apple-system, sans-serif';
      ctx.fillText('ПРОСПЕКТ ЧЕКИСТОВ · РОЖДЕСТВЕНСКАЯ НАБЕРЕЖНАЯ', w * 0.5, 166, w - 40);
    });
    const yumrMat = new THREE.MeshStandardMaterial({
      map: yumrTex, emissive: 0xffffff, emissiveMap: yumrTex, emissiveIntensity: 0.58, roughness: 0.55,
    });
    emissiveMats.push(yumrMat);

    const [px2, py2, pz2] = toWorld(-10514.0, -2945.0, 0);
    const stele = new THREE.Group();
    stele.position.set(px2, py2, pz2);
    stele.rotation.y = 0.55;
    const base = new THREE.Mesh(new THREE.BoxGeometry(8.6, 1.4, 1.2), darkSteel);
    base.position.y = 0.7; stele.add(base);
    const board = new THREE.Mesh(new THREE.BoxGeometry(8.2, 4.0, 0.55), darkSteel);
    board.position.y = 3.4; stele.add(board);
    const faceF = new THREE.Mesh(new THREE.PlaneGeometry(7.8, 3.6), yumrMat);
    faceF.position.set(0, 3.4, 0.29); stele.add(faceF);
    const faceB = new THREE.Mesh(new THREE.PlaneGeometry(7.8, 3.6), yumrMat);
    faceB.position.set(0, 3.4, -0.29); faceB.rotation.y = Math.PI; stele.add(faceB);
    group.add(stele);
  }

  // =========================================================================
  // 3. ТРК «СБС МЕГАМОЛЛ» LED PYLON & PORTAL (ул. Уральская, 79/1)
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-38.0, -2526.0, 0);
    const sbs = new THREE.Group();
    sbs.position.set(wx, wy, wz);
    sbs.rotation.y = 0.22;
    group.add(sbs);

    const sbsTex = makeSignTex(256, 768, (ctx, w, h) => {
      ctx.fillStyle = '#121826'; ctx.fillRect(0, 0, w, h);
      const bands = [
        { y: 18, h: 195, bg: '#e03628', fg: '#ffffff', title: 'СБС', sub: 'МЕГАМОЛЛ' },
        { y: 228, h: 120, bg: '#1668b8', fg: '#ffffff', title: 'IMAX', sub: 'КИНОЦЕНТР 3D' },
        { y: 364, h: 120, bg: '#2c8e3c', fg: '#ffffff', title: 'АШАН', sub: 'ГИПЕРМАРКЕТ' },
        { y: 500, h: 120, bg: '#f2a424', fg: '#141820', title: 'БОУЛИНГ', sub: 'ФУДКОРТ · 24 Ч' },
        { y: 636, h: 112, bg: '#222b3e', fg: '#ffd978', title: 'УРАЛЬСКАЯ', sub: 'КРАСНОДАР · 79/1' },
      ];
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const b of bands) {
        ctx.fillStyle = b.bg; ctx.fillRect(14, b.y, w - 28, b.h);
        ctx.fillStyle = b.fg;
        ctx.font = b.title.length <= 5 ? '900 54px -apple-system, sans-serif' : '900 34px -apple-system, sans-serif';
        ctx.fillText(b.title, w * 0.5, b.y + b.h * 0.42, w - 44);
        ctx.font = '700 22px -apple-system, sans-serif';
        ctx.fillText(b.sub, w * 0.5, b.y + b.h * 0.76, w - 44);
      }
    });
    const sbsMat = new THREE.MeshStandardMaterial({
      map: sbsTex, emissive: 0xffffff, emissiveMap: sbsTex, emissiveIntensity: 0.65, roughness: 0.52,
    });
    emissiveMats.push(sbsMat);

    // Towering 18.5m glowing SBS Megamall highway pylon
    const tower = new THREE.Mesh(new THREE.BoxGeometry(4.4, 18.5, 1.35), darkSteel);
    tower.position.y = 9.25; tower.castShadow = true; sbs.add(tower);
    const f1 = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 17.6), sbsMat);
    f1.position.set(0, 9.25, 0.70); sbs.add(f1);
    const f2 = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 17.6), sbsMat);
    f2.position.set(0, 9.25, -0.70); f2.rotation.y = Math.PI; sbs.add(f2);

    // Blue spruces around SBS entrance island
    for (const sx of [-5.8, 5.8]) {
      const sp = createRealisticBlueSpruce(1.08, sx);
      sp.position.set(sx, 0, 0);
      sbs.add(sp);
    }
  }

  // =========================================================================
  // 4. ТРК «ГАЛАКТИКА» & ОКЕАНАРИУМ + КМР GATEWAY (ул. Уральская)
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(676.0, -2904.0, 0);
    const gal = new THREE.Group();
    gal.position.set(wx, wy, wz);
    gal.rotation.y = 0.08;
    group.add(gal);

    const galTex = makeSignTex(512, 160, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, '#0c2454'); g.addColorStop(0.5, '#1c4ea8'); g.addColorStop(1, '#1288b8');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#6ce8ff'; ctx.lineWidth = 6; ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 46px -apple-system, sans-serif';
      ctx.fillText('ТРК «ГАЛАКТИКА»', w * 0.5, 62);
      ctx.fillStyle = '#8ef4ff'; ctx.font = '700 22px -apple-system, sans-serif';
      ctx.fillText('ОКЕАНАРИУМ · БОЛЬШОЙ ШОПИНГ · УРАЛЬСКАЯ', w * 0.5, 118, w - 30);
    });
    const galMat = new THREE.MeshStandardMaterial({
      map: galTex, emissive: 0xffffff, emissiveMap: galTex, emissiveIntensity: 0.65, roughness: 0.50,
    });
    emissiveMats.push(galMat);

    // Sleek glowing wave canopy entrance arch
    const arch = new THREE.Mesh(new THREE.BoxGeometry(16.0, 4.4, 1.1), darkSteel);
    arch.position.y = 6.2; arch.castShadow = true; gal.add(arch);
    for (const px of [-6.8, 6.8]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 4.4, 10), darkSteel);
      col.position.set(px, 2.2, 0); gal.add(col);
    }
    const signF = new THREE.Mesh(new THREE.PlaneGeometry(15.2, 3.9), galMat);
    signF.position.set(0, 6.2, 0.58); gal.add(signF);
    const signB = new THREE.Mesh(new THREE.PlaneGeometry(15.2, 3.9), galMat);
    signB.position.set(0, 6.2, -0.58); signB.rotation.y = Math.PI; gal.add(signB);
  }

  // =========================================================================
  // 5. ФМР (ФЕСТИВАЛЬНЫЙ · ул. Атарбекова / Монтажников) GATEWAY STELE
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-7162.0, -5712.0, 0);
    const fmr = new THREE.Group();
    fmr.position.set(wx, wy, wz);
    fmr.rotation.y = 0.35;
    group.add(fmr);

    const fmrTex = makeSignTex(512, 256, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#3a1a5e'); g.addColorStop(1, '#782664');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#ffbe55'; ctx.lineWidth = 8; ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 44px -apple-system, sans-serif';
      ctx.fillText('ФЕСТИВАЛЬНЫЙ (ФМР)', w * 0.5, 92, w - 36);
      ctx.fillStyle = '#ffe298'; ctx.font = '700 24px -apple-system, sans-serif';
      ctx.fillText('УЛ. АТАРБЕКОВА · МОНТАЖНИКОВ · ДЗЕРЖИНСКОГО', w * 0.5, 168, w - 36);
    });
    const fmrMat = new THREE.MeshStandardMaterial({
      map: fmrTex, emissive: 0xffffff, emissiveMap: fmrTex, emissiveIntensity: 0.62, roughness: 0.52,
    });
    emissiveMats.push(fmrMat);

    const base = new THREE.Mesh(new THREE.BoxGeometry(8.8, 1.3, 1.1), darkSteel);
    base.position.y = 0.65; fmr.add(base);
    const board = new THREE.Mesh(new THREE.BoxGeometry(8.4, 4.0, 0.52), darkSteel);
    board.position.y = 3.3; board.castShadow = true; fmr.add(board);
    const faceF = new THREE.Mesh(new THREE.PlaneGeometry(8.0, 3.6), fmrMat);
    faceF.position.set(0, 3.3, 0.28); fmr.add(faceF);
    const faceB = new THREE.Mesh(new THREE.PlaneGeometry(8.0, 3.6), fmrMat);
    faceB.position.set(0, 3.3, -0.28); faceB.rotation.y = Math.PI; fmr.add(faceB);
    for (const sx of [-5.8, 5.8]) {
      const sp = createRealisticBlueSpruce(0.95, sx);
      sp.position.set(sx, 0, 0); fmr.add(sp);
    }
  }

  // =========================================================================
  // 6. ГМР (ГИДРОСТРОЙ · ул. Благоева) BOULEVARD STELE & FOUNTAIN
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(2192.0, 682.0, 0);
    const gmr = new THREE.Group();
    gmr.position.set(wx, wy, wz);
    gmr.rotation.y = -0.28;
    group.add(gmr);

    const gmrTex = makeSignTex(512, 256, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#143c44'); g.addColorStop(1, '#246652');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#72f0b8'; ctx.lineWidth = 8; ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 44px -apple-system, sans-serif';
      ctx.fillText('ГИДРОСТРОЙ (ГМР)', w * 0.5, 92, w - 36);
      ctx.fillStyle = '#98ffd0'; ctx.font = '700 24px -apple-system, sans-serif';
      ctx.fillText('УЛ. БЛАГОЕВА · АВТОЛЮБИТЕЛЕЙ · СТАРАЯ КУБАНЬ', w * 0.5, 168, w - 36);
    });
    const gmrMat = new THREE.MeshStandardMaterial({
      map: gmrTex, emissive: 0xffffff, emissiveMap: gmrTex, emissiveIntensity: 0.62, roughness: 0.52,
    });
    emissiveMats.push(gmrMat);

    const base = new THREE.Mesh(new THREE.BoxGeometry(8.6, 1.3, 1.1), darkSteel);
    base.position.y = 0.65; gmr.add(base);
    const board = new THREE.Mesh(new THREE.BoxGeometry(8.2, 4.0, 0.52), darkSteel);
    board.position.y = 3.3; board.castShadow = true; gmr.add(board);
    const faceF = new THREE.Mesh(new THREE.PlaneGeometry(7.8, 3.6), gmrMat);
    faceF.position.set(0, 3.3, 0.28); gmr.add(faceF);
    const faceB = new THREE.Mesh(new THREE.PlaneGeometry(7.8, 3.6), gmrMat);
    faceB.position.set(0, 3.3, -0.28); faceB.rotation.y = Math.PI; gmr.add(faceB);
  }

  // =========================================================================
  // 7. ТРК «КРАСНАЯ ПЛОЩАДЬ» MEGA-MALL LED TOWER (ул. Дзержинского, 100)
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-5736.0, -10316.0, 0);
    const kp = new THREE.Group();
    kp.position.set(wx, wy, wz);
    kp.rotation.y = -0.36;
    group.add(kp);

    const kpTex = makeSignTex(256, 768, (ctx, w, h) => {
      ctx.fillStyle = '#18101c'; ctx.fillRect(0, 0, w, h);
      const bands = [
        { y: 18,  h: 210, bg: '#c81c2e', fg: '#ffffff', title: 'КРАСНАЯ',  sub: 'ПЛОЩАДЬ · МЕГАЦЕНТР' },
        { y: 244, h: 118, bg: '#222b3e', fg: '#ffd978', title: 'КИНОЦЕНТР', sub: 'МОНИТОР · 7 ЗАЛОВ' },
        { y: 378, h: 118, bg: '#1662a8', fg: '#ffffff', title: 'КАТОК',     sub: 'ЛЕДОВАЯ АРЕНА' },
        { y: 512, h: 118, bg: '#e87824', fg: '#ffffff', title: 'МАГНИТ',    sub: 'СЕМЕЙНЫЙ · 500 МАГАЗИНОВ' },
        { y: 646, h: 104, bg: '#1c2432', fg: '#8ef0ff', title: 'ДЗЕРЖИНСКОГО', sub: 'КРАСНОДАР · 100' },
      ];
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const b of bands) {
        ctx.fillStyle = b.bg; ctx.fillRect(14, b.y, w - 28, b.h);
        ctx.fillStyle = b.fg;
        ctx.font = b.title.length <= 7 ? '900 40px -apple-system, sans-serif' : '900 28px -apple-system, sans-serif';
        ctx.fillText(b.title, w * 0.5, b.y + b.h * 0.42, w - 40);
        ctx.font = '700 18px -apple-system, sans-serif';
        ctx.fillText(b.sub, w * 0.5, b.y + b.h * 0.76, w - 40);
      }
    });
    const kpMat = new THREE.MeshStandardMaterial({
      map: kpTex, emissive: 0xffffff, emissiveMap: kpTex, emissiveIntensity: 0.68, roughness: 0.50,
    });
    emissiveMats.push(kpMat);

    const tower = new THREE.Mesh(new THREE.BoxGeometry(4.6, 19.5, 1.4), darkSteel);
    tower.position.y = 9.75; tower.castShadow = true; kp.add(tower);
    const f1 = new THREE.Mesh(new THREE.PlaneGeometry(4.3, 18.6), kpMat);
    f1.position.set(0, 9.75, 0.72); kp.add(f1);
    const f2 = new THREE.Mesh(new THREE.PlaneGeometry(4.3, 18.6), kpMat);
    f2.position.set(0, 9.75, -0.72); f2.rotation.y = Math.PI; kp.add(f2);
    for (const sx of [-6.0, 6.0]) {
      const sp = createRealisticBlueSpruce(1.12, sx);
      sp.position.set(sx, 0, 0); kp.add(sp);
    }
  }

  // =========================================================================
  // 8. ЖК «ПАНОРАМА» & ГУБЕРНСКИЙ BOULEVARD STELE (Восточно-Кругликовская)
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-1642.0, -5342.0, 0);
    const pan = new THREE.Group();
    pan.position.set(wx, wy, wz);
    pan.rotation.y = 0.08;
    group.add(pan);

    const panTex = makeSignTex(512, 256, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#12382a'); g.addColorStop(1, '#1d6644');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#ffd668'; ctx.lineWidth = 8; ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 44px -apple-system, sans-serif';
      ctx.fillText('ЖК ПАНОРАМА · ГУБЕРНСКИЙ', w * 0.5, 92, w - 36);
      ctx.fillStyle = '#ffe89c'; ctx.font = '700 24px -apple-system, sans-serif';
      ctx.fillText('40-ЛЕТИЯ ПОБЕДЫ · ВОСТОЧНО-КРУГЛИКОВСКАЯ', w * 0.5, 168, w - 36);
    });
    const panMat = new THREE.MeshStandardMaterial({
      map: panTex, emissive: 0xffffff, emissiveMap: panTex, emissiveIntensity: 0.62, roughness: 0.52,
    });
    emissiveMats.push(panMat);

    const base = new THREE.Mesh(new THREE.BoxGeometry(8.8, 1.3, 1.1), darkSteel);
    base.position.y = 0.65; pan.add(base);
    const board = new THREE.Mesh(new THREE.BoxGeometry(8.4, 4.0, 0.52), darkSteel);
    board.position.y = 3.3; board.castShadow = true; pan.add(board);
    const faceF = new THREE.Mesh(new THREE.PlaneGeometry(8.0, 3.6), panMat);
    faceF.position.set(0, 3.3, 0.28); pan.add(faceF);
    const faceB = new THREE.Mesh(new THREE.PlaneGeometry(8.0, 3.6), panMat);
    faceB.position.set(0, 3.3, -0.28); faceB.rotation.y = Math.PI; pan.add(faceB);
  }

  // =========================================================================
  // 9. ПАРК 30-ЛЕТИЯ ПОБЕДЫ (Затон · Памятный танк Т-34 на постаменте)
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-7978.0, 155.0, 0);
    const pb = new THREE.Group();
    pb.position.set(wx, wy, wz);
    pb.rotation.y = 0.42;
    group.add(pb);

    const redGranite = new THREE.MeshStandardMaterial({ color: 0x6b2c2a, roughness: 0.44, metalness: 0.14 });
    const oliveArmor = new THREE.MeshStandardMaterial({ color: 0x3b4d32, roughness: 0.62, metalness: 0.28 });
    const trackMat = new THREE.MeshStandardMaterial({ color: 0x1e2226, roughness: 0.85 });

    const ped1 = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.65, 9.6), creamTrim);
    ped1.position.y = 0.32; pb.add(ped1);
    const ped2 = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.2, 6.8), redGranite);
    ped2.position.y = 1.7; ped2.castShadow = true; pb.add(ped2);

    // Stylized T-34 monument tank silhouette perched on pedestal
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.82, 5.4), oliveArmor);
    hull.position.set(0, 3.35, 0); hull.castShadow = true; pb.add(hull);
    for (const tx of [-1.25, 1.25]) {
      const tr = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.72, 5.2), trackMat);
      tr.position.set(tx, 3.12, 0); pb.add(tr);
    }
    const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 1.05, 0.72, 10), oliveArmor);
    turret.position.set(0, 4.05, -0.3); turret.castShadow = true; pb.add(turret);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 3.4, 8), oliveArmor);
    barrel.rotation.x = Math.PI * 0.5 - 0.10;
    barrel.position.set(0, 4.22, -2.4); pb.add(barrel);

    const pbTex = makeSignTex(512, 144, (ctx, w, h) => {
      ctx.fillStyle = '#5a1e22'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#f5c842'; ctx.lineWidth = 6; ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.fillStyle = '#fff5e0'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 36px -apple-system, sans-serif';
      ctx.fillText('ПАРК 30-ЛЕТИЯ ПОБЕДЫ', w * 0.5, 54);
      ctx.fillStyle = '#ffd978'; ctx.font = '700 20px -apple-system, sans-serif';
      ctx.fillText('МУЗЕЙ БОЕВОЙ СЛАВЫ · ЗАТОН', w * 0.5, 102);
    });
    const pbMat = new THREE.MeshStandardMaterial({ map: pbTex, emissive: 0xffffff, emissiveMap: pbTex, emissiveIntensity: 0.5, roughness: 0.55 });
    emissiveMats.push(pbMat);
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 1.15), pbMat);
    plaque.position.set(0, 1.75, 3.42); pb.add(plaque);
  }

  // =========================================================================
  // 10. БОТАНИЧЕСКИЙ САД ИМ. КОСЕНКО (ДЕНДРАРИЙ · КубГАУ, ул. Калинина)
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-9855.0, -3955.0, 0);
    const bg = new THREE.Group();
    bg.position.set(wx, wy, wz);
    bg.rotation.y = 0.25;
    group.add(bg);

    const bgTex = makeSignTex(512, 160, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, '#144428'); g.addColorStop(1, '#267844');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#ffd978'; ctx.lineWidth = 6; ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 38px -apple-system, sans-serif';
      ctx.fillText('БОТАНИЧЕСКИЙ САД', w * 0.5, 58);
      ctx.fillStyle = '#d4ffbe'; ctx.font = '700 22px -apple-system, sans-serif';
      ctx.fillText('ДЕНДРАРИЙ ИМ. КОСЕНКО · КУБГАУ', w * 0.5, 114);
    });
    const bgMat = new THREE.MeshStandardMaterial({ map: bgTex, emissive: 0xffffff, emissiveMap: bgTex, emissiveIntensity: 0.54, roughness: 0.55 });
    emissiveMats.push(bgMat);

    for (const px of [-5.2, 5.2]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.95, 5.4, 0.95), whiteStone);
      col.position.set(px, 2.7, 0); col.castShadow = true; bg.add(col);
      const sp = createRealisticBlueSpruce(1.15, px);
      sp.position.set(px * 1.45, 0, 0); bg.add(sp);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(11.8, 2.4, 0.9), whiteStone);
    lintel.position.y = 5.6; lintel.castShadow = true; bg.add(lintel);
    const f1 = new THREE.Mesh(new THREE.PlaneGeometry(10.8, 2.0), bgMat);
    f1.position.set(0, 5.6, 0.47); bg.add(f1);
    const f2 = new THREE.Mesh(new THREE.PlaneGeometry(10.8, 2.0), bgMat);
    f2.position.set(0, 5.6, -0.47); f2.rotation.y = Math.PI; bg.add(f2);
  }

  // =========================================================================
  // 11. OZ МОЛЛ FUTURISTIC SPACESHIP PYLON & WING PORTAL (М-4 «Дон» / Крылатая)
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(5168.0, -702.0, 0);
    const oz = new THREE.Group();
    oz.position.set(wx, wy, wz);
    oz.rotation.y = -0.47;
    group.add(oz);

    const ozSilver = new THREE.MeshStandardMaterial({ color: 0xd2dae4, roughness: 0.24, metalness: 0.78 });
    const ozOrange = new THREE.MeshStandardMaterial({ color: 0xff6b1a, emissive: 0xff5208, emissiveIntensity: 0.55, roughness: 0.32 });
    emissiveMats.push(ozOrange);

    // Swept futuristic wing arch (signature Foster+Partners OZ Mall spaceship silhouette!)
    const wing = new THREE.Mesh(new THREE.BoxGeometry(22.0, 1.35, 6.2), ozSilver);
    wing.position.set(0, 7.6, 0); wing.rotation.z = 0.06; wing.castShadow = true; oz.add(wing);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(22.4, 0.38, 6.4), ozOrange);
    trim.position.set(0, 7.0, 0); trim.rotation.z = 0.06; oz.add(trim);
    for (const px of [-8.8, 8.8]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.72, 7.6, 10), ozSilver);
      col.position.set(px, 3.8, 0); col.castShadow = true; oz.add(col);
    }

    const ozTex = makeSignTex(512, 160, (ctx, w, h) => {
      ctx.fillStyle = '#141822'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ff6618'; ctx.fillRect(0, 0, 140, h);
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 72px -apple-system, sans-serif';
      ctx.fillText('OZ', 70, h * 0.52);
      ctx.textAlign = 'left';
      ctx.font = '900 44px -apple-system, sans-serif';
      ctx.fillText('МОЛЛ · КРАСНОДАР', 162, 58, w - 180);
      ctx.fillStyle = '#ffb870'; ctx.font = '700 22px -apple-system, sans-serif';
      ctx.fillText('М-4 «ДОН» · КАТОК · КИНО · АЭРОПОРТ', 162, 114, w - 180);
    });
    const ozMat = new THREE.MeshStandardMaterial({ map: ozTex, emissive: 0xffffff, emissiveMap: ozTex, emissiveIntensity: 0.68, roughness: 0.48 });
    emissiveMats.push(ozMat);
    const signF = new THREE.Mesh(new THREE.PlaneGeometry(16.0, 3.6), ozMat);
    signF.position.set(0, 9.8, 0.35); oz.add(signF);
    const signB = new THREE.Mesh(new THREE.PlaneGeometry(16.0, 3.6), ozMat);
    signB.position.set(0, 9.8, -0.35); signB.rotation.y = Math.PI; oz.add(signB);
  }

  // =========================================================================
  // 12. БАСКЕТ-ХОЛЛ · ГОРОД СПОРТА (ул. Пригородная / Дзержинского)
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-5596.0, -11292.0, 0);
    const bh = new THREE.Group();
    bh.position.set(wx, wy, wz);
    bh.rotation.y = 0.15;
    group.add(bh);

    const ballMat = new THREE.MeshStandardMaterial({ color: 0xe86420, roughness: 0.45, metalness: 0.12 });
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.1, 1.4, 16), creamTrim);
    ped.position.y = 0.7; bh.add(ped);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(2.2, 18, 14), ballMat);
    ball.position.y = 3.6; ball.castShadow = true; bh.add(ball);

    const bhTex = makeSignTex(512, 160, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, '#8c1428'); g.addColorStop(0.5, '#163c78'); g.addColorStop(1, '#125c36');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#ff9c38'; ctx.lineWidth = 6; ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 44px -apple-system, sans-serif';
      ctx.fillText('БАСКЕТ-ХОЛЛ · АРЕНА', w * 0.5, 58);
      ctx.fillStyle = '#ffe298'; ctx.font = '700 22px -apple-system, sans-serif';
      ctx.fillText('ЛОКОМОТИВ-КУБАНЬ · ГОРОД СПОРТА', w * 0.5, 114);
    });
    const bhMat = new THREE.MeshStandardMaterial({ map: bhTex, emissive: 0xffffff, emissiveMap: bhTex, emissiveIntensity: 0.65, roughness: 0.5 });
    emissiveMats.push(bhMat);
    const board = new THREE.Mesh(new THREE.BoxGeometry(12.6, 3.8, 0.55), darkSteel);
    board.position.set(0, 8.2, 0); bh.add(board);
    const bf = new THREE.Mesh(new THREE.PlaneGeometry(12.0, 3.4), bhMat);
    bf.position.set(0, 8.2, 0.30); bh.add(bf);
    const bb = new THREE.Mesh(new THREE.PlaneGeometry(12.0, 3.4), bhMat);
    bb.position.set(0, 8.2, -0.30); bb.rotation.y = Math.PI; bh.add(bb);
  }

  // =========================================================================
  // 13. ЖК «НЕМЕЦКАЯ ДЕРЕВНЯ» (Bavarian Rathaus Clock Tower & Europa Square)
  // =========================================================================
  {
    const [wx, wy, wz] = toWorld(-11284.0, -7622.0, 0);
    const nd = new THREE.Group();
    nd.position.set(wx, wy, wz);
    nd.rotation.y = -0.38;
    group.add(nd);

    const timber = new THREE.MeshStandardMaterial({ color: 0x4b2c1e, roughness: 0.78 });
    const slateRoof = new THREE.MeshStandardMaterial({ color: 0x2c3442, roughness: 0.55, metalness: 0.25 });
    const clockFace = new THREE.MeshStandardMaterial({
      color: 0xfff4d8, emissive: 0xffd278, emissiveIntensity: 0.75, roughness: 0.3,
    });
    emissiveMats.push(clockFace);

    // Classic Bavarian half-timbered clock tower
    const base = new THREE.Mesh(new THREE.BoxGeometry(6.8, 12.0, 6.8), whiteStone);
    base.position.y = 6.0; base.castShadow = true; nd.add(base);
    // Decorative dark timber beams
    for (const yBeam of [3.5, 7.2, 10.8]) {
      const bm = new THREE.Mesh(new THREE.BoxGeometry(7.05, 0.36, 7.05), timber);
      bm.position.y = yBeam; nd.add(bm);
    }
    const belfry = new THREE.Mesh(new THREE.BoxGeometry(5.6, 5.2, 5.6), whiteStone);
    belfry.position.y = 14.6; belfry.castShadow = true; nd.add(belfry);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(4.4, 9.6, 4), slateRoof);
    spire.rotation.y = Math.PI * 0.25;
    spire.position.y = 22.0; spire.castShadow = true; nd.add(spire);
    // Glowing clock faces on 4 sides
    for (let s = 0; s < 4; s++) {
      const cg = new THREE.Group();
      cg.rotation.y = (s * Math.PI) / 2;
      const cf = new THREE.Mesh(new THREE.CircleGeometry(1.15, 16), clockFace);
      cf.position.set(0, 14.6, 2.86);
      cg.add(cf);
      nd.add(cg);
    }

    const ndTex = makeSignTex(512, 144, (ctx, w, h) => {
      ctx.fillStyle = '#2d1c16'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#e8c068'; ctx.lineWidth = 6; ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.fillStyle = '#fff5e2'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 38px -apple-system, sans-serif';
      ctx.fillText('НЕМЕЦКАЯ ДЕРЕВНЯ', w * 0.5, 54);
      ctx.fillStyle = '#f2cc78'; ctx.font = '700 20px -apple-system, sans-serif';
      ctx.fillText('ЕВРОПЕЯ · РАТУША · ЛЕБЕДИНОЕ ОЗЕРО', w * 0.5, 102);
    });
    const ndMat = new THREE.MeshStandardMaterial({ map: ndTex, emissive: 0xffffff, emissiveMap: ndTex, emissiveIntensity: 0.58, roughness: 0.52 });
    emissiveMats.push(ndMat);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 1.75), ndMat);
    sign.position.set(0, 5.2, 3.46); nd.add(sign);
  }

  // =========================================================================
  // 14. МЕЖДУНАРОДНЫЙ АЭРОПОРТ КРАСНОДАР (ПАШКОВСКИЙ · KRR) + LIVE JETLINER!
  // =========================================================================
  let radarDish = null;
  let flyingJet = null;
  {
    // Helper to build a sleek 32m Boeing 737 / A320 Krasnodar passenger jetliner
    const buildAirliner = (liveryHex = 0x1652a8) => {
      const plane = new THREE.Group();
      const fuseMat = new THREE.MeshStandardMaterial({ color: 0xf4f7fb, roughness: 0.28, metalness: 0.35 });
      const bellyMat = new THREE.MeshStandardMaterial({ color: liveryHex, roughness: 0.32, metalness: 0.42 });
      const wingMat = new THREE.MeshStandardMaterial({ color: 0xd8e0ea, roughness: 0.38, metalness: 0.48 });
      const winMat = new THREE.MeshStandardMaterial({ color: 0x152236, roughness: 0.14, metalness: 0.85 });
      const engMat = new THREE.MeshStandardMaterial({ color: 0x262d38, roughness: 0.45, metalness: 0.72 });

      // Fuselage aligned along -Z (forward nose at -16, tail at +16)
      const body = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 24.0, 16), fuseMat);
      body.rotation.x = Math.PI * 0.5; body.position.y = 3.2; body.castShadow = true; plane.add(body);
      const nose = new THREE.Mesh(new THREE.SphereGeometry(1.75, 14, 10), fuseMat);
      nose.scale.set(1, 0.92, 2.2); nose.position.set(0, 3.05, -12.0); plane.add(nose);
      const cockpit = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.65, 1.6), winMat);
      cockpit.position.set(0, 3.72, -13.1); plane.add(cockpit);
      const tailCone = new THREE.Mesh(new THREE.ConeGeometry(1.75, 6.2, 14), fuseMat);
      tailCone.rotation.x = Math.PI * 0.5; tailCone.position.set(0, 3.45, 15.1); plane.add(tailCone);

      // Swept main wings + winglets + twin underwing turbofan engines
      for (const side of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(13.5, 0.34, 4.0), wingMat);
        wing.position.set(side * 7.2, 2.65, -0.4);
        wing.rotation.y = side * -0.34;
        wing.rotation.z = side * 0.05;
        wing.castShadow = true;
        plane.add(wing);
        const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.7, 1.4), bellyMat);
        winglet.position.set(side * 13.7, 3.65, 2.0);
        winglet.rotation.z = side * -0.22;
        plane.add(winglet);
        const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.78, 3.2, 12), bellyMat);
        eng.rotation.x = Math.PI * 0.5;
        eng.position.set(side * 4.8, 1.75, -1.6);
        plane.add(eng);
        const intake = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.25, 12), engMat);
        intake.rotation.x = Math.PI * 0.5;
        intake.position.set(side * 4.8, 1.75, -3.22);
        plane.add(intake);
      }

      // Vertical stabilizer (Kuban blue livery fin) + horizontal tailplanes
      const vFin = new THREE.Mesh(new THREE.BoxGeometry(0.32, 6.4, 4.2), bellyMat);
      vFin.position.set(0, 6.8, 13.6);
      vFin.rotation.x = -0.32;
      vFin.castShadow = true;
      plane.add(vFin);
      const hStab = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.24, 2.4), wingMat);
      hStab.position.set(0, 3.6, 14.5);
      plane.add(hStab);

      // Wingtip nav lights (red port / green starboard) + white landing nose light
      const navL = new THREE.Mesh(new THREE.SphereGeometry(0.28, 6, 6), new THREE.MeshBasicMaterial({ color: 0xff2838 }));
      navL.position.set(-13.8, 3.0, 2.0); plane.add(navL);
      const navR = new THREE.Mesh(new THREE.SphereGeometry(0.28, 6, 6), new THREE.MeshBasicMaterial({ color: 0x26f57a }));
      navR.position.set(13.8, 3.0, 2.0); plane.add(navR);
      const noseLight = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfff8dc }));
      noseLight.position.set(0, 2.3, -15.4); plane.add(noseLight);

      return plane;
    };

    // Airport Terminal Welcome Arch & ATC Control Tower at real KRR Terminal forecourt (6645, -2965)
    const [tx, ty, tz] = toWorld(6648.0, -2965.0, 0);
    const krr = new THREE.Group();
    krr.position.set(tx, ty, tz);
    krr.rotation.y = 1.57;
    group.add(krr);

    const krrTex = makeSignTex(512, 160, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, '#0a1f44'); g.addColorStop(0.5, '#133e84'); g.addColorStop(1, '#0c2854');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#62e0ff'; ctx.lineWidth = 6; ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 40px -apple-system, sans-serif';
      ctx.fillText('АЭРОПОРТ КРАСНОДАР · KRR', w * 0.5, 58, w - 30);
      ctx.fillStyle = '#ffd978'; ctx.font = '700 22px -apple-system, sans-serif';
      ctx.fillText('МЕЖДУНАРОДНЫЙ ТЕРМИНАЛ · ВПП 05L / 23R', w * 0.5, 114, w - 30);
    });
    const krrMat = new THREE.MeshStandardMaterial({ map: krrTex, emissive: 0xffffff, emissiveMap: krrTex, emissiveIntensity: 0.72, roughness: 0.45 });
    emissiveMats.push(krrMat);

    const portal = new THREE.Mesh(new THREE.BoxGeometry(18.0, 4.0, 1.1), darkSteel);
    portal.position.y = 7.4; portal.castShadow = true; krr.add(portal);
    for (const px of [-7.8, 7.8]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.58, 5.6, 10), darkSteel);
      col.position.set(px, 2.8, 0); krr.add(col);
    }
    const sf = new THREE.Mesh(new THREE.PlaneGeometry(17.2, 3.5), krrMat);
    sf.position.set(0, 7.4, 0.58); krr.add(sf);
    const sb = new THREE.Mesh(new THREE.PlaneGeometry(17.2, 3.5), krrMat);
    sb.position.set(0, 7.4, -0.58); sb.rotation.y = Math.PI; krr.add(sb);

    // ATC Control Tower with glass cab & rotating radar dish!
    const atc = new THREE.Group();
    atc.position.set(-22, 0, -18);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.6, 26, 10), whiteStone);
    shaft.position.y = 13; shaft.castShadow = true; atc.add(shaft);
    const cab = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 3.6, 4.5, 12), new THREE.MeshStandardMaterial({ color: 0x2a6696, roughness: 0.16, metalness: 0.78 }));
    cab.position.y = 28.0; atc.add(cab);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.4, 0.9, 12), darkSteel);
    roof.position.y = 30.6; atc.add(roof);
    radarDish = new THREE.Group();
    radarDish.position.y = 32.4;
    const dish = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.1, 0.25), new THREE.MeshStandardMaterial({ color: 0xff9d2e, roughness: 0.4, metalness: 0.5 }));
    radarDish.add(dish);
    atc.add(radarDish);
    krr.add(atc);

    // Parked airliner right on the apron visible from Terminal & Runway 05L!
    const [px1, py1, pz1] = toWorld(6935.0, -2790.0, 0);
    const parkedJet = buildAirliner(0x1652a8);
    parkedJet.position.set(px1, py1, pz1);
    parkedJet.rotation.y = 0.65;
    group.add(parkedJet);

    // Illuminated Runway 05L/23R Edge Lights (p0: 6822.7,-2411.7 -> p1: 8554.6,-3731.8, len=2178m)
    const r0x = 6822.7, r0z = -2411.7, r1x = 8554.6, r1z = -3731.8;
    const rdx = r1x - r0x, rdz = r1z - r0z, rLen = Math.hypot(rdx, rdz);
    const ux = rdx / rLen, uz = rdz / rLen;
    const nx = -uz, nz = ux;
    const edgeLightMat = new THREE.MeshBasicMaterial({ color: 0xffe8a8 });
    const greenThreshMat = new THREE.MeshBasicMaterial({ color: 0x28ff88 });
    const lightGeo = new THREE.SphereGeometry(0.45, 6, 6);
    const rwLights = new THREE.Group();
    for (let d = 0; d <= rLen; d += 72) {
      const mat = (d < 80 || d > rLen - 80) ? greenThreshMat : edgeLightMat;
      for (const side of [-19.5, 19.5]) {
        const lx = r0x + ux * d + nx * side;
        const lz = r0z + uz * d + nz * side;
        const [wx, wy, wz] = toWorld(lx, lz, 0.55);
        const m = new THREE.Mesh(lightGeo, mat);
        m.position.set(wx, wy, wz);
        rwLights.add(m);
      }
    }
    group.add(rwLights);

    // Live animated passenger jetliner taking off from Runway 05L & climbing over Krasnodar!
    flyingJet = buildAirliner(0xc82432);
    group.add(flyingJet);
  }

  // =========================================================================
  // 15. МЕГА АДЫГЕЯ-КУБАНЬ & ЯБЛОНОВСКИЙ МОСТ (За рекой Кубань)
  // =========================================================================
  {
    // MEGA Adygeya-Kuban iconic yellow/navy shopping portal
    const [mx, my, mz] = toWorld(-9595.0, -562.0, 0);
    const mega = new THREE.Group();
    mega.position.set(mx, my, mz);
    mega.rotation.y = 0.55;
    group.add(mega);

    const megaTex = makeSignTex(256, 768, (ctx, w, h) => {
      ctx.fillStyle = '#0e2548'; ctx.fillRect(0, 0, w, h);
      const bands = [
        { y: 18,  h: 210, bg: '#f6c418', fg: '#0e2242', title: 'МЕГА',    sub: 'АДЫГЕЯ-КУБАНЬ' },
        { y: 244, h: 120, bg: '#1666c4', fg: '#ffffff', title: 'АШАН',    sub: 'ГИПЕРМАРКЕТ' },
        { y: 380, h: 120, bg: '#228b3c', fg: '#ffffff', title: 'ЛЕМАНА ПРО', sub: 'ДОМ И САД' },
        { y: 516, h: 120, bg: '#d6323c', fg: '#ffffff', title: 'ФУД-ПАРК',sub: 'КИНО · КАТОК' },
        { y: 652, h: 98,  bg: '#1c2a40', fg: '#92f0ff', title: 'НОВАЯ АДЫГЕЯ', sub: 'ТУРГЕНЕВСКОЕ Ш.' },
      ];
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const b of bands) {
        ctx.fillStyle = b.bg; ctx.fillRect(14, b.y, w - 28, b.h);
        ctx.fillStyle = b.fg;
        ctx.font = b.title.length <= 6 ? '900 48px -apple-system, sans-serif' : '900 28px -apple-system, sans-serif';
        ctx.fillText(b.title, w * 0.5, b.y + b.h * 0.42, w - 36);
        ctx.font = '700 18px -apple-system, sans-serif';
        ctx.fillText(b.sub, w * 0.5, b.y + b.h * 0.76, w - 36);
      }
    });
    const megaMat = new THREE.MeshStandardMaterial({ map: megaTex, emissive: 0xffffff, emissiveMap: megaTex, emissiveIntensity: 0.68, roughness: 0.48 });
    emissiveMats.push(megaMat);

    const tower = new THREE.Mesh(new THREE.BoxGeometry(4.8, 20.0, 1.4), darkSteel);
    tower.position.y = 10.0; tower.castShadow = true; mega.add(tower);
    const mf1 = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 19.2), megaMat);
    mf1.position.set(0, 10.0, 0.72); mega.add(mf1);
    const mf2 = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 19.2), megaMat);
    mf2.position.set(0, 10.0, -0.72); mf2.rotation.y = Math.PI; mega.add(mf2);

    // Yablonovsky Bridge South Entrance Stele (Республика Адыгея)
    const [yx, yy, yz] = toWorld(-7456.0, 362.0, 0);
    const yab = new THREE.Group();
    yab.position.set(yx, yy, yz);
    yab.rotation.y = 0.25;
    group.add(yab);
    const yabTex = makeSignTex(512, 256, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#0f542c'); g.addColorStop(1, '#1c7a42');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#ffd258'; ctx.lineWidth = 8; ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.fillStyle = '#ffd970'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 40px -apple-system, sans-serif';
      ctx.fillText('ЯБЛОНОВСКИЙ МОСТ', w * 0.5, 90, w - 36);
      ctx.fillStyle = '#ffffff'; ctx.font = '700 24px -apple-system, sans-serif';
      ctx.fillText('РЕСПУБЛИКА АДЫГЕЯ · НОВАЯ АДЫГЕЯ', w * 0.5, 166, w - 36);
    });
    const yabMat = new THREE.MeshStandardMaterial({ map: yabTex, emissive: 0xffffff, emissiveMap: yabTex, emissiveIntensity: 0.62, roughness: 0.50 });
    emissiveMats.push(yabMat);
    const yb = new THREE.Mesh(new THREE.BoxGeometry(8.4, 4.0, 0.52), darkSteel);
    yb.position.y = 3.2; yab.add(yb);
    const yf = new THREE.Mesh(new THREE.PlaneGeometry(8.0, 3.6), yabMat);
    yf.position.set(0, 3.2, 0.28); yab.add(yf);
    const yback = new THREE.Mesh(new THREE.PlaneGeometry(8.0, 3.6), yabMat);
    yback.position.set(0, 3.2, -0.28); yback.rotation.y = Math.PI; yab.add(yback);
  }

  // =========================================================================
  // 16. КРАСНОДАРСКОЕ ВОДОХРАНИЛИЩЕ («КУБАНСКОЕ МОРЕ») LIGHTHOUSE & STELE
  // =========================================================================
  {
    const [kx, ky, kz] = toWorld(4718.0, 1242.0, 0);
    const sea = new THREE.Group();
    sea.position.set(kx, ky, kz);
    sea.rotation.y = -1.42;
    group.add(sea);

    const lhTower = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.8, 14.0, 14), whiteStone);
    lhTower.position.set(7.5, 7.0, 0); lhTower.castShadow = true; sea.add(lhTower);
    const lhBand = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.48, 3.2, 14), new THREE.MeshStandardMaterial({ color: 0xd82834, roughness: 0.45 }));
    lhBand.position.set(7.5, 9.2, 0); sea.add(lhBand);
    const lhLamp = new THREE.Mesh(new THREE.SphereGeometry(0.85, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe488 }));
    lhLamp.position.set(7.5, 14.6, 0); sea.add(lhLamp);

    const seaTex = makeSignTex(512, 224, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#0a2d5a'); g.addColorStop(1, '#146696');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#70e8ff'; ctx.lineWidth = 7; ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 36px -apple-system, sans-serif';
      ctx.fillText('КУБАНСКОЕ МОРЕ', w * 0.5, 78);
      ctx.fillStyle = '#a4f2ff'; ctx.font = '700 22px -apple-system, sans-serif';
      ctx.fillText('КРАСНОДАРСКОЕ ВОДОХРАНИЛИЩЕ · ДАМБА', w * 0.5, 150, w - 32);
    });
    const seaMat = new THREE.MeshStandardMaterial({ map: seaTex, emissive: 0xffffff, emissiveMap: seaTex, emissiveIntensity: 0.65, roughness: 0.48 });
    emissiveMats.push(seaMat);
    const sb = new THREE.Mesh(new THREE.BoxGeometry(8.6, 3.8, 0.52), darkSteel);
    sb.position.y = 3.2; sea.add(sb);
    const sf = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 3.4), seaMat);
    sf.position.set(0, 3.2, 0.28); sea.add(sf);
    const sbk = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 3.4), seaMat);
    sbk.position.set(0, 3.2, -0.28); sbk.rotation.y = Math.PI; sea.add(sbk);
  }

  // =========================================================================
  // 17. KRASNODAR DIGITAL LED MEDIA BILLBOARDS (6 Iconic Avenue Screens!)
  // =========================================================================
  const BILLBOARDS = [
    { px: -690.0,   pz: -895.0,   yaw: 1.18, bg1: '#0a2e22', bg2: '#146c3e', accent: '#68ff9a', title: 'ФК КРАСНОДАР · МАТЧ ДНЯ', sub: 'СТАДИОН · ПАРК ГАЛИЦКОГО · 123' },
    { px: -4435.0,  pz: -3212.0,  yaw: 1.38, bg1: '#2a1246', bg2: '#7a205c', accent: '#ffbe55', title: 'НОЧНОЙ КРАСНОДАР 1:1', sub: 'УЛИЧНЫЕ ДУЭЛИ (K) · ДРИФТ-ЗОНЫ' },
    { px: -6160.0,  pz: -3480.0,  yaw: -0.23, bg1: '#0c244a', bg2: '#185496', accent: '#6eeeff', title: 'ТРЦ ГАЛЕРЕЯ · ЦЕНТР', sub: 'УЛ. КРАСНАЯ · КИНО · ШОПИНГ' },
    { px: -1785.0,  pz: -3955.0,  yaw: 0.87, bg1: '#142a20', bg2: '#245e40', accent: '#ffd978', title: 'ЯПОНСКИЙ САД · ПАРК ОБЛАКОВ', sub: 'ВОСТОЧНО-КРУГЛИКОВСКАЯ · ВХОД' },
    { px: -6458.0,  pz: -6800.0,  yaw: 2.82, bg1: '#3a1420', bg2: '#9a2034', accent: '#ffe078', title: 'ТРК КРАСНАЯ ПЛОЩАДЬ →', sub: '500 МАГАЗИНОВ · БАСКЕТ-ХОЛЛ 2 КМ' },
    { px: 1968.0,   pz: -3262.0,  yaw: -1.43, bg1: '#0d2240', bg2: '#164c8c', accent: '#62f0ff', title: 'АЭРОПОРТ КРАСНОДАР · KRR →', sub: 'МЕЖДУНАРОДНЫЙ ТЕРМИНАЛ · ВПП 3 КМ' },
  ];
  for (const bb of BILLBOARDS) {
    const [bx, by, bz] = toWorld(bb.px, bb.pz, 0);
    const g = new THREE.Group();
    g.position.set(bx, by, bz);
    g.rotation.y = bb.yaw;
    // Offset cleanly off roadway shoulder (+10.5m)
    const inner = new THREE.Group();
    inner.position.set(10.5, 0, 0);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.48, 7.2, 8), darkSteel);
    leg.position.y = 3.6; leg.castShadow = true; inner.add(leg);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(9.6, 4.2, 0.52), darkSteel);
    frame.position.y = 8.8; frame.castShadow = true; inner.add(frame);

    const tex = makeSignTex(512, 224, (ctx, w, h) => {
      const gr = ctx.createLinearGradient(0, 0, w, h);
      gr.addColorStop(0, bb.bg1); gr.addColorStop(1, bb.bg2);
      ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = bb.accent; ctx.lineWidth = 7; ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 34px -apple-system, sans-serif';
      ctx.fillText(bb.title, w * 0.5, 82, w - 36);
      ctx.fillStyle = bb.accent; ctx.font = '700 21px -apple-system, sans-serif';
      ctx.fillText(bb.sub, w * 0.5, 152, w - 36);
    });
    const mat = new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.72, roughness: 0.42 });
    emissiveMats.push(mat);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(9.1, 3.8), mat);
    f.position.set(0, 8.8, 0.28); inner.add(f);
    const bk = new THREE.Mesh(new THREE.PlaneGeometry(9.1, 3.8), mat);
    bk.position.set(0, 8.8, -0.28); bk.rotation.y = Math.PI; inner.add(bk);
    g.add(inner);
    group.add(g);
  }

  // =========================================================================
  // 18. VOLUMETRIC NIGHT SKYLINE SEARCHLIGHTS (Stadium, Center & Airport KRR)
  // =========================================================================
  const searchlights = [];
  const slGeo = new THREE.ConeGeometry(16, 260, 14, 1, true);
  slGeo.translate(0, 130, 0);
  const SL_SPECS = [
    { px: -1795, pz: -3955, color: 0x38ff8c, phase: 0.0 },
    { px: -1725, pz: -4010, color: 0xffd258, phase: 1.7 },
    { px: -6185, pz: -3102, color: 0xffcc68, phase: 3.1 },
    { px:  6650, pz: -2965, color: 0x52e8ff, phase: 4.5 },
  ];
  for (const s of SL_SPECS) {
    const [sx, sy, sz] = toWorld(s.px, s.pz, 12);
    const mat = new THREE.MeshBasicMaterial({
      color: s.color, transparent: true, opacity: 0.09,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    const cone = new THREE.Mesh(slGeo, mat);
    cone.position.set(sx, sy, sz);
    group.add(cone);
    searchlights.push({ cone, mat, phase: s.phase });
  }

  // =========================================================================
  // 19. ЖК «САМОЛЁТ» SUPERSONIC JET MONUMENT (Западный обход)
  // =========================================================================
  {
    const [jx, jy, jz] = toWorld(-12772.0, -5618.0, 0);
    const sam = new THREE.Group();
    sam.position.set(jx, jy, jz);
    sam.rotation.y = 0.45;
    group.add(sam);

    const aluMat = new THREE.MeshStandardMaterial({ color: 0xd8e2ee, roughness: 0.24, metalness: 0.78 });
    const ped = new THREE.Mesh(new THREE.BoxGeometry(3.2, 6.2, 1.4), whiteStone);
    ped.position.set(0, 3.1, 0); ped.rotation.x = -0.35; ped.castShadow = true; sam.add(ped);

    const jet = new THREE.Group();
    jet.position.set(0, 7.6, -1.6);
    jet.rotation.x = 0.46; // banking skyward like the iconic real ZhK Samolet monument!
    const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.72, 11.5, 12), aluMat);
    fuse.rotation.x = Math.PI * 0.5; fuse.castShadow = true; jet.add(fuse);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.45, 3.4, 12), aluMat);
    nose.rotation.x = -Math.PI * 0.5; nose.position.z = -7.45; jet.add(nose);
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.46, 10, 8), new THREE.MeshStandardMaterial({ color: 0x162436, roughness: 0.12, metalness: 0.85 }));
    canopy.scale.set(0.8, 0.75, 2.4); canopy.position.set(0, 0.46, -2.6); jet.add(canopy);
    for (const side of [-1, 1]) {
      const wg = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.12, 2.6), aluMat);
      wg.position.set(side * 2.5, -0.05, 0.8); wg.rotation.y = side * -0.58; jet.add(wg);
      const st = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.10, 1.2), aluMat);
      st.position.set(side * 1.2, 0.0, 4.8); st.rotation.y = side * -0.45; jet.add(st);
    }
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.4, 2.2), new THREE.MeshStandardMaterial({ color: 0xc8242e, roughness: 0.35, metalness: 0.4 }));
    fin.position.set(0, 1.4, 4.4); fin.rotation.x = -0.35; jet.add(fin);
    sam.add(jet);

    const samTex = makeSignTex(512, 160, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, '#102446'); g.addColorStop(1, '#1e4a88');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#6ceeff'; ctx.lineWidth = 6; ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 44px -apple-system, sans-serif';
      ctx.fillText('ЖК «САМОЛЁТ»', w * 0.5, 58);
      ctx.fillStyle = '#ffd978'; ctx.font = '700 22px -apple-system, sans-serif';
      ctx.fillText('ЗАПАДНЫЙ ОБХОД · КРАСНОДАР', w * 0.5, 114);
    });
    const samMat = new THREE.MeshStandardMaterial({ map: samTex, emissive: 0xffffff, emissiveMap: samTex, emissiveIntensity: 0.65, roughness: 0.48 });
    emissiveMats.push(samMat);
    const sf = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 2.3), samMat);
    sf.position.set(0, 2.2, 1.2); sam.add(sf);
  }

  // =========================================================================
  // 20. «КРАСНОДАР · 1793» GRAND NORTH HIGHWAY WELCOME ARCH (Ростовское ш.)
  // =========================================================================
  {
    const [rx, ry, rz] = toWorld(-2147.0, -12418.0, 0);
    const arch = new THREE.Group();
    arch.position.set(rx, ry, rz);
    arch.rotation.y = 0.08;
    group.add(arch);

    for (const sx of [-9.2, 9.2]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, 8.6, 10), darkSteel);
      p.position.set(sx, 4.3, 0); p.castShadow = true; arch.add(p);
    }
    const span = new THREE.Mesh(new THREE.BoxGeometry(20.0, 3.2, 1.0), darkSteel);
    span.position.y = 9.2; span.castShadow = true; arch.add(span);

    const kTex = makeSignTex(512, 128, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, '#0d264a'); g.addColorStop(0.5, '#18447e'); g.addColorStop(1, '#125a3c');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#ffd258'; ctx.lineWidth = 6; ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 44px -apple-system, sans-serif';
      ctx.fillText('КРАСНОДАР · 1793', w * 0.5, 48);
      ctx.fillStyle = '#ffe082'; ctx.font = '700 20px -apple-system, sans-serif';
      ctx.fillText('ДОБРО ПОЖАЛОВАТЬ В СТОЛИЦУ КУБАНИ', w * 0.5, 96);
    });
    const kMat = new THREE.MeshStandardMaterial({ map: kTex, emissive: 0xffffff, emissiveMap: kTex, emissiveIntensity: 0.72, roughness: 0.45 });
    emissiveMats.push(kMat);
    const f1 = new THREE.Mesh(new THREE.PlaneGeometry(19.0, 2.8), kMat);
    f1.position.set(0, 9.2, 0.54); arch.add(f1);
    const f2 = new THREE.Mesh(new THREE.PlaneGeometry(19.0, 2.8), kMat);
    f2.position.set(0, 9.2, -0.54); f2.rotation.y = Math.PI; arch.add(f2);
  }

  // =========================================================================
  // 21. «ПАРК ОБЛАКОВ» ILLUMINATED TERRACED PAVILION (Парк Галицкого Север)
  // =========================================================================
  {
    const [cx, cy, cz] = toWorld(-1092.0, -4252.0, 0);
    const cloud = new THREE.Group();
    cloud.position.set(cx, cy, cz);
    group.add(cloud);

    const glowRingMat = new THREE.MeshStandardMaterial({
      color: 0xf4f8ff, emissive: 0x98dcff, emissiveIntensity: 0.65, roughness: 0.25,
    });
    emissiveMats.push(glowRingMat);
    // 3 tiered sculptural white-and-cyan rings inspired by Park Oblakov!
    for (let i = 0; i < 3; i++) {
      const r = 9.5 - i * 2.2;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.42, 10, 32), i === 2 ? glowRingMat : whiteStone);
      ring.rotation.x = Math.PI * 0.5;
      ring.position.y = 3.2 + i * 2.4;
      ring.castShadow = true;
      cloud.add(ring);
    }
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 8.2, 8), whiteStone);
      col.position.set(Math.cos(a) * 7.2, 4.1, Math.sin(a) * 7.2);
      cloud.add(col);
    }
  }

  // =========================================================================
  // 22. КРАСНОДАРСКАЯ ТЕЛЕВЫШКА (180m Iconic Red-White Illuminated TV Tower!)
  // =========================================================================
  let tvBeacon = null;
  {
    const [tx, ty, tz] = toWorld(-4795.0, -3592.0, 0);
    const tv = new THREE.Group();
    tv.position.set(tx, ty, tz);
    group.add(tv);

    const redSteel = new THREE.MeshStandardMaterial({ color: 0xd42228, emissive: 0xb81a20, emissiveIntensity: 0.45, roughness: 0.42, metalness: 0.55 });
    const whiteSteel = new THREE.MeshStandardMaterial({ color: 0xf4f7fc, emissive: 0xffe4b0, emissiveIntensity: 0.38, roughness: 0.38, metalness: 0.45 });
    const ledStripMat = new THREE.MeshBasicMaterial({ color: 0x4ef2ff });
    emissiveMats.push(redSteel, whiteSteel);

    // 7 tapering alternating red/white lattice tower tiers (total height 180m — visible across half of Krasnodar!)
    const tiers = [
      { y0: 0,   h: 28, rB: 10.5, rT: 7.4,  mat: redSteel },
      { y0: 28,  h: 26, rB: 7.4,  rT: 5.2,  mat: whiteSteel },
      { y0: 54,  h: 26, rB: 5.2,  rT: 3.6,  mat: redSteel },
      { y0: 80,  h: 24, rB: 3.6,  rT: 2.5,  mat: whiteSteel },
      { y0: 104, h: 24, rB: 2.5,  rT: 1.7,  mat: redSteel },
      { y0: 128, h: 22, rB: 1.7,  rT: 1.1,  mat: whiteSteel },
      { y0: 150, h: 30, rB: 0.85, rT: 0.22, mat: redSteel },
    ];
    for (const tr of tiers) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(tr.rT, tr.rB, tr.h, 4, 1, true), tr.mat);
      m.position.y = tr.y0 + tr.h * 0.5;
      m.rotation.y = Math.PI * 0.25;
      tv.add(m);
      // Glowing horizontal architectural LED collar ring at each tier!
      const ring = new THREE.Mesh(new THREE.TorusGeometry(tr.rT * 1.04, 0.24, 6, 16), ledStripMat);
      ring.rotation.x = Math.PI * 0.5;
      ring.position.y = tr.y0 + tr.h;
      tv.add(ring);
    }
    // 2 technical radio-relay galleries
    for (const gy of [104, 146]) {
      const deck = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.4, 2.2, 8), whiteSteel);
      deck.position.y = gy; tv.add(deck);
    }
    // Bright pulsing aviation warning beacon at 181m apex
    tvBeacon = new THREE.Mesh(new THREE.SphereGeometry(1.45, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff2430 }));
    tvBeacon.position.y = 181.5;
    tv.add(tvBeacon);
  }

  // =========================================================================
  // 23. ILLUMINATED NIGHT LED BRIDGE ARCHES (Тургеневский & Яблоновский мосты)
  // =========================================================================
  const bridgeLedMats = [];
  for (const br of [
    { px: -8046.5, pz: -2148.1, yaw: 0.29, span: 18 }, // Тургеневский мост
    { px: -7438.9, pz:   350.1, yaw: 2.90, span: 17 }, // Яблоновский мост
  ]) {
    const [bx, by, bz] = toWorld(br.px, br.pz, 0);
    const bg = new THREE.Group();
    bg.position.set(bx, by, bz);
    bg.rotation.y = br.yaw;
    group.add(bg);

    const ledMat = new THREE.MeshStandardMaterial({
      color: 0x3ef4ff, emissive: 0x24d8ff, emissiveIntensity: 0.85, roughness: 0.25, metalness: 0.65,
    });
    emissiveMats.push(ledMat);
    bridgeLedMats.push(ledMat);

    // 3 sleek illuminated architectural rib arches spanning across the bridge roadway!
    for (const zOff of [-22, 0, 22]) {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(br.span * 0.52, 0.36, 8, 28, Math.PI), ledMat);
      arch.position.set(0, 0.6, zOff);
      bg.add(arch);
    }
  }

  // =========================================================================
  // 24. АКАДЕМИЯ ФК «КРАСНОДАР» & МАНЕЖ (рядом с Парком Галицкого)
  // =========================================================================
  {
    const [ax, ay, az] = toWorld(-1618.0, -4155.0, 0);
    const ac = new THREE.Group();
    ac.position.set(ax, ay, az);
    ac.rotation.y = 0.87;
    group.add(ac);

    const domeMat = new THREE.MeshStandardMaterial({ color: 0xeff4f8, roughness: 0.38, metalness: 0.32 });
    const greenNeon = new THREE.MeshStandardMaterial({
      color: 0x16a858, emissive: 0x14d468, emissiveIntensity: 0.72, roughness: 0.32,
    });
    emissiveMats.push(greenNeon);

    const dome = new THREE.Mesh(new THREE.CylinderGeometry(16, 18, 9.5, 24), domeMat);
    dome.position.y = 4.75; dome.scale.set(1.25, 1.0, 0.85); ac.add(dome);
    const crown = new THREE.Mesh(new THREE.TorusGeometry(16.2, 0.42, 8, 32), greenNeon);
    crown.rotation.x = Math.PI * 0.5; crown.position.y = 9.5; crown.scale.set(1.25, 0.85, 1.0); ac.add(crown);

    const acTex = makeSignTex(512, 128, (ctx, w, h) => {
      ctx.fillStyle = '#0d2618'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#24e078'; ctx.lineWidth = 6; ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 34px -apple-system, sans-serif';
      ctx.fillText('АКАДЕМИЯ ФК «КРАСНОДАР»', w * 0.5, 48);
      ctx.fillStyle = '#8effbe'; ctx.font = '700 20px -apple-system, sans-serif';
      ctx.fillText('МАНЕЖ · ЧЕМПИОНСКИЕ ПОЛЯ', w * 0.5, 92);
    });
    const acMat = new THREE.MeshStandardMaterial({ map: acTex, emissive: 0xffffff, emissiveMap: acTex, emissiveIntensity: 0.65, roughness: 0.45 });
    emissiveMats.push(acMat);
    const sF = new THREE.Mesh(new THREE.PlaneGeometry(14.5, 3.6), acMat);
    sF.position.set(0, 6.2, 15.5); ac.add(sF);
  }

  // =========================================================================
  // 25. ЖК «БОЛЬШОЙ» (Iconic Terraced Luxury Skyscraper · Красная / Одесская — clean off-road!)
  // =========================================================================
  {
    const [bx, by, bz] = toWorld(-5905.0, -4042.0, 0);
    const bol = new THREE.Group();
    bol.position.set(bx, by, bz);
    bol.rotation.y = -0.23;
    group.add(bol);

    const glassTower = new THREE.MeshStandardMaterial({ color: 0x1e344e, roughness: 0.22, metalness: 0.72 });
    const podiumMat = new THREE.MeshStandardMaterial({ color: 0x263244, roughness: 0.42, metalness: 0.48 });
    const winWarm = new THREE.MeshStandardMaterial({
      color: 0xffe4aa, emissive: 0xffc864, emissiveIntensity: 0.72, roughness: 0.25,
    });
    const goldCrown = new THREE.MeshStandardMaterial({
      color: 0xffd268, emissive: 0xffb830, emissiveIntensity: 0.78, roughness: 0.28, metalness: 0.65,
    });
    emissiveMats.push(goldCrown, winWarm);

    // 3 stepped luxury residential wings rising over illuminated glass shopping podium!
    const podium = new THREE.Mesh(new THREE.BoxGeometry(30, 8.5, 14), podiumMat);
    podium.position.y = 4.25; bol.add(podium);
    for (let wi = -11; wi <= 11; wi += 4.4) {
      const wPane = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 4.6), winWarm);
      wPane.position.set(wi, 3.2, 7.05); bol.add(wPane);
    }
    for (const [wxo, h] of [[-9.5, 44], [0, 56], [9.5, 44]]) {
      const tw = new THREE.Mesh(new THREE.BoxGeometry(7.8, h, 10.5), glassTower);
      tw.position.set(wxo, 8.5 + h * 0.5, 0); bol.add(tw);
      const rim = new THREE.Mesh(new THREE.BoxGeometry(8.3, 0.9, 11.0), goldCrown);
      rim.position.set(wxo, 8.5 + h + 0.4, 0); bol.add(rim);
    }
    const bTex = makeSignTex(512, 128, (ctx, w, h) => {
      ctx.fillStyle = '#141822'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#ffd268'; ctx.lineWidth = 6; ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.fillStyle = '#ffe8a8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 44px -apple-system, sans-serif';
      ctx.fillText('ЖК «БОЛЬШОЙ» · ЦЕНТР', w * 0.5, 52);
      ctx.fillStyle = '#b4d8ff'; ctx.font = '700 20px -apple-system, sans-serif';
      ctx.fillText('КРАСНАЯ · ОДЕССКАЯ · КРАСНОДАР', w * 0.5, 96);
    });
    const bMat = new THREE.MeshStandardMaterial({ map: bTex, emissive: 0xffffff, emissiveMap: bTex, emissiveIntensity: 0.68, roughness: 0.45 });
    emissiveMats.push(bMat);
    const bSign = new THREE.Mesh(new THREE.PlaneGeometry(14, 3.5), bMat);
    bSign.position.set(0, 7.6, 7.12); bol.add(bSign);
  }

  // =========================================================================
  // 26. СТЕЛА «Я ♥ КРАСНОДАР» НА КУБАНСКОЙ НАБЕРЕЖНОЙ (Мост Поцелуев — open promenade!)
  // =========================================================================
  {
    const [hx, hy, hz] = toWorld(-7084.0, -1483.0, 0);
    const st = new THREE.Group();
    st.position.set(hx, hy, hz);
    st.rotation.y = 1.57;
    group.add(st);

    const base = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.8, 2.0), creamTrim);
    base.position.y = 0.4; st.add(base);
    const hTex = makeSignTex(512, 160, (ctx, w, h) => {
      ctx.fillStyle = '#0e1624'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#ff3858'; ctx.lineWidth = 6; ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 54px -apple-system, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('Я       КРАСНОДАР', w * 0.5, h * 0.52);
      ctx.fillStyle = '#ff2848';
      ctx.font = '900 68px -apple-system, sans-serif';
      ctx.fillText('♥', w * 0.255, h * 0.52);
    });
    const hMat = new THREE.MeshStandardMaterial({ map: hTex, emissive: 0xffffff, emissiveMap: hTex, emissiveIntensity: 0.82, roughness: 0.35 });
    emissiveMats.push(hMat);
    const board = new THREE.Mesh(new THREE.BoxGeometry(9.0, 2.9, 0.45), darkSteel);
    board.position.y = 2.3; st.add(board);
    const f1 = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 2.7), hMat);
    f1.position.set(0, 2.3, 0.24); st.add(f1);
    const f2 = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 2.7), hMat);
    f2.position.set(0, 2.3, -0.24); f2.rotation.y = Math.PI; st.add(f2);
  }

  // =========================================================================
  // 27. ШУХОВСКАЯ ГИПЕРБОЛОИДНАЯ БАШНЯ (1935 · у ТРК «Галерея» / Головатого)
  // =========================================================================
  {
    const [sx, sy, sz] = toWorld(-6456.0, -3726.0, 0);
    const sh = new THREE.Group();
    sh.position.set(sx, sy, sz);
    group.add(sh);

    const shSteel = new THREE.MeshStandardMaterial({
      color: 0xd8a85a, emissive: 0xffb842, emissiveIntensity: 0.62, roughness: 0.38, metalness: 0.72,
    });
    emissiveMats.push(shSteel);

    // Classic Shukhov hyperboloid lattice: 16 straight leaning steel struts twisting both ways!
    const hTot = 24.0, rBot = 4.6, rTop = 2.8, twist = 1.15;
    for (let dir of [-1, 1]) {
      for (let i = 0; i < 14; i++) {
        const a0 = (i / 14) * Math.PI * 2;
        const a1 = a0 + dir * twist;
        const p0 = new THREE.Vector3(Math.cos(a0) * rBot, 0, Math.sin(a0) * rBot);
        const p1 = new THREE.Vector3(Math.cos(a1) * rTop, hTot, Math.sin(a1) * rTop);
        const len = p0.distanceTo(p1);
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, len, 5), shSteel);
        strut.position.copy(p0).add(p1).multiplyScalar(0.5);
        strut.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p1.clone().sub(p0).normalize());
        sh.add(strut);
      }
    }
    // Horizontal steel rings + upper water tank gallery
    for (const [ry, rr] of [[0.4, 4.6], [8, 3.6], [16, 3.1], [24, 2.85]]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.14, 6, 24), shSteel);
      ring.rotation.x = Math.PI * 0.5; ring.position.y = ry; sh.add(ring);
    }
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.0, 2.8, 16), shSteel);
    tank.position.y = 25.4; sh.add(tank);
  }

  return {
    group,
    fountainJets,
    update(dt, t) {
      if (radarDish) radarDish.rotation.y += dt * 1.4;
      if (tvBeacon) tvBeacon.visible = Math.sin(t * 4.5) > -0.15;
      if (bridgeLedMats.length) {
        const hue = (0.48 + 0.14 * Math.sin(t * 0.35)) % 1;
        for (const bm of bridgeLedMats) {
          bm.emissive.setHSL(hue, 0.92, 0.54);
          bm.color.setHSL(hue, 0.85, 0.62);
        }
      }
      for (const sl of searchlights) {
        if (!sl.cone.visible) continue;
        sl.cone.rotation.x = Math.sin(t * 0.42 + sl.phase) * 0.24;
        sl.cone.rotation.z = Math.cos(t * 0.36 + sl.phase) * 0.24;
      }
      if (flyingJet) {
        // 48-second realistic takeoff & climb cycle down Runway 05L/23R and over Eastern Krasnodar!
        const cycle = (t % 48) / 48;
        const r0x = 6822.7, r0z = -2411.7, r1x = 8554.6, r1z = -3731.8;
        const rdx = r1x - r0x, rdz = r1z - r0z;
        const rwYaw = -0.920;
        let px, pz, alt, pitch = 0, roll = 0, yaw = rwYaw;
        if (cycle < 0.35) {
          // Takeoff roll & liftoff along real Runway 05L
          const u = cycle / 0.35;
          const distU = u * u * 1.25;
          px = r0x + rdx * distU;
          pz = r0z + rdz * distU;
          alt = u > 0.58 ? Math.pow((u - 0.58) / 0.42, 1.7) * 92 : 0.4;
          pitch = u > 0.55 ? 0.22 : 0.0;
        } else {
          // Wide scenic banking climb & approach loop over Krasnodar!
          const u = (cycle - 0.35) / 0.65;
          const ang = u * Math.PI * 2;
          const cx = 7700, cz = -3100;
          px = cx + Math.cos(ang - 0.65) * 2600;
          pz = cz + Math.sin(ang - 0.65) * 1900;
          alt = 92 + Math.sin(u * Math.PI) * 165;
          const vx = -Math.sin(ang - 0.65) * 2600;
          const vz = Math.cos(ang - 0.65) * 1900;
          yaw = Math.atan2(-vx, -vz);
          roll = -0.22;
          pitch = Math.cos(u * Math.PI) * 0.08;
        }
        const [wx, wy, wz] = toWorld(px, pz, alt);
        flyingJet.position.set(wx, wy, wz);
        flyingJet.rotation.set(pitch, yaw, roll, 'YXZ');
      }
    },
    setTimeMode(mode) {
      const em = mode === 'night' ? 0.96 : mode === 'sunset' ? 0.64 : 0.16;
      for (const m of emissiveMats) m.emissiveIntensity = em;
      for (const sl of searchlights) {
        sl.cone.visible = mode !== 'day';
        sl.mat.opacity = mode === 'night' ? 0.11 : 0.05;
      }
    },
  };
}
