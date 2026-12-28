/* Private, local recital archive. Captures keyboard edges or opt-in microphone audio,
 * never inferred score pitches as actual input. Shared timeline = audio clock of session.
 * The recording and backing snapshots make playback independent of later score edits.
 */
(function(root){
'use strict';
const FORMAT='practica-recital-recording',VERSION=1,DB='practica-recital-recordings',MAX_TIME=30*60*1000,MAX_AUDIO=24*1024*1024,MAX_EVENTS=50000,MAX_ROWS=200,MAX_LIBRARY_AUDIO=80*1024*1024;
const valid=(x,m='Interpretación no válida.')=>{if(!x)throw Error(m)},obj=x=>x&&typeof x==='object'&&!Array.isArray(x),int=(x,a,b)=>Number.isInteger(x)&&x>=a&&x<=b,num=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b,txt=(x,n)=>typeof x==='string'&&x.length<=n,uid=()=>root.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2),clone=x=>JSON.parse(JSON.stringify(x));
const isMime=m=>typeof m==='string'&&/^(audio\/|video\/)?(webm|ogg|mp4|wav|mpeg|x-m4a|aac)(?:\s*;[^<>]{0,80})?$/i.test(m);
function validate(r){
 valid(obj(r)&&r.format===FORMAT&&r.version===VERSION&&txt(r.id,100)&&r.id.length&&txt(r.profileId,100)&&r.profileId.length&&txt(r.title,160)&&(!r.performer||txt(r.performer,100))&&txt(r.pieceId,200)&&txt(r.instrument,100)&&['touch','midi','mic'].includes(r.input)&&Number.isFinite(r.createdAt)&&num(r.durationMs,0,MAX_TIME)&&typeof r.complete==='boolean'&&typeof r.truncated==='boolean');
 if(r.timing){valid(obj(r.timing)&&Array.isArray(r.timing.tempos)&&r.timing.tempos.length>0&&r.timing.tempos.length<=10000&&r.timing.tempos.every((t,i,all)=>obj(t)&&num(t.beat,0,100000)&&num(t.startMs,0,MAX_TIME)&&num(t.bpm,5,1000)&&(!i||t.beat>all[i-1].beat&&t.startMs>all[i-1].startMs))&&r.timing.tempos[0].beat===0&&r.timing.tempos[0].startMs===0);}
 valid(Array.isArray(r.notes)&&r.notes.length<=MAX_EVENTS&&Array.isArray(r.pedal)&&r.pedal.length<=MAX_EVENTS&&Array.isArray(r.backing)&&r.backing.length<=MAX_EVENTS&&Array.isArray(r.reference)&&r.reference.length<=MAX_EVENTS);
 for(const n of r.notes)valid(obj(n)&&int(n.midi,0,127)&&num(n.startMs,0,r.durationMs)&&num(n.endMs,n.startMs,r.durationMs)&&typeof n.releaseKnown==='boolean'&&(r.input==='midi'?int(n.channel,0,15)&&int(n.velocity,1,127)&&(n.releaseVelocity===null||int(n.releaseVelocity,0,127)):n.channel===null&&n.velocity===null&&n.releaseVelocity===null));
 for(const n of r.pedal)valid(r.input==='midi'&&obj(n)&&int(n.channel,0,15)&&int(n.value,0,127)&&num(n.atMs,0,r.durationMs));
 for(const n of [...r.backing,...r.reference])valid(obj(n)&&int(n.midi,0,127)&&num(n.startMs,0,MAX_TIME)&&num(n.endMs,n.startMs,MAX_TIME)&&txt(n.timbre,100));
 for(const n of r.backing)if(n.ensemble!==undefined)valid(n.ensemble===true&&typeof n.percussion==='boolean'&&int(n.volume,0,100)&&txt(n.trackId,512)&&num(n.velocity,1,127),'Pista de acompañamiento no válida.');
 valid(r.input!=='mic'||!r.notes.length&&!r.pedal.length,'Una grabación de micrófono no contiene notas MIDI inventadas.');
 if(r.scorePart!=null)valid(int(r.scorePart,0,1024));if(r.scoreTranspose!=null)valid(int(r.scoreTranspose,-48,48));if(r.scoreHand!=null)valid(['right','left'].includes(r.scoreHand));if(r.referenceHz!=null)valid(num(r.referenceHz,400,480));
 if(r.feedback!=null){valid(Array.isArray(r.feedback)&&r.feedback.length<=MAX_EVENTS);for(const e of r.feedback)valid(obj(e)&&int(e.index,0,MAX_EVENTS)&&num(e.beat,0,100000)&&int(e.midi,0,127)&&[null,1,2].includes(e.staff??null)&&['hit','miss','corrected','timing'].includes(e.value)&&txt(e.label,180));}
 if(r.trace!=null){valid(Array.isArray(r.trace)&&r.trace.length<=18000);let last=-1;for(const t of r.trace){valid(obj(t)&&num(t.tMs,0,r.durationMs)&&t.tMs>=last&&int(t.midi,0,127)&&num(t.cents,-100,100)&&num(t.confidence,0,1));last=t.tMs;}}
 const detected=r.detected||[];valid(Array.isArray(detected)&&detected.length<=MAX_EVENTS&&(!detected.length||r.input==='mic'));for(const n of detected)valid(obj(n)&&int(n.midi,0,127)&&num(n.startMs,0,r.durationMs)&&(n.endMs===null||num(n.endMs,n.startMs,r.durationMs))&&num(n.observedUntilMs,n.startMs,r.durationMs)&&(n.cents===null||num(n.cents,-1200,1200))&&(n.confidence===null||num(n.confidence,0,1))&&typeof n.freshAttack==='boolean'&&typeof n.uncertain==='boolean');
 if(r.audio){valid(r.input==='mic'&&obj(r.audio)&&isMime(r.audio.mime)&&num(r.audio.startMs,-120000,MAX_TIME)&&r.audio.blob instanceof Blob&&r.audio.blob.size>0&&r.audio.blob.size<=MAX_AUDIO,'Audio no válido.')}
 valid(r.notes.length||r.audio||r.pedal.length||detected.length,'No hay interpretación que guardar.');return r;
}
function makeCapture({profileId,pieceId,title,performer='',composer='',subtitle='',instrument,input,start,reference,backing,timing,scorePart=null,scoreTranspose=0,scoreHand=null,referenceHz=440,now,stream=null,recordAudio=false,Recorder=root.MediaRecorder}){
 const held=new Map(),notes=[],pedal=[],detected=[],micHeld=new Map(),trace=[];let closed=false,truncated=false,audioError='',recorder=null,audioStarted=null,parts=[],bytes=0,audioReady=null,finishAudio=null;
 const time=t=>Math.max(0,Math.min(MAX_TIME,(t-start)*1000)),limit=t=>{if((t-start)*1000>MAX_TIME||notes.length+held.size+pedal.length>=MAX_EVENTS){truncated=true;return true}return false};
 const readTime=t=>Number.isFinite(t)?t:now();
 const end=(tag,t,velocity=null,known=true)=>{const n=held.get(tag);if(!n)return;held.delete(tag);n.endMs=Math.max(n.startMs,time(readTime(t)));n.releaseKnown=known;n.releaseVelocity=Number.isInteger(velocity)&&input==='midi'?velocity:null;notes.push(n)};
 function on(m,t,tag,velocity=null){if(closed||input==='mic'||!Number.isInteger(m)||m<0||m>127||t<start||limit(t))return;end(tag,t,null,false);const channel=input==='midi'?Number(String(tag).split(':')[1]):null;if(input==='midi'&&(!int(channel,0,15)||!int(velocity,1,127)))return;held.set(tag,{midi:m,channel,velocity:input==='midi'?velocity:null,releaseVelocity:null,startMs:time(t),endMs:time(t),releaseKnown:false})}
 function off(t,tag,v=null){if(!closed)end(tag,t,v)}
 function measuredOff(m,t,meta={}){const n=micHeld.get(m);if(!n)return;micHeld.delete(m);const at=Math.max(n.startMs,time(t)),values=n.values.sort((a,b)=>a-b),confidence=n.samples?Math.min(1,n.conf/n.samples):null;delete n.values;delete n.samples;delete n.conf;detected.push({...n,observedUntilMs:at,endMs:meta.evidence==='acoustic'?at:null,cents:values.length?values[Math.floor(values.length/2)]:null,confidence,releaseReason:typeof meta.reason==='string'?meta.reason.slice(0,60):null,uncertain:meta.evidence!=='acoustic'||!n.freshAttack||confidence===null||confidence<.9});}
 function measuredOn(m,t,meta={}){if(closed||input!=='mic'||!int(m,0,127)||!Number.isFinite(t)||t<start||detected.length>=MAX_EVENTS)return;measuredOff(m,t);micHeld.set(m,{midi:m,startMs:time(t),freshAttack:meta.freshAttack===true,values:[],samples:0,conf:0});}
 function measuredReading(r){if(closed||input!=='mic'||!r)return;if(instrument==='voice'&&trace.length<18000&&Number.isFinite(r.at)&&r.at>=start&&num(r.cents,-100,100)&&int(r.midi,0,127)&&num(r.confidence,0,1)&&(!trace.length||time(r.at)>=trace.at(-1).tMs))trace.push({tMs:time(r.at),midi:r.midi,cents:r.cents,confidence:r.confidence});const n=micHeld.get(r.midi);if(!n||!num(r.confidence,0,1))return;n.samples++;n.conf+=r.confidence;if(n.values.length<256&&num(r.cents,-1200,1200)&&r.confidence>=.75)n.values.push(r.cents);}
 function control(channel,number,value,t){if(!closed&&input==='midi'&&number===64&&int(channel,0,15)&&int(value,0,127)&&!limit(t))pedal.push({channel,value,atMs:time(t)})}
 // Recorder attaches only to the already-authorized capture stream, never asks
 // for another permission. Count-in offset is retained so it can be trimmed
 // precisely at the logical start of the piece, subject to encoder latency.
 if(input==='mic'&&recordAudio)try{
  if(!stream||!Recorder)throw Error('Este navegador no puede grabar audio comprimido.');
  const preferred=['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4','audio/webm'].find(t=>Recorder.isTypeSupported?.(t));
  recorder=preferred?new Recorder(stream,{mimeType:preferred}):new Recorder(stream);
  audioReady=new Promise(resolve=>{finishAudio=resolve});
  recorder.onstart=()=>{audioStarted=(now()-start)*1000;};
  recorder.ondataavailable=e=>{if(closed&&discarded)return;if(e.data.size){if(bytes+e.data.size>MAX_AUDIO){truncated=true;audioError='La grabación supera el tamaño máximo; se ha conservado la parte disponible.';try{if(recorder.state!=='inactive')recorder.stop()}catch{}return}parts.push(e.data);bytes+=e.data.size;}if((now()-start)*1000>MAX_TIME){truncated=true;try{if(recorder.state!=='inactive')recorder.stop()}catch{}}};
  recorder.onerror=()=>{audioError='El grabador de este navegador dejó de funcionar.';finishAudio(null)};
  recorder.onstop=()=>{const mime=recorder.mimeType||parts[0]?.type;if(!bytes||!isMime(mime)){finishAudio(null);return}finishAudio({mime,blob:new Blob(parts,{type:mime}),startMs:audioStarted??0})};
  recorder.start(500);
 }catch(e){audioError=e.message||'No se pudo iniciar la grabación de audio.';finishAudio?.(null)}
 let discarded=false;
 async function finish(t,complete=true){if(closed)return null;closed=true;const cutoff=time(readTime(t));for(const tag of held.keys())end(tag,t,null,false);for(const m of micHeld.keys())measuredOff(m,t);
  if(recorder&&recorder.state!=='inactive')try{recorder.stop()}catch{finishAudio?.(null)}
  let recorded=null;if(audioReady){let timeout;try{recorded=await Promise.race([audioReady,new Promise(resolve=>{timeout=setTimeout(()=>resolve(null),3000)})])}finally{clearTimeout(timeout)}}
  if(!notes.length&&!pedal.length&&!recorded&&!detected.length){if(audioError)throw Error(audioError);return null}
  const trim=arr=>arr.filter(n=>n.startMs<cutoff).map(n=>({...n,endMs:Math.min(cutoff,n.endMs)}));
  return validate({format:FORMAT,version:VERSION,id:uid(),profileId,pieceId,title:String(title).slice(0,160),performer:String(performer).slice(0,100),composer:String(composer).slice(0,100),subtitle:String(subtitle).slice(0,140),scorePart,scoreTranspose,scoreHand,referenceHz,instrument,input,createdAt:Date.now(),durationMs:cutoff,complete:!!complete,truncated:!!truncated||!!audioError,
   timing,trace:trace.filter(p=>p.tMs<=cutoff),detected:detected.filter(n=>n.startMs<=cutoff).map(n=>({...n,endMs:n.endMs===null?null:Math.min(cutoff,n.endMs),observedUntilMs:Math.min(cutoff,n.observedUntilMs)})),notes:notes.filter(n=>n.startMs<=cutoff).map(n=>({...n,endMs:Math.min(cutoff,n.endMs),releaseKnown:n.releaseKnown&&n.endMs<=cutoff})).sort((a,b)=>a.startMs-b.startMs),pedal:pedal.filter(n=>n.atMs<=cutoff).sort((a,b)=>a.atMs-b.atMs),backing:trim(backing),reference:trim(reference),audio:recorded});
 }
 function discard(){if(closed)return;closed=true;discarded=true;held.clear();parts=[];if(recorder?.state!=='inactive')try{recorder.stop()}catch{}}
 return {on,off,control,measuredOn,measuredOff,measuredReading,finish,discard,get warning(){return audioError}};
}
function database(idb=root.indexedDB){return new Promise((res,rej)=>{const r=idb.open(DB,1);r.onupgradeneeded=()=>r.result.createObjectStore('takes',{keyPath:'id'});r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);r.onblocked=()=>rej(Error('Cierra otras pestañas de Práctica.'))})}
async function tx(action,mode='readonly',idb=root.indexedDB){const d=await database(idb);try{return await new Promise((res,rej)=>{const t=d.transaction('takes',mode),store=t.objectStore('takes');let result;try{result=action(store,t)}catch(e){try{t.abort()}catch{}rej(e);return}t.oncomplete=()=>res(result?.result);t.onerror=t.onabort=()=>rej(t.error||Error('No se pudo guardar la interpretación. Comprueba el espacio disponible.'))})}finally{d.close()}}
const serialize=async r=>{validate(r);if(!r.audio)return r;const {blob,...meta}=r.audio;return {...r,audio:{...meta,bytes:new Uint8Array(await blob.arrayBuffer())}}};
const deserialize=r=>{if(!r.audio||r.audio.blob instanceof Blob)return validate(r);const {bytes,...meta}=r.audio;valid(bytes instanceof Uint8Array&&bytes.byteLength<=MAX_AUDIO,'Audio guardado no válido.');return validate({...r,audio:{...meta,blob:new Blob([bytes],{type:meta.mime})}})};
async function list(idb){const rows=await tx(s=>s.getAll(),'readonly',idb);return rows.map(deserialize)}
async function save(r,idb){const stored=await serialize(r);const d=await database(idb);try{await new Promise((res,rej)=>{const t=d.transaction('takes','readwrite'),s=t.objectStore('takes'),c=s.getAll();c.onsuccess=()=>{if(c.result.length>=MAX_ROWS||c.result.reduce((n,x)=>n+(x.audio?.bytes?.byteLength||x.audio?.blob?.size||0),r.audio?.blob?.size||0)>MAX_LIBRARY_AUDIO){t.abort();return} s.add(stored)};t.oncomplete=res;t.onerror=t.onabort=()=>rej(t.error||Error('Límite de interpretaciones o almacenamiento alcanzado. Guarda una copia y libera espacio.'))})}finally{d.close()}}
const remove=(id,idb)=>tx(s=>s.delete(id),'readwrite',idb);
async function replaceAll(rows,idb){valid(Array.isArray(rows)&&rows.length<=MAX_ROWS&&new Set(rows.map(r=>r.id)).size===rows.length);rows.forEach(validate);valid(rows.reduce((n,x)=>n+(x.audio?.blob?.size||0),0)<=MAX_LIBRARY_AUDIO,'La biblioteca de audio supera 80 MB.');const stored=await Promise.all(rows.map(serialize));await tx(s=>{s.clear();stored.forEach(r=>s.add(r))},'readwrite',idb)}
function base64(bytes){let text='';for(let i=0;i<bytes.length;i+=16384)text+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(text)}
async function exportState(idb){return Promise.all((await list(idb)).map(async r=>{const out={...r,audio:null};if(r.audio){const {blob,...meta}=r.audio;out.audio={...meta,base64:base64(new Uint8Array(await blob.arrayBuffer()))}}return out}))}
function decodeState(rows){valid(Array.isArray(rows)&&rows.length<=MAX_ROWS&&new Set(rows.map(r=>r.id)).size===rows.length);valid(rows.reduce((n,r)=>n+(typeof r.audio?.base64==='string'?r.audio.base64.length:0),0)<=Math.ceil(MAX_LIBRARY_AUDIO/3)*4+MAX_ROWS*4,'La biblioteca de audio supera 80 MB.');return rows.map(r=>{let audio=null;if(r.audio){const a=r.audio;valid(txt(a.base64,Math.ceil(MAX_AUDIO/3)*4)&&a.base64.length%4===0&&/^[A-Za-z0-9+/]*={0,2}$/.test(a.base64)&&isMime(a.mime));const bytes=Uint8Array.from(atob(a.base64),c=>c.charCodeAt(0));audio={mime:a.mime,startMs:a.startMs,blob:new Blob([bytes],{type:a.mime})}}return validate({...r,audio})})}
const restoreState=(rows,idb)=>replaceAll(decodeState(rows),idb);
function mergeState(current,incoming){const m=new Map(current.map(r=>[r.id,r]));for(const r of incoming){if(m.has(r.id)&&JSON.stringify(m.get(r.id))!==JSON.stringify(r))throw Error('Conflicto en una interpretación. No se han cambiado tus datos.');m.set(r.id,r)}const rows=[...m.values()];decodeState(rows);return rows}
// Return physical note releases extended by the recorded sustain pedal (if any).
function playbackNotes(r){const byChannel=new Map(),upByChannel=new Map(),byPitch=new Map(),after=(rows,key,t)=>{let a=0,b=rows.length;while(a<b){const m=(a+b)>>>1;if(rows[m][key]<=t)a=m+1;else b=m}return a};
 for(const p of r.pedal){if(!byChannel.has(p.channel))byChannel.set(p.channel,[]);byChannel.get(p.channel).push(p);if(p.value<64){if(!upByChannel.has(p.channel))upByChannel.set(p.channel,[]);upByChannel.get(p.channel).push(p)}}for(const n of r.notes){const k=n.channel+':'+n.midi;if(!byPitch.has(k))byPitch.set(k,[]);byPitch.get(k).push(n)}
 for(const m of [byChannel,upByChannel])for(const v of m.values())v.sort((a,b)=>a.atMs-b.atMs);for(const v of byPitch.values())v.sort((a,b)=>a.startMs-b.startMs);
 return r.notes.map(n=>{if(n.channel===null)return n;const controls=byChannel.get(n.channel)||[],prior=controls[after(controls,'atMs',n.endMs)-1];if(!prior||prior.value<64)return n;const up=upByChannel.get(n.channel)||[],same=byPitch.get(n.channel+':'+n.midi)||[],release=up[after(up,'atMs',n.endMs)],reattack=same[after(same,'startMs',n.endMs)];return {...n,endMs:Math.min(release?.atMs??r.durationMs,reattack?.startMs??r.durationMs)}})}

