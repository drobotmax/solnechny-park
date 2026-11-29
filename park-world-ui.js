// The venue panel and the independent survival HUD share the park's input loop.
(function (root) {
  'use strict';

  function create(game) {
    const get=id=>document.getElementById(id);
    const panel=get('venueInfo'), targets=get('galleryTargets'), dishList=get('cafeDishes');
    const health=get('survivalHealth'), stamina=get('survivalEnergy');
    const survivors=get('survivalHud'), controls=get('survivalControls'), end=get('survivalEnd'), aim=get('survivalAim');
    const fire=get('survivalFire'), reload=get('survivalReload'), reloadBar=get('survivalReloadProgress');
    const weaponButtons=[...get('survivalWeapons').querySelectorAll('[data-weapon]')];
    const reloadNote=get('survivalActionNote'), pointerHelp=get('survivalPointerHelp'), capture=get('survivalMouse');
    let triggerPointer=null, currentNight=null;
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
    weaponButtons.forEach(button=>button.addEventListener('click',()=>game.select(button.dataset.weapon)));
    reload.addEventListener('click',game.reload);
    capture.addEventListener('click',game.captureMouse);
    fire.addEventListener('pointerdown',event=>{
      if (triggerPointer!==null || event.button!==0) return;
      event.preventDefault();
      triggerPointer=event.pointerId;
      try { fire.setPointerCapture(event.pointerId); } catch (error) { /* A cancelled touch may already be gone. */ }
      game.trigger(true);
    });
    for (const type of ['pointerup','pointercancel','lostpointercapture']) {
      fire.addEventListener(type,event=>{
        if (event.pointerId!==triggerPointer) return;
        triggerPointer=null;
        game.trigger(false,type!=='pointerup');
      });
    }
    fire.addEventListener('click',event=>{ if (event.detail===0) { game.trigger(true);game.trigger(false); } });

    function resetTrigger() {
      const pointer=triggerPointer;
      triggerPointer=null;
      if (pointer!==null && fire.hasPointerCapture(pointer)) fire.releasePointerCapture(pointer);
    }

    function hide() {
      panel.hidden=targets.hidden=survivors.hidden=controls.hidden=end.hidden=aim.hidden=true;
      resetTrigger();
      currentNight=null;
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

    function survival(state,energy,capacity,locked,canCapture) {
      currentNight=state;
      document.body.classList.toggle('survival-hit',state.impact>0 && !state.over);
      survivors.hidden=false;
      controls.hidden=state.over;
      end.hidden=!state.over;
      if (state.over) aim.hidden=true;
      health.value=state.health;
      stamina.value=energy;
      stamina.max=capacity;
      set(get('survivalWave'),state.wait>0 ? 'Волна '+(state.wave+1)+' через '+Math.ceil(state.wait)+' с' :
        'Волна '+state.wave+' · зомби '+state.enemies.length+' · '+Math.ceil(state.left)+' с');
      set(get('survivalLife'),state.health+'/'+ParkSurvival.health);
      set(get('survivalScore'),state.score+' очк. · рекорд '+Math.max(state.best,state.score));
      if (state.over) {
        resetTrigger();
        set(get('survivalResult'),state.score+' очк. · волна '+state.wave);
        return;
      }
      const ammo=state.ammo[state.weapon], spec=ParkSurvival.weapons[state.weapon];
      weaponButtons.forEach(button=>{
        const selected=String(button.dataset.weapon===state.weapon);
        if (button.getAttribute('aria-pressed')!==selected) button.setAttribute('aria-pressed',selected);
      });
      pointerHelp.hidden=locked;
      capture.hidden=!canCapture;
      reload.hidden=get('survivalAmmo').hidden=!ammo;
      reloadBar.hidden=!state.reloading;
      if (ammo) {
        set(get('survivalMagazine'),String(ammo.rounds));
        set(get('survivalReserve'),'/ '+ammo.reserve);
        reload.disabled=!!state.reloading || state.equip>0 || ammo.rounds>=spec.capacity || !ammo.reserve;
        if (state.reloading) reloadBar.value=1-state.reloading/spec.reload;
      }
      set(reloadNote,state.reloading ? 'Перезарядка' : !ammo ? 'Ближний бой' : !ammo.rounds ? 'Нет патронов' : '');
      set(fire.firstElementChild,ammo ? 'Огонь' : 'Удар');
    }

    function placeAim(x,y,focal) {
      if (!currentNight || currentNight.over) return;
      const spec=ParkSurvival.weapons[currentNight.weapon], kick=currentNight.shot?.age<.09 ? 3 : 0;
      aim.hidden=false;
      aim.style.left=((x+1)*50).toFixed(2)+'%';
      aim.style.top=((1-y)*50).toFixed(2)+'%';
      aim.style.setProperty('--aim-gap',Math.round(Math.max(6,spec.spread*focal*.74)+kick)+'px');
      aim.dataset.weapon=currentNight.weapon;
      aim.dataset.hit=currentNight.hit>0?(currentNight.down?'down':'hit'):'';
    }
    return {hide,venue,projectGallery,survival,placeAim,resetTrigger};
  }

  root.ParkWorldUI={create};
})(window);
