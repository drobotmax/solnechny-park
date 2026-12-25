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
  // Numeric axis keys avoid allocating a string for every queried cell.
  function trunkIndex(trees) {
    var cell = 8, rows = new Map();
    for (var tree of trees) {
      var ix = Math.floor(tree[0] / cell), iz = Math.floor(tree[1] / cell);
      var row = rows.get(ix);
      if (!row) { row = new Map(); rows.set(ix, row); }
      var list = row.get(iz);
      if (!list) { list = []; row.set(iz, list); }
      list.push(tree);
    }
    return function near(x, z, radius) {
      if (!(radius > 0)) return false;
      var left = Math.floor((x - radius) / cell), right = Math.floor((x + radius) / cell);
      var top = Math.floor((z - radius) / cell), bottom = Math.floor((z + radius) / cell);
      var limit = radius * radius;
      for (var a = left; a <= right; a++) {
        var row = rows.get(a);
        if (!row) continue;
        for (var b = top; b <= bottom; b++) {
          var list = row.get(b);
          if (!list) continue;
          for (var i = 0; i < list.length; i++) {
            var dx = list[i][0] - x, dz = list[i][1] - z;
            if (dx * dx + dz * dz < limit) return true;
          }
        }
      }
      return false;
    };
  }
  function stride(distance) { return distance > 155 ? 8 : distance > 120 ? 4 : distance > 65 ? 2 : 1; }
  function trunksOnly(depth, radius, projectedBranchWidth, wasReduced) {
    var nearest = depth - radius;
    // Keep nearby trees intact, and use separate thresholds to hold the current
    // detail level while the camera hovers around the transition distance.
    return nearest >= 38 && projectedBranchWidth <= nearest * (wasReduced ? 3.2 : 2.6);
  }
  function adaptiveResolution(targetFps) {
    var levels = [1, .85, .72, .60], target = 1000 / (targetFps || 60);
    var level, elapsed, frames, slow, fast, recovery;
    function clearWindow() { elapsed = frames = slow = fast = 0; }
    function reset() { level = recovery = 0; clearWindow(); }
    function sample(ms, gpuMs) {
      if (ms > 250) { clearWindow(); recovery = 0; return false; }
      elapsed += ms; frames++;
      var cpuBound = gpuMs > 0 && gpuMs < target * .65;
      if (ms > target * 1.25 && !cpuBound) slow++;
      if (ms < target * 1.08 && (!gpuMs || gpuMs < target * .85)) fast++;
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
  function gpuTimer(gl) {
    var ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    if (!ext) return {supported:false,begin:function(){},end:function(){},poll:function(){return null;}};
    var pending = [], active = null;
    function discard(query) { gl.deleteQuery(query); }
    return {
      supported:true,
      begin:function () {
        if (active || pending.length >= 4) return;
        active = gl.createQuery();
        gl.beginQuery(ext.TIME_ELAPSED_EXT,active);
      },
      end:function () {
        if (!active) return;
        gl.endQuery(ext.TIME_ELAPSED_EXT);
        pending.push(active); active = null;
      },
      poll:function () {
        if (!pending.length) return null;
        var query = pending[0];
        if (!gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE)) return null;
        pending.shift();
        var disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
        var result = disjoint ? null : gl.getQueryParameter(query,gl.QUERY_RESULT) / 1e6;
        discard(query);
        return result;
      }
    };
  }
  var api = {trunkIndex: trunkIndex, visible: visible, stride: stride, adaptiveResolution: adaptiveResolution, trunksOnly: trunksOnly, gpuTimer:gpuTimer};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ParkPerformance = api;
})(typeof window !== 'undefined' ? window : globalThis);
