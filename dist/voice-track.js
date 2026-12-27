/* Shared Voice for ensemble scores. Work exclusively from supplied source
   events and leave the accompaniment as written in the input MusicXML. */
(function(root,factory){const v=factory(root);if(typeof module==='object'&&module.exports)module.exports=v;else root.PracticaVoiceTrack=v})(typeof globalThis==='object'?globalThis:this,function(root){
'use strict';
const EPS=1e-5, kids=(n,k)=>Array.from(n?.children||[]).filter(x=>!k||x.localName===k),child=(n,k)=>kids(n,k)[0],txt=(n,k)=>child(n,k)?.textContent?.trim()||'',named=n=>String(n||'').trim().toLowerCase()==='voice';
function originals(p){return (p?.tracks||[]).map((t,index)=>({t,index})).filter(({t})=>!t.compositeTrack&&!t.pianoHand&&!t.reduction&&!t.playbackOnly&&t.notes?.length);}
function requiresVoice(p){
 // Four-hand piano is a single instrument, not an orchestral arrangement.
 if(!p||p.midiFormat===2)return false;
 const rows=originals(p),parts=new Set(rows.map(({t})=>t.xmlPart|| (Number.isInteger(t.midiTrack)?'midi:'+t.midiTrack+':'+t.midiChannel:null)).filter(Boolean));
 if(!p.playbackOnlyTracks?.length&&p.pianoSourceGroups?.length>1&&rows.every(({t})=>p.pianoSourceGroups.some(g=>g.xmlPart===t.xmlPart)))return false;
 if(parts.size>1||rows.length>0&&!!p.playbackOnlyTracks?.length)return true;
 if(parts.size===1||p.id==='chords'||p.bookInternalKind==='grand-staff')return false;
 // Older multi-part catalogues can lack stable xmlPart/midiTrack IDs.
 // Distinct declared instruments are evidence; don't guess that standard
 // two-staff piano or an unidentified collection of voices is an ensemble.
 const types=new Set(rows.map(({t})=>t.soundInstrument||t.instrumentTag).filter(Boolean));
 return types.size>1;
}
function monophonic(notes){
 let end=-Infinity;
 for(const n of [...notes].sort((a,b)=>a.beat-b.beat||a.midi-b.midi)){
  if(!Number.isFinite(n.beat)||!Number.isFinite(n.duration)||n.duration<=0||!Number.isInteger(n.midi)||n.beat<end-EPS)return false;
  end=n.beat+n.duration;
 }
 return notes.length>0;
}
function voiceIndex(p){
 const layout=(p?.layoutInfo||[]).filter(l=>named(l.name));
 if(layout.length>1)return -1;
 const rows=originals(p).filter(({t})=>layout.length?String(t.xmlPart)===String(layout[0].xmlPart):named(t.name));
 if(rows.length!==1||!monophonic(rows[0].t.notes)||layout.length&&(layout[0].staves?.length>1||layout[0].voices>1||layout[0].chords))return -1;
 if(rows[0].t.transpose||rows[0].t.percussion)return -1;
 return rows[0].index;
}
function issue(p){return requiresVoice(p)&&voiceIndex(p)<0?'Esta partitura multiinstrumental necesita una única pista «Voice», melódica, sin acordes y en tono real.':'';}
function upper(notes){
 const out=[];for(const raw of [...notes].sort((a,b)=>a.beat-b.beat||b.midi-a.midi||b.duration-a.duration)){
  if(!Number.isInteger(raw.midi)||raw.midi<0||raw.midi>127||!(raw.duration>EPS))continue;
  const n={...raw};const last=out.at(-1);
  if(last&&Math.abs(n.beat-last.beat)<EPS)continue;
  if(last&&last.beat+last.duration>n.beat+EPS){if(last.midi>=n.midi)continue;last.duration=n.beat-last.beat;}
  out.push(n);
 }return out;
}
function retainOutside(notes,lo,hi){
 return notes.flatMap(n=>{const z=n.beat+n.duration;if(z<=lo+EPS||n.beat>=hi-EPS)return [{...n}];
  return [...(n.beat<lo-EPS?[{...n,duration:lo-n.beat}]:[]),...(z>hi+EPS?[{...n,beat:hi,duration:z-hi,lyrics:undefined}]:[])];
 });
}
function copyRange(notes,source,lo,hi,transpose=0){
 const section=source.flatMap(n=>{const a=Math.max(lo,n.beat),z=Math.min(hi,n.beat+n.duration);return z>a+EPS?[{...n,beat:a,duration:z-a,midi:n.midi+transpose,...(a>n.beat+EPS?{lyrics:undefined}:{})}]:[];});
 if(section.some(n=>n.midi<0||n.midi>127))throw Error('La pista contiene alturas fuera del registro MIDI al pasarla a tono real.');
 return [...retainOutside(notes,lo,hi),...upper(section)].sort((a,b)=>a.beat-b.beat||a.midi-b.midi);
}
function parseDoc(xml){
 if(typeof xml!=='string'||xml.length>12*1024*1024||/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('MusicXML no compatible con el editor de Voice.');
 const doc=new root.DOMParser().parseFromString(xml,'application/xml'),r=doc.documentElement;
 if(doc.querySelector('parsererror')||!['score-partwise','score-timewise'].includes(r.localName))throw Error('MusicXML no válido.');
 if(r.localName==='score-partwise')return doc;
 // Preserve all supplied material when converting timewise organization.
 const out=doc.implementation.createDocument(r.namespaceURI,'score-partwise',null),dest=out.documentElement;
 for(const a of Array.from(r.attributes))dest.setAttribute(a.name,a.value);
 for(const x of kids(r).filter(x=>x.localName!=='measure'))dest.append(out.importNode(x,true));
 for(const info of kids(child(dest,'part-list'),'score-part')){
  const p=out.createElementNS(dest.namespaceURI,'part'),id=info.getAttribute('id');p.setAttribute('id',id);dest.append(p);
  for(const bar of kids(r,'measure')){
   const src=kids(bar,'part').find(x=>x.getAttribute('id')===id);if(!src)throw Error('Falta una parte en un compás.');
   const m=out.createElementNS(dest.namespaceURI,'measure');for(const a of Array.from(bar.attributes))m.setAttribute(a.name,a.value);
   for(const e of kids(src))m.append(out.importNode(e,true));p.append(m);
  }
 }return out;
}
const xml=doc=>new root.XMLSerializer().serializeToString(doc);
function elem(doc,k,v){const n=doc.createElementNS(doc.documentElement.namespaceURI,k);if(v!==undefined)n.textContent=String(v);return n;}
function append(p,k,v){const n=elem(p.ownerDocument,k,v);p.append(n);return n;}
const gcd=(a,b)=>b?gcd(b,a%b):a;
function resolution(doc){
 let d=480;
 for(const a of doc.querySelectorAll('divisions')){const v=Number(a.textContent);if(!Number.isSafeInteger(v)||v<1)throw Error('Divisiones MusicXML inválidas.');d=d*v/gcd(d,v);if(d>1000000)throw Error('La resolución rítmica es demasiado compleja para crear Voice.');}
 return d;
}
function ticks(value,D){const n=Math.round(value*D);if(Math.abs(n-value*D)>1e-3)throw Error('La duración no se puede conservar exactamente.');return n;}
function boundaries(piece){
 const b=[...(piece?.notation?.measureStarts||[])],end=piece?.notation?.end;if(b.length&&Number.isFinite(end)&&Math.abs(b.at(-1)-end)<=EPS)b[b.length-1]=end;else b.push(end);
 if(b.length<2||b.some((v,i)=>!Number.isFinite(v)||i>0&&v<=b[i-1]+EPS))throw Error('No se pudieron leer todos los compases escritos.');
 return b;
}
const steps=['C','D','E','F','G','A','B'],naturals=[0,2,4,5,7,9,11],major=[6,2,5,1,4,0,3],minor=[3,0,4,1,5,2,6];
function pitch(midi,fifths){
 const choices=[];for(let i=0;i<7;i++)for(let alter=-1;alter<=1;alter++)if((midi-naturals[i]-alter)%12===0){
  const key=fifths>0?(minor.slice(0,fifths).includes(i)?1:0):fifths<0?(major.slice(0,-fifths).includes(i)?-1:0):0;
  choices.push({i,alter,octave:(midi-naturals[i]-alter)/12-1,cost:(alter===key?0:3)+Math.abs(alter)+(alter&&Math.sign(alter)!==Math.sign(fifths||1)?1:0)});
 }
 const best=choices.sort((a,b)=>a.cost-b.cost||a.i-b.i)[0];if(!best||best.octave<0||best.octave>9)throw Error('La altura no cabe en la notación de Voice.');return {step:steps[best.i],alter:best.alter,octave:best.octave};
}
const figs=[['whole',4],['half',2],['quarter',1],['eighth',.5],['16th',.25],['32nd',.125],['64th',.0625],['128th',.03125]];
function figure(duration,D){
 const value=duration/D;
 for(const [type,base] of figs)for(let dots=0;dots<=2;dots++)if(Math.abs(value-base*(2-1/2**dots))<EPS)return {type,dots};
 const [type,base]=figs.reduce((best,row)=>Math.abs(Math.log(row[1]/value))<Math.abs(Math.log(best[1]/value))?row:best);
 const normal=ticks(base,D),d=gcd(normal,duration);return {type,dots:0,actual:normal/d,normal:duration/d};
}
function writeNote(m,n,duration,D,key,tieIn,tieOut){
 const a=append(m,'note'),p=append(a,'pitch'),spelled=pitch(n.midi,key);
 append(p,'step',spelled.step);if(spelled.alter)append(p,'alter',spelled.alter);append(p,'octave',spelled.octave);append(a,'duration',duration);
 if(tieIn)append(a,'tie').setAttribute('type','stop');if(tieOut)append(a,'tie').setAttribute('type','start');append(a,'voice',1);
 const f=figure(duration,D);append(a,'type',f.type);for(let i=0;i<f.dots;i++)append(a,'dot');
 if(f.actual&&f.normal){const mod=append(a,'time-modification');append(mod,'actual-notes',f.actual);append(mod,'normal-notes',f.normal);}
 const arts=!tieIn?['staccato','staccatissimo','tenuto','accent','strongAccent'].filter(k=>n.expr?.[k]):[];
 if(tieIn||tieOut||arts.length){const not=append(a,'notations');if(tieIn)append(not,'tied').setAttribute('type','stop');if(tieOut)append(not,'tied').setAttribute('type','start');if(arts.length){const node=append(not,'articulations');for(const k of arts)append(node,k==='strongAccent'?'strong-accent':k);}}
 if(!tieIn)for(const l of n.lyrics||[]){const node=append(a,'lyric');node.setAttribute('number',String(l.verse||1));if(l.syllabic)append(node,'syllabic',l.syllabic);if(l.text)append(node,'text',l.text);if(l.extend)append(node,'extend').setAttribute('type',l.extend);if(l.endLine)append(node,'end-line');}
}
function silence(m,duration,D,full=false,forward=false){
 if(forward){append(append(m,'forward'),'duration',duration);return;}
 const n=append(m,'note'),rest=append(n,'rest');if(full)rest.setAttribute('measure','yes');append(n,'duration',duration);append(n,'voice',1);
 const f=full?{type:'whole',dots:0}:figure(duration,D);append(n,'type',f.type);for(let i=0;i<f.dots;i++)append(n,'dot');
 if(f.actual&&f.normal){const x=append(n,'time-modification');append(x,'actual-notes',f.actual);append(x,'normal-notes',f.normal);}
}
function generatedPart(doc,piece,notes,id){
 const edges=boundaries(piece),D=resolution(doc),r=doc.documentElement,template=kids(kids(r,'part')[0],'measure'),part=elem(doc,'part');part.setAttribute('id',id);
 const meters=piece.meters||[],active=(rows,beat)=>rows.filter(c=>c.beat<=beat+EPS).at(-1)?.value;
 let cursorNote=0;
 for(let i=0;i<edges.length-1;i++){
  const start=edges[i],end=edges[i+1],m=append(part,'measure'),meter=active(meters,start)||piece.meter||[4,4],span=ticks(end-start,D);
  m.setAttribute('number',template[i]?.getAttribute('number')||String(i+1));
  if(template[i]?.getAttribute('implicit')==='yes'||Math.abs(end-start-meter[0]*4/meter[1])>EPS)m.setAttribute('implicit','yes');
  const a=append(m,'attributes');append(a,'divisions',D);const key=append(a,'key');
  while(cursorNote<notes.length&&notes[cursorNote].beat+notes[cursorNote].duration<=start+EPS)cursorNote++;
  const keyValue=Number.isInteger(notes[cursorNote]?.keyFifths)?Math.max(-7,Math.min(7,notes[cursorNote].keyFifths)):0;
  append(key,'fifths',keyValue);const time=append(a,'time');append(time,'beats',meter[0]);append(time,'beat-type',meter[1]);const clef=append(a,'clef');append(clef,'sign','G');append(clef,'line',2);
  let cursor=0;
  for(let j=cursorNote;j<notes.length&&notes[j].beat<end-EPS;j++){
   const n=notes[j],nEnd=n.beat+n.duration,onset=Math.max(start,n.beat),stop=Math.min(end,nEnd);
   if(stop<=onset+EPS)continue;
   const at=ticks(onset-start,D),length=ticks(stop-onset,D);if(at<cursor)throw Error('Voice debe contener una única melodía sin notas superpuestas.');
   if(at>cursor)silence(m,at-cursor,D);
   writeNote(m,n,length,D,n.keyFifths??keyValue,n.beat<start-EPS,nEnd>end+EPS);cursor=at+length;
  }
  if(cursor<span)silence(m,span-cursor,D,cursor===0&&Math.abs(end-start-meter[0]*4/meter[1])<=EPS,!notes.length||cursor===0&&m.getAttribute('implicit')==='yes');
 }
 return part;
}
function info(doc,id){const el=elem(doc,'score-part');el.setAttribute('id',id);append(el,'part-name','Voice');const inst=append(el,'score-instrument');inst.setAttribute('id',id+'-I1');append(inst,'instrument-name','Voice');return el;}
function createDraft(xmlText,piece,notes=[]){
 const doc=parseDoc(xmlText),r=doc.documentElement,list=child(r,'part-list');if(!list)throw Error('No hay lista de instrumentos.');
 // If an invalid or ambiguous Voice already exists, preserve its original
 // notation as accompaniment and disambiguate its display name explicitly.
 for(const node of kids(list,'score-part').filter(n=>named(txt(n,'part-name'))))child(node,'part-name').textContent='Voice original';
 const ids=new Set(kids(list,'score-part').map(n=>n.getAttribute('id')));let id='PraticaVoice';for(let i=2;ids.has(id);i++)id='PraticaVoice'+i;
 const track=generatedPart(doc,piece,notes,id);list.append(info(doc,id));r.append(track);return {doc,id};
}
function project(model){
 const doc=parseDoc(xml(model.doc)),r=doc.documentElement,list=child(r,'part-list');
 for(const p of kids(r,'part'))if(p.getAttribute('id')!==model.id)p.remove();
 for(const x of kids(list))if(x.localName!=='score-part'||x.getAttribute('id')!==model.id)x.remove();
 return xml(doc);
}
function replaceVoice(model,part){
 const r=model.doc.documentElement,old=kids(r,'part').find(n=>n.getAttribute('id')===model.id);
 if(!old||part.getAttribute('id')!==model.id)throw Error('La edición no pertenece a la pista Voice.');
 r.replaceChild(model.doc.importNode(part,true),old);
}
function setTitle(model,title){
 const r=model.doc.documentElement,existing=child(child(r,'work'),'work-title')||child(r,'movement-title');
 if(existing)existing.textContent=title;else{const work=elem(model.doc,'work');append(work,'work-title',title);r.prepend(work);}
}
async function open(options={}){
 if(!root.PulsoImport||!root.PulsoPianoEditor)throw Error('El editor no está disponible.');
 const parse=async text=>root.PulsoImport.read(new File([text],'voice.musicxml',{type:'application/vnd.recordare.musicxml+xml'}));
 const piece=await parse(options.xml),edges=boundaries(piece),sourceRows=originals(piece),oldIndex=voiceIndex(piece);
 if(!requiresVoice(piece))throw Error('Este editor está destinado a partituras con varios instrumentos.');
 const main=oldIndex>=0?piece.tracks[oldIndex]:null;
 const model=main?.xmlPart?{doc:parseDoc(options.xml),id:main.xmlPart}:createDraft(options.xml,piece);
 // A projected valid Voice with other staves or unusual notation is kept
 // until the user expressly copies a new fragment; no source is overwritten.
 let notes=main?.notes.map(n=>({...n}))||[],dirty=!main,busy=false,activePart=false;
 const d=root.document,n=(tag,text='',cls='')=>{const e=d.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e},button=(text,action,cls='')=>{const b=n('button',text,'pse-button '+cls);b.type='button';b.onclick=action;return b;},label=(text,c)=>{const l=n('label',text,'pse-field');l.append(c);return l;};
 const dlg=n('dialog','','pse-dialog pse-record-dialog pse-four-hands'),panel=n('div','','pse-record-panel'),heading=n('h2','Editor multiinstrumental · Voice'),message=n('p','','pse-message'),title=n('input'),source=n('select'),first=n('select'),last=n('select'),count=n('p','','pse-copy'),actions=n('div','','pse-record-actions');
 dlg.setAttribute('aria-label','Editor multiinstrumental');message.setAttribute('role','status');title.maxLength=90;title.value=options.initialTitle||piece.title||'Partitura';title.oninput=()=>{dirty=true;};
 const sources=sourceRows.filter(({index})=>index!==oldIndex);
 for(const {t,index} of sources){const o=n('option',t.name);o.value=String(index);source.append(o);}
 for(let i=0;i<edges.length-1;i++){for(const s of [first,last]){const o=n('option','Compás '+(i+1));o.value=String(i);s.append(o);}}last.value=String(edges.length-2);
 const status=text=>{message.textContent=text;},update=()=>{count.textContent=notes.length+' notas en Voice · '+(edges.length-1)+' compases';save.disabled=busy||!notes.length;exportBtn.disabled=busy||!notes.length;edit.disabled=busy||!root.PulsoPianoEditor;};
 const chosen=()=>piece.tracks[Number(source.value)];
 const transpose=t=>options.transpose?options.transpose(piece,t):Number.isInteger(t.transpose)?t.transpose:0;
 const copy=(whole=false)=>{if(busy)return;try{
  const tr=chosen();if(!tr?.notes?.length)throw Error('Elige una pista con notas.');
  const from=whole?0:Number(first.value),to=whole?edges.length-2:Number(last.value);if(from>to)throw Error('El primer compás debe ser anterior al último.');
  if(notes.length&&!root.confirm(whole?'¿Sustituir el contenido de Voice por esta pista? El acompañamiento no se modifica.':'¿Sustituir únicamente estos compases de Voice?'))return;
  const shift=transpose(tr),input=tr.notes.map(x=>({...x,keyFifths:options.keyShift?options.keyShift(x.keyFifths,shift):x.keyFifths}));
  const next=copyRange(notes,input,edges[from],edges[to+1],shift);
  const part=generatedPart(model.doc,piece,next,model.id);replaceVoice(model,part);notes=next;dirty=true;update();status(whole?'Pista copiada a Voice.':'Compases copiados a Voice. Se conservó su posición temporal.');
 }catch(e){status(e.message||'No se pudo copiar.');}};
 const edit=button('Editar notas de Voice',()=>{if(busy||activePart)return;try{
  const draft=project(model);
  const checked=root.PulsoPianoEditor.parse(draft,{mono:true});
  activePart=true;dlg.close('edit');
  root.PulsoPianoEditor.open({xml:draft,mono:true,partDraft:true,partLabel:'Voice',commonMeterTempo:true,fixedMeasureCount:true,saveLabel:'Guardar Voice y volver',initialTitle:title.value,onSave:async value=>{
   const edited=root.PulsoPianoEditor.parse(value.xml,{mono:true});if(edited.measures.length!==checked.measures.length||edited.measures.some((m,i)=>Math.abs(m.total/m.div-checked.measures[i].total/checked.measures[i].div)>EPS))throw Error('Voice debe conservar la misma duración y estructura de compases que el acompañamiento.');
   const test=await parse(value.xml),i=voiceIndex(test);if(i<0)throw Error('Voice debe tener notas afinadas y no puede contener acordes.');
   replaceVoice(model,edited.part);notes=test.tracks[i].notes.map(x=>({...x}));dirty=true;status('Cambios guardados en el borrador de Voice.');
  },onClose:()=>{activePart=false;update();dlg.showModal();}});
 }catch(e){activePart=false;status(e.message||'No se puede editar.');if(!dlg.open)dlg.showModal();}},'pse-primary');
 function close(){if(busy||activePart)return;if(dirty&&!root.confirm('¿Descartar los cambios de Voice? No se añadirá ninguna partitura.'))return;dlg.close('cancel');dlg.remove();options.onClose?.('cancel');}
 function complete(){const t=title.value.trim();if(!t)throw Error('Escribe un título.');if(!notes.length)throw Error('Añade las notas de Voice antes de guardar.');setTitle(model,t);return {xml:xml(model.doc),title:t,piano:true,ensemble:true,voiceTrack:true};}
 async function saveAll(saveRepertoire){if(busy)return;try{busy=true;update();const value=complete(),checked=await parse(value.xml);if(issue(checked))throw Error(issue(checked));if(saveRepertoire){if(!options.onSave)throw Error('No se puede guardar en el repertorio.');await options.onSave(value);dirty=false;dlg.close('saved');dlg.remove();options.onClose?.('saved');}
 else {const result=options.onSaveFile?await options.onSaveFile(value):await root.PracticaScoreFiles.saveAs(value.xml,{title:value.title});if(result?.message)status(result.message);if(['saved','downloaded','shared'].includes(result?.status))dirty=false;}
 }catch(e){status(e.message||'No se pudo guardar.');}finally{busy=false;update();}}
 const save=button(options.saveLabel||'Guardar en repertorio',()=>saveAll(true),'pse-primary'),exportBtn=button('Guardar o compartir MusicXML completo…',()=>saveAll(false));
 const fields=n('div','','pse-fields');fields.append(label('Pista de origen',source),label('Desde',first),label('Hasta',last));
 panel.append(heading,n('p','Voice es la única melodía competitiva de Arcade. Elige una pista completa o copia sus compases en su posición original. Si hay acordes se copia la voz superior. Las demás pistas se conservan; Voice se escribe en tono real.','pse-copy'),label('Título',title),fields,button('Copiar pista completa a Voice',()=>copy(true)),button('Copiar compases a Voice',()=>copy(false)),count,edit,message);
 if(options.reconstructed)panel.append(n('p','MIDI reconstruido: la notación del acompañamiento puede diferir en figuras, voces o compases del MIDI de partida. Comprueba el resultado antes de incorporarlo; el archivo original no se modifica.','pse-copy'));
 if(oldIndex<0&&piece.layoutInfo?.some(l=>named(l.name)))panel.append(n('p','La Voice anterior no era válida o había varias. Se conservan como «Voice original» y se crea una nueva Voice independiente.','pse-copy'));
 actions.append(save,exportBtn,button('Cerrar',close));panel.append(actions);dlg.append(panel);d.body.append(dlg);dlg.addEventListener('cancel',e=>{e.preventDefault();close();});update();dlg.showModal();return {element:dlg,close};
}
function candidate(xmlText){
 try{const d=parseDoc(xmlText),r=d.documentElement,infos=kids(child(r,'part-list'),'score-part'),active=kids(r,'part').filter(p=>Array.from(p.querySelectorAll('note')).some(n=>!child(n,'rest')));
  if(active.length<2)return false;
  if(active.length===2&&infos.filter(i=>active.some(p=>p.getAttribute('id')===i.getAttribute('id'))).every(i=>/piano/i.test(txt(i,'part-name')))&&active.every(p=>p.querySelector('staves')?.textContent==='2'))return false;
  return true;
 }catch{return false;}
}
return {requiresVoice,voiceIndex,issue,originals,monophonic,copyRange,candidate,open,parseDoc,createDraft,project,replaceVoice,generatedPart,boundaries};
});
