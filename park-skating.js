// The roller club's hand checks and slalom share the same paved park avenue.
(function (root) {
  'use strict';
  const station={x:44.3,z:-252,heading:2.86};
  const prices={skates:360,bearings:180};
  const speeds={standard:5.45,bearings:6.30,rough:2.05};
  const duration=14, stationRange=2.25, checkRange=1.3, retryRange=6;
  const courseHalfWidth=2.45;
  const clamp=(value,lo,hi)=>Math.max(lo,Math.min(hi,value));
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const heading=2.88;
  function lane(z,offset) {
    const x=z<=-239 ? 44.3+(z+256)*(4.9/17) : 49.2+(z+239)*.2;
    return {x:x+Math.cos(heading)*offset,z:z+Math.sin(heading)*offset};
  }
  const errand=[
    {...lane(-245,1.55),name:'Конус у старта'},
    {...lane(-233,-1.55),name:'Конус у поворота'},
    {...lane(-221,1.55),name:'Конус у финиша'}
  ];
  const gates=[-247,-242,-237,-232,-227,-222,-217].map((z,i)=>({
    ...lane(z,i%2 ? -.87 : .87),heading,radius:.73
  }));

  function isPaved(surface) { return surface===2 || surface===3 || surface===11; }

  function crossing(gate,from,to) {
    const fx=Math.sin(gate.heading),fz=-Math.cos(gate.heading);
    const side=p=>fx*(p.x-gate.x)+fz*(p.z-gate.z);
    const a=side(from),b=side(to);
    if (a>0 || b<=0 || b<=a) return null;
    const t=-a/(b-a),x=from.x+(to.x-from.x)*t,z=from.z+(to.z-from.z)*t;
    return Math.abs((x-gate.x)*(-fz)+(z-gate.z)*fx)<=gate.radius ? t : null;
  }

  function create(actor,outing,world,notify,canStart) {
    const state={owned:false,equipped:false,bearings:false,loaned:false,
      errand:{phase:'idle',index:0,cleared:false},
      trial:{phase:'idle',countdown:0,remaining:duration,passed:0,best:null,won:false}};
    let previousEquipment=false, resultPosition=null;

    function snapshot() {
      const {owned,equipped,bearings,loaned,errand:job,trial}=state;
      return {version:1,owned,equipped:loaned ? previousEquipment : equipped,bearings,
        errand:{index:job.index,active:job.phase==='active',cleared:job.cleared},
        trial:{best:trial.best,won:trial.won}};
    }

    function changed() { world.clubChanged?.(snapshot()); }
    function permitted() { return outing.mode==='walk' && (world.equipmentAllowed?.() ?? true); }
    function near() { return distance(actor,station)<=stationRange; }
    function activeTrial() { return state.trial.phase==='countdown' || state.trial.phase==='running'; }
    function active() { return state.errand.phase==='active' || activeTrial(); }
    function onSkates() { return permitted() && (state.loaned || state.equipped); }
    function inTrialLane(x,z) {
      return activeTrial() && z>=station.z-1 && z<=gates[gates.length-1].z+2 &&
        Math.abs(x-lane(z,0).x)<=courseHalfWidth;
    }

    function resetTrial() {
      if (state.loaned) state.equipped=previousEquipment;
      state.loaned=false;
      Object.assign(state.trial,{phase:'idle',countdown:0,remaining:duration,passed:0});
      resultPosition=null;
    }

    function finishTrial(phase) {
      resetTrial();
      state.trial.phase=phase;
      resultPosition={x:actor.x,z:actor.z};
    }

    function restore(data) {
      if (!data || data.version!==1 || typeof data!=='object') return false;
      resetTrial();
      const job=data.errand, record=data.trial;
      const cleared=job?.cleared===true;
      const won=record?.won===true;
      state.owned=data.owned===true || cleared || won;
      state.bearings=state.owned && (cleared||won) && data.bearings===true;
      const resume=!cleared && job?.active===true;
      state.equipped=state.owned && !resume && data.equipped===true;
      state.errand.phase=cleared ? 'finished' : resume ? 'active' : 'idle';
      state.errand.index=cleared ? errand.length : Number.isInteger(job?.index) ? clamp(job.index,0,errand.length) : 0;
      state.errand.cleared=cleared;
      state.trial.won=won;
      state.trial.best=won && Number.isFinite(record?.best) && record.best>0 && record.best<=duration ? record.best : null;
      return true;
    }

    function purchase(item) {
      if (!permitted() || !near() || activeTrial()) return false;
      if (item==='skates' && !state.owned && outing.money>=prices.skates) {
        outing.money-=prices.skates;
        state.owned=true;
        notify('Ролики куплены · их можно надеть');
      } else if (item==='bearings' && state.owned && !state.bearings &&
          (state.errand.cleared || state.trial.won) && outing.money>=prices.bearings) {
        outing.money-=prices.bearings;
        state.bearings=true;
        notify('Быстрые подшипники установлены');
      } else return false;
      world.playSound?.('coin');
      changed();
      return true;
    }

    function canToggle() {
      return permitted() && state.owned && !activeTrial() && Math.abs(actor.v || 0)<=.3;
    }

    function pauseErrand() {
      if (state.errand.phase!=='active') return false;
      state.errand.phase='idle';
      return true;
    }

    function toggle() {
      if (!canToggle()) return false;
      const deferred=pauseErrand();
      state.equipped=!state.equipped;
      notify(deferred ? 'Ролики надеты · проверка трассы отложена' :
        state.equipped ? 'Ролики надеты · быстрее на асфальте' : 'Ролики сняты');
      changed();
      return true;
    }

    function startErrand() {
      const job=state.errand;
      if (!permitted() || !near() || !canStart() || active() || job.cleared) return false;
      state.equipped=false;
      job.phase='active';
      notify('Проверка трассы · отметь три конуса пешком');
      changed();
      return true;
    }

    function beginTrial() {
      resultPosition=null;
      previousEquipment=state.equipped;
      state.loaned=true;
      Object.assign(state.trial,{phase:'countdown',countdown:2,remaining:duration,passed:0});
      notify('Слалом · пройди ворота по порядку');
      return true;
    }

    function startSlalom() {
      if (!permitted() || !near() || !canStart() || active() || Math.abs(actor.v || 0)>.3) return false;
      return beginTrial();
    }

    function canRetrySlalom() {
      return !!resultPosition && permitted() && !active() && canStart() && distance(actor,resultPosition)<=retryRange;
    }

    function retrySlalom() {
      return canRetrySlalom() && beginTrial();
    }

    function cancel() {
      if (activeTrial()) {
        resetTrial();
        notify('Заезд слалома прерван');
      } else if (pauseErrand()) {
        notify('Проверку можно продолжить в роллер-клубе');
      } else return false;
      changed();
      return true;
    }

    function errandTarget() {
      if (!permitted() || state.errand.phase!=='active') return null;
      const {index}=state.errand;
      return index<errand.length ? {id:'skating-check',point:errand[index],range:checkRange,
        label:'Отметить конус · '+(index+1)+'/'+errand.length}
        : {id:'skating-return',point:station,range:stationRange,label:'Сдать проверку трассы'};
    }

    function check(id) {
      const target=errandTarget();
      if (!target || target.id!==id || distance(actor,target.point)>target.range || onSkates()) return false;
      const job=state.errand;
      if (id==='skating-check') {
        job.index++;
        notify(job.index===errand.length ? 'Все конусы отмечены · вернись в клуб' : 'Конус отмечен');
        world.playSound?.('pick');
      } else {
        job.phase='finished';job.cleared=true;
        const award=!state.owned;
        state.owned=true;
        notify(award ? 'Проверка пройдена · ролики твои' : 'Проверка пройдена · быстрые подшипники доступны');
        world.playSound?.('coin');
      }
      changed();
      return true;
    }

    function timeBeforeMove(dt) {
      const {trial}=state;
      if (trial.phase!=='countdown') return dt;
      const waiting=Math.min(trial.countdown,dt);
      trial.countdown-=waiting;
      if (trial.countdown>1e-8) return 0;
      trial.countdown=0;
      trial.phase='running';
      return dt-waiting;
    }

    function trialStep(dt,from) {
      const {trial}=state;
      if (trial.phase!=='running') return;
      const fraction=crossing(gates[trial.passed],from,actor);
      if (fraction!==null && trial.remaining>=dt*fraction) {
        trial.passed++;
        world.playSound?.('tick');
        if (trial.passed===gates.length) {
          const elapsed=Math.round((duration-trial.remaining+dt*fraction)*100)/100;
          trial.best=trial.best===null ? elapsed : Math.min(elapsed,trial.best);
          const award=!state.owned;
          trial.won=true;
          state.owned=true;
          finishTrial('finished');
          trial.passed=gates.length;
          trial.remaining=duration-elapsed;
          notify(award ? 'Слалом пройден · ролики твои' : 'Слалом пройден · '+elapsed.toFixed(2)+' с');
          changed();
          return;
        }
      }
      trial.remaining-=dt;
      if (trial.remaining>0) return;
      finishTrial('failed');
      trial.remaining=0;
      notify('Время вышло');
    }

    function challengeStep() {
      const target=errandTarget();
      if (target) return {point:target.point,label:target.id==='skating-return' ? target.label :
        'Проверка трассы · '+target.point.name.toLowerCase()+' '+(state.errand.index+1)+'/'+errand.length};
      const {trial}=state;
      if (trial.phase==='countdown') return {point:gates[0],label:'Слалом · старт через '+Math.ceil(trial.countdown)};
      if (trial.phase==='running') return {point:gates[trial.passed],
        label:'Слалом · ворота '+(trial.passed+1)+'/'+gates.length+' · '+Math.ceil(trial.remaining)+' с'};
      return null;
    }

    return {state,snapshot,restore,purchase,canToggle,toggle,startErrand,startSlalom,cancel,onSkates,active,activeTrial,inTrialLane,near,
      permitted,errandTarget,check,canRetrySlalom,retrySlalom,timeBeforeMove,trialStep,challengeStep,resetTrial};
  }

  const api={station,stationRange,errand,gates,prices,speeds,duration,isPaved,crossing,create};
  if (typeof module!=='undefined'&&module.exports) module.exports=api;
  else root.ParkSkating=api;
})(typeof window!=='undefined'?window:globalThis);
