// Continuous building skins and the low approach wall, grouped for streaming.
(function (root) {
  'use strict';

  const SIZE=64, EPSILON=1e-7;
  const DEFAULT_WALL=[214,200,176], DEFAULT_ROOF=[120,70,60];
  const turn=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  const area=points=>points.reduce((sum,a,i)=>{
    const b=points[(i+1)%points.length];
    return sum+a[0]*b[1]-b[0]*a[1];
  },0)/2;

  function boundary(points) {
    const ring=points.filter((point,i)=>{
      const previous=points[(i+points.length-1)%points.length];
      return Math.hypot(point[0]-previous[0],point[1]-previous[1])>EPSILON;
    });
    for (let i=ring.length-1;i>=0 && ring.length>3;i--) {
      const a=ring[(i+ring.length-1)%ring.length], b=ring[i], c=ring[(i+1)%ring.length];
      if (Math.abs(turn(a,b,c))<EPSILON && (b[0]-a[0])*(b[0]-c[0])+(b[1]-a[1])*(b[1]-c[1])<=EPSILON) ring.splice(i,1);
    }
    return ring;
  }

  function roofTriangles(points) {
    const ring=boundary(points), result=[];
    if (area(ring)>0) ring.reverse();
    while (ring.length>3) {
      const ear=ring.findIndex((point,i)=>{
        const a=ring[(i+ring.length-1)%ring.length], c=ring[(i+1)%ring.length];
        if (turn(a,point,c)>=-EPSILON) return false;
        return !ring.some(p=>p!==a && p!==point && p!==c &&
          turn(a,point,p)<=EPSILON && turn(point,c,p)<=EPSILON && turn(c,a,p)<=EPSILON);
      });
      if (ear<0) break;
      result.push([ring[(ear+ring.length-1)%ring.length],ring[ear],ring[(ear+1)%ring.length]]);
      ring.splice(ear,1);
    }
    if (ring.length===3 && Math.abs(area(ring))>EPSILON) result.push(ring);
    return result;
  }

  function alleyEdge(alley) {
    return alley.slice(1).map((point,i,points)=>{
      const before=points[Math.max(0,i-1)],after=points[Math.min(points.length-1,i+1)];
      const dx=after[0]-before[0],dz=after[1]-before[1],d=Math.hypot(dx,dz)||1;
      return [point[0]-dz/d*7.5,point[1]+dx/d*7.5];
    });
  }

  function entries(park, finishes, detailedIds, separateRoof) {
    const excluded=new Set(detailedIds), sectors=new Map();
    const east=park.x0+park.w*park.mpp,south=park.z0+park.h*park.mpp;
    park.buildings.forEach((building,index)=>{
      if (excluded.has(index) || building.pts.length<3) return;
      const center=building.pts.reduce(([x,z],p)=>[x+p[0]/building.pts.length,z+p[1]/building.pts.length],[0,0]);
      const ix=Math.floor(center[0]/SIZE),iz=Math.floor(center[1]/SIZE),id='facades-'+ix+'-'+iz;
      if (!sectors.has(id)) sectors.set(id,{id,kind:'facadeSector',cx:(ix+.5)*SIZE,cz:(iz+.5)*SIZE,loadRadius:0,buildings:[]});
      const sector=sectors.get(id);
      for (const [x,z] of building.pts) sector.loadRadius=Math.max(sector.loadRadius,Math.hypot(x-sector.cx,z-sector.cz));
      const [wall,roof]=finishes?.[index] || [DEFAULT_WALL,DEFAULT_ROOF];
      const street=building.h>=9 && building.pts.some(([x,z])=>x<park.x0||x>east||z<park.z0||z>south);
      sector.buildings.push({index,pts:building.pts,h:building.h,wall:wall.map(c=>c/255),roof:roof.map(c=>c/255),street,noRoof:index===separateRoof});
    });
    const list=[...sectors.values()];
    if (park.approach?.alley?.length>=3) {
      const pts=alleyEdge(park.approach.alley),middle=pts[Math.floor(pts.length/2)];
      list.push({id:'approach-wall',kind:'approachWall',cx:middle[0],cz:middle[1],pts});
    }
    return list;
  }

  function shell(g,building) {
    const p=boundary(building.pts), {h,wall,roof,noRoof,street}=building, sign=area(p)>0 ? 1 : -1;
    const skirt=Math.min(.78,h), eave=Math.max(skirt,h-.15);
    const base=wall.map(c=>c*.68), trim=wall.map(c=>Math.min(1,c*1.12)), glass=wall.map(c=>c*.43);
    for (let i=0;i<p.length;i++) {
      const a=p[i],b=p[(i+1)%p.length],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
      if (len<EPSILON) continue;
      const ux=dx/len,uz=dz/len;
      const at=(s,y,out)=>[a[0]+ux*s+uz*out*sign,y,a[1]+uz*s-ux*out*sign];
      function face(x0,x1,y0,y1,color,mat=1,out=0) {
        if (y1-y0<EPSILON) return;
        const corners=[at(x0,y0,out),at(x1,y0,out),at(x1,y1,out),at(x0,y1,out)];
        if (sign>0) corners.reverse();
        g.quad(...corners,color,mat);
      }
      face(0,len,0,skirt,base);
      face(0,len,skirt,eave,wall);
      face(0,len,eave,h,trim);
      for (let y=1.63;y<eave-.37;y+=3.2) {
        const top=Math.min(eave-.11,y+1.51);
        if (street) face(0,len,y-.43,y-.35,base,1,.022);
        for (let offset=.28;offset+.52<len-.18;offset+=2.4) {
          const end=Math.min(len-.18,offset+1.0);
          if (!street) {
            face(offset,end,y,top,glass,3,.019);
            continue;
          }
          const middle=(offset+end)*.5;
          const window=Math.floor(offset/2.4)+Math.floor(y/3.2)+building.index;
          const tint=window%5===0 ? [.33,.41,.42] : [.19,.30,.34];
          face(offset-.085,end+.085,y-.08,top+.07,base,1,.025);
          face(offset,end,y,top,trim,1,.04);
          face(offset+.075,end-.075,y+.075,top-.08,tint,3,.055);
          face(middle-.032,middle+.032,y,top,trim,1,.067);
          face(offset-.10,end+.10,y-.10,y-.025,trim,1,.097);
        }
      }
    }
    if (!noRoof) roofTriangles(p).forEach(triangle=>{
      g.tri(...triangle.map(([x,z])=>[x,h,z]),roof,4);
    });
  }

  function buildSector(g,entry) {
    entry.buildings.forEach(building=>shell(g,building));
  }

  function buildApproachWall(g,{pts}) {
    const side=[.54,.53,.47], cap=[.65,.63,.57];
    const left=[],right=[];
    for (let i=0;i<pts.length;i++) {
      const [x,z]=pts[i],a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)];
      const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz)||1;
      left.push([x-dz/len*.14,z+dx/len*.14]);
      right.push([x+dz/len*.14,z-dx/len*.14]);
    }
    const at=([x,z],y)=>[x,y,z];
    for (let i=1;i<pts.length;i++) {
      const a=left[i-1],b=left[i],c=right[i-1],d=right[i];
      g.quad(at(a,0),at(b,0),at(b,.58),at(a,.58),side,1);
      g.quad(at(d,0),at(c,0),at(c,.58),at(d,.58),side,1);
      g.quad(at(a,.58),at(b,.58),at(d,.58),at(c,.58),cap,1);
    }
    for (const i of [0,pts.length-1]) g.quad(at(left[i],0),at(right[i],0),at(right[i],.58),at(left[i],.58),side,1);
  }

  const api={entries,alleyEdge,buildSector,buildApproachWall,roofTriangles};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else root.ParkFacades=api;
})(typeof window!=='undefined' ? window : globalThis);
