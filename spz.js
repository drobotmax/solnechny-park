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
