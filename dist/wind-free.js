/* Experimental monophonic free-time recording. No audio is stored; only detected
   pitch and timestamps. All processing and persistence are local to the device. */
(function(root){
'use strict';
const FORMAT='practica-wind-free',VERSION=1,MAX_SECONDS=600,MAX_NOTES=4000,MAX_RECORDINGS=100,MAX_TRACE=18000,MAX_FILE=8*1024*1024,KEY_PREFIX='practica.wind-free.v1.';
const LABELS=['Do','Do♯','Re','Re♯','Mi','Fa','Fa♯','Sol','Sol♯','La','La♯','Si'];
const black=m=>[1,3,6,8,10].includes(m%12);
const noteName=m=>LABELS[m%12]+(root.PracticaPitchLabels?.octave(m)??Math.floor(m/12)-2);
const validTime=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=MAX_SECONDS;
const validMidi=v=>Number.isInteger(v)&&v>=0&&v<=127;
const cleanText=(v,max=120)=>typeof v==='string'&&v.trim().length>0&&v.length<=max&&!/[\x00-\x1f\x7f]/.test(v);
const optionalText=(v,max=120)=>v==null?'':v===''?'':cleanText(v,max)?v:(()=>{throw Error('Metadatos no válidos.');})();
const pitchClass=m=>((m%12)+12)%12;
function measuredTrace(data,duration){
 if(data==null)return undefined;
 if(!Array.isArray(data)||data.length>MAX_TRACE)throw Error('Traza de afinación no válida.');
 let previous=-1;
 return data.map(r=>{if(!r||!validTime(r.t)||r.t<previous||r.t>duration+1e-8||!validMidi(r.midi)||!Number.isFinite(r.cents)||Math.abs(r.cents)>100||!Number.isFinite(r.confidence)||r.confidence<0||r.confidence>1)throw Error('Lectura de afinación inválida.');
  previous=r.t;return {t:r.t,tMs:r.t*1000,midi:r.midi,cents:r.cents,confidence:r.confidence};});
}
function captureTrace(anchor,maxSeconds=MAX_SECONDS){
 const readings=[];let last=-Infinity;
 return {read(r,time=r?.at){const t=time-anchor;if(!Number.isFinite(t)||t<0||t>maxSeconds||t<last||readings.length>=MAX_TRACE||!validMidi(r?.midi)||!Number.isFinite(r.cents)||Math.abs(r.cents)>100||!Number.isFinite(r.confidence)||r.confidence<.78||r.confidence>1)return;
  readings.push({t,midi:r.midi,cents:r.cents,confidence:r.confidence});last=t;},
  finish(duration){return readings.filter(r=>r.t<=duration+1e-8);},get readings(){return readings;}};
}
function projectPitch(p,target,exact){return exact?p:p+12*Math.round((target-p)/12);}
const tolerance=d=>({easy:50,medium:35,advanced:20})[d]||35;
function tuningReadings(note,trace,exact){
 const a=trace||[],values=[];
 // Trace points are actual measurements, not interpolated notes or sound.
 let lo=0,hi=a.length;while(lo<hi){const mid=(lo+hi)>>1;if(a[mid].t<note.start)lo=mid+1;else hi=mid;}
 for(let i=lo;i<a.length&&a[i].t<=note.end;i++)if(a[i].confidence>=.85)values.push(Math.abs((projectPitch(a[i].midi+a[i].cents/100,note.midi,exact)-note.midi)*100));
 if(values.length<2)return null;values.sort((a,b)=>a-b);return values[Math.floor(values.length/2)];
}
function pitchDoubt(note,trace){if(note.pitchEdited===true)return false;const cents=tuningReadings(note,trace,true);return cents===null||cents>45;}

function validate(data){
 if(!data||typeof data!=='object'||data.format!==FORMAT||data.version!==VERSION||!cleanText(data.id,100)||!cleanText(data.title)||!cleanText(data.instrument,40)||!cleanText(data.performer,100)||!Number.isInteger(data.transpose)||Math.abs(data.transpose)>24||!Number.isFinite(data.referenceHz)||data.referenceHz<400||data.referenceHz>480||!Number.isFinite(data.created)||data.created<0||!validTime(data.duration)||!Array.isArray(data.notes)||data.notes.length<1||data.notes.length>MAX_NOTES)throw Error('Archivo de grabación libre no válido.');
 const ids=new Set();let previous=0;
 const notes=data.notes.map(n=>{
  if(!n||!cleanText(n.id,100)||ids.has(n.id)||!validMidi(n.midi)||!validMidi(n.midi+data.transpose)||!validTime(n.start)||!validTime(n.end)||n.start<previous-1e-8||n.end<=n.start||n.end>data.duration+1e-8||!['acoustic','unknown','edited'].includes(n.evidence)||typeof n.reason!=='string'||n.reason.length>80)throw Error('Hay una nota o un tiempo inválido en la grabación.');
  ids.add(n.id);previous=n.end;return {id:n.id,midi:n.midi,start:n.start,end:n.end,evidence:n.evidence,reason:n.reason,...(data.instrument==='voice'?{startMs:n.start*1000,endMs:n.end*1000,...(n.pitchEdited===true?{pitchEdited:true}:{})}:{})};
 });
 if(data.instrument==='voice'&&data.transpose!==0)throw Error('Una grabación de voz no puede transponerse como instrumento.');
 const author=data.author===undefined?undefined:optionalText(data.author),subtitle=data.subtitle===undefined?undefined:optionalText(data.subtitle);
 const trace=data.instrument==='voice'?measuredTrace(data.trace,data.duration):undefined;
 if(data.instrument!=='voice'&&data.trace!==undefined)throw Error('La traza de voz no pertenece a este instrumento.');
 return {format:FORMAT,version:VERSION,id:data.id,title:data.title,performer:data.performer,instrument:data.instrument,transpose:data.transpose,referenceHz:data.referenceHz,created:data.created,duration:data.duration,...(data.instrument==='voice'?{durationMs:data.duration*1000,timeUnit:'seconds'}:{}),notes,...(author!==undefined?{author}:{}),...(subtitle!==undefined?{subtitle}:{}),...(trace!==undefined?{trace}:{})};
}
function parse(text){if(typeof text!=='string'||text.length>MAX_FILE)throw Error('El archivo es demasiado grande.');return validate(JSON.parse(text));}
function uid(){return root.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);}
function capture({transpose=0,anchor=0,maxSeconds=MAX_SECONDS}={}){
 const notes=[];let active=null,sequence=0;
 function onNoteOn(sounding,t){
  const m=sounding-transpose,start=t-anchor;
  if(!validMidi(m)||!validMidi(sounding)||!Number.isFinite(start)||start<0||start>=maxSeconds||notes.length>=MAX_NOTES)return;
  if(active)onNoteOff(active.midi+transpose,t,{evidence:'unknown',reason:'new-attack'});
  active={id:'n'+ ++sequence,midi:m,start};
 }
 function onNoteOff(sounding,t,meta={}){
  if(!active||active.midi!==sounding-transpose)return;
  const n=active;active=null;
  const end=Math.min(maxSeconds,t-anchor);
  if(!Number.isFinite(end)||end<=n.start)return;
  // Preserve actual detector timestamps, even when the acoustic end was uncertain.
  notes.push({...n,end,evidence:meta.evidence==='acoustic'?'acoustic':'unknown',reason:String(meta.reason||'unobserved').slice(0,80)});
 }
 return {notes,onNoteOn,onNoteOff,
  get active(){return active},
  finish(t){if(active)onNoteOff(active.midi+transpose,t,{evidence:'unknown',reason:'capture-ended'});return notes.slice();}
 };
}
function edit(record,id,changes){
 const r=validate(record),i=r.notes.findIndex(n=>n.id===id);if(i<0)throw Error('Selecciona una nota.');
 const n=r.notes[i],next={...n};
 if(changes.midi!==undefined)next.midi=changes.midi;
 if(changes.start!==undefined)next.start=changes.start;
 if(changes.end!==undefined)next.end=changes.end;
  if(r.instrument==='voice'&&(next.midi!==n.midi||changes.confirmPitch===true))next.pitchEdited=true;
 if(next.start!==n.start||next.end!==n.end||changes.confirm===true){next.evidence='edited';next.reason='manual';}
 r.notes[i]=next;r.notes.sort((a,b)=>a.start-b.start);
 r.duration=Math.max(r.duration,...r.notes.map(n=>n.end));return validate(r);
}
function remove(record,id){const r=validate(record),notes=r.notes.filter(n=>n.id!==id);if(notes.length===r.notes.length)throw Error('Selecciona una nota.');if(!notes.length)throw Error('La grabación debe tener al menos una nota.');return validate({...r,notes});}
function score(expected,actual,rate=1,{voice=false,exact=false,difficulty='medium',trace=[]}={}){
 const n=expected.length, m=actual.length;
 // Match attacks monotonically, allowing missed/extra notes. Use an onset window
 // scaled with nearby spacing but capped, so successive repeated pitches are distinct.
 const pairs=[],used=new Set();let from=0;
 for(let i=0;i<n;i++){
  const e=expected[i],at=e.start/rate;
  const nearest=Math.min(i?(e.start-expected[i-1].start)/rate:Infinity,i+1<n?(expected[i+1].start-e.start)/rate:Infinity);
  const win=voice?Math.max(.14,Math.min(.32,nearest*.48)):Math.max(.10,Math.min(.24,nearest*.45)),tol=Math.max(.07,Math.min(voice?.18:.15,win*.65));
  while(from<m&&actual[from].start<at-win)from++;
  let best=-1,dist=Infinity;
  for(let j=from;j<m&&actual[j].start<=at+win;j++){
   if(voice&&!exact?pitchClass(actual[j].midi)!==pitchClass(e.midi):actual[j].midi!==e.midi)continue;
   const d=Math.abs(actual[j].start-at);
   if(d<dist){best=j;dist=d;}
  }
  if(best<0){pairs.push({id:e.id,matched:false});continue;}
  const a=actual[best],onset=dist<=tol?1:Math.max(0,1-(dist-tol)/(win-tol));
  let duration=null;
  if(e.evidence!=='unknown'&&a.evidence!=='unknown'){
   const wanted=(e.end-e.start)/rate,got=a.end-a.start,error=Math.abs(got-wanted);
   const slack=Math.max(voice?.10:.07,wanted*(voice?.20:.15));
   duration=error<=slack?1:Math.max(0,1-(error-slack)/Math.max(.15,wanted*.6));
  }
  const cents=voice?tuningReadings({...a,midi:e.midi},trace,exact):null;
  const intonation=cents===null?null:Math.max(0,1-Math.max(0,cents-tolerance(difficulty))/(tolerance(difficulty)*.75+15));
  pairs.push({id:e.id,matched:true,onset,duration,offsetMs:(a.start-at)*1000,...(voice?{cents,intonation}:{})});used.add(best);from=best+1;
 }
 const matches=pairs.filter(p=>p.matched),dur=matches.filter(p=>p.duration!==null),accuracy=n?matches.length/n:0,precision=m?matches.length/m:0;
 const pitch=accuracy+precision?2*accuracy*precision/(accuracy+precision):0;
 const timing=n?matches.reduce((s,p)=>s+p.onset,0)/n:0, duration=dur.length?dur.reduce((s,p)=>s+p.duration,0)/dur.length:null;
 const base=duration===null?.75*pitch+.25*timing:.60*pitch+.25*timing+.15*duration*accuracy;
 const tuned=voice?matches.filter(x=>x.intonation!==null):[],tuning=tuned.length?tuned.reduce((sum,p)=>sum+p.intonation,0)/tuned.length:null;
 // Do not penalize unavailable tuning evidence; score it only for enough
 // real samples, and distinguish pitch-class correctness from intonation.
 const points=Math.round(1000*(tuning===null?base:.85*base+.15*tuning*accuracy));
 return {points,correct:matches.length,missed:n-matches.length,extra:m-used.size,durationMeasured:dur.length,durationUnmeasured:matches.length-dur.length,pairs,...(voice?{tuning:tuning===null?null:Math.round(tuning*100),tuningMeasured:tuned.length,tuningUnmeasured:matches.length-tuned.length}: {})};
}
function repository(storage,profile,instrument){
 const key=KEY_PREFIX+encodeURIComponent(profile)+'.'+encodeURIComponent(instrument);
 const load=()=>{const text=storage.getItem(key);if(!text)return [];const data=JSON.parse(text);if(!Array.isArray(data)||data.length>MAX_RECORDINGS)throw Error('No se puede leer el archivo local de grabaciones.');return data.map(validate);};
 function save(record){const r=validate(record);if(r.instrument!==instrument)throw Error('Elige el perfil del instrumento de la grabación.');const data=load(),i=data.findIndex(x=>x.id===r.id);if(i>=0)data[i]=r;else{if(data.length>=MAX_RECORDINGS)throw Error('Archivo local lleno. Exporta alguna grabación y elimina una copia.');data.unshift(r);}storage.setItem(key,JSON.stringify(data));return r;}
 function deleteRecord(id){storage.setItem(key,JSON.stringify(load().filter(r=>r.id!==id)));}
 return {load,save,deleteRecord,key};
}
function mount(options){
 const {profile,instrument,instrumentName,transpose,getAudio,settings,canOpen}=options;
 if(!profile||!instrument)return;const voice=instrument==='voice';
 const trigger=document.getElementById('windFreeOpen');if(!trigger)return;
 const storage=(()=>{try{return root.localStorage}catch{return null}})()||{getItem:()=>null,setItem:()=>{throw Error('El almacenamiento local no está disponible. Exporta el archivo.');}};
 const store=repository(storage,profile.id,instrument);
 const el=(tag,cls='',txt)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(txt!==undefined)a.textContent=txt;return a;};
 const button=(txt,fn,cls='button secondary')=>{const b=el('button',cls,txt);b.type='button';b.onclick=fn;return b;};
 const dialog=el('dialog','wf-dialog'),header=el('header','wf-head'),copy=el('div'),heading=el('h2','','Grabaciones libres'),tag=el('p','wf-kicker','EXPERIMENTAL · '+instrumentName);copy.append(tag,heading);header.append(copy);
 const close=button('Cerrar',()=>{if(mode!=='idle')stop(true);if(dirty&&!confirm('Hay cambios sin guardar. ¿Cerrar igualmente?'))return;dialog.close();},'button secondary');header.append(close);
 const intro=el('p','wf-intro',(voice?'Canta una nota cada vez. La grabación conserva alturas MIDI, tiempos reales y lecturas de afinación, no tu voz. Comparte el archivo .record con el alumno para imitar la melodía. ':'Toca una nota cada vez. ')+'Las barras registran el sonido detectado en tiempo real, sin compás ni metrónomo. No se guarda el audio original. Los finales poco fiables aparecen punteados y puedes corregirlos. Exporta estas grabaciones por separado para hacer una copia de seguridad.');
 const tools=el('div','wf-tools'),recordBtn=button('● Grabar nueva',()=>start('record'),'button primary'),stopBtn=button('■ Detener',()=>stop(false)),playBtn=button('▶ Escuchar',play),practiceBtn=button('Practicar imitación',()=>start('practice'),'button primary'),importBtn=button('Importar archivo',()=>file.click()),exportBtn=button('Exportar archivo',download),saveBtn=button('Guardar',save,'button primary'),deleteBtn=button('Eliminar grabación',deleteCurrent),file=el('input');file.type='file';file.hidden=true;file.accept='.record,.json,application/json';if(/iPad|iPhone|iPod/i.test(root.navigator?.userAgent||'')||(/Mac/i.test(root.navigator?.platform||'')&&root.navigator?.maxTouchPoints>1))file.removeAttribute?.('accept');
 const list=el('select','wf-select');list.setAttribute('aria-label','Grabaciones guardadas');list.onchange=()=>{if(!list.value)return;if(dirty&&!confirm('¿Descartar cambios sin guardar?')){list.value=current?.id||'';return;}try{current=store.load().find(r=>r.id===list.value)||null;selected=null;dirty=false;result=null;refresh();}catch(e){message(e.message,true);}};
 const title=el('input','wf-title');title.placeholder='Título de la grabación';title.type='text';title.maxLength=120;title.setAttribute('aria-label','Título de la grabación');
 title.oninput=()=>{if(current){current={...current,title:title.value};dirty=true;sync();}};
 const meta=el('div','wf-voice-meta'),metadataInputs={};
 if(voice)for(const [key,label,max] of [['subtitle','Subtítulo',120],['author','Autor o compositor',120],['performer','Intérprete',100]]){
  const input=el('input','wf-title');input.placeholder=label;input.type='text';input.maxLength=max;input.setAttribute('aria-label',label);input.oninput=()=>{if(current){current={...current,[key]:input.value};dirty=true;sync();}};meta.append(input);metadataInputs[key]=input;
 }

 const status=el('p','wf-status');status.setAttribute('role','status');
 const info=el('div','wf-info'),currentNote=el('strong','wf-next','—'),timing=el('span','wf-time','0,00 s'),pace=el('select');pace.setAttribute('aria-label','Velocidad de práctica');
 for(const [v,t] of [[.5,'50%'],[.75,'75%'],[1,'Original'],[1.25,'125%']]){const o=el('option','',t);o.value=v;pace.append(o);}pace.value='1';
 const pLabel=el('label','wf-label','Velocidad ');pLabel.append(pace);
 const zoom=el('input');zoom.type='range';zoom.min=60;zoom.max=600;zoom.step=20;zoom.value=120;zoom.setAttribute('aria-label','Zoom temporal');const zoomLabel=el('label','wf-label','Zoom ');zoomLabel.append(zoom);
 const exactBox=el('input');exactBox.type='checkbox';exactBox.checked=settings().exact===true;
 const exactLabel=el('label','wf-label','Octava exacta ');exactLabel.append(exactBox);
 const difficultyBox=el('select');difficultyBox.setAttribute('aria-label','Precisión de afinación');for(const [v,t] of [['easy','Fácil · ±50 cents'],['medium','Intermedio · ±35 cents'],['advanced','Avanzado · ±20 cents']]){const o=el('option','',t);o.value=v;difficultyBox.append(o);}difficultyBox.value=settings().difficulty||'medium';
 const difficultyLabel=el('label','wf-label','Afinación ');difficultyLabel.append(difficultyBox);
 info.append(currentNote,timing,pLabel,zoomLabel,...(voice?[exactLabel,difficultyLabel]:[]));
 const canvasWrap=el('div','wf-canvas-wrap'),canvas=el('canvas','wf-canvas');canvasWrap.append(canvas);canvas.setAttribute('aria-label',voice?'Barras horizontales de canto, altura y tiempo':'Piano vertical y barras horizontales de notas y duración');canvas.tabIndex=0;
 const scroll=el('input','wf-scroll');scroll.type='range';scroll.min=0;scroll.max=0;scroll.step=.01;scroll.value=0;scroll.setAttribute('aria-label','Desplazar barras');
 const resultPanel=el('div','wf-result'),editPick=el('select','wf-select');editPick.setAttribute('aria-label','Seleccionar nota registrada');editPick.onchange=()=>{selected=editPick.value||null;if(selected){const n=current.notes.find(n=>n.id===selected);if(n){cursor=n.start;offset=Math.max(0,cursor-.5);}}refresh();};
 const editor=el('section','wf-edit');const editTitle=el('strong','','Selecciona una barra para corregirla');
 function inputField(label,type){const wrap=el('label','wf-field',label),i=el('input');i.type=type;if(type==='number'){i.min=0;i.max=MAX_SECONDS;i.step=.001;}wrap.append(i);return [wrap,i];}
 const noteSelect=el('select');noteSelect.setAttribute('aria-label','Nota escrita');const noteLabel=el('label','wf-field',voice?'Altura MIDI':'Altura escrita');noteLabel.append(noteSelect);
 for(let m=0;m<128;m++)if(validMidi(m+transpose)){const o=el('option','',noteName(m));o.value=m;noteSelect.append(o);}
 const [startLabel,startEdit]=inputField('Inicio (s)','number'),[endLabel,endEdit]=inputField('Final (s)','number');
 const confirmFinal=el('input');confirmFinal.type='checkbox';const confirmFinalLabel=el('label','wf-label','Confirmar también el final detectado ');confirmFinalLabel.append(confirmFinal);
 const applyBtn=button('Aplicar corrección',()=>{try{current=edit(current,selected,{midi:Number(noteSelect.value),start:Number(startEdit.value),end:Number(endEdit.value),confirm:!voice||confirmFinal.checked,...(voice?{confirmPitch:true}:{})});dirty=true;result=null;refresh();message('Corrección aplicada. Guarda el archivo para conservarla.');}catch(e){message(e.message,true);}});
 const removeBtn=button('Borrar nota',()=>{try{if(!current||!selected)return;current=remove(current,selected);selected=null;dirty=true;result=null;refresh();message('Nota eliminada.');}catch(e){message(e.message,true);}});
 editor.append(editTitle,noteLabel,startLabel,endLabel,...(voice?[confirmFinalLabel]:[]),applyBtn,removeBtn);
 tools.append(recordBtn,stopBtn,playBtn,practiceBtn,importBtn,file,exportBtn,saveBtn,deleteBtn);
 const choose=el('div','wf-choose');choose.append(list,title);if(voice)choose.append(meta);
 dialog.append(header,intro,choose,tools,status,info,canvasWrap,scroll,resultPanel,editPick,editor);document.body.append(dialog);
 let mode='idle',current=null,selected=null,dirty=false,source=null,cap=null,epoch=0,anchor=0,captureEnd=0,audio=null,frame=0,cursor=0,offset=0,result=null,playNodes=[],playIndex=0,playRate=1,traceCapture=null,actualTrace=[],recordingConfig=null;
 let layout=null,history=[];
 function message(text,err=false){status.textContent=text;status.classList.toggle('wf-error',err);}
 function recordings(){try{history=store.load();return history;}catch(e){message(e.message,true);return [];}}
 function refreshList(){const data=recordings(),op=el('option','',data.length?'Selecciona una grabación':'Aún no hay grabaciones guardadas');op.value='';list.replaceChildren(op);for(const r of data){const o=el('option','',r.title);o.value=r.id;list.append(o);}list.value=data.some(r=>r.id===current?.id)?current.id:'';}
 function sync(){const busy=mode!=='idle',ready=!!current?.notes?.length;
  {dialog.classList.toggle('wf-active',busy);intro.hidden=choose.hidden=busy;
   for(const button of [recordBtn,playBtn,practiceBtn,importBtn,exportBtn,saveBtn,deleteBtn])button.hidden=busy;
   stopBtn.hidden=!busy;scroll.hidden=busy;}
  recordBtn.disabled=busy;stopBtn.disabled=!busy;playBtn.disabled=busy||!ready;practiceBtn.disabled=busy||!ready;saveBtn.disabled=busy||!ready||!dirty;exportBtn.disabled=busy||!ready;deleteBtn.disabled=busy||!history.some(r=>r.id===current?.id);list.disabled=busy;title.disabled=busy||!ready;importBtn.disabled=busy;pace.disabled=busy;exactBox.disabled=busy;difficultyBox.disabled=busy;for(const input of Object.values(metadataInputs))input.disabled=busy||!ready;editPick.disabled=busy||!ready;editPick.hidden=!ready;editor.hidden=busy||!current||!selected;
 }
 function refresh(){title.value=current?.title||'';for(const [key,input] of Object.entries(metadataInputs))input.value=current?.[key]||'';refreshList();const placeholder=el('option','','Seleccionar nota para editar…');placeholder.value='';editPick.replaceChildren(placeholder);for(const n of current?.notes||[]){const o=el('option','',noteName(n.midi)+' · '+n.start.toFixed(3)+' s'+(n.evidence==='unknown'?' · final no fiable':'')+(voice&&pitchDoubt(n,current.trace)?' · revisar altura':''));o.value=n.id;editPick.append(o);}editPick.value=selected||'';sync();const n=current?.notes.find(n=>n.id===selected);if(n){noteSelect.value=n.midi;startEdit.value=n.start;endEdit.value=n.end;confirmFinal.checked=false;confirmFinalLabel.hidden=!voice||n.evidence!=='unknown';editTitle.textContent=noteName(n.midi)+' · '+(n.evidence==='unknown'?'Final no fiable':'Nota registrada')+(voice&&pitchDoubt(n,current.trace)?' · revisar altura detectada':'');}if(!result)resultPanel.textContent='';draw();}
 function selectNote(id){selected=id;refresh();}
 function save(){try{current=store.save(current);dirty=false;refresh();message('Grabación guardada en este dispositivo.');}catch(e){message(e.message,true);}}
 function deleteCurrent(){if(!current||!confirm('¿Eliminar esta grabación del dispositivo?'))return;try{store.deleteRecord(current.id);current=null;selected=null;dirty=false;result=null;cursor=offset=0;refresh();message('Grabación eliminada.');}catch(e){message(e.message,true);}}
 async function importFile(){try{const f=file.files?.[0];if(!f)return;if(f.size>MAX_FILE)throw Error('El archivo supera el límite de 8 MiB.');if(dirty&&!confirm('¿Descartar cambios sin guardar?'))return;let candidate=parse(await f.text());if(candidate.instrument!==instrument||candidate.transpose!==transpose)throw Error('La grabación corresponde a otro instrumento. Cambia a ese perfil para abrirla.');if(history.some(r=>r.id===candidate.id)){if(!confirm('Ya existe una grabación con este identificador. ¿Conservar ambas como copias independientes?'))return;candidate={...candidate,id:uid()};}current=candidate;selected=null;dirty=true;result=null;cursor=offset=0;refresh();saveBtn.scrollIntoView({block:'nearest'});saveBtn.focus({preventScroll:true});message('Archivo importado. Pulsa Guardar para conservarlo en el dispositivo.');}catch(e){message(e.message,true);}finally{file.value='';}}
 file.onchange=importFile;
 function download(){try{const r=validate(current),url=URL.createObjectURL(new Blob([JSON.stringify(r)],{type:'application/json;charset=utf-8'})),a=el('a');a.href=url;a.download=(r.title.replace(/[^\p{L}\p{N}]+/gu,'-').slice(0,100)||'grabacion')+'.record';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);message('Archivo .record exportado. Incluye tiempos originales, metadatos y finales no confirmados'+(voice?', además de la afinación observada.':'.'));}catch(e){message(e.message,true);}}
 function stopSound(){for(const n of playNodes){try{n.stop()}catch{}}playNodes=[];}
 function tone(n,t,d){const timbre=voice?'piano':instrument,output=root.PracticaOutput?.output(audio)||audio.destination,cents=1200*Math.log2(current.referenceHz/440);const voiceNode=root.PulsoTimbres?.play(audio,n.midi+current.transpose,t,Math.max(.015,d),'guide',false,{sampleVelocity:85,tuningCents:cents},output,timbre);if(!voiceNode?.o){stop(false);message('No se pudo reproducir el instrumento de MS Basic.',true);return;}playNodes.push(voiceNode.o);voiceNode.o.onended=()=>{playNodes=playNodes.filter(z=>z!==voiceNode.o);};}
 function liveNotes(){if(mode==='record'&&cap){const notes=cap.notes.slice();if(cap.active&&cursor>cap.active.start)notes.push({...cap.active,end:cursor,evidence:'unknown'});return notes;}return current?.notes||[];}
 function draw(){
  if(!dialog.open)return;
  const notes=liveNotes(),mids=notes.map(n=>n.midi),center=mids.length?(Math.min(...mids)+Math.max(...mids))/2:72,lo=Math.max(0,Math.min(Math.floor(center)-6,mids.length?Math.min(...mids):66)),hi=Math.min(127,Math.max(lo+12,mids.length?Math.max(...mids):78));
  const hStyle=Math.max(canvasWrap.clientHeight,24+(hi-lo+1)*16)+'px';if(canvas.style.height!==hStyle)canvas.style.height=hStyle;
  const W=Math.max(230,canvas.clientWidth),H=Math.max(176,canvas.clientHeight),dpr=Math.min(2,root.devicePixelRatio||1);if(canvas.width!==Math.round(W*dpr)||canvas.height!==Math.round(H*dpr)){canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);}
  const c=canvas.getContext('2d');if(!c)return;c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,W,H);const night=document.documentElement.dataset.appearance==='dark';c.fillStyle=night?'#192537':'#f7f8fb';c.fillRect(0,0,W,H);
  const keys=Math.max(57,Math.min(82,W*.19)),top=24,px=Number(zoom.value),rh=(H-top)/(hi-lo+1);
  const total=mode==='record'?Math.max(cursor,1):current?.duration||1,max=Math.max(0,total-(W-keys)/px+1/px);
  if(mode==='play'||mode==='practice'||mode==='record')offset=Math.max(0,Math.min(max,cursor-(W-keys)*.38/px));else offset=Math.max(0,Math.min(offset,max));
  scroll.max=max;scroll.value=offset;scroll.disabled=mode!=='idle'||!max;
  c.font='11px system-ui';c.textBaseline='middle';
  for(let m=hi;m>=lo;m--){const y=top+(hi-m)*rh;const b=black(m);c.fillStyle=b?(night?'#22354a':'#e7ebf1'):(night?'#192537':'#fff');c.fillRect(keys,y,W-keys,rh);c.strokeStyle=(night?'#34465e':'#e2e6ee');c.beginPath();c.moveTo(keys,y+rh);c.lineTo(W,y+rh);c.stroke();c.fillStyle=voice?(night?'#263b52':'#edf2f7'):b?(night?'#edf4ff':'#263247'):(night?'#192537':'#fff');c.fillRect(0,y,voice?keys:b?keys*.74:keys,rh);c.strokeStyle=(night?'#455d79':'#d3dae4');c.strokeRect(0,y,voice?keys:b?keys*.74:keys,rh);if(rh>=10){c.fillStyle=voice?(night?'#e8f4ff':'#293951'):b?(night?'#192537':'#fff'):(night?'#e8f4ff':'#293951');c.fillText(noteName(m),5,y+rh/2);}}
  const step=px>=120?.5:1;c.fillStyle=(night?'#c7d7ed':'#4b586e');for(let t=Math.floor(offset/step)*step;t<offset+(W-keys)/px;t+=step){const x=keys+(t-offset)*px;if(x<keys)continue;c.strokeStyle=(night?'#425670':'#d1d9e3');c.beginPath();c.moveTo(x,top);c.lineTo(x,H);c.stroke();c.fillText(t.toFixed(step<1?1:0)+' s',x+3,12);}
  c.save();c.beginPath();c.rect(keys,top,W-keys,H-top);c.clip();const pairs=new Map((result?.pairs||[]).map(p=>[p.id,p]));
  for(const n of notes){if(n.start>offset+(W-keys)/px)break;const x=keys+(n.start-offset)*px,y=top+(hi-n.midi)*rh+1,w=Math.max(2,(n.end-n.start)*px),h=Math.max(2,rh-2);if(x+w<keys||x>W)continue;const p=pairs.get(n.id),active=cursor>=n.start&&cursor<n.end;
   c.fillStyle=p?(p.matched?'#248765':'#b44b53'):active?'#206f9d':'#3b83b9';if(n.evidence==='unknown')c.globalAlpha=.72;c.fillRect(x,y,w,h);c.globalAlpha=1;
   if(n.evidence==='unknown'||selected===n.id||voice&&mode==='idle'&&pitchDoubt(n,current?.trace)){c.strokeStyle=selected===n.id?'#ef8c30':voice&&mode==='idle'&&pitchDoubt(n,current?.trace)?'#bc453f':(night?'#dce7f7':'#4c5363');c.lineWidth=selected===n.id?2:1;c.setLineDash(n.evidence==='unknown'?[4,3]:[]);c.strokeRect(x+.5,y+.5,Math.max(1,w-1),Math.max(1,h-1));c.setLineDash([]);}
   c.fillStyle=(night?'#192537':'#fff');c.font=Math.min(12,Math.max(8,rh-2))+'px system-ui';if(w>=28&&h>=9)c.fillText(noteName(n.midi),x+4,y+h/2,w-7);
  }
  if(voice){
   // The reference trace and learner's measured trace use the same seconds
   // axis as the bars. Do not join across silence, unreliable readings or
   // sudden octave spikes, and never inflate the reference range.
   const plot=(readings,rate,student)=>{
    let previous=null,index=0;const start=offset,end=offset+(W-keys)/px;
    for(const f of readings||[]){
     const t=f.t*rate;if(t<start-.2)continue;if(t>end+.2)break;
     while(index<notes.length&&notes[index].end<t)index++;
     const target=notes[index]?.start<=t&&notes[index]?.end>=t?notes[index]:null;
     if(!target||f.confidence<.85){previous=null;continue;}
     const raw=f.midi+f.cents/100,p=student?projectPitch(raw,target.midi,exactBox.checked):raw;
     if(p<lo-.5||p>hi+.5){previous=null;continue;}
     const x=keys+(t-offset)*px,y=top+(hi-p+.5)*rh;
     const cents=Math.abs((p-target.midi)*100),color=student?(cents<=tolerance(difficultyBox.value)?'#1c8b66':cents<=100?'#dc8b24':'#bc403e'):'#675894';
     if(previous&&t-previous.t<=.16*rate&&Math.abs(p-previous.p)<2.5&&previous.id===target.id){c.strokeStyle=color;c.lineWidth=2;c.beginPath();c.moveTo(previous.x,previous.y);c.lineTo(x,y);c.stroke();}
     else{c.fillStyle=color;c.fillRect(x-1,y-1,2,2);}
     previous={t,p,x,y,id:target.id};
    }
   };
   if(mode==='record')plot(traceCapture?.readings,1,false);
   else{plot(current?.trace,1,false);if(mode==='practice'||result)plot(mode==='practice'?traceCapture?.readings:actualTrace,playRate,true);}
  }
  const cx=keys+(cursor-offset)*px;if(cx>=keys&&cx<=W){c.strokeStyle='#d86d25';c.lineWidth=2;c.beginPath();c.moveTo(cx,top);c.lineTo(cx,H);c.stroke();}c.restore();
  layout={keys,top,hi,rh,px,notes};timing.textContent=Math.max(0,cursor).toFixed(2).replace('.',',')+' s';
  const n=notes.find(n=>cursor>=n.start&&cursor<n.end)||notes.find(n=>n.start>cursor);currentNote.textContent=n?noteName(n.midi):'—';
  if(voice)currentNote.style.color='';
  if(voice&&mode==='practice'&&n){const f=traceCapture?.readings.at(-1),t=cursor/playRate;
   if(f&&Math.abs(t-f.t)<.18&&f.confidence>=.85&&cursor>=n.start&&cursor<n.end){const p=projectPitch(f.midi+f.cents/100,n.midi,exactBox.checked),cent=Math.round((p-n.midi)*100);currentNote.textContent=noteName(n.midi)+' · '+(cent>0?'+':'')+cent+' cents';currentNote.style.color=Math.abs(cent)<=tolerance(difficultyBox.value)?'#1c8b66':Math.abs(cent)<=100?'#b66b12':'#bc403e';}}
  else if(voice)currentNote.style.color='';
  const focused=mode!=='idle'?n:notes.find(n=>n.id===selected);if(focused){const y=top+(hi-focused.midi)*rh;if(y<canvasWrap.scrollTop||y+rh>canvasWrap.scrollTop+canvasWrap.clientHeight)canvasWrap.scrollTop=Math.max(0,y-canvasWrap.clientHeight*.45);}
 }
 let suppressClick=false;canvas.onclick=e=>{if(suppressClick){suppressClick=false;return;}if(mode!=='idle'||!layout)return;const r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;if(x<layout.keys||y<layout.top)return;const m=layout.hi-Math.floor((y-layout.top)/layout.rh),t=offset+(x-layout.keys)/layout.px;const n=layout.notes.find(a=>a.midi===m&&a.start<=t&&t<=a.end);if(n){cursor=n.start;selectNote(n.id);}};
 scroll.oninput=()=>{offset=Number(scroll.value);draw()};zoom.oninput=draw;
 let touch=null;canvas.addEventListener('pointerdown',e=>{if(mode!=='idle')return;suppressClick=false;touch={id:e.pointerId,x:e.clientX,offset};});canvas.addEventListener('pointermove',e=>{if(touch?.id===e.pointerId&&Math.abs(e.clientX-touch.x)>6){suppressClick=true;offset=touch.offset+(touch.x-e.clientX)/Number(zoom.value);draw();}});for(const evt of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(evt,()=>{touch=null;});
 function step(){if(mode==='idle')return;
  if(mode==='play'){
   cursor=Math.max(0,(audio.currentTime-anchor)*playRate);
   while(playIndex<current.notes.length&&anchor+current.notes[playIndex].start/playRate<audio.currentTime+.15){const n=current.notes[playIndex++];tone(n,Math.max(audio.currentTime,anchor+n.start/playRate),(n.end-n.start)/playRate);}
   if(cursor>=current.duration){stop(false);return;}
  }else if(mode==='record'){cursor=Math.max(0,audio.currentTime-anchor);if(cursor>=MAX_SECONDS||cap.notes.length>=MAX_NOTES){stop(false);return;}}
  else if(mode==='practice'){
   cursor=(audio.currentTime-anchor)*playRate;
   if(cursor<0)message('Prepárate… '+Math.ceil(-cursor/playRate));
   else if(cursor>=current.duration+playRate*.3){stop(false);return;}
   else message(voice?'Canta siguiendo las barras. No suena la guía para que el micrófono solo escuche tu voz.':'Imita las notas y el tiempo de las barras. No suena la guía para evitar interferencias.');
  }
  draw();frame=requestAnimationFrame(step);
 }
 async function start(kind){
  if(mode!=='idle')return;
  if(kind==='record'&&dirty&&!confirm('¿Descartar cambios sin guardar antes de grabar?'))return;
  if(kind==='practice'&&!current)return;
  const token=++epoch;mode='pending';result=null;resultPanel.textContent='';selected=null;sync();message('Solicitando permiso para el micrófono…');
  try{audio=getAudio();if(!audio)throw Error('Audio no disponible.');const config=settings();recordingConfig=config;const adjust=t=>t-(kind==='practice'&&voice?(Number(config.latencyMs)||0)/1000:0);const mic=root.PulsoAudio.createMic({audioContext:audio,referenceHz:kind==='practice'?current.referenceHz:config.referenceHz,sensitivity:config.sensitivity,adaptive:config.adaptive,minimumLevel:voice?Number(config.minimumLevel)||0:0,
    onReading:voice?r=>{if(token===epoch&&traceCapture)traceCapture.read(r,adjust(r.at));}:undefined,
    onNoteOn:(m,t)=>{if(token===epoch&&cap&&(mode==='record'||mode==='practice')&&adjust(t)>=anchor)cap.onNoteOn(m,adjust(t));},
    onNoteOff:(m,t,meta)=>{if(token===epoch&&cap)cap.onNoteOff(m,adjust(t),meta);},
    onError:e=>{if(token===epoch){stop(true);message(e?.message||'Micrófono interrumpido.',true);}}
  });source=mic;await mic.start();if(token!==epoch){mic.stop();return;}
  playRate=Number(pace.value)||1;anchor=audio.currentTime+(kind==='practice'?3:0);cap=capture({transpose,anchor,maxSeconds:kind==='practice'?MAX_SECONDS/playRate+1:MAX_SECONDS});cursor=offset=0;captureEnd=0;mode=kind;traceCapture=voice?captureTrace(anchor,kind==='practice'?MAX_SECONDS/playRate+1:MAX_SECONDS):null;actualTrace=[];
  if(kind==='record'){current=null;dirty=false;title.value='';message(voice?'Grabando… canta una nota cada vez. Detén la grabación al finalizar.':'Grabando… toca una nota cada vez. El botón Detener finaliza la grabación.');}
  sync();step();
  }catch(e){if(token===epoch){mode='idle';try{source?.stop()}catch{}source=null;sync();message(e?.message||'No se pudo iniciar el micrófono.',true);}}
 }
 async function play(){if(mode!=='idle'||!current?.notes?.length)return;const token=++epoch;mode='pending';sync();try{audio=getAudio();if(!audio)throw Error('Audio no disponible.');await audio.resume();message('Preparando MS Basic…');if(!root.PulsoTimbres?.prepareScore)throw Error('MS Basic no disponible.');await root.PulsoTimbres.prepareScore(audio,[voice?'piano':instrument],{ensemble:true});if(token!==epoch)return;playRate=Number(pace.value)||1;anchor=audio.currentTime+.05;playIndex=0;cursor=offset=0;mode='play';result=null;message('Escuchando las notas detectadas · MS Basic.');sync();step();}catch(e){if(token===epoch){mode='idle';sync();message(e.message,true);}}}
 function stop(cancelled){
  const old=mode;if(old==='idle')return;cancelAnimationFrame(frame);frame=0;stopSound();
  if(cap&&audio){captureEnd=Math.min(old==='practice'?MAX_SECONDS/playRate+1:MAX_SECONDS,Math.max(0,audio.currentTime-anchor));cap.finish(anchor+captureEnd);}
  ++epoch;try{source?.stop()}catch{}source=null;mode='idle';
  if(old==='record'&&cap?.notes.length){
   const config=recordingConfig||settings();current={format:FORMAT,version:VERSION,id:uid(),title:'Grabación '+new Date().toLocaleString('es-ES'),performer:profile.name||'Alumno',instrument,transpose,referenceHz:config.referenceHz,created:Date.now(),duration:captureEnd,notes:cap.notes.slice(),...(voice?{subtitle:'',author:'',trace:traceCapture?.finish(captureEnd)||[]}: {})};dirty=true;cursor=offset=0;message((cancelled?'Grabación interrumpida. ':'Grabación terminada. ')+current.notes.length+' notas. Revisa los finales punteados y guarda o exporta.');
  }else if(old==='record'){message('No se han detectado notas. Prueba a ajustar la sensibilidad.',true);}
  else if(old==='practice'&&cap&&!cancelled&&cursor>=current.duration){actualTrace=traceCapture?.finish(captureEnd)||[];result=score(current.notes,cap.notes,playRate,{voice,exact:exactBox.checked,difficulty:difficultyBox.value,trace:actualTrace});resultPanel.textContent=result.points+' / 1000 puntos · '+result.correct+' aciertos · '+result.missed+' omitidas · '+result.extra+' extra. Duración evaluada en '+result.durationMeasured+' notas; '+result.durationUnmeasured+' sin final fiable.'+(voice?' Afinación: '+(result.tuning===null?'no evaluable':result.tuning+'% en '+result.tuningMeasured+' notas')+'.':'')+' Resultado experimental, no incluido en el ranking.';message('Práctica terminada.');}
  else if(old==='practice'){message('Práctica detenida. No se registra una puntuación incompleta.');}
  else message('Reproducción detenida.');
  cap=null;traceCapture=null;refresh();
 }
 if(voice){const subtitle=trigger.querySelector?.('small');if(subtitle)subtitle.textContent='Modo libre · Canta, graba y practica la melodía.';}
 trigger.hidden=false;trigger.onclick=()=>{if(canOpen&&!canOpen())return;refresh();dialog.showModal();draw();};
 dialog.addEventListener('cancel',e=>{e.preventDefault();close.click();});
 dialog.addEventListener('close',()=>{if(mode!=='idle')stop(true);});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode!=='idle')stop(true);});
 root.addEventListener?.('pagehide',()=>{if(mode!=='idle')stop(true);});
 if(root.ResizeObserver)new ResizeObserver(draw).observe(canvasWrap);
 return {dialog};
}
const api={FORMAT,VERSION,validate,parse,noteName,capture,captureTrace,tuningReadings,pitchDoubt,edit,remove,score,repository,mount};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.PracticaWindFree=api;
})(typeof globalThis!=='undefined'?globalThis:this);
