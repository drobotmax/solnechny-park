// Basketball and exercise stations on the east bank, next to the sand courts.
(function (root) {
  'use strict';

  const Khutorok=typeof module!=='undefined'&&module.exports?require('./park-khutorok.js'):root.ParkKhutorok;
  const outline=[[228.44,-164.36],[232.03,-151.32],[244.36,-158.01],[240.78,-171.05]];
  const tour=[248.4,-157.2,-1.17];
  const width=13.53, length=14.03, mid=width/2;
  const exercise={x:229.10,z:-178.65,heading:1.301};
  const bars=[[-2.95,-1.04],[-.90,-1.04],[-2.95,1.15],[-.90,1.15],[2.08,-1.3],[3.53,-1.3],[2.08,.17],[3.53,.17]];
  const stations=[[1.38,2.47],[-1.24,2.42]];
  const color={asphalt:[.22,.222,.207],court:[.20,.64,.59],paint:[.87,.89,.78],post:[.09,.14,.15],
    red:[.76,.16,.085],glass:[.105,.166,.165],net:[.74,.76,.70]};

  function courtPoint(u,v,y) {
    const [a,b,c,d]=outline,s=u/length,t=v/width;
    const westX=a[0]+(b[0]-a[0])*t,eastX=d[0]+(c[0]-d[0])*t;
    const westZ=a[1]+(b[1]-a[1])*t,eastZ=d[1]+(c[1]-d[1])*t;
    return [westX+(eastX-westX)*s,y,westZ+(eastZ-westZ)*s];
  }

  function exercisePoint(u,v) {
    const {x,z,heading}=exercise,c=Math.cos(heading),s=Math.sin(heading);
    return [x+c*u-s*v,z+s*u+c*v];
  }

  const [hoopX,,hoopZ]=courtPoint(.22,mid,0);
  const hoop=[hoopX,hoopZ];
  const obstacles=[hoop,...bars.map(([x,z])=>exercisePoint(x,z)),...stations.map(([x,z])=>exercisePoint(x,z))];

  function entries() {
    return [{id:'east-courts',kind:'eastCourts',cx:233,cz:-169,pts:outline}];
  }

  function applyGround(cats,park) {
    for (const [px,pz] of obstacles) {
      const left=Math.max(0,Math.floor((px-.37-park.x0)/park.mpp));
      const right=Math.min(park.w,Math.ceil((px+.37-park.x0)/park.mpp));
      const top=Math.max(0,Math.floor((pz-.37-park.z0)/park.mpp));
      const bottom=Math.min(park.h,Math.ceil((pz+.37-park.z0)/park.mpp));
      for (let row=top;row<bottom;row++)for(let col=left;col<right;col++) {
        const x=park.x0+(col+.5)*park.mpp,z=park.z0+(row+.5)*park.mpp,index=row*park.w+col;
        const category=cats[index]&31;
        if ((category===1 || category===7) && Math.hypot(px-x,pz-z)<.34) cats[index]=(cats[index]&96)|13;
      }
    }
  }

  function build(g) {
    const p=courtPoint,k=color;
    function surface(u0,v0,u1,v1,y,col) {
      g.quad(p(u0,v0,y),p(u0,v1,y),p(u1,v1,y),p(u1,v0,y),col,5);
    }
    function line(u,v,a,b) {
      const m=Math.hypot(a-u,b-v),dx=(b-v)*.031/m,dz=(u-a)*.031/m,y=.042;
      g.quad(p(u-dx,v-dz,y),p(u+dx,v+dz,y),p(a+dx,b+dz,y),p(a-dx,b-dz,y),k.paint,1);
    }
    function arc(u,v,ru,rv,end,segments) {
      let prev=[u+ru*Math.cos(-end),v+rv*Math.sin(-end)];
      for (let i=1;i<=segments;i++) {
        const a=end*(2*i/segments-1),next=[u+ru*Math.cos(a),v+rv*Math.sin(a)];
        line(...prev,...next);
        prev=next;
      }
    }
    surface(0,0,length,width,.022,k.asphalt);
    surface(.13,.13,11.17,width-.13,.031,k.court);
    surface(13.62,.13,length,width-.13,.031,k.court);
    for (const v of [.15,width-.15]) line(.15,v,11.17,v);
    for (const u of [.15,11.17,13.62]) line(u,.15,u,width-.15);
    for (const v of [mid-2.09,mid+2.09]) line(.15,v,5.33,v);
    line(5.33,mid-2.09,5.33,mid+2.09);
    arc(5.33,mid,1.75,1.91,Math.PI/2,20);
    arc(1.12,mid,6.07,5.92,1.70,38);

    g.beam(p(.22,mid,.05),p(.22,mid,2.40),.079,k.post,2);
    g.beam(p(.22,mid,2.39),p(1.29,mid,3.10),.058,k.post,2);
    const low=2.87,high=3.90,l=mid-.87,r=mid+.87;
    g.quad(p(1.30,l,low),p(1.30,l,high),p(1.30,r,high),p(1.30,r,low),k.glass,3);
    for (const [y,v0,v1] of [[low,l,r],[high,l,r],[3.64,mid-.25,mid+.25],[3.19,mid-.25,mid+.25]]) {
      g.beam(p(1.324,v0,y),p(1.324,v1,y),.021,k.paint,2,4);
    }
    for (const [v,y0,y1] of [[l,low,high],[r,low,high],[mid-.25,3.19,3.64],[mid+.25,3.19,3.64]]) {
      g.beam(p(1.324,v,y0),p(1.324,v,y1),.021,k.paint,2,4);
    }
    g.beam(p(1.30,mid,3.06),p(1.46,mid,3.06),.037,k.red,2,6);
    const ring=(a,y,rad)=>p(1.68+rad*Math.cos(a),mid+rad*Math.sin(a),y);
    for (let i=0;i<16;i++) {
      const a=i*Math.PI/8,b=(i+1)*Math.PI/8;
      g.beam(ring(a,3.06,.227),ring(b,3.06,.227),.019,k.red,2,5);
      if (!(i%2))g.beam(ring(a,3.05,.222),ring(b,2.72,.148),.008,k.net,1,4);
    }

    const t=Khutorok.frame(g,exercise.x,exercise.z,exercise.heading);
    t.box(0,.007,0,9.13,.018,6.99,k.asphalt,5);
    for (const [u,v] of bars) {
      const high=u<0?2.56:1.30;
      t.beam([u,.025,v],[u,high,v],.062,k.post,2,6);
      t.beam([u,high-.13,v],[u,high-.048,v],.075,k.red,2,6);
    }
    for (const [u0,v0,u1,v1,y] of [[-2.95,-1.04,-.90,-1.04,2.47],[-2.95,1.15,-.90,1.15,2.47],[-2.95,-1.04,-2.95,1.15,2.47],
      [2.08,-1.3,3.53,-1.3,1.25],[2.08,.17,3.53,.17,1.25]]){
      t.beam([u0,y,v0],[u1,y,v1],.045,k.red,2,6);
    }
    for (let i=0;i<7;i++) {
      const y=.41+i*.267;
      t.beam([-.90,y,-1.04],[-.90,y,1.15],.031,k.post,2,5);
    }
    for (const [u,v] of stations) {
      t.beam([u,.08,v],[u,1.16,v],.064,k.red,2,6);
      t.beam([u,1.16,v],[u+.39,1.38,v],.037,k.post,2,5);
      t.beam([u-.18,.08,v],[u+.36,.08,v],.044,k.red,2,5);
      t.beam([u+.31,.08,v],[u+.31,.51,v],.034,k.red,2,5);
      t.box(u+.31,.50,v,.35,.082,.29,k.post,2);
    }
  }

  const api={outline,tour,hoop,entries,applyGround,build};
  if (typeof module!=='undefined'&&module.exports) module.exports=api;
  else root.ParkEastCourts=api;
})(typeof window!=='undefined'?window:globalThis);
