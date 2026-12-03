const {test} = require('node:test');
const assert = require('node:assert/strict');
const Outing = require('../park-outing.js');
const Train = require('../park-avenue-train.js');
const CityLife = require('../park-city-life.js');

function game(options={}) {
  const actor = {odo:0,stamina:4}, rules = {denyExit:false};
  const outing = Outing.create(actor,Train.make(),{cx:36,cz:-375},{
    blocked:() => rules.denyExit, height:() => 0, surface:() => 3, changed:() => {},
    water:(x,z,radius) => x - radius > 236 && x + radius < 286 && z - radius > -290 && z + radius < -230,
    ...options
  });
  outing.begin();
  return {actor,outing,rules};
}

const pose = ({x,z,heading}) => ({x,z,heading});

test('a city car stops against traffic and people, then reverses away',()=>{
  for (const [type,halfLength] of [['car',2.18],['person',.32],['tram',6.73]]) {
    const body={type,x:-2000,z:0,heading:0}, sounds=[];
    const {actor,outing}=game({cityTransport:true,cityBeetle:[body.x,14,0],
      trafficBlocked:(next,before)=>CityLife.blocked([body],next,before),
      playSound:name=>sounds.push(name)});
    const beetle=outing.state.roadCars.find(vehicle=>vehicle.id==='beetle');
    Object.assign(actor,Outing.local(beetle,-1.46,0));
    assert.equal(outing.prompt().vehicle,beetle);
    outing.act();
    assert.equal(outing.state.mode,'drive');
    for (let i=0;i<420;i++) outing.motion(1/120,{up:true},0,1,4);
    const contact=halfLength+beetle.axle+beetle.radius;
    assert.ok(actor.z>=contact-1e-5 && actor.z<contact+.10,`${type} stopped the car at ${actor.z}`);
    assert.equal(actor.v,0);
    assert.ok(sounds.includes('bump'));
    for (let i=0;i<120;i++) outing.motion(1/120,{down:true},0,1,4);
    assert.ok(actor.z>contact+1.6,`${type} still allows reverse`);
  }
});

test('the five painted rentals and bicycle keep separate positions and charge the chosen vehicle', () => {
  const {actor,outing} = game();
  const {carts,bike} = outing.state;
  assert.deepEqual(carts.map(cart=>cart.color),['синий','синий','красный','жёлтый','жёлтый']);
  const initial = carts.map(pose);
  const red = carts.find(cart=>cart.model==='carRed');
  Object.assign(actor,Outing.local(red,0,-1.9));
  assert.equal(outing.prompt().vehicle,red);
  outing.act();
  assert.equal(outing.state.mode,'drive');
  assert.equal(outing.state.money,500);
  for (let i = 0; i < 160; i++) outing.motion(1/120,{up:true},0,1,4);
  assert(Math.hypot(red.x - initial[2].x,red.z - initial[2].z) > 1);
  for (const [i,cart] of carts.entries()) if (cart !== red) assert.deepEqual(pose(cart),initial[i]);
  outing.act();
  assert.equal(outing.state.vehicle,red);
  actor.v = 0;
  outing.act();
  assert.equal(outing.state.mode,'walk');
  assert(!outing.walkBlocked(actor.x,actor.z));

  Object.assign(actor,Outing.local(bike,1,0));
  assert.equal(outing.prompt().id,'bike');
  outing.act();
  assert.equal(outing.state.mode,'bike');
  assert.equal(outing.state.money,455);
  const parked = pose(bike);
  for (let i = 0; i < 120; i++) outing.motion(1/120,{up:true},0,1,4);
  assert(Math.hypot(bike.x - parked.x,bike.z - parked.z) > 1);
});

test('the parked fleet stays clear of the full train route', () => {
  const {outing} = game();
  for (let distance = 0; distance < Train.length; distance += .5) {
    const train = Train.make(distance);
    for (const vehicle of [...outing.state.carts,outing.state.bike]) {
      for (const back of [-vehicle.axle,0,vehicle.axle]) {
        const point = Outing.local(vehicle,0,back);
        assert(!Train.blockedAt(train,point.x,point.z,vehicle.radius));
      }
    }
  }
});

test('a scooter charges once, parks where it stops and respects a blocked pickup',()=>{
  const {actor,outing,rules}=game({cityTransport:true});
  const scooter=outing.state.scooters.find(vehicle=>vehicle.id==='bridge');
  Object.assign(actor,Outing.local(scooter,1,0));
  assert.equal(outing.prompt().id,'scooter');
  rules.denyExit=true;
  outing.act();
  assert.equal(outing.state.mode,'walk');
  assert.equal(outing.state.money,600);
  rules.denyExit=false;
  outing.act();
  assert.equal(outing.state.mode,'scooter');
  assert.equal(outing.state.vehicle,scooter);
  assert.equal(outing.state.money,565);
  const before=pose(scooter);
  for(let i=0;i<240;i++) outing.motion(1/120,{up:true},0,1,4);
  assert(actor.v>6 && Math.hypot(scooter.x-before.x,scooter.z-before.z)>6);
  outing.act();
  assert.equal(outing.state.vehicle,scooter);
  actor.v=0;
  const stop=pose(scooter);
  outing.act();
  assert.equal(outing.state.mode,'walk');
  assert.deepEqual(pose(scooter),stop);
  assert(!outing.walkBlocked(actor.x,actor.z));
  assert.equal(outing.state.money,565);
});

