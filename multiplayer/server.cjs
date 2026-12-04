'use strict';

const {createHash,randomBytes}=require('node:crypto');
const {createReadStream,readFileSync,realpathSync}=require('node:fs');
const {realpath,stat}=require('node:fs/promises');
const {createServer}=require('node:http');
const path=require('node:path');
const {WebSocket,WebSocketServer}=require('ws');
const protocol=require('../park-room-protocol.js');

const ROOT=path.resolve(__dirname,'..');
const OPEN=WebSocket.OPEN;
const MAX_SOCKETS=240, MAX_ROOMS=64, MAX_BUFFER=65536;
const mime={
  '.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp',
  '.svg':'image/svg+xml','.mp3':'audio/mpeg','.ogg':'audio/ogg','.wav':'audio/wav',
  '.gz':'application/gzip','.bin':'application/octet-stream','.spz':'application/octet-stream',
};

function readWorld(root) {
  const stream=JSON.parse(readFileSync(path.join(root,'park/stream-manifest.json'),'utf8'));
  const city=JSON.parse(readFileSync(path.join(root,'park/city/manifest.json'),'utf8'));
  const version=protocol.worldVersion(stream,city);
  if (!version) throw new Error('The local world is missing the room start.');
  const [left,top,right,bottom]=city.limits, [x,z]=city.origin;
  return {version,bounds:{minX:x+left*city.size,minZ:z+top*city.size,
    maxX:x+right*city.size,maxZ:z+bottom*city.size}};
}

function gameAsset(file) {
  if (file.split('/').some(part=>part.startsWith('.'))) return false;
  if (!mime[path.extname(file)]) return false;
  return /^(?:park|assets)\//.test(file) || /^[\w-]+\.(?:html|css|js|spz)$/.test(file);
}

async function serve(root, request, response) {
  if (request.method!=='GET' && request.method!=='HEAD') {
    response.writeHead(405,{Allow:'GET, HEAD'}).end();
    return;
  }
  const url=new URL(request.url,'http://localhost');
  if (url.pathname==='/health') {
    response.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'}).end('ok');
    return;
  }
  const file=decodeURIComponent(url.pathname.slice(1)) || 'park.html';
  if (!gameAsset(file)) {response.writeHead(404).end();return;}
  const filename=await realpath(path.join(root,file));
  if (!filename.startsWith(root+path.sep)) {response.writeHead(404).end();return;}
  const info=await stat(filename);
  if (!info.isFile()) {response.writeHead(404).end();return;}
  const tag='"'+createHash('sha1').update(info.size+':'+info.mtimeMs).digest('hex')+'"';
  const headers={'Content-Type':mime[path.extname(file)],'Content-Length':info.size,
    'X-Content-Type-Options':'nosniff','Cache-Control':'no-cache','ETag':tag};
  if (request.headers['if-none-match']===tag) {
    delete headers['Content-Length'];
    response.writeHead(304,headers).end();
    return;
  }
  response.writeHead(200,headers);
  if (request.method==='HEAD') {response.end();return;}
  const stream=createReadStream(filename);
  stream.on('error',()=>response.destroy());
  response.once('close',()=>stream.destroy());
  stream.pipe(response);
}

function permittedOrigin(request, allow) {
  const origin=request.headers.origin;
  if (!origin) return false;
  if (allow.has(origin)) return true;
  try {
    const url=new URL(origin);
    return ['http:','https:'].includes(url.protocol) && url.host===request.headers.host;
  } catch {return false;}
}