function quantizedCopy(r,step=.25){
 validate(r);valid(r.timing?.tempos?.length&&[.25,.5,1].includes(step),'No hay referencia de tempo para cuantizar.');
 const ts=r.timing.tempos,last=(key,v)=>ts.findLast(t=>t[key]<=v)||ts[0];
 const beat=ms=>{const t=last('startMs',ms);return t.beat+(ms-t.startMs)*t.bpm/60000};
 const ms=b=>{const t=last('beat',b);return t.startMs+(b-t.beat)*60000/t.bpm};
 const snap=t=>Math.max(0,Math.min(r.durationMs,ms(Math.round(beat(t)/step)*step)));
 let notes=r.notes.map(n=>({...n,startMs:snap(n.startMs),endMs:snap(n.endMs)}));
 for(let i=0;i<notes.length;i++){const n=notes[i],original=r.notes[i];if(n.endMs<=n.startMs){n.endMs=Math.min(r.durationMs,ms(beat(n.startMs)+step));if(n.endMs<=n.startMs){n.startMs=original.startMs;n.endMs=original.endMs}}}
 // Repeated same-pitch events remain distinct; if the selected grid would
 // collapse two repetitions retain their original times rather than invent notes.
 const lastByPitch=new Map();for(let i=0;i<notes.length;i++){const n=notes[i],key=n.channel+':'+n.midi,j=lastByPitch.get(key);if(j!==undefined&&notes[j].endMs>=n.startMs&&r.notes[j].endMs<=r.notes[i].startMs){notes[j]={...r.notes[j]};notes[i]={...r.notes[i]}}lastByPitch.set(key,i)}
 notes.sort((a,b)=>a.startMs-b.startMs);
 const detected=(r.detected||[]).map(n=>{if(n.uncertain||n.endMs===null)return n;const a=snap(n.startMs),b=snap(n.endMs);return b>a?{...n,startMs:a,endMs:b,observedUntilMs:Math.max(n.observedUntilMs,b)}:n});return validate({...clone({...r,audio:null}),id:uid(),title:(r.title+' · copia cuantizada').slice(0,160),createdAt:Date.now(),derivedFrom:r.id,quantizeStep:step,feedback:[],notes,detected});
}
// Standard MIDI with tempo changes; only reliable detected durations are exported.
function toMidi(r){
 validate(r);const ppq=960,ts=r.timing?.tempos||[{beat:0,startMs:0,bpm:120}],track=[],ev=[];
 const tick=ms=>{const t=ts.findLast(t=>t.startMs<=ms)||ts[0];return Math.max(0,Math.round((t.beat+(ms-t.startMs)*t.bpm/60000)*ppq))};
 for(const t of ts){const micros=Math.max(1,Math.min(16777215,Math.round(60000000/t.bpm)));ev.push([Math.round(t.beat*ppq),-1,[255,81,3,micros>>16&255,micros>>8&255,micros&255]])}
 for(const n of (r.input==='mic'?(r.detected||[]).filter(n=>!n.uncertain&&n.endMs!==null):r.notes)){
  const start=tick(n.startMs),end=Math.max(start+1,tick(n.endMs)),ch=n.channel??0;
  ev.push([start,2,[144|ch,n.midi,n.velocity??64]],[end,0,[128|ch,n.midi,n.releaseVelocity??0]]);
 }
 for(const p of r.pedal)ev.push([tick(p.atMs),1,[176|p.channel,64,p.value]]);
 valid(ev.some(e=>e[1]===2),'No hay notas con duración suficientemente fiable para exportar a MIDI.');
 const vlq=x=>{const bytes=[x&127];while((x>>>=7))bytes.unshift((x&127)|128);return bytes};
 ev.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);let last=0;for(const [t,,bytes] of ev){track.push(...vlq(t-last),...bytes);last=t}track.push(0,255,47,0);
 const n=track.length;return Uint8Array.from([77,84,104,100,0,0,0,6,0,0,0,1,ppq>>8,ppq&255,77,84,114,107,n>>>24,n>>>16&255,n>>>8&255,n&255,...track]);
}
// Convert only events with verified ends to the existing free-performance
// formats. Never infer a missing release, and retain every CC64 value.
function imitation(r,{piano=root.PracticaPianoFree,wind=root.PracticaWindFree}={}){
 validate(r);valid(r.durationMs<=600000,'El modo libre admite hasta diez minutos. La interpretación original permanece intacta.');
 const duration=r.durationMs/1000,id=uid(),title=r.title.trim().slice(0,120),performer=(r.performer||'Intérprete').trim().slice(0,100);
 if(r.input!=='mic'){
  valid(!!piano?.validate&&!!piano?.hands,'El grabador de piano no está disponible.');
  const usable=r.notes.filter(n=>n.releaseKnown&&n.endMs>n.startMs),omitted=r.notes.length-usable.length;
  valid(usable.length,'No hay notas con final registrado para imitar.');
  const notes=usable.map((n,i)=>({id:'n'+(i+1),midi:n.midi,start:n.startMs/1000,end:n.endMs/1000,velocity:n.velocity,releaseVelocity:n.releaseVelocity,channel:n.channel}));
  const assigned=r.scoreHand?notes.map(n=>({...n,hand:r.scoreHand})):piano.hands(notes);
  const record=piano.validate({format:piano.FORMAT,version:piano.VERSION,id,title,subtitle:(r.subtitle||'').slice(0,140),composer:(r.composer||'').slice(0,100),performer,input:r.input,created:r.createdAt,duration,notes:assigned,pedal:r.pedal.map(e=>({at:e.atMs/1000,channel:e.channel,value:e.value}))});
  return {record,omitted,kind:'piano'};
 }
 valid(wind?.validate,'El grabador monofónico no está disponible.');
 const transpose=r.instrument==='voice'?0:r.scoreTranspose;
 valid(int(transpose,-24,24),'Esta grabación antigua no conserva su transposición escrita. Puedes exportar el MIDI o grabar otra interpretación.');
 const data=(r.detected||[]).filter(n=>!n.uncertain&&n.endMs!==null&&n.endMs>n.startMs&&int(n.midi-transpose,0,127)).sort((a,b)=>a.startMs-b.startMs);
 // A genuine monophonic performance cannot have overlapping measured notes.
 // Refuse the ambiguous export rather than shortening an observed event.
 for(let i=1;i<data.length;i++)valid(data[i].startMs>=data[i-1].endMs-1e-5,'Hay detecciones superpuestas; no se pueden convertir sin inventar sus finales.');
 const omitted=(r.detected||[]).length-data.length;valid(data.length,'No hay detecciones suficientemente fiables con inicio y final medidos.');
 const notes=data.map((n,i)=>({id:'n'+(i+1),midi:n.midi-transpose,start:n.startMs/1000,end:n.endMs/1000,evidence:'acoustic',reason:(n.releaseReason||'observado').slice(0,80)}));
 const trace=r.instrument==='voice'?(r.trace||[]).map(t=>({t:t.tMs/1000,midi:t.midi,cents:t.cents,confidence:t.confidence})):undefined;
 const record=wind.validate({format:wind.FORMAT,version:wind.VERSION,id,title,performer,instrument:r.instrument,transpose,referenceHz:r.referenceHz||440,created:r.createdAt,duration,notes,author:(r.composer||'').slice(0,120),subtitle:(r.subtitle||'').slice(0,120),...(trace?.length?{trace}:{})});
 return {record,omitted,kind:'wind'};
}
const beatAtMs=(r,ms)=>{const a=r.timing?.tempos;valid(a?.length,'La interpretación no conserva referencia de tempo.');const t=a.findLast(p=>p.startMs<=ms)||a[0];return t.beat+(ms-t.startMs)*t.bpm/60000};
function cursorX(layout,beat){
 const m=layout.measures.find(n=>beat>=n.beat-1e-7&&beat<n.end-1e-7)||(beat<(layout.measures[0]?.beat??0)?layout.measures[0]:layout.measures.at(-1));if(!m)return null;
 const points=[{beat:m.beat,x:m.x},...(m.xAnchors||[]).filter(a=>Number.isFinite(a.x)&&Number.isFinite(a.beat)).map(a=>({beat:a.beat,x:a.x})),{beat:m.end,x:m.x+m.sx}].sort((a,b)=>a.beat-b.beat);
 const unique=[];for(const p of points){if(unique.length&&Math.abs(unique.at(-1).beat-p.beat)<1e-7)unique[unique.length-1]=p;else unique.push(p)}
 const left=unique.findLast(a=>a.beat<=beat)||unique[0],right=unique.find(a=>a.beat>beat)||unique.at(-1);if(!left||!right)return null;
 return left.beat===right.beat?left.x:left.x+(right.x-left.x)*Math.max(0,Math.min(1,(beat-left.beat)/(right.beat-left.beat)));
}
function mount({profileId,getAudio,sound,silence,prepare=async()=>{},notify=()=>{},loadScore=null,scoreStrip=null,openImitation=null}){
 const doc=root.document,$=id=>doc.getElementById(id),dialog=$('recitalRecordingsDialog'),open=$('recitalRecordingsOpen');if(!dialog||!open||!profileId)return;
 open.hidden=false;let selected=null,player=null,generation=0,raf=0,nodes=[],bufferNode=null,layout=null,scoreCursor=null,scoreRender=null,scoreLoading=0,scoreMode=false;
 const listEl=$('rrList'),details=$('rrDetail'),status=$('rrStatus'),canvas=$('rrCanvas'),audioNative=$('rrNative'),backingToggle=$('rrBacking'),progress=$('rrProgress');let objectUrl=null;
 const el=(tag,text='',cls='')=>{const n=doc.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n};
 const btn=(text,fn,cls='secondary')=>{const b=el('button',text,'button '+cls);b.type='button';b.onclick=fn;return b};
 function info(t){status.textContent=t}
 const scoreHost=$('rrScoreHost'),scoreState=$('rrScoreStatus'),scoreChoice=$('rrScoreChoice'),feedbackChoice=$('rrScoreFeedback'),actualNow=$('rrActualNow');
 const noteNames=['Do','Do♯','Re','Re♯','Mi','Fa','Fa♯','Sol','Sol♯','La','La♯','Si'];
 const pitchName=m=>noteNames[m%12]+(root.PracticaPitchLabels?.octave(m)??Math.floor(m/12)-2);
 function updateActual(ms){const r=selected;if(!r)return;const data=r.input==='mic'?(r.detected||[]).filter(n=>n.endMs!==null&&!n.uncertain):r.notes;
  const active=data.filter(n=>n.startMs<=ms&&n.endMs>ms).map(n=>n.midi);
  actualNow.textContent=active.length?'Sonidos registrados: '+[...new Set(active)].map(pitchName).join(' · '):'';
 }
 function positionScore(ms,follow=true){if(!scoreMode||!layout||!scoreCursor||!selected)return;const x=cursorX(layout,beatAtMs(selected,ms));if(!Number.isFinite(x))return;
  scoreCursor.setAttribute('x1',x);scoreCursor.setAttribute('x2',x);
  const svg=scoreRender.svg,bb=svg.getBoundingClientRect(),vb=svg.viewBox.baseVal;if(follow&&vb.width>0&&bb.width>0){const pixel=(x-vb.x)/vb.width*bb.width,target=Math.max(0,pixel-scoreHost.clientWidth*.46);if(Math.abs(target-scoreHost.scrollLeft)>3)scoreHost.scrollLeft=target;}
 }
 function renderScore(){if(!layout||!scoreStrip||!selected)return;
  const entries=feedbackChoice.checked?(selected.feedback||[]):[];scoreRender=scoreStrip(layout,entries);
  const svg=scoreRender.svg,vb=svg.viewBox.baseVal;scoreCursor=doc.createElementNS('http://www.w3.org/2000/svg','line');scoreCursor.setAttribute('y1',vb.y);scoreCursor.setAttribute('y2',vb.y+vb.height);scoreCursor.setAttribute('stroke','#0b85df');scoreCursor.setAttribute('stroke-width','2.3');scoreCursor.setAttribute('vector-effect','non-scaling-stroke');scoreCursor.setAttribute('aria-hidden','true');svg.append(scoreCursor);
  scoreHost.replaceChildren(svg);
  scoreState.textContent=entries.length?(scoreRender.unmapped?'Se han coloreado '+scoreRender.mapped+' notas; '+scoreRender.unmapped+' no se pudieron vincular. Los ataques reales están en Barras.':'Colores del resultado original · verde acierto, naranja desajuste, rojo fallo. Los sonidos extra se ven en Barras.'):'Partitura de referencia · cursor sincronizado. Este archivo no conserva una evaluación por nota fiable.';
  positionScore(Number(progress.value));
 }
 async function setScoreMode(wanted){scoreMode=!!wanted;canvas.hidden=scoreMode;scoreHost.hidden=!scoreMode;scoreState.hidden=!scoreMode;feedbackChoice.closest('label').hidden=!scoreMode;
  if(!scoreMode){scoreLoading++;return;}
  if(layout){renderScore();return;}
  const token=++scoreLoading,r=selected;scoreState.textContent='Preparando la partitura original…';
  try{valid(!!loadScore&&!!scoreStrip,'El visor de partitura no está disponible.');const result=await loadScore(r);if(token!==scoreLoading||r!==selected||!scoreMode)return;layout=result;renderScore();}
  catch(e){if(token!==scoreLoading)return;scoreChoice.checked=false;scoreMode=false;canvas.hidden=false;scoreHost.hidden=true;feedbackChoice.closest('label').hidden=true;scoreState.hidden=false;scoreState.textContent=e.message||'No se pudo vincular la partitura original. La vista Barras conserva todos los eventos reales.';}
 }
 scoreChoice.onchange=()=>setScoreMode(scoreChoice.checked);feedbackChoice.onchange=renderScore;

 function stop(){generation++;if(player?.timer)clearInterval(player.timer);player=null;if(raf)cancelAnimationFrame(raf);raf=0;try{bufferNode?.stop()}catch{}bufferNode=null;silence(nodes);nodes=[];audioNative.pause();$('rrPlay').disabled=false;$('rrStop').disabled=true;}
 function showTime(ms){const r=selected;if(!r)return;const ctx=canvas.getContext('2d'),w=Math.max(300,Math.round(canvas.clientWidth||480)),h=190,d=root.devicePixelRatio||1;if(canvas.width!==Math.round(w*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)}ctx.setTransform(d,0,0,d,0,0);ctx.fillStyle='#111827';ctx.fillRect(0,0,w,h);const detected=(r.detected||[]).map(n=>({...n,endMs:n.endMs??Math.min(r.durationMs,n.startMs+20)})),all=[...r.reference,...r.notes,...detected],min=Math.min(60,...all.map(n=>n.midi))-1,max=Math.max(72,...all.map(n=>n.midi))+1,y=m=>h-12-(m-min)/(max-min)*(h-24),span=8000,from=Math.max(0,ms-2000),x=t=>(t-from)/span*w;
 for(let t=Math.floor(from/1000)*1000;t<from+span;t+=1000){ctx.strokeStyle='#ffffff20';ctx.beginPath();ctx.moveTo(x(t),0);ctx.lineTo(x(t),h);ctx.stroke()}
 const bars=(list,color,height)=>{ctx.fillStyle=color;for(const n of list){if(n.endMs<from||n.startMs>from+span)continue;ctx.fillRect(x(n.startMs),y(n.midi)-height/2,Math.max(2,x(n.endMs)-x(n.startMs)),height)}};
 bars(r.reference,'#64748b88',10);bars(r.notes,'#60a5fa',6);bars(detected,'#fbbf24',5);ctx.strokeStyle='#fde68a';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x(ms),0);ctx.lineTo(x(ms),h);ctx.stroke();progress.value=Math.min(r.durationMs,ms);$('rrTime').textContent=(ms/1000).toFixed(1)+' / '+(r.durationMs/1000).toFixed(1)+' s';updateActual(ms);positionScore(ms);
 }
 async function refresh(){listEl.replaceChildren();let rows;try{rows=(await list()).filter(r=>r.profileId===profileId).sort((a,b)=>b.createdAt-a.createdAt)}catch(e){info(e.message);return}if(!rows.length)listEl.append(el('p','Aquí aparecerán tus recitales cuando actives «Guardar interpretación».','small muted'));for(const r of rows){const item=btn(r.title,()=>select(r),'plain rr-row');item.append(el('small',new Date(r.createdAt).toLocaleString('es-ES')+' · '+(r.input==='mic'?(r.audio?'Micrófono · audio':'Micrófono · detecciones'):r.input==='midi'?'MIDI':'Táctil')+(r.derivedFrom?' · Cuantizada':'')+(r.performer?' · '+r.performer:'')+' · '+Math.round(r.durationMs/1000)+' s'));listEl.append(item)}}
 function select(r){stop();selected=r;layout=null;scoreRender=null;scoreCursor=null;scoreLoading++;scoreMode=false;scoreChoice.checked=false;scoreChoice.disabled=!r.timing||!r.reference.length;feedbackChoice.checked=true;feedbackChoice.disabled=!(r.feedback?.length);canvas.hidden=false;scoreHost.hidden=true;scoreHost.replaceChildren();scoreState.hidden=true;feedbackChoice.closest('label').hidden=true;if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl=null}audioNative.removeAttribute('src');audioNative.hidden=true;details.hidden=false;$('rrTitle').textContent=r.title;info((r.complete?'Recital completo':'Interpretación parcial')+(r.truncated?' · Captura limitada o incompleta.':'')+(r.input==='mic'?' · Amarillo: detecciones estimadas; los finales dudosos se dibujan como ataques. El audio, si existe, puede incluir acompañamiento.':' · Barras azules = pulsaciones registradas; grises = referencia de la partitura.'));
 backingToggle.checked=!!r.backing.length;backingToggle.disabled=!r.backing.length;progress.max=r.durationMs;progress.value=0;$('rrQuantize').hidden=!r.timing||r.input==='mic'&&!(r.detected||[]).some(n=>n.endMs!==null&&!n.uncertain);$('rrGridLabel').hidden=$('rrQuantize').hidden;showTime(0);}
 async function play(){if(!selected)return;stop();const r=selected,token=generation,context=getAudio();if(!context){info('El audio no está disponible.');return}const from=Number(progress.value)||0;try{await context.resume();await prepare(context,r);if(token!==generation||selected!==r)return;
 let decoded=null;if(r.audio)try{decoded=await context.decodeAudioData(await r.audio.blob.arrayBuffer())}catch{info('Este navegador no puede sincronizar el audio comprimido. Puedes escucharlo directamente debajo.');audioNative.hidden=false;if(!objectUrl)objectUrl=URL.createObjectURL(r.audio.blob);audioNative.src=objectUrl;return}
 if(token!==generation||selected!==r)return;const detectedSound=!r.audio?(r.detected||[]).filter(n=>n.endMs!==null&&!n.uncertain).map(n=>({...n,velocity:null,kind:'take',timbre:r.instrument==='voice'?'piano':r.instrument})):[];const epoch=context.currentTime+.12,offset=from>=r.durationMs?0:from,events=[...detectedSound,...playbackNotes(r).map(n=>({...n,timbre:r.instrument==='voice'?'piano':r.instrument,kind:'take'})),...(backingToggle.checked?r.backing.map(n=>({...n,kind:'back'})):[])].filter(n=>n.endMs>offset).sort((a,b)=>a.startMs-b.startMs);let cursor=0;
 if(decoded){bufferNode=context.createBufferSource();bufferNode.buffer=decoded;bufferNode.connect(root.PracticaOutput?.output(context)||context.destination);const a=r.audio.startMs,when=epoch+Math.max(0,a-offset)/1000,skip=Math.max(0,offset-a)/1000;if(skip<decoded.duration)bufferNode.start(when,skip,Math.min(decoded.duration-skip,Math.max(0,(r.durationMs-Math.max(offset,a))/1000)))}
 $('rrPlay').disabled=true;$('rrStop').disabled=false;
 function tick(){if(token!==generation)return;const sec=context.currentTime-epoch,position=offset+Math.max(0,sec*1000),horizon=position+160;while(cursor<events.length&&events[cursor].startMs<=horizon){const n=events[cursor++],start=Math.max(n.startMs,offset);const playbackAt=Math.max(context.currentTime,epoch+(start-offset)/1000),duration=Math.max(.015,(n.endMs-start)/1000);nodes.push(sound(n,playbackAt,duration))}
 if(position>=r.durationMs+150){stop();showTime(r.durationMs);return}}
 player={timer:setInterval(tick,35)};tick();const frame=()=>{if(token!==generation)return;showTime(Math.min(r.durationMs,offset+Math.max(0,(context.currentTime-epoch)*1000)));raf=requestAnimationFrame(frame)};frame();
 }catch(e){stop();info(e.message||'No se pudo reproducir.');}}
 $('rrPlay').onclick=play;$('rrStop').onclick=stop;progress.oninput=()=>{stop();showTime(Number(progress.value))};backingToggle.onchange=stop;
 $('rrDelete').onclick=async()=>{if(!selected||!root.confirm('¿Eliminar esta interpretación?'))return;try{stop();await remove(selected.id);selected=null;details.hidden=true;await refresh();info('Interpretación eliminada.')}catch(e){info(e.message)}};
 $('rrQuantize').onclick=async()=>{if(!selected)return;try{const q=quantizedCopy(selected,Number($('rrGrid').value));await save(q);await refresh();select(q);info('Copia cuantizada guardada. Se mantienen los datos originales de intensidad y pedal; el audio original no se modifica ni se añade a la copia.')}catch(e){info(e.message)}};
 $('rrMidi').onclick=()=>{if(!selected)return;try{if(selected.input==='mic'&&!root.confirm('El MIDI incluirá sólo detecciones suficientemente fiables, con intensidad fija (el micrófono no conoce la velocidad MIDI). ¿Continuar?'))return;const u=URL.createObjectURL(new Blob([toMidi(selected)],{type:'audio/midi'})),a=el('a');a.href=u;a.download='interpretacion-'+selected.id+'.mid';a.click();setTimeout(()=>URL.revokeObjectURL(u),60000)}catch(e){info(e.message)}};
 $('rrDownload').onclick=async()=>{if(!selected)return;try{const rows=await exportState(),r=rows.find(x=>x.id===selected.id);const u=URL.createObjectURL(new Blob([JSON.stringify(r)],{type:'application/json'})),a=el('a');a.href=u;a.download='interpretacion-'+r.id+'.record';a.click();setTimeout(()=>URL.revokeObjectURL(u),60000)}catch(e){info(e.message)}};
 function makeImitation(){valid(!!selected,'Selecciona una interpretación.');const result=imitation(selected);if(result.omitted&&!root.confirm('Se omitirán '+result.omitted+' notas con finales desconocidos o detecciones dudosas. El original se conserva intacto. ¿Continuar?'))return null;return result;}
 $('rrImitateExport').onclick=()=>{try{const result=makeImitation();if(!result)return;const u=URL.createObjectURL(new Blob([JSON.stringify(result.record)],{type:'application/json'})),a=el('a');a.href=u;a.download='imitacion-'+result.record.id+'.record';a.click();setTimeout(()=>URL.revokeObjectURL(u),60000);info('Archivo para imitar preparado. El original sigue intacto.');}catch(e){info(e.message)}};
 $('rrImitateSave').onclick=()=>{try{const result=makeImitation();if(!result)return;valid(!!openImitation,'Exporta el archivo y ábrelo desde Grabador.');openImitation(result);dialog.close();}catch(e){info(e.message)}};
 $('rrImport').onclick=()=>$('rrImportFile').click();
 $('rrImportFile').onchange=async e=>{const f=e.target.files?.[0];e.target.value='';if(!f)return;try{valid(f.size<=34*1024*1024,'Archivo de interpretación demasiado grande.');const [r]=decodeState([JSON.parse(await f.text())]);const existing=await list();const conflict=existing.some(x=>x.id===r.id);const copy={...r,profileId,id:conflict?uid():r.id};if(conflict)copy.sourceId=r.id;await save(copy);await refresh();select(copy);info('Interpretación importada en tu biblioteca.')}catch(err){info(err.message||'No se pudo importar.')}};
 $('rrClose').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{stop();scoreLoading++;if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl=null}audioNative.removeAttribute('src')});open.onclick=()=>{selected=null;details.hidden=true;info('');dialog.showModal();refresh()};
 return {refresh,open:()=>open.click()};
}
const api={FORMAT,VERSION,DB,validate,makeCapture,list,save,remove,replaceAll,exportState,decodeState,restoreState,mergeState,playbackNotes,quantizedCopy,toMidi,imitation,beatAtMs,cursorX,mount};
if(typeof module==='object'&&module.exports)module.exports=api;else root.PracticaRecitalRecordings=api;
})(globalThis);
