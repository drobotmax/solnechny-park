const {test}=require('node:test');
const assert=require('node:assert/strict');
const Water=require('../park-water.js');

test('water sits half a metre below ground with narrow sloped banks',()=>{
 const park={x0:0,z0:0,w:4,h:4,mpp:1},cats=new Uint8Array(16).fill(4);
 for(let z=0;z<3;z++)for(let x=0;x<3;x++)cats[z*4+x]=1;
 const mesh=Water.build(park,cats,1,0);
 assert(mesh.n>0);assert.equal(Water.LEVEL,-.5);assert.equal(Water.BANK_WIDTH,1.2);
 let lowered=0,bankTop=0,bankInner=0,sloped=0;
 for(let i=0;i<mesh.data.length;i+=4){
  const [x,z,y,bank]=mesh.data.subarray(i,i+4);
  assert(Number.isFinite(x+z+y+bank));
  if(y===Water.LEVEL)lowered++;
  if(bank===0)bankInner++;
  if(bank>0&&bank<1){sloped++;assert(y>Water.LEVEL&&y<Water.BANK_TOP);}
  if(bank>.95){bankTop++;assert(y>0);}
 }
 assert(lowered>0);assert(bankInner>0);assert(bankTop>0);assert(sloped>0);
 assert(mesh.mask.some(value=>value===255));
 assert.equal(Water.cell(park,cats,-1,0),4);
 assert.equal(Water.cell(park,cats,1.5,1.5),1);
});