test('a full-size city car drives and can be reboarded for free',()=>{
  const {actor,outing}=game({cityTransport:true});
  const car=outing.state.roadCars.find(vehicle=>vehicle.id==='selezneva');
  Object.assign(actor,Outing.local(car,1.64,0));
  assert.equal(outing.prompt().vehicle,car);
  outing.act();
  assert.equal(outing.state.mode,'drive');
  assert.equal(outing.state.vehicle,car);
  for(let i=0;i<380;i++) outing.motion(1/120,{up:true},0,1,4);
  assert(actor.v>12);
  actor.v=0;
  outing.act();
  assert.equal(outing.state.mode,'walk');
  outing.act();
  assert.equal(outing.state.vehicle,car);
  assert.equal(outing.state.money,600);
});

test('both boats stay in water and a blocked dock return keeps the complete ride state', () => {
  for (const kind of ['boat','catamaran']) {
    const {actor,outing,rules} = game();
    const vessel = outing.state.vessels.find(item=>item.kind===kind);
    Object.assign(actor,vessel.board);
    assert.equal(outing.prompt().id,kind);
    outing.act();
    assert.equal(outing.state.mode,'sail');
    assert.equal(outing.state.vehicle,vessel);
    assert.equal(outing.state.money,600-vessel.price);
    for (let i = 0; i < 2100; i++) outing.motion(1/120,{up:true},0,1,4);
    assert(Math.hypot(actor.x-vessel.home.x,actor.z-vessel.home.z) > 25);
    assert(actor.x < 286);
    const onWater = pose(actor), balance = outing.state.money;
    rules.denyExit = true;
    outing.act();
    assert.deepEqual(pose(actor),onWater);
    assert.deepEqual(pose(vessel),onWater);
    assert.equal(outing.state.mode,'sail');
    assert.equal(outing.state.vehicle,vessel);
    assert.equal(outing.state.money,balance);
    rules.denyExit = false;
    outing.act();
    assert.equal(outing.state.mode,'walk');
    assert.equal(outing.state.vehicle,null);
    assert.notEqual(Outing.dockHeight(actor.x,actor.z),null);
    assert.deepEqual(pose(vessel),pose(vessel.home));
    assert.equal(outing.state.money,balance);
    assert.equal(outing.state.messageTime,0);
  }
});

test('guard tag gives a head start, catches idle players and grants one timed reward', () => {
  const {actor,outing} = game();
  const {chase,guard} = outing.state;
  const [x,z,heading] = Outing.tours.chase;
  Object.assign(actor,{x,z,heading});
  const guardStart = pose(guard);
  assert.equal(outing.prompt().id,'chase');
  outing.act();
  assert(chase.active);
  outing.tick(2,4);
  assert.deepEqual(pose(guard),guardStart);
  assert.equal(outing.prompt().id,'chase-stop');
  for (let i = 0; i < 25; i++) outing.tick(.1,4);
  assert(!chase.active);
  assert.equal(outing.state.money,600);
  assert.match(outing.state.message,/догнал/);

  outing.act();
  assert(chase.active);
  actor.x -= 200;
  for (let i = 0; i < 280; i++) outing.tick(.1,4);
  assert(!chase.active);
  assert.equal(chase.wins,1);
  assert.equal(outing.state.money,680);
  outing.tick(1,4);
  assert.equal(outing.state.money,680);
});

test('the rowboat sweeps and feathers its oars while rowing, then settles on braking',()=>{
  const {actor,outing}=game();
  const vessel=outing.state.vessels.find(v=>v.kind==='boat');
  Object.assign(actor,vessel.board);outing.act();
  const rest=Outing.oarPose(vessel,1),poses=[];
  for(let i=0;i<120;i++){outing.motion(1/120,{up:true},0,1,4);poses.push(Outing.oarPose(vessel,1));}
  assert(Math.max(...poses.map(p=>p.yaw))-Math.min(...poses.map(p=>p.yaw))>.6);
  assert(Math.max(...poses.map(p=>p.tilt))-Math.min(...poses.map(p=>p.tilt))>.4);
  for(let i=0;i<180;i++)outing.motion(1/120,{turbo:true},0,1,4);
  assert(Math.abs(Outing.oarPose(vessel,1).tilt-rest.tilt)<.003);
});
