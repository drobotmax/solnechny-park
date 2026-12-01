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
