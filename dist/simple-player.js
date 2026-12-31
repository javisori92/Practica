/* Local listening mode. A real media element owns the entire performance,
   so notes do not depend on timers in an inactive tab. */
(function(){
'use strict';
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
const time=s=>Number.isFinite(s)?Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0'):'–:––';
const artist=p=>p.composer||p.author||p.subtitle||'Práctica';
const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function wav(buffer,rate,analysisKey,prefs=globalThis.PracticaOutput.get(),progress){
 const count=buffer.numberOfChannels,channels=Array.from({length:count},(_,ch)=>buffer.getChannelData(ch));
 const header=new DataView(new ArrayBuffer(44)),n=buffer.length*count*2;
 for(const [index,str] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']])
  for(let i=0;i<str.length;i++)header.setUint8(index+i,str.charCodeAt(i));
 for(const [i,v] of [[4,36+n],[16,16],[24,rate],[28,rate*count*2],[40,n]])header.setUint32(i,v,true);
 for(const [i,v] of [[20,1],[22,count],[32,count*2],[34,16]])header.setUint16(i,v,true);
 progress?.('analysis',null);
 const output=globalThis.PracticaOutput,analysis=output.cachePCM(buffer,rate,analysisKey);
 if(!(analysis.peak>0))throw Error('La partitura no produjo sonido.');
 // The media element plays this fixed-gain PCM unchanged. Its relative
 // song mix is already present; the device gain is applied exactly once.
 const scale=output.pcmScale(analysis,prefs)*32767,parts=[header];
 let lastPercent=-1;progress?.('encode',0);
 for(let i=0;i<buffer.length;i+=65536){
  const frames=Math.min(65536,buffer.length-i),block=new DataView(new ArrayBuffer(frames*count*2));
  for(let j=0;j<frames;j++)for(let ch=0;ch<count;ch++)block.setInt16((j*count+ch)*2,Math.round(channels[ch][i+j]*scale),true);
  parts.push(block);
  const fraction=(i+frames)/buffer.length,percent=Math.floor(fraction*100);
  if(percent!==lastPercent){lastPercent=percent;progress?.('encode',fraction);}
 }
 return new Blob(parts,{type:'audio/wav'});
}
// The same encoder runs on both paths. Hand the worker only completed,
 // disposable PCM buffers, never the active audio context or its sampler.
if(typeof document==='undefined'&&typeof importScripts==='function'){
 importScripts('audio-output.js?v=1.1.213');
 self.onmessage=({data:{channels,rate,prefs}})=>{
  try{
   const pcm={numberOfChannels:channels.length,length:channels[0].length,getChannelData:i=>channels[i]};
   self.postMessage({blob:wav(pcm,rate,null,prefs,(phase,fraction)=>self.postMessage({progress:{phase,fraction}}))});
  }catch(error){self.postMessage({error:error.message});}
 };
 self.postMessage({ready:true});
 return;
}
const encoderURL=document.currentScript?.src;
function encodeAudio(buffer,rate,key,valid,progress){
 const report=(phase,fraction)=>{if(valid())progress?.(phase,fraction)};
 const fallback=()=>valid()?wav(buffer,rate,key,undefined,report):undefined;
 if(!encoderURL||!window.Worker)return fallback();
 let worker;
 try{worker=new Worker(encoderURL);}catch{return fallback();}
 return new Promise((resolve,reject)=>{
  let sent=false,done=false;
  const finish=(value,error)=>{
   if(done)return;
   done=true;clearInterval(poll);clearTimeout(timer);worker.terminate();
   if(error)reject(error);else resolve(value);
  };
  const failed=()=>{
   if(sent)return finish(null,Error('Se interrumpió el procesamiento de audio.'));
   try{finish(fallback());}catch(e){finish(null,e);}
  };
  const poll=setInterval(()=>{if(!valid())finish();},100);
  const timer=setTimeout(failed,12000);
  worker.onerror=event=>{event.preventDefault();failed();};
  worker.onmessageerror=failed;
  worker.onmessage=({data})=>{
   if(done||!valid())return finish();
   if(data.ready){
    clearTimeout(timer);
    try{
     const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i));
     worker.postMessage({channels,rate,prefs:window.PracticaOutput.get()},[...new Set(channels.map(c=>c.buffer))]);
     sent=true;
    }catch{failed();}
   }else if(data.error)finish(null,Error(data.error));
   else if(data.progress)report(data.progress.phase,data.progress.fraction);
   else finish(data.blob);
  };
 });
}
// Render one score at a time even across rapid song changes or dialog reopens.
// Offline contexts retain their own decoded samples until rendering completes.
let renderer=Promise.resolve();
// Keep the final lossless WAV, including its measured gain. Cache hits bypass
// the offline render queue, even during speculative work for another title.
const cacheName='practica-listening-wav-v1',capacity=96*1024*1024;
let writes=Promise.resolve();
async function audioKey(api,song,model){
 try{
  if(!globalThis.caches||!globalThis.crypto?.subtle||!model.analysisKey)return;
  const bytes=new TextEncoder().encode(JSON.stringify(['sound-239-auto-pedal-1',api.user,song,model,window.PracticaOutput.get()]));
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  return new URL('audio-cache/'+Array.from(hash,x=>x.toString(16).padStart(2,'0')).join(''),document.baseURI).href;
 }catch{} // Private browsing or a non-serializable source: render normally.
}
async function fromDisk(key,budget){
 if(!key)return;
 try{
  const cache=await caches.open(cacheName),entry=await cache.match(key);
  if(!entry)return;
  const size=Number(entry.headers.get('X-Wav-Bytes'));
  if(!size||size>capacity||budget&&size>budget.bytes)return;
  const blob=await entry.blob(),header=new DataView(await blob.slice(0,44).arrayBuffer());
  if(size===blob.size&&header.getUint32(0)===0x52494646&&header.getUint32(40,true)===size-44)return blob;
 }catch{}
}
async function audioStorage(clear=false){
 if(!globalThis.caches)return null;
 const job=writes.then(async()=>{
  if(clear)await caches.delete(cacheName);
  if(!await caches.has(cacheName))return {count:0,bytes:0};
  const cache=await caches.open(cacheName),keys=await cache.keys();
  let bytes=0;
  for(const key of keys)bytes+=Number((await cache.match(key))?.headers.get('X-Wav-Bytes'))||0;
  return {count:keys.length,bytes};
 }).catch(()=>null);
 writes=job;
 return job;
}
function keepAudio(key,blob){
 if(!key||!blob||blob.size>capacity)return;
 writes=writes.then(async()=>{
  const space=await navigator.storage?.estimate?.();
  if(space?.quota&&space.quota-space.usage<blob.size+16*1024*1024)return;
  const cache=await caches.open(cacheName),entries=await cache.keys();
  let total=blob.size;
  for(const entry of entries.reverse()){
   const size=Number((await cache.match(entry))?.headers.get('X-Wav-Bytes'));
   if(!size||entry.url===key||total+size>capacity)await cache.delete(entry);
   else total+=size;
  }
  await cache.put(key,new Response(blob,{headers:{'X-Wav-Bytes':String(blob.size)}}));
 }).catch(()=>{}); // Storage pressure must never interrupt playback.
}
// Progress expresses completed weighted work stages, not elapsed-time guesses.
 // When the browser does not expose a fraction, keep the last confirmed value
 // and mark that stage indeterminate; never add a timer-based percentage.
async function prepareOne(api,song,valid,budget,progress){
 const report=(fraction,phase,known=true)=>{if(valid())progress?.(fraction,phase,known)};
 if(!valid())return;
 report(0,'Leyendo partitura',false);
 const model=await api.prepare(song);
 if(!valid())return;
 report(.06,'Buscando audio guardado',false);
 const key=await audioKey(api,song,model),hit=await fromDisk(key,budget);
 if(!valid())return;
 if(hit){report(1,'Audio guardado');return hit}
 report(.10,'Esperando el motor de audio',false);
 const next=renderer.then(async()=>{
  if(!valid())return;
  const blob=await render(model,valid,budget,report);
  if(valid()&&blob){report(1,'Audio preparado');keepAudio(key,blob);}
  return blob;
 });
 renderer=next.then(()=>{},()=>{});
 return next;
}
async function render(model,valid,budget,report){
 const encode=(buffer,rate)=>{
  report(.80,'Analizando volumen',false);
  return encodeAudio(buffer,rate,model.analysisKey,valid,(phase,fraction)=>{
   if(phase==='analysis')report(.80,'Analizando volumen',false);
   else if(phase==='encode')report(.88+.12*clamp(Number(fraction)||0,0,1),'Creando archivo de audio');
  });
 };
 // Native MIDI is not a score reconstruction: preserve the entire channel
 // stream, timing and controls in FluidSynth. It intentionally bypasses the
 // score-expression and per-note sampler, then uses the standard fixed-gain WAV.
 if(model.nativeMidi){
  const duration=Number(model.duration),rate=32000,channels=2,frames=Math.ceil((duration+.30)*rate);
  if(!(duration>0)||duration>600)throw Error('El MIDI original supera los diez minutos que se pueden preparar en memoria.');
  if(budget&&(frames/rate>budget.seconds||frames*channels*2+44>budget.bytes||
     budget.rate&&budget.rate!==rate||budget.channels&&budget.channels!==channels))return;
  report(.10,'Cargando MS Basic',false);
  const buffer=await window.PracticaMSBasic.renderMidiPCM(model.nativeMidi,duration,valid,(stage,fraction)=>{
   if(stage==='bank')report(.10+.28*(fraction??0),'Cargando MS Basic',fraction!=null);
   else if(stage==='render')report(.38+.42*(fraction??0),'Generando audio MIDI',fraction!=null);
  });
  if(buffer&&valid())return encode(buffer,rate);
  return;
 }
 report(.10,'Analizando interpretación',false);
 const {rows}=model;let clock=model.clock;
 const end=rows.reduce((b,t)=>t.notes.reduce((m,n)=>Math.max(m,n.beat+n.duration),Math.max(b,t.endBeat||0)),model.end);
 const E=window.PracticaEnsemble,bank=window.PulsoTimbres,instruments=new Set();

 let count=0;
 // Combine the written staves/voices of each physical piano, but never
 // combine unrelated instruments. The shared engine owns audio durations,
 // without changing the score/repeat clock or stored MIDI velocities.
 const groups=new Map(),notes=[];
 for(const [i,t] of rows.entries())for(const n of t.notes){
  const key=E.noteTimbre(n,t),group=(t.xmlPart?'part:'+t.xmlPart:t.midiTrack!=null?'midi:'+t.midiTrack+':'+t.midiChannel:'track:'+(t.trackId||i))+':'+key;
  if(!t.percussion&&n.playback?.songGain!==0)instruments.add(key);
  let meta=groups.get(group);if(!meta){meta={id:group,xmlPart:t.xmlPart,piano:window.PracticaAccompaniment.pianoTimbre(key)&&!t.percussion,percussion:!!t.percussion,pedals:[],pedalKeys:new Set(),tracks:new Set(),explicitPedal:false};groups.set(group,meta);}
  if(!meta.tracks.has(t)){meta.tracks.add(t);for(const d of t.playbackPedals||[]){const k=d.beat+'|'+d.value;if(!meta.pedalKeys.has(k)){meta.pedalKeys.add(k);meta.pedals.push(d);}}}
  meta.explicitPedal||=!!meta.pedals.length||Number.isFinite(n.playback?.sustainUntil);
  notes.push({...n,midi:n.midi+(t.transpose||0),expressionGroup:group,timbre:key,percussion:!!t.percussion,sourceName:t.name});
 }
 const pianos=[...groups.values()].filter(g=>g.piano);for(const g of pianos)g.writtenHarmony=model.writtenHarmonies?.[g.xmlPart]||(pianos.length===1?model.writtenHarmony:null)||null;
 const expressive=window.PracticaOutput.get().expressive,engine=window.PracticaAccompaniment;
 const analysis=expressive?window.PracticaMelody?.analyze(notes,{clock,endBeat:end}):null,lead=analysis?.melody??[];
 const phr=lead.length?engine.phraseAnalysis(notes,clock,end,{leadNotes:lead,harmonyNotes:notes}):null;
 clock=window.PracticaRubato?.build(clock,notes,{endBeat:end,lead,phrases:phr?.phrases,intensityPoints:phr?.points,expressive,preserveTempo:!!model.authoredTempo})||clock;
 const duration=clock.secAt(end)+.7,rate=duration>600?16000:24000;
 if(!(duration>0)||duration*rate>32000000)throw Error('La obra es demasiado larga para preparar en memoria. Usa la vista de partitura.');
 const Context=window.OfflineAudioContext||window.webkitOfflineAudioContext,frames=Math.ceil(duration*rate),channels=frames*2<=32000000?2:1;
 // Avoid allocating an incompatible or oversized speculative buffer.
 if(budget&&(duration>budget.seconds||frames*channels*2+44>budget.bytes||
    budget.rate&&budget.rate!==rate||budget.channels&&budget.channels!==channels))return;
 const a=new Context(channels,frames,rate);bank.fallbackContext(a);
 const events=engine.interpret(notes,{clock,endBeat:end,plan:PulsoPlayback.plan,phrasing:true,leadNotes:lead,groupOf:n=>groups.get(n.expressionGroup)}).events;
 report(.20,'Cargando instrumentos',false);
 const prepared=await bank.prepareRender?.(a,events,valid,(fraction,phase)=>report(.20+.20*fraction,phase||'Cargando instrumentos'));
 if(!valid())return;
 if(!prepared){
  report(.20,'Cargando instrumentos compatibles',false);
  await bank.prepareScore(a,[...instruments],{ensemble:true,onProgress:f=>report(.20+.20*f,'Cargando instrumentos compatibles')});
 }
 if(!valid())return;
 report(.40,'Programando notas');
 let visited=0;
 for(const event of events){
   visited++;
   const n=event.note,m=n.midi;
   if(m<0||m>127||n.playback?.songGain===0)continue;
   const key=n.timbre;
   const node=n.percussion?E.drum(a,m,event.on,PulsoPlayback.velocity(n),85*(n.playback?.songGain??1),a.destination,key):
    bank.play(a,m,event.on,event.end-event.on,'accomp:'+key,false,{...event,songGain:(n.playback?.songGain??1)*(analysis?.gainFor?.(n)??1)},a.destination,key);
   if(!node)throw Error('No se pudo preparar '+(n.sourceName||key)+'.');
   if(++count%600===0){report(.40+.12*visited/events.length,'Programando notas');await new Promise(r=>setTimeout(r,0));if(!valid())return}
 }
 if(!count)throw Error('No hay notas para reproducir.');
 if(!valid())return;
 report(.52,'Generando señal de audio',false);
 // OfflineAudioContext.currentTime reflects frames actually rendered by the
 // browser. Some engines expose no intermediate clock; remain indeterminate
 // until the real startRendering promise settles in that case.
 const timer=setInterval(()=>{
  if(!valid()||!(a.currentTime>0))return;
  report(.52+.28*clamp(a.currentTime*rate/frames,0,1),'Generando señal de audio');
 },80);
 let buffer;
 try{buffer=await a.startRendering()}finally{clearInterval(timer)}
 if(valid())return encode(buffer,rate);
}
function defaultArt(){
 const c=document.createElement('canvas');c.width=c.height=512;
 const g=c.getContext('2d'),fill=g.createLinearGradient(36,0,410,512);
 fill.addColorStop(0,'#2c214f');fill.addColorStop(.55,'#7351ce');fill.addColorStop(1,'#ff9876');
 g.fillStyle=fill;g.fillRect(0,0,512,512);
 for(let i=0;i<32;i++){
  g.beginPath();g.arc(256,256,140+i*8,0,2*Math.PI);g.strokeStyle='rgba(255,255,255,.16)';g.lineWidth=i%5?1:3;g.stroke();
 }
 g.fillStyle='#ff9979';g.beginPath();g.arc(414,100,34,0,Math.PI*2);g.fill();
 g.fillStyle='#fff9ed';g.fill(new Path2D('M209 190L330 162V292C331 331 259 340 260 305C260 283 290 271 312 275V207L227 226V313C227 352 157 362 157 326C157 305 184 294 209 296Z'));
 return c.toDataURL('image/png');
}
let database,placeholder;
function store(key,value){
 if(!database)database=new Promise((resolve,reject)=>{
  const req=indexedDB.open('practica-covers',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('covers');
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
 });
 return database.then(db=>new Promise((resolve,reject)=>{
  const tx=db.transaction('covers',value===undefined?'readonly':'readwrite'),s=tx.objectStore('covers');
  const req=value===undefined?s.get(key):value===null?s.delete(key):s.put(value,key);
  tx.oncomplete=()=>resolve(req.result);tx.onabort=()=>reject(tx.error);
 }));
}
const paths={
 back:'M15 5l-7 7 7 7',play:'M7 4v16l13-8Z',pause:'M7 5h3v14H7zM14 5h3v14h-3z',
 next:'M5 5v14l11-7zM19 5v14',prev:'M19 5v14L8 12zM5 5v14',
 random:'M3 6h3c5 0 7 12 12 12h3m-3-3 3 3-3 3M3 18h3c2 0 3-2 4-3m4-6c1-2 2-3 4-3h3m-3-3 3 3-3 3',
 repeat:'M20 10V8a3 3 0 0 0-3-3H4l3-3M4 5l3 3m-3 6v2a3 3 0 0 0 3 3h13l-3-3m3 3-3 3',
 heart:'M12 21 3 12C-2 5 7 0 12 7c5-7 14-2 9 5Z',
 edit:'M4 20l5-1L21 7l-4-4L5 15zM14 6l4 4',
 queue:'M3 5h18M3 11h10M3 17h7m8-5v8m-4-4h8',
 down:'M5 9l7 7 7-7',close:'M5 5l14 14M19 5 5 19'
};
const icon=k=>'<svg width="22" height="22" viewBox="0 0 24 24" fill="'+(['play','pause'].includes(k)?'currentColor':'none')+'" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[k]+'"/></svg>';
function action(k,label,fn){
 const b=document.createElement('button');b.type='button';b.className='sp-icon';b.innerHTML=icon(k);
 b.title=label;b.setAttribute('aria-label',label);b.onclick=fn;return b;
}
function coverEditor(song,key,apply){
 const d=document.createElement('dialog');d.className='sp-crop';d.setAttribute('aria-label','Editar carátula');
 d.innerHTML='<header><strong>Carátula</strong></header><canvas width="640" height="640" aria-label="Encuadre cuadrado"></canvas><small>Arrastra la imagen para encuadrarla · 1:1</small><label>Zoom <input type="range" min="1" max="4" step=".01" value="1"></label><input hidden type="file" accept="image/*"><p role="status"></p><footer><button class="button secondary">Elegir foto</button><button class="button secondary">Quitar</button><button class="button primary">Guardar</button></footer>';
 document.body.append(d);
 d.querySelector('header strong').textContent='Carátula · '+song.title;
 const canvas=d.querySelector('canvas'),g=canvas.getContext('2d'),zoom=d.querySelector('[type=range]'),file=d.querySelector('[type=file]'),msg=d.querySelector('p');
 const [pick,remove,save]=d.querySelectorAll('footer button');
 const close=action('close','Cancelar',()=>d.close());d.querySelector('header').append(close);
 d.onclose=()=>{d.remove()};d.showModal();
 let image,x=0,y=0,original,loadId=0;
 zoom.disabled=save.disabled=remove.disabled=true;
 function draw(){
  if(!image)return;
  const scale=640*Math.max(1,+zoom.value)/Math.min(image.width,image.height);
  const w=image.width*scale,h=image.height*scale;
  x=clamp(x,(640-w)/2,(w-640)/2);y=clamp(y,(640-h)/2,(h-640)/2);
  g.fillStyle='#211c33';g.fillRect(0,0,640,640);g.drawImage(image,(640-w)/2+x,(640-h)/2+y,w,h);
 }
 async function load(blob,state){
  const id=++loadId,src=URL.createObjectURL(blob),im=new Image();
  save.disabled=true;
  try{
   im.src=src;await im.decode();if(id!==loadId||!d.open)return;
   if(!state){
    const c=document.createElement('canvas'),ratio=Math.min(1,1800/Math.max(im.width,im.height));
    c.width=Math.max(1,Math.round(im.width*ratio));c.height=Math.max(1,Math.round(im.height*ratio));
    const ctx=c.getContext('2d');ctx.fillStyle='#211c33';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(im,0,0,c.width,c.height);
    blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.92));if(!blob)throw Error();
    if(id!==loadId)return;image=c;
   }else image=im;
   original=blob;x=state?.x||0;y=state?.y||0;zoom.value=state?.zoom||1;
   zoom.disabled=save.disabled=false;msg.textContent='';draw();
  }catch{msg.textContent='No se pudo leer la imagen. Prueba con otra foto.'}
  finally{URL.revokeObjectURL(src)}
 }
 const pointers=new Map();
 function distance(){const [a,b]=pointers.values();return b?Math.hypot(a.x-b.x,a.y-b.y):0}
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,e)};
 canvas.onlostpointercapture=e=>pointers.delete(e.pointerId);
 canvas.onpointermove=e=>{
  const prev=pointers.get(e.pointerId);if(!prev||!image)return;
  const old=distance();pointers.set(e.pointerId,e);
  if(old){zoom.value=+zoom.value*distance()/old}
  else{x+=(e.x-prev.x)*640/canvas.clientWidth;y+=(e.y-prev.y)*640/canvas.clientHeight}
  draw();
 };
 zoom.oninput=draw;
 pick.onclick=()=>file.click();
 file.onchange=()=>{if(file.files[0])load(file.files[0]);file.value=''};
 async function commit(data){
  save.disabled=remove.disabled=pick.disabled=close.disabled=true;
  try{await store(key,data);apply(data?.thumb);d.close()}
  catch{msg.textContent='No se ha podido guardar. Comprueba el espacio disponible.';pick.disabled=close.disabled=false;save.disabled=!image;remove.disabled=false}
 }
 save.onclick=()=>commit({original,x,y,zoom:+zoom.value,thumb:canvas.toDataURL('image/jpeg',.9)});
 remove.onclick=()=>commit(null);
 const basic=new Image();basic.onload=()=>{if(!image)g.drawImage(basic,0,0,640,640)};basic.src=placeholder;
 store(key).then(data=>{if(data&&d.open){remove.disabled=false;if(!loadId)load(data.original,data)}}).catch(()=>{msg.textContent='Almacenamiento local no disponible.'});
}
function open(api){
 placeholder ||=defaultArt();
 const dialog=document.createElement('dialog');dialog.id='simplePlayer';dialog.setAttribute('aria-label','Reproductor simple');
 dialog.innerHTML=`<div class="sp-shell">
 <header><div><small>PRÁCTICA</small><h2>Reproductor simple</h2></div></header>
 <section class="sp-library"><input type="search" placeholder="Buscar canción o autor" aria-label="Buscar canción o autor">
 <nav><button aria-pressed="true">Canciones</button><button>Favoritas</button><button title="Ir a la canción actual en la cola">Cola <span class="sp-counter"></span></button></nav>
 <div class="sp-list" role="list" aria-label="Canciones"></div></section>
 <section class="sp-current">
 <div class="sp-cover"><button class="sp-art" aria-label="Ampliar carátula"><img alt=""></button></div>
 <div class="sp-info"><div><strong></strong><span></span></div></div>
 <label class="sp-karaoke-toggle" hidden><input type="checkbox" checked>Mostrar letra</label>
 <div class="pr-karaoke" aria-label="Letra sincronizada" hidden></div>
 <div class="sp-time"><input type="range" min="0" max="1000" value="0" aria-label="Posición"><div><span>0:00</span><span></span></div></div>
 <div class="sp-loading" hidden><div class="sp-loading-heading"><span role="status">Cargando audio…</span><strong aria-hidden="true">0 %</strong></div><progress max="100" value="0" aria-label="Carga de audio"></progress><small class="sp-loading-phase"></small></div>
 <div class="sp-controls"></div><small class="sp-status" role="status"></small></section></div>`;
 document.body.append(dialog);
 const $=s=>dialog.querySelector(s),list=$('.sp-list'),search=$('[type=search]'),status=$('.sp-status'),cover=$('.sp-art img'),seek=$('.sp-time input');
 const titles=new Intl.Collator('es',{numeric:true,sensitivity:'base'});
 const songs=api.list.slice().sort((a,b)=>titles.compare(a.title,b.title));
 const audio=new Audio();audio.preload='auto';
 const lyricToggle=$('.sp-karaoke-toggle'),lyricCheck=lyricToggle.querySelector('input'),karaoke=window.PracticaKaraoke?.mount($('.pr-karaoke'));let lyricSong=null,lyricFrame=0;
 function refreshLyrics(){if(current!==lyricSong){lyricSong=current;let rows=[];try{rows=api.lyrics?.(current)||[];}catch{}karaoke?.set(rows);lyricToggle.hidden=!rows.length;}
  const visible=!!karaoke?.show(!lyricToggle.hidden&&lyricCheck.checked);$('.sp-current').dataset.lyrics=String(visible);if(visible)karaoke.update(localTime());return visible;}
 function stopLyricFrame(){if(lyricFrame)cancelAnimationFrame(lyricFrame);lyricFrame=0;}
 function tickLyrics(){lyricFrame=0;if(!dialog.open||audio.paused||document.hidden||$('.sp-current').dataset.lyrics!=='true')return;karaoke?.update(localTime());lyricFrame=requestAnimationFrame(tickLyrics);}
 function runLyrics(){stopLyricFrame();if(!audio.paused&&!document.hidden&&$('.sp-current').dataset.lyrics==='true')lyricFrame=requestAnimationFrame(tickLyrics);}
 lyricCheck.onchange=()=>{refreshLyrics();runLyrics();};
 // The platform may reject a playback session, in which case use its default.
 function session(on){
  try{if(navigator.audioSession){if(on)navigator.audioSession.type='playback';else window.PracticaOutput?.applySession()}}catch{}
 }
 const media=navigator.mediaSession,handlers={},covers=new Map(),pics=new Map(),key=p=>[api.user,p.id];
 const songOrder=new Map(songs.map((p,i)=>[p,i])),searchText=new Map(),rows=new Map();
 let chosenRow=null;
 function highlightCurrent(){
  const nextRow=rows.get(tab===2?index:current);
  if(nextRow===chosenRow)return;
  if(chosenRow){
   chosenRow.row.classList.remove('chosen');
   chosenRow.main.removeAttribute('aria-current');
   chosenRow.queueAction.disabled=false;
  }
  chosenRow=nextRow;
  if(!chosenRow)return;
  chosenRow.row.classList.add('chosen');
  chosenRow.main.setAttribute('aria-current','true');
  chosenRow.queueAction.disabled=tab===2;
 }
 let current=api.current||songs[0],queue=songs.slice(),index=queue.indexOf(current),tab=0,shuffle=false,repeat=0;
 let pendingNext,version=0,url='',loading=false,prepared=null,preparedFor=null,preparedPrefs=null,active=false;
 let loadJob=null,preparedProgress=null;
 const loadPanel=$('.sp-loading'),loadBar=loadPanel.querySelector('progress'),loadNumber=loadPanel.querySelector('strong'),loadPhase=$('.sp-loading-phase');
 function updateLoad(token,fraction,phase,known=true){
  if(!dialog.open||!loadJob||loadJob.token!==token||loadJob.finished)return;
  // Monotonic confirmed work, even if a failed optimized bank falls back
  // to a slower route or a cached resource needs to be downloaded again.
  const value=Math.max(loadJob.value,Math.min(99,Math.floor(clamp(Number(fraction)||0,0,1)*100)));
  known=known&&Math.floor(fraction*100)>=loadJob.value;
  // Byte-stream callbacks may arrive hundreds of times per second. Paint
  // only a new percentage, phase or determinate state.
  if(loadJob.value===value&&loadJob.phase===phase&&loadJob.known===known)return;
  loadJob.value=value;loadJob.phase=phase;loadJob.known=known;
  loadNumber.textContent=value+' %';loadPhase.textContent=phase||'Cargando audio';
  if(known)loadBar.value=value;else loadBar.removeAttribute('value');
  loadBar.setAttribute('aria-valuetext',known?value+' % · '+loadPhase.textContent:value+' % completado · '+loadPhase.textContent+' en curso');
 }
 function beginLoad(token){
  loadJob={token,value:0,finished:false};loadPanel.hidden=false;$('.sp-time').hidden=true;status.hidden=true;
  updateLoad(token,0,'Leyendo partitura',false);
 }
 function hideLoad(token=version){
  if(loadJob?.token!==token)return;
  loadJob=null;loadPanel.hidden=true;$('.sp-time').hidden=false;status.hidden=false;
 }
 function readyLoad(){
  const job=loadJob;
  if(!job||job.finished||loading||!url||audio.currentSrc!==url||audio.readyState<2)return;
  job.finished=true;job.value=100;loadBar.value=100;loadNumber.textContent='100 %';loadPhase.textContent='Audio listo';loadBar.setAttribute('aria-valuetext','100 % · Audio listo');
  // Never hold playback for a progress animation. Give the completion a
  // paint if visible, then return to the existing transport/status layout.
  if(document.hidden)hideLoad(job.token);
  else requestAnimationFrame(()=>requestAnimationFrame(()=>hideLoad(job.token)));
 }
 function cancelLoad(){
  if(!loading){hideLoad();return;}
  hideLoad();version++;invalidateNext();clearAudio();loading=false;session(false);sync();
  status.textContent='Carga cancelada. Pulsa ▶ para empezar.';
 }
 const back=action('back','Volver',()=>dialog.close());
 $('header').prepend(back);
 const play=action('play','Reproducir',toggle);
 const random=action('random','Aleatorio',()=>{
  shuffle=!shuffle;random.setAttribute('aria-pressed',String(shuffle));
  if(shuffle){
   for(let i=queue.length-1;i>index+1;i--){
    const j=index+1+Math.floor(Math.random()*(i-index));[queue[i],queue[j]]=[queue[j],queue[i]];
   }
  }else queue.splice(index+1,Infinity,...queue.slice(index+1).sort((a,b)=>songOrder.get(a)-songOrder.get(b)));
  invalidateNext();if(tab===2)drawList();preload();
 });
 const loop=action('repeat','Repetir',()=>{
  repeat=(repeat+1)%3;audio.loop=repeat===2;invalidateNext();
  loop.dataset.one=repeat===2?'1':'';
  loop.setAttribute('aria-pressed',String(!!repeat));
  status.textContent=['Sin repetición','Repetir cola','Repetir canción'][repeat];
  loop.setAttribute('aria-label',status.textContent);preload();
 });
 const prev=action('prev','Anterior',previous),next=action('next','Siguiente',()=>step(1));
 $('.sp-controls').append(random,prev,play,next,loop);
 const favorite=action('heart','Favorita',()=>{api.favorite(current.id);if(tab===1)drawList();sync()});
 $('.sp-info').append(favorite);
 const edit=p=>coverEditor(p,key(p),thumb=>{covers.set(p,thumb||placeholder);paint(p);metadata()});
 $('.sp-cover').append(action('edit','Editar carátula',()=>edit(current)));
 const collapse=action('down','Ver canciones',()=>expand(false));$('header').append(collapse);
 function revealCurrent(){
  if(!list.clientHeight)return;
  const pos=locations.get(tab===2?index:current);
  if(pos==null)return;
  if(windowed&&!chosenRow){
   list.scrollTop=Math.max(0,pos*rowHeight-(list.clientHeight-rowHeight)/2);
   renderWindow();
  }
  chosenRow?.row.scrollIntoView({block:'nearest'});
 }
 function expand(on){dialog.classList.toggle('expanded',on);if(!on)revealCurrent()}
 const portrait=matchMedia('(max-width:740px) and (orientation:portrait)');
 function adaptCover(){if(!portrait.matches&&dialog.classList.contains('expanded'))expand(false)}
 portrait.addEventListener('change',adaptCover);
 $('.sp-art').onclick=()=>{if(portrait.matches)expand(true);else edit(current)};
 function paint(p){
  const src=covers.get(p)||placeholder;
  if(current===p){cover.src=src;cover.alt='Carátula de '+p.title}
  for(const image of pics.get(p)||[])image.src=src;
 }
 const pending=new Set();
 function read(p){
  if(covers.has(p)||pending.has(p))return;
  pending.add(p);
  store(key(p)).then(data=>{
   if(!dialog.open||covers.has(p))return;
   covers.set(p,data?.thumb||placeholder);paint(p);if(p===current)metadata();
  }).catch(()=>{}).finally(()=>pending.delete(p));
 }
 const observer=window.IntersectionObserver?new IntersectionObserver(entries=>{
  for(const {target,isIntersecting} of entries)if(isIntersecting){read(target.song);observer.unobserve(target)}
 },{root:list,rootMargin:'120px'}):null;
 function metadata(){
  if(!media||!active||!dialog.open)return;
  try{
   const src=covers.get(current)||placeholder,basic=src===placeholder;
   media.metadata=new MediaMetadata({title:current.title,artist:artist(current),album:'Práctica',artwork:[{src,sizes:basic?'512x512':'640x640',type:basic?'image/png':'image/jpeg'}]});
  }catch{}
 }
 const tabs=[...dialog.querySelectorAll('nav button')],counter=$('.sp-counter');
 function updateCount(){
  counter.textContent=queue.length>1&&index>=0?(index+1)+'/'+queue.length:'';
 }
 tabs.forEach((b,i)=>b.onclick=()=>{tab=i;search.value='';list.scrollTop=0;drawList();if(i===2)revealCurrent()});
 search.oninput=()=>{list.scrollTop=0;drawList()};
 // Keep the entire selection for playback. Only mount covers, controls and
 // durations around the viewport. The queue key is its slot, even for repeats.
 let entries=[],locations=new Map(),windowed=false,rowHeight=0,frame=0;
 const topGap=document.createElement('div'),endGap=document.createElement('div');
 for(const gap of [topGap,endGap])gap.setAttribute('aria-hidden','true');
 function drawList(){
  const favorites=tab===1?new Set(api.favorites()):null,filter=normalize(search.value.trim());
  const terms=filter.split(/\s+/);
  updateCount();
  tabs.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===tab)));
  entries=[];locations.clear();
  (tab===2?queue:songs).forEach((song,i)=>{
   if(favorites&&!favorites.has(song.id))return;
   if(filter){
    if(!searchText.has(song))searchText.set(song,normalize(song.title+' '+artist(song)));
    const text=searchText.get(song);
    if(!terms.every(term=>text.includes(term)))return;
   }
   const key=tab===2?i:song;
   locations.set(key,entries.length);
   entries.push({song,i,key});
  });
  const scroll=list.scrollTop;
  rows.clear();chosenRow=null;observer?.disconnect();pics.clear();
  windowed=entries.length>60;
  list.classList.toggle('sp-window',windowed);
  list.replaceChildren();
  if(!entries.length){
   const empty=document.createElement('div');empty.className='sp-empty';empty.setAttribute('role','listitem');
   empty.textContent=filter?'No hay coincidencias.':'Pulsa el corazón de una canción para añadirla a Favoritas.';
   if(filter){
    const reset=document.createElement('button');reset.textContent='Limpiar búsqueda';
    reset.onclick=()=>{search.value='';search.oninput();search.focus()};
    empty.append(reset);
   }
   list.append(empty);return;
  }
  if(windowed){
   rowHeight=parseFloat(getComputedStyle(list).getPropertyValue('--sp-row-height'))||72;
   endGap.style.height=entries.length*rowHeight+'px';topGap.style.height='0px';
   list.append(topGap,endGap);list.scrollTop=scroll;
   renderWindow();
  }else{
   const fragment=document.createDocumentFragment();
   entries.forEach((entry,pos)=>fragment.append(createRow(entry,pos)));
   list.append(fragment);list.scrollTop=scroll;highlightCurrent();
  }
 }
 function renderWindow(){
  if(!windowed||!list.clientHeight)return;
  const start=Math.max(0,Math.floor(list.scrollTop/rowHeight)-6);
  const end=Math.min(entries.length,Math.ceil((list.scrollTop+list.clientHeight)/rowHeight)+6);
  // Retain overlapping nodes so scrolling does not interrupt taps or keyboard focus.
  for(const [key,record] of rows){
   const pos=locations.get(key);
   if(pos>=start&&pos<end)continue;
   const image=record.main.firstChild,images=pics.get(image.song);
   observer?.unobserve(image);images.delete(image);if(!images.size)pics.delete(image.song);
   record.row.remove();rows.delete(key);
  }
  topGap.style.height=(start*rowHeight)+'px';
  endGap.style.height=((entries.length-end)*rowHeight)+'px';
  let tail=endGap;
  for(let pos=end-1;pos>=start;pos--){
   const entry=entries[pos],existing=rows.get(entry.key);
   if(existing)tail=existing.row;
   else{const row=createRow(entry,pos);list.insertBefore(row,tail);tail=row;}
  }
  highlightCurrent();
 }
 list.addEventListener('scroll',()=>{
  if(windowed&&!frame)frame=requestAnimationFrame(()=>{frame=0;renderWindow()});
 },{passive:true});
 function resizeList(){
  if(!windowed||!list.clientHeight)return;
  const h=parseFloat(getComputedStyle(list).getPropertyValue('--sp-row-height'))||72;
  if(h!==rowHeight){
   const offset=list.scrollTop/rowHeight;
   rowHeight=h;endGap.style.height=entries.length*h+'px';list.scrollTop=offset*h;
  }
  renderWindow();
 }
 const sizeObserver=window.ResizeObserver?new ResizeObserver(resizeList):null;
 if(sizeObserver)sizeObserver.observe(list);else window.addEventListener('resize',resizeList);
 list.addEventListener('keydown',e=>{
  if(!e.target.matches('.sp-song')||e.ctrlKey||e.altKey||e.metaKey)return;
  const pos=Number(e.target.parentNode.getAttribute('aria-posinset'))-1;
  const target={Home:0,End:entries.length-1,ArrowUp:pos-1,ArrowDown:pos+1}[e.key];
  if(!Number.isInteger(target)||!entries[target])return;
  e.preventDefault();
  const key=entries[target].key;
  if(!rows.has(key)){list.scrollTop=target*rowHeight;renderWindow()}
  rows.get(key)?.main.focus();
 });
 function createRow({song:p,i,key},pos){
   const row=document.createElement('div');row.className='sp-row';
   row.setAttribute('role','listitem');row.setAttribute('aria-setsize',entries.length);row.setAttribute('aria-posinset',pos+1);
   const main=document.createElement('button');main.className='sp-song';
   main.innerHTML='<img alt="" loading="lazy"><span><strong></strong><small></small></span><small></small>';
   const image=main.firstChild;image.song=p;image.src=covers.get(p)||placeholder;
   if(!pics.has(p))pics.set(p,new Set());pics.get(p).add(image);
   if(observer)observer.observe(image);else read(p);
   main.querySelector('strong').textContent=p.title;
   main.querySelector('small').textContent=artist(p);
   main.lastChild.textContent=time(api.duration(p));
   main.onclick=()=>{
    if(tab!==2){
     const selection=entries.map(e=>e.song);
     const changed=selection.length!==queue.length||selection.some((song,i)=>song!==queue[i]);
     queue=selection;index=queue.indexOf(p);
     if(changed)invalidateNext();
     if(shuffle){queue.splice(index,1);queue.unshift(p);index=0;shuffle=false;random.click()}
    }else index=i;
    if(p===current&&url){invalidateNext();toggle();highlightCurrent();sync();preload()}
    else start(p);
   };
   const queueAction=tab===2?action('close','Quitar de la cola',()=>{
    queue.splice(i,1);if(i<index)index--;invalidateNext();drawList();preload();
   }):action('queue','Reproducir a continuación',()=>{
    const old=queue.indexOf(p,index+1);if(old>=0)queue.splice(old,1);
    queue.splice(index+1,0,p);updateCount();status.textContent='A continuación · '+p.title;invalidateNext();preload();
   });
   rows.set(key,{row,main,queueAction});
   row.append(main,action('edit','Editar carátula de '+p.title,()=>edit(p)),queueAction);
   return row;
 }
 // A single native media resource can cross song boundaries even while the
 // browser freezes the page. Only join PCM with identical sample formats.
 let batch=[],part=0,revision=0,ready=null;
 // Native media can remain logically playing with a stalled timeline after
 // iOS suspends the page. Detect only in the foreground: the background
 // mode intentionally allows the browser to freeze JS while music continues.
 let mediaClock=null,mediaNeedsReload=false,playAttempt=0,mediaTimer=0;
 function mediaStalled(){
  if(!dialog.open||document.hidden||loading||!url||audio.paused||audio.ended||audio.seeking){mediaClock=null;return false;}
  const stamp=performance.now(),at=audio.currentTime;
  if(!mediaClock||Math.abs(at-mediaClock.at)>=.02){mediaClock={at,stamp};return false;}
  return stamp-mediaClock.stamp>=2200;
 }
 function recoverableMediaFailure(message){
  hideLoad();playAttempt++;mediaNeedsReload=true;mediaClock=null;
  try{audio.pause()}catch{}
  session(false);sync();status.textContent=message;
 }
 function watchMediaClock(){
  if(mediaStalled())recoverableMediaFailure('Audio interrumpido · pulsa ▶ para continuar.');
 }
 function reloadMediaAtPosition(){
  const at=Math.max(0,Number(audio.currentTime)||0);
  audio.pause();audio.src=url;audio.load();
  // HTMLMediaElement stores currentTime as the default start position while
  // metadata is loading. Keep the queue offset, including joined songs.
  try{audio.currentTime=at}catch{const token=version;audio.addEventListener('loadedmetadata',()=>{if(version===token)try{audio.currentTime=at}catch{}},{once:true});}
  mediaClock=null;mediaNeedsReload=false;
 }
 async function boundedMediaPlay(){
  let timer;
  try{return await Promise.race([Promise.resolve(audio.play()).then(()=>true),new Promise(resolve=>{timer=setTimeout(()=>resolve(false),2200)})]);}
  finally{clearTimeout(timer);}
 }
 const localTime=()=>Math.max(0,audio.currentTime-(batch[part]?.start||0));
 function seekLocal(t){
  const piece=batch[part];if(piece)audio.currentTime=piece.start+clamp(t,0,piece.duration);
 }
 function selectPart(i){
  index+=i-part;part=i;current=batch[i].song;
  paint(current);read(current);metadata();highlightCurrent();revealCurrent();api.remember(current.id);sync();
 }
 function position(){
  const item=batch[part];
  if(item&&part+1<batch.length&&audio.currentTime>=batch[part+1].start)return selectPart(part+1);
  const length=item?.duration,t=localTime();refreshLyrics();
  const disabled=!url||!length;
  if(seek.disabled!==disabled)seek.disabled=disabled;
  seek.value=disabled?0:1000*t/length;
  const elapsed=$('.sp-time span'),total=$('.sp-time span:last-child');
  const label=time(t),duration=time(disabled?api.duration(current):length);
  if(elapsed.textContent!==label)elapsed.textContent=label;
  if(total.textContent!==duration)total.textContent=duration;
  if(media&&active&&!seek.disabled)try{media.setPositionState({duration:length,playbackRate:1,position:Math.min(length,t)})}catch{}
 }
 function sync(){
  updateCount();
  $('.sp-info strong').textContent=current.title;$('.sp-info span').textContent=artist(current);
  favorite.setAttribute('aria-pressed',String(api.favorites().includes(current.id)));
  play.innerHTML=icon(audio.paused?'play':'pause');play.disabled=loading;
  play.title=loading?'Cargando audio…':audio.paused?'Reproducir':'Pausa';play.setAttribute('aria-label',play.title);
  prev.disabled=next.disabled=queue.length<2;
  if(media&&active)media.playbackState=audio.paused?'paused':'playing';
  position();runLyrics();
 }
 function prefsKey(){const x=window.PracticaOutput.get();return JSON.stringify(x);}
 function invalidateNext(){
  revision++;if(preparedProgress)preparedProgress.notify=null;preparedProgress=null;prepared=null;preparedFor=null;preparedPrefs=null;pendingNext=null;ready=null;
  if(!loading&&url&&batch.length>1&&(repeat===2||batch.slice(part).some((r,i)=>queue[index+i]!==r.song))){
   // Queue edits must take effect even if the old ending is already buffered.
   const t=localTime(),playing=!audio.paused,item=batch[part];
   install({rows:[{...item,start:0}],blob:item.blob});seekLocal(t);
   if(playing)resume();
  }
 }
 const MiB=1024*1024;
 const queueBudget=(navigator.deviceMemory||4)<=4?80*MiB:112*MiB;
 const reserved=()=>batch.reduce((total,row)=>total+row.blob.size,0);
 async function buildBatch(p,at,valid,rev,background=false,onFirst,onProgress){
  const rows=[];let seconds=0,header,bps,bytes=0;
  // Bundle short exercises for frozen-page transitions. For full songs
  // start with the requested WAV and build the queue after "playing".
  const short=s=>s&&!s.arcadeMidiNative&&api.duration(s)>0&&api.duration(s)<=25;
  const limit=background?4:short(p)&&short(queue[at+1])?2:1;
  // The requested song remains the main load. For short gapless batches,
  // reserve the last portion for the already-existing optional next song.
  const split=!background&&limit===2 ? .82 : .97;
  const available=Math.min(72*MiB,queueBudget-reserved());
  for(let i=0;i<limit;i++){
   const song=i?queue[at+i]:p;
   if(i&&(!song||repeat===2||rev!==revision||seconds+(api.duration(song)||0)>720))break;
   try{
    const budget=i||background?{bytes:available-bytes,seconds:720-seconds,
     rate:header?.getUint32(24,true),channels:header?.getUint16(22,true)}:null;
    if(budget&&((api.duration(song)||0)*32000>budget.bytes||budget.bytes<=44))break;
    const report=(!background||i===0)&&onProgress?(fraction,phase,known)=>{
     const offset=i?split:0,span=i ? .97-split : split;
     onProgress(offset+span*fraction,i?'Escucha continua · '+phase:phase,known);
    }:undefined;
    const blob=await prepareOne(api,song,()=>valid()&&(!i||rev===revision),budget,report);
    if(!valid())return;
    if(!blob)break;
    const h=new DataView(await blob.slice(0,44).arrayBuffer()),rate=h.getUint32(28,true);
    if(i&&(revision!==rev||repeat===2||bps!==rate||header.getUint32(24,true)!==h.getUint32(24,true)||bytes+blob.size>72*1024*1024))break;
    const duration=(blob.size-44)/rate;
    if(i&&seconds+duration>720)break;
    header=h;bps=rate;
    rows.push({song,blob,start:seconds,duration});seconds+=duration;bytes+=blob.size-44;
    if(!i&&onFirst){
     onFirst({rows:rows.slice(),blob});
     // Let an explicit skip take priority over subsequent queue renders.
     await Promise.resolve();
     if(!valid())return;
    }
   }catch(e){if(!rows.length)throw e;break}
  }
  if(!valid())return;
  if(!rows.length)return;
  if(rows.length===1||revision!==rev||repeat===2)return {rows:rows.slice(0,1),blob:rows[0].blob};
  header.setUint32(4,36+bytes,true);header.setUint32(40,bytes,true);
  return {rows,blob:new Blob([header,...rows.map(r=>r.blob.slice(44))],{type:'audio/wav'})};
 }
 function install(data){
  const old=url;playAttempt++;mediaClock=null;mediaNeedsReload=false;batch=data.rows;part=0;url=URL.createObjectURL(data.blob);audio.src=url;
  if(old)URL.revokeObjectURL(old);
 }
 function preload(){
  const after=index+batch.length-part,at=after<queue.length?after:0;
  const p=queue[after]||(repeat===1?queue[0]:null);
  if(!p||p===preparedFor||audio.paused||repeat===2||api.duration(p)>900)return;
  preparedFor=p;preparedPrefs=prefsKey();const token={};pendingNext=token;
  const valid=()=>dialog.open&&token===pendingNext&&preparedPrefs===prefsKey();
  const state=preparedProgress={latest:[0,'Esperando el motor de audio',false],notify:null};
  // A foreground request may adopt this ongoing work. It receives real
  // progress from the first song without exposing speculative queue updates.
  const progress=(...data)=>{if(valid()){state.latest=data;state.notify?.(...data)}};
  // A tap on Next should not wait for all four prefetched songs.
  prepared=new Promise(resolve=>{
   buildBatch(p,at,valid,revision,true,resolve,progress).then(data=>{
    if(valid()&&data)ready=data;
    resolve(null);
   },()=>resolve(null));
  });
 }
 async function resume(){
  if(loading)return;
  if(!url)return start(current);
  if(mediaNeedsReload)reloadMediaAtPosition();
  if(audio.ended)seekLocal(0);
  const token=version,attempt=++playAttempt;
  const valid=()=>dialog.open&&version===token&&playAttempt===attempt;
  try{
   session(true); // play() executes during the trusted tap, including reloads
   const activated=await boundedMediaPlay();
   if(!valid())return;
   if(!activated){if(!document.hidden||audio.paused)recoverableMediaFailure('Audio interrumpido · pulsa ▶ para continuar.');}
   else {readyLoad();if(!document.hidden){mediaClock={at:audio.currentTime,stamp:performance.now()};watchMediaClock();}}
  }catch(e){if(valid()&&e.name!=='AbortError'){readyLoad();if(loadJob&&!loadJob.finished)hideLoad();session(false);sync();status.textContent='Audio preparado. Pulsa ▶ para empezar.'}}
 }
 function toggle(){if(!loading){if(audio.paused||mediaNeedsReload)resume();else if(mediaStalled()){mediaNeedsReload=true;resume()}else{hideLoad();playAttempt++;audio.pause()}}}
 function step(delta){
  if(!queue.length)return;
  if(batch[part+delta]&&queue[index+delta]===batch[part+delta].song){
   const target=part+delta;audio.currentTime=batch[target].start;selectPart(target);
   if(audio.paused)resume();return;
  }
  index=(index+delta+queue.length)%queue.length;start(queue[index]);
 }
 function previous(){if(localTime()>3)seekLocal(0);else step(-1)}
 function clearAudio(){
  playAttempt++;mediaClock=null;mediaNeedsReload=false;batch=[];part=0;audio.pause();audio.removeAttribute('src');audio.load();
  if(url)URL.revokeObjectURL(url);url='';
 }
 async function start(p){
  const cached=p===preparedFor&&preparedPrefs===prefsKey()?prepared:null,cachedProgress=cached?preparedProgress:null,token=++version,valid=()=>dialog.open&&version===token;
  current=p;loading=true;active=true;
  if(!cached){invalidateNext();clearAudio()}else if(!ready)clearAudio();
  status.textContent='';beginLoad(token);
  const progress=(...data)=>{if(valid())updateLoad(token,...data)};
  if(cachedProgress){cachedProgress.notify=progress;progress(...cachedProgress.latest)}
  paint(p);read(p);metadata();highlightCurrent();revealCurrent();sync();
  try{
   let data=cached?(ready||await cached):null;
   if(!valid())return;
   invalidateNext();
   // The next title alone cannot identify a batch after filtering or reordering.
   if(data&&data.rows.some((r,i)=>queue[index+i]!==r.song))data=null;
   if(!data){if(url)clearAudio();data=await buildBatch(p,index,valid,revision,false,null,progress)}
   if(!valid())return;
   if(!data?.blob)throw Error('No se pudo preparar la canción.');
   progress(.98,'Abriendo audio',false);
   install(data);loading=false;sync();api.remember(p.id);readyLoad();await resume();
  }catch(e){if(valid()){hideLoad(token);loading=false;sync();status.textContent=e.message||'No se pudo preparar la canción.'}}
  finally{if(cachedProgress&&cachedProgress.notify===progress)cachedProgress.notify=null}
 }
 audio.ontimeupdate=audio.ondurationchange=audio.onseeked=position;
 audio.onloadeddata=audio.oncanplay=readyLoad;
 audio.onplaying=()=>{if(!dialog.open||audio.paused||loading)return;readyLoad();mediaClock=null;mediaNeedsReload=false;status.textContent=window.PracticaOutput?.get?.().volume===0?'El volumen de Práctica está a cero.':'';metadata();sync();preload()};
 audio.onpause=()=>{mediaClock=null;if(dialog.open&&audio.paused&&!audio.ended){session(false);sync()}};
 audio.onerror=()=>{if(dialog.open&&url){hideLoad();status.textContent='No se pudo leer el audio.';sync()}};
 audio.onended=()=>{if(!audio.ended||loading)return;position();if(index+1<queue.length||repeat===1)step(1);else{session(false);status.textContent='Fin de la cola';sync()}};
 seek.oninput=()=>{if(!seek.disabled)seekLocal(batch[part].duration*seek.value/1000)};
 if(media){
  Object.assign(handlers,{play:resume,pause:()=>{if(loading)cancelLoad();else{hideLoad();playAttempt++;audio.pause()}},previoustrack:previous,nexttrack:()=>step(1),seekto:e=>{if(Number.isFinite(audio.duration))seekLocal(e.seekTime)}});
  for(const [name,fn] of Object.entries(handlers))try{media.setActionHandler(name,fn)}catch{}
 }
 const reconcile=()=>{mediaClock=null;if(dialog.open&&!document.hidden&&url&&!loading){readyLoad();position();sync();watchMediaClock();preload();if(audio.ended&&(index+1<queue.length||repeat===1))step(1)}};
 mediaTimer=setInterval(watchMediaClock,250);
 window.addEventListener('pageshow',reconcile);
 document.addEventListener('visibilitychange',reconcile);
 dialog.onclose=()=>{
  window.removeEventListener('pageshow',reconcile);
  portrait.removeEventListener('change',adaptCover);
  sizeObserver?.disconnect();window.removeEventListener('resize',resizeList);if(frame)cancelAnimationFrame(frame);
  document.removeEventListener('visibilitychange',reconcile);
  hideLoad();version++;clearInterval(mediaTimer);stopLyricFrame();karaoke?.destroy();observer?.disconnect();invalidateNext();active=false;clearAudio();session(false);
  if(media){for(const name of Object.keys(handlers))try{media.setActionHandler(name,null)}catch{}
   media.metadata=null;media.playbackState='none';try{media.setPositionState()}catch{}}
  dialog.remove();api.close();
 };
 dialog.showModal();sync();drawList();paint(current);read(current);
 if(api.current)start(current);else status.textContent='Elige una canción para escucharla.';
}
window.PracticaSimple={open,audioStorage};
})();
