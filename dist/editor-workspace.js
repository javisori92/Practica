/* One document workspace; edit existing source parts or the independent Arcade melody. */
(function(root){
'use strict';
const doc=()=>root.document,parse=xml=>root.PracticaVoiceTrack.parseDoc(xml),serialize=d=>new root.XMLSerializer().serializeToString(d),kids=(x,k)=>Array.from(x?.children||[]).filter(n=>!k||n.localName===k),child=(x,k)=>kids(x,k)[0];
const txt=(x,k)=>child(x,k)?.textContent?.trim()||'';
function partsOf(xml){
 const d=parse(xml),r=d.documentElement,infos=kids(child(r,'part-list'),'score-part');
 return kids(r,'part').map((p,i)=>{const id=p.getAttribute('id'),info=infos.find(x=>x.getAttribute('id')===id);return {id,name:txt(info,'part-name')||'Pista '+(i+1),count:kids(p,'measure').length,notes:[...p.querySelectorAll('note')].filter(n=>!child(n,'rest')&&!child(n,'grace')).length}});
}
function hasParts(xml){try{return partsOf(xml).length>1;}catch{return false;}}
function project(xml,id){return root.PracticaVoiceTrack.project({doc:parse(xml),id});}
function partMeter(xml){const d=parse(xml),p=kids(d.documentElement,'part')[0];if(!p)throw Error('No hay parte editable.');let meter=[4,4],div=1;const bars=kids(p,'measure');return bars.map((m,i)=>{let pos=0,extent=0,last=0;
 for(const n of kids(m)){if(n.localName==='attributes'){if(txt(n,'divisions'))div=Number(txt(n,'divisions'));const t=child(n,'time');if(t)meter=[Number(txt(t,'beats')),Number(txt(t,'beat-type'))];}
 else if(n.localName==='note'&&!child(n,'grace')){const dur=Number(txt(n,'duration'))/div;if(!child(n,'chord')){last=pos;pos+=dur;}extent=Math.max(extent,child(n,'chord')?last+dur:pos);}
 else if(['backup','forward'].includes(n.localName)){pos+=(n.localName==='backup'?-1:1)*Number(txt(n,'duration'))/div;extent=Math.max(extent,pos);}}
 return [m.getAttribute('number')||'',meter.join('/'),m.getAttribute('implicit')==='yes'||m.getAttribute('data-pulso-partial')==='yes'||((i===0||i===bars.length-1)&&extent>0&&extent<meter[0]*4/meter[1]-1e-5),extent];});}
/* A new empty instrumental part is aligned to the written, not repeated,
   measure timeline. Never inject dummy pitches just to open an empty draft. */
const TRACK_INSTRUMENTS=Object.freeze([
 ['piano','Piano','Piano','Teclado y cuerda',1,'G2',2,0,0,0],
 ['voice','Voz','Voice','Canto y solfeo',54,'G2',1,0,0,0],
 ['guitar','Guitarra','Guitar','Teclado y cuerda',25,'G2',1,0,0,-1],
 ['violin','Violín','Violin','Teclado y cuerda',41,'G2',1,0,0,0],
 ['cello','Violonchelo','Cello','Teclado y cuerda',43,'F4',1,0,0,0],
 ['flute','Flauta travesera','Flute','Viento madera',74,'G2',1,0,0,0],
 ['recorder','Flauta dulce','Recorder','Viento madera',75,'G2',1,0,0,0],
 ['ocarina','Ocarina alto en Do','Ocarina','Viento madera',80,'G2',1,0,0,1],
 ['clarinet','Clarinete en Si♭','Clarinet','Viento madera',72,'G2',1,-1,-2,0],
 ['alto-sax','Saxofón alto en Mi♭','Alto Saxophone','Viento madera',66,'G2',1,-5,-9,0],
 ['tenor-sax','Saxofón tenor en Si♭','Tenor Saxophone','Viento madera',67,'G2',1,-1,-2,-1],
 ['oboe','Oboe','Oboe','Viento madera',69,'G2',1,0,0,0],
 ['bassoon','Fagot','Bassoon','Viento madera',71,'F4',1,0,0,0],
 ['piccolo','Flautín','Piccolo','Viento madera',73,'G2',1,0,0,1],
 ['trumpet','Trompeta en Si♭','Trumpet','Viento metal',57,'G2',1,-1,-2,0],
 ['trombone','Trombón','Trombone','Viento metal',58,'F4',1,0,0,0],
 ['french-horn','Trompa en Fa','French Horn','Viento metal',61,'G2',1,-4,-7,0],
 ['tuba','Tuba','Tuba','Viento metal',59,'F4',1,0,0,0],
 ['xylophone','Xilófono','Xylophone','Percusión afinada',14,'G2',1,0,0,1],
 ['marimba','Marimba','Marimba','Percusión afinada',13,'G2',1,0,0,0]
].map(([id,name,english,group,program,clef,staves,diatonic,chromatic,octave])=>Object.freeze({id,name,english,group,program,clef,staves,diatonic,chromatic,octave})));
const addNode=(p,name,value)=>{const a=p.ownerDocument.createElementNS(p.namespaceURI,name);if(value!==undefined)a.textContent=String(value);p.append(a);return a;};
const closeTime=(a,b)=>Math.abs(a-b)<1e-5;
function draftMeasurePlan(xml){
 const d=parse(xml),parts=kids(d.documentElement,'part');if(!parts.length)throw Error('No hay compases para la nueva pista.');
 const bars=kids(parts[0],'measure'),ref=partMeter(project(serialize(d),parts[0].getAttribute('id')));
 if(!bars.length||bars.length>512)throw Error('La edición admite de 1 a 512 compases.');
 // Require equivalent written measure boundaries throughout the document.
 // A malformed/incomplete part is not lengthened or silently shifted.
 for(const p of parts.slice(1)){const other=partMeter(project(serialize(d),p.getAttribute('id')));if(other.length!==ref.length||other.some((v,i)=>v[1]!==ref[i][1]||v[2]!==ref[i][2]||!closeTime(v[3],ref[i][3])))throw Error('Los compases de las pistas no están sincronizados. Revisa la música original antes de añadir otro instrumento.');}
 let start=0,sourceFifths=0,sourceMode='',sourceChromatic=0,sourceDiatonic=0,resolution=1680,sourceDiv=1;
 const gcd=(a,b)=>b?gcd(b,a%b):a;
 for(const v of d.getElementsByTagNameNS('*','divisions')){const n=Number(v.textContent);if(!Number.isSafeInteger(n)||n<1)throw Error('Resolución rítmica desconocida.');resolution=resolution/gcd(resolution,n)*n;if(resolution>1e7)throw Error('Las divisiones de esta obra son demasiado complejas para una pista nueva.');}
 const rows=bars.map((m,i)=>{
  const attrs=kids(m,'attributes');
  for(const a of attrs){const di=child(a,'divisions');if(di)sourceDiv=Number(di.textContent);
   const k=child(a,'key');if(k&&child(k,'fifths')){const f=Number(txt(k,'fifths'));if(Number.isInteger(f)&&Math.abs(f)<=7){sourceFifths=f;sourceMode=txt(k,'mode');}}
   const t=child(a,'transpose');if(t){sourceChromatic=Number(txt(t,'chromatic'))||0;const dt=child(t,'diatonic');sourceDiatonic=dt?Number(dt.textContent):Math.sign(sourceChromatic)*[0,1,1,2,2,3,3,4,5,5,6,6][Math.abs(sourceChromatic)%12];}
  }
  const [number,meter,partial,extent]=ref[i],beats=meter.split('/').map(Number),expected=beats[0]*4/beats[1],length=extent||expected;
  if(!closeTime(length*sourceDiv,Math.round(length*sourceDiv))||!Number.isFinite(expected)||expected<=0||!Number.isFinite(length)||length<=0||length>expected+1e-5||!partial&&!closeTime(length,expected))throw Error('La duración de un compás no permite añadir una pista de forma segura.');
  const at=start;start+=length;
  return {number:number||String(i+1),beats,partial,length,at,sourceFifths,sourceMode,sourceChromatic,sourceDiatonic};
 });
 return {d,parts,rows,end:start,resolution};
}
function draftTempi(xml,plan,visit=null){
 plan=plan||draftMeasurePlan(xml);const {d,rows}=plan,marks=[],units={whole:4,half:2,quarter:1,eighth:.5,'16th':.25,'32nd':.125,'64th':.0625};
 for(const p of kids(d.documentElement,'part')){let div=1;for(const [i,m] of kids(p,'measure').entries()){
  let here=0,last=0;
  for(const n of kids(m)){
   if(n.localName==='attributes'&&child(n,'divisions'))div=Number(txt(n,'divisions'));
   else if(n.localName==='note'&&!child(n,'grace')){if(!child(n,'chord')){last=here;here+=Number(txt(n,'duration'))/div;}}
   else if(['forward','backup'].includes(n.localName))here+=(n.localName==='forward'?1:-1)*Number(txt(n,'duration'))/div;
   else if(['direction','sound'].includes(n.localName)){
    const sound=n.localName==='sound'?n:child(n,'sound'),tempo=Number(sound?.getAttribute('tempo')),metro=kids(n,'direction-type').flatMap(x=>kids(x,'metronome'))[0],written=metro?Number(txt(metro,'per-minute'))*units[txt(metro,'beat-unit')]*(2-2**(-kids(metro,'beat-unit-dot').length)):0;
    const value=Number.isFinite(written)&&written>0?written:tempo,beat=rows[i].at+here+(Number(txt(n,'offset'))||0)/div;
    if(visit){
     if(Number.isFinite(value)&&value>0&&beat>=0&&beat<plan.end){
      const explicit=Number.isFinite(written)&&written>0;
      visit({node:n,tempoText:n.querySelector("direction-type > words")?.textContent||"",index:i,beat,bpm:value,explicit,rate:explicit?Number(txt(metro,'per-minute')):value,unit:explicit?txt(metro,'beat-unit'):'quarter',dots:explicit?kids(metro,'beat-unit-dot').length:0});
     }
    }else if(Number.isFinite(value)&&value>0&&beat>=0&&beat<plan.end&&!marks.some(t=>closeTime(t.beat,beat)&&closeTime(t.value,value)))marks.push({beat,value});
   }
  }
 }}
 return marks.sort((a,b)=>a.beat-b.beat);
}
async function readDraft(xml){
 try{return await root.PulsoImport.read(new File([xml],'editor.musicxml'));}
 catch(e){
  const plan=draftMeasurePlan(xml),r=plan.d.documentElement;
  // Only fully silent documents are legitimate empty drafts. Other parser
  // errors (unsupported notes, microtones, malformed input) stay visible.
  if(Array.from(r.getElementsByTagNameNS('*','note')).some(n=>!child(n,'rest')))throw e;
  const tempi=draftTempi(xml,plan);
  return {title:txt(child(r,'work'),'work-title')||txt(r,'movement-title')||'Partitura',tracks:[],layoutInfo:[],bpm:tempi.findLast(t=>closeTime(t.beat,0))?.value||120,meter:plan.rows[0].beats,tempi,meters:plan.rows.map(r=>({beat:r.at,value:r.beats})),notation:{measureStarts:plan.rows.map(r=>r.at),end:plan.end,beats:[]},warnings:[],emptyDraft:true};
 }
}
// Stable part IDs keep the mix, guide, selected staff and MIDI channels intact.
function placeInstrument(doc,id,step=null){
 const root=doc.documentElement,list=child(root,'part-list'),items=kids(list,'score-part');
 const index=items.findIndex(x=>x.getAttribute('id')===id);if(index<0)return;
 const item=items[index],other=items.filter(x=>x!==item);
 const info=x=>{
  const channel=Number(x.querySelector('midi-channel')?.textContent),p=Number(x.querySelector('midi-program')?.textContent);
  const label=((x.querySelector('instrument-name')?.textContent||'')+' '+(child(x,'part-name')?.textContent||'')).toLowerCase();
  const voice=/vocal|cantante|voz|soprano|bar[ií]tono|tenor|contralto|choir|cor[oa]|voice/.test(label)&&!/sax|tromb|flaut|clarin/.test(label)||[53,54,55].includes(p);
  return {p,label,voice,drum:channel===10||/bater[ií]a|percu|drum/.test(label),strings:p>=41&&p<=49&&p!==47&&p!==48};
 };
 const profiles=items.map(info),vocal=profiles.some(x=>x.voice)&&profiles.every(x=>x.voice||x.p<=8||x.p>=17&&x.p<=24);
 const band=!profiles.some(x=>x.strings)&&profiles.some(x=>x.p>=65&&x.p<=68);
 const rank=x=>{
  const {p,label,voice,drum}=info(x);
  if(drum)return 330;
  if(voice)return (vocal?0:450)+(/soprano/.test(label)?0:/alto/.test(label)?1:/tenor/.test(label)?2:3);
  if(band&&p===73)return 5;
  const winds=[73,74,75,76,77,78,79,80,69,70,72,71,65,66,67,68],brass=band?[57,60,61,58,59]:[61,57,60,58,59];
  if(winds.includes(p))return 100+winds.indexOf(p);
  if(brass.includes(p))return 200+brass.indexOf(p);
  if(p===48)return 300;
  if(p>=9&&p<=16)return 320;
  if(p===47)return 350;
  if(p>=1&&p<=24)return 360+p;
  if(p>=25&&p<=40)return 400+p;
  if(p>=41&&p<=52)return 500+p;
  return 490;
 };
 let to=step===null?other.findIndex(x=>rank(x)>rank(item)):index+step;
 if(step===null&&to<0)to=other.length;
 if(to<0||to>other.length||to===index)return;
 const before=other[to],part=x=>kids(root,'part').find(y=>x&&y.getAttribute('id')===x.getAttribute('id'));
 const src=part(item),dest=part(before);
 if(!src)throw Error('No se encuentra la pista.');
 if(child(list,'part-group')){
  if(step===null)return;
  const path=x=>{const open=new Set();for(const n of list.children){if(n===x)break;if(n.localName==='part-group')open[n.getAttribute('type')==='start'?'add':'delete'](n.getAttribute('number')||'1');}return [...open].join(',');};
  const neighbor=items[to];if(path(item)!==path(neighbor))throw Error('Elige una posición dentro del grupo instrumental.');
  if(step>0)list.insertBefore(item,neighbor.nextSibling);else list.insertBefore(item,neighbor);
 }else list.insertBefore(item,before||null);
 root.insertBefore(src,dest||null);
}
function addTrack(xml,instrument,timing){
 const cfg=TRACK_INSTRUMENTS.find(i=>i.id===instrument);if(!cfg)throw Error('Elige un instrumento disponible.');
 const plan=draftMeasurePlan(xml),{d,parts,rows,resolution:D}=plan,r=d.documentElement,list=child(r,'part-list');if(!list||parts.length>=32)throw Error('Se ha alcanzado el límite de pistas de este editor.');
 const used=new Set([...parts,...kids(list,'score-part')].map(p=>p.getAttribute('id')));let id='P1';for(let i=2;used.has(id);i++)id='P'+i;
 const free=Array.from({length:16},(_,i)=>i+1).find(n=>n!==10&&!Array.from(list.querySelectorAll('midi-channel')).some(x=>Number(x.textContent)===n));
 const scorePart=d.createElementNS(r.namespaceURI,'score-part');scorePart.setAttribute('id',id);addNode(scorePart,'part-name',cfg.name);
 const inst=addNode(scorePart,'score-instrument');inst.setAttribute('id',id+'-I1');addNode(inst,'instrument-name',cfg.english);
 const midi=addNode(scorePart,'midi-instrument');midi.setAttribute('id',id+'-I1');if(free)addNode(midi,'midi-channel',free);addNode(midi,'midi-program',cfg.program);
 list.append(scorePart);const part=addNode(r,'part');part.setAttribute('id',id);
 const tempi=timing?.tempi||draftTempi(xml,plan);let lastKey=null,lastMeter=null;
 for(const [i,row] of rows.entries()){
  const m=addNode(part,'measure');m.setAttribute('number',row.number);if(row.partial)m.setAttribute('implicit','yes');
  // Convert the source written key through concert pitch to the new written
  // key. Octave transposition does not alter a key signature.
  let f=row.sourceFifths+7*(row.sourceChromatic-cfg.chromatic)-12*(row.sourceDiatonic-cfg.diatonic);while(f>7)f-=12;while(f<-7)f+=12;
  const key=f+':'+row.sourceMode,meter=row.beats.join('/');
  if(i===0||key!==lastKey||meter!==lastMeter){const a=addNode(m,'attributes');if(i===0)addNode(a,'divisions',D);
   if(i===0||key!==lastKey){const k=addNode(a,'key');addNode(k,'fifths',f);if(['major','minor'].includes(row.sourceMode))addNode(k,'mode',row.sourceMode);}
   if(i===0||meter!==lastMeter){const t=addNode(a,'time');addNode(t,'beats',row.beats[0]);addNode(t,'beat-type',row.beats[1]);}
   if(i===0){addNode(a,'staves',cfg.staves);for(let staff=1;staff<=cfg.staves;staff++){const clef=staff===2?'F4':cfg.clef,c=addNode(a,'clef');if(cfg.staves>1)c.setAttribute('number',String(staff));addNode(c,'sign',clef[0]);addNode(c,'line',Number(clef[1]));}
    if(cfg.chromatic||cfg.octave){const t=addNode(a,'transpose');addNode(t,'diatonic',cfg.diatonic);addNode(t,'chromatic',cfg.chromatic);if(cfg.octave)addNode(t,'octave-change',cfg.octave);}
   }
  }
  lastKey=key;lastMeter=meter;
  // Playback only, no duplicate visual tempo annotation in the other parts.
  for(const mark of tempi.filter(t=>t.beat>=row.at-1e-6&&t.beat<row.at+row.length-1e-6)){
   if(!Number.isFinite(mark.value)||mark.value<=0)continue;
   const offset=(mark.beat-row.at)*D;if(!closeTime(offset,Math.round(offset)))throw Error('No se puede conservar exactamente un cambio de tempo.');
   const s=addNode(m,'sound');s.setAttribute('tempo',String(mark.value));if(Math.round(offset)>0)addNode(s,'offset',Math.round(offset));
  }
  const ticks=Math.round(row.length*D);if(!Number.isSafeInteger(ticks)||ticks<1||ticks>1e9||!closeTime(ticks,row.length*D))throw Error('La resolución no conserva exactamente los compases.');
  // A forward-only incomplete pickup permits adding notes without a
  // conflicting full-measure-rest on the shortened bar.
  if(row.partial){const fw=addNode(m,'forward');addNode(fw,'duration',ticks);}
  else for(let staff=1;staff<=cfg.staves;staff++){if(staff>1)addNode(addNode(m,'backup'),'duration',ticks);const n=addNode(m,'note'),rest=addNode(n,'rest');rest.setAttribute('measure','yes');addNode(n,'duration',ticks);addNode(n,'voice',staff);addNode(n,'type','whole');addNode(n,'staff',staff);}
 }
 placeInstrument(d,id);const result=serialize(d),partXML=project(result,id);
 // Validate the new part through the actual editor before losing the draft.
 root.PulsoPianoEditor?.parse(partXML,{mono:cfg.staves===1});
 return {xml:result,id,name:cfg.name};
}
/* Duplicate only an ordinary source part; all note-level data remain intact.
   Re-key MusicXML IDs on the copied subtree so instrument references resolve
   internally, and allocate a different channel when one is available. */
function duplicateTrack(xml,id){
 const d=parse(xml),r=d.documentElement,list=child(r,'part-list'),parts=kids(r,'part'),source=parts.find(p=>p.getAttribute('id')===id),info=kids(list,'score-part').find(p=>p.getAttribute('id')===id);
 if(!source||!info||/^PraticaArcadeMelody\d*$/.test(id)&&txt(info,'part-name')==='Melodía Arcade')throw Error('Selecciona una pista musical normal para duplicarla.');
 if(parts.length>=32)throw Error('Se ha alcanzado el límite de pistas.');
 const used=new Set([...d.querySelectorAll('[id]')].map(e=>e.getAttribute('id'))),fresh=prefix=>{let i=1,v=prefix;while(used.has(v))v=prefix+'-'+(++i);used.add(v);return v;};
 let newId='P1';for(let i=2;used.has(newId);i++)newId='P'+i;used.add(newId);
 const copy=source.cloneNode(true),copyInfo=info.cloneNode(true),mapping=new Map([[id,newId]]);
 for(const e of [...copyInfo.querySelectorAll('[id]'),...copy.querySelectorAll('[id]')]){const old=e.getAttribute('id');if(!mapping.has(old))mapping.set(old,fresh(newId+'-'+old));}
 for(const e of [copyInfo,copy,...copyInfo.querySelectorAll('*'),...copy.querySelectorAll('*')]){
  for(const a of [...e.attributes]){if(['id','idref','IDREF','ref'].includes(a.localName)&&mapping.has(a.value))e.setAttribute(a.name,mapping.get(a.value));}
 }
 const title=(txt(info,'part-name')||'Pista')+' (copia)';let name=child(copyInfo,'part-name');if(!name)name=addNode(copyInfo,'part-name');name.textContent=title;
 const occupied=new Set([...list.querySelectorAll('midi-channel')].map(x=>Number(x.textContent))),channels=new Map();
 for(const ch of copyInfo.querySelectorAll('midi-channel')){const old=Number(ch.textContent);if(old===10)continue;if(!channels.has(old)){const free=Array.from({length:16},(_,i)=>i+1).find(n=>n!==10&&!occupied.has(n));if(free){channels.set(old,free);occupied.add(free);}else channels.set(old,old);}ch.textContent=channels.get(old);}
 list.append(copyInfo);r.append(copy);return {xml:serialize(d),id:newId,name:title};
}
/* Change timbre and written clef/transpose metadata, never rewrite pitches,
   duration, rhythm or voices. Staff count and multiple instrument switching
   must remain compatible; a transposing instrument changes sounding pitch
   relative to unchanged notation, as disclosed by the selection dialog. */
function editTrackInstrument(xml,id,instrument){
 const cfg=TRACK_INSTRUMENTS.find(i=>i.id===instrument);if(!cfg)throw Error('Elige un instrumento disponible.');
 const d=parse(xml),r=d.documentElement,list=child(r,'part-list'),p=kids(r,'part').find(z=>z.getAttribute('id')===id),sp=kids(list,'score-part').find(z=>z.getAttribute('id')===id);
 if(!p||!sp||/^PraticaArcadeMelody\d*$/.test(id)&&txt(sp,'part-name')==='Melodía Arcade')throw Error('Selecciona una pista musical normal.');
 if(p.querySelector('unpitched')||kids(sp,'score-instrument').length>1||p.querySelector('direction sound midi-instrument'))throw Error('La pista contiene percusión o cambios de instrumento. No se puede reasignar sin perder datos.');
 const bars=kids(p,'measure'),attrs=bars.flatMap(m=>kids(m,'attributes')),staves=Math.max(1,...attrs.map(a=>Number(txt(a,'staves'))||1),...Array.from(p.querySelectorAll('note > staff')).map(e=>Number(e.textContent)||1));
 if(staves!==cfg.staves)throw Error('El instrumento necesita '+cfg.staves+' pentagrama(s), pero la pista tiene '+staves+'. Añade una pista del tipo adecuado para conservar las voces.');
 const first=bars[0];if(!first)throw Error('La pista está vacía.');
 let at=kids(first,'attributes')[0];if(!at){at=d.createElementNS(first.namespaceURI,'attributes');first.insertBefore(at,first.firstElementChild);}
 const ordered=(parent,node,beforeNames)=>parent.insertBefore(node,kids(parent).find(x=>beforeNames.includes(x.localName))||null);
 // Reject any mid-track transposition/clef change that differs from the opening
 // declaration; rewriting such a score would erase intentional notation.
 const transposeList=attrs.flatMap(a=>kids(a,'transpose')),transSignature=t=>[txt(t,'diatonic')||'0',txt(t,'chromatic')||'0',txt(t,'octave-change')||'0'].join('/');
 if(transposeList.some(t=>transSignature(t)!==transSignature(transposeList[0])||t.getAttribute('number')))throw Error('La pista contiene cambios de transposición. Conserva su instrumento original.');
 const clefs=attrs.flatMap(a=>kids(a,'clef'));if(clefs.some(c=>{const f=clefs.find(z=>(z.getAttribute('number')||'1')===(c.getAttribute('number')||'1'));return txt(f,'sign')!==txt(c,'sign')||txt(f,'line')!==txt(c,'line')||txt(f,'clef-octave-change')!==txt(c,'clef-octave-change');}))throw Error('La pista contiene cambios de clave; no se cambiará el instrumento automáticamente.');
 for(const t of transposeList)t.remove();for(const c of clefs)c.remove();
 if(!child(at,'staves')&&cfg.staves>1){const z=d.createElementNS(at.namespaceURI,'staves');z.textContent=String(cfg.staves);ordered(at,z,['part-symbol','instruments','clef','staff-details','transpose','directive','measure-style']);}
 for(let staff=1;staff<=cfg.staves;staff++){const clef=d.createElementNS(at.namespaceURI,'clef'),v=staff===2?'F4':cfg.clef;if(cfg.staves>1)clef.setAttribute('number',staff);addNode(clef,'sign',v[0]);addNode(clef,'line',v[1]);ordered(at,clef,['staff-details','transpose','directive','measure-style']);}
 if(cfg.chromatic||cfg.octave){const t=d.createElementNS(at.namespaceURI,'transpose');addNode(t,'diatonic',cfg.diatonic);addNode(t,'chromatic',cfg.chromatic);if(cfg.octave)addNode(t,'octave-change',cfg.octave);ordered(at,t,['directive','measure-style']);}
 let name=child(sp,'part-name');if(!name)name=addNode(sp,'part-name');name.textContent=cfg.name;const abbr=child(sp,'part-abbreviation');if(abbr)abbr.textContent=cfg.name;
 let inst=child(sp,'score-instrument');if(!inst){inst=d.createElementNS(sp.namespaceURI,'score-instrument');ordered(sp,inst,['midi-device','midi-instrument']);let iid=id+'-I1',i=1;const used=new Set([...d.querySelectorAll('[id]')].map(x=>x.getAttribute('id')));while(used.has(iid))iid=id+'-I'+(++i);inst.setAttribute('id',iid);}
 let iname=child(inst,'instrument-name');if(!iname)iname=addNode(inst,'instrument-name');iname.textContent=cfg.english;for(const z of kids(inst,'instrument-abbreviation'))z.textContent=cfg.english;
 // Explicit instrument-sound values would override the new MIDI program.
 for(const z of kids(inst,'instrument-sound'))z.remove();
 let midi=kids(sp,'midi-instrument').find(e=>e.getAttribute('id')===inst.getAttribute('id'));if(!midi){midi=addNode(sp,'midi-instrument');midi.setAttribute('id',inst.getAttribute('id'));}
 let program=child(midi,'midi-program');if(!program){program=d.createElementNS(midi.namespaceURI,'midi-program');ordered(midi,program,['midi-unpitched','volume','pan','elevation']);}program.textContent=String(cfg.program);for(const n of kids(midi,'midi-unpitched'))n.remove();
 const result=serialize(d);root.PulsoPianoEditor.editorMode(project(result,id));return {xml:result,id,name:cfg.name};
}
function chooseInstrument({editing=false,currentName=''}={}){
 const dlg=el('dialog','ew-instrument-picker');dlg.setAttribute('aria-label',editing?'Cambiar instrumento':'Añadir instrumento');const heading=el('h2','',editing?'Cambiar instrumento':'Añadir pista'),desc=el('p','',editing?'Se conservan las notas escritas y las duraciones de «'+currentName+'». La clave, el timbre y la transposición del nuevo instrumento cambiarán; las notas de un instrumento transpositor pueden sonar a otra altura.':'Elige un instrumento. La nueva pista tendrá los mismos compases y tempo de la obra.'),label=el('label','','Instrumento'),sel=el('select');sel.setAttribute('aria-label','Instrumento de la nueva pista');
 for(const group of [...new Set(TRACK_INSTRUMENTS.map(i=>i.group))]){const optgroup=el('optgroup');optgroup.label=group;for(const i of TRACK_INSTRUMENTS.filter(x=>x.group===group)){const opt=el('option','',i.name);opt.value=i.id;optgroup.append(opt);}sel.append(optgroup);}
 label.append(sel);const detail=el('p','ew-instrument-detail',''),buttons=el('div','ew-instrument-actions'),confirm=button(editing?'Cambiar instrumento':'Añadir pista',()=>dlg.close('add'),'ew-primary'),cancel=button('Cancelar',()=>dlg.close('cancel'));
 const detailFor=()=>{detail.textContent=sel.value==='piano'?'Piano: mano derecha e izquierda.':'Pista melódica: un pentagrama, una voz escrita.';};sel.addEventListener('change',detailFor);detailFor();buttons.append(cancel,confirm);dlg.append(heading,desc,label,detail,buttons);doc().body.append(dlg);
 return new Promise(resolve=>{dlg.addEventListener('close',()=>{const v=dlg.returnValue==='add'?sel.value:null;dlg.remove();resolve(v)},{once:true});dlg.showModal();});
}

function merge(xml,id,edited){
 const original=project(xml,id),before=partMeter(original),after=partMeter(edited);
 if(before.length!==after.length||before.some((m,i)=>m[0]!==after[i][0]||m[1]!==after[i][1]||m[2]!==after[i][2]||Math.abs(m[3]-after[i][3])>1e-5))throw Error('El compás y duración de cada pista deben seguir sincronizados. No se aplicó ningún cambio.');
 const model={doc:parse(xml),id},p=kids(parse(edited).documentElement,'part')[0];root.PracticaVoiceTrack.replaceVoice(model,p);return serialize(model.doc);
}
// Whole-measure operations are synchronized across the score parts. The
// standalone editor's exact MusicXML group model does the actual mutation.
function measurePartModel(xml,id){
 const api=root.PulsoPianoEditor,part=project(xml,id);
 try{return api.parse(part,{mono:!api.candidate(part),measureOnly:true});}catch{}
 const label=partsOf(xml).find(p=>p.id===id)?.name||id;
 throw Error('La pista «'+label+'» contiene una estructura no editable con seguridad. No se modificará la obra.');
}
function selectedMeasureParts(xml,ids){
 const rows=partsOf(xml),unique=[...new Set(ids)];
 if(!unique.length||unique.some(id=>!rows.some(r=>r.id===id)))throw Error('Selecciona al menos una pista de la obra.');
 return {rows,unique};
}
function* synchronizedMeasurePartSteps(xml,label='Verificando compases'){
 const rows=partsOf(xml);let base=null;
 if(!rows.length)throw Error('No hay pistas editables en la partitura.');
 for(const [i,row] of rows.entries()){
  yield label+' · pista '+(i+1)+' de '+rows.length+' · '+row.name;
  const shape=partMeter(project(xml,row.id));
  if(base===null){base=shape;continue;}
  if(shape.length!==base.length||shape.some((v,i)=>v[0]!==base[i][0]||v[1]!==base[i][1]||v[2]!==base[i][2]||Math.abs(v[3]-base[i][3])>1e-5))throw Error('Las pistas no tienen los mismos compases y duración. Conserva la música hasta unificar la estructura de la obra.');
 }
 return {rows,count:base.length};
}
function synchronizedMeasureParts(xml){const steps=synchronizedMeasurePartSteps(xml);let step;do{step=steps.next();}while(!step.done);return step.value;}
// Signature changes use a private copy of every affected part. The musical
// document is swapped only after every part and the shared timeline validate.
function keyShifts(model){
 let shift=0;
 const natural=[0,2,4,5,7,9,11],circle=[0,2,4,-1,1,3,5],out=[];
 for(const m of model.measures){
  for(const a of kids(m.node,'attributes'))for(const t of kids(a,'transpose')){
   if(t.hasAttribute('number')||child(t,'double'))throw Error('Esta pista tiene una transposición especial. Aplica la tonalidad solo a la pista actual.');
   const raw=txt(t,'chromatic'),chrom=Number(raw),d=txt(t,'diatonic'),diatonic=Number(d);
   if(!raw||!Number.isInteger(chrom))throw Error('No se puede comprobar la transposición escrita. Aplica la tonalidad solo a la pista actual.');
   if(!d){if(chrom%12===0){shift=0;continue;}throw Error('Falta la transposición diatónica. Aplica la tonalidad solo a la pista actual.');}
   if(!Number.isInteger(diatonic))throw Error('Transposición diatónica no válida.');
   const step=((diatonic%7)+7)%7,alter=chrom-(natural[step]+12*Math.floor(diatonic/7));
   if(Math.abs(alter)>2)throw Error('No se puede determinar la armadura transpositora con seguridad.');
   shift=circle[step]+7*alter;
  }
  out.push(shift);
 }
 return out;
}
function editEnsembleSignature(xml,{kind,index,partId,fifths,mode,numer,denom}={}){
 const api=root.PulsoPianoEditor,{rows,count}=synchronizedMeasureParts(xml);
 if(!Number.isSafeInteger(index)||index<0||index>=count)throw Error('Selecciona el comienzo de un compás escrito.');
 if(!['key-change','meter-change'].includes(kind))throw Error('Cambio de signatura desconocido.');
 const models=rows.map(row=>{const model=measurePartModel(xml,row.id);return {row,model,shifts:kind==='key-change'?keyShifts(model):null};});
 const source=models.find(x=>x.row.id===partId);
 if(kind==='key-change'&&(!source||!Number.isInteger(fifths)||Math.abs(fifths)>7||!['major','minor'].includes(mode)))throw Error('Tonalidad no válida.');
 const flag=kind==='meter-change'?'explicitTime':'explicitKey';
 // Restore the original common context at the next explicit mark in ANY
 // part, including parts that omit redundant time/key declarations.
 let end=index+1;while(end<count&&!models.some(({model})=>model.measure(end)[flag]))end++;
 let concert=null;
 if(kind==='key-change'){
  const active=source.model.measure(index),shift=source.shifts[index];
  const oldConcert=active.fifths+shift;
  concert=fifths+shift;
  const mod12=x=>((x%12)+12)%12;
  for(const {row,model,shifts} of models){
   const current=model.measure(index),ownShift=shifts[index];
   if(mod12(current.fifths+ownShift)!==mod12(oldConcert)||active.mode!=='unspecified'&&current.mode!=='unspecified'&&current.mode!==active.mode)throw Error('La pista «'+row.name+'» tiene otra tonalidad de concierto. Aplica el cambio solo a la pista actual.');
   for(let i=index+1;i<end;i++)if(shifts[i]!==ownShift)throw Error('Hay un cambio de transposición en el intervalo. Aplica la tonalidad solo a la pista actual.');
  }
 }
 const changes=[];
 for(const {row,model,shifts} of models){
  try{
   if(kind==='meter-change')api.applyMeter(model,index,numer,denom,end);
   else{
    let desired=concert-shifts[index];
    // Retain the requested spelling whenever possible; only choose the
    // enharmonic equivalent if seven accidentals would be exceeded.
    while(desired>7)desired-=12;while(desired<-7)desired+=12;
    const restore=end<count&&!model.measure(end).explicitKey?{fifths:model.measure(end).fifths,mode:model.measure(end).mode}:null;
    api.applyKey(model.measure(index),desired,mode);
    if(restore){
     api.applyKey(model.measure(end),restore.fifths,restore.mode==='unspecified'?mode:restore.mode);
     if(restore.mode==='unspecified')kids(model.measure(end).node,'attributes').flatMap(a=>kids(a,'key')).at(-1)?.querySelector('mode')?.remove();
    }
   }
   let checked=api.parse(api.serialize(model),{mono:model.kind==='mono-roll',measureOnly:true});
   if(kind==='key-change'){api.fixAccidentals(checked,index,end-1);checked=api.parse(api.serialize(checked),{mono:model.kind==='mono-roll',measureOnly:true});}
   // Compare authored pitches and their local rhythmic positions. Only
   // full-measure rests and padding may change as meters are resized.
   const before=model.measures.map(m=>m.notes.filter(n=>!n.rest).map(n=>[n.staff,n.voice,n.midi,n.at/m.div,n.duration/m.div]));
   const after=checked.measures.map(m=>m.notes.filter(n=>!n.rest).map(n=>[n.staff,n.voice,n.midi,n.at/m.div,n.duration/m.div]));
   if(JSON.stringify(before)!==JSON.stringify(after))throw Error('El cambio alteraría notas escritas.');
   changes.push({id:row.id,part:checked.part});
  }catch(e){throw Error('Pista «'+row.name+'»: '+e.message);}
 }
 const resultDoc=parse(xml);for(const {id,part} of changes)root.PracticaVoiceTrack.replaceVoice({doc:resultDoc,id},part);
 const result=serialize(resultDoc);synchronizedMeasureParts(result);
 return result;
}
function* copyEnsembleMeasureSteps(xml,start,end,ids){
 const {rows,unique}=selectedMeasureParts(xml,ids),api=root.PulsoPianoEditor;
 yield* synchronizedMeasurePartSteps(xml);
 const parts=new Map(),labels=[];let startLabel='',endLabel='';
 for(const [i,id] of unique.entries()){const row=rows.find(r=>r.id===id);yield 'Copiando pista '+(i+1)+' de '+unique.length+' · '+row.name;const model=measurePartModel(xml,id);startLabel=model.measure(start).number;endLabel=model.measure(end).number;parts.set(id,api.copyMeasureRange(model,start,end,'all'));labels.push(row.name);}
 return {parts,ids:unique,labels,start,end,startLabel,endLabel};
}
function copyEnsembleMeasures(xml,start,end,ids){const steps=copyEnsembleMeasureSteps(xml,start,end,ids);let step;do{step=steps.next();}while(!step.done);return step.value;}
async function copyEnsembleMeasuresResponsive(xml,start,end,ids,progress){const steps=copyEnsembleMeasureSteps(xml,start,end,ids);let step;while(!(step=steps.next()).done){progress(step.value);await new Promise(r=>setTimeout(r,16));}return step.value;}
function* editEnsembleMeasureSteps(xml,{kind,start,end=start,ids=[],clipboard=null}){
 yield 'Verificando que las pistas tienen los mismos compases…';
 const {rows,count}=yield* synchronizedMeasurePartSteps(xml),api=root.PulsoPianoEditor;
 const chosen=kind==='insert'||kind==='replace'?clipboard?.ids:selectedMeasureParts(xml,ids).unique;
 if(!chosen?.length||chosen.some(id=>!rows.some(r=>r.id===id)))throw Error('Copia un grupo de compases de las pistas actuales.');
 const all=chosen.length===rows.length;
 const shift=kind==='insert'||kind==='delete'&&all;
 const targetRows=shift?rows:rows.filter(r=>chosen.includes(r.id));
 const template=clipboard?.parts.values().next().value;
 const changes=[];for(const [i,row] of targetRows.entries()){
  yield 'Actualizando pista '+(i+1)+' de '+targetRows.length+' · '+row.name;
  const model=measurePartModel(xml,row.id),staffs=model.kind==='mono-roll'?[1]:[1,2],frag=clipboard?.parts.get(row.id);
  // Insertions shift every track. A track not present in the copied region
  // receives silence for the same measure lengths so all parts stay aligned.
  const source=frag||(kind==='insert'&&template?{scope:'all',staffs,measures:template.measures.map(m=>({...m,autoPedalOff:false,groups:[]}))}:null);
  const edited=api.editMeasureRange(model,{kind:kind==='delete'&&!all?'clear':kind,start,end,scope:'all',clipboard:source});
  changes.push({id:row.id,part:edited.part});
 }
 yield 'Comprobando la partitura completa…';
 const doc=parse(xml);
 for(const {id,part} of changes)root.PracticaVoiceTrack.replaceVoice({doc,id},part);
 const result=serialize(doc);
 yield* synchronizedMeasurePartSteps(result,'Comprobando resultado');
 return result;
}
function editEnsembleMeasures(xml,options){const steps=editEnsembleMeasureSteps(xml,options);let step;do{step=steps.next();}while(!step.done);return step.value;}
async function editEnsembleMeasuresResponsive(xml,options,progress){const steps=editEnsembleMeasureSteps(xml,options);let step;while(!(step=steps.next()).done){progress(step.value);await new Promise(r=>setTimeout(r,16));}return step.value;}

function setTitle(xml,title){if(root.PracticaScoreMetadata?.projectXml)return root.PracticaScoreMetadata.projectXml(xml,{title});const d=parse(xml),r=d.documentElement,t=child(r,'movement-title')||child(child(r,'work'),'work-title');if(t)t.textContent=title;else{const n=d.createElementNS(r.namespaceURI,'movement-title');n.textContent=title;r.insertBefore(n,[...r.children].find(x=>['identification','defaults','credit','part-list','part'].includes(x.localName))||null);}return serialize(d);}
// Expand only the user's complete written draft through the same MuseScore
// itinerary oracle used by playback. Never infer jumps or reconstruct notes.
async function prepareUnfoldedCopy(source,title,progress=()=>{}){
 if(!root.PulsoScoreNav?.analyze||!root.PulsoScoreNav.unfold||!root.PulsoEngrave?.navigationVisits||!root.PulsoImport?.read)throw Error('El motor de repeticiones no está disponible. Recarga Práctica.');
 title=String(title||'').trim();if(!title||title.length>90)throw Error('Escribe un nombre válido para la nueva partitura.');
 const xml=root.PracticaScoreFiles?.finalizePickup?.(source)||source,original=parse(xml),sourceParts=kids(original.documentElement,'part');
 if(!sourceParts.length)throw Error('La partitura no contiene pistas.');
 const marks=[];
 for(const [i,part] of sourceParts.entries()){progress('Verificando repeticiones · pista '+(i+1)+' de '+sourceParts.length+'…');await new Promise(r=>setTimeout(r,16));const d=original.cloneNode(true),copy=kids(d.documentElement,'part');for(let j=copy.length-1;j>=0;j--)if(copy[j].getAttribute('id')!==part.getAttribute('id'))copy[j].remove();marks.push(root.PulsoScoreNav.analyze(d));}
 if(!marks.some(m=>m.playbackNeedsExpansion))throw Error('Esta partitura no contiene repeticiones o saltos que desplegar.');
 const invalid=marks.find(m=>m.errors.length);if(invalid)throw Error('No se pudieron comprobar las repeticiones: '+invalid.errors[0].text+' Conserva la partitura original.');
 if(original.querySelector('miscellaneous-field[name^="practica-arcade-compact-layout-"]'))throw Error('La partitura tiene una adaptación de teclado compacta de Arcade. No se puede trasladar a otro recorrido sin modificar sus asignaciones. Conserva el original.');
 progress('Comprobando la partitura escrita…');
 const inputBytes=new TextEncoder().encode(xml),written=await root.PulsoImport.read(new File([inputBytes],'original.musicxml',{type:'application/xml'}));
 let cfg;try{cfg=root.PracticaVoiceTrack.readMetadata(xml,written);}catch(e){throw Error('La configuración Arcade guardada no se puede verificar. No se ha creado ninguna copia.');}
 if(cfg&&(cfg.kind!=='source'||cfg.cuts?.length))throw Error('La melodía Arcade tiene asignaciones personalizadas. No se pueden trasladar a las repeticiones desplegadas con seguridad. Conserva el original.');
 if(written.tempoConflicts?.length)throw Error('Hay indicaciones de tempo contradictorias. Resuélvelas en la partitura antes de desplegar.');
 for(const text of synchronizedMeasurePartSteps(xml)) {progress(text);await new Promise(r=>setTimeout(r,16));}
 progress('Consultando el orden de interpretación en MuseScore…');
 const route=await root.PulsoEngrave.navigationVisits({bytes:inputBytes,format:'musicxml'},written);
 const visits=route?.visits;if(!Array.isArray(visits)||!visits.length||visits[0].index!==0||route.changed!==true||!Number.isFinite(route.end))throw Error('MuseScore no devolvió un recorrido distinto verificable. No se ha creado ninguna copia.');
 if(visits.length>160)throw Error('El recorrido contiene '+visits.length+' compases; el editor admite hasta 160. Conserva el original.');
 const starts=written.notation?.measureStarts||[],last=written.notation?.end;
 let beat=0;const passes=new Map();for(const v of visits){const from=starts[v.index],to=starts[v.index+1]??last,pass=(passes.get(v.index)||0)+1;passes.set(v.index,pass);if(!Number.isInteger(v.index)||v.index<0||v.index>=starts.length||v.pass!==pass||![from,to,v.from,v.to,v.at,v.end].every(Number.isFinite)||to<=from||Math.abs(v.from-from)>1e-5||Math.abs(v.to-to)>1e-5||Math.abs(v.at-beat)>1e-5||Math.abs(v.end-(beat+to-from))>1e-5)throw Error('El recorrido no coincide con los límites de los compases escritos.');beat+=to-from;}
 if(Math.abs(route.end-beat)>1e-5)throw Error('El recorrido no conserva la duración escrita.');
 progress('Desplegando los compases de todas las pistas…');
 const data=root.PulsoScoreNav.unfold(original,route,written.notation,written.tempoMarks?.length?written.tempoMarks:written.tempi||[]);
 const unfolded=new TextDecoder().decode(data),result=parse(unfolded),resultParts=kids(result.documentElement,'part');
 if(sourceParts.length!==resultParts.length||sourceParts.some((p,i)=>p.getAttribute('id')!==resultParts[i].getAttribute('id')))throw Error('El recorrido cambió las pistas de la obra.');
 // Unfold only clones the visited measures. Assert event identity (including
 // chord/rest, pitch, staff, voice, durations and backups/forwards). Ties at
 // discontinuous boundaries and verse selection are handled by ScoreNav.
 const normNode=n=>[n.localName,[...n.attributes].filter(a=>a.localName!=='id'||['instrument','midi-instrument','instrument-change','play'].includes(n.localName)).map(a=>[a.name,a.value]).sort((a,b)=>a[0].localeCompare(b[0])),[...n.children].filter(c=>!['tie','tied','lyric'].includes(c.localName)).map(normNode),[...n.childNodes].filter(c=>c.nodeType===3||c.nodeType===4).map(c=>c.textContent).join('').trim()];
 const events=m=>JSON.stringify([...m.children].filter(n=>['note','backup','forward'].includes(n.localName)).map(normNode));
 for(const [i,p] of sourceParts.entries()){
  progress('Comprobando las notas y el tiempo · pista '+(i+1)+' de '+sourceParts.length+'…');await new Promise(r=>setTimeout(r,16));
  const sourceMeasures=kids(p,'measure'),destMeasures=kids(resultParts[i],'measure');
  const sourceMeter=partMeter(project(xml,p.getAttribute('id'))),destMeter=partMeter(project(unfolded,p.getAttribute('id')));
  if(destMeasures.length!==visits.length||visits.some((v,j)=>events(sourceMeasures[v.index])!==events(destMeasures[j])||sourceMeter[v.index].slice(1,3).join('|')!==destMeter[j].slice(1,3).join('|')||Math.abs(sourceMeter[v.index][3]-destMeter[j][3])>1e-5))throw Error('El recorrido no conserva las notas y el tiempo de la pista '+(i+1)+'.');
  if(destMeasures.some((m,j)=>m.getAttribute('number')!==String(j+1)))throw Error('La numeración desplegada no es consecutiva.');
  const d=result.cloneNode(true);for(const q of kids(d.documentElement,'part'))if(q.getAttribute('id')!==p.getAttribute('id'))q.remove();
  if(root.PulsoScoreNav.analyze(d).found.length)throw Error('Quedaron indicaciones de salto o repetición sin eliminar. No se ha guardado la copia.');
 }
 if(result.querySelector('repeat,ending,segno,coda,sound[dacapo],sound[dalsegno],sound[tocoda],sound[fine],sound[segno],sound[coda]'))throw Error('Quedaron indicaciones estructurales de repetición.');
 const named=setTitle(unfolded,title),read=await root.PulsoImport.read(new File([named],'desplegada.musicxml',{type:'application/xml'}));
 const stable=t=>t.filter(x=>!x.pianoHand&&!x.reduction&&!x.compositeTrack).map(x=>[x.xmlPart,x.xmlStaff,x.xmlVoice,x.sourceTrackId]);
 if(JSON.stringify(stable(read.tracks))!==JSON.stringify(stable(written.tracks)))throw Error('El recorrido cambió las partes disponibles.');
 if(read.tempoConflicts?.length)throw Error('El recorrido contiene indicaciones de tempo incompatibles.');
 if(read.notation?.measureStarts?.length!==visits.length||Math.abs(read.notation.end-route.end)>1e-5||visits.some((v,i)=>Math.abs(v.at-read.notation.measureStarts[i])>1e-5))throw Error('El recorrido no conserva la duración de los compases.');
 if(cfg)root.PracticaVoiceTrack.readMetadata(named,read);
 progress('Comprobando que las pistas se pueden editar…');
 for(const p of resultParts){await new Promise(r=>setTimeout(r,16));const id=p.getAttribute('id');try{root.PulsoPianoEditor.editorMode(project(named,id));}catch(e){throw Error('La copia no sería editable con seguridad: '+e.message);}}
 return {xml:named,title,measures:visits.length,saveAs:true,piano:true};
}
function el(tag,cls='',text=''){const e=doc().createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e;}
function button(text,action,cls=''){const b=el('button','ew-button '+cls,text);b.type='button';b.onclick=action;return b;}
function ico(b,kind,label){b.setAttribute('aria-label',label);b.title=label;return root.PulsoPianoEditor?.editorIcon?.(b,kind,label,{caption:label})||b;}
async function openProtected(options,reason){
 options.draftHandle?.detach();
 // A failed render may have appended a dialog before throwing. Remove only
 // unopened partial editor shells, never a live document.
 for(const el of doc().querySelectorAll('.pse-piano-dialog:not([open])'))el.remove();
 if(!root.PracticaVoiceTrack?.open)throw Error('El editor visual no está disponible. Recarga Práctica.');
 // The source is not rewritten or converted to a lossy editable projection.
 // Keep a modern, protected view when the note editor cannot retain every
 // MusicXML element safely. Only real source tracks are displayed.
 return root.PracticaVoiceTrack.open({xml:options.xml,initialTitle:options.initialTitle,sourceOnly:true,protectedReason:reason?.message||String(reason||''),onClose:options.onClose});
}
async function saveExercise(xml,title,start,end,onSave){
  const original=parse(xml);
  for(const field of original.querySelectorAll('miscellaneous-field[name^="practica-arcade-"]'))field.remove();
  const read=text=>root.PulsoImport.read(new File([text],'ejercicio.musicxml',{type:'application/xml'}));
  const written=await read(serialize(original)),notation=written.notation,starts=notation?.measureStarts||[];
  if(!starts.length||start<0||end>=starts.length||start>end)throw Error('No se pudo verificar el intervalo de compases.');
  const visits=starts.slice(start,end+1).map((from,i)=>({index:start+i,from,to:starts[start+i+1]??notation.end,pass:1}));
  const bytes=root.PulsoScoreNav.unfold(original,{visits},notation,written.tempoMarks?.length?written.tempoMarks:written.tempi||[]);
  const result=setTitle(new TextDecoder().decode(bytes),title),checked=await read(result);
  if(checked.notation?.measureStarts?.length!==visits.length)throw Error('Revisa los compases antes de crear el ejercicio.');
  return onSave({xml:result,title,piano:true,saveAs:true});
 }
async function open(options={}){
 if(root.PracticaEditorReady)await root.PracticaEditorReady();
 if(!options.draftHandle&&!options.pages?.length&&!options.forceReview)options={...options,draftHandle:root.PracticaEditorRecovery?.start('score',options.recoveryContext||{},options.recoveryRecord||null)};
 if(options.pages?.length||options.forceReview)return root.PulsoEditor.open(options);
 if(!hasParts(options.xml)){
  let mode;try{mode=root.PulsoPianoEditor.editorMode(options.xml,options.tempoChoices||[]);}catch(e){return openProtected(options,e);}
  try{return root.PulsoPianoEditor.open({...options,...mode,preferBars:true});}catch(e){return openProtected(options,e);}
 }
 if(doc().querySelector('.ew-dialog[open]'))throw Error('Ya tienes un documento abierto.');
 let xml=options.xml,parsed=await readDraft(xml),selection=options.initialTrackId||partsOf(xml)[0].id,measure=Math.max(0,Number(options.initialMeasure)||0),page=Math.floor(measure/8),dirty=!!options.initialDirty,busy=false,childOpen=false,view='tracks',closing=false,undo=Array.isArray(options.initialUndo)?options.initialUndo.slice(-24):[],redo=[],previewCtx=null,previewTimer=null,current=null,overviewCache=null,transitioning=false,viewState=null;
 const rollTracks=new Set(partsOf(xml).map(p=>p.id)),trackMix=root.PracticaSongMix?.read(xml)||new Map(),trackClipboard={};
 let cachedXml=null,cachedDoc=null,cachedParts=null,cachedGuide=undefined,cachedNav=undefined;
 function cachedDocument(){if(cachedXml!==xml){cachedXml=xml;cachedDoc=parse(xml);cachedParts=null;cachedGuide=undefined;cachedNav=undefined;}return cachedDoc;}
 function currentParts(){const d=cachedDocument();if(!cachedParts){const r=d.documentElement,infos=kids(child(r,'part-list'),'score-part');cachedParts=kids(r,'part').map((p,i)=>{const id=p.getAttribute('id'),info=infos.find(x=>x.getAttribute('id')===id);return {id,name:txt(info,'part-name')||'Pista '+(i+1),count:kids(p,'measure').length,notes:[...p.querySelectorAll('note')].filter(n=>!child(n,'rest')&&!child(n,'grace')).length};});}return cachedParts;}
 function currentProjection(id){return root.PracticaVoiceTrack.project({doc:cachedDocument(),id});}
 function currentNavigation(){cachedDocument();return cachedNav??=root.PracticaNavigationEdit?.list(xml);}
 const draftHandle=options.draftHandle;let checkpointSuspended=false;
 const dlg=el('dialog','ew-dialog'),head=el('header','ew-head'),title=el('div','ew-heading'),h=el('h2','',options.initialTitle||parsed.title||'Partitura'),eyebrow=el('small','','EDITOR · DOCUMENTO'),close=button('Cerrar',cancel,'ew-link'),save=button('Guardar copia',persist,'ew-primary');
 dlg.setAttribute('aria-label','Editor musical');title.append(eyebrow,h);head.append(close,title,save);
 const tabs=el('nav','ew-tabs'),tabTracks=button('Pistas',()=>{view='tracks';draw()}),tabArcade=button('Arcade',()=>{view='arcade';draw()});tabs.setAttribute('aria-label','Espacio de trabajo');tabs.append(tabTracks,tabArcade);const addTrackBtn=button('＋ Añadir pista',addInstrument,'ew-add-track');addTrackBtn.setAttribute('aria-label','Añadir pista');tabs.append(addTrackBtn);
 const body=el('main','ew-body'),status=el('p','ew-status');status.setAttribute('role','status');
 const info=el('aside','ew-inspector'),timeline=el('section','ew-timeline'),board=el('div','ew-board'),bottom=el('footer','ew-dock'),pageNav=el('div','ew-page-nav');
 const prev=button('‹',()=>{page=Math.max(0,page-1);draw()}),next=button('›',()=>{page++;draw()}),paging=el('span');prev.setAttribute('aria-label','Compases anteriores');next.setAttribute('aria-label','Compases siguientes');pageNav.append(prev,paging,next);timeline.append(pageNav,board);
 const edit=ico(button('Editar',editPart),'note','Editar pista'),listen=ico(button('Escuchar',preview),'play','Escuchar pista'),editArcade=button('Melodía Arcade',arcade,'ew-primary'),und=ico(button('Deshacer',()=>swap(undo,redo)),'undo','Deshacer'),red=ico(button('Rehacer',()=>swap(redo,undo)),'redo','Rehacer'),settings=el('details','ew-settings'),summary=el('summary','','Más opciones'),fields=el('div','ew-settings-body'),name=el('input');name.value=h.textContent;name.maxLength=90;name.setAttribute('aria-label','Título del documento');name.onchange=()=>{const v=name.value.trim();if(v&&v!==h.textContent){remember();xml=setTitle(xml,v);h.textContent=v;dirty=true;draw()}};const nameLabel=el('label','','Título');nameLabel.append(name);fields.append(nameLabel);
 const exportBtn=button('Guardar MusicXML…',async()=>{try{const x=root.PracticaScoreFiles?.finalizePickup?.(xml)||xml,final=root.PracticaWrittenHarmony?.stripAutoPedal(x)||x;if(options.onSaveFile)await options.onSaveFile({xml:final,title:name.value});else await root.PracticaScoreFiles.saveAs(final,{title:name.value})}catch(e){message(e.message)}});fields.append(exportBtn);
 const nativeSession=root.PracticaNativeEdits?.session(!options.recoveryRecord&&!options.initialDirty?options.originalMscz:null,options.xml,name.value.trim());
 if(options.onExportNative)fields.append(button('Exportar MuseScore',()=>exportDocumentDirect('mscz').catch(e=>message(e.message))));
 if(options.onExportHtml)fields.append(button('Exportar HTML',async()=>{try{await options.onExportHtml({xml:root.PracticaScoreFiles?.finalizePickup?.(xml)||xml,title:name.value})}catch(e){message(e.message)}}));
 settings.append(summary,fields);bottom.append(edit,listen,und,red,settings);
 let measureClipboard=null;
 const editMeasures=button('Editar compases…',openMeasureOps);fields.append(editMeasures);
 function openMeasureOps(selectedRange=null,directKind=null){
  if(busy||doc().querySelector('.ew-measure-ops[open]'))return;
  const panel=el('div','pse-dialog pse-measure-ops ew-measure-ops');panel.setAttribute('aria-label','Editar compases de varias pistas');
  const head=el('header','pse-header'),heading=el('h2','','Compases'),main=el('main','pse-body'),err=el('p','pse-message');err.setAttribute('role','status');
  const allRows=currentParts(),rows=directKind?allRows:allRows.filter(p=>p.id!==guidePartId()),count=Math.min(...rows.map(p=>p.count)),writtenNumbers=partMeter(project(xml,selection)).map((r,i)=>r[0]||String(i+1));
  const bars=Array.from({length:count},(_,i)=>[i,root.PracticaScoreFiles?.hasOptionalPickup?.(xml)&&i===0?'Anacrusa · compás '+writtenNumbers[i]:'Compás '+writtenNumbers[i]]);
  let from=Math.min(Array.isArray(selectedRange)?selectedRange[0]:measure,count-1),to=Math.min(Array.isArray(selectedRange)?selectedRange[1]:from,count-1),destination=from,working=false,chosen=new Set(rows.map(r=>r.id));
  let unmount=null,operation=null;const leave=()=>{if(working||operation&&!operation.cancel())return;unmount?.();};
  head.append(heading,button('Cerrar',leave,'pse-button'));
  panel.addEventListener('cancel',e=>{e.preventDefault();leave()});
  const field=(caption,choices,value,fn)=>{const label=el('label','pse-field',caption),s=el('select');s.setAttribute('aria-label',caption);for(const [v,t] of choices){const option=el('option','',t);option.value=String(v);s.append(option);}s.value=String(value);s.onchange=()=>fn(+s.value);label.append(s);return label;};
  const source=el('section','pse-measure-section'),target=el('section','pse-measure-section'),range=el('div','pse-fields'),tracks=el('div','ew-measure-tracks'),all=el('div','pse-note-actions');
  const startField=field('Desde',bars,from,v=>{from=v;if(to<from){to=from;endField.querySelector('select').value=String(to);}update();});
  const endField=field('Hasta',bars,to,v=>{to=v;if(from>to){from=to;startField.querySelector('select').value=String(from);}update();});
  range.append(startField,endField);
  const inputs=new Map();
  for(const row of rows){const label=el('label','pse-confirm'),box=el('input');box.type='checkbox';box.checked=true;box.setAttribute('aria-label',row.name);box.onchange=()=>{box.checked?chosen.add(row.id):chosen.delete(row.id);update()};label.append(box,doc().createTextNode(row.name));tracks.append(label);inputs.set(row.id,box);}
  const toggleAll=flag=>{chosen=flag?new Set(rows.map(r=>r.id)):new Set();for(const box of inputs.values())box.checked=flag;update();};
  all.append(button('Todas',()=>toggleAll(true),'pse-button'),button('Ninguna',()=>toggleAll(false),'pse-button'));
  const details=el('p','pse-copy'),copied=el('strong','pse-measure-copied'),targetField=field('Pegar desde',[...bars,[count,'Al final de la partitura']],destination,v=>{destination=v;update();}),sourceButtons=el('div','pse-note-actions'),targetButtons=el('div','pse-note-actions');
  function copyComplete(clip){measureClipboard=clip;err.classList.remove('pse-error');err.textContent='Fragmento de la obra copiado.';update();current?.refreshMeasureSelection();}
  const copy=button('Copiar',()=>{try{copyComplete(copyEnsembleMeasures(xml,from,to,[...chosen]));}catch(e){fail(e);}},'pse-button pse-primary');
  const remove=button('Eliminar compases',()=>askRemoval('delete',remove),'pse-button'),clear=button('Vaciar notas',()=>askRemoval('clear',clear),'pse-button'),repeat=button('Repetir',()=>apply('repeat'),'pse-button'),replace=button('Pegar y reemplazar',()=>apply('replace'),'pse-button'),insert=button('Pegar e insertar',()=>apply('insert'),'pse-button');
  function fail(e){err.classList.add('pse-error');err.textContent=e.message||String(e);}
  function update(){
   details.textContent=(to-from+1)+' '+(from===to?'compás':'compases')+' · '+chosen.size+' '+(chosen.size===1?'pista':'pistas');
   copied.textContent=measureClipboard?'Copiado: compás '+measureClipboard.startLabel+(measureClipboard.end===measureClipboard.start?'':'–'+measureClipboard.endLabel)+' · '+measureClipboard.labels.join(', '):'Todavía no hay compases copiados.';
   copy.disabled=clear.disabled=repeat.disabled=working||!chosen.size;
   const reservedPickup=from===0&&root.PracticaScoreFiles?.hasOptionalPickup?.(xml);
   remove.disabled=working||chosen.size!==rows.length||to-from+1===count||!!reservedPickup;
   if(chosen.size!==rows.length)details.textContent+=' · Selecciona todas las pistas para eliminar compases.';
   else if(reservedPickup)details.textContent+=' · La anacrusa opcional puede vaciarse, pero no eliminarse.';
   else if(to-from+1===count)details.textContent+=' · Debe quedar al menos un compás. Puedes vaciar las notas.';
   replace.disabled=working||!measureClipboard||destination+measureClipboard.end-measureClipboard.start+1>count;
   insert.disabled=working||!measureClipboard;
  }
  function askRemoval(kind,origin){
   const label=from===to?bars[from][1].toLowerCase():bars[from][1].toLowerCase()+'–'+bars[to][1].toLowerCase();
   operation.confirm(kind==='delete'?'¿Eliminar '+label+'?':'¿Vaciar '+label+'?',kind==='delete'?'Se eliminarán los compases de todos los instrumentos (incluida la melodía Arcade, si existe). La música posterior se desplazará. Puedes deshacerlo.':'Se borrarán las notas de las '+chosen.size+' pistas seleccionadas. La posición de los demás compases e instrumentos no cambiará. Puedes deshacerlo.',kind==='delete'?'Eliminar compases':'Vaciar notas',()=>apply(kind),origin);
  }
  function apply(kind){return operation.run(kind==='delete'?'Eliminando compases…':kind==='clear'?'Vaciando notas…':'Editando compases…',async progress=>{
   const start=kind==='repeat'?to+1:['delete','clear'].includes(kind)?from:destination;
   working=true;update();stopPreview();
   try{
    const fragment=kind==='repeat'?await copyEnsembleMeasuresResponsive(xml,from,to,[...chosen],progress):measureClipboard;
    const next=await editEnsembleMeasuresResponsive(xml,{kind:kind==='repeat'?'insert':kind,start,end:to,ids:kind==='delete'?currentParts().map(p=>p.id):[...chosen],clipboard:fragment},progress);
    progress('Actualizando la partitura completa…');await new Promise(r=>setTimeout(r,16));
    // Keep the old document and undo state until the complete operation and
    // current projected part have been validated. Avoid closing / reopening
    // a top-layer native modal after each measure edit (not reliable on iOS).
    const old={xml,parsed,overviewCache,dirty,measure,page,undo:[...undo],redo:[...redo]};
    const focus=Math.min(start,partsOf(next)[0].count-1),projection=current?project(next,selection):null;
    try{checkpointSuspended=true;await refresh(next);measure=focus;page=Math.floor(measure/8);settings.open=false;if(current)current.replaceMeasurePart(projection,measure);else draw();checkpointSuspended=false;checkpointDocument(current?.snapshot(),false);}
    catch(e){({xml,parsed,overviewCache,dirty,measure,page,undo,redo}=old);if(current)try{current.replaceMeasurePart(project(xml,selection),measure)}catch{};checkpointSuspended=false;throw e;}
    unmount?.();current?.element?.querySelector('.pse-track-measures')?.focus({preventScroll:true});current?.message(kind==='delete'?'Compases eliminados. Puedes deshacer el cambio.':kind==='clear'?'Notas eliminadas. Los compases se conservan. Puedes deshacer el cambio.':'Compases actualizados. Puedes deshacer el cambio.');
   }finally{working=false;update();}
  });}
  sourceButtons.append(copy,repeat,remove,clear);targetButtons.append(replace,insert);
  source.append(el('h3','','Seleccionar compases'),range,el('h3','','Pistas'),all,tracks,details,sourceButtons);
  target.append(el('h3','','Pegar compases'),copied,targetField,targetButtons,el('p','pse-copy','Reemplazar modifica solo las pistas copiadas. Insertar desplaza todos los instrumentos y deja en silencio las pistas no copiadas. Eliminar compases requiere seleccionar todas las pistas; Vaciar notas conserva los compases.'));
  main.append(source,target,err);panel.append(head,main);operation=root.PulsoPianoEditor.measureOperationPanel(panel,main,err,directKind?()=>unmount?.():null);update();unmount=root.PulsoPianoEditor.mountMeasurePanel(panel,current?.element||dlg,leave);
  if(directKind){
   panel.classList.add('pse-direct-measure');
   const label=writtenNumbers[from]+(from===to?'':'–'+writtenNumbers[to]);heading.textContent=directKind==='paste'?'Pegar en compás '+writtenNumbers[destination]:'Compás '+label;
   if(directKind==='paste'){main.replaceChildren(copied,targetButtons,err);}
   else{main.replaceChildren(err);
    if(directKind==='cut'){copyComplete(copyEnsembleMeasures(xml,from,to,[...chosen]));apply('clear');}
    else if(directKind==='copy')operation.run('Copiando compases…',async progress=>{const clip=await copyEnsembleMeasuresResponsive(xml,from,to,[...chosen],progress);copyComplete(clip);unmount?.();current?.message('Compás '+label+' copiado. Selecciona dónde pegar.');});
    else if(directKind==='delete'&&!remove.disabled)askRemoval('delete',remove);
    else if(directKind==='clear')askRemoval('clear',clear);
    else if(directKind==='repeat'&&!repeat.disabled)apply('repeat');
    else fail(Error('Esta operación no está disponible para los compases seleccionados.'));
   }
  }
 }

 body.append(timeline,info);dlg.append(head,tabs,status,body,bottom);doc().body.append(dlg);
 async function addInstrument(){if(busy)return;stopPreview();busy=true;addTrackBtn.disabled=true;try{const id=await chooseInstrument();if(!id)return;const next=addTrack(xml,id,parsed);await refresh(next.xml);selection=next.id;view='tracks';message(next.name+' añadido. Selecciona Editar para escribir sus notas.');draw();}catch(e){message(e.message||'No se pudo añadir la pista.');}finally{busy=false;addTrackBtn.disabled=false;draw();}}
 function message(t=''){status.textContent=t;}
 function pushDocumentHistory(stack,value){stack.push(value);let chars=stack.reduce((n,x)=>n+x.length,0);while(stack.length>1&&(stack.length>24||chars>12*1024*1024))chars-=stack.shift().length;}
 function remember(){pushDocumentHistory(undo,xml);redo=[];}
 async function swap(from,to){if(!from.length||busy)return;stopPreview();pushDocumentHistory(to,xml);xml=from.pop();parsed=await readDraft(xml);dirty=true;draw();}
 function listenText(text){listen.setAttribute('aria-label',text);listen.title=text;const caption=listen.querySelector('.pse-icon-caption');if(caption)caption.textContent=text==='Detener'?'Detener':'Escuchar';else listen.textContent=text;}
 function stopPreview(){if(previewTimer)clearTimeout(previewTimer);previewTimer=null;if(previewCtx){previewCtx.close().catch(()=>{});previewCtx=null;}listenText('Escuchar pista');}
 async function preview(){if(previewCtx){stopPreview();return;}try{
   const C=root.AudioContext||root.webkitAudioContext;if(!C)throw Error('No hay reproducción de audio disponible.');
   const context=previewCtx=new C();listenText('Detener');root.PulsoTimbres?.setContextPianoBank?.(context,'msbasic');await context.resume();
   if(previewCtx!==context)return;
   const start=parsed.notation?.measureStarts?.[measure]||0,end=parsed.notation?.measureStarts?.[Math.min(measure+4,(parsed.notation?.measureStarts?.length||1)-1)]||parsed.notation?.end||start+4,notes=referenceNotes(selection).filter(n=>n.beat<end&&n.beat+n.duration>start).slice(0,300);
   if(!notes.length){stopPreview();message('No hay notas en este fragmento.');return;}
   const timbres=[...new Set(notes.map(n=>n.timbre))];message('Preparando sonidos MS Basic…');if(!root.PulsoTimbres?.prepareScore)throw Error('MS Basic no disponible.');await root.PulsoTimbres.prepareScore(context,timbres,{ensemble:true,output:context.destination});if(previewCtx!==context)return;message('MS Basic');const q=60/(parsed.bpm||90),at=context.currentTime+.06;for(const n of notes){const startAt=at+Math.max(0,n.beat-start)*q,duration=Math.max(.035,(Math.min(end,n.beat+n.duration)-Math.max(start,n.beat))*q);const sampled=n.percussion?root.PracticaEnsemble.drum(context,n.midi,startAt,n.velocity,100,context.destination,n.timbre):root.PulsoTimbres.play(context,n.midi,startAt,duration,'guide',false,{note:n,sampleVelocity:n.playback?.velocity??88},context.destination,n.timbre);if(!sampled)throw Error('No se pudo reproducir '+n.timbre+'.');}
   listenText('Detener');previewTimer=setTimeout(stopPreview,Math.max(1000,(end-start)*q*1000+120));
  }catch(e){stopPreview();message(e.message)}}
 function draw(){
  if(!dlg.isConnected)return;checkpointDocument();const rows=currentParts().filter(p=>p.id!==guidePartId()),starts=parsed.notation?.measureStarts||[],edges=[...starts,parsed.notation?.end],count=Math.max(...rows.map(p=>p.count),1),from=Math.min(page*8,Math.floor((count-1)/8)*8),to=Math.min(count,from+8);page=Math.floor(from/8);if(!rows.some(p=>p.id===selection))selection=rows[0].id;
  tabTracks.setAttribute('aria-pressed',String(view==='tracks'));tabArcade.setAttribute('aria-pressed',String(view==='arcade'));paging.textContent=root.PracticaScoreFiles?.hasOptionalPickup?.(xml)?'Compases '+from+'–'+(to-1)+' / '+(count-1):'Compases '+(from+1)+'–'+to+' / '+count;prev.disabled=from===0;next.disabled=to>=count;
  board.replaceChildren();board.style.setProperty('--ew-columns',String(to-from));
  const optionalPickup=root.PracticaScoreFiles?.hasOptionalPickup?.(xml),ruler=el('div','ew-track-row ew-ruler');ruler.append(el('div','ew-track-name','Pistas'));for(let i=from;i<to;i++){const marker=el('span','ew-measure-label',optionalPickup?(i===0?'0 · Anacrusa':String(i)):String(i+1));if(optionalPickup&&i===0)marker.classList.add('ew-pickup-cell');ruler.append(marker);}board.append(ruler);
  let principal=null;try{const cfg=root.PracticaVoiceTrack.readMetadata(xml,parsed);if(cfg)parsed.arcadePrincipal=cfg;principal=parsed.tracks[root.PracticaVoiceTrack.principalIndex(parsed)]?.xmlPart||null}catch{message('Los cambios afectan a la configuración Arcade. Revísala antes de guardar.');}
  for(const [index,p] of rows.entries()){
   const row=el('div','ew-track-row');row.dataset.selected=String(selection===p.id);const active=el('span','ew-track-dot');active.style.background=['#347950','#447fbd','#a86b32','#8c59ac'][index%4];const label=button(p.name,()=>{stopPreview();selection=p.id;draw()},'ew-track-name');label.prepend(active);label.setAttribute('aria-pressed',String(selection===p.id));row.append(label);
   const notes=referenceNotes(p.id);
   for(let i=from;i<to;i++){const a=edges[i],z=edges[i+1],inBar=notes.filter(n=>Number.isFinite(a)&&Number.isFinite(z)&&n.beat<z&&n.beat+n.duration>a),b=button('',()=>{stopPreview();selection=p.id;measure=i;draw()},'ew-region');if(optionalPickup&&i===0)b.classList.add('ew-pickup-cell');b.setAttribute('aria-label',p.name+', compás '+(optionalPickup?i:i+1)+', '+inBar.length+' notas');b.setAttribute('aria-pressed',String(selection===p.id&&measure===i));if(inBar.length){b.classList.add('filled');b.style.setProperty('--track-color',['#347950','#447fbd','#a86b32','#8c59ac'][index%4]);const roll=el('span','ew-mini-roll');const lo=Math.min(...inBar.map(n=>n.midi)),hi=Math.max(...inBar.map(n=>n.midi));for(const n of inBar.slice(0,80)){const line=el('i');line.style.left=(100*Math.max(0,n.beat-a)/(z-a))+'%';line.style.width=Math.max(4,100*(Math.min(z,n.beat+n.duration)-Math.max(a,n.beat))/(z-a))+'%';line.style.top=(10+80*(hi-n.midi)/Math.max(1,hi-lo))+'%';roll.append(line);}b.append(roll)}else b.textContent='–';row.append(b);}board.append(row);
  }
  info.replaceChildren(el('small','ew-kicker',view==='arcade'?'RETO ARCADE':'PISTA SELECCIONADA'),el('h3','',rows.find(p=>p.id===selection)?.name||'Pista'));
  if(view==='arcade'){info.append(el('p','','Melodía principal sugerida: '+(rows.find(p=>p.id===principal)?.name||'Por seleccionar')+'. Las notas asignadas se reservan al jugador y no alteran la partitura original.'),editArcade);edit.hidden=true;}
  else{info.append(el('p','','Compás '+(optionalPickup?measure:measure+1)+' · '+(rows.find(p=>p.id===selection)?.notes||0)+' notas en la pista'),el('p','ew-hint','Selecciona una pista y un compás. Edita sus notas sin modificar las demás.' ));edit.hidden=false;}
  tabArcade.hidden=!root.PracticaVoiceTrack.candidate(xml);addTrackBtn.hidden=view==='arcade';
  und.disabled=!undo.length;red.disabled=!redo.length;save.disabled=busy||typeof options.onSave!=='function'||!parsed.tracks?.some(t=>t.notes?.length);save.setAttribute('aria-label',options.saveLabel||'Guardar copia');save.title=parsed.emptyDraft?'Añade alguna nota antes de guardar.':(options.saveLabel||'Guardar copia');save.textContent='Guardar';
 }
 function checkpointDocument(part=null,partDirty=false){
  if(checkpointSuspended||!draftHandle||(!dirty&&!partDirty))return;
  try{const combined=partDirty&&part?.xml?merge(xml,selection,part.xml):xml;draftHandle.checkpoint({xml:setTitle(combined,name.value.trim()||'Partitura'),title:name.value.trim(),measure:part?.measure??measure,staff:part?.staff||1,track:selection,view:part?.view},v=>current?.message(v,true));}catch(e){current?.message('No se pudo guardar el borrador automático. Exporta una copia.',true);}
 }
 async function refresh(next){if(next===xml)return;const p=await readDraft(next);remember();xml=next;parsed=p;overviewCache=null;dirty=true;checkpointDocument();message('Cambios en el borrador. Guarda la obra completa cuando termines.');}
 function reopen(){childOpen=false;if(!closing&&!dlg.open){draw();dlg.showModal()}}

 // Read the conductor map from all parts, even if the selected part is silent.
 function tempoPlan(d,timeline,visit){
  const rows=timeline.measures.map(s=>({at:s.start}));
  return draftTempi(xml,{d,rows,end:timeline.total},visit);
 }
 let tempoSource,tempoList;
 function tempoMarks(timeline){
  if(tempoSource===xml)return tempoList;
  const list=[];
  tempoPlan(cachedDocument(),timeline,({node,...mark})=>list.push(mark));
  tempoSource=xml;tempoList=list;
  return list;
 }
 async function editTempoDirect(edit,timeline,local,focus){
  if(busy||transitioning)throw Error('El editor está ocupado.');
  busy=true;
  try{
   await commitCurrent();
   const d=parse(xml),api=root.PulsoPianoEditor,found=[];
   tempoPlan(d,timeline,t=>{if(closeTime(t.beat,edit.beat))found.push(t);});
   let next;
   if(found.length){
    // Update every existing copy at this exact beat. Keep invisible sound
    // directives invisible, and never multiply visible metronome marks.
    const visible=found.find(t=>t.explicit)||found[0];
    for(const t of found){
     if(t.explicit||t===visible){
      api.applyTempo({node:t.node.parentNode,expected:1,tempoMarks:[{at:0,node:t.node}]},edit.rate,0,edit.unit,edit.dots,t===visible?edit.tempoText:undefined);
     }else (t.node.localName==='sound'?t.node:child(t.node,'sound')).setAttribute('tempo',String(edit.bpm));
    }
    next=serialize(d);
   }else{
    const part=api.parse(local,api.editorMode(local));
    api.applyTempo(part.measure(edit.index),edit.rate,edit.tick,edit.unit,edit.dots,edit.tempoText);
    next=merge(xml,selection,api.serialize(part));
   }
   const projected=project(next,selection);
   api.editorMode(projected,options.tempoChoices||[]);
   await refresh(next);
   current.replaceMeasurePart(projected,focus);
   current.message('Tempo actualizado en todas las pistas.');
  }finally{busy=false;}
 }
 function guidePartId(){cachedDocument();if(cachedGuide!==undefined)return cachedGuide;const built=currentParts().find(p=>/^PraticaArcadeMelody\d*$/.test(p.id)&&p.name==='Melodía Arcade');if(built)return cachedGuide=built.id;try{const cfg=root.PracticaVoiceTrack.readMetadata(xml,parsed);if(cfg&&cfg.kind!=='source')return cachedGuide=root.PracticaVoiceTrack.choices(parsed).find(r=>r.id===cfg.trackId)?.t.xmlPart||null;}catch{}return cachedGuide=null;}
 function rollTrackIds(){const guide=guidePartId();return currentParts().filter(p=>p.id!==guide).map(p=>p.id);}
 function toggleRollTrack(id){if(id===selection||!rollTrackIds().includes(id))return;rollTracks.has(id)?rollTracks.delete(id):rollTracks.add(id);}
 function setRollTracks(all){rollTracks.clear();for(const id of all?rollTrackIds():[])rollTracks.add(id);}
 // Unpitched parts live outside parsed.tracks. Use the same kit and drum
 // numbers as the player, never the display position of an unpitched note.
 function drumTracks(id){return (parsed.playbackOnlyTracks||[]).filter(t=>t.xmlPart===id&&t.percussion);}
 function referenceNotes(id){
  const tracks=parsed.tracks.filter(t=>t.xmlPart===id&&!t.compositeTrack&&!t.pianoHand&&!t.reduction);
  return [...tracks,...drumTracks(id)].flatMap(t=>(t.notes||[]).filter(n=>Number.isInteger(n.midi)).map(n=>{
   const percussion=!!(n.percussion||t.percussion),pitch=percussion?0:(root.PulsoScanBridge?.sourceTranspose?.(parsed,t)??t.transpose??0);
   return {...n,partId:id,xmlPart:id,staff:1,voice:t.xmlVoice,voiceKey:t.sourceTrackId,sourceKey:n.sourceEventId,
    sourceBeat:n.beat,writtenMidi:n.midi,midi:n.midi+pitch,writtenDuration:n.duration,end:n.beat+n.duration,writtenEnd:n.beat+n.duration,
    velocity:n.playback?.velocity??(percussion?79:88),percussion,timbre:root.PracticaEnsemble?.noteTimbre(n,t)||(percussion?'drums':t.soundInstrument||'piano')};
  }));
 }
 function rollPlayback(enabled){
  const api=root.PulsoPianoEditor,out=[];
  for(const id of rollTrackIds()){
   if(id===selection||(enabled&&!enabled.has(id)))continue;
   if(drumTracks(id).length){out.push(...referenceNotes(id));continue;}
   const part=currentProjection(id);
   try{const m=api.parse(part,{mono:!api.candidate(part),measureOnly:true}),audio=api.draftPlayback(m);out.push(...audio.notes.map(n=>({...n,partId:id,timbre:n.timbre||audio.timbre})));}
   catch{throw Error('No se puede reproducir la pista «'+currentParts().find(p=>p.id===id)?.name+'» junto con el borrador. Silénciala para continuar.');}
  }
  return out;
 }
 function trackRows(currentNotes){
  if(!overviewCache){const api=root.PulsoPianoEditor;overviewCache=currentParts().map((part,i)=>{let notes=[],piano=false;if(drumTracks(part.id).length)notes=referenceNotes(part.id);else try{const x=currentProjection(part.id);piano=api.candidate(x);const m=api.parse(x,{mono:!piano,measureOnly:true});notes=api.overviewNoteSpans(api.makeTimeline(m));}catch{notes=parsed.tracks.filter(t=>t.xmlPart===part.id&&!t.compositeTrack&&!t.pianoHand&&!t.reduction).flatMap(t=>t.notes||[]);}return {id:part.id,name:part.name,notes,piano,percussion:drumTracks(part.id).length>0,color:['#3478ed','#925ed7','#e48329','#369c8b','#c2768a'][i%5]};});}
  const guide=guidePartId();return overviewCache.filter(row=>row.id!==guide).flatMap(row=>{const r=row.id===selection?{...row,notes:currentNotes}:row;return r.piano?[{...r,name:r.name+' · D',staff:1,color:'#3478ed',notes:r.notes.filter(n=>n.staff===1)},{...r,name:r.name+' · I',staff:2,color:'#925ed7',notes:r.notes.filter(n=>n.staff===2)}]:[r];});
 }
 async function commitCurrent(){if(!current)return;const snap=current.snapshot();measure=snap.measure;viewState={...snap,track:selection};if(snap.dirty&&snap.xml)await refresh(merge(xml,selection,snap.xml));}
 async function switchPart(id,at=measure,{skipCommit=false,staff=1,fromOverview=false}={}){
  if(transitioning)return;if(id===guidePartId())return;
  if(drumTracks(id).length){current?.message("Percusión · Solo reproducción. Usa los tres puntos para ajustar el volumen o escucharla en solo.");return current;}
  transitioning=true;
  const previous=current?{id:selection,measure,staff:current.snapshot().staff}:null;
  try{if(!skipCommit)await commitCurrent();const api=root.PulsoPianoEditor,part=currentProjection(id);let mode;try{mode=api.editorMode(part,options.tempoChoices||[]);}catch(e){throw Error('Esta pista tiene elementos que no se pueden editar con seguridad: '+e.message);}
   if(current){current.handover();current=null;}else if(dlg.open){childOpen=true;dlg.close('edit');}
   selection=id;measure=Math.max(0,Math.min(currentParts().find(p=>p.id===id).count-1,at));childOpen=true;
   const context={id,trackMix,trackClipboard,projectTrack:v=>currentProjection(v),
    saveMix:()=>{const next=root.PracticaSongMix.write(xml,trackMix);if(next!==xml){remember();xml=next;dirty=true;checkpointDocument(current?.snapshot(),true);}},
    transfer,rename,unmappedDrums:enabled=>(parsed.playbackOnlyTracks||[]).some(t=>t.percussion&&enabled.has(t.xmlPart)&&t.notes.some(n=>!Number.isInteger(n.midi))),partNames:currentParts, name:currentParts().find(p=>p.id===id)?.name,rows:trackRows,playback:rollPlayback,playbackXml:local=>merge(xml,id,local),isTrackVisible:v=>v===selection||rollTracks.has(v),toggleTrack:toggleRollTrack,setTracks:setRollTracks,allTracksVisible:()=>rollTrackIds().every(v=>v===selection||rollTracks.has(v)),dirty:()=>dirty,checkpoint:checkpointDocument,discardDraft:()=>draftHandle?.clear(),canUndo:()=>undo.length>0,canRedo:()=>redo.length>0,
    setTitle:v=>{if(v.trim()){name.value=v.trim();dirty=true;}},canExportNative:!!options.onExportNative,canExportHtml:!!options.onExportHtml,exportDocument:exportDocumentDirect,selectTrack:(v,m,staff)=>switchPart(v,m,{staff,fromOverview:true}).catch(e=>current?.message(e.message,true)),addTrack:addInstrumentDirect,removeTrack:removeInstrumentDirect,duplicateTrack:duplicateInstrumentDirect,editInstrument:editInstrumentDirect,moveTrack:moveInstrumentDirect,exercise:options.onSave?exerciseDirect:null,practice:options.practice,saveAs:options.onSave?saveAsDirect:null,unfoldCopy:options.onSave?unfoldCopyDirect:null,revision:()=>xml,navigationState:currentNavigation,navigationEdit:editNavigationDirect,notationEdit:editNotationDirect,tempoMarks,tempoEdit:editTempoDirect,signatureEdit:editSignatureDirect,addMeasure:addMeasureDirect,hasMeasureClipboard:()=>!!measureClipboard,measureOps:async (m,range,directKind)=>{if(busy||transitioning)return;busy=true;const host=current?.element;if(host)host.dataset.saving='true';try{await commitCurrent();measure=m;busy=false;if(host)delete host.dataset.saving;openMeasureOps(range,directKind);}catch(e){current?.message(e.message,true);}finally{busy=false;if(host)delete host.dataset.saving;}},undo:()=>swapDirect(undo,redo),redo:()=>swapDirect(redo,undo),arcade:arcadeDirect};
   current=api.open({xml:part,...mode,tempoChoices:options.tempoChoices||[],partDraft:true,partLabel:context.name,initialMeasure:measure,recoveryRecord:!viewState&&options.recoveryRecord?.track===id?options.recoveryRecord:null,initialStaff:staff,durationPreference:viewState||options.durationPreference,initialTitle:name.value,commonMeterTempo:true,fixedMeasureCount:true,workspace:context,keepOpenAfterSave:options.keepOpenAfterSave!==false,saveLabel:options.saveLabel||'Guardar copia',onSave:async v=>{if(current?.snapshot().dirty)await refresh(merge(xml,id,v.xml));await saveDocument();},onSaveFile:options.onSaveFile?async()=>{await commitCurrent();return options.onSaveFile({xml:root.PracticaScoreFiles?.finalizePickup?.(xml)||xml,title:name.value});}:undefined,onClose:reason=>{if(current?.element?.isConnected)return;current=null;childOpen=false;closing=true;draftHandle?.detach();dlg.remove();options.onClose?.(reason);}});
   if(viewState){current.restore({...viewState,sameTrack:selection===viewState.track});if(at!==viewState.measure){if(fromOverview)current.seekFromOverview(measure);else current.seek(measure);}}
   if(status.textContent)current.message(status.textContent);
   return current;
  }catch(e){if(current)current.message(e.message,true);else{message(e.message);childOpen=false;for(const el of doc().querySelectorAll('.pse-piano-dialog:not([open])'))el.remove();if(previous&&previous.id!==id){transitioning=false;try{await switchPart(previous.id,previous.measure,{skipCommit:true,staff:previous.staff});current?.message(e.message,true);return current;}catch{}}if(previous){const preserved=xml;dlg.remove();return openProtected({...options,xml:preserved},e);}throw e;}}finally{transitioning=false;}
 }
 // Run shared key/meter changes through one workspace undo transaction.
 async function editSignatureDirect(edit,focus){
  if(busy||transitioning)throw Error('El editor está ocupado.');busy=true;
  const host=current?.element;if(host)host.dataset.saving='true';
  try{
   await commitCurrent();
   const next=editEnsembleSignature(xml,{...edit,partId:selection});
   const projected=project(next,selection);root.PulsoPianoEditor.editorMode(projected,options.tempoChoices||[]);
   const checked=await readDraft(next);
   try{root.PracticaVoiceTrack.readMetadata(next,checked);}catch{throw Error('Este cambio desplazaría una melodía Arcade ya vinculada. Revisa primero su configuración.');}
   await refresh(next);current?.replaceMeasurePart(projected,focus);current?.message('Cambio de tonalidad o compás aplicado.');
  }finally{busy=false;if(host)delete host.dataset.saving;}
 }
 // Barline and system layout edits must be applied to every synchronized part.
 async function editNotationDirect(edit,focus){
  if(busy||transitioning)throw Error('El editor está ocupado.');busy=true;
  const host=current?.element;if(host)host.dataset.saving='true';
  try{await commitCurrent();const api=root.PulsoPianoEditor,next=['repeat','volta','remove-navigation'].includes(edit.kind)?root.PracticaNavigationEdit.edit(xml,edit.kind==='remove-navigation'?{removeId:edit.removeId}:edit):api.editWrittenBoundary(xml,edit);
   const projected=project(next,selection);api.editorMode(projected,options.tempoChoices||[]);await refresh(next);current?.replaceMeasurePart(projected,focus);current?.message('Marca de partitura actualizada.');
  }finally{busy=false;if(host)delete host.dataset.saving;}
 }
 async function editNavigationDirect(edit,focus){if(busy||transitioning)throw Error('El editor está ocupado.');await commitCurrent();const api=root.PracticaNavigationEdit;if(!api)throw Error('No se pudo cargar el editor de marcas.');const next=api.edit(xml,edit);const projected=project(next,selection);root.PulsoPianoEditor.editorMode(projected,options.tempoChoices||[]);await refresh(next);current?.replaceMeasurePart(projected,focus);current?.message('Marcas de navegación actualizadas.');}
 async function exportDocumentDirect(type){await commitCurrent();const internal=setTitle(root.PulsoPianoEditor.fillScoreRests(root.PracticaScoreFiles?.finalizePickup?.(xml)||xml),name.value.trim()||'Partitura'),final=root.PracticaWrittenHarmony?.stripAutoPedal(internal)||internal,title=name.value.trim()||'Partitura';if(type==='html'){await options.onExportHtml?.({xml:final,title});return;}if(type==='mscz'||type==='pdf'){const data=nativeSession?await nativeSession.exportFile(type,xml,title,final,options.onExportNative,msg=>current?current.message(msg):message(msg)):await options.onExportNative?.({xml:final,title});if(data){const u=URL.createObjectURL(data),a=el('a');a.href=u;a.download=title+'.'+type;a.click();setTimeout(()=>URL.revokeObjectURL(u),20000);}return;}const u=URL.createObjectURL(new Blob([final],{type:'application/vnd.recordare.musicxml+xml'})),a=el('a');a.href=u;a.download=title+'.musicxml';a.click();setTimeout(()=>URL.revokeObjectURL(u),20000);}
 async function saveDocument(){if(!options.onSave)throw Error('No hay destino para guardar la obra.');const final=setTitle(root.PulsoPianoEditor.fillScoreRests(root.PracticaScoreFiles?.finalizePickup?.(xml)||xml),name.value.trim()||'Partitura');try{root.PracticaVoiceTrack.readMetadata(final,parsed)}catch{throw Error('Revisa la configuración Arcade antes de guardar: se han editado notas asignadas.');}await options.onSave({xml:final,title:name.value.trim(),nativeCopy:await nativeSession?.edited(xml,name.value.trim()),piano:true});dirty=false;await draftHandle?.saved();}
 async function exerciseDirect(title,start,end){
  if(busy||transitioning)throw Error('Espera a que termine la edición.');
  await commitCurrent();
  return saveExercise(xml,title,start,end,options.onSave);
 }
 async function saveAsDirect(title){if(!options.onSave)throw Error('No hay destino para guardar la copia.');await commitCurrent();const final=setTitle(root.PulsoPianoEditor.fillScoreRests(root.PracticaScoreFiles?.finalizePickup?.(xml)||xml),title);try{root.PracticaVoiceTrack.readMetadata(final,parsed)}catch{throw Error('Revisa la configuración Arcade antes de guardar la copia.');}await options.onSave({xml:final,title,nativeCopy:await nativeSession?.edited(xml,title),piano:true,saveAs:true});}
 async function unfoldCopyDirect(title,progress){if(busy||transitioning)throw Error('Espera a que termine la edición actual.');if(!options.onSave)throw Error('No hay destino para guardar la copia.');busy=true;
  try{await commitCurrent();const source=setTitle(root.PulsoPianoEditor.fillScoreRests(root.PracticaScoreFiles?.finalizePickup?.(xml)||xml),name.value.trim()||'Partitura');const value=await prepareUnfoldedCopy(source,title,progress);progress('Guardando una copia independiente en el repertorio…');await options.onSave(value);return value.measures;}finally{busy=false;}
 }

 async function rename(id,label){
  if(busy||transitioning||!label.trim())return;
  await commitCurrent();
  const d=parse(xml),part=kids(child(d.documentElement,'part-list'),'score-part').find(p=>p.getAttribute('id')===id);
  if(!part||!child(part,'part-name'))throw Error('Esta pista no admite un cambio de nombre.');
  child(part,'part-name').textContent=label.trim();
  await refresh(serialize(d));await switchPart(selection,measure,{skipCommit:true,staff:current.snapshot().staff});
 }
 // Build both projections off-document. Commit one history entry only after validating both.
 async function transfer(target,build){
  if(busy||transitioning||!rollTrackIds().includes(target)||target===selection)throw Error('Destino no disponible.');
  await commitCurrent();
  const changes=build(project(xml,target));
  let next=merge(xml,target,changes.destination);
  if(changes.source)next=merge(next,selection,changes.source);
  const check=await readDraft(next);
  root.PracticaVoiceTrack.readMetadata(next,check);
  await refresh(next);
  await switchPart(target,changes.at??measure,{skipCommit:true,staff:changes.staff});
 }
 async function duplicateInstrumentDirect(target=selection){if(busy||transitioning)return;try{await commitCurrent();if(target===guidePartId())throw Error('No se puede duplicar la pista Arcade.');const next=duplicateTrack(xml,target);
  const levels=new Map(trackMix);levels.master=trackMix.master;
  for(const staff of [1,2])levels.set(JSON.stringify([next.id,staff]),{...trackMix.get(JSON.stringify([target,staff]))});
  await refresh(root.PracticaSongMix.write(next.xml,levels));
  for(const [k,v] of levels)trackMix.set(k,v);
  await switchPart(next.id,measure,{skipCommit:true});current?.message(next.name+' añadida.');}catch(e){current?.message(e.message,true);}}
 async function editInstrumentDirect(target=selection){if(busy||transitioning)return;try{if(target===guidePartId())throw Error('No se puede cambiar el instrumento de la pista Arcade.');const label=currentParts().find(p=>p.id===target)?.name,instrument=await chooseInstrument({editing:true,currentName:label});if(!instrument)return;await commitCurrent();const next=editTrackInstrument(xml,target,instrument),nextParsed=await readDraft(next.xml);try{root.PracticaVoiceTrack.readMetadata(next.xml,nextParsed)}catch{throw Error('El cambio no conserva las asignaciones Arcade. Revisa primero su melodía.');}await refresh(next.xml);await switchPart(target,measure,{skipCommit:true});current?.message('Instrumento cambiado a '+next.name+'.');}catch(e){current?.message(e.message,true);}}
 async function moveInstrumentDirect(id,step){
  if(busy||transitioning)return;
  try{
   await commitCurrent();const doc=parse(xml);placeInstrument(doc,id,step);
   const next=serialize(doc);if(next===xml)return;
   await refresh(next);await switchPart(selection,measure,{skipCommit:true});current?.message('Orden actualizado.');
  }catch(e){current?.message(e.message,true);}
 }
 async function addInstrumentDirect(){if(busy||transitioning)return;try{const instrument=await chooseInstrument();if(!instrument)return;await commitCurrent();const next=addTrack(xml,instrument,parsed);await refresh(next.xml);await switchPart(next.id,measure,{skipCommit:true});current?.message(next.name+' añadido.');}catch(e){current?.message(e.message,true);}}
 async function removeInstrumentDirect(target=selection){if(busy||transitioning)return;const rows=currentParts();if(rollTrackIds().length<=1){current?.message('Conserva al menos una pista musical.',true);return;}const label=rows.find(p=>p.id===target)?.name;if(!root.confirm('¿Eliminar la pista «'+label+'»? Podrás deshacerlo.'))return;
  try{await commitCurrent();const d=parse(xml);const p=kids(d.documentElement,'part').find(z=>z.getAttribute('id')===target),sp=kids(child(d.documentElement,'part-list'),'score-part').find(z=>z.getAttribute('id')===target);if(!p||!sp)throw Error('La pista no está disponible.');let cfg=null;try{cfg=root.PracticaVoiceTrack.readMetadata(xml,parsed)}catch{}if(cfg&&parsed.tracks[root.PracticaVoiceTrack.principalIndex(parsed)]?.xmlPart===target)throw Error('La pista está asignada a Arcade. Cambia primero su configuración.');p.remove();sp.remove();await refresh(serialize(d));await switchPart(target===selection?rollTrackIds()[0]:selection,measure,{skipCommit:true});}catch(e){current?.message(e.message,true);}}
 async function addMeasureDirect(count=1){if(busy||transitioning)return;busy=true;try{await commitCurrent();synchronizedMeasureParts(xml);const api=root.PulsoPianoEditor,d=parse(xml),rows=currentParts(),start=rows[0].count;
 if(!Number.isInteger(count)||count<1||start+count>512)throw Error('El editor admite hasta 512 compases.');
 for(const row of rows){const model=measurePartModel(xml,row.id);api.appendMeasure(model,count);const next=api.parse(api.serialize(model),{mono:model.kind==='mono-roll',measureOnly:true});root.PracticaVoiceTrack.replaceVoice({doc:d,id:row.id},next.part);}
 const next=serialize(d);synchronizedMeasureParts(next);await refresh(next);await switchPart(selection,start,{skipCommit:true});}catch(e){current?.message(e.message,true);}finally{busy=false;}}
 async function swapDirect(from,to){if(!from.length||busy||transitioning)return;busy=true;checkpointSuspended=true;const lockedEditor=current?.element;if(lockedEditor)lockedEditor.dataset.saving='true';
  const old={xml,parsed,overviewCache,dirty,measure,page,from:[...from],to:[...to]};
  try{const snap=current?.snapshot();if(snap?.dirty&&snap.xml){xml=merge(xml,selection,snap.xml);parsed=await readDraft(xml);}const next=from.at(-1),nextParsed=await readDraft(next),rows=partsOf(next),same=rows.some(p=>p.id===selection);
   pushDocumentHistory(to,xml);from.pop();xml=next;parsed=nextParsed;overviewCache=null;
   if(root.PracticaSongMix){const saved=root.PracticaSongMix.read(xml);trackMix.clear();trackMix.master=saved.master;for(const [k,v] of saved)trackMix.set(k,v)}
   dirty=true;measure=Math.min(measure,rows[0].count-1);page=Math.floor(measure/8);
   if(current&&same){current.replaceMeasurePart(project(xml,selection),measure);current.message('Cambio restaurado.');}
   else await switchPart(same?selection:rows[0].id,measure,{skipCommit:true});checkpointSuspended=false;checkpointDocument(current?.snapshot(),false);
  }catch(e){({xml,parsed,overviewCache,dirty,measure,page}=old);from.splice(0,from.length,...old.from);to.splice(0,to.length,...old.to);current?.message(e.message,true);}finally{checkpointSuspended=false;if(lockedEditor)delete lockedEditor.dataset.saving;busy=false;}
 }
 async function arcadeDirect(){try{await commitCurrent();let draft=root.PracticaScoreFiles?.finalizePickup?.(xml)||xml;try{root.PracticaVoiceTrack.readMetadata(xml,parsed)}catch{if(!root.confirm('La edición cambió notas asignadas a Arcade. ¿Volver a elegir la melodía sin conservar las asignaciones antiguas?'))return;const d=parse(xml);for(const n of d.querySelectorAll('miscellaneous-field[name="practica-arcade-principal-v1"]'))n.remove();draft=serialize(d);}current.handover();current=null;await root.PulsoScanBridge.openVoiceEditor(draft,{initialTitle:name.value,saveLabel:'Aplicar configuración Arcade',onSave:async v=>refresh(v.xml),onClose:()=>switchPart(selection,measure,{skipCommit:true})});}catch(e){if(current)current.message(e.message,true);else switchPart(selection,measure,{skipCommit:true});}}
 async function editPart(){if(busy)return;stopPreview();try{let cfg=null;try{cfg=root.PracticaVoiceTrack.readMetadata(xml,parsed)}catch{}const guide=cfg&&cfg.kind!=='source'&&root.PracticaVoiceTrack.choices(parsed).find(r=>r.id===cfg.trackId);if(guide?.t.xmlPart===selection)return arcade();const part=project(xml,selection),id=selection;
  const mode=root.PulsoPianoEditor.editorMode(part,options.tempoChoices||[]);
  childOpen=true;dlg.close('edit');root.PulsoPianoEditor.open({xml:part,...mode,partDraft:true,partLabel:currentParts().find(p=>p.id===id)?.name,initialMeasure:measure,initialTitle:name.value,commonMeterTempo:true,fixedMeasureCount:true,saveLabel:'Aplicar',onSave:async v=>refresh(merge(xml,id,v.xml)),onClose:reopen});
 }catch(e){reopen();message(e.message)}}
 async function arcade(){if(busy)return;stopPreview();try{let draft=root.PracticaScoreFiles?.finalizePickup?.(xml)||xml;try{root.PracticaVoiceTrack.readMetadata(xml,parsed)}catch{if(!root.confirm('La edición cambió notas asignadas a Arcade. ¿Volver a elegir la melodía sin conservar las asignaciones antiguas?'))return;const d=parse(xml);for(const n of d.querySelectorAll('miscellaneous-field[name="practica-arcade-principal-v1"]'))n.remove();draft=serialize(d);}
 childOpen=true;dlg.close('edit');await root.PulsoScanBridge.openVoiceEditor(draft,{initialTitle:name.value,saveLabel:'Aplicar configuración Arcade',onSave:async v=>refresh(v.xml),onClose:reopen});}catch(e){reopen();message(e.message)}}
 async function persist(){if(busy||!options.onSave)return;try{busy=true;dlg.dataset.saving='true';save.disabled=true;const finished=root.PracticaScoreFiles?.finalizePickup?.(xml)||xml,final=setTitle(finished,name.value.trim()||'Partitura');try{root.PracticaVoiceTrack.readMetadata(final,parsed)}catch{throw Error('Revisa la configuración Arcade antes de guardar: se han editado notas asignadas.');}await options.onSave({xml:final,title:name.value.trim(),nativeCopy:await nativeSession?.edited(xml,name.value.trim()),piano:true});dirty=false;if(options.keepOpenAfterSave!==false){await draftHandle?.saved();message('Guardado correctamente.');root.PracticaEditorRecovery?.savedNotice(dlg);}else{await draftHandle?.clear();closing=true;dlg.close('saved');}}catch(e){message(e.message)}finally{busy=false;delete dlg.dataset.saving;save.disabled=false}}
 function cancel(){if(busy)return;if(dirty&&!root.confirm('¿Cerrar sin guardar los cambios del documento?'))return;closing=true;draftHandle?.clear();dlg.close('cancel');}
 for(const type of ['pointerdown','click','keydown','beforeinput','input','change'])dlg.addEventListener(type,e=>{if(dlg.dataset.saving==='true'){e.preventDefault();e.stopImmediatePropagation();}},true);dlg.addEventListener('cancel',e=>{e.preventDefault();cancel()});dlg.addEventListener('close',()=>{if(childOpen||dlg.open)return;stopPreview();draftHandle?.detach();dlg.remove();options.onClose?.(dlg.returnValue)});
 // Prefer the requested editable source track. A leading percussion,
 // grace-note or other protected part must not send the whole score to the
 // old paged interface. Keep those tracks as visual references.
 const candidates=currentParts().filter(p=>p.id!==guidePartId()).sort((a,b)=>(a.id===selection?-1:b.id===selection?1:0));
 let first=null,lastError=null;
 for(const row of candidates){if(drumTracks(row.id).length)continue;try{root.PulsoPianoEditor.editorMode(currentProjection(row.id),options.tempoChoices||[]);first=row.id;break;}catch(e){lastError=e;}}
 if(!first){dlg.remove();return openProtected({...options,xml},lastError);}
 try{await switchPart(first,measure,{skipCommit:true,staff:options.initialStaff||1});return current;}
 catch(e){dlg.remove();return openProtected({...options,xml},e);}
}
root.PracticaEditorWorkspace=Object.freeze({saveExercise,readDraft,prepareUnfoldedCopy,addTrack,duplicateTrack,editTrackInstrument,chooseInstrument,setTitle,TRACK_INSTRUMENTS,open,hasParts,partsOf,project,merge,partMeter,copyEnsembleMeasures,editEnsembleMeasures,editEnsembleSignature});
})(globalThis);
