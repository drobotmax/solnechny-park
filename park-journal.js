// Menu projection for the current walk; saves and club actions belong to the game.
(function (root) {
  'use strict';

  const actions=[
    'clubBuySkates','clubEquip','clubErrand','clubSlalom',
    'clubBuyBearings','clubGo','saveWalk'
  ];
  const number=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2});
  const rubles=value=>Number.isFinite(value)?number.format(value)+' ₽':'';
  const searchable=value=>value.toLocaleLowerCase('ru-RU').replace(/ё/g,'е');

  function matchingRoute(terms,tags,query,category){
    const words=searchable(query).trim().split(/\s+/), index=searchable(terms);
    return (!category || tags.split(/\s+/).includes(category)) &&
      words.every(word=>index.includes(word));
  }

  function create({action,document=root.document}={}){
    const byId=id=>document.getElementById(id);
    const text=(id,value)=>{
      const node=byId(id);
      if(node.textContent!==value)node.textContent=value;
    };
    const available=(id,value)=>{byId(id).disabled=!value;};
    const priced=(label,value)=>rubles(value)?label+' · '+rubles(value):label;
    const routes=[...document.querySelectorAll('#menuQuickStart [data-start-tour]')];
    const query=byId('routeSearch'),filter=byId('routeFilter');
    function filterRoutes(){
      let visible=0;
      for(const route of routes){
        const show=matchingRoute(route.textContent+' '+(route.dataset.routeTerms||''),
          route.dataset.routeTags||'',query.value,filter.value);
        route.hidden=!show;
        if(show)visible++;
      }
      byId('routeEmpty').hidden=visible!==0;
    }
    query.addEventListener('input',filterRoutes);
    filter.addEventListener('change',filterRoutes);
    filterRoutes();

    for(const id of actions)byId(id).addEventListener('click',()=>action?.(id));

    function render(model={}){
      const {club={},wallet,saveStatus}=model;
      text('walkLocationLabel',model.positionSaved?'Сохранённое место':'Место прогулки');
      text('walkLocation',model.location||'Главный вход');
      text('walkObjective',model.objective ? 'Текущая цель · '+model.objective : '');
      byId('walkObjective').hidden=!model.objective;
      text('walkWallet',rubles(wallet)||'—');
      text('walkEquipment',model.equipment||'Пешком');
      text('walkSaveStatus',saveStatus||'');
      text('clubSaveStatus',saveStatus||'');
      available('saveWalk',model.canSave);

      text('clubState',club.loaned?'Прокатные ролики надеты':club.equipped?'Свои ролики надеты':
        club.owned?'Свои ролики в рюкзаке':'Роликов пока нет');
      text('clubBlockedReason',club.blockedReason||'');
      const shortForSkates=Number.isFinite(wallet)&&wallet<club.skatesPrice;
      const gearHint=club.owned ? club.equipHint||'' : shortForSkates ?
        'Получи пару за проверку трассы. Для слалома есть прокат.' :
        'Купи ролики у стойки или получи пару за проверку трассы.';
      text('clubGear',gearHint);
      byId('clubGear').hidden=!gearHint;
      const progress=Math.min(3,Math.max(0,Math.trunc(club.errandProgress)||0));
      text('clubErrandProgress',club.errandCleared?'Проверка сдана':
        progress===3?'Все конусы отмечены. Вернись к стойке.':'Отмечено '+progress+' из 3 конусов');
      const cones=byId('clubCones');
      cones.value=club.errandCleared?3:progress;
      text('clubSlalomRecord',Number.isFinite(club.trialBest)&&club.trialBest>0?
        'Лучшее время — '+number.format(club.trialBest)+' с':club.trialWon?
        'Слалом пройден':club.trialGateCount?
        'На прокатных роликах пройди '+club.trialGateCount+' ворот за '+club.trialTime+' с. Флажки покажут следующие ворота.':
        'Пройди ворота по порядку на прокатных роликах.');
      const bearingUnlocked=club.errandCleared||club.trialWon;
      const short=Number.isFinite(wallet)&&wallet<club.bearingsPrice;
      text('clubBearingState',club.bearings?'Установлены':bearingUnlocked?
        short?'Доступны, но пока не хватает денег.':'Доступны у стойки.':
        'Откроются после проверки трассы или победы в слаломе.');

      text('clubBuySkates',priced('Купить ролики',club.skatesPrice));
      byId('clubBuySkates').hidden=!!club.owned;
      text('clubEquip',club.equipped?'Снять ролики':'Надеть ролики и поехать');
      byId('clubEquip').hidden=!club.owned;
      byId('clubEquip').classList.toggle('club-ride',!club.equipped);
      text('clubErrand',club.errandCleared?'Проверка сдана':club.errandActive?'Отложить проверку':
        progress?'Продолжить проверку':'Проверить трассу');
      text('clubBuyBearings',club.bearings?'Куплены':priced('Купить',club.bearingsPrice));
      available('clubBuySkates',club.canBuySkates);
      available('clubEquip',club.canEquip);
      available('clubErrand',club.canErrand);
      available('clubSlalom',club.canSlalom);
      available('clubBuyBearings',club.canBuyBearings);
      available('clubGo',club.canGo);
      text('clubGo',club.atClub?'К прогулке →':'К стойке →');
    }

    return {render,clearStatus:()=>text('walkSaveStatus','')};
  }

  const api={create,matchingRoute};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.ParkJournal=api;
})(typeof window!=='undefined'?window:globalThis);
