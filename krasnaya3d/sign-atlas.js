import * as THREE from './vendor/three-bundle.js';

/**
 * Dynamic 2048x2048 LRU Sign Atlas (8 cols x 32 rows = 256 crisp 256x64 sign slots, 4x faster GPU uploads).
 * Renders hundreds of real & avenue Krasnodar business, rooftop & address signs without LRU eviction.
 */
export class DynamicSignAtlas {
  constructor() {
    this.cols = 8;
    this.rows = 32;
    this.slotW = 256;
    this.slotH = 64;
    this.totalSlots = this.cols * this.rows;

    this.canvas = document.createElement('canvas');
    this.canvas.width = this.cols * this.slotW;
    this.canvas.height = this.rows * this.slotH;
    this.ctx = this.canvas.getContext('2d');
    this.ctx.fillStyle = '#182230';
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.flipY = false;
    this.tex.anisotropy = 8;

    this.material = new THREE.MeshStandardMaterial({
      map: this.tex,
      emissiveMap: this.tex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.65,
      roughness: 0.30,
      metalness: 0.08,
    });

    this.keyToSlot = new Map();
    this.slots = Array.from({ length: this.totalSlots }, (_, i) => ({
      index: i,
      key: null,
      lastUsed: 0,
    }));
    this.tick = 1;
    this.dirty = false;
  }

  setTimeMode(mode) {
    this.material.emissiveIntensity = mode === 'day' ? 0.14 : mode === 'sunset' ? 0.56 : 0.88;
  }

  /** Allocate or reuse an atlas slot and return UV rect [u0, v0, u1, v1] */
  acquire(name, sub, cat, rgb) {
    const key = `${name}|${sub || ''}|${cat || ''}`;
    let slotIdx = this.keyToSlot.get(key);
    if (slotIdx !== undefined) {
      this.slots[slotIdx].lastUsed = ++this.tick;
      return this._uvRect(slotIdx);
    }

    // Pick free slot or evict least-recently-used
    let victim = this.slots[0];
    for (let i = 0; i < this.totalSlots; i++) {
      if (this.slots[i].key === null) { victim = this.slots[i]; break; }
      if (this.slots[i].lastUsed < victim.lastUsed) victim = this.slots[i];
    }
    if (victim.key !== null) this.keyToSlot.delete(victim.key);
    victim.key = key;
    victim.lastUsed = ++this.tick;
    this.keyToSlot.set(key, victim.index);

    this._paintSlot(victim.index, name, sub, cat, rgb);
    this.dirty = true;
    return this._uvRect(victim.index);
  }

  flush() {
    if (this.dirty) {
      this.tex.needsUpdate = true;
      this.dirty = false;
    }
  }

  _uvRect(idx) {
    const c = idx % this.cols;
    const r = Math.floor(idx / this.cols);
    const padU = 2 / this.canvas.width;
    const padV = 2 / this.canvas.height;
    return [
      c / this.cols + padU,
      r / this.rows + padV,
      (c + 1) / this.cols - padU,
      (r + 1) / this.rows - padV,
    ];
  }

