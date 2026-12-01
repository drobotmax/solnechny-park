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

test('oncoming visitors pass on a narrow path without touching walls or each other',()=>{
  const blocked=(x,z,radius)=>Math.abs(z)+radius>.57;
  const visitors=Venues.makeVisitors([[[0,0],[14,0]]],blocked);
  assert.equal(visitors.length,2);
  const [first,second]=visitors;
  const crowd=Venues.createVisitorCrowd(visitors,blocked);
  let passed=false;
  for(let frame=0;frame<1200;frame++) {
    crowd.update(1/60,null);
    const a=crowd.pose(first), b=crowd.pose(second);
    assert(!blocked(a.x,a.z,.28) && !blocked(b.x,b.z,.28));
    assert(Math.hypot(a.x-b.x,a.z-b.z)>=.56-1e-8);
    passed ||= a.x>b.x;
  }
  assert(passed);
  assert(crowd.pose(first).x>10);
  assert(Math.sin(crowd.pose(first).heading)<-.9);
});

test('a visitor yields to an approaching player within interaction range and returns to the route',()=>{
  const blocked=(x,z,radius)=>Math.abs(z)+radius>.68;
  const [visitor]=Venues.makeVisitors([[[0,0],[14,0]]],blocked);
  const crowd=Venues.createVisitorCrowd([visitor],blocked);
  let canInteract=false, passed=false, maxLook=0;
  for(let frame=0;frame<600;frame++) {
    const player={x:9-frame*.006,z:-.24,radius:.30};
    crowd.update(1/60,player);
    const pose=crowd.pose(visitor);
    const gap=Math.hypot(pose.x-player.x,pose.z-player.z);
    assert(gap>=.58-1e-8);
    assert(!blocked(pose.x,pose.z,.28));
    assert(!crowd.blocked(player.x,player.z,player.radius));
    assert(crowd.blocked(pose.x,pose.z,player.radius));
    canInteract ||= gap<=1.35;
    passed ||= pose.x>player.x;
    maxLook=Math.max(maxLook,Math.abs(pose.lookYaw));
  }
  assert(canInteract && passed);
  assert(maxLook>.4 && maxLook<=.92);
  for(let frame=0;frame<90;frame++) crowd.update(1/60,null);
  const pose=crowd.pose(visitor);
  assert(pose.x>10 && Math.abs(pose.z-.35)<.02);
  assert(Math.abs(pose.lookYaw)<.01);
});

test('visitor motion follows the same steps at different frame rates and across a pause',()=>{
  const blocked=()=>false;
  const visitors=Venues.makeVisitors([[[0,0],[14,0]]],blocked);
  const low=Venues.createVisitorCrowd(visitors,blocked);
  const high=Venues.createVisitorCrowd(visitors,blocked);
  for(let frame=0;frame<180;frame++) low.update(1/30,null);
  for(let frame=0;frame<720;frame++) high.update(1/120,null);
  for(const visitor of visitors) assert.deepEqual(low.pose(visitor),high.pose(visitor));

  const [visitor]=visitors;
  const before={...low.pose(visitor)};
  low.update(0,null);
  assert.deepEqual(low.pose(visitor),before);
  low.update(45,null);
  const after=low.pose(visitor);
  const moved=Math.hypot(after.x-before.x,after.z-before.z);
  assert(moved>0 && moved<=visitor.speed*.25+1e-8);
  assert(after.travel-before.travel>=moved-1e-8);
});

test('visitor turns back in a single-file passage and walks back after it clears',()=>{
  const blocked=(x,z,radius)=>Math.abs(z)+radius>.31;
  const [visitor]=Venues.makeVisitors([[[0,0],[14,0]]],blocked);
  const crowd=Venues.createVisitorCrowd([visitor],blocked);
  const player={x:5,z:0,radius:.30};
  let nearest=Infinity;
  for(let frame=0;frame<600;frame++) {
    crowd.update(1/60,player);
    const pose=crowd.pose(visitor);
    nearest=Math.min(nearest,Math.hypot(pose.x-player.x,pose.z-player.z));
  }
  assert(nearest>=.58-1e-8 && nearest<.65);
  assert(crowd.pose(visitor).x<3);
  for(let frame=0;frame<600;frame++) crowd.update(1/60,null);
  assert(crowd.pose(visitor).x>5);
});

test('player can escape a teleport overlap only by moving away from every intersecting visitor',()=>{
  const [first]=Venues.makeVisitors([[[0,0],[14,0]]],()=>false);
  const second={...first,id:1,z:1};
  const crowd=Venues.createVisitorCrowd([first,second],()=>false);
  const a=crowd.pose(first), b=crowd.pose(second), radius=.30;
  const between=(a.z+b.z)/2;
  assert(crowd.blocked(a.x,between,radius));
  assert(crowd.blocked(a.x+.05,between,radius));
  assert(!crowd.blocked(a.x+.05,between,radius,a.x,between));
  assert(crowd.blocked(a.x,between+.04,radius,a.x,between));
  assert(crowd.blocked(a.x,between,radius,a.x,between));
  assert(crowd.blocked(a.x+.50,a.z,radius,a.x+.59,a.z));
});

test('visitor stride settles gradually when blocked and resumes gradually when clear',()=>{
  let closed=false;
  const blocked=()=>closed;
  const [visitor]=Venues.makeVisitors([[[0,0],[14,0]]],blocked);
  const crowd=Venues.createVisitorCrowd([visitor],blocked);
  const pose=crowd.pose(visitor);
  for(let frame=0;frame<90;frame++) crowd.update(1/60,null);
  assert(pose.strideWeight>.9 && pose.strideWeight<=1);
  closed=true;
  crowd.update(1/60,null);
  assert.equal(pose.speed,0);
  assert(pose.strideWeight>.5 && pose.strideWeight<1);
  for(let frame=0;frame<90;frame++) crowd.update(1/60,null);
  assert(pose.strideWeight<.01);
  closed=false;
  crowd.update(1/60,null);
  assert(pose.speed>0);
  assert(pose.strideWeight>0 && pose.strideWeight<.5);
});

test('a stationary player in the right-hand lane is passed on the open side of the route',()=>{
  const blocked=()=>false;
  const [visitor]=Venues.makeVisitors([[[0,0],[14,0]]],blocked);
  const crowd=Venues.createVisitorCrowd([visitor],blocked);
  const player={x:4.12,z:.35,radius:.30};
  let passed=false;
  for(let frame=0;frame<400;frame++) {
    crowd.update(1/60,player);
    const pose=crowd.pose(visitor);
    const gap=Math.hypot(pose.x-player.x,pose.z-player.z);
    assert(gap>=.58-1e-8);
    passed ||= pose.x>player.x+.46 && pose.z<player.z;
  }
  assert(passed);
});
