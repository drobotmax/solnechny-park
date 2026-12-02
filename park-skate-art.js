// The roller club shares the rental and course coordinates with the outing rules.
(function (root) {
'use strict';

const color={
  ink:[.105,.165,.172], steel:[.27,.35,.36], cream:[.95,.90,.75],
  amber:[.93,.52,.12], coral:[.84,.25,.16], teal:[.10,.56,.54],
  blue:[.22,.38,.81], timber:[.59,.39,.24], jeans:[.26,.30,.40]
};
const wheelZ=[-.155,-.073,.009,.091], wheelRadius=.039;
const standOffset=2.28;
const gateHalfSpan=.91;
const standFootprints=[
  {z:0,halfX:.42,halfZ:1.07,height:1.85},
  {z:1.94,halfX:.43,halfZ:.71,height:.83},
  {z:-1.40,halfX:.31,halfZ:.22,height:1.23}
];
const title={
  'Р':[[0,0,0,1],[0,1,.74,1],[.74,1,.91,.83],[.91,.83,.91,.64],[.91,.64,.72,.5],[.72,.5,0,.5]],
  'О':[[0,.18,0,.82],[0,.82,.17,1],[.17,1,.81,1],[.81,1,1,.82],[1,.82,1,.18],[1,.18,.82,0],[.82,0,.18,0],[.18,0,0,.18]],
  'Л':[[0,0,.24,1],[.24,1,.99,1],[.99,1,.99,0]],
  'И':[[0,1,0,0],[0,0,1,1],[1,1,1,0]],
  'К':[[0,0,0,1],[0,.48,.93,1],[0,.48,1,0]]
};

function ring(x,y,z,width,depth,bevel){
  const l=x-width/2,r=x+width/2,f=z-depth/2,b=z+depth/2;
  return [[l+bevel,y,f],[r-bevel,y,f],[r,y,f+bevel],[r,y,b-bevel],
    [r-bevel,y,b],[l+bevel,y,b],[l,y,b-bevel],[l,y,f+bevel]];
}

function shell(g,rings,shade,material=7){
  for(let j=1;j<rings.length;j++)for(let i=0;i<8;i++){
    const k=(i+1)%8,a=rings[j-1],b=rings[j];
    g.quad(a[k],a[i],b[i],b[k],shade,material);
  }
  const top=rings[rings.length-1];
  for(let i=1;i<7;i++)g.tri(top[0],top[i+1],top[i],shade,material);
}

// A transformed drawing adapter bakes the rental pairs into the stand's single mesh.
function frame(g,x,y,z,angle=0,scale=1){
  const c=Math.cos(angle)*scale,s=Math.sin(angle)*scale;
  const at=p=>[x+c*p[0]-s*p[2],y+scale*p[1],z+s*p[0]+c*p[2]];
  return {
    tri:(a,b,d,col,mat)=>g.tri(at(a),at(b),at(d),col,mat),
    quad:(a,b,d,e,col,mat)=>g.quad(at(a),at(b),at(d),at(e),col,mat),
    beam:(a,b,r,col,mat,n)=>g.beam(at(a),at(b),r*scale,col,mat,n),
    box:(bx,by,bz,w,h,d,col,mat)=>{
      const x0=bx-w/2,x1=bx+w/2,z0=bz-d/2,z1=bz+d/2;
      const low=[[x0,by,z0],[x1,by,z0],[x1,by,z1],[x0,by,z1]],high=low.map(([u,v,w])=>[u,v+h,w]);
      for(let i=0;i<4;i++){
        const j=(i+1)%4;
        g.quad(at(low[j]),at(low[i]),at(high[i]),at(high[j]),col,mat);
      }
      g.quad(at(high[0]),at(high[3]),at(high[2]),at(high[1]),col,mat);
    }
  };
}

function wheel(g,z,tone){
  const p=(x,theta,r)=>[x,wheelRadius+Math.cos(theta)*r,z+Math.sin(theta)*r];
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4,b=(i+1)*Math.PI/4;
    g.quad(p(-.022,a,wheelRadius),p(-.022,b,wheelRadius),p(.022,b,wheelRadius),p(.022,a,wheelRadius),
      color.ink,7);
    for(const side of [-1,1]){
      const x=side*.023,edge=[p(x,a,wheelRadius),p(x,b,wheelRadius)];
      if(side<0)edge.reverse();
      g.tri(edge[0],edge[1],[x,wheelRadius,z],tone,7);
    }
  }
  for(const side of [-1,1]){
    const x=side*.024;
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3,b=(i+1)*Math.PI/3;
      g.tri([x,wheelRadius,z],p(x,side*a,.015),p(x,side*b,.015),color.cream,7);
    }
  }
}

