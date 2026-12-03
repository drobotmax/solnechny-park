// Street furniture mapped in OpenStreetMap, built as streamed low-poly meshes.
// Only mapped benches, bins, lamps and kiosks are drawn here; the park's own
// furniture stays in its bakery. Lamps are baked into the world point cloud by
// buildWorld so they keep the park's emissive heads.
(function (root) {
  'use strict';
  const C = {wood: [.44, .30, .19], woodAlt: [.53, .40, .27], steel: [.22, .26, .24],
    bin: [.31, .40, .32], binDark: [.14, .17, .15], kiosk: [.36, .44, .41],
    kioskTrim: [.24, .30, .28], glass: [.30, .40, .40]};
  const CELL = 160;

  function frame(g, x, y, z, a) {
    const c = Math.cos(a), s = Math.sin(a);
    const at = (u, h, v) => [x + c * u - s * v, y + h, z + s * u + c * v];
    function box(u, y, v, w, h, d, col, mat = 7) {
      const [u0, u1, v0, v1] = [u - w / 2, u + w / 2, v - d / 2, v + d / 2];
      const a0 = at(u0, y, v0), b0 = at(u1, y, v0), c0 = at(u1, y, v1), d0 = at(u0, y, v1);
      const a1 = at(u0, y + h, v0), b1 = at(u1, y + h, v0), c1 = at(u1, y + h, v1), d1 = at(u0, y + h, v1);
      g.quad(a0, b0, c0, d0, col, mat);
      g.quad(a1, d1, c1, b1, col, mat);
      g.quad(b0, a0, a1, b1, col, mat);
      g.quad(c0, b0, b1, c1, col, mat);
      g.quad(d0, c0, c1, d1, col, mat);
      g.quad(a0, d0, d1, a1, col, mat);
    }
    function cone(u, y, v, radius, height, top, col, mat = 7, sides = 12) {
      for (let i = 0; i < sides; i++) {
        const a0 = i * Math.PI * 2 / sides, a1 = (i + 1) * Math.PI * 2 / sides;
        const p0 = at(u + Math.cos(a0) * radius, y, v + Math.sin(a0) * radius);
        const p1 = at(u + Math.cos(a1) * radius, y, v + Math.sin(a1) * radius);
        const q0 = at(u + Math.cos(a0) * top, y + height, v + Math.sin(a0) * top);
        const q1 = at(u + Math.cos(a1) * top, y + height, v + Math.sin(a1) * top);
        g.quad(p0, p1, q1, q0, col, mat);
      }
    }
    return {box, cone, at,
      beam: (a2, b2, r, col, mat = 2, sides = 6) => g.beam(at(...a2), at(...b2), r, col, mat, sides),
      tri: (a2, b2, c2, col, mat = 7) => g.tri(at(...a2), at(...b2), at(...c2), col, mat)};
  }

  function bench(g, item) {
    const b = frame(g, item.x, item.y || 0, item.z, item.a || 0);
    for (let i = 0; i < 5; i++) b.box(0, .43, -.24 + i * .115, 2.10, .065, .095, C.wood, 12);
    for (let i = 0; i < 5; i++) b.box(0, .62 + i * .105, .29 + i * .018, 2.12, .079, .055, C.wood, 12);
    for (const side of [-1, 1]) {
      const u = side * .80;
      b.beam([u, .045, -.22], [u, .45, -.17], .030, C.steel);
      b.beam([u, .045, .32], [u, 1.07, .40], .030, C.steel);
      b.beam([u, .71, -.22], [u, .77, .20], .027, C.steel);
      b.beam([u, .045, -.22], [u, .045, -.32], .030, C.steel);
      b.beam([u, .045, .32], [u, .045, .42], .030, C.steel);
    }
  }

  function bin(g, item) {
    const b = frame(g, item.x, item.y || 0, item.z, 0);
    b.cone(0, .04, 0, .20, .71, .22, C.bin, 2, 12);
    b.cone(0, .75, 0, .235, .055, .235, C.binDark, 2, 12);
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6, c = (i + 1) * Math.PI / 6;
      b.tri([0, .757, 0], [Math.cos(a) * .20, .757, Math.sin(a) * .20],
        [Math.cos(c) * .20, .757, Math.sin(c) * .20], [.06, .07, .06]);
    }
  }

  function kiosk(g, item) {
    const b = frame(g, item.x, item.y || 0, item.z, item.a || 0);
    b.box(0, .02, 0, 1.72, 2.42, 1.72, C.kiosk, 7);
    b.box(0, 2.44, 0, 1.94, .16, 1.94, C.kioskTrim, 14);
    b.box(0, .18, .88, 1.42, 1.18, .05, C.glass, 14);
    b.box(0, 1.40, .90, 1.52, .12, .12, C.kioskTrim, 2);
  }

  function entries(park) {
    const cells = new Map();
    for (const item of park.streetFurniture || []) {
      if (item.kind === 'street_lamp') continue;
      const id = 'street:' + Math.floor(item.x / CELL) + ':' + Math.floor(item.z / CELL);
      if (!cells.has(id))
        cells.set(id, {id, kind: 'streetFurniture', cx: 0, cz: 0, loadRadius: CELL * 1.25, items: []});
      cells.get(id).items.push(item);
    }
    for (const entry of cells.values()) {
      const n = entry.items.length;
      entry.cx = entry.items.reduce((sum, item) => sum + item.x, 0) / n;
      entry.cz = entry.items.reduce((sum, item) => sum + item.z, 0) / n;
      const xs = entry.items.map(item => item.x), zs = entry.items.map(item => item.z);
      entry.pts = [[Math.min(...xs) - 1, Math.min(...zs) - 1], [Math.max(...xs) + 1, Math.min(...zs) - 1],
        [Math.max(...xs) + 1, Math.max(...zs) + 1], [Math.min(...xs) - 1, Math.max(...zs) + 1]];
    }
    return Array.from(cells.values());
  }

  function build(g, entry) {
    for (const item of entry.items || []) {
      if (item.kind === 'bench') bench(g, item);
      else if (item.kind === 'waste_basket') bin(g, item);
      else if (item.kind === 'kiosk') kiosk(g, item);
    }
  }

  const api = {entries, build};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ParkStreetFurniture = api;
})(typeof window !== 'undefined' ? window : globalThis);
