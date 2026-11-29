"""Trace decoded buffers, source starts and the actual game output in Chrome."""

TRACE = r"""
(() => {
  const trace=window.__audioTrace={files:[],clips:[],oscillators:[],peak:0,musicPeak:0};
  const requests=new WeakMap(), decoded=new WeakMap();
  trace.events=cue=>trace.clips.filter(item=>item.cue===cue);
  trace.level=cue=>Math.max(0,...trace.events(cue).map(item=>item.peak));
  function meter(node){
    const analyser=node.context.createAnalyser(), data=new Float32Array(analyser.fftSize);
    node.connect(analyser);
    return ()=>{
      analyser.getFloatTimeDomainData(data);
      return Math.max(...data.map(Math.abs));
    };
  }
  const nativeFetch=window.fetch;
  window.fetch=async function(url,...args){
    const response=await nativeFetch.call(this,url,...args);
    const path=new URL(typeof url==='string'?url:url.url,location.href).pathname;
    if(path.includes('/assets/audio/park/')){
      const read=response.arrayBuffer.bind(response),name=path.split('/').pop();
      response.arrayBuffer=async function(){
        const data=await read();
        requests.set(data,name);
        return data;
      };
      trace.files.push(name);
    }
    return response;
  };
  const Native=window.AudioContext||window.webkitAudioContext;
  window.AudioContext=class extends Native{
    decodeAudioData(data,...args){
      const name=requests.get(data);
      return super.decodeAudioData(data,...args).then(buffer=>{
        decoded.set(buffer,name);
        trace.onDecode?.(name);
        return buffer;
      });
    }
    createBufferSource(){
      const source=super.createBufferSource(), start=source.start.bind(source), connect=source.connect.bind(source);
      let gain;
      source.connect=(node,...args)=>{gain=node;return connect(node,...args);};
      source.start=(...args)=>{
        const name=decoded.get(source.buffer)||null;
        const clip={name,cue:name?.replace(/(?:-\d+)?\.mp3$/,''),loop:source.loop,
          at:this.currentTime,length:source.buffer.duration,time:performance.now(),peak:0};
        trace.clips.push(clip);
        if (gain && !source.loop) {
          const probe=meter(gain);
          const timer=setInterval(()=>{clip.peak=Math.max(clip.peak,probe());},10);
          source.addEventListener('ended',()=>clearInterval(timer));
        }
        return start(...args);
      };
      return source;
    }
    createOscillator(){
      const source=super.createOscillator(),start=source.start.bind(source);
      source.start=(...args)=>{trace.oscillators.push(source.type);return start(...args);};
      return source;
    }
    createDynamicsCompressor(){
      const output=super.createDynamicsCompressor(), probe=meter(output);
      trace.context=this;
      window.__audioMeter=probe;
      setInterval(()=>{trace.peak=Math.max(trace.peak,__audioMeter());},20);
      const capture=this.createMediaStreamDestination();
      output.connect(capture);
      window.__audioRecord=()=>{
        const recorder=new MediaRecorder(capture.stream),data=[];
        recorder.ondataavailable=e=>data.push(e.data);
        recorder.start();
        window.__audioStop=()=>new Promise(resolve=>{
          recorder.onstop=async()=>resolve(Array.from(
            new Uint8Array(await new Blob(data).arrayBuffer())));
          recorder.stop();
        });
      };
      return output;
    }
    createMediaElementSource(element){
      const source=super.createMediaElementSource(element), probe=meter(source);
      setInterval(()=>{trace.musicPeak=Math.max(trace.musicPeak,probe());},20);
      return source;
    }
  };
})();
"""
