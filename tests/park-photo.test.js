const { test } = require('node:test');
const assert = require('node:assert/strict');
const Photo = require('../park-photo.js');
const Outing = require('../park-outing.js');
const Train = require('../park-avenue-train.js');
const Zoo = require('../park-zoo.js');
const Feeding = require('../park-zoo-feeding.js');

const course = Outing.photoCourse;

function viewAt(actor, [x,y,z], {mode = 'walk',zoom = 1,aspect = 16/9,bird = null} = {}) {
  const eyeY = mode === 'walk' ? 1.86 : 1.6;
  const yaw = Math.atan2(x-actor.x,actor.z-z);
  const pitch = Math.atan2(y-eyeY,Math.hypot(x-actor.x,z-actor.z));
  const c = Math.cos(yaw), s = Math.sin(yaw), p = Math.cos(pitch), q = Math.sin(pitch);
  const right = [c,0,s], up = [-s*q,p,c*q], back = [-s*p,-q,c*p];
  const translate = axis => -(actor.x*axis[0]+eyeY*axis[1]+actor.z*axis[2]);
  const view = [right[0],up[0],back[0],0,right[1],up[1],back[1],0,right[2],up[2],back[2],0,
    translate(right),translate(up),translate(back),1];
  const focal = 1 / Math.tan(Photo.lensFov(55*Math.PI/180,aspect,zoom)/2);
  return {actor,mode,view,projection:[focal/aspect,0,0,0,0,focal],bird,time:0};
}

test('buoy needs the dock tip and an actual close-up at wide and narrow aspect ratios', () => {
  const target = [course.buoy.x,.48+Photo.buoyLift(0),course.buoy.z];
  for (const aspect of [16/9,390/844]) {
    assert(!Photo.grade('buoy',course,viewAt(course.tip,target,{aspect})).ready);
    const close = viewAt(course.tip,target,{aspect,zoom:4});
    assert(Photo.grade('buoy',course,close).ready);
    const away = viewAt(course.tip,[course.tip.x-20,.5,course.tip.z],{aspect,zoom:4});
    assert(!Photo.grade('buoy',course,away).ready);
  }
  assert(!Photo.grade('buoy',course,viewAt(course.station,target,{zoom:4})).ready);
});

test('a perched gull and an offscreen flying gull cannot satisfy the flight shot', () => {
  const waiting = Photo.gullPose(course,1,0), flying = Photo.gullPose(course,5.6,0);
  const frame = bird => viewAt(course.tip,[bird.x,bird.y,bird.z],{bird});
  assert(!Photo.grade('gull',course,frame(waiting)).ready);
  assert(Photo.grade('gull',course,frame(flying)).ready);
  const facingAway = viewAt(course.tip,[course.tip.x-18,2,course.tip.z],{bird:flying});
  assert(!Photo.grade('gull',course,facingAway).ready);
});

test('a broadside shot from a boat fits the whole pier in either orientation', () => {
  const [base,tip] = course.pierEnds;
  const aim = tip.map((coordinate,i) => (base[i]+coordinate)/2);
  for (const aspect of [16/9,390/844]) {
    const wide = viewAt(course.water,aim,{mode:'sail',aspect});
    assert(Photo.grade('pier',course,wide).ready);
    const close = viewAt(course.water,tip,{mode:'sail',aspect,zoom:4});
    assert(!Photo.grade('pier',course,close).ready);
  }
  assert(!Photo.grade('pier',course,viewAt(course.water,aim)).ready);
  assert(!Photo.grade('pier',course,viewAt(Outing.berths[1],aim,{mode:'sail'})).ready);
});

test('the elephant bonus needs the live handoff in frame from the public rail', () => {
  const zoo=Zoo.create(), rail=Feeding.start, task=Photo.feedingTask.id;
  let waiting,taking;
  for (let i=0;i<3000 && !taking;i++) {
    Feeding.update(zoo,1/60,rail);
    Zoo.update(zoo,1/60);
    const moment=Feeding.photo(zoo);
    if (moment?.taking) taking=moment;
    else if (moment) waiting=moment;
  }
  assert.ok(waiting && taking);
  for (const aspect of [16/9,390/844]) {
    const frame={...viewAt(rail,taking.head,{aspect}),rail,feeding:taking};
    assert.equal(Photo.grade(task,course,frame).ready,true);
    assert.equal(Photo.grade(task,course,{...frame,feeding:waiting}).ready,false);
    assert.equal(Photo.grade(task,course,{...frame,feeding:null}).ready,false);
    const away={...frame,...viewAt(rail,[rail.x+20,2,rail.z],{aspect})};
    assert.equal(Photo.grade(task,course,away).ready,false);
    const inside={x:rail.x,z:-49};
    assert.equal(Photo.grade(task,course,{...frame,...viewAt(inside,taking.head,{aspect})}).ready,false);
    assert.equal(Photo.grade(task,course,{...frame,mode:'sail'}).ready,false);
  }
  assert.deepEqual(Photo.tasks.map(t=>t.id),['buoy','gull','pier']);
});

test('the photography outing keeps progress when deferred and rewards one complete album', () => {
  const actor = {};
  const outing = Outing.create(actor,Train.make(),{cx:36,cz:-375},{
    blocked:() => false,height:() => 0,surface:() => 2,changed:() => {},water:() => true,fountain:[-28,-316]
  });
  outing.begin();
  Object.assign(actor,course.entrance);
  assert.equal(outing.prompt().id,'photo-start');
  outing.act();
  assert.equal(outing.photoTask().id,'buoy');
  assert(!outing.startRoute());
  assert(!outing.trackDelivery());
  assert(!outing.recordPhoto('pier'));
  assert(outing.recordPhoto('buoy'));
  outing.challengeAction();
  assert.equal(outing.photoTask(),null);
  assert.equal(outing.state.photo.completed,1);
  outing.act();
  assert.equal(outing.photoTask().id,'gull');
  assert(outing.recordPhoto('gull'));
  assert.equal(outing.challengeStep().point,outing.state.vessels[1].board);
  actor.v = .4;
  assert(!outing.openPhotoCamera());
  actor.v = 0;
  assert(outing.openPhotoCamera());
  assert(outing.recordPhoto('pier'));
  assert(!outing.recordPhoto('pier'));
  assert.equal(outing.state.money,820);
  assert.equal(outing.photoTask(),null);
  outing.begin();
  assert.equal(outing.state.photo.completed,0);
});
