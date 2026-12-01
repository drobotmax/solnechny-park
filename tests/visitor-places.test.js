const {test} = require('node:test');
const assert = require('node:assert/strict');
const Park = require('../park/park.json');
const Meshes = require('../park-meshes.js');
const Venues = require('../park-venues.js');
const Island = require('../park-island.js');
const Places = require('../park-visitor-places.js');

const entries=Meshes.entries(Park);
const venues=Venues.catalog(Park,entries,{x:-58.27,z:-260.44},
  {blocked:()=>false,surface:()=>2});

test('forest bench anchor stands on the front side and matches the real seat collision',()=>{
  const places=Places.build(venues,Island.solid,entries);
  const bench=places.find(p=>p.id==='forest-bench-1');
  assert(bench);
  assert.equal(bench.seatY,.52);
  assert(Island.solid(bench.seatX,bench.seatZ,.28));
  assert(!Island.solid(bench.x,bench.z,.28));
  assert(bench.protectedSeat);
  const [laneX,laneZ]=Island.benchApproaches[0][0];
  assert((laneX-bench.seatX)*Math.sin(bench.heading)-(laneZ-bench.seatZ)*Math.cos(bench.heading)>3.5);
  assert(Math.hypot(laneX-bench.seatX,laneZ-bench.seatZ)>3.65);
  assert((bench.x-bench.seatX)*Math.sin(bench.heading)-
    (bench.z-bench.seatZ)*Math.cos(bench.heading)>.6);
});

test('map places admit only clear standing targets and waypoints',()=>{
  const clear=Places.build(venues,()=>false,entries);
  assert.deepEqual(clear.map(p=>p.id),
    ['forest-bench-1','forest-bench-2','avenue-bench-2','cafe-b47','cafe-b49']);
  for (const place of clear) {
    const path=[...place.via,place];
    for (let i=1;i<path.length;i++) {
      assert(Math.hypot(path[i].x-path[i-1].x,path[i].z-path[i-1].z)<=4+1e-8);
    }
  }
  const target=clear.find(p=>p.id==='cafe-b47');
  assert(target.via.length>0);
  assert(Math.hypot(target.x-venues.cafes.find(c=>c.id===target.id).gate.x,
    target.z-venues.cafes.find(c=>c.id===target.id).gate.z)>1.35);
  assert(!Places.build(venues,(x,z)=>Math.hypot(x-target.via[0].x,z-target.via[0].z)<.5,entries)
    .some(p=>p.id===target.id));
  assert.deepEqual(Places.build(venues,()=>true,entries),[]);
});

test('the second coffee anchor faces the modeled service window, separate from the player gate',()=>{
  const coffee=Places.build(venues,()=>false,entries).find(p=>p.id==='cafe-b49');
  const [,a,b]=entries.find(e=>e.kind==='tutCoffee').pts;
  const x=a[0]+(b[0]-a[0])*.655,z=a[1]+(b[1]-a[1])*.655;
  assert(Math.abs((x-coffee.x)*Math.sin(coffee.heading)-
    (z-coffee.z)*Math.cos(coffee.heading)-.8)<1e-8);
  const gate=venues.cafes.find(c=>c.id===coffee.id).gate;
  assert(Math.hypot(coffee.x-gate.x,coffee.z-gate.z)>1.35);
  assert(!Places.build(venues,()=>false).some(p=>p.id===coffee.id));
});
