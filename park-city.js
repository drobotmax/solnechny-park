// City coordinates use the park's origin. The detailed park raster wins at overlaps.
(function (root) {
  'use strict';
  const WALK_MARGIN = 2;
  const key = (ix,iz) => ix+','+iz;
  const inside = (bounds,x,z,margin=0) => x-margin>=bounds.minX && z-margin>=bounds.minZ &&
    x+margin<bounds.maxX && z+margin<bounds.maxZ;

  function decode(bytes,entry,pixels) {
    const header = new DataView(bytes.buffer,bytes.byteOffset,Math.min(16,bytes.byteLength));
    const offset = 16+pixels*pixels;
    if (bytes.length<offset+32 || header.getUint32(0,true)!==0x31595443 ||
        header.getInt32(4,true)!==entry.ix || header.getInt32(8,true)!==entry.iz ||
        header.getUint32(12,true)!==pixels) throw new Error('Invalid city tile '+entry.id);
    return {cells:bytes.slice(16,offset),mesh:root.ParkMeshFormat.decode(bytes.subarray(offset))};
  }

  class World {
    constructor(manifest,park,load,release) {
      const {version,size,pixels,origin,limits,start,tiles} = manifest;
      if (version!==1 || size!==512 || ![512,1024].includes(pixels) ||
          origin?.length!==2 || !origin.every(Number.isFinite) ||
          limits?.length!==4 || !limits.every(Number.isInteger) || !Array.isArray(tiles) ||
          start?.length!==3 || !start.every(Number.isFinite)) throw new Error('Invalid city manifest');
      this.size=size;
      this.pixels=pixels;
      this.radius=270;
      this.origin=origin;
      this.start=start;
      this.park={minX:park.x0,minZ:park.z0,maxX:park.x0+park.w*park.mpp,maxZ:park.z0+park.h*park.mpp};
      const [left,top,right,bottom]=limits;
      this.bounds={minX:origin[0]+left*size,minZ:origin[1]+top*size,
        maxX:origin[0]+right*size,maxZ:origin[1]+bottom*size};
      this.index=new Map();
      for (const tile of tiles) {
        const {ix,iz,src}=tile,id=key(ix,iz);
        if (!Number.isInteger(ix) || !Number.isInteger(iz) || ix<left || ix>=right || iz<top || iz>=bottom ||
            typeof src!=='string' || !/^tile--?\d+_-?\d+-[a-f0-9]{12}\.bin\.gz$/.test(src) || this.index.has(id)) {
          throw new Error('Invalid city tile entry');
        }
        const x=origin[0]+ix*size,z=origin[1]+iz*size;
        this.index.set(id,{...tile,id,x,z,cx:x+size/2,cz:z+size/2,loadRadius:size*Math.SQRT1_2});
      }
      this.stream=new root.ParkStreaming.Stream([],load,release,2,(x,z,radius)=>this.nearby(x,z,radius));
      this.preparing=null;
    }

    nearby(x,z,radius) {
      const [ox,oz]=this.origin, size=this.size, found=[];
      const left=Math.floor((x-radius-ox)/size), right=Math.floor((x+radius-ox)/size);
      const top=Math.floor((z-radius-oz)/size), bottom=Math.floor((z+radius-oz)/size);
      for (let iz=top;iz<=bottom;iz++) for (let ix=left;ix<=right;ix++) {
        const entry=this.index.get(key(ix,iz));
        if (entry) found.push(entry);
      }
      return found;
    }

    isPark(x,z,radius=0) { return inside(this.park,x,z,radius); }
    contains(x,z,radius=0) { return inside(this.bounds,x,z,radius); }

    required(x,z,radius) {
      return this.nearby(x,z,radius).filter(tile =>
        Math.max(x-radius,tile.x)<this.park.minX || Math.min(x+radius,tile.x+this.size)>=this.park.maxX ||
        Math.max(z-radius,tile.z)<this.park.minZ || Math.min(z+radius,tile.z+this.size)>=this.park.maxZ);
    }

    readyAt(x,z,radius) {
      return this.isPark(x,z,radius) || this.contains(x,z,radius) &&
        this.required(x,z,radius).every(tile=>this.stream.resident.has(tile.id));
    }

    needsCheckpoint(pose) {
      return pose && [pose.x,pose.z].every(Number.isFinite) && this.contains(pose.x,pose.z) &&
        !this.isPark(pose.x,pose.z,WALK_MARGIN) &&
        this.required(pose.x,pose.z,WALK_MARGIN).some(tile=>!this.stream.resident.has(tile.id));
    }

    async prepare(pose,isCurrent,checkRevision) {
      const target={x:pose.x,z:pose.z}, required=this.required(target.x,target.z,WALK_MARGIN);
      for (const entry of required) this.stream.failed.delete(entry.id);
      this.preparing=target;
      const deadline=performance.now()+8000;
      try {
        while (isCurrent()) {
          this.stream.update(target.x,target.z,this.radius);
          if (required.every(entry=>this.stream.resident.has(entry.id))) {
            await checkRevision();
            return isCurrent();
          }
          if (performance.now()>deadline || required.some(entry=>this.stream.failed.has(entry.id))) return false;
          await new Promise(resolve=>setTimeout(resolve,30));
        }
        return false;
      } finally {
        if (this.preparing===target) this.preparing=null;
      }
    }

    surface(x,z) {
      if (!this.contains(x,z)) return 13;
      const [ox,oz]=this.origin;
      const ix=Math.floor((x-ox)/this.size), iz=Math.floor((z-oz)/this.size);
      const tile=this.stream.resident.get(key(ix,iz));
      if (!tile) return 13;
      const scale=this.pixels/this.size;
      const col=Math.floor((x-tile.entry.x)*scale), row=Math.floor((z-tile.entry.z)*scale);
      return tile.value.cells[row*this.pixels+col] ?? 13;
    }

    stats() {
      let bytes=0;
      for (const {value} of this.stream.resident.values()) bytes+=value.bytes;
      return {total:this.index.size,resident:this.stream.resident.size,pending:this.stream.pending.size,
        failures:this.stream.failed.size,loaded:this.stream.loaded,evicted:this.stream.evicted,bytes};
    }
  }

  const groundVS=`#version 300 es
    uniform mat4 uView,uProj;
    uniform vec3 uTile;
    uniform float uHeight;
    out vec2 vUV,vXZ;
    out float vDepth;
    void main() {
      vUV=vec2(float(gl_VertexID&1),float(gl_VertexID>>1));
      vXZ=uTile.xy+vUV*uTile.z;
      vec4 view=uView*vec4(vXZ.x,uHeight,vXZ.y,1.);
      vDepth=-view.z;
      gl_Position=uProj*view;
    }`;

  function groundFS(color,atmosphere) {
    return `#version 300 es
      precision highp float;
      in vec2 vUV,vXZ;
      in float vDepth;
      uniform vec4 uParkRect;
      uniform sampler2D uSurface;
      uniform int uWater;
      uniform float uFogNear,uFogFar,uTime,uLight;
      `+color+atmosphere+`
      out vec4 o;
      void main() {
        if (all(greaterThanEqual(vXZ,uParkRect.xy)) && all(lessThan(vXZ,uParkRect.zw))) discard;
        int cell=int(texture(uSurface,vUV).r*255.+.5);
        bool water=cell==4;
        if (water!=(uWater==1)) discard;
        vec3 c=vec3(.39,.43,.30);
        if(cell==1)c=vec3(.37,.45,.26);
        if(cell==2)c=vec3(.50,.48,.43);
        if(cell==3)c=vec3(.35,.34,.325);
        if(cell==5)c=vec3(.38,.34,.28);
        if(cell==6)c=vec3(.48,.43,.33);
        if(cell==8)c=vec3(.28,.36,.225);
        if(cell==9)c=vec3(.42,.41,.38);
        if(water)c=vec3(.15,.32,.32)+.018*sin(vXZ.x*1.7+vXZ.y*1.1+uTime*2.);
        float detail=1.-smoothstep(20.,100.,vDepth);
        c*=.93+.125*skyNoise(vXZ*.13)+detail*.04*skyNoise(vXZ*8.);
        o=vec4(colorize(c*eveningTint()*uLight,smoothstep(uFogNear,uFogFar,vDepth)),1.);
      }`;
  }

  root.ParkCity={World,decode,groundVS,groundFS};
})(typeof window!=='undefined'?window:globalThis);
