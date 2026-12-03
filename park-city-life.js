// Ambient city actors follow short, mapped paths. They do not enter the player simulation.
(function (root) {
  'use strict';
  const mod=(a,b)=>((a%b)+b)%b;

  function route(points) {
    if (!Array.isArray(points) || points.length<2 ||
        points.some(point=>!Array.isArray(point) || point.length!==2 || !point.every(Number.isFinite))) return null;
    const legs=[];
    let length=0;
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
      const part=legs.find(leg=>goal<=leg.from+leg.span)||legs.at(-1), u=(goal-part.from)/part.span;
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
    return {length,at,closest};
  }

  function create(districts, starts) {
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
              offset:seed+spacing*index+(type==='tram'&&lane ? 72 : 0)});
          }
        });
      }
      populate(data.tracks,'tram',1,0,7.2,38);
      populate(data.roads,'car',3,-45,10.4,28);
      populate(data.walks,'person',3,-17,1.35,17);
      scenes.push({id,x,z,actors});
    }
    if(!scenes.length)return null;
    let active=null,startTime=0;
    return {
      frame(time,x,z) {
        const scene=scenes.find(scene=>Math.hypot(x-scene.x,z-scene.z)<250);
        if(scene!==active){active=scene;startTime=time;}
        if(!active)return {district:null,actors:[]};
        const people=[];
        for(const actor of active.actors) {
          const {path,type,id,variant,speed}=actor;
          const travel=(time-startTime)*speed, walk=type==='person';
          const distance=mod(actor.offset+travel,path.length*(walk?2:1));
          const reverse=distance>path.length;
          const pose=path.at(reverse?path.length*2-distance:distance);
          if(Math.hypot(pose.x-x,pose.z-z)>(walk?95:178))continue;
          const opacity=walk?1:Math.max(0,Math.min(1,(Math.min(distance,path.length-distance)-6)/14));
          if(!opacity)continue;
          people.push({...pose,type,id,variant,color:id%3,heading:pose.heading+(reverse?Math.PI:0),
            opacity,travel:travel+id*.43,strideWeight:.62,lookYaw:.11*Math.sin(travel*.3+id)});
        }
        return {district:active.id,actors:people};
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
      for(let z=-5.7;z<6.;z+=1.46)tram.box(side*1.231,1.91,z,.018,.98,1.18,dark,8);
      for(const z of [-4.18,-.34,4.35]) {
        tram.box(side*1.251,.82,z,.022,2.12,.93,[.63,.65,.60]);
        tram.box(side*1.266,1.86,z,.015,.96,.79,dark,8);
        tram.box(side*1.279,.87,z,.013,1.95,.044,steel);
        tram.box(side*1.262,.87,z,.018,.10,.95,steel,2);
      }
      for(const z of [-4.6,-3.45,3.43,4.58])wheel(tram,side*.77,z,.41,.19);
    }
    for(const side of [-1,1]) {
      const z=side*6.666;
      tram.box(0,1.94,z,1.90,1.02,.047,dark,8);
      tram.box(0,1.98,z+side*.03,.062,.92,.026,cream);
      tram.box(0,.65,z,2.24,.19,.16,steel);
      tram.box(0,2.76,z+side*.04,.86,.22,.034,[.21,.23,.20]);
      for(const x of [-.70,.70])tram.box(x,1.22,z,.23,.19,.09,side<0?bright:[.78,.12,.08],2);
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
      for (const x of [-.77,.77])modern.box(x,.94,direction+side*.24,.34,.15,.043,side<0?bright:[.75,.14,.10],2);
      for (let z=-5.4;z<5.6;z+=1.36) {
        modern.box(side*1.249,1.69,z,.025,.99,1.20,[.17,.27,.32],8);
      }
      for (const z of [-4.26,.14,4.24]) {
        modern.box(side*1.267,.64,z,.027,2.04,1.07,[.19,.25,.28]);
        modern.box(side*1.286,1.04,z,.011,1.38,.86,[.29,.40,.43],8);
        modern.box(side*1.30,1.02,z,.014,1.68,.039,pale);
      }
      for (const z of [-4.35,-3.22,3.24,4.33])wheel(modern,side*.77,z,.38,.20);
    }
    collector(modern);
    const cars=[[.65,.69,.68],[.20,.32,.41],[.58,.22,.19]].map((body,index)=>{
      const g=new Geometry(), width=1.77+index*.034, h=index===1?.60:.49;
      g.box(0,.29,0,width,.46,4.27,body,2);
      g.box(0,.24,0,width*.99,.16,4.15,steel,1);
      const low=width*.42, high=width*.35, roof=.73+h;
      g.quad([-low,.73,-1.12],[low,.73,-1.12],[high,roof,-.65],[-high,roof,-.65],dark,8);
      g.quad([low,.73,1.17],[-low,.73,1.17],[-high,roof,.87],[high,roof,.87],dark,8);
      g.box(0,roof,.113,high*2+.06,.083,1.58,body,2);
      for(const x of [-1,1]){
        g.quad([x*low,.73,1.17],[x*low,.73,-1.12],[x*high,roof,-.65],[x*high,roof,.87],dark,8);
        g.box(x*width*.409,.75,.19,.07,h,.12,body,2);
        g.box(x*width*.493,.86,-.90,.24,.14,.29,body,2);
        for(const z of [-1.25,1.21])wheel(g,x*width*.432,z,.305,.21);
        g.box(x*.61,.53,-2.14,.33,.13,.048,bright,2);
        g.box(x*.65,.55,2.14,.27,.15,.046,[.73,.14,.093],2);
      }
      g.box(0,.38,-2.159,.75,.16,.03,steel,1);
      g.box(0,.38,2.159,.45,.116,.03,[.82,.81,.75]);
      return pack(g);
    });
    return {trams:[pack(tram),pack(modern)],cars};
  }

  const api={route,create,build};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.ParkCityLife=api;
})(typeof window!=='undefined'?window:globalThis);
