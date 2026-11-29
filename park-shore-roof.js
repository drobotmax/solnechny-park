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
