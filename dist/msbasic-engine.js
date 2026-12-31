/* Official unmodified SF3, local verified cache, FluidSynth audio worklet.
   The same bank is also supplied to MuseScore's native score renderer. */
(function(root){
'use strict';
const URL_BANK='https://raw.githubusercontent.com/musescore/MuseScore/v4.6.5/share/sound/MS%20Basic.sf3',BYTES=51278610,HASH='5ea2375e8bd7d8e71def1036978c1621e85b66934169b6a2744b27b9b3c2d99c',CACHE='practica-msbasic-full-v1',states=new WeakMap();
let bankPromise=null,bankMeta=null;let id=0;
let lastError='';const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
function listPresets(buffer){
 const d=new DataView(buffer);let out=[];const tag=i=>String.fromCharCode(...new Uint8Array(buffer,i,4));
 if(tag(0)!=='RIFF'||tag(8)!=='sfbk')throw Error('MS Basic no es un banco SF3 válido.');
 for(let off=12;off+8<=buffer.byteLength;){const n=d.getUint32(off+4,true);if(tag(off)==='LIST'&&tag(off+8)==='pdta'){for(let p=off+12;p+8<=off+8+n;){const size=d.getUint32(p+4,true);if(tag(p)==='phdr'){for(let i=p+8;i+38<=p+8+size-38;i+=38)out.push(d.getUint16(i+22,true)+':'+d.getUint16(i+20,true));}p+=8+size+(size&1);}}off+=8+n+(n&1);}
 if(!out.includes('0:0')||!out.includes('128:0'))throw Error('Faltan programas de MS Basic.');
 return [...new Set(out)];
}
// Stream directly into one fixed-size allocation, including cached responses.
async function readBank(r,report){
 if(!r.body?.getReader)return r.arrayBuffer();
 const reader=r.body.getReader(),bytes=new Uint8Array(BYTES);
 let offset=0;
 try{
  for(;;){
   const {done,value}=await reader.read();if(done)break;
   if(offset+value.length>BYTES){await reader.cancel();throw Error('Banco MS Basic demasiado grande.');}
   bytes.set(value,offset);offset+=value.length;report(offset/BYTES);
  }
 }finally{reader.releaseLock();}
 if(offset!==BYTES)throw Error('Descarga MS Basic incompleta.');
 return bytes.buffer;
}
async function validated(r,report){if(!r?.ok)throw Error('No se pudo descargar MS Basic.');const buffer=await readBank(r,report);if(buffer.byteLength!==BYTES)throw Error('Descarga MS Basic incompleta.');if(!root.crypto?.subtle)throw Error('No se puede verificar la integridad del banco.');const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',buffer))].map(x=>x.toString(16).padStart(2,'0')).join('');if(digest!==HASH)throw Error('La descarga de MS Basic no coincide con la original.');bankMeta=listPresets(buffer);return buffer;}
const bankListeners=new Set();
function reportBank(fraction){for(const callback of bankListeners)callback(fraction);}
async function bank(onProgress){
 if(onProgress)bankListeners.add(onProgress);
 if(!bankPromise)bankPromise=(async()=>{let cache;try{cache=await caches.open(CACHE);const r=await cache.match(URL_BANK);if(r)try{return await validated(r,reportBank)}catch{await cache.delete(URL_BANK)}}catch{}const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),90000);try{const resp=await fetch(URL_BANK,{mode:'cors',credentials:'omit',cache:'force-cache',signal:controller.signal});const copy=resp.clone(),buffer=await validated(resp,reportBank);try{await cache?.put(URL_BANK,copy)}catch{}return buffer;}finally{clearTimeout(timer);}})().then(buffer=>{const current=bankPromise;setTimeout(()=>{if(bankPromise===current)bankPromise=null;},30000);return buffer;}).catch(e=>{bankPromise=null;throw e;});
 try{return await bankPromise;}finally{bankListeners.delete(onProgress);}
}
async function prime(context,presets,timeout=8000){
 const s=states.get(context);if(!s?.ready)return false;
 const unique=[...new Map(presets.filter(Boolean).map(p=>[p.bank+':'+p.program,p])).values()];
 const token=++id;
 return new Promise(resolve=>{
  const done=ok=>{clearTimeout(timer);s.node.port.removeEventListener('message',receive);resolve(ok&&s.ready);};
  const receive=e=>{if(e.data.token===token)done(e.data.type==='primed');};
  const timer=setTimeout(()=>done(false),Math.max(8000,Math.min(90000,Number(timeout)||8000)));
  s.node.port.addEventListener('message',receive);
  s.node.port.postMessage({type:'prime',token,presets:unique});
 });
}
function ready(context){return !!states.get(context)?.ready;}
async function prepare(context,output=root.PracticaOutput?.output?.(context)||context?.destination,onProgress){
 if(!context||context.state==='closed'||!context.audioWorklet)return false;
 let state=states.get(context);if(state?.promise){if(output)route(state,output);return state.promise;}
 state={ready:false,node:null,master:null,output,error:'',cancelled:false,cancelWait:null};states.set(context,state);
 state.promise=(async()=>{
  try{
   const bytes=await bank(onProgress);if(state.cancelled)return false;await context.audioWorklet.addModule(new URL('sounds/msbasic-engine/fluidsynth-2.4.6.js',document.baseURI));if(state.cancelled)return false;await context.audioWorklet.addModule(new URL('sounds/msbasic-engine/processor.js?v=1.1.231',document.baseURI));if(state.cancelled)return false;
   const node=new AudioWorkletNode(context,'practica-fluid',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2]});state.node=node;context.addEventListener?.('statechange',()=>{if(context.state==='closed'){state.ready=false;try{node.port.postMessage({type:'close'});node.disconnect();state.master?.disconnect();}catch{}if(states.get(context)===state)states.delete(context);}});
   // Connect now so Safari can process the worklet. Later play() connects to
   // the app's active fixed-gain/limiter output, not the hardware directly.
   const master=context.createGain();master.gain.value=0.00000001;node.connect(master);master.connect(state.output||context.destination);state.master=master;
   const answer=new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('MS Basic ha tardado demasiado en iniciar.')),60000);state.cancelWait=()=>{clearTimeout(timeout);reject(Error('Preparación cancelada'));};node.port.onmessage=e=>{const x=e.data;if(x.type==='ready'){clearTimeout(timeout);state.presets=new Set(x.presets);resolve(true);}if(x.type==='error'){clearTimeout(timeout);state.ready=false;state.error=lastError=x.message;if(!state.cancelWait)cancel(context);reject(Error(x.message));}};node.onprocessorerror=()=>{clearTimeout(timeout);state.ready=false;state.error=lastError='Se interrumpió el sintetizador.';if(!state.cancelWait)cancel(context);reject(Error(state.error));};});
   const copy=bytes.slice(0);node.port.postMessage({type:'init',bytes:copy,presets:bankMeta},[copy]);await answer;state.cancelWait=null;if(state.cancelled)return false;master.gain.value=1;// Wait for the graph clock to advance normally after the blocking SF3 decode.
   const began=context.currentTime;
   await new Promise(resolve=>setTimeout(resolve,140));
   if(state.cancelled||state.error||context.state!=='running'||context.currentTime<=began)throw Error(state.error||'El reloj de audio no se ha iniciado.');
   state.ready=true;lastError='';return true;
  }catch(e){state.error=e.message||String(e);lastError=state.error;console.warn('MS Basic:',state.error);state.ready=false;try{state.node?.port.postMessage({type:'close'});state.node?.disconnect();state.master?.disconnect()}catch{}if(states.get(context)===state)states.delete(context);return false;}
 })();return state.promise;
}
// Separate persistent channels in the existing FluidSynth instance. These
// do not interfere with the independent channels used by the player's piano.
async function prepareMidi(context){
 const s=states.get(context);if(!s?.ready)return false;const token=++id;
 const ok=await new Promise(resolve=>{const done=ok=>{clearTimeout(timer);s.node.port.removeEventListener('message',hear);resolve(ok&&s.ready);},hear=e=>{if(e.data.token===token)done(e.data.type==='midiPrepared')},timer=setTimeout(()=>done(false),20000);
 s.node.port.addEventListener('message',hear);s.node.port.postMessage({type:'midiPrepare',token});});
 if(!ok)return false;
 // The expensive preparation must finish before the countdown begins.
 const began=context.currentTime;for(let i=0;i<100;i++){await new Promise(r=>setTimeout(r,150));if(!s.ready||context.state!=='running')return false;if(context.currentTime>began)return true;}return false;
}
function startMidi(context,events,start,playLength=null){
 const s=states.get(context);if(!s?.ready||!Array.isArray(events)||events.length>300000||!Number.isFinite(start))return null;
 const token=++id;s.master.gain.cancelScheduledValues(context.currentTime);s.master.gain.setValueAtTime(.42,context.currentTime);if(Number.isFinite(playLength)&&playLength>0){const end=start+playLength;s.master.gain.setValueAtTime(.42,Math.max(context.currentTime,end-.25));s.master.gain.linearRampToValueAtTime(0,end);}
 s.node.port.postMessage({type:'midiStart',token,start,events});
 let stopped=false;return {stop(){if(!stopped){stopped=true;s.node.port.postMessage({type:'midiStop',token});s.master.gain.cancelScheduledValues(context.currentTime);s.master.gain.setValueAtTime(1,context.currentTime);}}};
}
// Apple mobile Safari can accept a worklet but produce no audible stream.
// Render the exact accompaniment in a normal Worker and play ordinary PCM;
// the original events and the chart clock remain unchanged.
const offlineMidi=new WeakMap();
function cancelOfflineMidi(context){
 const state=offlineMidi.get(context);if(!state)return;
 offlineMidi.delete(context);state.cancelled=true;state.worker?.terminate();state.reject?.(Error('Preparación cancelada.'));
}
async function prepareOfflineMidi(context,plan,duration,key,output,tail=.30,endingEvents=plan.events,onProgress){
 cancelOfflineMidi(context);
 if(!context||typeof root.Worker!=='function'||!plan?.events||!(duration>0)||duration>600)throw Error('Este MIDI original es demasiado extenso o el navegador no puede prepararlo.');
 const state={cancelled:false,worker:null,reject:null};offlineMidi.set(context,state);
 let bytes=await bank(f=>onProgress?.(f*.45));onProgress?.(.45);if(state.cancelled)throw Error('Preparación cancelada.');
 const copy=bytes.slice(0);bytes=null;if(!ready(context))bankPromise=null;
 return new Promise((resolve,reject)=>{
  const chunks=[];let received=0,timer;
  const worker=new Worker(new URL('midi-offline-worker.js?v=1.1.213',document.baseURI));state.worker=worker;
  const fail=err=>{clearTimeout(timer);worker.terminate();if(offlineMidi.get(context)===state)offlineMidi.delete(context);reject(err instanceof Error?err:Error(String(err)));};
  state.reject=fail;timer=setTimeout(()=>fail(Error('MS Basic ha tardado demasiado en preparar el MIDI.')),180000);
  worker.onerror=e=>fail(Error(e.message||'No se pudo preparar el MIDI original.'));
  worker.onmessage=e=>{
   if(state.cancelled)return;const m=e.data||{};
   try{
    if(m.type==='error')throw Error(m.message);
    if(m.type==='chunk'){
     if(m.offset!==received||m.left.length!==m.right.length||!m.left.length)throw Error('Fragmento de audio incompleto.');
     const buffer=context.createBuffer(2,m.left.length,m.sampleRate);buffer.copyToChannel(m.left,0);buffer.copyToChannel(m.right,1);
     chunks.push({offset:m.offset/m.sampleRate,buffer});received+=buffer.length;onProgress?.(.45+.55*received/m.total);return;
    }
    if(m.type!=='done')return;
    if(received!==m.total||!Number.isFinite(m.peak))throw Error('Audio original incompleto.');
    clearTimeout(timer);worker.terminate();state.worker=null;state.reject=null;
    const gain=Math.min(.42,.85/Math.max(.001,m.peak));
    resolve({start(when,{offset=0,reusable=false}={}){
     if(state.cancelled||!chunks.length)throw Error('Preparación cancelada.');if(!Number.isFinite(offset)||offset<0)throw Error('Posición MIDI no válida.');
     const nodes=[],g=context.createGain();g.gain.value=gain;g.connect(output||context.destination);
     // Render from time zero (controllers/held voices/reverb are stateful),
     // then seek in the exact PCM, never replay a truncated MIDI message list.
     try{for(const row of chunks){const at=Math.max(0,offset-row.offset);if(at>=row.buffer.duration)continue;const n=context.createBufferSource();n.buffer=row.buffer;n.connect(g);n.start(when+Math.max(0,row.offset-offset),at);nodes.push(n);}}
     catch(error){for(const n of nodes)try{n.stop();n.disconnect()}catch{}g.disconnect();throw error;}
     let stopped=false;return {stop(){if(stopped)return;stopped=true;for(const n of nodes)try{n.stop();n.disconnect()}catch{}try{g.disconnect()}catch{}if(!reusable){chunks.length=0;if(offlineMidi.get(context)===state)offlineMidi.delete(context);}}};
    },discard(){if(offlineMidi.get(context)===state)cancelOfflineMidi(context);chunks.length=0;}});
   }catch(error){fail(error);}
  };
  worker.postMessage({bank:copy,events:endingEvents,presets:plan.presets,duration,tail},[copy]);
 });
}
// The simple player needs a single PCM asset for uninterrupted native-media
// playback. Use the same original MIDI renderer, but do not touch the live
// AudioContext or its cancellation state. The caller owns the playback token.
async function renderMidiPCM(plan,duration,valid=()=>true,onProgress){
 if(!valid())return;
 if(typeof root.Worker!=='function'||!Array.isArray(plan?.events)||plan.events.length>300000||
    !(duration>0)||duration>600)throw Error('Este MIDI original es demasiado extenso o el navegador no puede prepararlo.');
 // Bank downloads are shared. Cancel this caller's wait without aborting
 // another mode's download or holding the serial renderer after closing.
 let bytes=await new Promise((resolve,reject)=>{
  const wait=setInterval(()=>{if(!valid()){clearInterval(wait);resolve(null);}},100);
  bank(f=>{if(valid())onProgress?.('bank',f)}).then(value=>{clearInterval(wait);resolve(value);},error=>{clearInterval(wait);reject(error);});
 });
 if(!bytes||!valid())return;
 onProgress?.('bank',1);onProgress?.('render',null);
 const copy=bytes.slice(0);bytes=null;
 return new Promise((resolve,reject)=>{
  const worker=new Worker(new URL('midi-offline-worker.js?v=1.1.213',document.baseURI));
  const rate=32000,frames=Math.ceil((duration+.30)*rate);
  let received=0,left,right,settled=false;
  const complete=(error,result)=>{
   if(settled)return;settled=true;clearTimeout(timer);clearInterval(watch);worker.terminate();
   if(error)reject(error);else resolve(result);
  };
  const timer=setTimeout(()=>complete(Error('MS Basic ha tardado demasiado en preparar el MIDI.')),180000);
  const watch=setInterval(()=>{if(!valid())complete(null);},100);
  worker.onerror=e=>complete(Error(e.message||'No se pudo preparar el MIDI original.'));
  worker.onmessage=e=>{
   if(settled)return;if(!valid()){complete(null);return;}const m=e.data||{};
   try{
    if(m.type==='error')throw Error(m.message);
    if(m.type==='chunk'){
     if(m.offset!==received||m.sampleRate!==rate||m.total!==frames||
        !(m.left instanceof Float32Array)||!(m.right instanceof Float32Array)||
        m.left.length!==m.right.length||!m.left.length||m.offset+m.left.length>frames)
       throw Error('Fragmento de audio incompleto.');
     if(!left){left=new Float32Array(frames);right=new Float32Array(frames);}
     left.set(m.left,received);right.set(m.right,received);received+=m.left.length;onProgress?.('render',received/frames);return;
    }
    if(m.type!=='done')return;
    if(received!==frames||m.total!==frames||!Number.isFinite(m.peak))throw Error('Audio original incompleto.');
    complete(null,{numberOfChannels:2,length:frames,sampleRate:rate,getChannelData(ch){return ch===0?left:right;}});
   }catch(error){complete(error);}
  };
  try{worker.postMessage({bank:copy,events:plan.events,presets:plan.presets,duration},[copy]);}
  catch(error){complete(error);}
 });
}
function cancel(context){const state=states.get(context);if(!state)return;state.cancelled=true;state.ready=false;state.cancelWait?.();try{state.node?.port.postMessage({type:'close'});state.node?.disconnect();state.master?.disconnect();}catch{}if(states.get(context)===state)states.delete(context);}
function route(s,output){if(!output||s.output===output)return true;if(!s.master){s.output=output;return true;}try{if(s.output)s.master.disconnect(s.output);else s.master.disconnect();s.master.connect(output);s.output=output;return true;}catch{return false;}}
function hasPreset(context,program,bank=0){return !!states.get(context)?.presets?.has(bank+':'+program);}
function play(context,{program=0,bank=0,note,time,duration,velocity=79,hold=false,output=context?.destination,gain=1,mixEnvelope=null,mixOffset=0,cents=0}){
 const s=states.get(context);if(!s?.ready||!s.presets.has(bank+':'+program)||!Number.isFinite(note)||!output)return null;
 if(!route(s,output))return null;
 const serial=++id,t=Math.max(context.currentTime,Number(time)||context.currentTime),data={type:'play',id:serial,program,bank,note:clamp(Math.round(note),0,127),time:t,duration:Math.max(.003,Number(duration)||.1),velocity:clamp(Math.round(velocity),1,127),hold:!!hold,gain:clamp(Number(gain)||0,.0001,2),cents:clamp(Number(cents)||0,-100,100)};
 if(Array.isArray(mixEnvelope)&&mixEnvelope.length&&root.PracticaAccompaniment?.mixValue){
  const mv=root.PracticaAccompaniment.mixValue,offset=Math.max(0,Number(mixOffset)||0),baseGain=data.gain;
  data.gain*=clamp(mv(mixEnvelope,offset),0,2);
  data.gainCurve=[];
  // The worklet can only distinguish 7-bit CC7 values. Keep the attack and
  // bound CPU work independently of how many changes survive quantisation.
  const cc=g=>Math.min(127,Math.round(100*Math.sqrt(g)));
  let last=Math.max(1,cc(data.gain));
  const tail=Math.min(data.duration, mixEnvelope[mixEnvelope.length-1].at-offset);
  const steps=Math.min(400,Math.ceil(tail/.025));
  for(let i=1;i<=steps;i++){
   const at=Math.min(tail,i*Math.max(.025,tail/400)),g=baseGain*clamp(mv(mixEnvelope,offset+at),0,2),next=cc(g);
   if(next!==last){data.gainCurve.push({at,gain:g});last=next;}
  }
 }
 s.node.port.postMessage(data);let stopped=false,released=false,finished=false,timer=0;const o={stop:null,onended:null};const finish=()=>{if(finished)return;finished=true;clearTimeout(timer);try{o.onended?.()}catch{}};const stop=(when)=>{if(stopped||released&&Number.isFinite(when)&&when>context.currentTime)return;stopped=true;s.node.port.postMessage({type:'stop',id:serial,time:Math.max(context.currentTime,Number(when)||0)});clearTimeout(timer);timer=setTimeout(finish,Math.max(0,((Number(when)||context.currentTime)-context.currentTime)*1000)+20);};o.stop=stop;if(!hold)timer=setTimeout(finish,Math.max(0,(t-context.currentTime+data.duration+1.5)*1000));
 const release=(_value,when)=>{if(stopped||released)return;released=true;s.node.port.postMessage({type:'release',id:serial,time:Math.max(context.currentTime,Number(when)||0)});clearTimeout(timer);timer=setTimeout(finish,1600);};
 return {o,v:{gain:{cancelScheduledValues(){},setTargetAtTime:release}}};
}
// A late output timestamp can be valid after a heavy SF3 load. The generic
// clock rejects delays above 800 ms. Never project a stalled timestamp
// indefinitely or allow the picture to pass the audio render head.
let delay=0;
function setDelay(value){
 delay=clamp(Math.round(Number(value)||0),0,1500);
 try{localStorage.setItem('practica.fullDelayMs',String(delay))}catch{}
}
try{delay=clamp(Number(localStorage.getItem('practica.fullDelayMs'))||0,0,1500)}catch{}
function outputTime(context,stamp,fallback){
 let heard=fallback;
 try{
  const {contextTime,performanceTime}=context.getOutputTimestamp(),age=stamp-performanceTime;
  const lag=context.currentTime-contextTime;
  if(performanceTime>0&&contextTime>=0&&age>=-40&&age<1000&&lag>=0&&lag<5)
   heard=Math.min(context.currentTime,contextTime+Math.min(age,100)/1000);
 }catch{}
 return Math.max(0,heard-delay/1000);
}
root.PracticaMSBasic=Object.freeze({delayMs:()=>delay,setDelay,outputTime,bank,prepare,prime,ready,prepareMidi,startMidi,prepareOfflineMidi,cancelOfflineMidi,renderMidiPCM,cancel,hasPreset,supports:(bank,program)=>bankMeta?bankMeta.includes(bank+':'+program):undefined,play,error:()=>lastError,presets:()=>bankMeta?[...bankMeta]:[]});
})(globalThis);
