const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),catalogPath=path.join(root,'assets/polyfork/catalog.json'),outputPath=path.join(root,'park-polyfork-models.js');
function loadCatalog(){return JSON.parse(fs.readFileSync(catalogPath,'utf8'));}
function readGlb(bytes){
 if(bytes.length<20||bytes.toString('ascii',0,4)!=='glTF'||bytes.readUInt32LE(4)!==2||bytes.readUInt32LE(8)!==bytes.length)throw new Error('Invalid GLB 2.0 file');
 let offset=12,json,bin;
 while(offset<bytes.length){
  const length=bytes.readUInt32LE(offset),type=bytes.readUInt32LE(offset+4),start=offset+8;
  if(start+length>bytes.length)throw new Error('Truncated GLB chunk');
  if(type===0x4e4f534a)json=JSON.parse(bytes.toString('utf8',start,start+length));
  else if(type===0x004e4942)bin=bytes.subarray(start,start+length);
  offset=start+length;
 }
 if(!json||!bin)throw new Error('GLB needs JSON and BIN chunks');
 return {json,bin};
}
function multiply(a,b){
 const out=new Array(16).fill(0);
 for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)out[c*4+r]+=a[k*4+r]*b[c*4+k];
 return out;
}
function localMatrix(node){
 if(node.matrix)return node.matrix;
 const [x,y,z,w]=node.rotation||[0,0,0,1],t=node.translation||[0,0,0],s=node.scale||[1,1,1];
 return [(1-2*(y*y+z*z))*s[0],2*(x*y+z*w)*s[0],2*(x*z-y*w)*s[0],0,
  2*(x*y-z*w)*s[1],(1-2*(x*x+z*z))*s[1],2*(y*z+x*w)*s[1],0,
  2*(x*z+y*w)*s[2],2*(y*z-x*w)*s[2],(1-2*(x*x+y*y))*s[2],0,...t,1];
}
function transform(m,v,w){return [m[0]*v[0]+m[4]*v[1]+m[8]*v[2]+m[12]*w,m[1]*v[0]+m[5]*v[1]+m[9]*v[2]+m[13]*w,m[2]*v[0]+m[6]*v[1]+m[10]*v[2]+m[14]*w];}
function normalTransform(m){
 const a=m[0],b=m[4],c=m[8],d=m[1],e=m[5],f=m[9],g=m[2],h=m[6],i=m[10];
 const determinant=a*(e*i-f*h)-b*(d*i-f*g)+c*(d*h-e*g);
 if(Math.abs(determinant)<1e-12)throw new Error('Singular node transform');
 const inverse=[e*i-f*h,c*h-b*i,b*f-c*e,f*g-d*i,a*i-c*g,c*d-a*f,d*h-e*g,b*g-a*h,a*e-b*d].map(v=>v/determinant);
 return {determinant,apply:n=>{
  const x=inverse[0]*n[0]+inverse[3]*n[1]+inverse[6]*n[2],y=inverse[1]*n[0]+inverse[4]*n[1]+inverse[7]*n[2],z=inverse[2]*n[0]+inverse[5]*n[1]+inverse[8]*n[2],length=Math.hypot(x,y,z);
  if(length<1e-12)throw new Error('Degenerate normal');
  return [x/length,y/length,z/length];
 }};
}
const componentInfo={5121:[1,'readUInt8'],5123:[2,'readUInt16LE'],5125:[4,'readUInt32LE'],5126:[4,'readFloatLE']},typeSize={SCALAR:1,VEC2:2,VEC3:3,VEC4:4};
function accessor(gltf,bin,index,role){
 const a=gltf.accessors[index];
 if(!a||a.sparse||a.bufferView===undefined)throw new Error('Unsupported sparse accessor');
 const [bytes,method]=componentInfo[a.componentType]||[],components=typeSize[a.type];
 if(!bytes||!components)throw new Error('Unsupported accessor '+a.componentType+' '+a.type);
 if(role!=='index'&&role!=='color'&&a.componentType!==5126)throw new Error(role+' must use float accessors');
 const view=gltf.bufferViews[a.bufferView],start=(view.byteOffset||0)+(a.byteOffset||0),stride=view.byteStride||bytes*components,max=a.normalized?(a.componentType===5121?255:65535):1;
 if(start+(a.count-1)*stride+components*bytes>bin.length)throw new Error('Accessor exceeds BIN chunk');
 return Array.from({length:a.count},(_,i)=>{
  const values=[];
  for(let c=0;c<components;c++)values.push(bin[method](start+i*stride+c*bytes)/max);
  return values;
 });
}
function convertGlb(bytes){
 const {json:gltf,bin}=readGlb(bytes);
 if(gltf.textures?.length||gltf.skins?.length)throw new Error('Only untextured static GLB models are supported');
 const data=[],identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],bounds=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
 let sourceTriangles=0;
 function visit(index,parent){
  const node=gltf.nodes[index],world=multiply(parent,localMatrix(node)),normals=normalTransform(world);
  if(node.skin!==undefined)throw new Error('Skinned nodes are not supported');
  if(node.mesh!==undefined)for(const primitive of gltf.meshes[node.mesh].primitives){
   if((primitive.mode??4)!==4)throw new Error('Only triangle primitives are supported');
   if(primitive.attributes.JOINTS_0!==undefined||primitive.attributes.WEIGHTS_0!==undefined)throw new Error('Skinned primitives are not supported');
   const positions=accessor(gltf,bin,primitive.attributes.POSITION,'position'),normal=accessor(gltf,bin,primitive.attributes.NORMAL,'normal'),colors=accessor(gltf,bin,primitive.attributes.COLOR_0,'color');
   const indices=primitive.indices===undefined?positions.map((_,i)=>[i]):accessor(gltf,bin,primitive.indices,'index');
   if(indices.length%3)throw new Error('Incomplete triangle');
   sourceTriangles+=indices.length/3;
   for(let i=0;i<indices.length;i+=3){
    const order=normals.determinant<0?[0,2,1]:[0,1,2];
    for(const corner of order){
     const vertex=indices[i+corner][0],p=transform(world,positions[vertex],1),n=normals.apply(normal[vertex]),color=colors[vertex];
     if(color.length===4&&color[3]<1)throw new Error('Transparent vertex colors are not supported');
     for(let axis=0;axis<3;axis++){bounds[axis]=Math.min(bounds[axis],p[axis]);bounds[axis+3]=Math.max(bounds[axis+3],p[axis]);}
     data.push(...p,...n,color[0],color[1],color[2],0);
    }
   }
  }
  for(const child of node.children||[])visit(child,world);
 }
 const roots=gltf.scenes?.[gltf.scene||0]?.nodes;
 if(!roots)throw new Error('GLB has no scene');
 for(const index of roots)visit(index,identity);
 if(!data.length)throw new Error('GLB has no convertible geometry');
 return {data:new Float32Array(data),n:data.length/10,triangles:sourceTriangles,bounds};
}
function renderModels(catalog){
 const models=catalog.models.map(asset=>{
  const converted=convertGlb(fs.readFileSync(path.join(root,asset.file)));
  if(converted.triangles!==asset.triangles)throw new Error(asset.id+' triangle count changed: '+converted.triangles+' instead of '+asset.triangles);
  return {key:asset.key,id:asset.id,title:asset.title,page:asset.page,credit:asset.credit,triangles:converted.triangles,bounds:converted.bounds,data:Array.from(converted.data)};
 });
 return '(function(root){\n\'use strict\';\nconst models='+JSON.stringify(models)+';\nif(typeof module!==\'undefined\'&&module.exports)module.exports=models;else root.ParkPolyforkModels=models;\n})(typeof window!==\'undefined\'?window:globalThis);\n';
}
function main(){
 const catalog=loadCatalog(),output=renderModels(catalog);
 if(process.argv.includes('--check')){
  if(!fs.existsSync(outputPath)||fs.readFileSync(outputPath,'utf8')!==output)throw new Error('park-polyfork-models.js is stale; run node tools/convert-polyfork.cjs');
  console.log('Polyfork models are current');
  return;
 }
 fs.writeFileSync(outputPath,output);
 for(const asset of catalog.models)console.log(asset.id+': '+asset.triangles+' triangles');
 console.log(path.relative(root,outputPath));
}
if(require.main===module)main();
module.exports={convertGlb,readGlb,renderModels,loadCatalog,outputPath};