function boot(g,tone){
  g.box(0,.053,-.032,.069,.045,.319,color.steel,2);
  for(const z of wheelZ)wheel(g,z,tone);
  shell(g,[ring(0,.089,-.035,.146,.311,.034),ring(0,.111,-.038,.157,.316,.036)],color.ink);
  shell(g,[ring(0,.110,-.039,.153,.310,.036),ring(0,.141,-.035,.155,.309,.036),
    ring(0,.181,-.009,.136,.240,.033),ring(0,.203,.014,.116,.178,.027)],tone,20);
  shell(g,[ring(0,.163,.018,.132,.177,.029),ring(0,.225,.019,.144,.173,.030),
    ring(0,.276,.020,.137,.164,.030)],tone,20);
  shell(g,[ring(0,.264,.020,.140,.167,.031),ring(0,.282,.020,.138,.164,.030)],color.ink);
  g.beam([-.056,.235,-.046],[.055,.235,-.046],.011,color.ink,7,4);
  g.box(.059,.223,-.049,.025,.029,.021,color.cream,2);
  g.beam([-.051,.186,-.091],[.049,.186,-.090],.007,color.cream,7,4);
  g.beam([-.046,.164,-.117],[.045,.164,-.117],.006,color.cream,7,4);
  g.box(0,.244,.100,.040,.026,.009,color.cream,7);
}

function pants(g){
  shell(g,[ring(0,0,0,.111,.130,.027),ring(0,.18,0,.121,.137,.029),
    ring(0,.42,.004,.140,.157,.032),ring(0,.70,0,.173,.198,.039)],color.jeans,20);
  shell(g,[ring(0,.009,0,.114,.135,.028),ring(0,.042,0,.117,.137,.029)],[.21,.245,.31],20);
}

function stand(g){
  const {ink,steel,cream,amber,teal,coral,blue,timber}=color;
  for(const x of [-.92,.92])for(const z of [-.34,.34])
    g.box(x,0,z,.095,1.51,.10,ink,4);
  for(const y of [.35,.83]) {
    g.box(0,y,0,2.05,.076,.76,ink,4);
    g.box(0,y+.076,0,2.07,.037,.80,teal,7);
  }
  g.box(0,1.28,.36,2.12,.56,.12,ink,4);
  g.box(0,1.25,.296,2.13,.059,.029,amber,7);
  g.box(0,1.80,.296,2.13,.041,.029,amber,7);
  for(const side of [-1,1])for(let x=0;x<2;x++)for(let y=0;y<2;y++)
    if((x+y)%2===0)g.box(side*(.85+x*.071),1.42+y*.071,.291,.069,.069,.010,cream,7);
  const word='РОЛИКИ';
  for(let i=0;i<word.length;i++)for(const [a,b,c,d] of title[word[i]]){
    const x=-.68+i*.232;
    g.beam([-x-a*.19,1.41+b*.248,.278],[-x-c*.19,1.41+d*.248,.278],.014,cream,7,4);
  }
  for(let i=0;i<4;i++){
    const x=i%2===0?-.53:.53, y=i<2?.463:.943;
    for(const side of [-1,1])boot(frame(g,x+.133*side,y,0,.63+.10*side,1.22),[coral,teal,amber,blue][i]);
  }
  for(const x of [1.37,2.50])for(const z of [-.22,.32])g.box(x,0,z,.079,.42,.084,steel,4);
  for(let i=0;i<3;i++)g.box(1.94,.415,-.24+i*.215,1.39,.078,.20,timber,4);
  for(const x of [1.36,2.52])g.box(x,.43,.37,.077,.40,.081,steel,4);
  g.box(1.94,.70,.365,1.39,.112,.079,timber,4);

  g.box(-1.40,0,.09,.42,.064,.44,ink,7);
  g.box(-1.40,.06,.09,.18,.79,.19,steel,4);
  g.box(-1.40,.79,.09,.42,.44,.15,teal,4);
  g.box(-1.40,.88,-.002,.296,.10,.028,amber,7);
  // Rollers on the service placard repeat the silhouette from the display.
  g.beam([-1.52,1.04,-.006],[-1.28,1.04,-.006],.016,cream,7,4);
  for(const x of [-1.49,-1.43,-1.37,-1.31])
    g.beam([x,1.00,-.01],[x,1.00,-.022],.016,cream,7,6);
}

function marker(g,x,z,y,shade){
  g.box(x,y,z,.30,.037,.30,color.ink,7);
  const rings=[[.123,.035],[.076,.185],[.061,.23],[.021,.34]];
  for(let j=1;j<rings.length;j++)for(let i=0;i<10;i++){
    const p=(k,l)=>[x+Math.sin(k*Math.PI/5)*rings[l][0],y+rings[l][1],z+Math.cos(k*Math.PI/5)*rings[l][0]];
    g.quad(p(i,j-1),p(i+1,j-1),p(i+1,j),p(i,j),j===2?color.cream:shade,7);
  }
  g.box(x,y+.332,z,.032,.012,.032,shade,7);
}

