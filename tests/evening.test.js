const {test}=require('node:test');
const assert=require('node:assert/strict');
const Atmosphere=require('../park-atmosphere.js');
const Geometry=require('../park-meshes.js').Geometry;

test('a walk starts at noon, reaches twilight smoothly, and clock pauses without catch-up',()=>{
 const clock=Atmosphere.eveningClock();
 assert.equal(clock.time(),0);
 assert.equal(clock.sample().light,1);
 clock.tick(.1,true);
 assert.equal(clock.time(),.1);
 for(let i=0;i<1000;i++)clock.tick(.1,false);
 assert.equal(clock.time(),.1);
 clock.tick(6,true);
 assert.equal(clock.time(),.2);
 clock.startEarly();
 const early=clock.sample();
 assert(early.warmth>.5 && early.dusk===0 && early.progress>.3 && early.progress<.45);
 let previous=early;
 for(let frame=0;frame<1200;frame++){
  clock.tick(.1,true);
  const current=clock.sample();
  assert(current.warmth>=previous.warmth && current.dusk>=previous.dusk);
  assert(current.light<=previous.light && previous.light-current.light<.003);
  assert(current.sun[1]<=previous.sun[1]);
  previous=current;
 }
 assert.equal(previous.progress,1);
 assert(previous.sun[1]<early.sun[1]/2 && previous.light<.7);
 clock.reset();
 assert.equal(clock.sample().progress,0);
});

test('near sunset a cast lands farther away without shifting its ground contact',()=>{
 const park={x0:0,z0:0,w:24,h:24,mpp:1};
 const tree=[6,6,10,1.8];
 const model={pts:[[10,2],[11,2],[11,4],[10,4]],h:5};
 const noon=Atmosphere.sceneShadeMap(park,[tree],[model],[],120);
 const sunset=Atmosphere.sceneShadeMap(park,[tree],[model],[],120,2.55);
 const pixel=(map,x,z,channel)=>map.data[(Math.floor(z*5)*120+Math.floor(x*5))*3+channel];
 assert.equal(pixel(noon,6,6,2),pixel(sunset,6,6,2));
 assert.equal(pixel(noon,15,6,1),0);
 assert(pixel(sunset,15,6,1)>0);
 let noonLast=0, sunsetLast=0;
 for(let i=0;i<120*120;i++){
  if(noon.data[i*3]>80)noonLast=Math.max(noonLast,i%120);
  if(sunset.data[i*3]>80)sunsetLast=Math.max(sunsetLast,i%120);
 }
 assert(sunsetLast-noonLast>20);
});

test('the six shore lamp meshes have independent glass materials above the water',()=>{
 const mesh=Atmosphere.buildShoreLamps(Geometry);
 const lights=new Set();
 for(let i=0;i<mesh.data.length;i+=10){
  const material=mesh.data[i+9];
  if(material>=25){
   lights.add(material);
   const [x,z,y]=Atmosphere.shoreLamps[material-25];
   assert(Math.hypot(mesh.data[i]-x,mesh.data[i+2]-z)<.2);
   assert(Math.abs(mesh.data[i+1]-y)<.20);
  }
 }
 assert.deepEqual([...lights],[25,26,27,28,29,30]);
});

test('night gives way to dawn, the lamps fade out, and daylight returns before the next sunset',()=>{
 const clock=Atmosphere.eveningClock();
 const advance=seconds=>{for(let i=0;i<seconds*10;i++)clock.tick(.1,true);};
 advance(180);
 assert.equal(clock.sample().dusk,1);
 advance(45);
 assert(clock.sample().light>.75&&clock.sample().light<1);
 advance(60);
 assert.equal(clock.sample().dusk,0);
 assert.equal(clock.sample().progress,0);
 advance(90);
 assert(clock.time()>55&&clock.time()<70&&clock.sample().warmth>.5);
 const lampMaterials=new Set(Atmosphere.buildShoreLamps(Geometry).data.filter((_,i)=>i%10===9&&_>=25));
 assert(!lampMaterials.has(require('../park-island.js').reedMaterial));
});
