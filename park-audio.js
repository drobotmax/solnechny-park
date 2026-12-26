// Recorded sounds, zoo calls and continuous layers share the same output and mute policy.
(function (root) {
  'use strict';

  const directory = 'assets/audio/park/';
  const shotSpecs = {
    'step-hard': [4,'fx',.61], 'step-grass': [4,'fx',.66],
    'step-gravel': [4,'fx',.59], 'step-wood': [4,'fx',.59],
    pigeon: [2,'wildlife',.32], mallard: [2,'wildlife',.36], drake: [1,'wildlife',.25],
    coot: [1,'wildlife',.24], gull: [2,'wildlife',.23], crow: [2,'wildlife',.27],
    woodpecker: [2,'wildlife',.30], spotted: [1,'wildlife',.29], jay: [2,'wildlife',.23],
    mimic: [1,'wildlife',.17], sparrow: [2,'wildlife',.22], tit: [2,'wildlife',.24],
    wagtail: [1,'wildlife',.21], bark: [2,'wildlife',.34], pant: [1,'wildlife',.20],
    flap: [2,'wildlife',.31],
    pick: [2,'fx',.38], coin: [2,'fx',.40], tick: [1,'fx',.29], bump: [2,'fx',.46],
    shutter: [2,'fx',.54], splash: [2,'fx',.49], bite: [1,'fx',.37], reel: [1,'fx',.24],
    serve: [1,'fx',.27], board: [1,'fx',.31], latch: [1,'fx',.36],
    pistol: [1,'fx',.60], shotgun: [1,'fx',.67], swing: [1,'fx',.55], reload: [1,'fx',.38],
    point: [1,'fx',.30], contact: [1,'fx',.43], over: [1,'fx',.42]
  };
  const beds = {
    wind: [20,'world'], shore: [18,'world'], fountain: [14,'world'], crowd: [18,'world'],
    train: [5,'world'], 'zoo-cart': [4,'world','wheel'], wheel: [4,'fx'], bike: [4,'fx'], wake: [5,'fx'], ride: [4,'world']
  };
  const guard = .12; // Each encoded loop carries a periodic lead-in and tail.
  const clamp = (v,min,max) => Math.min(max,Math.max(min,v));
  const now = () => performance.now();
  const file = (key,i) => key+'-'+(i+1)+'.mp3';

  function spatial(at, ear, range) {
    const dx=at.x-ear.x, dz=at.z-ear.z, dy=(at.y??.7)-ear.y;
    const distance=Math.hypot(dx,dy,dz);
    const rangeFade=clamp((range-distance)/(range*.48),0,1);
    const volume=rangeFade*rangeFade/(1+Math.pow(distance/8,1.25));
    const right=dx*Math.cos(ear.yaw)+dz*Math.sin(ear.yaw);
    return { volume, pan:clamp(right/Math.max(3,distance)*.87,-.87,.87), distance };
  }

  function create(music, zoo) {
    let ctx=null, master=null, world=null, wildlife=null, fx=null, media=null, indoorFilter=null;
    let synthRain=null, synthNight=null, synthSuspense=null, lastTramBell=0;
    let resuming=null;
    let enabled=true, audible=false, visible=true, volume=.82, ambience=.72, indoor=false;
    let ear={x:0,y:1.6,z:0,yaw:0}, epoch=0;
    const library=new Map(), voices=new Set(), playing=new Map(), wanted=new Map();
    const variation=new Map(), deferred=new Map(), zooBuffers=new Map();

    function ready() { return audible && ctx?.state==='running'; }

    function updateGains() {
      if (!ctx) return;
      const t=ctx.currentTime;
      master.gain.setTargetAtTime(audible?volume*.88:0,t,.022);
      world.gain.setTargetAtTime(ambience,t,.07);
      wildlife.gain.setTargetAtTime(ambience,t,.07);
      if (indoorFilter) indoorFilter.frequency.setTargetAtTime(indoor ? 1150 : 18500, t, .18);
    }

    function release(item,delay=.065) {
      const t=ctx.currentTime;
      item.gain.gain.setTargetAtTime(0,t,.018);
      item.source.stop(t+delay);
    }

    function clear() {
      epoch++;
      deferred.clear();
      wanted.clear();
      voices.forEach(v=>release(v));
      voices.clear();
      playing.forEach(v=>release(v));
      playing.clear();
      if (synthRain) synthRain.gain.gain.setTargetAtTime(0, ctx.currentTime, .05);
      if (synthNight) synthNight.gain.gain.setTargetAtTime(0, ctx.currentTime, .05);
      if (synthSuspense) synthSuspense.gain.gain.setTargetAtTime(0, ctx.currentTime, .05);
    }

    function configure(options) {
      enabled=options.enabled;
      visible=options.visible;
      const previous=audible;
      const nextVolume=Number.isFinite(options.volume)?clamp(options.volume/100,0,1):.82;
      const nextAmbience=Number.isFinite(options.ambience)?clamp(options.ambience/100,0,1):.72;
      audible=enabled&&visible&&options.active&&nextVolume>0;
      if (!audible && previous) clear();
      if (audible!==previous||volume!==nextVolume||ambience!==nextAmbience){
        volume=nextVolume;
        ambience=nextAmbience;
        updateGains();
      }
      if (music && !media && music.volume!==.32*nextVolume) music.volume=.32*nextVolume;
    }

    function unlock() {
      if (!enabled || !visible) return Promise.resolve(false);
      if (!ctx) {
        const Audio = root.AudioContext || root.webkitAudioContext;
        if (!Audio) return Promise.resolve(false);
        try {
          ctx=new Audio();
          master=ctx.createGain(); world=ctx.createGain(); wildlife=ctx.createGain(); fx=ctx.createGain();
          const compressor=ctx.createDynamicsCompressor();
          compressor.threshold.value=-11; compressor.knee.value=13; compressor.ratio.value=6;
          compressor.attack.value=.009; compressor.release.value=.18;
          master.gain.value=0;
          indoorFilter=ctx.createBiquadFilter ? ctx.createBiquadFilter() : null;
          if (indoorFilter) {
            indoorFilter.type='lowpass';
            indoorFilter.frequency.value=18500;
            world.connect(indoorFilter); wildlife.connect(indoorFilter);
            indoorFilter.connect(master);
          } else {
            world.connect(master); wildlife.connect(master);
          }
          fx.connect(master);
          master.connect(compressor); compressor.connect(ctx.destination);
          if (music) {
            media=ctx.createMediaElementSource(music);
            const score=ctx.createGain();
            score.gain.value=.32;
            music.volume=1;
            media.connect(score); score.connect(master);
          }
          updateGains();
        } catch (error) {
          // A media element can be unavailable even when Web Audio works.
          if (!master) { ctx=null; return Promise.resolve(false); }
        }
      }
      if (ctx.state==='running') return Promise.resolve(true);
      if (!resuming) {
        resuming=ctx.resume().then(()=>ctx.state==='running',()=>false).finally(()=>{resuming=null;});
      }
      return resuming;
    }

    function load(name) {
      const saved=library.get(name);
      if (saved) {
        if (saved.buffer || saved.pending || now()-saved.failedAt<12000) return saved.promise;
      }
      const item={pending:true,buffer:null,failedAt:0};
      item.promise=fetch(directory+name).then(response=>{
        if (!response.ok) throw new Error('Audio HTTP '+response.status);
        return response.arrayBuffer();
      }).then(data=>ctx.decodeAudioData(data)).then(buffer=>{
        item.buffer=buffer;
        item.pending=false;
        return buffer;
      },()=>{
        item.pending=false;
        item.failedAt=now();
        return null;
      });
      library.set(name,item);
      return item.promise;
    }

    function prime(keys) {
      if (!ready()) return;
      for (const key of keys) {
        const spec=shotSpecs[key];
        if (!spec || spec[1]==='wildlife' && !ambience) continue;
        const count=spec[0];
        for (let i=0;i<count;i++) load(file(key,i));
      }
    }

    function connect(buffer, bus, pan, rate, cutoff) {
      const source=ctx.createBufferSource(), gain=ctx.createGain();
      const stereo=ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      const filter=(cutoff && cutoff < 15000 && ctx.createBiquadFilter) ? ctx.createBiquadFilter() : null;
      source.buffer=buffer;
      source.playbackRate.value=rate;
      gain.gain.value=0;
      let node=source;
      if (filter) { filter.type='lowpass'; filter.frequency.value=cutoff; node.connect(filter); node=filter; }
      node.connect(gain);
      const out=bus==='wildlife'?wildlife:bus==='world'?world:fx;
      if (stereo) { stereo.pan.value=pan; gain.connect(stereo); stereo.connect(out); }
      else gain.connect(out);
      return {source,gain,stereo,filter};
    }

    function disconnect(item) {
      item.source.disconnect();item.filter?.disconnect();item.gain.disconnect();item.stereo?.disconnect();
    }

    function trigger(key, bus, buffer, pan, level, rate, position, cutoff) {
      if (!buffer || !ready() || voices.size>=16) return false;
      if (bus==='wildlife' && !ambience) return false;
      let same=0, natural=0;
      for (const item of voices) {
        if (item.key===key) same++;
        if (item.bus==='wildlife') natural++;
      }
      if (bus==='wildlife'&&(same>0||natural>=5)) return false;
      if (same>=3) return false;
      const item=connect(buffer,bus,pan,rate,cutoff), t=ctx.currentTime;
      item.key=key;item.bus=bus;item.position=position;
      item.gain.gain.linearRampToValueAtTime(level,t+.009);
      item.source.onended=()=>{voices.delete(item);disconnect(item);};
      voices.add(item);
      item.source.start();
      return true;
    }

    function shot(key, options={}) {
      const spec=shotSpecs[key];
      if (!spec || !audible || (!ready() && !resuming) || (spec[1]==='wildlife' && !ambience)) return false;
      const range = options.range || 40;
      const where=options.at?spatial(options.at,ear,range):{volume:1,pan:options.pan||0,distance:0};
      const level=spec[2]*where.volume*(options.volume??1);
      if (level<.004) return false;
      const cutoff=options.at ? clamp(18000 - (where.distance / range) * 15800, 1600, 18000) : 18000;
      const count=spec[0], index=variation.get(key)||0, name=file(key,index);
      variation.set(key,(index+1)%count);
      const rate=(options.rate||1)*(1+(Math.random()-.5)*(options.variation??.08));
      const desired=load(name);
      let cached=library.get(name)?.buffer;
      for (let i=1;!cached && i<count;i++) {
        cached=library.get(file(key,(index+i)%count))?.buffer;
      }
      if (cached && ready()) return trigger(key,spec[1],cached,where.pan,level,rate,undefined,cutoff);
      if (deferred.has(key)) return false;
      const request={epoch,at:now()};
      deferred.set(key,request);
      Promise.all([cached??desired,resuming??true]).then(([buffer,running])=>{
        if (deferred.get(key)!==request) return;
        deferred.delete(key);
        if (running && request.epoch===epoch && now()-request.at<260) trigger(key,spec[1],buffer,where.pan,level,rate,undefined,cutoff);
      });
      return true;
    }

    function zooVoice(animal) {
      if (!ready() || !ambience || !zoo) return false;
      const kind=animal.species, profile=zoo.voices[kind];
      const where=spatial(animal,ear,profile.range);
      const level=profile.volume*where.volume;
      if (level<.004) return false;

      let buffer=zooBuffers.get(kind);
      if (!buffer) {
        const sampleRate=24000, samples=zoo.voice(kind,sampleRate);
        buffer=ctx.createBuffer(1,samples.length,sampleRate);
        buffer.getChannelData(0).set(samples);
        zooBuffers.set(kind,buffer);
      }
      const position={at:animal,profile,pan:where.pan,level};
      return trigger('zoo-'+kind,'wildlife',buffer,where.pan,level,.96+Math.random()*.08,position);
    }

    function listener(x,y,z,yaw) {
      ear={x,y,z,yaw};
      for (const item of voices) {
        const position=item.position;
        if (!position) continue;
        const where=spatial(position.at,ear,position.profile.range);
        const level=where.volume*position.profile.volume;
        if (Math.abs(level-position.level)>.0005) {
          item.gain.gain.setTargetAtTime(level,ctx.currentTime,.035);
          position.level=level;
        }
        if (Math.abs(where.pan-position.pan)>.005) {
          item.stereo?.pan.setTargetAtTime(where.pan,ctx.currentTime,.035);
          position.pan=where.pan;
        }
      }
    }

    function follow(item, level, pan, rate) {
      const t=ctx.currentTime;
      item.gain.gain.setTargetAtTime(level,t,.16);
      item.stereo?.pan.setTargetAtTime(pan,t,.12);
      item.source.playbackRate.setTargetAtTime(rate,t,.17);
    }

    function layer(key, level, pan=0, rate=1) {
      if (!ready()) return;
      const [duration,bus,recording=key]=beds[key];
      if (bus==='world' && !ambience) level=0;
      const item=playing.get(key);
      if (level<.004) {
        wanted.delete(key);
        if (item) {
          follow(item,0,pan,rate);
          item.silentAt??=now();
          if (now()-item.silentAt>1400) { playing.delete(key); release(item); }
        }
        return;
      }
      if (item) {
        item.silentAt=null;
        follow(item,level,pan,rate);
        return;
      }
      const last=wanted.get(key);
      if (last) { last.level=level;last.pan=pan;last.rate=rate;return; }
      const entry={epoch,level,pan,rate};
      wanted.set(key,entry);
      load(recording+'.mp3').then(buffer=>{
        if (wanted.get(key)!==entry) return;
        wanted.delete(key);
        if (!buffer || entry.epoch!==epoch || !ready()) return;
        const loop=connect(buffer,bus,entry.pan,entry.rate);
        loop.source.loop=true;
        loop.source.loopStart=guard;
        loop.source.loopEnd=Math.min(buffer.duration,guard+duration);
        loop.source.onended=()=>disconnect(loop);
        playing.set(key,loop);
        loop.source.start(0,guard+Math.random()*duration*.94);
        follow(loop,entry.level,entry.pan,entry.rate);
      });
    }

    function ensureSynthRain() {
      if (synthRain || !ctx || !ctx.createBiquadFilter) return synthRain;
      const len = ctx.sampleRate * 3, buf = ctx.createBuffer(1, len, ctx.sampleRate), ch = buf.getChannelData(0);
      let b0=0,b1=0,b2=0;
      for (let i=0;i<len;i++) {
        const w = Math.random()*2-1;
        b0 = .997*b0 + w*.029; b1 = .985*b1 + w*.032; b2 = .95*b2 + w*.048;
        ch[i] = (b0+b1+b2+w*.09)*.42;
      }
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1450; bp.Q.value = .65;
      const gain = ctx.createGain(); gain.gain.value = 0;
      src.connect(bp); bp.connect(gain); gain.connect(world);
      src.start();
      synthRain = { src, bp, gain };
      return synthRain;
    }

    function ensureSynthNight() {
      if (synthNight || !ctx || !ctx.createOscillator) return synthNight;
      const osc = ctx.createOscillator(), lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain(), gain = ctx.createGain();
      osc.type = 'triangle'; osc.frequency.value = 4150;
      lfo.type = 'sine'; lfo.frequency.value = 13.5;
      lfoGain.gain.value = .018;
      gain.gain.value = 0;
      lfo.connect(lfoGain); lfoGain.connect(gain.gain);
      const bp = ctx.createBiquadFilter ? ctx.createBiquadFilter() : null;
      if (bp) { bp.type='bandpass'; bp.frequency.value=4200; bp.Q.value=4; osc.connect(bp); bp.connect(gain); }
      else osc.connect(gain);
      gain.connect(wildlife);
      osc.start(); lfo.start();
      synthNight = { osc, lfo, gain };
      return synthNight;
    }

    function ensureSynthSuspense() {
      if (synthSuspense || !ctx || !ctx.createOscillator) return synthSuspense;
      const osc = ctx.createOscillator(), lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain(), gain = ctx.createGain();
      osc.type = 'sine'; osc.frequency.value = 54;
      lfo.type = 'sine'; lfo.frequency.value = 1.1;
      lfoGain.gain.value = .06;
      gain.gain.value = 0;
      lfo.connect(lfoGain); lfoGain.connect(gain.gain);
      osc.connect(gain); gain.connect(world);
      osc.start(); lfo.start();
      synthSuspense = { osc, lfo, gain };
      return synthSuspense;
    }

    function ambienceState(opts) {
      if (!ctx) return;
      const t = ctx.currentTime;
      const nextIndoor = !!opts.indoor;
      if (nextIndoor !== indoor) { indoor = nextIndoor; updateGains(); }
      const rainLvl = ready() && ambience > 0 ? clamp(opts.rain || 0, 0, 1) * .22 : 0;
      if (rainLvl > .003 || synthRain) {
        const r = ensureSynthRain();
        if (r) r.gain.gain.setTargetAtTime(rainLvl, t, .25);
      }
      const nightLvl = ready() && ambience > 0 ? clamp(opts.night || 0, 0, 1) * .028 : 0;
      if (nightLvl > .001 || synthNight) {
        const n = ensureSynthNight();
        if (n) n.gain.gain.setTargetAtTime(nightLvl, t, .35);
      }
      const suspLvl = ready() ? clamp(opts.suspense || 0, 0, 1) * .12 : 0;
      if (suspLvl > .002 || synthSuspense) {
        const s = ensureSynthSuspense();
        if (s) {
          s.gain.gain.setTargetAtTime(suspLvl, t, .22);
          s.lfo.frequency.setTargetAtTime(1.0 + clamp(opts.suspense || 0, 0, 1) * 1.9, t, .25);
        }
      }
    }

    function tramBell(at) {
      if (!ready() || !ctx || !ctx.createOscillator || ambience <= 0) return;
      const tNow = now();
      if (tNow - lastTramBell < 4500) return;
      const sp = at ? spatial(at, ear, 55) : { volume: .4, pan: 0 };
      if (sp.volume < .03) return;
      lastTramBell = tNow;
      const t = ctx.currentTime;
      const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (panner) { panner.pan.value = sp.pan; panner.connect(world); }
      const dest = panner || world;
      for (const [offset, freqs] of [[0, [710, 1425, 2140]], [.18, [710, 1425, 2140]]]) {
        for (const [idx, freq] of freqs.entries()) {
          const osc = ctx.createOscillator(), g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = freq;
          const amp = sp.volume * (.14 / (idx + 1));
          g.gain.setValueAtTime(.0001, t + offset);
          g.gain.linearRampToValueAtTime(amp, t + offset + .008);
          g.gain.exponentialRampToValueAtTime(.0001, t + offset + .46);
          osc.connect(g); g.connect(dest);
          osc.start(t + offset);
          osc.stop(t + offset + .48);
        }
      }
    }

    return {configure,unlock,ready,prime,shot,layer,listener,zooVoice,ambienceState,tramBell,
      stats:()=>({voices:voices.size,loops:[...playing.keys()],decoded:[...library.values()].filter(v=>v.buffer).length})};
  }

  const api={create,spatial,shotSpecs,beds};
  if (typeof module!=='undefined'&&module.exports) module.exports=api;
  else root.ParkAudio=api;
})(typeof window!=='undefined'?window:globalThis);
