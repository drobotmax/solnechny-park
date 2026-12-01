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

// The western approach ends on the through lane at the forest T-junction.
const crossing = forestTrail[3];
function fromCrossing(point) {
  const dx = point[0]-crossing[0], dz = point[1]-crossing[1], len = Math.hypot(dx,dz);
  return [dx/len,dz/len];
}
const forestJunction = {
  frame: [...crossing,routes[2].width/2,routes[1].width/2],
  through: [...fromCrossing(forestTrail[2]),...fromCrossing(forestTrail[4])],
  approach: fromCrossing(westTrail[westTrail.length-2])
};

function alongForest(point, meters) {
  const [dx,dz]=fromCrossing(point);
  return [crossing[0]+dx*meters,crossing[1]+dz*meters];
}
const forestWalk=[alongForest(forestTrail[2],46),alongForest(forestTrail[2],19),crossing,alongForest(forestTrail[4],35)];

const tours = Object.freeze({
  'east-bank': [285.87,-15.60,5.65],
  erik: [-117.62,67.15,5.55],
  forest: [116.04,189.0,6.09],
  visitors: [113.45,162.25,-.61],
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
  const pixels = cats.map(value => value & 31);
  let left = park.w, right = -1, top = park.h, bottom = -1;
  for (let row = 0; row < park.h; row++) {
    for (let col = 0; col < park.w; col++) {
      const index = row*park.w + col, cat = pixels[index];
      if (!(cats[index] & 64) || !(paved(cat) || verge(cat))) continue;
      left = Math.min(left,col);
      right = Math.max(right,col);
      top = Math.min(top,row);
      bottom = row;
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

const api = {routes,tours,benches,forestJunction,forestWalk,pavementMap,forestContactFootprints,entries,build,solid,replacesFence,replacesLamp,clearsTree};
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.ParkIsland = api;
})(typeof window !== 'undefined' ? window : globalThis);
