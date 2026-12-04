const {test}=require('node:test'),assert=require('node:assert/strict');
const F=require('../park-street-furniture'),M=require('../park-meshes'),park=require('../park/park.json');
const data=require('../park/street-furniture.json');

test('street furniture is projected OSM data inside the playable frame',()=>{
  const fs=require('node:fs');
  const city=require('../park/city/manifest.json');
  const [gx,gz]=city.origin,[west,north,east,south]=city.limits;
  const x0=Math.min(park.x0,gx+west*city.size),x1=Math.max(park.x0+park.w*park.mpp,gx+east*city.size);
  const z0=Math.min(park.z0,gz+north*city.size),z1=Math.max(park.z0+park.h*park.mpp,gz+south*city.size);
  assert.equal(data.source,'OpenStreetMap');
  assert.equal(data.license,'ODbL 1.0');
  assert.equal(data.query,'tools/osm-furniture.ql');
  assert(fs.existsSync(data.query),'the census query stays reproducible');
  const kinds=Object.keys(data.counts);
  const unturned=new Set(['waste_basket','kiosk','fountain','bollard','drinking_water',
    'bicycle_rental','bbq','water_tap','water_well','fire_hydrant']);
  assert(Array.isArray(data.items)&&data.items.length>0);
  for(const item of data.items){
    assert(kinds.includes(item.kind),item.kind);
    assert(Number.isFinite(item.x)&&Number.isFinite(item.z)&&Number.isFinite(item.y),JSON.stringify(item));
    assert(item.x>=x0&&item.x<=x1&&item.z>=z0&&item.z<=z1,'outside the playable window');
    if(!unturned.has(item.kind))assert(Number.isFinite(item.a),'mapped object faces a path');
  }
  assert.equal(new Set(data.items.map(item=>item.id)).size,data.items.length,'each OSM element appears once');
  assert.equal(kinds.reduce((sum,kind)=>sum+data.counts[kind],0),data.items.length);
  assert(data.sources>=data.items.length,'clustered objects retain their source count');
  for(const kind of ['playground','fitness_station','fountain','memorial','artwork','bicycle_parking',
    'transit_stop','traffic_signals','gate','lift_gate','waste_disposal','toilets','flagpole'])
    assert(data.counts[kind]>0,`${kind} survives the projection`);
});

test('furniture entries stay bounded and build solid geometry',()=>{
  const entries=F.entries({streetFurniture:data.items});
  assert(entries.length>0);
  assert(entries.every(entry=>entry.kind==='streetFurniture'&&entry.items.length>0&&
    Number.isFinite(entry.cx)&&Number.isFinite(entry.cz)&&entry.loadRadius>0));
  assert.equal(entries.flatMap(entry=>entry.items).length,
    data.items.filter(item=>item.kind!=='street_lamp').length,'lamps are baked into the point cloud instead');
  const g=new M.Geometry();
  for(const item of data.items){
    if(item.kind==='street_lamp')continue;
    const before=g.data.length;
    F.build(g,{items:[item]});
    assert(g.data.length>before,`${item.kind} builds geometry`);
  }
  assert(g.data.length>0&&g.data.length%10===0,'furniture uses the shared vertex layout');
});

test('park meshes expose the streamed street furniture entries',()=>{
  const entries=M.entries({...park,streetFurniture:data.items});
  const furniture=entries.filter(entry=>entry.kind==='streetFurniture');
  assert(furniture.length>0);
  const built=M.build(furniture.find(entry=>entry.items.some(item=>item.kind!=='street_lamp')));
  assert(built.n>0&&Number.isFinite(built.radius)&&built.radius>0);
});
