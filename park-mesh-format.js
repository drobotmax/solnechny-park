(function (root) {
  'use strict';
  const MAGIC=0x3148534d,BARK_MAGIC=0x3248534d,HEADER=32,STRIDE=20,BARK_STRIDE=28;
  function smooth(source) {
    const groups=new Map(),soft=new Set([7,16,17,18,20]);
    for(let i=0;i<source.n;i+=3){
      const at=i*10,material=source.data[at+9];if(!soft.has(material))continue;
      const ax=source.data[at],ay=source.data[at+1],az=source.data[at+2];
      const ux=source.data[at+10]-ax,uy=source.data[at+11]-ay,uz=source.data[at+12]-az;
      const vx=source.data[at+20]-ax,vy=source.data[at+21]-ay,vz=source.data[at+22]-az;
      const area=Math.hypot(uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx);
      for(let j=0;j<3;j++){
        const v=at+j*10,key=[source.data[v],source.data[v+1],source.data[v+2],material].join(',');
        let sum=groups.get(key);if(!sum){sum=[0,0,0];groups.set(key,sum);}
        for(let axis=0;axis<3;axis++)sum[axis]+=source.data[v+3+axis]*area;
      }
    }
    for(let i=0;i<source.n;i++){
      const at=i*10,key=[source.data[at],source.data[at+1],source.data[at+2],source.data[at+9]].join(','),sum=groups.get(key);
      if(!sum)continue;const length=Math.hypot(...sum);if(length<1e-8)continue;
      for(let axis=0;axis<3;axis++)source.data[at+3+axis]=sum[axis]/length;
    }
    return source;
  }
  function pack(source) {
    smooth(source);
    const lookup=new Map(),indices=new Uint32Array(source.n),vertices=[];
    const uv=source.uv;
    if(uv && uv.length!==source.n*2) throw new Error('Invalid mesh UV count');
    for(let i=0;i<source.n;i++) {
      const at=i*10,v=Array.from(source.data.subarray(at,at+10));
      if(uv) v.push(uv[i*2],uv[i*2+1]);
      const key=v.join(',');let index=lookup.get(key);
      if(index===undefined) {index=vertices.length;lookup.set(key,index);vertices.push(v);}
      indices[i]=index;
    }
    const extended=!!uv||vertices.some(v=>v[9]===24),stride=extended?BARK_STRIDE:STRIDE;
    const bytes=new Uint8Array(HEADER+vertices.length*stride+indices.byteLength),view=new DataView(bytes.buffer);
    view.setUint32(0,extended?BARK_MAGIC:MAGIC,true);view.setUint32(4,vertices.length,true);view.setUint32(8,indices.length,true);
    view.setUint32(12,source.forestLod?source.forestLod.trunkVertices:0,true);
    view.setFloat32(16,source.forestLod?source.forestLod.branchWidth:0,true);
    const center=source.center||[0,0,0];
    view.setFloat32(20,center[0]||0,true);view.setFloat32(24,center[2]||0,true);view.setFloat32(28,source.radius||0,true);
    let minY=Infinity;for(let i=1;i<source.data.length;i+=10)minY=Math.min(minY,source.data[i]);
    vertices.forEach((v,i)=>{
      const at=HEADER+i*stride;
      for(let axis=0;axis<3;axis++)view.setFloat32(at+axis*4,v[axis],true);
      for(let axis=0;axis<3;axis++)view.setInt8(at+12+axis,Math.max(-127,Math.min(127,Math.round(v[3+axis]*127))));
      for(let axis=0;axis<3;axis++)view.setUint8(at+15+axis,Math.max(0,Math.min(255,Math.round(v[6+axis]*255))));
      view.setUint8(at+18,v[9]||0);
      if(uv){view.setFloat32(at+20,v[10],true);view.setFloat32(at+24,v[11],true);}
      else if(v[9]===24){view.setFloat32(at+20,v[6],true);view.setFloat32(at+24,v[7],true);}
      const height=Math.max(0,Math.min(1,(v[1]-minY)/1.2));
      view.setUint8(at+19,Math.round(255*(.76+.24*height*height*(3-2*height))));
    });
    bytes.set(new Uint8Array(indices.buffer),HEADER+vertices.length*stride);
    return bytes;
  }
  function decode(bytes) {
    if(bytes.byteLength<HEADER)throw new Error('Invalid mesh header');
    if(bytes.byteOffset%4)return decode(bytes.slice());
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    const magic=view.getUint32(0,true);
    if(magic!==MAGIC&&magic!==BARK_MAGIC)throw new Error('Invalid mesh signature');
    const stride=magic===BARK_MAGIC?BARK_STRIDE:STRIDE;
    const vertexCount=view.getUint32(4,true),indexCount=view.getUint32(8,true);
    const size=HEADER+vertexCount*stride+indexCount*4;
    if(bytes.byteLength!==size)throw new Error('Invalid mesh length');
    return {
      data:new Uint8Array(bytes.buffer,bytes.byteOffset+HEADER,vertexCount*stride),
      indices:new Uint32Array(bytes.buffer,bytes.byteOffset+HEADER+vertexCount*stride,indexCount),
      vertexStride:stride,vertexCount,n:indexCount,center:[view.getFloat32(20,true),5,view.getFloat32(24,true)],radius:view.getFloat32(28,true),
      forestLod:view.getUint32(12,true)?{trunkVertices:view.getUint32(12,true),branchWidth:view.getFloat32(16,true)}:null
    };
  }
  const api={pack,decode,smooth,stride:STRIDE,barkStride:BARK_STRIDE};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkMeshFormat=api;
})(typeof window!=='undefined'?window:globalThis);
