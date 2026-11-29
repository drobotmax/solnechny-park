// The open gondolas stay level while the painted steel rim turns.
(function (root) {
  'use strict';

  const tau=2*Math.PI, cabinCount=20, yaw=-.087;
  const paint=[[178,46,46],[42,75,158],[38,130,90],[207,171,46]].map(rgb=>rgb.map(c=>c/255));
  const steel=[.84,.84,.80], shade=[.43,.45,.43], deck=[.36,.31,.26];

  function disk(g,r,bottom,edge,top,col) {
    const at=(a,y)=>[Math.cos(a)*r,y,Math.sin(a)*r];
    for (let i=0;i<20;i++) {
      const a=i*tau/20,b=(i+1)*tau/20;
      g.tri([0,top,0],at(b,edge),at(a,edge),col,2);
      g.quad(at(a,bottom),at(b,bottom),at(b,edge),at(a,edge),col,2);
      g.tri([0,bottom,0],at(a,bottom),at(b,bottom),col,2);
    }
  }

  function cabin(g,col) {
    disk(g,1.04,-1.74,-1.63,-1.63,deck);
    disk(g,1.08,.17,.25,.49,col);
    for (let i=0;i<4;i++) {
      const a=(i+.5)*tau/4,c=Math.cos(a),s=Math.sin(a);
      g.beam([1.01*c,-1.64,1.01*s],[.89*c,.24,.89*s],.036,col,2,8);
    }
    for (const y of [-1.39,-1.04]) for (let i=0;i<24;i++) {
      if (i===17 || i===18) continue;
      const a=i*tau/24,b=(i+1)*tau/24;
      g.beam([Math.cos(a),y,Math.sin(a)],[Math.cos(b),y,Math.sin(b)],.027,col,2,6);
    }
    g.box(0,-1.48,.01,1.29,.16,.56,col,2);
    g.box(0,-1.32,-.28,1.28,.33,.095,col,2);
    for (const x of [-.46,.46]) g.beam([x,-1.64,.02],[x,-1.45,.02],.045,shade,2,6);
    g.beam([0,-1.62,.43],[0,-1.05,.43],.057,shade,2,8);
    g.box(0,-1.06,.43,.41,.03,.28,col,2);
    g.beam([0,.13,-1.22],[0,.13,1.22],.076,steel,2,8);
  }

  function build(Geometry,radius) {
    const frame=new Geometry(), wheel=new Geometry(), hub=radius+2,rimOffset=1.22;
    for (const side of [-1,1]) {
      for (const leg of [-1,1]) {
        const x=leg*hub*.35,z=side*2.35;
        frame.box(x,0,z,.87,.24,.86,shade,1);
        frame.beam([x,.18,z],[0,hub,side*1.57],.19,steel,2,8);
      }
      frame.beam([-hub*.25,hub*.29,side*2.1],[hub*.25,hub*.29,side*2.1],.105,shade,2,8);
      const rim=(angle)=>[radius*Math.cos(angle),radius*Math.sin(angle),rimOffset*side];
      for (let i=0;i<120;i++) wheel.beam(rim(i*tau/120),rim((i+1)*tau/120),.109,steel,2,6);
    }
    for (let i=0;i<cabinCount;i++) {
      const angle=i*tau/cabinCount,c=Math.cos(angle),s=Math.sin(angle);
      const at=(r,z)=>[c*r,s*r,z];
      for (const side of [-1,1]) wheel.beam(at(.72,side*.48),at(radius,side*rimOffset),.074,steel,2,6);
      for (let r=3;r<radius;r+=3.1) {
        const width=.48+(rimOffset-.48)*r/radius;
        wheel.beam(at(r,-width),at(r,width),.058,steel,2,6);
      }
    }
    wheel.beam([0,0,-1.8],[0,0,1.8],.40,shade,2,12);
    const pack=g=>({data:new Float32Array(g.data),n:g.data.length/10});
    const cabins=paint.map(color=>{const g=new Geometry();cabin(g,color);return pack(g);});
    return {frame:pack(frame),wheel:pack(wheel),cabins,hub,radius};
  }

  function cabinOffset(radius,phase,index) {
    const angle=phase+index*tau/cabinCount;
    return [radius*Math.cos(angle),radius*Math.sin(angle)];
  }

  const api={build,cabinOffset,cabinCount,yaw};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else root.ParkFerris=api;
})(typeof window!=='undefined' ? window : globalThis);
