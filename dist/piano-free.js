/* A free piano recording is performance data, never inferred notation. */
(function(root){
'use strict';
const FORMAT='practica-piano-libre', VERSION=1, MAX=600, COUNT=12000, LIMIT=8*1024*1024, PREFIX='practica.piano-free.v1.', black=m=>[1,3,6,8,10].includes(m%12), name=m=>['Do','Do♯','Re','Re♯','Mi','Fa','Fa♯','Sol','Sol♯','La','La♯','Si'][m%12]+(root.PracticaPitchLabels?.octave(m)??Math.floor(m/12)-2);
const time=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=MAX, int=(x,a,b)=>Number.isInteger(x)&&x>=a&&x<=b, str=(x,n,required=false)=>typeof x==='string'&&x.length<=n&&(!required||!!x.trim())&&!/[\x00-\x1f\x7f]/.test(x), uid=()=>root.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
const QUANTIZE_GRIDS=Object.freeze({whole:4,half:2,quarter:1,eighth:.5,sixteenth:.25,thirtysecond:.125,triplet:1/3});
function timingSettings(v){
 if(v==null||v.mode==='free')return {mode:'free'};
 if(v.mode!=='tempo'||!int(v.bpm,30,240)||![2,3,4].includes(v.beats)||v.metronome!==undefined&&typeof v.metronome!=='boolean'||v.quantize!==undefined&&!Object.hasOwn(QUANTIZE_GRIDS,v.quantize))throw Error('Tempo, compás o cuantización inválidos.');
 // Older tempo recordings omit metronome: they were recorded with count-in.
 const out={mode:'tempo',bpm:v.bpm,beats:v.beats};
 if(v.metronome===false)out.metronome=false;
 if(v.quantize)out.quantize=v.quantize;
 return out;
}
// As in Cubase MIDI Event Starts: nearest rhythmic attack, same note
// length, original dynamics and pedal, and no note merging or omission.
function quantizeTake(data,timing){
 const cfg=timingSettings(timing);
 if(!cfg.quantize)return data;
 const step=60/cfg.bpm*QUANTIZE_GRIDS[cfg.quantize];
 const rawDuration=data.rawDuration??data.duration;
 const notes=data.notes.map(n=>{
  const rawStart=n.rawStart??n.start,rawEnd=n.rawEnd??n.end,length=rawEnd-rawStart;
  // At the recording limit use the nearest grid point that still fits;
  // never shorten or discard a note to force it inside the limit.
  const k=Math.max(0,Math.min(Math.round(rawStart/step),Math.floor((MAX-length)/step+1e-10)));
  const start=Math.min(MAX-length,k*step),end=Math.min(MAX,start+length);
  return {...n,start,end,rawStart,rawEnd};
 });
 return {...data,rawDuration,notes,duration:Math.max(rawDuration,...notes.map(n=>n.end))};
}
function restoreTiming(record){
 const r=validate(record);
 if(r.rawDuration===undefined)return r;
 const {rawDuration,...rest}=r,{quantize,...timing}=r.timing;
 return validate({...rest,timing,duration:rawDuration,notes:r.notes.map(({rawStart,rawEnd,...n})=>({...n,start:rawStart,end:rawEnd}))});
}
function schedulePlan(record,notes,rate=1){
 return notes.map(n=>({midi:n.midi,at:n.start/rate,duration:Math.max(.001,(soundedEnd(n,record)-n.start)/rate),velocity:n.velocity}));
}
function validate(r){
 if(!r||r.format!==FORMAT||r.version!==VERSION||!str(r.id,100,true)||!str(r.title,140,true)||!str(r.subtitle,140)||!str(r.composer,100)||!str(r.performer,100)||!['touch','midi'].includes(r.input)||!Number.isFinite(r.created)||r.created<0||!time(r.duration)||!Array.isArray(r.notes)||!r.notes.length||r.notes.length>COUNT||!Array.isArray(r.pedal)||r.pedal.length>COUNT*2)throw Error('Grabación libre no válida.');
 const ids=new Set(),notes=r.notes.map(n=>{
  if(!n||!str(n.id,100,true)||ids.has(n.id)||!int(n.midi,0,127)||!time(n.start)||!time(n.end)||n.start>=n.end||n.end>r.duration||!['right','left'].includes(n.hand)||(r.input==='midi'?(!int(n.velocity,1,127)||!int(n.channel,0,15)||n.releaseVelocity!=null&&!int(n.releaseVelocity,0,127)):(n.velocity!==null||n.channel!==null||n.releaseVelocity!=null)))throw Error('Nota o tiempo inválido.');
  ids.add(n.id);const raw=n.rawStart!==undefined||n.rawEnd!==undefined;
  if(raw&&(!time(r.rawDuration)||!time(n.rawStart)||!time(n.rawEnd)||n.rawStart>=n.rawEnd||n.rawEnd>r.rawDuration))throw Error('Tiempos originales inválidos.');
  if(r.rawDuration!==undefined&&!raw)throw Error('Faltan tiempos originales de una nota.');
  return {id:n.id,midi:n.midi,start:n.start,end:n.end,hand:n.hand,velocity:n.velocity,releaseVelocity:n.releaseVelocity??null,channel:n.channel,startMs:n.start*1000,endMs:n.end*1000,...(raw?{rawStart:n.rawStart,rawEnd:n.rawEnd}:{})};
 }).sort((a,b)=>a.start-b.start||a.midi-b.midi||a.end-b.end);
 const pedal=r.pedal.map(e=>{if(r.input!=='midi'||!e||!time(e.at)||e.at>r.duration||!int(e.channel,0,15)||!int(e.value,0,127))throw Error('Evento de pedal inválido.');return {at:e.at,channel:e.channel,value:e.value,atMs:e.at*1000}}).sort((a,b)=>a.at-b.at);
 const timing=timingSettings(r.timing);
 if(r.rawDuration!==undefined&&(!time(r.rawDuration)||!timing.quantize||r.rawDuration>r.duration||pedal.some(e=>e.at>r.rawDuration)))throw Error('Duración original inválida.');
 return {format:FORMAT,version:VERSION,id:r.id,title:r.title,subtitle:r.subtitle,composer:r.composer,performer:r.performer,input:r.input,created:r.created,duration:r.duration,durationMs:r.duration*1000,timeUnit:'seconds',timing,notes,pedal,...(r.rawDuration!==undefined?{rawDuration:r.rawDuration}:{})};
}
function parse(s){if(typeof s!=='string'||s.length>LIMIT)throw Error('Archivo demasiado grande.');return validate(JSON.parse(s))}
function hands(input){
 const notes=input.map(n=>({...n})).sort((a,b)=>a.start-b.start||a.midi-b.midi);
 let recent={left:48,right:72};
 for(let i=0;i<notes.length;){
  let j=i+1;while(j<notes.length&&notes[j].start-notes[i].start<=.045)j++;
  const group=notes.slice(i,j).sort((a,b)=>a.midi-b.midi),lo=group[0].midi,hi=group.at(-1).midi;
  let gap=0,split=-1;for(let k=1;k<group.length;k++)if(group[k].midi-group[k-1].midi>gap){gap=group[k].midi-group[k-1].midi;split=k}
  // A wide simultaneous attack crossing middle C is usually two hands;
  // compact chords follow register and preceding melodic position.
  let united=null;if(!(split>0&&gap>=5&&lo<=60&&hi>=61)){
   const mid=group.reduce((v,n)=>v+n.midi,0)/group.length;
   united=mid<=55?'left':mid>=65?'right':Math.abs(mid-recent.left)<Math.abs(mid-recent.right)?'left':'right';
  }
  for(const [k,n] of group.entries())n.hand=united||(k<split?'left':'right');
  for(const h of ['left','right']){const a=group.filter(n=>n.hand===h);if(a.length)recent[h]=.65*a.reduce((v,n)=>v+n.midi,0)/a.length+.35*recent[h]}
  i=j;
 }
 return notes;
}
// Prefer native touch identities on touch screens. Safari sometimes repeats a
// held contact's timestamp on a later event; only repair stale repeated or
// non-monotonic timestamps, preserving genuine near-simultaneous attacks.
function recorderContactTime(rawAt,receivedAt,stamp,stamps=[],startAt=null,latencies=[]){
 if(!Number.isFinite(rawAt)||rawAt>receivedAt)rawAt=receivedAt;
 const sample=latencies.filter(n=>Number.isFinite(n)&&n>=0&&n<=.06).sort((a,b)=>a-b);
 const lag=Math.min(.035,sample.length?sample[Math.floor(sample.length/2)]:.015);
 const stale=receivedAt-rawAt>.10&&(stamps.includes(stamp)||startAt!==null&&rawAt<=startAt);
 let at=stale?receivedAt-lag:rawAt;
 if(startAt!==null&&at<=startAt&&receivedAt>startAt)at=Math.min(receivedAt,Math.max(startAt+.001,receivedAt-lag));
 return at;
}
// Mobile portrait uses the same 12-white-key geometry as Arcade (4.3:1).
// Resize by changing the number of whole keys, not by stretching their shape.
function recorderGeometry(width,stageHeight,phone){
 const ratio=phone?4.3:3.35;
 width=Math.max(1,width);stageHeight=Math.max(1,stageHeight);
 const heightCap=Math.min(stageHeight*.48,phone?250:300),heightFloor=Math.min(70,heightCap);
 const minCount=Math.min(75,Math.max(phone?8:10,Math.ceil(width*ratio/Math.max(1,heightCap))));
 const maxCount=Math.min(75,Math.max(minCount,Math.min(phone?32:48,Math.floor(width/22),Math.floor(width*ratio/Math.max(1,heightFloor)))));
 const standard=phone?12:Math.max(12,Math.floor(width/56));
 const defaultCount=Math.max(minCount,Math.min(maxCount,standard));
 return {ratio,minCount,maxCount,defaultCount};
}
function capture(input,anchor){
 const held=new Map(),notes=[],pedal=[];let seq=0;
 function on(m,t,tag,v=null,ch=null){
  if(!int(m,0,127)||!Number.isFinite(t)||t<anchor||t-anchor>=MAX||notes.length+held.size>=COUNT)return false;
  off(tag,t);held.set(tag,{id:'n'+ ++seq,midi:m,start:t-anchor,velocity:input==='midi'?v:null,channel:input==='midi'?ch:null});return true;
 }
 function off(tag,t,releaseVelocity=null){
  const n=held.get(tag);if(!n)return;held.delete(tag);const end=Math.min(MAX,t-anchor);if(Number.isFinite(end)&&end>n.start)notes.push({...n,end,releaseVelocity:input==='midi'?releaseVelocity:null});
 }
 function cc(c,v,t){if(input==='midi'&&int(c,0,15)&&int(v,0,127)&&t>=anchor&&t-anchor<=MAX&&pedal.length<COUNT*2)pedal.push({channel:c,value:v,at:t-anchor})}
 return {held,notes,pedal,on,off,cc,finish(t){for(const k of [...held.keys()])off(k,t);return {notes:hands(notes),pedal:pedal.slice(),duration:Math.min(MAX,Math.max(0,t-anchor))}}};
}
function soundedEnd(n,record){
 if(n.channel===null||!record.pedal.length)return n.end;
 let held=false;for(const e of record.pedal){if(e.channel!==n.channel)continue;if(e.at>n.end)break;held=e.value>=64}
 if(!held)return n.end;
 let end=record.duration;for(const e of record.pedal)if(e.channel===n.channel&&e.at>n.end&&e.value<64){end=e.at;break}
 const next=record.notes.find(e=>e.midi===n.midi&&e.channel===n.channel&&e.start>n.start&&e.start>=n.end);
 return Math.max(n.end,Math.min(end,next?.start??end));
}
function score(expected,actual,rate=1,opts={}){
 const by=new Map();for(const n of actual.notes){if(!by.has(n.midi))by.set(n.midi,[]);by.get(n.midi).push(n)}for(const a of by.values())a.sort((x,y)=>x.start-y.start)
 const used=new Set();let timing=0,duration=0,velocity=0,velocityCount=0,correct=0;
 for(const n of expected){const at=n.start/rate,length=(n.end-n.start)/rate,tol=Math.max(.07,Math.min(.18,length*.30)),win=Math.max(.12,Math.min(.26,length*.55+.08));let best=null,error=Infinity;
  const candidates=by.get(n.midi)||[];let lo=0,hi=candidates.length;while(lo<hi){const mid=(lo+hi)>>1;if(candidates[mid].start<at-win)lo=mid+1;else hi=mid}for(let j=lo;j<candidates.length&&candidates[j].start<=at+win;j++){const a=candidates[j];if(used.has(a.id))continue;const d=Math.abs(a.start-at);if(d<error){best=a;error=d}}
  if(!best)continue;used.add(best.id);correct++;timing+=Math.max(0,1-Math.max(0,error-tol)/(win-tol));
  duration+=Math.max(0,1-Math.max(0,Math.abs((best.end-best.start)-length)-Math.max(.06,length*.15))/Math.max(.15,length*.6));
  if(opts.velocity&&n.velocity!==null&&best.velocity!==null){velocity+=Math.max(0,1-Math.abs(n.velocity-best.velocity)/70);velocityCount++}
 }
 const count=expected.length||1,precision=correct/Math.max(1,actual.notes.length),recall=correct/count,pitch=precision+recall?2*precision*recall/(precision+recall):0;
 let parts=[{value:pitch,weight:.60},{value:timing/count,weight:.25},{value:duration/count,weight:.15}];
 if(velocityCount)parts.push({value:velocity/velocityCount,weight:.10});
 // Sustain is optional and compared as pedal state over time, not inferred from ringing.
 if(opts.pedal&&Array.isArray(opts.referencePedal)&&opts.referencePedal.length&&Array.isArray(actual.pedal)){const states=events=>{const a=events.slice().sort((x,y)=>x.at-y.at),down=new Map();let i=0;return t=>{while(i<a.length&&a[i].at<=t){const e=a[i++];down.set(e.channel,e.value>=64)}return [...down.values()].some(Boolean)}};const ref=states(opts.referencePedal),played=states(actual.pedal);let good=0,total=0;for(let t=0;t<=Math.max(...expected.map(n=>n.end))/rate+.0001;t+=.05){if(ref(t*rate)===played(t))good++;total++}parts.push({value:good/Math.max(1,total),weight:.10})}
 return {points:Math.round(1000*parts.reduce((s,p)=>s+p.value*p.weight,0)/parts.reduce((s,p)=>s+p.weight,0)),correct,missed:expected.length-correct,extra:actual.notes.length-correct};
}
function repository(storage,profile){
 const key=PREFIX+encodeURIComponent(profile),load=()=>{const x=JSON.parse(storage.getItem(key)||'[]');if(!Array.isArray(x)||x.length>100)throw Error('Grabaciones locales inválidas.');return x.map(validate)};
 return {load,save(r){r=validate(r);const a=load(),i=a.findIndex(v=>v.id===r.id);if(i>=0)a[i]=r;else{if(a.length>=100)throw Error('Límite de grabaciones. Exporta alguna para liberar espacio.');a.unshift(r)}storage.setItem(key,JSON.stringify(a));return r},remove(id){storage.setItem(key,JSON.stringify(load().filter(a=>a.id!==id)))}};
}
// Create an editable notation copy from the user's recording, without
// changing original times, velocities or pedal stored in the .record.
function toEditableScore(record){
 const r=validate(record),api=root.PulsoPianoEditor,files=root.PracticaScoreFiles;
 if(!api?.quantizedTake||!files?.blankPiano)throw Error('El editor no está disponible.');
 const bpm=r.timing.mode==='tempo'?r.timing.bpm:120,beats=r.timing.mode==='tempo'?r.timing.beats:4,grid=['quarter','eighth','sixteenth','thirtysecond','triplet'].includes(r.timing.quantize)?r.timing.quantize:'thirtysecond';
 if(r.notes.length>5000||r.notes.some(n=>n.midi<21||n.midi>108))throw Error('La toma supera el rango o tamaño del editor. La grabación original permanece guardada.');
 const lastBeat=r.duration*bpm/60;if(lastBeat>160*beats)throw Error('La toma supera los 160 compases del editor.');
 const title=r.title.slice(0,90),xml=files.blankPiano({title,bpm,meter:beats+'/4',measures:Math.max(1,Math.min(64,Math.ceil(lastBeat/beats)))});
 let model=api.parse(xml);for(const [hand,staff] of [['right',1],['left',2]]){
  const notes=r.notes.filter(n=>n.hand===hand).map(n=>({midi:n.midi,start:n.start*bpm/60,end:n.end*bpm/60}));if(!notes.length)continue;
  const result=api.quantizedTake(model,notes,{startBeat:0,grid,staff,allowMix:false});
  if(!result.score||result.notes!==notes.length)throw Error('Algunas pulsaciones coinciden al cuantizar. Conserva la grabación original o elige una subdivisión más fina.');
  model=result.score;
 }
 return {xml:api.serialize(model),title,bpm,grid};
}
function mount({profile,getAudio,prepare,sound,click,release,stopSound,canOpen,palette,onEditScore}){
 const trigger=document.getElementById('pianoFreeOpen');if(!trigger||!profile)return;
 const $=id=>document.getElementById(id),d=document.createElement('dialog');d.id='pianoFreeDialog';d.setAttribute('aria-labelledby','pfHeading');
 const icon=(path,fill=false)=>`<svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true" focusable="false" fill="${fill?'currentColor':'none'}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
 const playIcon=icon('<path d="M7 4l13 8L7 20z"/>',true),pauseIcon=icon('<path d="M7 4h3v16H7zM14 4h3v16h-3z"/>',true),handShape='<path d="M7 12V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-7a1.5 1.5 0 0 1 3 0v8-4a1.5 1.5 0 0 1 3 0v7a7 7 0 0 1-13 3l-3-5a1.5 1.5 0 0 1 2.5-1.6L7 12Z"/>',rightHandIcon=icon(handShape),leftHandIcon=icon('<g transform="translate(24 0) scale(-1 1)">'+handShape+'</g>');
 const tool=(id,name,svg,cls='secondary',extra='')=>`<button id="${id}" aria-label="${name}" title="${name}" type="button" class="button ${cls} pf-tool" ${extra}>${svg}<span>${name}</span></button>`;
 d.innerHTML=`<header class="pf-head"><div class="pf-heading"><div class="overline">PIANO · GRABACIÓN</div><h2 id="pfHeading">Grabadora</h2></div><div class="pf-transport" role="group" aria-label="Grabación y reproducción">${tool('pfRecord','Grabar',icon('<circle cx="12" cy="12" r="7"/>',true),'primary')}${tool('pfStop','Detener',icon('<rect x="6" y="6" width="12" height="12" rx="1"/>',true),'secondary','disabled')}${tool('pfPlay','Reproducir',playIcon)}</div><div class="pf-tools" role="group" aria-label="Herramientas de grabadora">${tool('pfFolder','Grabaciones',icon('<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),'plain','aria-controls="pfLibraryPanel" aria-expanded="false"')}${tool('pfMenu','Ajustes',icon('<path d="M4 6h16M4 12h16M4 18h16"/>'),'plain','aria-controls="pfSettingsPanel" aria-expanded="false"')}${tool('pfClose','Cerrar',icon('<path d="M6 6l12 12M18 6L6 18"/>'),'plain')}</div></header>
 <section class="pf-actions" hidden><section id="pfSettingsPanel" class="pf-panel" aria-label="Ajustes de grabadora" hidden><h3 class="pf-panel-title">Grabación</h3><div class="pf-row pf-recording-settings"><label>Entrada <select id="pfInput" aria-label="Entrada del grabador"><option value="touch">Piano táctil</option><option value="midi">Piano USB MIDI</option></select></label><button id="pfMidiConnect" type="button" class="button secondary" hidden>Conectar MIDI</button><select id="pfMidiDevices" aria-label="Teclado MIDI" hidden></select></div><div class="pf-fields pf-timing-fields"><label class="pf-check"><input id="pfMetronome" type="checkbox"> Metrónomo al grabar</label><label class="pf-check"><input id="pfAutoQuantize" type="checkbox"> Cuantizar automáticamente</label><label id="pfQuantizeField" hidden>Cuantización<select id="pfQuantizeGrid"><option value="whole">Redondas · 1/1</option><option value="half">Blancas · 1/2</option><option value="quarter">Negras · 1/4</option><option value="eighth" selected>Corcheas · 1/8</option><option value="sixteenth">Semicorcheas · 1/16</option><option value="thirtysecond">Fusas · 1/32</option><option value="triplet">Tresillos de corcheas · 1/8T</option></select></label><label id="pfBpmField" hidden>Tempo (ppm)<input id="pfBpm" type="number" inputmode="numeric" min="30" max="240" step="1" value="100"></label><label id="pfBeatsField" hidden>Compás<select id="pfBeats"><option value="2">2/4</option><option value="3">3/4</option><option value="4" selected>4/4</option></select></label><label class="pf-check"><input id="pfKeyNames" type="checkbox" checked> Nombres de teclas</label></div><p id="pfTimingHint" class="pf-hint">Se graban los tiempos tal como los tocas, sin cuantizar.</p><button id="pfRestoreTiming" type="button" class="button secondary" hidden>Restaurar tiempos originales de esta grabación</button><div id="pfDetails"><h3 class="pf-panel-title">Datos y reproducción</h3><div class="pf-fields"><label>Título<input id="pfTitle" maxlength="140"></label><label>Subtítulo<input id="pfSubtitle" maxlength="140"></label><label>Autor<input id="pfComposer" maxlength="100"></label><label>Intérprete<input id="pfPerformer" maxlength="100"></label><label>Manos<select id="pfHand"><option value="both">Ambas manos</option><option value="right">Mano derecha</option><option value="left">Mano izquierda</option></select></label><label>Velocidad de reproducción<select id="pfRate"><option value=".5">50%</option><option value=".75">75%</option><option value="1" selected>100% · original</option><option value="1.25">125%</option></select></label><label class="pf-check" id="pfPlayClickField" hidden><input id="pfPlayClick" type="checkbox"> Metrónomo al escuchar o practicar</label><label><input id="pfVelocity" type="checkbox"> Evaluar intensidad (MIDI)</label><label><input id="pfPedal" type="checkbox"> Evaluar pedal (MIDI)</label></div><small>La mano se propone por registro y contexto. Toca una barra para asignarla a otra mano o desplázala lateralmente para cambiar su altura. Se conservan los tiempos y no se genera partitura.</small></div></section><section id="pfLibraryPanel" class="pf-panel" aria-label="Grabaciones guardadas" hidden><h3 class="pf-panel-title">Grabaciones</h3><div class="pf-row pf-library-row"><select id="pfLibrary" aria-label="Grabaciones guardadas"></select><div class="pf-file-actions"><button id="pfImport" class="button plain" type="button">Importar</button><button id="pfExport" class="button plain" type="button">Exportar</button><button id="pfSave" class="button primary" type="button">Guardar</button><button id="pfPractice" class="button secondary" type="button">Practicar</button><button id="pfEditScore" class="button secondary" type="button" hidden>Editar como partitura</button><button id="pfDelete" type="button" class="button plain">Eliminar grabación</button></div><input id="pfFile" type="file" accept=".record,application/json" hidden></div></section>
 </section><div class="pf-stage"><div class="pf-status"><span id="pfStatus" role="status">Toca para improvisar. Graba cuando quieras conservar tu interpretación.</span><div id="pfNoteTools" role="group" aria-label="Editar nota seleccionada" hidden><span id="pfSelectedNote"></span>${tool('pfLeftHand','Asignar mano izquierda',leftHandIcon,'plain','aria-pressed="false"')}${tool('pfRightHand','Asignar mano derecha',rightHandIcon,'plain','aria-pressed="false"')}</div><time id="pfClock">0,00 s</time></div><canvas id="pfCanvas" tabindex="0" role="region" aria-label="Barras de notas. Arrastra verticalmente para recorrer la grabación; toca una nota o arrástrala horizontalmente para editar su altura."></canvas><div class="pf-register"><button id="pfLower" type="button" aria-label="Registro más grave">‹</button><div id="pfGrip" role="slider" tabindex="0" aria-label="Altura y registro del teclado" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50" title="Arrastra arriba o abajo para ajustar la altura; a los lados para recorrer el teclado"><span class="pf-grip-handle" aria-hidden="true"></span><span id="pfRange" class="pf-sr-only" aria-hidden="true"></span></div><button id="pfHigher" type="button" aria-label="Registro más agudo">›</button></div><div id="pfKeyboard" aria-label="Teclado táctil"></div></div>`;
 document.body.append(d);
 const canvas=$('pfCanvas'),keys=$('pfKeyboard'),el=id=>$(id),repo=repository(root.localStorage,profile.id);let mode='idle',current=null,dirty=false,cap=null,midi=null,input='touch',audio=null,epoch=0,anchor=0,startIndex=0,frame=0,guideNodes=[],lo=48,hi=67,layout=[],pressed=new Map(),deferred=new Map(),pedals=new Map(),recent=[],pointer=new Map(),history=[],rate=1,played=[],pending=null;
 let activeTiming={mode:'free'},audioAnchor=0,metroIndex=0,metroEnabled=false,scheduleTimer=0,playPlan=[];
 // A cursor in recorded seconds, independent of both playback speed and the system clock.
 let previewTime=0,playStartTime=0,selectedId=null,previewDrag=null,noteBoxes=[],lastPlaying=null,repeatCache=null;
 let visualPalette={left:'#54a9ff',right:'#50d49a'},gripDrag=null,preferredCount=null,lastGeometryWidth=0,lastGeometryHeight=0;
 const touchLatencies=[],recentTouchStamps=[],nativeTouch='ontouchstart' in root&&Number(root.navigator?.maxTouchPoints)>0;
 const whitePitches=Array.from({length:128},(_,m)=>m).filter(m=>!black(m));
 const clock=()=>performance.now()/1000,eventTime=e=>{const now=performance.now(),raw=Number(e?.timeStamp),at=raw>1e12?raw-(performance.timeOrigin||0):raw;return Number.isFinite(at)&&at>0&&Math.abs(now-at)<60000?at/1000:now/1000}, say=x=>el('pfStatus').textContent=x, hcolor=h=>visualPalette[h==='left'?'left':'right'], heldId=tag=>'piano-free:'+tag;
 const prefsKey='practica.piano-free.options.v1.'+encodeURIComponent(profile.id);
 function readPrefs(){try{return JSON.parse(root.localStorage.getItem(prefsKey)||'{}')||{}}catch{return {}}}
 function readTiming(){
  const metronome=el('pfMetronome').checked,quantize=el('pfAutoQuantize').checked?el('pfQuantizeGrid').value:null;
  if(!metronome&&!quantize)return {mode:'free'};
  return timingSettings({mode:'tempo',bpm:Math.max(30,Math.min(240,Math.round(Number(el('pfBpm').value)||100))),beats:Number(el('pfBeats').value)||4,metronome,...(quantize?{quantize}:{})});
 }
 function syncTiming(save=false){
  const cfg=readTiming(),tempo=cfg.mode==='tempo',metro=el('pfMetronome').checked,quantize=el('pfAutoQuantize').checked;
  if(save&&tempo)el('pfBpm').value=String(cfg.bpm);el('pfBpmField').hidden=el('pfBeatsField').hidden=!tempo;
  el('pfQuantizeField').hidden=!quantize;
  el('pfTimingHint').textContent=(metro?'Cuenta de entrada de un compás. ':'')+(quantize?'Al terminar, se acercan los ataques a la cuadrícula elegida sin cambiar sus duraciones. Se guardan los tiempos originales.':metro?'El metrónomo guía el pulso, pero los tiempos se guardan sin cuantizar.':'Tiempo libre en milisegundos. Se conserva tu interpretación sin cuantizar.');
  keys.classList.toggle('pf-hide-names',!el('pfKeyNames').checked);
  el('pfRestoreTiming').hidden=current?.rawDuration===undefined;
  el('pfPlayClickField').hidden=current?.timing?.mode!=='tempo';
  if(save)try{root.localStorage.setItem(prefsKey,JSON.stringify({metronome:metro,autoQuantize:quantize,quantizeGrid:el('pfQuantizeGrid').value,bpm:Number(el('pfBpm').value)||100,beats:Number(el('pfBeats').value)||4,names:el('pfKeyNames').checked,playClick:el('pfPlayClick').checked}))}catch{}
 }
 const prefs=readPrefs();el('pfMetronome').checked=prefs.metronome===true||prefs.metronome===undefined&&prefs.mode==='tempo';el('pfAutoQuantize').checked=prefs.autoQuantize===true;el('pfQuantizeGrid').value=Object.hasOwn(QUANTIZE_GRIDS,prefs.quantizeGrid)?prefs.quantizeGrid:'eighth';el('pfBpm').value=String(int(prefs.bpm,30,240)?prefs.bpm:100);el('pfBeats').value=String([2,3,4].includes(prefs.beats)?prefs.beats:4);el('pfKeyNames').checked=prefs.names!==false;el('pfPlayClick').checked=prefs.playClick===true;
 for(const id of ['pfMetronome','pfAutoQuantize','pfQuantizeGrid','pfBpm','pfBeats','pfKeyNames','pfPlayClick'])el(id).addEventListener('change',()=>syncTiming(true));
 el('pfRestoreTiming').onclick=()=>{if(mode!=='idle'||current?.rawDuration===undefined)return;try{current=restoreTiming(current);dirty=true;resetPreview();fitRecord();refresh();draw();say('Tiempos originales restaurados.')}catch(e){say(e.message)}};
 syncTiming();
 function elapsed(){
  if(mode!=='play'||!audio)return clock()-anchor;
  const heard=root.PracticaTiming?.outputTime(audio,null,performance.now(),performance.timeOrigin);
  return (Number.isFinite(heard)?heard:audio.currentTime)-audioAnchor;
 }
 function playbackTime(){return mode==='play'?clamp(Math.max(playStartTime,elapsed()*rate),0,current?.duration||0):mode==='practice'?elapsed()*rate:mode==='record'?elapsed():previewTime}
 function selectedNote(){return current?.notes.find(n=>n.id===selectedId)||null}
 function resetPreview(){previewTime=playStartTime=0;selectedId=null;previewDrag=null;noteBoxes=[];repeatCache=null}
 function refreshNoteTools(){const n=selectedNote(),show=!!n&&mode==='idle'&&selectedNotes().some(a=>a.id===n.id);el('pfNoteTools').hidden=!show;if(show){el('pfSelectedNote').textContent=name(n.midi);el('pfSelectedNote').title=name(n.midi)+' · '+n.start.toFixed(3).replace('.',',')+' s';for(const [id,hand] of [['pfLeftHand','left'],['pfRightHand','right']]){el(id).setAttribute('aria-pressed',String(n.hand===hand));el(id).style.setProperty('--pf-hand-color',hcolor(hand));}}}
 function selectNote(id){selectedId=id;refreshNoteTools()}
 function assignHand(hand){if(mode!=='idle')return;const n=selectedNote();if(!n||n.hand===hand)return;n.hand=hand;repeatCache=null;dirty=true;if(!selectedNotes().some(a=>a.id===n.id))selectNote(null);sync();say('Nota asignada a la mano '+(hand==='left'?'izquierda.':'derecha.'));draw()}
 el('pfLeftHand').onclick=()=>assignHand('left');el('pfRightHand').onclick=()=>assignHand('right');
 function movePitch(pitch){if(mode!=='idle')return;const n=selectedNote();if(!n||!int(pitch,0,127)||pitch===n.midi)return;n.midi=pitch;repeatCache=null;current.notes.sort((a,b)=>a.start-b.start||a.midi-b.midi||a.end-b.end);dirty=true;sync();say('Altura cambiada a '+name(pitch)+'.');draw()}
 function seekPreview(t){if(!current||mode!=='idle')return;previewTime=clamp(t,0,current.duration);el('pfStop').disabled=previewTime<=0;draw()}
 function toneOn(m,tag,v){if(!audio){audio=getAudio();audio?.resume?.().catch(()=>{})}if(audio)sound(m,audio.currentTime,.25,heldId(tag),v)}
 function toneOff(tag){release(heldId(tag))}
 function stopKeys(){for(const tag of [...pressed.keys(),...deferred.keys()])toneOff(tag);pressed.clear();deferred.clear();pointer.clear();touchLatencies.length=0;recentTouchStamps.length=0;pedals.clear();for(const k of layout)delete k.b.dataset.keyboardHeld;paintKeys()}
 function noteOn(m,t,tag,v=null,ch=null){
  if(mode==='play'||mode==='pending')return;
  if(pressed.has(tag))noteOff(m,t,tag);if(deferred.has(tag)){toneOff(tag);deferred.delete(tag)}
  pressed.set(tag,{midi:m,at:t,velocity:v,channel:ch});toneOn(m,tag,v);
  if(cap&&(mode==='record'||mode==='practice'))cap.on(m,t,tag,v,ch);
  if((mode==='idle'||mode==='record')&&(m<lo||m>hi)&&input==='midi'){setRange(m,m)}
  paintKeys();
 }
 function noteOff(m,t,tag,offVelocity=null){
  const n=pressed.get(tag);if(!n)return;pressed.delete(tag);
  if(cap)cap.off(tag,t,offVelocity);recent.push({...n,end:t});recent=recent.filter(a=>a.end>clock()-8).slice(-1000);
  if(n.channel!==null&&pedals.get(n.channel)){deferred.set(tag,n)}else toneOff(tag);paintKeys();
 }
 function handleCC(channel,cc,value,t){
  if(![64,120,121,123].includes(cc))return;if(cc===64&&cap)cap.cc(channel,value,t);pedals.set(channel,cc===64&&value>=64);
  if(cc!==64||value<64)for(const [tag,n] of deferred)if(n.channel===channel){toneOff(tag);deferred.delete(tag)}
 }
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 function keyGeometry(){
  const width=keys.clientWidth||d.clientWidth||root.innerWidth||390,stageHeight=keys.getBoundingClientRect().height+canvas.getBoundingClientRect().height;
  const phone=typeof root.PracticaArcade?.devicePhone==='function'?root.PracticaArcade.devicePhone():Math.min(root.screen?.width||width,root.screen?.height||root.innerHeight||844)<600;
  return {width,stageHeight,...recorderGeometry(width,stageHeight||root.innerHeight||844,phone)};
 }
 function whiteIndex(m,upper=false){
  const i=whitePitches.findIndex(v=>v>=m);
  return i<0?whitePitches.length-1:upper||whitePitches[i]===m?i:Math.max(0,i-1);
 }
 function whiteWindow(start,count){
  const g=keyGeometry();count=clamp(Math.round(count),g.minCount,g.maxCount);
  const first=clamp(Math.round(start),0,whitePitches.length-count);
  lo=whitePitches[first];hi=whitePitches[first+count-1];
  const all=Array.from({length:hi-lo+1},(_,i)=>lo+i),w=1/count;
  layout=[];let wi=0;
  keys.replaceChildren();for(const m of all){const dark=black(m),x=dark?wi*w-w*.31:wi*w,width=dark?w*.62:w;if(!dark)wi++;const b=document.createElement('button');b.type='button';b.className='pf-key '+(dark?'black':'white');b.dataset.midi=m;b.setAttribute('aria-label',name(m));b.style.left=(x*100)+'%';b.style.width=(width*100)+'%';if(!dark)b.textContent=name(m);keys.append(b);layout.push({m,x,w:width,b})}
  keys.style.setProperty('--pf-white-count',count);
  keys.style.setProperty('--pf-key-height',(g.width/count*g.ratio)+'px');
  el('pfRange').textContent=name(lo)+' – '+name(hi);
  const grip=el('pfGrip');grip.setAttribute('aria-valuenow',String(Math.round((g.maxCount-count)/Math.max(1,g.maxCount-g.minCount)*100)));grip.setAttribute('aria-valuetext','Teclado de '+count+' teclas blancas · '+el('pfRange').textContent);
  lastGeometryWidth=g.width;lastGeometryHeight=g.stageHeight;paintKeys();
 }
 function setRange(a,b,count=null){
  const g=keyGeometry();
  count=count??preferredCount??g.defaultCount;count=clamp(count,g.minCount,g.maxCount);
  const left=whiteIndex(a),right=whiteIndex(b,true),center=(left+right)/2;
  whiteWindow(Math.round(center-(count-1)/2),count);
 }
 function canPan(){return mode!=='pending'&&!pressed.size&&!previewDrag}
 function resizeKeys(value){
  const g=keyGeometry(),count=clamp(Math.round(g.width*g.ratio/Math.max(1,value)),g.minCount,g.maxCount);
  preferredCount=count;setRange(lo,hi,count);
 }
 const grip=el('pfGrip');
 grip.addEventListener('pointerdown',e=>{if(e.button!==0||gripDrag||pressed.size||mode==='pending')return;try{grip.setPointerCapture(e.pointerId)}catch{}e.preventDefault();gripDrag={id:e.pointerId,x:e.clientX,y:e.clientY,start:whitePitches.indexOf(lo),count:layout.filter(k=>!black(k.m)).length,width:keys.clientWidth,height:keys.getBoundingClientRect().height,axis:null,last:0};});
 grip.addEventListener('pointermove',e=>{const g=gripDrag;if(!g||g.id!==e.pointerId||pressed.size)return;const dx=e.clientX-g.x,dy=e.clientY-g.y;if(!g.axis){if(Math.max(Math.abs(dx),Math.abs(dy))<6)return;g.axis=Math.abs(dx)>Math.abs(dy)?'x':'y'}e.preventDefault();if(g.axis==='x'&&canPan()){const n=Math.round(-dx/Math.max(1,g.width/g.count));if(n!==g.last){g.last=n;whiteWindow(g.start+n,g.count)}}else if(g.axis==='y'){resizeKeys(g.height-dy)}});
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])grip.addEventListener(ev,e=>{if(gripDrag?.id===e.pointerId)gripDrag=null});
 grip.addEventListener('keydown',e=>{if(pressed.size||mode==='pending')return;if(['ArrowLeft','ArrowRight'].includes(e.key)&&canPan()){e.preventDefault();whiteWindow(whitePitches.indexOf(lo)+(e.key==='ArrowRight'?1:-1),layout.filter(k=>!black(k.m)).length)}else if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();resizeKeys(keys.getBoundingClientRect().height+(e.key==='ArrowUp'?15:-15));}});
 // Recompute only when the available canvas/keyboard size or width changes.
 // A panel resize while touching keys must never rebuild their contact targets.
 function reflowKeys(){if(!d.open||pressed.size||gripDrag||previewDrag)return;const g=keyGeometry();if(panel&&Math.abs(g.width-lastGeometryWidth)<1)return;if(Math.abs(g.width-lastGeometryWidth)<1&&Math.abs(g.stageHeight-lastGeometryHeight)<3)return;const count=clamp(preferredCount??g.defaultCount,g.minCount,g.maxCount),actual=layout.filter(k=>!black(k.m)).length;if(count===actual){keys.style.setProperty('--pf-key-height',(g.width/count*g.ratio)+'px');lastGeometryWidth=g.width;lastGeometryHeight=g.stageHeight;return;}setRange(lo,hi,count);}
 if(typeof ResizeObserver==='function'){const observer=new ResizeObserver(reflowKeys);observer.observe(d);observer.observe(canvas);}
 function fitRecord(){const ns=selectedNotes();if(!ns.length)return;let a=Math.min(...ns.map(n=>n.midi)),b=Math.max(...ns.map(n=>n.midi)),g=keyGeometry(),span=whiteIndex(b,true)-whiteIndex(a)+1;setRange(a,b,Math.max(preferredCount??g.defaultCount,span))}
 function paintKeys(){
  const down=new Set([...pressed.values()].map(n=>n.midi)),lit=new Map(),t=playbackTime();
  if(mode==='play'||mode==='practice')for(const n of selectedNotes())if(n.start<=t&&n.end>t){const previous=lit.get(n.midi);lit.set(n.midi,previous&&previous!==n.hand?'both':n.hand)}
  for(const k of layout){const hand=lit.get(k.m)|| (k.m<60?'left':'right');k.b.classList.toggle('down',down.has(k.m));k.b.style.setProperty('--key-light',hand==='both'?'linear-gradient(90deg,'+hcolor('left')+' 50%,'+hcolor('right')+' 50%)':hcolor(hand));k.b.classList.toggle('lit',lit.has(k.m))}
 }
 function keyAt(point){const n=document.elementFromPoint(point.clientX,point.clientY)?.closest('#pfKeyboard .pf-key');return n?Number(n.dataset.midi):null}
 function knownStamps(){return [...recentTouchStamps,...[...pointer.values()].flatMap(p=>[p.startStamp,p.lastStamp])]}
 function rememberStamp(e){if(Number.isFinite(e?.timeStamp)){recentTouchStamps.push(e.timeStamp);if(recentTouchStamps.length>32)recentTouchStamps.shift()}}
 function contactTime(e,id,ending=false,priorStamps=null,receivedAt=null){
  const stamp=Number(e?.timeStamp),raw=eventTime(e),receipt=receivedAt??clock(),own=pointer.get(id);
  const stamps=priorStamps??knownStamps();
  const at=recorderContactTime(raw,receipt,stamp,stamps,ending?own?.at??null:null,touchLatencies);
  if(at===raw&&receipt-raw>=0&&receipt-raw<=.06){touchLatencies.push(receipt-raw);if(touchLatencies.length>32)touchLatencies.shift()}
  return {at,stamp};
 }
 function contactDown(id,m,e,stamps=null,receipt=null){
  if(input!=='touch'||mode==='play'||mode==='pending'||pointer.has(id)||m===null)return;
  const {at,stamp}=contactTime(e,id,false,stamps,receipt);pointer.set(id,{m,at,startStamp:stamp,lastStamp:stamp});noteOn(m,at,'touch:'+id);
 }
 function contactUp(id,e,stamps=null,receipt=null){
  const key=pointer.get(id);if(!key)return;
  const {at}=contactTime(e,id,true,stamps,receipt);pointer.delete(id);noteOff(key.m,at,'touch:'+id);if(!pressed.size)reflowKeys();
 }
 const fromNativeTouch=e=>nativeTouch&&e.pointerType==='touch';
 // Native Touch Events are authoritative for independent fingers; a
 // duplicate or cancelled PointerEvent may not end a native contact.
 keys.addEventListener('pointerdown',e=>{if(fromNativeTouch(e)||(e.pointerType!=='touch'&&e.button!==0))return;const m=keyAt(e);if(m===null)return;if(e.cancelable)e.preventDefault();try{keys.setPointerCapture(e.pointerId)}catch{}contactDown('p'+e.pointerId,m,e);rememberStamp(e)});
 keys.addEventListener('pointermove',e=>{if(!fromNativeTouch(e)){const p=pointer.get('p'+e.pointerId);if(p)p.lastStamp=e.timeStamp}});
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])keys.addEventListener(ev,e=>{if(!fromNativeTouch(e)){contactUp('p'+e.pointerId,e);rememberStamp(e)}});
 keys.addEventListener('touchstart',e=>{if(e.cancelable)e.preventDefault();if(!nativeTouch)return;const stamps=knownStamps(),receipt=clock();for(const point of Array.from(e.changedTouches||[])){contactDown('t'+point.identifier,keyAt(point),e,stamps,receipt)}rememberStamp(e)},{passive:false});
 keys.addEventListener('touchmove',e=>{if(e.cancelable)e.preventDefault();if(!nativeTouch)return;for(const point of Array.from(e.changedTouches||[])){const p=pointer.get('t'+point.identifier);if(p)p.lastStamp=e.timeStamp}},{passive:false});
 for(const ev of ['touchend','touchcancel'])keys.addEventListener(ev,e=>{if(e.cancelable)e.preventDefault();if(!nativeTouch)return;const stamps=knownStamps(),receipt=clock();for(const point of Array.from(e.changedTouches||[]))contactUp('t'+point.identifier,e,stamps,receipt);rememberStamp(e)},{passive:false});
 for(const ev of ['contextmenu','selectstart','gesturestart','gesturechange','gestureend','dragstart'])for(const area of [keys,grip])area.addEventListener(ev,e=>{if(e.cancelable)e.preventDefault()},{passive:false});
 keys.addEventListener('keydown',e=>{if(!e.target.matches('.pf-key')||![' ','Enter'].includes(e.key))return;e.preventDefault();if(!e.repeat&&!e.target.dataset.keyboardHeld){e.target.dataset.keyboardHeld='1';contactDown('k'+e.target.dataset.midi,+e.target.dataset.midi,e)}});
 keys.addEventListener('keyup',e=>{if(!e.target.matches('.pf-key')||![' ','Enter'].includes(e.key))return;e.preventDefault();delete e.target.dataset.keyboardHeld;contactUp('k'+e.target.dataset.midi,e)});
 // Accessibility activation without a preceding keyboard press.
 keys.addEventListener('click',e=>{if(!e.detail&&input==='touch'&&e.target.matches('.pf-key')){const m=+e.target.dataset.midi,tag='access:'+m;noteOn(m,eventTime(e),tag);setTimeout(()=>noteOff(m,clock(),tag),180)}});
 function selectedNotes(){const h=el('pfHand').value;return (current?.notes||[]).filter(n=>h==='both'||n.hand===h)}
 function glassBar(c,x,y,width,height,hand,active){
  const color=hcolor(hand),radius=Math.min(6,width*.3,height*.28),bottom=y+height;
  c.save();c.beginPath();if(c.roundRect)c.roundRect(x,y,width,height,radius);else c.rect(x,y,width,height);
  const alpha=a=>/^#[\da-f]{6}$/i.test(color)?color+Math.round(a*255).toString(16).padStart(2,'0'):color;
  const fill=c.createLinearGradient(x,y,x+width,bottom);fill.addColorStop(0,alpha(.94));fill.addColorStop(.42,alpha(active?.99:.90));fill.addColorStop(1,alpha(.77));c.fillStyle=fill;c.fill();
  const reflection=c.createLinearGradient(x,y,x+width,y);reflection.addColorStop(0,'rgba(255,255,255,.21)');reflection.addColorStop(.15,'rgba(255,255,255,.10)');reflection.addColorStop(.35,'rgba(255,255,255,.025)');reflection.addColorStop(.78,'rgba(0,0,0,.10)');reflection.addColorStop(1,'rgba(255,255,255,.10)');c.fillStyle=reflection;c.fill();
  c.lineWidth=active?1.4:.8;c.strokeStyle=active?'rgba(246,255,255,.73)':'rgba(235,247,255,.36)';c.stroke();
  if(width>9&&height>11){c.beginPath();c.moveTo(x+radius,y+2);c.lineTo(x+width-radius,y+2);c.strokeStyle='rgba(255,255,255,.57)';c.lineWidth=1;c.stroke()}c.restore();
 }
 function draw(){
  if(!d.open)return;const r=canvas.getBoundingClientRect(),W=r.width,H=r.height;if(W<=0||H<=0)return;const dp=Math.min(2,root.devicePixelRatio||1);if(canvas.width!==Math.round(W*dp)||canvas.height!==Math.round(H*dp)){canvas.width=Math.round(W*dp);canvas.height=Math.round(H*dp)}
  const c=canvas.getContext('2d');c.setTransform(dp,0,0,dp,0,0);c.fillStyle='#18273b';c.fillRect(0,0,W,H);c.strokeStyle='#30435a';c.lineWidth=1;
  for(const k of layout.filter(k=>!black(k.m))){c.beginPath();c.moveTo(k.x*W,0);c.lineTo(k.x*W,H);c.stroke()}
  const now=clock(),t=playbackTime(),scale=Math.max(70,H/3.5),falling=mode==='play'||mode==='practice'||!!current&&['idle','pending'].includes(mode);
  const ns=falling?selectedNotes():[...recent.filter(n=>n.end>now-H/scale-1).map(n=>({midi:n.midi,start:n.at,end:n.end,hand:n.midi<60?'left':'right'})),...[...pressed.values()].map(n=>({midi:n.midi,start:n.at,end:now,hand:n.midi<60?'left':'right'}))];
  noteBoxes=[];
  // The actual written attack/release remain in the data. A small visual gap
  // distinguishes consecutive notes on the same key without changing timing.
  if(falling&&(!repeatCache||repeatCache.record!==current||repeatCache.hand!==el('pfHand').value)){const nextAttack=new Map(),nextById=new Map();for(let i=ns.length-1;i>=0;i--){const n=ns[i],next=nextAttack.get(n.midi);if(next!=null&&next>n.start)nextById.set(n.id,next);nextAttack.set(n.midi,n.start);}repeatCache={record:current,hand:el('pfHand').value,nextById};}const nextById=falling?repeatCache.nextById:new Map();
  for(const n of ns){if(falling){if(n.start>t+H/scale)break;if(n.end<t)continue;}const pitch=previewDrag?.axis==='x'&&previewDrag.note===n.id?previewDrag.pitch:n.midi,k=layout.find(a=>a.m===pitch);if(!k)continue;const rawHeight=(n.end-n.start)*scale,next=nextById.get(n.id),gap=falling&&next!=null&&next<=n.end+.00001?Math.min(4,rawHeight*.2,scale*.04):0;const y=falling?H-(n.end-t)*scale+gap:H-(now-n.start)*scale,bot=falling?H-(n.start-t)*scale:H-(now-n.end)*scale;if(bot<0||y>H)continue;const x=k.x*W+1,width=Math.max(2,k.w*W-2),top=Math.max(0,y),bottom=Math.min(H,bot);if(bottom<=top)continue;glassBar(c,x,top,width,bottom-top,n.hand,bot>=H-2);if(falling&&mode==='idle'){noteBoxes.push({id:n.id,x,y:top,w:width,h:bottom-top,pitch:n.midi});if(n.id===selectedId){c.save();c.strokeStyle='#fff';c.lineWidth=2;c.strokeRect(x+.5,top+.5,Math.max(1,width-1),Math.max(1,bottom-top-1));c.restore();}}}
  c.fillStyle='#bf263e';c.fillRect(0,H-2,W,2);const shown=mode==='record'||falling?Math.max(0,t):0,timing=mode==='record'||mode==='play'||mode==='practice'?activeTiming:current?.timing||readTiming();el('pfClock').textContent=timing.mode==='tempo'?Math.floor(shown*timing.bpm/60/timing.beats)+1+'.'+(Math.floor(shown*timing.bpm/60)%timing.beats+1)+' · '+shown.toFixed(3).replace('.',',')+' s':Math.round(shown*1000)+' ms';el('pfClock').title=timing.mode==='tempo'?timing.bpm+' ppm · '+timing.beats+'/4':'Tiempo real en milisegundos';paintKeys();
 }
 // The falling-note canvas is an independent editor surface, never a keyboard
 // contact. Direction lock lets a vertical gesture on a note still seek.
 function pointInCanvas(e){const r=canvas.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top,W:r.width,H:r.height}}
 function hitNote(x,y){return noteBoxes.filter(b=>x>=b.x-2&&x<=b.x+b.w+2&&y>=b.y-3&&y<=b.y+b.h+3).sort((a,b)=>Math.abs(a.x+a.w/2-x)-Math.abs(b.x+b.w/2-x)||Math.abs(a.y+a.h/2-y)-Math.abs(b.y+b.h/2-y))[0]||null}
 function pitchAtCenter(x,W){let closest=null,error=Infinity;for(const k of layout){const e=Math.abs((k.x+k.w/2)*W-x);if(e<error){error=e;closest=k.m}}return closest}
 canvas.addEventListener('pointerdown',e=>{if(!current||!['idle','play'].includes(mode)||previewDrag||(e.pointerType!=='touch'&&e.button!==0))return;if(e.cancelable)e.preventDefault();if(e.pointerType!=='touch')canvas.focus({preventScroll:true});if(mode==='play')pausePlayback();const point=pointInCanvas(e),box=hitNote(point.x,point.y);try{canvas.setPointerCapture(e.pointerId)}catch{}previewDrag={id:e.pointerId,x:point.x,y:point.y,W:point.W,scale:Math.max(70,point.H/3.5),time:previewTime,note:box?.id||null,pitch:box?.pitch??null,center:box?box.x+box.w/2:0,axis:null};});
 canvas.addEventListener('pointermove',e=>{const g=previewDrag;if(!g||g.id!==e.pointerId||mode!=='idle')return;const p=pointInCanvas(e),dx=p.x-g.x,dy=p.y-g.y;if(!g.axis){if(Math.max(Math.abs(dx),Math.abs(dy))<6)return;g.axis=g.note&&Math.abs(dx)>Math.abs(dy)?'x':'y';selectNote(g.axis==='x'?g.note:null)}if(e.cancelable)e.preventDefault();if(g.axis==='x'){g.pitch=pitchAtCenter(g.center+dx,g.W)??g.pitch;draw()}else seekPreview(g.time+dy/g.scale)});
 function finishPreviewDrag(e,cancel=false){const g=previewDrag;if(!g||g.id!==e.pointerId)return;previewDrag=null;if(cancel){if(g.axis==='y')seekPreview(g.time);draw();return}if(g.axis==='x'&&g.note){selectNote(g.note);movePitch(g.pitch)}else if(!g.axis){selectNote(g.note)}draw();}
 canvas.addEventListener('pointerup',e=>finishPreviewDrag(e));for(const ev of ['pointercancel','lostpointercapture'])canvas.addEventListener(ev,e=>finishPreviewDrag(e,true));
 canvas.addEventListener('wheel',e=>{if(!current||!['idle','play'].includes(mode))return;e.preventDefault();if(mode==='play')pausePlayback();selectNote(null);const H=canvas.getBoundingClientRect().height,scale=Math.max(70,H/3.5),delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?H:1);seekPreview(previewTime+delta/scale)},{passive:false});
 canvas.addEventListener('keydown',e=>{if(!current||mode!=='idle')return;const note=selectedNote();if(['ArrowUp','ArrowDown','PageUp','PageDown','Home','End'].includes(e.key)){e.preventDefault();selectNote(null);seekPreview(e.key==='Home'?0:e.key==='End'?current.duration:previewTime+(['ArrowDown','PageDown'].includes(e.key)?1:-1)*(e.key.startsWith('Page')?2:.25))}else if(note&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();const p=clamp(note.midi+(e.key==='ArrowRight'?1:-1),0,127);if(p<lo||p>hi)setRange(p,p);movePitch(p)}else if(e.key==='Enter'){e.preventDefault();const n=selectedNotes().find(n=>n.end>previewTime);if(n){seekPreview(n.start);if(n.midi<lo||n.midi>hi)setRange(n.midi,n.midi);selectNote(n.id);draw()}}else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();selectNote(null);draw()}});
 for(const ev of ['contextmenu','selectstart','gesturestart','gesturechange','gestureend','dragstart'])canvas.addEventListener(ev,e=>{if(e.cancelable)e.preventDefault()},{passive:false});
 function refresh(){
  try{history=repo.load()}catch(e){say(e.message);history=[]}
  el('pfLibrary').replaceChildren(new Option(history.length?'Grabaciones guardadas':'Sin grabaciones guardadas',''),...history.map(r=>new Option(r.title,r.id)));el('pfLibrary').value=history.some(r=>r.id===current?.id)?current.id:'';
  for(const [id,key] of [['pfTitle','title'],['pfSubtitle','subtitle'],['pfComposer','composer'],['pfPerformer','performer']])el(id).value=current?.[key]||'';
  if(!selectedNote())selectedId=null;
  syncTiming();sync();
 }
 const actions=d.querySelector('.pf-actions');let panel='';
 function showPanel(next,focusBack=false){const previous=panel;panel=next;actions.hidden=!panel;for(const [id,key] of [['pfMenu','settings'],['pfFolder','library']]){el(id).setAttribute('aria-expanded',String(panel===key));el(key==='settings'?'pfSettingsPanel':'pfLibraryPanel').hidden=panel!==key;}if(panel)actions.scrollTop=0;else if(focusBack&&previous)el(previous==='settings'?'pfMenu':'pfFolder').focus({preventScroll:true});reflowKeys();}
 el('pfMenu').onclick=()=>showPanel(panel==='settings'?'':'settings');el('pfFolder').onclick=()=>showPanel(panel==='library'?'':'library');
 function sync(){const busy=mode!=='idle',ready=!!current?.notes?.length,playing=mode==='play';d.dataset.mode=mode;
  if(busy&&panel)showPanel('');el('pfMenu').disabled=el('pfFolder').disabled=busy;el('pfFolder').toggleAttribute('data-unsaved',dirty);const fileLabel=dirty?'Grabaciones · cambios sin guardar':'Grabaciones';el('pfFolder').title=fileLabel;el('pfFolder').setAttribute('aria-label',fileLabel);
  for(const id of ['pfInput','pfMidiConnect','pfMidiDevices','pfLibrary','pfImport','pfHand','pfRate','pfTitle','pfSubtitle','pfComposer','pfPerformer','pfMetronome','pfAutoQuantize','pfQuantizeGrid','pfRestoreTiming','pfBpm','pfBeats','pfKeyNames','pfPlayClick'])el(id).disabled=busy;
  for(const id of ['pfLower','pfHigher'])el(id).disabled=mode==='pending';
  el('pfRecord').disabled=busy||input==='midi'&&!midi;el('pfStop').disabled=!busy&&(!ready||previewTime<=0);el('pfPlay').disabled=(!playing&&busy)||!ready||!selectedNotes().length;el('pfPractice').disabled=busy||!ready||!selectedNotes().length||input==='midi'&&!midi;
  if(lastPlaying!==playing){lastPlaying=playing;const label=playing?'Pausar':'Reproducir',control=el('pfPlay');control.innerHTML=(playing?pauseIcon:playIcon)+'<span>'+label+'</span>';control.setAttribute('aria-label',label);control.title=label;}refreshNoteTools();
  el('pfSave').disabled=busy||!ready||!dirty;el('pfExport').disabled=busy||!ready;el('pfEditScore').hidden=typeof onEditScore!=='function';el('pfEditScore').disabled=busy||!ready;el('pfDelete').disabled=busy||!history.some(r=>r.id===current?.id);el('pfVelocity').disabled=el('pfPedal').disabled=busy||current?.input!=='midi'||input!=='midi';
  el('pfMidiConnect').hidden=input!=='midi';el('pfMidiDevices').hidden=input!=='midi'||!el('pfMidiDevices').options.length;keys.dataset.input=input;
 }
 async function connect(){
  if(!root.PianoMIDI.supported()){say('Este navegador no admite MIDI USB. Usa el piano táctil o Chrome/Edge.');return}
  try{const a=await root.PianoMIDI.listInputs();const select=el('pfMidiDevices'),old=select.value;select.replaceChildren(...a.map(v=>new Option(v.name,v.id)));if(a.some(v=>v.id===old))select.value=old;if(!a.length)throw Error('Conecta un teclado MIDI por USB.');await attach()}catch(e){say(e.message)}sync()
 }
 async function attach(){const token=++epoch;midi?.stop();midi=null;stopKeys();const source=root.PianoMIDI.createInput({deviceId:el('pfMidiDevices').value,onNoteOn:(m,t,tag,v)=>{if(token===epoch)noteOn(m,t,tag,v,Number(tag.split(':')[1]))},onNoteOff:(m,t,tag,v)=>{if(token===epoch)noteOff(m,t,tag,v)},onControlChange:(ch,cc,v,t)=>{if(token===epoch)handleCC(ch,cc,v,t)},onDisconnect:()=>{if(token===epoch){midi=null;stop();stopKeys();say('Teclado MIDI desconectado. Se conserva lo capturado.');sync()}}});await source.start();if(token!==epoch){source.stop();return}midi=source;say('Teclado MIDI conectado.');sync()}
 el('pfInput').onchange=()=>{++epoch;midi?.stop();midi=null;stopKeys();input=el('pfInput').value;sync();say(input==='midi'?'Conecta el teclado MIDI.':'Piano táctil listo.')};
 el('pfMidiConnect').onclick=connect;el('pfMidiDevices').onchange=()=>attach().catch(e=>{say(e.message);sync()});
 el('pfHand').onchange=()=>{repeatCache=null;if(!selectedNotes().some(n=>n.id===selectedId))selectNote(null);fitRecord();sync();draw()};
 // AudioContext's monotonic clock controls the playback timeline, while
 // event timestamps from touch/MIDI remain the original recorded times.
 function scheduleAudio(){
  if(!audio||!['record','play','practice'].includes(mode))return;
  const now=audio.currentTime,horizon=now+.2;
  if(mode==='play')while(startIndex<playPlan.length&&audioAnchor+playPlan[startIndex].at<=horizon){
   const n=playPlan[startIndex++],originalAt=audioAnchor+n.at,end=originalAt+n.duration,at=Math.max(originalAt,audioAnchor+playStartTime/rate);
   if(end<=now||end<=at)continue;
   const node=sound(n.midi,Math.max(now,at),Math.max(.001,end-Math.max(now,at)),null,n.velocity);if(node)guideNodes.push(node);
  }
  if(metroEnabled&&activeTiming.mode==='tempo'){
   const beat=60/activeTiming.bpm/rate;
   while(audioAnchor+metroIndex*beat<=horizon){
    const at=audioAnchor+metroIndex*beat;
    if(mode!=='record'&&at>=audioAnchor+current.duration/rate)break;
    if(at>=now-.025){const node=click?.(metroIndex%activeTiming.beats===0,Math.max(now,at));if(node)guideNodes.push(node)}
    metroIndex++;
   }
  }
 }
 function pausePlayback(){if(mode!=='play')return;previewTime=playbackTime();mode='idle';clearInterval(scheduleTimer);scheduleTimer=0;stopSound(guideNodes);guideNodes=[];stopKeys();sync();say('Reproducción en pausa.');draw()}
 function loop(){if(!d.open)return;const t=elapsed();if(mode==='record'&&(t>=MAX||cap.notes.length+cap.held.size>=COUNT))stop();else if(mode==='play'||mode==='practice'){
   if(t>=current.duration/rate+.12)stop(true);else if(mode==='practice')say(t<0?'Prepárate… '+Math.ceil(-t):'Toca cuando las barras llegan al teclado.');
  }else if(mode==='record'&&activeTiming.mode==='tempo')say(t<0?'Cuenta de entrada · '+Math.max(1,Math.ceil(-t*activeTiming.bpm/60)):'Grabando · '+activeTiming.bpm+' ppm · '+activeTiming.beats+'/4'+(activeTiming.quantize?' · Cuantización al terminar':''));
  draw();frame=requestAnimationFrame(loop)}
 async function start(kind){
  if(mode!=='idle')return;if(kind==='record'&&dirty&&!confirm('¿Descartar cambios sin guardar?'))return;
  if(kind!=='record'&&!selectedNotes().length)return;
  stopKeys();recent=[];mode='pending';sync();audio=getAudio();if(!audio){mode='idle';sync();say('Audio no disponible.');return}
  const request=pending={};try{await audio.resume();await prepare?.(audio)}catch(e){if(pending===request){mode='idle';sync();say(e?.message||'No se pudo activar el audio.')}return}if(pending!==request||!d.open)return;pending=null;
  rate=kind==='record'?1:Number(el('pfRate').value)||1;activeTiming=kind==='record'?readTiming():timingSettings(current.timing);
  if(kind==='record')el('pfRate').value='1';
  metroEnabled=activeTiming.mode==='tempo'&&(kind==='record'?activeTiming.metronome!==false:el('pfPlayClick').checked);
  const lead=kind==='record'&&metroEnabled?60/activeTiming.bpm*activeTiming.beats+.08:kind==='practice'?2:kind==='play'?.04:0;
  playStartTime=kind==='play'&&previewTime<current.duration-.00001?previewTime:0;
  anchor=clock()+lead;audioAnchor=audio.currentTime+lead-playStartTime/rate;metroIndex=kind==='record'&&metroEnabled?-activeTiming.beats:kind==='play'&&metroEnabled?Math.ceil(playStartTime/(60/activeTiming.bpm)-.00001):0;
  cap=kind==='play'?null:capture(input,anchor);startIndex=0;playPlan=kind==='play'?schedulePlan(current,selectedNotes(),rate).filter(n=>n.at+n.duration>playStartTime/rate):[];mode=kind;
  clearInterval(scheduleTimer);scheduleAudio();scheduleTimer=setInterval(scheduleAudio,25);
  if(kind==='record'){current=null;dirty=false;resetPreview();say('Grabando… las barras suben mientras tocas.')}else{selectNote(null);if(kind==='practice')fitRecord();say(kind==='play'?'Escuchando la interpretación grabada.':'Prepárate… 2')};sync()
 }
 function stop(completed=false){
  if(mode==='idle'){if(current){resetPreview();sync();draw();say('Al inicio de la grabación.')}return;}const old=mode;pending=null;mode='idle';clearInterval(scheduleTimer);scheduleTimer=0;stopSound(guideNodes);guideNodes=[];const data=cap?.finish(clock());cap=null;stopKeys();
  if(old==='record'&&data?.notes.length){current=validate({format:FORMAT,version:VERSION,id:uid(),title:'Grabación '+new Date().toLocaleString('es-ES'),subtitle:'',composer:'',performer:profile.name||'',input,created:Date.now(),timing:activeTiming,...quantizeTake(data,activeTiming)});dirty=true;el('pfHand').value='both';resetPreview();fitRecord();say('Grabación lista'+(activeTiming.quantize?' · Cuantizada.':'.')+' Pulsa Reproducir o arrastra las barras para editar.')}
  else if(old==='record'){resetPreview();say('No se grabaron notas.');}
  else if(old==='practice'&&completed&&data){const r=score(selectedNotes(),data,rate,{velocity:input==='midi'&&current.input==='midi'&&el('pfVelocity').checked,pedal:input==='midi'&&current.input==='midi'&&el('pfPedal').checked,referencePedal:current.pedal});say(r.points+' / 1000 puntos · '+r.correct+' aciertos · '+r.missed+' omitidas · '+r.extra+' extra. No se mezcla con el ranking de partituras.')}
  else say(old==='practice'?'Práctica detenida sin puntuación.':'Reproducción detenida.');if(old==='play'||old==='practice')resetPreview();refresh();draw()
 }
 el('pfRecord').onclick=()=>start('record');el('pfStop').onclick=()=>stop();el('pfPlay').onclick=()=>mode==='play'?pausePlayback():start('play');el('pfPractice').onclick=()=>start('practice');
 el('pfLower').onclick=()=>{if(!canPan())return;whiteWindow(whitePitches.indexOf(lo)-7,layout.filter(k=>!black(k.m)).length)};el('pfHigher').onclick=()=>{if(!canPan())return;whiteWindow(whitePitches.indexOf(lo)+7,layout.filter(k=>!black(k.m)).length)};
 for(const [id,key] of [['pfTitle','title'],['pfSubtitle','subtitle'],['pfComposer','composer'],['pfPerformer','performer']])el(id).oninput=()=>{if(current){current[key]=el(id).value;dirty=true;sync()}};
 el('pfSave').onclick=()=>{try{current=repo.save(current);dirty=false;refresh();say('Grabación guardada en este dispositivo.')}catch(e){say(e.message)}};
 el('pfLibrary').onchange=()=>{if(!el('pfLibrary').value)return;if(dirty&&!confirm('¿Descartar cambios sin guardar?')){refresh();return}current=history.find(r=>r.id===el('pfLibrary').value);el('pfRate').value='1';dirty=false;resetPreview();fitRecord();refresh();say('Grabación abierta.')};
 el('pfDelete').onclick=()=>{if(current&&confirm('¿Eliminar esta grabación del dispositivo?'))try{repo.remove(current.id);current=null;dirty=false;resetPreview();refresh();say('Grabación eliminada.')}catch(e){say(e.message)}};
 el('pfImport').onclick=()=>{const f=el('pfFile');if(/iPad|iPhone|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)f.removeAttribute('accept');f.click()};
 el('pfFile').onchange=async()=>{const f=el('pfFile').files[0];el('pfFile').value='';if(!f||mode!=='idle'||dirty&&!confirm('¿Descartar cambios sin guardar?'))return;const request=pending={};mode='pending';sync();try{if(f.size>LIMIT)throw Error('Archivo demasiado grande.');let r=parse(await f.text());if(pending!==request||!d.open)return;if(history.some(n=>n.id===r.id)){if(!confirm('Ya existe esta grabación. ¿Conservar ambas como copias independientes?'))return;r={...r,id:uid()}}current=r;el('pfRate').value='1';dirty=true;resetPreview();fitRecord();refresh();showPanel('library');el('pfSave')?.scrollIntoView({block:'nearest'});say('Archivo abierto. Pulsa Guardar para conservarlo.')}catch(e){if(pending===request)say(e.message)}finally{if(pending===request){pending=null;mode='idle';sync()}}};
 el('pfExport').onclick=()=>{try{const r=validate(current),a=document.createElement('a'),u=URL.createObjectURL(new Blob([JSON.stringify(r)],{type:'application/json;charset=utf-8'}));a.href=u;a.download=(r.title.replace(/[^\p{L}\p{N}]+/gu,'-').slice(0,100)||'grabacion')+'.record';d.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),5000);say(r.rawDuration===undefined?'Archivo exportado con tiempos originales.':'Archivo exportado con tiempos cuantizados y originales.')}catch(e){say(e.message)}};
 el('pfEditScore').onclick=async()=>{if(mode!=='idle'||!current||!onEditScore)return;
  if(!confirm('¿Abrir una copia como partitura editable? Se aproximarán los tiempos al compás y la rejilla; los tiempos exactos, matices y pedal seguirán disponibles en la grabación original.'))return;
  try{await root.PracticaEditorReady?.();const draft=toEditableScore(current);close();await onEditScore(draft,()=>trigger.click());}
  catch(e){if(!d.open)trigger.click();say(e?.message||'No se pudo abrir la grabación en el editor.');}
 };
 function close(){if(mode!=='idle')stop();showPanel('');d.close()}
 trigger.hidden=false;trigger.onclick=()=>{if(canOpen&&!canOpen())return;visualPalette=palette?.()||{left:'#54a9ff',right:'#50d49a'};audio=getAudio();audio?.resume?.().then(()=>prepare?.(audio)).catch(e=>say(e?.message||'No se pudo cargar el piano.'));refresh();showPanel('');d.showModal();setRange(lo,hi);if(dirty)say('Borrador conservado en esta sesión. Guarda o exporta para conservarlo al cerrar la aplicación.');loop()};
 el('pfClose').onclick=close;d.oncancel=e=>{e.preventDefault();if(panel)showPanel('',true);else close()};d.onclose=()=>{if(mode!=='idle')stop();++epoch;midi?.stop();midi=null;stopKeys();cancelAnimationFrame(frame);recent=[]};document.addEventListener('visibilitychange',()=>{if(document.hidden&&d.open){if(mode==='play')pausePlayback();else if(mode!=='idle')stop();stopKeys()}});root.addEventListener?.('pagehide',()=>{if(d.open){stop();midi?.stop();stopKeys()}});
}
const api={FORMAT,VERSION,validate,parse,toEditableScore,hands,capture,soundedEnd,score,repository,mount,timingSettings,QUANTIZE_GRIDS,quantizeTake,restoreTiming,schedulePlan,recorderContactTime,recorderGeometry};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.PracticaPianoFree=api;
})(typeof globalThis==='undefined'?window:globalThis);
