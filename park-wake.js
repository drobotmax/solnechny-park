// Short-lived wake crests anchored to the vessel's travelled path.
(function (root) {
  'use strict';

  const capacity=16, lifetime=2.15;

  function create() {
    const points=[], samples=new Float32Array(capacity*4), region=new Float32Array(4);
    let previous=null, lastX=0,lastZ=0,lastBirth=-Infinity, distance=0;

    function update(now, vessel, speed) {
      while (points.length && now-points[0][3]>=lifetime) points.shift();
      if (!vessel || vessel!==previous) {
        previous=vessel;
        distance=0;
        lastBirth=-Infinity;
      } else {
        const dx=vessel.x-lastX,dz=vessel.z-lastZ,step=Math.hypot(dx,dz);
        if (step>2.5) distance=0;
        else if (step>.001 && Math.abs(speed)>.16) {
          distance+=step;
          if (distance>=.23 && now-lastBirth>=.15) {
            const behind=vessel.kind==='boat'?1.46:1.33;
            points.push([vessel.x-dx*behind/step,vessel.z-dz*behind/step,Math.atan2(dx,-dz),now]);
            if (points.length>capacity) points.shift();
            distance=0;
            lastBirth=now;
          }
        }
      }
      if (vessel) {lastX=vessel.x;lastZ=vessel.z;}

      region[3]=points.length;
      if (!points.length) return;
      let minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity;
      points.forEach(([x,z,heading,born],i)=>{
        const index=i*4;
        samples[index]=x;samples[index+1]=z;samples[index+2]=heading;samples[index+3]=now-born;
        minX=Math.min(x,minX);minZ=Math.min(z,minZ);
        maxX=Math.max(x,maxX);maxZ=Math.max(z,maxZ);
      });
      region[0]=(minX+maxX)/2;region[1]=(minZ+maxZ)/2;
      region[2]=(Math.hypot(maxX-minX,maxZ-minZ)/2+2.6)**2;
    }

    return {update,samples,region};
  }

  const api={capacity,lifetime,create};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else root.ParkWake=api;
})(typeof window!=='undefined'?window:globalThis);
