// Background Web Worker: builds streamed ParkMeshes geometry and packs vertices
// into the 24-byte GPU layout before transferring the buffer back to the main thread.
(function (root) {
  'use strict';
  if (typeof self === 'undefined' || typeof self.postMessage !== 'function') return;

  function packVertices(source) {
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
    return ab;
  }

  self.onmessage = function (ev) {
    var msg = ev.data;
    try {
      var built = root.ParkMeshes.build(msg.entry);
      var ab = packVertices(built);
      self.postMessage({
        jobId: msg.jobId,
        ab: ab,
        n: built.n,
        center: built.center,
        radius: built.radius,
        forestLod: built.forestLod || null,
      }, [ab]);
    } catch (err) {
      self.postMessage({
        jobId: msg.jobId,
        error: err && err.message ? err.message : String(err),
      });
    }
  };
})(typeof self !== 'undefined' ? self : globalThis);
