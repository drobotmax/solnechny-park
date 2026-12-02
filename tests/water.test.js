const {test}=require('node:test');
const assert=require('node:assert/strict');
const Water=require('../park-water.js');

test('water sits half a metre below ground with narrow sloped banks',()=>{
 const park={x0:0,z0:0,w:4,h:4,mpp:1},cats=new Uint8Array(16).fill(4);
 for(let z=0;z<3;z++)for(let x=0;x<3;x++)cats[z*4+x]=1;
 const mesh=Water.build(park,cats,0);
 assert(mesh.n>0);assert.equal(Water.LEVEL,-.5);assert.equal(Water.BANK_WIDTH,1.2);
 let lowered=0,bankTop=0,bankInner=0,sloped=0;
 for(let i=0;i<mesh.data.length;i+=4){
  const [x,z,y,bank]=mesh.data.subarray(i,i+4);
  assert(Number.isFinite(x+z+y+bank));
  if(y===Water.LEVEL)lowered++;
  if(bank===0)bankInner++;
  if(bank>0&&bank<1){sloped++;assert(y>Water.LEVEL&&y<Water.BANK_TOP);}
  if(bank>.95){bankTop++;assert(y>=-.026);}
 }
 assert(lowered>0);assert(bankInner>0);assert(bankTop>0);assert(sloped>0);
 assert(mesh.mask.some(value=>value===255));
 assert.equal(Water.cell(park,cats,-1,0),4);
 assert.equal(Water.cell(park,cats,1.5,1.5),1);
});

test('bank topology follows the raster independently of floating point world offsets',()=>{
 const cats=new Uint8Array(100).fill(4);
 for(let z=2;z<8;z++)for(let x=2;x<8;x++)cats[z*10+x]=1;
 const raster={x0:0,z0:0,w:10,h:10,mpp:.3};
 const original=Water.build(raster,cats);
 const translated=Water.build({...raster,x0:-314.2,z0:171.1},cats);
 assert.deepEqual(translated.mask,original.mask);
 assert.equal(translated.n,original.n);
});

test('diagonal shoreline has a continuous slope shared by mesh and reed roots',()=>{
 const park={x0:0,z0:0,w:24,h:24,mpp:.4};
 const cats=Uint8Array.from({length:park.w*park.h},(_,i)=>i%park.w>6+Math.floor(i/park.w/2)?4:1);
 const profile=Water.bankProfile(park,cats),mesh=Water.build(park,cats,0);
 const heights=Array.from({length:32},(_,i)=>profile.at(3.2+i*.05,4));
 assert(heights.every((y,i)=>i===0||y<=heights[i-1]+1e-6));
 assert(heights.filter(y=>y>Water.LEVEL&&y<0).length>8);
 for(let i=24;i<mesh.data.length;i+=4){
  const [x,z,height]=mesh.data.subarray(i,i+3);
  assert(Math.abs(profile.at(x,z)-height)<1e-5);
 }
});

test('beach is a varying one-to-two-metre strip that never replaces the water',()=>{
 const park={x0:200,z0:-290,w:200,h:280,mpp:.4};
 const cats=new Uint8Array(park.w*park.h).fill(1);
 for(let row=0;row<park.h;row++)for(let col=120;col<park.w;col++)cats[row*park.w+col]=4;
 const rows=Water.beachLayout(park,cats),widths=[];
 for(const [row,[start,end]] of rows){
  const z=park.z0+(row+.5)*park.mpp;
  assert.equal(end,120);
  if(z>-280&&z< -191)widths.push((end-start)*park.mpp);
 }
 assert(widths.every(width=>width>=1&&width<=2));
 assert(new Set(widths).size>=3,'the grass boundary must not be a straight strip');
 Water.applyBeach(park,cats);
 const adjusted=Water.beachLayout(park,cats);
 for(const [row,[start,end]] of adjusted){
  if(start===end)continue;
  assert.equal(cats[row*park.w+start]&31,6);
  assert.equal(cats[row*park.w+start-1]&31,1);
  assert.equal(cats[row*park.w+end]&31,4);
 }
 const shifts=[...adjusted].map(([row,[start,end]])=>end-rows.get(row)[1]);
 assert(shifts.some(shift=>shift>0)&&shifts.some(shift=>shift<0),'the waterline needs subtle natural bends in both directions');
 assert(shifts.every(shift=>Math.abs(shift)<=2),'the shoreline remains close to the mapped coast');
 const field=Water.beachField(park,cats);
 assert(field.mpp<park.mpp&&field.data.some(value=>value>0&&value<255));
 const pair=[...adjusted].filter(([row])=>row>20&&row<adjusted.size-20);
 const change=pair.find(([row,[start]],i)=>i>0&&start!==pair[i-1][1][0]);
 assert(change,'the test coast needs a change of raster width');
 const row=change[0],previous=pair[pair.indexOf(change)-1],z=park.z0+(row)*park.mpp;
 const fieldRow=Math.round((z-field.z0)/field.mpp);
 let transition=field.w-1;
 while(transition>0&&field.data[fieldRow*field.w+transition]>=128)transition--;
 const edge=field.x0+(transition+.5)*field.mpp;
 const low=park.x0+Math.min(previous[1][0],change[1][0])*park.mpp;
 const high=park.x0+Math.max(previous[1][0],change[1][0])*park.mpp;
 assert(edge>=low-park.mpp&&edge<=high+park.mpp,'the smooth boundary interpolates adjacent raster rows');
});
