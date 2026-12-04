// Rooms exchange poses, while each browser runs its own movement simulation.
(function (root) {
  'use strict';
  const protocol=typeof module==='object' && module.exports ? require('./park-room-protocol.js') : root.ParkRoomProtocol;
  const BUFFER_MS=125, STALE_MS=7000;
  const CLOSED=3, OPEN=1;

  function endpoint(address, configured='', configuredOrigin='') {
    try {
      const location=new URL(address);
      if (!['http:','https:'].includes(location.protocol)) return null;
      if (configuredOrigin && location.origin!==configuredOrigin) configured='';
      if (!configured && location.hostname.endsWith('.github.io')) return null;
      const url=new URL(configured || '/rooms',location);
      if (url.protocol==='http:') url.protocol='ws:';
      if (url.protocol==='https:') url.protocol='wss:';
      if (!['ws:','wss:'].includes(url.protocol) || location.protocol==='https:' && url.protocol!=='wss:' ||
          url.username || url.password || url.search || url.hash) return null;
      return url.href;
    } catch {return null;}
  }

  function inviteAt(address) {
    const id=new URLSearchParams(new URL(address).hash.slice(1)).get('room');
    return protocol.validRoom(id) ? id : null;
  }

  function invitation(address, room) {
    const url=new URL(address);
    url.search='';
    url.hash=new URLSearchParams({room}).toString();
    return url.href;
  }

  function renderPose(samples, time) {
    const newest=samples.at(-1), older=samples.findLast(sample=>sample.at<=time) || samples[0];
    const newer=samples.find(sample=>sample.at>older.at) || newest;
    if (older===newer) return older;
    const mix=Math.max(0,Math.min(1,(time-older.at)/(newer.at-older.at)));
    if (Math.hypot(newer.x-older.x,newer.z-older.z)>5) return mix<1 ? older : newer;
    const delta=angle(newer.heading-older.heading);
    return {x:older.x+mix*(newer.x-older.x),z:older.z+mix*(newer.z-older.z),
      heading:older.heading+mix*delta,speed:older.speed+mix*(newer.speed-older.speed),
      travel:older.travel+mix*(newer.travel-older.travel),mode:mix<1 ? older.mode : newer.mode};
  }
  const angle=value=>Math.atan2(Math.sin(value),Math.cos(value));

  function create({address,world,bounds,changed,entered,ended,Socket=root.WebSocket}) {
    const state={phase:'idle',room:null,id:null,players:[]};
    const tracks=new Map();
    let socket=null, token=null, requestedRoom=null, name='', retry, watchdog, lastServer=0;
    let lostAt=0, attempt=0, latestPose='', lastPose=0;
    const now=()=>performance.now();

    function phase(value) {
      state.phase=value;
      changed?.(state);
    }

    function disposeSocket(code=1000, reason='closed') {
      const previous=socket;
      socket=null;
      if (previous && previous.readyState<CLOSED) previous.close(code,reason);
    }

    function stop(code, notify=true) {
      clearTimeout(retry);
      clearInterval(watchdog);
      disposeSocket();
      tracks.clear();
      requestedRoom=state.room=null;
      token=state.id=null;
      state.players=[];
      lastPose=lostAt=attempt=0;
      latestPose='';
      phase('idle');
      if (notify) ended?.(code);
    }

    function lost(ws) {
      if (ws!==socket) return;
      disposeSocket();
      if (!token) {stop('unavailable');return;}
      if (!lostAt) lostAt=now();
      if (now()-lostAt>=protocol.RESUME_MS-1000) {stop('expired');return;}
      phase('reconnecting');
      clearTimeout(retry);
      retry=setTimeout(connect,Math.min(3500,350*2**attempt++));
    }

    function receivePlayers(players) {
      if (!Array.isArray(players) || players.length>protocol.LIMIT) return false;
      const at=now(), seen=new Set(), updated=[];
      for (const player of players) {
        if (!player || typeof player.id!=='string' || !/^[a-f0-9]{16}$/.test(player.id) ||
            seen.has(player.id) || !Number.isInteger(player.slot) || player.slot<0 || player.slot>=protocol.LIMIT ||
            !protocol.nickname(player.name) || typeof player.online!=='boolean' ||
            player.pose!==null && !protocol.pose(player.pose,bounds)) return false;
        updated.push(player);
        seen.add(player.id);
      }
      for (const player of updated) {
        if (player.id===state.id || !player.pose) continue;
        const [x,z,heading,speed,mode]=player.pose;
        const track=tracks.get(player.id) || [];
        const previous=track.at(-1);
        const distance=previous ? Math.hypot(x-previous.x,z-previous.z) : 0;
        const sample={x,z,heading,speed:player.online ? speed : 0,mode,at,
          travel:(previous?.travel||0)+(distance<=5 ? distance : 0)};
        if (distance>5 || previous && at-previous.at>1000) track.length=0;
        track.push(sample);
        if (track.length>6) track.shift();
        tracks.set(player.id,track);
      }
      for (const id of tracks.keys()) if (!seen.has(id)) tracks.delete(id);
      state.players=updated;
      return true;
    }

    function connect() {
      clearTimeout(retry);
      if (state.phase==='idle') return;
      if (lostAt && now()-lostAt>=protocol.RESUME_MS-1000) {stop('expired');return;}
      let ws;
      try {ws=new Socket(address);}
      catch {stop('unavailable');return;}
      socket=ws;
      lastServer=now();
      ws.addEventListener('open',()=>{
        if (socket!==ws) return;
        const hello={type:'hello',version:protocol.VERSION,world,room:requestedRoom,name};
        if (token) hello.resume=token;
        ws.send(JSON.stringify(hello));
      });
      ws.addEventListener('message',event=>{
        if (socket!==ws) return;
        lastServer=now();
        let payload;
        try {payload=JSON.parse(event.data);} catch {stop('protocol');return;}
        if (payload?.type==='error') {stop(payload.code);return;}
        if (payload?.type==='welcome' && state.phase!=='ready') {
          if (!protocol.validRoom(payload.room) || requestedRoom && requestedRoom!==payload.room ||
              !protocol.validToken(payload.resume) || state.id && state.id!==payload.id) {
            stop('protocol');return;
          }
          const first=!token;
          state.room=requestedRoom=payload.room;
          state.id=payload.id;
          token=payload.resume;
          const self=payload.players?.find?.(player=>player?.id===state.id);
          if (!self || !Number.isInteger(payload.slot) || self.slot!==payload.slot ||
              !receivePlayers(payload.players)) {stop('protocol');return;}
          latestPose='';lastPose=lostAt=attempt=0;
          phase('ready');
          if (first) entered?.(payload.slot);
        } else if (payload?.type==='players' && state.phase==='ready' && receivePlayers(payload.players)) {
          changed?.(state);
        } else stop('protocol');
      });
      ws.addEventListener('close',event=>{
        if (socket!==ws) return;
        if (event.code===4001) stop('replaced');
        else lost(ws);
      });
    }

    function join(room, requestedName) {
      if (state.phase!=='idle') return;
      name=protocol.nickname(requestedName);
      if (!name) {ended?.('name');return;}
      if (room!==null && !protocol.validRoom(room)) {ended?.('missing');return;}
      requestedRoom=room;
      phase('joining');
      connect();
      if (state.phase!=='idle') watchdog=setInterval(()=>{
        if (socket && now()-lastServer>STALE_MS) lost(socket);
      },1000);
    }

    function publish(x,z,heading,speed,mode,time=now()) {
      if (state.phase!=='ready' || socket?.readyState!==OPEN || time-lastPose<protocol.SAMPLE_MS ||
          socket.bufferedAmount>4096) return;
      const pose=[Math.round(x*100)/100,Math.round(z*100)/100,Math.round(angle(heading)*1000)/1000,
        Math.round(Math.abs(speed)*100)/100,mode];
      if (!protocol.pose(pose,bounds)) return;
      const signature=JSON.stringify(pose);
      if (signature===latestPose) return;
      socket.send(JSON.stringify({type:'pose',pose}));
      lastPose=time;
      latestPose=signature;
    }

    function friends(time=now()) {
      return state.players.flatMap(player=>{
        const samples=tracks.get(player.id);
        if (!samples?.length) return [];
        return [{...player,...renderPose(samples,time-BUFFER_MS)}];
      });
    }

    function recover() {
      if (!token) return;
      if (socket) lost(socket);
      if (state.phase==='reconnecting') connect();
    }

    function leave() {
      if (state.phase==='ready' && socket?.readyState===OPEN) socket.send('{"type":"leave"}');
      stop(null,false);
    }

    return {state,join,leave,recover,publish,friends};
  }

  const api={endpoint,inviteAt,invitation,create,renderPose};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else root.ParkMultiplayer=api;
})(globalThis);
