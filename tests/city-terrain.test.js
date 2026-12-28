const assert = require('node:assert/strict');
const fs = require('node:fs');
const {gunzipSync} = require('node:zlib');
const {test} = require('node:test');
const {World,Elevation,terrainIndices,decode:decodeTile} = require('../park-city.js');
const ParkCityLife = require('../park-city-life.js');
const meshFormat = require('../park-mesh-format.js');
const {decode,pack,barkStride} = meshFormat;
const manifest = require('../park/city/manifest.json');
const park = require('../park/park.json');
globalThis.ParkMeshFormat=meshFormat;
globalThis.ParkStreaming=require('../park-streaming.js');

function readTile(ix,iz) {
  const entry=manifest.tiles.find(item=>item.ix===ix&&item.iz===iz);
  const bytes=gunzipSync(fs.readFileSync(require.resolve('../park/city/'+entry.src)));
  return decodeTile(bytes,entry,manifest.pixels);
}

test('city height sampling follows the triangles used for rendering',()=>{
  const floor=new Elevation({cols:2,rows:2,step:8},{minX:0,minZ:0,maxX:8,maxZ:8},
    Buffer.from([0,0,0,0,0,0,200,0]));
  assert.deepEqual([...terrainIndices(2)],[0,2,1,1,2,3]);
  assert.equal(floor.height(4,4),0);
  assert.equal(floor.height(6,6),1);
  assert.equal(floor.height(8,8),2);
  assert.deepEqual([...floor.patch(0,0,2)],[0,0,0,0,0,.25,0,.25,0,2,.25,.25]);
});

test('the baked ground has relief, identical shared edges, and a level connection into the old park',()=>{
  const {size,origin,limits,elevation}=manifest;
  const [left,top,right,bottom]=limits;
  const bounds={minX:origin[0]+left*size,minZ:origin[1]+top*size,
    maxX:origin[0]+right*size,maxZ:origin[1]+bottom*size};
  const bytes=gunzipSync(fs.readFileSync(require.resolve('../park/city/'+elevation.src)));
  const floor=new Elevation(elevation,bounds,bytes);
  const stepIndex=size/elevation.step,side=stepIndex+1;
  const first=floor.patch(-size,-768,side),second=floor.patch(0,-768,side);
  for(let row=0;row<side;row++) {
    const left=3*(row*side+stepIndex),right=3*row*side;
    assert.deepEqual(first.subarray(left,left+3),second.subarray(right,right+3));
  }
  const [cutX,cutZ]=manifest.parkCut;
  for(let x=cutX;x<450;x+=24) {
    assert.equal(floor.height(x,park.z0-1),0);
    assert.equal(floor.height(x,park.z0+1),0);
  }
  for(let x=park.x0+4;x<cutX;x+=24) {
    assert.equal(floor.height(x,cutZ-1),0);
    assert.equal(floor.height(x,cutZ+1),0);
  }
  for(let z=park.z0+4;z<cutZ;z+=24) {
    assert.equal(floor.height(cutX-1,z),0);
    assert.equal(floor.height(cutX+1,z),0);
  }
  for (const delta of [-10,-1,0,1,10]) {
    assert.equal(floor.height(cutX+20,cutZ+delta),0,'the retained park stays level across the extension of the cut');
  }
  assert.ok(floor.height(-480,park.z0)>4,'street has relief across the former park boundary');
  assert.ok(floor.height(18,-782)>4,'street climbs from the legacy park grade');
});

