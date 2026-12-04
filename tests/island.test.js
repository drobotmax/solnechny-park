const { test } = require('node:test');
const assert = require('node:assert/strict');
const Island = require('../park-island.js');
const Meshes = require('../park-meshes.js');
const park = require('../park/park.json');

function indexAt(x, z) {
  return Math.floor((z - park.z0) / park.mpp)*park.w + Math.floor((x - park.x0) / park.mpp);
}

test('island materials preserve the category and reachability of the original ground', () => {
  const cat = new Uint8Array(park.w*park.h);
  const cases = [
    [285.87,-15.6,66,1], [115.9,187.7,98,2], [-121.35,61.78,67,3],
    [283.15,-15.6,75,4], [12,409.94,66,5], [285.87,-17.6,68,0],
    [285.87,-19.6,77,0], [285.87,-21.6,2,0], [0,0,72,0]
  ];
  for (const [x,z,value] of cases) cat[indexAt(x,z)] = value;
  const before = cat.slice();
  const {pixels:image} = Island.pavementMap(cat,park);
  assert.deepEqual(cat,before);
  for (const [x,z,value,style] of cases) {
    const index = indexAt(x,z);
    assert.equal(cat[index],value);
    assert.equal(image[index] & 31,value & 31);
    assert.equal(image[index] >> 5,style);
  }
});

function sampleDistance(field, mpp, px, pz) {
  const u = (px-field.x0)/mpp-.5, v = (pz-field.z0)/mpp-.5;
  const col=Math.floor(u), row=Math.floor(v), fx=u-col, fz=v-row;
  const i=row*field.w+col, data=field.data;
  const top=data[i]*(1-fx)+data[i+1]*fx;
  const bottom=data[i+field.w]*(1-fx)+data[i+field.w+1]*fx;
  return 2*(top*(1-fz)+bottom*fz)/255-1;
}

test('each calibrated trail uses its continuous width through the terrain grid', () => {
  for (const route of Island.routes.filter(route=>!route.connector)) {
    const segments=route.points.slice(1).map((b,i)=>[route.points[i],b]);
    const lengthOf=([a,b])=>Math.hypot(b[0]-a[0],b[1]-a[1]);
    const [a,b]=segments.reduce((longest,segment)=>lengthOf(segment)>lengthOf(longest)?segment:longest);
    const x=(a[0]+b[0])/2, z=(a[1]+b[1])/2;
    const length=Math.hypot(b[0]-a[0],b[1]-a[1]), nx=(b[1]-a[1])/length, nz=(a[0]-b[0])/length;
    const grid={x0:x-7.13,z0:z-6.24,mpp:.4,w:36,h:31};
    const field=Island.pavementMap(new Uint8Array(grid.w*grid.h).fill(72),grid);
    for(const side of [-1,1])for(const offset of [-.25,0,.25]){
      const d=side*(route.width/2+offset);
      assert(Math.abs(sampleDistance(field,grid.mpp,x+nx*d,z+nz*d)+offset)<.035,route.material);
    }
  }
});

test('the distance field respects water and ground outside the park', () => {
  const route=Island.routes.find(({material}) => material === 2);
  const [a,b] = route.points.slice(2,4);
  const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2;
  const grid = {x0:x - 6.15,z0:z - 4.08,mpp:.4,w:32,h:24};
  const cats = new Uint8Array(grid.w * grid.h).fill(72);
  const water = [12,10], outsidePark = [16,11];
  cats[water[1] * grid.w + water[0]] = 68;
  cats[outsidePark[1] * grid.w + outsidePark[0]] = 8;
  const original = cats.slice();
  const field = Island.pavementMap(cats,grid);
  assert.deepEqual(cats,original);
  for (const [col,row] of [water,outsidePark]) {
    const distance = sampleDistance(field,grid.mpp,grid.x0+(col+.5)*grid.mpp,grid.z0+(row+.5)*grid.mpp);
    assert(Math.abs(distance + 1) < 1e-9);
  }
});

test('pedestrians have room to pass on the paved forest trail', () => {
  const [x,z,halfWidth]=Island.forestJunction.frame;
  const [northX,northZ,southX,southZ]=Island.forestJunction.through;
  for (const [px,pz] of Island.forestWalk) {
    const offset=pz<z ? (px-x)*northZ-(pz-z)*northX : (px-x)*southZ-(pz-z)*southX;
    assert(Math.abs(offset)+.82+.28 <= halfWidth,'passing lane and body must fit on the asphalt');
  }
});

