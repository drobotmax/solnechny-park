const {test}=require('node:test');
const assert=require('node:assert/strict');
const Outing=require('../park-outing.js');
const Checkpoint=require('../park-walk-checkpoint.js');
const Skating=require('../park-skating.js');
const Train=require('../park-avenue-train.js');

function open(options={}) {
  const car={stamina:10},cam={yaw:1.4,orbit:.2,pitch:.16,dist:4.8,top:false};
  const outing=Outing.create(car,Train.make(),{cx:36,cz:-375},{
    blocked:()=>false,surface:()=>3,height:()=>0,water:()=>true,changed:()=>{},...options
  });
  outing.begin();
  return {outing,car,cam};
}

function read(play,env) {
  return JSON.parse(JSON.stringify(Checkpoint.take(play.outing,play.car,play.cam,env)));
}

function restore(play,saved,env,position=true) {
  return Checkpoint.restore(play.outing,play.car,play.cam,saved,env,position);
}

test('a paid catamaran keeps the 510 ₽ balance and same vessel after repeated construction',()=>{
  const source=open();
  const {outing,car}=source;
  const boat=outing.state.vessels[1];
  Object.assign(car,boat.board,{v:0});
  assert.equal(outing.prompt().id,'catamaran');
  outing.act();
  assert.equal(outing.state.money,510);
  assert.equal(outing.state.mode,'sail');
  car.z+=3;
  Object.assign(boat,{x:car.x,z:car.z});
  const saved=read(source,{place:'boats'});
  const first=open();
  assert.equal(first.outing.state.money,600);
  assert(restore(first,saved));
  assert.equal(first.outing.state.money,510);
  assert.equal(first.outing.state.mode,'sail');
  assert.equal(first.outing.state.vehicle,first.outing.state.vessels[1]);
  assert.equal(first.car.z,car.z);
  assert.equal(first.car.v,0);
  const second=open();
  assert(restore(second,read(first)));
  assert.equal(second.outing.state.money,510);
  assert.equal(second.outing.state.mode,'sail');
});

test('restoring an unavailable vessel falls back to its safe boarding point without undoing payment',()=>{
  const source=open(),boat=source.outing.state.vessels[0];
  Object.assign(source.car,boat.board,{v:0});
  source.outing.act();
  const saved=read(source);
  const next=open({water:()=>false});
  assert(restore(next,saved));
  assert.equal(next.outing.state.mode,'walk');
  assert.equal(next.outing.state.money,525);
  assert.deepEqual([next.car.x,next.car.z],[boat.board.x,boat.board.z]);
  assert.equal(next.outing.state.vehicle,null);
});

test('fast travel leaves its new pose and navigation while keeping the wallet, objectives, equipment, and dusk',()=>{
  const source=open(),s=source.outing.state;
  Object.assign(source.car,Skating.station);
  assert(source.outing.club.purchase('skates') && source.outing.club.toggle());
  s.caught=3;s.hotDogs=2;s.chase.wins=2;s.race.paid=true;s.race.best=12.6;
  Object.assign(source.outing.route,{started:true,completed:2});
  Object.assign(s.hunt,{phase:'search',picked:[0,2]});
  Object.assign(s.delivery,{phase:'carrying',remaining:12.5});
  Object.assign(s.photo,{active:true,completed:1,time:2.3});
  const saved=read(source,{place:'skating',preset:'natural',destination:'shore',eveningTurn:3,clock:{time:()=>102.1}});
  let time=null;
  const next=open(),previous={x:-112.5,z:-58,heading:-2.64};
  Object.assign(next.car,previous);
  assert(restore(next,saved,{clock:{restore:n=>time=n},setNavigation:()=>assert.fail('old navigation applied')},false));
  assert.deepEqual([next.car.x,next.car.z,next.car.heading],[previous.x,previous.z,previous.heading]);
  assert(next.outing.club.state.owned && next.outing.club.state.equipped);
  for (const key of ['money','caught','hotDogs']) assert.equal(next.outing.state[key],s[key]);
  for (const key of ['hunt','delivery','photo']) assert.deepEqual(next.outing.state[key],s[key]);
  assert.deepEqual(next.outing.route,source.outing.route);
  assert.equal(next.outing.state.chase.wins,2);
  assert.equal(next.outing.state.race.paid,true);
  assert.equal(next.outing.state.race.best,12.6);
  assert.equal(time,102.1);
});