test('the Kubanskaya cut loads city collisions and older manifests keep park ownership',()=>{
  const height=gunzipSync(fs.readFileSync(require.resolve('../park/city/'+manifest.elevation.src)));
  const city=new World(manifest,park,height,()=>{},()=>{});
  const legacy={...manifest};
  delete legacy.parkCut;
  delete legacy.parkFacadeCut;
  delete legacy.parkFacadeCuts;
  const old=new World(legacy,park,height,()=>{},()=>{});
  const [x,z]=manifest.starts['city-kubanskaya'];
  assert.equal(city.isPark(x,z),false);
  assert.equal(city.readyAt(x,z,1),false);
  assert.equal(city.needsCheckpoint({x,z}),true);
  assert.equal(old.isPark(x,z),true);
  assert.equal(old.readyAt(x,z,1),true);
  assert.equal(old.needsCheckpoint({x,z}),false);
  const [edgeX,edgeZ]=manifest.parkCut;
  assert.equal(city.isPark(edgeX+1,edgeZ-20),true);
  assert.equal(city.isPark(edgeX+1,edgeZ-20,2),false);
  assert.equal(city.readyAt(edgeX+1,edgeZ-20,2),false);
  assert.equal(city.isPark(edgeX-20,edgeZ+1),true);
  assert.equal(city.readyAt(edgeX-20,edgeZ+1,2),false);
  assert.equal(city.readyAt(14,-390,2),true);
});

test('the Kubanskaya facade clip reaches beyond the old park without changing terrain ownership',()=>{
  const height=gunzipSync(fs.readFileSync(require.resolve('../park/city/'+manifest.elevation.src)));
  const city=new World(manifest,park,height,()=>{},()=>{});
  const legacy={...manifest};
  delete legacy.parkFacadeCut;
  delete legacy.parkFacadeCuts;
  const old=new World(legacy,park,height,()=>{},()=>{});
  const [west,north,east,south]=city.parkFacadeCut;
  assert.equal(south,park.z0);
  for (const [x,z] of [[-365,-613],[-275,-630]]) {
    assert.ok(x>west && x<east && z>north && z<south);
    assert.equal(city.isPark(x,z),old.isPark(x,z));
    assert.equal(city.readyAt(x,z,1),old.readyAt(x,z,1));
  }
  assert.throws(()=>new World({...manifest,parkFacadeCut:[west,north,east,south+1]},park,height,()=>{},()=>{}),
    /Invalid city park facade cut/);
});

test('Kubanskaya 47 and the east tower facades wait for their own city tiles',()=>{
  const height=gunzipSync(fs.readFileSync(require.resolve('../park/city/'+manifest.elevation.src)));
  const city=new World(manifest,park,height,()=>{},()=>{});
  const [east,west]=city.parkFacadeCuts;
  assert.deepEqual(east,manifest.parkFacadeCut);
  assert.ok(west[0]<park.x0 && west[2]<east[0]);
  assert.ok(west[0]<-570 && west[2]>-570 && west[1]<-670 && west[3]>-670);
  for (const [eastReady,westReady] of [[false,false],[false,true],[true,false],[true,true]]) {
    city.readyAt=x=>x<(west[2]+east[0])/2?westReady:eastReady;
    assert.deepEqual(city.readyFacadeCuts(),[eastReady?east:null,westReady?west:null]);
  }
  const legacy=new World({...manifest,parkFacadeCuts:undefined},park,height,()=>{},()=>{});
  assert.deepEqual(legacy.parkFacadeCuts,[east]);
  legacy.readyAt=()=>true;
  assert.deepEqual(legacy.readyFacadeCuts(),[east]);
});

test('packed façades keep separate UVs when two wall bays share a vertex',()=>{
  const vertex=[2,3,4,0,1,0,1,1,1,64];
  const data=new Float32Array([...vertex,...vertex,...vertex]);
  const uv=new Float32Array([0,0,0,1,0,0]);
  const mesh=decode(pack({data,uv,n:3}));
  assert.equal(mesh.vertexStride,barkStride);
  assert.equal(mesh.vertexCount,2);
  assert.deepEqual([...mesh.indices],[0,1,0]);
  const bytes=new DataView(mesh.data.buffer,mesh.data.byteOffset);
  assert.equal(bytes.getFloat32(barkStride+24,true),1);
});

