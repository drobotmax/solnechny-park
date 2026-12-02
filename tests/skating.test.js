const {test}=require('node:test');
const assert=require('node:assert/strict');
const Skating=require('../park-skating.js');
const Outing=require('../park-outing.js');
const Train=require('../park-avenue-train.js');

function park(options={}) {
  const actor={stamina:10};
  const changes=[];
  let opened=0;
  const outing=Outing.create(actor,Train.make(),{cx:36,cz:-375},{
    blocked:()=>false,height:()=>0,surface:()=>3,changed:()=>{},openClub:()=>++opened,
    clubChanged:snapshot=>changes.push(snapshot),...options
  });
  outing.begin();
  Object.assign(actor,Skating.station,{v:0,stamina:10});
  return {actor,outing,club:outing.club,changes,opened:()=>opened};
}

test('the physical club offers rolls for sale, leaves wallet authoritative, and gates the second upgrade',()=>{
  const {actor,outing,club,changes,opened}=park();
  assert.equal(outing.prompt().id,'skating-club');
  outing.act();
  assert.equal(opened(),1);
  assert(!club.purchase('bearings'));
  actor.x+=10;
  assert(!club.purchase('skates'));
  Object.assign(actor,Skating.station);
  assert(club.purchase('skates'));
  assert.equal(outing.state.money,240);
  assert(!club.purchase('skates'));
  assert(!club.purchase('bearings'));
  assert.equal(changes.length,1);
  assert(!Object.hasOwn(changes[0],'money'));
  assert(club.toggle());
  assert(club.state.equipped);
});

test('the three-cone walking errand resumes at its saved objective, unlocks skates and bearings only once',()=>{
  const first=park();
  assert(first.club.startErrand());
  Object.assign(first.actor,Skating.errand[1]);
  first.outing.act();
  assert.equal(first.club.state.errand.index,0);
  Object.assign(first.actor,Skating.errand[0]);
  assert.equal(first.outing.prompt().id,'skating-check');
  first.outing.act();
  const saved=JSON.parse(JSON.stringify(first.club.snapshot()));
  const play=park();
  assert(play.club.restore(saved));
  assert.equal(play.club.state.errand.index,1);
  assert.equal(play.outing.challengeStep().point,Skating.errand[1]);
  assert(!play.club.toggle());
  for(const cone of Skating.errand.slice(1)) {
    Object.assign(play.actor,cone);
    play.outing.act();
  }
  Object.assign(play.actor,Skating.station);
  assert.equal(play.outing.prompt().id,'skating-return');
  play.outing.act();
  assert(play.club.state.owned && play.club.state.errand.cleared);
  assert.equal(play.outing.state.money,600);
  assert(!play.club.startErrand());
  assert(play.club.purchase('bearings'));
  assert.equal(play.outing.state.money,420);
  assert(!play.club.purchase('bearings'));
  assert.equal(play.outing.state.money,420);
});

function driveGates({actor,outing,club}) {
  const step=1/60;
  for(let i=0;i<130;i++) outing.motion(step,{},2.88,1,10);
  for(let attempts=0;attempts<760 && club.state.trial.phase==='running';attempts++) {
    const gate=Skating.gates[club.state.trial.passed], beyond=.40;
    const x=gate.x+Math.sin(gate.heading)*beyond,z=gate.z-Math.cos(gate.heading)*beyond;
    const yaw=Math.atan2(x-actor.x,actor.z-z);
    outing.motion(step,{up:true},yaw,1,10);
  }
}

test('only an active timed run clears the marked lane for skating',()=>{
  const {club}=park();
  const first=Skating.gates[0],last=Skating.gates.at(-1);
  assert(!club.inTrialLane(first.x,first.z));
  assert(club.startSlalom());
  for(const gate of Skating.gates) assert(club.inTrialLane(gate.x,gate.z));
  assert(!club.inTrialLane(first.x+4,first.z));
  assert(!club.inTrialLane(Skating.station.x,Skating.station.z-4));
  assert(!club.inTrialLane(last.x,last.z+4));
  assert(club.cancel());
  assert(!club.inTrialLane(first.x,first.z));
});

test('loaned slalom restarts safely, has a clock, and awards a first clear without repeat currency',()=>{
  const first=park();
  assert(first.club.startSlalom());
  assert(first.club.state.loaned);
  assert.equal(first.club.state.trial.phase,'countdown');
  const interrupted=JSON.parse(JSON.stringify(first.club.snapshot()));
  const second=park();
  assert(second.club.restore(interrupted));
  assert(!second.club.state.loaned);
  assert(!second.club.state.owned);
  assert(second.club.startSlalom());
  driveGates(second);
  assert.equal(second.club.state.trial.phase,'finished');
  assert(second.club.state.owned && second.club.state.trial.won && !second.club.state.loaned);
  assert(second.club.state.trial.best>0 && second.club.state.trial.best<Skating.duration);
  assert.equal(second.outing.state.money,600);
  second.outing.stopWalking();
  Object.assign(second.actor,Skating.station);
  assert(second.club.startSlalom());
  driveGates(second);
  assert.equal(second.club.state.trial.phase,'finished');
  assert.equal(second.outing.state.money,600);
});

