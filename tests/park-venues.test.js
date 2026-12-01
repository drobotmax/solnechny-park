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

test('bench reservation admits one visitor through the approach and releases after sitting',()=>{
  const blocked=()=>false;
  const visitors=Venues.makeVisitors([[[0,0],[14,0]]],blocked);
  const bench={id:'bench',kind:'bench',x:6.5,z:1.04,heading:0,seatX:6.5,seatZ:1.41,seatY:.44};
  const crowd=Venues.createVisitorCrowd(visitors,blocked,[bench]);
  const seated=new Set();
  let sawApproach=false, sawLeave=false;
  for(let frame=0;frame<3600;frame++) {
    crowd.update(1/60,null);
    const poses=visitors.map(v=>crowd.pose(v));
    assert(poses.filter(p=>p.sit>.5).length<=1);
    for(const [i,p] of poses.entries()) {
      sawApproach ||= p.activity==='benchApproach';
      sawLeave ||= p.activity==='benchLeave';
      if(p.sit>.9) {
        seated.add(i);
        assert(Math.hypot(p.x-bench.seatX,p.z-bench.seatZ)<.08);
        assert.equal(p.seatY,.44);
      }
    }
  }
  assert(sawApproach && sawLeave);
  assert.equal(seated.size,2);
});

test('a visitor follows cafe waypoints, obtains coffee and returns to the route',()=>{
  const blocked=(x,z,r)=>z+r>1.3 && z-r<2.7 && Math.abs(x-6.4)<.7+r;
  const [visitor]=Venues.makeVisitors([[[0,0],[14,0]]],blocked);
  const cafe={id:'cafe',kind:'coffee',x:6.4,z:3.2,heading:0,via:[{x:5,z:.8},{x:5,z:3.2}]};
  const crowd=Venues.createVisitorCrowd([visitor],blocked,[cafe]);
  let hadCup=false, sipped=false, returned=false, carried=false, walkingSip=false, previous={...crowd.pose(visitor)};
  for(let frame=0;frame<3000;frame++) {
    crowd.update(1/60,null);
    const p=crowd.pose(visitor);
    assert(!blocked(p.x,p.z,.28));
    assert(Math.hypot(p.x-previous.x,p.z-previous.z)<.02);
    hadCup ||= p.hasCup;
    sipped ||= p.sip>.8;
    returned ||= sipped && p.activity==='walk' && Math.abs(p.z)<.83;
    carried ||= returned && p.activity==='walk' && p.hasCup;
    walkingSip ||= carried && p.activity==='walk' && p.sip>.65;
    previous={...p};
  }
  assert(hadCup && sipped && returned && carried && walkingSip);
});

test('a trusted bench transition seats the body at the bench and waits for the standing spot',()=>{
  const blocked=(x,z,r)=>Math.abs(x-5.8)<.45+r && z+r>1.65 && z-r<2;
  const [visitor]=Venues.makeVisitors([[[0,0],[14,0]]],blocked);
  const bench={id:'guarded',kind:'bench',x:5.8,z:1.02,heading:0,seatX:5.8,seatZ:1.76,
    seatY:.44,protectedSeat:true};
  const waiting={...visitor,id:12,x:4,length:4,z:-1.4};
  const crowd=Venues.createVisitorCrowd([visitor,waiting],blocked,[bench]);
  const p=crowd.pose(visitor), q=crowd.pose(waiting);
  for(let frame=0;frame<900 && p.sit<1;frame++) {
    crowd.update(1/60,null);
    if(blocked(p.x,p.z,.28)) assert(p.sit>0);
  }
  assert.equal(p.sit,1);
  assert(crowd.blocked(bench.seatX,bench.seatZ));
  assert(!crowd.blocked(bench.x,bench.z));
  assert(Math.hypot(p.x-bench.x,p.z-bench.z)<1.35);
  const player={x:bench.x,z:bench.z,radius:.30};
  for(let frame=0;frame<500;frame++) {
    crowd.update(1/60,player);
    assert(Math.hypot(p.x-player.x,p.z-player.z)>=.58-1e-8);
    assert.equal(q.activityPlace,undefined);
  }
  assert.equal(p.activity,'benchLeave');
  assert(p.sit>.65);
  for(let frame=0;frame<700 && p.activity!=='walk';frame++) crowd.update(1/60,null);
  assert.equal(p.sit,0);
  assert.equal(p.activity,'walk');
  assert(!blocked(p.x,p.z,.28));
});