test('city coverage decodes separately from collisions and legacy tiles still load',()=>{
  const entry={id:'0,-1',ix:0,iz:-1};
  const pixels=4;
  const header=Buffer.alloc(16);
  header.writeInt32LE(-1,8);
  header.writeUInt32LE(pixels,12);
  const cells=Buffer.from([1,2,3,5,1,2,3,5,1,2,3,5,1,2,3,5]);
  const model=pack({data:new Float32Array(0),n:0});
  header.write('CTY1');
  const original=decodeTile(Buffer.concat([header,cells,model]),entry,pixels);
  assert.deepEqual(original.cells,cells);
  assert.equal(original.paving,null);
  assert.equal(original.appearance,null);
  header.write('CTY2');
  const paving=Buffer.alloc(2*(pixels+2)**2,64);
  const upgraded=decodeTile(Buffer.concat([header,cells,paving,model]),entry,pixels);
  assert.deepEqual(upgraded.cells,original.cells);
  assert.deepEqual(upgraded.paving,paving);
  assert.equal(upgraded.appearance,null);
  assert.equal(upgraded.mesh.n,0);
  assert.throws(()=>decodeTile(Buffer.concat([header,cells,model]),entry,pixels),/Invalid city tile/);
  header.write('CTY3');
  const appearance=Buffer.alloc(3*(pixels/2+2)**2,191);
  const detailed=decodeTile(Buffer.concat([header,cells,paving,appearance,model]),entry,pixels);
  assert.deepEqual(detailed.cells,cells);
  assert.deepEqual(detailed.paving,paving);
  assert.deepEqual(detailed.appearance,appearance);
  assert.equal(detailed.mesh.n,0);
  assert.throws(()=>decodeTile(Buffer.concat([header,cells,paving,model]),entry,pixels),/Invalid city tile/);
});

test('paving coverage has matching shared samples where streets cross a tile seam',()=>{
  const side=manifest.pixels+2;
  for (const [ix,iz] of [[-2,-2],[-1,-1]]) {
    const left=readTile(ix,iz).paving,right=readTile(ix+1,iz).paving;
    assert.ok(left&&right);
    let active=false;
    for(let row=0;row<side;row++) {
      const start=row*side*2;
      const edge=left.subarray(start+2*(side-2),start+2*side);
      active ||= edge.some(channel=>channel>0);
      assert.deepEqual(edge,right.subarray(start,start+4),`seam ${ix},${iz} at row ${row}`);
    }
    assert.ok(active);
  }
});

test('a diagonal entrance approach stays paved through a tile seam and into the sidewalk',()=>{
  const west=readTile(-3,-1), east=readTile(-2,-1);
  const {pixels,size}=manifest, scale=pixels/size, side=pixels+2;
  for(let i=0;i<=200;i++) {
    const x=-1021.642-10.232*i/200,z=-319.123-9.347*i/200;
    const tile=x<-1024 ? west : east, originX=x<-1024 ? -1536 : -1024;
    const col=Math.floor((x-originX)*scale),row=Math.floor((z+768)*scale);
    assert.ok([2,3].includes(tile.cells[row*pixels+col]),`contact at ${x},${z}`);
    const sample=2*((row+1)*side+col+1);
    assert.ok(tile.paving[sample]+tile.paving[sample+1]>=128,`coverage at ${x},${z}`);
  }
});

test('street appearance shares nonempty daylight shadows across tile boundaries',()=>{
  const side=manifest.pixels/2+2;
  const west=readTile(-3,-2).appearance,east=readTile(-2,-2).appearance;
  assert.ok(west && east);
  let shadow=false;
  for(let row=0;row<side;row++){
    const start=row*side*3;
    const edge=west.subarray(start+3*(side-2),start+3*side);
    shadow ||= edge[2]>100 && edge[5]>100;
    assert.deepEqual(edge,east.subarray(start,start+6),`appearance seam at row ${row}`);
  }
  assert.ok(shadow);
  assert.ok(west.some((value,i)=>i%3===0 && value>128),'asphalt footways');
  assert.ok(readTile(-3,-3).appearance.some((value,i)=>i%3===1 && value>128),'concrete footways');
});

