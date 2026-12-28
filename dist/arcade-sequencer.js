/* Arcade sequencer: a non-destructive, continuous track overview and one
   shared piano roll. Edits affect only the separate playable melody. */
(function(root,factory){const v=factory(root);if(typeof module==='object'&&module.exports)module.exports=v;else root.PracticaArcadeSequencer=v})(globalThis,function(root){
'use strict';
const EPS=1e-5,ARC='@arcade',COLORS=['#3984c6','#a26bd0','#d49437','#2a9c8b','#d46c89','#859e39','#b57d59'];
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v)),sort=rows=>rows.slice().sort((a,b)=>a.beat-b.beat||b.midi-a.midi||String(a.uid).localeCompare(String(b.uid)));
const noteName=m=>['Do','Do♯','Re','Re♯','Mi','Fa','Fa♯','Sol','Sol♯','La','La♯','Si'][m%12]+(Math.floor(m/12)-1);
const overlap=(n,a,b)=>n.beat<b-EPS&&n.beat+n.duration>a+EPS;
const cutKey=c=>[c.trackId,c.eventId,c.lo,c.hi].join('|');
// Musical time is in quarter-note units; every guide is projected from the
// same absolute coordinate as the notes, never from a repeated CSS tile.
function rollGuides(start,end,unit,step,px){
 const span=end-start,lines=[];
 const add=(offset,kind,number=null)=>{if(offset>EPS&&offset<span-EPS&&!lines.some(g=>Math.abs(g.beat-start-offset)<EPS))lines.push({beat:start+offset,kind,number});};
 for(let i=1;i*unit<span-EPS;i++)add(i*unit,'beat',i+1);
 // At low zoom, omit unreadably dense subdivisions, not their timing.
 const stride=Math.max(1,Math.ceil(4/(step*px)));
 for(let i=stride;i*step<span-EPS;i+=stride)add(i*step,'sub');
 return lines.sort((a,b)=>a.beat-b.beat);
}
function snapInBar(b,edges,step){
 b=clamp(b,edges[0],edges.at(-1));let l=0,h=edges.length-1;
 while(l+1<h){const mid=(l+h)>>1;if(edges[mid]<=b+EPS)l=mid;else h=mid;}
 const a=edges[l],z=edges[l+1],q=clamp(a+Math.round((b-a)/step)*step,a,z);return Math.abs(b-z)<Math.abs(b-q)?z:q;
}
function uniqueCuts(notes,independent=[]){const m=new Map(independent.map(c=>[cutKey(c),{...c}]));for(const n of notes)for(const c of n.cuts||[])m.set(cutKey(c),{...c});return [...m.values()];}
function segment(n,lo,hi,uid=n.uid){const a=Math.max(n.beat,lo),z=Math.min(n.beat+n.duration,hi);if(z<=a+EPS)return null;
 const cuts=(n.cuts||[]).flatMap(c=>{if(Math.abs(c.hi-c.lo-n.duration)>EPS)return [c];const l=c.lo+a-n.beat,h=c.lo+z-n.beat;return h>l+EPS?[{...c,lo:l,hi:h}]:[];});
 return {...n,uid,beat:a,duration:z-a,cuts,...(a>n.beat+EPS?{lyrics:undefined}:{})};
}
function mono(rows){let end=-Infinity;for(const n of sort(rows)){if(n.beat<end-EPS||n.duration<=EPS)return false;end=n.beat+n.duration;}return true;}
function overwrite(existing,incoming,uid,range=null){
 if(!mono(incoming))throw Error('Arcade es una sola voz. Selecciona notas que no se superpongan.');
 let out=range?existing.flatMap(o=>overlap(o,...range)?[segment(o,o.beat,range[0]),segment(o,range[1],o.beat+o.duration,uid())].filter(Boolean):[o]):existing.slice();for(const n of sort(incoming)){const a=n.beat,z=a+n.duration;out=out.flatMap(o=>{if(!overlap(o,a,z))return [o];return [segment(o,o.beat,a),segment(o,z,o.beat+o.duration,uid())].filter(Boolean);});out.push(n);}return sort(out);
}
function clipboard(rows,range=null){if(!rows.length)return null;const notes=range?rows.map(n=>segment(n,...range)).filter(Boolean):rows.map(n=>({...n}));if(!notes.length)return null;const lo=range?range[0]:Math.min(...notes.map(n=>n.beat));return {isRange:!!range,rows:notes.map(n=>({...n,beat:n.beat-lo})),span:range?range[1]-lo:Math.max(...notes.map(n=>n.beat+n.duration))-lo};}
// Constrain edits to the real timeline and free gaps, preserving the original
// accompanying events. The same proposal is previewed and committed.
function editProposal(rows,ids,dx,dy,edge,end,step){
 const moving=rows.filter(n=>ids.has(n.uid)),fixed=sort(rows.filter(n=>!ids.has(n.uid)));
 if(!moving.length)return null;
 const n=moving[0];let changes,limited=false;
 if(edge&&moving.length===1){
  const before=fixed.filter(x=>x.beat+x.duration<=n.beat+EPS).at(-1),after=fixed.find(x=>x.beat>=n.beat+n.duration-EPS);
  const a=before?before.beat+before.duration:0,z=after?after.beat:end,min=Math.min(step,n.duration);
  if(edge==='start'){const beat=clamp(n.beat+dx,a,n.beat+n.duration-min);changes=[{...n,beat,duration:n.beat+n.duration-beat}];limited=Math.abs(beat-n.beat-dx)>EPS;}
  else{const duration=clamp(n.duration+dx,min,z-n.beat);changes=[{...n,duration}];limited=Math.abs(duration-n.duration-dx)>EPS;}
 }else{
  const minBeat=Math.min(...moving.map(n=>n.beat)),maxEnd=Math.max(...moving.map(n=>n.beat+n.duration)),minMidi=Math.min(...moving.map(n=>n.midi)),maxMidi=Math.max(...moving.map(n=>n.midi));
  let delta=clamp(dx,-minBeat,end-maxEnd),pitch=clamp(dy,12-minMidi,127-maxMidi);
  if(moving.length===1){const wanted=n.beat+delta;let prev=0,best=n.beat,bestDistance=Infinity;
   for(const other of [...fixed,{beat:end,duration:0}]){const hi=other.beat-n.duration;if(hi>=prev-EPS){const candidate=clamp(wanted,prev,Math.max(prev,hi)),distance=Math.abs(candidate-wanted);if(distance<bestDistance-EPS){best=candidate;bestDistance=distance;}}prev=Math.max(prev,other.beat+other.duration);}
   delta=best-n.beat;
  }
  changes=moving.map(n=>({...n,beat:n.beat+delta,midi:n.midi+pitch}));
  if(!mono([...fixed,...changes])){changes=moving.map(n=>({...n,midi:n.midi+pitch}));limited=true;}
  limited=limited||Math.abs(delta-dx)>EPS||pitch!==dy;
 }
 const byId=new Map(changes.map(n=>[n.uid,n])),next=sort(rows.map(n=>byId.get(n.uid)||n));
 if(!mono(next)||next.some(n=>n.beat<-EPS||n.beat+n.duration>end+EPS))return null;
 return {rows:next,changes,limited,changed:changes.some((n,i)=>Math.abs(n.beat-moving[i].beat)>EPS||Math.abs(n.duration-moving[i].duration)>EPS||n.midi!==moving[i].midi)};
}
function pasteClip(clip,cursor,end,uid){if(!clip?.rows?.length)throw Error('Copia primero las notas que quieres pegar.');const out=clip.rows.map(n=>({...n,uid:uid(),row:ARC,beat:cursor+n.beat,cuts:(n.cuts||[]).map(c=>({...c}))}));if(clip.isRange&&cursor+clip.span>end+EPS||out.some(n=>n.beat<0||n.beat+n.duration>end+EPS))throw Error('La selección no cabe en la duración de la obra. Elige otro punto de inserción.');return out;}
// Whole-measure operations are separate from piano-roll note copying. They
// preserve the original XML parts; reject constructs whose boundary semantics
// cannot yet be rewritten losslessly (navigation, spanners, changing context).
function measureDocument(V,xml){
 const doc=V.parseDoc(xml),parts=[...doc.documentElement.children].filter(n=>n.localName==='part'),rows=new Map();
 for(const p of parts)rows.set(p.getAttribute('id'),[...p.children].filter(n=>n.localName==='measure'));
 if(!parts.length||new Set([...rows.values()].map(a=>a.length)).size!==1)throw Error('Las pistas no tienen los mismos compases escritos.');
 const n=[...rows.values()][0].length;
 if(doc.querySelector('repeat, ending, segno, coda, sound[dacapo], sound[dalsegno], sound[tocoda], sound[fine], measure-style, figured-bass, harmony, wedge, pedal, octave-shift, dashes, bracket, glissando, slide, wavy-line, slur, tuplet, lyric > extend'))throw Error('Esta partitura contiene navegación o símbolos que atraviesan compases. Para conservarlos, utiliza MuseScore para cambiar su estructura.');
 // Initial directions can carry tempo/dynamics; changing persistent directions
 // would require a context rewrite. Retain the original initial directions in
 // their original first measure, and protect any edits involving them.
 for(const ms of rows.values())for(const [i,m] of ms.entries()){
  if(i&&m.querySelector('direction, sound'))throw Error('Hay cambios de tempo, dinámica o texto entre compases. Se protege la estructura escrita.');
  if(m.querySelector('note[attack], note[release], note[dynamics], note[end-dynamics]'))throw Error('La partitura contiene notas vinculadas o indicaciones de interpretación que requieren edición en MuseScore.');
  const children=[...m.children],attrs=children.filter(x=>x.localName==='attributes');
  if(attrs.some(a=>children.slice(0,children.indexOf(a)).some(x=>['note','backup','forward'].includes(x.localName))))throw Error('Hay cambios de escritura dentro de un compás.');
 }
 return {doc,parts,rows,n};
}
function effectiveAttributes(ms){
 const context=new Map(),out=[];
 for(const m of ms){
  for(const a of [...m.children].filter(n=>n.localName==='attributes'))for(const x of a.children){
   const key=x.localName+'|'+(x.getAttribute('number')||'');
   context.set(key,x);
  }
  out.push(new Map(context));
 }
 return out;
}
const attributeOrder=['divisions','key','time','staves','part-symbol','instruments','clef','staff-details','transpose','directive','measure-style'];
function restoreAttributes(doc,m,desired,previous){
 // Preserve original explicit attributes, adding only missing inherited state
 // at a new boundary; don't create a redundant clef/time on every measure.
 const explicit=new Map();
 for(const a of [...m.children].filter(x=>x.localName==='attributes'))for(const x of a.children)explicit.set(x.localName+'|'+(x.getAttribute('number')||''),x);
 const missing=[...desired].filter(([k,x])=>!explicit.has(k)&&(!previous.has(k)||!previous.get(k).isEqualNode(x)));
 for(const [k] of previous)if(!desired.has(k))throw Error('El nuevo límite del compás dejaría una indicación de escritura sin restaurar.');
 if(!missing.length)return;
 const attrs=[...m.children].find(x=>x.localName==='attributes')||doc.createElementNS(m.namespaceURI,'attributes');
 if(!attrs.parentNode)m.insertBefore(attrs,[...m.children].find(x=>x.localName!=='print')||null);
 for(const [,x] of missing){const a=doc.importNode(x,true),priority=attributeOrder.indexOf(a.localName),before=[...attrs.children].find(z=>attributeOrder.indexOf(z.localName)>priority);attrs.insertBefore(a,before||null);}
}
function emptyMeasure(doc,template,desired,span){
 const m=template.cloneNode(false),get=(tag,v)=>{const a=doc.createElementNS(m.namespaceURI,tag);if(v!==undefined)a.textContent=String(v);return a;};
 const div=Number(desired.get('divisions|')?.textContent)||1,duration=Math.round(span*div);
 if(duration<=0||Math.abs(duration-span*div)>EPS)throw Error('La duración no se puede escribir exactamente en la pista vacía.');
 const n=get('note'),r=get('rest');r.setAttribute('measure','yes');n.append(r,get('duration',duration),get('voice',1),get('type','whole'));m.append(n);return m;
}
function wholeMeasureEdit(V,xml,clip,piece,at,op){
 const current=measureDocument(V,xml),from=['delete','clear'].includes(op)?null:measureDocument(V,clip.xml),count=clip.count,start=clip.start,selected=new Set(clip.parts),edges=V.boundaries(piece);
 const sourceEdges=clip.edges,sourceSpans=sourceEdges?.slice(start,start+count).map((b,i)=>sourceEdges[start+i+1]-b);
 if(!Number.isInteger(at)||!Number.isInteger(count)||count<1||at<0||at>current.n||edges.length!==current.n+1||op!=='insert'&&at+count>current.n||from&&start+count>from.n||op==='delete'&&count===current.n)throw Error('El grupo de compases no cabe o dejaría la obra vacía.');
 if(op==='replace'&&sourceSpans.some((s,i)=>Math.abs(s-(edges[at+i+1]-edges[at+i]))>EPS))throw Error('Para reemplazar, los compases deben tener la misma duración. Puedes insertarlos en su lugar.');
 if([...selected].some(id=>!current.rows.has(id)||from&&!from.rows.has(id)))throw Error('Las pistas copiadas ya no están disponibles.');
 if(op==='delete'&&selected.size!==current.parts.length)throw Error('Selecciona todas las pistas para eliminar compases de la obra.');
 if(op==='replace'&&selected.size!==current.parts.length){
  const first=[...current.rows.values()][0],src=[...from.rows.values()][0],a=effectiveAttributes(first),b=effectiveAttributes(src);
  for(let i=0;i<count;i++){const m=a[at+i].get('time|'),n=b[start+i].get('time|');if(m&&n?!m.isEqualNode(n):!!m!==!!n)throw Error('La métrica del grupo no coincide con los demás instrumentos. Selecciona todas las pistas o inserta los compases.');}
 }
 const timing=op==='insert'?sourceSpans.reduce((a,b)=>a+b,0):op==='delete'?-(edges[at+count]-edges[at]):0,sourceLo=from?sourceEdges[start]:0,sourceHi=from?sourceEdges[start+count]:0,targetLo=edges[at],targetHi=op==='insert'?targetLo:edges[at+count];
 if(!Number.isFinite(timing))throw Error('No se pudo conservar la métrica del grupo.');
 const partIds=[...current.rows.keys()],expectedSpans=edges.slice(0,-1).map((b,i)=>edges[i+1]-b);if(op==='insert')expectedSpans.splice(at,0,...sourceSpans);else if(op==='delete')expectedSpans.splice(at,count);
 for(const part of current.parts){
  const id=part.getAttribute('id'),old=current.rows.get(id),oldAttrs=effectiveAttributes(old),src=from?.rows.get(id),srcAttrs=src?effectiveAttributes(src):null;
  const entry=(m,attrs,kind,index)=>({m,attrs,kind,index});
  let seq=old.map((m,i)=>entry(m,oldAttrs[i],'old',i));
  if(op==='delete'){seq.splice(at,count);}
  else if(op==='clear'&&selected.has(id)){seq.splice(at,count,...old.slice(at,at+count).map((m,i)=>entry(emptyMeasure(current.doc,m,oldAttrs[at+i],edges[at+i+1]-edges[at+i]),oldAttrs[at+i],'empty',at+i)));}
  else if(op==='replace'&&selected.has(id)){
   const repl=src.slice(start,start+count).map((m,i)=>entry(m,srcAttrs[start+i],'copy',start+i));
   seq.splice(at,count,...repl);
  }else if(op==='insert'){
   const insert=selected.has(id)?src.slice(start,start+count).map((m,i)=>entry(m,srcAttrs[start+i],'copy',start+i)):sourceSpans.map((span,i)=>{
    const attrs=new Map(oldAttrs[Math.min(at,old.length-1)]);
    const meter=srcAttrs?.[start+i]?.get('time|')||[...from.rows.values()].map(ms=>effectiveAttributes(ms)[start+i].get('time|')).find(Boolean);
    if(meter)attrs.set('time|',meter);
    return entry(emptyMeasure(current.doc,old[Math.min(at,old.length-1)],attrs,span),attrs,'empty',-1);
   });
   seq.splice(at,0,...insert);
  }
  if(['replace','clear'].includes(op)&&!selected.has(id))continue;
  // Initial printed layout and persistent directions may not silently move or
  // duplicate. A first-bar copy without directions remains supported.
  if(seq.some((e,i)=>e.m.querySelector('direction, sound')&&(e.kind!=='old'||i!==0))||old[0].querySelector('direction, sound')&&!seq.some((e,i)=>i===0&&e.kind==='old'&&e.index===0))throw Error('El primer compás contiene indicaciones iniciales protegidas.');
  let previous=new Map();
  const firstNumber=seq[0]?.m.getAttribute('number')==='0'?0:1;
  const result=seq.map((e,i)=>{const m=current.doc.importNode(e.m,true);restoreAttributes(current.doc,m,e.attrs,previous);previous=e.attrs;if(op==='delete'||op==='insert')m.setAttribute('number',String(i+firstNumber));else m.setAttribute('number',old[i].getAttribute('number')||String(i+1));
   // Layout breaks are not musical events. Do not duplicate source page breaks.
   if(e.kind!=='old')for(const p of m.querySelectorAll('print'))p.remove();
   if(e.kind!=='old')for(const b of m.querySelectorAll('barline'))if(b.querySelector('bar-style')?.textContent==='light-heavy'&&i!==seq.length-1)b.remove();
   return m;});
  part.replaceChildren(...result);
 }
 // Discard incompatible embedded layouts/config before parsing; rebuild the
 // exact event bindings below. The undo snapshot retains the originals.
 for(const n of current.doc.querySelectorAll('miscellaneous-field'))if(/^practica-arcade-(principal|compact-layout)-v/.test(n.getAttribute('name')||''))n.remove();
 return {xml:V.xml(current.doc),timing,sourceLo,sourceHi,targetLo,targetHi,parts:partIds,expectedSpans};
}

