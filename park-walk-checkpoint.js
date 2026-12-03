// A walking save resumes purchased transport without calling the purchase path.
(function (root) {
  'use strict';
  const Challenges = typeof module !== 'undefined' && module.exports ? require('./park-challenges.js') : root.ParkChallenges;
  const Photo = typeof module !== 'undefined' && module.exports ? require('./park-photo.js') : root.ParkPhoto;
  const Venues = typeof module !== 'undefined' && module.exports ? require('./park-venues.js') : root.ParkVenues;

  const bounds={minX:-541.554,maxX:481.246,minZ:-607.097,maxZ:752.503};
  const terminalModes=new Set(['walk','drive','bike','scooter','sail','train','carousel','attraction','cafe','gallery','fish']);
  const deck=[[-.4,0],[.4,0],[0,-.4],[0,.4],[-.8,0],[.8,0],[0,-.8],[0,.8]];
  const groundOffsets=[...deck,...[1.2,1.8,2.4,3.2,4].flatMap(radius=>
    Array.from({length:8},(_,i)=>[radius*Math.cos(i*Math.PI/4),radius*Math.sin(i*Math.PI/4)]))];
  const number=(value, fallback=0, max=Number.MAX_SAFE_INTEGER)=>
    Number.isFinite(value) ? Math.max(0,Math.min(max,value)) : fallback;
  const count=(value,max)=>Math.floor(number(value,0,max));
  const name=value=>typeof value==='string'&&value.length<=100 ? value : null;
  const angle=value=>Math.atan2(Math.sin(value),Math.cos(value));

  function safePose(data,limits) {
    if (!data || ![data.x,data.z,data.heading].every(Number.isFinite) ||
        data.x<limits.minX || data.x>limits.maxX || data.z<limits.minZ || data.z>limits.maxZ) return null;
    return {x:data.x,z:data.z,heading:angle(data.heading)};
  }

  function take(outing,car,cam,environment={}) {
    const s=outing.state, mode=s.mode, vehicle=outing.checkpointVehicle();
    return {version:1,money:s.money,caught:s.caught,hotDogs:s.hotDogs,club:outing.club.snapshot(),
      place:name(environment.place),preset:name(environment.preset),
      position:{x:car.x,z:car.z,heading:car.heading},mode,vehicle,
      fallback:outing.checkpointFallback(mode,vehicle),
      camera:{yaw:cam.yaw,orbit:cam.orbit,pitch:cam.pitch,dist:cam.dist,top:cam.top},
      route:{...outing.route},hunt:{phase:s.hunt.phase,picked:[...s.hunt.picked]},
      delivery:{...s.delivery},photo:{...s.photo},race:{best:s.race.best,paid:s.race.paid},
      chase:{wins:s.chase.wins},snack:{time:s.snackTime,id:s.snack?.id??null},
      evening:number(environment.clock?.time?.()),destination:name(environment.destination),
      eveningTurn:Number.isInteger(environment.eveningTurn) ? environment.eveningTurn : -1};
  }

  function restoreObjectives(outing,data) {
    const s=outing.state;
    if (data.route) {
      const started=data.route.started===true;
      Object.assign(outing.route,{started,completed:started ? count(data.route.completed,outing.routeLength) : 0});
    }
    if (data.hunt) {
      const incoming=Array.isArray(data.hunt.picked) ? data.hunt.picked.slice(0,Challenges.mushrooms.length) : [];
      const picked=[...new Set(incoming.filter(i=>Number.isInteger(i) && i>=0 && i<Challenges.mushrooms.length))];
      const active=['search','return'].includes(data.hunt.phase);
      s.hunt.picked.splice(0,s.hunt.picked.length,...picked);
      s.hunt.phase=active ? picked.length===Challenges.mushrooms.length ? 'return' : 'search' : 'idle';
    }
    if (data.delivery) {
      const remaining=number(data.delivery.remaining,0,30);
      const phase=data.delivery.phase==='carrying' && remaining>0 ? 'carrying' :
        data.delivery.phase==='pickup' ? 'pickup' : 'idle';
      Object.assign(s.delivery,{phase,remaining:phase==='carrying' ? remaining : 0});
    }
    if (data.photo) {
      const completed=count(data.photo.completed,Photo.tasks.length);
      Object.assign(s.photo,{completed,active:completed<Photo.tasks.length && data.photo.active===true,
        time:number(data.photo.time,0,3600)});
    }
    if (data.race) {
      if (Number.isFinite(data.race.best) && data.race.best>0 && data.race.best<=3600) s.race.best=data.race.best;
      s.race.paid=data.race.paid===true;
    }
    if (data.chase) s.chase.wins=count(data.chase.wins);
    if (data.snack) {
      s.snackTime=number(data.snack.time,0,30);
      s.snack=Venues.dishes.find(dish=>dish.id===data.snack.id)||null;
    }
  }

  function restoreCamera(cam, data) {
    if (!data) return;
    if (Number.isFinite(data.yaw)) cam.yaw=angle(data.yaw);
    if (Number.isFinite(data.orbit)) cam.orbit=angle(data.orbit);
    if (Number.isFinite(data.pitch)) cam.pitch=Math.max(-1.1,Math.min(1.25,data.pitch));
    if (Number.isFinite(data.dist)) cam.dist=Math.max(1.65,Math.min(32,data.dist));
    if (typeof data.top==='boolean') cam.top=data.top;
  }

  function walkNear(outing,point,limits,offsets) {
    if (!point) return false;
    if (outing.restoreCheckpointWalk(point)) return true;
    return offsets.some(([x,z])=>{
      const pose=safePose({...point,x:point.x+x,z:point.z+z},limits);
      return pose && outing.restoreCheckpointWalk(pose);
    });
  }

  function restore(outing,car,cam,data,environment={},restorePosition=true) {
    if (!data || typeof data!=='object' || data.version!==1) return false;
    const s=outing.state, limits=environment.bounds||bounds;
    s.money=count(number(data.money,s.money));
    s.caught=count(number(data.caught,s.caught));
    s.hotDogs=count(number(data.hotDogs,s.hotDogs));
    if (data.club) outing.club.restore(data.club);
    restoreObjectives(outing,data);
    if (Number.isFinite(data.evening)) environment.clock?.restore?.(number(data.evening,0,86400));

    if (restorePosition) {
      const pose=safePose(data.position,limits), fallback=safePose(data.fallback,limits);
      const mode=terminalModes.has(data.mode) ? data.mode : 'walk';
      const nearCar=pose && s.roadCars?.some(vehicle=>Math.hypot(pose.x-vehicle.x,pose.z-vehicle.z)<3);
      const offsets=data.world==='city' || nearCar ? groundOffsets : deck;
      const resumed=pose && data.vehicle?.mode===mode && outing.restoreCheckpointVehicle(data.vehicle,pose);
      if (!resumed) {
        if (mode==='walk') walkNear(outing,pose,limits,offsets);
        else if (!walkNear(outing,fallback,limits,offsets)) walkNear(outing,pose,limits,offsets);
      }
      restoreCamera(cam,data.camera);
      environment.setNavigation?.(name(data.destination),Number.isInteger(data.eveningTurn) ?
        Math.max(-1,Math.min(20,data.eveningTurn)) : -1);
    }
    return true;
  }

  const api={take,restore};
  if (typeof module!=='undefined'&&module.exports) module.exports=api;
  else root.ParkWalkCheckpoint=api;
})(typeof window!=='undefined'?window:globalThis);
