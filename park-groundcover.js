// World-locked understory. Only the tiles around the eye have instance data.
(function (root) {
  'use strict';

  const TILE = 8, GRID = 7, STRIDE = 8;
  const TAU = Math.PI * 2;

  function hash(x, z, salt) {
    let n = Math.imul(x ^ salt, 0x27d4eb2d) ^ Math.imul(z, 0x165667b1);
    n = Math.imul(n ^ (n >>> 15), 0x85ebca6b);
    return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
  }

  // Retain one bit per terrain cell. A path painted over a lawn still excludes plants.
  function surfaceSampler(park, cats, pavement, mushrooms = [], excludes) {
    const {w, h, x0, z0, mpp} = park;
    const bits = new Uint8Array(Math.ceil(cats.length / 8));
    const left = Math.round((pavement.x0 - x0) / mpp);
    const top = Math.round((pavement.z0 - z0) / mpp);
    for (let row = 0; row < h; row++) {
      for (let col = 0; col < w; col++) {
        const i = row * w + col, raw = cats[i], kind = raw & 31;
        if ((raw & 96) !== 64 || (kind !== 1 && kind !== 8)) continue;
        const trail = pavement.pixels[i] >> 5;
        if (trail && trail !== 4 && pavement.data[(row - top) * pavement.w + col - left] >= 118) continue;
        bits[i >> 3] |= 1 << (i & 7);
      }
    }
    // Keep the existing mushroom hunt legible from walking height.
    for (const {x,z} of mushrooms) {
      const left = Math.max(0, Math.floor((x - .4 - x0) / mpp));
      const right = Math.min(w - 1, Math.floor((x + .4 - x0) / mpp));
      const top = Math.max(0, Math.floor((z - .4 - z0) / mpp));
      const bottom = Math.min(h - 1, Math.floor((z + .4 - z0) / mpp));
      for (let row = top; row <= bottom; row++) for (let col = left; col <= right; col++) {
        const i = row * w + col;
        bits[i >> 3] &= ~(1 << (i & 7));
      }
    }
    return function surfaceAt(x, z, radius = 0) {
      if(excludes?.(x,z,radius+.06))return 0;
      const l = Math.floor((x - radius - x0) / mpp), r = Math.floor((x + radius - x0) / mpp);
      const t = Math.floor((z - radius - z0) / mpp), b = Math.floor((z + radius - z0) / mpp);
      if (l < 0 || t < 0 || r >= w || b >= h) return 0;
      for (let row = t; row <= b; row++) for (let col = l; col <= r; col++) {
        const i = row * w + col;
        if (!(bits[i >> 3] & (1 << (i & 7)))) return 0;
      }
      return cats[Math.floor((z - z0) / mpp) * w + Math.floor((x - x0) / mpp)] & 31;
    };
  }

  function makeTile(tx, tz, surfaceAt, heightAt, mobile) {
    const groups = [[], [], []];
    for (let row = 0; row < GRID; row++) for (let col = 0; col < GRID; col++) {
      const ix = tx * GRID + col, iz = tz * GRID + row;
      const x = (ix + .06 + .88 * hash(ix, iz, 31)) * TILE / GRID;
      const z = (iz + .06 + .88 * hash(ix, iz, 59)) * TILE / GRID;
      const ground = surfaceAt(x, z);
      if (!ground || (mobile && hash(ix, iz, 73) > .55)) continue;
      const woodland = ground === 8;
      const patch = .5 + .25 * Math.sin(x * .43 + Math.sin(z * .32)) + .25 * Math.sin(z * .59 - x * .22);
      if (hash(ix, iz, 113) > (.19 + patch * .76) * (woodland ? 1 : .83)) continue;
      const pick = hash(ix, iz, 139);
      const kind = woodland && pick < .055 && patch > .46 ? 2 : woodland && pick < .28 ? 1 : 0;
      const scale = (.64 + .79 * hash(ix, iz, 173)) * (woodland ? 1 : .57);
      // Radii enclose the whole rotated template, including the wind displacement.
      const radius = [.39, .59, .68][kind] * scale + .04;
      if (!surfaceAt(x, z, radius)) continue;
      const angle = hash(ix, iz, 191) * TAU;
      groups[kind].push(x, heightAt(x, z), z, scale, Math.cos(angle), Math.sin(angle),
        hash(ix, iz, 211), hash(ix, iz, 229));
    }
    return groups;
  }

  function createField(surfaceAt, heightAt, mobile) {
    const rings = mobile ? 2 : 3, width = 2 * rings + 1;
    const maxInstances = width * width * GRID * GRID;
    const groups = Array.from({length: 3}, () => ({data: new Float32Array(maxInstances * STRIDE), count: 0}));
    let cache = new Map(), prevX, prevZ;
    function update(x, z) {
      const cx = Math.floor(x / TILE), cz = Math.floor(z / TILE);
      if (cx === prevX && cz === prevZ) return false;
      const next = new Map();
      for (const group of groups) group.count = 0;
      for (let tz = cz - rings; tz <= cz + rings; tz++) for (let tx = cx - rings; tx <= cx + rings; tx++) {
        const key = tx + ',' + tz;
        const tile = cache.get(key) || makeTile(tx, tz, surfaceAt, heightAt, mobile);
        next.set(key, tile);
        tile.forEach((values, kind) => {
          const group = groups[kind];
          group.data.set(values, group.count * STRIDE);
          group.count += values.length / STRIDE;
        });
      }
      cache = next;
      prevX = cx;
      prevZ = cz;
      return true;
    }
    return {groups, radius: TILE * rings - 1, update};
  }

  // Opaque folded blades, divided fronds and broad leaves retain their silhouettes
  // from above and from the side. Vertex colour gives foliage a dark root and a sunlit lip.
  function templates() {
    const grass = [], fern = [], sapling = [];
    function triangle(mesh, a, b, c) { mesh.push(...a, ...b, ...c); }
    function plantAxis(angle) {
      const dx = Math.cos(angle), dz = Math.sin(angle);
      return (s, y, w, color) => [s * dx - w * dz, y, s * dz + w * dx, ...color];
    }
    const shade = (c, k) => c.map(channel => channel * k);
    for (let i = 0; i < 14; i++) {
      const at = plantAxis(i * 2.4 + hash(i, 1, 3) * .8);
      const h = .19 + hash(i, 2, 3) * .34, w = .012 + hash(i, 3, 3) * .013;
      const s = .09 + hash(i, 5, 3) * .24, base = s * .15;
      const leaf = i % 5 ? [.40, .49, .205] : [.61, .54, .29];
      const a = at(base, .005, -w, shade(leaf, .51)), b = at(base, .005, w, shade(leaf, .55));
      const m = at(s * .51, h * .82, -w * .66, leaf), n = at(s * .48, h * .85, w * .60, shade(leaf, .89));
      triangle(grass, a, b, m);
      triangle(grass, b, n, m);
      triangle(grass, m, n, at(s, h * (.70 + .39 * hash(i, 7, 3)), w * (hash(i, 9, 3) - .5), shade(leaf, 1.16)));
    }
    for (let i = 0; i < 6; i++) {
      const at = plantAxis(i * 2.4), length = .32 + hash(i, 1, 21) * .19;
      const y = t => .015 + Math.sin(t * 2.08) * (.29 + .13 * hash(i, 2, 21));
      const green = [.33 + .07 * hash(i, 3, 21), .47, .205];
      for (let j = 0; j < 6; j++) {
        const t = j / 6, next = (j + 1) / 6;
        triangle(fern, at(t * length, y(t), -.009, shade(green, .58)),
          at(t * length, y(t), .009, green), at(next * length, y(next), 0, green));
        if (!j) continue;
        const spread = .11 * Math.sin(Math.PI * t) + .022;
        for (const side of [-1, 1]) {
          const a = at(t * length, y(t), 0, shade(green, .73));
          const b = at(t * length + .047, y(t) + .028, side * spread * .54, green);
          const c = at(t * length + .056, y(t) + .013, side * spread, shade(green, 1.19));
          const d = at(t * length + .011, y(t) + .001, side * spread * .5, shade(green, .84));
          triangle(fern, a, b, c);
          triangle(fern, a, c, d);
        }
      }
    }
    for (let i = 0; i < 5; i++) {
      const at = plantAxis(i * 2.4 + .17), reach = .15 + .19 * hash(i, 3, 41);
      const h = .48 + .55 * hash(i, 2, 41), stem = [.34, .26, .15];
      for (let j = 0; j < 5; j++) {
        const t = j / 5, next = (j + 1) / 5;
        const a = at(reach * t * t, h * t, -.011, stem), b = at(reach * t * t, h * t, .011, stem);
        const c = at(reach * next * next, h * next, .008, stem), d = at(reach * next * next, h * next, -.008, stem);
        triangle(sapling, a, b, c);
        triangle(sapling, a, c, d);
        if (!j) continue;
        for (const side of [-1, 1]) {
          const color = i % 3 === 0 ? [.54, .49, .21] : [.32, .435, .185];
          const origin = reach * t * t, y = h * t;
          const base = at(origin, y, 0, shade(color, .64));
          const edge = at(origin + .045, y + .045, side * .085, color);
          const tip = at(origin + .11, y + .065, side * .17, shade(color, 1.15));
          const ridge = at(origin + .075, y + .08, side * .072, shade(color, .86));
          triangle(sapling, base, edge, tip);
          triangle(sapling, base, tip, ridge);
        }
      }
    }
    return [grass, fern, sapling].map(values => new Float32Array(values));
  }

  const vertex = `#version 300 es
    layout(location=0) in vec3 aLocal;
    layout(location=1) in vec3 aColor;
    layout(location=2) in vec4 aPlant;
    layout(location=3) in vec4 aTurn;
    uniform mat4 uView,uProj;
    uniform vec3 uEye;
    uniform vec4 uShadeFrame;
    uniform sampler2D uShade;
    uniform float uTime,uRadius,uDay;
    out vec3 vColor;
    out float vDepth;
    void main(){
      vec3 local=aLocal;
      local.xz=mat2(aTurn.x,aTurn.y,-aTurn.y,aTurn.x)*local.xz;
      float distanceToEye=distance(aPlant.xyz,uEye);
      float lod=1.-smoothstep(uRadius*.66,uRadius,distanceToEye);
      float breeze=sin(dot(aPlant.xz,vec2(.46,.27))-uTime*1.7+aTurn.w*.9);
      local.xz+=vec2(.043,.024)*breeze*local.y*local.y;
      vec3 world=aPlant.xyz+local*(aPlant.w*lod);
      vec4 eye=uView*vec4(world,1.);
      gl_Position=uProj*eye;
      vDepth=-eye.z;
      vec2 shade=textureLod(uShade,(aPlant.xz-uShadeFrame.xy)/uShadeFrame.zw,0.).rg;
      vec3 pigment=aColor*mix(vec3(.89,.98,.88),vec3(1.23,1.05,.93),aTurn.z);
      vColor=pigment*mix(vec3(1.11,1.065,.97),vec3(.66,.75,.77),max(shade.r,shade.g)*uDay);
    }`;
  const fragment = color => `#version 300 es
    precision highp float;
    in vec3 vColor;
    in float vDepth;
    uniform float uFogNear,uFogFar,uLight;
    ${color}
    out vec4 o;
    void main(){o=vec4(colorize(vColor*uLight,smoothstep(uFogNear,uFogFar,vDepth)),1.);}
  `;

  function upload(gl, field) {
    return templates().map((mesh, i) => {
      const vao = gl.createVertexArray(), model = gl.createBuffer(), instances = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, model);
      gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
      for (let a = 0; a < 2; a++) {
        gl.enableVertexAttribArray(a);
        gl.vertexAttribPointer(a, 3, gl.FLOAT, false, 24, a * 12);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, instances);
      gl.bufferData(gl.ARRAY_BUFFER, field.groups[i].data.byteLength, gl.DYNAMIC_DRAW);
      for (let a = 2; a < 4; a++) {
        gl.enableVertexAttribArray(a);
        gl.vertexAttribPointer(a, 4, gl.FLOAT, false, STRIDE * 4, (a - 2) * 16);
        gl.vertexAttribDivisor(a, 1);
      }
      gl.bindVertexArray(null);
      return {vao, instances, vertices: mesh.length / 6};
    });
  }

  const api = {surfaceSampler, createField, templates, vertex, fragment, upload};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ParkGroundcover = api;
})(typeof window !== 'undefined' ? window : globalThis);