// Verify every imported pitched/percussion event after XML surgery, including
// unedited parts. Remap saved cuts to verified source event IDs (indices can
// change when a measure is inserted/deleted).
function structuralEvents(V,piece){
 const rows=V.choices(piece).map(r=>({id:r.id,part:r.t.xmlPart,notes:r.t.notes,index:r.index,t:r.t}));
 for(const t of piece.playbackOnlyTracks||[])rows.push({id:t.sourceTrackId,part:t.xmlPart,notes:t.notes,index:0,t});
 return rows.flatMap(r=>r.notes.map((n,j)=>({track:r.id,part:r.part,id:V.eventId(n,r.t,r.index,j),midi:n.midi,beat:n.beat,duration:n.duration,velocity:n.playback?.velocity??null,transpose:Number(r.t.transpose)||0,key:n.keyFifths??null,expr:JSON.stringify(n.expr||{}),lyrics:JSON.stringify(n.lyrics||[])})));
}
const eventKey=n=>[n.track,n.midi,Math.round(n.beat*1e5),Math.round(n.duration*1e5)].join('|');
function verifyStructural(V,before,after,clip,edit,op,guidePart,config){
 const selected=new Set(clip.parts),oldEvents=structuralEvents(V,before),newEvents=structuralEvents(V,after),copies=clip.piece?structuralEvents(V,clip.piece):[];
 const {targetLo:a,targetHi:b,sourceLo:lo,sourceHi:hi,timing}=edit,used=new Set(),mappedOld=new Map(),mappedCopy=new Map(),byKey=new Map();
 for(const n of newEvents){const k=eventKey(n),arr=byKey.get(k)||[];arr.push(n);byKey.set(k,arr);}
 function place(n,shift,map){
  const wanted={...n,beat:n.beat+shift},candidates=(byKey.get(eventKey(wanted))||[]).filter(v=>!used.has(v));
  if(candidates.length!==1||Math.abs(candidates[0].beat-wanted.beat)>EPS||Math.abs(candidates[0].duration-wanted.duration)>EPS||(n.velocity!==null&&n.velocity!==candidates[0].velocity)||n.transpose!==candidates[0].transpose||n.key!==candidates[0].key||n.expr!==candidates[0].expr||n.lyrics!==candidates[0].lyrics)throw Error('La edición cambiaría notas o matices de forma ambigua. No se ha modificado la partitura.');
  const actual=candidates[0];used.add(actual);map.set(n.track+'\u0001'+n.id,{n:actual,shift});
 }
 function crosses(n,edge){return n.beat<edge-EPS&&n.beat+n.duration>edge+EPS;}
 for(const n of oldEvents){
  if(op==='insert'){if(crosses(n,a))throw Error('Hay una nota que atraviesa el compás de inserción.');place(n,n.beat>=a-EPS?timing:0,mappedOld);}
  else if(op==='delete'||selected.has(n.part)){if(crosses(n,a)||crosses(n,b))throw Error('Hay una nota que atraviesa el límite de los compases elegidos.');if(n.beat>=a-EPS&&n.beat<b-EPS)continue;place(n,op==='delete'&&n.beat>=b-EPS?timing:0,mappedOld);}
  else place(n,0,mappedOld);
 }
 if(['insert','replace'].includes(op))for(const n of copies)if(selected.has(n.part)&&overlap(n,lo,hi)){
  if(crosses(n,lo)||crosses(n,hi))throw Error('La selección corta una nota vinculada.');place(n,a-lo,mappedCopy);
 }
 if(used.size!==newEvents.length)throw Error('Aparecieron notas no previstas al comprobar la edición.');
 const newEdges=V.boundaries(after);if(newEdges.length!==edit.expectedSpans.length+1||edit.expectedSpans.some((span,i)=>Math.abs(newEdges[i+1]-newEdges[i]-span)>EPS)||Math.abs(newEdges.at(-1)-V.boundaries(before).at(-1)-timing)>EPS)throw Error('La duración total tras la edición no coincide con lo solicitado.');
 const guide=V.choices(after).find(r=>r.t.xmlPart===guidePart);if(!guide||!V.monophonic(guide.t.notes))throw Error('La pista Arcade debe conservar una melodía válida; no se ha aplicado el cambio.');
 const bind=(cuts,map,copy=false)=>cuts.flatMap(c=>{
  const binding=map.get(c.trackId+'\u0001'+c.eventId);if(!binding)return [];
  // When the guide's old notes are replaced/cleared, the accompaniment that
  // belonged to those attacks becomes audible again.
  if(!copy&&['replace','clear'].includes(op)&&selected.has(guidePart)&&c.lo>=a-EPS&&c.lo<b-EPS)return [];
  const {n,shift}=binding;return [{...c,trackId:n.track,eventId:n.id,start:n.beat,end:n.beat+n.duration,lo:c.lo+shift,hi:c.hi+shift}];
 });
 const cuts=config.kind==='legacy'?[]:bind(config.cuts,mappedOld);
 if(config.kind!=='legacy'&&selected.has(guidePart)&&clip.config&&['insert','replace'].includes(op))cuts.push(...bind(clip.config.cuts,mappedCopy,true));
 return V.checkedConfig(after,V.sourceConfig(after,guide.index,config.kind==='legacy'?'legacy':'custom',uniqueCuts([],cuts)));
}

