window.__PARK_MESH_WORKER_URL = 'park-mesh-worker.bundle.js?v=91caceb701';
// === spz.js ===
// SPZ (Niantic Gaussian splat) reader shared by the viewer and the park game.
// Points use the shared position, colour and size fields. The Gaussian pass
// can also request the packed v3 attributes without copying the source blocks.
window.SPZ = (function () {
  'use strict';

  // SPZ (Niantic): gzip of a 16-byte header and attribute blocks laid out
  // column-wise: positions, alphas, colours, scales, rotations and SH.
  async function gunzip(buf) {
    var b = new Uint8Array(buf);
    if (b[0] !== 0x1f || b[1] !== 0x8b) return b;
    var stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  function halfToFloat(h) {
    var s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, f = h & 1023;
    if (e === 0) return s * Math.pow(2, -14) * (f / 1024);
    if (e === 31) return f ? NaN : s * Infinity;
    return s * Math.pow(2, e - 15) * (1 + f / 1024);
  }

  function parseSpz(b, includeSplats) {
    if (b.byteLength < 16) throw new Error('Неполный заголовок SPZ');
    var dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    if (dv.getUint32(0, true) !== 0x5053474e) throw new Error('не SPZ: нет сигнатуры NGSP');
    var ver = dv.getUint32(4, true), n = dv.getUint32(8, true), fb = b[13];
    if (ver < 1 || ver > 3) throw new Error('SPZ версии ' + ver + ' не поддерживается');
    var pointBytes = ver === 1 ? 6 : 9;
    if (n > (b.byteLength - 16) / (pointBytes + 7)) throw new Error('Неполные данные SPZ');
    var pos = new Float32Array(n * 3), col = new Uint8Array(n * 4), size = new Float32Array(n);
    var o = 16, i, k;
    if (ver === 1) {
      for (i = 0; i < n * 3; i++) pos[i] = halfToFloat(dv.getUint16(o + i * 2, true));
      o += n * 6;
    } else {
      var scale = 1 / (1 << fb);
      for (i = 0; i < n * 3; i++, o += 3) {
        var v = b[o] | (b[o + 1] << 8) | (b[o + 2] << 16);
        if (v & 0x800000) v -= 0x1000000;
        pos[i] = v * scale;
      }
    }
    for (i = 0; i < n; i++) col[i * 4 + 3] = b[o + i];
    o += n;
    var colourStart = o;
    // Colour is the SH DC term stored as dc * 0.15 + 0.5; to RGB: 0.5 + C0 * dc.
    var lut = new Uint8Array(256);
    for (k = 0; k < 256; k++) lut[k] = Math.max(0, Math.min(255, Math.round(255 * (0.5 + 0.28209479 * (k / 255 - 0.5) / 0.15))));
    for (i = 0; i < n; i++) {
      col[i * 4] = lut[b[o + i * 3]];
      col[i * 4 + 1] = lut[b[o + i * 3 + 1]];
      col[i * 4 + 2] = lut[b[o + i * 3 + 2]];
    }
    o += n * 3;
    for (i = 0; i < n; i++) {
      var m = Math.max(b[o + i * 3], b[o + i * 3 + 1], b[o + i * 3 + 2]);
      size[i] = Math.exp(m / 16 - 10);   // log-scale stored as (s + 10) * 16
    }
    var points = { n: n, ver: ver, pos: pos, col: col, size: size };
    if (includeSplats && ver === 3) {
      var coefficientCount = [0, 3, 8, 15, 24][b[12]];
      var rotationStart = o + n * 3, bandStart = rotationStart + n * 4;
      if (coefficientCount !== undefined && b.byteLength >= bandStart + n * coefficientCount * 3) {
        points.splats = {
          colour: b.subarray(colourStart, o),
          scale: b.subarray(o, rotationStart),
          rotation: new DataView(b.buffer, b.byteOffset + rotationStart, n * 4),
          bands: b.subarray(bandStart, bandStart + n * coefficientCount * 3),
          coefficientCount: coefficientCount,
          antialias: Boolean(b[14] & 1)
        };
      }
    }
    return points;
  }
  return { gunzip: gunzip, parse: parseSpz };
})();
;
// === habitat-sites.js ===
// Farthest-first habitat sampling keeps population quotas spread over the map.
(function (root) {
  'use strict';
  function order(sites, start) {
    var pending = sites.map(function (site) { return { site: site, distance: Infinity }; });
    var result = [], point = { x: start[0], z: start[1] };
    while (pending.length && result.length < 128) {
      var best = 0;
      pending.forEach(function (entry, i) {
        var dx = entry.site.x - point.x, dz = entry.site.z - point.z;
        entry.distance = Math.min(entry.distance, dx * dx + dz * dz);
        if (result.length ? entry.distance > pending[best].distance : entry.distance < pending[best].distance) best = i;
      });
      point = pending.splice(best, 1)[0].site;
      result.push(point);
    }
    return result.concat(pending.map(function (entry) { return entry.site; }));
  }
  var api = { order: order };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.HabitatSites = api;
})(typeof window !== 'undefined' ? window : globalThis);
;
// === mallards.js ===
// Point-cloud waterbirds. Local forward is -Z, matching the stroller.
(function (root) {
  'use strict';
  var habitats = typeof module !== 'undefined' && module.exports ? require('./habitat-sites.js') : root.HabitatSites;
  function shape(male, add, kind) {
    function ellipsoid(cx, cy, cz, rx, ry, rz, color) {
      for (var j = 0; j <= 12; j++) {
        var v = Math.PI * j / 12;
        for (var i = 0; i < 28; i++) {
          var a = Math.PI * 2 * i / 28;
          var x = cx + Math.sin(v) * Math.cos(a) * rx;
          var y = cy + Math.cos(v) * ry;
          var z = cz + Math.sin(v) * Math.sin(a) * rz;
          var c = typeof color === 'function' ? color(x, y, z, i, j) : color;
          add(x, y, z, c, 0.024, false);
        }
      }
    }
    if (kind === 'grebe') {
      ellipsoid(0, 0.12, 0.06, 0.14, 0.11, 0.29, [100, 94, 80]);
      ellipsoid(0, 0.10, -0.12, 0.105, 0.09, 0.15, [226, 224, 207]);
      ellipsoid(0, 0.32, -0.20, 0.042, 0.22, 0.046, [228, 225, 208]);
      ellipsoid(0, 0.55, -0.22, 0.070, 0.067, 0.085, [237, 233, 216]);
      ellipsoid(0, 0.61, -0.20, 0.070, 0.025, 0.085, [29, 31, 30]);
      ellipsoid(0, 0.54, -0.36, 0.020, 0.015, 0.085, [170, 130, 115]);
      [-1, 1].forEach(function (side) {
        ellipsoid(side * 0.07, 0.49, -0.16, 0.04, 0.065, 0.05, [158, 79, 43]);
        ellipsoid(side * 0.085, 0.48, -0.13, 0.025, 0.055, 0.035, [34, 32, 29]);
        ellipsoid(side * 0.045, 0.64, -0.15, 0.020, 0.052, 0.04, [27, 29, 28]);
        ellipsoid(side * 0.063, 0.565, -0.255, 0.009, 0.010, 0.009, [168, 44, 34]);
        ellipsoid(side * 0.13, 0.15, 0.07, 0.023, 0.065, 0.22, [79, 76, 65]);
      });
      return;
    }
    if (kind === 'shelduck') {
      ellipsoid(0, 0.22, 0.04, 0.21, 0.20, 0.36, [203, 103, 35]);
      ellipsoid(0, 0.32, -0.20, 0.095, 0.17, 0.10, [219, 141, 57]);
      ellipsoid(0, 0.48, -0.23, 0.075, 0.12, 0.08, [226, 167, 86]);
      ellipsoid(0, 0.58, -0.25, 0.10, 0.10, 0.11, male ? [235, 202, 145] : [246, 225, 184]);
      if (male) ellipsoid(0, 0.44, -0.22, 0.081, 0.017, 0.083, [34, 32, 29]);
      ellipsoid(0, 0.55, -0.39, 0.043, 0.024, 0.08, [34, 34, 32]);
      [-1, 1].forEach(function (side) {
        ellipsoid(side * 0.19, 0.28, 0.09, 0.028, 0.10, 0.23, [187, 87, 28]);
        ellipsoid(side * 0.21, 0.30, 0.00, 0.011, 0.058, 0.10, [239, 226, 198]);
        ellipsoid(side * 0.20, 0.26, 0.22, 0.016, 0.05, 0.11, [36, 42, 39]);
        ellipsoid(side * 0.095, 0.60, -0.29, 0.012, 0.013, 0.012, [19, 21, 18]);
      });
      ellipsoid(0, 0.24, 0.40, 0.09, 0.05, 0.11, [32, 37, 33]);
      return;
    }
    if (kind === true || kind === 'coot') {
      ellipsoid(0, 0.18, 0.03, 0.15, 0.16, 0.26, [49, 53, 56]);
      ellipsoid(0, 0.30, -0.14, 0.075, 0.13, 0.08, [31, 34, 36]);
      ellipsoid(0, 0.42, -0.20, 0.082, 0.087, 0.086, [25, 28, 30]);
      ellipsoid(0, 0.405, -0.30, 0.035, 0.028, 0.065, [230, 228, 213]);
      ellipsoid(0, 0.463, -0.269, 0.033, 0.058, 0.015, [245, 243, 229]);
      [-1, 1].forEach(function (side) {
        ellipsoid(side * 0.13, 0.23, 0.06, 0.026, 0.085, 0.17, [61, 65, 68]);
        ellipsoid(side * 0.077, 0.445, -0.232, 0.010, 0.011, 0.011, [154, 36, 28]);
      });
      ellipsoid(0, 0.23, 0.27, 0.06, 0.05, 0.07, [36, 39, 41]);
      return;
    }
    var brown = function (x, y, z, i, j) { return (i + j * 3) % 5 < 2 ? [89, 62, 36] : [161, 124, 76]; };
    ellipsoid(0, 0.17, 0.04, 0.17, 0.15, 0.30, male ? [174, 177, 164] : brown);
    ellipsoid(0, 0.20, -0.17, 0.135, 0.14, 0.12, male ? [106, 57, 43] : brown);
    ellipsoid(0, 0.34, -0.20, 0.065, 0.12, 0.065, male ? [25, 95, 57] : brown);
    if (male) ellipsoid(0, 0.29, -0.20, 0.069, 0.018, 0.069, [239, 235, 211]);
    ellipsoid(0, 0.43, -0.23, 0.087, 0.085, 0.095, male ? [22, 111, 66] : brown);
    ellipsoid(0, 0.405, -0.345, 0.047, 0.022, 0.075, male ? [217, 181, 49] : [190, 130, 56]);
    if (!male) ellipsoid(0, 0.426, -0.35, 0.020, 0.005, 0.05, [57, 45, 31]);
    [-1, 1].forEach(function (side) {
      ellipsoid(side * 0.155, 0.22, 0.07, 0.025, 0.075, 0.19, male ? [129, 133, 120] : brown);
      ellipsoid(side * 0.178, 0.24, 0.09, 0.008, 0.023, 0.052, [230, 228, 210]);
      ellipsoid(side * 0.184, 0.24, 0.09, 0.007, 0.013, 0.040, [57, 65, 160]);
      if (!male) ellipsoid(side * 0.080, 0.447, -0.24, 0.010, 0.012, 0.055, [77, 52, 30]);
      ellipsoid(side * 0.083, 0.45, -0.27, 0.012, 0.012, 0.012, [13, 17, 12]);
    });
    ellipsoid(0, 0.20, 0.33, 0.080, 0.05, 0.12, male ? [35, 42, 35] : brown);
  }

  function create(park, catAt, random) {
    var sites = [], groups = [], ducks = [], coots = [], shelducks = [], grebes = [], rareGroups = [], spacing = 6, radius = 6.2;
    // Entire swimming disc must be real mapped water, including its interior.
    function waterDisc(x, z) {
      var step = park.mpp, half = step / 2;
      var x0 = Math.floor((x - radius - park.x0) / step), x1 = Math.floor((x + radius - park.x0) / step);
      var z0 = Math.floor((z - radius - park.z0) / step), z1 = Math.floor((z + radius - park.z0) / step);
      for (var iz = z0; iz <= z1; iz++) for (var ix = x0; ix <= x1; ix++) {
        var px = park.x0 + (ix + 0.5) * step, pz = park.z0 + (iz + 0.5) * step;
        var dx = Math.max(0, Math.abs(px - x) - half), dz = Math.max(0, Math.abs(pz - z) - half);
        if (dx * dx + dz * dz <= radius * radius && catAt(px, pz) !== 4) return false;
      }
      return true;
    }
    for (var z = park.z0 + radius; z < park.z0 + park.h * park.mpp - radius; z += spacing) {
      for (var x = park.x0 + radius; x < park.x0 + park.w * park.mpp - radius; x += spacing) {
        if (catAt(x, z) !== 4) continue;
        var shore = null;
        for (var a = 0; a < Math.PI * 2; a += Math.PI / 8) {
          var sx = x + Math.cos(a) * 15, sz = z + Math.sin(a) * 15;
          if ([1, 2, 3, 6, 8, 11].indexOf(catAt(sx, sz)) >= 0) { shore = [sx, sz]; break; }
        }
        if (shore && waterDisc(x, z)) sites.push({ x: x, z: z, shore: shore });
      }
    }
    sites = habitats.order(sites, park.start);
    sites.forEach(function (site) {
      if (groups.some(function (g) { return Math.hypot(g.x - site.x, g.z - site.z) < 65; })) return;
      var neighbor = sites.find(function (s) {
        var distance = Math.hypot(s.x - site.x, s.z - site.z);
        return distance >= 14 && distance <= 26;
      });
      if (!neighbor) return;
      groups.push({ x: site.x, z: site.z, shore: site.shore, coots: neighbor });
      function flock(list, center, count, species) {
        for (var i = 0; i < count; i++) {
          list.push({ species: species, male: species === 'mallard' && i % 2 === 0,
            cx: center.x, cz: center.z, x: center.x, z: center.z,
            radius: 1.1 + Math.sqrt(i / count) * 4.5,
            phase: i / count * Math.PI * 2 + random() * 0.3,
            speed: 0.025 + random() * 0.02, direction: random() < 0.5 ? -1 : 1, heading: 0 });
        }
      }
      flock(ducks, site, 12, 'mallard');
      flock(coots, neighbor, 24, 'coot');
    });
    // Just two quiet locations on the whole map, away from the common flocks.
    sites.forEach(function (site) {
      if (rareGroups.length >= 2 || Math.hypot(site.x - park.start[0], site.z - park.start[1]) < 80) return;
      if (groups.some(function (g) { return Math.hypot(g.x - site.x, g.z - site.z) < 26 || Math.hypot(g.coots.x - site.x, g.coots.z - site.z) < 26; })) return;
      if (rareGroups.some(function (g) { return Math.hypot(g.x - site.x, g.z - site.z) < 140; })) return;
      var count = rareGroups.length + 1, phase = random() * Math.PI * 2;
      rareGroups.push({ x: site.x, z: site.z, shore: site.shore, count: count });
      for (var i = 0; i < count; i++) {
        shelducks.push({ species: 'shelduck', male: i === 0, cx: site.x + (count === 2 ? i - 0.5 : 0), cz: site.z,
          x: site.x, z: site.z, radius: 2.2, phase: phase, speed: 0.025, direction: 1, heading: 0 });
      }
    });
    // Twenty solitary territories, spread across verified swimming discs.
    sites.forEach(function (site) {
      if (grebes.length >= 20 || grebes.some(function (d) { return Math.hypot(d.cx - site.x, d.cz - site.z) < 80; })) return;
      if (groups.some(function (g) { return Math.hypot(g.x - site.x, g.z - site.z) < 13 || Math.hypot(g.coots.x - site.x, g.coots.z - site.z) < 13; })) return;
      grebes.push({ species: 'grebe', shore: site.shore, cx: site.x, cz: site.z, x: site.x, z: site.z,
        radius: 2 + random() * 3, phase: random() * Math.PI * 2, speed: 0.035 + random() * 0.02, direction: random() < 0.5 ? -1 : 1, heading: 0 });
    });
    return { groups: groups, ducks: ducks, coots: coots, shelducks: shelducks, grebes: grebes, rareGroups: rareGroups, birds: ducks.concat(coots, shelducks, grebes) };
  }
  function update(ducks, dt) {
    ducks.forEach(function (d) {
      if (d.dead) return;
      d.phase += dt * d.speed * d.direction;
      d.x = d.cx + Math.cos(d.phase) * d.radius;
      d.z = d.cz + Math.sin(d.phase) * d.radius;
      d.heading = d.phase + (d.direction > 0 ? Math.PI : 0);
    });
  }
  var api = { shape: shape, create: create, update: update };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Mallards = api;
})(typeof window !== 'undefined' ? window : globalThis);
;
// === pigeons.js ===
// Pigeons on paved paths. They never enter the stroller's collision map.
(function (root) {
  'use strict';
  function shape(add, wing) {
    function oval(cx, cy, cz, rx, ry, rz, color) {
      for (var j = 0; j <= 9; j++) for (var i = 0; i < 20; i++) {
        var v = Math.PI * j / 9, a = Math.PI * 2 * i / 20;
        add(cx + Math.sin(v) * Math.cos(a) * rx, cy + Math.cos(v) * ry,
          cz + Math.sin(v) * Math.sin(a) * rz, color, 0.019, false);
      }
    }
    if (wing) {
      oval(0.18, 0, 0.025, 0.18, 0.018, 0.105, [128, 133, 142]);
      oval(0.23, -0.008, 0.09, 0.12, 0.012, 0.045, [53, 59, 68]);
      return;
    }
    oval(0, 0.16, 0.02, 0.105, 0.13, 0.18, [130, 136, 146]);
    oval(0, 0.28, -0.10, 0.063, 0.10, 0.068, [56, 96, 85]);
    oval(0, 0.36, -0.13, 0.062, 0.064, 0.066, [83, 89, 104]);
    oval(0, 0.345, -0.21, 0.022, 0.014, 0.040, [47, 46, 46]);
    oval(0, 0.347, -0.18, 0.026, 0.018, 0.018, [216, 210, 198]);
    [-1, 1].forEach(function (side) {
      oval(side * 0.09, 0.19, 0.04, 0.022, 0.075, 0.14, [146, 151, 157]);
      [-0.01, 0.055].forEach(function (z) { oval(side * 0.11, 0.21, z, 0.008, 0.045, 0.014, [48, 52, 62]); });
      oval(side * 0.057, 0.375, -0.15, 0.008, 0.008, 0.008, [202, 111, 40]);
      oval(side * 0.04, 0.035, 0.03, 0.009, 0.035, 0.01, [169, 85, 85]);
    });
    oval(0, 0.115, 0.22, 0.065, 0.025, 0.09, [64, 69, 79]);
  }

  function create(park, canLand, random) {
    var sites = [], groups = [], birds = [];
    function openArea(x, z) {
      var sum = 0;
      for (var a = 0; a < Math.PI * 2; a += Math.PI / 8) {
        var reach = 0;
        for (var d = 3; d <= 18; d += 3) {
          if (!canLand(x + Math.cos(a) * d, z + Math.sin(a) * d)) break;
          reach = d;
        }
        sum += reach * reach;
      }
      return sum * Math.PI / 16;
    }
    for (var z = park.z0 + 5; z < park.z0 + park.h * park.mpp - 5; z += 10) {
      for (var x = park.x0 + 5; x < park.x0 + park.w * park.mpp - 5; x += 10) {
        if (canLand(x, z) && Math.hypot(x - park.start[0], z - park.start[1]) > 12) sites.push({ x: x, z: z, area: openArea(x, z) });
      }
    }
    sites.sort(function (a, b) { return Math.hypot(a.x - park.start[0], a.z - park.start[1]) - Math.hypot(b.x - park.start[0], b.z - park.start[1]); });
    function addGroup(site, count, radius, size) {
      var list = [];
      for (var tries = 0; tries < 800 && list.length < count; tries++) {
        var a = random() * Math.PI * 2, r = Math.sqrt(random()) * radius;
        var x = site.x + Math.cos(a) * r, z = site.z + Math.sin(a) * r;
        if (!canLand(x, z) || list.some(function (d) { return Math.hypot(x - d.x, z - d.z) < 0.42; })) continue;
        list.push({ x: x, z: z, homeX: x, homeZ: z, anchorX: x, anchorZ: z, flock: groups.length, y: 0, heading: random() * Math.PI * 2, phase: random() * Math.PI * 2, flight: null, walk: null, pause: 1 + random() * 4 });
      }
      if (list.length !== count) return false;
      groups.push({ x: site.x, z: site.z, size: size, area: site.area || 0, spacing: site.area >= 450 ? 12 : site.area >= 150 ? 22 : 38, birds: list });
      birds.push.apply(birds, list);
      return true;
    }
    var flocks = 0;
    sites.forEach(function (site) {
      var spacing = site.area >= 450 ? 12 : site.area >= 150 ? 22 : 38;
      if (groups.some(function (g) { return g.size !== 'solo' && Math.hypot(site.x - g.x, site.z - g.z) < Math.max(spacing, g.spacing); })) return;
      var level = site.area >= 450 ? [2, 2, 1, 0][flocks % 4] : site.area >= 150 ? flocks % 2 : 0;
      if (!addGroup(site, [4, 10, 22][level], [1.4, 2.2, 3.5][level], ['small', 'medium', 'large'][level])) return;
      flocks++;
      if (flocks % 6 !== 0) return;
      for (var a = 0; a < Math.PI * 2; a += Math.PI / 8) {
        var solo = { x: site.x + Math.cos(a) * 8, z: site.z + Math.sin(a) * 8 };
        if (canLand(solo.x, solo.z) && addGroup(solo, 1, 0, 'solo')) break;
      }
    });
    return { groups: groups, birds: birds, canLand: canLand, random: random };
  }

  function update(population, dt, car, onTakeoff, dogs) {
    var threats = [car].concat(dogs || []);
    population.groups.forEach(function (group) {
      var threat = threats.find(function (source) {
        return group.birds.some(function (d) { return !d.dead && !d.flight && Math.hypot(d.x - source.x, d.z - source.z) < 4.5 + Math.abs(source.v) * 0.35; });
      });
      if (threat) {
        group.birds.forEach(function (d, i) {
          if (d.dead || d.flight) return;
          d.walk = null; d.pause = 2;
          var dx = d.homeX - threat.x, dz = d.homeZ - threat.z, distance = Math.hypot(dx, dz);
          if (distance < 0.1) { dx = Math.sin(d.heading); dz = -Math.cos(d.heading); distance = 1; }
          d.flight = { t: -i * 0.018, dx: dx / distance * 8, dz: dz / distance * 8, mode: 'up', angle: 0, start: { x: d.x, y: d.y, z: d.z } };
          d.heading = Math.atan2(dx, -dz);
        });
        onTakeoff(group);
      }
    });
    population.birds.forEach(function (d) {
      if (d.dead) return;
      var f = d.flight;
      if (!f) {
        d.pause -= dt;
        if (d.pause > 0) return;
        if (!d.walk) {
          for (var tries = 0; tries < 8; tries++) {
            var angle = population.random() * Math.PI * 2, radius = 0.3 + population.random();
            var tx = d.anchorX + Math.cos(angle) * radius, tz = d.anchorZ + Math.sin(angle) * radius;
            var clear = true;
            for (var t = 0; t <= 1; t += 0.2) if (!population.canLand(d.x + (tx - d.x) * t, d.z + (tz - d.z) * t)) { clear = false; break; }
            if (clear) { d.walk = { x: tx, z: tz }; break; }
          }
          if (!d.walk) { d.pause = 1; return; }
        }
        var wx = d.walk.x - d.x, wz = d.walk.z - d.z, distance = Math.hypot(wx, wz);
        var step = Math.min(distance, dt * 0.22), nx = d.x + wx / Math.max(distance, 0.001) * step, nz = d.z + wz / Math.max(distance, 0.001) * step;
        if (!population.canLand(nx, nz) || population.groups[d.flock].birds.some(function (other) { return other !== d && !other.dead && !other.flight && Math.hypot(other.x - nx, other.z - nz) < 0.35; })) {
          d.walk = null; d.pause = 0.5 + population.random(); return;
        }
        d.x = d.homeX = nx; d.z = d.homeZ = nz;
        if (distance > 0.01) d.heading = Math.atan2(wx, -wz);
        if (distance < 0.03) { d.walk = null; d.pause = 1 + population.random() * 4; }
        return;
      }
      f.t += dt;
      if (f.t < 0) return;
      var safe = threats.every(function (source) { return Math.hypot(d.homeX - source.x, d.homeZ - source.z) > 7; });
      var oldX = d.x, oldZ = d.z;
      if (f.mode === 'up') {
        var up = Math.min(1, f.t / 1.2), ease = up * up * (3 - 2 * up);
        d.x = f.start.x + (d.homeX + f.dx - f.start.x) * ease;
        d.z = f.start.z + (d.homeZ + f.dz - f.start.z) * ease;
        d.y = f.start.y + (2.6 - f.start.y) * Math.sin(up * Math.PI / 2);
        if (up >= 1) { f.mode = 'circle'; f.angle = 0; }
      } else if (f.mode === 'circle') {
        f.angle += dt * 0.9;
        var c = Math.cos(f.angle), s = Math.sin(f.angle);
        d.x = d.homeX + f.dx * c - f.dz * s;
        d.z = d.homeZ + f.dx * s + f.dz * c;
        d.y = 2.6 + 0.12 * Math.sin(f.t * 4 + d.phase);
        if (f.angle >= Math.PI * 2 && safe) {
          f.mode = 'land'; f.returnTime = 0; f.start = { x: d.x, y: d.y, z: d.z };
        }
      } else {
        if (!safe) {
          var source = threats.find(function (s) { return Math.hypot(d.homeX - s.x, d.homeZ - s.z) <= 7; });
          var ax = d.x - source.x, az = d.z - source.z, length = Math.hypot(ax, az);
          if (length < 0.1) { ax = Math.sin(d.heading); az = -Math.cos(d.heading); length = 1; }
          f.dx = ax / length * 8; f.dz = az / length * 8;
          f.mode = 'up'; f.t = 0; f.start = { x: d.x, y: d.y, z: d.z };
        } else {
          f.returnTime = Math.min(1, f.returnTime + dt / 1.6);
          var back = f.returnTime * f.returnTime * (3 - 2 * f.returnTime);
          d.x = f.start.x + (d.homeX - f.start.x) * back;
          d.z = f.start.z + (d.homeZ - f.start.z) * back;
          d.y = f.start.y * (1 - back);
          if (f.returnTime >= 1) { d.flight = null; d.x = d.homeX; d.z = d.homeZ; d.y = 0; }
        }
      }
      if (Math.hypot(d.x - oldX, d.z - oldZ) > 0.001) d.heading = Math.atan2(d.x - oldX, -(d.z - oldZ));
    });
  }
  var api = { shape: shape, create: create, update: update };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Pigeons = api;
})(typeof window !== 'undefined' ? window : globalThis);
;
// === doom-birds.js ===
// Alternate arcade behavior for every bird species. No gore or bird collisions.
(function (root) {
  'use strict';
  function create(sources, canStand, random, fallback) {
    var birds = [];
    sources.forEach(function (entry) {
      entry.birds.forEach(function (source) {
        if (source.dead) return;
        var position = null, offset = random() * Math.PI * 2;
        for (var r = 0; r <= 80 && !position; r += 2) for (var i = 0; i < 20 && !position; i++) {
          var a = offset + i * Math.PI / 10, x = source.x + Math.cos(a) * r, z = source.z + Math.sin(a) * r;
          if (canStand(x, z)) position = { x: x, z: z };
        }
        if (!position && fallback) {
          for (var fr = 12; fr <= 80 && !position; fr += 2) for (var fi = 0; fi < 20 && !position; fi++) {
            var fa = offset + fi * Math.PI / 10, fx = fallback.x + Math.cos(fa) * fr, fz = fallback.z + Math.sin(fa) * fr;
            if (canStand(fx, fz)) position = { x: fx, z: fz };
          }
        }
        if (position) birds.push({ source: source, kind: entry.kind, x: position.x, z: position.z,
          heading: source.heading, phase: random() * Math.PI * 2, speed: 2.5 + random() * 1.5, dead: false });
      });
    });
    return { birds: birds, canStand: canStand, lastCar: null };
  }
  function update(pop, dt, car, onHit) {
    var last = pop.lastCar || car;
    if (Math.hypot(car.x - last.x, car.z - last.z) > Math.max(3, Math.abs(car.v) * dt * 2)) last = car;
    var dx = car.x - last.x, dz = car.z - last.z, length = dx * dx + dz * dz;
    pop.birds.forEach(function (d) {
      if (d.dead) return;
      var t = length ? Math.max(0, Math.min(1, ((d.x - last.x) * dx + (d.z - last.z) * dz) / length)) : 1;
      if (Math.abs(car.v) > 0.4 && Math.hypot(d.x - last.x - dx * t, d.z - last.z - dz * t) < 0.8) {
        d.dead = d.source.dead = true;
        if (onHit) onHit(d);
        return;
      }
      var distance = Math.hypot(car.x - d.x, car.z - d.z);
      if (distance < 0.3) return;
      var angle = Math.atan2(car.z - d.z, car.x - d.x), step = Math.min(distance - 0.2, dt * d.speed);
      var offsets = [0, 0.4, -0.4, 0.85, -0.85, 1.35, -1.35];
      for (var i = 0; i < offsets.length; i++) {
        var a = angle + offsets[i], x = d.x + Math.cos(a) * step, z = d.z + Math.sin(a) * step;
        if (!pop.canStand(x, z)) continue;
        d.heading = Math.atan2(x - d.x, -(z - d.z)); d.x = x; d.z = z; d.phase += step * 12;
        break;
      }
    });
    pop.lastCar = { x: car.x, z: car.z };
  }
  var api = { create: create, update: update };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DoomBirds = api;
})(typeof window !== 'undefined' ? window : globalThis);
;
// === forest-birds.js ===
// Forest ground birds; all foraging and low flight routes stay in mapped woodland.
(function (root) {
  'use strict';
  var habitats = typeof module !== 'undefined' && module.exports ? require('./habitat-sites.js') : root.HabitatSites;
  function shape(kind, add, wing) {
    var spotted = kind === 'spottedWoodpecker', woodpecker = kind === 'woodpecker' || spotted, crow = kind === 'crow', jay = kind === 'jay';
    function oval(cx, cy, cz, rx, ry, rz, color) {
      for (var j = 0; j <= 10; j++) for (var i = 0; i < 24; i++) {
        var v = Math.PI * j / 10, a = Math.PI * 2 * i / 24;
        add(cx + Math.sin(v) * Math.cos(a) * rx, cy + Math.cos(v) * ry,
          cz + Math.sin(v) * Math.sin(a) * rz, color, 0.021, false);
      }
    }
    if (wing) {
      for (var x = 0; x < (woodpecker ? 0.24 : 0.35); x += 0.015) {
        var width = 0.1 * (1 - x / (woodpecker ? 0.3 : 0.42));
        for (var z = -width; z < width; z += 0.015) {
          var color = jay ? (x > 0.12 && x < 0.24 ? (Math.floor(x / 0.025) % 2 ? [51, 139, 208] : [28, 33, 37]) : [102, 98, 90]) : spotted ? (Math.floor(x / 0.035) % 2 ? [228, 225, 209] : [29, 31, 32]) : woodpecker ? [72, 104, 47] : [30, 32, 43];
          add(x, 0, z + x * 0.22, color, 0.022, false);
        }
      }
      return;
    }
    if (jay) {
      oval(0, 0.18, 0.02, 0.08, 0.11, 0.19, [173, 137, 110]);
      oval(0, 0.30, -0.10, 0.055, 0.08, 0.065, [198, 177, 148]);
      oval(0, 0.38, -0.13, 0.052, 0.055, 0.06, [207, 196, 174]);
      oval(0, 0.35, -0.23, 0.019, 0.016, 0.060, [35, 37, 34]);
      oval(0, 0.14, 0.20, 0.055, 0.045, 0.07, [232, 230, 214]);
      oval(0, 0.11, 0.29, 0.045, 0.02, 0.12, [34, 38, 38]);
      [-1, 1].forEach(function (side) {
        oval(side * 0.05, 0.335, -0.16, 0.012, 0.035, 0.028, [29, 33, 33]);
        oval(side * 0.049, 0.39, -0.155, 0.008, 0.008, 0.008, [25, 29, 31]);
        oval(side * 0.075, 0.20, 0.04, 0.022, 0.065, 0.13, [105, 96, 85]);
        oval(side * 0.09, 0.23, 0.02, 0.012, 0.033, 0.065, [51, 139, 208]);
        for (var z = -0.02; z < 0.08; z += 0.025) oval(side * 0.102, 0.23, z, 0.006, 0.034, 0.006, [27, 32, 34]);
        oval(side * 0.035, 0.035, 0.025, 0.009, 0.035, 0.013, [80, 72, 63]);
      });
      return;
    }
    oval(0, 0.18, 0.02, 0.085, 0.12, woodpecker ? 0.16 : 0.21, spotted ? [26, 29, 30] : woodpecker ? [104, 133, 49] : crow ? [128, 132, 134] : [29, 29, 38]);
    oval(0, 0.20, -0.05, 0.072, 0.10, 0.13, spotted ? [224, 218, 197] : woodpecker ? [171, 181, 107] : crow ? [139, 142, 140] : [34, 33, 43]);
    oval(0, 0.34, -0.12, 0.057, 0.075, 0.065, spotted ? [231, 228, 212] : woodpecker ? [155, 162, 94] : [28, 27, 34]);
    oval(0, 0.385, -0.12, 0.048, 0.027, 0.058, spotted ? [26, 29, 30] : woodpecker ? [182, 43, 35] : [34, 32, 44]);
    oval(0, 0.315, -0.225, 0.018, 0.018, woodpecker ? 0.075 : 0.065, [79, 83, 73]);
    if (!woodpecker && !crow) oval(0, 0.32, -0.17, 0.04, 0.045, 0.033, [180, 177, 163]);
    oval(0, 0.10, 0.23, 0.05, 0.025, 0.11, woodpecker ? [70, 89, 41] : [26, 27, 37]);
    if (woodpecker) oval(0, spotted ? 0.14 : 0.245, 0.125, 0.065, 0.04, 0.065, spotted ? [190, 39, 36] : [200, 190, 52]);
    if (spotted) {
      oval(0, 0.36, -0.065, 0.04, 0.025, 0.018, [182, 43, 35]);
      [-1, 1].forEach(function (side) { oval(side * 0.09, 0.23, -0.005, 0.012, 0.05, 0.065, [232, 229, 212]); });
    }
    [-1, 1].forEach(function (side) {
      oval(side * 0.076, 0.20, 0.03, 0.022, 0.07, 0.15, spotted ? [29, 32, 34] : woodpecker ? [79, 112, 44] : [36, 37, 51]);
      if (woodpecker) oval(side * 0.052, 0.335, -0.16, 0.013, 0.033, 0.041, [34, 39, 32]);
      oval(side * 0.053, 0.353, -0.16, 0.008, 0.008, 0.008, woodpecker ? [226, 226, 179] : [14, 14, 18]);
      oval(side * 0.04, 0.04, 0.02, 0.009, 0.04, 0.013, [62, 60, 55]);
    });
  }
  function route(canForage, x, z, tx, tz, curve) {
    var steps = Math.max(1, Math.ceil(Math.hypot(tx - x, tz - z) / 0.2));
    var length = Math.hypot(tx - x, tz - z) || 1;
    for (var i = 0; i <= steps; i++) {
      var bend = (curve || 0) * Math.sin(Math.PI * i / steps);
      var px = x + (tx - x) * i / steps - (tz - z) / length * bend, pz = z + (tz - z) * i / steps + (tx - x) / length * bend;
      if (!canForage(px, pz) || !canForage(px - 0.12, pz) || !canForage(px + 0.12, pz) || !canForage(px, pz - 0.12) || !canForage(px, pz + 0.12)) return false;
    }
    return true;
  }
  function create(trees, canForage, random, start, denseForest, canFly) {
    var groups = [], birds = [], woodpeckers = [], spottedWoodpeckers = [], jays = [], crows = [];
    canFly = canFly || canForage;
    var sites = trees.filter(function (t, i) { return i % 3 === 0 && canForage(t[0] + 3, t[1] + 2) && (!denseForest || denseForest(t[0] + 3, t[1] + 2)); })
      .map(function (t) { return { x: t[0] + 3, z: t[1] + 2 }; });
    sites = habitats.order(sites, start || [0, 0]);
    sites.forEach(function (tree) {
      if (groups.length >= 36) return;
      var x = tree.x, z = tree.z;
      if (!canForage(x, z)) return;
      function bird(kind, x, z, group) {
        return { species: kind, x: x, z: z, y: 0, anchorX: x, anchorZ: z, group: group,
          heading: random() * Math.PI * 2, phase: random() * Math.PI * 2, pitch: 0,
          flight: null, walk: null, wait: 4 + random() * 12, call: 0 };
      }
      if (groups.length < 36 && groups.every(function (g) { return Math.hypot(g.x - x, g.z - z) >= 45; })) {
        var list = [];
        for (var tries = 0; tries < 120 && list.length < 9; tries++) {
          var a = random() * Math.PI * 2, r = Math.sqrt(random()) * 4;
          var px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
          if (canForage(px, pz) && list.every(function (b) { return Math.hypot(b.x - px, b.z - pz) > 0.65; })) list.push(bird('rook', px, pz, groups.length));
        }
        if (list.length === 9) {
          var group = groups.length; groups.push({ x: x, z: z, birds: list }); birds.push.apply(birds, list);
          for (var ci = 0; ci < 120; ci++) {
            var ca = random() * Math.PI * 2, cr = 4 + random() * 5;
            var cx = x + Math.cos(ca) * cr, cz = z + Math.sin(ca) * cr;
            if (!canForage(cx, cz) || list.some(function (b) { return Math.hypot(b.x - cx, b.z - cz) < 1; })) continue;
            var crow = bird('crow', cx, cz, group); crows.push(crow); birds.push(crow); break;
          }
        }
      }
    });
    // Woodpeckers select independent territories after rook flocks are placed.
    // Offset candidates from rook seeds, so neither species is attached to a flock.
    var territories = [];
    sites.forEach(function (site) { [[0,0],[18,13],[-18,13],[18,-13],[-18,-13]].forEach(function (offset) { territories.push({ x: site.x + offset[0], z: site.z + offset[1] }); }); });
    territories = territories.filter(function (site) { return canForage(site.x, site.z) && (!denseForest || denseForest(site.x, site.z)) && groups.every(function (g) { return Math.hypot(g.x - site.x, g.z - site.z) >= 18; }); });
    territories = habitats.order(territories, start || [0, 0]);
    function placeSolitaryBirds(list, count, kind, spacing) {
      var available = territories.filter(function (site) { return woodpeckers.concat(spottedWoodpeckers, jays).every(function (d) { return Math.hypot(d.x - site.x, d.z - site.z) >= (d.species === kind ? spacing : 18); }); });
      habitats.order(available, start || [0, 0]).forEach(function (site) {
        if (list.length >= count || groups.some(function (g) { return Math.hypot(g.x - site.x, g.z - site.z) < 18; })) return;
        if (woodpeckers.concat(spottedWoodpeckers, jays).some(function (d) { return Math.hypot(d.x - site.x, d.z - site.z) < (d.species === kind ? spacing : 18); })) return;
        if (![0,1,2,3,4,5,6,7,8,9,10,11].some(function (i) { var a = i * Math.PI / 6; return canForage(site.x + Math.cos(a) * 8, site.z + Math.sin(a) * 8) && route(canFly, site.x, site.z, site.x + Math.cos(a) * 8, site.z + Math.sin(a) * 8); })) return;
        var d = { species: kind, x: site.x, z: site.z, y: 0, anchorX: site.x, anchorZ: site.z, group: -1,
          heading: random() * Math.PI * 2, phase: random() * Math.PI * 2, pitch: 0, flight: null, walk: null, wait: 4 + random() * 12, call: 0 };
        list.push(d); birds.push(d);
      });
    }
    placeSolitaryBirds(woodpeckers, 12, 'woodpecker', 80);
    placeSolitaryBirds(spottedWoodpeckers, woodpeckers.length * 5, 'spottedWoodpecker', 30);
    placeSolitaryBirds(jays, 30, 'jay', 35);
    return { groups: groups, birds: birds, woodpeckers: woodpeckers, spottedWoodpeckers: spottedWoodpeckers, jays: jays, crows: crows, canForage: canForage, canFly: canFly, random: random };
  }
  function update(pop, dt, onCall, car, dogs) {
    var threats = car ? [car].concat(dogs || []) : [];
    function flee(d, source) {
      var away = Math.atan2(d.z - source.z, d.x - source.x);
      for (var r = 14; r >= 3; r -= 2) for (var i = 0; i < 24; i++) {
        var angle = away + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 16;
        var x = d.x + Math.cos(angle) * r, z = d.z + Math.sin(angle) * r;
        var curve = (d.species === 'woodpecker' || d.species === 'spottedWoodpecker') ? 0 : (i % 2 ? 1.5 : -1.5);
        if (!pop.canForage(x, z) || !route(pop.canFly, d.x, d.z, x, z, curve) || Math.hypot(x - source.x, z - source.z) < 7) continue;
        d.walk = null; d.heading = Math.atan2(x - d.x, -(z - d.z));
        d.flight = { x: d.x, z: d.z, tx: x, tz: z, t: 0, duration: r / 5, scared: true, curve: curve };
        d.call = 0; return;
      }
    }
    pop.groups.forEach(function (g, index) {
      var source = threats.find(function (s) { return g.birds.some(function (d) { return !d.dead && !d.flight && Math.hypot(d.x - s.x, d.z - s.z) < 8; }); });
      if (source) g.birds.concat(pop.crows.filter(function (d) { return d.group === index; })).forEach(function (d) { if (!d.dead && !d.flight) flee(d, source); });
    });
    pop.woodpeckers.concat(pop.spottedWoodpeckers, pop.jays, pop.crows).forEach(function (d) {
      var source = threats.find(function (s) { return !d.dead && !d.flight && Math.hypot(d.x - s.x, d.z - s.z) < 8; });
      if (source) flee(d, source);
    });
    pop.birds.forEach(function (d) {
      if (d.dead) return;
      var wood = (d.species === 'woodpecker' || d.species === 'spottedWoodpecker');
      d.phase += dt * (d.flight ? 22 : 7);
      if (d.flight) {
        var f = d.flight, previous = d.y;
        f.t = Math.min(1, f.t + dt / f.duration);
        var length = Math.hypot(f.tx - f.x, f.tz - f.z) || 1, bend = (f.curve || 0) * Math.sin(Math.PI * f.t);
        d.x = f.x + (f.tx - f.x) * f.t - (f.tz - f.z) / length * bend;
        d.z = f.z + (f.tz - f.z) * f.t + (f.tx - f.x) / length * bend;
        if (wood) d.y = Math.sin(Math.PI * f.t) * (1.1 + 0.65 * Math.pow(Math.sin(Math.PI * 3 * f.t), 2));
        else { var lift = Math.min(1, f.t / 0.22, (1 - f.t) / 0.22); d.y = 2.4 * lift * lift * (3 - 2 * lift); }
        if (!wood) d.heading = Math.atan2((f.tx - f.x) - (f.tz - f.z) / length * (f.curve || 0) * Math.PI * Math.cos(Math.PI * f.t), -((f.tz - f.z) + (f.tx - f.x) / length * (f.curve || 0) * Math.PI * Math.cos(Math.PI * f.t)));
        d.pitch = dt ? Math.atan2((d.y - previous) / dt, 5) : 0;
        d.call -= dt;
        if (d.call <= 0 && onCall) { if (wood || d.species === 'crow' || d.species === 'jay' || pop.groups[d.group].birds.find(function (b) { return !b.dead; }) === d) onCall(d); d.call = wood ? 1.25 : 1.8; }
        if (f.t >= 1) { if (f.scared) { d.anchorX = d.x; d.anchorZ = d.z; } d.flight = null; d.y = 0; d.pitch = 0; d.wait = 10 + pop.random() * 16; }
        return;
      }
      if (d.walk) {
        var dx = d.walk.x - d.x, dz = d.walk.z - d.z, dist = Math.hypot(dx, dz), step = Math.min(dist, dt * 0.3);
        var nx = d.x + dx / Math.max(dist, 0.001) * step, nz = d.z + dz / Math.max(dist, 0.001) * step;
        if (!pop.canForage(nx, nz)) { d.walk = null; return; }
        d.heading = Math.atan2(dx, -dz); d.x = nx; d.z = nz;
        if (dist < 0.08) { d.walk = null; d.wait = 2 + pop.random() * 5; }
        return;
      }
      d.wait -= dt;
      if (d.wait > 0) return;
      var fly = wood && pop.random() < 0.7, found = false;
      for (var i = 0; i < 40; i++) {
        var a = pop.random() * Math.PI * 2, r = fly ? 8 + pop.random() * 12 : 0.8 + pop.random() * 2;
        var x = d.x + Math.cos(a) * r, z = d.z + Math.sin(a) * r;
        if (wood && pop.groups.some(function (g) { return Math.hypot(g.x - x, g.z - z) < 14; })) continue;
        if (wood && pop.woodpeckers.concat(pop.spottedWoodpeckers).some(function (other) { return other !== d && !other.dead && Math.hypot(other.x - x, other.z - z) < 8; })) continue;
        if (Math.hypot(x - d.anchorX, z - d.anchorZ) > (wood ? 25 : 5) || !pop.canForage(x, z) || !route(fly ? pop.canFly : pop.canForage, d.x, d.z, x, z)) continue;
        if (pop.birds.some(function (b) { return b !== d && !b.dead && !b.flight && Math.hypot(b.x - x, b.z - z) < 0.65; })) continue;
        d.heading = Math.atan2(x - d.x, -(z - d.z));
        if (fly) { d.flight = { x: d.x, z: d.z, tx: x, tz: z, t: 0, duration: r / 5 }; d.call = 0; }
        else d.walk = { x: x, z: z };
        found = true; break;
      }
      if (!found) d.wait = 2;
    });
  }
  var api = { shape: shape, create: create, update: update };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ForestBirds = api;
})(typeof window !== 'undefined' ? window : globalThis);
;
// === gulls.js ===
// Black-headed gulls in winter plumage, circling over verified water discs.
(function (root) {
  'use strict';
  function shape(add, wing) {
    function oval(cx, cy, cz, rx, ry, rz, color) {
      for (var j = 0; j <= 10; j++) for (var i = 0; i < 24; i++) {
        var v = Math.PI * j / 10, a = Math.PI * 2 * i / 24;
        add(cx + Math.sin(v) * Math.cos(a) * rx, cy + Math.cos(v) * ry,
          cz + Math.sin(v) * Math.sin(a) * rz, color, 0.022, false);
      }
    }
    if (wing) {
      for (var x = 0; x <= 0.49; x += 0.014) {
        var mid = x * 0.28, width = 0.12 * (1 - x / 0.52);
        for (var z = mid - width; z <= mid + width; z += 0.014) {
          add(x, 0, z, x > 0.38 ? [40, 44, 50] : z < mid ? [236, 239, 239] : [171, 182, 193], 0.021, false);
        }
      }
      return;
    }
    oval(0, 0, 0, 0.08, 0.075, 0.18, [239, 241, 238]);
    oval(0, 0.055, -0.17, 0.055, 0.061, 0.065, [244, 245, 240]);
    oval(0, 0.035, -0.255, 0.015, 0.012, 0.052, [158, 47, 37]);
    oval(0, 0.015, 0.19, 0.068, 0.018, 0.09, [240, 242, 238]);
    [-1, 1].forEach(function (s) {
      oval(s * 0.052, 0.065, -0.15, 0.009, 0.021, 0.015, [56, 58, 59]);
      oval(s * 0.045, 0.074, -0.20, 0.007, 0.007, 0.007, [23, 25, 28]);
      oval(s * 0.035, -0.06, 0.10, 0.009, 0.009, 0.055, [155, 52, 39]);
    });
  }
  function create(groups, random) {
    var birds = [];
    groups.forEach(function (g) {
      for (var i = 0; i < 24; i++) birds.push({ cx: g.x, cz: g.z,
        x: g.x, z: g.z, y: 9, height: 7 + random() * 6, radius: 3.5 + random() * 1.5,
        phase: random() * Math.PI * 2, speed: 0.45 + random() * 0.2,
        heading: 0, pitch: 0, wing: 0, dive: null, wait: 12 + random() * 45, plunge: random() < 0.5 });
    });
    var population = { birds: birds, random: random };
    update(population, 0);
    return population;
  }
  function update(pop, dt, onDive) {
    pop.birds.forEach(function (d) {
      if (d.dead) return;
      d.wait -= dt;
      if (d.dive === null && d.wait <= 0) {
        d.dive = 0; d.plunge = !d.plunge;
        if (onDive) onDive(d);
      }
      d.phase += dt * d.speed; d.wing += dt * 9;
      d.x = d.cx + Math.cos(d.phase) * d.radius;
      d.z = d.cz + Math.sin(d.phase) * d.radius;
      d.heading = d.phase + Math.PI;
      var previousY = d.y;
      if (d.dive !== null) {
        d.dive += dt;
        var t = d.dive, low = d.plunge ? -0.12 : 0.65;
        if (t < 2) d.y = low + (d.height - low) * (1 + Math.cos(Math.PI * t / 2)) / 2;
        else if (t < 3) d.y = low;
        else d.y = low + (d.height - low) * (1 - Math.cos(Math.PI * Math.min(1, (t - 3) / 3))) / 2;
        if (t >= 6) { d.dive = null; d.wait = 35 + pop.random() * 35; }
      } else d.y = d.height + Math.sin(d.phase * 2) * 0.3;
      d.pitch = dt > 0 ? Math.atan2((d.y - previousY) / dt, d.radius * d.speed) : 0;
    });
  }
  var api = { shape: shape, create: create, update: update };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Gulls = api;
})(typeof window !== 'undefined' ? window : globalThis);
;
// === dogs.js ===
// Four solitary park dogs; geometry uses the same point-cloud renderer.
(function (root) {
  'use strict';
  var COATS = [[45, 43, 42], [178, 104, 48], [221, 202, 160], [226, 222, 210]];
  function shape(coat, add, leg) {
    function oval(cx, cy, cz, rx, ry, rz, color) {
      for (var j = 0; j <= 18; j++) for (var i = 0; i < 40; i++) {
        var v = Math.PI * j / 18, a = Math.PI * 2 * i / 40;
        var x = cx + Math.sin(v) * Math.cos(a) * rx, y = cy + Math.cos(v) * ry, z = cz + Math.sin(v) * Math.sin(a) * rz;
        var c = color;
        if (!color) {
          var patch = Math.pow((x + 0.15) / 0.17, 2) + Math.pow((z - 0.08) / 0.23, 2) < 1 || Math.pow((x - 0.10) / 0.15, 2) + Math.pow((z + 0.25) / 0.16, 2) < 1 || (z < -0.35 && x > 0.01);
          c = coat === 3 && patch ? [56, 49, 42] : COATS[coat];
        }
        add(x * 0.5, y * 0.5, z * 0.5, c, 0.017, false);
      }
    }
    if (leg) {
      oval(0, -0.17, 0, 0.047, 0.18, 0.05);
      oval(0, -0.34, -0.035, 0.06, 0.045, 0.09);
      return;
    }
    oval(0, 0.58, 0, 0.20, 0.22, 0.43);
    oval(0, 0.70, -0.32, 0.15, 0.23, 0.16);
    oval(0, 0.87, -0.43, 0.15, 0.15, 0.17);
    oval(0, 0.80, -0.61, 0.09, 0.07, 0.14);
    oval(0, 0.82, -0.73, 0.058, 0.035, 0.03, [24, 24, 23]);
    [-1, 1].forEach(function (side) {
      oval(side * 0.14, 0.83, -0.36, 0.052, 0.14, 0.075, coat === 2 ? [177, 151, 108] : [53, 43, 34]);
      oval(side * 0.127, 0.91, -0.51, 0.020, 0.018, 0.018, [14, 17, 17]);
    });
    for (var t = 0; t < 1; t += 0.06) oval(0, 0.66 + t * 0.28, 0.35 + t * 0.31, 0.04, 0.04, 0.05);
  }
  function clearSegment(canRun, x, z, tx, tz) {
    var steps = Math.max(1, Math.ceil(Math.hypot(tx - x, tz - z) / 0.5));
    for (var i = 0; i <= steps; i++) if (!canRun(x + (tx - x) * i / steps, z + (tz - z) * i / steps)) return false;
    return true;
  }
  function create(park, flocks, canRun, random) {
    var dogs = [];
    flocks.forEach(function (g) {
      if (dogs.length >= 4 || g.size === 'solo' || !canRun(g.x, g.z)) return;
      if (dogs.some(function (d) { return Math.hypot(d.anchorX - g.x, d.anchorZ - g.z) < 120; })) return;
      for (var a = 0; a < Math.PI * 2; a += Math.PI / 8) {
        var x = g.x + Math.cos(a) * 12, z = g.z + Math.sin(a) * 12;
        if (Math.hypot(x - park.start[0], z - park.start[1]) < 8 || !clearSegment(canRun, x, z, g.x, g.z)) continue;
        dogs.push({ x: x, z: z, anchorX: g.x, anchorZ: g.z, coat: dogs.length,
          heading: Math.atan2(g.x - x, -(g.z - z)), v: 0, speed: 1.8 + dogs.length * 0.2,
          phase: random() * Math.PI * 2, pause: 0, target: { x: g.x, z: g.z } });
        break;
      }
    });
    return { dogs: dogs, flocks: flocks, canRun: canRun, random: random };
  }
  function update(population, dt, car) {
    population.dogs.forEach(function (d) {
      d.v = 0; d.pause -= dt;
      if (d.pause > 0) return;
      if (!d.target) {
        for (var i = 0; i < 50; i++) {
          var near = population.flocks.filter(function (g) { return Math.hypot(g.x - d.anchorX, g.z - d.anchorZ) < 35; });
          var flock = near.length && population.random() < 0.5 ? near[Math.floor(population.random() * near.length)] : null;
          var x = flock ? flock.x : d.anchorX + (population.random() - 0.5) * 50;
          var z = flock ? flock.z : d.anchorZ + (population.random() - 0.5) * 50;
          if (Math.hypot(x - d.x, z - d.z) > 3 && clearSegment(population.canRun, d.x, d.z, x, z)) { d.target = { x: x, z: z }; break; }
        }
        if (!d.target) { d.pause = 1; return; }
      }
      var dx = d.target.x - d.x, dz = d.target.z - d.z, distance = Math.hypot(dx, dz);
      var step = Math.min(distance, d.speed * dt), x = d.x + dx / Math.max(distance, 0.001) * step, z = d.z + dz / Math.max(distance, 0.001) * step;
      if (!population.canRun(x, z) || Math.hypot(x - car.x, z - car.z) < 1.2) { d.target = null; d.pause = 0.4; return; }
      d.heading = Math.atan2(dx, -dz); d.x = x; d.z = z; d.v = d.speed; d.phase += step * 9;
      if (distance < 0.2) { d.target = null; d.pause = 0.4 + population.random() * 1.2; }
    });
  }
  var api = { shape: shape, create: create, update: update };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Dogs = api;
})(typeof window !== 'undefined' ? window : globalThis);
;
// === park-ticket-office.js ===
// Ticket-office facade reconstructed from the user's October 2026 reference.
(function(root){
'use strict';
const REGIONS={sign:[0,0,1024,224],map:[0,224,224,512],notice:[256,224,512,512],noticeAlt:[512,224,768,512],ad:[800,224,1024,512]};
function frame(e){
 const p=e.pts,a=p[0],b=p[3],back=p[1],width=Math.hypot(b[0]-a[0],b[1]-a[1]),depth=Math.hypot(back[0]-a[0],back[1]-a[1]);
 const right=[(b[0]-a[0])/width,(b[1]-a[1])/width],inward=[(back[0]-a[0])/depth,(back[1]-a[1])/depth];
 return {width,depth,right,inward,front:[(a[0]+b[0])/2,(a[1]+b[1])/2],
  at:(u,d,y)=>[a[0]+right[0]*u*width+inward[0]*d,y,a[1]+right[1]*u*width+inward[1]*d]};
}
function panel(g,a,b,c,d,region){
 const start=g.data.length,[x0,y0,x1,y1]=region;
 g.quad(a,b,c,d,[0,0,0],6);
 const uv=[[x0,y1],[x1,y1],[x1,y0],[x0,y1],[x1,y0],[x0,y0]];
 for(let i=0;i<6;i++){
  g.data[start+i*10+6]=uv[i][0]/1024;g.data[start+i*10+7]=uv[i][1]/512;
 }
}
function build(g,e){
 const f=frame(e),at=f.at,white=[.91,.91,.88],trim=[.95,.95,.92],base=[.17,.09,.09],metal=[.80,.83,.85];
 function slab(u0,u1,d0,d1,y,h,color,material=7){
  const a=at(u0,d0,y),b=at(u1,d0,y),c=at(u1,d1,y),d=at(u0,d1,y),up=p=>[p[0],p[1]+h,p[2]];
  for(const [p,q] of [[a,b],[b,c],[c,d],[d,a]])g.quad(p,q,up(q),up(p),color,material);
  g.quad(up(a),up(d),up(c),up(b),color,material);
 }
 function face(u0,u1,y0,y1,depth,region){panel(g,at(u0,depth,y0),at(u1,depth,y0),at(u1,depth,y1),at(u0,depth,y1),region);}
 slab(0,1,0,f.depth,0,3.00,white);
 slab(-.008,1.008,-.035,f.depth+.035,2.96,.20,trim);
 slab(-.004,1.004,-.025,f.depth+.025,0,.14,base);
 // A continuous sill and pale frames replace the generic dark window pattern.
 slab(.105,.94,-.17,.025,.94,.09,trim);
 face(.115,.26,1.055,2.04,-.03,REGIONS.map);
 for(const u of [.108,.266])g.beam(at(u,-.06,.99),at(u,-.06,2.08),.025,trim,7,4);
 const left=.278,right=.929,count=7,step=(right-left)/count;
 for(let i=0;i<count;i++){
  const a=left+i*step+.006,b=left+(i+1)*step-.006;
  g.quad(at(a,-.022,1.04),at(b,-.022,1.04),at(b,-.022,2.07),at(a,-.022,2.07),[.38,.43,.43],3);
  face(a+.003,b-.003,1.065,2.035,-.035,i%2?REGIONS.noticeAlt:REGIONS.notice);
  for(const u of [a-.002,b+.002])g.beam(at(u,-.067,1.02),at(u,-.067,2.08),.022,trim,7,4);
  g.beam(at(a,-.065,1.44),at(b,-.065,1.44),.018,trim,7,4);
  g.beam(at(a,-.068,1.02),at(b,-.068,1.02),.025,trim,7,4);
  g.beam(at(a,-.068,2.08),at(b,-.068,2.08),.022,trim,7,4);
 }
 face(.018,.098,.23,2.035,-.055,REGIONS.ad);
 face(.94,.996,.23,2.035,-.055,REGIONS.ad);
 // A shallow quarter-cylinder forms the photographed continuous metal canopy.
 const steps=28,roof=(u,t,offset=0)=>at(u,-.03-(1.10+offset)*Math.sin(t),1.96+(.90+offset)*Math.cos(t));
 for(let i=0;i<steps;i++){
  const a=i*Math.PI/2/steps,b=(i+1)*Math.PI/2/steps;
  g.quad(roof(-.014,a),roof(1.014,a),roof(1.014,b),roof(-.014,b),metal,8);
  for(const u of [-.014,1.014])g.tri(at(u,-.03,1.96),roof(u,a),roof(u,b),[.71,.74,.75],8);
 }
 for(let u=.03;u<1;u+=.105)for(let i=0;i<steps;i++){
  const a=i*Math.PI/2/steps,b=(i+1)*Math.PI/2/steps;
  g.beam(roof(u,a,.008),roof(u,b,.008),.009,[.48,.53,.54],8,4);
 }
 g.beam(roof(-.014,Math.PI/2),roof(1.014,Math.PI/2),.025,[.81,.84,.83],8,6);
 // The roof sign has its own atlas region, with actual Cyrillic lettering.
 slab(.377,.653,.13,.25,3.20,.85,[.055,.065,.075],0);
 face(.38,.65,3.245,4.01,.115,REGIONS.sign);
 for(const u of [.40,.63]){
  g.beam(at(u,.18,3.12),at(u,.18,3.28),.024,[.12,.13,.13],2,4);
  g.beam(at(u,.19,3.58),at(u,.78,3.17),.018,[.12,.13,.13],2,4);
 }
}
function atlas(){
 const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=512;
 const c=canvas.getContext('2d');c.fillStyle='#eeeeea';c.fillRect(0,0,1024,512);
 c.fillStyle='#192028';c.fillRect(0,0,1024,224);
 c.font='bold 172px "Comic Sans MS", "Trebuchet MS", sans-serif';c.textBaseline='middle';
 const text='КАССА',measure=c.measureText(text).width;
 c.save();c.translate(55,117);c.scale(914/measure,1);c.fillStyle='#f7f5eb';c.fillText(text,0,0);c.restore();
 // The schematic and notice graphics are drawn here, not cropped from the panorama.
 c.fillStyle='#e4d86f';c.fillRect(0,224,224,288);
 c.fillStyle='#293e28';c.font='bold 12px sans-serif';c.textAlign='center';c.fillText('СХЕМА ПАРКА',112,244);
 c.beginPath();
 for(let i=0;i<=60;i++){
  const a=i*Math.PI/30,r=1+.08*Math.sin(a*5)+.06*Math.cos(a*7);
  const x=112+Math.cos(a)*82*r,y=373+Math.sin(a)*105*r;
  if(i)c.lineTo(x,y);else c.moveTo(x,y);
 }
 c.closePath();c.fillStyle='#558351';c.fill();c.save();c.clip();
 c.strokeStyle='#c5cba0';c.lineWidth=3;
 for(let i=0;i<7;i++){
  c.beginPath();c.moveTo(22+i*28,260);c.bezierCurveTo(65+i*10,330,145-i*8,402,30+i*27,490);c.stroke();
 }
 c.fillStyle='#376637';
 for(let i=0;i<85;i++){c.beginPath();c.arc(30+(i*47%167),270+(i*73%205),3+(i%3),0,Math.PI*2);c.fill();}
 c.restore();
 for(const [x0,y0,x1,y1] of [REGIONS.notice,REGIONS.noticeAlt]){
  c.fillStyle='#e9e9df';c.fillRect(x0,y0,x1-x0,y1-y0);
  c.fillStyle='#faf9f0';c.fillRect(x0+10,y0+10,x1-x0-20,165);
  c.fillStyle='#a93a32';c.fillRect(x0+12,y0+12,24,142);
  c.fillStyle='#666760';c.font='bold 17px sans-serif';c.fillText('БИЛЕТЫ',(x0+x1)/2+10,y0+31);
  for(let i=0;i<12;i++){
   c.fillStyle=i%4===0?'#85887f':'#b3b5a9';c.fillRect(x0+46,y0+47+i*9,155-(i*19%52),2);
  }
  c.strokeStyle='#b8bcb2';c.lineWidth=2;c.strokeRect(x0+8,y0+184,240,94);
  for(const dx of [28,203])for(let i=0;i<9;i++){
   c.fillStyle='#a4a99d';c.fillRect(x0+dx,y0+191+i*8,19+(i*7%13),2);
  }
  c.beginPath();c.arc(x0+127,y0+231,27,0,Math.PI*2);c.fillStyle='#b33d2e';c.fill();
  c.strokeStyle='#d8b07e';c.lineWidth=3;c.stroke();c.fillStyle='#f4ead6';c.font='bold 11px sans-serif';
  c.fillText('БИЛЕТ',x0+127,y0+232);
 }
 const [ax,ay,aw,ah]=[800,224,224,288];c.fillStyle='#f1e8d5';c.fillRect(ax,ay,aw,ah);
 for(let i=0;i<6;i++){
  const y=ay+i*48;c.fillStyle='#a34435';c.fillRect(ax+5,y+3,214,9);
  c.fillStyle=i%2?'#a9c6c7':'#d0b38e';c.fillRect(ax+10,y+16,204,26);
  for(let k=0;k<3;k++){
   c.beginPath();c.ellipse(ax+42+k*68,y+29,25,9,0,0,Math.PI*2);
   c.fillStyle=['#6c7580','#ad774f','#856e68'][(i+k)%3];c.fill();
  }
 }
 return canvas;
}
const api={frame,build,atlas};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkTicketOffice=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-transylvania.js ===
// Static carriage ride, reconstructed from two user-supplied panorama views.
(function(root){
'use strict';
const ART={tower:[0,0,512,768],coach:[512,0,1024,256],hub:[512,256,1024,512]};
const C={yellow:[.96,.68,.12],gold:[.83,.52,.09],pink:[.82,.20,.47],red:[.69,.13,.16],
 green:[.12,.36,.23],white:[.94,.93,.84],blue:[.15,.43,.58],steel:[.46,.51,.52],dark:[.10,.12,.13]};
function layout(e){
 let radius=Infinity;
 for(let i=0;i<e.pts.length;i++){
  const a=e.pts[i],b=e.pts[(i+1)%e.pts.length],dx=b[0]-a[0],dz=b[1]-a[1];
  radius=Math.min(radius,Math.abs(dx*(e.cz-a[1])-dz*(e.cx-a[0]))/Math.hypot(dx,dz));
 }
 const scale=radius/5.35,front=[-1,-.13],length=Math.hypot(...front);
 front[0]/=length;front[1]/=length;
 const right=[front[1],-front[0]];
 return {radius,scale,front,right,at:(x,y,z)=>[e.cx+scale*(right[0]*x+front[0]*z),y*scale,e.cz+scale*(right[1]*x+front[1]*z)]};
}
function imageQuad(g,a,b,c,d,region,u0=0,u1=1){
 const offset=g.data.length,[left,top,right,bottom]=region;
 g.quad(a,b,c,d,[0,0,0],9);
 const x0=left+(right-left)*u0,x1=left+(right-left)*u1;
 const uv=[[x0,bottom],[x1,bottom],[x1,top],[x0,bottom],[x1,top],[x0,top]];
 for(let i=0;i<6;i++){g.data[offset+i*10+6]=uv[i][0]/1024;g.data[offset+i*10+7]=uv[i][1]/1024;}
}
function build(g,e){
 const f=layout(e),at=f.at;
 const beam=(a,b,r,c,m=10,sides=4)=>g.beam(at(...a),at(...b),r*f.scale,c,m,sides);
 const quad=(a,b,c,d,col,m=10)=>g.quad(at(...a),at(...b),at(...c),at(...d),col,m);
 const circle=(a,r,y)=>[Math.sin(a)*r,y,Math.cos(a)*r];
 function box(x,y,z,w,h,d,col,m=10){
  const p=[[x-w/2,y,z-d/2],[x+w/2,y,z-d/2],[x+w/2,y,z+d/2],[x-w/2,y,z+d/2]];
  for(let i=0;i<4;i++){const a=p[i],b=p[(i+1)%4];quad(a,b,[b[0],y+h,b[2]],[a[0],y+h,a[2]],col,m);}
  quad([p[0][0],y+h,p[0][2]],[p[3][0],y+h,p[3][2]],[p[2][0],y+h,p[2][2]],[p[1][0],y+h,p[1][2]],col,m);
 }
 function bulb(p,r,col){
  const axes=[[r,0,0],[-r,0,0],[0,r,0],[0,-r,0],[0,0,r],[0,0,-r]];
  const points=axes.map(a=>at(p[0]+a[0],p[1]+a[1],p[2]+a[2]));
  for(const t of [[0,2,4],[4,2,1],[1,2,5],[5,2,0],[0,4,3],[4,1,3],[1,5,3],[5,0,3]])g.tri(points[t[0]],points[t[1]],points[t[2]],col,10);
 }
 function ring(radius,y,thickness,color,segments=48){
  for(let i=0;i<segments;i++)beam(circle(i*Math.PI*2/segments,radius,y),circle((i+1)*Math.PI*2/segments,radius,y),thickness,color,10,4);
 }
 function frustum(low,high,y0,y1,color,art){
  for(let i=0;i<8;i++){
   const a=i*Math.PI/4+Math.PI/8,b=(i+1)*Math.PI/4+Math.PI/8;
   const p=[circle(a,low,y0),circle(b,low,y0),circle(b,high,y1),circle(a,high,y1)];
   if(art)imageQuad(g,...p.map(v=>at(...v)),art);else quad(...p,color);
  }
 }
 // Metal turntable and the low red-and-gold central mechanism.
 for(let i=0;i<64;i++){
  const a=i*Math.PI/32,b=(i+1)*Math.PI/32;
  g.tri(at(0,.16,0),at(...circle(a,5.12,.16)),at(...circle(b,5.12,.16)),[.57,.59,.57],2);
  quad(circle(a,5.12,.02),circle(b,5.12,.02),circle(b,5.12,.16),circle(a,5.12,.16),C.dark);
 }
 frustum(.72,1.32,.25,1.13,C.red);frustum(1.32,1.37,1.13,1.46,C.red);
 frustum(1.37,.83,1.46,2.02,C.yellow,ART.hub);frustum(.83,.60,2.02,2.55,C.red);
 for(const [r,y] of [[.78,.3],[1.32,1.12],[1.38,1.45],[.84,2.02]])ring(r,y,.045,C.gold,24);
 // Four painted tapered panels with arched marquee tops.
 for(let side=0;side<4;side++){
  const angle=side*Math.PI/2,ca=Math.cos(angle),sa=Math.sin(angle);
  const rotate=p=>[p[0]*ca+p[2]*sa,p[1],-p[0]*sa+p[2]*ca];
  const face=(u,v)=>rotate([(u-.5)*2*(.53+(1.65-.53)*v),2.47+(2.78+.44*Math.sin(u*Math.PI))*v,.53+1.12*v]);
  for(let i=0;i<8;i++){
   const u=i/8,v=(i+1)/8;
   imageQuad(g,at(...face(u,0)),at(...face(v,0)),at(...face(v,1)),at(...face(u,1)),ART.tower,u,v);
   beam(face(u,1),face(v,1),.075,C.yellow);
  }
  beam(face(0,0),face(1,0),.10,C.red);
  for(const u of [0,1])beam(face(u,0),face(u,1),.115,C.yellow);
  for(let i=0;i<13;i++){
   const u=(i+.5)/13,p=face(u,1);p[1]-=.14;bulb(p,.047,i%2?C.white:C.red);
  }
  for(const u of [.025,.975])for(let i=0;i<8;i++)bulb(face(u,.12+i*.10),.045,i%2?C.yellow:C.red);
 }
 // Four outward arms and white swan ornaments above the carriage roofs.
 function swan(x,z,a){
  const ux=Math.cos(a),uz=-Math.sin(a),point=(s,y)=>[x+ux*s,y,z+uz*s];
  for(let i=0;i<6;i++){
   const spread=-.8+i*.24;
   beam(point(.05,5.54),point(spread,6.25+(.5-Math.abs(spread))*.24),.10,C.white,10,4);
  }
  const neck=[[.05,5.58],[.32,5.94],[.40,6.32],[.34,6.66],[.15,6.88],[-.04,6.91],[-.17,6.83]];
  for(let i=0;i+1<neck.length;i++)beam(point(...neck[i]),point(...neck[i+1]),.065,C.white,10,5);
  bulb(point(-.17,6.83),.09,C.white);bulb(point(-.20,6.85),.018,C.dark);
  beam(point(-.20,6.82),point(-.34,6.80),.027,C.gold,10,4);
 }
 for(let i=0;i<4;i++){
  const a=Math.PI/4+i*Math.PI/2,outer=circle(a,3.55,5.10),inner=circle(a,1.85,4.92);
  beam(inner,outer,.16,C.yellow,10,6);
  beam(circle(a,2.5,2.65),outer,.075,C.yellow);
  beam(circle(a,3.55,2.15),outer,.075,C.gold);
  beam(circle(a,3.55,2.30),circle(a,3.55,4.20),.115,C.pink);
  bulb(outer,.24,C.yellow);bulb([outer[0],outer[1],outer[2]+.02],.14,C.white);
  swan(outer[0],outer[2],a);
 }
 // Carriages keep their wheels and passenger cages, rather than generic blocks.
 function coach(angle,index){
  const center=circle(angle,3.48,0),tangent=[Math.cos(angle),-Math.sin(angle)],radial=[Math.sin(angle),Math.cos(angle)];
  const p=(x,y,z)=>[center[0]+tangent[0]*x+radial[0]*z,y,center[2]+tangent[1]*x+radial[1]*z];
  const color=[C.pink,C.red,C.green,C.blue][index];
  const q=(a,b,c,d,col,m=10)=>quad(p(...a),p(...b),p(...c),p(...d),col,m);
  for(const side of [-1,1]){
   q([-1.08,.67,side*.51],[1.08,.67,side*.51],[1.08,1.27,side*.51],[-1.08,1.27,side*.51],color);
   imageQuad(g,at(...p(-.97,.72,side*.525)),at(...p(.97,.72,side*.525)),at(...p(.97,1.18,side*.525)),at(...p(-.97,1.18,side*.525)),ART.coach,side<0?1:0,side<0?0:1);
   for(const y of [.65,1.29,1.65])beam(p(-1.12,y,side*.54),p(1.12,y,side*.54),.035,C.gold,10,3);
   for(const x of [-1.1,-.36,.36,1.1])beam(p(x,1.27,side*.54),p(x,1.68,side*.54),.028,C.gold,10,3);
  }
  q([-1.08,.67,-.51],[-1.08,.67,.51],[-1.08,1.27,.51],[-1.08,1.27,-.51],color);
  q([1.08,.67,.51],[1.08,.67,-.51],[1.08,1.27,-.51],[1.08,1.27,.51],color);
  q([-1.05,.68,-.5],[1.05,.68,-.5],[1.05,.68,.5],[-1.05,.68,.5],C.dark);
  for(const x of [-.55,.55]){
   q([x-.34,.86,-.42],[x+.34,.86,-.42],[x+.34,.86,.42],[x-.34,.86,.42],C.red);
   beam(p(x,.87,-.43),p(x,1.3,-.43),.065,C.red,10,4);
  }
  for(const x of [-.92,.92])for(const z of [-.46,.46])beam(p(x,1.26,z),p(x,2.37,z),.027,color,10,3);
  const roof=(a,y)=>p(Math.cos(a)*1.25,y,Math.sin(a)*.70);
  for(let i=0;i<16;i++){
   const a=i*Math.PI/8,b=(i+1)*Math.PI/8;
   quad(roof(a,2.30),roof(b,2.30),roof(b,2.46),roof(a,2.46),color);
   g.tri(at(...p(0,2.52,0)),at(...roof(a,2.46)),at(...roof(b,2.46)),C.yellow,10);
  }
  for(const x of [-.92,.92]){
   bulb(p(x,2.55,0),.10,C.pink);
   for(const side of [-1,1]){
    const z=side*.65,cy=.65,r=.49;
    for(let j=0;j<16;j++){
     const a=j*Math.PI/8,b=(j+1)*Math.PI/8;
     beam(p(x+Math.cos(a)*r,cy+Math.sin(a)*r,z),p(x+Math.cos(b)*r,cy+Math.sin(b)*r,z),.026,C.gold,10,3);
    }
    for(let j=0;j<8;j++){
     const a=j*Math.PI/4;
     beam(p(x,cy,z),p(x+Math.cos(a)*r,cy+Math.sin(a)*r,z),.014,C.gold,10,3);
    }
    bulb(p(x,cy,z),.075,C.yellow);
   }
  }
  beam(p(-.9,.41,-.46),p(.9,.41,.46),.06,C.yellow);
 }
 for(let i=0;i<4;i++)coach(Math.PI/4+i*Math.PI/2,i);
 // Dracula-shaped finial and the small crown below it.
 beam([0,5.58,0],[0,6.10,0],.26,C.yellow,10,10);ring(.61,5.97,.065,C.white,20);
 for(let i=0;i<12;i++)beam(circle(i*Math.PI/6,.51,5.98),circle(i*Math.PI/6,.47,6.12),.033,C.white,10,4);
 box(0,6.10,0,.32,.66,.22,[.14,.11,.21]);
 quad([-.17,6.65,-.1],[.17,6.65,-.1],[.34,6.13,-.18],[-.34,6.13,-.18],[.20,.10,.25]);
 beam([-.10,6.12,0],[-.12,5.99,.02],.065,C.dark);beam([.1,6.12,0],[.14,5.99,.02],.065,C.dark);
 bulb([0,6.91,.01],.155,[.77,.77,.65]);
 beam([0,7.02,.01],[0,7.20,.01],.15,C.dark,10,10);ring(.20,7.02,.024,C.dark,16);
 beam([-.14,6.64,0],[-.29,6.35,.01],.055,[.14,.11,.21]);beam([.14,6.64,0],[.35,6.48,.04],.055,[.14,.11,.21]);
 // Green wire fence with an opening toward the ticket office.
 const fenceR=5.22;
 for(let i=0;i<48;i++){
  const a=i*Math.PI/24,b=(i+1)*Math.PI/24,mid=(a+b)/2;
  if(Math.min(mid,Math.PI*2-mid)<.19)continue;
  for(const y of [.24,1.49])beam(circle(a,fenceR,y),circle(b,fenceR,y),.022,C.green,10,4);
  beam(circle(a,fenceR,.23),circle(a,fenceR,1.5),i%4===0?.043:.010,C.green,10,3);
  const c=(a+b)/2;beam(circle(c,fenceR,.23),circle(c,fenceR,1.49),.009,C.green,10,3);
  for(const y of [.65,1.05])beam(circle(a,fenceR,y),circle(b,fenceR,y),.008,C.green,10,3);
 }
 // A blue translucent-looking arched entry canopy stays below the tall sculpture.
 const centerX=1.17;
 for(const x of [-.10,2.44])for(const z of [4.0,5.15])beam([x,.18,z],[x,2.50,z],.055,C.green,10,6);
 for(let i=0;i<16;i++){
  const a=-Math.PI/2+i*Math.PI/16,b=-Math.PI/2+(i+1)*Math.PI/16;
  const p=(t,z)=>[centerX+Math.sin(t)*1.46,2.42+Math.cos(t)*.53,z];
  quad(p(a,3.88),p(b,3.88),p(b,5.28),p(a,5.28),[.37,.62,.71],3);
  for(const z of [3.88,5.28])beam(p(a,z),p(b,z),.024,C.blue,10,4);
 }
 box(2.65,.18,4.50,.52,1.11,.48,C.yellow);
 box(2.61,.20,4.17,.32,.48,.10,C.dark);
}
function atlas(){
 const cv=document.createElement('canvas');cv.width=cv.height=1024;
 const c=cv.getContext('2d');c.fillStyle='#122a40';c.fillRect(0,0,1024,1024);
 function ellipse(x,y,rx,ry,color){c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=color;c.fill();}
 function character(x,y,s,kind){
  c.save();c.translate(x,y);c.scale(s,s);
  const cape=kind===0?'#101c30':kind===1?'#cf7247':kind===2?'#c6cab6':'#74574b';
  c.fillStyle=cape;c.beginPath();c.moveTo(-30,5);c.lineTo(-65,150);c.lineTo(60,150);c.lineTo(28,5);c.closePath();c.fill();
  ellipse(0,0,23,36,kind===3?'#937863':'#dad6bd');
  if(kind===0){
   c.fillStyle='#111827';c.beginPath();c.moveTo(-24,-8);c.lineTo(-18,-38);c.lineTo(22,-35);c.lineTo(24,-4);c.lineTo(7,-24);c.lineTo(0,-15);c.lineTo(-8,-25);c.closePath();c.fill();
   c.fillStyle='#643963';c.beginPath();c.moveTo(-30,6);c.lineTo(0,48);c.lineTo(31,6);c.lineTo(18,71);c.lineTo(-16,71);c.fill();
  }else if(kind===1){
   ellipse(-24,-2,10,39,'#c86d35');ellipse(22,-7,12,35,'#b76031');
  }else if(kind===2){
   c.strokeStyle='#8d9e97';c.lineWidth=3;
   for(let i=0;i<7;i++){c.beginPath();c.moveTo(-23,-22+i*8);c.lineTo(23,-31+i*8);c.stroke();}
  }else{ellipse(0,20,17,13,'#bda783');}
  for(const side of [-1,1]){ellipse(side*8,-4,3,4,'#f9faf2');ellipse(side*8,-3,1.7,2.5,'#1b2730');}
  c.strokeStyle='#645466';c.lineWidth=2;c.beginPath();c.moveTo(-7,17);c.quadraticCurveTo(0,21,7,15);c.stroke();
  c.restore();
 }
 const sky=c.createLinearGradient(0,0,0,768);sky.addColorStop(0,'#65a6bd');sky.addColorStop(.45,'#143348');sky.addColorStop(1,'#071727');
 c.fillStyle=sky;c.fillRect(0,0,512,768);
 c.strokeStyle='#d4a441';c.lineWidth=12;c.strokeRect(10,12,492,742);
 // Marquee stripes and deliberately redrawn character art, without panorama pixels.
 for(let y=18;y<210;y+=36){c.fillStyle='#78b5ce';c.fillRect(20,y,472,14);}
 c.fillStyle='#e2e4cb';c.fillRect(34,95,444,86);c.strokeStyle='#a42f4b';c.lineWidth=4;c.strokeRect(34,95,444,86);
 c.save();c.translate(45,140);c.font='bold 49px Georgia,serif';c.textBaseline='middle';
 c.scale(422/c.measureText('HOTEL TRANSYLVANIA').width,1);c.fillStyle='#243949';c.fillText('HOTEL TRANSYLVANIA',0,0);c.restore();
 for(let i=0;i<15;i++)for(const y of [28,198])ellipse(33+i*32,y,7,7,i%2?'#eee7b8':'#a62645');
 character(147,448,1.10,1);character(260,387,1.66,0);character(366,469,1.05,2);character(87,565,.70,3);
 c.fillStyle='#173d44';c.beginPath();c.moveTo(20,718);c.quadraticCurveTo(230,651,492,710);c.lineTo(492,755);c.lineTo(20,755);c.fill();
 c.fillStyle='#23573f';c.fillRect(512,0,512,256);c.strokeStyle='#d0a640';c.lineWidth=10;c.strokeRect(519,7,498,242);
 for(let i=0;i<4;i++)character(575+i*125,92,.76,i);
 c.fillStyle='#3d7567';c.fillRect(512,256,512,256);
 c.fillStyle='#7ba3a0';c.beginPath();c.moveTo(512,415);c.quadraticCurveTo(780,310,1024,417);c.lineTo(1024,503);c.lineTo(512,503);c.fill();
 for(let i=0;i<5;i++){
  c.fillStyle=i%2?'#365044':'#263e35';c.fillRect(560+i*91,314,44,128);
  c.beginPath();c.moveTo(546+i*91,315);c.lineTo(582+i*91,274-i%2*24);c.lineTo(618+i*91,315);c.fill();
 }
 c.strokeStyle='#d5a547';c.lineWidth=10;c.strokeRect(519,263,498,242);
 return cv;
}
const api={layout,build,atlas};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkTransylvania=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-upside-down-house.js ===
// Exterior reconstructed from the user's Tramvaynaya Street panoramas.
(function(root){
'use strict';
const C={wood:[.31,.23,.23],roof:[.76,.18,.075],edge:[.88,.25,.12],white:[.91,.92,.89],
 glass:[.20,.27,.28],dark:[.16,.17,.18],soil:[.17,.15,.12],pot:[.67,.69,.65],gold:[.85,.66,.14]};
function footprint(e){
 // Clockwise quarter-turn about the mapped centre, facing the adjacent path.
 return e.pts.map(([x,z])=>[e.cx-(z-e.cz),e.cz+(x-e.cx)]);
}
function inside(p,x,z){
 let hit=false;
 for(let i=0,j=p.length-1;i<p.length;j=i++)if((p[i][1]>z)!==(p[j][1]>z)&&x<(p[j][0]-p[i][0])*(z-p[i][1])/(p[j][1]-p[i][1])+p[i][0])hit=!hit;
 return hit;
}
function nearBoundary(p,x,z,pad){
 return p.some((a,i)=>{
  const b=p[(i+1)%p.length],dx=b[0]-a[0],dz=b[1]-a[1];
  const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz)));
  return Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz)<=pad;
 });
}
function applyGround(cats,park,e){
 const rotated=footprint(e),both=e.pts.concat(rotated),pad=park.mpp*Math.SQRT2;
 const xs=both.map(p=>p[0]),zs=both.map(p=>p[1]);
 const x0=Math.max(0,Math.floor((Math.min(...xs)-pad-park.x0)/park.mpp));
 const x1=Math.min(park.w-1,Math.ceil((Math.max(...xs)+pad-park.x0)/park.mpp));
 const z0=Math.max(0,Math.floor((Math.min(...zs)-pad-park.z0)/park.mpp));
 const z1=Math.min(park.h-1,Math.ceil((Math.max(...zs)+pad-park.z0)/park.mpp));
 for(let iz=z0;iz<=z1;iz++)for(let ix=x0;ix<=x1;ix++){
  const x=park.x0+(ix+.5)*park.mpp,z=park.z0+(iz+.5)*park.mpp,index=iz*park.w+ix;
  if((cats[index]&31)===5&&(inside(e.pts,x,z)||nearBoundary(e.pts,x,z,pad)))cats[index]=(cats[index]&64)|11;
  if(inside(rotated,x,z))cats[index]=(cats[index]&64)|5;
 }
}
function frame(e){
 const [backRight,backLeft,left,right]=footprint(e);
 const width=Math.hypot(right[0]-left[0],right[1]-left[1]);
 const mid=[(left[0]+right[0])/2,(left[1]+right[1])/2];
 const depth=Math.hypot((backLeft[0]+backRight[0])/2-mid[0],(backLeft[1]+backRight[1])/2-mid[1]);
 const across=[(right[0]-left[0])/width,(right[1]-left[1])/width],front=[-across[1],across[0]];
 return {width,depth,front,right:across,center:mid,height:6.8,at:(x,y,d)=>{
  const u=x/width+.5,t=-d/depth;
  const a=left.map((v,i)=>v+(right[i]-v)*u),b=backLeft.map((v,i)=>v+(backRight[i]-v)*u);
  return [a[0]+(b[0]-a[0])*t,y,a[1]+(b[1]-a[1])*t];
 }};
}
function build(g,e){
 const f=frame(e),at=f.at,W=f.width/2,D=f.depth;
 const quad=(a,b,c,d,col,mat=12)=>g.quad(at(...a),at(...b),at(...c),at(...d),col,mat);
 const tri=(a,b,c,col,mat=12)=>g.tri(at(...a),at(...b),at(...c),col,mat);
 const beam=(a,b,r,col,mat=7,sides=4)=>g.beam(at(...a),at(...b),r,col,mat,sides);
 function box(x,y,d,w,h,depth,col,mat=7){
  const p=[[x-w/2,y,d-depth/2],[x+w/2,y,d-depth/2],[x+w/2,y,d+depth/2],[x-w/2,y,d+depth/2]];
  for(let i=0;i<4;i++){const a=p[i],b=p[(i+1)%4];quad(a,b,[b[0],y+h,b[2]],[a[0],y+h,a[2]],col,mat);}
  quad([p[0][0],y+h,p[0][2]],[p[3][0],y+h,p[3][2]],[p[2][0],y+h,p[2][2]],[p[1][0],y+h,p[1][2]],col,mat);
 }
 function window(x,y,d,w,h,side=0){
  const p=(u,v,out=0)=>side?[x+side*out,v,d+u]:[x+u,v,d+out];
  quad(p(-w/2,y),p(w/2,y),p(w/2,y+h),p(-w/2,y+h),C.glass,3);
  for(const u of [-w/2,0,w/2])beam(p(u,y,.025),p(u,y+h,.025),u===0?.023:.045,C.white);
  for(const v of [y,y+h])beam(p(-w/2,v,.025),p(w/2,v,.025),.045,C.white);
 }
 // The rotated footprint carries the upper walls; the roof is below them.
 box(0,2.28,-D/2,W*2,4.27,D,C.wood,12);
 box(0,2.35,.20,2.65,4.20,.62,C.wood,12);
 const roofD=y=>.22-(2.30-y)*.25;
 for(const s of [-1,1]){
  quad([s*1.35,2.30,.22],[s*(W+.20),2.30,.22],[s*(W-.55),.13,roofD(.13)],[s*.83,.13,roofD(.13)],C.roof,11);
  quad([s*(W+.20),2.30,.22],[s*(W+.20),2.30,-D-.20],[s*(W-.55),.13,-D+.48],[s*(W-.55),.13,roofD(.13)],C.roof,11);
  beam([s*1.35,2.30,.25],[s*(W+.20),2.30,.25],.065,C.edge,10);
  // Downward-pointing dormer windows sit on the low red slopes.
  const x=s*(W+1.35)/2,p=(u,y)=>[x+u,y,roofD(y)+.04];
  const polygon=[p(-.48,1.91),p(.48,1.91),p(.48,1.42),p(0,.89),p(-.48,1.42)];
  quad(polygon[4],polygon[3],polygon[2],polygon[0],C.glass,3);
  tri(polygon[0],polygon[2],polygon[1],C.glass,3);
  for(let i=0;i<5;i++)beam(polygon[i],polygon[(i+1)%5],.045,C.white);
  beam(p(-.46,1.43),p(.46,1.43),.026,C.white);
 }
 quad([-W-.20,2.30,-D-.20],[W+.20,2.30,-D-.20],[W-.55,.13,-D+.48],[-W+.55,.13,-D+.48],C.roof,11);
 // Broad foundation cap above the walls, with a stepped central projection.
 box(0,6.55,-D/2,W*2+.70,.25,D+.78,C.dark,2);
 box(0,6.55,.47,3.02,.25,.94,C.dark,2);
 for(const [a,b] of [[[-W-.35,6.54,.40],[W+.35,6.54,.40]],
  [[-W-.35,6.54,-D-.38],[-W-.35,6.54,.40]],[[W+.35,6.54,.40],[W+.35,6.54,-D-.38]]])beam(a,b,.036,C.white);
 beam([-1.51,6.54,.95],[1.51,6.54,.95],.036,C.white);
 // Two upper front windows and inverted flower boxes above them.
 for(const s of [-1,1]){
  const x=s*(W+1.35)/2;
  window(x,3.58,.025,.94,1.24);
  box(x,4.99,.10,.80,.18,.28,C.pot);
  for(let i=0;i<9;i++){
   const u=x-.34+i*.083,y=4.87+(i%3)*.025;
   beam([u,5.0,.18],[u,y,.20],.010,[.23,.35,.20],7,3);
   box(u,y,.205,.055,.045,.04,i%2?[.73,.44,.24]:[.65,.31,.41]);
  }
 }
 for(const s of [-1,1])window(s*(W+.015),3.48,-D*.50,1.02,1.23,s);
 for(const x of [-W*.52,W*.52])window(x,3.58,-D-.018,1.0,1.24);
 // An upright entrance is cut into the upside-down roof; no interior is modelled.
 window(0,.28,.54,1.03,2.05);
 beam([.28,.52,.59],[.28,.80,.59],.017,[.59,.62,.61],2,4);
 for(let i=0;i<3;i++)box(0,.035+i*.075,.97-i*.22,1.20,.075,.48,[.38,.36,.31],1);
 for(const s of [-1,1]){
  beam([s*1.34,2.40,.62],[s*.79,.08,.93],.065,C.white);
  beam([s*1.43,2.41,.59],[s*.89,.07,.91],.043,C.edge,10);
 }
 // Small inverted balcony: white balusters hang below the heavy upper rail.
 box(0,2.91,.66,2.95,.15,.86,C.white);
 box(0,2.20,.62,2.84,.07,.72,C.white);
 for(let i=0;i<8;i++){
  const x=-1.30+i*2.60/7;
  beam([x,2.26,.99],[x,2.91,.99],.020,C.white);
  for(const y of [2.36,2.71]){
   beam([x,y-.06,.99],[x,y,.99],.041,C.white,7,5);
   beam([x,y,.99],[x,y+.06,.99],.041,C.white,7,5);
  }
 }
 // Two inverted planters with bare trunks and fine dangling roots.
 for(const x of [-.93,.93]){
  for(let i=0;i<12;i++){
   const a=i*Math.PI/6,b=(i+1)*Math.PI/6;
   const p=(t,y,r)=>[x+Math.cos(t)*r,y,.80+Math.sin(t)*r];
   quad(p(a,6.49,.15),p(b,6.49,.15),p(b,6.13,.24),p(a,6.13,.24),C.pot,7);
   tri([x,6.12,.80],p(a,6.12,.23),p(b,6.12,.23),C.soil,7);
   beam(p(a,6.46,.157),p(a,6.16,.236),.008,C.white,7,3);
  }
  beam([x,6.12,.80],[x-.05,5.57,.82],.048,[.50,.51,.47],7,5);
  beam([x-.05,5.57,.82],[x+.03,5.02,.86],.031,[.50,.51,.47],7,5);
  for(let i=0;i<7;i++){
   const a=i*2.4,dx=Math.cos(a)*(.15+i*.018),dz=Math.sin(a)*.11;
   const from=[x+.03,5.04,.86],mid=[x+dx,4.78-i*.025,.88+dz];
   beam(from,mid,.010,[.40,.39,.33],7,3);
   for(const s of [-1,1])beam(mid,[mid[0]+s*.11,mid[1]-.20-(i%2)*.05,mid[2]+s*.04],.005,[.43,.42,.34],7,3);
  }
 }
 // The photographed maroon boat and yellow watering can beneath the top slab.
 for(let i=0;i<8;i++){
  const a=i/8,b=(i+1)/8,p=(t,top,d=.73)=>[1.57+t*2.53,5.65+(top?.34:-.05)*Math.sin(t*Math.PI),d];
  quad(p(a,0),p(b,0),p(b,1),p(a,1),[.44,.23,.28],10);
  quad(p(a,1),p(b,1),p(b,1,.12),p(a,1,.12),[.36,.19,.23],10);
  beam(p(a,0),p(b,0),.026,[.12,.32,.56],10);
 }
 box(1.65,5.96,.24,.24,.30,.20,C.gold,10);
 beam([1.78,6.07,.26],[2.03,5.91,.27],.029,C.gold,10);
 for(let i=0;i<10;i++){
  const a=i*Math.PI/5,b=(i+1)*Math.PI/5;
  beam([1.65+Math.cos(a)*.22,6.40+Math.sin(a)*.08,.10],[1.65+Math.cos(b)*.22,6.40+Math.sin(b)*.08,.10],.009,C.gold,10,3);
 }
 // A short upside-down stair flight is visible at the upper right corner.
 for(let i=0;i<6;i++)box(W+.13,5.58+i*.15,-.08-i*.27,.36,.15,.28,C.white);
}
const api={frame,build,footprint,applyGround,inside,nearBoundary};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkUpsideDownHouse=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-house-surroundings.js ===
// The small waterfront structures beside the upside-down house.
(function(root){
'use strict';
const House=typeof module!=='undefined'&&module.exports?require('./park-upside-down-house.js'):root.ParkUpsideDownHouse;
const C={wood:[.28,.23,.22],dark:[.12,.14,.17],white:[.89,.91,.88],glass:[.17,.23,.25],steel:[.48,.54,.56],red:[.75,.17,.07],concrete:[.57,.56,.51],blue:[.12,.47,.70]};
const sites={policePost:{x:-10,d:-1.2,w:3.5,depth:2.25,h:2.65},shoreTicket:{x:7.8,d:-.65,w:2.2,depth:1.85,h:2.75}};
// The entrance landing and crossbar are traced from World Imagery.
const landing={x:-12.45,z:-410.10}, head={x:-36.36,z:-442.34};
const dx=head.x-landing.x,dz=head.z-landing.z,reach=Math.hypot(dx,dz);
const pier={...landing,heading:Math.atan2(dx,-dz),reach,width:1.95,span:19.35,headWidth:2.3,rise:.28,ramp:3.8};
const forwardX=dx/reach,forwardZ=dz/reach,rightX=-forwardZ,rightZ=forwardX;
function atPier(across,along){return {x:landing.x+across*rightX+along*forwardX,z:landing.z+across*rightZ+along*forwardZ};}
function heightAt(x,z){
 if(x< -46||x> -10||z< -451||z> -408)return null;
 const offX=x-landing.x,offZ=z-landing.z;
 const across=offX*rightX+offZ*rightZ,along=offX*forwardX+offZ*forwardZ;
 if(Math.abs(along-reach)<=pier.headWidth/2&&Math.abs(across)<=pier.span/2)return pier.rise;
 if(along>=0&&along<reach&&Math.abs(across)<=pier.width/2)return pier.rise*Math.min(1,along/pier.ramp);
 return null;
}
const berths=[
 [-7.25,1],[-2.45,1],[2.45,1],[7.25,1],[-6.5,-1],[5.8,-1]
].map(([across,side],i)=>({
 ...atPier(across,reach+side*3.25),heading:pier.heading+(side<0?Math.PI:0),
 board:atPier(across,reach+side*.63),approach:atPier(across,reach),
 model:i%2?'catamaranWhite':'catamaranBlue',along:reach+i*1.7,
}));
function rect(f,x,d,w,depth){return [[x-w/2,d-depth/2],[x+w/2,d-depth/2],[x+w/2,d+depth/2],[x-w/2,d+depth/2]].map(p=>{const q=f.at(p[0],0,p[1]);return [q[0],q[2]];});}
function orientCabin(e,p){
 // Quarter-turn toward the house, around the police cabin's existing centre.
 return e.kind==='policePost'?[e.cx+p[2]-e.cz,p[1],e.cz-p[0]+e.cx]:p;
}
function footprint(e){const s=sites[e.kind];return rect(House.frame(e.house),s.x,s.d,s.w,s.depth).map(([x,z])=>{const p=orientCabin(e,[x,0,z]);return [p[0],p[2]];});}
function layout(house,kind){const s=sites[kind],p=House.frame(house).at(s.x,0,s.d);return {cx:p[0],cz:p[2],house};}
function tools(g,house){
 const at=House.frame(house).at;
 const quad=(a,b,c,d,col,mat=7)=>g.quad(at(...a),at(...b),at(...c),at(...d),col,mat);
 const beam=(a,b,r,col=C.steel,mat=2,sides=4)=>g.beam(at(...a),at(...b),r,col,mat,sides);
 function box(x,y,d,w,h,depth,col,mat=7){
  const p=[[x-w/2,y,d-depth/2],[x+w/2,y,d-depth/2],[x+w/2,y,d+depth/2],[x-w/2,y,d+depth/2]];
  for(let i=0;i<4;i++){const a=p[i],b=p[(i+1)%4];quad(a,b,[b[0],y+h,b[2]],[a[0],y+h,a[2]],col,mat);}
  quad([x-w/2,y+h,d-depth/2],[x-w/2,y+h,d+depth/2],[x+w/2,y+h,d+depth/2],[x+w/2,y+h,d-depth/2],col,mat);
 }
 function window(x,d,y,w,h,door=false){
  quad([x-w/2,y,d],[x+w/2,y,d],[x+w/2,y+h,d],[x-w/2,y+h,d],C.glass,3);
  for(const u of [-w/2,w/2])beam([x+u,y,d+.025],[x+u,y+h,d+.025],.035,C.white,7);
  for(const v of [y,y+h])beam([x-w/2,v,d+.025],[x+w/2,v,d+.025],.04,C.white,7);
  if(!door)beam([x,y,d+.03],[x,y+h,d+.03],.025,C.white,7);
  beam([x-w/2,y+h*.38,d+.03],[x+w/2,y+h*.38,d+.03],.022,C.white,7);
  if(door)beam([x+w*.30,y+.85,d+.06],[x+w*.30,y+1.08,d+.06],.018,C.steel);
 }
 function sign(x,d,y,w,h,row){
  const start=g.data.length;quad([x-w/2,y,d],[x+w/2,y,d],[x+w/2,y+h,d],[x-w/2,y+h,d],[0,0,0],13);
  const top=row*.5+.015,bottom=(row+1)*.5-.015,uv=[[.02,bottom],[.98,bottom],[.98,top],[.02,bottom],[.98,top],[.02,top]];
  for(let i=0;i<6;i++){g.data[start+i*10+6]=uv[i][0];g.data[start+i*10+7]=uv[i][1];}
 }
 return {at,quad,beam,box,window,sign};
}
function cabin(g,e){
 const start=g.data.length,s=sites[e.kind],{box,quad,beam,window,sign}=tools(g,e.house),x=s.x,d=s.d,front=d+s.depth/2,police=e.kind==='policePost';
 box(x,.015,d,s.w+.6,.12,s.depth+.7,C.concrete,1);
 box(x,.15,d,s.w,2.23,s.depth,C.wood,police?1:12);
 box(x,.13,d,s.w+.04,.12,s.depth+.04,C.dark,2);
 box(x,2.38,d,s.w+.4,s.h-2.38,s.depth+.35,C.dark,2);
 beam([x-s.w/2-.2,2.39,front+.18],[x+s.w/2+.2,2.39,front+.18],.025,C.white,7);
 sign(x,front+.19,2.40,s.w+.28,s.h-2.43,police?0:1);
 if(police){
  // Slim door on the left, broad divided window on the right.
  for(let i=0;i<23;i++){const u=x-s.w/2+.05+i*.15;beam([u,.26,front+.01],[u,2.36,front+.01],.008,[.38,.34,.32],7,3);}
  window(x-1.12,front+.025,.22,.65,2.02,true);
  window(x+.53,front+.035,.42,1.92,1.8);
  box(x-.62,1.10,front+.045,.19,.13,.02,[.57,.20,.14]);
 }else{
  window(x-.53,front+.035,.98,.72,1.15);window(x+.48,front+.035,.98,.72,1.15);
  box(x,.92,front+.13,2.03,.07,.30,C.white);
  // A matching inverted red roof skirt wraps the little ticket booth.
  for(const side of [-1,1]){
   quad([x+side*(s.w/2+.14),.98,front+.14],[x+side*(s.w/2+.14),.98,d-s.depth/2],[x+side*(s.w/2-.16),.15,d-s.depth/2+.12],[x+side*(s.w/2-.16),.15,front-.12],C.red,11);
  }
  quad([x-s.w/2-.14,.98,front+.14],[x+s.w/2+.14,.98,front+.14],[x+s.w/2-.16,.15,front-.12],[x-s.w/2+.16,.15,front-.12],C.red,11);
  for(const side of [-1,1])beam([x+side*(s.w/2+.14),.98,front+.16],[x+side*(s.w/2-.16),.15,front-.10],.034,C.white,7);
  for(const u of [-.7,.7])box(x+u,2.22,front+.10,.12,.12,.12,C.white);
 }
 if(police)for(let i=start;i<g.data.length;i+=10){
  const p=orientCabin(e,g.data.slice(i,i+3)),nx=g.data[i+3],nz=g.data[i+5];
  g.data[i]=p[0];g.data[i+2]=p[2];g.data[i+3]=nz;g.data[i+5]=-nx;
 }
}
function stairs(g,e){
 const {box,beam}=tools(g,e),x=5.15,top=3.35,run=4.7,end=-4.5,steel=C.steel;
 // An exterior steel flight, with an unobstructed entrance below the house.
 for(const u of [x-.64,x+.64]){
  beam([u,.12,.20],[u,top,end],.065,steel,2);
  beam([u,1.04,.20],[u,top+.98,end],.035,steel,2);
  for(let i=0;i<=4;i++){const t=i/4,d=.20-run*t,y=.12+(top-.12)*t;beam([u,y,d],[u,y+.98,d],.027,steel);}
 }
 for(let i=0;i<17;i++){
  const d=.20-(i+.5)*run/17,y=.12+(i+1)*(top-.12)/17;
  box(x,y-.045,d,1.28,.045,.27,[.39,.43,.43],2);
 }
 box(x,top-.10,end-.70,1.42,.10,1.43,steel,2);
 for(const u of [x-.70,x+.70]){
  for(const d of [end,end-1.4])beam([u,.05,d],[u,top+1,d],.045,steel);
  for(const y of [top+.5,top+1])beam([u,y,end],[u,y,end-1.4],.03,steel);
 }
 for(const y of [top+.5,top+1])beam([x-.7,y,end-1.4],[x+.7,y,end-1.4],.03,steel);
 // Horizontal frame cross braces stay outside the walking treads.
 for(const u of [x-.7,x+.7])beam([u,.25,end],[u,top-.1,end-1.4],.027,steel);
}
function mooring(g){
 const point=(across,y,along)=>{const p=atPier(across,along);return [p.x,y,p.z];};
 const deck=[.44,.41,.35], frame=[.25,.28,.29], trim=[.70,.57,.21];
 function plank(a,b,c,d,shade){g.quad(a,b,c,d,deck.map(channel=>channel*shade),12);}
 const half=pier.width/2, side=pier.span/2, end=pier.headWidth/2;
 const length=reach-end, count=Math.ceil(length/.32);
 for(let i=0;i<count;i++){
  const a=i*length/count,b=(i+1)*length/count;
  const low=pier.rise*Math.min(1,a/pier.ramp),high=pier.rise*Math.min(1,b/pier.ramp);
  plank(point(-half,low,a),point(half,low,a),point(half,high,b),point(-half,high,b),.92+(i%5)*.042);
 }
 const panelCount=Math.ceil(pier.span/.32);
 for(let i=0;i<panelCount;i++){
  const a=i*pier.span/panelCount-side,b=(i+1)*pier.span/panelCount-side;
  plank(point(a,pier.rise,reach-end),point(b,pier.rise,reach-end),
    point(b,pier.rise,reach+end),point(a,pier.rise,reach+end),.92+(i%7)*.032);
 }
 for(const sign of [-1,1]){
  for(let along=4;along<length-1;along+=3.4){
   const u=sign*(half-.065);
   g.beam(point(u,.05,along),point(u,1.17,along),.038,C.blue,2,4);
   if(along+3.4<length)g.beam(point(u,1.17,along),point(u,1.17,along+3.4),.022,trim,2,4);
  }
  for(let across=-side+.55;across<side;across+=2.05){
   const a=reach+sign*(end-.10);
   g.beam(point(across,.035,a),point(across,.27,a),.13,frame,7,8);
   g.beam(point(across,.28,a),point(across,.38,a),.032,frame,2,5);
   g.beam(point(across-.13,.38,a),point(across+.13,.38,a),.024,frame,2,5);
  }
 }
}
function applyGround(cats,park,entries){
 const house=entries.find(e=>e.kind==='upsideDownHouse'),f=House.frame(house);
 const old=[5,6,122].map(i=>park.buildings[i].pts),pad=park.mpp*Math.SQRT2;
 const polygons=entries.filter(e=>sites[e.kind]).map(footprint).concat([rect(f,5.15,-2.8,1.48,6.8)]);
 const points=old.concat(polygons).flat(),xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
 const x0=Math.max(0,Math.floor((Math.min(...xs)-pad-park.x0)/park.mpp)),x1=Math.min(park.w-1,Math.ceil((Math.max(...xs)+pad-park.x0)/park.mpp));
 const z0=Math.max(0,Math.floor((Math.min(...zs)-pad-park.z0)/park.mpp)),z1=Math.min(park.h-1,Math.ceil((Math.max(...zs)+pad-park.z0)/park.mpp));
 // Retire only the old building categories; the lake and other structures survive.
 for(let iz=z0;iz<=z1;iz++)for(let ix=x0;ix<=x1;ix++){
  const index=iz*park.w+ix,x=park.x0+(ix+.5)*park.mpp,z=park.z0+(iz+.5)*park.mpp;
  if((cats[index]&31)===5&&old.some(p=>House.inside(p,x,z)||House.nearBoundary(p,x,z,pad)))cats[index]=(cats[index]&64)|11;
  if(polygons.some(p=>House.inside(p,x,z)))cats[index]=(cats[index]&64)|5;
 }
}
function atlas(){
 const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=256;
 const c=canvas.getContext('2d');c.fillStyle='#20252d';c.fillRect(0,0,1024,256);
 c.textAlign='center';c.textBaseline='middle';c.font='bold 100px Arial, sans-serif';c.fillStyle='#eeeeeb';c.fillText('ПОЛИЦИЯ',512,67);
 c.save();c.translate(512,192);c.rotate(Math.PI);c.fillStyle='#edcf6f';c.font='bold 112px Arial, sans-serif';c.fillText('КАССА',0,0);c.restore();
 return canvas;
}
const api={sites,pier,berths,atPier,heightAt,layout,footprint,cabin,stairs,mooring,applyGround,atlas};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkHouseSurroundings=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-veranda.js ===
// Veranda cafe reconstructed from the user's four October 2026 panoramas.
(function(root){
'use strict';
const C={white:[.88,.88,.81],wood:[.37,.25,.17],timber:[.47,.29,.16],dark:[.16,.14,.12],roof:[.34,.27,.23],glass:[.13,.19,.19],green:[.13,.34,.19],pink:[.87,.16,.44],stone:[.84,.83,.76]};
function frame(e){
 const p=e.pts,a=p[0],b=p[3],width=Math.hypot(b[0]-a[0],b[1]-a[1]),depth=Math.hypot(p[1][0]-a[0],p[1][1]-a[1]);
 const right=[(b[0]-a[0])/width,(b[1]-a[1])/width],front=[-right[1],right[0]];
 return {width,depth,right,front,at:(x,y,d)=>[a[0]+right[0]*x+front[0]*d,y,a[1]+right[1]*x+front[1]*d]};
}
// The entrance cuts the southwest corner, facing the approach from the bridge.
function entrance(){
 const left=[-3.5,1.07],right=[-.95,3.62],center=[(left[0]+right[0])/2,(left[1]+right[1])/2],s=Math.SQRT1_2;
 return {left,right,center,halfWidth:1.275,halfCorner:Math.hypot(right[0]-left[0],right[1]-left[1])/2,
  at:(u,y,d)=>[center[0]+s*(u-d),y,center[1]+s*(u+d)]};
}
function frontage(e){
 const gate=entrance(),right=frame(e).width+1;
 const a=gate.at(-gate.halfWidth,0,0),b=gate.at(gate.halfWidth,0,0);
 return [[[-3.5,-.3],gate.left],[gate.left,[a[0],a[2]]],[[b[0],b[2]],gate.right],
  [gate.right,[right,3.62]],[[right,-.3],[right,3.62]]];
}
function tools(g,e,localAt){
 const f=frame(e),at=localAt?(x,y,d)=>f.at(...localAt(x,y,d)):f.at;
 const quad=(a,b,c,d,color,mat=7)=>g.quad(at(...a),at(...b),at(...c),at(...d),color,mat);
 const tri=(a,b,c,color,mat=7)=>g.tri(at(...a),at(...b),at(...c),color,mat);
 const beam=(a,b,r,color=C.wood,mat=7,sides=4)=>g.beam(at(...a),at(...b),r,color,mat,sides);
 function box(x,y,d,w,h,depth,color,mat=7){
  const p=[[x-w/2,y,d-depth/2],[x+w/2,y,d-depth/2],[x+w/2,y,d+depth/2],[x-w/2,y,d+depth/2]];
  for(let i=0;i<4;i++){const a=p[i],b=p[(i+1)%4];quad(a,b,[b[0],y+h,b[2]],[a[0],y+h,a[2]],color,mat);}
  quad([x-w/2,y+h,d-depth/2],[x-w/2,y+h,d+depth/2],[x+w/2,y+h,d+depth/2],[x+w/2,y+h,d-depth/2],color,mat);
 }
 function window(x,y,d,w,h){
  quad([x-w/2,y,d],[x+w/2,y,d],[x+w/2,y+h,d],[x-w/2,y+h,d],C.glass,3);
  for(const u of [-w/2,0,w/2])beam([x+u,y,d+.015],[x+u,y+h,d+.015],.026,C.white);
  for(const v of [y,y+h])beam([x-w/2,v,d+.015],[x+w/2,v,d+.015],.033,C.white);
 }
 return {f,at,quad,tri,beam,box,window};
}
function random(seed){let n=seed;return ()=>{n=Math.imul(n,1664525)+1013904223|0;return (n>>>0)/4294967296;};}
function bloom(t,x,y,d,size,seed){
 const r=random(seed),colors=[[.90,.87,.81],[.87,.67,.72],[.64,.46,.68],[.89,.80,.72]];
 const col=colors[seed%colors.length];
 for(let i=0;i<5;i++){
  const a=i*Math.PI*.4,dx=Math.cos(a)*size,dy=Math.sin(a)*size;
  t.quad([x,y,d+.025],[x+dx*.60-dy*.40,y+dy*.60+dx*.40,d-.015],
   [x+dx,y+dy,d-.035-r()*.025],[x+dx*.60+dy*.40,y+dy*.60-dx*.40,d-.015],col);
 }
 t.tri([x-.025,y-.02,d+.03],[x+.025,y-.02,d+.03],[x,y+.03,d+.03],[.78,.65,.31]);
}
function garland(t,x0,x1,d,y,seed){
 const r=random(seed);
 for(let x=x0;x<x1;x+=.23){
  const py=y+(r()-.5)*.25,pd=d+(r()-.5)*.22;
  for(let j=0;j<5;j++){
   const a=r()*Math.PI*2,l=.20+r()*.29,dx=Math.cos(a)*l,dy=Math.sin(a)*l,side=.065+r()*.055;
   t.quad([x,py,pd],[x+dx*.45-dy/l*side,py+dy*.45+dx/l*side,pd+.055],[x+dx,py+dy,pd+.02],[x+dx*.45+dy/l*side,py+dy*.45-dx/l*side,pd-.035],[.11+r()*.10,.28+r()*.15,.14+r()*.10]);
  }
  if(r()>.60)for(let k=0;k<2;k++)bloom(t,x+(r()-.5)*.25,py+(r()-.5)*.24,pd+.16,.10+r()*.075,seed+Math.floor(x*13)+k+1000);
 }
 // Fern sprays and ivy trails hang below the roof, leaving the bays open.
 for(let x=x0+.3;x<x1;x+=1.1){
  const drop=.45+r()*.5;t.beam([x,y,d],[x+.10,y-drop,d+.12],.009,C.green,7,3);
  for(let j=0;j<6;j++)for(const s of [-1,1]){
   const yy=y-j*drop/6,l=.20*(1-j/8);
   t.tri([x,yy,d+.06],[x+s*l,yy-.16,d+.10],[x+s*l*.25,yy-.10,d+.13],[.13,.36,.20]);
  }
 }
}
function pickets(t,a,b){
 const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),n=Math.max(1,Math.round(len/.24));
 for(const y of [.31,.83])t.beam([a[0],y,a[1]],[b[0],y,b[1]],.035,C.white);
 for(let i=0;i<=n;i++){
  const x=a[0]+dx*i/n,d=a[1]+dz*i/n,w=.13,h=1.12+(i%2)*.015;
  // The rounded picket tops read clearly without expensive cylinders.
  if(Math.abs(dx)>Math.abs(dz)){
   t.box(x,.07,d,w,h-.055,.045,C.white);t.quad([x-w/2,h+.015,d+.024],[x+w/2,h+.015,d+.024],[x+w*.25,h+.065,d+.024],[x-w*.25,h+.065,d+.024],C.white);
  }else t.box(x,.07,d,.045,h,w,C.white);
 }
}
function windmill(t,x,d){
 const y=1.24;t.beam([x,y,d-.10],[x,y,d+.08],.075,[.62,.61,.53],7,8);
 for(let k=0;k<4;k++){
  const a=Math.PI/4+k*Math.PI/2,at=(r,w)=>[x+Math.cos(a)*r-Math.sin(a)*w,y+Math.sin(a)*r+Math.cos(a)*w,d];
  for(const s of [-1,1])t.beam(at(.18,s*.09),at(1.10,s*.32),.022,C.white);
  for(let j=0;j<5;j++){
   const r=.29+j*.18,w=.12+j*.045;
   t.quad(at(r,-w),at(r+.10,-w-.025),at(r+.10,w+.025),at(r,w),C.white);
  }
 }
}
function planter(t,x,d){
 for(let k=0;k<8;k++){
  const a=k*Math.PI/4,b=(k+1)*Math.PI/4,p=(a,y,r)=>[x+Math.cos(a)*r,y,d+Math.sin(a)*r];
  t.quad(p(a,.06,.20),p(b,.06,.20),p(b,.48,.28),p(a,.48,.28),C.white);
 }
 const r=random(Math.round(x*177)+1000);
 for(let i=0;i<12;i++){
  const dx=(r()-.5)*.5,dz=(r()-.5)*.3,y=.90+r()*.40;
  t.beam([x,.45,d],[x+dx,y,d+dz],.009,[.54,.49,.30],7,3);
  t.tri([x+dx-.025,y-.12,d+dz],[x+dx+.025,y-.12,d+dz],[x+dx,y+.06,d+dz],[.68,.62,.43]);
 }
}
function bicycle(t,x,d){
 const q=(u,y)=>[x+u,y,d];
 for(const s of [-1,1]){
  const cx=s*.56;
  for(let i=0;i<20;i++){
   const a=i*Math.PI/10,b=(i+1)*Math.PI/10;
   t.beam(q(cx+Math.cos(a)*.34,.39+Math.sin(a)*.34),q(cx+Math.cos(b)*.34,.39+Math.sin(b)*.34),.026,C.pink,10);
   if(i%2===0)t.beam(q(cx,.39),q(cx+Math.cos(a)*.32,.39+Math.sin(a)*.32),.005,C.white,7,3);
  }
 }
 for(const [a,b] of [[[-.56,.39],[-.18,.88]],[[-.18,.88],[.08,.39]],[[.08,.39],[-.56,.39]],[[-.18,.88],[.40,.88]],[[.40,.88],[.08,.39]],[[.40,.88],[.56,.39]]])t.beam(q(...a),q(...b),.025,C.pink,10);
 t.beam(q(-.23,.96),q(-.04,.96),.041,[.29,.20,.20]);
 t.beam(q(.40,.88),q(.39,1.14),.022,C.pink,10);t.beam(q(.29,1.14),q(.53,1.14),.020,C.pink,10);
 t.box(x+.63,.91,d,.35,.22,.29,[.70,.56,.49],1);
 for(let i=0;i<8;i++)bloom(t,x+.45+(i%3)*.11,1.15+Math.floor(i/3)*.06,d+.17,.07,2100+i);
}
function curtain(t,x,d,side){
 for(let i=0;i<6;i++){
  const a=i/6,b=(i+1)/6,p=(u,y)=>[x+side*(.07+u*(y<1.1?.13:.40)),y,d+Math.cos(u*Math.PI*5)*.055];
  t.quad(p(a,.24),p(b,.24),p(b,2.55),p(a,2.55),i%2?[.75,.75,.68]:[.87,.86,.78]);
 }
}
function table(t,x,d){
 t.box(x,.76,d,.83,.07,.72,C.wood,12);t.beam([x,.04,d],[x,.76,d],.048,C.dark);
 for(const side of [-1,1]){
  const xx=x+side*.72;t.box(xx,.40,d,.42,.045,.43,[.38,.32,.25]);
  t.box(xx,.44,d-.20,.42,.45,.04,[.38,.32,.25]);
  for(const dz of [-.17,.17])t.beam([xx,.03,d+dz],[xx,.40,d+dz],.025,C.dark);
 }
}
function main(g,e){
 const t=tools(g,e),{f,quad,tri,box,beam,window}=t,W=f.width,D=f.depth;
 // Low cafe body and a white pavilion replace the former tall colonnaded box.
 box(W/2,.04,-D/2,W,2.75,D,[.68,.65,.56],1);
 for(const x of [1.8,5.4,9.5])window(x,.65,.025,2.15,1.72);
 const tent=[[-.15,2.83,.12],[W*.61,2.83,.12],[W*.61,2.83,-D-.15],[-.15,2.83,-D-.15]],peak=[W*.30,5.15,-D*.52];
 for(let i=0;i<4;i++)tri(tent[i],tent[(i+1)%4],peak,i%2?[.88,.87,.81]:[.96,.95,.89]);
 // A raised timber room with a pitched roof shows above the right-hand terrace.
 const bx=W*.79,bw=W*.48,bd=D*.44,front=-D*.18,back=front-bd;
 box(bx,2.80,(front+back)/2,bw,3.46,bd,C.timber,12);
 for(let y=3.0;y<6.24;y+=.24){
  const ranges=y>=4.55&&y<=5.72?[[bx-bw/2,bx-.83],[bx+.83,bx+bw/2]]:[[bx-bw/2,bx+bw/2]];
  for(const [a,b] of ranges)beam([a,y,front+.012],[b,y,front+.012],.012,[.53,.35,.21],7,3);
  for(const x of [bx-bw/2-.012,bx+bw/2+.012])beam([x,y,front],[x,y,back],.012,[.53,.35,.21],7,3);
 }
 window(bx,4.55,front+.025,1.60,1.17);
 box(bx-1.55,3.15,front+.11,.60,.43,.27,[.68,.69,.63]);
 for(let i=0;i<4;i++)beam([bx-1.79,3.23+i*.065,front+.26],[bx-1.31,3.23+i*.065,front+.26],.008,[.32,.35,.34]);
 for(const d of [front+.25,back-.25])tri([bx-bw/2,6.24,d],[bx,7.40,d],[bx+bw/2,6.24,d],C.timber,12);
 quad([bx-bw/2-.24,6.20,front+.28],[bx,7.46,front+.28],[bx,7.46,back-.28],[bx-bw/2-.24,6.20,back-.28],C.roof,14);
 quad([bx,7.46,front+.28],[bx+bw/2+.24,6.20,front+.28],[bx+bw/2+.24,6.20,back-.28],[bx,7.46,back-.28],C.roof,14);
 // An open covered terrace projects toward the promenade.
 const left=-3.5,right=W+1.0,frontD=3.62,gate=entrance(),entry=tools(g,e,gate.at);
 const deck=[[left,-.1],[left,gate.left[1]],gate.right,[right,frontD],[right,-.1]];
 for(let i=1;i<deck.length-1;i++)tri([deck[0][0],.05,deck[0][1]],[deck[i][0],.05,deck[i][1]],[deck[i+1][0],.05,deck[i+1][1]],[.51,.47,.39],1);
 for(let i=0;i<deck.length;i++){
  const a=deck[i],b=deck[(i+1)%deck.length];quad([a[0],.015,a[1]],[b[0],.015,b[1]],[b[0],.05,b[1]],[a[0],.05,a[1]],[.51,.47,.39],1);
 }
 const roof=[[left-.15,-.8],[left-.15,gate.left[1]+.06],[gate.right[0]-.06,frontD+.2],[right+.15,frontD+.2],[right+.15,-.8]],roofAt=p=>[p[0],3.48-(p[1]+.8)/4.62,p[1]];
 for(let i=1;i<roof.length-1;i++)tri(roofAt(roof[0]),roofAt(roof[i]),roofAt(roof[i+1]),C.roof,14);
 beam([gate.right[0],2.46,frontD],[right,2.46,frontD],.065,C.wood);
 for(let x=left;x<=right+.1;x+=(right-left)/5){
  if(x<gate.right[0])continue;
  beam([x,.04,frontD-.1],[x,2.59,frontD-.1],.065,[.56,.53,.43]);
  beam([x,1.93,frontD-.12],[x+.38,2.47,frontD-.12],.042,[.56,.53,.43]);
  if(x>0){curtain(t,x,frontD-.20,-1);curtain(t,x,frontD-.20,1);}
 }
 // Dark trellis panels and small tables remain visible between the curtains.
 for(const x of [1.3,5.2,9.3]){
  quad([x-.55,.20,.22],[x+.55,.20,.22],[x+.55,2.51,.22],[x-.55,2.51,.22],C.dark);
  for(let y=.35;y<2.4;y+=.25)beam([x-.55,y,.25],[x+.55,y+.38,.25],.014,[.39,.34,.27]);
  table(t,x+1,1.5);
 }
 for(const [a,b] of frontage(e))pickets(t,a,b);
 // The gravel border and its curb follow the front fence, with a gap at the gate.
 for(const [a,b] of [[gate.right[0],right+.45]]){
  box((a+b)/2,.01,4.13,b-a,.045,.82,[.91,.91,.86],1);
  box((a+b)/2,.005,4.58,b-a,.11,.15,C.stone,1);
 }
 for(const [a,b] of [[-gate.halfCorner-.35,-gate.halfWidth],[gate.halfWidth,gate.halfCorner+.35]]){
  entry.box((a+b)/2,.01,.51,b-a,.045,.82,[.91,.91,.86],1);
  entry.box((a+b)/2,.005,.96,b-a,.11,.15,C.stone,1);
 }
 for(const x of [1.1,5.3,9.6,12.8]){windmill(t,x,frontD+.14);planter(t,x+.25,4.15);}
 // Arch, sign, flowers and bicycle share the same 45-degree entrance frame.
 for(const u of [-gate.halfWidth,gate.halfWidth])entry.beam([u,.025,0],[u,3.0,0],.075,[.72,.70,.61]);
 entry.beam([-gate.halfWidth-.10,2.98,0],[gate.halfWidth+.10,2.98,0],.095,[.72,.70,.61]);
 const start=g.data.length;
 entry.quad([-1.305,2.56,.46],[1.305,2.56,.46],[1.305,2.96,.46],[-1.305,2.96,.46],[0,0,0],15);
 const uv=[[.02,.95],[.98,.95],[.98,.05],[.02,.95],[.98,.05],[.02,.05]];
 for(let i=0;i<6;i++){g.data[start+i*10+6]=uv[i][0];g.data[start+i*10+7]=uv[i][1];}
 garland(t,gate.right[0],W*.48,frontD+.11,2.89,7541);
 garland(entry,-1.625,1.625,.09,3.24,3382);
 bicycle(entry,-2.10,.51);
}
function gazebo(g,e){
 const t=tools(g,e),{f,quad,tri,beam,box}=t,x=f.width/2,d=-f.depth/2,R=Math.min(f.width,f.depth)*.445;
 const p=(i,y,r=R)=>[x+Math.cos(i*Math.PI/4+Math.PI/8)*r,y,d+Math.sin(i*Math.PI/4+Math.PI/8)*r];
 for(let i=0;i<8;i++){
  const a=p(i,.06),b=p(i+1,.06),au=p(i,2.72),bu=p(i+1,2.72);
  quad(a,b,[b[0],.91,b[2]],[a[0],.91,a[2]],C.wood,12);
  quad([a[0],.98,a[2]],[b[0],.98,b[2]],bu,au,C.glass,3);
  beam(a,au,.075,[.45,.36,.25]);beam(au,bu,.055,C.wood);
  quad(p(i,2.75,R+.4),p(i+1,2.75,R+.4),p(i+1,4.30,.78),p(i,4.30,.78),C.roof,14);
  const ca=p(i,4.25,.76),cb=p(i+1,4.25,.76);
  beam(ca,[ca[0],4.92,ca[2]],.037,C.wood);
  tri([ca[0],4.94,ca[2]],[cb[0],4.94,cb[2]],[x,5.38,d],C.roof,14);
 }
 // A low pale fence and planting continue the veranda frontage to the gazebo.
 pickets(t,[.6,.28],[f.width-.6,.28]);planter(t,1.1,.73);planter(t,f.width-1.1,.73);
 box(x,.015,.64,f.width+.3,.04,.92,[.91,.91,.86],1);box(x,.005,1.16,f.width+.35,.11,.15,C.stone,1);
}
function footprint(e){
 if(e.kind!=='verandaGazebo')return e.pts;
 const f=frame(e),R=Math.min(f.width,f.depth)*.445;
 return Array.from({length:8},(_,i)=>{const a=i*Math.PI/4+Math.PI/8,p=f.at(f.width/2+Math.cos(a)*R,0,-f.depth/2+Math.sin(a)*R);return [p[0],p[2]];});
}
function clearsTree(x,z){return Math.hypot(x-64.53,z+402.75)<.6;}
function applyGround(cats,park,entries){
 const e=entries.find(e=>e.kind==='veranda'),gazeboEntry=entries.find(e=>e.kind==='verandaGazebo'),f=frame(e),W=f.width;
 const at=(x,d)=>{const p=f.at(x,0,d);return [p[0],p[2]];};
 const strip=(a,b,r)=>{
  const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),nx=-dz/len*r,nz=dx/len*r;
  return [[a[0]+nx,a[1]+nz],[b[0]+nx,b[1]+nz],[b[0]-nx,b[1]-nz],[a[0]-nx,a[1]-nz]];
 };
 const fences=frontage(e).map(([a,b])=>strip(at(...a),at(...b),.20));
 const gf=frame(gazeboEntry),ga=gf.at(.6,0,.28),gb=gf.at(gf.width-.6,0,.28);fences.push(strip([ga[0],ga[2]],[gb[0],gb[2]],.20));
 const octagon=footprint(gazeboEntry),inside=(p,x,z)=>{let hit=false;for(let i=0,j=p.length-1;i<p.length;j=i++)if((p[i][1]>z)!==(p[j][1]>z)&&x<(p[j][0]-p[i][0])*(z-p[i][1])/(p[j][1]-p[i][1])+p[i][0])hit=!hit;return hit;};
 const nearOldGazebo=(x,z)=>gazeboEntry.pts.some((a,i)=>{
  const b=gazeboEntry.pts[(i+1)%gazeboEntry.pts.length],dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz)));
  return Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz)<=park.mpp*Math.SQRT2;
 });
 const all=e.pts.concat(gazeboEntry.pts,...fences),xs=all.map(p=>p[0]),zs=all.map(p=>p[1]);
 const x0=Math.max(0,Math.floor((Math.min(...xs)-1-park.x0)/park.mpp)),x1=Math.min(park.w-1,Math.ceil((Math.max(...xs)+1-park.x0)/park.mpp));
 const z0=Math.max(0,Math.floor((Math.min(...zs)-1-park.z0)/park.mpp)),z1=Math.min(park.h-1,Math.ceil((Math.max(...zs)+1-park.z0)/park.mpp));
 for(let iz=z0;iz<=z1;iz++)for(let ix=x0;ix<=x1;ix++){
  const index=iz*park.w+ix,x=park.x0+(ix+.5)*park.mpp,z=park.z0+(iz+.5)*park.mpp;
  if((cats[index]&31)===5&&(inside(gazeboEntry.pts,x,z)||nearOldGazebo(x,z)))cats[index]=(cats[index]&64)|11;
  if(inside(octagon,x,z))cats[index]=(cats[index]&64)|5;
  if(fences.some(p=>inside(p,x,z)))cats[index]=(cats[index]&64)|13;
 }
}
function atlas(){
 const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=192;
 const c=canvas.getContext('2d');c.fillStyle='#1e201d';c.fillRect(0,0,1024,192);
 c.textAlign='center';c.textBaseline='middle';c.fillStyle='#f4f2e7';c.font='bold 148px Arial, sans-serif';
 c.save();c.translate(512,101);c.scale(.96,1);c.fillText('ВЕРАНДА',0,0);c.restore();return canvas;
}
const api={frame,entrance,main,gazebo,footprint,clearsTree,applyGround,atlas};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkVeranda=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-avenue-gardens.js ===
// The next avenue station: terrace details, flower borders and open garden gaps.
(function(root){
'use strict';
const C={white:[.89,.88,.81],wood:[.43,.28,.16],green:[.16,.34,.16],dark:[.13,.17,.16],pink:[.79,.48,.53],yellow:[.94,.65,.14]};
const bed=[[29.7,-295.7],[35.5,-274.5],[30.2,-272.9],[25.3,-292.3]];
const avenue=[[27.6,-327.78],[36.04,-295],[41,-274],[44.3,-256]];
const trees=[[22.3,-316.0,17,6.0],[28.5,-285.0,18,6.2],[33.5,-269.0,17,5.6]];
const benches=[[28.3,-301.6],[35.3,-271.4]],notice=[35.4,-267],bin=[37.1,-270.4];
const cafe={a:[44,-284],angle:Math.atan2(-32,-7),length:Math.hypot(32,7),start:-14.2,entrance:{u:-3,width:4.8,doorWidth:3.4},planters:[-12,-7.4,...Array.from({length:7},(_,i)=>1.4+i*4.6)]};
function local(x,z){const dx=x-cafe.a[0],dz=z-cafe.a[1],c=Math.cos(cafe.angle),s=Math.sin(cafe.angle);return [dx*c+dz*s,-dx*s+dz*c];}
function world(u,v){const c=Math.cos(cafe.angle),s=Math.sin(cafe.angle);return [cafe.a[0]+c*u-s*v,cafe.a[1]+s*u+c*v];}
const lamps=[world(15.2,-.9),world(29,-.9)];
const terraceTree=[...world(-10,5.9),17,5.8];trees.push(terraceTree);
const facadeDoors=[[-4.7,-1.3],[8.5,10.1],[23,24.6]];
const facadeWalls=[[-14.2,-4.7],[-1.3,8.5],[10.1,23],[24.6,32.8]];
function inside(p,x,z){let hit=false;for(let i=0,j=p.length-1;i<p.length;j=i++)if((p[i][1]>z)!==(p[j][1]>z)&&x<(p[j][0]-p[i][0])*(z-p[i][1])/(p[j][1]-p[i][1])+p[i][0])hit=!hit;return hit;}
function pathDistance(x,z){let d=1e6;for(let i=1;i<avenue.length;i++){const a=avenue[i-1],b=avenue[i],dx=b[0]-a[0],dz=b[1]-a[1],u=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz)));d=Math.min(d,Math.hypot(x-a[0]-u*dx,z-a[1]-u*dz));}return d;}
function frame(g,x=0,z=0,a=0){const c=Math.cos(a),s=Math.sin(a),at=(u,y,v)=>[x+c*u-s*v,y,z+s*u+c*v];
 const q=(a,b,c,d,col,mat=7)=>g.quad(at(...a),at(...b),at(...c),at(...d),col,mat),tri=(a,b,c,col,mat=7)=>g.tri(at(...a),at(...b),at(...c),col,mat);
 function box(u,y,v,w,h,d,col,mat=7){const p=[[u-w/2,y,v-d/2],[u+w/2,y,v-d/2],[u+w/2,y,v+d/2],[u-w/2,y,v+d/2]];for(let i=0;i<4;i++){const a=p[i],b=p[(i+1)%4];q(a,b,[b[0],y+h,b[2]],[a[0],y+h,a[2]],col,mat);}q([u-w/2,y+h,v-d/2],[u-w/2,y+h,v+d/2],[u+w/2,y+h,v+d/2],[u+w/2,y+h,v-d/2],col,mat);}
 function cone(u,y,v,r,h,col,n=10,top=0,mat=16){for(let i=0;i<n;i++){const a=i*Math.PI*2/n,b=(i+1)*Math.PI*2/n,p=(a,r,y)=>[u+Math.cos(a)*r,y,v+Math.sin(a)*r];if(top)q(p(a,r,y),p(b,r,y),p(b,top,y+h),p(a,top,y+h),col,mat);else tri(p(a,r,y),p(b,r,y),[u,y+h,v],col,mat);}}
 function oval(u,y,v,rx,ry,rz,col,mat=16){const p=(i,j)=>{const a=i*Math.PI/4,b=-Math.PI/2+j*Math.PI/3;return [u+Math.cos(a)*Math.cos(b)*rx,y+Math.sin(b)*ry,v+Math.sin(a)*Math.cos(b)*rz];};for(let j=0;j<3;j++)for(let i=0;i<8;i++)q(p(i,j),p(i+1,j),p(i+1,j+1),p(i,j+1),col,mat);}
 return {at,q,tri,box,cone,oval,beam:(a,b,r,col=C.dark,mat=7,n=6)=>g.beam(at(...a),at(...b),r,col,mat,n)};
}
function blossom(t,x,y,z,col,r=.13){
 for(let i=0;i<5;i++){const a=i*Math.PI*.4,b=a+.85;t.tri([x,y+.025,z],[x+Math.cos(a)*r,y,z+Math.sin(a)*r],[x+Math.cos(b)*r,y,z+Math.sin(b)*r],col);}
 t.tri([x-r*.20,y+.026,z-r*.14],[x,y+.045,z+r*.21],[x+r*.20,y+.026,z-r*.14],C.yellow);
}
function shrub(t,x,y,z,r,col=C.green){t.oval(x,y+r*.50,z,r,r*.48,r*.85,col);}
function thuja(t,x,z,h,r){for(let i=0;i<4;i++)t.cone(x,.16+i*h*.19,z,r*(1-i*.19),h*(.60-i*.045),i%2?[.12,.28,.14]:[.10,.25,.12],12,0,16);
 for(let i=0;i<8;i++){const y=.5+i*h/10,a=i*2.4,rr=r*(1-y/(h+.4))*.85,size=.13*(1-y/h)+.045;t.oval(x+Math.cos(a)*rr,y,z+Math.sin(a)*rr,size,size*1.6,size,[.15,.30,.15],16);}}
function stoneEdge(g,a,b,raisedEnds=false){const len=Math.hypot(b[0]-a[0],b[1]-a[1]),t=frame(g,a[0],a[1],Math.atan2(b[1]-a[1],b[0]-a[0]));
 t.box(len/2,0,0,len,.39,.40,[.59,.48,.37],1);t.box(len/2,.39,0,len,.065,.46,C.white,1);
 for(let row=0;row<3;row++)for(let u=-.26+row%2*.23;u<len;u+=.48){const l=Math.max(0,u),r=Math.min(len,u+.455),shade=.88+.16*Math.sin(u*7+row*13);if(r<=l)continue;const col=[.62,.51,.40].map(v=>v*shade);t.q([l,.025+row*.12,-.207],[r,.025+row*.12,-.207],[r,.13+row*.12,-.207],[l,.13+row*.12,-.207],col,1);}
 if(raisedEnds)for(const end of [0,1])for(let i=0;i<10;i++){
  const a=i*.16,b=(i+1)*.16,height=u=>.43+.93*(1-u/1.6)**2,ua=end?len-a:a,ub=end?len-b:b,ha=height(a),hb=height(b);
  for(const v of [-.205,.205])t.q([ua,.39,v],[ub,.39,v],[ub,hb,v],[ua,ha,v],[.59,.48,.37],1);
  t.q([ua,ha,-.23],[ub,hb,-.23],[ub,hb,.23],[ua,ha,.23],C.white,1);
  if(i===0)t.q([ua,.39,-.205],[ua,ha,-.205],[ua,ha,.205],[ua,.39,.205],[.59,.48,.37],1);
 }
}
function flowerRibbon(t,a,b,n,rows=2){
 for(let i=0;i<n;i++){
  const u=(i+.3)/n,x=a[0]+(b[0]-a[0])*u,z=a[1]+(b[1]-a[1])*u;
  for(let j=0;j<rows;j++){
   const xx=x-.35-j*.40,zz=z+j*.12,r=.24+(i%3)*.035;
   // Only the foliage above the raised stone bed is visible along this ribbon.
   const rim=k=>[xx+Math.cos(k*Math.PI/4)*r,.17+r*.31,zz+Math.sin(k*Math.PI/4)*r*.85];
   const top=[xx,.17+r*.98,zz],leaves=i%3?[.25,.40,.20]:[.48,.54,.42];
   for(let k=0;k<8;k++)t.tri(rim(k),top,rim(k+1),leaves,16);
   for(let k=0;k<3;k++)blossom(t,xx+(k-1)*.15,.45+(i%2)*.035,zz+Math.sin(k*2+i)*.13,[C.white,C.yellow,C.pink,[.78,.25,.35]][(i+j)%4],.12);
  }
 }
}
function bench(g,x,z){const t=frame(g,x,z,-.24);for(let i=0;i<4;i++){t.box(0,.45,-.21+i*.12,1.95,.065,.095,C.wood,12);t.box(0,.64+i*.115,.24,1.95,.075,.06,C.wood,12);}for(const u of [-.75,.75]){t.beam([u,.03,-.16],[u,.46,-.16],.045);t.beam([u,.03,.19],[u,1.04,.27],.045);}}
function garden(g){const t=frame(g);
 // Clad the existing foreground bed, then continue with a separate bed and a bench gap.
 stoneEdge(g,[20.5,-329],[27,-304]);flowerRibbon(t,[20.5,-327.5],[26.7,-305],40);
 for(let i=0;i<5;i++)thuja(t,20.8+i*1.10,-324+i*4.6,4.1+i%2*.8,.87);
 stoneEdge(g,bed[0],bed[1]);stoneEdge(g,bed[1],bed[2],true);stoneEdge(g,bed[2],bed[3]);stoneEdge(g,bed[3],bed[0],true);
 for(let i=1;i<bed.length-1;i++)t.tri([bed[0][0],.045,bed[0][1]],[bed[i][0],.045,bed[i][1]],[bed[i+1][0],.045,bed[i+1][1]],[.22,.30,.15],16);
 flowerRibbon(t,[29.5,-294.5],[35.2,-275.5],34,3);
 for(let i=0;i<4;i++)thuja(t,28.1+i*1.24,-291.2+i*4.8,4.7+i%2*.5,.90);
 for(const [x,z] of [[25.5,-310.5],[28.1,-286],[30.5,-277.5]]){shrub(t,x,.1,z,1.05);for(let i=0;i<6;i++)blossom(t,x+Math.cos(i*2.4)*.60,1.0,z+Math.sin(i*2.4)*.56,i%2?C.white:C.pink,.22);}
 for(const [x,z] of benches)bench(g,x,z);
 // The green object is an ice-cream kiosk, with a broad white fascia.
 const n=frame(g,...notice,-.24);n.box(0,.04,0,2.6,2.38,1.85,[.48,.65,.22],1);n.box(0,2.42,0,3.15,.48,2.2,C.white,1);
 n.box(-.34,.95,-.947,1.35,1.07,.045,[.12,.18,.16]);n.box(-.34,.91,-1.03,1.58,.075,.33,C.white);
 for(const x of [-1.06,.38])n.box(x,.91,-.987,.055,1.16,.07,C.white);
 n.box(-.34,2.03,-.987,1.50,.055,.07,C.white);n.box(-.34,1.50,-.988,.035,.52,.07,C.white);
 // A flat cone emblem reproduces the visible pictogram without inventing a shop name.
 n.tri([.65,1.15,-.953],[1.08,1.15,-.953],[.88,.43,-.953],[.79,.51,.22]);
 for(let i=0;i<4;i++){const y=1.20+i*.16,r=.29-i*.055;n.q([.88-r,y,-.956],[.88+r,y,-.956],[.88+r*.6,y+.17,-.956],[.88-r*.6,y+.17,-.956],i%2?C.white:[.22,.22,.20]);}
 const trash=frame(g,...bin,-.24);trash.box(0,.08,0,.45,.77,.45,[.24,.25,.20],2);trash.box(0,.86,0,.50,.055,.50,C.dark,2);trash.box(0,.76,-.233,.31,.095,.025,[.07,.10,.08]);for(const x of [-.24,.24])trash.box(x,.015,0,.035,.88,.035,C.dark,2);
 for(const [x,z] of lamps){t.beam([x,.02,z],[x,6.8,z],.065,[.52,.55,.52],2,8);t.beam([x,6.78,z],[x-.62,7.15,z+.10],.045,[.52,.55,.52],2,6);t.box(x-.70,7.08,z+.10,.45,.10,.18,[.77,.77,.66],2);}
 // Open turquoise support bays visible through the lawn; no solid wall below the rail.
 for(const z of [-316,-306])for(const x of [7,13,19]){t.beam([x,.02,z],[x,2.95,z],.055,[.10,.53,.53]);if(x<19)t.beam([x,2.95,z],[x+6,2.95,z],.055,[.10,.53,.53]);}
}
function palm(t,u,v){t.cone(u,.03,v,.39,.62,[.57,.36,.20],10,.46,12);t.beam([u,.64,v],[u+.08,2.65,v],.07,[.37,.29,.18],12,8);
 for(let i=0;i<9;i++){const a=i*Math.PI*2/9;for(let j=0;j<4;j++){const f=j/4,h=(j+1)/4,p=(r,y,w)=>[u+.08+Math.cos(a)*r-Math.sin(a)*w,y,v+Math.sin(a)*r+Math.cos(a)*w];t.q(p(.2+f*1.45,2.72+Math.sin(f*Math.PI)*.40-f*.35,.22*(1-f)),p(.2+h*1.45,2.72+Math.sin(h*Math.PI)*.40-h*.35,.22*(1-h)),p(.2+h*1.45,2.72+Math.sin(h*Math.PI)*.40-h*.35,-.22*(1-h)),p(.2+f*1.45,2.72+Math.sin(f*Math.PI)*.40-f*.35,-.22*(1-f)),i%2?[.16,.35,.18]:[.22,.42,.18],16);}}}
const glyphs={'К':[[0,0,0,1],[0,.5,1,1],[0,.5,1,0]],'А':[[0,0,.5,1],[.5,1,1,0],[.2,.4,.8,.4]],'Ф':[[.5,0,.5,1],[.5,.2,0,.3],[0,.3,0,.8],[0,.8,1,.8],[1,.8,1,.3],[1,.3,.5,.2]],'Е':[[0,0,0,1],[0,1,1,1],[0,.5,.8,.5],[0,0,1,0]],'Т':[[0,1,1,1],[.5,1,.5,0]],'Р':[[0,0,0,1],[0,1,1,1],[1,1,1,.5],[1,.5,0,.5]],'О':[[0,0,0,1],[0,1,1,1],[1,1,1,0],[1,0,0,0]],'П':[[0,0,0,1],[0,1,1,1],[1,1,1,0]],'И':[[0,0,0,1],[0,0,1,1],[1,1,1,0]],'Н':[[0,0,0,1],[1,0,1,1],[0,.5,1,.5]]};
function text(t,word,u,y,v,h){const step=h*.8;for(let i=0;i<word.length;i++)for(const [a,b,c,d] of glyphs[word[i]]||[])t.beam([u-((i-word.length/2)*step+a*h*.55),y+b*h,v],[u-((i-word.length/2)*step+c*h*.55),y+d*h,v],h*.022,C.white,7,4);}
function cafeDetails(g){const t=frame(g,...cafe.a,cafe.angle);
 for(const u of cafe.planters){for(let i=0;i<5;i++){const x=u-1.20+i*.60;shrub(t,x,.59,0,.32,[.30,.42,.23]);for(let j=0;j<2;j++)blossom(t,x+(j-.5)*.14,.94,Math.sin(i+j)*.12,i%2?C.white:[.73,.70,.51],.11);}
  for(const v of [1.8,4.5]){t.q([u-.86,.851,v-.50],[u+.86,.851,v-.50],[u+.86,.851,v+.50],[u-.86,.851,v+.50],[.88,.79,.73],17);for(const sign of [-1,1])t.q([u-.86,.85,v+sign*.50],[u+.86,.85,v+sign*.50],[u+.81,.58,v+sign*.50],[u-.81,.58,v+sign*.50],[.80,.61,.59],17);for(let i=0;i<4;i++)for(let j=0;j<2;j++)blossom(t,u-.61+i*.4,.855,v-.25+j*.48,C.pink,.075);}
 }
 for(const u of [-10.0,3.7,12.9,22.1,31.1])palm(t,u,4.0);
 for(const u of [8.3,17.5,26.7]){t.box(u,.04,2.1,.72,.73,.70,[.63,.43,.23],12);shrub(t,u,.76,2.1,.40);}
 // Deep shaded arches replace the flat window strip behind the terrace.
 const wall=[.76,.68,.55];
 for(const [a,b] of facadeWalls){
  t.box((a+b)/2,.04,7.4,b-a,2.70,.20,wall,1);
  for(let u=a+1.5;u<b-1.0;u+=3.0){
   const points=[[u-.99,.16,7.277],[u+.99,.16,7.277],[u+.99,1.40,7.277]];
   for(let i=1;i<=10;i++){const angle=i*Math.PI/10;points.push([u+Math.cos(angle)*.99,1.40+Math.sin(angle)*.99,7.277]);}
   for(let i=1;i<points.length-1;i++)t.tri(points[0],points[i],points[i+1],[.12,.15,.13]);
   for(let i=1;i<points.length;i++)t.beam(points[i-1],points[i],.025,[.58,.48,.35],12,4);
   t.beam(points.at(-1),points[0],.025,[.58,.48,.35],12,4);
   t.box(u,.09,7.13,2.12,.07,.45,[.47,.38,.27],1);
  }
 }
 for(const [a,b] of facadeDoors){t.box((a+b)/2,2.51,7.4,b-a,.23,.20,wall,1);for(const u of [a,b])t.box(u,.05,7.28,.11,2.46,.22,[.60,.53,.40],12);}
 const frontLength=32.8-cafe.start,frontMid=(cafe.start+32.8)/2;
 t.box(frontMid,2.74,7.4,frontLength+.30,.17,1.15,[.27,.22,.18],14);
 // The photographed continuation is a low annex, open through the central doorway.
 t.box(-7.1,.04,15.05,14.2,2.70,.20,wall,1);for(const u of [cafe.start,0])t.box(u,.04,11.35,.20,2.70,7.4,wall,1);t.box(-7.1,2.76,11.35,14.7,.17,8.1,[.26,.23,.18],14);
 // A recessed dark entrance is behind the usable doorway, not across it.
 t.box(cafe.entrance.u,.04,8.2,cafe.entrance.doorWidth,2.43,.045,[.09,.12,.10]);
 const p=world(25.7,-.75),board=frame(g,p[0],p[1],cafe.angle);board.box(0,.05,0,.84,1.26,.12,C.dark);for(const x of [-.44,.44])board.beam([x,.03,.17],[x,1.32,0],.022,C.wood,12);text(board,'КАФЕ',.03,1.02,-.071,.15);text(board,'ТРОПИКАНКА',.02,.81,-.071,.075);for(let y=.25;y<.72;y+=.12)board.beam([-.32,y,-.071],[.26-Math.sin(y*15)*.05,y,-.071],.006,C.white,7,4);
}
function planterAt(x,z){const [u,v]=local(x,z);return Math.abs(v)<.40&&cafe.planters.some(p=>Math.abs(u-p)<1.73);}
function clearsTree(x,z){return z>-332&&z<-257&&(inside(bed,x,z)||(x>16&&x<31&&z>-323&&z<-278)||pathDistance(x,z)<5.0||trees.some(t=>Math.hypot(x-t[0],z-t[1])<2.5)||(()=>{const [u,v]=local(x,z);return u>cafe.start-.5&&u<33.5&&v>-.8&&v<15.5;})());}
function applyGround(cats,park){const posts=[-316,-306].flatMap(z=>[7,13,19].map(x=>[x,z]));
 for(let iz=Math.max(0,Math.floor((-331-park.z0)/park.mpp));iz<=Math.min(park.h-1,Math.ceil((-254-park.z0)/park.mpp));iz++)for(let ix=Math.max(0,Math.floor((4-park.x0)/park.mpp));ix<=Math.min(park.w-1,Math.ceil((66-park.x0)/park.mpp));ix++){
  const index=iz*park.w+ix,x=park.x0+(ix+.5)*park.mpp,z=park.z0+(iz+.5)*park.mpp,old=cats[index]&31,[u,v]=local(x,z);
  // The geometry and collision mask share the same terrace layout.
  if(u>cafe.start-.5&&u<33.5&&v>-.52&&v<7.20&&![4,12].includes(old))cats[index]=66;
  if(Math.abs(u-cafe.entrance.u)<cafe.entrance.width/2&&v> -1.5&&v<7.2)cats[index]=66;
  if(facadeDoors.some(([a,b])=>u>a+.1&&u<b-.1)&&v>7.0&&v<8.0)cats[index]=66;
  if(pathDistance(x,z)<4.5&&![4,5,12].includes(cats[index]&31))cats[index]=67;
  if(x>15&&x<33&&Math.abs(z+298.8)<1.2&&![4,5,12].includes(cats[index]&31))cats[index]=67;
  if(inside(bed,x,z))cats[index]=77;
  if(planterAt(x,z)||benches.some(p=>Math.abs(x-p[0])<1.05&&Math.abs(z-p[1])<.5)||posts.some(p=>Math.hypot(x-p[0],z-p[1])<.26))cats[index]=77;
  if(u>cafe.start&&u<32.8&&Math.abs(v-7.4)<.22&&!facadeDoors.some(([a,b])=>u>a&&u<b))cats[index]=69;
  if(u>cafe.start&&u<0&&v>7.6&&v<15.1&&!(facadeDoors[0][0]+.1<u&&u<facadeDoors[0][1]-.1&&v<8.1))cats[index]=69;
  if([8.3,17.5,26.7].some(p=>Math.abs(u-p)<.39)&&Math.abs(v-2.1)<.38)cats[index]=77;
  if([-10,3.7,12.9,22.1,31.1].some(p=>Math.abs(u-p)<.48)&&Math.abs(v-4)<.48)cats[index]=77;
  if(Math.abs(u-25.7)<.48&&Math.abs(v+.75)<.18)cats[index]=77;
  if(Math.abs(x-notice[0])<1.60&&Math.abs(z-notice[1])<1.15||Math.abs(x-bin[0])<.34&&Math.abs(z-bin[1])<.34||lamps.some(p=>Math.hypot(x-p[0],z-p[1])<.23))cats[index]=77;
 }
}
const api={bed,trees,benches,notice,bin,lamps,cafe,facadeDoors,local,world,planterAt,pathDistance,clearsTree,garden,cafeDetails,applyGround};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkAvenueGardens=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-central-alley.js ===
// Central avenue reconstructed from a complete user panorama sweep.
(function(root){
'use strict';
const Gardens=typeof module!=='undefined'&&module.exports?require('./park-avenue-gardens.js'):root.ParkAvenueGardens;
const C={white:[.89,.87,.79],red:[.73,.14,.13],yellow:[.91,.66,.16],blue:[.12,.43,.64],dark:[.13,.17,.17],green:[.15,.34,.16],wood:[.42,.27,.16]};
const axis=[[11.51,-390.42],[19.06,-369.17],[27.6,-327.78],[36.04,-295],[41,-274]],sidePath=[[27.6,-327.78],[43.66,-331.76],[46.42,-332.45],[82.6,-342.02]];
const bed=[[13.8,-367],[20.4,-340.5],[20.8,-337.5],[17,-336],[9,-337],[4,-363]];
const trees=[[30.3,-347,15,5.5],[32,-331.5,16,6],[37,-313,15,5.5],[17.2,-343,15,6],[22,-319,15,5.5],[9,-340.4,16,5.7],[4,-320,15,6]].concat(Gardens.trees);
const flags=[[13.6,-367],[24.4,-369.2],[36.4,-315]];
const westBed=[[20.5,-329],[27,-304],[22.5,-301],[16.2,-324]],westPath=[[26,-334],[20,-335.3],[11,-336],[-3,-334.5],[-16,-337.5]];
const kiddie=[15,-330.5],westFlag=[21.5,-328.4],shutter=[6,-340.2];
const hotdog={x:52.85,z:-315.83,width:4.05,depth:2.58};
const hotdogAccess={x:hotdog.x-hotdog.depth/2-1.10,z:hotdog.z};
const hotdogCone=[hotdog.x-hotdog.depth/2-.37,hotdog.z+2.31];
const portalPosts=[-341,-345].flatMap(z=>[-6,-.5,5,10.5,16].map(x=>[x,z]));
function nearest(line,x,z){let best={distance:1e9,s:0};let acc=0;for(let i=1;i<line.length;i++){
 const a=line[i-1],b=line[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),u=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(len*len))),distance=Math.hypot(x-a[0]-u*dx,z-a[1]-u*dz);
 if(distance<best.distance)best={distance,s:acc+len*u};acc+=len;}return best;}
function inside(p,x,z){let hit=false;for(let i=0,j=p.length-1;i<p.length;j=i++)if((p[i][1]>z)!==(p[j][1]>z)&&x<(p[j][0]-p[i][0])*(z-p[i][1])/(p[j][1]-p[i][1])+p[i][0])hit=!hit;return hit;}
function circle(x,z,r,n=24){return Array.from({length:n},(_,i)=>[x+Math.cos(i*Math.PI*2/n)*r,z+Math.sin(i*Math.PI*2/n)*r]);}
function clearsTree(x,z){return Gardens.clearsTree(x,z)||z> -380&&z< -275&&(nearest(axis,x,z).distance<5.1||nearest(sidePath,x,z).distance<2.8||nearest(westPath,x,z).distance<2.3||inside(bed,x,z)||inside(westBed,x,z)||Math.hypot(x-kiddie[0],z-kiddie[1])<3.8||(x>8&&x<22&&z> -333&&z< -318)||trees.some(t=>Math.hypot(x-t[0],z-t[1])<2.6));}
function frame(g,x,z,a=0){
 const c=Math.cos(a),s=Math.sin(a),at=(u,y,v)=>[x+c*u-s*v,y,z+s*u+c*v];
 const quad=(a,b,c,d,col,mat=7)=>g.quad(at(...a),at(...b),at(...c),at(...d),col,mat),tri=(a,b,c,col,mat=7)=>g.tri(at(...a),at(...b),at(...c),col,mat);
 const beam=(a,b,r,col=C.white,mat=7,n=4)=>g.beam(at(...a),at(...b),r,col,mat,n);
 function box(u,y,v,w,h,d,col,mat=7){const p=[[u-w/2,y,v-d/2],[u+w/2,y,v-d/2],[u+w/2,y,v+d/2],[u-w/2,y,v+d/2]];
  for(let i=0;i<4;i++){const a=p[i],b=p[(i+1)%4];quad(a,b,[b[0],y+h,b[2]],[a[0],y+h,a[2]],col,mat);}quad([u-w/2,y+h,v-d/2],[u-w/2,y+h,v+d/2],[u+w/2,y+h,v+d/2],[u+w/2,y+h,v-d/2],col,mat);}
 function cone(u,y,v,r,h,col,n=12,rTop=0,mat=7){for(let i=0;i<n;i++){const a=i*Math.PI*2/n,b=(i+1)*Math.PI*2/n,p=(a,rr,yy)=>[u+Math.cos(a)*rr,yy,v+Math.sin(a)*rr];
  if(rTop)quad(p(a,r,y),p(b,r,y),p(b,rTop,y+h),p(a,rTop,y+h),col,mat);else tri(p(a,r,y),p(b,r,y),[u,y+h,v],col,mat);}}
 function oval(u,y,v,rx,ry,rz,col,mat=7){const p=(i,j)=>{const a=i*Math.PI/4,b=-Math.PI/2+j*Math.PI/4;return [u+Math.cos(a)*Math.cos(b)*rx,y+Math.sin(b)*ry,v+Math.sin(a)*Math.cos(b)*rz];};for(let j=0;j<4;j++)for(let i=0;i<8;i++)quad(p(i,j),p(i+1,j),p(i+1,j+1),p(i,j+1),col,mat);}
 return {at,quad,tri,beam,box,cone,oval};
}
function flower(t,x,y,z,col){for(let i=0;i<5;i++){const a=i*Math.PI*.4,dx=Math.cos(a)*.12,dz=Math.sin(a)*.12;t.quad([x,y-.01,z],[x+dx-dz*.45,y+.03,z+dz+dx*.45],[x+dx*1.4,y,z+dz*1.4],[x+dx+dz*.45,y-.025,z+dz-dx*.45],col);}t.cone(x,y+.02,z,.035,.035,C.yellow,6);}
function fence(t,r,col){for(let i=0;i<40;i++){const a=i*Math.PI/20,b=(i+1)*Math.PI/20,p=(a,y)=>[Math.cos(a)*r,y,Math.sin(a)*r];
 t.beam(p(a,.1),p(a,1.05),.025,col);for(const y of [.16,.95])t.beam(p(a,y),p(b,y),.023,col);}}
function deck(t,r,col){t.cone(0,.025,0,r,.15,col,32,r);for(let i=0;i<32;i++)t.tri([0,.18,0],[Math.cos(i*Math.PI/16)*r,.18,Math.sin(i*Math.PI/16)*r],[Math.cos((i+1)*Math.PI/16)*r,.18,Math.sin((i+1)*Math.PI/16)*r],col);}
function car(t,col){
 t.box(0,.37,0,1.10,.34,1.8,col);t.box(0,.67,.49,1.07,.25,.70,col);t.box(0,.66,-.64,1.04,.19,.48,col);
 t.box(0,.72,.1,.89,.14,.63,C.dark);t.box(0,.80,.38,.91,.37,.10,C.dark);
 for(const x of [-.56,.56])for(const z of [-.58,.58]){
  t.beam([x-.07,.37,z],[x+.07,.37,z],.23,C.dark,7,10);t.beam([x-.08,.37,z],[x+.08,.37,z],.12,[.75,.76,.70],7,8);
 }
 for(const x of [-.34,.34]){t.box(x,.68,-.90,.20,.13,.025,C.white);t.box(x,.57,.91,.17,.10,.02,C.red);}
 t.beam([-.46,1.02,-.38],[.46,1.02,-.38],.027,C.white);t.beam([-.46,.84,-.40],[-.46,1.02,-.38],.025,C.white);t.beam([.46,.84,-.40],[.46,1.02,-.38],.025,C.white);
 t.beam([.22,.84,-.14],[.22,1.03,-.25],.04,C.dark);
}
function carCarousel(g,e){
 const t=frame(g,e.cx,e.cz);deck(t,4.75,[.30,.32,.30]);fence(t,5.1,[.15,.26,.21]);
 t.box(0,.18,0,1.4,3.45,1.4,C.red);t.box(0,3.15,0,1.9,.48,1.65,C.blue);t.cone(0,3.63,0,1.13,.65,C.blue,12);
 for(const a of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
  const q=frame(g,e.cx,e.cz,a);q.quad([-.48,1.82,-.72],[.48,1.82,-.72],[.48,3.04,-.72],[-.48,3.04,-.72],[.18,.53,.69],3);
  q.box(0,1.10,-.74,.36,.44,.03,C.yellow);q.box(0,3.21,-.87,.55,.10,.025,C.white);
  q.oval(0,2.40,-.75,.23,.43,.035,[.28,.65,.79],10);q.oval(0,1.30,-.78,.15,.15,.035,[.92,.74,.23],10);
  for(const u of [-.42,.42])q.beam([u,1.85,-.75],[u,2.99,-.75],.025,C.white);
 }
 t.box(-.38,4.28,0,.42,.21,.44,[.95,.52,.09]);t.box(.38,4.28,0,.42,.21,.44,C.red);
 for(let i=0;i<6;i++){const a=i*Math.PI/3,px=e.cx+Math.cos(a)*3.45,pz=e.cz+Math.sin(a)*3.45;
  t.beam([Math.cos(a)*.5,.60,Math.sin(a)*.5],[Math.cos(a)*3.2,.44,Math.sin(a)*3.2],.075,C.red);
  car(frame(g,px,pz,a+Math.PI/2),[C.blue,C.yellow,[.84,.31,.10]][i%3]);
 }
}
function toyCarousel(g,e){
 const t=frame(g,e.cx,e.cz);deck(t,4.5,[.37,.29,.25]);fence(t,4.9,[.16,.27,.20]);
 t.cone(0,.18,0,.48,2.8,C.red,12,.48);
 for(let i=0;i<24;i++){const a=i*Math.PI/12,b=(i+1)*Math.PI/12,p=(a,r,y)=>[Math.cos(a)*r,y,Math.sin(a)*r];
  t.tri(p(a,3.9,2.85),p(b,3.9,2.85),[0,4.05,0],i%3===0?C.yellow:i%3===1?C.red:C.blue);
  t.quad(p(a,3.9,2.6),p(b,3.9,2.6),p(b,3.9,2.85),p(a,3.9,2.85),i%2?C.yellow:C.red);
 }
 for(let i=0;i<8;i++){const a=i*Math.PI/4,q=frame(g,e.cx+Math.cos(a)*2.9,e.cz+Math.sin(a)*2.9,a);
  q.box(0,.36,0,1.12,.48,.92,i%2?C.red:C.yellow);q.box(0,.85,.29,.99,.43,.13,C.blue);
  t.beam([0,2.95,0],[Math.cos(a)*3.4,2.84,Math.sin(a)*3.4],.04,C.yellow);
 }
 // A playful purple figure above the parasol is visible in the panorama.
 t.cone(0,4.04,0,.30,.76,[.34,.18,.43],10,.20);t.cone(0,4.80,0,.23,.40,[.44,.26,.51],10,.09);
 t.cone(0,5.18,0,.26,.16,[.79,.77,.68],12);t.beam([-.17,4.55,0],[-.45,4.29,.02],.075,[.34,.18,.43]);
}
function weddingCarousel(g,e,part){
 const t=frame(g,e.cx,e.cz);
 if(part!=='rotor'){
  for(let i=0;i<40;i++){
   // The north gate opens toward the existing cross path.
   if(i>=28&&i<32)continue;
   const a=i*Math.PI/20,b=(i+1)*Math.PI/20,p=(a,y)=>[Math.cos(a)*3.15,y,Math.sin(a)*3.15];
   t.beam(p(a,.1),p(a,1.05),.025,C.red);
   for(const y of [.16,.95])t.beam(p(a,y),p(b,y),.023,C.red);
  }
  t.cone(0,.18,0,.85,3.05,C.white,12,.85);
 }
 if(part==='base')return;
 deck(t,2.85,[.69,.42,.28]);
 for(let i=0;i<24;i++){const a=i*Math.PI/12,b=(i+1)*Math.PI/12,p=(a,r,y)=>[Math.cos(a)*r,y,Math.sin(a)*r];
  t.tri(p(a,3.58,3.36),p(b,3.58,3.36),[0,5.55,0],i%4<2?[.93,.81,.42]:[.77,.30,.25]);
  t.quad(p(a,3.58,3.10),p(b,3.58,3.10),p(b,3.58,3.49),p(a,3.58,3.49),C.white);
  if(i%2===0)t.cone(Math.cos(a)*3.12,3.45,Math.sin(a)*3.12,.35,.65,C.blue,10);
 }
 for(let i=0;i<8;i++){const a=i*Math.PI/4,q=frame(g,e.cx+Math.cos(a)*2.2,e.cz+Math.sin(a)*2.2,a);
  q.beam([0,.20,0],[0,3.25,0],.026,C.yellow);q.oval(0,1.02,0,.51,.23,.19,C.white);q.beam([.30,1.06,0],[.40,1.48,0],.13,C.white,7,8);
  q.oval(.45,1.53,0,.27,.15,.14,C.white);q.box(-.04,1.23,0,.38,.06,.32,C.red);
  for(const x of [-.30,.30])q.beam([x,.88,0],[x+.10,.37,0],.05,C.white);
  const u=Math.cos(a)*3.62,v=Math.sin(a)*3.62;t.cone(u,3.25,v,.18,.16,[.85,.63,.17],8,.09);
 }
 t.cone(0,5.52,0,.16,.50,C.red,10);
}
const glyphs={
 'Х':[[0,0,1,1],[0,1,1,0]],'О':[[0,0,0,1],[0,1,1,1],[1,1,1,0],[1,0,0,0]],'Т':[[0,1,1,1],[.5,1,.5,0]],'-':[[.15,.5,.85,.5]],
 'Д':[[0,0,.18,.1],[.18,.1,.35,1],[.35,1,.85,1],[.85,1,.85,.1],[0,.1,1,.1],[1,.1,1,0]],'Г':[[0,0,0,1],[0,1,1,1]],'К':[[0,0,0,1],[0,.45,1,1],[0,.45,1,0]],
 'А':[[0,0,.5,1],[.5,1,1,0],[.2,.4,.8,.4]],'С':[[1,1,0,1],[0,1,0,0],[0,0,1,0]],'И':[[0,0,0,1],[0,0,1,1],[1,1,1,0]],'Р':[[0,0,0,1],[0,1,1,1],[1,1,1,.5],[1,.5,0,.5]],'Е':[[0,0,0,1],[0,1,1,1],[0,.5,.8,.5],[0,0,1,0]]};
function label(t,word,x,y,z,h,col,direction=1,flatStroke=0){
 const w=h*.57,step=h*.80,start=-word.length*step/2;
 for(let i=0;i<word.length;i++)for(const [a,b,c,d] of glyphs[word[i]]||[]){
  const x0=x+direction*(start+i*step+a*w),x1=x+direction*(start+i*step+c*w),y0=y+b*h,y1=y+d*h;
  if(!flatStroke){t.beam([x0,y0,z],[x1,y1,z],h*.035,col,7,4);continue;}
  const dx=x1-x0,dy=y1-y0,scale=h*flatStroke/Math.hypot(dx,dy);
  const px=-dy*scale,py=dx*scale;
  t.quad([x0+px,y0+py,z],[x0-px,y0-py,z],[x1-px,y1-py,z],[x1+px,y1+py,z],col);
 }
}
function booth(g,e){const t=frame(g,e.cx,e.cz);t.box(0,.03,0,1.6,1.9,1.6,C.wood,12);t.box(0,1.93,0,1.95,.16,1.95,C.red);t.quad([-.62,.70,-.815],[.62,.70,-.815],[.62,1.67,-.815],[-.62,1.67,-.815],C.blue,3);}
function cafeCounter(g){
 const {x,z,width,depth}=hotdog,q=frame(g,x,z,-Math.PI/2),face=-depth/2;
 const shutter=[.20,.18,.16],red=[.53,.105,.075],cream=[.96,.87,.63];
 q.box(0,.03,0,width,.91,depth,shutter,12);
 q.box(0,2.09,0,width,.37,depth,shutter,12);
 q.box(1.45,.94,0,1.15,1.15,depth,shutter,12);
 q.box(-1.75,.94,0,.55,1.15,depth,shutter,12);
 q.box(-.20,.94,depth*.12,2.18,1.15,.12,[.085,.083,.074]);
 q.box(-.32,.94,face-.055,2.42,.09,.31,[.56,.47,.33],12);
 for(let y=1.09;y<2.00;y+=.105)q.beam([1.00,y,face-.012],[1.92,y,face-.012],.012,[.32,.28,.22]);
 for(const u of [-1.50,.87])q.beam([u,.99,face],[u,2.09,face],.036,[.36,.33,.26]);
 q.box(0,2.43,-.12,width+.24,.095,depth+.39,[.24,.23,.19],14);
 q.box(0,2.46,face-.17,3.76,.59,.12,cream);
 q.box(0,2.50,face-.24,3.62,.51,.06,red);
 label(q,'ХОТ-ДОГ',0,2.55,face-.278,.41,cream,-1,.103);
 label(q,'ХОТ-ДОГ',0,2.55,face-.315,.41,[.77,.14,.105],-1,.067);
 q.box(1.49,1.055,face-.035,.66,.90,.022,[.79,.54,.15]);
 for(let j=0;j<5;j++)q.box(1.48,1.19+j*.14,face-.051,.44-j%3*.04,.036,.019,j===4?red:[.44,.25,.12]);
 const ice=frame(g,...hotdogCone);
 ice.cone(0,.045,0,.076,1.14,[.78,.53,.23],14,.30);
 for(let j=0;j<4;j++)ice.cone(-.035*Math.sin(j),1.12+j*.13,0,.33-j*.063,.22,j%2?C.white:[.76,.20,.14],14,.13-j*.033);
}
function cafe(g,e){
 const p=e.pts,t=frame(g,0,0),wood=C.wood,top=2.72;
 for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];t.quad([a[0],.03,a[1]],[b[0],.03,b[1]],[b[0],top,b[1]],[a[0],top,a[1]],wood,12);}
 // The L-shaped mapped body stays low behind the outdoor terrace.
 for(const part of [[0,1,4,5],[1,2,3,4]]){const v=part.map(i=>[p[i][0],top,p[i][1]]);t.quad(...v,[.27,.22,.18],14);}
 const {a,angle:ang,length:len,start,planters}=Gardens.cafe,s=frame(g,a[0],a[1],ang);
 s.box((start+len)/2,.015,3.50,len-start,.055,7.4,[.56,.54,.46],1);
 for(const u of planters){
  s.box(u,.035,0,3.4,.60,.65,C.white);for(let h=.15;h<.6;h+=.15)s.beam([u-1.66,h,-.34],[u+1.66,h,-.34],.014,[.68,.69,.61]);
  const world=s.at(u,0,3),q=frame(g,world[0],world[2]);
  q.beam([0,.07,0],[0,3.15,0],.04,[.64,.62,.53]);
  for(let i=0;i<8;i++){const v=i*Math.PI/4,w=(i+1)*Math.PI/4;q.tri([Math.cos(v)*3.15,2.72,Math.sin(v)*3.15],[Math.cos(w)*3.15,2.72,Math.sin(w)*3.15],[0,3.45,0],i%2?[.86,.85,.78]:[.96,.94,.87]);}
  for(const v of [1.8,4.5]){s.box(u,.74,v,1.6,.10,.90,wood,12);for(const n of [-.72,.72])s.beam([u+n,.05,v],[u+n,.73,v],.035,C.dark);for(const dv of [-.82,.82]){s.box(u,.43,v+dv,1.7,.10,.36,wood,12);s.box(u,.68,v+dv,1.7,.36,.055,wood,12);}}
 }
 cafeCounter(g);
 // Game counters occupy the north wing beside the hot-dog corner.
 arcade(g,{pts:[p[1],[p[1][0]+(p[2][0]-p[1][0])*.54,p[1][1]+(p[2][1]-p[1][1])*.54]]});
 Gardens.cafeDetails(g);
}
function arcade(g,e){const a=e.pts[0],b=e.pts[1],len=Math.hypot(b[0]-a[0],b[1]-a[1]),t=frame(g,a[0],a[1],Math.atan2(b[1]-a[1],b[0]-a[0]));
 t.box(len/2,.03,2.2,len,2.55,4.4,C.dark);t.box(len/2,2.53,1.9,len+.5,.22,5.0,[.24,.19,.16]);t.box(len/2,2.15,-.20,len,.48,.30,C.red);label(t,'ИГРОТЕКА',len/2,2.25,-.38,.26,C.yellow,-1);
 for(let u=.6;u<len-.3;u+=.72){const col=[C.blue,C.yellow,C.red][Math.round(u*5)%3];t.box(u,.10,-.05,.45,.50,.55,col);t.cone(u,.62,-.08,.22,.39,col,8,.11);t.cone(u,1.04,-.08,.23,.28,C.white,8);}
}
function airFrame(e){const a=e.pts[0],b=e.pts[1];return {x:a[0],z:a[1],angle:Math.atan2(b[1]-a[1],b[0]-a[0])};}
function airPosts(e){const f=airFrame(e),c=Math.cos(f.angle),s=Math.sin(f.angle),points=[];
 for(const u of [0,3.7,7.4,11.8])for(const v of [0,-6.5]){const p=[f.x+c*u-s*v,f.z+s*u+c*v];if(Math.hypot(p[0]-kiddie[0],p[1]-kiddie[1])>3.1)points.push(p);}
 return points;
}
function airStairs(e){const f=airFrame(e),c=Math.cos(f.angle),s=Math.sin(f.angle);return [[10.1,-10.05],[11.5,-10.05],[11.5,-6.95],[10.1,-6.95]].map(([u,v])=>[f.x+c*u-s*v,f.z+s*u+c*v]);}
function airTrack(g,e){
 const f=airFrame(e),t=frame(g,f.x,f.z,f.angle),steel=[.27,.31,.29],turquoise=[.10,.53,.53];
 // The attraction is a raised cage; the ground below remains open between posts.
 for(const [x,z] of airPosts(e)){const p=frame(g,x,z);p.beam([0,.02,0],[0,3.18,0],.085,turquoise,7,8);}
 for(const v of [0,-6.5])t.beam([0,3.15,v],[11.8,3.15,v],.10,turquoise);
 t.box(7.4,3.02,-3.25,8.8,.22,6.5,[.68,.68,.60],1);
 t.quad([3,3.02,0],[11.8,3.02,0],[11.8,3.02,-6.5],[3,3.02,-6.5],[.32,.34,.31],2);
 const ring=[[3,0],[11.8,0],[11.8,-6.5],[3,-6.5]];
 for(let j=0;j<4;j++){const a=ring[j],b=ring[(j+1)%4],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
  for(const y of [3.30,4.25,5.50])t.beam([a[0],y,a[1]],[b[0],y,b[1]],.025,steel);
  for(let s=0;s<=len;s+=.38){const u=s/len;t.beam([a[0]+(b[0]-a[0])*u,3.25,a[1]+(b[1]-a[1])*u],[a[0]+(b[0]-a[0])*u,5.51,a[1]+(b[1]-a[1])*u],.013,steel);}
 }
 // A shallow barrel roof and visible coloured vehicles identify the upper level.
 for(let i=0;i<8;i++){const a=i*Math.PI/8,b=(i+1)*Math.PI/8,p=(u,a)=>[u,5.48+Math.sin(a)*.70,-3.25+Math.cos(a)*3.50];t.quad(p(2.65,a),p(12.15,a),p(12.15,b),p(2.65,b),[.37,.41,.42],14);}
 for(const u of [4.3,7.1,9.9]){t.box(u,3.29,-2.5,.80,.60,1.25,[.75,.19,.13]);t.box(u,3.88,-2.5,.70,.21,.48,C.yellow);t.beam([u,4.12,-2.5],[u,5.35,-2.5],.025,steel);}
 // Access steps stay at the far end, away from the public cross passage.
 for(let i=0;i<12;i++)t.box(10.8, i*.255,-9.74+i*.24,1.2,.255,.25,[.40,.43,.42],2);
 for(const u of [10.14,11.46])t.beam([u,1.0,-9.92],[u,4.0,-7.10],.035,steel);
}
function kiddieCarousel(g,e){const t=frame(g,e.cx,e.cz);deck(t,2.70,[.36,.35,.29]);fence(t,2.80,[.10,.34,.27]);
 t.cone(0,.18,0,.48,1.32,C.yellow,12,.48);t.oval(0,1.78,0,.46,.55,.38,C.white);
 for(const x of [-.21,.21]){t.beam([x,2.13,0],[x*1.40,2.93,0],.105,C.white,7,8);t.oval(x,1.93,-.35,.06,.08,.025,C.dark);}
 t.oval(0,1.70,-.40,.19,.11,.08,[.87,.39,.40]);
 for(let i=0;i<6;i++){const a=i*Math.PI/3,col=[C.white,[.76,.39,.50],[.38,.67,.47]][i%3],q=frame(g,e.cx+Math.cos(a)*1.63,e.cz+Math.sin(a)*1.63,a+Math.PI/2);
  t.beam([0,.56,0],[Math.cos(a)*1.65,.56,Math.sin(a)*1.65],.06,C.yellow);
  if(i%2===0){q.box(0,.42,0,.63,.29,.97,col);q.box(0,.70,.26,.63,.23,.25,col);for(const x of [-.34,.34])for(const z of [-.28,.28])q.beam([x-.035,.40,z],[x+.035,.40,z],.14,C.dark,7,8);}
  else {q.oval(0,.56,0,.40,.25,.60,col);q.box(0,.69,.22,.48,.25,.12,C.blue);q.beam([-.53,.52,0],[.53,.52,0],.07,col);}
 }
}
function serviceKiosk(g,e){const a=e.pts[0],b=e.pts[1],t=frame(g,e.cx,e.cz,Math.atan2(b[1]-a[1],b[0]-a[0]));
 t.box(0,.03,0,3.6,2.50,2.6,[.84,.85,.78],1);t.box(0,2.53,0,4.1,.24,3.0,C.blue);
 for(const v of [-1.32,1.32]){t.quad([-1.55,.86,v],[1.55,.86,v],[1.55,2.13,v],[-1.55,2.13,v],[.42,.61,.64],3);for(const u of [-1.55,0,1.55])t.beam([u,.86,v],[u,2.13,v],.04,C.white);}
}
function shrub(t,x,z,r,col=C.green){t.oval(x,.25+r*.27,z,r,r*.42,r*.86,col,16);}
function hydrangea(t,x,z,r){shrub(t,x,z,r);for(let i=0;i<8;i++){const a=i*2.4,dx=Math.cos(a)*r*.65,dz=Math.sin(a)*r*.60;t.oval(x+dx,.45+r*.37+Math.sin(i)*.12,z+dz,.18,.12,.17,i%3?[.88,.85,.69]:[.83,.57,.61]);}}
function westGarden(g){const t=frame(g,0,0);
 for(let i=0;i<westBed.length;i++){const a=westBed[i],b=westBed[(i+1)%westBed.length];t.beam([a[0],.20,a[1]],[b[0],.20,b[1]],.20,[.58,.48,.36],1);t.beam([a[0],.41,a[1]],[b[0],.41,b[1]],.065,C.white,1);}
 for(let i=1;i<westBed.length-1;i++)t.tri([westBed[0][0],.04,westBed[0][1]],[westBed[i][0],.04,westBed[i][1]],[westBed[i+1][0],.04,westBed[i+1][1]],[.24,.36,.18],16);
 for(let i=0;i<5;i++){const x=20.8+i*1.10,z=-324+i*4.6,h=4.1+i%2*.8;t.cone(x,.20,z,.82,h,[.09,.25,.13],16,.04,16);
 }
 for(let i=0;i<28;i++){const u=i/27,x=20.1+6.5*u,z=-327+22.4*u;shrub(t,x,z,.32);flower(t,x,.48,z,i%3?C.yellow:C.white);}
 for(const [x,z,r] of [[19.9,-326.1,1.05],[22,-324.7,.7],[24.0,-311.8,.8],[19.1,-338.5,1.1],[16.9,-341,.85]])hydrangea(t,x,z,r);
 // A narrow shaded cross path and benches continue behind the corner sculpture.
 for(const [x,z] of [[7,-331.2],[-1,-331.5],[-11,-333.0]]){const q=frame(g,x,z);q.box(0,.44,0,1.9,.09,.44,C.wood,12);q.box(0,.53,.20,1.9,.48,.06,C.wood,12);for(const u of [-.7,.7])q.beam([u,.02,0],[u,.45,0],.045,C.dark);}
 const q=frame(g,...westFlag);q.cone(0,.02,0,.75,.28,[.76,.76,.69],4,.28);for(let i=0;i<3;i++){const x=(i-1)*.43;q.quad([x-.26,.30,0],[x+.26,.30,0],[x+.50,4.25+i*.25,-.14],[x-.02,4.60+i*.25,-.14],[C.blue,C.red,[.16,.44,.34]][i]);}
 // Thin turquoise portal frames stay open across the lawn, as in the new views.
 for(const z of [-341,-345]){for(let x=-6;x<=16;x+=5.5){t.beam([x,.02,z],[x,2.90,z],.055,[.10,.53,.53]);if(x<16)t.beam([x,2.90,z],[x+5.5,2.90,z],.055,[.10,.53,.53]);}}
 const k=frame(g,...shutter);k.box(0,.03,0,2.4,2.45,2.0,[.52,.55,.55],2);k.box(0,2.47,0,2.7,.16,2.35,C.white);for(let y=.20;y<2.4;y+=.14)k.beam([-1.05,y,-1.02],[1.05,y,-1.02],.014,[.72,.73,.70]);
}
function avenue(g){const t=frame(g,0,0);
 // The mature tree stands in a small grass corner between the two paths.
 for(let i=0;i<20;i++){const a=i*Math.PI/10,b=(i+1)*Math.PI/10,p=(a,y)=>[32+Math.cos(a)*1.2,y,-331.5+Math.sin(a)*1.05];
  t.tri([32,.025,-331.5],p(a,.025),p(b,.025),[.25,.40,.20],16);t.beam(p(a,.10),p(b,.10),.07,[.65,.65,.58],1);
 }
 // Low stone border, white gravel, clipped evergreens and seasonal flowers.
 for(let i=0;i<bed.length;i++){const a=bed[i],b=bed[(i+1)%bed.length];t.beam([a[0],.18,a[1]],[b[0],.18,b[1]],.18,[.59,.50,.40],1,4);t.beam([a[0],.38,a[1]],[b[0],.38,b[1]],.08,C.white,1,4);}
 const f=frame(g,13,-351.5,-.23);f.box(0,.015,0,10,.035,27,[.86,.86,.78],1);
 for(let i=0;i<5;i++){const x=8+i*2.15,z=-361+i*5.5,h=4.6+(i%2)*.8;t.cone(x,.14,z,.91,h,[.09,.26,.12],16,.035,16);
  for(let j=0;j<32;j++){const y=.3+j*h/34,a=j*2.4,r=.90*(1-y/(h+.3));t.quad([x+Math.cos(a)*r,y,z+Math.sin(a)*r],[x+Math.cos(a+.34)*(r+.12),y-.12,z+Math.sin(a+.34)*(r+.12)],[x+Math.cos(a+.08)*(r+.04),y+.21,z+Math.sin(a+.08)*(r+.04)],[x+Math.cos(a-.22)*r,y-.10,z+Math.sin(a-.22)*r],[.12,.29,.14],16);}
 }
 for(let i=0;i<66;i++){const u=i/65,x=14.0+6.6*u,z=-365+27*u;if(i%3===0)t.oval(x-.75,.35,z,.54,.30,.75,C.green,16);flower(t,x,.43,z,i%3===0?C.white:i%3===1?C.yellow:[.80,.32,.15]);}
 // Narrow dark mesh fences and benches border the ride strip.
 for(const [a,b] of [[[26.7,-359],[30,-344]],[[30,-344],[31,-334]]]){
  const len=Math.hypot(b[0]-a[0],b[1]-a[1]);for(let s=0;s<=len;s+=.55){const u=s/len,x=a[0]+(b[0]-a[0])*u,z=a[1]+(b[1]-a[1])*u;t.beam([x,.08,z],[x,1.0,z],.015,[.11,.20,.16]);}
  for(const y of [.12,.98])t.beam([a[0],y,a[1]],[b[0],y,b[1]],.026,[.11,.20,.16]);
 }
 for(const [x,z] of [[34.5,-332.5],[41.5,-333.8],[53,-330]]){const q=frame(g,x,z);q.box(0,.46,0,2.05,.08,.44,C.wood,12);q.box(0,.55,.21,2.05,.48,.055,C.wood,12);for(const u of [-.8,.8])q.beam([u,.04,0],[u,.46,0],.045,C.dark);}
 for(const [x,z] of flags){const q=frame(g,x,z);q.cone(0,.02,0,.75,.28,[.76,.76,.69],4,.28);
  for(let i=0;i<3;i++){const dx=(i-1)*.42,y=3.6+i*.36;q.quad([dx-.30,.30,0],[dx+.30,.30,0],[dx+.48,y,-.09],[dx+.08,y+.42,-.09],[C.blue,C.red,[.16,.44,.34]][i]);}
 }
 for(const x of [18.2,22.0,25.8])for(let j=0;j<5;j++)for(let i=0;i<10;i++){
  const at=(i,j)=>{const a=i*Math.PI/5,b=-Math.PI/2+j*Math.PI/5;return [x+Math.cos(a)*Math.cos(b)*.33,.35+Math.sin(b)*.33,-367+Math.sin(a)*Math.cos(b)*.33];};
  t.quad(at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1),[.71,.70,.62]);
 }
}
function footprint(e){if(e.kind==='kiddieCarousel')return circle(e.cx,e.cz,2.80);if(e.kind==='weddingCarousel')return circle(e.cx,e.cz,3.15);if(e.kind==='serviceKiosk'){const a=e.pts[0],b=e.pts[1],angle=Math.atan2(b[1]-a[1],b[0]-a[0]),c=Math.cos(angle),s=Math.sin(angle);return [[-1.8,-1.3],[1.8,-1.3],[1.8,1.3],[-1.8,1.3]].map(([u,v])=>[e.cx+c*u-s*v,e.cz+s*u+c*v]);}if(e.kind==='rideBooth')return [[e.cx-.8,e.cz-.8],[e.cx+.8,e.cz-.8],[e.cx+.8,e.cz+.8],[e.cx-.8,e.cz+.8]];return e.pts;}
function applyGround(cats,park,entries){
 const targets=entries.filter(e=>['toyCarousel','carCarousel','weddingCarousel','kiddieCarousel','serviceKiosk','alleyCafe','arcade','rideBooth'].includes(e.kind)),air=entries.find(e=>e.kind==='airTrack'),posts=portalPosts.concat(air?airPosts(air):[]),stairs=air?airStairs(air):[],bounds=[-380,-275];
 for(let iz=Math.max(0,Math.floor((bounds[0]-park.z0)/park.mpp));iz<=Math.min(park.h-1,Math.ceil((bounds[1]-park.z0)/park.mpp));iz++)for(let ix=Math.max(0,Math.floor((-13-park.x0)/park.mpp));ix<=Math.min(park.w-1,Math.ceil((89-park.x0)/park.mpp));ix++){
  const index=iz*park.w+ix,x=park.x0+(ix+.5)*park.mpp,z=park.z0+(iz+.5)*park.mpp,old=cats[index]&31;
  if(old===5&&targets.some(e=>['rideBooth','serviceKiosk'].includes(e.kind)&&inside(e.pts,x,z)))cats[index]=75;
  if(old===12&&(targets.some(e=>e.kind==='kiddieCarousel'&&inside(e.pts,x,z))||(air&&inside(air.pts,x,z))))cats[index]=65;
  if(![4,5,12,13].includes(cats[index]&31)&&(nearest(axis,x,z).distance<4.5||nearest(sidePath,x,z).distance<1.6))cats[index]=67;
  if(inside(bed,x,z))cats[index]=77;
  if(![4,5,12,13].includes(cats[index]&31)&&nearest(westPath,x,z).distance<1.6)cats[index]=67;
  if(x>9&&x<24.5&&z> -337&&z< -326.5&&![4,5,12,13].includes(cats[index]&31))cats[index]=67;
  if(inside(westBed,x,z))cats[index]=77;
  for(const e of targets)if(inside(footprint(e),x,z))cats[index]=64|(['rideBooth','serviceKiosk','alleyCafe','arcade'].includes(e.kind)?5:12);
  // White planter boxes separate the cafe seating from the public avenue.
  if(z> -315&&z< -284&&Math.abs(x-(37+(z+316)*7/32))<.45)cats[index]=77;
  if(flags.some(p=>Math.hypot(x-p[0],z-p[1])<.65)||[18.2,22.0,25.8].some(b=>Math.hypot(x-b,z+367)<.38))cats[index]=77;
  if(((x-32)/1.2)**2+((z+331.5)/1.05)**2<1)cats[index]=77;
  if(Math.hypot(x-westFlag[0],z-westFlag[1])<.65||posts.some(p=>Math.hypot(x-p[0],z-p[1])<.30))cats[index]=77;
  if(stairs.length&&inside(stairs,x,z))cats[index]=77;
  if(Math.abs(x-shutter[0])<1.2&&Math.abs(z-shutter[1])<1.0)cats[index]=69;
  const counter=Math.abs(x-hotdog.x)<hotdog.depth/2&&Math.abs(z-hotdog.z)<hotdog.width/2;
  if(counter||Math.hypot(x-hotdogCone[0],z-hotdogCone[1])<.34)cats[index]=69;
 }
 Gardens.applyGround(cats,park);
}
const api={axis,bed,westBed,westPath,kiddie,trees,hotdog,hotdogAccess,clearsTree,carCarousel,toyCarousel,weddingCarousel,kiddieCarousel,airTrack,airPosts,airStairs,serviceKiosk,westGarden,cafe,arcade,booth,avenue,footprint,applyGround,mainGarden:Gardens.garden,continuationBed:Gardens.bed};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkCentralAlley=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-avenue-junction.js ===
// Photo-led continuation at the next crossroads. Dimensions are approximate.
(function(root){
'use strict';
const C={white:[.89,.89,.83],wood:[.49,.30,.16],dark:[.12,.15,.14],blue:[.12,.40,.65],red:[.72,.18,.14],yellow:[.94,.69,.18],leaf:[.17,.34,.16]};
const avenue=[[44.3,-256],[49.2,-239],[54,-215]];
const westPath=[[48.5,-244],[42,-243],[17,-240.5],[-1,-238.5]];
const eastPath=[[48.5,-242],[57,-242.1],[74,-243.3],[94,-244.4],[106,-245.3],[116,-248.8]],alleyHalfWidth=2.2;
const retiredEastPath=[[48.5,-244],[57,-245.5],[74,-249],[94,-253],[116,-254.6]];
const memorialApproach=[[94,-244.4],[94.2,-241.3]];
const terraceArea=[[51.4,-258.5],[90.9,-258.5],[93.3,-250.5],[92.3,-247],[55,-244.4]];
const pavilionOffset=[0,16];
function pavilionFootprint(pts){return pts.map(p=>p.map((v,k)=>v+pavilionOffset[k]));}
const pavilionFront=pavilionFootprint([[80.34,-263.78],[89.73,-265.05]]),pavilionYaw=Math.atan2(-1.27,9.39);
const facadePlanters=[-.95,1.9,4.75,7.65,10.35].map(u=>[pavilionFront[0][0]+Math.cos(pavilionYaw)*u-Math.sin(pavilionYaw)*.96,pavilionFront[0][1]+Math.sin(pavilionYaw)*u+Math.cos(pavilionYaw)*.96,2.5,.38,pavilionYaw]);
const extraTrees=[[78,-247.2,18,5.6],[104,-235.8,8.5,4.2]];
const gallery={x:54.3,z:-262.8,w:6,d:3.8};
const play={x:60.1,z:-231.5,w:9,d:6.2};
const wall=[[41,-234],[16,-231.6],[12,-229.2]];
const trees=[[34,-236,18,6],[57.5,-251.5,17,6],[66,-264.4,20,6]];
const umbrellas=[[59,-248],[66,-248.6],[74,-249.2],[60,-254.2],[71.8,-255.2],[76.6,-252]];
const planters=[[53,-252,1.05,2.5],[54.7,-246.5,1.05,2.4],[60.2,-245.15,2.6,.8],[65.2,-245.5,2.6,.8],[71.2,-245.9,2.6,.8],[77,-246.25,2.6,.8]];
const pots=[[53.5,-251.2],[57.3,-246],[67.8,-246.1],[78,-250.6]];
const hedges=Array.from({length:14},(_,i)=>[40-i*1.8,-246.8+i*.18]);
function inside(p,x,z){let hit=false;for(let i=0,j=p.length-1;i<p.length;j=i++)if((p[i][1]>z)!==(p[j][1]>z)&&x<(p[j][0]-p[i][0])*(z-p[i][1])/(p[j][1]-p[i][1])+p[i][0])hit=!hit;return hit;}
function distance(p,x,z){let d=Infinity;for(let i=1;i<p.length;i++){const a=p[i-1],b=p[i],dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz)));d=Math.min(d,Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz));}return d;}
function frame(g,x=0,z=0,a=0){const c=Math.cos(a),s=Math.sin(a),at=(u,y,v)=>[x+c*u-s*v,y,z+s*u+c*v];
 const q=(a,b,c,d,col,mat=7)=>g.quad(at(...a),at(...b),at(...c),at(...d),col,mat);
 function box(u,y,v,w,h,d,col,mat=7){const p=[[u-w/2,y,v-d/2],[u+w/2,y,v-d/2],[u+w/2,y,v+d/2],[u-w/2,y,v+d/2]];for(let i=0;i<4;i++){const a=p[i],b=p[(i+1)%4];q(a,b,[b[0],y+h,b[2]],[a[0],y+h,a[2]],col,mat);}q([u-w/2,y+h,v-d/2],[u-w/2,y+h,v+d/2],[u+w/2,y+h,v+d/2],[u+w/2,y+h,v-d/2],col,mat);}
 function oval(u,y,v,rx,ry,rz,col,mat=16){const p=(i,j)=>{const a=i*Math.PI/4,b=-Math.PI/2+j*Math.PI/4;return [u+Math.cos(a)*Math.cos(b)*rx,y+Math.sin(b)*ry,v+Math.sin(a)*Math.cos(b)*rz];};for(let j=0;j<4;j++)for(let i=0;i<8;i++)q(p(i,j),p(i+1,j),p(i+1,j+1),p(i,j+1),col,mat);}
 return {at,q,box,oval,tri:(a,b,c,col,mat=7)=>g.tri(at(...a),at(...b),at(...c),col,mat),beam:(a,b,r,col=C.dark,mat=7,n=6)=>g.beam(at(...a),at(...b),r,col,mat,n)};
}
function planter(g,x,z,w,d,a=0){const t=frame(g,x,z,a),metal=[.13,.16,.14],clay=[.56,.27,.16];
 for(const u of [-w*.43,w*.43])for(const v of [-d*.40,d*.40])t.beam([u,.02,v],[u,.88,v],.016,metal,2,4);
 for(const v of [-d*.40,d*.40]){t.beam([-w*.43,.16,v],[w*.43,.70,v],.012,metal,2,4);t.beam([-w*.43,.70,v],[w*.43,.16,v],.012,metal,2,4);t.beam([-w*.46,.16,v],[w*.46,.16,v],.016,metal,2,4);}
 t.box(0,.79,0,w,.19,d,clay,12);t.box(0,.98,0,w+.035,.025,d+.035,[.38,.20,.13],12);t.box(0,.986,0,w-.09,.012,d-.09,[.17,.20,.11]);
 const n=Math.max(3,Math.ceil(w/.23));
 for(let i=0;i<n;i++)for(let j=0;j<3;j++){const u=-w*.43+i*w*.86/(n-1),side=j-1,h=.20+.13*(.5+.5*Math.sin(i*7+j*3));
  const c=i%3?[.39,.49,.23]:[.52,.57,.30],start=[u,.995,0],tip=[u+side*.12,1+h,side*d*.46];
  t.tri(start,[u+side*.035+.018,1.10,side*d*.12],tip,c,16);t.tri(start,tip,[u+side*.035-.018,1.10,side*d*.12],c,16);
 }
}
function pot(g,x,z){const t=frame(g,x,z);t.box(0,.04,0,.57,.62,.57,[.54,.45,.32],1);t.oval(0,1.02,0,.48,.46,.48,C.leaf);for(let i=0;i<6;i++)t.oval(Math.cos(i*2.4)*.32,1.27,Math.sin(i*2.4)*.32,.14,.12,.14,i%2?C.white:[.79,.37,.48],7);}
function umbrella(g,x,z,r=2.75){const t=frame(g,x,z);t.beam([0,.05,0],[0,3.37,0],.042,[.76,.76,.68],2,8);
 for(let i=0;i<8;i++){const a=i*Math.PI/4,b=(i+1)*Math.PI/4,p=t=>[Math.cos(t)*r,2.62,Math.sin(t)*r];t.tri([0,3.37,0],p(a),p(b),i%2?C.white:[.82,.82,.76],17);t.q(p(a),p(b),[Math.cos(b)*r,2.44,Math.sin(b)*r],[Math.cos(a)*r,2.44,Math.sin(a)*r],C.white,17);t.beam([0,3.30,0],[Math.cos(a)*r,2.58,Math.sin(a)*r],.015,[.63,.61,.52],2,4);}
 t.box(0,.80,0,1.8,.10,.80,C.wood,12);for(const u of [-.65,.65])t.box(u,.05,0,.09,.75,.60,C.wood,12);
 for(const v of [-.93,.93]){for(let i=0;i<3;i++)t.box(0,.43,v+(i-1)*.11,2.1,.065,.085,C.wood,12);for(const u of [-.75,.75]){t.box(u,.04,v,.09,.38,.32,C.dark,2);t.box(u,.49,v+Math.sign(v)*.22,.065,.45,.07,C.wood,12);}for(let i=0;i<3;i++)t.box(0,.64+i*.11,v+Math.sign(v)*.23,2.1,.085,.055,C.wood,12);}
}
// The south gable of mapped 2B/4 carries an opaque, park-style painted mural.
// Its geometry stays on the wall; no photograph or separate texture is shipped.
function mural(t,w){const ink=[.085,.10,.10],white=[.87,.88,.82],blue=[.12,.56,.61],pink=[.73,.37,.50];
 const at=(x,y,depth)=>[x*w,y,depth];
 function poly(points,col,depth=.030){for(let i=1;i<points.length-1;i++)t.tri(at(...points[0],depth),at(...points[i],depth),at(...points[i+1],depth),col,7);}
 function disc(x,y,r,col,depth){for(let i=0;i<10;i++){const a=i*Math.PI/5,b=(i+1)*Math.PI/5;t.tri(at(x,y,depth),at(x+Math.cos(a)*r/w,y+Math.sin(a)*r,depth),at(x+Math.cos(b)*r/w,y+Math.sin(b)*r,depth),col,7);}}
 function stroke(points,width,col=ink,depth=.045){for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],dx=(b[0]-a[0])*w,dy=b[1]-a[1],len=Math.hypot(dx,dy);if(len<1e-6)continue;
  const nx=-dy/len*width/2/w,ny=dx/len*width/2;
  poly([[a[0]+nx,a[1]+ny],[b[0]+nx,b[1]+ny],[b[0]-nx,b[1]-ny],[a[0]-nx,a[1]-ny]],col,depth);disc(...b,width/2,col,depth);
 }}
 poly([[.24,.06],[.57,.06],[.57,3.01],[.32,3.01]],blue,.020);
 poly([[.59,.06],[.995,.06],[.995,1.92],[.58,1.92]],ink,.023);
 // White silhouette bridges the turquoise and dark halves of the painting.
 poly([[.47,.10],[.78,.10],[.73,2.36],[.66,3.03],[.57,3.02],[.54,2.37]],white);
 const head=[[.583,3.24],[.579,3.46],[.56,3.57],[.568,3.78],[.59,3.93],[.625,4.02],[.662,3.94],[.681,3.75],[.672,3.56],[.689,3.33],[.665,3.14],[.633,3.09]];
 stroke(head,.054);stroke([[.575,3.76],[.599,3.70],[.622,3.76],[.655,3.61],[.65,3.46],[.626,3.36],[.62,3.22]],.048);
 stroke([[.579,3.60],[.56,3.47],[.584,3.40],[.607,3.40]],.047);
 stroke([[.59,3.17],[.564,3.10],[.547,2.92],[.55,2.73],[.58,2.61],[.604,2.77],[.594,2.96],[.611,3.04],[.615,3.18],[.599,3.27]],.043);
 stroke([[.633,3.09],[.684,3.02],[.717,2.76],[.746,2.12],[.76,.91],[.577,.91],[.573,1.13]],.046);
 stroke([[.563,2.65],[.543,2.25],[.515,2.14],[.501,1.91],[.462,1.64],[.442,1.56]],.047);
 stroke([[.59,2.40],[.58,1.96],[.548,1.73],[.468,1.49],[.438,1.50]],.048);
 stroke([[.683,2.72],[.711,2.56],[.731,1.24],[.586,1.24]],.040);
 poly([[.577,.84],[.645,.84],[.645,.94],[.577,.94]],pink,.049);poly([[.645,.84],[.755,.84],[.755,.94],[.645,.94]],blue,.049);
 stroke([[.586,.79],[.587,.09]],.041);stroke([[.69,.79],[.71,.09]],.042);
 function cactus(x,y,h,col){
  const r=h*.20;stroke([[x,y],[x,y+h]],r,col,.060);
  stroke([[x-r/w*.12,y+h*.36],[x-r/w*.85,y+h*.36],[x-r/w*.85,y+h*.71]],r*.52,col,.060);
  stroke([[x+r/w*.12,y+h*.56],[x+r/w*.83,y+h*.56],[x+r/w*.83,y+h*.87]],r*.46,col,.060);
  const opposite=col===white?ink:white;
  for(let i=0;i<7;i++){const yy=y+h*(.12+i*.12),side=i%2?1:-1;stroke([[x,yy],[x+side*r*.22/w,yy+.035]],.012,opposite,.065);}
 }
 for(const [x,y,h] of [[.09,.12,.72],[.19,.12,1.04],[.32,.08,1.18],[.40,.09,.72],[.49,.08,.52],[.82,.08,1.58],[.93,.08,.87]]){
  const col=x>.77?white:ink;cactus(x,y,h+.04,col);
 }
 // Small angular marks retain the graphic rhythm without inventing a legible signature.
 for(const [x,y,k] of [[.81,2.34,1],[.90,2.72,.72],[.92,1.97,.7]])stroke([[x,y],[x-.035*k,y+.18*k],[x+.008*k,y+.13*k],[x+.046*k,y+.27*k],[x+.033*k,y+.04*k],[x+.083*k,y-.09*k],[x+.021*k,y-.04*k],[x-.012*k,y-.23*k],[x,y]],.027,x>.8&&y<2?white:ink);
}
function terrace(g,e){
 const p=e.pts,w=Math.hypot(p[3][0]-p[0][0],p[3][1]-p[0][1]),d=Math.hypot(p[1][0]-p[0][0],p[1][1]-p[0][1]);
 const t=frame(g,p[0][0],p[0][1],Math.atan2(p[3][1]-p[0][1],p[3][0]-p[0][0])),eave=2.98,ridge=4.92,white=[.85,.86,.80],roof=[.27,.25,.21];
 t.box(w/2,.03,-d/2,w,eave-.03,d,white,1);
 t.tri([0,eave,.002],[w,eave,.002],[w/2,ridge,.002],white,1);t.tri([w,eave,-d-.002],[0,eave,-d-.002],[w/2,ridge,-d-.002],white,1);
 for(const side of [0,1]){
  const edge=side?w+.22:-.22;t.q([edge,eave,-d-.22],[edge,eave,.22],[w/2,ridge,.22],[w/2,ridge,-d-.22],roof,14);
 }
 for(const v of [.19,-d-.19])for(const side of [0,1])t.beam([side?w+.19:-.19,eave,v],[w/2,ridge+.035,v],.065,[.39,.32,.24],12,4);
 for(let i=0;i<=30;i++){
  const u=i*w/30,y=eave+(1-Math.abs(u-w/2)/(w/2))*(ridge-eave)-.12;
  t.box(u,y,-.01,.11,.13,.11,[.57,.48,.34],12);t.oval(u,y-.09,.065,.025,.033,.025,[.91,.84,.64],7);
 }
 for(const u of [.03,w-.03])t.box(u,.03,-.025,.10,eave,.10,[.20,.22,.18],12);
 mural(t,w);
 // Only the shallow arched service hatch visible in the supplied image is added.
 t.box(w*.13,.04,.12,.71,1.06,.025,[.27,.25,.15],12);
 t.tri([w*.13-.355,1.10,.137],[w*.13+.355,1.10,.137],[w*.13,1.31,.137],[.27,.25,.15],12);
 for(const [x,z] of umbrellas)umbrella(g,x,z);
 for(const p of planters.concat(facadePlanters))planter(g,...p);for(const p of pots)pot(g,...p);
}
const glyphs={'Т':[[0,1,1,1],[.5,1,.5,0]],'И':[[0,0,0,1],[0,0,1,1],[1,1,1,0]],'Р':[[0,0,0,1],[0,1,1,1],[1,1,1,.5],[1,.5,0,.5]],'П':[[0,0,0,1],[0,1,1,1],[1,1,1,0]],'О':[[0,0,0,1],[0,1,1,1],[1,1,1,0],[1,0,0,0]],'К':[[0,0,0,1],[0,.5,1,1],[0,.5,1,0]],'Н':[[0,0,0,1],[1,0,1,1],[0,.5,1,.5]]};
function letters(t,word,y,v,h,bulbs=false){const step=h*.84,left=-(word.length-1)*step/2-h*.29;for(let i=0;i<word.length;i++)for(const [a,b,c,d] of glyphs[word[i]]||[]){const u=left+i*step;t.beam([u+a*h*.58,y+b*h,v],[u+c*h*.58,y+d*h,v],h*.055,bulbs?C.red:C.white,7,4);if(bulbs){const n=Math.ceil(Math.hypot((a-c)*.58,b-d)*h/.12);for(let k=0;k<=n;k++){const f=k/n;const bu=u+(a+(c-a)*f)*h*.58,by=y+(b+(d-b)*f)*h;for(let j=0;j<8;j++){const a=j*Math.PI/4,b=(j+1)*Math.PI/4;t.tri([bu,by,v+.06],[bu+Math.cos(a)*.035,by+Math.sin(a)*.035,v+.06],[bu+Math.cos(b)*.035,by+Math.sin(b)*.035,v+.06],[1,.90,.56]);}}}}}
function target(t,u,y,v,r){for(let ring=0;ring<5;ring++){const rr=r*(1-ring*.20),next=Math.max(0,rr-r*.20),col=ring%2?C.white:C.red;for(let i=0;i<24;i++){const a=i*Math.PI/12,b=(i+1)*Math.PI/12,at=(a,r)=>[u+Math.cos(a)*r,y+Math.sin(a)*r,v+ring*.002];t.q(at(a,rr),at(b,rr),at(b,next),at(a,next),col,7);}}}
function shootingGallery(g){const t=frame(g,gallery.x,gallery.z,Math.PI/2),w=gallery.w,d=gallery.d;
 t.box(0,.02,-d/2,w,2.7,.16,C.wood,12);for(const u of [-w/2,w/2])t.box(u,.02,0,.15,2.7,d,C.wood,12);
 t.box(0,.03,d/2,w,.90,.15,C.wood,12);t.box(0,.92,d/2,w+.1,.12,.65,[.30,.22,.14],12);t.box(0,2.45,d/2,w+.3,.76,.22,C.wood,12);t.box(0,3.21,0,w+.45,.16,d+.55,[.23,.21,.18],14);
 for(const u of [-2.87,2.87])t.box(u,.96,d/2,.13,1.50,.13,C.wood,12);
 t.box(0,.99,-1.77,5.70,1.40,.045,[.08,.11,.10]);for(let i=0;i<6;i++){const u=-2.25+i*.90;t.oval(u,1.4+(i%2)*.35,-1.71,.17,.17,.06,[.74,.70,.48],7);t.beam([u,.98,-1.71],[u,1.4+(i%2)*.35,-1.71],.02,C.dark);}
 letters(t,'ТИР',2.57,2.03,.49,true);
 // The large painted target is on the south return, readable from the junction.
 t.box(3.09,.13,0,.04,2.25,3.70,[.27,.40,.39],1);const side=frame(g,54.3,-259.62,0);target(side,0,1.28,0,.97);
 // Side-facing mural uses the same opaque vector rings as the facade targets.
 const front=frame(g,52.30,-262.8,Math.PI/2);target(front,0,.46,.014,.31);
}
function railing(t,a,b,height=.82){const len=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.ceil(len/.60);for(let i=0;i<=n;i++){const f=i/n,u=a[0]+(b[0]-a[0])*f,v=a[1]+(b[1]-a[1])*f;t.beam([u,.12,v],[u,height,v],.022,C.blue,2,5);}for(const y of [.25,height])t.beam([a[0],y,a[1]],[b[0],y,b[1]],.035,C.blue,2,6);}
function spherePod(t,u,v,col){t.box(u,.16,v,.92,.32,.92,col);t.oval(u,.55,v,.55,.30,.55,[.66,.72,.70],3);t.oval(u,1.14,v,.66,.68,.66,col,3);
 for(let k=0;k<3;k++)for(let i=0;i<16;i++){const a=i*Math.PI/8,b=(i+1)*Math.PI/8,phi=k*Math.PI/3,p=a=>[u+Math.cos(a)*.67*Math.cos(phi),1.14+Math.sin(a)*.69,v+Math.cos(a)*.67*Math.sin(phi)];t.beam(p(a),p(b),.018,C.white,2,4);}t.box(u,.79,v+.66,.32,.24,.05,[.15,.20,.22]);}
function playground(g){const t=frame(g,play.x,play.z,Math.PI/2),w=play.w,d=play.d;
 t.box(0,.03,0,w,.15,d,[.28,.34,.37],1);t.box(0,.18,-1.4,w,2.28,.14,[.23,.29,.46]);
 for(const u of [-4.4,0,4.4]){t.box(u,.18,-1.35,.12,2.34,.12,C.red);t.box(u,.18,2.8,.12,2.34,.12,C.blue);}
 for(let i=0;i<6;i++){const u=-3.75+i*1.5;t.box(u,2.52,.68,1.5,.15,4.9,i%2?C.yellow:C.red);t.box(u,2.17,-1.30,.65,.30,.07,i%2?C.blue:C.red);}
 // Open blue railings leave a gate facing the main avenue.
 railing(t,[-4.5,-3.1],[4.5,-3.1]);railing(t,[-4.5,-3.1],[-4.5,3.1]);railing(t,[4.5,-3.1],[4.5,3.1]);railing(t,[-4.5,3.1],[-.75,3.1]);railing(t,[.75,3.1],[4.5,3.1]);
 for(const u of [-2.8,2.8])spherePod(t,u,1.16,u<0?[.60,.43,.68]:[.26,.62,.64]);
 for(const side of [-1,1]){t.box(side*.80,.02,3.52,.08,.70,.96,C.blue,2);t.beam([side*.80,.70,3.05],[side*.80,.59,4.02],.033,C.blue,2);}
 t.box(0,.02,3.82,1.48,.08,.55,[.48,.49,.43],1);t.box(0,.10,3.39,1.48,.08,.40,[.48,.49,.43],1);
 const counter=frame(g,56.6,-224.5,Math.PI/2);counter.box(0,.05,0,1.7,.98,1.0,C.white,1);counter.box(0,1.03,0,1.8,.08,1.1,C.blue);counter.box(0,.39,.52,.90,.30,.035,C.dark);
 const pop=frame(g,58.6,-219.5,Math.PI/2);pop.box(0,.04,0,2.6,2.5,1.7,C.dark,12);pop.box(0,1.07,.87,2.15,1.03,.05,[.25,.30,.27],3);pop.box(0,1.02,.98,2.40,.10,.34,C.white);pop.box(0,2.12,.87,2.7,.48,.10,C.dark);pop.box(0,2.55,0,2.9,.15,2.0,C.red);letters(pop,'ПОПКОРН',2.25,.94,.22);
}
function rockWall(g,a,b){const length=Math.hypot(b[0]-a[0],b[1]-a[1]),t=frame(g,a[0],a[1],Math.atan2(b[1]-a[1],b[0]-a[0]));t.box(length/2,.02,0,length,1.87,.60,[.31,.33,.29],1);
 for(let row=0;row<5;row++)for(let u=-.30+(row%2)*.35;u<length;u+=.73){const l=Math.max(.02,u),r=Math.min(length-.02,u+.68);if(r<=l)continue;const y=.08+row*.37,top=y+.29+.07*Math.sin(u*9+row),shade=.82+.22*(.5+.5*Math.sin(u*17+row*9)),col=[.57,.57,.50].map(v=>v*shade);for(const side of [-1,1]){const v=side*.335;const points=[[l+.06,y+.04,v],[r-.04,y,v],[r,top-.07,v+side*.04],[(l+r)/2+.08,top+.04,v+side*.06],[l,top-.025,v+side*.03]];for(let k=1;k<points.length-1;k++)t.tri(points[0],points[k],points[k+1],col,1);}if(row===4)t.box((l+r)/2,1.88,0,r-l,.16+Math.sin(u*13)*.06,.69,col,1);}
}
function junction(g){const t=frame(g);for(let i=1;i<wall.length;i++)rockWall(g,wall[i-1],wall[i]);
 // A low weathered shed is seen above the stone wall; no invented entrance on the path.
 t.box(26,.02,-224,18,2.9,4.5,[.31,.34,.29],12);t.q([16.8,2.94,-226.5],[35.2,2.94,-226.5],[35.2,4.05,-224],[16.8,4.05,-224],[.31,.31,.27],14);t.q([16.8,4.05,-224],[35.2,4.05,-224],[35.2,2.94,-221.5],[16.8,2.94,-221.5],[.25,.28,.25],14);
 for(const x of [17,35]){t.tri([x,2.9,-226.25],[x,4.05,-224],[x,2.9,-221.75],[.30,.33,.29],12);}
 for(let i=0;i<hedges.length;i++){const [x,z]=hedges[i];t.oval(x,1.1,z,.88,1.10,.72,i%2?C.leaf:[.14,.30,.15]);t.oval(x-.11,1.61,z,.58,.53,.57,C.leaf);}
 // Low curbs follow the outside path edges, never crossing the intersection.
 for(const [path,half] of [[westPath,1.82],[eastPath,alleyHalfWidth+.07]])for(let i=2;i<path.length;i++){const a=path[i-1],b=path[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);for(const sign of [-1,1]){const nx=-dz/len*half*sign,nz=dx/len*half*sign;t.beam([a[0]+nx,.10,a[1]+nz],[b[0]+nx,.10,b[1]+nz],.075,[.64,.64,.56],1,4);}}
}
function rect(x,z,cx,cz,w,d){return Math.abs(x-cx)<w/2&&Math.abs(z-cz)<d/2;}
function solid(x,z){
 if(rect(x,z,gallery.x,gallery.z,gallery.d+.12,gallery.w+.12)||rect(x,z,26,-224,18.2,4.7)||distance(wall,x,z)<.43)return true;
 if(planters.concat(facadePlanters).some(p=>{const a=p[4]||0,c=Math.cos(a),s=Math.sin(a),dx=x-p[0],dz=z-p[1];return Math.abs(c*dx+s*dz)<p[2]/2+.06&&Math.abs(-s*dx+c*dz)<p[3]/2+.08;})||pots.some(p=>Math.hypot(x-p[0],z-p[1])<.42)||umbrellas.some(p=>rect(x,z,p[0],p[1],1.95,2.4)))return true;
 if(hedges.some(p=>Math.hypot((x-p[0])/.96,(z-p[1])/.80)<1))return true;
 const u=z-play.z,v=play.x-x;
 if(Math.abs(u)<4.65&&Math.abs(v)<3.28&&(Math.abs(u)>4.32||v<-2.9||v>2.9&&Math.abs(u)>.88||v<-1.20&&v>-1.60))return true;
 if([-2.8,2.8].some(a=>Math.hypot(u-a,v-1.16)<.67)||rect(x,z,56.6,-224.5,1.2,1.9)||rect(x,z,58.6,-219.5,1.9,2.8))return true;
 return false;
}
function clearsTree(x,z){return x>-2&&x<121&&z>-279&&z<-210&&((inside(terraceArea,x,z)||rect(x,z,67,-261,34,29))||distance(westPath,x,z)<2.6||distance(eastPath,x,z)<3.0||distance(memorialApproach,x,z)<1.8||distance(avenue,x,z)<4.9||rect(x,z,play.x,play.z,9,12)||rect(x,z,26,-231.5,29,20)||rect(x,z,58.6,-219.5,4,4));}
function applyGround(cats,park){const retired=[park.rides[45].pts,park.rides[46].pts],oldPavilion=park.buildings[68].pts,pavilion=pavilionFootprint(oldPavilion);
 for(let iz=Math.max(0,Math.floor((-279-park.z0)/park.mpp));iz<=Math.min(park.h-1,Math.ceil((-187-park.z0)/park.mpp));iz++)for(let ix=Math.max(0,Math.floor((-2-park.x0)/park.mpp));ix<=Math.min(park.w-1,Math.ceil((120-park.x0)/park.mpp));ix++){
  const index=iz*park.w+ix,x=park.x0+(ix+.5)*park.mpp,z=park.z0+(iz+.5)*park.mpp,old=cats[index]&31;
  if(old===12&&retired.some(p=>inside(p,x,z)))cats[index]=65;
  if(inside(oldPavilion,x,z))cats[index]=65;
  if(x>54&&distance(retiredEastPath,x,z)<3.0&&![4,5,12,13].includes(old))cats[index]=65;
  if(inside(pavilion,x,z))cats[index]=69;
  if(inside(terraceArea,x,z)&&!inside(pavilion,x,z)&&old!==5)cats[index]=66;
  if(rect(x,z,play.x,play.z,6.5,9.3))cats[index]=66;
  if(distance(westPath,x,z)<1.7||distance(eastPath,x,z)<alleyHalfWidth)cats[index]=67;
  if(distance(memorialApproach,x,z)<1.35&&distance(eastPath,x,z)>alleyHalfWidth&&![4,5].includes(old))cats[index]=66;
  if(z>-258&&z<-211&&distance(avenue,x,z)<4.5&&![4,5,12,13].includes(cats[index]&31))cats[index]=67;
  if(solid(x,z))cats[index]=77;
 }
}
const api={avenue,westPath,eastPath,alleyHalfWidth,retiredEastPath,memorialApproach,terraceArea,pavilionOffset,pavilionFootprint,pavilionFront,facadePlanters,extraTrees,gallery,play,wall,trees,umbrellas,planters,pots,hedges,inside,distance,solid,clearsTree,applyGround,terrace,shootingGallery,playground,junction};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkAvenueJunction=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-safari-avenue.js ===
// Five panorama views of the food stalls and Safari entrance farther down the avenue.
(function(root){
'use strict';
const J=typeof module!=='undefined'&&module.exports?require('./park-avenue-junction.js'):root.ParkAvenueJunction;
const C={dark:[.12,.15,.14],wood:[.45,.27,.15],white:[.90,.88,.80],green:[.16,.31,.20],blue:[.12,.24,.43],stone:[.56,.54,.48],red:[.73,.18,.13],yellow:[.92,.65,.20]};
const avenue=[[54,-215],[59,-193.5],[64.5,-165],[67,-152]];
const approach=[[53.9,-197.5],[44,-194.5],[35.5,-192.2],[32,-193.5]];
const gate={x:35.5,z:-192.2,width:4.8,clearance:3.1};
const hotdog={x:65.7,z:-203.2,w:3.8,d:2.6},meal={x:67.4,z:-197.9,w:5.0,d:2.8};
const fresh={x:77.1,z:-192.3,w:3.8,d:2.7},coffee={x:75.8,z:-180.3,w:3.6,d:3.0};
const gurman={x:68.5,z:-182.7,w:5.6,d:3.6},picnic={x:77.4,z:-168.5,w:3.6,d:2.6};
const forecourt=[[63.6,-195],[81.8,-195],[82.6,-180],[71.5,-176.6],[65.4,-178.5],[64.8,-185.8]];
const rearWalk=[[79.7,-189.6],[83.0,-189.6],[84,-180],[80,-173],[77,-169]];
const courtFence=[[0,-161.52],[39.05,-168.54],[43.3,-145.2],[50.54,-105.5]];
const courtGate={x:41.46,z:-155.3,width:2.8};
const shade={x:65,z:-211.8,w:6.8,d:4.4};
const ticket={x:33.0,z:-199.6,w:4.9,d:3.7};
const wall=[[41,-234],[34.1,-216],[35.6,-203]];
const southWall=[[36,-188.6],[37.5,-182.5]];
const fenceAxis=[[32.94,-226.82],[36.46,-193.21],[39.05,-168.54]];
const bench=[52.2,-188.5],bin=[52.4,-186.7],trees=[[43.3,-204.9,18,5.8],[47.3,-180.5,19,6],[83.6,-199,19,6]];
const innerHedge=[[26.5,-195],[26.5,-192],[26.5,-189],[26.5,-186]];
const pots=[[71.2,-195.0],[81.8,-182.2],[74.0,-166.2]],covered=[[56.9,-178.5],[57.25,-176.8]];
const coveredArea=[[56.05,-179.6],[57.7,-179.7],[58.05,-177.5],[57.8,-175.7],[56.4,-175.7],[56,-177.3]];
function onCourtGate(x,z){return Math.abs(z-courtGate.z)<courtGate.width/2&&Math.abs(x-courtGate.x)<.9;}
function fenceRuns(){const out=[];for(let i=1;i<courtFence.length;i++){
 const a=courtFence[i-1],b=courtFence[i],lo=courtGate.z-courtGate.width/2,hi=courtGate.z+courtGate.width/2;
 if(a[1]<lo&&b[1]>hi){const at=z=>[a[0]+(b[0]-a[0])*(z-a[1])/(b[1]-a[1]),z];out.push([a,at(lo)],[at(hi),b]);}else out.push([a,b]);
}return out;}
function frame(g,x=0,z=0,a=0){const c=Math.cos(a),s=Math.sin(a),at=(u,y,v)=>[x+c*u-s*v,y,z+s*u+c*v];
 const q=(a,b,c,d,col,mat=7)=>g.quad(at(...a),at(...b),at(...c),at(...d),col,mat);
 function box(u,y,v,w,h,d,col,mat=7){const p=[[u-w/2,y,v-d/2],[u+w/2,y,v-d/2],[u+w/2,y,v+d/2],[u-w/2,y,v+d/2]];for(let i=0;i<4;i++){const a=p[i],b=p[(i+1)%4];q(a,b,[b[0],y+h,b[2]],[a[0],y+h,a[2]],col,mat);}q([u-w/2,y+h,v-d/2],[u-w/2,y+h,v+d/2],[u+w/2,y+h,v+d/2],[u+w/2,y+h,v-d/2],col,mat);}
 function oval(u,y,v,rx,ry,rz,col,mat=7){const p=(i,j)=>{const a=i*Math.PI/4,b=-Math.PI/2+j*Math.PI/3;return [u+Math.cos(a)*Math.cos(b)*rx,y+Math.sin(b)*ry,v+Math.sin(a)*Math.cos(b)*rz];};for(let j=0;j<3;j++)for(let i=0;i<8;i++)q(p(i,j),p(i+1,j),p(i+1,j+1),p(i,j+1),col,mat);}
 return {at,q,box,oval,tri:(a,b,c,col,mat=7)=>g.tri(at(...a),at(...b),at(...c),col,mat),beam:(a,b,r,col=C.dark,mat=7,n=6)=>g.beam(at(...a),at(...b),r,col,mat,n)};
}
// Stroke lettering stays solid and follows the same lighting as the other landmarks.
const glyphs={
 'З':[[0,1,.8,1],[.8,1,1,.8],[1,.8,.8,.55],[.8,.55,.3,.55],[.8,.55,1,.3],[1,.3,.8,0],[.8,0,0,0]],'Ь':[[0,1,0,0],[0,0,.8,0],[.8,0,1,.2],[1,.2,1,.4],[1,.4,.8,.55],[.8,.55,0,.55]],
 'А':[[0,0,.5,1],[.5,1,1,0],[.2,.4,.8,.4]],'Б':[[0,0,0,1],[0,1,1,1],[0,.55,.8,.55],[.8,.55,1,.4],[1,.4,1,.15],[1,.15,.8,0],[.8,0,0,0]],
 'В':[[0,0,0,1],[0,1,.8,1],[.8,1,1,.8],[1,.8,.8,.55],[.8,.55,0,.55],[.8,.55,1,.35],[1,.35,1,.15],[1,.15,.8,0],[.8,0,0,0]],
 'Г':[[0,0,0,1],[0,1,1,1]],'Д':[[.1,.15,.35,1],[.35,1,.9,1],[.9,1,.9,.15],[0,.15,1,.15],[0,.15,0,0],[1,.15,1,0]],
 'Е':[[0,0,0,1],[0,1,1,1],[0,.5,.8,.5],[0,0,1,0]],'И':[[0,0,0,1],[0,0,1,1],[1,1,1,0]],'К':[[0,0,0,1],[0,.5,1,1],[0,.5,1,0]],
 'Н':[[0,0,0,1],[1,0,1,1],[0,.5,1,.5]],'О':[[.2,0,0,.2],[0,.2,0,.8],[0,.8,.2,1],[.2,1,.8,1],[.8,1,1,.8],[1,.8,1,.2],[1,.2,.8,0],[.8,0,.2,0]],
 'П':[[0,0,0,1],[0,1,1,1],[1,1,1,0]],'Р':[[0,0,0,1],[0,1,.8,1],[.8,1,1,.8],[1,.8,1,.65],[1,.65,.8,.5],[.8,.5,0,.5]],
 'С':[[1,.9,.8,1],[.8,1,.2,1],[.2,1,0,.8],[0,.8,0,.2],[0,.2,.2,0],[.2,0,.8,0],[.8,0,1,.1]],'Т':[[0,1,1,1],[.5,1,.5,0]],
 'Ф':[[.5,0,.5,1],[.5,.2,0,.3],[0,.3,0,.8],[0,.8,1,.8],[1,.8,1,.3],[1,.3,.5,.2]],'Х':[[0,0,1,1],[0,1,1,0]],
 'Ъ':[[0,1,.35,1],[.35,1,.35,0],[.35,.5,.85,.5],[.85,.5,1,.35],[1,.35,1,.15],[1,.15,.85,0],[.85,0,.35,0]],
 'Я':[[1,0,1,1],[1,1,.2,1],[.2,1,0,.8],[0,.8,0,.65],[0,.65,.2,.5],[.2,.5,1,.5],[.7,.5,0,0]],
 'У':[[0,1,.5,.5],[1,1,.5,.5],[.5,.5,.15,0]],'М':[[0,0,0,1],[0,1,.5,.4],[.5,.4,1,1],[1,1,1,0]],
 'Ш':[[0,1,0,0],[0,0,1,0],[.5,0,.5,1],[1,0,1,1]],'•':[[.45,.5,.55,.5]],
 'Л':[[0,0,.35,1],[.35,1,1,1],[1,1,1,0]],'Ы':[[0,1,0,0],[0,0,.55,0],[.55,0,.65,.2],[.65,.2,.55,.5],[.55,.5,0,.5],[1,0,1,1]],
 'Ж':[[.5,0,.5,1],[0,0,.5,.5],[.5,.5,0,1],[1,0,.5,.5],[.5,.5,1,1]],
 '-':[[.1,.5,.9,.5]],'&':[[1,0,0,.8],[0,.8,.2,1],[.2,1,.6,1],[.6,1,.7,.8],[.7,.8,0,.2],[0,.2,.2,0],[.2,0,.6,0],[.6,0,1,.55]]
};
for(const [latin,cyrillic] of [['C','С'],['O','О'],['E','Е'],['A','А'],['R','Р'],['T','Т']])glyphs[latin]=glyphs[cyrillic];glyphs.F=[[0,0,0,1],[0,1,1,1],[0,.5,.8,.5]];glyphs.I=[[.5,0,.5,1],[.2,0,.8,0],[.2,1,.8,1]];
function label(t,word,y,v,width,h=.4,col=C.white){if(!api.signsEnabled)return;h=Math.min(h,width/(word.length*.72));const step=h*.72,left=-(word.length-1)*step/2-h*.27;for(let i=0;i<word.length;i++)for(const [a,b,c,d] of glyphs[word[i]]||[])t.beam([left+i*step+a*h*.54,y+b*h,v],[left+i*step+c*h*.54,y+d*h,v],h*.043,col,7,4);}
function disc(t,u,y,v,r,col,n=12){for(let i=0;i<n;i++){const a=i*Math.PI*2/n,b=(i+1)*Math.PI*2/n;t.tri([u,y,v],[u+Math.cos(a)*r,y+Math.sin(a)*r,v],[u+Math.cos(b)*r,y+Math.sin(b)*r,v],col);}}
function hotdogPicture(t,u,y,v,scale=1){t.oval(u,y,v,.42*scale,.17*scale,.025,[.75,.44,.19]);t.oval(u,y+.015,v+.028,.35*scale,.085*scale,.02,[.65,.21,.12]);for(let i=0;i<5;i++){const x=u-.25*scale+i*.12*scale;t.beam([x,y-.025*scale,v+.055],[x+.065*scale,y+.06*scale,v+.055],.018*scale,C.yellow,7,4);}}
function menu(t,u,y,v,w,h,seed=0){t.box(u,y,v,w,h,.035,[.78,.75,.61]);t.box(u,y+h-.16,v+.025,w,.16,.022,[.52,.17,.12]);for(let j=0;j<3;j++){const yy=y+.18+j*(h-.32)/3;disc(t,u-w*.25,yy+.12,v+.03,.12,C.white);hotdogPicture(t,u-w*.25,yy+.12,v+.04,.25);for(let k=0;k<2;k++)t.box(u+w*.13,yy+.05+k*.09,v+.04,w*.35-(seed+j+k)%3*.025,.016,.015,[.23,.25,.21]);}}
function stallBody(g,s,wood=false){const t=frame(g,s.x,s.z,Math.PI/2),face=s.d/2;
 t.box(0,.03,0,s.w,2.85,s.d,wood?C.wood:[.10,.14,.12],wood?12:2);t.box(0,2.89,0,s.w+.25,.15,s.d+.30,[.14,.16,.15],14);
 t.box(0,1.04,face+.035,s.w-.35,1.10,.065,[.07,.11,.10]);t.box(0,.99,face+.20,s.w-.25,.11,.49,[.31,.28,.21],12);
 t.box(0,2.18,face+.07,s.w+.12,.77,.14,wood?[.19,.17,.14]:[.09,.12,.10],12);
 for(const u of [-s.w/2+.09,s.w/2-.09])t.box(u,.05,face+.08,.10,2.15,.13,wood?[.61,.35,.17]:[.24,.28,.23],12);
 return {t,face:face+.155};
}
function flowerPot(g,x,z){const t=frame(g,x,z);t.box(0,.03,0,.58,.58,.58,C.wood,12);t.oval(0,.91,0,.43,.40,.43,[.23,.40,.19],16);for(let i=0;i<5;i++)t.oval(Math.cos(i*2.4)*.25,1.15,Math.sin(i*2.4)*.25,.10,.07,.10,i%2?C.white:[.75,.42,.48]);}
function burgerPicture(t,u,y,v,s=1){t.oval(u,y+.12*s,v,.39*s,.17*s,.025,[.79,.49,.22]);t.box(u,y-.03*s,v+.03,.75*s,.055*s,.03,[.27,.40,.16]);t.box(u,y-.11*s,v+.035,.70*s,.08*s,.035,[.34,.16,.08]);t.oval(u,y-.20*s,v,.37*s,.08*s,.025,[.77,.42,.16]);}
function courtStalls(g){
 const f=stallBody(g,fresh);label(f.t,'ФРЕШ • ХОТ-ДОГ',2.38,f.face+.015,3.58,.31);menu(f.t,-1.06,1.13,f.face-.04,1.15,.91);hotdogPicture(f.t,.66,.54,f.face-.025,1.15);
 for(let i=0;i<4;i++){f.t.box(-.38+i*.22,1.15,f.face-.02,.10,.39,.10,[.58,.63,.47]);f.t.box(-.38+i*.22,1.54,f.face-.02,.075,.07,.075,C.white);}
 const c=stallBody(g,coffee);disc(c.t,0,.51,c.face,.29,[.77,.78,.69]);label(c.t,'COFFEE',2.39,c.face+.025,2.82,.35);c.t.box(-.25,3.05,-.2,1.15,.57,.85,[.67,.69,.64],2);
 const finalE={beam:(a,b,...args)=>c.t.beam([a[0]+.63,a[1],a[2]],[b[0]+.63,b[1],b[2]],...args)};label(finalE,'E',2.39,c.face+.030,.45,.35,[.72,.14,.12]);
 for(let i=0;i<5;i++)c.t.box(-.65+i*.18,3.17,.235,.04,.24,.025,[.38,.43,.39],2);c.t.box(1.1,3.05,.15,.60,.25,.60,C.red);
 const k=stallBody(g,gurman,true);label(k.t,'ГУРМАН',2.38,k.face+.02,3.30,.46);burgerPicture(k.t,2.08,2.55,k.face+.03,.63);menu(k.t,-1.93,1.13,k.face-.04,1.20,.95,1);
 k.t.box(1.75,.18,k.face-.05,1.05,1.91,.10,[.28,.39,.37],3);for(let i=0;i<3;i++){k.t.box(1.75,.39+i*.48,k.face+.02,.91,.035,.06,[.69,.72,.64]);for(let j=0;j<4;j++)k.t.box(1.43+j*.21,.43+i*.48,k.face+.04,.10,.28,.06,j%2?[.56,.22,.13]:[.27,.46,.37]);}
 k.t.box(.5,3.05,-.15,1.28,.53,.92,[.66,.68,.61],2);for(let i=0;i<5;i++)k.t.box(.06+i*.21,3.17,.32,.05,.23,.03,[.40,.44,.39],2);
 // Horizontal wood boards and upright corner strips match the photograph's warm cabin.
 for(let j=0;j<7;j++)k.t.box(0,.15+j*.12,k.face-.01,5.27,.025,.025,[.30,.20,.12],12);
}
function foodStalls(g){
 const h=stallBody(g,hotdog);label(h.t,'ХОТ-ДОГИ&',2.35,h.face+.015,3.25,.44);menu(h.t,-.38,1.14,h.face-.04,2.6,.88);label(h.t,'COFFEE',.35,h.face-.02,1.05,.23);hotdogPicture(h.t,-1.05,.43,h.face-.02,.73);
 h.t.oval(1.05,.44,h.face-.02,.11,.36,.025,[.79,.50,.25]);for(let i=0;i<4;i++)h.t.beam([.98,.20+i*.13,h.face+.01],[1.12,.28+i*.13,h.face+.01],.016,C.white,7,4);
 const m=stallBody(g,meal,true);label(m.t,'ОСТРОВ ОБЪЕДЕНИЯ',2.36,m.face+.015,4.65,.43);menu(m.t,-1.12,1.13,m.face-.04,1.92,.94);menu(m.t,.45,1.13,m.face-.04,.99,.94,1);
 for(const u of [-2.36,2.36])for(let i=0;i<7;i++)disc(m.t,u,.43+i*.27,m.face+.01,.043,[1,.84,.46],6);
 // The south-facing side menu is visible from the open forecourt.
 const side=frame(g,meal.x,meal.z+meal.w/2+.045);side.box(0,.34,0,2.65,2.29,.05,[.87,.79,.57]);
 burgerPicture(side,-.68,2.12,.04,.76);hotdogPicture(side,.58,1.30,.04,.95);side.box(.60,1.83,.04,.31,.52,.025,[.73,.35,.29]);side.beam([.62,2.29,.07],[.70,2.62,.07],.018,C.white,7,4);
 for(let j=0;j<4;j++)side.box(-.60,.67+j*.14,.04,.85,.026,.02,[.36,.34,.24]);side.box(0,.04,.23,2.70,.28,.47,C.wood,12);
 m.t.box(0,3.05,-.35,2.1,.36,1.1,[.55,.58,.54],2);m.t.beam([0,3.35,-.35],[1.15,3.35,-.35],.23,[.61,.63,.57],2,10);
 api.courtStalls(g);
 api.picnicStall(g);
 const s=frame(g,shade.x,shade.z,Math.PI/2);s.box(0,2.40,0,shade.w+.3,.10,shade.d+.4,[.28,.36,.21],17);
 for(const u of [-shade.w/2,shade.w/2])for(const v of [-shade.d/2,shade.d/2])s.beam([u,.04,v],[u,2.47,v],.035,[.47,.52,.43],2,6);
 s.box(0,.05,-1.9,shade.w,2.20,.08,C.blue,17);for(const u of [-2.25,2.25])s.box(u,.05,1.7,2.15,2.15,.055,[.10,.18,.32],17);for(let i=0;i<12;i++)s.box(-3+i*.53,.06,1.74,.025,2.10,.025,[.15,.22,.35],17);
 for(const p of pots)flowerPot(g,...p);
}
function picnicStall(g){const p=stallBody(g,picnic,true),t=p.t,v=p.face;
 t.box(0,.08,v-.025,3.39,.91,.07,[.72,.48,.17],12);
 for(let i=0;i<5;i++)disc(t,-1.28+i*.64,.42+(i%2)*.17,v+.018,.055,[.50,.31,.12],8);
 t.box(0,1.04,v-.035,3.23,1.07,.04,[.13,.22,.21],3);
 for(const u of [-1.54,-.52,.52,1.54])t.box(u,1.02,v+.01,.055,1.11,.065,[.26,.20,.14],12);
 t.box(0,2.13,v+.10,3.65,.10,.40,[.36,.18,.11],14);
 t.box(0,2.93,v-.05,1.65,.46,.08,[.89,.87,.77],7);label(t,'ПИКНИК',3.02,v+.003,1.53,.24,[.29,.24,.31]);
 t.oval(0,3.48,v-.04,.24,.24,.04,[.87,.84,.76],7);t.oval(0,3.52,v+.01,.15,.15,.035,[.57,.39,.29],7);
 t.beam([-.23,3.30,v+.015],[.23,3.30,v+.015],.055,[.48,.28,.29],7,6);
}
function boulder(t,u,y,v,rx,ry,rz,seed){const n=7,point=(i,j)=>{const a=i*Math.PI*2/n,level=[-.78,0,.78][j],r=j===1?1:.57,noise=1+.10*Math.sin(i*13+seed*7+j);return [u+Math.cos(a)*rx*r*noise,y+level*ry,v+Math.sin(a)*rz*r*noise];};for(let j=0;j<2;j++)for(let i=0;i<n;i++){const shade=.83+.16*(.5+.5*Math.sin(seed*7+i*2+j)),col=C.stone.map(v=>v*shade);t.q(point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1),col,1);}for(let i=1;i<n-1;i++){t.tri(point(0,2),point(i,2),point(i+1,2),[.64,.61,.53],1);t.tri(point(0,0),point(i+1,0),point(i,0),C.stone,1);}}
function rockSection(g,a,b){const len=Math.hypot(b[0]-a[0],b[1]-a[1]),t=frame(g,...a,Math.atan2(b[1]-a[1],b[0]-a[0]));t.box(len/2,.03,0,len,2.05,.68,[.25,.29,.24],1);
 for(let row=0;row<4;row++)for(let i=0,u=.35-(row%2)*.40;u<len;u+=.89,i++){const left=Math.max(.01,u-.40),right=Math.min(len-.01,u+.42);if(right<=left)continue;const y=.07+row*.49,top=y+.42+.055*Math.sin(i*7+row*3),color=[.56,.53,.46].map(v=>v*(.84+.20*(.5+.5*Math.sin(i*17+row))));
  for(const sign of [-1,1]){const v=sign*.37,p=[[left,y+.09,v],[right-.08,y,v],[right,top-.09,v+sign*.07],[(left+right)/2+.10,top,v+sign*.10],[left+.04,top-.06,v+sign*.03]];for(let k=1;k<p.length-1;k++)t.tri(p[0],p[k],p[k+1],color,1);}
 }
}
function safariGate(g){const t=frame(g,gate.x,gate.z,-Math.PI/2);
 for(let i=1;i<wall.length;i++)rockSection(g,wall[i-1],wall[i]);rockSection(g,...southWall);
 // Faceted boulders reproduce the irregular shaded portal without guessing an animal species.
 for(const side of [-1,1]){t.box(side*3.10,.02,0,1.35,3.15,1.8,[.28,.30,.25],1);for(let j=0;j<5;j++)for(let k=0;k<2;k++)boulder(t,side*(2.86+k*.48),.34+j*.57,.52-k*.70,.52,.40,.69,j*4+k+side*12);}
 for(let i=0;i<9;i++){const u=-3.3+i*.82;boulder(t,u,3.53+.20*Math.cos(u*.80),.16,.68,.50,.98,30+i);}
 for(let i=0;i<6;i++)boulder(t,-2.7+i*1.05,4.00+.20*Math.sin(i*2.1),-.36,.65,.34,.80,60+i);
 const o=frame(g,ticket.x,ticket.z,-Math.PI/2);o.box(0,.03,0,ticket.w,2.77,ticket.d,[.39,.40,.33],1);o.box(0,2.82,0,ticket.w+.35,.14,ticket.d+.45,[.40,.46,.46],14);
 o.box(0,1.00,1.88,2.35,1.05,.06,[.09,.14,.12]);o.box(0,.93,2.02,2.58,.10,.45,[.68,.67,.54]);for(const u of [-1.24,1.24])o.box(u,.95,1.93,.07,1.21,.12,C.wood,12);o.box(0,2.12,1.93,2.55,.07,.12,C.wood,12);label(o,'КАССА',2.35,1.94,2.5,.25);
 rockSection(g,[35.6,-197.1],[35.6,-195.5]);
 // A low pitched roof continues the enclosure silhouette behind its street wall.
 const foliage=frame(g);for(let i=0;i<innerHedge.length;i++){const [x,z]=innerHedge[i];foliage.box(x,.02,z,2.0,2.30,3.0,i%2?[.10,.23,.13]:[.13,.28,.14],16);foliage.oval(x,2.33,z,1.10,.91,1.65,[.12,.26,.14],16);}
 const r=frame(g,30.5,-211.5);r.box(0,.03,0,5.2,2.50,17,[.32,.35,.30],12);r.q([-2.9,2.55,-8.8],[0,3.30,-8.8],[0,3.30,8.8],[-2.9,2.55,8.8],[.33,.38,.38],14);r.q([0,3.30,-8.8],[2.9,2.55,-8.8],[2.9,2.55,8.8],[0,3.30,8.8],[.26,.31,.30],14);
}
function avenueDetails(g){const t=frame(g),b=frame(g,...bench,Math.PI/2);for(let i=0;i<4;i++){b.box(0,.45,-.18+i*.12,2.05,.07,.10,C.wood,12);b.box(0,.65+i*.12,.25,2.05,.08,.06,C.wood,12);}for(const u of [-.78,.78]){b.beam([u,.03,-.15],[u,.47,-.15],.045);b.beam([u,.03,.22],[u,1.08,.28],.045);b.beam([u,.75,-.15],[u,.75,.25],.036);}
 api.sportsFence(g);
 const r=frame(g,...bin);r.box(0,.06,0,.44,.76,.44,[.23,.25,.20],2);r.box(0,.83,0,.49,.06,.49,C.dark,2);for(const x of [-.25,.25])r.box(x,.02,0,.035,.86,.04,C.dark,2);
 // Flush dark stone bands border the pale entry paving; none block the doorway.
 for(let i=1;i<approach.length-1;i++){const a=approach[i-1],b=approach[i],angle=Math.atan2(b[1]-a[1],b[0]-a[0]),len=Math.hypot(b[0]-a[0],b[1]-a[1]),f=frame(g,...a,angle);for(const side of [-1,1])f.box(len/2,.018,side*2.66,len,.022,.28,[.47,.48,.46],1);if(i===1)f.box(0,.018,0,.28,.022,5.60,[.47,.48,.46],1);}
 t.beam([61.8,.02,-207.0],[61.8,6.9,-207.0],.065,[.47,.50,.46],2,8);t.beam([61.8,6.87,-207.0],[61.0,7.11,-207.0],.04,[.47,.50,.46],2);t.box(60.9,7.05,-207.0,.50,.10,.20,[.75,.75,.65],2);
 api.coveredObjects(g);
}
function coveredObjects(g){const t=frame(g),rows=[[-179.65,.40,.80],[-179.25,.75,1.05],[-178.5,.85,.88],[-177.7,.83,.83],[-176.8,.72,.95],[-175.8,.42,.56]];
 const ring=([z,w,h])=>[[-w,.04],[-w*.90,h*.55],[-w*.45,h*.93],[.15,h],[w*.80,h*.65],[w,.04]].map(([x,y])=>[56.95+x,y,z]);
 const rings=rows.map(ring);for(let i=1;i<rings.length;i++)for(let j=0;j<5;j++)t.q(rings[i-1][j],rings[i][j],rings[i][j+1],rings[i-1][j+1],j%2?[.08,.46,.49]:[.10,.50,.52],17);
 for(const r of [rings[0],rings.at(-1)])for(let i=1;i<r.length-1;i++)t.tri(r[0],r[i],r[i+1],[.07,.42,.46],17);
 for(let i=1;i<rings.length;i++)t.beam(rings[i-1][2],rings[i][2],.004,[.16,.57,.58],17,3);
}
function sportsFence(g){const col=[.16,.36,.46],t=frame(g);for(const [a,b] of fenceRuns()){const len=Math.hypot(b[0]-a[0],b[1]-a[1]),f=frame(g,...a,Math.atan2(b[1]-a[1],b[0]-a[0])),n=Math.ceil(len/3.0);
 for(let j=0;j<=n;j++){const u=len*j/n;f.beam([u,.02,0],[u,2.42,0],.043,col,2,6);}
 for(const y of [.10,1.22,2.37])f.beam([0,y,0],[len,y,0],.018,col,2,4);
 for(let j=0;j<Math.ceil(len/.82);j++){const u=j*.82,w=Math.min(.82,len-u);for(let k=0;k<4;k++){const y=.12+k*.55;f.beam([u,y,0],[u+w,y+.52,0],.006,[.32,.49,.51],2,3);f.beam([u,y+.52,0],[u+w,y,0],.006,[.32,.49,.51],2,3);}}
}}
function rect(x,z,p,w,d){return Math.abs(x-p[0])<w/2&&Math.abs(z-p[1])<d/2;}
function replacesFence(x,z){return z>-234&&z<-182&&J.distance(fenceAxis,x,z)<.80||J.distance(courtFence,x,z)<.45;}
function solid(x,z){
 if([hotdog,meal,fresh,coffee,gurman,picnic].some(s=>rect(x,z,[s.x,s.z],s.d+.15,s.w+.15))||rect(x,z,[ticket.x,ticket.z],ticket.d+.15,ticket.w+.15)||J.distance(courtFence,x,z)<.16&&!onCourtGate(x,z))return true;
 if(innerHedge.some(p=>rect(x,z,p,2.20,3.2)))return true;
 if(J.distance(wall,x,z)<.44||J.distance(southWall,x,z)<.44||rect(x,z,[30.5,-211.5],5.3,17.2))return true;
 if(Math.abs(x-gate.x)<1.18&&Math.abs(z-gate.z)>2.45&&Math.abs(z-gate.z)<3.9||rect(x,z,[35.6,-196.3],.8,1.6))return true;
 if(rect(x,z,bench,.80,2.20)||rect(x,z,bin,.64,.64)||pots.some(p=>rect(x,z,p,.72,.72))||J.inside(coveredArea,x,z)||Math.hypot(x-61.8,z+207.0)<.23)return true;
 const u=z-shade.z,v=shade.x-x;if(Math.abs(u)<shade.w/2+.1&&Math.abs(v)<shade.d/2+.1&&(v<-1.75||v>1.55&&Math.abs(u)>.95||Math.abs(u)>shade.w/2-.15))return true;
 return false;
}
function clearsTree(x,z){return x>26&&x<87&&z>-236&&z<-145&&(J.distance(avenue,x,z)<6.3||J.distance(approach,x,z)<4.2||J.distance(wall,x,z)<2.0||J.distance(courtFence,x,z)<.8||J.distance(rearWalk,x,z)<2.1||J.inside(forecourt,x,z)||rect(x,z,[36,-202],14,28)||rect(x,z,[67,-198],15,48));}
function applyGround(cats,park){const oldBuilding=park.buildings[115].pts,oldTicket=park.buildings[128].pts,oldPlay=park.rides[45].pts,oldPlayRing=oldPlay.concat([oldPlay[0]]);
 for(let iz=Math.max(0,Math.floor((-236-park.z0)/park.mpp));iz<=Math.min(park.h-1,Math.ceil((-145-park.z0)/park.mpp));iz++)for(let ix=Math.max(0,Math.floor((-1-park.x0)/park.mpp));ix<=Math.min(park.w-1,Math.ceil((87-park.x0)/park.mpp));ix++){
  const index=iz*park.w+ix,x=park.x0+(ix+.5)*park.mpp,z=park.z0+(iz+.5)*park.mpp,old=cats[index]&31;
  if(old===4)continue;
  // The raster outline extends outside its retired polygon by one or two cells.
  // Clear those remaining ride cells across the full width of the new forecourt.
  if(old===12&&x>61&&x<85&&z>-199&&z<-176&&J.distance(oldPlayRing,x,z)<.85)cats[index]=65;
  if(old===5&&(J.inside(oldBuilding,x,z)||J.inside(oldTicket,x,z)))cats[index]=66;
  if(old===13&&z<-182&&replacesFence(x,z)&&!J.solid(x,z))cats[index]=65;
  if(z>-217&&z<-152&&J.distance(avenue,x,z)<4.5&&![5,12,13].includes(cats[index]&31))cats[index]=67;
  if(J.distance(approach,x,z)<2.62&&x<54.2&&!J.solid(x,z))cats[index]=66;
  if(rect(x,z,[65.4,-197],7.6,30.0)&&x>61.8&&!J.solid(x,z)&&![5,12,13].includes(cats[index]&31))cats[index]=66;
  if((J.inside(forecourt,x,z)||J.distance(rearWalk,x,z)<1.05)&&![5,12,13].includes(cats[index]&31))cats[index]=66;
  // The photos show grass beside the asphalt, not a parallel walk or a spur to the courts.
  const roadX=z<-193.5?59+(z+193.5)*5/21.5:z<-165?59+(z+193.5)*5.5/28.5:64.5+(z+165)*2.5/13;
  const courtX=z<-168.54?42:Math.max(42,39.05+(z+168.54)*4.25/23.34+.50);
  if(z>-217&&z<-145&&x>courtX&&x<roadX-4.5&&J.distance(approach,x,z)>2.9&&[1,2,8,11].includes(cats[index]&31))cats[index]=65;
  // A small asphalt recess supports the existing bench without creating a tiled sidewalk.
  if(rect(x,z,[54.5,-188.5],6.6,3.2)&&![4,5,12,13].includes(cats[index]&31))cats[index]=67;
  if(solid(x,z))cats[index]=77;
 }
}
const api={signsEnabled:true,avenue,approach,gate,hotdog,meal,fresh,coffee,gurman,picnic,forecourt,rearWalk,courtFence,courtGate,fenceRuns,onCourtGate,shade,ticket,wall,southWall,bench,bin,trees,pots,covered,coveredArea,innerHedge,foodStalls,courtStalls,picnicStall,coveredObjects,safariGate,avenueDetails,sportsFence,label,solid,clearsTree,replacesFence,applyGround};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkSafariAvenue=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-avenue-picnic.js ===
// The next panorama station: shuttered stalls, Picnic frontage and tennis access.
(function(root){
'use strict';
const J=typeof module!=='undefined'&&module.exports?require('./park-avenue-junction.js'):root.ParkAvenueJunction;
const S=typeof module!=='undefined'&&module.exports?require('./park-safari-avenue.js'):root.ParkSafariAvenue;
const C={white:[.87,.86,.79],dark:[.11,.14,.13],wood:[.45,.28,.17],steel:[.40,.44,.40],blue:[.14,.34,.48],green:[.24,.41,.31]};
const axis=[[63.15,-172],[64.5,-165],[67,-152],[72.3,-128],[77,-107]];
const access=[[59,-169.5],[52,-168.2],[47,-156.4],[41.46,-155.3],[38.7,-154.8]];
const croissant={x:76.5,z:-174.5,w:3.25,d:2.55},icecream={x:78.3,z:-162.7,w:3.55,d:2.75};
const iceCone=[icecream.x-icecream.d/2+.10,icecream.z-2.13];
const forecourt=[[66.8,-185.5],[81.8,-186],[84,-158],[70,-154.9],[66.8,-164.3]];
const benches=[[70,-177.7,-Math.PI/2],[71.2,-171.5,-Math.PI/2],[72.4,-157.8,-Math.PI/2],[57.4,-172.5,Math.PI/2],[65.5,-134.4,Math.PI/2]];
const bins=benches.map(([x,z])=>[x+.12,z+1.47]);
const islands=[[71.5,-177.2,1.02],[74.4,-158.5,1.12]];
const trees=[[55.1,-173.5,20,5.7],[56.8,-155.3,21,5.9],[71.5,-177.2,19,5.5],[74.4,-158.5,20,5.8],[81,-136,18,5.2],[62,-123,18,5.2]];
const sign=[56.3,-171],notice=[74.7,-152.3],lamps=[[55.7,-181,Math.PI/2],[77.5,-135,-Math.PI/2]];
const signYaw=2.35;
const court={origin:[-.72,-161.39],along:[.17927,.9838],across:[.9838,-.17927],centers:[10.1,30.0],net:18};
function courtWorld(u,v){return [court.origin[0]+court.across[0]*u+court.along[0]*v,court.origin[1]+court.across[1]*u+court.along[1]*v];}
function courtLocal(x,z){const dx=x-court.origin[0],dz=z-court.origin[1];return [dx*court.across[0]+dz*court.across[1],dx*court.along[0]+dz*court.along[1]];}
function entries(){return [{id:'picnic-kiosks',kind:'picnicKiosks',cx:77.4,cz:-169,pts:[[74,-179],[81,-179],[81,-159],[74,-159]]},
 {id:'picnic-avenue',kind:'picnicAvenue',cx:63,cz:-151,pts:[[1,-188],[87,-188],[87,-105],[1,-105]]}];}
function frame(g,x=0,z=0,a=0){const c=Math.cos(a),s=Math.sin(a),at=(u,y,v)=>[x+c*u-s*v,y,z+s*u+c*v];
 const q=(a,b,c,d,col,mat=7)=>g.quad(at(...a),at(...b),at(...c),at(...d),col,mat);
 function box(u,y,v,w,h,d,col,mat=7){const p=[[u-w/2,y,v-d/2],[u+w/2,y,v-d/2],[u+w/2,y,v+d/2],[u-w/2,y,v+d/2]];
  for(let i=0;i<4;i++){const a=p[i],b=p[(i+1)%4];q(a,b,[b[0],y+h,b[2]],[a[0],y+h,a[2]],col,mat);}q([u-w/2,y+h,v-d/2],[u-w/2,y+h,v+d/2],[u+w/2,y+h,v+d/2],[u+w/2,y+h,v-d/2],col,mat);}
 function oval(u,y,v,rx,ry,rz,col,mat=7){const p=(i,j)=>{const a=i*Math.PI/5,b=-Math.PI/2+j*Math.PI/5;return [u+Math.cos(a)*Math.cos(b)*rx,y+Math.sin(b)*ry,v+Math.sin(a)*Math.cos(b)*rz];};for(let j=0;j<5;j++)for(let i=0;i<10;i++)q(p(i,j),p(i+1,j),p(i+1,j+1),p(i,j+1),col,mat);}
 function cone(u,y,v,r,h,top,col,mat=7,n=10){for(let i=0;i<n;i++){const a=i*Math.PI*2/n,b=(i+1)*Math.PI*2/n,p=(a,r,y)=>[u+Math.cos(a)*r,y,v+Math.sin(a)*r];q(p(a,r,y),p(b,r,y),p(b,top,y+h),p(a,top,y+h),col,mat);}}
 return {at,q,box,oval,cone,tri:(a,b,c,col,mat=7)=>g.tri(at(...a),at(...b),at(...c),col,mat),beam:(a,b,r,col=C.steel,mat=2,n=6)=>g.beam(at(...a),at(...b),r,col,mat,n)};
}
function shifted(t,u){return {beam:(a,b,...args)=>t.beam([a[0]+u,a[1],a[2]],[b[0]+u,b[1],b[2]],...args)};}
function kiosks(g){
 const c=frame(g,croissant.x,croissant.z,Math.PI/2),v=croissant.d/2;
 c.box(0,.03,0,croissant.w,2.55,croissant.d,[.43,.52,.49],12);
 c.box(0,2.58,0,3.50,.18,2.80,[.31,.39,.36],14);
 c.box(0,.22,v+.03,2.72,1.84,.055,[.32,.42,.39],14);
 for(const u of [-1.47,1.47]){c.box(u,.08,v+.08,.19,2.35,.13,[.52,.60,.56],12);c.box(u,.08,v+.15,.31,.10,.25,[.47,.52,.46],1);}
 c.box(0,2.11,v+.075,2.83,.29,.07,[.36,.18,.12]);S.label(c,'КРУАССАНЫ • ХОТ-ДОГ',2.18,v+.115,2.66,.14,[.86,.82,.67]);
 for(const y of [.35,.55,.75,.95,1.15,1.35,1.55,1.75,1.95])c.box(0,y,v+.07,2.64,.012,.013,[.28,.36,.34],2);
 const s=frame(g,icecream.x,icecream.z,Math.PI/2),face=icecream.d/2;
 s.box(0,.03,0,icecream.w,2.56,icecream.d,C.dark,12);s.box(0,2.60,0,3.85,.13,3.05,[.19,.19,.18],14);
 s.box(0,2.29,face+.09,3.76,.44,.10,[.18,.19,.18]);
 S.label(shifted(s,-1.19),'ART ICE',2.42,face+.15,1.17,.18,[.13,.31,.51]);S.label(shifted(s,.61),'МОРОЖЕНОЕ',2.42,face+.15,2.27,.19,C.white);
 s.box(0,.80,face+.03,3.20,1.36,.045,[.18,.26,.24],3);
 for(const u of [-1.55,-.52,.52,1.55])s.box(u,.78,face+.08,.065,1.40,.06,[.26,.29,.24],2);
 for(let i=0;i<3;i++){const u=-1.03+i*1.03;s.box(u,.98,face+.075,.89,1.07,.02,[.62,.69,.59]);
  s.box(u,1.94,face+.10,.89,.11,.015,[.38,.56,.63]);for(let j=0;j<5;j++)s.box(u,1.08+j*.16,face+.10,.64-(j%2)*.13,.025,.02,[.31,.43,.38]);}
 // Three coloured scoops on a cone are the visible freestanding ice-cream marker.
 s.cone(-2.13,.14,face-.10,.06,.77,.25,[.70,.44,.23],7,12);
 for(const [y,col] of [[.97,[.69,.30,.28]],[1.29,[.76,.66,.36]],[1.60,[.39,.61,.55]]])s.oval(-2.13,y,face-.10,.28,.24,.27,col,10);
}
function backdrop(g,e){const t=frame(g),p=e.pts;
 // The panorama exposes a low stone enclosure behind the stalls, under dense trees.
 for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length],h=i>=5?1.32:1.95;t.q([a[0],.02,a[1]],[b[0],.02,b[1]],[b[0],h,b[1]],[a[0],h,a[1]],[.46,.45,.37],1);t.beam([a[0],h+.03,a[1]],[b[0],h+.03,b[1]],.055,[.57,.55,.46],1,4);}
 const a=p[0],b=p[1],f=frame(g,...a,Math.atan2(b[1]-a[1],b[0]-a[0]));
 f.box(4.5,.03,.04,2.45,1.91,.07,[.20,.28,.21],12);
 for(const u of [3.28,4.50,5.72])f.box(u,.03,.085,.055,1.93,.045,[.34,.40,.31],2);
 f.box(7.2,.58,.04,1.45,1.20,.045,[.78,.76,.63]);f.box(7.2,1.59,.075,1.45,.16,.02,[.52,.27,.20]);
}
function bench(g,[x,z,a]){const b=frame(g,x,z,a);
 for(let i=0;i<5;i++)b.box(0,.43,-.24+i*.115,2.10,.065,.095,C.wood,12);
 for(let i=0;i<5;i++)b.box(0,.62+i*.105,.29+(i*.018),2.12,.079,.055,C.wood,12);
 for(const side of [-1,1]){const u=side*.80;b.beam([u,.045,-.22],[u,.45,-.17],.030,C.dark);b.beam([u,.045,.32],[u,1.07,.40],.030,C.dark);
  b.beam([u,.71,-.22],[u,.77,.20],.027,C.dark);b.beam([u,.045,-.22],[u,.045,-.32],.030,C.dark);b.beam([u,.045,.32],[u,.045,.42],.030,C.dark);}
}
function bin(g,[x,z]){const t=frame(g,x,z);t.cone(0,.04,0,.20,.71,.22,[.25,.23,.19],2,12);t.cone(0,.75,0,.235,.055,.235,C.dark,2,12);
 for(let i=0;i<12;i++){const a=i*Math.PI/6,b=(i+1)*Math.PI/6;t.tri([0,.757,0],[Math.cos(a)*.20,.757,Math.sin(a)*.20],[Math.cos(b)*.20,.757,Math.sin(b)*.20],[.06,.07,.06]);}
}
function paint(t,a,b,width,col=C.white){const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),nx=-dz/len*width/2,nz=dx/len*width/2;
 t.q([a[0]+nx,.036,a[1]+nz],[a[0]-nx,.036,a[1]-nz],[b[0]-nx,.036,b[1]-nz],[b[0]+nx,.036,b[1]+nz],col,7);
}
function courts(g){const t=frame(g,...court.origin,Math.atan2(court.across[1],court.across[0]));
 // Only the near pair visible in the panorama is given lines and nets.
 for(const u of court.centers){
  t.q([u-9,.014,1],[u-9,.014,35],[u+9,.014,35],[u+9,.014,1],[.43,.28,.23]);
  t.q([u-5.485,.025,6.115],[u-5.485,.025,29.885],[u+5.485,.025,29.885],[u+5.485,.025,6.115],C.green);
  for(const v of [6.115,11.60,24.40,29.885])paint(t,[u-5.485,v],[u+5.485,v],.048);
  for(const x of [u-5.485,u-4.115,u+4.115,u+5.485])paint(t,[x,6.115],[x,29.885],.048);
  paint(t,[u,11.6],[u,24.4],.045);
  for(const x of [u-6.12,u+6.12])t.beam([x,.04,18],[x,1.05,18],.035,[.40,.45,.40],2,8);
  t.beam([u-6.12,.98,18],[u+6.12,.98,18],.023,C.white,17,6);
  for(let k=0;k<7;k++)t.beam([u-6,.10+k*.13,18],[u+6,.10+k*.13,18],.004,[.25,.30,.26],2,3);
  for(let k=0;k<=30;k++){const x=u-6+k*.4;t.beam([x,.10,18],[x,.96,18],.004,[.25,.30,.26],2,3);}
 }
 t.q([1,.28,.09],[39,.28,.09],[39,2.17,.09],[1,2.17,.09],[.24,.42,.51],17);
}
function avenue(g){const t=frame(g);
 for(const b of benches)bench(g,b);for(const p of bins)bin(g,p);
 for(const [x,z,r] of islands)for(let i=0;i<24;i++){const a=i*Math.PI/12,b=(i+1)*Math.PI/12;t.beam([x+Math.cos(a)*r,.055,z+Math.sin(a)*r],[x+Math.cos(b)*r,.055,z+Math.sin(b)*r],.055,[.59,.59,.51],1,4);}
 const p=frame(g,...sign,signYaw);p.beam([0,.03,0],[0,3.15,0],.052,[.57,.57,.46],1,8);
 const v=.075,arrow=[[-1.30,2.78],[-1.30,3.20],[.92,3.20],[1.30,2.99],[.92,2.78]];
 for(let i=1;i<arrow.length-1;i++)p.tri([arrow[0][0],arrow[0][1],v],[arrow[i][0],arrow[i][1],v],[arrow[i+1][0],arrow[i+1][1],v],[.70,.68,.52],12);
 const readable={beam:(a,b,...args)=>p.beam([-a[0],a[1],-a[2]],[-b[0],b[1],-b[2]],...args)};
 S.label(readable,'ТЕННИСНЫЕ КОРТЫ',2.88,v+.01,2.21,.15,[.35,.36,.27]);
 const n=frame(g,...notice,-Math.PI/2);for(const u of [-.58,.58])n.beam([u,.03,0],[u,1.70,0],.025,C.steel,2,5);
 n.box(0,1.03,0,1.43,.73,.065,[.63,.67,.57]);n.box(-.35,1.08,.04,.64,.58,.012,[.26,.48,.54]);n.box(.34,1.08,.04,.62,.58,.012,[.80,.80,.67]);
 for(const [x,z,a] of lamps){const f=frame(g,x,z,a);f.beam([0,.02,0],[0,6.65,0],.055,[.56,.59,.55],2,8);
  const arc=[[0,6.65,0],[.05,6.94,0],[.22,7.14,0],[.48,7.21,0],[.77,7.18,0]];for(let i=1;i<arc.length;i++)f.beam(arc[i-1],arc[i],.033,[.56,.59,.55],2,6);f.box(.82,7.10,0,.44,.11,.22,[.78,.78,.68],2);}
 api.courts(g);
}
function rect(x,z,p,w,d){return Math.abs(x-p[0])<w/2&&Math.abs(z-p[1])<d/2;}
function solid(x,z){
 if([croissant,icecream].some(s=>rect(x,z,[s.x,s.z],s.d+.14,s.w+.14)))return true;
 if(benches.some(p=>rect(x,z,p,.92,2.30))||bins.some(p=>Math.hypot(x-p[0],z-p[1])<.30))return true;
 if([sign,...lamps].some(p=>Math.hypot(x-p[0],z-p[1])<.30)||rect(x,z,notice,.30,1.5)||Math.hypot(x-iceCone[0],z-iceCone[1])<.34)return true;
 const [u,v]=courtLocal(x,z);return Math.abs(v-court.net)<.25&&court.centers.some(c=>Math.abs(u-c)<6.13);
}
function clearsTree(x,z){return x> -1&&x<90&&z> -188&&z< -104&&(J.distance(axis,x,z)<5.65||J.distance(access,x,z)<2.05||J.inside(forecourt,x,z)||J.inside(S.coveredArea,x,z)||benches.some(p=>Math.hypot(x-p[0],z-p[1])<1.5)||trees.some(p=>Math.hypot(x-p[0],z-p[1])<1.7));}
function applyGround(cats,park){
 for(let iz=Math.max(0,Math.floor((-188-park.z0)/park.mpp));iz<=Math.min(park.h-1,Math.ceil((-104-park.z0)/park.mpp));iz++)for(let ix=Math.max(0,Math.floor((37-park.x0)/park.mpp));ix<=Math.min(park.w-1,Math.ceil((88-park.x0)/park.mpp));ix++){
  const x=park.x0+(ix+.5)*park.mpp,z=park.z0+(iz+.5)*park.mpp,index=iz*park.w+ix,old=cats[index]&31;
  if(old===4||old===5)continue;
  const road=J.distance(axis,x,z),courtX=39.05+(z+168.54)*14.02/76.94;
  if(z>-172&&road<4.5&&!S.solid(x,z)&&old!==12)cats[index]=67;
  if(z>-174&&x>courtX+.6&&x<(64.5+(z+165)*.22)-4.6&&[1,2,8,11].includes(old)&&J.distance(access,x,z)>1.5)cats[index]=65;
  if(J.inside(forecourt,x,z)&&!S.solid(x,z))cats[index]=z>-181?67:66;
  if(benches.some(p=>rect(x,z,p,2.1,3.0))&&!S.solid(x,z))cats[index]=67;
  if(J.distance(access,x,z)<1.18&&!S.solid(x,z))cats[index]=66;
  if(islands.some(p=>Math.hypot(x-p[0],z-p[1])<p[2]-.10))cats[index]=65;
 }
}
function applyObstacles(cats,park){
 for(let iz=Math.max(0,Math.floor((-188-park.z0)/park.mpp));iz<=Math.min(park.h-1,Math.ceil((-104-park.z0)/park.mpp));iz++)for(let ix=Math.max(0,Math.floor((-2-park.x0)/park.mpp));ix<=Math.min(park.w-1,Math.ceil((88-park.x0)/park.mpp));ix++){
  const x=park.x0+(ix+.5)*park.mpp,z=park.z0+(iz+.5)*park.mpp,index=iz*park.w+ix;
  if((solid(x,z)||S.solid(x,z))&&(cats[index]&31)!==4)cats[index]=77;
 }
}
const api={axis,access,croissant,icecream,iceCone,forecourt,benches,bins,islands,trees,sign,signYaw,notice,lamps,court,courtWorld,courtLocal,entries,kiosks,backdrop,avenue,courts,solid,clearsTree,applyGround,applyObstacles};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkAvenuePicnic=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-khutorok.js ===
// Photo-led junction beyond Yesenin: Khutorok terrace, gate and planted corner.
(function(root){
'use strict';
const J=typeof module!=='undefined'&&module.exports?require('./park-avenue-junction.js'):root.ParkAvenueJunction;
const C={white:[.88,.88,.81],wood:[.46,.28,.16],dark:[.12,.15,.14],glass:[.19,.29,.29],roof:[.29,.30,.27],red:[.64,.14,.12],leaf:[.20,.36,.18]};
const approach=[[110,-246.6],[116,-248.8],[120.79,-251.66],[126.29,-254.42]];
const northDrive=[[120.79,-251.66],[98.51,-279.88]];
const frontDrive=[[126.29,-254.42],[129.7,-244.1]];
const cafeDrive=[[126.29,-254.42],[129.7,-244.1],[131.63,-238.3],[133.1,-225.5]];
const gardenWalk=[[126.29,-254.42],[125.6,-249.4],[124.4,-242.4],[118.1,-228.0]];
const northWalk=[[126.29,-254.42],[124.13,-259.92],[118.4,-286.1]];
const hedgeIsland=[[126.5,-246.8],[128.6,-242.8],[130.4,-237.3],[131.0,-230.5],[120.0,-227.3],[124.0,-239.0]];
const island=[[119.8,-247.3],[125.7,-246.9],[129.9,-234.7],[116.8,-232.0],[109.2,-237.6],[110.3,-240.7]];
const courtyard=[[125,-254.8],[143.5,-254.8],[146,-230],[134.5,-225.8],[129.6,-241]];
const gate={center:[118.2,-250.11],forward:[.8586,-.5127],right:[.5127,.8586],width:4.8,halfRoad:3.2,hingeSide:3.0};
const gateWorld=(forward,side)=>[gate.center[0]+gate.forward[0]*forward+gate.right[0]*side,gate.center[1]+gate.forward[1]*forward+gate.right[1]*side];
const hinge=gateWorld(0,gate.hingeSide),tip=gateWorld(0,gate.hingeSide-gate.width);
const bypass=[gateWorld(-4,-2.5),gateWorld(4,-2.5),[126.29,-254.42],[129.7,-244.1]];
const umbrellas=[[135.5,-247.3,2.25],[137.4,-241.9,2.25],[136.8,-236.5,2.25],[141.2,-247.4,2],[142.4,-235.8,2]];
const tables=umbrellas.flatMap(([x,z],i)=>i<3?[[x,z-1.05],[x,z+1.05]]:[[x,z]]);
const hedge=[[129.1,-238.0],[128.1,-241.0],[127.2,-243.8],[126.5,-245.2],[125.9,-243.2],[125.3,-241.0],[124.2,-238.0],[123.0,-235.3]];
const benches=[[124.8,-267,-1.786],[121.6,-280,-1.786]];
const conifers=[[111.13,-253.17],[111.5,-256.7],[109.3,-259.5]];
const pots=[[131.2,-250.7],[131.9,-243.8],[134.3,-231.4]];
const trays=[[132.54,-247.0],[133.96,-234.5]];
const lamps=[[123.6,-246.4],[111.5,-258.3],[135.5,-225.3],[125.4,-260.6]],bin=[123.1,-246.0];
const rail=[[111.7,-254.3],[115.4,-256.0]];
const parking=[{at:gateWorld(-1.8,-4.8),heading:.90,length:4.1,height:1.43,color:[.50,.54,.55]},
 {at:[105.84,-275.59],heading:-.668,length:4.35,height:1.86,color:[.67,.12,.12]}];
const trees=[[111,-239.5,19,5.3],[123.4,-232.4,18,5.4],[139.9,-224.2,18,5.2],[131.8,-251.8,20,5.5]];
function frame(g,x=0,z=0,a=0){const c=Math.cos(a),s=Math.sin(a),at=(u,y,v)=>[x+c*u-s*v,y,z+s*u+c*v];
 const quad=(a,b,c,d,col,mat=7)=>g.quad(at(...a),at(...b),at(...c),at(...d),col,mat);
 function box(u,y,v,w,h,d,col,mat=7){const p=[[u-w/2,y,v-d/2],[u+w/2,y,v-d/2],[u+w/2,y,v+d/2],[u-w/2,y,v+d/2]];for(let i=0;i<4;i++){const a=p[i],b=p[(i+1)%4];quad(a,b,[b[0],y+h,b[2]],[a[0],y+h,a[2]],col,mat);}quad([u-w/2,y+h,v-d/2],[u-w/2,y+h,v+d/2],[u+w/2,y+h,v+d/2],[u+w/2,y+h,v-d/2],col,mat);}
 function oval(u,y,v,rx,ry,rz,col,mat=16){const p=(i,j)=>{const a=i*Math.PI/4,b=-Math.PI/2+j*Math.PI/4;return [u+Math.cos(a)*Math.cos(b)*rx,y+Math.sin(b)*ry,v+Math.sin(a)*Math.cos(b)*rz];};for(let j=0;j<4;j++)for(let i=0;i<8;i++)quad(p(i,j),p(i+1,j),p(i+1,j+1),p(i,j+1),col,mat);}
 return {at,quad,box,oval,tri:(a,b,c,col,mat=7)=>g.tri(at(...a),at(...b),at(...c),col,mat),beam:(a,b,r,col,mat=2,n=6)=>g.beam(at(...a),at(...b),r,col,mat,n)};
}
function entries(){return [{id:'khutorok-junction',kind:'khutorokJunction',cx:122,cz:-250,pts:[[99,-289],[159,-289],[159,-223],[99,-223]]}];}
function building(g,e){const p=e.pts,at=(u,y,v)=>[(1-u)*(1-v)*p[0][0]+u*(1-v)*p[1][0]+u*v*p[2][0]+(1-u)*v*p[3][0],y,(1-u)*(1-v)*p[0][1]+u*(1-v)*p[1][1]+u*v*p[2][1]+(1-u)*v*p[3][1]];
 const q=(a,b,c,d,col,mat=1)=>g.quad(at(...a),at(...b),at(...c),at(...d),col,mat),beam=(a,b,r,col,mat=12)=>g.beam(at(...a),at(...b),r,col,mat,4);
 for(const [a,b] of [[[0,0,0],[1,0,0]],[[1,0,0],[1,0,1]],[[1,0,1],[0,0,1]],[[0,0,1],[0,0,0]]])q(a,b,[b[0],2.92,b[2]],[a[0],2.92,a[2]],C.wood,12);
 q([0,.04,0],[1,.04,0],[1,.27,0],[0,.27,0],[.68,.66,.55]);
 // The west-facing conservatory has repeated white frames and a recessed entrance.
 for(let i=0;i<9;i++){const a=.035+i*.105,b=a+.088;q([a,.40,-.006],[b,.40,-.006],[b,2.65,-.006],[a,2.65,-.006],C.glass,3);
  for(const u of [a,b])beam([u,.28,-.012],[u,2.80,-.012],.035,C.white);beam([a,1.35,-.014],[b,1.35,-.014],.022,C.white);
 }
 for(const y of [.28,2.79])beam([0,y,-.012],[1,y,-.012],.06,C.white);
 for(const u of [0,1]){q([u,.50,.08],[u,.50,.88],[u,2.55,.88],[u,2.55,.08],C.glass,3);for(const v of [.08,.35,.61,.88])beam([u,.40,v],[u,2.70,v],.04,C.white);}
 const a=[-.02,3.00,-.035],b=[1.02,3.00,-.035],c=[1.02,3.00,1.035],d=[-.02,3.00,1.035],r0=[.16,4.55,.5],r1=[.84,4.55,.5];
 q(a,b,r1,r0,C.roof,14);q(c,d,r0,r1,[.25,.28,.25],14);g.tri(at(...b),at(...c),at(...r1),C.roof,14);g.tri(at(...d),at(...a),at(...r0),C.roof,14);
 for(const [start,end] of [[a,b],[b,c],[c,d],[d,a],[r0,r1]])beam(start,end,.065,[.42,.40,.32]);
}
function umbrella(g,x,z,r){const t=frame(g,x,z),top=3.18,edge=2.42,p=[[-r,edge,-r],[r,edge,-r],[r,edge,r],[-r,edge,r]];
 t.beam([0,.07,0],[0,top,0],.036,[.68,.68,.59],2,6);
 for(let i=0;i<4;i++){const a=p[i],b=p[(i+1)%4];t.tri([0,top,0],a,b,i%2?C.white:[.81,.82,.75],17);t.quad(a,b,[b[0],edge-.14,b[2]],[a[0],edge-.14,a[2]],C.white,17);t.beam([0,top-.04,0],[a[0],edge-.04,a[2]],.012,[.55,.55,.47],2,4);}
}
function chair(g,x,z,a,red){const t=frame(g,x,z,a),steel=red?[.46,.17,.13]:C.dark,wood=[.31,.25,.18];
 for(const u of [-.17,.17])for(const v of [-.17,.17])t.box(u,.025,v,.027,v>0?.88:.43,.027,steel,2);
 for(let i=0;i<3;i++){t.box(0,.44,(i-1)*.125,.44,.038,.108,wood,12);t.box(0,.62+i*.105,.20,.44,.075,.027,wood,12);}
}
function table(g,x,z,i){const t=frame(g,x,z);t.box(0,.75,0,.98,.065,.66,C.wood,12);
 for(const u of [-.36,.36])for(const v of [-.23,.23])t.box(u,.04,v,.033,.71,.033,i%2?C.red:C.dark,2);
 chair(g,x-.84,z,Math.PI/2,i%2);chair(g,x+.84,z,-Math.PI/2,!(i%2));chair(g,x,z-.73,Math.PI,i%2);chair(g,x,z+.73,0,!(i%2));
}
function bulb(t,x,y,z){const r=.035,top=[x,y+r,z],bottom=[x,y-r,z],ring=[[x-r,y,z],[x,y,z+r],[x+r,y,z],[x,y,z-r]];
 for(let i=0;i<4;i++){t.tri(top,ring[i],ring[(i+1)%4],[.92,.86,.65]);t.tri(bottom,ring[(i+1)%4],ring[i],[.92,.86,.65]);}
}
function fence(g,a,b,gateGap=false,planted=false){const len=Math.hypot(b[0]-a[0],b[1]-a[1]),t=frame(g,a[0],a[1],Math.atan2(b[1]-a[1],b[0]-a[0]));
 for(const [start,end] of gateGap?[[0,6.7],[9.1,len]]:[[0,len]]){const parts=Math.ceil((end-start)/1.8);
  for(let i=0;i<=parts;i++){const u=start+i*(end-start)/parts;t.box(u,.04,0,.12,.96,.14,C.white,1);t.box(u,1.0,0,.18,.055,.20,C.white,1);}
  for(let i=0;i<parts;i++){const a=start+i*(end-start)/parts,b=start+(i+1)*(end-start)/parts,mid=(a+b)/2;
   t.box(mid,.03,0,b-a-.03,planted?.41:.25,planted?.43:.18,C.white,1);
   for(const y of [.58,.90])t.box(mid,y,0,b-a,.06,.05,C.wood,12);
   if(planted){t.box(mid,.44,0,b-a-.08,.035,.47,C.white,1);t.box(mid,.477,0,b-a-.19,.008,.32,[.20,.23,.12]);
    for(let k=0;k<5;k++)for(let j=-1;j<=1;j++){const u=a+.15+(b-a-.30)*k/4,h=.16+.10*(.5+.5*Math.sin(k*7+i*3+j));t.tri([u,.49,0],[u+.018,.56,.04*j],[u+.10*j,.49+h,.19*j],[.30,.43,.18],16);t.tri([u,.49,0],[u+.10*j,.49+h,.19*j],[u-.018,.56,.04*j],[.39,.48,.22],16);}
   }else for(const f of [.30,.70])t.box(a+(b-a)*f,.32,0,.035,.55,.035,C.dark,2);
  }
 }
}
function terrace(g,e){
 for(const p of umbrellas)umbrella(g,...p);tables.forEach(([x,z],i)=>table(g,x,z,i));
 fence(g,[132.2,-250],[134.2,-232.4],true,true);fence(g,[132.2,-250],[143.5,-251.2]);fence(g,[134.2,-232.4],[144.5,-233.4]);
 for(const [x,z] of pots){const t=frame(g,x,z);t.box(0,.04,0,.45,.48,.45,[.56,.29,.17],12);t.oval(0,.83,0,.40,.35,.40,C.leaf);t.oval(.08,1.03,.08,.12,.08,.12,[.80,.67,.35],7);}
 // Festoon bulbs belong over the terrace; the higher road cables are bare.
 const t=frame(g),a=[132.2,3.50,-250],b=[144.5,3.50,-233.4];let last;
 for(const p of [a,b])t.beam([p[0],1.03,p[2]],p,.018,C.dark,2,4);
 for(let i=0;i<=20;i++){const f=i/20,p=[a[0]+(b[0]-a[0])*f,3.50-.25*Math.sin(Math.PI*f),a[2]+(b[2]-a[2])*f];if(last)t.beam(last,p,.008,C.dark,2,4);if(i>0&&i<20)bulb(t,p[0],p[1]-.045,p[2]);last=p;}
}
function clippedHedge(g){const profile=[[-.55,.03],[.55,.03],[.55,.78],[.40,1.04],[-.40,1.04],[-.55,.78]];
 for(let i=1;i<hedge.length;i++){const a=hedge[i-1],b=hedge[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]),t=frame(g,a[0],a[1],Math.atan2(b[1]-a[1],b[0]-a[0]));
  for(let j=0;j<profile.length;j++){const a=profile[j],b=profile[(j+1)%profile.length];t.quad([0,a[1],a[0]],[len,a[1],a[0]],[len,b[1],b[0]],[0,b[1],b[0]],C.leaf,16);}
  for(const u of [0,len])for(let j=1;j<profile.length-1;j++)t.tri([u,profile[0][1],profile[0][0]],[u,profile[j][1],profile[j][0]],[u,profile[j+1][1],profile[j+1][0]],C.leaf,16);
 }
}
function bench(g,x,z,a){const t=frame(g,x,z,a);for(const u of [-.73,.73])for(const v of [-.16,.16])t.box(u,.035,v,.05,.40,.05,C.dark,2);
 for(let i=0;i<4;i++)t.box(0,.44,(i-1.5)*.105,1.90,.055,.085,C.wood,12);
 for(const u of [-.73,.73])t.box(u,.47,.235,.045,.46,.045,C.dark,2);for(let i=0;i<3;i++)t.box(0,.64+i*.11,.235,1.90,.075,.045,C.wood,12);
}
function car(g,p){const t=frame(g,...p.at,p.heading),h=p.height,l=p.length,col=p.color;
 t.box(0,.28,0,1.80,.50,l,col,2);t.box(0,.78,.18,1.56,h-.78,l*.53,col,2);
 t.box(0,h-.09,.18,1.64,.10,l*.57,col,2);
 t.box(0,.89,-l*.267,1.37,h-.97,.025,C.glass,3);t.box(0,.89,l*.302,1.37,h-1.0,.025,C.glass,3);
 for(const side of [-1,1])for(let i=0;i<2;i++)t.box(side*.792,.89,-l*.14+i*l*.24,.025,h-1.0,l*.205,C.glass,3);
 for(const side of [-1,1])for(const v of [-l*.30,l*.30]){t.oval(side*.85,.29,v,.14,.28,.28,C.dark,2);t.oval(side*.995,.29,v,.018,.14,.14,[.55,.56,.51],2);}
 for(const u of [-.60,.60]){t.box(u,.51,-l/2-.012,.29,.16,.035,[.79,.81,.69],7);t.box(u,.51,l/2+.012,.26,.13,.035,C.red,7);}
 t.box(0,.30,-l/2-.03,1.60,.10,.07,[.23,.27,.25],2);
}
function junction(g){const t=frame(g),a=Math.atan2(tip[1]-hinge[1],tip[0]-hinge[0]),door=frame(g,...hinge,a),w=gate.width;
 door.box(0,.02,0,.15,1.23,.15,C.red,2);for(const y of [.22,1.08])door.beam([0,y,0],[w,y,0],.025,C.red,2,4);
 for(let i=0;i<=7;i++){const u=i*w/7;door.beam([u,.22,0],[u,1.08,0],.023,C.red,2,4);if(i>0&&i<5){const left=(i-1)*w/7,right=i*w/7;door.beam([left,i%2?.22:1.08,0],[right,i%2?1.08:.22,0],.020,C.red,2,4);}}
 for(const v of [-.10,.10]){door.oval(w-.18,.105,v,.075,.105,.035,C.dark,2);door.beam([w-.18,.20,v],[w-.18,.22,0],.017,C.dark,2,4);}
 clippedHedge(g);for(const p of benches)bench(g,...p);
 for(const [x,z] of conifers){t.oval(x,1.02,z,.57,1.02,.57,[.12,.25,.15]);t.oval(x,1.76,z,.40,.48,.40,[.15,.28,.16]);}
 for(const [x,z] of lamps){t.beam([x,.03,z],[x,6.15,z],.052,[.39,.42,.36],2,8);t.beam([x,6.08,z],[x+.48,6.32,z],.030,[.39,.42,.36],2,6);t.box(x+.48,6.27,z,.48,.10,.20,[.78,.79,.69],2);}
 t.box(bin[0],.04,bin[1],.33,.81,.33,[.20,.22,.18],2);
 t.beam([rail[0][0],.40,rail[0][1]],[rail[1][0],.40,rail[1][1]],.055,C.red,2,4);for(const [x,z] of rail)t.beam([x,.04,z],[x,.40,z],.045,C.red,2,4);
 for(const p of parking)car(g,p);
 // Existing service road forks are retained; this is only the short parking bay edge.
 for(const v of [-1,1]){const q=frame(g,...parking[0].at,parking[0].heading);q.quad([v*1.10,.018,-2.45],[v*1.10+.055,.018,-2.45],[v*1.10+.055,.018,2.45],[v*1.10,.018,2.45],[.77,.78,.70]);}
 const cables=[[[111.5,5.85,-258.3],[123.6,6.05,-246.4]],[[123.6,6.05,-246.4],[135.5,5.95,-225.3]]];
 for(const [a,b] of cables)for(let line=0;line<4;line++){let last;for(let i=0;i<=12;i++){const f=i/12,p=[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f-.34*Math.sin(Math.PI*f)-line*.18,a[2]+(b[2]-a[2])*f+line*.25];if(last)t.beam(last,p,.007,[.22,.25,.21],2,4);last=p;}}
}
function rect(x,z,cx,cz,w,d){return Math.abs(x-cx)<w/2&&Math.abs(z-cz)<d/2;}
function solid(x,z){
 if(J.distance([hinge,tip],x,z)<.23||Math.hypot(x-hinge[0],z-hinge[1])<.19||J.distance(rail,x,z)<.13)return true;
 if(tables.some(p=>rect(x,z,p[0],p[1],2.20,2.0))||umbrellas.some(p=>Math.hypot(x-p[0],z-p[1])<.16)||pots.some(p=>Math.hypot(x-p[0],z-p[1])<.44))return true;
 if(J.distance(hedge,x,z)<.55||conifers.some(p=>Math.hypot(x-p[0],z-p[1])<.58))return true;
 if(lamps.some(p=>Math.hypot(x-p[0],z-p[1])<.14)||rect(x,z,bin[0],bin[1],.38,.38))return true;
 for(const p of benches){const c=Math.cos(p[2]),s=Math.sin(p[2]),dx=x-p[0],dz=z-p[1];if(Math.abs(c*dx+s*dz)<1.0&&Math.abs(-s*dx+c*dz)<.35)return true;}
 for(const p of parking){const c=Math.cos(p.heading),s=Math.sin(p.heading),dx=x-p.at[0],dz=z-p.at[1];if(Math.abs(c*dx+s*dz)<.96&&Math.abs(-s*dx+c*dz)<p.length/2+.04)return true;}
 // The photographed front fence has a gap at the cafe entrance.
 if(z>-250.0&&z<-232.4){const xEdge=132.2+(z+250)*2/17.6;if(Math.abs(x-xEdge)<.23&&(z< -243.3||z> -240.9))return true;}
 if(J.distance([[132.2,-250],[143.5,-251.2]],x,z)<.15||J.distance([[134.2,-232.4],[144.5,-233.4]],x,z)<.15)return true;
 return false;
}
function clearsTree(x,z){return x>95&&x<160&&z>-290&&z<-222&&(J.distance(approach,x,z)<3.8||J.distance(northDrive,x,z)<2.6||J.distance(cafeDrive,x,z)<2.8||J.distance(gardenWalk,x,z)<1.50||J.distance(northWalk,x,z)<1.50||J.inside(courtyard,x,z)||J.inside(island,x,z)&&x<126&&z<-236||J.inside(hedgeIsland,x,z)&&z<-236||parking.some(p=>Math.hypot(x-p.at[0],z-p.at[1])<3)||benches.some(p=>Math.hypot(x-p[0],z-p[1])<1.6));}
function applyGround(cats,park){const patio=park.buildings[94].pts,body=park.buildings[125].pts;
 for(let iz=Math.max(0,Math.floor((-290-park.z0)/park.mpp));iz<=Math.min(park.h-1,Math.ceil((-222-park.z0)/park.mpp));iz++)for(let ix=Math.max(0,Math.floor((98-park.x0)/park.mpp));ix<=Math.min(park.w-1,Math.ceil((160-park.x0)/park.mpp));ix++){
  const i=iz*park.w+ix,x=park.x0+(ix+.5)*park.mpp,z=park.z0+(iz+.5)*park.mpp,old=cats[i]&31;if(old===4)continue;
  const nearWalk=J.distance(gardenWalk,x,z),nearNorth=J.distance(northWalk,x,z);
  if(nearNorth<2.2&&z>northWalk.at(-1)[1]&&old===2)cats[i]=65;
  if(J.inside(courtyard,x,z)&&old!==5)cats[i]=67;
  if((J.inside(island,x,z)||J.inside(hedgeIsland,x,z))&&old!==5)cats[i]=65;
  if(J.inside(patio,x,z)||old===5&&J.distance(patio.concat([patio[0]]),x,z)<park.mpp*1.5)cats[i]=66;
  if(J.inside(body,x,z))cats[i]=69;
  if((J.distance(approach,x,z)<3.2||J.distance(northDrive,x,z)<2.0||J.distance(cafeDrive,x,z)<2.0)&&!J.inside(body,x,z)&&!J.inside(patio,x,z))cats[i]=67;
  if((nearWalk<.85||nearNorth<.85&&z>northWalk.at(-1)[1])&&old!==5)cats[i]=67;
  for(const p of parking){const c=Math.cos(p.heading),s=Math.sin(p.heading),dx=x-p.at[0],dz=z-p.at[1];if(Math.abs(c*dx+s*dz)<1.55&&Math.abs(-s*dx+c*dz)<p.length/2+.60&&old!==5)cats[i]=67;}
 }
}
function applyObstacles(cats,park){for(let iz=Math.max(0,Math.floor((-289-park.z0)/park.mpp));iz<=Math.min(park.h-1,Math.ceil((-223-park.z0)/park.mpp));iz++)for(let ix=Math.max(0,Math.floor((99-park.x0)/park.mpp));ix<=Math.min(park.w-1,Math.ceil((151-park.x0)/park.mpp));ix++){const i=iz*park.w+ix,x=park.x0+(ix+.5)*park.mpp,z=park.z0+(iz+.5)*park.mpp;if((cats[i]&31)!==4&&solid(x,z))cats[i]=77;}}
const api={approach,northDrive,frontDrive,cafeDrive,gardenWalk,northWalk,island,hedgeIsland,courtyard,gate,gateWorld,hinge,tip,bypass,umbrellas,tables,hedge,benches,conifers,pots,trays,lamps,bin,rail,parking,trees,entries,building,terrace,junction,frame,bench,solid,clearsTree,applyGround,applyObstacles};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkKhutorok=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-avenue-train.js ===
// A trackless children's train. Local forward is -z; distances are in metres.
(function(root){
'use strict';
const spec={speed:1.35,turnSpeed:.72,radius:2.45,wheelRadius:.24,width:1.44,roofWidth:1.72,lengths:[3.10,2.10,2.10,2.10],offsets:[0,3.35,5.95,8.55],axles:[[-.95,0,.96],[-.66,.66],[-.66,.66],[-.66,.66]]};
const centerLine=[[22.4,-354],[27.6,-327.78],[36.04,-295],[41,-274],[49.2,-239]];
const C={red:[.66,.16,.12],blue:[.16,.32,.62],yellow:[.88,.53,.13],wood:[.57,.31,.13],gold:[.80,.61,.25],roof:[.14,.18,.19],green:[.13,.26,.22],rubber:[.07,.09,.09],steel:[.57,.62,.58],white:[.86,.86,.75]};
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t),mod=(x,n)=>(x%n+n)%n;
function catmull(a,b,c,d,t){return b.map((v,i)=>.5*((2*v)+(-a[i]+c[i])*t+(2*a[i]-5*v+4*c[i]-d[i])*t*t+(-a[i]+3*v-3*c[i]+d[i])*t*t*t));}
const center=[];
for(let i=0;i<centerLine.length-1;i++)for(let j=0;j<80;j++)center.push(catmull(centerLine[Math.max(0,i-1)],centerLine[i],centerLine[i+1],centerLine[Math.min(centerLine.length-1,i+2)],j/80));
center.push(centerLine.at(-1));
function tangent(i){const a=center[Math.max(0,i-1)],b=center[Math.min(center.length-1,i+1)],l=Math.hypot(b[0]-a[0],b[1]-a[1]);return [(b[0]-a[0])/l,(b[1]-a[1])/l];}
const route=[],segments=[];
function add(p,phase){route.push(p);segments.push(phase);}
for(let i=0;i<center.length;i++){const t=tangent(i);add([center[i][0]-t[1]*spec.radius,center[i][1]+t[0]*spec.radius],'outbound');}
function turn(i,sign,phase){const p=center[i],t=tangent(i),n=[-t[1],t[0]];for(let j=1;j<=64;j++){const a=j*Math.PI/64;add([p[0]+sign*spec.radius*(n[0]*Math.cos(a)+t[0]*Math.sin(a)),p[1]+sign*spec.radius*(n[1]*Math.cos(a)+t[1]*Math.sin(a))],phase);}}
turn(center.length-1,1,'south-turn');
for(let i=center.length-2;i>=0;i--){const t=tangent(i);add([center[i][0]+t[1]*spec.radius,center[i][1]-t[0]*spec.radius],'inbound');}
turn(0,-1,'north-turn');
const distances=[0];for(let i=1;i<route.length;i++)distances.push(distances.at(-1)+Math.hypot(route[i][0]-route[i-1][0],route[i][1]-route[i-1][1]));
const length=distances.at(-1);
function sample(distance){const d=mod(distance,length);let lo=0,hi=distances.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(distances[m]<=d)lo=m;else hi=m;}const a=route[lo],b=route[hi],u=(d-distances[lo])/(distances[hi]-distances[lo]),p=mix(a,b,u);return {x:p[0],z:p[1],heading:Math.atan2(b[0]-a[0],a[1]-b[1]),phase:segments[hi]};}
function poses(distance){return spec.offsets.map((offset,i)=>{const p=sample(distance-offset),a=sample(distance-offset+.40),b=sample(distance-offset-.40);return {...p,heading:Math.atan2(a.x-b.x,b.z-a.z),index:i};});}
function make(distance=length*.63){return {distance,speed:0,travel:0,waiting:false,units:poses(distance),stopIndex:-1,dwell:0};}
function blockedAt(state,x,z,r=.3){return state.units.some((p,i)=>{const dx=x-p.x,dz=z-p.z,c=Math.cos(p.heading),s=Math.sin(p.heading),u=dx*c+dz*s,v=dx*s-dz*c;return Math.abs(u)<spec.width/2+r&&Math.abs(v)<spec.lengths[i]/2+r;});}
function update(state,dt,obstacle,stops=[]){
 if(!(dt>0)||!Number.isFinite(dt))return;
 const obstacles=Array.isArray(obstacle)?obstacle:obstacle?[obstacle]:[];
 if(!stops.length){state.stopIndex=-1;state.dwell=0;}
 let remain=Math.min(dt,.25);
 while(remain>1e-8){
  const step=Math.min(remain,1/120);
  remain-=step;
  if(state.dwell>0){
   state.dwell=Math.max(0,state.dwell-step);
   state.speed=0;
   state.waiting=false;
   if(state.dwell>0)continue;
   state.stopIndex=-1;
  }
  const p=state.units[0],sin=Math.sin(p.heading),cos=Math.cos(p.heading);
  const ahead=obstacles.some(o=>{
   const dx=o.x-p.x,dz=o.z-p.z,forward=dx*sin-dz*cos,across=dx*cos+dz*sin;
   return forward>0&&forward<3.65&&Math.abs(across)<1.13;
  });
  let remaining=Infinity,station=-1;
  stops.forEach((d,i)=>{
   const distance=mod(d-state.distance,length);
   if(distance>1e-6&&distance<remaining){remaining=distance;station=i;}
  });
  const cruising=p.phase.includes('turn')?spec.turnSpeed:spec.speed;
  const target=ahead?0:Math.min(cruising,Math.sqrt(5*remaining));
  state.waiting=ahead;
  if(state.speed<target)state.speed=Math.min(target,state.speed+step*.75);
  else state.speed=Math.max(target,state.speed-step*2.5);
  const advance=Math.min(remaining,state.speed*step),next=poses(state.distance+advance);
  // Passengers are not obstacles. A real obstruction can stop the train short of a platform.
  if(obstacles.some(o=>blockedAt({units:next},o.x,o.z,o.trainClearance??.66))){
   state.speed=0;
   state.waiting=true;
   continue;
  }
  state.distance=mod(state.distance+advance,length);
  state.travel+=advance;
  state.units=next;
  if(station>=0&&remaining-advance<1e-6){
   state.distance=stops[station];
   state.units=poses(state.distance);
   state.speed=0;
   state.stopIndex=station;
   state.dwell=12;
  }
 }
}
function centerDistance(x,z){let best=1e6;for(let i=1;i<center.length;i++){const a=center[i-1],b=center[i],dx=b[0]-a[0],dz=b[1]-a[1],u=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz)));best=Math.min(best,Math.hypot(x-a[0]-u*dx,z-a[1]-u*dz));}return best;}
function clearsTree(x,z){return z> -360&&z< -233&&x>15&&x<56&&centerDistance(x,z)<4.35;}
function applyGround(cats,park){for(let iz=Math.max(0,Math.floor((-359-park.z0)/park.mpp));iz<=Math.min(park.h-1,Math.ceil((-233-park.z0)/park.mpp));iz++)for(let ix=Math.max(0,Math.floor((15-park.x0)/park.mpp));ix<=Math.min(park.w-1,Math.ceil((56-park.x0)/park.mpp));ix++){
 const x=park.x0+(ix+.5)*park.mpp,z=park.z0+(iz+.5)*park.mpp,index=iz*park.w+ix;
 if(![4,5,12,13].includes(cats[index]&31)&&centerDistance(x,z)<4.5)cats[index]=67;
 }}
function cylinder(g,a,b,r,col,mat=7,n=12){g.beam(a,b,r,col,mat,n);const d=b.map((x,i)=>x-a[i]),len=Math.hypot(...d),t=d.map(x=>x/len),axis=Math.abs(t[1])<.9?[0,1,0]:[1,0,0];let u=[t[1]*axis[2]-t[2]*axis[1],t[2]*axis[0]-t[0]*axis[2],t[0]*axis[1]-t[1]*axis[0]],l=Math.hypot(...u);u=u.map(v=>v/l);const v=[t[1]*u[2]-t[2]*u[1],t[2]*u[0]-t[0]*u[2],t[0]*u[1]-t[1]*u[0]],p=(c,i)=>c.map((x,j)=>x+r*(u[j]*Math.cos(i*Math.PI*2/n)+v[j]*Math.sin(i*Math.PI*2/n)));for(let i=0;i<n;i++){g.tri(a,p(a,i+1),p(a,i),col,mat);g.tri(b,p(b,i),p(b,i+1),col,mat);}}
function roof(g,width,z0,z1,y){const profile=[[-width/2,y],[-width*.36,y+.09],[0,y+.13],[width*.36,y+.09],[width/2,y]];for(let i=1;i<profile.length;i++){const a=profile[i-1],b=profile[i];g.quad([a[0],a[1],z0],[a[0],a[1],z1],[b[0],b[1],z1],[b[0],b[1],z0],C.roof,2);}for(const z of [z0,z1])for(let i=1;i<profile.length;i++)g.quad([profile[i-1][0],y-.09,z],[profile[i][0],y-.09,z],[profile[i][0],profile[i][1],z],[profile[i-1][0],profile[i-1][1],z],C.roof,2);g.box(0,y-.09,(z0+z1)/2,width,.04,z1-z0,C.roof,2);}
function badge(g,x,z,col){for(let i=0;i<12;i++){const a=i*Math.PI/6,b=(i+1)*Math.PI/6;g.tri([x,1.0,z],[x,1.0+Math.cos(a)*.17,z+Math.sin(a)*.17],[x,1.0+Math.cos(b)*.17,z+Math.sin(b)*.17],col,7);}g.box(x,1.0,z,.015,.10,.11,C.gold,2);}
function coach(g,col){g.box(0,.32,0,1.43,.16,2.10,C.roof,2);g.box(0,.48,0,1.36,.62,2.02,col,12);
 // No glazing or infill: the upper windows and both doorways are open.
 for(const side of [-1,1])for(const z of [-.92,0,.92])g.box(side*.65,1.08,z,.085,1.06,.10,C.wood,12);
 for(const side of [-1,1]){g.box(side*.69,1.07,0,.06,.06,2.10,C.gold,2);g.box(side*.69,.54,0,.06,.055,2.10,C.gold,2);for(const z of [-.52,.52])badge(g,side*.721,z,col===C.blue?C.gold:C.green);}
 for(const z of [-.83,.83]){g.box(0,.60,z,1.18,.09,.33,C.wood,12);g.box(0,.75,z,1.18,.40,.075,col,12);for(const x of [-.51,.51])g.box(x,.40,z,.06,.25,.09,C.roof,2);}
 for(const z of [-1.02,1.02]){g.box(-.46,1.1,z,.30,.60,.055,C.wood,12);g.box(.46,1.1,z,.30,.60,.055,C.wood,12);}
 roof(g,spec.roofWidth,-1.15,1.15,2.10);g.box(0,2.22,0,.75,.09,.76,col,12);
 for(const side of [-1,1])g.box(side*.58,.26,0,.31,.055,.72,C.roof,2);
}
function engine(g){g.box(0,.30,0,1.44,.17,3.10,C.roof,2);g.box(0,.46,.91,1.37,.60,1.12,C.red,12);g.box(0,1.03,.91,1.39,.07,1.15,C.gold,2);
 cylinder(g,[0,.99,-1.30],[0,.99,.07],.46,C.green,2,16);cylinder(g,[0,.99,-1.35],[0,.99,-1.29],.47,C.roof,2,16);cylinder(g,[0,.99,-1.38],[0,.99,-1.35],.34,C.red,2,16);
 cylinder(g,[0,1.24,-.93],[0,1.92,-.93],.125,C.roof,2,10);cylinder(g,[0,1.88,-.93],[0,2.04,-.93],.19,C.roof,2,10);cylinder(g,[0,1.39,-.12],[0,1.60,-.12],.16,C.gold,2,10);
 for(const side of [-1,1]){g.box(side*.69,.48,-.48,.18,.10,1.85,C.red,2);for(const z of [.28,1.40])g.box(side*.62,1.05,z,.075,1.10,.075,C.green,12);g.box(side*.70,.56,.91,.04,.045,1.13,C.gold,2);}
 roof(g,1.73,.12,1.54,2.14);g.box(0,.68,.42,.95,.12,.40,C.roof,2);g.box(0,.85,1.15,.95,.35,.10,C.roof,2);
 cylinder(g,[-.29,1.38,.48],[.29,1.38,.48],.025,C.roof,2,8);
 for(const x of [-.47,.47])cylinder(g,[x,.65,-1.55],[x,.65,-1.59],.12,C.white,7,10);
 // Small boiler bands, a central headlamp and a striped bumper.
 for(const z of [-1.11,-.26])cylinder(g,[0,.99,z-.018],[0,.99,z+.018],.473,C.gold,2,16);
 cylinder(g,[0,1.18,-1.39],[0,1.18,-1.47],.115,C.gold,2,12);cylinder(g,[0,1.18,-1.48],[0,1.18,-1.49],.08,C.white,7,10);
 g.box(0,.31,-1.59,1.52,.16,.12,C.red,2);for(let x=-.64;x<.7;x+=.21)g.box(x,.32,-1.657,.055,.14,.012,C.gold,2);
}
function wheel(g){cylinder(g,[-.075,0,0],[.075,0,0],spec.wheelRadius,C.rubber,18,16);cylinder(g,[-.082,0,0],[.082,0,0],.14,C.steel,2,12);for(const side of [-1,1])for(let i=0;i<4;i++){const a=i*Math.PI/2;g.beam([side*.086,0,0],[side*.086,Math.cos(a)*.18,Math.sin(a)*.18],.014,C.roof,2,4);}cylinder(g,[-.096,0,0],[.096,0,0],.055,C.white,2,8);}
function finish(g){const data=new Float32Array(g.data);return {data,n:data.length/10,center:[0,1,0],radius:2.8};}
function build(Geometry){const make=fn=>{const g=new Geometry();fn(g);return finish(g);};return {engine:make(engine),blue:make(g=>coach(g,C.blue)),yellow:make(g=>coach(g,C.yellow)),red:make(g=>coach(g,C.red)),wheel:make(wheel),coupler:make(g=>cylinder(g,[0,0,0],[0,0,1],.035,C.roof,2,6))};}
function wheelPose(x,z,travel){const a=-travel/spec.wheelRadius,c=Math.cos(a),s=Math.sin(a);return [1,0,0,0,0,c,s,0,0,-s,c,0,x,spec.wheelRadius,z,1];}
const api={spec,centerLine,route,distances,length,sample,poses,make,update,blockedAt,centerDistance,clearsTree,applyGround,build,wheelPose};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkAvenueTrain=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-yesenin-shape.js ===
// Faceted relief sampled from the supplied scan; no scan colours or background.
(function(root){
'use strict';
const shape={"step":0.025,"x0":-0.575,"y0":0.205,"width":47,"height":55,"front":[null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.25,-0.25,-0.25,-0.245,-0.24,-0.24,-0.22,-0.22,-0.22,-0.225,-0.235,-0.245,-0.24,-0.235,-0.22,-0.24,-0.24,-0.23,-0.225,-0.235,-0.245,-0.24,-0.245,-0.245,-0.25,-0.25,-0.25,-0.25,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.25,-0.01,-0.01,-0.005,-0.005,-0.005,0.0,0.0,-0.005,-0.005,-0.005,-0.005,-0.005,-0.005,-0.005,-0.005,-0.005,-0.005,-0.005,0.0,-0.005,-0.005,-0.005,-0.005,-0.005,-0.005,-0.005,-0.25,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.25,-0.01,-0.01,-0.01,-0.015,-0.015,-0.01,-0.005,-0.005,-0.005,-0.01,-0.015,-0.015,-0.01,0.0,0.0,-0.005,0.0,-0.005,-0.005,0.0,-0.005,-0.01,-0.01,-0.02,-0.01,-0.005,-0.005,-0.25,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.25,-0.005,-0.01,-0.015,-0.015,-0.015,-0.015,-0.01,-0.005,-0.005,-0.03,-0.11,-0.105,-0.015,0.0,0.0,0.0,0.0,-0.005,-0.005,-0.005,-0.01,-0.025,-0.02,-0.055,-0.02,-0.005,-0.25,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.25,-0.01,-0.025,-0.03,-0.015,-0.01,-0.01,-0.01,-0.015,-0.11,-0.36,-0.35,-0.04,-0.005,-0.005,-0.005,-0.005,-0.005,-0.01,-0.01,-0.015,-0.025,-0.025,-0.03,-0.02,-0.005,-0.25,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.25,-0.01,-0.015,-0.015,-0.015,-0.01,-0.01,-0.01,-0.005,-0.025,-0.06,-0.06,-0.01,-0.005,-0.005,-0.005,-0.01,-0.01,-0.02,-0.045,-0.04,-0.01,-0.015,-0.015,-0.01,-0.005,-0.27,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.25,-0.01,-0.01,-0.01,-0.015,-0.01,-0.01,-0.01,-0.005,-0.005,-0.01,-0.015,-0.01,-0.005,-0.005,-0.005,-0.01,-0.01,-0.015,-0.015,-0.01,-0.005,-0.025,-0.01,-0.005,-0.005,-0.01,-0.275,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.275,-0.01,-0.005,-0.005,-0.005,-0.01,-0.005,-0.005,-0.005,0.0,-0.005,0.005,0.005,0.005,0.005,0.0,0.005,0.005,0.005,0.005,0.005,0.005,0.005,0.01,0.015,0.015,0.01,0.015,-0.01,-0.27,-0.25,-0.24,-0.21,-0.21,-0.235,-0.225,null,null,null,null,null,-0.19,-0.215,-0.24,-0.245,-0.27,-0.27,-0.025,-0.005,0.0,0.005,0.02,0.015,0.02,0.02,0.025,0.03,0.035,0.045,0.05,0.055,0.055,0.055,0.055,0.055,0.05,0.05,0.055,0.055,0.075,0.08,0.095,0.095,0.09,0.085,0.085,0.075,0.075,0.08,0.09,0.055,0.03,0.03,-0.15,null,null,null,null,-0.235,-0.09,-0.045,-0.015,0.0,0.01,0.015,0.02,0.025,0.03,0.035,0.035,0.035,0.035,0.035,0.04,0.05,0.055,0.06,0.06,0.06,0.065,0.065,0.07,0.07,0.075,0.095,0.095,0.105,0.105,0.11,0.11,0.115,0.115,0.105,0.105,0.1,0.105,0.105,0.095,0.085,0.075,-0.125,null,null,null,null,-0.245,-0.06,-0.01,0.005,0.015,0.02,0.025,0.03,0.03,0.035,0.035,0.035,0.035,0.035,0.035,0.04,0.045,0.055,0.06,0.06,0.06,0.065,0.07,0.07,0.08,0.095,0.1,0.105,0.11,0.11,0.11,0.11,0.115,0.105,0.105,0.105,0.105,0.1,0.1,0.1,0.095,0.09,-0.145,null,null,null,null,-0.235,-0.03,0.005,0.01,0.02,0.02,0.025,0.03,0.03,0.03,0.03,0.03,0.03,0.03,0.03,0.035,0.035,0.04,0.045,0.055,0.06,0.06,0.06,0.065,0.075,0.08,0.09,0.1,0.105,0.11,0.11,0.105,0.105,0.105,0.105,0.105,0.105,0.1,0.1,0.1,0.095,0.095,-0.14,null,null,null,null,-0.23,-0.01,0.01,0.015,0.015,0.015,0.02,0.02,0.015,0.02,0.01,0.015,0.015,0.02,0.025,0.025,0.03,0.035,0.035,0.035,0.03,0.03,0.02,0.02,0.02,0.035,0.075,0.09,0.1,0.105,0.11,0.11,0.105,0.105,0.105,0.105,0.105,0.095,0.09,0.095,0.095,0.1,-0.08,null,null,null,null,-0.23,-0.005,0.005,0.01,0.015,0.01,0.005,-0.005,-0.02,-0.02,-0.02,-0.005,0.0,0.015,0.025,0.025,0.03,0.035,0.035,0.03,0.025,0.025,0.025,0.02,0.015,0.03,0.075,0.09,0.1,0.105,0.105,0.11,0.11,0.105,0.105,0.105,0.095,0.095,0.095,0.09,0.095,0.1,-0.15,null,null,null,null,-0.235,-0.005,0.0,0.01,0.005,0.0,-0.02,-0.03,-0.045,-0.03,-0.025,-0.015,0.0,0.015,0.025,0.025,0.03,0.03,0.03,0.03,0.035,0.04,0.04,0.045,0.04,0.055,0.08,0.09,0.1,0.105,0.1,0.105,0.105,0.105,0.105,0.105,0.1,0.1,0.1,0.095,0.095,0.1,-0.16,null,null,null,null,-0.245,-0.015,0.0,0.0,-0.005,-0.015,-0.03,-0.045,-0.05,-0.035,-0.02,-0.01,0.005,0.01,0.02,0.025,0.025,0.025,0.03,0.045,0.065,0.075,0.07,0.065,0.06,0.06,0.075,0.09,0.095,0.095,0.09,0.095,0.1,0.105,0.105,0.1,0.105,0.105,0.1,0.095,0.09,0.095,-0.165,null,null,null,null,-0.265,-0.025,-0.015,-0.015,-0.015,-0.025,-0.04,-0.055,-0.055,-0.04,-0.015,-0.005,0.01,0.02,0.025,0.025,0.025,0.03,0.045,0.065,0.08,0.09,0.09,0.085,0.075,0.07,0.075,0.085,0.09,0.09,0.09,0.09,0.09,0.095,0.1,0.1,0.1,0.1,0.095,0.09,0.09,0.095,-0.13,null,null,null,null,-0.28,-0.05,-0.03,-0.025,-0.025,-0.035,-0.05,-0.055,-0.06,-0.045,-0.015,0.0,0.015,0.02,0.025,0.025,0.03,0.035,0.06,0.08,0.085,0.095,0.095,0.09,0.08,0.07,0.07,0.08,0.08,0.085,0.085,0.085,0.085,0.09,0.095,0.1,0.1,0.1,0.095,0.09,0.09,0.095,-0.125,null,null,null,null,-0.295,-0.07,-0.05,-0.04,-0.04,-0.045,-0.055,-0.055,-0.055,-0.045,-0.01,0.01,0.015,0.02,0.025,0.025,0.03,0.035,0.065,0.085,0.095,0.1,0.1,0.09,0.075,0.065,0.065,0.07,0.075,0.075,0.07,0.07,0.08,0.085,0.09,0.095,0.1,0.1,0.095,0.09,0.095,0.1,-0.125,null,null,null,null,-0.305,-0.085,-0.065,-0.06,-0.055,-0.05,-0.05,-0.055,-0.05,-0.035,-0.01,0.005,0.015,0.025,0.025,0.03,0.03,0.035,0.065,0.085,0.095,0.1,0.1,0.09,0.07,0.06,0.06,0.06,0.055,0.06,0.06,0.06,0.065,0.065,0.07,0.09,0.095,0.1,0.095,0.085,0.09,0.095,-0.175,null,null,null,null,-0.32,-0.11,-0.09,-0.075,-0.06,-0.05,-0.05,-0.045,-0.04,-0.03,-0.015,0.0,0.01,0.02,0.02,0.025,0.025,0.035,0.07,0.085,0.085,0.095,0.095,0.08,0.065,0.05,0.045,0.045,0.045,0.05,0.05,0.05,0.035,0.03,0.04,0.075,0.085,0.095,0.095,0.095,0.095,0.095,-0.155,null,null,null,-0.34,-0.15,-0.13,-0.095,-0.075,-0.06,-0.05,-0.05,-0.045,-0.04,-0.03,-0.02,0.0,0.005,0.015,0.02,0.02,0.025,0.03,0.04,0.07,0.075,0.08,0.08,0.065,0.05,0.04,0.035,0.03,0.02,0.035,0.04,0.035,0.005,0.0,0.025,0.055,0.07,0.085,0.09,0.095,0.095,0.095,0.09,-0.17,null,null,-0.45,-0.205,-0.15,-0.1,-0.075,-0.06,-0.05,-0.05,-0.045,-0.04,-0.03,-0.02,-0.015,0.0,0.01,0.015,0.015,0.02,0.03,0.03,0.03,0.04,0.05,0.05,0.04,0.03,0.025,0.025,0.02,0.015,0.03,0.025,0.005,-0.005,-0.005,0.005,0.025,0.055,0.07,0.085,0.09,0.085,0.08,-0.215,null,null,null,-0.455,-0.225,-0.175,-0.11,-0.08,-0.065,-0.055,-0.055,-0.05,-0.045,-0.035,-0.025,-0.015,-0.005,0.005,0.005,0.01,0.01,0.025,0.03,0.025,0.035,0.04,0.035,0.01,0.01,0.015,0.015,0.005,0.015,0.015,-0.005,-0.01,-0.015,-0.005,-0.005,0.005,0.025,0.04,0.055,0.065,0.045,0.03,-0.255,null,null,null,-0.4,-0.24,-0.19,-0.12,-0.09,-0.065,-0.055,-0.055,-0.05,-0.05,-0.04,-0.025,-0.015,-0.01,-0.005,0.0,0.01,0.02,0.025,0.025,0.02,0.025,0.025,0.01,0.0,0.005,0.01,0.01,0.005,0.01,0.01,-0.015,-0.015,-0.015,-0.02,-0.035,-0.03,-0.01,0.01,0.01,0.02,0.015,-0.015,-0.28,null,null,null,-0.375,-0.255,-0.225,-0.14,-0.1,-0.07,-0.065,-0.065,-0.06,-0.055,-0.05,-0.035,-0.025,-0.015,-0.005,0.0,0.01,0.02,0.02,0.015,0.01,0.01,0.01,0.0,-0.005,0.0,0.005,0.005,0.005,0.005,0.0,-0.02,-0.025,-0.03,-0.04,-0.04,-0.04,-0.035,-0.03,-0.02,-0.01,-0.02,-0.04,-0.3,null,null,null,null,-0.39,-0.25,-0.165,-0.11,-0.085,-0.08,-0.075,-0.065,-0.065,-0.055,-0.045,-0.03,-0.025,-0.02,0.0,0.01,0.015,0.015,0.005,0.0,0.005,0.0,-0.01,-0.015,-0.005,0.0,0.0,0.0,0.0,-0.02,-0.03,-0.03,-0.04,-0.045,-0.045,-0.045,-0.05,-0.05,-0.045,-0.045,-0.055,-0.095,-0.345,null,null,null,null,-0.395,-0.26,-0.175,-0.12,-0.095,-0.085,-0.08,-0.075,-0.065,-0.045,-0.03,-0.03,-0.025,-0.015,0.0,0.005,0.005,-0.01,-0.015,-0.015,-0.01,-0.01,-0.02,-0.02,-0.01,-0.005,-0.005,-0.005,-0.01,-0.03,-0.035,-0.04,-0.045,-0.05,-0.06,-0.075,-0.08,-0.09,-0.1,-0.1,-0.135,-0.19,-0.225,-0.375,null,null,null,-0.395,-0.275,-0.25,-0.155,-0.11,-0.105,-0.095,-0.09,-0.06,-0.04,-0.02,-0.01,-0.01,-0.01,-0.005,-0.005,-0.02,-0.025,-0.025,-0.025,-0.025,-0.025,-0.03,-0.03,-0.015,-0.015,-0.02,-0.02,-0.02,-0.04,-0.045,-0.045,-0.055,-0.06,-0.07,-0.085,-0.1,-0.145,-0.175,-0.195,-0.225,-0.235,-0.25,-0.385,null,null,null,-0.4,-0.275,-0.275,-0.255,-0.175,-0.165,-0.15,-0.13,-0.1,-0.05,-0.03,-0.015,-0.015,-0.02,-0.02,-0.02,-0.03,-0.035,-0.035,-0.04,-0.04,-0.045,-0.045,-0.04,-0.025,-0.025,-0.035,-0.03,-0.035,-0.055,-0.065,-0.065,-0.075,-0.075,-0.08,-0.095,-0.13,-0.215,-0.235,-0.24,-0.25,-0.255,-0.395,null,null,null,null,-0.4,-0.28,-0.28,-0.28,-0.27,-0.27,-0.26,-0.19,-0.155,-0.11,-0.08,-0.065,-0.05,-0.075,-0.075,-0.06,-0.05,-0.045,-0.05,-0.1,-0.07,-0.055,-0.055,-0.05,-0.045,-0.045,-0.05,-0.05,-0.055,-0.075,-0.09,-0.08,-0.085,-0.095,-0.1,-0.13,-0.17,-0.24,-0.25,-0.255,-0.255,-0.265,-0.42,null,null,null,null,-0.405,-0.285,-0.28,-0.28,-0.28,-0.285,-0.285,-0.275,-0.26,-0.17,-0.125,-0.095,-0.095,-0.105,-0.085,-0.06,-0.05,-0.045,-0.08,-0.335,-0.1,-0.075,-0.075,-0.065,-0.06,-0.065,-0.075,-0.075,-0.085,-0.1,-0.115,-0.115,-0.125,-0.13,-0.125,-0.185,-0.245,-0.265,-0.27,-0.26,-0.26,-0.28,-0.44,null,null,null,-0.405,-0.295,-0.285,-0.28,-0.28,-0.28,-0.28,-0.285,-0.285,-0.285,-0.265,-0.185,-0.14,-0.12,-0.125,-0.09,-0.06,-0.045,-0.03,-0.04,-0.09,-0.065,-0.07,-0.09,-0.085,-0.085,-0.11,-0.11,-0.1,-0.13,-0.145,-0.145,-0.14,-0.155,-0.19,-0.185,-0.255,-0.275,-0.275,-0.27,-0.265,-0.27,-0.325,-0.455,null,null,null,-0.405,-0.29,-0.285,-0.28,-0.275,-0.275,-0.28,-0.28,-0.285,-0.285,-0.285,-0.275,-0.26,-0.16,-0.145,-0.095,-0.065,-0.035,-0.02,-0.02,-0.035,-0.055,-0.075,-0.105,-0.11,-0.13,-0.14,-0.135,-0.14,-0.195,-0.235,-0.225,-0.225,-0.25,-0.275,-0.275,-0.28,-0.28,-0.275,-0.27,-0.265,-0.28,-0.335,-0.46,null,null,null,null,-0.405,-0.28,-0.275,-0.275,-0.275,-0.275,-0.275,-0.28,-0.285,-0.285,-0.285,-0.28,-0.215,-0.18,-0.09,-0.06,-0.03,-0.01,-0.01,-0.02,-0.05,-0.075,-0.12,-0.135,-0.17,-0.195,-0.18,-0.2,-0.265,-0.285,-0.29,-0.29,-0.29,-0.285,-0.285,-0.28,-0.28,-0.275,-0.27,-0.27,-0.29,-0.35,-0.47,null,null,null,null,-0.405,-0.28,-0.275,-0.27,-0.27,-0.275,-0.275,-0.28,-0.285,-0.285,-0.285,-0.285,-0.275,-0.235,-0.09,-0.045,-0.005,0.03,0.035,0.015,-0.025,-0.07,-0.165,-0.18,-0.24,-0.245,-0.245,-0.28,-0.295,-0.295,-0.295,-0.295,-0.29,-0.285,-0.28,-0.28,-0.275,-0.275,-0.275,-0.275,-0.31,-0.375,-0.48,null,null,null,null,-0.405,-0.275,-0.27,-0.265,-0.27,-0.275,-0.275,-0.28,-0.285,-0.285,-0.285,-0.285,-0.255,-0.15,-0.08,-0.01,0.025,0.06,0.06,0.045,0.025,-0.065,-0.33,-0.275,-0.275,-0.28,-0.29,-0.295,-0.295,-0.29,-0.29,-0.29,-0.28,-0.28,-0.28,-0.28,-0.275,-0.275,-0.275,-0.28,-0.32,-0.375,-0.48,null,null,null,null,-0.4,-0.27,-0.265,-0.265,-0.27,-0.275,-0.275,-0.28,-0.28,-0.285,-0.285,-0.275,-0.21,-0.115,-0.045,0.01,0.035,0.06,0.06,0.055,0.04,-0.015,-0.155,-0.265,-0.29,-0.29,-0.29,-0.29,-0.29,-0.285,-0.285,-0.285,-0.28,-0.275,-0.275,-0.275,-0.275,-0.27,-0.275,-0.28,-0.305,-0.375,-0.47,null,null,null,null,-0.4,-0.27,-0.265,-0.265,-0.265,-0.27,-0.275,-0.28,-0.28,-0.28,-0.285,-0.265,-0.145,-0.095,-0.02,0.02,0.05,0.065,0.07,0.065,0.045,-0.005,-0.09,-0.16,-0.275,-0.29,-0.29,-0.29,-0.285,-0.285,-0.285,-0.28,-0.275,-0.275,-0.275,-0.275,-0.275,-0.27,-0.27,-0.28,-0.305,-0.37,-0.475,null,null,null,-0.4,-0.28,-0.27,-0.265,-0.265,-0.265,-0.27,-0.27,-0.275,-0.275,-0.275,-0.28,-0.245,-0.12,-0.085,-0.025,0.02,0.045,0.065,0.075,0.065,0.045,0.005,-0.06,-0.13,-0.25,-0.285,-0.28,-0.285,-0.28,-0.28,-0.28,-0.275,-0.275,-0.275,-0.27,-0.275,-0.275,-0.27,-0.27,-0.28,-0.31,-0.355,-0.47,null,null,null,null,-0.405,-0.27,-0.265,-0.26,-0.26,-0.265,-0.265,-0.27,-0.275,-0.275,-0.26,-0.13,-0.09,-0.065,-0.02,0.02,0.04,0.065,0.075,0.07,0.045,0.01,-0.025,-0.08,-0.13,-0.26,-0.28,-0.28,-0.28,-0.28,-0.275,-0.275,-0.275,-0.27,-0.27,-0.27,-0.27,-0.265,-0.27,-0.275,-0.3,-0.35,-0.455,null,null,null,null,-0.41,-0.285,-0.265,-0.26,-0.26,-0.26,-0.265,-0.27,-0.27,-0.27,-0.255,-0.11,-0.075,-0.05,-0.01,0.02,0.035,0.05,0.07,0.07,0.04,0.02,-0.015,-0.055,-0.09,-0.23,-0.27,-0.275,-0.275,-0.275,-0.27,-0.265,-0.265,-0.27,-0.27,-0.265,-0.265,-0.265,-0.265,-0.27,-0.285,-0.325,-0.435,null,null,null,null,-0.415,-0.305,-0.275,-0.265,-0.26,-0.26,-0.26,-0.27,-0.27,-0.27,-0.25,-0.095,-0.055,-0.035,-0.005,0.025,0.045,0.05,0.06,0.055,0.04,0.03,0.005,-0.02,-0.065,-0.125,-0.255,-0.27,-0.27,-0.27,-0.27,-0.265,-0.265,-0.27,-0.27,-0.265,-0.265,-0.265,-0.265,-0.265,-0.27,-0.305,-0.435,null,null,null,null,-0.425,-0.325,-0.295,-0.27,-0.265,-0.26,-0.26,-0.265,-0.27,-0.27,-0.25,-0.09,-0.045,-0.02,-0.005,0.025,0.045,0.05,0.05,0.045,0.045,0.04,0.025,0.0,-0.055,-0.12,-0.255,-0.27,-0.27,-0.27,-0.265,-0.26,-0.265,-0.265,-0.27,-0.265,-0.26,-0.26,-0.265,-0.265,-0.27,-0.295,-0.425,null,null,null,null,-0.44,-0.345,-0.315,-0.3,-0.275,-0.27,-0.265,-0.27,-0.27,-0.27,-0.25,-0.105,-0.04,-0.01,0.0,0.01,0.03,0.045,0.045,0.05,0.055,0.05,0.035,0.01,-0.065,-0.23,-0.265,-0.27,-0.27,-0.265,-0.26,-0.26,-0.265,-0.265,-0.265,-0.26,-0.26,-0.26,-0.26,-0.26,-0.265,-0.29,-0.325,-0.42,null,null,null,-0.45,-0.38,-0.34,-0.32,-0.295,-0.29,-0.28,-0.28,-0.275,-0.27,-0.27,-0.23,-0.055,-0.005,0.01,0.015,0.025,0.035,0.05,0.055,0.055,0.05,0.04,0.0,-0.11,-0.255,-0.265,-0.27,-0.27,-0.265,-0.265,-0.26,-0.26,-0.265,-0.265,-0.26,-0.26,-0.26,-0.26,-0.26,-0.265,-0.285,-0.315,-0.42,null,null,null,null,-0.47,-0.455,-0.36,-0.325,-0.32,-0.305,-0.3,-0.29,-0.28,-0.28,-0.26,-0.08,-0.01,0.01,0.015,0.025,0.035,0.045,0.055,0.055,0.045,0.03,-0.05,-0.135,-0.255,-0.27,-0.27,-0.265,-0.265,-0.26,-0.26,-0.26,-0.265,-0.265,-0.26,-0.26,-0.26,-0.26,-0.26,-0.265,-0.285,-0.32,-0.405,null,null,null,null,null,null,-0.47,-0.375,-0.35,-0.34,-0.33,-0.325,-0.32,-0.295,-0.28,-0.16,-0.05,-0.015,0.0,0.015,0.03,0.04,0.045,0.035,0.025,0.0,-0.12,-0.215,-0.265,-0.27,-0.27,-0.265,-0.265,-0.26,-0.26,-0.26,-0.265,-0.265,-0.26,-0.26,-0.265,-0.265,-0.265,-0.285,-0.315,-0.335,-0.39,null,null,null,null,null,null,null,-0.465,-0.47,-0.395,-0.37,-0.355,-0.365,-0.335,-0.335,-0.31,-0.13,-0.065,-0.05,-0.01,0.005,0.015,0.025,0.02,-0.005,-0.1,-0.255,-0.27,-0.27,-0.27,-0.27,-0.265,-0.265,-0.26,-0.26,-0.26,-0.265,-0.27,-0.265,-0.27,-0.275,-0.28,-0.29,-0.405,-0.39,-0.39,null,null,null,null,null,null,null,null,null,null,-0.475,-0.465,-0.46,-0.47,-0.48,-0.55,-0.525,-0.39,-0.18,-0.14,-0.065,-0.035,-0.03,-0.04,-0.065,-0.165,-0.265,-0.315,-0.31,-0.29,-0.29,-0.285,-0.27,-0.275,-0.29,-0.275,-0.27,-0.28,-0.305,-0.3,-0.31,-0.43,-0.43,-0.42,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.575,-0.565,-0.545,-0.525,-0.14,-0.085,-0.08,-0.12,-0.185,-0.47,-0.4,-0.435,-0.55,-0.5,-0.485,-0.335,-0.3,-0.355,-0.485,-0.34,-0.32,-0.335,-0.455,-0.49,-0.43,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.37,-0.095,-0.155,-0.42,-0.47,-0.56,-0.5,-0.52,null,null,null,-0.46,-0.305,-0.365,-0.545,-0.455,-0.44,-0.455,-0.525,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.375,-0.505,-0.54,-0.545,null,null,null,null,null,null,-0.46,-0.44,-0.475,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null],"back":[null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.25,-0.25,-0.25,-0.245,-0.24,-0.24,-0.22,-0.22,-0.22,-0.225,-0.235,-0.245,-0.24,-0.235,-0.22,-0.24,-0.24,-0.23,-0.225,-0.235,-0.245,-0.24,-0.245,-0.245,-0.25,-0.25,-0.25,-0.25,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.25,-0.49,-0.49,-0.485,-0.485,-0.445,-0.15,-0.105,-0.085,-0.13,-0.34,-0.455,-0.42,-0.43,-0.19,-0.43,-0.445,-0.295,-0.135,-0.355,-0.47,-0.475,-0.465,-0.48,-0.485,-0.49,-0.495,-0.25,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.25,-0.49,-0.49,-0.485,-0.475,-0.46,-0.435,-0.32,-0.285,-0.09,-0.325,-0.415,-0.47,-0.475,-0.48,-0.43,-0.455,-0.39,-0.1,-0.08,-0.37,-0.455,-0.435,-0.26,-0.42,-0.47,-0.49,-0.495,-0.25,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.25,-0.49,-0.49,-0.48,-0.39,-0.285,-0.255,-0.155,-0.325,-0.145,-0.435,-0.48,-0.48,-0.44,-0.47,-0.4,-0.39,-0.385,-0.13,-0.185,-0.42,-0.46,-0.45,-0.26,-0.4,-0.47,-0.49,-0.25,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.25,-0.495,-0.49,-0.475,-0.44,-0.45,-0.445,-0.47,-0.45,-0.485,-0.49,-0.485,-0.435,-0.46,-0.45,-0.45,-0.47,-0.445,-0.45,-0.485,-0.485,-0.47,-0.425,-0.295,-0.425,-0.49,-0.25,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.25,-0.495,-0.495,-0.49,-0.49,-0.485,-0.49,-0.49,-0.49,-0.49,-0.49,-0.49,-0.48,-0.48,-0.47,-0.445,-0.485,-0.49,-0.485,-0.485,-0.475,-0.43,-0.43,-0.435,-0.475,-0.49,-0.27,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.25,-0.49,-0.49,-0.49,-0.49,-0.5,-0.505,-0.495,-0.495,-0.49,-0.49,-0.49,-0.49,-0.48,-0.43,-0.475,-0.49,-0.495,-0.49,-0.475,-0.435,-0.475,-0.485,-0.485,-0.49,-0.495,-0.495,-0.275,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.275,-0.5,-0.495,-0.5,-0.5,-0.505,-0.515,-0.525,-0.525,-0.52,-0.505,-0.51,-0.51,-0.505,-0.51,-0.505,-0.51,-0.52,-0.52,-0.52,-0.515,-0.5,-0.505,-0.51,-0.505,-0.5,-0.495,-0.49,-0.485,-0.27,-0.25,-0.24,-0.21,-0.21,-0.235,-0.225,null,null,null,null,null,-0.19,-0.215,-0.24,-0.245,-0.27,-0.27,-0.535,-0.535,-0.535,-0.535,-0.54,-0.545,-0.55,-0.55,-0.55,-0.55,-0.55,-0.545,-0.545,-0.545,-0.54,-0.54,-0.535,-0.535,-0.535,-0.53,-0.525,-0.525,-0.52,-0.52,-0.515,-0.51,-0.505,-0.495,-0.495,-0.485,-0.47,-0.45,-0.435,-0.42,-0.39,-0.36,-0.15,null,null,null,null,-0.235,-0.395,-0.435,-0.47,-0.505,-0.53,-0.54,-0.555,-0.56,-0.56,-0.565,-0.565,-0.57,-0.57,-0.57,-0.57,-0.57,-0.57,-0.565,-0.56,-0.56,-0.555,-0.55,-0.55,-0.545,-0.54,-0.54,-0.535,-0.53,-0.53,-0.525,-0.52,-0.51,-0.51,-0.5,-0.495,-0.485,-0.475,-0.455,-0.445,-0.42,-0.38,-0.125,null,null,null,null,-0.245,-0.425,-0.455,-0.49,-0.525,-0.54,-0.555,-0.565,-0.565,-0.575,-0.58,-0.58,-0.58,-0.58,-0.58,-0.58,-0.58,-0.58,-0.575,-0.57,-0.565,-0.565,-0.56,-0.555,-0.55,-0.55,-0.55,-0.545,-0.54,-0.535,-0.53,-0.53,-0.525,-0.515,-0.505,-0.5,-0.495,-0.485,-0.47,-0.455,-0.435,-0.4,-0.145,null,null,null,null,-0.235,-0.435,-0.47,-0.5,-0.53,-0.55,-0.565,-0.575,-0.58,-0.58,-0.585,-0.59,-0.59,-0.59,-0.59,-0.59,-0.59,-0.59,-0.59,-0.585,-0.58,-0.575,-0.57,-0.565,-0.56,-0.555,-0.555,-0.555,-0.55,-0.545,-0.54,-0.54,-0.535,-0.525,-0.515,-0.51,-0.505,-0.495,-0.48,-0.465,-0.45,-0.415,-0.14,null,null,null,null,-0.23,-0.44,-0.485,-0.515,-0.535,-0.555,-0.57,-0.58,-0.585,-0.59,-0.595,-0.595,-0.595,-0.595,-0.595,-0.595,-0.595,-0.595,-0.595,-0.595,-0.595,-0.59,-0.585,-0.58,-0.575,-0.57,-0.565,-0.56,-0.555,-0.555,-0.55,-0.54,-0.535,-0.53,-0.525,-0.52,-0.51,-0.5,-0.49,-0.48,-0.46,-0.415,-0.08,null,null,null,null,-0.23,-0.465,-0.495,-0.52,-0.54,-0.56,-0.575,-0.58,-0.585,-0.595,-0.6,-0.6,-0.6,-0.605,-0.6,-0.6,-0.6,-0.6,-0.6,-0.6,-0.6,-0.6,-0.59,-0.585,-0.585,-0.58,-0.575,-0.57,-0.565,-0.56,-0.555,-0.55,-0.545,-0.54,-0.53,-0.53,-0.52,-0.515,-0.505,-0.495,-0.47,-0.44,-0.15,null,null,null,null,-0.235,-0.475,-0.5,-0.525,-0.545,-0.565,-0.575,-0.585,-0.59,-0.6,-0.605,-0.605,-0.605,-0.61,-0.61,-0.605,-0.605,-0.605,-0.605,-0.605,-0.605,-0.605,-0.6,-0.595,-0.59,-0.585,-0.585,-0.575,-0.57,-0.57,-0.565,-0.56,-0.555,-0.55,-0.545,-0.535,-0.525,-0.52,-0.515,-0.5,-0.475,-0.45,-0.16,null,null,null,null,-0.245,-0.49,-0.515,-0.535,-0.55,-0.565,-0.575,-0.585,-0.595,-0.6,-0.61,-0.61,-0.615,-0.615,-0.615,-0.61,-0.61,-0.61,-0.61,-0.605,-0.605,-0.605,-0.605,-0.6,-0.6,-0.595,-0.595,-0.59,-0.585,-0.575,-0.57,-0.565,-0.56,-0.555,-0.55,-0.545,-0.535,-0.53,-0.52,-0.51,-0.49,-0.46,-0.165,null,null,null,null,-0.265,-0.51,-0.525,-0.54,-0.55,-0.565,-0.58,-0.585,-0.595,-0.605,-0.61,-0.615,-0.62,-0.615,-0.615,-0.615,-0.615,-0.615,-0.61,-0.61,-0.61,-0.61,-0.605,-0.605,-0.605,-0.605,-0.6,-0.6,-0.595,-0.59,-0.585,-0.575,-0.57,-0.565,-0.56,-0.555,-0.545,-0.54,-0.53,-0.52,-0.5,-0.465,-0.13,null,null,null,null,-0.28,-0.515,-0.53,-0.545,-0.555,-0.57,-0.58,-0.585,-0.595,-0.605,-0.61,-0.615,-0.62,-0.62,-0.615,-0.615,-0.615,-0.615,-0.615,-0.615,-0.615,-0.61,-0.61,-0.61,-0.61,-0.61,-0.605,-0.605,-0.6,-0.6,-0.595,-0.585,-0.58,-0.575,-0.57,-0.565,-0.555,-0.545,-0.54,-0.53,-0.51,-0.475,-0.125,null,null,null,null,-0.295,-0.52,-0.53,-0.55,-0.555,-0.57,-0.58,-0.59,-0.6,-0.61,-0.61,-0.615,-0.615,-0.62,-0.62,-0.615,-0.615,-0.615,-0.615,-0.615,-0.615,-0.61,-0.61,-0.61,-0.61,-0.61,-0.61,-0.61,-0.605,-0.605,-0.6,-0.595,-0.59,-0.585,-0.58,-0.57,-0.565,-0.555,-0.545,-0.54,-0.52,-0.48,-0.125,null,null,null,null,-0.305,-0.52,-0.53,-0.55,-0.555,-0.565,-0.58,-0.59,-0.6,-0.605,-0.61,-0.615,-0.615,-0.615,-0.615,-0.615,-0.615,-0.62,-0.615,-0.615,-0.615,-0.615,-0.61,-0.615,-0.615,-0.615,-0.61,-0.615,-0.61,-0.605,-0.61,-0.605,-0.6,-0.6,-0.595,-0.585,-0.575,-0.565,-0.555,-0.545,-0.525,-0.495,-0.175,null,null,null,null,-0.32,-0.52,-0.53,-0.545,-0.555,-0.565,-0.575,-0.585,-0.595,-0.605,-0.61,-0.615,-0.615,-0.615,-0.62,-0.62,-0.62,-0.62,-0.615,-0.615,-0.615,-0.615,-0.615,-0.615,-0.62,-0.615,-0.615,-0.615,-0.615,-0.61,-0.61,-0.615,-0.615,-0.61,-0.605,-0.595,-0.585,-0.575,-0.565,-0.555,-0.535,-0.505,-0.155,null,null,null,-0.34,-0.515,-0.525,-0.535,-0.54,-0.55,-0.565,-0.575,-0.585,-0.595,-0.605,-0.615,-0.62,-0.615,-0.615,-0.62,-0.62,-0.62,-0.62,-0.615,-0.615,-0.615,-0.615,-0.615,-0.615,-0.62,-0.615,-0.615,-0.615,-0.615,-0.615,-0.615,-0.615,-0.62,-0.62,-0.615,-0.61,-0.6,-0.585,-0.575,-0.56,-0.545,-0.52,-0.44,-0.17,null,null,-0.45,-0.52,-0.525,-0.53,-0.54,-0.55,-0.56,-0.57,-0.585,-0.595,-0.61,-0.615,-0.62,-0.62,-0.62,-0.62,-0.62,-0.62,-0.615,-0.615,-0.62,-0.62,-0.62,-0.62,-0.62,-0.62,-0.615,-0.615,-0.615,-0.615,-0.62,-0.62,-0.625,-0.625,-0.625,-0.625,-0.62,-0.615,-0.6,-0.59,-0.575,-0.555,-0.53,-0.215,null,null,null,-0.455,-0.515,-0.525,-0.53,-0.54,-0.55,-0.56,-0.575,-0.585,-0.6,-0.61,-0.615,-0.62,-0.62,-0.62,-0.62,-0.62,-0.62,-0.62,-0.62,-0.62,-0.625,-0.62,-0.62,-0.615,-0.615,-0.615,-0.615,-0.615,-0.62,-0.62,-0.625,-0.625,-0.63,-0.63,-0.63,-0.625,-0.62,-0.61,-0.6,-0.585,-0.565,-0.545,-0.255,null,null,null,-0.4,-0.515,-0.52,-0.53,-0.54,-0.55,-0.56,-0.575,-0.585,-0.595,-0.605,-0.615,-0.615,-0.615,-0.615,-0.62,-0.62,-0.62,-0.62,-0.62,-0.62,-0.62,-0.62,-0.62,-0.62,-0.615,-0.615,-0.615,-0.615,-0.62,-0.62,-0.625,-0.63,-0.635,-0.635,-0.635,-0.63,-0.625,-0.62,-0.61,-0.595,-0.57,-0.55,-0.28,null,null,null,-0.375,-0.51,-0.525,-0.53,-0.54,-0.55,-0.56,-0.575,-0.58,-0.59,-0.605,-0.61,-0.615,-0.62,-0.62,-0.62,-0.62,-0.62,-0.62,-0.62,-0.625,-0.625,-0.625,-0.625,-0.625,-0.62,-0.62,-0.62,-0.62,-0.62,-0.625,-0.625,-0.63,-0.635,-0.635,-0.635,-0.635,-0.63,-0.625,-0.615,-0.595,-0.575,-0.55,-0.3,null,null,null,null,-0.39,-0.525,-0.54,-0.545,-0.555,-0.56,-0.57,-0.58,-0.59,-0.6,-0.615,-0.62,-0.62,-0.62,-0.625,-0.625,-0.62,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.63,-0.63,-0.625,-0.625,-0.625,-0.625,-0.63,-0.635,-0.64,-0.64,-0.64,-0.64,-0.635,-0.625,-0.62,-0.6,-0.575,-0.55,-0.345,null,null,null,null,-0.395,-0.525,-0.535,-0.545,-0.55,-0.56,-0.57,-0.58,-0.59,-0.605,-0.615,-0.62,-0.62,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.63,-0.625,-0.625,-0.625,-0.625,-0.63,-0.63,-0.63,-0.63,-0.63,-0.635,-0.64,-0.64,-0.645,-0.645,-0.645,-0.64,-0.63,-0.62,-0.605,-0.58,-0.55,-0.525,-0.375,null,null,null,-0.395,-0.53,-0.535,-0.545,-0.555,-0.565,-0.575,-0.585,-0.595,-0.605,-0.615,-0.62,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.63,-0.63,-0.625,-0.625,-0.625,-0.625,-0.63,-0.63,-0.63,-0.63,-0.63,-0.635,-0.645,-0.64,-0.645,-0.645,-0.645,-0.64,-0.635,-0.625,-0.6,-0.58,-0.55,-0.525,-0.385,null,null,null,-0.4,-0.525,-0.535,-0.55,-0.555,-0.565,-0.575,-0.585,-0.595,-0.605,-0.615,-0.62,-0.625,-0.625,-0.625,-0.63,-0.63,-0.625,-0.625,-0.63,-0.63,-0.63,-0.625,-0.625,-0.625,-0.63,-0.63,-0.625,-0.625,-0.63,-0.635,-0.64,-0.645,-0.645,-0.645,-0.645,-0.645,-0.64,-0.63,-0.6,-0.575,-0.545,-0.395,null,null,null,null,-0.4,-0.525,-0.54,-0.55,-0.56,-0.565,-0.575,-0.585,-0.595,-0.605,-0.615,-0.62,-0.625,-0.625,-0.625,-0.63,-0.63,-0.63,-0.63,-0.63,-0.635,-0.63,-0.63,-0.63,-0.625,-0.63,-0.625,-0.625,-0.63,-0.63,-0.635,-0.645,-0.645,-0.65,-0.65,-0.645,-0.645,-0.635,-0.625,-0.605,-0.575,-0.545,-0.42,null,null,null,null,-0.405,-0.53,-0.54,-0.55,-0.56,-0.565,-0.575,-0.585,-0.595,-0.605,-0.62,-0.62,-0.62,-0.625,-0.625,-0.625,-0.625,-0.63,-0.63,-0.63,-0.63,-0.63,-0.63,-0.63,-0.625,-0.625,-0.625,-0.625,-0.625,-0.63,-0.635,-0.645,-0.65,-0.65,-0.65,-0.65,-0.645,-0.64,-0.62,-0.605,-0.575,-0.545,-0.44,null,null,null,-0.405,-0.52,-0.53,-0.545,-0.55,-0.56,-0.565,-0.575,-0.585,-0.595,-0.605,-0.62,-0.62,-0.62,-0.62,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.62,-0.62,-0.625,-0.625,-0.63,-0.63,-0.64,-0.645,-0.65,-0.65,-0.65,-0.645,-0.64,-0.625,-0.6,-0.575,-0.545,-0.455,null,null,null,-0.405,-0.52,-0.53,-0.54,-0.55,-0.555,-0.565,-0.58,-0.585,-0.595,-0.605,-0.615,-0.62,-0.625,-0.625,-0.625,-0.625,-0.625,-0.62,-0.62,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.63,-0.635,-0.645,-0.65,-0.65,-0.65,-0.65,-0.645,-0.64,-0.625,-0.6,-0.57,-0.54,-0.46,null,null,null,null,-0.405,-0.53,-0.54,-0.545,-0.555,-0.565,-0.58,-0.585,-0.6,-0.605,-0.615,-0.62,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.63,-0.63,-0.63,-0.635,-0.645,-0.65,-0.645,-0.65,-0.65,-0.645,-0.635,-0.615,-0.59,-0.57,-0.54,-0.47,null,null,null,null,-0.405,-0.53,-0.54,-0.55,-0.555,-0.565,-0.58,-0.585,-0.6,-0.605,-0.615,-0.62,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.63,-0.63,-0.625,-0.625,-0.625,-0.625,-0.625,-0.63,-0.63,-0.63,-0.63,-0.63,-0.635,-0.645,-0.645,-0.645,-0.645,-0.645,-0.64,-0.63,-0.615,-0.595,-0.575,-0.55,-0.48,null,null,null,null,-0.405,-0.535,-0.54,-0.55,-0.56,-0.57,-0.58,-0.585,-0.595,-0.6,-0.61,-0.615,-0.62,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.63,-0.625,-0.625,-0.625,-0.625,-0.625,-0.63,-0.63,-0.63,-0.63,-0.63,-0.635,-0.64,-0.64,-0.64,-0.64,-0.635,-0.63,-0.62,-0.605,-0.595,-0.575,-0.55,-0.48,null,null,null,null,-0.4,-0.53,-0.54,-0.545,-0.56,-0.57,-0.58,-0.585,-0.595,-0.6,-0.61,-0.62,-0.62,-0.625,-0.625,-0.625,-0.63,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.63,-0.63,-0.63,-0.63,-0.635,-0.635,-0.635,-0.635,-0.635,-0.63,-0.625,-0.615,-0.605,-0.59,-0.57,-0.545,-0.47,null,null,null,null,-0.4,-0.53,-0.54,-0.545,-0.555,-0.565,-0.575,-0.58,-0.59,-0.6,-0.61,-0.615,-0.625,-0.625,-0.625,-0.625,-0.63,-0.63,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.63,-0.63,-0.63,-0.63,-0.63,-0.63,-0.635,-0.635,-0.63,-0.625,-0.625,-0.615,-0.605,-0.6,-0.585,-0.57,-0.55,-0.475,null,null,null,-0.4,-0.515,-0.53,-0.54,-0.545,-0.555,-0.565,-0.57,-0.58,-0.585,-0.6,-0.61,-0.61,-0.62,-0.625,-0.625,-0.625,-0.63,-0.63,-0.63,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.63,-0.63,-0.625,-0.63,-0.63,-0.635,-0.635,-0.63,-0.625,-0.62,-0.615,-0.61,-0.6,-0.595,-0.585,-0.57,-0.55,-0.47,null,null,null,null,-0.405,-0.525,-0.535,-0.545,-0.555,-0.56,-0.57,-0.58,-0.59,-0.595,-0.605,-0.615,-0.62,-0.625,-0.625,-0.625,-0.625,-0.63,-0.63,-0.63,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.63,-0.635,-0.635,-0.63,-0.625,-0.615,-0.61,-0.605,-0.6,-0.595,-0.58,-0.56,-0.535,-0.455,null,null,null,null,-0.41,-0.52,-0.535,-0.545,-0.555,-0.56,-0.565,-0.575,-0.585,-0.59,-0.605,-0.61,-0.615,-0.62,-0.62,-0.625,-0.625,-0.63,-0.63,-0.625,-0.625,-0.625,-0.63,-0.625,-0.625,-0.625,-0.625,-0.63,-0.63,-0.63,-0.63,-0.635,-0.63,-0.625,-0.615,-0.61,-0.605,-0.595,-0.585,-0.575,-0.555,-0.535,-0.435,null,null,null,null,-0.415,-0.51,-0.53,-0.545,-0.555,-0.56,-0.565,-0.575,-0.585,-0.59,-0.6,-0.605,-0.61,-0.62,-0.62,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.63,-0.63,-0.63,-0.63,-0.63,-0.63,-0.62,-0.615,-0.605,-0.6,-0.595,-0.58,-0.565,-0.545,-0.53,-0.435,null,null,null,null,-0.425,-0.505,-0.53,-0.54,-0.55,-0.555,-0.565,-0.575,-0.58,-0.59,-0.595,-0.605,-0.61,-0.615,-0.62,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.62,-0.61,-0.605,-0.595,-0.59,-0.575,-0.57,-0.545,-0.525,-0.425,null,null,null,null,-0.44,-0.51,-0.53,-0.54,-0.545,-0.555,-0.565,-0.575,-0.58,-0.585,-0.59,-0.6,-0.605,-0.61,-0.615,-0.62,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.62,-0.615,-0.61,-0.6,-0.595,-0.585,-0.575,-0.57,-0.55,-0.525,-0.505,-0.42,null,null,null,-0.45,-0.51,-0.525,-0.535,-0.545,-0.555,-0.56,-0.57,-0.575,-0.58,-0.59,-0.595,-0.605,-0.605,-0.61,-0.62,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.62,-0.625,-0.625,-0.625,-0.625,-0.62,-0.62,-0.615,-0.61,-0.61,-0.605,-0.59,-0.58,-0.57,-0.555,-0.54,-0.525,-0.495,-0.42,null,null,null,null,-0.47,-0.455,-0.535,-0.54,-0.55,-0.56,-0.565,-0.57,-0.58,-0.585,-0.595,-0.6,-0.605,-0.61,-0.61,-0.62,-0.625,-0.63,-0.63,-0.625,-0.625,-0.625,-0.625,-0.625,-0.62,-0.625,-0.625,-0.625,-0.62,-0.62,-0.615,-0.61,-0.61,-0.61,-0.605,-0.585,-0.575,-0.56,-0.55,-0.535,-0.52,-0.485,-0.405,null,null,null,null,null,null,-0.47,-0.54,-0.545,-0.55,-0.565,-0.57,-0.575,-0.58,-0.585,-0.595,-0.6,-0.605,-0.61,-0.61,-0.62,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.62,-0.62,-0.62,-0.62,-0.615,-0.615,-0.61,-0.61,-0.61,-0.605,-0.6,-0.575,-0.56,-0.55,-0.54,-0.525,-0.505,-0.45,-0.39,null,null,null,null,null,null,null,-0.465,-0.47,-0.55,-0.555,-0.565,-0.575,-0.58,-0.585,-0.59,-0.59,-0.6,-0.605,-0.605,-0.605,-0.61,-0.61,-0.615,-0.62,-0.62,-0.62,-0.615,-0.61,-0.61,-0.605,-0.615,-0.61,-0.605,-0.605,-0.605,-0.6,-0.595,-0.585,-0.57,-0.56,-0.545,-0.52,-0.405,-0.39,-0.39,null,null,null,null,null,null,null,null,null,null,-0.475,-0.465,-0.46,-0.47,-0.48,-0.55,-0.585,-0.59,-0.595,-0.595,-0.595,-0.6,-0.6,-0.6,-0.605,-0.61,-0.595,-0.6,-0.6,-0.595,-0.59,-0.59,-0.595,-0.595,-0.595,-0.59,-0.59,-0.585,-0.585,-0.575,-0.555,-0.43,-0.43,-0.42,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.575,-0.565,-0.545,-0.525,-0.595,-0.59,-0.585,-0.585,-0.585,-0.585,-0.585,-0.59,-0.55,-0.5,-0.485,-0.58,-0.575,-0.58,-0.58,-0.56,-0.56,-0.575,-0.575,-0.49,-0.43,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.37,-0.59,-0.58,-0.58,-0.58,-0.56,-0.5,-0.52,null,null,null,-0.46,-0.575,-0.58,-0.545,-0.455,-0.44,-0.455,-0.525,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.375,-0.505,-0.54,-0.545,null,null,null,null,null,null,-0.46,-0.44,-0.475,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null]};
if(typeof module!=='undefined'&&module.exports)module.exports=shape;else root.ParkYeseninShape=shape;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-scanned-landmarks.js ===
// Lightweight solid landmarks adapted from the user's October 27 scans.
(function(root){
'use strict';
const Shape=typeof module!=='undefined'&&module.exports?require('./park-yesenin-shape.js'):root.ParkYeseninShape;
const barriers={start:[43.6,-396.2],step:[-5.1,1.05],count:11,height:1.06,radius:.022,footRadius:.44};
// The user's panorama/map places the relief south of the east cross path, facing NNW.
const yesenin={at:[98,-234],yaw:2.75,height:3.2,pedestal:[.67,1.94,.52],plaque:[1.5,-.05],
 site:[[-3.2,-1.8],[3.2,-1.8],[3.2,5.2],[1.6,7.8],[-2.1,7.9],[-3.6,5.6]],
 approach:[[-1.7,7.2],[1.8,7.2],[1.2,8.0],[-1.7,8.0]],
 lawn:[[-3.05,3.55],[-1.02,3.55],[-1.02,5.75],[-3.05,5.75]],lamp:[-2.65,6.35]};
function world(u,v){const c=Math.cos(yesenin.yaw),s=Math.sin(yesenin.yaw);return [yesenin.at[0]+c*u-s*v,yesenin.at[1]+s*u+c*v];}
function local(x,z){const c=Math.cos(yesenin.yaw),s=Math.sin(yesenin.yaw),dx=x-yesenin.at[0],dz=z-yesenin.at[1];return [c*dx+s*dz,-s*dx+c*dz];}
function inside(p,x,z){let hit=false;for(let i=0,j=p.length-1;i<p.length;j=i++)if((p[i][1]>z)!==(p[j][1]>z)&&x<(p[j][0]-p[i][0])*(z-p[i][1])/(p[j][1]-p[i][1])+p[i][0])hit=!hit;return hit;}
function inSite(x,z){const p=local(x,z);return inside(yesenin.site,...p)||inside(yesenin.approach,...p);}
function sites(){return Array.from({length:barriers.count},(_,i)=>barriers.start.map((v,k)=>v+barriers.step[k]*i));}
function entries(){
 const row=sites(),c=row[Math.floor(row.length/2)],out=[{id:'plaza-barriers',kind:'plazaBarriers',cx:c[0],cz:c[1],pts:row}];
 out.push({id:'yesenin',kind:'yesenin',cx:yesenin.at[0],cz:yesenin.at[1],yaw:yesenin.yaw},
  {id:'yesenin-site',kind:'yeseninSite',cx:yesenin.at[0],cz:yesenin.at[1],yaw:yesenin.yaw,pts:yesenin.site.map(p=>world(...p))});
 return out;
}
function frame(g,e){
 const c=Math.cos(e.yaw||0),s=Math.sin(e.yaw||0),at=(x,y,z)=>[e.cx+c*x-s*z,y,e.cz+s*x+c*z];
 return {at,beam:(a,b,r,col,mat=2,n=6)=>g.beam(at(...a),at(...b),r,col,mat,n),
  tri:(a,b,c,col,mat=1)=>g.tri(at(...a),at(...b),at(...c),col,mat),
  box:(x,y,z,w,h,d,col,mat=1)=>{
   const p=[[x-w/2,y,z-d/2],[x+w/2,y,z-d/2],[x+w/2,y,z+d/2],[x-w/2,y,z+d/2]],up=p=>[p[0],p[1]+h,p[2]];
   for(let i=0;i<4;i++)g.quad(at(...p[(i+1)%4]),at(...p[i]),at(...up(p[i])),at(...up(p[(i+1)%4])),col,mat);
   g.quad(at(...up(p[0])),at(...up(p[3])),at(...up(p[2])),at(...up(p[1])),col,mat);
  }};
}
function plazaBarriers(g){
 const yaw=Math.atan2(barriers.step[1],barriers.step[0]),red=[.66,.09,.11];
 for(const [cx,cz] of sites())for(const angle of [yaw,yaw+Math.PI/2]){
  const t=frame(g,{cx,cz,yaw:angle}),path=[[-.43,.018,0],[-.18,.96,0]];
  for(let k=1;k<=3;k++){const a=Math.PI-(Math.PI/2)*k/3;path.push([-.10+.08*Math.cos(a),.96+.08*Math.sin(a),0]);}
  path.push([.10,1.04,0]);
  for(let k=1;k<=3;k++){const a=Math.PI/2-(Math.PI/2)*k/3;path.push([.10+.08*Math.cos(a),.96+.08*Math.sin(a),0]);}
  path.push([.43,.018,0]);
  for(let i=1;i<path.length;i++)t.beam(path[i-1],path[i],barriers.radius,red);
 }
}
const glyphs={
 'Е':[[1,1,0,1],[0,1,0,0],[0,0,1,0],[0,.5,.8,.5]],
 'С':[[1,1,0,1],[0,1,0,0],[0,0,1,0]],
 'Н':[[0,0,0,1],[1,0,1,1],[0,.5,1,.5]],
 'И':[[0,0,0,1],[0,0,1,1],[1,1,1,0]]
};
function inscription(t){
 const word='ЕСЕНИН',h=.065,w=.036,gap=.011,start=-(word.length*(w+gap)-gap)/2;
 for(let i=0;i<word.length;i++)for(const [a,b,c,d] of glyphs[word[i]])t.beam([start+i*(w+gap)+a*w,1.59+b*h,.283],[start+i*(w+gap)+c*w,1.59+d*h,.283],.0022,[.40,.40,.36],7,4);
}
function sculpture(g,e){
 const t=frame(g,e),stone=[.83,.82,.76],ivory=[.85,.85,.80];
 t.box(0,0,0,.85,.10,.72,[.63,.63,.57]);
 t.box(0,.10,0,...[yesenin.pedestal[0],yesenin.pedestal[1]-.10,yesenin.pedestal[2]],stone);
 t.box(0,1.92,0,.73,.055,.58,stone);
 t.box(0,1.52,.269,.43,.22,.018,[.77,.77,.70]);
 inscription(t);
 const {width:w,height:h,step,x0,y0,front,back}=Shape;
 const point=(i,surface)=>[x0+(i%w)*step+.02,y0+Math.floor(i/w)*step+1.68,surface[i]+.245];
 function face(indices,surface,reverse){
  if(indices.some(i=>surface[i]===null))return;
  const p=indices.map(i=>point(i,surface));if(reverse)p.reverse();
  t.tri(...p,ivory);
 }
 for(let j=0;j<h-1;j++)for(let i=0;i<w-1;i++){
  const a=j*w+i,b=a+1,c=a+w,d=c+1;
  // Alternate diagonals avoid a repeated vertical staircase across the face.
  const triangles=(i+j)%2?[[a,b,c],[b,d,c]]:[[a,b,d],[a,d,c]];
  for(const triangle of triangles){face(triangle,front,false);face(triangle,back,true);}
 }
}
function site(g,e){
 const t=frame(g,e),stone=[.79,.79,.73],edge=[.60,.60,.54];
 // The low perimeter stops at the open approach to the cross path.
 for(let i=0;i<yesenin.site.length;i++){
  if(i===3)continue;
  const a=yesenin.site[i],b=yesenin.site[(i+1)%yesenin.site.length];
  t.beam([a[0],.055,a[1]],[b[0],.055,b[1]],.055,edge,1,4);
 }
 for(let i=0;i<yesenin.lawn.length;i++){
  const a=yesenin.lawn[i],b=yesenin.lawn[(i+1)%yesenin.lawn.length];
  t.beam([a[0],.045,a[1]],[b[0],.045,b[1]],.035,edge,1,4);
 }
 const [lu,lv]=yesenin.lamp;
 t.beam([lu,.03,lv],[lu,6.05,lv],.055,[.28,.33,.30],2,8);
 t.beam([lu,5.96,lv],[lu+.60,6.20,lv],.038,[.28,.33,.30],2,6);
 t.box(lu+.60,6.16,lv,.48,.10,.23,[.72,.73,.66],2);
 const [x,z]=yesenin.plaque,p=[[-.31,.13],[.31,.13],[.31,.54],[.19,.64],[-.15,.69],[-.31,.57]];
 t.box(x,0,z,.71,.10,.43,[.59,.59,.53]);
 for(let i=1;i<p.length-1;i++){
  t.tri([x+p[0][0],p[0][1],z+.10],[x+p[i][0],p[i][1],z+.10],[x+p[i+1][0],p[i+1][1],z+.10],stone);
  t.tri([x+p[0][0],p[0][1],z-.10],[x+p[i+1][0],p[i+1][1],z-.10],[x+p[i][0],p[i][1],z-.10],stone);
 }
 for(let i=0;i<p.length;i++){
  const a=p[i],b=p[(i+1)%p.length],A=[x+a[0],a[1],z-.10],B=[x+b[0],b[1],z-.10],C=[x+b[0],b[1],z+.10],D=[x+a[0],a[1],z+.10];
  t.tri(A,B,C,stone);t.tri(A,C,D,stone);
 }
 // Shallow inscription strokes preserve the tablet without inventing unreadable text.
 for(let i=0;i<6;i++){const y=.48-i*.046,w=i===5?.20:.43-(i%3)*.035;t.beam([x-w/2,y,z+.104],[x+w/2,y,z+.104],.003,[.44,.44,.39],7,4);}
}
function applySiteGround(cats,park){
 const all=yesenin.site.concat(yesenin.approach).map(p=>world(...p));
 const x0=Math.max(0,Math.floor((Math.min(...all.map(p=>p[0]))-park.x0)/park.mpp)),x1=Math.min(park.w-1,Math.ceil((Math.max(...all.map(p=>p[0]))-park.x0)/park.mpp));
 const z0=Math.max(0,Math.floor((Math.min(...all.map(p=>p[1]))-park.z0)/park.mpp)),z1=Math.min(park.h-1,Math.ceil((Math.max(...all.map(p=>p[1]))-park.z0)/park.mpp));
 for(let iz=z0;iz<=z1;iz++)for(let ix=x0;ix<=x1;ix++){
  const x=park.x0+(ix+.5)*park.mpp,z=park.z0+(iz+.5)*park.mpp;
  if(inSite(x,z)&&![4,5].includes(cats[iz*park.w+ix]&31))cats[iz*park.w+ix]=(inside(yesenin.lawn,...local(x,z))?1:2)|64;
 }
}
function applyGround(cats,park){
 const objects=sites().map(p=>({at:p,r:.48}));
 objects.push({at:yesenin.at,r:.51},{at:world(...yesenin.plaque),r:.40},{at:world(...yesenin.lamp),r:.12});
 for(const {at:[x,z],r} of objects){
  const x0=Math.max(0,Math.floor((x-r-park.x0)/park.mpp)),x1=Math.min(park.w-1,Math.floor((x+r-park.x0)/park.mpp));
  const z0=Math.max(0,Math.floor((z-r-park.z0)/park.mpp)),z1=Math.min(park.h-1,Math.floor((z+r-park.z0)/park.mpp));
  for(let iz=z0;iz<=z1;iz++)for(let ix=x0;ix<=x1;ix++){
   const px=park.x0+(ix+.5)*park.mpp,pz=park.z0+(iz+.5)*park.mpp;
   if(Math.hypot(px-x,pz-z)<=r+park.mpp*.42)cats[iz*park.w+ix]=13|64;
  }
 }
}
function clearsTree(x,z){return inSite(x,z)||Math.hypot(x-yesenin.at[0],z-yesenin.at[1])<1.5;}
const api={barriers,yesenin,sites,entries,plazaBarriers,sculpture,site,world,local,inSite,applySiteGround,applyGround,clearsTree};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkScannedLandmarks=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-yesenin-garden.js ===
// Photo-led footpath loop and shaded seating behind the Yesenin memorial.
(function(root){
'use strict';
const J=typeof module!=='undefined'&&module.exports?require('./park-avenue-junction.js'):root.ParkAvenueJunction;
const K=typeof module!=='undefined'&&module.exports?require('./park-khutorok.js'):root.ParkKhutorok;
const L=typeof module!=='undefined'&&module.exports?require('./park-scanned-landmarks.js'):root.ParkScannedLandmarks;
const C={edge:[.61,.62,.55],steel:[.16,.19,.17],wood:[.36,.27,.17],bark:[.30,.28,.20],leaf:[.22,.37,.17]};
const halfWidth=.88;
const eastNodes=[[118.1,-228],[116.8,-224.8],[115.7,-222.4],[116.8,-216.8],[118.4,-212.4],[115.7,-209.0],[111.3,-209.0]];
const rearNodes=[[100.05,-232.9],[100.9,-226.2],[107.3,-224.2],[115.7,-222.4]];
const westNodes=[[100.05,-232.9],[95.7,-229.1],[91.4,-224.9],[89.4,-219.7],[89.1,-213.7],[92.5,-209.9],[97.0,-209.5]];
const southNodes=[[97.0,-209.5],[100.5,-209.4],[104.4,-209.5],[111.3,-209.0],[123.2,-205.9],[135.9,-196.6]];
function curve(nodes){const out=[];
 for(let i=0;i<nodes.length-1;i++){const a=nodes[Math.max(0,i-1)],b=nodes[i],c=nodes[i+1],d=nodes[Math.min(nodes.length-1,i+2)],n=Math.max(4,Math.ceil(Math.hypot(c[0]-b[0],c[1]-b[1])*2));
  for(let j=0;j<n;j++){const t=j/n,t2=t*t,t3=t2*t;out.push([0,1].map(k=>.5*(2*b[k]+(-a[k]+c[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t2+(-a[k]+3*b[k]-3*c[k]+d[k])*t3)));}
 }return out.concat([nodes.at(-1)]);
}
const paths=[eastNodes,rearNodes,westNodes,southNodes].map(curve);
const junctions=[eastNodes[0],rearNodes[0],eastNodes[2],southNodes[0],southNodes[2],eastNodes.at(-1),southNodes.at(-1)];
const lawn=[[97.7,-232.5],[112,-232.8],[118,-228.1],[115.7,-222.4],[118.4,-212.4],[112.8,-201.8],[95.2,-201.8],[89.1,-213.7],[89.4,-219.7],[95.7,-229.1]];
const pocket=[[103.0,-224.8],[110.2,-223.0],[109.5,-219.4],[102.2,-221.2]];
const westernSquare=[[88.7,-212.5],[97.8,-212.0],[98.0,-205.5],[89.6,-204.3]];
const benches=[[104.0,-222.0,.245],[107.5,-221.1,.245]],bin=[102.8,-223.2];
const bicycle={at:[110.3,-221.8],yaw:.30};
const thickets=[[121.0,-227.0,1.6,2.8,2.1],[120.2,-222.5,1.8,3.1,2.5],[122.5,-218.0,2.1,3.0,2.2],[123.7,-213.8,1.8,2.5,2.0],[104.2,-230.7,1.5,2.0,1.5]];
const groves=[[105.5,-219.0,1.0],[95.3,-222.3,.75]];
const trees=[[107.2,-230.2,16,5.6],[112.7,-215.3,14,5.0],[96.2,-215.3,16.5,5.4],[125.6,-216.2,18,5.3],[91.9,-230.4,17,5.1],[122.8,-212.4,15,4.7]];
const lamps=[[121.0,-230.5],[121.9,-219.4]];
function entries(){return [{id:'yesenin-garden',kind:'yeseninGarden',cx:112,cz:-218,pts:[[87,-235],[139,-235],[139,-195],[87,-195]]}];}
function curbs(g,path){
 for(let i=1;i<path.length;i++){
  const a=path[i-1],b=path[i],mid=[(a[0]+b[0])/2,(a[1]+b[1])/2];if(junctions.some(p=>Math.hypot(mid[0]-p[0],mid[1]-p[1])<1.3)||L.inSite(...mid)||J.inside(westernSquare,...mid))continue;
  const direction=j=>{const a=path[Math.max(0,j-1)],b=path[Math.min(path.length-1,j+1)],n=Math.hypot(b[0]-a[0],b[1]-a[1]);return [-(b[1]-a[1])/n,(b[0]-a[0])/n];},na=direction(i-1),nb=direction(i);
  for(const side of [-1,1]){const at=(p,n,d,y)=>[p[0]+n[0]*side*d,y,p[1]+n[1]*side*d];
   g.quad(at(a,na,halfWidth,.085),at(b,nb,halfWidth,.085),at(b,nb,halfWidth+.07,.085),at(a,na,halfWidth+.07,.085),C.edge,1);
   g.quad(at(a,na,halfWidth,.015),at(b,nb,halfWidth,.015),at(b,nb,halfWidth,.085),at(a,na,halfWidth,.085),C.edge,1);
  }
 }
}
function grove(g,x,z,scale){const t=K.frame(g,x,z),tips=[[-1.8,5.0,-.8],[1.6,5.4,.4],[-.6,6.2,1.8],[.5,6.4,-1.8]];
 for(let i=0;i<tips.length;i++){const p=tips[i].map(v=>v*scale),base=[(i-1.5)*.23,.08,(i%2-.5)*.25],fork=[p[0]*.46,p[1]*.44,p[2]*.46];
  t.beam(base,fork,.14*scale,C.bark,12,7);t.beam(fork,p,.075*scale,C.bark,12,6);
  t.oval(p[0],p[1],p[2],2.1*scale,1.6*scale,1.9*scale,i%2?C.leaf:[.25,.39,.18]);
  t.oval(p[0]*1.25,p[1]-.9*scale,p[2]*1.25,1.3*scale,1.5*scale,1.2*scale,[.20,.34,.16]);
 }
}
function bike(g){const t=K.frame(g,...bicycle.at,bicycle.yaw),dark=[.12,.15,.16],metal=[.57,.59,.52],r=.31;
 for(const u of [-.58,.58]){for(let i=0;i<16;i++){const a=i*Math.PI/8,b=(i+1)*Math.PI/8;t.beam([u+Math.cos(a)*r,.34+Math.sin(a)*r,0],[u+Math.cos(b)*r,.34+Math.sin(b)*r,0],.026,dark,2,5);if(i%2===0)t.beam([u,.34,0],[u+Math.cos(a)*r,.34+Math.sin(a)*r,0],.004,metal,2,4);}}
 const a=[-.58,.34,0],b=[-.19,.37,0],c=[-.27,.84,0],d=[.32,.85,0],e=[.58,.34,0];
 for(const [p,q] of [[a,b],[b,c],[c,a],[c,d],[d,b],[d,e]])t.beam(p,q,.018,[.33,.37,.36],2,5);
 t.box(-.26,.88,0,.27,.04,.12,dark,2);t.beam(d,[.30,1.02,.04],.017,metal,2,5);t.beam([.30,1.02,-.18],[.30,1.02,.18],.017,dark,2,5);
 t.beam(b,[-.13,.24,.13],.011,metal,2,4);t.beam([-.13,.24,.13],[-.03,.24,.13],.014,dark,2,4);t.beam([-.19,.37,-.02],[-.30,.02,-.20],.011,dark,2,4);
}
function build(g){const t=K.frame(g);
 for(const path of paths)curbs(g,path);for(const p of benches)K.bench(g,...p);
 for(const [x,z,rx,h,rz] of thickets){t.oval(x,h*.43,z,rx,h*.43,rz,C.leaf);t.oval(x+.35,h*.74,z-.25,rx*.76,h*.30,rz*.75,[.18,.32,.15]);}
 for(const p of groves)grove(g,...p);bike(g);
 t.box(bin[0],.04,bin[1],.31,.72,.31,[.22,.23,.18],2);
 for(const [x,z] of lamps){t.beam([x,.02,z],[x,5.9,z],.048,[.46,.49,.43],2,8);t.beam([x,5.82,z],[x-.38,6.06,z],.026,[.46,.49,.43],2,6);t.box(x-.40,6.01,z,.38,.08,.18,[.77,.78,.69],2);}
}
function solid(x,z){
 if(thickets.some(([px,pz,rx,h,rz])=>((x-px)/(rx*.65))**2+((z-pz)/(rz*.65))**2<1))return true;
 if(groves.some(([px,pz,s])=>Math.hypot(x-px,z-pz)<.60*s)||Math.hypot(x-bin[0],z-bin[1])<.25||lamps.some(p=>Math.hypot(x-p[0],z-p[1])<.14))return true;
 for(const [px,pz,a] of benches){const c=Math.cos(a),s=Math.sin(a),dx=x-px,dz=z-pz;if(Math.abs(c*dx+s*dz)<1.0&&Math.abs(-s*dx+c*dz)<.35)return true;}
 const c=Math.cos(bicycle.yaw),s=Math.sin(bicycle.yaw),dx=x-bicycle.at[0],dz=z-bicycle.at[1];return Math.abs(c*dx+s*dz)<.94&&Math.abs(-s*dx+c*dz)<.25;
}
function nearPath(x,z){return paths.some(p=>J.distance(p,x,z)<halfWidth);}
function clearsTree(x,z){if(x<85||x>140||z<-236||z>-193)return false;return J.inside(lawn,x,z)||J.inside(pocket,x,z)||paths.some(p=>J.distance(p,x,z)<1.5)||thickets.some(([px,pz,rx,h,rz])=>Math.hypot(x-px,z-pz)<Math.max(rx,rz)+.5)||groves.some(p=>Math.hypot(x-p[0],z-p[1])<3.1);}
function cells(park,fn){for(let iz=Math.max(0,Math.floor((-235-park.z0)/park.mpp));iz<=Math.min(park.h-1,Math.ceil((-195-park.z0)/park.mpp));iz++)for(let ix=Math.max(0,Math.floor((87-park.x0)/park.mpp));ix<=Math.min(park.w-1,Math.ceil((139-park.x0)/park.mpp));ix++)fn(iz*park.w+ix,park.x0+(ix+.5)*park.mpp,park.z0+(iz+.5)*park.mpp);}
function applyGround(cats,park){cells(park,(i,x,z)=>{const old=cats[i]&31;if([4,5,12,13].includes(old)||L.inSite(x,z))return;
 if(J.inside(lawn,x,z))cats[i]=65;if(J.inside(pocket,x,z))cats[i]=66;if(nearPath(x,z))cats[i]=67;
});}
function applyObstacles(cats,park){cells(park,(i,x,z)=>{if(![4,5].includes(cats[i]&31)&&solid(x,z))cats[i]=77;});}
const api={halfWidth,eastNodes,rearNodes,westNodes,southNodes,curve,paths,junctions,lawn,pocket,westernSquare,benches,bin,bicycle,thickets,groves,trees,lamps,entries,build,solid,clearsTree,applyGround,applyObstacles};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkYeseninGarden=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-garden-junction.js ===
// One mapped station: north shortcut, southeast sports courts, west 2A/17k1.
(function(root){
'use strict';
const J=typeof module!=='undefined'&&module.exports?require('./park-avenue-junction.js'):root.ParkAvenueJunction;
const K=typeof module!=='undefined'&&module.exports?require('./park-khutorok.js'):root.ParkKhutorok;
const G=typeof module!=='undefined'&&module.exports?require('./park-yesenin-garden.js'):root.ParkYeseninGarden;
const P=typeof module!=='undefined'&&module.exports?require('./park-avenue-picnic.js'):root.ParkAvenuePicnic;
const C={concrete:[.53,.54,.49],cap:[.65,.65,.58],white:[.78,.78,.69],wood:[.28,.24,.18],leaf:[.20,.34,.19],dark:[.13,.16,.14]};
const station=G.southNodes[2];
const views={north:0,east:2.0,south:2.20,west:-1.67,northwest:-.22};
const shortcut=G.curve([station,[104.1,-214.2],[103.5,-217.8],[102.8,-221.0]]);
const square=G.westernSquare;
const westAccess=G.curve([[97,-209.5],[93.2,-211.0],[89.8,-215.0],[81,-217.8],[69,-218.0],[54,-214.5]]);
const stair={at:[104.8,-204.8],width:2.6,tread:.37,rise:.165,count:8};
stair.run=stair.tread*stair.count;stair.height=stair.rise*stair.count;
const stairApproach=[station,stair.at];
const courtLane=G.curve([station,[113.8,-203.0],[115.8,-200.5],[130.0,-194.0],[134.0,-188.0]]);
const platform=[[99.6,-201.9],[109.6,-201.9],[112.2,-198.4],[104.2,-196.3],[97.3,-198.7]];
const pavilion={at:[104.5,-199.7],width:7,depth:3.6,height:2.55};
const sportsFence=[[116,-203.8],[127.5,-203.8]],volleyballFence=[[120,-203.5],[120,-199.5]];
const sportsGround=[[118,-203.8],[145,-203.8],[145,-183],[138,-183],[138,-199],[118,-199]];
const sportsGate={at:[116.5,-203.8],width:3.5,height:3.4};
const hedge=[[130.5,-227],[131.2,-221],[131.8,-216]];
// Looking south, the juniper bed is on the right (west) of the stair flight.
const bushes=[[100.2,-203.4,2.7,.9,2.2],[97.7,-204.8,2.2,1.0,2.3],[99.8,-201.2,2.5,.85,2.0],[106.8,-216.5,1.6,1.8,1.4],[107.7,-213.8,1.0,1.4,1.0]];
const treeRope=[[98.0,-207.0],[96.1,-205.9],[93.7,-206.4],[92.5,-208.0]];
const pole=[109.6,-207.0],iris=[110.8,-204.9],trees=[[100.3,-201.4,19,5.6],[88.9,-202.0,17,5.3],[95.5,-206.8,22,6.5]];
function entries(){return [{id:'garden-stair-junction',kind:'gardenStairJunction',cx:station[0],cz:station[1],pts:[[53,-225],[140,-225],[140,-193],[53,-193]]}];}
function slab(g,pts,y,col){for(let i=1;i<pts.length-1;i++)g.tri([pts[0][0],y,pts[0][1]],[pts[i+1][0],y,pts[i+1][1]],[pts[i][0],y,pts[i][1]],col,1);}
function terrace(g){const h=stair.height;
 slab(g,platform,h,C.concrete);
 for(let i=0;i<platform.length;i++){const a=platform[i],b=platform[(i+1)%platform.length];if(i===0){for(const [lo,hi] of [[a[0],stair.at[0]-stair.width/2-.32],[stair.at[0]+stair.width/2+.32,b[0]]])g.quad([lo,0,a[1]],[hi,0,a[1]],[hi,h,a[1]],[lo,h,a[1]],C.concrete,1);}else g.quad([a[0],0,a[1]],[b[0],0,b[1]],[b[0],h,b[1]],[a[0],h,a[1]],C.concrete,1);}
 const t=K.frame(g,...stair.at);
 for(let i=0;i<stair.count;i++){t.box(0,0,(i+.5)*stair.tread,stair.width,(i+1)*stair.rise,stair.tread,C.concrete,1);t.box(0,(i+1)*stair.rise-.027,i*stair.tread+.025,stair.width,.027,.05,C.cap,1);}
 for(const side of [-1,1]){const a=side*(stair.width/2+.02),b=side*(stair.width/2+.34),z=stair.run,front=.40,back=h+.32;
  t.quad([a,0,0],[a,0,z],[a,back,z],[a,front,0],C.concrete,1);t.quad([b,0,z],[b,0,0],[b,front,0],[b,back,z],C.concrete,1);
  t.quad([a,front,0],[a,back,z],[b,back,z],[b,front,0],C.cap,1);t.quad([a,0,0],[a,front,0],[b,front,0],[b,0,0],C.concrete,1);
 }
}
function pavilionMesh(g,e){P.backdrop(g,e);const t=K.frame(g,...pavilion.at),h=stair.height,w=pavilion.width,d=pavilion.depth,front=-d/2-.02;
 t.box(0,h,0,w,pavilion.height,d,C.white,1);t.box(0,h,front,w,.22,.12,[.43,.44,.38],1);
 for(const u of [-w/2+.06,-1.75,1.75,w/2-.06])t.box(u,h,front-.045,.12,pavilion.height+.02,.12,C.wood,12);
 for(const u of [-1.05,0,1.05]){t.quad([u-.43,h+.28,front-.06],[u+.43,h+.28,front-.06],[u+.43,h+2.28,front-.06],[u-.43,h+2.28,front-.06],[.25,.32,.29],3);for(const x of [u-.45,u+.45])t.beam([x,h+.24,front-.09],[x,h+2.32,front-.09],.035,C.wood,12,4);}
 for(const u of [-2.55,2.55]){t.box(u,h+.68,front-.055,1.14,1.30,.09,[.28,.32,.28],3);for(const x of [u-.58,u,u+.58])t.box(x,h+.66,front-.11,.045,1.35,.045,[.83,.83,.75],1);for(const y of [h+.65,h+1.95])t.box(u,y,front-.11,1.20,.045,.045,[.83,.83,.75],1);}
 const y=h+pavilion.height,ridge=y+1.22,tile=[.55,.30,.17];
 t.quad([-w/2-.24,y,-d/2-.24],[w/2+.24,y,-d/2-.24],[w/2+.24,ridge,0],[-w/2-.24,ridge,0],tile,14);
 t.quad([w/2+.24,y,d/2+.24],[-w/2-.24,y,d/2+.24],[-w/2-.24,ridge,0],[w/2+.24,ridge,0],[.48,.26,.15],14);
 for(const u of [-w/2,w/2]){t.tri([u,y,-d/2],[u,y,d/2],[u,ridge,0],C.white,1);t.beam([u,y,-d/2-.24],[u,ridge,0],.045,C.wood,12,4);t.beam([u,ridge,0],[u,y,d/2+.24],.045,C.wood,12,4);}
 t.beam([-w/2-.24,ridge,0],[w/2+.24,ridge,0],.055,[.42,.23,.14],14,4);
}
function kiosk(g,e){const p=e.pts,h=6.8;
 for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];g.quad([a[0],.05,a[1]],[b[0],.05,b[1]],[b[0],h,b[1]],[a[0],h,a[1]],C.white,1);g.beam([a[0],h+.06,a[1]],[b[0],h+.06,b[1]],.065,[.57,.58,.53],14,4);
  for(let j=1;j<4;j++){const f=j/4,x=a[0]+(b[0]-a[0])*f,z=a[1]+(b[1]-a[1])*f;g.beam([x,.15,z],[x,h-.12,z],.012,[.67,.68,.61],1,3);}
 }
 slab(g,p,h+.08,[.56,.57,.52]);
}
function wornPaving(g){const length=[0];for(let i=1;i<shortcut.length;i++)length.push(length.at(-1)+Math.hypot(shortcut[i][0]-shortcut[i-1][0],shortcut[i][1]-shortcut[i-1][1]));let i=1;
 for(let d=.10,row=0;d<length.at(-1);d+=.34,row++){while(i<length.length-1&&length[i]<d)i++;const a=shortcut[i-1],b=shortcut[i],f=(d-length[i-1])/(length[i]-length[i-1]),t=K.frame(g,a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,Math.atan2(b[1]-a[1],b[0]-a[0]));
  for(let j=0;j<3;j++){if((row*7+j*11)%23===0)continue;const v=(j-1)*.38+(row%2?.035:-.035),shade=((row*13+j*7)%5)*.018,col=[.53-shade,.49-shade,.40-shade];t.quad([-.145,.028,v-.17],[-.145,.028,v+.17],[.145,.028,v+.17],[.145,.028,v-.17],col,1);}
 }
}
function clippedHedge(g){for(let i=1;i<hedge.length;i++){const a=hedge[i-1],b=hedge[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]),t=K.frame(g,...a,Math.atan2(b[1]-a[1],b[0]-a[0]));t.box(len/2,.10,0,len,.66,.70,C.leaf,16);}}
function fenceRun(g,path){for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]),t=K.frame(g,...a,Math.atan2(b[1]-a[1],b[0]-a[0]));
 t.quad([0,.02,.08],[len,.02,.08],[len,.54,.08],[0,.54,.08],[.16,.28,.23],1);
 for(let u=0;u<=len+.01;u+=2.4){const v=Math.min(u,len);t.quad([v-.035,.48,0],[v+.035,.48,0],[v+.035,4.4,0],[v-.035,4.4,0],[.12,.20,.18],2);}
 for(let u=.6;u<len;u+=1.2)t.quad([u-.012,.55,0],[u+.012,.55,0],[u+.012,4.3,0],[u-.012,4.3,0],[.16,.25,.22],2);
 for(const y of [1.15,2.65,4.35])t.quad([0,y-.018,0],[len,y-.018,0],[len,y+.018,0],[0,y+.018,0],[.14,.23,.20],2);
}}
function sportsMesh(g){const t=K.frame(g);fenceRun(g,[sportsFence[0],[122.5,-203.8]]);fenceRun(g,volleyballFence);
 const gate=K.frame(g,...sportsGate.at),w=sportsGate.width,h=sportsGate.height,red=[.46,.19,.14];gate.quad([-w/2,.06,0],[w/2,.06,0],[w/2,.88,0],[-w/2,.88,0],red,2);
 for(const u of [-w/2,0,w/2])gate.quad([u-.05,.04,0],[u+.05,.04,0],[u+.05,h,0],[u-.05,h,0],red,2);for(const y of [.92,h-.10])gate.quad([-w/2,y-.045,0],[w/2,y-.045,0],[w/2,y+.045,0],[-w/2,y+.045,0],red,2);
 for(let u=-w/2+.25;u<w/2;u+=.30)gate.quad([u-.018,.93,0],[u+.018,.93,0],[u+.018,h-.12,0],[u-.018,h-.12,0],red,2);
 g.quad([117.9,2.3,-197.8],[117.9,2.3,-196.2],[117.9,3.2,-196.2],[117.9,3.2,-197.8],C.white,7);g.beam([118,.02,-197],[118,3.25,-197],.045,C.dark,2,6);
 for(const [a,b] of [[[117.85,-197.35],[117.85,-196.65]],[[117.85,-196.65],[117.35,-196.65]],[[117.35,-196.65],[117.35,-197.35]],[[117.35,-197.35],[117.85,-197.35]]]){const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz),u=-dz/l*.018,v=dx/l*.018;g.quad([a[0]+u,2.15,a[1]+v],[b[0]+u,2.15,b[1]+v],[b[0]-u,2.15,b[1]-v],[a[0]-u,2.15,a[1]-v],red,2);}
 for(let i=0;i<treeRope.length;i++){const p=treeRope[i],q=treeRope[(i+1)%treeRope.length];t.beam([p[0],.03,p[1]],[p[0],.67,p[1]],.035,C.wood,12,5);if(i<treeRope.length-1)t.beam([p[0],.58,p[1]],[q[0],.58,q[1]],.018,[.55,.16,.11],2,4);}
}
function build(g){const t=K.frame(g);terrace(g);wornPaving(g);clippedHedge(g);sportsMesh(g);
 slab(g,square,.018,[.54,.56,.53]);
 for(let z=-212;z<-204.5;z+=1.15)for(let x=89;x<98;x+=1.15)if(J.inside(square,x,z)){g.beam([x,.022,z],[Math.min(x+1.05,97.7),.022,z],.008,[.43,.45,.42],1,3);}
 for(const [x,z,rx,h,rz] of bushes)t.oval(x,h*.48,z,rx,h*.48,rz,C.leaf);
 t.beam([pole[0],.05,pole[1]],[pole[0],7.2,pole[1]],.105,[.39,.35,.26],12,8);
 for(const end of [[93.8,6.4,-222],[135.5,6.0,-225.3]])for(let line=0;line<4;line++){let last;for(let i=0;i<=14;i++){const f=i/14,p=[pole[0]+(end[0]-pole[0])*f,6.90+(end[1]-6.90)*f-.32*Math.sin(Math.PI*f)-line*.16,pole[1]+(end[2]-pole[1])*f+line*.20];if(last)t.beam(last,p,.007,[.22,.25,.20],2,4);last=p;}}
 for(let i=0;i<18;i++){const a=i*2.4,x=iris[0]+Math.cos(a)*.38,z=iris[1]+Math.sin(a)*.38,h=.48+(i%4)*.09;t.tri([x,.02,z],[x+.05,h*.45,z],[x+Math.cos(a)*.24,h,z+Math.sin(a)*.24],[.27,.40,.19],16);}
}
function solid(x,z){
 if(J.inside(platform,x,z)||Math.abs(x-stair.at[0])<stair.width/2+.35&&z>stair.at[1]&&z<stair.at[1]+stair.run)return true;
 if(Math.abs(x-pavilion.at[0])<pavilion.width/2&&Math.abs(z-pavilion.at[1])<pavilion.depth/2)return true;
 if(J.distance(sportsFence,x,z)<.22&&(x<122.5||x>127.5)||J.distance(volleyballFence,x,z)<.22||J.distance(treeRope,x,z)<.055)return true;
 return J.distance(hedge,x,z)<.37||Math.hypot(x-pole[0],z-pole[1])<.18||bushes.some(([px,pz,rx,h,rz])=>((x-px)/(rx*.65))**2+((z-pz)/(rz*.65))**2<1);
}
function clearsTree(x,z){if(x<50||x>148||z<-230||z>-180)return false;return J.inside(square,x,z)||J.inside(platform,x,z)||J.inside(sportsGround,x,z)||J.distance(shortcut,x,z)<1.15||J.distance(westAccess,x,z)<1.65||J.distance(stairApproach,x,z)<2.0||J.distance(courtLane,x,z)<1.3||solid(x,z);}
function cells(park,fn){for(let iz=Math.max(0,Math.floor((-228-park.z0)/park.mpp));iz<=Math.min(park.h-1,Math.ceil((-178-park.z0)/park.mpp));iz++)for(let ix=Math.max(0,Math.floor((52-park.x0)/park.mpp));ix<=Math.min(park.w-1,Math.ceil((146-park.x0)/park.mpp));ix++)fn(iz*park.w+ix,park.x0+(ix+.5)*park.mpp,park.z0+(iz+.5)*park.mpp);}
function applyGround(cats,park){const retired=park.rides[45].pts,edge=retired.concat([retired[0]]);cells(park,(i,x,z)=>{
 // The moved playground's raster extends beyond its old polygon by one cell.
 if((cats[i]&31)===12&&J.distance(edge,x,z)<park.mpp*1.5&&J.distance(westAccess,x,z)<1.5)cats[i]=65;
 if([4,5,12,13].includes(cats[i]&31))return;
 if(J.inside(sportsGround,x,z))cats[i]=66;
 if(J.distance(courtLane,x,z)<.88)cats[i]=67;
 if(J.distance(westAccess,x,z)<1.05)cats[i]=67;
 if(J.inside(square,x,z)||J.distance(stairApproach,x,z)<.82)cats[i]=66;
 if(J.distance(shortcut,x,z)<.73&&!J.inside(G.pocket,x,z)&&Math.hypot(x-station[0],z-station[1])>1.0)cats[i]=65;
});}
function applyObstacles(cats,park){cells(park,(i,x,z)=>{if(![4,5].includes(cats[i]&31)&&(solid(x,z)||Math.hypot(x-pole[0],z-pole[1])<.18+park.mpp*.42))cats[i]=77;});}
const api={station,views,shortcut,square,westAccess,stair,stairApproach,courtLane,platform,pavilion,sportsFence,volleyballFence,sportsGround,sportsGate,treeRope,hedge,bushes,pole,iris,trees,entries,pavilionMesh,kiosk,build,solid,clearsTree,applyGround,applyObstacles};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkGardenJunction=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-khutorok-toilet.js ===
// The small toilet and cafe rear yard, with the user's corrected side entrance.
(function(root){
'use strict';
const J=typeof module!=='undefined'&&module.exports?require('./park-avenue-junction.js'):root.ParkAvenueJunction;
const K=typeof module!=='undefined'&&module.exports?require('./park-khutorok.js'):root.ParkKhutorok;
const C={wall:[.65,.75,.59],mortar:[.56,.65,.51],blue:[.10,.40,.47],sign:[.08,.19,.44],white:[.87,.89,.81],green:[.16,.43,.24],wood:[.39,.24,.16],dark:[.12,.17,.15],roof:[.38,.40,.35]};
const hut={at:[154.25,-212.95],width:3.7,depth:3.2,height:2.50,yaw:Math.PI};
const station=[151.0,-213.0],views={west:-1.62,north:.02,east:1.23,south:2.97,southwest:-1.86};
function hutPoint(u,v){const c=Math.cos(hut.yaw),s=Math.sin(hut.yaw);return [hut.at[0]+c*u-s*v,hut.at[1]+s*u+c*v];}
function hutLocal(x,z){const c=Math.cos(hut.yaw),s=Math.sin(hut.yaw),dx=x-hut.at[0],dz=z-hut.at[1];return [c*dx+s*dz,-s*dx+c*dz];}
function inHut(x,z,pad=0){const [u,v]=hutLocal(x,z);return Math.abs(u)<hut.width/2+pad&&Math.abs(v)<hut.depth/2+pad;}
const footprint=[[-hut.width/2,-hut.depth/2],[hut.width/2,-hut.depth/2],[hut.width/2,hut.depth/2],[-hut.width/2,hut.depth/2]].map(p=>hutPoint(...p));
const door={u:-1.16,width:.86,height:1.94,angle:1.31};
const apron=[[150.2,-214.9],[152.68,-214.9],[152.68,-210.45],[150.25,-210.45]];
const southLink=[station,[150.85,-211.25],[150.65,-209.85]],southWalk=[[147.45,-209.85],[152.35,-209.85],[159.35,-210.75]];
const entranceApron=[[-1.72,1.58],[-.52,1.58],[-.52,3.35],[-1.72,3.35]].map(p=>hutPoint(...p));
const entranceStation=[156.8,-216.2],entranceHeading=-2.44;
const entranceApproach=[station,[150.5,-215.1],[151.3,-215.7],[153.2,-216.0],[155.1,-216.1]];
const flowerbed=[[136.6,-210.0],[144.3,-209.7],[149.0,-211.0],[149.5,-208.7],[144,-206.8],[138,-207.5]];
const rearFence=[[147.5,-218.1],[149.4,-216.7],[152.5,-217.5],[156.9,-218.5],[156.9,-225.8]];
const screen=[[147.8,-218.6],[151.5,-219.0]],whiteBay=[[152.1,-224.5],[155.6,-224.5],[155.6,-220.8],[152.1,-220.4]];
const lawn=[[149,-225.2],[163.5,-225.2],[166.5,-201.5],[145.5,-201.5],[145.5,-215.0]];
const bin=[149.75,-211.25];
const trees=[[152.0,-217.8,16,4.7],[158.6,-208.35,15.5,4.5],[154.7,-218.0,17,4.7],[161.7,-220.3,17,5],[162.3,-203.7,15.5,5],[146.8,-204.0,18.5,5]];
const glyphs={'Т':[[0,1,1,1],[.5,1,.5,0]],'У':[[0,1,.5,.5],[1,1,.5,.5],[.5,.5,.25,0]],'А':[[0,0,.5,1],[.5,1,1,0],[.2,.4,.8,.4]],'Л':[[0,0,.28,1],[.28,1,1,1],[1,1,1,0]],'Е':[[0,0,0,1],[0,1,1,1],[0,.5,.8,.5],[0,0,1,0]]};
function glyph(t,word,u,y,v,h){const step=h*.76,left=u-(word.length-1)*step/2-h*.28;for(let i=0;i<word.length;i++)for(const [a,b,c,d] of glyphs[word[i]])t.beam([left+i*step+a*h*.56,y+b*h,v],[left+i*step+c*h*.56,y+d*h,v],h*.034,C.white,7,4);}
function pictogram(t,u,y,v,woman){
 for(let i=0;i<8;i++){const a=i*Math.PI/4,b=(i+1)*Math.PI/4;t.tri([u,y+.28,v],[u+Math.cos(a)*.037,y+.28+Math.sin(a)*.037,v],[u+Math.cos(b)*.037,y+.28+Math.sin(b)*.037,v],C.white,7);}
 t.box(u,y+.095,v,.085,.13,.008,C.white,7);if(woman)t.tri([u,y+.22,v+.008],[u-.075,y+.08,v+.008],[u+.075,y+.08,v+.008],C.white,7);
 for(const s of [-1,1]){t.beam([u+s*.022,y+.10,v+.01],[u+s*.025,y,v+.01],.014,C.white,7,4);t.beam([u+s*.043,y+.21,v+.01],[u+s*.070,y+.12,v+.01],.012,C.white,7,4);}
}
function build(g){const t=K.frame(g,...hut.at,hut.yaw),w=hut.width,d=hut.depth,h=hut.height,v=d/2,lo=door.u-door.width/2,hi=door.u+door.width/2;
 // Separate wall pieces leave a real doorway rather than paint a door on a box.
 t.box(0,.04,0,w+.12,.14,d+.12,[.55,.59,.49],1);
 t.box(0,.18,-v,w,h-.18,.10,C.wall,1);
 for(const u of [-w/2,w/2])t.box(u,.18,0,.10,h-.18,d,C.wall,1);
 for(const [a,b] of [[-w/2,lo],[hi,w/2]])t.box((a+b)/2,.18,v,b-a,h-.18,.10,C.wall,1);
 t.box(door.u,door.height+.18,v,door.width,h-door.height-.18,.10,C.wall,1);
 // Fine courses are geometry, so the near wall keeps its pale painted-brick look.
 for(let row=0;row<13;row++){const y=.25+row*.17;
  for(const [a,b] of y<2.16?[[-w/2,lo],[hi,w/2]]:[[-w/2,w/2]]){
   t.quad([a,y,v+.057],[b,y,v+.057],[b,y+.009,v+.057],[a,y+.009,v+.057],C.mortar,1);
   for(let u=a+.20+(row%2)*.19;u<b-.05;u+=.40)t.quad([u,y,v+.058],[u+.008,y,v+.058],[u+.008,y+.17,v+.058],[u,y+.17,v+.058],C.mortar,1);
  }
  for(const u of [-w/2-.055,w/2+.055])t.quad([u,y,-v],[u,y,v],[u,y+.009,v],[u,y+.009,-v],C.mortar,1);
 }
 t.box(door.u,.18,v-.13,door.width,door.height,.035,[.12,.20,.17],1);
 for(const u of [lo-.03,hi+.03])t.box(u,.17,v+.075,.06,door.height+.10,.07,C.blue,2);
 t.box(door.u,door.height+.20,v+.075,door.width+.12,.07,.07,C.blue,2);
 for(const [depth,y] of [[.72,.04],[.36,.11]])t.box(door.u,y,v+depth/2,door.width+.15,.07,depth,[.47,.51,.45],1);
 const hinge=t.at(lo,.19,v+.08),leaf=K.frame(g,hinge[0],hinge[2],hut.yaw+door.angle);
 leaf.box(door.width/2,.19,0,door.width,door.height,.055,C.green,2);
 for(const u of [0,door.width])leaf.box(u,.18,0,.035,door.height+.03,.085,C.blue,2);
 leaf.box(.69,1.02,.04,.055,.06,.035,[.65,.66,.54],2);
 // The notices are deliberately unreadable blocks; only the identified WC sign is lettered.
 for(const [u,y,ww,hh] of [[.43,1.50,.35,.22],[.25,1.29,.32,.13],[.60,1.29,.32,.13]])leaf.box(u,y,.044,ww,hh,.012,[.78,.81,.70],7);
 const signU=.55,signY=1.05,signV=v+.095;
 t.box(signU,signY-.025,signV,1.97,.49,.027,C.white,7);t.box(signU,signY,signV+.02,1.91,.44,.014,C.sign,7);
 glyph(t,'ТУАЛЕТ',signU,signY+.085,signV+.046,.25);pictogram(t,signU-.83,signY+.055,signV+.049,false);pictogram(t,signU+.83,signY+.055,signV+.049,true);
 t.box(-.45,1.67,v+.075,.31,.46,.025,[.20,.25,.21],7);t.box(-.45,1.70,v+.092,.26,.40,.014,[.81,.83,.74],7);
 t.box(-.45,2.01,v+.107,.21,.035,.005,[.61,.23,.19],7);
 // The corner trim and exposed drainpipe rotate with the building.
 t.box(w/2-.15,.16,v+.066,.30,h-.10,.035,C.blue,2);
 t.box(w/2+.055,.16,v-.22,.035,h-.10,.50,C.blue,2);
 for(let i=0;i<7;i++){const u=w/2-.25+.12*(i%2),y=.48+i*.23;t.quad([u,y,v+.091],[u+.07,y+.015,v+.091],[u+.052,y+.092,v+.091],[u-.018,y+.065,v+.091],[.69,.61,.43],1);}
 t.beam([w/2-.06,.12,v+.16],[w/2-.06,2.62,v+.16],.023,[.10,.25,.29],2,6);
 t.beam([w/2-.06,2.50,v+.16],[w/2-.06,2.75,v+.43],.026,C.blue,2,4);
 t.box(w/2+.065,.92,-.10,.025,.58,.72,[.69,.70,.62],7);t.box(w/2+.082,1.04,-.10,.016,.29,.62,[.49,.28,.22],7);
 const a=[-w/2-.18,h+.05,-v-.20],b=[w/2+.18,h+.05,-v-.20],c=[w/2+.18,h+.05,v+.20],e=[-w/2-.18,h+.05,v+.20],r0=[0,3.36,-v-.20],r1=[0,3.36,v+.20];
 t.quad(a,e,r1,r0,C.roof,14);t.quad(b,r0,r1,c,[.32,.36,.32],14);t.tri([-w/2,h,v+.055],[w/2,h,v+.055],[0,3.30,v+.055],C.blue,12);
 t.tri([w/2,h,-v-.055],[-w/2,h,-v-.055],[0,3.30,-v-.055],C.blue,12);
 for(let u=-w/2;u<=w/2;u+=.22){const top=3.30-Math.abs(u)/(w/2)*.80;t.beam([u,h+.01,v+.070],[u,top,v+.070],.009,[.13,.34,.38],12,4);}
}
function pickets(g,path,height=.97){for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]),t=K.frame(g,...a,Math.atan2(b[1]-a[1],b[0]-a[0]));
 for(const u of [0,len])t.box(u,.04,0,.12,height+.10,.12,C.wood,12);
 for(const y of [.20,height-.10])t.box(len/2,y,0,len,.075,.07,C.wood,12);
 for(let u=.13;u<len-.05;u+=.18){t.quad([u-.05,.07,.045],[u+.05,.07,.045],[u+.05,height,.045],[u-.05,height,.045],C.wood,12);t.quad([u+.05,.07,-.045],[u-.05,.07,-.045],[u-.05,height,-.045],[u+.05,height,-.045],[.44,.28,.19],12);}
}}
function yardMesh(g){const t=K.frame(g);pickets(g,rearFence);pickets(g,screen,1.94);
 const a=screen[0],b=screen[1];g.quad([a[0]-.15,2.05,a[1]+.18],[b[0]+.15,2.05,b[1]+.18],[b[0]+.15,2.30,b[1]-1.6],[a[0]-.15,2.30,a[1]-1.6],C.roof,14);
 // A small light service bay belongs to the cafe, behind the low brown fence.
 for(let i=0;i<whiteBay.length;i++){const a=whiteBay[i],b=whiteBay[(i+1)%whiteBay.length];g.quad([a[0],.04,a[1]],[b[0],.04,b[1]],[b[0],2.02,b[1]],[a[0],2.02,a[1]],[.79,.80,.73],1);}
 t.box(153.9,.27,-220.55,1.18,1.43,.08,C.dark,1);for(const x of [153.27,154.53])t.box(x,.24,-220.49,.07,1.53,.07,C.white,1);
 const p=whiteBay.map(([x,z])=>[x,2.07,z]),r=[153.9,3.08,-222.5];for(let i=0;i<4;i++)g.tri(p[i],p[(i+1)%4],r,[.59,.60,.54],14);
 t.box(bin[0],.04,bin[1],.34,.57,.34,[.24,.27,.22],2);t.box(bin[0],.61,bin[1],.38,.13,.38,[.68,.71,.62],1);
 // Irises and sparse white flowers occupy the south side of the approach.
 for(let i=0;i<42;i++){const x=137.6+(i%9)*.81,z=-209.25+Math.floor(i/9)*.56+.10*Math.sin(i*2.1);if(!J.inside(flowerbed,x,z))continue;
  const h=.35+.19*(.5+.5*Math.sin(i*2.7));for(let j=0;j<3;j++){const a=i+j*2.1,dx=Math.cos(a)*.15,dz=Math.sin(a)*.15;g.tri([x-.025,.04,z],[x+dx,h,z+dz],[x+.025,.04,z],[.26,.45,.23],16);}
  if(i%3===0){t.beam([x,.10,z],[x,h+.09,z],.006,[.29,.42,.23],16,4);t.quad([x-.04,h+.09,z-.035],[x+.04,h+.09,z-.035],[x+.04,h+.09,z+.035],[x-.04,h+.09,z+.035],[.83,.85,.72],7);}
 }
}
function distanceToDoor(x,z){const [u,v]=hutLocal(x,z),lo=door.u-door.width/2;return J.distance([[lo,hut.depth/2+.08],[lo+Math.cos(door.angle)*door.width,hut.depth/2+.08+Math.sin(door.angle)*door.width]],u,v);}
function solid(x,z,pad=0){return J.inside(whiteBay,x,z)||J.distance(rearFence,x,z)<.085+pad||J.distance(screen,x,z)<.08+pad||distanceToDoor(x,z)<.065+pad||Math.hypot(x-bin[0],z-bin[1])<.21+pad;}
function clearsTree(x,z){return x>136&&x<167&&z>-227&&z<-200&&(J.inside(lawn,x,z)||J.inside(whiteBay,x,z)||J.inside(apron,x,z)||J.inside(entranceApron,x,z)||J.inside(flowerbed,x,z)||J.distance(southLink,x,z)<1.05||J.distance(southWalk,x,z)<1.05||J.distance(entranceApproach,x,z)<1.05||J.distance(rearFence,x,z)<.55||J.distance(screen,x,z)<.6);}
function ground(x,z){if(J.inside(apron,x,z)||J.inside(entranceApron,x,z)||J.distance(entranceApproach,x,z)<.58||J.distance(southLink,x,z)<.58||J.distance(southWalk,x,z)<.53)return 67;if(J.inside(lawn,x,z)||J.inside(flowerbed,x,z))return 65;return 0;}
const api={hut,station,views,footprint,hutPoint,hutLocal,inHut,door,apron,entranceApron,entranceStation,entranceHeading,entranceApproach,southLink,southWalk,flowerbed,rearFence,screen,whiteBay,lawn,bin,trees,build,yardMesh,solid,clearsTree,ground};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkKhutorokToilet=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-khutorok-lane.js ===
// Five turns at the side path to 2A/19A, east of the Yesenin garden.
(function(root){
'use strict';
const J=typeof module!=='undefined'&&module.exports?require('./park-avenue-junction.js'):root.ParkAvenueJunction;
const K=typeof module!=='undefined'&&module.exports?require('./park-khutorok.js'):root.ParkKhutorok;
const N=typeof module!=='undefined'&&module.exports?require('./park-garden-junction.js'):root.ParkGardenJunction;
const T=typeof module!=='undefined'&&module.exports?require('./park-khutorok-toilet.js'):root.ParkKhutorokToilet;
const C={wood:[.44,.28,.18],white:[.83,.84,.77],glass:[.21,.30,.29],roof:[.28,.29,.25],leaf:[.22,.37,.19],teal:[.28,.57,.53],dark:[.12,.16,.15],concrete:[.54,.57,.52]};
const station=[134.7,-211.0],views={north:.35,east:.85,south:3.02,west:-1.55,northwest:-.65};
const axis=[K.cafeDrive.at(-1),station,[136.25,-197.5],[137.7,-184.0]],halfRoad=1.75;
const eastWalk=[station,[135.95,-198.0],[145.5,-198.0],[148.2,-203.0],[147.4,-212.5],T.station];
const porchApproach=[[145.1,-212.2],[145.1,-218.4]],yardApproach=[[135.62,-203.0],[139.5,-203.0]];
const annex=[[140.9,-230.0],[142.3,-219.0],[152.8,-220.2],[151.3,-231.2]];
const porch=[[142.3,-218.9],[147.3,-219.4],[147.5,-218.1],[142.5,-217.6]];
const hut=T.hut;
const shed=[[122.2,-193.0],[129,-193.0],[129.6,-184.2],[122.9,-184.0]];
const yard=[[138.9,-218.9],[144.0,-218.9],[144.0,-201.3],[138.9,-201.3]];
const lawn=[[120,-226],[131.2,-226],[134.3,-191.5],[129,-191.5],[120,-202]];
const southHedgeRuns=[[N.hedge.at(-1),[133.4,-201.5]],[[134.1,-194.7],[134.5,-191.0]]],southHedge=southHedgeRuns.flat();
const cafeHedge=[[139.7,-227],[140.0,-222.5],[140.5,-218.0]];
const conifers=[[140.5,-223.9],[141.1,-219.6]];
const bins=Array.from({length:10},(_,i)=>[141.85,-218.2+i*1.65]);
const containerWall=[[143.0,-218.9],[143.0,-201.3],[138.9,-201.3]],box=[140.9,-219.7],pole=[139.23,-199.44];
const trees=[[126.1,-209.8,5.1,1.8],[121.0,-214.8,4.5,1.5],[128.0,-200.2,4.8,1.6],[130.2,-219.2,18,5.5],[157.8,-216.4,15,4.8]].concat(T.trees);
function entries(){return [{id:'khutorok-annex',kind:'khutorokAnnex',cx:146.8,cz:-222,pts:annex},
 {id:'khutorok-teal-hut',kind:'khutorokTealHut',cx:hut.at[0],cz:hut.at[1],pts:T.footprint},
 {id:'khutorok-vine-shed',kind:'khutorokVineShed',cx:125.9,cz:-188.6,pts:shed},
 {id:'khutorok-service-lane',kind:'khutorokServiceLane',cx:station[0],cz:station[1],pts:[[120,-231],[167,-231],[167,-182],[120,-182]]}];}
function polygon(g,p,y,col,mat=1){for(let i=1;i<p.length-1;i++)g.tri([p[0][0],y,p[0][1]],[p[i+1][0],y,p[i+1][1]],[p[i][0],y,p[i][1]],col,mat);}
function side(g,a,b,front=false){const len=Math.hypot(b[0]-a[0],b[1]-a[1]),t=K.frame(g,...a,Math.atan2(b[1]-a[1],b[0]-a[0]));
 t.quad([0,.12,0],[len,.12,0],[len,2.85,0],[0,2.85,0],C.wood,12);
 if(front){const count=Math.max(2,Math.round(len/1.65));for(let i=0;i<count;i++){const lo=i*len/count+.09,hi=(i+1)*len/count-.09;t.quad([lo,.50,.025],[hi,.50,.025],[hi,2.54,.025],[lo,2.54,.025],C.glass,3);
  for(const u of [lo,hi])t.box(u,.37,.045,.055,2.36,.055,C.white,1);t.box((lo+hi)/2,1.43,.05,hi-lo,.04,.055,C.white,1);
 }for(const y of [.35,2.76])t.box(len/2,y,.05,len,.07,.075,C.white,1);}
 else{t.box(len/2,.48,.035,len-.25,1.95,.035,C.glass,3);for(const u of [.13,len/2,len-.13])t.box(u,.37,.06,.06,2.30,.065,C.white,1);}
}
function annexMesh(g){
 for(let i=0;i<annex.length;i++)side(g,annex[i],annex[(i+1)%annex.length],i===0);
 const p=annex.map(([x,z])=>[x,2.94,z]),mid=(a,b,y)=>[(a[0]+b[0])/2,y,(a[2]+b[2])/2],r0=mid(p[0],p[3],4.02),r1=mid(p[1],p[2],4.02);
 g.quad(p[0],p[1],r1,r0,C.roof,14);g.quad(p[2],p[3],r0,r1,[.25,.28,.24],14);g.tri(p[1],p[2],r1,C.roof,14);g.tri(p[3],p[0],r0,C.roof,14);
 // A low corner porch faces the narrow path, without extending across it.
 polygon(g,porch,.12,[.45,.40,.31],12);const t=K.frame(g),a=porch[3],b=porch[2],gateX=145.1;
 for(const [lo,hi] of [[a[0],gateX-.5],[gateX+.5,b[0]]]){const point=x=>[x,a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0])];
  for(const x of [lo,hi]){const p=point(x);t.box(p[0],.12,p[1],.07,.80,.07,C.wood,12);}
  for(const y of [.24,.78]){const p=point(lo),q=point(hi);t.beam([p[0],y,p[1]],[q[0],y,q[1]],.025,C.wood,12,4);}
  for(let x=lo+.18;x<hi;x+=.28){const p=point(x);t.box(p[0],.15,p[1],.045,.65,.045,C.wood,12);}
 }
}
const hutMesh=T.build;
function shedMesh(g){const t=K.frame(g);polygon(g,shed,2.87,[.29,.32,.25],14);
 for(let i=0;i<shed.length;i++){const a=shed[i],b=shed[(i+1)%shed.length];g.quad([a[0],.03,a[1]],[b[0],.03,b[1]],[b[0],2.78,b[1]],[a[0],2.78,a[1]],[.69,.72,.62],1);}
 for(const z of [-190.7,-186.6]){t.box(129.55,.32,z,.10,2.03,1.44,[.20,.27,.22],12);t.box(129.62,.32,z,.045,.06,1.52,C.white,1);}
 // The visible roof edge carries uneven leaves, with glimpses of plaster below.
 for(let i=0;i<21;i++){const z=-192.8+i*.42,x=129.1+.30*Math.sin(i*2.4),y=2.65+.20*Math.sin(i*3.2);t.oval(x,y,z,.53,.37,.42,i%2?C.leaf:[.27,.42,.21]);if(i%3===0)t.oval(x+.07,y-.47,z,.25,.55,.28,C.leaf);}
 for(let i=0;i<10;i++)t.oval(123.0+(i%4)*1.7,2.96,-191.7+Math.floor(i/4)*2.5,.92,.22,.86,C.leaf);
}
function hedgeMesh(g,path,w=.70,h=.76){for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]),t=K.frame(g,...a,Math.atan2(b[1]-a[1],b[0]-a[0]));t.box(len/2,.06,0,len,h,w,C.leaf,16);}}
function binMesh(g,x,z,i){const t=K.frame(g,x,z),col=i%2?[.35,.43,.40]:[.40,.46,.42],rust=[.43,.29,.18];
 for(const u of [-.46,.46])for(const v of [-.48,.48])t.beam([u-.05,.17,v],[u+.05,.17,v],.11,C.dark,2,6);
 if(i<6){
  t.box(0,.20,0,1.20,.94,1.38,col,2);t.quad([-.635,1.25,-.73],[.635,1.25,-.73],[.635,1.25,.73],[-.635,1.25,.73],[.15,.20,.18],2);
  t.box(-.615,.70,0,.035,.10,.72,[.22,.28,.24],2);
  if(i%2===0){t.quad([-.24,1.26,.17],[.40,1.26,.17],[.40,1.74,.17],[-.24,1.74,.17],[.57,.45,.29],7);t.quad([-.43,1.26,-.49],[-.04,1.26,-.49],[-.04,1.26,-.05],[-.43,1.26,-.05],[.63,.51,.34],7);}
 }else{
  const bottom=[[-.48,.20,-.55],[.48,.20,-.55],[.48,.20,.55],[-.48,.20,.55]],top=[[-.78,1.34,-.73],[.78,1.34,-.73],[.78,1.34,.73],[-.78,1.34,.73]];
  t.box(0,.18,0,.98,.08,1.12,[.20,.25,.22],2);
  for(let k=0;k<4;k++){const j=(k+1)%4;t.quad(bottom[k],bottom[j],top[j],top[k],k===0?rust:col,2);t.beam(top[k],top[j],.035,[.24,.29,.25],2,4);}
  t.box(-.705,.66,.16,.025,.29,.42,rust,2);t.box(-.716,.93,-.28,.018,.055,.38,[.65,.67,.54],7);
  if(i!==8){t.quad([-.29,1.04,.10],[.39,1.04,.10],[.39,1.61,.10],[-.29,1.61,.10],[.58,.44,.27],7);t.box(-.22,.94,-.25,.46,.38,.42,C.dark,2);}
 }
}
function containerWallMesh(g){for(let i=1;i<containerWall.length;i++){
 const a=containerWall[i-1],b=containerWall[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]),t=K.frame(g,...a,Math.atan2(b[1]-a[1],b[0]-a[0])),face=i===1?.128:-.128;
 t.box(len/2,.02,0,len,1.48,.24,[.26,.48,.36],1);t.box(len/2,1.50,0,len+.04,.09,.31,[.34,.55,.41],1);
 for(let row=0;row<8;row++){const y=.12+row*.18;t.quad([0,y,face],[len,y,face],[len,y+.012,face],[0,y+.012,face],[.38,.55,.43],1);}
}}
function laneMesh(g){const t=K.frame(g);for(const run of southHedgeRuns)hedgeMesh(g,run);hedgeMesh(g,cafeHedge,.65,1.03);
 T.yardMesh(g);
 for(const [x,z] of conifers){t.oval(x,1.05,z,.56,1.01,.53,[.15,.28,.18]);t.oval(x,1.83,z,.35,.60,.36,[.17,.32,.19]);}
 polygon(g,yard,.018,C.concrete);containerWallMesh(g);bins.forEach(([x,z],i)=>binMesh(g,x,z,i));
 for(let i=0;i<3;i++)t.box(139.8+(i%2)*.43,.04,-218.8+i*1.04,.42,.38,.39,C.dark,2);
 t.box(box[0],.04,box[1],.96,.91,.64,[.25,.49,.38],2);for(const u of [-.34,.34])t.box(box[0]+u,.07,box[1]-.332,.025,.83,.025,[.37,.60,.47],2);
 for(const [x,z] of [pole])t.beam([x,.04,z],[x,6.40,z],.085,[.64,.65,.57],1,8);
 const wirePoints=[[135.5,5.95,-225.3],[pole[0],6.28,pole[1]],[142.36,6.25,-171.62]];
 for(let j=1;j<wirePoints.length;j++)for(let line=0;line<4;line++){const a=wirePoints[j-1],b=wirePoints[j];let last;for(let i=0;i<=18;i++){const f=i/18,p=[a[0]+(b[0]-a[0])*f+line*.16,a[1]+(b[1]-a[1])*f-.24*Math.sin(Math.PI*f)-line*.15,a[2]+(b[2]-a[2])*f];if(last)t.beam(last,p,.007,[.23,.25,.21],2,4);last=p;}}
}
const inHut=T.inHut;
function solid(x,z){if(J.inside(annex,x,z)||J.inside(shed,x,z)||inHut(x,z)||T.solid(x,z))return true;
 if(southHedgeRuns.some(run=>J.distance(run,x,z)<.37)||J.distance(cafeHedge,x,z)<.35||conifers.some(p=>Math.hypot(x-p[0],z-p[1])<.52))return true;
 if(bins.some((p,i)=>Math.abs(x-p[0])<(i<6?.63:.80)&&Math.abs(z-p[1])<(i<6?.72:.76))||J.distance(containerWall,x,z)<.15||Math.abs(x-box[0])<.51&&Math.abs(z-box[1])<.36||Math.hypot(x-pole[0],z-pole[1])<.20)return true;
 const a=porch[3],b=porch[2],lineZ=a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]);return x>a[0]&&x<b[0]&&Math.abs(z-lineZ)<.10&&Math.abs(x-145.1)>.50;
}
function clearsTree(x,z){return T.clearsTree(x,z)||x>119&&x<158&&z>-232&&z<-180&&(J.inside(lawn,x,z)||J.inside(porch,x,z)||J.inside(yard,x,z)||J.distance(axis,x,z)<halfRoad+.65||J.distance(eastWalk,x,z)<1.22||J.distance(porchApproach,x,z)<1.05||J.distance(yardApproach,x,z)<1.05||J.inside(annex,x,z)||J.inside(shed,x,z)||inHut(x,z,1.0));}
function cells(park,fn){for(let iz=Math.max(0,Math.floor((-231-park.z0)/park.mpp));iz<=Math.min(park.h-1,Math.ceil((-181-park.z0)/park.mpp));iz++)for(let ix=Math.max(0,Math.floor((119-park.x0)/park.mpp));ix<=Math.min(park.w-1,Math.ceil((167-park.x0)/park.mpp));ix++)fn(iz*park.w+ix,park.x0+(ix+.5)*park.mpp,park.z0+(iz+.5)*park.mpp);}
function applyGround(cats,park){cells(park,(i,x,z)=>{const old=cats[i]&31;if([4,5,12,13].includes(old))return;
 if(J.inside(lawn,x,z)||J.distance(axis,x,z)<2.7&&[2,3].includes(old))cats[i]=65;
 const toiletGround=T.ground(x,z);if(toiletGround)cats[i]=toiletGround;
 if(J.distance(porchApproach,x,z)<.56||J.distance(yardApproach,x,z)<.62||J.inside(porch,x,z)||J.inside(yard,x,z))cats[i]=66;
 if(J.distance(eastWalk,x,z)<.68)cats[i]=67;
 if(J.distance(axis,x,z)<halfRoad)cats[i]=67;
});}
function applyObstacles(cats,park){cells(park,(i,x,z)=>{if(![4,5].includes(cats[i]&31)&&(solid(x,z)||T.solid(x,z,park.mpp*.42)||Math.hypot(x-pole[0],z-pole[1])<.20+park.mpp*.42))cats[i]=77;});}
const api={station,views,axis,halfRoad,eastWalk,porchApproach,yardApproach,annex,porch,hut,shed,yard,lawn,southHedge,southHedgeRuns,cafeHedge,conifers,bins,containerWall,box,pole,trees,entries,annexMesh,hutMesh,shedMesh,laneMesh,solid,clearsTree,applyGround,applyObstacles};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkKhutorokLane=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-suspension-bridge.js ===
// Suspension footbridge OSM 46869602; photo-led proportions, not a survey.
(function(root){
'use strict';
const a=[-14.16,432.42],b=[-41.6,471.92],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
const dx=(b[0]-a[0])/length,dz=(b[1]-a[1])/length;
const width=2.2,missing=[19,43,78,109,137],pitch=.31;
// The two road/footpath openings marked by the user beside the bridgehead.
const fenceGaps=[{x:7,z:440,r:6,cat:3},{x:11.5,z:409.6,r:3.5,cat:2}];
function fenceGap(x,z){return fenceGaps.find(p=>Math.hypot(x-p.x,z-p.z)<p.r);}
function local(x,z){return {s:(x-a[0])*dx+(z-a[1])*dz,l:(x-a[0])*dz-(z-a[1])*dx};}
function at(s,l,y){return [a[0]+dx*s+dz*l,y,a[1]+dz*s-dx*l];}
function smooth(t){t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);}
function deck(s){return .55+.70*Math.pow(2*Math.max(0,Math.min(1,s/length))-1,2);}
function height(x,z){
 const {s,l}=local(x,z);
 if(s>=-2&&s<=.5&&l>=1.1&&l<=5.2)return 1.25*(1-smooth((l-1.6)/3.6));
 if(s< -8||s>length+6||Math.abs(l)>1.65)return null;
 return s<0?1.25*smooth((s+8)/6):s>length?1.25*(1-smooth((s-length)/6)):deck(s);
}
function surface(x,z){
 const {s,l}=local(x,z);
 if(s>=-2.4&&s<=.7&&l>=1&&l<=6)return 2;
 if(s< -9||s>length+7)return null;
 if(s<0||s>length)return Math.abs(l)<1.65?2:null;
 if(Math.abs(l)<=width/2)return 2;
 return Math.abs(l)<1.55?13:null;
}
function clearsTree(x,z){const {s,l}=local(x,z);return (s> -9&&s<length+7&&Math.abs(l)<2.1)||(s> -3&&s<1.2&&l>0&&l<6.5);}
function entries(){const c=at(length/2,0,0);return [{id:'suspension-bridge',kind:'suspensionBridge',cx:c[0],cz:c[2]}];}
function applyGround(cats,park){
 for(const p of fenceGaps){
  for(let iz=Math.max(0,Math.floor((p.z-p.r-park.z0)/park.mpp));iz<Math.min(park.h,Math.ceil((p.z+p.r-park.z0)/park.mpp));iz++)
  for(let ix=Math.max(0,Math.floor((p.x-p.r-park.x0)/park.mpp));ix<Math.min(park.w,Math.ceil((p.x+p.r-park.x0)/park.mpp));ix++){
   const x=park.x0+(ix+.5)*park.mpp,z=park.z0+(iz+.5)*park.mpp,i=iz*park.w+ix;
   if(Math.hypot(x-p.x,z-p.z)<p.r&&(cats[i]&31)===13)cats[i]=64|p.cat;
  }
 }
 for(let iz=Math.max(0,Math.floor((a[1]-12-park.z0)/park.mpp));iz<Math.min(park.h,Math.ceil((b[1]+12-park.z0)/park.mpp));iz++)
 for(let ix=Math.max(0,Math.floor((b[0]-12-park.x0)/park.mpp));ix<Math.min(park.w,Math.ceil((a[0]+12-park.x0)/park.mpp));ix++){
  const x=park.x0+(ix+.5)*park.mpp,z=park.z0+(iz+.5)*park.mpp,{s,l}=local(x,z),i=iz*park.w+ix;
  // Keep water visible below missing planks; navigation uses the analytic deck.
  if(s>1&&s<length-1&&Math.abs(l)<1.6)cats[i]=64|4;
  else if(surface(x,z)===2)cats[i]=64|2;
 }
}
function build(g){
 const steel=[.19,.18,.15],cable=[.27,.24,.18],concrete=[.52,.52,.47];
 const beam=(s,l,y,t,m,v,r,c)=>g.beam(at(s,l,y),at(t,m,v),r,c||cable,2,6);
 const n=Math.ceil(length/pitch);
 for(let i=0;i<n;i++){
  if(missing.includes(i))continue;
  const s=i*pitch,t=Math.min(length,(i+1)*pitch-.018),edge=width/2+.035*Math.sin(i*7.3),shift=.035*Math.sin(i*3.1);
  const col=[.43,.40,.33].map((c,k)=>c+(.035*Math.sin(i*2.7))+(k===2?.01:0));
  const p=[at(s,-edge+shift,deck(s)),at(t,-edge+shift,deck(t)),at(t,edge+shift,deck(t)),at(s,edge+shift,deck(s))];
  g.quad(...p,col,4);
  for(let j=0;j<4;j++){const k=(j+1)%4;g.quad(p[k],p[j],[p[j][0],p[j][1]-.075,p[j][2]],[p[k][0],p[k][1]-.075,p[k][2]],col.map(c=>c*.7),4);}
  // Long grain cracks run across each weathered plank.
  if(i%3===0)beam(s+.09,-edge+.12,deck(s+.09)+.003,s+.09,edge-.18,deck(s+.09)+.003,.004,[.25,.23,.19]);
 }
 for(const side of [-1,1]){
  const l=side*1.12;
  for(let s=0;s<length;s+=.5){
   const t=Math.min(length,s+.5),top=u=>deck(u)+1.35+1.55*Math.pow(2*u/length-1,2);
   beam(s,l,top(s),t,l,top(t),.024);
   for(const rise of [.48,.92]){
    const rail=u=>deck(u)+rise-.10*Math.sin(Math.PI*((u%2)/2));
    beam(s,l,rail(s),t,l,rail(t),.013);
   }
   beam(s,side*.94,deck(s)-.11,t,side*.94,deck(t)-.11,.025,steel);
  }
  for(let s=.4;s<length;s+=2){
   const top=deck(s)+1.35+1.55*Math.pow(2*s/length-1,2);
   beam(s,l,deck(s)-.12,s,l,top,.013,steel);
   g.box(...at(s,l,deck(s)-.13),.065,.19,.065,steel,2);
  }
 }
 for(const s of [0,length]){
  for(const l of [-1.48,1.48])beam(s,l,.05,s,l,4.5,.10,concrete);
  beam(s,-1.48,4.4,s,1.48,4.4,.09,steel);
 }
 // Concrete bridgehead, with the photographed stairs descending sideways.
 g.quad(at(-2,-1.6,1.25),at(0,-1.6,1.25),at(0,1.6,1.25),at(-2,1.6,1.25),concrete,1);
 for(let i=0;i<10;i++){
  const l=1.6+i*.36,h=1.25*(1-i/10),t=l+.36;
  g.quad(at(-2,l,h),at(.5,l,h),at(.5,t,h),at(-2,t,h),concrete,1);
  g.quad(at(-2,t,h),at(.5,t,h),at(.5,t,h-.125),at(-2,t,h-.125),[.39,.40,.36],1);
 }
 for(const s of [-2.15,.65])for(let i=0;i<10;i++){
  const l=1.6+i*.36,h=1.25*(1-i/10);
  beam(s,l,h+.25,s,l+.36,h+.125,.13,concrete);
 }
 // Short landings blend into the existing shore paths without a raised lip.
 for(const end of [0,length])for(let i=0;i<12;i++){
  const s=end===0?-8+i*6/12:length+i*6/12,t=s+.5;
  const h=u=>end===0?1.25*smooth((u+8)/6):1.25*(1-smooth((u-length)/6));
  g.quad(at(s,-1.5,h(s)),at(t,-1.5,h(t)),at(t,1.5,h(t)),at(s,1.5,h(s)),concrete,1);
 }
}
const api={a,b,length,dx,dz,width,missing,pitch,fenceGaps,fenceGap,local,at,deck,height,surface,clearsTree,entries,applyGround,build};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkSuspensionBridge=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-zoo.js ===
// A fictional walkable zoo inside the mapped Safari Park, not a surveyed layout.
(function(root){
'use strict';
const pens=[
 {id:'giraffe',name:'ЖИРАФЫ',x:-120,z:-160,w:38,d:28,count:3,color:[.77,.58,.27]},
 {id:'zebra',name:'ЗЕБРЫ',x:-145,z:-110,w:34,d:30,count:4,color:[.82,.82,.73]},
 {id:'lion',name:'ЛЬВЫ',x:-48,z:-112,w:28,d:34,count:2,color:[.66,.44,.20]},
 {id:'elephant',name:'СЛОНЫ',x:-125,z:-35,w:38,d:34,count:2,color:[.47,.49,.47]},
 {id:'monkey',name:'ОБЕЗЬЯНЫ',x:-48,z:-30,w:26,d:30,count:5,color:[.36,.23,.13]},
 {id:'flamingo',name:'ФЛАМИНГО',x:-1,z:-181,w:28,d:18,count:9,color:[.92,.49,.53],water:true}
];
const walks=[[[32,-193],[28,-199],[23,-210],[-24,-210],[-33,-186],[-30,-161],[-64,-136],[-88,-111],[-95,-75],[-95,-10]],
 [[-30,-161],[-53,-179],[-96,-181],[-146,-181]],
 [[-96,-181],[-98,-152],[-98,-142],[-113,-133],[-115,-110],[-95,-75]],
 [[-88,-111],[-69,-111]], [[-95,-35],[-69,-35]], [[-95,-60],[-70,-60],[-25,-65]],
 [[-113,-133],[-145,-133]], [[-95,-60],[-125,-60]],
 [[-69,-111],[-69,-136],[-48,-136]], [[-69,-35],[-69,-53],[-48,-53]]];
const start={x:-96,z:-181,heading:-2.2};
const legSpec={giraffe:{x:.40,z:.85,y:1.7,r:.11},zebra:{x:.30,z:.63,y:.9,r:.10},lion:{x:.33,z:.67,y:.65,r:.12},elephant:{x:.62,z:1.0,y:1.15,r:.23},monkey:{x:.19,z:.28,y:.52,r:.07},flamingo:{x:.12,z:0,y:.90,r:.028}};
function distance(path,x,z){let best=Infinity;for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],dx=b[0]-a[0],dz=b[1]-a[1],u=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz)));best=Math.min(best,Math.hypot(x-a[0]-u*dx,z-a[1]-u*dz));}return best;}
function inPen(p,x,z,margin=0){return Math.abs(x-p.x)<p.w/2+margin&&Math.abs(z-p.z)<p.d/2+margin;}
function solid(x,z,r=0){return pens.some(p=>!p.water&&inPen(p,x,z,r));}
function clearsTree(x,z){return pens.some(p=>!p.water&&inPen(p,x,z,4.5))||walks.some(p=>distance(p,x,z)<3.6);}
function replacesFence(x,z){return walks.some(p=>distance(p,x,z)<2.6)&&x<34&&z> -216&&z< -8;}
function applyGround(cats,park){
 for(let iz=Math.max(0,Math.floor((-214-park.z0)/park.mpp));iz<Math.min(park.h,Math.ceil((-7-park.z0)/park.mpp));iz++)
 for(let ix=Math.max(0,Math.floor((-167-park.x0)/park.mpp));ix<Math.min(park.w,Math.ceil((37-park.x0)/park.mpp));ix++){
  const x=park.x0+(ix+.5)*park.mpp,z=park.z0+(iz+.5)*park.mpp,i=iz*park.w+ix,c=cats[i]&31;
  if(c===4||c===5)continue;
  const pen=pens.find(p=>!p.water&&inPen(p,x,z));
  if(pen)cats[i]=64|32|6;
  else if(walks.some(p=>distance(p,x,z)<2.2))cats[i]=64|2;
 }
}
function entries(){return pens.map(p=>({id:'zoo:'+p.id,kind:'zooEnclosure',cx:p.x,cz:p.z,pen:p}));}
function oval(g,x,y,z,rx,ry,rz,col,material=7){
 const at=(i,j)=>{const a=i*Math.PI/5,b=-Math.PI/2+j*Math.PI/5;return [x+Math.cos(a)*Math.cos(b)*rx,y+Math.sin(b)*ry,z+Math.sin(a)*Math.cos(b)*rz];};
 for(let j=0;j<5;j++)for(let i=0;i<10;i++)g.quad(at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1),typeof col==='function'?col(i,j):col,material);
}
function enclosure(g,e,label){const p=e.pen,wood=[.37,.27,.17],steel=[.26,.31,.25],rock=[.53,.51,.43];
 const xmin=p.x-p.w/2,xmax=p.x+p.w/2,zmin=p.z-p.d/2,zmax=p.z+p.d/2;
 // The waterbird pond keeps its existing bank and surface.
 if(!p.water){
  for(const [a,b] of [[[xmin,zmin],[xmax,zmin]],[[xmax,zmin],[xmax,zmax]],[[xmax,zmax],[xmin,zmax]],[[xmin,zmax],[xmin,zmin]]]){
   const len=Math.hypot(b[0]-a[0],b[1]-a[1]);
   for(let s=0;s<=len;s+=2.5){const u=s/len,x=a[0]+(b[0]-a[0])*u,z=a[1]+(b[1]-a[1])*u;g.box(x,0,z,.14,1.5,.14,wood,4);}
   for(const y of [.45,1.05,1.45])g.beam([a[0],y,a[1]],[b[0],y,b[1]],.035,steel,2,5);
   // Thin upright bars make an actual enclosure while leaving animals visible.
   for(let s=.4;s<len;s+=.65){const u=s/len,x=a[0]+(b[0]-a[0])*u,z=a[1]+(b[1]-a[1])*u;g.beam([x,.08,z],[x,1.45,z],.012,steel,2,4);}
  }
  const roof=p.id==='giraffe'?4.8:3.1,at=[p.x- p.w*.25,p.z+p.d*.27];
  for(const dx of [-2.5,2.5])for(const dz of [-2,2])g.box(at[0]+dx,.01,at[1]+dz,.20,roof,.20,wood,4);
  g.box(at[0],roof,at[1],6,.18,5,[.33,.27,.19],4);
  for(let i=0;i<4;i++)oval(g,p.x+Math.cos(i*2)*p.w*.25,.3,p.z+Math.sin(i*2)*p.d*.23,1.1,.6,.8,rock,1);
  if(p.id==='monkey')for(let i=0;i<3;i++){
   const x=p.x-5+i*5;g.beam([x,.1,p.z],[x,3.5,p.z],.18,wood,4,6);if(i)g.beam([x-5,3,p.z],[x,2.5,p.z],.045,wood,4,5);
  }
 }
 const sx=p.x,sz=p.water?-211.5:p.z-p.d/2-1.2;
 for(const x of [sx-1.6,sx+1.6])g.box(x,.02,sz,.10,1.85,.10,wood,4);
 g.box(sx,1.3,sz,3.7,.72,.14,[.18,.32,.23],4);
 if(label){const t={beam:(a,b,r,c,m,n)=>g.beam([sx-a[0],a[1],sz-.085-a[2]],[sx-b[0],b[1],sz-.085-b[2]],r,c,m,n)};label(t,p.name,1.53,0,3.2,.31,[.95,.89,.70]);}
}
function animal(g,kind,part){
 const p=pens.find(p=>p.id===kind),c=p.color,legs=legSpec[kind],dark=[.12,.12,.11],ivory=[.87,.86,.73];
 if(part==='leg'){g.box(0,-legs.y,0,legs.r*2,legs.y,legs.r*2,c,7);if(kind!=='flamingo')g.box(0,-legs.y,-legs.r*.4,legs.r*2.3,.12,legs.r*3,dark,7);return;}
 const body=kind==='elephant'?[.86,1.0,1.6]:kind==='giraffe'?[.56,.66,1.3]:kind==='flamingo'?[.30,.30,.58]:kind==='monkey'?[.31,.40,.46]:[.48,.49,1.05];
 const y=legs.y+body[1]*.65;
 const coat=(i,j)=>kind==='zebra'?(Math.floor((Math.sin((i+.5)*Math.PI/5)*Math.cos(-Math.PI/2+(j+.5)*Math.PI/5)+1)*8)%2?dark:ivory):kind==='giraffe'?((i*3+j)%4===0?[.39,.25,.12]:c):c;
 oval(g,0,y,0,...body,coat);
 let headY=y+.45,headZ=-body[2];
 if(kind==='giraffe'){
  g.beam([0,y,-.7],[0,4.15,-1.1],.23,c,7,8);headY=4.25;headZ=-1.25;
  oval(g,0,headY,headZ,.27,.29,.55,c);
  for(const x of [-.15,.15]){g.beam([x,4.42,-1.10],[x,4.77,-1.1],.045,c,7,5);oval(g,x,4.78,-1.1,.075,.07,.07,dark);oval(g,x*2,4.45,-1.04,.19,.08,.12,c);}
  for(let i=0;i<6;i++)oval(g,.20,y+.4+i*.22,-.78-i*.045,.045,.07,.10,[.41,.26,.12]);
 }else if(kind==='flamingo'){
  const neck=[[0,y,-.4],[0,1.65,-.64],[0,2.0,-.49],[0,2.15,-.77]];
  for(let i=1;i<neck.length;i++)g.beam(neck[i-1],neck[i],.065,c,7,6);
  headY=2.15;headZ=-.82;oval(g,0,headY,headZ,.13,.13,.22,c);g.beam([0,2.12,-.95],[0,2.02,-1.14],.065,ivory,7,5);g.beam([0,2.02,-1.14],[0,1.96,-1.17],.06,dark,7,5);
 }else{
  if(kind==='lion')oval(g,0,headY-.04,headZ+.10,.63,.66,.44,[.37,.22,.11]);
  oval(g,0,headY,headZ,kind==='elephant'?.55:.34,kind==='elephant'?.6:.35,.48,c);
  if(kind==='zebra')g.box(0,y+.4,-.38,.10,.24,1.3,dark,7);
  for(const side of [-1,1])oval(g,side*(kind==='elephant'?.61:.27),headY+.16,headZ+.10,kind==='elephant'?.40:.14,kind==='elephant'?.67:.18,.10,c);
  if(kind==='elephant'){
   for(let i=0;i<5;i++)g.beam([0,headY-i*.32,headZ-.38-i*.10],[0,headY-(i+1)*.32,headZ-.48-i*.10],.16-i*.017,c,7,7);
   for(const side of [-1,1])g.beam([side*.29,headY-.24,headZ-.30],[side*.37,headY-.54,headZ-.95],.055,ivory,7,5);
  }else oval(g,0,headY-.10,headZ-.37,.23,.15,.26,kind==='monkey'?[.70,.52,.35]:c);
 }
 const eyeX=kind==='giraffe'?.24:kind==='elephant'?.42:kind==='flamingo'?.115:.28;
 for(const side of [-1,1])oval(g,side*eyeX,headY+.08,headZ-.24,.045,.05,.04,dark);
 if(kind!=='flamingo'){
  const tailLength=kind==='monkey'?1.4:.7;
  g.beam([0,y,body[2]*.85],[.18,y+.25,body[2]+tailLength],.045,c,7,5);
  oval(g,.18,y+.25,body[2]+tailLength,.09,.10,.10,dark);
 }
}
function create(sample){
 const animals=[];
 pens.forEach((p,index)=>{
  for(let i=0;i<p.count;i++){
   const x=p.x+((i%3)-1)*p.w*.18,z=p.z+(Math.floor(i/3)-.5)*p.d*.18;
   if(p.water&&sample&&(sample(x,z)&31)!==4)continue;
   animals.push({species:p.id,pen:index,x,z,heading:i*1.8,phase:i,wait:i*.4,target:null,v:0,serial:animals.length});
  }
 });return {animals,time:0};
}
function update(pop,dt){
 pop.time+=dt;
 pop.animals.forEach(d=>{
  const p=pens[d.pen];d.phase+=dt*(d.v?5:1);d.wait-=dt;d.v=0;
  if(d.wait>0)return;
  if(!d.target){const a=d.serial*2.4+pop.time*.23;d.target={x:p.x+Math.cos(a)*(p.w/2-4),z:p.z+Math.sin(a)*(p.d/2-4)};}
  const dx=d.target.x-d.x,dz=d.target.z-d.z,dist=Math.hypot(dx,dz),speed=d.species==='elephant'?.5:d.species==='flamingo'?.25:.75;
  if(dist<.15){d.target=null;d.wait=2+(d.serial%4);return;}
  const step=Math.min(dist,speed*dt);d.x+=dx/dist*step;d.z+=dz/dist*step;d.heading=Math.atan2(dx,-dz);d.v=speed;
 });
}
const api={pens,walks,start,legSpec,distance,inPen,solid,clearsTree,replacesFence,applyGround,entries,enclosure,animal,create,update};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkZoo=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-challenges.js ===
// Activity locations follow the park's existing paths and clearings.
(function (root) {
  'use strict';

  const basket = { x:112.5, z:188.5, heading:-1.1 };
  const groves = [
    { x:97, z:183.5, clue:'У западной аллеи, за кромкой тропы', patches:[[100,184],[94,183]] },
    { x:125.5, z:163, clue:'У северной тропы, между стволами', patches:[[124,167],[127,159]] },
    { x:128, z:211.5, clue:'В лесу к юго-востоку от развилки', patches:[[129,208],[126.8,215.2]] }
  ];
  const mushrooms = groves.flatMap((grove,area) => grove.patches.map(([x,z]) => ({x,z,area})));

  const grid = { x:68.1, z:-149, heading:2.929 };
  const raceSign = { x:65, z:-148.9, heading:grid.heading };
  const halfWidth = 1.85;
  const gates = [
    [72.3,-130,2.929], [77.13,-106,2.929], [80.25,-92,2.959],
    [98,-83.27,1.464,'На перекрёстке налево'], [123,-86.1,1.464],
    [145.25,-103,-.072,'На перекрёстке налево'], [144.5,-118.5,-.044]
  ].map(([x,z,heading,hint]) => ({x,z,heading,hint,forwardX:Math.sin(heading),forwardZ:-Math.cos(heading)}));
  const lane = [
    [grid.x,grid.z], [81.1,-87], [84.2,-82.5], [86.5,-81.9],
    [141.5,-87.6], [144.5,-89.4], [145.65,-93], [144.5,-118.5]
  ];

  function crossing(gate, oldX, oldZ, x, z) {
    const {forwardX,forwardZ} = gate;
    const from = (oldX-gate.x) * forwardX + (oldZ-gate.z) * forwardZ;
    const to = (x-gate.x) * forwardX + (z-gate.z) * forwardZ;
    if (from >= 0 || to < 0) return null;
    const t = from / (from - to);
    const dx = oldX + (x-oldX) * t - gate.x;
    const dz = oldZ + (z-oldZ) * t - gate.z;
    return Math.abs(dz * forwardX - dx * forwardZ) <= halfWidth ? t : null;
  }

  function timeLabel(seconds, digits = 2) {
    return seconds.toFixed(digits).replace('.',',') + ' с';
  }

  const api = {basket, groves, mushrooms, grid, raceSign, gateHalfWidth:halfWidth, gates, lane, crossing, timeLabel};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ParkChallenges = api;
})(typeof window !== 'undefined' ? window : globalThis);
;
// === park-photo.js ===
// Shore subjects and framing rules shared by the game and its tests.
(function (root) {
  'use strict';

  const tasks = [
    {id:'buoy',title:'Буй крупным планом',hint:'С конца настила сними красный буй крупным планом'},
    {id:'gull',title:'Чайка над водой',hint:'Дождись, когда чайка взлетит с буйка'},
    {id:'pier',title:'Причал с воды',hint:'Возьми лодку или катамаран, отплыви к метке и сними причал целиком'}
  ];

  function course(dock, buoy, local) {
    const at = (across,along) => local(dock,across,-along);
    const entrance = at(0,12.7);
    const tip = at(0,dock.length - 1.45), edge = at(0,dock.length - .05);
    return {station:{...at(.94,13.7),heading:dock.heading}, entrance, tip, buoy, heading:dock.heading,
      water:{...at(15,36),range:8}, pierEnds:[[dock.x,.14,dock.z],[edge.x,.23,edge.z]]};
  }

  function buoyLift(time) { return .034 + Math.sin(time * 2) * .023; }

  function gullPose(course, seconds, time) {
    const elapsed = seconds % 10;
    const progress = Math.max(0,(elapsed-3)/7);
    const phase = Math.PI * 2 * progress;
    const across = 4.6 * Math.sin(phase), back = 3 * (1 - Math.cos(phase));
    const c = Math.cos(course.heading), s = Math.sin(course.heading);
    const perched = elapsed < 3;
    return {x:course.buoy.x + c*across-s*back, z:course.buoy.z + s*across+c*back,
      y:1.06 + buoyLift(time) + 2.35*Math.sin(Math.PI*progress),
      heading:course.heading + Math.atan2(4.6*Math.cos(phase),-3*Math.sin(phase)),
      pitch:perched ? 0 : .24*Math.cos(Math.PI*progress), wing:seconds * 18,
      dive:null, perched, airborne:progress > .055 && progress < .945};
  }

  function lensFov(base, aspect, zoom) {
    return 2 * Math.atan(Math.tan(base / 2) * Math.max(1,1.04/aspect) / zoom);
  }

  function project(view, projection, [x,y,z], radius = 0) {
    const depth = -(view[2]*x + view[6]*y + view[10]*z + view[14]);
    if (depth <= .08 || depth > 100) return null;
    const sx = projection[0] / depth, sy = projection[5] / depth;
    return {x:(view[0]*x + view[4]*y + view[8]*z + view[12])*sx,
      y:(view[1]*x + view[5]*y + view[9]*z + view[13])*sy, rx:radius*sx, ry:radius*sy};
  }

  function inFrame(point, edge = .89) {
    return point && Math.abs(point.x) + point.rx <= edge && Math.abs(point.y) + point.ry <= edge;
  }

  function distance(actor, point) { return Math.hypot(actor.x-point.x,actor.z-point.z); }

  function grade(id, route, frame) {
    const {actor,mode,view,projection,time,bird} = frame;
    function shot(hint, points = []) { return {ready:!hint,hint,points}; }
    if (id === 'pier') {
      if (mode !== 'sail') return shot('Этот кадр снимают с лодки или катамарана');
      if (distance(actor,route.water) > route.water.range) return shot('Отплыви к метке со стороны воды');
      const points = route.pierEnds.map(end => project(view,projection,end));
      if (!points.every(point => inFrame(point))) return shot('Возьми в кадр оба конца причала',points);
      if (Math.abs(points[0].x-points[1].x) < .32) return shot('Сними причал сбоку, чтобы были видны настил и берег',points);
      return shot(null,points);
    }

    if (mode !== 'walk' || distance(actor,route.tip) > 4.5) return shot('Подойди к концу настила');
    if (id === 'buoy') {
      const p = project(view,projection,[route.buoy.x,.48+buoyLift(time),route.buoy.z],.48);
      if (!inFrame(p,.73)) return shot('Наведи центр кадра на красный буй',[p]);
      if (Math.max(p.rx,p.ry) < .13) return shot('Приблизь буй зумом, чтобы были видны полосы',[p]);
      return shot(null,[p]);
    }
    if (id === 'gull' && bird) {
      const p = project(view,projection,[bird.x,bird.y,bird.z],.49);
      if (!bird.airborne) return shot('Дождись взлёта чайки у буйка',[p]);
      if (!inFrame(p) || p.rx < .023) return shot('Поймай летящую чайку в кадр',[p]);
      return shot(null,[p]);
    }
    return shot('Наведи камеру на цель');
  }

  const api = {tasks,course,buoyLift,gullPose,lensFov,project,grade};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ParkPhoto = api;
})(typeof window !== 'undefined' ? window : globalThis);
;
// === park-venues.js ===
// Interactable locations follow the footprints already present in the world.
(function (root) {
  'use strict';

  const TAU = 2 * Math.PI;
  const families = [
    'bumper','coaster','bumper','tunnel','slide','spin','spin','jump','carousel','spin','bumper','spin',
    'carousel','water','slide','carousel','wheel','rail','pendulum','tunnel','tunnel','carousel','swing',
    'jump','carousel','spin','swing','pendulum','carousel','carousel','jump','water','water','water',
    'jump','rail','wedding','jump','pendulum','water','gallery','water','jump','bumper','pendulum','jump','gallery'
  ];
  const titles = {
    0:'Взрослый автодром',1:'Американские горки',2:'Детский автодром',3:'Трансильвания',
    8:'Карусель с зайцем',11:'Орбита-420',13:'Каноэ-ривер',14:'Дорога сказок',16:'Колесо обозрения',32:'Детские лодочки',
    39:'Детские лодочки у восточной аллеи',40:'Тир «Весёлое путешествие»',45:'Детский городок',46:'Тир у Тропиканки'
  };
  const models = {
    4:'slide',5:'rotor',7:'spring',11:'orbiter',12:'rotor',13:'pool',14:'slide',15:'rotor',
    18:'rocker',21:'rotor',22:'chairs',24:'rotor',32:'pool',33:'pool',34:'trampoline',
    35:'rail',37:'trampoline',38:'rocker',39:'pool',40:'gallery',42:'spring',44:'rocker'
  };
  const retired = new Set([10,19,20,30,31,41,43]);
  const types = {
    bumper:[20,75], coaster:[28,130], tunnel:[17,65], slide:[12,55], spin:[20,80], jump:[15,45],
    carousel:[18,70], water:[21,65], rail:[24,85], wheel:[38,120], pendulum:[23,95], swing:[23,90], gallery:[20,35]
  };
  const dishes = [
    {id:'tea',title:'Чай',price:40,restore:.55,seconds:2.0},
    {id:'bun',title:'Булочка',price:65,restore:1.25,seconds:2.7},
    {id:'meal',title:'Горячий обед',price:135,restore:4,seconds:4.1}
  ];
  const cafeNames = {alleyCafe:'Тропиканка',veranda:'Веранда',tutCoffee:'Тут кофе',bikeCafe:'Велокафе',khutorok:'Хуторок'};

  function geometry(points, x, z) {
    const [xs,zs] = [points.map(p => p[0]),points.map(p => p[1])];
    const radius=points.reduce((nearest,[ax,az],i)=>{
      const [bx,bz]=points[(i+1)%points.length],dx=bx-ax,dz=bz-az;
      const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)));
      return Math.min(nearest,Math.hypot(x-ax-dx*t,z-az-dz*t));
    },Infinity);
    return {x,z,pts:points,rx:(Math.max(...xs)-Math.min(...xs))/2,rz:(Math.max(...zs)-Math.min(...zs))/2,
      radius:Math.max(.45,radius)};
  }

  function rectangle(x,z,rx,rz) { return [[x-rx,z-rz],[x+rx,z-rz],[x+rx,z+rz],[x-rx,z+rz]]; }

  function center(points) {
    return points.reduce(([x,z],[a,b]) => [x+a/points.length,z+b/points.length],[0,0]);
  }

  function outline(points, x, z, dx, dz) {
    let extent = 0;
    for (let i=0;i<points.length;i++) {
      const [u,v]=points[i], [endX,endZ]=points[(i+1)%points.length];
      const ax=u-x, az=v-z, sx=endX-u, sz=endZ-v;
      const cross=dx*sz-dz*sx;
      if (Math.abs(cross)<1e-6) continue;
      const a=(ax*dz-az*dx)/cross, t=(ax*sz-az*sx)/cross;
      if (a>=0 && a<=1) extent=Math.max(extent,t);
    }
    return extent;
  }

  function gateFor(site, world, used, explicit) {
    function clear(x,z) { return !world.blocked(x,z,.36) && world.surface(x,z)!==0 && world.surface(x,z)!==10; }
    function gate(x,z) { return {x,z,heading:Math.atan2(site.x-x,z-site.z)}; }
    if (explicit && clear(...explicit)) return gate(...explicit);
    let best = null, bestCost = Infinity;
    for (let i=0;i<32;i++) {
      const yaw=TAU*i/32, dx=Math.cos(yaw), dz=Math.sin(yaw);
      const edge=outline(site.pts,site.x,site.z,dx,dz);
      for (const offset of [1.05,1.85,3.1,4.6,6.2,8.2,11.2]) {
        const x=site.x+(edge+offset)*dx,z=site.z+(edge+offset)*dz;
        if (!clear(x,z) || !clear(x+dx*.8,z+dz*.8)) continue;
        const paved=[2,3,9,11].includes(world.surface(x,z));
        const neighbor=used.some(at => Math.hypot(at.x-x,at.z-z)<2.7);
        const cost=offset+(paved ? 0 : 4.7)+(neighbor ? 12 : 0);
        if (cost<bestCost) { best=gate(x,z); bestCost=cost; }
      }
    }
    return best;
  }

  function catalog(park, entries, wheel, world) {
    const used=[], rides=[];
    for (const [index,raw] of park.rides.entries()) {
      const type=families[index];
      if (!type || type==='wedding' || retired.has(index)) continue;
      const id='ride-r'+index, entry=entries.find(item => item.id==='r'+index);
      const [x,z]=entry ? [entry.cx,entry.cz] : center(raw.pts);
      const fps=index===46 ? rectangle(x,z,1.9,3) : index===45 ? rectangle(x,z,2.8,8) :
        index===8 ? rectangle(x,z,2.4,2.4) : raw.pts;
      const site=geometry(fps,x,z), [duration,price]=types[type];
      const gate=gateFor(site,world,used,index===46 ? [51.13,-262.8] : null);
      if (!gate) continue;
      used.push(gate);
      rides.push({...site,id,index,type,model:models[index],title:titles[index]||raw.name,gate,duration,price,
        wheel:type==='wheel' ? wheel : null});
    }
    const cafes=[];
    for (const entry of entries.filter(entry => Object.hasOwn(cafeNames,entry.kind))) {
      const site=geometry(entry.pts,entry.cx,entry.cz);
      const gate=gateFor(site,world,used,entry.kind==='alleyCafe' ? [47.08,-281.60] : null);
      if (!gate) continue;
      used.push(gate);
      cafes.push({id:'cafe-'+entry.id,title:cafeNames[entry.kind],type:'cafe',gate,
        seat:entry.kind==='alleyCafe' ? world.terraceSeat : null});
    }
    return {rides,cafes};
  }

  function ease(t) { return t*t*(3-2*t); }
  function track(ride, turn, coaster) {
    const a=turn*TAU, {x,z,rx,rz}=ride;
    if (coaster) return [x+Math.cos(a)*(rx-2),2.1+8*((1+Math.sin(a))/2)**2+2*Math.sin(a*2)**2,z+Math.sin(a)*(rz-2)];
    return [x+Math.cos(a)*rx*.78,.55+.28*Math.sin(a*2),z+Math.sin(a)*rz*.78];
  }

  function facing(x,y,z,heading,roll=0) { return {x,y,z,heading,roll}; }

  function slidePoint(ride,t) {
    const a=t*Math.PI, r=ride.radius;
    return [ride.x+r*.64*Math.cos(a),.31+Math.max(1,r*.43)*(1-t)**1.35,ride.z+r*.28*Math.sin(a)];
  }

  function rockerLength(ride) {
    return Math.max(.63,Math.min(5.45,ride.radius,ride.rz*.79));
  }

  function orbitFrame(ride,time) {
    const t=Math.max(0,Math.min(1,time/ride.duration));
    const tilt=.79*Math.sin(Math.PI*t)**2, radius=ride.radius*.63;
    return {angle:6*Math.PI*ease(t),tilt,y:.66+radius*Math.sin(tilt),radius};
  }

  function orbitRotor(g,ride) {
    const radius=ride.radius*.63, silver=[.83,.86,.85], blue=[.13,.38,.68], cushion=[.095,.20,.30];
    const ring=(a,y,r)=>[Math.sin(a)*r,y,-Math.cos(a)*r];
    for(let i=0;i<24;i++){
      const a=i*TAU/24,b=(i+1)*TAU/24;
      g.tri([0,0,0],ring(b,0,radius+.40),ring(a,0,radius+.40),silver,2);
      g.beam(ring(a,0,radius+.43),ring(b,0,radius+.43),.063,blue,2,4);
      if(i%2)continue;
      const [x,,z]=ring(a,0,radius);
      g.beam([0,-.12,0],[x,-.07,z],.047,silver,2,4);
      g.box(x,.06,z,.56,.23,.48,blue,7);
      g.box(x,.275,z,.49,.24,.18,cushion,7);
    }
  }

  function ridePose(ride, time) {
    const t=Math.max(0,Math.min(1,time/ride.duration)), u=ease(t), {x,z,type}=ride;
    const r=ride.radius, a=TAU*u, bob=Math.sin(a*3)**2;
    const energy=Math.sin(Math.PI*t)**2;
    if (ride.model==='orbiter') {
      const frame=orbitFrame(ride,time), dx=Math.sin(frame.angle)*frame.radius, seat=.32;
      return facing(x+Math.cos(frame.tilt)*dx-seat*Math.sin(frame.tilt),
        frame.y+Math.sin(frame.tilt)*dx+seat*Math.cos(frame.tilt),z-Math.cos(frame.angle)*frame.radius,
        frame.angle,frame.tilt*Math.cos(frame.angle));
    }
    if (type==='wheel') {
      const w=ride.wheel, phase=a-Math.PI/2, dx=Math.cos(phase)*w.radius;
      return {...facing(w.x+Math.cos(w.yaw)*dx,w.hub+Math.sin(phase)*w.radius-1.29,w.z+Math.sin(w.yaw)*dx,w.yaw+Math.PI),phase};
    }
    if (type==='coaster' || type==='rail') {
      const turn=(type==='coaster' ? .75 : .60)+u*(type==='coaster' ? 1 : 2);
      const [px,py,pz]=track(ride,turn,type==='coaster');
      const [qx,,qz]=track(ride,turn+.002,type==='coaster');
      return facing(px,py+.69,pz,Math.atan2(qx-px,pz-qz),type==='coaster' ? energy*Math.sin(a*2)*.18 : 0);
    }
    if (type==='pendulum') {
      if (ride.model==='rocker') {
        const length=rockerLength(ride), angle=Math.sin(a*2)*energy*.94;
        return facing(x,.83+length*(1-Math.cos(angle)),z+length*Math.sin(angle),Math.PI/2,angle*.5);
      }
      const length=Math.min(6.4,Math.max(2.0,r)), angle=Math.sin(a*3)*energy*1.04;
      return facing(x,3.21+length*(1-Math.cos(angle)),z+length*Math.sin(angle),0,angle*.24);
    }
    if (type==='jump') return {...facing(x+r*.38*Math.sin(a),.83+(1.85+.08*r)*bob,z+r*.30*Math.sin(a*2),a),standing:true};
    if (type==='slide') {
      const [px,py,pz]=slidePoint(ride,u),[qx,,qz]=slidePoint(ride,u+.002);
      return facing(px,py+.53,pz,Math.atan2(qx-px,pz-qz));
    }
    if (type==='tunnel') return facing(x+r*.57*Math.sin(a),.69,z+r*.42*Math.cos(a),a+Math.PI/2);
    if (type==='swing') {
      const height=ride.model==='chairs' ? Math.min(2.4,r*.35) : 5.1;
      return facing(x+r*.56*Math.sin(a*2),1.02+height*energy,z-r*.56*Math.cos(a*2),a*2+Math.PI/2,energy*.24);
    }
    const orbit=type==='spin' ? a*3 : type==='carousel' ? a*2 : a;
    const radius=r*(type==='bumper' ? .63+.13*Math.sin(a*3) : type==='water' ? .63 : .56);
    const y=type==='carousel' ? 1.1+.3*bob : type==='spin' ? .85+.29*bob : .78;
    return facing(x+Math.sin(orbit)*radius,y,z-Math.cos(orbit)*radius,orbit+Math.PI/2,type==='spin' ? energy*.12 : 0);
  }

  function entries(park) {
    return park.rides.flatMap((ride,index) => {
      const model=models[index];
      if (!model) return [];
      const [x,z]=center(ride.pts);
      return [{...geometry(ride.pts,x,z),id:'r'+index,cx:x,cz:z,index,model,
        kind:model==='rail'?'train':'venueModel'}];
    });
  }

  function clearRetiredGround(cats,park,inside) {
    for (const index of retired) {
      const path=park.rides[index].pts, xs=path.map(p=>p[0]), zs=path.map(p=>p[1]);
      const left=Math.max(0,Math.floor((Math.min(...xs)-park.x0)/park.mpp));
      const right=Math.min(park.w-1,Math.ceil((Math.max(...xs)-park.x0)/park.mpp));
      const top=Math.max(0,Math.floor((Math.min(...zs)-park.z0)/park.mpp));
      const bottom=Math.min(park.h-1,Math.ceil((Math.max(...zs)-park.z0)/park.mpp));
      for (let row=top;row<=bottom;row++) {
        for (let col=left;col<=right;col++) {
          const cell=row*park.w+col;
          if ((cats[cell]&31)!==12) continue;
          if (inside(path,park.x0+(col+.5)*park.mpp,park.z0+(row+.5)*park.mpp))
            cats[cell]=(cats[cell]&64)|11;
        }
      }
    }
  }

  function build(g,e) {
    const {x,z,model,index}=e, r=Math.max(.40,e.radius);
    const metal=[.52,.56,.57], dark=[.20,.23,.24], lime=[.27,.53,.37];
    const cream=[.88,.85,.75], blue=[.16,.44,.66], red=[.72,.24,.16], gold=[.85,.64,.22];
    const paint=[blue,red,gold,lime][index%4];
    const at=(angle,y,distance)=>[x+Math.sin(angle)*distance,y,z-Math.cos(angle)*distance];
    const rim=(inner,outer,y,color,steps=24)=>{
      for(let i=0;i<steps;i++){
        const a=-i*TAU/steps,b=-(i+1)*TAU/steps;
        g.quad(at(a,y,inner),at(a,y,outer),at(b,y,outer),at(b,y,inner),color,7);
      }
    };
    if(model==='slide'){
      const width=Math.min(1.15,r*.26), steps=32;
      for(let i=0;i<steps;i++){
        const [a,y,b]=slidePoint(e,i/steps),[c,v,d]=slidePoint(e,(i+1)/steps);
        g.quad([a,y,b+width],[a,y,b-width],[c,v,d-width],[c,v,d+width],i%2?gold:paint,7);
        for(const side of [-1,1])g.beam([a,y+.12,b+side*width],[c,v+.12,d+side*width],.064,cream,2,5);
        if(i%5===0)g.beam([a,.03,b],[a,y,b],.085,metal,2,4);
      }
      const [ax,ay,az]=slidePoint(e,0);
      for(let i=0;i<13;i++){
        const t=(i+1)/13;
        g.box(ax+t*r*.21,ay*(1-t),az,width*1.35,.055,Math.min(.31,width),dark,2);
      }
      return;
    }
    if(model==='pool'){
      rim(0,r*.91,.21,[.165,.49,.56]);
      rim(r*.91,r,.44,cream);
      for(let i=0;i<24;i++){
        const a=i*TAU/24,b=(i+1)*TAU/24;
        g.quad(at(a,.025,r),at(b,.025,r),at(b,.44,r),at(a,.44,r),i%2?paint:blue,7);
        g.quad(at(b,.20,r*.91),at(a,.20,r*.91),at(a,.44,r*.91),at(b,.44,r*.91),cream,7);
      }
      for(const angle of [.55,2.7,4.8]){
        const p=at(angle,.24,r*.62);
        g.box(...p,.72,.19,.51,paint,7);
        g.box(p[0],.40,p[2]+.10,.48,.16,.17,cream,7);
      }
      return;
    }
    if(model==='gallery'){
      const width=Math.min(5.5,2*e.rx), depth=Math.min(4.5,2*e.rz);
      g.box(x,2.49,z,width,.17,depth,paint,2);
      g.box(x,2.39,z,width+.16,.12,depth+.16,cream,7);
      for(const a of [-1,1])for(const b of [-1,1]){
        const px=x+a*(width/2-.13),pz=z+b*(depth/2-.13);
        g.beam([px,.055,pz],[px,2.49,pz],.063,metal,2,5);
      }
      g.box(x,.06,z,width,.065,depth,[.36,.32,.26],12);
      return;
    }

    rim(0,r*.98,.16,[.40,.40,.39]);
    rim(r*.90,r*.98,.195,model==='trampoline'?red:cream);
    if(model==='orbiter'){
      g.box(x,.16,z,2.35,.32,1.8,lime,2);
      g.box(x,.48,z,1.16,.16,1.02,metal,2);
      return;
    }
    if(model==='rocker'){
      const length=rockerLength(e), pivot=.83+length, span=Math.min(e.rx*.69,Math.max(.48,length*.63));
      for(const sign of [-1,1]){
        const px=x+span*sign;
        for(const base of [-1,1])g.beam([px,.16,z+base*length*.56],[px,pivot,z],.085,paint,2,6);
      }
      g.beam([x-span,pivot,z],[x+span,pivot,z],.09,metal,2,6);
      g.beam([x,pivot,z],[x,.65,z],.061,cream,2,5);
      g.box(x,.43,z,span*1.35,.23,.58,paint,7);
      return;
    }
    if(model==='trampoline'||model==='spring'){
      rim(0,r*.74,.22,model==='trampoline'?[.15,.20,.22]:lime);
      for(let i=0;i<8;i++){
        const angle=i*TAU/8;
        g.beam(at(angle,.15,r*.87),at(angle,1.7,r*.87),.032,metal,2,4);
        g.beam(at(angle,1.7,r*.87),at(angle+TAU/8,1.7,r*.87),.020,paint,7,4);
      }
      return;
    }
    const top=model==='chairs'?Math.min(5.65,Math.max(3.8,r*.86)):2.65;
    g.beam([x,.17,z],[x,top,z],Math.min(.43,r*.19),metal,2,10);
    const count=index===24?6:8, seatRadius=r*.56;
    for(let i=0;i<count;i++){
      const angle=i*TAU/count, p=at(angle,.41,seatRadius);
      const edge=at(angle,top-.08,seatRadius);
      g.beam([x,top-.08,z],edge,.049,cream,2,5);
      g.beam(edge,[p[0],.72,p[2]],.018,metal,2,4);
      g.box(...p,index===24?1.15:.80,.21,.61,i%2?paint:gold,7);
      g.box(p[0],.62,p[2]+.24,.66,.21,.12,cream,7);
    }
    if(model==='chairs')rim(0,seatRadius*.99,top,[.74,.50,.21],24);
  }

  function targetPositions(ride) {
    if (ride.index===46) return Array.from({length:6},(_,i) => [56.01,1.42+i%2*.35,-265.05+i*.9]);
    const {gate}=ride,s=Math.sin(gate.heading),c=Math.cos(gate.heading);
    return Array.from({length:6},(_,i) => [gate.x+s*6+c*(i-2.5)*.61,1.33+i%2*.38,gate.z-c*6+s*(i-2.5)*.61]);
  }

  const streak = [0,4,1,3,5,2,4,0,5,1,2,3,0,5,3,2,4,1];
  function targetAt(time) {
    const turn=Math.floor(time/.92);
    return {turn,index:streak[turn%streak.length],bonus:turn%5===4};
  }

  function makeVisitors(lines, blocked) {
    const result=[];
    for (const line of lines) {
      for (let i=1;i<line.length;i++) {
        const [x,z]=line[i-1],[endX,endZ]=line[i],dx=endX-x,dz=endZ-z,length=Math.hypot(dx,dz);
        const steps=Math.ceil(length/.4);
        let begin=0;
        for (let j=0;j<=steps+1;j++) {
          if (j<=steps && !blocked(x+dx*j/steps,z+dz*j/steps,.3)) continue;
          const available=(j-begin-1)/steps*length;
          if (available>=3.4) {
            const count=Math.min(4,Math.max(1,Math.round(available/7)));
            for (let p=0;p<count;p++) {
              const id=result.length;
              result.push({id, x:x+dx*begin/steps,z:z+dz*begin/steps, dx:dx/length,dz:dz/length,length:available,
                offset:available*(p+.35)/count*(id%2 ? -1 : 1), speed:.68+id%6*.083, color:id%5});
            }
          }
          begin=j+1;
        }
      }
    }
    return result;
  }

  function visitorPose(visitor,time) {
    const {x,z,dx,dz,length,offset,speed}=visitor;
    const progress=((time*speed+offset)%(length*2)+length*2)%(length*2);
    const sign=progress<length ? 1 : -1, d=progress<length ? progress : length*2-progress;
    return {x:x+dx*d,z:z+dz*d,heading:Math.atan2(dx*sign,-dz*sign),travel:time*speed+offset};
  }

  const api={catalog,entries,build,clearRetiredGround,retired,orbitFrame,orbitRotor,ridePose,track,targetAt,targetPositions,dishes,makeVisitors,visitorPose};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else root.ParkVenues=api;
})(typeof window!=='undefined' ? window : globalThis);
;
// === park-survival.js ===
// State and hit detection for the park's fictional infected mode.
(function (root) {
  'use strict';

  const TAU=2*Math.PI;
  const forms=[
    {kind:'visitor',pace:1.48,points:60,radius:.44,maxHp:100,body:[.88,.34,.85,.28]},
    {kind:'dog',pace:2.31,points:90,radius:.39,maxHp:65,body:[.39,.35,.41,.58]},
    {kind:'bird',pace:2.74,points:110,radius:.31,maxHp:48,body:[.035,.30,.28,.39]}
  ];
  const health=5;
  const weapons={
    axe:{range:2.34,interval:.65,damage:135,impulse:4.8,spread:0},
    pistol:{capacity:10,supply:30,reload:1.08,range:36,interval:.26,damage:58,impulse:2.7,spread:0},
    shotgun:{capacity:4,supply:12,reload:1.60,range:24,interval:.70,damage:32,impulse:8.3,spread:.108}
  };
  const slots=Object.keys(weapons);
  const breakTime=12;
  const shotPattern=[[0,0],[-.86,-.22],[.71,.28],[-.33,.67],[.43,-.67],[.15,.89],[-.57,-.65]];
  const normal=(x,y,z)=>{const l=Math.hypot(x,y,z)||1;return [x/l,y/l,z/l];};
  const clamp=(value,lo,hi)=>Math.max(lo,Math.min(hi,value));

  function cameraRay(yaw,pitch,screenX,screenY,fov,aspect) {
    const sy=Math.sin(yaw), cy=Math.cos(yaw), sp=Math.sin(pitch), cp=Math.cos(pitch);
    const half=Math.tan(fov/2), x=screenX*half*aspect, y=screenY*half;
    return normal(sy*cp+x*cy-y*sy*sp,sp+y*cp,-cy*cp+x*sy+y*cy*sp);
  }

  function birdLift(e,time) { return .99+Math.sin(time*4.6+e.travel*.64)*.33; }

  function hitDistance(origin,ray,enemy,y) {
    const [center,rx,ry,rz]=enemy.body, c=Math.cos(enemy.heading),s=Math.sin(enemy.heading);
    const dx=origin[0]-enemy.x,dz=origin[2]-enemy.z;
    const x=(dx*c+dz*s)/rx, v=(origin[1]-y-center)/ry, z=(-dx*s+dz*c)/rz;
    const a=(ray[0]*c+ray[2]*s)/rx, b=ray[1]/ry, d=(-ray[0]*s+ray[2]*c)/rz;
    const scale=a*a+b*b+d*d, dot=x*a+v*b+z*d, offset=x*x+v*v+z*z-1;
    const discriminant=dot*dot-scale*offset;
    if (discriminant<0) return Infinity;
    const root=Math.sqrt(discriminant);
    return -dot+root<0 ? Infinity : Math.max(0,(-dot-root)/scale);
  }

  function create(world) {
    const initial=Number.isFinite(world.best) && world.best>0 ? world.best : 0;
    const state={best:initial};
    const terrain=world.height || (()=>0);
    const occludes=world.occludes || ((x,y,z)=>world.blocked(x,z,.04));
    const attackTime=.105;
    let angle=0;

    function begin() {
      const ammo=Object.fromEntries(slots.filter(id=>weapons[id].capacity).map(id=>{
        const spec=weapons[id];
        return [id,{rounds:spec.capacity,reserve:spec.supply}];
      }));
      Object.assign(state,{wave:0,wait:6,left:0,health,score:0,time:0,shield:0,impact:0,rest:null,
        weapon:'pistol',ammo,cooldown:0,reloading:0,equip:0,windup:0,shot:null,hit:0,down:false,
        enemies:[],fallen:[],over:false});
      angle=0;
    }
    begin();

    function select(id) {
      if (state.over || !Object.hasOwn(weapons,id) || id===state.weapon) return false;
      state.weapon=id;
      state.reloading=state.windup=0;
      state.equip=.21;
      state.cooldown=Math.max(state.cooldown,.21);
      return true;
    }

    function reload() {
      const spec=weapons[state.weapon], ammo=state.ammo[state.weapon];
      if (!ammo || ammo.rounds>=spec.capacity || !ammo.reserve || state.over || state.reloading || state.equip>0) return false;
      state.reloading=spec.reload;
      world.signal?.('reload');
      return true;
    }

    function fillMagazine(id) {
      const ammo=state.ammo[id], rounds=Math.min(ammo.reserve,weapons[id].capacity-ammo.rounds);
      ammo.rounds+=rounds;
      ammo.reserve-=rounds;
      return rounds;
    }

    function canRearm() {
      return !!state.rest && state.wait>0 && !state.over && Object.entries(state.ammo).some(([id,ammo])=>ammo.reserve && ammo.rounds<weapons[id].capacity);
    }

    function rearm() {
      if (!canRearm()) return false;
      for (const id of Object.keys(state.ammo)) fillMagazine(id);
      state.reloading=0;
      world.signal?.('latch',{volume:.68});
      return true;
    }

    function nextWave() {
      if (state.over || state.wait<=.10) return false;
      state.wait=.10;
      return true;
    }

    function spawn(actor) {
      const wave=++state.wave, size=Math.min(18,5+wave*2);
      state.rest=null;
      state.left=44;
      for (let i=0;i<size;i++) {
        const form=forms[i%forms.length];
        for (let attempt=0;attempt<36;attempt++) {
          angle=(angle+2.3999632297)%TAU;
          const ring=11.8+(i%4)*2.3+attempt%3, x=actor.x+Math.sin(angle)*ring,z=actor.z-Math.cos(angle)*ring;
          const surface=world.surface(x,z);
          if (world.blocked(x,z,form.radius) || !surface || surface===10) continue;
          if (state.enemies.some(e=>Math.hypot(e.x-x,e.z-z)<1.35)) continue;
          const maxHp=form.maxHp+Math.min(41,(wave-1)*5);
          state.enemies.push({...form,maxHp,hp:maxHp,x,z,heading:angle+Math.PI,travel:i*.47,
            pace:form.pace+Math.min(.8,(wave-1)*.087),vx:0,vz:0,stagger:0});
          break;
        }
      }
      if (!state.enemies.length) state.wait=1.2;
    }

    function finishWave(cleared) {
      state.enemies.length=0;
      state.left=0;
      state.score+=state.wave*(cleared?35:12);
      const healed=cleared && state.health<health;
      if (healed) state.health++;
      let refilled=0;
      for (const [id,ammo] of Object.entries(state.ammo)) {
        const supply=weapons[id].supply;
        const added=Math.min(supply-ammo.reserve,Math.ceil(supply*(cleared?.28:.14)));
        ammo.reserve+=added;
        refilled+=added;
      }
      state.rest={cleared,healed,refilled};
      state.wait=breakTime;
    }

    function stopAt(origin,direction,limit) {
      for (let t=.10;t<limit;t+=.23) {
        if (occludes(origin[0]+direction[0]*t,origin[1]+direction[1]*t,origin[2]+direction[2]*t)) return t;
      }
      return limit;
    }

    function heightAt(enemy) {
      return terrain(enemy.x,enemy.z)+(enemy.kind==='bird'?birdLift(enemy,state.time):0);
    }

    function nearest(aim,ray,limit) {
      let thing=null, distance=limit;
      for (const enemy of state.enemies) {
        if (Math.abs(enemy.x-aim.origin[0])>limit || Math.abs(enemy.z-aim.origin[2])>limit) continue;
        const t=hitDistance(aim.origin,ray,enemy,heightAt(enemy));
        if (t<distance) { thing=enemy;distance=t; }
      }
      const wall=stopAt(aim.origin,ray,distance);
      return wall<distance ? {enemy:null,distance:wall} : {enemy:thing,distance};
    }

    function hurt(enemy,damage,dx,dz,push) {
      const length=Math.hypot(dx,dz)||1, speed=push/length;
      enemy.hp=Math.max(0,enemy.hp-damage);
      enemy.vx=dx*speed;
      enemy.vz=dz*speed;
      enemy.stagger=.15+push*.023;
      state.hit=.18;
      if (enemy.hp>0) return;
      state.score+=enemy.points;
      state.down=true;
      state.enemies.splice(state.enemies.indexOf(enemy),1);
      const lift=enemy.kind==='bird'?birdLift(enemy,state.time):.03;
      state.fallen.push({...enemy,lift,vy:.72+push*.21,fall:0,age:0,resting:false,
        tumble:(enemy.travel%1<.5?-1:1)});
      if (state.fallen.length>28) state.fallen.shift();
    }

    function swing(aim) {
      const spec=weapons.axe, candidates=[];
      for (const enemy of state.enemies) {
        const dx=enemy.x-aim.origin[0],dz=enemy.z-aim.origin[2];
        const y=heightAt(enemy)+enemy.body[0],dy=y-aim.origin[1];
        const length=Math.hypot(dx,dy,dz), reach=Math.hypot(dx,dz);
        if (reach>spec.range+enemy.radius || length<.05) continue;
        const direction=[dx/length,dy/length,dz/length];
        const facing=direction[0]*aim.direction[0]+direction[1]*aim.direction[1]+direction[2]*aim.direction[2];
        if (facing<.66 || stopAt(aim.origin,direction,length)<length) continue;
        candidates.push({enemy,dx,dz,length});
      }
      candidates.sort((a,b)=>a.length-b.length).slice(0,2).forEach(({enemy,dx,dz})=>{
        hurt(enemy,spec.damage,dx,dz,spec.impulse);
      });
      if (candidates.length) world.signal?.('contact',{volume:.80});
    }

    function fire(aim,spec) {
      const gun=state.weapon, ammo=state.ammo[gun];
      if (!ammo.rounds) {
        if (!reload()) { state.cooldown=.32; world.signal?.('tick',{volume:.68}); }
        return;
      }
      ammo.rounds--;
      state.cooldown=spec.interval;
      state.down=false;
      const f=aim.direction, side=normal(-f[2],0,f[0]);
      const up=[-side[2]*f[1],side[2]*f[0]-side[0]*f[2],side[0]*f[1]];
      const targets=new Map(), ends=[];
      for (const [x,y] of gun==='shotgun'?shotPattern:[shotPattern[0]]) {
        const dx=x*spec.spread,dy=y*spec.spread;
        const ray=normal(f[0]+side[0]*dx+up[0]*dy,f[1]+up[1]*dy,f[2]+side[2]*dx+up[2]*dy);
        const hit=nearest(aim,ray,spec.range);
        if (hit.enemy) targets.set(hit.enemy,(targets.get(hit.enemy)||0)+1);
        ends.push({point:aim.origin.map((p,i)=>p+ray[i]*hit.distance),impact:hit.distance<spec.range});
      }
      state.shot={weapon:gun,age:0,ends};
      for (const [enemy,count] of targets) {
        const dx=enemy.x-aim.origin[0],dz=enemy.z-aim.origin[2];
        const push=gun==='shotgun' ? spec.impulse*Math.min(1,.27+count*.15) : spec.impulse;
        hurt(enemy,spec.damage*count,dx,dz,push);
      }
      world.signal?.(gun);
      if (targets.size) world.signal?.('contact',{volume:.46});
    }

    function attack(aim) {
      if (!aim || state.cooldown>0 || state.reloading>0 || state.equip>0) return;
      const spec=weapons[state.weapon];
      if (state.weapon==='axe') {
        state.cooldown=spec.interval;
        state.windup=attackTime;
        state.shot={weapon:'axe',age:0,ends:[]};
        world.signal?.('swing');
      } else fire(aim,spec);
    }

    function stepImpulse(e,dt,drag) {
      if (Math.abs(e.vx)+Math.abs(e.vz)<.015) return;
      const x=e.x+e.vx*dt,z=e.z+e.vz*dt;
      if (!world.blocked(x,z,e.radius)) {e.x=x;e.z=z;}
      else {e.vx*=.12;e.vz*=.12;}
      const decay=Math.exp(-dt*drag);
      e.vx*=decay;e.vz*=decay;
    }

    function updateFallen(dt) {
      state.fallen=state.fallen.filter(e=>{
        e.age+=dt;
        if (e.age>5.2) return false;
        stepImpulse(e,dt,e.resting?5.5:1.9);
        e.fall=Math.min(1.55,e.fall+dt*(e.resting?3:5.3));
        if (!e.resting) {
          e.vy-=dt*8.4;
          e.lift+=e.vy*dt;
          if (e.lift<=0) { e.lift=0;e.vy=0;e.resting=true; }
        }
        return true;
      });
    }

    function clearPath(actor,thing) {
      const d=Math.hypot(thing.x-actor.x,thing.z-actor.z), steps=Math.ceil(d/.72);
      for (let step=1;step<steps;step++) {
        const t=step/steps;
        if (world.blocked(actor.x+(thing.x-actor.x)*t,actor.z+(thing.z-actor.z)*t,.08)) return false;
      }
      return true;
    }

    function approach(e,actor,dt) {
      if (e.stagger>0) {
        e.stagger=Math.max(0,e.stagger-dt);
        stepImpulse(e,dt,6);
        return;
      }
      const dx=actor.x-e.x,dz=actor.z-e.z,distance=Math.hypot(dx,dz);
      const bearing=Math.atan2(dx,-dz),d=Math.min(distance,e.pace*dt);
      for (const turn of [0,.56,-.56,1.05,-1.05,1.69,-1.69,2.35,-2.35]) {
        const heading=bearing+turn,x=e.x+Math.sin(heading)*d,z=e.z-Math.cos(heading)*d;
        if (world.blocked(x,z,e.radius)) continue;
        e.x=x;e.z=z;e.heading=heading;e.travel+=d;
        break;
      }
      if (state.shield>0 || distance>e.radius+.44 || !clearPath(actor,e)) return;
      state.health--;
      state.shield=1.15;
      state.impact=.34;
      world.signal?.('contact');
      if (state.health>0) return;
      state.over=true;
      if (state.score>state.best) {
        state.best=state.score;
        world.saveBest?.(state.best);
      }
    }

    function tick(dt,actor,aim,pressed) {
      if (state.over) return;
      state.time+=dt;
      state.cooldown=Math.max(0,state.cooldown-dt);
      state.equip=Math.max(0,state.equip-dt);
      state.shield=Math.max(0,state.shield-dt);
      state.impact=Math.max(0,state.impact-dt);
      state.hit=Math.max(0,state.hit-dt);
      if (state.shot) {
        state.shot.age+=dt;
        if (state.shot.age>.53) state.shot=null;
      }
      if (state.reloading>0) {
        state.reloading=Math.max(0,state.reloading-dt);
        if (!state.reloading) {
          fillMagazine(state.weapon);
          world.signal?.('latch',{volume:.68});
        }
      }
      if (state.wait>0) {
        state.wait=Math.max(0,state.wait-dt);
        if (!state.wait) spawn(actor);
      } else if (state.enemies.length) {
        state.left=Math.max(0,state.left-dt);
        if (!state.left) finishWave(false);
      }
      const before=state.enemies.length;
      if (state.windup>0) {
        state.windup=Math.max(0,state.windup-dt);
        if (!state.windup && aim) {state.down=false;swing(aim);}
      }
      if (pressed) attack(aim);
      if (before && !state.enemies.length) finishWave(true);
      for (const enemy of state.enemies) {
        approach(enemy,actor,dt);
        if (state.over) break;
      }
      updateFallen(dt);
    }

    function cancelAttack() {
      if (state.windup>0) { state.windup=0;state.shot=null; }
    }
    return {state,begin,tick,select,reload,canRearm,rearm,nextWave,cancelAttack};
  }

  const api={create,health,weapons,slots,cameraRay,birdLift};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else root.ParkSurvival=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-outing.js ===
// On-foot exploration and activities share the park's current actor pose.
(function (root) {
  'use strict';

  const Train = typeof module !== 'undefined' && module.exports ? require('./park-avenue-train.js') : root.ParkAvenueTrain;
  const Safari = typeof module !== 'undefined' && module.exports ? require('./park-safari-avenue.js') : root.ParkSafariAvenue;
  const CentralAlley = typeof module !== 'undefined' && module.exports ? require('./park-central-alley.js') : root.ParkCentralAlley;
  const Challenges = typeof module !== 'undefined' && module.exports ? require('./park-challenges.js') : root.ParkChallenges;
  const Photo = typeof module !== 'undefined' && module.exports ? require('./park-photo.js') : root.ParkPhoto;
  const Venues = typeof module !== 'undefined' && module.exports ? require('./park-venues.js') : root.ParkVenues;
  const Waterfront = typeof module !== 'undefined' && module.exports ? require('./park-house-surroundings.js') : root.ParkHouseSurroundings;
  const TAU = Math.PI * 2;
  const HOT_DOG = 120, RIDE_TICKET = 80, TRAIN_TICKET = 60, CART_RENTAL = 100;
  const WALK_RADIUS = .29, CART_RADIUS = .59, CART_AXLE = .73;
  const WALK_SPEED = 2.4, SPRINT_SPEED = 4.9, WALK_ACCELERATION = 15, WALK_BRAKE = 28;
  const RIDE_TIME = 17, BITE_TIME = 2.2, ROUTE_REWARD = 250;
  const BOAT_CATCH_REWARD = 100, REEL_LIMIT = 15;
  const CHASE_TIME = 25, CHASE_REWARD = 80;
  const DELIVERY_TIME = 30, DELIVERY_REWARD = CART_RENTAL;
  const MUSHROOM_REWARD = 180, RACE_REWARD = 140, RACE_COUNTDOWN = 3;
  const PHOTO_REWARD = 220;
  const EMPTY_INPUT = Object.freeze({});
  const start = { x: 29.65, z: -330.45, heading: 2.92 };
  // West verge of the avenue, south of the Safari food stalls and court turnoff.
  const parkingHeading = 1.38;
  const parking = [
    { x:59.08,z:-167.19,heading:parkingHeading,model:'carBlue',color:'синий' },
    { x:59.55,z:-164.73,heading:parkingHeading,model:'carBlue',color:'синий' },
    { x:60.02,z:-162.27,heading:parkingHeading,model:'carRed',color:'красный' },
    { x:60.50,z:-159.81,heading:parkingHeading,model:'carYellow',color:'жёлтый' },
    { x:60.97,z:-157.35,heading:parkingHeading,model:'carYellow',color:'жёлтый' }
  ];
  const bicycle = { x:61.45,z:-154.89,heading:parkingHeading,kind:'bike',radius:.31,axle:.58,price:45 };
  const dock = { x: 221.5, z: -241.0, heading: 1.23, length: 26.7, width: 2.4 };
  const sailing = {
    boat: { thrust:2.45, coast:.92, turn:1.15, bank:.23, response:5.8 },
    catamaran: { thrust:1.95, coast:1.58, turn:.92, bank:.085, response:7.3 }
  };
  const guardStart = { x:37.8,z:-333.4,heading:3.1 };
  const stops = [25, 107, 143, Train.length - 23];

  function local(pose, right, back) {
    const c = Math.cos(pose.heading), s = Math.sin(pose.heading);
    return { x: pose.x + c * right - s * back, z: pose.z + s * right + c * back };
  }

  function headingTo(a, b) {
    return Math.atan2(b.x - a.x, a.z - b.z);
  }

  const berths = [
    { kind:'boat', name:'Лодка', side:-1, along:21, radius:.72, axle:1.10, speed:4.2, price:75, seat:.43 },
    { kind:'catamaran', name:'Катамаран', side:1, along:23, radius:.91, axle:.88, speed:3.5, price:90, seat:.58 }
  ].map(vessel => ({...vessel, heading:dock.heading,
    ...local(dock, vessel.side * (dock.width / 2 + vessel.radius + .39), -vessel.along),
    board:local(dock,vessel.side * .65,-vessel.along)}));
  const entranceBerths = Waterfront.berths.map(pose => ({...berths[1], ...pose, entrancePier:true, speed:3.45}));
  const dockTour = local(dock,0,-22.45);
  const catamaranTour = entranceBerths[2].approach;
  const shore = local(dock,0,4);
  const fishingGround = { ...local(dock,0,-42), range:6, radius:.33 };
  const photoCourse = Photo.course(dock,fishingGround,local);
  const tours = Object.freeze({
    rentals:[61.15,-168.15,3.33], boats:[dockTour.x,dockTour.z,dock.heading],
    shore:[shore.x,shore.z,dock.heading], chase:[38.2,-331.83,6.03],
    safari:[39.8,-192.2,1.48], mushrooms:[114.25,189.4,-1.09], race:[66.4,-150.65,2.75],
    photo:[photoCourse.entrance.x,photoCourse.entrance.z,dock.heading],
    catamarans:[catamaranTour.x,catamaranTour.z,Waterfront.pier.heading]
  });

  function dockPosition(x, z) {
    const dx = x - dock.x, dz = z - dock.z;
    const c = Math.cos(dock.heading), s = Math.sin(dock.heading);
    return { across: dx * c + dz * s, along: dx * s - dz * c };
  }

  function dockHeight(x, z) {
    if (x < dock.x - 2 || x > dock.x + dock.length + 2 || z < dock.z - 12 || z > dock.z + 2)
      return Waterfront.heightAt(x,z);
    const { across, along } = dockPosition(x, z);
    return Math.abs(across) <= dock.width / 2 && along >= 0 && along <= dock.length
      ? .23 * Math.min(1, along / 2.2) : null;
  }

  function inVehicle(pose, x, z, radius) {
    const dx = x - pose.x, dz = z - pose.z;
    if (Math.max(Math.abs(dx),Math.abs(dz)) > pose.axle + 2 * pose.radius + radius) return false;
    const c = Math.cos(pose.heading), s = Math.sin(pose.heading);
    return Math.abs(dx * c + dz * s) < pose.radius + radius && Math.abs(dx * s - dz * c) < pose.axle + pose.radius + radius;
  }

  function approach(value, target, delta) {
    return value + Math.max(-delta, Math.min(delta, target - value));
  }

  function cameraClearance(target, eye, blocked) {
    const dx = eye[0] - target[0], dy = eye[1] - target[1], dz = eye[2] - target[2];
    const distance = Math.hypot(dx,dy,dz);
    if (!distance) return 1;
    const steps = Math.ceil(distance / .24), step = distance / steps;
    // The padding covers the space between probes, including grazing corners.
    const radius = .14 + step / 2;
    for (let i = 0; i < steps; i++) {
      const t = (i + .5) / steps;
      if (blocked(target[0]+dx*t,target[1]+dy*t,target[2]+dz*t,radius)) {
        return Math.min(1,Math.max(.10,i*step-.025) / distance);
      }
    }
    return 1;
  }

  function create(actor, train, carousel, world) {
    const ride = { x: carousel.cx, z: carousel.cz };
    const carts = parking.map(pose => ({...pose,kind:'cart',radius:CART_RADIUS,axle:CART_AXLE,
      price:CART_RENTAL,travel:0,steer:0}));
    const cart = carts[0];
    const bike = {...bicycle,travel:0,steer:0};
    const landVehicles = [...carts,bike];
    const vessels = [...berths,...entranceBerths].map(home => ({...home,home,travel:0,roll:0}));
    const guard = {...guardStart,travel:0,speed:0};
    const chase = {active:false,lead:0,remaining:0,wins:0};
    const delivery = {phase:'idle',remaining:0};
    const angling = {phase:'idle',bobber:null,tension:0,progress:0,landed:false};
    const hunt = {phase:'idle',picked:[]};
    const photo = {active:false,completed:0,time:0};
    const venues = [...(world.venues?.rides || []),...(world.venues?.cafes || [])];
    const venueTargets=venues.map(site => ({id:'venue',point:site.gate,range:2.1,site}));
    const venuePlaces=venues.map(site => ({id:site.id,name:site.title,color:site.type==='cafe'?'#f6c88b':'#e9b3d0',venue:true,...site.gate}));
    const visit = {site:null,time:0,score:0,lastHit:-1,won:false};
    const best = Number.isFinite(world.raceBest) && world.raceBest > 0 ? world.raceBest : null;
    const race = {phase:'idle',countdown:0,elapsed:0,passed:0,best,record:false,paid:false};
    const raceCart = {...Challenges.grid,kind:'cart',model:'carRed',radius:CART_RADIUS,axle:CART_AXLE,travel:0,steer:0};
    const state = { mode: 'walk', money: 600, caught: 0, hotDogs: 0, angle: 0, rideTime: 0, requestStop: false,
      fishTime: 0, biteAt: 0, snackTime: 0, snack:null, message: '', messageTime: 0,
      gaitPhase:0, sprinting:false, exhausted:false,
      cart, carts, bike, vessels, vehicle:null, guard, chase, delivery, angling, hunt, race, raceCart, photo, visit };
    let walkVX = 0, walkVZ = 0;
    const rideGate = { x: ride.x, z: ride.z - 4.05 };
    const food = { x: Safari.hotdog.x - Safari.hotdog.d / 2 - .9, z: Safari.hotdog.z };
    const orderPickup = { x: food.x, z: food.z + 1.75 };
    const orderDropoff = { x: 61.2, z: -173.5 };
    const cast = local(dock, .04, -dock.length + 1);
    const bobber = local(dock, .08, -dock.length - 3.5);
    const fountain = world.fountain && {x:world.fountain[0], z:world.fountain[1]};
    const route = { started:false, completed:0 };
    const routeSteps = [
      { id:'fountain', label:'Подойди к круглому фонтану', point:fountain },
      { id:'food', label:'Купи хот-дог', point:CentralAlley.hotdogAccess },
      { id:'carousel', label:'Прокатись на карусели', point:rideGate },
      { id:'fish', label:'Поймай рыбу у причала', point:cast }
    ];
    const trainStations = stops.map(distance => {
      const coach = Train.poses(distance)[1];
      return [local(coach, 1.83, 0), local(coach, -1.83, 0)];
    });
    const platforms = trainStations.flat();

    function say(message) {
      state.message = message;
      state.messageTime = 3.6;
    }

    function stopWalking() {
      walkVX = walkVZ = 0;
      state.sprinting = false;
      if (state.mode === 'walk') actor.v = 0;
    }

    function change(mode, pose, vehicle = null) {
      stopWalking();
      state.mode = mode;
      state.vehicle = vehicle;
      if (pose) Object.assign(actor, { x: pose.x, z: pose.z, heading: pose.heading });
      actor.v = 0;
      actor.steer = 0;
      world.changed(mode);
    }

    function routeStep() {
      return route.started ? routeSteps[route.completed] : null;
    }

    function startRoute() {
      if (!fountain || route.started || state.mode !== 'walk' || !canStartChallenge()) return false;
      route.started = true;
      return true;
    }

    function completeRouteStep(id) {
      if (routeStep()?.id !== id) return;
      route.completed++;
      if (route.completed === routeSteps.length) {
        state.money += ROUTE_REWARD;
        say('Маршрут пройден · +' + ROUTE_REWARD + ' ₽');
      }
    }

    function trackDelivery() {
      if (!canStartChallenge() || state.mode !== 'walk') return false;
      delivery.phase = 'pickup';
      return true;
    }

    function cancelDelivery() {
      Object.assign(delivery, {phase:'idle',remaining:0});
    }

    function deliveryStep() {
      if (delivery.phase === 'pickup') return {point:orderPickup, label:'Возьми заказ у киоска'};
      if (delivery.phase === 'carrying') return {
        point:orderDropoff,
        label:'Доставь заказ к прокату · ' + Math.ceil(delivery.remaining) + ' с'
      };
      return null;
    }

    function huntActive() { return hunt.phase === 'search' || hunt.phase === 'return'; }
    function raceActive() { return race.phase === 'countdown' || race.phase === 'running'; }

    function canStartChallenge() {
      return !routeStep() && !chase.active && delivery.phase === 'idle' && !huntActive() && !raceActive() && !photo.active;
    }

    function photoTask() { return photo.active ? Photo.tasks[photo.completed] : null; }

    function openPhotoCamera() {
      if (!photo.active) return false;
      if (state.mode === 'fish' || angling.phase !== 'idle') say('Смотай удочку, чтобы открыть камеру');
      else if (state.mode !== 'walk' && state.mode !== 'sail') say('Выйди из транспорта, чтобы открыть камеру');
      else if (Math.abs(actor.v) >= .25) say('Остановись, чтобы открыть камеру');
      else return true;
      return false;
    }

    function recordPhoto(id) {
      if (photoTask()?.id !== id) return false;
      photo.completed++;
      photo.time = 0;
      if (photo.completed === Photo.tasks.length) {
        photo.active = false;
        state.money += PHOTO_REWARD;
        say('Фотоохота пройдена · +' + PHOTO_REWARD + ' ₽');
      }
      return true;
    }

    function challengeStep() {
      if (hunt.phase === 'search') {
        const missing = Challenges.mushrooms.findIndex((_,i) => !hunt.picked.includes(i));
        const grove = Challenges.groves[Challenges.mushrooms[missing].area];
        return {label:'Грибные места ' + hunt.picked.length + '/' + Challenges.mushrooms.length + ' · ' + grove.clue,
          point:distanceTo(grove) > 7 ? grove : null};
      }
      if (hunt.phase === 'return') return {label:'Корзинка собрана · вернись к развилке',point:Challenges.basket};
      const task = photoTask();
      if (task) {
        const sailing = state.mode === 'sail';
        const point = task.id === 'pier' ? (sailing ? photoCourse.water : vessels[1].board) : photoCourse.tip;
        const hint = sailing && task.id === 'pier' ? 'Дойди до метки на воде и сними причал целиком' : task.hint;
        return {label:'Кадр ' + (photo.completed + 1) + ' из ' + Photo.tasks.length + ' · ' + hint,point};
      }
      if (state.vehicle !== raceCart) return null;
      if (race.phase === 'countdown') return {label:'Старт через ' + Math.ceil(race.countdown) + ' с'};
      if (race.phase === 'running') {
        const total = Challenges.gates.length, next = race.passed + 1;
        const point = Challenges.gates[race.passed];
        const checkpoint = next === total ? 'Финиш впереди' : 'Ворота ' + next + ' из ' + total;
        return {label:point.hint ? checkpoint + ' · ' + point.hint : checkpoint,point};
      }
      return {label:race.phase === 'finished' ? (race.record ? 'Новый личный рекорд' : 'Финиш') : 'Заезд прерван'};
    }

    function challengeControl() {
      if (huntActive()) return {label:'Прервать поиск'};
      if (raceActive()) return {label:'Прервать заезд'};
      if (photo.active) return {label:'Отложить съёмку'};
      if (state.vehicle === raceCart) return {label:'Ещё заезд',disabled:Math.abs(actor.v) >= .35};
      return null;
    }

    function startRace() {
      if (landBlocked(raceCart,Challenges.grid.x,Challenges.grid.z,Challenges.grid.heading)) {
        say('Старт занят · освободи дорожку');
        return;
      }
      Object.assign(raceCart,Challenges.grid,{travel:0,steer:0});
      Object.assign(race,{phase:'countdown',countdown:RACE_COUNTDOWN,elapsed:0,passed:0,record:false});
      state.messageTime = 0;
      change('drive',raceCart,raceCart);
    }

    function cancelRace() {
      if (raceActive()) race.phase = 'cancelled';
    }

    function challengeAction() {
      if (huntActive()) {
        hunt.phase = 'idle';
        hunt.picked.length = 0;
        say('Поиск грибов прерван');
      } else if (photo.active) {
        photo.active = false;
        say('Продолжить съёмку можно у стойки на причале');
      } else if (raceActive()) cancelRace();
      else if (state.vehicle === raceCart && Math.abs(actor.v) < .35) startRace();
    }

    function begin() {
      Object.assign(route, { started:false, completed:0 });
      cancelDelivery();
      hunt.phase = 'idle';
      hunt.picked.length = 0;
      Object.assign(photo,{active:false,completed:0,time:0});
      Object.assign(visit,{site:null,time:0,score:0,lastHit:-1,won:false});
      Object.assign(race,{phase:'idle',countdown:0,elapsed:0,passed:0,record:false,paid:false});
      stowWaterLine();
      angling.landed = false;
      carts.forEach((vehicle,i) => Object.assign(vehicle, parking[i], {travel:0,steer:0}));
      Object.assign(bike,bicycle,{travel:0,steer:0});
      vessels.forEach(vessel => Object.assign(vessel,vessel.home,{travel:0,roll:0}));
      Object.assign(guard,guardStart,{travel:0,speed:0});
      Object.assign(chase,{active:false,lead:0,remaining:0,wins:0});
      Object.assign(state, { money: 600, caught: 0, hotDogs: 0, angle: 0, rideTime: 0, requestStop: false,
        gaitPhase:0, exhausted:false,
        fishTime: 0, biteAt: 0, snackTime: 0, snack:null, message: '', messageTime: 0 });
      Object.assign(train, Train.make(stops[0]), { stopIndex: 0, dwell: 34 });
      change('walk', start);
    }

    function leaveActivity() {
      if (state.mode === 'sail') return dockVessel();
      if (visit.site) return exitVenue();
      if (state.vehicle === raceCart) cancelRace();
      chase.active = false;
      guard.speed = 0;
      state.requestStop = false;
      state.angle = 0;
      state.rideTime = 0;
      state.fishTime = 0;
      change('walk');
      return true;
    }

    function walkBlocked(x, z) {
      return world.blocked(x,z,WALK_RADIUS) || landVehicles.some(vehicle => inVehicle(vehicle,x,z,WALK_RADIUS));
    }

    function landBlocked(vehicle, x, z, heading) {
      return [-vehicle.axle, 0, vehicle.axle].some(back => {
        const at = local({ x, z, heading }, 0, back);
        return world.blocked(at.x,at.z,vehicle.radius,true) ||
          landVehicles.some(other => other !== vehicle && inVehicle(other,at.x,at.z,vehicle.radius));
      });
    }

    function cartBlocked(x, z, heading) {
      return landBlocked(state.mode === 'drive' ? state.vehicle : cart,x,z,heading);
    }

    function waterBlocked(vessel, x, z, heading) {
      if (!world.water) return true;
      const r = vessel.radius, pose = {x,z,heading};
      return [-vessel.axle,0,vessel.axle].some(back => {
        const at = local(pose,0,back);
        return !world.water(at.x,at.z,r) ||
          Math.hypot(at.x-fishingGround.x,at.z-fishingGround.z) < r + fishingGround.radius ||
          vessels.some(other => other !== vessel && inVehicle(other,at.x,at.z,r));
      });
    }
    function move(dx, dz, blocked) {
      const x = actor.x, z = actor.z;
      if (!blocked(x + dx, z + dz)) {
        actor.x += dx;
        actor.z += dz;
      } else if (dx && !blocked(x + dx, z)) {
        actor.x += dx;
      } else if (dz && !blocked(x, z + dz)) {
        actor.z += dz;
      }
      const distance = Math.hypot(actor.x - x, actor.z - z);
      actor.odo += distance;
      return distance;
    }

    function walk(dt, keys, yaw, speedMul, stamina) {
      if (!dt) return;
      const forward = Number(!!keys.up) - Number(!!keys.down) + (keys.moveForward || 0);
      const right = Number(!!keys.right) - Number(!!keys.left) + (keys.moveRight || 0);
      const moving = Math.hypot(forward, right);
      state.exhausted = actor.stamina <= 0 || (state.exhausted && actor.stamina < stamina * .30);
      const wantsSprint = !!((keys.turbo || keys.moveSprint) && moving && !state.exhausted);
      const speed = (wantsSprint ? SPRINT_SPEED : WALK_SPEED) * speedMul / Math.max(1,moving);
      const sin = Math.sin(yaw), cos = Math.cos(yaw);
      const targetX = (forward * sin + right * cos) * speed;
      const targetZ = (-forward * cos + right * sin) * speed;
      const vx = targetX-walkVX, vz = targetZ-walkVZ;
      const braking = !moving || walkVX*targetX + walkVZ*targetZ < 0;
      const amount = Math.min(1,(braking ? WALK_BRAKE : WALK_ACCELERATION) * dt / (Math.hypot(vx,vz) || 1));
      walkVX += vx * amount;
      walkVZ += vz * amount;
      if (moving) {
        const direction = Math.atan2(targetX,-targetZ);
        const difference = Math.atan2(Math.sin(direction-actor.heading), Math.cos(direction-actor.heading));
        actor.heading += approach(0,difference,dt * 15);
      }
      const x = actor.x, z = actor.z;
      const distance = walkVX || walkVZ ? move(walkVX * dt,walkVZ * dt,walkBlocked) : 0;
      // Use the velocity that survived collision so blocked input cannot accumulate momentum.
      walkVX = (actor.x-x) / dt;
      walkVZ = (actor.z-z) / dt;
      actor.v = distance / dt;
      state.sprinting = wantsSprint && actor.v > WALK_SPEED * speedMul + .04;
      actor.stamina = Math.max(0,Math.min(stamina,actor.stamina + (state.sprinting ? -1 : .65) * dt));
      if (actor.stamina === 0) {
        state.exhausted = true;
        state.sprinting = false;
      }
      const cadence = 5.6 - .8 * Math.min(1,actor.v / (SPRINT_SPEED * speedMul || 1));
      const phase=state.gaitPhase+distance*cadence, foot=Math.floor(phase/Math.PI);
      if (foot!==Math.floor(state.gaitPhase/Math.PI)) world.step?.(actor.x,actor.z,foot%2?1:-1,state.sprinting);
      state.gaitPhase=phase%TAU;
    }

    function drive(dt, keys, speedMul) {
      const vehicle = state.vehicle, biking = vehicle.kind === 'bike';
      const pedal = Number(!!keys.up) - Number(!!keys.down);
      const steering = Number(!!keys.right) - Number(!!keys.left);
      actor.steer = approach(actor.steer, steering, 6 * dt);
      const surface = world.surface(actor.x, actor.z);
      const paved = [2, 3, 9, 11].includes(surface);
      const top = biking ? (paved ? 5.8 : 3.8) : (paved ? 7.4 : 3.9);
      const target = pedal < 0 ? (biking ? -1.35 : -2.5) : pedal * top * speedMul;
      const slowing = actor.v * pedal < 0 || keys.down && keys.up;
      const rate = slowing ? 11 : pedal ? 4.5 : 4;
      actor.v = approach(actor.v, target, rate * dt);
      const yaw = actor.heading + actor.steer * (biking ? 2.1 : 1.75) *
        Math.min(1, Math.abs(actor.v) / 1.4) * Math.sign(actor.v) * dt;
      if (yaw !== actor.heading && !landBlocked(vehicle,actor.x,actor.z,yaw)) actor.heading = yaw;
      const vx = Math.sin(actor.heading) * actor.v, vz = -Math.cos(actor.heading) * actor.v;
      const distance = actor.v ? move(vx * dt,vz * dt,(x,z) => landBlocked(vehicle,x,z,actor.heading)) : 0;
      actor.v = Math.sign(actor.v) * distance / dt;
      vehicle.travel += actor.v * dt;
      Object.assign(vehicle,{x:actor.x,z:actor.z,heading:actor.heading,steer:actor.steer});
    }

    function sail(dt, keys, speedMul) {
      if (!dt) return;
      const vessel = state.vehicle, handling = sailing[vessel.kind];
      const response = 1 - Math.exp(-handling.response * dt);
      if (angling.phase !== 'idle') {
        vessel.roll *= 1 - response;
        if (angling.phase === 'reeling') reelFish(dt,keys.up && !keys.down);
        return;
      }
      const paddle = Number(!!keys.up) - Number(!!keys.down);
      const steering = Number(!!keys.right) - Number(!!keys.left);
      const target = keys.turbo ? 0 : paddle < 0 ? -1.45 : paddle * vessel.speed * speedMul;
      const thrust = paddle * actor.v < 0 ? 2.9 : handling.thrust;
      actor.v = approach(actor.v, target, (keys.turbo ? 6.2 : paddle ? thrust : handling.coast) * dt);
      actor.steer = approach(actor.steer,steering,3.5 * dt);
      const speedFraction = Math.min(1, Math.abs(actor.v) / vessel.speed);
      const rudder = (.37 + .63 * speedFraction) * (actor.v < -.15 ? -1 : 1);
      const heading = actor.heading + actor.steer * handling.turn * rudder * dt;
      const turning = actor.steer && !waterBlocked(vessel, actor.x, actor.z, heading);
      if (turning) actor.heading = heading;
      let distance = 0;
      if (actor.v) {
        const x = actor.x + Math.sin(actor.heading) * actor.v * dt;
        const z = actor.z - Math.cos(actor.heading) * actor.v * dt;
        if (waterBlocked(vessel,x,z,actor.heading)) actor.v = 0;
        else {
          distance = Math.abs(actor.v) * dt;
          Object.assign(actor,{x,z});
          actor.odo += distance;
        }
      }
      const fraction = Math.min(1, Math.abs(actor.v) / vessel.speed);
      const bank = turning ? -actor.steer * Math.sign(actor.v) * handling.bank * fraction ** 2 : 0;
      vessel.roll += (bank - vessel.roll) * response;
      vessel.travel += distance;
      Object.assign(vessel,{x:actor.x,z:actor.z,heading:actor.heading});
    }

    function motion(dt, keys, yaw, speedMul, stamina) {
      if (state.mode === 'walk') walk(dt, keys, yaw, speedMul, stamina);
      if (state.vehicle === raceCart) driveRace(dt,keys);
      else if (state.mode === 'drive' || state.mode === 'bike') drive(dt, keys, speedMul);
      if (state.mode === 'sail') sail(dt,keys,speedMul);
    }

    function driveRace(dt, keys) {
      if (race.phase === 'countdown') {
        const waiting = Math.min(dt,race.countdown);
        race.countdown -= waiting;
        if (race.countdown > 1e-8) return;
        race.countdown = 0;
        race.phase = 'running';
        dt -= waiting;
      }
      if (dt <= 0) return;
      if (!raceActive()) {
        if (actor.v) drive(dt,EMPTY_INPUT,1);
        return;
      }
      const oldX = actor.x, oldZ = actor.z;
      drive(dt,keys,1);
      const cross = Challenges.crossing(Challenges.gates[race.passed],oldX,oldZ,actor.x,actor.z);
      if (cross !== null) race.passed++;
      if (race.passed < Challenges.gates.length) {
        if (cross !== null) world.playSound?.('tick');
        race.elapsed += dt;
        return;
      }

      race.phase = 'finished';
      race.elapsed = Math.round((race.elapsed + dt * cross) * 100) / 100;
      race.record = race.best === null || race.elapsed < race.best;
      world.playSound?.('pick');
      if (race.record) {
        race.best = race.elapsed;
        world.saveRaceBest?.(race.best);
      }
      if (!race.paid) {
        race.paid = true;
        state.money += RACE_REWARD;
        say('Заезд пройден · +' + RACE_REWARD + ' ₽');
      }
    }

    function seat() {
      const vehicle = state.vehicle;
      if (state.mode === 'attraction') return Venues.ridePose(visit.site,visit.time);
      if (state.mode === 'cafe') return visit.site.seat || null;
      if (state.mode === 'drive') return {...local(vehicle,-.27,.21),heading:vehicle.heading,y:world.height(vehicle.x,vehicle.z) + .63};
      if (state.mode === 'bike') return {...local(vehicle,0,.10),heading:vehicle.heading,y:world.height(vehicle.x,vehicle.z) + .92};
      if (state.mode === 'sail') {
        const roll = vehicle.roll;
        return { ...local(vehicle, -Math.sin(roll) * vehicle.seat, .33),
          heading: vehicle.heading, y: Math.cos(roll) * vehicle.seat, roll };
      }
      if (state.mode === 'train') {
        const coach = train.units[1];
        return { ...local(coach, -.21, .68), heading: coach.heading, y: world.height(coach.x, coach.z) + .70 };
      }
      if (state.mode === 'carousel') {
        return { x: ride.x + Math.sin(state.angle) * 2.16, z: ride.z - Math.cos(state.angle) * 2.16, heading: state.angle, y: 1.29 };
      }
      return null;
    }

    function syncSeat() {
      if (state.mode !== 'train' && state.mode !== 'carousel' && state.mode !== 'attraction' && state.mode!=='cafe') return;
      const pose = seat();
      if (!pose) return;
      Object.assign(actor, { x: pose.x, z: pose.z, heading: pose.heading, v: state.mode === 'train' ? train.speed : 0 });
    }

    function exitAt(candidates, heading) {
      const exit = candidates.find(p => !walkBlocked(p.x, p.z));
      if (!exit) {
        say('Выход занят');
        return false;
      }
      state.requestStop = false;
      change('walk', { ...exit, heading });
      return true;
    }

    function enterVenue(site) {
      if (site.price && !pay(site.price)) return;
      Object.assign(visit,{site,time:0,score:0,lastHit:-1,won:false});
      const mode = site.type==='cafe' ? 'cafe' : site.type==='gallery' ? 'gallery' : 'attraction';
      change(mode,site.gate);
      syncSeat();
      if (mode==='attraction') world.playSound?.('latch');
    }

    function exitVenue() {
      const site = visit.site;
      if (!site) return false;
      const gate = site.gate;
      const clear = [gate, ...[-.8,.8,-1.6,1.6].map(side => local(gate,side,.38)),local(gate,0,1.4)];
      if (!exitAt(clear,gate.heading)) return false;
      visit.site = null;
      return true;
    }

    function orderDish(id) {
      const dish = Venues.dishes.find(item => item.id===id);
      if (state.mode !== 'cafe' || !dish || state.snackTime || !pay(dish.price)) return false;
      state.snack = dish;
      state.snackTime = dish.seconds;
      world.playSound?.('serve');
      say(dish.title + ' · −' + dish.price + ' ₽');
      return true;
    }

    function galleryTarget() {
      return state.mode==='gallery' && visit.time<visit.site.duration ? Venues.targetAt(visit.time) : null;
    }

    function hitGallery(index) {
      const target = galleryTarget();
      if (!target || target.index!==index || target.turn===visit.lastHit) return false;
      visit.lastHit=target.turn;
      visit.score+=target.bonus ? 3 : 1;
      world.playSound?.('point');
      return true;
    }

    function trainExit() {
      const coach = train.units[1];
      const candidates = [1, -1].flatMap(sign => [0, -.55, .55].map(back => local(coach, sign * 1.72, back)));
      return exitAt(candidates, coach.heading);
    }

    function dockVessel() {
      const vessel = state.vehicle;
      if (vessel.entrancePier && !entranceMooringReady(vessel)) return false;
      const candidates = vessel.entrancePier ? [vessel.board,vessel.approach] :
        [vessel.board,...[0,-.72,.72].map(offset => local(dock,0,-vessel.along + offset))];
      if (!exitAt(candidates,vessel.home.heading)) return false;
      Object.assign(vessel,vessel.home,{travel:0,roll:0});
      stowWaterLine();
      state.messageTime = 0;
      world.playSound?.('latch');
      return true;
    }

    function waitForBite() {
      state.fishTime = 0;
      state.biteAt = 2.3 + Math.random() * 2.5;
      say('Жди поклёвки');
    }

    function linePrompt() {
      return state.fishTime >= state.biteAt
        ? {id:'hook', label:'Клюёт! Подсекай', bite:true}
        : {id:'stow-line', label:'Смотать леску'};
    }

    function catchFish(reward) {
      const fish = ['Карась', 'Плотва', 'Окунь'][state.caught % 3];
      state.caught++;
      state.money += reward;
      say(fish + ' · улов +' + reward + ' ₽');
      completeRouteStep('fish');
      world.playSound?.('splash');
    }

    function stowWaterLine() {
      Object.assign(angling,{phase:'idle',bobber:null,tension:0,progress:0});
      state.fishTime = 0;
    }

    function castFromBoat() {
      const at = local(state.vehicle,.55,-3.8);
      if (!world.water(at.x,at.z,.15)) {
        say('Поверни удочку в сторону открытой воды');
        return;
      }
      actor.v = actor.steer = 0;
      Object.assign(angling,{phase:'waiting',bobber:at});
      waitForBite();
      world.playSound?.('splash');
    }

    function reelFish(dt,pulling) {
      const previous=state.fishTime;
      state.fishTime += dt;
      if(pulling&&Math.floor(previous*2.4)!==Math.floor(state.fishTime*2.4)) world.playSound?.('reel');
      angling.tension = Math.max(0,angling.tension + (pulling ? .34 : -.52) * dt);
      angling.progress = Math.max(0,angling.progress + (pulling ? .33 : -.04) * dt);
      if (angling.tension >= 1 || state.fishTime >= REEL_LIMIT) {
        const snapped = angling.tension >= 1;
        stowWaterLine();
        say(snapped ? 'Леска порвалась · тяни с паузами' : 'Рыба ушла');
      } else if (angling.progress >= 1) {
        stowWaterLine();
        angling.landed = true;
        catchFish(BOAT_CATCH_REWARD);
      }
    }

    function sailingGoal() {
      if (state.mode !== 'sail' || angling.phase !== 'idle') return null;
      if (state.vehicle.entrancePier) return state.vehicle.home;
      return angling.landed ? state.vehicle.board : fishingGround;
    }

    function entranceMooringReady(vessel) {
      return distanceTo(vessel.home) <= 2.75 && Math.abs(actor.v) <= .40;
    }

    function finishChase(message) {
      chase.active = false;
      guard.speed = 0;
      say(message);
    }

    function tickChase(dt) {
      if (!chase.active) return;
      const wait = Math.min(chase.lead,dt);
      chase.lead -= wait;
      dt -= wait;
      if (dt <= 0) return;
      const reach = Math.hypot(actor.x - guard.x,actor.z - guard.z);
      const bearing = headingTo(guard,actor);
      const distance = Math.min(3.05 * dt,reach);
      guard.speed = 0;
      for (const turn of [0,.48,-.48,.95,-.95,1.55,-1.55,2.2,-2.2,Math.PI]) {
        const heading = bearing + turn, pose = {...guard,heading};
        const ahead = local(pose,0,-Math.min(.88,reach));
        const next = local(pose,0,-distance);
        if (walkBlocked(ahead.x,ahead.z) || walkBlocked(next.x,next.z)) continue;
        Object.assign(guard,next,{heading,travel:guard.travel + distance,speed:distance / dt});
        break;
      }
      const caught = Math.hypot(actor.x - guard.x,actor.z - guard.z) < .86 &&
        !walkBlocked((actor.x + guard.x) / 2,(actor.z + guard.z) / 2);
      if (caught) { finishChase('Охранник догнал! Можно попробовать ещё раз.'); return; }
      chase.remaining = Math.max(0,chase.remaining - dt);
      if (!chase.remaining) {
        state.money += CHASE_REWARD;
        chase.wins++;
        finishChase('Убежал от охранника · +' + CHASE_REWARD + ' ₽');
      }
    }

    function tick(dt, stamina) {
      if (photoTask()?.id === 'gull') photo.time += dt;
      if (visit.site && (state.mode==='attraction' || state.mode==='gallery') && visit.time<visit.site.duration) {
        visit.time=Math.min(visit.site.duration,visit.time+dt);
        if (state.mode==='gallery' && visit.time===visit.site.duration && visit.score>=10) {
          visit.won=true;
          state.money+=100;
          say('Приз в тире · +100 ₽');
          world.playSound?.('coin');
        }
      }
      if (state.mode === 'walk' && routeStep()?.id === 'fountain' && distanceTo(fountain) <= 12) {
        completeRouteStep('fountain');
      }
      if (state.messageTime > 0) state.messageTime = Math.max(0, state.messageTime - dt);
      tickChase(dt);
      if (state.snackTime > 0 && (state.mode === 'walk' || state.mode === 'cafe')) {
        state.snackTime = Math.max(0, state.snackTime - dt);
        if (!state.snackTime) {
          actor.stamina = state.snack ? Math.min(stamina,actor.stamina+state.snack.restore) : stamina;
          say(state.snack ? 'Перекус окончен · силы пополнены' : 'Хот-дог съеден · силы восстановлены');
          state.snack = null;
        }
      }
      if (state.mode === 'carousel' && state.rideTime < RIDE_TIME) {
        state.rideTime = Math.min(RIDE_TIME, state.rideTime + dt);
        const phase = TAU * state.rideTime / RIDE_TIME;
        state.angle = phase - Math.sin(phase);
      }
      syncSeat();
      if (state.mode === 'train' && state.requestStop && train.stopIndex >= 0) {
        state.requestStop = false;
        trainExit();
      }
      if (state.mode === 'fish' || angling.phase === 'waiting') {
        const before = state.fishTime;
        state.fishTime += dt;
        if (before < state.biteAt && state.fishTime >= state.biteAt) {
          state.messageTime = 0;
          world.playSound?.('bite');
        }
        if (state.fishTime > state.biteAt + BITE_TIME) {
          say('Рыба сорвалась');
          if (state.mode === 'fish') change('walk');
          else stowWaterLine();
        }
      }
      if (delivery.phase === 'carrying') {
        delivery.remaining = Math.max(0, delivery.remaining - dt);
        if (!delivery.remaining) {
          delivery.phase = 'pickup';
          say('Время вышло · вернись за новым заказом');
        }
      }
    }

    function distanceTo(p) {
      return Math.hypot(actor.x - p.x, actor.z - p.z);
    }

    function destinations() {
      const trainPoint = (trainStations[train.stopIndex] || platforms).reduce((a, b) => distanceTo(a) <= distanceTo(b) ? a : b);
      return [
        { id: 'drive', name: 'Прокат электромобилей', color: '#67d9e2', x: parking[0].x, z: parking[0].z },
        { id: 'bike', name: 'Велосипед', color: '#7ed691', x:bike.x, z:bike.z },
        ...vessels.map(vessel => ({id:vessel.kind,name:vessel.name,color:'#78cbff',...vessel.board})),
        { id: 'chase', name: 'Догонялки с охранником', color: '#ffad75', x:guard.x, z:guard.z },
        { id: 'mushrooms', name: 'Лесная корзинка', color: '#e2a769', ...Challenges.basket },
        { id: 'race', name: 'Гонка на электромобиле', color: '#adf2be', ...Challenges.raceSign },
        { id: 'photo', name: 'Фотоохота у воды', color: '#edb997', ...photoCourse.station },
        { id: 'train', name: 'Паровозик', color: '#ffa665', ...trainPoint },
        { id: 'carousel', name: 'Свадебная карусель', color: '#ff9aa5', ...rideGate },
        { id: 'food-avenue', name: 'Хот-дог у каруселей', color: '#ffe27c', ...CentralAlley.hotdogAccess },
        { id: 'food', name: 'Хот-доги', color: '#ffe27c', ...food },
        { id: 'fish', name: 'Рыбалка', color: '#95dcaa', ...cast },
        { id: 'shore', name: 'Подход к причалу', color: '#78cbff', ...shore },
        { id: 'catamarans', name: 'Катамараны у моста', color: '#80ddf5', ...Waterfront.pier },
        ...venuePlaces,
        ...(world.places || [])
      ];
    }

    function nearest() {
      const onTrain = trainStations[train.stopIndex] || [];
      const targets = [
        ...carts.map(vehicle => ({id:'drive',point:vehicle,range:2.45,vehicle})),
        { id:'bike',point:bike,range:1.65,vehicle:bike },
        ...vessels.map(vehicle => ({id:vehicle.kind,point:vehicle.board,range:1.46,vehicle})),
        { id: 'carousel', point: rideGate, range: 2.35 },
        { id: 'food', point: food, range: 1.9 },
        { id: 'food', point: CentralAlley.hotdogAccess, range: 1.65 },
        { id: 'fish', point: cast, range: 1.35 },
        ...onTrain.map(point => ({ id: 'train', point, range: 2.25 })),
        ...platforms.map(point => ({ id: 'platform', point, range: 2.1 }))
      ];
      if (!huntActive() && !photo.active) targets.push({id:'chase',point:guard,range:2.65});
      if (!routeStep() && !huntActive() && !photo.active) targets.push(delivery.phase === 'carrying'
        ? {id:'order-dropoff', point:orderDropoff, range:1.7}
        : {id:'order-pickup', point:orderPickup, range:1.6});
      if (canStartChallenge()) {
        targets.push({id:'race-start',point:Challenges.raceSign,range:2.6});
        if (hunt.phase === 'idle') targets.push({id:'hunt-start',point:Challenges.basket,range:2.4});
        if (photo.completed < Photo.tasks.length) targets.push({id:'photo-start',point:photoCourse.station,range:2.35});
      }
      if (hunt.phase === 'search') Challenges.mushrooms.forEach((point,index) => {
        if (!hunt.picked.includes(index)) targets.push({id:'mushroom',point,index,range:1.25});
      });
      if (hunt.phase === 'return') targets.push({id:'hunt-finish',point:Challenges.basket,range:2.4});
      targets.push(...venueTargets);
      return targets.filter(({ point, range }) => distanceTo(point) <= range)
        .sort((a, b) => Number(a.id === 'platform') - Number(b.id === 'platform') || distanceTo(a.point) - distanceTo(b.point))[0];
    }

    function prompt() {
      switch (state.mode) {
        case 'attraction': return {label:visit.time<visit.site.duration?'Закончить поездку':'Сойти с аттракциона'};
        case 'gallery': return {label:'Выйти из тира'};
        case 'cafe': return {label:'Выйти из кафе'};
        case 'drive': {
          const moving = Math.abs(actor.v) >= .35;
          if (state.vehicle === raceCart && moving) return null;
          return {label:moving ? 'Останови машинку, чтобы выйти' : 'Выйти из машинки',disabled:moving};
        }
        case 'bike': return { label: Math.abs(actor.v) < .35 ? 'Сойти с велосипеда' : 'Остановись, чтобы сойти', disabled: Math.abs(actor.v) >= .35 };
        case 'sail':
          if (angling.phase === 'reeling') return {id:'stow-line', label:'Смотать леску'};
          if (angling.phase === 'waiting') return linePrompt();
          if (distanceTo(fishingGround) <= fishingGround.range) {
            const moving = Math.abs(actor.v) > .35;
            return {id:'water-cast', label:moving ? 'Затормози, чтобы забросить' : 'Забросить удочку с борта',
              disabled:moving};
          }
          if (state.vehicle.entrancePier) {
            const near = distanceTo(state.vehicle.home) <= 2.75;
            return {label:entranceMooringReady(state.vehicle) ? 'Пришвартовать катамаран' :
              near ? 'Сбавь ход для швартовки' : 'Вернись к своему месту стоянки', disabled:!entranceMooringReady(state.vehicle)};
          }
          return {label:'Вернуться к причалу'};
        case 'train': return train.stopIndex >= 0 ? { label: 'Выйти из паровозика' }
          : state.requestStop ? { label: 'Выход на ближайшей остановке', disabled: true } : { label: 'Выйти на следующей остановке' };
        case 'carousel': return state.rideTime < RIDE_TIME ? { label: 'Карусель крутится', disabled: true } : { label: 'Сойти с карусели' };
        case 'fish': return linePrompt();
      }
      if (chase.active) return {id:'chase-stop',label:'Закончить догонялки'};
      const target = nearest(), id = target?.id;
      const vehicle = target?.vehicle;
      switch (id) {
        case 'drive': return {id,vehicle,label:'Сесть в электромобиль · ' + vehicle.color + ' · ' + vehicle.price + ' ₽'};
        case 'bike': return {id,vehicle,label:'Взять велосипед · ' + vehicle.price + ' ₽'};
        case 'boat': return {id,vehicle,label:'Сесть в лодку · ' + vehicle.price + ' ₽'};
        case 'catamaran': return {id,vehicle,label:'Сесть на катамаран · ' + vehicle.price + ' ₽'};
        case 'chase': return {id,label:'Начать догонялки · ' + CHASE_TIME + ' с'};
        case 'hunt-start': return {id,label:'Начать «Лесную корзинку»'};
        case 'mushroom': return {id,index:target.index,label:'Собрать грибы'};
        case 'hunt-finish': return {id,label:'Сдать грибы · +' + MUSHROOM_REWARD + ' ₽'};
        case 'race-start': return {id,label:'Старт гонки · бесплатно'};
        case 'photo-start': return {id,label:photo.completed ? 'Продолжить фотоохоту' : 'Начать фотоохоту'};
        case 'venue': {
          const {site}=target;
          return {id,site,label:site.type==='cafe' ? 'Меню · ' + site.title : site.title+' · '+site.price+' ₽'};
        }
        case 'train': return { id, label: 'Сесть в паровозик · ' + TRAIN_TICKET + ' ₽' };
        case 'platform': return { id, label: 'Остановка паровозика', disabled: true };
        case 'carousel': return { id, label: 'На карусель · ' + RIDE_TICKET + ' ₽' };
        case 'food': return { id, label: state.snackTime ? 'Хот-дог в руке' : 'Купить хот-дог · ' + HOT_DOG + ' ₽', disabled: !!state.snackTime };
        case 'fish': return { id, label: 'Забросить удочку' };
        case 'order-pickup': return { id, label:'Взять заказ для проката' };
        case 'order-dropoff': return { id, label:'Отдать заказ' };
      }
      const visitor = world.nearVisitor?.(actor.x,actor.z);
      return visitor ? {id:'visitor',label:'Поговорить',visitor} : null;
    }

    function pay(price) {
      if (state.money < price) {
        say('Не хватает денег. За улов дают монеты.');
        return false;
      }
      state.money -= price;
      world.playSound?.('coin',{volume:.8});
      return true;
    }

    function act() {
      const action = prompt();
      if (!action || action.disabled) return;
      switch (state.mode) {
        case 'attraction':
        case 'gallery':
        case 'cafe':
          exitVenue();
          return;
        case 'drive':
        case 'bike': {
          const vehicle = state.vehicle;
          const exits = [1,-1].flatMap(sign => [0,-.7,.72].map(back => local(vehicle,sign * (vehicle.radius + .54),back)));
          if (exitAt(exits,vehicle.heading) && vehicle === raceCart) cancelRace();
          return;
        }
        case 'sail':
          if (action.id === 'water-cast') castFromBoat();
          else if (action.id === 'hook') {
            Object.assign(angling,{phase:'reeling',tension:.25,progress:0});
            state.fishTime = 0;
          } else if (action.id === 'stow-line') stowWaterLine();
          else dockVessel();
          return;
        case 'train':
          if (train.stopIndex >= 0) trainExit();
          else state.requestStop = true;
          return;
        case 'carousel':
          if (exitAt([rideGate, { x: rideGate.x - .85, z: rideGate.z - .55 },
            { x: rideGate.x + .85, z: rideGate.z - .55 }], 0)) completeRouteStep('carousel');
          return;
        case 'fish':
          if (action.id === 'hook') catchFish(55);
          else say('Крючок пуст');
          change('walk');
          return;
      }
      switch (action.id) {
        case 'drive':
        case 'bike': {
          const vehicle = action.vehicle;
          if (landBlocked(vehicle,vehicle.x,vehicle.z,vehicle.heading)) {
            say('Транспорт заблокирован');
            return;
          }
          if (pay(vehicle.price)) {
            change(action.id,vehicle,vehicle);
            world.playSound?.('board');
          }
          break;
        }
        case 'boat':
        case 'catamaran': {
          const vessel = action.vehicle;
          if (walkBlocked(vessel.board.x,vessel.board.z) || waterBlocked(vessel,vessel.x,vessel.z,vessel.heading)) {
            say('Место посадки занято');
            return;
          }
          if (pay(vessel.price)) {
            angling.landed = false;
            change('sail',vessel,vessel);
            world.playSound?.('board');
          }
          break;
        }
        case 'chase':
          Object.assign(chase,{active:true,lead:2.5,remaining:CHASE_TIME});
          say('Убегай от охранника!');
          break;
        case 'chase-stop':
          finishChase('Догонялки закончены');
          break;
        case 'hunt-start':
          hunt.phase = 'search';
          say('Собери грибы в шести местах и вернись к корзинке');
          break;
        case 'mushroom':
          hunt.picked.push(action.index);
          if (hunt.picked.length === Challenges.mushrooms.length) hunt.phase = 'return';
          state.messageTime = 0;
          world.playSound?.('pick');
          break;
        case 'hunt-finish':
          hunt.phase = 'complete';
          state.money += MUSHROOM_REWARD;
          world.playSound?.('pick');
          say('Лесная корзинка собрана · +' + MUSHROOM_REWARD + ' ₽');
          break;
        case 'race-start':
          startRace();
          break;
        case 'photo-start':
          photo.active = true;
          photo.time = 0;
          say('Найди точку съёмки по стрелке и открой камеру');
          break;
        case 'venue':
          enterVenue(action.site);
          break;
        case 'visitor':
          say(action.visitor);
          break;
        case 'train':
          if (pay(TRAIN_TICKET)) {
            change('train', train.units[1]);
            syncSeat();
            world.playSound?.('board');
          }
          break;
        case 'carousel':
          if (pay(RIDE_TICKET)) {
            state.angle = state.rideTime = 0;
            change('carousel', { ...rideGate, heading: 0 });
            syncSeat();
            world.playSound?.('latch');
          }
          break;
        case 'food':
          if (pay(HOT_DOG)) {
            state.snackTime = 3.5;
            state.snack = null;
            state.hotDogs++;
            world.playSound?.('serve');
            say('Хот-дог куплен · −' + HOT_DOG + ' ₽');
            completeRouteStep('food');
          }
          break;
        case 'order-pickup':
          Object.assign(delivery, {phase:'carrying',remaining:DELIVERY_TIME});
          say('Заказ у тебя · ' + DELIVERY_TIME + ' с на доставку');
          world.playSound?.('pick');
          break;
        case 'order-dropoff':
          cancelDelivery();
          state.money += DELIVERY_REWARD;
          say('Заказ доставлен · +' + DELIVERY_REWARD + ' ₽');
          world.playSound?.('coin');
          break;
        case 'fish':
          if (walkBlocked(cast.x, cast.z)) return;
          change('fish', { ...cast, heading: headingTo(cast, bobber) });
          waitForBite();
          world.playSound?.('splash');
          break;
      }
    }

    function trainObstacles() {
      const obstacles = state.mode === 'train' || state.vehicle ? [] : [actor];
      const vehicles = state.vehicle === raceCart ? [...landVehicles,raceCart] : landVehicles;
      for (const vehicle of vehicles) {
        for (const back of [-vehicle.axle,0,vehicle.axle]) {
          obstacles.push({...local(vehicle,0,back),trainClearance:vehicle.radius});
        }
      }
      if (chase.active) obstacles.push(guard);
      return obstacles;
    }

    return { state, begin, leaveActivity, motion, tick, act, prompt, seat, destinations, trainObstacles,
      walkBlocked, cartBlocked, waterBlocked, trainStations, ride, rideGate, cast, bobber,
      route, routeStep, startRoute, routeLength:routeSteps.length,
      trackDelivery, cancelDelivery, deliveryStep, challengeStep, challengeControl, challengeAction, sailingGoal, stopWalking,
      photoTask, openPhotoCamera, recordPhoto, orderDish, galleryTarget, hitGallery, exitVenue };
  }

  function clearsTree(x, z) {
    if (x < dock.x - 3 || x > dock.x + dock.length + 3 || z < dock.z - 13 || z > dock.z + 3)
      return Waterfront.heightAt(x,z) !== null;
    const { across, along } = dockPosition(x, z);
    return Math.abs(across) < 2.05 && along > -1 && along < dock.length;
  }

  const api = { create, start, local, parking, bicycle, tours, dock, berths, entranceBerths, fishingGround, photoCourse, dockHeight, clearsTree,
    cameraClearance, stops, CART_AXLE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ParkOuting = api;
})(typeof window !== 'undefined' ? window : globalThis);
;
// === park-opposite-bank.js ===
// Low buildings, paths and canopy across the lake, beyond the playable bank.
(function (root) {
  'use strict';

  // Shoreline and footprints from OpenStreetMap; foliage and roof tones from aligned aerial imagery.
  const shore=[[541,-478],[551,-374],[581,-336],[589,-294],[589,-257],[593,-168],[582,-144],[581,-117],[586,-70],[580.2,-55],[589.6,-19.4],[585.7,16.2],[575.3,67.1],[585.2,138.8],[569.1,161.8],[570.3,171.5],[572,185.9],[585.3,191.3],[587.3,226.8]];
  const paths=[
    [[606.89,-232.19],[598.43,-280.89],[588.86,-330.27],[584.05,-354.63],[581.61,-369.59]],
    [[661.96,160.33],[652.53,160.15],[651.76,160.23],[606.78,160.4],[599.61,160.34],[599.51,152.05],[600.99,119.79],[602.45,50.22],[603.35,23.66],[604.42,-3.1],[604.91,-17.09],[605.72,-30.95],[606.13,-39.46],[609.04,-101.54],[610.66,-128.89],[613.14,-175.0],[613.27,-185.01],[611.92,-206.21],[606.89,-232.19]],
    [[606.78,160.4],[603.07,157.39],[601.05,154.73],[599.51,152.05]]
  ];
  const buildings=[
    [51324503,[[710.01,-410.22],[718.56,-403.34],[713.45,-396.94],[708.29,-390.77],[699.74,-397.66]],5.25,0,"grey"],
    [51324507,[[783.83,-95.27],[803.67,-95.27],[803.67,-86.25],[783.83,-86.25]],5.25,0,"grey"],
    [51324508,[[773.19,-86.52],[766.26,-86.52],[766.26,-104.32],[773.19,-104.32]],3.65,0,"grey"],
    [51324513,[[754.13,-250.49],[765.09,-255.69],[772.47,-240.27],[761.41,-235.27]],5.25,0,"grey"],
    [51324514,[[792.85,-161.78],[788.94,-177.07],[801.27,-180.19],[805.18,-164.88]],5.25,0,"red"],
    [51324515,[[794.26,-142.78],[790.96,-155.91],[802.24,-158.7],[805.55,-145.59]],3.65,0,"red"],
    [51324517,[[774.9,-237.32],[792.15,-245.45],[796.87,-235.58],[779.62,-227.45]],5.25,0,"red"],
    [51324518,[[797.34,-199.54],[800.97,-184.99],[788.61,-181.95],[784.98,-196.51]],5.25,0,"red"],
    [51324519,[[757.9,-210.87],[769.84,-213.64],[773.76,-197.0],[761.81,-194.23]],5.25,0,"red"],
    [51324520,[[760.98,-187.29],[772.15,-189.99],[776.8,-171.04],[765.64,-168.34]],5.25,0,"red"],
    [51324521,[[767.55,-154.1],[780.46,-156.41],[782.67,-144.27],[769.74,-141.96]],3.65,0,"red"],
    [51324522,[[774.01,-139.38],[784.48,-141.76],[787.29,-129.49],[776.83,-127.12]],3.65,0,"grey"],
    [51324523,[[741.29,-378.79],[748.2,-369.66],[741.13,-364.4],[734.22,-373.53]],3.65,0,"red"],
    [51324526,[[799.14,-387.18],[797.15,-376.68],[780.67,-379.76],[782.66,-390.26]],5.25,0,"red"],
    [51324527,[[799.72,-402.08],[797.72,-391.58],[781.24,-394.66],[783.23,-405.16]],5.25,0,"grey"],
    [51324528,[[712.76,-329.83],[723.28,-311.09],[711.44,-304.54],[700.92,-323.29]],5.25,0,"red"],
    [51324529,[[763.0,-341.04],[767.71,-332.71],[757.91,-327.26],[753.21,-335.58]],3.65,0,"red"],
    [51324530,[[785.23,-352.38],[785.74,-361.61],[794.28,-361.13],[793.76,-351.9]],3.65,0,"tan"],
    [51324531,[[722.5,-329.76],[734.89,-336.72],[743.26,-322.0],[730.86,-315.05]],5.25,0,"red"],
    [51324546,[[797.7,-428.38],[796.36,-421.33],[779.87,-424.42],[781.21,-431.46]],3.65,0,"red"],
    [51324548,[[806.3,-455.68],[804.99,-448.75],[794.24,-450.76],[795.55,-457.69]],3.65,0,"red"],
    [51324549,[[806.44,-474.35],[805.16,-467.67],[793.36,-469.87],[794.64,-476.56]],3.65,0,"tan"],
    [51324562,[[646.7,-461.95],[655.24,-455.06],[644.97,-442.49],[636.43,-449.38]],5.25,0,"grey"],
    [51324563,[[660.58,-450.38],[669.13,-443.5],[658.86,-430.92],[650.3,-437.82]],5.25,0,"grey"],
    [51324565,[[800.7,-414.98],[799.18,-404.0],[782.7,-407.09],[784.69,-417.59]],5.25,0,"tan"],
    [158979956,[[719.19,-391.21],[724.83,-398.52],[736.09,-389.95],[730.45,-382.65]],3.65,0,"red"],
    [158979957,[[689.94,-410.82],[699.0,-403.52],[692.86,-396.01],[683.8,-403.31]],3.65,0,"grey"],
    [158979958,[[684.96,-433.76],[694.83,-427.09],[687.66,-416.64],[677.8,-423.31]],3.65,0,"grey"],
    [158979959,[[628.07,-460.2],[621.27,-464.74],[630.34,-478.11],[637.13,-473.55]],3.65,0,"red"],
    [315572568,[[753.53,-273.17],[763.53,-280.38],[770.63,-270.68],[760.64,-263.46]],3.65,0,"red"],
    [315572578,[[759.54,-316.41],[766.63,-320.29],[770.26,-313.75],[763.17,-309.87]],3.65,0,"red"],
    [315572590,[[711.83,-345.58],[720.88,-349.57],[725.42,-339.42],[716.37,-335.43]],3.65,0,"red"],
    [315572607,[[728.65,-297.24],[747.53,-306.13],[755.94,-288.54],[737.06,-279.66]],5.25,0,"red"],
    [315572613,[[783.15,-318.21],[792.0,-321.73],[796.54,-310.45],[787.7,-306.94]],3.65,0,"red"],
    [315572622,[[709.35,-275.37],[722.58,-278.23],[724.85,-267.85],[711.62,-265.0]],3.65,0,"red"],
    [315572972,[[775.37,-261.42],[783.18,-264.92],[788.48,-253.28],[780.67,-249.78]],3.65,0,"red"],
    [481753712,[[782.23,-370.7],[794.96,-370.0],[794.69,-365.15],[781.96,-365.84]],3.65,0,"red"],
    [481753719,[[665.73,-390.7],[670.35,-396.15],[678.37,-389.44],[673.75,-383.99]],3.65,0,"red"],
    [726852129,[[703.89,-130.99],[712.16,-130.99],[712.16,-116.6],[703.89,-116.6]],3.65,0,"grey"],
    [726852130,[[609.81,-34.93],[611.08,-36.95],[615.18,-36.94],[616.59,-35.16],[616.69,-31.01],[616.75,-27.18],[615.08,-25.36],[611.23,-25.3],[609.69,-27.48],[609.63,-31.05]],2.55,1,"grey"],
    [726852131,[[640.31,-46.36],[645.51,-46.36],[651.16,-46.26],[651.21,-32.62],[640.23,-32.64],[640.27,-39.1]],3.65,0,"red"],
    [1003883212,[[629.55,-85.28],[633.3,-85.26],[633.27,-78.97],[629.52,-78.99]],2.55,1,"red"],
    [1003883213,[[616.68,-169.76],[620.42,-169.73],[620.39,-163.44],[616.65,-163.47]],2.55,1,"red"],
    [1003883214,[[636.73,-148.8],[640.48,-148.78],[640.45,-142.49],[636.7,-142.51]],2.55,1,"grey"],
    [1003883215,[[636.31,-124.14],[640.05,-124.11],[640.02,-117.82],[636.28,-117.85]],2.55,1,"red"],
    [1003883217,[[673.71,-109.34],[673.7,-113.99],[703.35,-113.99],[703.26,-109.19]],2.55,1,"grey"],
    [1003883218,[[673.66,-139.06],[699.81,-139.09],[699.78,-134.99],[673.67,-134.96]],2.55,1,"tan"]
  ];
  const crowns=[
    [551.0,-468.7,5.3,4.1,0],[588.0,-473.8,7.5,3.0,1],[642.2,-468.4,10.6,4.3,0],[685.8,-475.6,10.1,2.9,0],
    [550.0,-455.3,9.8,2.4,0],[559.5,-461.5,6.8,3.3,0],[574.3,-460.1,6.0,4.4,0],[590.1,-456.9,4.2,2.2,0],
    [602.5,-457.6,4.0,2.8,1],[672.6,-457.7,10.2,2.4,1],[690.4,-458.9,4.2,4.1,0],[701.8,-461.7,5.0,2.3,1],
    [562.0,-445.8,4.6,3.7,0],[578.3,-449.4,9.9,4.2,0],[593.5,-449.3,7.2,4.6,1],[622.9,-446.8,9.5,2.9,1],
    [679.5,-443.9,7.2,2.2,1],[703.6,-449.7,3.9,2.2,0],[553.9,-431.5,9.6,2.3,0],[564.9,-429.7,5.9,2.8,1],
    [593.7,-430.4,6.2,3.8,0],[606.8,-431.3,8.9,4.0,0],[621.9,-436.0,7.8,4.7,1],[632.2,-429.4,5.0,3.0,1],
    [551.5,-422.2,8.8,4.2,1],[564.2,-420.3,8.1,4.1,1],[579.8,-421.8,4.4,3.9,1],[596.2,-423.7,4.9,2.8,0],
    [607.9,-418.1,6.4,4.3,0],[621.7,-418.5,4.8,3.6,0],[652.7,-420.0,5.8,2.7,0],[661.3,-422.5,9.2,3.3,1],
    [571.1,-410.9,6.8,3.7,1],[584.0,-404.0,9.8,2.6,0],[598.9,-406.6,8.1,2.5,0],[608.1,-404.5,9.9,4.4,0],
    [638.3,-406.5,4.4,2.3,0],[653.2,-410.1,7.8,4.1,0],[677.4,-405.7,4.6,2.4,0],[553.6,-394.1,10.8,2.9,0],
    [571.7,-394.8,4.0,4.5,0],[586.4,-393.6,9.1,4.6,0],[598.8,-394.8,9.0,4.2,0],[610.3,-390.0,9.9,2.8,0],
    [682.9,-392.9,6.5,3.0,0],[567.2,-382.6,8.5,2.0,0],[582.7,-379.8,7.1,3.6,1],[598.8,-377.2,4.4,2.5,0],
    [614.5,-382.1,9.9,2.2,0],[624.4,-378.1,4.5,4.6,0],[637.2,-382.2,9.9,2.6,0],[657.8,-377.1,8.2,3.6,0],
    [560.0,-365.7,7.3,3.3,0],[577.2,-368.1,7.2,3.3,0],[594.1,-366.7,7.3,2.2,0],[605.4,-367.2,5.2,3.6,1],
    [618.3,-366.2,7.0,3.0,0],[634.3,-369.2,8.5,3.6,0],[646.2,-365.4,8.2,3.6,0],[658.1,-367.6,8.9,4.4,0],
    [692.3,-366.8,7.5,2.1,1],[705.7,-364.6,7.2,3.4,1],[575.5,-355.0,5.0,4.3,0],[604.3,-353.8,11.0,2.6,0],
    [612.8,-358.6,4.2,3.9,0],[627.7,-355.9,9.6,3.1,0],[638.1,-357.5,8.7,2.1,0],[656.7,-351.1,9.2,3.8,0],
    [669.2,-356.2,8.7,3.5,0],[592.5,-345.7,5.2,4.4,1],[607.2,-341.2,5.1,3.8,0],[628.6,-339.5,7.5,2.3,0],
    [654.9,-338.6,4.6,4.5,0],[665.7,-339.5,5.9,3.3,0],[682.7,-340.0,10.0,4.4,1],[601.8,-332.2,4.7,3.4,1],
    [615.1,-330.2,10.3,4.7,0],[628.1,-328.8,7.5,2.5,0],[645.4,-331.6,8.0,3.9,0],[654.9,-330.0,10.4,3.2,0],
    [668.3,-331.6,10.6,3.3,0],[608.3,-312.7,9.9,2.3,0],[619.1,-312.9,6.4,4.1,0],[633.6,-312.4,4.7,3.2,1],
    [648.4,-315.6,7.6,2.1,1],[657.4,-316.0,6.5,3.5,1],[671.4,-319.0,6.1,2.9,0],[605.3,-305.3,8.5,2.8,1],
    [624.2,-299.4,7.4,2.2,1],[636.8,-303.0,6.5,3.2,1],[649.4,-306.7,8.3,3.5,1],[662.1,-300.8,4.1,4.3,1],
    [675.7,-306.2,9.7,3.6,1],[610.2,-285.9,8.6,2.2,0],[624.7,-288.5,6.5,2.5,1],[638.0,-291.9,9.0,4.4,1],
    [647.4,-286.3,9.1,4.3,1],[668.3,-293.4,6.9,3.2,0],[676.3,-287.9,9.6,3.8,0],[690.9,-286.4,5.2,3.1,1],
    [595.3,-277.2,10.1,3.0,0],[606.0,-276.3,9.2,2.1,0],[621.1,-278.4,5.1,3.6,0],[633.6,-279.5,8.7,2.4,0],
    [650.8,-277.4,9.4,2.6,0],[663.3,-277.6,6.9,3.4,0],[681.0,-276.6,7.8,2.3,0],[597.3,-262.0,6.8,2.1,1],
    [606.1,-261.8,4.4,2.7,0],[621.0,-263.0,5.7,3.9,0],[635.8,-261.0,5.9,4.6,0],[649.7,-261.6,4.9,4.3,0],
    [665.6,-263.8,7.7,4.5,0],[679.7,-265.0,6.2,3.4,0],[593.3,-252.0,4.1,2.6,1],[607.8,-252.6,7.7,2.9,1],
    [640.9,-249.7,6.6,4.3,1],[665.6,-251.5,9.1,3.9,1],[676.5,-248.4,6.9,3.8,1],[692.7,-252.2,7.6,2.5,0],
    [592.9,-237.4,7.6,3.2,1],[610.4,-240.8,8.4,2.9,0],[640.3,-237.1,7.3,4.3,1],[653.6,-237.7,8.8,3.3,0],
    [683.1,-236.9,7.1,4.5,1],[690.6,-234.1,6.0,3.6,1],[705.3,-242.0,4.2,2.8,0],[736.5,-234.0,8.4,2.4,0],
    [594.4,-221.5,6.3,4.6,1],[613.4,-225.6,8.1,4.6,0],[640.5,-228.4,8.6,3.1,1],[651.3,-224.4,6.8,3.7,1],
    [669.1,-222.4,8.8,3.8,0],[681.5,-225.9,6.6,2.9,0],[692.8,-226.0,4.0,3.8,1],[710.2,-228.2,4.5,2.1,0],
    [600.6,-211.8,5.2,4.1,0],[624.7,-210.2,9.6,2.2,0],[650.8,-208.8,5.9,3.3,0],[722.4,-208.0,8.7,4.1,0],
    [736.0,-209.2,7.7,2.4,0],[596.1,-198.3,5.3,3.1,1],[627.8,-195.2,4.3,4.7,1],[652.2,-198.2,9.0,3.5,1],
    [664.9,-197.9,6.6,3.2,0],[681.3,-195.1,5.5,2.2,0],[692.8,-199.0,8.4,3.2,0],[712.8,-201.2,6.7,3.6,0],
    [721.6,-196.6,4.4,4.5,0],[737.6,-200.6,4.7,4.5,0],[748.3,-201.6,4.0,2.9,1],[599.2,-182.6,7.3,2.8,1],
    [642.6,-184.0,9.3,4.4,0],[671.4,-186.5,7.4,2.8,1],[684.3,-188.3,9.9,2.9,0],[696.9,-188.0,9.6,4.4,0],
    [708.7,-181.9,4.6,3.1,0],[721.9,-183.4,5.5,2.5,0],[596.5,-175.5,4.3,2.9,1],[658.4,-173.3,10.1,4.2,0],
    [684.1,-170.4,7.7,3.9,0],[710.4,-170.1,6.4,3.3,0],[738.0,-174.7,9.0,3.7,0],[593.7,-158.8,4.6,2.4,0],
    [621.4,-158.7,5.7,3.4,1],[635.6,-160.6,8.4,2.3,0],[654.0,-163.2,4.8,2.5,0],[664.6,-158.0,5.4,2.8,1],
    [677.9,-160.6,5.3,3.6,1],[695.7,-162.6,5.6,2.1,1],[709.8,-160.8,8.9,3.8,0],[723.6,-161.3,7.7,2.9,0],
    [736.4,-162.5,6.3,2.9,0],[589.5,-146.7,6.6,4.2,0],[605.4,-148.5,9.3,4.6,0],[620.6,-149.4,6.4,4.7,0],
    [630.9,-146.0,4.1,3.3,1],[674.1,-149.6,4.8,3.1,1],[688.0,-150.2,4.2,3.3,0],[698.8,-148.0,8.2,2.0,0],
    [717.0,-147.1,9.1,3.9,0],[586.7,-130.4,5.7,2.7,0],[626.6,-130.7,8.7,4.3,0],[742.1,-136.4,7.2,2.1,0],
    [588.9,-121.2,6.0,3.4,0],[598.5,-120.8,9.8,2.2,0],[615.9,-123.8,7.3,2.9,0],[632.6,-117.2,6.6,3.1,0],
    [740.6,-123.5,4.8,4.6,0],[589.4,-109.7,5.9,3.8,0],[600.5,-111.2,5.1,4.2,0],[647.0,-109.1,4.5,3.0,1],
    [726.9,-109.2,7.5,4.7,0],[739.0,-109.6,8.0,4.0,1],[592.1,-94.4,9.7,4.6,0],[604.5,-96.2,4.8,2.1,0],
    [631.7,-92.2,5.8,2.9,1],[642.6,-96.3,7.5,3.3,0],[658.5,-95.6,5.2,3.9,0],[676.4,-93.6,7.7,3.9,1],
    [687.4,-95.9,8.1,2.2,1],[746.3,-97.1,8.1,2.6,0],[593.1,-85.5,6.4,2.0,0],[616.4,-84.2,8.9,2.6,0],
    [644.8,-78.9,9.9,4.4,0],[663.2,-79.1,9.7,3.3,0],[674.0,-80.3,7.4,2.9,1],[689.8,-84.2,5.6,2.0,1],
    [728.5,-79.1,7.5,2.6,1],[743.7,-79.4,10.9,3.7,0],[594.3,-71.8,6.0,2.5,0],[622.1,-72.2,9.2,2.4,0],
    [644.7,-72.2,4.4,2.2,0],[661.7,-68.9,6.0,4.3,0],[700.5,-71.9,5.5,4.4,0],[715.8,-66.1,5.9,4.5,0],
    [727.7,-68.3,11.0,3.6,0],[747.0,-69.7,7.8,3.9,0],[586.3,-54.4,5.9,2.9,0],[599.6,-54.5,6.1,3.2,0],
    [618.9,-58.5,7.7,2.8,0],[655.1,-60.0,8.6,2.6,1],[673.9,-55.2,8.2,3.5,0],[685.2,-55.4,6.6,2.7,0],
    [696.8,-56.3,9.4,4.6,0],[713.8,-59.2,8.6,3.8,0],[726.6,-57.2,6.1,2.3,1],[742.2,-58.1,8.3,2.3,1],
    [589.6,-39.3,5.6,3.2,0],[617.7,-42.1,9.4,4.7,0],[633.8,-44.2,6.4,3.0,1],[661.8,-47.0,6.5,3.2,0],
    [673.5,-44.3,5.3,2.3,0],[684.4,-46.5,8.1,3.5,0],[698.7,-44.6,6.0,2.1,0],[711.7,-45.2,7.6,4.3,1],
    [728.7,-44.2,8.3,3.7,1],[743.8,-39.8,7.4,3.7,0],[594.3,-27.5,9.5,4.0,0],[647.4,-30.2,10.7,4.6,0],
    [662.5,-28.6,4.2,3.4,0],[677.4,-31.6,7.3,2.4,0],[693.1,-26.6,8.1,4.2,1],[703.8,-29.3,9.1,3.8,0],
    [729.6,-30.2,7.8,4.1,0],[748.4,-26.1,10.4,3.5,0],[624.9,-15.4,7.8,4.3,1],[635.6,-15.2,5.9,2.1,0],
    [654.8,-18.3,9.6,2.2,1],[694.6,-18.5,6.5,2.4,1],[709.4,-15.0,9.5,4.6,0],[717.7,-16.7,5.5,3.1,0],
    [736.0,-18.0,9.8,4.2,0],[749.5,-20.1,6.1,2.6,1],[595.0,-6.2,7.2,2.2,0],[620.3,-7.6,8.4,2.4,0],
    [637.9,-7.8,5.8,2.9,0],[647.8,-0.7,10.6,3.3,0],[660.6,-0.2,7.9,3.8,0],[674.6,-1.8,5.7,4.2,0],
    [689.5,-4.9,9.8,2.6,1],[704.4,-6.9,9.1,3.0,0],[720.7,-1.8,4.4,4.1,0],[736.4,-3.6,7.9,2.8,0],
    [744.6,-4.3,9.9,2.2,0],[620.9,5.5,9.0,2.4,0],[645.8,11.1,7.0,4.5,0],[664.4,5.9,6.7,2.4,0],
    [693.2,6.9,6.7,2.5,0],[701.1,12.7,9.3,4.6,0],[720.1,5.2,10.1,2.7,0],[730.9,8.1,9.8,3.3,0],
    [745.8,11.0,6.6,2.8,1],[586.7,24.0,8.4,2.0,0],[617.7,21.9,9.7,3.0,0],[647.1,20.9,8.8,2.4,0],
    [677.5,24.5,7.8,2.7,1],[686.8,26.0,9.9,3.4,1],[704.3,23.5,8.5,3.1,1],[743.3,22.8,5.3,3.5,1],
    [586.3,35.0,5.3,4.2,0],[618.1,38.4,6.1,2.6,0],[641.8,34.5,7.8,4.2,0],[653.6,39.1,9.4,3.1,1],
    [683.8,31.8,8.6,2.8,1],[700.0,31.4,4.2,2.7,0],[641.6,47.7,8.7,4.4,0],[680.4,45.9,8.0,4.7,1],
    [713.3,47.2,8.7,2.4,1],[722.1,49.4,7.0,3.3,1],[742.6,47.1,5.9,4.4,0],[585.4,60.7,8.6,4.6,0],
    [611.3,58.4,8.5,4.4,0],[640.6,57.0,10.7,2.7,0],[678.9,60.9,9.2,4.3,1],[694.4,64.5,8.8,3.2,1],
    [712.0,59.1,10.1,4.0,0],[722.8,60.7,4.2,4.2,1],[737.3,58.9,8.6,4.0,0],[586.0,76.0,9.3,2.7,0],
    [610.6,74.1,5.3,4.0,0],[682.9,77.5,5.5,2.5,1],[692.8,73.9,5.7,2.5,1],[709.2,73.1,5.9,2.1,0],
    [720.2,76.0,7.0,4.6,0],[735.6,73.8,9.2,3.2,0],[581.0,89.6,6.1,2.8,0],[611.0,83.8,6.5,4.1,0],
    [641.3,85.2,5.2,2.6,0],[684.7,86.2,6.6,2.5,0],[697.3,87.5,9.1,4.3,0],[710.2,87.9,4.1,2.2,0],
    [724.0,83.4,5.3,2.1,0],[742.1,90.1,10.7,2.2,0],[589.3,102.1,8.2,3.4,0],[641.8,100.8,7.1,4.2,0],
    [654.7,104.0,6.6,2.3,0],[680.9,97.8,6.3,3.5,0],[696.2,103.6,6.5,3.2,1],[710.7,97.3,8.0,3.3,0],
    [737.2,100.4,5.8,4.6,0],[584.5,113.4,7.1,4.5,0],[647.5,116.0,10.3,4.5,0],[656.2,111.8,5.4,3.2,0],
    [670.8,111.6,8.9,4.7,1],[687.9,111.8,4.3,3.9,1],[699.9,109.2,4.3,2.0,0],[731.2,115.8,4.9,2.2,0],
    [737.7,109.0,5.1,2.6,0],[589.5,123.6,6.8,2.4,0],[632.9,127.4,8.8,3.9,0],[671.4,123.7,8.5,3.9,1],
    [688.4,124.4,6.5,2.7,0],[698.4,129.4,4.5,3.2,0],[715.8,122.4,5.6,2.3,0],[726.5,127.4,7.1,2.9,0],
    [746.8,127.7,8.2,2.0,1],[592.2,136.8,5.0,4.2,0],[605.4,142.2,4.8,2.3,0],[620.0,140.5,7.4,3.3,0],
    [634.9,140.6,6.1,4.3,0],[646.0,139.8,6.0,2.4,0],[674.0,141.8,7.6,2.2,0],[689.6,135.2,6.4,2.1,0],
    [700.9,142.3,5.9,4.3,0],[715.5,139.0,10.0,2.5,1],[744.8,135.6,5.4,3.0,0],[582.5,152.6,9.0,2.8,0],
    [592.3,155.2,6.6,3.0,0],[613.8,148.7,7.9,4.6,0],[628.0,148.0,8.3,2.5,0],[636.8,153.6,9.3,2.9,0],
    [685.0,149.6,6.0,3.0,0],[691.7,152.7,10.6,3.8,0],[703.9,154.6,4.1,2.9,1],[737.3,154.6,4.3,4.5,0],
    [575.6,163.7,8.1,2.7,1],[589.5,167.2,9.7,3.1,0],[619.5,165.8,10.5,2.4,0],[635.3,167.1,7.4,4.7,0],
    [645.8,165.7,5.7,4.5,0],[578.7,175.5,9.6,4.1,0],[588.6,181.7,8.9,3.1,1],[619.3,176.1,5.8,3.4,0],
    [645.0,180.5,4.4,2.0,0],[588.3,200.7,8.9,3.4,1]
  ];

  const roofColors={
    red:[.52,.30,.235],tan:[.62,.55,.43],grey:[.46,.47,.456],slate:[.33,.39,.46]
  };
  const lightWall=[.64,.60,.49],shadeWall=[.57,.53,.43];
  const bank=[.40,.398,.28],meadow=[.32,.41,.256],pathColor=[.56,.50,.347];

  function buildBuilding(g, footprint, eaves, shelter, material) {
    const base=.71, top=base+eaves;
    const roof=roofColors[material], at=([x,z],y)=>[x,y,z];
    const n=footprint.length;
    const sides=footprint.map(([x,z],i)=>Math.hypot(x-footprint[(i+1)%n][0],z-footprint[(i+1)%n][1]));
    for(let i=0;i<n;i++){
      const a=footprint[i],b=footprint[(i+1)%n];
      if(shelter)g.beam(at(a,base),at(a,top),.09,shadeWall,1,4);
      else g.quad(at(a,base),at(b,base),at(b,top),at(a,top),i%2?shadeWall:lightWall,1);
    }

    const roofRise=shelter?.40:Math.min(2.65,.233*Math.min(...sides));
    const ridgeY=top+roofRise;
    if(n===4){
      const start=sides.indexOf(Math.max(...sides));
      const [a,b,c,d]=Array.from({length:4},(_,i)=>footprint[(start+i)%4]);
      const ridge=(fraction)=>[
        (a[0]+d[0])*.5+((b[0]+c[0])-(a[0]+d[0]))*.5*fraction,ridgeY,
        (a[1]+d[1])*.5+((b[1]+c[1])-(a[1]+d[1]))*.5*fraction
      ];
      const left=ridge(.24),right=ridge(.76);
      g.quad(at(a,top),at(b,top),right,left,roof,1);
      g.tri(at(b,top),at(c,top),right,roof,1);
      g.quad(at(c,top),at(d,top),left,right,roof,1);
      g.tri(at(d,top),at(a,top),left,roof,1);
    }else{
      const x=footprint.reduce((sum,p)=>sum+p[0]/n,0),z=footprint.reduce((sum,p)=>sum+p[1]/n,0);
      for(let i=0;i<n;i++)g.tri(at(footprint[i],top),at(footprint[(i+1)%n],top),[x,ridgeY,z],roof,1);
    }
  }

  function buildCanopy(g, [x,z,height,radius,bright], i) {
    const crown=bright?[.32,.43,.23]:[.218,.326,.201];
    const base=[x,.67+height*.13,z],top=[x+Math.cos(i*2.4)*radius*.17,height+.68,z+Math.sin(i*2.4)*radius*.21];
    g.tri([x,.70,z-.22],[x,.72+height*.43,z],[x,.70,z+.22],[.30,.28,.20],1);
    const ring=Array.from({length:5},(_,k)=>{
      const a=(k/5)*Math.PI*2+i*2.4;
      const r=radius*(.86+.19*Math.sin(i*3.2+k*7));
      return [x+Math.cos(a)*r,height*(.63+.09*Math.cos(i*3+k))+.64,z+Math.sin(a)*r];
    });
    for(let j=0;j<ring.length;j++){
      const next=ring[(j+1)%ring.length];
      g.tri(ring[j],top,next,crown,16);
      g.tri(base,ring[j],next,crown,16);
    }
  }

  function build(g) {
    for(let i=1;i<shore.length;i++){
      const [x1,z1]=shore[i-1],[x2,z2]=shore[i];
      g.quad([x1,-.006,z1],[x2,-.006,z2],[x2+8,.70,z2],[x1+8,.70,z1],bank,1);
      g.quad([x1+8,.70,z1],[x2+8,.70,z2],[x2+244,.70,z2],[x1+244,.70,z1],meadow,1);
    }
    for(const route of paths){
      for(let i=1;i<route.length;i++){
        const [x1,z1]=route[i-1],[x2,z2]=route[i],dx=x2-x1,dz=z2-z1;
        const width=1.24/Math.hypot(dx,dz),u=-dz*width,v=dx*width;
        g.quad([x1-u,.83,z1-v],[x1+u,.83,z1+v],[x2+u,.83,z2+v],[x2-u,.83,z2-v],pathColor,1);
      }
    }
    crowns.forEach((tree,i)=>buildCanopy(g,tree,i));
    buildings.forEach(([,pts,h,shelter,material])=>buildBuilding(g,pts,h,shelter,material));
  }

  const api={build,shore,paths,buildings,crowns};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.ParkOppositeBank=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-outing-meshes.js ===
// Original player and props, using the park's lit mesh format.
(function (root) {
  'use strict';

  const Outing = typeof module !== 'undefined' && module.exports ? require('./park-outing.js') : root.ParkOuting;
  const Train = typeof module !== 'undefined' && module.exports ? require('./park-avenue-train.js') : root.ParkAvenueTrain;
  const OppositeBank = typeof module !== 'undefined' && module.exports ? require('./park-opposite-bank.js') : root.ParkOppositeBank;
  const Challenges = typeof module !== 'undefined' && module.exports ? require('./park-challenges.js') : root.ParkChallenges;
  const C = {
    jacket: [.12, .39, .53], collar: [.10, .23, .30], seams: [.21, .55, .66], jeans: [.26, .30, .40],
    skin: [.76, .53, .39], hair: [.24, .16, .12], dark: [.10, .13, .15], white: [.92, .90, .82],
    strap: [.27, .22, .17], pack: [.72, .43, .20], bun: [.85, .57, .27], sausage: [.66, .23, .15],
    yellow: [.96, .73, .21], red: [.80, .20, .16], green: [.11, .34, .25], timber: [.44, .36, .26],
    uniform:[.18,.25,.23], uniformTrim:[.31,.37,.31]
  };
  const carColors = {
    carBlue:[[.09,.33,.71],[.24,.57,.91]],
    carRed:[[.72,.13,.10],[.93,.28,.22]],
    carYellow:[[.88,.58,.08],[.99,.77,.21]]
  };

  function octagon(x, y, z, w, d, bevel) {
    const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2;
    return [[a + bevel, y, c], [b - bevel, y, c], [b, y, c + bevel], [b, y, e - bevel],
      [b - bevel, y, e], [a + bevel, y, e], [a, y, e - bevel], [a, y, c + bevel]];
  }

  function shell(g, bottom, top, color, material = 7) {
    loft(g,[bottom,top],color,material);
  }

  function loft(g, rings, color, material = 7) {
    const bottom=rings[0],top=rings[rings.length-1];
    for (let level=1; level<rings.length; level++) {
      const a=rings[level-1],b=rings[level];
      for (let i=0; i<a.length; i++) {
        const j=(i+1)%a.length;
        g.quad(a[j],a[i],b[i],b[j],color,material);
      }
    }
    for (let i = 1; i < top.length - 1; i++) {
      g.tri(top[0], top[i + 1], top[i], color, material);
      g.tri(bottom[0], bottom[i], bottom[i + 1], color, material);
    }
  }

  function body(g, guard = false) {
    const trim=guard?C.uniformTrim:C.collar;
    shell(g,octagon(0,0,0,.36,.25,.04),octagon(0,.17,0,.37,.25,.05),C.jeans,20);
    loft(g,[octagon(0,.13,0,.350,.253,.045),octagon(0,.19,-.002,.363,.263,.055),
      octagon(0,.415,-.007,.435,.287,.060),octagon(0,.48,-.004,.437,.266,.066),
      octagon(0,.533,.004,.253,.222,.050)],guard?C.uniform:C.jacket,20);
    shell(g,octagon(0,.132,0,.348,.254,.044),octagon(0,.158,0,.358,.261,.045),trim,20);
    shell(g,octagon(0,.506,.006,.211,.216,.045),octagon(0,.566,.006,.19,.190,.041),trim,20);
    g.beam([0,.153,-.132],[0,.411,-.151],.009,guard?C.uniformTrim:C.seams,7,4);
    g.beam([0,.407,-.151],[0,.544,-.105],.009,guard?C.uniformTrim:C.seams,7,4);
    g.box(.013,.465,-.143,.015,.039,.010,[.47,.53,.53],2);
    shell(g,octagon(0,.558,.002,.114,.121,.028),octagon(0,.638,-.008,.136,.142,.031),C.skin);
    loft(g,[octagon(0,.618,-.014,.137,.151,.035),octagon(0,.655,-.020,.192,.175,.039),
      octagon(0,.744,-.010,.221,.215,.043),octagon(0,.807,.001,.216,.206,.053),
      octagon(0,.838,.006,.189,.184,.049)],C.skin);
    const hairline=[.799,.803,.764,.717,.703,.702,.717,.766];
    const edge=octagon(0,.77,.008,.229,.226,.044).map(([x,,z],i)=>[x,hairline[i],z]);
    loft(g,[edge,octagon(0,.822,.008,.241,.233,.050),octagon(0,.868,.012,.180,.180,.052)],C.hair);
    g.tri([0,.763,-.116],[-.021,.708,-.110],[0,.708,-.145],[.80,.57,.42],7);
    g.tri([0,.763,-.116],[0,.708,-.145],[.021,.708,-.110],[.70,.46,.33],7);
    g.tri([0,.708,-.145],[-.021,.708,-.110],[.018,.700,-.109],C.skin,7);
    g.beam([-.024,.674,-.116],[.024,.677,-.116],.004,[.42,.27,.24],7,4);
    for (const side of [-1, 1]) {
      shell(g,octagon(side*.106,.694,-.012,.030,.050,.009),octagon(side*.113,.742,-.011,.037,.037,.010),C.skin);
      g.box(side*.049,.743,-.120,.026,.010,.006,C.dark,7);
      g.beam([side*.033,.763,-.117],[side*.071,.766,-.114],.005,C.hair,7,4);
      if (!guard) {
        const strap=[[side*.108,.174,-.135],[side*.136,.358,-.155],
          [side*.155,.487,-.132],[side*.126,.541,-.066],[side*.115,.523,.088],[side*.114,.458,.179]];
        for(let i=1;i<strap.length;i++)g.beam(strap[i-1],strap[i],.019,C.strap,20,5);
        g.box(side*.122,.263,-.166,.041,.035,.019,[.20,.21,.19],2);
        g.beam([side*.052,.232,-.141],[side*.135,.255,-.148],.006,C.collar,20,4);
      }
    }
    if (guard) {
      shell(g,octagon(0,.811,0,.251,.249,.038),octagon(0,.907,.009,.226,.229,.042),C.dark);
      g.box(0,.82,-.147,.214,.023,.125,C.dark,7);
      g.box(-.124,.40,-.144,.075,.071,.022,C.yellow,7);
      return;
    }
    const base=octagon(0,.161,.197,.229,.149,.037);
    const lower=octagon(0,.209,.208,.285,.217,.047);
    loft(g,[base,lower,octagon(0,.406,.200,.286,.222,.050),octagon(0,.466,.188,.235,.192,.053),
      octagon(0,.483,.182,.170,.156,.042)],C.pack,20);
    shell(g,base,octagon(0,.181,.201,.264,.185,.040),[.46,.29,.17],20);
    loft(g,[octagon(0,.199,.313,.155,.045,.016),octagon(0,.229,.321,.220,.065,.020),
      octagon(0,.341,.319,.208,.061,.022),octagon(0,.358,.316,.166,.052,.017)],[.66,.38,.17],20);
    const zipper=[[-.108,.323,.345],[-.078,.354,.351],[.074,.354,.351],[.108,.323,.345]];
    for(let i=1;i<zipper.length;i++)g.beam(zipper[i-1],zipper[i],.006,C.strap,20,4);
    g.beam([.067,.354,.355],[.081,.327,.359],.006,[.78,.72,.58],2,4);
    g.box(-.061,.275,.354,.049,.028,.008,[.86,.73,.48],20);
    for (const side of [-1,1]) {
      g.box(side*.132,.206,.222,.031,.112,.081,[.39,.29,.22],20);
      g.beam([side*.082,.466,.202],[side*.049,.518,.209],.012,C.strap,20,5);
    }
    g.beam([-.049,.518,.209],[.049,.518,.209],.012,C.strap,20,5);
  }

  function armColored(g, sleeve, cuff, skin = C.skin) {
    loft(g,[octagon(0,-.366,-.033,.093,.105,.025),octagon(0,-.245,-.012,.115,.128,.028),
      octagon(0,-.111,-.002,.132,.149,.033),octagon(0,-.035,.002,.145,.153,.037),
      octagon(0,.034,.004,.105,.117,.036)],sleeve,20);
    shell(g,octagon(0,-.370,-.033,.100,.112,.025),octagon(0,-.339,-.032,.103,.116,.026),cuff,20);
    loft(g,[octagon(0,-.456,-.041,.073,.074,.026),octagon(0,-.415,-.049,.088,.094,.024),
      octagon(0,-.361,-.033,.074,.081,.023)],skin);
  }

  function arm(g, guard = false) {
    armColored(g, guard ? C.uniform : C.jacket, guard ? C.uniformTrim : C.collar);
  }

  function shoe(g) {
    shell(g,octagon(0,-.83,-.047,.144,.271,.037),octagon(0,-.812,-.049,.151,.284,.039),[.27,.28,.26]);
    shell(g,octagon(0,-.812,-.049,.151,.284,.039),octagon(0,-.781,-.048,.150,.278,.038),C.white);
    loft(g,[octagon(0,-.781,-.048,.147,.271,.039),octagon(0,-.754,-.032,.142,.235,.040),
      octagon(0,-.718,.001,.117,.170,.030)],C.dark,20);
    for(let i=0;i<3;i++){
      const y=-.738+i*.007,z=-.116+i*.023;
      g.beam([-.035,y,z],[.035,y,z+.002],.0045,C.white,7,4);
    }
    g.box(0,-.771,.076,.049,.035,.012,C.collar,20);
  }

  function leg(g) {
    loft(g,[octagon(0,-.744,.009,.114,.126,.024),octagon(0,-.679,.007,.118,.134,.025),
      octagon(0,-.406,.007,.137,.151,.030),octagon(0,-.18,.008,.162,.182,.036),
      octagon(0,.045,0,.174,.20,.037)],C.jeans,20);
    shell(g,octagon(0,-.736,.010,.119,.132,.026),octagon(0,-.704,.010,.121,.135,.027),[.22,.25,.32],20);
    shoe(g);
  }

  function seatedLegs(g) {
    for (const x of [-.105, .105]) {
      g.box(x, -.026, -.164, .172, .158, .43, C.jeans, 7);
      g.box(x, -.32, -.327, .135, .345, .15, C.jeans, 7);
      g.box(x, -.37, -.37, .147, .064, .23, C.white, 7);
      g.box(x, -.319, -.37, .143, .067, .225, C.dark, 7);
    }
  }

  function car(g, [paint,pale]) {
    const glass = [.32, .49, .54];
    shell(g, octagon(0, .225, 0, 1.12, 2.12, .21), octagon(0, .49, 0, 1.23, 2.29, .23), paint, 2);
    shell(g, octagon(0, .485, -.62, 1.10, .94, .20), octagon(0, .72, -.57, 1.06, .76, .18), pale, 2);
    g.box(0, .696, -.62, .14, .034, .76, C.white, 7);
    g.box(0, .44, .71, 1.16, .28, .64, paint, 2);
    g.box(0, .56, .24, .99, .10, .44, C.collar, 7);
    g.box(0, .63, .46, .99, .31, .115, C.collar, 7);
    g.box(0, .894, .516, .97, .052, .04, [.27, .35, .38], 7);
    g.box(0, .359, -1.144, .92, .092, .10, C.dark, 2);
    g.box(0, .359, 1.144, .92, .092, .10, C.dark, 2);
    g.quad([-.42, .74, -.40], [.42, .74, -.40], [.39, 1.04, -.29], [-.39, 1.04, -.29], glass, 3);
    g.beam([-.43, .74, -.40], [-.39, 1.04, -.29], .023, C.dark, 2);
    g.beam([.43, .74, -.40], [.39, 1.04, -.29], .023, C.dark, 2);
    g.beam([-.39, 1.04, -.29], [.39, 1.04, -.29], .025, C.dark, 2);
    g.beam([-.27, .596, -.47], [-.27, .874, -.30], .035, C.dark, 2);
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6, b = (i + 1) * Math.PI / 6;
      const rim = t => [-.27 + Math.cos(t) * .13, .875 + Math.sin(t) * .13, -.30 + Math.sin(t) * .04];
      g.beam(rim(a), rim(b), .017, C.dark, 2, 5);
    }
    for (const x of [-.368, .368]) {
      g.box(x, .50, -1.136, .172, .13, .033, C.white, 10);
      g.box(x, .50, 1.129, .15, .104, .032, C.red, 10);
    }
    for (const x of [-.606, .606]) g.box(x, .489, .045, .051, .082, 1.24, pale, 2);
  }

  function parkedCar(g, colors, wheel) {
    car(g,colors);
    for (const z of [-Outing.CART_AXLE,Outing.CART_AXLE]) for (const side of [-1,1]) {
      const x = side * .56;
      const data = wheel.data, height = Train.spec.wheelRadius;
      // Bake the same wheel used by the moving cart into each parked mesh.
      for (let i = 0; i < data.length; i += 10) {
        g.data.push(data[i] + x,data[i + 1] + height,data[i + 2] + z,
          data[i + 3],data[i + 4],data[i + 5],data[i + 6],data[i + 7],data[i + 8],data[i + 9]);
      }
    }
  }

  function bicycle(g) {
    const metal = [.56,.63,.63], green = [.18,.58,.27];
    const front = [0,.31,-.56], back = [0,.31,.56], crank = [0,.36,.10], saddle = [0,.85,.18];
    const head = [0,.73,-.39];
    for (const hub of [front,back]) {
      const rim = angle => [0,hub[1] + Math.sin(angle) * .283,hub[2] + Math.cos(angle) * .283];
      for (let i = 0; i < 14; i++) {
        const angle = i * Math.PI / 7;
        g.beam(rim(angle),rim(angle + Math.PI / 7),.026,C.dark,2,5);
        if (!(i % 2)) g.beam(hub,rim(angle),.007,metal,2,4);
      }
    }
    for (const [a,b] of [[back,crank],[back,saddle],[crank,saddle],[crank,head],[saddle,head],[head,front]]) {
      g.beam(a,b,.034,green,2,6);
    }
    g.box(0,.84,.18,.21,.06,.28,C.dark,7);
    g.beam(head,[0,.96,-.45],.028,metal,2);
    g.beam([-.28,.96,-.48],[.28,.96,-.48],.024,metal,2);
    g.beam([-.14,.35,.1],[.14,.35,.1],.027,metal,2);
    for (const x of [-.31,.31]) g.box(x,.937,-.48,.12,.047,.048,C.dark,7);
    for (const x of [-.15,.15]) g.box(x,.335,.09,.08,.035,.13,C.dark,7);
  }

  function cyclingLeg(g) {
    g.beam([0,0,0],[0,-.31,-.24],.071,C.jeans,7,6);
    g.beam([0,-.31,-.24],[0,-.57,-.045],.058,C.jeans,7,6);
    g.box(0,-.616,-.092,.132,.068,.205,C.white,7);
  }

  function rowboat(g) {
    const hullColor = [.21,.43,.66], rimColor = [.80,.85,.83];
    const outline = [[-.08,-1.69],[.08,-1.69],[.55,-.92],[.66,.64],[.48,1.55],[-.48,1.55],[-.66,.64],[-.55,-.92]];
    const perimeter = (x,z,y,scale) => [x * scale,y,z * scale];
    for (let i = 0; i < outline.length; i++) {
      const [x,z] = outline[i], [nextX,nextZ] = outline[(i + 1) % outline.length];
      const a = perimeter(x,z,.37,1), b = perimeter(nextX,nextZ,.37,1);
      g.quad(perimeter(x,z,-.09,.76),perimeter(nextX,nextZ,-.09,.76),b,a,hullColor,2);
      g.quad(a,b,perimeter(nextX,nextZ,.095,.78),perimeter(x,z,.095,.78),C.timber,12);
      g.beam(a,b,.027,rimColor,2,6);
    }
    g.box(0,.09,.02,.82,.045,2.28,C.timber,12);
    for (const z of [-.62,.33,1.09]) g.box(0,.30,z,1.045,.084,.24,C.timber,12);
    for (const side of [-1,1]) {
      g.beam([side * .16,.44,.04],[side * 1.01,.12,.94],.027,C.timber,12,6);
      g.box(side * 1.02,.115,.97,.215,.032,.34,rimColor,7);
    }
  }

  function catamaran(g, hull = C.yellow, trim = [.96,.78,.31], deck = [.90,.78,.39]) {
    const upholstery = [.13,.47,.64];
    for (const x of [-.625,.625]) {
      shell(g,octagon(x,-.10,0,.37,2.60,.16),octagon(x,.31,0,.48,3.12,.21),hull,2);
      g.box(x,.31,0,.33,.085,2.18,trim,2);
    }
    g.box(0,.32,.09,1.30,.135,1.83,deck,7);
    g.box(0,.47,.34,1.10,.104,.43,upholstery,7);
    g.box(0,.56,.56,1.10,.29,.126,upholstery,7);
    for (const x of [-.29,.29]) g.box(x,.445,-.46,.218,.07,.27,C.dark,7);
    g.beam([0,.46,-.46],[0,.77,-.52],.029,C.dark,2,6);
  }

  function rentalCatamaran(g, blue) {
    const bluePaint = [.13,.43,.70], ivory = [.87,.90,.87], steel = [.56,.60,.61];
    catamaran(g,blue ? bluePaint : ivory,ivory,[.81,.84,.83]);
    for (const x of [-.68,.68]) {
      g.beam([x,.43,.76],[x,1.65,.68],.025,steel,2,5);
      g.beam([x,.42,-.86],[x,1.65,-.78],.024,steel,2,5);
      g.beam([x,1.65,.74],[x,1.65,-.83],.022,steel,2,5);
    }
    g.box(0,1.64,-.04,1.58,.047,1.62,blue ? [.73,.85,.87] : bluePaint,7);
    for (let i = 0; i < 10; i++) {
      const a=i*Math.PI/5,b=(i+1)*Math.PI/5;
      g.beam([.126*Math.cos(a),.78+.126*Math.sin(a),-.52],
        [.126*Math.cos(b),.78+.126*Math.sin(b),-.52],.012,C.dark,2,4);
    }
  }

  function hotDog(g) {
    const bottom = octagon(0, -.025, 0, .098, .215, .028);
    shell(g, bottom, octagon(0, .034, 0, .12, .241, .035), C.bun);
    shell(g, octagon(0, .03, 0, .058, .223, .024), octagon(0, .064, 0, .069, .239, .03), C.sausage);
    for (let i = 0; i < 6; i++) g.beam([-.021, .065, -.099 + i * .037], [.021, .067, -.077 + i * .037], .006, C.yellow, 7, 4);
  }

  function orderBox(g) {
    g.box(0, -.018, 0, .22, .145, .17, [.69,.48,.29], 7);
    g.box(0, .112, 0, .23, .025, .18, [.77,.57,.36], 7);
    g.box(0, .137, 0, .048, .004, .179, C.white, 7);
  }

  const rodTip = [.15, 2.16, -2.32];
  function rod(g) {
    const grip = [.28, .93, -.36], mid = [.21, 1.73, -1.37];
    g.beam([.30, .85, -.18], grip, .029, C.timber, 7, 8);
    g.beam(grip, mid, .016, C.dark, 2, 6);
    g.beam(mid, rodTip, .008, C.green, 7, 5);
    g.beam([.23, .94, -.41], [.33, .94, -.41], .054, C.dark, 2, 10);
  }

  function line(g) {
    g.beam([0, 0, 0], [0, 0, 1], .008, [.83, .77, .64], 7, 4);
  }

  function float(g) {
    shell(g, octagon(0, 0, 0, .063, .075, .018), octagon(0, .052, 0, .119, .125, .033), C.white);
    shell(g, octagon(0, .052, 0, .119, .125, .033), octagon(0, .143, 0, .048, .048, .012), C.red, 10);
  }

  function ripple(g) {
    for (const r of [.23, .40, .58]) {
      for (let i = 0; i < 19; i++) {
        if (i % 5 === 0) continue;
        const a = i * Math.PI * 2 / 19, b = (i + 1) * Math.PI * 2 / 19;
        g.beam([Math.cos(a) * r, 0, Math.sin(a) * r], [Math.cos(b) * r, 0, Math.sin(b) * r], .008, [.51, .82, .85], 7, 4);
      }
    }
  }

  const shoreBench = { x: 233.1, z: -236.4, heading: Outing.dock.heading };
  const bin = { x: 234.1, z: -238.0 };
  const lightLines = [
    [[37.0, 4.75, -314.2], [50.5, 4.38, -321.5]],
    [[50.5, 4.38, -321.5], [60.6, 4.66, -316.8]],
    [[60.6, 4.66, -316.8], [63.3, 4.26, -309.7]]
  ];
  const lightPosts = [...new Set(lightLines.flat())];

  function toWorld(pose, [x, y, z]) {
    const p = Outing.local(pose, x, z);
    return [p.x, y, p.z];
  }

  function buildParking(g) {
    const paint = [.78,.78,.68], height = .015;
    for (const bay of [...Outing.parking,Outing.bicycle]) {
      const half = bay.kind === 'bike' ? .42 : .92;
      const front = bay.kind === 'bike' ? -1.03 : -1.36;
      const rear = bay.kind === 'bike' ? .99 : 1.48;
      const stripe = (x0,z0,x1,z1) => g.quad(toWorld(bay,[x0,height,z0]),toWorld(bay,[x1,height,z0]),
        toWorld(bay,[x1,height,z1]),toWorld(bay,[x0,height,z1]),paint,7);
      stripe(-half,front,-half + .07,rear);
      stripe(half - .07,front,half,rear);
      stripe(-half + .07,rear - .07,half - .07,rear);
    }
  }

  function buildShore(g) {
    const d = Outing.dock, half = d.width / 2;
    const height = along => .23 * Math.min(1, along / 2.2);
    const at = (along, across, y) => toWorld(d, [across, y, -along]);
    const count = Math.ceil(d.length / .21);
    for (let i = 0; i < count; i++) {
      const a = i * d.length / count, b = (i + 1) * d.length / count - .007;
      const ya = height(a), yb = height(b), shade = .94 + (i % 7) * .019;
      const color = C.timber.map(x => x * shade);
      g.quad(at(a, -half, ya), at(a, half, ya), at(b, half, yb), at(b, -half, yb), color, 12);
      for (const side of [-1, 1]) g.quad(at(a, side * half, Math.max(0, ya - .10)), at(b, side * half, Math.max(0, yb - .10)),
        at(b, side * half, yb), at(a, side * half, ya), C.strap, 12);
      if (i % 13 === 0 && i > 10) {
        for (const side of [-1, 1]) g.beam(at(a, side * .87, 0), at(a, side * .87, ya - .06), .06, C.dark, 2, 6);
      }
    }
    g.quad(at(d.length, -half, .11), at(d.length, half, .11), at(d.length, half, .23), at(d.length, -half, .23), C.strap, 12);
    for (const side of [-1, 1]) {
      // Edge strips follow the ramp and the level deck.
      const outer = side * half, inner = side * (half - .065);
      const left = Math.min(inner,outer), right = Math.max(inner,outer);
      for (const [a,b] of [[.4,2.2],[2.2,d.length]]) {
        g.quad(at(a,left,height(a)+.002),at(a,right,height(a)+.002),
          at(b,right,height(b)+.002),at(b,left,height(b)+.002),C.strap,12);
      }
      const berth = Outing.berths.find(vessel => vessel.side === side);
      for (const offset of [-1.3,1.3]) {
        const along = berth.along + offset, cross = side * (half - .12);
        g.beam(at(along,cross,.23),at(along,cross,.31),.036,C.dark,2,6);
        g.beam(at(along-.12,cross,.31),at(along+.12,cross,.31),.026,C.dark,2,7);
        g.beam(at(along,side*(half+.045),.045),at(along,side*(half+.045),.17),.092,C.dark,7,9);
      }
      for (let i = 0; i < 11; i++) {
        const along = 12.1 + (i * 7 % 13) * .19, cross = side * (1.63 + i * .29);
        const radius = .075 + (i % 4) * .028;
        const [x,,z] = at(along,cross,0), top = .038 + (i % 3) * .026;
        const shade = .30 + (i % 5) * .022;
        shell(g,octagon(x,.002,z,radius*2,radius*1.6,radius*.28),
          octagon(x+.018,top,z-.009,radius*1.22,radius*.95,radius*.18),[shade,shade+.02,shade-.013]);
      }
      for (let j = 0; j < 68; j++) {
        const along = 16.7 + j % 19 * .30, across = side * (1.69 + (j * 13 % 11) * .14);
        if (Math.abs(along - berth.along) < berth.axle + berth.radius + .38) continue;
        const top = .46 + (j * 59 % 19) * .04, stem = at(along, across + side * .13, top);
        g.beam(at(along + .15, across, .009), stem, .013, j % 3 ? [.38, .40, .22] : [.46, .43, .26], 7, 4);
        if (j % 4 === 0) g.beam(stem, at(along, across + side * .18, top + .14), .032, [.34, .27, .15], 7, 5);
        g.tri(at(along, across, top * .46), at(along + .28, across + side * .14, top * .65),
          at(along + .14, across + side * .08, top * .39), [.43, .49, .25], 16);
      }
    }

    const t = (...p) => toWorld(shoreBench, p);
    g.quad(t(-1.26, .01, -.56), t(-1.26, .01, .57), t(1.26, .01, .57), t(1.26, .01, -.56), [.49, .48, .41], 1);
    for (const side of [-1, 1]) {
      for (const z of [-.22, .25]) g.beam(t(side * .83, .03, z), t(side * .83, .48, z), .029, C.dark, 2, 6);
      g.beam(t(side, .48, -.27), t(side, .78, -.22), .026, C.dark, 2, 6);
      g.beam(t(side, .78, -.22), t(side, .82, .25), .026, C.dark, 2, 6);
      g.beam(t(side, .48, .27), t(side, .86, .32), .027, C.dark, 2, 6);
      g.beam(t(side, .86, .32), t(0, .99, .34), .025, C.dark, 2, 6);
    }
    for (let i = 0; i < 5; i++) {
      const z = -.24 + i * .104;
      g.quad(t(-1.02, .49, z), t(-1.02, .49, z + .083), t(1.02, .49, z + .083), t(1.02, .49, z), C.timber, 12);
    }
    for (const y of [.63, .75, .86]) {
      g.quad(t(-.94, y, .30), t(.94, y, .30), t(.94, y + .071, .31), t(-.94, y + .071, .31), C.timber, 12);
    }
    g.beam([bin.x, .05, bin.z], [bin.x, .63, bin.z], .21, C.green, 2, 12);
    g.beam([bin.x, .63, bin.z], [bin.x, .69, bin.z], .222, C.dark, 2, 12);
  }

  function fishingBuoy(g) {
    g.beam([0,-.055,0],[0,.13,0],.33,C.red,7,16);
    g.beam([0,.13,0],[0,.29,0],.25,C.white,7,14);
    g.beam([0,.29,0],[0,.46,0],.17,C.red,7,12);
    g.beam([0,.45,0],[0,.90,0],.035,C.dark,2,8);
    g.beam([0,.84,0],[0,.98,0],.079,C.yellow,7,10);
  }

  function buildLights(g) {
    for (const [x, y, z] of lightPosts) g.beam([x, 0, z], [x, y + .14, z], .042, C.dark, 2, 7);
    for (const [a, b] of lightLines) {
      const at = t => a.map((v, i) => v + (b[i] - v) * t - (i === 1 ? 2.53 * t * (1 - t) : 0));
      const n = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / .58);
      for (let i = 0; i < n; i++) {
        const p = at(i / n);
        g.beam(p, at((i + 1) / n), .014, C.dark, 2, 4);
        if (i % 2 === 0) {
          g.beam(p, [p[0], p[1] - .13, p[2]], .015, C.dark, 2, 4);
          g.beam([p[0], p[1] - .12, p[2]], [p[0], p[1] - .205, p[2]], .039, [.96, .80, .46], 10, 7);
        }
      }
    }
  }

  function staticBlocked(x, z, radius) {
    if (lightPosts.some(([px, , pz]) => Math.hypot(px - x, pz - z) < .06 + radius)) return true;
    const dx = x - shoreBench.x, dz = z - shoreBench.z;
    const c = Math.cos(shoreBench.heading), s = Math.sin(shoreBench.heading);
    return Math.abs(dx * c + dz * s) < 1.05 + radius && Math.abs(dx * s - dz * c) < .39 + radius
      || Math.hypot(bin.x - x, bin.z - z) < .23 + radius;
  }

  function entries() {
    const bays = [...Outing.parking,Outing.bicycle];
    const centerX = bays.reduce((sum,bay) => sum + bay.x,0) / bays.length;
    const centerZ = bays.reduce((sum,bay) => sum + bay.z,0) / bays.length;
    return [
      { id: 'shore-dock', kind: 'outingShore', cx: 234, cz: -245.5 },
      { id: 'alleylights', kind: 'outingLights', cx: 49.5, cz: -317 },
      { id: 'outing-parking', kind: 'outingParking', cx:centerX, cz:centerZ }
    ];
  }

  function mushroomPatch(g) {
    for (const [x,z,size] of [[.04,-.03,1],[-.25,.03,.69],[.23,.2,.54]]) {
      const ring = (y,w,d) => octagon(x,y*size,z,w*size,d*size,d*size*.27);
      shell(g,ring(.015,.10,.10),ring(.30,.072,.073),[.91,.80,.59]);
      loft(g,[ring(.245,.14,.125),ring(.29,.32,.29),ring(.373,.27,.242),ring(.42,.139,.13)],[.83,.30,.082]);
    }
  }

  function mushroomBasket(g) {
    g.box(0,.22,0,.59,.44,.49,C.timber,20);
    const ring = (y,w,d) => octagon(0,y,0,w,d,.08);
    shell(g,ring(.43,.43,.36),ring(.67,.62,.48),[.67,.42,.19],20);
    shell(g,ring(.626,.625,.482),ring(.674,.632,.488),[.89,.59,.28],20);
    g.box(0,.68,0,.49,.03,.34,[.43,.25,.12],20);
    g.box(.08,.705,-.025,.19,.025,.29,[.91,.80,.57],7);
    for (const side of [-1,1]) {
      g.beam([side*.25,.65,0],[side*.19,.84,0],.031,[.84,.56,.28],6,20);
      g.beam([side*.19,.84,0],[0,.91,0],.031,[.84,.56,.28],6,20);
    }
  }

  function raceSign(g) {
    g.box(0,.60,0,.10,1.20,.10,C.dark,7);
    g.box(0,1.12,0,.66,.42,.09,[.33,.88,.62],7);
    for (let row=0; row<2; row++) for (let col=0; col<4; col++) {
      g.box((col-1.5)*.135,1.12+(row-.5)*.136,0,.135,.136,.101,(col+row)%2 ? C.dark : C.white,7);
    }
  }

  function raceGate(g, finish = false) {
    const edge = Challenges.gateHalfWidth;
    const bright = finish ? C.white : [.24,.92,.60];
    for (const side of [-1,1]) {
      const x = edge * side;
      g.box(x,.07,0,.34,.14,.31,C.dark,7);
      g.box(x,.79,0,.15,1.49,.17,bright,7);
      g.box(x,.49,0,.159,.16,.178,C.dark,7);
      g.box(x,1.03,0,.159,.16,.178,C.dark,7);
      g.box(x,1.43,0,.24,.23,.22,bright,7);
    }
    const width = edge * 2 / 12;
    for (let col=0; col<12; col++) {
      g.box((col-5.5)*width,.045,0,width,.049,.25,col%2 ? C.dark : bright,7);
    }
  }

  function photoStation(g) {
    g.box(0,.50,0,.091,1,.101,C.timber,20);
    g.box(0,.99,0,.58,.42,.079,[.27,.41,.38],7);
    g.box(0,.97,0,.39,.237,.107,C.dark,7);
    g.box(-.09,1.106,0,.12,.055,.105,C.dark,7);
    g.beam([0,.97,-.062],[0,.97,.062],.091,C.white,7,12);
    g.beam([0,.97,-.071],[0,.97,.071],.069,[.22,.48,.50],7,12);
  }

  const visitorStyles = [
    { coat: [.62, .23, .25], trim: [.44, .16, .18], hair: [.22, .15, .11], skin: [.77, .55, .41], slim: false, head: 'short', accent: 'hoodie' },
    { coat: [.28, .47, .35], trim: [.20, .34, .26], hair: [.48, .31, .19], skin: [.80, .59, .45], slim: true,  head: 'bob',   accent: 'scarf' },
    { coat: [.66, .50, .21], trim: [.48, .36, .16], hair: [.56, .45, .27], skin: [.75, .53, .38], slim: false, head: 'cap',   accent: 'zip' },
    { coat: [.34, .36, .55], trim: [.24, .26, .41], hair: [.16, .13, .13], skin: [.79, .57, .43], slim: true,  head: 'bun',   accent: 'scarf' },
    { coat: [.17, .46, .49], trim: [.12, .33, .36], hair: [.29, .22, .16], skin: [.74, .51, .37], slim: false, head: 'beanie', accent: 'zip' },
  ];
  const coats = visitorStyles.map(s => s.coat);

  function streetVisitor(g, styleOrCoat, infected = false) {
    const st = Array.isArray(styleOrCoat)
      ? { coat: styleOrCoat, trim: [.24, .21, .27], hair: [.32, .27, .39], skin: [.55, .63, .50], slim: false, head: 'short', accent: 'zip' }
      : styleOrCoat;
    const coat = st.coat, trim = infected ? [.24, .21, .27] : st.trim;
    const skin = infected ? [.55, .63, .50] : st.skin;
    const hair = infected ? [.32, .27, .39] : st.hair;
    const wScale = st.slim && !infected ? .91 : 1.0;

    // Pelvis / waistband seamlessly matching animated legs
    shell(g, octagon(0, 0, 0, .35 * wScale, .24, .04), octagon(0, .16, 0, .36 * wScale, .245, .05), C.jeans, 20);

    // Tapered soft-shouldered coat / jacket torso
    loft(g, [
      octagon(0, .12, 0, .355 * wScale, .25, .048),
      octagon(0, .19, -.002, .360 * wScale, .26, .055),
      octagon(0, .41, -.007, .425 * wScale, .28, .062),
      octagon(0, .475, -.004, .420 * wScale, .26, .068),
      octagon(0, .53, .004, .245, .215, .050)
    ], coat, 20);
    shell(g, octagon(0, .122, 0, .358 * wScale, .252, .046), octagon(0, .152, 0, .362 * wScale, .258, .048), trim, 20);

    // Collar, scarf or hoodie detail
    if (!infected && st.accent === 'scarf') {
      const scarf = st.head === 'bob' ? [.86, .81, .70] : [.82, .77, .69];
      loft(g, [
        octagon(0, .495, .002, .245, .240, .055),
        octagon(0, .565, .004, .225, .222, .052),
        octagon(0, .595, .004, .185, .188, .042)
      ], scarf, 20);
      g.box(.045, .365, -.136, .068, .17, .024, scarf, 20);
    } else if (!infected && st.accent === 'hoodie') {
      const hood = [.78, .77, .72];
      shell(g, octagon(0, .50, .008, .215, .220, .048), octagon(0, .562, .012, .195, .200, .044), hood, 20);
      loft(g, [octagon(0, .43, .145, .175, .075, .028), octagon(0, .52, .135, .195, .090, .032),
        octagon(0, .56, .110, .155, .070, .026)], trim, 20);
      g.beam([0, .15, -.130], [0, .49, -.143], .008, trim, 20, 4);
    } else {
      shell(g, octagon(0, .505, .006, .208, .212, .045), octagon(0, .562, .006, .188, .188, .040), trim, 20);
      g.beam([0, .15, -.130], [0, .52, -.135], .008, trim, 20, 4);
    }

    // Small crossbody bag on variant 1 for variety
    if (!infected && st.head === 'bob') {
      const bag = [.34, .22, .15];
      g.beam([-.13, .51, -.11], [.16, .18, -.13], .012, bag, 20, 4);
      g.beam([-.13, .51, .11], [.16, .18, .12], .012, bag, 20, 4);
      loft(g, [octagon(.185, .10, .01, .068, .165, .018), octagon(.195, .23, .01, .062, .158, .018)], bag, 20);
    }

    // Outstretched arms only for infected (regular visitors use animated instanced arms)
    if (infected) {
      for (const side of [-1, 1]) {
        const x = side * .225;
        const lift = side === 1 ? .066 : 0, reach = side === 1 ? -.42 : -.36;
        g.beam([x, .415, -.02], [x + side * .035, .275 + lift, reach + .065], .062, coat, 20, 7);
        g.beam([x + side * .035, .275 + lift, reach + .085], [x + side * .035, .275 + lift, reach + .035], .060, trim, 20, 7);
        loft(g, [octagon(x + side * .038, .22 + lift, reach - .01, .078, .115, .024),
          octagon(x + side * .038, .29 + lift, reach - .01, .082, .120, .024)], skin);
      }
    }

    // Neck & anatomical sculpted head (matching player proportions)
    shell(g, octagon(0, .555, .002, .108, .115, .027), octagon(0, .635, -.008, .130, .136, .030), skin);
    loft(g, [
      octagon(0, .616, -.014, .132, .146, .034),
      octagon(0, .652, -.019, .186, .172, .038),
      octagon(0, .740, -.010, .214, .210, .044),
      octagon(0, .804, .001, .210, .202, .052),
      octagon(0, .836, .006, .182, .178, .048)
    ], skin);

    // Nose, ears, eyes, eyebrows & mouth
    const noseLit = skin.map(v => Math.min(1, v * 1.05)), noseSide = skin.map(v => v * .90);
    g.tri([0, .756, -.113], [-.019, .705, -.108], [0, .705, -.140], noseLit, 7);
    g.tri([0, .756, -.113], [0, .705, -.140], [.019, .705, -.108], noseSide, 7);
    g.tri([0, .705, -.140], [-.019, .705, -.108], [.017, .697, -.107], skin, 7);
    if (!infected) {
      g.beam([-.022, .671, -.113], [.022, .674, -.113], .004, [.48, .31, .27], 7, 4);
    } else {
      g.box(0, .660, -.112, .078, .024, .012, [.28, .33, .25], 7);
    }
    for (const side of [-1, 1]) {
      shell(g, octagon(side * .102, .692, -.012, .028, .046, .009), octagon(side * .109, .738, -.011, .034, .035, .009), skin);
      g.box(side * .047, .739, -.116, .023, .011, .006, infected ? [.78, 1, .63] : C.dark, 7);
      g.beam([side * .031, .758, -.114], [side * .067, .761, -.111], .005, hair, 7, 4);
    }

    // Distinct hairstyles & headwear per visitor variant
    const hairline = [.796, .800, .760, .715, .700, .700, .715, .762];
    const edge = octagon(0, .768, .008, .224, .222, .044).map(([x, , z], i) => [x, hairline[i], z]);
    if (st.head === 'bob' && !infected) {
      loft(g, [edge, octagon(0, .820, .008, .238, .232, .050), octagon(0, .866, .012, .178, .178, .050)], hair);
      // Side & back bob drapes
      loft(g, [octagon(0, .615, .045, .248, .170, .046), octagon(0, .745, .025, .246, .205, .048)], hair);
    } else if (st.head === 'bun' && !infected) {
      loft(g, [edge, octagon(0, .818, .008, .232, .226, .048), octagon(0, .864, .012, .172, .172, .050)], hair);
      loft(g, [octagon(0, .735, .135, .090, .085, .026), octagon(0, .775, .155, .112, .105, .032),
        octagon(0, .815, .140, .078, .075, .024)], hair);
    } else if (st.head === 'cap' && !infected) {
      const cap = [.16, .20, .26];
      loft(g, [edge, octagon(0, .808, .008, .228, .222, .046)], hair);
      loft(g, [octagon(0, .785, .002, .236, .234, .048), octagon(0, .850, .006, .218, .218, .052),
        octagon(0, .886, .010, .148, .148, .044)], cap, 20);
      loft(g, [octagon(0, .782, -.125, .185, .110, .042), octagon(0, .796, -.120, .195, .105, .042)], cap, 20);
    } else if (st.head === 'beanie' && !infected) {
      const beanie = [.25, .31, .35], cuffCol = [.20, .25, .29];
      loft(g, [edge, octagon(0, .795, .008, .226, .220, .046)], hair);
      shell(g, octagon(0, .776, .005, .240, .238, .050), octagon(0, .820, .008, .242, .240, .052), cuffCol, 20);
      loft(g, [octagon(0, .818, .008, .232, .230, .052), octagon(0, .876, .014, .198, .198, .054),
        octagon(0, .912, .018, .115, .115, .036)], beanie, 20);
    } else {
      loft(g, [edge, octagon(0, .820, .008, .236, .228, .050), octagon(0, .866, .012, .176, .176, .050)], hair);
    }

    if (infected) {
      g.tri([-.095, .698, -.106], [-.064, .636, -.112], [-.098, .615, -.104], [.43, .48, .38], 7);
      g.quad([-.11, .411, -.135], [-.019, .35, -.136], [.007, .326, -.136], [-.092, .356, -.135], [.24, .20, .26], 7);
      g.quad([.152, .25, -.132], [.108, .232, -.132], [.126, .191, -.132], [.165, .217, -.132], [.44, .33, .47], 7);
    }
  }

  function infectedDog(g) {
    const gray=[.39,.34,.47], dark=[.30,.30,.34];
    g.box(0,.37,.021,.33,.35,.66,gray,7);
    g.box(0,.49,-.354,.26,.28,.27,gray,7);
    g.box(0,.40,-.53,.185,.148,.19,dark,7);
    for (const side of [-1,1]) {
      g.box(side*.081,.53,-.477,.041,.034,.018,[.75,.98,.56],7);
      g.box(side*.11,.65,-.296,.079,.19,.067,dark,7);
      for (const z of [-.227,.252]) g.box(side*.12,.16,z,.086,.31,.094,gray,7);
    }
    g.beam([0,.47,.29],[0,.63,.64],.040,dark,7,5);
  }

  function infectedBird(g) {
    const dark=[.37,.31,.51];
    shell(g,octagon(0,-.061,0,.165,.42,.045),octagon(0,.103,0,.21,.38,.048),dark);
    g.box(0,.12,-.19,.143,.166,.163,dark,7);
    g.box(0,.10,-.306,.055,.052,.105,[.59,.53,.36],7);
    for (const side of [-1,1]) g.box(side*.046,.154,-.272,.029,.024,.012,[.79,1,.58],7);
  }

  function infectedWing(g) {
    g.tri([0,.005,-.12],[.55,-.026,.066],[.29,-.024,.224],[.46,.34,.62],7);
    g.tri([0,.005,-.12],[.29,-.024,.224],[.03,.004,.17],[.38,.29,.53],7);
    g.tri([.30,-.024,.025],[.55,-.026,.066],[.54,-.028,.138],[.27,.24,.38],7);
  }

  function ridePod(g) {
    const frame = [.24,.32,.33], seat = [.74,.36,.19];
    shell(g,octagon(0,.02,0,.87,1.27,.14),octagon(0,.32,0,1.08,1.36,.15),frame);
    g.box(0,.42,.23,.77,.16,.56,seat,7);
    g.box(0,.68,.512,.86,.42,.154,seat,7);
    for(const side of [-1,1]) {
      g.box(side*.455,.49,0,.135,.21,.89,frame,7);
      g.box(side*.30,.26,-.634,.19,.10,.04,C.white,7);
    }
  }

  function cafeCup(g) {
    shell(g,octagon(0,.025,0,.108,.105,.031),octagon(0,.171,0,.136,.13,.032),[.86,.83,.68]);
    g.beam([0,.172,0],[0,.192,0],.074,[.45,.25,.13],7,8);
  }

  function cafeBun(g) {
    shell(g,octagon(0,0,0,.174,.16,.041),octagon(0,.104,0,.201,.181,.065),C.bun);
    shell(g,octagon(0,.104,0,.201,.181,.065),octagon(0,.139,0,.115,.104,.038),[.89,.65,.33]);
  }

  function cafeMeal(g) {
    g.box(0,.027,0,.21,.08,.18,[.78,.78,.59],7);
    g.box(0,.082,0,.186,.037,.16,[.70,.49,.26],7);
    g.box(.044,.112,-.035,.064,.039,.066,[.34,.61,.23],7);
  }

  const gunmetal=[.27,.30,.34], brightSteel=[.60,.64,.67], grip=[.13,.15,.18];
  const glove=[.30,.32,.30], sleeve=[.18,.24,.29], wood=[.47,.31,.17];

  function gearHand(g,x,y,z,hand) {
    g.beam([x+.10*hand,y-.20,z+.46],[x,y-.034,z+.032],.060,sleeve,7,7);
    g.box(x,y-.061,z,.103,.112,.118,glove,7);
    g.beam([x-hand*.036,y+.01,z+.023],[x-hand*.059,y+.025,z-.074],.025,[.39,.39,.33],7,6);
    for (let i=0;i<3;i++) g.box(x+hand*.017,y-.048+i*.028,z-.058,.086,.021,.060,glove,7);
  }

  function combatPistol(g) {
    g.box(0,.016,-.128,.119,.064,.52,grip,7);
    g.box(0,.076,-.162,.109,.089,.52,gunmetal,7);
    g.box(0,.159,-.168,.079,.014,.47,[.38,.42,.45],7);
    g.box(0,-.163,.049,.092,.180,.147,grip,7);
    g.box(0,-.171,.066,.105,.025,.16,[.21,.22,.25],7);
    g.box(0,-.042,-.143,.075,.028,.168,gunmetal,7);
    g.box(0,-.019,-.215,.073,.051,.034,gunmetal,7);
    g.beam([0,.116,-.41],[0,.116,-.444],.039,brightSteel,7,12);
    g.box(0,.091,-.447,.050,.052,.012,[.053,.06,.071],7);
    g.box(0,.169,-.367,.034,.026,.044,grip,7);
    for (const side of [-1,1]) {
      g.box(side*.032,.17,.044,.020,.029,.046,grip,7);
      g.box(side*.055,.140,-.025,.008,.019,.121,[.16,.18,.21],7);
      for(let i=0;i<5;i++)g.box(side*.056,.080,.073-i*.021,.007,.060,.008,[.18,.20,.24],7);
    }
    gearHand(g,.017,-.057,.050,1);
    gearHand(g,-.064,-.079,-.015,-1);
  }

  function combatShotgun(g) {
    g.box(0,-.065,-.08,.155,.155,.31,gunmetal,7);
    g.box(0,-.089,.268,.145,.158,.37,wood,7);
    g.box(0,-.096,.455,.151,.164,.044,grip,7);
    g.box(0,-.08,-.457,.172,.120,.35,wood,7);
    for(let i=0;i<7;i++)g.box(0,-.055,-.306-i*.043,.178,.076,.010,[.32,.21,.12],7);
    g.beam([0,-.028,-.24],[0,-.028,-.78],.048,gunmetal,7,10);
    g.beam([0,.078,-.23],[0,.078,-.938],.057,[.32,.35,.37],7,12);
    g.beam([0,.078,-.901],[0,.078,-.949],.061,gunmetal,7,12);
    g.box(0,.041,-.951,.075,.075,.012,[.057,.061,.068],7);
    g.box(0,.102,-.625,.033,.032,.634,gunmetal,7);
    g.box(0,.133,-.901,.027,.020,.041,[.84,.72,.51],7);
    g.box(0,-.112,-.075,.081,.028,.147,gunmetal,7);
    g.box(0,-.101,-.146,.078,.079,.031,gunmetal,7);
    gearHand(g,.018,-.081,.113,1);
    gearHand(g,-.077,-.068,-.440,-1);
  }

  function combatAxe(g) {
    g.beam([.039,-.26,.14],[-.029,.510,-.295],.049,wood,7,8);
    g.beam([.042,-.23,.12],[.028,-.017,.00],.055,grip,7,8);
    g.box(-.025,.40,-.265,.137,.149,.117,gunmetal,7);
    const outline=[[.01,.438,-.29],[-.196,.365,-.349],[-.245,.546,-.431],[-.103,.578,-.314],[.033,.537,-.285]];
    for(const side of [-1,1]) {
      const face=outline.map(p=>[p[0],p[1],p[2]+side*.044]);
      for(let i=1;i<face.length-1;i++)g.tri(face[0],face[i],face[i+1],gunmetal,7);
    }
    outline.forEach((a,i)=>{
      const b=outline[(i+1)%outline.length];
      g.quad([a[0],a[1],a[2]-.044],[b[0],b[1],b[2]-.044],[b[0],b[1],b[2]+.044],[a[0],a[1],a[2]+.044],i===1?brightSteel:gunmetal,7);
    });
    g.beam([-.197,.373,-.355],[-.243,.546,-.425],.015,brightSteel,7,5);
    gearHand(g,.034,-.084,.038,1);
  }

  function combatFlash(g) {
    for (const axis of [0,1]) {
      const edge=axis===0?[.17,0,0]:[0,.135,0];
      const tip=[0,0,-.34],back=[0,0,.08],p=edge,q=edge.map(v=>-v);
      g.tri(p,tip,q,[1,.55,.19],7);
      g.tri(q,back,p,[1,.72,.32],7);
      g.tri(edge.map(v=>v*.43),[0,0,-.237],edge.map(v=>-v*.43),[1,1,.79],7);
    }
  }

  function combatChip(g) {
    g.tri([-.028,-.021,0],[.035,-.013,0],[.009,.063,.006],[.95,.71,.46],7);
    g.tri([0,-.025,-.030],[.005,.052,0],[0,-.020,.031],[.70,.56,.46],7);
  }

  function models(Geometry, wheel) {
    const shapes = {body,arm,leg,seatedLegs,bicycle,cyclingLeg,rowboat,catamaran,
      catamaranBlue:g=>rentalCatamaran(g,true),catamaranWhite:g=>rentalCatamaran(g,false),fishingBuoy,hotDog,orderBox,rod,line,float,ripple,
      mushroomPatch,mushroomBasket,raceSign,raceGate,raceFinish:g=>raceGate(g,true),photoStation,
      ridePod,cafeCup,cafeBun,cafeMeal,infectedDog,infectedBird,infectedWing,
      combatPistol,combatShotgun,combatAxe,combatFlash,combatChip,
      infectedVisitor:g=>streetVisitor(g,[.35,.27,.42],true),
      guardBody:g=>body(g,true),guardArm:g=>arm(g,true)};
    visitorStyles.forEach((style, i) => {
      shapes['visitor' + i] = g => streetVisitor(g, style);
      shapes['visitorArm' + i] = g => armColored(g, style.coat, style.trim, style.skin);
    });
    for (const [name,colors] of Object.entries(carColors)) {
      shapes[name] = g => car(g,colors);
      shapes[name+'Parked'] = g => parkedCar(g,colors,wheel);
    }
    return Object.fromEntries(Object.entries(shapes)
      .map(([name, shape]) => {
        const mesh = new Geometry();
        shape(mesh);
        return [name, { data: new Float32Array(mesh.data), n: mesh.data.length / 10, center: [0, 1, 0], radius: 3 }];
      }));
  }

  const api = { models, rodTip, entries, staticBlocked, buildShore, buildLights, buildHorizon: OppositeBank.build, buildParking };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ParkOutingMeshes = api;
})(typeof window !== 'undefined' ? window : globalThis);
;
// === park-island.js ===
// Trail centerlines follow the archived OSM ways named in docs/references/island-trails.md.
// Local furniture, surface widths and vegetation use the recorded panorama viewpoints.
(function (root) {
'use strict';

const EAST = 1, FOREST = 2, WEST = 3, VERGE = 4, COBBLE = 5, ASPHALT_EDGE = 6, TILE_EDGE = 7;
const eastTrail = [[270.60,-100.80],[275.59,-86.96],[286.82,-32.71],[281.95,82.06],[277.57,172.56],
  [265.19,353.33],[243.21,451.28],[198.56,541.21],[196.74,544.55],[194.39,546.44],
  [189.42,547.75],[174.35,548.05],[142.83,548.17],[135.39,548.32]];
const westTrail = [[-263.87,-294.48],[-361.17,-256.75],[-369.11,-251.38],[-374.57,-244.64],
  [-374.02,-235.54],[-338.67,-206.73],[-309.48,-183.79],[-282.43,-163.90],[-256.43,-143.03],
  [-240.45,-123.58],[-218.78,-71.69],[-194.85,-20.77],[-162.53,20.65],[-126.09,57.85],
  [-108.23,77.61],[-91.65,98.72],[-60,148.75],[-52.45,174.31],[-49.40,197.50],
  [-47.36,204.79],[-36.52,206.04],[55.83,196.14],[116.51,189.64]];
const forestTrail = [[82.12,-81.27],[83.81,-72.55],[94.61,18.24],[116.51,189.64],
  [120.72,299.76],[128.69,438.42],[130.51,505.50],[123.49,514.29],[103.85,520.92],[92.39,517.07],
  [82.47,511.30],[74.58,499.29],[54.10,471.90],[51.03,467.79],[41.53,457.62],[18.88,445.98],
  [7.15,440.18],[-12.09,429.35],[-26.85,420.97],[-49.87,406.50],[-58.35,397.40],
  [-60.36,384.52],[-56.17,375.67],[-45.44,361.45],[-44.97,350.56],[-45.23,329.23]];
const kurenApproach = [[42.78,381.78],[11.92,409.94],[8.12,412.76],[2.33,409.00],[-12.09,429.35]];
const routes = [
  { points: eastTrail, width: 2.42, material: EAST, trim: 4.1, oldSurfaces: [2,11] },
  { points: westTrail, width: 4, material: WEST, trim: 3.7, oldSurfaces: [3] },
  { points: forestTrail, width: 5.8, material: FOREST },
  { points: kurenApproach, width: 3.2, material: COBBLE }
];

const tours = Object.freeze({
  'east-bank': [285.87,-15.60,5.65],
  erik: [-117.62,67.15,5.55],
  forest: [116.04,189.0,6.09],
  south: [168.05,548.07,4.71],
  kuren: [7.49,406.89,.414]
});

function distanceToSegment(x, z, [ax,az], [bx,bz]) {
  const dx = bx - ax, dz = bz - az;
  const t = Math.max(0, Math.min(1, ((x - ax)*dx + (z - az)*dz) / (dx*dx + dz*dz)));
  return Math.hypot(x - ax - t*dx, z - az - t*dz);
}

function cellAt(cats, park, x, z) {
  const col = Math.floor((x - park.x0) / park.mpp);
  const row = Math.floor((z - park.z0) / park.mpp);
  return col >= 0 && col < park.w && row >= 0 && row < park.h ? cats[row*park.w + col] & 31 : 4;
}

function trailBounds(park, a, b, radius) {
  return {
    minCol: Math.max(0, Math.floor((Math.min(a[0], b[0]) - radius - park.x0) / park.mpp)),
    maxCol: Math.min(park.w - 1, Math.floor((Math.max(a[0], b[0]) + radius - park.x0) / park.mpp)),
    minRow: Math.max(0, Math.floor((Math.min(a[1], b[1]) - radius - park.z0) / park.mpp)),
    maxRow: Math.min(park.h - 1, Math.floor((Math.max(a[1], b[1]) + radius - park.z0) / park.mpp))
  };
}

function paved(cat) { return cat === 2 || cat === 3 || cat === 9 || cat === 11; }
function verge(cat) { return cat === 1 || cat === 8; }
function encodeDistance(meters) { return Math.max(1, Math.min(255, Math.round((1 + meters) * 127.5))); }

function pavementMap(cats, park) {
  const pw = park.w, ph = park.h, len = cats.length;
  const pixels = new Uint8Array(len);
  let left = pw, right = -1, top = ph, bottom = -1;
  for (let row = 0, index = 0; row < ph; row++) {
    for (let col = 0; col < pw; col++, index++) {
      const value = cats[index], cat = value & 31;
      pixels[index] = cat;
      if (!(value & 64)) continue;
      if (cat === 1 || cat === 2 || cat === 3 || cat === 8 || cat === 9 || cat === 11) {
        if (col < left) left = col;
        if (col > right) right = col;
        if (row < top) top = row;
        bottom = row;
      }
    }
  }
  if (right < 0) return {pixels,data:new Uint8Array(1),w:1,h:1,x0:park.x0,z0:park.z0};
  const w = right-left+1, h = bottom-top+1;
  const data = new Uint8Array(w*h);

  // The centerlines define the continuous edge. The category map still drives collisions.
  for (const {points,width,material,trim,oldSurfaces} of routes) {
    const half = width/2, range = trim ?? half+1;
    for (let i = 1; i < points.length; i++) {
      const a = points[i-1], b = points[i];
      const {minCol,maxCol,minRow,maxRow} = trailBounds(park,a,b,range);
      for (let row = Math.max(top,minRow); row <= Math.min(bottom,maxRow); row++) {
        const z = park.z0+(row+.5)*park.mpp;
        for (let col = Math.max(left,minCol); col <= Math.min(right,maxCol); col++) {
          const index = row*park.w+col, cat = pixels[index] & 31;
          if (!(cats[index] & 64) || !(verge(cat) || paved(cat))) continue;
          const x = park.x0+(col+.5)*park.mpp;
          const distance = distanceToSegment(x,z,a,b), field = (row-top)*w+col-left;
          if (distance <= half+1) {
            const value = encodeDistance(half-distance);
            if (value <= data[field]) continue;
            data[field] = value;
            pixels[index] = cat | material << 5;
          } else if (oldSurfaces?.includes(cat) && distance <= range && !(pixels[index] >> 5)) {
            pixels[index] = cat | VERGE << 5;
          }
        }
      }
    }
  }

  // Cache the ordinary verge transition once. Paved junctions have no curb across their mouth.
  const inside = encodeDistance(park.mpp/2), outside = encodeDistance(-park.mpp/2);
  for (let row = Math.max(1,top); row <= Math.min(park.h-2,bottom); row++) {
    for (let col = Math.max(1,left); col <= Math.min(park.w-2,right); col++) {
      const index = row*park.w+col, field = (row-top)*w+col-left;
      const cat = pixels[index] & 31;
      if (!(cats[index] & 64) || pixels[index] >> 5 || !(paved(cat) || verge(cat))) continue;
      const a = pixels[index-1] & 31, b = pixels[index+1] & 31;
      const c = pixels[index-park.w] & 31, d = pixels[index+park.w] & 31;
      if (paved(cat)) {
        const edge = verge(a) || verge(b) || verge(c) || verge(d);
        data[field] = edge ? inside : 255;
        if (edge) pixels[index] |= (cat===3 || cat===9 ? ASPHALT_EDGE : TILE_EDGE) << 5;
      } else {
        const adjacent = paved(a) ? a : paved(b) ? b : paved(c) ? c : paved(d) ? d : 0;
        if (!adjacent) continue;
        data[field] = outside;
        pixels[index] |= (adjacent===3 || adjacent===9 ? ASPHALT_EDGE : TILE_EDGE) << 5;
      }
    }
  }
  return {pixels,data,w,h,x0:park.x0+left*park.mpp,z0:park.z0+top*park.mpp};
}

function frame(x, z, heading) {
  const dx = Math.sin(heading), dz = -Math.cos(heading);
  return {
    at: (u,y,v) => [x - dz*u + dx*v,y,z + dx*u + dz*v],
    across: (a,b) => (a - x)*(-dz) + (b - z)*dx,
    along: (a,b) => (a - x)*dx + (b - z)*dz
  };
}

function onSegment(a, b, t, side = 0) {
  const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
  return [a[0] + t*dx - side*dz/length,a[1] + t*dz + side*dx/length];
}

const planters = [[113.84,185.66],[115.82,185.39],[117.80,185.12]];
const planterBaseRadius = .49;
const eastPoles = [[283.81,-53.4],[289.04,-28.3],[288.18,2.6],[286.73,36.6],[285.4,69.5]];
const westFence = [[-150.8,22.95],[-119.05,56.67],[-92.3,92.45]];
const westPoles = [[-136.27,52.03],[-117.25,72.4]];
const cabinetAt = [164.22,550.68];
const tipPoles = [[160.55,551.40],[159.94,552.60]];
const benches = [[110.72,158.32,.11],[117.95,139.85,3.03]];
const benchPosts = [-.65,.65], benchFeet = [-.21,.20];
const gateAt = [8.48,404.64];
const gateFrame = frame(...gateAt,.414);
const planetFence = [[43.27,11.29],[41.35,16.37]];
const binAt = [-124.25,64.3];
const forestBinAt = [120.86,174.12];

const fieldGrass = [[.36,.45,.19],[.44,.50,.25],[.48,.49,.24],[.31,.40,.16]];
const reedColors = [[.56,.45,.28],[.63,.54,.35],[.71,.61,.40],[.42,.43,.25]];
const leafColors = [[.20,.31,.13],[.29,.39,.16],[.34,.42,.19],[.16,.26,.11]];
const concrete = [.59,.58,.54], chalk = [.92,.91,.84], iron = [.105,.115,.113];

function noise(n) {
  const q = Math.sin(n*91.71 + 14.35)*43758.5453123;
  return q - Math.floor(q);
}

function ring(g, x, z, low, high, r0, r1, color, mat, sides = 12) {
  for (let i = 0; i < sides; i++) {
    const a = i*Math.PI*2/sides, b = (i + 1)*Math.PI*2/sides;
    const at = (q, y, r) => [x + Math.cos(q)*r,y,z + Math.sin(q)*r];
    g.quad(at(b,low,r0),at(a,low,r0),at(a,high,r1),at(b,high,r1),color,mat);
    g.tri([x,high,z],at(b,high,r1),at(a,high,r1),color,mat);
  }
}

function foliageBall(g, x, y, z, r, height, seed) {
  const at = (row, i) => {
    const q = i*Math.PI/4, t = row*Math.PI/4 - Math.PI/2;
    const ruffle = .78 + .42*noise(seed + row*8 + i%8);
    return [x + r*ruffle*Math.cos(q)*Math.cos(t),y + height*Math.sin(t),
      z + r*ruffle*Math.sin(q)*Math.cos(t)];
  };
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 8; i++) {
      g.quad(at(row,i+1),at(row,i),at(row+1,i),at(row+1,i+1),
        leafColors[Math.floor(noise(seed - i - row*3)*4)],16);
    }
  }
}

function shrub(g, x, z, base, height, radius, seed) {
  for (let i = 0; i < 21; i++) {
    const t = i/21, angle = i*2.4 + seed, width = radius*(.97 - .78*t);
    const reach = width*(.36 + .46*noise(seed + i)), rise = .13 + .63*t;
    foliageBall(g,x + Math.cos(angle)*reach + radius*.23*t,base + height*rise,
      z + Math.sin(angle)*reach,width*.66,height*(.19 - t*.07),seed + i*79);
  }
  foliageBall(g,x+radius*.22,base+height*.88,z,radius*.20,height*.11,seed+56);
}

function planter(g, x, z) {
  ring(g,x,z,0,.12,planterBaseRadius,.53,[.86,.85,.80],1,18);
  ring(g,x,z,.12,.56,.51,.58,[.66,.65,.60],1,18);
  ring(g,x,z,.56,.65,.60,.60,chalk,1,18);
  ring(g,x,z,.65,.656,.51,.51,[.23,.20,.13],1,18);
  shrub(g,x,z,.65,.76 + .39*noise(x),.58,Math.round(x));
}

function pole(g, x, z, reach, height = 5.65) {
  ring(g,x,z,0,.86,.145,.139,chalk,1,8);
  ring(g,x,z,.86,height,.137,.087,concrete,1,8);
  if (!reach) return;
  const head = [x + reach*.85,height + .56,z];
  g.beam([x,height - .06,z],[x + reach*.30,height + .46,z],.036,iron,2,6);
  g.beam([x + reach*.30,height + .46,z],head,.036,iron,2,6);
  g.box(head[0],head[1] - .09,z,.42,.115,.23,[.27,.28,.25],2);
  g.box(head[0],head[1] - .10,z,.29,.025,.15,[.78,.77,.67],10);
}

function wire(g, a, b, height) {
  for (const shift of [-.17,.17]) {
    const at = t => [a[0] + (b[0] - a[0])*t + shift,height - 3.2*t*(1 - t),a[1] + (b[1] - a[1])*t];
    for (let i = 0; i < 12; i++) g.beam(at(i/12),at((i + 1)/12),.014,[.10,.10,.093],2,4);
  }
}

function reeds(g, x, z, seed, count, shore) {
  const colors = shore ? reedColors : fieldGrass;
  for (let i = 0; i < count; i++) {
    const n = seed*79 + i, angle = noise(n + 35)*Math.PI*2;
    const a = x + (noise(n + 2) - .5)*1.5, b = z + (noise(n + 5) - .5)*1.7;
    const height = shore ? .68 + .64*noise(n) : .16 + .35*noise(n);
    const spread = shore ? .14 : .09, width = shore ? .029 : .041;
    const ux = Math.cos(angle), uz = Math.sin(angle);
    const color = colors[i%4];
    g.tri([a - ux*width,0,b - uz*width],[a + ux*width,0,b + uz*width],
      [a + uz*spread,height,b - ux*spread],color,16);
    g.tri([a,.008,b],[a - uz*width,.01,b + ux*width],
      [a - ux*spread,height*.86,b - uz*spread],color,16);
    if (shore && i%5 === 0)
      g.beam([a + uz*spread,height - .085,b - ux*spread],[a + uz*spread,height + .032,b - ux*spread],.023,
        [.40,.30,.19],5,4);
    if (!shore && i%13 === 0) {
      const y = height*.83, petal = i%2 ? [.84,.82,.66] : [.71,.60,.23];
      const a0 = [a - ux*spread,y,b - uz*spread];
      g.tri(a0,[a0[0] - .05,y + .025,a0[2] + .027],[a0[0] + .05,y + .032,a0[2] + .027],petal,16);
      g.tri(a0,[a0[0] + .023,y + .05,a0[2] - .039],[a0[0] - .023,y + .044,a0[2] - .026],petal,16);
    }
  }
}

function fencePanel(g, a, b, index) {
  const heading = Math.atan2(b[0] - a[0],a[1] - b[1]), at = frame(...a,heading).at;
  const len = Math.hypot(b[0] - a[0],b[1] - a[1]), height = 1.44;
  g.beam(at(0,0,0),at(.10,height + .04,0),.078,[.37,.31,.24],12,4);
  for (const y of [.30,1.03]) g.beam(at(0,y,0),at(0,y,len),.045,[.39,.32,.24],12,4);
  const count = Math.round(len/.158);
  for (let i = 0; i < count; i++) {
    const n = index*17 + i, s = (i + .5)*len/count, top = height + (noise(n) - .5)*.17;
    const tilt = (noise(n + 17) - .3)*.14;
    const color = [.43,.37,.29].map(v => v*(.77 + .32*noise(n + 21)));
    g.quad(at(-.035,.05,s - .073),at(-.035,.05,s + .073),
      at(tilt,top,s + .073),at(tilt,top,s - .073),color,5);
    g.quad(at(.018,.05,s + .073),at(.018,.05,s - .073),
      at(tilt + .053,top,s - .073),at(tilt + .053,top,s + .073),color,5);
    g.quad(at(tilt,top,s - .073),at(tilt,top,s + .073),
      at(tilt + .053,top,s + .073),at(tilt + .053,top,s - .073),color,12);
  }
}

function speedHump(g, x, z) {
  const at = frame(x,z,5.55).at, profile = [[-.28,.005],[-.14,.061],[.14,.061],[.28,.005]];
  for (let i = 0; i < 10; i++) {
    const u = -2.25 + i*.45, color = i%2 ? [.23,.22,.19] : [.72,.57,.18];
    for (let j = 1; j < profile.length; j++) {
      const a = profile[j - 1], b = profile[j];
      g.quad(at(u,a[1],a[0]),at(u + .45,a[1],a[0]),at(u + .45,b[1],b[0]),at(u,b[1],b[0]),color,2);
    }
  }
}

function bin(g, x, z) {
  const green = [.21,.34,.20], lip = [.26,.41,.25];
  ring(g,x,z,0,.1,.205,.205,iron,2,4);
  ring(g,x,z,.1,.62,.205,.315,green,2,4);
  ring(g,x,z,.62,.66,.322,.322,lip,2,4);
  ring(g,x,z,.66,.664,.252,.252,[.105,.15,.095],2,4);
}

function bench(g, x, z, heading) {
  const at = frame(x,z,heading).at, wood = [.30,.24,.18];
  const [front,back] = benchFeet;
  for (const u of benchPosts) {
    g.beam(at(u,0,front),at(u,.48,front),.037,iron,2,4);
    g.beam(at(u,0,back),at(u,.95,.26),.037,iron,2,4);
    g.beam(at(u,.43,-.24),at(u,.43,.24),.032,iron,2,4);
  }
  for (const v of [-.21,-.08,.05,.18]) g.beam(at(-.92,.48,v),at(.92,.48,v),.055,wood,12,4);
  for (const y of [.68,.8,.92]) g.beam(at(-.92,y,.24),at(.92,y,.24),.052,wood,12,4);
}

function forestContactFootprints() {
  const planterShadow = planterBaseRadius + .26;
  const footprints = planters.map(([x,z]) => [x,z,planterShadow,planterShadow,0,.34]);
  footprints.push([...forestBinAt,.38,.38,0,.30]);
  for (const [x,z,heading] of benches) {
    const at = frame(x,z,heading).at;
    footprints.push([x,z,1.03,.38,heading,.20]);
    for (const u of benchPosts) for (const v of benchFeet) {
      const [footX,,footZ] = at(u,0,v);
      footprints.push([footX,footZ,.16,.16,heading,.36]);
    }
  }
  return footprints;
}

function utility(g, x, z) {
  g.box(x,.025,z,.68,.12,.47,[.54,.54,.50],1);
  g.box(x,.145,z,.61,1.20,.39,[.79,.79,.73],2);
  g.box(x,1.35,z,.69,.055,.45,[.87,.86,.80],2);
  g.box(x,.24,z+.199,.53,1.02,.012,[.75,.75,.71],2);
  g.box(x+.19,.79,z+.212,.035,.078,.022,iron,2);
  for (const dx of [-.19,.19]) g.box(x+dx,.39,z-.203,.12,.024,.013,concrete,2);
}

function bracedPole(g, a, b) {
  const height = 6.75;
  pole(g,...a,0,height);
  g.beam([b[0],0,b[1]],[a[0],height - .22,a[1]],.108,concrete,1,6);
  g.beam([b[0],0,b[1]],[(8*b[0]+a[0])/9,.73,(8*b[1]+a[1])/9],.111,chalk,1,6);
  g.beam([a[0]-.55,height-.28,a[1]],[a[0]+.52,height-.28,a[1]],.047,iron,2,4);
}

function gate(g) {
  const at = gateFrame.at;
  for (const u of [-1.11,1.11]) {
    const [x,,z] = at(u,0,0);
    ring(g,x,z,0,.16,.33,.33,[.87,.84,.77],1);
    ring(g,x,z,.16,2.20,.259,.235,chalk,1,16);
    ring(g,x,z,2.20,2.29,.30,.30,[.84,.82,.74],1);
  }
  const roof = [.35,.22,.16], shingle = [.45,.29,.19];
  const roofPoint = (u,v,t) => at(u*(1.70 - 1.02*t),2.28 + .71*t,v*(1.02 - .99*t));
  for (const v of [-1,1]) {
    for (let row = 0; row < 7; row++) {
      const t = row/7, b = (row + 1)/7;
      for (let i = 0; i < 13; i++) {
        const u = -1 + 2*i/13, u1 = -1 + 2*(i + 1)/13;
        const c = shingle.map(val => val*(.77 + .34*noise(i + row*17 + v)));
        g.quad(roofPoint(u,v,t),roofPoint(u1,v,t),roofPoint(u1,v,b),roofPoint(u,v,b),c,14);
        g.beam(roofPoint(u,v,t),roofPoint(u1,v,t),.012,roof,14,4);
      }
    }
    g.quad(roofPoint(v,-1,0),roofPoint(v,1,0),roofPoint(v,1,1),roofPoint(v,-1,1),roof,14);
  }
  g.beam(at(-.72,3.00,0),at(.72,3.00,0),.039,shingle,14,6);
  for (const u of [-.84,.84]) g.beam(at(u,.08,-.015),at(u,2.19,-.015),.031,iron,2,4);
  for (const y of [.1,.68,1.56,2.15]) g.beam(at(-.83,y,-.015),at(.83,y,-.015),.031,iron,2,4);
  for (let i = 0; i < 7; i++) {
    const u = (i - 3)*.233;
    g.beam(at(u,.14,-.005),at(u,2.16,-.005),.012,iron,2,4);
    for (const y of [.43,1.15,1.87]) {
      const curl = k => at(u + .09*Math.sin(k)*Math.abs(k)/Math.PI,y + k*.069,-.046);
      for (let j = 0; j < 14; j++) g.beam(curl(-Math.PI + j*Math.PI/7),curl(-Math.PI + (j + 1)*Math.PI/7),.012,iron,2,4);
    }
  }
  for (const side of [-1,1]) {
    const [x,,z] = at(side*2.30,0,.26);
    shrub(g,x,z,0,2.9 + side*.13,.62,Math.round(90 + side));
    for (let i = 0; i < 6; i++) {
      const [bx,,bz] = at(side*(1.47 + i*.39),0,.41);
      ring(g,bx,bz,.10,.37,.093,.062,chalk,1,8);
      ring(g,bx,bz,.37,.79,.066,.095,chalk,1,8);
    }
    g.beam(at(side*1.38,.84,.41),at(side*3.59,.84,.41),.085,chalk,1,4);
    g.beam(at(side*1.38,.10,.41),at(side*3.59,.10,.41),.10,chalk,1,4);
  }
  const [px,,pz] = at(3.48,0,.38);
  for (let row = 0; row < 5; row++) g.box(px,row*.16,pz,.52 - .022*(row%2),.152,.47,
    [.52,.46,.38].map(v => v*(.93 + noise(row)*.13)),1);
  g.beam([px,.8,pz],[px,1.35,pz],.037,iron,2,6);
  for (let i = 0; i < 6; i++) {
    const a = i*Math.PI/6, b = (i + 1)*Math.PI/6;
    ring(g,px,pz,1.35 + .16*(1 - Math.cos(a)),1.35 + .16*(1 - Math.cos(b)),
      .16*Math.sin(a),.16*Math.sin(b),chalk,10);
  }
  const bricks = [[.56,.43,.36],[.63,.53,.44],[.53,.51,.48],[.49,.39,.34],[.65,.61,.53]];
  for (let row = 0; row < 14; row++) {
    for (let col = 0; col < 17; col++) {
      const u = -2.3 + (col + .5*(row%2))*.268, v = -2.35 + row*.177;
      const color = bricks[Math.floor(noise(row*29 + col)*bricks.length)];
      g.quad(at(u,.016,v),at(u,.016,v+.168),at(u+.259,.016,v+.168),at(u+.259,.016,v),color,1);
    }
  }
}

function timberGrid(g, a, b) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]), heading = Math.atan2(b[0] - a[0], a[1] - b[1]);
  const at = frame(...a,heading).at, wood = [.48,.36,.24], top = 1.49;
  const bays = 4, step = length/bays;
  for (let i = 0; i <= bays; i++) g.beam(at(0,0,i*step),at(0,top + .05,i*step),.086,wood,12,4);
  for (const y of [.08,top]) g.beam(at(0,y,0),at(0,y,length),.085,wood,12,4);
  for (let i = 0; i < 23; i++) {
    const v = (i + .5)*length/23;
    g.beam(at(.01,.07,v),at(.01,top,v),.012,iron,2,4);
  }
  for (let i = 1; i < 7; i++) g.beam(at(.012,i*.215,0),at(.012,i*.215,length),.012,iron,2,4);
}

const builders = {
  planter,pole,wire,reeds,fencePanel,speedHump,bin,bench,utility,bracedPole,gate,timberGrid
};

function entries(park, cats) {
  const sectors = new Map();
  function add(x, z, kind, ...args) {
    const col = Math.floor(x/48), row = Math.floor(z/48), id = 'island:' + col + ':' + row;
    if (!sectors.has(id)) sectors.set(id,{id,kind:'islandDetail',cx:(col + .5)*48,cz:(row + .5)*48,parts:[]});
    sectors.get(id).parts.push([kind,...args]);
  }
  function place(kind, [x,z], ...args) { add(x,z,kind,x,z,...args); }
  planters.forEach(at => place('planter',at));
  benches.forEach(at => place('bench',at.slice(0,2),at[2]));
  place('bin',forestBinAt);
  place('bin',binAt);
  eastPoles.forEach(at => place('pole',at,-1));
  westPoles.forEach(at => place('pole',at,1));
  for (let i = 1; i < eastPoles.length; i++) add(...eastPoles[i - 1],'wire',eastPoles[i - 1],eastPoles[i],5.36);
  add(...westPoles[0],'wire',westPoles[0],westPoles[1],5.36);
  place('speedHump',[-122.3,61.35]);
  for (let i = 1; i < westFence.length; i++) {
    const a = westFence[i - 1], b = westFence[i], n = Math.ceil(Math.hypot(b[0] - a[0],b[1] - a[1])/2.55);
    for (let j = 0; j < n; j++) {
      const start = onSegment(a,b,j/n), end = onSegment(a,b,(j + 1)/n);
      add(...start,'fencePanel',start,end,i*100 + j);
    }
  }
  place('utility',cabinetAt);
  add(...tipPoles[0],'bracedPole',...tipPoles);
  add(...gateAt,'gate');
  add(...planetFence[0],'timberGrid',...planetFence);

  // Anchor reeds to the mapped bank rather than scattering dry grass in open water.
  for (let z = -72; z <= 79; z += 1.6) {
    let shore = 294;
    while (shore < 336 && cellAt(cats,park,shore,z) !== 4) shore += .4;
    if (shore >= 336) continue;
    for (const offset of [1.0,2.35]) {
      const rz = z + noise(z + offset)*.86, x = shore - offset;
      if (cellAt(cats,park,x,rz) !== 4) place('reeds',[x,rz],Math.round((z + 74)*5 + offset),18,true);
    }
  }
  const grassyEdges = [[eastTrail[2],eastTrail[3]],[eastTrail[4],eastTrail[5]],
    [eastTrail[9],eastTrail[12]],[westTrail[13],westTrail[14]]];
  grassyEdges.forEach(([a,b], index) => {
    const count = Math.ceil(Math.hypot(b[0] - a[0],b[1] - a[1])/2.25);
    for (let i = 0; i < count; i++) {
      for (const side of [-1,1]) {
        const seed = index*200 + i*2 + side, edge = index === 3 ? 3.4 : 2.07;
        const pos = onSegment(a,b,(i + noise(seed))/count,side*(edge + 1.07*noise(seed + 17)));
        const cat = cellAt(cats,park,...pos);
        if (cat === 1 || cat === 8) place('reeds',pos,seed,14,false);
      }
    }
  });
  return [...sectors.values()];
}

function build(g, entry) {
  for (const [kind,...args] of entry.parts) builders[kind](g,...args);
}

const obstacles = [
  ...planters.map(at => [...at,.58]),...eastPoles.map(at => [...at,.14]),...westPoles.map(at => [...at,.14]),
  ...tipPoles.map(at => [...at,.12]),[...binAt,.31],[...forestBinAt,.31],[...cabinetAt,.39]
];

function solid(x, z, radius) {
  if (obstacles.some(([a,b,r]) => Math.hypot(a - x,b - z) < r + radius)) return true;
  if (Math.abs(x - gateAt[0]) < 5 && Math.abs(z - gateAt[1]) < 4 &&
      Math.abs(gateFrame.across(x,z)) < 3.64 + radius &&
      Math.abs(gateFrame.along(x,z) - .14) < .26 + radius) return true;
  return distanceToSegment(x,z,...planetFence) < .09 + radius ||
    Math.abs(x + 122) < 40 && Math.abs(z - 60) < 40 &&
      westFence.slice(1).some((b,i) => distanceToSegment(x,z,westFence[i],b) < .09 + radius) ||
    benches.some(([a,b,h]) => {
      const f = frame(a,b,h);
      return Math.abs(f.across(x,z)) < .93 + radius && Math.abs(f.along(x,z)) < .23 + radius;
    });
}

function replacesFence(x, z) {
  return Math.abs(x + 122) < 39 && Math.abs(z - 60) < 39 &&
    westFence.slice(1).some((b,i) => distanceToSegment(x,z,westFence[i],b) < .84);
}

function replacesLamp(x, z) {
  return westPoles.some(([a,b]) => Math.hypot(a - x,b - z) < .6);
}

function clearsTree(x, z) {
  return Math.hypot(x - gateAt[0],z - gateAt[1]) < 2.35;
}

const api = {routes,tours,pavementMap,forestContactFootprints,entries,build,solid,replacesFence,replacesLamp,clearsTree};
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.ParkIsland = api;
})(typeof window !== 'undefined' ? window : globalThis);
;
// === park-shore-roof.js ===
// Roof and paved forecourt of Tramvaynaya 2A/20 from the east-bank aerial image.
(function (root) {
  'use strict';

  const buildingIndex = 10;
  const ridge = [[211.3, -226.05], [216.45, -211.15]];
  const forecourt = [[204.6,-242.0],[214.5,-245.9],[220.9,-231.5],[213.8,-229.5],[210.5,-234.4]];
  const colors = { slate:[.37,.405,.412], blueGray:[.46,.52,.55], north:[.48,.51,.52],
    trim:[.39,.42,.43], seam:[.35,.40,.41] };

  function inForecourt(x, z) {
    if (x < 204 || x > 222 || z < -247 || z > -229) return false;
    let inside = false;
    for (let i = 0, j = forecourt.length - 1; i < forecourt.length; j = i++) {
      const [ax, az] = forecourt[i], [bx, bz] = forecourt[j];
      if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) inside = !inside;
    }
    return inside;
  }

  function applyGround(cats, park) {
    const left = Math.max(0, Math.floor((204 - park.x0) / park.mpp));
    const right = Math.min(park.w, Math.ceil((222 - park.x0) / park.mpp));
    const north = Math.max(0, Math.floor((-247 - park.z0) / park.mpp));
    const south = Math.min(park.h, Math.ceil((-229 - park.z0) / park.mpp));
    for (let row = north; row < south; row++) {
      for (let col = left; col < right; col++) {
        const i = row * park.w + col;
        const x = park.x0 + (col + .5) * park.mpp, z = park.z0 + (row + .5) * park.mpp;
        if (inForecourt(x, z) && ![4, 5, 12, 13].includes(cats[i] & 31)) cats[i] = (cats[i] & 96) | 3;
      }
    }
  }

  function build(g, entry) {
    const { pts, h, cx, cz } = entry;
    const eaves = pts.map(([x,z]) => [x + (x - cx) * .016, h + .025, z + (z - cz) * .016]);
    const [a,b,c,d,e] = eaves;
    const [north,south] = ridge.map(([x,z]) => [x,h + 1.95,z]);
    g.tri(a,b,north,colors.north,22);
    g.quad(b,c,south,north,colors.slate,22);
    g.tri(c,d,south,colors.slate,22);
    g.tri(d,e,south,colors.blueGray,22);
    g.quad(e,a,north,south,colors.blueGray,22);
    for (let i = 0; i < eaves.length; i++) {
      const end = eaves[(i + 1) % eaves.length], start = eaves[i];
      g.quad(start,[start[0],h-.16,start[2]],[end[0],h-.16,end[2]],end,colors.trim,2);
    }
    g.beam(north,south,.044,colors.seam,2,4);
  }

  const api = { buildingIndex, build, inForecourt, applyGround };
  if (typeof module !== 'undefined' && module.exports) module.exports=api;
  else root.ParkShoreRoof=api;
})(typeof window !== 'undefined' ? window : globalThis);
;
// === park-administration.js ===
// South facade and path of the park administration building at Tramvaynaya 2A/12.
(function (root) {
  'use strict';

  const Khutorok = typeof module !== 'undefined' && module.exports ? require('./park-khutorok.js') : root.ParkKhutorok;
  const entrance = { x:-67.86, z:-234.42, heading:-.0821 };
  const tour = [-67.23,-226.73,-.0821];
  const shrubs = [[-1.88,1.53,.59],[1.92,1.67,.56],[-1.65,3.57,.67],[1.82,3.83,.72],[-1.92,5.67,.72],[1.80,6.08,.68]];
  const C = {
    plaster:[.67,.55,.31], wood:[.29,.17,.13], trim:[.31,.22,.20], gutter:[.20,.16,.16],
    roof:[.36,.255,.245], roofShade:[.31,.21,.205], stone:[.60,.59,.51], brick:[.46,.26,.19],
    white:[.73,.73,.67], window:[.19,.23,.23], leaf:[.19,.30,.14], fan:[.25,.27,.26]
  };

  function sitePoint(x,z) {
    const dx=x-entrance.x,dz=z-entrance.z,c=Math.cos(entrance.heading),s=Math.sin(entrance.heading);
    return [dx*c+dz*s,-dx*s+dz*c];
  }

  function clearsTree(x,z) {
    if (x < -72 || x > -63 || z < -235 || z > -224) return false;
    const [u,v]=sitePoint(x,z);
    return Math.abs(u)<2.8 && v>-.27 && v<8.9;
  }

  function applyGround(cats,park) {
    const left=Math.max(0,Math.floor((-77-park.x0)/park.mpp));
    const right=Math.min(park.w,Math.ceil((-58-park.x0)/park.mpp));
    const north=Math.max(0,Math.floor((-235-park.z0)/park.mpp));
    const south=Math.min(park.h,Math.ceil((-224-park.z0)/park.mpp));
    for(let row=north;row<south;row++) {
      for(let col=left;col<right;col++) {
        const x=park.x0+(col+.5)*park.mpp,z=park.z0+(row+.5)*park.mpp;
        const [u,v]=sitePoint(x,z),index=row*park.w+col,current=cats[index];
        const category=current&31;
        if (category===4 || category===5 || category===12 || category===13 || v<0 || v>8.8) continue;
        if (Math.abs(u)<1.0) cats[index]=(current&96)|11;
        else if (shrubs.some(([a,b,r])=>Math.hypot(u-a,v-b)<r*.70)) cats[index]=(current&96)|13;
        else if ((category===2 || category===11) && Math.abs(u)<7.1 && v<6.6) cats[index]=(current&96)|1;
      }
    }
  }

  function build(g,entry) {
    const [a,b,c,d]=entry.pts;
    const w=Math.hypot(c[0]-d[0],c[1]-d[1]),depth=Math.hypot(a[0]-d[0],a[1]-d[1]);
    const t=Khutorok.frame(g,entrance.x,entrance.z,entrance.heading);
    const half=w/2, eave=half+.42, h=3.08;
    t.box(0,.09,-depth/2,w,h-.09,depth,C.plaster,1);
    t.box(0,.02,-depth/2,w+.08,.26,depth+.08,C.brick,14);
    t.box(0,h-.21,-depth/2,w+.14,.19,depth+.16,C.wood,12);

    const leftFront=[-eave,h,.43],rightFront=[eave,h,.43],rightBack=[eave,h,-depth-.43],leftBack=[-eave,h,-depth-.43];
    const leftRidge=[-3.12,h+3.30,-depth/2],rightRidge=[3.12,h+3.30,-depth/2];
    t.quad(leftFront,rightFront,rightRidge,leftRidge,C.roof,21);
    t.tri(rightFront,rightBack,rightRidge,C.roofShade,21);
    t.quad(rightBack,leftBack,leftRidge,rightRidge,C.roofShade,21);
    t.tri(leftBack,leftFront,leftRidge,C.roof,21);
    const corners=[leftFront,rightFront,rightBack,leftBack];
    for(let i=0;i<corners.length;i++)t.beam(corners[i],corners[(i+1)%corners.length],.052,C.gutter,2,5);
    t.beam(leftRidge,rightRidge,.053,C.trim,2,5);

    for (const offset of [-7.19,-5.97,-4.58,-3.16,-1.32,.92,3.71,6.96]) {
      t.box(offset,.24,.068,.151,2.75,.14,C.wood,12);
    }
    t.box(0,.25,.102,.91,2.12,.07,C.white,7);
    t.quad([-.354,.88,.144],[.345,.88,.144],[.345,2.20,.144],[-.354,2.20,.144],C.window,3);
    t.beam([.280,1.23,.171],[.280,1.44,.171],.017,C.white,2,5);
    t.box(.70,.24,.134,.42,2.22,.13,C.wood,12);
    t.box(0,.055,.52,2.24,.155,.91,C.stone,1);
    t.box(0,.208,.33,1.99,.144,.55,C.brick,14);
    for(const [x,y,w] of [[2.56,1.08,1.6],[5.74,1.10,1.69]]) {
      t.box(x,y,.075,w+.14,1.29,.137,C.wood,12);
      t.quad([x-w/2,y+.08,.154],[x+w/2,y+.08,.154],[x+w/2,y+1.21,.154],[x-w/2,y+1.21,.154],C.window,3);
      for (let i=-4;i<=4;i++) t.beam([x+i*w/10,y+.07,.184],[x+i*w/10,y+1.21,.184],.014,C.white,2,4);
      t.beam([x-w/2,y+.58,.184],[x+w/2,y+.58,.184],.012,C.white,2,4);
    }
    for (const x of [3.80,6.92]) {
      t.box(x,2.37,.237,.68,.43,.31,C.white,2);
      const at=a=>[x-.045+.138*Math.cos(a),2.585+.138*Math.sin(a),.399];
      for (let i=0;i<14;i++) t.tri([x-.045,2.585,.399],at(i*Math.PI/7),at((i+1)*Math.PI/7),C.fan,2);
    }
    t.box(-1.04,1.33,.175,.304,.42,.038,[.62,.64,.61],2);
    for (const line of [1.50,1.46,1.42]) t.beam([-1.14,line,.199],[-.94,line,.199],.006,C.white,2,4);

    for (let row=0;row<18;row++) {
      const z=.98+row*.437;
      for(const x of [-.56,0,.56]) t.box(x,.008,z,.55,.022,.422,C.stone.map(v=>v*(.95+.03*(row%4))),1);
    }
    for(const [x,z,r] of shrubs) {
      t.oval(x,r*.77,z,r,r*.75,r*.88,C.leaf,16);
      t.oval(x+r*.23,.62,z-.12,r*.73,r*.67,r*.64,[.24,.34,.15],16);
    }
  }

  const api={entrance,tour,build,clearsTree,applyGround};
  if (typeof module !== 'undefined' && module.exports) module.exports=api;
  else root.ParkAdministration=api;
})(typeof window !== 'undefined' ? window : globalThis);
;
// === park-rink-site.js ===
// Remnants of the former Iceberg rink at the archived Tramvaynaya 2B/3 footprint.
(function (root) {
  'use strict';

  const Khutorok=typeof module!=='undefined'&&module.exports?require('./park-khutorok.js'):root.ParkKhutorok;
  const site={x:-300.22,z:-260.01,heading:-.0902};
  const tour=[-228.4,-242.1,-1.46];
  const boards=[[8.2,19.0],[24.6,33.4],[44.2,56.6]];
  const boardDepth=3.4;
  const slabs=[
    [[3,7],[10,4],[15,6],[18,19],[11,23],[4,20]],
    [[27,5],[32,4],[37,9],[37,24],[31,27],[25,21]],
    [[43,5],[48,4],[52,9],[51,18],[46,24],[42,22]],
    [[63,8],[74,5],[76,19],[72,26],[62,27],[59,19]],
  ];
  const exposed=[
    [[14,6],[22,6],[25,13],[23,22],[19,26],[16,18]],
    [[38,6],[44,7],[46,12],[44,22],[45,28],[40,27],[38,17]],
    [[48.7,4],[52.8,3.9],[54.1,7.3],[50.3,10.1]],
  ];
  const rows=[[2,5,64],[29.5,3,62],[33.6,6,76],[36.4,22,75]];
  const C={cement:[.57,.56,.51], pale:[.67,.66,.60], seam:[.41,.40,.36], dirt:[.39,.35,.27],
    sheets:[.65,.63,.55], grey:[.49,.48,.42], blue:[.23,.35,.53], trim:[.57,.49,.29]};

  function local(x,z) {
    const dx=x-site.x,dz=z-site.z,c=Math.cos(site.heading),s=Math.sin(site.heading);
    return [dx*c+dz*s,-dx*s+dz*c];
  }

  function inside(outline,x,z) {
    let hit=false;
    for(let i=0,j=outline.length-1;i<outline.length;j=i++) {
      const [ax,az]=outline[i],[bx,bz]=outline[j];
      if((az>z)!==(bz>z) && x<(bx-ax)*(z-az)/(bz-az)+ax)hit=!hit;
    }
    return hit;
  }

  function applyGround(cats,park,footprint) {
    const minCol=Math.max(0,Math.floor((-301-park.x0)/park.mpp));
    const maxCol=Math.min(park.w,Math.ceil((-216-park.x0)/park.mpp));
    const minRow=Math.max(0,Math.floor((-269-park.z0)/park.mpp));
    const maxRow=Math.min(park.h,Math.ceil((-217-park.z0)/park.mpp));
    for(let row=minRow;row<maxRow;row++) {
      for(let col=minCol;col<maxCol;col++) {
        const x=park.x0+(col+.5)*park.mpp,z=park.z0+(row+.5)*park.mpp,index=row*park.w+col,current=cats[index];
        if ((current&31)!==5 || !inside(footprint,x,z)) continue;
        const [u,v]=local(x,z),rim=Math.abs(v-boardDepth)<.23 && boards.some(([a,b])=>u>=a && u<=b);
        cats[index]=(current&96)|(rim?13:3);
      }
    }
  }

  function build(g,entry) {
    const t=Khutorok.frame(g,site.x,site.z,site.heading);
    const [a,b,c,d]=entry.pts, at=([x,z])=>[x,.012,z];
    g.quad(at(a),at(b),at(c),at(d),C.cement,1);

    function patch(points,y,color) {
      const vertices=points.map(([u,v],i)=>[u,y+.008*Math.sin(i*2),v]);
      for(let i=1;i<vertices.length-1;i++)t.tri(vertices[0],vertices[i],vertices[i+1],color,1);
    }
    slabs.forEach((shape,i)=>patch(shape,.033,i%2?C.sheets:C.pale));
    exposed.forEach(shape=>patch(shape,.027,C.dirt));
    for (const [z,min,max] of rows) {
      for(let u=min;u<max;u+=3.45) {
        const len=Math.min(3.1,max-u),h=.08+.075*(.5+.5*Math.sin(u*2.1+z));
        t.box(u+len/2,.022,z,len,h,.21,u%3>1.6?C.grey:C.pale,1);
        if (Math.sin(u*3.3+z)>.3) t.tri([u-1,.025,z+.56],[u+.61,.14,z-.16],[u+1.74,.033,z+1.2],C.seam,1);
      }
    }
    for(const [a,b] of boards) {
      const mid=(a+b)/2,w=b-a;
      t.box(mid,.055,boardDepth,w,.40,.15,C.pale,1);
      t.box(mid,.446,boardDepth,w,.034,.20,C.blue,2);
      t.box(mid,.047,boardDepth,w,.060,.18,C.trim,1);
    }
  }

  const api={tour,build,applyGround};
  if (typeof module !== 'undefined' && module.exports) module.exports=api;
  else root.ParkRinkSite=api;
})(typeof window !== 'undefined' ? window : globalThis);
;
// === park-planetarium.js ===
// The metal silo and the north approach at Tramvaynaya 2B/5.
(function (root) {
  'use strict';

  const Khutorok = typeof module !== 'undefined' && module.exports ? require('./park-khutorok.js') : root.ParkKhutorok;
  const dome = { x: 248.5, z: -69.8, heading: -.20, radius: 5.45 };
  const porch = { halfWidth: 4.18, front: -9.15, back: -4.75, height: 2.84 };
  const bust = { x: 258.68, z: -78.37, heading: -1.02 };
  const tour = [245.2, -92.1, 2.97];
  const clearing = [[235.3, -99.1], [251.9, -104.0], [257.7, -87.5], [251.4, -79.3], [240.7, -81.4]];
  const lowerRail = [-9.0, -6.5], rightRail = [4.9, 12.4];
  const C = {
    metal: [.51, .53, .51], seam: [.33, .35, .35], rim: [.48, .50, .48],
    white: [.84, .85, .82], wall: [.43, .48, .46], red: [.58, .12, .09],
    stone: [.47, .56, .59], lightStone: [.57, .65, .66], darkStone: [.39, .46, .47],
    flags: [[.59,.56,.47],[.51,.48,.40],[.65,.62,.53],[.54,.43,.36],[.57,.57,.51]]
  };
  const ATLAS_WIDTH = 1024, ATLAS_HEIGHT = 512;

  function local(anchor, x, z) {
    const dx = x - anchor.x, dz = z - anchor.z;
    const c = Math.cos(anchor.heading), s = Math.sin(anchor.heading);
    return [dx * c + dz * s, -dx * s + dz * c];
  }

  function inside(polygon, x, z) {
    let hit = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const [ax, az] = polygon[i], [bx, bz] = polygon[j];
      if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) hit = !hit;
    }
    return hit;
  }

  function isBust(landmark) {
    return landmark.kind === 'monument' && Math.hypot(landmark.at[0] - bust.x, landmark.at[1] - bust.z) < .06;
  }

  function groundAt(x, z) {
    if (x < 232 || x > 266 || z < -105 || z > -63) return null;
    const [u, v] = local(dome, x, z), [a, b] = local(bust, x, z);
    if (u * u + v * v <= dome.radius ** 2 || Math.abs(u) <= porch.halfWidth && v >= porch.front && v <= porch.back ||
      Math.abs(a) <= .5 && Math.abs(b) <= .47) return 5;
    if (Math.abs(v + 10.7) < .2 && ([lowerRail, rightRail].some(([left, right]) => u >= left && u <= right))) return 13;
    if (Math.abs(a) < 2.2 && Math.abs(b) < 1.9 || v > -12.6 && v < -7.2 && Math.abs(u) < 4.7) return 11;
    if (inside(clearing, x, z)) return 3;
    return null;
  }

  function clearsTree(x, z) { return groundAt(x, z) !== null; }

  function applyGround(cats, park, mapped) {
    const minCol = Math.max(0, Math.floor((230 - park.x0) / park.mpp));
    const minRow = Math.max(0, Math.floor((-107 - park.z0) / park.mpp));
    const endCol = Math.min(park.w, Math.ceil((268 - park.x0) / park.mpp));
    const endRow = Math.min(park.h, Math.ceil((-59 - park.z0) / park.mpp));
    for (let row = minRow; row < endRow; row++) {
      for (let col = minCol; col < endCol; col++) {
        const x = park.x0 + (col + .5) * park.mpp, z = park.z0 + (row + .5) * park.mpp;
        const index = row * park.w + col, current = cats[index];
        const surface = groundAt(x, z);
        if (surface !== null) cats[index] = (current & 96) | surface;
        else if ((current & 31) === 5 && inside(mapped.pts, x, z)) cats[index] = (current & 96) | 11;
      }
    }
  }

  function paintedPanel(g, corners, region) {
    const start = g.data.length, [u0, v0, u1, v1] = region;
    g.quad(...corners, [0, 0, 0], 19);
    const texture = [[u0,v1],[u1,v1],[u1,v0],[u0,v1],[u1,v0],[u0,v0]];
    for (let i = 0; i < 6; ++i) {
      g.data[start + i * 10 + 6] = texture[i][0] / ATLAS_WIDTH;
      g.data[start + i * 10 + 7] = texture[i][1] / ATLAS_HEIGHT;
    }
  }

  function slabs(t, left, right, front, back) {
    const step = .46;
    for (let row = 0, z = front; z < back - .09; row++, z += step) {
      const offset = row % 2 * step / 2;
      for (let col = 0, x = left - offset; x < right - .09; col++, x += step) {
        const a = Math.max(left, x), b = Math.min(right, x + step - .013), end = Math.min(back, z + step - .013);
        if (b - a < .06) continue;
        t.quad([a,.017,z],[a,.017,end],[b,.017,end],[b,.017,z],C.flags[(row * 7 + col * 3) % C.flags.length],1);
      }
    }
  }

  function build(g) {
    const t = Khutorok.frame(g, dome.x, dome.z, dome.heading);
    const profile = [
      [.04,3.50],[.49,4.22],[1.11,4.80],[1.98,5.20],[2.86,5.40],[3.14,5.45],
      [3.82,5.38],[4.56,5.11],[5.31,4.69],[5.99,4.10],[6.55,3.36],
      [7.00,2.50],[7.28,1.48],[7.41,.74]
    ];
    const segments = 56, arc = Math.PI * 2 / segments;
    const point = ([y,r], a, offset=0) => [(r + offset) * Math.cos(a), y, (r + offset) * Math.sin(a)];
    function normal(level, a) {
      const [loY, loR] = profile[Math.max(0, level - 1)];
      const [hiY, hiR] = profile[Math.min(profile.length - 1, level + 1)];
      const slope = (loR - hiR) / (hiY - loY), magnitude = Math.hypot(1, slope);
      return [Math.cos(a + dome.heading) / magnitude, slope / magnitude, Math.sin(a + dome.heading) / magnitude];
    }
    for (let side = 0; side < segments; side++) {
      const a = side * arc, b = a + arc;
      const variation = .97 + .035 * Math.sin(side * 3.01) + .025 * Math.cos(side * .83);
      for (let j = 1; j < profile.length; ++j) {
        const low = profile[j-1], high = profile[j];
        const fade = .86 + .14 * high[0] / 7.41;
        const tint = C.metal.map(v => v * variation * fade);
        const start = g.data.length;
        t.quad(point(low,a),point(high,a),point(high,b),point(low,b),tint,23);
        const corners = [normal(j-1,a),normal(j,a),normal(j,b),normal(j-1,b)];
        [0,1,2,0,2,3].forEach((corner, i) => {
          const offset = start + i * 10 + 3;
          corners[corner].forEach((component, k) => { g.data[offset + k] = component; });
        });
        if (side % 2 === 0) {
          t.quad(point(low,a-.003,.018),point(low,a+.003,.018),
            point(high,a+.003,.018),point(high,a-.003,.018),C.seam,2);
        }
      }
      t.quad(point([2.89,5.46],a),point([2.89,5.46],b),point([3.13,5.50],b),point([3.13,5.50],a),C.rim,2);
      t.tri(point(profile.at(-1),a),point(profile.at(-1),b),[0,7.42,0],C.seam,2);
    }
    t.oval(0,7.40,0,.76,.10,.76,C.seam,2);

    const half = porch.halfWidth, depth = porch.back - porch.front, mid = (porch.back + porch.front) / 2;
    t.box(0,.055,mid,half*2,porch.height-.065,depth,C.wall,1);
    t.box(0,porch.height-.06,mid,half*2+.22,.13,depth+.26,C.white,2);
    t.beam([-half-.11,2.84,porch.front-.15],[half+.11,2.84,porch.front-.15],.042,C.rim,2,4);
    for (let u = -half; u < half; u += .22) {
      t.beam([u,2.924,porch.front-.05],[u,2.924,porch.back],.009,C.rim,2,4);
    }
    const face = porch.front - .014;
    paintedPanel(g,[t.at(half,.1,face),t.at(-half,.1,face),t.at(-half,2.795,face),t.at(half,2.795,face)],[0,0,1024,328]);
    for (const x of [-half, half, -.99, 1.01]) {
      t.beam([x,.11,face-.021],[x,2.80,face-.021],.016,x*x>10?C.white:C.seam,2,4);
    }
    t.beam([0,.12,face-.022],[0,2.51,face-.022],.014,C.seam,2,4);
    for(const x of [-.1,.1]) t.beam([x,1.03,face-.071],[x,1.25,face-.071],.014,C.white,2,4);
    slabs(t,-4.65,4.65,-12.54,porch.front);

    for(const [a,b] of [lowerRail,rightRail]) {
      t.beam([a,.53,-10.7],[b,.53,-10.7],.031,C.red,2,5);
      for (const u of [a,(a+b)/2,b]) t.beam([u,.025,-10.7],[u,.59,-10.7],.034,C.red,2,5);
    }
  }

  function buildBust(g) {
    const t = Khutorok.frame(g,bust.x,bust.z,bust.heading);
    slabs(t,-2.21,2.21,-1.92,1.92);
    for (const [y,w,h,d] of [[.02,1.02,.08,.96],[.10,.92,.08,.85],[.18,.81,.09,.76],
      [.27,.68,1.19,.62],[1.46,.79,.12,.73],[1.58,.60,.075,.55]]) {
      t.box(0,y,0,w,h,d,y===.27?C.stone:C.lightStone,1);
    }
    paintedPanel(g,[t.at(.298,.37,-.314),t.at(-.298,.37,-.314),t.at(-.298,1.34,-.314),t.at(.298,1.34,-.314)],[4,337,250,508]);
    t.oval(0,1.84,.034,.54,.25,.31,C.stone,1);
    t.oval(0,1.99,-.012,.16,.20,.14,C.lightStone,1);
    t.oval(.015,2.28,-.027,.185,.237,.175,C.lightStone,1);
    t.oval(.02,2.446,.012,.171,.085,.149,C.stone,1);
    t.oval(.023,2.136,-.076,.133,.112,.133,C.lightStone,1);
    t.tri([.014,2.33,-.177],[.048,2.238,-.229],[-.018,2.239,-.196],C.lightStone,1);
    t.tri([.040,2.277,-.197],[.062,2.245,-.199],[.048,2.238,-.229],C.stone,1);
    for (const side of [-1,1]) {
      t.oval(side*.184,2.26,-.008,.035,.063,.042,C.stone,1);
      t.beam([side*.036,2.325,-.174],[side*.118,2.331,-.165],.010,C.stone,1,4);
      t.beam([side*.04,2.315,-.172],[side*.103,2.318,-.167],.005,C.darkStone,1,4);
      t.beam([side*.38,1.897,-.19],[side*.14,2.012,-.158],.015,C.lightStone,1,5);
    }
    t.beam([-.043,2.177,-.183],[.077,2.179,-.188],.007,C.stone,1,4);
    t.beam([0,1.70,-.269],[0,1.922,-.240],.041,C.lightStone,1,5);
  }

  function atlas() {
    const canvas = document.createElement('canvas');
    canvas.width = ATLAS_WIDTH; canvas.height = ATLAS_HEIGHT;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#101426'; ctx.fillRect(0,0,1024,328);
    let seed = 873;
    function random() { seed = (Math.imul(seed,1664525) + 1013904223) >>> 0; return seed / 4294967296; }
    for (let i = 0; i < 85; i++) {
      const x = 430 + (random()-.5)*570, y = 145 + (random()-.5)*290, radius = 12 + 65*random();
      const glow = ctx.createRadialGradient(x,y,0,x,y,radius);
      glow.addColorStop(0,i%4?'rgba(166,49,124,.18)':'rgba(92,31,145,.36)');
      glow.addColorStop(1,'rgba(42,23,70,0)');
      ctx.fillStyle=glow;ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
    }
    for (let i = 0; i < 780; i++) {
      const x=random()*1024,y=random()*328;
      ctx.fillStyle='rgba(222,226,255,' + (.25+random()*.65) + ')';
      const width=i%28?1.15:2.5;
      ctx.fillRect(x,y,width,width);
    }
    function planet(x,y,r,colors) {
      ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.clip();
      const shading=ctx.createRadialGradient(x-r*.35,y-r*.36,r*.08,x,y,r);
      colors.forEach((value,i)=>shading.addColorStop(i/(colors.length-1),value));
      ctx.fillStyle=shading;ctx.fillRect(x-r,y-r,r*2,r*2);
    }
    ctx.save();planet(107,191,116,['#fdf2a1','#f3aa42','#9f431d','#51233a']);ctx.restore();
    ctx.save();planet(918,238,184,['#b4deec','#4397c3','#255a87','#091733']);
    ctx.fillStyle='#9f8062';
    ctx.beginPath();ctx.moveTo(784,166);ctx.bezierCurveTo(828,118,880,96,917,113);
    ctx.bezierCurveTo(943,122,978,118,1012,156);ctx.lineTo(979,191);
    ctx.lineTo(930,184);ctx.lineTo(907,212);ctx.lineTo(869,202);ctx.lineTo(838,181);ctx.fill();
    ctx.beginPath();ctx.moveTo(916,199);ctx.bezierCurveTo(952,208,964,242,944,264);
    ctx.lineTo(922,296);ctx.lineTo(908,281);ctx.lineTo(904,256);ctx.lineTo(878,233);ctx.fill();
    ctx.strokeStyle='rgba(228,243,247,.68)';ctx.lineWidth=6;
    for (let i=0;i<29;i++) {
      const x=770+270*random(),y=76+285*random();
      ctx.beginPath();ctx.moveTo(x,y);ctx.bezierCurveTo(x+29,y+11,x+62,y-8,x+99,y+6);
      ctx.stroke();
    }
    ctx.restore();
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 37px Georgia, serif';
    ctx.lineWidth=5;ctx.strokeStyle='#963a33';ctx.strokeText('Планетарий',516,27);
    ctx.lineWidth=1.4;ctx.strokeStyle='#f9cf58';ctx.strokeText('Планетарий',516,27);
    ctx.fillStyle='#f6ce64';ctx.fillText('Планетарий',516,27);
    ctx.fillStyle='#5d727a';ctx.fillRect(4,337,246,171);
    ctx.strokeStyle='#91a9ad';ctx.lineWidth=1;ctx.strokeRect(9,342,236,160);
    ctx.fillStyle='#cdd7d6';ctx.font='bold 26px Georgia, serif';ctx.fillText('ГАГАРИН',127,375);
    ctx.font='21px Georgia, serif';ctx.fillText('ЮРИЙ',127,405);
    ctx.fillText('АЛЕКСЕЕВИЧ',127,430);ctx.fillText('1934–1968',127,468);
    return canvas;
  }

  const api={dome,porch,bust,tour,isBust,groundAt,clearsTree,applyGround,build,buildBust,atlas};
  if (typeof module !== 'undefined' && module.exports) module.exports=api;
  else root.ParkPlanetarium=api;
})(typeof window !== 'undefined' ? window : globalThis);
;
// === park-ferris.js ===
// The open gondolas stay level while the painted steel rim turns.
(function (root) {
  'use strict';

  const tau=2*Math.PI, cabinCount=20, yaw=-.087;
  const paint=[[178,46,46],[42,75,158],[38,130,90],[207,171,46]].map(rgb=>rgb.map(c=>c/255));
  const steel=[.84,.84,.80], shade=[.43,.45,.43], deck=[.36,.31,.26];

  function disk(g,r,bottom,edge,top,col) {
    const at=(a,y)=>[Math.cos(a)*r,y,Math.sin(a)*r];
    for (let i=0;i<20;i++) {
      const a=i*tau/20,b=(i+1)*tau/20;
      g.tri([0,top,0],at(b,edge),at(a,edge),col,2);
      g.quad(at(a,bottom),at(b,bottom),at(b,edge),at(a,edge),col,2);
      g.tri([0,bottom,0],at(a,bottom),at(b,bottom),col,2);
    }
  }

  function cabin(g,col) {
    disk(g,1.04,-1.74,-1.63,-1.63,deck);
    disk(g,1.08,.17,.25,.49,col);
    for (let i=0;i<4;i++) {
      const a=(i+.5)*tau/4,c=Math.cos(a),s=Math.sin(a);
      g.beam([1.01*c,-1.64,1.01*s],[.89*c,.24,.89*s],.036,col,2,8);
    }
    for (const y of [-1.39,-1.04]) for (let i=0;i<24;i++) {
      if (i===17 || i===18) continue;
      const a=i*tau/24,b=(i+1)*tau/24;
      g.beam([Math.cos(a),y,Math.sin(a)],[Math.cos(b),y,Math.sin(b)],.027,col,2,6);
    }
    g.box(0,-1.48,.01,1.29,.16,.56,col,2);
    g.box(0,-1.32,-.28,1.28,.33,.095,col,2);
    for (const x of [-.46,.46]) g.beam([x,-1.64,.02],[x,-1.45,.02],.045,shade,2,6);
    g.beam([0,-1.62,.43],[0,-1.05,.43],.057,shade,2,8);
    g.box(0,-1.06,.43,.41,.03,.28,col,2);
    g.beam([0,.13,-1.22],[0,.13,1.22],.076,steel,2,8);
  }

  function build(Geometry,radius) {
    const frame=new Geometry(), wheel=new Geometry(), hub=radius+2,rimOffset=1.22;
    for (const side of [-1,1]) {
      for (const leg of [-1,1]) {
        const x=leg*hub*.35,z=side*2.35;
        frame.box(x,0,z,.87,.24,.86,shade,1);
        frame.beam([x,.18,z],[0,hub,side*1.57],.19,steel,2,8);
      }
      frame.beam([-hub*.25,hub*.29,side*2.1],[hub*.25,hub*.29,side*2.1],.105,shade,2,8);
      const rim=(angle)=>[radius*Math.cos(angle),radius*Math.sin(angle),rimOffset*side];
      for (let i=0;i<120;i++) wheel.beam(rim(i*tau/120),rim((i+1)*tau/120),.109,steel,2,6);
    }
    for (let i=0;i<cabinCount;i++) {
      const angle=i*tau/cabinCount,c=Math.cos(angle),s=Math.sin(angle);
      const at=(r,z)=>[c*r,s*r,z];
      for (const side of [-1,1]) wheel.beam(at(.72,side*.48),at(radius,side*rimOffset),.074,steel,2,6);
      for (let r=3;r<radius;r+=3.1) {
        const width=.48+(rimOffset-.48)*r/radius;
        wheel.beam(at(r,-width),at(r,width),.058,steel,2,6);
      }
    }
    wheel.beam([0,0,-1.8],[0,0,1.8],.40,shade,2,12);
    const pack=g=>({data:new Float32Array(g.data),n:g.data.length/10});
    const cabins=paint.map(color=>{const g=new Geometry();cabin(g,color);return pack(g);});
    return {frame:pack(frame),wheel:pack(wheel),cabins,hub,radius};
  }

  function cabinOffset(radius,phase,index) {
    const angle=phase+index*tau/cabinCount;
    return [radius*Math.cos(angle),radius*Math.sin(angle)];
  }

  const api={build,cabinOffset,cabinCount,yaw};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else root.ParkFerris=api;
})(typeof window!=='undefined' ? window : globalThis);
;
// === park-east-courts.js ===
// Basketball and exercise stations on the east bank, next to the sand courts.
(function (root) {
  'use strict';

  const Khutorok=typeof module!=='undefined'&&module.exports?require('./park-khutorok.js'):root.ParkKhutorok;
  const outline=[[228.44,-164.36],[232.03,-151.32],[244.36,-158.01],[240.78,-171.05]];
  const tour=[248.4,-157.2,-1.17];
  const width=13.53, length=14.03, mid=width/2;
  const exercise={x:229.10,z:-178.65,heading:1.301};
  const bars=[[-2.95,-1.04],[-.90,-1.04],[-2.95,1.15],[-.90,1.15],[2.08,-1.3],[3.53,-1.3],[2.08,.17],[3.53,.17]];
  const stations=[[1.38,2.47],[-1.24,2.42]];
  const color={asphalt:[.22,.222,.207],court:[.20,.64,.59],paint:[.87,.89,.78],post:[.09,.14,.15],
    red:[.76,.16,.085],glass:[.105,.166,.165],net:[.74,.76,.70]};

  function courtPoint(u,v,y) {
    const [a,b,c,d]=outline,s=u/length,t=v/width;
    const westX=a[0]+(b[0]-a[0])*t,eastX=d[0]+(c[0]-d[0])*t;
    const westZ=a[1]+(b[1]-a[1])*t,eastZ=d[1]+(c[1]-d[1])*t;
    return [westX+(eastX-westX)*s,y,westZ+(eastZ-westZ)*s];
  }

  function exercisePoint(u,v) {
    const {x,z,heading}=exercise,c=Math.cos(heading),s=Math.sin(heading);
    return [x+c*u-s*v,z+s*u+c*v];
  }

  const [hoopX,,hoopZ]=courtPoint(.22,mid,0);
  const hoop=[hoopX,hoopZ];
  const obstacles=[hoop,...bars.map(([x,z])=>exercisePoint(x,z)),...stations.map(([x,z])=>exercisePoint(x,z))];

  function entries() {
    return [{id:'east-courts',kind:'eastCourts',cx:233,cz:-169,pts:outline}];
  }

  function applyGround(cats,park) {
    for (const [px,pz] of obstacles) {
      const left=Math.max(0,Math.floor((px-.37-park.x0)/park.mpp));
      const right=Math.min(park.w,Math.ceil((px+.37-park.x0)/park.mpp));
      const top=Math.max(0,Math.floor((pz-.37-park.z0)/park.mpp));
      const bottom=Math.min(park.h,Math.ceil((pz+.37-park.z0)/park.mpp));
      for (let row=top;row<bottom;row++)for(let col=left;col<right;col++) {
        const x=park.x0+(col+.5)*park.mpp,z=park.z0+(row+.5)*park.mpp,index=row*park.w+col;
        const category=cats[index]&31;
        if ((category===1 || category===7) && Math.hypot(px-x,pz-z)<.34) cats[index]=(cats[index]&96)|13;
      }
    }
  }

  function build(g) {
    const p=courtPoint,k=color;
    function surface(u0,v0,u1,v1,y,col) {
      g.quad(p(u0,v0,y),p(u0,v1,y),p(u1,v1,y),p(u1,v0,y),col,5);
    }
    function line(u,v,a,b) {
      const m=Math.hypot(a-u,b-v),dx=(b-v)*.031/m,dz=(u-a)*.031/m,y=.042;
      g.quad(p(u-dx,v-dz,y),p(u+dx,v+dz,y),p(a+dx,b+dz,y),p(a-dx,b-dz,y),k.paint,1);
    }
    function arc(u,v,ru,rv,end,segments) {
      let prev=[u+ru*Math.cos(-end),v+rv*Math.sin(-end)];
      for (let i=1;i<=segments;i++) {
        const a=end*(2*i/segments-1),next=[u+ru*Math.cos(a),v+rv*Math.sin(a)];
        line(...prev,...next);
        prev=next;
      }
    }
    surface(0,0,length,width,.022,k.asphalt);
    surface(.13,.13,11.17,width-.13,.031,k.court);
    surface(13.62,.13,length,width-.13,.031,k.court);
    for (const v of [.15,width-.15]) line(.15,v,11.17,v);
    for (const u of [.15,11.17,13.62]) line(u,.15,u,width-.15);
    for (const v of [mid-2.09,mid+2.09]) line(.15,v,5.33,v);
    line(5.33,mid-2.09,5.33,mid+2.09);
    arc(5.33,mid,1.75,1.91,Math.PI/2,20);
    arc(1.12,mid,6.07,5.92,1.70,38);

    g.beam(p(.22,mid,.05),p(.22,mid,2.40),.079,k.post,2);
    g.beam(p(.22,mid,2.39),p(1.29,mid,3.10),.058,k.post,2);
    const low=2.87,high=3.90,l=mid-.87,r=mid+.87;
    g.quad(p(1.30,l,low),p(1.30,l,high),p(1.30,r,high),p(1.30,r,low),k.glass,3);
    for (const [y,v0,v1] of [[low,l,r],[high,l,r],[3.64,mid-.25,mid+.25],[3.19,mid-.25,mid+.25]]) {
      g.beam(p(1.324,v0,y),p(1.324,v1,y),.021,k.paint,2,4);
    }
    for (const [v,y0,y1] of [[l,low,high],[r,low,high],[mid-.25,3.19,3.64],[mid+.25,3.19,3.64]]) {
      g.beam(p(1.324,v,y0),p(1.324,v,y1),.021,k.paint,2,4);
    }
    g.beam(p(1.30,mid,3.06),p(1.46,mid,3.06),.037,k.red,2,6);
    const ring=(a,y,rad)=>p(1.68+rad*Math.cos(a),mid+rad*Math.sin(a),y);
    for (let i=0;i<16;i++) {
      const a=i*Math.PI/8,b=(i+1)*Math.PI/8;
      g.beam(ring(a,3.06,.227),ring(b,3.06,.227),.019,k.red,2,5);
      if (!(i%2))g.beam(ring(a,3.05,.222),ring(b,2.72,.148),.008,k.net,1,4);
    }

    const t=Khutorok.frame(g,exercise.x,exercise.z,exercise.heading);
    t.box(0,.007,0,9.13,.018,6.99,k.asphalt,5);
    for (const [u,v] of bars) {
      const high=u<0?2.56:1.30;
      t.beam([u,.025,v],[u,high,v],.062,k.post,2,6);
      t.beam([u,high-.13,v],[u,high-.048,v],.075,k.red,2,6);
    }
    for (const [u0,v0,u1,v1,y] of [[-2.95,-1.04,-.90,-1.04,2.47],[-2.95,1.15,-.90,1.15,2.47],[-2.95,-1.04,-2.95,1.15,2.47],
      [2.08,-1.3,3.53,-1.3,1.25],[2.08,.17,3.53,.17,1.25]]){
      t.beam([u0,y,v0],[u1,y,v1],.045,k.red,2,6);
    }
    for (let i=0;i<7;i++) {
      const y=.41+i*.267;
      t.beam([-.90,y,-1.04],[-.90,y,1.15],.031,k.post,2,5);
    }
    for (const [u,v] of stations) {
      t.beam([u,.08,v],[u,1.16,v],.064,k.red,2,6);
      t.beam([u,1.16,v],[u+.39,1.38,v],.037,k.post,2,5);
      t.beam([u-.18,.08,v],[u+.36,.08,v],.044,k.red,2,5);
      t.beam([u+.31,.08,v],[u+.31,.51,v],.034,k.red,2,5);
      t.box(u+.31,.50,v,.35,.082,.29,k.post,2);
    }
  }

  const api={outline,tour,hoop,entries,applyGround,build};
  if (typeof module!=='undefined'&&module.exports) module.exports=api;
  else root.ParkEastCourts=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-facades.js ===
// Continuous building skins and the low approach wall, grouped for streaming.
(function (root) {
  'use strict';

  const SIZE=64, EPSILON=1e-7;
  const DEFAULT_WALL=[214,200,176], DEFAULT_ROOF=[120,70,60];
  const turn=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  const area=points=>points.reduce((sum,a,i)=>{
    const b=points[(i+1)%points.length];
    return sum+a[0]*b[1]-b[0]*a[1];
  },0)/2;

  function boundary(points) {
    const ring=points.filter((point,i)=>{
      const previous=points[(i+points.length-1)%points.length];
      return Math.hypot(point[0]-previous[0],point[1]-previous[1])>EPSILON;
    });
    for (let i=ring.length-1;i>=0 && ring.length>3;i--) {
      const a=ring[(i+ring.length-1)%ring.length], b=ring[i], c=ring[(i+1)%ring.length];
      if (Math.abs(turn(a,b,c))<EPSILON && (b[0]-a[0])*(b[0]-c[0])+(b[1]-a[1])*(b[1]-c[1])<=EPSILON) ring.splice(i,1);
    }
    return ring;
  }

  function roofTriangles(points) {
    const ring=boundary(points), result=[];
    if (area(ring)>0) ring.reverse();
    while (ring.length>3) {
      const ear=ring.findIndex((point,i)=>{
        const a=ring[(i+ring.length-1)%ring.length], c=ring[(i+1)%ring.length];
        if (turn(a,point,c)>=-EPSILON) return false;
        return !ring.some(p=>p!==a && p!==point && p!==c &&
          turn(a,point,p)<=EPSILON && turn(point,c,p)<=EPSILON && turn(c,a,p)<=EPSILON);
      });
      if (ear<0) break;
      result.push([ring[(ear+ring.length-1)%ring.length],ring[ear],ring[(ear+1)%ring.length]]);
      ring.splice(ear,1);
    }
    if (ring.length===3 && Math.abs(area(ring))>EPSILON) result.push(ring);
    return result;
  }

  function alleyEdge(alley) {
    return alley.slice(1).map((point,i,points)=>{
      const before=points[Math.max(0,i-1)],after=points[Math.min(points.length-1,i+1)];
      const dx=after[0]-before[0],dz=after[1]-before[1],d=Math.hypot(dx,dz)||1;
      return [point[0]-dz/d*7.5,point[1]+dx/d*7.5];
    });
  }

  function entries(park, finishes, detailedIds, separateRoof) {
    const excluded=new Set(detailedIds), sectors=new Map();
    park.buildings.forEach((building,index)=>{
      if (excluded.has(index) || building.pts.length<3) return;
      const center=building.pts.reduce(([x,z],p)=>[x+p[0]/building.pts.length,z+p[1]/building.pts.length],[0,0]);
      const ix=Math.floor(center[0]/SIZE),iz=Math.floor(center[1]/SIZE),id='facades-'+ix+'-'+iz;
      if (!sectors.has(id)) sectors.set(id,{id,kind:'facadeSector',cx:(ix+.5)*SIZE,cz:(iz+.5)*SIZE,loadRadius:0,buildings:[]});
      const sector=sectors.get(id);
      for (const [x,z] of building.pts) sector.loadRadius=Math.max(sector.loadRadius,Math.hypot(x-sector.cx,z-sector.cz));
      const [wall,roof]=finishes?.[index] || [DEFAULT_WALL,DEFAULT_ROOF];
      sector.buildings.push({index,pts:building.pts,h:building.h,wall:wall.map(c=>c/255),roof:roof.map(c=>c/255),noRoof:index===separateRoof});
    });
    const list=[...sectors.values()];
    if (park.approach?.alley?.length>=3) {
      const pts=alleyEdge(park.approach.alley),middle=pts[Math.floor(pts.length/2)];
      list.push({id:'approach-wall',kind:'approachWall',cx:middle[0],cz:middle[1],pts});
    }
    return list;
  }

  function shell(g,building) {
    const p=boundary(building.pts), {h,wall,roof,noRoof}=building, sign=area(p)>0 ? 1 : -1;
    const skirt=Math.min(.78,h), eave=Math.max(skirt,h-.15);
    const base=wall.map(c=>c*.68), trim=wall.map(c=>Math.min(1,c*1.12)), glass=wall.map(c=>c*.43);
    for (let i=0;i<p.length;i++) {
      const a=p[i],b=p[(i+1)%p.length],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
      if (len<EPSILON) continue;
      const ux=dx/len,uz=dz/len;
      const at=(s,y,out)=>[a[0]+ux*s+uz*out*sign,y,a[1]+uz*s-ux*out*sign];
      function face(x0,x1,y0,y1,color,mat=1,out=0) {
        if (y1-y0<EPSILON) return;
        const corners=[at(x0,y0,out),at(x1,y0,out),at(x1,y1,out),at(x0,y1,out)];
        if (sign>0) corners.reverse();
        g.quad(...corners,color,mat);
      }
      face(0,len,0,skirt,base);
      face(0,len,skirt,eave,wall);
      face(0,len,eave,h,trim);
      for (let y=1.63;y<eave-.37;y+=3.2) {
        const top=Math.min(eave-.11,y+1.51);
        for (let offset=.28;offset+.52<len-.18;offset+=2.4) {
          face(offset,Math.min(len-.18,offset+1.0),y,top,glass,3,.019);
        }
      }
    }
    if (!noRoof) roofTriangles(p).forEach(triangle=>{
      g.tri(...triangle.map(([x,z])=>[x,h,z]),roof,4);
    });
  }

  function buildSector(g,entry) {
    entry.buildings.forEach(building=>shell(g,building));
  }

  function buildApproachWall(g,{pts}) {
    const side=[.54,.53,.47], cap=[.65,.63,.57];
    const left=[],right=[];
    for (let i=0;i<pts.length;i++) {
      const [x,z]=pts[i],a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)];
      const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz)||1;
      left.push([x-dz/len*.14,z+dx/len*.14]);
      right.push([x+dz/len*.14,z-dx/len*.14]);
    }
    const at=([x,z],y)=>[x,y,z];
    for (let i=1;i<pts.length;i++) {
      const a=left[i-1],b=left[i],c=right[i-1],d=right[i];
      g.quad(at(a,0),at(b,0),at(b,.58),at(a,.58),side,1);
      g.quad(at(d,0),at(c,0),at(c,.58),at(d,.58),side,1);
      g.quad(at(a,.58),at(b,.58),at(d,.58),at(c,.58),cap,1);
    }
    for (const i of [0,pts.length-1]) g.quad(at(left[i],0),at(right[i],0),at(right[i],.58),at(left[i],.58),side,1);
  }

  const api={entries,alleyEdge,buildSector,buildApproachWall,roofTriangles};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else root.ParkFacades=api;
})(typeof window!=='undefined' ? window : globalThis);
;
// === park-meshes.js ===
// Small, reference-led mesh set. All dimensions are approximate within OSM footprints.
(function(root){
'use strict';
const TicketOffice=typeof module!=='undefined'&&module.exports?require('./park-ticket-office.js'):root.ParkTicketOffice;
const Transylvania=typeof module!=='undefined'&&module.exports?require('./park-transylvania.js'):root.ParkTransylvania;
const UpsideDownHouse=typeof module!=='undefined'&&module.exports?require('./park-upside-down-house.js'):root.ParkUpsideDownHouse;
const HouseSurroundings=typeof module!=='undefined'&&module.exports?require('./park-house-surroundings.js'):root.ParkHouseSurroundings;
const Veranda=typeof module!=='undefined'&&module.exports?require('./park-veranda.js'):root.ParkVeranda;
const AvenueTrain=typeof module!=='undefined'&&module.exports?require('./park-avenue-train.js'):root.ParkAvenueTrain;
const AvenueJunction=typeof module!=='undefined'&&module.exports?require('./park-avenue-junction.js'):root.ParkAvenueJunction;
const SafariAvenue=typeof module!=='undefined'&&module.exports?require('./park-safari-avenue.js'):root.ParkSafariAvenue;
const CentralAlley=typeof module!=='undefined'&&module.exports?require('./park-central-alley.js'):root.ParkCentralAlley;
const AvenuePicnic=typeof module!=='undefined'&&module.exports?require('./park-avenue-picnic.js'):root.ParkAvenuePicnic;
const ScannedLandmarks=typeof module!=='undefined'&&module.exports?require('./park-scanned-landmarks.js'):root.ParkScannedLandmarks;
const Khutorok=typeof module!=='undefined'&&module.exports?require('./park-khutorok.js'):root.ParkKhutorok;
const YeseninGarden=typeof module!=='undefined'&&module.exports?require('./park-yesenin-garden.js'):root.ParkYeseninGarden;
const GardenJunction=typeof module!=='undefined'&&module.exports?require('./park-garden-junction.js'):root.ParkGardenJunction;
const KhutorokLane=typeof module!=='undefined'&&module.exports?require('./park-khutorok-lane.js'):root.ParkKhutorokLane;
const Suspension=typeof module!=='undefined'&&module.exports?require('./park-suspension-bridge.js'):root.ParkSuspensionBridge;
const Zoo=typeof module!=='undefined'&&module.exports?require('./park-zoo.js'):root.ParkZoo;
const Outing=typeof module!=='undefined'&&module.exports?require('./park-outing.js'):root.ParkOuting;
const OutingMeshes=typeof module!=='undefined'&&module.exports?require('./park-outing-meshes.js'):root.ParkOutingMeshes;
const Island=typeof module!=='undefined'&&module.exports?require('./park-island.js'):root.ParkIsland;
const Administration=typeof module!=='undefined'&&module.exports?require('./park-administration.js'):root.ParkAdministration;
const RinkSite=typeof module!=='undefined'&&module.exports?require('./park-rink-site.js'):root.ParkRinkSite;
const ShoreRoof=typeof module!=='undefined'&&module.exports?require('./park-shore-roof.js'):root.ParkShoreRoof;
const Planetarium=typeof module!=='undefined'&&module.exports?require('./park-planetarium.js'):root.ParkPlanetarium;
const EastCourts=typeof module!=='undefined'&&module.exports?require('./park-east-courts.js'):root.ParkEastCourts;
const Facades=typeof module!=='undefined'&&module.exports?require('./park-facades.js'):root.ParkFacades;
const Venues=typeof module!=='undefined'&&module.exports?require('./park-venues.js'):root.ParkVenues;
const buildingIds=[2,3,4,5,6,7,16,26,47,48,49,50,67,68,76,77,81,94,113,115,122,123,125,126,128], rideIds=[0,1,2,3,6,8,9,17,23,25,26,27,28,29,36,45,46];
function facadeEntries(park,finishes){return Facades.entries(park,finishes,buildingIds,ShoreRoof.buildingIndex);}
// Placed and scaled to the stage rectangle marked in the user's plaza screenshot.
const plazaStageFootprint=[[49.93,-379.74],[44.53,-369.06],[50.08,-366.26],[55.48,-376.94]];
const bridgeLandingAxis=[[7.87,-432.91],[13.3,-406.85]];
const bridgeCityEnd=[-11.88,-527.76];
// Photo-led estimates: one undivided carriageway, two narrow side walks.
const bridgeSpec={roadWidth:6,walkWidth:1.6,walkRise:.18,rampLength:2.8};
function bridgeFrame(){
 const a=bridgeCityEnd,b=bridgeLandingAxis[0],length=Math.hypot(b[0]-a[0],b[1]-a[1]),dx=(b[0]-a[0])/length,dz=(b[1]-a[1])/length;
 return {a,b,length,dx,dz,at:(s,l,y=0)=>{const x=a[0]+dx*s+dz*l,z=a[1]+dz*s-dx*l;return [x,terrainHeightBase(x,z)+y,z];},
  local:(x,z)=>({s:(x-a[0])*dx+(z-a[1])*dz,l:(x-a[0])*dz-(z-a[1])*dx})};
}
const rampLength=Math.hypot(bridgeLandingAxis[1][0]-bridgeLandingAxis[0][0],bridgeLandingAxis[1][1]-bridgeLandingAxis[0][1]);
const rampDirection=[(bridgeLandingAxis[1][0]-bridgeLandingAxis[0][0])/rampLength,(bridgeLandingAxis[1][1]-bridgeLandingAxis[0][1])/rampLength];
const rampCityS=(bridgeCityEnd[0]-bridgeLandingAxis[0][0])*rampDirection[0]+(bridgeCityEnd[1]-bridgeLandingAxis[0][1])*rampDirection[1];
const terrainSpec={anchor:bridgeLandingAxis[0],direction:rampDirection,cityS:rampCityS,parkS:rampLength,deckHeight:2};
function smooth01(t){t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);}
function terrainHeightBase(x,z){
 const s=(x-terrainSpec.anchor[0])*rampDirection[0]+(z-terrainSpec.anchor[1])*rampDirection[1];
 if(s<=rampCityS||s>=rampLength)return 0;
 const l=Math.abs((x-terrainSpec.anchor[0])*rampDirection[1]-(z-terrainSpec.anchor[1])*rampDirection[0]);
 const widening=smooth01((s+8)/10),core=7.5+8.5*widening,outer=9.5+12.5*widening;
 const lateral=1-smooth01((l-core)/(outer-core));
 const city=smooth01((s-rampCityS)/14),park=1-smooth01(s/rampLength);
 return terrainSpec.deckHeight*Math.min(city,park)*lateral;
}
function bridgeWalkRise(x,z){
 if(z<bridgeCityEnd[1]-2||z>bridgeLandingAxis[0][1]+2||x<bridgeCityEnd[0]-6||x>bridgeLandingAxis[0][0]+6)return 0;
 const f=bridgeFrame(),{s,l}=f.local(x,z),d=Math.abs(l),half=bridgeSpec.roadWidth/2;
 if(s<0||s>f.length||d<half+.20||d>half+bridgeSpec.walkWidth-.16)return 0;
 return .025+bridgeSpec.walkRise*Math.min(1,s/bridgeSpec.rampLength,(f.length-s)/bridgeSpec.rampLength);
}
function terrainHeight(x,z){
 const h=Suspension.height(x,z);
 return h??Outing.dockHeight(x,z)??(terrainHeightBase(x,z)+bridgeWalkRise(x,z));
}
function landingZone(x,z){
 const a=bridgeLandingAxis[0],b=bridgeLandingAxis[1],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
 const dx=(b[0]-a[0])/length,dz=(b[1]-a[1])/length;
 const s=(x-a[0])*dx+(z-a[1])*dz,l=Math.abs((x-a[0])*dz-(z-a[1])*dx),half=3.2+.12*s;
 if(s>=0&&s<=25&&l<=half+4.05)return 'road';
 if(s>=1.5&&s<=23.5&&l>=half+4.45&&l<=half+((x-a[0])*dz-(z-a[1])*dx>0?13-.08*s:12-.05*s))return 'bed';
 return null;
}
const C={cream:[.80,.75,.63],trim:[.92,.89,.80],roof:[.28,.20,.16],glass:[.18,.30,.33],red:[.68,.12,.10],steel:[.57,.60,.58],gold:[.73,.53,.20],dark:[.12,.15,.15]};
function center(p){return p.reduce((a,b)=>[a[0]+b[0]/p.length,a[1]+b[1]/p.length],[0,0]);}
function venueGroups(park){
 const groups=new Map(),size=24;
 for(const entry of Venues.entries(park)){
  const x=Math.floor(entry.cx/size),z=Math.floor(entry.cz/size),id='venues:'+x+':'+z;
  if(!groups.has(id))groups.set(id,{id,kind:'venueGroup',cx:(x+.5)*size,cz:(z+.5)*size,loadRadius:28,members:[]});
  groups.get(id).members.push(entry);
 }
 return Array.from(groups.values());
}
function entries(park){
 const stageCenter=center(plazaStageFootprint);
 const shore=park.buildings[ShoreRoof.buildingIndex],shoreCenter=center(shore.pts);
 const b=park.buildings[123],c=center(b.pts),house={id:'b123',cx:c[0],cz:c[1],pts:b.pts,kind:'upsideDownHouse'};
 return buildingIds.map(i=>{const b=park.buildings[i],c=center(b.pts),kind=b.dome?'planetarium':i===2?'rinkSite':i===26?'administration':i===123?'upsideDownHouse':i===5?'policePost':i===6?'shoreMooring':i===122?'shoreTicket':i===4?'ticketOffice':i===7?'bikeCafe':i===49?'tutCoffee':i===81?'veranda':i===50?'verandaGazebo':'building';
  const e={id:'b'+i,cx:c[0],cz:c[1],kind:i===76?'gardenKiosk':i===94?'khutorokTerrace':i===125?'khutorok':i===115?'foodStalls':i===126?'gardenPavilion':i===128?'safariGate':i===68?'terracePavilion':i===67?'serviceKiosk':i===47?'alleyCafe':i===48?'arcade':i===77||i===113?'rideBooth':kind,pts:b.pts,h:i===123?6.8:i===81?7.46:i===3?7.2:b.h,style:i===3?'colonnade':'cafe'};
  if(i===68){e.mappedPts=b.pts;e.pts=AvenueJunction.pavilionFootprint(b.pts);const c=center(e.pts);e.cx=c[0];e.cz=c[1];}
  if(kind==='policePost'||kind==='shoreTicket')Object.assign(e,HouseSurroundings.layout(house,kind));
  if(kind==='shoreMooring'){
   const midpoint=HouseSurroundings.atPier(0,HouseSurroundings.pier.reach*.54);
   e.cx=midpoint.x;e.cz=midpoint.z;e.house=house;
  }
  return e;})
 .concat(rideIds.map(i=>{const r=park.rides[i],c=center(r.pts);
  const kind=i===3?'transylvania':i===1?'coaster':i===36?'carousel':i===0||i===2?'bumper':i===17?'train':i===26?'swingTower':i===27?'pendulum':'spinner';
  return {id:'r'+i,cx:i===46?AvenueJunction.gallery.x:i===45?AvenueJunction.play.x:i===8?CentralAlley.kiddie[0]:c[0],cz:i===46?AvenueJunction.gallery.z:i===45?AvenueJunction.play.z:i===8?CentralAlley.kiddie[1]:c[1],kind:i===46?'shootingGallery':i===45?'playground':i===8?'kiddieCarousel':i===23?'airTrack':i===28?'carCarousel':i===29?'toyCarousel':i===36?'weddingCarousel':kind,pts:r.pts};}))
 .concat([{id:'plaza-stage',cx:stageCenter[0],cz:stageCenter[1],kind:'plazaStage',pts:plazaStageFootprint},
  {id:'shore-roof',cx:shoreCenter[0],cz:shoreCenter[1],kind:'shoreRoof',pts:shore.pts,h:shore.h},
  {id:'gagarin-bust',cx:Planetarium.bust.x,cz:Planetarium.bust.z,kind:'gagarinBust'},
  {id:'entrance-landing',cx:10.6,cz:-419.9,kind:'bridgeLanding',pts:bridgeLandingAxis},
  {id:'central-alley',cx:24,cz:-337,kind:'centralAlley',pts:CentralAlley.bed},
  {id:'central-west',cx:12,cz:-329,kind:'centralWest',pts:CentralAlley.westBed},
  {id:'main-avenue',cx:28,cz:-299,kind:'mainAvenue',pts:CentralAlley.continuationBed},
  {id:'avenue-junction',cx:40,cz:-240,kind:'avenueJunction',pts:[[-1,-248],[94,-253],[94,-219],[12,-219]]},
  {id:'safari-avenue',cx:56,cz:-190,kind:'safariAvenue',pts:[[31,-216],[72,-216],[72,-152],[31,-152]]}]).concat(ScannedLandmarks.entries(),AvenuePicnic.entries(),Khutorok.entries(),YeseninGarden.entries(),GardenJunction.entries(),KhutorokLane.entries(),Suspension.entries(),OutingMeshes.entries(),EastCourts.entries(),venueGroups(park));
}
function modelFootprint(entry){
 if(entry.kind==='upsideDownHouse')return UpsideDownHouse.footprint(entry);
 if(entry.kind==='policePost'||entry.kind==='shoreTicket')return HouseSurroundings.footprint(entry);
 if(entry.kind==='verandaGazebo')return Veranda.footprint(entry);
 return CentralAlley.footprint(entry);
}
function shadowCasters(park,models){
 const details=new Map(models.map(entry=>[entry.id,entry]));
 const casters=park.buildings.flatMap((building,i)=>{
  const id='b'+i, detail=details.get(id);
  if(detail?.kind==='rinkSite'||detail?.kind==='shoreMooring'||detail?.kind==='planetarium')return [];
  let h=detail?.h??building.h;
  if(i===ShoreRoof.buildingIndex)h+=1.2;
  if(detail?.kind==='administration')h=4.85;
  return [{id,h,pts:detail?modelFootprint(detail):building.pts}];
 });
 const {dome,porch,bust}=Planetarium,c=Math.cos(dome.heading),s=Math.sin(dome.heading);
 const at=(u,v)=>[dome.x+c*u-s*v,dome.z+s*u+c*v];
 const ring=Array.from({length:24},(_,i)=>{
  const a=i*Math.PI/12;
  return [dome.x+Math.cos(a)*dome.radius,dome.z+Math.sin(a)*dome.radius];
 });
 casters.push({id:'b16',pts:ring,h:6.8},
  {id:'planetarium-entry',pts:[at(-porch.halfWidth,porch.front),at(porch.halfWidth,porch.front),at(porch.halfWidth,porch.back),at(-porch.halfWidth,porch.back)],h:porch.height},
  {id:'gagarin-bust',pts:[[bust.x-.4,bust.z-.4],[bust.x+.4,bust.z-.4],[bust.x+.4,bust.z+.4],[bust.x-.4,bust.z+.4]],h:2.4});
 return casters;
}
function forestEntries(trees){
 const sectors=new Map();
 for(const t of trees){
  const ix=Math.floor(t[0]/64),iz=Math.floor(t[1]/64),id='forest:'+ix+','+iz;
  if(!sectors.has(id))sectors.set(id,{id,cx:(ix+.5)*64,cz:(iz+.5)*64,kind:'forest',trees:[]});
  sectors.get(id).trees.push(t);
 }
 return [...sectors.values()];
}
function bridgeEntries(park){
 const road=park.bridges.find(b=>b.osm_id===27081408),f=bridgeFrame();
 return park.bridges.filter(b=>b.osm_id===176130545||b.osm_id===176130547).map(b=>{
  const side=Math.sign(f.local(...b.pts[0]).l),c=f.at(f.length/2,side*(bridgeSpec.roadWidth+bridgeSpec.walkWidth)/2);
  return {id:'bridge:'+b.osm_id,cx:c[0],cz:c[2],kind:'bridgeRails',pts:b.pts,width:bridgeSpec.walkWidth,side,road:road.pts[0]};
 });
}
function applyBridgeGround(cats,park){
 const f=bridgeFrame(),inner=bridgeSpec.roadWidth/2+.10,outer=bridgeSpec.roadWidth/2+bridgeSpec.walkWidth;
 const x0=Math.max(0,Math.floor((Math.min(f.a[0],f.b[0])-10-park.x0)/park.mpp)),x1=Math.min(park.w-1,Math.ceil((Math.max(f.a[0],f.b[0])+10-park.x0)/park.mpp));
 const z0=Math.max(0,Math.floor((f.a[1]-3-park.z0)/park.mpp)),z1=Math.min(park.h-1,Math.ceil((f.b[1]+3-park.z0)/park.mpp));
 for(let iz=z0;iz<=z1;iz++)for(let ix=x0;ix<=x1;ix++){
  const x=park.x0+(ix+.5)*park.mpp,z=park.z0+(iz+.5)*park.mpp,{s,l}=f.local(x,z),d=Math.abs(l),index=iz*park.w+ix;
  if(s<0||s>f.length||d>8.5)continue;
  const flags=cats[index]&64,cat=cats[index]&31;
  if(d<=outer+.20){
   const wall=Math.abs(d-outer)<.20||(s>1.8&&s<f.length-1.8&&Math.abs(d-inner)<.18);
   cats[index]=flags|(wall?13:d<inner?3:2);
  }else if(s>14&&s<f.length-5&&(cat===2||cat===3))cats[index]=flags|4;
 }
}
function Geometry(){this.data=[];}
Geometry.prototype.tri=function(a,b,c,color,mat){
 const u=b.map((v,i)=>v-a[i]),v=c.map((v,i)=>v-a[i]);
 let n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...n);
 if(l<1e-8)return;n=n.map(x=>x/l);
 for(const p of [a,b,c])this.data.push(...p,...n,...color,mat||0);
};
Geometry.prototype.quad=function(a,b,c,d,col,mat){this.tri(a,b,c,col,mat);this.tri(a,c,d,col,mat);};
Geometry.prototype.box=function(x,y,z,w,h,d,col,mat){
 const a=[x-w/2,y,z-d/2],b=[x+w/2,y,z-d/2],c=[x+w/2,y,z+d/2],e=[x-w/2,y,z+d/2];
 const up=p=>[p[0],p[1]+h,p[2]],p=[a,b,c,e];
 for(let i=0;i<4;i++)this.quad(p[(i+1)%4],p[i],up(p[i]),up(p[(i+1)%4]),col,mat);
 this.quad(up(a),up(e),up(c),up(b),col,mat);this.quad(a,b,c,e,col,mat);
};
Geometry.prototype.beam=function(a,b,r,col,mat,sides=6){
 const d=b.map((v,i)=>v-a[i]),len=Math.hypot(...d);if(len<1e-8)return;
 const t=d.map(v=>v/len),axis=Math.abs(t[1])<.9?[0,1,0]:[1,0,0];
 let u=[t[1]*axis[2]-t[2]*axis[1],t[2]*axis[0]-t[0]*axis[2],t[0]*axis[1]-t[1]*axis[0]],ul=Math.hypot(...u);u=u.map(v=>v/ul);
 const v=[t[1]*u[2]-t[2]*u[1],t[2]*u[0]-t[0]*u[2],t[0]*u[1]-t[1]*u[0]];
 const ring=(p,k)=>p.map((n,i)=>n+r*(u[i]*Math.cos(k*2*Math.PI/sides)+v[i]*Math.sin(k*2*Math.PI/sides)));
 for(let i=0;i<sides;i++)this.quad(ring(a,i),ring(a,i+1),ring(b,i+1),ring(b,i),col,mat);
};
function forest(g,e){
 const branches=new Geometry();
 let branchWidth=0;
 for(const [x,z,h,cr] of e.trees){
  const base=terrainHeight(x,z),height=h*.46,radius=.10+cr*.028;
  const seed=Math.sin(x*12.9898+z*78.233)*43758.5453,angle=(seed-Math.floor(seed))*Math.PI*2;
  const bark=Math.sin(x+z)>.72?[.54,.52,.46]:[.30,.25,.19];
  const lean=[Math.cos(angle)*.28,Math.sin(angle)*.28];
  const ring=(a,y,r)=>[x+Math.cos(a)*r+lean[0]*y/height,base+y,z+Math.sin(a)*r+lean[1]*y/height];
  for(let i=0;i<8;i++){
   const a=angle+i*Math.PI/4,b=angle+(i+1)*Math.PI/4;
   g.quad(ring(b,0,radius*1.25),ring(a,0,radius*1.25),ring(a,height,radius*.45),ring(b,height,radius*.45),bark,5);
  }
  const branchRadius=radius*.43;
  branchWidth=Math.max(branchWidth,2*branchRadius);
  for(let i=0;i<3;i++){
   const a=angle+i*Math.PI*2/3;
   branches.beam([x+lean[0]*.75,base+height*.75,z+lean[1]*.75],
    [x+Math.cos(a)*cr*.55,base+h*(.58+i*.055),z+Math.sin(a)*cr*.55],branchRadius,bark,5,5);
  }
 }
 // Both detail levels share the same trunk vertices and one GPU buffer.
 g.forestLod={trunkVertices:g.data.length/10,branchWidth};
 g.branchData=branches.data;
}
function bridgeRails(g,e){
 const f=bridgeFrame(),len=f.length,stone=[.56,.54,.48],white=[.86,.87,.82],inner=bridgeSpec.roadWidth/2+.10,outer=bridgeSpec.roadWidth/2+bridgeSpec.walkWidth;
 const at=(s,l,y)=>f.at(s,e.side*l,y),rise=s=>.025+bridgeSpec.walkRise*Math.min(1,s/bridgeSpec.rampLength,(len-s)/bridgeSpec.rampLength);
 // Both walks stay parallel to the road, including at the ends of the bridge.
 for(let s=0;s<len;s+=1.5){
  const end=Math.min(len,s+1.5);
  const shade=.93+.10*((Math.sin(s*14.3)+1)/2);
  g.quad(at(s,inner+.10,rise(s)),at(end,inner+.10,rise(end)),at(end,outer-.16,rise(end)),at(s,outer-.16,rise(s)),[.61,.59,.54].map(v=>v*shade),1);
 }
 for(const edge of [inner,outer]){
  const outside=edge===outer,start=outside?0:1.8,stop=outside?len:len-1.8,half=outside?.16:.10,top=outside?.34:.22;
  for(let s=start;s<stop;s+=1.5){
   const end=Math.min(stop,s+1.5);
   g.quad(at(s,edge-half,.02),at(end,edge-half,.02),at(end,edge-half,top),at(s,edge-half,top),stone,1);
   g.quad(at(end,edge+half,.02),at(s,edge+half,.02),at(s,edge+half,top),at(end,edge+half,top),stone,1);
   g.quad(at(s,edge-half,top),at(end,edge-half,top),at(end,edge+half,top),at(s,edge+half,top),white,1);
   g.beam(at(s,edge,1.01),at(end,edge,1.01),.032,white,2,6);
   g.beam(at(s,edge,top+.05),at(end,edge,top+.05),.020,white,2,5);
  }
  const pitch=outside?3.24:1.94;
  for(let base=start;base<stop;base+=pitch){
   const end=Math.min(stop,base+pitch);
   if(outside){
    // Rough stone pilasters and the light concrete cap extend beyond the panel.
    const width=Math.min(.40,end-base),l=edge-.012;
    const face=(s,y)=>at(s,l-.18,y);
    g.beam(at(base+width/2,l,.24),at(base+width/2,l,.94),.223,stone,1,4);
    g.quad(face(base,.88),face(base+width,.88),face(base+width,.98),face(base,.98),white,1);
   }else g.beam(at(base,edge,.22),at(base,edge,1.05),.032,white,2,5);
   // The road-facing railing has the same narrow overlapping hoops as the outer panels.
   const height=outside?.66:.63;
   for(let s=base+(outside?.58:.34);s<end-.23;s+=.62){
    const r=Math.min(.36,s-base,end-s);
    if(r<.19)continue;
    const arc=(angle,inset)=>at(s+(r-inset)*Math.cos(angle),edge,height+(.34-inset)*Math.sin(angle));
    for(let k=0;k<16;k++){
     const a=k*Math.PI/8,b=(k+1)*Math.PI/8;
     g.quad(arc(b,0),arc(a,0),arc(a,.025),arc(b,.025),white,2);
    }
   }
  }
 }
}
function edgeFrame(p,i){const a=p[i],b=p[(i+1)%p.length],len=Math.hypot(b[0]-a[0],b[1]-a[1]);return {a,b,len,ux:(b[0]-a[0])/len,uz:(b[1]-a[1])/len};}
function building(g,e){
 const p=e.pts,h=e.h,c=[e.cx,e.cz];
 let area=0;for(let i=0;i<p.length;i++)area+=p[i][0]*p[(i+1)%p.length][1]-p[(i+1)%p.length][0]*p[i][1];
 const sign=area>0?1:-1;
 for(let i=0;i<p.length;i++){
  const f=edgeFrame(p,i),a=f.a,b=f.b;if(!f.len)continue;
  g.quad([a[0],0,a[1]],[b[0],0,b[1]],[b[0],h,b[1]],[a[0],h,a[1]],C.cream,1);
  const at=(s,y,out=.025)=>[a[0]+f.ux*s+f.uz*out*sign,y,a[1]+f.uz*s-f.ux*out*sign];
  g.beam(at(0,.32),at(f.len,.32),.20,C.dark,2,4);
  g.beam(at(0,h),at(f.len,h),.18,C.trim,0,4);
  const levels=e.style==='colonnade'?[1.3,5.0]:[1.1];
  for(const y of levels)for(let s=1.1;s<f.len-1;s+=2.6){
   const w=Math.min(1.5,f.len-s-.4),top=Math.min(y+1.9,h-.45);
   g.quad(at(s,y),at(s+w,y),at(s+w,top),at(s,top),C.glass,3);
   g.beam(at(s,y,.06),at(s,top,.06),.055,C.trim,0,4);g.beam(at(s+w,y,.06),at(s+w,top,.06),.055,C.trim,0,4);
   g.beam(at(s,y,.06),at(s+w,y,.06),.07,C.trim,0,4);g.beam(at(s,top,.06),at(s+w,top,.06),.07,C.trim,0,4);
   g.beam(at(s+w*.5,y,.07),at(s+w*.5,top,.07),.035,C.trim,0,4);
  }
  if(i===0 && f.len>3){
   const mid=f.len*.5,w=.85;
   g.quad(at(mid-w,.12,.09),at(mid+w,.12,.09),at(mid+w,2.6,.09),at(mid-w,2.6,.09),C.glass,3);
   for(const side of [-1,1])g.beam(at(mid+side*w,.1,.12),at(mid+side*w,2.6,.12),.08,C.trim,0,4);
   g.beam(at(mid-w,2.6,.12),at(mid+w,2.6,.12),.08,C.trim,0,4);
   g.beam(at(mid,.1,.12),at(mid,2.6,.12),.04,C.trim,0,4);
   g.beam(at(mid-.12,.9,.16),at(mid-.12,1.25,.16),.025,C.gold,2);
  }
  if(e.style==='colonnade'){
   for(let s=.5;s<f.len;s+=3)g.beam(at(s,0,.55),at(s,h,.55),.19,C.trim,0,8);
   g.beam(at(0,4.1,.22),at(f.len,4.1,.22),.25,C.trim,0,4);
   g.beam(at(0,h+.8),at(f.len,h+.8),.06,C.trim,0,4);
   for(let s=0;s<f.len;s+=.65)g.beam(at(s,h),at(s,h+.8),.045,C.trim,0,4);
  } else {
   // Deep fascia and a raised roof, rather than a flat point-cloud slab.
   g.tri([a[0],h,a[1]],[c[0],h+1.7,c[1]],[b[0],h,b[1]],C.roof,4);
  }
  if(e.style==='colonnade')g.tri([a[0],h,a[1]],[c[0],h,c[1]],[b[0],h,b[1]],C.roof,4);
 }
}
// Four mapped corners keep both structures aligned with their real footprints.
function footprintPoint(p,u,v,y){
 const front=[p[0][0]*(1-u)+p[1][0]*u,p[0][1]*(1-u)+p[1][1]*u];
 const back=[p[3][0]*(1-u)+p[2][0]*u,p[3][1]*(1-u)+p[2][1]*u];
 return [front[0]*(1-v)+back[0]*v,y,front[1]*(1-v)+back[1]*v];
}
function bikeCafe(g,e){
 // The mapped west edge faces the bridge landing and the open plaza.
 const p=e.pts,at=(u,v,y)=>footprintPoint(p,u,v,y),wall=[.58,.38,.26],wood=[.19,.18,.18],roof=[.16,.17,.17],slate=[.22,.23,.23];
 for(const [u0,v0,u1,v1] of [[0,0,1,0],[1,0,1,1],[1,1,0,1],[0,1,0,0]])
  g.quad(at(u0,v0,0),at(u1,v1,0),at(u1,v1,3.35),at(u0,v0,3.35),wall,1);
 for(const v of [0,1])g.tri(at(0,v,3.35),at(.5,v,6.1),at(1,v,3.35),wood,1);
 g.quad(at(-.055,-.045,3.35),at(.5,-.045,6.35),at(.5,1.045,6.35),at(-.055,1.045,3.35),roof,4);
 g.quad(at(.5,-.045,6.35),at(1.055,-.045,3.35),at(1.055,1.045,3.35),at(.5,1.045,6.35),slate,4);
 for(const v of [-.045,1.045])for(const u of [-.055,.5,1.055]){
  const y=u===.5?6.35:3.35;
  g.beam(at(u,v,y),at(u,v===-.045?1.045:-.045,y),.07,C.dark,2,4);
 }
 const front=(u,y)=>at(u,-.012,y);
 // Horizontal timber courses and a dark sign fascia follow the supplied cafe photos.
 for(let y=.28;y<3.3;y+=.3)g.beam(front(0,y),front(1,y),.035,[.7,.48,.32],2,4);
 g.quad(front(.04,2.9),front(.95,2.9),front(.95,3.25),front(.04,3.25),C.dark,1);
 // Service windows, an open-looking doorway and a modest bicycle sign.
 for(const [u0,u1] of [[.08,.34],[.66,.94]]){
  g.quad(front(u0,1.05),front(u1,1.05),front(u1,2.72),front(u0,2.72),C.glass,3);
  for(const u of [u0,u1])g.beam(front(u,1.05),front(u,2.72),.055,C.trim,2,4);
  g.beam(front(u0,2.72),front(u1,2.72),.07,C.trim,2,4);
  g.beam(front((u0+u1)/2,1.05),front((u0+u1)/2,2.72),.035,C.trim,2,4);
 }
 g.quad(front(.405,.08),front(.595,.08),front(.595,2.95),front(.405,2.95),wood,1);
 const door=(u,y)=>at(u,-.02,y);
 for(const [u0,u1] of [[.425,.49],[.51,.575]]){
  g.quad(door(u0,.85),door(u1,.85),door(u1,2.62),door(u0,2.62),C.glass,3);
  for(const u of [u0,u1])g.beam(door(u,.12),door(u,2.85),.055,C.trim,2,4);
  g.beam(door(u0,.85),door(u1,.85),.05,C.trim,2,4);
  g.beam(door(u0,2.62),door(u1,2.62),.05,C.trim,2,4);
 }
 for(const u of [.405,.5,.595])g.beam(door(u,.08),door(u,2.95),.065,C.trim,2,4);
 g.beam(door(.405,2.95),door(.595,2.95),.09,C.trim,2,4);
 for(const u of [.485,.515])g.beam(door(u,1.1),door(u,1.45),.025,C.gold,2,4);
 g.beam(front(.09,3.05),front(.36,3.05),.12,C.dark,2,4);
 for(const u of [.15,.28])for(let i=0;i<12;i++){
  const a=i*Math.PI/6,b=(i+1)*Math.PI/6;
  g.beam(front(u+Math.cos(a)*.047,2.58+Math.sin(a)*.20),front(u+Math.cos(b)*.047,2.58+Math.sin(b)*.20),.018,C.trim,2,4);
 }
 g.beam(front(.15,2.58),front(.215,2.77),.018,C.trim,2,4);
 g.beam(front(.215,2.77),front(.28,2.58),.018,C.trim,2,4);
 // Two staggered rows fit ten parked bicycles on the shorter plaza frontage.
 const bikeSlots=[[.10,-.075],[.23,-.075],[.77,-.075],[.90,-.075],
  [.10,-.15],[.23,-.15],[.36,-.15],[.64,-.15],[.77,-.15],[.90,-.15]];
 bikeSlots.forEach(([u,v],i)=>{
  const q=(du,y)=>at(u+du,v,y),frame=i%3===0?[.56,.16,.20]:i%3===1?[.20,.35,.45]:[.25,.28,.22];
  for(const wheel of [-.055,.055])for(let k=0;k<12;k++){
   const a=k*Math.PI/6,b=(k+1)*Math.PI/6;
   g.beam(q(wheel+Math.cos(a)*.032,.42+Math.sin(a)*.34),q(wheel+Math.cos(b)*.032,.42+Math.sin(b)*.34),.018,C.dark,2,4);
  }
  g.beam(q(-.055,.42),q(-.018,.83),.026,frame,2,4);
  g.beam(q(-.018,.83),q(.012,.42),.026,frame,2,4);
  g.beam(q(.012,.42),q(-.055,.42),.026,frame,2,4);
  g.beam(q(-.018,.83),q(.055,.42),.025,frame,2,4);
  g.beam(q(.055,.42),q(.038,.87),.026,frame,2,4);
  g.beam(q(-.038,.87),q(.004,.87),.035,C.dark,2,4);
  g.beam(q(.025,.89),q(.065,.89),.033,C.dark,2,4);
 });
}
function tutCoffee(g,e){
 // The short west gable faces the bridge descent; the long timber wall faces the park.
 const at=(u,v,y)=>footprintPoint(e.pts,u,v,y);
 const cream=[.78,.78,.72],timber=[.23,.17,.14],roof=[.13,.14,.14],glass=[.11,.18,.20];
 const walls=[[0,0,1,0,cream],[1,0,1,1,timber],[1,1,0,1,timber],[0,1,0,0,timber]];
 for(const [u0,v0,u1,v1,color] of walls)
  g.quad(at(u0,v0,0),at(u1,v1,0),at(u1,v1,3.2),at(u0,v0,3.2),color,1);
 for(const v of [0,1])g.tri(at(0,v,3.2),at(.5,v,4.85),at(1,v,3.2),v===0?cream:timber,1);
 g.quad(at(-.07,-.035,3.18),at(.5,-.035,5),at(.5,1.035,5),at(-.07,1.035,3.18),roof,4);
 g.quad(at(.5,-.035,5),at(1.07,-.035,3.18),at(1.07,1.035,3.18),at(.5,1.035,5),[.18,.18,.17],4);
 for(let y=.3;y<3.2;y+=.32)
  for(const u of [-.012,1.012])g.beam(at(u,0,y),at(u,1,y),.025,[.34,.25,.20],2,4);
 const front=(u,y)=>at(u,-.022,y),pane=(u,y)=>at(u,-.03,y);
 g.quad(front(.29,.1),front(.71,.1),front(.71,2.72),front(.29,2.72),[.12,.12,.12],1);
 for(const [u0,u1] of [[.32,.49],[.51,.68]]){
  g.quad(pane(u0,.65),pane(u1,.65),pane(u1,2.55),pane(u0,2.55),glass,3);
  for(const u of [u0,u1])g.beam(pane(u,.12),pane(u,2.68),.045,[.55,.57,.55],2,4);
  g.beam(pane(u0,2.55),pane(u1,2.55),.05,[.55,.57,.55],2,4);
 }
 g.beam(pane(.29,2.72),pane(.71,2.72),.07,[.62,.63,.61],2,4);
 for(const u of [.485,.515])g.beam(pane(u,1.15),pane(u,1.45),.022,[.76,.72,.58],2,4);
 // Block lettering keeps the photographed "ТУТ" sign readable without a texture.
 const sign=(u,y)=>at(u,-.028,y),ink=[.08,.10,.10];
 for(const c of [.34,.66]){
  g.beam(sign(c-.075,4.03),sign(c+.075,4.03),.055,ink,2,4);
  g.beam(sign(c,4.03),sign(c,3.52),.055,ink,2,4);
 }
 g.beam(sign(.44,4.03),sign(.50,3.69),.052,ink,2,4);
 g.beam(sign(.56,4.03),sign(.50,3.69),.052,ink,2,4);
 g.beam(sign(.50,3.69),sign(.48,3.51),.052,ink,2,4);
 // A service window and horizontal boards distinguish the long park-side wall.
 const side=(v,y)=>at(1.018,v,y);
 g.quad(side(.47,1.03),side(.84,1.03),side(.84,2.57),side(.47,2.57),glass,3);
 for(const v of [.47,.84])g.beam(side(v,1.03),side(v,2.57),.065,[.52,.45,.37],2,4);
 g.beam(side(.47,2.57),side(.84,2.57),.07,[.52,.45,.37],2,4);
 g.box(...at(-.13,.14,.02),.62,2.25,.78,[.23,.38,.48],1);
}
function bridgeLanding(g){
 const a=bridgeLandingAxis[0],b=bridgeLandingAxis[1],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
 const dx=(b[0]-a[0])/length,dz=(b[1]-a[1])/length;
 const at=(s,l,y)=>{const x=a[0]+dx*s+dz*l,z=a[1]+dz*s-dx*l;return [x,y+terrainHeight(x,z),z];};
 const half=s=>3.2+.12*s,hash=(s,t,side)=>{const n=Math.sin(s*78.233+t*19.19+side*31.71)*43758.5453;return n-Math.floor(n);};
 // The bars cross only the two pedestrian shoulders, leaving the centre lane open.
 for(const side of [-1,1])for(let s=0;s<25;s+=2){
  const e=Math.min(s+2,25);
  g.quad(at(s,side*half(s),.025),at(e,side*half(e),.025),
   at(e,side*(half(e)+4.05),.025),at(s,side*(half(s)+4.05),.025),[.34,.34,.33],1);
 }
 for(const side of [-1,1])for(let s=1.3;s<25;s+=1.65){
  const inner=side*(half(s)+.12),outer=side*(half(s)+4.05);
  g.quad(at(s,inner,.055),at(s+.68,inner,.055),at(s+.68,outer,.055),at(s,outer,.055),[.84,.84,.81],1);
 }
 for(const side of [-1,1]){
  const inner=s=>half(s)+4.45,outer=s=>half(s)+(side>0?13-.08*s:12-.05*s);
  const soil=side>0?[.35,.32,.27]:[.31,.31,.24];
  for(let s=1.5;s<23.5;s+=2){
   const e=Math.min(s+2,23.5);
   g.quad(at(s,side*inner(s),.22),at(e,side*inner(e),.22),
    at(e,side*outer(e),.7),at(s,side*outer(s),.7),soil,1);
   g.quad(at(s,side*inner(s),0),at(e,side*inner(e),0),
    at(e,side*inner(e),.22),at(s,side*inner(s),.22),[.48,.46,.40],1);
   g.quad(at(e,side*outer(e),0),at(s,side*outer(s),0),
    at(s,side*outer(s),.7),at(e,side*outer(e),.7),[.44,.43,.38],1);
  }
  for(let s=1.5;s<23.5;s+=.8){
   const e=Math.min(s+.8,23.5),in0=side*inner(s),in1=side*inner(e),out0=side*outer(s),out1=side*outer(e);
   g.beam(at(s,in0,.20),at(e,in1,.20),.16,[.51,.49,.43],2,5);
   g.beam(at(s,out0,.52),at(e,out1,.52),.17,[.48,.46,.40],2,5);
   g.beam(at(s,side*(inner(s)+.55),.42),at(e,side*(inner(e)+.55),.42),.19,[.16,.31,.13],2,5);
  }
  for(let s=3;s<22;s+=1.25)for(let t=.18;t<.95;t+=.19){
   const l=inner(s)+(outer(s)-inner(s))*t,q=at(s,side*l,.22+.48*t),h=hash(s,t,side);
   if(h<.38){
    const stone=side>0?[.52,.49,.45]:[.50,.48,.42];
    g.box(q[0],q[1],q[2],.35+h*.65,.14+h*.24,.38+h*.45,stone,1);
   }else if(h<.59){
    g.box(q[0],q[1],q[2],.48,.56,.52,side>0?[.38,.48,.35]:[.25,.42,.20],1);
   }else{
    g.beam(q,at(s,side*l,q[1]+.5),.025,[.22,.38,.17],2,4);
    g.box(q[0],q[1]+.42,q[2],.36,.20,.36,
     side>0?(h>.78?[.82,.81,.75]:[.67,.41,.47]):(h>.78?[.87,.58,.16]:[.76,.73,.20]),1);
   }
  }
  for(const s of [5,10,16,21]){
   const q=at(s,side*(outer(s)-1.7),.62),t=hash(s,1,side);
   g.box(q[0],q[1],q[2],1.4+t*.6,1.0+t*.7,1.4+t*.6,[.20+t*.08,.34+t*.10,.17],1);
  }
  if(side<0){
   for(let i=0;i<8;i++){
    const s=8+i*.65,q=at(s,side*(outer(s)-2.8+(i%3)*.42),.55);
    g.box(q[0],q[1],q[2],.65+(i%2)*.25,.42+(i%4)*.18,.6,[.55,.53,.48],1);
   }
  }else{
   const c=at(10,inner(10)+3.5,.48);
   for(let i=0;i<9;i++){
    const theta=i*2*Math.PI/9,tip=[c[0]+Math.cos(theta)*1.35,1.12,c[2]+Math.sin(theta)*1.35];
    g.beam(c,tip,.12,[.33,.47,.42],2,5);
   }
  }
 }
}
function plazaStage(g,e){
 // The western edge turns slightly toward the bridge; the open arch faces it.
 const p=e.pts;
 const at=(u,v,y)=>footprintPoint(p,u,v,y),fascia=[.57,.60,.30],red=[.55,.12,.10];
 g.quad(at(0,0,1.05),at(1,0,1.05),at(1,1,1.05),at(0,1,1.05),C.dark,1);
 for(const [u0,v0,u1,v1] of [[0,0,1,0],[1,0,1,1],[1,1,0,1],[0,1,0,0]])
  g.quad(at(u0,v0,.08),at(u1,v1,.08),at(u1,v1,1.05),at(u0,v0,1.05),fascia,1);
 // Red backdrop and pale lower banner sit behind an open arched canopy.
 g.quad(at(.07,.85,1.08),at(.93,.85,1.08),at(.93,.85,5.25),at(.07,.85,5.25),red,1);
 g.quad(at(.07,.846,1.14),at(.93,.846,1.14),at(.93,.846,1.85),at(.07,.846,1.85),fascia,1);
 for(let i=0;i<12;i++){
  const a=i*Math.PI/6;
  g.beam(at(.28+Math.cos(a)*.07,.83,3.75+Math.sin(a)*.74),at(.28+Math.cos(a+.18)*.07,.83,3.75+Math.sin(a+.18)*.74),.035,C.gold,2,4);
 }
 for(const y of [4.15,3.72,3.28])g.beam(at(.43,.83,y),at(y===4.15?.79:.70,.83,y),.055,C.trim,2,4);
 const arch=(u,v)=>at(u,v,1.08+6.65*Math.pow(Math.max(0,Math.sin(Math.PI*u)),.78));
 for(const v of [-.06,.25,.55,.92]){
  for(let i=0;i<32;i++)g.beam(arch(i/32,v),arch((i+1)/32,v),.11,C.dark,2,6);
  for(const u of [0,1])g.beam(at(u,v,1.05),arch(u,v),.10,C.steel,2,6);
 }
 for(const u of [.08,.24,.5,.76,.92])g.beam(arch(u,-.06),arch(u,.92),.09,C.steel,2,6);
 for(const u of [.12,.88])for(let i=0;i<7;i++){
  const a=u+i*.018,b=a+.012;
  g.quad(arch(a,-.04),arch(b,-.04),arch(b,.91),arch(a,.91),i%2?C.steel:C.trim,4);
 }
 g.quad(at(.965,.32,1.05),at(.965,.91,1.05),at(.965,.91,4.7),at(.965,.32,4.7),C.steel,1);
}
function bumper(g,e){
 const p=e.pts,c=[e.cx,e.cz],h=4.2;
 for(let i=0;i<p.length;i++){
  const a=p[i],b=p[(i+1)%p.length];
  g.tri([a[0],.16,a[1]],[b[0],.16,b[1]],[c[0],.16,c[1]],C.dark);
  g.beam([a[0],0,a[1]],[a[0],h,a[1]],.13,C.steel,2);
  g.beam([a[0],h,a[1]],[b[0],h,b[1]],.15,C.steel,2);
  g.tri([a[0],h,a[1]],[c[0],h+1.8,c[1]],[b[0],h,b[1]],i%2?C.red:C.trim,4);
  const f=edgeFrame(p,i);
  for(let s=0;s<f.len;s+=2.2){const x=a[0]+f.ux*s,z=a[1]+f.uz*s;g.beam([x,0,z],[x,1,z],.045,C.steel,2);}
  g.beam([a[0],1,a[1]],[b[0],1,b[1]],.05,C.steel,2);
 }
 // Cars are intentionally static, on the existing non-walkable ride footprint.
 for(let i=0;i<6;i++){
  const a=i*Math.PI/3,x=e.cx+Math.cos(a)*3,z=e.cz+Math.sin(a)*2;
  g.box(x,.25,z,1.4,.4,2.1,i%2?C.red:[.15,.37,.57],2);
  g.box(x,.66,z,.9,.35,1,C.dark,0);g.beam([x,.3,z],[x,3.9,z],.025,C.steel,2);
 }
}
function carousel(g,e){
 const r=Math.min(...e.pts.map(p=>Math.hypot(p[0]-e.cx,p[1]-e.cz)))*.9,x=e.cx,z=e.cz;
 g.beam([x,.1,z],[x,4.6,z],.25,C.gold,2,10);
 for(let i=0;i<32;i++){
  const a=i*Math.PI/16,b=(i+1)*Math.PI/16,at=(t,rr,y)=>[x+Math.cos(t)*rr,y,z+Math.sin(t)*rr];
  g.tri([x,.2,z],at(b,r,.2),at(a,r,.2),C.roof,4);
  g.quad(at(a,r,.1),at(b,r,.1),at(b,r,.35),at(a,r,.35),C.gold,2);
  g.tri(at(a,r,3.3),[x,4.6,z],at(b,r,3.3),i%4<2?C.trim:C.red,4);
  g.quad(at(a,r,3.05),at(b,r,3.05),at(b,r,3.3),at(a,r,3.3),C.gold,2);
  if(i%4===0){
   const q=at(a,r*.68,.4);g.beam(q,[q[0],3.3,q[2]],.045,C.gold,2);
   // Small stylized horses: body, neck, head and legs.
   g.box(q[0],1.0,q[2],.32,.35,.85,C.trim,0);
   g.beam([q[0],1.15,q[2]-.3],[q[0],1.65,q[2]-.42],.14,C.trim,0);
   g.box(q[0],1.5,q[2]-.55,.24,.2,.4,C.trim,0);
   for(const dx of [-.13,.13])for(const dz of [-.27,.27])g.beam([q[0]+dx,.58,q[2]+dz],[q[0]+dx,1.05,q[2]+dz],.055,C.trim,0);
  }
 }
}
function coaster(g,e){
 const xs=e.pts.map(p=>p[0]),zs=e.pts.map(p=>p[1]),rx=(Math.max(...xs)-Math.min(...xs))/2-2,rz=(Math.max(...zs)-Math.min(...zs))/2-2;
 const track=t=>{const a=t*Math.PI*2;return [e.cx+Math.cos(a)*rx,2.1+8*Math.pow((1+Math.sin(a))/2,2)+2*Math.sin(a*2)**2,e.cz+Math.sin(a)*rz];};
 const n=160;
 for(let i=0;i<n;i++){
  const a=track(i/n),b=track((i+1)/n),dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz)||1,nx=-dz/len,nz=dx/len;
  for(const side of [-1,1])g.beam([a[0]+nx*.45*side,a[1],a[2]+nz*.45*side],[b[0]+nx*.45*side,b[1],b[2]+nz*.45*side],.10,C.red,2);
  g.beam([a[0],a[1]-.35,a[2]],[b[0],b[1]-.35,b[2]],.13,C.red,2);
  if(i%2===0)g.beam([a[0]+nx*.5,a[1],a[2]+nz*.5],[a[0]-nx*.5,a[1],a[2]-nz*.5],.065,C.red,2,4);
  if(i%10===0){
   g.beam([a[0]+nx*1.5,.1,a[2]+nz*1.5],a,.11,C.steel,2);
   g.beam([a[0]-nx*1.5,.1,a[2]-nz*1.5],a,.11,C.steel,2);
   g.box(a[0],0,a[2],1,.25,1,C.cream,1);
  }
 }
 // Low station canopy; exact hidden track layout is not available in the reference.
 const q=track(.75);g.box(q[0],0,q[2],9,.35,4,C.cream,1);
 for(const dx of [-4,4])for(const dz of [-1.6,1.6])g.beam([q[0]+dx,.35,q[2]+dz],[q[0]+dx,3,q[2]+dz],.09,C.steel,2);
 g.box(q[0],3,q[2],9,.18,4,C.red,2);
}
function rideRadius(e){return Math.min(...e.pts.map(p=>Math.hypot(p[0]-e.cx,p[1]-e.cz)))*.67;}
function deckAndRail(g,e){
 const c=[e.cx,e.cz],p=e.pts;
 for(let i=0;i<p.length;i++){
  const a=p[i],b=p[(i+1)%p.length],f=edgeFrame(p,i);
  g.tri([a[0],.12,a[1]],[b[0],.12,b[1]],[c[0],.12,c[1]],C.dark,0);
  if(!f.len)continue;
  for(let s=0;s<=f.len;s+=2.5){const x=a[0]+f.ux*s,z=a[1]+f.uz*s;g.beam([x,.12,z],[x,1,z],.045,C.steel,2,4);}
  // Leave the middle of the first edge open for the entrance.
  if(i===0&&f.len>3){
   const m=f.len*.5,at=s=>[a[0]+f.ux*s,.93,a[1]+f.uz*s];
   g.beam(at(0),at(m-1.1),.045,C.steel,2,4);
   g.beam(at(m+1.1),at(f.len),.045,C.steel,2,4);
  }else g.beam([a[0],.93,a[1]],[b[0],.93,b[1]],.045,C.steel,2,4);
 }
}
function spinner(g,e){
 deckAndRail(g,e);
 const x=e.cx,z=e.cz,r=Math.max(2,rideRadius(e)*.72),arms=e.id==='r25'?6:8;
 g.box(x,.13,z,1.7,.35,1.7,C.cream,1);
 g.beam([x,.45,z],[x,1.3,z],.35,C.steel,2,10);
 for(let i=0;i<arms;i++){
  const a=i*Math.PI*2/arms,ux=Math.cos(a),uz=Math.sin(a),px=x+ux*r,pz=z+uz*r;
  g.beam([x,1.05,z],[px,.8,pz],.11,C.steel,2);
  g.box(px,.34,pz,1.2,.42,.86,i%2?C.cream:C.red,2);
  g.box(px,.77,pz,.85,.38,.16,C.dark,0);
  g.beam([px-uz*.35,.75,pz+ux*.35],[px+uz*.35,.75,pz-ux*.35],.04,C.trim,2,4);
 }
}
function train(g,e){
 const x=e.cx,z=e.cz,xs=e.pts.map(p=>p[0]),zs=e.pts.map(p=>p[1]);
 const rx=(Math.max(...xs)-Math.min(...xs))*.39,rz=(Math.max(...zs)-Math.min(...zs))*.39,n=64;
 const at=(t,side)=>{const a=t*Math.PI*2,r=side?1.06:.94;
  return [x+Math.cos(a)*rx*r,.55+.28*Math.sin(a*2),z+Math.sin(a)*rz*r];};
 for(let i=0;i<n;i++){
  for(const side of [0,1])g.beam(at(i/n,side),at((i+1)/n,side),.075,C.steel,2,4);
  if(i%2===0)g.beam(at(i/n,0),at(i/n,1),.055,C.cream,1,4);
  if(i%8===0){const q=at(i/n,0);g.beam([q[0],.1,q[2]],q,.065,C.steel,2,4);}
 }
 for(let i=0;i<4;i++){
  const q=at(.60+i*.028,0),a=(.60+i*.028)*Math.PI*2;
  g.box(q[0],.55,q[2],1.25,.54,.85,i%2?C.cream:C.red,2);
  g.beam([q[0],1.09,q[2]],[q[0],1.47,q[2]],.04,C.steel,2,4);
  g.box(q[0],1.47,q[2],1.35,.10,.93,C.roof,2);
 }
}
function swingTower(g,e){
 deckAndRail(g,e);
 const x=e.cx,z=e.cz,r=Math.max(2,rideRadius(e)*.78),h=10.5;
 g.beam([x,.12,z],[x,h,z],.27,C.steel,2,10);
 g.box(x,h-.4,z,1.5,.45,1.5,C.red,2);
 for(let i=0;i<10;i++){
  const a=i*Math.PI/5,ux=Math.cos(a),uz=Math.sin(a),sx=x+ux*r,sz=z+uz*r;
  g.beam([x,h-.4,z],[sx,h-.8,sz],.075,C.trim,2);
  for(const offset of [-.18,.18])g.beam([sx-uz*offset,h-.8,sz+ux*offset],[sx-uz*offset*1.8,5.2,sz+ux*offset*1.8],.015,C.steel,2,4);
  g.box(sx,4.9,sz,.8,.32,.5,i%2?C.cream:C.red,2);
 }
}
function pendulum(g,e){
 deckAndRail(g,e);
 const x=e.cx,z=e.cz,r=Math.max(2,rideRadius(e)*.58),h=9.4;
 for(const side of [-1,1]){
  const px=x+side*r;
  g.beam([px,.12,z-r*.62],[px,h,z],.13,C.steel,2);
  g.beam([px,.12,z+r*.62],[px,h,z],.13,C.steel,2);
 }
 g.beam([x-r,h,z],[x+r,h,z],.19,C.red,2);
 g.beam([x,h,z],[x,3,z],.16,C.steel,2);
 g.box(x,2.7,z,r*1.25,.52,.9,C.red,2);
 for(let i=-2;i<=2;i++){
  const px=x+i*r*.22;
  g.box(px,3.18,z,.44,.32,.24,C.dark,0);
  g.beam([px,3.2,z-.4],[px,3.65,z-.4],.035,C.trim,2,4);
 }
}
function build(e){
 const g=new Geometry();({facadeSector:Facades.buildSector,approachWall:Facades.buildApproachWall,eastCourts:EastCourts.build,administration:Administration.build,rinkSite:RinkSite.build,shoreRoof:ShoreRoof.build,planetarium:Planetarium.build,gagarinBust:Planetarium.buildBust,islandDetail:Island.build,outingShore:OutingMeshes.buildShore,outingLights:OutingMeshes.buildLights,outingHorizon:OutingMeshes.buildHorizon,outingParking:OutingMeshes.buildParking,zooEnclosure:(g,e)=>Zoo.enclosure(g,e,SafariAvenue.label),suspensionBridge:Suspension.build,khutorokAnnex:KhutorokLane.annexMesh,khutorokTealHut:KhutorokLane.hutMesh,khutorokVineShed:KhutorokLane.shedMesh,khutorokServiceLane:KhutorokLane.laneMesh,gardenStairJunction:GardenJunction.build,gardenKiosk:GardenJunction.kiosk,gardenPavilion:GardenJunction.pavilionMesh,yeseninGarden:YeseninGarden.build,khutorok:Khutorok.building,khutorokTerrace:Khutorok.terrace,khutorokJunction:Khutorok.junction,picnicBackdrop:AvenuePicnic.backdrop,picnicKiosks:AvenuePicnic.kiosks,picnicAvenue:AvenuePicnic.avenue,plazaBarriers:ScannedLandmarks.plazaBarriers,yesenin:ScannedLandmarks.sculpture,yeseninSite:ScannedLandmarks.site,building,bikeCafe,tutCoffee,bridgeLanding,plazaStage,bumper,carousel,coaster,spinner,train,swingTower,pendulum,forest,bridgeRails,ticketOffice:TicketOffice.build,transylvania:Transylvania.build,upsideDownHouse:UpsideDownHouse.build,policePost:HouseSurroundings.cabin,shoreTicket:HouseSurroundings.cabin,shoreMooring:HouseSurroundings.mooring,venueGroup:(g,e)=>e.members.forEach(member=>member.kind==='train'?train(g,member):Venues.build(g,member)),veranda:Veranda.main,verandaGazebo:Veranda.gazebo,carCarousel:CentralAlley.carCarousel,toyCarousel:CentralAlley.toyCarousel,weddingCarousel:(g,e)=>CentralAlley.weddingCarousel(g,e,e.part),kiddieCarousel:CentralAlley.kiddieCarousel,airTrack:CentralAlley.airTrack,serviceKiosk:CentralAlley.serviceKiosk,centralWest:CentralAlley.westGarden,mainAvenue:CentralAlley.mainGarden,foodStalls:SafariAvenue.foodStalls,safariGate:SafariAvenue.safariGate,safariAvenue:SafariAvenue.avenueDetails,terracePavilion:AvenueJunction.terrace,shootingGallery:AvenueJunction.shootingGallery,playground:AvenueJunction.playground,avenueJunction:AvenueJunction.junction,alleyCafe:CentralAlley.cafe,arcade:CentralAlley.arcade,rideBooth:CentralAlley.booth,centralAlley:CentralAlley.avenue}[e.kind])(g,e);
 if(e.kind==='upsideDownHouse')HouseSurroundings.stairs(g,e);
 let data;
 if(g.branchData){
  data=new Float32Array(g.data.length+g.branchData.length);
  data.set(g.data);
  data.set(g.branchData,g.data.length);
 }else{
  data=new Float32Array(g.data);
 }
 let radius=0;
 for(let i=0;i<data.length;i+=10)radius=Math.max(radius,Math.hypot(data[i]-e.cx,data[i+1]-5,data[i+2]-e.cz));
 return {data,n:data.length/10,center:[e.cx,5,e.cz],radius,forestLod:g.forestLod};
}
const api={zoo:Zoo,suspension:Suspension,planetarium:Planetarium,shoreRoof:ShoreRoof,Geometry,entries,facadeEntries,alleyEdge:Facades.alleyEdge,modelFootprint,shadowCasters,forestEntries,bridgeEntries,bridgeFrame,bridgeSpec,bridgeWalkRise,applyBridgeGround,build,buildingIds,rideIds,landingZone,terrainHeight,terrainSpec,verandaClearsTree:Veranda.clearsTree,centralClearsTree:(x,z)=>Administration.clearsTree(x,z)||ShoreRoof.inForecourt(x,z)||Planetarium.clearsTree(x,z)||Island.clearsTree(x,z)||Outing.clearsTree(x,z)||Zoo.clearsTree(x,z)||Suspension.clearsTree(x,z)||KhutorokLane.clearsTree(x,z)||GardenJunction.clearsTree(x,z)||YeseninGarden.clearsTree(x,z)||Khutorok.clearsTree(x,z)||ScannedLandmarks.clearsTree(x,z)||AvenuePicnic.clearsTree(x,z)||CentralAlley.clearsTree(x,z)||AvenueTrain.clearsTree(x,z)||AvenueJunction.clearsTree(x,z)||SafariAvenue.clearsTree(x,z),safariReplacesFence:SafariAvenue.replacesFence,centralTrees:CentralAlley.trees.concat(AvenueJunction.trees,SafariAvenue.trees,AvenueJunction.extraTrees,AvenuePicnic.trees,Khutorok.trees,YeseninGarden.trees,GardenJunction.trees,KhutorokLane.trees)};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkMeshes=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-stroller.js ===
// A solid, reference-shaped pram. Local ground is y=0; forward is -z.
(function(root){
'use strict';
const spec={length:1.10,width:.58,axle:.58*.38,wheels:[{z:-1.10*.36,radius:1.10*.065,front:true},{z:1.10*.19,radius:1.10*.08,front:false}]};
const C={cloth:[.80,.80,.75],lining:[.35,.38,.36],dark:[.095,.115,.115],metal:[.30,.34,.34],rubber:[.075,.085,.085],rim:[.39,.43,.43],seam:[.52,.55,.52]};
function tube(g,a,b,r,col=C.metal,mat=2,n=8){
 const d=b.map((v,i)=>v-a[i]),len=Math.hypot(...d),t=d.map(v=>v/len),axis=Math.abs(t[1])<.9?[0,1,0]:[1,0,0];
 let u=[t[1]*axis[2]-t[2]*axis[1],t[2]*axis[0]-t[0]*axis[2],t[0]*axis[1]-t[1]*axis[0]],ul=Math.hypot(...u);u=u.map(v=>v/ul);
 const v=[t[1]*u[2]-t[2]*u[1],t[2]*u[0]-t[0]*u[2],t[0]*u[1]-t[1]*u[0]],ring=(p,k)=>p.map((x,i)=>x+r*(u[i]*Math.cos(k*Math.PI*2/n)+v[i]*Math.sin(k*Math.PI*2/n)));
 for(let k=0;k<n;k++){const p=ring(a,k),q=ring(a,k+1),s=ring(b,k),t=ring(b,k+1);g.quad(p,q,t,s,col,mat);g.tri(a,q,p,col,mat);g.tri(b,s,t,col,mat);}
}
function rounded(hw,z0,z1,r,y){const p=[];for(const [x,z,a] of [[hw-r,z1-r,0],[-hw+r,z1-r,Math.PI/2],[-hw+r,z0+r,Math.PI],[hw-r,z0+r,Math.PI*1.5]])for(let i=0;i<=5;i++){const t=a+i*Math.PI/10;p.push([x+Math.cos(t)*r,y,z+Math.sin(t)*r]);}return p;}
function connect(g,a,b,col,mat){for(let i=0;i<a.length;i++){const j=(i+1)%a.length;g.quad(a[i],a[j],b[j],b[i],col,mat);}}
function cap(g,ring,col,mat){const c=ring.reduce((a,p)=>a.map((x,i)=>x+p[i]/ring.length),[0,0,0]);for(let i=0;i<ring.length;i++)g.tri(c,ring[i],ring[(i+1)%ring.length],col,mat);}
function softBox(g,hw,z0,z1,r,y0,y1,col){const a=rounded(hw*.92,z0+.015,z1-.015,r,y0),b=rounded(hw,z0,z1,r,y1);connect(g,a,b,col,17);cap(g,a,col,17);cap(g,b,col,17);}
function piping(g,ring,r=.004,col=C.seam){for(let i=0;i<ring.length;i++)tube(g,ring[i],ring[(i+1)%ring.length],r,col,17,4);}
function ellipsoid(g,c,r,col,mat=17){const at=(i,j)=>{const a=i*Math.PI/6,b=-Math.PI/2+j*Math.PI/6;return [c[0]+Math.cos(a)*Math.cos(b)*r[0],c[1]+Math.sin(b)*r[1],c[2]+Math.sin(a)*Math.cos(b)*r[2]];};for(let j=0;j<6;j++)for(let i=0;i<12;i++)g.quad(at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1),col,mat);}
function donut(g,r,halfWidth,bulge,col,mat=18,at=p=>p,n=32,m=8){const p=(i,j)=>{const a=i*Math.PI*2/n,b=j*Math.PI*2/m,rad=r-bulge+Math.sin(b)*bulge;return at([Math.cos(b)*halfWidth,Math.cos(a)*rad,Math.sin(a)*rad]);};for(let i=0;i<n;i++)for(let j=0;j<m;j++)g.quad(p(i,j),p(i+1,j),p(i+1,j+1),p(i,j+1),col,mat);}
function body(g){
 // Four complete surfaces form the fabric-sided carrycot and its dark interior.
 const bottom=rounded(.225,-.405,.245,.085,.465),band=rounded(.243,-.429,.268,.09,.545),top=rounded(.260,-.445,.285,.10,.745),inner=rounded(.240,-.425,.265,.085,.725),floor=rounded(.215,-.397,.232,.075,.580);
 connect(g,bottom,band,C.dark,17);connect(g,band,top,C.cloth,17);connect(g,top,inner,[.88,.87,.81],17);connect(g,inner,floor,C.lining,17);cap(g,bottom,C.dark,17);cap(g,floor,C.lining,17);piping(g,top,.006,[.70,.72,.67]);
 // A neutral folded cover fills the foot end; no photographed person is used.
 softBox(g,.220,-.025,.265,.075,.665,.702,[.73,.74,.68]);
 for(const z of [.10,.19])tube(g,[-.19,.708,z],[.19,.708,z+.008],.0025,[.62,.64,.59],17,4);
 // Rounded canopy, lined inside and joined around all four boundaries.
 const hood=(u,j,inside=false)=>{const a=j*Math.PI/16,dy=.065+.335*Math.sin(u*Math.PI/2),w=inside?.247:.255;return [Math.cos(a)*w,.735+Math.sin(a)*dy-(inside?.008:0),-.445+.535*u];};
 for(let i=0;i<8;i++)for(let j=0;j<16;j++){const a=i/8,b=(i+1)/8;g.quad(hood(a,j),hood(b,j),hood(b,j+1),hood(a,j+1),C.cloth,17);g.quad(hood(a,j,true),hood(a,j+1,true),hood(b,j+1,true),hood(b,j,true),[.47,.50,.46],17);}
 for(const u of [0,1])for(let j=0;j<16;j++)g.quad(hood(u,j),hood(u,j+1),hood(u,j+1,true),hood(u,j,true),C.seam,17);
 for(const j of [0,16])for(let i=0;i<8;i++)g.quad(hood(i/8,j),hood(i/8,j,true),hood((i+1)/8,j,true),hood((i+1)/8,j),C.seam,17);
 for(const u of [.32,.66,1])for(let j=0;j<16;j++)tube(g,hood(u,j),hood(u,j+1),u===1?.006:.0028,u===1?[.68,.70,.65]:[.73,.74,.69],17,4);
 // Crossed chassis, carrycot mounts and a foam-covered push handle.
 for(const side of [-1,1]){const x=side*.205;
  tube(g,[x,.12,-.396],[x,.59,.195],.012);tube(g,[x,.11,.209],[x,.63,-.240],.013);
  tube(g,[x,.20,-.30],[side*spec.axle,spec.wheels[0].radius+.145,-.396],.013);
  tube(g,[x,.57,-.260],[x,.57,.220],.012);tube(g,[x,.43,.16],[side*.245,.985,.475],.014);
  tube(g,[side*.245,.985,.475],[side*.210,1.005,.505],.015,C.dark,18);
  for(const z of [-.25,.19])tube(g,[x,.545,z],[x,.625,z],.023,C.dark,18);
  tube(g,[side*spec.axle,.088,.209],[x,.23,.16],.011);
 }
 tube(g,[-.21,1.005,.505],[.21,1.005,.505],.023,C.dark,18,12);
 tube(g,[-spec.axle,.088,.209],[spec.axle,.088,.209],.012);
 tube(g,[-.20,.36,-.20],[.20,.36,-.20],.010);
 // Lower basket and the soft bag hanging on the parent side.
 softBox(g,.190,-.235,.215,.065,.205,.360,C.dark);piping(g,rounded(.190,-.235,.215,.065,.360),.005,[.16,.19,.18]);
 softBox(g,.150,.338,.448,.035,.525,.785,[.12,.15,.145]);
 tube(g,[-.15,.769,.454],[.15,.769,.454],.003,[.51,.54,.49],2,4);
 for(const x of [-.11,.11])tube(g,[x,.785,.402],[x,.96,.475],.007,C.dark,17,6);
 // Small wooden ring and bead preserve the original hanging accessory.
 tube(g,[.12,.60,.454],[.12,.36,.463],.0025,[.38,.28,.20],17,4);
 donut(g,.027,.0045,.0045,[.54,.36,.23],7,p=>[.12+p[1],.333+p[2],.463+p[0]],16,6);
 ellipsoid(g,[.12,.292,.463],[.012,.018,.012],[.79,.72,.57],7);
}
function wheel(g,r){
 donut(g,r,.025,.012,C.rubber);
 tube(g,[-.018,0,0],[.018,0,0],r-.022,[.15,.18,.18],18,32);
 for(const side of [-1,1]){for(let i=0;i<5;i++){const a=i*Math.PI*2/5;tube(g,[side*.021,0,0],[side*.021,Math.cos(a)*(r-.029),Math.sin(a)*(r-.029)],.0033,C.rim,2,6);}
  tube(g,[side*.023,0,0],[side*.030,0,0],.013,[.56,.59,.56],2,12);
 }
}
function fork(g){
 tube(g,[0,.070,.018],[0,.145,0],.011);
 for(const x of [-.034,.034]){tube(g,[x,0,0],[x,.070,.018],.008,C.dark,18);tube(g,[x,.070,.018],[0,.070,.018],.008,C.dark,18);}
}
function finish(g){const data=new Float32Array(g.data);return {data,n:data.length/10,center:[0,.60,0],radius:1.1};}
function build(Geometry){const make=fn=>{const g=new Geometry();fn(g);return finish(g);};return {body:make(body),frontFork:make(fork),frontWheel:make(g=>wheel(g,spec.wheels[0].radius)),rearWheel:make(g=>wheel(g,spec.wheels[1].radius))};}
function wheelPose(wheel,side,steer,travel,rolling=true){const a=wheel.front?steer*.35:0,b=rolling?-travel/wheel.radius:0,c=Math.cos(a),s=Math.sin(a),p=Math.cos(b),q=Math.sin(b);return [c,0,s,0,-s*q,p,c*q,0,-s*p,-q,c*p,0,side*spec.axle,wheel.radius,wheel.z,1];}
const api={spec,build,wheelPose};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkStroller=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-atmosphere.js ===
// Procedural daylight and tree shade; no external textures or render targets.
(function (root) {
  'use strict';
  const glsl = `
    const vec3 SUN = normalize(vec3(-.45,.82,-.32));
    float skyHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float skyNoise(vec2 p){
      vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(skyHash(i),skyHash(i+vec2(1,0)),f.x),
        mix(skyHash(i+vec2(0,1)),skyHash(i+vec2(1,1)),f.x),f.y);
    }
    vec3 daylightSky(vec3 ray,float time){
      float elevation=max(ray.y,0.);
      vec3 c=mix(vec3(.76,.83,.89),vec3(.23,.48,.75),pow(elevation,.55));
      float sun=max(dot(ray,SUN),0.);
      c+=vec3(1.,.85,.58)*(.09*pow(sun,5.)+.11*pow(sun,16.)+.65*pow(sun,900.));
      vec2 p=ray.xz/(elevation+.28)*2.1+vec2(time*.0015,0.);
      float cloud=.57*skyNoise(p)+.28*skyNoise(p*2.03)+.15*skyNoise(p*4.07);
      float cover=smoothstep(.55,.76,cloud)*smoothstep(.01,.16,elevation);
      return mix(c,vec3(.94,.95,.94),cover*.76);
    }
    vec3 aerialFogColor(vec3 ray,float day,vec3 baseBg){
      float el=max(ray.y,0.);
      vec3 horizon=mix(vec3(.76,.83,.89),vec3(.48,.66,.84),smoothstep(0.,.28,el));
      float sun=max(dot(ray,SUN),0.);
      horizon+=vec3(1.,.87,.62)*(.12*pow(sun,5.)+.14*pow(sun,24.));
      return mix(baseBg,horizon,day);
    }
    float aerialFogFactor(float dist,float nearD,float farD){
      float start=nearD*.45;
      float t=clamp((dist-start)/max(farD-start,1.),0.,1.);
      float s=t*t*(3.-2.*t);
      return clamp(s*.84+t*t*.16,0.,1.);
    }
  `;
  const skyVS = `#version 300 es
    out vec2 vScreen;
    void main(){
      vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
      vScreen=p*2.-1.;gl_Position=vec4(vScreen,1.,1.);
    }
  `;
  const skyFS = `#version 300 es
    precision highp float;
    in vec2 vScreen;
    uniform vec3 uForward,uRight,uUp;
    uniform float uAspect,uTanFov,uTime;
    out vec4 o;
    ${glsl}
    // The shared palette stage is appended before main by the renderer.
  `;

  // A deterministic leaf cluster with clear space between leaves. Mipmaps turn
  // those gaps into coverage at distance, avoiding a repeating screen-space grid.
  function foliageMask(size = 128) {
    const data = new Uint8Array(size * size * 2);
    let seed = 4721;
    const random = () => {
      seed = Math.imul(seed, 1664525) + 1013904223 | 0;
      return (seed >>> 0) / 4294967296;
    };
    for (let i = 0; i < 180; i++) {
      const radius = Math.sqrt(random()) * size * .39, angle = random() * Math.PI * 2;
      const cx = size * .5 + Math.cos(angle) * radius, cy = size * .5 + Math.sin(angle) * radius;
      const a = random() * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const length = size * (.035 + random() * .045), width = length * (.35 + random() * .2);
      const light = .62 + random() * .38;
      for (let y = Math.max(0, Math.floor(cy - length)); y <= Math.min(size - 1, Math.ceil(cy + length)); y++) {
        for (let x = Math.max(0, Math.floor(cx - length)); x <= Math.min(size - 1, Math.ceil(cx + length)); x++) {
          const dx = x + .5 - cx, dy = y + .5 - cy;
          const u = (dx * ca + dy * sa) / length, v = (-dx * sa + dy * ca) / width;
          const distance = u * u + v * v;
          if (distance >= 1) continue;
          const alpha = Math.min(1, (1 - distance) * 8);
          const at = (y * size + x) * 2;
          if (alpha * 255 < data[at]) continue;
          data[at] = Math.round(alpha * 255);
          data[at + 1] = Math.round(255 * light * (Math.abs(v) < .08 ? .78 : 1));
        }
      }
    }
    return {width: size, height: size, data};
  }

  // Store maximum canopy occlusion, rather than stacking thousands of shadows
  // into black. One metre of shade follows the same coordinates as the map.
  function shadowMap(park, trees, size = 1536) {
    const width = size, height = Math.max(1, Math.round(size * park.h / park.w));
    const data = new Uint8Array(width * height);
    const sx = width / (park.w * park.mpp), sz = height / (park.h * park.mpp);
    for (const [x, z, h, crown] of trees) {
      const cx = (x + .45 / .82 * h * .65 - park.x0) * sx;
      const cz = (z + .32 / .82 * h * .65 - park.z0) * sz;
      const rx = (crown * .95 + h * .06) * sx, rz = crown * .95 * sz;
      const invRx = 1 / rx, invRz = 1 / rz;
      const y0 = Math.max(0, Math.floor(cz - rz)), y1 = Math.min(height - 1, Math.ceil(cz + rz));
      const x0 = Math.max(0, Math.floor(cx - rx)), x1 = Math.min(width - 1, Math.ceil(cx + rx));
      for (let iy = y0; iy <= y1; iy++) {
        const dy = (iy + .5 - cz) * invRz, dy2 = dy * dy;
        if (dy2 >= 1) continue;
        const rowOffset = iy * width;
        for (let ix = x0; ix <= x1; ix++) {
          const dx = (ix + .5 - cx) * invRx;
          const r2 = dx * dx + dy2;
          if (r2 >= 1) continue;
          const r = Math.sqrt(r2);
          const edge = r <= .62 ? 1 : (1 - r) / .38;
          const shade = Math.round(190 * edge * edge * (3 - 2 * edge));
          const i = rowOffset + ix;
          if (shade > data[i]) data[i] = shade;
        }
      }
    }
    return {width, height, data};
  }

  // Share one filtered lookup for canopy shade, solid casts and static contacts.
  function sceneShadeMap(park, trees, casters, contacts, size = 1536) {
    const canopy=shadowMap(park,trees,size), {width,height}=canopy;
    const data=new Uint8Array(width*height*3);
    for (let i=0; i<canopy.data.length; i++) data[i*3]=canopy.data[i];
    const sx=park.w*park.mpp/width, sz=park.h*park.mpp/height;
    function stamp(left,top,right,bottom,channel,sample) {
      const col0=Math.max(0,Math.floor((left-park.x0)/sx)), col1=Math.min(width,Math.ceil((right-park.x0)/sx));
      const row0=Math.max(0,Math.floor((top-park.z0)/sz)), row1=Math.min(height,Math.ceil((bottom-park.z0)/sz));
      for (let row=row0; row<row1; row++) {
        const z=park.z0+(row+.5)*sz;
        for (let col=col0; col<col1; col++) {
          const i=(row*width+col)*3+channel, x=park.x0+(col+.5)*sx;
          data[i]=Math.max(data[i],sample(x,z));
        }
      }
    }
    for (const {pts,h} of casters) {
      const dx=h*.45/.82,dz=h*.32/.82;
      const edges=pts.map(([ax,az],i)=>{
        const [bx,bz]=pts[(i+1)%pts.length],ex=bx-ax,ez=bz-az,det=dz*ex-dx*ez;
        return {ax,az,ex,ez,inv:Math.abs(det)>1e-8?1/det:0};
      });
      function inCast(x,z) {
        let inside=false;
        for (const {ax,az,ex,ez,inv} of edges) {
          if ((az>z)!==(az+ez>z) && x<ax+ex*(z-az)/ez) inside=!inside;
          if (!inv) continue;
          const fromX=ax-x, fromZ=az-z;
          const t=(fromX*ez-fromZ*ex)*inv, u=(dx*fromZ-dz*fromX)*inv;
          if (t>=0 && t<=1 && u>=0 && u<=1) return 1;
        }
        return Number(inside);
      }
      const xs=pts.map(p=>p[0]),zs=pts.map(p=>p[1]);
      const tapX=sx*.27,tapZ=sz*.27;
      stamp(Math.min(...xs)-tapX,Math.min(...zs)-tapZ,Math.max(...xs)+dx+tapX,Math.max(...zs)+dz+tapZ,1,
        (x,z)=>40*(inCast(x-tapX,z-tapZ)+inCast(x+tapX,z-tapZ)+inCast(x-tapX,z+tapZ)+inCast(x+tapX,z+tapZ)));
    }
    for (const [x,z,rx,rz] of contacts) {
      stamp(x-rx*1.3,z-rz*1.3,x+rx*1.3,z+rz*1.3,2,(px,pz)=>{
        const distance=Math.hypot((px-x)/rx,(pz-z)/rz);
        const edge=Math.max(0,Math.min(1,(1.3-distance)/.65));
        return Math.round(51*edge*edge*(3-2*edge));
      });
    }
    return {width,height,data};
  }

  // Footprints use world X/Z, two local radii, a heading and peak opacity.
  function contactMap(footprints, mpp = .08) {
    if (!footprints.length) return {width:1,height:1,x0:0,z0:0,mpp,data:new Uint8Array(1)};
    const extents = footprints.map(([x,z,rx,rz]) => {
      const radius = Math.max(rx,rz);
      return [x - radius,z - radius,x + radius,z + radius];
    });
    const x0 = Math.min(...extents.map(box => box[0])) - mpp;
    const z0 = Math.min(...extents.map(box => box[1])) - mpp;
    const width = Math.ceil((Math.max(...extents.map(box => box[2])) + mpp - x0) / mpp);
    const height = Math.ceil((Math.max(...extents.map(box => box[3])) + mpp - z0) / mpp);
    const data = new Uint8Array(width * height);
    footprints.forEach(([x,z,rx,rz,heading,opacity], i) => {
      const [left,top,right,bottom] = extents[i];
      const cos = Math.cos(heading), sin = Math.sin(heading);
      const colStart = Math.floor((left - x0) / mpp), colEnd = Math.ceil((right - x0) / mpp);
      const rowStart = Math.floor((top - z0) / mpp), rowEnd = Math.ceil((bottom - z0) / mpp);
      for (let row = rowStart; row < rowEnd; row++) {
        const dz = z0 + (row + .5) * mpp - z;
        for (let col = colStart; col < colEnd; col++) {
          const dx = x0 + (col + .5) * mpp - x;
          const distance = Math.hypot((dx * cos + dz * sin) / rx, (dz * cos - dx * sin) / rz);
          if (distance >= 1) continue;
          const edge = Math.min(1, (1 - distance) / .42);
          const value = Math.round(255 * opacity * edge * edge * (3 - 2 * edge));
          const index = row * width + col;
          data[index] = Math.max(data[index],value);
        }
      }
    });
    return {width,height,x0,z0,mpp,data};
  }

  // Two repeatable channels for fine grass/soil texture and fallen leaf coverage.
  function earthDetail(size = 256) {
    const data = new Uint8Array(size * size * 2);
    let seed = 1409;
    const random = () => {
      seed = Math.imul(seed, 1664525) + 1013904223 | 0;
      return (seed >>> 0) / 4294967296;
    };
    for (let i = 0; i < data.length; i += 2) data[i] = 83 + random()*83;
    for (let i = 0; i < 1860; i++) {
      const leaf = i < 300;
      const x = random()*size, y = random()*size, angle = random()*Math.PI*2;
      const a = Math.cos(angle), b = Math.sin(angle);
      const reach = leaf ? 2.7 + random()*4.7 : 1.3 + random()*2.1;
      const width = reach*(leaf ? .34 + random()*.28 : .19 + random()*.15);
      const light = 104 + random()*134;
      for (let row = Math.floor(y-reach); row <= y+reach; row++) {
        for (let col = Math.floor(x-reach); col <= x+reach; col++) {
          const dx=col+.5-x, dy=row+.5-y;
          const u=(dx*a+dy*b)/reach, v=(dy*a-dx*b)/width;
          const radius=u*u+v*v;
          if (radius >= 1) continue;
          const at=((row+size)%size*size+(col+size)%size)*2;
          const opacity=Math.min(1,(1-radius)*3.2);
          const vein=leaf && Math.abs(v+.19*u) < .10 ? 24 : 0;
          data[at]=data[at]*(1-opacity)+(light-vein)*opacity;
          if (leaf) data[at+1]=Math.max(data[at+1],opacity*(185+light*.26));
        }
      }
    }
    return {width:size,height:size,data};
  }

  const api = {glsl, skyVS, skyFS, foliageMask, shadowMap, sceneShadeMap, contactMap, earthDetail};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ParkAtmosphere = api;
})(typeof window !== 'undefined' ? window : globalThis);
;
// === park-performance.js ===
// Conservative sphere culling and distance-based point density.
(function (root) {
  'use strict';
  function visible(view, x, y, z, radius, fov, aspect, far) {
    var cx = view[0]*x + view[4]*y + view[8]*z + view[12];
    var cy = view[1]*x + view[5]*y + view[9]*z + view[13];
    var depth = -(view[2]*x + view[6]*y + view[10]*z + view[14]);
    if (depth + radius < 0.08 || depth - radius > far) return false;
    var ty = Math.tan(fov/2), tx = ty*aspect;
    return Math.abs(cx) <= depth*tx + radius*Math.sqrt(1+tx*tx) &&
      Math.abs(cy) <= depth*ty + radius*Math.sqrt(1+ty*ty);
  }
  function stride(distance) { return distance > 155 ? 8 : distance > 120 ? 4 : distance > 65 ? 2 : 1; }
  function trunksOnly(depth, radius, projectedBranchWidth, wasReduced) {
    var nearest = depth - radius;
    // Keep nearby trees intact, and use separate thresholds to hold the current
    // detail level while the camera hovers around the transition distance.
    return nearest >= 38 && projectedBranchWidth <= nearest * (wasReduced ? 3.2 : 2.6);
  }
  function adaptiveResolution() {
    var levels = [1, .85, .72, .60];
    var level, elapsed, frames, slow, fast, recovery;
    function clearWindow() { elapsed = frames = slow = fast = 0; }
    function reset() { level = recovery = 0; clearWindow(); }
    function sample(ms) {
      if (ms > 250) { clearWindow(); recovery = 0; return false; }
      elapsed += ms; frames++;
      if (ms > 35) slow++;
      if (ms < 19) fast++;
      if (elapsed < 720 || frames < 8) return false;
      var previous = level;
      if (slow * 2 >= frames) {
        level = Math.min(level + 1, levels.length - 1);
        recovery = 0;
      } else if (fast >= frames * .90 && level > 0) {
        if (++recovery >= 7) { level--; recovery = 0; }
      } else recovery = 0;
      clearWindow();
      return level !== previous;
    }
    reset();
    return {sample:sample,scale:function () {return levels[level];},reset:reset};
  }
  var api = {visible: visible, stride: stride, adaptiveResolution: adaptiveResolution, trunksOnly: trunksOnly};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ParkPerformance = api;
})(typeof window !== 'undefined' ? window : globalThis);
;
// === park-streaming.js ===
// Bounded asynchronous residency for prebuilt point-cloud sectors.
(function (root) {
  'use strict';
  function decode(bytes) {
    var v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (bytes.byteLength < 16 || v.getUint32(0, true) !== 0x31504350) throw new Error('Invalid cloud header');
    var n = v.getUint32(4, true);
    if (bytes.byteLength !== 16 + n * 20) throw new Error('Invalid cloud length');
    // Copy only when a transport supplies an unaligned byte view.
    if (bytes.byteOffset % 4) return decode(bytes.slice());
    return {pos: new Float32Array(bytes.buffer, bytes.byteOffset + 16, n * 3),
      col: new Uint8Array(bytes.buffer, bytes.byteOffset + 16 + n * 12, n * 4),
      size: new Float32Array(bytes.buffer, bytes.byteOffset + 16 + n * 16, n),
      length: v.getFloat32(8, true), width: v.getFloat32(12, true)};
  }
  function Stream(entries, load, release, concurrency) {
    this.entries = entries; this.load = load; this.release = release;
    this.limit = concurrency || 2; this.resident = new Map(); this.pending = new Map();
    this.loaded=0; this.evicted=0; this.failed = new Map(); this.x = 0; this.z = 0; this.radius = 0;
  }
  Stream.prototype.distance = function (e) { return Math.max(0,Math.hypot(e.cx-this.x,e.cz-this.z)-(e.loadRadius||0)); };
  Stream.prototype.update = function (x,z,radius) {
    this.x=x; this.z=z; this.radius=radius;
    var self=this;
    this.resident.forEach(function (item,key) {
      if (self.distance(item.entry)>radius+96) {self.release(item.value);self.evicted++;self.resident.delete(key);}
    });
    this.pending.forEach(function (item) {
      if (self.distance(item.entry)>radius+96) item.controller.abort();
    });
    var wanted=this.entries.filter(function (e) {
      return self.distance(e)<=radius && !self.resident.has(e.id) && !self.pending.has(e.id) && (self.failed.get(e.id)||0)<Date.now();
    }).sort(function (a,b) {return self.distance(a)-self.distance(b);});
    while(this.pending.size<this.limit && wanted.length) this.request(wanted.shift());
  };
  Stream.prototype.request = function (entry) {
    var self=this, controller=new AbortController();
    this.pending.set(entry.id,{entry:entry,controller:controller});
    Promise.resolve().then(function () {return self.load(entry,controller.signal);}).then(function (value) {
      if (controller.signal.aborted || self.distance(entry)>self.radius+96) self.release(value);
      else {self.loaded++;self.resident.set(entry.id,{entry:entry,value:value});self.failed.delete(entry.id);}
    }).catch(function (err) {
      if (err.name!=='AbortError') self.failed.set(entry.id,Date.now()+30000);
    }).finally(function () {self.pending.delete(entry.id);});
  };
  Stream.prototype.stats = function () {
    var points=0;this.resident.forEach(function (item) {points+=item.value.n;});
    return {chunks:this.resident.size,pending:this.pending.size,failures:this.failed.size,points:points,bytes:points*20,loaded:this.loaded,evicted:this.evicted};
  };
  var api={decode:decode,Stream:Stream};
  if (typeof module!=='undefined'&&module.exports) module.exports=api;else root.ParkStreaming=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === small-wildlife.js ===
// Small park birds and red squirrels. Local forward is -Z.
(function (root) {
  'use strict';
  var habitats = typeof module !== 'undefined' && module.exports ? require('./habitat-sites.js') : root.HabitatSites;
  var pigeons = typeof module !== 'undefined' && module.exports ? require('./pigeons.js') : root.Pigeons;
  function shape(kind, part, add) {
    var squirrel = kind === 'squirrel', tit = kind === 'tit', wagtail = kind === 'wagtail';
    function oval(x, y, z, rx, ry, rz, color) {
      for (var j = 0; j <= 8; j++) for (var i = 0; i < 16; i++) {
        var v = j * Math.PI / 8, a = i * Math.PI / 8;
        add(x + Math.sin(v) * Math.cos(a) * rx, y + Math.cos(v) * ry,
          z + Math.sin(v) * Math.sin(a) * rz, color, squirrel ? 0.016 : 0.012, false);
      }
    }
    if (part === 'nut') { oval(0, 0, 0, 0.035, 0.042, 0.032, [132, 83, 39]); return; }
    if (part === 'tail') {
      if (squirrel) {
        oval(0, 0.26, 0.21, 0.09, 0.22, 0.095, [184, 79, 28]);
        oval(0, 0.43, 0.17, 0.075, 0.11, 0.09, [210, 110, 43]);
      } else oval(0, 0, 0.11, wagtail ? 0.025 : 0.035, 0.009, wagtail ? 0.14 : 0.055, wagtail ? [45, 48, 49] : tit ? [57, 65, 61] : [100, 71, 48]);
      return;
    }
    if (part === 'wing') {
      oval(0.10, 0, 0.025, 0.10, 0.009, 0.055, tit ? [104, 119, 123] : [123, 92, 62]); return;
    }
    if (squirrel) {
      oval(0, 0.15, 0.03, 0.075, 0.10, 0.15, [191, 83, 28]);
      oval(0, 0.14, -0.055, 0.052, 0.075, 0.08, [232, 197, 146]);
      oval(0, 0.24, -0.11, 0.055, 0.06, 0.065, [203, 98, 34]);
      oval(0, 0.22, -0.18, 0.025, 0.025, 0.04, [190, 87, 33]);
      [-1, 1].forEach(function (s) {
        oval(s * 0.035, 0.31, -0.095, 0.018, 0.05, 0.02, [151, 61, 23]);
        oval(s * 0.045, 0.25, -0.15, 0.009, 0.009, 0.009, [23, 22, 19]);
        [-0.09, 0.11].forEach(function (z) { oval(s * 0.065, 0.045, z, 0.025, 0.04, 0.045, [163, 67, 24]); });
      }); return;
    }
    oval(0, 0.10, 0.01, 0.052, 0.06, wagtail ? 0.10 : 0.085, tit ? [207, 189, 51] : wagtail ? [217, 218, 207] : [173, 142, 101]);
    oval(0, 0.14, 0.015, 0.048, 0.025, 0.075, tit ? [109, 130, 68] : wagtail ? [130, 137, 139] : [111, 78, 51]);
    oval(0, 0.18, -0.065, 0.038, 0.04, 0.042, tit || wagtail ? [30, 34, 35] : [130, 87, 49]);
    oval(0, 0.15, -0.115, 0.014, 0.012, 0.032, [48, 44, 37]);
    if (tit || wagtail) oval(0, 0.12, -0.05, 0.018, 0.04, 0.035, [29, 32, 32]);
    [-1, 1].forEach(function (s) {
      oval(s * 0.032, 0.17, -0.073, 0.01, 0.022, 0.025, tit || wagtail ? [237, 236, 215] : [201, 181, 147]);
      oval(s * 0.038, 0.19, -0.085, 0.006, 0.006, 0.006, [18, 21, 21]);
      oval(s * 0.05, 0.12, 0.025, 0.012, 0.035, 0.065, tit ? [88, 107, 110] : wagtail ? [46, 51, 52] : [99, 70, 47]);
      oval(s * 0.018, 0.025, 0, 0.005, 0.025, 0.007, [105, 83, 60]);
    });
  }
  function clear(canGo, a, b) {
    var n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2));
    for (var i = 0; i <= n; i++) if (!canGo(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n)) return false;
    return true;
  }
  function create(park, paved, forest, random) {
    var sparrows = { groups: [], birds: [], canLand: paved.canLand, random: random };
    var tits = [], titGroups = [], wagtails = [], squirrels = [];
    function bird(kind, x, z) {
      return { species: kind, x: x, z: z, y: 0, homeX: x, homeZ: z, anchorX: x, anchorZ: z,
        heading: random() * Math.PI * 2, phase: random() * 6.28, pause: 1 + random() * 3, flight: null, walk: null };
    }
    var paths = habitats.order(paved.groups.filter(function (g) { return g.size !== 'solo'; }), park.start);
    paths.forEach(function (g, index) {
      if (index % 4) return;
      var list = [], count = 2 + Math.floor(random() * Math.min(4, g.birds.length - 2)), center = null;
      for (var attempt = 0; attempt < 24; attempt++) {
        var angle = random() * 6.28, offset = 4 + random() * 3;
        var cx = g.x + Math.cos(angle) * offset, cz = g.z + Math.sin(angle) * offset;
        if (paved.canLand(cx, cz)) { center = { x: cx, z: cz }; break; }
      }
      if (!center) return;
      for (var i = 0; i < 100 && list.length < count; i++) {
        var a = random() * 6.28, r = Math.sqrt(random()) * 1.1, x = center.x + Math.cos(a) * r, z = center.z + Math.sin(a) * r;
        if (!paved.canLand(x, z) || list.some(function (d) { return Math.hypot(d.x - x, d.z - z) < 0.3; })) continue;
        var d = bird('sparrow', x, z); d.flock = sparrows.groups.length; list.push(d);
      }
      if (list.length < 2) return;
      sparrows.groups.push({ x: center.x, z: center.z, birds: list }); sparrows.birds.push.apply(sparrows.birds, list);
    });
    paths.forEach(function (g) {
      if (wagtails.length >= 5 || wagtails.some(function (d) { return Math.hypot(d.x - g.x, d.z - g.z) < 100; })) return;
      wagtails.push(bird('wagtail', g.x, g.z));
    });
    var trees = habitats.order(park.trees.filter(function (t, i) { return i % 3 === 0 && forest.canForage(t[0] + 3, t[1] + 2); })
      .map(function (t) { return { x: t[0] + 3, z: t[1] + 2, tree: t }; }), park.start);
    var perches = trees.map(function (s) { return { x: s.tree[0] + 1.1, z: s.tree[1] + 0.9, tree: s.tree }; })
      .filter(function (s) { return forest.canFly(s.x, s.z); });
    trees.forEach(function (site) {
      if (titGroups.length < 80 && titGroups.every(function (g) { return Math.hypot(g.x - site.x, g.z - site.z) > 32; })) {
        var list = [], count = 2 + Math.floor(random() * 4);
        for (var i = 0; i < count; i++) {
          var choices = perches.filter(function (p) { return Math.hypot(p.x - site.x, p.z - site.z) < 10; });
          if (!choices.length) continue;
          var perch = choices[(i + Math.floor(random() * choices.length)) % choices.length];
          var d = bird('tit', perch.x, perch.z);
          d.y = 2 + random() * 2; d.tree = perch.tree;
          list.push(d); tits.push(d);
        }
        if (list.length >= 2) titGroups.push({ x: site.x, z: site.z, birds: list });
      }
      if (squirrels.length < 40 && squirrels.every(function (d) { return Math.hypot(d.x - site.x, d.z - site.z) > 40; })) {
        var d = bird('squirrel', site.x, site.z); d.carrying = false; d.action = 'rest'; squirrels.push(d);
      }
    });
    return { sparrows: sparrows, tits: tits, titGroups: titGroups, wagtails: wagtails, squirrels: squirrels,
      forestTrees: perches, birds: sparrows.birds.concat(tits, wagtails), forest: forest, paved: paved, random: random,
      calls: { sparrow: 2, tit: 3, wagtail: 5 } };
  }
  function update(pop, dt, car, dogs, onCall, birdsActive) {
    var random = pop.random, threats = [car].concat(dogs || []);
    function target(d, canGo, radius, flee) {
      for (var i = 0; i < 24; i++) {
        var a = flee ? Math.atan2(d.z - flee.z, d.x - flee.x) + (random() - 0.5) * 1.8 : random() * 6.28;
        var r = flee ? 4 + random() * radius : 0.5 + random() * radius;
        var t = { x: d.x + Math.cos(a) * r, z: d.z + Math.sin(a) * r };
        if (!flee && Math.hypot(t.x - d.anchorX, t.z - d.anchorZ) > radius * 2) continue;
        if (clear(canGo, d, t)) return t;
      }
      return null;
    }
    if (birdsActive !== false) {
      pigeons.update(pop.sparrows, dt * 1.8, car, function () {}, dogs);
      pop.wagtails.forEach(function (d) {
        if (d.dead) return;
        d.phase += dt * 10; d.pause -= dt;
        var threat = threats.find(function (s) { return Math.hypot(d.x - s.x, d.z - s.z) < 7; });
        if (threat || (!d.walk && d.pause <= 0)) { d.walk = target(d, pop.paved.canLand, threat ? 5 : 2, threat); d.pause = 0.5 + random() * 2; }
        if (!d.walk) return;
        var dx = d.walk.x - d.x, dz = d.walk.z - d.z, length = Math.hypot(dx, dz), step = Math.min(length, dt * (threat ? 2.8 : 0.6));
        d.heading = Math.atan2(dx, -dz); d.x += dx / (length || 1) * step; d.z += dz / (length || 1) * step;
        if (length < 0.03) d.walk = null;
      });
      pop.tits.forEach(function (d) {
        if (d.dead) return;
        d.phase += dt * 35; d.pause -= dt;
        if (d.flight) {
          var f = d.flight; f.t = Math.min(1, f.t + dt / f.duration);
          var ease = f.t * f.t * (3 - 2 * f.t);
          d.x = f.x + (f.tx - f.x) * ease; d.z = f.z + (f.tz - f.z) * ease;
          d.y = f.y + (f.ty - f.y) * ease + Math.sin(f.t * Math.PI) * 0.7;
          if (f.t === 1) { d.flight = null; d.pause = 0.6 + random() * 2.4; }
          return;
        }
        var threat = threats.find(function (s) { return Math.hypot(d.x - s.x, d.z - s.z) < 7; });
        if (d.pause > 0 && !threat) return;
        // Choose another real tree in the same local flock's woodland.
        var choices = pop.forestTrees.filter(function (tree) { return Math.hypot(tree.x - d.anchorX, tree.z - d.anchorZ) < 20 && Math.hypot(tree.x - d.x, tree.z - d.z) > 2; });
        var t = null;
        for (var i = 0; i < 16 && choices.length; i++) {
          var tree = choices[Math.floor(random() * choices.length)];
          if ((!threat || Math.hypot(tree.x - threat.x, tree.z - threat.z) > 8) && clear(pop.forest.canFly, d, tree)) { t = tree; break; }
        }
        if (!t) { d.pause = 1; return; }
        d.heading = Math.atan2(t.x - d.x, -(t.z - d.z));
        d.flight = { x: d.x, z: d.z, y: d.y, tx: t.x, tz: t.z, ty: 2 + random() * 2, t: 0, duration: Math.max(0.5, Math.hypot(t.x - d.x, t.z - d.z) / 9) };
      });
      Object.keys(pop.calls).forEach(function (kind) {
        pop.calls[kind] -= dt;
        if (pop.calls[kind] > 0) return;
        var nearby = pop.birds.filter(function (d) { return !d.dead && d.species === kind && Math.hypot(d.x - car.x, d.z - car.z) < 30; });
        pop.calls[kind] = nearby.length ? 4 + random() * 6 : 1;
        if (nearby.length && onCall) onCall(nearby[Math.floor(random() * nearby.length)]);
      });
    }
    pop.squirrels.forEach(function (d) {
      d.phase += dt * 12;
      if (d.action === 'dig') {
        d.pause -= dt;
        if (d.pause <= 0) { d.action = 'rest'; d.carrying = false; d.pause = 1 + random() * 3; }
        return;
      }
      if (!d.walk) {
        d.pause -= dt;
        if (d.pause > 0) return;
        if (d.carrying && random() < 0.45) { d.action = 'dig'; d.pause = 2.5; return; }
        if (!d.carrying && random() < 0.4) d.carrying = true;
        d.walk = target(d, pop.forest.canForage, 7); d.action = 'hop'; d.hop = 0;
        if (!d.walk) { d.action = 'rest'; d.pause = 1; return; }
      }
      var dx = d.walk.x - d.x, dz = d.walk.z - d.z, length = Math.hypot(dx, dz), step = Math.min(length, dt * 2.6);
      d.heading = Math.atan2(dx, -dz); d.x += dx / (length || 1) * step; d.z += dz / (length || 1) * step;
      d.hop += step * 5; d.y = Math.abs(Math.sin(d.hop)) * 0.25;
      if (length < 0.03) { d.walk = null; d.y = 0; d.action = 'rest'; d.pause = 0.5 + random() * 2; }
    });
  }
  var api = { shape: shape, create: create, update: update };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SmallWildlife = api;
})(typeof window !== 'undefined' ? window : globalThis);
;
// === park-audio.js ===
// Recorded one-shots and continuous layers share the same output and mute policy.
(function (root) {
  'use strict';

  const directory = 'assets/audio/park/';
  const shotSpecs = {
    'step-hard': [4,'fx',.61], 'step-grass': [4,'fx',.66],
    'step-gravel': [4,'fx',.59], 'step-wood': [4,'fx',.59],
    pigeon: [2,'wildlife',.32], mallard: [2,'wildlife',.36], drake: [1,'wildlife',.25],
    coot: [1,'wildlife',.24], gull: [2,'wildlife',.23], crow: [2,'wildlife',.27],
    woodpecker: [2,'wildlife',.30], spotted: [1,'wildlife',.29], jay: [2,'wildlife',.23],
    mimic: [1,'wildlife',.17], sparrow: [2,'wildlife',.22], tit: [2,'wildlife',.24],
    wagtail: [1,'wildlife',.21], bark: [2,'wildlife',.34], pant: [1,'wildlife',.20],
    flap: [2,'wildlife',.31],
    pick: [2,'fx',.38], coin: [2,'fx',.40], tick: [1,'fx',.29], bump: [2,'fx',.46],
    shutter: [2,'fx',.54], splash: [2,'fx',.49], bite: [1,'fx',.37], reel: [1,'fx',.24],
    serve: [1,'fx',.27], board: [1,'fx',.31], latch: [1,'fx',.36],
    pistol: [1,'fx',.60], shotgun: [1,'fx',.67], swing: [1,'fx',.55], reload: [1,'fx',.38],
    point: [1,'fx',.30], contact: [1,'fx',.43], over: [1,'fx',.42]
  };
  const beds = {
    wind: [20,'world'], shore: [18,'world'], fountain: [14,'world'], crowd: [18,'world'],
    train: [5,'world'], wheel: [4,'fx'], bike: [4,'fx'], wake: [5,'fx'], ride: [4,'world']
  };
  const guard = .12; // Each encoded loop carries a periodic lead-in and tail.
  const clamp = (v,min,max) => Math.min(max,Math.max(min,v));
  const now = () => performance.now();
  const file = (key,i) => key+'-'+(i+1)+'.mp3';

  function spatial(at, ear, range) {
    const dx=at.x-ear.x, dz=at.z-ear.z, dy=(at.y??.7)-ear.y;
    const distance=Math.hypot(dx,dy,dz);
    const rangeFade=clamp((range-distance)/(range*.48),0,1);
    const volume=rangeFade*rangeFade/(1+Math.pow(distance/8,1.25));
    const right=dx*Math.cos(ear.yaw)+dz*Math.sin(ear.yaw);
    return { volume, pan:clamp(right/Math.max(3,distance)*.87,-.87,.87) };
  }

  function create(music) {
    let ctx=null, master=null, world=null, wildlife=null, fx=null, media=null;
    let resuming=null;
    let enabled=true, audible=false, visible=true, volume=.82, ambience=.72;
    let ear={x:0,y:1.6,z:0,yaw:0}, epoch=0;
    const library=new Map(), voices=new Set(), playing=new Map(), wanted=new Map();
    const variation=new Map(), deferred=new Map();

    function ready() { return audible && ctx?.state==='running'; }

    function updateGains() {
      if (!ctx) return;
      const t=ctx.currentTime;
      master.gain.setTargetAtTime(audible?volume*.88:0,t,.022);
      world.gain.setTargetAtTime(ambience,t,.07);
      wildlife.gain.setTargetAtTime(ambience,t,.07);
    }

    function release(item,delay=.065) {
      const t=ctx.currentTime;
      item.gain.gain.setTargetAtTime(0,t,.018);
      item.source.stop(t+delay);
    }

    function clear() {
      epoch++;
      deferred.clear();
      wanted.clear();
      voices.forEach(v=>release(v));
      voices.clear();
      playing.forEach(v=>release(v));
      playing.clear();
    }

    function configure(options) {
      enabled=options.enabled;
      visible=options.visible;
      const previous=audible;
      const nextVolume=Number.isFinite(options.volume)?clamp(options.volume/100,0,1):.82;
      const nextAmbience=Number.isFinite(options.ambience)?clamp(options.ambience/100,0,1):.72;
      audible=enabled&&visible&&options.active&&nextVolume>0;
      if (!audible && previous) clear();
      if (audible!==previous||volume!==nextVolume||ambience!==nextAmbience){
        volume=nextVolume;
        ambience=nextAmbience;
        updateGains();
      }
      if (music && !media && music.volume!==.32*nextVolume) music.volume=.32*nextVolume;
    }

    function unlock() {
      if (!enabled || !visible) return Promise.resolve(false);
      if (!ctx) {
        const Audio = root.AudioContext || root.webkitAudioContext;
        if (!Audio) return Promise.resolve(false);
        try {
          ctx=new Audio();
          master=ctx.createGain(); world=ctx.createGain(); wildlife=ctx.createGain(); fx=ctx.createGain();
          const compressor=ctx.createDynamicsCompressor();
          compressor.threshold.value=-11; compressor.knee.value=13; compressor.ratio.value=6;
          compressor.attack.value=.009; compressor.release.value=.18;
          master.gain.value=0;
          world.connect(master); wildlife.connect(master); fx.connect(master);
          master.connect(compressor); compressor.connect(ctx.destination);
          if (music) {
            media=ctx.createMediaElementSource(music);
            const score=ctx.createGain();
            score.gain.value=.32;
            music.volume=1;
            media.connect(score); score.connect(master);
          }
          updateGains();
        } catch (error) {
          // A media element can be unavailable even when Web Audio works.
          if (!master) { ctx=null; return Promise.resolve(false); }
        }
      }
      if (ctx.state==='running') return Promise.resolve(true);
      if (!resuming) {
        resuming=ctx.resume().then(()=>ctx.state==='running',()=>false).finally(()=>{resuming=null;});
      }
      return resuming;
    }

    function load(name) {
      const saved=library.get(name);
      if (saved) {
        if (saved.buffer || saved.pending || now()-saved.failedAt<12000) return saved.promise;
      }
      const item={pending:true,buffer:null,failedAt:0};
      item.promise=fetch(directory+name).then(response=>{
        if (!response.ok) throw new Error('Audio HTTP '+response.status);
        return response.arrayBuffer();
      }).then(data=>ctx.decodeAudioData(data)).then(buffer=>{
        item.buffer=buffer;
        item.pending=false;
        return buffer;
      },()=>{
        item.pending=false;
        item.failedAt=now();
        return null;
      });
      library.set(name,item);
      return item.promise;
    }

    function prime(keys) {
      if (!ready()) return;
      for (const key of keys) {
        const spec=shotSpecs[key];
        if (!spec || spec[1]==='wildlife' && !ambience) continue;
        const count=spec[0];
        for (let i=0;i<count;i++) load(file(key,i));
      }
    }

    function connect(buffer, bus, pan, rate) {
      const source=ctx.createBufferSource(), gain=ctx.createGain();
      const stereo=ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      source.buffer=buffer;
      source.playbackRate.value=rate;
      gain.gain.value=0;
      source.connect(gain);
      const out=bus==='wildlife'?wildlife:bus==='world'?world:fx;
      if (stereo) { stereo.pan.value=pan; gain.connect(stereo); stereo.connect(out); }
      else gain.connect(out);
      return {source,gain,stereo};
    }

    function disconnect(item) {
      item.source.disconnect();item.gain.disconnect();item.stereo?.disconnect();
    }

    function trigger(key, spec, buffer, pan, level, rate) {
      if (!buffer || !ready() || voices.size>=16) return false;
      if (spec[1]==='wildlife' && !ambience) return false;
      let same=0, natural=0;
      for (const item of voices) {
        if (item.key===key) same++;
        if (item.bus==='wildlife') natural++;
      }
      if (spec[1]==='wildlife'&&(same>0||natural>=5)) return false;
      if (same>=3) return false;
      const item=connect(buffer,spec[1],pan,rate), t=ctx.currentTime;
      item.key=key;item.bus=spec[1];
      item.gain.gain.linearRampToValueAtTime(level,t+.009);
      item.source.onended=()=>{voices.delete(item);disconnect(item);};
      voices.add(item);
      item.source.start();
      return true;
    }

    function shot(key, options={}) {
      const spec=shotSpecs[key];
      if (!spec || !audible || (!ready() && !resuming) || (spec[1]==='wildlife' && !ambience)) return false;
      const where=options.at?spatial(options.at,ear,options.range||40):{volume:1,pan:options.pan||0};
      const level=spec[2]*where.volume*(options.volume??1);
      if (level<.004) return false;
      const count=spec[0], index=variation.get(key)||0, name=file(key,index);
      variation.set(key,(index+1)%count);
      const rate=(options.rate||1)*(1+(Math.random()-.5)*(options.variation??.08));
      const desired=load(name);
      let cached=library.get(name)?.buffer;
      for (let i=1;!cached && i<count;i++) {
        cached=library.get(file(key,(index+i)%count))?.buffer;
      }
      if (cached && ready()) return trigger(key,spec,cached,where.pan,level,rate);
      if (deferred.has(key)) return false;
      const request={epoch,at:now()};
      deferred.set(key,request);
      Promise.all([cached??desired,resuming??true]).then(([buffer,running])=>{
        if (deferred.get(key)!==request) return;
        deferred.delete(key);
        if (running && request.epoch===epoch && now()-request.at<260) trigger(key,spec,buffer,where.pan,level,rate);
      });
      return true;
    }

    function follow(item, level, pan, rate) {
      const t=ctx.currentTime;
      item.gain.gain.setTargetAtTime(level,t,.16);
      item.stereo?.pan.setTargetAtTime(pan,t,.12);
      item.source.playbackRate.setTargetAtTime(rate,t,.17);
    }

    function layer(key, level, pan=0, rate=1) {
      if (!ready()) return;
      const [duration,bus]=beds[key];
      if (bus==='world' && !ambience) level=0;
      const item=playing.get(key);
      if (level<.004) {
        wanted.delete(key);
        if (item) {
          follow(item,0,pan,rate);
          item.silentAt??=now();
          if (now()-item.silentAt>1400) { playing.delete(key); release(item); }
        }
        return;
      }
      if (item) {
        item.silentAt=null;
        follow(item,level,pan,rate);
        return;
      }
      const last=wanted.get(key);
      if (last) { last.level=level;last.pan=pan;last.rate=rate;return; }
      const entry={epoch,level,pan,rate};
      wanted.set(key,entry);
      load(key+'.mp3').then(buffer=>{
        if (wanted.get(key)!==entry) return;
        wanted.delete(key);
        if (!buffer || entry.epoch!==epoch || !ready()) return;
        const loop=connect(buffer,bus,entry.pan,entry.rate);
        loop.source.loop=true;
        loop.source.loopStart=guard;
        loop.source.loopEnd=Math.min(buffer.duration,guard+duration);
        loop.source.onended=()=>disconnect(loop);
        playing.set(key,loop);
        loop.source.start(0,guard+Math.random()*duration*.94);
        follow(loop,entry.level,entry.pan,entry.rate);
      });
    }

    return {configure,unlock,ready,prime,shot,layer,
      listener:(x,y,z,yaw)=>{ear={x,y,z,yaw};},
      stats:()=>({voices:voices.size,loops:[...playing.keys()],decoded:[...library.values()].filter(v=>v.buffer).length})};
  }

  const api={create,spatial,shotSpecs,beds};
  if (typeof module!=='undefined'&&module.exports) module.exports=api;
  else root.ParkAudio=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-gaussians.js ===
// Anisotropic SPZ splats for the two recorded fountains.
// SPZ v3 attributes follow Niantic's reference format.
(function (root) {
  'use strict';

  const WIDTH = 1024;
  const BIN_COUNT = 4096;
  const SORT_THRESHOLD = Math.cos(.55 * Math.PI / 180);

  const vertex = `#version 300 es
    precision highp float;
    precision highp int;
    layout(location=0) in uint aIndex;
    uniform mat4 uView, uProj;
    uniform float uFocal;
    uniform vec2 uBufferSize, uYaw;
    uniform vec3 uEye;
    uniform highp sampler2D uSplatData, uSplatBands;
    uniform int uBandCount;
    out vec2 vEllipse;
    flat out float vOpacity, vDepth;
    flat out vec3 vColor;

    ivec2 slot(int address) { return ivec2(address % ${WIDTH}, address / ${WIDTH}); }

    vec3 coefficient(int address) {
      return (texelFetch(uSplatBands, slot(address), 0).rgb * 255. - 128.) / 128.;
    }

    vec3 sourceColor(vec3 dc, int id, vec3 worldDirection) {
      vec3 color = .5 + (dc - .5) * (0.2820947918 / .15);
      int start = id * uBandCount;
      vec3 d = normalize(vec3(dot(worldDirection.xz, uYaw), worldDirection.y,
        dot(worldDirection.xz, vec2(-uYaw.y, uYaw.x))));
      float x = d.x, y = d.y, z = d.z;
      if (uBandCount >= 3) {
        color += 0.4886025119 * (-y * coefficient(start) + z * coefficient(start + 1) - x * coefficient(start + 2));
      }
      if (uBandCount >= 8) {
        color += 1.092548431 * (x*y*coefficient(start+3) - y*z*coefficient(start+4) - x*z*coefficient(start+6));
        color += .3153915653 * (2.*z*z-x*x-y*y) * coefficient(start+5);
        color += .5462742153 * (x*x-y*y) * coefficient(start+7);
      }
      if (uBandCount >= 15) {
        color += -.5900435899*y*(3.*x*x-y*y)*coefficient(start+8);
        color += 2.890611443*x*y*z*coefficient(start+9);
        color += -.4570457995*y*(4.*z*z-x*x-y*y)*coefficient(start+10);
        color += .3731763326*z*(2.*z*z-3.*x*x-3.*y*y)*coefficient(start+11);
        color += -.4570457995*x*(4.*z*z-x*x-y*y)*coefficient(start+12);
        color += 1.445305721*z*(x*x-y*y)*coefficient(start+13);
        color += -.5900435899*x*(x*x-3.*y*y)*coefficient(start+14);
      }
      return clamp(color, 0., 1.);
    }

    void main() {
      int id = int(aIndex), address = id * 4;
      vec4 p = texelFetch(uSplatData, slot(address), 0);
      vec4 eye = uView * vec4(p.xyz, 1.);
      vDepth = -eye.z;
      vec4 clip = uProj * eye;
      // The fragment would reject this opacity even at the very centre.
      if (vDepth < .16 || p.w < 1./255.) {
        gl_Position = vec4(2., 2., 2., 1.);
        return;
      }
      vec4 a = texelFetch(uSplatData, slot(address+1), 0);
      vec4 b = texelFetch(uSplatData, slot(address+2), 0);
      mat3 cov = mat3(a.x,a.y,a.z, a.y,a.w,b.x, a.z,b.x,b.y);
      mat3 toWorld = transpose(mat3(uView));
      float f = uFocal / vDepth;
      vec3 u = toWorld * vec3(f, 0., f * eye.x / vDepth);
      vec3 v = toWorld * vec3(0., f, f * eye.y / vDepth);
      float xx = dot(u,cov*u) + .3, xy = dot(u,cov*v), yy = dot(v,cov*v) + .3;
      float mid = (xx+yy)*.5;
      float gap = sqrt((xx-mid)*(xx-mid)+xy*xy);
      float v1 = mid+gap, v2 = max(.3,mid-gap);
      vec2 primary = abs(xy) > 1e-5 ? normalize(vec2(v1-yy,xy))
        : (xx >= yy ? vec2(1.,0.) : vec2(0.,1.));
      vec2 orthogonal = vec2(-primary.y, primary.x);
      vOpacity = p.w;
      if (b.z > .5) {
        float det = max(0.,(xx-.3)*(yy-.3)-xy*xy);
        vOpacity *= sqrt(det/max(.09,xx*yy-xy*xy));
      }
      if (vOpacity < 1./255.) {
        gl_Position = vec4(2., 2., 2., 1.);
        return;
      }
      // Keep the same Gaussian coordinates while omitting the transparent border.
      float support = vOpacity >= .36 ? 3. : min(3., sqrt(max(0., 2. * log(vOpacity * 255.))) + .01);
      vec2 axisU = primary * min(72.,sqrt(v1));
      vec2 axisV = orthogonal * min(72.,sqrt(v2));
      vec2 bounds = (abs(axisU) + abs(axisV)) * support;
      if (any(greaterThan(abs(clip.xy), clip.w * (1. + 2. * (bounds + 1.) / uBufferSize)))) {
        gl_Position = vec4(2., 2., 2., 1.);
        return;
      }
      vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1))*2.-1.;
      vEllipse = corner * support;
      vec2 offset = vEllipse.x*axisU + vEllipse.y*axisV;
      gl_Position = clip;
      gl_Position.xy += offset * 2. / uBufferSize * clip.w;
      vColor = sourceColor(texelFetch(uSplatData, slot(address+3), 0).rgb, id, p.xyz-uEye);
    }
  `;

  function fragment(colorStage) {
    return `#version 300 es
      precision highp float;
      precision highp int;
      in vec2 vEllipse;
      flat in float vOpacity, vDepth;
      flat in vec3 vColor;
      uniform float uFogNear, uFogFar, uLight;
      out vec4 outColor;
      ${colorStage}
      void main() {
        float r2 = dot(vEllipse, vEllipse);
        float alpha = min(.995, vOpacity * exp(-.5*r2));
        if (r2 > 9. || alpha < 1./255.) discard;
        vec3 color = colorize(vColor * uLight, smoothstep(uFogNear, uFogFar, vDepth));
        outColor = vec4(color*alpha, alpha);
      }
    `;
  }

  function unpackRotation(word, q) {
    const largest = word >>> 30;
    let sum = 0;
    for (let i = 3; i >= 0; i--) {
      if (i === largest) continue;
      const field = word & 1023;
      const value = (field & 511) / (511 * Math.SQRT2);
      q[i] = field & 512 ? -value : value;
      sum += value * value;
      word >>>= 10;
    }
    q[largest] = Math.sqrt(Math.max(0, 1 - sum));
  }

  function packSplatData(points, cos, sin) {
    const { pos, col, splats, n } = points;
    const { scale, rotation, colour } = splats;
    const packed = new Float32Array(WIDTH * Math.ceil(n * 4 / WIDTH) * 4);
    const q = new Float32Array(4);
    const antialias = Number(splats.antialias);
    for (let i = 0; i < n; i++) {
      const k = i * 3, index = i * 16;
      packed[index] = pos[k];
      packed[index+1] = pos[k+1];
      packed[index+2] = pos[k+2];
      packed[index+3] = col[i*4+3] / 255;
      unpackRotation(rotation.getUint32(i*4, true), q);
      const x = q[0], y = q[1], z = q[2], w = q[3];
      const r00=1-2*(y*y+z*z), r01=2*(x*y-z*w), r02=2*(x*z+y*w);
      const r10=2*(x*y+z*w), r11=1-2*(x*x+z*z), r12=2*(y*z-x*w);
      const r20=2*(x*z-y*w), r21=2*(y*z+x*w), r22=1-2*(x*x+y*y);
      const vx=Math.exp(scale[k] / 8-20), vy=Math.exp(scale[k+1] / 8-20), vz=Math.exp(scale[k+2] / 8-20);
      const a00=cos*r00-sin*r20, a01=cos*r01-sin*r21, a02=cos*r02-sin*r22;
      const a20=sin*r00+cos*r20, a21=sin*r01+cos*r21, a22=sin*r02+cos*r22;
      packed[index+4] = a00*a00*vx+a01*a01*vy+a02*a02*vz;
      packed[index+5] = a00*r10*vx+a01*r11*vy+a02*r12*vz;
      packed[index+6] = a00*a20*vx+a01*a21*vy+a02*a22*vz;
      packed[index+7] = r10*r10*vx+r11*r11*vy+r12*r12*vz;
      packed[index+8] = r10*a20*vx+r11*a21*vy+r12*a22*vz;
      packed[index+9] = a20*a20*vx+a21*a21*vy+a22*a22*vz;
      packed[index+10] = antialias;
      packed[index+12] = colour[k] / 255;
      packed[index+13] = colour[k+1] / 255;
      packed[index+14] = colour[k+2] / 255;
    }
    return packed;
  }

  function createSorter(positions) {
    const size = positions.length / 3;
    const depths = new Float32Array(size);
    const keys = new Uint16Array(size);
    const offsets = new Uint32Array(BIN_COUNT);
    const order = new Uint32Array(size);
    let last = null;
    let revisions = 0;

    function sort(dx, dy, dz) {
      if (last && last[0]*dx+last[1]*dy+last[2]*dz > SORT_THRESHOLD) return null;
      last = [dx, dy, dz];
      revisions++;
      let low = Infinity, high = -Infinity;
      for (let i = 0, j = 0; i < size; i++, j+=3) {
        const depth = Math.fround(positions[j]*dx + positions[j+1]*dy + positions[j+2]*dz);
        depths[i] = depth;
        if (depth < low) low = depth;
        if (depth > high) high = depth;
      }
      const scale = high === low ? 0 : (BIN_COUNT - 1) / (high-low);
      offsets.fill(0);
      for (let i = 0; i < size; i++) {
        const key = Math.floor((depths[i]-low)*scale);
        keys[i] = key;
        offsets[key]++;
      }
      let first = 0;
      for (let i = 0; i < BIN_COUNT; i++) {
        const count = offsets[i];
        offsets[i] = first;
        first += count;
      }
      for (let i = 0; i < size; i++) order[offsets[keys[i]]++] = i;
      return order;
    }
    return { sort, revisions: () => revisions };
  }

  const WORKER_SOURCE = `
    'use strict';
    const BIN_COUNT = ${BIN_COUNT};
    const scans = new Map();
    self.onmessage = function (ev) {
      const msg = ev.data;
      if (msg.type === 'init') {
        const size = msg.pos.length / 3;
        scans.set(msg.id, {
          pos: msg.pos,
          size: size,
          depths: new Float32Array(size),
          keys: new Uint16Array(size),
          offsets: new Uint32Array(BIN_COUNT),
          spare: new ArrayBuffer(size * 4),
        });
        return;
      }
      if (msg.type === 'release') {
        scans.delete(msg.id);
        return;
      }
      if (msg.type === 'recycle') {
        const s = scans.get(msg.id);
        if (s && msg.buf) s.spare = msg.buf;
        return;
      }
      if (msg.type === 'sort') {
        const s = scans.get(msg.id);
        if (!s) return;
        const { pos, size, depths, keys, offsets } = s;
        const dx = msg.dx, dy = msg.dy, dz = msg.dz;
        let low = Infinity, high = -Infinity;
        for (let i = 0, j = 0; i < size; i++, j += 3) {
          const depth = Math.fround(pos[j]*dx + pos[j+1]*dy + pos[j+2]*dz);
          depths[i] = depth;
          if (depth < low) low = depth;
          if (depth > high) high = depth;
        }
        const scale = high === low ? 0 : (BIN_COUNT - 1) / (high - low);
        offsets.fill(0);
        for (let i = 0; i < size; i++) {
          const key = Math.floor((depths[i] - low) * scale);
          keys[i] = key;
          offsets[key]++;
        }
        let first = 0;
        for (let i = 0; i < BIN_COUNT; i++) {
          const count = offsets[i];
          offsets[i] = first;
          first += count;
        }
        const outBuf = msg.buf || s.spare || new ArrayBuffer(size * 4);
        if (outBuf === s.spare) s.spare = null;
        const order = new Uint32Array(outBuf);
        for (let i = 0; i < size; i++) order[offsets[keys[i]]++] = i;
        self.postMessage({ id: msg.id, order: order }, [outBuf]);
      }
    };
  `;

  let splatWorker = null, splatWorkerFailed = false, splatSeq = 0;
  const splatHandlers = new Map();

  function getSplatWorker() {
    if (splatWorkerFailed || typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') return null;
    if (splatWorker) return splatWorker;
    try {
      const url = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'application/javascript' }));
      splatWorker = new Worker(url);
      URL.revokeObjectURL(url);
      splatWorker.onmessage = (ev) => {
        const handler = splatHandlers.get(ev.data.id);
        if (handler) handler(ev.data.order);
      };
      splatWorker.onerror = () => {
        splatWorkerFailed = true;
        try { splatWorker.terminate(); } catch (e) {}
        splatWorker = null;
      };
      return splatWorker;
    } catch (e) {
      splatWorkerFailed = true;
      return null;
    }
  }

  function createWorkerSorter(positions) {
    const worker = getSplatWorker();
    if (!worker) return null;
    const id = ++splatSeq;
    const copy = new Float32Array(positions);
    worker.postMessage({ type: 'init', id, pos: copy }, [copy.buffer]);

    let last = null;
    let inFlight = false;
    let queued = null;
    let readyOrder = null;
    let spareBuf = null;
    let revisions = 0;
    let disposed = false;

    function dispatch(dx, dy, dz) {
      inFlight = true;
      const buf = spareBuf;
      spareBuf = null;
      if (buf) worker.postMessage({ type: 'sort', id, dx, dy, dz, buf }, [buf]);
      else worker.postMessage({ type: 'sort', id, dx, dy, dz });
    }

    splatHandlers.set(id, (order) => {
      if (disposed) return;
      if (readyOrder) spareBuf = readyOrder.buffer;
      readyOrder = order;
      if (queued) {
        const next = queued;
        queued = null;
        dispatch(next[0], next[1], next[2]);
      } else {
        inFlight = false;
      }
    });

    function sort(dx, dy, dz) {
      if (!last || last[0]*dx + last[1]*dy + last[2]*dz <= SORT_THRESHOLD) {
        last = [dx, dy, dz];
        if (inFlight) queued = [dx, dy, dz];
        else dispatch(dx, dy, dz);
      }
      if (!readyOrder) return null;
      const order = readyOrder;
      readyOrder = null;
      revisions++;
      return order;
    }

    function recycle(buf) {
      if (disposed || !buf) return;
      if (inFlight) spareBuf = buf;
      else worker.postMessage({ type: 'recycle', id, buf }, [buf]);
    }

    function dispose() {
      disposed = true;
      splatHandlers.delete(id);
      readyOrder = null;
      spareBuf = null;
      if (splatWorker) splatWorker.postMessage({ type: 'release', id });
    }

    return { sort, recycle, dispose, revisions: () => revisions };
  }

  function texture(gl, format, type, data) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, format, WIDTH, data.length / (WIDTH * 4), 0, gl.RGBA, type, data);
    return tex;
  }

  function upload(gl, points, cos, sin) {
    if (!points.splats || !points.n) return null;
    const { n, splats } = points;
    const bandCount = Math.min(15, splats.coefficientCount);
    const height = Math.max(1, Math.ceil(n * bandCount / WIDTH));
    if (gl.getParameter(gl.MAX_TEXTURE_SIZE) < Math.max(WIDTH, height, Math.ceil(n*4/WIDTH))) return null;
    const rgb = new Uint8Array(WIDTH * height * 4);
    const sourceStride = splats.coefficientCount * 3;
    const usedBytes = bandCount * 3;
    if (usedBytes === sourceStride) {
      const end = n * usedBytes;
      for (let src = 0, dest = 0; src < end; src += 3, dest += 4) {
        rgb[dest] = splats.bands[src];
        rgb[dest+1] = splats.bands[src+1];
        rgb[dest+2] = splats.bands[src+2];
      }
    } else {
      for (let i = 0, dest = 0; i < n; i++) {
        const start = i * sourceStride;
        for (let src = start; src < start + usedBytes; src += 3, dest += 4) {
          rgb[dest] = splats.bands[src];
          rgb[dest+1] = splats.bands[src+1];
          rgb[dest+2] = splats.bands[src+2];
        }
      }
    }
    gl.activeTexture(gl.TEXTURE14);
    const data = texture(gl, gl.RGBA32F, gl.FLOAT, packSplatData(points, cos, sin));
    const bands = texture(gl, gl.RGBA8, gl.UNSIGNED_BYTE, rgb);
    gl.bindTexture(gl.TEXTURE_2D, null);

    const initialOrder = new Uint32Array(n);
    for (let i = 0; i < n; i++) initialOrder[i] = i;
    const vao = gl.createVertexArray(), buffer = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, initialOrder, gl.STREAM_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribIPointer(0, 1, gl.UNSIGNED_INT, 0, 0);
    gl.vertexAttribDivisor(0, 1);
    gl.bindVertexArray(null);
    const sorter = createWorkerSorter(points.pos) || createSorter(points.pos);
    return { n, vao, buffer, data, bands, bandCount, sorter, cos, sin };
  }

  function draw(gl, program, scan, view) {
    const order = scan.sorter.sort(view[2], view[6], view[10]);
    gl.bindVertexArray(scan.vao);
    if (order) {
      gl.bindBuffer(gl.ARRAY_BUFFER, scan.buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, order);
      if (scan.sorter.recycle) scan.sorter.recycle(order.buffer);
    }
    gl.activeTexture(gl.TEXTURE14);
    gl.bindTexture(gl.TEXTURE_2D, scan.data);
    gl.activeTexture(gl.TEXTURE15);
    gl.bindTexture(gl.TEXTURE_2D, scan.bands);
    gl.uniform1i(program.uBandCount, scan.bandCount);
    gl.uniform2f(program.uYaw, scan.cos, scan.sin);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, scan.n);
  }

  function release(gl, scan) {
    if (scan.sorter && scan.sorter.dispose) scan.sorter.dispose();
    gl.deleteVertexArray(scan.vao);
    gl.deleteBuffer(scan.buffer);
    gl.deleteTexture(scan.data);
    gl.deleteTexture(scan.bands);
  }

  const api = { vertex, fragment, upload, draw, release, createSorter, unpackRotation };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ParkGaussians = api;
})(typeof window !== 'undefined' ? window : globalThis);
;
// === park-wake.js ===
// Short-lived wake crests anchored to the vessel's travelled path.
(function (root) {
  'use strict';

  const capacity=16, lifetime=2.15;

  function create() {
    const points=[], samples=new Float32Array(capacity*4), region=new Float32Array(4);
    let previous=null, lastX=0,lastZ=0,lastBirth=-Infinity, distance=0;

    function update(now, vessel, speed) {
      while (points.length && now-points[0][3]>=lifetime) points.shift();
      if (!vessel || vessel!==previous) {
        previous=vessel;
        distance=0;
        lastBirth=-Infinity;
      } else {
        const dx=vessel.x-lastX,dz=vessel.z-lastZ,step=Math.hypot(dx,dz);
        if (step>2.5) distance=0;
        else if (step>.001 && Math.abs(speed)>.16) {
          distance+=step;
          if (distance>=.23 && now-lastBirth>=.15) {
            const behind=vessel.kind==='boat'?1.46:1.33;
            points.push([vessel.x-dx*behind/step,vessel.z-dz*behind/step,Math.atan2(dx,-dz),now]);
            if (points.length>capacity) points.shift();
            distance=0;
            lastBirth=now;
          }
        }
      }
      if (vessel) {lastX=vessel.x;lastZ=vessel.z;}

      region[3]=points.length;
      if (!points.length) return;
      let minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity;
      points.forEach(([x,z,heading,born],i)=>{
        const index=i*4;
        samples[index]=x;samples[index+1]=z;samples[index+2]=heading;samples[index+3]=now-born;
        minX=Math.min(x,minX);minZ=Math.min(z,minZ);
        maxX=Math.max(x,maxX);maxZ=Math.max(z,maxZ);
      });
      region[0]=(minX+maxX)/2;region[1]=(minZ+maxZ)/2;
      region[2]=(Math.hypot(maxX-minX,maxZ-minZ)/2+2.6)**2;
    }

    return {update,samples,region};
  }

  const api={capacity,lifetime,create};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else root.ParkWake=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-photo-ui.js ===
// The viewfinder reads its subjects and pixels from the same rendered frame.
(function (root) {
  'use strict';

  function create(canvas, game) {
    const get = id => document.getElementById(id);
    const viewfinder = get('photoView'), album = get('photoAlbum'), entry = get('photoOpen');
    const title = get('photoTitle'), feedback = get('photoFeedback');
    const tools = get('outingPhotoTools'), albumOpen = get('photoAlbumOpen');
    const markers = [get('photoMarker'),get('photoMarkerAlt')];
    const zoomButtons = [...viewfinder.querySelectorAll('[data-zoom]')];
    const photos = new Map();
    const camera = {open:false,yaw:0,pitch:0,zoom:1};
    let pending = false, noticeUntil = 0, notice = '';

    function showText(element, text) {
      if (element.textContent !== text) element.textContent = text;
    }

    function zoom(value) {
      camera.zoom = Math.max(1,Math.min(4,value));
      zoomButtons.forEach(button => button.setAttribute('aria-pressed',String(Math.abs(camera.zoom - Number(button.dataset.zoom)) < .08)));
    }

    function close() {
      if (!camera.open) return;
      camera.open = pending = false;
      noticeUntil = 0;
      document.body.classList.remove('photo-mode');
      viewfinder.hidden = true;
      game.clearInput();
      (game.outing().photoTask() ? entry : albumOpen).focus({preventScroll:true});
    }

    function toggle() {
      if (camera.open) { close(); return; }
      if (album.open || !game.enabled() || !game.outing().openPhotoCamera()) return;
      camera.open = true;
      camera.yaw = game.bearing();
      camera.pitch = -.045;
      zoom(1);
      game.clearInput();
      document.body.classList.add('photo-mode');
      showText(feedback,'');
      viewfinder.hidden = false;
      get('photoShoot').focus({preventScroll:true});
    }

    function reset() {
      close();
      if (album.open) album.close();
      photos.clear();
      get('photoAlbumList').replaceChildren();
    }

    function shutter() { if (camera.open) pending = true; }

    function aim(dx, dy) {
      camera.yaw += dx;
      camera.pitch = Math.max(-1.23,Math.min(1.23,camera.pitch + dy));
    }

    function step(dt, keys) {
      const turn = Number(!!keys.right) - Number(!!keys.left);
      const tilt = Number(!!keys.up) - Number(!!keys.down);
      aim(turn * dt * 1.8 / camera.zoom,tilt * dt * 1.38 / camera.zoom);
    }

    function drag(dx, dy) { aim(-dx*.008 / camera.zoom,dy*.006 / camera.zoom); }

    function refresh() {
      const active = !!game.outing().photoTask();
      tools.hidden = !active && photos.size === 0;
      if (tools.hidden) return;
      entry.hidden = !active;
      showText(albumOpen,'Альбом ' + photos.size + '/' + ParkPhoto.tasks.length);
    }

    function snapshot() {
      const resize = Math.min(1,960 / Math.max(canvas.width,canvas.height));
      const output = document.createElement('canvas');
      output.width = Math.max(1,Math.round(canvas.width * resize));
      output.height = Math.max(1,Math.round(canvas.height * resize));
      try {
        output.getContext('2d',{alpha:false}).drawImage(canvas,0,0,output.width,output.height);
        const src = output.toDataURL('image/jpeg',.86);
        return src.startsWith('data:image/jpeg;base64,') ? src : null;
      } catch (error) { return null; }
    }

    function finishFrame(view, projection, time, bird, actor) {
      const outing = game.outing(), task = outing.photoTask();
      if (!task) { close(); return; }
      const result = ParkPhoto.grade(task.id,ParkOuting.photoCourse,{actor,mode:outing.state.mode,view,projection,time,bird});
      viewfinder.dataset.ready = String(result.ready);
      showText(title,task.title + ' · ' + (outing.state.photo.completed + 1) + '/' + ParkPhoto.tasks.length);
      markers.forEach((marker, index) => {
        const point = result.points[index];
        marker.hidden = !point || Math.abs(point.x) > .98 || Math.abs(point.y) > .98;
        if (!marker.hidden) {
          marker.style.left = ((point.x+1)*50).toFixed(2) + '%';
          marker.style.top = ((1-point.y)*50).toFixed(2) + '%';
        }
      });

      const now = performance.now();
      if (pending) {
        pending = false;
        const src = result.ready && snapshot();
        if (src && outing.recordPhoto(task.id)) {
          photos.set(task.id,src);
          game.sound('shutter');
          if (!outing.photoTask()) { refresh(); close(); return; }
          notice = 'Кадр в альбоме';
          zoom(1);
        } else notice = result.ready ? 'Кадр не сохранился · попробуй ещё раз' : 'Кадр не засчитан · ' + result.hint;
        noticeUntil = now + 1250;
      }
      showText(feedback,now < noticeUntil ? notice : result.hint || 'Можно снимать');
    }

    function openAlbum() {
      if (!game.enabled() || camera.open || album.open) return;
      const list = get('photoAlbumList');
      list.replaceChildren(...ParkPhoto.tasks.map(task => {
        const item = document.createElement('li'), heading = document.createElement('strong');
        heading.textContent = task.title;
        item.append(heading);
        const src = photos.get(task.id);
        if (!src) {
          const hint = document.createElement('p');
          hint.textContent = task.hint;
          item.append(hint);
          return item;
        }
        const img = document.createElement('img'), link = document.createElement('a');
        img.src = src;
        img.alt = task.title;
        link.href = src;
        link.download = 'solnechny-park-' + task.id + '.jpg';
        link.textContent = 'Скачать фото';
        item.append(img,link);
        return item;
      }));
      game.clearInput();
      album.showModal();
    }

    entry.addEventListener('click',toggle);
    get('photoExit').addEventListener('click',close);
    get('photoShoot').addEventListener('click',shutter);
    albumOpen.addEventListener('click',openAlbum);
    zoomButtons.forEach(button => button.addEventListener('click',() => zoom(Number(button.dataset.zoom))));

    return {camera,album,toggle,close,reset,shutter,step,drag,zoom,refresh,finishFrame};
  }

  root.ParkPhotoUI = {create};
})(window);
;
// === park-world-ui.js ===
// The venue panel and the independent survival HUD share the park's input loop.
(function (root) {
  'use strict';

  function create(game) {
    const get=id=>document.getElementById(id);
    const panel=get('venueInfo'), targets=get('galleryTargets'), dishList=get('cafeDishes');
    const health=get('survivalHealth'), stamina=get('survivalEnergy');
    const survivors=get('survivalHud'), controls=get('survivalControls'), end=get('survivalEnd'), aim=get('survivalAim');
    const fire=get('survivalFire'), reload=get('survivalReload'), reloadBar=get('survivalReloadProgress');
    const stick=get('survivalStick'), precision=get('survivalPrecision');
    const prep=get('survivalPrep'), supplies=get('survivalSupplies'), next=get('survivalNext'), rearm=get('survivalRearm');
    const weaponButtons=[...get('survivalWeapons').querySelectorAll('[data-weapon]')];
    const reloadNote=get('survivalActionNote'), pointerHelp=get('survivalPointerHelp'), capture=get('survivalMouse');
    let triggerPointer=null, stickPointer=null, currentNight=null;
    let targetPoints=null, targetSite=null;
    function set(element,value) { if (element.textContent!==value) element.textContent=value; }

    const dishes=ParkVenues.dishes.map(dish=>{
      const button=document.createElement('button');
      button.type='button';
      button.textContent=dish.title+' · '+dish.price+' ₽';
      button.addEventListener('click',()=>game.outing().orderDish(dish.id));
      return button;
    });
    dishList.append(...dishes);
    const plates=Array.from({length:6},(_,i)=>{
      const button=document.createElement('button');
      button.type='button';
      button.className='gallery-target';
      button.setAttribute('aria-label','Мишень '+(i+1));
      button.addEventListener('click',()=>game.outing().hitGallery(i));
      return button;
    });
    targets.append(...plates);

    get('venueExit').addEventListener('click',()=>game.outing().exitVenue());
    get('survive').addEventListener('click',game.startSurvival);
    get('survivalRestart').addEventListener('click',game.startSurvival);
    get('survivalHome').addEventListener('click',game.home);
    function action(button,callback) {
      button.addEventListener('click',event=>{
        callback();
        if (event.pointerType==='mouse') game.focus();
      });
    }
    weaponButtons.forEach(button=>action(button,()=>game.select(button.dataset.weapon)));
    action(reload,game.reload);
    action(precision,game.precision);
    action(next,game.nextWave);
    action(rearm,game.rearm);
    capture.addEventListener('click',game.captureMouse);

    function capturePointer(element,id) {
      try { element.setPointerCapture(id); } catch (error) { /* The pointer may have ended. */ }
    }
    fire.addEventListener('pointerdown',event=>{
      if (triggerPointer!==null || event.button!==0) return;
      event.preventDefault();
      const touch=event.pointerType!=='mouse';
      triggerPointer={id:event.pointerId,x:event.clientX,y:event.clientY,touch};
      fire.classList.add('held');
      capturePointer(fire,event.pointerId);
      game.trigger(true,false,touch);
    });
    fire.addEventListener('pointermove',event=>{
      if (!triggerPointer?.touch || triggerPointer.id!==event.pointerId) return;
      game.look(event.clientX-triggerPointer.x,event.clientY-triggerPointer.y);
      triggerPointer.x=event.clientX;triggerPointer.y=event.clientY;
    });
    for (const type of ['pointerup','pointercancel','lostpointercapture']) {
      fire.addEventListener(type,event=>{
        if (event.pointerId!==triggerPointer?.id) return;
        triggerPointer=null;
        fire.classList.remove('held');
        game.trigger(false,type!=='pointerup');
      });
    }
    fire.addEventListener('click',event=>{ if (event.detail===0) { game.trigger(true);game.trigger(false); } });

    function moveStick(event) {
      if (event.pointerId!==stickPointer?.id) return;
      const dx=event.clientX-stickPointer.x,dy=event.clientY-stickPointer.y;
      const distance=Math.hypot(dx,dy),radius=stickPointer.radius, ratio=Math.min(1,radius/(distance||1));
      const push=Math.max(0,(Math.min(1,distance/radius)-.13)/.87)/(distance||1);
      const forward=-dy*push,right=dx*push,sprint=forward>.80 && distance>=radius;
      stick.style.setProperty('--stick-x',dx*ratio+'px');
      stick.style.setProperty('--stick-y',dy*ratio+'px');
      stick.classList.toggle('sprint',sprint);
      game.move(right,forward,sprint);
    }
    stick.addEventListener('pointerdown',event=>{
      if (stickPointer || event.button!==0) return;
      event.preventDefault();
      const box=stick.getBoundingClientRect();
      stickPointer={id:event.pointerId,x:box.left+box.width/2,y:box.top+box.height/2,radius:box.width*.34};
      stick.classList.add('held');
      capturePointer(stick,event.pointerId);
      moveStick(event);
    });
    stick.addEventListener('pointermove',moveStick);
    for (const type of ['pointerup','pointercancel','lostpointercapture']) {
      stick.addEventListener(type,event=>{ if (event.pointerId===stickPointer?.id) restStick(); });
    }

    function restStick() {
      stickPointer=null;
      stick.classList.remove('held','sprint');
      stick.style.removeProperty('--stick-x');stick.style.removeProperty('--stick-y');
      game.move(0,0,false);
    }

    function resetInputs() {
      const fireId=triggerPointer?.id,stickId=stickPointer?.id;
      triggerPointer=null;
      fire.classList.remove('held');
      restStick();
      if (fireId!==undefined && fire.hasPointerCapture(fireId)) fire.releasePointerCapture(fireId);
      if (stickId!==undefined && stick.hasPointerCapture(stickId)) stick.releasePointerCapture(stickId);
    }

    function hide() {
      panel.hidden=targets.hidden=survivors.hidden=controls.hidden=end.hidden=aim.hidden=true;
      resetInputs();
      currentNight=null;
      document.body.classList.remove('venue-mode','gallery-mode','survival','survival-hit');
    }

    function venue() {
      const o=game.outing(), state=o.state, entry=state.visit.site;
      const active=!!entry, gallery=state.mode==='gallery', cafe=state.mode==='cafe';
      document.body.classList.toggle('venue-mode',active);
      document.body.classList.toggle('gallery-mode',gallery);
      panel.hidden=!active;
      targets.hidden=!gallery || state.visit.time>=entry.duration;
      if (!active) return;
      set(get('venueName'),entry.title);
      const remaining=entry.duration ? Math.ceil(entry.duration-state.visit.time) : 0;
      const wallet=state.money+' ₽';
      set(get('venueDetails'),cafe ? wallet : gallery
        ? state.visit.score+' очк. · '+(remaining ? remaining+' с · цель 10 очков' : state.visit.won ? 'Приз +100 ₽' : 'Сеанс завершён')
        : remaining ? 'Поездка · '+remaining+' с' : 'Поездка завершена');
      set(get('venueNotice'),state.messageTime>0 ? state.message : '');
      dishList.hidden=!cafe;
      if (cafe) dishes.forEach((button,i)=>{button.disabled=!!state.snackTime || state.money<ParkVenues.dishes[i].price;});
    }

    function place(button,point) {
      button.hidden=!point || Math.abs(point.x)>.98 || Math.abs(point.y)>.98;
      if (button.hidden) return;
      button.style.left=((point.x+1)*50).toFixed(2)+'%';
      button.style.top=((1-point.y)*50).toFixed(2)+'%';
    }

    function projectGallery(view,projection) {
      const o=game.outing(), target=o.galleryTarget(), site=o.state.visit.site;
      if (!target) return;
      if (targetSite!==site) {targetSite=site; targetPoints=ParkVenues.targetPositions(site);}
      plates.forEach((button,i)=>{
        const lit=i===target.index && o.state.visit.lastHit!==target.turn;
        button.dataset.lit=String(lit);
        button.dataset.bonus=String(lit && target.bonus);
        place(button,ParkPhoto.project(view,projection,targetPoints[i]));
      });
    }

    function survival(state,energy,capacity,input,aiming) {
      currentNight=state;
      document.body.classList.toggle('survival-hit',state.impact>0 && !state.over);
      survivors.hidden=false;
      controls.hidden=state.over;
      end.hidden=!state.over;
      if (state.over) aim.hidden=true;
      health.value=state.health;
      stamina.value=energy;
      stamina.max=capacity;
      set(get('survivalWave'),state.wait>0 ? 'Волна '+(state.wave+1)+' через '+Math.ceil(state.wait)+' с' :
        'Волна '+state.wave+' · зомби '+state.enemies.length+' · '+Math.ceil(state.left)+' с');
      set(get('survivalLife'),state.health+'/'+ParkSurvival.health);
      set(get('survivalScore'),state.score+' очк. · рекорд '+Math.max(state.best,state.score));
      prep.hidden=state.over || state.wait<=.10;
      if (!prep.hidden) {
        const rest=state.rest, gains=[];
        if (rest?.refilled) gains.push('патроны +'+rest.refilled);
        if (rest?.healed) gains.push('здоровье +1');
        set(supplies,rest ? (rest.cleared?'Волна отбита':'Время вышло')+(gains.length?' · '+gains.join(' · '):'') : '');
        supplies.hidden=!rest;
        rearm.hidden=!game.canRearm();
        set(next.firstElementChild,state.wave?'Следующая волна':'Начать волну');
      }
      if (state.over) {
        if (triggerPointer || stickPointer) resetInputs();
        set(get('survivalResult'),state.score+' очк. · волна '+state.wave);
        return;
      }
      const ammo=state.ammo[state.weapon], spec=ParkSurvival.weapons[state.weapon];
      weaponButtons.forEach(button=>{
        const selected=String(button.dataset.weapon===state.weapon);
        if (button.getAttribute('aria-pressed')!==selected) button.setAttribute('aria-pressed',selected);
      });
      pointerHelp.hidden=input.locked;
      pointerHelp.dataset.capture=input.lockDenied?'fallback':input.lockRequest?'pending':'available';
      capture.hidden=!input.canCapture;
      capture.disabled=!!input.lockRequest;
      precision.hidden=reload.hidden=get('survivalAmmo').hidden=!ammo;
      const pressed=String(aiming);
      if (precision.getAttribute('aria-pressed')!==pressed) precision.setAttribute('aria-pressed',pressed);
      reloadBar.hidden=!state.reloading;
      if (ammo) {
        set(get('survivalMagazine'),String(ammo.rounds));
        set(get('survivalReserve'),'/ '+ammo.reserve);
        reload.disabled=!!state.reloading || state.equip>0 || ammo.rounds>=spec.capacity || !ammo.reserve;
        if (state.reloading) reloadBar.value=1-state.reloading/spec.reload;
      }
      set(reloadNote,state.reloading ? 'Перезарядка' : !ammo ? 'Ближний бой' : !ammo.rounds ? 'Нет патронов' : '');
      set(fire.firstElementChild,ammo ? 'Огонь' : 'Удар');
    }

    function placeAim(x,y,focal) {
      if (!currentNight || currentNight.over) return;
      const spec=ParkSurvival.weapons[currentNight.weapon], kick=currentNight.shot?.age<.09 ? 3 : 0;
      aim.hidden=false;
      aim.style.left=((x+1)*50).toFixed(2)+'%';
      aim.style.top=((1-y)*50).toFixed(2)+'%';
      aim.style.setProperty('--aim-gap',Math.round(Math.max(6,spec.spread*focal*.74)+kick)+'px');
      aim.dataset.weapon=currentNight.weapon;
      aim.dataset.hit=currentNight.hit>0?(currentNight.down?'down':'hit'):'';
    }
    return {hide,venue,projectGallery,survival,placeAim,resetInputs};
  }

  root.ParkWorldUI={create};
})(window);
;
// === park.js ===
// "Молоко для малыша": a solid pram inspired by Карасунский.spz rolling
// through Солнечный остров (Krasnodar), collecting milk bottles.
//
// Same pipeline as the viewer: plain WebGL2 into a low-res buffer scaled up
// with image-rendering: pixelated, one colour stage (palettes, dithering)
// shared by everything. The ground is one quad sampling two maps built by
// tools/gen_park.py at 0.4 m per cell: surface categories from OpenStreetMap
// plus tree cover classified from satellite imagery (ground.png) and the
// satellite colour itself (albedo.jpg). Trees, buildings, rides and props are
// point clouds baked from park/park.json and streamed by sector. Landmarks
// and the pram use lit triangle meshes in the same colour stage.
(function () {
  'use strict';

  // Surface categories, as written by tools/gen_park.py (low 5 bits).
  var LAWN = 1, PATH = 2, ROAD = 3, WATER = 4, BUILDING = 5, SAND = 6, PITCH = 7, WOOD = 8, PARKING = 9,
    OUTSIDE = 10, PLAZA = 11, RIDE = 12, FENCE = 13;
  var UNREACHABLE = 32, IN_PARK = 64;
  var SOLID = {}; [WATER, BUILDING, RIDE, FENCE].forEach(function (c) { SOLID[c] = 1; });
  // per surface: top-speed factor, rolling resistance when coasting (m/s²)
  var SURF = {};
  SURF[PATH] = [1, 0.5]; SURF[ROAD] = [1, 0.45]; SURF[PLAZA] = [1, 0.6]; SURF[PARKING] = [1, 0.6];
  SURF[LAWN] = [0.62, 2.2]; SURF[WOOD] = [0.5, 2.8]; SURF[OUTSIDE] = [0.55, 2.4]; SURF[SAND] = [0.4, 3.5]; SURF[PITCH] = [0.8, 1.4];
  // Boundary traced from the user's marked aerial view; the whole forecourt is asphalt.
  var plazaAsphaltFootprint = [[53.71,-380.09],[57.96,-397.52],[52.15,-398.55],[38.61,-401.02],[16.09,-400.4],[1.04,-399.32],[-15.77,-392.47],[-16.52,-385.3],[6.47,-367.62],[34.97,-371.43]];
  // The filmed asphalt continues between the bridge landing and the square.
  var plazaApproachAsphaltFootprint = [[4.94,-407.78],[20.6,-411.04],[23.05,-399.3],[7.39,-396.04]];

  // Stroller physics, at speed ×1. Running pace with a parent behind it, a
  // short sprint on turbo; a stroller pivots on the spot, so steering works
  // at rest and tightens less than a car's.
  var RUN = 4.0, TURBO = 7.0, REVERSE = 1.8;          // m/s
  var PUSH = 3.5, BRAKE = 8;                          // m/s²
  var STAMINA = 4, REGEN = 0.5;                       // s of turbo, s regained per s
  var TURN_PIVOT = 1.9, TURN_MAX = 2.4;               // rad/s
  var STEP = 1 / 120;                                 // fixed physics step, s

  var MILK_START = 60, MILK_PER_BOTTLE = 60, MILK_CAP = 120, BOTTLES = 5;
  var FOV0 = 55 * Math.PI / 180;
  var MIN_ALPHA = 0.1;

  var PALETTES = {
    pico8: ['000000', '1d2b53', '7e2553', '008751', 'ab5236', '5f574f', 'c2c3c7', 'fff1e8',
            'ff004d', 'ffa300', 'ffec27', '00e436', '29adff', '83769c', 'ff77a8', 'ffccaa'],
    gameboy: ['0f380f', '306230', '8bac0f', '9bbc0f'],
    cga: ['000000', '55ffff', 'ff55ff', 'ffffff'],
    mono: ['000000', 'ffffff'],
  };
  var PALETTE_FLAT = {};
  Object.keys(PALETTES).forEach(function (name) {
    var pal = PALETTES[name], flat = new Float32Array(48);
    pal.forEach(function (c, i) {
      flat[i * 3] = parseInt(c.substr(0, 2), 16) / 255;
      flat[i * 3 + 1] = parseInt(c.substr(2, 2), 16) / 255;
      flat[i * 3 + 2] = parseInt(c.substr(4, 2), 16) / 255;
    });
    PALETTE_FLAT[name] = flat;
  });
  var accentCacheKey = '', accentCacheVal = [0, 0, 0];
  var SPREAD = { pico8: 0.18, gameboy: 0.3, cga: 0.45, mono: 0.6 };
  var DEFAULTS = { pix: 1, adaptive: true, speedMul: 1, palette: 'source', accent: '#e4342a', dither: false, natural: true, night: false, grain: false, mini: true, sound: true, masterVolume:82, environmentVolume:72, aimSensitivity:100 };
  var state = Object.assign({}, DEFAULTS, readSaved(), readQuery());
  state.aimSensitivity=Number.isFinite(state.aimSensitivity)?Math.max(40,Math.min(180,state.aimSensitivity)):100;
  var doomMode = false, cheatBuffer = '', cheatAt = 0, doomHorde = null, doomCorpses = [], doomKills = 0, doomGunGPU = null, doomBarrelGPU = null, doomFlameGPU = null;
  var doomMusic = new Audio();
  doomMusic.loop = true; doomMusic.volume = 0.32; doomMusic.preload = 'none';
  doomMusic.src='assets/audio/at-dooms-gate-8bit.mp3';
  var musicActive = false;
  function syncDoomMusic() {
    var active = doomMode && state.sound && state.masterVolume>0 && !document.hidden && (game.mode === 'play' || game.mode === 'free');
    if (active === musicActive) return;
    musicActive = active;
    if (active) doomMusic.play().catch(function () { musicActive = false; });
    else doomMusic.pause();
  }
  function toggleDoom() {
    if (!stroller || playerMode()) return;
    doomMode = !doomMode; document.body.classList.toggle('doom', doomMode);
    Object.keys(keys).forEach(function (k) { keys[k] = false; });
    syncDoomMusic();
    if (doomMode) doomHorde = DoomBirds.create([
      { kind: 'waterbird', birds: mallards.birds }, { kind: 'pigeon', birds: pigeons.birds },
      { kind: 'gull', birds: gulls.birds }, { kind: 'forest', birds: forestBirds.birds },
      { kind: 'small', birds: smallWildlife.birds }
    ], doomGround, rng(901 + doomKills), car);
    $('doomScore').hidden = !doomMode;
    $('modeToast').textContent = doomMode ? 'DOOM ON' : 'DOOM OFF';
    $('modeToast').classList.add('show');
    clearTimeout(toggleDoom.toast); toggleDoom.toast = setTimeout(function () { $('modeToast').classList.remove('show'); }, 2200);
  }

  var stage = document.getElementById('stage');
  var canvas = document.getElementById('c');
  var statusEl = document.getElementById('status');
  var gl = canvas.getContext('webgl2', { antialias: true, alpha: false, preserveDrawingBuffer: false });
  if (!gl) { statusEl.textContent = 'WebGL2 недоступен'; return; }

  function readSaved() { try { return JSON.parse(localStorage.getItem('pixel-park') || '{}'); } catch (e) { return {}; } }
  function readQuery() {
    var q = new URLSearchParams(location.search), out = {};
    Object.keys(DEFAULTS).forEach(function (k) {
      if (!q.has(k)) return;
      var v = q.get(k), d = DEFAULTS[k];
      out[k] = typeof d === 'number' ? Number(v) : typeof d === 'boolean' ? v !== '0' && v !== 'false' : v;
    });
    return out;
  }
  function save() { try { localStorage.setItem('pixel-park', JSON.stringify(state)); } catch (e) { /* private mode */ } }

  // ------------------------------------------------------------- shaders ---

  // One colour stage for points and ground: fog, then accent / source /
  // nearest-palette with an optional 4x4 Bayer offset in buffer pixels.
  var COLOR = '' +
    'uniform int uMode, uPalN;\n' +
    'uniform vec3 uAccent, uBg;\n' +
    'uniform vec3 uPal[16];\n' +
    'uniform float uDither, uSpread, uNatural, uDay;\n' +
    'const float B[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);\n' +
    'float bayer() { ivec2 q = ivec2(gl_FragCoord.xy) & 3; return (B[q.x + 4 * q.y] + 0.5) / 16.0; }\n' +
    'vec3 acesTone(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }\n' +
    'vec3 colorize(vec3 c, float fog) {\n' +
    '  float t = uDither > 0.5 ? bayer() : 0.5;\n' +
    '  if (uMode == 0) {\n' +
    '    float k = (0.25 + 0.9 * dot(c, vec3(0.299, 0.587, 0.114))) * (1.0 - 0.85 * fog);\n' +
    '    if (uDither > 0.5) k = floor(k * 4.0 + t) / 4.0;\n' +
    '    return uAccent * k;\n' +
    '  }\n' +
    '  c = mix(c, uBg, fog);\n' +
    '  if (uMode == 1) {\n' +
    '    if (uNatural > 0.5) {\n' +
    '      vec3 lin = max(c, 0.0); lin *= lin;\n' +
    '      vec3 mapped = acesTone(lin * 0.78) * 1.064;\n' +
    '      c = sqrt(clamp(mapped, 0.0, 1.0));\n' +
    '    }\n' +
    '    return c;\n' +
    '  }\n' +
    '  c += (t - 0.5) * uSpread;\n' +
    '  vec3 best = uPal[0]; float bd = 1e9;\n' +
    '  for (int i = 0; i < 16; i++) {\n' +
    '    if (i >= uPalN) break;\n' +
    '    vec3 e = c - uPal[i]; float dd = dot(e, e);\n' +
    '    if (dd < bd) { bd = dd; best = uPal[i]; }\n' +
    '  }\n' +
    '  return best;\n' +
    '}\n' +
    'vec3 colorizeFog(vec3 c, float fog, vec3 fogCol) {\n' +
    '  if (uMode == 1 && uNatural > 0.5) return colorize(mix(c, fogCol, fog), 0.0);\n' +
    '  return colorize(c, fog);\n' +
    '}\n';

  var SHADOW_SAMPLE_GLSL = `
    uniform highp sampler2DShadow uSunShadow;
    uniform mat4 uSunMatrix;
    uniform float uSunShadowStrength, uSunTexel;
    vec2 sampleSunShadow(vec3 worldPos, float bias) {
      if (uSunShadowStrength <= 0.001) return vec2(1.0, 0.0);
      vec4 lp = uSunMatrix * vec4(worldPos, 1.0);
      vec3 sc = lp.xyz / lp.w * 0.5 + 0.5;
      float edge = max(abs(sc.x * 2.0 - 1.0), abs(sc.y * 2.0 - 1.0));
      if (edge >= 0.996 || sc.z >= 1.0) return vec2(1.0, 0.0);
      float z = sc.z - bias;
      float r = uSunTexel * 1.35;
      float vis = 0.25 * (
        texture(uSunShadow, vec3(sc.xy + vec2(-0.62, -0.24) * r, z)) +
        texture(uSunShadow, vec3(sc.xy + vec2( 0.24, -0.62) * r, z)) +
        texture(uSunShadow, vec3(sc.xy + vec2( 0.62,  0.24) * r, z)) +
        texture(uSunShadow, vec3(sc.xy + vec2(-0.24,  0.62) * r, z))
      );
      float cover = (1.0 - smoothstep(0.80, 0.996, edge)) * uSunShadowStrength;
      return vec2(mix(1.0, vis, cover), cover);
    }
  `;

  // Points. Alpha below 0.75 marks emissive points (lamps, beacons) that
  // ignore the night dimming. uAnim 1 = fountain: aPos.xz is a jet's reach,
  // aPos.y its phase, the drop flies a parabola over time.
  var PTS_VS = '#version 300 es\n' +
    'layout(location = 0) in vec3 aPos;\n' +
    'layout(location = 1) in vec4 aCol;\n' +
    'layout(location = 2) in float aSize;\n' +
    'layout(location = 3) in mat4 aInstance;\n' +
    'uniform bool uInstanced;\n' +
    'uniform float uDensity;\n' +
    'uniform mat4 uModel, uView, uProj;\n' +
    'uniform vec3 uEye, uBg;\n' +
    'uniform float uFocal, uFogNear, uFogFar, uMaxPt, uLight, uTime, uAnim, uNatural, uRound, uDay;\n' +
    'flat out vec3 vCol, vFogCol;\n' +
    'flat out vec2 vRot;\n' +
    'flat out float vFog, vOrganic, vPointSize, vPhase;\n' +
    'void main() {\n' +
    '  vec3 p = aPos;\n' +
    '  vOrganic = aCol.a > 0.9 && aCol.a < 0.98 ? 1.0 : 0.0;\n' +
    '  float seed = fract(sin(dot(aPos.xz,vec2(12.9898,78.233)))*43758.5453);\n' +
    '  float a = seed * 6.2831853;\n' +
    '  vRot = vec2(cos(a), sin(a));\n' +
    '  vPhase = seed * 30.0;\n' +
    '  if (vOrganic > 0.5 && uNatural > 0.5) {\n' +
    '    float wind = sin(uTime * 1.1 + aPos.y * .7 + aPos.x * .3) * .045;\n' +
    '    p.xz += vec2(wind, wind * .6) * smoothstep(3., 15., aPos.y);\n' +
    '  }\n' +
    '  if (uAnim > 0.5) {\n' +
    '    float ph = fract(aPos.y + uTime * 0.55), reach = length(aPos.xz);\n' +
    '    p = vec3(aPos.x * ph, 0.6 + (5.5 - reach) * 4.0 * ph * (1.0 - ph), aPos.z * ph);\n' +
    '  }\n' +
    '  vec4 world = (uInstanced ? aInstance : uModel) * vec4(p, 1.0);\n' +
    '  vec4 v = uView * world;\n' +
    '  gl_Position = uProj * v;\n' +
    '  gl_PointSize = clamp(2.0 * aSize * uDensity * uFocal / max(-v.z, 1e-3) * mix(1., 1.18, uNatural * max(vOrganic,uRound)), 1.0, uMaxPt);\n' +
    '  vPointSize = gl_PointSize;\n' +
    '  float em = aCol.a < 0.75 ? 1.0 : 0.0;\n' +
    '  vCol = aCol.rgb * mix(uLight, 1.15, em);\n' +
    '  float dist = -v.z;\n' +
    '  float fogT = uNatural > 0.5 ? clamp((dist - uFogNear * 0.45) / max(uFogFar - uFogNear * 0.45, 1.0), 0.0, 1.0) : smoothstep(uFogNear, uFogFar, dist);\n' +
    '  float fogCurve = uNatural > 0.5 ? clamp((fogT * fogT * (3.0 - 2.0 * fogT)) * 0.84 + fogT * fogT * 0.16, 0.0, 1.0) : fogT;\n' +
    '  vFog = fogCurve * (1.0 - 0.6 * em);\n' +
    '  vec3 ray = normalize(world.xyz - uEye);\n' +
    '  vec3 horizon = mix(vec3(.76,.83,.89), vec3(.48,.66,.84), smoothstep(0., .28, max(ray.y, 0.)));\n' +
    '  float sun = max(dot(ray, normalize(vec3(-.45,.82,-.32))), 0.);\n' +
    '  horizon += vec3(1.,.87,.62) * (.12 * pow(sun, 5.) + .14 * pow(sun, 24.));\n' +
    '  vFogCol = mix(uBg, horizon, uDay);\n' +
    '}\n';
  var PTS_FS = '#version 300 es\n' +
    'precision highp float;\n' +
    'flat in vec3 vCol, vFogCol;\n' +
    'flat in vec2 vRot;\n' +
    'flat in float vFog, vOrganic, vPointSize, vPhase;\n' +
    'uniform float uRound;\n' +
    'uniform sampler2D uFoliage;\n' +
    'uniform vec3 uPointSun;\n' + COLOR +
    'out vec4 o;\n' +
    'void main() {\n' +
    '  vec3 c = vCol; float coverage = 1.;\n' +
    '  if (uNatural > .5 && vPointSize > 1.5 && max(vOrganic,uRound) > .5) {\n' +
    '    vec2 q = gl_PointCoord * 2. - 1.; float r = dot(q,q);\n' +
    '    float edge = max(.025, 2. / vPointSize);\n' +
    '    coverage = 1. - smoothstep(1. - edge, 1., r);\n' +
    '    if (coverage < .05) discard;\n' +
    '    if (vOrganic > .5) {\n' +
    '      vec3 n = vec3(q.x,-q.y,sqrt(max(0.,1.-r)));\n' +
    '      float sunShade = .94 + .16 * max(0.,dot(n,uPointSun));\n' +
    '      if (vPointSize > 3.0) {\n' +
    '        float angle = atan(q.y,q.x);\n' +
    '        float outline = r * (1. + .13 * sin(angle * 7. + vPhase));\n' +
    '        coverage *= 1. - smoothstep(.78,1.,outline);\n' +
    '        vec2 uv = vec2(vRot.x * q.x - vRot.y * q.y, vRot.y * q.x + vRot.x * q.y) * .5 + .5;\n' +
    '        vec2 leaf = texture(uFoliage, uv).rg;\n' +
    '        float leafMix = smoothstep(3.,14.,vPointSize);\n' +
    '        coverage *= mix(1.,leaf.r,leafMix);\n' +
    '        c *= sunShade * mix(1.,.74 + leaf.g * .4,leafMix);\n' +
    '      } else {\n' +
    '        c *= sunShade;\n' +
    '      }\n' +
    '      if (coverage < .05) discard;\n' +
    '    }\n' +
    '  }\n' +
    '  o = vec4(colorizeFog(c, vFog, vFogCol), coverage);\n' +
    '}\n';

  var GROUND_VS = '#version 300 es\n' +
    'layout(location = 0) in vec2 aXZ;\n' +
    'uniform mat4 uView, uProj;\n' +
    'uniform vec4 uRampFrame, uRampShape;\n' +
    'uniform int uRampPass;\n' +
    'out vec2 vXZ;\n' +
    'out float vDist;\n' +
    'out float vRampHeight;\n' +
    'float ease(float t){t=clamp(t,0.,1.);return t*t*(3.-2.*t);}\n' +
    'void main() {\n' +
    '  float height=0.;\n' +
    '  if(uRampPass==1){\n' +
    '    vec2 delta=aXZ-uRampFrame.xy;\n' +
    '    float s=dot(delta,uRampFrame.zw),l=abs(delta.x*uRampFrame.w-delta.y*uRampFrame.z);\n' +
    '    float widening=ease((s+8.)/10.),core=7.5+8.5*widening,outer=9.5+12.5*widening;\n' +
    '    height=uRampShape.z*min(ease((s-uRampShape.x)/14.),1.-ease(s/uRampShape.y))*(1.-ease((l-core)/(outer-core)));\n' +
    '  }\n' +
    '  vec4 v = uView * vec4(aXZ.x, height+float(uRampPass)*0.012, aXZ.y, 1.0);\n' +
    '  gl_Position = uProj * v;\n' +
    '  vXZ = aXZ; vDist = -v.z; vRampHeight=height;\n' +
    '}\n';
  var GROUND_FS = `#version 300 es
    precision highp float;
    precision highp int;
    in vec2 vXZ;
    in float vDist;
    in float vRampHeight;
    uniform int uRampPass;
    uniform sampler2D uGround,uAlbedo,uShadow,uAsphaltDetail,uEarthDetail,uPavementDistance,uForestContacts;
    uniform sampler2D uWaterMirror;
    uniform vec2 uScenePixel,uGroundSize;
    uniform float uMirrorStrength;
    uniform vec4 uWakeRegion,uWakeSamples[${ParkWake.capacity}];
    uniform vec3 uEye;
    uniform vec4 uStroller;
    uniform vec4 uTrainContact[4],uFrame,uPavementFrame,uForestContactFrame;
    uniform vec4 uRampFrame,uRampShape;
    uniform float uTime,uFogNear,uFogFar,uLight;
  ` + COLOR + ParkAtmosphere.glsl + SHADOW_SAMPLE_GLSL + `
    out vec4 o;
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    int groundCell(vec2 uv){return int(texture(uGround,uv).r*255.+.5);}
    int category(vec2 uv){return groundCell(uv)&31;}
    bool paved(int c){return c==2||c==3||c==9||c==11;}
    float boatWake(vec2 p,float pixel){
      vec2 domain=p-uWakeRegion.xy;
      if(uWakeRegion.w<=0.||dot(domain,domain)>uWakeRegion.z)return 0.;
      float wake=0.;
      for(int i=0;i<${ParkWake.capacity};i++){
        if(float(i)>=uWakeRegion.w)break;
        vec4 samplePoint=uWakeSamples[i];
        vec2 delta=p-samplePoint.xy;
        if(dot(delta,delta)>5.)continue;
        float age=samplePoint.w;
        vec2 direction=vec2(sin(samplePoint.z),-cos(samplePoint.z));
        float across=abs(dot(delta,vec2(-direction.y,direction.x))),back=-dot(delta,direction);
        float spread=.32+age*.76;
        float curve=across*across/(across+.18);
        float crest=abs(back-.07-age*.28+curve*.33);
        float fade=1.-smoothstep(.08,${ParkWake.lifetime},age);
        float side=(1.-smoothstep(spread*.44,spread,across))*(.32+.68*smoothstep(.03,.24,across));
        float width=.026+age*.023;
        float a=(1.-smoothstep(width,width+max(.027,pixel*.65),crest))*side*fade;
        wake=max(wake,a);
      }
      return wake*(1.-smoothstep(.08,.29,pixel));
    }
    float recordedAsphalt(vec2 p,float along,float across){
      float bridge=smoothstep(uRampShape.x-9.,uRampShape.x+2.,along)*
        (1.-smoothstep(22.,32.,along))*(1.-smoothstep(6.5,11.,across));
      float plaza=smoothstep(-30.,-20.,p.x)*(1.-smoothstep(60.,67.,p.x))*
        smoothstep(-441.,-428.,p.y)*(1.-smoothstep(-366.,-349.,p.y));
      float avenueX=19.06+.22*(p.y+369.17);
      float avenue=smoothstep(-393.,-380.,p.y)*(1.-smoothstep(-294.,-275.,p.y))*
        (1.-smoothstep(5.5,12.,abs(p.x-avenueX)));
      return max(bridge,max(plaza,avenue));
    }
    float asphaltCrack(vec2 p,float pixel){
      vec2 tile=floor(p/6.);
      float gate=step(.82,hash(tile+vec2(19.,7.)));
      vec2 local=fract(p/6.);
      float seed=hash(tile+vec2(3.,23.));
      float center=.18+.64*seed+(local.y-.5)*(.32*(hash(tile+vec2(7.,13.))-.5))
        +.025*sin(local.y*15.+seed*9.);
      float distance=abs(local.x-center)*6.;
      float lengthMask=smoothstep(.06,.19,local.y)*(1.-smoothstep(.75,.91,local.y));
      return gate*lengthMask*(1.-smoothstep(.012,.022+pixel,distance));
    }
    vec3 trailAsphalt(int trail,float pixel,float grain){
      float wear=skyNoise(vXZ*.82),broad=skyNoise(vXZ*.20);
      float detail=1.-smoothstep(.07,.30,pixel);
      float aggregate=texture(uAsphaltDetail,vXZ/1.22).r-.5;
      float repairs=smoothstep(.56,.66,wear)*smoothstep(.44,.60,broad);
      vec3 base=trail==1?vec3(.455,.440,.411):
        trail==2?vec3(.365,.393,.428):vec3(.438,.425,.405);
      vec3 color=base*(.91+.17*broad)+aggregate*.16*detail+grain*.054;
      color+=vec3(.11,.10,.086)*repairs*(trail==2?.5:1.);
      if(trail!=2)color*=1.-asphaltCrack(vXZ,pixel)*.15*detail;
      return color;
    }
    vec3 vergeColor(int cat,vec3 sat,float near,float h,float canopy){
      vec3 base=cat==8?mix(vec3(.26,.25,.15),sat,.25)*(.85+.3*h*near):
        mix(vec3(.33,.50,.22),sat,.45)*(.92+.16*h*near);
      if(uNatural<.5){
        if(cat==8&&h>.88)base=mix(base,h>.96?vec3(.78,.55,.22):vec3(.52,.40,.20),near*.6);
        return base;
      }
      vec2 t=texture(uEarthDetail,mat2(.93,.37,-.37,.93)*vXZ/2.35).rg;
      float field=skyNoise(vXZ*.28);
      vec3 turf=mix(vec3(.25,.36,.16),vec3(.38,.49,.215),field);
      vec3 earth=mix(vec3(.22,.245,.13),vec3(.33,.34,.18),field);
      vec3 leaf=mix(vec3(.42,.29,.13),vec3(.64,.50,.24),t.x);
      float cover=smoothstep(.12,.64,canopy);
      vec3 undergrowth=mix(mix(turf,earth,cover),leaf,t.y*mix(.24,.85,cover));
      return mix(undergrowth*(.82+.34*t.x),sat,.15);
    }
    vec3 landPaint(int paintCat,vec3 sat,float near,float pixel,float grain,float h,float canopy,float bridgeS,float bridgeL){
      if(paintCat==2||paintCat==11){
        vec2 size=paintCat==11?vec2(.48,.48):vec2(.6,.3);
        vec2 p=vXZ;
        p.x+=mod(floor(p.y/size.y),2.)*size.x*.5;
        vec2 cell=floor(p/size),edge=min(fract(p/size),1.-fract(p/size))*size;
        float joint=1.-smoothstep(.009,.009+max(pixel,.004),min(edge.x,edge.y));
        float jointFade=1.-smoothstep(.06,.25,pixel);
        float tile=hash(cell);
        vec3 stone=paintCat==11?mix(vec3(.58,.54,.48),vec3(.72,.68,.59),tile):mix(vec3(.62,.61,.55),vec3(.77,.73,.65),tile);
        stone=mix(stone,vec3(.57,.43,.34),step(.91,tile)*.35);
        vec3 col=mix(vec3(.67,.64,.57),stone,jointFade);
        col*=1.-joint*.25*jointFade;
        return col+grain*.10;
      }
      if(paintCat==3||paintCat==9){
        float wear=skyNoise(vXZ*.35);
        float fine=hash(floor(vXZ/.09))-.5;
        vec3 col=vec3(.43,.44,.45)*(.96+.07*wear)+fine*.018*(1.-smoothstep(.08,.2,pixel));
        if(paintCat==3&&uNatural>.5){
          float weight=recordedAsphalt(vXZ,bridgeS,bridgeL);
          if(weight>.001){
            float aggregate=texture(uAsphaltDetail,vXZ/1.24).r-.5;
            vec3 photographed=vec3(.565,.555,.53)*(.965+.065*wear)+aggregate*.28;
            col=mix(col,photographed,weight);
          }
        }
        bool entrance=vXZ.x>-24.&&vXZ.x<60.&&vXZ.y>-444.&&vXZ.y<-365.;
        if(paintCat==3&&entrance&&vDist<45.){
          float detail=1.-smoothstep(25.,45.,vDist);
          col*=1.-.23*asphaltCrack(vXZ,pixel)*detail;
        }
        return col;
      }
      if(paintCat==1||paintCat==8)return vergeColor(paintCat,sat,near,h,canopy);
      if(paintCat==7)return mix(sat,vec3(.25,.58,.28),.3)*(mod(floor(vXZ.x/4.),2.)>.5?1.:.9);
      return sat*(.94+grain*.15);
    }
    vec3 waterSurface(vec2 uv,vec3 sat,float pixel){
      float w=sin(vXZ.x*.45+uTime*.9)*sin(vXZ.y*.6-uTime*1.2);
      vec3 col=mix(vec3(.17,.32,.30),sat,.35)+(w>.82?vec3(.18):vec3(0.));
      if(uNatural>.5){
        vec3 v=normalize(uEye-vec3(vXZ.x,0.,vXZ.y));
        float shallow=0.,nearLand=0.;
        if(vDist<120.){
          vec2 o1=vec2(.75)/uFrame.zw,o2=vec2(2.3)/uFrame.zw;
          nearLand=.25*((category(uv+vec2(o1.x,0.))!=4?1.:0.)+(category(uv-vec2(o1.x,0.))!=4?1.:0.)+
            (category(uv+vec2(0.,o1.y))!=4?1.:0.)+(category(uv-vec2(0.,o1.y))!=4?1.:0.));
          float midLand=.25*((category(uv+vec2(o2.x,o2.y))!=4?1.:0.)+(category(uv+vec2(-o2.x,o2.y))!=4?1.:0.)+
            (category(uv+vec2(o2.x,-o2.y))!=4?1.:0.)+(category(uv+vec2(-o2.x,-o2.y))!=4?1.:0.));
          shallow=clamp(nearLand*.68+midLand*.42,0.,1.);
        }
        float distortion=skyNoise(vXZ*.13)*3.;
        float a=dot(vXZ,vec2(.74,.32))*2.1+uTime*.75+distortion;
        float b=dot(vXZ,vec2(-.38,.93))*3.7-uTime*1.1+distortion*.7;
        float ripple=dot(vXZ,vec2(.31,-.84))*6.2+uTime*1.3+distortion*1.6;
        float detail=(1.-smoothstep(45.,125.,vDist))*(1.-smoothstep(.13,.56,pixel));
        float amp=mix(1.,.55,shallow)*detail;
        vec3 n=normalize(vec3((cos(a)*.013+cos(b)*.009+sin(ripple)*.006)*amp,1.,
          (sin(a)*.016+cos(b)*.007+cos(ripple)*.006)*amp));
        float fresnel=.025+.975*pow(1.-max(0.,dot(n,v)),5.);
        vec3 reflection=daylightSky(reflect(-v,n),uTime);
        reflection=mix(vec3(.035,.055,.075),reflection,uDay);
        if(uMirrorStrength>0. && vDist<100.){
          vec2 mirrorUV=gl_FragCoord.xy*uScenePixel;
          vec2 border=min(mirrorUV,1.-mirrorUV);
          float rippleScale=smoothstep(0.,.035,min(border.x,border.y));
          vec4 mirror=texture(uWaterMirror,mirrorUV+n.xz*.37*rippleScale);
          reflection+=(mirror.rgb-reflection*mirror.a)*uMirrorStrength*(1.-smoothstep(45.,100.,vDist));
        }
        vec3 deep=mix(vec3(.065,.20,.205),sat,.14);
        vec3 shallowTint=mix(vec3(.13,.25,.20),sat,.22);
        vec3 waterBody=mix(deep,shallowTint,smoothstep(0.,.85,shallow));
        col=mix(waterBody,reflection,mix(.22,.14,shallow)+.75*fresnel);
        float glint=pow(max(0.,dot(n,normalize(v+SUN))),190.);
        col+=vec3(1.,.88,.64)*glint*.8*uDay*detail;
        if(shallow>.08&&vDist<75.){
          float lap=sin(uTime*1.5-shallow*13.+skyNoise(vXZ*.9)*3.2);
          float foam=smoothstep(.65,.98,lap)*smoothstep(.15,.75,nearLand)*(1.-smoothstep(35.,75.,vDist));
          col=mix(col,vec3(.56,.68,.64),foam*.24*uDay);
        }
      }
      return mix(col,vec3(.57,.73,.72),boatWake(vXZ,pixel)*.40);
    }
    void main(){
      vec2 uv=(vXZ-uFrame.xy)/uFrame.zw;
      int cell=groundCell(uv),cat=cell&31,trail=cell>>5;
      if(uRampPass==1&&(vRampHeight<.002||cat==4))discard;
      vec3 shading=texture(uShadow,uv).rgb;
      // Collision cells are wider than the rail meshes; keep their exposed edges asphalt.
      vec2 bridgeDelta=vXZ-uRampFrame.xy;
      float bridgeS=dot(bridgeDelta,uRampFrame.zw);
      float bridgeL=abs(bridgeDelta.x*uRampFrame.w-bridgeDelta.y*uRampFrame.z);
      bool onBridge=bridgeS>=uRampShape.x&&bridgeS<=0.&&bridgeL<5.;
      if(cat==13&&onBridge)cat=3;
      vec3 sat=pow(texture(uAlbedo,uv).rgb,vec3(.8))*1.2;
      float near=1.-smoothstep(12.,45.,vDist);
      // Fade subpixel grain and joints before they shimmer while moving.
      float pixel=max(length(dFdx(vXZ)),length(dFdy(vXZ)));
      float grain=(hash(floor(vXZ/.06))-.5)*(1.-smoothstep(.025,.12,pixel));
      float h=hash(floor(vXZ/.15));
      int paintCat=trail>=6&&!paved(cat)?(trail==6?3:2):cat;
      vec3 c=cat==4?waterSurface(uv,sat,pixel):landPaint(paintCat,sat,near,pixel,grain,h,shading.r,bridgeS,bridgeL);
      // Smooth 0.4 m raster stair-stepping at surface and shoreline borders.
      if(uNatural>.5&&vDist<80.&&trail==0&&!onBridge&&uGroundSize.x>1.){
        vec2 gp=uv*uGroundSize-.5;
        vec2 f=fract(gp);
        vec2 b=(floor(gp)+.5)/uGroundSize;
        vec2 stepUV=1./uGroundSize;
        int c00=category(b),c10=category(b+vec2(stepUV.x,0.)),
            c01=category(b+vec2(0.,stepUV.y)),c11=category(b+stepUV);
        if(c00!=c10||c00!=c01||c00!=c11){
          float jitter=(skyNoise(vXZ*3.6)-.5)*.22;
          vec2 fj=clamp(f+vec2(jitter,-jitter),0.,1.);
          float w00=(1.-fj.x)*(1.-fj.y),w10=fj.x*(1.-fj.y),w01=(1.-fj.x)*fj.y,w11=fj.x*fj.y;
          float wSelf=(c00==cat?w00:0.)+(c10==cat?w10:0.)+(c01==cat?w01:0.)+(c11==cat?w11:0.);
          int other=c00!=cat?c00:c10!=cat?c10:c01!=cat?c01:c11;
          float wOther=1.-wSelf;
          if(cat==4||other==4){
            int landCat=cat==4?other:cat;
            vec3 bankCol=landPaint(landCat,sat,near,pixel,grain,h,shading.r,bridgeS,bridgeL)*vec3(.82,.84,.78);
            vec3 waterCol=cat==4?c:waterSurface(uv,sat,pixel);
            float waterWeight=cat==4?wSelf:wOther;
            float shoreBlend=smoothstep(.16,.84,waterWeight);
            c=mix(bankCol,waterCol,shoreBlend);
          }else if(wOther>.01){
            vec3 otherCol=landPaint(other,sat,near,pixel,grain,h,shading.r,bridgeS,bridgeL);
            c=mix(otherCol,c,smoothstep(.22,.78,wSelf));
          }
        }
      }
      if(trail==0||trail==4){
        if(trail==4&&cat!=4)c=vergeColor(cat,sat,near,h,shading.r);
      }else{
        float distance=textureLod(uPavementDistance,(vXZ-uPavementFrame.xy)/uPavementFrame.zw,0.).r*2.-1.;
        float edge=clamp(pixel*.65,.055,.26), coverage=smoothstep(-edge,edge,distance);
        bool pavedJunction=cat==9||(cat==11&&trail!=1)||(trail==1&&cat==3)||(trail==3&&cat==2)||(trail==5&&cat==3);
        vec3 surface=c;
        if(coverage>0.){
          if(trail<4)surface=trailAsphalt(trail,pixel,grain);
          else if(trail==5){
            vec2 p=vXZ*5.1;
            p.x+=.5*mod(floor(p.y),2.);
            vec2 seam=min(fract(p),1.-fract(p));
            float tone=hash(floor(p)),joint=1.-smoothstep(.033,.13,min(seam.x,seam.y));
            float detail=1.-smoothstep(.05,.22,pixel);
            surface=mix(vec3(.44,.38,.33),mix(vec3(.39,.30,.25),vec3(.57,.52,.47),tone),detail);
            surface*=1.-joint*.26*detail;
          }else{
            float curb=smoothstep(-.05,edge,distance)*(1.-smoothstep(.11,.23+edge,distance));
            surface=mix(surface,vec3(.57,.55,.49),curb*.54*(1.-smoothstep(22.,52.,vDist)));
          }
        }
        vec3 border=trail<6&&pavedJunction?c:surface;
        if(coverage<1.&&!(trail<6&&pavedJunction))border=vergeColor(cat,sat,near,h,shading.r);
        c=mix(border,surface,coverage);
      }
      float contact=shading.b;
      for(int i=0;i<4;i++){
        vec2 d=(vXZ-uTrainContact[i].xy)/uTrainContact[i].zw;
        contact=max(contact,(1.-smoothstep(.65,1.3,length(d)))*.20);
      }
      float furnitureShade=0.;
      vec2 contactUV=vXZ-uForestContactFrame.xy;
      if(cat!=4&&all(greaterThanEqual(contactUV,vec2(0.)))&&all(lessThan(contactUV,uForestContactFrame.zw))){
        furnitureShade=textureLod(uForestContacts,contactUV/uForestContactFrame.zw,0.).r;
      }
      if(uNatural>.5&&cat!=4){
        float dapple=.78+.22*skyNoise(vXZ*1.7+vec2(sin(uTime*.5)*.12,0.));
        vec2 dyn=sampleSunShadow(vec3(vXZ.x,vRampHeight+.03,vXZ.y),.00075);
        float solidShade=mix(shading.g,(1.-dyn.x)*.82,dyn.y);
        float occlusion=max(shading.r*dapple,solidShade);
        c*=mix(vec3(1.06,1.03,.96),vec3(.50,.60,.76),occlusion*uDay);
        vec2 actorDelta=vXZ-uStroller.xy;
        vec2 d=mat2(cos(uStroller.z),-sin(uStroller.z),sin(uStroller.z),cos(uStroller.z))*actorDelta;
        vec2 footprint=uStroller.w<.5?vec2(.42,.78):uStroller.w<1.5?vec2(.38,.35):vec2(.73,1.18);
        float actorShade=(1.-smoothstep(.35,1.,length(d/footprint)))*(dyn.y>.5?.16:.27);
        if(dyn.y<.5&&uStroller.w>.5&&uStroller.w<1.5&&dot(actorDelta,actorDelta)<2.4){
          vec2 away=normalize(-SUN.xz);
          float reach=clamp(dot(actorDelta,away),0.,1.14);
          float width=mix(.20,.31,reach/1.14);
          float softShadow=(1.-smoothstep(.08,width,length(actorDelta-away*reach)))*.32*uDay;
          actorShade=max(actorShade,softShadow);
        }
        if(uStroller.w<2.5)contact+=actorShade*(1.-contact);
      }
      c*=1.-max(contact,furnitureShade);
      vec3 viewRay=normalize(vec3(vXZ.x,vRampHeight,vXZ.y)-uEye);
      float fog=uNatural>.5?aerialFogFactor(vDist,uFogNear,uFogFar):smoothstep(uFogNear,uFogFar,vDist);
      vec3 fogCol=aerialFogColor(viewRay,uDay,uBg);
      o=vec4(colorizeFog(c*uLight,fog,fogCol),1.);
    }
  `;

  var MESH_VS = `#version 300 es
    layout(location=0) in vec3 aPos;
    layout(location=1) in vec3 aNormal;
    layout(location=2) in vec3 aColor;
    layout(location=3) in float aMaterial;
    layout(location=4) in mat4 aInstance;
    uniform bool uInstanced;
    uniform mat4 uView,uProj,uModel;
    out vec3 vPos,vNormal,vColor,vLocal;
    flat out float vMaterial;
    out float vDistance;
    void main(){
      mat4 m=uInstanced?aInstance:uModel;
      vec4 world=m*vec4(aPos,1.),p=uView*world;gl_Position=uProj*p;
      vPos=world.xyz;vLocal=aPos;vNormal=mat3(m)*aNormal;vColor=aColor;vMaterial=aMaterial;vDistance=-p.z;}
  `;
  var MESH_FS = `#version 300 es
    precision highp float;
    in vec3 vPos,vNormal,vColor,vLocal;
    flat in float vMaterial;
    in float vDistance;
    uniform vec3 uEye;
    uniform sampler2D uTicketAtlas,uRideAtlas,uShoreAtlas,uVerandaAtlas,uPlanetariumAtlas,uCanopyShade;
    uniform vec4 uShadeFrame;
    uniform float uFogNear,uFogFar,uLight,uTime,uMeshCoverage;
  ` + COLOR + ParkAtmosphere.glsl + SHADOW_SAMPLE_GLSL + `
    out vec4 o;
    float cellHash(vec3 p){return fract(sin(dot(p,vec3(17.1,89.7,43.2)))*43758.5453);}
    float smoothNoise(vec3 p){
      vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      float n000=cellHash(i),n100=cellHash(i+vec3(1.,0.,0.));
      float n010=cellHash(i+vec3(0.,1.,0.)),n110=cellHash(i+vec3(1.,1.,0.));
      float n001=cellHash(i+vec3(0.,0.,1.)),n101=cellHash(i+vec3(1.,0.,1.));
      float n011=cellHash(i+vec3(0.,1.,1.)),n111=cellHash(i+vec3(1.,1.,1.));
      float nx00=mix(n000,n100,f.x),nx10=mix(n010,n110,f.x);
      float nx01=mix(n001,n101,f.x),nx11=mix(n011,n111,f.x);
      return mix(mix(nx00,nx10,f.y),mix(nx01,nx11,f.y),f.z);
    }
    void main(){
      vec3 n=normalize(vNormal);if(!gl_FrontFacing)n=-n;
      vec3 light=SUN;
      float ndl=max(0.,dot(n,light));
      float shade=.58+.42*ndl;
      float sunVis=1.;
      if(uNatural>.5&&uDay>.5&&ndl>.001&&uSunShadowStrength>.001){
        sunVis=sampleSunShadow(vPos+n*.045,mix(.0016,.00045,ndl)).x;
      }
      vec3 c=vColor;
      vec3 spec=vec3(0.);
      bool isSign=false;
      float detail=1.-smoothstep(35.,100.,vDistance);
      if(vMaterial==1.&&detail>0.){
        float fine=1.-smoothstep(.02,.12,length(fwidth(vPos)));
        float plaster=smoothNoise(vPos*7.)*.6+smoothNoise(vPos*22.)*.4;
        c*=mix(1.,.93+.14*plaster,detail*(.45+.55*fine));
      }
      if(vMaterial==4.)c*=mix(1.,.88+.12*step(.08,fract(vPos.x*2.+vPos.z*.25)),detail);
      if(vMaterial==2.){
        float sp=.14*pow(max(0.,dot(reflect(-light,n),normalize(uEye-vPos))),20.);
        shade+=sp; spec+=vec3(1.,.96,.88)*sp*sunVis*uDay;
      }
      if(vMaterial==5.&&detail>0.){
        float grain=smoothNoise(vec3(vPos.x*22.,vPos.y*2.4,vPos.z*22.))*.65+smoothNoise(vec3(vPos.x*48.,vPos.y*7.,vPos.z*48.))*.35;
        c*=mix(1.,.78+.36*grain,detail);
      }
      if(vMaterial==3.){
        float f=pow(1.-abs(dot(n,normalize(uEye-vPos))),3.);
        c=mix(c,vec3(.61,.72,.77),.22+f*.42);
        shade=.8+.2*max(0.,n.y);
      }
      if(vMaterial==6.){c=texture(uTicketAtlas,vColor.rg).rgb;shade=.94;isSign=true;}
      if(vMaterial==9.){c=texture(uRideAtlas,vColor.rg).rgb;shade=.88+.12*ndl;isSign=true;}
      if(vMaterial==13.){c=texture(uShoreAtlas,vColor.rg).rgb;shade=.94;isSign=true;}
      if(vMaterial==15.){c=texture(uVerandaAtlas,vColor.rg).rgb;shade=.94;isSign=true;}
      if(vMaterial==19.){c=texture(uPlanetariumAtlas,vColor.rg).rgb;shade=.96;isSign=true;}
      if(vMaterial==14.){
        vec3 across=normalize(vec3(n.z,0.,-n.x));
        float row=vPos.y*7.,u=dot(vPos,across)*3.2+floor(row)*.5;
        float edge=1.-smoothstep(.025,.075,abs(fract(row)-.5));
        float seam=1.-smoothstep(.015,.04,abs(fract(u)-.5));
        c*=mix(1.,.93+.11*cellHash(vec3(floor(u),floor(row),0.))-edge*.22-seam*.12,detail);
      }
      if(vMaterial==10.){
        c*=mix(1.,.97+.05*smoothNoise(vPos*32.),detail);
        shade=.68+.32*ndl;
        float sp=.18*pow(max(0.,dot(reflect(-light,n),normalize(uEye-vPos))),36.)*uDay;
        spec+=vec3(1.,.97,.90)*sp*sunVis;
      }
      if(vMaterial==11.){
        vec3 across=normalize(vec3(n.z,0.,-n.x));
        float u=dot(vPos,across),wave=sin(u*19.);
        float joint=1.-smoothstep(.015,.055,abs(fract(vPos.y*4.+wave*.055)-.5));
        c*=mix(1.,.96+.04*wave-joint*.22,detail);
        vec3 roofNormal=normalize(n+across*cos(u*19.)*.10*detail);
        ndl=max(0.,dot(roofNormal,light));
        shade=.64+.36*ndl;
      }
      if(vMaterial==12.){
        float board=fract(vPos.y*7.5),fade=1.-smoothstep(.08,.20,fwidth(vPos.y)*7.5);
        float groove=1.-smoothstep(.018,.070,abs(board-.5));
        c*=1.-groove*.28*detail*fade;
        c*=mix(1.,.93+.12*smoothNoise(vec3(vPos.x*6.,vPos.y*65.,vPos.z*6.)),detail*.65);
      }
      if(vMaterial==7.)shade=.78+.22*ndl;
      if(vMaterial==16.){
        float broad=smoothNoise(vPos*4.5),leaf=smoothNoise(vPos*14.),fine=smoothNoise(vPos*32.);
        c*=mix(1.,.72+.26*broad+.22*leaf+.14*fine,detail);
        shade=.68+.32*ndl;
      }
      if(vMaterial==17.){
        float weave=smoothNoise(vLocal*240.),fold=smoothNoise(vLocal*24.);
        c*=.93+.08*weave+.05*fold;
        shade=.69+.31*ndl;
      }
      if(vMaterial==18.){
        float groove=step(.82,fract(atan(vLocal.z,vLocal.y)*5.1));
        c*=.94+.06*smoothNoise(vLocal*180.)-.08*groove;
        shade=.72+.28*ndl;
      }
      if(vMaterial==20.){
        float visibleThread=1.-smoothstep(.002,.009,length(fwidth(vLocal)));
        float twill=sin((vLocal.y+vLocal.x*.45)*660.)*cos((vLocal.z-vLocal.x*.55)*550.);
        float textureTone=.98+.07*(smoothNoise(vLocal*90.)-.5)+twill*.055;
        c*=mix(1.,textureTone,visibleThread);
        shade=.73+.27*ndl;
      }
      if(vMaterial==21.||vMaterial==22.){
        vec3 tangent=vec3(n.z,0.,-n.x);
        tangent/=max(.0001,length(tangent));
        vec2 roof=vec2(dot(vPos,tangent),dot(vPos,cross(tangent,n)));
        vec2 grid=roof*(vMaterial==21.?vec2(3.7,3.15):vec2(1.85,.45));
        float roofDetail=1.-smoothstep(.23,.65,length(fwidth(grid)));
        vec3 roofNormal=n;
        if(vMaterial==21.){
          float row=floor(grid.y),strip=grid.x+.5*mod(row,2.);
          float lap=1.-smoothstep(.045,.19,fract(grid.y));
          float join=1.-smoothstep(.012,.073,abs(fract(strip)-.5));
          float tile=cellHash(vec3(floor(strip+.5),row,21.));
          c*=1.+roofDetail*(.18*(tile-.5)-.17*lap-.10*join);
          roofNormal=normalize(n+tangent*sin(strip*6.283)*.18*roofDetail);
        }else{
          float seam=1.-smoothstep(.018,.062,abs(fract(grid.x)-.5));
          float panel=cellHash(vec3(floor(grid.x+.5),floor(grid.y),22.));
          c*=1.+roofDetail*(.105*(panel-.5)-.18*seam);
          roofNormal=normalize(n+tangent*sin(grid.x*6.283)*.055*roofDetail);
        }
        ndl=max(0.,dot(roofNormal,light));
        float sp=.09*roofDetail*pow(max(0.,dot(reflect(-light,roofNormal),normalize(uEye-vPos))),24.)*uDay;
        shade=.64+.36*ndl+sp;
        spec+=vec3(1.,.96,.88)*sp*sunVis;
      }
      if(vMaterial==23.){
        float rain=skyNoise(vec2((vPos.x*.81+vPos.z*.64)*4.0,vPos.y*.48));
        float patina=skyNoise(vPos.xz*.62+vec2(vPos.y*.18,-vPos.y*.27));
        c*=1.-(.25*smoothstep(.36,.77,rain)+.14*patina)*detail;
        c=mix(c,c*vec3(1.06,1.015,.91),patina*.6*detail);
        float sp=.14*pow(max(0.,dot(reflect(-light,n),normalize(uEye-vPos))),15.)*uDay;
        shade+=sp; spec+=vec3(1.,.94,.82)*sp*sunVis;
      }
      if(vMaterial==8.){
        vec3 v=normalize(uEye-vPos);
        vec3 reflection=mix(vec3(.07,.09,.11),daylightSky(reflect(-v,n),uTime),uDay);
        float fresnel=pow(1.-max(0.,dot(n,v)),5.);
        c=mix(vColor,reflection,.22+.35*fresnel);
        shade=.76+.24*ndl;
        spec+=vec3(1.,.96,.88)*.34*pow(max(0.,dot(n,normalize(light+v))),65.)*uDay*sunVis;
      }
      float canopyWeight=0.;
      if(uNatural>.5&&uDay>.5&&vDistance<78.){
        vec2 shadowUV=(vPos.xz-uShadeFrame.xy)/uShadeFrame.zw;
        float canopy=texture(uCanopyShade,shadowUV).r*(1.-smoothstep(3.,18.,vPos.y));
        canopyWeight=canopy*(1.-smoothstep(46.,78.,vDistance));
      }
      float groundAo=.82+.18*smoothstep(0.,1.2,vPos.y);
      if(uNatural>.5){
        float hemi=n.y*.5+.5;
        vec3 dayAmb=mix(vec3(.44,.41,.35),vec3(.48,.56,.68),hemi);
        vec3 nightAmb=mix(vec3(.24,.28,.36),vec3(.38,.48,.66),hemi);
        vec3 amb=mix(nightAmb,dayAmb,uDay);
        float lit=sunVis*(1.-canopyWeight*.78);
        vec3 lighting=isSign
          ? mix(vec3(.68,.73,.82),vec3(1.05,1.02,.96),.32+.68*lit*(.30+.70*ndl))*mix(.62,1.,uDay)
          : amb+vec3(1.06,1.01,.90)*(ndl*lit*uDay*.56);
        c=(c*lighting+spec*(1.-canopyWeight*.75))*groundAo*uLight;
      }else{
        c=c*shade*(.78+.22*smoothstep(0.,1.2,vPos.y))*uLight;
      }
      vec3 viewRay=normalize(vPos-uEye);
      float fog=uNatural>.5?aerialFogFactor(vDistance,uFogNear,uFogFar):smoothstep(uFogNear,uFogFar,vDistance);
      vec3 fogCol=aerialFogColor(viewRay,uDay,uBg);
      o=vec4(colorizeFog(c,fog,fogCol),uMeshCoverage);
    }
  `;

  var SHADOW_VS = `#version 300 es
    layout(location=0) in vec3 aPos;
    layout(location=4) in mat4 aInstance;
    uniform bool uInstanced;
    uniform mat4 uLightVP,uModel;
    void main(){
      mat4 m=uInstanced?aInstance:uModel;
      gl_Position=uLightVP*m*vec4(aPos,1.);
    }
  `;
  var SHADOW_FS = `#version 300 es
    precision lowp float;
    void main(){}
  `;

  var MIRROR_MESH_FS = `#version 300 es
    precision highp float;
    in vec3 vPos,vNormal,vColor;
    uniform float uLight;
    out vec4 o;
    void main(){
      if(vPos.y<0.)discard;
      vec3 n=normalize(vNormal);
      if(!gl_FrontFacing)n=-n;
      float shade=.65+.35*max(0.,dot(n,normalize(vec3(-.45,.82,-.32))));
      o=vec4(vColor*shade*uLight,1.);
    }
  `;

  var MIRROR_POINT_VS = `#version 300 es
    layout(location=0) in vec3 aPos;
    layout(location=1) in vec4 aColor;
    layout(location=2) in float aSize;
    uniform mat4 uView,uProj;
    uniform float uFocal,uLight;
    out vec3 vColor;
    void main(){
      gl_Position=uProj*uView*vec4(aPos,1.);
      gl_PointSize=clamp(3.35*aSize*uFocal/max(gl_Position.w,.01),1.,15.);
      if(aPos.y<0.)gl_Position=vec4(0.,0.,2.,1.);
      vColor=aColor.rgb*uLight;
    }
  `;
  var MIRROR_POINT_FS = `#version 300 es
    precision highp float;
    in vec3 vColor;
    out vec4 o;
    void main(){
      vec2 p=gl_PointCoord*2.-1.;
      if(dot(p,p)>1.)discard;
      o=vec4(vColor,1.);
    }
  `;

  function program(vs, fs, names) {
    function sh(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    }
    var p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    var u = { prog: p };
    names.concat(['uMode', 'uPalN', 'uAccent', 'uBg', 'uPal', 'uDither', 'uSpread', 'uView', 'uProj', 'uFogNear', 'uFogFar', 'uLight', 'uTime', 'uNatural', 'uDay'])
      .forEach(function (k) { u[k] = gl.getUniformLocation(p, k); });
    return u;
  }
  var P = program(PTS_VS, PTS_FS, ['uModel', 'uEye', 'uFocal', 'uMaxPt', 'uAnim', 'uInstanced', 'uDensity', 'uPointSun', 'uRound', 'uFoliage']);
  var G = program(GROUND_VS, GROUND_FS, ['uGround', 'uAlbedo', 'uShadow', 'uAsphaltDetail', 'uEarthDetail', 'uPavementDistance', 'uPavementFrame', 'uForestContacts', 'uForestContactFrame', 'uEye', 'uStroller', 'uFrame', 'uTrainContact', 'uRampFrame', 'uRampShape', 'uRampPass', 'uWaterMirror', 'uScenePixel', 'uGroundSize', 'uMirrorStrength', 'uWakeRegion', 'uWakeSamples', 'uSunShadow', 'uSunMatrix', 'uSunShadowStrength', 'uSunTexel']);
  var M = program(MESH_VS, MESH_FS, ['uEye', 'uModel', 'uInstanced', 'uTicketAtlas', 'uRideAtlas', 'uShoreAtlas', 'uVerandaAtlas', 'uPlanetariumAtlas', 'uCanopyShade', 'uShadeFrame', 'uMeshCoverage', 'uSunShadow', 'uSunMatrix', 'uSunShadowStrength', 'uSunTexel']);
  gl.useProgram(M.prog);
  gl.uniform1f(M.uMeshCoverage, 1);
  gl.uniform1i(M.uInstanced, 0);
  var shadowProg = program(SHADOW_VS, SHADOW_FS, ['uLightVP', 'uModel', 'uInstanced']);
  gl.useProgram(shadowProg.prog);
  gl.uniform1i(shadowProg.uInstanced, 0);
  var mirrorMesh = program(MESH_VS, MIRROR_MESH_FS, ['uModel', 'uInstanced']);
  gl.useProgram(mirrorMesh.prog);
  gl.uniform1i(mirrorMesh.uInstanced, 0);
  var mirrorPoint = program(MIRROR_POINT_VS, MIRROR_POINT_FS, ['uFocal']);
  var F = null;
  if (new URLSearchParams(location.search).get('scan') !== 'points') {
    try {
      F = program(ParkGaussians.vertex, ParkGaussians.fragment(COLOR), [
        'uFocal', 'uBufferSize', 'uEye', 'uYaw', 'uSplatData', 'uSplatBands', 'uBandCount'
      ]);
    } catch (error) {
      console.warn('Резервная отрисовка сканов', error.message);
    }
  }

  var S = program(ParkAtmosphere.skyVS, ParkAtmosphere.skyFS + COLOR + `
    void main(){
      vec3 ray=normalize(uForward+vScreen.x*uAspect*uTanFov*uRight+vScreen.y*uTanFov*uUp);
      vec3 c=mix(vec3(.018,.026,.044),daylightSky(ray,uTime),uDay);
      o=vec4(colorize(c,0.),1.);
    }
  `, ['uForward','uRight','uUp','uAspect','uTanFov']);
  var skyVAO=gl.createVertexArray();
  var meshes=null, trainContacts=new Float32Array(16), avenueTrain=null, trainMeshes=null, trainMeshBytes=0;

  // Point cloud under construction: position, RGBA, world size.
  function Cloud() { this.pos = []; this.col = []; this.size = []; }
  // The static world, cut into 64 m squares so only those within sight are
  // drawn: 3+ million points in one call is too much for a phone.
  var CHUNK = 64;
  function ChunkedCloud() { this.chunks = new Map(); }
  ChunkedCloud.prototype.add = function (x, y, z, c, s, emissive, organic) {
    var k = Math.floor(x / CHUNK) + ',' + Math.floor(z / CHUNK), ch = this.chunks.get(k);
    if (!ch) { ch = new Cloud(); ch.cx = (Math.floor(x / CHUNK) + 0.5) * CHUNK; ch.cz = (Math.floor(z / CHUNK) + 0.5) * CHUNK; this.chunks.set(k, ch); }
    ch.add(x, y + ParkMeshes.terrainHeight(x,z), z, c, s, emissive, organic);
  };
  ChunkedCloud.prototype.upload = function () {
    var out = [], n = 0;
    this.chunks.forEach(function (ch) { var g = ch.upload(); g.cx = ch.cx; g.cz = ch.cz; out.push(g); n += g.n; });
    return { chunks: out, n: n };
  };
  Cloud.prototype.add = function (x, y, z, c, s, emissive, organic) {
    this.pos.push(x, y, z);
    this.col.push(clamp255(c[0]), clamp255(c[1]), clamp255(c[2]), emissive ? 128 : organic ? 240 : 255);
    this.size.push(s);
  };
  Cloud.prototype.upload = function () {
    return cloudVAO(new Float32Array(this.pos), new Uint8Array(this.col), new Float32Array(this.size));
  };
  function clamp255(v) { return v < 0 ? 0 : v > 255 ? 255 : v; }
  var cloudId = 0, meshId = 0;
  var cloudInstScratch = new Float32Array(256 * 16);
  var meshInstBuf = gl.createBuffer(), meshInstCap = 0;
  var meshInstScratch = new Float32Array(256 * 16);
  function cloudVAO(pos, col, size) {
    var attrs = [[pos, 3, gl.FLOAT, false, 4], [col, 4, gl.UNSIGNED_BYTE, true, 1], [size, 1, gl.FLOAT, false, 4]];
    var buffers = attrs.map(function (a) {
      var buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, a[0], gl.STATIC_DRAW); return buffer;
    });
    var vaos = {};
    [1, 2, 4, 8].forEach(function (stride) {
      var vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      attrs.forEach(function (a, i) {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffers[i]); gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, a[1], a[2], a[3], a[1]*a[4]*stride, 0);
      });
      vaos[stride] = vao;
    });
    var lo = [Infinity,Infinity,Infinity], hi = [-Infinity,-Infinity,-Infinity];
    for (var i=0;i<pos.length;i++) { var axis=i%3; lo[axis]=Math.min(lo[axis],pos[i]); hi[axis]=Math.max(hi[axis],pos[i]); }
    var center=lo.map(function (v,i) {return size.length ? (v+hi[i])/2 : 0;});
    var radius=size.length ? Math.hypot(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2])/2+2 : 0;
    gl.bindVertexArray(null);
    return {id: ++cloudId, vao: vaos[1], vaos: vaos, n: size.length, center: center, radius: radius, buffers: buffers, instances: gl.createBuffer(), instanceCap: 0};
  }

  function bindMeshAttribs() {
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 24, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.UNSIGNED_SHORT, true, 24, 16);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.UNSIGNED_BYTE, false, 24, 15);
  }
  function ensureMeshInstVao(mesh) {
    if (mesh.instVao) return mesh.instVao;
    var vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
    bindMeshAttribs();
    gl.bindBuffer(gl.ARRAY_BUFFER, meshInstBuf);
    for (var i = 0; i < 4; i++) {
      gl.enableVertexAttribArray(4 + i);
      gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, 64, i * 16);
      gl.vertexAttribDivisor(4 + i, 1);
    }
    gl.bindVertexArray(null);
    mesh.instVao = vao;
    return vao;
  }
  function uploadPackedMesh(packed) {
    var vao = gl.createVertexArray(), buffer = gl.createBuffer();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, packed.ab, gl.STATIC_DRAW);
    bindMeshAttribs();
    gl.bindVertexArray(null);
    return {id: ++meshId, vao: vao, instVao: null, buffer: buffer, n: packed.n, bytes: packed.n * 24,
      center: packed.center, radius: packed.radius, forestLod: packed.forestLod, trunksOnly: false};
  }
  function packMeshData(source) {
    var n = source.n, raw = source.data;
    var ab = new ArrayBuffer(n * 24);
    var f32 = new Float32Array(ab), i8 = new Int8Array(ab), u8 = new Uint8Array(ab), u16 = new Uint16Array(ab);
    for (var i = 0; i < n; i++) {
      var s = i * 10, f = i * 6, b = i * 24, u = i * 12;
      f32[f] = raw[s]; f32[f + 1] = raw[s + 1]; f32[f + 2] = raw[s + 2];
      var nx = raw[s + 3], ny = raw[s + 4], nz = raw[s + 5];
      i8[b + 12] = nx <= -1 ? -127 : nx >= 1 ? 127 : Math.round(nx * 127);
      i8[b + 13] = ny <= -1 ? -127 : ny >= 1 ? 127 : Math.round(ny * 127);
      i8[b + 14] = nz <= -1 ? -127 : nz >= 1 ? 127 : Math.round(nz * 127);
      u8[b + 15] = raw[s + 9] & 255;
      var cr = raw[s + 6], cg = raw[s + 7], cb = raw[s + 8];
      u16[u + 8] = cr <= 0 ? 0 : cr >= 1 ? 65535 : Math.round(cr * 65535);
      u16[u + 9] = cg <= 0 ? 0 : cg >= 1 ? 65535 : Math.round(cg * 65535);
      u16[u + 10] = cb <= 0 ? 0 : cb >= 1 ? 65535 : Math.round(cb * 65535);
    }
    return {ab: ab, n: n, center: source.center, radius: source.radius, forestLod: source.forestLod};
  }
  function uploadMeshData(source) {
    return uploadPackedMesh(packMeshData(source));
  }
  var meshWorkerPool = null, meshWorkerDisabled = false, meshJobSeq = 0;
  function getMeshWorkerPool() {
    if (meshWorkerDisabled || typeof Worker === 'undefined' || !window.__PARK_MESH_WORKER_URL) return null;
    if (meshWorkerPool) return meshWorkerPool;
    try {
      var count = (navigator.hardwareConcurrency || 2) > 2 ? 2 : 1;
      meshWorkerPool = [];
      for (var i = 0; i < count; i++) {
        (function () {
          var w = new Worker(window.__PARK_MESH_WORKER_URL);
          var slot = {worker: w, busy: 0, jobs: new Map()};
          w.onmessage = function (ev) {
            var msg = ev.data, job = slot.jobs.get(msg.jobId);
            if (!job) return;
            slot.jobs.delete(msg.jobId);
            slot.busy--;
            if (msg.error) job.reject(new Error(msg.error));
            else job.resolve(msg);
          };
          w.onerror = function () {
            meshWorkerDisabled = true;
            if (meshWorkerPool) {
              meshWorkerPool.forEach(function (s) {
                s.jobs.forEach(function (j) { j.fallback(); });
                s.jobs.clear();
                try { s.worker.terminate(); } catch (e) {}
              });
              meshWorkerPool = null;
            }
          };
          meshWorkerPool.push(slot);
        })();
      }
      return meshWorkerPool;
    } catch (e) {
      meshWorkerDisabled = true;
      return null;
    }
  }
  function uploadMesh(entry, signal) {
    if (signal && signal.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'));
    var pool = getMeshWorkerPool();
    if (!pool) return uploadMeshData(ParkMeshes.build(entry));
    var slot = pool[0];
    for (var i = 1; i < pool.length; i++) if (pool[i].busy < slot.busy) slot = pool[i];
    var jobId = ++meshJobSeq;
    return new Promise(function (resolve, reject) {
      slot.busy++;
      slot.jobs.set(jobId, {
        resolve: function (packed) {
          if (signal && signal.aborted) reject(new DOMException('Aborted', 'AbortError'));
          else resolve(uploadPackedMesh(packed));
        },
        reject: reject,
        fallback: function () {
          if (signal && signal.aborted) reject(new DOMException('Aborted', 'AbortError'));
          else resolve(uploadMeshData(ParkMeshes.build(entry)));
        },
      });
      slot.worker.postMessage({jobId: jobId, entry: entry});
    });
  }
  function releaseMesh(mesh){gl.deleteVertexArray(mesh.vao);if(mesh.instVao)gl.deleteVertexArray(mesh.instVao);gl.deleteBuffer(mesh.buffer);}

  function releaseCloud(c) {
    Object.keys(c.vaos).forEach(function (key) {gl.deleteVertexArray(c.vaos[key]);});
    c.buffers.forEach(function (buffer) {gl.deleteBuffer(buffer);});
    gl.deleteBuffer(c.instances);
  }
  async function loadPackedCloud(entry, signal) {
    var response=await fetch(entry.src,{signal:signal});
    if(!response.ok) throw new Error(entry.src+' '+response.status);
    var bytes=await SPZ.gunzip(await response.arrayBuffer());
    if(signal && signal.aborted) throw new DOMException('Aborted','AbortError');
    return ParkStreaming.decode(bytes);
  }

  // ------------------------------------------------------------ stroller ---

  // Cut the stroller out of the scan: find its body above the paving, take
  // the principal axis as its length, keep everything a few cm above the
  // fitted ground inside that box. Local frame: ground at y = 0, forward = -z.
  // Which end is the front was checked by eye: the handle is at the back.
  function extractStroller(c, includeSourceIndices) {
    var i, xs = [], zs = [], ys = [];
    var step = Math.max(1, Math.floor(c.n / 60000));
    for (i = 0; i < c.n; i += step) {
      if (c.col[i * 4 + 3] < MIN_ALPHA * 255) continue;
      xs.push(c.pos[i * 3]); ys.push(c.pos[i * 3 + 1]); zs.push(c.pos[i * 3 + 2]);
    }
    var cx = pct(xs, 0.5), cz = pct(zs, 0.5), near = [];
    for (i = 0; i < xs.length; i++) if (Math.hypot(xs[i] - cx, zs[i] - cz) < 3) near.push(ys[i]);
    var ground = pct(near, 0.03);

    var bx = [], bz = [];
    for (i = 0; i < c.n; i++) {
      var x = c.pos[i * 3], y = c.pos[i * 3 + 1], z = c.pos[i * 3 + 2];
      if (y > ground + 0.3 && y < ground + 1.5 && Math.hypot(x - cx, z - cz) < 1.2 && c.col[i * 4 + 3] >= MIN_ALPHA * 255) { bx.push(x); bz.push(z); }
    }
    var mx = pct(bx, 0.5), mz = pct(bz, 0.5), sxx = 0, szz = 0, sxz = 0;
    for (i = 0; i < bx.length; i++) { var dx = bx[i] - mx, dz = bz[i] - mz; sxx += dx * dx; szz += dz * dz; sxz += dx * dz; }
    var ang = 0.5 * Math.atan2(2 * sxz, sxx - szz);         // major axis
    var ax = Math.cos(ang), az = Math.sin(ang);
    var along = [], across = [];
    for (i = 0; i < bx.length; i++) {
      along.push((bx[i] - mx) * ax + (bz[i] - mz) * az);
      across.push(-(bx[i] - mx) * az + (bz[i] - mz) * ax);
    }
    var a0 = pct(along, 0.01) - 0.1, a1 = pct(along, 0.99) + 0.1;
    var c0 = pct(across, 0.01) - 0.08, c1 = pct(across, 0.99) + 0.08;
    var midA = (a0 + a1) / 2, midC = (c0 + c1) / 2, sign = -1;
    var plane = groundPlane(c, mx, mz, ax, az, a0, a1, c0, c1, ground);
    function above(j) { return c.pos[j * 3 + 1] - (plane[0] * c.pos[j * 3] + plane[1] * c.pos[j * 3 + 2] + plane[2]); }

    var keep = [];
    for (i = 0; i < c.n; i++) {
      var y2 = above(i);
      if (y2 < 0.05 || y2 > 1.6 || c.col[i * 4 + 3] < MIN_ALPHA * 255) continue;
      var dx2 = c.pos[i * 3] - mx, dz2 = c.pos[i * 3 + 2] - mz;
      var al = dx2 * ax + dz2 * az, ac = -dx2 * az + dz2 * ax;
      if (al < a0 || al > a1 || ac < c0 || ac > c1) continue;
      keep.push(i);
    }
    var pos = new Float32Array(keep.length * 3), col = new Uint8Array(keep.length * 4), size = new Float32Array(keep.length);
    keep.forEach(function (j, k) {
      var dx3 = c.pos[j * 3] - mx, dz3 = c.pos[j * 3 + 2] - mz;
      var al3 = dx3 * ax + dz3 * az - midA, ac3 = -dx3 * az + dz3 * ax - midC;
      pos[k * 3] = ac3 * sign;
      pos[k * 3 + 1] = above(j) - 0.03;
      pos[k * 3 + 2] = -al3 * sign;
      col.set(c.col.subarray(j * 4, j * 4 + 3), k * 4);
      col[k * 4 + 3] = 255;
      size[k] = Math.min(c.size[j], 0.05);
    });
    return { pos: pos, col: col, size: size, length: a1 - a0, width: c1 - c0,
      sourceIndices: includeSourceIndices ? Uint32Array.from(keep) : null };
  }

  function bundledBabyFace(x, y, z) {
    return Math.pow((x + 0.02) / 0.12, 2) +
      Math.pow((y - 0.565) / 0.07, 2) + Math.pow((z + 0.17) / 0.16, 2) < 1;
  }

  // The scan preserves the hood and basket, but its four wheels are noisy and
  // fixed in place. Replace only their low outer clusters with rolling wheels.
  function prepareStroller(s, hideBabyFace) {
    var axle = s.width * 0.38;
    var wheels = [
      { z: -s.length * 0.36, radius: Math.min(0.075, s.length * 0.065), front: true },
      { z: s.length * 0.19, radius: Math.min(0.105, s.length * 0.08), front: false }
    ];
    var pos = [], col = [], size = [], removedFace = 0;
    for (var i = 0; i < s.size.length; i++) {
      var x = s.pos[i * 3], y = s.pos[i * 3 + 1], z = s.pos[i * 3 + 2];
      // Remove the small face under the handle in the bundled scan only.
      // The separate hanging toy is behind the basket and stays intact.
      var face = hideBabyFace && bundledBabyFace(x, y, z);
      if (face) { removedFace++; continue; }
      var scannedWheel = wheels.some(function (wheel) {
        return Math.abs(Math.abs(x) - axle) < 0.085 &&
          Math.hypot(y - wheel.radius, z - wheel.z) < s.length * (wheel.front ? 0.13 : 0.145);
      });
      if (scannedWheel) continue;
      pos.push(x, y, z);
      for (var channel = 0; channel < 4; channel++) col.push(s.col[i * 4 + channel]);
      size.push(s.size[i]);
    }
    wheels.forEach(function (wheel) { wheel.gpu = buildStrollerWheel(wheel.radius); });
    return { gpu: cloudVAO(new Float32Array(pos), new Uint8Array(col), new Float32Array(size)),
      wheels: wheels, axle: axle, length: s.length, width: s.width, removedFace: removedFace };
  }

  function buildStrollerWheel(radius) {
    var cloud = new Cloud();
    for (var side = -1; side <= 1; side += 2) {
      for (var step = 0; step < 64; step++) {
        var angle = step * Math.PI / 32;
        for (var band = -1; band <= 1; band++) {
          var r = radius + band * 0.012;
          cloud.add(side * 0.025, Math.cos(angle) * r, Math.sin(angle) * r,
            band === 0 ? [26, 28, 30] : [38, 40, 42], 0.01, false);
        }
        for (var inner = 0.012; inner < radius * 0.72; inner += 0.012)
          cloud.add(side * 0.029, Math.cos(angle) * inner,
            Math.sin(angle) * inner, [32, 35, 38], 0.012, false);
      }
      for (var spoke = 0; spoke < 5; spoke++) {
        var th = spoke * Math.PI * 2 / 5;
        for (var r2 = 0.018; r2 < radius * 0.72; r2 += 0.016)
          cloud.add(side * 0.034, Math.cos(th) * r2, Math.sin(th) * r2,
            [78, 82, 84], 0.006, false);
      }
      cloud.add(side * 0.037, 0, 0, [110, 114, 115], 0.014, false);
    }
    return cloud.upload();
  }

  // The scanned paving is not level: fit y = a x + b z + c to the lowest
  // splats in 0.2 m cells of a ring around the stroller, dropping cells on
  // the curb or grass after the first pass.
  function groundPlane(c, mx, mz, ax, az, a0, a1, c0, c1, ground) {
    var cells = new Map();
    for (var i = 0; i < c.n; i++) {
      var y = c.pos[i * 3 + 1];
      if (y > ground + 0.25 || c.col[i * 4 + 3] < MIN_ALPHA * 255) continue;
      var dx = c.pos[i * 3] - mx, dz = c.pos[i * 3 + 2] - mz;
      var al = dx * ax + dz * az, ac = -dx * az + dz * ax;
      if (al < a0 - 0.6 || al > a1 + 0.6 || ac < c0 - 0.6 || ac > c1 + 0.6) continue;
      if (al > a0 && al < a1 && ac > c0 && ac < c1) continue;
      var k = Math.floor(c.pos[i * 3] / 0.2) + ',' + Math.floor(c.pos[i * 3 + 2] / 0.2);
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(i);
    }
    var pts = [];
    cells.forEach(function (list) {
      if (list.length < 4) return;
      var j0 = list[0];
      pts.push([c.pos[j0 * 3], c.pos[j0 * 3 + 2], pct(list.map(function (j) { return c.pos[j * 3 + 1]; }), 0.3)]);
    });
    var pl = [0, 0, ground];
    for (var pass = 0; pass < 3; pass++) {
      var use = pass === 0 ? pts : pts.filter(function (p) { return Math.abs(p[2] - (pl[0] * p[0] + pl[1] * p[1] + pl[2])) < 0.03; });
      if (use.length < 10) break;
      pl = fitPlane(use);
    }
    return pl;
  }
  function fitPlane(p) {   // least squares y = a x + b z + c
    var sx = 0, sz = 0, sy = 0, sxx = 0, szz = 0, sxz = 0, sxy = 0, szy = 0, n = p.length, i, j, k;
    p.forEach(function (q) { sx += q[0]; sz += q[1]; sy += q[2]; sxx += q[0] * q[0]; szz += q[1] * q[1]; sxz += q[0] * q[1]; sxy += q[0] * q[2]; szy += q[1] * q[2]; });
    var m = [[sxx, sxz, sx], [sxz, szz, sz], [sx, sz, n]], r = [sxy, szy, sy];
    for (i = 0; i < 3; i++) for (k = i + 1; k < 3; k++) { var f = m[k][i] / m[i][i]; for (j = i; j < 3; j++) m[k][j] -= f * m[i][j]; r[k] -= f * r[i]; }
    var x = [0, 0, 0];
    for (i = 2; i >= 0; i--) { var s = r[i]; for (j = i + 1; j < 3; j++) s -= m[i][j] * x[j]; x[i] = s / m[i][i]; }
    return x;
  }
  function pct(a, p) { var s = Float64Array.from(a).sort(); return s[Math.floor(p * (s.length - 1))]; }

  // --------------------------------------------------------------- world ---

  function rng(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function hexRGB(h) { return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)]; }
  function mul(c, k) { return [c[0] * k, c[1] * k, c[2] * k]; }
  var BRIGHT = ['e4342a', 'f2c12e', '2f6bd8', '2f8f4e', 'd81b7a', 'f28c28', 'f4f1e8', '29adff'].map(hexRGB);

  // October in Krasnodar: mostly green, some yellowing, a few orange.
  var CROWNS = [[[58, 98, 40], 0.5], [[74, 112, 46], 0.22], [[140, 140, 56], 0.16], [[186, 116, 46], 0.12]];
  function tree(cl, r, x, z, h, cr, trunkR) {
    // Keep the mapped trunk and collision footprint; vary only the crown silhouette.
    var form = r(), slender = form < .22, spreading = form > .72;
    var tr = trunkR || .13, top = h * (spreading ? .32 : .43);
    var bark = form < .12 ? [155, 148, 127] : [89, 72, 53];
    for (var y = 0; y < top; y += .22) {
      var taper = tr * (1 - .45 * y / top);
      for (var k = 0; k < (tr > .3 ? 4 : 1); k++) {
        var angle = r() * Math.PI * 2;
        // Preserve seeded choices; solid tapered trunks are streamed as meshes.
        r();
      }
    }
    var pick=r(),acc=0,base=CROWNS[0][0];
    for(var i=0;i<CROWNS.length;i++){acc+=CROWNS[i][1];if(pick<acc){base=CROWNS[i][0];break;}}
    var lobes=[], count=slender?4:5, rotation=r()*Math.PI*2;
    for(var j=0;j<count;j++){
      var a=rotation+j*Math.PI*2/count;
      var reach=cr*(slender?.22:spreading?.58:.43);
      var cy=h*(slender?.48+j*.095:.58+r()*.16);
      var lx=Math.cos(a)*reach,lz=Math.sin(a)*reach;
      lobes.push([lx,cy,lz,cr*(slender?.48:.64),h*(slender?.23:.26)]);
      // A few visible forks give depth without bloating every streamed sector.
      // Branches share the same solid mesh sector as the trunk.
    }
    lobes.push([0,h*.77,0,cr*(slender?.48:.58),h*.24]);
    var n=Math.round(110+cr*38);
    for(var q=0;q<n;q++){
      var l=lobes[q%lobes.length],u=r()*2-1,th=r()*Math.PI*2;
      var rad=.60+.40*Math.cbrt(r()), ss=Math.sqrt(1-u*u);
      var dx=ss*Math.cos(th),dz=ss*Math.sin(th);
      var shade=(.68+.35*Math.max(0,-.45*dx+.82*u-.32*dz))*(.9+.2*r());
      var leafSize=Math.max(.20,Math.min(.54,cr*.10))*(.8+.4*r());
      cl.add(x+l[0]+dx*rad*l[3],l[1]+u*rad*l[4],z+l[2]+dz*rad*l[3],
        mul(base,shade),leafSize,false,true);
    }
  }

  function titanOak(cl, r, x, z) {
    // Commons photographs show one broad, forked trunk, not two overlapping trees.
    var bark = [84, 69, 52], y, a, i, t;
    for (y = 0.2; y < 8.2; y += 0.22) {
      var radius = 1.18 - y * 0.065;
      for (a = 0; a < 6.283; a += 0.32)
        cl.add(x + Math.cos(a) * radius, y, z + Math.sin(a) * radius,
               mul(bark, 0.75 + r() * 0.35), 0.26, false);
    }
    var limbs = [[-8, 15, -2], [8, 16, 1], [-4, 19, 5], [5, 20, -5], [0, 22, 0]];
    limbs.forEach(function (tip, index) {
      for (t = 0; t <= 1; t += 0.045) {
        var lx = x + tip[0] * t, ly = 6.5 + (tip[1] - 6.5) * t, lz = z + tip[2] * t;
        var thick = (index < 2 ? 0.72 : 0.43) * (1 - t * 0.75);
        for (a = 0; a < 6.283; a += 0.8)
          cl.add(lx + Math.cos(a) * thick, ly, lz + Math.sin(a) * thick,
                 mul(bark, 0.8 + r() * 0.25), Math.max(0.12, thick * 0.6), false);
      }
      for (i = 0; i < 175; i++) {
        var u = r() * 2 - 1, angle = r() * 6.283, ring = Math.sqrt(1 - u * u), fill = 0.55 + 0.45 * Math.cbrt(r());
        var dx = Math.cos(angle) * ring, dz = Math.sin(angle) * ring;
        cl.add(x + tip[0] + dx * 5.2 * fill, tip[1] + u * 3.2 * fill,
               z + tip[2] + dz * 5.2 * fill,
               mul([67, 107, 43], 0.72 + r() * 0.4), 0.52 + r() * 0.3, false, true);
      }
    });
    var fence = [[x-2.5,z-2.5],[x+2.5,z-2.5],[x+2.5,z+2.5],[x-2.5,z+2.5],[x-2.5,z-2.5]];
    polyline(fence, 0.25, function (fx, fz, s) {
      cl.add(fx, 0.85, fz, [63, 78, 64], 0.07, false);
      if (s % 1.6 < 0.25) for (var fy = 0.18; fy < 0.9; fy += 0.18)
        cl.add(fx, fy, fz, [63, 78, 64], 0.08, false);
    });
  }

  function buildWorld(park) {
    var r = rng(11), cl = new ChunkedCloud();
    var oakSites = park.landmarks.filter(function (lm) { return lm.kind === 'oak'; });
    var hiddenTree = { add: function () {} };
    park.trees.forEach(function (t) {
      var crowdedOak = ParkMeshes.centralClearsTree(t[0],t[1]) || ParkMeshes.verandaClearsTree(t[0],t[1]) || oakSites.some(function (oak) { return Math.hypot(t[0] - oak.at[0], t[1] - oak.at[1]) < 7.5; });
      // Consume the same seeded choices so nearby removal does not alter the rest of the park.
      tree(crowdedOak ? hiddenTree : cl, r, t[0], t[1], t[2], t[3]);
    });
    ParkMeshes.centralTrees.forEach(function(t,i){tree(cl,rng(6121+i),t[0],t[1],t[2],t[3]);});

    // Save the former wall and roof colours for the solid facade sectors.
    var WALLS = [[214, 200, 176], [190, 176, 160], [222, 216, 204], [176, 150, 120], [200, 190, 200]], ROOFS = [[120, 70, 60], [90, 90, 96], [140, 100, 80]];
    var buildingFinishes={};
    park.buildings.forEach(function (b, index) {
      if(ParkMeshes.buildingIds.indexOf(index)!==-1){
        // Preserve the removed point models' palette draws for neighbouring colours.
        if([2,4,26,47,48,67,68,76,77,94,113,115,122,123,125,126,128].indexOf(index)>=0){r();r();}
        if(b.dome) for (var draw = 0; draw < 5202; draw++) r();
        return;
      }
      var wall = WALLS[Math.floor(r() * WALLS.length)], roof = ROOFS[Math.floor(r() * ROOFS.length)];
      if (b.pts.length >= 3) buildingFinishes[index]=[wall,roof];
    });

    park.rides.forEach(function (ride,index) {
      // Keep the old palette draws so removing point models does not move neighbouring scenery.
      if(index===3||index===8||index===23||index===28||index===29||index===45||index===46){r();return;}
      if (ride.name !== 'Круговой обзор' && ParkMeshes.rideIds.indexOf(index)===-1) r();
    });
    park.fences.forEach(function (f) {
      polyline(f.pts, 0.3, function (x, z, s) {
        if(ParkMeshes.safariReplacesFence(x,z)||ParkMeshes.suspension.fenceGap(x,z)||ParkMeshes.zoo.replacesFence(x,z)||ParkIsland.replacesFence(x,z))return;
        var post = (s % 2.5) < 0.3;
        for (var y = 0.15; y < f.h; y += post ? 0.15 : 0.45) cl.add(x, y, z, post ? [70, 70, 64] : [96, 112, 92], post ? 0.12 : 0.08, false);
      });
    });
    var entranceRoad = park.bridges.find(function (b) { return b.osm_id === 27081408; });
    park.bridges.forEach(function (b) {
      // OSM maps the entrance road and its two sidewalks as three ways.
      // The roadside rails belong to the sidewalks, not to a second road deck.
      if (b.osm_id === 27081408 || b.osm_id === 46869602) return;
      if (b.osm_id === 176130545 || b.osm_id === 176130547) return; // Solid entrance rails.
      var p = b.pts;
      var entranceWalk = b.osm_id === 176130545 || b.osm_id === 176130547;
      var outerSide = 0;
      if (entranceWalk && entranceRoad) {
        var start = p[0], end = p[1], seg = Math.hypot(end[0] - start[0], end[1] - start[1]) || 1;
        var ox = -(end[1] - start[1]) / seg * b.w / 2, oz = (end[0] - start[0]) / seg * b.w / 2;
        var roadStart = entranceRoad.pts[0];
        outerSide = Math.hypot(start[0] + ox - roadStart[0], start[1] + oz - roadStart[1]) >
                    Math.hypot(start[0] - ox - roadStart[0], start[1] - oz - roadStart[1]) ? 1 : -1;
      }
      for (var side = -1; side <= 1; side += 2) {
        var off = [];
        for (var i = 0; i < p.length; i++) {
          var a = p[Math.max(0, i - 1)], c = p[Math.min(p.length - 1, i + 1)], L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
          off.push([p[i][0] - (c[1] - a[1]) / L * b.w / 2 * side, p[i][1] + (c[0] - a[0]) / L * b.w / 2 * side]);
        }
        if (entranceWalk) {
          var outer = side === outerSide;
          polyline(off, 0.22, function (x, z, s) {
            cl.add(x, 0.12, z, outer ? [144, 141, 132] : [184, 183, 174], 0.17, false);
            cl.add(x, 0.35, z, outer ? [155, 151, 141] : [205, 207, 200], 0.12, false);
            if (outer) {
              cl.add(x, 1.03, z, [229, 232, 226], 0.075, false);
              if (s % 3.2 < 0.22) {
                for (var y = 0.38; y < 1.1; y += 0.16)
                  cl.add(x, y, z, [165, 161, 150], 0.25, false);
              }
            }
          });
          // The white ring pattern and stone parapet are visible in the 2026 entrance footage.
          for (var j = 0; outer && j + 1 < off.length; j++) {
            var from = off[j], to = off[j + 1], length = Math.hypot(to[0] - from[0], to[1] - from[1]);
            if (!length) continue;
            var ux = (to[0] - from[0]) / length, uz = (to[1] - from[1]) / length;
            for (var center = 0.8; center < length - 0.7; center += 1.55)
              for (var angle = 0; angle < 6.283; angle += 0.24) {
                var along = center + Math.cos(angle) * 0.63;
                cl.add(from[0] + ux * along, 0.66 + Math.sin(angle) * 0.32,
                       from[1] + uz * along, [226, 230, 225], 0.065, false);
              }
          }
          continue;
        }
        polyline(off, 0.15, function (x, z, s) {
          cl.add(x, 1.05, z, [200, 200, 205], 0.08, false); cl.add(x, 0.55, z, [160, 160, 165], 0.06, false);
          var phase = (s % 0.8) / 0.8 * Math.PI*2;
          var curve = 0.3*Math.sin(phase);
          cl.add(x,0.55+curve,z,[180,184,180],0.045,false);
          cl.add(x,0.55-curve,z,[180,184,180],0.045,false);
          cl.add(x,0.08,z,[165,161,148],0.13,false);
          if (s % 2 < 0.15) for (var y = 0; y < 1.05; y += 0.12) cl.add(x, y, z, [120, 120, 125], 0.07, false);
        });
      }
    });
    // Keep the photographed line of sight across the forecourt free of old mapped lamps.
    var plazaOpenSightline = [[11,-407],[43,-405],[47,-387],[13,-388]];
    var bridgeLandingSightline = [[5,-415],[20,-415],[23,-399],[7,-399]];
    park.props.forEach(function (p) {
      var kind = p[0], x = p[1], z = p[2], y;
      if (kind === 'lamp') {
        if (inside(plazaOpenSightline,x,z) || inside(bridgeLandingSightline,x,z) || ParkIsland.replacesLamp(x,z)) return;
        for (y = 0; y < 4; y += 0.12) cl.add(x, y, z, [52, 52, 56], 0.07, false);
        cl.add(x, 4.1, z, [255, 226, 160], 0.32, true);
        cl.add(x, 3.95, z, [255, 210, 130], 0.22, true);
      }
    });
    park.landmarks.forEach(function (lm) {
      if (!ParkMeshes.planetarium.isBust(lm)) buildLandmark(cl, r, lm);
    });
    buildEntranceDetails(cl, r, park.approach);
    return Object.assign(cl.upload(),{buildingFinishes:buildingFinishes});
  }

  // The western alley centerline is OSM way 176130555; its width and street furniture
  // follow the user's plaza/alley footage, with approximate offsets from that line.
  function buildEntranceDetails(cl, r, approach) {
    if (!approach || !approach.alley) return;
    var alley = approach.alley;
    var a = alley[1], b = alley[2], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    var nx = -(b[1] - a[1]) / length, nz = (b[0] - a[0]) / length;
    [-8, 8].forEach(function (offset) {
      var x = a[0] + nx * offset, z = a[1] + nz * offset;
      [-0.65,0.65].forEach(function (dx) {[-0.65,0.65].forEach(function (dz) {
        for(var y=0;y<10;y+=.16) cl.add(x+dx,y,z+dz,[174,181,180],.09,false);
      });});
      for(var y=1;y<=10;y+=1.5) for(var t=-.65;t<=.65;t+=.13) {
        cl.add(x+t,y,z-.65,[120,128,127],.065,false);cl.add(x+t,y,z+.65,[120,128,127],.065,false);
      }
      for(var dx=-1;dx<=1;dx+=.5) {cl.add(x+dx,9.5,z-.8,[54,58,58],.22,false);cl.add(x+dx,9.5,z+.8,[54,58,58],.22,false);}
      for(var y=1.2;y<5.3;y+=.22) for(var dx=-.5;dx<=.5;dx+=.22) cl.add(x+dx,y,z,[139,163,99],.15,false);
    });
    // A single raised planting edge is visible on the west side of this alley.
    polyline(ParkMeshes.alleyEdge(alley), .22, function (x, z, s) {
      // Keep the planting colours tied to the same seeded sequence.
      for (var y = .1; y < .55; y += .15) r();
      if (s > 5 && s < 53 && s % 9 < .22) {
        for (var cy = .6; cy < 5.5; cy += .18) for (var angle = 0; angle < 6.28; angle += .55) {
          var rad = (1 - cy / 5.8) * .95;
          cl.add(x + nx * 1.4 + Math.cos(angle) * rad, cy,
                 z + nz * 1.4 + Math.sin(angle) * rad,
                 mul([40, 69, 37], .85 + r() * .35), .24, false);
        }
      }
    });
  }

  function bbox(p) {
    var b = [1e9, 1e9, -1e9, -1e9];
    p.forEach(function (q) { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); });
    return b;
  }
  function inside(p, x, z) {
    var c = false;
    for (var i = 0, j = p.length - 1; i < p.length; j = i++) {
      if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
    }
    return c;
  }
  // Walk a polyline at a fixed spacing: fn(x, z, distance along).
  function polyline(p, step, fn) {
    var acc = 0;
    for (var i = 0; i + 1 < p.length; i++) {
      var a = p[i], c = p[i + 1], L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      for (var s = 0; s < L; s += step) fn(a[0] + (c[0] - a[0]) * s / L, a[1] + (c[1] - a[1]) * s / L, acc + s);
      acc += L;
    }
  }

  // Unidentified rides retain their OSM footprints but use open, low structures.
  // The old solid striped roofs hid paths and neighbouring attractions.
  function buildLandmark(cl, r, lm) {
    var x = lm.at[0], z = lm.at[1], y, a, k;
    if (lm.kind === 'fountain') {
      for (a = 0; a < 6.283; a += 0.04) for (y = 0; y < 0.6; y += 0.15) cl.add(x + Math.cos(a) * 4, y, z + Math.sin(a) * 4, [170, 165, 155], 0.15, false);
      for (k = 0; k < 900; k++) { var rr = Math.sqrt(r()) * 3.9, t = r() * 6.283; cl.add(x + Math.cos(t) * rr, 0.45, z + Math.sin(t) * rr, [90, 150, 170], 0.25, false); }
    } else if (lm.kind === 'monument') {
      for (var gx = -1.5; gx <= 1.5; gx += 0.2) for (var gz = -1.5; gz <= 1.5; gz += 0.2) for (y = 0; y < 1.2; y += 0.3) cl.add(x + gx, y, z + gz, [120, 110, 105], 0.2, false);
      for (y = 1.2; y < 7; y += 0.15) for (a = 0; a < 6.283; a += 0.6) cl.add(x + Math.cos(a) * 0.45 * (1 - (y - 1.2) / 8), y, z + Math.sin(a) * 0.45 * (1 - (y - 1.2) / 8), [140, 128, 110], 0.15, false);
    } else if (lm.kind === 'oak') {
      titanOak(cl, r, x, z);
    } else if (lm.kind === 'pier' && ParkOuting.dockHeight(x, z) === null) {
      var best = 0, bestScore = -1;
      for (a = 0; a < 6.283; a += 0.2) {                 // face the open water
        var sc = 0; for (k = 2; k < 14; k += 2) if ((catRaw(x + Math.sin(a) * k, z - Math.cos(a) * k) & 31) === WATER) sc++;
        if (sc > bestScore) { bestScore = sc; best = a; }
      }
      var ux = Math.sin(best), uz = -Math.cos(best);
      for (var s = -1; s < 10; s += 0.3) for (var w = -1.5; w <= 1.5; w += 0.3) cl.add(x + ux * s - uz * w, 0.35, z + uz * s + ux * w, (Math.floor(s / 0.6) % 2) ? [150, 110, 70] : [130, 92, 58], 0.2, false);
    }
  }

  // The Ferris wheel turns; its wheel and cabins use separate mesh transforms.
  function buildWheel(lm, r) {
    var parts = ParkFerris.build(ParkMeshes.Geometry,lm.d / 2);
    // Preserve the generator state consumed by the original 24 cabins.
    for (var i = 0; i < 24 * 40 * 2; i++) r();
    var bytes=[parts.frame,parts.wheel,...parts.cabins].reduce(function (sum,part) {return sum+part.data.byteLength;},0);
    return { frame:uploadMeshData(parts.frame), wheel:uploadMeshData(parts.wheel),
      cabins:parts.cabins.map(uploadMeshData), bytes:bytes,
      x:lm.at[0], z:lm.at[1], hub:parts.hub, radius:parts.radius, yaw:ParkFerris.yaw };
  }
  function buildFountainJets(lm, r) {
    var cl = new Cloud();
    for (var k = 0; k < 1400; k++) {
      var reach = k < 300 ? r() * 0.4 : 1.2 + r() * 2.4, a = r() * 6.283;
      cl.add(Math.cos(a) * reach, r(), Math.sin(a) * reach, [200, 225, 240], 0.11, false);
    }
    return { cloud: cl.upload(), x: lm.at[0], z: lm.at[1] };
  }

  // A milk bottle, 0.5 m tall so it reads from a distance, with a light
  // beacon above it that shows through the trees.
  function buildBottle() {
    var cl = new Cloud(), y, a;
    for (y = 0; y < 0.5; y += 0.02) {
      var rad = y < 0.34 ? 0.11 : y < 0.4 ? 0.11 - (y - 0.34) * 1.1 : 0.045;
      var c = y < 0.4 ? [246, 244, 236] : y < 0.43 ? [230, 230, 235] : [64, 130, 220];
      if (y > 0.08 && y < 0.24) c = [80, 150, 230];              // label
      for (a = 0; a < 6.283; a += 0.02 / rad) cl.add(Math.cos(a) * rad, y, Math.sin(a) * rad, c, 0.025, false);
    }
    for (y = 0.8; y < 9; y += 0.22) cl.add(0, y, 0, [235, 245, 255], 0.09 + (9 - y) * 0.004, true);
    return cl.upload();
  }

  // Tree trunks for collisions, bucketed by 8 m cells.
  var trunkGrid = new Map();
  function indexTrunks(trees) {
    trees.forEach(function (t) {
      var k = Math.floor(t[0] / 8) + ',' + Math.floor(t[1] / 8);
      if (!trunkGrid.has(k)) trunkGrid.set(k, []);
      trunkGrid.get(k).push(t);
    });
  }
  function nearTrunk(x, z, rad) {
    var gx = Math.floor(x / 8), gz = Math.floor(z / 8);
    for (var a = -1; a <= 1; a++) for (var b = -1; b <= 1; b++) {
      var list = trunkGrid.get((gx + a) + ',' + (gz + b));
      if (list) for (var i = 0; i < list.length; i++) if (Math.hypot(list[i][0] - x, list[i][1] - z) < rad) return true;
    }
    return false;
  }

  var park = null, cats = null, groundTex = null, albedoTex = null, shadowTex = null, foliageTex = null, ticketAtlasTex = null, rideAtlasTex = null, shoreAtlasTex = null, verandaAtlasTex = null, planetariumAtlasTex = null, groundVAO = null, rampVAO = null, rampVertexCount = 0, world = null, stroller = null;
  var asphaltDetailTex = null, earthDetailTex = null, pavementDistanceTex = null, forestContactTex = null;
  var ferris = null, jets = null, bottleGPU = null;
  var scanStream = null, scanRadius = 156;
  var gulls = { birds: [] }, gullGPU = null, gullWingGPU = null, nextGullCry = 0;
  var smallWildlife = { birds: [], squirrels: [] }, smallGPU = {};
  var nextBark = 3, nextPant = 0, nextJayRattle = 0, nextJayMeow = 20;
  var forestBirds = { birds: [], groups: [], woodpeckers: [] }, forestGPU = [], forestWingGPU = [], nextCaw = 4;
  var zoo={animals:[]},zooGPU={},zooMeshBytes=0;
  var dogs = { dogs: [] }, dogGPU = [], dogLegGPU = [];
  var pigeons = { groups: [], birds: [] }, pigeonGPU = null, wingGPU = null, nextCoo = 2;
  var mallards = { groups: [], ducks: [], coots: [], birds: [] }, duckGPU = [], duckTime = 0, nextQuack = 3, nextCoot = 8;

  function buildMallards() {
    mallards = Mallards.create(park, catAt, rng(83));
    duckGPU = [{male: false}, {male: true}, {kind: 'coot'}, {kind: 'shelduck', male: true}, {kind: 'shelduck', male: false}, {kind: 'grebe'}].map(function (bird) {
      var cl = new Cloud();
      Mallards.shape(bird.male, function (x, y, z, c, s, em) { cl.add(x, y, z, c, s, em); }, bird.kind);
      return cl.upload();
    });
    Mallards.update(mallards.birds, 0);
  }

  function buildPigeons() {
    pigeons = Pigeons.create(park, function (x, z) {
      return [PATH, PLAZA].indexOf(catAt(x, z)) >= 0 && !nearTrunk(x, z, 0.6) && !blockedAt(x, z, 0);
    }, rng(251));
    var body = new Cloud(), wing = new Cloud();
    Pigeons.shape(function (x, y, z, c, s, em) { body.add(x, y, z, c, s, em); }, false);
    Pigeons.shape(function (x, y, z, c, s, em) { wing.add(x, y, z, c, s, em); }, true);
    pigeonGPU = body.upload(); wingGPU = wing.upload();
  }

  function buildGulls() {
    gulls = Gulls.create(mallards.groups, rng(941));
    var body = new Cloud(), wing = new Cloud();
    Gulls.shape(function (x, y, z, c, size, em) { body.add(x, y, z, c, size, em); }, false);
    Gulls.shape(function (x, y, z, c, size, em) { wing.add(x, y, z, c, size, em); }, true);
    gullGPU = body.upload(); gullWingGPU = wing.upload();
  }
  function buildForestBirds() {
    forestBirds = ForestBirds.create(park.trees, function (x, z) {
      var raw = catRaw(x, z);
      return (raw & 31) === WOOD && !!(raw & IN_PARK) && !(raw & UNREACHABLE) && nearTrunk(x, z, 8) && !nearTrunk(x, z, 0.8) && !blockedAt(x, z, 0);
    }, rng(1201), park.start, function (x, z) {
      var wooded = 0;
      [8, 16, 24].forEach(function (r) { for (var a = 0; a < 12; a++) if (catAt(x + Math.cos(a * Math.PI / 6) * r, z + Math.sin(a * Math.PI / 6) * r) === WOOD) wooded++; });
      return wooded >= 20;
    }, function (x, z) {
      var raw = catRaw(x, z), surface = raw & 31;
      return !!(raw & IN_PARK) && !(raw & UNREACHABLE) && !SOLID[surface] && !nearTrunk(x, z, 0.5) && !blockedAt(x, z, 0);
    });
    ['rook', 'woodpecker', 'crow', 'spottedWoodpecker', 'jay'].forEach(function (kind) {
      var body = new Cloud(), wing = new Cloud();
      ForestBirds.shape(kind, function (x, y, z, c, size, em) { body.add(x, y, z, c, size, em); }, false);
      ForestBirds.shape(kind, function (x, y, z, c, size, em) { wing.add(x, y, z, c, size, em); }, true);
      forestGPU.push(body.upload()); forestWingGPU.push(wing.upload());
    });
  }
  function buildSmallWildlife() {
    var paved = { groups: pigeons.groups.filter(function (g) { return !!(catRaw(g.x, g.z) & IN_PARK); }),
      canLand: function (x, z) { var raw = catRaw(x, z); return !!(raw & IN_PARK) && !(raw & UNREACHABLE) && pigeons.canLand(x, z); } };
    smallWildlife = SmallWildlife.create(park, paved, forestBirds, rng(2017));
    ['sparrow', 'tit', 'wagtail', 'squirrel'].forEach(function (kind) {
      smallGPU[kind] = {};
      var parts = kind === 'squirrel' ? ['body', 'tail', 'nut'] : kind === 'wagtail' ? ['body', 'tail'] : ['body', 'wing', 'tail'];
      parts.forEach(function (part) {
        var cloud = new Cloud();
        SmallWildlife.shape(kind, part, function (x, y, z, color, size, em) { cloud.add(x, y, z, color, size, em); });
        smallGPU[kind][part] = cloud.upload();
      });
    });
  }
  function smallBirdCall(d) {
    wildlifeSound(d.species,d,34);
  }

  function nearestCaller(birds, range, grounded) {
    var nearest=null, best=range*range;
    for (var i=0;i<birds.length;i++) {
      var d=birds[i];
      if (d.dead || grounded && d.flight) continue;
      var dx=d.x-car.x,dz=d.z-car.z, distance=dx*dx+dz*dz;
      if (distance>=best) continue;
      best=distance;
      nearest=d;
    }
    return nearest;
  }

  function jaySoundTick(dt) {
    if (!parkAudio.ready()) return;
    nextJayRattle-=dt; nextJayMeow-=dt;
    if (nextJayRattle>0 && nextJayMeow>0) return;
    var d=nearestCaller(forestBirds.jays,32);
    if (!d) { nextJayMeow=20; nextJayRattle=1.5; return; }
    if (nextJayRattle<=0) {
      nextJayRattle=wildlifeSound('jay',d,32) ? 3.8+Math.random()*3.1 : 1.6;
    }
    if (nextJayMeow<=0) {
      wildlifeSound('mimic',d,26);
      nextJayMeow=20;
    }
  }

  function forestCall(d) {
    if (d.dead || d.species==='jay') return;
    var species=d.species==='spottedWoodpecker'?'spotted':d.species==='woodpecker'?'woodpecker':'crow';
    wildlifeSound(species,d,46);
  }

  function forestTick(dt) {
    ForestBirds.update(forestBirds,dt,forestCall,car,dogs.dogs);
    if (!parkAudio.ready()) return;
    nextCaw-=dt;
    if(nextCaw>0)return;
    var corvids=forestBirds.birds.filter(d=>d.species==='crow'||d.species==='rook');
    var caller=nearestCaller(corvids,43);
    if(caller) forestCall(caller);
    nextCaw=caller?8+Math.random()*10:2.5;
  }

  function dogSoundTick(dt) {
    if (!parkAudio.ready() || doomMode) return;
    nextBark -= dt; nextPant -= dt;
    dogs.dogs.forEach(function (d) { d.barkWait = Math.max(0, (d.barkWait || 0) - dt); });
    var nearby = dogs.dogs.filter(function (d) { return Math.hypot(d.x - car.x, d.z - car.z) < 28; });
    function bark(d) {
      d.barkSeries = { bursts: 1 + Math.floor(Math.random() * 2), notes: 1 + Math.floor(Math.random() * 2), wait: 0 };
      d.barkWait = nextBark = 13 + Math.random() * 12;
    }
    nearby.forEach(function (d) {
      if (d.barkWait > 0 || d.barkSeries) return;
      var nearFlock = pigeons.groups.some(function (g) {
        return Math.hypot(g.x - d.x, g.z - d.z) < 13 && g.birds.some(function (b) { return !b.dead && !b.flight && Math.hypot(b.x - d.x, b.z - d.z) < 8; });
      });
      if (nearFlock) bark(d);
    });
    if (nextBark <= 0) {
      var caller = nearby.find(function (d) { return d.barkWait <= 0 && !d.barkSeries; });
      if (caller) bark(caller); else nextBark = 1;
    }
    nearby.forEach(function (d) {
      var series = d.barkSeries;
      if (!series) return;
      series.wait -= dt;
      if (series.wait > 0) return;
      animalSound(d, 'bark');
      if (--series.notes > 0) series.wait = 0.55 + Math.random() * 0.22;
      else if (--series.bursts > 0) { series.notes = 1 + Math.floor(Math.random() * 2); series.wait = 1.1 + Math.random() * 1.1; }
      else { d.barkSeries = null; d.barkWait = Math.max(d.barkWait, 3); }
    });
    var runner = nearby.find(function (d) { return d.v > 1.2 && Math.hypot(d.x - car.x, d.z - car.z) < 9; });
    if (nextPant <= 0 && runner) { animalSound(runner, 'pant'); nextPant = .90 + Math.random() * .55; }
  }

  function buildZoo(){
    zoo=ParkZoo.create(catRaw);
    ParkZoo.pens.forEach(function(p){
      var parts={};['body','leg'].forEach(function(part){
        var g=new ParkMeshes.Geometry();ParkZoo.animal(g,p.id,part);
        var source={data:new Float32Array(g.data),n:g.data.length/10,center:[0,2,0],radius:7};
        parts[part]=uploadMeshData(source);zooMeshBytes+=source.data.byteLength;
      });zooGPU[p.id]=parts;
      park.labels.unshift([p.name,[p.x,p.z],22]);
    });
  }
  function buildDogs() {
    dogs = Dogs.create(park, pigeons.groups, function (x, z) {
      var raw = catRaw(x, z), surface = raw & 31;
      return !!(raw & IN_PARK) && !(raw & UNREACHABLE) && [LAWN, PATH, ROAD, WOOD, PITCH, PLAZA].indexOf(surface) >= 0 && !nearTrunk(x, z, 0.7) && !blockedAt(x, z, 0);
    }, rng(771));
    dogGPU = [0, 1, 2, 3].map(function (coat) {
      var body = new Cloud(), leg = new Cloud();
      Dogs.shape(coat, function (x, y, z, c, s, em) { body.add(x, y, z, c, s, em); }, false);
      Dogs.shape(coat, function (x, y, z, c, s, em) { leg.add(x, y, z, c, s, em); }, true);
      dogLegGPU.push(leg.upload()); return body.upload();
    });
  }

  function duckTick(dt) {
    duckTime += dt;
    if (!doomMode) Mallards.update(mallards.birds, dt);
    if (!inPark() || !parkAudio.ready() || doomMode || game.mode==='survival') return;
    function callNearby(birds) {
      var d=nearestCaller(birds,43);
      return d && wildlifeSound(d.species==='coot'?'coot':d.male?'drake':'mallard',d,43);
    }
    nextQuack -= dt; nextCoot -= dt;
    if (nextQuack <= 0) nextQuack = callNearby(mallards.ducks) ? 4 + Math.random() * 4 : 2;
    if (nextCoot <= 0) nextCoot = callNearby(mallards.coots) ? 15 + Math.random() * 13 : 3;
    nextCoo -= dt;
    if (nextCoo <= 0) {
      var caller=nearestCaller(pigeons.birds,31,true);
      nextCoo=wildlifeSound('pigeon',caller,31) ? 8+Math.random()*6 : 2;
    }
  }
  function doomGround(x, z) {
    var raw = catRaw(x, z), surface = raw & 31;
    return !!(raw & IN_PARK) && !(raw & UNREACHABLE) && !SOLID[surface] && surface !== OUTSIDE && !nearTrunk(x, z, 0.3) && !blockedAt(x, z, 0);
  }
  function buildDoomGuns() {
    var body = new Cloud(), barrels = new Cloud(), flame = new Cloud();
    for (var z = -0.35; z <= 0.12; z += 0.025) for (var a = 0; a < Math.PI * 2; a += 0.18) {
      body.add(Math.cos(a) * 0.075, Math.sin(a) * 0.075, z, [62, 65, 69], 0.028, false);
    }
    for (var i = 0; i < 6; i++) {
      var cx = Math.cos(i * Math.PI / 3) * 0.067, cy = Math.sin(i * Math.PI / 3) * 0.067;
      for (var bz = -0.95; bz <= 0.14; bz += 0.025) for (var ba = 0; ba < Math.PI * 2; ba += 0.55) {
        barrels.add(cx + Math.cos(ba) * 0.025, cy + Math.sin(ba) * 0.025, bz, [112, 117, 123], 0.023, false);
      }
    }
    for (var fz = 0; fz > -0.36; fz -= 0.018) for (var fa = 0; fa < Math.PI * 2; fa += 0.65) {
      var radius = 0.055 * (1 + fz / 0.36);
      flame.add(Math.cos(fa) * radius, Math.sin(fa) * radius, fz, fz > -0.10 ? [255, 247, 176] : [255, 125, 24], 0.04, true);
    }
    doomGunGPU = body.upload(); doomBarrelGPU = barrels.upload(); doomFlameGPU = flame.upload();
  }
  function catRaw(x, z) {
    var j = Math.floor((x - park.x0) / park.mpp), i = Math.floor((z - park.z0) / park.mpp);
    if (i < 0 || j < 0 || i >= park.h || j >= park.w) return WATER;    // edge of the map
    return cats[i * park.w + j];
  }
  function catAt(x, z) {
    var bridge = ParkMeshes.suspension.surface(x, z);
    if (bridge !== null) return bridge;
    return ParkOuting.dockHeight(x, z) === null ? catRaw(x, z) & 31 : PATH;
  }

  function loadImage(url) {
    return new Promise(function (res, rej) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { rej(new Error(url)); }; im.src = url; });
  }

  // ---------------------------------------------------------------- math ---

  function perspective(fovy, aspect, near, far) {
    var f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
  }
  function ortho(left, right, bottom, top, near, far) {
    var lr = 1 / (left - right), bt = 1 / (bottom - top), nf = 1 / (near - far);
    return [-2 * lr, 0, 0, 0, 0, -2 * bt, 0, 0, 0, 0, 2 * nf, 0, (left + right) * lr, (top + bottom) * bt, (far + near) * nf, 1];
  }
  function lookAt(e, t) {
    var z = norm([e[0] - t[0], e[1] - t[1], e[2] - t[2]]);
    var x = norm(cross([0, 1, 0], z)), y = cross(z, x);
    return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1];
  }
  function norm(v) { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function hex(h) { h = h.replace('#', ''); return [0, 2, 4].map(function (i) { return parseInt(h.substr(i, 2), 16) / 255; }); }
  function mat4mul(a, b) {
    var o = new Array(16);
    for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return o;
  }
  function yawMat(th, x, y, z) { var c = Math.cos(th), s = Math.sin(th); return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, x, y, z, 1]; }
  function rollMat(th) { var c = Math.cos(th), s = Math.sin(th); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; }
  var IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

  // ---------------------------------------------------------- simulation ---

  var car = { x: 0, z: 0, heading: 0, v: 0, odo: 0, wheelTravel: 0, steer: 0, stamina: STAMINA };
  var cam = { yaw: 0, orbit: 0, pitch: 0.28, dist: 4.4, top: false, shake: 0, fov: FOV0, footReach: 1 };
  var keys = {};
  var game = { mode: 'menu', milk: MILK_START, found: 0, time: 0, bottles: [], starveT: 0, lastTick: 0 };
  var outing = null, outingGPU = null, carouselGPU = null, horizonGPU = null, pausedMode = null;
  var venues = null, orbiter = null, visitors = [], visitorTime = 0, survival = null;
  var combat = {pitch:-.10,x:0,y:0,drag:null,inside:false,locked:false,canCapture:!!stage.requestPointerLock,
    lockRequest:null,lockDenied:false,fire:new Set(),queued:null,precision:false,rightAim:false,wheelAt:0,wheelDelta:0};
  var photoInput = Object.freeze({});
  var photoUI = ParkPhotoUI.create(canvas,{
    outing:function () { return outing; }, enabled:function () { return game.mode === 'walk' && !calibrationMode; },
    bearing:function () { return cam.yaw + cam.orbit; }, clearInput:clearKeys, sound:sfx
  });
  var worldUI = ParkWorldUI.create({
    outing:function () { return outing; }, startSurvival:function (event) {
      startGame('survival');
      if (isMouseActivation(event)) captureCombatMouse();
    },
    home:function () { game.mode='menu'; pausedMode=null; showMenu(); },
    trigger:function (pressed,cancelled,touch) {
      if (pressed && touch) { combat.x=combat.y=0;combat.inside=false; }
      combatTrigger('button',pressed);
      if (cancelled && combatActive()) { combat.queued=null;survival.cancelAttack(); }
    },
    select:selectCombatWeapon,
    reload:function () { if (combatActive()) survival.reload(); },
    precision:toggleCombatPrecision,
    captureMouse:function () { captureCombatMouse(true); },
    move:function (right,forward,sprint) {
      keys.moveRight=right;keys.moveForward=forward;keys.moveSprint=sprint;
    },
    look:function (dx,dy) { if (combatActive()) turnCombat(dx,dy,true); },
    nextWave:function () { if (combatActive()) survival.nextWave(); },
    rearm:function () { if (combatActive()) survival.rearm(); },
    canRearm:function () { return survival.canRearm(); },
    focus:function () { stage.focus({preventScroll:true}); }
  });
  var outingLabels = { walk: 'Пешком', drive: 'Электромобиль', bike:'Велосипед', train: 'Паровозик', carousel: 'Карусель', fish: 'Рыбалка',
    cafe:'Кафе',gallery:'Тир',attraction:'Аттракцион' };
  var outingYaw = { train: 1.14, carousel: Math.PI, fish: -.31 };

  function playerMode() { return game.mode==='walk' || game.mode==='survival'; }
  function outbreakScene() { return game.mode==='survival' || pausedMode==='survival'; }
  function inPark() { return game.mode === 'play' || game.mode === 'free' || playerMode(); }
  function steerable(mode) { return mode === 'drive' || mode === 'bike' || mode === 'sail'; }
  function combatActive() { return game.mode==='survival' && survival && !survival.state.over; }

  function combatPrecision() {
    return combatActive() && survival.state.weapon!=='axe' && (combat.precision || combat.rightAim);
  }

  function toggleCombatPrecision() {
    if (combatActive() && survival.state.weapon!=='axe') combat.precision=!combat.precision;
  }

  function selectCombatWeapon(id) {
    if (!combatActive() || !survival.select(id)) return;
    combat.precision=combat.rightAim=false;
    combat.queued=null;
  }

  function combatEye(ground) {
    var bob=car.v>.1 ? .017*Math.sin(outing.state.gaitPhase*2) : 0;
    return [car.x,ground+1.61+bob,car.z];
  }

  function combatAim() {
    return {origin:combatEye(ParkMeshes.terrainHeight(car.x,car.z)),
      direction:ParkSurvival.cameraRay(cam.yaw+cam.orbit,combat.pitch,combat.x,combat.y,cam.fov,canvas.width/canvas.height)};
  }

  function combatTrigger(source,pressed) {
    if (!pressed) { combat.fire.delete(source); return; }
    if (!combatActive() || combat.fire.has(source)) return;
    combat.fire.add(source);
    combat.queued=combatAim();
  }

  function clearKeys() {
    Object.keys(keys).forEach(function (k) { keys[k] = false; });
    combat.queued=combat.drag=null;
    combat.inside=combat.precision=combat.rightAim=false;
    combat.wheelDelta=combat.wheelAt=0;
    combat.fire.clear();
    worldUI?.resetInputs();
    if (survival) survival.cancelAttack();
    document.querySelectorAll('#pad button.on').forEach(function (b) { b.classList.remove('on'); });
    if (outing && (playerMode() || pausedMode === 'walk' || pausedMode==='survival')) outing.stopWalking();
  }

  function respawn() {
    car.x = park.start[0]; car.z = park.start[1]; car.heading = park.start[2]; car.v = 0; car.steer = 0; car.stamina = STAMINA; car.odo = 0; car.wheelTravel = 0;
    cam.yaw = car.heading; cam.orbit = 0;
  }

  function blockedCircle(x, z, radius, motorized) {
    return SOLID[catAt(x, z)] || SOLID[catAt(x + radius, z)] || SOLID[catAt(x - radius, z)] ||
      SOLID[catAt(x, z + radius)] || SOLID[catAt(x, z - radius)] ||
      motorized && (ParkOuting.dockHeight(x, z) !== null || ParkMeshes.suspension.height(x, z) !== null) ||
      ParkZoo.solid(x, z, radius) || ParkOutingMeshes.staticBlocked(x, z, radius) ||
      ParkIsland.solid(x, z, radius) ||
      avenueTrain && ParkAvenueTrain.blockedAt(avenueTrain, x, z, radius) || nearTrunk(x, z, radius + .25);
  }

  function walkCameraBlocked(x, y, z, radius) {
    var above = y - ParkMeshes.terrainHeight(x, z);
    if (above < radius) return true;
    if (above > 7 + radius) return false;
    // Use taller building footprints and a lower height for fences and kiosks.
    var minCol = Math.max(0, Math.floor((x - radius - park.x0) / park.mpp));
    var maxCol = Math.min(park.w - 1, Math.floor((x + radius - park.x0) / park.mpp));
    var minRow = Math.max(0, Math.floor((z - radius - park.z0) / park.mpp));
    var maxRow = Math.min(park.h - 1, Math.floor((z + radius - park.z0) / park.mpp));
    for (var row = minRow; row <= maxRow; row++) {
      for (var col = minCol; col <= maxCol; col++) {
        var surface = cats[row * park.w + col] & 31;
        if (surface === BUILDING || (surface === FENCE && above < 2.8 + radius)) return true;
      }
    }
    return nearTrunk(x, z, .24 + radius);
  }

  function combatOccluded(x,y,z) {
    if (walkCameraBlocked(x,y,z,.038)) return true;
    var above=y-ParkMeshes.terrainHeight(x,z);
    return above<2.35 && (ParkIsland.solid(x,z,.035) || ParkZoo.solid(x,z,.035) ||
      above<1.12 && ParkOutingMeshes.staticBlocked(x,z,.035) ||
      avenueTrain && ParkAvenueTrain.blockedAt(avenueTrain,x,z,.035));
  }

  function openWater(x,z,radius) {
    if (x - radius < park.x0 || z - radius < park.z0 ||
      x + radius >= park.x0 + park.w * park.mpp || z + radius >= park.z0 + park.h * park.mpp) return false;
    var diagonal = radius * Math.SQRT1_2;
    return catAt(x,z) === WATER &&
      catAt(x - radius,z) === WATER && catAt(x + radius,z) === WATER &&
      catAt(x,z - radius) === WATER && catAt(x,z + radius) === WATER &&
      catAt(x - diagonal,z - diagonal) === WATER && catAt(x + diagonal,z - diagonal) === WATER &&
      catAt(x - diagonal,z + diagonal) === WATER && catAt(x + diagonal,z + diagonal) === WATER;
  }

  // Strollers and electric cars use footprints that account for their length.
  var RAD = 0.3;
  function blockedAt(x, z, h) {
    var off = stroller.length / 2 - RAD, sx = Math.sin(h) * off, sz = -Math.cos(h) * off;
    return blockedCircle(x - sx, z - sz, RAD) || blockedCircle(x + sx, z + sz, RAD);
  }

  function outingChanged(mode,preserveCamera) {
    if (!preserveCamera) {
      if (mode === 'walk') cam.yaw += cam.orbit;
      else cam.yaw = car.heading + (outingYaw[mode] || 0);
      cam.orbit = 0;
      cam.top = false;
      cam.pitch = { train:.145, carousel:.33, fish:.27, sail:.22,attraction:.16,gallery:.1,cafe:.22 }[mode] || .25;
      cam.dist = { walk:4.35, drive:5.7, bike:4.65, sail:6.15, train:4.95, carousel:5.1, fish:4.55,
        attraction:3.6,gallery:2.7,cafe:4.35 }[mode];
      cam.footReach = 1;
    }
    $('outingTitle').textContent = mode === 'sail' ? outing.state.vehicle.name : outingLabels[mode];
    $('outingHelp').textContent = {
      drive:'W / S — газ и тормоз · A / D — руль',
      bike:'W / S — ход и тормоз · A / D — руль',
      sail:'W / S — ход · A / D — поворот · Shift — тормоз',
      walk:'WASD / стрелки · Shift — бег · E — действие'
    }[mode] || '';
    $('pad').querySelector('[data-k="turbo"]').textContent = mode === 'sail' ? 'стоп' : mode === 'walk' ? 'бег' : 'турбо';
    document.body.classList.toggle('outing-drive', steerable(mode));
    document.body.classList.toggle('outing-mounted', mode !== 'walk');
    document.body.classList.toggle('outing-sail', mode === 'sail');
    clearKeys();
  }

  function outingUI(active) {
    document.body.classList.toggle('outing', active);
    $('outingInfo').hidden = !active;
    if (!active) {
      document.body.classList.remove('outing-drive', 'outing-mounted', 'outing-sail');
      $('outingPrompt').hidden = true;
      $('pad').querySelector('[data-k="turbo"]').textContent = 'турбо';
    }
  }

  function physics(dt) {
    var starving = game.mode === 'play' && game.milk <= 0;
    var fwd = keys.up && !starving, back = keys.down && !starving;
    var steerIn = starving ? 0 : (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    car.steer += (steerIn - car.steer) * (1 - Math.exp(-dt * 10));        // a hand on the handle, not a switch

    var surf = SURF[catAt(car.x, car.z)] || [0.6, 2.4];
    var turbo = keys.turbo && fwd && car.stamina > 0;
    if (turbo) car.stamina = Math.max(0, car.stamina - dt);
    else car.stamina = Math.min(STAMINA, car.stamina + REGEN * dt);
    var top = (turbo ? TURBO : RUN) * state.speedMul * surf[0];

    if (fwd && back) {
      car.v = Math.sign(car.v) * Math.max(0, Math.abs(car.v) - BRAKE * dt);
    } else if (fwd && !back) {
      if (car.v < 0) car.v = Math.min(0, car.v + BRAKE * dt);
      else if (car.v < top) car.v = Math.min(top, car.v + PUSH * state.speedMul * (turbo ? 1.6 : 1) * dt * (1 - 0.6 * car.v / Math.max(top, 0.1)));
      else car.v = Math.max(top, car.v - surf[1] * 2 * dt);           // rolled onto grass
    } else if (back && !fwd) {
      if (car.v > 0) car.v = Math.max(0, car.v - BRAKE * dt);
      else car.v = Math.max(-REVERSE * state.speedMul, car.v - PUSH * dt);
    } else {
      var drag = surf[1] + 0.04 * car.v * car.v;
      car.v = car.v > 0 ? Math.max(0, car.v - drag * dt) : Math.min(0, car.v + drag * dt);
    }
    if (!(fwd && back) && (fwd || back || Math.abs(car.v) > 0.05)) {
      var hx = Math.sin(car.heading) * 0.5, hz = -Math.cos(car.heading) * 0.5;
      var grade = ParkMeshes.terrainHeight(car.x + hx, car.z + hz) - ParkMeshes.terrainHeight(car.x - hx, car.z - hz);
      car.v = Math.max(-REVERSE * state.speedMul, Math.min(top, car.v - 6 * grade * dt));
    }

    var sp = Math.abs(car.v);
    var rate = TURN_PIVOT + (TURN_MAX - TURN_PIVOT) * Math.min(1, sp / 1.5);
    rate /= 1 + Math.max(0, sp - 3) * 0.18;
    var dh = car.steer * rate * dt * (car.v < -0.05 ? -1 : 1);
    if (!blockedAt(car.x, car.z, car.heading + dh)) car.heading += dh;

    var sx = Math.sin(car.heading), sz = -Math.cos(car.heading);
    var mx = sx * car.v * dt, mz = sz * car.v * dt;
    if (!mx && !mz) return;
    if (!blockedAt(car.x + mx, car.z + mz, car.heading)) {
      car.x += mx; car.z += mz; car.odo += sp * dt; car.wheelTravel += car.v * dt; return;
    }
    // Slide along whatever we hit, losing the speed that went into it.
    var canX = !blockedAt(car.x + mx, car.z, car.heading), canZ = !blockedAt(car.x, car.z + mz, car.heading);
    var impact = sp;
    if (canX && (!canZ || Math.abs(mx) >= Math.abs(mz))) { car.x += mx; car.odo += Math.abs(mx); car.wheelTravel += Math.sign(car.v) * Math.abs(mx); car.v *= Math.abs(sx) * 0.9 + 0.05; impact = sp * Math.abs(sz); }
    else if (canZ) { car.z += mz; car.odo += Math.abs(mz); car.wheelTravel += Math.sign(car.v) * Math.abs(mz); car.v *= Math.abs(sz) * 0.9 + 0.05; impact = sp * Math.abs(sx); }
    else { car.v = 0; }
    if (impact > 1.5) { cam.shake = Math.min(0.25, impact * 0.04); sfx('bump'); }
  }

  // --------------------------------------------------------------- bottles ---

  function spawnBottle() {
    var dmin = 25, dmax = Math.min(240, 90 + game.found * 15);
    for (var tries = 0; tries < 900; tries++) {
      var a = Math.random() * 6.283, d = dmin + Math.random() * (dmax - dmin);
      var x = car.x + Math.sin(a) * d, z = car.z - Math.cos(a) * d;
      var raw = catRaw(x, z), c = raw & 31;
      if (raw & UNREACHABLE || !(raw & IN_PARK)) continue;
      var onWay = c === PATH || c === ROAD || c === PLAZA;
      if (tries < 600 ? !onWay : !(onWay || c === LAWN || c === WOOD || c === PITCH)) continue;
      if (nearTrunk(x, z, 1.2) || blockedAt(x, z, 0)) continue;
      if (game.bottles.some(function (b) { return Math.hypot(b.x - x, b.z - z) < 30; })) continue;
      game.bottles.push({ x: x, z: z, phase: Math.random() * 6.283 });
      return true;
    }
    return false;
  }

  function startGame(mode) {
    if (!stroller || !outing) return;
    photoUI.reset();
    worldUI.hide();
    clearKeys();
    pausedMode = null;
    respawn();
    game.mode = mode; game.milk = MILK_START; game.found = 0; game.time = 0; game.bottles = []; game.starveT = 0;
    if (mode === 'play') for (var i = 0; i < BOTTLES; i++) spawnBottle();
    outingUI(playerMode());
    if (playerMode()) {
      if (doomMode) {
        doomMode = false;
        document.body.classList.remove('doom');
        $('doomScore').hidden = true;
        syncDoomMusic();
      }
      $('outingPlaces').value = '';
      outing.begin();
      cam.yaw = car.heading;
    }
    if (mode === 'survival') {
      survival.begin();
      var arena=[[21,-374,3.12],[24,-368,3.02],[ParkOuting.start.x,ParkOuting.start.z,ParkOuting.start.heading]]
        .find(function (entry) { return !outing.walkBlocked(entry[0],entry[1]); });
      positionWalkTour(arena,'');
      combat.pitch=-.10;
      combat.x=combat.y=0;
      document.body.classList.add('survival');
    }
    document.body.classList.toggle('free', mode !== 'play');
    setMenuOpen(false);
    if (playerMode()) setPanelCollapsed(true);
    audio();
  }

  function resumeGame(event) {
    if (!pausedMode) return;
    game.mode = pausedMode;
    pausedMode = null;
    clearKeys();
    outingUI(playerMode());
    if (playerMode()) outingChanged(outing.state.mode,true);
    document.body.classList.toggle('survival', game.mode==='survival');
    document.body.classList.toggle('free',game.mode !== 'play');
    setMenuOpen(false);
    audio();
    syncDoomMusic();
    if (game.mode==='survival' && isMouseActivation(event)) captureCombatMouse();
  }

  function walkTour(id) {
    if (id === 'planetarium') return ParkMeshes.planetarium.tour;
    if (id === 'administration') return ParkAdministration.tour;
    if (id === 'rink') return ParkRinkSite.tour;
    if (id === 'courts') return ParkEastCourts.tour;
    if (venues) {
      var alias={rides:'ride-r16',gallery:'ride-r46',cafe:'cafe-b47'};
      var site=venues.rides.concat(venues.cafes).find(function (entry) {return entry.id===(alias[id] || id);});
      if (site) return [site.gate.x,site.gate.z,site.gate.heading];
    }
    if (Object.hasOwn(ParkOuting.tours,id)) return ParkOuting.tours[id];
    return Object.hasOwn(ParkIsland.tours,id) ? ParkIsland.tours[id] : null;
  }

  function positionWalkTour(stop, id) {
    if (!stop || outing.walkBlocked(stop[0],stop[1])) return;
    Object.assign(car,{x:stop[0],z:stop[1],heading:stop[2]});
    Object.assign(cam,{yaw:car.heading,orbit:0,pitch:.18,dist:5,top:false});
    if (id === 'safari') outing.trackDelivery();
  }

  function gameOver() {
    game.mode = 'over';
    pausedMode = null;
    audio();
    var best = readBest(), mins = Math.floor(game.time / 60), secs = Math.floor(game.time % 60);
    var record = game.found > best.found || (game.found === best.found && game.time > best.time);
    if (record) { best = { found: game.found, time: game.time }; try { localStorage.setItem('pixel-park-best', JSON.stringify(best)); } catch (e) { /* ok */ } }
    $('card').dataset.state = 'over';
    $('title').textContent = 'Малыш проголодался';
    $('body').hidden = false;
    $('body').textContent = 'Молоко кончилось, коляска остановилась.';
    $('stats').hidden = false;
    $('stats').textContent = 'Бутылочек: ' + game.found + ' · время: ' + mins + ':' + String(secs).padStart(2,'0') +
      ' · проехали ' + Math.round(car.odo) + ' м · ' + (record ? 'Новый рекорд!' : 'Рекорд: ' + best.found + ' бут.');
    $('walk').textContent = 'Гулять пешком';
    $('play').textContent = 'Ещё раз';
    clearKeys();
    setMenuOpen(true);
    sfx('over');
  }
  function readBest() { try { return JSON.parse(localStorage.getItem('pixel-park-best')) || { found: 0, time: 0 }; } catch (e) { return { found: 0, time: 0 }; } }

  var raceBestKey = 'pixel-park-cart-race-v1';
  function readRaceBest() { try { return Number(localStorage.getItem(raceBestKey)); } catch (e) { return null; } }
  function saveRaceBest(seconds) { try { localStorage.setItem(raceBestKey,String(seconds)); } catch (e) { /* ok */ } }
  function readSurvivalBest() { try { return Number(localStorage.getItem('pixel-park-survival-v1')); } catch (e) { return 0; } }
  function saveSurvivalBest(score) {
    try { localStorage.setItem('pixel-park-survival-v1',String(Math.max(readSurvivalBest()||0,score))); } catch (e) { /* ok */ }
  }

  function gameTick(dt) {
    if (game.mode !== 'play') return;
    game.time += dt;
    game.milk = Math.max(0, game.milk - dt);
    if (game.milk > 0 && game.milk < 10 && Math.floor(game.milk) !== game.lastTick) { game.lastTick = Math.floor(game.milk); sfx('tick'); }
    for (var i = game.bottles.length - 1; i >= 0; i--) {
      var b = game.bottles[i];
      if (Math.hypot(b.x - car.x, b.z - car.z) < 1.4) {
        game.bottles.splice(i, 1);
        game.found++;
        game.milk = Math.min(MILK_CAP, game.milk + MILK_PER_BOTTLE);
        pop('+' + MILK_PER_BOTTLE + ' с');
        sfx('pick');
        spawnBottle();
      }
    }
    while (game.bottles.length < BOTTLES && spawnBottle()) { /* top up */ }
    if (game.milk <= 0) {
      game.starveT += dt;
      if (game.starveT > 0.6 && Math.abs(car.v) < 0.05) gameOver();
    }
  }

  var popT = 0;
  function pop(text) { var el = $('pop'); el.textContent = text; el.style.opacity = '1'; el.style.top = '34%'; popT = performance.now(); }

  // ---------------------------------------------------------------- sound ---

  var parkAudio=ParkAudio.create(doomMusic), mixAt=0, warmedAudio=false;
  var audioRays=[[1,0],[-1,0],[0,1],[0,-1],[.707,.707],[-.707,.707],[-.707,-.707],[.707,-.707]];
  var shoreRanges=[4,11,23,39];
  var plazaAudio=[{x:26,z:-345},{x:-64,z:-275},{x:86,z:-365}];

  function soundPolicy() {
    parkAudio.configure({enabled:state.sound,visible:!document.hidden,
      active:inPark() || game.mode==='over',volume:state.masterVolume,ambience:state.environmentVolume});
  }

  function primeParkAudio() {
    if(warmedAudio || !parkAudio.ready())return;
    warmedAudio=true;
    parkAudio.prime([stepMaterial(car.x,car.z),'step-hard','pick','tick','pigeon','shutter','board','latch','over']);
  }

  function audio() {
    soundPolicy();
    primeParkAudio();
    if (game.mode==='survival') parkAudio.prime(['pistol','shotgun','swing','reload','contact']);
  }

  function unlockParkAudio(event) {
    if(!event.isTrusted || !state.sound ||
       (!inPark() && !event.target.closest?.('[data-game-start], #sound')))return;
    soundPolicy();
    parkAudio.unlock().then(audio);
  }

  ['pointerup','click','keydown'].forEach(type=>document.addEventListener(type,unlockParkAudio,true));
  document.addEventListener('visibilitychange',function () {
    if (document.hidden && combatActive()) clearKeys();
    audio();syncDoomMusic();
  });

  function wildlifeSound(key, d, range, volume) {
    if(!d || d.dead || doomMode || game.mode==='survival')return false;
    return parkAudio.shot(key,{at:d,range,volume});
  }

  function animalSound(d,kind) {
    wildlifeSound(kind,d,kind==='gull'?52:kind==='pant'?11:32);
  }

  function flapSound(group) {
    wildlifeSound('flap',group,25,group.size==='solo'?.65:1);
  }

  function sfx(kind, options) {
    parkAudio.shot(kind,options);
  }

  function stepMaterial(x,z) {
    if(ParkOuting.dockHeight(x,z)!==null || ParkMeshes.suspension.height(x,z)!==null)return 'step-wood';
    var cat=catAt(x,z);
    if(cat===WOOD || cat===LAWN || cat===PITCH)return 'step-grass';
    if(cat===SAND || cat===OUTSIDE)return 'step-gravel';
    return 'step-hard';
  }

  function footContact(x,z,side,fast) {
    if(!parkAudio.ready())return;
    parkAudio.shot(stepMaterial(x,z),{pan:side*.11,volume:fast?1.06:.79,rate:fast?1.06:1,variation:.14});
  }

  function waterAtEar(yaw) {
    if((catRaw(car.x,car.z)&31)===WATER)return {volume:1,pan:0};
    for(var i=0;i<shoreRanges.length;i++) {
      var r=shoreRanges[i], dx=0, dz=0, count=0;
      audioRays.forEach(ray=>{
        if((catRaw(car.x+ray[0]*r,car.z+ray[1]*r)&31)!==WATER)return;
        dx+=ray[0]; dz+=ray[1]; count++;
      });
      if(count)return {volume:1-r/47,pan:(dx*Math.cos(yaw)+dz*Math.sin(yaw))/count*.50};
    }
    return {volume:0,pan:0};
  }

  function mixParkAudio(dt,mode) {
    if(!parkAudio.ready())return;
    var yaw=cam.yaw+cam.orbit, earHeight=ParkMeshes.terrainHeight(car.x,car.z)+1.55;
    parkAudio.listener(car.x,earHeight,car.z,yaw);
    mixAt-=dt;
    if(mixAt>0)return;
    mixAt=.135;
    var ear={x:car.x,y:earHeight,z:car.z,yaw};
    var active=inPark(), natural=active&&!doomMode&&game.mode!=='survival';
    var wet=active?waterAtEar(yaw):{volume:0,pan:0};
    var cat=catAt(car.x,car.z);
    var fountain={volume:0,pan:0}, visitors={volume:0,pan:0};
    if(natural) {
      park.scans.slice(0,2).forEach(scan=>{
        var source=ParkAudio.spatial({x:scan.at[0],z:scan.at[1]},ear,38);
        if(source.volume>fountain.volume)fountain=source;
      });
      plazaAudio.forEach(point=>{
        var source=ParkAudio.spatial(point,ear,63);
        if(source.volume>visitors.volume)visitors=source;
      });
    }
    var speed=Math.abs(car.v);
    var engine=ParkAudio.spatial(avenueTrain.units[0],ear,55);
    var rolling=active&&(mode==='drive' || (!playerMode()&&game.mode!=='over'))?Math.min(1,speed/4):0;
    var pedaling=active&&mode==='bike'?Math.min(1,speed/4):0;
    var wake=active&&mode==='sail'?Math.min(1,speed/3.2):0;
    var ride=active&&(mode==='attraction'||mode==='carousel')?.13:0;

    parkAudio.layer('wind',active?(cat===WOOD?.38:.22)*(natural?1:.64):0);
    parkAudio.layer('shore',wet.volume*(mode==='sail'?.49:.38),wet.pan);
    parkAudio.layer('fountain',fountain.volume*.36,fountain.pan);
    parkAudio.layer('crowd',visitors.volume*.23,visitors.pan);
    parkAudio.layer('train',active&&!doomMode?engine.volume*Math.min(.36,.05+avenueTrain.speed*.073):0,
      engine.pan,Math.min(1.25,.72+avenueTrain.speed*.10));
    parkAudio.layer('wheel',rolling*.26,0,.74+rolling*.41);
    parkAudio.layer('bike',pedaling*.27,0,.75+pedaling*.45);
    parkAudio.layer('wake',wake*.28,0,.78+wake*.32);
    parkAudio.layer('ride',ride);
  }

  // ---------------------------------------------------------------- draw ---

  var resolution = ParkPerformance.adaptiveResolution();
  var previewMode = new URLSearchParams(location.search).has('preview');
  function useAdaptiveResolution() {
    return state.adaptive && state.natural && state.pix === 1 && !calibrationMode && !previewMode && !benchmark && !streamTest;
  }

  function place() {
    var w = stage.clientWidth, h = stage.clientHeight;
    var scale = state.natural && state.pix === 1 ? Math.min(devicePixelRatio || 1, 1.5) : 1;
    if (useAdaptiveResolution()) scale *= resolution.scale();
    var width = Math.max(1, Math.ceil(w * scale / state.pix));
    var height = Math.max(1, Math.ceil(h * scale / state.pix));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    canvas.style.imageRendering = state.pix > 1 ? 'pixelated' : 'auto';
    gl.viewport(0, 0, width, height);
  }
  function colorUniforms(u) {
    var mode = doomMode ? 0 : state.palette === 'accent' ? 0 : state.palette === 'source' ? 1 : 2;
    gl.uniform1i(u.uMode, mode);
    if (accentCacheKey !== state.accent) { accentCacheKey = state.accent; accentCacheVal = hex(state.accent); }
    gl.uniform3fv(u.uAccent, doomMode ? [1, 0.09, 0.025] : accentCacheVal);
    gl.uniform3fv(u.uBg, bgColor());
    if (mode === 2) {
      var pal = PALETTES[state.palette];
      gl.uniform3fv(u.uPal, PALETTE_FLAT[state.palette]);
      gl.uniform1i(u.uPalN, pal.length);
      gl.uniform1f(u.uSpread, state.dither ? SPREAD[state.palette] : 0);
    }
    gl.uniform1f(u.uDither, state.dither ? 1 : 0);
    gl.uniform1f(u.uNatural, state.natural ? 1 : 0);
    var outbreak=outbreakScene();
    gl.uniform1f(u.uDay, doomMode || state.night ? 0 : outbreak ? .18 : 1);
    gl.uniform1f(u.uLight, doomMode ? .65 : outbreak ? .77 : state.night ? .5 : 1);
  }
  function bgColor() {
    if (doomMode) return [.09,.004,.003];
    if (outbreakScene()) return [.17,.16,.25];
    return state.night || state.palette==='accent' ? [10/255,10/255,10/255] : state.natural ? [.76,.83,.87] : [.61,.74,.86];
  }
  function clearColor() {
    var c = bgColor();
    if (doomMode) return c;
    if (state.palette === 'source' || state.palette === 'accent') return c;
    var pal = PALETTES[state.palette], best = c, bd = 1e9;   // the sky snaps to the palette too
    pal.forEach(function (h) { var p = hex(h), d = Math.pow(p[0] - c[0], 2) + Math.pow(p[1] - c[1], 2) + Math.pow(p[2] - c[2], 2); if (d < bd) { bd = d; best = p; } });
    return best;
  }

  var optimized = new URLSearchParams(location.search).get('optimize') !== '0';
  var calibrationMode = new URLSearchParams(location.search).get('calibrate') === '1';
  var shoreReflections = new URLSearchParams(location.search).get('reflections') !== '0';
  var sunShadowsEnabled = new URLSearchParams(location.search).get('shadows') !== '0';
  var sunShadow = null;
  var SUN_DIR = norm([-0.45, 0.82, -0.32]);
  var SUN_AXIS_X = norm(cross([0, 1, 0], SUN_DIR));
  var SUN_AXIS_Y = cross(SUN_DIR, SUN_AXIS_X);
  var SHADOW_HALF = 56;
  var shoreMirror = null;
  var waterWake = ParkWake.create();
  var reflectedMeshKinds = new Set(['forest', 'outingShore', 'shoreRoof', 'shoreMooring', 'building', 'facadeSector', 'suspensionBridge', 'islandDetail']);
  var t0 = performance.now();

  function vesselBob(time,vessel) { return .035 + .024 * Math.sin(time * 2.05 + vessel.along); }
  function vesselModel(time, vessel) {
    var base = yawMat(vessel.heading, vessel.x, vesselBob(time, vessel), vessel.z);
    return vessel.roll ? mat4mul(base, rollMat(vessel.roll)) : base;
  }
  function vesselMesh(vessel) {
    return outingGPU[vessel.model || (vessel.kind === 'boat' ? 'rowboat' : 'catamaran')];
  }
  function seatedModel(seated) {
    var base = yawMat(seated.heading, seated.x, seated.y, seated.z);
    return seated.roll ? mat4mul(base, rollMat(seated.roll)) : base;
  }

  function shoreMirrorTarget() {
    var scale = Math.min(.5, 640 / canvas.width, 384 / canvas.height);
    var width = Math.max(1, Math.round(canvas.width * scale)), height = Math.max(1, Math.round(canvas.height * scale));
    if (shoreMirror && shoreMirror.width === width && shoreMirror.height === height) return shoreMirror;
    if (shoreMirror) {
      gl.deleteFramebuffer(shoreMirror.framebuffer);
      gl.deleteRenderbuffer(shoreMirror.depth);
      gl.deleteTexture(shoreMirror.color);
    }
    var color = texture(8, gl.RGBA8, gl.RGBA, width, height, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    var depth = gl.createRenderbuffer(), framebuffer = gl.createFramebuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, width, height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    var complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    if (!complete) {
      gl.deleteFramebuffer(framebuffer);
      gl.deleteRenderbuffer(depth);
      gl.deleteTexture(color);
      gl.bindTexture(gl.TEXTURE_2D, shadowTex);
      shoreReflections = false;
      shoreMirror = null;
      return null;
    }
    shoreMirror = { width: width, height: height, framebuffer: framebuffer, color: color, depth: depth };
    return shoreMirror;
  }

  function sunShadowTarget() {
    var size = canvas.width >= 900 ? 2048 : 1024;
    if (sunShadow && sunShadow.size === size) return sunShadow;
    if (sunShadow) {
      gl.deleteFramebuffer(sunShadow.framebuffer);
      gl.deleteTexture(sunShadow.depth);
    }
    var depth = gl.createTexture();
    gl.activeTexture(gl.TEXTURE15);
    gl.bindTexture(gl.TEXTURE_2D, depth);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    var framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.clearDepth(1);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    var complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!complete) {
      gl.deleteFramebuffer(framebuffer);
      gl.deleteTexture(depth);
      sunShadowsEnabled = false;
      sunShadow = null;
      return null;
    }
    sunShadow = { size: size, framebuffer: framebuffer, depth: depth };
    return sunShadow;
  }

  function drawSunShadow(eye, cfx, cfz, time, groundY, seated, walkingMode, infectedWorld, model) {
    var target = sunShadowTarget();
    if (!target) return null;
    var cx = eye[0] + cfx * 18, cz = eye[2] + cfz * 18;
    var center = [cx, 0, cz];
    var texel = (2 * SHADOW_HALF) / target.size;
    var lx = Math.floor(dot(SUN_AXIS_X, center) / texel) * texel;
    var ly = Math.floor(dot(SUN_AXIS_Y, center) / texel) * texel;
    var lz = dot(SUN_DIR, center);
    var snapped = [
      SUN_AXIS_X[0] * lx + SUN_AXIS_Y[0] * ly + SUN_DIR[0] * lz,
      SUN_AXIS_X[1] * lx + SUN_AXIS_Y[1] * ly + SUN_DIR[1] * lz,
      SUN_AXIS_X[2] * lx + SUN_AXIS_Y[2] * ly + SUN_DIR[2] * lz,
    ];
    var lightEye = [snapped[0] + SUN_DIR[0] * 75, snapped[1] + SUN_DIR[1] * 75, snapped[2] + SUN_DIR[2] * 75];
    var lightVP = mat4mul(ortho(-SHADOW_HALF, SHADOW_HALF, -SHADOW_HALF, SHADOW_HALF, 1, 185), lookAt(lightEye, snapped));

    var sBatches = new Map();
    function qShadow(mesh, transform) {
      var batch = sBatches.get(mesh.id);
      if (!batch) { batch = { mesh: mesh, count: 0, matrices: [] }; sBatches.set(mesh.id, batch); }
      for (var i = 0; i < 16; i++) batch.matrices.push(transform[i]);
      batch.count++;
    }
    function flushShadow() {
      var batchCalls = 0;
      sBatches.forEach(function (batch) {
        var mesh = batch.mesh, count = batch.count;
        if (count === 1) {
          gl.uniform1i(shadowProg.uInstanced, 0);
          gl.uniformMatrix4fv(shadowProg.uModel, false, batch.matrices);
          gl.bindVertexArray(mesh.vao);
          gl.drawArrays(gl.TRIANGLES, 0, mesh.n);
        } else {
          var floats = count * 16;
          if (floats > meshInstScratch.length) {
            var next = meshInstScratch.length;
            while (next < floats) next *= 2;
            meshInstScratch = new Float32Array(next);
          }
          meshInstScratch.set(batch.matrices);
          gl.bindBuffer(gl.ARRAY_BUFFER, meshInstBuf);
          if (count > meshInstCap) {
            meshInstCap = Math.max(count, meshInstCap ? meshInstCap * 2 : 128);
            gl.bufferData(gl.ARRAY_BUFFER, meshInstCap * 64, gl.DYNAMIC_DRAW);
          }
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, meshInstScratch.subarray(0, floats));
          gl.uniform1i(shadowProg.uInstanced, 1);
          gl.bindVertexArray(ensureMeshInstVao(mesh));
          gl.drawArraysInstanced(gl.TRIANGLES, 0, mesh.n, count);
        }
        batchCalls++;
      });
      sBatches.clear();
      gl.uniform1i(shadowProg.uInstanced, 0);
      return batchCalls;
    }

    var sx = snapped[0], sz = snapped[2], bound = SHADOW_HALF + 8;
    function inBox(x, z, r) { return Math.abs(x - sx) <= bound + r && Math.abs(z - sz) <= bound + r; }

    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    gl.viewport(0, 0, target.size, target.size);
    gl.colorMask(false, false, false, false);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.clearDepth(1);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(2.2, 4.0);
    gl.useProgram(shadowProg.prog);
    gl.uniformMatrix4fv(shadowProg.uLightVP, false, lightVP);
    gl.uniformMatrix4fv(shadowProg.uModel, false, IDENT);
    gl.uniform1i(shadowProg.uInstanced, 0);

    var sCalls = 0, culling = false;
    meshes.resident.forEach(function (item) {
      var m = item.value;
      if (!inBox(m.center[0], m.center[2], m.radius)) return;
      var wantsCull = item.entry.kind === 'forest';
      if (wantsCull !== culling) {
        if (wantsCull) gl.enable(gl.CULL_FACE); else gl.disable(gl.CULL_FACE);
        culling = wantsCull;
      }
      var count = m.forestLod && m.trunksOnly ? m.forestLod.trunkVertices : m.n;
      gl.bindVertexArray(m.vao);
      gl.drawArrays(gl.TRIANGLES, 0, count);
      sCalls++;
    });
    if (culling) gl.disable(gl.CULL_FACE);

    outing.state.vessels.forEach(function (vessel) {
      if (inBox(vessel.x, vessel.z, 2.5)) qShadow(vesselMesh(vessel), vesselModel(time, vessel));
    });
    if (orbiter && inBox(orbiter.ride.x, orbiter.ride.z, 7)) {
      var ride = orbiter.ride, visit = outing.state.visit;
      var frame = ParkVenues.orbitFrame(ride, visit.site === ride ? visit.time : 0);
      qShadow(orbiter.mesh, mat4mul(mat4mul(yawMat(0, ride.x, frame.y, ride.z), rollMat(frame.tilt)), yawMat(frame.angle, 0, 0, 0)));
    }
    if (inBox(outing.ride.x, outing.ride.z, 5)) {
      qShadow(carouselGPU, yawMat(walkingMode ? outing.state.angle : 0, outing.ride.x, 0, outing.ride.z));
    }
    if (ferris && inBox(ferris.x, ferris.z, ferris.radius + 4)) {
      var wheelBase = yawMat(ferris.yaw, ferris.x, 0, ferris.z), phase = time * .05;
      if (walkingMode && outing.state.visit.site?.type === 'wheel' && seated) phase = seated.phase;
      qShadow(ferris.frame, wheelBase);
      qShadow(ferris.wheel, mat4mul(yawMat(ferris.yaw, ferris.x, ferris.hub, ferris.z), rollMat(phase)));
      for (var ci = 0; ci < ParkFerris.cabinCount; ci++) {
        var off = ParkFerris.cabinOffset(ferris.radius, phase, ci);
        qShadow(ferris.cabins[ci % ferris.cabins.length],
          yawMat(ferris.yaw, ferris.x + wheelBase[0] * off[0], ferris.hub + off[1], ferris.z + wheelBase[2] * off[0]));
      }
    }
    avenueTrain.units.forEach(function (unit, i) {
      if (!inBox(unit.x, unit.z, 3)) return;
      var base = yawMat(unit.heading, unit.x, ParkMeshes.terrainHeight(unit.x, unit.z), unit.z);
      qShadow(trainMeshes[['engine', 'blue', 'yellow', 'red'][i]], base);
    });
    if (!infectedWorld) {
      zoo.animals.forEach(function (d) {
        if (!inBox(d.x, d.z, 5)) return;
        var parts = zooGPU[d.species];
        qShadow(parts.body, yawMat(d.heading, d.x, 0, d.z));
      });
    }
    if (!calibrationMode && walkingMode) {
      var activity = outing.state;
      activity.carts.forEach(function (cart) {
        if (!inBox(cart.x, cart.z, 2)) return;
        var h = ParkMeshes.terrainHeight(cart.x, cart.z);
        qShadow(outingGPU[activity.vehicle === cart ? cart.model : cart.model + 'Parked'], yawMat(cart.heading, cart.x, h, cart.z));
      });
      if (!infectedWorld) {
        visitors.forEach(function (visitor) {
          var guest = ParkVenues.visitorPose(visitor, visitorTime);
          if (!inBox(guest.x, guest.z, 1.5)) return;
          var y = ParkMeshes.terrainHeight(guest.x, guest.z) + .83;
          var step = Math.sin(guest.travel * 5.8) * .35;
          var tr = yawMat(guest.heading, guest.x, y + Math.abs(step) * .071, guest.z);
          var armMesh = outingGPU['visitorArm' + visitor.color];
          qShadow(outingGPU['visitor' + visitor.color], tr);
          qShadow(outingGPU.leg, mat4mul(tr, pitchAt(-step, -.105, .022, 0)));
          qShadow(outingGPU.leg, mat4mul(tr, pitchAt(step, .105, .022, 0)));
          if (armMesh) {
            qShadow(armMesh, mat4mul(tr, pitchAt(step * .75, -.228, .455, 0)));
            qShadow(armMesh, mat4mul(tr, pitchAt(-step * .75, .228, .455, 0)));
          }
        });
        var guard = activity.guard;
        if (inBox(guard.x, guard.z, 1.5)) {
          var gy = ParkMeshes.terrainHeight(guard.x, guard.z);
          var gs = Math.sin(guard.travel * 5.4) * Math.min(.62, guard.speed * .21);
          var gm = yawMat(guard.heading, guard.x, gy + .83 + Math.abs(gs) * .06, guard.z);
          qShadow(outingGPU.guardBody, gm);
          qShadow(outingGPU.leg, mat4mul(gm, pitchAt(-gs, -.105, .022, 0)));
          qShadow(outingGPU.leg, mat4mul(gm, pitchAt(gs, .105, .022, 0)));
        }
      }
      var bike = activity.bike;
      if (inBox(bike.x, bike.z, 1.5)) {
        qShadow(outingGPU.bicycle, yawMat(bike.heading, bike.x, ParkMeshes.terrainHeight(bike.x, bike.z), bike.z));
      }
      // Player shadow cast
      var stride = Math.min(.65, Math.abs(car.v) * .20), pPhase = activity.gaitPhase;
      var waist = .83 + Math.abs(Math.sin(pPhase)) * stride * .07;
      var body = seated ? seatedModel(seated) : yawMat(car.heading, car.x, groundY + waist, car.z);
      qShadow(outingGPU.body, body);
      if (seated && !seated.standing) qShadow(outingGPU.seatedLegs, body);
      else {
        var sw = Math.sin(pPhase) * stride;
        qShadow(outingGPU.leg, mat4mul(body, pitchAt(-sw, -.105, .022, 0)));
        qShadow(outingGPU.leg, mat4mul(body, pitchAt(sw, .105, .022, 0)));
      }
    } else if (!calibrationMode && !walkingMode && stroller && stroller.solid) {
      qShadow(stroller.body, model);
    }

    sCalls += flushShadow();
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.colorMask(true, true, true, true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    return { matrix: lightVP, texel: 1 / target.size, calls: sCalls, size: target.size };
  }

  function drawShoreReflection(view, fov, aspect, time, dock, far, vessels, rider) {
    var target = shoreMirrorTarget();
    if (!target) return null;
    // Multiplying the view by the y=0 mirror keeps its projection aligned with the water pixels.
    var mirrored = view.slice();
    for (var column = 4; column < 8; column++) mirrored[column] = -mirrored[column];
    var projection = perspective(fov, aspect, .30, far);
    var light = outbreakScene() ? .65 : state.night ? .5 : 1, calls = 0, triangles = 0, points = 0;
    function nearby(x, z) { return Math.hypot(x - dock.x, z - dock.z) < far; }
    function visible(x, y, z, radius) { return ParkPerformance.visible(mirrored, x, y, z, radius, fov, aspect, far); }
    function part(mesh, transform, count) {
      gl.uniformMatrix4fv(mirrorMesh.uModel, false, transform);
      gl.bindVertexArray(mesh.vao);
      gl.drawArrays(gl.TRIANGLES, 0, count);
      calls++;
      triangles += count / 3;
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    gl.viewport(0, 0, target.width, target.height);
    gl.clearColor(0, 0, 0, 0);
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.frontFace(gl.CW);  // The reflection reverses winding.
    gl.useProgram(mirrorMesh.prog);
    gl.uniformMatrix4fv(mirrorMesh.uView, false, mirrored);
    gl.uniformMatrix4fv(mirrorMesh.uProj, false, projection);
    gl.uniform1f(mirrorMesh.uLight, light);
    meshes.resident.forEach(function (item) {
      var mesh = item.value, center = mesh.center;
      if (reflectedMeshKinds.has(item.entry.kind) && nearby(center[0], center[2]) &&
        visible(center[0], center[1], center[2], mesh.radius)) {
        part(mesh, IDENT, mesh.forestLod ? mesh.forestLod.trunkVertices : mesh.n);
      }
    });
    vessels.forEach(function (vessel) {
      if (!nearby(vessel.x, vessel.z) || !visible(vessel.x, .5, vessel.z, 2.2)) return;
      var mesh = vesselMesh(vessel);
      part(mesh, vesselModel(time, vessel), mesh.n);
    });
    if (rider && visible(rider.x, rider.y, rider.z, 1.2)) {
      var body = seatedModel(rider);
      part(outingGPU.body, body, outingGPU.body.n);
      part(outingGPU.seatedLegs, body, outingGPU.seatedLegs.n);
    }
    gl.frontFace(gl.CCW);

    gl.useProgram(mirrorPoint.prog);
    gl.uniformMatrix4fv(mirrorPoint.uView, false, mirrored);
    gl.uniformMatrix4fv(mirrorPoint.uProj, false, projection);
    gl.uniform1f(mirrorPoint.uFocal, target.height / (2 * Math.tan(fov / 2)));
    gl.uniform1f(mirrorPoint.uLight, light);
    world.resident.forEach(function (item) {
      var cloud = item.value, center = cloud.center;
      if (!nearby(cloud.cx, cloud.cz) || !visible(center[0], center[1], center[2], cloud.radius)) return;
      var count = Math.ceil(cloud.n / 4);
      gl.bindVertexArray(cloud.vaos[4]);
      gl.drawArrays(gl.POINTS, 0, count);
      calls++;
      points += count;
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    return { calls: calls, triangles: triangles, points: points, size: [target.width, target.height] };
  }

  function draw(now, dt) {
    var renderStart = performance.now(), submitted = 0, calls = 1, batches = new Map();
    var time = (now - t0) / 1000;
    var infectedWorld=outbreakScene();
    var sp = Math.abs(car.v), walkingMode = playerMode() || pausedMode==='walk' || infectedWorld;
    var gallery=walkingMode && outing.state.mode==='gallery';
    var lens = photoUI.camera, takingPhoto = lens.open && game.mode === 'walk';
    var topView = cam.top && !takingPhoto && !gallery && !infectedWorld;
    var footCamera = walkingMode && outing.state.mode === 'walk' && !topView && !takingPhoto && !calibrationMode;
    var photoBird = walkingMode && outing.photoTask()?.id === 'gull'
      ? ParkPhoto.gullPose(ParkOuting.photoCourse,outing.state.photo.time,time) : null;
    var bob = sp > 0.1 ? 0.012 * Math.sin(car.odo * 9) : 0;
    var seated = walkingMode ? outing.seat() : null;
    var sailing = seated && outing.state.mode === 'sail';
    if (sailing) seated.y += vesselBob(time, outing.state.vehicle);
    var groundY = ParkMeshes.terrainHeight(car.x, car.z);
    var fx = Math.sin(car.heading), fz = -Math.cos(car.heading);
    var rise = ParkMeshes.terrainHeight(car.x + fx * 0.6, car.z + fz * 0.6) -
      ParkMeshes.terrainHeight(car.x - fx * 0.6, car.z - fz * 0.6);
    var tilt = Math.atan2(rise, 1.2), ct = Math.cos(tilt), st = Math.sin(tilt);
    var model = mat4mul(yawMat(car.heading, car.x, groundY + bob, car.z),
      [1, 0, 0, 0, 0, ct, st, 0, 0, -st, ct, 0, 0, 0, 0, 1]);

    var yaw = takingPhoto ? lens.yaw : gallery ? outing.state.visit.site.gate.heading : cam.yaw + cam.orbit;
    var pitch = topView ? 1.2 : cam.pitch;
    var dist = topView ? Math.max(cam.dist * 8, 45) : cam.dist + Math.min(sp, 8) * 0.18;
    var look = footCamera || topView || seated && !steerable(outing.state.mode) ? 0 : Math.min(sp, 8) * (walkingMode ? .19 : .25);
    var targetY = walkingMode ? seated ? seated.y + .38 : groundY + 1.04 : groundY + .6;
    var tgt = [car.x + fx * look, targetY, car.z + fz * look];
    var cfx = Math.sin(yaw), cfz = -Math.cos(yaw), cp = Math.cos(pitch);
    var sh = cam.shake;
    var eye = [tgt[0] - cfx * dist * cp + (Math.random() - 0.5) * sh, Math.max(0.3, tgt[1] + dist * Math.sin(pitch)) + (Math.random() - 0.5) * sh, tgt[2] - cfz * dist * cp];
    var playerCoverage = 1;
    if (infectedWorld) {
      eye=combatEye(groundY);
      var forward=ParkSurvival.cameraRay(yaw,combat.pitch,0,0,cam.fov,1);
      tgt=eye.map(function (p,i) {return p+forward[i];});
      playerCoverage=0;
    } else if (gallery) {
      eye=[car.x-cfx*2.68,groundY+1.71,car.z-cfz*2.68];
      tgt=[car.x+cfx*4,groundY+1.55,car.z+cfz*4];
      playerCoverage=0;
    } else if (footCamera) {
      var allowed = ParkOuting.cameraClearance(tgt, eye, walkCameraBlocked);
      cam.footReach = Math.min(allowed, cam.footReach + (pausedMode ? 0 : dt * 2.6));
      eye = tgt.map(function (origin, axis) { return origin + (eye[axis] - origin) * cam.footReach; });
      var reach = Math.hypot(eye[0] - tgt[0], eye[1] - tgt[1], eye[2] - tgt[2]);
      playerCoverage = Math.max(0, Math.min(1, (reach - .75) / .65));
    } else if (takingPhoto) {
      eye = [car.x,seated ? seated.y + 1.02 : groundY + 1.63,car.z];
      tgt = [eye[0] + cfx*Math.cos(lens.pitch),eye[1] + Math.sin(lens.pitch),eye[2] + cfz*Math.cos(lens.pitch)];
      playerCoverage = 0;
    } else cam.footReach = 1;
    if (calibrationMode && window.__calibrationCamera) {
      var ref = window.__calibrationCamera;
      eye = [ref.x, ref.y === undefined ? 1.65 : ref.y, ref.z];
      tgt = [ref.x + Math.sin(ref.heading) * 30, eye[1] + Math.tan(ref.pitch || 0) * 30, ref.z - Math.cos(ref.heading) * 30];
    }
    var view = lookAt(eye, tgt);
    var localFog = infectedWorld ? 104 : state.night ? 70 : 170, fogNear = infectedWorld ? 29 : state.night ? 10 : 60;
    // A longer view over open water reveals the opposite bank while the park
    // continues to stream at its usual distance.
    var supView = Math.max(0, Math.min(1, (car.x - 199) / 16)) *
      Math.max(0, Math.min(1, (78 - Math.abs(car.z + 248)) / 24));
    var eastView = Math.max(0, Math.min(1, (car.x - 268) / 16)) *
      Math.max(0, Math.min(1, (95 - Math.abs(car.z)) / 30)) *
      Math.max(0, Math.min(1, (cfx - .42) / .42));
    var shoreView = state.night || infectedWorld ? 0 : Math.max(supView,eastView);
    var fogFar = localFog + 385 * shoreView;
    fogNear += 175 * shoreView;
    if (topView) { localFog *= 2; fogFar *= 2; fogNear *= 2; }
    var aspect = canvas.width / canvas.height, fov = takingPhoto || gallery ? ParkPhoto.lensFov(FOV0,aspect,takingPhoto ? lens.zoom : 1) : cam.fov;
    var proj = perspective(fov, aspect, 0.08, fogFar + 30);
    var focal = canvas.height / 2 / Math.tan(fov / 2);

    var mirrorStrength = 0, reflection = null;
    if (shoreReflections && state.natural && !topView && !calibrationMode && !doomMode && !infectedWorld) {
      var shoreDistance = Math.hypot(eye[0] - ParkOuting.dock.x, eye[2] - ParkOuting.dock.z);
      if (shoreDistance < 90 && ParkPerformance.visible(view, ParkOuting.dock.x + 12, 0, ParkOuting.dock.z, 55, fov, aspect, 110)) {
        mirrorStrength = .84 * Math.max(0, Math.min(1, (90 - shoreDistance) / 32));
      }
      var reflectionCenter = ParkOuting.dock, reflectionRange = 105;
      var entrance = ParkHouseSurroundings.pier;
      var entranceDistance = Math.hypot(eye[0] - entrance.x, eye[2] - entrance.z);
      if (entranceDistance < 66 && eye[0] < 16 &&
        ParkPerformance.visible(view, entrance.x - 10, 0, entrance.z - 12, 28, fov, aspect, 76)) {
        reflectionCenter = entrance;
        reflectionRange = 80;
        mirrorStrength = .74 * Math.min(1, (66 - entranceDistance) / 23);
      }
      if (mirrorStrength > 0) {
        reflection = drawShoreReflection(view, fov, aspect, time, reflectionCenter, reflectionRange,
          outing.state.vessels, sailing ? seated : null);
      }
    }
    window.__stats.reflection = reflection;
    if (reflection) {
      calls += reflection.calls;
      submitted += reflection.points;
    }

    var sunPass = null;
    if (sunShadowsEnabled && state.natural && !state.night && !doomMode && !infectedWorld && !topView) {
      sunPass = drawSunShadow(eye, cfx, cfz, time, groundY, seated, walkingMode, infectedWorld, model);
      if (sunPass) calls += sunPass.calls;
    } else if (!sunShadow && sunShadowsEnabled) {
      sunShadowTarget();
    }
    if (sunShadow) {
      gl.activeTexture(gl.TEXTURE15);
      gl.bindTexture(gl.TEXTURE_2D, sunShadow.depth);
    }

    var cc = clearColor();
    gl.clearColor(cc[0], cc[1], cc[2], 1);
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(G.prog);
    colorUniforms(G);
    gl.uniformMatrix4fv(G.uSunMatrix, false, sunPass ? sunPass.matrix : IDENT);
    gl.uniform1f(G.uSunShadowStrength, sunPass ? 1 : 0);
    gl.uniform1f(G.uSunTexel, sunPass ? sunPass.texel : 1 / 1024);
    gl.uniformMatrix4fv(G.uView, false, view);
    gl.uniformMatrix4fv(G.uProj, false, proj);
    avenueTrain.units.forEach(function(p,i){var c=Math.abs(Math.cos(p.heading)),s=Math.abs(Math.sin(p.heading)),l=ParkAvenueTrain.spec.lengths[i]*.42;trainContacts.set([p.x,p.z,c*.62+s*l,s*.62+c*l],i*4);});
    gl.uniform4fv(G.uTrainContact,trainContacts);
    gl.uniform4f(G.uFrame, park.x0, park.z0, park.w * park.mpp, park.h * park.mpp);
    gl.uniform1f(G.uTime, time);
    gl.uniform1f(G.uFogNear, fogNear); gl.uniform1f(G.uFogFar, fogFar);
    gl.uniform3fv(G.uEye,eye);
    var shadowKind = !walkingMode ? 0 : outing.state.mode === 'drive' ? 2 : seated ? 3 : 1;
    gl.uniform4f(G.uStroller,car.x,car.z,car.heading,shadowKind);
    waterWake.update(time,sailing ? outing.state.vehicle : null,car.v);
    gl.uniform4fv(G.uWakeRegion,waterWake.region);
    if (waterWake.region[3]>0) gl.uniform4fv(G.uWakeSamples,waterWake.samples,0,waterWake.region[3]*4);
    gl.uniform1f(G.uMirrorStrength, reflection ? mirrorStrength : 0);
    if (reflection) {
      gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, shoreMirror.color);
      gl.uniform2f(G.uScenePixel, 1 / canvas.width, 1 / canvas.height);
    }
    var slope=ParkMeshes.terrainSpec;
    gl.uniform4f(G.uRampFrame,slope.anchor[0],slope.anchor[1],slope.direction[0],slope.direction[1]);
    gl.uniform4f(G.uRampShape,slope.cityS,slope.parkS,slope.deckHeight,0);
    gl.uniform1i(G.uRampPass,0);
    gl.bindVertexArray(groundVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.uniform1i(G.uRampPass,1);
    gl.bindVertexArray(rampVAO);
    gl.drawArrays(gl.TRIANGLES,0,rampVertexCount);

    meshes.update(eye[0],eye[2],localFog+96);
    gl.useProgram(M.prog);colorUniforms(M);
    gl.uniformMatrix4fv(M.uSunMatrix, false, sunPass ? sunPass.matrix : IDENT);
    gl.uniform1f(M.uSunShadowStrength, sunPass ? 1 : 0);
    gl.uniform1f(M.uSunTexel, sunPass ? sunPass.texel : 1 / 1024);
    gl.uniform1f(M.uTime,time);
    gl.uniform1i(M.uInstanced,0);
    gl.uniformMatrix4fv(M.uView,false,view);gl.uniformMatrix4fv(M.uProj,false,proj);
    gl.uniformMatrix4fv(M.uModel,false,IDENT);
    gl.uniform3fv(M.uEye,eye);gl.uniform1f(M.uFogNear,fogNear);gl.uniform1f(M.uFogFar,fogFar);
    var meshBatches = new Map();
    function queueMesh(mesh, transform) {
      var batch = meshBatches.get(mesh.id);
      if (!batch) { batch = { mesh: mesh, count: 0, matrices: [] }; meshBatches.set(mesh.id, batch); }
      for (var mi = 0; mi < 16; mi++) batch.matrices.push(transform[mi]);
      batch.count++;
    }
    function flushMeshes() {
      var batchCalls = 0, batchTriangles = 0;
      if (!meshBatches.size) return { calls: 0, triangles: 0 };
      meshBatches.forEach(function (batch) {
        var mesh = batch.mesh, count = batch.count;
        if (count === 1) {
          gl.uniform1i(M.uInstanced, 0);
          gl.uniformMatrix4fv(M.uModel, false, batch.matrices);
          gl.bindVertexArray(mesh.vao);
          gl.drawArrays(gl.TRIANGLES, 0, mesh.n);
        } else {
          var floats = count * 16;
          if (floats > meshInstScratch.length) {
            var next = meshInstScratch.length;
            while (next < floats) next *= 2;
            meshInstScratch = new Float32Array(next);
          }
          meshInstScratch.set(batch.matrices);
          gl.bindBuffer(gl.ARRAY_BUFFER, meshInstBuf);
          if (count > meshInstCap) {
            meshInstCap = Math.max(count, meshInstCap ? meshInstCap * 2 : 128);
            gl.bufferData(gl.ARRAY_BUFFER, meshInstCap * 64, gl.DYNAMIC_DRAW);
          }
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, meshInstScratch.subarray(0, floats));
          gl.uniform1i(M.uInstanced, 1);
          gl.bindVertexArray(ensureMeshInstVao(mesh));
          gl.drawArraysInstanced(gl.TRIANGLES, 0, mesh.n, count);
        }
        batchCalls++;
        batchTriangles += (mesh.n / 3) * count;
      });
      meshBatches.clear();
      gl.uniform1i(M.uInstanced, 0);
      return { calls: batchCalls, triangles: batchTriangles };
    }
    var meshTriangles=0,meshBytes=0,farTreeSectors=0,savedTreeTriangles=0,facadeTriangles=0,wheelTriangles=0,cullingOn=false;
    meshes.resident.forEach(function(item){
      var m=item.value;meshBytes+=m.bytes;
      if(!ParkPerformance.visible(view,m.center[0],m.center[1],m.center[2],m.radius,fov,aspect,fogFar+30))return;
      var count=m.n;
      var wantsCull = item.entry.kind === 'forest';
      if (wantsCull !== cullingOn) {
        if (wantsCull) gl.enable(gl.CULL_FACE);
        else gl.disable(gl.CULL_FACE);
        cullingOn = wantsCull;
      }
      if (m.forestLod && optimized && !calibrationMode) {
        var depth=-(view[2]*m.center[0]+view[6]*m.center[1]+view[10]*m.center[2]+view[14]);
        m.trunksOnly=ParkPerformance.trunksOnly(depth,m.radius,m.forestLod.branchWidth*focal,m.trunksOnly);
        if (m.trunksOnly) {
          count=m.forestLod.trunkVertices;
          farTreeSectors++;
          savedTreeTriangles+=(m.n-count)/3;
        }
      }
      gl.bindVertexArray(m.vao);gl.drawArrays(gl.TRIANGLES,0,count);meshTriangles+=count/3;calls++;
      if (item.entry.kind==='facadeSector' || item.entry.kind==='approachWall') facadeTriangles+=count/3;
    });
    if (cullingOn) { gl.disable(gl.CULL_FACE); cullingOn = false; }
    outing.state.vessels.forEach(function(vessel){
      if(!ParkPerformance.visible(view,vessel.x,.7,vessel.z,2.3,fov,aspect,Math.min(130,fogFar+30)))return;
      var part=vesselMesh(vessel);
      queueMesh(part,vesselModel(time,vessel));
      meshTriangles+=part.n/3;
    });
    if(orbiter && ParkPerformance.visible(view,orbiter.ride.x,2.5,orbiter.ride.z,7,fov,aspect,fogFar+30)){
      var ride=orbiter.ride, visit=outing.state.visit;
      var frame=ParkVenues.orbitFrame(ride,visit.site===ride?visit.time:0);
      var hub=yawMat(0,ride.x,frame.y,ride.z);
      var rotor=mat4mul(mat4mul(hub,rollMat(frame.tilt)),yawMat(frame.angle,0,0,0));
      gl.uniformMatrix4fv(M.uModel,false,rotor);
      gl.bindVertexArray(orbiter.mesh.vao);gl.drawArrays(gl.TRIANGLES,0,orbiter.mesh.n);
      meshTriangles+=orbiter.mesh.n/3;calls++;
      if(frame.y>.82){
        var post=[1,0,0,0,0,frame.y-.62,0,0,0,0,1,0,ride.x,.62,ride.z,1];
        gl.uniformMatrix4fv(M.uModel,false,post);
        gl.bindVertexArray(orbiter.post.vao);gl.drawArrays(gl.TRIANGLES,0,orbiter.post.n);
        meshTriangles+=orbiter.post.n/3;calls++;
      }
    }
    gl.uniformMatrix4fv(M.uModel,false,IDENT);
    if (shoreView > 0 && ParkPerformance.visible(view, horizonGPU.center[0], horizonGPU.center[1], horizonGPU.center[2],
      horizonGPU.radius, fov, aspect, fogFar + 30)) {
      gl.bindVertexArray(horizonGPU.vao);
      gl.drawArrays(gl.TRIANGLES, 0, horizonGPU.n);
      meshTriangles += horizonGPU.n / 3;
      calls++;
    }
    if (ParkPerformance.visible(view, outing.ride.x, 2.7, outing.ride.z, 4.4, fov, aspect, fogFar + 30)) {
      gl.uniformMatrix4fv(M.uModel, false, yawMat(walkingMode ? outing.state.angle : 0, outing.ride.x, 0, outing.ride.z));
      gl.bindVertexArray(carouselGPU.vao);
      gl.drawArrays(gl.TRIANGLES, 0, carouselGPU.n);
      meshTriangles += carouselGPU.n / 3;
      calls++;
    }
    if (ferris && (!optimized || ParkPerformance.visible(view,ferris.x,ferris.hub,ferris.z,ferris.radius+4,fov,aspect,fogFar+30))) {
      var wheelBase=yawMat(ferris.yaw,ferris.x,0,ferris.z), phase=time*.05;
      if (walkingMode && outing.state.visit.site?.type==='wheel' && seated) phase=seated.phase;
      function drawWheelPart(part,transform) {
        gl.uniformMatrix4fv(M.uModel,false,transform);
        gl.bindVertexArray(part.vao);
        gl.drawArrays(gl.TRIANGLES,0,part.n);
        wheelTriangles+=part.n/3;
        calls++;
      }
      drawWheelPart(ferris.frame,wheelBase);
      drawWheelPart(ferris.wheel,mat4mul(yawMat(ferris.yaw,ferris.x,ferris.hub,ferris.z),rollMat(phase)));
      for (var i=0;i<ParkFerris.cabinCount;i++) {
        var offset=ParkFerris.cabinOffset(ferris.radius,phase,i);
        var cx=ferris.x+wheelBase[0]*offset[0],cy=ferris.hub+offset[1],cz=ferris.z+wheelBase[2]*offset[0];
        if (!optimized || ParkPerformance.visible(view,cx,cy-.62,cz,1.9,fov,aspect,fogFar+30)) {
          var cabin = ferris.cabins[i%ferris.cabins.length];
          queueMesh(cabin,yawMat(ferris.yaw,cx,cy,cz));
          wheelTriangles+=cabin.n/3;
        }
      }
      meshTriangles+=wheelTriangles;
    }
    // The train reuses a wheel mesh and transforms each carriage along its travelled path.
    var trainTriangles=0,trainVisible=0;
    function drawTrainPart(part,transform,batchable){
      if (batchable) { queueMesh(part,transform); trainTriangles+=part.n/3; return; }
      gl.uniformMatrix4fv(M.uModel,false,transform);gl.bindVertexArray(part.vao);gl.drawArrays(gl.TRIANGLES,0,part.n);trainTriangles+=part.n/3;calls++;
    }
    avenueTrain.units.forEach(function(unit,i){
      if(!ParkPerformance.visible(view,unit.x,1,unit.z,2.8,fov,aspect,fogFar+30))return;
      trainVisible++;
      var base=yawMat(unit.heading,unit.x,ParkMeshes.terrainHeight(unit.x,unit.z),unit.z);
      drawTrainPart(trainMeshes[['engine','blue','yellow','red'][i]],base,false);
      ParkAvenueTrain.spec.axles[i].forEach(function(z){[-1,1].forEach(function(side){drawTrainPart(trainMeshes.wheel,mat4mul(base,ParkAvenueTrain.wheelPose(side*.73,z,avenueTrain.travel)),true);});});
      if(i===0)return;
      var prev=avenueTrain.units[i-1],lengths=ParkAvenueTrain.spec.lengths;
      var ax=prev.x-Math.sin(prev.heading)*lengths[i-1]/2,az=prev.z+Math.cos(prev.heading)*lengths[i-1]/2;
      var bx=unit.x+Math.sin(unit.heading)*lengths[i]/2,bz=unit.z-Math.cos(unit.heading)*lengths[i]/2,dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz);
      if(len>.001)drawTrainPart(trainMeshes.coupler,[dz/len,0,-dx/len,0,0,1,0,0,dx,0,dz,0,ax,.40,az,1],true);
    });
    var zooVisible=0,zooTriangles=0;
    zoo.animals.forEach(function(d){
      if(infectedWorld)return;
      if(!ParkPerformance.visible(view,d.x,2,d.z,6,fov,aspect,fogFar+30))return;
      zooVisible++;var parts=zooGPU[d.species],spec=ParkZoo.legSpec[d.species];
      var base=yawMat(d.heading,d.x,0,d.z);
      queueMesh(parts.body,base); zooTriangles+=parts.body.n/3;
      [-1,1].forEach(function(side){(d.species==='flamingo'?[0]:[-1,1]).forEach(function(end){
        var swing=d.v?Math.sin(d.phase+(side===end?Math.PI:0))*.28:0,c=Math.cos(swing),sn=Math.sin(swing);
        queueMesh(parts.leg,mat4mul(base,[1,0,0,0,0,c,sn,0,0,-sn,c,0,side*spec.x,spec.y,end*spec.z,1]));
        zooTriangles+=parts.leg.n/3;
      });});
    });
    calls += flushMeshes().calls;
    window.__stats.zoo={animals:zoo.animals.length,visible:zooVisible,bytes:zooMeshBytes,triangles:zooTriangles};
    gl.uniformMatrix4fv(M.uModel,false,IDENT);
    window.__stats.train={distance:avenueTrain.distance,speed:avenueTrain.speed,waiting:avenueTrain.waiting,phase:avenueTrain.units[0].phase,units:avenueTrain.units.map(function(p){return {x:p.x,z:p.z,heading:p.heading};}),visible:trainVisible,triangles:trainTriangles,bytes:trainMeshBytes};
    window.__stats.mesh={triangles:meshTriangles+trainTriangles+zooTriangles+(reflection ? reflection.triangles : 0),resident:meshes.resident.size,
      bytes:meshBytes+trainMeshBytes+zooMeshBytes+(ferris?.bytes||0),farTreeSectors:farTreeSectors,savedTreeTriangles:savedTreeTriangles,
      facadeTriangles:facadeTriangles,wheelTriangles:wheelTriangles};

    gl.useProgram(P.prog);
    colorUniforms(P);
    gl.uniform3fv(P.uEye, eye);
    if(state.natural)gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.uniform3f(P.uPointSun,
      view[0]*-.45+view[4]*.82+view[8]*-.32,
      view[1]*-.45+view[5]*.82+view[9]*-.32,
      view[2]*-.45+view[6]*.82+view[10]*-.32);
    gl.uniformMatrix4fv(P.uView, false, view);
    gl.uniformMatrix4fv(P.uProj, false, proj);
    gl.uniform1f(P.uFocal, focal);
    gl.uniform1f(P.uTime, time);
    gl.uniform1f(P.uAnim, 0);
    gl.uniform1i(P.uInstanced, 0); gl.uniform1f(P.uDensity, 1);
    gl.uniform1f(P.uFogNear, fogNear); gl.uniform1f(P.uFogFar, fogFar);
    function drawCloud(c, m, maxPt, animated) {
      var p=c.center, x=m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12], y=m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13], z=m[2]*p[0]+m[6]*p[1]+m[10]*p[2]+m[14];
      if (optimized && !animated && !ParkPerformance.visible(view,x,y,z,c.radius,fov,canvas.width/canvas.height,fogFar+30)) return;
      var distance=Math.hypot(x-eye[0],y-eye[1],z-eye[2]);
      var stride=optimized && !animated ? ParkPerformance.stride(distance) : 1;
      var count=Math.ceil(c.n/stride);
      submitted += count;
      if (!optimized || animated) {
        gl.uniform1f(P.uRound,maxPt<=14?1:0);
        gl.uniform1i(P.uInstanced,0); gl.uniform1f(P.uDensity,Math.sqrt(stride));
        gl.uniform1f(P.uMaxPt,maxPt); gl.uniformMatrix4fv(P.uModel,false,m);
        gl.bindVertexArray(c.vaos[stride]); gl.drawArrays(gl.POINTS,0,count); calls++; return;
      }
      var key=c.id+':'+maxPt+':'+stride, batch=batches.get(key);
      if (!batch) { batch={cloud:c, stride:stride, maxPt:maxPt, matrices:[]}; batches.set(key,batch); }
      batch.matrices.push.apply(batch.matrices,m);
    }
    function flushClouds() {
      gl.uniform1i(P.uInstanced,1);
      batches.forEach(function (batch) {
        var c=batch.cloud, floats=batch.matrices.length, instances=floats/16;
        if (floats > cloudInstScratch.length) {
          var next = cloudInstScratch.length;
          while (next < floats) next *= 2;
          cloudInstScratch = new Float32Array(next);
        }
        cloudInstScratch.set(batch.matrices);
        gl.bindVertexArray(c.vaos[batch.stride]);
        gl.bindBuffer(gl.ARRAY_BUFFER,c.instances);
        if (instances > c.instanceCap) {
          c.instanceCap = Math.max(instances, c.instanceCap ? c.instanceCap * 2 : 32);
          gl.bufferData(gl.ARRAY_BUFFER, c.instanceCap * 64, gl.DYNAMIC_DRAW);
        }
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, cloudInstScratch.subarray(0, floats));
        for(var i=0;i<4;i++) { gl.enableVertexAttribArray(3+i); gl.vertexAttribPointer(3+i,4,gl.FLOAT,false,64,i*16); gl.vertexAttribDivisor(3+i,1); }
        gl.uniform1f(P.uDensity,Math.sqrt(batch.stride)); gl.uniform1f(P.uMaxPt,batch.maxPt);
        gl.uniform1f(P.uRound,batch.maxPt<=14?1:0);
        gl.drawArraysInstanced(gl.POINTS,0,Math.ceil(c.n/batch.stride),instances); calls++;
        for(var i=0;i<4;i++) {gl.disableVertexAttribArray(3+i);gl.vertexAttribDivisor(3+i,0);}
      });
      batches.clear(); gl.uniform1i(P.uInstanced,0);
    }
    var reach = localFog + CHUNK * 0.75;
    gl.uniform1f(P.uMaxPt, 48);
    gl.uniform1f(P.uRound,0);
    gl.uniformMatrix4fv(P.uModel, false, IDENT);
    world.update(eye[0],eye[2],localFog+CHUNK*1.5);
    window.__stats.streaming=world.stats();
    scanStream.update(eye[0],eye[2],scanRadius);
    var scanStats=scanStream.stats();
    window.__stats.scanStreaming=scanStats;
    var notice=document.getElementById('streamNotice');
    var delayed=world.failed.size || scanStats.failures;
    notice.hidden=!delayed;
    setText(notice,delayed ? 'Часть парка не загрузилась. Повторяем загрузку…' : '');
    world.resident.forEach(function (item) {
      var ch=item.value;
      var dx = ch.cx - eye[0], dz = ch.cz - eye[2];
      if (dx * dx + dz * dz > reach * reach) return;
      if ((dx * cfx + dz * cfz) < -CHUNK && !topView) return;          // behind the camera
      if (optimized && !ParkPerformance.visible(view,ch.center[0],ch.center[1],ch.center[2],ch.radius,fov,canvas.width/canvas.height,fogFar+30)) return;
      var stride=optimized ? ParkPerformance.stride(Math.max(0,Math.hypot(dx,dz)-CHUNK*0.75)) : 1;
      gl.uniform1f(P.uDensity,Math.sqrt(stride));
      gl.bindVertexArray(ch.vaos[stride]); gl.drawArrays(gl.POINTS,0,Math.ceil(ch.n/stride));
      submitted+=Math.ceil(ch.n/stride); calls++;
    });
    var detailedScans = [];
    scanStream.resident.forEach(function (item) {
      var scan = item.value;
      var dx = scan.at[0] - eye[0], dz = scan.at[1] - eye[2];
      scan.detailed = !!scan.splats && state.natural && !doomMode &&
        Math.hypot(dx, eye[1], dz) < (scan.detailed ? 34 : 29);
      if (scan.detailed) {
        var center = scan.gpu.center;
        if (ParkPerformance.visible(view, center[0], center[1], center[2], scan.gpu.radius,
          fov, canvas.width / canvas.height, fogFar + 30)) detailedScans.push(scan);
      } else if (dx * dx + dz * dz < reach * reach) {
        drawCloud(scan.gpu, IDENT, 8);
      }
    });

    mallards.birds.forEach(function (d) {
      if (infectedWorld || d.dead || doomMode || Math.hypot(d.x - eye[0], d.z - eye[2]) > fogFar) return;
      drawCloud(duckGPU[d.species === 'shelduck' ? (d.male ? 3 : 4) : d.species === 'coot' ? 2 : d.species === 'grebe' ? 5 : d.male ? 1 : 0], yawMat(d.heading, d.x, 0.012 * Math.sin(duckTime * 2 + d.phase), d.z), 12);
    });
    pigeons.birds.forEach(function (d) {
      if (infectedWorld || d.dead || doomMode || Math.hypot(d.x - eye[0], d.z - eye[2]) > fogFar) return;
      var base = yawMat(d.heading, d.x, d.y + (!d.flight && d.walk ? 0.008 * Math.sin(duckTime * 14 + d.phase) : 0), d.z);
      drawCloud(pigeonGPU, base, 10);
      if (d.flight && d.flight.t > 0) {
        var angle = Math.sin(duckTime * 34 + d.phase) * 0.95, c = Math.cos(angle), s = Math.sin(angle);
        [-1, 1].forEach(function (side) {
          var wing = [side * c, s, 0, 0, -side * s, c, 0, 0, 0, 0, 1, 0, side * 0.08, 0.22, 0, 1];
          drawCloud(wingGPU, mat4mul(base, wing), 10);
        });
      }
    });
    forestBirds.birds.forEach(function (d) {
      if (infectedWorld || d.dead || doomMode || Math.hypot(d.x - eye[0], d.z - eye[2]) > fogFar) return;
      var kind = d.species === 'woodpecker' ? 1 : d.species === 'crow' ? 2 : d.species === 'spottedWoodpecker' ? 3 : d.species === 'jay' ? 4 : 0;
      var pitch = d.flight ? d.pitch : !d.walk ? -0.85 * Math.pow(Math.max(0, Math.sin(d.phase)), 4) : 0;
      var c = Math.cos(pitch), s = Math.sin(pitch);
      var base = mat4mul(yawMat(d.heading, d.x, d.y + 0.025, d.z), [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
      drawCloud(forestGPU[kind], base, 12);
      if (d.flight) {
        var angle = Math.sin(d.phase * (kind === 1 || kind === 3 ? 1 : 1.3)) * 0.9, wc = Math.cos(angle), ws = Math.sin(angle);
        [-1, 1].forEach(function (side) {
          var wing = [side * wc, ws, 0, 0, -side * ws, wc, 0, 0, 0, 0, 1, 0, side * 0.06, 0.22, 0, 1];
          drawCloud(forestWingGPU[kind], mat4mul(base, wing), 12);
        });
      }
    });
    function drawGull(d) {
      if (infectedWorld || d.dead || doomMode || Math.hypot(d.x - eye[0], d.z - eye[2]) > fogFar) return;
      var c = Math.cos(d.pitch), s = Math.sin(d.pitch);
      var base = mat4mul(yawMat(d.heading, d.x, d.y, d.z), [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
      drawCloud(gullGPU, base, 12);
      if (d.perched) return;
      var fold = d.dive !== null && d.dive < 2 ? 0.6 : 0;
      var angle = fold + Math.sin(d.wing) * (fold ? 0.12 : 0.28), wc = Math.cos(angle), ws = Math.sin(angle);
      [-1, 1].forEach(function (side) {
        var wing = [side * wc, ws, 0, 0, -side * ws, wc, 0, 0, 0, 0, 1, 0, side * 0.045, 0.025, 0, 1];
        drawCloud(gullWingGPU, mat4mul(base, wing), 12);
      });
    }
    gulls.birds.forEach(drawGull);
    if (photoBird) drawGull(photoBird);
    dogs.dogs.forEach(function (d) {
      if (infectedWorld || Math.hypot(d.x - eye[0], d.z - eye[2]) > fogFar) return;
      var bob = d.v > 0 ? 0.0125 * (1 + Math.sin(d.phase * 2)) : 0;
      var base = yawMat(d.heading, d.x, bob, d.z);
      drawCloud(dogGPU[d.coat], base, 12);
      [-1, 1].forEach(function (side) { [-1, 1].forEach(function (end) {
        var swing = d.v > 0 ? Math.sin(d.phase + (side === end ? Math.PI : 0)) * 0.7 : 0;
        var c = Math.cos(swing), s = Math.sin(swing);
        var leg = [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, side * 0.07, 0.21, end * 0.135, 1];
        drawCloud(dogLegGPU[d.coat], mat4mul(base, leg), 12);
      }); });
    });
    function drawSmallAnimal(d) {
      if (infectedWorld || Math.hypot(d.x - eye[0], d.z - eye[2]) > fogFar || d.dead) return;
      var parts = smallGPU[d.species], squirrel = d.species === 'squirrel';
      var pitch = squirrel && d.action === 'dig' ? -0.35 + Math.sin(d.phase * 2) * 0.2 : 0;
      var c = Math.cos(pitch), sn = Math.sin(pitch);
      var base = mat4mul(yawMat(d.heading, d.x, d.y, d.z), [1, 0, 0, 0, 0, c, sn, 0, 0, -sn, c, 0, 0, 0, 0, 1]);
      drawCloud(parts.body, base, 10);
      if (squirrel) {
        drawCloud(parts.tail, base, 10);
        if (d.carrying) drawCloud(parts.nut, mat4mul(base, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0.14, -0.18, 1]), 10);
      } else {
        var tilt = d.species === 'wagtail' ? Math.sin(d.phase) * 0.4 : 0;
        var tc = Math.cos(tilt), ts = Math.sin(tilt);
        drawCloud(parts.tail, mat4mul(base, [1, 0, 0, 0, 0, tc, ts, 0, 0, -ts, tc, 0, 0, 0.085, 0.09, 1]), 10);
        if (d.flight) [-1, 1].forEach(function (side) {
          var angle = Math.sin(time * 55 + d.phase) * 0.9, wc = Math.cos(angle), ws = Math.sin(angle);
          drawCloud(parts.wing, mat4mul(base, [side * wc, ws, 0, 0, -side * ws, wc, 0, 0, 0, 0, 1, 0, side * 0.04, 0.13, 0, 1]), 10);
        });
      }
    }
    if (!doomMode) smallWildlife.birds.forEach(drawSmallAnimal);
    smallWildlife.squirrels.forEach(drawSmallAnimal);
    function drawDoomBird(d) {
      if (Math.hypot(d.x - eye[0], d.z - eye[2]) > fogFar) return;
      var bird = d.source, gpu;
      if (d.kind === 'waterbird') gpu = duckGPU[bird.species === 'shelduck' ? (bird.male ? 3 : 4) : bird.species === 'coot' ? 2 : bird.species === 'grebe' ? 5 : bird.male ? 1 : 0];
      else if (d.kind === 'pigeon') gpu = pigeonGPU;
      else if (d.kind === 'gull') gpu = gullGPU;
      else if (d.kind === 'small') gpu = smallGPU[bird.species].body;
      else gpu = forestGPU[bird.species === 'woodpecker' ? 1 : bird.species === 'crow' ? 2 : bird.species === 'spottedWoodpecker' ? 3 : bird.species === 'jay' ? 4 : 0];
      var y = d.dead ? 0.025 : (d.kind === 'gull' ? 0.13 : 0.01) + Math.abs(Math.sin(d.phase)) * 0.035;
      var base = yawMat(d.heading, d.x, y, d.z);
      if (d.dead) base = mat4mul(base, [1.2, 0, 0, 0, 0, 0.16, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
      drawCloud(gpu, base, 12);
      if (d.kind === 'small') drawCloud(smallGPU[bird.species].tail, mat4mul(base, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0.085, 0.09, 1]), 10);
    }
    if (doomMode && doomHorde) doomHorde.birds.forEach(function (d) { if (!d.dead) drawDoomBird(d); });
    doomCorpses.forEach(drawDoomBird);
    if (doomMode && (game.mode === 'play' || game.mode === 'free')) {
      [-1, 1].forEach(function (side) {
        var recoil = Math.max(0, Math.sin(time * 65 + side)) * 0.045;
        var base = mat4mul(yawMat(car.heading, car.x, 0, car.z), [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, side * (stroller.width / 2 + 0.15), 0.65, recoil, 1]);
        drawCloud(doomGunGPU, base, 14);
        var rotor = mat4mul(base, rollMat(time * 22)); drawCloud(doomBarrelGPU, rotor, 14);
        if (Math.sin(time * 65 + side) > -0.25) {
          var barrel = Math.floor(time * 18) % 6 * Math.PI / 3;
          var muzzle = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, Math.cos(barrel) * 0.067, Math.sin(barrel) * 0.067, -0.96, 1];
          // Flush tinted instances before drawing a flame with its own colors.
          flushClouds();
          gl.uniform1i(P.uMode, 1); drawCloud(doomFlameGPU, mat4mul(rotor, muzzle), 18, true); colorUniforms(P);
        }
      });
    }
    flushClouds();
    if (jets) { gl.uniform1f(P.uAnim, 1); drawCloud(jets.cloud, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, jets.x, 0, jets.z, 1], 8, true); gl.uniform1f(P.uAnim, 0); }
    game.bottles.forEach(function (b) {
      drawCloud(bottleGPU, yawMat(time * 1.5 + b.phase, b.x, 0.08 + 0.06 * Math.sin(time * 3 + b.phase), b.z), 10);
    });
    if (!calibrationMode && !walkingMode && !stroller.solid) {
      drawCloud(stroller.gpu, model, 6);
      stroller.wheels.forEach(function (wheel) {
        [-1, 1].forEach(function (side) {
          var base = mat4mul(model, yawMat(wheel.front ? car.steer * 0.35 : 0,
            side * stroller.axle, wheel.radius, wheel.z));
          var spin = -car.wheelTravel / wheel.radius, c = Math.cos(spin), s = Math.sin(spin);
          drawCloud(wheel.gpu, mat4mul(base,
            [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]), 7);
        });
      });
    }
    flushClouds();
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    if (!calibrationMode && walkingMode) {
      gl.useProgram(M.prog);
      var drawn = drawOuting(time, groundY, seated, view, fov, fogFar, playerCoverage, infectedWorld, queueMesh, flushMeshes);
      calls += drawn.calls;
      window.__stats.mesh.triangles += drawn.triangles;
    }
    if (!calibrationMode && !walkingMode && stroller.solid) {
      gl.useProgram(M.prog);
      function drawPram(part,transform){gl.uniformMatrix4fv(M.uModel,false,transform);gl.bindVertexArray(part.vao);gl.drawArrays(gl.TRIANGLES,0,part.n);calls++;}
      drawPram(stroller.body,model);
      stroller.wheels.forEach(function(wheel){[-1,1].forEach(function(side){
        if(wheel.front)drawPram(stroller.frontFork,mat4mul(model,ParkStroller.wheelPose(wheel,side,car.steer,car.wheelTravel,false)));
        drawPram(wheel.gpu,mat4mul(model,ParkStroller.wheelPose(wheel,side,car.steer,car.wheelTravel)));
      });});
      window.__stats.mesh.triangles+=stroller.triangles;
    }
    // Depth rejects covered sky pixels before the procedural cloud shader runs.
    if (state.natural) {
      gl.depthMask(false);gl.depthFunc(gl.LEQUAL);
      gl.useProgram(S.prog);colorUniforms(S);
      gl.uniform3f(S.uRight,view[0],view[4],view[8]);
      gl.uniform3f(S.uUp,view[1],view[5],view[9]);
      gl.uniform3f(S.uForward,-view[2],-view[6],-view[10]);
      gl.uniform1f(S.uAspect,canvas.width/canvas.height);gl.uniform1f(S.uTanFov,Math.tan(fov/2));
      gl.uniform1f(S.uTime,time);gl.bindVertexArray(skyVAO);gl.drawArrays(gl.TRIANGLES,0,3);
      gl.depthFunc(gl.LESS);gl.depthMask(true);calls++;
    }
    if (detailedScans.length) {
      drawScans(detailedScans, eye, view, proj, focal, fogNear, fogFar);
      detailedScans.forEach(function (scan) { submitted += scan.splats.n; });
      calls += detailedScans.length;
    }
    if (infectedWorld && !calibrationMode && !survival.state.over) {
      var gear=drawCombatGear(aspect);
      calls+=gear.calls;
      window.__stats.mesh.triangles+=gear.triangles;
    }
    window.__stats.gaussianScans = detailedScans.map(function (scan) {
      return { id: scan.id, splats: scan.splats.n, sorts: scan.splats.sorter.revisions() };
    });
    window.__stats.drawnPoints=submitted; window.__stats.drawCalls=calls;
    window.__stats.renderCpuMs=+(performance.now()-renderStart).toFixed(2);
    gl.bindVertexArray(null);
    if (takingPhoto) photoUI.finishFrame(view,proj,time,photoBird,car);
    if (gallery && game.mode==='walk') worldUI.projectGallery(view,proj);
    if (combatActive()) worldUI.placeAim(combat.x,combat.y,focal*stage.clientHeight/canvas.height);
  }

  // ---------------------------------------------------------------- loop ---

  var benchmark = new URLSearchParams(location.search).get('benchmark') === '1';
  var benchmarkFrame = 0, benchmarkRows = [], benchmarkSamples = [], benchmarkError = 0;
  var benchmarkPoses = [[8.25,-415.7,3.142],[-22.63,-311.04,-0.873],[-10,-500,3.142]];
  var benchmarkEl = null;
  if (benchmark) {
    benchmarkEl=document.createElement('pre');benchmarkEl.id='benchmark';
    benchmarkEl.style.cssText='position:fixed;top:20px;right:20px;z-index:100;background:#111e;color:white;padding:16px;font:14px monospace';
    document.body.appendChild(benchmarkEl);
  }
  function drawScans(scans, eye, view, proj, focal, fogNear, fogFar) {
    function depth(scan) {
      var center = scan.gpu.center;
      return center[0]*view[2] + center[1]*view[6] + center[2]*view[10];
    }
    scans.sort(function (a, b) {
      // A ray crossing both disjoint X ranges always meets the camera-side scan first.
      if (a.maxX < b.minX) return eye[0] < (a.maxX + b.minX) / 2 ? 1 : -1;
      if (b.maxX < a.minX) return eye[0] < (b.maxX + a.minX) / 2 ? -1 : 1;
      return depth(a) - depth(b);
    });
    gl.useProgram(F.prog);
    colorUniforms(F);
    gl.uniform3fv(F.uEye, eye);
    gl.uniformMatrix4fv(F.uView, false, view);
    gl.uniformMatrix4fv(F.uProj, false, proj);
    gl.uniform2f(F.uBufferSize, canvas.width, canvas.height);
    gl.uniform1f(F.uFocal, focal);
    gl.uniform1f(F.uFogNear, fogNear);
    gl.uniform1f(F.uFogFar, fogFar);
    gl.uniform1i(F.uSplatData, 14);
    gl.uniform1i(F.uSplatBands, 15);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    scans.forEach(function (scan) { ParkGaussians.draw(gl, F, scan.splats, view); });
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  function pitchAt(angle, x, y, z) {
    var c = Math.cos(angle), s = Math.sin(angle);
    return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, x, y, z, 1];
  }

  function twist(angle) {
    var c=Math.cos(angle),s=Math.sin(angle);
    return [c,s,0,0,-s,c,0,0,0,0,1,0,0,0,0,1];
  }

  function drawCombatGear(aspect) {
    var night=survival.state, gun=night.weapon, spec=ParkSurvival.weapons[gun], axe=gun==='axe';
    var shot=night.shot?.weapon===gun?night.shot:null;
    var kick=shot&&!axe?Math.exp(-shot.age*15)*(gun==='shotgun'?.26:.13):0;
    var swing=shot&&axe?Math.sin(Math.min(1,shot.age/.42)*Math.PI):0;
    var load=night.reloading?Math.sin(Math.PI*(1-night.reloading/spec.reload)):0;
    var dip=night.equip*1.55+.16*load, walk=outing.state.gaitPhase;
    var zoom=axe?0:Math.max(0,Math.min(1,(FOV0-cam.fov)/(FOV0-.70)));
    var bob=Math.min(1,car.v/3)*.022*(1-zoom*.6);
    var side=(Math.min(.30,.245*aspect)+(axe?.10:0))*(1-zoom*.68);
    var pose=yawMat(combat.x*.46+swing*.62,side+combat.x*.084-swing*.36+Math.cos(walk)*bob*.46,
      (axe?-.35:-.265)+zoom*.063+combat.y*.034-dip+Math.sin(walk*2)*bob-kick*.19,-.66+kick*.37-swing*.16);
    pose=mat4mul(pose,pitchAt(kick+combat.y*.27-load*.42-swing*.33,0,0,0));
    pose=mat4mul(pose,twist(axe?.28+swing*1.53:load*.38-combat.x*.08));
    var size=aspect<.86?.80:.91;
    pose=mat4mul(pose,[size,0,0,0,0,size,0,0,0,0,size,0,0,0,0,1]);

    // Weapon geometry in camera space never clips through a wall or enters the aim calculation.
    gl.useProgram(M.prog);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(M.uView,false,IDENT);gl.uniformMatrix4fv(M.uProj,false,perspective(FOV0,aspect,.08,12));
    gl.uniform3f(M.uEye,0,0,0);gl.uniform1f(M.uFogNear,8);gl.uniform1f(M.uFogFar,12);
    gl.uniform1f(M.uLight,shot&&!axe&&shot.age<.072?1.6:1.32);
    var calls=0,triangles=0;
    function part(mesh,transform) {
      gl.uniformMatrix4fv(M.uModel,false,transform);
      gl.bindVertexArray(mesh.vao);gl.drawArrays(gl.TRIANGLES,0,mesh.n);
      calls++;triangles+=mesh.n/3;
    }
    part(outingGPU[{axe:'combatAxe',pistol:'combatPistol',shotgun:'combatShotgun'}[gun]],pose);
    if (shot && !axe && shot.age<.071) {
      var flash=gun==='shotgun'?yawMat(shot.age*9,0,.079,-.963):yawMat(-shot.age*11,0,.116,-.473);
      part(outingGPU.combatFlash,mat4mul(pose,flash));
    }
    return {calls,triangles};
  }

  function drawOuting(time, groundY, seated, view, fov, fogFar, playerCoverage, infectedWorld, queueMesh, flushMeshes) {
    var activity = outing.state, n = 0, tris = 0;
    function part(mesh, transform) {
      gl.uniformMatrix4fv(M.uModel, false, transform);
      gl.bindVertexArray(mesh.vao);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.n);
      n++;
      tris += mesh.n / 3;
    }
    function batchPart(mesh, transform) {
      queueMesh(mesh, transform);
      tris += mesh.n / 3;
    }

    var aspect = canvas.width / canvas.height;
    function drawCart(cart) {
      var height = ParkMeshes.terrainHeight(cart.x,cart.z);
      if (!ParkPerformance.visible(view,cart.x,height + .6,cart.z,1.55,fov,aspect,fogFar + 30)) return;
      var cartRoot = yawMat(cart.heading,cart.x,height,cart.z);
      if (activity.vehicle !== cart) {
        batchPart(outingGPU[cart.model + 'Parked'],cartRoot);
        return;
      }
      batchPart(outingGPU[cart.model],cartRoot);
      var wheel = ParkAvenueTrain.wheelPose(0, 0, cart.travel);
      [-ParkOuting.CART_AXLE, ParkOuting.CART_AXLE].forEach(function (z) {
        [-.56, .56].forEach(function (x) {
          var rotation = z < 0 ? cart.steer * .36 : 0;
          batchPart(trainMeshes.wheel, mat4mul(mat4mul(cartRoot, yawMat(rotation, x, 0, z)), wheel));
        });
      });
    }
    activity.carts.forEach(drawCart);
    if (activity.vehicle === activity.raceCart) drawCart(activity.raceCart);
    function drawProp(model, pose, radius, offset) {
      var y = ParkMeshes.terrainHeight(pose.x,pose.z);
      if (ParkPerformance.visible(view,pose.x,y + offset,pose.z,radius,fov,aspect,fogFar)) {
        batchPart(outingGPU[model],yawMat(pose.heading || 0,pose.x,y,pose.z));
      }
    }
    function drawWalker(pose, model, gait, armModel) {
      var y=ParkMeshes.terrainHeight(pose.x,pose.z)+.83;
      if (!ParkPerformance.visible(view,pose.x,y,pose.z,1.06,fov,aspect,Math.min(fogFar,58))) return;
      var step=Math.sin(pose.travel*5.8)*gait;
      var transform=yawMat(pose.heading,pose.x,y+Math.abs(step)*.071,pose.z);
      batchPart(outingGPU[model],transform);
      [-1,1].forEach(function (side) {
        batchPart(outingGPU.leg,mat4mul(transform,pitchAt(step*side,side*.105,.022,0)));
        if (armModel && outingGPU[armModel]) {
          batchPart(outingGPU[armModel],mat4mul(transform,pitchAt(-step*side*.75,side*.228,.455,0)));
        }
      });
    }
    if (infectedWorld) {
      var night=survival.state;
      function drawInfected(enemy,fallen) {
        var height=ParkMeshes.terrainHeight(enemy.x,enemy.z);
        if (!ParkPerformance.visible(view,enemy.x,height+.7,enemy.z,1.48,fov,aspect,Math.min(fogFar,56))) return;
        var lift=fallen?enemy.lift:enemy.kind==='bird'?ParkSurvival.birdLift(enemy,night.time):0;
        var shake=fallen?enemy.fall:Math.min(.38,enemy.stagger*1.3)-(enemy.kind==='visitor'?.061:0);
        var base=yawMat(enemy.heading,enemy.x,height+lift,enemy.z);
        if (fallen) base=mat4mul(base,twist(enemy.tumble*enemy.fall*.26));
        if (shake) base=mat4mul(base,pitchAt(shake,0,.035*shake,0));
        var flash = !fallen && enemy.stagger>.13;
        var emit = flash ? part : batchPart;
        if (flash) gl.uniform1f(M.uLight,1.08);
        if (enemy.kind==='visitor') {
          var step=fallen?.57:Math.sin(enemy.travel*6.5)*.59;
          var torso=mat4mul(base,yawMat(0,0,.83+(fallen?0:Math.abs(step)*.064),0));
          emit(outingGPU.infectedVisitor,torso);
          [-1,1].forEach(function (side) {
            emit(outingGPU.leg,mat4mul(torso,pitchAt(step*side,side*.105,.022,0)));
          });
        } else if (enemy.kind==='dog') {
          if (!fallen) base[13]+=Math.abs(Math.sin(enemy.travel*9))*.051;
          emit(outingGPU.infectedDog,base);
        } else {
          emit(outingGPU.infectedBird,base);
          var flap=fallen?.86:Math.sin(night.time*21+enemy.travel)*.87, c=Math.cos(flap),s=Math.sin(flap);
          [-1,1].forEach(function(side){
            emit(outingGPU.infectedWing,mat4mul(base,[side*c,s,0,0,-side*s,c,0,0,0,0,1,0,side*.07,.01,0,1]));
          });
        }
        if (flash) gl.uniform1f(M.uLight,state.night?.5:.77);
      }
      night.enemies.forEach(function (enemy) { drawInfected(enemy,false); });
      night.fallen.forEach(function (enemy) { drawInfected(enemy,true); });
      var shot=night.shot;
      if (shot?.age<.16) {
        shot.ends.forEach(function (end,index) {
          if (!end.impact) return;
          var [x,y,z]=end.point, age=shot.age;
          for (var bit=0;bit<3;bit++) {
            var angle=index*2.4+bit*2.1;
            batchPart(outingGPU.combatChip,yawMat(angle+age*9,x+Math.sin(angle)*age*1.3,y+.028+age*(.4+bit*.27),z+Math.cos(angle)*age*1.3));
          }
        });
      }
    } else {
      visitors.forEach(function (visitor) {
        var guest=ParkVenues.visitorPose(visitor,visitorTime);
        drawWalker(guest,'visitor'+visitor.color,.35,'visitorArm'+visitor.color);
      });
    }
    var attraction=activity.visit.site;
    if (activity.mode==='attraction' && attraction.model!=='orbiter' && attraction.type!=='wheel' && attraction.type!=='jump' && attraction.type!=='slide') {
      var cartModel=outingGPU[attraction.type==='water' ? 'rowboat' : 'ridePod'];
      batchPart(cartModel,yawMat(seated.heading,seated.x,seated.y-.50,seated.z));
    }
    drawProp('mushroomBasket',ParkChallenges.basket,.83,.46);
    drawProp('raceSign',ParkChallenges.raceSign,.75,.68);
    drawProp('photoStation',ParkOuting.photoCourse.station,.72,.64);
    if (activity.hunt.phase === 'search') {
      ParkChallenges.mushrooms.forEach(function (mushroom, index) {
        if (!activity.hunt.picked.includes(index)) drawProp('mushroomPatch',mushroom,.52,.22);
      });
    }
    if (activity.race.phase === 'countdown' || activity.race.phase === 'running') {
      var nextGate = activity.race.passed;
      var gateModel = nextGate === ParkChallenges.gates.length - 1 ? 'raceFinish' : 'raceGate';
      drawProp(gateModel,ParkChallenges.gates[nextGate],2.3,.75);
    }
    var bike = activity.bike, bikeHeight = ParkMeshes.terrainHeight(bike.x,bike.z);
    if (ParkPerformance.visible(view,bike.x,bikeHeight + .5,bike.z,1.23,fov,aspect,fogFar + 30)) {
      batchPart(outingGPU.bicycle,yawMat(bike.heading,bike.x,bikeHeight,bike.z));
    }
    var buoy = ParkOuting.fishingGround;
    if (ParkPerformance.visible(view,buoy.x,.5,buoy.z,1.12,fov,aspect,fogFar + 30)) {
      batchPart(outingGPU.fishingBuoy,yawMat(0,buoy.x,ParkPhoto.buoyLift(time),buoy.z));
    }
    var guard = activity.guard, guardHeight = ParkMeshes.terrainHeight(guard.x,guard.z);
    if (!infectedWorld && ParkPerformance.visible(view,guard.x,guardHeight + .85,guard.z,1.15,fov,aspect,fogFar + 30)) {
      var guardSwing = Math.sin(guard.travel * 5.4) * Math.min(.62,guard.speed * .21);
      var guardModel = yawMat(guard.heading,guard.x,guardHeight + .83 + Math.abs(guardSwing) * .06,guard.z);
      batchPart(outingGPU.guardBody,guardModel);
      [-1,1].forEach(function (side) {
        batchPart(outingGPU.leg,mat4mul(guardModel,pitchAt(side * guardSwing,side * .105,.022,0)));
        batchPart(outingGPU.guardArm,mat4mul(guardModel,pitchAt(-side * guardSwing,side * .235,.47,0)));
      });
    }
    n += flushMeshes().calls;

    // Keep the scene visible even if the camera retracts into the player's body.
    if (playerCoverage === 0) return { calls: n, triangles: tris };
    if (playerCoverage < 1) {
      gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      gl.uniform1f(M.uMeshCoverage, playerCoverage);
    }
    var waterLine = activity.angling.bobber;
    var fishing = activity.mode === 'fish' || !!waterLine, biking = activity.mode === 'bike';
    var snack = (activity.mode === 'walk' || activity.mode==='cafe') && activity.snackTime > 0;
    var carrying = activity.mode === 'walk' && activity.delivery.phase === 'carrying';
    var stride = Math.min(.65, Math.abs(car.v) * .20), phase = activity.gaitPhase;
    var waist = .83 + Math.abs(Math.sin(phase)) * stride * .07;
    var body = seated ? seatedModel(seated)
      : yawMat(car.heading, car.x, groundY + waist, car.z);
    var lean = activity.mode === 'walk' ? -.13 * Math.min(1, Math.abs(car.v) / 4.9) : 0;
    var torso = lean ? mat4mul(body, pitchAt(lean, 0, 0, 0)) : body;
    part(outingGPU.body, torso);
    var sitting=seated && !seated.standing;
    if (sitting && !biking) part(outingGPU.seatedLegs, body);
    [-1, 1].forEach(function (side) {
      var swing = side * Math.sin(phase) * stride;
      if (!sitting) part(outingGPU.leg, mat4mul(body, pitchAt(swing, side * .105, .022, 0)));
      if (biking) {
        var pedal = side * Math.sin(bike.travel * 4.4) * .29;
        part(outingGPU.cyclingLeg,mat4mul(body,pitchAt(pedal,side * .103,.022,0)));
      }
      var holdingOrder = carrying && side < 0;
      var holdingSnack = snack && side > 0;
      var walkPitch = holdingOrder ? .9 : holdingSnack ? 1.18 : -.78 * swing;
      var armPitch = holdingSnack ? walkPitch : biking ? 1.37 : fishing ? side > 0 ? .99 : .52 : sitting ? .76 : walkPitch;
      var arm = mat4mul(torso, pitchAt(armPitch, side * .235, .47, 0));
      part(outingGPU.arm, arm);
      if (holdingSnack) {
        var dishMesh={tea:'cafeCup',bun:'cafeBun',meal:'cafeMeal'}[activity.snack?.id] || 'hotDog';
        part(outingGPU[dishMesh],mat4mul(arm,pitchAt(-.55,.013,-.433,-.083)));
      }
      if (holdingOrder) part(outingGPU.orderBox, mat4mul(arm, pitchAt(-.55, -.013, -.442, -.084)));
    });
    if (playerCoverage < 1) {
      gl.uniform1f(M.uMeshCoverage, 1);
      gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    }
    if (fishing) {
      var at = waterLine || outing.bobber;
      var bite = activity.angling.phase === 'reeling' || activity.fishTime >= activity.biteAt;
      var floatY = .014 + Math.sin(time * (bite ? 15 : 3)) * (bite ? .065 : .018);
      var fishingRoot = waterLine ? mat4mul(body, pitchAt(0, 0, -.72, 0)) : yawMat(car.heading, car.x, groundY, car.z);
      var tip = ParkOutingMeshes.rodTip;
      var tipPosition = [0, 1, 2].map(function (axis) {
        return fishingRoot[axis] * tip[0] + fishingRoot[4 + axis] * tip[1] +
          fishingRoot[8 + axis] * tip[2] + fishingRoot[12 + axis];
      });
      var pull = .8 * activity.angling.progress;
      var floatX = at.x + (tipPosition[0] - at.x) * pull, floatZ = at.z + (tipPosition[2] - at.z) * pull;
      var delta = [floatX - tipPosition[0], floatY + .102 - tipPosition[1], floatZ - tipPosition[2]];
      var fwd = norm(delta), right = norm(cross([0, 1, 0], fwd)), up = cross(fwd, right);
      part(outingGPU.rod, fishingRoot);
      part(outingGPU.line, [right[0], right[1], right[2], 0, up[0], up[1], up[2], 0,
        delta[0], delta[1], delta[2], 0, tipPosition[0], tipPosition[1], tipPosition[2], 1]);
      part(outingGPU.float, yawMat(0, floatX, floatY, floatZ));
      if (bite) part(outingGPU.ripple, yawMat(time * .32, floatX, .023, floatZ));
    }
    return { calls: n, triangles: tris };
  }

  function benchmarkSummary() {
    return 'scene / optimized / points / calls / CPU ms\n' + benchmarkRows.map(function (r) {
      return [r.scene, r.optimized ? 'on' : 'off', Math.round(r.points), r.calls, r.cpuMs].join(' / ');
    }).join('\n');
  }
  function benchmarkTick() {
    benchmarkError = gl.getError() || benchmarkError;
    var block=Math.floor(benchmarkFrame/120);
    if(block>=6) {benchmarkEl.textContent=benchmarkSummary()+'\nWebGL error: '+benchmarkError;window.__benchmark=benchmarkRows;return;}
    var pose=benchmarkPoses[Math.floor(block/2)];optimized=block%2===1;
    game.mode='free';car.x=pose[0];car.z=pose[1];car.heading=pose[2];car.v=0;
    cam.yaw=pose[2];cam.orbit=0;cam.pitch=.28;cam.dist=8;cam.top=false;
    if(world.pending.size) return;
    if(benchmarkFrame%120>=30)benchmarkSamples.push([window.__stats.drawnPoints||0,window.__stats.drawCalls||0,window.__stats.renderCpuMs||0]);
    benchmarkFrame++;
    if(benchmarkFrame%120===0) {
      var avg=benchmarkSamples.reduce(function(a,b){return a.map(function(v,i){return v+b[i];});},[0,0,0]).map(function(v){return +(v/benchmarkSamples.length).toFixed(2);});
      benchmarkRows.push({scene:Math.floor(block/2),optimized:optimized,points:avg[0],calls:avg[1],cpuMs:avg[2]});benchmarkSamples=[];
    }
    benchmarkEl.textContent='Сравнение отрисовки '+Math.min(6,block+1)+'/6\n'+benchmarkSummary();
  }
  var streamTest=new URLSearchParams(location.search).get('streamtest')==='1';
  var streamTestStage=0, streamTestFrames=0, streamTestRows=[], streamTestEl=null, streamTestError=0;
  var streamTestPoses=[[8.25,-415.7],[122,567],[248,-69],[8.25,-415.7]];
  function streamTestTick() {
    if(!streamTestEl) {
      streamTestEl=document.createElement('pre');
      streamTestEl.style.cssText='position:fixed;right:12px;top:12px;background:#111e;color:#fff;padding:12px;z-index:50;font:12px monospace';
      document.body.appendChild(streamTestEl);
    }
    streamTestError=gl.getError()||streamTestError;
    if(streamTestStage>=streamTestPoses.length) return;
    var pose=streamTestPoses[streamTestStage];car.x=pose[0];car.z=pose[1];car.heading=Math.PI;cam.yaw=Math.PI;
    if(!world.pending.size && !meshes.pending.size) streamTestFrames++;
    if(streamTestFrames>60) {
      streamTestRows.push(Object.assign({stage:streamTestStage,meshCount:meshes.resident.size,meshEvicted:meshes.evicted},world.stats()));streamTestStage++;streamTestFrames=0;
    }
    streamTestEl.textContent='Streaming route '+streamTestStage+'/4; GL error '+streamTestError+'\n'+streamTestRows.map(function(row) {
      return row.stage+': '+row.chunks+' chunks; '+(row.bytes/1048576).toFixed(1)+' MiB; loaded '+row.loaded+'; evicted '+row.evicted+'; failures '+row.failures+'; meshes '+row.meshCount+' / evicted '+row.meshEvicted;
    }).join('\n');
  }
  var last = 0, acc = 0, fpsFrames = 0, fpsSince = 0;
  window.__stats = { fps: 0 };
  var debugEl = null, debugAt = 0;
  if (new URLSearchParams(location.search).get('debug') === '1') {
    debugEl = document.createElement('pre'); debugEl.style.cssText = 'position:fixed;top:70px;left:16px;background:#000c;color:white;padding:10px;font:12px monospace;pointer-events:none;z-index:20';
    document.body.appendChild(debugEl);
  }
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) { last = 0; return; }
    var elapsed = last ? now - last : 0;
    var dt = Math.min(elapsed / 1000, 0.1);
    last = now;
    if (elapsed && inPark() && useAdaptiveResolution() && resolution.sample(elapsed)) place();
    if (benchmark) {dt=0;benchmarkTick();}
    if (streamTest) {dt=0;streamTestTick();}
    var walking=playerMode(), surviving=game.mode==='survival';
    if (inPark()) {
      acc += dt;
      while (acc >= STEP) {
        if (walking) {
          if (surviving && !survival.state.over && (keys.lookLeft || keys.lookRight)) {
            turnCombat(((keys.lookRight?1:0)-(keys.lookLeft?1:0))*STEP*340,0);
          } else if (combatActive()) turnAtEdge(STEP);
          if (!surviving || !survival.state.over) outing.motion(STEP,photoUI.camera.open || photoUI.album.open ? photoInput : keys,cam.yaw + cam.orbit,state.speedMul,STAMINA);
          if (surviving && !survival.state.over) {
            var attack=combat.queued || (combat.fire.size ? combatAim() : null);
            combat.queued=null;
            survival.tick(STEP,car,attack || (survival.state.windup>0 ? combatAim() : null),!!attack);
            if (survival.state.over) {
              clearKeys();
              combat.lockRequest=null;
              if (document.pointerLockElement===stage) document.exitPointerLock();
            }
          }
        }
        else physics(STEP);
        acc -= STEP;
      }
      gameTick(dt);
    } else if (game.mode === 'menu' && !pausedMode) {
      cam.orbit += dt * 0.15;                     // menu: slow turn around the stroller
    }
    if (!avenueTrain.paused && !pausedMode) {
      ParkAvenueTrain.update(avenueTrain, dt, walking ? outing.trainObstacles() : car, walking ? ParkOuting.stops : undefined);
    }
    if (game.mode==='walk') outing.tick(dt, STAMINA);
    if (photoUI.camera.open) photoUI.step(dt,keys);
    // The walking camera keeps its own bearing. Vehicles get a chase camera.
    var mode = walking ? outing.state.mode : '';
    var chase = !pausedMode && (!walking || steerable(mode) || mode === 'train' || mode === 'carousel' || mode==='attraction' || mode==='cafe');
    if (chase) {
      var dy = car.heading + (outingYaw[mode] || 0) - cam.yaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      cam.yaw += dy * Math.min(1, dt * 4);
      if (!drag && Math.abs(car.v) > 0.3 && game.mode !== 'menu') cam.orbit *= Math.exp(-dt * 1.5);
    }
    cam.shake *= Math.exp(-dt * 10);
    var turboFov = mode === 'walk' ? outing.state.sprinting : !!(mode !== 'sail' && keys.turbo && car.stamina > 0 && keys.up);
    var fovTarget=combatPrecision() ? .70 : FOV0 + (8 * Math.min(1, Math.abs(car.v) / 7) + 4 * turboFov) * Math.PI / 180;
    cam.fov += (fovTarget-cam.fov)*Math.min(1,dt*(surviving?12:4));
    mixParkAudio(dt,mode);
    duckTick(dt);
    syncDoomMusic();
    if (inPark() && !surviving) {
      visitorTime+=dt;
      Dogs.update(dogs, dt, car);
      ParkZoo.update(zoo,dt);
      dogSoundTick(dt);
      SmallWildlife.update(smallWildlife, dt, car, dogs.dogs, smallBirdCall, !doomMode);
      if (!doomMode) { forestTick(dt); jaySoundTick(dt); }
      nextGullCry -= dt;
      if (!doomMode) Gulls.update(gulls, dt, function (d) {
        if (nextGullCry <= 0 && Math.hypot(d.x - car.x, d.z - car.z) < 48) {
          animalSound(d, 'gull'); nextGullCry = 8;
        }
      });
      if (doomMode) {
        DoomBirds.update(doomHorde, dt, car, function (d) { doomCorpses.push(d); doomKills++; });
        $('doomKills').textContent = doomKills;
      } else Pigeons.update(pigeons, dt, car, flapSound, dogs.dogs);
    }
    draw(now, dt);
    hud(now);
    fpsFrames++;
    if (!fpsSince) fpsSince = now;
    if (now - fpsSince >= 1000) { window.__stats.fps = Math.round(fpsFrames * 1000 / (now - fpsSince)); fpsFrames = 0; fpsSince = now; }
    window.__stats.car = { x: +car.x.toFixed(2), y: +ParkMeshes.terrainHeight(car.x,car.z).toFixed(2), z: +car.z.toFixed(2), heading: +car.heading.toFixed(3), v: +car.v.toFixed(2), cat: catAt(car.x, car.z) };
    window.__stats.game = { mode: game.mode, milk: +game.milk.toFixed(1), found: game.found, bottles: game.bottles.length };
    if (debugEl && now - debugAt > 1000) {
      debugAt = now;
      var scans=window.__stats.scanStreaming;
      debugEl.textContent = 'FPS: ' + window.__stats.fps + '\nScans: ' + scans.chunks + '\nPoints: ' + scans.points +
        '\nBuffer: ' + canvas.width + ' × ' + canvas.height +
        '\nDrawn: ' + window.__stats.drawnPoints + ' / calls: ' + window.__stats.drawCalls + ' / CPU ms: ' + window.__stats.renderCpuMs + '\nCar: ' + JSON.stringify(window.__stats.car) + '\nMode: ' + game.mode + '\nResident: ' + JSON.stringify(window.__stats.streaming) + '\nMeshes: '+JSON.stringify(window.__stats.mesh);
    }
  }

  // ----------------------------------------------------------------- HUD ---

  function $(id) { return document.getElementById(id); }
  var shownPlace = '';
  function hud(now) {
    $('speed').textContent = Math.round(Math.abs(car.v) * 3.6);
    var staminaBar = $('stamBar'), fatigue = $('walkingFatigue');
    var exhausted = game.mode === 'walk' && outing.state.mode === 'walk' && outing.state.exhausted;
    staminaBar.firstElementChild.style.width = (car.stamina / STAMINA * 100) + '%';
    if (fatigue.hidden === exhausted) {
      fatigue.hidden = !exhausted;
      staminaBar.classList.toggle('exhausted', exhausted);
    }
    if (game.mode === 'play' || game.mode === 'over') {
      $('milkS').textContent = Math.ceil(game.milk);
      $('found').textContent = game.found;
      $('milkBar').firstElementChild.style.width = (game.milk / MILK_CAP * 100) + '%';
      $('milkBar').classList.toggle('low', game.milk < 10);
      var best = null, bd = 1e9;
      game.bottles.forEach(function (b) { var d = Math.hypot(b.x - car.x, b.z - car.z); if (d < bd) { bd = d; best = b; } });
      if (best) {
        var ang = Math.atan2(best.x - car.x, -(best.z - car.z)) - (cam.yaw + cam.orbit);
        $('arrow').style.transform = 'rotate(' + ang + 'rad)';
        $('bdist').textContent = Math.round(bd);
      }
    }
    var name = '';
    for (var i = 0; i < park.labels.length; i++) {
      var l = park.labels[i];
      if (Math.hypot(l[1][0] - car.x, l[1][1] - car.z) < l[2]) { name = l[0]; break; }
    }
    if (name !== shownPlace) { shownPlace = name; $('place').textContent = name; $('place').style.opacity = name ? '1' : '0'; }
    if (popT && now - popT > 900) { $('pop').style.opacity = '0'; $('pop').style.top = '38%'; popT = 0; }
    if (game.mode==='walk') {outingHud();worldUI.venue();}
    if (game.mode==='survival') worldUI.survival(survival.state,car.stamina,STAMINA,combat,combatPrecision());
    if (state.mini && now - miniAt >= 65) { drawMini(); miniAt = now; }
  }

  function setText(el, value) {
    if (el.textContent !== value) el.textContent = value;
  }

  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(function ([entry]) {
      $('panelHome').style.setProperty('--park-hud-height',entry.target.offsetHeight + 'px');
    }).observe($('hud'));
  }

  function outingHud() {
    var activity = outing.state, prompt = outing.prompt(), activeMessage = activity.messageTime > 0;
    var button = $('outingAction'), notice = $('outingMessage');
    $('outingPrompt').hidden = !prompt && !activeMessage;
    button.hidden = !prompt;
    $('outingDockReturn').hidden = prompt?.id !== 'water-cast';
    notice.hidden = !activeMessage;
    if (prompt) {
      button.disabled = !!prompt.disabled;
      button.classList.toggle('bite', !!prompt.bite);
      button.firstElementChild.hidden = !!prompt.disabled;
      setText(button.lastElementChild, prompt.label);
    }
    if (activeMessage) setText(notice, activity.message);
    else setText(notice, '');

    setText($('outingMoney'), activity.money + ' ₽');
    setText($('outingCatch'), 'Улов ' + activity.caught);
    var route = outing.route, step = outing.routeStep();
    var tag = activity.chase, delivery = outing.deliveryStep(), challenge = outing.challengeStep();
    var photoTask = outing.photoTask();
    photoUI.refresh();
    var atSea = activity.mode === 'sail', angling = activity.angling, reeling = angling.phase === 'reeling';
    var routeButton = $('outingRoute');
    routeButton.hidden = tag.active || !!challenge || (route.started && !delivery);
    setText(routeButton,delivery ? 'Отменить доставку' : 'Начать маршрут');
    var control = outing.challengeControl(), challengeButton = $('outingChallengeControl');
    challengeButton.hidden = !control;
    if (control) {
      setText(challengeButton,control.label);
      challengeButton.disabled = !!control.disabled;
    }
    var clock = $('outingRaceClock'), race = activity.race;
    clock.hidden = activity.vehicle !== activity.raceCart;
    if (!clock.hidden) {
      var current = ParkChallenges.timeLabel(race.elapsed,race.phase === 'running' ? 1 : 2);
      setText(clock,current + (race.best === null ? '' : ' · Рекорд ' + ParkChallenges.timeLabel(race.best)));
    }
    $('outingPlaces').hidden = !!delivery || !!challenge || atSea;
    $('outingHelp').hidden = angling.phase !== 'idle';
    $('outingReel').hidden = !reeling;
    if (reeling) {
      $('outingLineProgress').value = angling.progress;
      $('outingTension').value = angling.tension;
      $('outingTension').classList.toggle('high',angling.tension >= .76);
    }
    var task = $('outingTask');
    task.hidden = !route.started && !tag.active && !delivery && !challenge && !atSea;
    if (tag.active) setText(task,tag.lead > 0
      ? 'Охранник стартует через ' + Math.ceil(tag.lead) + ' с'
      : 'Убегай от охранника · ' + Math.ceil(tag.remaining) + ' с');
    else if (reeling) setText(task,angling.tension >= .76
      ? 'Отпусти W или ↑, чтобы ослабить леску'
      : 'Удерживай W или ↑, чтобы тянуть рыбу');
    else if (atSea && (!photoTask || angling.phase !== 'idle')) {
      var waterTask = activity.vehicle.entrancePier && angling.phase === 'idle' ? 'Метка показывает место стоянки'
        : angling.phase === 'waiting' ? (prompt?.bite ? 'Подсекай сейчас' : 'Жди поклёвки')
        : angling.landed ? 'Возвращайся к причалу' : 'Подплыви к рыболовному бую';
      setText(task,waterTask);
    }
    else if (delivery) setText(task,delivery.label);
    else if (challenge) setText(task,challenge.label);
    else if (route.started) setText(task, step
      ? (route.completed + 1) + '/' + outing.routeLength + ' · ' + step.label
      : 'Маршрут пройден');
    var target = outingTarget();
    $('outingGoal').hidden = !target;
    if (target) {
      var angle = Math.atan2(target.x - car.x, car.z - target.z) - cam.yaw - cam.orbit;
      $('outingArrow').style.transform = 'rotate(' + angle + 'rad)';
      setText($('outingDistance'), Math.round(Math.hypot(target.x - car.x, target.z - car.z)) + ' м');
    }
  }

  function outingTarget() {
    if (outing.state.chase.active) return null;
    if (outing.state.mode === 'sail' && !outing.photoTask()) return outing.sailingGoal();
    var delivery = outing.deliveryStep();
    if (delivery) return delivery.point;
    var challenge = outing.challengeStep();
    if (challenge) return challenge.point;
    var id = $('outingPlaces').value;
    if (id) return outing.destinations().find(function (d) { return d.id === id; });
    return outing.routeStep()?.point;
  }

  var mini = $('mini'), miniCtx = mini.getContext('2d'), mapCanvas = null, miniAt = 0;
  var MAPCOL = [];
  MAPCOL[LAWN] = [96, 140, 70]; MAPCOL[PATH] = [225, 215, 195]; MAPCOL[ROAD] = [170, 170, 172]; MAPCOL[WATER] = [45, 90, 110];
  MAPCOL[BUILDING] = [160, 120, 100]; MAPCOL[SAND] = [220, 200, 140]; MAPCOL[PITCH] = [70, 165, 80]; MAPCOL[WOOD] = [36, 70, 34];
  MAPCOL[PARKING] = [130, 130, 130]; MAPCOL[OUTSIDE] = [70, 72, 60]; MAPCOL[PLAZA] = [150, 145, 135]; MAPCOL[RIDE] = [214, 70, 140]; MAPCOL[FENCE] = [230, 210, 80];
  function buildMap() {
    mapCanvas = document.createElement('canvas');
    mapCanvas.width = park.w; mapCanvas.height = park.h;
    var ctx = mapCanvas.getContext('2d'), out = ctx.createImageData(park.w, park.h);
    for (var i = 0; i < cats.length; i++) {
      var c = MAPCOL[cats[i] & 31] || [60, 60, 60];
      out.data[i * 4] = c[0]; out.data[i * 4 + 1] = c[1]; out.data[i * 4 + 2] = c[2]; out.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(out, 0, 0);
    mini.width = 84; mini.height = 84;     // 2 CSS px per map pixel: pixel art
  }
  function drawMini() {
    var span = 300 / park.mpp, k = mini.width / span;
    var cx = (car.x - park.x0) / park.mpp, cz = (car.z - park.z0) / park.mpp;
    miniCtx.imageSmoothingEnabled = false;
    miniCtx.fillStyle = '#0a0a0a'; miniCtx.fillRect(0, 0, mini.width, mini.height);
    miniCtx.drawImage(mapCanvas, cx - span / 2, cz - span / 2, span, span, 0, 0, mini.width, mini.height);
    miniCtx.fillStyle = '#6edce4';
    park.scans.forEach(function (scan) {
      var px = mini.width / 2 + (scan.at[0] - car.x) / park.mpp * k;
      var pz = mini.height / 2 + (scan.at[1] - car.z) / park.mpp * k;
      if (px > 1 && pz > 1 && px < mini.width - 2 && pz < mini.height - 2) miniCtx.fillRect(Math.round(px)-1, Math.round(pz)-1, 3, 3);
    });
    miniCtx.fillStyle = '#f4f1e8';
    game.bottles.forEach(function (b) {
      var bx = mini.width / 2 + (b.x - car.x) / park.mpp * k, bz = mini.height / 2 + (b.z - car.z) / park.mpp * k;
      bx = Math.max(1, Math.min(mini.width - 2, bx)); bz = Math.max(1, Math.min(mini.height - 2, bz));
      miniCtx.fillRect(Math.round(bx) - 1, Math.round(bz) - 1, 2, 2);
    });
    if (game.mode === 'walk') {
      var dock = ParkOuting.dock, tip = ParkOuting.local(dock, 0, -dock.length);
      miniCtx.strokeStyle = '#cfb185';
      miniCtx.beginPath();
      miniCtx.moveTo(mini.width / 2 + (dock.x - car.x) / park.mpp * k, mini.height / 2 + (dock.z - car.z) / park.mpp * k);
      miniCtx.lineTo(mini.width / 2 + (tip.x - car.x) / park.mpp * k, mini.height / 2 + (tip.z - car.z) / park.mpp * k);
      miniCtx.stroke();
      outing.destinations().forEach(function (target) {
        var x = Math.round(mini.width / 2 + (target.x - car.x) / park.mpp * k);
        var z = Math.round(mini.height / 2 + (target.z - car.z) / park.mpp * k);
        if (target.venue) {
          if (x<2 || z<2 || x>=mini.width-2 || z>=mini.height-2) return;
          miniCtx.fillStyle=target.color;
          miniCtx.fillRect(x,z,2,2);
          return;
        }
        miniCtx.fillStyle = '#162518';
        miniCtx.fillRect(x - 2, z - 2, 5, 5);
        miniCtx.fillStyle = target.color;
        miniCtx.fillRect(x - 1, z - 1, 3, 3);
      });
      if (outing.state.vehicle === outing.state.raceCart) {
        miniCtx.beginPath();
        ParkChallenges.lane.forEach(function ([x,z], i) {
          var mx = mini.width / 2 + (x-car.x) / park.mpp * k;
          var mz = mini.height / 2 + (z-car.z) / park.mpp * k;
          if (i) miniCtx.lineTo(mx,mz);
          else miniCtx.moveTo(mx,mz);
        });
        miniCtx.strokeStyle = '#66efa9';
        miniCtx.lineWidth = 2;
        miniCtx.stroke();
        miniCtx.lineWidth = 1;
      }
    }
    var mx = mini.width / 2, my = mini.height / 2, sx = Math.sin(car.heading), sz = -Math.cos(car.heading);
    if (game.mode === 'walk') {
      var goal = outingTarget();
      if (goal) {
        var dx = (goal.x-car.x)*k/park.mpp, dz = (goal.z-car.z)*k/park.mpp;
        var scale = Math.min(1, (mx-5)/Math.max(1,Math.abs(dx),Math.abs(dz)));
        var tx = Math.round(mx+dx*scale), tz = Math.round(my+dz*scale);
        miniCtx.fillStyle='#2c2114';miniCtx.fillRect(tx-3,tz-3,7,7);
        miniCtx.strokeStyle='#ffdc86';miniCtx.strokeRect(tx-2.5,tz-2.5,5,5);
      }
    }
    miniCtx.fillStyle = '#e4342a';
    miniCtx.fillRect(Math.round(mx) - 1, Math.round(my) - 1, 3, 3);
    miniCtx.fillRect(Math.round(mx + sx * 4), Math.round(my + sz * 4), 1, 1);
    miniCtx.fillRect(Math.round(mx + sx * 3), Math.round(my + sz * 3), 1, 1);
  }

  // ------------------------------------------------------------- control ---

  var KEYMAP = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ShiftLeft: 'turbo', ShiftRight: 'turbo' };
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (photoUI.album.open) return;
    var field = e.target.matches?.('input, select, textarea') || e.target.isContentEditable;
    if (e.code === 'Escape' && !e.repeat) {
      e.preventDefault();
      if (photoUI.camera.open) photoUI.close();
      else if (inPark()) showMenu();
      else if (menuView !== 'home') setMenuView('home',true);
      else if (pausedMode) resumeGame();
      else if (game.mode === 'over') showMenu();
      return;
    }
    if (field) {
      if (!inPark() && e.code === 'Tab') keepMenuFocus(e);
      return;
    }
    if (!e.repeat && /^Key[A-Z]$/.test(e.code)) {
      if (performance.now() - cheatAt > 3000) cheatBuffer = '';
      cheatAt = performance.now(); cheatBuffer = (cheatBuffer + e.code.slice(3)).slice(-5);
      if (cheatBuffer === 'IDDQD') { cheatBuffer = ''; toggleDoom(); e.preventDefault(); return; }
    }
    if (!inPark()) {
      if (e.code === 'Tab') keepMenuFocus(e);
      if (e.code === 'KeyH' && !e.repeat) {
        e.preventDefault();
        setMenuView(menuView === 'settings' ? 'home' : 'settings',true);
      }
      if ((e.code === 'Enter' || e.code === 'Space') && menuView === 'home' &&
        !e.repeat && !e.target.closest?.('button, a')) {
        e.preventDefault();
        if (pausedMode) resumeGame();
        else startGame(game.mode === 'over' ? 'play' : 'walk');
      }
      return;
    }
    if (game.mode === 'walk' && e.code === 'KeyF') {
      e.preventDefault();
      if (!e.repeat) photoUI.toggle();
      return;
    }
    var k = KEYMAP[e.code];
    if (k) { keys[k] = true; e.preventDefault(); }
    if (game.mode==='survival') {
      if (e.code==='Space' && !e.target.closest('button')) {
        e.preventDefault();
        if (!e.repeat) combatTrigger('space',true);
      }
      if (combatActive() && !e.repeat) {
        if (/^(Digit|Numpad)[1-3]$/.test(e.code)) selectCombatWeapon(ParkSurvival.slots[Number(e.code.slice(-1))-1]);
        if (e.code==='KeyR') survival.reload();
        if (e.code==='KeyF') toggleCombatPrecision();
        if (e.code==='Enter' && !e.target.closest('button')) {
          if (survival.nextWave()) e.preventDefault();
        }
      }
      if (e.code==='KeyQ') keys.lookLeft=true;
      if (e.code==='KeyE') keys.lookRight=true;
      return;
    }
    if (photoUI.camera.open) {
      if (e.code === 'KeyE') {
        e.preventDefault();
        if (!e.repeat) photoUI.shutter();
      }
      return;
    }
    if (e.code === 'KeyV') cam.top = !cam.top;
    if (e.code === 'KeyH') togglePanel();
    if (e.code === 'KeyE' && game.mode === 'walk') {
      e.preventDefault();
      if (!e.repeat) outing.act();
    }
  });
  document.addEventListener('keyup', function (e) {
    var k = KEYMAP[e.code];
    if (k) keys[k] = false;
    if (e.code==='Space') combatTrigger('space',false);
    if (e.code==='KeyQ') keys.lookLeft=false;
    if (e.code==='KeyE') keys.lookRight=false;
  });
  window.addEventListener('blur', clearKeys);

  document.querySelectorAll('#pad button').forEach(function (b) {
    var k = b.dataset.k;
    function on(e) { e.preventDefault(); if (k === 'view') { cam.top = !cam.top; return; } keys[k] = true; b.classList.add('on'); try { b.setPointerCapture(e.pointerId); } catch (err) { /* ok */ } }
    function off() { if (k !== 'view') { keys[k] = false; b.classList.remove('on'); } }
    b.addEventListener('pointerdown', on);
    b.addEventListener('pointerup', off);
    b.addEventListener('pointercancel', off);
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  });

  function combatLookGain() {
    return state.aimSensitivity/100*(combatPrecision() ? .57 : 1);
  }

  function turnCombat(dx,dy,touch) {
    var gain=combatLookGain();
    cam.yaw+=dx*(touch?.0064:.0043)*gain;
    combat.pitch=Math.max(-.91,Math.min(.84,combat.pitch-dy*(touch?.0055:.0039)*gain));
    combat.x=combat.y=0;
    combat.inside=false;
  }

  function turnAtEdge(dt) {
    if (!combat.inside || combat.locked || combat.drag) return;
    var edge=Math.max(0,(Math.abs(combat.x)-.80)/.18);
    cam.yaw+=Math.sign(combat.x)*edge*edge*2.7*combatLookGain()*dt;
  }

  function pointCombat(e) {
    var rect=stage.getBoundingClientRect();
    combat.x=Math.max(-.98,Math.min(.98,2*(e.clientX-rect.left)/rect.width-1));
    combat.y=Math.max(-.96,Math.min(.96,1-2*(e.clientY-rect.top)/rect.height));
    combat.inside=true;
  }

  function isMouseActivation(event) {
    return event?.isTrusted && (event.pointerType==='mouse' ||
      (!event.pointerType && matchMedia('(pointer:fine)').matches));
  }

  function captureCombatMouse(explicit) {
    if (!combatActive() || !combat.canCapture || combat.lockRequest || document.pointerLockElement===stage) return;
    if (combat.lockDenied && !explicit) return;
    var request=combat.lockRequest={};
    stage.focus({preventScroll:true});
    function failed() { if (combat.lockRequest===request) combatCaptureUnavailable(); }
    try { stage.requestPointerLock()?.catch(failed); } catch (error) { failed(); }
  }

  function combatCaptureUnavailable() {
    if (!combat.lockRequest) return;
    combat.lockRequest=null;
    combat.lockDenied=true;
  }
  document.addEventListener('pointerlockerror',combatCaptureUnavailable);

  document.addEventListener('pointerlockchange',function () {
    var wasLocked=combat.locked;
    var requested=combat.lockRequest;
    combat.lockRequest=null;
    combat.locked=document.pointerLockElement===stage;
    if (!wasLocked && !combat.locked) return;
    clearKeys();
    combat.x=combat.y=0;
    if (combat.locked) {
      if (!combatActive() || !requested) { combat.locked=false;document.exitPointerLock(); }
      else combat.lockDenied=false;
    } else if (wasLocked && combatActive()) showMenu();
  });
  document.addEventListener('mousemove',function (e) {
    if (combatActive() && combat.locked) turnCombat(e.movementX,e.movementY);
  });
  stage.addEventListener('mousedown',function (e) {
    if (!combatActive() || !combat.locked) return;
    if (e.button===0) combatTrigger('mouse',true);
    if (e.button===2) combat.rightAim=true;
    e.preventDefault();
  });
  window.addEventListener('mouseup',function (e) {
    if (e.button===0) combatTrigger('mouse',false);
    if (e.button===2) combat.rightAim=false;
  });

  function combatPointerDown(e) {
    if (!combatActive()) return;
    if (combat.locked && e.pointerType==='mouse') return;
    if (e.pointerType==='mouse' && e.button===0) {
      e.preventDefault();
      stage.focus({preventScroll:true});
      if (!combat.locked) pointCombat(e);
      combatTrigger('mouse',true);
    } else if (!combat.locked && !combat.drag && (e.pointerType!=='mouse' || e.button===2)) {
      e.preventDefault();
      combat.drag={id:e.pointerId,x:e.clientX,y:e.clientY};
      combat.x=combat.y=0;
      combat.inside=false;
      try { stage.setPointerCapture(e.pointerId); } catch (error) { /* The pointer may have ended. */ }
    }
  }

  function combatPointerMove(e) {
    if (!combatActive() || combat.locked) return;
    var look=combat.drag;
    if (look?.id===e.pointerId) {
      turnCombat(e.clientX-look.x,e.clientY-look.y,e.pointerType!=='mouse');
      look.x=e.clientX;look.y=e.clientY;
    } else if (!look && e.pointerType==='mouse') pointCombat(e);
  }

  function releaseCombatPointer(e) {
    if (combat.drag?.id===e.pointerId) combat.drag=null;
    if (e.pointerType==='mouse' && (e.button===0 || e.type==='pointercancel')) {
      combatTrigger('mouse',false);
      if (e.type==='pointercancel') { combat.queued=null;survival.cancelAttack(); }
    }
  }

  window.addEventListener('pointerup',function (e) {
    if (game.mode==='survival') releaseCombatPointer(e);
  });
  stage.addEventListener('lostpointercapture',function (e) {
    if (combat.drag?.id===e.pointerId) combat.drag=null;
  });
  stage.addEventListener('pointerleave',function (e) {
    if (!combatActive() || combat.locked || e.pointerType!=='mouse' || combat.drag) return;
    combat.inside=false;
    combat.x=combat.y=0;
  });
  stage.addEventListener('contextmenu',function (e) {
    if (game.mode==='survival') e.preventDefault();
  });

  // Drag to look around the stroller, wheel or pinch to zoom.
  var drag = null, pointers = new Map(), pinch0 = 0, dist0 = 0;
  stage.addEventListener('pointerdown', function (e) {
    if (game.mode==='survival') { combatPointerDown(e);return; }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { stage.setPointerCapture(e.pointerId); } catch (err) { /* ok */ }
    if (pointers.size === 2) {
      var p = Array.from(pointers.values());
      pinch0 = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
      dist0 = photoUI.camera.open ? photoUI.camera.zoom : cam.dist;
      drag = null;
      return;
    }
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    stage.classList.add('drag');
  });
  stage.addEventListener('pointermove', function (e) {
    if (game.mode==='survival') { combatPointerMove(e);return; }
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2 && pinch0) {
      var p = Array.from(pointers.values());
      var pinch = Math.max(1,Math.hypot(p[0].x - p[1].x,p[0].y - p[1].y));
      if (photoUI.camera.open) photoUI.zoom(dist0 * pinch / pinch0);
      else cam.dist = clampDist(dist0 * pinch0 / pinch);
      return;
    }
    if (!drag || drag.id !== e.pointerId) return;
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (photoUI.camera.open) photoUI.drag(dx,dy);
    else {
      cam.orbit -= dx * .008;
      cam.pitch = Math.max(.03,Math.min(1.4,cam.pitch + dy*.006));
    }
    drag.x = e.clientX; drag.y = e.clientY;
  });
  function release(e) {
    if (game.mode==='survival') { releaseCombatPointer(e);return; }
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch0 = 0;
    if (drag && drag.id === e.pointerId) { drag = null; stage.classList.remove('drag'); }
  }
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', release);
  stage.addEventListener('wheel',function (e) {
    e.preventDefault();
    if (game.mode==='survival') {
      if (!combatActive() || !e.deltaY) return;
      var now=performance.now();
      if (now-combat.wheelAt<115) return;
      var delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?stage.clientHeight:1);
      if (Math.sign(delta)!==Math.sign(combat.wheelDelta)) combat.wheelDelta=0;
      combat.wheelDelta+=delta;
      if (Math.abs(combat.wheelDelta)<32) return;
      var slots=ParkSurvival.slots,index=slots.indexOf(survival.state.weapon);
      selectCombatWeapon(slots[(index+Math.sign(combat.wheelDelta)+slots.length)%slots.length]);
      combat.wheelAt=now;combat.wheelDelta=0;
      return;
    }
    var scale = Math.exp(e.deltaY * .0015);
    if (photoUI.camera.open) photoUI.zoom(photoUI.camera.zoom / scale);
    else cam.dist = clampDist(cam.dist * scale);
  },{passive:false});
  function clampDist(d) { return Math.max(1.8, Math.min(60, d)); }
  new ResizeObserver(place).observe(stage);

  // ------------------------------------------------------------------ UI ---

  function syncUI() {
    $('pix').value = state.pix; $('pixV').textContent = state.pix;
    $('speedMul').value = state.speedMul; $('speedMulV').textContent = '×' + Number(state.speedMul).toFixed(1);
    $('aimSensitivity').value=state.aimSensitivity; $('aimSensitivityV').textContent=state.aimSensitivity+'%';
    $('palette').value = state.palette;
    $('dither').checked = state.dither;
    $('natural').checked = state.natural;
    $('adaptive').checked = state.adaptive;
    $('night').checked = state.night;
    $('grainOn').checked = state.grain;
    $('miniOn').checked = state.mini;
    $('sound').checked = state.sound;
    $('masterVolume').value=state.masterVolume;
    $('masterVolumeV').textContent=state.masterVolume+'%';
    $('environmentVolume').value=state.environmentVolume;
    $('environmentVolumeV').textContent=state.environmentVolume+'%';
    $('grain').classList.toggle('off', !state.grain);
    $('mini').classList.toggle('off', !state.mini);
  }
  function bind(id, key, read) {
    $(id).addEventListener('input', function (e) {
      state[key] = read(e.target);
      if (key === 'pix' || key === 'natural' || key === 'adaptive') { resolution.reset(); place(); }
      if (key === 'sound' || key === 'masterVolume' || key === 'environmentVolume') audio();
      if (key === 'sound' && state.sound && e.isTrusted) parkAudio.unlock().then(audio);
      syncDoomMusic();
      syncUI(); save();
      if (inPark() && key!=='masterVolume' && key!=='environmentVolume') e.target.blur();
    });
  }
  bind('pix', 'pix', function (t) { return Number(t.value); });
  bind('speedMul', 'speedMul', function (t) { return Number(t.value); });
  bind('aimSensitivity','aimSensitivity',function(t){return Number(t.value);});
  bind('palette', 'palette', function (t) { return t.value; });
  bind('dither', 'dither', function (t) { return t.checked; });
  bind('natural', 'natural', function (t) { return t.checked; });
  bind('adaptive', 'adaptive', function (t) { return t.checked; });
  bind('night', 'night', function (t) { return t.checked; });
  bind('grainOn', 'grain', function (t) { return t.checked; });
  bind('miniOn', 'mini', function (t) { return t.checked; });
  bind('sound', 'sound', function (t) { return t.checked; });
  bind('masterVolume','masterVolume',function(t){return Number(t.value);});
  bind('environmentVolume','environmentVolume',function(t){return Number(t.value);});
  $('toggle').addEventListener('click', togglePanel);
  $('menu').addEventListener('click',showMenu);
  $('walk').addEventListener('click',function (event) {
    if (pausedMode) resumeGame(event);
    else startGame('walk');
  });
  $('newGame').addEventListener('click',function () { setStartOptions($('menuStarts').hidden); });
  $('newWalk').addEventListener('click',function () { startGame('walk'); });
  $('outingAction').addEventListener('click', function () { if (game.mode === 'walk') outing.act(); });
  $('outingDockReturn').addEventListener('click',function () {
    if (game.mode === 'walk' && outing.state.mode === 'sail' && outing.state.angling.phase === 'idle') outing.leaveActivity();
  });
  $('outingRoute').addEventListener('click', function (e) {
    e.currentTarget.blur();
    if (game.mode !== 'walk') return;
    if (outing.deliveryStep()) outing.cancelDelivery();
    else if (outing.startRoute()) $('outingPlaces').value = '';
  });
  $('outingChallengeControl').addEventListener('click',function (e) {
    e.currentTarget.blur();
    if (game.mode === 'walk') outing.challengeAction();
  });
  $('outingPlaces').addEventListener('change', function (e) { e.target.blur(); });
  $('play').addEventListener('click', function (e) { e.target.blur(); startGame('play'); });
  $('free').addEventListener('click', function (e) { e.target.blur(); startGame('free'); });
  function setPanelCollapsed(collapsed) {
    $('panel').classList.toggle('hidden',collapsed);
    $('toggle').textContent = collapsed ? '+' : '−';
    $('toggle').setAttribute('aria-expanded',String(!collapsed));
  }

  function togglePanel() { setPanelCollapsed(!$('panel').classList.contains('hidden')); }

  var menuView = 'home', panelWasCollapsed = false;
  var menuPages = {home:'menuHome',settings:'menuSettings',controls:'menuControls'};
  var menuTabs = Array.from(document.querySelectorAll('#card [data-menu-view]'));
  menuTabs.forEach(function (button) {
    button.addEventListener('click',function () { setMenuView(button.dataset.menuView); });
  });
  document.querySelectorAll('#card [data-start-tour]').forEach(function (button) {
    button.addEventListener('click',function () {
      var id = button.dataset.startTour, stop = walkTour(id);
      if (!stop || !outing) return;
      startGame('walk');
      positionWalkTour(stop,id);
    });
  });

  function setMenuView(view,focusTab) {
    var panel = $('panel'), slot = $('settingsSlot');
    if (view === 'settings' && panel.parentElement !== slot) {
      panelWasCollapsed = panel.classList.contains('hidden');
      slot.append(panel);
      setPanelCollapsed(false);
    } else if (view !== 'settings' && panel.parentElement === slot) {
      $('panelHome').append(panel);
      setPanelCollapsed(panelWasCollapsed);
    }
    menuView = view;
    Object.keys(menuPages).forEach(function (key) { $(menuPages[key]).hidden = key !== view; });
    menuTabs.forEach(function (tab) {
      var current = tab.dataset.menuView === view;
      tab.setAttribute('aria-pressed',String(current));
      if (current && focusTab) tab.focus({preventScroll:true});
    });
    $('overlay').scrollTop = 0;
  }

  function setStartOptions(expanded) {
    $('newGame').setAttribute('aria-expanded',String(expanded));
    $('menuStarts').hidden = !expanded;
  }

  function setMenuOpen(open) {
    setMenuView('home');
    if (open) {
      $('newGame').hidden = !pausedMode;
      $('newWalk').hidden = !pausedMode;
      $('menuQuickStart').hidden = game.mode === 'over';
      setStartOptions(!pausedMode);
    }
    $('overlay').classList.toggle('off',!open);
    document.body.classList.toggle('menu-open',open);
    $('gameUI').inert = open;
    stage.inert = open;
    if (open) {
      combat.lockRequest=null;
      if (document.pointerLockElement===stage) document.exitPointerLock();
    }
    drag = null;
    pointers.clear();
    pinch0 = 0;
    stage.classList.remove('drag');
    var target = open ? $(game.mode === 'over' ? 'play' : 'walk') : stage;
    (target.disabled ? menuTabs[0] : target).focus({preventScroll:true});
  }

  function keepMenuFocus(event) {
    var controls = Array.from($('card').querySelectorAll('button:not([disabled]), input, select, a[href]'))
      .filter(function (element) { return element.getClientRects().length; });
    var first = controls[0], last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first || !event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  }

  function showMenu() {
    photoUI.close();
    worldUI.hide();
    if (inPark()) pausedMode = game.mode;
    game.mode = 'menu';
    audio();
    syncDoomMusic();
    clearKeys();
    outingUI(false);
    $('card').dataset.state = pausedMode ? 'paused' : 'home';
    $('title').textContent = pausedMode ? 'Пауза' : 'Солнечный остров';
    var activity = outing && outing.state;
    var description = pausedMode === 'walk' ? (activity.chase.active ? 'Догонялки с охранником' :
      activity.mode === 'sail' ? activity.vehicle.name : outingLabels[activity.mode]) :
      pausedMode === 'play' ? 'Молоко для малыша' : pausedMode === 'free' ? 'Свободный заезд' : pausedMode==='survival' ? 'Ночь заражённых' : '';
    $('body').hidden = !description;
    $('body').textContent = description;
    var best = readBest();
    var stats = pausedMode === 'walk' ? activity.money + ' ₽ · улов ' + activity.caught :
      pausedMode === 'play' ? Math.ceil(game.milk) + ' с молока · бутылочек ' + game.found :
      pausedMode==='survival' ? survival.state.score+' очк. · волна '+survival.state.wave :
      !pausedMode && best.found ? 'Рекорд заезда · ' + best.found + ' бут.' : '';
    $('stats').hidden = !stats;
    $('stats').textContent = stats;
    $('walk').textContent = pausedMode === 'walk' ? 'Продолжить прогулку' : pausedMode==='survival' ? 'Продолжить выживание' :
      pausedMode ? 'Продолжить заезд' : 'Гулять пешком';
    $('play').textContent = 'Молоко для малыша';
    setMenuOpen(true);
  }
  syncUI();
  if (matchMedia('(max-width: 640px)').matches) setPanelCollapsed(true);

  // ---------------------------------------------------------------- load ---

  function texture(unit, internal, format, w, h, data, img) {
    var t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    if (img) gl.texImage2D(gl.TEXTURE_2D, 0, internal, format, gl.UNSIGNED_BYTE, img);
    else gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  async function loadCapturedScan(scan, signal) {
    var response = await fetch(scan.src, {signal:signal});
    if (!response.ok) throw new Error(scan.src + ' ' + response.status);
    var bytes = await SPZ.gunzip(await response.arrayBuffer());
    if (signal.aborted) throw new DOMException('Aborted','AbortError');
    var points = SPZ.parse(bytes, !!F);
    var c = Math.cos(scan.yaw), s = Math.sin(scan.yaw);
    var minX = Infinity, maxX = -Infinity;
    for (var j = 0; j < points.n; j++) {
      var x = points.pos[3*j] - scan.center[0], z = points.pos[3*j+2] - scan.center[1];
      points.pos[3*j] = scan.at[0] + c*x - s*z;
      points.pos[3*j+1] -= scan.ground;
      points.pos[3*j+2] = scan.at[1] + s*x + c*z;
      var extent = 3 * points.size[j];
      minX = Math.min(minX, points.pos[3*j] - extent);
      maxX = Math.max(maxX, points.pos[3*j] + extent);
    }
    var splats = F ? ParkGaussians.upload(gl, points, c, s) : null;
    // In point mode, alpha bytes are reserved for the park's emissive lights.
    for (var i = 3; i < points.col.length; i += 4) points.col[i] = 255;
    var gpu = cloudVAO(points.pos, points.col, points.size);
    window.__stats.scans.find(function (s) { return s.id === scan.id; }).points = gpu.n;
    return { id:scan.id, at:scan.at, n:gpu.n, gpu:gpu, splats:splats, minX:minX, maxX:maxX };
  }

  function releaseCapturedScan(scan) {
    releaseCloud(scan.gpu);
    if (scan.splats) ParkGaussians.release(gl,scan.splats);
  }

  async function boot() {
    statusEl.textContent = 'Загрузка парка…';
    var res = await Promise.all([
      fetch('park/park.json?v=20261020-approach2').then(function (r) { if (!r.ok) throw new Error('park.json ' + r.status); return r.json(); }),
      loadImage('park/ground.png?v=20261020-approach2'),
      loadImage('park/albedo.webp').catch(function () { return loadImage('park/albedo.jpg'); }),
      fetch('park/scans.json').then(function (r) { if (!r.ok) throw new Error('scans.json ' + r.status); return r.json(); }),
      fetch('park/stream-manifest.json?v=20261130-controls').then(function(r) {if(!r.ok) throw new Error('stream manifest '+r.status);return r.json();}),
      loadImage('park/recorded-asphalt.webp').catch(function () { return null; }),
    ]);
    park = res[0];
    var meshEntries=ParkMeshes.entries(park);
    var meshContacts=meshEntries.filter(function(e){
      return ['khutorokAnnex','khutorokTealHut','khutorokVineShed','gardenKiosk','gardenPavilion','khutorok','building','bikeCafe','tutCoffee','ticketOffice','upsideDownHouse','policePost','shoreTicket','veranda','verandaGazebo','transylvania','bumper','carousel','coaster','carCarousel','toyCarousel','weddingCarousel','kiddieCarousel','serviceKiosk','alleyCafe','arcade','rideBooth','administration','planetarium','shoreRoof'].includes(e.kind);
    }).map(function(e){
      var b=bbox(ParkMeshes.modelFootprint(e));
      return [(b[0]+b[2])/2,(b[1]+b[3])/2,Math.max(1,(b[2]-b[0])/2),Math.max(1,(b[3]-b[1])/2)];
    });
    park.scans = res[3].scans;
    // Replace the former guessed fountain and clear generated vegetation at
    // the supplied real scan locations before creating geometry or collisions.
    park.landmarks = park.landmarks.filter(function (lm) { return lm.kind !== 'fountain'; });
    park.labels = park.labels.filter(function (label) { return label[0] !== 'Фонтан'; });
    park.scans.forEach(function (scan) { park.labels.unshift([scan.name, scan.at, 16]); });
    var tutCoffeeEntry=meshEntries.find(function(e){return e.kind==='tutCoffee';});
    park.labels.unshift(['Тут кофе',[tutCoffeeEntry.cx,tutCoffeeEntry.cz],22]);
    var verandaEntry=meshEntries.find(function(e){return e.kind==='veranda';});
    park.labels.unshift(['Веранда',[verandaEntry.cx,verandaEntry.cz],22]);
    var ticketOfficeEntry=meshEntries.find(function(e){return e.kind==='ticketOffice';});
    park.labels.unshift(['Касса',[ticketOfficeEntry.cx,ticketOfficeEntry.cz],18]);
    var transylvaniaEntry=meshEntries.find(function(e){return e.kind==='transylvania';});
    park.labels.unshift(['Hotel Transylvania',[transylvaniaEntry.cx,transylvaniaEntry.cz],18]);
    var upsideDownEntry=meshEntries.find(function(e){return e.kind==='upsideDownHouse';});
    park.labels.unshift(['Дом вверх дном',[upsideDownEntry.cx,upsideDownEntry.cz],18]);
    ['policePost','shoreTicket'].forEach(function(kind){var e=meshEntries.find(function(e){return e.kind===kind;});park.labels.unshift([kind==='policePost'?'Полиция':'Касса',[e.cx,e.cz],16]);});
    var khutorokEntry=meshEntries.find(function(e){return e.kind==='khutorok';});
    if(khutorokEntry)park.labels.unshift(['Хуторок',[khutorokEntry.cx,khutorokEntry.cz],22]);
    var yeseninEntry=meshEntries.find(function(e){return e.kind==='yesenin';});
    if(yeseninEntry)park.labels.unshift(['Сергей Есенин',[yeseninEntry.cx,yeseninEntry.cz],20]);
    var oakSites = park.landmarks.filter(function (lm) { return lm.kind === 'oak'; });
    park.trees = park.trees.filter(function (tree) {
      return !park.scans.some(function (scan) { return Math.hypot(tree[0] - scan.at[0], tree[1] - scan.at[1]) < 9; }) &&
             !oakSites.some(function (oak) { return Math.hypot(tree[0] - oak.at[0], tree[1] - oak.at[1]) < 7.5; }) &&
             !ParkMeshes.verandaClearsTree(tree[0],tree[1])&&!ParkMeshes.centralClearsTree(tree[0],tree[1]);
    }).concat(ParkMeshes.centralTrees);
    var carousel = meshEntries.find(function (entry) { return entry.kind === 'weddingCarousel'; });
    carousel.part = 'base';
    var stageFootprint=meshEntries.find(function(e){return e.kind==='plazaStage';}).pts;
    park.props = park.props.filter(function (prop) {
      return !inside(stageFootprint,prop[1],prop[2]) &&
             !park.scans.some(function (scan) { return inside(scan.footprint, prop[1], prop[2]); });
    });
    var cv = document.createElement('canvas'); cv.width = park.w; cv.height = park.h;
    var cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(res[1], 0, 0);
    var rgba = cx.getImageData(0, 0, park.w, park.h).data;
    cats = new Uint8Array(park.w * park.h);
    for (var i = 0; i < cats.length; i++) cats[i] = rgba[i * 4];
    ParkUpsideDownHouse.applyGround(cats,park,upsideDownEntry);
    ParkHouseSurroundings.applyGround(cats,park,meshEntries);
    ParkVeranda.applyGround(cats,park,meshEntries);
    ParkCentralAlley.applyGround(cats,park,meshEntries);
    ParkAvenueJunction.applyGround(cats,park);
    ParkSafariAvenue.applyGround(cats,park);
    ParkAvenuePicnic.applyGround(cats,park);
    ParkKhutorok.applyGround(cats,park);
    ParkYeseninGarden.applyGround(cats,park);
    ParkGardenJunction.applyGround(cats,park);
    ParkKhutorokLane.applyGround(cats,park);
    ParkAvenueTrain.applyGround(cats,park);
    ParkMeshes.applyBridgeGround(cats,park);
    ParkMeshes.suspension.applyGround(cats,park);
    ParkZoo.applyGround(cats,park);
    for(var z=-440;z<=-400;z+=park.mpp)for(var x=-22;x<=43;x+=park.mpp){
      var zone=ParkMeshes.landingZone(x,z);
      if(!zone)continue;
      var ix=Math.floor((x-park.x0)/park.mpp),iz=Math.floor((z-park.z0)/park.mpp);
      if(ix<0||iz<0||ix>=park.w||iz>=park.h)continue;
      var index=iz*park.w+ix;
      if(!SOLID[cats[index]&31])cats[index]=(zone==='bed'?FENCE:ROAD)|IN_PARK;
    }
    [plazaAsphaltFootprint,plazaApproachAsphaltFootprint].forEach(function(footprint){
      var plazaBox=bbox(footprint);
      for (var z=plazaBox[1]; z<=plazaBox[3]; z+=park.mpp) for (var x=plazaBox[0]; x<=plazaBox[2]; x+=park.mpp) {
        if (!inside(footprint,x,z)) continue;
        var ix=Math.floor((x-park.x0)/park.mpp), iz=Math.floor((z-park.z0)/park.mpp);
        if (ix<0 || iz<0 || ix>=park.w || iz>=park.h) continue;
        var index=iz*park.w+ix;
        if (!SOLID[cats[index]&31]) cats[index]=ROAD|IN_PARK;
      }
    });
    var stageBox=bbox(stageFootprint);
    for (var z=stageBox[1]; z<=stageBox[3]; z+=park.mpp) for (var x=stageBox[0]; x<=stageBox[2]; x+=park.mpp) {
      if (!inside(stageFootprint,x,z)) continue;
      var ix=Math.floor((x-park.x0)/park.mpp), iz=Math.floor((z-park.z0)/park.mpp);
      if (ix>=0 && iz>=0 && ix<park.w && iz<park.h) cats[iz*park.w+ix]=BUILDING|IN_PARK;
    }
    ParkScannedLandmarks.applySiteGround(cats,park);
    ParkRinkSite.applyGround(cats,park,park.buildings[2].pts);
    ParkVenues.clearRetiredGround(cats,park,inside);
    ParkAdministration.applyGround(cats,park);
    ParkShoreRoof.applyGround(cats,park);
    ParkEastCourts.applyGround(cats,park);
    ParkPlanetarium.applyGround(cats,park,meshEntries.find(function (e) { return e.kind==='planetarium'; }));
    var pavement = ParkIsland.pavementMap(cats,park);
    groundTex = texture(0, gl.R8, gl.RED, park.w, park.h, pavement.pixels);
    pavementDistanceTex = texture(5, gl.R8, gl.RED, pavement.w, pavement.h, pavement.data);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.useProgram(G.prog);
    gl.uniform1i(G.uWaterMirror, 8);
    gl.uniform1i(G.uPavementDistance,5);
    gl.uniform4f(G.uPavementFrame,pavement.x0,pavement.z0,pavement.w*park.mpp,pavement.h*park.mpp);
    var contacts = ParkAtmosphere.contactMap(ParkIsland.forestContactFootprints());
    forestContactTex = texture(6, gl.R8, gl.RED, contacts.width, contacts.height, contacts.data);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.uniform1i(G.uForestContacts,6);
    gl.uniform4f(G.uForestContactFrame,contacts.x0,contacts.z0,contacts.width*contacts.mpp,contacts.height*contacts.mpp);
    meshes=new ParkStreaming.Stream(meshEntries.concat(ParkMeshes.facadeEntries(park,res[4].buildingFinishes),ParkMeshes.forestEntries(park.trees),ParkMeshes.bridgeEntries(park),
      ParkZoo.entries(),ParkIsland.entries(park,cats)),uploadMesh,releaseMesh,6);
    // Fountain collision cells must not obscure the pavement around the scan.
    park.scans.forEach(function (scan) {
      var box = bbox(scan.footprint);
      for (var z = box[1]; z <= box[3]; z += park.mpp) for (var x = box[0]; x <= box[2]; x += park.mpp) {
        if (!inside(scan.footprint, x, z)) continue;
        var ix = Math.floor((x - park.x0) / park.mpp), iz = Math.floor((z - park.z0) / park.mpp);
        if (ix >= 0 && iz >= 0 && ix < park.w && iz < park.h) cats[iz * park.w + ix] = FENCE | IN_PARK;
      }
    });
    ParkAvenuePicnic.applyObstacles(cats,park);
    ParkKhutorok.applyObstacles(cats,park);
    ParkYeseninGarden.applyObstacles(cats,park);
    ParkGardenJunction.applyObstacles(cats,park);
    ParkKhutorokLane.applyObstacles(cats,park);
    // These narrow obstacles block movement without replacing the surface below them.
    ParkScannedLandmarks.applyGround(cats,park);
    albedoTex = texture(1, gl.RGB8, gl.RGB, 0, 0, null, res[2]);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
    asphaltDetailTex = texture(3, gl.RGB8, gl.RGB, 1, 1, new Uint8Array([128,128,128]), res[5]);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
    var soil=ParkAtmosphere.earthDetail();
    earthDetailTex=texture(4,gl.RG8,gl.RG,soil.width,soil.height,soil.data);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
    var shade=ParkAtmosphere.sceneShadeMap(park,park.trees.concat(oakSites.map(function(o){return [o.at[0],o.at[1],22,9];})),
      ParkMeshes.shadowCasters(park,meshEntries),meshContacts);
    shadowTex=texture(2,gl.RGB8,gl.RGB,shade.width,shade.height,shade.data);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, shadowTex);
    var leaves=ParkAtmosphere.foliageMask();
    foliageTex=texture(7,gl.RG8,gl.RG,leaves.width,leaves.height,leaves.data);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
    ticketAtlasTex=texture(9,gl.RGBA8,gl.RGBA,0,0,null,ParkTicketOffice.atlas());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
    rideAtlasTex=texture(10,gl.RGBA8,gl.RGBA,0,0,null,ParkTransylvania.atlas());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
    shoreAtlasTex=texture(11,gl.RGBA8,gl.RGBA,0,0,null,ParkHouseSurroundings.atlas());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
    verandaAtlasTex=texture(12,gl.RGBA8,gl.RGBA,0,0,null,ParkVeranda.atlas());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
    planetariumAtlasTex=texture(13,gl.RGBA8,gl.RGBA,0,0,null,ParkPlanetarium.atlas());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
    gl.useProgram(G.prog);
    gl.uniform1i(G.uGround,0);gl.uniform1i(G.uAlbedo,1);gl.uniform1i(G.uShadow,2);
    gl.uniform1i(G.uAsphaltDetail,3);gl.uniform1i(G.uEarthDetail,4);
    gl.uniform1i(G.uPavementDistance,5);gl.uniform1i(G.uForestContacts,6);gl.uniform1i(G.uWaterMirror,8);
    gl.uniform1i(G.uSunShadow,15);
    gl.uniform2f(G.uGroundSize,park.w,park.h);
    gl.useProgram(P.prog);
    gl.uniform1i(P.uFoliage,7);
    gl.useProgram(M.prog);
    gl.uniform1i(M.uTicketAtlas,9);gl.uniform1i(M.uRideAtlas,10);
    gl.uniform1i(M.uShoreAtlas,11);gl.uniform1i(M.uVerandaAtlas,12);
    gl.uniform1i(M.uPlanetariumAtlas,13);
    gl.uniform1i(M.uCanopyShade,2);
    gl.uniform1i(M.uSunShadow,15);
    gl.uniform4f(M.uShadeFrame,park.x0,park.z0,park.w*park.mpp,park.h*park.mpp);
    sunShadowTarget();
    rgba=null; cv.width=cv.height=1; res[1]=res[2]=null;

    var X0 = park.x0, Z0 = park.z0, X1 = park.x0 + park.w * park.mpp, Z1 = park.z0 + park.h * park.mpp;
    groundVAO = gl.createVertexArray();
    gl.bindVertexArray(groundVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    var eastWater = X1 + 157;
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([X0, Z0, eastWater, Z0, eastWater, Z1, X0, Z0, eastWater, Z1, X0, Z1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    var slope=ParkMeshes.terrainSpec,strip=[],segments=64,lanes=24;
    function rampPoint(s,l){return [slope.anchor[0]+slope.direction[0]*s+slope.direction[1]*l,
      slope.anchor[1]+slope.direction[1]*s-slope.direction[0]*l];}
    for(var si=0;si<segments;si++)for(var li=0;li<lanes;li++){
      var s0=slope.cityS+(slope.parkS-slope.cityS)*si/segments;
      var s1=slope.cityS+(slope.parkS-slope.cityS)*(si+1)/segments;
      var l0=-23+46*li/lanes,l1=-23+46*(li+1)/lanes;
      var a=rampPoint(s0,l0),b=rampPoint(s1,l0),c=rampPoint(s1,l1),d=rampPoint(s0,l1);
      strip.push(...a,...b,...c,...a,...c,...d);
    }
    rampVertexCount=strip.length/2;
    rampVAO=gl.createVertexArray();
    gl.bindVertexArray(rampVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(strip),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
    gl.bindVertexArray(null);

    statusEl.textContent = 'Загрузка ближайших участков…';
    await new Promise(function (r) { setTimeout(r, 0); });
    var r = rng(5);
    world = new ParkStreaming.Stream(res[4].chunks, async function(entry,signal) {
      var c=await loadPackedCloud(entry,signal);
      var gpu=cloudVAO(c.pos,c.col,c.size);gpu.cx=entry.cx;gpu.cz=entry.cz;return gpu;
    }, releaseCloud, 6);
    var tour=new URLSearchParams(location.search).get('tour');
    var islandStop=walkTour(tour);
    var walkerStart=[ParkOuting.start.x,ParkOuting.start.z];
    var initial=tour==='fountains' ? park.scans[1].at
      : tour==='walk' || tour==='route' ? walkerStart : islandStop || park.start;
    window.__stats.scans=park.scans.map(function (scan) { return {id:scan.id,at:scan.at,points:0}; });
    scanStream=new ParkStreaming.Stream(park.scans.map(function (scan) {
      return Object.assign({cx:scan.at[0],cz:scan.at[1]},scan);
    }),loadCapturedScan,releaseCapturedScan,4);
    var warmRadius = tour === 'fountains' ? 140 : 96;
    var waitScans = tour === 'fountains';
    if (waitScans) scanStream.update(initial[0],initial[1],scanRadius);
    var warmStart=performance.now();
    while(true) {
      world.update(initial[0],initial[1],warmRadius);
      if(world.failed.size) throw new Error('Не загрузился участок парка. Обновите страницу.');
      var waited=performance.now()-warmStart;
      if(!world.pending.size && (!waitScans || !scanStream.pending.size || waited>10000)) break;
      if(waited>45000) throw new Error('Медленная загрузка парка. Обновите страницу.');
      await new Promise(function(resolve) {setTimeout(resolve,16);});
    }
    world.update(initial[0],initial[1],220);
    park.landmarks.forEach(function (lm) {
      if (lm.kind === 'wheel') ferris = buildWheel(lm, r);
      if (lm.kind === 'fountain') jets = buildFountainJets(lm, r);
    });
    bottleGPU = buildBottle();
    buildMallards();
    indexTrunks(park.trees.concat(oakSites.map(function (oak) { return [oak.at[0], oak.at[1], 22, 9]; })));
    buildMap();
    window.__stats.worldPoints = res[4].worldPoints;

    statusEl.textContent = 'Подготовка коляски…';
    var strollerQuery=new URLSearchParams(location.search),customSource=strollerQuery.get('src'),s;
    if(customSource || strollerQuery.get('stroller')==='scan') {
      if(customSource){
      var spz=await fetch(customSource);
      if(!spz.ok) throw new Error('Stroller '+spz.status);
      s=extractStroller(SPZ.parse(await SPZ.gunzip(await spz.arrayBuffer())));
      }else s=await loadPackedCloud(res[4].stroller);
      stroller = prepareStroller(s, !customSource);
      window.__stats.stroller = { representation:'scan',scanPoints: s.size.length, bodyPoints: stroller.gpu.n,
      wheelPoints: stroller.wheels.reduce(function (n, wheel) { return n + wheel.gpu.n * 2; }, 0),
      facePointsRemoved: stroller.removedFace,
      length: +s.length.toFixed(2), width: +s.width.toFixed(2) };
    }else{
      var pram=ParkStroller.build(ParkMeshes.Geometry),spec=ParkStroller.spec;
      stroller={solid:true,body:uploadMeshData(pram.body),frontFork:uploadMeshData(pram.frontFork),wheels:spec.wheels.map(function(w,i){return Object.assign({},w,{gpu:uploadMeshData(i?pram.rearWheel:pram.frontWheel)});}),length:spec.length,width:spec.width};
      stroller.triangles=(pram.body.n+pram.frontFork.n*2+pram.frontWheel.n*2+pram.rearWheel.n*2)/3;
      window.__stats.stroller={representation:'mesh',scanPoints:0,bodyPoints:0,wheelPoints:0,triangles:stroller.triangles,bodyTriangles:pram.body.n/3,bytes:Object.values(pram).reduce(function(n,p){return n+p.data.byteLength;},0),length:spec.length,width:spec.width};
    }
    window.__stroller=stroller;
    var trainParts=ParkAvenueTrain.build(ParkMeshes.Geometry);
    trainMeshes={};Object.keys(trainParts).forEach(function(k){trainMeshes[k]=uploadMeshData(trainParts[k]);trainMeshBytes+=trainParts[k].data.byteLength;});
    avenueTrain=ParkAvenueTrain.make();window.__train=avenueTrain;
    var terrace=ParkAvenueGardens.world(1.4,2.62);
    var terraceSeat={x:terrace[0],z:terrace[1],y:.62,heading:ParkAvenueGardens.cafe.angle};
    venues=ParkVenues.catalog(park,meshEntries,ferris,{blocked:blockedCircle,surface:catAt,terraceSeat:terraceSeat});
    islandStop=walkTour(tour);
    var waterfront=[3,10,17,25].map(function (along) {
      var at=ParkOuting.local(ParkOuting.dock,0,-along);
      return [at.x,at.z];
    });
    visitors=ParkVenues.makeVisitors([
      [[14,-397],[16.5,-380],[19.5,-366]],ParkCentralAlley.axis,ParkCentralAlley.westPath,
      ParkAvenueJunction.avenue,[[40,-198],[50,-194],[60,-189],[65,-159],[70,-139]],
      [[30,-83],[60,-81],[81,-82],[110,-84],[139,-88]],[[105,144],[113,171],[116,188],[118,224]],waterfront
    ],blockedCircle);
    function visitorNearby(x,z) {
      for (var visitor of visitors) {
        if (Math.abs(visitor.x-x)>visitor.length+1.35 || Math.abs(visitor.z-z)>visitor.length+1.35) continue;
        var pose=ParkVenues.visitorPose(visitor,visitorTime);
        if (Math.hypot(x-pose.x,z-pose.z)>1.35) continue;
        return pose.x>180 ? 'Рыбаки обычно собираются у дальнего буйка.' : pose.z<-300
          ? 'За каруселями по аллее будет «Тропиканка», чуть дальше тир.'
          : 'На мини-карте розовыми отмечены аттракционы, золотыми кафе.';
      }
      return null;
    }
    survival=ParkSurvival.create({blocked:blockedCircle,occludes:combatOccluded,height:ParkMeshes.terrainHeight,
      surface:catAt,best:readSurvivalBest(),saveBest:saveSurvivalBest,signal:sfx});
    var islandNames = {
      'east-bank': 'Восточный берег', erik: 'Казачий ерик', forest: 'Лесная развилка',
      south: 'Южная петля', kuren: 'Ворота у Куреня'
    };
    var islandPlaces = Object.entries(ParkIsland.tours).map(function ([id,at]) {
      return { id:id, name:islandNames[id], color:'#a8dca1', x:at[0], z:at[1] };
    });
    [['planetarium', 'Планетарий', ParkPlanetarium.tour], ['administration', 'Администрация', ParkAdministration.tour],
      ['rink', 'Бывший каток', ParkRinkSite.tour], ['courts', 'Спортплощадки', ParkEastCourts.tour]].forEach(function ([id,name,at]) {
        islandPlaces.push({id:id, name:name, color:'#a8dca1', x:at[0], z:at[1]});
    });
    outing = ParkOuting.create(car, avenueTrain, carousel, {
      blocked: blockedCircle, height: ParkMeshes.terrainHeight, surface: catAt, water:openWater, changed: outingChanged,
      places: islandPlaces, fountain: park.scans[1].at, raceBest: readRaceBest(), saveRaceBest: saveRaceBest,
      playSound:sfx, step:footContact,
      venues:venues,nearVisitor:visitorNearby
    });
    var newModels = ParkOutingMeshes.models(ParkMeshes.Geometry,trainParts.wheel);
    outingGPU = Object.fromEntries(Object.entries(newModels).map(function (entry) { return [entry[0], uploadMeshData(entry[1])]; }));
    var orbitRide=venues.rides.find(function(ride){return ride.model==='orbiter';});
    if(orbitRide){
      var rotorMesh=new ParkMeshes.Geometry(),postMesh=new ParkMeshes.Geometry();
      ParkVenues.orbitRotor(rotorMesh,orbitRide);
      postMesh.box(0,0,0,.40,1,.53,[.53,.58,.55],2);
      orbiter={ride:orbitRide,mesh:uploadMeshData({data:new Float32Array(rotorMesh.data),n:rotorMesh.data.length/10}),
        post:uploadMeshData({data:new Float32Array(postMesh.data),n:postMesh.data.length/10})};
    }
    carouselGPU = uploadMeshData(ParkMeshes.build({ cx: 0, cz: 0, kind: 'weddingCarousel', part: 'rotor' }));
    horizonGPU = uploadMeshData(ParkMeshes.build({ cx: 624, cz: -126, kind: 'outingHorizon' }));
    var venueOptions=document.createElement('optgroup');
    venueOptions.label='Аттракционы и кафе';
    outing.destinations().forEach(function (target) {
      var option=new Option(target.name,target.id);
      if (target.venue) venueOptions.append(option);
      else $('outingPlaces').add(option);
    });
    $('outingPlaces').append(venueOptions);
    if (new URLSearchParams(location.search).get('outingtest') === '1') {
      window.__outing = outing;
      window.__photoUI = photoUI;
      window.__venues = venues;
      window.__visitors = visitors;
      window.__survival = survival;
      window.__combatAim = combatAim;
      window.__parkAudio = parkAudio;
    }

    buildPigeons();
    buildDogs();
    buildZoo();
    buildGulls();
    buildForestBirds();
    buildSmallWildlife();
    buildDoomGuns();
    respawn();
    place();
    statusEl.style.display = 'none';
    canvas.style.opacity = '1';
    document.querySelectorAll('#card [data-game-start]').forEach(function (button) { button.disabled = false; });
    showMenu();
    if (tour === 'fountains') visitScans(true);
    if (tour === 'walk' || tour === 'route' || islandStop) startGame('walk');
    if (tour === 'route') outing.startRoute();
    positionWalkTour(islandStop,tour);
    if (benchmark || streamTest) startGame('free');
    if(tour==='details') visitDetails();
    var preview=new URLSearchParams(location.search).get('preview');
    if(preview==='khutorok-toilet'){
      startGame('free');car.x=ParkKhutorokToilet.station[0];car.z=ParkKhutorokToilet.station[1];car.v=0;
      var toiletView=new URLSearchParams(location.search).get('view');car.heading=Object.hasOwn(ParkKhutorokToilet.views,toiletView)?ParkKhutorokToilet.views[toiletView]:ParkKhutorokToilet.views.east;
      if(toiletView==='entrance'){car.x=ParkKhutorokToilet.entranceStation[0];car.z=ParkKhutorokToilet.entranceStation[1];car.heading=ParkKhutorokToilet.entranceHeading;}
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.08;cam.dist=canvas.width<canvas.height?5.5:3.8;cam.top=false;
      if(toiletView==='west'||toiletView==='southwest'){
        // Keep the rear-facing preview camera in front of the toilet wall.
        car.x+=Math.sin(car.heading)*cam.dist*Math.cos(cam.pitch);car.z-=Math.cos(car.heading)*cam.dist*Math.cos(cam.pitch);
      }
    }else if(preview==='khutorok-lane'){
      startGame('free');car.x=ParkKhutorokLane.station[0];car.z=ParkKhutorokLane.station[1];car.v=0;
      var laneView=new URLSearchParams(location.search).get('view');car.heading=Object.hasOwn(ParkKhutorokLane.views,laneView)?ParkKhutorokLane.views[laneView]:ParkKhutorokLane.views.north;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.08;cam.dist=canvas.width<canvas.height?5.5:3.8;cam.top=false;
    }else if(preview==='garden-junction'){
      startGame('free');car.x=ParkGardenJunction.station[0];car.z=ParkGardenJunction.station[1];car.v=0;
      var gardenView=new URLSearchParams(location.search).get('view');car.heading=Object.hasOwn(ParkGardenJunction.views,gardenView)?ParkGardenJunction.views[gardenView]:Math.PI;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.08;cam.dist=canvas.width<canvas.height?5.5:3.8;cam.top=false;
    }else if(preview==='yesenin-garden'){
      startGame('free');car.x=115.7;car.z=-222.4;car.heading=.37;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.08;cam.dist=canvas.width<canvas.height?5.5:3.8;cam.top=false;
    }else if(preview==='khutorok-crossroads'){
      startGame('free');car.x=126.5;car.z=-255.2;car.heading=-2.80;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.08;cam.dist=canvas.width<canvas.height?5.5:3.8;cam.top=false;
    }else if(preview==='khutorok'){
      startGame('free');var portrait=canvas.width<canvas.height;car.x=portrait?125.7:112.2;car.z=portrait?-250.4:-246.52;car.heading=portrait?1.99:1.30;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.08;cam.dist=canvas.width<canvas.height?5.5:3.7;cam.top=false;
    }else if(preview==='yesenin-alley'){
      startGame('free');car.x=94;car.z=-244.4;car.heading=-.95;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.08;cam.dist=canvas.width<canvas.height?5.5:3.5;cam.top=false;
    }else if(preview==='picnic-avenue'){
      startGame('free');car.x=63.5;car.z=-173.2;car.heading=1.60;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.08;cam.dist=canvas.width<canvas.height?5.5:3.5;cam.top=false;
    }else if(preview==='yesenin'&&yeseninEntry){
      startGame('free');car.x=yeseninEntry.cx-Math.sin(yeseninEntry.yaw)*4.5;car.z=yeseninEntry.cz+Math.cos(yeseninEntry.yaw)*4.5;car.heading=yeseninEntry.yaw;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.08;cam.dist=canvas.width<canvas.height?6:4;cam.top=false;
    }else if(preview==='plaza-barriers'){
      startGame('free');car.x=32.2;car.z=-397.4;car.heading=Math.PI;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.15;cam.dist=canvas.width<canvas.height?4:3;cam.top=false;
    }else if(preview==='stroller'){
      startGame('free');car.x=10;car.z=-390;car.heading=0;car.v=0;
      cam.yaw=car.heading;cam.orbit=-.65;cam.pitch=.18;cam.dist=canvas.width<canvas.height?3:2.1;cam.top=false;
    }else if(preview==='food-court'){
      startGame('free');car.x=60;car.z=-189;car.heading=1.45;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.08;cam.dist=canvas.width<canvas.height?4.5:3.5;cam.top=false;
    }else if(preview==='safari-avenue'){
      startGame('free');car.x=57.5;car.z=-199;car.heading=1.45;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.08;cam.dist=canvas.width<canvas.height?4.5:3.5;cam.top=false;
    }else if(preview==='avenue-junction'){
      startGame('free');car.x=47.2;car.z=-247.5;car.heading=2.94;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.12;cam.dist=canvas.width<canvas.height?5:4.5;cam.top=false;
    }else if(preview==='avenue-train'){
      startGame('free');car.x=40.7;car.z=-280;car.heading=2.75;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.12;cam.dist=canvas.width<canvas.height?5:4.5;cam.top=false;
    }else if(preview==='tropikanka'){
      startGame('free');car.x=39.2;car.z=-281.2;car.heading=1.35;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.08;cam.dist=canvas.width<canvas.height?3.8:3.3;cam.top=false;
    }else if(preview==='main-avenue'){
      startGame('free');car.x=34;car.z=-305;car.heading=2.94;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.12;cam.dist=canvas.width<canvas.height?5:4.5;cam.top=false;
    }else if(preview==='central-west'){
      startGame('free');car.x=26;car.z=-334;car.heading=4.25;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.13;cam.dist=canvas.width<canvas.height?4.5:5;cam.top=false;
    }else if(preview==='central-alley'){
      startGame('free');car.x=26;car.z=-334;car.heading=-.20;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.13;cam.dist=canvas.width<canvas.height?10:5;cam.top=false;
    }else if(preview==='zoo'){
      visitZoo();
    }else if(preview==='suspension-bridge'){
      visitSuspensionBridge();
    }else if(preview==='bridge'){
      startGame('free');car.x=8.5;car.z=-430;car.heading=-.205;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.18;cam.dist=canvas.width<canvas.height?10:6;cam.top=false;
    }else if(preview==='veranda'){
      var portrait=canvas.width<canvas.height;
      startGame('free');car.x=portrait?43:49;car.z=portrait?-396:-393;car.heading=portrait?.78:.30;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=portrait?.045:.025;cam.dist=portrait?24:8;cam.top=false;
    }else if(preview==='upside-down-house'){
      startGame('free');car.x=-47;car.z=-375;car.heading=-.02;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.03;cam.dist=canvas.width<canvas.height?14:6;cam.top=false;
    }else if(preview==='transylvania'){
      startGame('free');car.x=-19.5;car.z=-315.0;car.heading=.94;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.03;cam.dist=canvas.width<canvas.height?11:6;cam.top=false;
    }else if(preview==='ticket-office'){
      startGame('free');car.x=-27.95;car.z=-306.5;car.heading=-.164;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.10;cam.dist=5;cam.top=false;
    }else if(preview==='cafe'){
      // Stable view from the plaza for checking the bridge-facing cafe frontage.
      startGame('free');car.x=42;car.z=-389;car.heading=1.6;car.v=0;
      cam.yaw=1.6;cam.orbit=0;cam.pitch=.19;cam.dist=3.6;cam.top=false;
    }else if(preview==='entrance'||preview==='tut-coffee'){
      // Views along the bridge descent and toward the cafe's west-facing entrance.
      startGame('free');car.x=preview==='entrance'?7:14;car.z=preview==='entrance'?-434:-406;
      car.heading=preview==='entrance'?2.94:1.55;car.v=0;
      cam.yaw=car.heading;cam.orbit=0;cam.pitch=.18;cam.dist=preview==='entrance'?4:3.7;cam.top=false;
    }
    if (calibrationMode) {
      var query=new URLSearchParams(location.search);
      var referenceX=Number(query.get('x')),referenceZ=Number(query.get('z'));
      var referenceHeading=Number(query.get('heading'));
      if (query.has('x')&&query.has('z')&&query.has('heading')&&
          Number.isFinite(referenceX)&&Number.isFinite(referenceZ)&&Number.isFinite(referenceHeading)) {
        startGame('free');car.x=referenceX;car.z=referenceZ;car.heading=referenceHeading;car.v=0;
        window.__calibrationCamera={x:referenceX,z:referenceZ,heading:referenceHeading,y:1.65,pitch:0};
      }
      document.body.classList.add('calibration');
    }
    requestAnimationFrame(frame);
  }
  boot().catch(function (err) { statusEl.textContent = 'Ошибка: ' + err.message; console.error(err); });

  function visitScans(onFoot) {
    if (!stroller || !park.scans.length) return;
    var target = park.scans[1] || park.scans[0], found = false;
    var walk = onFoot === true || game.mode === 'walk';
    for (var radius = 7; radius <= 22 && !found; radius += 2) for (var a = 0; a < Math.PI * 2; a += Math.PI / 18) {
      var x = target.at[0] + Math.cos(a) * radius, z = target.at[1] + Math.sin(a) * radius;
      var heading = Math.atan2(target.at[0] - x, -(target.at[1] - z));
      if ([PATH, PLAZA, ROAD].indexOf(catAt(x, z)) < 0) continue;
      if (walk ? outing.walkBlocked(x, z) : blockedAt(x, z, heading)) continue;
      if (game.mode === 'walk') {
        if (!outing.leaveActivity()) return;
      } else startGame(walk ? 'walk' : 'free');
      car.x = x; car.z = z; car.heading = heading; car.v = 0;
      cam.yaw = heading; cam.orbit = 0; cam.dist = walk ? 6.5 : 8; cam.pitch = 0.28; cam.top = false; found = true; break;
    }
    if (!found) throw new Error('Нет свободного подхода к фонтанам');
  }
  var detailStop=0;
  function visitSuspensionBridge(){
    if(!park||!stroller)return;
    Object.keys(keys).forEach(function(k){keys[k]=false;});
    startGame('free');var f=ParkMeshes.suspension,p=f.at(-6,0,0);
    car.x=p[0];car.z=p[2];car.heading=Math.atan2(f.dx,-f.dz);car.v=0;car.steer=0;
    cam.yaw=car.heading;cam.orbit=0;cam.pitch=.14;cam.dist=4;cam.top=false;
  }
  function visitZoo(){
    if(!park||!stroller)return;
    Object.keys(keys).forEach(function(k){keys[k]=false;});
    startGame('free');car.x=ParkZoo.start.x;car.z=ParkZoo.start.z;car.heading=ParkZoo.start.heading;car.v=0;car.steer=0;
    cam.yaw=car.heading;cam.orbit=0;cam.pitch=.10;cam.dist=5;cam.top=false;
  }
  $('visitZoo').addEventListener('click',visitZoo);
  $('visitBridge').addEventListener('click',visitSuspensionBridge);
  function visitDetails(){
    var stops=[[53,-414,22,-Math.PI/2],[-44,-285,24,0],[-155,-258,32,0],[45,-327,15,Math.PI/2]],target=stops[detailStop++%stops.length];
    for(var ring=0;ring<12;ring+=2)for(var a=target[3];a<target[3]+Math.PI*2;a+=Math.PI/24){
      var x=target[0]+Math.sin(a)*(target[2]+ring),z=target[1]-Math.cos(a)*(target[2]+ring),heading=Math.atan2(target[0]-x,-(target[1]-z));
      if([PATH,PLAZA,ROAD].indexOf(catAt(x,z))===-1||blockedAt(x,z,heading))continue;
      startGame('free');car.x=x;car.z=z;car.heading=heading;car.v=0;
      cam.yaw=heading;cam.orbit=0;cam.dist=7;cam.pitch=.15;cam.top=false;return;
    }
  }
  $('visitDetails').addEventListener('click',visitDetails);
  $('visitScans').addEventListener('click', visitScans);

  // test hooks: drive and play without a keyboard
  window.__setKeys = function (k) { Object.keys(keys).forEach(function (x) { keys[x] = false; }); Object.assign(keys, k); };
  window.__cam = cam; window.__car = car; window.__game = game; window.__start = startGame;
  window.__visitScans = visitScans;
  window.__mallards = function () { return mallards; };
  window.__pigeons = function () { return pigeons; };
  window.__forestBirds = function () { return forestBirds; };
  window.__smallWildlife = function () { return smallWildlife; };
  window.__doom = function () { return { active: doomMode, music: doomMusic, horde: doomHorde, corpses: doomCorpses, kills: doomKills }; };
  window.__gulls = function () { return gulls; };
  window.__zoo=function(){return zoo;};
  window.__dogs = function () { return dogs; };
})();
;