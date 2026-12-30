/* Arcade sequencer: a non-destructive, continuous track overview and one
   shared piano roll. Edits affect only the separate playable melody. */
(function(root,factory){const v=factory(root);if(typeof module==='object'&&module.exports)module.exports=v;else root.PracticaArcadeSequencer=v})(globalThis,function(root){
'use strict';
// Wheel motion is two-axis pan; native pinch is scoped to the stable scroll
// host even when zoom redraws the event's original (now detached) SVG node.
const wheelRemainders=new WeakMap();
function editorWheelPan(host,e){
 if(!e.cancelable)return; // let a non-cancelable native wheel event scroll
 e.preventDefault();
 const prev=wheelRemainders.get(host),unit=e.deltaMode===1?16:1;
 const dx=(Number(e.deltaX)||0)*(e.deltaMode===2?host.clientWidth:unit),dy=(Number(e.deltaY)||0)*(e.deltaMode===2?host.clientHeight:unit);
 const lx=host.scrollLeft,ly=host.scrollTop;
 const x=Math.max(0,Math.min(host.scrollWidth-host.clientWidth,lx+dx+(prev?.x===lx?prev.rx:0))),y=Math.max(0,Math.min(host.scrollHeight-host.clientHeight,ly+dy+(prev?.y===ly?prev.ry:0)));
 host.scrollLeft=x;host.scrollTop=y;wheelRemainders.set(host,{x:host.scrollLeft,y:host.scrollTop,rx:x-host.scrollLeft,ry:y-host.scrollTop});
}
function editorNativePinch(host,begin,change){
 let state=null,origin=null,timer=0;
 function cancel(){clearTimeout(timer);timer=0;if(origin){origin.removeEventListener('gesturechange',detachedChange);origin.removeEventListener('gestureend',detachedEnd);origin=null;}state=null;}
 function arm(){clearTimeout(timer);timer=setTimeout(cancel,1500);}
 function update(e){if(!state)return;e.preventDefault();arm();if(Number.isFinite(e.scale)&&e.scale>0)change(state,e);}
 function end(e){if(!state)return;e.preventDefault();cancel();}
 // Safari may dispatch subsequent events to the old target after the roll
 // was redrawn. Listen there too; never process an event that still bubbles.
 function detachedChange(e){if(!host.contains(e.target))update(e);}
 function detachedEnd(e){if(!host.contains(e.target))end(e);}
 host.addEventListener('gesturestart',e=>{e.preventDefault();cancel();state=begin(e);if(!state)return;origin=e.target!==host&&typeof e.target?.addEventListener==='function'?e.target:null;if(origin){origin.addEventListener('gesturechange',detachedChange,{passive:false});origin.addEventListener('gestureend',detachedEnd,{passive:false});}arm();},{passive:false});
 host.addEventListener('gesturechange',update,{passive:false});host.addEventListener('gestureend',end,{passive:false});
 return {get active(){return !!state},cancel};
}

const EPS=1e-5,ARC='@arcade',COLORS=['#3478ed','#925ed7','#d49437','#2a9c8b','#d46c89','#859e39','#b57d59'];
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v)),sort=rows=>rows.slice().sort((a,b)=>a.beat-b.beat||b.midi-a.midi||String(a.uid).localeCompare(String(b.uid)));
const noteName=m=>['Do','Do♯','Re','Re♯','Mi','Fa','Fa♯','Sol','Sol♯','La','La♯','Si'][m%12]+(root.PracticaPitchLabels?.octave(m)??Math.floor(m/12)-2);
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
 return {...n,uid,beat:a,duration:z-a,cuts,...(a>n.beat+EPS?{lyrics:undefined,continuationFragment:true}:{})};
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
function nativeEditProposal(rows,ids,dx,dy,edge,end,division){
 const moving=rows.filter(n=>ids.has(n.uid)&&n.midiEventId&&!n.percussion);if(!moving.length)return null;
 const limit=Math.round(end*division),dt=Math.round(dx*division);let changes;
 if(edge&&moving.length===1){const n=moving[0],a=Math.round(n.beat*division),z=Math.round((n.beat+n.duration)*division);const start=edge==='start'?clamp(a+dt,0,z-1):a,finish=edge==='end'?clamp(z+dt,a+1,limit):z;changes=[{...n,beat:start/division,duration:(finish-start)/division}];}
 else{const a=Math.min(...moving.map(n=>Math.round(n.beat*division))),z=Math.max(...moving.map(n=>Math.round((n.beat+n.duration)*division))),low=Math.min(...moving.map(n=>n.midi)),high=Math.max(...moving.map(n=>n.midi)),shift=clamp(dt,-a,limit-z),pitch=clamp(Math.round(dy),-low,127-high);changes=moving.map(n=>({...n,midi:n.midi+pitch,beat:(Math.round(n.beat*division)+shift)/division}));}
 const byId=new Map(changes.map(n=>[n.uid,n]));return {rows:sort(rows.map(n=>byId.get(n.uid)||n)),changes,changed:changes.some((n,i)=>n.midi!==moving[i].midi||Math.round(n.beat*division)!==Math.round(moving[i].beat*division)||Math.round(n.duration*division)!==Math.round(moving[i].duration*division))};
}
function pasteClip(clip,cursor,end,uid){if(!clip?.rows?.length)throw Error('Copia primero las notas que quieres pegar.');const out=clip.rows.map(n=>({...n,uid:uid(),row:ARC,beat:cursor+n.beat,cuts:(n.cuts||[]).map(c=>({...c}))}));if(clip.isRange&&cursor+clip.span>end+EPS||out.some(n=>n.beat<0||n.beat+n.duration>end+EPS))throw Error('La selección no cabe en la duración de la obra. Elige otro punto de inserción.');return out;}
// Repeat into an entirely empty destination interval. No source event cuts
// from the original occurrence are copied; generated notes independently
// suppress only matching source attacks at their new positions.
function repeatSelection(existing,selected,range,edges,uid){
 const clip=clipboard(selected,range),end=edges.at(-1);
 if(!clip||clip.span<=EPS||!mono(clip.rows))throw Error('Selecciona una nota o un grupo monofónico de Arcade para repetir.');
 const wanted=range?range[1]:Math.max(...selected.map(n=>n.beat+n.duration));
 const free=(start,finish)=>finish<=end+EPS&&!existing.some(n=>overlap(n,start,finish));
 let at=null;
 if(range){
  const from=edges.findIndex(b=>Math.abs(b-range[0])<EPS),to=edges.findIndex(b=>Math.abs(b-range[1])<EPS);
  if(from<0||to<=from)throw Error('Selecciona compases completos de la melodía.');
  const count=to-from;
  for(let i=to;i+count<edges.length;i++){
   // Preserve the rhythm and each bar's length even across meter changes.
   if(Array.from({length:count},(_,j)=>Math.abs((edges[i+j+1]-edges[i+j])-(edges[from+j+1]-edges[from+j]))<EPS).every(Boolean)&&free(edges[i],edges[i+count])){at=edges[i];break;}
  }
 }else{
  let next=wanted;
  for(const n of sort(existing)){
   if(n.beat+n.duration<=next+EPS)continue;
   if(n.beat>=next+clip.span-EPS)break;
   next=Math.max(next,n.beat+n.duration);
  }
  if(free(next,next+clip.span))at=next;
 }
 if(at===null)throw Error('No hay espacio libre suficiente después de la selección. La melodía no se ha modificado.');
 const incoming=clip.rows.map(n=>({...n,uid:uid(),row:ARC,beat:at+n.beat,originTrackId:n.cuts?.[0]?.trackId||n.originTrackId||n.sourceRow,cuts:[],autoMatch:true}));
 const rows=sort([...existing,...incoming]);
 if(!mono(rows))throw Error('La repetición solaparía otras notas. No se ha modificado la melodía.');
 return {rows,incoming,at,wanted,span:clip.span};
}
// A custom bar owns complete source events at their written attacks. The
// playable pitch is deliberately irrelevant to already established ownership.
// A different register or rhythm cannot rewrite the original music.
function nativeEditorDraftPiece(piece,notes,engine=root.PracticaArcade){
 const div=piece.midiNative.division,origins=new Map((piece.tracks||[]).filter(t=>!t.compositeTrack&&!t.pianoHand&&!t.reduction&&!t.playbackOnly&&!t.percussion).flatMap(t=>(t.notes||[]).filter(n=>n.midiEventId).map(n=>[n.midiEventId,[n.midi,Math.round(n.beat*div),Math.round((n.beat+n.duration)*div)]])));
 const changes=[];for(const n of notes){if(!n.midiEventId)continue;const a=origins.get(n.midiEventId),start=Math.round(n.beat*div),end=Math.round((n.beat+n.duration)*div);if(!a)throw Error('No se encuentra una nota MIDI del borrador.');if(a[0]!==n.midi||a[1]!==start||a[2]!==end)changes.push({id:n.midiEventId,midi:n.midi,start,end});}
 // The passed piece already represents the saved revision. A second draft
 // is validated relative to this effective stream, not to the base file.
 return changes.length?engine.applyNativeNoteEdits({...piece,arcadeMidiEdits:undefined},{version:1,notes:changes}):piece;
}
function nativeEditorAuditionPlan(piece,rows,allowed,channelVolumes,reserved,clock,engine=root.PracticaArcade){
 const plan=engine.nativeMidiPlan(piece,[],clock,true),source=piece.midiNative.events;
 if(plan.events.length!==source.length)throw Error('No se ha podido comprobar el flujo MIDI original.');
 if(allowed.size===rows.length&&[...channelVolumes.values()].every(v=>v===100)&&!reserved.size)return plan;
 const lookup=new Map(rows.map(r=>[r.t.midiTrack+':'+r.t.midiChannel,r.id])),events=[];
 // MIDI controllers are shared by all tracks of the same channel; do not
 // remove their history when soloing notes. Scale a channel only if the
 // user has explicitly changed its audition volume (never its saved CCs).
 for(const [ch,volume] of channelVolumes)if(volume!==100)events.push([0,176+ch,7,Math.round(100*volume/100)]);
 for(let i=0;i<source.length;i++){
  const r=source[i],ev=plan.events[i],status=r[3],ch=status&15,ty=status&240,id=r[6],row=lookup.get(r[1]+':'+ch);
  if((ty===128||ty===144)&&(!allowed.has(row)||reserved.has(id)))continue;
  const vol=channelVolumes.get(ch)??100;events.push(ty===176&&r[4]===7&&vol!==100?[ev[0],ev[1],ev[2],Math.round(ev[3]*vol/100)]:ev);
 }
 return {...plan,events};
}
function associateLinks(notes,sourceRows){
 const index=new Map(),claimed=new Set(),links=[],cuts=[],unresolved=[],ambiguous=[];
 for(const row of sourceRows){const events=(row.notes||[]).filter(n=>n.cuts?.length&&!n.percussion).map(n=>({note:n,cut:n.cuts[0]})).sort((a,b)=>a.cut.start-b.cut.start||b.note.midi-a.note.midi);if(events.length)index.set(row.id,events);}
 const within=(a,n)=>{let lo=0,hi=a.length;while(lo<hi){const j=(lo+hi)>>1;if(a[j].cut.start<n.beat-EPS)lo=j+1;else hi=j;}const out=[];for(let j=lo;j<a.length&&a[j].cut.start<n.beat+n.duration-EPS;j++)out.push(a[j]);return out;};
 const hints=n=>[...new Set([...(n.cuts||[]).map(c=>c.trackId),...(n.sourceRow?[n.sourceRow]:[]),...(n.originTrackId?[n.originTrackId]:[])])].filter(id=>index.has(id));
 const ordered=sort(notes);
 for(let k=0;k<ordered.length;k++){
  const n=ordered[k];if(n.unlinked){unresolved.push(n);continue;}
  let track=hints(n);let candidates;
  if(!track.length){
   const before=ordered[k-1],after=ordered[k+1],a=before?hints(before):[],b=after?hints(after):[];
   if(a.length===1&&b.length===1&&a[0]===b[0]&&within(index.get(a[0]),n).length)track=a;
   else if(a.length===1&&!b.length&&within(index.get(a[0]),n).length)track=a;
   else if(b.length===1&&!a.length&&within(index.get(b[0]),n).length)track=b;
   else{
    const voices=[...index].map(([id,row])=>[id,within(row,n)]).filter(([,row])=>row.length);
    if(voices.length===1)track=[voices[0][0]];
    else{const matching=voices.filter(([,row])=>row.some(e=>Math.abs(e.cut.start-n.beat)<EPS&&(e.note.midi-n.midi)%12===0));if(matching.length===1)track=[matching[0][0]];}
   }
  }
  if(track.length!==1){unresolved.push(n);continue;}
  candidates=within(index.get(track[0]),n);const owned=new Set((n.cuts||[]).map(c=>c.trackId+'|'+c.eventId)),events=[];
  for(let i=0;i<candidates.length;){let j=i+1;while(j<candidates.length&&Math.abs(candidates[j].cut.start-candidates[i].cut.start)<EPS)j++;
   const attack=candidates.slice(i,j),marked=attack.filter(e=>owned.has(e.cut.trackId+'|'+e.cut.eventId));let chosen=marked.length===1?marked[0]:attack.length===1?attack[0]:null;
   // At an ambiguous chord boundary keep the unrelated chord notes in
   // accompaniment; a copied single note is an explicit choice.
   if(!chosen&&Math.abs(attack[0].cut.start-n.beat)<EPS){const same=attack.filter(e=>(e.note.midi-n.midi)%12===0);if(same.length===1)chosen=same[0];}
   if(chosen){const c=chosen.cut,id=c.trackId+'|'+c.eventId;if(!claimed.has(id)){claimed.add(id);events.push({trackId:c.trackId,eventId:c.eventId});cuts.push({...c,lo:c.start,hi:c.end});}}
   else ambiguous.push(n);i=j;
  }
  if(events.length)links.push({beat:n.beat,duration:n.duration,midi:n.midi,events});else unresolved.push(n);
 }
 return {links,cuts,unresolved,ambiguous};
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
 const full=engine.challenge(piece.arcadeMidiNative?{...piece,arcadeMidiNative:false}:piece,notes,[],clock),map=engine.compactAutomatic(full,capacity);if(!map)return null;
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
 const rawMidi=!!options.rawMidiPiece,nativeEdit=rawMidi&&options.editNativeMidi===true;
 if(!rawMidi&&!root.PulsoImport)throw Error('No se puede leer esta partitura.');
 const parse=text=>root.PulsoImport.read(new File([text],'melodia.musicxml',{type:'application/vnd.recordare.musicxml+xml'}));
 const sourceOnly=!!options.sourceOnly,sourceXml=options.xml,piece=rawMidi?options.rawMidiPiece:await parse(sourceXml);let edges=V.boundaries(piece),end=edges.at(-1),sourceRows=V.choices(piece);
 if(!sourceRows.length&&!sourceOnly)throw Error('La partitura no contiene notas editables.');
 let savedCfg=null,configWarning='';try{savedCfg=rawMidi?null:options.principal?V.checkedConfig(piece,options.principal):V.readMetadata(sourceXml,piece);}catch(e){configWarning='No se pudo verificar la configuración previa. Se ha preparado una propuesta nueva, sin sobrescribir el original.';}
 if(savedCfg)piece.arcadePrincipal=savedCfg;
 const labels=xml=>rawMidi?[]:Array.from(V.parseDoc(xml).documentElement.querySelector('part')?.children||[]).filter(n=>n.localName==='measure').map((n,i)=>n.getAttribute('number')||String(i+1));
 let measureLabels=labels(sourceXml);const barLabel=i=>measureLabels[i]||String(i+1);
 const initialSource=sourceRows.find(r=>r.id===options.initialTrackId)||sourceRows.find(r=>r.id===savedCfg?.trackId)||(!V.requiresVoice(piece)?sourceRows.find(r=>String(r.t.xmlStaff)==='1'):null)||sourceRows.find(r=>r.index===V.suggestion(piece))||sourceRows[0];
 let existing=savedCfg?.kind!=='source'&&savedCfg?sourceRows.find(r=>r.id===savedCfg.trackId):null;
 let model=existing?.t.xmlPart?{doc:V.parseDoc(sourceXml),id:existing.t.xmlPart}:null;
 let source=sourceRows.filter(r=>r!==existing),originalRows=[],srcById=new Map(),rawById=new Map(),palette=new Map();const transpose=t=>Number(options.transpose?options.transpose(piece,t):t.transpose)||0;
 let count=0;const nextId=()=> 'a'+(++count);
 const sourceNote=(r,n,j)=>({...n,uid:'s'+r.index+'-'+j,row:r.id,midi:n.midi+(nativeEdit?0:transpose(r.t)),keyFifths:options.keyShift?options.keyShift(n.keyFifths,transpose(r.t)):n.keyFifths,cuts:[{trackId:r.id,eventId:V.eventId(n,r.t,r.index,j),midi:n.midi,start:n.beat,end:n.beat+n.duration,lo:n.beat,hi:n.beat+n.duration}]});
 function rebuildRows(){
  sourceRows=V.choices(piece);existing=savedCfg?.kind!=='source'&&savedCfg?sourceRows.find(r=>r.id===savedCfg.trackId):null;
  source=sourceRows.filter(r=>r!==existing&&(!sourceOnly||!/^PraticaArcadeMelody\d*$/.test(r.t.xmlPart||'')));model=existing?.t.xmlPart?{doc:V.parseDoc(sourceXml),id:existing.t.xmlPart}:null;
  measureLabels=labels(sourceXml);edges=V.boundaries(piece);end=edges.at(-1);
  // MusicXML voice numbers distinguish contrapuntal strands, not instruments.
  // Retain every original stable source ID for Arcade reservations; only the
  // sequencer lanes are grouped by part and staff. MIDI/legacy tracks stay apart.
  rawById=new Map(source.map(r=>[r.id,{...r,notes:r.t.notes.map((n,j)=>sourceNote(r,n,j)).filter(n=>n.midi>=(nativeEdit?0:12)&&n.midi<=127&&!r.t.percussion)}]));
  const groups=new Map(),staffs=new Map();
  for(const r of source){if(!r.t.xmlPart)continue;const set=staffs.get(r.t.xmlPart)||new Set();set.add(String(r.t.xmlStaff||1));staffs.set(r.t.xmlPart,set);}
  for(const r of source){const t=r.t,key=t.xmlPart?JSON.stringify(['staff',t.xmlPart,String(t.xmlStaff||1)]):r.id,g=groups.get(key)||{...r,sources:[],notes:[]};g.sources.push(r);g.notes.push(...rawById.get(r.id).notes.map(n=>({...n,row:g.id,sourceRow:r.id,sourceVoice:String(t.xmlVoice||1)})));groups.set(key,g);}
  originalRows=[...groups.values()].map(g=>{const t=g.t,part=t.xmlPart&&piece.layoutInfo?.find(x=>x.xmlPart===t.xmlPart),multiStaff=t.xmlPart&&(staffs.get(t.xmlPart)?.size>1||part?.staves?.length>1);const base=part?.name||String(t.name||'Pista '+(g.index+1)).replace(/ · pentagrama \d+ \/ voz \d+$/,'');return {...g,name:multiStaff?base+' · pentagrama '+(t.xmlStaff||1):base,notes:sort(g.notes)};});
  palette=new Map(originalRows.map((r,i)=>[r.id,COLORS[i%COLORS.length]]));palette.set(ARC,'#e48329');
  for(const [j,t] of (piece.playbackOnlyTracks||[]).entries()){const id='@percussion:'+j;palette.set(id,'#87939d');originalRows.push({id,t,name:t.name||'Percusión',notes:(t.notes||[]).filter(n=>Number.isInteger(n.midi)&&n.midi>=12&&n.midi<=127).map((n,i)=>({...n,uid:'p'+j+'-'+i,row:id,cuts:[],percussion:true}))});}
  srcById=new Map(originalRows.map(r=>[r.id,r]));
 }
 rebuildRows();
 const allFromTracks=rs=>{const rows=rs.flatMap(r=>r.notes||rawById.get(r.id)?.notes||[]),chosen=root.PracticaArcade?.melody&&root.PracticaArcade?.monophonicTargets?root.PracticaArcade.monophonicTargets(root.PracticaArcade.melody(rows,[]).targets).targets:V.upper(rows);return sort(chosen.map(n=>({...segment(rows.find(x=>x.uid===n.uid)||n,n.beat,n.beat+n.duration),uid:nextId(),row:ARC})));};
 const allFromTrack=r=>allFromTracks([r]);
 let independent=[],legacy=savedCfg?.kind==='legacy',notes,lastInsertedUid=null;
 function loadGuide(){
  if(!existing)throw Error('La melodía Arcade no se encuentra en el documento editado.');
  const used=new Set(),persisted=new Map((savedCfg?.links||[]).map(l=>[layoutKey(l.beat,l.midi),l])),all=savedCfg?.cuts||[];
  notes=sort(existing.t.notes.map(n=>{const link=persisted.get(layoutKey(n.beat,n.midi)),ids=link&&new Set(link.events.map(e=>e.trackId+'|'+e.eventId));let cuts=ids?all.filter(c=>ids.has(c.trackId+'|'+c.eventId)):all.filter(c=>!used.has(cutKey(c))&&c.start>=n.beat-EPS&&c.start<n.beat+n.duration-EPS);if(!link&&new Set(cuts.map(c=>c.trackId)).size>1){const same=cuts.filter(c=>Math.abs(c.start-n.beat)<EPS&&(c.midi+transpose(rawById.get(c.trackId)?.t||{})-n.midi)%12===0);if(new Set(same.map(c=>c.trackId)).size===1)cuts=cuts.filter(c=>c.trackId===same[0].trackId);}
   cuts.forEach(c=>used.add(cutKey(c)));return {...n,uid:nextId(),row:ARC,cuts};}));
  independent=all.filter(c=>!used.has(cutKey(c)));
 }
 if(nativeEdit)notes=originalRows.filter(r=>!r.t.percussion&&!r.t.playbackOnly).flatMap(r=>r.notes);else if(sourceOnly)notes=[];else if(rawMidi&&options.rawMidiCustom){
  const origins=new Map([...rawById.values()].flatMap(r=>r.notes.map(n=>[n.midiEventId,n]))),used=new Set();
  notes=sort(options.rawMidiCustom.notes.map(n=>{const cuts=n.links.map(id=>{const x=origins.get(id);if(!x||used.has(id)||x.beat<n.beat-EPS||x.beat>=n.beat+n.duration-EPS)throw Error('No se pudo verificar el vínculo MIDI de la melodía guardada.');used.add(id);return {...x.cuts[0]};});if(!cuts.length)throw Error('La melodía guardada no tiene un origen MIDI.');return {beat:n.beat,duration:n.duration,midi:n.midi,uid:nextId(),row:ARC,cuts,originTrackId:cuts[0].trackId};}));
  if(!notes.length||!V.monophonic(notes))throw Error('La melodía Arcade guardada no es válida.');
 }else if(existing)loadGuide();else{const requested=Array.isArray(options.initialTrackIds)?source.filter(r=>options.initialTrackIds.includes(r.id)):[];notes=requested.length?allFromTracks(requested):allFromTrack(initialSource);}
 const engine=root.PracticaArcade,deviceCapacity=()=>engine?.deviceCapacity?.()||12;
 let capacity=deviceCapacity(),savedLayouts={},savedLayout=null,draftLayout=null,compactView='original',cachedNotes=null,cachedLayout=null,compactWarning='',compactTouched=false,touchedCapacities=new Set();
 try{const embedded=engine&&!rawMidi?readLayouts(options.xml,V,engine):{};const priors={...embedded,...options.priorLayouts,...(options.priorLayout?{[layoutCapacity(options.priorLayout)]:options.priorLayout}:{})};for(const [k,l] of Object.entries(priors)){if(matchesLayout(l,notes))savedLayouts[k]=l;else compactWarning='Una adaptación anterior no coincide con la melodía actual.';}}catch{compactWarning='La adaptación anterior no se pudo comprobar.';}
 savedLayout=savedLayouts[capacity]||null;if(options.hadPriorCompact&&!savedLayout)compactWarning=compactWarning||'La adaptación anterior se conserva mientras no cambies la melodía.';

 let dirty=!!options.recoveryRecord,busy=false,modified=false,active=nativeEdit?(originalRows.find(r=>r.id===initialSource?.id)?.id||originalRows[0]?.id||null):sourceOnly?(originalRows[0]?.id??null):ARC,visible=new Set((nativeEdit||sourceOnly)?[nativeEdit?(originalRows.find(r=>r.id===initialSource?.id)?.id||originalRows[0]?.id):originalRows[0]?.id].filter(Boolean):[ARC]),chosen=new Set(),range=null,rangeAnchor=null,cursor=edges[0],step=.25,px=nativeEdit?112:48,rowHeight=22,mode='browse',view='roll',clip=null,measureClip=null,undo=[],redo=[],selectionLoss=null,gesture=null,closed=false,scoreTicket=0;
 const recovery=sourceOnly?null:options.draftHandle;
 if(!sourceOnly&&options.recoveryRecord){const r=options.recoveryRecord.arcadeState;
  if(!r||!Array.isArray(r.notes)||!Array.isArray(r.independent)||r.notes.some(n=>!Number.isFinite(n.beat)||!Number.isFinite(n.duration)||!Number.isFinite(n.midi)||n.duration<=0||n.beat<0||n.beat+n.duration>end+EPS))throw Error('No se pudo verificar el borrador Arcade.');
  notes=sort(r.notes.map(n=>({...n,cuts:(n.cuts||[]).map(c=>({...c}))})));independent=r.independent.map(c=>({...c}));legacy=!!r.legacy;modified=!!r.modified;lastInsertedUid=notes.some(n=>n.uid===r.lastInsertedUid)?r.lastInsertedUid:null;
  savedLayouts={...(r.savedLayouts||{})};savedLayout=savedLayouts[capacity]||null;touchedCapacities=new Set(r.touchedCapacities||[]);compactTouched=!!r.compactTouched;
  count=notes.reduce((max,n)=>Math.max(max,Number(String(n.uid).match(/^a(\d+)$/)?.[1])||0),count);cursor=clamp(Number(options.recoveryRecord.cursor)||edges[0],edges[0],end);
 }
 const d=root.document,el=(tag,cls='',text='')=>{const e=d.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e},button=(text,action,cls='',label=text)=>{const b=el('button','as-button '+cls,text);b.type='button';b.setAttribute('aria-label',label);b.title=label;b.onclick=action;return b;};
 const dlg=el('dialog','as-dialog'),head=el('header','as-header'),title=el('div','as-title'),titleText=el('h2','',options.initialTitle||piece.title||'Partitura'),small=el('small','','Arcade · Piano'),closeBtn=button('Cerrar',close,'as-plain'),saveBtn=button('Guardar',()=>persist(true),'as-primary',options.saveLabel||'Guardar versión Arcade');title.append(titleText,small);head.append(closeBtn,title,saveBtn);dlg.setAttribute('aria-label',sourceOnly?'Vista protegida de la partitura':'Editor de melodía Arcade');if(nativeEdit){dlg.dataset.nativeEdit='true';dlg.setAttribute('aria-label','Editor de notas MIDI');small.textContent='MIDI · Edición de notas';}if(sourceOnly){dlg.dataset.sourceOnly='true';small.textContent='Partitura · Vista protegida';small.title=options.protectedReason||'';saveBtn.style.visibility='hidden';saveBtn.disabled=true;}
 const transport=el('div','as-transport'),prevBtn=button('⏮',()=>jump(-1),'as-icon','Compás anterior'),playBtn=button('▶',()=>playing||playPending?pause():play(),'as-icon as-play-toggle','Reproducir'),stopBtn=button('■',stop,'as-icon','Detener'),nextBtn=button('⏭',()=>jump(1),'as-icon','Compás siguiente'),position=el('output','as-position'),mixBtn=button('Oír selección',()=>{pause();mix=!mix;refreshButtons();},'as-mix','Escuchar conjunto o pistas seleccionadas');
 const icon=(b,path)=>{b.textContent='';const svg=d.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');for(const code of path){const p=d.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',code);svg.append(p);}b.append(svg);};
 icon(prevBtn,['M18 5 8 12l10 7V5z','M5 5v14']);icon(playBtn,['m8 5 12 7-12 7V5z']);icon(stopBtn,['M6 6h12v12H6z']);icon(nextBtn,['M6 5l10 7-10 7V5z','M19 5v14']);
 icon(closeBtn,['M15 5l-7 7 7 7']);closeBtn.classList.add('as-icon');icon(saveBtn,['M4 13l5 5L20 6']);saveBtn.append(el('span','as-caption','Guardar'));
 const tempoMenu=el('details','as-tempo-menu'),tempoSummary=el('summary','as-button'),tempoChoices=el('div','as-menu'),loopBtn=button('',()=>{loop=!loop;loopBtn.setAttribute('aria-pressed',String(loop));},'as-icon as-loop','Repetir reproducción'),foldBtn=button('',()=>{timeline.hidden=!timeline.hidden;splitter.hidden=timeline.hidden;foldBtn.setAttribute('aria-pressed',String(!timeline.hidden));applySplit();},'as-icon as-fold','Mostrar u ocultar pistas');
 tempoSummary.setAttribute('aria-label','Velocidad de reproducción');tempoSummary.textContent=(piece.bpm||120)+' ♩';tempoMenu.append(tempoSummary,tempoChoices);for(const n of [.5,.75,1,1.25,1.5])tempoChoices.append(button(Math.round(n*100)+' % · '+Math.round((piece.bpm||120)*n)+' bpm',()=>{pause();speed=n;tempoSummary.textContent=Math.round((piece.bpm||120)*n)+' ♩';tempoMenu.open=false;},'','Velocidad '+Math.round(n*100)+' %'));
 icon(loopBtn,['M4 11V7h16l-4-4','M20 13v4H4l4 4']);loopBtn.setAttribute('aria-pressed','false');icon(foldBtn,['M3 5h18','M3 10h18','M3 15h18','M3 20h18']);foldBtn.setAttribute('aria-pressed','true');
 transport.append(prevBtn,playBtn,stopBtn,nextBtn,position);
 const topHead=el('div','as-section-head'),topLabel=el('strong','','Pistas'),rangeBtn=button('Compases',()=>{selectionLoss=null;mode=mode==='range'?'browse':'range';rangeAnchor=null;range=null;chosen.clear();refresh();if(mode==='range')status('Marca las pistas arriba y toca el primer y último compás.');},'','Seleccionar compases'),clearRange=button('×',()=>{range=null;rangeAnchor=null;mode='browse';refresh();},'as-icon','Quitar selección de compases');const allBtn=button('Todas',toggleAllTracks,'as-all','Seleccionar todas las pistas');topHead.append(topLabel,allBtn,rangeBtn,clearRange);
 const timeline=el('div','as-timeline'),board=el('div','as-board');
 timeline.setAttribute('role','region');timeline.setAttribute('aria-label','Pistas y compases · pellizca para ampliar o reducir');timeline.append(board);const quickNav=el('div','as-quick-nav'),quickSlider=el('input','as-quick-slider'),quickLabel=el('output','as-quick-label');quickSlider.type='range';quickSlider.min='0';quickSlider.max='0';quickSlider.step='1';quickSlider.value='0';quickSlider.setAttribute('aria-label','Desplazar por toda la partitura');quickNav.append(quickSlider,quickLabel);const splitter=el('div','as-splitter');splitter.tabIndex=0;splitter.setAttribute('role','separator');splitter.setAttribute('aria-orientation','horizontal');splitter.setAttribute('aria-label','Ajustar altura de pistas y piano roll');splitter.title='Arrastra para ampliar o reducir la vista de pistas';splitter.append(el('span','as-grip'));
 const lowerHead=el('div','as-section-head as-lower-head'),trackLabel=el('strong'),rollBtn=button('Barras',()=>setView('roll')),scoreBtn=button('Partitura',()=>setView('score'));lowerHead.append(trackLabel);const viewToggle=el('div','as-view-toggle');icon(rollBtn,['M3 17h6','M8 12h8','M14 7h7']);rollBtn.append(el('span','as-caption','Barras'));icon(scoreBtn,['M9 18V6l11-3v12','M9 18a3 2 0 1 1-6 0 3 2 0 1 1 6 0','M20 15a3 2 0 1 1-6 0 3 2 0 1 1 6 0']);scoreBtn.append(el('span','as-caption','Partitura'));viewToggle.append(rollBtn);if(!rawMidi)viewToggle.append(scoreBtn);head.insertBefore(viewToggle,saveBtn);
 const tools=el('div','as-tools'),selectBtn=button('Seleccionar',()=>{selectionLoss=null;mode=mode==='select'?'browse':'select';range=null;rangeAnchor=null;refresh();},'','Seleccionar varias notas'),addBtn=button('+ Nota',()=>{selectionLoss=null;if(active!==ARC){selectTrack(ARC);}mode=mode==='add'?'browse':'add';chosen.clear();range=null;refresh();},'','Añadir nota'),grid=el('select','as-grid');grid.setAttribute('aria-label','Resolución de la cuadrícula');for(const [v,t] of [[1,'Negra'],[.5,'Corchea'],[.25,'Semicorchea'],[1/3,'Tresillo'],[.125,'Fusa']]){const o=el('option','',t);o.value=v;grid.append(o)}grid.value=String(step);grid.onchange=()=>{step=Number(grid.value)||.25;refresh();};const zoomAxis=el('select','as-grid as-zoom-axis');zoomAxis.setAttribute('aria-label','Eje de zoom');zoomAxis.title='Desplaza con dos dedos o rueda; para zoom, pellizca o usa Ctrl/Cmd + rueda (Mayús + rueda: altura).';for(const [v,t] of [['time','Tiempo ↔'],['pitch','Altura ↕'],['both','Ambos']]){const o=el('option','',t);o.value=v;zoomAxis.append(o)}const zoomOut=button('−',()=>zoom(.8,zoomAxis.value),'as-icon','Reducir zoom'),zoomIn=button('+',()=>zoom(1.25,zoomAxis.value),'as-icon','Ampliar zoom');icon(selectBtn,['M5 5h14v14H5z','M5 5v1','M19 19v-1']);selectBtn.append(el('span','','Seleccionar'));selectBtn.classList.add('as-with-icon','as-select-notes','as-edit-mode');icon(addBtn,['M12 19h9','m16 3 5 5L8 21l-5 1 1-5L16 3z','m13 6 5 5']);addBtn.append(el('span','','Nota'));addBtn.classList.add('as-with-icon','as-edit-mode');const zoomGroup=el('div','as-zoom-group');zoomGroup.append(zoomAxis,zoomOut,zoomIn);tools.append(selectBtn,addBtn,grid,zoomGroup);
 const compactControls=el('div','as-compact-controls'),compactInfo=el('div','as-compact-info'),compactLabel=el('strong'),compactCount=el('small'),proposeBtn=button('Ajustar melodía',proposeCompact,'as-adjust','Ajustar melodía al rango disponible'),compareBtn=button('Ver original',compareCompact,'','Comparar original y adaptación'),applyBtn=button('Aplicar',applyCompact,'as-primary','Aplicar adaptación compacta'),discardBtn=button('×',discardCompact,'as-icon','Descartar propuesta compacta'),resetCompactBtn=button('Quitar',removeCompact,'','Quitar adaptación guardada');
 compactInfo.append(compactLabel,compactCount);compactControls.append(compactInfo);
 const roll=el('div','as-roll'),rollContent=el('div','as-roll-content'),keys=el('div','as-keys'),gridCanvas=el('div','as-grid-canvas'),noteLayer=el('div','as-note-layer'),rollCursor=el('div','as-cursor'),rangeLayer=el('div','as-range'),box=el('div','as-box');rollContent.append(keys,gridCanvas);const compactBand=el('div','as-compact-band'),gridLines=el('div','as-roll-grid-lines'),measureLines=el('div','as-roll-measure-lines'),rollRuler=el('div','as-roll-ruler'),rollNumbers=el('div','as-roll-numbers');rollRuler.append(rollNumbers);const drawGhost=el('div','as-draw-preview');drawGhost.hidden=true;drawGhost.setAttribute('aria-hidden','true');drawGhost.style.cssText='position:absolute;pointer-events:none;z-index:5;box-sizing:border-box;border:1px dashed #fff;background:#4285f4aa;border-radius:4px';gridCanvas.append(compactBand,gridLines,measureLines,rangeLayer,noteLayer,rollCursor,box,drawGhost);roll.append(rollRuler,rollContent);roll.tabIndex=-1;
 const scorePane=el('div','as-score-pane');scorePane.hidden=true;const footer=el('footer','as-footer'),copyBtn=button('Copiar',copy),pasteBtn=button('Pegar',paste),deleteBtn=button('Borrar',removeSelected),undoBtn=button('↶',()=>history(undo,redo),'as-icon','Deshacer'),redoBtn=button('↷',()=>history(redo,undo),'as-icon','Rehacer'),more=el('details','as-more'),moreMenu=el('div','as-menu'),moreLabel=el('summary','as-button','⋯');moreLabel.setAttribute('aria-label','Más opciones');
 const selectTrackAll=button('Seleccionar pista completa',selectWholeTrack,'','Seleccionar pista completa');selectTrackAll.setAttribute('aria-keyshortcuts','Control+A Meta+A');
 const reset=button('Usar pista activa como melodía',()=>{try{if(draftLayout)throw Error('Aplica o descarta la propuesta primero.');if(active===ARC)throw Error('Selecciona una pista original arriba.');const r=srcById.get(active);if(!r?.notes.length||r.t.percussion||r.t.playbackOnly)throw Error('No hay notas melódicas en esta pista.');remember();notes=allFromTrack(r);independent=[];legacy=false;selectTrack(ARC);status('Melodía superior copiada. Puedes editarla.');}catch(e){status(e.message)}});
 const clear=button('Vaciar melodía Arcade',()=>{if(draftLayout){status('Aplica o descarta la propuesta primero.');return;}if(!notes.length)return;remember();notes=[];independent=[];legacy=false;selectTrack(ARC);status('Pista Arcade vacía. Copia notas de las otras pistas.');});
 const restore=button('Restaurar acompañamiento de selección',()=>{if(draftLayout){status('Aplica o descarta la propuesta primero.');return;}if(active!==ARC){status('Selecciona notas de Arcade.');return;}const selected=notes.filter(x=>chosen.has(x.uid)||range&&overlap(x,...range));if(!selected.length){status('Selecciona notas o compases de Arcade.');return;}remember();notes=notes.filter(n=>!selected.includes(n));chosen.clear();range=null;independent=[];legacy=false;refresh();status('Las barras se han eliminado; sus notas originales vuelven al acompañamiento. Puedes deshacerlo.');});
 const repeatBtn=button('Repetir selección',repeat),saveAsBtn=button(options.onSaveAs?'Guardar como…':'Exportar una copia…',saveCopy),exportBtn=button('Compartir MusicXML…',()=>persist(false));repeatBtn.title='Repetir selección o última nota (R)';repeatBtn.setAttribute('aria-keyshortcuts','R');for(const b of [selectTrackAll,reset,clear,restore,repeatBtn,saveAsBtn,exportBtn])b.addEventListener('click',()=>more.open=false);moreMenu.append(selectTrackAll,repeatBtn,reset,clear,restore,saveAsBtn,exportBtn);const menuHeading=el('h3','as-menu-heading','Herramientas'),menuClose=button('Cerrar',()=>{more.open=false;},'as-menu-close','Cerrar herramientas');more.append(moreLabel,moreMenu);moreMenu.append(menuClose);more.addEventListener('toggle',()=>{if(more.open)tempoMenu.open=false;});more.addEventListener('click',e=>{if(e.target===more){e.preventDefault();more.open=false;}});tempoMenu.addEventListener('toggle',()=>{if(tempoMenu.open)more.open=false;});dlg.addEventListener('click',e=>{if(more.open&&!more.contains(e.target))more.open=false;if(tempoMenu.open&&!tempoMenu.contains(e.target))tempoMenu.open=false;});
 icon(copyBtn,['M9 9h11v12H9z','M5 16H3V3h11v2']);icon(pasteBtn,['M8 5H5v16h14V5h-3','M9 3h6v4H9z','M9 12h6','M9 16h4']);icon(undoBtn,['M9 5l-6 6 6 6','M4 11h10q7 0 7 8']);icon(redoBtn,['M15 5l6 6-6 6','M20 11H10q-7 0-7 8']);icon(moreLabel,['M5 12h.2M12 12h.2M19 12h.2']);
 icon(deleteBtn,['M3 6h18','M8 6V3h8v3','M5 6l1 15h12l1-15','M10 10v7','M14 10v7']);deleteBtn.classList.add('as-with-icon','as-delete');const octaveDown=button('↓8',()=>shiftOctave(-12),'as-octave','Bajar selección una octava'),octaveUp=button('↑8',()=>shiftOctave(12),'as-octave','Subir selección una octava'),quickRepeat=button('×2',repeat,'as-context-repeat','Repetir selección'),octaveQuick=el('div','as-octave-quick');octaveQuick.setAttribute('role','group');octaveQuick.setAttribute('aria-label','Repetir y desplazar octavas');octaveQuick.append(quickRepeat,octaveUp,octaveDown);if(nativeEdit){const up=button('↑1',()=>shiftSelectedPitch(1),'as-octave','Subir un semitono'),down=button('↓1',()=>shiftSelectedPitch(-1),'as-octave','Bajar un semitono');octaveQuick.prepend(up,down);}octaveQuick.hidden=true;footer.append(compactControls);moreMenu.prepend(menuHeading,rangeBtn,clearRange,mixBtn,grid,zoomGroup,button('Ampliar pistas',()=>{zoomTracks(1.35);more.open=false;}),button('Reducir pistas',()=>{zoomTracks(1/1.35);more.open=false;}),button('Restablecer zoom de pistas',()=>{resetOverview();more.open=false;}),compareBtn,resetCompactBtn);tools.append(octaveQuick,copyBtn,pasteBtn,deleteBtn,undoBtn,redoBtn,more,proposeBtn,applyBtn,discardBtn);
 const msg=el('div','as-status');msg.hidden=true;msg.setAttribute('role','status');const topControls=el('div','as-top-controls'),rollControls=el('div','as-roll-controls');quickNav.removeChild(quickLabel);transport.append(quickNav,tempoMenu,loopBtn,foldBtn);topControls.append(transport);rollControls.append(lowerHead,tools);const octaveNarrow=matchMedia('(max-width:620px)');function placeOctaveQuick(){const parent=octaveNarrow.matches?rollControls:tools;if(octaveQuick.parentNode===parent)return;if(parent===rollControls)parent.append(octaveQuick);else parent.insertBefore(octaveQuick,copyBtn);}octaveNarrow.addEventListener?.('change',placeOctaveQuick);dlg.addEventListener('close',()=>octaveNarrow.removeEventListener?.('change',placeOctaveQuick));placeOctaveQuick();for(const b of [rangeBtn,clearRange,mixBtn,proposeBtn,applyBtn,discardBtn])b.addEventListener('click',()=>more.open=false);
 if(sourceOnly){for(const b of [selectTrackAll,rangeBtn,clearRange,selectBtn,addBtn,copyBtn,pasteBtn,deleteBtn,undoBtn,redoBtn,proposeBtn,applyBtn,discardBtn,grid,octaveDown,octaveUp,quickRepeat,compareBtn,resetCompactBtn,reset,clear,restore,repeatBtn,saveAsBtn,exportBtn])b.dataset.protectedEdit='true';}
 if(rawMidi){saveAsBtn.remove();exportBtn.remove();}if(nativeEdit){for(const b of [rangeBtn,clearRange,addBtn,copyBtn,pasteBtn,deleteBtn,quickRepeat,repeatBtn,reset,clear,restore,compareBtn,resetCompactBtn]){b.hidden=true;b.style.display='none';}grid.insertBefore(new Option('Sin cuantizar','0'),grid.firstChild);grid.value='0';step=.25;}
 dlg.append(head,topControls,timeline,splitter,rollControls,roll,scorePane,msg,footer);d.body.append(dlg);
 let syncScroll=false,frameReq=0,layoutWidth=0,overviewPx=48,overviewWidth=0,overviewUserZoom=null,topPitch=127,bottomPitch=12,scrollCenter=true,scoreLayout=null,scoreStrip=null,scoreAt=-1,splitRatio=null,splitDrag=null;
 const touchPoints=new Map();let pinch=null,pinchUsed=false,pinchFrame=0,pinchNext=null,lastBlankTap=null;
 let statusTimer=0;
 function status(s='',persistent=false){clearTimeout(statusTimer);msg.textContent=s;msg.hidden=!s;if(s&&!persistent)statusTimer=setTimeout(()=>{msg.hidden=true;msg.textContent='';},4200);}
 function splitSpace(){return Math.max(0,dlg.clientHeight-[head,topControls,splitter,rollControls,footer].reduce((n,e)=>n+(e.hidden?0:e.offsetHeight),0));}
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
 const positionText=()=>{const i=barIndex(cursor);return String(barLabel(i)).padStart(2,'0')+'.'+Math.floor((cursor-edges[i])/metricUnit(edges[i])+1);};
 function checkpointRecovery(){if(recovery&&dirty)recovery.checkpoint({xml:sourceXml,title:titleText.textContent,arcadeState:snapshot(),cursor},status);}
 function snapshot(){return {notes:notes.map(n=>({...n,cuts:(n.cuts||[]).map(c=>({...c}))})),independent:independent.map(c=>({...c})),legacy,modified,lastInsertedUid,savedLayouts:{...savedLayouts},touchedCapacities:[...touchedCapacities],compactTouched};}
 // The last accidental deselection is UI-only; keep it separate from
 // musical history so Deshacer cannot change a note in this situation.
 function selectionState(){return {ids:[...chosen],range:range?[...range]:null,rangeAnchor,cursor,mode,active,visible:[...visible]};}
 function lostSelectionBefore(){return chosen.size>1||range?selectionState():null;}
 function noteSelectionLoss(before){if(before)selectionLoss={before,after:selectionState(),undone:false};}
 function sameSelectionState(a){return !!a&&a.mode===mode&&a.active===active&&a.visible.length===visible.size&&a.visible.every(id=>visible.has(id))&&a.ids.length===chosen.size&&a.ids.every(id=>chosen.has(id))&&(!a.range&&!range||!!a.range&&!!range&&a.range.every((v,i)=>v===range[i]));}
 function canUndoSelection(redoing=false){return !!selectionLoss&&selectionLoss.undone===redoing&&sameSelectionState(redoing?selectionLoss.before:selectionLoss.after);}
 function restoreLostSelection(redoing=false){
  if(!canUndoSelection(redoing))return false;
  const a=redoing?selectionLoss.after:selectionLoss.before;chosen=new Set(a.ids);range=a.range?[...a.range]:null;rangeAnchor=a.rangeAnchor;cursor=a.cursor;mode=a.mode;lastBlankTap=null;
  selectionLoss.undone=!redoing;refreshButtons();drawTimeline();drawRoll();drawCursors();status(redoing?'Selección deshecha.':'Selección recuperada.');return true;
 }
 function remember(compactOnly=false){selectionLoss=null;pause();undo.push(snapshot());if(undo.length>48)undo.shift();redo=[];dirty=true;if(!compactOnly){modified=true;draftLayout=null;compactView='original';cachedNotes=null;}}
 function history(from,to){if(restoreLostSelection(from===redo))return;selectionLoss=null;if(!from.length)return;pause();to.push(snapshot());const v=from.pop();notes=v.notes;independent=v.independent;legacy=v.legacy;modified=v.modified;lastInsertedUid=v.lastInsertedUid||null;savedLayouts={...v.savedLayouts};savedLayout=savedLayouts[capacity]||null;touchedCapacities=new Set(v.touchedCapacities);compactTouched=!!v.compactTouched;draftLayout=null;compactView='original';cachedNotes=null;dirty=true;chosen.clear();refresh();status(from===undo?'Cambio deshecho.':'Cambio rehecho.');}
 let nativeRowsCache=null,nativeRowsNotes=null;
 function trackRows(){if(nativeEdit){if(nativeRowsNotes===notes&&nativeRowsCache)return nativeRowsCache;const grouped=new Map();for(const n of notes){const a=grouped.get(n.row)||[];a.push(n);grouped.set(n.row,a);}nativeRowsNotes=notes;return nativeRowsCache=originalRows.map(r=>r.t.percussion||r.t.playbackOnly?r:{...r,notes:grouped.get(r.id)||[]});}if(sourceOnly)return originalRows;return [{id:ARC,name:'Melodía Arcade',notes},...originalRows];}
 function visibleNotes(){return trackRows().filter(r=>visible.has(r.id)).flatMap(r=>r.notes);}
 function suggested(){if(cachedNotes!==notes){cachedNotes=notes;try{cachedLayout=suggestLayout(notes,piece,baseClock,engine,capacity);}catch{cachedLayout=null;}}return cachedLayout;}
 function displayedLayout(){if(sourceOnly||nativeEdit)return null;return draftLayout||savedLayout||suggested();}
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
 function refreshCompact(){for(const [k,l] of Object.entries(savedLayouts))if(!matchesLayout(l,notes))delete savedLayouts[k];if(!draftLayout&&deviceCapacity()!==capacity){capacity=deviceCapacity();cachedNotes=null;compactView='original';scrollCenter=true;}savedLayout=savedLayouts[capacity]||null;const plan=displayedLayout(),preview=projected();const canAdjust=view==='roll'&&active===ARC&&!!plan;compactControls.hidden=!canAdjust;footer.hidden=!canAdjust;for(const b of [proposeBtn,compareBtn,applyBtn,discardBtn,resetCompactBtn])b.hidden=!canAdjust;
  if(!canAdjust)return;if(active===ARC&&(plan.lo<bottomPitch||plan.hi>topPitch))scrollCenter=true;const outside=notes.filter(n=>n.midi<plan.lo||n.midi>plan.hi).length,shifted=plan.rows.filter(n=>n.midi!==n.key).length;
  compactLabel.textContent=capacity+' blancas · '+noteName(plan.lo)+'–'+noteName(plan.hi);compactCount.textContent=preview?shifted+' desplazadas':outside+' fuera del rango';compactCount.classList.toggle('as-outside-count',!preview&&outside>0);
  proposeBtn.hidden=!!draftLayout||!!savedLayout||outside===0;compareBtn.hidden=!draftLayout&&!savedLayout;compareBtn.textContent=preview?'Original':'Compacta';applyBtn.hidden=!draftLayout;discardBtn.hidden=!draftLayout;resetCompactBtn.hidden=!savedLayout||!!draftLayout;for(const b of [proposeBtn,compareBtn,applyBtn,discardBtn,resetCompactBtn])b.disabled=busy;
  compactControls.dataset.preview=String(preview);
 }
 function changeTracks(next,id){selectionLoss=null;lastBlankTap=null;pause();if(active!==id){compactView='original';}visible=next;active=id;chosen.clear();range=null;rangeAnchor=null;mode='browse';scrollCenter=true;refresh();status();}
 function selectTrack(id,multi=false){if((sourceOnly||nativeEdit)&&id===ARC)return;if(!multi){changeTracks(new Set([id]),id);return;}const next=new Set(visible);if(next.has(id))next.delete(id);else next.add(id);changeTracks(next,next.has(active)?active:next.has(id)?id:[...next].at(-1)??null);}
 function toggleAllTracks(){const rows=trackRows();if(visible.size===rows.length){changeTracks(new Set(),null);return;}changeTracks(new Set(rows.map(r=>r.id)),active??(sourceOnly?rows[0]?.id??null:ARC));}
 function selectWholeTrack(){
  selectionLoss=null;  const row=trackRows().find(r=>r.id===active);if(sourceOnly||busy||!row)return;
  pause();mode='select';range=rangeAnchor=null;lastBlankTap=null;chosen=new Set(row.notes.map(n=>n.uid));more.open=false;refresh();roll.focus({preventScroll:true});
  status(chosen.size+' notas seleccionadas de '+row.name+'.');
 }
 function shiftSelectedPitch(delta){
  if(nativeEdit){if(busy)return;const ids=new Set(noteSelection().filter(n=>n.row===active&&!n.percussion).map(n=>n.uid)),p=nativeEditProposal(notes,ids,0,delta,null,end,piece.midiNative.division);if(!p?.changed){status('Selecciona notas de la pista activa, dentro del rango MIDI.');return;}commitEdit({proposal:p});chosen=ids;range=null;roll.focus({preventScroll:true});return;}
  if(sourceOnly||busy||active!==ARC||view!=='roll'||projected()||draftLayout){status('Selecciona la melodía Arcade original para cambiar sus teclas.');return;}
  const selected=noteSelection();if(!selected.length)return;if(selected.some(n=>n.row!==ARC)){status('Selecciona solo las notas de Arcade; las pistas originales son referencias.');return;}
  if(selected.some(n=>n.midi+delta<12||n.midi+delta>127)){status('Alguna nota quedaría fuera del rango editable.');return;}
  const before=association(),ids=new Set(selected.map(n=>n.uid));
  if(before.unresolved.some(n=>ids.has(n.uid))||legacy&&before.unresolved.length){status('Hay notas sin origen inequívoco. Copia sus notas originales antes de cambiar la altura.');return;}
  // Pin source events before a semitone move so a pitch-class match cannot
  // claim a different original voice; the score is never transposed here.
  const links=new Map(before.links.map(l=>[layoutKey(l.beat,l.midi),l.events])),cuts=new Map(before.cuts.map(c=>[c.trackId+'|'+c.eventId,c]));
  const next=notes.map(n=>{if(!ids.has(n.uid))return n;const events=links.get(layoutKey(n.beat,n.midi))||[];return {...n,midi:n.midi+delta,cuts:events.map(e=>cuts.get(e.trackId+'|'+e.eventId)).filter(Boolean).map(c=>({...c}))};});
  const after=associateLinks(next,[...rawById.values()]);
  const signature=map=>map.links.flatMap(l=>l.events.map(e=>[l.beat,l.duration,e.trackId,e.eventId].join('|'))).sort().join('\n');
  if(signature(before)!==signature(after)){status('El cambio alteraría el origen de alguna barra. No se ha modificado la melodía.');return;}
  remember();notes=next;legacy=false;chosen=ids;range=rangeAnchor=null;scrollCenter=true;refresh();roll.focus({preventScroll:true});
  status(selected.length+' teclas desplazadas. El sonido original no cambia.');
 }
 function shiftOctave(delta){if(nativeEdit){shiftSelectedPitch(delta);return;}if(projected()){shiftCompact(delta);return;}if(active!==ARC||draftLayout)return;const selected=noteSelection().filter(n=>n.row===ARC);if(!selected.length||selected.some(n=>n.midi+delta<12||n.midi+delta>127))return;const ids=new Set(selected.map(n=>n.uid));remember();notes=notes.map(n=>ids.has(n.uid)?{...n,midi:n.midi+delta}:n);legacy=false;chosen=ids;range=null;scrollCenter=true;refresh();status(selected.length+(selected.length===1?' tecla desplazada':' teclas desplazadas')+' una octava. El sonido original no cambia.');}
 let routeAudition=null,auditionResume=null,auditionFinished=false,auditionFollowing=false;
 function setCursor(b,follow=false){if(!auditionFollowing){auditionResume=null;auditionFinished=false;}cursor=clamp(b,0,end);drawCursors();if(follow){const x=cursor*px,available=roll.clientWidth-gutter(roll);if(view==='roll'&&(x<roll.scrollLeft||x>roll.scrollLeft+available-28)){roll.scrollLeft=Math.max(0,x-available*.18);requestRender();}const tx=cursor*overviewPx,avail=timeline.clientWidth-trackGutter();if(!timeline.hidden&&(tx<timeline.scrollLeft||tx>timeline.scrollLeft+avail-10))timeline.scrollLeft=Math.max(0,tx-avail*.18);}}
 function trackGutter(){return Number.parseFloat(getComputedStyle(dlg).getPropertyValue('--as-gutter'))||96;}
 function gutter(scroller=roll){return scroller===timeline?trackGutter():Number.parseFloat(getComputedStyle(keys).width)||46;}
 function localPoint(x,y){const r=roll.getBoundingClientRect();return {x:Math.max(0,x-r.left-gutter()),y:y-r.top-rollRuler.offsetHeight};}
 function setZoom(newPx,newHeight,anchor,point){
  const nextPx=clamp(newPx,16,256),nextH=clamp(newHeight,16,52);
  if(Math.abs(nextPx-px)>.02||Math.abs(nextH-rowHeight)>.02){px=nextPx;rowHeight=nextH;refresh();}
  roll.scrollLeft=Math.max(0,anchor.beat*px-point.x);roll.scrollTop=Math.max(0,anchor.row*rowHeight-point.y);requestRender();
 }
 function zoom(r,axis='time'){const point={x:Math.max(1,(roll.clientWidth-gutter())/2),y:Math.max(0,(roll.clientHeight-rollRuler.offsetHeight)/2)};setZoom(axis==='pitch'?px:px*r,axis==='time'?rowHeight:rowHeight*r,{beat:(roll.scrollLeft+point.x)/px,row:(roll.scrollTop+point.y)/rowHeight},point);}
 function pinchGeometry(){const [a,b]=[...touchPoints.values()];if(!a||!b)return null;return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,dx:Math.abs(a.x-b.x),dy:Math.abs(a.y-b.y),distance:Math.max(12,Math.hypot(a.x-b.x,a.y-b.y))};}
 function beginPinch(){const g=pinchGeometry();if(!g)return;lastBlankTap=null;pause();gesture=null;box.hidden=true;drawGhost.hidden=true;drawRoll();const p=localPoint(g.x,g.y);pinch={distance:g.distance,dx:g.dx,dy:g.dy,axis:g.dx>=g.dy*1.65?'time':g.dy>=g.dx*1.65?'pitch':'both',px,rowHeight,anchor:{beat:(roll.scrollLeft+p.x)/px,row:(roll.scrollTop+p.y)/rowHeight}};pinchUsed=true;}
 function flushPinch(){if(pinchFrame)cancelAnimationFrame(pinchFrame);pinchFrame=0;if(!pinchNext)return;const q=pinchNext;pinchNext=null;setZoom(q.px,q.height,q.anchor,q.point);}
 function trackTouch(e){if(e.pointerType!=='touch')return;
  touchPoints.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(touchPoints.size>=2||pinchUsed){e.preventDefault();e.stopImmediatePropagation();if(touchPoints.size>=2&&!pinch)beginPinch();for(const id of touchPoints.keys())try{roll.setPointerCapture(id);}catch{}}
 }
 roll.addEventListener('pointerdown',trackTouch,true);
 roll.addEventListener('pointermove',e=>{if(e.pointerType!=='touch'||!touchPoints.has(e.pointerId))return;touchPoints.set(e.pointerId,{x:e.clientX,y:e.clientY});if(!pinchUsed)return;e.preventDefault();e.stopImmediatePropagation();const g=pinchGeometry();if(pinch&&g){const axis=pinch.axis,ratio=axis==='time'?g.dx/Math.max(12,pinch.dx):axis==='pitch'?g.dy/Math.max(12,pinch.dy):g.distance/pinch.distance;pinchNext={px:axis==='pitch'?pinch.px:pinch.px*ratio,height:axis==='time'?pinch.rowHeight:pinch.rowHeight*ratio,anchor:pinch.anchor,point:localPoint(g.x,g.y)};if(!pinchFrame)pinchFrame=requestAnimationFrame(flushPinch);}},true);
 function endTouch(e){if(!touchPoints.has(e.pointerId))return;touchPoints.delete(e.pointerId);if(!pinchUsed)return;e.preventDefault();e.stopImmediatePropagation();if(touchPoints.size<2){flushPinch();pinch=null;}if(!touchPoints.size)pinchUsed=false;}
 roll.addEventListener('contextmenu',e=>e.preventDefault());roll.addEventListener('pointerup',endTouch,true);roll.addEventListener('pointercancel',endTouch,true);
 const rollCenter=()=>({x:Math.max(1,(roll.clientWidth-gutter())/2),y:Math.max(0,(roll.clientHeight-rollRuler.offsetHeight)/2)});
 const zoomPoint=e=>Number.isFinite(e.clientX)&&Number.isFinite(e.clientY)?localPoint(e.clientX,e.clientY):rollCenter();
 function zoomFrom(ratio,axis,p,origin=null){const a=origin||{px,rowHeight,anchor:{beat:(roll.scrollLeft+p.x)/px,row:(roll.scrollTop+p.y)/rowHeight}};setZoom(axis==='pitch'?a.px:a.px*ratio,axis==='time'?a.rowHeight:a.rowHeight*ratio,a.anchor,p);}
 const nativePinch=editorNativePinch(roll,e=>{if(touchPoints.size||gesture||busy)return null;const p=zoomPoint(e);return {px,rowHeight,point:p,axis:e.shiftKey?'pitch':zoomAxis.value,anchor:{beat:(roll.scrollLeft+p.x)/px,row:(roll.scrollTop+p.y)/rowHeight}};},(pinch,e)=>{if(!touchPoints.size&&!busy)zoomFrom(e.scale,pinch.axis,pinch.point,pinch);});
 roll.addEventListener('wheel',e=>{
  const explicit=e.ctrlKey||e.metaKey||e.shiftKey;
  if(!explicit){nativePinch.cancel();if(!gesture&&!touchPoints.size&&!busy)editorWheelPan(roll,e);return;}
  e.preventDefault();if(nativePinch.active||gesture||touchPoints.size||busy)return;
  const delta=(e.deltaY||e.deltaX)*(e.deltaMode===1?16:e.deltaMode===2?100:1);if(!delta)return;
  zoomFrom(Math.exp(-clamp(delta,-200,200)*.008),e.shiftKey?'pitch':zoomAxis.value,zoomPoint(e));
 },{passive:false});
 function updatePitch(){const ns=visualNotes();let lo=60,hi=72;if(ns.length){lo=ns.reduce((v,n)=>Math.min(v,n.midi),127);hi=ns.reduce((v,n)=>Math.max(v,n.midi),0);}const layout=active===ARC?displayedLayout():null;if(layout){lo=Math.min(lo,layout.lo);hi=Math.max(hi,layout.hi);}bottomPitch=clamp(lo-6,0,116);topPitch=clamp(hi+6,bottomPitch+11,127);}
 function rowY(m){return (topPitch-m)*rowHeight}
 function noteSelection(){const rows=visibleNotes();if(chosen.size)return rows.filter(n=>chosen.has(n.uid));if(range)return rows.filter(n=>overlap(n,...range));return [];}
 function chooseMeasure(i,id=null){selectionLoss=null;const left=timeline.scrollLeft;pause();if(id&&id!==active){active=id;if(!visible.has(id)){visible=new Set([id]);rangeAnchor=null;}scrollCenter=true;}chosen.clear();if(mode==='range'){if(rangeAnchor===null){rangeAnchor=i;range=[edges[i],edges[i+1]];}else{range=[edges[Math.min(rangeAnchor,i)],edges[Math.max(rangeAnchor,i)+1]];rangeAnchor=null;}}else{range=[edges[i],edges[i+1]];}setCursor(edges[i],true);timeline.scrollLeft=left;refresh();}
  const rangeDesktop=()=>matchMedia('(any-pointer:fine)').matches;
 let measureDrag=null,measureDragFrame=0,measureClickUntil=0;
 function arcRangeIndices(){if(!range)return null;return [barIndex(range[0]),Math.max(0,edges.findIndex(b=>Math.abs(b-range[1])<EPS)-1)];}
 function paintArcadeRange(host,scale,offset){
  if(!host||!range||!rangeDesktop())return;
  const idx=arcRangeIndices();if(!idx)return;
  const band=el('div','as-measure-range-band');band.style.left=(offset+range[0]*scale)+'px';band.style.width=Math.max(1,(range[1]-range[0])*scale)+'px';
  for(const edge of ['left','right']){
   const handle=el('button','as-measure-range-handle');handle.type='button';handle.dataset.measureHandle=edge;handle.setAttribute('aria-label',edge==='left'?'Ajustar inicio de selección':'Ajustar final de selección');
   handle.onkeydown=e=>{if(!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();e.stopPropagation();const r=arcRangeIndices();if(!r)return;const d=e.key==='ArrowLeft'?-1:1;applyArcRange(edge==='left'?Math.max(0,Math.min(r[1],r[0]+d)):r[0],edge==='right'?Math.min(edges.length-2,Math.max(r[0],r[1]+d)):r[1]);};
   band.append(handle);
  }host.append(band);
 }
 function applyArcRange(a,z){
  const next=[edges[Math.min(a,z)],edges[Math.max(a,z)+1]],changed=!range||range[0]!==next[0]||range[1]!==next[1]||mode!=='range';
  mode='range';range=next;rangeAnchor=null;chosen.clear();if(changed){refreshButtons();drawTimeline();drawRoll();}
 }
 function arcMeasuredIndex(kind,x){
  const lane=kind==='tracks'?board.querySelector('.as-ruler-lane'):gridCanvas;if(!lane)return null;
  return barIndex(clamp((x-lane.getBoundingClientRect().left)/(kind==='tracks'?overviewPx:px),edges[0],end-EPS));
 }
 function updateArcMeasureDrag(x){
  const g=measureDrag;if(!g?.started)return;const i=arcMeasuredIndex(g.kind,x);if(i===null)return;
  if(g.edge==='left')applyArcRange(Math.min(i,g.opposite),g.opposite);
  else if(g.edge==='right')applyArcRange(g.opposite,Math.max(i,g.opposite));
  else applyArcRange(g.anchor,i);
 }
 function arcMeasureTick(){measureDragFrame=0;const g=measureDrag;if(!g?.started)return;const r=g.host.getBoundingClientRect(),width=g.kind==='tracks'?trackGutter():gutter(),x=g.lastX;let v=0;
  if(x<r.left+width+16)v=-Math.min(18,Math.max(3,(r.left+width+16-x)/3));else if(x>r.right-22)v=Math.min(18,Math.max(3,(x-r.right+22)/3));
  if(v){const before=g.host.scrollLeft;g.host.scrollLeft+=v;if(g.host.scrollLeft!==before)updateArcMeasureDrag(x);}
  measureDragFrame=requestAnimationFrame(arcMeasureTick);
 }
 function startArcMeasure(e,kind){
  if(!rangeDesktop()||e.pointerType!=='mouse'||e.button!==0||busy||sourceOnly)return;
  const hit=e.target,edge=hit.closest?.('[data-measure-handle]')?.dataset.measureHandle;
  const ruler=kind==='tracks'?hit.closest?.('.as-ruler-lane'):hit.closest?.('.as-roll-ruler');
  const region=kind==='tracks'?hit.closest?.('.as-lane:not(.as-ruler-lane) .as-measure'):null;if(!edge&&!ruler&&!region)return;
  if(kind==='roll'&&e.clientX<roll.getBoundingClientRect().left+gutter())return;
  const i=arcMeasuredIndex(kind,e.clientX);if(i===null)return;const host=kind==='tracks'?timeline:roll,prev=arcRangeIndices(),previousMode=mode;
  measureDrag={id:e.pointerId,host,kind,x:e.clientX,lastX:e.clientX,anchor:e.shiftKey&&prev?prev[0]:i,edge,opposite:edge==='left'?prev?.[1]:prev?.[0],started:!!edge||!!ruler,prev,previousMode};
  if(!measureDrag.started)return;e.preventDefault();e.stopImmediatePropagation();pause();try{host.setPointerCapture(e.pointerId)}catch{}
  if(!edge)applyArcRange(measureDrag.anchor,i);measureDragFrame=requestAnimationFrame(arcMeasureTick);
 }
 function moveArcMeasure(e){const g=measureDrag;if(!g||g.id!==e.pointerId)return;g.lastX=e.clientX;
  if(!g.started){if(e.buttons===0){measureDrag=null;return;}if(Math.abs(e.clientX-g.x)<5)return;g.started=true;pause();try{g.host.setPointerCapture(e.pointerId)}catch{}measureDragFrame=requestAnimationFrame(arcMeasureTick);}
  e.preventDefault();e.stopImmediatePropagation();updateArcMeasureDrag(e.clientX);
 }
 function endArcMeasure(e,cancel=false){const g=measureDrag;if(!g||g.id!==e.pointerId)return;measureDrag=null;if(measureDragFrame)cancelAnimationFrame(measureDragFrame);measureDragFrame=0;if(!g.started)return;e.preventDefault();e.stopImmediatePropagation();measureClickUntil=performance.now()+240;try{g.host.releasePointerCapture(e.pointerId)}catch{}
  if(cancel){if(g.prev)applyArcRange(...g.prev);else{range=null;mode=g.previousMode;refresh();}return;}
  if(range){setCursor(range[0]);refreshButtons();drawTimeline();drawRoll();}
 }
 for(const [host,kind] of [[timeline,'tracks'],[roll,'roll']]){
  host.addEventListener('pointerdown',e=>startArcMeasure(e,kind),true);host.addEventListener('pointermove',moveArcMeasure,true);host.addEventListener('pointerup',e=>endArcMeasure(e),true);host.addEventListener('pointercancel',e=>endArcMeasure(e,true),true);
  host.addEventListener('lostpointercapture',e=>{if(e.target===host)endArcMeasure(e,true)},true);host.addEventListener('click',e=>{if(performance.now()<measureClickUntil){e.preventDefault();e.stopImmediatePropagation();}},true);
 }
 function measureRange(){
  if(!range)throw Error('Selecciona el primer y el último compás.');
  const start=barIndex(range[0]),stop=edges.findIndex(b=>Math.abs(b-range[1])<EPS);
  if(stop<=start)throw Error('Selecciona compases completos.');
  return {start,count:stop-start};
 }
 // The original instrument tracks are reference material only in Arcade.
 // Copy an entire group by reducing simultaneous source pitches to one line;
 // pasting and clearing always target the custom playable melody.
 function rangeMelody(){
  const source=noteSelection();if(!source.length||source.some(n=>n.percussion))return null;
  let c=clipboard(source,range);if(!c)return null;
  if(!mono(c.rows)){const reduced=V.upper(c.rows);c={...c,rows:reduced.map(n=>segment(c.rows.find(q=>q.uid===n.uid)||n,n.beat,n.beat+n.duration))};}
  return c;
 }
 function copyWhole(){try{
  if(busy||projected()||draftLayout)throw Error('Cierra primero la vista previa de la adaptación.');
  const {start,count}=measureRange(),melody=rangeMelody();if(!melody)throw Error('Selecciona compases con notas melódicas.');
  measureClip={start,count,edges:edges.slice(),melody};clip=null;
  status(count+' '+(count===1?'compás copiado':'compases copiados')+'. Elige Melodía Arcade y el compás de destino.');refreshButtons();
 }catch(e){status(e.message);}}
 function pasteWhole(){try{
  if(busy||projected()||draftLayout||active!==ARC)throw Error('Selecciona Melodía Arcade antes de pegar.');
  const data=measureClip,at=cursor>=end-EPS?edges.length-1:barIndex(cursor);if(!data)return;
  if(at+data.count>edges.length-1)throw Error('La selección no cabe en la duración de la obra.');
  if(data.edges.slice(data.start,data.start+data.count).some((b,i)=>Math.abs(data.edges[data.start+i+1]-b-(edges[at+i+1]-edges[at+i]))>EPS))throw Error('Los compases de destino deben tener la misma duración.');
  const offset=edges[at],incoming=pasteClip(data.melody,offset,end,nextId),next=overwrite(notes,incoming,nextId,[offset,edges[at+data.count]]);
  remember();notes=omitUnplayableTails(next);legacy=false;chosen=new Set(incoming.map(n=>n.uid));range=null;rangeAnchor=null;setCursor(offset);refresh();status('Melodía pegada, sin modificar los instrumentos originales. Puedes deshacerlo.');
 }catch(e){status(e.message);}}
 function clearArcadeRange(){
  const [lo,hi]=range,next=overwrite(notes,[],nextId,[lo,hi]);
  if(notes.length===next.length&&notes.every((n,i)=>n.beat===next[i].beat&&n.duration===next[i].duration))return;
  remember();notes=omitUnplayableTails(next);independent=independent.flatMap(c=>c.hi<=lo+EPS||c.lo>=hi-EPS?[c]:[...(c.lo<lo-EPS?[{...c,hi:lo}]:[]),...(c.hi>hi+EPS?[{...c,lo:hi}]:[])]);legacy=false;range=null;rangeAnchor=null;chosen.clear();refresh();status('Compases vaciados en la melodía Arcade; el acompañamiento original se conserva.');
 }
 function deleteWhole(){try{if(active!==ARC||!visible.has(ARC))throw Error('Solo se puede modificar la melodía Arcade.');measureRange();clearArcadeRange();}catch(e){status(e.message);}}

 function copy(){if(nativeEdit)return;if(mode==='range'&&range){copyWhole();return;}try{if(projected())throw Error('Muestra la melodía original para copiar notas.');const selected=noteSelection();if(!selected.length)throw Error('Selecciona notas en el piano roll o compases arriba.');if(selected.some(n=>n.percussion))throw Error('La percusión solo forma parte del acompañamiento. Selecciona notas melódicas.');let c=clipboard(selected,chosen.size?null:range);if(!c)throw Error('No hay notas en el intervalo.');if(!mono(c.rows)){if(chosen.size)throw Error('Hay notas simultáneas. Selecciona una sola línea o copia los compases para tomar su voz superior.');const reduced=V.upper(c.rows);c={...c,rows:reduced.map(n=>segment(c.rows.find(q=>q.uid===n.uid)||n,n.beat,n.beat+n.duration))};status('Compases copiados · voz superior de las notas simultáneas.');}else status(c.rows.length+' notas copiadas. Elige Arcade, sitúa el cursor y pulsa Pegar.');clip=c;measureClip=null;refreshButtons();}catch(e){status(e.message)}}
 function paste(){if(nativeEdit)return;if(measureClip){pasteWhole();return;}try{if(projected()||draftLayout)throw Error('Cierra la vista previa para editar la melodía.');if(active!==ARC)throw Error('Selecciona la pista Melodía Arcade antes de pegar.');const incoming=pasteClip(clip,cursor,end,nextId);const next=overwrite(notes,incoming,nextId,clip.isRange?[cursor,cursor+clip.span]:null);remember();notes=omitUnplayableTails(next);lastInsertedUid=incoming.at(-1)?.uid||lastInsertedUid;if(incoming.some(n=>n.midi>topPitch||n.midi<bottomPitch))scrollCenter=true;legacy=false;chosen=new Set(incoming.map(n=>n.uid));range=null;refresh();status(incoming.length+(incoming.length===1?' nota pegada.':' notas pegadas.')+' Puedes deshacerlo.');}catch(e){status(e.message)}}
 function repeatTarget(){const selected=noteSelection().filter(n=>n.row===ARC);if(chosen.size||range)return selected;const prev=notes.find(n=>n.uid===lastInsertedUid)||notes.filter(n=>n.beat<=cursor+EPS).at(-1);return prev?[prev]:[];}
 function repeat(){if(nativeEdit||sourceOnly||busy||active!==ARC||projected()||draftLayout)return;try{
  const selected=repeatTarget(),interval=chosen.size?null:range;
  const result=repeatSelection(notes,selected,interval,edges,nextId);
  remember();notes=result.rows;lastInsertedUid=result.incoming.at(-1)?.uid||lastInsertedUid;legacy=false;range=interval?[result.at,result.at+result.span]:null;chosen=range?new Set():new Set(result.incoming.map(n=>n.uid));rangeAnchor=null;mode=range?'range':'browse';scrollCenter=true;setCursor(result.at,true);refresh();
  status(result.incoming.length+(result.incoming.length===1?' nota repetida.':' notas repetidas.')+(result.at>result.wanted+EPS?' Se ha utilizado el siguiente espacio libre, sin reemplazar notas.':' Puedes deshacerlo.'));
 }catch(e){status(e.message);}}
 function removeSelected(){if(nativeEdit)return;if(mode==='range'&&range){deleteWhole();return;}if(active!==ARC||projected()||draftLayout)return;const ids=new Set(noteSelection().filter(n=>n.row===ARC).map(n=>n.uid));if(!ids.size)return;remember();notes=notes.filter(n=>!ids.has(n.uid));chosen.clear();range=null;legacy=false;refresh();status(ids.size+' notas borradas. Se restaura su origen al acompañamiento.');}
 function addAt(beat,m,requested=step){if(nativeEdit)return;if(active!==ARC||projected()||draftLayout)return;lastBlankTap=null;const start=clamp(snap(beat),0,Math.max(0,end-EPS)),midi=clamp(m,12,127),next=notes.find(n=>n.beat>=start-EPS),duration=Math.min(requested,end-start,next?next.beat-start:Infinity);if(duration<=EPS||notes.some(n=>overlap(n,start,start+duration))){status('Ya hay una nota aquí. Selecciónala para editarla.');return;}remember();const n={uid:nextId(),row:ARC,beat:start,midi,duration,keyFifths:piece.fifths||0,cuts:[],autoMatch:true};notes=sort([...notes,n]);lastInsertedUid=n.uid;noteMonitor?.sound(n.midi);chosen=new Set([n.uid]);range=null;setCursor(start);refresh();const mapped=association(),link=mapped.links.find(l=>Math.abs(l.beat-n.beat)<EPS&&l.midi===n.midi);if(link){const ids=new Set(link.events.map(e=>e.trackId+'|'+e.eventId));notes=notes.map(o=>o===n?{...o,cuts:mapped.cuts.filter(c=>ids.has(c.trackId+'|'+c.eventId))}:o);status('Barra añadida y vinculada a la partitura original.');}else status('Barra sin origen inequívoco. Copia una nota de la voz deseada en este punto.');}
 function commitEdit(g){const p=g.proposal;if(nativeEdit){if(!p?.changed){drawRoll();return;}remember();notes=p.rows;if(p.changes.some(n=>n.midi>topPitch||n.midi<bottomPitch))scrollCenter=true;refresh();status('Nota MIDI modificada. Guarda para aplicar el cambio al sonido real.');return;}if(!p?.changed){drawRoll();status(p?.limited?'No hay espacio libre para ese cambio: Arcade usa una sola voz.':'Desplaza un poco más o cambia a una cuadrícula más fina.');return;}remember();notes=p.rows;legacy=false;if(p.changes.some(n=>n.midi>topPitch||n.midi<bottomPitch))scrollCenter=true;refresh();status(p.limited?'Nota ajustada al espacio disponible, sin borrar otras notas.':g.resize?'Duración actualizada.':'Nota movida.');}
 function paintDrag(g){if(!g?.proposal)return;const byId=new Map(g.proposal.changes.map(n=>[n.uid,n]));
  for(const b of noteLayer.querySelectorAll('.as-note')){const n=byId.get(b.dataset.uid);if(!n)continue;b.style.left=n.beat*px+'px';b.style.top=rowY(n.midi)+'px';b.style.width=Math.max(nativeEdit?1:3,n.duration*px-1)+'px';if(nativeEdit)b.style.paddingInline=Math.min(5,Math.max(0,(n.duration*px-3)/2))+'px';
   const label=noteName(n.midi);if(b.firstChild?.nodeType===3&&b.firstChild.nodeValue!==label)b.firstChild.nodeValue=label;
  }}
 function updateEdit(g,e){const dx=e.clientX-g.x+roll.scrollLeft-g.left,dy=e.clientY-g.y+roll.scrollTop-g.top;const origin=g.resize==='end'?g.n.beat+g.n.duration:g.n.beat;const delta=Math.round(dx/px/step)*step;g.dx=g.ids.size===1&&delta?snap(origin+dx/px)-origin:delta;g.dy=g.resize?0:-Math.round(dy/rowHeight);if(nativeEdit){const div=piece.midiNative.division,free=grid.value==='0';g.dx=free?Math.round(dx/px*div)/div:g.dx;if(!g.resize){g.axis??=Math.abs(dy)>1.8*Math.abs(dx)?'pitch':Math.abs(dx)>1.8*Math.abs(dy)?'time':'both';if(g.axis==='pitch')g.dx=0;if(g.axis==='time')g.dy=0;}g.proposal=nativeEditProposal(notes,g.ids,g.dx,g.dy,g.resize,end,div);}else g.proposal=editProposal(notes,g.ids,g.dx,g.dy,g.resize,end,step);
 if(g.proposal&&g.dy!==(g.lastPitch??0)){g.lastPitch=g.dy;noteMonitor?.sound(g.n.midi+g.dy,rawMidi?previewTimbre(g.n):g.n.timbre||'piano');}paintDrag(g);}
 function blankTap(e){const p=gridPoint(e),beat=snap(p.x/px),midi=topPitch-Math.floor(p.y/rowHeight),now=performance.now();pause();
  const double=active===ARC&&mode==='browse'&&lastBlankTap&&now-lastBlankTap.time<=360&&Math.hypot(e.clientX-lastBlankTap.x,e.clientY-lastBlankTap.y)<=22&&lastBlankTap.midi===midi&&Math.abs(lastBlankTap.beat-beat)<EPS;
  if(!projected()&&!draftLayout&&(mode==='add'||double)){addAt(p.x/px,midi);return;}
  const before=lostSelectionBefore();lastBlankTap=active===ARC&&mode==='browse'?{time:now,x:e.clientX,y:e.clientY,beat,midi}:null;range=rangeAnchor=null;chosen.clear();setCursor(beat);noteSelectionLoss(before);refreshButtons();drawTimeline();drawRoll();}
 function refreshButtons(){for(const b of [proposeBtn,applyBtn,discardBtn])if(dlg.clientWidth<=620){if(b.parentNode!==moreMenu)moreMenu.insertBefore(b,menuClose);}else if(b.parentNode!==tools)tools.append(b);trackLabel.textContent=(!visible.size?'Sin pistas':(active===ARC?'Arcade':srcById.get(active)?.name||'Pista')+(visible.size>1?' + '+(visible.size-1):''));const all=visible.size===trackRows().length;selectTrackAll.disabled=sourceOnly||busy||!trackRows().some(r=>r.id===active&&r.notes.length);allBtn.textContent=all?'Pistas ✓':'Pistas';allBtn.setAttribute('aria-pressed',String(all));allBtn.setAttribute('aria-label',all?'Deseleccionar todas las pistas':'Seleccionar todas las pistas');allBtn.title=allBtn.getAttribute('aria-label');mixBtn.textContent=mix?'Oír todas':'Oír selección';mixBtn.setAttribute('aria-pressed',String(mix));selectBtn.setAttribute('aria-pressed',String(mode==='select'));addBtn.setAttribute('aria-pressed',String(mode==='add'));rangeBtn.setAttribute('aria-pressed',String(mode==='range'));clearRange.hidden=!range;rollBtn.setAttribute('aria-pressed',String(view==='roll'));scoreBtn.setAttribute('aria-pressed',String(view==='score'));const inPreview=projected();copyBtn.hidden=pasteBtn.hidden=deleteBtn.hidden=inPreview;const selectionRows=noteSelection().filter(n=>nativeEdit?n.row===active&&!n.percussion:n.row===ARC),plan=displayedLayout(),mapKeys=new Map((plan?.rows||[]).map(n=>[layoutKey(n.beat,n.midi),n.key]));octaveDown.hidden=octaveUp.hidden=mode==='range'&&!!range||view!=='roll'||!nativeEdit&&active!==ARC||(!inPreview&&!selectionRows.length);for(const [btn,delta] of [[octaveDown,-12],[octaveUp,12]]){const label=(delta<0?'Bajar':'Subir')+' selección una octava'+(inPreview?' compacta':'');btn.setAttribute('aria-label',label);btn.title=label+(nativeEdit?' (altura real del MIDI)':' (solo teclado, no sonido)') ;btn.disabled=!selectionRows.length||(!inPreview&&!!draftLayout)||selectionRows.some(n=>{const key=inPreview?mapKeys.get(layoutKey(n.beat,n.midi)):n.midi;return !Number.isInteger(key)||key+delta<(inPreview?plan.lo:nativeEdit?0:12)||key+delta>(inPreview?plan.hi:127);});}repeatBtn.textContent=chosen.size||range?'Repetir selección':'Repetir última nota';repeatBtn.disabled=sourceOnly||busy||active!==ARC||projected()||!!draftLayout||!repeatTarget().length;octaveQuick.hidden=sourceOnly||!selectionRows.length||octaveDown.hidden;quickRepeat.disabled=repeatBtn.disabled;rollControls.dataset.octaveSelection=String(!octaveQuick.hidden);saveAsBtn.disabled=sourceOnly||busy||!notes.length||!!draftLayout;exportBtn.disabled=saveAsBtn.disabled;copyBtn.disabled=busy||!(mode==='range'&&range&&visible.size)&&!noteSelection().length;pasteBtn.disabled=busy||projected()||!!draftLayout||active!==ARC||(!measureClip&&!clip);addBtn.disabled=active!==ARC||projected()||!!draftLayout;deleteBtn.disabled=busy||projected()||!!draftLayout||active!==ARC||(!(mode==='range'&&range&&visible.has(ARC))&&!noteSelection().some(n=>n.row===ARC));undoBtn.disabled=!canUndoSelection()&&!undo.length;redoBtn.disabled=!canUndoSelection(true)&&!redo.length;saveBtn.disabled=busy||!notes.length||!!draftLayout||(nativeEdit&&!dirty);refreshCompact();const running=playing||playPending,label=running?'Pausar':'Reproducir';if(playBtn.getAttribute('aria-label')!==label){playBtn.setAttribute('aria-label',label);playBtn.title=label;icon(playBtn,running?['M9 5v14','M15 5v14']:['m8 5 12 7-12 7V5z']);}playBtn.classList.toggle('as-running',running);playBtn.disabled=busy||(!mix&&!visible.size&&!running);position.textContent=positionText();dlg.dataset.mode=mode;}
 function drawCursors(){if(view==='score'&&scoreStrip)showScoreBar();rollCursor.style.left=cursor*px+'px';for(const line of board.querySelectorAll('.as-track-cursor'))line.style.left=cursor*overviewPx+'px';position.textContent=positionText();syncQuickNav();}
 function overviewBounds(){const avail=Math.max(24,timeline.clientWidth-trackGutter()),lengths=edges.slice(1).map((b,i)=>b-edges[i]).filter(x=>x>EPS).sort((a,b)=>a-b),mid=lengths[Math.floor(lengths.length/2)]||4,regular=lengths.filter(x=>x>=mid*.5-EPS),shortest=regular[0]||mid;const fit=avail/Math.max(1,end),base=Math.max(fit,44/shortest);return {min:Math.max(.4,fit),max:Math.max(144,base),base};}
 function overviewScale(){const b=overviewBounds();return clamp(overviewUserZoom??b.base,b.min,b.max);}
 function overviewLabels(){const out=new Set();let last=-Infinity;for(let i=0;i<edges.length-1;i++){const center=(edges[i]+edges[i+1])*.5*overviewPx;if(center-last>=38){out.add(i);last=center;}}return out;}
 function overviewPoint(x){return clamp(x-timeline.getBoundingClientRect().left-trackGutter(),0,Math.max(0,timeline.clientWidth-trackGutter()));}
 function resizeOverview(next,beat,point,reset=false){const b=overviewBounds();overviewUserZoom=reset?null:clamp(next,b.min,b.max);overviewPx=overviewScale();overviewWidth=end*overviewPx;board.style.width=(overviewWidth+trackGutter())+'px';for(const lane of board.querySelectorAll('.as-lane'))lane.style.width=overviewWidth+'px';timeline.scrollLeft=Math.max(0,beat*overviewPx-point);timeline.dataset.zoom=String(overviewPx);requestRender();}
 function zoomTracks(factor){const point=Math.max(0,(timeline.clientWidth-trackGutter())/2);resizeOverview(overviewPx*factor,(timeline.scrollLeft+point)/overviewPx,point);}
 function resetOverview(){const point=Math.max(0,(timeline.clientWidth-trackGutter())/2);resizeOverview(overviewBounds().base,(timeline.scrollLeft+point)/overviewPx,point,true);}
 function visibleX(scroller){const scale=scroller===timeline?overviewPx:px;return [Math.max(0,scroller.scrollLeft/scale-2),Math.min(end,(scroller.scrollLeft+scroller.clientWidth-gutter(scroller))/scale+2)];}
 function makeRuler(track=false){const row=el('div',track?'as-track-row as-ruler':'as-unused');const l=el('div','as-side as-side-ruler');l.append(allBtn);row.append(l);const lane=el('div','as-lane as-ruler-lane');lane.style.width=overviewWidth+'px';row.append(lane);return row;}
 function drawTimeline(){const [lo,hi]=visibleX(timeline),rows=trackRows(),labels=overviewLabels();for(const lane of board.querySelectorAll('.as-lane')){lane.replaceChildren();const id=lane.dataset.row,selector=el('div','as-track-cursor');lane.append(selector);
   for(let i=barIndex(lo);i<edges.length-1&&edges[i]<hi+EPS;i++){const a=edges[i],z=edges[i+1],b=el('button','as-measure'+(range&&(!id||visible.has(id))&&overlap({beat:a,duration:z-a},...range)?' as-selected':''),null);if(!id&&labels.has(i)){const tick=el('span','as-measure-number',barLabel(i));tick.setAttribute('aria-hidden','true');b.append(tick);}b.type='button';b.style.left=a*overviewPx+'px';b.style.width=(z-a)*overviewPx+'px';b.setAttribute('aria-label',(id?rows.find(r=>r.id===id)?.name+', ':'')+'Compás '+barLabel(i));b.setAttribute('aria-pressed',String(!!(range&&(!id||visible.has(id))&&overlap({beat:a,duration:z-a},...range))));b.onclick=()=>chooseMeasure(i,id||null);lane.prepend(b);}
   if(id){const r=rows.find(x=>x.id===id),block=el('div','as-track-clip'),ns=r?.notes||[],pMin=ns.reduce((m,n)=>Math.min(m,n.midi),127),pMax=ns.reduce((m,n)=>Math.max(m,n.midi),0);block.style.setProperty('--track-color',palette.get(id));if(visible.has(id))block.classList.add('as-visible');if(active===id)block.classList.add('as-active');lane.prepend(block);for(const n of ns){if(!overlap(n,lo,hi))continue;const dot=el('span','as-mini-note');dot.style.cssText='left:'+n.beat*overviewPx+'px;width:'+Math.max(1,n.duration*overviewPx-.65)+'px;top:'+(pMax===pMin?50:9+(pMax-n.midi)/Math.max(1,pMax-pMin)*75)+'%;background:'+palette.get(id);block.append(dot);}}
  }paintArcadeRange(board.querySelector('.as-ruler-lane'),overviewPx,0);drawCursors();}
 const audition=new Map();
 function mixOf(id){
  if(!audition.has(id))audition.set(id,{volume:100,mute:false,solo:false});
  return audition.get(id);
 }
 function canHear(id){
  const t=mixOf(id);return !t.mute&&(t.solo||![...audition.values()].some(v=>v.solo&&!v.mute));
 }
 function adjustMix(fn){
  const resume=playing||playPending;if(resume)pause();
  fn();mix=true;refreshButtons();buildTimeline();if(resume)play();
 }
 function trackOptions(r){
  const t=mixOf(r.id),panel=el('dialog','pse-local-panel'),level=el('label','','Volumen · '+t.volume+' %'),volume=el('input'),solo=el('input'),line=el('label');
  panel.setAttribute('aria-label','Ajustes de '+r.name);
  volume.type='range';volume.value=t.volume;volume.setAttribute('aria-label','Volumen');
  volume.oninput=()=>level.textContent='Volumen · '+volume.value+' %';
  solo.type='checkbox';solo.checked=t.solo;line.append(solo,'Escuchar en solitario');
  panel.append(el('h3','',r.name),...(rawMidi&&Number.isInteger(r.t?.midiChannel)&&originalRows.filter(x=>x.t?.midiChannel===r.t.midiChannel).length>1?[el('small','','Las pistas que comparten canal MIDI tienen un volumen común.')]:[]),level,volume,line,button('Aplicar',()=>{
   panel.close();adjustMix(()=>{t.volume=+volume.value;if(rawMidi&&Number.isInteger(r.t?.midiChannel)){for(const peer of originalRows)if(peer.t?.midiChannel===r.t.midiChannel)mixOf(peer.id).volume=t.volume;}t.solo=solo.checked;if(t.solo)t.mute=false;});
  }),button(visible.has(r.id)?'Ocultar en el editor':'Mostrar en el editor',()=>{panel.close();selectTrack(r.id,true);}),button('Cerrar',()=>panel.close()));
  dlg.append(panel);panel.onclose=()=>panel.remove();panel.showModal();
 }
 function buildTimeline(){const before=timeline.scrollLeft/Math.max(.01,overviewPx),top=timeline.scrollTop;board.replaceChildren();overviewPx=overviewScale();overviewWidth=end*overviewPx;timeline.dataset.zoom=String(overviewPx);board.style.width=(overviewWidth+trackGutter())+'px';board.append(makeRuler(true));for(const r of trackRows()){const row=el('div','as-track-row'),label=el('div','as-side as-track-label'),t=mixOf(r.id),on=canHear(r.id);
 const vis=button('',()=>adjustMix(()=>{
  if(on){t.mute=true;t.solo=false;}else{t.mute=false;if(!canHear(r.id))for(const other of audition.values())other.solo=false;}
 }),'as-audible',(on?'Silenciar ':'Activar ')+r.name);
 vis.style.setProperty('--track-color',palette.get(r.id));vis.setAttribute('aria-pressed',String(on));
 const prefs=button('⋯',()=>trackOptions(r),'as-prefs','Ajustes de '+r.name);
 const staff=String(r.t?.xmlStaff||'');const shown=r.id===ARC?'Arcade':/piano/i.test(r.name)&&staff==='1'?'Derecha':/piano/i.test(r.name)&&staff==='2'?'Izquierda':r.name;const pick=button(shown,e=>selectTrack(r.id,e.shiftKey),'as-track-pick',r.name);pick.style.setProperty('--track-color',palette.get(r.id));pick.setAttribute('aria-pressed',String(active===r.id));label.append(vis,pick,prefs);const lane=el('div','as-lane');lane.dataset.row=r.id;lane.style.width=overviewWidth+'px';row.append(label,lane);board.append(row);}timeline.scrollLeft=Math.max(0,before*overviewPx);timeline.scrollTop=top;drawTimeline();}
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
  for(let i=firstRow;i<=lastRow;i++){if(topPitch-i===60||[1,3,6,8,10].includes((topPitch-i)%12)){const stripe=el('span','as-roll-pitch-stripe'+(topPitch-i===60?' as-middle-c-row':''));stripe.style.top=(i*rowHeight)+'px';stripe.style.height=rowHeight+'px';stripe.dataset.pitchRow=String(topPitch-i);gridLines.prepend(stripe);}const line=el('span','as-roll-pitch-line');line.style.top=(i*rowHeight)+'px';line.dataset.row=String(i);gridLines.append(line);}
  noteLayer.replaceChildren();for(const n of visualNotes()){const y=rowY(n.midi);if(!overlap(n,lo,hi)||y<top||y>bottom)continue;const b=el('button','as-note'+(chosen.has(n.uid)?' as-picked':'')+(n.row===ARC||nativeEdit&&n.row===active?' as-arc':' as-source'),noteName(n.midi));b.type='button';b.dataset.uid=n.uid;if(n.row!==ARC&&n.sourceVoice){b.dataset.sourceVoice=n.sourceVoice;b.dataset.sourceTrack=n.sourceRow;}if(n.row===ARC&&layout){b.classList.toggle('as-compact-outside',!projected()&&(n.midi<layout.lo||n.midi>layout.hi));b.classList.toggle('as-compact-shifted',projected()&&n.originalMidi!==n.midi);}b.style.cssText='left:'+n.beat*px+'px;top:'+y+'px;width:'+Math.max(3,n.duration*px-1)+'px;height:'+(rowHeight-3)+'px;--note-color:'+palette.get(n.row);if(nativeEdit){const w=Math.max(1,n.duration*px-1);b.style.width=w+'px';b.style.paddingInline=Math.min(5,Math.max(0,(w-2)/2))+'px';b.style.boxSizing='border-box';}b.setAttribute('aria-label',noteName(n.midi)+' · '+(n.row===ARC?'Arcade':srcById.get(n.row)?.name)+' · pulso '+fmt(n.beat));b.setAttribute('aria-pressed',String(chosen.has(n.uid)));b.title=b.getAttribute('aria-label')+(n.row!==ARC&&srcById.get(n.row)?.sources?.length>1?' · voz '+n.sourceVoice:'')+(projected()&&n.row===ARC?' · Suena '+noteName(n.originalMidi):'');if((n.row===ARC||nativeEdit&&n.row===active&&!n.percussion&&n.midiEventId)&&!projected()&&!draftLayout){const start=el('span','as-resize-start'),handle=el('span','as-resize');for(const h of [start,handle])h.setAttribute('aria-hidden','true');b.append(start,handle);}b.onpointerdown=e=>noteDown(e,n,b);b.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();selectNote(n,e.shiftKey);}};noteLayer.append(b);}
   rangeLayer.hidden=!range;if(range){rangeLayer.style.left=range[0]*px+'px';rangeLayer.style.width=(range[1]-range[0])*px+'px';}paintArcadeRange(rollNumbers,px,rulerOrigin);paintDrag(gesture);drawCursors();}
 function buildRoll(){if(scrollCenter||topPitch===127&&bottomPitch===12)updatePitch();const height=(topPitch-bottomPitch+1)*rowHeight;keys.replaceChildren();for(let m=topPitch;m>=bottomPitch;m--){const key=el('div','as-key'+([1,3,6,8,10].includes(m%12)?' black':''),noteName(m));key.style.height=rowHeight+'px';key.style.top=rowY(m)+'px';key.dataset.keyPitch=String(m);if(m===60){key.classList.add('as-middle-c');key.setAttribute('aria-label','Do central · '+noteName(m));}const layout=active===ARC?displayedLayout():null;if(layout&&m>=layout.lo&&m<=layout.hi)key.classList.add('as-compact-key');keys.append(key);}// Keep equal scroll extent to the track overview despite the slim piano keys.
 rollContent.style.cssText='width:'+(layoutWidth+gutter())+'px;height:'+height+'px';gridCanvas.style.cssText='width:'+layoutWidth+'px;height:'+height+'px;--as-row:'+rowHeight+'px;--as-beat:'+px+'px;--as-step:'+Math.max(2,px*step)+'px';if(scrollCenter){const first=visualNotes().find(n=>n.beat>=cursor-EPS)||visualNotes()[0];roll.scrollTop=Math.max(0,rowY(first?.midi||64)-roll.clientHeight*.46);scrollCenter=false;}drawRoll();}
 function syncQuickNav(){quickSlider.max=String(end);quickSlider.step='.01';quickSlider.value=String(cursor);quickSlider.disabled=end<=0;quickSlider.setAttribute('aria-valuetext','Compás '+barLabel(barIndex(cursor))+' de '+barLabel(edges.length-2));}
 function seekQuick(beat){if(playing||playPending)pause();setCursor(clamp(beat,0,end),true);if(view==='roll'){roll.scrollLeft=Math.max(0,cursor*px-(roll.clientWidth-gutter())*.18);requestRender();}syncQuickNav();}
 quickSlider.addEventListener('input',()=>seekQuick(Number(quickSlider.value)));
 quickSlider.addEventListener('keydown',e=>{if(!['Home','End','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','PageUp','PageDown'].includes(e.key))return;e.preventDefault();const i=barIndex(cursor),delta=e.key.startsWith('Page')?8:1;seekQuick(e.key==='Home'?0:e.key==='End'?end:edges[clamp(i+(['ArrowRight','ArrowUp','PageUp'].includes(e.key)?delta:-delta),0,edges.length-2)]);});
 function refresh(){if(closed)return;refreshCompact();checkpointRecovery();if(splitRatio!==null)applySplit(splitRatio,false);else if(dlg.open)applySplit(null,false);layoutWidth=Math.max(1,end*px);refreshButtons();buildTimeline();buildRoll();if(view==='score')renderScore();drawCursors();syncQuickNav();}
 function requestRender(){if(frameReq)return;frameReq=requestAnimationFrame(()=>{frameReq=0;drawTimeline();drawRoll();syncQuickNav();});}
 function sync(){requestRender();}
 const overviewTouches=new Map();let overviewDrag=null,overviewPinch=null,overviewGesture=false,overviewClickUntil=0,overviewFrame=0,overviewPending=null;
 function overviewGeometry(){const [a,b]=overviewTouches.values();return a&&b?{x:(a.x+b.x)/2,d:Math.max(12,Math.hypot(a.x-b.x,a.y-b.y))}:null;}
 function flushOverview(){if(overviewFrame)cancelAnimationFrame(overviewFrame);overviewFrame=0;if(!overviewPending)return;const q=overviewPending;overviewPending=null;resizeOverview(q.scale,q.beat,q.point);}
 timeline.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch'||!e.target.closest?.('.as-lane'))return;overviewTouches.set(e.pointerId,{x:e.clientX,y:e.clientY});if(overviewTouches.size===1){overviewGesture=false;overviewDrag={x:e.clientX,y:e.clientY,left:timeline.scrollLeft,top:timeline.scrollTop};}else if(overviewTouches.size===2){pause();const g=overviewGeometry(),point=overviewPoint(g.x);overviewPinch={distance:g.d,scale:overviewPx,beat:(timeline.scrollLeft+point)/overviewPx};overviewGesture=true;e.preventDefault();e.stopImmediatePropagation();for(const id of overviewTouches.keys())try{timeline.setPointerCapture(id);}catch{}}},true);
 timeline.addEventListener('pointermove',e=>{if(!overviewTouches.has(e.pointerId))return;overviewTouches.set(e.pointerId,{x:e.clientX,y:e.clientY});if(overviewPinch&&overviewTouches.size>=2){const g=overviewGeometry();if(g){overviewPending={scale:overviewPinch.scale*g.d/overviewPinch.distance,beat:overviewPinch.beat,point:overviewPoint(g.x)};if(!overviewFrame)overviewFrame=requestAnimationFrame(flushOverview);}e.preventDefault();e.stopImmediatePropagation();return;}if(!overviewDrag)return;const dx=e.clientX-overviewDrag.x,dy=e.clientY-overviewDrag.y;if(overviewGesture||Math.hypot(dx,dy)>6){overviewGesture=true;try{timeline.setPointerCapture(e.pointerId);}catch{}timeline.scrollLeft=overviewDrag.left-dx;timeline.scrollTop=overviewDrag.top-dy;e.preventDefault();e.stopImmediatePropagation();}},true);
 function overviewEnd(e){if(!overviewTouches.has(e.pointerId))return;overviewTouches.delete(e.pointerId);if(overviewPinch&&overviewTouches.size<2){flushOverview();overviewPinch=null;const remaining=[...overviewTouches.values()][0];overviewDrag=remaining?{...remaining,left:timeline.scrollLeft,top:timeline.scrollTop}:null;}if(overviewGesture){overviewClickUntil=performance.now()+300;e.preventDefault();e.stopImmediatePropagation();}if(!overviewTouches.size){overviewGesture=false;overviewDrag=null;}}
 for(const type of ['pointerup','pointercancel'])timeline.addEventListener(type,overviewEnd,true);timeline.addEventListener('lostpointercapture',e=>{if(e.target===timeline)overviewEnd(e);},true);
 timeline.addEventListener('click',e=>{if(performance.now()<overviewClickUntil){e.preventDefault();e.stopImmediatePropagation();}},true);
 const overviewNativePinch=editorNativePinch(timeline,e=>{if(overviewTouches.size||busy)return null;const p=overviewPoint(Number.isFinite(e.clientX)?e.clientX:timeline.getBoundingClientRect().left+timeline.clientWidth/2);return {scale:overviewPx,point:p,beat:(timeline.scrollLeft+p)/overviewPx};},(pinch,e)=>{if(!overviewTouches.size&&!busy)resizeOverview(pinch.scale*e.scale,pinch.beat,pinch.point);});
 timeline.addEventListener('wheel',e=>{if(!(e.ctrlKey||e.metaKey)){overviewNativePinch.cancel();if(!overviewTouches.size&&!busy)editorWheelPan(timeline,e);return;}e.preventDefault();if(overviewNativePinch.active||overviewTouches.size||busy)return;const p=overviewPoint(e.clientX);resizeOverview(overviewPx*Math.exp(-e.deltaY*.008),(timeline.scrollLeft+p)/overviewPx,p);},{passive:false});
 timeline.addEventListener('scroll',()=>sync(timeline,roll),{passive:true});roll.addEventListener('scroll',()=>sync(roll,timeline),{passive:true});
 function selectNote(n,multiple=false){pause();const before=mode!=='select'&&!multiple&&(!chosen.has(n.uid)||range)?lostSelectionBefore():null;range=null;rangeAnchor=null;if(mode==='select'||multiple){selectionLoss=null;if(chosen.has(n.uid))chosen.delete(n.uid);else chosen.add(n.uid);}else if(!chosen.has(n.uid)||chosen.size<=1)chosen=new Set([n.uid]);setCursor(n.beat);noteSelectionLoss(before);refreshButtons();drawTimeline();drawRoll();}
 function noteDown(e,n,b){if(e.button!==0||busy||pinchUsed)return;if(e.pointerType==='mouse')roll.focus({preventScroll:true});lastBlankTap=null;e.preventDefault();e.stopPropagation();pause();noteMonitor?.sound(n.midi,rawMidi?previewTimbre(n):n.timbre||'piano');const selected=chosen.has(n.uid),readOnly=nativeEdit?(n.row!==active||n.percussion||!n.midiEventId):(n.row!==ARC||active!==ARC||projected()||!!draftLayout);const resize=e.target.classList.contains('as-resize')?'end':e.target.classList.contains('as-resize-start')?'start':null;
 if(e.pointerType==='mouse'&&!resize&&!readOnly&&!(mode==='select'&&!selected))roll.classList.add('as-note-grabbing');
 const ids=resize?new Set([n.uid]):selected?new Set(notes.filter(x=>chosen.has(x.uid)&&(!nativeEdit||x.row===active)).map(x=>x.uid)):new Set([n.uid]);gesture={id:e.pointerId,x:e.clientX,y:e.clientY,n,ids,resize,readOnly,selecting:mode==='select'&&!resize&&(!selected||readOnly),p:gridPoint(e),drag:false,dx:0,dy:0,left:roll.scrollLeft,top:roll.scrollTop,b};roll.setPointerCapture?.(e.pointerId);}
 function draftDraw(g,p){
  const at=snap(g.p.x/px),to=snap(p.x/px),midi=topPitch-Math.floor(g.p.y/rowHeight);
  if(at>=end-EPS||notes.some(n=>n.beat<=at+EPS&&n.beat+n.duration>at+EPS))return null;
  let start=Math.min(at,to),stop=Math.max(at,to);if(stop-start<EPS)stop=at+step;
  // Limit the preview to the free interval that contains the initiating
  // point; a mouse drag cannot overwrite/shorten any existing melody note.
  const previous=notes.filter(n=>n.beat+n.duration<=at+EPS).at(-1),next=notes.find(n=>n.beat>=at-EPS);
  if(previous&&start<previous.beat+previous.duration-EPS){const edge=previous.beat+previous.duration;start=snap(edge);if(start<edge-EPS)start=snap(edge+step);start=Math.min(at,start);}
  if(next)stop=Math.min(stop,next.beat);stop=Math.min(stop,end);
  if(stop-start<=EPS||notes.some(n=>overlap(n,start,stop)))return null;
  return {start,midi,duration:stop-start};
 }
 function showDraftDraw(g,p){const q=draftDraw(g,p);drawGhost.hidden=!q;if(!q)return;Object.assign(drawGhost.style,{left:q.start*px+'px',top:rowY(q.midi)+'px',width:Math.max(3,q.duration*px-1)+'px',height:(rowHeight-3)+'px'});}
 function gridPoint(e){const r=gridCanvas.getBoundingClientRect();return {x:clamp(e.clientX-r.left,0,layoutWidth),y:clamp(e.clientY-r.top,0,gridCanvas.clientHeight-1)};}
 gridCanvas.addEventListener('pointerdown',e=>{if(e.target.closest('.as-note')||e.button!==0||pinchUsed)return;if(e.pointerType==='mouse')roll.focus({preventScroll:true});const p=gridPoint(e);e.preventDefault();roll.setPointerCapture?.(e.pointerId);if(mode==='select'){gesture={id:e.pointerId,box:true,p,to:p};box.hidden=false;box.style.cssText='left:'+p.x+'px;top:'+p.y+'px;width:1px;height:1px';}else{const draw=e.pointerType==='mouse'&&mode==='add'&&active===ARC&&!busy&&!projected()&&!draftLayout;if(draw){pause();lastBlankTap=null;}gesture={id:e.pointerId,blank:true,draw,p,x:e.clientX,y:e.clientY,left:roll.scrollLeft,top:roll.scrollTop};}});
 dlg.addEventListener('pointermove',e=>{if(!gesture||gesture.id!==e.pointerId)return;const g=gesture;if(g.box){const p=g.to=gridPoint(e);box.style.cssText='left:'+Math.min(p.x,g.p.x)+'px;top:'+Math.min(p.y,g.p.y)+'px;width:'+Math.abs(p.x-g.p.x)+'px;height:'+Math.abs(p.y-g.p.y)+'px';return;}const dx=e.clientX-g.x,dy=e.clientY-g.y;if(Math.abs(dx)+Math.abs(dy)>5)g.drag=true;if(!g.drag)return;if(g.draw){showDraftDraw(g,gridPoint(e));return;}if(g.selecting){g.box=true;g.to=gridPoint(e);box.hidden=false;box.style.cssText='left:'+Math.min(g.to.x,g.p.x)+'px;top:'+Math.min(g.to.y,g.p.y)+'px;width:'+Math.abs(g.to.x-g.p.x)+'px;height:'+Math.abs(g.to.y-g.p.y)+'px';return;}if(g.blank||g.readOnly){roll.scrollLeft=g.left-dx;roll.scrollTop=g.top-dy;requestRender();return;}updateEdit(g,e);});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])dlg.addEventListener(type,()=>roll.classList.remove('as-note-grabbing'),true);
 dlg.addEventListener('pointerup',e=>{if(!gesture||gesture.id!==e.pointerId)return;const g=gesture;gesture=null;if(g.box){
   if(Math.hypot(g.to.x-g.p.x,g.to.y-g.p.y)<5){
    const before=lostSelectionBefore();chosen.clear();range=rangeAnchor=null;noteSelectionLoss(before);box.hidden=true;refreshButtons();drawTimeline();drawRoll();return;
   }
   selectionLoss=null;const q=g.to,a=Math.min(q.x,g.p.x)/px,z=Math.max(q.x,g.p.x)/px,y=Math.min(q.y,g.p.y),b=Math.max(q.y,g.p.y);for(const n of visualNotes())if((!nativeEdit||n.row===active)&&overlap(n,a,z)&&rowY(n.midi)<b&&rowY(n.midi)+rowHeight>y)chosen.add(n.uid);range=null;box.hidden=true;refreshButtons();drawRoll();return;}if(g.blank){drawGhost.hidden=true;if(g.draw&&g.drag){const q=draftDraw(g,gridPoint(e));if(q)addAt(q.start,q.midi,q.duration);else status('No hay espacio libre para esa barra.');return;}if(Math.abs(e.clientX-g.x)+Math.abs(e.clientY-g.y)<9&&!g.drag)blankTap(e);else lastBlankTap=null;return;}if(!g.drag&&Math.abs(e.clientX-g.x)+Math.abs(e.clientY-g.y)<=5){selectNote(g.n,e.shiftKey);return;}if(g.readOnly||g.selecting)return;chosen=g.ids;range=null;updateEdit(g,e);commitEdit(g);refreshButtons();});
 dlg.addEventListener('pointercancel',e=>{if(gesture?.id!==e.pointerId)return;gesture=null;box.hidden=true;drawGhost.hidden=true;drawRoll();});
 roll.addEventListener('lostpointercapture',e=>{if(e.target===roll&&gesture?.id===e.pointerId){gesture=null;box.hidden=true;drawGhost.hidden=true;drawRoll();}});
 async function setView(v){if(rawMidi&&v==='score')return;lastBlankTap=null;view=v;roll.hidden=v!=='roll';tools.hidden=false;dlg.dataset.view=v;more.open=false;scorePane.hidden=v!=='score';applySplit();refreshButtons();if(v==='score')await renderScore();else{scoreTicket++;scoreLayout=null;scoreStrip=null;roll.scrollLeft=Math.max(0,cursor*px-(roll.clientWidth-gutter())*.18);buildRoll();}}
 function makeModel(){if(!model)model=V.createDraft(sourceXml,piece,notes);const part=V.generatedPart(model.doc,piece,notes,model.id);V.replaceVoice(model,part);return model;}
 function showScoreBar(force=false){if(!scoreStrip)return;const i=barIndex(cursor),changed=i!==scoreAt;scoreAt=i;scoreStrip.update(i,null,cursor,scorePane,force||changed||playing);}
 async function renderScore(){const ticket=++scoreTicket;scoreLayout=null;scoreStrip=null;scoreAt=-1;scorePane.replaceChildren(el('p','as-empty','Preparando partitura…'));try{if(!root.PulsoEngrave?.draftContinuous)throw Error('Visualización no disponible.');let x;if(active===ARC)x=V.project(makeModel());else{const r=srcById.get(active);if(!r?.t.xmlPart)throw Error('Selecciona una pista con notación.');x=V.project({doc:V.parseDoc(sourceXml),id:r.t.xmlPart});}const result=await root.PulsoEngrave.draftLayout(x,true);if(ticket!==scoreTicket||view!=='score'||closed)return;scoreLayout=result;scoreStrip=root.PulsoEngrave.draftContinuous(result);scorePane.replaceChildren(scoreStrip.svg);showScoreBar(true);}catch(e){if(ticket===scoreTicket)scorePane.replaceChildren(el('p','as-empty',e.message+' Puedes seguir editando en Barras.'));}}
 const noteMonitor=root.PracticaEditorPreview?.();
 let speed=1,loop=false,playing=false,playPending=false,mix=true,ctx=null,master=null,audioTimer=null,raf=0,queue=[],q=0,origin=0,epoch=0,scheduled=[];
 let nativeAsset=null,nativeTransport=null,nativePending=false,nativeAssetNotes=null,nativeAssetSettings='',nativeGuide=false;
 let baseClock=root.PulsoTimeline?.timeline(piece)||{secAt:b=>b*60/(piece.bpm||120),beatAt:s=>s*(piece.bpm||120)/60},clock={secAt:b=>baseClock.secAt(b)/speed,beatAt:s=>baseClock.beatAt(s*speed)};
 // Overwriting a sustained guide may leave a visual tail without any
 // original attack (e.g. replacing the first half of a whole note).
 // It is not a new gesture; keep the untouched original score in backing.
 function omitUnplayableTails(rows){const fragments=rows.filter(n=>n.continuationFragment);if(!fragments.length)return rows;const bad=new Set(associateLinks(rows,[...rawById.values()]).unresolved.filter(n=>n.continuationFragment).map(n=>n.uid));return rows.filter(n=>!bad.has(n.uid));}
 let associationNotes=null,associationRows=null,associationCache=null;
 function association(){if(associationNotes!==notes||associationRows!==rawById){associationNotes=notes;associationRows=rawById;associationCache=associateLinks(notes,[...rawById.values()]);}return associationCache;}
 function effectiveCuts(){return legacy?[]:association().cuts;}
 function linkedRows(){if(legacy)return notes.map(n=>({...n,row:ARC,timbre:'piano'}));const ids=new Set(association().cuts.map(c=>c.trackId+'|'+c.eventId));return [...rawById.values()].flatMap(r=>r.notes.filter(n=>ids.has(n.cuts[0].trackId+'|'+n.cuts[0].eventId)).map(n=>({...n,row:ARC,timbre:rawMidi?'piano':root.PracticaEnsemble?.noteTimbre(n,r.t)||r.t.soundInstrument||'piano'})));}
 function previewRows(){
  return audibleRows().filter(n=>canHear(n.row)&&mixOf(n.row).volume>0);
 }
 function previewTimbre(n){const tr=(rawById.get(n.sourceRow)||srcById.get(n.row))?.t;return n.row===ARC?'piano':root.PracticaEnsemble?.noteTimbre(n,tr||{})||tr?.soundInstrument||n.timbre||'piano';}
 function audibleRows(){
  const timbre=previewTimbre;
  if(sourceOnly||nativeEdit)return trackRows().filter(r=>mix||visible.has(r.id)).flatMap(r=>r.notes.map(n=>({...n,timbre:timbre(n)})));
  if(!mix&&!visible.has(ARC))return visibleNotes().map(n=>({...n,timbre:timbre(n)}));
  const byEvent=new Map();for(const c of (canHear(ARC)?effectiveCuts():[])){const key=c.trackId+'|'+c.eventId,rows=byEvent.get(key)||[];rows.push(c);byEvent.set(key,rows);}
  return [...(canHear(ARC)?linkedRows():[]),...originalRows.filter(r=>mix||visible.has(r.id)).flatMap(r=>r.notes.flatMap(n=>V.cutNote(n,byEvent.get((n.cuts[0]?.trackId||r.id)+'|'+n.cuts[0]?.eventId)||[]).map(n=>({...n,timbre:timbre(n)}))))];
 }
 function silence(){epoch++;clearInterval(audioTimer);cancelAnimationFrame(raf);audioTimer=null;raf=0;if(rawMidi){nativeTransport?.stop();nativeTransport=null;if(nativePending&&ctx)root.PracticaMSBasic?.cancelOfflineMidi(ctx);nativePending=false;}for(const a of scheduled){try{a.o.stop();}catch{}try{a.o.disconnect();a.v?.disconnect();}catch{}}scheduled=[];playing=false;playPending=false;refreshButtons();}
 function performanceNow(){return clamp((routeAudition||clock).beatAt((globalThis.PracticaTiming?.outputTime(ctx,null,performance.now(),performance.timeOrigin)??ctx.currentTime)-origin),0,routeAudition?.end??end);}
 function nowBeat(){if(!playing||!ctx)return cursor;const b=performanceNow();return routeAudition?routeAudition.written(b):b;}
 function followAudition(b,follow=false){auditionFollowing=true;try{setCursor(b,follow);}finally{auditionFollowing=false;}}
 function pause(){const was=playing||playPending;if(playing){const at=performanceNow();followAudition(nowBeat(),false);auditionResume=routeAudition?{at,written:cursor}:null;}silence();if(was)status('Pausado');}
 function stop(){pause();setCursor(edges[0],true);status('Detenido');if(view==='score')showScoreBar(true);}
 function jump(dir){const was=playing||playPending;pause();const i=clamp(barIndex(cursor)+dir,0,edges.length-2);setCursor(edges[i],true);if(view==='score')showScoreBar(true);if(was)play();}
 function tone(n,t,duration){let a;try{if(rawMidi&&nativeGuide)a=root.PulsoTimbres?.play(ctx,n.midi,t,duration,'key',false,{gain:.72*mixOf(ARC).volume/100,sampleVelocity:n.playback?.velocity??79},master,'piano');else if(n.percussion&&root.PracticaEnsemble?.drum)a=root.PracticaEnsemble.drum(ctx,n.midi,t,n.playback?.velocity??79,mixOf(n.row).volume,master,n.timbre);else a=root.PulsoTimbres?.play(ctx,n.midi,t,duration,'guide',false,{note:n,gain:mixOf(n.row).volume/100,nativeVolume:mixOf(n.row).volume/100,sampleVelocity:n.playback?.velocity??88},master,n.timbre)}catch{}if(!a){pause();status('No se pudo reproducir el sonido MS Basic de '+n.timbre+'. Vuelve a intentarlo.');return;}scheduled.push({...a,until:t+duration+.3});}
  function schedule(){if(!playing)return;const now=ctx.currentTime,look=now+.15;scheduled=scheduled.filter(n=>n.until>now);while(playing&&q<queue.length&&origin+(routeAudition||clock).secAt(queue[q].beat)<look){const n=queue[q++],a=Math.max(now,origin+(routeAudition||clock).secAt(n.beat)),z=origin+(routeAudition||clock).secAt(n.beat+n.duration);if(z>a+.015)tone(n,a,z-a);}}
 function nativeDiscard(){nativeTransport?.stop();nativeTransport=null;nativeAsset?.discard();nativeAsset=null;nativeAssetNotes=null;nativeAssetSettings='';}
 function nativePlaybackStart(at){const when=ctx.currentTime+.06,offset=clock.secAt(at);origin=when-offset;nativeTransport=nativeAsset?.start(when,{offset,reusable:true})||null;q=0;queue=nativeGuideRows.filter(n=>n.beat+n.duration>at+EPS).map(n=>n.beat<at?{...n,duration:n.beat+n.duration-at,beat:at}:n).sort((a,b)=>a.beat-b.beat);}
 let nativeGuideRows=[];
 async function playNative(request,at){
  const effective=nativeEdit?nativeEditorDraftPiece(piece,notes,engine):piece;
  const allowed=new Set(originalRows.filter(r=>(mix||visible.has(r.id))&&canHear(r.id)&&mixOf(r.id).volume>0).map(r=>r.id));
  nativeGuide=!nativeEdit&&!sourceOnly&&(mix||visible.has(ARC))&&canHear(ARC)&&mixOf(ARC).volume>0;
  const guides=nativeGuide?linkedRows():[],reserved=new Set(guides.map(n=>n.midiEventId).filter(Boolean));
  // Convert the unmodified linked notes through the same plan used by Arcade,
  // including articulation and the written pedal. The guide is always piano.
  nativeGuideRows=guides.length?root.PulsoPlayback.plan(guides,clock.secAt,end).map(e=>({...e.note,beat:clock.beatAt(e.on),duration:clock.beatAt(e.end)-clock.beatAt(e.on)})):[];
  const channelVolumes=new Map();for(const r of originalRows)if(allowed.has(r.id)&&Number.isInteger(r.t?.midiChannel))channelVolumes.set(r.t.midiChannel,mixOf(r.id).volume);
  const settings=JSON.stringify([speed,[...allowed].sort(),[...channelVolumes],nativeGuide,[...reserved].sort()]);
  if(nativeAssetNotes!==notes||nativeAssetSettings!==settings){nativeDiscard();const plan=nativeEditorAuditionPlan(effective,originalRows,allowed,channelVolumes,reserved,clock,engine),hasRaw=plan.events.some(e=>(e[1]&240)===144&&e[3]>0);
   if(!hasRaw&&!nativeGuideRows.length)throw Error('No hay notas audibles en la selección.');
   if(hasRaw){if(!root.PracticaMSBasic?.prepareOfflineMidi)throw Error('MS Basic completo no disponible.');status('Preparando audio MIDI original · MS Basic…',true);nativePending=true;let asset;try{asset=await root.PracticaMSBasic.prepareOfflineMidi(ctx,plan,clock.secAt(end),plan.sourceId,master,engine.ARCADE_TAIL_SECONDS??2.3,engine.arcadeTailMidiEvents({...plan},clock.secAt(end)));}finally{if(request===epoch)nativePending=false;}if(request!==epoch||closed){asset?.discard();return;}nativeAsset=asset;}
   nativeAssetNotes=notes;nativeAssetSettings=settings;
  }
  if(request!==epoch||closed)return;if(nativeGuideRows.length){status('Preparando piano de Arcade…',true);await root.PulsoTimbres?.prepareScore(ctx,['piano'],{ensemble:true,output:master});if(request!==epoch||closed)return;}
  if(ctx.state!=='running')await ctx.resume();if(request!==epoch||closed)return;
  nativePlaybackStart(at);playing=true;playPending=false;refreshButtons();status((mix?'Reproduciendo conjunto':'Reproduciendo selección')+' · MS Basic MIDI original');schedule();audioTimer=setInterval(schedule,35);tick();
 }
 function tick(){if(!playing)return;const at=performanceNow(),v=nowBeat();if(at>=(routeAudition?.end??end)-EPS){if(rawMidi&&!loop&&ctx.currentTime<origin+clock.secAt(end)+(engine.ARCADE_TAIL_SECONDS??2.3)){followAudition(end,false);raf=requestAnimationFrame(tick);return;}if(loop){followAudition(edges[0],true);if(rawMidi){nativeTransport?.stop();nativePlaybackStart(0);schedule();raf=requestAnimationFrame(tick);return;}queue=sort(routeAudition?.rows||previewRows());q=0;origin=ctx.currentTime+.04-(routeAudition||clock).secAt(0);schedule();raf=requestAnimationFrame(tick);return;}pause();followAudition(routeAudition?routeAudition.written(routeAudition.end):end);auditionResume=null;auditionFinished=true;return;}followAudition(v,true);raf=requestAnimationFrame(tick);}
 async function play(){noteMonitor?.stop();if(playing||playPending||busy||(!mix&&!visible.size))return;if(auditionFinished||cursor>=end-EPS)setCursor(0,true);const request=++epoch;playPending=true;refreshButtons();try{const C=root.AudioContext||root.webkitAudioContext;if(!C)throw Error('Audio no disponible.');if(!ctx){ctx=new C();root.PulsoTimbres?.setContextPianoBank?.(ctx,'msbasic');if(rawMidi)root.PulsoTimbres?.fallbackContext?.(ctx);master=ctx.createGain();master.gain.value=rawMidi?1:.35;master.connect(root.PracticaOutput?.output(ctx)||ctx.destination);if(rawMidi)root.PracticaOutput?.livePerformance?.(ctx);}await ctx.resume();if(request!==epoch||closed)return;routeAudition=null;if(rawMidi){await playNative(request,cursor);return;}const rows=previewRows();if(!rawMidi&&root.PulsoScoreNav?.editorAudition){status('Comprobando repeticiones…');const result=await root.PulsoScoreNav.editorAudition(sourceXml,edges,rows,clock);if(request!==epoch||closed)return;routeAudition=result;}
 const at=routeAudition?(auditionResume&&Math.abs(auditionResume.written-cursor)<EPS?auditionResume.at:routeAudition.seek(cursor,0)):cursor;auditionResume=null;queue=sort(routeAudition?.rows||rows).filter(n=>n.beat+n.duration>at+EPS).map(n=>n.beat<at?{...n,duration:n.beat+n.duration-at,beat:at}:n);if(!queue.length){playPending=false;refreshButtons();status('No quedan notas audibles desde el cursor.');return;}
 const timbres=[...new Set(rows.map(n=>n.timbre))];status('Preparando MS Basic…');if(!root.PulsoTimbres?.prepareScore)throw Error('MS Basic no disponible.');await root.PulsoTimbres.prepareScore(ctx,timbres,{ensemble:true,output:master});if(ctx.state!=='running')await ctx.resume();if(request!==epoch||closed)return;origin=ctx.currentTime+.04-(routeAudition||clock).secAt(at);q=0;playPending=false;playing=true;refreshButtons();status((mix?'Reproduciendo conjunto':'Reproduciendo selección')+(rawMidi?' · Vista previa compatible':' · MS Basic')+(routeAudition?' · Repeticiones':''));schedule();if(playing){audioTimer=setInterval(schedule,35);tick();}}catch(e){if(request!==epoch||closed)return;silence();status(e.message||'No se pudo reproducir.');}}
 async function complete(title=titleText.textContent){if(nativeEdit){const d=piece.midiNative.division;return {nativeSourceNotes:notes.filter(n=>n.midiEventId).map(n=>({id:n.midiEventId,midi:n.midi,start:Math.round(n.beat*d),end:Math.round((n.beat+n.duration)*d)})),title};}if(!notes.length||!V.monophonic(notes))throw Error('La melodía Arcade debe tener una única voz y al menos una nota.');if(rawMidi){
  const mapped=association(),origins=new Map([...rawById.values()].flatMap(r=>r.notes.map(n=>[JSON.stringify([n.cuts[0].trackId,n.cuts[0].eventId]),n]))),seen=new Set();
  if(mapped.unresolved.length||mapped.links.length!==notes.length){const n=mapped.unresolved[0]||notes[0];throw Error('Hay barras sin origen inequívoco (compás '+barLabel(barIndex(n.beat))+'). Copia una nota de la pista que quieres tocar en ese lugar.');}
  const nativeNotes=mapped.links.map(l=>({beat:l.beat,duration:l.duration,midi:l.midi,links:l.events.map(e=>{const n=origins.get(JSON.stringify([e.trackId,e.eventId]));if(!n||typeof n.midiEventId!=='string'||seen.has(n.midiEventId)||n.beat<l.beat-EPS||n.beat>=l.beat+l.duration-EPS)throw Error('No se pudo verificar el vínculo con el MIDI original.');seen.add(n.midiEventId);return n.midiEventId;})}));
  return {nativeCustom:{version:1,notes:nativeNotes},nativeLayouts:{...savedLayouts},title};
 }let out,config;
 // Preserve an unmodified original source configuration, including its
 // original exact competition identity when it was already selected.
 if(!modified&&!existing&&savedCfg?.kind==='source'&&!options.startCustom&&!Object.keys(savedLayouts).length){out={doc:V.parseDoc(sourceXml)};config=savedCfg;}
 else{const mapped=legacy?null:association();if(mapped?.unresolved.length){const n=mapped.unresolved[0];throw Error('Hay '+mapped.unresolved.length+' barras sin origen inequívoco (compás '+barLabel(barIndex(n.beat))+'). Copia una nota de la voz que quieres tocar en ese lugar.');}const m=makeModel();out={doc:V.parseDoc(V.xml(m.doc)),id:m.id};const checked=await parse(V.xml(out.doc)),entry=V.choices(checked).find(r=>r.t.xmlPart===out.id);if(!entry)throw Error('La melodía generada no se pudo verificar.');config=V.sourceConfig(checked,entry.index,legacy?'legacy':'custom',mapped?.cuts||[],mapped?.links);V.checkedConfig(checked,config);}
 V.setTitle(out,title);let xml=V.putMetadata(out,config);if(engine)xml=putLayouts(xml,savedLayouts,V,engine);const checked=await parse(xml);V.readMetadata(xml,checked);if(Object.keys(savedLayouts).length){const row=V.choices(checked).find(r=>r.id===config.trackId);if(!row||Object.values(savedLayouts).some(l=>!matchesLayout(l,row.t.notes)))throw Error('La adaptación no coincide con las notas guardadas.');}return {xml,title,piano:true,ensemble:true,arcadePrincipal:config,preservePreviousCompact:!modified&&!compactTouched&&!savedLayout,preservePreviousCompactMaps:!modified,compactTouchedCapacities:[...touchedCapacities],hasCompactLayout:Object.keys(savedLayouts).length>0};}
 function saveCopy(){if(sourceOnly||busy||draftLayout||!notes.length)return;pause();
  const copyDialog=el('dialog','as-measure-dialog as-copy-dialog'),heading=el('h3','',options.onSaveAs?'Guardar como':'Exportar una copia'),form=el('form'),label=el('label','','Título de la copia'),input=el('input','as-copy-title'),choices=el('div','as-measure-choices');
  input.type='text';input.required=true;input.maxLength=180;input.value=titleText.textContent+' (copia)';input.autocomplete='off';input.setAttribute('aria-label','Título de la copia');label.append(input);form.append(label);
  const closeCopy=()=>{copyDialog.close();copyDialog.remove();},cancel=button('Cancelar',closeCopy),commit=button(options.onSaveAs?'Guardar copia':'Exportar copia',()=>{},'as-primary');
  commit.type='submit';choices.append(commit,cancel);form.append(choices);copyDialog.append(heading,el('p','',options.onSaveAs?'Se guardará una partitura nueva. Tu versión actual no se sustituirá.':'Se generará un archivo MusicXML nuevo. Tu versión actual no se sustituirá.'),form);d.body.append(copyDialog);
  copyDialog.addEventListener('cancel',e=>{e.preventDefault();closeCopy();});form.onsubmit=e=>{e.preventDefault();const title=input.value.trim();if(!title){input.reportValidity();return;}closeCopy();persist('copy',title);};
  copyDialog.showModal();input.focus();input.select();
 }
 async function persist(save,copyTitle){if(sourceOnly||busy||draftLayout)return;pause();try{busy=true;dlg.dataset.saving='true';refreshButtons();status(nativeEdit?'Comprobando los eventos MIDI…':'Comprobando melodía y acompañamiento…');const value=await complete(copyTitle);if(save==='copy'){const r=options.onSaveAs?await options.onSaveAs(value):options.onSaveFile?await options.onSaveFile(value):await root.PracticaScoreFiles.saveAs(value.xml,{title:value.title});status(r?.message||(options.onSaveAs?'Copia guardada correctamente.':'Copia MusicXML preparada.'));}else if(save){if(!options.onSave)throw Error('No se puede guardar en el repertorio.');await options.onSave(value);dirty=false;if(options.keepOpenAfterSave){await recovery?.saved();status('Guardado correctamente.');root.PracticaEditorRecovery?.savedNotice(dlg);}else{await recovery?.clear();dispose('saved');}}else{const r=options.onSaveFile?await options.onSaveFile(value):await root.PracticaScoreFiles.saveAs(value.xml,{title:value.title});status(r?.message||'MusicXML preparado.');}}catch(e){status(e.message||'No se pudo guardar.');}finally{busy=false;delete dlg.dataset.saving;if(!closed)refreshButtons();}}
 function close(){if(busy)return;if(dirty&&!root.confirm(nativeEdit?'¿Cerrar sin guardar los cambios del MIDI?':'¿Cerrar sin guardar los cambios de la melodía Arcade?'))return;recovery?.clear();dispose('cancel');}
 function dispose(result){if(closed)return;noteMonitor?.close();pause();if(rawMidi)nativeDiscard();closed=true;recovery?.detach();clearTimeout(statusTimer);scoreTicket++;cancelAnimationFrame(frameReq);cancelAnimationFrame(pinchFrame);cancelAnimationFrame(overviewFrame);pinchNext=null;overviewPending=null;observer?.disconnect();d.removeEventListener('visibilitychange',hidden);ctx?.close().catch(()=>{});dlg.close(result);dlg.remove();options.onClose?.(result);}
 function hidden(){if(d.hidden)pause();}
 d.addEventListener('visibilitychange',hidden);for(const type of ['pointerdown','click','keydown','beforeinput','input','change'])dlg.addEventListener(type,e=>{if(dlg.dataset.saving==='true'){e.preventDefault();e.stopImmediatePropagation();}},true);dlg.addEventListener('cancel',e=>{e.preventDefault();close();});dlg.addEventListener('close',()=>{if(!closed)dispose('interrupted')});
 dlg.addEventListener('keydown',e=>{if(e.defaultPrevented||e.isComposing||e.target.closest?.('input,select,textarea,[contenteditable=true],.pse-local-panel')||dlg.querySelector('dialog[open]'))return;if(sourceOnly){if(e.code==='Space'&&e.target===dlg){e.preventDefault();playing||playPending?pause():play();}return;}if((e.ctrlKey||e.metaKey)&&!e.altKey&&e.key.toLowerCase()==='a'){e.preventDefault();selectWholeTrack();}else if(!e.ctrlKey&&!e.metaKey&&!e.altKey&&['ArrowUp','ArrowDown'].includes(e.key)&&!e.target.closest?.('[data-measure-handle]')&&(e.target===dlg||roll.contains(e.target))&&noteSelection().length){e.preventDefault();shiftSelectedPitch((e.key==='ArrowUp'?1:-1)*(e.shiftKey?12:1));}else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='c'){e.preventDefault();copy();}else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='v'){e.preventDefault();paste();}else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();history(e.shiftKey?redo:undo,e.shiftKey?undo:redo);}else if(!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.shiftKey&&e.key.toLowerCase()==='r'){e.preventDefault();if(!e.repeat&&!e.isComposing)repeat();}else if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();removeSelected();}else if(e.code==='Space'&&e.target===dlg){e.preventDefault();playing||playPending?pause():play();}});
 box.hidden=true;const observer=typeof ResizeObserver==='function'?new ResizeObserver(()=>{if(!closed)refresh();}):null;
 dlg.showModal();if(end>0)px=Math.max(px,Math.min(160,(roll.clientWidth-gutter()-16)/end));titleText.tabIndex=-1;titleText.focus({preventScroll:true});observer?.observe(dlg);refresh();status(nativeEdit?'Arrastra las barras para cambiar altura o ritmo. Los demás eventos se conservan.':sourceOnly?'Esta partitura contiene elementos que no se pueden editar con seguridad. Se conserva el original. '+(options.protectedReason||''):configWarning||compactWarning);
 return {element:dlg,close};
}
return {open,nativeEditorDraftPiece,nativeEditorAuditionPlan,rollGuides,snapInBar,segment,clipboard,pasteClip,repeatSelection,overwrite,uniqueCuts,mono,editProposal,associateLinks,layoutShape,layoutCapacity,matchesLayout,readLayout,readLayouts,putLayout,putLayouts,suggestLayout,materializeLayout,layoutFromMap};
});
