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
const META='practica-arcade-principal-v1',MAX_CUTS=30000;
function trackId(t,index=0){return t.sourceTrackId||(t.xmlPart?JSON.stringify(['xml',t.xmlPart,String(t.xmlStaff||1),String(t.xmlVoice||1)]):Number.isInteger(t.midiTrack)?JSON.stringify(['midi',t.midiTrack,t.midiChannel]):JSON.stringify(['legacy',String(t.name||''),index]));}
function choices(p){return originals(p).map(({t,index})=>({t,index,id:trackId(t,index)}));}
function legacyCustom(p){const i=voiceIndex(p),t=p?.tracks?.[i];return i>=0&&/^PraticaVoice\d*$/.test(t?.xmlPart||'')?i:-1;}
function suggestion(p){
 const rows=choices(p),voice=voiceIndex(p);if(voice>=0)return voice;if(!rows.length)return -1;
 // Prefer an actual Voice, then monophonic solo instruments, then a
 // playable melody from any track. Deterministic and independent of profile.
 const solo=new Set(['voice','flute','piccolo','recorder','ocarina','clarinet','oboe','trumpet','alto-sax','tenor-sax','violin','cello','french-horn','trombone','xylophone','marimba','bassoon']);
 const score=({t})=>{const mono=monophonic(t.notes),avg=t.notes.reduce((n,x)=>n+x.midi,0)/t.notes.length,span=t.notes.reduce((z,n)=>Math.max(z,n.midi),0)-t.notes.reduce((z,n)=>Math.min(z,n.midi),127),attacks=new Set(t.notes.map(n=>Math.round(n.beat*1e5))).size,lyric=t.notes.some(n=>n.lyrics?.some(l=>l.text));
  return (named(t.name)?120:0)+(lyric?80:0)+(mono?60:0)+(solo.has(t.soundInstrument)?25:0)+(t.soundInstrument==='piano'?3:0)+Math.min(12,Math.log2(attacks+1)*2)+Math.min(8,span/4)+Math.max(-8,Math.min(8,(avg-55)/6));};
 return rows.slice().sort((a,b)=>score(b)-score(a)||a.index-b.index)[0].index;
}
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const idOK=v=>typeof v==='string'&&v.length>0&&v.length<=500&&!/[\u0000-\u001f\u007f]/.test(v);
function configShape(v){
 if(!v||v.version!==1||!['source','custom','legacy'].includes(v.kind)||!idOK(v.trackId)||!Array.isArray(v.cuts)||v.cuts.length>MAX_CUTS||v.kind!=='custom'&&v.cuts.length)throw Error('Configuración Arcade no válida.');
 const cuts=v.cuts.map(c=>{
  if(!c||!idOK(c.trackId)||!idOK(c.eventId)||!Number.isInteger(c.midi)||c.midi<0||c.midi>127||![c.start,c.end,c.lo,c.hi].every(finite)||c.start<0||c.end>100000||c.end<=c.start||c.lo<c.start-EPS||c.hi>c.end+EPS||c.hi<=c.lo+EPS)throw Error('Asignación de origen Arcade no válida.');
  return {trackId:c.trackId,eventId:c.eventId,midi:c.midi,start:c.start,end:c.end,lo:c.lo,hi:c.hi};
 });
 return {version:1,kind:v.kind,trackId:v.trackId,cuts};
}
function sourceConfig(p,index,kind='source',cuts=[]){const t=p.tracks[index];if(!t||!choices(p).some(x=>x.index===index))throw Error('Pista principal no disponible.');return configShape({version:1,kind,trackId:trackId(t,index),cuts});}
function eventId(n,t,index,j){return n.sourceEventId||trackId(t,index)+'#'+j;}
// Opt-in only when importing a new document with a clearly named Arcade
// guide. Do not silently reinterpret old stored charts or verified .parc files.
function guideConfig(p,transpose=(_p,t)=>Number(t.transpose)||0){
 const namedArcade=v=>{const x=String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();return x==='arcade'||x==='melodia arcade';};
 const rows=choices(p),layout=(p.layoutInfo||[]).filter(l=>namedArcade(l.name));
 const matches=rows.filter(({t})=>layout.length?layout.length===1&&String(t.xmlPart)===String(layout[0].xmlPart):namedArcade(t.name));
 if(matches.length!==1)return null;const main=matches[0];
 if(!monophonic(main.t.notes)||transpose(p,main.t)!==0||main.t.percussion)return null;
 const cuts=[],byPitch=new Map();for(const g of main.t.notes){const a=byPitch.get(g.midi)||[];a.push(g);byPitch.set(g.midi,a);}for(const a of byPitch.values())a.sort((x,y)=>x.beat-y.beat);
 for(const r of rows){if(r.index===main.index||r.t.percussion)continue;const shift=transpose(p,r.t);
  for(const [j,n] of r.t.notes.entries()){
   const start=n.beat,end=start+n.duration;if(!finite(start)||!finite(end))continue;
   const matches=byPitch.get(n.midi+shift)||[];let low=0,high=matches.length;while(low<high){const mid=(low+high)>>1,g=matches[mid];if(g.beat+g.duration<=start+EPS)low=mid+1;else high=mid;}for(let k=low;k<matches.length;k++){const g=matches[k];if(g.beat>=end-EPS)break;const lo=Math.max(start,g.beat),hi=Math.min(end,g.beat+g.duration);
    if(hi>lo+EPS)cuts.push({trackId:r.id,eventId:eventId(n,r.t,r.index,j),midi:n.midi,start,end,lo,hi});
    if(cuts.length>MAX_CUTS)throw Error('La guía Arcade contiene demasiadas coincidencias.');
   }
  }
 }
 return checkedConfig(p,sourceConfig(p,main.index,'custom',cuts));
}

