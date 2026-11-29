// South facade and path of the park administration building at Tramvaynaya 2A/12.
(function (root) {
  'use strict';

  const Khutorok = typeof module !== 'undefined' && module.exports ? require('./park-khutorok.js') : root.ParkKhutorok;
  const entrance = { x:-67.86, z:-234.42, heading:-.0821 };
  const tour = [-67.23,-226.73,-.0821];
  const shrubs = [[-1.88,1.53,.59],[1.92,1.67,.56],[-1.65,3.57,.67],[1.82,3.83,.72],[-1.92,5.67,.72],[1.80,6.08,.68]];
  const C = {
    plaster:[.67,.55,.31], wood:[.29,.17,.13], trim:[.31,.22,.20], gutter:[.20,.16,.16],
    roof:[.36,.255,.245], roofShade:[.31,.21,.205], stone:[.60,.59,.51], brick:[.46,.26,.19],
    white:[.73,.73,.67], window:[.19,.23,.23], leaf:[.19,.30,.14], fan:[.25,.27,.26]
  };

  function sitePoint(x,z) {
    const dx=x-entrance.x,dz=z-entrance.z,c=Math.cos(entrance.heading),s=Math.sin(entrance.heading);
    return [dx*c+dz*s,-dx*s+dz*c];
  }

  function clearsTree(x,z) {
    if (x < -72 || x > -63 || z < -235 || z > -224) return false;
    const [u,v]=sitePoint(x,z);
    return Math.abs(u)<2.8 && v>-.27 && v<8.9;
  }

  function applyGround(cats,park) {
    const left=Math.max(0,Math.floor((-77-park.x0)/park.mpp));
    const right=Math.min(park.w,Math.ceil((-58-park.x0)/park.mpp));
    const north=Math.max(0,Math.floor((-235-park.z0)/park.mpp));
    const south=Math.min(park.h,Math.ceil((-224-park.z0)/park.mpp));
    for(let row=north;row<south;row++) {
      for(let col=left;col<right;col++) {
        const x=park.x0+(col+.5)*park.mpp,z=park.z0+(row+.5)*park.mpp;
        const [u,v]=sitePoint(x,z),index=row*park.w+col,current=cats[index];
        const category=current&31;
        if (category===4 || category===5 || category===12 || category===13 || v<0 || v>8.8) continue;
        if (Math.abs(u)<1.0) cats[index]=(current&96)|11;
        else if (shrubs.some(([a,b,r])=>Math.hypot(u-a,v-b)<r*.70)) cats[index]=(current&96)|13;
        else if ((category===2 || category===11) && Math.abs(u)<7.1 && v<6.6) cats[index]=(current&96)|1;
      }
    }
  }

  function build(g,entry) {
    const [a,b,c,d]=entry.pts;
    const w=Math.hypot(c[0]-d[0],c[1]-d[1]),depth=Math.hypot(a[0]-d[0],a[1]-d[1]);
    const t=Khutorok.frame(g,entrance.x,entrance.z,entrance.heading);
    const half=w/2, eave=half+.42, h=3.08;
    t.box(0,.09,-depth/2,w,h-.09,depth,C.plaster,1);
    t.box(0,.02,-depth/2,w+.08,.26,depth+.08,C.brick,14);
    t.box(0,h-.21,-depth/2,w+.14,.19,depth+.16,C.wood,12);

    const leftFront=[-eave,h,.43],rightFront=[eave,h,.43],rightBack=[eave,h,-depth-.43],leftBack=[-eave,h,-depth-.43];
    const leftRidge=[-3.12,h+3.30,-depth/2],rightRidge=[3.12,h+3.30,-depth/2];
    t.quad(leftFront,rightFront,rightRidge,leftRidge,C.roof,21);
    t.tri(rightFront,rightBack,rightRidge,C.roofShade,21);
    t.quad(rightBack,leftBack,leftRidge,rightRidge,C.roofShade,21);
    t.tri(leftBack,leftFront,leftRidge,C.roof,21);
    const corners=[leftFront,rightFront,rightBack,leftBack];
    for(let i=0;i<corners.length;i++)t.beam(corners[i],corners[(i+1)%corners.length],.052,C.gutter,2,5);
    t.beam(leftRidge,rightRidge,.053,C.trim,2,5);

    for (const offset of [-7.19,-5.97,-4.58,-3.16,-1.32,.92,3.71,6.96]) {
      t.box(offset,.24,.068,.151,2.75,.14,C.wood,12);
    }
    t.box(0,.25,.102,.91,2.12,.07,C.white,7);
    t.quad([-.354,.88,.144],[.345,.88,.144],[.345,2.20,.144],[-.354,2.20,.144],C.window,3);
    t.beam([.280,1.23,.171],[.280,1.44,.171],.017,C.white,2,5);
    t.box(.70,.24,.134,.42,2.22,.13,C.wood,12);
    t.box(0,.055,.52,2.24,.155,.91,C.stone,1);
    t.box(0,.208,.33,1.99,.144,.55,C.brick,14);
    for(const [x,y,w] of [[2.56,1.08,1.6],[5.74,1.10,1.69]]) {
      t.box(x,y,.075,w+.14,1.29,.137,C.wood,12);
      t.quad([x-w/2,y+.08,.154],[x+w/2,y+.08,.154],[x+w/2,y+1.21,.154],[x-w/2,y+1.21,.154],C.window,3);
      for (let i=-4;i<=4;i++) t.beam([x+i*w/10,y+.07,.184],[x+i*w/10,y+1.21,.184],.014,C.white,2,4);
      t.beam([x-w/2,y+.58,.184],[x+w/2,y+.58,.184],.012,C.white,2,4);
    }
    for (const x of [3.80,6.92]) {
      t.box(x,2.37,.237,.68,.43,.31,C.white,2);
      const at=a=>[x-.045+.138*Math.cos(a),2.585+.138*Math.sin(a),.399];
      for (let i=0;i<14;i++) t.tri([x-.045,2.585,.399],at(i*Math.PI/7),at((i+1)*Math.PI/7),C.fan,2);
    }
    t.box(-1.04,1.33,.175,.304,.42,.038,[.62,.64,.61],2);
    for (const line of [1.50,1.46,1.42]) t.beam([-1.14,line,.199],[-.94,line,.199],.006,C.white,2,4);

    for (let row=0;row<18;row++) {
      const z=.98+row*.437;
      for(const x of [-.56,0,.56]) t.box(x,.008,z,.55,.022,.422,C.stone.map(v=>v*(.95+.03*(row%4))),1);
    }
    for(const [x,z,r] of shrubs) {
      t.oval(x,r*.77,z,r,r*.75,r*.88,C.leaf,16);
      t.oval(x+r*.23,.62,z-.12,r*.73,r*.67,r*.64,[.24,.34,.15],16);
    }
  }

  const api={entrance,tour,build,clearsTree,applyGround};
  if (typeof module !== 'undefined' && module.exports) module.exports=api;
  else root.ParkAdministration=api;
})(typeof window !== 'undefined' ? window : globalThis);
