// Visitor destinations follow modeled fixtures and surveyed walkable approaches.
(function (root) {
  'use strict';
  const Island=typeof module==='undefined' ? root.ParkIsland : require('./park-island.js');
  const Gardens=typeof module==='undefined' ? root.ParkAvenueGardens : require('./park-avenue-gardens.js');
  const Alley=typeof module==='undefined' ? root.ParkCentralAlley : require('./park-central-alley.js');
  const point=([x,z])=>({x,z});

  function approach(points,blocked) {
    const result=[points[0]];
    for (let i=1;i<points.length;i++) {
      const from=points[i-1],to=points[i];
      const dx=to.x-from.x,dz=to.z-from.z, length=Math.hypot(dx,dz);
      const samples=Math.max(1,Math.ceil(length/.12)), waypoints=Math.max(1,Math.ceil(length/4));
      for (let j=0;j<=samples;j++) {
        if (blocked(from.x+dx*j/samples,from.z+dz*j/samples,.30)) return null;
      }
      for (let j=1;j<=waypoints;j++) {
        result.push({x:from.x+dx*j/waypoints,z:from.z+dz*j/waypoints});
      }
    }
    return result;
  }

  function bench(id,x,z,heading,seatY,distance,shift,via) {
    const seatX=x+Math.cos(heading)*shift,seatZ=z+Math.sin(heading)*shift;
    return {id,kind:'bench',heading,seatX,seatZ,seatY,protectedSeat:true,via:via.map(point),
      x:seatX+Math.sin(heading)*distance,z:seatZ-Math.cos(heading)*distance};
  }

  function tropikanka() {
    const {x,z,depth}=Alley.hotdog;
    // The serving ledge is on the plaza side of the modeled cafe counter.
    return {id:'cafe-b47',kind:'coffee',x:x-depth/2-1.01,z:z+.32,heading:Math.PI/2,
      via:[[34.47,-301.35],[39.27,-305.91],[39.75,-305.91],[46.71,-309.51]].map(point)};
  }

  function tutCoffee(entries) {
    const entry=entries.find(e=>e.kind==='tutCoffee');
    if (!entry) return null;
    // The service window sits between v=.47 and .84 on the u=1 wall.
    const v=(.47+.84)/2, [a,b,c,d]=entry.pts;
    const wall=[b[0]*(1-v)+c[0]*v,b[1]*(1-v)+c[1]*v];
    const dx=(b[0]-a[0])*(1-v)+(c[0]-d[0])*v,dz=(b[1]-a[1])*(1-v)+(c[1]-d[1])*v;
    const width=Math.hypot(dx,dz), clearance=.80;
    return {id:'cafe-b49',kind:'coffee',x:wall[0]+dx/width*clearance,z:wall[1]+dz/width*clearance,
      heading:Math.atan2(-dx,dz),via:[[14.199,-396.568],[27.959,-410.648],[34.679,-410.648]].map(point)};
  }

  function build(venues,blocked,entries=[]) {
    const forestApproaches=[[[112.559,159.056],[111.599,159.056]],
      [[110.828,144.235],[116.908,138.155]]];
    const places=Island.benches.map(([x,z,h],i)=>
      bench('forest-bench-'+(i+1),x,z,h+Math.PI,.52,.74,0,forestApproaches[i]));
    const [avenueX,avenueZ]=Gardens.benches[1];
    places.push(bench('avenue-bench-2',avenueX,avenueZ,Gardens.benchHeading,.515,.82,.42,
      [[40.225,-276.676],[36.065,-273.156]]));
    places.push(tropikanka(),tutCoffee(entries));

    const result=[];
    for (const place of places) {
      if (!place || (place.kind==='coffee' && !venues.cafes.some(c=>c.id===place.id))) continue;
      const path=approach([...place.via,place],blocked);
      if (path) result.push({...place,via:path.slice(0,-1)});
    }
    return result;
  }

  const api={build};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else root.ParkVisitorPlaces=api;
})(typeof window!=='undefined' ? window : globalThis);