test('a walking reload avoids invalid or blocked poses and bounds camera and objective inputs',()=>{
  const play=open({blocked:(x,z)=>Math.hypot(x-40,z+250)<.15});
  let navigation;
  const env={setNavigation:(...args)=>navigation=args};
  assert(restore(play,{version:1,money:120,mode:'walk',position:{x:40,z:-250,heading:99},
    place:'skating',camera:{yaw:14,pitch:2,dist:-4},destination:'shore',eveningTurn:2,
    photo:{active:true,completed:99},hunt:{phase:'search',picked:[0,0,-1,999]}},env));
  assert.equal(play.outing.state.money,120);
  assert(!play.outing.walkBlocked(play.car.x,play.car.z));
  assert(Math.hypot(play.car.x-40,play.car.z+250)<.85);
  assert.equal(play.cam.pitch,1.25);
  assert.equal(play.cam.dist,1.65);
  assert.deepEqual(navigation,['shore',2]);
  assert.equal(play.outing.state.photo.completed,3);
  assert(!play.outing.state.photo.active);
  assert.deepEqual(play.outing.state.hunt.picked,[0]);
  const previous={...play.car};
  assert(restore(play,{version:1,mode:'walk',position:{x:999999,z:-250,heading:0}}));
  assert.deepEqual(play.car,previous);
  assert(!restore(play,{version:2,money:4}));
  assert.equal(play.outing.state.money,120);
});

test('a city checkpoint resumes next to a newly occupied parking space',()=>{
  const saved={version:1,world:'city',mode:'walk',money:531,position:{x:-764.7,z:-1825,heading:1.04},
    club:{version:1,owned:true,equipped:true,bearings:true}};
  const bounds={minX:-2560,maxX:512,minZ:-2304,maxZ:768};
  const play=open({blocked:(x,z)=>Math.abs(x+764.7)<=2.45 && Math.abs(z+1825)<=1.18});
  assert(restore(play,saved,{bounds}));
  const distance=Math.hypot(play.car.x-saved.position.x,play.car.z-saved.position.z);
  assert.ok(distance>1.18 && distance<=4,'the saved walk stays in the same part of the city');
  assert.equal(play.car.heading,saved.position.heading);
  assert.equal(play.outing.state.money,531);
  assert(play.outing.club.onSkates());
  assert(!play.outing.walkBlocked(play.car.x,play.car.z));
});

test('city car and scooter checkpoints restore the same vehicle and wallet without charging',()=>{
  const bounds={minX:-2560,maxX:512,minZ:-2304,maxZ:768};
  const position={x:-105,z:-745,heading:.43};
  for(const [mode,collection,money] of [['drive','roadCars',600],['scooter','scooters',565]]) {
    const source=open({cityTransport:true});
    const vehicle=source.outing.state[collection].find(item=>item.id==='bridge');
    Object.assign(source.car,Outing.local(vehicle,vehicle.radius+.54,0));
    source.outing.act();
    assert.equal(source.outing.state.mode,mode);
    const saved=read(source);
    saved.position=position;
    saved.world='city';
    assert.deepEqual(saved.vehicle,{mode,id:'bridge'});
    const resumed=open({cityTransport:true});
    assert(restore(resumed,saved,{bounds}));
    const fleet=resumed.outing.state[collection];
    assert.equal(fleet.filter(item=>item.id==='bridge').length,1);
    assert.equal(resumed.outing.state.vehicle,fleet.find(item=>item.id==='bridge'));
    assert.equal(resumed.car.x,position.x);
    assert.equal(resumed.car.z,position.z);
    assert.equal(resumed.outing.state.money,money);
  }
});