test('an asphalt road and a tiled path share a crossing without a verge through the junction', () => {
  const grid={x0:-5,z0:-100,mpp:.4,w:25,h:25};
  const cats=new Uint8Array(grid.w*grid.h).fill(65);
  for(let row=9;row<=15;row++)for(let col=1;col<24;col++)cats[row*grid.w+col]=67;
  for(let row=0;row<12;row++)for(let col=9;col<=15;col++)cats[row*grid.w+col]=66;
  const field=Island.pavementMap(cats,grid);
  assert.equal(field.pixels[10*grid.w+12]>>5,0);
  assert.equal(field.pixels[12*grid.w+12]>>5,0);
  assert.equal(field.data[10*grid.w+12],255);
  assert.equal(field.data[12*grid.w+12],255);
  assert.equal(field.pixels[15*grid.w+8]>>5,6);
  assert.equal(field.pixels[16*grid.w+8]>>5,6);
  assert(field.data[15*grid.w+8]>127 && field.data[16*grid.w+8]<127);
});

test('authored island obstacles leave the trail, planter gaps and bridge approach open', () => {
  for (const point of [[115.82,185.39],[8.48,404.64],[-119.05,56.67],[164.22,550.68]]) {
    assert(Island.solid(...point,.29));
  }
  for (const point of [[114.83,185.52],[116.81,185.25],[-14.16,432.42], ...Object.values(Island.tours)]) {
    assert(!Island.solid(point[0],point[1],.29));
  }
});

test('dense reeds follow the north-east corner almost to the pier', () => {
  const grid={x0:200,z0:-370,w:200,h:320,mpp:.4};
  const cats=new Uint8Array(grid.w*grid.h).fill(65);
  for(let row=0;row<grid.h;row++){
    const z=grid.z0+(row+.5)*grid.mpp,shore=245-.12*(z+350);
    for(let col=0;col<grid.w;col++)if(grid.x0+(col+.5)*grid.mpp>shore)cats[row*grid.w+col]=68;
  }
  const reeds=Island.entries(grid,cats).flatMap(entry=>entry.parts)
    .filter(part=>part[0]==='reeds'&&part[5]===true&&part[1]>215&&part[1]<270&&part[2]>-365&&part[2]<-248);
  for(let z=-350;z<-250;z+=10){
    assert(reeds.some(part=>part[2]>=z&&part[2]<z+10),`missing reed bed around z=${z}`);
  }
  assert(reeds.every(part=>part[2]<-248));
  assert(reeds.every(part=>part[4]>=63),'the whole corner keeps the established reed density');
  const aquatic=reeds.filter(part=>{
    const col=Math.floor((part[1]-grid.x0)/grid.mpp),row=Math.floor((part[2]-grid.z0)/grid.mpp);
    return (cats[row*grid.w+col]&31)===4;
  });
  assert(aquatic.length>0,'the reed bed continues several metres into the water');
  assert(aquatic.every(part=>part[6].aquatic));
  const mesh=Meshes.build({kind:'islandDetail',parts:[aquatic[0]]});
  assert(Array.from(mesh.data).filter((_,i)=>i%10===1).some(y=>y<-.4),'aquatic stems keep their roots on the bottom');
});

test('the panorama furniture and vegetation build into bounded stream sectors', () => {
  const raster = new Uint8Array(park.w*park.h).fill(72);
  const entries = Island.entries(park,raster);
  assert.equal(new Set(entries.map(entry => entry.id)).size,entries.length);
  const parts = new Set(entries.flatMap(entry => entry.parts.map(([part]) => part)));
  for (const part of ['reeds','planter','gate','speedHump','bracedPole','timberGrid','fencePanel','wire'])
    assert(parts.has(part),part);
  for (const entry of entries) {
    const mesh = Meshes.build(entry);
    assert(mesh.data.every(Number.isFinite));
    assert(mesh.n > 0 && mesh.n < 25000,entry.id);
    assert(mesh.radius < 55,entry.id);
  }
});

test('concrete edging follows the smoothed park surface and stays out of paved junction mouths',()=>{
  const grid={x0:400,z0:-630,mpp:.4,w:24,h:24},cats=new Uint8Array(24*24).fill(65);
  for(let row=8;row<=16;row++)for(let col=0;col<24;col++)cats[row*24+col]=67;
  for(let row=0;row<12;row++)for(let col=9;col<=15;col++)cats[row*24+col]=66;
  cats[5*24+3]=66;
  const pavement=Island.pavementMap(cats,grid);
  const curb=Island.curbField(cats,grid,pavement,Meshes.Geometry,()=>0);
  assert(curb.data[(5*24+3)*4]<128,'a lone tile on grass is removed from the visible surface');
  assert(curb.data[(7*24+5)*4]<128&&curb.data[(8*24+5)*4]>128);
  assert(curb.meshes.length>0);
  for(const {data} of curb.meshes)for(let i=0;i<data.length;i+=10){
    const x=data[i]-grid.x0,z=data[i+2]-grid.z0;
    assert(!(x>4.1&&x<6&&z>2.9&&z<3.6),'no edging across the crossing');
    assert(data[i+1]<=.0061,'path edging is flush with the ground');
    if(Math.abs(data[i+1]-.006)<.001&&Math.abs(data[i+4])>.99)assert(data[i+4]>0);
  }
  assert.equal(cats[5*24+3],66,'the visual cleanup leaves routing cells intact');
});

