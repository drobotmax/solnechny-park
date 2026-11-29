// Remnants of the former Iceberg rink at the archived Tramvaynaya 2B/3 footprint.
(function (root) {
  'use strict';

  const Khutorok=typeof module!=='undefined'&&module.exports?require('./park-khutorok.js'):root.ParkKhutorok;
  const site={x:-300.22,z:-260.01,heading:-.0902};
  const tour=[-228.4,-242.1,-1.46];
  const boards=[[8.2,19.0],[24.6,33.4],[44.2,56.6]];
  const boardDepth=3.4;
  const slabs=[
    [[3,7],[10,4],[15,6],[18,19],[11,23],[4,20]],
    [[27,5],[32,4],[37,9],[37,24],[31,27],[25,21]],
    [[43,5],[48,4],[52,9],[51,18],[46,24],[42,22]],
    [[63,8],[74,5],[76,19],[72,26],[62,27],[59,19]],
  ];
  const exposed=[
    [[14,6],[22,6],[25,13],[23,22],[19,26],[16,18]],
    [[38,6],[44,7],[46,12],[44,22],[45,28],[40,27],[38,17]],
    [[48.7,4],[52.8,3.9],[54.1,7.3],[50.3,10.1]],
  ];
  const rows=[[2,5,64],[29.5,3,62],[33.6,6,76],[36.4,22,75]];
  const C={cement:[.57,.56,.51], pale:[.67,.66,.60], seam:[.41,.40,.36], dirt:[.39,.35,.27],
    sheets:[.65,.63,.55], grey:[.49,.48,.42], blue:[.23,.35,.53], trim:[.57,.49,.29]};

  function local(x,z) {
    const dx=x-site.x,dz=z-site.z,c=Math.cos(site.heading),s=Math.sin(site.heading);
    return [dx*c+dz*s,-dx*s+dz*c];
  }

  function inside(outline,x,z) {
    let hit=false;
    for(let i=0,j=outline.length-1;i<outline.length;j=i++) {
      const [ax,az]=outline[i],[bx,bz]=outline[j];
      if((az>z)!==(bz>z) && x<(bx-ax)*(z-az)/(bz-az)+ax)hit=!hit;
    }
    return hit;
  }

  function applyGround(cats,park,footprint) {
    const minCol=Math.max(0,Math.floor((-301-park.x0)/park.mpp));
    const maxCol=Math.min(park.w,Math.ceil((-216-park.x0)/park.mpp));
    const minRow=Math.max(0,Math.floor((-269-park.z0)/park.mpp));
    const maxRow=Math.min(park.h,Math.ceil((-217-park.z0)/park.mpp));
    for(let row=minRow;row<maxRow;row++) {
      for(let col=minCol;col<maxCol;col++) {
        const x=park.x0+(col+.5)*park.mpp,z=park.z0+(row+.5)*park.mpp,index=row*park.w+col,current=cats[index];
        if ((current&31)!==5 || !inside(footprint,x,z)) continue;
        const [u,v]=local(x,z),rim=Math.abs(v-boardDepth)<.23 && boards.some(([a,b])=>u>=a && u<=b);
        cats[index]=(current&96)|(rim?13:3);
      }
    }
  }

  function build(g,entry) {
    const t=Khutorok.frame(g,site.x,site.z,site.heading);
    const [a,b,c,d]=entry.pts, at=([x,z])=>[x,.012,z];
    g.quad(at(a),at(b),at(c),at(d),C.cement,1);

    function patch(points,y,color) {
      const vertices=points.map(([u,v],i)=>[u,y+.008*Math.sin(i*2),v]);
      for(let i=1;i<vertices.length-1;i++)t.tri(vertices[0],vertices[i],vertices[i+1],color,1);
    }
    slabs.forEach((shape,i)=>patch(shape,.033,i%2?C.sheets:C.pale));
    exposed.forEach(shape=>patch(shape,.027,C.dirt));
    for (const [z,min,max] of rows) {
      for(let u=min;u<max;u+=3.45) {
        const len=Math.min(3.1,max-u),h=.08+.075*(.5+.5*Math.sin(u*2.1+z));
        t.box(u+len/2,.022,z,len,h,.21,u%3>1.6?C.grey:C.pale,1);
        if (Math.sin(u*3.3+z)>.3) t.tri([u-1,.025,z+.56],[u+.61,.14,z-.16],[u+1.74,.033,z+1.2],C.seam,1);
      }
    }
    for(const [a,b] of boards) {
      const mid=(a+b)/2,w=b-a;
      t.box(mid,.055,boardDepth,w,.40,.15,C.pale,1);
      t.box(mid,.446,boardDepth,w,.034,.20,C.blue,2);
      t.box(mid,.047,boardDepth,w,.060,.18,C.trim,1);
    }
  }

  const api={tour,build,applyGround};
  if (typeof module !== 'undefined' && module.exports) module.exports=api;
  else root.ParkRinkSite=api;
})(typeof window !== 'undefined' ? window : globalThis);
