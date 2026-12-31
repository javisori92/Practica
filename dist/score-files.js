/* File workflows are local to the device. A blank draft contains no pitched notes. */
(function(root){
 'use strict';
 const MIME='application/vnd.recordare.musicxml+xml';
 const METER_NUMERATORS=Array.from({length:12},(_,i)=>i+1),METER_DENOMINATORS=[1,2,4,8,16];
 const METERS=METER_NUMERATORS.flatMap(n=>METER_DENOMINATORS.map(d=>n+'/'+d));
 const MAJOR=['Do♭','Sol♭','Re♭','La♭','Mi♭','Si♭','Fa','Do','Sol','Re','La','Mi','Si','Fa♯','Do♯'];
 const MINOR=['La♭','Mi♭','Si♭','Fa','Do','Sol','Re','La','Mi','Si','Fa♯','Do♯','Sol♯','Re♯','La♯'];
 const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
 const clean=(v,max=90)=>String(v??'').replace(/[\x00-\x1f\x7f]/g,'').trim().slice(0,max);
 const stem=v=>clean(v).replace(/[\\/:*?"<>|]/g,'-').replace(/\.[ .]*$/,'').replace(/^[ .]+/,'')||'Partitura';
 const titleFromFile=name=>String(name||'').replace(/\.(musicxml|xml|mxl|mscz|mscx|mid|midi)$/i,'');
 const keys=()=>MAJOR.flatMap((m,i)=>[[`${i-7}:major`,`${m} mayor`],[`${i-7}:minor`,`${MINOR[i]} menor`]]);
 function blankPiano({title='Partitura sin título',author='',subtitle='',meter='4/4',key='0:major',bpm=90,tempoText='',measures=4,pickup=false}={}){
  const t=clean(title);if(!t)throw Error('Escribe un título.');
  const composer=String(author??'').normalize('NFC').replace(/[\x00-\x1f\x7f]/g,' ').replace(/\s+/gu,' ').trim().slice(0,100);
  const sub=clean(subtitle,140),credit=(role,text,x,y,size,align)=>text?`<credit page="1"><credit-type>${role}</credit-type><credit-words default-x="${x}" default-y="${y}" justify="${align}" halign="${align}" valign="top" font-size="${size}"${role==='title'?' font-weight="bold"':''}>${escape(text)}</credit-words></credit>`:'';
  const credits=credit('title',t,595,1614,22,'center')+credit('subtitle',sub,595,1569,14,'center')+credit('composer',composer,1120,sub?1532:1559,10,'right');
  const identification='<identification>'+(composer?'<creator type="composer">'+escape(composer)+'</creator>':'')+'<miscellaneous><miscellaneous-field name="practica-created-score-v1">1</miscellaneous-field>'+(pickup?'<miscellaneous-field name="practica-optional-pickup-v1">1</miscellaneous-field>':'')+'</miscellaneous></identification>';
  if(!METERS.includes(meter))throw Error('Elige un compás válido.');
  if(!keys().some(([v])=>v===key)&&!/^(-?[0-7]):unspecified$/.test(key))throw Error('Elige una armadura válida.');
  bpm=Number(bpm);measures=Number(measures);
  if(!Number.isInteger(bpm)||bpm<20||bpm>300)throw Error('El tempo debe estar entre 20 y 300 BPM.');
  if(!Number.isInteger(measures)||measures<1||measures>200)throw Error('Indica entre 1 y 200 compases iniciales.');
  const [num,den]=meter.split('/').map(Number),[fifths,mode]=key.split(':'),div=480,span=num*4*div/den;
  const attributes=`<attributes><divisions>${div}</divisions><key><fifths>${fifths}</fifths>${mode==='unspecified'?'': '<mode>'+mode+'</mode>'}</key><time><beats>${num}</beats><beat-type>${den}</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>`;
  const tempo=String(tempoText).trim()?'<direction placement="above"><direction-type><words font-weight="bold">'+escape(String(tempoText).trim().slice(0,100))+'</words></direction-type><sound tempo="'+bpm+'"/></direction>':`<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${bpm}</per-minute></metronome></direction-type><sound tempo="${bpm}"/></direction>`;
  const bars=Array.from({length:measures+(pickup?1:0)},(_,i)=>`<measure number="${pickup?i:i+1}">${i===0?attributes+tempo:''}<forward><duration>${span}</duration></forward></measure>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><work><work-title>${escape(t)}</work-title></work>${identification}<defaults><scaling><millimeters>7</millimeters><tenths>40</tenths></scaling><page-layout><page-height>1684</page-height><page-width>1190</page-width><page-margins type="both"><left-margin>70</left-margin><right-margin>70</right-margin><top-margin>70</top-margin><bottom-margin>70</bottom-margin></page-margins></page-layout></defaults>${credits}<part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">${bars}</part></score-partwise>`;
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
 const monoInfo={voice:[54,'G2',0,0,0],guitar:[25,'G2',0,0,-1],violin:[41,'G2',0,0,0],cello:[43,'F4',0,0,0],flute:[74,'G2',0,0,0],recorder:[75,'G2',0,0,0],ocarina:[80,'G2',0,0,1],clarinet:[72,'G2',-1,-2,0],'alto-sax':[66,'G2',-5,-9,0],'tenor-sax':[67,'G2',-1,-2,-1],oboe:[69,'G2',0,0,0],bassoon:[71,'F4',0,0,0],piccolo:[73,'G2',0,0,1],trumpet:[57,'G2',-1,-2,0],trombone:[58,'F4',0,0,0],'french-horn':[61,'G2',-4,-7,0],tuba:[59,'F4',0,0,0],xylophone:[14,'G2',0,0,1],marimba:[13,'G2',0,0,0]};
 function blankMono({instrument,name,...options}={}){
  const info=monoInfo[instrument];if(!info)throw Error('Instrumento no compatible con el editor melódico.');
  const [program,clef,dia,chr,oct]=info, label=escape(clean(name||instrument,120));
  const tr=chr||oct?'<transpose><diatonic>'+dia+'</diatonic><chromatic>'+chr+'</chromatic>'+(oct?'<octave-change>'+oct+'</octave-change>':'')+'</transpose>':'';
  return blankPiano(options).replace('<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>','<staves>1</staves><clef><sign>'+clef[0]+'</sign><line>'+clef[1]+'</line></clef>'+tr).replace('<part-name>Piano</part-name>','<part-name>'+label+'</part-name>').replace('<instrument-name>Piano</instrument-name>','<instrument-name>'+label+'</instrument-name>').replace('<midi-program>1</midi-program>','<midi-program>'+program+'</midi-program>');
 }
 // Create all parts together, using the same musical extent, divisions, and
 // optional pickup. The key pair is informational: no major/minor choice is
 // made for the student. On ensembles the chosen armature is concert pitch.
 function keyDescription(fifths){
  const n=Number(fifths);if(!Number.isInteger(n)||n<-7||n>7)throw Error('Armadura fuera de rango.');
  return {count:n===0?'0':Math.abs(n)+' '+(n>0?'♯':'♭'),names:MAJOR[n+7]+' mayor / '+MINOR[n+7]+' menor'};
 }
 function blankEnsemble({formation=[],...options}={}){
  if(!Array.isArray(formation)||!formation.length||formation.length>15)throw Error('Elige entre 1 y 15 instrumentos.');
  const rows=formation.map(v=>typeof v==='string'?{instrument:v}:v);
  if(rows.some(r=>!r||!['piano','piano-four',...Object.keys(monoInfo)].includes(r.instrument)))throw Error('Instrumento no compatible.');
  if(rows.length===1){const {instrument,name}=rows[0];return instrument==='piano'?blankPiano(options):instrument==='piano-four'?blankFourHands(options):blankMono({instrument,name,...options});}
  const expanded=rows.flatMap(r=>r.instrument==='piano-four'?[{instrument:'piano',name:'Piano · Primo'},{instrument:'piano',name:'Piano · Secondo'}]:[r]);
  if(expanded.length>15)throw Error('La formación no puede superar 15 pistas melódicas.');
  const count=new Map(),totals=new Map();expanded.forEach(r=>totals.set(r.name||r.instrument,(totals.get(r.name||r.instrument)||0)+1));
  const channels=Array.from({length:16},(_,i)=>i+1).filter(x=>x!==10);
  const base=blankPiano(options),match=(xml,tag)=>xml.match(tag==='part'?/<part id="P1">[\s\S]*?<\/part>/:/<score-part id="P1">[\s\S]*?<\/score-part>/)?.[0];
  const baseKey=options.key||'0:major',[f,mode]=baseKey.split(':');
  const parts=[],infos=[];
  expanded.forEach((r,i)=>{
   const instrument=r.instrument,id='P'+(i+1),channel=channels[i],name=r.name||(instrument==='piano'?'Piano':instrument),info=monoInfo[instrument];
   const k=r.name||instrument,index=(count.get(k)||0)+1;count.set(k,index);
   const label=name+(totals.get(k)>1?' '+index:'');
   let fifths=Number(f);if(info){fifths=Number(f)-7*info[3]+12*info[2];while(fifths>7)fifths-=12;while(fifths<-7)fifths+=12;}
   const opt={...options,key:fifths+':'+mode};
   const xml=instrument==='piano'?blankPiano(opt):blankMono({instrument,name:label,...opt});
   let sp=match(xml,'score-part'),part=match(xml,'part');if(!sp||!part)throw Error('No se pudo crear una pista.');
   if(instrument==='piano')sp=sp.replace('<part-name>Piano</part-name>','<part-name>'+escape(label)+'</part-name>');
   sp=sp.replace(/P1(?=[-" ])/g,id).replace('<midi-channel>1</midi-channel>','<midi-channel>'+channel+'</midi-channel>');
   part=part.replace('<part id="P1">','<part id="'+id+'">');
   if(i>0)part=part.replace(/<direction placement="above"><direction-type><metronome>[\s\S]*?<\/direction>/,'<sound tempo="'+Number(options.bpm??90)+'"/>');
   infos.push(sp);parts.push(part);
  });
  return base.replace(match(base,'score-part'),infos.join('')).replace(match(base,'part'),parts.join(''));
 }
 function tapTempo(taps,now){
  const ts=Array.isArray(taps)?taps.filter(Number.isFinite).slice(-7):[];
  if(!Number.isFinite(now))return {taps:ts,bpm:null};
  const delta=ts.length?now-ts.at(-1):Infinity;
  if(delta>=0&&delta<190)return {taps:ts,bpm:null};
  if(delta>3100||delta<0)return {taps:[now],bpm:null};
  ts.push(now);if(ts.length>7)ts.shift();
  const intervals=ts.slice(1).map((t,i)=>t-ts[i]).filter(t=>t>=190&&t<=3100).sort((a,b)=>a-b);
  if(!intervals.length)return {taps:ts,bpm:null};
  const mid=intervals.length>>1,median=intervals.length%2?intervals[mid]:(intervals[mid-1]+intervals[mid])/2;
  const good=intervals.filter(t=>Math.abs(t-median)<=median*.22),mean=good.reduce((a,b)=>a+b,0)/good.length;
  return {taps:ts,bpm:Math.max(20,Math.min(300,Math.round(60000/mean)))};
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
  const name=stem(title)+'.musicxml',data=new Blob([root.PracticaWrittenHarmony?.stripAutoPedal(xml)||xml],{type:MIME});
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
  <div id="scoreFilesHome"><p class="muted small">Crea tu propia partitura o abre un archivo para cambiar sus notas. Los archivos que guardes no reemplazan el original automáticamente. En iPhone y iPad puedes elegir Guardar en Archivos en el menú Compartir, si está disponible.</p><div class="add-score-methods"><button id="scoreFilesNew" class="add-score-method" type="button"><strong>Nueva partitura</strong><small>Elige los instrumentos y empieza desde cero.</small></button><button id="scoreFilesChoose" class="add-score-method" type="button"><strong>Importar para editar</strong><small>MusicXML, MuseScore o MIDI (notación reconstruida). No se añadirá al repertorio hasta guardar.</small></button><button id="scoreFilesLibrary" class="add-score-method" type="button"><strong>Editar del repertorio</strong><small>Elige una partitura guardada y entra directamente al editor.</small></button></div><input id="scoreFilesInput" type="file" accept=".xml,.musicxml,.mxl,.mscx,.mscz,.mid,.midi" hidden><p class="small muted">También puedes abrir una partitura guardada en el repertorio y tocar Editar partitura.</p></div>
  <form id="scoreFilesNewForm" hidden>
   <fieldset id="scoreFilesLayoutRow" class="score-formation"><legend>Formación</legend><div id="scoreFilesFormation"></div><button id="scoreFilesAddInstrument" type="button" class="button secondary score-add-instrument">＋ Añadir instrumento</button></fieldset>
   <label class="score-files-title">Título<input id="scoreFilesName" maxlength="90" required value="Partitura sin título"></label><label class="score-files-subtitle">Subtítulo<input id="scoreFilesSubtitle" maxlength="140" autocomplete="off" placeholder="Opcional"></label><label class="score-files-author">Autor<input id="scoreFilesAuthor" maxlength="100" autocomplete="off" placeholder="Opcional"></label><div id="scoreFilesLocation"></div>
   <div class="score-files-fields score-new-fields">
    <fieldset class="score-meter"><legend>Compás</legend><div class="score-meter-wheels"><div id="scoreFilesNumerator" class="score-wheel" role="spinbutton" tabindex="0" aria-label="Numerador del compás"></div><span class="score-meter-slash" aria-hidden="true">/</span><div id="scoreFilesDenominator" class="score-wheel" role="spinbutton" tabindex="0" aria-label="Denominador del compás"></div></div><select id="scoreFilesMeter" hidden aria-hidden="true" tabindex="-1"></select></fieldset>
    <fieldset class="score-key"><legend>Armadura</legend><div class="score-key-stepper"><button id="scoreFilesKeyMinus" type="button" class="button secondary" aria-label="Quitar sostenido o añadir bemol">−</button><output id="scoreFilesKeyCount" aria-live="polite">0</output><button id="scoreFilesKeyPlus" type="button" class="button secondary" aria-label="Quitar bemol o añadir sostenido">+</button></div><output id="scoreFilesKeyNames" class="score-key-names" aria-live="polite">Do mayor / La menor</output><small id="scoreFilesKeyContext" class="muted" hidden>Armadura en tono de concierto</small><select id="scoreFilesKey" hidden aria-hidden="true" tabindex="-1"></select></fieldset>
    <label class="score-tempo">Texto de tempo (opcional)<input id="scoreFilesTempoText" placeholder="Moderately" maxlength="100"><small>Sustituye la cifra impresa. El pulso se mantiene.</small></label>
  <div class="score-tempo"><label for="scoreFilesBpm">Tempo ♩ (BPM)</label><div class="score-tempo-row"><input id="scoreFilesBpm" type="number" min="20" max="300" step="1" required value="90"><button id="scoreFilesTap" class="button secondary" type="button" aria-label="Marcar tempo con pulsaciones">Tap</button></div><span id="scoreFilesTapHint" class="small muted" role="status">Pulsa al ritmo.</span></div>
    <label>Compases iniciales<input id="scoreFilesMeasures" type="number" min="1" max="200" value="4" required></label>
   </div>
   <details class="score-template"><summary>Usar maquetación de un MSCZ</summary><label>Plantilla de MuseScore 4<input type="file" id="scoreFilesTemplate" accept=".mscz"></label><p class="small muted" id="scoreFilesTemplateHint">Por defecto se aplica el estilo de Práctica. Si eliges otra plantilla, se copiarán los márgenes, el tamaño y los saltos de sistema y de página. La música y los títulos quedan fuera.</p></details>
   <p class="small muted">La partitura empieza vacía. El compás 0 es opcional: solo se conservará si escribes una anacrusa. Los huecos sin notas son silencios.</p><div class="score-files-actions"><button id="scoreFilesBack" type="button" class="button secondary">Atrás</button><button type="submit" class="button primary">Crear y editar</button></div></form><p id="scoreFilesStatus" role="status" aria-live="polite" class="small"></p>`;
  d.body.append(dialog);
  for(const meter of METERS)by('scoreFilesMeter').add(new Option(meter,meter));
  for(const [v,t] of keys())by('scoreFilesKey').add(new Option(t,v));
  for(let f=-7;f<=7;f++)by('scoreFilesKey').add(new Option(keyDescription(f).names,f+':unspecified'));
  const say=msg=>{by('scoreFilesStatus').textContent=msg||'';};
  let busy=false,fifths=0,taps=[],numerator=4,denominator=4,locationPicker=null;
  const meterField=by('scoreFilesMeter'),keyField=by('scoreFilesKey'),formation=by('scoreFilesFormation');
  const choices=[{id:'piano',name:'Piano'},{id:'piano-four',name:'Piano a cuatro manos · Primo y Secondo'},...((root.PracticaEditorWorkspace?.TRACK_INSTRUMENTS||bridge.instruments?.()||[]).filter(r=>r.id!=='piano'&&monoInfo[r.id]))];
  const layoutValue=id=>id==='piano'?'solo':id==='piano-four'?'four':id;
  const instrumentId=v=>v==='solo'?'piano':v==='four'?'piano-four':v;
  function formationValues(){return [...formation.querySelectorAll('select')].map(e=>{const instrument=instrumentId(e.value);return {instrument,name:choices.find(r=>r.id===instrument)?.name||instrument};});}
  function updateFormation(){
   const rows=[...formation.children],count=formationValues().reduce((n,r)=>n+(r.instrument==='piano-four'?2:1),0);
   rows.forEach((row,i)=>{const select=row.querySelector('select');select.id=i===0?'scoreFilesLayout':'';select.setAttribute('aria-label','Instrumento '+(i+1));const remove=row.querySelector('button');remove.setAttribute('aria-label','Quitar instrumento '+(i+1));remove.hidden=rows.length===1;});
   by('scoreFilesAddInstrument').disabled=count>=15;by('scoreFilesKeyContext').hidden=rows.length<2;
  }
  function orderFormation(row){
   const rows=[...formation.children],key=r=>instrumentId(r.querySelector('select').value);
   const vocal=rows.some(r=>key(r)==='voice')&&rows.every(r=>['voice','piano','piano-four'].includes(key(r)));
   const band=rows.some(r=>/sax/.test(key(r)))&&!rows.some(r=>['violin','cello'].includes(key(r)));
   const order=[...(vocal?['voice']:[]),'piccolo','flute','recorder','oboe','clarinet','bassoon','soprano-sax','alto-sax','tenor-sax','baritone-sax',...(band?['trumpet','french-horn']:['french-horn','trumpet']),'trombone','euphonium','tuba','marimba','piano','piano-four','guitar','voice','violin','cello'];
   const rank=r=>{const id=key(r),i=order.indexOf(id);return i>=0?i:/sax/.test(id)?order.indexOf('alto-sax'):order.indexOf('marimba')-.5;};
   const next=rows.find(r=>rank(r)>rank(row));formation.insertBefore(row,next||null);
  }
  function addFormation(instrument){
   const row=d.createElement('div');row.className='score-formation-row';
   const select=d.createElement('select');for(const opt of choices)select.add(new Option(opt.name,layoutValue(opt.id)));
   select.value=layoutValue(instrument);if(!select.value)select.value='solo';select.onchange=()=>{orderFormation(row);updateFormation();};
   const remove=d.createElement('button');remove.type='button';remove.className='button secondary score-remove-instrument';remove.textContent='−';remove.onclick=()=>{row.remove();updateFormation();};
   const arrow=(up,text)=>{
    const b=d.createElement('button');b.type='button';b.textContent=text;b.className='button secondary score-sort';b.title=up?'Subir instrumento':'Bajar instrumento';b.setAttribute('aria-label',b.title);
    b.onclick=()=>{const peer=up?row.previousElementSibling:row.nextElementSibling;if(!peer)return;formation.insertBefore(up?row:peer,up?peer:row);updateFormation();b.focus();};return b;
   };
   row.append(select,remove,arrow(true,'↑'),arrow(false,'↓'));formation.append(row);orderFormation(row);updateFormation();return select;
  }
  by('scoreFilesAddInstrument').onclick=()=>{const used=new Set(formationValues().map(r=>r.instrument));addFormation(choices.find(r=>r.id!=='piano-four'&&!used.has(r.id))?.id||'piano').focus();};
  function syncMeter(){meterField.value=numerator+'/'+denominator;}
  function wheel(id,values,initial,onValue){
   const el=by(id);for(const value of values){const row=d.createElement('div');row.className='score-wheel-row';row.textContent=String(value);row.setAttribute('aria-hidden','true');el.append(row);}
   let current=initial,frame=0;const rowHeight=()=>el.firstElementChild?.getBoundingClientRect().height||36;
   const show=(value,notify=true)=>{current=value;el.setAttribute('aria-valuenow',String(value));el.setAttribute('aria-valuemin',String(values[0]));el.setAttribute('aria-valuemax',String(values.at(-1)));el.setAttribute('aria-valuetext',String(value));[...el.children].forEach((row,i)=>row.classList.toggle('selected',values[i]===value));if(notify)onValue(value);};
   const set=(value,notify=true)=>{if(!values.includes(value))return;show(value,notify);el.scrollTop=values.indexOf(value)*rowHeight();};
   el.addEventListener('scroll',()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{const index=Math.max(0,Math.min(values.length-1,Math.round(el.scrollTop/rowHeight())));if(values[index]!==current)show(values[index]);});},{passive:true});
   el.addEventListener('keydown',e=>{let i=values.indexOf(current);if(e.key==='ArrowDown'||e.key==='ArrowRight')i++;else if(e.key==='ArrowUp'||e.key==='ArrowLeft')i--;else if(e.key==='Home')i=0;else if(e.key==='End')i=values.length-1;else return;e.preventDefault();set(values[Math.max(0,Math.min(values.length-1,i))]);});
   el.addEventListener('click',e=>{const i=[...el.children].indexOf(e.target.closest('.score-wheel-row'));if(i>=0)set(values[i]);});show(initial,false);return set;
  }
  const setNum=wheel('scoreFilesNumerator',METER_NUMERATORS,4,v=>{numerator=v;syncMeter()}),setDen=wheel('scoreFilesDenominator',METER_DENOMINATORS,4,v=>{denominator=v;syncMeter()});
  meterField.addEventListener('change',()=>{const [n,d]=meterField.value.split('/').map(Number);setNum(n);setDen(d);});
  function setKey(n,write=true){fifths=Math.max(-7,Math.min(7,Number(n)||0));const data=keyDescription(fifths);by('scoreFilesKeyCount').textContent=data.count;by('scoreFilesKeyNames').textContent=data.names;by('scoreFilesKeyMinus').disabled=fifths===-7;by('scoreFilesKeyPlus').disabled=fifths===7;if(write)keyField.value=fifths+':unspecified';}
  by('scoreFilesKeyMinus').onclick=()=>setKey(fifths-1);by('scoreFilesKeyPlus').onclick=()=>setKey(fifths+1);keyField.addEventListener('change',()=>setKey(Number(keyField.value.split(':')[0]),false));
  by('scoreFilesTap').onclick=()=>{const result=tapTempo(taps,root.performance.now());taps=result.taps;if(result.bpm!==null){by('scoreFilesBpm').value=String(result.bpm);by('scoreFilesTapHint').textContent=result.bpm+' BPM · sigue pulsando';}else by('scoreFilesTapHint').textContent='Pulsa otra vez al ritmo.';};
  by('scoreFilesBpm').addEventListener('input',()=>{taps=[];by('scoreFilesTapHint').textContent='Pulsa al ritmo.';});
  function screen(newDraft){dialog.classList.toggle('score-new-open',!!newDraft);by('scoreFilesTitle').textContent=newDraft?'Nueva partitura':'Editor de partituras';by('scoreFilesHome').hidden=!!newDraft;by('scoreFilesNewForm').hidden=!newDraft;say('');if(newDraft){const context=root.PracticaFingeringBridge?.generalContext?.()||{},instrument=context.instrument||bridge.selectedInstrument?.()||'piano';formation.replaceChildren();addFormation(choices.some(r=>r.id===instrument)?instrument:'piano');const host=by('scoreFilesLocation'),library=root.PracticaLibraryFolders;host.replaceChildren();locationPicker=library?.locationFields?library.locationFields(host,{folder:library.current()}):null;setNum(4);setDen(4);setKey(0);taps=[];by('scoreFilesTapHint').textContent='Pulsa al ritmo.';dialog.scrollTop=0;if(root.matchMedia?.('(pointer:fine)').matches)by('scoreFilesLayout').focus({preventScroll:true});}}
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
  launch.onclick=()=>{
   screen(false);dialog.showModal();checkRecovery();
   // An explicit editor request can overlap asset loading with draft selection.
   root.PracticaEditorReady?.().catch(()=>{});
  };
  by('scoreFilesNew').onclick=()=>screen(true);by('scoreFilesBack').onclick=()=>screen(false);
  by('scoreFilesLibrary').onclick=()=>{if(busy)return;if(!bridge.openEditorRepertoire){say('No se pudo abrir el repertorio del editor. Recarga Práctica.');return;}dialog.close();bridge.openEditorRepertoire()};
  function close(){if(!busy&&dialog.open)dialog.close();}
  by('scoreFilesClose').onclick=close;dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
  async function openEditor(xml,initialTitle,draft=null,recoveryRecord=null,organizationDraft=null){
   const context=recoveryRecord?.context||{draftSource:draft?.draftSource||null,reconstructed:!!draft?.reconstructed};const editorSession=context.editorSession||(context.editorSession={});if(organizationDraft)editorSession.organizationDraft=organizationDraft;
   if(!root.PracticaEditorWorkspace?.open)throw Error('El editor actual no está disponible. Recarga Práctica.');
   // A normal score always goes directly to the modern workspace. Unsupported
   // notation is opened in its protected visual view, never the old editor.
   await root.PracticaEditorWorkspace.open({xml,initialTitle,originalMscz:draft?.originalMscz,preferBars:true,initialDirty:!!recoveryRecord,initialMeasure:recoveryRecord?.measure||0,initialTrackId:recoveryRecord?.track,initialStaff:recoveryRecord?.staff||1,recoveryRecord,recoveryContext:context,saveLabel:'Guardar en repertorio',keepOpenAfterSave:true,onSave:async value=>draft&&!value.saveAs?bridge.saveImportedDraft(value.xml,value.title,draft.draftSource,editorSession,value.nativeCopy):bridge.saveEdited(value.xml,value.title,value.saveAs?{}:editorSession,value.nativeCopy),onClose:reason=>{if(reason!=='saved'&&!dialog.open){screen(false);dialog.showModal();checkRecovery()}},onSaveFile:({xml,title})=>saveAs(xml,{title}),onExportNative:({xml})=>bridge.exportDraft(xml,'mscz'),onExportHtml:async({xml,title})=>{const blob=await bridge.exportDraft(xml,'html');const a=d.createElement('a'),u=URL.createObjectURL(blob);a.href=u;a.download=stem(title)+'.html';d.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),12000)}});
   dialog.close();
   if(draft?.reconstructed){
    const editor=d.querySelector('.pse-dialog[open] .pse-body');
    if(editor){const note=d.createElement('p');note.className='pse-message';note.setAttribute('role','status');note.textContent='MIDI reconstruido: las figuras, voces y compases pueden diferir de la escritura original. Revísalos antes de incorporar la partitura.';editor.prepend(note);}
   }
  }
  let pagePlan=null;
  const fileTemplate=by('scoreFilesTemplate'),hint=by('scoreFilesTemplateHint');
  if(fileTemplate)fileTemplate.onchange=async()=>{
   const file=fileTemplate.files[0];pagePlan=null;if(!file)return;
   const submit=by('scoreFilesNewForm').querySelector('[type=submit]');submit.disabled=true;
   try{const plan=await root.PracticaEngraving.template(file);if(file!==fileTemplate.files[0])return;
    pagePlan=plan;by('scoreFilesMeasures').value=Math.min(200,plan.measures);
    hint.textContent='Plantilla lista · '+plan.measures+' compases · '+plan.breaks.length+' saltos';
   }catch(e){hint.textContent=e.message;fileTemplate.value='';}finally{submit.disabled=false;}
  };
  by('scoreFilesNewForm').onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;const submit=by('scoreFilesNewForm').querySelector('[type=submit]');submit.disabled=true;try{const title=by('scoreFilesName').value,author=by('scoreFilesAuthor').value,subtitle=by('scoreFilesSubtitle').value,organizationDraft=locationPicker?.read()||null;await openEditor(root.PracticaEngraving.fromTemplate(blankEnsemble({formation:formationValues(),title,author,subtitle,meter:meterField.value,key:keyField.value,bpm:by('scoreFilesBpm').value,tempoText:by('scoreFilesTempoText').value,measures:by('scoreFilesMeasures').value,pickup:true}),pagePlan),title,null,null,organizationDraft);pagePlan=null;if(fileTemplate){fileTemplate.value='';hint.textContent='Elige un MSCZ para copiar solo la maquetación.';}by('scoreFilesAuthor').value='';by('scoreFilesSubtitle').value='';by('scoreFilesTempoText').value='';}catch(e){say(e?.message||'No se pudo crear la partitura.');}finally{busy=false;submit.disabled=false;}};
  by('scoreFilesChoose').onclick=()=>{if(busy)return;const input=by('scoreFilesInput');if(applePicker(root.navigator))input.removeAttribute('accept');input.click();};
  by('scoreFilesInput').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(!file||busy)return;busy=true;by('scoreFilesChoose').disabled=true;say('Abriendo archivo…');try{const draft=await bridge.openEditable(file);await openEditor(draft.xml,draft.initialTitle,draft);}catch(e){say(e?.message||'No se pudo abrir la partitura.');}finally{busy=false;by('scoreFilesChoose').disabled=false;}};
 }
 function openImport(){const d=root.document,dialog=d?.getElementById('scoreFilesDialog');if(!dialog)return false;const trigger=d.getElementById('scoreFilesOpen');if(!dialog.open){if(trigger)trigger.click();else dialog.showModal();}d.getElementById('scoreFilesChoose')?.click();return true;}
 const api=Object.freeze({openImport,blankPiano,blankFourHands,blankMono,blankEnsemble,keyDescription,tapTempo,saveAs,keys,stem,titleFromFile,applePicker,hasOptionalPickup,finalizePickup});
 if(typeof module==='object'&&module.exports)module.exports=api;else{root.PracticaScoreFiles=api;const startWhenReady=()=>Promise.resolve(root.PracticaAppReady).then(setup);if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',startWhenReady,{once:true});else startWhenReady();}
})(globalThis);
