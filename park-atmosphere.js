// Procedural daylight and tree shade; no external textures or render targets.
(function (root) {
  'use strict';
  const glsl = `
    const vec3 SUN = normalize(vec3(-.45,.82,-.32));
    float skyHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float skyNoise(vec2 p){
      vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(skyHash(i),skyHash(i+vec2(1,0)),f.x),
        mix(skyHash(i+vec2(0,1)),skyHash(i+vec2(1,1)),f.x),f.y);
    }
    vec3 daylightSky(vec3 ray,float time){
      float elevation=max(ray.y,0.);
      vec3 c=mix(vec3(.76,.83,.87),vec3(.23,.48,.75),pow(elevation,.55));
      float sun=max(dot(ray,SUN),0.);
      c+=vec3(1.,.82,.55)*(.10*pow(sun,12.)+.65*pow(sun,900.));
      vec2 p=ray.xz/(elevation+.28)*2.1+vec2(time*.0015,0.);
      float cloud=.57*skyNoise(p)+.28*skyNoise(p*2.03)+.15*skyNoise(p*4.07);
      float cover=smoothstep(.55,.76,cloud)*smoothstep(.01,.16,elevation);
      return mix(c,vec3(.94,.95,.94),cover*.76);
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
  function shadowMap(park, trees, size = 1536) {
    const width = size, height = Math.max(1, Math.round(size * park.h / park.w));
    const data = new Uint8Array(width * height);
    const sx = width / (park.w * park.mpp), sz = height / (park.h * park.mpp);
    for (const [x, z, h, crown] of trees) {
      const cx = (x + .45 / .82 * h * .65 - park.x0) * sx;
      const cz = (z + .32 / .82 * h * .65 - park.z0) * sz;
      const rx = (crown * .95 + h * .06) * sx, rz = crown * .95 * sz;
      for (let iy = Math.max(0, Math.floor(cz - rz)); iy <= Math.min(height - 1, Math.ceil(cz + rz)); iy++) {
        for (let ix = Math.max(0, Math.floor(cx - rx)); ix <= Math.min(width - 1, Math.ceil(cx + rx)); ix++) {
          const r = Math.hypot((ix + .5 - cx) / rx, (iy + .5 - cz) / rz);
          if (r >= 1) continue;
          const edge = Math.max(0, Math.min(1, (1 - r) / .38));
          const shade = Math.round(190 * edge * edge * (3 - 2 * edge));
          const i = iy * width + ix;
          data[i] = Math.max(data[i], shade);
        }
      }
    }
    return {width, height, data};
  }

  // Share one filtered lookup for canopy shade, solid casts and static contacts.
  function sceneShadeMap(park, trees, casters, contacts, size = 1536) {
    const canopy=shadowMap(park,trees,size), {width,height}=canopy;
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
      const dx=h*.43*.45/.82, dz=h*.43*.32/.82, length2=dx*dx+dz*dz;
      const feather=Math.max(sx,sz)*.52, margin=radius+feather;
      stamp(x-margin,z-margin,x+dx+margin,z+dz+margin,1,(px,pz)=>{
        const along=Math.max(0,Math.min(1,((px-x)*dx+(pz-z)*dz)/length2));
        const distance=Math.hypot(px-x-along*dx,pz-z-along*dz);
        const edge=Math.max(0,Math.min(1,(margin-distance)/(feather+radius*.35)));
        return Math.round((104-along*36)*edge);
      });
    }
    for (const {pts,h} of casters) {
      const dx=h*.45/.82,dz=h*.32/.82;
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

  const api = {glsl, skyVS, skyFS, foliageMask, shadowMap, sceneShadeMap, contactMap, earthDetail};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ParkAtmosphere = api;
})(typeof window !== 'undefined' ? window : globalThis);