test('a park save made before the bridge car was parked resumes close by',()=>{
  const world={cityTransport:true,blocked:(x,z)=>x>17 && x<20 && Math.abs(z+421)<1.5};
  const play=open(world);
  const vehicle=play.outing.state.roadCars.find(item=>item.id==='bridge');
  const saved={version:1,mode:'walk',money:451,position:{x:vehicle.x,z:vehicle.z,heading:-.32}};
  assert(play.outing.walkBlocked(vehicle.x,vehicle.z));
  assert(restore(play,saved));
  assert(!play.outing.walkBlocked(play.car.x,play.car.z));
  assert(Math.hypot(play.car.x-vehicle.x,play.car.z-vehicle.z)<=4);
  assert.equal(play.outing.state.money,451);
  const reopened=open(world);
  assert(restore(reopened,read(play)));
  assert.equal(reopened.car.x,play.car.x);
  assert.equal(reopened.car.z,play.car.z);
});

test('the Beetle resumes a drive by identity and a missing model falls back to walking',()=>{
  const home=[-986.74,-1700.54,.4191];
  const options={cityTransport:true,cityBeetle:home};
  const bounds={minX:-2560,maxX:512,minZ:-2304,maxZ:768};
  const play=open(options);
  const beetle=play.outing.state.roadCars.find(vehicle=>vehicle.id==='beetle');
  assert(play.outing.walkBlocked(home[0],home[1]));
  Object.assign(play.car,Outing.local(beetle,-1.46,0));
  assert.match(play.outing.prompt().label,/Жука/);
  play.outing.act();
  assert.equal(play.outing.state.vehicle,beetle);
  assert.equal(play.outing.state.money,600);
  const saved=read(play);
  saved.position={x:-1035,z:-1768,heading:1.9};
  saved.world='city';
  assert.deepEqual(saved.vehicle,{mode:'drive',id:'beetle'});
  const resumed=open(options);
  assert(restore(resumed,saved,{bounds}));
  assert.equal(resumed.outing.state.vehicle.id,'beetle');
  assert.equal(resumed.car.x,saved.position.x);
  assert(!resumed.outing.walkBlocked(home[0],home[1]));
  assert(resumed.outing.walkBlocked(saved.position.x,saved.position.z));
  resumed.outing.begin();
  assert(resumed.outing.walkBlocked(home[0],home[1]));
  const unavailable=open({cityTransport:true});
  assert(restore(unavailable,saved,{bounds}));
  assert.equal(unavailable.outing.state.mode,'walk');
  assert.equal(unavailable.outing.state.vehicle,null);
  assert(!unavailable.outing.walkBlocked(home[0],home[1]));
  assert.equal(unavailable.outing.state.money,600);
});

test('paid wheeled transport restores directly, while explicit travel leaves it at home',()=>{
  const source=open(),bike=source.outing.state.bike;
  Object.assign(source.car,bike,{v:0});
  assert.equal(source.outing.prompt().id,'bike');
  source.outing.act();
  assert.equal(source.outing.state.money,555);
  source.car.x+=1.8;
  Object.assign(bike,{x:source.car.x});
  const saved=read(source);
  const resumed=open();
  assert(restore(resumed,saved));
  assert.equal(resumed.outing.state.mode,'bike');
  assert.equal(resumed.outing.state.vehicle,resumed.outing.state.bike);
  assert.equal(resumed.car.x,source.car.x);
  assert.equal(resumed.outing.state.money,555);
  const travel=open();
  assert(restore(travel,saved,{},false));
  assert.equal(travel.outing.state.vehicle,null);
  assert.equal(travel.outing.state.bike.x,Outing.bicycle.x);
  assert.equal(travel.outing.state.money,555);
});
