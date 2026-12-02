(function(root){
'use strict';
const Models=typeof module!=='undefined'&&module.exports?require('./park-polyfork-models.js'):root.ParkPolyforkModels;
const models=Object.fromEntries(Models.map(model=>[model.key,model]));
const placements=[
 {model:'trailMap',id:'polyfork-trail-map',kind:'polyfork',cx:121.6,cz:195.3,yaw:Math.PI/2,loadRadius:42},
 {model:'hotDogCart',id:'polyfork-hot-dog-cart',kind:'polyfork',cx:63,cz:-206.4,yaw:Math.PI/2,loadRadius:42}
];
const previews={
 map:{x:117.4,z:195.4,heading:1.55,distance:3.3},
 hotdog:{x:59.6,z:-206.4,heading:1.57,distance:3.5}
};
function point(entry,x,z){const c=Math.cos(entry.yaw),s=Math.sin(entry.yaw);return [entry.cx+c*x-s*z,entry.cz+s*x+c*z];}
function local(entry,x,z){const c=Math.cos(entry.yaw),s=Math.sin(entry.yaw),dx=x-entry.cx,dz=z-entry.cz;return [c*dx+s*dz,-s*dx+c*dz];}
function footprint(entry){
 const b=models[entry.model].bounds;
 return [[b[0],b[2]],[b[3],b[2]],[b[3],b[5]],[b[0],b[5]]].map(([x,z])=>point(entry,x,z));
}
function entries(){return placements.map(entry=>({...entry,pts:footprint(entry)}));}
function build(g,entry){
 const source=models[entry.model].data,c=Math.cos(entry.yaw),s=Math.sin(entry.yaw),scale=entry.scale||1;
 for(let i=0;i<source.length;i+=10){
  const x=source[i]*scale,z=source[i+2]*scale,nx=source[i+3],nz=source[i+5];
  g.data.push(entry.cx+c*x-s*z,source[i+1]*scale,entry.cz+s*x+c*z,
   c*nx-s*nz,source[i+4],s*nx+c*nz,source[i+6],source[i+7],source[i+8],0);
 }
}
function solid(x,z,radius=0){
 return placements.some(entry=>{
  const b=models[entry.model].bounds,p=local(entry,x,z);
  return p[0]>b[0]-radius&&p[0]<b[3]+radius&&p[1]>b[2]-radius&&p[1]<b[5]+radius;
 });
}
function clearsTree(x,z){return solid(x,z,.65);}
const api={entries,build,solid,clearsTree,previews,placements};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkPolyfork=api;
})(typeof window!=='undefined'?window:globalThis);
