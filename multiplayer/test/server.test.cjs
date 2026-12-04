'use strict';

const assert=require('node:assert/strict');
const {once}=require('node:events');
const {setTimeout:delay}=require('node:timers/promises');
const {test}=require('node:test');
const {WebSocket}=require('ws');
const {createRoomServer}=require('../server.cjs');
const {LIMIT,VERSION}=require('../../park-room-protocol.js');
const client=require('../../park-multiplayer.js');

async function fixture(t, options) {
  const app=createRoomServer(options);
  app.server.listen(0,'127.0.0.1');
  await once(app.server,'listening');
  t.after(()=>app.close());
  const base='http://127.0.0.1:'+app.server.address().port;
  const address=base.replace('http:','ws:')+'/rooms';
  return {...app,address,base};
}

async function connect(app, overrides={}) {
  const socket=new WebSocket(app.address,{origin:app.base});
  const messages=[];
  socket.on('message',data=>messages.push(JSON.parse(data)));
  await once(socket,'open');
  const send=message=>socket.send(JSON.stringify(message));
  send({type:'hello',version:VERSION,world:app.version,room:null,name:'Player',...overrides});
  function next(matches) {
    const index=messages.findIndex(matches);
    if (index>=0) return Promise.resolve(messages.splice(index,1)[0]);
    return new Promise((resolve,reject)=>{
      const deadline=setTimeout(()=>{
        socket.off('message',receive);
        reject(new Error('Timed out waiting for a room message'));
      },2500);
      function receive() {
        const index=messages.findIndex(matches);
        if (index<0) return;
        clearTimeout(deadline);
        socket.off('message',receive);
        resolve(messages.splice(index,1)[0]);
      }
      socket.on('message',receive);
    });
  }
  const welcome=await next(m=>m.type==='welcome'||m.type==='error');
  return {socket,send,next,welcome};
}

test('serves the game on the same origin and limits readable files to game assets',async t=>{
  const app=await fixture(t);
  const page=await fetch(app.base+'/park.html');
  assert.equal(page.status,200);
  assert.match(await page.text(),/park-multiplayer\.js/);
  for (const path of ['/.git','/multiplayer/server.cjs','/park/%2e%2e/.git','/park/%2e%2e%2f.git']) {
    assert.equal((await fetch(app.base+path)).status,404);
  }
  const socket=new WebSocket(app.address,{origin:'https://outside.example'});
  const [,response]=await once(socket,'unexpected-response');
  assert.equal(response.statusCode,403);
  response.resume();
});

test('private rooms cap membership, isolate the roster and relay walking and skating',async t=>{
  const app=await fixture(t);
  const host=await connect(app,{name:'Лис'});
  assert.equal(host.welcome.type,'welcome');
  const room=host.welcome.room;
  const guest=await connect(app,{room,name:'Сова'});
  assert.deepEqual(guest.welcome.players.map(p=>p.name),['Лис','Сова']);
  guest.send({type:'pose',pose:[-309,-640,1.3,4.4,'skates']});
  const frame=await host.next(m=>m.players?.some(p=>p.id===guest.welcome.id && p.pose));
  assert.deepEqual(frame.players[1].pose,[-309,-640,1.3,4.4,'skates']);
  assert.ok(frame.players.every(p=>!('resume' in p) && !('token' in p)));
  for (let i=2;i<LIMIT;i++) {
    const extra=await connect(app,{room,name:'Друг '+i});
    assert.equal(extra.welcome.slot,i);
  }
  const full=await connect(app,{room,name:'Седьмой'});
  assert.deepEqual(full.welcome,{type:'error',code:'full'});
  const outsider=await connect(app,{name:'В другой комнате'});
  assert.deepEqual(outsider.welcome.players.map(p=>p.name),['В другой комнате']);
  const missing=await connect(app,{room:'a'.repeat(16)});
  assert.deepEqual(missing.welcome,{type:'error',code:'missing'});
});

