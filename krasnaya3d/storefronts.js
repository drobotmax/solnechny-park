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
