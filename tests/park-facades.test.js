const {test}=require('node:test');
const assert=require('node:assert/strict');
const park=require('../park/park.json');
const Meshes=require('../park-meshes.js');
const Facades=require('../park-facades.js');

const polygonArea=points=>Math.abs(points.reduce((total,[x,z],i)=>{
  const [a,b]=points[(i+1)%points.length];
  return total+x*b-z*a;
},0)/2);

test('every generic building has a solid surface without changing its mapped outline',()=>{
  const sectors=Meshes.facadeEntries(park);
  const buildings=sectors.flatMap(entry=>entry.buildings||[]);
  assert.deepEqual(buildings.map(b=>b.index).sort((a,b)=>a-b),park.buildings.flatMap((_,i)=>Meshes.buildingIds.includes(i)?[]:[i]));
  assert.equal(buildings.filter(b=>b.noRoof).length,1);
  for (const building of buildings) {
    assert.equal(building.pts,park.buildings[building.index].pts);
    if (building.noRoof) continue;
    const roofArea=Facades.roofTriangles(building.pts).reduce((sum,triangle)=>sum+polygonArea(triangle),0);
    assert(Math.abs(roofArea-polygonArea(building.pts))<1e-4,'Roof for b'+building.index);
  }
});

test('the wall beside the Ferris wheel is covered by outward-facing continuous quads',()=>{
  const sector=Meshes.facadeEntries(park).find(entry=>entry.buildings?.some(b=>b.index===64));
  const building=sector.buildings.find(b=>b.index===64);
  const mesh=Meshes.build({...sector,buildings:[building]});
  const perimeter=building.pts.reduce((length,[x,z],i)=>{
    const [a,b]=building.pts[(i+1)%building.pts.length];
    return length+Math.hypot(x-a,z-b);
  },0);
  const [cx,cz]=building.pts.reduce(([x,z],p)=>[x+p[0]/building.pts.length,z+p[1]/building.pts.length],[0,0]);
  let wallArea=0;
  for (let i=0;i<mesh.data.length;i+=30) {
    if (mesh.data[i+9]!==1) continue;
    const a=mesh.data.slice(i,i+3),b=mesh.data.slice(i+10,i+13),c=mesh.data.slice(i+20,i+23);
    const u=b.map((v,j)=>v-a[j]),v=c.map((v,j)=>v-a[j]);
    const [nx,ny,nz]=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    assert((a[0]-cx)*nx+(a[2]-cz)*nz>0);
    wallArea+=Math.hypot(nx,ny,nz)/2;
  }
  assert(Math.abs(wallArea-perimeter*building.h)<.01);
});
