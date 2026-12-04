(function(root){
'use strict';
const LEVEL=-.5,BANK_WIDTH=1.2,BANK_TOP=0;
function cell(park,cats,x,z){
 const ix=Math.floor((x-park.x0)/park.mpp),iz=Math.floor((z-park.z0)/park.mpp);
 if(ix<0||iz<0||ix>=park.w||iz>=park.h)return 4;
 return cats[iz*park.w+ix]&31;
}
function bankProfile(park,cats){
 const {mpp}=park,w=park.w+1,h=park.h+1;
 const land=new Float32Array(w*h), horizontal=new Float32Array(w*h);
 const weights=[1,4,6,4,1];
 for(let z=0;z<h;z++)for(let x=0;x<w;x++){
  let coverage=0;
  for(let k=-2;k<=2;k++){
   const ix=Math.max(0,Math.min(w-1,x+k));
   if(ix<park.w&&z<park.h&&(cats[z*park.w+ix]&31)!==4)coverage+=weights[k+2];
  }
  horizontal[z*w+x]=coverage;
 }
 for(let z=0;z<h;z++)for(let x=0;x<w;x++){
  let coverage=0;
  for(let k=-2;k<=2;k++)coverage+=weights[k+2]*horizontal[Math.max(0,Math.min(h-1,z+k))*w+x];
  const t=Math.max(0,Math.min(1,(coverage/256-.065)*2.94*mpp/BANK_WIDTH));
  land[z*w+x]=t>=1||coverage===256?BANK_TOP:LEVEL+(BANK_TOP-LEVEL)*t*t*(3-2*t);
 }
 function at(x,z){
  const u=(x-park.x0)/mpp,v=(z-park.z0)/mpp;
  if(u<0||v<0||u>park.w+1e-5||v>park.h+1e-5)return LEVEL;
  const ix=Math.min(park.w-1,Math.floor(u)),iz=Math.min(park.h-1,Math.floor(v));
  const i=iz*w+ix,fx=u-ix,fz=v-iz,a=land[i],c=land[i+w+1];
  if(fx>=fz)return a+(land[i+1]-a)*fx+(c-land[i+1])*fz;
  return a+(land[i+w]-a)*fz+(c-land[i+w])*fx;
 }
 return {land,at};
}
function beachLayout(park,cats){
 const rows=new Map();
 for(let row=0;row<park.h;row++){
  const z=park.z0+(row+.5)*park.mpp;
  if(z<=-284||z>=-187)continue;
  const start=Math.max(0,Math.floor((219-park.x0)/park.mpp));
  const end=Math.min(park.w,Math.ceil((270-park.x0)/park.mpp));
  for(let col=start;col<end;col++){
   if((cats[row*park.w+col]&31)!==4)continue;
   const naturalWidth=1.5+.32*Math.sin(z*.31)+.18*Math.sin(z*.83+1.1);
   const width=Math.min(naturalWidth,(z+284)*.65,(-187-z)*.85);
   rows.set(row,[Math.max(start,col-Math.round(width/park.mpp)),col]);
   break;
  }
 }
 return rows;
}
function applyBeach(park,cats){
 const rows=beachLayout(park,cats),left=Math.max(0,Math.floor((219-park.x0)/park.mpp));
 for(const [row,[start,end]] of rows){
  const z=park.z0+(row+.5)*park.mpp;
  let shift=Math.round((.42*Math.sin(z*.47)+.24*Math.sin(z*1.09+.6))/park.mpp);
  if(shift<0)for(let col=end+shift;col<end;col++){
   if(![1,6,8,10].includes(cats[row*park.w+col]&31)){shift=0;break;}
  }
  for(let col=Math.min(end,end+shift);col<Math.max(end,end+shift);col++){
   const i=row*park.w+col;
   cats[i]=(cats[i]&~31)|(shift>0?6:4);
  }
  const width=end-start,nextEnd=end+shift;
  rows.set(row,[Math.max(left,nextEnd-width),nextEnd]);
 }
 for(const [row,[start,end]] of rows)for(let col=start;col<end;col++){
  const i=row*park.w+col;
  if([1,8,10].includes(cats[i]&31))cats[i]=(cats[i]&~31)|6;
 }
}
function beachField(park,cats){
 const rows=beachLayout(park,cats),x0=219,z0=-284,mpp=.1,w=511,h=971;
 const data=new Uint8Array(w*h);
 for(let row=0;row<h;row++)for(let col=0;col<w;col++){
  const z=z0+row*mpp,x=x0+col*mpp,position=(z-park.z0)/park.mpp-.5;
  const lower=Math.floor(position),upper=lower+1,a=rows.get(lower),b=rows.get(upper);
  if(!a||!b)continue;
  const t=position-lower,smooth=t*t*(3-2*t);
  const edge=park.x0+(a[0]+(b[0]-a[0])*smooth)*park.mpp;
  data[row*w+col]=Math.round(255*Math.max(0,Math.min(1,(x-edge)/.16+.5)));
 }
 return {data,w,h,x0,z0,mpp};
}
function build(park,cats,eastExtension=157){
 const w=park.w+1,{land}=bankProfile(park,cats);
 const data=[],mask=new Uint8Array(park.w*park.h),x1=park.x0+park.w*park.mpp,z1=park.z0+park.h*park.mpp;
 function vertex(x,z,y,bank){data.push(x,z,y,bank);}
 function quad(a,b,c,d,heights,banks){
  const points=[a,b,c,a,c,d];
  for(let i=0;i<6;i++)vertex(points[i][0],points[i][1],heights[i],banks[i]);
 }
 quad([park.x0,park.z0],[x1+eastExtension,park.z0],[x1+eastExtension,z1],[park.x0,z1],[LEVEL,LEVEL,LEVEL,LEVEL,LEVEL,LEVEL],[0,0,0,0,0,0]);
 for(let z=0;z<park.h;z++)for(let x=0;x<park.w;x++){
  const ids=[z*w+x,z*w+x+1,(z+1)*w+x+1,(z+1)*w+x],heights=ids.map(i=>land[i]);
  const min=Math.min(...heights),max=Math.max(...heights);
  if(min>=BANK_TOP-1e-6||max<=LEVEL)continue;
  mask[z*park.w+x]=255;
  const a=[park.x0+x*park.mpp,park.z0+z*park.mpp],b=[a[0]+park.mpp,a[1]],c=[b[0],b[1]+park.mpp],d=[a[0],c[1]];
  const ordered=[heights[0],heights[1],heights[2],heights[0],heights[2],heights[3]];
  const banks=ordered.map(y=>Math.max(0,Math.min(1,(y-LEVEL)/(BANK_TOP-LEVEL))));
  quad(a,b,c,d,ordered,banks);
 }
 return {data:new Float32Array(data),n:data.length/4,mask,level:LEVEL,bankWidth:BANK_WIDTH};
}
const api={LEVEL,BANK_WIDTH,BANK_TOP,cell,bankProfile,beachLayout,applyBeach,beachField,build};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkWater=api;
})(typeof window!=='undefined'?window:globalThis);