test('city districts have bounded moving traffic and pedestrians on their mapped routes',()=>{
  const starts=new Map(Object.entries(manifest.starts));
  for (const [id,data] of Object.entries(manifest.districts)) {
    const life=ParkCityLife.create(manifest.districts,starts,manifest.tramRoutes);
    const [x,z]=starts.get(id);
    const first=life.frame(0,x,z), later=life.frame(1,x,z);
    assert.equal(first.district,id);
    const maxActors=(id==='city-krasnaya'||id==='city-teatralnaya'||id==='city-alexandrovsky') ? 40 : 20;
    assert.ok(first.actors.length<=maxActors,`${id} actors=${first.actors.length}`);
    const types=data.roads.length ? ['car','person'] : ['person'];
    for (const type of types) {
      const before=first.actors.find(actor=>actor.type===type);
      assert.ok(before,`${id} includes a ${type}`);
      const after=later.actors.find(actor=>actor.id===before.id && actor.type===type);
      assert.ok(after&&Math.hypot(after.x-before.x,after.z-before.z)>.4,`${id} ${type} advances`);
    }
  }
  const life=ParkCityLife.create(manifest.districts,starts,manifest.tramRoutes);
  assert.deepEqual(life.frame(2,0,0),{district:null,actors:[]});
  assert.equal(ParkCityLife.create(undefined,starts),null);
});

test('a tram stays on its route past East Market and onto Stavropolskaya',()=>{
  const starts=new Map(Object.entries(manifest.starts));
  const life=ParkCityLife.create(manifest.districts,starts,manifest.tramRoutes);
  const service=manifest.tramRoutes.find(route=>route.id==='stasova-to-stavropolskaya');
  const path=ParkCityLife.route(service.points);
  const initial=path.at(service.seed);
  assert.ok(Math.hypot(initial.x+919,initial.z+1376)<2);
  const tram=life.frame(0,initial.x,initial.z).actors.find(actor=>actor.type==='tram' &&
    Math.hypot(actor.x-initial.x,actor.z-initial.z)<.1);
  assert.ok(tram);
  for (const time of [14,35,47,63,90]) {
    const next=path.at(service.seed+time*8.5);
    const sample=life.frame(time,next.x,next.z).actors.find(actor=>actor.id===tram.id);
    assert.ok(sample && Math.hypot(sample.x-next.x,sample.z-next.z)<.01,`tram at ${time}s`);
  }
  assert.ok(path.at(service.seed+90*8.5).x>-690);
  const west=manifest.tramRoutes.find(route=>route.id==='stavropolskaya-west');
  assert.ok(west.points[0][0]>500 && west.points.at(-1)[0]<-2500);
});

test('rails keep their mesh along Tramvaynaya through the retained park tile',()=>{
  const {mesh}=readTile(-1,-1);
  const vertices=new DataView(mesh.data.buffer,mesh.data.byteOffset,mesh.data.byteLength);
  let railVertices=0;
  for (let offset=0;offset<mesh.data.byteLength;offset+=mesh.vertexStride) {
    if (vertices.getUint8(offset+18)!==79 || vertices.getUint8(offset+15)!==168) continue;
    const x=vertices.getFloat32(offset,true), z=vertices.getFloat32(offset+8,true);
    if (x>-100 && x<-2 && z>park.z0 && z<-583) railVertices++;
  }
  assert.ok(railVertices>30);
});

test('an approaching tram waits for a stopped player and resumes from contact',()=>{
  const life=ParkCityLife.create(undefined,new Map(),[{points:[[0,36],[0,-80]],spacing:150,seed:24}]);
  const player=[{x:0,z:0,radius:.9}];
  assert.deepEqual(life.frame(0,0,0,player,()=>false).actors,[]);
  assert.equal(life.frame(0,0,0,player,()=>true).actors[0].z,12);
  let train;
  for (let step=1;step<=360;step++) train=life.frame(step/120,0,0,player).actors[0];
  assert.ok(train.z>=7.63 && train.z<7.71);
  assert.equal(life.frame(3,0,0,player).actors[0].z,train.z);
  const released=life.frame(361/120,3,0,[{x:3,z:0,radius:.9}]).actors[0];
  assert.ok(train.z-released.z>.06 && train.z-released.z<.08);
  assert.ok(!ParkCityLife.blocked([train],[{x:0,z:.7,radius:.9}],[{x:0,z:1,radius:.9}]));
  assert.ok(ParkCityLife.blocked([train],[{x:0,z:1,radius:.9}],[{x:0,z:.7,radius:.9}]));
});

