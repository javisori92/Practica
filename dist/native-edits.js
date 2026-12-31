// Patch a disposable copy only if every change can be accounted for.
// The MusicXML projection is never used to rebuild unrelated native objects.
(function(root){
'use strict';
const children=(el,k)=>Array.from(el?.children||[]).filter(n=>n.localName===k);
const one=(el,k)=>children(el,k)[0],text=(el,k)=>one(el,k)?.textContent.trim()||'';
const parse=s=>new DOMParser().parseFromString(s,'application/xml');
const encode=n=>new TextEncoder().encode(new XMLSerializer().serializeToString(n));
const requireMatch=ok=>{if(!ok)throw Error('La edición requiere reconstruir la partitura.');};
const near=(a,b)=>Math.abs(a-b)<1e-7;
function set(el,key,value){
 const n=one(el,key)||el.appendChild(el.ownerDocument.createElement(key));
 n.textContent=String(value);return n;
}
function pitch(p){
 const step=text(p,'step'),alter=Number(text(p,'alter')),octave=Number(text(p,'octave'));
 requireMatch(/^[A-G]$/.test(step)&&Number.isInteger(alter)&&Math.abs(alter)<=2&&text(p,'octave')&&Number.isInteger(octave));
 const midi=(octave+1)*12+[0,2,4,5,7,9,11]['CDEFGAB'.indexOf(step)]+alter;
 requireMatch(midi>=0&&midi<=127);
 return {midi,tpc:13+'FCGDAEB'.indexOf(step)+7*alter};
}
const beats={long:16,breve:8,whole:4,half:2,quarter:1,eighth:.5,'16th':.25,'32nd':.125,'64th':.0625,'128th':.03125,'256th':.015625};
function fraction(n){
 const [a,b]=n.split('/').map(Number);requireMatch(b&&Number.isFinite(a));return 4*a/b;
}
// Match by staff, onset, length, pitch and voice. Refuse ambiguous unisons,
// transposing parts, cross-staff notation and incomplete tuplet information.
function nativeTimeline(m){
 const rows=[],symbols=[];
 for(const [index,v] of children(m,'voice').entries()){
  let at=0,ratios=[1];
  for(const x of v.children){
   switch(x.localName){
    case 'location':
     requireMatch(!one(x,'measures')&&x.children.length===1);
     at+=fraction(text(x,'fractions'));break;
    case 'Tuplet':ratios.push(ratios.at(-1)*Number(text(x,'normalNotes'))/Number(text(x,'actualNotes')));break;
    case 'endTuplet':requireMatch(ratios.length>1);ratios.pop();break;
    case 'Harmony':symbols.push({at,x});break;
    case 'Rest':case 'Chord':{
     requireMatch(!x.querySelector('grace,acciaccatura,appoggiatura,grace4,grace16,grace32,grace8after,grace16after,grace32after,staffMove,TremoloTwoChord'));
     const type=text(x,'durationType');
     const length=type==='measure'?fraction(text(x,'duration')):beats[type]*ratios.at(-1)*(2-2**(-Number(text(x,'dots'))));
     requireMatch(length>0&&Number.isFinite(length));
     for(const note of children(x,'Note'))rows.push({note,originalPitch:text(note,"pitch"),originalTpc:text(note,"tpc"),chord:x,at,length,voice:index+1});
     at+=length;break;
    }
   }
  }
  requireMatch(ratios.length===1);
 }
 return {rows,symbols};
}
function timeline(m,div){
 let at=0,onset=0;const rows=[],symbols=[];
 for(const x of m.children){
  if(x.localName==='harmony')symbols.push({x,at:at+Number(text(x,'offset'))/div});
  if(!['backup','forward','note'].includes(x.localName))continue;
  const length=Number(text(x,'duration'))/div,stack=one(x,'chord');
  if(!stack)onset=at;
  if(x.localName==='note')rows.push({x,at:onset,length});
  if(!stack)at+=x.localName==='backup'?-length:length;
 }
 return {rows,symbols};
}
function patchNotes(a,b,track,stems){
 requireMatch(a.length===b.length);
 for(let i=0;i<a.length;i++){
  const {x,at,length}=a[i],y=b[i].x;
  if(x.isEqualNode(y))continue;
  const px=one(x,'pitch'),py=one(y,'pitch'),changed=px&&py&&!px.isEqualNode(py);
  const sx=text(x,'stem'),sy=text(y,'stem');
  if(!changed&&sx===sy)continue;
  requireMatch(px&&py&&length>0&&!one(x,'grace')&&near(at,b[i].at)&&near(length,b[i].length));
  const from=pitch(px),to=pitch(py),voice=Number(text(x,'voice')||1),staff=Number(text(x,'staff')||1);
  const candidates=track(staff).rows.filter(r=>near(r.at,at)&&near(r.length,length)&&r.voice===(voice-1)%4+1&&
   r.originalPitch!==''&&r.originalTpc!==''&&Number(r.originalPitch)===from.midi&&Number(r.originalTpc)===from.tpc);
  requireMatch(candidates.length===1);
  const {note,chord}=candidates[0];
  if(changed){
   requireMatch(!note.querySelector('tpc2,playEvents,Events,Accidental > role,Spanner[type="Tie"],Tie,endSpanner')&&!x.querySelector('tie,tied'));
   set(note,'pitch',to.midi);set(note,'tpc',to.tpc);
   one(note,'Accidental')?.remove();
   px.replaceWith(py.cloneNode(true));
   // Ordinary accidentals are recomputed by MuseScore from pitch and TPC.
   for(const n of [x,y])one(n,'accidental')?.remove();
  }
  if(sx!==sy){
   requireMatch(['up','down'].includes(sy)&&(!stems.has(chord)||stems.get(chord)===sy));
   stems.set(chord,sy);set(chord,'StemDirection',sy);
   for(const n of [x,y])one(n,'stem')?.remove();
  }
 }
}
// A chord label can move within the MusicXML stream when edited. Match its
// written beat, not the position of the element within the measure.
function patchSymbols(a,b,track,div){
 if(!a.length||a.length!==b.length||a.every((r,i)=>r.x.isEqualNode(b[i].x)&&near(r.at,b[i].at)))return;
 const api=root.PracticaEngraving;
 const tpc=name=>13+'FCGDAEB'.indexOf(name[0])+(name[1]==='#'?7:name[1]==='b'?-7:0);
 const decode=row=>{
  const h=row.x;
  requireMatch(!h.attributes.length&&Array.from(h.children).every(x=>['root','kind','bass','offset'].includes(x.localName)));
  const c=api.parseChord(api.readChord({node:h.parentNode},Math.round(row.at*div)));
  requireMatch(c&&near(Math.round(row.at*div),row.at*div));
  return {root:String(tpc(c.root)),name:c.kind,bass:c.bass?String(tpc(c.bass)):''};
 };
 for(const r of a){
  const pair=b.filter(q=>near(r.at,q.at));
  requireMatch(pair.length===1&&a.filter(q=>near(r.at,q.at)).length===1);
  const next=pair[0];if(r.x.isEqualNode(next.x))continue;
  const from=decode(r),to=decode(next),native=track(1).symbols.filter(q=>near(q.at,r.at));
  requireMatch(native.length===1);
  const h=native[0].x,info=one(h,'harmonyInfo');
  requireMatch(info&&Array.from(info.children).every(x=>['root','name','bass'].includes(x.localName)));
  for(const key of ['name','root','bass']){
   requireMatch(text(info,key)===from[key]);
   if(!to[key])one(info,key)?.remove();
   else{
    const child=set(info,key,to[key]);
    if(key==='name')info.insertBefore(child,one(info,'root'));
   }
  }
 }
 for(const r of [...a,...b])r.x.remove();
}
function patchTempo(a,b,m){
 const marks=n=>[...n.querySelectorAll('direction > sound[tempo]')];
 const old=marks(a),next=marks(b);
 if(old.length!==1||next.length!==1)return;
 const x=old[0],y=next[0],u=x.parentNode,v=y.parentNode;
 if(u.isEqualNode(v))return;
 const native=m.querySelectorAll('Tempo'),bpm=Number(y.getAttribute('tempo'));
 requireMatch(native.length===1&&bpm>=5&&bpm<=1000&&Math.abs(Number(text(native[0],'tempo'))*60-Number(x.getAttribute('tempo')))<.001);
 const t=native[0],words=n=>n.querySelectorAll('direction-type > words');
 const metro=v.querySelector('direction-type > metronome');
 if(metro){
  const unit=text(metro,'beat-unit'),dots=children(metro,'beat-unit-dot').length,rate=text(metro,'per-minute');
  const glyph={whole:'Whole',half:'HalfUp',quarter:'QuarterUp',eighth:'8thUp','16th':'16thUp'}[unit];
  requireMatch(glyph&&dots<=1&&Number(rate)>0&&Math.abs(Number(rate)*beats[unit]*(dots?1.5:1)-bpm)<.001);
  requireMatch(!words(v).length&&u.querySelectorAll('direction-type').length===1&&v.querySelectorAll('direction-type').length===1);
  requireMatch(!!u.querySelector('metronome')||words(u).length===1);
  const label=set(t,'text','');
  set(label,'sym','metNote'+glyph);
  if(dots){const dot=label.appendChild(label.ownerDocument.createElement('sym'));dot.textContent='metAugmentationDot';}
  label.append(' = '+rate);set(t,'tempo',bpm/60);set(t,'followText',1);
  x.setAttribute('tempo',y.getAttribute('tempo'));
  for(const dir of [u,v])one(dir,'direction-type').remove();
  return;
 }
 requireMatch(words(u).length===1&&words(v).length===1&&!u.querySelector('metronome')&&!v.querySelector('metronome'));
 const label=words(v)[0].textContent.trim();
 requireMatch(label&&text(t,'text')===words(u)[0].textContent.trim());
 if(label!==text(t,'text')){
  const walker=t.ownerDocument.createTreeWalker(one(t,'text'),4),nodes=[];
  while(walker.nextNode())if(walker.currentNode.nodeValue.trim())nodes.push(walker.currentNode);
  requireMatch(nodes.length===1&&!t.querySelector('text sym'));nodes[0].nodeValue=label;
 }
 if(one(t,'followText'))set(t,'followText',0);
 set(t,'tempo',bpm/60);x.setAttribute('tempo',y.getAttribute('tempo'));
 // The editor recreates the words node; retain the native text position.
 for(const d of [u,v]){const w=words(d)[0],p=w.parentNode;w.remove();if(!p.children.length)p.remove();}
}
function patchBreaks(a,b,previous){
 const type=p=>p?.getAttribute('new-page')==='yes'?'page':p?.getAttribute('new-system')==='yes'?'line':'';
 const x=one(a,'print'),y=one(b,'print'),old=type(x),next=type(y);
 if(old===next)return;
 requireMatch(previous);
 const marks=children(previous,'LayoutBreak').filter(n=>['line','page'].includes(text(n,'subtype')));
 requireMatch(marks.length===(old?1:0)&&(!old||text(marks[0],'subtype')===old));
 if(next)set(marks[0]||previous.appendChild(previous.ownerDocument.createElement('LayoutBreak')),'subtype',next);
 else marks[0].remove();
 for(const p of [x,y])if(p){p.removeAttribute('new-page');p.removeAttribute('new-system');if(!p.attributes.length&&!p.children.length)p.remove();}
}
function normalizeTime(part){
 let div=1;
 for(const m of children(part,'measure')){
  const d=m.querySelector('attributes > divisions');if(d){div=Number(d.textContent);requireMatch(div>0);d.textContent='1';}
  for(const el of m.querySelectorAll('duration,offset'))el.textContent=String(Number(el.textContent)/div);
 }
}
function patchPart(before,after,staffs){
 const a=children(before,'measure'),b=children(after,'measure'),bars=staffs.map(s=>children(s,'Measure'));
 requireMatch(a.length===b.length&&bars.every(q=>q.length===a.length)&&!before.querySelector('transpose'));
 if([...before.querySelectorAll('divisions')].map(n=>n.textContent).join()!==[...after.querySelectorAll('divisions')].map(n=>n.textContent).join()){
  normalizeTime(before);normalizeTime(after);
 }
 let div=1;
 for(const [i,m] of a.entries()){
  div=Number(m.querySelector('attributes > divisions')?.textContent)||div;
  const n=b[i];if(m.isEqualNode(n))continue;
  const cache=new Map(),track=k=>{if(!cache.has(k))cache.set(k,nativeTimeline(bars[k-1][i]));return cache.get(k);};
  const u=timeline(m,div),v=timeline(n,div);
  patchNotes(u.rows,v.rows,track,new Map());
  patchSymbols(u.symbols,v.symbols,track,div);
  patchTempo(m,n,bars[0][i]);
  patchBreaks(m,n,bars[0][i-1]);
  // Anything else (including an unrecognised mark) must go through the
  // full exporter. Never return an original archive with a dropped edit.
  // Removing a mark can split an indentation node into two.
  for(const item of [m,n]){
   item.normalize();
   for(const dir of children(item,'direction'))for(const node of [...dir.childNodes]){
    if(node.nodeType===3&&!node.nodeValue.trim())node.remove();
   }
  }
  requireMatch(m.isEqualNode(n));
 }
}
async function patch(original,before,after,meta={}){
 if(!original)return null;
 if((before!==null||after!==null)&&(!before||!after))return null;
 try{
  const header=Object.keys(meta).length>0;
  if(before===after&&!header)return original;
  const data=new Uint8Array(await original.arrayBuffer()),raw=await root.PulsoImport.nativeScoreXml(data,'source.mscz');
  const native=parse(new TextDecoder().decode(raw)),score=one(native.documentElement,'Score');
  requireMatch(score&&native.documentElement.getAttribute('version')?.startsWith('4.')&&!native.querySelector('parsererror'));
  if(before!==after){
   const a=parse(before),b=parse(after),parts=children(a.documentElement,'part'),next=children(b.documentElement,'part'),staves=children(score,'Staff'),instruments=children(score,'Part');
   requireMatch(parts.length&&parts.length===next.length&&parts.length===instruments.length&&!a.querySelector('parsererror')&&!b.querySelector('parsererror'));
   // This flag requests spacing for the MusicXML renderer only.
   for(const doc of [a,b])doc.querySelector('miscellaneous-field[name="practica-auto-page-fill-v1"]')?.remove();
   let start=0;
   for(const [i,part] of parts.entries()){
    const count=children(instruments[i],'Staff').length;
    requireMatch(count>0);
    if(!part.isEqualNode(next[i]))patchPart(part,next[i],staves.slice(start,start+count));
    start+=count;
   }
   requireMatch(start===staves.length&&a.documentElement.isEqualNode(b.documentElement));
  }
  if(header)root.PracticaScoreMetadata.projectNativeDocument(native,meta);
  const bytes=await root.PracticaWrittenHarmony.compressNativeZip(data,encode(native));
  requireMatch(bytes&&bytes.length<=12*1024*1024);
  return new Blob([bytes],{type:'application/zip'});
 }catch{return null;}
}
async function withStyle(blob,original){
 if(!original||!blob)return blob;
 try{
  const style=await root.PulsoImport.nativeStyle(new Uint8Array(await original.arrayBuffer()));
  if(!style||!parse(new TextDecoder().decode(style)).querySelector('museScore > Style'))return blob;
  const data=await root.PracticaWrittenHarmony.compressNativeZip(new Uint8Array(await blob.arrayBuffer()),style,'score_style.mss');
  return data&&data.length<=12*1024*1024?new Blob([data],{type:'application/zip'}):blob;
 }catch{return blob;}
}
function session(original,before,initialTitle){
 const edited=(model,title)=>patch(original,before,model,title===initialTitle?{}:{title:title||'Partitura'});
 async function exportFile(type,model,title,final,regenerate,notify){
  const copy=await edited(model,title);
  if(type==='pdf'){
   let source=copy;
   if(!source&&original&&regenerate)source=await withStyle(await regenerate({xml:final,title}),original);
   const data=await root.PulsoEngrave.exportDraft(final,'pdf',source);
   notify('PDF preparado.');return data;
  }
  if(copy){notify(copy===original?'Archivo original sin cambios.':'Edición guardada sobre una copia del MSCZ original.');return copy;}
  const data=await regenerate({xml:final,title});
  const result=await withStyle(data,original);
  notify(result!==data?'MSCZ regenerado con el estilo original. Revisa los saltos de página.':original?'MSCZ regenerado. Revisa la maquetación.':'Partitura exportada.');
  return result;
 }
 return {edited,exportFile};
}
root.PracticaNativeEdits=Object.freeze({patch,session,metadata:(source,changes)=>patch(source,null,null,changes)});
})(window);
