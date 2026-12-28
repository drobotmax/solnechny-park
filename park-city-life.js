// City traffic and its collision footprints share the same route poses.
(function (root) {
  'use strict';
  const mod=(a,b)=>((a%b)+b)%b;
  const bodies={car:[.99,2.18],tram:[1.30,6.73],person:[.32,.32]};
  const bodyReach={car:Math.hypot(...bodies.car),tram:Math.hypot(...bodies.tram),person:bodies.person[0]};

  function clearance(actor, probes) {
    const [width,length]=bodies[actor.type];
    const c=Math.cos(actor.heading), s=Math.sin(actor.heading);
    let nearest=Infinity;
    for (const {x,z,radius} of probes) {
      const dx=x-actor.x, dz=z-actor.z;
      if (actor.type==='person') {
        nearest=Math.min(nearest,Math.hypot(dx,dz)-width-radius);
      } else {
        const u=Math.abs(dx*c+dz*s)-width, v=Math.abs(dz*c-dx*s)-length;
        const distance=Math.hypot(Math.max(0,u),Math.max(0,v))+Math.min(0,Math.max(u,v));
        nearest=Math.min(nearest,distance-radius);
      }
    }
    return nearest;
  }

  function relative(actor, probe) {
    const dx=probe.x-actor.x, dz=probe.z-actor.z;
    const cos=Math.cos(actor.heading), sin=Math.sin(actor.heading);
    return {x:dx*cos+dz*sin,z:dz*cos-dx*sin};
  }

  function crossesCircle(a,b,x,z,radius) {
    const dx=b.x-a.x,dz=b.z-a.z, span=dx*dx+dz*dz;
    const fraction=span ? Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/span)) : 0;
    return (a.x+dx*fraction-x)**2+(a.z+dz*fraction-z)**2 < (radius-1e-6)**2;
  }

  function crossesBox(a,b,width,length) {
    let first=0,last=1;
    for (const [start,end,half] of [[a.x,b.x,width],[a.z,b.z,length]]) {
      const step=end-start;
      if (step===0) {
        if (Math.abs(start)>=half) return false;
        continue;
      }
      const low=(-half-start)/step,high=(half-start)/step;
      first=Math.max(first,Math.min(low,high));
      last=Math.min(last,Math.max(low,high));
      if (first>=last) return false;
    }
    return true;
  }

  function sweptProbe(actor, previousActor,probe,from) {
    const a=relative(previousActor,from), b=relative(actor,probe), r=probe.radius;
    const [width,length]=bodies[actor.type];
    if (actor.type==='person') return crossesCircle(a,b,0,0,width+r);
    if (Math.min(a.x,b.x)>=width+r || Math.max(a.x,b.x)<=-width-r ||
        Math.min(a.z,b.z)>=length+r || Math.max(a.z,b.z)<=-length-r) return false;
    // A disk swept against a box sees the side strips and four rounded corners.
    if (crossesBox(a,b,width+r,length) || crossesBox(a,b,width,length+r)) return true;
    return [-width,width].some(x=>[-length,length].some(z=>crossesCircle(a,b,x,z,r)));
  }

  function blocksMotion(actor,probes,previous,previousActor=actor) {
    const after=clearance(actor,probes);
    if (after<0) return after<Math.min(0,clearance(previousActor,previous))-1e-6;
    return probes.some((probe,i)=>sweptProbe(actor,previousActor,probe,previous[i])) &&
      clearance(previousActor,previous)>=0;
  }

  function blocked(actors, probes, previous) {
    let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
    for (const samples of [probes,previous]) {
      for (const {x,z,radius} of samples) {
        left=Math.min(left,x-radius);
        right=Math.max(right,x+radius);
        top=Math.min(top,z-radius);
        bottom=Math.max(bottom,z+radius);
      }
    }
    return actors.some(actor=>{
      const {x,z}=actor, reach=bodyReach[actor.type];
      return x>=left-reach && x<=right+reach && z>=top-reach && z<=bottom+reach &&
        blocksMotion(actor,probes,previous);
    });
  }

  function route(points) {
    if (!Array.isArray(points) || points.length<2 ||
        points.some(point=>!Array.isArray(point) || point.length!==2 || !point.every(Number.isFinite))) return null;
    const legs=[];
    let length=0;
    const xs=points.map(point=>point[0]), zs=points.map(point=>point[1]);
    const left=Math.min(...xs), right=Math.max(...xs), top=Math.min(...zs), bottom=Math.max(...zs);
    for (let i=1;i<points.length;i++) {
      const [x,z]=points[i-1],[endX,endZ]=points[i];
      const dx=endX-x,dz=endZ-z,span=Math.hypot(dx,dz);
      if(span<.06)continue;
      legs.push({x,z,dx,dz,span,from:length,heading:Math.atan2(dx,-dz)});
      length+=span;
    }
    if(length<15)return null;
    function at(distance) {
      const goal=Math.max(0,Math.min(length,distance));
      let first=0,last=legs.length-1;
      while (first<last) {
        const middle=(first+last)>>1, leg=legs[middle];
        if (goal<=leg.from+leg.span) last=middle;
        else first=middle+1;
      }
      const part=legs[first], u=(goal-part.from)/part.span;
      return {x:part.x+part.dx*u,z:part.z+part.dz*u,heading:part.heading};
    }
    function closest(x,z) {
      let nearest=0,best=Infinity;
      for (const leg of legs) {
        const u=Math.max(0,Math.min(1,((x-leg.x)*leg.dx+(z-leg.z)*leg.dz)/leg.span**2));
        const distance=(x-leg.x-leg.dx*u)**2+(z-leg.z-leg.dz*u)**2;
        if(distance<best){best=distance;nearest=leg.from+leg.span*u;}
      }
      return nearest;
    }
    function near(x,z,reach) {
      return x>=left-reach && x<=right+reach && z>=top-reach && z<=bottom+reach;
    }
    return {length,at,closest,near};
  }

  function poseAt(actor, elapsed) {
    const {path,type,id,variant,speed,offset}=actor;
    const walk=type==='person', travel=(elapsed-actor.wait)*speed;
    const distance=mod(offset+travel,actor.period ?? path.length*(walk?2:1));
    const reverse=walk && distance>path.length;
    const pose=path.at(reverse?path.length*2-distance:distance);
    const opacity=walk?1:Math.max(0,Math.min(1,(Math.min(distance,path.length-distance)-6)/14));
    if (type==='tram') {
      const back=path.at(distance-4.25), front=path.at(distance+4.25);
      pose.heading=Math.atan2(front.x-back.x,back.z-front.z);
    }
    return {...pose,type,id,variant,color:id%6,heading:pose.heading+(reverse?Math.PI:0),
      opacity,travel:travel+id*.43,strideWeight:.62,lookYaw:.11*Math.sin(travel*.3+id)};
  }

  function create(districts, starts, tramRoutes) {
    const scenes=[];
    for (const [id,data] of Object.entries(districts||{})) {
      const start=starts.get(id);
      if (!start || !data) continue;
      const [x,z,heading]=start, actors=[];
      function populate(routes,type,perPath,spacing,speed,look) {
        (Array.isArray(routes)?routes:[]).slice(0,4).forEach((points,lane)=>{
          const path=route(points);
          if(!path)return;
          const seed=path.closest(x+Math.sin(heading)*look,z-Math.cos(heading)*look);
          for(let index=0;index<perPath;index++){
            const id=actors.length+lane*11;
            actors.push({path,type,id,variant:type==='tram'?(lane+scenes.length)%2:0,speed:speed*(1+.045*(id%3-1)),
              offset:seed+spacing*index+(type==='tram'&&lane ? 72 : 0),wait:0});
          }
        });
      }
      const isKrasnaya = id==='city-krasnaya' || id==='city-teatralnaya' || id==='city-alexandrovsky';
      function shiftRoute(points, offset, reverse) {
        const shifted=points.map((pt,i)=>{
          const prev=points[Math.max(0,i-1)], next=points[Math.min(points.length-1,i+1)];
          const dx=next[0]-prev[0], dz=next[1]-prev[1], len=Math.hypot(dx,dz)||1;
          return [pt[0]-dz/len*offset, pt[1]+dx/len*offset];
        });
        return reverse ? shifted.reverse() : shifted;
      }
      if (!tramRoutes) populate(data.tracks,'tram',1,0,7.2,38);
      const roadRoutes=Array.isArray(data.roads)?[...data.roads]:[];
      if (isKrasnaya && roadRoutes.length) {
        const base=roadRoutes[0];
        if (id==='city-alexandrovsky') {
          roadRoutes[0]=shiftRoute(base, -8.5, false);
          roadRoutes.push(shiftRoute(base, -12.5, true));
          roadRoutes.push(shiftRoute(base, 35.5, false));
          roadRoutes.push(shiftRoute(base, 39.0, true));
        } else {
          roadRoutes.push(shiftRoute(base, 3.6, true));
        }
      }
      populate(roadRoutes,'car',isKrasnaya?7:3,isKrasnaya?-28:-45,isKrasnaya?10.8:10.4,28);
      populate(data.walks,'person',isKrasnaya?6:3,isKrasnaya?-13:-17,1.35,17);
      scenes.push({id,x,z,actors});
    }
    const lines=[];
    let tramId=1000;
    for (const {points,seed,spacing} of Array.isArray(tramRoutes)?tramRoutes:[]) {
      const path=route(points);
      if (!path || !Number.isFinite(seed) || !Number.isFinite(spacing) || spacing<30) continue;
      const count=Math.ceil(path.length/spacing), period=count*spacing, trams=[];
      for (let i=0;i<count;i++) {
        const id=tramId++;
        trams.push({path,type:'tram',id,variant:id%2,speed:8.5,offset:seed+i*spacing,period,wait:0});
      }
      lines.push({path,trams});
    }
    if(!scenes.length && !lines.length)return null;
    let startTime,previousTime;
    return {
      frame(time,x,z,probes=[],ready) {
        const nearby=scenes.filter(scene=>Math.hypot(x-scene.x,z-scene.z)<250)
          .sort((a,b)=>Math.hypot(x-a.x,z-a.z)-Math.hypot(x-b.x,z-b.z));
        const district=nearby[0]?.id ?? null, actors=[];
        startTime ??= time;
        const dt=Math.max(0,time-(previousTime??time));
        previousTime=time;
        function sample(actor, elapsed) {
          let pose=poseAt(actor,elapsed);
          const reach=Math.hypot(pose.x-x,pose.z-z);
          const viewRadius=actor.type==='person'?95:185;
          if (!pose.opacity || reach>viewRadius || ready && !ready(pose.x,pose.z,pose.type)) return;
          if (dt && reach<bodies[pose.type][1]+3 && probes.length) {
            const before=poseAt(actor,elapsed-dt);
            if (before.opacity && blocksMotion(pose,probes,probes,before) &&
                (!ready || ready(before.x,before.z,before.type))) {
              actor.wait+=dt;
              pose=before;
            }
          }
          actors.push(pose);
        }
        for (const scene of nearby) {
          scene.startTime ??= time;
          for (const actor of scene.actors) sample(actor,time-scene.startTime);
        }
        for (const {path,trams} of lines) {
          if (path.near(x,z,185)) for (const tram of trams) sample(tram,time-startTime);
        }
        return {district,actors};
      }
    };
  }

  function build(Geometry) {
    const steel=[.19,.23,.23], rubber=[.081,.089,.092], bright=[.94,.90,.70], dark=[.12,.18,.21];
    function pack(g){return {data:new Float32Array(g.data),n:g.data.length/10};}
    function wheel(g,x,z,r,width){
      g.beam([x-width/2,r,z],[x+width/2,r,z],r,rubber,1,10);
      g.beam([x-width*.55,r,z],[x+width*.55,r,z],r*.49,[.35,.38,.38],2,10);
      for(const side of [-1,1]) {
        for(const [w,radius,color] of [[.5,r,rubber],[.55,r*.49,[.35,.38,.38]]]){
          const center=[x+side*width*w,r,z];
          for(let i=0;i<10;i++){
            const a=i*Math.PI*.2,b=(i+1)*Math.PI*.2;
            g.tri(center,[center[0],r+radius*Math.cos(a),z+side*radius*Math.sin(a)],
              [center[0],r+radius*Math.cos(b),z+side*radius*Math.sin(b)],color,2);
          }
        }
      }
    }
    function collector(g) {
      for(const s of [-1,1]){
        g.beam([s*.31,3.41,1.28],[s*.27,4.29,-.16],.042,steel,2);
        g.beam([s*.27,4.29,-.16],[s*.20,5.17,.77],.034,steel,2);
      }
      g.beam([-.67,5.17,.77],[.67,5.17,.77],.032,steel,2);
    }
    const tram=new Geometry(), cream=[.84,.81,.68], red=[.59,.119,.108];
    tram.box(0,.41,0,2.4,.34,13.2,steel,1);
    tram.box(0,.75,0,2.49,.94,13.3,red,2);
    tram.box(0,1.69,0,2.45,1.44,13.2,cream);
    tram.box(0,3.10,0,2.33,.23,13.26,[.71,.69,.60]);
    tram.box(0,3.32,0,2.14,.11,12.95,cream);
    for (const side of [-1,1]) {
      for(let z=-5.7;z<6.;z+=1.46)tram.box(side*1.231,1.91,z,.018,.98,1.18,dark,83);
      for(const z of [-4.18,-.34,4.35]) {
        tram.box(side*1.251,.82,z,.022,2.12,.93,[.63,.65,.60]);
        tram.box(side*1.266,1.86,z,.015,.96,.79,dark,83);
        tram.box(side*1.279,.87,z,.013,1.95,.044,steel);
        tram.box(side*1.262,.87,z,.018,.10,.95,steel,2);
      }
      for(const z of [-4.6,-3.45,3.43,4.58])wheel(tram,side*.77,z,.41,.19);
    }
    for(const side of [-1,1]) {
      const z=side*6.666;
      tram.box(0,1.94,z,1.90,1.02,.047,dark,83);
      tram.box(0,1.98,z+side*.03,.062,.92,.026,cream);
      tram.box(0,.65,z,2.24,.19,.16,steel);
      tram.box(0,2.76,z+side*.04,.86,.22,.034,[.21,.23,.20]);
      for(const x of [-.70,.70])tram.box(x,1.22,z,.23,.19,.09,side<0?bright:[.78,.12,.08],side<0?81:82);
    }
    collector(tram);
    const modern=new Geometry(), blue=[.18,.40,.56], pale=[.68,.78,.77], glass=[.085,.15,.19];
    modern.box(0,.30,0,2.38,.31,12.42,steel,1);
    modern.box(0,.60,0,2.50,1.11,12.20,blue,2);
    modern.box(0,1.66,0,2.47,1.21,12.18,glass);
    modern.box(0,2.88,0,2.47,.24,12.07,pale);
    modern.box(0,3.12,.28,2.13,.19,11.31,blue);
    modern.box(0,3.28,.61,1.66,.08,4.57,steel,2);
    for (const side of [-1,1]) {
      const direction=side*6.10;
      modern.box(0,.39,direction,2.21,.40,.51,blue,2);
      modern.box(0,1.0,direction,2.24,1.70,.47,pale);
      modern.quad([-1.07,1.23,direction+side*.24],[1.07,1.23,direction+side*.24],
        [.99,2.72,direction-side*.04],[-.99,2.72,direction-side*.04],glass,8);
      modern.box(0,2.90,direction,2.15,.22,.35,blue);
      modern.box(0,2.40,direction+side*.12,.91,.20,.045,[.30,.26,.16]);
      for (const x of [-.77,.77])modern.box(x,.94,direction+side*.24,.34,.15,.043,side<0?bright:[.75,.14,.10],side<0?81:82);
      for (let z=-5.4;z<5.6;z+=1.36) {
        modern.box(side*1.249,1.69,z,.025,.99,1.20,[.17,.27,.32],83);
      }
      for (const z of [-4.26,.14,4.24]) {
        modern.box(side*1.267,.64,z,.027,2.04,1.07,[.19,.25,.28]);
        modern.box(side*1.286,1.04,z,.011,1.38,.86,[.29,.40,.43],83);
        modern.box(side*1.30,1.02,z,.014,1.68,.039,pale);
      }
      for (const z of [-4.35,-3.22,3.24,4.33])wheel(modern,side*.77,z,.38,.20);
    }
    collector(modern);
    const carSpecs=[
      {body:[.65,.69,.68],kind:'sedan',w:1.77,h:.49},
      {body:[.20,.32,.41],kind:'suv',w:1.83,h:.62},
      {body:[.58,.22,.19],kind:'sedan',w:1.79,h:.49},
      {body:[.86,.71,.18],kind:'taxi',w:1.78,h:.50},
      {body:[.84,.85,.83],kind:'hatch',w:1.76,h:.53},
      {body:[.79,.82,.83],kind:'van',w:1.88,h:.94}
    ];
    const cars=carSpecs.map((spec)=>{
      const {body,kind,w:width,h}=spec;
      const g=new Geometry(), isVan=kind==='van', isHatch=kind==='hatch'||kind==='suv';
      const chrome=[.78,.82,.85], trim=[.14,.16,.18], redLed=[.88,.11,.08], plate=[.92,.93,.89];
      // Lower chassis, sills, and sculpted front/rear bumpers
      g.box(0,.22,0,width*.98,.14,4.18,trim,1);
      g.box(0,.33,0,width,isVan?.54:.44,4.24,body,2);
      g.box(0,.26,-2.12,width*.98,.20,.16,trim,1);
      g.box(0,.27,2.12,width*.98,.20,.16,trim,1);
      // Hood contour and trunk lip
      if(!isVan){
        g.box(0,.76,-1.56,width*.86,.06,.98,body,2);
        if(!isHatch) g.box(0,.77,1.62,width*.88,.06,.84,body,2);
      }
      // Front radiator grille with chrome surround + lower intake
      g.box(0,.49,-2.155,width*.46,.17,.04,trim,1);
      g.box(0,.575,-2.165,width*.48,.025,.03,chrome,2);
      g.box(0,.405,-2.165,width*.48,.025,.03,chrome,2);
      g.box(0,.30,-2.17,width*.56,.09,.03,[.07,.08,.09],1);
      // Greenhouse (angled windshield, rear glass, tinted side windows, roof)
      const low=width*.425, high=width*(isVan?.40:.345), belt=isVan?.83:.74, roof=belt+h;
      const fBot=isVan?-1.62:-1.14, fTop=isVan?-1.34:-.64;
      const rBot=isVan?1.98:isHatch?1.64:1.18, rTop=isVan?1.86:isHatch?1.36:.88;
      g.quad([-low,belt,fBot],[low,belt,fBot],[high,roof,fTop],[-high,roof,fTop],dark,8);
      g.quad([low,belt,rBot],[-low,belt,rBot],[-high,roof,rTop],[high,roof,rTop],dark,8);
      g.box(0,roof,(fTop+rTop)/2,high*2+.06,.078,rTop-fTop+.08,body,2);
      // Rear full-width LED accent strip (modern look) + third brake light
      if(!isVan) g.box(0,.61,2.145,width*.72,.042,.038,redLed,82);
      g.box(0,roof-.06,rTop+.04,.42,.036,.04,redLed,82);
      for(const x of [-1,1]){
        // Side glass, A/B/C pillars, side mirrors, door handles, wheel arches
        g.quad([x*low,belt,rBot],[x*low,belt,fBot],[x*high,roof,fTop],[x*high,roof,rTop],dark,8);
        g.box(x*width*.412,belt+.02,.16,.065,h,.11,trim,1);
        g.box(x*width*.415,belt+.02,fBot+.08,.055,h*.85,.08,body,2);
        if(isVan) g.box(x*width*.412,belt+.02,1.12,.065,h*.92,.13,body,2);
        // Side mirrors on stalks
        g.box(x*width*.48,.81,isVan?-1.42:-.92,.14,.045,.06,trim,1);
        g.box(x*width*.54,.84,isVan?-1.40:-.90,.16,.11,.22,body,2);
        // Door handles & lower chrome trim
        g.box(x*width*.506,.66,-.18,.025,.032,.14,chrome,2);
        g.box(x*width*.506,.66,.68,.025,.032,.14,chrome,2);
        g.box(x*width*.504,.34,0,.02,.03,2.15,trim,1);
        for(const z of [-1.25,1.21]){
          wheel(g,x*width*.435,z,.315,.22);
          g.box(x*width*.485,.54,z,.05,.05,.72,trim,1);
        }
        // Main LED headlights + lower fog lamps
        g.box(x*.61,.54,-2.145,.36,.12,.05,bright,81);
        g.box(x*.67,.31,-2.165,.18,.065,.04,bright,81);
        // Rear LED tail lights + twin exhaust pipes
        g.box(x*.64,.59,2.145,.34,.13,.05,redLed,82);
        g.box(x*.46,.22,2.15,.085,.065,.08,chrome,2);
      }
      if(kind==='taxi'){
        g.box(0,roof+.085,.02,.46,.13,.22,[.95,.82,.26],81);
        for(const x of [-1,1]) g.box(x*width*.508,.54,.02,.022,.10,1.65,[.16,.17,.16],2);
      }
      if(kind==='suv'||kind==='hatch'){
        for(const x of [-.48,.48]) g.box(x,roof+.06,(fTop+rTop)/2,.045,.045,(rTop-fTop)*.82,steel,2);
      }
      if(isVan){
        g.box(0,.52,-2.155,width*.72,.20,.03,[.18,.21,.22],1);
        for(const x of [-1,1]) g.box(x*width*.506,.52,.04,.02,.18,3.6,[.22,.36,.52],2);
      }
      // Front and rear license plates
      g.box(0,.37,-2.175,.52,.11,.025,plate,2);
      g.box(0,.41,2.17,.52,.115,.025,plate,2);
      return pack(g);
    });
    return {trams:[pack(tram),pack(modern)],cars};
  }

  const api={route,create,build,blocked};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.ParkCityLife=api;
})(typeof window!=='undefined'?window:globalThis);
