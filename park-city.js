// The city shares the park's coordinate system and can replace a corner of its raster.
(function (root) {
  'use strict';
  const WALK_MARGIN = 2;
  // A blocked city save can move up to four meters plus the player's radius.
  const CHECKPOINT_MARGIN = 5;
  const key = (ix,iz) => ix+','+iz;
  const inside = (bounds,x,z,margin=0) => x-margin>=bounds.minX && z-margin>=bounds.minZ &&
    x+margin<bounds.maxX && z+margin<bounds.maxZ;

  function decode(bytes,entry,pixels) {
    if (bytes.length<16) throw new Error('Invalid city tile '+entry.id);
    const header = new DataView(bytes.buffer,bytes.byteOffset,16);
    const format = header.getUint32(0,true), coverageStart=16+pixels*pixels;
    const hasAppearance = format===0x33595443;
    const coverageSize = hasAppearance || format===0x32595443 ? (pixels+2)**2*2 : 0;
    const appearanceStart = coverageStart+coverageSize;
    const meshOffset = appearanceStart+(hasAppearance ? (pixels/2+2)**2*3 : 0);
    if (bytes.length<meshOffset+32 || (hasAppearance && pixels%4!==0) ||
        (format!==0x31595443 && !coverageSize) ||
        header.getInt32(4,true)!==entry.ix || header.getInt32(8,true)!==entry.iz ||
        header.getUint32(12,true)!==pixels) throw new Error('Invalid city tile '+entry.id);
    return {cells:bytes.slice(16,coverageStart),
      paving:coverageSize ? bytes.subarray(coverageStart,appearanceStart) : null,
      appearance:hasAppearance ? bytes.subarray(appearanceStart,meshOffset) : null,
      mesh:root.ParkMeshFormat.decode(bytes.subarray(meshOffset))};
  }

  class Elevation {
    constructor(spec,bounds,bytes) {
      const {rows,cols,step}=spec;
      if (step!==8 || cols<2 || rows<2 || cols!==(bounds.maxX-bounds.minX)/step+1 || rows!==(bounds.maxZ-bounds.minZ)/step+1 ||
          bytes.length!==cols*rows*2) throw new Error('Invalid city elevation');
      this.cols=cols;
      this.rows=rows;
      this.step=step;
      this.bounds=bounds;
      this.cm=new Int16Array(cols*rows);
      const values=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
      for (let i=0;i<this.cm.length;i++) this.cm[i]=values.getInt16(i*2,true);
    }

    height(x,z) {
      const col=(x-this.bounds.minX)/this.step,row=(z-this.bounds.minZ)/this.step;
      const i=Math.min(this.cols-2,Math.max(0,Math.floor(col))),j=Math.min(this.rows-2,Math.max(0,Math.floor(row)));
      const u=Math.min(1,Math.max(0,col-i)),v=Math.min(1,Math.max(0,row-j)),k=j*this.cols+i;
      const a=this.cm[k],b=this.cm[k+1],c=this.cm[k+this.cols],d=this.cm[k+this.cols+1];
      return (u+v<=1 ? a+u*(b-a)+v*(c-a) : d+(1-u)*(c-d)+(1-v)*(b-d))/100;
    }

    patch(x,z,side) {
      const i=Math.round((x-this.bounds.minX)/this.step),j=Math.round((z-this.bounds.minZ)/this.step);
      const relief=new Float32Array(side*side*3);
      const scale=this.step*100;
      let out=0;
      for (let row=j;row<j+side;row++) for (let col=i;col<i+side;col++) {
        // Use the full atlas for gradients, including the samples beyond this tile.
        const left=Math.max(0,col-1),right=Math.min(this.cols-1,col+1);
        const top=Math.max(0,row-1),bottom=Math.min(this.rows-1,row+1);
        const offset=row*this.cols;
        relief[out++]=this.cm[offset+col]/100;
        relief[out++]=(this.cm[offset+right]-this.cm[offset+left])/((right-left)*scale);
        relief[out++]=(this.cm[bottom*this.cols+col]-this.cm[top*this.cols+col])/((bottom-top)*scale);
      }
      return relief;
    }
  }

  function terrainIndices(side) {
    const indices=new Uint16Array((side-1)**2*6);
    let at=0;
    for (let z=0;z<side-1;z++) for (let x=0;x<side-1;x++) {
      const a=z*side+x,b=a+1,c=a+side,d=c+1;
      indices.set([a,c,b,b,c,d],at);
      at+=6;
    }
    return indices;
  }

  class World {
    constructor(manifest,park,heightBytes,load,release) {
      const {version,size,pixels,origin,limits,start,tiles} = manifest;
      if (version!==2 || size!==512 || ![512,1024].includes(pixels) ||
          origin?.length!==2 || !origin.every(Number.isFinite) ||
          limits?.length!==4 || !limits.every(Number.isInteger) || !Array.isArray(tiles) ||
          start?.length!==3 || !start.every(Number.isFinite)) throw new Error('Invalid city manifest');
      this.size=size;
      this.pixels=pixels;
      this.radius=270;
      this.origin=origin;
      this.start=start;
      this.park={minX:park.x0,minZ:park.z0,maxX:park.x0+park.w*park.mpp,maxZ:park.z0+park.h*park.mpp};
      const cut=manifest.parkCut;
      if (cut !== undefined && (!Array.isArray(cut) || cut.length!==2 || !cut.every(Number.isFinite) ||
          !inside(this.park,...cut) || cut[0]===park.x0 || cut[1]===park.z0)) throw new Error('Invalid city park cut');
      this.parkCut=cut ? [park.x0,park.z0,...cut] : null;
      const [left,top,right,bottom]=limits;
      this.bounds={minX:origin[0]+left*size,minZ:origin[1]+top*size,
        maxX:origin[0]+right*size,maxZ:origin[1]+bottom*size};
      const facadeCut=manifest.parkFacadeCut;
      const facadeCuts=manifest.parkFacadeCuts ?? (facadeCut === undefined ? [] : [facadeCut]);
      const validFacadeCut=rect=>this.parkCut && Array.isArray(rect) && rect.length===4 && rect.every(Number.isFinite) &&
        rect[0]>=this.bounds.minX && rect[1]>=this.bounds.minZ && rect[2]<=cut[0] && rect[0]<rect[2] &&
        rect[3]===this.park.minZ && rect[1]<rect[3];
      if (!Array.isArray(facadeCuts) || facadeCuts.length>2 || !facadeCuts.every(validFacadeCut) ||
          facadeCut!==undefined && !validFacadeCut(facadeCut)) throw new Error('Invalid city park facade cut');
      this.parkFacadeCut=facadeCut ?? null;
      this.parkFacadeCuts=facadeCuts;
      this.starts=new Map([['city',start]]);
      for (const [id,at] of Object.entries(manifest.starts||{})) {
        if (!/^city-[a-z-]+$/.test(id) || !Array.isArray(at) || at.length!==3 ||
            !at.every(Number.isFinite) || !this.contains(at[0],at[1],WALK_MARGIN)) {
          throw new Error('Invalid city start');
        }
        this.starts.set(id,at);
      }
      this.streets=manifest.streets ?? [];
      if (!Array.isArray(this.streets) || this.streets.length>this.starts.size-1 ||
          this.streets.some(street=>!street || street.id==='city' || !this.starts.has(street.id) ||
            typeof street.name!=='string' || typeof street.crossStreet!=='string')) {
        throw new Error('Invalid city street signs');
      }
      const placards=manifest.placards ?? [];
      if (!Array.isArray(placards) || placards.length>360 ||
          placards.some(sign=>!sign || typeof sign.name!=='string' || typeof sign.crossStreet!=='string')) {
        throw new Error('Invalid city placards');
      }
      this.placards=[...this.streets,...placards];
      const beetle=manifest.beetle;
      this.beetle=beetle && Array.isArray(beetle.home) && beetle.home.length===3 &&
        beetle.home.every(Number.isFinite) && this.contains(...beetle.home.slice(0,2),3) &&
        /^beetle-body-[a-f0-9]{12}\.bin\.gz$/.test(beetle.body?.src || '') &&
        /^beetle-wheel-[a-f0-9]{12}\.bin\.gz$/.test(beetle.wheel?.src || '') ? beetle : null;
      this.elevation=new Elevation(manifest.elevation,this.bounds,heightBytes);
      this.terrainSide=size/this.elevation.step+1;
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

    replacesPark(x,z) {
      const cut=this.parkCut;
      return !!cut && x>=cut[0] && z>=cut[1] && x<cut[2] && z<cut[3];
    }

    isPark(x,z,radius=0) {
      return inside(this.park,x,z,radius) && !this.replacesPark(x-radius,z-radius);
    }
    contains(x,z,radius=0) { return inside(this.bounds,x,z,radius); }
    startFor(id) { return this.starts.get(id); }

    required(x,z,radius) {
      return this.nearby(x,z,radius).filter(tile => {
        const left=Math.max(x-radius,tile.x), top=Math.max(z-radius,tile.z);
        const right=Math.min(x+radius,tile.x+this.size), bottom=Math.min(z+radius,tile.z+this.size);
        return left<this.park.minX || right>=this.park.maxX || top<this.park.minZ || bottom>=this.park.maxZ ||
          this.replacesPark(left,top);
      });
    }

    readyAt(x,z,radius) {
      return this.isPark(x,z,radius) || this.contains(x,z,radius) &&
        this.required(x,z,radius).every(tile=>this.stream.resident.has(tile.id));
    }

    readyFacadeCuts() {
      return this.parkFacadeCuts.map(rect=>{
        const [left,top,right,bottom]=rect;
        const radius=Math.max(right-left,bottom-top)/2;
        return this.readyAt((left+right)/2,(top+bottom)/2,radius) ? rect : null;
      });
    }

    needsCheckpoint(pose) {
      return pose && [pose.x,pose.z].every(Number.isFinite) && this.contains(pose.x,pose.z) &&
        !this.isPark(pose.x,pose.z,CHECKPOINT_MARGIN) &&
        this.required(pose.x,pose.z,CHECKPOINT_MARGIN).some(tile=>!this.stream.resident.has(tile.id));
    }

    async prepare(pose,isCurrent,checkRevision) {
      const target={x:pose.x,z:pose.z}, required=this.required(target.x,target.z,CHECKPOINT_MARGIN);
      for (const entry of required) this.stream.failed.delete(entry.id);
      this.preparing=target;
      const deadline=performance.now()+8000;
      try {
        while (isCurrent()) {
          this.stream.update(target.x,target.z,this.radius);
          if (required.every(entry=>this.stream.resident.has(entry.id))) {
            await checkRevision?.();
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
        failures:this.stream.failed.size,loaded:this.stream.loaded,evicted:this.stream.evicted,bytes,
        elevationBytes:this.elevation.cm.byteLength};
    }
  }

  function signAtlas(streets, maxHeight) {
    const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d');
    const cap=Math.min(8192, Math.max(1024, maxHeight || 4096));
    const rowHeight=Math.min(120,Math.floor(cap/Math.max(1,streets.length)));
    const colors={stop:'#275067',square:'#364a3c',facade:'#cecdbc',theatre:'#233342',
      cafe:'#424b3d',bakery:'#8e5662',pharmacy:'#286b4d',food:'#874731',shop:'#33465c',
      institution:'#9c8b65',mall:'#2a617a',address:'#28506b',entrance:'#25485a',clinic:'#346d77',pawn:'#8e3039',bank:'#304d76',
      arena:'#c4ccd0',agrokompleks:'#497736',grocery:'#336458',childcare:'#2d768a',pickup:'#225aab',
      liquor:'#282322','club-window':'#182c49',aquamarine:'#e5e3d8',flowers:'#e5ded2',beauty:'#e9dadf',
      cosmetics:'#a91e4f',culinary:'#242c3a',dental:'#414a52','pharmacy-front':'#2c3d49',
      'clinic-front':'#454e56',magnit:'#a52b63','corner-grocery':'#3e4b31',lexica:'#28313c','water-kiosk':'#296894',
      cinema:'#1d2c3f',restaurant:'#4a2824',university:'#1c395e',junction:'#1d4b6e',station:'#23354c',
      sber:'#1e823e','magnit-red':'#b8222a',ozon:'#1858c6',beeline:'#222220',coffee:'#2d2521',
      'bakery-warm':'#8c482a','pharmacy-green':'#1f7a4e',optics:'#23486a',jewelry:'#94242e',
      florist:'#9c3654',fastfood:'#b04422',tech:'#283444',tabris:'#1f5c44',dodo:'#d45e1a',vtb:'#164498'};
    const inks={facade:'#514c3e',arena:'#234a74',grocery:'#f2ce49',childcare:'#f6d63d',
      aquamarine:'#176b83',flowers:'#913849',beauty:'#96264e',culinary:'#efc646','corner-grocery':'#efc646',
      beeline:'#f5c72c',jewelry:'#f4d26a'};
    const plain=new Set(['facade','wildberries','liquor','club-window','aquamarine','flowers','beauty',
      'cosmetics','culinary','dental','pharmacy-front','clinic-front','magnit','corner-grocery','lexica','water-kiosk']);
    canvas.width=512;
    canvas.height=rowHeight*streets.length;
    const wildberries=ctx.createLinearGradient(0,0,512,0);
    wildberries.addColorStop(0,'#a03487');
    wildberries.addColorStop(1,'#624ca0');
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    streets.forEach(({name,crossStreet,kind,ink},i)=>{
      const top=rowHeight*i;
      ctx.save();
      ctx.translate(0,top);
      ctx.scale(1,rowHeight/120);
      ctx.fillStyle=kind==='wildberries'?wildberries:(colors[kind]||'#174363');
      ctx.fillRect(0,0,canvas.width,120);
      if(!plain.has(kind)){
        ctx.strokeStyle='#e2e8de';
        ctx.lineWidth=3;
        ctx.strokeRect(7,7,498,106);
      }
      ctx.fillStyle=ink || inks[kind] || '#f8f6e8';
      ctx.translate(kind==='pharmacy-front'?291:256,0);
      const badge=(kind==='pickup' || kind==='wildberries') && name.length<=2;
      const aspect=badge?3.2:kind==='facade'?.14:kind==='theatre'?.26:kind==='address'?1.45:kind==='entrance'?1.9:1;
      ctx.scale(aspect,1);
      ctx.font=kind==='address'?'800 62px system-ui, sans-serif':kind==='facade'?
        '700 65px system-ui, sans-serif':'700 53px system-ui, sans-serif';
      if(kind==='liquor') ctx.font='600 71px Georgia, serif';
      if(kind==='aquamarine') ctx.font='800 79px system-ui, sans-serif';
      if(kind==='flowers' || kind==='beauty') ctx.font='800 70px system-ui, sans-serif';
      if(kind==='cosmetics') ctx.font='italic 700 79px Georgia, serif';
      if(kind==='culinary' || kind==='dental') ctx.font='750 66px system-ui, sans-serif';
      if(kind==='lexica') ctx.font='800 79px system-ui, sans-serif';
      const stacked=kind==='magnit' || kind==='clinic-front' || kind==='water-kiosk';
      if(stacked) ctx.font='800 52px system-ui, sans-serif';
      if(badge) ctx.font='800 82px system-ui, sans-serif';
      ctx.fillText(name,0,crossStreet?43:61,(kind==='pharmacy-front'?406:474)/aspect);
      ctx.font=stacked?'800 44px system-ui, sans-serif':'600 25px system-ui, sans-serif';
      ctx.fillText(crossStreet,0,88,474/aspect);
      ctx.restore();
    });
    return canvas;
  }

  const groundVS=`#version 300 es
    layout(location=0) in vec3 aRelief;
    uniform mat4 uView,uProj;
    uniform vec3 uTile;
    uniform float uLakeLevel;
    uniform int uWater,uGrid;
    out vec2 vUV,vSlope;
    out vec3 vWorld;
    out float vDepth;
    void main() {
      bool water=uWater==1;
      vUV=water ? vec2(float(gl_VertexID&1),float(gl_VertexID>>1)) :
        vec2(gl_VertexID%uGrid,gl_VertexID/uGrid)/float(uGrid-1);
      vec2 xz=uTile.xy+vUV*uTile.z;
      vWorld=vec3(xz.x,water?uLakeLevel:aRelief.x,xz.y);
      vSlope=water ? vec2(0.) : aRelief.yz;
      vec4 view=uView*vec4(vWorld,1.);
      vDepth=-view.z;
      gl_Position=uProj*view;
    }`;

  const appearanceGLSL=`
    vec3 streetAppearance(sampler2D field,vec2 uv) {
      vec2 side=vec2(textureSize(field,0));
      return texture(field,(uv*max(side-2.,vec2(0.))+1.)/side).rgb;
    }
    vec3 streetShade(float shade) {
      // The baked cast belongs to the high daylight sun.
      float weight=shade*uNatural*uDay*smoothstep(.55,.81,uSunDirection.y);
      return mix(vec3(1.),vec3(.57,.64,.76),weight);
    }`;

  const parkCutGLSL=`
    uniform vec4 uParkCut;
    bool insideRect(vec2 p,vec4 rect) {
      return all(greaterThanEqual(p,rect.xy)) && all(lessThan(p,rect.zw));
    }`;

  function groundFS(color,atmosphere) {
    return `#version 300 es
      precision highp float;
      precision highp int;
      in vec2 vUV,vSlope;
      in vec3 vWorld;
      in float vDepth;
      uniform vec4 uParkRect;
      uniform vec4 uBeetleShadow;
      uniform vec3 uEye;
      uniform sampler2D uSurface,uGrain,uPaving,uEarth,uCityAppearance,uCityMirror;
      uniform vec2 uScenePixel;
      uniform float uMirrorStrength;
      uniform bool uHasPaving;
      uniform int uWater;
      uniform float uFogNear,uFogFar,uTime,uLight;
    `+color+atmosphere+appearanceGLSL+parkCutGLSL+`
      out vec4 o;
      vec3 evalWetSpecular(vec3 pos, vec3 n, vec3 viewDir, float gloss) {
        vec3 acc = vec3(0.);
        for (int i = 0; i < 8; i++) {
          if (i >= uPointLightCount) break;
          vec4 lp = uPointLights[i];
          vec3 delta = lp.xyz - pos;
          float dist2 = dot(delta, delta);
          float r = lp.w * 1.45;
          if (dist2 >= r * r) continue;
          float dist = sqrt(dist2);
          vec3 ldir = delta / max(dist, .001);
          vec3 h = normalize(ldir + viewDir);
          float fade = 1. - smoothstep(r * .18, r, dist);
          float spec = pow(max(0., dot(n, h)), mix(28., 96., gloss));
          acc += uPointColors[i].rgb * (uPointColors[i].a * fade * fade * spec * (1.2 + gloss * 2.2));
        }
        return acc;
      }
      vec3 landColor(int cell, vec2 p,vec4 grad) {
        if(cell==2){
          vec2 scale=vec2(1./.38,1./.24);
          vec2 tile=p*scale;
          tile.x+=.5*mod(floor(tile.y),2.);
          vec2 seams=min(fract(tile),1.-fract(tile));
          vec2 aa=(abs(grad.xy)+abs(grad.zw))*scale;
          float clear=1.-smoothstep(.18,.85,max(aa.x,aa.y));
          vec2 joint=1.-smoothstep(vec2(.012),vec2(.036)+aa*.32,seams);
          float variation=skyNoise(floor(tile));
          vec3 stone=mix(vec3(.47,.456,.433),vec3(.61,.55,.473),variation);
          float grain=textureGrad(uGrain,p*1.12,grad.xy*1.12,grad.zw*1.12).r;
          stone=mix(vec3(.54,.509,.459),stone,clear)*(.95+.11*grain);
          return stone*(1.-max(joint.x,joint.y)*.19*clear);
        }
        if(cell==3||cell==9){
          float grain=textureGrad(uGrain,p*.74,grad.xy*.74,grad.zw*.74).r;
          float wear=.65*skyNoise(p*.38)+.35*skyNoise(p*.83);
          return vec3(.348,.349,.341)*(.87+grain*.20+wear*.13);
        }
        if(cell==5)return vec3(.40,.35,.29);
        if(cell==6)return vec3(.51,.44,.33);
        if(cell==4)return vec3(.36,.34,.23);
        float field=.65*skyNoise(p*.24)+.35*skyNoise(p*.69);
        vec3 turf=mix(vec3(.28,.39,.18),vec3(.44,.49,.25),field);
        float exposed=smoothstep(.12,.38,length(vSlope))*(.28+.32*field);
        turf=mix(turf,vec3(.46,.395,.27),exposed);
        if(uNatural<.5)return turf;
        mat2 earthBasis=mat2(.93,.37,-.37,.93)/2.35;
        vec2 earth=textureGrad(uEarth,earthBasis*p,earthBasis*grad.xy,earthBasis*grad.zw).rg;
        return mix(turf*(.71+.56*earth.x),vec3(.45,.36,.19),earth.y*(cell==8?.66:.18));
      }
      int at(ivec2 cell,ivec2 extent) {
        return int(texelFetch(uSurface,clamp(cell,ivec2(0),extent-1),0).r*255.+.5);
      }
      vec3 blendedLand(vec2 p,int cell,vec4 grad) {
        if (vDepth>52.) return landColor(cell,p,grad);
        ivec2 extent=textureSize(uSurface,0);
        vec2 grid=vUV*vec2(extent)-.5;
        ivec2 i=ivec2(floor(grid));
        vec2 f=smoothstep(.04,.96,fract(grid));
        return mix(mix(landColor(at(i,extent),p,grad),landColor(at(i+ivec2(1,0),extent),p,grad),f.x),
          mix(landColor(at(i+ivec2(0,1),extent),p,grad),landColor(at(i+1,extent),p,grad),f.x),f.y);
      }
      vec3 pavedLand(vec2 p,int cell,vec4 grad,vec2 appearance) {
        vec2 extent=vec2(textureSize(uSurface,0));
        vec2 coverage=texture(uPaving,(vUV*extent+1.)/(extent+2.)).rg;
        vec2 weight=smoothstep(vec2(.32),vec2(.68),coverage);
        float paved=clamp(weight.x+weight.y,0.,1.);
        vec3 base=landColor(cell==2||cell==3?1:cell,p,grad);
        if(paved<.003)return base;
        vec3 stone=landColor(2,p,grad), asphalt=landColor(3,p,grad);
        vec2 finish=smoothstep(vec2(.12),vec2(.65),appearance);
        float smoothWeight=finish.x+finish.y;
        if(smoothWeight>.002){
          vec2 slab=p*.63, seam=min(fract(slab),1.-fract(slab));
          float clear=1.-smoothstep(.1,.45,.63*(length(grad.xy)+length(grad.zw)));
          float joint=1.-smoothstep(.012,.036,min(seam.x,seam.y));
          vec3 concrete=vec3(.55,.53,.483)*(.91+.15*skyNoise(floor(slab))-.13*joint*clear);
          vec3 sealed=(asphalt*1.14*finish.x+concrete*finish.y)/smoothWeight;
          stone=mix(stone,sealed,min(1.,smoothWeight));
        }
        vec3 surface=(stone*weight.x+asphalt*weight.y)/(weight.x+weight.y);
        float curb=smoothstep(.24,.45,min(coverage.x,coverage.y));
        surface=mix(surface,vec3(.58,.56,.51),.83*curb);
        return mix(base,surface,paved);
      }
      void main() {
        vec2 vXZ=vWorld.xz;
        vec4 grad=vec4(dFdx(vXZ),dFdy(vXZ));
        if (insideRect(vXZ,uParkRect) && !insideRect(vXZ,uParkCut)) discard;
        int cell=int(texture(uSurface,vUV).r*255.+.5);
        bool water=cell==4;
        if (water!=(uWater==1)) discard;
        vec3 c;
        if(water){
          float ripple=sin(vXZ.x*1.7+vXZ.y*1.1+uTime*2.);
          c=mix(vec3(.15,.31,.32),vec3(.27,.40,.44),.5+.2*ripple+.28*skyNoise(vXZ*.82));
        }else{
          vec3 appearance=streetAppearance(uCityAppearance,vUV);
          c=uHasPaving?pavedLand(vXZ,cell,grad,appearance.rg):blendedLand(vXZ,cell,grad);
          vec3 n=normalize(vec3(-vSlope.x,1.,-vSlope.y));
          c*=(.86+.15*max(0.,dot(n,uSunDirection)))*(.91+.14*skyNoise(vXZ*.21));
          c*=streetShade(appearance.b);
          vec2 offset=vXZ-uBeetleShadow.xy;
          if(uBeetleShadow.w>0. && dot(offset,offset)<6.){
            vec2 side=vec2(cos(uBeetleShadow.z),sin(uBeetleShadow.z));
            vec2 under=vec2(dot(offset,side)/.76,dot(offset,vec2(-side.y,side.x))/1.88);
            c*=1.-.35*(1.-smoothstep(.56,1.13,dot(under,under)));
          }
          if(textureSize(uCityAppearance,0).x==1 && cell!=5 && vDepth<48.){
            float contact=0.;
            for(int i=0;i<4;i++){
              float angle=float(i)*1.5708;
              vec2 direction=vec2(cos(angle),sin(angle))*.0025;
              contact+=step(.5,1.-abs(texture(uSurface,vUV+direction).r*255.-5.));
            }
            c*=1.-contact*.10*(1.-smoothstep(27.,48.,vDepth));
          }
          float pavedMask=0., roadMask=0.;
          if(uHasPaving){
            vec2 extent=vec2(textureSize(uSurface,0));
            vec2 cov=texture(uPaving,(vUV*extent+1.)/(extent+2.)).rg;
            vec2 w=smoothstep(vec2(.32),vec2(.68),cov);
            pavedMask=clamp(w.x+w.y,0.,1.);
            roadMask=w.y;
          }else{
            pavedMask=(cell==2||cell==3||cell==9)?1.:0.;
            roadMask=(cell==3||cell==9)?1.:0.;
          }
          float wet=uNatural>.5?uWeather.x:0.;
          if(wet>.02){
            c*=mix(1.,mix(.82,mix(.56,.38,roadMask),pavedMask),wet);
          }
          vec3 litC=c*eveningTint()*uLight;
          vec3 worldPos=vec3(vXZ.x,vWorld.y+.06,vXZ.y);
          if(uNatural>.5&&(uPointLightCount>0||uFlashDir.w>.001)){
            litC+=c*evalDynamicLights(worldPos,n);
          }
          if(wet>.02&&pavedMask>.05&&vDepth<145.){
            vec3 viewDir=normalize(uEye-vWorld);
            float distFade=1.-smoothstep(75.,145.,vDepth);
            float macroPuddle=smoothstep(.24,.66,skyNoise(vXZ*.14+vec2(2.3,1.1))*.65+skyNoise(vXZ*.41)*.35);
            float gloss=mix(.36,.92,macroPuddle)*mix(.72,1.,roadMask)*wet*pavedMask*distFade;
            vec2 rc=floor(vXZ*1.7), rf=fract(vXZ*1.7)-.5;
            float rt=fract(uTime*1.6+skyHash(rc)*6.1);
            float ring=(1.-smoothstep(.02,.06,abs(length(rf)-rt*.40)))*(1.-rt)*(1.-smoothstep(22.,55.,vDepth));
            vec2 micro=vec2(skyNoise(vXZ*2.3)-.5,skyNoise(vXZ*2.3+vec2(7.1,3.4))-.5)*.032*(1.-macroPuddle*.6);
            vec3 pn=normalize(vec3(n.x+micro.x+rf.x*ring*.14,n.y,n.z+micro.y+rf.y*ring*.14));
            vec3 skyRefl=mix(nightSky(reflect(-viewDir,pn),uTime),daylightSky(reflect(-viewDir,pn),uTime),uDay);
            vec3 refl=skyRefl;
            if(uMirrorStrength>.01){
              vec2 mUV=gl_FragCoord.xy*uScenePixel+pn.xz*vec2(.045,.075);
              vec2 blur=uScenePixel*(2.2+(1.-macroPuddle)*4.2);
              vec4 m0=texture(uCityMirror,clamp(mUV,vec2(.002),vec2(.998)));
              vec4 m1=texture(uCityMirror,clamp(mUV+vec2(blur.x,0.),vec2(.002),vec2(.998)));
              vec4 m2=texture(uCityMirror,clamp(mUV-vec2(blur.x,0.),vec2(.002),vec2(.998)));
              vec4 m3=texture(uCityMirror,clamp(mUV+vec2(0.,blur.y),vec2(.002),vec2(.998)));
              vec4 m4=texture(uCityMirror,clamp(mUV-vec2(0.,blur.y),vec2(.002),vec2(.998)));
              vec4 mirror=(m0*.36+(m1+m2+m3+m4)*.16);
              refl=mix(skyRefl,mirror.rgb,clamp(mirror.a*uMirrorStrength,0.,1.));
            }
            float fresnel=.18+.78*pow(1.-max(0.,dot(pn,viewDir)),3.5);
            litC=mix(litC,refl,clamp(gloss*fresnel*.92,0.,.88));
            if(uPointLightCount>0){
              litC+=evalWetSpecular(worldPos,pn,viewDir,gloss)*gloss;
            }
          }
          vec3 viewRay=normalize(vWorld-uEye);
          float fog=uNatural>.5?aerialFogFactor(vDepth,uFogNear,uFogFar):smoothstep(uFogNear,uFogFar,vDepth);
          vec3 fogCol=aerialFogColor(viewRay,uDay,uBg);
          o=vec4(colorizeFog(litC,fog,fogCol),1.);
          return;
        }
        o=vec4(colorize(c*eveningTint()*uLight,smoothstep(uFogNear,uFogFar,vDepth)),1.);
      }`;
  }

  const facadeGLSL=`
    float cityBox(vec2 p,vec2 size,vec2 aa) {
      vec2 inside=1.-smoothstep(size-aa,size+aa,abs(p));
      return inside.x*inside.y;
    }
    vec3 cityFacade(vec3 wall,vec2 uv,float material,float detail,bool plain) {
      vec2 cell=fract(uv), bay=floor(uv);
      vec2 aa=clamp(fwidth(uv),vec2(.007),vec2(.15));
      float close=1.-smoothstep(.11,.38,length(fwidth(uv)));
      float faceNoise=skyNoise(bay*1.83+floor(wall.rg*255.));
      if(material==64.||material==66.){
        vec2 brick=uv*vec2(13.,35.);
        brick.x+=.5*mod(floor(brick.y),2.);
        vec2 edge=min(fract(brick),1.-fract(brick));
        float wedge=(1.-smoothstep(.02,.12,min(edge.x,edge.y)))*(1.-smoothstep(.18,.75,length(fwidth(brick))));
        wall*=.96+.11*skyNoise(floor(brick))-.145*wedge;
      }
      if(material==65.){
        float slab=(1.-smoothstep(.021,.052,min(cell.y,1.-cell.y)))*close;
        float column=step(.66,mod(bay.x,3.)*.45);
        wall=mix(wall,wall*vec3(.83,.88,.90),column*.59+slab*.41);
      }
      if(material==80.){
        float worn=skyNoise(uv*vec2(6.7,2.1));
        wall*=.94+.10*worn-.09*(1.-smoothstep(.22,.40,uv.y))*worn;
      }
      wall*=.94+.11*faceNoise;
      float foundation=smoothstep(.18,.26,uv.y);
      wall=mix(wall*vec3(.56,.59,.56),wall,foundation);
      if(plain)return wall;
      if(material==68.){
        float gate=cityBox(cell-vec2(.5,.36),vec2(.38,.37),aa)*(1.-step(1.,uv.y));
        float lines=(.96+.07*sin(uv.y*141.))*close+1.-close;
        return mix(wall,vec3(.30,.34,.31)*lines,gate*detail);
      }
      bool shop=material==67.&&uv.y<1.;
      bool loggia=(material==64.||material==65.)&&mod(bay.x,3.)>=2.;
      vec2 size=shop?vec2(.414,.394):loggia?vec2(.342,.345):vec2(.282,.269);
      vec2 local=cell-vec2(.5,shop?.49:.57);
      float opening=cityBox(local,size+vec2(.024,.022),aa);
      float trim=cityBox(local,size,aa), glass=cityBox(local,size-vec2(.037,.035),aa);
      float glazing=clamp(.17+cell.y*.66+.15*faceNoise,0.,1.);
      vec3 reflection=mix(vec3(.16,.196,.207),vec3(.43,.58,.62),glazing);
      float blinds=step(.67,faceNoise)*smoothstep(.57,.74,cell.y)*.35;
      reflection=mix(reflection,vec3(.74,.67,.55),blinds);
      float mullion=shop ? abs(fract((cell.x-.5)*3.+.5)-.5)/3. : abs(cell.x-.5);
      mullion=(1.-smoothstep(.012,.024+aa.x,mullion))*close;
      float sill=(1.-smoothstep(.018,.04+aa.y,abs(local.y+size.y-.035)))*close;
      if(shop){
        float transom=(1.-smoothstep(.016,.03+aa.y,abs(cell.y-.69)))*close;
        sill=max(sill,transom);
        reflection=mix(reflection,vec3(.31,.28,.21),(.13+.34*faceNoise)*(1.-smoothstep(.38,.60,cell.y)));
      }
      vec3 frameColor=mix(vec3(.55,.53,.47),vec3(.83,.82,.76),faceNoise);
      vec3 panel=mix(wall,wall*.58,opening);
      panel=mix(panel,frameColor,trim);
      panel=mix(panel,mix(reflection,frameColor,max(mullion,sill)),glass);
      if(!shop){
        float ledge=cityBox(local+vec2(0.,size.y+.029),vec2(size.x+.046,.016),aa);
        float under=cityBox(local+vec2(0.,size.y+.060),vec2(size.x+.035,.020),aa);
        panel=mix(panel,panel*.73,under);
        panel=mix(panel,frameColor*.92,ledge);
      }
      return mix(wall,panel,detail*close*smoothstep(-.05,.14,uv.y));
    }
    vec3 cityFacadeEmission(vec3 wall,vec2 uv,float material,float detail,bool plain,float progress) {
      if(plain||progress<=.32||material==68.||detail<=.002)return vec3(0.);
      vec2 cell=fract(uv), bay=floor(uv);
      vec2 aa=clamp(fwidth(uv),vec2(.007),vec2(.18));
      bool shop=material==67.&&uv.y<1.;
      bool loggia=(material==64.||material==65.)&&mod(bay.x,3.)>=2.;
      vec2 size=shop?vec2(.414,.394):loggia?vec2(.342,.345):vec2(.282,.269);
      vec2 local=cell-vec2(.5,shop?.49:.57);
      float glass=cityBox(local,size-vec2(.037,.035),aa);
      if(glass<=.001)return vec3(0.);
      float seed=skyNoise(bay*3.17+floor(wall.rg*255.)*1.31);
      float lit=step(shop?.16:.42,seed);
      if(lit<.5)return vec3(0.);
      float start=.34+.36*fract(seed*17.3);
      float on=smoothstep(start,start+.09,progress);
      float warmMix=fract(seed*31.7);
      vec3 glow=shop
        ? mix(vec3(1.48,1.06,.60),vec3(1.26,1.08,.82),warmMix)
        : warmMix>.86
          ? vec3(.62,.80,1.06)
          : mix(vec3(1.36,.82,.34),vec3(1.18,.94,.58),warmMix/.86);
      float interior=.66+.34*smoothstep(.15,.85,cell.y);
      return glow*glass*interior*on*detail*smoothstep(-.05,.14,uv.y);
    }`;

  const api={World,Elevation,terrainIndices,decode,groundVS,groundFS,appearanceGLSL,parkCutGLSL,facadeGLSL,signAtlas};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkCity=api;
})(typeof window!=='undefined'?window:globalThis);
