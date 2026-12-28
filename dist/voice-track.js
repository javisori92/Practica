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
 // Optional per-target ownership, introduced only by the custom editor. A
 // v1 file without this field retains its exact historical playback rules.
 let links;if(v.links!==undefined){
  if(v.kind!=='custom'||!Array.isArray(v.links)||!v.links.length||v.links.length>30000)throw Error('Vínculos de melodía Arcade no válidos.');
  const reserved=new Map(cuts.map(c=>[c.trackId+'\u0001'+c.eventId,c])),used=new Set(),targets=new Set();
  if(reserved.size!==cuts.length)throw Error('Un evento de origen no puede pertenecer a varias barras Arcade.');
  links=v.links.map(l=>{
   if(!l||!finite(l.beat)||l.beat<0||!finite(l.duration)||l.duration<=EPS||!Number.isInteger(l.midi)||l.midi<0||l.midi>127||!Array.isArray(l.events)||!l.events.length)throw Error('Barra Arcade sin vínculo de origen válido.');
   const key=Math.round(l.beat*1e5)+':'+l.midi;if(targets.has(key))throw Error('Barras Arcade duplicadas.');targets.add(key);
   let track=null;const events=l.events.map(e=>{if(!e||!idOK(e.trackId)||!idOK(e.eventId))throw Error('Vínculo de origen Arcade no válido.');const id=e.trackId+'\u0001'+e.eventId,c=reserved.get(id);if(!c||used.has(id)||Math.abs(c.lo-c.start)>EPS||Math.abs(c.hi-c.end)>EPS||c.start<l.beat-EPS||c.start>=l.beat+l.duration-EPS||track!==null&&track!==e.trackId)throw Error('Un vínculo debe identificar una nota completa de la misma voz y dentro de la barra.');track=e.trackId;used.add(id);return {trackId:e.trackId,eventId:e.eventId};});
   return {beat:l.beat,duration:l.duration,midi:l.midi,events};
  });
  if(used.size!==cuts.length)throw Error('Hay notas de origen reservadas sin una barra Arcade asociada.');
 }
 return {version:1,kind:v.kind,trackId:v.trackId,cuts,...(links?{links}:{})};
}
function sourceConfig(p,index,kind='source',cuts=[],links){const t=p.tracks[index];if(!t||!choices(p).some(x=>x.index===index))throw Error('Pista principal no disponible.');return configShape({version:1,kind,trackId:trackId(t,index),cuts,...(links?{links}:{})});}
function eventId(n,t,index,j){return n.sourceEventId||trackId(t,index)+'#'+j;}
// Automatic reservations match attacks, not every same-pitch event
// overlapping a held melody note. This preserves later repeated/floreo notes.
function attackCuts(p,melody,excluded=[],transpose=(_p,t)=>Number(t.transpose)||0){
 const cuts=[],byPitch=new Map(),skip=new Set(excluded);
 for(const g of melody){if(!finite(g.beat)||!finite(g.duration))continue;const a=byPitch.get(g.midi)||[];a.push(g);byPitch.set(g.midi,a);}
 for(const a of byPitch.values())a.sort((x,y)=>x.beat-y.beat);
 for(const r of choices(p)){if(skip.has(r.id)||r.t.percussion)continue;const shift=transpose(p,r.t);
  for(const [j,n] of r.t.notes.entries()){
   const start=n.beat,end=start+n.duration;if(!finite(start)||!finite(end))continue;
   const matches=byPitch.get(n.midi+shift)||[];let low=0,high=matches.length;
   while(low<high){const mid=(low+high)>>1;if(matches[mid].beat<start-EPS)low=mid+1;else high=mid;}
   for(let k=low;k<matches.length&&matches[k].beat<=start+EPS;k++){const g=matches[k],lo=Math.max(start,g.beat),hi=Math.min(end,g.beat+g.duration);
    if(hi>lo+EPS)cuts.push({trackId:r.id,eventId:eventId(n,r.t,r.index,j),midi:n.midi,start,end,lo,hi});
    if(cuts.length>MAX_CUTS)throw Error('La guía Arcade contiene demasiadas coincidencias.');
   }
  }
 }
 return cuts;
}
// Opt-in only when importing a new document with a clearly named Arcade
// guide. Do not silently reinterpret old stored charts or verified .parc files.
function guideConfig(p,transpose=(_p,t)=>Number(t.transpose)||0){
 const namedArcade=v=>{const x=String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();return x==='arcade'||x==='melodia arcade';};
 const rows=choices(p),layout=(p.layoutInfo||[]).filter(l=>namedArcade(l.name));
 const matches=rows.filter(({t})=>layout.length?layout.length===1&&String(t.xmlPart)===String(layout[0].xmlPart):namedArcade(t.name));
 if(matches.length!==1)return null;const main=matches[0];
 if(!monophonic(main.t.notes)||transpose(p,main.t)!==0||main.t.percussion)return null;
 const cuts=attackCuts(p,main.t.notes,[main.id],transpose);
 return checkedConfig(p,sourceConfig(p,main.index,'custom',cuts));
}

