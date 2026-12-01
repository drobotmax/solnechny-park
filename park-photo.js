// Shore subjects and framing rules shared by the game and its tests.
(function (root) {
  'use strict';

  const Water = typeof module !== 'undefined' && module.exports ? require('./park-water.js') : root.ParkWater;

  const tasks = [
    {id:'buoy',title:'Буй крупным планом',hint:'С конца настила сними красный буй крупным планом'},
    {id:'gull',title:'Чайка над водой',hint:'Дождись, когда чайка взлетит с буйка'},
    {id:'pier',title:'Причал с воды',hint:'Возьми лодку или катамаран, отплыви к метке и сними причал целиком'}
  ];
  const feedingTask = {id:'elephant-feeding',title:'Слон берёт ветку',
    hint:'Дождись смотрителя у северной ограды и сними ветку в хоботе слона'};

  function atFeedingRail(actor, start) {
    // The north apron looks through the open railing, clear of the covered shelter.
    return actor.z <= start.z+5.45 && Math.hypot(actor.x-start.x,actor.z-start.z) <= 10;
  }

  function course(dock, buoy, local) {
    const at = (across,along) => local(dock,across,-along);
    const entrance = at(0,12.7);
    const tip = at(0,dock.length - 1.45), edge = at(0,dock.length - .05);
    return {station:{...at(.94,13.7),heading:dock.heading}, entrance, tip, buoy, heading:dock.heading,
      water:{...at(15,36),range:8}, pierEnds:[[dock.x,.14,dock.z],[edge.x,.23,edge.z]]};
  }

  function buoyLift(time) { return Water.LEVEL + .034 + Math.sin(time * 2) * .023; }

  function gullPose(course, seconds, time) {
    const elapsed = seconds % 10;
    const progress = Math.max(0,(elapsed-3)/7);
    const phase = Math.PI * 2 * progress;
    const across = 4.6 * Math.sin(phase), back = 3 * (1 - Math.cos(phase));
    const c = Math.cos(course.heading), s = Math.sin(course.heading);
    const perched = elapsed < 3;
    return {x:course.buoy.x + c*across-s*back, z:course.buoy.z + s*across+c*back,
      y:1.06 + buoyLift(time) + 2.35*Math.sin(Math.PI*progress),
      heading:course.heading + Math.atan2(4.6*Math.cos(phase),-3*Math.sin(phase)),
      pitch:perched ? 0 : .24*Math.cos(Math.PI*progress), wing:seconds * 18,
      dive:null, perched, airborne:progress > .055 && progress < .945};
  }

  function lensFov(base, aspect, zoom) {
    return 2 * Math.atan(Math.tan(base / 2) * Math.max(1,1.04/aspect) / zoom);
  }

  function project(view, projection, [x,y,z], radius = 0) {
    const depth = -(view[2]*x + view[6]*y + view[10]*z + view[14]);
    if (depth <= .08 || depth > 100) return null;
    const sx = projection[0] / depth, sy = projection[5] / depth;
    return {x:(view[0]*x + view[4]*y + view[8]*z + view[12])*sx,
      y:(view[1]*x + view[5]*y + view[9]*z + view[13])*sy, rx:radius*sx, ry:radius*sy};
  }

  function inFrame(point, edge = .89) {
    return point && Math.abs(point.x) + point.rx <= edge && Math.abs(point.y) + point.ry <= edge;
  }

  function distance(actor, point) { return Math.hypot(actor.x-point.x,actor.z-point.z); }

  function grade(id, route, frame) {
    const {actor,mode,view,projection,time,bird} = frame;
    function shot(hint, points = []) { return {ready:!hint,hint,points}; }
    if (id === feedingTask.id) {
      if (!frame.rail || !atFeedingRail(actor,frame.rail) || (mode!=='walk' && mode!=='free')) {
        return shot('Подойди к северной ограде у слонов');
      }
      const moment=frame.feeding;
      if (!moment) return shot('Дождись смотрителя с тележкой');
      const head=project(view,projection,moment.head,.45), branch=project(view,projection,moment.branch,.20);
      const points=[head,branch];
      if (!inFrame(head) || !inFrame(branch) || head.rx<.023) return shot('Возьми в кадр голову слона и ветку',points);
      if (!moment.taking) return shot('Дождись, когда слон возьмёт ветку',points);
      return shot(null,points);
    }
    if (id === 'pier') {
      if (mode !== 'sail') return shot('Этот кадр снимают с лодки или катамарана');
      if (distance(actor,route.water) > route.water.range) return shot('Отплыви к метке со стороны воды');
      const points = route.pierEnds.map(end => project(view,projection,end));
      if (!points.every(point => inFrame(point))) return shot('Возьми в кадр оба конца причала',points);
      if (Math.abs(points[0].x-points[1].x) < .32) return shot('Сними причал сбоку, чтобы были видны настил и берег',points);
      return shot(null,points);
    }

    if (mode !== 'walk' || distance(actor,route.tip) > 4.5) return shot('Подойди к концу настила');
    if (id === 'buoy') {
      const p = project(view,projection,[route.buoy.x,.48+buoyLift(time),route.buoy.z],.48);
      if (!inFrame(p,.73)) return shot('Наведи центр кадра на красный буй',[p]);
      if (Math.max(p.rx,p.ry) < .13) return shot('Приблизь буй зумом, чтобы были видны полосы',[p]);
      return shot(null,[p]);
    }
    if (id === 'gull' && bird) {
      const p = project(view,projection,[bird.x,bird.y,bird.z],.49);
      if (!bird.airborne) return shot('Дождись взлёта чайки у буйка',[p]);
      if (!inFrame(p) || p.rx < .023) return shot('Поймай летящую чайку в кадр',[p]);
      return shot(null,[p]);
    }
    return shot('Наведи камеру на цель');
  }

  const api = {tasks,feedingTask,atFeedingRail,course,buoyLift,gullPose,lensFov,project,grade};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ParkPhoto = api;
})(typeof window !== 'undefined' ? window : globalThis);