test('one frame cannot skip a grazing contact between its endpoints',()=>{
  const carRadius=.81, diagonal=Math.SQRT1_2;
  for (const [type,x,z,ux,uz] of [['person',0,0,0,1],['car',.99,2.18,diagonal,diagonal]]) {
    const body={x:0,z:0,heading:0,type};
    const radius=carRadius+(type==='person'?.32:0);
    const center={x:x+ux*(radius-.0009),z:z+uz*(radius-.0009),radius:carRadius};
    const before={...center,x:center.x-.052*uz,z:center.z+.052*ux};
    const after={...center,x:center.x+.052*uz,z:center.z-.052*ux};
    assert.ok(Math.hypot(before.x-x,before.z-z)>radius);
    assert.ok(Math.hypot(after.x-x,after.z-z)>radius);
    assert.ok(Math.hypot(center.x-x,center.z-z)<radius);
    assert.ok(ParkCityLife.blocked([body],[after],[before]),type);
  }
});

test('a moving pedestrian also holds on grazing a stopped player',()=>{
  const step=1/120, half=1.35*.955*step/2;
  const player={x:0,z:1-half**2/4,radius:.68};
  const life=ParkCityLife.create({market:{walks:[[[-25,0],[25,0]]]}},new Map([['market',[-half,player.z,0]]]));
  const walker=time=>life.frame(time,player.x,player.z,[player]).actors.find(actor=>actor.id===0);
  const before=walker(0);
  assert.ok(Math.hypot(before.x,player.z)>1 && player.z<1);
  assert.equal(walker(step).x,before.x);
  const released=life.frame(2*step,player.x,player.z).actors.find(actor=>actor.id===0);
  assert.ok(Math.abs((released.x-before.x)-2*half)<1e-6,'released movement has no catch-up');
});

test('the market has a walkable start, open aisles and solid produce stalls',()=>{
  const {cells,appearance}=readTile(-2,-3);
  const surface=(x,z)=>cells[Math.floor((z+1792)*2)*manifest.pixels+Math.floor((x+1024)*2)];
  assert.equal(surface(...manifest.starts['city-market']),2);
  for (const points of manifest.districts['city-market'].walks) {
    const aisle=ParkCityLife.route(points);
    for (let distance=0;distance<aisle.length;distance+=.5) {
      const {x,z}=aisle.at(distance);
      assert.equal(surface(x,z),2,'the full aisle is paved and clear');
      const offset=(Math.floor(z+1792+1)*(manifest.size+2)+Math.floor(x+1024+1))*3;
      assert.equal(appearance[offset+1],255,'the visible floor is also concrete');
    }
  }
  assert.equal(surface(-980.3,-1356.6),13,'a table within the pavilion has a collision mask');
  assert.equal(surface(-976,-1310),5,'the adjacent market building remains solid');
});

test('Aquamarine keeps the storefront walk and both traffic lanes open beside solid fixtures',()=>{
  const {cells}=readTile(-1,-1);
  const surface=(x,z)=>cells[Math.floor((z+768)*2)*manifest.pixels+Math.floor((x+512)*2)];
  const id='city-aquamarine';
  assert.equal(surface(...manifest.starts[id]),2);
  const {roads,walks}=manifest.districts[id];
  assert.equal(roads.length,2);
  assert.equal(walks.length,1);
  for (const [routes,category] of [[roads,3],[walks,2]]) {
    for (const points of routes) {
      const path=ParkCityLife.route(points);
      for (let distance=.3;distance<path.length-.3;distance+=.4) {
        const {x,z}=path.at(distance);
        assert.equal(surface(x,z),category,`route at ${x}, ${z}`);
      }
    }
  }
  assert.equal(surface(-225,-619.7),13,'parked car has a collision mask');
  assert.equal(surface(-218.4,-609),13,'pickup storefront has a collision mask');
  assert.equal(surface(-214.2,-676.15),13,'coffee kiosk has a collision mask');
  assert.equal(surface(-182.5,-615.4),3,'the mapped driveway remains open');
});

