// Trail centerlines follow the archived OSM ways named in docs/references/island-trails.md.
// Local furniture, surface widths and vegetation use the recorded panorama viewpoints.
(function (root) {
'use strict';

const Outing = typeof module !== 'undefined' && module.exports ? require('./park-outing.js') : root.ParkOuting;
const Water = typeof module !== 'undefined' && module.exports ? require('./park-water.js') : root.ParkWater;
const Picnic = typeof module !== 'undefined' && module.exports ? require('./park-avenue-picnic.js') : root.ParkAvenuePicnic;
const Waterfront = typeof module !== 'undefined' && module.exports ? require('./park-house-surroundings.js') : root.ParkHouseSurroundings;

const EAST = 1, FOREST = 2, WEST = 3, VERGE = 4, COBBLE = 5, ASPHALT_EDGE = 6, TILE_EDGE = 7;
const eastTrail = [[270.60,-100.80],[275.59,-86.96],[286.82,-32.71],[281.95,82.06],[277.57,172.56],
  [265.19,353.33],[243.21,451.28],[200.75,537.50],[198.30,541.80],[195.30,545.00],
  [191.90,547.05],[189.42,547.75],[174.35,548.05],[142.83,548.17],[135.39,548.32]];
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
const woodlandCrossing = [[116.51,189.64],[137.33,186.28],[172.36,183.55],[277.57,172.56]];
const routes = [
  {points:eastTrail,width:2.42,material:EAST,trim:4.1,oldSurfaces:[2,11],precise:true},
  {points:westTrail,width:4,material:WEST,trim:3.7,oldSurfaces:[3],precise:true},
  {points:forestTrail,width:5.8,material:FOREST,precise:true},
  {points:kurenApproach,width:3.2,material:COBBLE,precise:true},
  {points:[[87.84,-397.73],[109.12,-396.23],[126.45,-388.07],[185.25,-325.20],
    [191.45,-313.79],[200.75,-290.71],[214.88,-252.19],[234.77,-197.84],
    [249.27,-157.97],[270.60,-100.80]],width:4,material:EAST,precise:true},
  {points:[[219.1,-240.15],[Outing.dock.x,Outing.dock.z]],width:Outing.dock.width,material:EAST,precise:true,connector:true},
  // The park approach and bridge ramp meet the shore road at the same OSM node.
  {points:[[108.79,-245.61],[120.79,-251.66],[126.29,-254.42],[191.45,-313.79]],
    width:4,material:EAST,precise:true},
  {points:[[191.45,-313.79],[225.53,-342.81]],width:5,material:EAST,precise:true},
  // OSM 161406973 crosses the forest trail and reaches the east-bank path.
  {points:[[14.31,-72.32],[82.12,-81.27],[146.64,-87.6],[270.60,-100.80]],width:4,material:FOREST,precise:true},
  {points:Picnic.axis,width:9,material:FOREST,precise:true},
  {points:[[77,-107],[81.37,-86.45],[82.12,-81.27]],width:3.2,material:FOREST,precise:true},
  {points:[[54.10,471.90],[52.96,451.79],[51.41,440.94],[49.50,432.12],[50.99,418.27],
    [52.30,409.15],[53.29,389.20],[55.20,377.96],[57.13,365.47]],width:2.6,material:COBBLE,precise:true},
  {points:[[130.51,505.50],[135.39,548.32],[133.72,558.05],[130.27,567.25],[125.52,579.91]],
    width:3,material:COBBLE,precise:true},
  {points:[[135.39,548.32],[127.31,549],[118.91,548.60],[110.03,545.25],[102.95,538.66],
    [91.95,524.25],[86.85,516.98],[82.47,511.30]],width:2.6,material:COBBLE,precise:true},
  {points:[[130.27,567.25],[128.36,562.26],[120.76,555.47],[113.94,549.53],[110.03,545.25]],
    width:2.3,material:COBBLE,precise:true},
  {points:woodlandCrossing,width:3,material:FOREST,precise:true},
  {points:[[142.1,-145],[142.9,-128],[146.64,-87.6]],width:4,material:FOREST,precise:true},
  {points:[[146.64,-87.6],[148.33,-82.06],[172.36,183.55]],width:3,material:FOREST,precise:true},
  {points:[[120.72,299.76],[104.99,300.38],[77.86,301.52],[68.21,302.51],[34.46,332.88]],width:4,material:FOREST,precise:true},
  {points:[[104.99,300.38],[89.65,325.49],[81.11,338.21],[57.13,365.47],kurenApproach[0]],
    width:3.2,material:COBBLE,precise:true}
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

function removeForestPaving(cats, park) {
  const {w,h,mpp}=park, seen=new Uint8Array(cats.length);
  const patches=[];
  const maxArea=Math.ceil(760/(mpp*mpp));
  for(let row=1;row<h-1;row++)for(let col=1;col<w-1;col++){
    const seed=row*w+col;
    if(seen[seed]||(cats[seed]&95)!==75)continue;
    const cells=[seed];seen[seed]=1;
    let woods=0,land=0,fixtures=0;
    for(let i=0;i<cells.length;i++){
      const index=cells[i],u=index%w,v=Math.floor(index/w);
      for(const [x,z] of [[u-1,v],[u+1,v],[u,v-1],[u,v+1]]){
        if(x<0||x>=w||z<0||z>=h)continue;
        const n=z*w+x,kind=cats[n]&31;
        if((cats[n]&95)===75){
          if(!seen[n]){seen[n]=1;cells.push(n);}
          continue;
        }
        land++;
        if(kind===8)woods++;
        if(kind===5||kind===12||kind===7)fixtures++;
      }
    }
    if(cells.length<=maxArea&&woods>=land*.46&&fixtures<land*.08)patches.push(cells);
  }
  for(const cells of patches)for(const i of cells)cats[i]=(cats[i]&~31)|8;
  return patches.length;
}

function inEasternForestGlade(park,x,z){
  const px=park.x0+(x+.5)*park.mpp,pz=park.z0+(z+.5)*park.mpp;
  return px>=224&&px<=263&&pz>=287&&pz<=345;
}
function removeDetachedPaving(cats, park) {
  const {w,h,mpp}=park, seen=new Uint8Array(cats.length);
  const maxArea=Math.ceil(760/(mpp*mpp)), patches=[];
  function tile(index){
    const value=cats[index]&95;
    return value===66||value===75;
  }
  for(let z=1;z<h-1;z++)for(let x=1;x<w-1;x++){
    const seed=z*w+x;
    if(seen[seed]||!tile(seed))continue;
    const cells=[seed];seen[seed]=1;
    let woods=0,lawn=0,shore=0,wall=0,other=0,connection=false;
    for(let i=0;i<cells.length;i++){
      const index=cells[i],u=index%w,v=Math.floor(index/w);
      for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
        if((!dx&&!dz)||u+dx<0||u+dx>=w||v+dz<0||v+dz>=h)continue;
        const n=index+dz*w+dx,kind=cats[n]&31;
        if(tile(n)){
          if(!seen[n]){seen[n]=1;cells.push(n);}
          continue;
        }
        if(kind===1)lawn++;
        else if(kind===8)woods++;
        else if(paved(kind))connection=true;
        else if(kind===4)shore++;
        else if(kind===5)wall++;
        else other++;
      }
    }
    const natural=woods+lawn;
    const forestGlade=inEasternForestGlade(park,x,z)&&woods>natural*.75;
    const ordinary=!shore&&!wall&&(cells.length<=maxArea||forestGlade&&cells.length<=Math.ceil(900/(mpp*mpp)));
    const sx=park.x0+(x+.5)*mpp,sz=park.z0+(z+.5)*mpp;
    const northShore=sx>=125&&sx<=180&&sz>=-391&&sz<=-336;
    const creekShore=sx>=-16&&sx<=13&&sz>=427&&sz<=451;
    const fringe=(northShore||creekShore)&&cells.length<=Math.ceil(105/(mpp*mpp))&&natural>=shore+wall;
    if(!connection&&(ordinary||fringe)&&natural>0&&other===0)
      patches.push({cells,surface:woods>lawn?8:1});
  }
  for(const {cells,surface} of patches)for(const i of cells)cats[i]=(cats[i]&~31)|surface;
  // These two narrow verges are next to continuous modeled roads.
  // Some raster tiles are attached to a distant plaza by a one-cell strip.
  for(const [x0,z0,x1,z1,understory,limit] of [
    [135,-373,150,-359,1,z=>141.5+.94*(z+372)],
    [-14,432,22,452,8,z=>-9+1.83*(z-430)]
  ]){
    const bounds=trailBounds(park,[x0,z0],[x1,z1],0);
    for(let row=bounds.minRow;row<=bounds.maxRow;row++)for(let col=bounds.minCol;col<=bounds.maxCol;col++){
      const x=park.x0+(col+.5)*mpp,z=park.z0+(row+.5)*mpp,i=row*w+col;
      if(x>=x0&&x<=x1&&z>=z0&&z<=z1&&x<limit(z)&&tile(i))cats[i]=(cats[i]&~31)|understory;
    }
  }
  return patches.length;
}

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
  const data = new Uint8Array(w*h), precise=new Uint8Array(w*h), style=new Uint8Array(w*h);

  // The centerlines define the continuous edge. The category map still drives collisions.
  for (const {points,width,material,trim,oldSurfaces,precise:managed} of routes) {
    const half = width/2, range = Math.max(trim??half+1,managed?half+3.1:0);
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
          if(managed&&distance<range){
            const value=encodeDistance(half-distance);
            if(value>precise[field]||(value===precise[field]&&material===FOREST)){
              precise[field]=value;style[field]=material;
            }
          }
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
  return {pixels,data,precise,style,w,h,x0:park.x0+left*park.mpp,z0:park.z0+top*park.mpp};
}

function curbField(cats, park, pavement, Geometry, heightAt) {
  const {w,h,x0,z0}=pavement,step=park.mpp;
  const left=Math.round((x0-park.x0)/step),top=Math.round((z0-park.z0)/step);
  const source=new Uint8Array(w*h), horizontal=new Uint8Array(w*h*3), data=new Uint8Array(w*h*4);
  const weights=[1,4,6,4,1],restore=new Uint8Array(w*h);
  const reach=Math.ceil(4.5/step),axes=[[1,0],[0,1],[1,1],[1,-1]];
  function approach(x,z,dx,dz){
    for(let k=1;k<=reach;k++){
      const u=x+k*dx,v=z+k*dz;
      if(u<0||u>=w||v<0||v>=h)return 0;
      const map=(v+top)*park.w+u+left;
      if(!paved(cats[map]&31))return 0;
      const quality=pavement.precise[v*w+u];
      if(quality>=128)return 1;
      if(quality===0)return 2;
    }
    return 0;
  }
  for(let z=0;z<h;z++)for(let x=0;x<w;x++){
    const i=z*w+x,map=(z+top)*park.w+x+left,cat=cats[map]&31,trail=pavement.pixels[map]>>5;
    if(!(cats[map]&64)||(!paved(cat)&&!verge(cat)))continue;
    const painted=trail>0&&trail<6&&trail!==VERGE;
    const authoredJunction=cat===9||(cat===11&&trail!==EAST)||(trail===EAST&&cat===3)||
      (trail===WEST&&cat===2)||(trail===COBBLE&&cat===3);
    let quality=pavement.precise?.[i];
    if(quality>0&&quality<128&&(cat===3||cat===9)&&axes.some(([dx,dz])=>{
      const a=approach(x,z,dx,dz),b=approach(x,z,-dx,-dz);
      return a+b===3;
    })){
      restore[i]=1;
      quality=0;
    }
    const hard=restore[i]||(quality?quality>=128:painted&&!authoredJunction?pavement.data[i]>=128:paved(cat)&&trail!==VERGE);
    const material=restore[i]?(cat===2||cat===11?COBBLE:FOREST):quality?pavement.style[i]:trail;
    source[i]=!hard?1:material===COBBLE||(!quality&&!painted&&(cat===2||cat===11))?2:3;
  }
  // Close small raster holes in otherwise continuous pavement, including fixture footprints.
  const filled=[];
  for(let z=1;z<h-1;z++)for(let x=1;x<w-1;x++){
    const i=z*w+x,map=(z+top)*park.w+x+left,cat=cats[map]&31;
    if(source[i]>=2||(!source[i]&&cat!==5&&cat!==12&&cat!==13))continue;
    const neighbours=[i-1,i+1,i-w,i+w,i-w-1,i-w+1,i+w-1,i+w+1].map(n=>source[n]);
    const hard=neighbours.filter(kind=>kind>=2).length;
    if(hard<6||!((neighbours[0]>=2&&neighbours[1]>=2)||(neighbours[2]>=2&&neighbours[3]>=2)))continue;
    filled.push([i,neighbours.filter(kind=>kind===3).length>=hard*.5?3:2]);
  }
  for(const [i,kind] of filled)source[i]=kind;
  for(let z=0;z<h;z++)for(let x=0;x<w;x++){
    const i=(z*w+x)*3;
    let valid=0,hard=0,asphalt=0;
    for(let k=-2;k<=2;k++){
      const weight=weights[k+2],kind=source[z*w+Math.max(0,Math.min(w-1,x+k))];
      if(kind)valid+=weight;
      if(kind>=2)hard+=weight;
      if(kind===3)asphalt+=weight;
    }
    horizontal[i]=valid;horizontal[i+1]=hard;horizontal[i+2]=asphalt;
  }
  for(let z=0;z<h;z++)for(let x=0;x<w;x++){
    const index=z*w+x,i=index*4;
    let valid=0,hard=0,asphalt=0;
    for(let k=-2;k<=2;k++){
      const offset=(Math.max(0,Math.min(h-1,z+k))*w+x)*3,weight=weights[k+2];
      valid+=horizontal[offset]*weight;
      hard+=horizontal[offset+1]*weight;
      asphalt+=horizontal[offset+2]*weight;
    }
    const quality=!restore[index]&&source[index]&&pavement.precise?.[index];
    data[i]=quality||(valid?Math.round(hard/valid*255):0);
    data[i+1]=hard?Math.round(asphalt/hard*255):0;
    data[i+2]=source[index]?255:0;
    data[i+3]=quality?Math.round(pavement.style[index]*255/7):0;
  }
  // The straight route footprint can cut a thin raster neck that used to
  // connect a stray tile patch. Check the visible surface before outlining it.
  const visited=new Uint8Array(w*h),limit=Math.ceil(90/(step*step));
  let retired=0;
  for(let z=1;z<h-1;z++)for(let x=1;x<w-1;x++){
    const seed=z*w+x;
    if(visited[seed]||!source[seed]||data[seed*4]<128)continue;
    const cells=[seed];visited[seed]=1;
    let protectedSurface=false;
    for(let i=0;i<cells.length;i++){
      const index=cells[i],u=index%w,v=Math.floor(index/w);
      const cat=cats[(v+top)*park.w+u+left]&31;
      if(pavement.precise?.[index]>=128||cat===3||cat===9||u===0||u===w-1||v===0||v===h-1)
        protectedSurface=true;
      for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
        if((!dx&&!dz)||u+dx<0||u+dx>=w||v+dz<0||v+dz>=h)continue;
        const next=index+dz*w+dx;
        if(!source[next]){protectedSurface=true;continue;}
        if(!visited[next]&&data[next*4]>=128){visited[next]=1;cells.push(next);}
      }
    }
    if(!protectedSurface&&cells.length<=limit){
      for(const index of cells)data[index*4]=100;
      retired++;
    }
  }
  const sectors=new Map(),edgesByPoint=new Map(),segments=[];
  const field=(x,z)=>data[(Math.max(0,Math.min(h-1,z))*w+Math.max(0,Math.min(w-1,x)))*4];
  function edgePoint(a,b,va,vb){
    const t=(127.5-va)/(vb-va);
    const x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t;
    const gradient=(u,v)=>[field(u+1,v)-field(u-1,v),field(u,v+1)-field(u,v-1)];
    const p=gradient(...a),q=gradient(...b),nx=p[0]+(q[0]-p[0])*t,nz=p[1]+(q[1]-p[1])*t;
    const length=Math.hypot(nx,nz)||1;
    return [x0+(x+.5)*step,z0+(z+.5)*step,nx/length,nz/length];
  }
  function strip(a,b){
    const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
    if(length<.012)return;
    if((a[2]+b[2])*dz-(a[3]+b[3])*dx>0)[a,b]=[b,a];
    const x=(a[0]+b[0])/2,z=(a[1]+b[1])/2;
    if(Outing.dockPlantClearance(x,z,.55)||Water.cell(park,cats,x,z)===4)return;
    const inset=.003/length;
    const endA=a,endB=b;
    a=a.map((v,i)=>v+(endB[i]-v)*inset);
    b=b.map((v,i)=>v+(endA[i]-v)*inset);
    const tx=Math.floor(x/48),tz=Math.floor(z/48),key=tx+','+tz;
    if(!sectors.has(key))sectors.set(key,{g:new Geometry(),cx:(tx+.5)*48,cz:(tz+.5)*48});
    const {g}=sectors.get(key);
    const at=(p,offset,y)=>{
      const x=p[0]+p[2]*offset,z=p[1]+p[3]*offset;
      return [x,heightAt(x,z)+y,z];
    };
    const grain=.96+.07*noise(Math.floor((x*.73+z*.92)/.74));
    const top=[.66,.643,.592].map(v=>v*grain),face=[.50,.487,.434];
    g.quad(at(a,-.045,.006),at(a,.075,.006),at(b,.075,.006),at(b,-.045,.006),top,1);
    g.quad(at(a,.075,.006),at(a,.097,.001),at(b,.097,.001),at(b,.075,.006),face,1);
    g.quad(at(b,-.045,.006),at(b,-.065,.001),at(a,-.065,.001),at(a,-.045,.006),face,1);
  }
  for(let z=0;z<h-1;z++)for(let x=0;x<w-1;x++){
    const i=z*w+x,indices=[i,i+1,i+w+1,i+w];
    if(indices.some(v=>!source[v]))continue;
    const values=indices.map(v=>data[v*4]);
    if(values.every(v=>v<128)||values.every(v=>v>=128))continue;
    const corners=[[x,z],[x+1,z],[x+1,z+1],[x,z+1]],edges=[];
    for(let j=0;j<4;j++){
      const k=(j+1)%4;
      if((values[j]>=128)!==(values[k]>=128))edges.push(edgePoint(corners[j],corners[k],values[j],values[k]));
    }
    if(edges.length===2)connect(edges[0],edges[1]);
    else if(edges.length===4){
      const center=values.reduce((sum,v)=>sum+v,0)/4>=128;
      const offset=center===(values[0]>=128)?0:1;
      connect(edges[offset],edges[offset+1]);
      connect(edges[(offset+2)%4],edges[(offset+3)%4]);
    }
  }
  function connect(a,b){
    const keys=[a,b].map(p=>p.slice(0,2).map(v=>v.toFixed(5)).join(','));
    const index=segments.push({points:[a,b],keys})-1;
    for(const key of keys){
      if(!edgesByPoint.has(key))edgesByPoint.set(key,[]);
      edgesByPoint.get(key).push(index);
    }
  }
  function simplify(points,first,last,result){
    const nearPoint=points[first][0]>180&&points[first][0]<224&&points[first][1]>522&&points[first][1]<553;
    let farthest=-1,distance=nearPoint?.28:.84;
    for(let i=first+1;i<last;i++){
      const gap=distanceToSegment(...points[i].slice(0,2),points[first],points[last]);
      if(gap>distance){farthest=i;distance=gap;}
    }
    if(farthest===-1){result.push(points[last]);return;}
    simplify(points,first,farthest,result);
    simplify(points,farthest,last,result);
  }
  const outlined=new Uint8Array(segments.length),edgeDistance=new Float32Array(w*h).fill(Infinity);
  let chains=0,straightSegments=0;
  function follow(start,key){
    const points=[];
    let next=start;
    while(next!==undefined&&!outlined[next]){
      outlined[next]=1;
      const {points:ends,keys}=segments[next],a=keys[0]===key?0:1;
      if(!points.length)points.push(ends[a]);
      points.push(ends[1-a]);
      key=keys[1-a];
      next=edgesByPoint.get(key).find(i=>!outlined[i]);
    }
    if(points.length<2)return;
    chains++;
    const outline=[points[0]];
    const last=points.length-1;
    if(points[0][0]===points[last][0]&&points[0][1]===points[last][1]&&last>2){
      const middle=Math.floor(last/2);
      simplify(points,0,middle,outline);
      simplify(points,middle,last,outline);
    }else simplify(points,0,last,outline);
    for(let i=1;i<outline.length;i++)drawEdge(outline[i-1],outline[i]);
  }
  function drawEdge(a,b){
    const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
    if(length<.012)return;
    straightSegments++;
    const sign=(a[2]+b[2])*(-dz)+(a[3]+b[3])*dx>=0?1:-1;
    const nx=-dz/length*sign,nz=dx/length*sign;
    const bounds=trailBounds({w,h,mpp:step,x0,z0},a,b,.84+step);
    for(let z=bounds.minRow;z<=bounds.maxRow;z++)for(let x=bounds.minCol;x<=bounds.maxCol;x++){
      const index=z*w+x,px=x0+(x+.5)*step-a[0],pz=z0+(z+.5)*step-a[1];
      if(!source[index])continue;
      const along=(px*dx+pz*dz)/length,side=px*nx+pz*nz;
      if(along<-.05||along>length+.05||Math.abs(side)>=Math.min(edgeDistance[index],.84+step))continue;
      edgeDistance[index]=Math.abs(side);
      data[index*4]=Math.round(255*Math.max(0,Math.min(1,.5+side/(2*step))));
      if(source[index]===3||data[index*4+1]>92)data[index*4+1]=255;
    }
    const blocks=Math.ceil(length/.84);
    const at=t=>[a[0]+dx*t,a[1]+dz*t,nx,nz];
    for(let i=0;i<blocks;i++)strip(at(i/blocks),at((i+1)/blocks));
  }
  for(const [key,attached] of edgesByPoint)if(attached.length===1)follow(attached[0],key);
  for(let i=0;i<segments.length;i++)if(!outlined[i])follow(i,segments[i].keys[0]);
  const meshes=[];
  for(const {g,cx,cz} of sectors.values()){
    const data=new Float32Array(g.data),center=[cx,.3,cz];
    let radius=0;
    for(let i=0;i<data.length;i+=10)radius=Math.max(radius,Math.hypot(data[i]-cx,data[i+1]-.3,data[i+2]-cz));
    if(data.length)meshes.push({data,center,radius,n:data.length/10});
  }
  return {data,meshes,retired,chains,straightSegments,rasterSegments:segments.length};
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
const benchLane=[forestTrail[2],forestTrail[3]];
const laneAngle=Math.atan2(benchLane[1][0]-benchLane[0][0],benchLane[0][1]-benchLane[1][1]);
const benchSlots=[[158.32,1],[139.85,-1]].map(([z,side])=>{
  const t=(z-benchLane[0][1])/(benchLane[1][1]-benchLane[0][1]);
  return {side,center:onSegment(...benchLane,t),bench:onSegment(...benchLane,t,side*3.77)};
});
const benches=benchSlots.map(({side,bench})=>[...bench,laneAngle+side*Math.PI/2]);
const benchApproaches=benchSlots.map(({center})=>[center]);
const benchPosts = [-.65,.65], benchFeet = [-.21,.20];
const gateAt = [8.48,404.64];
const gateFrame = frame(...gateAt,.414);
const planetFence = [[43.27,11.29],[41.35,16.37]];
const binAt = [-124.25,64.3];
const forestBinAt = [120.86,174.12];

const fieldGrass = [[.36,.45,.19],[.44,.50,.25],[.48,.49,.24],[.31,.40,.16]];
const reedMaterial=31; // 25–30 belong to the evening waterfront lamps.
const shoreReedColors = [[.52,.40,.232],[.65,.53,.33],[.71,.60,.39],[.57,.48,.289]];
const cattailColors = [[.49,.42,.25],[.52,.46,.29],[.57,.48,.28],[.44,.40,.22]];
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

function reeds(g, x, z, seed, count, shore, bank) {
  for (let i=0;i<count;i++) {
    const n=seed*79+i, angle=noise(n+35)*Math.PI*2;
    const advance=bank?(i%3)*.44:0;
    let a=x+(noise(n+2)-.5)*(shore?1.32:1.5)+(bank?.dx||0)*advance;
    let b=z+(noise(n+5)-.5)*(shore?1.4:1.7)+(bank?.dz||0)*advance;
    const ux=Math.cos(angle),uz=Math.sin(angle);
    if(!shore){
      const h=.16+.35*noise(n),color=fieldGrass[i%4];
      g.tri([a-ux*.041,0,b-uz*.041],[a+ux*.041,0,b+uz*.041],[a+uz*.09,h,b-ux*.09],color,16);
      g.tri([a,.008,b],[a-uz*.041,.01,b+ux*.041],[a-ux*.09,h*.86,b-uz*.09],color,16);
      if(i%13===0){
        const y=h*.83,petal=i%2?[.84,.82,.66]:[.71,.60,.23],p=[a-ux*.09,y,b-uz*.09];
        g.tri(p,[p[0]-.05,y+.025,p[2]+.027],[p[0]+.05,y+.032,p[2]+.027],petal,16);
        g.tri(p,[p[0]+.023,y+.05,p[2]-.039],[p[0]-.023,y+.044,p[2]-.026],petal,16);
      }
      continue;
    }
    let base=bank?bank.at(a,b):-.12;
    if(bank&&base<Water.LEVEL+.035&&!bank.aquatic){
      a-=bank.dx*.7;b-=bank.dz*.7;
      base=bank.at(a,b);
    }
    if(Outing.dockPlantClearance(a,b,.38))continue;
    const firstVertex=g.data.length;
    const cattail=noise(n+91)<.037, h=.74+1.04*noise(n), lean=.08+.21*noise(n+7);
    const material=reedMaterial,color=(cattail?cattailColors:shoreReedColors)[i%4];
    const stem=(t,side=0)=>[a+ux*side+uz*lean*t*t,-.12+(h+.12)*t,b+uz*side-ux*lean*t*t];
    const middle=.53, width=cattail?.021:.015;
    g.quad(stem(0,-width),stem(0,width),stem(middle,width*.7),stem(middle,-width*.7),color,material);
    g.quad(stem(middle,-width*.7),stem(middle,width*.7),stem(1,width*.39),stem(1,-width*.39),color,material);
    for(const side of [-1,1]){
      const root=stem(side<0?.35:.59);
      const flex=.15+.19*noise(n+11+side), drop=cattail?.23:.12;
      const bend=[root[0]+ux*side*flex*.51,root[1]+.14,root[2]+uz*side*flex*.51];
      const tip=[root[0]+ux*side*flex,root[1]+drop,root[2]+uz*side*flex];
      const wing=cattail?.036:.024;
      g.tri(root,[bend[0]+uz*wing,bend[1],bend[2]-ux*wing],tip,color,material);
      g.tri(root,tip,[bend[0]-uz*wing,bend[1]+.009,bend[2]+ux*wing],color,material);
    }
    const tip=stem(.94);
    if(cattail){
      g.beam(tip,[tip[0]+uz*.03,tip[1]+.24,tip[2]-ux*.03],.031,[.31,.184,.098],material,5);
    }else if(noise(n+71)<.38){
      const head=[tip[0]+uz*.11,tip[1]+.25,tip[2]-ux*.11];
      for(const side of [-1,0,1]){
        const spread=.052+.025*noise(n+side+16);
        const edge=[tip[0]+ux*side*spread+uz*spread,tip[1]+.12-.027*side,tip[2]+uz*side*spread-ux*spread];
        const pin=[tip[0]+uz*.018,tip[1]+.045,tip[2]-ux*.018];
        g.tri(tip,edge,head,[.59,.43,.269],material);
        g.tri(pin,[edge[0]+uz*.032,edge[1]+.023,edge[2]-ux*.032],head,[.69,.55,.365],material);
      }
    }
    for(let j=firstVertex+1;j<g.data.length;j+=10)g.data[j]=base+(g.data[j]+.12)*1.5-.015;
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

function shoreReeds(park, cats, place) {
  const step = 1.65, edge = 6;
  const nearWater = Array.from({length:8}, (_, k) => [Math.cos(k*Math.PI/4), Math.sin(k*Math.PI/4)]);
  const natural = (x,z) => [1,8,10].includes(cellAt(cats,park,x,z));
  const reedGround = (x,z) => [1,4,6,8,10].includes(cellAt(cats,park,x,z));
  const pier = Waterfront.pier,beach=Water.beachLayout(park,cats),{at}=Water.bankProfile(park,cats);
  for (let row = 0; row*step < park.h*park.mpp - 2*edge; row++) {
    for (let col = 0; col*step < park.w*park.mpp - 2*edge; col++) {
      const seed = row*1103 + col;
      const x = park.x0 + edge + (col + noise(seed + 27))*step;
      const z = park.z0 + edge + (row + noise(seed + 39))*step;
      const corner = x>215&&x<270&&z>-365&&z< -248;
      const plantable = corner?reedGround:natural;
      const patch = noise(Math.floor(row/6)*439 + Math.floor(col/6) + 108);
      if (!corner && noise(seed + 83) > .16 + .76*patch*patch) continue;
      if (!plantable(x,z) || Math.hypot(x - pier.x,z - pier.z) < 7 ||
          Math.hypot(x-Outing.dock.x,z-Outing.dock.z)<7 || Outing.dockPlantClearance(x,z,1.05)) continue;
      const inWater=cellAt(cats,park,x,z)===4;
      const direction=corner&&inWater?nearWater.find(([dx,dz])=>
        cellAt(cats,park,x-dx*2,z-dz*2)!==4&&cellAt(cats,park,x-dx*5,z-dz*5)!==4):
        nearWater.find(([dx,dz]) => cellAt(cats,park,x + dx*2,z + dz*2) === 4 &&
          cellAt(cats,park,x + dx*5,z + dz*5) === 4);
      if(!direction)continue;
      const colAt=Math.floor((x-park.x0)/park.mpp),rowAt=Math.floor((z-park.z0)/park.mpp);
      const sand=beach.get(rowAt);
      if(!corner&&sand&&colAt>=sand[0]-1&&colAt<=sand[1])continue;
      if (![-.6,.6].every(dx => [-.6,.6].every(dz => plantable(x + dx,z + dz)))) continue;
      place('reeds',[x,z],seed,3*(21 + Math.floor(15*noise(seed + 67))),true,{at,dx:direction[0],dz:direction[1],aquatic:corner});
    }
  }
}

function entries(park, cats) {
  const sectors = new Map();
  function add(x, z, kind, ...args) {
    const size = kind==='reeds'&&args[4] ? 24 : 48;
    const col = Math.floor(x/size), row = Math.floor(z/size), id = (size===24?'shore-reeds:':'island:') + col + ':' + row;
    if (!sectors.has(id)) sectors.set(id,{id,kind:'islandDetail',cx:(col + .5)*size,cz:(row + .5)*size,parts:[]});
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

  shoreReeds(park,cats,place);
  const grassyEdges = [[eastTrail[2],eastTrail[3]],[eastTrail[4],eastTrail[5]],
    [eastTrail[9],eastTrail[12]],[westTrail[13],westTrail[14]]];
  grassyEdges.forEach(([a,b], index) => {
    const count = Math.ceil(Math.hypot(b[0] - a[0],b[1] - a[1])/2.25);
    for (let i = 0; i < count; i++) {
      for (const side of [-1,1]) {
        const seed = index*200 + i*2 + side, edge = index === 3 ? 3.4 : 2.07;
        const pos = onSegment(a,b,(i + noise(seed))/count,side*(edge + 1.07*noise(seed + 17)));
        const cat = cellAt(cats,park,...pos);
        if ((cat === 1 || cat === 8) && !Outing.dockPlantClearance(...pos,1)) place('reeds',pos,seed,14,false);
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

const api = {reedMaterial,routes,tours,benches,benchApproaches,forestJunction,forestWalk,removeForestPaving,removeDetachedPaving,pavementMap,curbField,forestContactFootprints,entries,build,solid,replacesFence,replacesLamp,clearsTree};
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.ParkIsland = api;
})(typeof window !== 'undefined' ? window : globalThis);