function stripe(g,ax,az,bx,bz,terrain,finish){
  const dx=bx-ax,dz=bz-az,length=Math.hypot(dx,dz);
  const sections=Math.max(2,Math.ceil(length/.31));
  const nx=-dz/length,nz=dx/length;
  function square(i,row){
    const a=i/sections,b=(i+1)/sections;
    const point=(t,w)=>{
      const x=ax+dx*t+nx*w,z=az+dz*t+nz*w;
      return [x,terrain(x,z)+.016,z];
    };
    const p=[point(a,row),point(b,row),point(b,row+.27),point(a,row+.27)];
    const shade=(i+(row>0?1:0))%2===0?color.cream:finish?color.ink:color.teal;
    g.quad(...p.reverse(),shade,7);
  }
  for(let i=0;i<sections;i++){
    square(i,-.27);
    square(i,.001);
  }
}

function mesh(Geometry,draw,center=[0,0,0]){
  const g=new Geometry();
  draw(g);
  let radius=0;
  for(let i=0;i<g.data.length;i+=10)
    radius=Math.max(radius,Math.hypot(g.data[i]-center[0],g.data[i+1]-center[1],g.data[i+2]-center[2]));
  return {data:new Float32Array(g.data),n:g.data.length/10,center,radius};
}

// Coordinates are local to the waist; the planted boot remains at ground level.
function step(side,phase,strength,waist){
  const cycle=Math.sin(phase+Math.PI*(side>0?1:0));
  const push=Math.max(0,cycle)*strength;
  const x=side*(.143+.115*push),z=cycle*.16*strength;
  const y=-waist+Math.max(0,-cycle)*.072*strength;
  return {x,y,z,heading:-side*(.10+.18*push)};
}

function legTransform(foot,side){
  const hip=[side*.105,.022,0],end=[foot.x,foot.y+.252,foot.z+.020];
  const dx=hip[0]-end[0],dy=hip[1]-end[1],dz=hip[2]-end[2];
  const len=Math.hypot(dx,dy,dz),flat=Math.hypot(dx,dy),sx=dy/flat,sy=-dx/flat;
  const ux=dx/len,uy=dy/len,uz=dz/len;
  return [sx,sy,0,0,dx/.70,dy/.70,dz/.70,0,sy*uz,-sx*uz,sx*uy-sy*ux,0,...end,1];
}

function actors(Geometry){
  return {
    skateBoot:mesh(Geometry,g=>boot(g,color.teal)), loanBoot:mesh(Geometry,g=>boot(g,color.amber)),
    skatePants:mesh(Geometry,pants),
    slalomGuide:mesh(Geometry,g=>{
      for(const side of [-1,1]){
        const x=side*gateHalfSpan;
        g.beam([x,.32,0],[x,1.90,0],.024,color.cream,7,6);
        g.box(x-side*.14,1.58,0,.32,.20,.045,color.amber,7);
        g.box(x-side*.14,1.78,0,.32,.069,.045,color.cream,7);
      }
    })
  };
}

function solid(x,z,radius,station,above=0){
  const deltaX=x-(station.x-standOffset),deltaZ=z-station.z;
  if(Math.abs(deltaX)>.43+radius || deltaZ< -1.62-radius || deltaZ>2.65+radius)return false;
  return standFootprints.some(footprint=> {
    if(above>footprint.height+radius)return false;
    const dx=Math.max(0,Math.abs(deltaX)-footprint.halfX);
    const dz=Math.max(0,Math.abs(deltaZ-footprint.z)-footprint.halfZ);
    return dx*dx+dz*dz<=radius*radius;
  });
}

function site(Geometry,terrain,station,gates,errand=[]){
  const rackX=station.x-standOffset,rackZ=station.z;
  const y=terrain(rackX,rackZ);
  const fixtures=mesh(Geometry,g=>stand(frame(g,rackX,y,rackZ,Math.PI/2)),[rackX,y+.85,rackZ+.60]);
  const perpendicular=(point,side,distance)=>[point.x+Math.cos(point.heading)*side*distance,
    point.z+Math.sin(point.heading)*side*distance];
  const line=(g,point,finish)=>{
    const a=perpendicular(point,-1,1.3),b=perpendicular(point,1,1.3);
    stripe(g,...a,...b,terrain,finish);
  };
  const last=gates[gates.length-1];
  const course=mesh(Geometry,g=>{
    line(g,station,false);
    gates.forEach((gate,i)=>{
      const finish=i===gates.length-1;
      for(const side of [-1,1]){
        const [x,z]=perpendicular(gate,side,gateHalfSpan);
        marker(g,x,z,terrain(x,z),finish?color.teal:i%2===0?color.coral:color.amber);
      }
    });
    line(g,last,true);
    for(const {x,z} of errand)marker(g,x,z,terrain(x,z),color.blue);
  },[(station.x+last.x)/2,.4,(station.z+last.z)/2]);
  return {fixtures,course};
}

const api={wheelZ,wheelRadius,step,legTransform,actors,solid,site};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkSkateArt=api;
})(typeof window!=='undefined'?window:globalThis);