test('Kubanskaya 54 keeps the raised parking apron connected to the lower walk and crossing',()=>{
  const {cells}=readTile(-1,-1);
  const surface=(x,z)=>cells[Math.floor((z+768)*2)*manifest.pixels+Math.floor((x+512)*2)];
  const start=manifest.starts['city-kubanskaya-shops'];
  const parking=[-255.5,-635.5];
  assert.equal(surface(...start),2);
  assert.equal(surface(...parking),9);
  assert.equal(surface(-252.06,-641.42),2,'the opening between the retaining rails stays paved');
  assert.equal(surface(-256.38,-642.9),13,'the retaining rail is solid');
  assert.equal(surface(-256.23,-648.56),13,'the roadside hedge is solid');
  assert.equal(surface(-249.38,-645.24),2,'there is an open approach to the zebra');
  assert.equal(surface(-245.69,-651.39),3,'the zebra meets the roadway');
  const bytes=gunzipSync(fs.readFileSync(require.resolve('../park/city/'+manifest.elevation.src)));
  const city=new World(manifest,park,bytes,()=>{},()=>{});
  assert.ok(city.elevation.height(...parking)-city.elevation.height(...start)>.4);
});

test('the Kubanskaya corner joins the sidewalks beside the marked crossing and parking',()=>{
  const {cells}=readTile(-1,-1);
  const surface=(x,z)=>cells[Math.floor((z+768)*2)*manifest.pixels+Math.floor((x+512)*2)];
  assert.equal(surface(...manifest.starts['city-kubanskaya-corner']),2);
  for (const [x,z] of [[-271.786,-654.539],[-278.35,-649.59],[-285.08,-646.56],[-290.82,-645.27]]) {
    assert.equal(surface(x,z),2,'the sidewalk remains continuous around the corner');
  }
  assert.equal(surface(-274.15,-658.35),3,'the zebra leaves the street driveable');
  for (const [x,z] of [[-273.05,-654.58],[-274.10,-647.18],[-285.68,-649.32],[-285.38,-648.05]]) {
    assert.equal(surface(x,z),13,'the signpost, barrier, parked car and rail are solid');
  }
});

test('the Lexica driveway and north parking leave the Kubanskaya walk and road clear',()=>{
  const {cells}=readTile(-1,-1);
  const surface=(x,z)=>cells[Math.floor((z+768)*2)*manifest.pixels+Math.floor((x+512)*2)];
  for (const [x,z] of [[-304.50,-640.57],[-309.43,-640.66],[-318.0,-638.57],[-321.70,-628.1]]) {
    assert.equal(surface(x,z),2,'the sidewalk and garage apron are paved');
  }
  for (const [x,z] of [[-307.65,-637.75],[-305.32,-639.21],[-306.65,-658.91],[-315.34,-660.42]]) {
    assert.equal(surface(x,z),13,'the gate, tow sign, parked car and fence are solid');
  }
  assert.equal(surface(-312.47,-657.48),9,'the vacant bay remains accessible');
  assert.equal(surface(-315.1,-649),3,'parking stops short of the through road');
  assert.equal(surface(...manifest.starts['city-kubanskaya-lexica']),2);
  assert.ok(manifest.placards.some(({name,kind})=>name==='Lexica'&&kind==='lexica'));
});

