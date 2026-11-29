// Interactable locations follow the footprints already present in the world.
(function (root) {
  'use strict';

  const TAU = 2 * Math.PI;
  const families = [
    'bumper','coaster','bumper','tunnel','slide','spin','spin','jump','carousel','spin','bumper','spin',
    'carousel','water','rail','carousel','wheel','rail','pendulum','tunnel','tunnel','carousel','swing',
    'jump','carousel','spin','swing','pendulum','carousel','carousel','jump','water','water','water',
    'jump','rail','wedding','jump','pendulum','water','gallery','water','jump','bumper','pendulum','jump','gallery'
  ];
  const titles = {
    0:'Взрослый автодром',1:'Американские горки',2:'Детский автодром',3:'Трансильвания',
    8:'Карусель с зайцем',13:'Каноэ-ривер',16:'Колесо обозрения',32:'Детские лодочки',
    39:'Детские лодочки у восточной аллеи',40:'Тир «Весёлое путешествие»',45:'Детский городок',46:'Тир у Тропиканки'
  };
  const types = {
    bumper:[20,75], coaster:[28,130], tunnel:[17,65], slide:[12,55], spin:[20,80], jump:[15,45],
    carousel:[18,70], water:[21,65], rail:[24,85], wheel:[38,120], pendulum:[23,95], swing:[23,90], gallery:[20,35]
  };
  const dishes = [
    {id:'tea',title:'Чай',price:40,restore:.55,seconds:2.0},
    {id:'bun',title:'Булочка',price:65,restore:1.25,seconds:2.7},
    {id:'meal',title:'Горячий обед',price:135,restore:4,seconds:4.1}
  ];
  const cafeNames = {alleyCafe:'Тропиканка',veranda:'Веранда',tutCoffee:'Тут кофе',bikeCafe:'Велокафе',khutorok:'Хуторок'};

  function geometry(points, x, z) {
    const [xs,zs] = [points.map(p => p[0]),points.map(p => p[1])];
    const radius=points.reduce((nearest,[ax,az],i)=>{
      const [bx,bz]=points[(i+1)%points.length],dx=bx-ax,dz=bz-az;
      const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)));
      return Math.min(nearest,Math.hypot(x-ax-dx*t,z-az-dz*t));
    },Infinity);
    return {x,z,pts:points,rx:(Math.max(...xs)-Math.min(...xs))/2,rz:(Math.max(...zs)-Math.min(...zs))/2,
      radius:Math.max(.45,radius)};
  }

  function rectangle(x,z,rx,rz) { return [[x-rx,z-rz],[x+rx,z-rz],[x+rx,z+rz],[x-rx,z+rz]]; }

  function center(points) {
    return points.reduce(([x,z],[a,b]) => [x+a/points.length,z+b/points.length],[0,0]);
  }

  function outline(points, x, z, dx, dz) {
    let extent = 0;
    for (let i=0;i<points.length;i++) {
      const [u,v]=points[i], [endX,endZ]=points[(i+1)%points.length];
      const ax=u-x, az=v-z, sx=endX-u, sz=endZ-v;
      const cross=dx*sz-dz*sx;
      if (Math.abs(cross)<1e-6) continue;
      const a=(ax*dz-az*dx)/cross, t=(ax*sz-az*sx)/cross;
      if (a>=0 && a<=1) extent=Math.max(extent,t);
    }
    return extent;
  }

  function gateFor(site, world, used, explicit) {
    function clear(x,z) { return !world.blocked(x,z,.36) && world.surface(x,z)!==0 && world.surface(x,z)!==10; }
    function gate(x,z) { return {x,z,heading:Math.atan2(site.x-x,z-site.z)}; }
    if (explicit && clear(...explicit)) return gate(...explicit);
    let best = null, bestCost = Infinity;
    for (let i=0;i<32;i++) {
      const yaw=TAU*i/32, dx=Math.cos(yaw), dz=Math.sin(yaw);
      const edge=outline(site.pts,site.x,site.z,dx,dz);
      for (const offset of [1.05,1.85,3.1,4.6,6.2,8.2,11.2]) {
        const x=site.x+(edge+offset)*dx,z=site.z+(edge+offset)*dz;
        if (!clear(x,z) || !clear(x+dx*.8,z+dz*.8)) continue;
        const paved=[2,3,9,11].includes(world.surface(x,z));
        const neighbor=used.some(at => Math.hypot(at.x-x,at.z-z)<2.7);
        const cost=offset+(paved ? 0 : 4.7)+(neighbor ? 12 : 0);
        if (cost<bestCost) { best=gate(x,z); bestCost=cost; }
      }
    }
    return best;
  }

  function catalog(park, entries, wheel, world) {
    const used=[], rides=[];
    for (const [index,raw] of park.rides.entries()) {
      const type=families[index];
      if (!type || type==='wedding') continue;
      const id='ride-r'+index, entry=entries.find(item => item.id==='r'+index);
      const [x,z]=entry ? [entry.cx,entry.cz] : center(raw.pts);
      const fps=index===46 ? rectangle(x,z,1.9,3) : index===45 ? rectangle(x,z,2.8,8) :
        index===8 ? rectangle(x,z,2.4,2.4) : raw.pts;
      const site=geometry(fps,x,z), [duration,price]=types[type];
      const gate=gateFor(site,world,used,index===46 ? [51.13,-262.8] : null);
      if (!gate) continue;
      used.push(gate);
      rides.push({...site,id,index,type,title:titles[index]||raw.name,gate,duration,price,wheel:type==='wheel' ? wheel : null});
    }
    const cafes=[];
    for (const entry of entries.filter(entry => Object.hasOwn(cafeNames,entry.kind))) {
      const site=geometry(entry.pts,entry.cx,entry.cz);
      const gate=gateFor(site,world,used,entry.kind==='alleyCafe' ? [47.08,-281.60] : null);
      if (!gate) continue;
      used.push(gate);
      cafes.push({id:'cafe-'+entry.id,title:cafeNames[entry.kind],type:'cafe',gate,
        seat:entry.kind==='alleyCafe' ? world.terraceSeat : null});
    }
    return {rides,cafes};
  }

  function ease(t) { return t*t*(3-2*t); }
  function track(ride, turn, coaster) {
    const a=turn*TAU, {x,z,rx,rz}=ride;
    if (coaster) return [x+Math.cos(a)*(rx-2),2.1+8*((1+Math.sin(a))/2)**2+2*Math.sin(a*2)**2,z+Math.sin(a)*(rz-2)];
    return [x+Math.cos(a)*rx*.78,.55+.28*Math.sin(a*2),z+Math.sin(a)*rz*.78];
  }

  function facing(x,y,z,heading,roll=0) { return {x,y,z,heading,roll}; }

  function ridePose(ride, time) {
    const t=Math.max(0,Math.min(1,time/ride.duration)), u=ease(t), {x,z,type}=ride;
    const r=ride.radius, a=TAU*u, bob=Math.sin(a*3)**2;
    const energy=Math.sin(Math.PI*t)**2;
    if (type==='wheel') {
      const w=ride.wheel, phase=a-Math.PI/2, dx=Math.cos(phase)*w.radius;
      return {...facing(w.x+Math.cos(w.yaw)*dx,w.hub+Math.sin(phase)*w.radius-1.29,w.z+Math.sin(w.yaw)*dx,w.yaw+Math.PI),phase};
    }
    if (type==='coaster' || type==='rail') {
      const turn=(type==='coaster' ? .75 : .60)+u*(type==='coaster' ? 1 : 2);
      const [px,py,pz]=track(ride,turn,type==='coaster');
      const [qx,,qz]=track(ride,turn+.002,type==='coaster');
      return facing(px,py+.69,pz,Math.atan2(qx-px,pz-qz),type==='coaster' ? energy*Math.sin(a*2)*.18 : 0);
    }
    if (type==='pendulum') {
      const length=Math.min(6.4,Math.max(2.0,r)), angle=Math.sin(a*3)*energy*1.04;
      return facing(x,3.21+length*(1-Math.cos(angle)),z+length*Math.sin(angle),0,angle*.24);
    }
    if (type==='jump') return {...facing(x+r*.38*Math.sin(a),.83+(1.85+.08*r)*bob,z+r*.30*Math.sin(a*2),a),standing:true};
    if (type==='slide') return facing(x+r*.64*Math.cos(a*.5),.84+Math.max(1,r*.43)*(1-u)**1.35,z+r*.28*Math.sin(a*.5),-Math.PI/2);
    if (type==='tunnel') return facing(x+r*.57*Math.sin(a),.69,z+r*.42*Math.cos(a),a+Math.PI/2);
    if (type==='swing') return facing(x+r*.56*Math.sin(a*2),1.02+5.1*energy,z-r*.56*Math.cos(a*2),a*2+Math.PI/2,energy*.24);
    const orbit=type==='spin' ? a*3 : type==='carousel' ? a*2 : a;
    const radius=r*(type==='bumper' ? .63+.13*Math.sin(a*3) : type==='water' ? .63 : .56);
    const y=type==='carousel' ? 1.1+.3*bob : type==='spin' ? .85+.29*bob : .78;
    return facing(x+Math.sin(orbit)*radius,y,z-Math.cos(orbit)*radius,orbit+Math.PI/2,type==='spin' ? energy*.12 : 0);
  }

  function targetPositions(ride) {
    if (ride.index===46) return Array.from({length:6},(_,i) => [56.01,1.42+i%2*.35,-265.05+i*.9]);
    const {gate}=ride,s=Math.sin(gate.heading),c=Math.cos(gate.heading);
    return Array.from({length:6},(_,i) => [gate.x+s*6+c*(i-2.5)*.61,1.33+i%2*.38,gate.z-c*6+s*(i-2.5)*.61]);
  }

  const streak = [0,4,1,3,5,2,4,0,5,1,2,3,0,5,3,2,4,1];
  function targetAt(time) {
    const turn=Math.floor(time/.92);
    return {turn,index:streak[turn%streak.length],bonus:turn%5===4};
  }

  function makeVisitors(lines, blocked) {
    const result=[];
    for (const line of lines) {
      for (let i=1;i<line.length;i++) {
        const [x,z]=line[i-1],[endX,endZ]=line[i],dx=endX-x,dz=endZ-z,length=Math.hypot(dx,dz);
        const steps=Math.ceil(length/.4);
        let begin=0;
        for (let j=0;j<=steps+1;j++) {
          if (j<=steps && !blocked(x+dx*j/steps,z+dz*j/steps,.3)) continue;
          const available=(j-begin-1)/steps*length;
          if (available>=3.4) {
            const count=Math.min(4,Math.max(1,Math.round(available/7)));
            for (let p=0;p<count;p++) {
              const id=result.length;
              result.push({id, x:x+dx*begin/steps,z:z+dz*begin/steps, dx:dx/length,dz:dz/length,length:available,
                offset:available*(p+.35)/count*(id%2 ? -1 : 1), speed:.68+id%6*.083, color:id%5});
            }
          }
          begin=j+1;
        }
      }
    }
    return result;
  }

  function visitorPose(visitor,time) {
    const {x,z,dx,dz,length,offset,speed}=visitor;
    const progress=((time*speed+offset)%(length*2)+length*2)%(length*2);
    const sign=progress<length ? 1 : -1, d=progress<length ? progress : length*2-progress;
    return {x:x+dx*d,z:z+dz*d,heading:Math.atan2(dx*sign,-dz*sign),travel:time*speed+offset};
  }

  const api={catalog,ridePose,track,targetAt,targetPositions,dishes,makeVisitors,visitorPose};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else root.ParkVenues=api;
})(typeof window!=='undefined' ? window : globalThis);