function checkedConfig(p,raw){
 const v=configShape(raw),rows=choices(p),map=new Map(rows.map(r=>[r.id,r]));const main=map.get(v.trackId);
 if(!main)throw Error('No se encuentra la pista principal guardada.');
 if(v.kind!=='source'&&(!monophonic(main.t.notes)||main.t.transpose))throw Error('La melodía personalizada no es una única voz en tono real.');
 const events=new Map();for(const r of rows)for(let j=0;j<r.t.notes.length;j++){const n=r.t.notes[j];events.set(r.id+'\u0001'+eventId(n,r.t,r.index,j),n);}
 for(const c of v.cuts){const n=events.get(c.trackId+'\u0001'+c.eventId);if(c.trackId===v.trackId||!n||n.midi!==c.midi||Math.abs(n.beat-c.start)>EPS||Math.abs(n.beat+n.duration-c.end)>EPS)throw Error('No se encuentra una nota asignada al origen de la melodía.');}
 if(v.links){const targets=new Map(v.links.map(l=>[Math.round(l.beat*1e5)+':'+l.midi,l]));if(targets.size!==main.t.notes.length||main.t.notes.some(n=>{const l=targets.get(Math.round(n.beat*1e5)+':'+n.midi);return !l||Math.abs(l.beat-n.beat)>EPS||Math.abs(l.duration-n.duration)>EPS;}))throw Error('Los vínculos de sonido no coinciden con la melodía jugable.');}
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
// Resolve a custom visual guide to the underlying performance. The source
// ID and written onset are verified against the untouched score; repeat
// expansion uses the same proven navigation route as the accompaniment.
function linkedPlayback(p,main,tracks,config,transpose=(_p,t)=>Number(t.transpose)||0,timbre=(n,t)=>n.timbre||t.soundInstrument||'piano'){
 if(!config?.links)return main;
 const sourceById=new Map(tracks.map((t,i)=>[trackId(t,p.tracks.findIndex(x=>x.sourceTrackId&&x.sourceTrackId===t.sourceTrackId)>=0?p.tracks.findIndex(x=>x.sourceTrackId===t.sourceTrackId):i),t]));
 const sourceEvents=new Map(),sequence=new Map();for(const [id,t] of sourceById){const index=p.tracks.findIndex(x=>x.sourceTrackId&&x.sourceTrackId===t.sourceTrackId),byEvent=new Map(),byPitch=new Map();for(const [j,n] of t.notes.entries()){byEvent.set(eventId(n,t,index<0?0:index,j),n);const a=byPitch.get(n.midi)||[];a.push(n);byPitch.set(n.midi,a);}for(const a of byPitch.values())a.sort((x,y)=>x.beat-y.beat);sourceEvents.set(id,byEvent);sequence.set(id,byPitch);}
 const cutMap=new Map(config.cuts.map(c=>[c.trackId+'\u0001'+c.eventId,c])),links=new Map(config.links.map(l=>[Math.round(l.beat*1e5)+':'+l.midi,l])),visits=p.navigation?.route?.visits;
 const writtenAt=beat=>{if(!visits?.length)return beat;let lo=0,hi=visits.length;while(lo<hi){const m=(lo+hi)>>1;if(visits[m].at<=beat+EPS)lo=m+1;else hi=m;}const v=visits[lo-1];if(!v||beat>=v.at+v.to-v.from+EPS)throw Error('No se pudo identificar la visita original de Arcade.');return v.from+beat-v.at;};
 const projectedCache=new Map(),used=new Set();return main.map(m=>{
  const written=writtenAt(m.beat),l=links.get(Math.round(written*1e5)+':'+m.midi);if(!l||Math.abs(l.beat-written)>EPS)throw Error('No se pudo identificar el vínculo de esta barra Arcade.');
  const linkedSources=[];
  for(const e of l.events){const key=e.trackId+'\u0001'+e.eventId,c=cutMap.get(key),t=sourceById.get(e.trackId);if(!c||!t)throw Error('La pista original vinculada a Arcade no está disponible.');
   const add=n=>{const uid=e.trackId+'|'+n.beat+'|'+n.duration+'|'+n.midi+'|'+e.eventId;if(used.has(uid))return;used.add(uid);linkedSources.push({...n,midi:n.midi+transpose(p,t),timbre:timbre(n,t),arcadeOriginalLink:true});};
   if(!visits?.length){const n=sourceEvents.get(e.trackId)?.get(e.eventId);if(!n||n.midi!==c.midi||Math.abs(n.beat-c.start)>EPS||Math.abs(n.duration-(c.end-c.start))>EPS)throw Error('La nota original vinculada no coincide.');add(n);}
   else{
    const offset=m.beat-l.beat,at=c.start+offset;if(at>=m.beat+m.duration-EPS)continue;const list=projectedCache.get(key)||projectedCuts(p,c);projectedCache.set(key,list);const segments=list.filter(x=>Math.abs(x.start-at)<EPS);if(segments.length!==1)throw Error('No se pudo verificar el vínculo en la repetición.');const segment=segments[0],source=sequence.get(e.trackId)?.get(c.midi)||[];
    const matches=source.filter(n=>n.beat>=segment.start-EPS&&n.beat+n.duration<=segment.end+EPS&&n.beat<segment.end-EPS);
    let cursor=segment.start;for(const n of matches){if(Math.abs(n.beat-cursor)>EPS)throw Error('La repetición cambia el evento de origen vinculado.');add(n);cursor=n.beat+n.duration;}if(Math.abs(cursor-segment.end)>EPS)throw Error('La repetición no conserva el sonido de origen.');
   }
  }
  if(!linkedSources.length)throw Error('Una barra Arcade no conserva ningún sonido original.');return {...m,linkedSources:linkedSources.sort((a,b)=>a.beat-b.beat||a.midi-b.midi)};
 });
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
// Only Práctica's synthetic single-staff melody uses these simple headers.
// A real written change, mid-measure event, or authored display hint is
// deliberately never removed by the legacy repair.
function simpleSignature(item){
 if(item.attributes.length)return null;
 const fields={key:['fifths'],time:['beats','beat-type'],clef:['sign','line']}[item.localName];
 const actual=kids(item);if(!fields||actual.length!==fields.length||fields.some((k,i)=>actual[i].localName!==k||actual[i].attributes.length||kids(actual[i]).length))return null;
 const values=actual.map(n=>n.textContent.trim());
 if(item.localName==='key'&&!/^[+-]?\d+$/.test(values[0])||item.localName==='time'&&values.some(x=>!/^\d+$/.test(x))||item.localName==='clef'&&(!/^[GFC]$/.test(values[0])||!/^\d+$/.test(values[1])))return null;
 return values.join(':');
}
function pruneSyntheticSignatures(part){
 const prior=new Map();let changed=false;
 for(const measure of kids(part,'measure')){
  let atStart=true;
  for(const event of kids(measure)){
   if(['note','forward','backup'].includes(event.localName))atStart=false;
   if(event.localName!=='attributes')continue;
   for(const item of kids(event)){
    const kind=item.localName;if(!['key','time','clef'].includes(kind))continue;
    const signature=simpleSignature(item);
    if(atStart&&signature!==null&&prior.get(kind)===signature){item.remove();changed=true;}
    else{if(signature===null)prior.delete(kind);else prior.set(kind,signature);}
   }
   if(!kids(event).length){event.remove();changed=true;}
  }
 }
 return changed;
}
function normalizedEngraving(bytes){
 const source=new TextDecoder().decode(bytes);if(!/PraticaArcadeMelody\d*/.test(source))return bytes;
 try{
  const doc=new root.DOMParser().parseFromString(source,'application/xml'),r=doc.documentElement;if(r.localName!=='score-partwise'||doc.querySelector('parsererror'))return bytes;
  const fields=[...r.querySelectorAll('miscellaneous-field')].filter(n=>n.getAttribute('name')===META);if(fields.length!==1)return bytes;
  const cfg=JSON.parse(fields[0].textContent),track=JSON.parse(cfg.trackId||'null');if(cfg.kind==='source'||!Array.isArray(track)||track[0]!=='xml')return bytes;
  const ids=new Set(kids(child(r,'part-list'),'score-part').filter(n=>n.getAttribute('id')===track[1]&&/^PraticaArcadeMelody\d*$/.test(n.getAttribute('id')||'')&&txt(n,'part-name')==='Melodía Arcade').map(n=>n.getAttribute('id')));
  let changed=false;for(const part of kids(r,'part'))if(ids.has(part.getAttribute('id')))changed=pruneSyntheticSignatures(part)||changed;
  return changed?new TextEncoder().encode(xml(doc)):bytes;
 }catch{return bytes;}
}
function generatedPart(doc,piece,notes,id){
 const edges=boundaries(piece),D=resolution(doc),r=doc.documentElement,template=kids(kids(r,'part')[0],'measure'),part=elem(doc,'part');part.setAttribute('id',id);
 const meters=piece.meters||[],active=(rows,beat)=>rows.filter(c=>c.beat<=beat+EPS).at(-1)?.value;
 let cursorNote=0,activeKey=Number.isInteger(notes[0]?.keyFifths)?Math.max(-7,Math.min(7,notes[0].keyFifths)):0,activeMeter=null;
 for(let i=0;i<edges.length-1;i++){
  const start=edges[i],end=edges[i+1],m=append(part,'measure'),meter=active(meters,start)||piece.meter||[4,4],span=ticks(end-start,D);
  m.setAttribute('number',template[i]?.getAttribute('number')||String(i+1));
  if(template[i]?.getAttribute('implicit')==='yes'||Math.abs(end-start-meter[0]*4/meter[1])>EPS)m.setAttribute('implicit','yes');
  while(cursorNote<notes.length&&notes[cursorNote].beat+notes[cursorNote].duration<=start+EPS)cursorNote++;
  // Keep the last effective key through empty measures and at the tail,
  // rather than anticipating a future note or snapping the key to C major.
  const current=notes[cursorNote],keyValue=current&&current.beat<end-EPS&&Number.isInteger(current.keyFifths)?Math.max(-7,Math.min(7,current.keyFifths)):activeKey;
  const meterValue=meter.join('/'),keyChange=i===0||keyValue!==activeKey,meterChange=i===0||meterValue!==activeMeter;
  if(i===0||keyChange||meterChange){
   const a=append(m,'attributes');if(i===0)append(a,'divisions',D);
   if(keyChange)append(append(a,'key'),'fifths',keyValue);
   if(meterChange){const time=append(a,'time');append(time,'beats',meter[0]);append(time,'beat-type',meter[1]);}
   if(i===0){const clef=append(a,'clef');append(clef,'sign','G');append(clef,'line',2);}
  }
  activeKey=keyValue;activeMeter=meterValue;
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
 // Project only one part without serializing and reparsing the entire orchestra.
 // Use the source DOM read-only, preserving root metadata and the relevant
 // score-part's complete instrument definitions.
 const source=model.doc.documentElement,doc=model.doc.implementation.createDocument(source.namespaceURI,null,null),r=doc.importNode(source,false);doc.append(r);
 for(const x of source.childNodes){
  if(x.nodeType===1&&x.localName==='part'&&x.getAttribute('id')!==model.id)continue;
  if(x.nodeType===1&&x.localName==='part-list'){
   const list=doc.importNode(x,false);for(const y of x.childNodes)if(y.nodeType!==1||y.localName==='score-part'&&y.getAttribute('id')===model.id)list.append(doc.importNode(y,true));r.append(list);
  }else r.append(doc.importNode(x,true));
 }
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
 if(!root.PracticaArcadeSequencer)throw Error('El secuenciador Arcade no está disponible.');
 return root.PracticaArcadeSequencer.open(options,{choices,requiresVoice,suggestion,currentConfig,principalIndex,sourceConfig,checkedConfig,readMetadata,putMetadata,eventId,monophonic,upper,retainOutside,parseDoc,createDraft,project,replaceVoice,generatedPart,boundaries,setTitle,xml,cutNote,attackCuts});
}
function candidate(xmlText){
 try{const d=parseDoc(xmlText),r=d.documentElement,infos=kids(child(r,'part-list'),'score-part'),active=kids(r,'part').filter(p=>Array.from(p.querySelectorAll('note')).some(n=>!child(n,'rest')));
  if(active.length<2)return false;
  if(active.length===2&&infos.filter(i=>active.some(p=>p.getAttribute('id')===i.getAttribute('id'))).every(i=>/piano/i.test(txt(i,'part-name')))&&active.every(p=>p.querySelector('staves')?.textContent==='2'))return false;
  return true;
 }catch{return false;}
}
return {guideConfig,attackCuts,linkedPlayback,requiresVoice,voiceIndex,issue,originals,monophonic,copyRange,candidate,open,parseDoc,createDraft,project,replaceVoice,generatedPart,normalizedEngraving,boundaries,choices,suggestion,trackId,sourceConfig,currentConfig,principalIndex,referenceIndex,configShape,checkedConfig,readMetadata,putMetadata,copyAssigned,retainCuts,cutTracks,projectedCuts};
});
