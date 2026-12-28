// On-foot exploration and activities share the park's current actor pose.
(function (root) {
  'use strict';

  const Train = typeof module !== 'undefined' && module.exports ? require('./park-avenue-train.js') : root.ParkAvenueTrain;
  const Safari = typeof module !== 'undefined' && module.exports ? require('./park-safari-avenue.js') : root.ParkSafariAvenue;
  const CentralAlley = typeof module !== 'undefined' && module.exports ? require('./park-central-alley.js') : root.ParkCentralAlley;
  const Challenges = typeof module !== 'undefined' && module.exports ? require('./park-challenges.js') : root.ParkChallenges;
  const Photo = typeof module !== 'undefined' && module.exports ? require('./park-photo.js') : root.ParkPhoto;
  const Venues = typeof module !== 'undefined' && module.exports ? require('./park-venues.js') : root.ParkVenues;
  const Waterfront = typeof module !== 'undefined' && module.exports ? require('./park-house-surroundings.js') : root.ParkHouseSurroundings;
  const Skating = typeof module !== 'undefined' && module.exports ? require('./park-skating.js') : root.ParkSkating;
  const TAU = Math.PI * 2;
  const HOT_DOG = 120, RIDE_TICKET = 80, TRAIN_TICKET = 60, CART_RENTAL = 100;
  const WALK_RADIUS = .29, CART_RADIUS = .59, CART_AXLE = .73;
  const WALK_SPEED = 2.4, SPRINT_SPEED = 4.9, WALK_ACCELERATION = 15, WALK_BRAKE = 28;
  const landHandling = {
    cart:{paved:7.4,rough:3.9,reverse:2.5,turn:1.75},
    bike:{paved:5.8,rough:3.8,reverse:1.35,turn:2.1},
    scooter:{paved:6.7,rough:2.8,reverse:1.28,turn:2.1},
    car:{road:13.2,paved:5.8,rough:3.8,reverse:3.1,turn:1.21}
  };
  const RIDE_TIME = 17, BITE_TIME = 2.2, ROUTE_REWARD = 250;
  const BOAT_CATCH_REWARD = 100, REEL_LIMIT = 15;
  const CHASE_TIME = 25, CHASE_REWARD = 80;
  const DELIVERY_TIME = 30, DELIVERY_REWARD = CART_RENTAL;
  const MUSHROOM_REWARD = 180, RACE_REWARD = 140, RACE_COUNTDOWN = 3;
  const PHOTO_REWARD = 220;
  const EMPTY_INPUT = Object.freeze({});
  const start = { x: 29.65, z: -330.45, heading: 2.92 };
  // West verge of the avenue, south of the Safari food stalls and court turnoff.
  const parkingHeading = 1.38;
  const parking = [
    { x:59.08,z:-167.19,heading:parkingHeading,model:'carBlue',color:'синий' },
    { x:59.55,z:-164.73,heading:parkingHeading,model:'carBlue',color:'синий' },
    { x:60.02,z:-162.27,heading:parkingHeading,model:'carRed',color:'красный' },
    { x:60.50,z:-159.81,heading:parkingHeading,model:'carYellow',color:'жёлтый' },
    { x:60.97,z:-157.35,heading:parkingHeading,model:'carYellow',color:'жёлтый' }
  ];
  const bicycle = { x:61.45,z:-154.89,heading:parkingHeading,kind:'bike',radius:.31,axle:.58,price:45 };
  const scooterPrice = 35;
  const transport = {
    entrance:[12.3,-416.7,-.22],
    scooters:[
      {id:'park',x:62.4,z:-151.8,heading:.19,name:'Самокат у проката'},
      {id:'bridge',x:7.8,z:-421.7,heading:-.22,name:'Самокат у моста'},
      {id:'aivazovsky',x:-1706.1,z:-1211.7,heading:-.28,name:'Самокат у Айвазовского'},
      {id:'selezneva',x:-893,z:-1741,heading:.38,name:'Самокат у Селезнёва'}
    ],
    cars:[
      {id:'bridge',x:15.7,z:-421,heading:-.34,color:1,name:'Машина у моста'},
      {id:'aivazovsky',x:-1744.8,z:-1200.1,heading:1.85,color:2,name:'Машина у Айвазовского'},
      {id:'selezneva',x:-768.9,z:-1811,heading:-Math.PI/2,color:0,name:'Машина у «МедиаПлазы»'},
      {id:'alexandrovsky',x:-5984.5,z:-4256.0,heading:.23,color:2,name:'Машина на Красной (Арка)'},
      {id:'krasnaya',x:-6624.0,z:-1832.0,heading:.14,color:1,name:'Машина на Красной (Жукова)'}
    ],
    // The park access road turns onto Tramvaynaya's south carriageway.
    road:[[11,-423],[8.2,-434],[6.2,-442],[-11.7,-527],[-10.4,-539],[-9.8,-553],
      [-5.6,-566],[2.4,-573.7],[8.6,-580],[13.2,-582.8],[29.5,-586.3],[47.4,-591.6],
      [76,-602],[102,-611.5],[128,-620.7]]
  };
  const shortPier = { landmark:[123.26,600.06], x:121.82, z:597.78, heading:2.08, length:4.65, width:1.75, rise:.18, ramp:1.35 };
  const dock = { x: 221.5, z: -241.0, heading: 1.23, length: 26.7, width: 2.4 };
  const sailing = {
    boat: { thrust:2.45, coast:.92, turn:1.15, bank:.23, response:5.8 },
    catamaran: { thrust:1.95, coast:1.58, turn:.92, bank:.085, response:7.3 }
  };
  const guardStart = { x:37.8,z:-333.4,heading:3.1 };
  const stops = [25, 107, 143, Train.length - 23];

  function local(pose, right, back) {
    const c = Math.cos(pose.heading), s = Math.sin(pose.heading);
    return { x: pose.x + c * right - s * back, z: pose.z + s * right + c * back };
  }

  function landProbes(vehicle, pose) {
    return [-vehicle.axle,0,vehicle.axle].map(back=>({...local(pose,0,back),radius:vehicle.radius}));
  }

  function headingTo(a, b) {
    return Math.atan2(b.x - a.x, a.z - b.z);
  }

  const berths = [
    { kind:'boat', name:'Лодка', side:-1, along:21, radius:.72, axle:1.10, speed:4.2, price:75, seat:.43 },
    { kind:'catamaran', name:'Катамаран', side:1, along:23, radius:.91, axle:.88, speed:3.5, price:90, seat:.58 }
  ].map(vessel => ({...vessel, heading:dock.heading,
    ...local(dock, vessel.side * (dock.width / 2 + vessel.radius + .39), -vessel.along),
    board:local(dock,vessel.side * .65,-vessel.along)}));
  const entranceBerths = Waterfront.berths.map(pose => ({...berths[1], ...pose, entrancePier:true, speed:3.45}));
  const dockTour = local(dock,0,-22.45);
  const catamaranTour = entranceBerths[2].approach;
  const shore = local(dock,0,4);
  const fishingGround = { ...local(dock,0,-42), range:6, radius:.33 };
  const photoCourse = Photo.course(dock,fishingGround,local);
  const tours = Object.freeze({
    rentals:[61.15,-168.15,3.33], transport:transport.entrance, boats:[dockTour.x,dockTour.z,dock.heading],
    shore:[shore.x,shore.z,dock.heading], chase:[38.2,-331.83,6.03],
    safari:[39.8,-192.2,1.48], mushrooms:[114.25,189.4,-1.09], race:[66.4,-150.65,2.75],
    photo:[photoCourse.entrance.x,photoCourse.entrance.z,dock.heading],
    skating:[Skating.station.x,Skating.station.z,Skating.station.heading],
    catamarans:[catamaranTour.x,catamaranTour.z,Waterfront.pier.heading]
  });

  function dockPosition(x, z) {
    const dx = x - dock.x, dz = z - dock.z;
    const c = Math.cos(dock.heading), s = Math.sin(dock.heading);
    return { across: dx * c + dz * s, along: dx * s - dz * c };
  }

  function pierDeckHeight(pier,along) {
    return pier.rise*Math.min(1,along/pier.ramp);
  }

  function dockHeight(x, z) {
    const sx=x-shortPier.x,sz=z-shortPier.z;
    if(Math.abs(sx)<6&&Math.abs(sz)<6){
      const c=Math.cos(shortPier.heading),s=Math.sin(shortPier.heading);
      const across=sx*c+sz*s,along=sx*s-sz*c;
      if(Math.abs(across)<=shortPier.width/2&&along>=0&&along<=shortPier.length)
        return pierDeckHeight(shortPier,along);
    }
    if (x < dock.x - 2 || x > dock.x + dock.length + 2 || z < dock.z - 12 || z > dock.z + 2)
      return Waterfront.heightAt(x,z);
    const { across, along } = dockPosition(x, z);
    return Math.abs(across) <= dock.width / 2 && along >= 0 && along <= dock.length
      ? .23 * Math.min(1, along / 2.2) : null;
  }

  function dockPlantClearance(x,z,radius=0) {
    // Match deck and ramp footprints, including the entrance landing and its crossbar.
    const near=(a,b,c,d)=>x>=a-radius&&x<=b+radius&&z>=c-radius&&z<=d+radius;
    if(!near(218,252,-256,-238)&&!near(-47,-9,-452,-407)&&!near(119,128,596,602))return false;
    for(const dx of [-radius,0,radius])for(const dz of [-radius,0,radius]){
      if(dockHeight(x+dx,z+dz)!==null)return true;
    }
    return false;
  }

  function oarPose(vessel,side) {
    const strength=vessel.strokePower||0;
    const phase=(vessel.strokePhase||0)+side*(vessel.strokeTurn||0)*.34;
    const sweep=Math.sin(phase), recovery=Math.cos(phase);
    return {yaw:side*(.13+.47*strength*sweep),tilt:side*(-.24+.32*strength*recovery)};
  }

  function inVehicle(pose, x, z, radius) {
    const dx = x - pose.x, dz = z - pose.z;
    if (Math.max(Math.abs(dx),Math.abs(dz)) > pose.axle + 2 * pose.radius + radius) return false;
    const c = Math.cos(pose.heading), s = Math.sin(pose.heading);
    return Math.abs(dx * c + dz * s) < pose.radius + radius && Math.abs(dx * s - dz * c) < pose.axle + pose.radius + radius;
  }

  function approach(value, target, delta) {
    return value + Math.max(-delta, Math.min(delta, target - value));
  }

  function cameraClearance(target, eye, blocked) {
    const dx = eye[0] - target[0], dy = eye[1] - target[1], dz = eye[2] - target[2];
    const distance = Math.hypot(dx,dy,dz);
    if (!distance) return 1;
    const steps = Math.ceil(distance / .24), step = distance / steps;
    // The padding covers the space between probes, including grazing corners.
    const radius = .14 + step / 2;
    for (let i = 0; i < steps; i++) {
      const t = (i + .5) / steps;
      if (blocked(target[0]+dx*t,target[1]+dy*t,target[2]+dz*t,radius)) {
        return Math.min(1,Math.max(.10,i*step-.025) / distance);
      }
    }
    return 1;
  }

  function create(actor, train, carousel, world) {
    const ride = { x: carousel.cx, z: carousel.cz };
    const carts = parking.map(pose => ({...pose,kind:'cart',radius:CART_RADIUS,axle:CART_AXLE,
      price:CART_RENTAL,travel:0,steer:0}));
    const cart = carts[0];
    const bike = {...bicycle,travel:0,steer:0};
    const scooterHomes = world.parkScooters===false ? [] : transport.scooters.filter(home=>world.cityTransport || home.id==='park');
    const carHomes = world.cityTransport ? [...transport.cars] : [];
    if (world.cityTransport && world.cityBeetle) {
      const [x,z,heading]=world.cityBeetle;
      carHomes.push({id:'beetle',x,z,heading,model:'beetle',name:'«Жук»',radius:.81,axle:1.24});
    }
    const scooters = scooterHomes.map(home=>({...home,kind:'scooter',radius:.29,axle:.46,price:scooterPrice,travel:0,steer:0}));
    const roadCars = carHomes.map(home=>({radius:.91,axle:1.24,...home,kind:'car',price:0,travel:0,steer:0}));
    const landVehicles = [...carts,bike,...scooters,...roadCars];
    const vessels = [...berths,...entranceBerths].map(home => ({...home,home,travel:0,roll:0}));
    const guard = {...guardStart,travel:0,speed:0};
    const chase = {active:false,lead:0,remaining:0,wins:0};
    const delivery = {phase:'idle',remaining:0};
    const angling = {phase:'idle',bobber:null,tension:0,progress:0,landed:false};
    const hunt = {phase:'idle',picked:[]};
    const photo = {active:false,completed:0,time:0};
    const venues = [...(world.venues?.rides || []),...(world.venues?.cafes || [])];
    const venueTargets=venues.map(site => ({id:'venue',point:site.gate,range:2.1,site}));
    const venuePlaces=venues.map(site => ({id:site.id,name:site.title,color:site.type==='cafe'?'#f6c88b':'#e9b3d0',venue:true,...site.gate}));
    const visit = {site:null,time:0,score:0,lastHit:-1,won:false};
    const best = Number.isFinite(world.raceBest) && world.raceBest > 0 ? world.raceBest : null;
    const race = {phase:'idle',countdown:0,elapsed:0,passed:0,best,record:false,paid:false};
    const raceCart = {...Challenges.grid,kind:'cart',model:'carRed',radius:CART_RADIUS,axle:CART_AXLE,travel:0,steer:0};
    const state = { mode: 'walk', money: 600, caught: 0, hotDogs: 0, angle: 0, rideTime: 0, requestStop: false,
      fishTime: 0, biteAt: 0, snackTime: 0, snack:null, message: '', messageTime: 0,
      gear: { proRod: false, pass: false }, bestFish: null,
      gaitPhase:0, sprinting:false, exhausted:false, skating:false, skateLean:0, skatePaved:false,
      cart, carts, bike, scooters, roadCars, vessels, vehicle:null, guard, chase, delivery, angling, hunt, race, raceCart, photo, visit };
    let walkVX = 0, walkVZ = 0;
    const club = Skating.create(actor,state,world,say,canStartChallenge);
    const rideGate = { x: ride.x, z: ride.z - 4.05 };
    const food = { x: Safari.hotdog.x - Safari.hotdog.d / 2 - .9, z: Safari.hotdog.z };
    const orderPickup = { x: food.x, z: food.z + 1.75 };
    const orderDropoff = { x: 61.2, z: -173.5 };
    const cast = local(dock, .04, -dock.length + 1);
    const bobber = local(dock, .08, -dock.length - 3.5);
    const fountain = world.fountain && {x:world.fountain[0], z:world.fountain[1]};
    const route = { started:false, completed:0 };
    const routeSteps = [
      { id:'fountain', label:'Подойди к круглому фонтану', point:fountain },
      { id:'food', label:'Купи хот-дог', point:CentralAlley.hotdogAccess },
      { id:'carousel', label:'Прокатись на карусели', point:rideGate },
      { id:'fish', label:'Поймай рыбу у причала', point:cast }
    ];
    const trainStations = stops.map(distance => {
      const coach = Train.poses(distance)[1];
      return [local(coach, 1.83, 0), local(coach, -1.83, 0)];
    });
    const platforms = trainStations.flat();

    function say(message) {
      state.message = message;
      state.messageTime = 3.6;
    }

    function stopWalking() {
      walkVX = walkVZ = 0;
      state.sprinting = false;
      if (state.mode === 'walk') actor.v = 0;
    }

    function change(mode, pose, vehicle = null) {
      stopWalking();
      state.mode = mode;
      state.vehicle = vehicle;
      if (pose) Object.assign(actor, { x: pose.x, z: pose.z, heading: pose.heading });
      actor.v = 0;
      actor.steer = 0;
      world.changed(mode);
    }

    function routeStep() {
      return route.started ? routeSteps[route.completed] : null;
    }

    function startRoute() {
      if (!fountain || route.started || state.mode !== 'walk' || !canStartChallenge()) return false;
      route.started = true;
      return true;
    }

    function completeRouteStep(id) {
      if (routeStep()?.id !== id) return;
      route.completed++;
      if (route.completed === routeSteps.length) {
        state.money += ROUTE_REWARD;
        say('Маршрут пройден · +' + ROUTE_REWARD + ' ₽');
      }
    }

    function trackDelivery() {
      if (!canStartChallenge() || state.mode !== 'walk') return false;
      delivery.phase = 'pickup';
      return true;
    }

    function cancelDelivery() {
      Object.assign(delivery, {phase:'idle',remaining:0});
    }

    function deliveryStep() {
      if (delivery.phase === 'pickup') return {point:orderPickup, label:'Возьми заказ у киоска'};
      if (delivery.phase === 'carrying') return {
        point:orderDropoff,
        label:'Доставь заказ к прокату · ' + Math.ceil(delivery.remaining) + ' с'
      };
      return null;
    }

    function huntActive() { return hunt.phase === 'search' || hunt.phase === 'return'; }
    function raceActive() { return race.phase === 'countdown' || race.phase === 'running'; }

    function canStartChallenge() {
      return !routeStep() && !chase.active && delivery.phase === 'idle' && !huntActive() && !raceActive() && !photo.active && !club.active();
    }

    function photoTask() { return photo.active ? Photo.tasks[photo.completed] : null; }

    function openPhotoCamera() {
      if (!photo.active) return false;
      if (state.mode === 'fish' || angling.phase !== 'idle') say('Смотай удочку, чтобы открыть камеру');
      else if (state.mode !== 'walk' && state.mode !== 'sail') say('Выйди из транспорта, чтобы открыть камеру');
      else if (Math.abs(actor.v) >= .25) say('Остановись, чтобы открыть камеру');
      else return true;
      return false;
    }

    function recordPhoto(id) {
      if (photoTask()?.id !== id) return false;
      photo.completed++;
      photo.time = 0;
      if (photo.completed === Photo.tasks.length) {
        photo.active = false;
        state.money += PHOTO_REWARD;
        say('Фотоохота пройдена · +' + PHOTO_REWARD + ' ₽');
      }
      return true;
    }

    function challengeStep() {
      const skating=club.challengeStep();
      if (skating) return skating;
      if (hunt.phase === 'search') {
        const missing = Challenges.mushrooms.findIndex((_,i) => !hunt.picked.includes(i));
        const grove = Challenges.groves[Challenges.mushrooms[missing].area];
        return {label:'Грибные места ' + hunt.picked.length + '/' + Challenges.mushrooms.length + ' · ' + grove.clue,
          point:distanceTo(grove) > 7 ? grove : null};
      }
      if (hunt.phase === 'return') return {label:'Корзинка собрана · вернись к развилке',point:Challenges.basket};
      const task = photoTask();
      if (task) {
        const sailing = state.mode === 'sail';
        const point = task.id === 'pier' ? (sailing ? photoCourse.water : vessels[1].board) : photoCourse.tip;
        const hint = sailing && task.id === 'pier' ? 'Дойди до метки на воде и сними причал целиком' : task.hint;
        return {label:'Кадр ' + (photo.completed + 1) + ' из ' + Photo.tasks.length + ' · ' + hint,point};
      }
      if (state.vehicle !== raceCart) return null;
      if (race.phase === 'countdown') return {label:'Старт через ' + Math.ceil(race.countdown) + ' с'};
      if (race.phase === 'running') {
        const total = Challenges.gates.length, next = race.passed + 1;
        const point = Challenges.gates[race.passed];
        const checkpoint = next === total ? 'Финиш впереди' : 'Ворота ' + next + ' из ' + total;
        return {label:point.hint ? checkpoint + ' · ' + point.hint : checkpoint,point};
      }
      return {label:race.phase === 'finished' ? (race.record ? 'Новый личный рекорд' : 'Финиш') : 'Заезд прерван'};
    }

    function challengeControl() {
      if (club.activeTrial()) return {label:'Прервать слалом'};
      if (club.active()) return {label:'Отложить проверку'};
      if (huntActive()) return {label:'Прервать поиск'};
      if (raceActive()) return {label:'Прервать заезд'};
      if (photo.active) return {label:'Отложить съёмку'};
      if (club.canRetrySlalom()) return {id:'slalom-retry',label:'Ещё заезд'};
      if (state.vehicle === raceCart) return {label:'Ещё заезд',disabled:Math.abs(actor.v) >= .35};
      return null;
    }

    function startRace() {
      if (landBlocked(raceCart,Challenges.grid.x,Challenges.grid.z,Challenges.grid.heading)) {
        say('Старт занят · освободи дорожку');
        return;
      }
      Object.assign(raceCart,Challenges.grid,{travel:0,steer:0});
      Object.assign(race,{phase:'countdown',countdown:RACE_COUNTDOWN,elapsed:0,passed:0,record:false});
      state.messageTime = 0;
      change('drive',raceCart,raceCart);
    }

    function cancelRace() {
      if (raceActive()) race.phase = 'cancelled';
    }

    function challengeAction() {
      if (club.cancel()) return;
      if (club.canRetrySlalom()) {
        const {x,z,heading}=Skating.station;
        if (walkObstacle(x,z)) {
          say('Старт занят · попробуй ещё раз');
          return;
        }
        if (club.retrySlalom()) {
          change('walk',Skating.station);
          world.slalomRestarted?.(heading);
        }
        return;
      }
      if (huntActive()) {
        hunt.phase = 'idle';
        hunt.picked.length = 0;
        say('Поиск грибов прерван');
      } else if (photo.active) {
        photo.active = false;
        say('Продолжить съёмку можно у стойки на причале');
      } else if (raceActive()) cancelRace();
      else if (state.vehicle === raceCart && Math.abs(actor.v) < .35) startRace();
    }

    function begin() {
      club.resetTrial();
      Object.assign(route, { started:false, completed:0 });
      cancelDelivery();
      hunt.phase = 'idle';
      hunt.picked.length = 0;
      Object.assign(photo,{active:false,completed:0,time:0});
      Object.assign(visit,{site:null,time:0,score:0,lastHit:-1,won:false});
      Object.assign(race,{phase:'idle',countdown:0,elapsed:0,passed:0,record:false,paid:false});
      stowWaterLine();
      angling.landed = false;
      carts.forEach((vehicle,i) => Object.assign(vehicle, parking[i], {travel:0,steer:0}));
      Object.assign(bike,bicycle,{travel:0,steer:0});
      scooters.forEach((vehicle,i) => Object.assign(vehicle,scooterHomes[i],{travel:0,steer:0}));
      roadCars.forEach((vehicle,i) => Object.assign(vehicle,carHomes[i],{travel:0,steer:0}));
      vessels.forEach(vessel => Object.assign(vessel,vessel.home,{travel:0,roll:0}));
      Object.assign(guard,guardStart,{travel:0,speed:0});
      Object.assign(chase,{active:false,lead:0,remaining:0,wins:0});
      Object.assign(state, { money: 600, caught: 0, hotDogs: 0, angle: 0, rideTime: 0, requestStop: false,
        gaitPhase:0, exhausted:false, gear: { proRod: false, pass: false }, bestFish: null,
        fishTime: 0, biteAt: 0, snackTime: 0, snack:null, message: '', messageTime: 0 });
      Object.assign(train, Train.make(stops[0]), { stopIndex: 0, dwell: 34 });
      change('walk', start);
    }

    function leaveActivity() {
      if (state.mode === 'sail') return dockVessel();
      if (visit.site) return exitVenue();
      if (state.vehicle === raceCart) cancelRace();
      chase.active = false;
      guard.speed = 0;
      state.requestStop = false;
      state.angle = 0;
      state.rideTime = 0;
      state.fishTime = 0;
      change('walk');
      return true;
    }

    function walkObstacle(x,z) {
      return world.blocked(x,z,WALK_RADIUS) || landVehicles.some(vehicle => inVehicle(vehicle,x,z,WALK_RADIUS));
    }

    function walkBlocked(x, z, fromX, fromZ) {
      return walkObstacle(x,z) || !!world.pathBlocked?.(x,z,WALK_RADIUS,fromX,fromZ) ||
        !!world.pedestrianBlocked?.(x,z,WALK_RADIUS,fromX,fromZ) ||
        (Number.isFinite(fromX) && !!world.trafficBlocked?.([{x,z,radius:WALK_RADIUS}],
          [{x:fromX,z:fromZ,radius:WALK_RADIUS}]));
    }

    function landBlocked(vehicle, x, z, heading) {
      return [-vehicle.axle, 0, vehicle.axle].some(back => {
        const at = local({ x, z, heading }, 0, back);
        return world.blocked(at.x,at.z,vehicle.radius,true) ||
          landVehicles.some(other => other !== vehicle && inVehicle(other,at.x,at.z,vehicle.radius));
      });
    }

    function cartBlocked(x, z, heading) {
      return landBlocked(state.mode === 'drive' ? state.vehicle : cart,x,z,heading);
    }

    function drivingBlocked(vehicle,x,z,heading) {
      const pose={x,z,heading};
      return landBlocked(vehicle,x,z,heading) ||
        !!world.trafficBlocked?.(landProbes(vehicle,pose),landProbes(vehicle,actor));
    }

    function trafficFootprint() {
      if (state.mode==='walk') return [{x:actor.x,z:actor.z,radius:WALK_RADIUS}];
      if (landHandling[state.vehicle?.kind]) return landProbes(state.vehicle,actor);
      return [];
    }

    function waterBlocked(vessel, x, z, heading) {
      if (!world.water) return true;
      const r = vessel.radius, pose = {x,z,heading};
      return [-vessel.axle,0,vessel.axle].some(back => {
        const at = local(pose,0,back);
        return !world.water(at.x,at.z,r) ||
          Math.hypot(at.x-fishingGround.x,at.z-fishingGround.z) < r + fishingGround.radius ||
          vessels.some(other => other !== vessel && inVehicle(other,at.x,at.z,r));
      });
    }
    function move(dx, dz, blocked) {
      const x = actor.x, z = actor.z;
      if (!blocked(x + dx, z + dz, x, z)) {
        actor.x += dx;
        actor.z += dz;
      } else if (dx && !blocked(x + dx, z, x, z)) {
        actor.x += dx;
      } else if (dz && !blocked(x, z + dz, x, z)) {
        actor.z += dz;
      }
      const distance = Math.hypot(actor.x - x, actor.z - z);
      actor.odo += distance;
      return distance;
    }

    function walk(dt, keys, yaw, speedMul, stamina) {
      if (!dt) return;
      const forward = Number(keys.up || 0) - Number(keys.down || 0) + (keys.moveForward || 0);
      const right = Number(keys.right || 0) - Number(keys.left || 0) + (keys.moveRight || 0);
      const moving = Math.hypot(forward, right);
      state.exhausted = actor.stamina <= 0 || (state.exhausted && actor.stamina < stamina * .30);
      const wantsSprint = !!((keys.turbo || keys.moveSprint) && moving && !state.exhausted);
      const speed = (wantsSprint ? SPRINT_SPEED : WALK_SPEED) * speedMul / Math.max(1,moving);
      const sin = Math.sin(yaw), cos = Math.cos(yaw);
      const targetX = (forward * sin + right * cos) * speed;
      const targetZ = (-forward * cos + right * sin) * speed;
      const vx = targetX-walkVX, vz = targetZ-walkVZ;
      const braking = !moving || walkVX*targetX + walkVZ*targetZ < 0;
      const amount = Math.min(1,(braking ? WALK_BRAKE : WALK_ACCELERATION) * dt / (Math.hypot(vx,vz) || 1));
      walkVX += vx * amount;
      walkVZ += vz * amount;
      if (moving) {
        const direction = Math.atan2(targetX,-targetZ);
        const difference = Math.atan2(Math.sin(direction-actor.heading), Math.cos(direction-actor.heading));
        actor.heading += approach(0,difference,dt * 15);
      }
      const x = actor.x, z = actor.z;
      const distance = walkVX || walkVZ ? move(walkVX * dt,walkVZ * dt,walkBlocked) : 0;
      // Use the velocity that survived collision so blocked input cannot accumulate momentum.
      walkVX = (actor.x-x) / dt;
      walkVZ = (actor.z-z) / dt;
      actor.v = distance / dt;
      state.sprinting = wantsSprint && actor.v > WALK_SPEED * speedMul + .04;
      actor.stamina = Math.max(0,Math.min(stamina,actor.stamina + (state.sprinting ? -1 : .65) * dt));
      if (actor.stamina === 0) {
        state.exhausted = true;
        state.sprinting = false;
      }
      const cadence = 5.6 - .8 * Math.min(1,actor.v / (SPRINT_SPEED * speedMul || 1));
      const phase=state.gaitPhase+distance*cadence, foot=Math.floor(phase/Math.PI);
      if (foot!==Math.floor(state.gaitPhase/Math.PI)) world.step?.(actor.x,actor.z,foot%2?1:-1,state.sprinting);
      state.gaitPhase=phase%TAU;
    }

    function drive(dt, keys, speedMul) {
      const vehicle = state.vehicle, handling=landHandling[vehicle.kind];
      const pedal = Number(keys.up || 0) - Number(keys.down || 0);
      const steering = Number(keys.right || 0) - Number(keys.left || 0);
      actor.steer = approach(actor.steer, steering, 6 * dt);
      const surface = world.surface(actor.x, actor.z);
      const paved = [2, 3, 9, 11].includes(surface);
      const road = surface===3 || surface===9;
      const top = road && handling.road || (paved ? handling.paved : handling.rough);
      const target = pedal * (pedal < 0 ? handling.reverse : top * speedMul);
      const slowing = actor.v * pedal < 0 || keys.down && keys.up;
      const rate = slowing ? 11 : pedal ? 4.5 : 4;
      actor.v = approach(actor.v, target, rate * dt);
      const yaw = actor.heading + actor.steer * handling.turn *
        Math.min(1, Math.abs(actor.v) / 1.4) * Math.sign(actor.v) * dt;
      if (yaw !== actor.heading && !drivingBlocked(vehicle,actor.x,actor.z,yaw)) actor.heading = yaw;
      const vx = Math.sin(actor.heading) * actor.v, vz = -Math.cos(actor.heading) * actor.v;
      const speed = Math.abs(actor.v);
      const distance = actor.v ? move(vx * dt,vz * dt,(x,z) => drivingBlocked(vehicle,x,z,actor.heading)) : 0;
      actor.v = Math.sign(actor.v) * distance / dt;
      if (speed-Math.abs(actor.v)>1.5) world.playSound?.('bump');
      vehicle.travel += actor.v * dt;
      Object.assign(vehicle,{x:actor.x,z:actor.z,heading:actor.heading,steer:actor.steer});
    }

    function sail(dt, keys, speedMul) {
      if (!dt) return;
      const vessel = state.vehicle, handling = sailing[vessel.kind];
      const response = 1 - Math.exp(-handling.response * dt);
      if (angling.phase !== 'idle') {
        if(vessel.kind==='boat')vessel.strokePower=(vessel.strokePower||0)*(1-response);
        vessel.roll *= 1 - response;
        if (angling.phase === 'reeling') reelFish(dt,keys.up && !keys.down);
        return;
      }
      const paddle = Number(keys.up || 0) - Number(keys.down || 0);
      const steering = Number(keys.right || 0) - Number(keys.left || 0);
      const target = keys.turbo ? 0 : paddle * (paddle < 0 ? 1.45 : vessel.speed * speedMul);
      if(vessel.kind==='boat'){
        const requested=keys.turbo?0:paddle?1:steering?.65:0;
        vessel.strokePower=(vessel.strokePower||0)+(requested-(vessel.strokePower||0))*response;
        vessel.strokeTurn=(vessel.strokeTurn||0)+(steering-(vessel.strokeTurn||0))*response;
        vessel.strokePhase=((vessel.strokePhase||0)+(paddle<0?-1:1)*dt*(2.4+4.0*vessel.strokePower))%TAU;
      }
      const thrust = paddle * actor.v < 0 ? 2.9 : handling.thrust;
      actor.v = approach(actor.v, target, (keys.turbo ? 6.2 : paddle ? thrust : handling.coast) * dt);
      actor.steer = approach(actor.steer,steering,3.5 * dt);
      const speedFraction = Math.min(1, Math.abs(actor.v) / vessel.speed);
      const rudder = (.37 + .63 * speedFraction) * (actor.v < -.15 ? -1 : 1);
      const heading = actor.heading + actor.steer * handling.turn * rudder * dt;
      const turning = actor.steer && !waterBlocked(vessel, actor.x, actor.z, heading);
      if (turning) actor.heading = heading;
      let distance = 0;
      if (actor.v) {
        const x = actor.x + Math.sin(actor.heading) * actor.v * dt;
        const z = actor.z - Math.cos(actor.heading) * actor.v * dt;
        if (waterBlocked(vessel,x,z,actor.heading)) actor.v = 0;
        else {
          distance = Math.abs(actor.v) * dt;
          Object.assign(actor,{x,z});
          actor.odo += distance;
        }
      }
      const fraction = Math.min(1, Math.abs(actor.v) / vessel.speed);
      const bank = turning ? -actor.steer * Math.sign(actor.v) * handling.bank * fraction ** 2 : 0;
      vessel.roll += (bank - vessel.roll) * response;
      vessel.travel += distance;
      Object.assign(vessel,{x:actor.x,z:actor.z,heading:actor.heading});
    }

    function skate(dt, keys, yaw, speedMul, stamina) {
      const movingTime=club.timeBeforeMove(dt);
      if (!movingTime) {
        walkVX=walkVZ=actor.v=0;
        return;
      }
      const forward=Number(keys.up||0)-Number(keys.down||0)+(keys.moveForward||0);
      const right=Number(keys.right||0)-Number(keys.left||0)+(keys.moveRight||0);
      const power=Math.hypot(forward,right);
      const along=Math.sin(yaw), across=Math.cos(yaw);
      const dx=forward*along+right*across,dz=-forward*across+right*along;
      const trial=club.activeTrial();
      const start={x:actor.x,z:actor.z};
      const pace=trial ? 1 : speedMul;
      const contact=(x,z)=>Skating.isPaved(world.surface?.(x,z)) && dockHeight(x,z)===null;
      const ahead=power ? {x:actor.x+dx*.24/power,z:actor.z+dz*.24/power} : actor;
      state.skatePaved=contact(actor.x,actor.z) && contact(ahead.x,ahead.z);
      const top=(state.skatePaved ? club.state.bearings&&!trial ? Skating.speeds.bearings : Skating.speeds.standard :
        Skating.speeds.rough)*pace;
      const wantX=dx*top/Math.max(1,power),wantZ=dz*top/Math.max(1,power);
      const speed=Math.hypot(walkVX,walkVZ);
      const turn=power && speed>.2 ? Math.atan2(walkVX*wantZ-walkVZ*wantX,walkVX*wantX+walkVZ*wantZ) : 0;
      const changeX=wantX-walkVX,changeZ=wantZ-walkVZ;
      const acceleration=!state.skatePaved ? 19 : !power ? 7.1 : speed*top>0 && Math.abs(turn)>1.55 ? 15 : 9.6;
      const fraction=Math.min(1,acceleration*movingTime/(Math.hypot(changeX,changeZ)||1));
      walkVX+=changeX*fraction;
      walkVZ+=changeZ*fraction;
      const distance=move(walkVX*movingTime,walkVZ*movingTime,walkBlocked);
      walkVX=(actor.x-start.x)/movingTime;
      walkVZ=(actor.z-start.z)/movingTime;
      actor.v=distance/movingTime;
      if (actor.v>.05) {
        const direction=Math.atan2(walkVX,-walkVZ);
        const diff=Math.atan2(Math.sin(direction-actor.heading),Math.cos(direction-actor.heading));
        actor.heading+=approach(0,diff,movingTime*(8+actor.v));
      }
      state.skateLean=approach(state.skateLean,Math.max(-.27,Math.min(.27,turn*.28)),movingTime*2.6);
      state.gaitPhase=(state.gaitPhase+distance*2.75)%TAU;
      state.sprinting=false;
      actor.stamina=Math.min(stamina,actor.stamina+movingTime*.65);
      club.trialStep(movingTime,start);
    }

    function motion(dt, keys, yaw, speedMul, stamina) {
      if (!(dt>0) || !Number.isFinite(dt)) return;
      state.skating=club.onSkates();
      if (state.mode === 'walk') {
        if (state.skating) {
          for (let remain=dt;remain>1e-8;) {
            const step=Math.min(remain,1/60);
            skate(step,keys,yaw,speedMul,stamina);
            remain-=step;
            if (!club.onSkates()) break;
          }
        } else {
          state.skateLean=0;
          state.skatePaved=false;
          walk(dt, keys, yaw, speedMul, stamina);
        }
      }
      if (state.vehicle === raceCart) driveRace(dt,keys);
      else if (state.mode === 'drive' || state.mode === 'bike' || state.mode === 'scooter') drive(dt, keys, speedMul);
      if (state.mode === 'sail') sail(dt,keys,speedMul);
    }

    function driveRace(dt, keys) {
      if (race.phase === 'countdown') {
        const waiting = Math.min(dt,race.countdown);
        race.countdown -= waiting;
        if (race.countdown > 1e-8) return;
        race.countdown = 0;
        race.phase = 'running';
        dt -= waiting;
      }
      if (dt <= 0) return;
      if (!raceActive()) {
        if (actor.v) drive(dt,EMPTY_INPUT,1);
        return;
      }
      const oldX = actor.x, oldZ = actor.z;
      drive(dt,keys,1);
      const cross = Challenges.crossing(Challenges.gates[race.passed],oldX,oldZ,actor.x,actor.z);
      if (cross !== null) race.passed++;
      if (race.passed < Challenges.gates.length) {
        if (cross !== null) world.playSound?.('tick');
        race.elapsed += dt;
        return;
      }

      race.phase = 'finished';
      race.elapsed = Math.round((race.elapsed + dt * cross) * 100) / 100;
      race.record = race.best === null || race.elapsed < race.best;
      world.playSound?.('pick');
      if (race.record) {
        race.best = race.elapsed;
        world.saveRaceBest?.(race.best);
      }
      if (!race.paid) {
        race.paid = true;
        state.money += RACE_REWARD;
        say('Заезд пройден · +' + RACE_REWARD + ' ₽');
      }
    }

    function seat() {
      const vehicle = state.vehicle;
      if (state.mode === 'attraction') return Venues.ridePose(visit.site,visit.time);
      if (state.mode === 'cafe') return visit.site.seat || null;
      if (state.mode === 'drive') return {...local(vehicle,-.27,.21),heading:vehicle.heading,
        y:world.height(vehicle.x,vehicle.z) + (vehicle.kind==='car' ? .74 : .63)};
      if (state.mode === 'bike') return {...local(vehicle,0,.10),heading:vehicle.heading,y:world.height(vehicle.x,vehicle.z) + .92};
      if (state.mode === 'scooter') return {...local(vehicle,0,.14),heading:vehicle.heading,
        y:world.height(vehicle.x,vehicle.z)+1.04,standing:true};
      if (state.mode === 'sail') {
        const roll = vehicle.roll;
        return { ...local(vehicle, -Math.sin(roll) * vehicle.seat, .33),
          heading: vehicle.heading, y: Math.cos(roll) * vehicle.seat, roll };
      }
      if (state.mode === 'train') {
        const coach = train.units[1];
        return { ...local(coach, -.21, .68), heading: coach.heading, y: world.height(coach.x, coach.z) + .70 };
      }
      if (state.mode === 'carousel') {
        return { x: ride.x + Math.sin(state.angle) * 2.16, z: ride.z - Math.cos(state.angle) * 2.16, heading: state.angle, y: 1.29 };
      }
      return null;
    }

    function syncSeat() {
      if (state.mode !== 'train' && state.mode !== 'carousel' && state.mode !== 'attraction' && state.mode!=='cafe') return;
      const pose = seat();
      if (!pose) return;
      Object.assign(actor, { x: pose.x, z: pose.z, heading: pose.heading, v: state.mode === 'train' ? train.speed : 0 });
    }

    function exitAt(candidates, heading) {
      const exit = candidates.find(p => !walkBlocked(p.x, p.z));
      if (!exit) {
        say('Выход занят');
        return false;
      }
      state.requestStop = false;
      change('walk', { ...exit, heading });
      return true;
    }

    function enterVenue(site) {
      const freePass = state.gear.pass && site.type !== 'cafe' && site.type !== 'gallery';
      if (site.price && !freePass && !pay(site.price)) return;
      Object.assign(visit,{site,time:0,score:0,lastHit:-1,won:false});
      const mode = site.type==='cafe' ? 'cafe' : site.type==='gallery' ? 'gallery' : 'attraction';
      change(mode,site.gate);
      syncSeat();
      if (mode==='attraction') world.playSound?.('latch');
    }

    function exitVenue() {
      const site = visit.site;
      if (!site) return false;
      const gate = site.gate;
      const clear = [gate, ...[-.8,.8,-1.6,1.6].map(side => local(gate,side,.38)),local(gate,0,1.4)];
      if (!exitAt(clear,gate.heading)) return false;
      visit.site = null;
      return true;
    }

    function orderDish(id) {
      const dish = Venues.dishes.find(item => item.id===id);
      if (state.mode !== 'cafe' || !dish || state.snackTime || !pay(dish.price)) return false;
      state.snack = dish;
      state.snackTime = dish.seconds;
      world.playSound?.('serve');
      say(dish.title + ' · −' + dish.price + ' ₽');
      return true;
    }

    function galleryTarget() {
      return state.mode==='gallery' && visit.time<visit.site.duration ? Venues.targetAt(visit.time) : null;
    }

    function hitGallery(index) {
      const target = galleryTarget();
      if (!target || target.index!==index || target.turn===visit.lastHit) return false;
      visit.lastHit=target.turn;
      visit.score+=target.bonus ? 3 : 1;
      world.playSound?.('point');
      return true;
    }

    function trainExit() {
      const coach = train.units[1];
      const candidates = [1, -1].flatMap(sign => [0, -.55, .55].map(back => local(coach, sign * 1.72, back)));
      return exitAt(candidates, coach.heading);
    }

    function dockVessel() {
      const vessel = state.vehicle;
      if (vessel.entrancePier && !entranceMooringReady(vessel)) return false;
      const candidates = vessel.entrancePier ? [vessel.board,vessel.approach] :
        [vessel.board,...[0,-.72,.72].map(offset => local(dock,0,-vessel.along + offset))];
      if (!exitAt(candidates,vessel.home.heading)) return false;
      Object.assign(vessel,vessel.home,{travel:0,roll:0});
      stowWaterLine();
      state.messageTime = 0;
      world.playSound?.('latch');
      return true;
    }

    function waitForBite() {
      state.fishTime = 0;
      const mult = state.gear.proRod ? .65 : 1;
      state.biteAt = (2.3 + Math.random() * 2.5) * mult;
      say(state.gear.proRod ? 'Жди поклёвки (спиннинг)' : 'Жди поклёвки');
    }

    function linePrompt() {
      return state.fishTime >= state.biteAt
        ? {id:'hook', label:'Клюёт! Подсекай', bite:true}
        : {id:'stow-line', label:'Смотать леску'};
    }

    const FISH_SPECIES = [
      { name: 'Карась', w: .45 }, { name: 'Плотва', w: .35 }, { name: 'Окунь', w: .62 },
      { name: 'Сазан', w: 1.85 }, { name: 'Щука', w: 2.35 }, { name: 'Сом', w: 3.40 }
    ];
    function catchFish(reward) {
      const pool = state.gear.proRod ? FISH_SPECIES : FISH_SPECIES.slice(0, 3);
      const pick = pool[state.caught % pool.length];
      const weight = +(pick.w * (.85 + ((state.caught * 37) % 10) * .04)).toFixed(2);
      const payout = state.gear.proRod ? Math.round(reward * 1.4) : reward;
      state.caught++;
      state.money += payout;
      if (!state.bestFish || weight > state.bestFish.weight) state.bestFish = { name: pick.name, weight };
      say(pick.name + ' (' + weight.toFixed(1).replace('.', ',') + ' кг) · +' + payout + ' ₽');
      completeRouteStep('fish');
      world.playSound?.('splash');
    }

    const UPGRADES = {
      proRod: { title: 'Спиннинг', price: 250, note: 'Быстрее клёв и улов +40%' },
      pass: { title: 'Абонемент дня', price: 350, note: 'Бесплатный паровозик и аттракционы' }
    };
    function buyUpgrade(id) {
      const item = UPGRADES[id];
      if (!item || state.gear[id] || !pay(item.price)) return false;
      state.gear[id] = true;
      world.playSound?.('coin');
      say(item.title + ' куплен · ' + item.note);
      return true;
    }

    function stowWaterLine() {
      Object.assign(angling,{phase:'idle',bobber:null,tension:0,progress:0});
      state.fishTime = 0;
    }

    function castFromBoat() {
      const at = local(state.vehicle,.55,-3.8);
      if (!world.water(at.x,at.z,.15)) {
        say('Поверни удочку в сторону открытой воды');
        return;
      }
      actor.v = actor.steer = 0;
      Object.assign(angling,{phase:'waiting',bobber:at});
      waitForBite();
      world.playSound?.('splash');
    }

    function reelFish(dt,pulling) {
      const previous=state.fishTime;
      state.fishTime += dt;
      if(pulling&&Math.floor(previous*2.4)!==Math.floor(state.fishTime*2.4)) world.playSound?.('reel');
      angling.tension = Math.max(0,angling.tension + (pulling ? (state.gear.proRod ? .25 : .34) : -.52) * dt);
      angling.progress = Math.max(0,angling.progress + (pulling ? (state.gear.proRod ? .40 : .33) : -.04) * dt);
      if (angling.tension >= 1 || state.fishTime >= REEL_LIMIT) {
        const snapped = angling.tension >= 1;
        stowWaterLine();
        say(snapped ? 'Леска порвалась · тяни с паузами' : 'Рыба ушла');
      } else if (angling.progress >= 1) {
        stowWaterLine();
        angling.landed = true;
        catchFish(BOAT_CATCH_REWARD);
      }
    }

    function sailingGoal() {
      if (state.mode !== 'sail' || angling.phase !== 'idle') return null;
      if (state.vehicle.entrancePier) return state.vehicle.home;
      return angling.landed ? state.vehicle.board : fishingGround;
    }

    function entranceMooringReady(vessel) {
      return distanceTo(vessel.home) <= 2.75 && Math.abs(actor.v) <= .40;
    }

    function finishChase(message) {
      chase.active = false;
      guard.speed = 0;
      say(message);
    }

    function tickChase(dt) {
      if (!chase.active) return;
      const wait = Math.min(chase.lead,dt);
      chase.lead -= wait;
      dt -= wait;
      if (dt <= 0) return;
      const reach = Math.hypot(actor.x - guard.x,actor.z - guard.z);
      const bearing = headingTo(guard,actor);
      const distance = Math.min(3.05 * dt,reach);
      guard.speed = 0;
      for (const turn of [0,.48,-.48,.95,-.95,1.55,-1.55,2.2,-2.2,Math.PI]) {
        const heading = bearing + turn, pose = {...guard,heading};
        const ahead = local(pose,0,-Math.min(.88,reach));
        const next = local(pose,0,-distance);
        if (walkBlocked(ahead.x,ahead.z) || walkBlocked(next.x,next.z)) continue;
        Object.assign(guard,next,{heading,travel:guard.travel + distance,speed:distance / dt});
        break;
      }
      const caught = Math.hypot(actor.x - guard.x,actor.z - guard.z) < .86 &&
        !walkBlocked((actor.x + guard.x) / 2,(actor.z + guard.z) / 2);
      if (caught) { finishChase('Охранник догнал! Можно попробовать ещё раз.'); return; }
      chase.remaining = Math.max(0,chase.remaining - dt);
      if (!chase.remaining) {
        state.money += CHASE_REWARD;
        chase.wins++;
        finishChase('Убежал от охранника · +' + CHASE_REWARD + ' ₽');
      }
    }

    function tick(dt, stamina) {
      if (photoTask()?.id === 'gull') photo.time += dt;
      if (visit.site && (state.mode==='attraction' || state.mode==='gallery') && visit.time<visit.site.duration) {
        visit.time=Math.min(visit.site.duration,visit.time+dt);
        if (state.mode==='gallery' && visit.time===visit.site.duration && visit.score>=10) {
          visit.won=true;
          state.money+=100;
          say('Приз в тире · +100 ₽');
          world.playSound?.('coin');
        }
      }
      if (state.mode === 'walk' && routeStep()?.id === 'fountain' && distanceTo(fountain) <= 12) {
        completeRouteStep('fountain');
      }
      if (state.messageTime > 0) state.messageTime = Math.max(0, state.messageTime - dt);
      tickChase(dt);
      if (state.snackTime > 0 && (state.mode === 'walk' || state.mode === 'cafe')) {
        state.snackTime = Math.max(0, state.snackTime - dt);
        if (!state.snackTime) {
          actor.stamina = state.snack ? Math.min(stamina,actor.stamina+state.snack.restore) : stamina;
          say(state.snack ? 'Перекус окончен · силы пополнены' : 'Хот-дог съеден · силы восстановлены');
          state.snack = null;
        }
      }
      if (state.mode === 'carousel' && state.rideTime < RIDE_TIME) {
        state.rideTime = Math.min(RIDE_TIME, state.rideTime + dt);
        const phase = TAU * state.rideTime / RIDE_TIME;
        state.angle = phase - Math.sin(phase);
      }
      syncSeat();
      if (state.mode === 'train' && state.requestStop && train.stopIndex >= 0) {
        state.requestStop = false;
        trainExit();
      }
      if (state.mode === 'fish' || angling.phase === 'waiting') {
        const before = state.fishTime;
        state.fishTime += dt;
        if (before < state.biteAt && state.fishTime >= state.biteAt) {
          state.messageTime = 0;
          world.playSound?.('bite');
        }
        if (state.fishTime > state.biteAt + BITE_TIME) {
          say('Рыба сорвалась');
          if (state.mode === 'fish') change('walk');
          else stowWaterLine();
        }
      }
      if (delivery.phase === 'carrying') {
        delivery.remaining = Math.max(0, delivery.remaining - dt);
        if (!delivery.remaining) {
          delivery.phase = 'pickup';
          say('Время вышло · вернись за новым заказом');
        }
      }
    }

    function distanceTo(p) {
      return Math.hypot(actor.x - p.x, actor.z - p.z);
    }

    function destinations() {
      const trainPoint = (trainStations[train.stopIndex] || platforms).reduce((a, b) => distanceTo(a) <= distanceTo(b) ? a : b);
      return [
        { id: 'drive', name: 'Прокат электромобилей', color: '#67d9e2', x: parking[0].x, z: parking[0].z },
        { id: 'bike', name: 'Велосипед', color: '#7ed691', x:bike.x, z:bike.z },
        ...scooters.map(vehicle=>({id:'scooter-'+vehicle.id,name:vehicle.name,color:'#73d5b9',x:vehicle.x,z:vehicle.z,transport:true})),
        ...roadCars.map(vehicle=>({id:'car-'+vehicle.id,name:vehicle.name,color:'#8ec2e2',x:vehicle.x,z:vehicle.z,transport:true})),
        ...vessels.map(vessel => ({id:vessel.kind,name:vessel.name,color:'#78cbff',...vessel.board})),
        { id: 'chase', name: 'Догонялки с охранником', color: '#ffad75', x:guard.x, z:guard.z },
        { id: 'mushrooms', name: 'Лесная корзинка', color: '#e2a769', ...Challenges.basket },
        { id: 'race', name: 'Гонка на электромобиле', color: '#adf2be', ...Challenges.raceSign },
        { id: 'photo', name: 'Фотоохота у воды', color: '#edb997', ...photoCourse.station },
        { id: 'skating', name: 'Роллер-клуб', color: '#86d8ad', ...Skating.station },
        { id: 'train', name: 'Паровозик', color: '#ffa665', ...trainPoint },
        { id: 'carousel', name: 'Свадебная карусель', color: '#ff9aa5', ...rideGate },
        { id: 'food-avenue', name: 'Хот-дог у каруселей', color: '#ffe27c', ...CentralAlley.hotdogAccess },
        { id: 'food', name: 'Хот-доги', color: '#ffe27c', ...food },
        { id: 'fish', name: 'Рыбалка', color: '#95dcaa', ...cast },
        { id: 'shore', name: 'Подход к причалу', color: '#78cbff', ...shore },
        { id: 'catamarans', name: 'Катамараны у моста', color: '#80ddf5', ...Waterfront.pier },
        ...venuePlaces,
        ...(world.places || [])
      ];
    }

    function nearest() {
      const clubPrompt={id:'skating-club',point:Skating.station,range:Skating.stationRange,label:'Роллер-клуб'};
      if (club.activeTrial()) return null;
      const jobTarget=club.errandTarget();
      if (jobTarget) return [jobTarget,clubPrompt].find(target=>distanceTo(target.point)<=target.range) || null;
      const onTrain = trainStations[train.stopIndex] || [];
      const targets = [
        ...carts.map(vehicle => ({id:'drive',point:vehicle,range:2.45,vehicle})),
        ...roadCars.map(vehicle=>({id:'drive',point:vehicle,range:3.05,vehicle})),
        ...scooters.map(vehicle=>({id:'scooter',point:vehicle,range:1.8,vehicle})),
        { id:'bike',point:bike,range:1.65,vehicle:bike },
        ...vessels.map(vehicle => ({id:vehicle.kind,point:vehicle.board,range:1.46,vehicle})),
        { id: 'carousel', point: rideGate, range: 2.35 },
        { id: 'food', point: food, range: 1.9 },
        { id: 'food', point: CentralAlley.hotdogAccess, range: 1.65 },
        { id: 'fish', point: cast, range: 1.35 },
        ...onTrain.map(point => ({ id: 'train', point, range: 2.25 })),
        ...platforms.map(point => ({ id: 'platform', point, range: 2.1 }))
      ];
      if (club.permitted() && world.openClub) targets.push(clubPrompt);
      if (!huntActive() && !photo.active) targets.push({id:'chase',point:guard,range:2.65});
      if (!routeStep() && !huntActive() && !photo.active) targets.push(delivery.phase === 'carrying'
        ? {id:'order-dropoff', point:orderDropoff, range:1.7}
        : {id:'order-pickup', point:orderPickup, range:1.6});
      if (canStartChallenge()) {
        targets.push({id:'race-start',point:Challenges.raceSign,range:2.6});
        if (hunt.phase === 'idle') targets.push({id:'hunt-start',point:Challenges.basket,range:2.4});
        if (photo.completed < Photo.tasks.length) targets.push({id:'photo-start',point:photoCourse.station,range:2.35});
      }
      if (hunt.phase === 'search') Challenges.mushrooms.forEach((point,index) => {
        if (!hunt.picked.includes(index)) targets.push({id:'mushroom',point,index,range:1.25});
      });
      if (hunt.phase === 'return') targets.push({id:'hunt-finish',point:Challenges.basket,range:2.4});
      targets.push(...venueTargets);
      return targets.filter(({ point, range }) => distanceTo(point) <= range)
        .sort((a, b) => Number(a.id === 'platform') - Number(b.id === 'platform') || distanceTo(a.point) - distanceTo(b.point))[0];
    }

    function prompt() {
      if (world.friendsOnly) return null;
      switch (state.mode) {
        case 'attraction': return {label:visit.time<visit.site.duration?'Закончить поездку':'Сойти с аттракциона'};
        case 'gallery': return {label:'Выйти из тира'};
        case 'cafe': return {label:'Выйти из кафе'};
        case 'drive': {
          const moving = Math.abs(actor.v) >= .35;
          if (state.vehicle === raceCart && moving) return null;
          const car = state.vehicle.kind==='car';
          const label=state.vehicle.model==='beetle' ? 'Выйти из «Жука»' : car ? 'Выйти из машины' : 'Выйти из машинки';
          const stopping=car ? 'Останови машину, чтобы выйти' : 'Останови машинку, чтобы выйти';
          return {label:moving ? stopping : label,disabled:moving};
        }
        case 'bike': return { label: Math.abs(actor.v) < .35 ? 'Сойти с велосипеда' : 'Остановись, чтобы сойти', disabled: Math.abs(actor.v) >= .35 };
        case 'scooter': return {label:Math.abs(actor.v)<.35 ? 'Завершить аренду самоката' : 'Остановись, чтобы сойти',
          disabled:Math.abs(actor.v)>=.35};
        case 'sail':
          if (angling.phase === 'reeling') return {id:'stow-line', label:'Смотать леску'};
          if (angling.phase === 'waiting') return linePrompt();
          if (distanceTo(fishingGround) <= fishingGround.range) {
            const moving = Math.abs(actor.v) > .35;
            return {id:'water-cast', label:moving ? 'Затормози, чтобы забросить' : 'Забросить удочку с борта',
              disabled:moving};
          }
          if (state.vehicle.entrancePier) {
            const near = distanceTo(state.vehicle.home) <= 2.75;
            return {label:entranceMooringReady(state.vehicle) ? 'Пришвартовать катамаран' :
              near ? 'Сбавь ход для швартовки' : 'Вернись к своему месту стоянки', disabled:!entranceMooringReady(state.vehicle)};
          }
          return {label:'Вернуться к причалу'};
        case 'train': return train.stopIndex >= 0 ? { label: 'Выйти из паровозика' }
          : state.requestStop ? { label: 'Выход на ближайшей остановке', disabled: true } : { label: 'Выйти на следующей остановке' };
        case 'carousel': return state.rideTime < RIDE_TIME ? { label: 'Карусель крутится', disabled: true } : { label: 'Сойти с карусели' };
        case 'fish': return linePrompt();
      }
      if (chase.active) return {id:'chase-stop',label:'Закончить догонялки'};
      const target = nearest(), id = target?.id;
      const vehicle = target?.vehicle;
      switch (id) {
        case 'skating-club':
        case 'skating-check':
        case 'skating-return': return {id,label:target.label};
        case 'drive': return {id,vehicle,label:vehicle.model==='beetle' ? 'Сесть за руль «Жука»' :
          vehicle.kind==='car' ? 'Сесть за руль машины' :
          'Сесть в электромобиль · ' + vehicle.color + ' · ' + vehicle.price + ' ₽'};
        case 'bike': return {id,vehicle,label:'Взять велосипед · ' + vehicle.price + ' ₽'};
        case 'scooter': return {id,vehicle,label:'Арендовать самокат · ' + vehicle.price + ' ₽'};
        case 'boat': return {id,vehicle,label:'Сесть в лодку · ' + vehicle.price + ' ₽'};
        case 'catamaran': return {id,vehicle,label:'Сесть на катамаран · ' + vehicle.price + ' ₽'};
        case 'chase': return {id,label:'Начать догонялки · ' + CHASE_TIME + ' с'};
        case 'hunt-start': return {id,label:'Начать «Лесную корзинку»'};
        case 'mushroom': return {id,index:target.index,label:'Собрать грибы'};
        case 'hunt-finish': return {id,label:'Сдать грибы · +' + MUSHROOM_REWARD + ' ₽'};
        case 'race-start': return {id,label:'Старт гонки · бесплатно'};
        case 'photo-start': return {id,label:photo.completed ? 'Продолжить фотоохоту' : 'Начать фотоохоту'};
        case 'venue': {
          const {site}=target;
          return {id,site,label:site.type==='cafe' ? 'Меню · ' + site.title : site.title+' · '+site.price+' ₽'};
        }
        case 'train': return { id, label: 'Сесть в паровозик · ' + TRAIN_TICKET + ' ₽' };
        case 'platform': return { id, label: 'Остановка паровозика', disabled: true };
        case 'carousel': return { id, label: 'На карусель · ' + RIDE_TICKET + ' ₽' };
        case 'food': return { id, label: state.snackTime ? 'Хот-дог в руке' : 'Купить хот-дог · ' + HOT_DOG + ' ₽', disabled: !!state.snackTime };
        case 'fish': return { id, label: 'Забросить удочку' };
        case 'order-pickup': return { id, label:'Взять заказ для проката' };
        case 'order-dropoff': return { id, label:'Отдать заказ' };
      }
      const visitor = world.nearVisitor?.(actor.x,actor.z);
      return visitor ? {id:'visitor',label:'Поговорить',visitor} : null;
    }

    function pay(price) {
      if (state.money < price) {
        say('Не хватает денег. За улов дают монеты.');
        return false;
      }
      state.money -= price;
      world.playSound?.('coin',{volume:.8});
      return true;
    }

    function act() {
      const action = prompt();
      if (!action || action.disabled) return;
      switch (state.mode) {
        case 'attraction':
        case 'gallery':
        case 'cafe':
          exitVenue();
          return;
        case 'drive':
        case 'bike':
        case 'scooter': {
          const vehicle = state.vehicle;
          const exits = vehicleExits(vehicle);
          if (exitAt(exits,vehicle.heading) && vehicle === raceCart) cancelRace();
          return;
        }
        case 'sail':
          if (action.id === 'water-cast') castFromBoat();
          else if (action.id === 'hook') {
            Object.assign(angling,{phase:'reeling',tension:.25,progress:0});
            state.fishTime = 0;
          } else if (action.id === 'stow-line') stowWaterLine();
          else dockVessel();
          return;
        case 'train':
          if (train.stopIndex >= 0) trainExit();
          else state.requestStop = true;
          return;
        case 'carousel':
          if (exitAt([rideGate, { x: rideGate.x - .85, z: rideGate.z - .55 },
            { x: rideGate.x + .85, z: rideGate.z - .55 }], 0)) completeRouteStep('carousel');
          return;
        case 'fish':
          if (action.id === 'hook') catchFish(55);
          else say('Крючок пуст');
          change('walk');
          return;
      }
      switch (action.id) {
        case 'skating-club': world.openClub?.(); break;
        case 'skating-check':
        case 'skating-return': club.check(action.id); break;
        case 'drive':
        case 'bike':
        case 'scooter': {
          const vehicle = action.vehicle;
          if (landBlocked(vehicle,vehicle.x,vehicle.z,vehicle.heading)) {
            say('Транспорт заблокирован');
            return;
          }
          if (!vehicle.price || pay(vehicle.price)) {
            change(action.id,vehicle,vehicle);
            world.playSound?.('board');
          }
          break;
        }
        case 'boat':
        case 'catamaran': {
          const vessel = action.vehicle;
          if (walkBlocked(vessel.board.x,vessel.board.z) || waterBlocked(vessel,vessel.x,vessel.z,vessel.heading)) {
            say('Место посадки занято');
            return;
          }
          if (pay(vessel.price)) {
            angling.landed = false;
            change('sail',vessel,vessel);
            world.playSound?.('board');
          }
          break;
        }
        case 'chase':
          Object.assign(chase,{active:true,lead:2.5,remaining:CHASE_TIME});
          say('Убегай от охранника!');
          break;
        case 'chase-stop':
          finishChase('Догонялки закончены');
          break;
        case 'hunt-start':
          hunt.phase = 'search';
          say('Собери грибы в шести местах и вернись к корзинке');
          break;
        case 'mushroom':
          hunt.picked.push(action.index);
          if (hunt.picked.length === Challenges.mushrooms.length) hunt.phase = 'return';
          state.messageTime = 0;
          world.playSound?.('pick');
          break;
        case 'hunt-finish':
          hunt.phase = 'complete';
          state.money += MUSHROOM_REWARD;
          world.playSound?.('pick');
          say('Лесная корзинка собрана · +' + MUSHROOM_REWARD + ' ₽');
          break;
        case 'race-start':
          startRace();
          break;
        case 'photo-start':
          photo.active = true;
          photo.time = 0;
          say('Найди точку съёмки по стрелке и открой камеру');
          break;
        case 'venue':
          enterVenue(action.site);
          break;
        case 'visitor':
          say(action.visitor);
          break;
        case 'train':
          if (state.gear.pass || pay(TRAIN_TICKET)) {
            change('train', train.units[1]);
            syncSeat();
            world.playSound?.('board');
          }
          break;
        case 'carousel':
          if (state.gear.pass || pay(RIDE_TICKET)) {
            state.angle = state.rideTime = 0;
            change('carousel', { ...rideGate, heading: 0 });
            syncSeat();
            world.playSound?.('latch');
          }
          break;
        case 'food':
          if (pay(HOT_DOG)) {
            state.snackTime = 3.5;
            state.snack = null;
            state.hotDogs++;
            world.playSound?.('serve');
            say('Хот-дог куплен · −' + HOT_DOG + ' ₽');
            completeRouteStep('food');
          }
          break;
        case 'order-pickup':
          Object.assign(delivery, {phase:'carrying',remaining:DELIVERY_TIME});
          say('Заказ у тебя · ' + DELIVERY_TIME + ' с на доставку');
          world.playSound?.('pick');
          break;
        case 'order-dropoff':
          cancelDelivery();
          state.money += DELIVERY_REWARD;
          say('Заказ доставлен · +' + DELIVERY_REWARD + ' ₽');
          world.playSound?.('coin');
          break;
        case 'fish':
          if (walkBlocked(cast.x, cast.z)) return;
          change('fish', { ...cast, heading: headingTo(cast, bobber) });
          waitForBite();
          world.playSound?.('splash');
          break;
      }
    }

    function checkpointVehicle() {
      const vehicle=state.vehicle;
      if (state.mode==='sail') return {mode:'sail',index:vessels.indexOf(vehicle)};
      if (state.mode==='bike') return {mode:'bike',index:0};
      if (state.mode==='scooter' || vehicle?.kind==='car') return {mode:state.mode,id:vehicle.id};
      if (state.mode==='drive' && vehicle!==raceCart) return {mode:'drive',index:carts.indexOf(vehicle)};
      return null;
    }

    function vehicleAtCheckpoint(saved) {
      if (!saved) return null;
      if (typeof saved.id==='string') {
        const vehicles=saved.mode==='scooter' ? scooters : saved.mode==='drive' ? roadCars : [];
        return vehicles.find(vehicle=>vehicle.id===saved.id);
      }
      if (!Number.isInteger(saved.index) || saved.index<0) return null;
      if (saved.mode==='sail') return vessels[saved.index];
      if (saved.mode==='drive') return carts[saved.index];
      return saved.mode==='bike' && saved.index===0 ? bike : null;
    }

    function restoreCheckpointVehicle(saved,pose) {
      const vehicle=vehicleAtCheckpoint(saved);
      if (!vehicle) return false;
      // The purchased vehicle is already present in the registry. Test its
      // new footprint while retaining the original identity of that vehicle.
      const blocked=saved.mode==='sail' ? waterBlocked(vehicle,pose.x,pose.z,pose.heading) :
        landBlocked(vehicle,pose.x,pose.z,pose.heading);
      if (blocked) return false;
      Object.assign(vehicle,pose,{steer:0,roll:0});
      change(saved.mode,pose,vehicle);
      return true;
    }

    function checkpointFallback(mode,saved) {
      const vehicle=vehicleAtCheckpoint(saved);
      if (vehicle?.board) return {...vehicle.board,heading:vehicle.heading};
      if (vehicle?.kind==='car' || vehicle?.kind==='scooter') {
        const nearby=vehicleExits(vehicle).find(p=>!walkBlocked(p.x,p.z));
        return {...(nearby || local(vehicle,vehicle.radius+.54,.25)),heading:vehicle.heading};
      }
      if (vehicle) return {...local(vehicle,.85,.25),heading:vehicle.heading};
      if (mode==='fish') return {...cast,heading:dock.heading};
      if (mode==='carousel') return {...rideGate,heading:0};
      if (mode==='train') {
        const point=platforms.reduce((a,b)=>distanceTo(a)<=distanceTo(b) ? a : b);
        return {...point,heading:actor.heading};
      }
      if (visit.site?.gate) return {...visit.site.gate};
      return null;
    }

    function restoreCheckpointWalk(pose) {
      if (walkBlocked(pose.x,pose.z)) return false;
      change('walk',pose);
      return true;
    }

    function vehicleExits(vehicle) {
      const sides=vehicle.model==='beetle' ? [-1,1] : [1,-1];
      return sides.flatMap(sign=>[0,-.7,.72].map(back=>local(vehicle,sign*(vehicle.radius+.54),back)));
    }

    function trainObstacles() {
      const obstacles = state.mode === 'train' || state.vehicle ? [] : [actor];
      const vehicles = state.vehicle === raceCart ? [...landVehicles,raceCart] : landVehicles;
      for (const vehicle of vehicles) {
        for (const back of [-vehicle.axle,0,vehicle.axle]) {
          obstacles.push({...local(vehicle,0,back),trainClearance:vehicle.radius});
        }
      }
      if (chase.active) obstacles.push(guard);
      return obstacles;
    }

    return { state, club, begin, leaveActivity, motion, tick, act, prompt, seat, destinations, trainObstacles,
      walkBlocked, cartBlocked, waterBlocked, trafficFootprint, trainStations, ride, rideGate, cast, bobber,
      route, routeStep, startRoute, routeLength:routeSteps.length,
      trackDelivery, cancelDelivery, deliveryStep, challengeStep, challengeControl, challengeAction, sailingGoal, stopWalking,
      photoTask, openPhotoCamera, recordPhoto, orderDish, buyUpgrade, upgrades: UPGRADES, galleryTarget, hitGallery, exitVenue,
      checkpointVehicle, checkpointFallback, restoreCheckpointVehicle, restoreCheckpointWalk };
  }

  function clearsTree(x, z) {
    // Keep the SUP approach and this stretch of shoreline open to the water.
    if(z> -242&&z< -187&&x>=222+.37*(z+242)&&x<=270)return true;
    if(z>=-269&&z<=-217&&x>=211+Math.abs(z+244)*.20&&x<=247)return true;
    if (x < dock.x - 3 || x > dock.x + dock.length + 3 || z < dock.z - 13 || z > dock.z + 3)
      return Waterfront.heightAt(x,z) !== null;
    const { across, along } = dockPosition(x, z);
    return Math.abs(across) < 2.05 && along > -1 && along < dock.length;
  }

  const api = { create, start, local, shortPier, pierDeckHeight, dockPlantClearance, oarPose, parking, bicycle, transport, tours, dock, berths, entranceBerths, fishingGround, photoCourse, dockHeight, clearsTree,
    cameraClearance, stops, CART_AXLE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ParkOuting = api;
})(typeof window !== 'undefined' ? window : globalThis);