test('two visitors talk off the walkway, facing one another, and both resume walking',()=>{
  const blocked=()=>false;
  const visitors=Venues.makeVisitors([[[0,0],[14,0]]],blocked);
  const crowd=Venues.createVisitorCrowd(visitors,blocked);
  const low=Venues.createVisitorCrowd(visitors,blocked);
  const [a,b]=visitors.map(v=>crowd.pose(v));
  let talked=false, faced=false, returned=false;
  for(let frame=0;frame<2400;frame++) {
    crowd.update(1/60,null);
    if(frame%2===1) low.update(1/30,null);
    const dx=b.x-a.x,dz=b.z-a.z;
    assert(Math.hypot(dx,dz)>=.56-1e-8);
    if(a.activity==='chat' && b.activity==='chat') {
      talked ||= a.chat>.5 && b.chat>.3;
      const aFacing=Math.sin(a.heading)*dx-Math.cos(a.heading)*dz;
      const bFacing=-Math.sin(b.heading)*dx+Math.cos(b.heading)*dz;
      faced ||= aFacing>.8 && bFacing>.8 && Math.abs(a.z)>.85 && Math.abs(b.z)>.85;
    }
    returned ||= talked && a.activity==='walk' && b.activity==='walk';
  }
  assert(talked && faced && returned);
  for(const visitor of visitors) assert.deepEqual(crowd.pose(visitor),low.pose(visitor));
});

test('visitor yields to a moving player off route and still completes the errand',()=>{
  const [visitor]=Venues.makeVisitors([[[0,0],[14,0]]],()=>false);
  const coffee={id:'counter',kind:'coffee',x:5.8,z:2.6,heading:0};
  const crowd=Venues.createVisitorCrowd([visitor],()=>false,[coffee]);
  let close=false,served=false;
  const player={x:3,z:1.45,radius:.30};
  for(let frame=0;frame<1200;frame++) {
    const p=crowd.pose(visitor), nextX=Math.min(7.8,player.x+.01);
    if(!crowd.blocked(nextX,player.z,player.radius)) player.x=nextX;
    crowd.update(1/60,player);
    const gap=Math.hypot(p.x-player.x,p.z-player.z);
    if(p.activity==='coffeeApproach') close ||= gap<1;
    assert(gap>=.58-1e-8);
    served ||= p.hasCup;
  }
  assert(close && served);
});

test('a distant cafe counter hands off while its previous visitor is still returning',()=>{
  const [base]=Venues.makeVisitors([[[0,0],[14,0]]],()=>false);
  const nearby={...base,x:4.4,length:3.8};
  const visitors=[base,{...nearby,id:1,z:1.7},{...nearby,id:2,z:-1.7}];
  const cafe={id:'counter',kind:'coffee',x:6,z:9,heading:0,
    via:[{x:6,z:.6},{x:6,z:4},{x:6,z:7.5}]};
  const crowd=Venues.createVisitorCrowd(visitors,()=>false,[cafe]);
  let handoff=false, previousFinished=false, thirdArrived=false, lastReached=false;
  for(let frame=0;frame<6600;frame++) {
    crowd.update(1/60,null);
    const [first,second,third]=visitors.map(visitor=>crowd.pose(visitor));
    const reserving=p=>['coffeeApproach','coffeeOrder','coffeeDrink'].includes(p.activity);
    assert([first,second,third].filter(reserving).length<=1);
    if(first.activity==='coffeeLeave' && (reserving(second) || reserving(third))) {
      assert(Math.hypot(first.x-cafe.x,first.z-cafe.z)>=1);
      handoff=true;
    }
    previousFinished ||= handoff && first.activity==='walk';
    thirdArrived ||= previousFinished && third.hasCup;
    lastReached ||= previousFinished && second.hasCup;
    if (thirdArrived && lastReached) break;
  }
  assert(handoff && previousFinished && lastReached && thirdArrived);
});

test('the visitor eases their reach out and back as coffee is handed over',()=>{
  const [visitor]=Venues.makeVisitors([[[0,0],[14,0]]],()=>false);
  const cafe={id:'counter',kind:'coffee',x:5,z:1.8,heading:0};
  const crowd=Venues.createVisitorCrowd([visitor],()=>false,[cafe]);
  const p=crowd.pose(visitor);
  let partial=false, reached=false, blend=false;
  for(let frame=0;frame<900;frame++) {
    const before=p.orderReach;
    crowd.update(1/60,null);
    assert(p.orderReach>=0 && p.orderReach<=1);
    assert(Math.abs(p.orderReach-before)<.16);
    partial ||= p.activity==='coffeeOrder' && p.orderReach>.02 && p.orderReach<.6;
    reached ||= p.activity==='coffeeOrder' && p.orderReach>.86;
    blend ||= p.hasCup && p.orderReach>.12;
  }
  assert(partial && reached && blend && p.orderReach<.01);
});

test('a long unobstructed leg to the counter does not count as a stalled errand',()=>{
  const [visitor]=Venues.makeVisitors([[[0,0],[14,0]]],()=>false);
  const place={id:'long-counter',kind:'coffee',x:5,z:13,heading:0,via:[{x:5,z:1}]};
  const crowd=Venues.createVisitorCrowd([visitor],()=>false,[place]);
  let served=false,returned=false;
  for (let i=0;i<60*66;i++) {
    crowd.update(1/60,null);
    const p=crowd.pose(visitor);
    served ||= p.activity==='coffeeDrink' && p.hasCup;
    returned ||= served && p.activity==='walk' && Math.abs(p.z)<1;
  }
  assert(served && returned);
});
