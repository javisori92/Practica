/* File workflows are local to the device. A blank draft contains no pitched notes. */
(function(root){
 'use strict';
 const MIME='application/vnd.recordare.musicxml+xml';
 const METERS=['2/4','3/4','4/4','5/4','6/4','2/2','3/2','3/8','5/8','6/8','7/8','9/8','12/8'];
 const MAJOR=['Do♭','Sol♭','Re♭','La♭','Mi♭','Si♭','Fa','Do','Sol','Re','La','Mi','Si','Fa♯','Do♯'];
 const MINOR=['La♭','Mi♭','Si♭','Fa','Do','Sol','Re','La','Mi','Si','Fa♯','Do♯','Sol♯','Re♯','La♯'];
 const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
 const clean=(v,max=90)=>String(v??'').replace(/[\x00-\x1f\x7f]/g,'').trim().slice(0,max);
 const stem=v=>clean(v).replace(/[\\/:*?"<>|]/g,'-').replace(/\.[ .]*$/,'').replace(/^[ .]+/,'')||'Partitura';
 const titleFromFile=name=>String(name||'').replace(/\.(musicxml|xml|mxl|mscz|mscx|mid|midi)$/i,'');
 const keys=()=>MAJOR.flatMap((m,i)=>[[`${i-7}:major`,`${m} mayor`],[`${i-7}:minor`,`${MINOR[i]} menor`]]);
 function blankPiano({title='Partitura sin título',meter='4/4',key='0:major',bpm=90,measures=4,pickup=false}={}){
  const t=clean(title);if(!t)throw Error('Escribe un título.');
  if(!METERS.includes(meter))throw Error('Elige un compás válido.');
  if(!keys().some(([v])=>v===key))throw Error('Elige una tonalidad válida.');
  bpm=Number(bpm);measures=Number(measures);
  if(!Number.isInteger(bpm)||bpm<20||bpm>300)throw Error('El tempo debe estar entre 20 y 300 BPM.');
  if(!Number.isInteger(measures)||measures<1||measures>64)throw Error('Indica entre 1 y 64 compases iniciales.');
  const [num,den]=meter.split('/').map(Number),[fifths,mode]=key.split(':'),div=480,span=num*4*div/den;
  const attributes=`<attributes><divisions>${div}</divisions><key><fifths>${fifths}</fifths><mode>${mode}</mode></key><time><beats>${num}</beats><beat-type>${den}</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>`;
  const tempo=`<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${bpm}</per-minute></metronome></direction-type><sound tempo="${bpm}"/></direction>`;
  const bars=Array.from({length:measures+(pickup?1:0)},(_,i)=>`<measure number="${pickup?i:i+1}">${i===0?attributes+tempo:''}<forward><duration>${span}</duration></forward></measure>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><work><work-title>${escape(t)}</work-title></work>${pickup?'<identification><miscellaneous><miscellaneous-field name="practica-optional-pickup-v1">1</miscellaneous-field></miscellaneous></identification>':''}<part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">${bars}</part></score-partwise>`;
 }
 function blankFourHands(options={}){
  const solo=blankPiano(options),part=solo.match(/<part id="P1">[\s\S]*?<\/part>/)[0],info=solo.match(/<score-part id="P1">[\s\S]*?<\/score-part>/)[0];
  const primo=info.replace('<part-name>Piano</part-name>','<part-name>Piano · Primo</part-name>'),secondo=info.replace(/P1/g,'P2').replace('<part-name>Piano</part-name>','<part-name>Piano · Secondo</part-name>').replace('<midi-channel>1</midi-channel>','<midi-channel>2</midi-channel>');
  // One common printed metronome direction in Primo. The Secondo editor
  // temporarily projects the same tempo without duplicating it on export.
  const second=part.replace('<part id="P1">','<part id="P2">').replace(/<direction placement="above"><direction-type><metronome>[\s\S]*?<\/direction>/,'');
  return solo.replace(info,primo+secondo).replace(part,part+second);
 }
 // The editor stores written notes, with sounding transposition in MusicXML metadata.
 const monoInfo={voice:[54,'G2',0,0,0],guitar:[25,'G2',0,0,-1],violin:[41,'G2',0,0,0],cello:[43,'F4',0,0,0],flute:[74,'G2',0,0,0],recorder:[75,'G2',0,0,0],ocarina:[80,'G2',0,0,1],clarinet:[72,'G2',-1,-2,0],'alto-sax':[66,'G2',-5,-9,0],'tenor-sax':[67,'G2',-1,-2,-1],oboe:[69,'G2',0,0,0],trumpet:[57,'G2',-1,-2,0],trombone:[58,'F4',0,0,0],'french-horn':[61,'G2',-4,-7,0],tuba:[59,'F4',0,0,0],xylophone:[14,'G2',0,0,1],marimba:[13,'G2',0,0,0]};
 function blankMono({instrument,name,...options}={}){
  const info=monoInfo[instrument];if(!info)throw Error('Instrumento no compatible con el editor melódico.');
  const [program,clef,dia,chr,oct]=info, label=escape(clean(name||instrument,120));
  const tr=chr||oct?'<transpose><diatonic>'+dia+'</diatonic><chromatic>'+chr+'</chromatic>'+(oct?'<octave-change>'+oct+'</octave-change>':'')+'</transpose>':'';
  return blankPiano(options).replace('<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>','<staves>1</staves><clef><sign>'+clef[0]+'</sign><line>'+clef[1]+'</line></clef>'+tr).replace('<part-name>Piano</part-name>','<part-name>'+label+'</part-name>').replace('<instrument-name>Piano</instrument-name>','<instrument-name>'+label+'</instrument-name>').replace('<midi-program>1</midi-program>','<midi-program>'+program+'</midi-program>');
 }
 // A newly created score has an optional, full-width editing area before bar 1.
 // Keep it explicit in the working XML so all track projections agree. Only a
 // finished export removes this draft-only MusicXML miscellaneous field.
 const PICKUP_MARK='practica-optional-pickup-v1',pickupChildren=(x,name)=>Array.from(x?.children||[]).filter(n=>!name||n.localName===name),pickupChild=(x,name)=>pickupChildren(x,name)[0];
 function pickupField(doc){return Array.from(doc?.documentElement?.querySelectorAll('identification > miscellaneous > miscellaneous-field')||[]).find(n=>n.getAttribute('name')===PICKUP_MARK);}
 function hasOptionalPickup(value){try{const d=typeof value==='string'?new DOMParser().parseFromString(value,'application/xml'):value;return !!pickupField(d);}catch{return false;}}
 function pickupPartition(m){
  const one=pickupChild,number=(x,name)=>Number(one(x,name)?.textContent||0);
  let div=0,cursor=0,extent=0,last=null;const rows=[],events=[];
  for(const node of pickupChildren(m)){
   const tag=node.localName;
   if(tag==='attributes'){const next=number(node,'divisions');if(next){if(div&&div!==next)throw Error('La zona de anacrusa tiene cambios de resolución incompatibles.');div=next;}}
   if(tag==='forward'||tag==='backup'){cursor+=(tag==='forward'?1:-1)*number(node,'duration');if(!Number.isSafeInteger(cursor)||cursor<0)throw Error('Posición inválida en la anacrusa.');extent=Math.max(extent,cursor);continue;}
   if(tag==='note'){
    if(one(node,'grace')||one(node,'cue')||one(node,'unpitched'))throw Error('No se puede acortar esta anacrusa con indicaciones especiales.');
    const duration=number(node,'duration'),chord=!!one(node,'chord'),rest=!!one(node,'rest'),at=chord?last:cursor;
    if(!Number.isSafeInteger(at)||!Number.isSafeInteger(duration)||duration<1)throw Error('Duración inválida en la anacrusa.');
    rows.push({node,tag,at,duration,chord,rest});if(!rest)events.push({at,end:at+duration});
    if(!chord){last=at;cursor+=duration;extent=Math.max(extent,cursor);}continue;
   }
   const offset=tag==='direction'||tag==='sound'?number(node,'offset'):0;
   rows.push({node,tag,at:cursor+offset,offset});
  }
  if(!Number.isSafeInteger(div)||div<=0||!Number.isSafeInteger(extent)||extent<=0)throw Error('La anacrusa no tiene duración o divisiones válidas.');
  return {m,rows,events,extent,div};
 }
 function finalizePickup(xml){
  if(typeof xml!=='string'||!xml.includes(PICKUP_MARK))return xml;
  const doc=new DOMParser().parseFromString(xml,'application/xml'),field=pickupField(doc),one=pickupChild,all=pickupChildren,r=doc.documentElement;
  if(!field)return xml;
  if(r.localName!=='score-partwise'||doc.querySelector('parsererror'))throw Error('La partitura nueva no es válida.');
  const parts=all(r,'part'),plans=parts.map(p=>{const ms=all(p,'measure');if(ms.length<2||ms[0].getAttribute('number')!=='0'||ms[0].getAttribute('implicit')==='yes')throw Error('El compás 0 debe permanecer antes del primer compás de la obra.');return {...pickupPartition(ms[0]),part:p,next:ms[1]};});
  const extent=plans[0]?.extent/plans[0]?.div,eps=1e-8;if(!extent||plans.some(p=>Math.abs(p.extent/p.div-extent)>eps))throw Error('Los instrumentos no tienen la misma duración en el compás de anacrusa.');
  const pitched=plans.flatMap(p=>p.events.map(e=>({at:e.at/p.div,end:e.end/p.div}))),empty=!pitched.length,a=empty?0:Math.min(...pitched.map(e=>e.at)),z=empty?0:Math.max(...pitched.map(e=>e.end));
  const el=(p,tag,v)=>{const n=doc.createElementNS(p.namespaceURI,tag);if(v!==undefined)n.textContent=String(v);return n;};
  for(const p of plans){
   const {m,next,div,rows}=p;
   // All initial context precedes the music of the next retained bar.
   const before=next.firstElementChild,appendToNext=n=>next.insertBefore(n,before);
   if(empty){for(const row of rows)if(row.tag!=='note'){one(row.node,'offset')?.remove();appendToNext(row.node);}m.remove();continue;}
   const ticks=(z-a)*div;if(Math.abs(ticks-Math.round(ticks))>eps||ticks<1)throw Error('Las divisiones de una pista no permiten conservar exactamente la duración de la anacrusa.');
   const limit=Math.round(ticks),first=a*div,last=z*div,full=Math.abs(z-a-extent)<eps;
   // Retain original note nodes and chord ordering; rebuild the cursor in
   // exact local divisions. Other parts stay synchronized, even if silent.
   let cursor=0,previousAttack=null;const output=doc.createDocumentFragment(),shift=target=>{if(!Number.isSafeInteger(target)||target<0||target>limit)throw Error('Posición de anacrusa no representable.');if(target!==cursor){const n=el(m,target>cursor?'forward':'backup');n.append(el(m,'duration',Math.abs(target-cursor)));output.append(n);cursor=target;}};
   const toTicks=value=>{const n=value-first;if(Math.abs(n-Math.round(n))>eps)throw Error('Ajuste de anacrusa no representable exactamente.');return Math.round(n);};
   for(const row of rows){
    const n=row.node;
    if(row.tag==='note'){
     if(row.rest&&(row.at<first-eps||row.at+row.duration>last+eps))continue;
     const at=toTicks(row.at);if(row.chord){if(previousAttack!==at)throw Error('Un acorde de la anacrusa no se puede conservar entero.');}
     else{shift(at);previousAttack=at;cursor+=row.duration;}
     output.append(n);continue;
    }
    one(n,'offset')?.remove();
    if(row.at>last+eps||row.at>=last-eps&&row.tag!=='barline'){appendToNext(n);continue;}
    if(row.tag==='barline'){shift(limit);output.append(n);continue;}
    const at=row.at<=first+eps?0:toTicks(row.at);shift(at);output.append(n);previousAttack=null;
   }
   shift(limit);m.replaceChildren(output);
   if(full){m.removeAttribute('implicit');all(p.part,'measure').forEach((mm,i)=>mm.setAttribute('number',String(i+1)));}
   else m.setAttribute('implicit','yes');
  }
  const misc=field.parentElement,id=misc.parentElement;field.remove();if(!misc.children.length)misc.remove();if(!id.children.length)id.remove();
  return new XMLSerializer().serializeToString(doc);
 }

 function applePicker(n){return /iPad|iPhone|iPod/i.test(n?.userAgent||'')||(/Mac/i.test(n?.platform||n?.userAgent||'')&&n?.maxTouchPoints>1);}
 async function saveAs(xml,{title='Partitura',win=root}={}){
  if(typeof xml!=='string'||!xml.trim())throw Error('No hay una partitura para guardar.');
  const name=stem(title)+'.musicxml',data=new Blob([xml],{type:MIME});
  if(typeof win.showSaveFilePicker==='function'&&(!win.top||win.top===win)){
   let handle;
   try{handle=await win.showSaveFilePicker({suggestedName:name,types:[{description:'Partitura MusicXML',accept:{[MIME]:['.musicxml']}}]});}
   catch(e){if(e?.name==='AbortError')return {status:'cancelled',message:'Guardado cancelado.'};if(!['SecurityError','NotSupportedError','NotAllowedError','TypeError'].includes(e?.name))throw Error('No se pudo elegir la ubicación. Inténtalo otra vez.');}
   if(handle){
    let stream;
    try{stream=await handle.createWritable();await stream.write(data);await stream.close();return {status:'saved',message:'Archivo guardado: '+(handle.name||name)+'.'};}
    catch(e){try{await stream?.abort?.()}catch{}throw Error('No se pudo escribir el archivo. Conserva los cambios y prueba otra ubicación.');}
   }
  }
  // Apple mobile's native share sheet exposes Guardar en Archivos, including a folder choice.
  // Never claim a file path was saved: only the user knows which share destination they chose.
  if(applePicker(win.navigator)&&typeof win.File==='function'&&typeof win.navigator?.share==='function'){
   const file=new win.File([data],name,{type:'application/xml'}),share={files:[file]};
   if(win.navigator.canShare?.(share)){
    try{await win.navigator.share(share);return {status:'shared',message:'Archivo entregado al menú Compartir. Si elegiste Guardar en Archivos, allí lo encontrarás.'};}
    catch(e){if(e?.name==='AbortError')return {status:'cancelled',message:'Guardado cancelado.'};if(!['NotAllowedError','NotSupportedError','TypeError'].includes(e?.name))throw Error('No se pudo utilizar Compartir. Inténtalo otra vez.');}
   }
  }
  const href=win.URL.createObjectURL(data),a=win.document.createElement('a');a.href=href;a.download=name;win.document.body.append(a);a.click();a.remove();win.setTimeout(()=>win.URL.revokeObjectURL(href),12000);
  return {status:'downloaded',message:'Archivo preparado: '+name+'. Consulta Archivos o Descargas.'};
 }
 function setup(){
  const d=root.document, bridge=root.PulsoScanBridge;
  if(!bridge||d.getElementById('scoreFilesDialog'))return;
  const by=id=>d.getElementById(id), actions=d.getElementById('homeLibraryActions');if(!actions)return;
  const launch=d.createElement('button');launch.id='scoreFilesOpen';launch.type='button';launch.className='ruta-nav-row';launch.setAttribute('aria-label','Editor de partituras');launch.title='Editor de partituras';launch.innerHTML='<svg data-lucide="pencil" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" /><path d="m15 5 4 4" /></svg><span><strong>Editor</strong><small>Crear, importar o editar partituras.</small></span>';actions.append(launch);
  const dialog=d.createElement('dialog');dialog.id='scoreFilesDialog';dialog.setAttribute('aria-labelledby','scoreFilesTitle');
  dialog.innerHTML=`<header><div><div class="overline">PARTITURAS / EDITOR</div><h2 id="scoreFilesTitle">Editor de partituras</h2></div><button id="scoreFilesClose" type="button" class="icon" aria-label="Cerrar editor de archivos">×</button></header>
  <div id="scoreFilesHome"><p class="muted small">Crea tu propia partitura o abre un archivo para cambiar sus notas. Los archivos que guardes no reemplazan el original automáticamente. En iPhone y iPad puedes elegir Guardar en Archivos en el menú Compartir, si está disponible.</p><div class="add-score-methods"><button id="scoreFilesNew" class="add-score-method" type="button"><strong>Nueva partitura</strong><small>Empieza desde cero con el instrumento del perfil.</small></button><button id="scoreFilesChoose" class="add-score-method" type="button"><strong>Importar para editar</strong><small>MusicXML, MuseScore o MIDI (notación reconstruida). No se añadirá al repertorio hasta guardar.</small></button><button id="scoreFilesLibrary" class="add-score-method" type="button"><strong>Editar del repertorio</strong><small>Elige una partitura guardada y entra directamente al editor.</small></button></div><input id="scoreFilesInput" type="file" accept=".xml,.musicxml,.mxl,.mscx,.mscz,.mid,.midi" hidden><p class="small muted">También puedes abrir una partitura guardada en el repertorio y tocar Editar partitura.</p></div>
  <form id="scoreFilesNewForm" hidden><label id="scoreFilesLayoutRow" hidden>Formación<select id="scoreFilesLayout"><option value="solo">Piano solo</option><option value="four">Piano a cuatro manos · Primo y Secondo</option></select></label><label>Título<input id="scoreFilesName" maxlength="90" required value="Partitura sin título"></label><div class="score-files-fields"><label>Compás<select id="scoreFilesMeter"></select></label><label>Tempo ♩ (BPM)<input id="scoreFilesBpm" type="number" min="20" max="300" step="1" required value="90"></label><label>Tonalidad<select id="scoreFilesKey"></select></label><label>Compases iniciales<input id="scoreFilesMeasures" type="number" min="1" max="64" value="4" required></label></div><p class="small muted">La partitura empieza vacía. El compás 0 es opcional: solo se conservará si escribes una anacrusa. Los huecos sin notas son silencios.</p><div class="score-files-actions"><button id="scoreFilesBack" type="button" class="button secondary">Atrás</button><button type="submit" class="button primary">Crear y editar</button></div></form><p id="scoreFilesStatus" role="status" aria-live="polite" class="small"></p>`;
  d.body.append(dialog);
  for(const meter of METERS)by('scoreFilesMeter').add(new Option(meter,meter));for(const [v,t] of keys())by('scoreFilesKey').add(new Option(t,v));
  by('scoreFilesMeter').value='4/4';by('scoreFilesKey').value='0:major';
  const say=msg=>{by('scoreFilesStatus').textContent=msg||'';};
  let busy=false;
  function screen(newDraft){by('scoreFilesHome').hidden=!!newDraft;by('scoreFilesNewForm').hidden=!newDraft;say('');if(newDraft){const context=root.PracticaFingeringBridge?.generalContext?.()||{},instrument=context.instrument||bridge.selectedInstrument?.()||'piano';by('scoreFilesLayoutRow').hidden=instrument!=='piano';by('scoreFilesLayout').value='solo';by('scoreFilesName').focus();}}
  const recoveryPanel=d.createElement('section');recoveryPanel.className='score-recovery-panel';recoveryPanel.hidden=true;recoveryPanel.setAttribute('aria-label','Edición pendiente');by('scoreFilesHome').prepend(recoveryPanel);
  const recoveryButtons=d.createElement('div');recoveryButtons.className='score-recovery-actions';
  const recoveryHeading=d.createElement('h3'),recoveryText=d.createElement('p');recoveryText.className='small muted';
  function recoveryButton(label,cls,fn){const b=d.createElement('button');b.type='button';b.className='button '+cls;b.textContent=label;b.onclick=fn;return b;}
  let recovering=false,check=0;
  async function checkRecovery(){const ticket=++check;recoveryPanel.hidden=true;if(!root.PracticaEditorRecovery)return;
   try{const rows=await root.PracticaEditorRecovery.list();if(ticket!==check||!dialog.open||!rows.length)return;const record=rows[0];recoveryHeading.textContent='Hay una edición pendiente';recoveryText.textContent='«'+record.title+'» · '+(record.kind==='arcade'?'Arcade':'Partitura')+' · '+new Date(record.updated).toLocaleString('es-ES')+'. ¿Quieres retomar la edición o eliminar el borrador?';
    const resume=recoveryButton('Retomar edición','primary',async()=>{if(recovering)return;recovering=true;try{if(record.kind==='arcade'){dialog.close();await bridge.resumeArcadeDraft(record);}else await openEditor(record.xml,record.title,record.context?.draftSource?{draftSource:record.context.draftSource,reconstructed:record.context.reconstructed}:null,record);}catch(e){if(!dialog.open)dialog.showModal();say(e?.message||'No se pudo recuperar el borrador.');}finally{recovering=false;}});
    const discard=recoveryButton('Eliminar borrador','secondary',async()=>{if(recovering||!root.confirm('¿Eliminar esta edición pendiente? La partitura original no cambiará.'))return;recovering=true;try{await root.PracticaEditorRecovery.drop(record);say('Borrador eliminado.');await checkRecovery();}catch(e){say(e.message);}finally{recovering=false;}});
    recoveryButtons.replaceChildren(resume,discard,recoveryButton('Más tarde','plain',()=>{recoveryPanel.hidden=true}));recoveryPanel.replaceChildren(recoveryHeading,recoveryText,recoveryButtons);recoveryPanel.hidden=false;
   }catch(e){if(ticket===check&&dialog.open)say('No se pudo consultar el almacenamiento de borradores.');}
  }
  launch.onclick=()=>{screen(false);dialog.showModal();checkRecovery()};
  by('scoreFilesNew').onclick=()=>screen(true);by('scoreFilesBack').onclick=()=>screen(false);
  by('scoreFilesLibrary').onclick=()=>{if(busy)return;if(!bridge.openEditorRepertoire){say('No se pudo abrir el repertorio del editor. Recarga Práctica.');return;}dialog.close();bridge.openEditorRepertoire()};
  function close(){if(!busy&&dialog.open)dialog.close();}
  by('scoreFilesClose').onclick=close;dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
  async function openEditor(xml,initialTitle,draft=null,recoveryRecord=null){
   const context=recoveryRecord?.context||{draftSource:draft?.draftSource||null,reconstructed:!!draft?.reconstructed};const editorSession=context.editorSession||(context.editorSession={});
   if(!root.PracticaEditorWorkspace?.open)throw Error('El editor actual no está disponible. Recarga Práctica.');
   // A normal score always goes directly to the modern workspace. Unsupported
   // notation is opened in its protected visual view, never the old editor.
   await root.PracticaEditorWorkspace.open({xml,initialTitle,preferBars:true,initialDirty:!!recoveryRecord,initialMeasure:recoveryRecord?.measure||0,initialTrackId:recoveryRecord?.track,initialStaff:recoveryRecord?.staff||1,recoveryRecord,recoveryContext:context,saveLabel:'Guardar en repertorio',keepOpenAfterSave:true,onSave:async value=>draft&&!value.saveAs?bridge.saveImportedDraft(value.xml,value.title,draft.draftSource,editorSession):bridge.saveEdited(value.xml,value.title,value.saveAs?{}:editorSession),onClose:reason=>{if(reason!=='saved'&&!dialog.open){screen(false);dialog.showModal();checkRecovery()}},onSaveFile:({xml,title})=>saveAs(xml,{title}),onExportNative:({xml})=>bridge.exportDraft(xml,'mscz'),onExportHtml:async({xml,title})=>{const blob=await bridge.exportDraft(xml,'html');const a=d.createElement('a'),u=URL.createObjectURL(blob);a.href=u;a.download=stem(title)+'.html';d.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),12000)}});
   dialog.close();
   if(draft?.reconstructed){
    const editor=d.querySelector('.pse-dialog[open] .pse-body');
    if(editor){const note=d.createElement('p');note.className='pse-message';note.setAttribute('role','status');note.textContent='MIDI reconstruido: las figuras, voces y compases pueden diferir de la escritura original. Revísalos antes de incorporar la partitura.';editor.prepend(note);}
   }
  }
  by('scoreFilesNewForm').onsubmit=async e=>{e.preventDefault();try{const title=by('scoreFilesName').value;const context=root.PracticaFingeringBridge?.generalContext?.()||{},instrument=context.instrument||bridge.selectedInstrument?.()||'piano',name=context.instrumentName||bridge.instruments?.().find(i=>i.id===instrument)?.name;const blank=instrument==='piano'?(by('scoreFilesLayout').value==='four'?blankFourHands:blankPiano):blankMono;await openEditor(blank({instrument,name,title,meter:by('scoreFilesMeter').value,key:by('scoreFilesKey').value,bpm:by('scoreFilesBpm').value,measures:by('scoreFilesMeasures').value,pickup:true}),title);}catch(e){say(e?.message||'No se pudo crear la partitura.');}};
  by('scoreFilesChoose').onclick=()=>{if(busy)return;const input=by('scoreFilesInput');if(applePicker(root.navigator))input.removeAttribute('accept');input.click();};
  by('scoreFilesInput').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(!file||busy)return;busy=true;by('scoreFilesChoose').disabled=true;say('Abriendo archivo…');try{const draft=await bridge.openEditable(file);await openEditor(draft.xml,draft.initialTitle,draft);}catch(e){say(e?.message||'No se pudo abrir la partitura.');}finally{busy=false;by('scoreFilesChoose').disabled=false;}};
 }
 function openImport(){const d=root.document,dialog=d?.getElementById('scoreFilesDialog');if(!dialog)return false;const trigger=d.getElementById('scoreFilesOpen');if(!dialog.open){if(trigger)trigger.click();else dialog.showModal();}d.getElementById('scoreFilesChoose')?.click();return true;}
 const api=Object.freeze({openImport,blankPiano,blankFourHands,blankMono,saveAs,keys,stem,titleFromFile,applePicker,hasOptionalPickup,finalizePickup});
 if(typeof module==='object'&&module.exports)module.exports=api;else{root.PracticaScoreFiles=api;const startWhenReady=()=>Promise.resolve(root.PracticaAppReady).then(setup);if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',startWhenReady,{once:true});else startWhenReady();}
})(globalThis);
