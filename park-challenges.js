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