test('resuming a room slot keeps the avatar when the first socket closes',async t=>{
  const app=await fixture(t);
  const first=await connect(app,{name:'Сова'});
  const {room,id,resume}=first.welcome;
  const friend=await connect(app,{room,name:'Лис'});
  first.send({type:'pose',pose:[-311,-640,0,1.4,'walk']});
  await friend.next(m=>m.players?.some(p=>p.id===id && p.pose));
  const staleMap=await connect(app,{room,resume,world:'older map'});
  assert.deepEqual(staleMap.welcome,{type:'error',code:'world'});
  assert.equal(first.socket.readyState,WebSocket.OPEN);
  await delay(35);
  first.send({type:'pose',pose:[-312,-640,0,1.4,'walk']});
  await friend.next(m=>m.players?.some(p=>p.id===id && p.online && p.pose?.[0]===-312));
  const firstClosed=once(first.socket,'close');
  const replacement=await connect(app,{room,resume});
  assert.equal(replacement.welcome.id,id);
  assert.deepEqual(replacement.welcome.players.find(p=>p.id===id).pose,[-312,-640,0,1.4,'walk']);
  assert.equal((await firstClosed)[0],4001);
  replacement.send({type:'pose',pose:[-314,-639,0,2.2,'skates']});
  const frame=await friend.next(m=>m.players?.some(p=>p.id===id && p.pose?.[0]===-314));
  assert.deepEqual(frame.players.filter(p=>p.id===id).map(p=>p.online),[true]);
});

test('disconnecting reserves a slot briefly and leaving removes it immediately',async t=>{
  const app=await fixture(t,{resumeMs:350});
  const host=await connect(app);
  const {room,resume,id}=host.welcome;
  const guest=await connect(app,{room,name:'Гость'});
  host.socket.terminate();
  await guest.next(m=>m.players?.some(p=>p.id===id && !p.online));
  const returned=await connect(app,{room,resume});
  assert.equal(returned.welcome.id,id);
  returned.socket.terminate();
  await guest.next(m=>m.players?.length===1 && m.players[0].id===guest.welcome.id);
  const expired=await connect(app,{room,resume});
  assert.deepEqual(expired.welcome,{type:'error',code:'expired'});
  const closed=once(guest.socket,'close');
  guest.send({type:'leave'});
  assert.equal((await closed)[0],1000);
  const closedRoom=await connect(app,{room});
  assert.deepEqual(closedRoom.welcome,{type:'error',code:'missing'});
});

test('the browser uses secure endpoints and interpolates headings across a full turn',()=>{
  assert.equal(client.endpoint('http://127.0.0.1:8878/park.html'),'ws://127.0.0.1:8878/rooms');
  assert.equal(client.endpoint('https://park.example/park.html','wss://rooms.example/rooms'),'wss://rooms.example/rooms');
  assert.equal(client.endpoint('https://park.example/park.html','ws://rooms.example/rooms'),null);
  const pages='https://drobotmax.github.io', endpoint='wss://rooms.example/rooms';
  assert.equal(client.endpoint(pages+'/solnechny-park/park.html',endpoint,pages),endpoint);
  assert.equal(client.endpoint('http://127.0.0.1:8878/park.html',endpoint,pages),'ws://127.0.0.1:8878/rooms');
  const id='a'.repeat(16);
  assert.equal(client.inviteAt(client.invitation('https://park.example/park.html?tour=walk',id)),id);
  const a={x:0,z:0,heading:Math.PI-.1,speed:1,mode:'walk',travel:0,at:0};
  const b={x:1,z:0,heading:-Math.PI+.1,speed:3,mode:'skates',travel:1,at:100};
  const center=client.renderPose([a,b],50);
  assert.ok(Math.abs(center.heading-Math.PI)<.001);
  assert.equal(center.x,.5);
  assert.equal(center.mode,'walk');
  assert.equal(client.renderPose([a,b],100).mode,'skates');
});
