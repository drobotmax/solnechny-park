const {test} = require('node:test');
const assert = require('node:assert/strict');
const Zoo = require('../park-zoo.js');
const Feeding = require('../park-zoo-feeding.js');
const Venues = require('../park-venues.js');
const Meshes = require('../park-meshes.js');

const tick=1/60;

test('the keeper brings a branch and the elephant takes it on two walk-up cycles',()=>{
  const zoo=Zoo.create(), seen=new Set();
  let branchMoved=false, rollingBeforeTake=false, took=0;
  let previous=null, lastPhase='';
  for(let i=0;i<70/tick;i++) {
    Feeding.update(zoo,tick,Feeding.start,(x,z,r)=>Zoo.solid(x,z,r));
    Zoo.update(zoo,tick);
    const event=zoo.feeding, photo=Feeding.photo(zoo);
    assert(!Zoo.solid(event.keeper.x,event.keeper.z,.57));
    assert(!Zoo.solid(event.cart.x,event.cart.z,.58));
    if(previous) assert(Math.hypot(event.keeper.x-previous.x,event.keeper.z-previous.z)<=1.48*tick+1e-8);
    seen.add(event.phase);
    rollingBeforeTake ||= event.rolling && event.phase==='approach' && !photo;
    if(photo?.taking) {
      assert.deepEqual(photo.tip,photo.branch);
      assert(photo.branch[1]>1.65 && photo.head[1]>photo.branch[1]);
      assert(event.animal.feeding);
      if(lastPhase!=='take') took++;
    }
    branchMoved ||= event.raised>.9 && event.branch.y>1.95;
    previous={...event.keeper};
    lastPhase=event.phase;
  }
  assert.equal(took,2);
  assert(branchMoved && rollingBeforeTake && seen.has('depart'));
});

test('assigned spectators reach separate places, then leave and resume walking',()=>{
  const routes=[[[-124,-59.9],[-108,-59.9]],[[-105,-66],[-105,-54]]];
  const blocked=(x,z,r)=>Zoo.solid(x,z,r);
  const visitors=Venues.makeVisitors(routes,blocked);
  const crowd=Venues.createVisitorCrowd(visitors,blocked);
  let paired=false, departed=false;
  const watched=new Set();
  for(let frame=0;frame<60*32;frame++) {
    crowd.watch(Feeding.audience,frame<60*16,Feeding.start);
    crowd.update(tick,Feeding.start);
    const poses=visitors.map(v=>crowd.pose(v));
    const watching=poses.filter(p=>p.activity==='watch');
    for(const p of watching) watched.add(p);
    paired ||= watching.length===2 && watching[0].activityPlace!==watching[1].activityPlace;
    departed ||= watched.size===2 && [...watched].every(p=>p.activity==='walk');
    for(const p of poses) assert(!blocked(p.x,p.z,.28));
  }
  assert(paired && departed);
});

test('feeding actors stay behind a temporary blockage and player can move outward from an overlap',()=>{
  const zoo=Zoo.create();
  for(let i=0;i<260;i++) Feeding.update(zoo,tick,Feeding.start,(x)=>x> -133);
  const {keeper,cart,phase}=zoo.feeding;
  assert.equal(phase,'approach');
  assert(cart.x<=-133);
  assert(Feeding.blocked(zoo,keeper.x,keeper.z,.30));
  assert(!Feeding.blocked(zoo,keeper.x-.025,keeper.z,.30,keeper.x,keeper.z));
});

test('the cart, rotating wheel, branch and trunk have finite nonempty reusable geometry',()=>{
  for(const part of ['cart','wheel','branch','trunk']) {
    const geo=new Meshes.Geometry();
    Feeding.model(geo,part);
    assert(geo.data.length>200 && geo.data.every(Number.isFinite),part);
  }
});