test('Kubanskaya keeps a through road and both walk starts open around the former park corner',()=>{
  const {origin,pixels,size}=manifest,tiles=new Map();
  function surface(x,z) {
    const [ix,iz]=[Math.floor((x-origin[0])/size),Math.floor((z-origin[1])/size)],id=ix+','+iz;
    if (!tiles.has(id)) tiles.set(id,readTile(ix,iz).cells);
    const col=Math.floor((x-origin[0]-ix*size)*pixels/size), row=Math.floor((z-origin[1]-iz*size)*pixels/size);
    return tiles.get(id)[row*pixels+col];
  }
  // OpenStreetMap ways 27089681 and 118473622 meet at the shore bend.
  const road=[[-260.69,-659.53],[-275.11,-658.45],[-386.54,-631.37],[-459.01,-613.76],
    [-484.1,-606.92],[-477.87,-575.48],[-470.99,-546.39],[-465.73,-534.31],[-453.64,-518.83],
    [-443.72,-504.04],[-436.2,-489.82],[-434.29,-476.71],[-439.47,-470.96],[-502.27,-438.61],
    [-775.16,-288.43],[-803.67,-273.54]];
  for (let i=1;i<road.length;i++) {
    const [x,z]=road[i-1],[u,v]=road[i],dx=u-x,dz=v-z,span=Math.hypot(dx,dz);
    for(let d=0;d<span;d+=.6) {
      for (const offset of [-.9,0,.9]) {
        const px=x+(dx*d+dz*offset)/span,pz=z+(dz*d-dx*offset)/span;
        assert.equal(surface(px,pz),3,`road at ${px}, ${pz}`);
      }
    }
  }
  for (const id of ['city-kubanskaya','city-kubanskaya-shore']) {
    const [x,z]=manifest.starts[id];
    assert.equal(surface(x,z),2);
  }
  for (const [x,z] of [[-363.5,-615.98],[-342,-620.8],[-297,-632.1],[-258,-634.6],[-253.7,-630.5]]) {
    assert.equal(surface(x,z),2,'the shop frontage and corner stay paved');
  }
  for (const [x,z] of [[-361,-588],[-284,-623]]) {
    assert.equal(surface(x,z),5,'residential footprints stay solid');
  }
  for (const [point,category,detail] of [
    [[-473.5,-586.5],2,'pickup point approach'],
    [[-466.9,-603],2,'gym entrance approach'],
    [[-465,-606.5],9,'north parking area'],
    [[-568,-570],2,'courtyard walk to the playground at 47'],
    [[-568.4,-575.5],6,'playground at 47'],
    [[-320.9,-567.3],2,'courtyard walk to the playground at 54'],
    [[-321.9,-572],6,'playground at 54'],
    [[-327,-569],13,'playground fence at 54'],
    [[-325,-592],9,'parking between 52 and 54'],
    [[-704.8,-344.3],5,'outbuilding alongside house 5'],
    [[-503.9,-474.2],5,'outbuilding behind house 35'],
    [[-561.3,-443.7],5,'outbuilding behind house 29'],
    [[-790.5,-257.6],5,'lakeside outbuilding beside 2A'],
    [[-404.4,-506.4],2,'space beneath the workshop canopy remains walkable'],
    [[-426.2,-474],13,'waste containers at 32/5 are solid'],
    [[-431.4,-476.6],2,'sidewalk past the containers is open'],
    [[-775.6,-279.4],13,'lakeside collection spot is solid'],
    [[-343.3,-557.9],13,'courtyard collection spot is solid'],
  ]) assert.equal(surface(...point),category,detail);
});

test('the mapped MediaPlaza lot has distinct parking, traffic and parked-car cells',()=>{
  const {origin,size,pixels}=manifest;
  const tile=readTile(-2,-4);
  function cell(x,z) {
    const col=Math.floor((x-origin[0]+2*size)*pixels/size);
    const row=Math.floor((z-origin[1]+4*size)*pixels/size);
    assert.ok(col>=0 && col<pixels && row>=0 && row<pixels);
    return tile.cells[row*pixels+col];
  }
  assert.equal(cell(-764.7,-1825),13,'parked-car footprint is solid');
  assert.equal(cell(-769,-1825),9,'neighboring parking aisle stays open');
  assert.equal(cell(-778.8,-1825),3,'original road keeps its surface');
});

