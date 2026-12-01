// Ground finishes and small fixtures shared by the mapped zoo and avenue.
(function (root) {
'use strict';

function layout(pens) {
  const elephant = pens.find(pen => pen.id === 'elephant');
  const giraffe = pens.find(pen => pen.id === 'giraffe');
  return {
    trough: [elephant.x + elephant.w / 2 - 4.3, elephant.z + 1],
    feeder: [giraffe.x + giraffe.w / 2 - 8.3, giraffe.z - 6.3]
  };
}

const glsl = `
    uniform vec2 uElephantTrough,uGiraffeFeeder;

    // Foot pads have a round heel and a broad front with short nail marks.
    // Paired fore/hind impressions partly overlap on the same side of the track.
    vec2 elephantPad(vec2 q,float pixel,float seed){
      vec2 p=q/vec2(.385,.345+seed*.045);
      p.x*=1.+.19*p.y;
      float angle=atan(p.y,p.x);
      float radius=length(p)+.045*sin(angle*7.+seed*6.)+.024*sin(angle*13.);
      float aa=clamp(pixel/.32,.035,.26);
      float basin=1.-smoothstep(.78-aa,.98+aa,radius);
      float rim=smoothstep(.77-aa,.92,radius)*(1.-smoothstep(.97,1.14+aa,radius));
      float nails=(1.-smoothstep(.08,.18+aa,abs(p.y+.74)))*
        (1.-smoothstep(.05,.13+aa,abs(mod(p.x+.17,.34)-.17)))*
        (1.-smoothstep(.42,.57,abs(p.x)));
      return vec2(basin*.82+nails*.36,rim*(.5+.5*p.y));
    }
    vec2 elephantTrack(vec2 q,float pixel,float bend,float phase){
      float lane=q.x-bend-.112*q.y-.66*sin(q.y*.37+phase);
      if(abs(lane)>1.18||q.y< -9.7||q.y>2.4)return vec2(0.);
      float side=sign(lane),u=q.y+(side>0.?1.26:0.);
      float stride=floor((u+1.25)/2.50);
      float seed=hash(vec2(stride,side+phase));
      vec2 p=vec2(lane-side*(.63+.13*(seed-.5)),
        mod(u+1.25,2.50)-1.25-.36*(seed-.5));
      vec2 front=elephantPad(p,pixel,seed);
      vec2 rear=elephantPad(p+vec2(side*.12,.43),pixel,1.-seed)*.8;
      return max(front,rear)*(.68+.32*seed);
    }
    vec3 parkSurfaceDetail(vec3 base,float pixel,float canopy){
      if(vDist>38.||pixel>.42)return base;
      vec2 mud=vXZ-uElephantTrough,sand=vXZ-uGiraffeFeeder;
      float near=(1.-smoothstep(22.,38.,vDist))*(1.-smoothstep(.25,.42,pixel));
      if(mud.x> -14.&&mud.x<3.2&&mud.y> -12.&&mud.y<10.){
        vec2 earth=texture(uEarthDetail,vXZ/1.65).rg;
        float uneven=skyNoise(vXZ*.64);
        float wetBank=length((mud+vec2(1.8,2.)) / vec2(4.9,7.));
        float margin=length((mud+vec2(3.2,2.5))/vec2(8.7,10.8));
        float edge=(1.-smoothstep(.69,1.13,margin+uneven*.32))*near;
        edge*=smoothstep(-12.,-10.7,mud.y)*(1.-smoothstep(1.1,3.2,mud.x));
        float damp=1.-smoothstep(.25,1.13,wetBank+uneven*.21);
        vec2 mark=max(elephantTrack(mud,pixel,-1.53,1.4),
          elephantTrack(vec2(mud.x+.19*mud.y,mud.y+1.4),pixel,-4.42,4.2)*.78);
        vec3 clay=mix(vec3(.46,.339,.235),vec3(.242,.184,.150),damp);
        clay*=.83+.25*uneven+(earth.x-.5)*.34;
        clay*=1.-mark.x*(.34+damp*.22);
        clay+=vec3(.20,.137,.082)*mark.y;
        vec3 view=normalize(uEye-vec3(vXZ.x,vHeight,vXZ.y));
        float ripple=(earth.x-.5)*.16;
        vec3 normal=normalize(vec3(ripple,1.,(earth.y-.5)*.21));
        float glint=pow(max(0.,dot(normal,normalize(uSunDirection+view))),14.);
        float sheen=pow(1.-max(0.,dot(normal,view)),2.3);
        clay+=mix(vec3(.22,.26,.30),vec3(.43,.39,.31),glint)*
          (glint*.42+sheen*.63)*damp*uDay*(1.-canopy*.45);
        return mix(base,clay,edge);
      }
      if(sand.x> -19.&&sand.x<6.&&sand.y> -5.3&&sand.y<20.){
        // Three converging tread lines broaden beneath the browse rack.
        vec2 p=vec2(sand.x+.31*sand.y,sand.y);
        float bank=skyNoise(vXZ*.57);
        float track=abs(p.x+.74*sin(p.y*.32));
        float branch=abs(p.x+p.y*.36-.82*sin(p.y*.36));
        float branch2=abs(p.x-p.y*.23+.74*sin(p.y*.34));
        float narrow=min(track,min(branch+.31,branch2+.37));
        float worn=(1.-smoothstep(.57,1.66,narrow+.34*bank))*
          smoothstep(-2.6,-.2,p.y)*(1.-smoothstep(14.,19.,p.y));
        float apron=1.-smoothstep(.62,1.1,length(sand/vec2(3.8,3.05))+.25*bank);
        float detail=1.-smoothstep(.045,.22,pixel);
        float grit=texture(uEarthDetail,vXZ*.80).r;
        float gravel=hash(floor(vXZ/.087));
        vec3 sandy=mix(vec3(.46,.35,.215),vec3(.69,.56,.368),bank);
        sandy+=(grit-.48)*.20*detail;
        sandy+=step(.94,gravel)*vec3(.16,.125,.082)*detail;
        sandy*=.92+.13*smoothstep(.15,.72,narrow);
        return mix(base,sandy,clamp(max(worn,apron)*near,0.,1.));
      }
      return base;
    }
`;

function trough(g, x, z, y) {
  const concrete = [.45,.44,.40], rim = [.58,.56,.50], water = [.24,.36,.34];
  g.box(x,y,z,2.15,.31,3.65,concrete,1);
  for (const dx of [-1.02,1.02]) g.box(x+dx,y+.28,z,.19,.30,3.65,rim,1);
  for (const dz of [-1.76,1.76]) g.box(x,y+.28,z+dz,2.21,.30,.19,rim,1);
  g.box(x,y+.38,z,1.84,.012,3.34,water,7);
  for (const dz of [-1.03,-.26,.81,1.24]) {
    const color = [.28,.40,.38], offset = Math.sin(dz)*.31;
    g.beam([x+offset-.42,y+.395,z+dz],[x+offset+.34,y+.395,z+dz+.045],.014,color,7,4);
  }
  g.beam([x-.90,y+.21,z+1.65],[x-.90,y+.82,z+1.65],.046,[.34,.38,.34],2);
  g.beam([x-.90,y+.81,z+1.65],[x-.55,y+.81,z+1.65],.044,[.34,.38,.34],2);
}

function feeder(g, x, z, y) {
  const wood = [.38,.256,.157], edge = [.50,.355,.226], green = [.31,.405,.145];
  for (const dx of [-.77,.77]) for (const dz of [-1.12,1.12])
    g.box(x+dx,y,z+dz,.19,3.52,.19,wood,4);
  for (const dz of [-1.1,1.1]) {
    g.beam([x-.80,y+.66,z+dz],[x+.80,y+2.65,z+dz],.069,wood,4,4);
    g.box(x,y+3.08,z+dz,1.74,.73,.14,wood,4);
  }
  for (const dx of [-.83,.83]) {
    g.box(x+dx,y+3.74,z,.14,.13,2.43,edge,4);
    for (let i=0;i<7;i++) {
      const dz=(i-3)*.32;
      g.beam([x+dx*.53,y+3.13,z+dz],[x+dx,y+3.80,z+dz],.047,edge,4,4);
    }
  }
  g.box(x,y+3.09,z,1.11,.14,2.29,wood,4);
  for (let i=0;i<30;i++) {
    const dz=Math.sin(i*2.4)*1.1,dx=Math.cos(i*4.6)*.51,h=.22*Math.sin(i*3.5);
    const a=[x+dx*.5,y+3.27,z+dz*.66],b=[x+dx,y+3.68+h,z+dz];
    g.beam(a,b,.022,[.49,.37,.17],4,4);
    g.tri([b[0]-.12,b[1]-.13,b[2]-.07],[b[0]+.16,b[1]-.12,b[2]+.08],b,green,16);
  }
}

function leaves(pixels, park, alley) {
  let state=24071;
  const random=()=>{
    state=(Math.imul(1664525,state)+1013904223)>>>0;
    return state/4294967296;
  };
  const [a,b]=alley.bed;
  const isPaved=(x,z)=>{
    const col=Math.floor((x-park.x0)/park.mpp),row=Math.floor((z-park.z0)/park.mpp);
    if (col < 0 || row < 0 || col >= park.w || row >= park.h) return false;
    const cat=pixels[row*park.w+col]&31;
    return cat===2 || cat===3 || cat===9 || cat===11;
  };
  const sourceTrees=alley.trees.filter(t=>t[1]>=a[1]-7&&t[1]<=b[1]+5);
  const result=[];
  for (let i=0;i<720;i++) {
    const u=random(),z=a[1]+(b[1]-a[1])*u;
    const curb=a[0]+(b[0]-a[0])*u;
    const spread=.24+Math.pow(random(),2.9)*1.48;
    const x=curb+spread,cover=sourceTrees.some(t=>Math.hypot(t[0]-x,t[1]-z)<t[3]+1.7);
    const pocket=.32+.60*Math.pow(Math.sin(z*1.16+Math.sin(z*.18)*3.8),2);
    const size=.065+random()*.114;
    if(random()>pocket*(cover?1:.53) || !isPaved(x,z) || !isPaved(x+size*.52,z))continue;
    const axis=alley.axis.findIndex(t=>t[1]>z),p=alley.axis[axis-1],q=alley.axis[axis];
    if (x>p[0]+(z-p[1])*(q[0]-p[0])/(q[1]-p[1])-2.2) continue;
    result.push({x,z,size,angle:random()*Math.PI*2,kind:Math.floor(random()*4),curl:random()});
  }
  return result;
}

function leafMesh(g, leaf, terrainHeight) {
  const {x,z,size,angle,kind,curl}=leaf;
  const c=Math.cos(angle),s=Math.sin(angle),tone=[
    [.58,.312,.103],[.71,.48,.165],[.392,.244,.119],[.69,.364,.084]
  ][kind];
  const at=(u,v,h)=>{
    const px=x+size*(u*c-v*s),pz=z+size*(u*s+v*c);
    return [px,terrainHeight(px,pz)+.012+h*size,pz];
  };
  const root=at(-.54,0,0),end=at(.58,.025,.03+curl*.14),rib=at(.02,0,.103+curl*.09);
  const left=[at(-.29,.24,.025),at(.11,.32,.018),at(.36,.17,.035)];
  const right=[at(-.29,-.21,.065),at(.06,-.29,.047),at(.34,-.18,.018)];
  const outline=[root,...left,end,...right.reverse()];
  const shade=tone.map(value=>value*.72);
  for(let i=0;i<outline.length;i++)
    g.tri(rib,outline[i],outline[(i+1)%outline.length],i<4?tone:shade,7);
}

function meshes(Geometry, terrainHeight, pixels, park, alley, positions) {
  const make=(x,z,radius,build)=>{
    const g=new Geometry(),y=terrainHeight(x,z);
    build(g,y);
    return {data:new Float32Array(g.data),n:g.data.length/10,center:[x,y+1,z],radius};
  };
  const [tx,tz]=positions.trough,[fx,fz]=positions.feeder;
  const models=[
    make(tx,tz,3,(g,y)=>trough(g,tx,tz,y)),
    make(fx,fz,5,(g,y)=>feeder(g,fx,fz,y))
  ];
  const litter=leaves(pixels,park,alley);
  for (let z=alley.bed[0][1];z<alley.bed[1][1];z+=8) {
    const cluster=litter.filter(leaf=>leaf.z>=z&&leaf.z<z+8);
    if (cluster.length) models.push(make(cluster[0].x,z+4,6,
      g=>cluster.forEach(leaf=>leafMesh(g,leaf,terrainHeight))));
  }
  return models;
}

const api={layout,glsl,meshes,leaves};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkSurfaceDetails=api;
})(typeof window!=='undefined'?window:globalThis);