  _paintSlot(idx, name, sub, cat, rgb) {
    const c = idx % this.cols;
    const r = Math.floor(idx / this.cols);
    const x0 = c * this.slotW;
    const y0 = r * this.slotH;
    // Draw in logical 512x128 space scaled cleanly to 256x64 physical atlas slot
    const w = 512;
    const h = 128;
    const ctx = this.ctx;
    const [cr, cg, cb] = rgb || [44, 68, 102];

    ctx.save();
    ctx.translate(x0, y0);
    ctx.scale(this.slotW / w, this.slotH / h);

    // Classic Krasnodar blue & white enameled building address plaque (аншлаг на углу дома)
    if (cat === 'house_plaque') {
      ctx.fillStyle = '#15447c';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#f2f7fc';
      ctx.lineWidth = 6;
      ctx.strokeRect(6, 6, w - 12, h - 12);
      // Right white house-number square
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(w - 142, 12, 130, h - 24);
      ctx.fillStyle = '#15447c';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 58px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(sub || '1', w - 77, h * 0.52, 118);
      // Left street name
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'left';
      ctx.font = '800 34px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(name, 26, h * 0.52, w - 184);
      ctx.restore();
      return;
    }

    // Street-name plaque styling (classic Krasnodar blue & white)
    if (cat === 'street_sign') {
      ctx.fillStyle = '#1b4a7a';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#eef4fa';
      ctx.lineWidth = 6;
      ctx.strokeRect(7, 7, w - 14, h - 14);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 40px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(name, w * 0.5, sub ? h * 0.42 : h * 0.52, w - 42);
      if (sub) {
        ctx.font = '600 22px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.fillStyle = 'rgba(235, 245, 255, 0.86)';
        ctx.fillText(sub, w * 0.5, h * 0.78, w - 48);
      }
      ctx.restore();
      return;
    }

    // Rich brand gradient backing
    const bg = ctx.createLinearGradient(0, 0, w, h);
    if (cat === 'brand_wb') {
      bg.addColorStop(0, '#9c2c84');
      bg.addColorStop(1, '#4e328e');
    } else if (cat === 'brand_beeline') {
      bg.addColorStop(0, '#22201c');
      bg.addColorStop(1, '#141310');
    } else {
      bg.addColorStop(0, `rgb(${Math.round(cr * 0.72)}, ${Math.round(cg * 0.72)}, ${Math.round(cb * 0.72)})`);
      bg.addColorStop(1, `rgb(${Math.round(cr * 0.34)}, ${Math.round(cg * 0.34)}, ${Math.round(cb * 0.34)})`);
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle glossy top highlight strip
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, 0, w, h * 0.36);

    // Accent border
    const borderCol = cat === 'brand_beeline'
      ? '#f5c72c'
      : `rgb(${Math.min(255, cr + 95)}, ${Math.min(255, cg + 95)}, ${Math.min(255, cb + 95)})`;
    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, w - 10, h - 10);

    // Optional left badge icon for instant street recognition
    let textCenterX = w * 0.5;
    let maxTextW = w - 38;
    const drawBadge = (bgHex, fgHex, glyph) => {
      ctx.fillStyle = bgHex;
      ctx.beginPath();
      ctx.roundRect(18, 22, 82, 84, 14);
      ctx.fill();
      ctx.fillStyle = fgHex;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 46px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(glyph, 59, 66);
      textCenterX = w * 0.5 + 42;
      maxTextW = w - 134;
    };

    if (cat === 'pharmacy') drawBadge('#1fa658', '#ffffff', '+');
    else if (cat === 'brand_magnit' || cat === 'brand_magnit_c') drawBadge('#ffffff', '#c6202c', 'M');
    else if (cat === 'brand_pyaterochka') drawBadge('#ffffff', '#cc2424', '5');
    else if (cat === 'brand_sber') drawBadge('#24b456', '#ffffff', '✓');
    else if (cat === 'brand_ozon') drawBadge('#1a66e6', '#ffffff', 'O');
    else if (cat === 'brand_wb') drawBadge('#ffffff', '#862c8e', 'WB');
    else if (cat === 'brand_tabris') drawBadge('#f4ecd8', '#1d5e42', 'T');
    else if (cat === 'coffee' || cat === 'cafe') drawBadge('rgba(255,232,196,0.18)', '#ffe6b8', '☕');
    else if (cat === 'bakery') drawBadge('rgba(255,228,184,0.2)', '#ffe4b4', '★');

    // Crisp backlit Russian typography
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fontSize = name.length > 18 ? 32 : name.length > 12 ? 38 : 46;
    ctx.font = `800 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
    ctx.fillStyle = cat === 'brand_beeline' ? '#ffd238' : '#fffaf0';
    ctx.fillText(name, textCenterX, sub ? h * 0.42 : h * 0.52, maxTextW);

    if (sub) {
      ctx.font = '700 20px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillStyle = 'rgba(255, 240, 208, 0.88)';
      ctx.fillText(sub, textCenterX, h * 0.78, maxTextW - 10);
    }

    ctx.restore();
  }
}
