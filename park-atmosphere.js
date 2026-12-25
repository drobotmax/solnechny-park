// Procedural sky, grounded shade and the progression from daylight to dusk.
(function (root) {
  'use strict';
  const duration = 165;
  const early = 60;
  const dawnStart = duration+30, dawnEnd = dawnStart+85, cycle = dawnEnd+32;
  const clamp = value => Math.max(0,Math.min(1,value));
  function ease(a,b,value) {
    const t=clamp((value-a)/(b-a));
    return t*t*(3-2*t);
  }
  function sampleEvening(seconds) {
    const progress=clamp(seconds/duration);
    const warmth=ease(.08,.58,progress);
    const dusk=ease(.51,1,progress);
    const shadow=ease(.04,.77,progress);
    const height=.82-.67*ease(.05,.95,progress), length=Math.hypot(.45,height,.32);
    return {progress,warmth,dusk,shadow,sun:[-.45/length,height/length,-.32/length],
      daylight:1-.78*dusk, light:1-.39*dusk, background:[
        .76+.14*warmth-.69*dusk,.83-.25*warmth-.38*dusk,.87-.41*warmth-.13*dusk]};
  }
  function eveningClock() {
    let seconds=0;
    return {
      tick(dt,walking) { if (walking) seconds=(seconds+Math.min(.1,Math.max(0,dt)))%cycle; },
      startEarly() { seconds=early; },
      restore(value) { if (Number.isFinite(value)) seconds=Math.max(0,Math.min(duration,value)); },
      reset() { seconds=0; },
      time() { return seconds; },
      sample() {
        if(seconds<=dawnStart)return sampleEvening(seconds);
        const dawn=ease(dawnStart,dawnEnd,seconds);
        return sampleEvening(duration*(1-dawn));
      }
    };
  }

  // The last two posts stand on the forecourt and clear of the pier's deck.
  const shoreLamps = [
    [155.3,-250.0,3.25],[172.9,-250.2,3.25],[191.7,-250.1,3.25],
    [207.9,-247.9,3.25],[222.3,-243.0,3.0],[223.7,-238.8,3.0]
  ];
  function buildShoreLamps(Geometry) {
    const g=new Geometry();
    for (const [i,[x,z,y]] of shoreLamps.entries()) {
      g.beam([x,.04,z],[x,y,z],.050,[.16,.18,.16],2,7);
      g.beam([x,.04,z],[x,.60,z],.078,[.16,.18,.16],2,7);
      g.beam([x,y-.18,z],[x,y-.13,z],.16,[.22,.24,.20],2,8);
      g.beam([x,y-.13,z],[x,y+.09,z],.137,[.86,.74,.55],25+i,8);
      g.beam([x,y+.09,z],[x,y+.17,z],.18,[.24,.25,.20],2,8);
      for (const [dx,dz] of [[.11,.11],[-.11,.11],[-.11,-.11],[.11,-.11]]) {
        g.beam([x+dx,y-.14,z+dz],[x+dx,y+.10,z+dz],.016,[.18,.19,.16],2,5);
      }
    }
    return {data:new Float32Array(g.data),n:g.data.length/10};
  }

  const lighting = `
    uniform vec3 uSunDirection;
    uniform vec4 uEvening;
    uniform vec2 uWeather;
    vec3 eveningTint(){return mix(vec3(1.),vec3(1.16,.92,.74),uEvening.x*(1.-uEvening.y*.74));}
    float eveningSwitch(vec2 key,float earliest,float spread){
      float start=earliest+spread*fract(sin(dot(key,vec2(12.9898,78.233)))*43758.5453);
      return smoothstep(start,start+.073,uEvening.z);
    }
    float shoreLampStrength(float i){
      float starts=.42+.16*mod(i*5.,7.)/6.;
      return smoothstep(starts,starts+.075,uEvening.z);
    }
    vec3 eveningEmission(vec3 p,float material,vec3 c){
      if(uEvening.z<=.35)return vec3(0.);
      if(material>=25.&&material<=30.){
        return vec3(1.51,.86,.32)*shoreLampStrength(material-25.);
      }
      if(material==10.&&p.x>34.&&p.x<68.&&p.z> -325.&&p.z< -305.){
        return vec3(1.35,.72,.26)*eveningSwitch(floor(p.xz+.25),.42,.21);
      }
      bool khutorok=material==3.&&p.x>138.&&p.x<163.&&p.z> -256.&&p.z< -222.
        &&distance(c,vec3(.19,.29,.29))<.045;
      if(khutorok){
        vec2 rel=p.xz-vec2(143.89,-250.94);
        // The conservatory front follows the long edge of the recorded footprint.
        float span=(-.16*rel.x-9.57*rel.y)/-211.0232;
        float width=(3.02*rel.y-22.*rel.x)/-211.0232;
        vec2 bay=width<.045?vec2(floor((span-.024)/.105),0.):vec2(1.+step(.5,span),1.);
        float interior=(.62+.31*smoothstep(.42,2.60,p.y))*(.86+.14*sin(p.x*.79+p.z*.57));
        return vec3(.91,.51,.22)*interior*eveningSwitch(bay,.35,.28);
      }
      // Pane faces of the existing waterfront façade with the separate slate roof.
      // The same material rule runs in the scene mirror, with all real occluders.
      if(material==3.&&p.x>199.6&&p.x<227.3&&p.z> -231.&&p.z< -202.1&&p.y>1.55){
        vec2 fromCorner=p.xz-vec2(219.49,-230.51);
        vec2 edge=normalize(vec2(7.53,22.83));
        float bankSide=abs(dot(fromCorner,vec2(-edge.y,edge.x)))<.14?1.:0.;
        float along=bankSide>.5?dot(fromCorner,edge):dot(p.xz-vec2(199.8,-223.71),normalize(vec2(19.69,-6.80)));
        vec2 bay=vec2(floor((along-.14)/2.4),bankSide+3.);
        float interior=.61+.39*smoothstep(1.66,3.14,p.y);
        return vec3(1.03,.59,.26)*interior*eveningSwitch(bay,.44,.19);
      }
      bool pathLamp=material==2.&&p.x>107.&&p.x<138.&&p.z> -265.&&p.z< -223.
        &&p.y>6.25&&distance(c,vec3(.78,.79,.69))<.05;
      if(pathLamp)return vec3(1.37,.77,.28)*eveningSwitch(floor(p.xz+.25),.43,.15);
      return vec3(0.);
    }
  `;
  const glsl = `
    ${lighting}
    float skyHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float skyNoise(vec2 p){
      vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(skyHash(i),skyHash(i+vec2(1,0)),f.x),
        mix(skyHash(i+vec2(0,1)),skyHash(i+vec2(1,1)),f.x),f.y);
    }
    vec3 daylightSky(vec3 ray,float time){
      float elevation=max(ray.y,0.);
      vec3 c=mix(vec3(.76,.83,.87),vec3(.23,.48,.75),pow(elevation,.55));
      float sun=max(dot(ray,uSunDirection),0.);
      float west=max(0.,dot(normalize(vec3(ray.x,.01,ray.z)),normalize(vec3(-.45,.01,-.32))));
      float warm=uEvening.x, dusk=uEvening.y;
      vec3 horizon=mix(vec3(.72,.49,.40),vec3(1.,.45,.19),pow(west,4.));
      vec3 zenith=mix(vec3(.37,.47,.69),vec3(.10,.15,.31),dusk);
      c=mix(c,mix(horizon,zenith,pow(elevation,.44)),warm);
      c+=mix(vec3(1.,.82,.55),vec3(1.,.49,.15),warm)*(.10*pow(sun,12.)+.65*pow(sun,900.));
      vec2 p=ray.xz/(elevation+.28)*2.1+vec2(time*.0015,0.);
      float cloud=.57*skyNoise(p)+.28*skyNoise(p*2.03)+.15*skyNoise(p*4.07);
      float cover=smoothstep(.54-uWeather.x*.30,.76-uWeather.x*.16,cloud)*smoothstep(.01,.16,elevation);
      float silver=smoothstep(.52,.72,cloud)*(1.-smoothstep(.70,.88,cloud))*pow(sun,4.)*(1.-dusk*.7)*(1.-uWeather.x*.85);
      vec3 cloudCol=mix(vec3(.93,.95,.96),vec3(.78,.51,.48),warm);
      cloudCol=mix(cloudCol,vec3(.50,.54,.58),uWeather.x*.78);
      cloudCol*=mix(.84,1.03,smoothstep(.54,.78,cloud));
      cloudCol+=mix(vec3(.42,.36,.24),vec3(.55,.28,.14),warm)*silver;
      vec3 sky=mix(c,cloudCol,clamp(cover*.78+uWeather.x*.42,0.,1.));
      sky=mix(sky,vec3(.78,.82,.85),uWeather.y*smoothstep(.38,0.,elevation)*.72);
      return sky;
    }
    vec3 nightSky(vec3 ray,float time){
      float el=max(ray.y,0.);
      vec3 col=mix(vec3(.032,.048,.082),vec3(.009,.015,.036),pow(el,.55));
      vec3 moonDir=normalize(vec3(.48,.62,.62));
      float moonDot=max(dot(ray,moonDir),0.);
      col+=vec3(.30,.40,.62)*(.08*pow(moonDot,8.)+.18*pow(moonDot,42.));
      col+=vec3(.88,.92,1.)*smoothstep(.9986,.9995,moonDot)*.85;
      if(el>.03){
        vec2 sc=ray.xz/(el+.22)*68.;
        vec2 cell=floor(sc), f=fract(sc)-.5;
        float h=skyHash(cell);
        if(h>.988){
          float d=length(f);
          float twinkle=.65+.35*sin(time*(1.8+h*5.)+h*90.);
          float star=smoothstep(.26,.04,d)*smoothstep(.03,.28,el)*twinkle*(h-.988)/.012;
          col+=mix(vec3(.75,.85,1.),vec3(1.,.93,.80),fract(h*43.))*star*.82;
        }
      }
      return col;
    }
    float cloudShadow(vec2 xz,float time){
      vec2 p=xz*.0048+vec2(time*.0015,0.);
      float cloud=.57*skyNoise(p)+.28*skyNoise(p*2.03)+.15*skyNoise(p*4.07);
      return mix(1.,.86,smoothstep(.56,.78,cloud));
    }
    vec3 aerialFogColor(vec3 ray,float day,vec3 baseBg){
      float el=max(ray.y,0.);
      float warm=uEvening.x, dusk=uEvening.y;
      vec3 dayHor=mix(vec3(.76,.83,.89),vec3(.48,.66,.84),smoothstep(0.,.28,el));
      vec3 eveHor=mix(vec3(.82,.56,.44),vec3(.24,.30,.48),smoothstep(0.,.28,el));
      vec3 duskHor=mix(vec3(.07,.10,.18),vec3(.04,.07,.14),smoothstep(0.,.28,el));
      vec3 horizon=mix(mix(dayHor,eveHor,warm),duskHor,dusk);
      horizon=mix(horizon,mix(vec3(.48,.53,.57),vec3(.07,.09,.12),dusk),uWeather.x*.72);
      horizon=mix(horizon,mix(vec3(.79,.83,.86),vec3(.12,.16,.22),dusk),uWeather.y*.65);
      float sun=max(dot(ray,uSunDirection),0.);
      horizon+=mix(vec3(1.,.87,.62),vec3(1.,.52,.22),warm)*(.12*pow(sun,5.)+.14*pow(sun,24.))*(1.-dusk*.65)*(1.-uWeather.x*.85);
      return mix(baseBg,horizon,day);
    }
    float aerialFogFactor(float dist,float nearD,float farD){
      float start=nearD*.45;
      float t=clamp((dist-start)/max(farD-start,1.),0.,1.);
      float s=t*t*(3.-2.*t);
      return clamp(s*.84+t*t*.16,0.,1.);
    }
  `;
  const skyVS = `#version 300 es
    out vec2 vScreen;
    void main(){
      vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
      vScreen=p*2.-1.;gl_Position=vec4(vScreen,1.,1.);
    }
  `;
  const skyFS = `#version 300 es
    precision highp float;
    in vec2 vScreen;
    uniform vec3 uForward,uRight,uUp;
    uniform float uAspect,uTanFov,uTime;
    out vec4 o;
    ${glsl}
    // The shared palette stage is appended before main by the renderer.
  `;

  // A deterministic leaf cluster with clear space between leaves. Mipmaps turn
  // those gaps into coverage at distance, avoiding a repeating screen-space grid.
  function foliageMask(size = 128) {
    const data = new Uint8Array(size * size * 2);
    let seed = 4721;
    const random = () => {
      seed = Math.imul(seed, 1664525) + 1013904223 | 0;
      return (seed >>> 0) / 4294967296;
    };
    for (let i = 0; i < 180; i++) {
      const radius = Math.sqrt(random()) * size * .39, angle = random() * Math.PI * 2;
      const cx = size * .5 + Math.cos(angle) * radius, cy = size * .5 + Math.sin(angle) * radius;
      const a = random() * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const length = size * (.035 + random() * .045), width = length * (.35 + random() * .2);
      const light = .62 + random() * .38;
      for (let y = Math.max(0, Math.floor(cy - length)); y <= Math.min(size - 1, Math.ceil(cy + length)); y++) {
        for (let x = Math.max(0, Math.floor(cx - length)); x <= Math.min(size - 1, Math.ceil(cx + length)); x++) {
          const dx = x + .5 - cx, dy = y + .5 - cy;
          const u = (dx * ca + dy * sa) / length, v = (-dx * sa + dy * ca) / width;
          const distance = u * u + v * v;
          if (distance >= 1) continue;
          const alpha = Math.min(1, (1 - distance) * 8);
          const at = (y * size + x) * 2;
          if (alpha * 255 < data[at]) continue;
          data[at] = Math.round(alpha * 255);
          data[at + 1] = Math.round(255 * light * (Math.abs(v) < .08 ? .78 : 1));
        }
      }
    }
    return {width: size, height: size, data};
  }

  // Store maximum canopy occlusion, rather than stacking thousands of shadows
  // into black. One metre of shade follows the same coordinates as the map.
  function shadowMap(park, trees, size = 1536, stretch=1) {
    const width = size, height = Math.max(1, Math.round(size * park.h / park.w));
    const data = new Uint8Array(width * height);
    const sx = width / (park.w * park.mpp), sz = height / (park.h * park.mpp);
    for (const [x, z, h, crown] of trees) {
      const cx = (x + .45 / .82 * h * .65 * stretch - park.x0) * sx;
      const cz = (z + .32 / .82 * h * .65 * stretch - park.z0) * sz;
      const extra=(stretch-1)*h*.13;
      const rx = (crown * .95 + h * .06 + extra) * sx, rz = (crown * .95 + extra*.65) * sz;
      const invRx = 1 / rx, invRz = 1 / rz;
      const y0 = Math.max(0, Math.floor(cz - rz)), y1 = Math.min(height - 1, Math.ceil(cz + rz));
      const x0 = Math.max(0, Math.floor(cx - rx)), x1 = Math.min(width - 1, Math.ceil(cx + rx));
      for (let iy = y0; iy <= y1; iy++) {
        const dy = (iy + .5 - cz) * invRz, dy2 = dy * dy;
        if (dy2 >= 1) continue;
        const rowOffset = iy * width;
        for (let ix = x0; ix <= x1; ix++) {
          const dx = (ix + .5 - cx) * invRx;
          const r2 = dx * dx + dy2;
          if (r2 >= 1) continue;
          const r = Math.sqrt(r2);
          const edge = r <= .62 ? 1 : (1 - r) / .38;
          const shade = Math.round(190 * edge * edge * (3 - 2 * edge));
          const i = rowOffset + ix;
          if (shade > data[i]) data[i] = shade;
        }
      }
    }
    return {width, height, data};
  }

  // Share one filtered lookup for canopy shade, solid casts and static contacts.
  function sceneShadeMap(park, trees, casters, contacts, size = 1536, stretch=1) {
    const canopy=shadowMap(park,trees,size,stretch), {width,height}=canopy;
    const data=new Uint8Array(width*height*3);
    for (let i=0; i<canopy.data.length; i++) data[i*3]=canopy.data[i];
    const sx=park.w*park.mpp/width, sz=park.h*park.mpp/height;
    function stamp(left,top,right,bottom,channel,sample) {
      const col0=Math.max(0,Math.floor((left-park.x0)/sx)), col1=Math.min(width,Math.ceil((right-park.x0)/sx));
      const row0=Math.max(0,Math.floor((top-park.z0)/sz)), row1=Math.min(height,Math.ceil((bottom-park.z0)/sz));
      for (let row=row0; row<row1; row++) {
        const z=park.z0+(row+.5)*sz;
        for (let col=col0; col<col1; col++) {
          const i=(row*width+col)*3+channel, x=park.x0+(col+.5)*sx;
          data[i]=Math.max(data[i],sample(x,z));
        }
      }
    }
    // Canopy shade is projected several metres away. Anchor the tree with a
    // separate root contact and let the lower trunk cast along the same sun vector.
    for (const [x,z,h,crown] of trees) {
      const contactRadius=.62+crown*.14, radius=.10+crown*.030;
      stamp(x-contactRadius,z-contactRadius,x+contactRadius,z+contactRadius,2,(px,pz)=>{
        const edge=Math.max(0,1-((px-x)**2+(pz-z)**2)/(contactRadius*contactRadius));
        return Math.round(94*edge*edge);
      });
      const dx=h*.43*.45/.82*stretch, dz=h*.43*.32/.82*stretch, length2=dx*dx+dz*dz;
      const feather=Math.max(sx,sz)*.52, margin=radius+feather;
      stamp(x-margin,z-margin,x+dx+margin,z+dz+margin,1,(px,pz)=>{
        const along=Math.max(0,Math.min(1,((px-x)*dx+(pz-z)*dz)/length2));
        const distance=Math.hypot(px-x-along*dx,pz-z-along*dz);
        const edge=Math.max(0,Math.min(1,(margin-distance)/(feather+radius*.35)));
        return Math.round((104-along*36)*edge);
      });
    }
    for (const {pts,h} of casters) {
      const dx=h*.45/.82*stretch,dz=h*.32/.82*stretch;
      const edges=pts.map(([ax,az],i)=>{
        const [bx,bz]=pts[(i+1)%pts.length],ex=bx-ax,ez=bz-az,det=dz*ex-dx*ez;
        return {ax,az,ex,ez,inv:Math.abs(det)>1e-8?1/det:0};
      });
      function inCast(x,z) {
        let inside=false;
        for (const {ax,az,ex,ez,inv} of edges) {
          if ((az>z)!==(az+ez>z) && x<ax+ex*(z-az)/ez) inside=!inside;
          if (!inv) continue;
          const fromX=ax-x, fromZ=az-z;
          const t=(fromX*ez-fromZ*ex)*inv, u=(dx*fromZ-dz*fromX)*inv;
          if (t>=0 && t<=1 && u>=0 && u<=1) return 1;
        }
        return Number(inside);
      }
      const xs=pts.map(p=>p[0]),zs=pts.map(p=>p[1]);
      const tapX=sx*.27,tapZ=sz*.27;
      stamp(Math.min(...xs)-tapX,Math.min(...zs)-tapZ,Math.max(...xs)+dx+tapX,Math.max(...zs)+dz+tapZ,1,
        (x,z)=>40*(inCast(x-tapX,z-tapZ)+inCast(x+tapX,z-tapZ)+inCast(x-tapX,z+tapZ)+inCast(x+tapX,z+tapZ)));
    }
    for (const [x,z,rx,rz] of contacts) {
      stamp(x-rx*1.3,z-rz*1.3,x+rx*1.3,z+rz*1.3,2,(px,pz)=>{
        const distance=Math.hypot((px-x)/rx,(pz-z)/rz);
        const edge=Math.max(0,Math.min(1,(1.3-distance)/.65));
        return Math.round(51*edge*edge*(3-2*edge));
      });
    }
    return {width,height,data};
  }

  // Footprints use world X/Z, two local radii, a heading and peak opacity.
  function contactMap(footprints, mpp = .08) {
    if (!footprints.length) return {width:1,height:1,x0:0,z0:0,mpp,data:new Uint8Array(1)};
    const extents = footprints.map(([x,z,rx,rz]) => {
      const radius = Math.max(rx,rz);
      return [x - radius,z - radius,x + radius,z + radius];
    });
    const x0 = Math.min(...extents.map(box => box[0])) - mpp;
    const z0 = Math.min(...extents.map(box => box[1])) - mpp;
    const width = Math.ceil((Math.max(...extents.map(box => box[2])) + mpp - x0) / mpp);
    const height = Math.ceil((Math.max(...extents.map(box => box[3])) + mpp - z0) / mpp);
    const data = new Uint8Array(width * height);
    footprints.forEach(([x,z,rx,rz,heading,opacity], i) => {
      const [left,top,right,bottom] = extents[i];
      const cos = Math.cos(heading), sin = Math.sin(heading);
      const colStart = Math.floor((left - x0) / mpp), colEnd = Math.ceil((right - x0) / mpp);
      const rowStart = Math.floor((top - z0) / mpp), rowEnd = Math.ceil((bottom - z0) / mpp);
      for (let row = rowStart; row < rowEnd; row++) {
        const dz = z0 + (row + .5) * mpp - z;
        for (let col = colStart; col < colEnd; col++) {
          const dx = x0 + (col + .5) * mpp - x;
          const distance = Math.hypot((dx * cos + dz * sin) / rx, (dz * cos - dx * sin) / rz);
          if (distance >= 1) continue;
          const edge = Math.min(1, (1 - distance) / .42);
          const value = Math.round(255 * opacity * edge * edge * (3 - 2 * edge));
          const index = row * width + col;
          data[index] = Math.max(data[index],value);
        }
      }
    });
    return {width,height,x0,z0,mpp,data};
  }

  // Two repeatable channels for fine grass/soil texture and fallen leaf coverage.
  function earthDetail(size = 256) {
    const data = new Uint8Array(size * size * 2);
    let seed = 1409;
    const random = () => {
      seed = Math.imul(seed, 1664525) + 1013904223 | 0;
      return (seed >>> 0) / 4294967296;
    };
    for (let i = 0; i < data.length; i += 2) data[i] = 83 + random()*83;
    for (let i = 0; i < 1860; i++) {
      const leaf = i < 300;
      const x = random()*size, y = random()*size, angle = random()*Math.PI*2;
      const a = Math.cos(angle), b = Math.sin(angle);
      const reach = leaf ? 2.7 + random()*4.7 : 1.3 + random()*2.1;
      const width = reach*(leaf ? .34 + random()*.28 : .19 + random()*.15);
      const light = 104 + random()*134;
      for (let row = Math.floor(y-reach); row <= y+reach; row++) {
        for (let col = Math.floor(x-reach); col <= x+reach; col++) {
          const dx=col+.5-x, dy=row+.5-y;
          const u=(dx*a+dy*b)/reach, v=(dy*a-dx*b)/width;
          const radius=u*u+v*v;
          if (radius >= 1) continue;
          const at=((row+size)%size*size+(col+size)%size)*2;
          const opacity=Math.min(1,(1-radius)*3.2);
          const vein=leaf && Math.abs(v+.19*u) < .10 ? 24 : 0;
          data[at]=data[at]*(1-opacity)+(light-vein)*opacity;
          if (leaf) data[at+1]=Math.max(data[at+1],opacity*(185+light*.26));
        }
      }
    }
    return {width:size,height:size,data};
  }

  const pointLightGLSL = `
    uniform int uPointLightCount;
    uniform vec4 uPointLights[8];
    uniform vec4 uPointColors[8];
    uniform vec4 uFlashPos, uFlashDir;
    vec3 evalDynamicLights(vec3 pos, vec3 n) {
      vec3 acc = vec3(0.);
      for (int i = 0; i < 8; i++) {
        if (i >= uPointLightCount) break;
        vec4 lp = uPointLights[i];
        vec3 delta = lp.xyz - pos;
        float dist2 = dot(delta, delta);
        float r = lp.w;
        if (dist2 >= r * r) continue;
        float dist = sqrt(dist2);
        vec3 dir = delta / max(dist, .001);
        float fade = 1. - smoothstep(r * .25, r, dist);
        float att = fade * fade / (1. + dist2 * .09);
        float wrap = .38 + .62 * max(0., dot(n, dir));
        acc += uPointColors[i].rgb * (uPointColors[i].a * att * wrap);
      }
      if (uFlashDir.w > .001) {
        vec3 fromFlash = pos - uFlashPos.xyz;
        float dist2 = dot(fromFlash, fromFlash);
        float range = uFlashPos.w;
        if (dist2 < range * range && dist2 > .01) {
          float dist = sqrt(dist2);
          vec3 ray = fromFlash / dist;
          float cone = smoothstep(.74, .95, dot(ray, uFlashDir.xyz));
          float fade = 1. - smoothstep(range * .22, range, dist);
          float facing = .35 + .65 * max(0., dot(n, -ray));
          acc += vec3(1.05, .96, .80) * (uFlashDir.w * cone * fade * fade * facing / (1. + dist2 * .025));
        }
      }
      return acc;
    }
  `;

  const api = {glsl, lighting, pointLightGLSL, skyVS, skyFS, sampleEvening, eveningClock, shoreLamps, buildShoreLamps, foliageMask, shadowMap, sceneShadeMap, contactMap, earthDetail};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ParkAtmosphere = api;
})(typeof window !== 'undefined' ? window : globalThis);
