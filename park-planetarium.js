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
