const {test}=require('node:test');
const assert=require('node:assert/strict');
const Park=require('../park/park.json');
const Meshes=require('../park-meshes.js');
const Venues=require('../park-venues.js');
const Outing=require('../park-outing.js');
const Train=require('../park-avenue-train.js');

const wheel={x:-58.27,z:-260.44,hub:18,radius:16,yaw:-.087};
const world={blocked:()=>false,surface:()=>2,height:()=>0,changed:()=>{}};
const catalog=Venues.catalog(Park,Meshes.entries(Park),wheel,world);

test('each retained mapped attraction has a playable family and a solid model',()=>{
  const expected=Park.rides.map((_,index)=>index).filter(index=>!Venues.retired.has(index));
  assert.deepEqual([...catalog.rides.map(ride=>ride.index),36].sort((a,b)=>a-b),expected);
  const groups=Meshes.entries(Park).filter(entry=>entry.kind==='venueGroup');
  const newModels=groups.flatMap(entry=>entry.members.map(model=>model.index));
  assert.deepEqual([...newModels,...Meshes.rideIds,16].sort((a,b)=>a-b),expected);
  assert(groups.length < newModels.length);
  for(const entry of groups) {
    const mesh=Meshes.build(entry);
    assert(mesh.n>0 && mesh.data.every(Number.isFinite),entry.id);
  }
  assert.equal(catalog.cafes.length,5);
  for(const ride of catalog.rides.filter(ride=>ride.type!=='gallery')) {
    const from=Venues.ridePose(ride,0);
    const mid=Venues.ridePose(ride,ride.duration*.39);
    assert([mid.x,mid.y,mid.z,mid.heading].every(Number.isFinite),ride.id);
    assert(Math.hypot(mid.x-from.x,mid.y-from.y,mid.z-from.z)>.05,ride.id);
  }
  const observation=catalog.rides.find(ride=>ride.type==='wheel');
  assert(Venues.ridePose(observation,observation.duration*.5).y>32);
});

test('a cafe order is charged once, restored over time and exits to its own gate',()=>{
  const actor={stamina:.4};
  const o=Outing.create(actor,Train.make(),{cx:36,cz:-375},{...world,venues:catalog});
  const cafe=catalog.cafes.find(site=>site.id==='cafe-b47');
  o.begin();
  Object.assign(actor,cafe.gate);
  assert.equal(o.prompt().site,cafe);
  o.act();
  assert.equal(o.state.mode,'cafe');
  assert(o.orderDish('meal'));
  assert(!o.orderDish('meal'));
  assert.equal(o.state.money,465);
  o.tick(4.2,4);
  assert.equal(actor.stamina,4);
  assert(o.exitVenue());
  assert(!o.exitVenue());
  assert.equal(o.state.mode,'walk');
  assert.equal(actor.x,cafe.gate.x);
  assert.equal(actor.z,cafe.gate.z);
});

test('only active gallery plates score and the prize is paid once at the end',()=>{
  const actor={};
  const o=Outing.create(actor,Train.make(),{cx:36,cz:-375},{...world,venues:catalog});
  const booth=catalog.rides.find(ride=>ride.index===46);
  o.begin();
  Object.assign(actor,booth.gate);
  o.act();
  assert.equal(o.state.mode,'gallery');
  assert.equal(o.state.money,565);
  while(o.galleryTarget()) {
    const target=o.galleryTarget();
    assert(!o.hitGallery((target.index+1)%6));
    assert(o.hitGallery(target.index));
    assert(!o.hitGallery(target.index));
    o.tick(.92,4);
  }
  assert(o.state.visit.won);
  assert.equal(o.state.money,665);
  o.tick(2,4);
  assert.equal(o.state.money,665);
  o.act();
  assert.equal(o.state.mode,'walk');
});