test('retry starts at the same line after a finish or timeout and keeps the best result',()=>{
  let blocked=false, restartCount=0;
  const play=park({
    blocked:(x,z)=>blocked && Math.hypot(x-Skating.station.x,z-Skating.station.z)<.5,
    slalomRestarted:()=>restartCount++
  });
  const {actor,outing,club}=play;
  assert(club.purchase('skates') && club.toggle() && club.startSlalom());
  driveGates(play);
  assert.equal(club.state.trial.phase,'finished');
  const saved=club.snapshot();
  const {x,z,heading}=Skating.station;
  const finish=[actor.x,actor.z];
  assert.equal(outing.challengeControl()?.label,'Ещё заезд');

  blocked=true;
  outing.challengeAction();
  assert.deepEqual([actor.x,actor.z],finish);
  assert.equal(club.state.trial.phase,'finished');
  assert.equal(restartCount,0);

  blocked=false;
  actor.heading=0;
  actor.v=4;
  outing.challengeAction();
  assert.deepEqual([actor.x,actor.z,actor.heading,actor.v],[x,z,heading,0]);
  assert.equal(club.state.trial.phase,'countdown');
  assert.equal(club.state.trial.passed,0);
  assert.deepEqual(club.snapshot(),saved);

  club.timeBeforeMove(2);
  actor.x+=9;
  club.trialStep(Skating.duration,actor);
  assert.equal(club.state.trial.phase,'failed');
  const timeout=actor.x;
  assert.equal(outing.challengeControl()?.label,'Ещё заезд');
  actor.x+=12;
  assert.equal(outing.challengeControl(),null);
  outing.challengeAction();
  assert.equal(actor.x,timeout+12);
  actor.x=timeout;
  outing.challengeAction();
  assert.deepEqual([actor.x,actor.z,actor.heading,actor.v],[x,z,heading,0]);
  assert.equal(club.state.trial.phase,'countdown');
  assert.deepEqual(club.snapshot(),saved);
  assert.equal(outing.state.money,240);
  assert.equal(restartCount,2);
});

test('skates have incremental pavement speed, limited rough speed, and safe blocking',()=>{
  let surface=3,blocked=false,allowed=true;
  const {actor,outing,club}=park({surface:()=>surface,blocked:(x)=>blocked&&x>46,equipmentAllowed:()=>allowed});
  const travel=yaw=>{for(let i=0;i<80;i++) outing.motion(1/60,{up:true},yaw,1,10);return actor.v;};
  assert(Math.abs(travel(0)-2.4)<.02);
  outing.stopWalking();
  Object.assign(actor,Skating.station);
  assert(club.purchase('skates') && club.toggle());
  assert(Math.abs(travel(0)-Skating.speeds.standard)<.02);
  const saved=club.snapshot();
  assert(club.restore({...saved,bearings:true,trial:{won:true,best:9.5}}));
  assert(Math.abs(travel(0)-Skating.speeds.bearings)<.02);
  surface=1;
  assert(travel(0)<2.4);
  surface=3;blocked=true;
  outing.stopWalking();
  Object.assign(actor,Skating.station);
  assert(travel(Math.PI/2)<.02);
  assert(actor.x<=46);
  allowed=false;
  assert(Math.abs(travel(Math.PI)-2.4)<.02);
  assert(!outing.state.skating);
});

test('only the next forward gate counts and failure leaves the loan and clear status unset',()=>{
  const play=park();
  const {actor,outing,club}=play, step=1/60;
  assert(club.startSlalom());
  for(let i=0;i<135;i++) outing.motion(step,{},2.88,1,10);
  const gate=Skating.gates[1];
  const fx=Math.sin(gate.heading),fz=-Math.cos(gate.heading);
  const before={x:gate.x-fx,z:gate.z-fz},after={x:gate.x+fx,z:gate.z+fz};
  assert.equal(Skating.crossing(gate,after,before),null);
  assert.equal(Skating.crossing(gate,before,after),.5);
  Object.assign(actor,after);
  club.trialStep(step,before);
  assert.equal(club.state.trial.passed,0);
  for(let i=0;i<850;i++) outing.motion(step,{},2.88,1,10);
  assert.equal(club.state.trial.phase,'failed');
  assert(!club.state.owned && !club.state.loaned && !club.state.trial.won);
  assert.equal(outing.state.money,600);
});