test('forest infill removes raster islands and path flares while preserving real routes',()=>{
  const grid={x0:400,z0:-630,mpp:.4,w:50,h:45},cats=new Uint8Array(50*45).fill(72);
  for(let z=6;z<40;z++)for(let x=28;x<35;x++)cats[z*50+x]=67;
  for(let z=14;z<31;z++)for(let x=10;x<18;x++)cats[z*50+x]=75;
  for(let z=22;z<27;z++)for(let x=35;x<42;x++)cats[z*50+x]=75;
  const count=Island.removeForestPaving(cats,grid);
  assert.equal(count,2);
  assert.equal(cats[21*50+13],72);
  assert.equal(cats[24*50+39],72);
  assert.equal(cats[24*50+30],67);
});

test('detached tile islands on grass disappear without removing a connected footway or a building apron',()=>{
  const grid={x0:400,z0:-630,mpp:.4,w:36,h:35},cats=new Uint8Array(36*35).fill(65);
  const fill=(x,z,w,h,cat)=>{for(let j=z;j<z+h;j++)for(let i=x;i<x+w;i++)cats[j*grid.w+i]=cat;};
  fill(4,4,3,3,75);
  fill(10,11,8,7,66);
  fill(16,16,2,2,75);
  fill(25,2,4,30,67);
  fill(20,18,5,4,66);
  fill(5,25,5,4,75);
  fill(8,28,2,2,69);
  assert.equal(Island.removeDetachedPaving(cats,grid),2);
  assert.equal(cats[5*36+5],65);
  assert.equal(cats[16*36+16],65);
  assert.equal(cats[20*36+22],66);
  assert.equal(cats[26*36+7],75);
  const pavement=Island.pavementMap(cats,grid),curbs=Island.curbField(cats,grid,pavement,Meshes.Geometry,()=>0);
  assert(curbs.data[(5*36+5)*4]<128);
  assert(curbs.data[(16*36+16)*4]<128);
});

test('the curb pass drops an orphan created by the straightened route footprint',()=>{
  const grid={x0:400,z0:-630,mpp:.4,w:36,h:35},cats=new Uint8Array(36*35).fill(65);
  for(let z=8;z<33;z++)for(let x=10;x<18;x++)cats[z*36+x]=67;
  for(let z=15;z<20;z++)for(let x=17;x<29;x++)cats[z*36+x]=75;
  const pavement=Island.pavementMap(cats,grid);
  for(let z=8;z<33;z++)for(let x=10;x<24;x++){
    pavement.precise[z*36+x]=x<18?200:32;
    pavement.style[z*36+x]=2;
  }
  const curbs=Island.curbField(cats,grid,pavement,Meshes.Geometry,()=>0);
  assert.equal(curbs.retired,1);
  assert(curbs.data[(17*36+27)*4]<128);
  assert(curbs.data[(17*36+17)*4]>=128);
});

test('all shared nodes of authored routes keep their paved junction open on every arm',()=>{
  const junctions=new Map();
  for(const route of Island.routes){
    for(let i=0;i<route.points.length;i++){
      const point=route.points[i],key=point.join(',');
      if(!junctions.has(key))junctions.set(key,{point,routes:new Set(),arms:[]});
      const junction=junctions.get(key);
      junction.routes.add(route);
      for(const next of [route.points[i-1],route.points[i+1]])if(next)junction.arms.push(next);
    }
  }
  for(const {point:[x,z],routes,arms} of junctions.values()){
    if(routes.size<2)continue;
    const grid={x0:x-8,z0:z-8,mpp:.4,w:40,h:40};
    const field=Island.pavementMap(new Uint8Array(1600).fill(72),grid);
    for(const [u,v] of arms){
      const length=Math.hypot(u-x,v-z);
      for(const distance of [0,.5,1,1.5]){
        assert(sampleDistance(field,grid.mpp,x+distance*(u-x)/length,z+distance*(v-z)/length)>0,`${x},${z}`);
      }
    }
  }
});
