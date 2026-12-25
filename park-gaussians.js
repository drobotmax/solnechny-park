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
    uniform vec3 uEye, uOrigin;
    uniform highp sampler2D uSplatData, uSplatBands;
    uniform int uBandCount, uSourceBandCount;
    out vec2 vEllipse;
    flat out float vOpacity, vDepth;
    flat out vec3 vColor;

    ivec2 slot(int address) { return ivec2(address % ${WIDTH}, address / ${WIDTH}); }

    vec3 coefficient(int address) {
      return (texelFetch(uSplatBands, slot(address), 0).rgb * 255. - 128.) / 128.;
    }

    vec3 sourceColor(vec3 dc, int id, vec3 worldDirection) {
      vec3 color = .5 + (dc - .5) * (0.2820947918 / .15);
      int start = id * uSourceBandCount;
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
      vec4 eye = uView * vec4(p.xyz + uOrigin, 1.);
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
      vColor = sourceColor(texelFetch(uSplatData, slot(address+3), 0).rgb, id, p.xyz+uOrigin-uEye);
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

  const floatValue=new Float32Array(1),floatBits=new Uint32Array(floatValue.buffer);
  function floatToHalf(value) {
    floatValue[0]=value;
    const bits=floatBits[0],sign=(bits>>>16)&0x8000,exponent=((bits>>>23)&255)-127+15,mantissa=bits&0x7fffff;
    if(exponent<=0)return exponent<-10?sign:sign|((mantissa|0x800000)>>(14-exponent));
    if(exponent>=31)return sign|0x7c00;
    return sign|(exponent<<10)|(mantissa>>13);
  }
  function packSplatData(points,cos,sin,origin) {
    const { pos, col, splats, n } = points;
    const { scale, rotation, colour } = splats;
    origin=origin||[0,0,0];
    const packed = new Float32Array(WIDTH * Math.ceil(n * 4 / WIDTH) * 4);
    const q = new Float32Array(4);
    const antialias = Number(splats.antialias);
    for (let i = 0; i < n; i++) {
      const k = i * 3, index = i * 16;
      packed[index] = pos[k]-origin[0];
      packed[index+1] = pos[k+1]-origin[1];
      packed[index+2] = pos[k+2]-origin[2];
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
    const half=new Uint16Array(packed.length);
    for(let i=0;i<packed.length;i++)half[i]=floatToHalf(packed[i]);
    return half;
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
          pos: msg.pos, size,
          depths: new Float32Array(size), keys: new Uint16Array(size),
          offsets: new Uint32Array(BIN_COUNT), spare: new ArrayBuffer(size * 4),
        });
        return;
      }
      if (msg.type === 'release') { scans.delete(msg.id); return; }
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
        self.postMessage({ id: msg.id, order }, [outBuf]);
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
    let last = null, inFlight = false, queued = null, readyOrder = null, spareBuf = null, revisions = 0, disposed = false;

    function dispatch(dx, dy, dz) {
      inFlight = true;
      const buf = spareBuf; spareBuf = null;
      if (buf) worker.postMessage({ type: 'sort', id, dx, dy, dz, buf }, [buf]);
      else worker.postMessage({ type: 'sort', id, dx, dy, dz });
    }
    splatHandlers.set(id, (order) => {
      if (disposed) return;
      if (readyOrder) spareBuf = readyOrder.buffer;
      readyOrder = order;
      if (queued) { const next = queued; queued = null; dispatch(next[0], next[1], next[2]); }
      else inFlight = false;
    });
    return {
      sort(dx, dy, dz) {
        if (!last || last[0]*dx + last[1]*dy + last[2]*dz <= SORT_THRESHOLD) {
          last = [dx, dy, dz];
          if (inFlight) queued = [dx, dy, dz];
          else dispatch(dx, dy, dz);
        }
        if (!readyOrder) return null;
        const order = readyOrder; readyOrder = null; revisions++;
        return order;
      },
      recycle(buf) {
        if (disposed || !buf) return;
        if (inFlight) spareBuf = buf;
        else worker.postMessage({ type: 'recycle', id, buf }, [buf]);
      },
      dispose() {
        disposed = true; splatHandlers.delete(id); readyOrder = null; spareBuf = null;
        if (splatWorker) splatWorker.postMessage({ type: 'release', id });
      },
      revisions: () => revisions,
    };
  }

  function texture(gl, format, type, data) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, format, WIDTH, data.length / (WIDTH * 4), 0, gl.RGBA, type, data);
    return tex;
  }

  function upload(gl,points,cos,sin,origin) {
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
    const data = texture(gl,gl.RGBA16F,gl.HALF_FLOAT,packSplatData(points,cos,sin,origin));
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
    return {n,vao,buffer,data,bands,bandCount,sorter,cos,sin,origin:origin||[0,0,0]};
  }

  function draw(gl,program,scan,view,bandLimit) {
    const order = scan.sorter.sort(view[2], view[6], view[10]);
    gl.bindVertexArray(scan.vao);
    if (order) {
      gl.bindBuffer(gl.ARRAY_BUFFER, scan.buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, order);
      if (scan.sorter.recycle) scan.sorter.recycle(order.buffer);
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, scan.data);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, scan.bands);
    gl.uniform1i(program.uBandCount,Math.min(scan.bandCount,bandLimit||scan.bandCount));
    gl.uniform1i(program.uSourceBandCount,scan.bandCount);
    gl.uniform3fv(program.uOrigin,scan.origin);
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

  const api = {vertex,fragment,upload,draw,release,createSorter,unpackRotation,floatToHalf};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ParkGaussians = api;
})(typeof window !== 'undefined' ? window : globalThis);
