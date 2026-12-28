import * as THREE from './vendor/three-bundle.js';

function makeSignTexture(title, sub, rgb) {
  const w = 512, h = 128;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');

  const [r, g, b] = rgb || [48, 64, 92];
  // Rich dark brand backing with colored top/bottom accent border
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, `rgb(${Math.round(r * 0.55)}, ${Math.round(g * 0.55)}, ${Math.round(b * 0.55)})`);
  bg.addColorStop(1, `rgb(${Math.round(r * 0.25)}, ${Math.round(g * 0.25)}, ${Math.round(b * 0.25)})`);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = `rgb(${Math.min(255, r + 90)}, ${Math.min(255, g + 90)}, ${Math.min(255, b + 90)})`;
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, w - 10, h - 10);

  // Crisp backlit Russian typography
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const fontSize = title.length > 14 ? 36 : title.length > 10 ? 44 : 52;
  ctx.font = `800 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  ctx.fillStyle = '#fff9ec';
  ctx.fillText(title, w * 0.5, sub ? h * 0.43 : h * 0.52, w - 34);

  if (sub) {
    ctx.font = '600 20px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillStyle = 'rgba(255, 236, 198, 0.86)';
    ctx.fillText(sub, w * 0.5, h * 0.78, w - 40);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function buildKrasnayaStorefronts(scene, storefronts) {
  if (!storefronts || !storefronts.length) return;

  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1d2229, roughness: 0.35, metalness: 0.72 });
  const graniteMat = new THREE.MeshStandardMaterial({ color: 0x3b3e44, roughness: 0.52, metalness: 0.12 });
  const showcaseMat = new THREE.MeshStandardMaterial({
    color: 0xffe4b4,
    emissive: new THREE.Color(0xffbe64),
    emissiveIntensity: 0.95,
    roughness: 0.12,
    metalness: 0.25,
  });
  const stripMat = new THREE.MeshBasicMaterial({ color: 0xffe8be });

  for (const sf of storefronts) {
    const g = new THREE.Group();
    g.position.set(sf.x, 0, sf.z);
    g.rotation.y = Math.atan2(sf.nx, sf.nz);

    const w = Math.max(4.2, Math.min(7.4, sf.w || 5.6));
    const [r, gr, b] = sf.rgb || [64, 72, 92];
    const brandColor = (r << 16) | (gr << 8) | b;

    // Granite plinth base
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.44, 0.26), graniteMat);
    base.position.set(0, 0.22, 0.13);
    g.add(base);

    // Warm lit shopfront glass display
    const glass = new THREE.Mesh(new THREE.BoxGeometry(w - 0.26, 2.15, 0.14), showcaseMat);
    glass.position.set(0, 1.52, 0.10);
    g.add(glass);

    // Vertical dark steel mullions
    const mullionCount = w > 5.8 ? 4 : 3;
    for (let i = 0; i < mullionCount; i++) {
      const mx = -w * 0.48 + (i / (mullionCount - 1)) * (w * 0.96);
      const mul = new THREE.Mesh(new THREE.BoxGeometry(0.10, 2.28, 0.22), frameMat);
      mul.position.set(mx, 1.54, 0.14);
      g.add(mul);
    }

    // Colored brand awning (маркиза)
    const awningMat = new THREE.MeshStandardMaterial({ color: brandColor, roughness: 0.65, metalness: 0.1 });
    const awning = new THREE.Mesh(new THREE.BoxGeometry(w + 0.18, 0.26, 0.92), awningMat);
    awning.position.set(0, 2.74, 0.46);
    awning.rotation.x = 0.14;
    g.add(awning);

    // Warm underside LED strip on awning
    const led = new THREE.Mesh(new THREE.BoxGeometry(w - 0.3, 0.05, 0.10), stripMat);
    led.position.set(0, 2.58, 0.52);
    g.add(led);

    // Backlit lightbox signboard with real Russian brand name
    const signW = w * 0.88;
    const signH = 0.86;
    const signBack = new THREE.Mesh(new THREE.BoxGeometry(signW + 0.14, signH + 0.12, 0.18), frameMat);
    signBack.position.set(0, 3.44, 0.12);
    g.add(signBack);

    const signTex = makeSignTexture(sf.name, sf.sub, sf.rgb);
    const signFaceMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissiveMap: signTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 1.05,
      roughness: 0.25,
    });
    const signFace = new THREE.Mesh(new THREE.PlaneGeometry(signW, signH), signFaceMat);
    signFace.position.set(0, 3.44, 0.22);
    g.add(signFace);

    scene.add(g);
  }
}

const BAY_AWNINGS = [0x2b3e54, 0x6c2e2c, 0x264a3a, 0x4c3a2e, 0x323846, 0x72482c];

/**
 * Populate remaining street-facing ground-floor walls along Krasnaya Street
 * with warm framed shopfront bays, awnings, and entrance doors.
 */
export function buildStreetfrontRetailBays(scene, buildings = [], existingStorefronts = []) {
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1b2028, roughness: 0.36, metalness: 0.72 });
  const graniteMat = new THREE.MeshStandardMaterial({ color: 0x3e4248, roughness: 0.50, metalness: 0.12 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xffe2b0, emissive: new THREE.Color(0xffb454), emissiveIntensity: 0.72, roughness: 0.14, metalness: 0.25,
  });
  const doorMat = new THREE.MeshStandardMaterial({
    color: 0x162230, emissive: new THREE.Color(0x523c24), emissiveIntensity: 0.35, roughness: 0.18, metalness: 0.45,
  });
  const ledMat = new THREE.MeshBasicMaterial({ color: 0xffe4b6 });
  const awningMats = BAY_AWNINGS.map(hex => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.65, metalness: 0.12 }));

  const axCos = Math.cos(0.23), axSin = Math.sin(0.23);
  const distToAxis = (x, z) => Math.abs(x * axCos + z * axSin);

  let bayIdx = 0;
  for (const b of buildings) {
    if (!b.near || !b.pts || b.pts.length < 3) continue;
    // Check CCW orientation
    let signed = 0;
    for (let i = 0; i < b.pts.length; i++) {
      const p1 = b.pts[i], p2 = b.pts[(i + 1) % b.pts.length];
      signed += p1[0] * p2[1] - p2[0] * p1[1];
    }
    const ring = signed > 0 ? [...b.pts].reverse() : b.pts;

    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], c = ring[(i + 1) % ring.length];
      const dx = c[0] - a[0], dz = c[1] - a[1], len = Math.hypot(dx, dz);
      if (len < 6.0) continue;
      const nx = dz / len, nz = -dx / len;
      const mx = (a[0] + c[0]) * 0.5, mz = (a[1] + c[1]) * 0.5;
      if (Math.abs(mz) > 320 || distToAxis(mx, mz) > 58) continue;
      // Only street-facing walls pointing toward Krasnaya
      if (distToAxis(mx + nx * 2.5, mz + nz * 2.5) >= distToAxis(mx, mz) - 0.5) continue;

      const bayCount = Math.min(5, Math.floor((len - 1.2) / 6.2));
      for (let k = 0; k < bayCount && bayIdx < 68; k++) {
        const frac = (k + 0.5) / bayCount;
        const bx = a[0] + dx * frac, bz = a[1] + dz * frac;
        // Skip if a named storefront is already nearby
        if (existingStorefronts.some(sf => Math.hypot(sf.x - bx, sf.z - bz) < 6.2)) continue;

        const g = new THREE.Group();
        g.position.set(bx, 0, bz);
        g.rotation.y = Math.atan2(nx, nz);

        const bw = 4.8;
        const base = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.42, 0.24), graniteMat);
        base.position.set(0, 0.21, 0.12); g.add(base);

        const win = new THREE.Mesh(new THREE.BoxGeometry(bw - 1.35, 2.05, 0.12), glassMat);
        win.position.set(-0.48, 1.48, 0.10); g.add(win);

        const door = new THREE.Mesh(new THREE.BoxGeometry(1.02, 2.25, 0.14), doorMat);
        door.position.set(bw * 0.5 - 0.62, 1.15, 0.11); g.add(door);

        [-bw * 0.48, -0.48, bw * 0.5 - 1.18, bw * 0.48].forEach(ux => {
          const mul = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.22, 0.20), frameMat);
          mul.position.set(ux, 1.50, 0.13); g.add(mul);
        });

        const aw = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.14, 0.24, 0.82), awningMats[bayIdx % awningMats.length]);
        aw.position.set(0, 2.68, 0.42); aw.rotation.x = 0.15; g.add(aw);

        const led = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.3, 0.04, 0.08), ledMat);
        led.position.set(0, 2.52, 0.48); g.add(led);

        scene.add(g);
        bayIdx++;
      }
    }
  }
}
