// Interactable locations follow the footprints already present in the world.
(function (root) {
  'use strict';

  const TAU = 2 * Math.PI;
  const families = [
    'bumper','coaster','bumper','tunnel','slide','spin','spin','jump','carousel','spin','bumper','spin',
    'carousel','water','slide','carousel','wheel','rail','pendulum','tunnel','tunnel','carousel','swing',
    'jump','carousel','spin','swing','pendulum','carousel','carousel','jump','water','water','water',
    'jump','rail','wedding','jump','pendulum','water','gallery','water','jump','bumper','pendulum','jump','gallery'
  ];
  const titles = {
    0:'Взрослый автодром',1:'Американские горки',2:'Детский автодром',3:'Трансильвания',
    8:'Карусель с зайцем',11:'Орбита-420',13:'Каноэ-ривер',14:'Дорога сказок',16:'Колесо обозрения',32:'Детские лодочки',
    39:'Детские лодочки у восточной аллеи',40:'Тир «Весёлое путешествие»',45:'Детский городок',46:'Тир у Тропиканки'
  };
  const models = {
    4:'slide',5:'rotor',7:'spring',11:'orbiter',12:'rotor',13:'pool',14:'slide',15:'rotor',
    18:'rocker',21:'rotor',22:'chairs',24:'rotor',32:'pool',33:'pool',34:'trampoline',
    35:'rail',37:'trampoline',38:'rocker',39:'pool',40:'gallery',42:'spring',44:'rocker'
  };
  const retired = new Set([10,19,20,30,31,41,43]);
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
      if (!type || type==='wedding' || retired.has(index)) continue;
      const id='ride-r'+index, entry=entries.find(item => item.id==='r'+index);
      const [x,z]=entry ? [entry.cx,entry.cz] : center(raw.pts);
      const fps=index===46 ? rectangle(x,z,1.9,3) : index===45 ? rectangle(x,z,2.8,8) :
        index===8 ? rectangle(x,z,2.4,2.4) : raw.pts;
      const site=geometry(fps,x,z), [duration,price]=types[type];
      const gate=gateFor(site,world,used,index===46 ? [51.13,-262.8] : null);
      if (!gate) continue;
      used.push(gate);
      rides.push({...site,id,index,type,model:models[index],title:titles[index]||raw.name,gate,duration,price,
        wheel:type==='wheel' ? wheel : null});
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

  function slidePoint(ride,t) {
    const a=t*Math.PI, r=ride.radius;
    return [ride.x+r*.64*Math.cos(a),.31+Math.max(1,r*.43)*(1-t)**1.35,ride.z+r*.28*Math.sin(a)];
  }

  function rockerLength(ride) {
    return Math.max(.63,Math.min(5.45,ride.radius,ride.rz*.79));
  }

  function orbitFrame(ride,time) {
    const t=Math.max(0,Math.min(1,time/ride.duration));
    const tilt=.79*Math.sin(Math.PI*t)**2, radius=ride.radius*.63;
    return {angle:6*Math.PI*ease(t),tilt,y:.66+radius*Math.sin(tilt),radius};
  }

  function orbitRotor(g,ride) {
    const radius=ride.radius*.63, silver=[.83,.86,.85], blue=[.13,.38,.68], cushion=[.095,.20,.30];
    const ring=(a,y,r)=>[Math.sin(a)*r,y,-Math.cos(a)*r];
    for(let i=0;i<24;i++){
      const a=i*TAU/24,b=(i+1)*TAU/24;
      g.tri([0,0,0],ring(b,0,radius+.40),ring(a,0,radius+.40),silver,2);
      g.beam(ring(a,0,radius+.43),ring(b,0,radius+.43),.063,blue,2,4);
      if(i%2)continue;
      const [x,,z]=ring(a,0,radius);
      g.beam([0,-.12,0],[x,-.07,z],.047,silver,2,4);
      g.box(x,.06,z,.56,.23,.48,blue,7);
      g.box(x,.275,z,.49,.24,.18,cushion,7);
    }
  }

  function ridePose(ride, time) {
    const t=Math.max(0,Math.min(1,time/ride.duration)), u=ease(t), {x,z,type}=ride;
    const r=ride.radius, a=TAU*u, bob=Math.sin(a*3)**2;
    const energy=Math.sin(Math.PI*t)**2;
    if (ride.model==='orbiter') {
      const frame=orbitFrame(ride,time), dx=Math.sin(frame.angle)*frame.radius, seat=.32;
      return facing(x+Math.cos(frame.tilt)*dx-seat*Math.sin(frame.tilt),
        frame.y+Math.sin(frame.tilt)*dx+seat*Math.cos(frame.tilt),z-Math.cos(frame.angle)*frame.radius,
        frame.angle,frame.tilt*Math.cos(frame.angle));
    }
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
      if (ride.model==='rocker') {
        const length=rockerLength(ride), angle=Math.sin(a*2)*energy*.94;
        return facing(x,.83+length*(1-Math.cos(angle)),z+length*Math.sin(angle),Math.PI/2,angle*.5);
      }
      const length=Math.min(6.4,Math.max(2.0,r)), angle=Math.sin(a*3)*energy*1.04;
      return facing(x,3.21+length*(1-Math.cos(angle)),z+length*Math.sin(angle),0,angle*.24);
    }
    if (type==='jump') return {...facing(x+r*.38*Math.sin(a),.83+(1.85+.08*r)*bob,z+r*.30*Math.sin(a*2),a),standing:true};
    if (type==='slide') {
      const [px,py,pz]=slidePoint(ride,u),[qx,,qz]=slidePoint(ride,u+.002);
      return facing(px,py+.53,pz,Math.atan2(qx-px,pz-qz));
    }
    if (type==='tunnel') return facing(x+r*.57*Math.sin(a),.69,z+r*.42*Math.cos(a),a+Math.PI/2);
    if (type==='swing') {
      const height=ride.model==='chairs' ? Math.min(2.4,r*.35) : 5.1;
      return facing(x+r*.56*Math.sin(a*2),1.02+height*energy,z-r*.56*Math.cos(a*2),a*2+Math.PI/2,energy*.24);
    }
    const orbit=type==='spin' ? a*3 : type==='carousel' ? a*2 : a;
    const radius=r*(type==='bumper' ? .63+.13*Math.sin(a*3) : type==='water' ? .63 : .56);
    const y=type==='carousel' ? 1.1+.3*bob : type==='spin' ? .85+.29*bob : .78;
    return facing(x+Math.sin(orbit)*radius,y,z-Math.cos(orbit)*radius,orbit+Math.PI/2,type==='spin' ? energy*.12 : 0);
  }

  function entries(park) {
    return park.rides.flatMap((ride,index) => {
      const model=models[index];
      if (!model) return [];
      const [x,z]=center(ride.pts);
      return [{...geometry(ride.pts,x,z),id:'r'+index,cx:x,cz:z,index,model,
        kind:model==='rail'?'train':'venueModel'}];
    });
  }

  function clearRetiredGround(cats,park,inside) {
    for (const index of retired) {
      const path=park.rides[index].pts, xs=path.map(p=>p[0]), zs=path.map(p=>p[1]);
      const left=Math.max(0,Math.floor((Math.min(...xs)-park.x0)/park.mpp));
      const right=Math.min(park.w-1,Math.ceil((Math.max(...xs)-park.x0)/park.mpp));
      const top=Math.max(0,Math.floor((Math.min(...zs)-park.z0)/park.mpp));
      const bottom=Math.min(park.h-1,Math.ceil((Math.max(...zs)-park.z0)/park.mpp));
      for (let row=top;row<=bottom;row++) {
        for (let col=left;col<=right;col++) {
          const cell=row*park.w+col;
          if ((cats[cell]&31)!==12) continue;
          if (inside(path,park.x0+(col+.5)*park.mpp,park.z0+(row+.5)*park.mpp))
            cats[cell]=(cats[cell]&64)|11;
        }
      }
    }
  }

  function build(g,e) {
    const {x,z,model,index}=e, r=Math.max(.40,e.radius);
    const metal=[.52,.56,.57], dark=[.20,.23,.24], lime=[.27,.53,.37];
    const cream=[.88,.85,.75], blue=[.16,.44,.66], red=[.72,.24,.16], gold=[.85,.64,.22];
    const paint=[blue,red,gold,lime][index%4];
    const at=(angle,y,distance)=>[x+Math.sin(angle)*distance,y,z-Math.cos(angle)*distance];
    const rim=(inner,outer,y,color,steps=24)=>{
      for(let i=0;i<steps;i++){
        const a=-i*TAU/steps,b=-(i+1)*TAU/steps;
        g.quad(at(a,y,inner),at(a,y,outer),at(b,y,outer),at(b,y,inner),color,7);
      }
    };
    if(model==='slide'){
      const width=Math.min(1.15,r*.26), steps=32;
      for(let i=0;i<steps;i++){
        const [a,y,b]=slidePoint(e,i/steps),[c,v,d]=slidePoint(e,(i+1)/steps);
        g.quad([a,y,b+width],[a,y,b-width],[c,v,d-width],[c,v,d+width],i%2?gold:paint,7);
        for(const side of [-1,1])g.beam([a,y+.12,b+side*width],[c,v+.12,d+side*width],.064,cream,2,5);
        if(i%5===0)g.beam([a,.03,b],[a,y,b],.085,metal,2,4);
      }
      const [ax,ay,az]=slidePoint(e,0);
      for(let i=0;i<13;i++){
        const t=(i+1)/13;
        g.box(ax+t*r*.21,ay*(1-t),az,width*1.35,.055,Math.min(.31,width),dark,2);
      }
      return;
    }
    if(model==='pool'){
      rim(0,r*.91,.21,[.165,.49,.56]);
      rim(r*.91,r,.44,cream);
      for(let i=0;i<24;i++){
        const a=i*TAU/24,b=(i+1)*TAU/24;
        g.quad(at(a,.025,r),at(b,.025,r),at(b,.44,r),at(a,.44,r),i%2?paint:blue,7);
        g.quad(at(b,.20,r*.91),at(a,.20,r*.91),at(a,.44,r*.91),at(b,.44,r*.91),cream,7);
      }
      for(const angle of [.55,2.7,4.8]){
        const p=at(angle,.24,r*.62);
        g.box(...p,.72,.19,.51,paint,7);
        g.box(p[0],.40,p[2]+.10,.48,.16,.17,cream,7);
      }
      return;
    }
    if(model==='gallery'){
      const width=Math.min(5.5,2*e.rx), depth=Math.min(4.5,2*e.rz);
      g.box(x,2.49,z,width,.17,depth,paint,2);
      g.box(x,2.39,z,width+.16,.12,depth+.16,cream,7);
      for(const a of [-1,1])for(const b of [-1,1]){
        const px=x+a*(width/2-.13),pz=z+b*(depth/2-.13);
        g.beam([px,.055,pz],[px,2.49,pz],.063,metal,2,5);
      }
      g.box(x,.06,z,width,.065,depth,[.36,.32,.26],12);
      return;
    }

    rim(0,r*.98,.16,[.40,.40,.39]);
    rim(r*.90,r*.98,.195,model==='trampoline'?red:cream);
    if(model==='orbiter'){
      g.box(x,.16,z,2.35,.32,1.8,lime,2);
      g.box(x,.48,z,1.16,.16,1.02,metal,2);
      return;
    }
    if(model==='rocker'){
      const length=rockerLength(e), pivot=.83+length, span=Math.min(e.rx*.69,Math.max(.48,length*.63));
      for(const sign of [-1,1]){
        const px=x+span*sign;
        for(const base of [-1,1])g.beam([px,.16,z+base*length*.56],[px,pivot,z],.085,paint,2,6);
      }
      g.beam([x-span,pivot,z],[x+span,pivot,z],.09,metal,2,6);
      g.beam([x,pivot,z],[x,.65,z],.061,cream,2,5);
      g.box(x,.43,z,span*1.35,.23,.58,paint,7);
      return;
    }
    if(model==='trampoline'||model==='spring'){
      rim(0,r*.74,.22,model==='trampoline'?[.15,.20,.22]:lime);
      for(let i=0;i<8;i++){
        const angle=i*TAU/8;
        g.beam(at(angle,.15,r*.87),at(angle,1.7,r*.87),.032,metal,2,4);
        g.beam(at(angle,1.7,r*.87),at(angle+TAU/8,1.7,r*.87),.020,paint,7,4);
      }
      return;
    }
    const top=model==='chairs'?Math.min(5.65,Math.max(3.8,r*.86)):2.65;
    g.beam([x,.17,z],[x,top,z],Math.min(.43,r*.19),metal,2,10);
    const count=index===24?6:8, seatRadius=r*.56;
    for(let i=0;i<count;i++){
      const angle=i*TAU/count, p=at(angle,.41,seatRadius);
      const edge=at(angle,top-.08,seatRadius);
      g.beam([x,top-.08,z],edge,.049,cream,2,5);
      g.beam(edge,[p[0],.72,p[2]],.018,metal,2,4);
      g.box(...p,index===24?1.15:.80,.21,.61,i%2?paint:gold,7);
      g.box(p[0],.62,p[2]+.24,.66,.21,.12,cream,7);
    }
    if(model==='chairs')rim(0,seatRadius*.99,top,[.74,.50,.21],24);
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

  function createVisitorCrowd(visitors, blocked, places=[]) {
    const radius=.28, step=1/60, lane=.35, range=2.1;
    const states=[], byVisitor=new Map();
    const distanceSquared=(x,z,a,b)=>(a-x)**2+(b-z)**2;
    const angleDelta=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
    const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
    const visitorGap=(radius*2)**2;
    const aim=(from,to)=>Math.atan2(to.x-from.x,from.z-to.z);
    const reservations=new Map();
    let elapsed=0, clock=0, watching=false;

    for (const visitor of visitors) {
      const start=visitorPose(visitor,0);
      const {x,z,dx,dz,length}=visitor;
      const direction=Math.sin(start.heading)*dx-Math.cos(start.heading)*dz>0 ? 1 : -1;
      const startAlong=(start.x-x)*dx+(start.z-z)*dz;
      const pose={...start,speed:0,lookYaw:0,strideWeight:0,activity:'walk',
        sit:0,sip:0,chat:0,orderReach:0,hasCup:false,seatX:start.x,seatZ:start.z,seatY:0};
      const state={visitor,pose,direction,stall:0,visible:false,nextActivity:1.7+(visitor.id%13)*.43};
      // Search nearby points first. At route crossings several visitors may
      // otherwise pick the same starting position, especially at endpoints.
      for (let offset=0;offset<=Math.ceil(length/.32) && !state.visible;offset++) {
        for (const sign of offset===0 ? [1] : [1,-1]) {
          const along=clamp(startAlong+sign*offset*.32,0,length);
          for (const across of [lane*direction,0,-lane*direction]) {
            const a=x+dx*along-dz*across, b=z+dz*along+dx*across;
            if (states.some(other=>distanceSquared(a,b,other.pose.x,other.pose.z)<visitorGap) || blocked(a,b,radius)) continue;
            Object.assign(pose,{x:a,z:b});
            state.visible=true;
            break;
          }
          if (state.visible) break;
        }
      }
      if (state.visible) states.push(state);
      byVisitor.set(visitor,state.visible ? pose : null);
    }

    function clearPath(from,to) {
      const steps=Math.ceil(Math.hypot(to.x-from.x,to.z-from.z)/.12);
      for (let i=0;i<=steps;i++) {
        const t=i/(steps||1);
        if (blocked(from.x+(to.x-from.x)*t,from.z+(to.z-from.z)*t,radius)) return false;
      }
      return true;
    }

    function occupied(state,x,z,player) {
      const {pose}=state;
      function intersects(other,limit) {
        const after=distanceSquared(x,z,other.x,other.z);
        return after<limit && after<=distanceSquared(pose.x,pose.z,other.x,other.z);
      }
      return (player && intersects(player,(radius+(player.radius??.30))**2)) ||
        states.some(other=>other!==state && intersects(other.pose,visitorGap));
    }

    function setPhase(state,phase) {
      state.pose.activity=phase;
      state.task.age=0;
      state.task.wait=0;
      state.task.bestRemaining=Infinity;
    }

    function assign(state,kind,points,details) {
      state.task={kind,points,index:0,entry:{x:state.pose.x,z:state.pose.z},age:0,wait:0,...details};
      setPhase(state,kind+'Approach');
    }

    function findPlace(state) {
      const {pose}=state;
      let best=null, length=5.2**2;
      for (const place of places) {
        if (reservations.has(place.id) || !['bench','coffee'].includes(place.kind)) continue;
        const points=[...(place.via||[]),place];
        const gap=distanceSquared(pose.x,pose.z,points[0].x,points[0].z);
        if (gap>=length || !points.every((point,i)=>clearPath(points[i-1]||pose,point))) continue;
        let seat=null, protectedSeat=false;
        if (place.kind==='bench') {
          seat={x:place.seatX,z:place.seatZ};
          if (!Number.isFinite(seat.x) || !Number.isFinite(seat.z)) continue;
          protectedSeat=!!place.protectedSeat && distanceSquared(place.x,place.z,seat.x,seat.z)<=.95**2;
          if (!protectedSeat && !clearPath(place,seat)) continue;
        }
        best={place,points,seat,protectedSeat};
        length=gap;
      }
      if (!best) return false;
      const {place,points,seat,protectedSeat}=best;
      if (seat) {
        pose.seatX=seat.x;
        pose.seatZ=seat.z;
        pose.seatY=place.seatY??.44;
      }
      assign(state,place.kind,points,{place,seat,protectedSeat});
      pose.activityPlace=place.id;
      reservations.set(place.id,state);
      return true;
    }

    function findPartner(state,player) {
      if (clock<9) return false;
      const {pose,visitor}=state;
      if (player && distanceSquared(pose.x,pose.z,player.x,player.z)<2.0**2) return false;
      for (const other of states) {
        if (other===state || other.task || other.pendingRelease || clock<other.nextActivity-.5) continue;
        const gap=distanceSquared(pose.x,pose.z,other.pose.x,other.pose.z);
        if (gap<.68**2 || gap>2.5**2) continue;
        const project=(other.pose.x-pose.x)*visitor.dx+(other.pose.z-pose.z)*visitor.dz;
        const sign=project>=0 ? 1 : -1;
        const x=(pose.x+other.pose.x)*.5,z=(pose.z+other.pose.z)*.5;
        for (const side of [-state.direction,state.direction]) {
          const off=.99, half=.50;
          const cx=x-visitor.dz*side*off,cz=z+visitor.dx*side*off;
          const a={x:cx-visitor.dx*sign*half,z:cz-visitor.dz*sign*half};
          const b={x:cx+visitor.dx*sign*half,z:cz+visitor.dz*sign*half};
          if (!clearPath(pose,a) || !clearPath(other.pose,b) ||
              occupied(state,a.x,a.z,player) || occupied(other,b.x,b.z,player)) continue;
          assign(state,'chat',[a],{partner:other,voice:0});
          assign(other,'chat',[b],{partner:state,voice:1});
          return true;
        }
      }
      return false;
    }

    function nextErrand(state,player) {
      if (clock<state.nextActivity || state.task || state.pendingRelease) return;
      state.nextActivity=clock+1.1+(state.visitor.id%7)*.24;
      if (player && distanceSquared(state.pose.x,state.pose.z,player.x,player.z)<1.65**2) return;
      if (!findPlace(state)) findPartner(state,player);
    }

    function releasePlace(state,place) {
      if (place && reservations.get(place.id)===state) reservations.delete(place.id);
    }

    function clearedPlace(pose,{place,seat}) {
      return pose.sit===0 && distanceSquared(pose.x,pose.z,place.x,place.z)>=1 &&
        (!seat || distanceSquared(pose.x,pose.z,seat.x,seat.z)>=1);
    }

    function finishTask(state) {
      if (state.task.place) {
        if (clearedPlace(state.pose,state.task)) releasePlace(state,state.task.place);
        else state.pendingRelease=state.task;
      }
      state.nextActivity=clock+9+(state.visitor.id%7)*1.17;
      state.task=null;
      state.pose.activity='walk';
      state.pose.activityPlace=null;
      if (state.pose.hasCup) state.cupUntil=clock+8;
    }

    function leave(state) {
      const {task}=state;
      const last=Math.min(task.index-1,task.points.length-2);
      task.points=[...task.points.slice(0,last+1).reverse(),task.entry];
      task.index=0;
      setPhase(state,task.kind==='chat' ? 'return' : task.kind+'Leave');
    }

    function endChat(state) {
      const partner=state.task.partner;
      leave(state);
      if (partner.task?.partner===state && !['return','walk'].includes(partner.pose.activity)) leave(partner);
    }

    function stepTo(state,target,player) {
      const {pose,visitor}=state, remaining=Math.hypot(pose.x-target.x,pose.z-target.z);
      if (remaining<.014) return {moved:0,done:true,heading:pose.heading};
      const angle=aim(pose,target), stride=Math.min(remaining,visitor.speed*step);
      for (const turn of [0,.53,-.53,1.1,-1.1,1.56,-1.56]) {
        const heading=angle+turn;
        const x=pose.x+Math.sin(heading)*stride,z=pose.z-Math.cos(heading)*stride;
        if (blocked(x,z,radius) || occupied(state,x,z,player)) continue;
        pose.x=x;
        pose.z=z;
        return {moved:stride,done:false,heading};
      }
      return {moved:0,done:false,heading:angle};
    }

    function watch(places,active,player) {
      if (!active) {
        if (!watching) return;
        watching=false;
        for (const state of states) {
          if (state.task?.kind==='watch' && !state.pose.activity.endsWith('Leave')) leave(state);
        }
        return;
      }
      watching=true;
      for (const place of places) {
        if (reservations.has(place.id)) continue;
        let candidate=null, gap=12**2;
        for (const state of states) {
          const {pose}=state;
          if (state.task || state.pendingRelease) continue;
          if (player && distanceSquared(pose.x,pose.z,player.x,player.z)<1.45**2) continue;
          const d=distanceSquared(pose.x,pose.z,place.x,place.z);
          if (d>=gap || !clearPath(pose,place)) continue;
          gap=d;
          candidate=state;
        }
        if (!candidate) continue;
        // Split the path so slow walkers have time to reach the watching area.
        const from=candidate.pose;
        const half={x:(from.x+place.x)*.5,z:(from.z+place.z)*.5};
        assign(candidate,'watch',[half,place],{place});
        candidate.pose.activityPlace=place.id;
        reservations.set(place.id,candidate);
      }
    }

    function seatTransition(state,player,weight) {
      const {pose,task}=state;
      const {place,seat}=task;
      const x=place.x+(seat.x-place.x)*weight,z=place.z+(seat.z-place.z)*weight;
      // Protected anchors identify the seat of the bench itself. Only the
      // short sitting motion may enter that furniture, never a walking step.
      if ((!task.protectedSeat && blocked(x,z,radius)) || occupied(state,x,z,player)) return;
      pose.x=x;
      pose.z=z;
      pose.sit=weight;
    }

    function alternateExit(state,player) {
      const {pose,visitor,task}=state;
      const {x,z,dx,dz,length}=visitor;
      const along=(pose.x-x)*dx+(pose.z-z)*dz;
      for (const offset of [0,1,-1,2,-2]) {
        const d=clamp(along+offset,0,length);
        const target={x:x+dx*d,z:z+dz*d};
        if (!occupied(state,target.x,target.z,player) && clearPath(pose,target)) {
          task.points=[target];
          task.index=0;
          task.bestRemaining=Infinity;
          break;
        }
      }
      task.wait=0;
    }

    function tickTask(state,player) {
      const {task,pose}=state;
      task.age+=step;
      let moved=0,heading=pose.heading;
      const phase=pose.activity;
      const approach=phase.endsWith('Approach');
      const leaving=phase.endsWith('Leave')||phase==='return';
      if (phase==='benchLeave' && pose.sit>0) {
        heading=task.place.heading??pose.heading;
        seatTransition(state,player,Math.max(0,pose.sit-step*2.6));
      } else if (approach||leaving) {
        const target=task.points[task.index], route=stepTo(state,target,player);
        moved=route.moved;
        heading=route.heading;
        const remaining=Math.hypot(target.x-pose.x,target.z-pose.z);
        // Measure time without forward progress, even when sidestepping a blockage.
        if (remaining<task.bestRemaining-.06) {
          task.bestRemaining=remaining;
          task.wait=0;
        } else task.wait+=step;
        if (route.done) {
          task.index++;
          task.wait=0;
          task.bestRemaining=Infinity;
          if (task.index===task.points.length) {
            if (leaving) finishTask(state);
            else setPhase(state,{bench:'sit',coffee:'coffeeOrder',chat:'chatWait',watch:'watch'}[task.kind]);
          }
        } else if (approach && task.wait>8) {
          if (task.kind==='chat') endChat(state);
          else leave(state);
        } else if (leaving && task.wait>7) alternateExit(state,player);
      } else if (phase==='watch') {
        heading=task.place.heading;
      } else if (phase==='sit') {
        heading=task.place.heading??pose.heading;
        if (pose.sit<1) seatTransition(state,player,Math.min(1,pose.sit+step*2.6));
        if (task.age>5.8) leave(state);
      } else if (phase==='coffeeOrder'||phase==='coffeeDrink') {
        heading=task.place.heading??pose.heading;
        if (phase==='coffeeOrder' && task.age>1.4) {
          pose.hasCup=true;
          setPhase(state,'coffeeDrink');
        } else if (phase==='coffeeDrink' && task.age>5.2) leave(state);
      } else {
        heading=aim(pose,task.partner.pose);
        if (phase==='chatWait' && ['chatWait','chat'].includes(task.partner.pose.activity)) setPhase(state,'chat');
        if (phase==='chat' && task.age>4.8 || phase==='chatWait' && task.age>5.0) endChat(state);
      }
      if (leaving && task.place && clearedPlace(pose,task)) releasePlace(state,task.place);
      return {moved,heading};
    }

    function finishTick(state, moved, heading, player) {
      const {pose,visitor,task}=state;
      const phase=pose.activity, age=task?.age??0;
      if (state.pendingRelease && clearedPlace(pose,state.pendingRelease)) {
        releasePlace(state,state.pendingRelease.place);
        state.pendingRelease=null;
      }
      if (state.cupUntil && clock>=state.cupUntil) {
        pose.hasCup=false;
        state.cupUntil=null;
      }
      const walkingSip=state.cupUntil && (state.cupUntil-clock)%3.9>2.9;
      const sip=pose.hasCup && (phase==='coffeeDrink' && (age>.7 && age<1.9 || age>3.05 && age<4.25) || walkingSip);
      const chat=phase==='chat' ? (.32+.68*Math.max(0,Math.sin(age*3.6+task.voice*Math.PI))) : 0;
      const reach=phase==='coffeeOrder' ? clamp((age-.80)/.28,0,1) : 0;
      pose.orderReach+=(reach-pose.orderReach)*.13;
      pose.sip+=((sip?1:0)-pose.sip)*.11;
      pose.chat+=(chat-pose.chat)*.09;
      pose.speed=moved/step;
      pose.travel+=moved;
      const strideWeight=clamp(pose.speed/visitor.speed,0,1);
      pose.strideWeight+=(strideWeight-pose.strideWeight)*.1;
      pose.heading+=angleDelta(pose.heading,heading)*.115;
      let look=0;
      if (player && distanceSquared(pose.x,pose.z,player.x,player.z)<2.65**2 && phase!=='chat') {
        const toward=angleDelta(pose.heading,Math.atan2(player.x-pose.x,pose.z-player.z));
        look=clamp(toward,-.92,.92)*clamp((2.2-Math.abs(toward))/.65,0,1);
      }
      pose.lookYaw+=(look-pose.lookYaw)*.085;
    }

    function tick(state, player) {
      const {visitor,pose}=state;
      const {x,z,dx,dz,length,speed}=visitor;
      const along=(pose.x-x)*dx+(pose.z-z)*dz;
      const across=(pose.z-z)*dx-(pose.x-x)*dz;
      if ((state.direction>0 && along>=length-.04) || (state.direction<0 && along<=.04)) {
        state.direction*=-1;
        state.stall=0;
      }
      const sign=state.direction, fx=dx*sign, fz=dz*sign;
      const nearby=states.filter(other=>other!==state &&
        Math.abs(other.pose.x-pose.x)<range && Math.abs(other.pose.z-pose.z)<range);
      if (player && Math.abs(player.x-pose.x)<range && Math.abs(player.z-pose.z)<range) {
        nearby.push({pose:player,player:true});
      }
      let lateral=clamp((lane-sign*across)*2.8,-.85,.85);
      let pace=1;
      for (const other of nearby) {
        const a=other.pose.x-pose.x, b=other.pose.z-pose.z;
        const ahead=a*fx+b*fz, side=b*fx-a*fz;
        const fastPlayer=other.player && ((player?.speed||0)>2.0 || (player?.honk||0)>0);
        const lookRange=fastPlayer ? 4.4 : 1.8, sideRange=fastPlayer ? 1.55 : 1;
        if (ahead<-.43 || ahead>lookRange || Math.abs(side)>sideRange) continue;
        const facing=(Math.sin(other.pose.heading)*fx-Math.cos(other.pose.heading)*fz);
        if (!other.player && ahead>.35 && facing>.65) {
          if (Math.abs(side)<.48) pace=Math.min(pace,clamp((ahead-.4)/.65,.45,1));
          continue;
        }
        const strength=clamp((lookRange-ahead)/(fastPlayer?2.8:1.2),0,1)*clamp((sideRange-Math.abs(side))/(fastPlayer?.55:.5),0,1);
        // The separation needed to pass may exceed the remaining space on
        // the walker's right when someone is already standing in that lane.
        const sideOfRoute=side+sign*across;
        const preferred=(other.player ? sideOfRoute>.15 : side>.18) ? -1 : 1;
        lateral+=preferred*strength*(fastPlayer ? 2.35 : 1.55);
      }
      lateral=clamp(lateral,-1.8,1.8);

      // Sweep in fixed, short steps. Try the intended direction, closing
      // back toward the route if the detour meets a wall or another walker.
      const turn=Math.atan2(lateral,pace);
      const turns=[turn,turn*.5,0,.75,-.75,1.57,-1.57];
      const stride=speed*step*(.62+.38*pace);
      let moved=0, heading=Math.atan2(fx,-fz);
      for (const option of turns) {
        const forward=Math.cos(option)*stride, side=Math.sin(option)*stride;
        const nextAlong=clamp(along+sign*forward,0,length);
        const nextSide=clamp(across+sign*side,-.82,.82);
        const a=x+dx*nextAlong-dz*nextSide, b=z+dz*nextAlong+dx*nextSide;
        const d=distanceSquared(a,b,pose.x,pose.z);
        if (d<1e-8 || blocked(a,b,radius)) continue;
        if (nearby.some(other=>{
          const limit=other.player ? (radius+(player.radius??.30))**2 : visitorGap;
          const after=distanceSquared(a,b,other.pose.x,other.pose.z);
          return after<limit && after<=distanceSquared(pose.x,pose.z,other.pose.x,other.pose.z);
        })) continue;
        moved=Math.sqrt(d);
        heading=Math.atan2(a-pose.x,pose.z-b);
        pose.x=a;
        pose.z=b;
        if (forward>stride*.35) state.stall=0;
        break;
      }
      // In a genuinely one-person section, the blocked walker eventually
      // turns back. Yield at different times so pairs can leave in file.
      state.stall+=step;
      if (state.stall>1.05+(visitor.id%7)*.19 &&
          ((sign>0 && along>.12) || (sign<0 && along<length-.12))) {
        state.direction*=-1;
        state.stall=0;
      }
      finishTick(state,moved,heading,player);
    }

    return {
      update(dt,player) {
        elapsed+=clamp(dt,0,.25);
        while (elapsed+1e-10>=step) {
          clock+=step;
          for (const state of states) {
            nextErrand(state,player);
            if (!state.task) tick(state,player);
            else {
              const {moved,heading}=tickTask(state,player);
              finishTick(state,moved,heading,player);
            }
          }
          elapsed-=step;
        }
      },
      pose(visitor) { return byVisitor.get(visitor); },
      watch,
      blocked(x,z,otherRadius=.30,fromX,fromZ) {
        const limit=(radius+otherRadius)**2;
        const hasOrigin=Number.isFinite(fromX) && Number.isFinite(fromZ);
        return states.some(({pose})=>{
          const after=distanceSquared(x,z,pose.x,pose.z);
          if (after>=limit) return false;
          // A spawn or teleport can begin inside another walker. Permit
          // only outward movement for each body intersecting the new point.
          if (!hasOrigin) return true;
          const before=distanceSquared(fromX,fromZ,pose.x,pose.z);
          return before>=limit || after<=before;
        });
      }
    };
  }

  const api={catalog,entries,build,clearRetiredGround,retired,orbitFrame,orbitRotor,ridePose,track,targetAt,targetPositions,dishes,makeVisitors,visitorPose,createVisitorCrowd};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else root.ParkVenues=api;
})(typeof window!=='undefined' ? window : globalThis);
