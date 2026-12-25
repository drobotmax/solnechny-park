// The venue panel and the independent survival HUD share the park's input loop.
(function (root) {
  'use strict';

  function create(game) {
    const get=id=>document.getElementById(id);
    const panel=get('venueInfo'), targets=get('galleryTargets'), dishList=get('cafeDishes');
    const health=get('survivalHealth'), stamina=get('survivalEnergy');
    const survivors=get('survivalHud'), controls=get('survivalControls'), end=get('survivalEnd'), aim=get('survivalAim');
    const fire=get('survivalFire'), reload=get('survivalReload'), reloadBar=get('survivalReloadProgress');
    const stick=get('survivalStick'), precision=get('survivalPrecision');
    const prep=get('survivalPrep'), supplies=get('survivalSupplies'), next=get('survivalNext'), rearm=get('survivalRearm');
    const weaponButtons=[...get('survivalWeapons').querySelectorAll('[data-weapon]')];
    const reloadNote=get('survivalActionNote'), pointerHelp=get('survivalPointerHelp'), capture=get('survivalMouse');
    let triggerPointer=null, stickPointer=null, currentNight=null;
    let targetPoints=null, targetSite=null;
    function set(element,value) { if (element.textContent!==value) element.textContent=value; }

    const dishes=ParkVenues.dishes.map(dish=>{
      const button=document.createElement('button');
      button.type='button';
      button.textContent=dish.title+' · '+dish.price+' ₽';
      button.addEventListener('click',()=>game.outing().orderDish(dish.id));
      return button;
    });
    const upgradeSpecs=[
      {id:'proRod',title:'Спиннинг',price:250},
      {id:'pass',title:'Абонемент дня',price:350}
    ];
    const upgradeButtons=upgradeSpecs.map(spec=>{
      const button=document.createElement('button');
      button.type='button';
      button.textContent=spec.title+' · '+spec.price+' ₽';
      button.addEventListener('click',()=>game.outing().buyUpgrade?.(spec.id));
      return button;
    });
    dishList.append(...dishes,...upgradeButtons);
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
    function action(button,callback) {
      button.addEventListener('click',event=>{
        callback();
        if (event.pointerType==='mouse') game.focus();
      });
    }
    weaponButtons.forEach(button=>action(button,()=>game.select(button.dataset.weapon)));
    action(reload,game.reload);
    action(precision,game.precision);
    action(next,game.nextWave);
    action(rearm,game.rearm);
    capture.addEventListener('click',game.captureMouse);

    function capturePointer(element,id) {
      try { element.setPointerCapture(id); } catch (error) { /* The pointer may have ended. */ }
    }
    fire.addEventListener('pointerdown',event=>{
      if (triggerPointer!==null || event.button!==0) return;
      event.preventDefault();
      const touch=event.pointerType!=='mouse';
      triggerPointer={id:event.pointerId,x:event.clientX,y:event.clientY,touch};
      fire.classList.add('held');
      capturePointer(fire,event.pointerId);
      game.trigger(true,false,touch);
    });
    fire.addEventListener('pointermove',event=>{
      if (!triggerPointer?.touch || triggerPointer.id!==event.pointerId) return;
      game.look(event.clientX-triggerPointer.x,event.clientY-triggerPointer.y);
      triggerPointer.x=event.clientX;triggerPointer.y=event.clientY;
    });
    for (const type of ['pointerup','pointercancel','lostpointercapture']) {
      fire.addEventListener(type,event=>{
        if (event.pointerId!==triggerPointer?.id) return;
        triggerPointer=null;
        fire.classList.remove('held');
        game.trigger(false,type!=='pointerup');
      });
    }
    fire.addEventListener('click',event=>{ if (event.detail===0) { game.trigger(true);game.trigger(false); } });

    function moveStick(event) {
      if (event.pointerId!==stickPointer?.id) return;
      const dx=event.clientX-stickPointer.x,dy=event.clientY-stickPointer.y;
      const distance=Math.hypot(dx,dy),radius=stickPointer.radius, ratio=Math.min(1,radius/(distance||1));
      const push=Math.max(0,(Math.min(1,distance/radius)-.13)/.87)/(distance||1);
      const forward=-dy*push,right=dx*push,sprint=forward>.80 && distance>=radius;
      stick.style.setProperty('--stick-x',dx*ratio+'px');
      stick.style.setProperty('--stick-y',dy*ratio+'px');
      stick.classList.toggle('sprint',sprint);
      game.move(right,forward,sprint);
    }
    stick.addEventListener('pointerdown',event=>{
      if (stickPointer || event.button!==0) return;
      event.preventDefault();
      const box=stick.getBoundingClientRect();
      stickPointer={id:event.pointerId,x:box.left+box.width/2,y:box.top+box.height/2,radius:box.width*.34};
      stick.classList.add('held');
      capturePointer(stick,event.pointerId);
      moveStick(event);
    });
    stick.addEventListener('pointermove',moveStick);
    for (const type of ['pointerup','pointercancel','lostpointercapture']) {
      stick.addEventListener(type,event=>{ if (event.pointerId===stickPointer?.id) restStick(); });
    }

    function restStick() {
      stickPointer=null;
      stick.classList.remove('held','sprint');
      stick.style.removeProperty('--stick-x');stick.style.removeProperty('--stick-y');
      game.move(0,0,false);
    }

    function resetInputs() {
      const fireId=triggerPointer?.id,stickId=stickPointer?.id;
      triggerPointer=null;
      fire.classList.remove('held');
      restStick();
      if (fireId!==undefined && fire.hasPointerCapture(fireId)) fire.releasePointerCapture(fireId);
      if (stickId!==undefined && stick.hasPointerCapture(stickId)) stick.releasePointerCapture(stickId);
    }

    function hide() {
      panel.hidden=targets.hidden=survivors.hidden=controls.hidden=end.hidden=aim.hidden=true;
      resetInputs();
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
      if (cafe) {
        dishes.forEach((button,i)=>{button.disabled=!!state.snackTime || state.money<ParkVenues.dishes[i].price;});
        upgradeButtons.forEach((button,i)=>{
          const spec=upgradeSpecs[i], owned=!!state.gear?.[spec.id];
          set(button, owned ? spec.title+' · куплено' : spec.title+' · '+spec.price+' ₽');
          button.disabled=owned || state.money<spec.price;
        });
      }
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

    function survival(state,energy,capacity,input,aiming) {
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
      prep.hidden=state.over || state.wait<=.10;
      if (!prep.hidden) {
        const rest=state.rest, gains=[];
        if (rest?.refilled) gains.push('патроны +'+rest.refilled);
        if (rest?.healed) gains.push('здоровье +1');
        set(supplies,rest ? (rest.cleared?'Волна отбита':'Время вышло')+(gains.length?' · '+gains.join(' · '):'') : '');
        supplies.hidden=!rest;
        rearm.hidden=!game.canRearm();
        set(next.firstElementChild,state.wave?'Следующая волна':'Начать волну');
      }
      if (state.over) {
        if (triggerPointer || stickPointer) resetInputs();
        set(get('survivalResult'),state.score+' очк. · волна '+state.wave);
        return;
      }
      const ammo=state.ammo[state.weapon], spec=ParkSurvival.weapons[state.weapon];
      weaponButtons.forEach(button=>{
        const selected=String(button.dataset.weapon===state.weapon);
        if (button.getAttribute('aria-pressed')!==selected) button.setAttribute('aria-pressed',selected);
      });
      pointerHelp.hidden=input.locked;
      pointerHelp.dataset.capture=input.lockDenied?'fallback':input.lockRequest?'pending':'available';
      capture.hidden=!input.canCapture;
      capture.disabled=!!input.lockRequest;
      precision.hidden=reload.hidden=get('survivalAmmo').hidden=!ammo;
      const pressed=String(aiming);
      if (precision.getAttribute('aria-pressed')!==pressed) precision.setAttribute('aria-pressed',pressed);
      reloadBar.hidden=!state.reloading;
      if (ammo) {
        set(get('survivalMagazine'),String(ammo.rounds));
        set(get('survivalReserve'),'/ '+ammo.reserve);
        reload.disabled=!!state.reloading || state.equip>0 || ammo.rounds>=spec.capacity || !ammo.reserve;
        if (state.reloading) reloadBar.value=1-state.reloading/spec.reload;
      }
      set(reloadNote,state.bannerTime>0 ? state.banner : state.reloading ? 'Перезарядка' : !ammo ? 'Ближний бой' : !ammo.rounds ? 'Нет патронов' : '');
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
    return {hide,venue,projectGallery,survival,placeAim,resetInputs};
  }

  root.ParkWorldUI={create};
})(window);
