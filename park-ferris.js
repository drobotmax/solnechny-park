// The park's open gondolas and painted steel wheel.
(function (root) {
  'use strict';

  const tau = 2 * Math.PI;
  const cabinCount = 20;
  const yaw = -.087;
  const paint = [[178,46,46],[42,75,158],[38,130,90],[207,171,46]];
  const steel = [213,216,218], shade = [177,187,192], deck = [187,188,173];

  function beam(cloud, a, b, width, color, step = width * 1.16) {
    const count = Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]) / step);
    for (let i=0; i<=count; i++) {
      const t=i/count;
      cloud.add(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t,color,width,false);
    }
  }

  function circle(cloud, r, y, width, color) {
    const count=Math.max(1,Math.ceil(tau*r/width));
    for (let i=0; i<count; i++) {
      const a=i*tau/count;
      cloud.add(r*Math.cos(a),y,r*Math.sin(a),color,width,false);
    }
  }

  function buildCabin(cloud,color) {
    for (let r=0; r<=1.04; r+=.18) {
      circle(cloud,r,-1.67,.20,deck);
      circle(cloud,r,.25+.24*(1-r*r),.22,color);
    }
    circle(cloud,1.08,.19,.25,color);
    circle(cloud,1.04,-1.71,.21,color);
    for (const y of [-1.39,-1.04]) circle(cloud,1.0,y,.105,color);
    for (let i=0; i<4; i++) {
      const a=(i+.5)*tau/4,c=Math.cos(a),s=Math.sin(a);
      const at=(r,y,w)=>[c*r-s*w,y,s*r+c*w];
      beam(cloud,at(1.02,-1.66,0),at(.86,.24,0),.12,color);
      beam(cloud,at(.88,-1.65,0),at(.81,-1.31,0),.12,color);
      for (const w of [-.22,0,.22]) {
        beam(cloud,at(.47,-1.29,w),at(.82,-1.29,w),.19,color);
        beam(cloud,at(.81,-1.29,w),at(.92,-.97,w*.85),.18,color);
      }
    }
    beam(cloud,[0,-1.67,0],[0,-1.03,0],.12,shade);
    circle(cloud,.22,-1.03,.095,color);
    beam(cloud,[0,.13,-1.22],[0,.13,1.22],.17,steel);
  }

  function build(frame, wheel, makeCloud, radius) {
    const hub=radius+2,rimOffset=1.22;
    for (const side of [-1,1]) {
      for (const leg of [-1,1]) beam(frame,[leg*hub*.35,.10,side*2.35],[0,hub,side*1.57],.42,steel,.32);
      beam(frame,[-hub*.25,hub*.29,side*2.1],[hub*.25,hub*.29,side*2.1],.24,shade);
      const count=Math.ceil(tau*radius/.23);
      for (let i=0; i<count; i++) {
        const a=i*tau/count;
        wheel.add(radius*Math.cos(a),radius*Math.sin(a),rimOffset*side,steel,.23,false);
      }
    }
    for (let i=0; i<cabinCount; i++) {
      const angle=i*tau/cabinCount,c=Math.cos(angle),s=Math.sin(angle);
      const at=(r,z)=>[c*r,s*r,z];
      for (const side of [-1,1]) beam(wheel,at(.72,side*.48),at(radius,side*rimOffset),.15,steel,.29);
      for (let r=3; r<radius; r+=3.1) {
        const width=.48+(rimOffset-.48)*r/radius;
        beam(wheel,at(r,-width),at(r,width),.14,shade,.26);
      }
    }
    beam(wheel,[0,0,-1.8],[0,0,1.8],.83,shade,.32);
    const cabins=paint.map(color=>{
      const cloud=makeCloud();
      buildCabin(cloud,color);
      return cloud;
    });
    return { frame, wheel, cabins, hub, radius };
  }

  function cabinOffset(radius,phase,index) {
    const angle=phase+index*tau/cabinCount;
    return [radius*Math.cos(angle),radius*Math.sin(angle)];
  }

  const api={build,cabinOffset,cabinCount,yaw};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else root.ParkFerris=api;
})(typeof window!=='undefined'?window:globalThis);