function createRoomServer({root=ROOT,origins=[],resumeMs=protocol.RESUME_MS}={}) {
  root=realpathSync(root);
  const {version,bounds}=readWorld(root), allow=new Set(origins);
  const rooms=new Map();
  const server=createServer((request,response)=>{
    serve(root,request,response).catch(()=>{
      if (response.headersSent) response.destroy();
      else response.writeHead(404).end();
    });
  });
  const webSockets=new WebSocketServer({noServer:true,maxPayload:4096,perMessageDeflate:false});

  server.on('upgrade',(request,socket,head)=>{
    if (request.url!=='/rooms' || !permittedOrigin(request,allow) || webSockets.clients.size>=MAX_SOCKETS) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return;
    }
    webSockets.handleUpgrade(request,socket,head,ws=>webSockets.emit('connection',ws));
  });

  function send(socket, message) {
    if (socket.readyState!==OPEN) return;
    if (socket.bufferedAmount>MAX_BUFFER) {socket.terminate();return;}
    socket.send(message);
  }

  function reject(socket, code) {
    send(socket,JSON.stringify({type:'error',code}));
    socket.close(4000,code);
  }

  function publicPlayers(room) {
    return Array.from(room.players.values(),player=>({
      id:player.id,slot:player.slot,name:player.name,online:!!player.socket,pose:player.pose
    }));
  }

  function reap(room,now) {
    for (const [token,player] of room.players) {
      if (!player.socket && player.expires<=now) {room.players.delete(token);room.dirty=true;}
    }
    if (!room.players.size) rooms.delete(room.id);
  }

  function join(socket, hello, now) {
    if (hello?.type!=='hello' || hello.version!==protocol.VERSION) {
      reject(socket,'protocol');return null;
    }
    if (hello.world!==version) {reject(socket,'world');return null;}
    let room=rooms.get(hello.room);
    if (room) {reap(room,now);room=rooms.get(hello.room);}
    let player;
    if (hello.resume!==undefined) {
      player=protocol.validToken(hello.resume) && room?.players.get(hello.resume);
      if (!player) {reject(socket,'expired');return null;}
    } else {
      const name=protocol.nickname(hello.name);
      if (!name) {reject(socket,'name');return null;}
      if (hello.room===null) {
        if (rooms.size>=MAX_ROOMS) {reject(socket,'busy');return null;}
        const id=randomBytes(12).toString('base64url');
        room={id,players:new Map(),dirty:true,sentAt:0};
        rooms.set(id,room);
      } else if (!protocol.validRoom(hello.room) || !room) {
        reject(socket,'missing');return null;
      }
      if (room.players.size>=protocol.LIMIT) {reject(socket,'full');return null;}
      const occupied=new Set(Array.from(room.players.values(),entry=>entry.slot));
      const slot=Array.from({length:protocol.LIMIT},(_,i)=>i).find(i=>!occupied.has(i));
      const token=randomBytes(24).toString('base64url');
      player={id:randomBytes(8).toString('hex'),slot,name,token,room,pose:null,socket:null};
      room.players.set(token,player);
    }
    const previous=player.socket;
    player.socket=socket;
    player.lastPoseAt=0;
    player.expires=Infinity;
    room.dirty=true;
    send(socket,JSON.stringify({type:'welcome',room:room.id,id:player.id,slot:player.slot,resume:player.token,
      players:publicPlayers(room)}));
    previous?.close(4001,'replaced');
    return player;
  }

  webSockets.on('connection',socket=>{
    let player=null;
    const handshake=setTimeout(()=>reject(socket,'protocol'),6000);
    socket.on('pong',()=>{socket.lastPong=Date.now();});
    socket.lastPong=Date.now();
    socket.on('error',()=>socket.terminate());
    socket.on('message',(data,binary)=>{
      if (socket.readyState!==OPEN || player && player.socket!==socket) return;
      let message;
      try { if (!binary) message=JSON.parse(data.toString('utf8')); }
      catch { /* Invalid messages are closed below. */ }
      if (!message || typeof message!=='object') {reject(socket,'protocol');return;}
      const now=Date.now();
      if (!player) {
        clearTimeout(handshake);
        player=join(socket,message,now);
        return;
      }
      if (message.type==='leave') {
        const room=player.room;
        room.players.delete(player.token);
        room.dirty=true;
        player.socket=null;
        reap(room,now);
        socket.close(1000,'left');
      } else if (message.type==='pose') {
        if (now-player.lastPoseAt<30) return;
        const pose=protocol.pose(message.pose,bounds);
        if (!pose) {reject(socket,'pose');return;}
        player.lastPoseAt=now;
        player.pose=pose;
        player.room.dirty=true;
      } else reject(socket,'protocol');
    });
    socket.on('close',()=>{
      clearTimeout(handshake);
      // A late close from a replaced socket must leave the new owner alone.
      if (!player || player.socket!==socket) return;
      player.socket=null;
      player.expires=Date.now()+resumeMs;
      player.room.dirty=true;
    });
  });

  const frames=setInterval(()=>{
    const now=Date.now();
    for (const room of rooms.values()) {
      reap(room,now);
      if (!room.players.size || !room.dirty && now-room.sentAt<2000) continue;
      const message=JSON.stringify({type:'players',players:publicPlayers(room)});
      for (const {socket} of room.players.values()) if (socket) send(socket,message);
      room.sentAt=now;
      room.dirty=false;
    }
  },protocol.SAMPLE_MS);
  const heartbeat=setInterval(()=>{
    const now=Date.now();
    for (const socket of webSockets.clients) {
      if (now-socket.lastPong>15000) socket.terminate();
      else if (socket.readyState===OPEN) socket.ping();
    }
  },5000);
  frames.unref();
  heartbeat.unref();

  function close() {
    clearInterval(frames);
    clearInterval(heartbeat);
    for (const socket of webSockets.clients) socket.terminate();
    webSockets.close();
    return new Promise((resolve,reject)=>server.close(error=>error ? reject(error) : resolve()));
  }
  return {server,version,close};
}

if (require.main===module) {
  const host=process.env.PARK_HOST || '127.0.0.1', port=Number(process.env.PARK_PORT || 8878);
  const origins=(process.env.PARK_ROOM_ORIGINS || '').split(',').map(value=>value.trim()).filter(Boolean);
  const app=createRoomServer({origins});
  app.server.listen(port,host,()=>console.log(`Park rooms at http://${host}:${app.server.address().port}/park.html`));
}

module.exports={createRoomServer};
