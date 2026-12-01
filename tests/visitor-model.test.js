const {test} = require('node:test');
const assert = require('node:assert/strict');
const Visitors = require('../park-visitor-model.js');
const Meshes = require('../park-meshes.js');
const Train = require('../park-avenue-train.js');
const OutingMeshes = require('../park-outing-meshes.js');

function palette(travel, strideWeight = 1, lookYaw = 0, id = 0, activity = {}) {
  const bones = new Float32Array(16 * Visitors.boneCount);
  Visitors.writePose(bones, {travel, strideWeight, lookYaw, ...activity}, id);
  return bones;
}

function position(bones, joint) {
  return Array.from(bones.subarray(16 * joint + 12, 16 * joint + 15));
}

test('a planted shoe stays on the ground as the walker advances and the other foot swings', () => {
  const start = palette(.15), next = palette(.20);
  const left = position(start, 8), right = position(start, 9);
  assert(Math.abs(position(next, 8)[2] - left[2] - .05) < 1e-5);
  assert(Math.abs(position(next, 8)[1] - left[1]) < 1e-5);
  assert(right[1] > left[1] + .045);
  const rest = palette(.15, 0);
  assert.equal(position(rest, 8)[1], position(rest, 9)[1]);
  assert(Math.abs(position(rest, 8)[2]-position(rest, 9)[2]) < 1e-6);
  assert(position(rest, 4)[1] - position(rest, 8)[1] > .77, 'standing legs should nearly extend');
  const knee = position(next, 6);
  assert(knee[2] < position(next, 4)[2]);
});

test('nearby visitors turn their heads independently of their hips and swing opposite arms', () => {
  const straight = palette(.08), look = palette(.08, 1, .8);
  assert.deepEqual(position(straight, 0), position(look, 0));
  assert.deepEqual(straight.subarray(0, 16), look.subarray(0, 16));
  assert(look[16 + 2] - straight[16 + 2] > .55);
  assert(straight[2 * 16 + 6] * straight[3 * 16 + 6] < 0);
  assert.notDeepEqual(position(straight, 8), position(palette(.08, 1, 0, 4), 8));
});

test('a seated visitor rests on the specified bench height with both feet in front on the ground', () => {
  const sit = palette(0,0,0,0,{sit:1,seatY:.515});
  const half = palette(0,0,0,0,{sit:.5,seatY:.515});
  const stand = palette(0,0);
  assert(position(sit,0)[1] > .56 && position(sit,0)[1] < .63);
  assert(position(sit,0)[1]<position(half,0)[1] && position(half,0)[1]<position(stand,0)[1]);
  for (const leg of [0,1]) {
    assert(position(sit,6+leg)[2] < -.32);
    assert(position(sit,8+leg)[2] < -.38);
    assert.equal(position(sit,8+leg)[1],position(stand,8+leg)[1]);
  }
  const lowBench = palette(0,0,0,0,{sit:1,seatY:.43});
  assert(Math.abs(position(sit,0)[1]-position(lowBench,0)[1]-.085) < 1e-5);
});

test('coffee appears only in the holding hand and the lid reaches the face to sip', () => {
  const empty=palette(0,0), held=palette(0,0,0,0,{hasCup:true});
  const sip=palette(0,0,0,0,{hasCup:true,sip:1}), cup=12*16;
  assert(Math.hypot(...empty.subarray(cup,cup+3)) < 1e-6);
  assert(Math.hypot(...held.subarray(cup,cup+3)) > .9);
  const center=position(sip,12), head=position(sip,1);
  const rim=[0,1,2].map(i=>center[i]+sip[cup+4+i]*.10);
  assert(Math.hypot(rim[0]-head[0],rim[1]-head[1]-.092,rim[2]-head[2]+.115) < .13);
  assert(center[1] > position(held,12)[1]+.29);
  const taking=palette(0,0,0,0,{orderReach:1});
  const rightElbow=position(taking,11);
  const handZ=rightElbow[2]-.22*taking[11*16+6];
  assert(handZ < -.35,'the empty hand must reach toward the serving ledge before the cup appears');
  const talk=palette(0,0,0,0,{chat:.95});
  assert(Math.abs(talk[10*16+6]-empty[10*16+6]) > .35);
  assert(talk.every(Number.isFinite));
});

test('all daytime outfits fit the same palette and leave ordinary mesh materials intact', () => {
  const all = OutingMeshes.models(Meshes.Geometry, Train.build(Meshes.Geometry).wheel);
  const counts = new Set();
  for (let style = 0; style < Visitors.variantCount; style++) {
    const mesh = all['visitor' + style];
    const used = new Set();
    const bones = palette(0, 0, 0, style);
    let bottom = Infinity, top = -Infinity;
    for (let k = 0; k < mesh.data.length; k += 10) {
      const [x,y,z,nx,ny,nz] = mesh.data.subarray(k, k + 6);
      assert([x,y,z,nx,ny,nz].every(Number.isFinite));
      const tag = mesh.data[k+9] - 32, joint = tag & 15;
      assert(Number.isInteger(tag) && tag >= 0 && tag < 32 && joint < Visitors.boneCount);
      used.add(joint);
      const i = joint*16, height = bones[i+1]*x + bones[i+5]*y + bones[i+9]*z + bones[i+13];
      bottom = Math.min(bottom,height);
      top = Math.max(top,height);
    }
    assert.equal(used.size, Visitors.boneCount);
    assert(Math.abs(bottom) < .008 && top > 1.57 && top < 1.91, [style,bottom,top]);
    counts.add(mesh.n);
  }
  assert(counts.size >= 4);
  for (let k = 9; k < all.guardBody.data.length; k += 10) assert(all.guardBody.data[k] < 32);
});

test('walking keeps the stance ankle level and bends the knee without separating the shoe',()=>{
  const Meshes=require('../park-outing-meshes.js');
  const stance=Meshes.walkingLeg(.13,Meshes.walkingHip(.13,1),1,-1);
  const swing=Meshes.walkingLeg(5.1,Meshes.walkingHip(5.1,1),1,-1);
  assert(Math.abs(stance.footY-.086)<1e-6);
  assert(swing.footY>stance.footY+.09);
  assert(swing.upper-swing.lower>stance.upper-stance.lower+.3);
  assert(Math.abs(Math.hypot(swing.kneeY-swing.footY,swing.kneeZ-swing.footZ)-.363)<1e-6);
});