test('the Beetle model fits a driveable parking space at Selezneva 130',()=>{
  const {size,pixels,origin}=manifest;
  const ix=-2,iz=-3;
  const tile=readTile(ix,iz);
  function cell(x,z) {
    const col=Math.floor((x-origin[0]-ix*size)*pixels/size);
    const row=Math.floor((z-origin[1]-iz*size)*pixels/size);
    assert.ok(col>=0 && col<pixels && row>=0 && row<pixels);
    return tile.cells[row*pixels+col];
  }
  const [x,z,heading]=manifest.starts['city-selezneva-beetle'];
  const [bx,bz]=manifest.beetle.home;
  assert.equal(cell(x,z),3);
  assert.equal(cell(bx,bz),9,'the parked body is a vehicle, not permanent solid ground');
  assert.equal(cell(-988.99,-1701.54),9);
  assert.equal(cell(-984.74,-1699.31),5);
  assert.notEqual(cell(-983.1,-1707.91),13,'north entrance remains open');
  assert.notEqual(cell(-989.63,-1693.24),13,'south entrance remains open');
  assert.ok(Math.abs(heading-Math.atan2(bx-x,z-bz))<.26);
  for(const name of ['body','wheel']) {
    const {src,bytes}=manifest.beetle[name];
    const file=fs.readFileSync(require.resolve('../park/city/'+src));
    assert.equal(file.byteLength,bytes);
    const mesh=decode(gunzipSync(file));
    assert.ok(mesh.vertexCount>60 && mesh.n>0);
    assert.deepEqual([mesh.center[0],mesh.center[2]],[0,0]);
    const vertices=new DataView(mesh.data.buffer,mesh.data.byteOffset,mesh.data.byteLength);
    for(let i=0;i<mesh.vertexCount;i++) {
      const offset=i*mesh.vertexStride;
      assert.ok(Math.hypot(...[0,4,8].map(axis=>vertices.getFloat32(offset+axis,true)))<=mesh.radius);
    }
  }
});

test('Selezneva sidewalks and playground approaches stay open beside residential parking',()=>{
  const {pixels,size,origin}=manifest;
  const tiles=new Map();
  function surface(x,z) {
    const ix=Math.floor((x-origin[0])/size),iz=Math.floor((z-origin[1])/size);
    const key=`${ix},${iz}`;
    if(!tiles.has(key))tiles.set(key,readTile(ix,iz).cells);
    const col=Math.floor((x-origin[0]-ix*size)*pixels/size);
    const row=Math.floor((z-origin[1]-iz*size)*pixels/size);
    return tiles.get(key)[row*pixels+col];
  }
  const sidewalks=[
    [[-981.31,-1732.95],[-1029.39,-1625.20],[-1032.38,-1620.14]],
    [[-934.58,-1711.35],[-980.47,-1611.40],[-984.42,-1602.14]],
  ];
  for(const path of sidewalks) {
    for(let i=1;i<path.length;i++){
      const [[x,z],[tx,tz]]=path.slice(i-1,i+1);
      const steps=Math.ceil(Math.hypot(tx-x,tz-z)*3);
      for(let j=0;j<=steps;j++) {
        const t=j/steps;
        const px=x+(tx-x)*t,pz=z+(tz-z)*t;
        for(const offset of [-.38,0,.38])assert.equal(surface(px+offset,pz),2,`sidewalk at ${px}, ${pz}`);
      }
    }
  }
  assert.equal(surface(-950,-1758.2),2,'shops have a paved frontage');
  assert.equal(surface(-990,-1705.27),3,'player starts on an open driveway');
  assert.equal(surface(-988.99,-1701.54),9,'parking approach remains open');
  for(const [x,z] of [[-997,-1720],[-970,-1671]]) {
    assert.equal(surface(x,z),6,'playground has an open surface between pieces');
    const heading=.4191;
    for(let d=5.0;d<6.2;d+=.3) {
      assert.equal(surface(x+d*Math.cos(heading),z+d*Math.sin(heading)),2,'walkway leads into the play area');
    }
  }
  const bays=[
    [-1054.61,-1692.84,.4077],[-982.23,-1722.56,.4205],[-963.52,-1640.40,.4303],[-957.63,-1729.96,1.9965],
  ];
  for(const [x,z,heading] of bays) {
    const c=Math.cos(heading),s=Math.sin(heading);
    assert.equal(surface(x,z),3,'original drive stays open beside each pair of parked cars');
    assert.equal(surface(x+3.24*c,z+3.24*s),9,'parking surface stays open between the cars');
    for(const v of [-2.66,2.66]) {
      assert.equal(surface(x+3.24*c+v*s,z+3.24*s-v*c),13,'each parked body has its own footprint');
    }
  }
});