// Portable written-pitch adaptation. The exact played-map signature is
// generated from the real performance route after tempo and repeat resolution.
const LAYOUT_META='practica-arcade-compact-layout-v1',LAYOUTS_META='practica-arcade-compact-layout-v2',layoutKey=(beat,midi)=>Math.round(beat*1e5)+':'+midi;
function layoutCapacity(raw){return Number.isInteger(raw?.lo)&&Number.isInteger(raw?.hi)&&raw.lo>=0&&raw.hi<=127&&raw.lo<=raw.hi?Array.from({length:raw.hi-raw.lo+1},(_,i)=>raw.lo+i).filter(m=>![1,3,6,8,10].includes(m%12)).length:0;}
function layoutShape(raw,engine,capacity=layoutCapacity(raw)){
 if(!raw||raw.version!==1||capacity<12||capacity>75||!engine.compactWindows(capacity).some(r=>r.lo===raw.lo&&r.hi===raw.hi)||!Array.isArray(raw.rows)||!raw.rows.length||raw.rows.length>30000)throw Error('Adaptación compacta no válida.');
 const seen=new Set(),rows=raw.rows.map(n=>{
  if(!Number.isFinite(n.beat)||n.beat<0||!Number.isFinite(n.duration)||n.duration<=EPS||!Number.isInteger(n.midi)||n.midi<0||n.midi>127||!Number.isInteger(n.key)||n.key<raw.lo||n.key>raw.hi||(n.key-n.midi)%12)throw Error('Nota inválida en la adaptación compacta.');
  const id=layoutKey(n.beat,n.midi);if(seen.has(id))throw Error('Notas duplicadas en la adaptación compacta.');seen.add(id);return {beat:n.beat,duration:n.duration,midi:n.midi,key:n.key};
 });return {version:1,lo:raw.lo,hi:raw.hi,rows};
}
function matchesLayout(layout,notes){
 if(!layout||layout.rows.length!==notes.length)return false;
 const index=new Map(layout.rows.map(n=>[layoutKey(n.beat,n.midi),n]));
 return notes.every(n=>{const row=index.get(layoutKey(n.beat,n.midi));return row&&Math.abs(row.duration-n.duration)<2*EPS;});
}
function readLayouts(xml,V,engine){
 const nodes=[...V.parseDoc(xml).querySelectorAll('miscellaneous-field')],legacy=nodes.filter(n=>n.getAttribute('name')===LAYOUT_META),multi=nodes.filter(n=>n.getAttribute('name')===LAYOUTS_META),out={};
 if(legacy.length>1||multi.length>1||[...legacy,...multi].some(n=>n.textContent.length>4*1024*1024))throw Error('Adaptación duplicada o demasiado extensa.');
 if(legacy.length)out[12]=layoutShape(JSON.parse(legacy[0].textContent),engine,12);
 if(multi.length){const payload=JSON.parse(multi[0].textContent);if(payload?.version!==2||!Array.isArray(payload.layouts)||payload.layouts.length>63)throw Error('Adaptaciones por dispositivo no válidas.');
 for(const entry of payload.layouts){const capacity=entry?.capacity;if(!Number.isInteger(capacity)||capacity<13||capacity>75||Object.hasOwn(out,capacity))throw Error('Registro de teclado duplicado o no válido.');out[capacity]=layoutShape(entry.layout,engine,capacity);}}
 return out;
}
function readLayout(xml,V,engine,capacity=12){return readLayouts(xml,V,engine)[capacity]||null;}
function putLayouts(xml,layouts,V,engine){
 const doc=V.parseDoc(xml);for(const n of [...doc.querySelectorAll('miscellaneous-field')].filter(n=>[LAYOUT_META,LAYOUTS_META].includes(n.getAttribute('name'))))n.remove();
 const add=(name,value)=>{const misc=doc.querySelector('identification > miscellaneous');if(!misc)throw Error('Falta la identificación de Arcade.');const text=JSON.stringify(value);if(text.length>4*1024*1024)throw Error('Las adaptaciones superan el espacio admitido.');const n=doc.createElementNS(doc.documentElement.namespaceURI,'miscellaneous-field');n.setAttribute('name',name);n.textContent=text;misc.append(n);};
 if(layouts[12])add(LAYOUT_META,layoutShape(layouts[12],engine,12));const others=Object.entries(layouts).filter(([k])=>Number(k)!==12).map(([k,layout])=>({capacity:Number(k),layout:layoutShape(layout,engine,Number(k))}));if(others.length)add(LAYOUTS_META,{version:2,layouts:others});return V.xml(doc);
}
function putLayout(xml,layout,V,engine){const layouts=readLayouts(xml,V,engine),capacity=layout?layoutCapacity(layout):12;if(layout)layouts[capacity]=layout;else delete layouts[capacity];return putLayouts(xml,layouts,V,engine);}
function suggestLayout(notes,piece,clock,engine,capacity=12){
 if(!notes.length||!engine?.compactAutomatic)return null;
 const full=engine.challenge(piece,notes,[],clock),map=engine.compactAutomatic(full,capacity);if(!map)return null;
 const targetKeys=new Map(full.sourceTargets.map((n,i)=>[layoutKey(n.beat,full.notes[i].midi),map.keys[i]]));
 return layoutShape({version:1,lo:map.lo,hi:map.hi,rows:notes.map(n=>({beat:n.beat,duration:n.duration,midi:n.midi,key:targetKeys.get(layoutKey(n.beat,n.midi))??engine.foldPitch(n.midi,map.lo,map.hi)}))},engine);
}
function materializeLayout(full,layout,engine,writtenBeat=b=>b){
 const capacity=layoutCapacity(layout),l=layoutShape(layout,engine,capacity),idx=new Map(l.rows.map(n=>[layoutKey(n.beat,n.midi),n.key])),automatic=engine.compactAutomatic(full,capacity);
 if(!automatic)throw Error('No se puede comprobar la adaptación compacta.');
 const keys=full.notes.map((n,i)=>idx.get(layoutKey(writtenBeat(full.sourceTargets[i]?.beat),n.midi)));
 const map={version:1,...(capacity===12?{}:{capacity}),signature:automatic.signature,lo:l.lo,hi:l.hi,keys};
 if(!engine.validCompactMap(full,map,automatic,capacity))throw Error('La adaptación compacta no coincide con la melodía interpretada.');
 // If no compact game is needed, keep the full keyboard exactly as before.
 return !engine.compactRange(full,capacity)&&keys.every((k,i)=>k===full.notes[i].midi)?null:map;
}
function layoutFromMap(full,map,notes,engine,writtenBeat=b=>b){
 const capacity=layoutCapacity(map);if(capacity<12||!engine.validCompactMap(full,map,engine.compactAutomatic(full,capacity),capacity)||!notes.length)return null;
 const choices=new Map();for(let i=0;i<full.notes.length;i++){const id=layoutKey(writtenBeat(full.sourceTargets[i]?.beat),full.notes[i].midi),key=map.keys[i];if(choices.has(id)&&choices.get(id)!==key)return null;choices.set(id,key);}
 try{return layoutShape({version:1,lo:map.lo,hi:map.hi,rows:notes.map(n=>({beat:n.beat,duration:n.duration,midi:n.midi,key:choices.get(layoutKey(n.beat,n.midi))??engine.foldPitch(n.midi,map.lo,map.hi)}))},engine);}catch{return null;}
}
async function open(options,V){
 if(!root.PulsoImport)throw Error('No se puede leer esta partitura.');
 const parse=text=>root.PulsoImport.read(new File([text],'melodia.musicxml',{type:'application/vnd.recordare.musicxml+xml'}));
 let sourceXml=options.xml,piece=await parse(sourceXml),edges=V.boundaries(piece),end=edges.at(-1),sourceRows=V.choices(piece);
 if(!sourceRows.length)throw Error('La partitura no contiene notas editables.');
 let savedCfg=null,configWarning='';try{savedCfg=options.principal?V.checkedConfig(piece,options.principal):V.readMetadata(sourceXml,piece);}catch(e){configWarning='No se pudo verificar la configuración previa. Se ha preparado una propuesta nueva, sin sobrescribir el original.';}
 if(savedCfg)piece.arcadePrincipal=savedCfg;
 const labels=xml=>Array.from(V.parseDoc(xml).documentElement.querySelector('part')?.children||[]).filter(n=>n.localName==='measure').map((n,i)=>n.getAttribute('number')||String(i+1));
 let measureLabels=labels(sourceXml);const barLabel=i=>measureLabels[i]||String(i+1);
 const initialSource=sourceRows.find(r=>r.id===options.initialTrackId)||sourceRows.find(r=>r.id===savedCfg?.trackId)||(!V.requiresVoice(piece)?sourceRows.find(r=>String(r.t.xmlStaff)==='1'):null)||sourceRows.find(r=>r.index===V.suggestion(piece))||sourceRows[0];
 let existing=savedCfg?.kind!=='source'&&savedCfg?sourceRows.find(r=>r.id===savedCfg.trackId):null;
 let model=existing?.t.xmlPart?{doc:V.parseDoc(sourceXml),id:existing.t.xmlPart}:null;
 let source=sourceRows.filter(r=>r!==existing),originalRows=[],srcById=new Map(),palette=new Map();const transpose=t=>Number(options.transpose?options.transpose(piece,t):t.transpose)||0;
 let count=0;const nextId=()=> 'a'+(++count);
 const sourceNote=(r,n,j)=>({...n,uid:'s'+r.index+'-'+j,row:r.id,midi:n.midi+transpose(r.t),keyFifths:options.keyShift?options.keyShift(n.keyFifths,transpose(r.t)):n.keyFifths,cuts:[{trackId:r.id,eventId:V.eventId(n,r.t,r.index,j),midi:n.midi,start:n.beat,end:n.beat+n.duration,lo:n.beat,hi:n.beat+n.duration}]});
 function rebuildRows(){
  sourceRows=V.choices(piece);existing=savedCfg?.kind!=='source'&&savedCfg?sourceRows.find(r=>r.id===savedCfg.trackId):null;
  source=sourceRows.filter(r=>r!==existing);model=existing?.t.xmlPart?{doc:V.parseDoc(sourceXml),id:existing.t.xmlPart}:null;
  measureLabels=labels(sourceXml);edges=V.boundaries(piece);end=edges.at(-1);
  palette=new Map(source.map((r,i)=>[r.id,COLORS[i%COLORS.length]]));palette.set(ARC,'#159978');
  originalRows=source.map(r=>({...r,name:r.t.name||'Pista '+(r.index+1),notes:r.t.notes.map((n,j)=>sourceNote(r,n,j)).filter(n=>n.midi>=12&&n.midi<=127&&!r.t.percussion)}));
  for(const [j,t] of (piece.playbackOnlyTracks||[]).entries()){const id='@percussion:'+j;palette.set(id,'#87939d');originalRows.push({id,t,name:t.name||'Percusión',notes:(t.notes||[]).filter(n=>Number.isInteger(n.midi)&&n.midi>=12&&n.midi<=127).map((n,i)=>({...n,uid:'p'+j+'-'+i,row:id,cuts:[],percussion:true}))});}
  srcById=new Map(originalRows.map(r=>[r.id,r]));
 }
 rebuildRows();
 const allFromTracks=rs=>{const rows=rs.flatMap(r=>srcById.get(r.id)?.notes||[]),chosen=root.PracticaArcade?.melody&&root.PracticaArcade?.monophonicTargets?root.PracticaArcade.monophonicTargets(root.PracticaArcade.melody(rows,[]).targets).targets:V.upper(rows);return sort(chosen.map(n=>({...segment(rows.find(x=>x.uid===n.uid)||n,n.beat,n.beat+n.duration),uid:nextId(),row:ARC})));};
 const allFromTrack=r=>allFromTracks([r]);
 let independent=[],legacy=savedCfg?.kind==='legacy',notes;
 function loadGuide(){
  if(!existing)throw Error('La melodía Arcade no se encuentra en el documento editado.');
  const used=new Set();notes=sort(existing.t.notes.map(n=>{const cuts=(savedCfg?.cuts||[]).filter(c=>!used.has(cutKey(c))&&Math.abs(c.lo-n.beat)<EPS&&c.hi<=n.beat+n.duration+EPS&&(c.midi+transpose(srcById.get(c.trackId)?.t||{})===n.midi));cuts.forEach(c=>used.add(cutKey(c)));return {...n,uid:nextId(),row:ARC,cuts};}));
  independent=(savedCfg?.cuts||[]).filter(c=>!used.has(cutKey(c)));
 }
 if(existing)loadGuide();else{const requested=Array.isArray(options.initialTrackIds)?source.filter(r=>options.initialTrackIds.includes(r.id)):[];notes=requested.length?allFromTracks(requested):allFromTrack(initialSource);}
 const engine=root.PracticaArcade,deviceCapacity=()=>engine?.deviceCapacity?.()||12;
 let capacity=deviceCapacity(),savedLayouts={},savedLayout=null,draftLayout=null,compactView='original',cachedNotes=null,cachedLayout=null,compactWarning='',compactTouched=false,touchedCapacities=new Set();
 try{const embedded=engine?readLayouts(options.xml,V,engine):{};const priors={...embedded,...options.priorLayouts,...(options.priorLayout?{[layoutCapacity(options.priorLayout)]:options.priorLayout}:{})};for(const [k,l] of Object.entries(priors)){if(matchesLayout(l,notes))savedLayouts[k]=l;else compactWarning='Una adaptación anterior no coincide con la melodía actual.';}}catch{compactWarning='La adaptación anterior no se pudo comprobar.';}
 savedLayout=savedLayouts[capacity]||null;if(options.hadPriorCompact&&!savedLayout)compactWarning=compactWarning||'La adaptación anterior se conserva mientras no cambies la melodía.';

 let dirty=false,busy=false,modified=false,active=ARC,visible=new Set([ARC]),chosen=new Set(),range=null,rangeAnchor=null,cursor=edges[0],step=.25,px=48,rowHeight=22,mode='browse',view='roll',clip=null,measureClip=null,undo=[],redo=[],gesture=null,closed=false,scoreTicket=0;
 const d=root.document,el=(tag,cls='',text='')=>{const e=d.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e},button=(text,action,cls='',label=text)=>{const b=el('button','as-button '+cls,text);b.type='button';b.setAttribute('aria-label',label);b.title=label;b.onclick=action;return b;};
 const dlg=el('dialog','as-dialog'),head=el('header','as-header'),title=el('div','as-title'),titleText=el('h2','',options.initialTitle||piece.title||'Partitura'),small=el('small','','EDITOR ARCADE'),closeBtn=button('Cerrar',close,'as-plain'),saveBtn=button('Guardar',()=>persist(true),'as-primary',options.saveLabel||'Guardar versión Arcade');title.append(small,titleText);head.append(closeBtn,title,saveBtn);dlg.setAttribute('aria-label','Editor de melodía Arcade');
 const transport=el('div','as-transport'),prevBtn=button('⏮',()=>jump(-1),'as-icon','Compás anterior'),playBtn=button('▶',()=>playing||playPending?pause():play(),'as-icon as-play-toggle','Reproducir'),stopBtn=button('■',stop,'as-icon','Detener'),nextBtn=button('⏭',()=>jump(1),'as-icon','Compás siguiente'),position=el('output','as-position'),mixBtn=button('Oír selección',()=>{pause();mix=!mix;refreshButtons();},'as-mix','Escuchar conjunto o pistas seleccionadas');
 const icon=(b,path)=>{b.textContent='';const svg=d.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');for(const code of path){const p=d.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',code);svg.append(p);}b.append(svg);};
 icon(prevBtn,['M18 5 8 12l10 7V5z','M5 5v14']);icon(playBtn,['m8 5 12 7-12 7V5z']);icon(stopBtn,['M6 6h12v12H6z']);icon(nextBtn,['M6 5l10 7-10 7V5z','M19 5v14']);
 transport.append(prevBtn,playBtn,stopBtn,nextBtn,position,mixBtn);
 const topHead=el('div','as-section-head'),topLabel=el('strong','','Pistas'),rangeBtn=button('Compases',()=>{mode=mode==='range'?'browse':'range';rangeAnchor=null;range=null;chosen.clear();refresh();if(mode==='range')status('Marca las pistas arriba y toca el primer y último compás.');},'','Seleccionar compases'),clearRange=button('×',()=>{range=null;rangeAnchor=null;mode='browse';refresh();},'as-icon','Quitar selección de compases');const allBtn=button('Todas',toggleAllTracks,'as-all','Seleccionar todas las pistas');topHead.append(topLabel,allBtn,rangeBtn,clearRange);
 const timeline=el('div','as-timeline'),board=el('div','as-board');
 timeline.append(board);const splitter=el('div','as-splitter');splitter.tabIndex=0;splitter.setAttribute('role','separator');splitter.setAttribute('aria-orientation','horizontal');splitter.setAttribute('aria-label','Ajustar altura de pistas y piano roll');splitter.title='Arrastra para ampliar o reducir la vista de pistas';splitter.append(el('span','as-grip'));
 const lowerHead=el('div','as-section-head as-lower-head'),trackLabel=el('strong'),rollBtn=button('Barras',()=>setView('roll')),scoreBtn=button('Partitura',()=>setView('score'));lowerHead.append(trackLabel,rollBtn,scoreBtn);
 const tools=el('div','as-tools'),selectBtn=button('Seleccionar',()=>{mode=mode==='select'?'browse':'select';chosen.clear();range=null;rangeAnchor=null;refresh();},'','Seleccionar varias notas'),addBtn=button('+ Nota',()=>{if(active!==ARC){selectTrack(ARC);}mode=mode==='add'?'browse':'add';chosen.clear();range=null;refresh();},'','Añadir nota'),grid=el('select','as-grid');grid.setAttribute('aria-label','Resolución de la cuadrícula');for(const [v,t] of [[1,'Negra'],[.5,'Corchea'],[.25,'Semicorchea'],[1/3,'Tresillo'],[.125,'Fusa']]){const o=el('option','',t);o.value=v;grid.append(o)}grid.value=String(step);grid.onchange=()=>{step=Number(grid.value);refresh();};const zoomAxis=el('select','as-grid as-zoom-axis');zoomAxis.setAttribute('aria-label','Eje de zoom');for(const [v,t] of [['time','Tiempo ↔'],['pitch','Altura ↕'],['both','Ambos']]){const o=el('option','',t);o.value=v;zoomAxis.append(o)}const zoomOut=button('−',()=>zoom(.8,zoomAxis.value),'as-icon','Reducir zoom'),zoomIn=button('+',()=>zoom(1.25,zoomAxis.value),'as-icon','Ampliar zoom');icon(selectBtn,['M5 5h14v14H5z','M5 5v1','M19 19v-1']);selectBtn.append(el('span','','Seleccionar'));selectBtn.classList.add('as-with-icon','as-select-notes');icon(addBtn,['M12 19h9','m16 3 5 5L8 21l-5 1 1-5L16 3z','m13 6 5 5']);addBtn.append(el('span','','Nota'));addBtn.classList.add('as-with-icon');const zoomGroup=el('div','as-zoom-group');zoomGroup.append(zoomAxis,zoomOut,zoomIn);tools.append(selectBtn,addBtn,grid,zoomGroup);
 const compactControls=el('div','as-compact-controls'),compactInfo=el('div','as-compact-info'),compactLabel=el('strong'),compactCount=el('small'),proposeBtn=button('Proponer',proposeCompact,'','Proponer adaptación automática'),compareBtn=button('Ver original',compareCompact,'','Comparar original y adaptación'),applyBtn=button('Aplicar',applyCompact,'as-primary','Aplicar adaptación compacta'),discardBtn=button('×',discardCompact,'as-icon','Descartar propuesta compacta'),resetCompactBtn=button('Quitar',removeCompact,'','Quitar adaptación guardada');
 compactInfo.append(compactLabel,compactCount);compactControls.append(compactInfo,proposeBtn,compareBtn,applyBtn,discardBtn,resetCompactBtn);
 const roll=el('div','as-roll'),rollContent=el('div','as-roll-content'),keys=el('div','as-keys'),gridCanvas=el('div','as-grid-canvas'),noteLayer=el('div','as-note-layer'),rollCursor=el('div','as-cursor'),rangeLayer=el('div','as-range'),box=el('div','as-box');rollContent.append(keys,gridCanvas);const compactBand=el('div','as-compact-band'),gridLines=el('div','as-roll-grid-lines'),measureLines=el('div','as-roll-measure-lines'),rollRuler=el('div','as-roll-ruler'),rollNumbers=el('div','as-roll-numbers');rollRuler.append(rollNumbers);gridCanvas.append(compactBand,gridLines,measureLines,rangeLayer,noteLayer,rollCursor,box);roll.append(rollRuler,rollContent);
 const scorePane=el('div','as-score-pane');scorePane.hidden=true;const footer=el('footer','as-footer'),copyBtn=button('Copiar',copy),pasteBtn=button('Pegar',paste),deleteBtn=button('Borrar',removeSelected),undoBtn=button('↶',()=>history(undo,redo),'as-icon','Deshacer'),redoBtn=button('↷',()=>history(redo,undo),'as-icon','Rehacer'),more=el('details','as-more'),moreMenu=el('div','as-menu'),moreLabel=el('summary','as-button','⋯');moreLabel.setAttribute('aria-label','Más opciones');
 const reset=button('Usar pista activa como melodía',()=>{try{if(draftLayout)throw Error('Aplica o descarta la propuesta primero.');if(active===ARC)throw Error('Selecciona una pista original arriba.');const r=srcById.get(active);if(!r?.notes.length||r.t.percussion||r.t.playbackOnly)throw Error('No hay notas melódicas en esta pista.');remember();notes=allFromTrack(r);independent=[];legacy=false;selectTrack(ARC);status('Melodía superior copiada. Puedes editarla.');}catch(e){status(e.message)}});
 const clear=button('Vaciar melodía Arcade',()=>{if(draftLayout){status('Aplica o descarta la propuesta primero.');return;}if(!notes.length)return;remember();notes=[];independent=[];legacy=false;selectTrack(ARC);status('Pista Arcade vacía. Copia notas de las otras pistas.');});
 const restore=button('Restaurar acompañamiento de selección',()=>{if(draftLayout){status('Aplica o descarta la propuesta primero.');return;}if(active!==ARC){status('Selecciona notas de Arcade.');return;}const selected=notes.filter(x=>chosen.has(x.uid)||range&&overlap(x,...range));if(!selected.length){status('Selecciona notas o compases de Arcade.');return;}remember();for(const n of notes)if(selected.includes(n)){n.cuts=[];n.autoMatch=false;}if(range)independent=independent.flatMap(c=>c.hi<=range[0]+EPS||c.lo>=range[1]-EPS?[c]:[]);legacy=false;refresh();status('Las notas de origen seleccionadas vuelven al acompañamiento.');});
 const repeatBtn=button('Repetir',repeatWhole,'as-repeat','Repetir compases seleccionados');repeatBtn.hidden=true;const exportBtn=button('Compartir MusicXML…',()=>persist(false));for(const b of [reset,clear,restore,exportBtn])b.addEventListener('click',()=>more.open=false);moreMenu.append(reset,clear,restore,exportBtn);more.append(moreLabel,moreMenu);
 icon(deleteBtn,['M3 6h18','M8 6V3h8v3','M5 6l1 15h12l1-15','M10 10v7','M14 10v7']);deleteBtn.append(el('span','','Borrar'));deleteBtn.classList.add('as-with-icon','as-delete');const octaveDown=button('−8ª',()=>shiftOctave(-12),'as-octave','Bajar selección una octava'),octaveUp=button('+8ª',()=>shiftOctave(12),'as-octave','Subir selección una octava');footer.append(copyBtn,pasteBtn,deleteBtn,repeatBtn,octaveDown,octaveUp,undoBtn,redoBtn,more);
 const msg=el('div','as-status');msg.hidden=true;msg.setAttribute('role','status');const topControls=el('div','as-top-controls'),rollControls=el('div','as-roll-controls');topControls.append(transport,topHead);rollControls.append(lowerHead,tools);
 dlg.append(head,topControls,timeline,splitter,rollControls,compactControls,roll,scorePane,msg,footer);d.body.append(dlg);
 let syncScroll=false,frameReq=0,layoutWidth=0,topPitch=127,bottomPitch=12,scrollCenter=true,scoreLayout=null,scoreStrip=null,scoreAt=-1,splitRatio=null,splitDrag=null;
 const touchPoints=new Map();let pinch=null,pinchUsed=false,pinchFrame=0,pinchNext=null,lastBlankTap=null;
 let statusTimer=0;
 function status(s=''){clearTimeout(statusTimer);msg.textContent=s;msg.hidden=!s;if(s)statusTimer=setTimeout(()=>{msg.hidden=true;msg.textContent='';},4200);}
 function splitSpace(){return Math.max(0,dlg.clientHeight-[head,topControls,splitter,rollControls,compactControls,msg,footer].reduce((n,e)=>n+(e.hidden?0:e.offsetHeight),0));}
 function applySplit(r=splitRatio,redraw=true){const available=splitSpace(),min=Math.min(76,available*.42),max=Math.max(min,available- Math.min(90,available*.45));if(r!==null&&available){const h=clamp(r*available,min,max);timeline.style.flex='0 0 '+h+'px';timeline.style.minHeight=min+'px';timeline.style.maxHeight='none';splitRatio=h/available;}
  splitter.setAttribute('aria-valuemin',String(Math.round(min/Math.max(1,available)*100)));splitter.setAttribute('aria-valuemax',String(Math.round(max/Math.max(1,available)*100)));splitter.setAttribute('aria-valuenow',String(Math.round(timeline.clientHeight/Math.max(1,available)*100)));if(redraw)requestRender();}
 function resetSplit(){splitRatio=null;timeline.style.flex='';timeline.style.minHeight='';timeline.style.maxHeight='';applySplit();}
 splitter.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.preventDefault();splitDrag={id:e.pointerId,y:e.clientY,height:timeline.clientHeight};splitter.setPointerCapture?.(e.pointerId);splitter.classList.add('as-dragging');});
 splitter.addEventListener('pointermove',e=>{if(splitDrag?.id!==e.pointerId)return;applySplit((splitDrag.height+e.clientY-splitDrag.y)/Math.max(1,splitSpace()));});
 function endSplit(e){if(splitDrag?.id===e.pointerId){splitDrag=null;splitter.classList.remove('as-dragging');}}
 splitter.addEventListener('pointerup',endSplit);splitter.addEventListener('pointercancel',endSplit);splitter.addEventListener('lostpointercapture',endSplit);
 splitter.addEventListener('dblclick',resetSplit);
 splitter.addEventListener('keydown',e=>{if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;e.preventDefault();const space=Math.max(1,splitSpace());applySplit(e.key==='Home'?0:e.key==='End'?1:(timeline.clientHeight+(e.key==='ArrowDown'?24:-24))/space);});
 function barIndex(b){let l=0,h=edges.length-1;while(l+1<h){const mid=(l+h)>>1;if(edges[mid]<=b+EPS)l=mid;else h=mid;}return Math.min(l,edges.length-2);}
 const snap=b=>snapInBar(b,edges,step),fmt=b=>Number(b.toFixed(2));
 let meterChanges=[{beat:0,value:piece.meter||[4,4]},...(piece.meters||[])].sort((a,b)=>a.beat-b.beat);
 const metricUnit=b=>4/(meterChanges.findLast(m=>m.beat<=b+EPS)?.value?.[1]||4);
 const positionText=()=>{const i=barIndex(cursor);return 'C. '+barLabel(i)+' · '+fmt((cursor-edges[i])/metricUnit(edges[i])+1);};
 function snapshot(){return {sourceXml,piece,savedCfg,notes:notes.map(n=>({...n,cuts:(n.cuts||[]).map(c=>({...c}))})),independent:independent.map(c=>({...c})),legacy,modified,savedLayouts:{...savedLayouts},touchedCapacities:[...touchedCapacities],compactTouched};}
 function remember(compactOnly=false){pause();undo.push(snapshot());if(undo.length>48)undo.shift();redo=[];dirty=true;if(!compactOnly){modified=true;draftLayout=null;compactView='original';cachedNotes=null;}}
 function history(from,to){if(!from.length)return;pause();to.push(snapshot());const v=from.pop();if(v.sourceXml!==sourceXml){sourceXml=v.sourceXml;piece=v.piece;savedCfg=v.savedCfg;rebuildRows();resetTiming();cursor=clamp(cursor,0,end);visible=new Set([...visible].filter(id=>id===ARC||srcById.has(id)));if(!visible.has(active))active=[...visible].at(-1)||ARC;range=null;rangeAnchor=null;}notes=v.notes;independent=v.independent;legacy=v.legacy;modified=v.modified;savedLayouts={...v.savedLayouts};savedLayout=savedLayouts[capacity]||null;touchedCapacities=new Set(v.touchedCapacities);compactTouched=!!v.compactTouched;draftLayout=null;compactView='original';cachedNotes=null;dirty=true;chosen.clear();refresh();status(from===undo?'Cambio deshecho.':'Cambio rehecho.');}
 function trackRows(){return [{id:ARC,name:'Melodía Arcade',notes},...originalRows];}
 function visibleNotes(){return trackRows().filter(r=>visible.has(r.id)).flatMap(r=>r.notes);}
 function suggested(){if(cachedNotes!==notes){cachedNotes=notes;try{cachedLayout=suggestLayout(notes,piece,clock,engine,capacity);}catch{cachedLayout=null;}}return cachedLayout;}
 function displayedLayout(){return draftLayout||savedLayout||suggested();}
 function projected(){return active===ARC&&view==='roll'&&compactView==='proposal'&&!!(draftLayout||savedLayout);}
 function visualNotes(){const rows=visibleNotes();if(!projected())return rows;const map=new Map(displayedLayout().rows.map(n=>[layoutKey(n.beat,n.midi),n.key]));return rows.map(n=>n.row===ARC?{...n,originalMidi:n.midi,midi:map.get(layoutKey(n.beat,n.midi))??n.midi}:n);}
 function proposeCompact(){if(!notes.length)return;try{const plan=suggested();if(!plan)throw Error('No se pudo calcular el rango compacto.');pause();draftLayout=plan;compactView='proposal';scrollCenter=true;refresh();status('Vista previa: azul = nota desplazada. El sonido original no cambia. Aplica o descarta la propuesta.');}catch(e){status(e.message);}}
 function compareCompact(){pause();compactView=projected()?'original':'proposal';scrollCenter=true;refresh();}
 function applyCompact(){if(!draftLayout)return;remember(true);compactTouched=true;touchedCapacities.add(capacity);savedLayout=draftLayout;savedLayouts={...savedLayouts,[capacity]:savedLayout};draftLayout=null;compactView='proposal';scrollCenter=true;refresh();status('Adaptación definida. Guarda para utilizar estas teclas en Arcade.');}
 function discardCompact(){draftLayout=null;compactView='original';scrollCenter=true;refresh();status('Propuesta descartada. La melodía no ha cambiado.');}
 function removeCompact(){if(!savedLayout)return;remember(true);compactTouched=true;touchedCapacities.add(capacity);delete savedLayouts[capacity];savedLayout=null;draftLayout=null;compactView='original';scrollCenter=true;refresh();status('Adaptación eliminada. Arcade volverá a calcularla automáticamente.');}
 function shiftCompact(delta){
  if(!projected())return;const plan=displayedLayout(),selected=new Set(noteSelection().filter(n=>n.row===ARC).map(n=>layoutKey(n.beat,n.midi)));if(!selected.size)return;
  const rows=plan.rows.map(n=>selected.has(layoutKey(n.beat,n.midi))?{...n,key:n.key+delta}:n);
  if(rows.some(n=>n.key<plan.lo||n.key>plan.hi)){status('Esa octava queda fuera de las '+capacity+' teclas blancas.');return;}
  draftLayout={...plan,rows};compactView='proposal';scrollCenter=true;refresh();status('Octava de las teclas ajustada. Aplica o descarta la propuesta.');
 }
 function refreshCompact(){for(const [k,l] of Object.entries(savedLayouts))if(!matchesLayout(l,notes))delete savedLayouts[k];if(!draftLayout&&deviceCapacity()!==capacity){capacity=deviceCapacity();cachedNotes=null;compactView='original';scrollCenter=true;}savedLayout=savedLayouts[capacity]||null;const plan=displayedLayout(),preview=projected();compactControls.hidden=view!=='roll'||active!==ARC||!plan;
  if(!plan)return;if(active===ARC&&(plan.lo<bottomPitch||plan.hi>topPitch))scrollCenter=true;const outside=notes.filter(n=>n.midi<plan.lo||n.midi>plan.hi).length,shifted=plan.rows.filter(n=>n.midi!==n.key).length;
  compactLabel.textContent=capacity+' blancas · '+noteName(plan.lo)+'–'+noteName(plan.hi);compactCount.textContent=preview?shifted+' desplazadas':outside+' fuera del rango';compactCount.classList.toggle('as-outside-count',!preview&&outside>0);
  proposeBtn.hidden=!!draftLayout;proposeBtn.textContent='Proponer';compareBtn.hidden=!draftLayout&&!savedLayout;compareBtn.textContent=preview?'Original':'Compacta';applyBtn.hidden=!draftLayout;discardBtn.hidden=!draftLayout;resetCompactBtn.hidden=!savedLayout||!!draftLayout;for(const b of [proposeBtn,compareBtn,applyBtn,discardBtn,resetCompactBtn])b.disabled=busy;
  compactControls.dataset.preview=String(preview);
 }
 function changeTracks(next,id){lastBlankTap=null;pause();if(active!==id){compactView='original';}visible=next;active=id;chosen.clear();range=null;rangeAnchor=null;mode='browse';scrollCenter=true;refresh();status();}
 function selectTrack(id,multi=false){if(!multi){changeTracks(new Set([id]),id);return;}const next=new Set(visible);if(next.has(id))next.delete(id);else next.add(id);changeTracks(next,next.has(active)?active:next.has(id)?id:[...next].at(-1)??null);}
 function toggleAllTracks(){const rows=trackRows();if(visible.size===rows.length){changeTracks(new Set(),null);return;}changeTracks(new Set(rows.map(r=>r.id)),active??ARC);}
 function shiftOctave(delta){if(projected()){shiftCompact(delta);return;}if(active!==ARC||draftLayout)return;const selected=noteSelection().filter(n=>n.row===ARC);if(!selected.length||selected.some(n=>n.midi+delta<12||n.midi+delta>127))return;const ids=new Set(selected.map(n=>n.uid));remember();notes=notes.map(n=>ids.has(n.uid)?{...n,midi:n.midi+delta}:n);legacy=false;chosen=ids;range=null;scrollCenter=true;refresh();status(selected.length+(selected.length===1?' nota desplazada':' notas desplazadas')+' una octava en la melodía. Puedes deshacerlo.');}
 function setCursor(b,follow=false){cursor=clamp(b,0,end);drawCursors();if(follow){const scroller=view==='score'?timeline:roll,x=cursor*px,available=scroller.clientWidth-gutter(scroller);if(x<scroller.scrollLeft||x>scroller.scrollLeft+available-28){scroller.scrollLeft=Math.max(0,x-available*.18);if(view==='roll')timeline.scrollLeft=roll.scrollLeft;requestRender();}}}
 function trackGutter(){return Number.parseFloat(getComputedStyle(dlg).getPropertyValue('--as-gutter'))||96;}
 function gutter(scroller=roll){return scroller===timeline?trackGutter():Number.parseFloat(getComputedStyle(keys).width)||46;}
 function localPoint(x,y){const r=roll.getBoundingClientRect();return {x:Math.max(0,x-r.left-gutter()),y:y-r.top-rollRuler.offsetHeight};}
 function setZoom(newPx,newHeight,anchor,point){
  const nextPx=clamp(newPx,16,256),nextH=clamp(newHeight,16,52);
  if(Math.abs(nextPx-px)>.02||Math.abs(nextH-rowHeight)>.02){px=nextPx;rowHeight=nextH;refresh();}
  roll.scrollLeft=Math.max(0,anchor.beat*px-point.x);roll.scrollTop=Math.max(0,anchor.row*rowHeight-point.y);timeline.scrollLeft=roll.scrollLeft;requestRender();
 }
 function zoom(r,axis='time'){const point={x:Math.max(1,(roll.clientWidth-gutter())/2),y:Math.max(0,(roll.clientHeight-rollRuler.offsetHeight)/2)};setZoom(axis==='pitch'?px:px*r,axis==='time'?rowHeight:rowHeight*r,{beat:(roll.scrollLeft+point.x)/px,row:(roll.scrollTop+point.y)/rowHeight},point);}
 function pinchGeometry(){const [a,b]=[...touchPoints.values()];if(!a||!b)return null;return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,dx:Math.abs(a.x-b.x),dy:Math.abs(a.y-b.y),distance:Math.max(12,Math.hypot(a.x-b.x,a.y-b.y))};}
 function beginPinch(){const g=pinchGeometry();if(!g)return;lastBlankTap=null;pause();gesture=null;box.hidden=true;drawRoll();const p=localPoint(g.x,g.y);pinch={distance:g.distance,dx:g.dx,dy:g.dy,axis:g.dx>=g.dy*1.65?'time':g.dy>=g.dx*1.65?'pitch':'both',px,rowHeight,anchor:{beat:(roll.scrollLeft+p.x)/px,row:(roll.scrollTop+p.y)/rowHeight}};pinchUsed=true;}
 function flushPinch(){if(pinchFrame)cancelAnimationFrame(pinchFrame);pinchFrame=0;if(!pinchNext)return;const q=pinchNext;pinchNext=null;setZoom(q.px,q.height,q.anchor,q.point);}
 function trackTouch(e){if(e.pointerType!=='touch')return;
  touchPoints.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(touchPoints.size>=2||pinchUsed){e.preventDefault();e.stopImmediatePropagation();if(touchPoints.size>=2&&!pinch)beginPinch();for(const id of touchPoints.keys())try{roll.setPointerCapture(id);}catch{}}
 }
 roll.addEventListener('pointerdown',trackTouch,true);
 roll.addEventListener('pointermove',e=>{if(e.pointerType!=='touch'||!touchPoints.has(e.pointerId))return;touchPoints.set(e.pointerId,{x:e.clientX,y:e.clientY});if(!pinchUsed)return;e.preventDefault();e.stopImmediatePropagation();const g=pinchGeometry();if(pinch&&g){const axis=pinch.axis,ratio=axis==='time'?g.dx/Math.max(12,pinch.dx):axis==='pitch'?g.dy/Math.max(12,pinch.dy):g.distance/pinch.distance;pinchNext={px:axis==='pitch'?pinch.px:pinch.px*ratio,height:axis==='time'?pinch.rowHeight:pinch.rowHeight*ratio,anchor:pinch.anchor,point:localPoint(g.x,g.y)};if(!pinchFrame)pinchFrame=requestAnimationFrame(flushPinch);}},true);
 function endTouch(e){if(!touchPoints.has(e.pointerId))return;touchPoints.delete(e.pointerId);if(!pinchUsed)return;e.preventDefault();e.stopImmediatePropagation();if(touchPoints.size<2){flushPinch();pinch=null;}if(!touchPoints.size)pinchUsed=false;}
 roll.addEventListener('contextmenu',e=>e.preventDefault());roll.addEventListener('pointerup',endTouch,true);roll.addEventListener('pointercancel',endTouch,true);
 // Safari can deliver native gesture events independently of Pointer Events.
 for(const type of ['gesturestart','gesturechange','gestureend'])roll.addEventListener(type,e=>e.preventDefault(),{passive:false});
 roll.addEventListener('wheel',e=>{if(!e.ctrlKey&&!e.metaKey)return;e.preventDefault();const p=localPoint(e.clientX,e.clientY),ratio=Math.exp(-e.deltaY*.008);const axis=e.shiftKey?'pitch':zoomAxis.value;setZoom(axis==='pitch'?px:px*ratio,axis==='time'?rowHeight:rowHeight*ratio,{beat:(roll.scrollLeft+p.x)/px,row:(roll.scrollTop+p.y)/rowHeight},p);},{passive:false});
 function updatePitch(){const ns=visualNotes();let lo=60,hi=72;if(ns.length){lo=ns.reduce((v,n)=>Math.min(v,n.midi),127);hi=ns.reduce((v,n)=>Math.max(v,n.midi),0);}const layout=active===ARC?displayedLayout():null;if(layout){lo=Math.min(lo,layout.lo);hi=Math.max(hi,layout.hi);}bottomPitch=clamp(lo-6,0,116);topPitch=clamp(hi+6,bottomPitch+11,127);}
 function rowY(m){return (topPitch-m)*rowHeight}
 function noteSelection(){const rows=visibleNotes();if(chosen.size)return rows.filter(n=>chosen.has(n.uid));if(range)return rows.filter(n=>overlap(n,...range));return [];}
 function chooseMeasure(i,id=null){pause();if(id&&id!==active){active=id;if(!visible.has(id)){visible=new Set([id]);rangeAnchor=null;}scrollCenter=true;}chosen.clear();if(mode==='range'){if(rangeAnchor===null){rangeAnchor=i;range=[edges[i],edges[i+1]];}else{range=[edges[Math.min(rangeAnchor,i)],edges[Math.max(rangeAnchor,i)+1]];rangeAnchor=null;}}else{range=[edges[i],edges[i+1]];}setCursor(edges[i],true);refresh();}
  function measureRange(){
  if(!range)throw Error('Selecciona el primer y el último compás.');
  const start=barIndex(range[0]),stop=edges.findIndex(b=>Math.abs(b-range[1])<EPS);
  if(stop<=start)throw Error('Selecciona compases completos.');
  return {start,count:stop-start};
 }
 function selectionParts(full,p){
  const cfg=full.arcadePrincipal,guide=V.choices(p).find(r=>r.id===cfg.trackId),guideId=guide?.t.xmlPart;
  if(!guideId)throw Error('La pista Arcade no se pudo identificar.');
  const byPart=r=>r.id===ARC?guideId:r.t?.xmlPart,rows=trackRows(),chosenRows=rows.filter(r=>visible.has(r.id)),allParts=[...V.parseDoc(full.xml).querySelectorAll('score-partwise > part')].map(n=>n.getAttribute('id'));
  if(!chosenRows.length)throw Error('Marca las pistas que quieras editar.');
  const selected=new Set(chosenRows.map(byPart));
  if(selected.has(undefined)||selected.has(null))throw Error('Hay pistas sin una parte MusicXML identificable.');
  if(chosenRows.length===rows.length)return {parts:allParts,guideId};
  if(rows.some(r=>selected.has(byPart(r))&&!visible.has(r.id)))throw Error('Para editar compases completos de un instrumento, marca todas sus voces/pentagramas.');
  return {parts:[...selected],guideId};
 }
 function rangeMelody(){
  const source=noteSelection();
  if(!source.length||source.some(n=>n.percussion))return null;
  let c=clipboard(source,range);if(!c)return null;
  if(!mono(c.rows)){const reduced=V.upper(c.rows);c={...c,rows:reduced.map(n=>segment(c.rows.find(q=>q.uid===n.uid)||n,n.beat,n.beat+n.duration))};}
  return c;
 }
 async function copyWhole(store=true){
  try{
   if(busy||projected()||draftLayout)throw Error('Cierra primero la vista previa de la adaptación.');
   const {start,count}=measureRange(),melody=rangeMelody();
   busy=true;dlg.inert=true;refreshButtons();
   const full=await complete(true),p=await parse(full.xml);
   let parts=null,problem='',guideId=null;
   try{({parts,guideId}=selectionParts(full,p));measureDocument(V,full.xml);}catch(e){problem=e.message;parts=null;}
   if(!parts&&!melody)throw Error(problem);
   const result={start,count,xml:full.xml,piece:p,edges:V.boundaries(p),parts,guideId,config:full.arcadePrincipal,melody,problem,originSourceXml:sourceXml};
   if(!store)return result;measureClip=result;clip=null;status(count+' '+(count===1?'compás copiado':'compases copiados')+(parts?' · '+parts.length+' '+(parts.length===1?'instrumento':'instrumentos'):' · solo melodía')+'. Sitúa el cursor y pulsa Pegar.'+(problem?' '+problem:''));
  }catch(e){status(e.message);}finally{busy=false;dlg.inert=false;refreshButtons();}
 }
 function choiceDialog(title,description,choices){
  const panel=el('dialog','as-measure-dialog'),h=el('h3','',title),p=el('p','',description),group=el('div','as-measure-choices');
  panel.append(h,p,group);const close=()=>{panel.close();panel.remove()};for(const [text,fn,primary=false] of choices){group.append(button(text,()=>{close();fn();},primary?'as-primary':''));}
  group.append(button('Cancelar',close,'as-plain'));panel.addEventListener('cancel',e=>{e.preventDefault();close();});panel.addEventListener('keydown',e=>e.stopPropagation());dlg.append(panel);panel.showModal();
 }
 async function structuralEdit(which,at,data){
  try{
   if(busy||projected()||draftLayout)throw Error('Cierra primero la vista previa de la adaptación.');
   busy=true;dlg.inert=true;refreshButtons();pause();
   const full=await complete(true),before=await parse(full.xml),cfg=full.arcadePrincipal,guidePart=V.choices(before).find(r=>r.id===cfg.trackId)?.t.xmlPart;
   if(!guidePart)throw Error('No se puede verificar la pista Arcade.');
   if(!data.parts)throw Error(data.problem||'Selecciona todas las voces del instrumento.');
   const edit=wholeMeasureEdit(V,full.xml,data,before,at,which),p=await parse(edit.xml);
   const config=verifyStructural(V,before,p,data,edit,which,guidePart,cfg);
   const xml=V.putMetadata({doc:V.parseDoc(edit.xml)},config);
   // No work is committed until the rebuilt notation and every source event
   // have been checked. The previous complete state is available via undo.
   V.readMetadata(xml,p);remember();
   sourceXml=xml;piece=p;savedCfg=config;piece.arcadePrincipal=config;rebuildRows();resetTiming();loadGuide();legacy=config.kind==='legacy';
   cursor=clamp(edges[Math.min(at,edges.length-2)],0,end);chosen.clear();range=null;rangeAnchor=null;
   const guideChanged=which==='insert'||which==='delete'||data.parts.includes(guidePart);
   if(guideChanged){savedLayouts={};savedLayout=null;compactTouched=true;}
   visible=new Set([...visible].filter(id=>id===ARC||srcById.has(id)));if(!visible.size)visible.add(ARC);if(!visible.has(active))active=[...visible].at(-1);scrollCenter=true;
   status((which==='insert'?'Compases insertados. Todo lo siguiente se ha desplazado.':which==='replace'?'Compases reemplazados.':which==='delete'?'Compases eliminados de toda la obra.':'Compases vaciados sin desplazar las demás pistas.')+' Puedes deshacerlo.');
   refresh();
  }catch(e){status(e.message||'La estructura no se pudo comprobar. No se ha modificado la partitura.');}finally{busy=false;dlg.inert=false;refreshButtons();}
 }
 function pasteWhole(){
  const data=measureClip,at=cursor>=end-EPS?edges.length-1:barIndex(cursor);if(!data)return;
  const here=at===edges.length-1?'al final de la obra':'desde el compás '+barLabel(at);
  const items=[];
  if(data.parts){
   if(at+data.count<=edges.length-1)items.push(['Pegar y reemplazar',()=>structuralEdit('replace',at,data),true]);
   items.push(['Pegar e insertar',()=>structuralEdit('insert',at,data)]);
  }
  if(active===ARC&&data.melody&&sourceXml===data.originSourceXml&&at+data.count<=edges.length-1)items.push(['Pegar solo en melodía Arcade',()=>{try{
   const offset=edges[at];if(data.edges.slice(data.start,data.start+data.count).some((b,i)=>Math.abs(data.edges[data.start+i+1]-b-(edges[at+i+1]-edges[at+i]))>EPS))throw Error('Los compases de destino deben tener la misma duración.');
   const incoming=pasteClip(data.melody,offset,end,nextId),next=overwrite(notes,incoming,nextId,[offset,edges[at+data.count]]);
   remember();notes=next;legacy=false;chosen=new Set(incoming.map(n=>n.uid));range=null;rangeAnchor=null;setCursor(offset);refresh();status('Melodía pegada, sin modificar los instrumentos originales. Puedes deshacerlo.');
  }catch(e){status(e.message);}}]);
  if(!items.length){status(data.problem||'Elige una posición donde quepan todos los compases.');return;}
  choiceDialog('Pegar '+data.count+' '+(data.count===1?'compás':'compases'),data.parts?'Se pegarán '+here+' en los '+data.parts.length+' instrumentos copiados. Reemplazar conserva la duración; insertar desplaza toda la obra y deja silencios en las pistas que no se copiaron.':'Solo se puede pegar la melodía. '+(data.problem||''),items);
 }
 async function repeatWhole(){
  const data=await copyWhole(false);if(!data)return;
  if(!data.parts){status(data.problem||'Selecciona instrumentos completos para repetir los compases.');return;}
  await structuralEdit('insert',data.start+data.count,data);
 }
 function clearArcadeRange(){
  const [lo,hi]=range,next=overwrite(notes,[],nextId,[lo,hi]);
  if(notes.length===next.length&&notes.every((n,i)=>n.beat===next[i].beat&&n.duration===next[i].duration))return;
  remember();notes=next;independent=independent.flatMap(c=>c.hi<=lo+EPS||c.lo>=hi-EPS?[c]:[...(c.lo<lo-EPS?[{...c,hi:lo}]:[]),...(c.hi>hi+EPS?[{...c,lo:hi}]:[])]);legacy=false;range=null;rangeAnchor=null;chosen.clear();refresh();status('Compases vaciados en la melodía Arcade; el acompañamiento original se conserva.');
 }
 async function deleteWhole(){
  try{
   const {start,count}=measureRange();
   if(visible.size===1&&visible.has(ARC)){clearArcadeRange();return;}
   if(busy)return;busy=true;dlg.inert=true;refreshButtons();
   const full=await complete(true),p=await parse(full.xml),{parts}=selectionParts(full,p);
   const all=parts.length===V.parseDoc(full.xml).querySelectorAll('score-partwise > part').length;
   const edit={start,count,parts},items=[['Vaciar compases',()=>structuralEdit('clear',start,edit),!all]];
   if(all)items.unshift(['Eliminar compases de toda la obra',()=>structuralEdit('delete',start,edit),true]);
   busy=false;dlg.inert=false;refreshButtons();
   choiceDialog('Borrar '+count+' '+(count===1?'compás':'compases'),all?'Eliminar desplaza todo lo siguiente. Vaciar conserva la duración.':'Vaciará los compases de los instrumentos seleccionados sin mover otras pistas.',items);
  }catch(e){status(e.message);}finally{busy=false;dlg.inert=false;refreshButtons();}
 }

 function copy(){if(mode==='range'&&range){copyWhole();return;}try{if(projected())throw Error('Muestra la melodía original para copiar notas.');const selected=noteSelection();if(!selected.length)throw Error('Selecciona notas en el piano roll o compases arriba.');if(selected.some(n=>n.percussion))throw Error('La percusión solo forma parte del acompañamiento. Selecciona notas melódicas.');let c=clipboard(selected,chosen.size?null:range);if(!c)throw Error('No hay notas en el intervalo.');if(!mono(c.rows)){if(chosen.size)throw Error('Hay notas simultáneas. Selecciona una sola línea o copia los compases para tomar su voz superior.');const reduced=V.upper(c.rows);c={...c,rows:reduced.map(n=>segment(c.rows.find(q=>q.uid===n.uid)||n,n.beat,n.beat+n.duration))};status('Compases copiados · voz superior de las notas simultáneas.');}else status(c.rows.length+' notas copiadas. Elige Arcade, sitúa el cursor y pulsa Pegar.');clip=c;measureClip=null;refreshButtons();}catch(e){status(e.message)}}
 function paste(){if(measureClip){pasteWhole();return;}try{if(projected()||draftLayout)throw Error('Cierra la vista previa para editar la melodía.');if(active!==ARC)throw Error('Selecciona la pista Melodía Arcade antes de pegar.');const incoming=pasteClip(clip,cursor,end,nextId);const next=overwrite(notes,incoming,nextId,clip.isRange?[cursor,cursor+clip.span]:null);remember();notes=next;if(incoming.some(n=>n.midi>topPitch||n.midi<bottomPitch))scrollCenter=true;legacy=false;chosen=new Set(incoming.map(n=>n.uid));range=null;refresh();status(incoming.length+(incoming.length===1?' nota pegada.':' notas pegadas.')+' Puedes deshacerlo.');}catch(e){status(e.message)}}
 function removeSelected(){if(mode==='range'&&range){deleteWhole();return;}if(active!==ARC||projected()||draftLayout)return;const ids=new Set(noteSelection().filter(n=>n.row===ARC).map(n=>n.uid));if(!ids.size)return;remember();notes=notes.filter(n=>!ids.has(n.uid));chosen.clear();range=null;legacy=false;refresh();status(ids.size+' notas borradas. Se restaura su origen al acompañamiento.');}
 function addAt(beat,m){if(active!==ARC||projected()||draftLayout)return;lastBlankTap=null;const start=clamp(snap(beat),0,Math.max(0,end-EPS)),midi=clamp(m,12,127),next=notes.find(n=>n.beat>=start-EPS),duration=Math.min(step,end-start,next?next.beat-start:Infinity);if(duration<=EPS||notes.some(n=>overlap(n,start,start+duration))){status('Ya hay una nota aquí. Selecciónala para editarla.');return;}remember();const n={uid:nextId(),row:ARC,beat:start,midi,duration,keyFifths:piece.fifths||0,cuts:[],autoMatch:true};notes=sort([...notes,n]);chosen=new Set([n.uid]);range=null;setCursor(start);refresh();status('Nota añadida. Arrastra la barra o sus extremos para editarla.');}
 function commitEdit(g){const p=g.proposal;if(!p?.changed){drawRoll();status(p?.limited?'No hay espacio libre para ese cambio: Arcade usa una sola voz.':'Desplaza un poco más o cambia a una cuadrícula más fina.');return;}remember();notes=p.rows;legacy=false;if(p.changes.some(n=>n.midi>topPitch||n.midi<bottomPitch))scrollCenter=true;refresh();status(p.limited?'Nota ajustada al espacio disponible, sin borrar otras notas.':g.resize?'Duración actualizada.':'Nota movida.');}
 function paintDrag(g){if(!g?.proposal)return;const byId=new Map(g.proposal.changes.map(n=>[n.uid,n]));for(const b of noteLayer.querySelectorAll('.as-note')){const n=byId.get(b.dataset.uid);if(!n)continue;b.style.left=n.beat*px+'px';b.style.top=rowY(n.midi)+'px';b.style.width=Math.max(3,n.duration*px-1)+'px';}}
 function updateEdit(g,e){const dx=e.clientX-g.x+roll.scrollLeft-g.left,dy=e.clientY-g.y+roll.scrollTop-g.top;const origin=g.resize==='end'?g.n.beat+g.n.duration:g.n.beat;const delta=Math.round(dx/px/step)*step;g.dx=g.ids.size===1&&delta?snap(origin+dx/px)-origin:delta;g.dy=g.resize?0:-Math.round(dy/rowHeight);g.proposal=editProposal(notes,g.ids,g.dx,g.dy,g.resize,end,step);paintDrag(g);}
 function blankTap(e){const p=gridPoint(e),beat=snap(p.x/px),midi=topPitch-Math.floor(p.y/rowHeight),now=performance.now();pause();
  const double=active===ARC&&mode==='browse'&&lastBlankTap&&now-lastBlankTap.time<=360&&Math.hypot(e.clientX-lastBlankTap.x,e.clientY-lastBlankTap.y)<=22&&lastBlankTap.midi===midi&&Math.abs(lastBlankTap.beat-beat)<EPS;
  if(!projected()&&!draftLayout&&(mode==='add'||double)){addAt(p.x/px,midi);return;}
  lastBlankTap=active===ARC&&mode==='browse'?{time:now,x:e.clientX,y:e.clientY,beat,midi}:null;range=null;chosen.clear();setCursor(beat);refreshButtons();drawTimeline();drawRoll();}
 function refreshButtons(){trackLabel.textContent=(!visible.size?'Sin pistas':(active===ARC?'Arcade':srcById.get(active)?.name||'Pista')+(visible.size>1?' + '+(visible.size-1):''));const all=visible.size===trackRows().length;allBtn.textContent=all?'Ninguna':'Todas';allBtn.setAttribute('aria-pressed',String(all));allBtn.setAttribute('aria-label',all?'Deseleccionar todas las pistas':'Seleccionar todas las pistas');allBtn.title=allBtn.getAttribute('aria-label');mixBtn.textContent=mix?'Oír todas':'Oír selección';mixBtn.setAttribute('aria-pressed',String(mix));selectBtn.setAttribute('aria-pressed',String(mode==='select'));addBtn.setAttribute('aria-pressed',String(mode==='add'));rangeBtn.setAttribute('aria-pressed',String(mode==='range'));clearRange.hidden=!range;rollBtn.setAttribute('aria-pressed',String(view==='roll'));scoreBtn.setAttribute('aria-pressed',String(view==='score'));const inPreview=projected();copyBtn.hidden=pasteBtn.hidden=deleteBtn.hidden=inPreview;const selectionRows=noteSelection().filter(n=>n.row===ARC),plan=displayedLayout(),mapKeys=new Map((plan?.rows||[]).map(n=>[layoutKey(n.beat,n.midi),n.key]));repeatBtn.hidden=!(mode==='range'&&range&&visible.size)||inPreview;repeatBtn.disabled=busy||!!draftLayout;octaveDown.hidden=octaveUp.hidden=mode==='range'&&!!range||view!=='roll'||active!==ARC||(!inPreview&&!selectionRows.length);for(const [btn,delta] of [[octaveDown,-12],[octaveUp,12]]){const label=(delta<0?'Bajar':'Subir')+' selección una octava'+(inPreview?' compacta':'');btn.setAttribute('aria-label',label);btn.title=label+(inPreview?' (solo teclado, no sonido)':' (cambia la altura de la melodía)');btn.disabled=!selectionRows.length||(!inPreview&&!!draftLayout)||selectionRows.some(n=>{const key=inPreview?mapKeys.get(layoutKey(n.beat,n.midi)):n.midi;return !Number.isInteger(key)||key+delta<(inPreview?plan.lo:12)||key+delta>(inPreview?plan.hi:127);});}copyBtn.disabled=busy||!(mode==='range'&&range&&visible.size)&&!noteSelection().length;pasteBtn.disabled=busy||projected()||!!draftLayout||(!measureClip&&(!clip||active!==ARC));addBtn.disabled=projected()||!!draftLayout;deleteBtn.disabled=busy||projected()||!!draftLayout||(!(mode==='range'&&range&&visible.size)&&(active!==ARC||!noteSelection().some(n=>n.row===ARC)));undoBtn.disabled=!undo.length;redoBtn.disabled=!redo.length;saveBtn.disabled=busy||!notes.length||!!draftLayout;refreshCompact();const running=playing||playPending,label=running?'Pausar':'Reproducir';if(playBtn.getAttribute('aria-label')!==label){playBtn.setAttribute('aria-label',label);playBtn.title=label;icon(playBtn,running?['M9 5v14','M15 5v14']:['m8 5 12 7-12 7V5z']);}playBtn.classList.toggle('as-running',running);playBtn.disabled=busy||(!mix&&!visible.size&&!running);position.textContent=positionText();dlg.dataset.mode=mode;}
 function drawCursors(){if(view==='score'&&scoreStrip)showScoreBar();rollCursor.style.left=cursor*px+'px';for(const line of board.querySelectorAll('.as-track-cursor'))line.style.left=cursor*px+'px';position.textContent=positionText();}
 function visibleX(scroller){return [Math.max(0,scroller.scrollLeft/px-2),Math.min(end,(scroller.scrollLeft+scroller.clientWidth-gutter(scroller))/px+2)];}
 function makeRuler(track=false){const row=el('div',track?'as-track-row as-ruler':'as-unused');const l=el('div','as-side as-side-ruler','Compás');row.append(l);const lane=el('div','as-lane as-ruler-lane');lane.style.width=layoutWidth+'px';row.append(lane);return row;}
 function drawTimeline(){const [lo,hi]=visibleX(timeline),rows=trackRows();for(const lane of board.querySelectorAll('.as-lane')){lane.replaceChildren();const id=lane.dataset.row,selector=el('div','as-track-cursor');lane.append(selector);
   for(let i=barIndex(lo);i<edges.length-1&&edges[i]<hi+EPS;i++){const a=edges[i],z=edges[i+1],b=el('button','as-measure'+(range&&(!id||visible.has(id))&&overlap({beat:a,duration:z-a},...range)?' as-selected':''),id? '':barLabel(i));b.type='button';b.style.left=a*px+'px';b.style.width=(z-a)*px+'px';b.setAttribute('aria-label',(id?rows.find(r=>r.id===id)?.name+', ':'')+'Compás '+barLabel(i));b.setAttribute('aria-pressed',String(!!(range&&(!id||visible.has(id))&&overlap({beat:a,duration:z-a},...range))));b.onclick=()=>chooseMeasure(i,id||null);lane.prepend(b);}
   if(id){const r=rows.find(x=>x.id===id),ns=r?.notes||[],pMin=ns.reduce((m,n)=>Math.min(m,n.midi),127),pMax=ns.reduce((m,n)=>Math.max(m,n.midi),0);for(const n of ns){if(!overlap(n,lo,hi))continue;const dot=el('span','as-mini-note');dot.style.cssText='left:'+n.beat*px+'px;width:'+Math.max(1,n.duration*px-1)+'px;top:'+(pMax===pMin?50:9+(pMax-n.midi)/Math.max(1,pMax-pMin)*75)+'%;background:'+palette.get(id);lane.append(dot);}}
  }drawCursors();}
 function buildTimeline(){board.replaceChildren();board.style.width=(layoutWidth+trackGutter())+'px';board.append(makeRuler(true));for(const r of trackRows()){const row=el('div','as-track-row'),label=el('div','as-side as-track-label'),vis=button(visible.has(r.id)?'✓':'○',()=>selectTrack(r.id,true),'as-vis','Mostrar '+r.name+' junto a otras pistas');vis.setAttribute('aria-pressed',String(visible.has(r.id)));const pick=button(r.name,()=>selectTrack(r.id),'as-track-pick');pick.style.setProperty('--track-color',palette.get(r.id));pick.setAttribute('aria-pressed',String(active===r.id));label.append(vis,pick);const lane=el('div','as-lane');lane.dataset.row=r.id;lane.style.width=layoutWidth+'px';row.append(label,lane);board.append(row);}drawTimeline();}
 function drawRoll(){if(view!=='roll')return;const [lo,hi]=visibleX(roll),top=roll.scrollTop-70,bottom=roll.scrollTop+roll.clientHeight+70,layout=active===ARC?displayedLayout():null;compactBand.hidden=!layout;if(layout){compactBand.style.top=rowY(layout.hi)+'px';compactBand.style.height=((layout.hi-layout.lo+1)*rowHeight)+'px';}rollNumbers.replaceChildren();measureLines.replaceChildren();gridLines.replaceChildren();
  // Use one absolute time-to-x transform for notes, bars, beat guides and ruler.
  const lineAt=(beat,kind)=>{const line=el('span',kind==='measure'?'as-roll-measure-line':'as-roll-grid-line as-roll-'+kind+'-line');line.style.left=(beat*px)+'px';line.dataset.beat=String(beat);(kind==='measure'?measureLines:gridLines).append(line);};
  const rulerOrigin=gridCanvas.getBoundingClientRect().left-rollNumbers.getBoundingClientRect().left;
  const labelAt=(beat,label,kind)=>{const n=el('span','as-roll-'+kind+'-number',String(label));n.style.left=(beat*px+rulerOrigin+4)+'px';n.dataset.beat=String(beat);rollNumbers.append(n);return n;};
  for(let i=barIndex(lo);i<edges.length-1&&edges[i]<hi+EPS;i++){
   const a=edges[i],z=edges[i+1],unit=metricUnit(a);lineAt(a,'measure');labelAt(a,barLabel(i),'measure').title='Compás '+barLabel(i);
   if(unit*px>=19)labelAt(a,1,'beat');
   for(const g of rollGuides(a,z,unit,step,px)){if(g.beat<lo-EPS||g.beat>hi+EPS)continue;lineAt(g.beat,g.kind);if(g.kind==='beat'&&unit*px>=19)labelAt(g.beat,g.number,'beat');}
  }
  if(end>=lo-EPS&&end<=hi+EPS)lineAt(end,'measure');
  // Row borders are absolute too: CSS repeating gradients round fractional tiles.
  const firstRow=Math.max(0,Math.floor(top/rowHeight)),lastRow=Math.min(topPitch-bottomPitch+1,Math.ceil(bottom/rowHeight));
  for(let i=firstRow;i<=lastRow;i++){const line=el('span','as-roll-pitch-line');line.style.top=(i*rowHeight)+'px';line.dataset.row=String(i);gridLines.append(line);}
  noteLayer.replaceChildren();for(const n of visualNotes()){const y=rowY(n.midi);if(!overlap(n,lo,hi)||y<top||y>bottom)continue;const b=el('button','as-note'+(chosen.has(n.uid)?' as-picked':'')+(n.row===ARC?' as-arc':' as-source'),noteName(n.midi));b.type='button';b.dataset.uid=n.uid;if(n.row===ARC&&layout){b.classList.toggle('as-compact-outside',!projected()&&(n.midi<layout.lo||n.midi>layout.hi));b.classList.toggle('as-compact-shifted',projected()&&n.originalMidi!==n.midi);}b.style.cssText='left:'+n.beat*px+'px;top:'+y+'px;width:'+Math.max(3,n.duration*px-1)+'px;height:'+(rowHeight-3)+'px;--note-color:'+palette.get(n.row);b.setAttribute('aria-label',noteName(n.midi)+' · '+(n.row===ARC?'Arcade':srcById.get(n.row)?.name)+' · pulso '+fmt(n.beat));b.setAttribute('aria-pressed',String(chosen.has(n.uid)));b.title=b.getAttribute('aria-label')+(projected()&&n.row===ARC?' · Suena '+noteName(n.originalMidi):'');if(n.row===ARC&&!projected()&&!draftLayout){const start=el('span','as-resize-start'),handle=el('span','as-resize');for(const h of [start,handle])h.setAttribute('aria-hidden','true');b.append(start,handle);}b.onpointerdown=e=>noteDown(e,n,b);b.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();selectNote(n,e.shiftKey);}};noteLayer.append(b);}
   rangeLayer.hidden=!range;if(range){rangeLayer.style.left=range[0]*px+'px';rangeLayer.style.width=(range[1]-range[0])*px+'px';}paintDrag(gesture);drawCursors();}
 function buildRoll(){if(scrollCenter||topPitch===127&&bottomPitch===12)updatePitch();const height=(topPitch-bottomPitch+1)*rowHeight;keys.replaceChildren();for(let m=topPitch;m>=bottomPitch;m--){const key=el('div','as-key'+([1,3,6,8,10].includes(m%12)?' black':''),noteName(m));key.style.height=rowHeight+'px';key.style.top=rowY(m)+'px';const layout=active===ARC?displayedLayout():null;if(layout&&m>=layout.lo&&m<=layout.hi)key.classList.add('as-compact-key');keys.append(key);}// Keep equal scroll extent to the track overview despite the slim piano keys.
 rollContent.style.cssText='width:'+(layoutWidth+Math.max(trackGutter(),gutter()))+'px;height:'+height+'px';gridCanvas.style.cssText='width:'+layoutWidth+'px;height:'+height+'px;--as-row:'+rowHeight+'px;--as-beat:'+px+'px;--as-step:'+Math.max(2,px*step)+'px';if(scrollCenter){const first=visualNotes().find(n=>n.beat>=cursor-EPS)||visualNotes()[0];roll.scrollTop=Math.max(0,rowY(first?.midi||64)-roll.clientHeight*.46);scrollCenter=false;}drawRoll();}
 function refresh(){if(closed)return;refreshCompact();if(splitRatio!==null)applySplit(splitRatio,false);else if(dlg.open)applySplit(null,false);layoutWidth=Math.max(1,end*px);refreshButtons();buildTimeline();buildRoll();if(view==='score')renderScore();drawCursors();}
 function requestRender(){if(frameReq)return;frameReq=requestAnimationFrame(()=>{frameReq=0;drawTimeline();drawRoll();});}
 function sync(from,to){if(syncScroll||view==='score'&&to===roll)return;syncScroll=true;if(Math.abs(to.scrollLeft-from.scrollLeft)>1)to.scrollLeft=from.scrollLeft;syncScroll=false;requestRender();}
 timeline.addEventListener('scroll',()=>sync(timeline,roll),{passive:true});roll.addEventListener('scroll',()=>sync(roll,timeline),{passive:true});
 function selectNote(n,multiple=false){pause();range=null;rangeAnchor=null;if(mode==='select'||multiple){if(chosen.has(n.uid))chosen.delete(n.uid);else chosen.add(n.uid);}else chosen=new Set([n.uid]);setCursor(n.beat);refreshButtons();drawTimeline();drawRoll();}
 function noteDown(e,n,b){if(e.button!==0||busy||pinchUsed)return;lastBlankTap=null;e.preventDefault();e.stopPropagation();pause();const selected=chosen.has(n.uid),readOnly=n.row!==ARC||active!==ARC||projected()||!!draftLayout;const resize=e.target.classList.contains('as-resize')?'end':e.target.classList.contains('as-resize-start')?'start':null;
 const ids=resize?new Set([n.uid]):selected?new Set(notes.filter(x=>chosen.has(x.uid)).map(x=>x.uid)):new Set([n.uid]);gesture={id:e.pointerId,x:e.clientX,y:e.clientY,n,ids,resize,readOnly,selecting:mode==='select'&&!resize,p:gridPoint(e),drag:false,dx:0,dy:0,left:roll.scrollLeft,top:roll.scrollTop,b};roll.setPointerCapture?.(e.pointerId);}
 function gridPoint(e){const r=gridCanvas.getBoundingClientRect();return {x:clamp(e.clientX-r.left,0,layoutWidth),y:clamp(e.clientY-r.top,0,gridCanvas.clientHeight-1)};}
 gridCanvas.addEventListener('pointerdown',e=>{if(e.target.closest('.as-note')||e.button!==0||pinchUsed)return;const p=gridPoint(e);e.preventDefault();roll.setPointerCapture?.(e.pointerId);if(mode==='select'){gesture={id:e.pointerId,box:true,p,to:p};box.hidden=false;box.style.cssText='left:'+p.x+'px;top:'+p.y+'px;width:1px;height:1px';}else gesture={id:e.pointerId,blank:true,p,x:e.clientX,y:e.clientY,left:roll.scrollLeft,top:roll.scrollTop};});
 dlg.addEventListener('pointermove',e=>{if(!gesture||gesture.id!==e.pointerId)return;const g=gesture;if(g.box){const p=g.to=gridPoint(e);box.style.cssText='left:'+Math.min(p.x,g.p.x)+'px;top:'+Math.min(p.y,g.p.y)+'px;width:'+Math.abs(p.x-g.p.x)+'px;height:'+Math.abs(p.y-g.p.y)+'px';return;}const dx=e.clientX-g.x,dy=e.clientY-g.y;if(Math.abs(dx)+Math.abs(dy)>5)g.drag=true;if(!g.drag)return;if(g.selecting){g.box=true;g.to=gridPoint(e);box.hidden=false;box.style.cssText='left:'+Math.min(g.to.x,g.p.x)+'px;top:'+Math.min(g.to.y,g.p.y)+'px;width:'+Math.abs(g.to.x-g.p.x)+'px;height:'+Math.abs(g.to.y-g.p.y)+'px';return;}if(g.blank||g.readOnly){roll.scrollLeft=g.left-dx;roll.scrollTop=g.top-dy;timeline.scrollLeft=roll.scrollLeft;requestRender();return;}updateEdit(g,e);});
 dlg.addEventListener('pointerup',e=>{if(!gesture||gesture.id!==e.pointerId)return;const g=gesture;gesture=null;if(g.box){const q=g.to,a=Math.min(q.x,g.p.x)/px,z=Math.max(q.x,g.p.x)/px,y=Math.min(q.y,g.p.y),b=Math.max(q.y,g.p.y);for(const n of visualNotes())if(overlap(n,a,z)&&rowY(n.midi)<b&&rowY(n.midi)+rowHeight>y)chosen.add(n.uid);range=null;box.hidden=true;refreshButtons();drawRoll();return;}if(g.blank){if(Math.abs(e.clientX-g.x)+Math.abs(e.clientY-g.y)<9&&!g.drag)blankTap(e);else lastBlankTap=null;return;}if(!g.drag&&Math.abs(e.clientX-g.x)+Math.abs(e.clientY-g.y)<=5){selectNote(g.n,e.shiftKey);return;}if(g.readOnly||g.selecting)return;chosen=g.ids;range=null;updateEdit(g,e);commitEdit(g);refreshButtons();});
 dlg.addEventListener('pointercancel',e=>{if(gesture?.id!==e.pointerId)return;gesture=null;box.hidden=true;drawRoll();});
 async function setView(v){lastBlankTap=null;view=v;roll.hidden=v!=='roll';tools.hidden=v!=='roll';scorePane.hidden=v!=='score';applySplit();refreshButtons();if(v==='score')await renderScore();else{scoreTicket++;scoreLayout=null;scoreStrip=null;roll.scrollLeft=timeline.scrollLeft;buildRoll();}}
 function makeModel(){if(!model)model=V.createDraft(sourceXml,piece,notes);const part=V.generatedPart(model.doc,piece,notes,model.id);V.replaceVoice(model,part);return model;}
 function showScoreBar(force=false){if(!scoreStrip)return;const i=barIndex(cursor),changed=i!==scoreAt;scoreAt=i;scoreStrip.update(i,null,cursor,scorePane,force||changed||playing);}
 async function renderScore(){const ticket=++scoreTicket;scoreLayout=null;scoreStrip=null;scoreAt=-1;scorePane.replaceChildren(el('p','as-empty','Preparando partitura…'));try{if(!root.PulsoEngrave?.draftContinuous)throw Error('Visualización no disponible.');let x;if(active===ARC)x=V.project(makeModel());else{const r=srcById.get(active);if(!r?.t.xmlPart)throw Error('Selecciona una pista con notación.');x=V.project({doc:V.parseDoc(sourceXml),id:r.t.xmlPart});}const result=await root.PulsoEngrave.draftLayout(x,true);if(ticket!==scoreTicket||view!=='score'||closed)return;scoreLayout=result;scoreStrip=root.PulsoEngrave.draftContinuous(result);scorePane.replaceChildren(scoreStrip.svg);showScoreBar(true);}catch(e){if(ticket===scoreTicket)scorePane.replaceChildren(el('p','as-empty',e.message+' Puedes seguir editando en Barras.'));}}
 let playing=false,playPending=false,mix=false,ctx=null,master=null,audioTimer=null,raf=0,queue=[],q=0,origin=0,epoch=0,scheduled=[];
 let clock=root.PulsoTimeline?.timeline(piece)||{secAt:b=>b*60/(piece.bpm||120),beatAt:s=>s*(piece.bpm||120)/60};
 function resetTiming(){
  meterChanges=[{beat:0,value:piece.meter||[4,4]},...(piece.meters||[])].sort((a,b)=>a.beat-b.beat);
  clock=root.PulsoTimeline?.timeline(piece)||{secAt:b=>b*60/(piece.bpm||120),beatAt:s=>s*(piece.bpm||120)/60};
 }
 function effectiveCuts(){return uniqueCuts(notes,[...independent,...V.attackCuts(piece,notes.filter(n=>n.autoMatch),existing?[existing.id]:[],(_p,t)=>transpose(t))]);}
 function previewRows(){
  const timbre=n=>n.row===ARC?'piano':srcById.get(n.row)?.t.soundInstrument||'piano';
  if(!mix&&!visible.has(ARC))return visibleNotes().map(n=>({...n,timbre:timbre(n)}));
  const byEvent=new Map();for(const c of effectiveCuts()){const key=c.trackId+'|'+c.eventId,rows=byEvent.get(key)||[];rows.push(c);byEvent.set(key,rows);}
  return [...notes.map(n=>({...n,timbre:'piano'})),...originalRows.filter(r=>mix||visible.has(r.id)).flatMap(r=>r.notes.flatMap(n=>V.cutNote(n,byEvent.get(r.id+'|'+n.cuts[0]?.eventId)||[]).map(n=>({...n,timbre:timbre(n)}))))];
 }
 function silence(){epoch++;clearInterval(audioTimer);cancelAnimationFrame(raf);audioTimer=null;raf=0;for(const a of scheduled){try{a.o.stop();}catch{}try{a.o.disconnect();a.v?.disconnect();}catch{}}scheduled=[];playing=false;playPending=false;refreshButtons();}
 function nowBeat(){return playing&&ctx?clamp(clock.beatAt(ctx.currentTime-origin),0,end):cursor;}
 function pause(){const was=playing||playPending;if(playing)setCursor(nowBeat(),false);silence();if(was)status('Pausado');}
 function stop(){pause();setCursor(edges[0],true);status('Detenido');if(view==='score')showScoreBar(true);}
 function jump(dir){const was=playing||playPending;pause();const i=clamp(barIndex(cursor)+dir,0,edges.length-2);setCursor(edges[i],true);if(view==='score')showScoreBar(true);if(was)play();}
 function tone(n,t,duration){let a;try{if(n.percussion&&root.PracticaEnsemble?.drum)a=root.PracticaEnsemble.drum(ctx,n.midi,t,n.playback?.velocity??79,100,master);else a=root.PulsoTimbres?.play(ctx,n.midi,t,duration,'guide',false,null,master,n.timbre)}catch{}if(!a){const o=ctx.createOscillator(),v=ctx.createGain(),g=.055;o.type='triangle';o.frequency.value=440*2**((n.midi-69)/12);v.gain.setValueAtTime(.0001,t);v.gain.linearRampToValueAtTime(g,t+Math.min(.015,duration*.3));v.gain.setValueAtTime(g,Math.max(t+.016,t+duration-.025));v.gain.linearRampToValueAtTime(.0001,t+duration+.018);o.connect(v);v.connect(master);o.start(t);o.stop(t+duration+.025);a={o,v};}scheduled.push({...a,until:t+duration+.3});}
 function schedule(){if(!playing)return;const now=ctx.currentTime,look=now+.15;scheduled=scheduled.filter(n=>n.until>now);while(q<queue.length&&origin+clock.secAt(queue[q].beat)<look){const n=queue[q++],a=Math.max(now,origin+clock.secAt(n.beat)),z=origin+clock.secAt(n.beat+n.duration);if(z>a+.015)tone(n,a,z-a);}}
 function tick(){if(!playing)return;const v=nowBeat();if(v>=end-EPS){pause();setCursor(end);return;}setCursor(v,true);raf=requestAnimationFrame(tick);}
 async function play(){if(playing||playPending||busy||(!mix&&!visible.size))return;if(cursor>=end-EPS)setCursor(0,true);const request=++epoch;playPending=true;refreshButtons();try{const C=root.AudioContext||root.webkitAudioContext;if(!C)throw Error('Audio no disponible.');if(!ctx){ctx=new C();root.PulsoTimbres?.setContextPianoBank?.(ctx,'msbasic');master=ctx.createGain();master.gain.value=.45;master.connect(ctx.destination);}await ctx.resume();if(request!==epoch||closed)return;const rows=previewRows();queue=sort(rows).filter(n=>n.beat+n.duration>cursor+EPS).map(n=>n.beat<cursor?{...n,duration:n.beat+n.duration-cursor,beat:cursor}:n);if(!queue.length){playPending=false;refreshButtons();status('No quedan notas audibles desde el cursor.');return;}
 const timbres=[...new Set(queue.filter(n=>!n.percussion).map(n=>n.timbre))].slice(0,16);if(root.PulsoTimbres?.prepare){status('Preparando sonido…');await Promise.race([Promise.allSettled(timbres.map(t=>root.PulsoTimbres.prepare(ctx,t))),new Promise(r=>setTimeout(r,8000))]);}if(request!==epoch||closed)return;origin=ctx.currentTime+.04-clock.secAt(cursor);q=0;playPending=false;playing=true;refreshButtons();const missing=timbres.some(t=>root.PulsoTimbres?.activeBank&&root.PulsoTimbres.activeBank(ctx,t)!=='msbasic');status((mix?'Reproduciendo conjunto':'Reproduciendo selección')+(missing?' · sonido de respaldo temporal':''));schedule();audioTimer=setInterval(schedule,35);tick();}catch(e){if(request!==epoch||closed)return;silence();status(e.message||'No se pudo reproducir.');}}
 async function complete(force=false){if(!notes.length||!V.monophonic(notes))throw Error('La melodía Arcade debe tener una única voz y al menos una nota.');let out,config;
 // Preserve an unmodified original source configuration, including its
 // original exact competition identity when it was already selected.
 if(!force&&!modified&&!existing&&savedCfg?.kind==='source'&&!options.startCustom&&!Object.keys(savedLayouts).length){out={doc:V.parseDoc(sourceXml)};config=savedCfg;}
 else{const m=makeModel();out={doc:V.parseDoc(V.xml(m.doc)),id:m.id};const checked=await parse(V.xml(out.doc)),entry=V.choices(checked).find(r=>r.t.xmlPart===out.id);if(!entry)throw Error('La melodía generada no se pudo verificar.');config=V.sourceConfig(checked,entry.index,legacy?'legacy':'custom',legacy?[]:effectiveCuts());V.checkedConfig(checked,config);}
 V.setTitle(out,titleText.textContent);let xml=V.putMetadata(out,config);if(engine)xml=putLayouts(xml,savedLayouts,V,engine);const checked=await parse(xml);V.readMetadata(xml,checked);if(Object.keys(savedLayouts).length){const row=V.choices(checked).find(r=>r.id===config.trackId);if(!row||Object.values(savedLayouts).some(l=>!matchesLayout(l,row.t.notes)))throw Error('La adaptación no coincide con las notas guardadas.');}return {xml,title:titleText.textContent,piano:true,ensemble:true,arcadePrincipal:config,preservePreviousCompact:!modified&&!compactTouched&&!savedLayout,preservePreviousCompactMaps:!modified,compactTouchedCapacities:[...touchedCapacities],hasCompactLayout:Object.keys(savedLayouts).length>0};}
 async function persist(save){if(busy||draftLayout)return;pause();try{busy=true;refreshButtons();status('Comprobando melodía y acompañamiento…');const value=await complete();if(save){if(!options.onSave)throw Error('No se puede guardar en el repertorio.');await options.onSave(value);dirty=false;dispose('saved');}else{const r=options.onSaveFile?await options.onSaveFile(value):await root.PracticaScoreFiles.saveAs(value.xml,{title:value.title});status(r?.message||'MusicXML preparado.');}}catch(e){status(e.message||'No se pudo guardar.');}finally{busy=false;if(!closed)refreshButtons();}}
 function close(){if(busy)return;if(dirty&&!root.confirm('¿Cerrar sin guardar los cambios de la melodía Arcade?'))return;dispose('cancel');}
 function dispose(result){if(closed)return;pause();closed=true;clearTimeout(statusTimer);scoreTicket++;cancelAnimationFrame(frameReq);cancelAnimationFrame(pinchFrame);pinchNext=null;observer?.disconnect();d.removeEventListener('visibilitychange',hidden);ctx?.close().catch(()=>{});dlg.close(result);dlg.remove();options.onClose?.(result);}
 function hidden(){if(d.hidden)pause();}
 d.addEventListener('visibilitychange',hidden);dlg.addEventListener('cancel',e=>{e.preventDefault();close();});
 dlg.addEventListener('keydown',e=>{if(e.target.matches('input,select,textarea'))return;if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='c'){e.preventDefault();copy();}else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='v'){e.preventDefault();paste();}else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();history(e.shiftKey?redo:undo,e.shiftKey?undo:redo);}else if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();removeSelected();}else if(e.code==='Space'&&e.target===dlg){e.preventDefault();playing||playPending?pause():play();}});
 box.hidden=true;const observer=typeof ResizeObserver==='function'?new ResizeObserver(()=>{if(!closed)refresh();}):null;
 dlg.showModal();observer?.observe(dlg);refresh();status(configWarning||compactWarning);
 return {element:dlg,close};
}
return {open,rollGuides,snapInBar,segment,clipboard,pasteClip,overwrite,uniqueCuts,mono,editProposal,layoutShape,layoutCapacity,matchesLayout,readLayout,readLayouts,putLayout,putLayouts,suggestLayout,materializeLayout,layoutFromMap};
});
