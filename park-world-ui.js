// The venue panel and the independent survival HUD share the park's input loop.
(function (root) {
  'use strict';

  function create(game) {
    const get=id=>document.getElementById(id);
    const panel=get('venueInfo'), targets=get('galleryTargets'), dishList=get('cafeDishes');
    const health=get('survivalHealth'), stamina=get('survivalEnergy'), charge=get('survivalCharge');
    const survivors=get('survivalHud'), pulse=get('survivalPulse'), end=get('survivalEnd'), aim=get('survivalAim');
    let targetPoints=null, targetSite=null;
    function set(element,value) { if (element.textContent!==value) element.textContent=value; }

    const dishes=ParkVenues.dishes.map(dish=>{
      const button=document.createElement('button');
      button.type='button';
      button.textContent=dish.title+' · '+dish.price+' ₽';
      button.addEventListener('click',()=>game.outing().orderDish(dish.id));
      return button;
    });
    dishList.append(...dishes);
    const plates=Array.from({length:6},(_,i)=>{
      const button=document.createElement('button');
      button.type='button';
      button.className='gallery-target';
      button.setAttribute('aria-label','Мишень '+(i+1));
      button.addEventListener('click',()=>game.outing().hitGallery(i));
      return button;
    });
    targets.append(...plates);

    get('venueExit').addEventListener('click',()=>game.outing().exitVenue());
    get('survive').addEventListener('click',game.startSurvival);
    get('survivalRestart').addEventListener('click',game.startSurvival);
    get('survivalHome').addEventListener('click',game.home);
    pulse.addEventListener('pointerdown',event=>{
      event.preventDefault();
      if (event.isTrusted) pulse.setPointerCapture(event.pointerId);
      game.pulse(true);
    });
    for (const event of ['pointerup','pointercancel','lostpointercapture']) pulse.addEventListener(event,()=>game.pulse(false));
    pulse.addEventListener('click',event=>{ if (event.detail===0) { game.pulse(true); game.pulse(false); } });

    function hide() {
      panel.hidden=targets.hidden=survivors.hidden=pulse.hidden=end.hidden=aim.hidden=true;
      document.body.classList.remove('venue-mode','gallery-mode','survival','survival-hit');
    }

    function venue() {
      const o=game.outing(), state=o.state, entry=state.visit.site;
      const active=!!entry, gallery=state.mode==='gallery', cafe=state.mode==='cafe';
      document.body.classList.toggle('venue-mode',active);
      document.body.classList.toggle('gallery-mode',gallery);
      panel.hidden=!active;
      targets.hidden=!gallery || state.visit.time>=entry.duration;
      if (!active) return;
      set(get('venueName'),entry.title);
      const remaining=entry.duration ? Math.ceil(entry.duration-state.visit.time) : 0;
      const wallet=state.money+' ₽';
      set(get('venueDetails'),cafe ? wallet : gallery
        ? state.visit.score+' очк. · '+(remaining ? remaining+' с · цель 10 очков' : state.visit.won ? 'Приз +100 ₽' : 'Сеанс завершён')
        : remaining ? 'Поездка · '+remaining+' с' : 'Поездка завершена');
      set(get('venueNotice'),state.messageTime>0 ? state.message : '');
      dishList.hidden=!cafe;
      if (cafe) dishes.forEach((button,i)=>{button.disabled=!!state.snackTime || state.money<ParkVenues.dishes[i].price;});
    }

    function place(button,point) {
      button.hidden=!point || Math.abs(point.x)>.98 || Math.abs(point.y)>.98;
      if (button.hidden) return;
      button.style.left=((point.x+1)*50).toFixed(2)+'%';
      button.style.top=((1-point.y)*50).toFixed(2)+'%';
    }

    function projectGallery(view,projection) {
      const o=game.outing(), target=o.galleryTarget(), site=o.state.visit.site;
      if (!target) return;
      if (targetSite!==site) {targetSite=site; targetPoints=ParkVenues.targetPositions(site);}
      plates.forEach((button,i)=>{
        const lit=i===target.index && o.state.visit.lastHit!==target.turn;
        button.dataset.lit=String(lit);
        button.dataset.bonus=String(lit && target.bonus);
        place(button,ParkPhoto.project(view,projection,targetPoints[i]));
      });
    }

    function survival(state,energy,capacity) {
      document.body.classList.toggle('survival-hit',state.impact>0 && !state.over);
      survivors.hidden=false;
      pulse.hidden=state.over;
      end.hidden=!state.over;
      if (state.over) aim.hidden=true;
      health.value=state.health;
      stamina.value=energy;
      stamina.max=capacity;
      charge.value=state.charge;
      set(get('survivalWave'),state.wait>0 ? 'Волна '+(state.wave+1)+' через '+Math.ceil(state.wait)+' с' :
        'Волна '+state.wave+' · цели '+state.enemies.length+' · '+Math.ceil(state.left)+' с');
      set(get('survivalLife'),'Здоровье '+state.health+'/'+ParkSurvival.health);
      set(get('survivalScore'),state.score+' очк. · рекорд '+Math.max(state.best,state.score));
      if (state.over) set(get('survivalResult'),state.score+' очк. · волна '+state.wave);
    }

    function placeAim(view,projection,point) { place(aim,ParkPhoto.project(view,projection,point)); }
    return {hide,venue,projectGallery,survival,placeAim};
  }

  root.ParkWorldUI={create};
})(window);
