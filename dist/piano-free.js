/* A free piano recording is performance data, never inferred notation. */
(function(root){
'use strict';
const FORMAT='practica-piano-libre', VERSION=1, MAX=600, COUNT=12000, LIMIT=8*1024*1024, PREFIX='practica.piano-free.v1.', black=m=>[1,3,6,8,10].includes(m%12), name=m=>['Do','Do♯','Re','Re♯','Mi','Fa','Fa♯','Sol','Sol♯','La','La♯','Si'][m%12]+(Math.floor(m/12)-1);
const time=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=MAX, int=(x,a,b)=>Number.isInteger(x)&&x>=a&&x<=b, str=(x,n,required=false)=>typeof x==='string'&&x.length<=n&&(!required||!!x.trim())&&!/[\x00-\x1f\x7f]/.test(x), uid=()=>root.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
function validate(r){
 if(!r||r.format!==FORMAT||r.version!==VERSION||!str(r.id,100,true)||!str(r.title,140,true)||!str(r.subtitle,140)||!str(r.composer,100)||!str(r.performer,100)||!['touch','midi'].includes(r.input)||!Number.isFinite(r.created)||r.created<0||!time(r.duration)||!Array.isArray(r.notes)||!r.notes.length||r.notes.length>COUNT||!Array.isArray(r.pedal)||r.pedal.length>COUNT*2)throw Error('Grabación libre no válida.');
 const ids=new Set(),notes=r.notes.map(n=>{
  if(!n||!str(n.id,100,true)||ids.has(n.id)||!int(n.midi,0,127)||!time(n.start)||!time(n.end)||n.start>=n.end||n.end>r.duration||!['right','left'].includes(n.hand)||(r.input==='midi'?(!int(n.velocity,1,127)||!int(n.channel,0,15)||n.releaseVelocity!=null&&!int(n.releaseVelocity,0,127)):(n.velocity!==null||n.channel!==null||n.releaseVelocity!=null)))throw Error('Nota o tiempo inválido.');
  ids.add(n.id);return {id:n.id,midi:n.midi,start:n.start,end:n.end,hand:n.hand,velocity:n.velocity,releaseVelocity:n.releaseVelocity??null,channel:n.channel,startMs:n.start*1000,endMs:n.end*1000};
 }).sort((a,b)=>a.start-b.start||a.midi-b.midi||a.end-b.end);
 const pedal=r.pedal.map(e=>{if(r.input!=='midi'||!e||!time(e.at)||e.at>r.duration||!int(e.channel,0,15)||!int(e.value,0,127))throw Error('Evento de pedal inválido.');return {at:e.at,channel:e.channel,value:e.value,atMs:e.at*1000}}).sort((a,b)=>a.at-b.at);
 return {format:FORMAT,version:VERSION,id:r.id,title:r.title,subtitle:r.subtitle,composer:r.composer,performer:r.performer,input:r.input,created:r.created,duration:r.duration,durationMs:r.duration*1000,timeUnit:'seconds',notes,pedal};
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
function mount({profile,getAudio,sound,release,stopSound,canOpen,palette}){
 const trigger=document.getElementById('pianoFreeOpen');if(!trigger||!profile)return;
 const $=id=>document.getElementById(id),d=document.createElement('dialog');d.id='pianoFreeDialog';d.setAttribute('aria-labelledby','pfHeading');
 d.innerHTML=`<header class="pf-head"><div><div class="overline">PIANO · MODO LIBRE</div><h2 id="pfHeading">Grabador</h2></div><button id="pfClose" aria-label="Cerrar grabador" type="button" class="button plain">Cerrar</button></header>
 <section class="pf-actions"><div class="pf-row"><label>Entrada <select id="pfInput" aria-label="Entrada del grabador"><option value="touch">Piano táctil</option><option value="midi">Piano USB MIDI</option></select></label><button id="pfMidiConnect" type="button" class="button secondary" hidden>Conectar MIDI</button><select id="pfMidiDevices" aria-label="Teclado MIDI" hidden></select><button id="pfRecord" class="button primary" type="button">● Grabar</button><button id="pfStop" class="button secondary" type="button" disabled>■ Detener</button><button id="pfPlay" class="button secondary" type="button">▶ Escuchar</button><button id="pfPractice" class="button secondary" type="button">Practicar</button></div>
 <div class="pf-row"><select id="pfLibrary" aria-label="Grabaciones guardadas"></select><button id="pfImport" class="button plain" type="button">Importar</button><button id="pfExport" class="button plain" type="button">Exportar</button><button id="pfSave" class="button primary" type="button">Guardar</button><input id="pfFile" type="file" accept=".record,application/json" hidden></div>
 <details id="pfDetails"><summary>Datos y opciones de grabación</summary><div class="pf-fields"><label>Título<input id="pfTitle" maxlength="140"></label><label>Subtítulo<input id="pfSubtitle" maxlength="140"></label><label>Autor<input id="pfComposer" maxlength="100"></label><label>Intérprete<input id="pfPerformer" maxlength="100"></label><label>Manos<select id="pfHand"><option value="both">Ambas manos</option><option value="right">Mano derecha</option><option value="left">Mano izquierda</option></select></label><label>Velocidad<select id="pfRate"><option value=".5">50%</option><option value=".75">75%</option><option value="1" selected>100%</option><option value="1.25">125%</option></select></label><label><input id="pfVelocity" type="checkbox"> Evaluar intensidad (MIDI)</label><label><input id="pfPedal" type="checkbox"> Evaluar pedal (MIDI)</label><label>Nota<select id="pfNote" aria-label="Nota para editar"></select></label><label>Mano de la nota<select id="pfNoteHand"><option value="right">Derecha</option><option value="left">Izquierda</option></select></label><button id="pfDelete" type="button" class="button plain">Eliminar grabación</button></div><small>La mano se propone por registro y contexto; puedes corregirla. Se conservan los tiempos y no se genera partitura.</small></details>
 </section><div class="pf-stage"><div class="pf-status"><span id="pfStatus" role="status">Toca para improvisar. Graba cuando quieras conservar tu interpretación.</span><time id="pfClock">0,00 s</time></div><canvas id="pfCanvas" aria-label="Barras de notas ascendentes durante la grabación y descendentes durante la práctica"></canvas><div class="pf-register"><button id="pfLower" type="button" aria-label="Registro más grave">‹</button><span id="pfRange"></span><button id="pfHigher" type="button" aria-label="Registro más agudo">›</button></div><div id="pfKeyboard" aria-label="Teclado táctil"></div></div>`;
 document.body.append(d);
 const canvas=$('pfCanvas'),keys=$('pfKeyboard'),el=id=>$(id),repo=repository(root.localStorage,profile.id);let mode='idle',current=null,dirty=false,cap=null,midi=null,input='touch',audio=null,epoch=0,anchor=0,startIndex=0,frame=0,guideNodes=[],lo=48,hi=72,layout=[],pressed=new Map(),deferred=new Map(),pedals=new Map(),recent=[],pointer=new Map(),history=[],rate=1,played=[],pending=null;
 let visualPalette={left:'#54a9ff',right:'#50d49a'};
 const clock=()=>performance.now()/1000,eventTime=e=>{const now=performance.now(),raw=Number(e?.timeStamp),at=raw>1e12?raw-(performance.timeOrigin||0):raw;return Number.isFinite(at)&&at>0&&Math.abs(now-at)<60000?at/1000:now/1000}, say=x=>el('pfStatus').textContent=x, hcolor=h=>visualPalette[h==='left'?'left':'right'], heldId=tag=>'piano-free:'+tag;
 function toneOn(m,tag,v){if(!audio){audio=getAudio();audio?.resume?.().catch(()=>{})}if(audio)sound(m,audio.currentTime,.25,heldId(tag),v)}
 function toneOff(tag){release(heldId(tag))}
 function stopKeys(){for(const tag of [...pressed.keys(),...deferred.keys()])toneOff(tag);pressed.clear();deferred.clear();pointer.clear();pedals.clear();paintKeys()}
 function noteOn(m,t,tag,v=null,ch=null){
  if(mode==='play'||mode==='pending')return;
  if(pressed.has(tag))noteOff(m,t,tag);if(deferred.has(tag)){toneOff(tag);deferred.delete(tag)}
  pressed.set(tag,{midi:m,at:t,velocity:v,channel:ch});toneOn(m,tag,v);
  if(cap&&(mode==='record'||mode==='practice'))cap.on(m,t,tag,v,ch);
  if((mode==='idle'||mode==='record')&&(m<lo||m>hi)&&input==='midi'){setRange(Math.max(0,m-12),Math.min(127,m+12))}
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
 function setRange(a,b){
  lo=Math.max(0,Math.min(115,Math.round(a)));hi=Math.max(lo+12,Math.min(127,Math.round(b)));
  while(black(lo)&&lo>0)lo--;while(black(hi)&&hi<127)hi++;
  const all=Array.from({length:hi-lo+1},(_,i)=>lo+i),whites=all.filter(m=>!black(m)),w=1/whites.length;
  layout=[];let wi=0;
  keys.replaceChildren();for(const m of all){const dark=black(m),x=dark?wi*w-w*.31:wi*w,width=dark?w*.62:w;if(!dark)wi++;const b=document.createElement('button');b.type='button';b.className='pf-key '+(dark?'black':'white');b.dataset.midi=m;b.setAttribute('aria-label',name(m));b.style.left=(x*100)+'%';b.style.width=(width*100)+'%';if(!dark)b.textContent=name(m);keys.append(b);layout.push({m,x,w:width,b})}keys.style.setProperty('--pf-white-count',whites.length);el('pfRange').textContent=name(lo)+' – '+name(hi);paintKeys();
 }
 function fitRecord(){const ns=selectedNotes();if(!ns.length)return;let a=Math.min(...ns.map(n=>n.midi)),b=Math.max(...ns.map(n=>n.midi)),mid=(a+b)/2;setRange(Math.min(a,Math.floor(mid)-12),Math.max(b,Math.ceil(mid)+12))}
 function paintKeys(){
  const down=new Set([...pressed.values()].map(n=>n.midi)),lit=new Map(),t=(clock()-anchor)*rate;
  if(mode==='play'||mode==='practice')for(const n of selectedNotes())if(n.start<=t&&n.end>t){const previous=lit.get(n.midi);lit.set(n.midi,previous&&previous!==n.hand?'both':n.hand)}
  for(const k of layout){const hand=lit.get(k.m)|| (k.m<60?'left':'right');k.b.classList.toggle('down',down.has(k.m));k.b.style.setProperty('--key-light',hand==='both'?'linear-gradient(90deg,'+hcolor('left')+' 50%,'+hcolor('right')+' 50%)':hcolor(hand));k.b.classList.toggle('lit',lit.has(k.m))}
 }
 function onPointer(e){if(input!=='touch'||mode==='play'||mode==='pending')return;e.preventDefault();const n=document.elementFromPoint(e.clientX,e.clientY)?.closest('#pfKeyboard .pf-key');if(!n)return;const m=+n.dataset.midi,old=pointer.get(e.pointerId),tag='touch:'+e.pointerId;if(old===m)return;const at=eventTime(e);if(old!==undefined)noteOff(old,at,tag);pointer.set(e.pointerId,m);noteOn(m,at,tag)}
 keys.onpointerdown=e=>{if(e.button!==0)return;keys.setPointerCapture(e.pointerId);onPointer(e)};keys.onpointermove=e=>{if(pointer.has(e.pointerId))onPointer(e)};
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])keys.addEventListener(ev,e=>{if(pointer.has(e.pointerId)){noteOff(pointer.get(e.pointerId),eventTime(e),'touch:'+e.pointerId);pointer.delete(e.pointerId)}});
 keys.addEventListener('contextmenu',e=>e.preventDefault());
 keys.addEventListener('click',e=>{if(!e.detail&&input==='touch'&&e.target.matches('.pf-key')){const m=+e.target.dataset.midi,tag='access:'+m;noteOn(m,eventTime(e),tag);setTimeout(()=>noteOff(m,clock(),tag),180)}});
 function selectedNotes(){const h=el('pfHand').value;return (current?.notes||[]).filter(n=>h==='both'||n.hand===h)}
 function highlight(hex){const n=parseInt(hex.slice(1),16);return '#'+[16,8,0].map(shift=>Math.round((n>>shift&255)*.55+255*.45).toString(16).padStart(2,'0')).join('')}
 function draw(){
  if(!d.open)return;const r=canvas.getBoundingClientRect(),W=r.width,H=r.height;if(W<=0||H<=0)return;const dp=Math.min(2,root.devicePixelRatio||1);if(canvas.width!==Math.round(W*dp)||canvas.height!==Math.round(H*dp)){canvas.width=Math.round(W*dp);canvas.height=Math.round(H*dp)}
  const c=canvas.getContext('2d');c.setTransform(dp,0,0,dp,0,0);c.fillStyle='#18273b';c.fillRect(0,0,W,H);c.strokeStyle='#30435a';c.lineWidth=1;
  for(const k of layout.filter(k=>!black(k.m))){c.beginPath();c.moveTo(k.x*W,0);c.lineTo(k.x*W,H);c.stroke()}
  const now=clock(),t=(now-anchor)*rate,scale=Math.max(70,H/3.5),falling=mode==='play'||mode==='practice';
  const ns=falling?selectedNotes():[...recent.filter(n=>n.end>now-H/scale-1).map(n=>({midi:n.midi,start:n.at,end:n.end,hand:n.midi<60?'left':'right'})),...[...pressed.values()].map(n=>({midi:n.midi,start:n.at,end:now,hand:n.midi<60?'left':'right'}))];
  for(const n of ns){const k=layout.find(a=>a.m===n.midi);if(!k)continue;const y=falling?H-(n.end-t)*scale:H-(now-n.start)*scale,bot=falling?H-(n.start-t)*scale:H-(now-n.end)*scale;if(bot<0||y>H)continue;const x=k.x*W+1,width=Math.max(2,k.w*W-2),top=Math.max(0,y),bottom=Math.min(H,bot);if(bottom<=top)continue;const gradient=c.createLinearGradient(x,0,x+width,0);gradient.addColorStop(0,hcolor(n.hand));gradient.addColorStop(.52,highlight(hcolor(n.hand)));gradient.addColorStop(1,hcolor(n.hand));c.fillStyle=gradient;c.fillRect(x,top,width,Math.max(2,bottom-top));}
  c.fillStyle='#bf263e';c.fillRect(0,H-2,W,2);el('pfClock').textContent=(mode==='record'||falling?Math.max(0,t):0).toFixed(2).replace('.',',')+' s';paintKeys();
 }
 function refresh(){
  try{history=repo.load()}catch(e){say(e.message);history=[]}
  el('pfLibrary').replaceChildren(new Option(history.length?'Grabaciones guardadas':'Sin grabaciones guardadas',''),...history.map(r=>new Option(r.title,r.id)));el('pfLibrary').value=history.some(r=>r.id===current?.id)?current.id:'';
  for(const [id,key] of [['pfTitle','title'],['pfSubtitle','subtitle'],['pfComposer','composer'],['pfPerformer','performer']])el(id).value=current?.[key]||'';
  el('pfNote').replaceChildren(new Option('Selecciona una nota',''),...(current?.notes||[]).map(n=>new Option(name(n.midi)+' · '+n.start.toFixed(3)+' s · '+(n.hand==='left'?'Izquierda':'Derecha'),n.id)));
  sync();
 }
 function sync(){const busy=mode!=='idle',ready=!!current?.notes?.length,selected=!!el('pfNote').value;d.dataset.mode=mode;
  for(const id of ['pfInput','pfMidiConnect','pfMidiDevices','pfLibrary','pfImport','pfHand','pfRate','pfTitle','pfSubtitle','pfComposer','pfPerformer'])el(id).disabled=busy;
  for(const id of ['pfLower','pfHigher'])el(id).disabled=mode==='play'||mode==='practice'||mode==='pending';
  el('pfRecord').disabled=busy||input==='midi'&&!midi;el('pfStop').disabled=!busy;el('pfPlay').disabled=busy||!ready||!selectedNotes().length;el('pfPractice').disabled=busy||!ready||!selectedNotes().length||input==='midi'&&!midi;
  el('pfSave').disabled=busy||!ready||!dirty;el('pfExport').disabled=busy||!ready;el('pfDelete').disabled=busy||!history.some(r=>r.id===current?.id);el('pfNote').disabled=busy||!ready;el('pfNoteHand').disabled=busy||!selected;el('pfVelocity').disabled=el('pfPedal').disabled=busy||current?.input!=='midi'||input!=='midi';
  el('pfMidiConnect').hidden=input!=='midi';el('pfMidiDevices').hidden=input!=='midi'||!el('pfMidiDevices').options.length;keys.dataset.input=input;
 }
 async function connect(){
  if(!root.PianoMIDI.supported()){say('Este navegador no admite MIDI USB. Usa el piano táctil o Chrome/Edge.');return}
  try{const a=await root.PianoMIDI.listInputs();const select=el('pfMidiDevices'),old=select.value;select.replaceChildren(...a.map(v=>new Option(v.name,v.id)));if(a.some(v=>v.id===old))select.value=old;if(!a.length)throw Error('Conecta un teclado MIDI por USB.');await attach()}catch(e){say(e.message)}sync()
 }
 async function attach(){const token=++epoch;midi?.stop();midi=null;stopKeys();const source=root.PianoMIDI.createInput({deviceId:el('pfMidiDevices').value,onNoteOn:(m,t,tag,v)=>{if(token===epoch)noteOn(m,t,tag,v,Number(tag.split(':')[1]))},onNoteOff:(m,t,tag,v)=>{if(token===epoch)noteOff(m,t,tag,v)},onControlChange:(ch,cc,v,t)=>{if(token===epoch)handleCC(ch,cc,v,t)},onDisconnect:()=>{if(token===epoch){midi=null;stop();stopKeys();say('Teclado MIDI desconectado. Se conserva lo capturado.');sync()}}});await source.start();if(token!==epoch){source.stop();return}midi=source;say('Teclado MIDI conectado.');sync()}
 el('pfInput').onchange=()=>{++epoch;midi?.stop();midi=null;stopKeys();input=el('pfInput').value;sync();say(input==='midi'?'Conecta el teclado MIDI.':'Piano táctil listo.')};
 el('pfMidiConnect').onclick=connect;el('pfMidiDevices').onchange=()=>attach().catch(e=>{say(e.message);sync()});
 el('pfHand').onchange=()=>{fitRecord();sync()};
 function loop(){if(!d.open)return;const t=clock()-anchor;if(mode==='record'&&(t>=MAX||cap.notes.length+cap.held.size>=COUNT))stop();else if(mode==='play'||mode==='practice'){
   if(mode==='play'){const ref=selectedNotes();while(startIndex<ref.length&&ref[startIndex].start/rate<=t+.13){const n=ref[startIndex++],late=Math.max(0,t-n.start/rate),len=Math.max(.01,(soundedEnd(n,current)-n.start)/rate-late),node=sound(n.midi,audio.currentTime+Math.max(0,n.start/rate-t),len,null,n.velocity);if(node)guideNodes.push(node)}}
   if(t>=current.duration/rate+.12)stop(true);else if(mode==='practice')say(t<0?'Prepárate… '+Math.ceil(-t):'Toca cuando las barras llegan al teclado.');
  }draw();frame=requestAnimationFrame(loop)}
 async function start(kind){
  if(mode!=='idle')return;if(kind==='record'&&dirty&&!confirm('¿Descartar cambios sin guardar?'))return;
  if(kind!=='record'&&!selectedNotes().length)return;
  stopKeys();recent=[];mode='pending';sync();audio=getAudio();if(!audio){mode='idle';sync();say('Audio no disponible.');return}
  const request=pending={};try{await audio.resume()}catch(e){if(pending===request){mode='idle';sync();say('No se pudo activar el audio.')}return}if(pending!==request||!d.open)return;pending=null;
  rate=kind==='record'?1:Number(el('pfRate').value)||1;anchor=clock()+(kind==='practice'?2:kind==='play'?.08:0);cap=kind==='play'?null:capture(input,anchor);startIndex=0;mode=kind;
  if(kind==='record'){current=null;dirty=false;say('Grabando… las barras suben mientras tocas.')}else{fitRecord();say(kind==='play'?'Escuchando la interpretación grabada.':'Prepárate… 2')};sync()
 }
 function stop(completed=false){
  if(mode==='idle')return;const old=mode;pending=null;mode='idle';stopSound(guideNodes);guideNodes=[];const data=cap?.finish(clock());cap=null;stopKeys();
  if(old==='record'&&data?.notes.length){current=validate({format:FORMAT,version:VERSION,id:uid(),title:'Grabación '+new Date().toLocaleString('es-ES'),subtitle:'',composer:'',performer:profile.name||'',input,created:Date.now(),...data});dirty=true;fitRecord();say('Grabación terminada. '+current.notes.length+' notas. Añade datos y guarda.')}
  else if(old==='record')say('No se grabaron notas.');
  else if(old==='practice'&&completed&&data){const r=score(selectedNotes(),data,rate,{velocity:input==='midi'&&current.input==='midi'&&el('pfVelocity').checked,pedal:input==='midi'&&current.input==='midi'&&el('pfPedal').checked,referencePedal:current.pedal});say(r.points+' / 1000 puntos · '+r.correct+' aciertos · '+r.missed+' omitidas · '+r.extra+' extra. No se mezcla con el ranking de partituras.')}
  else say(old==='practice'?'Práctica detenida sin puntuación.':'Reproducción detenida.');refresh();draw()
 }
 el('pfRecord').onclick=()=>start('record');el('pfStop').onclick=()=>stop();el('pfPlay').onclick=()=>start('play');el('pfPractice').onclick=()=>start('practice');
 el('pfLower').onclick=()=>{if(pressed.size)return;setRange(Math.max(0,lo-12),Math.max(12,hi-12))};el('pfHigher').onclick=()=>{if(pressed.size)return;setRange(Math.min(115,lo+12),Math.min(127,hi+12))};
 for(const [id,key] of [['pfTitle','title'],['pfSubtitle','subtitle'],['pfComposer','composer'],['pfPerformer','performer']])el(id).oninput=()=>{if(current){current[key]=el(id).value;dirty=true;sync()}};
 el('pfNote').onchange=()=>{const n=current?.notes.find(n=>n.id===el('pfNote').value);if(n)el('pfNoteHand').value=n.hand;sync()};
 el('pfNoteHand').onchange=()=>{const selected=el('pfNote').value,n=current?.notes.find(n=>n.id===selected);if(n){n.hand=el('pfNoteHand').value;dirty=true;refresh();el('pfNote').value=selected;sync()}};
 el('pfSave').onclick=()=>{try{current=repo.save(current);dirty=false;refresh();say('Grabación guardada en este dispositivo.')}catch(e){say(e.message)}};
 el('pfLibrary').onchange=()=>{if(!el('pfLibrary').value)return;if(dirty&&!confirm('¿Descartar cambios sin guardar?')){refresh();return}current=history.find(r=>r.id===el('pfLibrary').value);dirty=false;fitRecord();refresh();say('Grabación abierta.')};
 el('pfDelete').onclick=()=>{if(current&&confirm('¿Eliminar esta grabación del dispositivo?'))try{repo.remove(current.id);current=null;dirty=false;refresh();say('Grabación eliminada.')}catch(e){say(e.message)}};
 el('pfImport').onclick=()=>{const f=el('pfFile');if(/iPad|iPhone|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)f.removeAttribute('accept');f.click()};
 el('pfFile').onchange=async()=>{const f=el('pfFile').files[0];el('pfFile').value='';if(!f||mode!=='idle'||dirty&&!confirm('¿Descartar cambios sin guardar?'))return;const request=pending={};mode='pending';sync();try{if(f.size>LIMIT)throw Error('Archivo demasiado grande.');let r=parse(await f.text());if(pending!==request||!d.open)return;if(history.some(n=>n.id===r.id)){if(!confirm('Ya existe esta grabación. ¿Conservar ambas como copias independientes?'))return;r={...r,id:uid()}}current=r;dirty=true;fitRecord();refresh();say('Archivo abierto. Pulsa Guardar para conservarlo.')}catch(e){if(pending===request)say(e.message)}finally{if(pending===request){pending=null;mode='idle';sync()}}};
 el('pfExport').onclick=()=>{try{const r=validate(current),a=document.createElement('a'),u=URL.createObjectURL(new Blob([JSON.stringify(r)],{type:'application/json;charset=utf-8'}));a.href=u;a.download=(r.title.replace(/[^\p{L}\p{N}]+/gu,'-').slice(0,100)||'grabacion')+'.record';d.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),5000);say('Archivo exportado con tiempos originales.')}catch(e){say(e.message)}};
 function close(){if(mode!=='idle')stop();d.close()}
 trigger.hidden=false;trigger.onclick=()=>{if(canOpen&&!canOpen())return;visualPalette=palette?.()||{left:'#54a9ff',right:'#50d49a'};audio=getAudio();audio?.resume?.().catch(()=>{});setRange(lo,hi);refresh();d.showModal();if(dirty)say('Borrador conservado en esta sesión. Guarda o exporta para conservarlo al cerrar la aplicación.');loop()};
 el('pfClose').onclick=close;d.oncancel=e=>{e.preventDefault();close()};d.onclose=()=>{if(mode!=='idle')stop();++epoch;midi?.stop();midi=null;stopKeys();cancelAnimationFrame(frame);recent=[]};document.addEventListener('visibilitychange',()=>{if(document.hidden&&d.open){stop();stopKeys()}});root.addEventListener?.('pagehide',()=>{if(d.open){stop();midi?.stop();stopKeys()}});
}
const api={FORMAT,VERSION,validate,parse,hands,capture,soundedEnd,score,repository,mount};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.PracticaPianoFree=api;
})(typeof globalThis==='undefined'?window:globalThis);
