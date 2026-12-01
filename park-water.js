(function(root){
'use strict';
const LEVEL=-.5,BANK_WIDTH=1.2,BANK_TOP=.015;
function cell(park,cats,x,z){
 const ix=Math.floor((x-park.x0)/park.mpp),iz=Math.floor((z-park.z0)/park.mpp);
 if(ix<0||iz<0||ix>=park.w||iz>=park.h)return 4;
 return cats[iz*park.w+ix]&31;
}
function build(park,cats,eastExtension=157){
 const w=park.w+1,h=park.h+1,count=w*h,dist=new Float32Array(count),diagonal=Math.SQRT2;
 for(let z=0;z<h;z++)for(let x=0;x<w;x++){
  // Sample in index space so roundoff cannot shift a grid vertex into its neighbour.
  const water=x===park.w||z===park.h||(cats[z*park.w+x]&31)===4;
  dist[z*w+x]=water?0:Infinity;
 }
 for(let z=0;z<h;z++)for(let x=0;x<w;x++){
  const i=z*w+x;let d=dist[i];
  if(x)d=Math.min(d,dist[i-1]+1);
  if(z)d=Math.min(d,dist[i-w]+1);
  if(x&&z)d=Math.min(d,dist[i-w-1]+diagonal);
  if(x+1<w&&z)d=Math.min(d,dist[i-w+1]+diagonal);
  dist[i]=d;
 }
 for(let z=h-1;z>=0;z--)for(let x=w-1;x>=0;x--){
  const i=z*w+x;let d=dist[i];
  if(x+1<w)d=Math.min(d,dist[i+1]+1);
  if(z+1<h)d=Math.min(d,dist[i+w]+1);
  if(x&&z+1<h)d=Math.min(d,dist[i+w-1]+diagonal);
  if(x+1<w&&z+1<h)d=Math.min(d,dist[i+w+1]+diagonal);
  dist[i]=d;
 }
 function height(i){
  const t=Math.min(1,dist[i]*park.mpp/BANK_WIDTH),smooth=t*t*(3-2*t);
  return LEVEL+(BANK_TOP-LEVEL)*smooth;
 }
 const data=[],mask=new Uint8Array(park.w*park.h),x1=park.x0+park.w*park.mpp,z1=park.z0+park.h*park.mpp;
 function vertex(x,z,y,bank){data.push(x,z,y,bank);}
 function quad(a,b,c,d,heights,banks){
  const points=[a,b,c,a,c,d];
  for(let i=0;i<6;i++)vertex(points[i][0],points[i][1],heights[i],banks[i]);
 }
 quad([park.x0,park.z0],[x1+eastExtension,park.z0],[x1+eastExtension,z1],[park.x0,z1],[LEVEL,LEVEL,LEVEL,LEVEL,LEVEL,LEVEL],[0,0,0,0,0,0]);
 for(let z=0;z<park.h;z++)for(let x=0;x<park.w;x++){
  const ids=[z*w+x,z*w+x+1,(z+1)*w+x+1,(z+1)*w+x],heights=ids.map(height);
  const min=Math.min(...heights),max=Math.max(...heights);
  if(min>=BANK_TOP||max<=LEVEL)continue;
  mask[z*park.w+x]=255;
  const a=[park.x0+x*park.mpp,park.z0+z*park.mpp],b=[a[0]+park.mpp,a[1]],c=[b[0],b[1]+park.mpp],d=[a[0],c[1]];
  const ordered=[heights[0],heights[1],heights[2],heights[0],heights[2],heights[3]];
  const banks=ordered.map(y=>Math.max(0,Math.min(1,(y-LEVEL)/(BANK_TOP-LEVEL))));
  quad(a,b,c,d,ordered,banks);
 }
 return {data:new Float32Array(data),n:data.length/4,mask,level:LEVEL,bankWidth:BANK_WIDTH};
}
const api={LEVEL,BANK_WIDTH,BANK_TOP,cell,build};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkWater=api;
})(typeof window!=='undefined'?window:globalThis);