function checkedConfig(p,raw){
 const v=configShape(raw),rows=choices(p),map=new Map(rows.map(r=>[r.id,r]));const main=map.get(v.trackId);
 if(!main)throw Error('No se encuentra la pista principal guardada.');
 if(v.kind!=='source'&&(!monophonic(main.t.notes)||main.t.transpose))throw Error('La melodía personalizada no es una única voz en tono real.');
 const events=new Map();for(const r of rows)for(let j=0;j<r.t.notes.length;j++){const n=r.t.notes[j];events.set(r.id+'\u0001'+eventId(n,r.t,r.index,j),n);}
 for(const c of v.cuts){const n=events.get(c.trackId+'\u0001'+c.eventId);if(c.trackId===v.trackId||!n||n.midi!==c.midi||Math.abs(n.beat-c.start)>EPS||Math.abs(n.beat+n.duration-c.end)>EPS)throw Error('No se encuentra una nota asignada al origen de la melodía.');}
 return v;
}
function currentConfig(p){
 if(p?.arcadePrincipal){try{return checkedConfig(p,p.arcadePrincipal);}catch(e){if(!p.navigation)throw e;}}
 if(p?.navigation&&p.arcadePrincipal)return configShape(p.arcadePrincipal); // cuts validated before unfolding; mapped by written positions below.
 const i=suggestion(p);return i>=0?sourceConfig(p,i,i===legacyCustom(p)?'legacy':'source'):null;
}
function principalIndex(p){const v=currentConfig(p);return v?choices(p).find(r=>r.id===v.trackId)?.index??-1:-1;}
function referenceIndex(p){try{const v=currentConfig(p);return v&&v.kind!=='source'?principalIndex(p):-1;}catch{return legacyCustom(p);}}
function issue(p){if(!requiresVoice(p))return '';try{return principalIndex(p)>=0?'':'No hay una pista melódica compatible para Arcade.';}catch{return 'No se pudo verificar la melodía Arcade guardada. Edita su configuración antes de jugar.';}}
function readMetadata(xmlText,p){
 const doc=parseDoc(xmlText),fields=Array.from(doc.querySelectorAll('miscellaneous-field')).filter(n=>n.getAttribute('name')===META);
 if(!fields.length)return null;if(fields.length!==1)throw Error('La partitura contiene varias configuraciones Arcade.');
 if(fields[0].textContent.length>8*1024*1024)throw Error('Configuración Arcade demasiado extensa.');
 return checkedConfig(p,JSON.parse(fields[0].textContent));
}
function putMetadata(model,config){
 const doc=model.doc,r=doc.documentElement;
 for(const n of Array.from(doc.querySelectorAll('miscellaneous-field')).filter(n=>n.getAttribute('name')===META))n.remove();
 let identification=child(r,'identification');if(!identification){identification=elem(doc,'identification');r.insertBefore(identification,kids(r).find(n=>['defaults','credit','part-list','part'].includes(n.localName))||null);}
 let misc=child(identification,'miscellaneous');if(!misc)misc=append(identification,'miscellaneous');
 const field=append(misc,'miscellaneous-field',JSON.stringify(configShape(config)));field.setAttribute('name',META);
 return xml(doc);
}
function retainCuts(cuts,lo,hi){return cuts.flatMap(c=>c.hi<=lo+EPS||c.lo>=hi-EPS?[{...c}]:[...(c.lo<lo-EPS?[{...c,hi:lo}]:[]),...(c.hi>hi+EPS?[{...c,lo:hi}]:[])]);}
function copyAssigned(notes,track,index,cuts,lo,hi,transpose=0,keyShift=null){
 const source=track.notes.map((n,j)=>({...n,sourceCut:{trackId:trackId(track,index),eventId:eventId(n,track,index,j),midi:n.midi,start:n.beat,end:n.beat+n.duration},keyFifths:keyShift?keyShift(n.keyFifths,transpose):n.keyFifths}));
 const merged=copyRange(notes,source,lo,hi,transpose),assigned=merged.filter(n=>n.sourceCut&&n.beat>=lo-EPS&&n.beat+n.duration<=hi+EPS).map(n=>({...n.sourceCut,lo:n.beat,hi:n.beat+n.duration}));
 return {notes:merged.map(({sourceCut,...n})=>n),cuts:[...retainCuts(cuts,lo,hi),...assigned]};
}
function cutNote(n,intervals){
 const a=n.beat,z=a+n.duration,all=intervals.map(c=>[Math.max(a,c.lo),Math.min(z,c.hi)]).filter(([l,h])=>h>l+EPS).sort((x,y)=>x[0]-y[0]);if(!all.length)return [n];const out=[];let cursor=a;
 const part=(from,to)=>{if(to<=from+EPS)return;const q={...n,beat:from,duration:to-from};if(n.playback){q.playback={...n.playback};if(Number.isFinite(q.playback.sustainUntil)&&to<z-EPS)q.playback.sustainUntil=Math.min(q.playback.sustainUntil,to);if(to<z-EPS)q.playback.legatoOut=false;}if(from>a+EPS)q.lyrics=undefined;if(from>a+EPS||to<z-EPS)if(n.expr)q.expr={...n.expr,tied:false,legato:false};out.push(q);};
 for(const [l,h] of all){part(cursor,l);cursor=Math.max(cursor,h);}part(cursor,z);return out;
}
// Navigation repeat fragments are mapped through verified written visits.
// We match exact projected note interval where possible; if an unfolded
// tie gets split at a repeat boundary, each matching segment must lie
// inside the original event, and ambiguity is refused.
function projectedCuts(p,c){
 const visits=p.navigation?.route?.visits;if(!Array.isArray(visits)||!visits.length)return [c];
 const segments=[];
 for(const v of visits){const l=Math.max(c.start,v.from),h=Math.min(c.end,v.to);if(h<=l+EPS)continue;
  const from=v.at+l-v.from,to=v.at+h-v.from,lo=v.at+Math.max(l,c.lo)-v.from,hi=v.at+Math.min(h,c.hi)-v.from;
  const prev=segments.at(-1),continuous=prev&&Math.abs(prev.end-from)<EPS&&Math.abs(prev.writtenEnd-l)<EPS;
  if(continuous){prev.end=to;prev.writtenEnd=h;if(hi>lo+EPS){prev.intervals.push({lo,hi});}}else segments.push({start:from,end:to,writtenEnd:h,intervals:hi>lo+EPS?[{lo,hi}]:[]});
 }
 return segments.flatMap(v=>v.intervals.map(i=>({...c,start:v.start,end:v.end,...i})));
}
function cutTracks(p,tracks,config){
 if(!config?.cuts?.length)return tracks;
 const map=new Map();for(const c of config.cuts){const a=map.get(c.trackId)||[];a.push(...projectedCuts(p,c));map.set(c.trackId,a);}
 const ids=new Set(tracks.map((t,i)=>trackId(t,p.tracks.findIndex(x=>x.sourceTrackId&&x.sourceTrackId===t.sourceTrackId)>=0?p.tracks.findIndex(x=>x.sourceTrackId===t.sourceTrackId):i)));
 for(const [id,cuts] of map)if(cuts.length&&!ids.has(id))throw Error('No está disponible una pista de origen asignada a Arcade.');
 return tracks.map(t=>{const index=p.tracks.findIndex(x=>x.sourceTrackId&&x.sourceTrackId===t.sourceTrackId),id=trackId(t,index>=0?index:0),cuts=map.get(id);if(!cuts)return t;
  const byEvent=new Map();
  if(p.navigation){for(const c of cuts){let matches=t.notes.map((n,j)=>({n,j})).filter(({n})=>n.midi===c.midi&&n.beat>=c.start-EPS&&n.beat+n.duration<=c.end+EPS&&n.beat<c.hi-EPS&&n.beat+n.duration>c.lo+EPS);
    if(!matches.length){const exact=t.notes.map((n,j)=>({n,j})).filter(({n})=>n.midi===c.midi&&n.beat<=c.lo+EPS&&n.beat+n.duration>=c.hi-EPS&&Math.abs(n.beat-c.start)<EPS);matches=exact;}
    const ordered=matches.slice().sort((a,b)=>a.n.beat-b.n.beat);
    let coverage=c.lo;for(const {n} of ordered){if(n.beat>coverage+EPS)throw Error('La repetición no conserva el fragmento asignado a Arcade.');coverage=Math.max(coverage,n.beat+n.duration);}
    if(!ordered.length||coverage<c.hi-EPS||ordered.some(({n},j)=>j>0&&n.beat<ordered[j-1].n.beat+ordered[j-1].n.duration-EPS))throw Error('No se pudo asociar sin ambigüedad una asignación Arcade en la repetición.');
    for(const {j} of ordered){const a=byEvent.get(j)||[];a.push(c);byEvent.set(j,a);}
   }
  }else{
   const lookup=new Map(t.notes.map((n,j)=>[eventId(n,t,index,j),j]));for(const c of cuts){const j=lookup.get(c.eventId),n=t.notes[j];if(j===undefined||!n||n.midi!==c.midi||Math.abs(n.beat-c.start)>EPS||Math.abs(n.beat+n.duration-c.end)>EPS)throw Error('No se pudo verificar una asignación Arcade.');const a=byEvent.get(j)||[];a.push(c);byEvent.set(j,a);}
  }
  return {...t,notes:t.notes.flatMap((n,j)=>byEvent.has(j)?cutNote(n,byEvent.get(j)):[n])};
 });
}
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
function info(doc,id){const el=elem(doc,'score-part');el.setAttribute('id',id);append(el,'part-name','Melodía Arcade');const inst=append(el,'score-instrument');inst.setAttribute('id',id+'-I1');append(inst,'instrument-name','Piano');return el;}
function createDraft(xmlText,piece,notes=[]){
 const doc=parseDoc(xmlText),r=doc.documentElement,list=child(r,'part-list');if(!list)throw Error('No hay lista de instrumentos.');
 // A synthetic part never renames or overwrites written instrumental parts.
 const ids=new Set(kids(list,'score-part').map(n=>n.getAttribute('id')));let id='PraticaArcadeMelody';for(let i=2;ids.has(id);i++)id='PraticaArcadeMelody'+i;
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
 const parse=async text=>root.PulsoImport.read(new File([text],'melodia.musicxml',{type:'application/vnd.recordare.musicxml+xml'}));
 const piece=await parse(options.xml),edges=boundaries(piece),sourceRows=choices(piece);
 if(!requiresVoice(piece))throw Error('Este editor está destinado a partituras con varios instrumentos.');
 try{piece.arcadePrincipal=options.principal?checkedConfig(piece,options.principal):readMetadata(options.xml,piece)||undefined;}catch(e){piece.arcadePrincipal=undefined;}
 let selected=currentConfig(piece),oldIndex=selected?.kind!=='source'?principalIndex(piece):-1,main=piece.tracks[oldIndex],model=main?.xmlPart?{doc:parseDoc(options.xml),id:main.xmlPart}:null;
 let notes=main?.notes.map(n=>({...n}))||[],cuts=selected?.kind==='custom'?selected.cuts:[],legacy=selected?.kind==='legacy',custom=!!main,dirty=false,busy=false,activePart=false;
 const d=root.document,n=(tag,text='',cls='')=>{const e=d.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e},button=(text,action,cls='')=>{const b=n('button',text,'pse-button '+cls);b.type='button';b.onclick=action;return b;},label=(text,c)=>{const l=n('label',text,'pse-field');l.append(c);return l;};
 const dlg=n('dialog','','pse-dialog pse-record-dialog pse-four-hands pse-tracks-dialog'),panel=n('div','','pse-record-panel pse-tracks-panel'),heading=n('h2','Editar melodía Arcade'),message=n('p','','pse-message'),title=n('input'),principal=n('select'),source=n('select'),first=n('select'),last=n('select'),count=n('p','','pse-copy'),actions=n('div','','pse-record-actions'),customFields=n('div','','pse-fields');
 dlg.setAttribute('aria-label','Editor multiinstrumental');message.setAttribute('role','status');title.maxLength=90;title.value=options.initialTitle||piece.title||'Partitura';title.oninput=()=>{dirty=true;};
 const sources=sourceRows.filter(({index})=>index!==oldIndex);
 for(const {t,index,id} of sources){const o=n('option',t.name);o.value=id;principal.append(o);const copyOption=n('option',t.name);copyOption.value=String(index);source.append(copyOption);}
 const customOption=n('option','Melodía personalizada');customOption.value='custom';principal.append(customOption);principal.value=custom?'custom':selected?.trackId||sources[0]?.id;
 const initialIndex=options.initialTrackId?sources.find(x=>x.id===options.initialTrackId)?.index:sourceRows.find(x=>x.id===selected?.trackId)?.index;if(initialIndex!=null&&sources.some(x=>x.index===initialIndex))source.value=String(initialIndex);
 for(let i=0;i<edges.length-1;i++){for(const s of [first,last]){const o=n('option','Compás '+(i+1));o.value=String(i);s.append(o);}}last.value=String(edges.length-2);
 const status=text=>{message.textContent=text;},update=()=>{customFields.hidden=!custom;count.textContent=custom?notes.length+' notas · '+(edges.length-1)+' compases · '+cuts.length+' fragmentos asignados al piano':'Se tocará la melodía superior de la pista elegida.';save.disabled=busy||custom&&!notes.length;exportBtn.disabled=busy||custom&&!notes.length;edit.disabled=busy||!root.PulsoPianoEditor;renderWorkspace();};
 const chosen=()=>piece.tracks[Number(source.value)];
 const transpose=t=>options.transpose?options.transpose(piece,t):Number.isInteger(t.transpose)?t.transpose:0;
 function range(whole=false){const from=whole?0:Number(first.value),to=whole?edges.length-2:Number(last.value);if(from>to)throw Error('El primer compás debe ser anterior al último.');return [edges[from],edges[to+1]];}
 function ensureModel(){if(!model)model=createDraft(options.xml,piece);}
 principal.onchange=()=>{custom=principal.value==='custom';dirty=true;if(custom)ensureModel();update();};
 const copy=(whole=false,single=null)=>{if(busy)return;try{
  const tr=chosen(),index=Number(source.value);if(!tr?.notes?.length)throw Error('Elige una pista con notas.');
  const [lo,hi]=single?[single.note.beat,single.note.beat+single.note.duration]:range(whole);
  if(notes.some(n=>n.beat<hi-EPS&&n.beat+n.duration>lo+EPS)&&!root.confirm(single?'¿Sustituir la melodía en la duración de esta nota? Se conservará lo demás.':whole?'¿Sustituir la melodía personalizada por esta pista? Las asignaciones anteriores se reemplazarán.':'¿Sustituir solo estos compases y sus asignaciones de origen?'))return;
  ensureModel();const copySource=single?{...tr,notes:[{...single.note,sourceEventId:eventId(single.note,tr,index,single.j)}]}:tr;const next=copyAssigned(notes,copySource,index,cuts,lo,hi,transpose(tr),options.keyShift);
  const part=generatedPart(model.doc,piece,next.notes,model.id);replaceVoice(model,part);notes=next.notes;cuts=next.cuts;legacy=false;dirty=true;update();status('Fragmentos copiados. Solo sus notas de origen (no la pista completa) se reservan al piano en Arcade.');
 }catch(e){status(e.message||'No se pudo copiar.');}};
 const restore=button('Restaurar acompañamiento de estos compases',()=>{if(busy)return;try{const [lo,hi]=range();if(!root.confirm('¿Devolver al acompañamiento los fragmentos de origen de estos compases? La melodía personalizada se conservará.'))return;cuts=retainCuts(cuts,lo,hi);legacy=false;dirty=true;update();status('Se restauraron las notas asignadas al acompañamiento de Arcade.');}catch(e){status(e.message);}});
 const edit=button('Editar notas de la melodía',()=>{if(busy||activePart)return;try{
  ensureModel();const draft=project(model);
  const checked=root.PulsoPianoEditor.parse(draft,{mono:true});
  activePart=true;dlg.close('edit');
  root.PulsoPianoEditor.open({xml:draft,mono:true,partDraft:true,partLabel:'Melodía Arcade',commonMeterTempo:true,fixedMeasureCount:true,saveLabel:'Guardar melodía y volver',initialTitle:title.value,onSave:async value=>{
   const edited=root.PulsoPianoEditor.parse(value.xml,{mono:true});if(edited.measures.length!==checked.measures.length||edited.measures.some((m,i)=>Math.abs(m.total/m.div-checked.measures[i].total/checked.measures[i].div)>EPS))throw Error('La melodía debe conservar la misma duración y estructura de compases que el acompañamiento.');
   const test=await parse(value.xml),i=originals(test).find(r=>r.t.xmlPart===model.id)?.index;if(i==null||!monophonic(test.tracks[i].notes))throw Error('La melodía debe tener notas afinadas y no puede contener acordes.');
   replaceVoice(model,edited.part);notes=test.tracks[i].notes.map(x=>({...x}));if(legacy)legacy=false;dirty=true;status('Cambios guardados. Las asignaciones de origen permanecen; puedes restaurarlas por compases.');
  },onClose:()=>{activePart=false;update();dlg.showModal();}});
 }catch(e){activePart=false;status(e.message||'No se puede editar.');if(!dlg.open)dlg.showModal();}},'pse-primary');
 function close(){if(busy||activePart)return;if(dirty&&!root.confirm('¿Descartar los cambios de la melodía Arcade? No se añadirá ninguna partitura.'))return;dlg.close('cancel');dlg.remove();options.onClose?.('cancel');}
 async function complete(){
  const t=title.value.trim();if(!t)throw Error('Escribe un título.');let out,config;
  if(custom){if(!notes.length)throw Error('Añade las notas de la melodía antes de guardar.');ensureModel();out={doc:parseDoc(xml(model.doc)),id:model.id};setTitle(out,t);const checked=await parse(xml(out.doc)),entry=choices(checked).find(r=>r.t.xmlPart===out.id);if(!entry)throw Error('No se encuentra la melodía personalizada.');config=sourceConfig(checked,entry.index,legacy?'legacy':'custom',legacy?[]:cuts);checkedConfig(checked,config);}
  else {out={doc:parseDoc(options.xml)};setTitle(out,t);
   // Choosing an original source creates a new edition without the
   // generated reference part. The prior edition (and its melody) stays.
   if(main?.xmlPart){const r=out.doc.documentElement,list=child(r,'part-list');for(const node of kids(list,'score-part').filter(n=>n.getAttribute('id')===main.xmlPart))node.remove();for(const node of kids(r,'part').filter(n=>n.getAttribute('id')===main.xmlPart))node.remove();}
   const checked=await parse(xml(out.doc)),entry=choices(checked).find(r=>r.id===principal.value);if(!entry)throw Error('No se encuentra la pista elegida.');config=sourceConfig(checked,entry.index);}
  return {xml:putMetadata(out,config),title:t,piano:true,ensemble:true,arcadePrincipal:config};
 }
 async function saveAll(saveRepertoire){if(busy)return;try{busy=true;update();const value=await complete(),checked=await parse(value.xml);readMetadata(value.xml,checked);if(saveRepertoire){if(!options.onSave)throw Error('No se puede guardar en el repertorio.');await options.onSave(value);dirty=false;dlg.close('saved');dlg.remove();options.onClose?.('saved');}
 else {const result=options.onSaveFile?await options.onSaveFile(value):await root.PracticaScoreFiles.saveAs(value.xml,{title:value.title});if(result?.message)status(result.message);if(['saved','downloaded','shared'].includes(result?.status))dirty=false;}
 }catch(e){status(e.message||'No se pudo guardar.');}finally{busy=false;update();}}
 const save=button(options.saveLabel||'Guardar en repertorio',()=>saveAll(true),'pse-primary'),exportBtn=button('Guardar o compartir MusicXML completo…',()=>saveAll(false));
 const top=n('header','','pse-tracks-header'),body=n('div','','pse-tracks-body'),summary=n('div','','pse-tracks-summary'),workspace=n('section','','pse-tracks-workspace'),timelineHead=n('div','','pse-tracks-timeline-head'),timeline=n('div','','pse-tracks-timeline'),grid=n('div','','pse-tracks-grid'),rangeText=n('p','','pse-tracks-range'),notePane=n('section','','pse-tracks-notes'),noteHead=n('h3','Notas del intervalo'),noteList=n('div','','pse-tracks-note-list'),pageInfo=n('span'),rangeMode=button('Ampliar intervalo',()=>{extend=!extend;renderWorkspace();}),pagePrev=button('Anterior',()=>{page=Math.max(0,page-1);renderWorkspace();}),pageNext=button('Siguiente',()=>{page=Math.min(Math.ceil((edges.length-1)/8)-1,page+1);renderWorkspace();});
 const chooseSource=button('Usar esta pista como melodía principal',()=>{const row=sources.find(r=>r.index===Number(source.value));if(row){principal.value=row.id;principal.onchange();status('Pista principal seleccionada.');}});
 const customize=button('Personalizar melodía',()=>{principal.value='custom';principal.onchange();});
 const copyNote=button('Copiar nota seleccionada',()=>{if(selectedNote)copy(false,selectedNote);});
 const modeHelp=n('p','Elige una pista y un compás. Activa «Ampliar intervalo» para abarcar varios compases.','pse-copy');
 let page=0,extend=false,selectedNote=null;
 const suggested=suggestion(piece),noteName=m=>['Do','Do♯','Re','Re♯','Mi','Fa','Fa♯','Sol','Sol♯','La','La♯','Si'][((m%12)+12)%12]+' '+(Math.floor(m/12)-1);
 const setRange=(a,b)=>{first.value=String(Math.min(a,b));last.value=String(Math.max(a,b));selectedNote=null;renderWorkspace();};
 const chooseMeasure=(index,measure)=>{if(index!==Number(source.value)){source.value=String(index);extend=false;}const a=Number(first.value);setRange(extend?a:measure,measure);};
 const sourceChange=()=>{selectedNote=null;renderWorkspace();};
 source.onchange=sourceChange;first.onchange=()=>{if(Number(first.value)>Number(last.value))last.value=first.value;page=Math.floor(Number(first.value)/8);sourceChange();};last.onchange=()=>{if(Number(last.value)<Number(first.value))first.value=last.value;page=Math.floor(Number(first.value)/8);sourceChange();};
 function drawMeasure(row,i,isGuide=false){
  const lo=edges[i],hi=edges[i+1],arr=isGuide?notes:row.t.notes,visible=arr.filter(x=>x.beat<hi-EPS&&x.beat+x.duration>lo+EPS),on=Number(first.value)<=i&&i<=Number(last.value)&&Number(source.value)===row.index&&!isGuide;
  const cell=n(isGuide?'div':'button','','pse-tracks-measure'+(on?' is-selected':'')+(isGuide?' is-guide':''));
  if(!isGuide){cell.type='button';cell.disabled=busy;cell.setAttribute('aria-pressed',String(on));cell.onclick=()=>chooseMeasure(row.index,i);}
  cell.setAttribute('aria-label',(isGuide?'Melodía Arcade':row.t.name)+', compás '+(i+1)+', '+visible.length+' notas');
  const roll=n('span','','pse-tracks-miniroll'), pitches=visible.map(x=>x.midi),min=Math.min(...pitches),max=Math.max(...pitches);roll.setAttribute('aria-hidden','true');
  for(const x of visible.slice(0,40)){const block=n('i');block.style.left=(Math.max(lo,x.beat)-lo)/(hi-lo)*100+'%';block.style.width=Math.max(2,(Math.min(hi,x.beat+x.duration)-Math.max(lo,x.beat))/(hi-lo)*100)+'%';block.style.top=(max===min?42:7+(max-x.midi)/(max-min)*76)+'%';roll.append(block);}
  cell.append(roll);if(!visible.length)cell.append(n('span','–','pse-tracks-empty'));return cell;
 }
 function renderWorkspace(){
  const start=page*8,end=Math.min(start+8,edges.length-1);
  grid.replaceChildren();grid.style.setProperty('--tracks-columns',String(end-start));const hdr=n('div','Pistas','pse-tracks-track-label pse-tracks-grid-title');grid.append(hdr);for(let i=start;i<end;i++)grid.append(n('div',String(i+1),'pse-tracks-measure-number'));
  const current=sources.find(r=>r.id===principal.value);if(custom){grid.append(n('div','Arcade · personalizada','pse-tracks-track-label is-principal'));for(let i=start;i<end;i++)grid.append(drawMeasure({index:-1},i,true));}
  for(const row of sources){const selectedSource=row.index===Number(source.value),tag=button(row.t.name,()=>{source.value=String(row.index);sourceChange();},'pse-tracks-track-label'+(selectedSource?' is-active':'')+(row===current?' is-principal':''));tag.setAttribute('aria-pressed',String(selectedSource));tag.title=row.t.name;tag.append(n('small',row===current?'Principal':row.index===suggested?'Sugerida':row.t.soundInstrument||'Instrumento'));grid.append(tag);for(let i=start;i<end;i++)grid.append(drawMeasure(row,i));}
  pageInfo.textContent='Compases '+(start+1)+'–'+end+' de '+(edges.length-1);pagePrev.disabled=busy||!page;pageNext.disabled=busy||end>=edges.length-1;rangeMode.setAttribute('aria-pressed',String(extend));rangeMode.disabled=busy;chooseSource.hidden=custom;customize.hidden=custom;chooseSource.disabled=busy||!chosen();customize.disabled=busy;
  notePane.hidden=!custom;rangeText.textContent='Selección: '+(chosen()?.name||'Pista')+' · compases '+(Number(first.value)+1)+'–'+(Number(last.value)+1);
  noteList.replaceChildren();const [lo,hi]=range();const tr=chosen(),list=(tr?.notes||[]).map((note,j)=>({note,j})).filter(({note})=>note.beat<hi-EPS&&note.beat+note.duration>lo+EPS).sort((a,b)=>a.note.beat-b.note.beat||b.note.midi-a.note.midi);noteHead.textContent='Notas del intervalo ('+list.length+')';
  for(const item of list.slice(0,80)){const {note,j}=item,measure=Math.max(0,edges.findIndex((v,i)=>i<edges.length-1&&v<=note.beat+EPS&&edges[i+1]>note.beat+EPS));const chip=button(noteName(note.midi)+' · C'+(measure+1),()=>{selectedNote=item;renderWorkspace();},'pse-tracks-note');chip.setAttribute('aria-pressed',String(selectedNote?.j===j));chip.title='Nota '+noteName(note.midi)+', compás '+(measure+1)+', duración '+Number(note.duration.toFixed(3))+' pulsos';chip.disabled=busy;noteList.append(chip);}
  if(list.length>80)noteList.append(n('p','Acota el intervalo para elegir entre todas las notas.','pse-copy'));if(!list.length)noteList.append(n('p','No hay notas en este intervalo.','pse-copy'));copyNote.disabled=busy||!selectedNote||!list.some(x=>x.j===selectedNote.j); 
 }
 heading.id='pseTracksTitle';dlg.setAttribute('aria-labelledby',heading.id);top.append(heading,button('Cerrar',close,'pse-tracks-close'));
 summary.append(label('Título',title),label('Melodía principal',principal),n('p','El jugador toca siempre con piano. Práctica y Recital conservan todas las partes originales.','pse-copy'),chooseSource,customize);
 timelineHead.append(pagePrev,pageInfo,pageNext);timeline.append(grid);workspace.append(n('h3','Pistas y compases'),modeHelp,timelineHead,timeline,rangeMode,rangeText);
 customFields.append(label('Pista de origen',source),label('Desde',first),label('Hasta',last),button('Copiar pista completa a la melodía',()=>copy(true)),button('Copiar compases a la melodía',()=>copy(false)),restore,edit);
 notePane.append(noteHead,n('p','Selecciona una nota concreta, incluso dentro de un acorde, para copiarla individualmente.','pse-copy'),noteList,copyNote);
 const detail=n('details','','pse-tracks-help');detail.append(n('summary','Cómo se conserva el acompañamiento'),n('p','Las notas que copies dejan de sonar en su pista de origen en Arcade. Los acordes conservan las notas que no copies. Si editas o borras notas de la melodía, sus asignaciones se mantienen hasta que restaures el acompañamiento.','pse-copy'));
 body.append(summary,workspace,customFields,notePane,count,detail);panel.append(top,body,message);
 if(options.reconstructed)body.append(n('p','MIDI reconstruido: la notación del acompañamiento puede diferir en figuras, voces o compases del MIDI de partida. Comprueba el resultado antes de incorporarlo; el archivo original no se modifica.','pse-copy'));
 if(legacy)body.append(n('p','Esta melodía fue creada en una versión anterior. No registraba sus fragmentos de origen; si los vuelves a copiar, se asociarán de forma exacta.','pse-copy'));
 actions.append(save,exportBtn);panel.append(actions);dlg.append(panel);d.body.append(dlg);dlg.addEventListener('cancel',e=>{e.preventDefault();close();});if(options.startCustom&&!custom){principal.value='custom';custom=true;ensureModel();}update();dlg.showModal();return {element:dlg,close};
}
function candidate(xmlText){
 try{const d=parseDoc(xmlText),r=d.documentElement,infos=kids(child(r,'part-list'),'score-part'),active=kids(r,'part').filter(p=>Array.from(p.querySelectorAll('note')).some(n=>!child(n,'rest')));
  if(active.length<2)return false;
  if(active.length===2&&infos.filter(i=>active.some(p=>p.getAttribute('id')===i.getAttribute('id'))).every(i=>/piano/i.test(txt(i,'part-name')))&&active.every(p=>p.querySelector('staves')?.textContent==='2'))return false;
  return true;
 }catch{return false;}
}
return {guideConfig,requiresVoice,voiceIndex,issue,originals,monophonic,copyRange,candidate,open,parseDoc,createDraft,project,replaceVoice,generatedPart,boundaries,choices,suggestion,trackId,sourceConfig,currentConfig,principalIndex,referenceIndex,configShape,checkedConfig,readMetadata,putMetadata,copyAssigned,retainCuts,cutTracks,projectedCuts};
});
