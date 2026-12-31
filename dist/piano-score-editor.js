/* An opt-in editor for imported two-staff keyboard MusicXML. No generated music.
   Retain the original DOM; cursor compensations preserve unrelated music data. */
(function(root){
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

const STEPS=['C','D','E','F','G','A','B'], ES=['Do','Re','Mi','Fa','Sol','La','Si'], PCS=[0,2,4,5,7,9,11];
const ACC=['flat-flat','flat','natural','sharp','double-sharp'], SIG=['𝄫','♭','','♯','𝄪'];
const KEY_MAJOR=['Do♭','Sol♭','Re♭','La♭','Mi♭','Si♭','Fa','Do','Sol','Re','La','Mi','Si','Fa♯','Do♯'];
const KEY_MINOR=['La♭','Mi♭','Si♭','Fa','Do','Sol','Re','La','Mi','Si','Fa♯','Do♯','Sol♯','Re♯','La♯'];
const DURS=[['whole',0,4,'Redonda'],['half',1,3,'Blanca con puntillo'],['half',0,2,'Blanca'],['quarter',1,1.5,'Negra con puntillo'],['quarter',0,1,'Negra'],['eighth',1,.75,'Corchea con puntillo'],['eighth',0,.5,'Corchea'],['16th',1,.375,'Semicorchea con puntillo'],['16th',0,.25,'Semicorchea'],['32nd',1,.1875,'Fusa con puntillo'],['32nd',0,.125,'Fusa'],['64th',0,.0625,'Semifusa']];
const ORDER='grace cue chord pitch unpitched rest duration tie instrument footnote level voice type dot accidental time-modification stem notehead notehead-text staff beam notations lyric play listen'.split(' ');
const ATTR_ORDER='footnote level divisions key time staves part-symbol instruments clef staff-details transpose directive measure-style'.split(' ');
const EPS=1e-8;
const kids=n=>Array.from(n?.children||[]), all=(n,k)=>kids(n).filter(z=>z.localName===k), one=(n,k)=>kids(n).find(z=>z.localName===k);
const str=(n,k,f='')=>one(n,k)?.textContent?.trim()||f, num=(n,k,f=0)=>Number(str(n,k,f));
function make(p,k,value){const n=p.ownerDocument.createElementNS(p.namespaceURI,k);if(value!==undefined)n.textContent=String(value);return n;}
function add(p,k,v){const n=make(p,k,v), seq=p.localName==='note'?ORDER:p.localName==='attributes'?ATTR_ORDER:null;const pos=seq?.indexOf(k)??-1;if(pos>=0)p.insertBefore(n,kids(p).find(x=>seq.indexOf(x.localName)>pos)||null);else p.appendChild(n);return n;}
function put(p,k,v){let x=one(p,k);if(!x)x=add(p,k,v);else x.textContent=String(v);return x;}
function int(n,min,max){return Number.isSafeInteger(n)&&n>=min&&n<=max}
function altOf(fifths,step){const a=fifths<0?['B','E','A','D','G','C','F']:['F','C','G','D','A','E','B'];return a.slice(0,Math.abs(fifths)).includes(step)?Math.sign(fifths):0;}
function midiOf(p){return (p.octave+1)*12+PCS[STEPS.indexOf(p.step)]+p.alter;}
function spellingOptions(midi){if(!int(midi,21,108))throw Error('La altura debe quedar dentro de las 88 teclas del piano.');const o=[];for(let octave=0;octave<=9;octave++)for(let i=0;i<7;i++){const alter=midi-12*(octave+1)-PCS[i];if(int(alter,-2,2))o.push({step:STEPS[i],octave,alter});}return o;}
function spellMidi(midi,fifths){const prefer=fifths<0?-1:1,opts=spellingOptions(midi);const score=p=>[p.alter===altOf(fifths,p.step)?0:1,Math.abs(p.alter),p.alter&&Math.sign(p.alter)!==prefer?1:0];return opts.sort((a,b)=>{const u=score(a),v=score(b);return u[0]-v[0]||u[1]-v[1]||u[2]-v[2]})[0];}
const pitchName=p=>ES[STEPS.indexOf(p.step)]+SIG[p.alter+2]+(root.PracticaPitchLabels?.written(p.octave)??p.octave-1);
function keys(){return Array.from({length:15},(_,i)=>[i-7,KEY_MAJOR[i],KEY_MINOR[i]]).flatMap(([f,M,m])=>[[f+':major',M+' mayor'],[f+':minor',m+' menor']]);}
function parseDoc(xml){if(typeof xml!=='string'||!xml.length||xml.length>12*1024*1024||/<!ENTITY\s/i.test(xml))throw Error('MusicXML no admitido.');const doc=new DOMParser().parseFromString(xml,'application/xml');if(doc.documentElement?.localName!=='score-partwise'||doc.querySelector('parsererror'))throw Error('El editor necesita MusicXML score-partwise válido.');return doc;}
function candidate(xml){try{const d=parseDoc(xml),parts=all(d.documentElement,'part');return parts.length===1&&all(parts[0],'measure').some(m=>all(m,'attributes').some(a=>num(a,'staves',1)===2));}catch{return false;}}
function parse(xml,{mono=false,polyStaff=false,measureOnly=false,tempoChoices=[]}={}){const doc=parseDoc(xml),parts=all(doc.documentElement,'part');if(parts.length!==1)throw Error('El editor de piano admite una sola parte de dos pentagramas.');const part=parts[0],partInfo=all(one(doc.documentElement,'part-list'),'score-part').find(n=>n.getAttribute('id')===part.getAttribute('id')),partName=[str(partInfo,'part-name'),...all(partInfo,'score-instrument').map(n=>str(n,'instrument-name'))].join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();if(!mono&&!measureOnly&&(/\b(harp|arpa|violin|cello|viola|guitar|guitarra|flute|flauta|ocarina|clarinet|clarinete|organ|organo)\b/.test(partName)||all(partInfo,'midi-instrument').some(n=>num(n,'midi-program',1)>6)))throw Error('El editor de dos manos está destinado únicamente a una parte de piano.');const nodes=all(part,'measure');if(!nodes.length||nodes.length>512)throw Error('El editor admite de 1 a 512 compases.');const measures=[];let div=1,numer=4,denom=4,fifths=0,mode='unspecified',clefs=mono?['G2']:['G2','F4'],staves=1,tempo=null,monoVoice=null;
 let scoreBeat=0;
 for(let i=0;i<nodes.length;i++){
  const node=nodes[i];let cursor=0,maxCursor=0,started=false,groups=[],notes=[],activeGroup=null,explicitKey=false,explicitTime=false,startTempo=tempo,tempoMarks=[],clefMarks=[],startAttrs=[],inheritedClefs=[...clefs],pendingGrace=[];
  for(const x of kids(node)){
   if(x.localName==='attributes'){
    const changes=kids(x).some(z=>['divisions','key','time','staves','clef','transpose'].includes(z.localName));
    if(changes&&started&&kids(x).some(z=>['divisions','key','time','staves','transpose'].includes(z.localName)))throw Error('Compás '+(i+1)+': cambios internos de atributos no editables. Conserva el original.');
    if(cursor===0)startAttrs.push(x);
    if(!mono&&!measureOnly&&one(x,'transpose'))throw Error('El editor de piano no admite instrumentos transpositores.');
    div=num(x,'divisions',div);if(!int(div,1,1e7))throw Error('Divisiones MusicXML inválidas.');
    staves=num(x,'staves',staves);if(staves!==(mono?1:2))throw Error(mono?'Se necesita un pentagrama.':'Solo se admiten dos pentagramas de piano.');
    const ts=all(x,'time');if(ts.length){explicitTime=true;const t=ts[0];if(ts.length!==1||t.getAttribute('number')||one(t,'senza-misura')||all(t,'beat-type').length!==1||all(t,'beats').length!==1)throw Error('Compás libre o múltiple no editable.');numer=str(t,'beats').split('+').reduce((n,x)=>n+Number(x),0);denom=num(t,'beat-type');if(!int(numer,1,128)||!int(denom,1,128))throw Error('Compás inválido.');}
    for(const k of all(x,'key')){if(!one(k,'fifths')||all(k,'key-octave').length||k.getAttribute('number')&&k.getAttribute('number')!=='0'||all(x,'key').length>1)throw Error('No se editan armaduras especiales o distintas por pentagrama.');fifths=num(k,'fifths');mode=str(k,'mode','unspecified');if(!int(fifths,-7,7)||!['major','minor','unspecified'].includes(mode))throw Error('Modo o armadura no admitidos.');explicitKey=true;}
    for(const c of all(x,'clef')){const staff=Number(c.getAttribute('number')||'1'),sign=str(c,'sign'),line=num(c,'line');if(!int(staff,1,mono?1:2)||!(mono?['G2','F4','C3','C4']:['G2','F4']).includes(sign+line)||![-1,0,1].includes(num(c,'clef-octave-change',0))||c.getAttribute('additional')==='yes')throw Error('Clave no admitida en el editor de piano.');clefMarks.push({at:cursor,staff,code:sign+line,node:c,attr:x});}
    continue;
   }
   if(x.localName==='backup'||x.localName==='forward'){
    const d=num(x,'duration');if(!int(d,1,1e9))throw Error('Desplazamiento temporal inválido.');cursor+=(x.localName==='backup'?-1:1)*d;if(cursor<0)throw Error('El tiempo retrocede fuera del compás.');maxCursor=Math.max(maxCursor,cursor);activeGroup=null;started=true;continue;
   }
   if(x.localName==='direction'||x.localName==='sound'){const q=readTempo(x);if(q!=null){const at=cursor+num(x,'offset',0),metro=metroData(x),written=metro?metro.rate*metro.unit:q;if(metro&&Math.abs(q-written)>.1)tempoMarks.push({at,bpm:q,unit:'quarter',dots:0,rate:q,explicit:false,node:x});tempoMarks.push({at,bpm:metro&&Math.abs(q-written)>.1?written:q,unit:metro?.beatUnit||'quarter',dots:metro?.dots||0,rate:metro?.rate||q,explicit:!!metro,node:x});}continue;}
   if(x.localName!=='note')continue;
   if(one(x,'grace')){pendingGrace.push(x);continue;}if(one(x,'cue')||one(x,'unpitched'))throw Error('Notas guía o alturas indeterminadas: conserva el original en MuseScore.');
   const chord=!!one(x,'chord'),rest=!!one(x,'rest'),p=one(x,'pitch'),duration=num(x,'duration'),staff=num(x,'staff',1),voice=str(x,'voice','1');
   if(mono){if(staff!==1||!measureOnly&&!polyStaff&&(chord||monoVoice!==null&&monoVoice!==voice))throw Error('La edición melódica admite una sola voz, sin acordes.');monoVoice=polyStaff?(monoVoice??voice):voice;}
   if(!int(staff,1,2)||!/^\d{1,4}$/.test(voice)||!int(duration,1,1e9)||rest===!!p)throw Error('Compás '+(i+1)+': nota, voz, duración o pentagrama no admitidos.');
   let pitch=null,midi=null;if(p){pitch={step:str(p,'step'),octave:num(p,'octave'),alter:num(p,'alter',0)};if(!STEPS.includes(pitch.step)||!int(pitch.octave,0,9)||!int(pitch.alter,-2,2)||!int(midiOf(pitch),measureOnly?0:21,measureOnly?127:108))throw Error(mono?'Altura escrita fuera del registro editable.':'Altura no compatible con el registro del piano.');midi=midiOf(pitch);}
   const ties=all(x,'tie').map(z=>z.getAttribute('type')),nt=all(x,'notations'),tied=nt.flatMap(x=>all(x,'tied')).map(x=>x.getAttribute('type'));ties.push(...tied);
   const ownGrace=pendingGrace.filter(g=>str(g,'voice','1')===voice&&num(g,'staff',1)===staff);pendingGrace=pendingGrace.filter(g=>!ownGrace.includes(g));const lock=ownGrace.length>0||ties.length>0||!!one(x,'time-modification')||nt.some(z=>all(z,'slur').length||all(z,'tuplet').length||all(z,'glissando').length||all(z,'slide').length||all(z,'ornaments').some(o=>all(o,'tremolo').length))||x.hasAttribute('attack')||x.hasAttribute('release')||x.hasAttribute('end-dynamics');
   if(chord){if(!activeGroup||activeGroup.lead.rest||rest||activeGroup.lead.voice!==voice||duration>activeGroup.lead.duration)throw Error('Acorde no admitido: debe compartir el ataque de una nota previa.');}
   else{activeGroup={at:cursor,members:[],lead:null};groups.push(activeGroup);}
   const n={node:x,index:notes.length,measure:i,at:activeGroup.at,duration,staff,voice,rest,pitch,midi,chord,group:activeGroup,graceNodes:ownGrace,ties:[...new Set(ties)],lock:!!lock};
   activeGroup.members.push(n);notes.push(n);if(!chord){activeGroup.lead=n;cursor+=duration;maxCursor=Math.max(maxCursor,cursor);}
   started=true;
  }
  const expected=numer*4*div/denom,partial=node.getAttribute('implicit')==='yes'||node.getAttribute('data-pulso-partial')==='yes'||((i===0||i===nodes.length-1)&&maxCursor>0&&maxCursor<expected);if(!Number.isSafeInteger(expected)||expected<1)throw Error('Compás '+(i+1)+': resolución rítmica incompatible.');
  if(maxCursor>expected||notes.some(n=>n.at+n.duration>expected))throw Error('Compás '+(i+1)+': el tiempo excede la duración del compás.');
  if(maxCursor!==expected&&!partial)throw Error('Compás '+(i+1)+': duración incompleta. Revisa la partitura original primero.');
  const streams=new Map();for(const n of notes){const id=n.staff+':'+n.voice;const q=streams.get(id)||[];q.push(n);streams.set(id,q);}
  for(const list of streams.values()){const q=list.slice().sort((a,b)=>a.at-b.at);for(let z=0;z<q.length;z++)for(let j=z+1;j<q.length&&q[j].at<q[z].at+q[z].duration;j++)if(q[z].group!==q[j].group)throw Error('Compás '+(i+1)+': voces superpuestas sin indicador de acorde válido.');}
  tempoMarks.sort((a,b)=>a.at-b.at);for(const tick of new Set(tempoMarks.map(m=>m.at))){const group=tempoMarks.filter(m=>m.at===tick),choice=tempoChoices.find(c=>Math.abs(c.beat-scoreBeat-tick/div)<=1e-8),pick=group.findLast(m=>choice&&Math.abs(choice.value-m.bpm)<=1e-8)||group.findLast(m=>m.explicit)||group.at(-1);pick.selectedPlayback=true;if(tick<=0)startTempo=pick.bpm;tempo=pick.bpm;}
  scoreBeat+=(partial?maxCursor:expected)/div;
  const startClefs=[...inheritedClefs];clefs=[...inheritedClefs];clefMarks.sort((a,b)=>a.at-b.at);for(const mark of clefMarks){if(mark.at>=expected)throw Error('Cambio de clave fuera del compás.');if(mark.at===0)startClefs[mark.staff-1]=mark.code;clefs[mark.staff-1]=mark.code;}
  measures.push({mono,polyStaff,node,index:i,number:node.getAttribute('number')||String(i+1),div,numer,denom,fifths,mode,clefs:startClefs,clefMarks,startAttrs,expected,total:maxCursor,partial,notes,groups,streams,cursor,explicitKey,explicitTime,tempo:startTempo,tempoMarks,errors:[]});
 }
 if(staves!==(mono?1:2))throw Error('Número de pentagramas incompatible.');
 if(mono)measures.forEach(m=>m.monoVoice=monoVoice||'1');
 return {kind:mono?'mono-roll':'piano',monoVoice:monoVoice||'1',polyStaff,measureOnly,doc,part,measures,tempoChoices,measure:i=>measures[i]};
}
function monoCandidate(xml){try{parse(xml,{mono:true});return true;}catch{return false;}}
function editorMode(xml,tempoChoices=[]){
 if(candidate(xml)){parse(xml,{tempoChoices});return {mono:false,polyStaff:false};}
 try{parse(xml,{mono:true,tempoChoices});return {mono:true,polyStaff:false};}catch{}
 parse(xml,{mono:true,polyStaff:true,tempoChoices});return {mono:true,polyStaff:true};
}
function serialize(s){return new XMLSerializer().serializeToString(s.doc);}
function firstAttrs(m){let a=m.startAttrs?.[0];if(!a){a=make(m.node,'attributes');m.node.insertBefore(a,kids(m.node).find(x=>!['print','grouping','link','bookmark'].includes(x.localName))||null);m.startAttrs?.unshift(a);}return a;}
function clefAt(m,staff,at=0){return m.clefMarks?.filter(c=>c.staff===staff&&c.at<=at).at(-1)?.code||m.clefs[staff-1];}
function applyClef(m,staff,code,at=0){
 if(!int(staff,1,m.mono?1:2)||!(m.mono?['G2','F4','C3','C4']:['G2','F4']).includes(code)||!int(at,0,(m.partial?m.total:m.expected)-1))throw Error('Clave o posición desconocida.');
 const existing=m.clefMarks?.filter(c=>c.staff===staff&&c.at===at).at(-1)?.node;
 let target=existing;
 if(!target){let a;
  if(at===0)a=firstAttrs(m);
  else {
   // A clef is a timed MusicXML attribute. Place it at an existing attack
   // or any exact free rhythmic boundary; never split a sustained note.
   if(m.notes.some(n=>n.staff===staff&&!n.rest&&n.at<at&&n.at+n.duration>at))throw Error('Elige un ataque o un silencio para insertar la clave, no el interior de una nota sostenida.');
   const before=all(m.node,'barline').find(b=>(b.getAttribute('location')||'right')==='right')||null;
   a=make(m.node,'attributes');tickShift(m,at-m.cursor,before);m.node.insertBefore(a,before);tickShift(m,m.cursor-at,before);
  }
  target=add(a,'clef');if(!m.mono)target.setAttribute('number',String(staff));m.clefMarks?.push({at,staff,code,node:target,attr:a});
 }
 put(target,'sign',code[0]);put(target,'line',Number(code[1]));
}
function applyKey(m,fifths,mode){if(!int(fifths,-7,7)||!['major','minor'].includes(mode))throw Error('Tonalidad desconocida.');let a=firstAttrs(m);const k=all(m.node,'attributes').flatMap(x=>all(x,'key')).at(-1)||add(a,'key');one(k,'cancel')?.remove();put(k,'fifths',fifths);put(k,'mode',mode);}
const BEAT_UNIT={whole:4,half:2,quarter:1,eighth:.5,'16th':.25,'32nd':.125,'64th':.0625};
function metroData(x){const metros=all(x,'direction-type').flatMap(dt=>all(dt,'metronome'));if(metros.length!==1)return null;const m=metros[0],rate=Number(str(m,'per-minute')),unit=BEAT_UNIT[str(m,'beat-unit')];const dots=all(m,'beat-unit-dot').length;if(!unit||!Number.isFinite(rate)||rate<=0||dots>3)return null;return {node:m,beatUnit:str(m,'beat-unit'),dots,unit:unit*(2-1/2**dots),rate};}
function readTempo(x){const sound=x.localName==='sound'?x:one(x,'sound'),tempo=Number(sound?.getAttribute('tempo'));if(Number.isFinite(tempo)&&tempo>0)return tempo;const m=metroData(x);return m?m.unit*m.rate:null;}
function applyTempo(m,bpm,at=0,unit=null,dots=0,tempoText=undefined){
 if(!Number.isFinite(bpm)||bpm<5||bpm>1000||!int(at,0,(m.partial?m.total:m.expected)-1)||unit!==null&&!BEAT_UNIT[unit]||!int(dots,0,1))throw Error('Indica un tempo válido y una posición dentro del compás.');
 const marks=(m.tempoMarks||[]).filter(t=>t.at===at);if(marks.length>1)throw Error('Hay varias indicaciones de tempo en este punto. Corrígelas en MuseScore para no sobrescribirlas.');
 const existing=marks[0]?.node,oldMetro=existing&&metroData(existing);
 if(existing&&all(existing,'direction-type').some(dt=>one(dt,'metronome'))&&!oldMetro)throw Error('Indicación de metrónomo compleja: revísala en MuseScore.');
 // Legacy caller specifies quarter BPM; explicit units specify their own rate.
 const beatUnit=unit||oldMetro?.beatUnit||'quarter',dotCount=unit===null?(oldMetro?.dots||0):dots,factor=BEAT_UNIT[beatUnit]*(2-1/2**dotCount),rate=unit===null?bpm/factor:bpm,quarter=rate*factor;
 if(quarter<5||quarter>1000||rate<1||rate>1000)throw Error('Tempo fuera de la gama de reproducción (5–1000 negras/minuto).');
 const words=String(tempoText||'').trim().slice(0,100);
 if(tempoText!==undefined&&existing?.localName==='direction'){
  for(const dt of all(existing,'direction-type'))for(const w of all(dt,'words')){w.remove();if(!dt.children.length)dt.remove();}
 }
 if(words){
  const dir=existing?.localName==='direction'?existing:make(m.node,'direction');
  if(dir!==existing){
   dir.setAttribute('placement','above');m.node.insertBefore(dir,existing||kids(m.node).find(z=>['note','backup','forward','barline'].includes(z.localName))||null);
   if(existing)dir.appendChild(existing);else if(at)add(dir,'offset',at).setAttribute('sound','yes');
  }
  if(oldMetro){const dt=oldMetro.node.parentNode;oldMetro.node.remove();if(!dt.children.length)dt.remove();}
  const type=make(dir,'direction-type');dir.insertBefore(type,dir.firstChild);add(type,'words',words).setAttribute('font-weight','bold');
  (one(dir,'sound')||add(dir,'sound')).setAttribute('tempo',String(quarter));return;
 }
 const setMetro=metro=>{put(metro,'beat-unit',beatUnit);all(metro,'beat-unit-dot').forEach(n=>n.remove());const rateNode=one(metro,'per-minute');for(let i=0;i<dotCount;i++)metro.insertBefore(make(metro,'beat-unit-dot'),rateNode||null);put(metro,'per-minute',String(Number(rate.toFixed(6))));};
 if(existing){if(existing.localName==='sound'){if(unit!==null){const dir=make(m.node,'direction');dir.setAttribute('placement','above');setMetro(add(add(dir,'direction-type'),'metronome'));m.node.insertBefore(dir,existing);existing.remove();const offset=one(existing,'offset');if(offset){offset.remove();dir.appendChild(offset);}dir.appendChild(existing);existing.setAttribute('tempo',String(quarter));}else existing.setAttribute('tempo',String(quarter));return;}
  if(oldMetro)setMetro(oldMetro.node);else if(unit!==null){const dirtype=make(existing,'direction-type');existing.insertBefore(dirtype,one(existing,'offset')||one(existing,'footnote')||one(existing,'level')||one(existing,'voice')||one(existing,'staff')||one(existing,'sound')||null);setMetro(add(dirtype,'metronome'));}
  const sound=one(existing,'sound')||add(existing,'sound');sound.setAttribute('tempo',String(quarter));return;
 }
 const x=make(m.node,'direction');x.setAttribute('placement','above');setMetro(add(add(x,'direction-type'),'metronome'));if(at){const offset=add(x,'offset',at);offset.setAttribute('sound','yes');}add(x,'sound').setAttribute('tempo',String(quarter));m.node.insertBefore(x,kids(m.node).find(z=>['note','backup','forward','barline'].includes(z.localName))||null);
}
const preferredTempoMark=marks=>marks.findLast(t=>t.selectedPlayback)||marks.findLast(t=>t.explicit)||marks.at(-1);
const selectedTempoMarks=m=>m.tempoMarks.filter(t=>t.selectedPlayback);
const tempoMarkLabel=t=>({whole:'𝅝',half:'𝅗𝅥',quarter:'♩',eighth:'♪','16th':'𝅘𝅥𝅯','32nd':'𝅘𝅥𝅰','64th':'𝅘𝅥𝅱'}[t.unit]||'♩')+'·'.repeat(t.dots)+' = '+Number(t.rate.toFixed(2));
function fullMeasureRest(m,n){return n.rest&&n.at===0&&n.duration===m.expected&&one(n.node,'rest')?.getAttribute('measure')==='yes'&&!n.lock;}
function planMeterResize(m,expected){
 if(!Number.isSafeInteger(expected)||expected<1)throw Error('Resolución rítmica incompatible.');
 if(m.notes.some(n=>!fullMeasureRest(m,n)&&n.at+n.duration>expected)||m.tempoMarks.some(x=>x.at>=expected)||m.clefMarks?.some(x=>x.at>=expected))throw Error('El compás '+m.number+' no cabe en el nuevo compás. No se recortarán notas ni silencios.');
 let cursor=0;for(const x of kids(m.node)){
  if(x.localName==='forward'||x.localName==='backup')cursor+=(x.localName==='forward'?1:-1)*num(x,'duration');
  else if(x.localName==='note'&&!one(x,'chord'))cursor+=num(x,'duration');
  else if(['direction','sound','attributes','harmony','figured-bass'].includes(x.localName)&&cursor+num(x,'offset',0)>expected)throw Error('Hay una indicación fuera del nuevo compás. Muévela antes de cambiarlo.');
 }
 if(m.partial&&m.total>expected)throw Error('La anacrusa no cabe en el nuevo compás.');
}
function resizeMeterTime(m,expected){
 if(m.partial)return;
 const byNode=new Map(m.notes.map(n=>[n.node,n]));let old=0,current=0,maximum=0;
 for(const x of [...kids(m.node)]){
  if(x.localName==='forward'||x.localName==='backup'){
   old+=(x.localName==='forward'?1:-1)*num(x,'duration');const dest=Math.min(expected,old),delta=dest-current;
   if(!delta)x.remove();else if((delta>0)!==(x.localName==='forward')){tickShift(m,delta,x);x.remove();}else put(x,'duration',Math.abs(delta));
   current=dest;maximum=Math.max(maximum,current);
  }else if(x.localName==='note'&&!one(x,'chord')){
   const n=byNode.get(x),d=num(x,'duration');old+=d;const length=n&&fullMeasureRest(m,n)?expected:d;
   if(length!==d)put(x,'duration',length);current+=length;maximum=Math.max(maximum,current);
  }
 }
 if(maximum<expected){const before=all(m.node,'barline').find(b=>(b.getAttribute('location')||'right')==='right')||null;tickShift(m,expected-current,before);}
}
function writeMeterAt(m,numer,denom){
 const a=firstAttrs(m),t=all(m.node,'attributes').flatMap(x=>all(x,'time')).at(-1)||add(a,'time');
 put(t,'beats',numer);put(t,'beat-type',denom);
 if(t.getAttribute('symbol')&&!(t.getAttribute('symbol')==='common'&&numer===4&&denom===4)&&!(t.getAttribute('symbol')==='cut'&&numer===2&&denom===2))t.removeAttribute('symbol');
}
function applyMeter(score,index,numer,denom,endExclusive=null){
 if(!int(numer,1,32)||![1,2,4,8,16,32,64].includes(denom)||!int(index,0,score.measures.length-1))throw Error('Indicación de compás no admitida.');
 let end=index+1;while(end<score.measures.length&&!score.measures[end].explicitTime)end++;
 if(endExclusive!==null){if(!int(endExclusive,index+1,end))throw Error('Intervalo de compases inválido.');end=endExclusive;}
 const affected=score.measures.slice(index,end).map(m=>({m,expected:numer*4*m.div/denom}));
 for(const {m,expected} of affected){
  planMeterResize(m,expected);
  // A tied written sustain crossing the barline must still sound continuously.
  // Never create a gap under a tie or shorten its existing duration.
  if(!m.partial&&m.expected!==expected&&m.notes.some(n=>!n.rest&&n.at+n.duration===m.expected&&n.ties.includes('start')))throw Error('El compás '+m.number+' termina con una ligadura de unión. Ajusta la ligadura antes de modificar su duración.');
 }
 writeMeterAt(score.measure(index),numer,denom);
 if(end<score.measures.length&&!score.measure(end).explicitTime){const next=score.measure(end);writeMeterAt(next,next.numer,next.denom);}
 for(const {m,expected} of affected)if(expected!==m.total||m.notes.some(n=>fullMeasureRest(m,n)&&n.duration!==expected))resizeMeterTime(m,expected);
}
function applyPitch(n,p){if(!n||n.rest||n.ties.length||!STEPS.includes(p.step)||!int(p.alter,-2,2)||!int(p.octave,0,9)||!int(midiOf(p),21,108))throw Error('Esta nota no se puede cambiar sin revisar sus vínculos en MuseScore.');const x=one(n.node,'pitch'),oct=one(x,'octave');put(x,'step',p.step);let a=one(x,'alter');if(p.alter){if(!a){a=make(x,'alter',p.alter);x.insertBefore(a,oct);}else a.textContent=String(p.alter);}else a?.remove();oct.textContent=String(p.octave);one(n.node,'accidental')?.remove();}
// A keyboard transposition changes only written pitches. Preserve rhythmic
// groups, voice timing, articulations and complete, unambiguous tie chains.
function transposePitchBatch(score,events,delta){
 if(!Number.isInteger(delta)||!delta)return;
 const chosen=new Set(events.filter(({e})=>!e.rest).map(({e})=>e)),starts=new Map(),ends=new Map(),byEvent=new Map(),tl=makeTimeline(score);
 const addAt=(map,key,row)=>{const a=map.get(key)||[];a.push(row);map.set(key,a);};
 const tieKey=(e,beat)=>e.staff+':'+e.voice+':'+e.midi+':'+Math.round(beat*1e7);
 for(const {m,start} of tl.measures)for(const e of m.notes){if(e.rest)continue;const a=start+e.at/m.div,z=a+e.duration/m.div,row={m,e,a,z};byEvent.set(e,row);if(e.ties.includes('stop'))addAt(starts,tieKey(e,a),row);if(e.ties.includes('start'))addAt(ends,tieKey(e,z),row);}
 const previous=new Map(),affected=new Set(),spellings=new Map();
 for(const e of chosen){
  const row=byEvent.get(e);if(!row)throw Error('La selección no pertenece a esta pista.');
  if(e.graceNodes.length)throw Error('La selección contiene adornos vinculados que necesitan revisión individual.');
  if(!int(e.midi+delta,21,108))throw Error('Alguna nota quedaría fuera de las 88 teclas.');
  affected.add(row.m.index);
  for(const [kind,map,at] of [['start',starts,row.z],['stop',ends,row.a]])if(e.ties.includes(kind)){
   const adjacent=map.get(tieKey(e,at))||[];
   if(adjacent.length!==1||!chosen.has(adjacent[0].e))throw Error('Selecciona todas las figuras de la ligadura para cambiar su altura.');
   if(kind==='stop')previous.set(e,adjacent[0].e);
  }
  if(e.group.members.some(n=>n!==e&&!chosen.has(n)&&!n.rest&&n.staff===e.staff&&n.voice===e.voice&&n.midi===e.midi+delta))throw Error('El cambio coincidiría con otra nota del mismo acorde.');
 }
 // A tie keeps the identical written spelling even across an armature change.
 function spelling(e){if(spellings.has(e))return spellings.get(e);let first=e;const seen=new Set();while(previous.has(first)){if(seen.has(first))throw Error('Ligadura no válida.');seen.add(first);first=previous.get(first);}const p=spellings.get(first)||spellMidi(first.midi+delta,byEvent.get(first).m.fifths);spellings.set(first,p);for(const n of seen)spellings.set(n,p);spellings.set(e,p);return p;}
 for(const e of chosen){const p=spelling(e),x=one(e.node,'pitch'),oct=one(x,'octave');put(x,'step',p.step);let a=one(x,'alter');if(p.alter){if(!a){a=make(x,'alter',p.alter);x.insertBefore(a,oct);}else a.textContent=String(p.alter);}else a?.remove();oct.textContent=String(p.octave);one(e.node,'accidental')?.remove();}
 return affected;
}
// Named intervals retain both their diatonic size and chromatic distance.
// Zero-distance diminished seconds are theoretical intervals, not new tones.
const INTERVAL_DEGREES=['Primera','Segunda','Tercera','Cuarta','Quinta','Sexta','Séptima','Octava','Novena','Décima'];
const INTERVAL_QUALITIES={d:'disminuida',m:'menor',M:'mayor',P:'justa',A:'aumentada'};
const INTERVAL_BASE=[0,2,4,5,7,9,11,12,14,16];
const ADD_INTERVALS=Object.freeze(Array.from({length:9},(_,i)=>i+2).flatMap(degree=>{
 const perfect=[4,5,8].includes(degree),qualities=perfect?['d','P','A']:['d','m','M','A'];
 return qualities.map(q=>Object.freeze([degree+q,INTERVAL_DEGREES[degree-1]+' '+INTERVAL_QUALITIES[q],degree,INTERVAL_BASE[degree-1]+({d:perfect?-1:-2,m:-1,M:0,P:0,A:1}[q])]));
}));
function resolveAddInterval(id){
 if(Number.isInteger(id)&&id>=1&&id<=87)return ['semitone',id+' '+(id===1?'semitono':'semitonos'),null,id];
 return ADD_INTERVALS.find(x=>x[0]===id);
}
function intervalPitch(p,direction,interval){
 const size=interval[2],distance=interval[3],index=p.octave*7+STEPS.indexOf(p.step)+direction*(size-1),octave=Math.floor(index/7),stepIndex=((index%7)+7)%7;
 const midi=midiOf(p)+direction*distance,alter=midi-(octave+1)*12-PCS[stepIndex];
 if(!int(midi,21,108))throw Error('Alguna nota quedaría fuera de las 88 teclas.');
 if(!int(octave,0,9)||!int(alter,-2,2))throw Error('El intervalo necesita una alteración superior a doble sostenido o doble bemol. No se ha modificado la partitura.');
 return {step:STEPS[stepIndex],octave,alter};
}
// Add simultaneous chord members without moving or extending original notes.
// Complete, unambiguous ties are copied as one sustained interval.
function addIntervalBatch(score,events,direction,intervalId,marker='data-practica-interval-copy'){
 const interval=resolveAddInterval(intervalId);
 if(![-1,1].includes(direction)||!interval)throw Error('Elige la dirección y el intervalo.');
 if(!interval[3])throw Error('La segunda disminuida equivale a cero semitonos. No se puede añadir una nota al unísono con la original.');
 if(score.kind==='mono-roll'&&!score.polyStaff)throw Error('Esta pista es monofónica; no admite notas simultáneas.');
 const chosen=new Set(events.filter(({e})=>!e.rest).map(({e})=>e)),starts=new Map(),ends=new Map(),rows=new Map(),previous=new Map();
 if(!chosen.size)return new Set();
 const tieKey=(e,beat)=>e.staff+':'+e.voice+':'+e.midi+':'+Math.round(beat*1e7),addAt=(map,key,row)=>{const a=map.get(key)||[];a.push(row);map.set(key,a);};
 for(const {m,start} of makeTimeline(score).measures)for(const e of m.notes){if(e.rest)continue;const a=start+e.at/m.div,z=a+e.duration/m.div,row={m,e,a,z};rows.set(e,row);if(e.ties.includes('stop'))addAt(starts,tieKey(e,a),row);if(e.ties.includes('start'))addAt(ends,tieKey(e,z),row);}
 // Set iteration includes new additions. A selected visible joined bar can
 // therefore carry all its tied continuation figures, but never guess links.
 for(const e of chosen){
  const row=rows.get(e);if(!row)throw Error('La selección no pertenece a esta pista.');
  if(e.graceNodes.length||one(e.node,'time-modification')||all(e.node,'notations').some(n=>kids(n).some(z=>['slur','tuplet','glissando','slide','ornaments','technical'].includes(z.localName))))throw Error('Esta selección contiene adornos, grupos irregulares o vínculos que no se duplican automáticamente.');
  if(interval[2])intervalPitch(e.pitch,direction,interval);else if(!int(e.midi+direction*interval[3],21,108))throw Error('Alguna nota quedaría fuera de las 88 teclas.');
  for(const [kind,map,at] of [['start',starts,row.z],['stop',ends,row.a]])if(e.ties.includes(kind)){
   const adjacent=map.get(tieKey(e,at))||[];
   if(adjacent.length!==1)throw Error('La ligadura original es incompleta o ambigua.');
   if(interval[2]){
    const a=intervalPitch(e.pitch,direction,interval),b=intervalPitch(adjacent[0].e.pitch,direction,interval);
    if(a.step!==b.step||a.octave!==b.octave||a.alter!==b.alter)throw Error('La ligadura original cambia de grafía. Revisa sus notas antes de añadir el intervalo.');
   }else if(kind==='stop')previous.set(e,adjacent[0].e);
   chosen.add(adjacent[0].e);
  }
 }
 const affected=new Set(),planned=new Set(),pitches=new Map();
 function spellingFor(e){
  if(interval[2])return intervalPitch(e.pitch,direction,interval);
  let first=e;const seen=new Set();while(previous.has(first)){if(seen.has(first))throw Error('Ligadura no válida.');seen.add(first);first=previous.get(first);}
  return spellMidi(first.midi+direction*interval[3],rows.get(first).m.fifths);
 }
 for(const e of chosen){
  const {m}=rows.get(e),spelling=spellingFor(e),pitch=midiOf(spelling),key=m.index+':'+e.staff+':'+e.voice+':'+e.at+':'+pitch;
  pitches.set(e,spelling);
  if(planned.has(key)||m.notes.some(n=>!n.rest&&n.staff===e.staff&&n.voice===e.voice&&n.midi===pitch&&n.at<e.at+e.duration&&n.at+n.duration>e.at))throw Error('Ya existe una nota en ese intervalo y voz. No se ha modificado la partitura.');
  planned.add(key);affected.add(m.index);
 }
 for(const e of chosen){
  const {m}=rows.get(e),x=e.node.cloneNode(true),after=e.group.members.at(-1).node.nextElementSibling;
  x.removeAttribute('id');x.removeAttribute('data-practica-last-insert');x.removeAttribute('data-practica-temporary-paste');
  for(const a of ['default-x','default-y','relative-x','relative-y'])x.removeAttribute(a);
  for(const q of kids(x))if(['accidental','beam','lyric','stem','footnote','level'].includes(q.localName))q.remove();
  for(const nt of all(x,'notations')){for(const child of kids(nt))if(!['tied','articulations','dynamics','fermata'].includes(child.localName))child.remove();if(!nt.children.length)nt.remove();}
  if(!one(x,'chord'))add(x,'chord');
  const pitch=one(x,'pitch'),spelling=pitches.get(e),oct=one(pitch,'octave');put(pitch,'step',spelling.step);oct.textContent=String(spelling.octave);let alter=one(pitch,'alter');
  if(spelling.alter){if(!alter){alter=make(pitch,'alter',spelling.alter);pitch.insertBefore(alter,oct);}else alter.textContent=String(spelling.alter);}else alter?.remove();
  for(const node of x.querySelectorAll('[id]'))node.removeAttribute('id');
  x.setAttribute(marker,'1');m.node.insertBefore(x,after);
 }
 return affected;
}
// Keep the existing octave API for earlier callers; octave doubling is now
// one of the explicit additive intervals.
function duplicateOctaveBatch(score,events,delta,marker='data-practica-octave-copy'){
 if(![-12,12].includes(delta))throw Error('Elige subir o bajar una octava.');
 return addIntervalBatch(score,events,Math.sign(delta),'8P',marker);
}
function accidentalPlan(m){const out=[],seen=new Map(),notes=m.notes.filter(n=>!n.rest).sort((a,b)=>a.at-b.at||a.index-b.index);for(let i=0;i<notes.length;){const at=notes[i].at,group=[];while(i<notes.length&&notes[i].at===at)group.push(notes[i++]);const by=new Map();for(const n of group){const p=n.pitch,id=n.staff+':'+p.step+':'+p.octave;const a=by.get(id)||[];a.push(n);by.set(id,a);}for(const [id,ns] of by){const p=ns[0].pitch,prev=seen.has(id)?seen.get(id):altOf(m.fifths,p.step),attacks=ns.filter(n=>!n.ties.includes('stop')),conflict=new Set(ns.map(n=>n.pitch.alter)).size>1,shown=new Set();for(const n of ns){const a=n.pitch.alter,needed=attacks.includes(n)&&(conflict||a!==prev)&&!shown.has(a);if(needed)shown.add(a);out.push({n,acc:needed?ACC[a+2]:null});}if(attacks.length)seen.set(id,conflict?null:attacks[0].pitch.alter);}}
 return out;}
function fixAccidentals(s,from,to=from,onlyStaff=null){for(let i=from;i<=to&&i<s.measures.length;i++)for(const {n,acc} of accidentalPlan(s.measures[i])){if(onlyStaff!==null&&n.staff!==onlyStaff)continue;const prev=one(n.node,'accidental'),courtesy=prev&&['cautionary','editorial','parentheses','bracket'].some(a=>prev.getAttribute(a)==='yes');if(acc){if(!prev)put(n.node,'accidental',acc);else if(prev.textContent.trim()!==acc)prev.textContent=acc;}else if(prev&&!courtesy)prev.remove();}}
function tickShift(m,amount,before){if(!amount)return;const x=make(m.node,amount>0?'forward':'backup');add(x,'duration',Math.abs(amount));m.node.insertBefore(x,before||null);}
function durationSpec(ticks,div){return DURS.find(d=>Math.abs(d[2]*div-ticks)<EPS);}
function setDuration(n,ticks,div){const d=durationSpec(ticks,div);if(!d||!Number.isSafeInteger(ticks)||ticks<1)throw Error('Figura no representable con la resolución original.');put(n.node,'duration',ticks);put(n.node,'type',d[0]);all(n.node,'dot').forEach(x=>x.remove());if(d[1])add(n.node,'dot');one(n.node,'rest')?.removeAttribute('measure');}
function clearBeamHints(m,n){for(const a of m.notes.filter(a=>a.staff===n.staff&&a.voice===n.voice))all(a.node,'beam').forEach(x=>x.remove());}
function overlap(m,n,start,duration,exclude){if(start<0||start+duration>(m.partial?m.total:m.expected))return true;return (m.streams.get(n.staff+':'+n.voice)||[]).some(z=>!exclude.has(z)&&z.at<start+duration&&start<z.at+z.duration);}
// Chord identity is exact: one staff, one attack and one written duration.
// Do not guess whether independent imported voices were intended to merge.
const CREATED_SCORE='practica-created-score-v1',REGROUP_MARK='data-practica-regroup-current';
function createdScore(score){
 return all(one(one(score.doc.documentElement,'identification'),'miscellaneous'),'miscellaneous-field').some(n=>[CREATED_SCORE,'practica-optional-pickup-v1'].includes(n.getAttribute('name'))&&n.textContent.trim()==='1');
}
function simpleChordGroup(g,staff){
 if(!g||!g.members.length||g.members.some((n,i)=>n.rest||n.staff!==staff||n.lock||n.ties.length||n.graceNodes.length||n.voice!==g.lead.voice||n.node.querySelector('stem,beam,notations,lyric,play,listen,notehead,footnote,level')||['attack','release','dynamics','end-dynamics','default-x','default-y','relative-x','relative-y','print-object'].some(k=>n.node.hasAttribute(k))||i>0&&g.members[i-1].node.nextElementSibling!==n.node))return false;
 return g.members.every(n=>(one(n.node,'instrument')?.getAttribute('id')||'')===(one(g.lead.node,'instrument')?.getAttribute('id')||''));
}
function compatibleChordGroups(donor,target,staff,durations,duration){
 if(donor===target||!simpleChordGroup(donor,staff)||!simpleChordGroup(target,staff)||!durations.every(d=>d===duration)||!target.members.every(n=>n.duration===duration))return false;
 if((one(donor.lead.node,'instrument')?.getAttribute('id')||'')!==(one(target.lead.node,'instrument')?.getAttribute('id')||''))return false;
 const effectiveMidi=n=>{const p=one(n.node,'pitch');return p?midiOf({step:str(p,'step'),octave:num(p,'octave'),alter:num(p,'alter',0)}):n.midi;};
 return new Set([...target.members,...donor.members].map(effectiveMidi)).size===target.members.length+donor.members.length;
}
function attachChordGroup(from,donor,to,target,durations){
 const next=donor.members.at(-1).node.nextElementSibling,notes=[...donor.members];
 // Replace the advancing note in its old stream with an exact forward;
 // all following notes, other voices, directions and measure clocks stay put.
 tickShift(from,donor.lead.duration,next);
 for(const n of notes)n.node.remove();
 const after=target.members.at(-1).node.nextElementSibling;
 for(const [i,n] of notes.entries()){
  const ticks=durations[i];if(from.div!==to.div&&Math.abs(n.duration/from.div-ticks/to.div)<EPS)put(n.node,'duration',ticks);else if(ticks!==n.duration)setDuration(n,ticks,to.div);
  put(n.node,'voice',target.lead.voice);if(!one(n.node,'chord'))add(n.node,'chord');
  to.node.insertBefore(n.node,after);
  n.voice=target.lead.voice;n.at=target.at;n.duration=ticks;n.chord=true;n.measure=to.index;n.group=target;target.members.push(n);
 }
 return notes.length;
}
function joinAtDestination(from,to,event,onset,durations,{excludeMarker=null}={}){
 const group=event.group,staff=event.staff,duration=durations[0];
 if(!simpleChordGroup(group,staff)||!durations.every(d=>d===duration))return null;
 const matches=[...new Set(to.notes.filter(n=>!n.rest&&n.staff===staff&&n.at===onset&&n.duration===duration).map(n=>n.group))]
  .filter(target=>compatibleChordGroups(group,target,staff,durations,duration)&&(!excludeMarker||!target.members.some(n=>n.node.hasAttribute(excludeMarker))));
 const inVoice=matches.filter(g=>g.lead.voice===event.voice);
 // A single unambiguous counterpart, or the already-selected voice, can
 // become a chord. Several independent original candidates are left alone.
 const target=inVoice.length===1?inVoice[0]:matches.length===1?matches[0]:null;
 if(!target)return null;
 attachChordGroup(from,group,to,target,durations);
 return kids(to.node).filter(a=>a.localName==='note'&&!one(a,'grace')).indexOf(event.node);
}
// Playback hands are deliberately independent of the written staff and voice.
function barHand(e){return Number(e.node.getAttribute('data-practica-hand'))||e.staff;}
function separatePitch(m,e,voice){
 if(e.group.members.length===1){put(e.node,'voice',voice);return;}
 const x=e.node;deleteNote(m,e);one(x,'chord')?.remove();put(x,'voice',voice);
 const before=beforeRightBarline(m),base=measureCursorBefore(m,before);
 tickShift(m,e.at-base,before);m.node.insertBefore(x,before);tickShift(m,base-e.at-e.duration,before);
}
function voiceId(staff,v){return String((staff-1)*4+v);}
function assignVoices(m,staff){
 const groups=m.groups.filter(g=>g.lead.staff===staff&&!g.lead.rest).sort((a,b)=>a.at-b.at||b.lead.midi-a.lead.midi);
 if(!groups.length||groups.some(g=>g.members.some(e=>e.staff!==staff||e.lock||e.ties.length)))return;
 const rows=groups.map(g=>({g,at:g.at,end:g.at+g.lead.duration,top:Math.max(...g.members.map(e=>e.midi)),fixed:Number(g.members.find(e=>e.node.hasAttribute('data-practica-voice'))?.node.getAttribute('data-practica-voice'))||0}));
 const live=[],graph=new Map(rows.map(r=>[r,[]]));
 for(const r of rows){
  for(let i=live.length-1;i>=0;i--){
   const other=live[i];if(other.end<=r.at){live.splice(i,1);continue;}
   graph.get(r).push(other);graph.get(other).push(r);
  }
  live.push(r);
 }
 // Two-colour each overlapping phrase. Decide orientation from the top line
 // at its first attack, unless the engraver explicitly selected a voice.
 for(const row of rows){
  if(row.side)continue;
  const queue=[row];row.side=1;let flip=null;
  for(const a of queue){
   if(a.fixed){if(flip!==null&&flip!==(a.fixed!==a.side))return;flip=a.fixed!==a.side;}
   for(const b of graph.get(a)){if(b.side===a.side)return;if(!b.side){b.side=3-a.side;queue.push(b);}}
  }
  const pair=queue.slice(0,2);
  if(flip===null)flip=pair.length>1&&pair[0].top<pair[1].top;
  for(const a of queue)a.voice=voiceId(staff,flip?3-a.side:a.side);
 }
 const rests=m.notes.filter(e=>e.staff===staff&&e.rest);
 if(rests.some(e=>!replaceableRest(e)))return;
 for(const e of rests)deleteNote(m,e);
 for(const r of rows)for(const e of r.g.members)put(e.node,'voice',r.voice);
}
function flipStems(score,events){
 const change=new Map();
 for(const e of notationNotes(score,events)){
  const m=score.measure(e.measure),groups=m.groups.filter(g=>g.lead.staff===e.staff&&g.lead.voice===e.voice).sort((a,b)=>a.at-b.at);
  let i=groups.indexOf(e.group),j=i;
  const beam=g=>str(g.lead.node,'beam',''),unit=m.div*4/m.denom*(m.denom>=8&&m.numer>3&&m.numer%3===0?3:1);
  function joined(a,b){
   if(!a||!b||a.lead.rest||b.lead.rest||a.at+a.lead.duration!==b.at)return false;
   if(beam(a)||beam(b))return ['begin','continue'].includes(beam(a))&&['continue','end'].includes(beam(b));
   return a.lead.duration<m.div&&b.lead.duration<m.div&&Math.floor(a.at/unit)===Math.floor(b.at/unit);
  }
  while(joined(groups[i-1],groups[i]))i--;while(joined(groups[j],groups[j+1]))j++;
  const notes=groups.slice(i,j+1).flatMap(g=>g.members);
  const mid=({F4:50,G2:71,C3:60,C4:57})[m.clefs[e.staff-1]]||71;
  const visible=new Set(m.notes.filter(x=>x.staff===e.staff&&!x.rest).map(x=>x.voice));
  const dist=notes.map(n=>n.midi-mid),auto=visible.size>1?(Number(e.voice)%2?'up':'down'):Math.max(...dist)+Math.min(...dist)>=0?'down':'up';
  const next=(str(notes[0].node,'stem','')||auto)==='up'?'down':'up';
  for(const n of notes)if(!['whole','breve','long','maxima'].includes(str(n.node,'type')))change.set(n,next);
 }
 for(const [e,v] of change)put(e.node,'stem',v);
}
function normalizeChordGroups(score,{includeAll=false,marker=null,indices=null}={}){
 if(score.kind==='mono-roll'&&!score.polyStaff)return 0;
 let merged=0;
 for(const m of score.measures){
  if(indices&&!indices.has(m.index))continue;
  const buckets=new Map();
  for(const g of m.groups){const lead=g.lead;if(g.members.some(e=>e.node.hasAttribute("data-practica-voice"))||!simpleChordGroup(g,lead.staff)||!g.members.every(n=>n.duration===lead.duration))continue;
   const id=lead.staff+':'+lead.at+':'+lead.duration,items=buckets.get(id)||[];items.push(g);buckets.set(id,items);
  }
  for(const groups of buckets.values()){
   if(groups.length<2)continue;
   // In an imported score a partially selected chord is already grouped. Never absorb its untouched original voices.
   const marked=g=>!!marker&&g.members.every(n=>n.node.hasAttribute(marker));
   const all=includeAll?groups:groups.filter(marked),untouched=includeAll?[]:groups.filter(g=>!marked(g));
   if(!all.length||untouched.length>1)continue;
   const ordered=all.slice().sort((a,b)=>Number(a.lead.voice)-Number(b.lead.voice)||a.lead.index-b.lead.index),target=untouched[0]||ordered.shift();
   if(!target)continue;
   for(const donor of ordered){
    const duration=target.lead.duration,durations=donor.members.map(n=>n.duration);
    if(compatibleChordGroups(donor,target,target.lead.staff,durations,duration)){attachChordGroup(m,donor,m,target,durations);merged++;}
   }
  }
 }
 return merged;
}
function relocate(m,n,onset,duration=n.duration,{merge=true,excludeMarker=null}={}){if(!n||n.lock||!int(onset,0,m.expected)||!int(duration,1,m.expected))throw Error('Edición temporal no disponible en esta nota.');const g=n.group,move=onset!==n.at;if(move&&g.members.some(x=>x.lock))throw Error('No se mueve un acorde con ligaduras o adornos.');if(duration!==n.duration&&(!durationSpec(duration,m.div)||n.rest&&one(n.node,'rest')?.getAttribute('measure')==='yes'))throw Error('Duración no representable; conserva la figura original.');const lead=g.lead,newLead=n===lead?duration:lead.duration;if(g.members.some(x=>(x===n?duration:x.duration)>newLead))throw Error('Una nota del acorde no puede durar más que su nota inicial.');if(merge&&(move||duration!==n.duration)&&(!m.mono||m.polyStaff)){const joined=joinAtDestination(m,m,n,onset,g.members.map(x=>x===n?duration:x.duration),{excludeMarker});if(joined!==null)return joined;}const rests=n.rest?[]:insertionRests(m,n.staff,n.voice,onset,newLead);const exclude=new Set([...g.members,...rests]);for(const q of g.members){if(overlap(m,q,onset,q===n?duration:q.duration,exclude))throw Error('La edición solaparía otra nota o un silencio de esa voz, o saldría del compás.');}
 if(move||duration!==n.duration)for(const a of g.members)clearBeamHints(m,a);for(const r of rests)consumeInsertionRest(m,r,onset,newLead);const next=g.members.at(-1).node.nextElementSibling;tickShift(m,onset-g.at,lead.node);if(duration!==n.duration)setDuration(n,duration,m.div);tickShift(m,g.at+lead.duration-(onset+newLead),next);}
function deleteNote(m,n){if(!n||n.lock||n.group.members.some(x=>x.lock))throw Error('No se borra una nota vinculada.');const g=n.group;clearBeamHints(m,n);if(g.lead!==n){n.node.remove();return;}const next=g.members.at(-1).node.nextElementSibling;if(g.members.length>1){const nextLead=g.members[1];one(nextLead.node,'chord')?.remove();tickShift(m,n.duration-nextLead.duration,next);}else tickShift(m,n.duration,next);n.node.remove();}
// Batch deletion is a single transaction over the original rhythmic groups.
 // In particular, never serialize/reparse the complete score per selected note.
 // Removing a chord leader promotes the first surviving member and compensates
 // the old cursor once. All other voices and directions keep their exact time.
function deleteNoteBatch(score,events){
 const selected=new Set(events.map(({e})=>e)),affected=new Set(),groups=new Map();
 if(!selected.size)return affected;
 for(const {m,e} of events){
  if(!e||!m||e.measure!==m.index||m.notes[e.index]!==e)throw Error('La selección de notas ya no es válida.');
  if(e.graceNodes?.length)throw Error('Esta nota tiene un adorno de entrada vinculado. Conservamos ambos para no alterar su representación.');
  if(e.lock && e.node.querySelector('glissando,slide,tremolo'))throw Error('La selección incluye un glissando o trémolo vinculado. No se modificará parcialmente.');
  affected.add(m.index);groups.set(e.group,m);
 }
 // Written ties and slurs are paired in the original document. Remove both
 // boundaries of a link affected by a deleted note, leaving unrelated links
 // and the surviving notes untouched. Ambiguous pre-existing links are not
 // silently reconstructed.
 const active=new Map(),edges=[];
 function rememberLink(key,type,tag,e){
  if(type==='start'){const list=active.get(key)||[];list.push({tag,e});active.set(key,list);}
  else if(type==='stop'){const list=active.get(key);if(list?.length){const start=list.shift();edges.push([start,{tag,e}]);if(!list.length)active.delete(key);}}
 }
 for(const m of score.measures)for(const e of [...m.notes].sort((a,b)=>a.at-b.at||a.index-b.index)){
  if(e.rest)continue;
  const tags=[...all(e.node,'tie'),...all(e.node,'notations').flatMap(x=>kids(x).filter(t=>t.localName==='tied'||t.localName==='slur'))];
  for(const tag of tags.sort((a,b)=>Number(a.getAttribute('type')==='start')-Number(b.getAttribute('type')==='start'))){
   const kind=tag.localName,type=tag.getAttribute('type'),number=tag.getAttribute('number')||'1';
   const key=kind==='slur'?'slur:'+number:kind+':'+e.staff+':'+e.voice+':'+e.midi+':'+number;
   rememberLink(key,type,tag,e);
  }
 }
 for(const [a,b] of edges)if(selected.has(a.e)||selected.has(b.e)){
  for(const x of [a,b])if(!selected.has(x.e)){const parent=x.tag.parentElement;x.tag.remove();if(parent?.localName==='notations'&&!parent.children.length)parent.remove();affected.add(x.e.measure);}
 }
 const beamStreams=new Map();
 for(const [g,m] of groups){
  const remaining=g.members.filter(e=>!selected.has(e));
  // Capture the anchor before any selected nodes disappear.
  const next=g.members.at(-1).node.nextElementSibling;
  const rhythmic=g.members.some(e=>one(e.node,'time-modification')||e.node.querySelector('tuplet'));
  let keepRest=null;
  if(selected.has(g.lead)){
   const leader=remaining.reduce((best,e)=>!best||e.duration>best.duration?e:best,null);
   if(leader){if(rhythmic&&g.lead.duration!==leader.duration)throw Error('Selecciona el acorde completo para conservar el grupo irregular.');if(leader!==remaining[0])m.node.insertBefore(leader.node,remaining[0].node);one(leader.node,'chord')?.remove();if(rhythmic){for(const tuplet of g.lead.node.querySelectorAll('notations > tuplet')){const nt=one(leader.node,'notations')||add(leader.node,'notations');if(!all(nt,'tuplet').some(x=>x.getAttribute('type')===tuplet.getAttribute('type')&&(x.getAttribute('number')||'1')===(tuplet.getAttribute('number')||'1')))nt.append(tuplet.cloneNode(true));}}tickShift(m,g.lead.duration-leader.duration,next);}
   else if(rhythmic){keepRest=g.lead;const node=keepRest.node;for(const x of kids(node))if(!['duration','voice','type','dot','time-modification','staff','notations'].includes(x.localName))x.remove();for(const nt of all(node,'notations')){for(const x of kids(nt))if(x.localName!=='tuplet')x.remove();if(!nt.children.length)nt.remove();}for(const a of ['attack','release','dynamics','end-dynamics','print-object','id'])node.removeAttribute(a);add(node,'rest');}
   else tickShift(m,g.lead.duration,next);
  }
  for(const e of g.members)if(selected.has(e)){const key=m.index+':'+e.staff+':'+e.voice;if(!beamStreams.has(key))beamStreams.set(key,{m,e});if(e!==keepRest)e.node.remove();}
 }
 for(const {m,e} of beamStreams.values())clearBeamHints(m,e);
 return affected;
}
// Editing a piano-roll gap may land on written MusicXML rests, which are
// intentionally not shown as bars. Replace only the interval covered by the
// new note, preserving the original cursor, all other voices and directions.
function replaceableRest(n){return n.rest&&!n.lock&&n.group.members.length===1&&!n.node.querySelector('notations,lyric,play,listen,footnote,level');}
function insertionRests(m,staff,voice,onset,duration,rest=false){
 const written=m.streams.get(staff+':'+voice)||[];
 return written.filter(n=>replaceableRest(n)&&(!rest||fullMeasureRest(m,n))&&n.at<onset+duration&&onset<n.at+n.duration);
}
function restFragment(m,original,ticks,before){
 const figures=DURS.map(d=>d[2]*m.div).filter(d=>Number.isSafeInteger(d)&&d>0).sort((a,b)=>b-a);
 let remaining=ticks;
 while(remaining>0){
  const len=figures.find(d=>d<=remaining);
  if(!len){tickShift(m,remaining,before);break;}
  const x=original.node.cloneNode(true);x.removeAttribute('id');x.removeAttribute('data-practica-last-insert');x.removeAttribute('data-practica-temporary-paste');setDuration({node:x},len,m.div);m.node.insertBefore(x,before);remaining-=len;
 }
}
function consumeInsertionRest(m,n,onset,duration){
 const before=n.node,lo=Math.max(n.at,onset),hi=Math.min(n.at+n.duration,onset+duration);
 restFragment(m,n,lo-n.at,before);tickShift(m,hi-lo,before);restFragment(m,n,n.at+n.duration-hi,before);n.node.remove();
}
function addNote(m,{midi,rest=false,staff,voice,onset,duration,spelling,dynamics}){
 if(!int(staff,1,2)||!/^\d{1,4}$/.test(String(voice))||!int(onset,0,m.expected)||!int(duration,1,m.expected)||!durationSpec(duration,m.div))throw Error('Completa pentagrama, voz, tiempo y figura.');voice=String(voice);
 const id=staff+':'+voice,existing=(m.streams.get(id)||[]),group=existing.find(n=>n.at===onset&&!n.rest)?.group;
 if(m.mono&&(staff!==1||!m.polyStaff&&voice!==m.monoVoice))throw Error('Solo se admite una voz.');
 const isChord=(!m.mono||m.polyStaff)&&!rest&&group&&duration===group.lead.duration&&group.members.every(n=>n.duration===duration)&&!group.members.some(n=>n.lock)&&!group.members.some(n=>n.staff===staff&&n.midi===midi);
 const rests=insertionRests(m,staff,voice,onset,duration,rest);
 if(!isChord&&overlap(m,{staff,voice},onset,duration,new Set(rests)))throw Error('La nueva nota coincide con otra nota o un silencio protegido de esa voz, o no cabe en el compás.');
 const after=isChord?group.members.at(-1).node.nextElementSibling:all(m.node,'barline').find(b=>(b.getAttribute('location')||'right')==='right')||null;
 const x=make(m.node,'note');if(!rest&&dynamics!=null)x.setAttribute('dynamics',dynamics);if(isChord)add(x,'chord');if(rest)add(x,'rest');else{const p=spelling||spellMidi(midi,m.fifths);if(midiOf(p)!==midi)throw Error('La escritura no coincide con la tecla elegida.');const q=add(x,'pitch');add(q,'step',p.step);if(p.alter)add(q,'alter',p.alter);add(q,'octave',p.octave);}setDuration({node:x},duration,m.div);const voiceNode=make(x,'voice',voice);x.insertBefore(voiceNode,one(x,'type'));add(x,'staff',staff);
 if(!isChord){for(const r of rests)consumeInsertionRest(m,r,onset,duration);tickShift(m,onset-m.cursor,after);}m.node.insertBefore(x,after);if(!isChord)tickShift(m,m.cursor-(onset+duration),after);return kids(m.node).filter(a=>a.localName==='note'&&!one(a,'grace')).indexOf(x);
}
// Notation-only tools. Preserve the written events and their exact attacks,
// durations, voice, staff and spelling. Directions use standard MusicXML.
const NOTATION_DYNAMICS=['pppp','ppp','pp','p','mp','mf','f','ff','fff','ffff','sfz','fp'];
function notationNotes(score,events){
 const out=[...new Set(events.map(a=>a.e||a))];
 if(!out.length||out.some(e=>!e||e.rest||score.measure(e.measure)?.notes[e.index]!==e))throw Error('Selecciona notas de la partitura.');
 return out.sort((a,b)=>a.measure-b.measure||a.at-b.at||a.index-b.index);
}
function notationMarks(e,kind){
 return all(e.node,'notations').flatMap(nt=>all(nt,'articulations').flatMap(a=>all(a,kind)));
}
function applyArticulation(score,events,kind){
 if(!['staccato','tenuto','accent'].includes(kind))throw Error('Articulación no admitida.');
 const groups=[...new Set(notationNotes(score,events).map(n=>n.group))],marks=groups.map(g=>g.members.flatMap(n=>notationMarks(n,kind))),remove=marks.every(a=>a.length);
 for(let i=0;i<groups.length;i++){
  if(remove){for(const x of marks[i]){const art=x.parentElement,nt=art.parentElement;x.remove();if(!art.children.length)art.remove();if(!nt.children.length)nt.remove();}}
  else if(!marks[i].length){const lead=groups[i].lead,nt=one(lead.node,'notations')||add(lead.node,'notations'),art=one(nt,'articulations')||add(nt,'articulations');add(art,kind);}
 }
}
function nextNotationNumber(score,tag){
 const numbers=new Set([...score.part.querySelectorAll(tag)].map(n=>Number(n.getAttribute('number')||1)));
 const value=Array.from({length:16},(_,i)=>i+1).find(n=>!numbers.has(n));if(!value)throw Error('No hay un número de vínculo disponible; conserva las marcas originales.');
 return String(value);
}
function applySlur(score,events){
 const selected=notationNotes(score,events),first=selected[0],last=selected.at(-1);
 if(first===last||first.measure===last.measure&&first.at===last.at)throw Error('Selecciona al menos dos ataques distintos.');
 if(selected.some(e=>e.staff!==first.staff||e.voice!==first.voice))throw Error('La ligadura de expresión debe unir notas de la misma voz y pentagrama.');
 const starts=all(first.node,'notations').flatMap(a=>all(a,'slur')).filter(x=>x.getAttribute('type')==='start');
 const stops=all(last.node,'notations').flatMap(a=>all(a,'slur')).filter(x=>x.getAttribute('type')==='stop');
 const pair=starts.find(a=>{const number=a.getAttribute('number')||'1';if(!stops.some(b=>(b.getAttribute('number')||'1')===number))return false;
  return !score.measures.slice(first.measure,last.measure+1).some(m=>m.notes.some(e=>e!==first&&e!==last&&e.staff===first.staff&&e.voice===first.voice&&(e.measure>first.measure||e.at>=first.at)&&(e.measure<last.measure||e.at<=last.at)&&all(e.node,'notations').some(nt=>all(nt,'slur').some(t=>(t.getAttribute('number')||'1')===number))));});
 if(pair){const number=pair.getAttribute('number')||'1',matching=stops.find(b=>(b.getAttribute('number')||'1')===number);for(const x of [pair,matching]){const nt=x.parentElement;x.remove();if(!nt.children.length)nt.remove();}return;}
 const number=nextNotationNumber(score,'slur');
 for(const [e,type] of [[first,'start'],[last,'stop']]){const nt=one(e.node,'notations')||add(e.node,'notations'),sl=add(nt,'slur');sl.setAttribute('number',number);sl.setAttribute('type',type);}
}
function directionEntries(m){
 let at=0;const out=[];
 for(const node of kids(m.node)){
  if(node.localName==='direction')out.push({node,tick:at+num(node,'offset',0),staff:num(node,'staff',1),voice:str(node,'voice','')});
  else if(node.localName==='note'&&!one(node,'grace')&&!one(node,'chord'))at+=num(node,'duration');
  else if(node.localName==='forward')at+=num(node,'duration');
  else if(node.localName==='backup')at-=num(node,'duration');
 }
 return out;
}
function notationDirection(m,tick,staff){
 if(!Number.isSafeInteger(tick)||tick<0||tick>(m.partial?m.total:m.expected)||!int(staff,1,m.mono?1:2))throw Error('La marca no cabe en este compás.');
 const node=make(m.node,'direction');node.setAttribute('placement','below');
 const dt=add(node,'direction-type');if(tick){const off=add(node,'offset',tick);off.setAttribute('sound','yes');}add(node,'staff',staff);
 const after=kids(m.node).find(x=>['note','backup','forward'].includes(x.localName)||x.localName==='barline'&&x.getAttribute('location')!=='left');
 m.node.insertBefore(node,after||null);return {node,dt};
}
function applyDynamic(score,event,tone){
 const e=notationNotes(score,[event])[0],m=score.measure(e.measure);
 if(!NOTATION_DYNAMICS.includes(tone))throw Error('Matiz no admitido.');
 const existing=directionEntries(m).filter(d=>d.tick===e.at&&d.staff===e.staff&&!d.voice).flatMap(d=>all(d.node,'direction-type').flatMap(dt=>all(dt,'dynamics').map(dyn=>({dyn,node:d.node}))));
 if(existing.length>1)throw Error('Hay varios matices originales en este punto. Se conservan sin cambios.');
 if(existing.length){const {dyn,node}=existing[0];if(kids(dyn).length!==1||!NOTATION_DYNAMICS.includes(kids(dyn)[0].localName))throw Error('El matiz original contiene una indicación especial. Se conserva.');
  if(kids(dyn)[0].localName!==tone){kids(dyn)[0].remove();add(dyn,tone);const sound=one(node,'sound');if(sound?.hasAttribute('dynamics'))sound.removeAttribute('dynamics');}return;}
 const {dt}=notationDirection(m,e.at,e.staff);add(add(dt,'dynamics'),tone);
}
// MuseScore imports wedges at the XML cursor, not the positive direction
// offset. Place both endpoints at their actual musical time, never inside
// a chord's member sequence. A forward/backup pair is only needed if the
// chosen point lies inside a cursor skip or a longer overlapping voice.
function wedgeAtCursor(m,tick,staff,type,number){
 const nodes=kids(m.node),last=beforeRightBarline(m);let cursor=0,before=null,found=false;
 for(const x of nodes){
  if(x===last)break;
  const name=x.localName;
  if(['note','forward','backup'].includes(name)){
   if(cursor===tick&&!(name==='note'&&one(x,'chord'))){before=x;found=true;break;}
   if(name==='note'&&!one(x,'chord')&&!one(x,'grace'))cursor+=num(x,'duration');
   else if(name==='forward')cursor+=num(x,'duration');
   else if(name==='backup')cursor-=num(x,'duration');
  }
 }
 if(!found&&cursor===tick){before=last;found=true;}
 const direction=make(m.node,'direction');direction.setAttribute('placement','below');
 const w=add(add(direction,'direction-type'),'wedge');w.setAttribute('type',type);w.setAttribute('number',number);add(direction,'staff',staff);
 if(!found){
  before=nodes.find(x=>['note','forward','backup'].includes(x.localName))||last;
  const base=measureCursorBefore(m,before);
  tickShift(m,tick-base,before);m.node.insertBefore(direction,before||null);tickShift(m,base-tick,before);
 }else m.node.insertBefore(direction,before||null);
}
function applyHairpin(score,start,end,staff,kind,notes=null){
 if(!['crescendo','diminuendo'].includes(kind)||!int(start,0,score.measures.length-1)||!int(end,start,score.measures.length-1))throw Error('Selecciona un intervalo de compases.');
 const timeline=makeTimeline(score),a=timeline.measures[start],z=timeline.measures[end],pending=new Map(),spans=[];
 const from=notes?notes[0]:a.start,to=notes?notes[1]:z.end;
 if(!(to>from+EPS)||from<a.start-EPS||to>z.end+EPS)throw Error('Selecciona una duración válida.');
 const entries=timeline.measures.flatMap(({m,start})=>directionEntries(m).filter(d=>d.staff===staff).flatMap(d=>all(d.node,'direction-type').flatMap(dt=>all(dt,'wedge').map(w=>({w,beat:start+d.tick/m.div}))))).sort((a,b)=>a.beat-b.beat||Number(a.w.getAttribute('type')!=='stop')-Number(b.w.getAttribute('type')!=='stop'));
 for(const {w,beat} of entries){
  const type=w.getAttribute('type'),id=w.getAttribute('number')||'1';
  if(type==='crescendo'||type==='diminuendo'){if(pending.has(id))throw Error('Existen reguladores originales ambiguos. Se conservan.');pending.set(id,{beat});}
  else if(type==='stop'){if(!pending.has(id))throw Error('Existe un regulador original sin inicio claro. Se conserva.');spans.push([pending.get(id).beat,beat]);pending.delete(id);}
  else if(type!=='continue')throw Error('Existe un regulador original especial. Se conserva.');
 }
 if(pending.size)throw Error('Existe un regulador original sin final claro. Se conserva.');
 if(spans.some(([lo,hi])=>lo<to-EPS&&hi>from+EPS))throw Error('El intervalo ya contiene un regulador. No se altera la expresión original.');
 const number=nextNotationNumber(score,'wedge');
 for(const [span,beat,type] of [[a,from,kind],[z,to,'stop']]){
  const tick=Math.round((beat-span.start)*span.m.div);
  wedgeAtCursor(span.m,tick,staff,type,number);
 }
}
function applyNoteHairpin(score,events,kind){
 const selected=notationNotes(score,events),staff=selected[0].staff;
 if(selected.some(e=>e.staff!==staff))throw Error('Selecciona notas de un mismo pentagrama para el regulador.');
 const t=makeTimeline(score),start=Math.min(...selected.map(e=>t.measures[e.measure].start+e.at/t.measures[e.measure].m.div)),end=Math.max(...selected.map(e=>t.measures[e.measure].start+(e.at+e.duration)/t.measures[e.measure].m.div));
 return applyHairpin(score,selected[0].measure,selected.at(-1).measure,staff,kind,[start,end]);
}
// Removal is explicit, scoped to the written selection and never deletes notes.
// Inventory complete, unambiguous spans before offering them: a start/stop
// pair can cross a measure or staff, and a numbered mark can be reused later.
function notationRemovalMarks(score,{events=[],range=null,staff=1}={}){
 if(!score.part.querySelector('slur,tie,tied,dynamics,wedge,articulations,note[dynamics]'))return [];
 const timeline=makeTimeline(score),chosen=new Set(events.map(a=>a.e||a).filter(e=>e&&!e.rest));
 const attack=e=>timeline.measures[e.measure].start+e.at/score.measure(e.measure).div;
 const end=e=>attack(e)+e.duration/score.measure(e.measure).div;
 const at=(m,b)=>'c. '+m.number+' · t. '+Number((1+(b-timeline.measures[m.index].start)).toFixed(3));
 const noteLabel=e=>at(score.measure(e.measure),attack(e));
 const out=[],queue=new Map(),addMark=(kind,label,refs,details={})=>out.push({id:kind+':'+out.length,kind,label,refs,...details});
 const chosenBeats=new Map(),addBeat=(k,b)=>{if(!chosenBeats.has(k))chosenBeats.set(k,[]);chosenBeats.get(k).push(b);};
 if(!range)for(const e of chosen){const b=attack(e);for(const k of ['*:*',e.staff+':*','*:'+e.voice,e.staff+':'+e.voice])addBeat(k,b);}
 for(const rows of chosenBeats.values())rows.sort((a,b)=>a-b);
 const lo=range?timeline.measures[range[0]]?.start:null,hi=range?timeline.measures[range[1]]?.end:null;
 const matches=(a,b,s,v=null)=>{
  if(range)return (s===null||s===staff)&&Number.isFinite(lo)&&Number.isFinite(hi)&&a<hi-EPS&&b>=lo-EPS;
  const rows=chosenBeats.get((s??'*')+':'+(v||'*'));if(!rows)return false;let l=0,r=rows.length;while(l<r){const i=(l+r)>>>1;if(rows[i]<a-EPS)l=i+1;else r=i;}return l<rows.length&&rows[l]<=b+EPS;
 };
 const dynamics=(container,label,details)=>{const dyn=kids(container).map(x=>x.localName==='other-dynamics'?x.textContent.trim():x.localName).filter(Boolean).join(' ');if(dyn)addMark('dynamic','Matiz '+dyn+' · '+label,[container],details);};
 // Scan each event in musical time, independent of backup order in MusicXML.
 const notes=timeline.measures.flatMap(({m})=>m.notes.filter(e=>!e.rest)).sort((a,b)=>attack(a)-attack(b)||a.index-b.index);
 const spans=[],wedges=[];
 for(const e of notes){
  const n=e.node;
  for(const nt of all(n,'notations')){
   for(const sl of all(nt,'slur'))spans.push({node:sl,e,beat:attack(e),type:sl.getAttribute('type'),id:sl.getAttribute('number')||'1'});
   if(range?matches(attack(e),attack(e),e.staff,e.voice):chosen.has(e))for(const dyn of all(nt,'dynamics'))dynamics(dyn,noteLabel(e),{note:true});
  }
  // An articulation on any of the chord members belongs to that attack.
  if(e===e.group.lead&&(range?matches(attack(e),attack(e),e.staff,e.voice):e.group.members.some(v=>chosen.has(v)))){
   for(const [kind,name] of [['staccato','Staccato'],['tenuto','Tenuto'],['accent','Acento']]){
    const refs=e.group.members.flatMap(v=>notationMarks(v,kind));if(refs.length)addMark('articulation',name+' · '+noteLabel(e),refs);
   }
  }
  if((range?matches(attack(e),attack(e),e.staff,e.voice):chosen.has(e))&&n.hasAttribute('dynamics'))addMark('note-dynamics','Intensidad de nota · '+noteLabel(e),[],{attributeNode:n});
 }
 // A legal number identifies only one *active* slur; do not guess if the
 // source reused it simultaneously. Preserve any malformed mark untouched.
 for(const row of spans.sort((a,b)=>a.beat-b.beat||Number(a.type!=='stop')-Number(b.type!=='stop'))){
  const prev=queue.get(row.id);
  if(row.type==='start'){queue.set(row.id,prev?{ambiguous:true}:{row,refs:[row.node]});}
  else if(row.type==='continue'&&prev&&!prev.ambiguous)prev.refs.push(row.node);
  else if(row.type==='stop'){
   queue.delete(row.id);if(!prev||prev.ambiguous)continue;const first=prev.row,last=row;
   if(last.beat<=first.beat+EPS)continue;
   const s=first.e.staff===last.e.staff?first.e.staff:null,v=first.e.voice===last.e.voice?first.e.voice:null;
   if(chosen.has(first.e)||chosen.has(last.e)||matches(first.beat,last.beat,s,v))addMark('slur','Ligadura de expresión · '+noteLabel(first.e)+' → '+noteLabel(last.e),[...prev.refs,last.node]);
  }
 }
 // Union ties consist of mirrored sound and engraving endpoints on two
 // adjacent events of exactly the same written pitch, instrument and voice.
 // Remove only one link of a chain, preserving the other attacks and ties.
 queue.clear();
 for(const e of notes){
  const key=[e.staff,e.voice,e.pitch.step,e.pitch.alter,e.pitch.octave,one(e.node,'instrument')?.getAttribute('id')||''].join(':');
  const endpoints=type=>[...all(e.node,'tie').filter(n=>n.getAttribute('type')===type),...all(e.node,'notations').flatMap(nt=>all(nt,'tied').filter(n=>n.getAttribute('type')===type))];
  const valid=refs=>refs.length>0&&refs.length<=2&&new Set(refs.map(n=>n.localName)).size===refs.length&&refs.every(n=>!n.hasAttribute('time-only'));
  const tiedNumber=refs=>refs.find(n=>n.localName==='tied')?.getAttribute('number')||'1';
  const from=queue.get(key),stop=endpoints('stop'),start=endpoints('start');
  if(from&&valid(stop)&&valid(from.refs)&&Math.abs(end(from.e)-attack(e))<EPS&&tiedNumber(from.refs)===tiedNumber(stop)&&(chosen.has(from.e)||chosen.has(e)||range&&matches(attack(from.e),attack(e),e.staff,e.voice)))addMark('tie','Ligadura de unión · '+noteLabel(from.e)+' → '+noteLabel(e),[...from.refs,...stop]);
  queue.delete(key);
  if(valid(start)&&!e.ties.some(t=>!['start','stop'].includes(t)))queue.set(key,{e,refs:start});
 }
 for(const {m,start} of timeline.measures)for(const d of directionEntries(m)){
  const beat=start+d.tick/m.div;
  for(const dt of all(d.node,'direction-type')){
   if(matches(beat,beat,d.staff,d.voice||null))for(const dyn of all(dt,'dynamics'))dynamics(dyn,at(m,beat),{direction:d.node});
   for(const w of all(dt,'wedge'))wedges.push({node:w,direction:d.node,beat,m,staff:d.staff,voice:d.voice,type:w.getAttribute('type'),id:d.staff+':'+(w.getAttribute('number')||'1')});
  }
 }
 queue.clear();
 for(const w of wedges.sort((a,b)=>a.beat-b.beat||Number(a.type!=='stop')-Number(b.type!=='stop'))){
  const prev=queue.get(w.id);
  if(w.type==='crescendo'||w.type==='diminuendo')queue.set(w.id,prev?{ambiguous:true}:{row:w,refs:[w.node]});
  else if(w.type==='continue'&&prev&&!prev.ambiguous)prev.refs.push(w.node);
  else if(w.type==='stop'){
   queue.delete(w.id);if(!prev||prev.ambiguous||w.beat<=prev.row.beat+EPS)continue;
   const a=prev.row,v=a.voice===w.voice?a.voice:null;
   if(matches(a.beat,w.beat,w.staff,v))addMark('wedge',(a.type==='crescendo'?'Crescendo':'Diminuendo')+' · '+at(a.m,a.beat)+' → '+at(w.m,w.beat),[...prev.refs,w.node]);
  }
 }
 return out;
}
function removeNotationMark(score,id,scope){
 const target=notationRemovalMarks(score,scope).find(x=>x.id===id);if(!target)throw Error('La marca seleccionada ya no está disponible.');
 const prune=node=>{if(!node?.parentNode)return;const parent=node.parentElement;node.remove();if(['articulations','notations','direction-type'].includes(parent?.localName)&&!kids(parent).length)prune(parent);};
 const directions=new Set();
 for(const x of target.refs){const d=x.closest('direction');if(d)directions.add(d);prune(x);}
 if(target.attributeNode)target.attributeNode.removeAttribute('dynamics');
 for(const d of directions){
  // If this visual dynamic was the last one in its direction, remove its
  // playback dynamics attribute too, but preserve tempo, pedal, words etc.
  if(target.kind==='dynamic'&&!d.querySelector('direction-type > dynamics'))for(const so of all(d,'sound')){so.removeAttribute('dynamics');if(!so.attributes.length&&!kids(so).length)so.remove();}
  // MusicXML directions require a direction-type; sound-only content must
  // survive as a measure-level sound with its original effective offset.
  if(!all(d,'direction-type').length){
   const sounds=all(d,'sound'),meaningful=kids(d).some(x=>!['offset','staff','voice','sound'].includes(x.localName));
   if(meaningful){const dt=make(d,'direction-type');add(dt,'words','');d.prepend(dt);continue;}
   for(const so of sounds){const off=one(d,'offset');if(off&&!one(so,'offset'))so.append(off.cloneNode(true));d.parentNode.insertBefore(so,d);}
   d.remove();
  }
 }
}
function writtenBoundaryMarks(source,boundary){
 const d=typeof source==='string'?parseDoc(source):source,parts=all(d.documentElement,'part'),count=all(parts[0],'measure').length;
 if(!int(boundary,0,count))return [];
 const marks=[];
 const sides=parts.flatMap(p=>{const ms=all(p,'measure');return [[ms[boundary-1],'right'],[ms[boundary],'left']].filter(([m])=>m);});
 if(sides.some(([m,loc])=>all(m,'barline').some(b=>(b.getAttribute('location')||'right')===loc&&str(b,'bar-style')==='light-light')))marks.push({kind:'remove-double-bar',label:'Barra doble'});
 if(boundary>0&&boundary<count)for(const [attr,kind,label] of [['new-system','remove-system-break','Salto de sistema'],['new-page','remove-page-break','Salto de página']])if(parts.some(p=>all(all(p,'measure')[boundary],'print').some(x=>x.getAttribute(attr)==='yes')))marks.push({kind,label});
 return marks;
}

function editWrittenBoundary(xml,{kind,boundary,atDisplayedStart=false}={}){
 const doc=parseDoc(xml),parts=all(doc.documentElement,'part'),count=all(parts[0],'measure').length;
 if(!parts.length||parts.some(part=>all(part,'measure').length!==count)||!int(boundary,0,count)||atDisplayedStart&&boundary>=count)throw Error('Selecciona una barra de compás válida y sincronizada.');
 if(['system-break','page-break'].includes(kind)&&(boundary===0||boundary===count))throw Error('El salto debe separar dos compases.');
 if(!['double-bar','system-break','page-break','remove-double-bar','remove-system-break','remove-page-break'].includes(kind))throw Error('Marca estructural no admitida.');
 if(kind.startsWith('remove-')){
  if(!writtenBoundaryMarks(doc,boundary).some(m=>m.kind===kind))throw Error('La marca ya no existe en esta barra.');
  for(const part of parts){const measures=all(part,'measure');
   if(kind==='remove-double-bar'){
    for(const [m,location] of [[measures[boundary-1],'right'],[measures[boundary],'left']])if(m)for(const b of all(m,'barline'))if((b.getAttribute('location')||'right')===location&&str(b,'bar-style')==='light-light'){one(b,'bar-style').remove();if(!kids(b).length)b.remove();}
   }else{const attr=kind==='remove-page-break'?'new-page':'new-system';for(const p of all(measures[boundary],'print')){p.removeAttribute(attr);if(!p.attributes.length&&!kids(p).length)p.remove();}}
  }
  return new XMLSerializer().serializeToString(doc);
 }
 for(const part of parts){
  const measures=all(part,'measure');
  if(kind==='system-break'||kind==='page-break'){
   const m=measures[boundary];let p=one(m,'print');
   if(!p){p=make(m,'print');m.insertBefore(p,m.firstElementChild||null);}
   if(kind==='page-break'){p.setAttribute('new-page','yes');p.removeAttribute('new-system');}
   else if(p.getAttribute('new-page')!=='yes')p.setAttribute('new-system','yes');
  }else{
   const m=measures[atDisplayedStart?boundary:Math.max(0,boundary-1)],location=boundary===0||atDisplayedStart?'left':'right';
   let b=all(m,'barline').find(e=>(e.getAttribute('location')||'right')===location);
   if(b&&(b.querySelector('repeat,ending,segno,coda,fermata')||kids(b).some(x=>x.localName!=='bar-style')||!['','regular','light-light'].includes(str(b,'bar-style',''))))throw Error('Esta barra contiene signos originales que se conservarán.');
   if(!b){b=make(m,'barline');b.setAttribute('location',location);if(location==='left')m.insertBefore(b,kids(m).find(e=>!['print','attributes','grouping','link','bookmark'].includes(e.localName))||null);else m.append(b);}
   put(b,'bar-style','light-light');
  }
 }
 if(kind==='page-break'){
  const root=doc.documentElement;
  let id=one(root,'identification');if(!id){id=make(root,'identification');root.insertBefore(id,kids(root).find(x=>['defaults','credit','part-list'].includes(x.localName))||null);}
  const misc=one(id,'miscellaneous')||add(id,'miscellaneous');
  if(!all(misc,'miscellaneous-field').some(e=>e.getAttribute('name')==='practica-auto-page-fill-v1')){const field=add(misc,'miscellaneous-field','1');field.setAttribute('name','practica-auto-page-fill-v1');}
 }
 return new XMLSerializer().serializeToString(doc);
}
// Exact MusicXML tuplets: written figure and physical time are independent.
const TUPLET_RATIOS={'3:2':[3,2],'5:4':[5,4],'7:4':[7,4]};
function tupletSpec(m,ratio,written){
 const pair=TUPLET_RATIOS[ratio],figure=durationSpec(written,m.div);
 if(!pair||!figure||!Number.isSafeInteger(written)||written<1)throw Error('Selecciona una figura válida para el grupo irregular.');
 const [actual,normal]=pair,ticks=written*normal/actual;
 if(!Number.isSafeInteger(ticks)||ticks<1)throw Error('La resolución no permite este grupo exacto; no se redondeará.');
 return {actual,normal,ticks,figure,written,span:ticks*actual};
}
function writeTuplet(n,spec,number,position){
 const x=n.node||n;put(x,'duration',spec.ticks);put(x,'type',spec.figure[0]);all(x,'dot').forEach(z=>z.remove());if(spec.figure[1])add(x,'dot');
 const tm=add(x,'time-modification');add(tm,'actual-notes',spec.actual);add(tm,'normal-notes',spec.normal);add(tm,'normal-type',spec.figure[0]);if(spec.figure[1])add(tm,'normal-dot');
 if(position===0||position===spec.actual-1){const nt=one(x,'notations')||add(x,'notations'),t=add(nt,'tuplet');t.setAttribute('number',String(number));t.setAttribute('type',position===0?'start':'stop');if(position===0)t.setAttribute('bracket','yes');}
}
function freeTupletNumber(m){
 const used=new Set(m.notes.flatMap(n=>all(n.node,'notations').flatMap(x=>all(x,'tuplet'))).map(t=>Number(t.getAttribute('number')||1)));
 for(let i=1;i<=16;i++)if(!used.has(i))return i;
 throw Error('Demasiados grupos irregulares en el compás.');
}
function addTuplet(m,{staff,voice,onset,ratio,written,slots}){
 const spec=tupletSpec(m,ratio,written),number=freeTupletNumber(m);voice=String(voice);
 if(!int(staff,1,m.mono?1:2)||!/^[0-9]{1,4}$/.test(voice)||(m.mono&&!m.polyStaff&&m.monoVoice&&voice!==String(m.monoVoice))||!int(onset,0,m.expected)||!Array.isArray(slots)||slots.length!==spec.actual||!slots.every(p=>p===null||int(p,21,108)))throw Error('Completa cada posición del grupo con una nota o un silencio.');
 const existing=m.streams.get(staff+':'+voice)||[];
 const fullRest=existing.length===1&&existing[0].rest&&one(existing[0].node,'rest')?.getAttribute('measure')==='yes'&&existing[0].at===0&&existing[0].duration===m.expected&&!existing[0].lock?existing[0]:null;
 if(overlap(m,{staff,voice},onset,spec.span,new Set(fullRest?[fullRest]:[])))throw Error('El grupo completo debe caber en el tiempo libre del compás y de la voz.');
 if(fullRest)deleteNote(m,fullRest);
 const after=all(m.node,'barline').find(b=>(b.getAttribute('location')||'right')==='right')||null;
 tickShift(m,onset-m.cursor,after);
 let first;
 slots.forEach((p,i)=>{const x=make(m.node,'note');if(p===null)add(x,'rest');else{const a=spellMidi(p,m.fifths),q=add(x,'pitch');add(q,'step',a.step);if(a.alter)add(q,'alter',a.alter);add(q,'octave',a.octave);}add(x,'voice',voice);add(x,'staff',staff);writeTuplet(x,spec,number,i);m.node.insertBefore(x,after);first??=x;});
 tickShift(m,m.cursor-(onset+spec.span),after);return kids(m.node).filter(x=>x.localName==='note'&&!one(x,'grace')).indexOf(first);
}
function convertTuplet(m,indices,ratio){
 const pair=TUPLET_RATIOS[ratio],notes=[...new Set(indices)].map(i=>m.notes[i]).sort((a,b)=>(a?.at??0)-(b?.at??0));
 if(!pair||notes.length!==pair[0]||notes.some(n=>!n||n.lock||n.group.members.length!==1||n.staff!==notes[0].staff||n.voice!==notes[0].voice||n.duration!==notes[0].duration||one(n.node,'rest')?.getAttribute('measure')==='yes'))throw Error('Selecciona exactamente las figuras consecutivas iguales de una sola voz, sin vínculos ni acordes.');
 if(notes.some((n,i)=>n.at!==notes[0].at+i*n.duration))throw Error('El grupo debe ser consecutivo y estar dentro de un único compás.');
 const written=notes[0].duration*pair[0]/pair[1],spec=tupletSpec(m,ratio,written),number=freeTupletNumber(m);
 if(spec.ticks!==notes[0].duration)throw Error('No se puede conservar exactamente la duración de la selección.');
 for(const [i,n] of notes.entries()){clearBeamHints(m,n);writeTuplet(n,spec,number,i);}
 return notes[0].index;
}
function tupletGridQuantum(m,ratio,px=Infinity){
 const n=TUPLET_RATIOS[ratio]?.[0];if(!n)return gridQuantum(m.div,px,m.denom);
 const beat=4/m.denom,fundamental=beat*m.div/n;
 if(px===Infinity&&Number.isSafeInteger(fundamental)&&fundamental>0)return fundamental;
 const choices=[4,2,1,.5,.25,.125].map(f=>fundamental*f).filter(q=>Number.isSafeInteger(q)&&q>0&&q/m.div*px>=18);
 return choices.at(-1)||(Number.isSafeInteger(fundamental)&&fundamental>0?fundamental:gridQuantum(m.div,px,m.denom));
}
function fractionLabel(num,den){
 const gcd=(a,b)=>b?gcd(b,a%b):a,g=gcd(num,den);return den===g?String(num/g):num/g+'/'+den/g;
}
function beatLabel(tick,div){const whole=Math.floor(tick/div)+1,rem=tick%div;return rem?whole+' + '+fractionLabel(rem,div):String(whole);}
// Measure clipboard stores complete rhythmic groups with their exact local ticks.
// It copies note/rest notation, not destination-level tempo, meter or repeat commands.
function measureStaffs(score,scope){
 if(score.kind==='mono-roll')return [1];
 return scope==='right'?[1]:scope==='left'?[2]:[1,2];
}
function measureRange(score,start,end){
 if(!int(start,0,score.measures.length-1)||!int(end,start,score.measures.length-1))throw Error('Selecciona un intervalo de compases válido.');
 return score.measures.slice(start,end+1);
}
function measureGroups(m,staffs){
 const chosen=new Set(staffs),groups=m.groups.filter(g=>g.members.some(a=>chosen.has(a.staff)));
 if(groups.some(g=>g.members.some(a=>!chosen.has(a.staff))))throw Error('El compás contiene un acorde repartido entre pentagramas. Selecciona ambas manos.');

 return groups;
}
// Keep complete ties, slurs and tuplets within a selected fragment, but
// never create or delete only one endpoint of a linked figure.
function measureLinks(measures,staffs,{allowOpen=false}={}){
 const chosen=new Set(staffs),open=new Map();
 for(const m of measures)if(m.node.querySelector('grace')&&kids(m.node).some(n=>one(n,'grace')&&chosen.has(num(n,'staff',1))))throw Error('El compás contiene adornos vinculados. Edita sus otras notas sin alterar ese adorno.');
 for(const m of measures)for(const e of m.notes.filter(e=>chosen.has(e.staff)).sort((a,b)=>a.at-b.at||a.index-b.index)){
  const linked=[...e.node.querySelectorAll('tie,tied,slur,tuplet,glissando,slide,wavy-line,hammer-on,pull-off,tremolo')];
  linked.sort((a,b)=>(a.getAttribute('type')==='stop'?0:1)-(b.getAttribute('type')==='stop'?0:1));
  for(const node of linked){
   const type=node.getAttribute('type')||'',tag=node.localName;
   if(tag==='tremolo'&&(type==='single'||!type))continue;
   const key=e.staff+':'+e.voice+':'+tag+':'+(node.getAttribute('number')||'1')+(['tie','tied'].includes(tag)?':'+e.midi:'');
   const count=open.get(key)||0;
   if(type==='start')open.set(key,count+1);
   else if(type==='stop'&&count>0){if(count===1)open.delete(key);else open.set(key,count-1);}
   else if(type==='continue'&&count>0)continue;
   else throw Error('La selección corta una ligadura, grupo irregular u ornamento. Incluye sus compases completos.');
  }
 }
 if(!allowOpen&&open.size)throw Error('La selección corta una ligadura, grupo irregular u ornamento. Incluye sus compases completos.');
 return open.size;
}
function measureBoundarySafe(score,index){
 if(index<=0||index>=score.measures.length)return;
 if(measureLinks(score.measures.slice(0,index),measureStaffs(score,'all'),{allowOpen:true}))throw Error('En ese límite hay una ligadura o grupo irregular abierto. Elige otro compás para conservar sus notas vinculadas.');
}
function copyMeasureRange(score,start,end,scope='all'){if(start===0&&root.PracticaScoreFiles?.hasOptionalPickup?.(score.doc))throw Error('El compás 0 es una anacrusa opcional. Selecciona sus notas o empieza a copiar desde el compás 1.');
 const staffs=measureStaffs(score,scope),range=measureRange(score,start,end);measureLinks(range,staffs);
 return {scope,staffs,measures:range.map(m=>({
  div:m.div,length:(m.partial?m.total:m.expected)/m.div,numer:m.numer,denom:m.denom,partial:m.partial,autoPedalOff:staffs.length===(score.kind==='mono-roll'?1:2)&&m.node.getAttribute('data-practica-auto-pedal-off')==='1',
  groups:measureGroups(m,staffs).map(g=>({at:g.at,members:g.members.map(e=>({node:e.node.cloneNode(true),duration:e.duration}))}))
 }))};
}
function stripMeasureCopyIds(node){for(const el of [node,...node.querySelectorAll('*')]){el.removeAttribute('xml:id');if(!['instrument','play','listen','midi-instrument'].includes(el.localName))el.removeAttribute('id');}}
function beforeRightBarline(m){return all(m.node,'barline').find(b=>(b.getAttribute('location')||'right')==='right')||null;}
function measureCursorBefore(m,before){
 let cursor=0;
 for(const x of kids(m.node)){
  if(x===before)break;
  if(x.localName==='backup'||x.localName==='forward')cursor+=(x.localName==='backup'?-1:1)*num(x,'duration');
  if(x.localName==='note'&&!one(x,'chord'))cursor+=num(x,'duration');
 }
 return cursor;
}
function clearMeasureStaffs(m,staffs){
 const groups=measureGroups(m,staffs);
 for(const g of groups){tickShift(m,g.lead.duration,g.lead.node);for(const e of g.members)e.node.remove();}
}
function pasteMeasureGroups(m,fragment){
 const length=(m.partial?m.total:m.expected)/m.div;
 if(Math.abs(length-fragment.length)>EPS||m.partial!==fragment.partial)throw Error('El compás '+m.number+' no tiene la misma duración. Usa Insertar para conservar la métrica del fragmento.');
 const exact=v=>{const t=v*m.div/fragment.div;if(Math.abs(t-Math.round(t))>EPS)throw Error('No se puede conservar exactamente la duración de las notas del compás '+m.number+'.');return Math.round(t);};
 const before=beforeRightBarline(m),base=measureCursorBefore(m,before);
 for(const g of fragment.groups){
  const onset=exact(g.at),duration=exact(g.members[0].duration);tickShift(m,onset-base,before);
  for(const e of g.members){const x=m.node.ownerDocument.importNode(e.node,true);stripMeasureCopyIds(x);put(x,'duration',exact(e.duration));for(const a of ['attack','release'])if(x.hasAttribute(a))x.setAttribute(a,String(Number(x.getAttribute(a))*m.div/fragment.div));m.node.insertBefore(x,before);}
  tickShift(m,base-onset-duration,before);
 }
}
function writeMeasureContext(m,{meter=true,full=true,transpose=null}={}){
 const safeAttrs=m.startAttrs||[],a=firstAttrs(m);
 if(!safeAttrs.some(z=>one(z,'divisions')))put(a,'divisions',m.div);
 if(meter&&!safeAttrs.some(z=>one(z,'time'))){const t=add(a,'time');put(t,'beats',m.numer);put(t,'beat-type',m.denom);}
 if(full){
  if(!safeAttrs.some(z=>one(z,'key'))){const k=add(a,'key');put(k,'fifths',m.fifths);if(m.mode!=='unspecified')put(k,'mode',m.mode);}
  if(!m.mono&&!safeAttrs.some(z=>one(z,'staves')))put(a,'staves',2);
  for(let staff=1;staff<=(m.mono?1:2);staff++)if(!safeAttrs.some(z=>all(z,'clef').some(c=>Number(c.getAttribute('number')||1)===staff))){
   const c=add(a,'clef');if(!m.mono)c.setAttribute('number',String(staff));put(c,'sign',m.clefs[staff-1][0]);put(c,'line',Number(m.clefs[staff-1][1]));
  }
  if(transpose&&!safeAttrs.some(z=>one(z,'transpose'))){const t=add(a,'transpose');for(const attr of transpose.attributes)t.setAttribute(attr.name,attr.value);for(const child of kids(transpose))t.append(child.cloneNode(true));}
 }
}
function inheritedTranspose(score,index){
 for(let i=index;i>=0;i--){const a=all(score.measure(i).node,'attributes').flatMap(x=>all(x,'transpose')).at(-1);if(a)return a;}
 return null;
}
function structuralMeasureCheck(score,affected,neighbors=[]){
 if(score.tempoChoices?.length&&score.measures.some(m=>m.tempoMarks.some((t,i)=>m.tempoMarks.some((u,j)=>j!==i&&u.at===t.at&&Math.abs(u.bpm-t.bpm)>.1))))throw Error('Resuelve primero las indicaciones de tempo contradictorias.');

 for(const m of affected){
  if(m.node.querySelector('repeat,ending,pedal,wedge,octave-shift,dashes,bracket,segno,coda,sound[dacapo],sound[dalsegno],sound[tocoda],sound[fine],sound[segno],sound[coda],staff-details,measure-style,part-symbol,directive'))throw Error('Este grupo contiene instrucciones estructurales de repetición, pedal o maquetación. Edita sus límites en MuseScore.');
 }
}
function renumberMeasures(score,firstNumber){
 const nodes=all(score.part,'measure'),start=root.PracticaScoreFiles?.hasOptionalPickup?.(score.doc)?0:firstNumber===0&&nodes[0]?.getAttribute('implicit')!=='yes'?1:firstNumber;
 nodes.forEach((node,i)=>node.setAttribute('number',String(start+i)));
}
function editMeasureRange(source,{kind,start,end=start,scope='all',clipboard=null,commonMeterTempo=false,fixedMeasureCount=false}){if(start===0&&['insert','delete'].includes(kind)&&root.PracticaScoreFiles?.hasOptionalPickup?.(source.doc))throw Error('El compás 0 es una anacrusa opcional. Puedes vaciar sus notas, pero no desplazarlo.');
 const options={mono:source.kind==='mono-roll',polyStaff:source.polyStaff,measureOnly:source.measureOnly,tempoChoices:source.tempoChoices};
 const score=parse(serialize(source),options),staffs=measureStaffs(score,scope),whole=staffs.length===(options.mono?1:2),firstNumber=Number(score.measure(0).number);
 if(kind==='replace'){
  if(!clipboard?.measures.length)throw Error('Copia primero uno o varios compases.');
  const dst=measureRange(score,start,start+clipboard.measures.length-1);measureLinks(dst,clipboard.staffs);
  dst.forEach((m,i)=>{clearMeasureStaffs(m,clipboard.staffs);pasteMeasureGroups(m,clipboard.measures[i]);if(clipboard.staffs.length===(options.mono?1:2)){if(clipboard.measures[i].autoPedalOff)m.node.setAttribute('data-practica-auto-pedal-off','1');else m.node.removeAttribute('data-practica-auto-pedal-off');}});
 }else if(kind==='clear'||kind==='delete'&&(!whole||commonMeterTempo||fixedMeasureCount)){
  const range=measureRange(score,start,end);measureLinks(range,staffs);for(const m of range)clearMeasureStaffs(m,staffs);
 }else if(kind==='insert'){
  if(commonMeterTempo||fixedMeasureCount)throw Error('Los compases son comunes al conjunto. Inserta desde el editor de todas las pistas.');
  if(!clipboard?.measures.length||!int(start,0,score.measures.length))throw Error('Copia los compases y elige su destino.');
  if(score.measures.length+clipboard.measures.length>512)throw Error('Se alcanzaría el límite de 512 compases del editor.');
  if(!int(firstNumber,0,9999)||score.measures.some((m,i)=>Number(m.number)!==firstNumber+i))throw Error('La numeración del original no es consecutiva. Conserva esa maquetación en MuseScore.');
  if(clipboard.measures.some(m=>m.partial)||start===0&&score.measure(0).partial)throw Error('La anacrusa debe permanecer al inicio; no puede insertarse como un compás ordinario.');
  const next=score.measures[start],previous=score.measures[start-1],context=previous||next;
  structuralMeasureCheck(score,[],[previous,next]);measureBoundarySafe(score,start);
  // The new measures use the source meter and exact source divisions. Key,
  // clefs and tempo are inherited from the insertion point.
  if(next)writeMeasureContext(next,{full:!previous,transpose:inheritedTranspose(score,start)});
  let priorMeter=previous&&[previous.numer,previous.denom],priorDiv=previous?.div;
  for(const f of clipboard.measures){
   const node=make(score.part,'measure');node.setAttribute('number',String(firstNumber+start));if(f.autoPedalOff&&clipboard.staffs.length===(options.mono?1:2))node.setAttribute('data-practica-auto-pedal-off','1');
   const div=f.div,expected=Math.round(f.length*div);
   const m={node,mono:options.mono,div,numer:f.numer,denom:f.denom,expected,total:expected,partial:false,number:firstNumber+start,clefs:[...context.clefs],fifths:context.fifths,mode:context.mode,startAttrs:[]};
   if(!previous&&priorDiv===undefined){writeMeasureContext(m,{transpose:inheritedTranspose(score,start)});if(context.tempo!=null)add(node,'sound').setAttribute('tempo',String(context.tempo));}
   else if(priorDiv!==div||priorMeter[0]!==f.numer||priorMeter[1]!==f.denom)writeMeasureContext(m,{full:false,meter:priorMeter[0]!==f.numer||priorMeter[1]!==f.denom});
   priorMeter=[f.numer,f.denom];priorDiv=div;
   const fw=add(node,'forward');add(fw,'duration',expected);
   pasteMeasureGroups(m,f);score.part.insertBefore(node,next?.node||null);
  }
  renumberMeasures(score,firstNumber);
 }else if(kind==='delete'){
  if(!int(firstNumber,0,9999)||score.measures.some((m,i)=>Number(m.number)!==firstNumber+i))throw Error('La numeración del original no es consecutiva. Conserva esa maquetación en MuseScore.');
  const dropped=measureRange(score,start,end);
  if(dropped.length===score.measures.length)throw Error('La partitura debe conservar al menos un compás. Usa Vaciar si quieres empezar de nuevo.');
  const previous=score.measures[start-1],next=score.measures[end+1];structuralMeasureCheck(score,dropped,[previous,next]);measureLinks(dropped,staffs);measureBoundarySafe(score,start);measureBoundarySafe(score,end+1);
  if(next){
   writeMeasureContext(next,{transpose:inheritedTranspose(score,end+1)});
   // Restore the tempo actually in force at the next retained bar, when
   // deleting the bar where a tempo mark was originally written.
   const priorTempo=previous&&(selectedTempoMarks(previous).at(-1)?.bpm??previous.tempo);
   if(next.tempo!=null&&next.tempo!==priorTempo&&!next.tempoMarks.some(t=>t.at===0)){
    const sound=make(next.node,'sound');sound.setAttribute('tempo',String(next.tempo));next.node.insertBefore(sound,kids(next.node).find(x=>['note','backup','forward','barline'].includes(x.localName))||null);
   }
  }
  dropped.forEach(m=>m.node.remove());renumberMeasures(score,firstNumber);
 }else throw Error('Acción de compás desconocida.');
 const edited=parse(serialize(score),options);
 // Reconcile accidentals in affected notes (pitch, spelling and duration are
 // never changed). Preserve other notes' written accidental signs.
 if(kind==='replace'||kind==='insert'){for(let i=start;i<start+clipboard.measures.length;i++)for(const st of clipboard.staffs)fixAccidentals(edited,i,i,st);}
 return parse(serialize(edited),options);
}

function appendMeasure(score,count=1){
 const start=score.measures.length;if(!int(count,1,512-start))throw Error('Se alcanzó el límite de 512 compases del editor.');
 const last=score.measures.at(-1),prev=Number(last.number);
 for(let i=0;i<count;i++){const node=make(score.part,'measure');node.setAttribute('number',String(Number.isSafeInteger(prev)?prev+i+1:start+i+1));const fw=add(node,'forward');add(fw,'duration',last.expected);score.part.appendChild(node);}
 return start;
}
// A single horizontal axis, measured in quarter-note beats, shared by both hands.
function makeTimeline(score){let cursor=0;const measures=score.measures.map(m=>{const start=cursor,length=(m.partial?m.total:m.expected)/m.div;cursor+=length;return {m,start,length,end:cursor};});return {measures,total:cursor};}
// Overview and read-only reference lanes represent sounding written spans,
// independent of the editable tie-chain restrictions and of pedal/tempo.
// Only explicitly tied contiguous notes with identical written ownership
// are joined. Adjacent repeated attacks, voices and instruments stay distinct.
function overviewNoteSpans(t){
 const rows=[],pending=new Map();
 for(const {m,start} of t.measures){
  const events=m.notes.filter(a=>!a.rest).sort((a,b)=>a.at-b.at||a.index-b.index),atKey=new Map();
  const keyOf=e=>JSON.stringify([e.staff,e.voice,e.pitch.step,e.pitch.alter,e.pitch.octave,one(e.node,'instrument')?.getAttribute('id')||'']);
  for(const e of events){const key=e.at+':'+keyOf(e);atKey.set(key,(atKey.get(key)||0)+1);}
  for(const e of events){
   const key=keyOf(e),beat=start+e.at/m.div,duration=e.duration/m.div,end=beat+duration,types=new Set(e.ties),numbers=new Set(all(e.node,'notations').flatMap(n=>all(n,'tied')).map(a=>a.getAttribute('number')||'1'));
   const valid=types.size>0&&[...types].every(x=>x==='start'||x==='stop')&&numbers.size<=1&&atKey.get(e.at+':'+key)===1;
   const numbered=[...numbers][0]||'1',prior=pending.get(key);let row=null;
   pending.delete(key);
   if(valid&&types.has('stop')&&prior&&prior.number===numbered&&Math.abs(prior.end-beat)<EPS){
    row=prior.row;row.duration=end-row.beat;
   }else{row={midi:e.midi,beat,duration,staff:e.staff};rows.push(row);}
   if(valid&&types.has('start'))pending.set(key,{row,end,number:numbered});
  }
 }
 return rows;
}
// A written pedal is a time interval in the piano part, independent of
// the two staves. Keep authored commands that are not simple editable pairs.
function writtenPedalSpans(score){
 const timeline=makeTimeline(score),events=[];
 for(const {m,start} of timeline.measures){
  let cursor=0;
  for(const x of kids(m.node)){
   if(x.localName==='backup'||x.localName==='forward'){cursor+=(x.localName==='backup'?-1:1)*num(x,'duration');continue;}
   if(x.localName==='note'){if(!one(x,'grace')&&!one(x,'chord'))cursor+=num(x,'duration');continue;}
   if(x.localName!=='direction'&&x.localName!=='sound')continue;
   const beat=start+(cursor+num(x,'offset',0))/m.div;
   if(!Number.isFinite(beat)||beat<-EPS||beat>timeline.total+EPS)continue;
   const marks=all(x,'direction-type').flatMap(dt=>all(dt,'pedal')),sound=x.localName==='sound'?x:one(x,'sound');
   for(const p of marks){
    const type=p.getAttribute('type');if(!['start','stop','change','resume','discontinue'].includes(type))continue;
    const editable=['start','stop'].includes(type)&&marks.length===1&&(!sound||!sound.hasAttribute('damper-pedal'))&&all(x,'direction-type').length===1&&kids(all(x,'direction-type')[0]).length===1&&kids(x).every(z=>['direction-type','offset','staff'].includes(z.localName))&&(p.getAttribute('number')||'1')==='1';
    events.push({beat,type,node:x,m,cursor,editable,channel:p.getAttribute('number')||'1'});
   }
   if(sound?.hasAttribute('damper-pedal')&&!marks.length){const v=sound.getAttribute('damper-pedal');if(v==='yes'||v==='no'||Number.isFinite(+v))events.push({beat,type:v==='yes'||Number(v)>=50?'start':'stop',node:x,m,cursor,editable:false,channel:'1'});}
  }
 }
 // End before beginning at shared barlines, with no artificial gap.
 events.sort((a,b)=>a.beat-b.beat||((['stop','discontinue'].includes(a.type)?0:1)-(['stop','discontinue'].includes(b.type)?0:1)));
 const open=new Map(),spans=[];let ambiguous=false;
 for(const e of events){let old=open.get(e.channel);
  if(['stop','change','discontinue'].includes(e.type)){if(!old&&e.type!=='change')ambiguous=true;if(old&&e.beat>old.beat+EPS)spans.push({start:old.beat,end:e.beat,first:old,last:e,editable:old.editable&&e.editable});open.delete(e.channel);old=null;}
  if(['start','change','resume'].includes(e.type)){if(old){old.editable=false;ambiguous=true;continue;}open.set(e.channel,e);}
 }
 for(const e of open.values())if(timeline.total>e.beat+EPS)spans.push({start:e.beat,end:timeline.total,first:e,last:null,editable:false});
 if(ambiguous){for(const a of spans)a.editable=false;}
 spans.ambiguous=ambiguous;return spans.sort((a,b)=>a.start-b.start||a.end-b.end);
}
function writtenPedalPoint(t,beat){
 if(!Number.isFinite(beat)||beat<-EPS||beat>t.total+EPS)throw Error('El pedal debe quedar dentro de la partitura.');
 const span=t.measures.find(z=>beat<z.end-EPS)||t.measures.at(-1),m=span.m,tick=Math.round((beat-span.start)*m.div);
 if(!Number.isSafeInteger(tick)||tick<0||tick>(m.partial?m.total:m.expected)||Math.abs(span.start+tick/m.div-beat)>EPS)throw Error('Posición de pedal no representable.');
 return {m,tick};
}
function setWrittenPedal(score,start,end,prior=null){
 const spans=writtenPedalSpans(score),t=makeTimeline(score);
 if(spans.ambiguous)throw Error('La partitura contiene indicaciones de pedal ambiguas; se conservan sin cambios.');
 if(prior&&!prior.editable)throw Error('Esta indicación original de pedal no se puede modificar gráficamente.');
 if(end!==null){
  if(!(end>start+EPS))throw Error('El pedal necesita una duración positiva.');
  if(spans.some(a=>a.first.node!==prior?.first.node&&start<a.end-EPS&&end>a.start+EPS))throw Error('Las barras de pedal no pueden superponerse.');
  const points=[writtenPedalPoint(t,start),writtenPedalPoint(t,end)];
  const originals=[prior?.first.node,prior?.last.node];
  if(prior){prior.first.node.remove();prior.last.node.remove();}
  points.forEach(({m,tick},i)=>{
   const peer=spans.filter(a=>a.first.node!==prior?.first.node).map(a=>i?a.first:a.last).find(e=>e&&Math.abs(e.beat-(i?end:start))<EPS);
   if(peer){m=peer.m;tick=Math.round((peer.beat-t.measures[m.index].start)*m.div-peer.cursor);}
   const direction=originals[i]?.cloneNode(true)||make(m.node,'direction');
   if(!originals[i]){direction.setAttribute('placement','below');const pedal=add(add(direction,'direction-type'),'pedal');pedal.setAttribute('type',i?'stop':'start');pedal.setAttribute('line','yes');}
   one(direction,'offset')?.remove();
   // Place before all duration-bearing material, so offset is relative to zero.
   // Preserve the staff and visual attributes of original simple directions.
   if(tick){const o=make(direction,'offset',tick);o.setAttribute('sound','yes');direction.insertBefore(o,one(direction,'staff')||null);}
   if(!one(direction,'staff'))add(direction,'staff',score.kind==='mono-roll'?1:2);
   const atZero=kids(m.node).find(z=>['note','backup','forward'].includes(z.localName)||z.localName==='barline'&&z.getAttribute('location')!=='left');
   // When two spans meet, XML must emit the release before the next press
   // even if the existing direction was stored later in the voice.
   m.node.insertBefore(direction,peer?(i?peer.node:peer.node.nextSibling):atZero||null);
  });
 }else if(prior){prior.first.node.remove();prior.last.node.remove();}
}
// The roll's silent forwards are cursor moves, not printed rests. Materialize
// only missing time on a detached notation copy; leave the editable timeline
// sparse so its note indexes, undo history, and resize gestures remain stable.
function fillScoreRests(xml){
 const doc=parseDoc(xml),parts=all(doc.documentElement,'part');
 for(const part of parts){
  const id=part.getAttribute('id');let score;
  try{const source=parts.length===1?xml:fourProjectRaw(xml,id);score=parse(source,{mono:!candidate(source),polyStaff:true,measureOnly:true});}
  catch{continue;} // Unsupported original notation is never rewritten.
  let changed=false;
  const staffs=score.kind==='mono-roll'?[1]:[1,2],preferred=new Map();
  for(const staff of staffs){
   const voices=new Map();
   for(const m of score.measures)for(const e of m.notes)if(e.staff===staff)voices.set(e.voice,(voices.get(e.voice)||0)+(e.rest?1:4));
   preferred.set(staff,[...voices].sort((a,b)=>b[1]-a[1]||Number(a[0])-Number(b[0]))[0]?.[0]||String(staff));
  }
  for(const m of score.measures){
   const extent=m.partial?m.total:m.expected;if(!extent)continue;
   // Do not infer the meaning of explicitly hidden forward voice/staff
   // streams. Existing authored notes/rests (including hidden objects) stay.
   const hidden=all(m.node,'forward').filter(f=>one(f,'voice')||one(f,'staff'));
   const crossStaff=new Set(m.groups.filter(g=>new Set(g.members.map(e=>e.staff)).size>1).map(g=>g.lead.voice));
   const preserveStream=(staff,voice)=>crossStaff.has(voice)||hidden.some(f=>(!one(f,'staff')||num(f,'staff')===staff)&&(!one(f,'voice')||str(f,'voice')===voice));
   const figures=DURS.map(d=>({d,t:d[2]*m.div})).filter(q=>Number.isSafeInteger(q.t)&&q.t>0).sort((a,b)=>b.t-a.t);
   const beat=4*m.div/m.denom*(m.numer>3&&m.numer%3===0&&m.denom>=8?3:1);
   const restFigures=(a,z)=>{
    const rows=[];let at=a;
    while(at<z){
     // Respect strong beat grouping; never use a large rest to obscure
     // a beat boundary that it does not start on.
     const fit=figures.find(q=>q.t<=z-at&&(
      q.t<beat ? Math.floor(at/beat)===Math.floor((at+q.t-1)/beat) :
      at%beat===0&&(q.t%beat===0||Math.floor(at/beat)===Math.floor((at+q.t-1)/beat))&&
      (q.t<=beat||at%q.t===0)));
     if(!fit)return null;
     rows.push(fit);at+=fit.t;
    }
    return rows;
   };
   const endBefore=beforeRightBarline(m),endCursor=measureCursorBefore(m,endBefore);
   const addGap=(staff,voice,a,z,before,base,whole=false)=>{
    if(z<=a)return;
    const rows=whole?[{t:z-a,d:null}]:restFigures(a,z);
    if(!rows)return; // Fractional tuplet gaps are kept exact, not rounded.
    tickShift(m,a-base,before);
    for(const {t,d} of rows){
     const n=make(m.node,'note'),rest=add(n,'rest');if(whole)rest.setAttribute('measure','yes');if(voice===voiceId(staff,2))n.setAttribute('print-object','no');
     add(n,'duration',t);add(n,'voice',voice);
     if(d){add(n,'type',d[0]);if(d[1])add(n,'dot');}
     add(n,'staff',staff);m.node.insertBefore(n,before||null);
    }
    tickShift(m,base-z,before);changed=true;
   };
   for(const staff of staffs){
    const voices=[...m.streams.entries()].filter(([key])=>key.startsWith(staff+':'));
    const primary=voiceId(staff,1),secondary=voiceId(staff,2);
    const auto=createdScore(score)||m.notes.some(e=>e.staff===staff&&e.node.hasAttribute('data-practica-voice'));
    if(auto&&voices.some(([k])=>k===staff+':'+secondary)&&!voices.some(([k])=>k===staff+':'+primary))addGap(staff,primary,0,extent,endBefore,endCursor,!m.partial);
    // Empty staff: one measure rest using its existing principal voice,
    // never a new secondary voice or a rest spanning the neighboring bar.
    if(!voices.length){const voice=auto?primary:preferred.get(staff);if(!preserveStream(staff,voice))addGap(staff,voice,0,extent,endBefore,endCursor,!m.partial);continue;}
    for(const [key,events] of voices){
     const voice=key.split(':')[1],groups=[...new Set(events.map(e=>e.group))].sort((a,b)=>a.at-b.at),visible=events.some(e=>!e.rest);
     // A wholly silent existing stream is left as authored; if it is the
     // sole stream on a staff, fill any genuine holes around its rests.
     if(preserveStream(staff,voice)||!visible&&voices.length>1)continue;
     let cursor=0;
     for(const g of groups){
      const first=g.lead.graceNodes?.[0]||g.lead.node;
      // Preserve the original note attack and every original XML cursor.
      addGap(staff,voice,cursor,g.at,first,g.at);
      cursor=Math.max(cursor,g.at+Math.max(...g.members.map(e=>e.duration)));
     }
     addGap(staff,voice,cursor,extent,endBefore,endCursor);
    }
   }
  }
  if(changed){
   try{parse(serialize(score),{mono:score.kind==='mono-roll',polyStaff:true,measureOnly:true});}
   catch{continue;}
   doc.documentElement.replaceChild(doc.importNode(score.part,true),part);
  }
 }
 for(const part of parts)for(const m of all(part,'measure'))for(const x of all(m,'note')){
  const r=one(x,'rest');if(!r)continue;
  const staff=num(x,'staff',1),voice=str(x,'voice','1');
  if(voice===voiceId(staff,2)&&all(m,'note').some(y=>num(y,'staff',1)===staff&&(str(y,'voice','1')===voiceId(staff,1)||y.hasAttribute('data-practica-voice'))))x.setAttribute('print-object','no');
  if(r.getAttribute('measure')==='yes'&&x.getAttribute('print-object')!=='no'&&!all(m,'note').some(y=>one(y,'pitch')&&num(y,'staff',1)===staff)){
   for(const k of ['default-y','relative-y'])x.removeAttribute(k);
   for(const k of ['display-step','display-octave'])one(r,k)?.remove();
  }
 }
 return new XMLSerializer().serializeToString(doc);
}
function extendWrittenPedal(notes,spans){
 for(const note of notes){const held=spans.find(s=>s.last&&note.end>s.start+EPS&&note.end<s.end-EPS);if(held)note.end=held.end;}
 return notes;
}
// The editor previews the written timeline, not a stale library copy. Every
// onset and release uses the same tempo conversion, including changes within
// a measure, pickup measures and tied notes over bar lines.
// Preview has its own lightweight voice so a pointer never waits for the full SF3.
root.PracticaEditorPreview=function(){
 let context,voice,sequence=0,enabled=true;
 try{enabled=localStorage.getItem('practica.notePreview')!=='off';}catch{}
 function stop(){
  sequence++;
  if(!voice||!context)return;
  try{const t=context.currentTime,g=voice.v?.gain;if(g){g.cancelScheduledValues(t);g.setTargetAtTime(.0001,t,.004);}voice.o?.stop(t+.022);}catch{}
  voice=null;
 }
 async function sound(midi,id='piano',volume=1){
  if(!enabled||!root.PulsoTimbres?.play||!Number.isInteger(midi)||midi<0||midi>127||volume<=0)return;
  try{
   if(!context){
    const C=root.AudioContext||root.webkitAudioContext;if(!C)return;
    context=new C();root.PulsoTimbres.fallbackContext?.(context);
    root.PulsoTimbres.setContextPianoBank?.(context,'msbasic');
   }
   stop();const token=sequence,a=context;
   const out=root.PracticaOutput?.output(a)||a.destination;
   if(a.state!=='running')await a.resume();
   if(sequence!==token)return;
   Promise.resolve(root.PulsoTimbres.prepare?.(a,id,out)).catch(()=>{});
   voice=root.PulsoTimbres.play(a,midi,a.currentTime,.25,'guide',false,{mixOnly:true,gain:.62*volume,sampleVelocity:82},out,id);
  }catch{}
 }
 return {sound,stop,get enabled(){return enabled;},toggle(){stop();enabled=!enabled;try{localStorage.setItem('practica.notePreview',enabled?'on':'off');}catch{}},close(){stop();context?.close().catch(()=>{});context=null;}};
};
// The editor can display a piano roll for any instrument: two staves
// alone do not identify a piano, and a single-staff piano still has a pedal.
function isPedalPiano(score){
 const info=all(one(score.doc.documentElement,'part-list'),'score-part').find(n=>n.getAttribute('id')===score.part.getAttribute('id'));
 if(!info)return false;
 const sounds=all(info,'score-instrument').map(n=>str(n,'instrument-sound').trim().toLowerCase()).filter(Boolean);
 if(sounds.length)return sounds.every(sound=>/^keyboard\.piano(?:\.|$)/.test(sound));
 const programs=all(info,'midi-instrument').map(n=>str(n,'midi-program').trim()).filter(Boolean);
 if(programs.length)return programs.every(p=>Number.isInteger(+p)&&+p>=1&&+p<=6);
 const names=all(info,'score-instrument').map(n=>str(n,'instrument-name')).filter(Boolean);
 return (names.length?names:[str(info,'part-name')]).every(name=>/\b(piano|pianoforte|fortepiano)\b/i.test(name)&&!/\b(organ|órgano|harpsichord|clavichord)\b/i.test(name));
}
function draftPedalSpec(score,timeline,notes){
 const H=root.PracticaWrittenHarmony,starts=timeline.measures.map(x=>x.start),end=timeline.total,spans=writtenPedalSpans(score),id=score.part.getAttribute("id"),sounding=notes.map(n=>({...n,duration:n.writtenDuration??n.end-n.beat}));
 const pedals=spans.flatMap(s=>[{beat:s.start,value:127},{beat:s.end,value:0}]);
 return {id,pedals,explicitPedal:!!spans.length||!!spans.ambiguous,writtenHarmony:{chords:H?.read(score.doc,starts,end,id)||[],suppressed:H?.suppressedRanges(score.doc,starts,end,id)||[],starts,end,sounding}};
}
const draftAutoPedalCache=new WeakMap();
function automaticPedalSpans(score){
 const E=root.PracticaAccompaniment,P=root.PulsoPlayback;if(!E||!P||!isPedalPiano(score)||E.policy().pedalMode!=="automatic")return [];
 const cached=draftAutoPedalCache.get(score);if(cached)return cached;
 const draft=draftPlayback(score),metric=draftMetricClock(draft,draft.timeline),rows=draft.notes.map(n=>({...n,duration:n.writtenDuration??n.end-n.beat}));const spec=rows[0]?.expressionPedalSpec;if(!spec)return [];
 const out=E.harmonicPlan(P.plan(rows,b=>metric.secAt(b),draft.timeline.total),{clock:metric,endBeat:draft.timeline.total,...spec}).spans;
 draftAutoPedalCache.set(score,out);return out;
}
function setAutomaticPedalDisabled(score,index,off){
 if(!Number.isInteger(index)||!score.measures[index])throw Error("Compás no válido");const node=score.measures[index].node,attr="data-practica-auto-pedal-off";if(off)node.setAttribute(attr,"1");else node.removeAttribute(attr);draftAutoPedalCache.delete(score);
}
function draftPlayback(score,referenceNotes=[],sharedTempo=null){
 const timeline=makeTimeline(score),tempo=new Map([[0,120]]),notes=[],tied=new Map();
 const partInfo=all(one(score.doc.documentElement,'part-list'),'score-part').find(n=>n.getAttribute('id')===score.part.getAttribute('id'));
 const defs=all(partInfo,'midi-instrument'),def=defs[0];
 const getTimbre=d=>{const program=num(d,'midi-program',1)-1,bank=num(d,'midi-bank',1)-1;return root.PracticaEnsemble?.noteTimbre({playback:{program,bank}}, {})||(program===0?'piano':'gm-'+program);};
 const timbre=getTimbre(def);
 
 let transpose=0;
 for(const {m,start,length} of timeline.measures){
  if(Number.isFinite(m.tempo)&&m.tempo>0)tempo.set(start,m.tempo);
  for(const t of selectedTempoMarks(m))if(t.at>=0&&t.at/m.div<length&&t.bpm>0)tempo.set(start+t.at/m.div,t.bpm);
  if(score.kind==='mono-roll')for(const a of all(m.node,'attributes'))for(const t of all(a,'transpose'))transpose=num(t,'chromatic')+12*num(t,'octave-change');
  for(const note of [...m.notes].sort((a,b)=>a.at-b.at)){
   if(note.rest)continue;
   const beat=start+note.at/m.div,end=beat+note.duration/m.div,midi=note.midi+transpose,key=note.staff+':'+note.voice+':'+midi,previous=tied.get(key);
   if(note.ties.includes('stop')&&previous&&Math.abs(previous.end-beat)<EPS){previous.end=previous.writtenEnd=end;previous.writtenDuration=end-previous.sourceBeat;if(!note.ties.includes('start'))tied.delete(key);continue;}
   const instrumentId=one(note.node,'instrument')?.getAttribute('id'),event={velocity:note.node.hasAttribute('dynamics')&&Number.isFinite(+note.node.getAttribute('dynamics'))?Math.max(1,Math.min(127,Math.round(Number(note.node.getAttribute('dynamics'))*.9))):88,sourceKey:m.index+":"+note.index,xmlPart:score.part.getAttribute('id'),voice:note.voice,voiceKey:score.part.getAttribute('id')+':'+note.staff+':'+note.voice,writtenMidi:note.midi,sourceBeat:beat,writtenDuration:end-beat,writtenEnd:end,beat,end,midi,staff:note.staff,timbre:getTimbre(defs.find(d=>d.getAttribute('id')===instrumentId)||def)};if(note.node.hasAttribute('dynamics')&&Number.isFinite(+note.node.getAttribute('dynamics')))event.playback={velocity:event.velocity,noteDynamic:true};const arts=new Set(all(note.node,'notations').flatMap(z=>all(z,'articulations').flatMap(a=>kids(a).map(x=>x.localName))));if(arts.size)event.expr={writtenArticulation:true,staccato:arts.has('staccato')||arts.has('staccatissimo'),staccatissimo:arts.has('staccatissimo'),tenuto:arts.has('tenuto'),accent:arts.has('accent'),strongAccent:arts.has('strong-accent')};notes.push(event);if(note.ties.includes('start'))tied.set(key,event);else tied.delete(key);
  }
 }
 if(isPedalPiano(score)){
  const spans=writtenPedalSpans(score),spec=draftPedalSpec(score,timeline,notes);
  for(const n of notes){n.expressionPedalSpec=spec;const held=spans.find(s=>s.last&&n.end>s.start+EPS&&n.end<s.end-EPS);if(held){n.playback={...(n.playback||{}),sustainUntil:held.end};if(root.PracticaAccompaniment?.policy?.().pedalMode!=='off')n.end=held.end;}n.expressionPedalExplicit=!!spans.length;}
 }
 if(sharedTempo){tempo.clear();tempo.set(0,120);for(const t of sharedTempo)tempo.set(t.beat,t.bpm);}
 notes.push(...referenceNotes);
 const points=[...tempo].sort((a,b)=>a[0]-b[0]).map(([beat,bpm])=>({beat,bpm,sec:0}));
 for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i];b.sec=a.sec+(b.beat-a.beat)*60/a.bpm;}
 const rawSec=beat=>{const p=points.findLast(p=>p.beat<=beat)||points[0];return p.sec+(beat-p.beat)*60/p.bpm;},rawBeat=sec=>{const p=points.findLast(p=>p.sec<=sec)||points[0];return p.beat+(sec-p.sec)*p.bpm/60;};
 // The optional composing area stays full-width on screen but its unused
 // beginning/end must not introduce silence into the finished performance.
 let startBeat=0,gapStart=0,gapEnd=0;
 if(root.PracticaScoreFiles?.hasOptionalPickup?.(score.doc)&&timeline.measures.length>1){
  gapEnd=timeline.measures[1].start;const pickup=notes.filter(n=>n.beat<gapEnd-EPS);
  startBeat=pickup.length?Math.min(...pickup.map(n=>n.beat)):gapEnd;
  gapStart=pickup.length?Math.min(gapEnd,Math.max(...pickup.map(n=>n.end))):0;
 }
 const skipped=Math.max(0,rawSec(gapEnd)-rawSec(gapStart)),skipAt=rawSec(gapStart);
 const secAt=beat=>skipped&&beat>=gapStart?rawSec(Math.max(beat,gapEnd))-skipped:rawSec(beat),beatAt=sec=>rawBeat(skipped&&sec>=skipAt?sec+skipped:sec);
 return {timeline,secAt,beatAt,timbre,startBeat,gapStart,gapEnd,notes:notes.sort((a,b)=>a.beat-b.beat||a.midi-b.midi)};
}
// Reuse the same XML expression reader and sound realization as the Player,
// but never substitute imported note attacks, written pitch or editor clock.
function hasDraftExpression(xml){return /<(?:[\w-]+:)?(?:slur|articulations|dynamics|wedge|pedal)(?:[\s>/])/i.test(xml);}
function enrichDraftExpression(rows,piece){
 const index=new Map(),key=(part,staff,voice,midi)=>JSON.stringify([part,String(staff),String(voice),midi]);
 for(const t of piece.tracks||[]){
  if(t.compositeTrack||t.pianoHand||t.reduction||!t.xmlPart||!t.xmlStaff||!t.xmlVoice)continue;
  for(const n of t.notes||[]){const k=key(t.xmlPart,t.xmlStaff,t.xmlVoice,n.midi),list=index.get(k)||[];list.push(n);index.set(k,list);}
 }
 for(const list of index.values())list.sort((a,b)=>a.beat-b.beat);
 let matched=0,missing=0;
 const enriched=rows.map(row=>{
  if(row.percussion)return row;
  const list=index.get(key(row.xmlPart,row.staff,row.voice,row.writtenMidi))||[],beat=row.sourceBeat,duration=row.writtenDuration;
  let lo=0,hi=list.length;
  while(lo<hi){const mid=(lo+hi)>>1;if(list[mid].beat<beat-EPS)lo=mid+1;else hi=mid;}
  const candidates=[];for(let i=lo;i<list.length&&list[i].beat<=beat+EPS;i++)if(Math.abs(list[i].duration-duration)<EPS)candidates.push(list[i]);
  if(candidates.length!==1){missing++;return row;}
  const n=candidates[0];matched++;
  return {...row,notationMatched:true,keyFifths:n.keyFifths,expr:n.expr,playback:row.playback||n.playback?{...row.playback,...n.playback}:undefined};
 });
 return {rows:enriched,matched,missing};
}
function draftMetricClock(clock,timeline){
 // The repeat audition exposes the written beat for each visit. Translate
 // metrical phase back to the performance beat without moving the cursor.
 if(!timeline?.measures?.length)return clock;
 return {...clock,pulseAt:beat=>{
  const written=clock.written?clock.written(beat):beat,span=timeline.measures.find(x=>written<x.end-EPS)||timeline.measures.at(-1),delta=beat-written;
  const unit=4/span.m.denom,count=span.m.numer,start=span.start+(span.m.partial?span.length-count*unit:0),i=Math.max(0,Math.floor((written-start+EPS)/unit));
  return {unit,count,index:i%count,start:start+i*unit+delta,next:Math.min(span.end,start+(i+1)*unit)+delta};
 }};
}
function realizeDraftExpression(rows,clock,limit,timeline=clock.timeline||null,analysis=null){
 const playback=root.PulsoPlayback,engine=root.PracticaAccompaniment;
 const baseline=()=>rows.map(n=>({...n,end:Math.min(limit,n.end)}));
 if(!playback?.plan||!engine?.interpret)return baseline();
 const inputs=rows.map((n,i)=>({...n,sourceIndex:i,duration:Math.max(0,Math.min(limit,n.writtenEnd??n.end)-n.beat)}));
 const keys=new Map();for(const n of inputs){const id=(n.xmlPart||n.partId||'piano')+':'+(n.timbre||'piano')+':'+(n.expressionRun??0);n.expressionGroup=id;let g=keys.get(id);if(!g){g={id,piano:engine.pianoTimbre(n.timbre||'piano')&&!n.percussion,percussion:!!n.percussion,explicitPedal:false};keys.set(id,g);}g.explicitPedal||=!!n.expressionPedalExplicit||Number.isFinite(n.playback?.sustainUntil);if(n.expressionPedalSpec&&!g.spec)g.spec=n.expressionPedalSpec; (g.sounding??=[]).push(n);}
 for(const g of keys.values()){if(!g.spec)continue;const s=g.spec,H=root.PracticaWrittenHarmony,w=s.writtenHarmony;g.pedals=s.pedals;g.writtenHarmony={...w,sounding:g.sounding};if(clock.route?.visits?.length){const route=clock.route;g.writtenHarmony={...w,chords:H.expand(w.chords,route),suppressed:H.expandRanges(w.suppressed,route),starts:route.visits.map(v=>v.at),end:route.end,sounding:g.sounding};const spans=[];for(let i=0;i<s.pedals.length;i+=2){if(s.pedals[i+1])spans.push([s.pedals[i].beat,s.pedals[i+1].beat]);}g.pedals=H.expandRanges(spans,route).flatMap(([a,b])=>[{beat:a,value:127},{beat:b,value:0}]);}}
 const metric=draftMetricClock(clock,timeline),automatic=root.PracticaOutput?.get?.().expressive!==false;
 const local=automatic?(analysis||root.PracticaMelody?.analyze(inputs,{clock:metric,endBeat:limit})):null;
 const byOriginal=analysis?new Map(rows.map((n,i)=>[n,inputs[i]])):null,lead=local?.melody?.map(n=>byOriginal?.get(n)||n)||[];
 const events=new Map(engine.interpret(inputs,{clock:metric,endBeat:limit,plan:playback.plan,phrasing:true,leadNotes:lead,groupOf:n=>keys.get(n.expressionGroup)}).events.map(e=>[e.note,e]));
 return rows.map((row,i)=>{
  const input=inputs[i],event=events.get(input);
  if(!event||row.percussion)return {...row,end:Math.min(limit,row.end)};
  const level=(Number.isFinite(row.level)?row.level:1)*(local?.gainFor?.(analysis?row:input)??1);
  return {...row,end:Math.min(limit,row.end),audioEndSec:event.end,expression:{...event,gain:event.gain*level,endGain:Number.isFinite(event.endGain)?event.endGain*level:null,nativeVolume:level,sampleVelocity:playback.velocity(input)*(event.velocityScale??1)}};
 });
}
function gridQuantum(div,px=Infinity,denom=4){
 if(px===Infinity)return div%4===0?div/4:div%2===0?div/2:1;
 // At each level subdivide only into exact integer MusicXML divisions.
 // Use the metrical beat when zoomed out; refine to 1/64 when readable.
 const unit=4/denom,choices=[1,.5,.25,.125,.0625].filter(x=>Number.isSafeInteger(div*x));
 const available=choices.filter(x=>x<=Math.max(unit,1)&&x*px>=18);
 const visual=available.at(-1)??choices[0]??1/div;
 const q=Math.min(visual,unit)*div;
 if(Number.isSafeInteger(q)&&q>=1)return q;
 return choices.find(x=>Number.isSafeInteger(x*div))*div||1;
}
function timelinePosition(t,beat,px=Infinity,ratio=null){
 if(!Number.isFinite(beat)||beat<0||beat>=t.total)return null;
 const span=t.measures.find(z=>beat<z.end-EPS)||t.measures.at(-1),m=span.m,q=tupletGridQuantum(m,ratio,px);
 const limit=m.partial?m.total:m.expected,tick=Math.round((beat-span.start)*m.div/q)*q;
 if(tick>=limit){const next=t.measures[m.index+1];return next?{measure:next.m.index,tick:0}:null;}
 return tick>=0?{measure:m.index,tick}:null;
}
function rollGridCell(t,x,y,px,row){
 if(![x,y,px,row].every(Number.isFinite)||px<=0||row<=0||x<0||y<0)return null;
 const midi=108-Math.floor(y/row),beat=x/px;
 if(midi<21||midi>108||beat<0||beat>=t.total)return null;
 const span=t.measures.find(z=>beat<z.end-EPS)||t.measures.at(-1),m=span.m,q=gridQuantum(m.div,px,m.denom),limit=m.partial?m.total:m.expected;
 const tick=Math.floor((beat-span.start)*m.div/q+EPS)*q;
 return tick>=0&&tick<limit?{measure:m.index,tick,midi}:null;
}
function voiceCanAdd(m,staff,voice,onset,duration,midi){
 if(!Number.isSafeInteger(duration)||duration<1||!durationSpec(duration,m.div)||onset<0||onset+duration>(m.partial?m.total:m.expected))return false;
 const notes=m.streams.get(staff+':'+voice)||[];
 const group=notes.find(n=>n.at===onset&&!n.rest)?.group;
 if((!m.mono||m.polyStaff)&&group&&duration===group.lead.duration&&group.members.every(n=>n.duration===duration)&&!group.members.some(n=>n.lock)&&!group.members.some(n=>n.staff===staff&&n.midi===midi))return true;
 return !overlap(m,{staff,voice},onset,duration,new Set(insertionRests(m,staff,voice,onset,duration)));
}
function fitInsertionDuration(m,staff,voice,onset,preferred){
 const limit=m.partial?m.total:m.expected,events=m.streams.get(staff+':'+voice)||[];
 let end=limit;
 for(const n of events){if(replaceableRest(n)||n.at+n.duration<=onset)continue;if(n.at<=onset)return 0;end=Math.min(end,n.at);}
 const available=Math.min(preferred,end-onset);
 return DURS.map(d=>d[2]*m.div).find(d=>Number.isSafeInteger(d)&&d>0&&d<=available)||0;
}
function gridVoiceChoices(score,m,staff,preferred,onset,duration,midi){
 preferred=String(preferred);
 const staffNotes=m.notes.filter(n=>n.staff===staff),occupied=staffNotes.filter(n=>!n.rest&&n.at<onset+duration&&onset<n.at+n.duration);
 const chosen=occupied.find(n=>n.voice===preferred)||occupied.find(n=>n.at===onset)||occupied[0];
 const allStaff=[...new Set(score.measures.flatMap(x=>x.notes.filter(n=>n.staff===staff).map(n=>n.voice)))];
 const otherStaff=new Set(score.measures.flatMap(x=>x.notes.filter(n=>n.staff!==staff).map(n=>n.voice)));
 // Do not accidentally reuse the other hand's MusicXML voice when starting a
 // voice. The labels are relative to the staff, the identifiers remain unique.
 const primary=chosen?.voice||(!otherStaff.has(preferred)?preferred:allStaff.find(v=>!otherStaff.has(v)))||Array.from({length:64},(_,i)=>String(i+1)).find(v=>!otherStaff.has(v));
 const used=new Set([...allStaff,...otherStaff]),secondary=allStaff.filter(v=>v!==primary&&!otherStaff.has(v)).find(v=>voiceCanAdd(m,staff,v,onset,duration,midi))||Array.from({length:64},(_,i)=>String(i+1)).find(v=>v!==primary&&!used.has(v));
 return {occupied:!!occupied.length,primary,secondary,same:voiceCanAdd(m,staff,primary,onset,duration,midi),independent:!!secondary&&voiceCanAdd(m,staff,secondary,onset,duration,midi)};
}
// A pencil gesture spanning measures resolves to exact written figures in a
// single voice. The editor never overwrites an existing attack or protected
// rest just to satisfy the drag. Ordinary one-bar input keeps its old rules.
function crossDrawPlan(score,t,cell,rawEnd,px,staff,preferred,chains=null){
 const source=t.measures[cell.measure],anchor=source.start+cell.tick/source.m.div;
 if(rawEnd>=source.start-EPS&&rawEnd<=source.end+EPS)return null;
 const at=Math.max(0,Math.min(t.total,rawEnd)),p=timelinePosition(t,at,px),edge=p?t.measures[p.measure].start+p.tick/t.measures[p.measure].m.div:at>=t.total-EPS?t.total:0;
 let begin=Math.min(anchor,edge),end=Math.max(anchor,edge);
 const notes=t.measures.filter(z=>z.start<end+EPS&&z.end>begin-EPS).flatMap(({m,start})=>m.notes.filter(a=>a.staff===staff).map(e=>({e,beat:start+e.at/m.div,end:start+(e.at+e.duration)/m.div}))),midi=cell.midi;
 const same=notes.filter(x=>!x.e.rest&&x.e.midi===midi);
 if(same.some(x=>x.beat<=anchor+EPS&&x.end>anchor+EPS))return {error:'Ya hay una nota de esa altura en el punto de inicio.'};
 for(const n of same){if(n.end<=anchor+EPS)begin=Math.max(begin,n.end);if(n.beat>=anchor-EPS)end=Math.min(end,n.beat);}
 if(end-begin<EPS)return {error:'No hay tiempo libre para esta barra.'};
 const target=t.measures.find(z=>begin<z.end-EPS),m=target?.m,onset=m&&Math.round((begin-target.start)*m.div);
 if(!m||Math.abs(onset-(begin-target.start)*m.div)>EPS)return {error:'La posición no coincide con la resolución de la partitura.'};
 const mono=m.mono&&!m.polyStaff,voice=mono?score.monoVoice:gridVoiceChoices(score,m,staff,preferred,onset,1,midi).primary;
 const playing=notes.some(n=>!n.e.rest&&n.beat<=begin+EPS&&n.end>begin+EPS);
 function split(stop){
  const segs=[];
  for(const z of t.measures.slice(m.index)){
   if(z.start>=stop-EPS)break;
   let a=(Math.max(begin,z.start)-z.start)*z.m.div,d=(Math.min(stop,z.end)-Math.max(begin,z.start))*z.m.div;
   if(Math.abs(Math.round(a)-a)>EPS||Math.abs(Math.round(d)-d)>EPS)return null;
   a=Math.round(a);d=Math.round(d);
   if(z.m.index!==m.index&&all(z.m.node,'attributes').some(x=>one(x,'transpose')))return null;
   const figures=DURS.map(d=>d[2]*z.m.div).filter(d=>Number.isSafeInteger(d)&&d>0).sort((a,b)=>b-a);
   while(d>0){const duration=figures.find(x=>x<=d);if(!duration)return null;segs.push({measure:z.m.index,at:a,duration});a+=duration;d-=duration;}
  }
  return segs;
 }
 const canUse=(v,segs)=>segs.every(a=>{const mm=t.measures[a.measure].m,rests=insertionRests(mm,staff,v,a.at,a.duration);return !overlap(mm,{staff,voice:v},a.at,a.duration,new Set(rests));});
 let chosen=voice;
 // A blank attack in the current voice has the same stop-at-obstacle
 // behavior as a normal click: don't create a surprise second voice.
 if(mono||!playing){
  for(const n of notes){if(n.e.voice!==voice||replaceableRest(n.e)||n.end<=begin+EPS)continue;if(n.beat<=begin+EPS)return {error:'La voz elegida ya contiene una figura en ese tiempo.'};end=Math.min(end,n.beat);}
 }
 let segments=split(end);
 if(playing&&!mono){
  const candidates=[...(chains||sustainedChains(t).chains).values()].filter(c=>c.first.staff===staff&&Math.abs(c.beat-begin)<EPS&&Math.abs(c.end-end)<EPS&&c.events.every(e=>e.group.members.every(a=>a.staff===staff&&a.voice===e.voice&&a.duration===e.duration&&a.midi!==midi)));
  const chain=candidates.find(c=>c.first.voice===voice)||candidates[0];
  if(chain){
   segments=chain.events.map(e=>({measure:e.measure,at:e.at,duration:e.duration,joinMidi:e.midi}));
   return {position:{measure:m.index,tick:onset,midi},voice:chain.first.voice,staff,segments,begin,end,duration:end-begin};
  }
 }
 if(!segments?.length)return {error:'No se puede escribir esa duración con las figuras disponibles.'};
 if(!canUse(chosen,segments)){
  if(mono||!playing)return {error:'La barra ocuparía una nota o un silencio protegido.'};
  const allNotes=score.measures.flatMap(mm=>mm.notes),used=new Set(allNotes.map(a=>a.voice)),other=new Set(allNotes.filter(a=>a.staff!==staff).map(a=>a.voice)),sameStaff=[...new Set(allNotes.filter(a=>a.staff===staff).map(a=>a.voice))].filter(v=>v!==voice&&!other.has(v));
  chosen=[...sameStaff,...Array.from({length:64},(_,i)=>String(i+1)).filter(v=>!used.has(v))].find(v=>canUse(v,segments));
  if(!chosen)return {error:'No hay una voz libre para esta duración.'};
 }
 return {position:{measure:m.index,tick:onset,midi},voice:chosen,staff,segments,begin,end,duration:end-begin};
}
function timelineGuides(span,px=Infinity,ratio=null){
 const {m,length}=span,unit=4/m.denom;
 let sub=ratio?tupletGridQuantum(m,ratio,px)/m.div:px===Infinity?unit/2:gridQuantum(m.div,px,m.denom)/m.div;
 while(sub*m.div<1-EPS)sub*=2;
 const lines=[];
 // Always include metric beats, including when non-binary original timing
 // cannot express the currently selected binary subdivision exactly.
 const add=(beat,kind,number=null)=>{if(beat>EPS&&beat<length-EPS&&!lines.some(x=>Math.abs(x.beat-beat)<EPS))lines.push({beat,kind,number});};
 for(let i=1;i*unit<length-EPS;i++)add(i*unit,'beat',i+1);
 for(let i=1;i*sub<length-EPS;i++)add(i*sub,'sub');
 return lines.sort((a,b)=>a.beat-b.beat);
}
function handTransfer(score,n,staff){
 if(!n||!int(staff,1,2))throw Error('Selecciona una nota y una mano válida.');
 const m=score.measure(n.measure);
 if(n.staff===staff)return n.index;
 // Protect tied and irregular groups; beam layout can safely be regenerated.
 const protectedNote=a=>a.ties.length||one(a.node,'time-modification')||all(a.node,'notations').some(z=>['slur','tuplet','glissando','slide'].some(k=>one(z,k))||all(z,'ornaments').some(o=>one(o,'tremolo')))||['attack','release','end-dynamics'].some(k=>a.node.hasAttribute(k));
 if(protectedNote(n)||n.group.members.some(protectedNote))throw Error('Esta nota está vinculada: conserva las ligaduras o grupos irregulares en MuseScore.');
 if(n.rest&&one(n.node,'rest')?.getAttribute('measure')==='yes')throw Error('Selecciona una nota en lugar de un silencio de compás completo.');
 const others=n.group.members.filter(a=>a!==n);
 if(n===n.group.lead&&others.length&&others.slice(1).some(a=>a.duration>others[0].duration))throw Error('El acorde tiene duraciones independientes; cambia primero una nota no inicial.');
 const existing=[...new Set(m.notes.filter(a=>a.staff===staff).map(a=>a.voice))];
 const used=new Set(m.notes.map(a=>a.voice));
 const free=Array.from({length:64},(_,i)=>String(i+1)).find(v=>!used.has(v));
 const candidates=[...existing,free].filter(Boolean);
 const exact=candidates.filter(voice=>{const chord=(m.streams.get(staff+':'+voice)||[]).find(a=>!a.rest&&a.at===n.at)?.group;return !n.rest&&chord&&simpleChordGroup(chord,staff)&&!chord.members.some(protectedNote)&&chord.members.every(a=>a.staff===staff&&a.duration===n.duration)&&!chord.members.some(a=>a.midi===n.midi);});
 let choice=null;
 for(const voice of [...exact,...candidates.filter(v=>!exact.includes(v))]){
  const stream=m.streams.get(staff+':'+voice)||[];
  const filler=stream.length===1&&stream[0].rest&&stream[0].at===0&&stream[0].duration===m.expected&&one(stream[0].node,'rest')?.getAttribute('measure')==='yes'?stream[0]:null;
  const chord=stream.find(a=>!a.rest&&a.at===n.at)?.group;
  if(!n.rest&&chord&&simpleChordGroup(chord,staff)&&!chord.members.some(protectedNote)&&chord.members.every(a=>a.staff===staff&&a.duration===n.duration)&&!chord.members.some(a=>a.midi===n.midi)){choice={voice,chord};break;}
  if(!overlap(m,{staff,voice},n.at,n.duration,new Set(filler?[filler]:[]))){choice={voice,filler};break;}
 }
 if(!choice)throw Error('No hay una voz compatible en esa mano.');
 // Remove only beam hints of the affected source/destination voice. Pitch,
 // note duration, articulation, dynamics and other XML data stay untouched.
 for(const a of m.notes.filter(a=>a.voice===n.voice&&a.staff===n.staff||a.voice===choice.voice&&a.staff===staff))all(a.node,'beam').forEach(x=>x.remove());
 n.lock=false;n.group.members.forEach(a=>a.lock=false);
 if(choice.filler){choice.filler.lock=false;deleteNote(m,choice.filler);}
 const x=n.node,at=n.at,dur=n.duration;deleteNote(m,n);one(x,'chord')?.remove();put(x,'staff',staff);put(x,'voice',choice.voice);one(x,'accidental')?.remove();one(x,'stem')?.remove();
 if(choice.chord){add(x,'chord');m.node.insertBefore(x,choice.chord.members.at(-1).node.nextElementSibling);}
 else{const before=all(m.node,'barline').find(b=>(b.getAttribute('location')||'right')==='right')||null;tickShift(m,at-m.cursor,before);m.node.insertBefore(x,before);tickShift(m,m.cursor-at-dur,before);}
 return kids(m.node).filter(a=>a.localName==='note'&&!one(a,'grace')).indexOf(x);
}
function rollEditPlan(t,m,event,deltaBeat,mode,px){
 const from=t.measures[m.index].start+event.at/m.div;
 let target=m.index,onset=event.at,duration=event.duration;
 if(!deltaBeat||event.lock)return {target,onset,duration};
 if(mode==='left'||mode==='right'){
  const q=gridQuantum(m.div,px,m.denom),delta=Math.round(deltaBeat*m.div/q)*q;
  if(!delta)return {target,onset,duration};
  const desired=event.duration+(mode==='left'?-1:1)*delta;
  const choices=[event.duration,...DURS.map(d=>d[2]*m.div).filter(Number.isSafeInteger)].filter(d=>d>0);
  duration=choices.sort((a,b)=>Math.abs(a-desired)-Math.abs(b-desired)||a-b)[0];
  if(mode==='left')onset=event.at+event.duration-duration;
  if(onset<0||onset+duration>(m.partial?m.total:m.expected))return null;
 }else{
  const position=timelinePosition(t,from+deltaBeat,px);
  if(!position)return null;target=position.measure;onset=position.tick;
  const dest=t.measures[target].m;
  if(onset+event.duration*dest.div/m.div>(dest.partial?dest.total:dest.expected)+EPS)return null;
 }
 return {target,onset,duration};
}
// A sustained roll event can span written measures without changing the
// attack, voice, pitch or original instrument. Ambiguous/protected links
// are deliberately kept as separate written events.
function simpleSpanChord(e){return !!e&&e.group.members.length>1&&e.group.members.every(a=>!a.rest&&a.staff===e.staff&&a.voice===e.voice&&a.duration===e.duration&&!a.graceNodes?.length&&!a.lock&&!a.ties.length);}
function safeTieNote(e,continuation=false,allowChord=false){
 if(!e||e.rest||e.group.members.length!==1&&!allowChord||e.graceNodes?.length)return false;
 const n=e.node;
 if(n.querySelector('time-modification,slur,tuplet,glissando,slide,tremolo')||['attack','release','end-dynamics'].some(a=>n.hasAttribute(a))||(!e.ties.length&&e.lock))return false;
 if(e.ties.some(k=>k!=='start'&&k!=='stop')||all(n,'notations').some(a=>all(a,'tied').some(tag=>!['','1'].includes(tag.getAttribute('number')||''))))return false;
 if(continuation){
  if(n.hasAttribute('dynamics')||kids(n).some(x=>!['chord','pitch','duration','tie','instrument','voice','type','dot','accidental','stem','staff','beam','notations'].includes(x.localName)))return false;
  if(all(n,'notations').some(a=>kids(a).some(x=>x.localName!=='tied')))return false;
 }
 return true;
}
function sustainedChains(t){
 const chains=new Map(),covered=new Set(),pending=new Map();
 for(const {m,start} of t.measures)for(const e of [...m.notes].sort((a,b)=>a.at-b.at||a.index-b.index)){
  if(e.rest)continue;
  const key=e.staff+':'+e.voice+':'+e.midi,beat=start+e.at/m.div,end=beat+e.duration/m.div,previous=pending.get(key);
  if(e.ties.includes('stop')){
   pending.delete(key);
   if(previous&&Math.abs(previous.end-beat)<EPS&&safeTieNote(e,true,e.group.members.every(a=>a.staff===e.staff&&a.voice===e.voice&&a.duration===e.duration&&a.ties.length>0))&&
      e.pitch.step===previous.first.pitch.step&&e.pitch.alter===previous.first.pitch.alter&&e.pitch.octave===previous.first.pitch.octave&&
      (one(e.node,'instrument')?.getAttribute('id')||'')===(one(previous.first.node,'instrument')?.getAttribute('id')||'')){
    previous.events.push(e);previous.end=end;
    if(e.ties.includes('start'))pending.set(key,previous);
    else {chains.set(previous.first,previous);for(const n of previous.events.slice(1))covered.add(n);}
   }
  }else if(e.ties.includes('start')&&safeTieNote(e,false,e.group.members.every(a=>a.staff===e.staff&&a.voice===e.voice&&a.duration===e.duration&&a.ties.length>0)))pending.set(key,{first:e,events:[e],beat,end});
  else pending.delete(key);
 }
 return {chains,covered};
}
// Repeat logical tied figures, not independent written continuation bars.
// Planning is completed before mutation, including each destination chord.
function repeatWrittenBatch(score,events,reparse,marker,base=null,sourceScore=score){
 const t=makeTimeline(sourceScore),dest=sourceScore===score?t:makeTimeline(score),chosen=new Set(events.map(a=>a.e||a).filter(e=>e&&!e.rest));
 if(!chosen.size)throw Error('Selecciona al menos una nota.');
 const links=new Map();for(const chain of sustainedChains(t).chains.values())for(const e of chain.events)links.set(e,chain);
 const unique=new Set(),logical=[];
 const protectedNote=e=>e.graceNodes?.length||e.node.querySelector('lyric,articulations,technical,time-modification,ornaments,play,listen,footnote,level')||all(e.node,'notations').some(n=>kids(n).some(z=>z.localName!=='tied'))||(!e.ties.length&&e.lock)||['attack','release','end-dynamics','print-object'].some(k=>e.node.hasAttribute(k));
 for(const e of chosen){
  if(sourceScore.measure(e.measure)?.notes[e.index]!==e)throw Error('La selección no pertenece a esta pista.');
  const chain=links.get(e),first=chain?.first||e;
  if(e.ties.length&&!chain)throw Error('La ligadura original es incompleta, ambigua o contiene elementos protegidos.');
  if(unique.has(first))continue;unique.add(first);
  const members=chain?.events||[e];if(members.some(protectedNote)||members.slice(1).some(n=>n.node.hasAttribute('dynamics')))throw Error('Esta selección contiene indicaciones protegidas que no se repiten automáticamente.');
  const begin=t.measures[first.measure].start+first.at/sourceScore.measure(first.measure).div,last=members.at(-1),end=t.measures[last.measure].start+(last.at+last.duration)/sourceScore.measure(last.measure).div;
  logical.push({first,members,begin,end});
 }
 const a=Math.min(...logical.map(x=>x.begin)),b=Math.max(...logical.map(x=>x.end)),delta=(base??b)-a,segments=[];
 if(a+delta<-EPS||b+delta>dest.total+EPS)throw Error('La repetición no cabe exactamente. Añade compases al final.');
 for(const item of logical){
  const first=item.first,rows=[];
  for(const source of item.members){
   const from=t.measures[source.measure],begin=from.start+source.at/from.m.div+delta,end=begin+source.duration/from.m.div;
   for(const to of dest.measures){
    const lo=Math.max(begin,to.start),hi=Math.min(end,to.end);if(hi-lo<=EPS)continue;
    const m=to.m;if(m.index!==source.measure&&all(m.node,'attributes').some(x=>one(x,'transpose')))throw Error('La repetición atravesaría un cambio de transposición.');
    let at=(lo-to.start)*m.div,left=(hi-lo)*m.div;
    if(Math.abs(Math.round(at)-at)>EPS||Math.abs(Math.round(left)-left)>EPS)throw Error('La resolución de destino no conserva exactamente el fragmento.');
    at=Math.round(at);left=Math.round(left);
    const figures=DURS.map(d=>d[2]*m.div).filter(d=>Number.isSafeInteger(d)&&d>0).sort((a,b)=>b-a);
    while(left>0){const duration=figures.find(x=>x<=left);if(!duration)throw Error('No se puede escribir esa duración con las figuras disponibles.');rows.push({measure:m.index,at,duration,first});at+=duration;left-=duration;}
   }
  }
  for(const [i,row] of rows.entries()){row.tieStart=i<rows.length-1;row.tieStop=i>0;segments.push(row);}
 }
 segments.sort((a,b)=>a.measure-b.measure||a.at-b.at||a.first.staff-b.first.staff||Number(a.first.voice)-Number(b.first.voice)||b.duration-a.duration||a.first.midi-b.first.midi);
 const planned=new Map();
 for(const row of segments){
  const {first,measure,at,duration}=row,m=score.measure(measure),{staff,voice,midi}=first,key=measure+':'+staff+':'+voice;
  const rests=insertionRests(m,staff,voice,at,duration);
  if(overlap(m,{staff,voice},at,duration,new Set(rests)))throw Error('Ya hay música escrita donde se repetiría el fragmento. No se ha modificado nada.');
  const others=planned.get(key)||[];
  if(others.some(x=>x.at<at+duration&&at<x.at+x.duration&&(x.at!==at||x.duration!==duration||x.first.midi===midi)))throw Error('La repetición contiene voces o acordes de duración incompatible.');
  others.push(row);planned.set(key,others);
 }
 let updated=score;const affected=new Set(),rowsByMarker=new Map();
 // Add all chord members before adding ties: an existing tied note is
 // deliberately locked by addNote, so no partly built chord is exposed.
 for(const [i,row] of segments.entries()){
  const m=updated.measure(row.measure),first=row.first,index=addNote(m,{midi:first.midi,staff:first.staff,voice:first.voice,onset:row.at,duration:row.duration,spelling:first.pitch,dynamics:row.tieStop?null:first.node.getAttribute('dynamics')});
  const node=kids(m.node).filter(a=>a.localName==='note'&&!one(a,'grace'))[index],id=String(i);
  node.setAttribute(marker,id);if(first.node.hasAttribute('data-practica-hand'))node.setAttribute('data-practica-hand',barHand(first));const instrument=one(first.node,'instrument');if(instrument)add(node,'instrument').setAttribute('id',instrument.getAttribute('id'));
  rowsByMarker.set(id,row);affected.add(m.index);updated=reparse(serialize(updated));
 }
 for(const node of updated.part.querySelectorAll('['+marker+']')){
  const row=rowsByMarker.get(node.getAttribute(marker));const kinds=[...(row.tieStop?['stop']:[]),...(row.tieStart?['start']:[])];
  if(kinds.length){const nt=add(node,'notations');for(const type of kinds){add(node,'tie').setAttribute('type',type);add(nt,'tied').setAttribute('type',type);}}
 }
 updated=reparse(serialize(updated));for(const i of affected)fixAccidentals(updated,i);
 return reparse(serialize(updated));
}
function crossBarResizePlan(t,m,event,deltaBeat,mode,px,chain,wholeChord=false){
 const chord=simpleSpanChord(event)||!!chain&&event.group.members.length>1&&chain.events.every(e=>e.group.members.every(a=>a.staff===e.staff&&a.voice===e.voice&&a.duration===e.duration&&a.ties.length>0));
 if(!['move','right'].includes(mode)||!deltaBeat||!safeTieNote(event,false,chord)||event.ties.length&&!chain)return null;
 const oldBegin=t.measures[m.index].start+event.at/m.div,oldEnd=chain?.end??(oldBegin+event.duration/m.div);
 const q=gridQuantum(m.div,px,m.denom)/m.div,delta=Math.round(deltaBeat/q)*q;
 if(!delta)return null;
 const pos=mode==='move'?timelinePosition(t,oldBegin+deltaBeat,px):null;
 if(mode==='move'&&!pos)return {error:'La nota sale de la partitura.'};
 const target=pos?.measure??m.index,begin=pos?t.measures[target].start+pos.tick/t.measures[target].m.div:oldBegin,desired=mode==='move'?begin+oldEnd-oldBegin:oldEnd+delta;
 if(!chain&&desired<=t.measures[target].end+EPS)return null;
 if(desired<=begin+EPS||desired>t.total+EPS)return {error:'La duración no cabe. Añade compases al final o acorta la figura.'};
 const members=wholeChord&&simpleSpanChord(event)?event.group.members:[event],events=chain?.events||members,segments=[],excluded=new Set(events);let stop=desired;
 for(const span of t.measures.slice(target)){
  if(span.start>=stop-EPS)break;
  const mm=span.m,lo=Math.max(begin,span.start),hi=Math.min(stop,span.end);
  if(hi-lo<=EPS)continue;
  if(mm.index!==m.index&&all(mm.node,'attributes').some(a=>one(a,'transpose')))return {error:'No se atraviesa un cambio de transposición con una ligadura.'};
  let at=(lo-span.start)*mm.div,left=(hi-lo)*mm.div;
  if(Math.abs(Math.round(at)-at)>EPS||Math.abs(Math.round(left)-left)>EPS)return {error:'La resolución del compás de destino no permite esa duración.'};
  at=Math.round(at);left=Math.round(left);
  const figures=DURS.map(d=>d[2]*mm.div).filter(d=>Number.isSafeInteger(d)&&d>0).sort((a,b)=>b-a);
  while(left>0){const duration=figures.find(x=>x<=left);if(!duration)return {error:'No se puede escribir esa duración con las figuras disponibles.'};segments.push({measure:mm.index,at,duration});at+=duration;left-=duration;}
 }
 // The original voice is preferred. If this is one tone of a chord, a
 // different duration means it is a separate voice; choose one free across
 // the ENTIRE span and never repurpose an existing protected voice.
 if(chord&&segments.some(seg=>{const mm=t.measures[seg.measure].m,pitches=new Set(members.map(a=>a.midi));return mm.notes.some(a=>!a.rest&&a.staff===event.staff&&pitches.has(a.midi)&&!excluded.has(a)&&a.at<seg.at+seg.duration&&seg.at<a.at+a.duration)}))return {error:'Otra nota de esa misma altura ocupa el tiempo de destino.'};
 const fits=voice=>segments.every(seg=>{const mm=t.measures[seg.measure].m,rests=insertionRests(mm,event.staff,voice,seg.at,seg.duration);return !overlap(mm,{staff:event.staff,voice},seg.at,seg.duration,new Set([...excluded,...rests]));});
 let voice=event.voice;
 if(!fits(voice)){
  if(!chord||wholeChord)return {error:'La duración ocuparía otra nota o un silencio protegido de esa voz.'};
  const notes=t.measures.flatMap(({m:mm})=>mm.notes),used=new Set(notes.map(a=>a.voice)),other=new Set(notes.filter(a=>a.staff!==event.staff).map(a=>a.voice)),same=[...new Set(notes.filter(a=>a.staff===event.staff).map(a=>a.voice))].filter(v=>v!==voice&&!other.has(v));
  voice=[...same,...Array.from({length:64},(_,i)=>String(i+1)).filter(v=>!used.has(v))].find(fits);
  if(!voice)return {error:'No hay una voz independiente disponible para esta nota del acorde.'};
 }
 return {segments,duration:stop-begin,begin,target,events,members,voice};
}
function replaceSustain(score,event,plan,reparse,spelling=event.pitch){
 const members=plan.members||[event],voice=plan.voice||event.voice,delta=midiOf(spelling)-event.midi;
 const templates=members.map(member=>{
  const original=member.node.cloneNode(true),instrument=one(original,'instrument');
  const pitch=member===event?spelling:delta?spellMidi(member.midi+delta,score.measure(plan.target??event.measure).fifths):member.pitch,midi=midiOf(pitch);
  if(midi!==member.midi)applyPitch({...member,node:original},pitch);
  for(const tag of all(original,'tie'))tag.remove();
  for(const nt of all(original,'notations')){for(const tag of all(nt,'tied'))tag.remove();if(!nt.children.length)nt.remove();}
  all(original,'beam').forEach(x=>x.remove());one(original,'chord')?.remove();one(original,'stem')?.remove();put(original,'voice',voice);
  return {member,original,instrument,midi,pitch};
 });
 const affected=deleteNoteBatch(score,plan.events.map(e=>({m:score.measure(e.measure),e})));
 let updated=reparse(serialize(score)),firstIndex=-1;
 for(let i=0;i<plan.segments.length;i++){
  const seg=plan.segments[i],mm=updated.measure(seg.measure),first=templates[0];
  const index=addNote(mm,{midi:first.midi,staff:event.staff,voice,onset:seg.at,duration:seg.duration,spelling:first.pitch});
  const generated=kids(mm.node).filter(a=>a.localName==='note'&&!one(a,'grace'))[index],after=generated.nextElementSibling;
  for(let j=0;j<templates.length;j++){
   const a=templates[j];let node;
   if(i===0){node=a.original;setDuration({node},seg.duration,mm.div);mm.node.insertBefore(node,after);if(j===0)generated.remove();if(a.member===event)firstIndex=index+j;}
   else if(j===0){node=generated;if(a.instrument){const ins=add(node,'instrument');ins.setAttribute('id',a.instrument.getAttribute('id'));}}
   else{node=make(mm.node,'note');const p=add(node,'pitch');add(p,'step',a.pitch.step);if(a.pitch.alter)add(p,'alter',a.pitch.alter);add(p,'octave',a.pitch.octave);setDuration({node},seg.duration,mm.div);put(node,'voice',voice);put(node,'staff',event.staff);if(a.instrument)add(node,'instrument').setAttribute('id',a.instrument.getAttribute('id'));mm.node.insertBefore(node,after);}
   if(j>0)node.insertBefore(make(node,'chord'),node.firstChild);
   const kinds=[...(i>0?['stop']:[]),...(i<plan.segments.length-1?['start']:[])];
   if(kinds.length){const nt=one(node,'notations')||add(node,'notations');for(const type of kinds){add(node,'tie').setAttribute('type',type);add(nt,'tied').setAttribute('type',type);}}
  }
  affected.add(mm.index);updated=reparse(serialize(updated));
 }
 for(const i of affected)fixAccidentals(updated,i);
 return {score:reparse(serialize(updated)),measure:plan.target??event.measure,index:firstIndex};
}
// Transfer an unlinked, intact group to a free position in another bar. Notes
// retain their XML nodes (not generated replacements) and division conversion
// must be exact. Linked notation is protected; beam hints can be regenerated.
function moveAcross(score,n,targetIndex,onset,{merge=true,excludeMarker=null}={}){const from=score.measure(n.measure),to=score.measure(targetIndex);if(from===to){const i=relocate(from,n,onset,n.duration,{merge,excludeMarker});return Number.isInteger(i)?i:kids(from.node).filter(x=>x.localName==='note'&&!one(x,'grace')).indexOf(n.node);}const g=n.group;if(!g||g.members.some(a=>a.lock||a.node.hasAttribute('print-object')||a.rest&&one(a.node,'rest')?.getAttribute('measure')==='yes')||g.members.some((a,i)=>i>0&&g.members[i-1].node.nextElementSibling!==a.node))throw Error('Esta nota o acorde está vinculado al compás original.');
 const durations=g.members.map(a=>a.duration*to.div/from.div);if(!durations.every(d=>Number.isSafeInteger(d)&&d>0))throw Error('La resolución del compás de destino no representa esta duración.');
 if(merge&&int(onset,0,to.expected)&&(!to.mono||to.polyStaff)){const joined=joinAtDestination(from,to,n,onset,durations,{excludeMarker});if(joined!==null)return joined;}
 const rests=n.rest?[]:insertionRests(to,n.staff,n.voice,onset,durations[0]);if(!int(onset,0,to.expected)||g.members.some((a,i)=>overlap(to,a,onset,durations[i],new Set(rests))))throw Error('No cabe en el tiempo libre de esa voz del compás de destino.');
 const before=all(to.node,'barline').find(b=>(b.getAttribute('location')||'right')==='right')||null;if(before&&kids(to.node).slice(kids(to.node).indexOf(before)+1).some(x=>['note','backup','forward'].includes(x.localName)))throw Error('El compás tiene una barra interna no editable.');for(const a of g.members){clearBeamHints(from,a);clearBeamHints(to,a);}const next=g.members.at(-1).node.nextElementSibling;tickShift(from,g.lead.duration,next);
 for(const r of rests)consumeInsertionRest(to,r,onset,durations[0]);const insertIndex=before?kids(to.node).slice(0,kids(to.node).indexOf(before)).filter(x=>x.localName==='note'&&!one(x,'grace')).length:kids(to.node).filter(x=>x.localName==='note'&&!one(x,'grace')).length;
 tickShift(to,onset-to.cursor,before);g.members.forEach((a,i)=>{put(a.node,'duration',durations[i]);to.node.insertBefore(a.node,before);});tickShift(to,to.cursor-(onset+durations[0]),before);return insertIndex+g.members.indexOf(n);}
function normalizeEditingDivisions(score,target=16){
 if(score.measures.every(m=>m.div%target===0))return score;
 // Use one factor globally so inherited divisions and offset elements remain
 // coherent, including tempo and repeat marks. Pure engraving units are not scaled.
 const gcd=(a,b)=>b?gcd(b,a%b):a;
 const factor=score.measures.reduce((f,m)=>{const need=target/gcd(m.div,target);return f*need/gcd(f,need);},1);
 if(factor===1||score.measures.some(m=>m.div*factor>1e7||m.expected*factor>1e9))return score;
 const copy=parse(serialize(score),{mono:score.kind==='mono-roll',polyStaff:score.polyStaff,tempoChoices:score.tempoChoices});
 const scaleNum=(v)=>{const n=Number(v)*factor;if(!Number.isFinite(n))throw Error('Valor de tiempo incompatible.');return String(n);}
 function walk(el){
  if(['duration','offset','divisions'].includes(el.localName)&&/^[-+]?\d+(?:\.\d+)?$/.test(el.textContent.trim()))el.textContent=scaleNum(el.textContent);
  for(const key of (el.localName==='note'?['attack','release']:el.localName==='grace'?['make-time']:el.localName==='sound'?['divisions']:[]))if(el.hasAttribute(key))el.setAttribute(key,scaleNum(el.getAttribute(key)));
  kids(el).forEach(walk);
 }
 copy.measures.forEach(m=>walk(m.node));return parse(serialize(copy),{mono:score.kind==='mono-roll',polyStaff:score.polyStaff,tempoChoices:score.tempoChoices});
}
// Gesture classification is independent of the drawing scale.
const ROLL_TAP_MS=330,ROLL_HOLD_MS=550,ROLL_MOVE_PX=8;
const rollDistance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function rollIsTap(g,p,now){return !g.moved&&rollDistance(p,g)<=ROLL_MOVE_PX&&now-g.start<ROLL_HOLD_MS;}
function rollTapPair(first,next){return !!first&&first.kind===next.kind&&next.time>=first.time&&next.time-first.time<=ROLL_TAP_MS&&rollDistance(first,next)<=22;}
function rollPinchStart(a,b,x,y){const dx=Math.abs(a.x-b.x),dy=Math.abs(a.y-b.y);return {axis:dx>=dy*1.65?'time':dy>=dx*1.65?'pitch':'both',dx,dy,distance:Math.max(1,Math.hypot(dx,dy)),x,y};}
function rollPinchPlan(p,a,b){const dx=Math.abs(a.x-b.x),dy=Math.abs(a.y-b.y),d=Math.hypot(dx,dy);const factor=p.axis==='time'?dx/Math.max(1,p.dx):p.axis==='pitch'?dy/Math.max(1,p.dy):d/p.distance;return {x:p.axis==='pitch'?p.x:p.x*factor,y:p.axis==='time'?p.y:p.y*factor,cx:(a.x+b.x)/2,cy:(a.y+b.y)/2};}
function rollAnchor(beat,pitch,px,row,cx,cy,key,ruler){return {left:beat*px+key-cx,top:pitch*row+ruler-cy};}
// MIDI editor recording: quarter-beat time is independent from the final
// MusicXML tempo. A take is prepared on a private copy and committed once.
const MIDI_GRIDS=Object.freeze({'quarter':1,'eighth':.5,'sixteenth':.25,'thirtysecond':.125,'triplet':1/3});
function midiCapture({start,bpm,limit=600,onChange}){
 const held=new Map(),notes=[];let closed=false;
 const finish=(tag,t)=>{const a=held.get(tag);if(!a)return;held.delete(tag);if(t>a.start)notes.push({...a,end:Math.min(t,start+limit)});};
 return {on(m,t,tag,velocity){if(closed||!int(m,21,108)||!Number.isFinite(t)||t<start-.025||t>=start+limit||notes.length+held.size>=5000)return;
  finish(tag,t);held.set(tag,{midi:m,start:Math.max(t,start),velocity});onChange?.(notes.length+held.size);},
 off(m,t,tag){if(!closed&&Number.isFinite(t))finish(tag,t);},
 stop(t){if(!closed){for(const tag of held.keys())finish(tag,Math.min(t,start+limit));closed=true;}return notes.map(n=>({midi:n.midi,start:(n.start-start)*bpm/60,end:(n.end-start)*bpm/60}));},
 cancel(){closed=true;held.clear();notes.length=0;}};
}
// Single-voice recording uses the same measured acoustic event collector as
// free wind/voice recording. Unknown releases are not assigned a duration.
function monoTranspose(score){
 if(score.kind!=='mono-roll')return 0;
 let current=0,initial=0,seen=false;
 for(const m of score.measures)for(const a of all(m.node,'attributes'))for(const t of all(a,'transpose')){
  const chromatic=num(t,'chromatic'),octave=num(t,'octave-change',0),value=chromatic+12*octave;
  if(t.getAttribute('number')||!Number.isInteger(value)||Math.abs(value)>24)throw Error('Transposición no admitida para grabar con el micrófono.');
  if(!seen&&m.index===0){initial=current=value;seen=true;}else if(value!==current)throw Error('La partitura cambia de transposición. Graba cada sección por separado en una edición sin cambios de transposición.');
 }
 return initial;
}
function monoAcousticCapture({start,bpm,transpose=0,limit=600,onChange,captureAPI=root.PracticaWindFree}={}){
 if(!captureAPI?.capture||!Number.isFinite(start)||!Number.isFinite(bpm)||bpm<=0)throw Error('El reconocimiento melódico no está disponible.');
 const collector=captureAPI.capture({transpose,anchor:start,maxSeconds:limit});let closed=false,discarded=0;
 return {on(m,t,meta={}){if(closed||!Number.isFinite(t)||t<start||t>=start+limit||!int(m-transpose,21,108))return;if(meta.freshAttack===false&&!meta.changedPitch)return;collector.onNoteOn(m,t);onChange?.(collector.notes.length+(collector.active?1:0));},
  off(m,t,meta){if(!closed)collector.onNoteOff(m,t,meta);},
  stop(t){if(closed)return [];closed=true;const rows=collector.finish(Math.min(t,start+limit));discarded=rows.filter(n=>n.evidence!=='acoustic').length;
   return rows.filter(n=>n.evidence==='acoustic').map(n=>({midi:n.midi,start:n.start*bpm/60,end:n.end*bpm/60}));},
  cancel(){closed=true;},get discarded(){return discarded;}};
}
function midiSpans(score){return makeTimeline(score).measures.map(x=>({start:x.start,end:x.end,length:x.length,numer:x.m.numer,denom:x.m.denom,div:x.m.div,index:x.m.index}));}
function recordingPulses(spans,startBeat,bpm){
 const first=spans.find(m=>startBeat<m.end-EPS)||spans.at(-1),unit=4/first.denom,count=first.numer;
 return {first,count,unit,leadSeconds:count*unit*60/bpm};
}
function quantizedTake(source,raw,{startBeat,grid,staff,allowMix=false}){
 const step=MIDI_GRIDS[grid];if(!step||!int(staff,1,2)||!Number.isFinite(startBeat)||startBeat<0||!raw.length||raw.length>5000)throw Error('No hay una toma MIDI válida.');
 let mono=source.kind==='mono-roll';if(mono&&staff!==1)throw Error('La grabación melódica solo utiliza una voz.');
 let score=normalizeEditingDivisions(parse(serialize(source),{mono,polyStaff:source.polyStaff,tempoChoices:source.tempoChoices}),grid==='triplet'?12:8),timeline=makeTimeline(score);
 const maxEnd=Math.max(...raw.map(n=>n.end))+startBeat;
 if(!Number.isFinite(maxEnd)||maxEnd>timeline.total+640)throw Error('La toma supera la duración admitida del editor.');
 // Extend only as needed. The last written meter/key/tempo remains in force.
 while(maxEnd>timeline.total+step*.5+EPS||Math.max(...raw.map(n=>n.start))+startBeat>=timeline.total-step*.5-EPS){appendMeasure(score);score=parse(serialize(score),{mono,polyStaff:score.polyStaff,tempoChoices:score.tempoChoices});timeline=makeTimeline(score);}
 const spans=timeline.measures,startSpan=spans.find(z=>startBeat<z.end-EPS);
 if(!startSpan)throw Error('Elige un inicio dentro de la partitura.');
 if(Math.abs((startBeat-startSpan.start)/step-Math.round((startBeat-startSpan.start)/step))>1e-5)throw Error('El punto inicial no coincide con la rejilla elegida. Selecciona otro punto o subdivisión.');
 const snap=beat=>{
  const span=spans.find(z=>beat<z.end-EPS)||spans.at(-1),local=Math.max(0,beat-span.start);
  return Math.min(span.end,span.start+Math.round(local/step)*step);
 };
 // Cohorts are near-simultaneous, overlapping attacks, not successive
 // repeated notes. Use their median attack to avoid splitting a rolled
 // human chord across two adjacent grid cells.
 const ordered=raw.filter(n=>int(n.midi,21,108)&&Number.isFinite(n.start)&&Number.isFinite(n.end)&&n.end>n.start&&n.start>=-.001).map(n=>({...n})).sort((a,b)=>a.start-b.start||a.midi-b.midi);
 if(mono&&ordered.some((n,i)=>i>0&&n.start<ordered[i-1].end-EPS))throw Error('La toma contiene notas acústicas superpuestas. Revísala o repite la grabación.');
 const cohorts=[],cohortWindow=Math.min(.075,step*.28);
 for(const note of ordered){let g=cohorts.at(-1);if(!g||note.start-g.first>cohortWindow||g.notes.some(n=>n.midi===note.midi||n.end<=note.start)){g={first:note.start,notes:[]};cohorts.push(g)}g.notes.push(note);}
 for(const g of cohorts){const starts=g.notes.map(n=>n.start).sort((a,b)=>a-b),mid=starts.length>>1;g.attack=starts.length%2?starts[mid]:(starts[mid-1]+starts[mid])/2;}
 const closeGap=(end,next,duration)=>{
  const gap=next-end,releaseGrid=snap(startBeat+end),nextGrid=snap(startBeat+next);
  // A deliberately written full cell of silence remains a rest, even on a
  // fine grid where its length is smaller than the human release margin.
  const exactRest=nextGrid-releaseGrid>=step-EPS&&Math.abs(startBeat+end-releaseGrid)<=step*.14&&Math.abs(startBeat+next-nextGrid)<=step*.14;
  return !exactRest&&gap>=-EPS&&gap<=Math.min(.15,duration*.20)+EPS;
 };
 const events=[];
 for(const [i,g] of cohorts.entries()){
  const on=Math.max(startBeat,snap(startBeat+g.attack)),next=cohorts[i+1]?.attack;
  for(const n of g.notes){
   let release=n.end;
   // Long values often have a tiny finger-release gap before the next
   // attack or written barline. Close only micro-gaps (<=15% of a quarter
   // beat AND <=20% of the preceding duration). Real rests and detached
   // notes survive; sustained chord tones are not shortened.
   if(Number.isFinite(next)&&closeGap(release,next,n.end-n.start))release=next;
   const nearBar=spans.find(z=>z.end-startBeat>=release-EPS)?.end-startBeat;
   if(Number.isFinite(nearBar)&&closeGap(release,nearBar,n.end-n.start)&&(!Number.isFinite(next)||nearBar<=next+EPS))release=nearBar;
   const end=Math.min(timeline.total,Math.max(on+step,snap(startBeat+release)));
   if(end>on+EPS)events.push({midi:n.midi,on,end});
  }
 }
 events.sort((a,b)=>a.on-b.on||a.midi-b.midi);
 if(mono)for(let i=1;i<events.length;i++){if(events[i].on-events[i-1].on<=EPS)throw Error('Dos notas caen en el mismo punto. Elige una subdivisión más fina o graba más despacio.');events[i-1].end=Math.min(events[i-1].end,events[i].on);}
 if(!events.length)throw Error('No se han grabado notas válidas.');
 // A repeated physical key is not a tie: prevent overlapping copies of the
 // same pitch while keeping every distinct attack that survives quantizing.
 const byPitch=new Map(),clean=[];
 for(const a of events){const prev=byPitch.get(a.midi);if(prev&&Math.abs(prev.on-a.on)<EPS){prev.end=Math.max(prev.end,a.end);continue}if(prev&&prev.end>a.on)prev.end=a.on;byPitch.set(a.midi,a);clean.push(a);}
 const active=clean.filter(n=>n.end>n.on+EPS);
 const affected=spans.filter(z=>active.some(n=>n.on<z.end-EPS&&n.end>z.start+EPS));
 if(!affected.length)throw Error('No hay notas para insertar.');
 const mix=affected.some(({m})=>m.notes.some(n=>n.staff===staff&&!n.rest));
 if(mono&&mix)throw Error('Ya hay notas escritas en los compases de la toma. Elige compases vacíos para no reemplazarlas.');
 if(mix&&!allowMix)return {needsMix:true,notes:active.length};
 const other=new Set(score.measures.flatMap(m=>m.notes.filter(n=>n.staff!==staff).map(n=>n.voice))),own=new Set(score.measures.flatMap(m=>m.notes.filter(n=>n.staff===staff).map(n=>n.voice))),used=new Set([...own,...other]);
 const reusable=[...own].find(v=>!other.has(v)&&affected.every(({m})=>(m.streams.get(staff+':'+v)||[]).every(n=>fullMeasureRest(m,n))));
 const preferred=String(staff),voice=mono?score.monoVoice:!mix&&(reusable||(!used.has(preferred)?preferred:null))||Array.from({length:64},(_,i)=>String(i+1)).find(v=>!used.has(v));
 if(!voice)throw Error('No hay una voz musical libre para esta toma.');
 for(const span of affected){
  const {m,start,end,length}=span,quantum=step*m.div,ticks=length*m.div;
  if(!Number.isSafeInteger(Math.round(quantum))||Math.abs(quantum-Math.round(quantum))>EPS||!Number.isSafeInteger(ticks))throw Error('La resolución no permite cuantizar este compás.');
  if(grid==='triplet'&&Math.abs(length-Math.round(length))>EPS)throw Error('Los tresillos de corchea necesitan compases con un número entero de negras; usa otra subdivisión en este compás.');
  if(grid!=='triplet'&&Math.abs(ticks/quantum-Math.round(ticks/quantum))>EPS)throw Error('La subdivisión no encaja en el compás de entrada o anacrusa. Elige una más pequeña.');
  const local=active.filter(n=>n.on<end-EPS&&n.end>start+EPS),edges=new Set([0,ticks]);
  for(const a of local){edges.add(Math.round((Math.max(start,a.on)-start)*m.div));edges.add(Math.round((Math.min(end,a.end)-start)*m.div));}
  if(grid==='triplet')for(let t=0;t<=ticks;t+=Math.round(quantum))edges.add(t);
  const ts=[...edges].sort((a,b)=>a-b);
  const oldRest=(m.streams.get(staff+':'+voice)||[]).find(n=>fullMeasureRest(m,n));
  if(mono){for(const rest of m.notes.filter(n=>n.rest))deleteNote(m,rest);}else if(oldRest)deleteNote(m,oldRest);
  const after=all(m.node,'barline').find(b=>(b.getAttribute('location')||'right')==='right')||null;
  if(after&&kids(m.node).slice(kids(m.node).indexOf(after)+1).some(x=>['note','backup','forward'].includes(x.localName)))throw Error('Compás con barra interna: no se modifica la toma.');
  tickShift(m,-m.cursor,after);
  const tupleNumber=grid==='triplet'?freeTupletNumber(m):null;
  for(let i=0;i<ts.length-1;i++){
   let at=ts[i],remaining=ts[i+1]-at;
   if(grid!=='triplet'){
    const begin=start+at/m.div,group=local.filter(n=>Math.abs(n.on-begin)<EPS).sort((a,b)=>b.end-a.end||a.midi-b.midi),last=group.length?Math.max(...group.map(n=>n.end)):begin;
    // A normal chord can have unequal key releases while sharing its attack.
    // Preserve each editable duration instead of manufacturing tied fragments.
    if(group.length&&last<=end+EPS&&!local.some(n=>n.on<begin-EPS&&n.end>begin+EPS||n.on>begin+EPS&&n.on<last-EPS)&&group.every(n=>durationSpec(Math.round((n.end-n.on)*m.div),m.div))){
     group.forEach((a,j)=>{const x=make(m.node,'note');if(j)add(x,'chord');const p=spellMidi(a.midi,m.fifths),q=add(x,'pitch');add(q,'step',p.step);if(p.alter)add(q,'alter',p.alter);add(q,'octave',p.octave);add(x,'voice',voice);add(x,'staff',staff);setDuration({node:x},Math.round((a.end-a.on)*m.div),m.div);m.node.insertBefore(x,after)});
     while(i+1<ts.length&&ts[i+1]<Math.round((last-start)*m.div)-EPS)i++;
     continue;
    }
   }
   while(remaining>0){
    const dur=grid==='triplet'?Math.round(quantum):DURS.map(d=>d[2]*m.div).filter(d=>Number.isSafeInteger(d)&&d>0&&d<=remaining).sort((a,b)=>b-a)[0];
    if(!dur||dur>remaining)throw Error('No se puede escribir una figura exacta para la toma.');
    const begin=start+at/m.div,finish=start+(at+dur)/m.div;
    const sounding=local.filter(n=>n.on<=begin+EPS&&n.end>=finish-EPS).sort((a,b)=>a.midi-b.midi);
    (sounding.length?sounding:[null]).forEach((a,j)=>{
     const x=make(m.node,'note');if(j)add(x,'chord');
     if(a){const p=spellMidi(a.midi,m.fifths),q=add(x,'pitch');add(q,'step',p.step);if(p.alter)add(q,'alter',p.alter);add(q,'octave',p.octave);}
     else add(x,'rest');
     add(x,'voice',voice);add(x,'staff',staff);
     if(grid==='triplet'){
      const spec=tupletSpec(m,'3:2',m.div/2),pos=Math.round(at/quantum)%3;
      // One bracket per slot group, not per chord member.
      writeTuplet(x,spec,tupleNumber,j===0?pos:-1);
     }else setDuration({node:x},dur,m.div);
     if(a){const tieFrom=a.on<begin-EPS,tieTo=a.end>finish+EPS;
      if(tieFrom||tieTo){const nt=one(x,'notations')||add(x,'notations');for(const type of [...(tieFrom?['stop']:[]),...(tieTo?['start']:[])]){add(x,'tie').setAttribute('type',type);add(nt,'tied').setAttribute('type',type);}}}
     m.node.insertBefore(x,after);
    });
    at+=dur;remaining-=dur;
   }
  }
  tickShift(m,m.cursor-ticks,after);
 }
 score=parse(serialize(score),{mono,polyStaff:score.polyStaff,tempoChoices:score.tempoChoices});for(const {m} of affected)fixAccidentals(score,m.index,m.index,staff);
 score=parse(serialize(score),{mono,polyStaff:score.polyStaff,tempoChoices:score.tempoChoices});return {score,notes:active.length,measure:affected[0].m.index,voice};
}
// Editor-only action glyphs: one consistent, accessible SVG language.
function editorIcon(control,name,label,{caption='',compact='',iconOnly=false}={}){
 const lucide={"trash":"<path d=\"M10 11v6\" /><path d=\"M14 11v6\" /><path d=\"M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6\" /><path d=\"M3 6h18\" /><path d=\"M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2\" />","add":"<path d=\"M5 12h14\" /><path d=\"M12 5v14\" />","undo":"<path d=\"M9 14 4 9l5-5\" /><path d=\"M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5 5.5 5.5 0 0 1-5.5 5.5H11\" />","redo":"<path d=\"m15 14 5-5-5-5\" /><path d=\"M20 9H9.5A5.5 5.5 0 0 0 4 14.5 5.5 5.5 0 0 0 9.5 20H13\" />","back":"<path d=\"m15 18-6-6 6-6\" />","next":"<path d=\"m9 18 6-6-6-6\" />","close":"<path d=\"M18 6 6 18\" /><path d=\"m6 6 12 12\" />","record":"<circle cx=\"12\" cy=\"12\" r=\"1\" /><circle cx=\"12\" cy=\"12\" r=\"10\" />","view":"<path d=\"M10 5H3\" /><path d=\"M12 19H3\" /><path d=\"M14 3v4\" /><path d=\"M16 17v4\" /><path d=\"M21 12h-9\" /><path d=\"M21 19h-5\" /><path d=\"M21 5h-7\" /><path d=\"M8 10v4\" /><path d=\"M8 12H3\" />","measure":"<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\" /><path d=\"M14 2v5a1 1 0 0 0 1 1h5\" /><path d=\"M9 15h6\" /><path d=\"M12 18v-6\" />","properties":"<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\" /><path d=\"M14 2v5a1 1 0 0 0 1 1h5\" /><path d=\"M10 9H8\" /><path d=\"M16 13H8\" /><path d=\"M16 17H8\" />","fit":"<path d=\"M8 3H5a2 2 0 0 0-2 2v3\" /><path d=\"M21 8V5a2 2 0 0 0-2-2h-3\" /><path d=\"M3 16v3a2 2 0 0 0 2 2h3\" /><path d=\"M16 21h3a2 2 0 0 0 2-2v-3\" />","reset":"<path d=\"M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8\" /><path d=\"M3 3v5h5\" />","export":"<path d=\"M12 15V3\" /><path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\" /><path d=\"m7 10 5 5 5-5\" />","save":"<path d=\"M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z\" /><path d=\"M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7\" /><path d=\"M7 3v4a1 1 0 0 0 1 1h7\" />"};
 const paths={pencil:['M12 19h9','m16 3 5 5L8 21l-5 1 1-5L16 3z','m13 6 5 5'],add:['M12 5v14','M5 12h14'],undo:['M9 5 4 10l5 5','M4 10h10a5 5 0 0 1 5 5v2'],redo:['m15 5 5 5-5 5','M20 10H10a5 5 0 0 0-5 5v2'],trash:['M4 7h16','M9 7V4h6v3','M6 7l1 13h10l1-13','M10 10v7','M14 10v7'],back:['m15 18-6-6 6-6'],next:['m9 18 6-6-6-6'],close:['m6 6 12 12','M18 6 6 18'],record:['M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16Z','M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z'],view:['M4 6h16','M4 12h16','M4 18h16','M8 3v6','M16 9v6','M10 15v6'],measure:['M3 4h13v16H3z','M7 4v16','M20 9v6','M17 12h6'],properties:['M4 4h16v16H4z','M8 9h8','M8 13h8','M8 17h4'],fit:['M9 4H4v5','M15 4h5v5','M4 15v5h5','M20 15v5h-5'],reset:['M4 11a8 8 0 1 1 2 6','M4 6v5h5'],export:['M12 3v12','m7 10 5 5 5-5','M5 17v4h14v-4'],save:['M4 4h13l3 3v13H4z','M8 4v6h8V4','M8 20v-6h8v6'],note:['M10 17V4l8-2v12','M10 17a3 2 0 1 1-3-2 3 2 0 0 1 3 2','M18 14a3 2 0 1 1-3-2 3 2 0 0 1 3 2'],rest:['m10 3 5 6-5 4 4 5-4 3'],copy:['M8 3H5a2 2 0 0 0-2 2v12','M8 7h11a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z'],paste:['M9 5H6a2 2 0 0 0-2 2v14h16V7a2 2 0 0 0-2-2h-3','M9 3h6v4H9z','M8 12h8','M8 16h8'],repeat:['m17 2 4 4-4 4','M3 11V8a2 2 0 0 1 2-2h16','m7 22-4-4 4-4','M21 13v3a2 2 0 0 1-2 2H3'],broom:['m14 11 7-7','m11 10 3 3','M4 13l7-3 3 3-3 7H3z','m6 15 3 3','m3 17 2 2'],cross192:['M6 6l12 12M6 18L18 6'],dots192:['M4 12h1m6 0h1m6 0h1'],transpose192:['M7 20V4L3 8M7 4l4 4M17 4v16l4-4M17 20l-4-4'],interval192:['M4 7h9M4 17h9M18 7v10M15 12h6'],audition192:['M4 17v-6a8 8 0 0 1 16 0v6M4 13h4v7H5a1 1 0 0 1-1-1zM20 13h-4v7h3a1 1 0 0 0 1-1z'],hands192:['M3 5h18v14H3zM9 5v14M15 5v14M8 5h2v8H8zM14 5h2v8h-2z'],sliders192:['M3 7h5m5 0h8M3 17h10m5 0h3M8 4h5v6H8zM13 14h5v6h-5z'],grid192:['M4 4h16v16H4zM4 12h16M12 4v16'],eye192:['M2 12Q12 -3 22 12Q12 27 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0'],help192:['M9 9a3 3 0 1 1 5 2q-2 1-2 3M12 17v.1M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0'],repeat192:['M3 4h10v10H3zM16 10h5v10H11v-3M15 4h5m-2.5-2.5v5'],range:['M3 8V5h3M18 5h3v3M21 16v3h-3M6 19H3v-3','M8 9v6M12 9v6M16 9v6']};
 control.classList.add('pse-icon-action');if(iconOnly)control.classList.add('pse-icon-only');control.setAttribute('aria-label',label);control.title=label;
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','2');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
 if(lucide[name])svg.innerHTML=lucide[name];else for(const d of paths[name]||paths.properties){const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',d);svg.append(path);}
 const span=document.createElement('span');span.className='pse-icon-caption';span.textContent=caption||label;control.replaceChildren(svg,span);if(compact){const short=document.createElement('span');short.className='pse-icon-short';short.textContent=compact;control.append(short);control.classList.add('pse-has-short');}return control;
}
/* Keep measure tools inside the editor's existing modal. In mobile Safari a
   second native modal can leave a backdrop with an offscreen sheet. */
function mountMeasurePanel(panel,host,onCancel){
 if(!host?.isConnected||!host.open)throw Error('El editor no está abierto.');
 const prior=document.activeElement,layer=document.createElement('div');layer.className='pse-measure-overlay';layer.setAttribute('role','presentation');panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('open','');panel.tabIndex=-1;layer.append(panel);
 const locked=[...host.children].map(node=>[node,!!node.inert]);for(const [node] of locked)node.inert=true;
 // Keep editor shortcuts from reaching the hidden underlying grid.
 layer.addEventListener('keydown',e=>e.stopPropagation());
 let closed=false;const cancel=e=>{e.preventDefault();e.stopImmediatePropagation();onCancel();};const keys=e=>{if(e.key==='Escape'){cancel(e);return;}if(e.key==='Tab'){const focusable=[...panel.querySelectorAll('button:not(:disabled),select:not(:disabled),input:not(:disabled),[tabindex="0"]')].filter(n=>n.getClientRects().length&&!n.closest('[inert],[hidden]'));if(!focusable.length){e.preventDefault();panel.focus();return;}const first=focusable[0],last=focusable.at(-1);if(!panel.contains(document.activeElement)){e.preventDefault();first.focus();return;}if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}}};
 const dismiss=()=>{if(closed)return;closed=true;host.removeEventListener('cancel',cancel,true);host.removeEventListener('keydown',keys,true);observer?.disconnect();layer.remove();for(const [node,value] of locked)node.inert=value;if(prior?.isConnected&&prior.getClientRects().length)try{prior.focus({preventScroll:true})}catch{};};
 const observer=typeof MutationObserver==='function'?new MutationObserver(()=>{if(!host.open||!host.isConnected)dismiss();}):null;
 try{host.append(layer);host.addEventListener('cancel',cancel,true);host.addEventListener('keydown',keys,true);observer?.observe(host,{attributes:true,attributeFilter:['open']});(panel.querySelector('button')||panel).focus({preventScroll:true});}catch(e){dismiss();throw e;}return dismiss;
}
// One inline decision and progress area, in the existing sheet. No native
// confirm/dialog, no second top layer, and no editor shortcuts while working.
function measureOperationPanel(panel,body,error,onDirectCancel=null){
 const decision=document.createElement('section');decision.className='pse-measure-decision';decision.hidden=true;
 const heading=document.createElement('h3'),description=document.createElement('p'),actions=document.createElement('div'),back=document.createElement('button'),accept=document.createElement('button');actions.className='pse-note-actions';
 back.type=accept.type='button';back.className='pse-button';accept.className='pse-button pse-danger';back.textContent='Cancelar';actions.append(back,accept);decision.append(heading,description,actions);panel.append(decision);
 let phase='',origin=null,task=null;
 const show=(mode,title,text)=>{phase=mode;body.hidden=true;body.inert=true;decision.hidden=false;panel.dataset.measurePhase=mode;heading.textContent=title;description.textContent=text;description.setAttribute('role','status');actions.hidden=mode==='working';};
 function reset(){phase='';task=null;body.hidden=false;body.inert=false;decision.hidden=true;delete panel.dataset.measurePhase;const h=panel.querySelector('.pse-header button');if(h)h.disabled=false;}
 function cancel(){if(phase==='working')return false;if(phase==='confirm'){reset();if(onDirectCancel)onDirectCancel();else origin?.focus({preventScroll:true});return false;}return true;}
 function fail(e){reset();error.classList.add('pse-error');error.textContent=e?.message||String(e);error.tabIndex=-1;error.focus();error.scrollIntoView?.({block:'nearest'});}
 async function run(title,fn){if(phase==='working')return;show('working',title,'Preparando los compases…');const h=panel.querySelector('.pse-header button');if(h)h.disabled=true;panel.focus({preventScroll:true});
  // Let the browser paint the state before parsing a large MusicXML document.
  try{await new Promise(r=>setTimeout(r,32));if(!panel.isConnected)return;await fn(text=>{if(!panel.isConnected)throw Error('La edición se cerró antes de aplicar los cambios.');description.textContent=text;});reset();}catch(e){if(panel.isConnected)fail(e);}
 }
 function confirm(title,text,label,fn,button){if(phase==='working')return;origin=button;task=fn;show('confirm',title,text);accept.textContent=label;back.focus({preventScroll:true});}
 back.onclick=()=>cancel();accept.onclick=()=>{const fn=task;if(fn)fn();};
 return {confirm,run,cancel};
}
function open({xml,originalMscz=null,onSave,recoveryRecord,practice,onSaveFile,onExportNative,onExportHtml,onClose,initialMeasure=0,initialTitle,mono=false,polyStaff=false,tempoChoices=[],partDraft=false,partLabel="",commonMeterTempo=false,fixedMeasureCount=false,saveLabel='Guardar copia',reviewPlan=null,reviewPages=[],workspace=null,initialStaff=1,durationPreference=null,initialDirty=false,draftHandle=null,keepOpenAfterSave=true}={}){
 if(root.PulsoEditor?.isOpen?.()||document.querySelector('.pse-dialog[open]'))throw Error('Ya hay una partitura abierta en el editor.');
 const reparse=x=>parse(x,{mono,polyStaff,tempoChoices});const durationKey='practica.editor.reuseDuration.v1',savedReuse=()=>{try{return root.localStorage?.getItem(durationKey)==='true'}catch{return false}};
 let score=normalizeEditingDivisions(reparse(xml),1680),mi=Math.max(0,Math.min(score.measures.length-1,Number(initialMeasure)||0)),selected=-1,dirty=!!initialDirty,busy=false,history=[],future=[],closed=false;
 if(!reviewPlan&&createdScore(score)){const original=serialize(score);if(normalizeChordGroups(score,{includeAll:true})){score=reparse(serialize(score));history.push({xml:original,mi,selected:-1});dirty=true;}}

 const omr=root.PracticaOMRReview,reviewMode=!!(omr&&reviewPlan?.measures?.length);if(reviewMode){const pending=omr.annotate(score.doc,reviewPlan);if(pending.length){mi=pending[0].measureIndex;selected=pending[0].notes[0]?.index||0}}
 const isReviewNote=event=>!!(reviewMode&&event?.node.hasAttribute(omr.NOTE));const reviewRows=()=>reviewMode?omr.pending(score.doc):[];
 const n=(tag,text='',cls='',attrs={})=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));return e;};
 const s=(tag,attrs,text)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(text)e.textContent=text;return e;};
 const button=(label,fn,cls='')=>{const b=n('button',label,'pse-button '+cls,{type:'button'});b.onclick=fn;return b};
 function field(label,options,value,fn,disabled=false){const l=n('label','','pse-field'),sel=n('select','', '',{'aria-label':label});for(const [v,t] of options)sel.append(n('option',t,'',{value:v}));sel.value=String(value);sel.disabled=disabled;sel.onchange=()=>fn(sel.value);l.append(n('span',label),sel);return l;}
 function input(label,type,value,attrs={}){const l=n('label','','pse-field'),i=n('input','','',{type,value,'aria-label':label,...attrs});l.append(n('span',label),i);return [l,i];}
 const dlg=n('dialog','','pse-dialog pse-piano-dialog',{'aria-label':mono?'Editor melódico':'Editor de piano'}),head=n('header','','pse-header'),headerText=n('div'),body=n('main','','pse-body'),footer=n('footer','','pse-footer'),status=n('p','','pse-message',{role:'status','aria-live':'polite'}),navigation=n('div','','pse-navigation'),settings=n('div','','pse-fields pse-piano-structure'),reviewBar=n('div','','pse-omr-editor-bar'),grid=n('div','','pse-staff pse-piano-grid',{role:'region','aria-label':mono?'Barras melódicas editables':'Barras de piano editables',tabindex:'-1'}),inspector=n('div','','pse-fields'),actions=n('div','','pse-note-actions'),addBox=n('details','','pse-piano-add'),summary=n('p','','pse-copy');
 const [titleLabel,titleInput]=input('Título','text',initialTitle||str(score.doc.documentElement,'movement-title')||str(one(score.doc.documentElement,'work'),'work-title')||'',{maxlength:90});// A clean native import can be downloaded byte for byte. Compare the
 // full model too: saving an edited copy can reset the dirty flag.
 const nativeSession=root.PracticaNativeEdits?.session(!initialDirty&&!recoveryRecord&&!reviewMode?originalMscz:null,originalMscz?serialize(score):null,titleInput.value.trim());
 titleInput.oninput=()=>{dirty=true;checkpointDraft()};if(partDraft&&!workspace)titleInput.disabled=true;if(workspace)titleInput.oninput=()=>{workspace.setTitle(titleInput.value);checkpointDraft();};
 let zoom=1,pitchZoom=1,xBase=88,rollView=null,gesture=null,points=new Map(),pinch=null,zoomFrame=0,lastTap=null,holdTimer=0,contextMenu=null,addMode=false,addStaff=!mono&&initialStaff===2?2:1,editAnchor=null,addVoice=mono?score.monoVoice:'1',addFigure=durationPreference?.addFigure||1,reuseDuration=durationPreference?.reuseDuration??savedReuse(),lastDuration=durationPreference?.lastDuration??null;const LAST_INSERT='data-practica-last-insert';
 let editableHands=new Set([addStaff]);
 const canEditNote=e=>!!e&&(mono||editableHands.has(e.staff));
 const handSignature=()=>[...editableHands].sort().join(',');
 let tupletRatio="",tupletPicking=false,tupletSelection=new Set();
 const preview=root.PracticaEditorPreview();
 function listen(note,measure,delta=0){
  if(!note||note.rest||transportPlaying||transportPending||closed)return;
  const info=one(one(score.doc.documentElement,'part-list'),'score-part'),defs=all(info,'midi-instrument');
  const id=note.node&&one(note.node,'instrument')?.getAttribute('id'),def=defs.find(d=>d.getAttribute('id')===id)||defs[0];
  const program=num(def,'midi-program',1)-1,bank=num(def,'midi-bank',1)-1;
  let shift=0;
  if(mono)for(let i=measure;i>=0;i--){
   const tr=score.measure(i).node.querySelector('attributes > transpose');
   if(tr){shift=num(tr,'chromatic')+12*num(tr,'octave-change');break;}
  }
  const tone=root.PracticaEnsemble?.noteTimbre({playback:{program,bank}}, {})||(program===0?'piano':'gm-'+program);
  preview.sound(note.midi+delta+shift,tone,mixRow(partKey,note.staff).volume*mixState.master/10000);
 }
 let expressionXml=null,expressionPending=null;
 let fragment=null,draftAudio=null,draftMaster=null,transportModel=null,transportBeat=null,transportEpoch=0,transportPending=false,transportPlaying=false,transportOrigin=0,transportTimer=null,transportFrame=0,transportQueue=[],transportIndex=0,transportNodes=[],transportAudition=null,transportAuditionXml=null,transportResume=null,transportFinished=false;
 const transportIcons={start:['M5 5v14','m19 5-10 7 10 7z'],play:['m8 5 12 7-12 7z'],pause:['M9 5v14','M15 5v14'],stop:['M6 6h12v12H6z']};
 function transportIcon(b,key,label){b.setAttribute('aria-label',label);b.title=label;b.classList.add('pse-icon-action','pse-icon-only');const svg=s('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':2,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'});for(const d of transportIcons[key])svg.append(s('path',{d}));b.replaceChildren(svg);return b;}
 const firstBeatBtn=transportIcon(button('Inicio',()=>transportSeek(0,false),'pse-transport-control'),'start','Ir al principio');
 const transportPlayBtn=transportIcon(button('Reproducir',()=>transportPlaying||transportPending?pauseTransport():playTransport(),'pse-transport-control pse-transport-play'),'play','Reproducir borrador');
 const transportStopBtn=transportIcon(button('Detener',()=>transportSeek(0,true),'pse-transport-control'),'stop','Detener reproducción');
 let cachedTimeline, timelineScore;
 function editorTimeline(){
  if(timelineScore!==score){cachedTimeline=makeTimeline(score);timelineScore=score;}
  return cachedTimeline;
 }
 let chainScore,chainModel;
 function editorChains(){if(chainScore!==score){chainModel=sustainedChains(editorTimeline());chainScore=score;}return chainModel;}
 let tempoCache=null;
 function tempoMap(){
  const tl=editorTimeline();
  if(tempoCache?.tl===tl)return tempoCache;
  const marks=workspace?.tempoMarks?workspace.tempoMarks(tl):tl.measures.flatMap(s=>selectedTempoMarks(s.m).map(t=>({...t,beat:s.start+t.at/s.m.div,index:s.m.index})));
  const byMeasure=tl.measures.map(()=>[]),points=[];
  for(const t of [...marks].sort((a,b)=>a.beat-b.beat)){
   const last=points.at(-1),choice=tempoChoices.find(c=>Math.abs(c.beat-t.beat)<1e-6);
   if(last&&Math.abs(last.beat-t.beat)<1e-6){
    if(choice?Math.abs(last.bpm-choice.value)<1e-6:last.explicit&&!t.explicit)continue;
    points.pop();
   }
   points.push(t);
  }
  for(const t of points){
   const s=tl.measures[t.index];if(s)byMeasure[t.index].push({...t,at:Math.round((t.beat-s.start)*s.m.div)});
  }
  return tempoCache={tl,points,byMeasure};
 }
 function tempoAtBeat(beat){
  const points=tempoMap().points;
  let lo=0,hi=points.length;
  while(lo<hi){const mid=(lo+hi)>>1;if(points[mid].beat<=beat+1e-6)lo=mid+1;else hi=mid;}
  return points[lo-1]||{beat:0,index:0,bpm:120,unit:'quarter',dots:0,rate:120};
 }
 function openTempo(index=transportMeasure(),tick=null){
  if(busy||reviewMode)return;
  advanced.open=false;
  const {tl,points}=tempoMap(),span=tl.measures[index],m=span.m;
  const at=tick??(transportBeat!=null?Math.round((transportBeat-span.start)*m.div):editAnchor?.measure===index?editAnchor.tick:0);
  const cursor=span.start+clamp(at,0,Math.round(span.length*m.div)-1)/m.div;
  const active=tempoAtBeat(cursor);
  if(transportPlaying||transportPending)pauseTransport({announce:false});
  const panel=n('dialog','','pse-local-panel pse-tempo-panel',{'aria-label':'Metrónomo'}),bar=n('header'),body=n('section'),footer=n('footer');
  const close=button('×',()=>panel.close());close.setAttribute('aria-label','Cerrar metrónomo');
  bar.append(n('strong','Metrónomo'),close);
  const [tempoLabel,tempoName]=input('Texto de tempo (oculta la cifra impresa)','text',active.tempoText||active.node?.querySelector('direction-type > words')?.textContent||'',{maxlength:100,placeholder:'Moderately'});
  const [label,rate]=input('Pulsos por minuto','number',active.rate,{min:5,max:1000,step:'any',inputmode:'decimal'});
  const error=n('span','','pse-tempo-error',{role:'alert'}),hint=n('span','','pse-tempo-hint');
  const unit=field('Figura del pulso',[['whole','Redonda'],['half','Blanca'],['quarter','Negra'],['eighth','Corchea'],['16th','Semicorchea'],['32nd','Fusa'],['64th','Semifusa']],active.unit,preview);
  const dotted=field('Puntillo',[[0,'Sin puntillo'],[1,'Con puntillo']],active.dots,preview);
  const figure=unit.querySelector('select'),dot=dotted.querySelector('select');
  const positions=[],seen=new Set();
  function place(beat,i,text){
   const key=beat.toFixed(6);
   if(!seen.has(key)){seen.add(key);positions.push({beat,index:i,text});}
  }
  place(active.beat,active.index,'Tempo vigente · compás '+tl.measures[active.index].m.number);
  place(0,0,'Inicio de la obra');
  place(span.start,index,'Desde el compás '+m.number);
  place(cursor,index,'Desde el cursor · compás '+m.number);
  for(const mark of points)place(mark.beat,mark.index,'C. '+tl.measures[mark.index].m.number+' · '+tempoMarkLabel(mark));
  let target=positions[0];
  const quantum=tupletGridQuantum(m,tupletRatio,pxBeat());
  for(let t=quantum;t<span.length*m.div;t+=quantum)place(span.start+t/m.div,index,'C. '+m.number+' · tiempo '+beatLabel(t,m.div));
  const where=field('Aplicar en',positions.map((p,i)=>[i,p.text]),0,v=>{target=positions[+v];const mark=points.find(p=>Math.abs(p.beat-target.beat)<1e-6);tempoName.value=mark?.tempoText||mark?.node?.querySelector('direction-type > words')?.textContent||'';preview();});
  function preview(){
   const bpm=Number(rate.value)*BEAT_UNIT[figure.value]*(dot.value==='1'?1.5:1);
   const s=tl.measures[target.index];
   hint.textContent='C. '+s.m.number+' · '+beatLabel(Math.round((target.beat-s.start)*s.m.div),s.m.div)+' · ♩ = '+Number(bpm.toFixed(3));
   error.textContent='';
   return bpm;
  }
  const controls=n('div','','pse-rate-controls'),pair=n('div','','pse-tempo-pair');
  function step(delta){rate.value=clamp((Number(rate.value)||active.rate)+delta,5,1000);preview();}
  const less=button('−',()=>step(-1)),more=button('+',()=>step(1));
  less.setAttribute('aria-label','Bajar un pulso');more.setAttribute('aria-label','Subir un pulso');
  controls.append(less,rate,more);label.append(controls);rate.oninput=preview;
  const taps=[],tap=button('Marcar el pulso',()=>{
   const now=performance.now();if(now-taps.at(-1)>2000)taps.length=0;
   taps.push(now);if(taps.length>6)taps.shift();
   if(taps.length>1){rate.value=clamp(Math.round(60000*(taps.length-1)/(now-taps[0])),5,1000);preview();}
   tap.textContent='Marcar el pulso · '+taps.length;
  });
  const apply=button('Aplicar tempo',async()=>{
   const bpm=preview(),value=Number(rate.value),s=tl.measures[target.index];
   if(value<5||value>1000||bpm<5||bpm>1000){error.textContent='Usa un valor entre 5 y 1000 pulsos y entre 5 y 1000 negras por minuto.';return;}
   const edit={...target,tempoText:tempoName.value.trim(),rate:value,unit:figure.value,dots:Number(dot.value),bpm,tick:Math.round((target.beat-s.start)*s.m.div)};
   apply.disabled=true;
   try{
    if(workspace?.tempoEdit)await workspace.tempoEdit(edit,tl,serialize(score),mi);
    else mutate(()=>applyTempo(score.measure(edit.index),value,edit.tick,edit.unit,edit.dots,edit.tempoText));
    panel.close();
   }catch(e){error.textContent=e.message;apply.disabled=false;}
  },'pse-primary');
  pair.append(unit,dotted);body.append(label,tap,pair,tempoLabel,where,hint,error);
  if(commonMeterTempo&&!workspace?.tempoEdit){apply.disabled=true;error.textContent='Este tempo se comparte con la obra original. Edítalo en la partitura completa.';}
  footer.append(apply);panel.append(bar,body,footer);dlg.append(panel);
  panel.onclose=()=>panel.remove();panel.onkeydown=e=>{if(e.key==='Enter'&&e.target===rate){e.preventDefault();apply.click();}};
  preview();panel.showModal();
 }
 function transportMeasure(){if(transportBeat===null)return mi;const spans=(transportPlaying||transportPending?transportModel.timeline:editorTimeline()).measures;let a=0,b=spans.length-1;while(a<b){const mid=(a+b)>>1;if(transportBeat<spans[mid].end-EPS)b=mid;else a=mid+1;}return spans[a].m.index;}
 function refreshTransport(){
  const active=transportPlaying||transportPending,label=active?'Pausar reproducción':'Reproducir borrador';
  if(transportPlayBtn.title!==label)transportIcon(transportPlayBtn,active?'pause':'play',label);
  transportPlayBtn.setAttribute('aria-pressed',String(active));transportPlayBtn.disabled=busy||!score.measures.some(m=>m.notes.some(n=>!n.rest))&&!referenceRows().some(r=>r.notes.length);
  firstBeatBtn.disabled=transportMeasure()===0&&!(transportBeat>EPS)&&!(editAnchor?.measure===0&&editAnchor.tick>0);
  transportStopBtn.disabled=!active&&!(transportBeat>EPS);
  const position=transportMeasure(),measureSelect=navigation.querySelector('select');
  if(measureSelect&&measureSelect.value!==String(position))measureSelect.value=String(position);
  const previous=navigation.querySelector('[aria-label="Compás anterior"]'),next=navigation.querySelector('[aria-label="Compás siguiente"]');
  if(previous)previous.disabled=position===0;
  if(next)next.disabled=position>=score.measures.length-1;const spans=editorTimeline().measures,span=spans[position],b=transportBeat??(span.start+(editAnchor?.measure===position?editAnchor.tick/span.m.div:0));quickLabel.textContent=String(span.m.number).padStart(2,'0')+'.'+Math.max(1,Math.floor((b-span.start)*span.m.denom/4)+1);const mark=tempoAtBeat(b),caption=tempoMarkLabel(mark);if(tempoQuick.textContent!==caption){tempoQuick.textContent=caption;root.PracticaMusic?.paintTempo(tempoQuick);tempoQuick.title='Ajustar tempo · '+caption;tempoQuick.setAttribute('aria-label',tempoQuick.title);}
 }
 // One written beat drives the preview, roll, transport and track ruler.
 function editorCursorBeat(t=editorTimeline()){
  const span=t.measures[mi];return transportBeat??(span.start+(editAnchor?.measure===mi?editAnchor.tick/span.m.div:0));
 }
 function followOverviewCursor(){
  const x=editorCursorBeat()*(Number(overview.dataset.zoom)||overviewStep()),available=Math.max(0,overview.clientWidth-overviewGutter());
  if(available>24&&(x<overview.scrollLeft+8||x>overview.scrollLeft+available-12))setLinkedScroll(overview,Math.max(0,x-available*.3));
 }
 let rollCursorOverlay=null,visualClock=null,transportUiTime=-Infinity;
 function drawTransportCursor(follow=false){
  updateOverviewCursor();
  if(follow&&viewMode==='staff')followOverviewCursor();
  if(transportBeat===null&&viewMode!=='bars'){repaintStaffSelection();return;}
  if(viewMode==='bars'&&rollView){
   let line=rollView.querySelector('[data-transport-cursor]');const x=editorCursorBeat()*pxBeat();
   if(!line){line=s('line',{y1:0,y2:rollHeight(),stroke:'#ed645a','stroke-width':2,'pointer-events':'none','data-transport-cursor':'true'});rollView.append(line);}
   // A narrow composited HTML layer moves independently of the piano roll's
   // large SVG. Updating the SVG stroke every frame repaints its whole surface.
   if(transportPlaying){
    if(!rollCursorOverlay?.isConnected||rollCursorOverlay.parentElement!==rollView.parentElement){rollCursorOverlay=n('span','','pse-roll-play-cursor',{'aria-hidden':'true'});rollCursorOverlay.style.cssText='position:absolute;top:0;left:'+KEY_WIDTH+'px;height:'+rollHeight()+'px;width:2px;background:#ed645a;pointer-events:none;z-index:2;will-change:transform';rollView.parentElement.append(rollCursorOverlay);}
    if(line.style.display!=='none')line.style.display='none';
    rollCursorOverlay.style.transform='translate3d('+x+'px,0,0)';rollCursorOverlay.dataset.beat=String(editorCursorBeat());
   }else{rollCursorOverlay?.remove();rollCursorOverlay=null;line.style.display='';line.setAttribute('x1',x);line.setAttribute('x2',x);}
   if(follow){const left=grid.scrollLeft,available=grid.clientWidth-KEY_WIDTH;if(x<left||x>left+available-24)grid.scrollLeft=Math.max(0,x-available*.22);}
  }else if(viewMode==='staff'&&staffStrip)staffStrip.update(Math.max(0,transportMeasure()-staffMeasureOffset),null,Math.max(0,transportBeat-staffBeatOffset),staffHost,follow,{},transportPlaying);
 }
 function fullTransport(){return root.PulsoTimbres?.engineFor?.(draftAudio)==='complete'}
 function editorAudioClock(now){
  const base=root.PracticaTiming?.outputTime(draftAudio,null,now,performance.timeOrigin)??draftAudio.currentTime;
  return fullTransport()?root.PracticaMSBasic?.outputTime?.(draftAudio,now,base)??base:base;
 }
 function beatFromAudioTime(audioTime){return clamp((transportAudition||transportModel).beatAt(audioTime-transportOrigin),transportAudition?0:transportModel.startBeat,transportAudition?.end??transportModel.timeline.total);}
 function transportPerformanceNow(){return beatFromAudioTime(editorAudioClock(performance.now()));}
 // Interpolate display frames between audio render quanta. The visual
 // estimate never drifts more than 18 ms from the measured output clock;
 // scheduling, pause and completion continue using that actual clock.
 function visualAudioTime(measured,now){
  const prev=visualClock;if(!prev||now-prev.now>120||Math.abs(measured-prev.measured)>.15){visualClock={time:measured,now,measured};return measured;}
  const predicted=prev.time+Math.max(0,now-prev.now)/1000,error=measured-predicted;
  const time=Math.max(prev.time,clamp(predicted+clamp(error*.12,-.003,.003),measured-.018,measured+.018));
  visualClock={time,now,measured};return time;
 }
 function transportNow(){if(!transportPlaying||!draftAudio)return transportBeat;const beat=transportPerformanceNow();return transportAudition?transportAudition.written(beat):beat;}
 function silenceTransport(){
  transportEpoch++;clearInterval(transportTimer);cancelAnimationFrame(transportFrame);transportTimer=null;transportFrame=0;
  for(const a of transportNodes){try{a.o.stop();}catch{}try{a.o.disconnect();a.v?.disconnect();}catch{}}
  transportNodes=[];transportPlaying=false;transportPending=false;root.PracticaOutput?.livePerformance(draftAudio,180);visualClock=null;transportUiTime=-Infinity;refreshTransport();
 }
 function pauseTransport({clear=false,announce=true}={}){
  const was=transportPlaying||transportPending;if(transportPlaying){const at=transportPerformanceNow();transportBeat=transportNow();transportResume=transportAudition?{at,written:transportBeat,xml:transportAuditionXml}:null;}silenceTransport();
  if(clear){fragment=null;transportBeat=null;transportResume=null;transportFinished=false;}drawTransportCursor(false);refreshTransport();if(was&&announce)setStatus('Reproducción pausada.');
 }
 function transportSeek(i,stop=false){
  const resume=!stop&&(transportPlaying||transportPending);pauseTransport({clear:true,announce:false});
  goto(i,true);transportBeat=editorTimeline().measures[mi].start;drawTransportCursor(true);refreshTransport();
  if(resume)playTransport();else if(stop)setStatus('Reproducción detenida.');
 }
 function transportJump(delta){transportSeek(transportMeasure()+delta,false);}
 function scheduleTransport(){
  if(!transportPlaying)return;const now=draftAudio.currentTime,look=now+(fullTransport() ? .60 : .16);
  transportNodes=transportNodes.filter(a=>a.until>now);
  while(transportIndex<transportQueue.length&&transportOrigin+(transportAudition||transportModel).secAt(transportQueue[transportIndex].beat)<look){
   const note=transportQueue[transportIndex++],at=Math.max(now,transportOrigin+(transportAudition||transportModel).secAt(note.beat)),end=transportOrigin+(note.audioEndSec??(transportAudition||transportModel).secAt(note.end)),duration=end-at;if(duration<=.006)continue;
   const channel=mixRow(note.partId||partKey,note.staff),level=(channel.preview??channel.volume)/100;
   if(!level)continue;
   const ex=note.expression;
   let a;try{a=note.percussion?root.PracticaEnsemble.drum(draftAudio,note.midi,at,note.velocity,level*100,draftMaster,note.timbre):root.PulsoTimbres?.play(draftAudio,note.midi,at,duration,'guide',false,ex?{...ex,songGain:level}:{mixOnly:true,gain:level*Math.sqrt((note.velocity||88)/88),sampleVelocity:note.velocity||88},draftMaster,note.timbre||transportModel.timbre)}catch{}
   if(!a){silenceTransport();setStatus('No se pudo reproducir el sonido MS Basic de '+(note.timbre||transportModel.timbre)+'.',true);return;}
   if(a)transportNodes.push({...a,until:note.percussion?Math.max(end,at+.9)+.25:end+.25});
  }
 }
 function advanceTransport(){
  if(!transportPlaying)return;
  const now=performance.now(),measured=editorAudioClock(now),actualBeat=beatFromAudioTime(measured),visualBeat=beatFromAudioTime(visualAudioTime(measured,now));
  transportBeat=transportAudition?transportAudition.written(visualBeat):visualBeat;drawTransportCursor(true);
  if(now-transportUiTime>=100){transportUiTime=now;refreshTransport();}
  if(actualBeat>=(transportAudition?.end??fragment?.end??transportModel.timeline.total)-EPS){transportBeat=transportAudition?transportAudition.written(actualBeat):actualBeat;silenceTransport();drawTransportCursor(false);transportResume=null;transportFinished=true;if(loopPlayback){transportBeat=transportModel.startBeat;transportFinished=false;playTransport();return;}fragment=null;setStatus('Reproducción finalizada.');return;}
  transportFrame=requestAnimationFrame(advanceTransport);
 }
 async function playTransport(){
  preview.stop();
  if(transportPlaying||transportPending||busy||closed||recordDialog)return;
  try{const rows=rowsNow(),solo=rows.some(r=>rowMix(r).solo&&!rowMix(r).mute);
   const enabled=new Set(rows.filter(r=>{const state=rowMix(r);return !state.mute&&(!solo||state.solo);}).map(r=>r.id));
   transportModel=draftPlayback(score,workspace?.playback?.(enabled)||[],tempoMap().points);
   transportModel.unmappedDrums=workspace?.unmappedDrums?.(enabled);
   transportModel.notes=transportModel.notes.filter(note=>{
    const state=mixRow(note.partId||partKey,note.staff);note.level=1;
    return !state.mute&&(!solo||state.solo);
   });
   if(fragment){
    const {start,end,keys}=fragment;
    transportModel.startBeat=start;
    transportModel.notes=transportModel.notes.filter(a=>a.end>start+EPS&&a.beat<end-EPS&&(!keys||keys.has(a.sourceKey)));
   }
  }catch(e){fragment=null;setStatus(e.message,true);return;}
  if(!transportModel.notes.length){fragment=null;setStatus(transportModel.unmappedDrums?'Percusión sin asignación MIDI. Revisa el instrumento de origen.':'No hay notas que reproducir.');return;}
  if(transportBeat===null){const span=transportModel.timeline.measures[mi];transportBeat=span.start+(editAnchor?.measure===mi?editAnchor.tick/span.m.div:0);}
  if(transportFinished||transportBeat>=transportModel.timeline.total-EPS){transportBeat=transportModel.startBeat;transportResume=null;transportFinished=false;}
  transportBeat=Math.max(transportModel.startBeat,transportBeat);
  if(transportBeat>=transportModel.gapStart-EPS&&transportBeat<transportModel.gapEnd-EPS)transportBeat=transportModel.gapEnd;
  const request=++transportEpoch;transportPending=true;refreshTransport();
  try{
   const C=root.AudioContext||root.webkitAudioContext;if(!C)throw Error('Audio no disponible.');
   if(!draftAudio||draftAudio.state==='closed'){draftAudio=new C();root.PulsoTimbres?.setContextPianoBank?.(draftAudio,'msbasic');draftMaster=draftAudio.createGain();draftMaster.gain.value=1;draftMaster.connect(root.PracticaOutput?.output(draftAudio)||draftAudio.destination);}
   draftMaster.gain.value=mixState.master/100;await draftAudio.resume();if(request!==transportEpoch||closed)return;
   transportAudition=null;transportAuditionXml=null;
   const local=serialize(score),full=workspace?.playbackXml?workspace.playbackXml(local):local;
   let expressionWarning='';
   if(root.PulsoImport?.read&&hasDraftExpression(full)){
    setStatus('Leyendo articulaciones y matices…');
    try{
     if(expressionXml!==full||!expressionPending){expressionXml=full;expressionPending=root.PulsoImport.read(new File([full],'borrador.musicxml',{type:'application/vnd.recordare.musicxml+xml'}));}
     const piece=await expressionPending;if(request!==transportEpoch||closed)return;
     const enriched=enrichDraftExpression(transportModel.notes,piece);transportModel.notes=enriched.rows;
     if(enriched.missing)expressionWarning=' · algunas marcas no se pudieron asociar';
    }catch(e){if(request!==transportEpoch||closed)return;expressionXml=null;expressionPending=null;expressionWarning=' · matices no disponibles para este borrador';}
   }
   if(!fragment&&root.PulsoScoreNav?.editorAudition){const edges=[...transportModel.timeline.measures.map(x=>x.start),transportModel.timeline.total];setStatus('Comprobando repeticiones…');const audition=await root.PulsoScoreNav.editorAudition(full,edges,transportModel.notes,transportModel);if(request!==transportEpoch||closed)return;transportAudition=audition;transportAuditionXml=full;}
   setStatus('Preparando MS Basic…');
   const timbres=[...new Set(transportModel.notes.map(n=>n.timbre||transportModel.timbre))];
   if(!root.PulsoTimbres?.prepareScore)throw Error('MS Basic no disponible.');await root.PulsoTimbres.prepareScore(draftAudio,timbres,{ensemble:true,output:draftMaster});
   if(draftAudio.state!=='running')await draftAudio.resume();
   if(request!==transportEpoch||closed)return;
   const audioRows=transportAudition?.rows||transportModel.notes,compatible=transportResume&&transportResume.xml===transportAuditionXml&&Math.abs(transportResume.written-transportBeat)<EPS,at=transportAudition?(compatible?transportResume.at:transportAudition.seek(transportBeat,0)):transportBeat;
   const to=transportAudition?.end??fragment?.end??transportModel.timeline.total,baseClock=transportAudition||transportModel,metric=draftMetricClock(baseClock,transportModel.timeline);
   const expressive=root.PracticaOutput?.get?.().expressive!==false;
   const melody=expressive?root.PracticaMelody?.analyze(audioRows,{clock:metric,endBeat:to}):null;
   const lead=melody?.melody??[],rubatoRows=audioRows.map(n=>({...n,duration:n.writtenDuration??((n.writtenEnd??n.end)-n.beat)}));
   const remap=new Map(audioRows.map((n,i)=>[n,rubatoRows[i]])),rubatoLead=lead.map(n=>remap.get(n)).filter(Boolean);
   const phr=rubatoLead.length?root.PracticaAccompaniment.phraseAnalysis(rubatoRows,metric,to,{leadNotes:rubatoLead,harmonyNotes:rubatoRows}):null;
   const expressiveClock=root.PracticaRubato?.build(metric,rubatoRows,{endBeat:to,lead:rubatoLead,phrases:phr?.phrases,intensityPoints:phr?.points,expressive,preserveTempo:root.PracticaRubato?.authoredTempoText(full)===true})||metric;
   // The transport, metrical clock and every instrument use the same
   // reversible time-map. Rebuild only on audition start, never per frame.
   if(transportAudition)transportAudition={...transportAudition,secAt:expressiveClock.secAt,beatAt:expressiveClock.beatAt,rubato:expressiveClock.rubato};
   else transportModel={...transportModel,secAt:expressiveClock.secAt,beatAt:expressiveClock.beatAt,rubato:expressiveClock.rubato};
   const clock=transportAudition||transportModel,atSec=clock.secAt(at);transportResume=null;transportQueue=realizeDraftExpression(audioRows,clock,to,transportModel.timeline,melody).filter(n=>(n.audioEndSec??clock.secAt(n.end))>atSec+EPS).map(n=>n.beat<at?{...n,beat:at}:n);
   if(!transportQueue.length){silenceTransport();setStatus('No quedan notas desde este punto. Vuelve al principio.');return;}
   const output=root.PracticaOutput;if(output?.preparePerformance&&root.PulsoTimbres?.estimateTone){
    const master=mixState.master/100,prefs=output.get(),mixSignature=rowsNow().map(row=>{const x=rowMix(row);return [row.id,x.volume,x.mute,x.solo]});
    const volumeKey=['editor',root.PracticaAccompaniment.PHRASE_VERSION,output.fingerprint(full),output.fingerprint(mixSignature),mixState.master,root.PulsoTimbres.engineFor?.(draftAudio),prefs.expressive,prefs.pedalMode,fragment?output.fingerprint([...(fragment.keys||[]),fragment.start,fragment.end]):'whole'].join('|');
    const previous=output.performancePlan(draftAudio,volumeKey);
    if(previous?.method==='preflight'&&atSec>0)output.preparePerformance(draftAudio,[],{key:volumeKey});
    else{
     const specs=realizeDraftExpression(audioRows,clock,to,transportModel.timeline,melody).map(n=>{
      const level=(mixRow(n.partId||partKey,n.staff).volume??100)/100,ex=n.expression?{...n.expression,songGain:level}:{mixOnly:true,gain:level*Math.sqrt((n.velocity||88)/88),sampleVelocity:n.velocity||88};
      return {midi:n.midi,on:clock.secAt(n.beat),end:n.audioEndSec??clock.secAt(n.end),kind:'guide',timbre:n.timbre||transportModel.timbre,expression:n.percussion?null:ex,percussion:n.percussion,velocity:n.velocity,volume:level*100};
     }).filter(n=>n.volume>0);
     let analyzed=null;
     if(root.PulsoTimbres.preflight&&prefs.automatic&&master>0){
      let timer;setStatus('Analizando el volumen del borrador…');
      try{analyzed=await Promise.race([root.PulsoTimbres.preflight(draftAudio,specs,volumeKey,{outputGain:master,valid:()=>request===transportEpoch&&!closed}),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),1250)})]);}catch{}finally{clearTimeout(timer);}
      if(request!==transportEpoch||closed)return;
     }
     if(analyzed)output.prepareMeasuredPerformance(draftAudio,analyzed,{key:volumeKey});
     else if(previous?.method==='estimated')output.preparePerformance(draftAudio,[],{key:volumeKey,reserve:.04,allowBoost:true});
     else{const estimates=specs.map(n=>{const e=root.PulsoTimbres.estimateTone(draftAudio,n);return {...e,peak:e.peak*master,rms:e.rms==null?undefined:e.rms*master,segments:e.segments?.map(x=>({...x,peak:x.peak*master,rms:x.rms==null?undefined:x.rms*master}))};});output.preparePerformance(draftAudio,estimates,{key:volumeKey,reserve:.04,allowBoost:true,replace:true});}
    }
   }
   transportIndex=0;transportOrigin=draftAudio.currentTime+(fullTransport() ? .15 : .04)-(transportAudition||transportModel).secAt(at);transportPending=false;transportPlaying=true;visualClock=null;transportUiTime=-Infinity;refreshTransport();
   setStatus('Reproduciendo borrador · '+(root.PulsoTimbres.describe?.(draftAudio)||'MS Basic')+(transportAudition?' · Repeticiones':'')+(clock.rubato?' · Rubato':'')+expressionWarning+(transportModel.unmappedDrums?' · Se omiten golpes sin asignación MIDI':''),!!expressionWarning||!!transportModel.unmappedDrums);
   scheduleTransport();if(transportPlaying){transportTimer=setInterval(scheduleTransport,35);advanceTransport();}
  }catch(e){if(request!==transportEpoch||closed)return;silenceTransport();setStatus(e.message||'No se pudo reproducir el borrador.',true);}
 }
 function hideTransport(){if(document.hidden&&(transportPlaying||transportPending))pauseTransport();}
 document.addEventListener('visibilitychange',hideTransport);

 let viewMode='bars',staffSignature=null,staffLayout=null,staffStrip=null,staffRequest=0,staffPending=null,staffMeasureOffset=0,staffBeatOffset=0,multi=false,retainedSelection=false,selection=new Set(),clipboard=workspace?.trackClipboard?.notes||[],selectionLoss=null;
 // The last accidental deselection is UI-only, not an edit of the score.
 function selectionState(){return {keys:[...selection],multi,retainedSelection,mi,selected,staff:addStaff,hands:[...editableHands],point:editAnchor?{...editAnchor}:null};}
 function lostSelectionBefore(){return multi&&selection.size>0?selectionState():null;}
 function noteSelectionLoss(before){if(before)selectionLoss={before,after:selectionState(),undone:false};}
 function sameSelectionState(a){return !!a&&a.multi===multi&&a.retainedSelection===retainedSelection&&a.selected===selected&&(selected<0||a.mi===mi)&&a.staff===addStaff&&a.hands.length===editableHands.size&&a.hands.every(h=>editableHands.has(h))&&a.keys.length===selection.size&&a.keys.every(k=>selection.has(k));}
 function canUndoSelection(redo=false){return !!selectionLoss&&selectionLoss.undone===redo&&sameSelectionState(redo?selectionLoss.before:selectionLoss.after);}
 function restoreLostSelection(redo=false){
  if(!canUndoSelection(redo))return false;
  const a=redo?selectionLoss.after:selectionLoss.before;selection=new Set(a.keys);editableHands=new Set(a.hands);addStaff=a.staff;handSelect.querySelector('select').value=String(addStaff);multi=a.multi;retainedSelection=a.retainedSelection;mi=a.mi;selected=a.selected;editAnchor=a.point?{...a.point}:null;
  selectionLoss.undone=!redo;selectionButton.setAttribute('aria-pressed',String(multi&&!retainedSelection));grid.classList.toggle('pse-roll-select-active',multi&&!retainedSelection);lastTap=null;setStatus(redo?'Selección deshecha.':'Selección recuperada.');render(true);return true;
 }
 const staffHost=n('div','','pse-native-staff',{role:'region','aria-label':'Partitura editable'});staffHost.hidden=true;
 let staffBoundary=null,repeatStart=null,staffBusy=false,staffRendering=false,staffPreviewError=false;
 const staffRetry=button('Reintentar vista previa',()=>paintStaff());staffRetry.hidden=true;
 const staffTools=n('div','','pse-notation-tools',{role:'group','aria-label':'Herramientas de notación'});staffTools.hidden=true;
 const staffBack=button('Volver',()=>changeView('bars'),'pse-notation-back');staffBack.setAttribute('aria-label','Volver a barras del piano');staffBack.title='Volver a barras del piano';
 const staffMulti=button('Varias notas',()=>{
  staffBoundary=null;clearMeasureSelection();const was=multi&&!retainedSelection;selectionLoss=null;addMode=false;
  if(was){retainedSelection=!!selection.size;multi=retainedSelection;}
  else{if(selected>=0)selection.add(mi+':'+selected);multi=true;retainedSelection=false;selected=-1;}
  selectionButton.setAttribute('aria-pressed',String(multi&&!retainedSelection));render(true);
 },'pse-notation-select');
 const staffCompases=button('Compases',()=>{
  staffBoundary=null;selected=-1;selection.clear();multi=retainedSelection=false;selectionButton.setAttribute('aria-pressed','false');
  if(rangeMode){clearMeasureSelection();render();return;}
  rangeMode=rangeMultiple=true;measureRange=[mi,mi];measureAnchor=null;setStatus('Toca el primero y el último compás para seleccionar el intervalo.');refreshMeasureColumns();render();
 },'pse-notation-select');
 const staffUndo=button('↶',undo),staffRedo=button('↷',redo);staffUndo.setAttribute('aria-label','Deshacer notación');staffRedo.setAttribute('aria-label','Rehacer notación');
 const noteTools=n('div','','pse-notation-context'),rangeTools=n('div','','pse-notation-context'),boundaryTools=n('div','','pse-notation-context pse-notation-boundaries'),staffHint=n('span','','pse-notation-hint',{'aria-live':'polite'});
 const slurBtn=button('Ligadura',()=>mutate(()=>applySlur(score,selectedEvents()),{keepSelection:true}));
 slurBtn.setAttribute('aria-label','Ligadura de expresión');
 const staccatoBtn=button('Staccato',()=>mutate(()=>applyArticulation(score,selectedEvents(),'staccato'),{keepSelection:true})),tenutoBtn=button('Tenuto',()=>mutate(()=>applyArticulation(score,selectedEvents(),'tenuto'),{keepSelection:true})),accentBtn=button('Acento',()=>mutate(()=>applyArticulation(score,selectedEvents(),'accent'),{keepSelection:true}));
 const matiz=n('select','','',{ 'aria-label':'Matiz de intensidad'});matiz.append(n('option','Matiz…','',{value:''}),...NOTATION_DYNAMICS.map(tone=>n('option',tone,'',{value:tone})));matiz.onchange=()=>{const tone=matiz.value,events=selectedEvents();if(tone&&events.length===1)mutate(()=>applyDynamic(score,events[0],tone),{keepSelection:true});matiz.value='';};
 const removalSelect=label=>n('select','','pse-remove-notation',{'aria-label':label});
 const removeNote=removalSelect('Quitar marca de nota'),removeRange=removalSelect('Quitar marca de compases'),removeBoundary=removalSelect('Quitar marca de barra');
 const removalScope=()=>({events:selectedEvents(),range:rangeMode&&measureRange?measureRange:null,staff:mono?1:addStaff});
 let removalChoices=[],rangeRemovalChoices=[],removalMemo=null,boundaryMemo=null;
 function scopedRemovalMarks(){
  const scope=removalScope(),key=scope.range?'range:'+scope.range.join(':')+':'+scope.staff:scope.events.map(({e})=>e.measure+':'+e.index).sort().join(';');
  if(removalMemo?.score===score&&removalMemo.key===key)return removalMemo.rows;
  const rows=notationRemovalMarks(score,scope);removalMemo={score,key,rows};return rows;
 }
 function scopedBoundaryMarks(){
  const source=workspace?.revision?.()||score.doc;
  if(boundaryMemo?.source===source&&boundaryMemo.boundary===staffBoundary)return boundaryMemo.rows;
  const rows=writtenBoundaryMarks(source,staffBoundary);boundaryMemo={source,boundary:staffBoundary,rows};return rows;
 }
 function fillRemoval(select,choices){const key=choices.map(m=>m.id+'|'+m.label).join('\n');if(select.dataset.choices!==key){select.dataset.choices=key;select.replaceChildren(n('option','Quitar marca…','',{value:''}),...choices.map(m=>n('option',m.label,'',{value:m.id})));}select.hidden=!choices.length;select.disabled=staffBusy||busy;}
 for(const sel of [removeNote,removeRange])sel.onchange=()=>{const id=sel.value;sel.value='';if(!id)return;const structural=sel===removeRange&&rangeRemovalChoices.find(m=>m.id===id);if(structural)staffStructure(structural.edit);else mutate(()=>removeNotationMark(score,id,removalScope()),{keepSelection:true});};
 removeBoundary.onchange=()=>{const item=removalChoices.find(m=>m.id===removeBoundary.value);removeBoundary.value='';if(item)staffStructure(item.edit);};
 const noteCresc=button('Crescendo',()=>staffHairpin('crescendo')),noteDim=button('Diminuendo',()=>staffHairpin('diminuendo'));
 const voiceBtns=[1,2].map(v=>{
  const b=button(String(v),()=>writeVoice(v),'pse-written-voice');b.title='Asignar a la voz '+v;b.setAttribute('aria-label',b.title);return b;
 });
 function writeVoice(v){
  const events=selectedEvents().filter(x=>!x.e.rest);
  if(!events.length)return;
  mutate(()=>{
   const touched=new Set();
   for(const {m,e} of events){
    if(e.lock||e.ties.length)throw Error('La nota está vinculada a otra figura.');
    e.node.setAttribute('data-practica-voice',v);e.node.setAttribute('data-pse-target','1');touched.add(m.index);
   }
   for(const k of touched){
    let m=score.measure(k);
    for(const e of m.notes.filter(e=>e.rest&&replaceableRest(e)))deleteNote(m,e);
    for(const e of m.notes.filter(e=>!e.rest&&e.node.hasAttribute('data-pse-target'))){
     if(e.group.members.some(a=>!a.node.hasAttribute('data-pse-target'))){
      separatePitch(m,e,voiceId(e.staff,v));e.group.members=e.group.members.filter(a=>a!==e);e.group.lead=e.group.members[0];
     }else put(e.node,'voice',voiceId(e.staff,v));
    }
    for(const e of m.notes.filter(e=>!e.rest&&!e.node.hasAttribute('data-pse-target'))){
     if(events.some(x=>x.m.index===k&&x.e.staff===e.staff&&x.e.at<e.at+e.duration&&e.at<x.e.at+x.e.duration)){
      put(e.node,'voice',voiceId(e.staff,3-v));e.node.setAttribute('data-practica-voice',3-v);
     }
    }
   }
   score=reparse(serialize(score));selection.clear();let result;
   for(const k of touched)for(const e of score.measure(k).notes)if(e.node.hasAttribute('data-pse-target')){
    e.node.removeAttribute('data-pse-target');selection.add(k+':'+e.index);result={measure:k,index:e.index};
   }
   return result;
  },{keepSelection:true});
 }
 function editWrittenChord(){
  const target=selectedEvents().find(({e})=>!e.rest);if(!target)return;
  const {m,e}=target,api=root.PracticaEngraving;
  const p=n('dialog','','pse-local-panel',{'aria-label':'Cifrado de acorde'}),bar=n('header'),body=n('section'),footer=n('footer');
  const [label,text]=input('Símbolo de acorde','text',api.readChord(m,e.at),{placeholder:'C, Am, G7, D/F♯…',maxlength:24});
  const err=n('div','','pse-tempo-error',{role:'alert'});
  const apply=()=>{try{const chord=api.parseChord(text.value);mutate(()=>api.setChord(m,e.at,chord),{keepSelection:true});p.close();}catch(e){err.textContent=e.message;}};
  bar.append(n('strong','Cifrado de acorde'),button('×',()=>p.close()));body.append(label,n('small','Deja el campo en blanco para quitar el cifrado.'),err);
  footer.append(button('Aplicar',apply,'pse-primary'));p.append(bar,body,footer);dlg.append(p);p.onclose=()=>p.remove();p.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();apply();}};p.showModal();text.focus();
 }
 noteTools.append(button('Cifrado',editWrittenChord,'pse-edit-chord'),button('Calderón',()=>mutate(()=>{
   const seen=new Set();for(const {e} of selectedEvents()){
    const x=e.group.lead.node;if(seen.has(x))continue;seen.add(x);
    const old=x.querySelector('notations > fermata');if(old)old.remove();else add(one(x,'notations')||add(x,'notations'),'fermata','normal').setAttribute('type','upright');
   }
  },{keepSelection:true}),'pse-fermata'));
 const stemBtn=button('↕ Plica',()=>mutate(()=>flipStems(score,selectedEvents()),{keepSelection:true}),'pse-stem');
 stemBtn.title='Invertir plica y grupo de barras (X)';noteTools.append(...voiceBtns,stemBtn);
 noteTools.append(removeNote,slurBtn,staccatoBtn,tenutoBtn,accentBtn,matiz,noteCresc,noteDim);
 const crescBtn=button('Crescendo',()=>staffHairpin('crescendo')),dimBtn=button('Diminuendo',()=>staffHairpin('diminuendo')),rangeRepeat=button('Repetir compases',()=>{if(measureRange)staffStructure({kind:'repeat',start:measureRange[0],end:measureRange[1],times:2});});
 const firstVolta=button('Casilla 1ª',()=>{if(measureRange)staffStructure({kind:'volta',start:measureRange[0],end:measureRange[1],number:'1'});}),secondVolta=button('Casilla 2ª',()=>{if(measureRange)staffStructure({kind:'volta',start:measureRange[0],end:measureRange[1],number:'2'});});
 firstVolta.title='Añadir casilla de primera al intervalo seleccionado';secondVolta.title='Añadir casilla de segunda al intervalo seleccionado';
 rangeTools.append(removeRange,rangeRepeat,firstVolta,secondVolta,crescBtn,dimBtn);
 const doubleBtn=button('Doble barra',()=>staffStructure({kind:'double-bar',boundary:staffBoundary,atDisplayedStart:staffBoundary===staffMeasureOffset&&staffMeasureOffset>0})),startRepeatBtn=button('Inicio repetición',()=>{if(staffBoundary===null||staffBoundary>=score.measures.length)return;repeatStart=staffBoundary;setStatus('Inicio de repetición elegido. Selecciona la barra final y pulsa Fin repetición.');updateStaffTools();}),endRepeatBtn=button('Fin repetición',()=>{if(staffBoundary===null)return;const start=repeatStart??staffMeasureOffset,end=staffBoundary-1;if(end<start){setStatus('Selecciona una barra posterior al inicio de repetición.',true);return;}staffStructure({kind:'repeat',start,end,times:2});}),breakBtn=button('Salto de sistema',()=>staffSystemBreak()),pageBreakBtn=button('Salto de página',()=>staffSystemBreak(true));
 boundaryTools.append(removeBoundary,doubleBtn,startRepeatBtn,endRepeatBtn,breakBtn,pageBreakBtn);
 const staffSignatureBtn=button('Tono / compás',()=>openSignatureChanges(signatureTarget()),'pse-notation-signature');
 staffSignatureBtn.setAttribute('aria-label','Cambiar tonalidad o compás');
 const layoutMode=n('select','','pse-layout-mode',{'aria-label':'Vista de partitura'});
 for(const [value,name] of [['line','Continua'],['systems','Sistemas'],['pages','Página completa']])layoutMode.add(new Option(name,value));
 const pageNav=n('select','','pse-page-nav',{'aria-label':'Ir a página'});pageNav.hidden=true;
 let staffZoom=1;
 const zoomValueStaff=button('100 %',()=>scaleStaff(1)),staffLess=button('−',()=>scaleStaff(staffZoom/1.2)),staffLarger=button('+',()=>scaleStaff(staffZoom*1.2));
 staffLess.title='Reducir partitura';staffLarger.title='Ampliar partitura';zoomValueStaff.title='Restablecer zoom';
 function scaleStaff(z){
  const old=staffZoom;staffZoom=Math.max(.35,Math.min(4,z));
  const host=staffHost,x=host.scrollLeft+host.clientWidth/2,y=host.scrollTop+host.clientHeight/2;
  if(staffStrip?.svg)staffStrip.svg.style.zoom=String(staffZoom);
  zoomValueStaff.textContent=Math.round(100*staffZoom)+' %';
  host.scrollLeft=x*staffZoom/old-host.clientWidth/2;host.scrollTop=y*staffZoom/old-host.clientHeight/2;
 }
 pageNav.onchange=()=>staffStrip?.svg.querySelector('[data-sheet="'+pageNav.value+'"]')?.scrollIntoView({block:'start',inline:'nearest'});
 layoutMode.onchange=()=>{staffSignature=null;staffStrip=null;pageNav.hidden=layoutMode.value==='line';paintStaff();};
 staffHost.addEventListener('wheel',e=>{if(!e.ctrlKey&&!e.metaKey)return;e.preventDefault();scaleStaff(staffZoom*Math.exp(-e.deltaY*.006));},{passive:false});
 const staffPrimary=n('div','','pse-notation-primary');staffPrimary.append(staffBack,layoutMode,pageNav,staffLess,zoomValueStaff,staffLarger,staffMulti,staffCompases,staffSignatureBtn,staffUndo,staffRedo);staffTools.append(staffPrimary,noteTools,rangeTools,boundaryTools,staffHint,staffRetry);
 function signatureTarget(){
  if(viewMode==='staff'&&staffBoundary!==null)return staffBoundary;
  if(rangeMode&&measureRange)return measureRange[0];
  return transportMeasure();
 }
 function openSignatureChanges(index){
  if(closed||busy||staffBusy||reviewMode)return;
  const m=score.measure(index);
  if(!m){setStatus('Selecciona el comienzo de un compás escrito.',true);return;}
  pauseTransport({clear:true,announce:false});
  const panel=n('section','','pse-navmarks-panel pse-signature-panel',{'aria-label':'Cambios de tonalidad y compás'});
  panel.append(n('h2','Desde el compás '+m.number),n('p','El cambio comienza aquí y permanece hasta la siguiente indicación escrita. Las alturas y duraciones de las notas no se transponen ni se recortan.'));
  const statusLabel=n('p','','pse-navmarks-message',{'role':'alert'}),actions=n('div','','pse-navmarks-actions');
  const fieldFor=(label,select)=>{const wrap=n('label');wrap.append(n('span',label),select);return wrap;};
  const selectFor=(label,values,current)=>{const sel=n('select','','',{'aria-label':label});for(const [v,t] of values)sel.append(n('option',t,'',{value:v}));sel.value=String(current);return sel;};
  const armatureValue=m.fifths+':'+m.mode,keyValues=keys().map(([v,label])=>{const f=Number(v.split(':')[0]);return [v,(f===0?'Sin alteraciones':Math.abs(f)+(f<0?' ♭':' ♯'))+' · '+label];});
  if(!keyValues.some(([v])=>v===armatureValue))keyValues.unshift([armatureValue,'Armadura original ('+m.fifths+')']);
  const keySelect=selectFor('Nueva tonalidad',keyValues,armatureValue);
  const scope=workspace?.signatureEdit&&workspace.partNames().length>1?selectFor('Aplicar tonalidad a',[['track','Pista actual · tonalidad escrita'],['all','Todas las pistas · respetar transposición']],'track'):null;
  const keyForm=n('div','','pse-signature-form');keyForm.append(fieldFor('Tonalidad',keySelect));if(scope)keyForm.append(fieldFor('Ámbito',scope));
  const allowMeter=!!workspace?.signatureEdit||(!commonMeterTempo&&!fixedMeasureCount);
  const counts=Array.from({length:32},(_,i)=>[i+1,String(i+1)]),denoms=[1,2,4,8,16,32,64].map(d=>[d,String(d)]);
  if(!counts.some(([v])=>v===m.numer))counts.unshift([m.numer,String(m.numer)]);
  if(!denoms.some(([v])=>v===m.denom))denoms.unshift([m.denom,String(m.denom)]);
  const numerator=selectFor('Numerador del compás',counts,m.numer),denominator=selectFor('Denominador del compás',denoms,m.denom);
  const meterFields=n('div','','pse-navmarks-form');meterFields.append(fieldFor('Numerador',numerator),fieldFor('Denominador',denominator));
  const meterForm=n('div','','pse-signature-form');meterForm.append(n('strong','Compás '+(workspace?'· todas las pistas':'')),meterFields);
  let dismiss,applying=false;
  const cancel=button('Cancelar',()=>{if(!applying)dismiss();});
  const run=async operation=>{
   if(applying)return;applying=true;keyApply.disabled=meterApply.disabled=cancel.disabled=true;
   statusLabel.textContent='Comprobando el cambio…';
   try{await operation();dismiss();setStatus('Cambio de partitura aplicado.');}
   catch(e){statusLabel.textContent=e.message;applying=false;keyApply.disabled=false;meterApply.disabled=!allowMeter;cancel.disabled=false;}
  };
  const keyApply=button('Aplicar tonalidad',()=>run(async()=>{
   const [f,mode]=keySelect.value.split(':');
   if(!['major','minor'].includes(mode))throw Error('Selecciona una tonalidad mayor o menor.');
   if(workspace?.signatureEdit&&scope?.value==='all')await workspace.signatureEdit({kind:'key-change',index,fifths:Number(f),mode,scope:'all'},index);
   else{
    // Prepare and validate the entire local edit before it becomes undoable.
    let next=reparse(serialize(score));applyKey(next.measure(index),Number(f),mode);next=reparse(serialize(next));
    let end=index;while(end+1<next.measures.length&&!next.measures[end+1].explicitKey)end++;
    fixAccidentals(next,index,end);next=reparse(serialize(next));
    mutate(()=>{score=next;return {measure:index,index:-1};});
   }
  }),'pse-primary');keyForm.append(keyApply);
  const meterApply=button('Aplicar compás',()=>run(async()=>{
   const numer=Number(numerator.value),denom=Number(denominator.value);
   if(workspace?.signatureEdit)await workspace.signatureEdit({kind:'meter-change',index,numer,denom},index);
   else{
    if(!allowMeter)throw Error('Abre el editor completo de pistas para cambiar el compás.');
    const next=reparse(serialize(score));applyMeter(next,index,numer,denom);const validated=reparse(serialize(next));
    mutate(()=>{score=validated;return {measure:index,index:-1};});
   }
  }),'pse-primary');meterApply.disabled=!allowMeter;meterForm.append(meterApply);if(!allowMeter)meterForm.append(n('p','El compás es común a toda la obra. Ábrela en el editor completo de pistas.'));
  actions.append(cancel);panel.append(keyForm,meterForm,statusLabel,actions);dismiss=mountMeasurePanel(panel,dlg,()=>{if(!applying)dismiss();});
 }
 function staffHairpin(kind){
  if(rangeMode&&measureRange)mutate(()=>applyHairpin(score,measureRange[0],measureRange[1],mono?1:addStaff,kind),{keepSelection:true});
  else mutate(()=>applyNoteHairpin(score,selectedEvents(),kind),{keepSelection:true});
 }
 function staffSystemBreak(page=false){
  if(staffBoundary===null||staffBoundary<=staffMeasureOffset||staffBoundary>=score.measures.length){setStatus('El salto debe separar dos compases escritos.',true);return;}
  staffStructure({kind:page?'page-break':'system-break',boundary:staffBoundary});
 }
 async function staffStructure(edit){
  if(staffBusy||busy||reviewMode)return;
  if(!workspace&&(commonMeterTempo||fixedMeasureCount)){setStatus('Las marcas de estructura pertenecen a la obra completa. Abre el editor multipista.',true);return;}
  staffBusy=true;updateStaffTools();const focus=mi;
  try{
   if(workspace?.notationEdit)await workspace.notationEdit(edit,focus);
   else mutate(()=>{
    const source=serialize(score),next=['repeat','volta','remove-navigation'].includes(edit.kind)?root.PracticaNavigationEdit.edit(source,edit.kind==='remove-navigation'?{removeId:edit.removeId}:edit):editWrittenBoundary(source,edit);
    score=reparse(next);return {measure:focus,index:-1};
   });
   if(edit.kind==='repeat'||edit.kind==='remove-navigation')repeatStart=null;
  }catch(e){setStatus(e.message,true);}finally{staffBusy=false;updateStaffTools();if(viewMode==='staff')paintStaff();}
 }
 function updateStaffTools(){
  if(viewMode!=='staff')return;
  staffBack.hidden=modeSwitch.getBoundingClientRect().width>0;
  const events=selectedEvents(),range=rangeMode&&measureRange,boundary=staffBoundary!==null;
  staffMulti.setAttribute('aria-pressed',String(multi&&!retainedSelection));staffCompases.setAttribute('aria-pressed',String(!!rangeMode));staffUndo.disabled=staffBusy||!canUndoSelection()&&!history.length&&!workspace?.canUndo();staffRedo.disabled=staffBusy||!canUndoSelection(true)&&!future.length&&!workspace?.canRedo();
  staffSignatureBtn.hidden=reviewMode;staffSignatureBtn.disabled=staffBusy||busy||signatureTarget()>=score.measures.length;
  voiceBtns.forEach((b,i)=>{b.hidden=mono&&!polyStaff;b.setAttribute('aria-pressed',String(events.length>0&&events.every(({e})=>e.voice===voiceId(e.staff,i+1))));});
  noteTools.hidden=!events.length||boundary||!!range;rangeTools.hidden=!range||boundary;boundaryTools.hidden=!boundary;
  const navigationalRemoval=m=>{
   const nav=navigationState(),label=(m.kind==='repeat'?'Repetición':m.kind==='repeat-start'?'Inicio de repetición':m.kind.startsWith('volta')?'Casilla '+m.number:navLabel(m))+' · '+nav.numbers[m.start]+(m.end!==m.start?'–'+nav.numbers[m.end]:'')+(m.dependentCount?' (incluye casillas asociadas)':'');
   return {id:'navigation:'+m.id,label,edit:{kind:'remove-navigation',removeId:m.id}};
  };
  if(boundary){
   let structural=[];try{structural=scopedBoundaryMarks();}catch{}
   removalChoices=structural.map(m=>({id:m.kind,label:m.label,edit:{kind:m.kind,boundary:staffBoundary}}));
   const nav=navigationState();
   for(const m of nav.marks.filter(m=>['repeat','repeat-start','volta','volta-start'].includes(m.kind)&&((!m.implicit&&m.start===staffBoundary)||(m.end+1===staffBoundary&&!m.kind.endsWith('-start'))))){
    removalChoices.push(navigationalRemoval(m));
   }
   fillRemoval(removeBoundary,removalChoices);
  }else if(events.length||range){
   const marks=scopedRemovalMarks();
   rangeRemovalChoices=range?navigationState().marks.filter(m=>['repeat','repeat-start','volta','volta-start'].includes(m.kind)&&m.start<=measureRange[1]&&m.end>=measureRange[0]).map(navigationalRemoval):[];
   fillRemoval(range?removeRange:removeNote,[...rangeRemovalChoices,...marks]);
  }

  const groupEvents=events.map(x=>x.e),first=groupEvents[0];slurBtn.disabled=staffBusy||groupEvents.length<2||!groupEvents.every(e=>e.staff===first.staff&&e.voice===first.voice);
  noteCresc.disabled=noteDim.disabled=staffBusy||!first||!groupEvents.every(e=>e.staff===first.staff);
  slurBtn.hidden=events.length<2;matiz.hidden=events.length!==1;matiz.disabled=staffBusy||events.length!==1;for(const btn of [staccatoBtn,tenutoBtn,accentBtn,crescBtn,dimBtn,rangeRepeat,firstVolta,secondVolta,doubleBtn])btn.disabled=staffBusy;
  staccatoBtn.setAttribute('aria-pressed',String(!!events.length&&groupEvents.every(e=>e.group.members.some(n=>notationMarks(n,'staccato').length))));tenutoBtn.setAttribute('aria-pressed',String(!!events.length&&groupEvents.every(e=>e.group.members.some(n=>notationMarks(n,'tenuto').length))));accentBtn.setAttribute('aria-pressed',String(!!events.length&&groupEvents.every(e=>e.group.members.some(n=>notationMarks(n,'accent').length))));
  startRepeatBtn.disabled=staffBusy||!boundary||staffBoundary>=score.measures.length;endRepeatBtn.disabled=staffBusy||!boundary||staffBoundary<=(repeatStart??staffMeasureOffset);breakBtn.disabled=pageBreakBtn.disabled=staffBusy||!boundary||staffBoundary<=staffMeasureOffset||staffBoundary>=score.measures.length;
  staffRetry.hidden=!staffPreviewError;staffHint.textContent=staffRendering?(staffHost.querySelector('svg')?'Actualizando vista previa…':'Cargando vista previa…'):staffPreviewError?'No se pudo actualizar la vista previa.':staffBusy?'Aplicando marca…':boundary?(staffBoundary===staffMeasureOffset?'Barra inicial':'Barra tras compás '+score.measure(staffBoundary-1).number)+(repeatStart!==null?' · inicio elegido':''):range?'Compases '+score.measure(range[0]).number+'–'+score.measure(range[1]).number+(mono?'':' · mano '+(addStaff===1?'derecha':'izquierda')):events.length?events.length+' nota'+(events.length===1?'':'s')+' seleccionada'+(events.length===1?'':'s'):'Toca una nota, un compás o una barra.';
 }
 function currentStaffSelection(){
  const timeline=editorTimeline(),notes=selectedEvents().map(({m,e})=>({beat:timeline.measures[m.index].start+e.at/m.div-staffBeatOffset,midi:e.midi,staff:e.staff}));
  return {notes,state:{range:rangeMode&&measureRange?measureRange.map(x=>x-staffMeasureOffset):null,boundary:staffBoundary===null?null:staffBoundary-staffMeasureOffset,breaks:score.measures.filter(m=>one(m.node,'print')?.getAttribute('new-system')==='yes').map(m=>m.index-staffMeasureOffset),pages:score.measures.filter(m=>one(m.node,'print')?.getAttribute('new-page')==='yes').map(m=>m.index-staffMeasureOffset)}};
 }
 staffHost.addEventListener('click',e=>{if(e.target!==staffHost||staffBusy||busy||staffRendering||staffPreviewError)return;const before=lostSelectionBefore();staffBoundary=null;selected=-1;selection.clear();multi=retainedSelection=false;selectionButton.setAttribute('aria-pressed','false');clearMeasureSelection();noteSelectionLoss(before);render(true);});
 function repaintStaffSelection(){
  if(viewMode!=='staff'||!staffStrip)return;
  const {notes,state}=currentStaffSelection();staffStrip.update(Math.max(0,transportMeasure()-staffMeasureOffset),notes,Math.max(0,editorCursorBeat()-staffBeatOffset),staffHost,false,state);
 }

 const modeSwitch=n('div','','pse-workspace-views',{role:'group','aria-label':'Vista del editor'});
 const barsView=button('Barras',()=>changeView('bars')),staffView=button('Partitura',()=>changeView('staff'));
 editorIcon(barsView,'view','Barras',{caption:'Barras'});barsView.querySelector('svg')?.replaceChildren(s('path',{d:'M3 16h6M10 12h6M16 8h5',fill:'none',stroke:'currentColor','stroke-width':2,'stroke-linecap':'round'}));editorIcon(staffView,'note','Partitura',{caption:'Partitura'});modeSwitch.append(barsView,staffView);barsView.setAttribute('aria-pressed','true');staffView.setAttribute('aria-pressed','false');
 function changeView(next){if(viewMode===next)return;side.open=false;advanced.open=false;viewMode=next;dlg.dataset.editorView=next;grid.hidden=next!=='bars';staffHost.hidden=staffTools.hidden=next!=='staff';barsView.setAttribute('aria-pressed',String(next==='bars'));staffView.setAttribute('aria-pressed',String(next==='staff'));if(next==='staff'){rollCursorOverlay?.remove();rollCursorOverlay=null;staffBoundary=null;updateStaffTools();paintStaff()}else{staffBoundary=repeatStart=null;staffRequest++;staffRendering=false;staffHost.removeAttribute('aria-busy');render();requestAnimationFrame(()=>{const x=editorCursorBeat()*pxBeat();setLinkedScroll(grid,Math.max(0,x-Math.max(18,(grid.clientWidth-KEY_WIDTH)*.22)));drawTransportCursor(false);})}}
 async function paintStaff(){
  if(viewMode!=='staff'||closed)return;
  let xml=stripDurationMarker(serialize(score));const ticket=++staffRequest;xml=root.PracticaScoreMetadata?.projectXml(xml,{title:titleInput.value.trim()||'Partitura'})||xml;
  try{
   const first=editorTimeline().measures[0],localEmpty=first&&!first.m.notes.some(a=>!a.rest),globalEmpty=!workspace||!workspace.rows([]).some(r=>r.id!==workspace.id&&r.notes.some(a=>a.beat<first.end-EPS));const omit=root.PracticaScoreFiles?.hasOptionalPickup?.(score.doc)&&localEmpty&&globalEmpty&&score.measures.length>1;staffMeasureOffset=omit?1:0;staffBeatOffset=omit?first.length:0;if(omit)xml=root.PracticaScoreFiles.finalizePickup(xml);xml=fillScoreRests(xml);
   staffHost.dataset.previewPickupOmitted=String(!!omit);
   // Keep the last complete drawing in place until the new one is ready.
   // Interaction with stale native hit targets is blocked while its replacement
   // renders; the current model and edit/transport cursor remain available.
   if(xml!==staffSignature){staffSignature=xml;staffLayout=null;staffStrip=null;staffPending=root.PulsoEngrave?.draftLayout?.(xml,layoutMode.value==='line');if(!staffPending)throw Error('El motor de partitura no está disponible.');}
   if(!staffLayout){staffRendering=true;staffPreviewError=false;staffHost.setAttribute('aria-busy','true');updateStaffTools();}
   const fresh=staffLayout||await staffPending;if(staffRequest!==ticket||viewMode!=='staff')return;staffLayout=fresh;
   if(!staffStrip){const line=layoutMode.value==='line';
   const renderStaff=line?root.PulsoEngrave.draftContinuous:(fresh,pick)=>root.PulsoEngrave.draftPages(fresh,pick,layoutMode.value,staffHost.clientWidth);
   staffStrip=renderStaff(fresh,(hit,inputEvent)=>{
    if(staffBusy||busy||staffRendering||staffPreviewError)return;
    if(hit.kind==='clear'){const before=lostSelectionBefore();staffBoundary=null;selected=-1;selection.clear();multi=retainedSelection=false;selectionButton.setAttribute('aria-pressed','false');clearMeasureSelection();noteSelectionLoss(before);render(true);return;}
    const target=hit.measure+staffMeasureOffset,span=editorTimeline().measures[target],m=score.measure(target);
    if(hit.kind==='barline'){
     clearMeasureSelection();selection.clear();selected=-1;multi=retainedSelection=false;selectionButton.setAttribute('aria-pressed','false');staffBoundary=hit.boundary+staffMeasureOffset;mi=Math.min(score.measures.length-1,Math.max(staffMeasureOffset,staffBoundary-1));render(true);if(hit.systemBreak||hit.pageBreak)staffSystemBreak(!!hit.pageBreak);return;
    }
    staffBoundary=null;
    if(hit.kind==='measure'||rangeMode&&rangeMultiple&&hit.kind==='note'){
     selection.clear();selected=-1;multi=retainedSelection=false;selectionButton.setAttribute('aria-pressed','false');
     selectMeasureColumn(target,true,!!inputEvent?.shiftKey);updateStaffTools();repaintStaffSelection();return;
    }
    if(!m||!span)return;
    const match=m.notes.filter(a=>!a.rest&&a.midi===hit.midi&&a.staff===hit.staff&&Math.abs(span.start+a.at/m.div-staffBeatOffset-hit.beat)<1e-5);
    if(match.length!==1){setStatus('No se puede asociar esta nota de forma inequívoca. Vuelve a Barras para editarla.');return;}
    clearMeasureSelection();pauseTransport({clear:true,announce:false});
    const note=match[0],extend=!!(inputEvent?.shiftKey||inputEvent?.ctrlKey||inputEvent?.metaKey);
    if(extend&&!multi){if(selected>=0)selection.add(mi+':'+selected);multi=true;retainedSelection=false;}
    if(multi&&!retainedSelection){editableHands.add(note.staff);mi=target;selected=-1;selectPoint({measure:mi,tick:note.at});selectionButton.setAttribute('aria-pressed','true');toggleNote(mi,note.index);}
    else{const before=lostSelectionBefore();multi=retainedSelection=false;selection.clear();editableHands=new Set([note.staff]);addStaff=note.staff;mi=target;selected=note.index;selectionButton.setAttribute('aria-pressed','false');selectPoint({measure:mi,tick:note.at});noteSelectionLoss(before);render(true);}
    updateOverviewCursor();followOverviewCursor();
   });const header=n('header','','pse-native-heading'),heading=n('h2',fresh.heading?.title||titleInput.value.trim()||'Partitura'),lines=fresh.systems[0]?.lines||[],gap=lines.length>=5?Math.max(1,(lines[4].y-lines[0].y)/4):24.8,scale=Math.max(.22,Math.min(.85,7/gap)),titleRatio=fresh.heading?.styles?.title?.size||22*.352778/1.75;heading.style.fontSize=titleRatio*gap*scale+'px';header.append(heading);if(fresh.heading?.subtitle)header.append(n('p',fresh.heading.subtitle,'pse-native-subtitle'));if(fresh.heading?.author)header.append(n('p',fresh.heading.author,'pse-native-composer'));const oldLeft=staffHost.scrollLeft,oldTop=staffHost.scrollTop;pageNav.replaceChildren(...fresh.pages.map((_,i)=>new Option('Pág. '+(i+1),i)));pageNav.hidden=line||fresh.pages.length<2;
   staffHost.replaceChildren(...(layoutMode.value==='pages'?[]:[header]),staffStrip.svg);staffStrip.svg.style.zoom=String(staffZoom);staffHost.scrollLeft=oldLeft;staffHost.scrollTop=oldTop;}
   staffRendering=false;staffPreviewError=false;staffHost.removeAttribute('aria-busy');updateStaffTools();
   const {notes,state}=currentStaffSelection();
   if(transportBeat===null)staffStrip.update(Math.max(0,transportMeasure()-staffMeasureOffset),notes,Math.max(0,editorCursorBeat()-staffBeatOffset),staffHost,true,state);else drawTransportCursor(true);
  }catch(e){if(ticket===staffRequest&&viewMode==='staff'){staffSignature=null;staffLayout=null;staffStrip=null;staffRendering=false;staffPreviewError=true;staffHost.removeAttribute('aria-busy');updateStaffTools();if(!staffHost.querySelector('svg'))staffHost.replaceChildren(n('p','La vista de partitura no está disponible para este borrador. Puedes continuar editando en Barras.','pse-copy'),button('Volver a Barras',()=>changeView('bars')));}}
 }
 function toggleNote(m,i){selectionLoss=null;if(!canEditNote(score.measure(m).notes[i]))return;const key=m+':'+i;if(selection.has(key))selection.delete(key);else selection.add(key);render(true)}
 function selectedEvents(){return (multi?[...selection]:[mi+':'+selected]).map(k=>k.split(':').map(Number)).map(([m,i])=>({m:score.measure(m),e:score.measure(m).notes[i]})).filter(x=>canEditNote(x.e));}
 function copiedEvents(events,{repeat=false}={}){const tl=editorTimeline();if(!events.length)throw Error('Selecciona al menos una nota.');if(events.some(({e})=>e.lock||e.ties.length||e.node.querySelector(repeat?'notations,lyric,articulations,technical,time-modification':'notations,lyric,articulations,technical,time-modification')))throw Error('Para preservar articulaciones o figuras vinculadas, copia ese fragmento en MuseScore.');const start=Math.min(...events.map(({m,e})=>tl.measures[m.index].start+e.at/m.div));const end=Math.max(...events.map(({m,e})=>tl.measures[m.index].start+(e.at+e.duration)/m.div));return {start,end,rows:events.map(({m,e})=>({offset:tl.measures[m.index].start+e.at/m.div-start,duration:e.duration/m.div,midi:e.midi,rest:e.rest,staff:e.staff,voice:e.voice,dynamics:e.node.getAttribute('dynamics'),spelling:e.pitch,barHand:e.node.getAttribute("data-practica-hand")})).sort((a,b)=>a.offset-b.offset||b.duration-a.duration)};}
 function copyNotes(){try{const picked=selectedEvents();
   if(picked.some(x=>x.e.ties.length)){
    const snapshot=serialize(score),references=picked.map(({m,e})=>[m.index,e.index]);
    clipboard=[{snapshot,references}];
   }else clipboard=copiedEvents(picked).rows;trackClip.notes=clipboard;trackClip.data=null;setStatus(clipboard.length+' eventos copiados. Selecciona dónde pegar.');render();}catch(e){setStatus(e.message,true)}}
 function pasteAt(rows,base,{repeat=false}={}){if(!rows.length)return;const tl=editorTimeline();let pasted=null;const marker='data-practica-temporary-paste';
  if(rows[0]?.snapshot){
   mutate(()=>{const src=reparse(rows[0].snapshot),notes=rows[0].references.map(([k,i])=>src.measure(k).notes[i]);
    score=repeatWrittenBatch(score,notes,reparse,marker,base,src);
    let first;for(const m of score.measures)for(const e of m.notes)if(e.node.hasAttribute(marker)){e.node.removeAttribute(marker);first??={measure:m.index,index:e.index};}return first;
   });return;
  }
  if(repeat){try{for(const e of rows){const beat=base+e.offset,t=tl.measures.find(z=>beat>=z.start-EPS&&beat<z.end-EPS);if(!t||beat+e.duration>t.end+EPS)throw Error('La repetición no cabe exactamente. Añade un compás o elige otro fragmento.');const m=score.measure(t.m.index),onset=(beat-t.start)*m.div,duration=e.duration*m.div;const existing=m.notes.filter(n=>!n.rest&&n.staff===e.staff&&String(n.voice)===String(e.voice));if(existing.some(n=>n.at<onset+duration-EPS&&n.at+n.duration>onset+EPS))throw Error('Ya hay música escrita donde se repetiría el fragmento. No se ha modificado nada.');}}catch(e){setStatus(e.message,true);return;}}
  mutate(()=>{let last=null;for(const e of rows){const beat=base+e.offset,t=tl.measures.find(z=>beat>=z.start-EPS&&beat<z.end-EPS);if(!t)throw Error('El fragmento no cabe en la partitura.');let m=score.measure(t.m.index);const onset=(beat-t.start)*m.div,duration=e.duration*m.div;if(Math.abs(onset-Math.round(onset))>EPS||Math.abs(duration-Math.round(duration))>EPS)throw Error('La rejilla no conserva exactamente el fragmento.');
    const i=addNote(m,{...e,onset:Math.round(onset),duration:Math.round(duration)}),x=kids(m.node).filter(a=>a.localName==='note'&&!one(a,'grace'))[i];x.setAttribute(marker,'1');if(e.barHand)x.setAttribute('data-practica-hand',e.barHand);score=reparse(serialize(score));fixAccidentals(score,m.index);score=reparse(serialize(score));last={measure:m.index,index:i};}
   if(createdScore(score)){normalizeChordGroups(score,{includeAll:true});score=reparse(serialize(score));}
   pasted=new Set();let repeatedLast=null;for(const mm of score.measures)for(const e of mm.notes)if(e.node.hasAttribute(marker)){e.node.removeAttribute(marker);pasted.add(mm.index+':'+e.index);if(repeat&&!e.rest)repeatedLast=e;last={measure:mm.index,index:e.index};}
   if(repeatedLast){for(const node of score.doc.querySelectorAll('['+LAST_INSERT+']'))node.removeAttribute(LAST_INSERT);repeatedLast.node.setAttribute(LAST_INSERT,'1');}
   return last;
  },{});if(pasted?.size>1){multi=true;retainedSelection=false;selection=pasted;selected=-1;selectionButton.setAttribute('aria-pressed','true');grid.classList.add('pse-roll-select-active');render();}if(pasted?.size&&repeat)setStatus('Fragmento repetido.');}
 function pasteNotes(){if(!clipboard.length)return;const tl=editorTimeline(),span=tl.measures[mi],base=span.start+(editAnchor?.measure===mi?editAnchor.tick:score.measure(mi).notes[selected]?.at||0)/span.m.div;pasteAt(clipboard,base);}
 function repeatNotes(){try{let events=selectedEvents().filter(({e})=>!e.rest);if(events.length===1){const {m,e}=events[0];events=e.group.members.filter(n=>!n.rest).map(n=>({m,e:n}));}if(!events.length){const tl=editorTimeline(),all=tl.measures.flatMap(({m,start})=>m.notes.filter(e=>!e.rest&&(mono||e.staff===addStaff)).map(e=>({m,e,beat:start+e.at/m.div}))),marked=tl.measures.flatMap(({m})=>m.notes.filter(e=>!e.rest&&e.node.hasAttribute(LAST_INSERT)).map(e=>({m,e}))),last=marked.at(-1)||all.sort((a,b)=>a.beat-b.beat).at(-1);if(last)events=last.e.group.members.filter(n=>!n.rest).map(e=>({m:last.m,e}));}
  if(events.some(({e})=>e.ties.length)){
   let pasted=null;const marker='data-practica-temporary-repeat';
   mutate(()=>{score=repeatWrittenBatch(score,events,reparse,marker);pasted=new Set();let last=null;for(const m of score.measures)for(const e of m.notes)if(e.node.hasAttribute(marker)){e.node.removeAttribute(marker);pasted.add(m.index+':'+e.index);last=e;}
    if(last){for(const node of score.doc.querySelectorAll('['+LAST_INSERT+']'))node.removeAttribute(LAST_INSERT);last.node.setAttribute(LAST_INSERT,'1');return {measure:last.measure,index:last.index};}
   });
   if(pasted?.size){multi=pasted.size>1;retainedSelection=false;selection=pasted;if(multi)selected=-1;selectionButton.setAttribute('aria-pressed',String(multi));grid.classList.toggle('pse-roll-select-active',multi);render();setStatus('Fragmento repetido.');}
   return;
  }
  const batch=copiedEvents(events,{repeat:true});pasteAt(batch.rows,batch.end,{repeat:true});}catch(e){setStatus(e.message,true)}}
 function transposeSelection(delta){
  const picked=selectedEvents().filter(({e})=>!e.rest),chains=editorChains().chains;
  const events=[...new Set(picked.flatMap(({e})=>chains.get(e)?.events||[e]))].map(e=>({m:score.measure(e.measure),e}));if(!events.length)return;
  const keys=new Set(selection),before=serialize(score),first=events[0];
  mutate(()=>{const affected=transposePitchBatch(score,events,delta);const next=reparse(serialize(score));for(const i of affected)fixAccidentals(next,i);score=next;},{});
  if(serialize(score)!==before){if(multi){selection=keys;selected=-1;render(true);}listen(first.e,first.m.index,delta);}
  grid.focus({preventScroll:true});
 }
 function addSelectionInterval(direction,id){
  const interval=resolveAddInterval(id);if(!interval||![-1,1].includes(direction))return;const delta=interval[3]*direction;
  const events=selectedEvents().filter(({e})=>!e.rest);if(!events.length)return;
  const before=serialize(score),marker='data-practica-interval-copy';let created=null,last=null;
  mutate(()=>{const affected=addIntervalBatch(score,events,direction,id,marker);const next=reparse(serialize(score));for(const i of affected)fixAccidentals(next,i);created=new Set();for(const m of next.measures)for(const e of m.notes)if(e.node.hasAttribute(marker)){e.node.removeAttribute(marker);created.add(m.index+':'+e.index);last={measure:m.index,index:e.index};}score=next;return last;},{});
  if(created?.size&&serialize(score)!==before){if(created.size>1){multi=true;retainedSelection=false;selection=created;selected=-1;selectionButton.setAttribute('aria-pressed','true');grid.classList.add('pse-roll-select-active');render(true);}setStatus(created.size+' '+(created.size===1?'nota añadida':'notas añadidas')+' · '+interval[1].toLowerCase()+' '+(direction>0?'ascendente.':'descendente.')); listen(events[0].e,events[0].m.index,delta);}
  grid.focus({preventScroll:true});
 }
 function selectWholeTrack(){
  selectionLoss=null;  if(viewMode!=='bars')changeView('bars');if(rangeMode)clearMeasureSelection();pauseTransport({clear:true,announce:false});
  multi=true;retainedSelection=false;addMode=false;lastTap=null;selected=-1;
  selection=new Set(score.measures.flatMap(m=>m.notes.filter(e=>!e.rest&&canEditNote(e)).map(e=>m.index+':'+e.index)));
  selectionButton.setAttribute('aria-pressed','true');grid.classList.add('pse-roll-select-active');setAddMode();advanced.open=false;render(true);
  setStatus(selection.size+' notas seleccionadas de '+(mono?'la pista':editableHands.size===2?'ambas manos':addStaff===1?'la mano derecha':'la mano izquierda')+'.');grid.focus({preventScroll:true});
 }
 function selectEditHand(staff,multiple=false){
  selectionLoss=null;  if(mono)return;
  if(rangeMode)clearMeasureSelection();pauseTransport({clear:true,announce:false});
  if(multiple){if(editableHands.has(staff)&&editableHands.size>1)editableHands.delete(staff);else editableHands.add(staff);}
  else editableHands=new Set([staff]);
  addStaff=editableHands.has(staff)?staff:[...editableHands][0];handSelect.querySelector('select').value=String(addStaff);
  for(const key of [...selection]){const [m,i]=key.split(':').map(Number);if(!canEditNote(score.measure(m)?.notes[i]))selection.delete(key);}
  if(!canEditNote(score.measure(mi).notes[selected]))selected=-1;
  if(!multiple){selection.clear();selected=-1;}
  if(!selection.size){multi=retainedSelection=false;selectionButton.setAttribute('aria-pressed','false');grid.classList.remove('pse-roll-select-active');}
  render();grid.focus({preventScroll:true});
 }
 
 const BASE_X=88,BASE_Y=18,KEY_WIDTH=innerWidth<=620?40:innerWidth<=900?50:68,compactRuler=()=>matchMedia('(max-height:650px)').matches;let RULER=compactRuler()?26:32;
 const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v)),pxBeat=()=>xBase*zoom,rowHeight=()=>BASE_Y*pitchZoom,rollHeight=()=>88*rowHeight(),pitchY=p=>(108-p)*rowHeight();
 const handBounds=staff=>{const ps=score.measures.flatMap(m=>m.notes.filter(a=>a.staff===staff&&!a.rest).map(a=>a.midi));return ps.length?{lo:Math.min(...ps),hi:Math.max(...ps)}:null;};
 const handNav=n('div','','pse-roll-hands',{role:'group','aria-label':'Asignación de mano'});
 const handButtons=new Map();for(const [staff,caption] of (mono?[]:[[1,'Derecha'],[2,'Izquierda']])){const b=button(caption,()=>changeHand(staff),staff===1?'pse-right-hand':'pse-left-hand');b.setAttribute('aria-label','Asignar mano '+caption.toLowerCase());b.title='Asignar mano '+caption.toLowerCase();const full=n('span',caption,'pse-hand-full'),short=n('span',staff===1?'D':'I','pse-hand-short');const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
 icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('width','19');icon.setAttribute('height','19');icon.setAttribute('aria-hidden','true');
 icon.innerHTML='<path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" d="M7 12V5a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v8c0 8-9 10-13 3l-3.5-6c-1-2 1-3 2.5-1l2 2Z"/>';
 if(staff===2)icon.style.transform='scaleX(-1)';
 b.replaceChildren(icon,document.createTextNode(staff===1?'D':'I'));b.title+=' solo en las barras';handButtons.set(staff,b);handNav.append(b);}
 const zoomTools=n('div','','pse-roll-zoom'),zoomLabel=n('label','','pse-roll-zoom-label'),zoomRange=n('input','','',{type:'range',min:50,max:500,step:5,value:100,'aria-label':'Zoom de barras'}),zoomValue=n('output','100%','',{'aria-live':'off'}),gridValue=n('output','Rejilla','pse-grid-value',{'aria-live':'off'}),zoomAxis=field('Eje de zoom',[['both','Ambos'],['time','Tiempo'],['pitch','Altura']],'both',()=>zoomCaption());zoomAxis.classList.add('pse-zoom-axis');zoomAxis.title='Desplaza con dos dedos o rueda; para zoom, pellizca o usa Ctrl/Cmd + rueda (Mayús + rueda: altura).';zoomLabel.append(n('span','Zoom'),zoomRange);zoomTools.append(zoomAxis,zoomLabel,zoomValue,gridValue,editorIcon(button('Ajustar',fitRoll,'pse-fit-roll'),'fit','Ajustar vista',{caption:'Ajustar'}),editorIcon(button('Restablecer',()=>resizeRoll({x:1,y:1},grid.clientWidth/2,grid.clientHeight/2),'pse-fit-roll'),'reset','Restablecer zoom',{caption:'Restablecer'}));zoomRange.oninput=()=>{const axis=zoomAxis.querySelector('select').value,value=Number(zoomRange.value)/100,ratio=value/zoom;resizeRoll({x:axis==='pitch'?zoom:value,y:axis==='time'?pitchZoom:axis==='pitch'?value:pitchZoom*ratio},grid.clientWidth/2,grid.clientHeight/2);};
 const toolbar=n('div','','pse-roll-toolbar'),addTools=n('div','','pse-roll-add-tools'),addDirect=button('＋ Añadir',()=>{selectionLoss=null;if(viewMode==='staff')changeView('bars');multi=false;retainedSelection=false;selection.clear();selected=-1;lastTap=null;grid.classList.remove('pse-roll-select-active');selectionButton.setAttribute('aria-pressed','false');addMode=!addMode;setAddMode();render();},'pse-roll-add-toggle'),changePointBtn=button('Cambios',()=>{lastTap=null;if(editAnchor){mi=editAnchor.measure;selected=0;}render();advanced.open=true;structure.open=true;structure.scrollIntoView({block:'nearest'});},'pse-roll-more'),pointCaption=n('output','Compás '+score.measure(mi).number+' · tiempo 1','pse-grid-value',{'aria-live':'polite'}),addMeasureBtn=button('＋ Compás',()=>{mutate(()=>({measure:appendMeasure(score),index:0}));seekRoll(mi);},'pse-roll-more');
 const handSelect=field('Mano al añadir',[[1,'Derecha'],[2,'Izquierda']],addStaff,v=>{addStaff=+v;editableHands=new Set([addStaff]);setAddMode();render()}),voiceSelect=field('Voz al añadir',Array.from({length:8},(_,i)=>[String(i+1),'Voz '+(i+1)]),addVoice,v=>addVoice=v),figureSelect=field('Figura a añadir',DURS.map(d=>[d[2],d[3]]),reuseDuration&&lastDuration!==null?lastDuration:addFigure,v=>{addFigure=+v;lastDuration=+v;for(const x of score.doc.querySelectorAll('['+LAST_INSERT+']'))x.removeAttribute(LAST_INSERT);});addTools.append(figureSelect,n('p','Doble toque en una celda para añadir la figura elegida. En modo Añadir basta un toque. Mismo ataque y duración: acorde. Otro ritmo: voz independiente.','pse-copy'));const undoBtn=button('↶',undo,'pse-edit-undo'),redoBtn=button('↷',redo,'pse-edit-redo'),deleteBtn=button('Borrar',deleteSelected,'pse-edit-delete');undoBtn.setAttribute('aria-label','Deshacer');redoBtn.setAttribute('aria-label','Rehacer');deleteBtn.setAttribute('aria-label','Borrar nota seleccionada');const editButtons=n('div','','pse-roll-edit-actions',{role:'group','aria-label':'Historial y borrado'});editorIcon(undoBtn,'undo','Deshacer',{iconOnly:true});editorIcon(redoBtn,'redo','Rehacer',{iconOnly:true});editorIcon(deleteBtn,'trash','Borrar nota seleccionada',{iconOnly:true});editButtons.append(undoBtn,redoBtn,deleteBtn);
 if(fixedMeasureCount){addMeasureBtn.disabled=true;addMeasureBtn.hidden=true;}
 if(workspace){addMeasureBtn.disabled=false;addMeasureBtn.hidden=false;addMeasureBtn.onclick=()=>workspace.addMeasure();}
 editorIcon(addDirect,'note','Añadir nota',{caption:'Nota'});editorIcon(changePointBtn,'properties','Propiedades del compás y tempo',{caption:'Cambios'});editorIcon(addMeasureBtn,'measure','Añadir compás',{caption:'Añadir compás'});
 const advanced=n('details','','pse-roll-advanced'),advancedContent=n('div','','pse-roll-advanced-content'),advancedActions=n('div','','pse-roll-advanced-actions'),advancedSummary=editorIcon(n('summary'),'view','Opciones de vista, rejilla y partitura',{caption:'Más opciones'});
 advancedSummary.textContent='⋯';advancedSummary.setAttribute('aria-label','Más opciones');advanced.append(advancedSummary,advancedContent);const closeTools=button('Cerrar',()=>{advanced.open=false;},'pse-close-tools');advancedContent.prepend(closeTools);const compactPreview=button('Vista de partitura',()=>{changeView(viewMode==='bars'?'staff':'bars');compactPreview.textContent=viewMode==='bars'?'Vista de partitura':'Volver a barras';advanced.open=false;},'pse-preview-compact');advancedActions.append(addMeasureBtn,changePointBtn,pointCaption);
 const toolSection=(title,body)=>{const section=n('section','','pse-tool-section');section.append(n('h3',title,'pse-tool-heading'),body);return section;};
 const durationSetting=n('label','','pse-duration-setting'),reuseBox=n('input','','',{type:'checkbox','aria-label':'Reutilizar última duración'});reuseBox.checked=reuseDuration;durationSetting.append(reuseBox,n('span','Reutilizar última duración'));reuseBox.onchange=()=>{reuseDuration=reuseBox.checked;try{root.localStorage?.setItem(durationKey,String(reuseDuration))}catch{}updateDuration();};advancedContent.append(toolSection('Vista y zoom',zoomTools),toolSection('Partitura',advancedActions),toolSection('Escritura',durationSetting));
 if(!mono||polyStaff){const regroup=button('Unir notas simultáneas',()=>{mutate(()=>{const range=rangeMode&&measureRange,indices=range?new Set(Array.from({length:range[1]-range[0]+1},(_,i)=>range[0]+i)):null;if(!normalizeChordGroups(score,{includeAll:true,indices}))throw Error('No hay acordes separados compatibles. Se conservan las voces y plicas originales.');selected=-1;});},'pse-regroup-chords');regroup.title='Une las notas de una misma mano, ataque y duración. Conserva figuras vinculadas y plicas escritas; puedes deshacer.';durationSetting.after(regroup);}

 // A separate compact sheet keeps the piano-roll itself free of permanent controls.
 let measureClipboard=null;
 const measureOpsButton=editorIcon(button('Compases',()=>openMeasureOps(measureRange||[mi,mi])),'measure','Copiar, pegar y eliminar compases',{caption:'Compases'});
 if(!reviewMode)advancedActions.append(measureOpsButton);
 function openMeasureOps(selectedRange=null,directKind=null){
  if(workspace){workspace.measureOps(mi,Array.isArray(selectedRange)?selectedRange:null,directKind);return;}
  if(busy||closed||document.querySelector('.pse-measure-ops[open]'))return;
  const panel=n('div','','pse-dialog pse-measure-ops',{'aria-label':'Editar compases completos'});
  const header=n('header','','pse-header'),heading=n('h2','Compases'),content=n('main','','pse-body'),current=n('p','','pse-copy'),error=n('p','','pse-message',{role:'status','aria-live':'polite'});
  let unmount=null,operation=null;const close=()=>{if(operation&&!operation.cancel())return;unmount?.();};
  header.append(heading,button('Cerrar',close,'pse-close'));panel.addEventListener('cancel',e=>{e.preventDefault();close();});
  const bars=score.measures.map(m=>[m.index,'Compás '+m.number]);
  let start=Array.isArray(selectedRange)?selectedRange[0]:mi,end=Array.isArray(selectedRange)?selectedRange[1]:mi,target=start,scope='all';
  const sourceFields=n('div','','pse-fields'),from=field('Desde',bars,start,v=>{start=+v;if(end<start){end=start;to.querySelector('select').value=String(end);}update();}),to=field('Hasta',bars,end,v=>{end=+v;if(start>end){start=end;from.querySelector('select').value=String(start);}update();});
  const hands=field('Pistas',[['all',mono?'Instrumento completo':'Ambas manos'],...(!mono?[['right','Mano derecha'],['left','Mano izquierda']]:[])],scope,v=>{scope=v;update();});sourceFields.append(from,to);if(!mono)sourceFields.append(hands);
  const targetField=field('Pegar desde',[...bars,[bars.length,'Al final de la partitura']],target,v=>{target=+v;update();});
  const sourceButtons=n('div','','pse-note-actions'),pasteButtons=n('div','','pse-note-actions');
  function copySelected(){measureClipboard=copyMeasureRange(score,start,end,scope);measureClipboard.label='Compás '+score.measure(start).number+(end===start?'':'–'+score.measure(end).number)+' · '+scopeLabel(scope);error.classList.remove('pse-error');error.textContent='Fragmento copiado.';update();refreshMeasureColumns();}
  const copy=button('Copiar',()=>{try{copySelected();}catch(e){showError(e);}},'pse-primary');
  const remove=button('Eliminar compases',()=>askRemoval('delete',remove)),clear=button('Vaciar notas',()=>askRemoval('clear',clear)),repeat=button('Repetir',()=>apply('repeat'));
  const replace=button('Pegar y reemplazar',()=>apply('replace')),insert=button('Pegar e insertar',()=>apply('insert'));
  const scopeLabel=v=>v==='right'?'mano derecha':v==='left'?'mano izquierda':mono?'instrumento completo':'ambas manos';
  const clipLabel=n('strong','','pse-measure-copied');
  const canShift=!(commonMeterTempo||fixedMeasureCount);
  function update(){
   current.textContent=(end-start+1)+' '+(end===start?'compás seleccionado':'compases seleccionados')+' · '+scopeLabel(scope);
   const whole=scope==='all'&&canShift;
   remove.hidden=!whole;clear.hidden=false;repeat.disabled=!canShift;const reservedPickup=start===0&&root.PracticaScoreFiles?.hasOptionalPickup?.(score.doc);remove.disabled=!whole||end-start+1===bars.length||!!reservedPickup;if(reservedPickup)current.textContent+=' · La anacrusa opcional puede vaciarse, pero no eliminarse.';else if(end-start+1===bars.length)current.textContent+=' · Debe quedar al menos un compás. Puedes vaciar las notas.';
   clipLabel.textContent=measureClipboard?'Copiado: '+measureClipboard.label:'Todavía no hay compases copiados.';
   replace.disabled=!measureClipboard||target+measureClipboard.measures.length>score.measures.length;
   insert.disabled=!measureClipboard||!canShift;
  }
  function showError(e){error.textContent=e.message||String(e);error.classList.add('pse-error');}
  function askRemoval(kind,origin){
   const count=end-start+1,label=count===1?'el compás '+score.measure(start).number:'los compases '+score.measure(start).number+'–'+score.measure(end).number;
   operation.confirm(kind==='delete'?'¿Eliminar '+label+'?':'¿Vaciar '+label+'?',kind==='delete'?'Se eliminarán los compases de la partitura y se desplazará la música posterior. Puedes deshacerlo.':'Se borrarán las notas de '+scopeLabel(scope)+', pero se conservará la duración de la partitura. Puedes deshacerlo.',kind==='delete'?'Eliminar compases':'Vaciar notas',()=>apply(kind),origin);
  }
  function apply(kind){return operation.run(kind==='delete'?'Eliminando compases…':kind==='clear'?'Vaciando notas…':'Editando compases…',async progress=>{
    const toPaste=kind==='replace'||kind==='insert',index=kind==='repeat'?end+1:toPaste?target:start;
    const fragment=kind==='repeat'?copyMeasureRange(score,start,end,scope):measureClipboard;
    const updated=editMeasureRange(score,{kind:kind==='repeat'?'insert':kind,start:index,end,scope,clipboard:fragment,commonMeterTempo,fixedMeasureCount});
    progress('Actualizando la partitura…');
    const focus=Math.min(index,updated.measures.length-1);
    // Keep the native editor itself alive; dismiss only this internal sheet.
    advanced.open=false;if(rangeMode)clearMeasureSelection();
    mutate(()=>{score=updated;editAnchor={measure:focus,tick:0};return {measure:focus,index:-1};});
    if(viewMode==='bars')seekRoll(focus);
    unmount?.();rangeToggle.focus({preventScroll:true});
    setStatus(kind==='repeat'?'Compases repetidos inmediatamente después del fragmento.':kind==='insert'?'Compases insertados; la música posterior se ha desplazado.':kind==='replace'?'Compases reemplazados.':kind==='delete'?'Compases eliminados. Puedes deshacer el cambio.':'Notas eliminadas. Puedes deshacer el cambio.');
  });}

  sourceButtons.append(copy,repeat,remove,clear);pasteButtons.append(replace,insert);
  const sourceSection=n('section','','pse-measure-section'),targetSection=n('section','','pse-measure-section');
  sourceSection.append(n('h3','Seleccionar compases'),sourceFields,current,sourceButtons);
  targetSection.append(n('h3','Pegar compases'),clipLabel,targetField,pasteButtons,n('p',canShift?'Reemplazar conserva la métrica del destino e intercambia sus notas. Insertar añade compases antes del destino y desplaza toda la música posterior.':'En esta parte, el compás y el tempo son comunes al conjunto. Solo se puede reemplazar o vaciar su música.','pse-copy'));
  content.append(sourceSection,targetSection,error);panel.append(header,content);operation=measureOperationPanel(panel,content,error,directKind?()=>unmount?.():null);update();unmount=mountMeasurePanel(panel,dlg,close);
  if(directKind){
   panel.classList.add('pse-direct-measure');
   const label=score.measure(start).number+(start===end?'':'–'+score.measure(end).number);
   heading.textContent=(directKind==='paste'?'Pegar en compás '+score.measure(start).number:'Compás '+label);
   if(directKind==='paste'){content.replaceChildren(n('p',measureClipboard?'Copiado: '+measureClipboard.label:'Copia primero uno o varios compases.','pse-copy'),pasteButtons,error);}
   else{content.replaceChildren(error);
    if(directKind==='cut'){copySelected();apply('clear');}
    else if(directKind==='copy')operation.run('Copiando compases…',async()=>{copySelected();unmount?.();setStatus(measureClipboard.label+' copiado. Selecciona dónde pegar.');});
    else if(directKind==='delete'&&!remove.disabled)askRemoval('delete',remove);
    else if(directKind==='clear')askRemoval('clear',clear);
    else if(directKind==='repeat'&&!repeat.disabled)apply('repeat');
    else showError(Error('Esta operación no está disponible para los compases seleccionados.'));
   }
  }
 }

 let standaloneAddTrack=null,standaloneDuplicateTrack=null,standaloneEditInstrument=null;
 if(!partDraft&&!reviewMode&&root.PracticaEditorWorkspace?.chooseInstrument){
  const addTrackBtn=button('Añadir pista',async()=>{if(busy||closed)return;busy=true;addTrackBtn.disabled=true;try{
   const api=root.PracticaEditorWorkspace,instrument=await api.chooseInstrument();if(!instrument)return;
   const source=finalXml(true),timing=await api.readDraft(source),next=api.addTrack(source,instrument,timing);advanced.open=false;
   dlg.close('arcade-transition');await api.open({xml:next.xml,initialTitle:titleInput.value.trim(),initialDirty:true,initialMeasure:mi,initialTrackId:next.id,initialUndo:[...history.map(h=>stripDurationMarker(h.xml)),source],durationPreference:{reuseDuration,lastDuration,addFigure},draftHandle,keepOpenAfterSave,preferBars:true,saveLabel,onSave,onSaveFile,onExportNative,onExportHtml,onClose});dirty=false;
  }catch(e){setStatus(e.message||'No se pudo añadir la pista. El borrador original sigue abierto.',true);}finally{busy=false;addTrackBtn.disabled=false;}},'pse-roll-more');standaloneAddTrack=editorIcon(addTrackBtn,'add','Añadir pista',{caption:'Añadir pista'});
  standaloneDuplicateTrack=button('Duplicar pista',async()=>{if(busy||closed)return;busy=true;try{const api=root.PracticaEditorWorkspace,source=finalXml(true),id=api.partsOf(source)[0].id,next=api.duplicateTrack(source,id);await api.readDraft(next.xml);advanced.open=false;dlg.close('arcade-transition');await api.open({xml:next.xml,initialTitle:titleInput.value.trim(),initialDirty:true,initialMeasure:mi,initialTrackId:next.id,initialUndo:[...history.map(h=>stripDurationMarker(h.xml)),source],durationPreference:{reuseDuration,lastDuration,addFigure},draftHandle,keepOpenAfterSave,preferBars:true,saveLabel,onSave,onSaveFile,onExportNative,onExportHtml,onClose});dirty=false;}catch(e){setStatus(e.message,true);}finally{busy=false;}},'pse-track-duplicate');
  standaloneEditInstrument=button('Cambiar instrumento',async()=>{if(busy||closed)return;const api=root.PracticaEditorWorkspace,source=finalXml(true),row=api.partsOf(source)[0];try{const instrument=await api.chooseInstrument({editing:true,currentName:row.name});if(!instrument)return;const next=api.editTrackInstrument(source,row.id,instrument);advanced.open=false;mutate(()=>{score=reparse(next.xml);return {measure:mi,index:selected};});setStatus('Instrumento cambiado a '+next.name+'.');}catch(e){setStatus(e.message,true);}},'pse-track-instrument');

 }
 // Build the playable guide from the current unsaved right-hand draft. The
 // source remains a normal grand staff, and the guide is an optional part.
 const createGuideBtn=button('Generar pista Arcade',generateArcade,'pse-primary');const guideTools=n('div','','pse-roll-advanced-actions');guideTools.append(createGuideBtn,n('p','Toma la voz superior de la mano derecha. Podrás revisar las barras, el rango de 12 teclas y personalizarla.','pse-copy'));
 if(!mono&&!partDraft&&!reviewMode&&root.PracticaVoiceTrack?.open&&root.PracticaEditorWorkspace?.open)advancedContent.append(toolSection('Arcade',guideTools));
 async function generateArcade(){
  if(busy||closed||mono||partDraft)return;pauseTransport({clear:true,announce:false});let guide=null;busy=true;createGuideBtn.disabled=true;
  try{
   const source=finalXml(),piece=await root.PulsoImport.read(new File([source],'borrador.musicxml')),right=root.PracticaVoiceTrack.choices(piece).filter(r=>String(r.t.xmlStaff||1)==='1');if(!right.length)throw Error('Añade al menos una nota a la mano derecha.');
   advanced.open=false;const openGuide=root.PulsoScanBridge?.openVoiceEditor||((x,opts)=>root.PracticaVoiceTrack.open({...opts,xml:x}));
   await openGuide(source,{initialTitle:titleInput.value.trim(),startCustom:true,initialTrackId:right[0].id,initialTrackIds:right.map(r=>r.id),saveLabel:'Aplicar pista Arcade',onSave:async v=>{guide=v.xml;},onClose:async reason=>{
    busy=false;createGuideBtn.disabled=false;if(reason!=='saved'||!guide||closed)return;
    try{dlg.close('arcade-transition');await root.PracticaEditorWorkspace.open({xml:guide,initialTitle:titleInput.value.trim(),initialDirty:true,initialMeasure:mi,draftHandle,keepOpenAfterSave,preferBars:true,saveLabel,onSave,onSaveFile,onExportNative,onExportHtml,onClose});dirty=false;}
    catch(e){setStatus(e.message||'No se pudo incorporar la pista. El borrador original sigue abierto.',true);}
   }});
  }catch(e){busy=false;createGuideBtn.disabled=false;setStatus(e.message||'No se pudo generar la pista Arcade.',true);}
 }

 changePointBtn.addEventListener('click',()=>{advanced.open=true;});
 const selectionButton=editorIcon(button('Seleccionar',()=>{const wasActive=multi&&!retainedSelection;selectionLoss=null;
  if(wasActive){retainedSelection=selection.size>0;multi=retainedSelection;}
  else{if(!multi&&selected>=0)selection.add(mi+':'+selected);multi=true;retainedSelection=false;selected=-1;}
  addMode=false;lastTap=null;grid.classList.toggle('pse-roll-select-active',multi&&!retainedSelection);setAddMode();selectionButton.setAttribute('aria-pressed',String(multi&&!retainedSelection));render();},'pse-multi-toggle'),'view','Seleccionar varias notas',{caption:'Seleccionar'});
 const selectionTools=n('div','','pse-selection-tools');selectionTools.hidden=true;const selectionCount=n('strong','','pse-grid-value');
 const selectMeasure=button('Compás',()=>{multi=true;retainedSelection=false;selected=-1;selectionButton.setAttribute('aria-pressed','true');grid.classList.add('pse-roll-select-active');selection=new Set(score.measure(mi).notes.filter(e=>!e.rest&&canEditNote(e)).map(e=>mi+':'+e.index));render()});
 const copyButton=button('Copiar',copyNotes),pasteButton=button('Pegar',pasteNotes),repeatNoteBtn=button('Repetir nota, acorde o grupo',()=>{advanced.open=false;repeatNotes();},'pse-repeat-notes'),downOct=button('−8ª',()=>transposeSelection(-12)),upOct=button('+8ª',()=>transposeSelection(12));downOct.title='Bajar una octava';upOct.title='Subir una octava';
 selectionButton.querySelector('svg')?.replaceChildren(s('path',{d:'M4 3l15 7-7 2-3 7L4 3z',fill:'none',stroke:'currentColor','stroke-width':1.8}));
 const selectHand=button('Seleccionar mano actual',()=>{multi=true;retainedSelection=false;selected=-1;selectionButton.setAttribute('aria-pressed','true');grid.classList.add('pse-roll-select-active');selection=new Set(score.measure(mi).notes.filter(e=>!e.rest&&e.staff===addStaff).map(e=>mi+':'+e.index));render()});selectHand.title='Seleccionar las notas de la mano activa en el compás';selectHand.setAttribute('aria-label','Seleccionar mano activa en el compás');
 const quickMeasures=button('Compases…',openMeasureOps);quickMeasures.setAttribute('aria-label','Editar varios compases');
 repeatNoteBtn.title='Repetir selección o última nota (R)';repeatNoteBtn.setAttribute('aria-keyshortcuts','R');
 selectionTools.append(selectionCount,selectMeasure,...(mono?[]:[selectHand]),downOct,upOct,...(reviewMode?[]:[quickMeasures]));editorIcon(copyButton,'copy','Copiar notas',{iconOnly:true});editorIcon(pasteButton,'paste','Pegar notas',{iconOnly:true});editButtons.replaceChildren(copyButton,pasteButton,deleteBtn,undoBtn,redoBtn);advancedContent.append(toolSection('Selección de notas',selectionTools),toolSection('Repetir',repeatNoteBtn));
 const primary=n('div','','pse-roll-primary',{role:'group','aria-label':'Edición de notas'});primary.append(selectionButton,addDirect,editButtons);const navGroup=n('div','','pse-roll-nav-group',{role:'group','aria-label':'Navegación y grabación'});navigation.setAttribute('role','group');navigation.setAttribute('aria-label','Compás actual');navGroup.append(navigation);toolbar.append(navGroup,primary,advanced);setAddMode();
 // Recording is a separate modal: edits, navigation, save and undo remain
 // inaccessible during count-in/capture. MIDI is acquired only on explicit
 // connect. The take becomes regular editor XML after confirmation.
 let recordDialog=null,recordCleanup=null;
 const recordButton=editorIcon(button('Grabar',()=>{advanced.open=false;openRecording();},'pse-roll-more pse-record-button'),'record','Grabar',{caption:'Grabar'});
 
 function openRecording(){
  if(busy||recordDialog)return;pauseTransport({clear:true,announce:false});
  const r=n('dialog','','pse-dialog pse-record-dialog',{'aria-label':'Grabación cuantizada'}),panel=n('div','','pse-record-panel'),heading=n('h2','Grabación cuantizada'),info=n('p',mono?'Graba una melodía de una sola nota cada vez siguiendo el metrónomo. Usa auriculares para evitar que el micrófono recoja los clics. El tempo de grabación no cambia el tempo escrito.':'Graba una mano siguiendo el metrónomo y añade la otra después. El tempo de grabación no cambia el tempo escrito.','pse-copy');
  const current=editAnchor||{measure:mi,tick:0},initial=editorTimeline().measures[current.measure].start+current.tick/score.measure(current.measure).div;
  let hand=1,position=initial,sub='sixteenth',deviceId=null,connected=false,phase='idle',capture=null,midi=null,mic=null,audio=null,timer=null,nextClick=null,startTime=0,baseBpm=60,clicks=[],previewNotes=null,limitSeconds=600,deviceList=[],pendingNodes=new Map();
  const status=n('p',mono?'Graba mediante el micrófono. Las notas con final incierto se omiten; podrás añadirlas manualmente.':root.PianoMIDI?.supported()?'Conecta el piano MIDI o elige teclado táctil.':'Web MIDI no está disponible en este navegador. Puedes grabar con el teclado táctil.','pse-message',{role:'status','aria-live':'polite'});
  const [bpmField,bpm]=input('Tempo de grabación · negra/min','number',Math.round(tempoAtBeat(editorTimeline().measures[current.measure].start).bpm),{min:20,max:240,step:1});
  let source=mono?'mic':'midi';
  const options=n('div','','pse-fields'),sourceField=field('Entrada',mono?[['mic','Micrófono']]:[['midi','Teclado MIDI USB'],['touch','Teclado táctil']],mono?'mic':root.PianoMIDI?.supported()?'midi':'touch',v=>{source=v;connected=false;deviceId=null;update();});source=sourceField.querySelector('select').value;
  const deviceField=field('Teclado MIDI',[['','Sin conectar']],'',v=>{deviceId=v;connected=!!v;update()});
  const handField=field('Mano a grabar',[[1,'Derecha'],[2,'Izquierda']],1,v=>hand=+v);
  const positionField=field('Inicio de grabación',[[0,'Desde el inicio'],...(initial>EPS?[[initial,'Desde el punto seleccionado · compás '+score.measure(current.measure).number+' · tiempo '+beatLabel(current.tick,score.measure(current.measure).div)]]:[])],initial,v=>position=+v);
  const gridField=field('Cuantizar a',Object.entries({'quarter':'Negras','eighth':'Corcheas','sixteenth':'Semicorcheas','thirtysecond':'Fusas','triplet':'Tresillos de corchea'}),'sixteenth',v=>sub=v);
  const pulse=n('div','Preparado','pse-record-pulse',{'aria-live':'off'}),noteCount=n('p','0 notas','pse-copy'),action=n('div','','pse-record-actions'),keyboard=n('div','','pse-record-keys',{role:'group','aria-label':'Piano táctil de grabación'});
  const connect=button('Conectar MIDI',async()=>{
   if(phase!=='idle')return;connect.disabled=true;status.textContent='Buscando teclados MIDI…';
   try{deviceList=await root.PianoMIDI.listInputs();if(recordDialog!==r)return;
    const sel=deviceField.querySelector('select');sel.replaceChildren(...deviceList.map(d=>n('option',d.name,'',{value:d.id})));deviceId=deviceList[0]?.id||null;connected=!!deviceId;sel.value=deviceId||'';
    status.textContent=connected?'Teclado disponible: '+deviceList[0].name:'No se ha encontrado un teclado MIDI conectado.';
   }catch(e){if(recordDialog===r){connected=false;status.textContent=e.message||'No se pudo acceder a MIDI.'}}
   finally{if(recordDialog===r)update()}
  });
  const start=button('● Comenzar grabación',startRecording,'pse-primary'),stop=button('■ Terminar toma',finishRecording),cancel=button('Cancelar',()=>closeRecording(false)),apply=button('Incorporar toma',()=>commitTake(false),'pse-primary'),mix=button('Añadir como voz independiente',()=>commitTake(true),'pse-primary'),discard=button('Descartar toma',()=>{previewNotes=null;phase='idle';status.textContent='Toma descartada.';update();});
  action.append(connect,start,stop,apply,mix,discard,cancel);
  options.append(sourceField,...(mono?[]:[deviceField,handField]),positionField,bpmField,gridField);panel.append(heading,info,options,pulse,noteCount,status,action,keyboard);r.append(panel);document.body.append(r);recordDialog=r;
  const allInputs=[...options.querySelectorAll('input,select')];
  function update(){
   const idle=phase==='idle',taking=phase==='count'||phase==='recording',review=phase==='review'||phase==='mix';
   for(const e of allInputs)e.disabled=!idle;
   options.hidden=taking;info.hidden=taking;deviceField.hidden=source!=='midi';connect.hidden=source!=='midi'||!idle;connect.disabled=!root.PianoMIDI?.supported();
   start.hidden=!idle;start.disabled=source==='midi'&&!connected;stop.hidden=!taking;
   apply.hidden=phase!=='review';mix.hidden=mono||phase!=='mix';discard.hidden=!review;keyboard.hidden=source!=='touch'||review;touchRange.querySelector('select').disabled=!idle;touchSpan.querySelector('select').disabled=!idle;keyTools.hidden=taking;
   if(idle){pulse.textContent='Preparado';noteCount.textContent='0 notas';}cancel.textContent=taking?'Cancelar grabación':'Cerrar';
  }
  function stopSounds(){for(const x of clicks)try{x.stop()}catch{}clicks=[];for(const x of pendingNodes.values())try{x.stop()}catch{}pendingNodes.clear();contacts.clear();paintContacts();}
  function teardown(){if(timer!==null){clearInterval(timer);timer=null;}midi?.stop();midi=null;mic?.stop();mic=null;stopSounds();if(audio){try{audio.close()?.catch(()=>{})}catch{}audio=null;}}
  function closeRecording(){capture?.cancel();capture=null;teardown();recordCleanup=null;recordDialog=null;try{r.close()}catch{}r.remove();}
  recordCleanup=closeRecording;r.addEventListener('cancel',e=>{e.preventDefault();closeRecording()});r.addEventListener('close',()=>{if(recordDialog===r)closeRecording()});
  const spans=()=>midiSpans(score);
  function clickAt(t,strong){if(!audio)return;try{if(mono){const length=Math.max(1,Math.round(audio.sampleRate*.018)),buffer=audio.createBuffer(1,length,audio.sampleRate),samples=buffer.getChannelData(0);for(let i=0;i<length;i++)samples[i]=(Math.random()*2-1)*(1-i/length);const tone=audio.createBufferSource(),gain=audio.createGain();tone.buffer=buffer;gain.gain.value=strong?.08:.04;tone.connect(gain);gain.connect(root.PracticaOutput?.output(audio)||audio.destination);tone.start(t);tone.stop(t+.02);clicks.push(tone);tone.onended=()=>{try{tone.disconnect();gain.disconnect()}catch{}};return;}const osc=audio.createOscillator(),gain=audio.createGain();osc.frequency.value=strong?1760:1100;gain.gain.setValueAtTime(.055,t);gain.gain.exponentialRampToValueAtTime(.0001,t+.045);osc.connect(gain);gain.connect(root.PracticaOutput?.output(audio)||audio.destination);osc.start(t);osc.stop(t+.05);clicks.push(osc);osc.onended=()=>{try{osc.disconnect();gain.disconnect()}catch{}};}catch{}}
  function locator(beat,timeline){const m=timeline.find(z=>beat<z.end-EPS);if(m)return m;const last=timeline.at(-1),length=last.numer*4/last.denom,index=Math.floor(Math.max(0,beat-last.end)/length),start=last.end+index*length;return {...last,start,end:start+length,index:last.index+index+1,length};}
  function tick(){
   if(!audio||!['count','recording'].includes(phase))return;
   const now=audio.currentTime,elapsed=now-startTime,beat=position+Math.max(0,elapsed)*baseBpm/60,timeline=spans();
   if(elapsed>=limitSeconds||locator(beat,timeline).index>=512){finishRecording();return;}
   if(elapsed<0){const {unit,count}=recordingPulses(timeline,position,baseBpm),left=Math.ceil(-elapsed/(unit*60/baseBpm));pulse.textContent='Entrada · '+Math.max(1,Math.min(count,left));}
   else{if(phase!=='recording'){phase='recording';update()}const m=locator(beat,timeline);pulse.textContent='● Grabando · compás '+(m.index+1)+' · '+(Math.floor((beat-m.start)/(4/m.denom))+1);}
   // Audio-time scheduling, including compound meters counted in eighths.
   while(nextClick&&nextClick.time<now+.22){
    if(nextClick.time>=now-.025)clickAt(Math.max(now,nextClick.time),nextClick.strong);
    if(nextClick.countLeft>1){nextClick={...nextClick,time:nextClick.time+nextClick.step,countLeft:nextClick.countLeft-1,strong:false};continue;}
    if(nextClick.countLeft===1){const m=locator(position,timeline),unit=4/m.denom,local=(position-m.start)/unit,first=Math.ceil(local-EPS)*unit+m.start;nextClick={time:startTime+(first-position)*60/baseBpm,beat:first,strong:Math.abs(first-m.start)<EPS,countLeft:0};continue;}
    const b=nextClick.beat,m=locator(b+EPS*2,timeline),next=Math.min(m.end,b+4/m.denom),dest=locator(next+EPS*2,timeline);
    if(next<=b+EPS){nextClick=null;break}
    nextClick={time:startTime+(next-position)*60/baseBpm,beat:next,strong:Math.abs(next-dest.start)<EPS,countLeft:0};
   }
  }
  async function startRecording(){
   if(phase!=='idle'||source==='midi'&&!connected)return;
   baseBpm=Number(bpm.value);if(!Number.isFinite(baseBpm)||baseBpm<20||baseBpm>240){status.textContent='Elige un tempo de grabación entre 20 y 240.';return;}
   const tl=spans(),m=locator(position,tl),q=MIDI_GRIDS[sub];if(Math.abs((position-m.start)/q-Math.round((position-m.start)/q))>1e-5){status.textContent='El punto inicial no coincide con la rejilla elegida.';return;}
   phase='preparing';update();status.textContent=mono?'Solicitando acceso al micrófono…':'Preparando el metrónomo…';
   try{
    const C=root.AudioContext||root.webkitAudioContext;if(!C)throw Error('Este navegador no admite audio para el metrónomo.');
    audio=new C();await audio.resume();if(recordDialog!==r)return;if(source==='touch'){if(!root.PulsoTimbres?.prepareScore)throw Error('MS Basic no disponible.');await root.PulsoTimbres.prepareScore(audio,['piano'],{ensemble:true});}
    if(source==='midi'){
     midi=root.PianoMIDI.createInput({audioContext:audio,deviceId,onNoteOn:(...a)=>capture?.on(...a),onNoteOff:(...a)=>capture?.off(...a),onDisconnect:()=>{if(recordDialog!==r)return;capture?.cancel();capture=null;teardown();connected=false;phase='idle';status.textContent='Teclado desconectado. Se ha descartado la toma incompleta.';update();}});
     const selected=await midi.start();if(recordDialog!==r||!selected)return;
    }
    let acousticTranspose=0;
    if(source==='mic'){
     acousticTranspose=monoTranspose(score);if(!root.PulsoAudio?.createMic)throw Error('El reconocimiento monofónico no está disponible.');
     const config=root.PulsoScanBridge?.recordingMicSettings?.()||{},offset=(Number(config.latencyMs)||0)/1000;
     const pendingMic=root.PulsoAudio.createMic({audioContext:audio,referenceHz:config.referenceHz||440,sensitivity:config.sensitivity??50,adaptive:config.adaptive!==false,echoCancellation:true,onNoteOn:(m,t,meta)=>{if(recordDialog===r)capture?.on(m,t-offset,meta)},onNoteOff:(m,t,meta)=>{if(recordDialog===r)capture?.off(m,t-offset,meta)},onError:e=>{if(recordDialog!==r)return;capture?.cancel();capture=null;teardown();phase='idle';status.textContent=e?.message||'Micrófono interrumpido. Se ha descartado la toma incompleta.';update();}});
     mic=pendingMic;await pendingMic.start();if(recordDialog!==r){pendingMic.stop();return;}
    }
    const lead=recordingPulses(tl,position,baseBpm),entry=audio.currentTime+.14;
    startTime=entry+lead.leadSeconds;limitSeconds=Math.min(600,((512-tl.length)*tl.at(-1).numer*4/tl.at(-1).denom+tl.at(-1).end-position)*60/baseBpm);
    capture=(mono?monoAcousticCapture:midiCapture)({start:startTime,bpm:baseBpm,transpose:acousticTranspose,limit:limitSeconds,onChange:v=>noteCount.textContent=v+' notas'});
    nextClick={time:entry,step:lead.unit*60/baseBpm,countLeft:lead.count,strong:true};phase='count';status.textContent=mono?'Espera un compás completo y toca. Suelta o termina la última nota antes de detener la toma.':'Espera un compás completo y toca. La duración de cada tecla se registra sin usar el pedal.';update();tick();timer=setInterval(tick,35);
   }catch(e){if(recordDialog===r){teardown();phase='idle';status.textContent=e.message||'No se pudo iniciar la grabación.';update()}}
  }
  function finishRecording(){
   if(!capture||!audio)return;
   previewNotes=capture.stop(audio.currentTime);const omitted=capture.discarded||0;capture=null;teardown();
   if(!previewNotes.length){phase='idle';status.textContent=omitted?'Las notas detectadas no tuvieron un final acústico fiable. Repítelas y termina cada sonido antes de detener.':'No se han detectado notas después de la entrada.';update();return;}
   phase='review';status.textContent=previewNotes.length+' notas registradas. '+(omitted?omitted+' con final incierto omitidas; puedes añadirlas manualmente. ':'')+'Incorpora la toma para ajustarlas a la rejilla, o descártala.';pulse.textContent='Toma preparada';update();
  }
  function commitTake(allowMix){
   if(!previewNotes||!['review','mix'].includes(phase))return;
   try{const before=snapshot(),result=quantizedTake(score,previewNotes,{startBeat:position,grid:sub,staff:hand,allowMix});
    if(result.needsMix){phase='mix';status.textContent='Esta mano ya tiene notas en los compases grabados. La toma se puede añadir como voz independiente sin borrar las anteriores.';update();return;}
    pushHistory(history,before);future=[];score=result.score;mi=result.measure;selected=Math.max(0,score.measure(mi).notes.findIndex(n=>n.staff===hand&&n.voice===result.voice&&!n.rest));dirty=true;tupletSelection.clear();closeRecording();setStatus('Toma cuantizada incorporada · '+result.notes+' notas. Puedes editarla o deshacerla de una vez.');render();seekRoll(mi);
   }catch(e){status.textContent=e.message||'No se pudo incorporar la toma. El original y el editor se mantienen sin cambios.';}
  }
  // Compact tactile range, with true pointer identity and on/off timing.
  let touchBase=60,octaves=matchMedia('(max-width:550px)').matches?1:2;
  const touchRange=field('Registro táctil',[48,60,36,72].map(m=>[m,'Desde '+pitchName(spellMidi(m,0))]),touchBase,v=>{touchBase=+v;buildKeys(touchBase)}),touchSpan=field('Octavas táctiles',[[1,'Una octava'],[2,'Dos octavas']],octaves,v=>{octaves=+v;buildKeys(touchBase)});
  const keysBox=n('div','','pse-record-keyboard'),keyTools=n('div','','pse-fields');keyTools.append(touchRange,touchSpan);keyboard.append(keyTools,keysBox);
  // Use native Touch Events on touch devices, the same independent finger
  // identity strategy used by Arcade. In Safari the secondary PointerEvent
  // can be cancelled or lose capture while the physical finger stays down.
  const nativeTouch='ontouchstart' in root&&Number(root.navigator?.maxTouchPoints)>0,contacts=new Map();
  const taking=()=>audio&&capture&&(phase==='recording'||phase==='count');
  const fromNativeTouch=e=>nativeTouch&&e.pointerType==='touch';
  function touchTime(event,contact=null){
   const perf=root.performance.now(),now=audio?.currentTime;let at=Number(event?.timeStamp);
   if(at>1e12)at-=root.performance.timeOrigin||0;
   let t=Number.isFinite(now)&&Number.isFinite(at)&&at>=0&&Math.abs(at-perf)<60000?now+(at-perf)/1000:now;
   // Safari may duplicate an old timestamp. Never replace a genuine short
   // attack; only repair a stale stamp when the contact visibly remained held.
   if(contact&&Number.isFinite(now)&&t<=contact.start&&now-contact.start>.035)t=now;
   if(!contact&&Number.isFinite(now)&&now-t>.1&&[...contacts.values()].some(p=>p.stamp===event?.timeStamp))t=now;
   return t;
  }
  function keyAt(point){const el=document.elementFromPoint(point.clientX,point.clientY)?.closest('.pse-rec-key');return el&&keysBox.contains(el)?el:null;}
  function paintContacts(){const keys=new Set([...contacts.values()].map(p=>p.key));for(const key of keysBox.querySelectorAll('.pse-rec-key'))key.classList.toggle('down',keys.has(key));}
  function down(id,key,event){
   if(!taking()||!key||contacts.has(id))return;
   const m=+key.dataset.midi,tag='touch:'+id,t=touchTime(event);if(!Number.isFinite(t)||t<startTime-.025)return;
   contacts.set(id,{key,m,tag,start:t,stamp:event?.timeStamp});capture.on(m,t,tag);paintContacts();
   if(t>=startTime){try{const sampled=root.PulsoTimbres?.play(audio,m,t,.3,'key',true,null,root.PracticaOutput?.output(audio)||audio.destination,'piano');if(sampled?.o){pendingNodes.set(tag,{stop:()=>{const end=audio?.currentTime||t;sampled.v.gain.cancelScheduledValues(end);sampled.v.gain.setTargetAtTime(.0001,end,.023);sampled.o.stop(end+.1)}});return}setStatus('Sonido de piano no disponible. Comprueba el banco de sonidos.');}catch{}}
  }
  function up(id,event){const p=contacts.get(id);if(!p)return;contacts.delete(id);capture?.off(p.m,touchTime(event,p),p.tag);const osc=pendingNodes.get(p.tag);if(osc){try{osc.stop()}catch{}pendingNodes.delete(p.tag)}paintContacts();}
  keysBox.addEventListener('pointerdown',e=>{if(!taking()||fromNativeTouch(e)||(e.pointerType!=='touch'&&e.button!==0))return;const key=keyAt(e);if(!key)return;e.preventDefault();try{keysBox.setPointerCapture(e.pointerId)}catch{}down('p'+e.pointerId,key,e)});
  for(const type of ['pointerup','pointercancel','lostpointercapture'])keysBox.addEventListener(type,e=>{if(!fromNativeTouch(e))up('p'+e.pointerId,e)});
  keysBox.addEventListener('touchstart',e=>{if(e.cancelable)e.preventDefault();if(!nativeTouch)return;for(const point of Array.from(e.changedTouches||[]))down('t'+point.identifier,keyAt(point),e)},{passive:false});
  keysBox.addEventListener('touchmove',e=>{if(e.cancelable)e.preventDefault()},{passive:false});
  for(const type of ['touchend','touchcancel'])keysBox.addEventListener(type,e=>{if(e.cancelable)e.preventDefault();if(nativeTouch)for(const point of Array.from(e.changedTouches||[]))up('t'+point.identifier,e)},{passive:false});
  for(const type of ['contextmenu','selectstart','gesturestart','gesturechange','gestureend','dragstart'])keysBox.addEventListener(type,e=>{if(e.cancelable)e.preventDefault()},{passive:false});
  keysBox.addEventListener('keydown',e=>{if(e.target.matches('.pse-rec-key')&&(e.key===' '||e.key==='Enter')){e.preventDefault();if(!e.repeat)down('k'+e.target.dataset.midi,e.target,e)}});
  keysBox.addEventListener('keyup',e=>{if(e.target.matches('.pse-rec-key')&&(e.key===' '||e.key==='Enter')){e.preventDefault();up('k'+e.target.dataset.midi,e)}});
  function buildKeys(base){
   keysBox.replaceChildren();let white=0;const whites=octaves*7+1;for(let m=base;m<=base+octaves*12;m++){const dark=[1,3,6,8,10].includes(m%12),key=n('button','','pse-rec-key '+(dark?'black':'white'),{type:'button','aria-label':pitchName(spellMidi(m,0)),'data-midi':m});
    if(dark){key.style.left=((white-.30)/whites*100)+'%';key.style.width=(.60/whites*100)+'%';}else{key.style.left=(white++/whites*100)+'%';key.style.width=(100/whites)+'%';}
    keysBox.append(key);
   }
  }
  buildKeys(60);update();r.showModal();
 }
 const tupletBox=n('details','','pse-piano-add'),tupletControls=n('div','','pse-fields'),tupletSummary=n('p','','pse-copy');
 tupletBox.append(n('summary','Grupos irregulares · tresillos, quintillos y septillos'),tupletSummary,tupletControls);
 const ratioSelect=field('Rejilla irregular',[['','Normal'],['3:2','Tresillo · 3:2'],['5:4','Quintillo · 5:4'],['7:4','Septillo · 7:4']],tupletRatio,v=>{tupletRatio=v;tupletSelection.clear();render();});
 const pickBtn=button('Seleccionar grupo',()=>{tupletPicking=!tupletPicking;tupletSelection.clear();render();});
 const convertBtn=button('Convertir selección',()=>{const refs=[...tupletSelection].map(k=>k.split(':').map(Number));if(!refs.length||refs.some(a=>a[0]!==refs[0][0]))return setStatus('El grupo debe estar dentro de un compás.',true);mi=refs[0][0];mutate(mm=>({measure:mi,index:convertTuplet(mm,refs.map(a=>a[1]),tupletRatio)}));tupletSelection.clear();tupletPicking=false;render();});
 const tupletTools=n('div','','pse-roll-add-tools');tupletTools.append(ratioSelect,pickBtn,convertBtn);advancedContent.append(toolSection('Rejilla y grupos irregulares',tupletTools));
 function quickTuplet(ratio){
  const chosen=selectedEvents(),[count,normal]=TUPLET_RATIOS[ratio],first=chosen[0];
  if(!first||chosen.some(x=>x.m!==first.m))return setStatus('Elige una barra, o un grupo en un mismo compás.',true);
  const {m,e}=first;
  mutate(()=>{
   let index;
   if(chosen.length===1){
    if(e.lock||e.rest||e.group.members.length!==1||e.node.querySelector('notations,lyric'))throw Error('Selecciona una barra individual sin ligaduras.');
    const written=e.duration/normal;tupletSpec(m,ratio,written);
    deleteNote(m,e);score=reparse(serialize(score));
    const dst=score.measure(m.index);
    index=addTuplet(dst,{staff:e.staff,voice:e.voice,onset:e.at,ratio,written,slots:Array(count).fill(e.midi)});
    const notes=all(dst.node,'note').filter(x=>!one(x,'grace')).slice(index,index+count);
    for(const node of notes)for(const k of ['data-practica-hand','dynamics'])if(e.node.hasAttribute(k))node.setAttribute(k,e.node.getAttribute(k));
   }else{convertTuplet(m,chosen.map(x=>x.e.index),ratio);index=e.index;}
   multi=retainedSelection=false;return {measure:m.index,index};
  });
 }
 function pickTuplet(m,i){mi=m;selected=i;const k=m+':'+i;if(tupletSelection.has(k))tupletSelection.delete(k);else tupletSelection.add(k);render();}
 function renderTuplet(m,event){
   pickBtn.disabled=!tupletRatio;pickBtn.setAttribute('aria-pressed',String(tupletPicking));convertBtn.disabled=!tupletRatio||tupletSelection.size!==(TUPLET_RATIOS[tupletRatio]?.[0]||0);
   tupletControls.replaceChildren();tupletSummary.textContent=tupletRatio?'Selecciona barras consecutivas de igual duración o escribe un grupo completo. No se redondeará ningún valor.':'Selecciona una rejilla irregular para crear un grupo.';
   if(!tupletRatio)return;const count=TUPLET_RATIOS[tupletRatio][0];let staff=event?.staff||addStaff,voice=event?.voice||addVoice,onset=event?.at||0,written=m.div/2;const slots=Array(count).fill(undefined);
   const times=[];const q=tupletGridQuantum(m,tupletRatio,pxBeat());for(let t=0;t<m.expected;t+=q)times.push([t,beatLabel(t,m.div)]);if(!times.some(t=>t[0]===onset))times.push([onset,beatLabel(onset,m.div)]);
   if(!m.mono)tupletControls.append(field('Mano',[[1,'Derecha'],[2,'Izquierda']],staff,v=>staff=+v),field('Voz',Array.from({length:8},(_,i)=>[String(i+1),'Voz '+(i+1)]),voice,v=>voice=v));
   if(m.mono){staff=1;voice=m.monoVoice||event?.voice||'1';}
   const figureChoices=DURS.filter(d=>{try{tupletSpec(m,tupletRatio,d[2]*m.div);return true;}catch{return false;}}).map(d=>[d[2]*m.div,d[3]]);
   if(!figureChoices.some(d=>d[0]===written))written=figureChoices[0]?.[0];
   tupletControls.append(field('Inicio del grupo',times,onset,v=>onset=+v),field('Figura escrita',figureChoices,written,v=>written=+v));
   const pitches=[['','Elige nota o silencio'],['rest','Silencio'],...Array.from({length:88},(_,i)=>[21+i,pitchName(spellMidi(21+i,m.fifths))])];
   for(let i=0;i<count;i++)tupletControls.append(field('Posición '+(i+1),pitches,'',v=>slots[i]=v==='rest'?null:v===''?undefined:+v));
   tupletControls.append(button('Añadir grupo completo',()=>{if(slots.some(v=>v===undefined))return setStatus('Elige todas las notas o silencios del grupo.',true);mutate(mm=>({measure:mi,index:addTuplet(mm,{staff,voice,onset,ratio:tupletRatio,written,slots})}),{accidentals:true});}));
 }
 function setAddMode(){for(const [staff,b] of handButtons)b.setAttribute('aria-pressed',String((addMode?addStaff:score.measure(mi).notes[selected]?.staff||addStaff)===staff));addTools.hidden=!addMode;addDirect.setAttribute('aria-pressed',String(addMode));grid.classList.toggle('pse-roll-add-active',addMode);}
 function cellAtPoint(p){
  if(!rollView)return null;const gridRect=grid.getBoundingClientRect(),r=rollView.getBoundingClientRect();
  if(!r.width||!r.height)return null;
  const x=(gridRect.left+p.x-r.left)*Number(rollView.getAttribute('width'))/r.width,y=(gridRect.top+p.y-r.top)*Number(rollView.getAttribute('height'))/r.height;
  return rollGridCell(editorTimeline(),x,y,pxBeat(),rowHeight());
 }
 function selectPoint(cell){if(!cell)return;editAnchor={measure:cell.measure,tick:cell.tick};const m=score.measure(cell.measure);pointCaption.textContent='Compás '+m.number+' · tiempo '+beatLabel(cell.tick,m.div);if(rollView){rollView.querySelector('[data-edit-point]')?.remove();const span=editorTimeline().measures[cell.measure];if(span){const x=(span.start+cell.tick/m.div)*pxBeat();rollView.append(s('line',{x1:x,x2:x,y1:0,y2:rollHeight(),stroke:'#6745cf','stroke-width':1.5,'data-edit-point':'true','pointer-events':'none'}));}}}
 function placeFromGrid(p,clicked=null,draft=null){if(draft?.segments){insertCrossDraw(draft);return;}if(tupletRatio){tupletBox.open=true;goTools('Escritura');tupletBox.scrollIntoView({block:"nearest"});setStatus("Introduce el grupo completo para conservar la duración exacta.");return;}
  const position=draft?.position||cellAtPoint(p);if(!position)return;selectPoint(position);mi=position.measure;const m=score.measure(mi),figure=reuseDuration&&lastDuration!==null?lastDuration:addFigure,preferred=draft?.duration??(addMode?gridQuantum(m.div,pxBeat(),m.denom):figure*m.div);let duration=preferred;
  const staff=mono?1:clicked?.staff||addStaff;let voice=mono&&!polyStaff?score.monoVoice:clicked?.voice||String(addVoice);
  const playing=m.notes.filter(n=>n.staff===staff&&!n.rest&&n.at<=position.tick&&position.tick<n.at+n.duration);
  if(!playing.length){
   // A click in a blank time interval must not launch a new independent voice
   // just because the preferred (or remembered) figure extends into a later note.
   if(!mono||polyStaff)voice=gridVoiceChoices(score,m,staff,voice,position.tick,1,position.midi).primary;
   duration=fitInsertionDuration(m,staff,voice,position.tick,preferred);
  }else if(!Number.isSafeInteger(duration)||position.tick+duration>(m.partial?m.total:m.expected)){
   duration=DURS.map(d=>d[2]*m.div).find(d=>Number.isSafeInteger(d)&&d>0&&d<=Math.min(preferred,(m.partial?m.total:m.expected)-position.tick))||0;
  }
  if(!duration||!Number.isSafeInteger(duration)){setStatus('No cabe una figura en este punto. Amplía la rejilla o selecciona otra posición.',true);render();return;}
  const note={midi:position.midi,staff,onset:position.tick,duration};
  const insert=v=>mutate(mm=>({measure:mi,index:addTrackedNote(mm,{...note,voice:String(v)})}),{accidentals:true,regroup:true});
  if(mono&&!polyStaff||!playing.length){insert(voice);return;}
  const choose=gridVoiceChoices(score,m,staff,voice,position.tick,duration,position.midi);
  // Same attack and duration form a chord. Different rhythms stay in another
  // voice, even when the new note could technically fit inside a longer chord.
  const occupied=m.notes.filter(a=>a.staff===staff&&!a.rest&&a.at<position.tick+duration&&position.tick<a.at+a.duration);
  const equal=occupied.filter(a=>a.at===position.tick&&a.duration===duration&&a.group.lead.duration===duration&&voiceCanAdd(m,staff,a.voice,position.tick,duration,position.midi));
  if(equal.length){insert((equal.find(a=>a.voice===voice)||equal[0]).voice);return;}
  if(!occupied.length){insert(choose.primary);return;}
  const existing=[...new Set(score.measures.flatMap(x=>x.notes.filter(a=>a.staff===staff).map(a=>a.voice)))],other=new Set(score.measures.flatMap(x=>x.notes.filter(a=>a.staff!==staff).map(a=>a.voice))),blocked=new Set(occupied.map(a=>a.voice));
  const free=[voice,...existing,...Array.from({length:64},(_,i)=>String(i+1))].find(v=>!other.has(v)&&!blocked.has(v)&&voiceCanAdd(m,staff,v,position.tick,duration,position.midi));
  if(!free){setStatus('No hay una voz libre para esta duración.',true);render();return;}
  insert(free);
 }

 function insertCrossDraw(draft){
  if(draft.error){setStatus(draft.error,true);render();return;}
  const {position,voice,staff,segments}=draft;mi=position.measure;selectPoint(position);
  mutate(()=>{
   const spelling=spellMidi(position.midi,score.measure(mi).fifths),affected=new Set();let first=-1;
   for(const node of score.doc.querySelectorAll('['+LAST_INSERT+']'))node.removeAttribute(LAST_INSERT);
   for(let i=0;i<segments.length;i++){
    const a=segments[i],m=score.measure(a.measure);let index,node;
    if(Number.isInteger(a.joinMidi)){
     const parent=m.notes.find(e=>e.midi===a.joinMidi&&e.staff===staff&&e.voice===voice&&e.at===a.at&&e.duration===a.duration&&e.ties.length);
     if(!parent||parent.group.members.some(e=>e.staff!==staff||e.voice!==voice||e.duration!==a.duration||e.midi===position.midi))throw Error('El acorde ligado ha cambiado. Conserva las notas originales.');
     node=make(m.node,'note');add(node,'chord');const pitch=add(node,'pitch');add(pitch,'step',spelling.step);if(spelling.alter)add(pitch,'alter',spelling.alter);add(pitch,'octave',spelling.octave);
     setDuration({node},a.duration,m.div);const instrument=one(parent.node,'instrument');if(instrument)node.insertBefore(instrument.cloneNode(true),one(node,'type'));node.insertBefore(make(node,'voice',voice),one(node,'type'));add(node,'staff',staff);
     m.node.insertBefore(node,parent.group.members.at(-1).node.nextElementSibling);index=kids(m.node).filter(x=>x.localName==='note'&&!one(x,'grace')).indexOf(node);
    }else{index=addNote(m,{midi:position.midi,staff,voice,onset:a.at,duration:a.duration,spelling});node=kids(m.node).filter(x=>x.localName==='note'&&!one(x,'grace'))[index];}
    const types=[...(i>0?['stop']:[]),...(i<segments.length-1?['start']:[])];
    if(i===0){first=index;node.setAttribute(LAST_INSERT,'1');listen({midi:position.midi,staff,voice,onset:a.at,duration:a.duration},m.index);}
    if(types.length){const nt=one(node,'notations')||add(node,'notations');for(const type of types){const tie=make(node,'tie');tie.setAttribute('type',type);node.insertBefore(tie,one(node,'instrument')||one(node,'voice')||one(node,'type'));add(nt,'tied').setAttribute('type',type);}}
    affected.add(m.index);score=reparse(serialize(score));
   }
   for(const i of affected)fixAccidentals(score,i);score=reparse(serialize(score));first=score.measure(position.measure).notes.find(a=>a.node.hasAttribute(LAST_INSERT))?.index??first;return {measure:position.measure,index:first};
  });
 }

 // The score editor stores ordinary figures (not arbitrary tick lengths).
 // One-bar gestures keep the original duration/voice limits; a spanning
 // gesture uses an atomic multi-figure plan only when the mouse is released.
 function draftDraw(g,p){
  const t=editorTimeline(),cell=g.cell,m=score.measure(cell.measure),span=t.measures[cell.measure],q=gridQuantum(m.div,pxBeat(),m.denom),limit=m.partial?m.total:m.expected;
  const rect=rollView.getBoundingClientRect(),r=grid.getBoundingClientRect(),x=(r.left+p.x-rect.left)*Number(rollView.getAttribute('width'))/rect.width;
  const cross=crossDrawPlan(score,t,cell,x/pxBeat(),pxBeat(),mono?1:addStaff,String(addVoice),editorChains().chains);
  if(cross)return cross;
  const edge=clamp(Math.round((x/pxBeat()-span.start)*m.div/q)*q,0,limit);
  let onset=Math.min(cell.tick,edge),end=Math.max(cell.tick,edge);if(end===onset)end=Math.min(limit,onset+q);
  const staff=mono?1:addStaff,midi=cell.midi;let voice=mono&&!polyStaff?score.monoVoice:String(addVoice);
  const same=m.notes.filter(a=>a.staff===staff&&!a.rest&&a.midi===midi);
  if(same.some(a=>a.at<=cell.tick&&cell.tick<a.at+a.duration))return null;
  for(const a of same){if(a.at+a.duration<=cell.tick&&a.at+a.duration>onset)onset=Math.min(cell.tick,Math.ceil((a.at+a.duration)/q)*q);if(a.at>=cell.tick)end=Math.min(end,a.at);}
  const max=end-onset;if(max<=0)return null;
  let duration=DURS.map(d=>d[2]*m.div).find(d=>Number.isSafeInteger(d)&&d>0&&d<=max)||0;
  const playing=m.notes.some(a=>a.staff===staff&&!a.rest&&a.at<=onset&&onset<a.at+a.duration);
  if(!playing||mono&&!polyStaff){if(!mono||polyStaff)voice=gridVoiceChoices(score,m,staff,voice,onset,1,midi).primary;duration=fitInsertionDuration(m,staff,voice,onset,duration);}
  if(!duration)return null;
  return {position:{measure:cell.measure,tick:onset,midi},duration,span,m};
 }
 function showDraftDraw(g,p){rollView?.querySelector('[data-draw-preview]')?.remove();const d=draftDraw(g,p);if(!d||d.error)return;const x=(d.segments?d.begin:d.span.start+d.position.tick/d.m.div)*pxBeat(),beats=d.segments?d.duration:d.duration/d.m.div;rollView.append(s('rect',{'data-draw-preview':'true',x,y:pitchY(d.position.midi),width:Math.max(3,beats*pxBeat()-1.2),height:rowHeight()-2,rx:4,fill:'#4285f4aa',stroke:'#fff','stroke-dasharray':'3 2','pointer-events':'none'}));}
 function zoomCaption(){const axis=zoomAxis.querySelector('select').value;zoomRange.min=axis==='pitch'?65:50;zoomRange.max=axis==='pitch'?170:500;zoomRange.value=String(Math.round((axis==='pitch'?pitchZoom:zoom)*100));zoomValue.textContent=axis==='both'?Math.round(zoom*100)+'% × '+Math.round(pitchZoom*100)+'%':Math.round((axis==='pitch'?pitchZoom:zoom)*100)+'%';const m=score.measure(mi),ticks=tupletGridQuantum(m,tupletRatio,pxBeat()),q=ticks/m.div;gridValue.textContent=tupletRatio?tupletRatio+' · '+fractionLabel(ticks,m.div)+' t.':'1/'+Math.round(4/q);gridValue.title='Subdivisión de la rejilla';}
 function resizeRoll(next,cx,cy,anchor=null){const x=clamp(next.x,.5,5),y=clamp(next.y,.65,1.7),a=anchor||{beat:(grid.scrollLeft+cx-KEY_WIDTH)/pxBeat(),pitch:(grid.scrollTop+cy-RULER)/rowHeight()};if(Math.abs(x-zoom)>=.0001||Math.abs(y-pitchZoom)>=.0001){zoom=x;pitchZoom=y;zoomCaption();drawRoll();}const pos=rollAnchor(a.beat,a.pitch,pxBeat(),rowHeight(),cx,cy,KEY_WIDTH,RULER);grid.scrollLeft=pos.left;grid.scrollTop=pos.top;}
 function fitRoll(){const pitches=score.measures.flatMap(m=>m.notes.filter(a=>!a.rest).map(a=>a.midi)).concat(referenceRows().flatMap(r=>r.notes.map(a=>a.midi).filter(a=>Number.isFinite(a)&&a>=21&&a<=108))),all=pitches.length?pitches:[48,72];let lo=127,hi=0;for(const value of all){lo=Math.min(lo,value);hi=Math.max(hi,value);}const next=clamp((grid.clientHeight-RULER-16)/(Math.max(7,hi-lo+3)*BASE_Y),.5,1.35);zoom=next;pitchZoom=clamp((grid.clientHeight-RULER)/((innerHeight<=520?14:22)*BASE_Y),.65,1.7);const total=editorTimeline().total,available=Math.max(0,grid.clientWidth-KEY_WIDTH-22);xBase=clamp(available/(Math.max(1,Math.min(32,total))*next),BASE_X*.35,BASE_X*2);zoomCaption();drawRoll();grid.scrollTop=pitchY((lo+hi)/2)+rowHeight()/2-(grid.clientHeight-RULER)/2;const span=editorTimeline().measures[mi];grid.scrollLeft=Math.max(0,span.start*pxBeat()-30);}
 function changeHand(staff){
  const events=selectedEvents().filter(({e})=>!e.rest);
  if(!events.length)return selectEditHand(staff);
  mutate(()=>{for(const {e} of events){
   if(staff===e.staff)e.node.removeAttribute('data-practica-hand');else e.node.setAttribute('data-practica-hand',staff);
  }},{keepSelection:true});
 }
 function seekRoll(i){const span=editorTimeline().measures[i];if(span)grid.scrollLeft=Math.max(0,span.start*pxBeat()-18);}
 let rollSelection=null,updateWindow=null,windowFrame=0;
 grid.addEventListener('scroll',()=>{
  if(updateWindow&&!windowFrame)windowFrame=requestAnimationFrame(()=>{windowFrame=0;updateWindow?.();});
 },{passive:true});
 // A selection changes the highlights, not the underlying notation.
 function repaintSelection(){
  const state=rollSelection;
  if(!state||state.score!==score||state.staff!==addStaff||state.hands!==handSignature()||reviewMode||tupletPicking||!rollView?.isConnected)return false;
  const next=multi?new Set(selection):new Set(selected<0?[]:[mi+':'+selected]);
  for(const key of state.keys)if(!next.has(key))state.paint.get(key)?.(false);
  for(const key of next)if(!state.keys.has(key))state.paint.get(key)?.(true);
  state.keys=next;
  if(state.measure!==mi){
   for(const i of [state.measure,mi]){
    const cell=grid.querySelector('[data-measure-jump="'+i+'"]');
    if(cell&&!(i===0&&state.pickup))cell.setAttribute('fill',i===mi?'var(--ref-roll-active,#e8efff)':i%2?'var(--ref-roll-white,#f7f9fc)':'var(--ref-roll-black,#f0f4fb)');
   }
   state.measure=mi;buildOverview(state.timeline);
  }
  drawTransportCursor(false);return true;
 }
 // The control lane is independent from note gestures and remains visible
 // at the foot of the scrolling piano roll in every orientation.
 let selectedPedal=null;
 function toggleSelectedPedal(a){if(!a)return;if(a.automatic||a.suppressed){const off=!!a.automatic,index=a.measure;selectedPedal=null;mutate(()=>setAutomaticPedalDisabled(score,index,off));setStatus(off?"Pedal automático desactivado en el compás "+score.measures[index].number+".":"Pedal automático restaurado.");focusPedal();return;}if(a.editable){const authored=writtenPedalSpans(score).find(p=>Math.abs(p.start-a.start)<EPS&&Math.abs(p.end-a.end)<EPS);if(authored?.editable){selectedPedal=null;mutate(()=>setWrittenPedal(score,0,null,authored));focusPedal();}}}
 function clearPedalSelection(){selectedPedal=null;const lane=grid.querySelector('.pse-pedal-lane');if(lane){for(const group of lane.querySelectorAll('.pse-pedal-selected')){group.classList.remove('pse-pedal-selected');group.setAttribute('aria-pressed','false');}const b=lane.querySelector('.pse-pedal-delete'),title=lane.querySelector('.pse-pedal-label span');if(b)b.hidden=true;if(title)title.hidden=false;}}
 function focusPedal(){requestAnimationFrame(()=>grid.querySelector('.pse-pedal-surface')?.focus({preventScroll:true}));}
 function paintPedalLane(wrap,t,step,width,row){
  if(reviewMode||!isPedalPiano(score))return;
  const h=Math.round(clamp(row,24,30)),lane=n('div','','pse-pedal-lane',{'aria-label':'Pista de pedal de resonancia'});
  lane.style.height=h+'px';
  const label=n('div','','pse-pedal-label');label.style.width=KEY_WIDTH+'px';
  const title=n('span','Pedal'),remove=button('×',()=>toggleSelectedPedal(selectedPedal),'pse-pedal-delete');
  remove.title='Eliminar pedal seleccionado';remove.setAttribute('aria-label','Eliminar pedal seleccionado');remove.hidden=true;label.append(title,remove);
  const surface=s('svg',{width,height:h,viewBox:'0 0 '+width+' '+h,role:'group','aria-label':'Dibuja o ajusta barras de pedal',class:'pse-pedal-surface',tabindex:'0'});
  lane.append(label,surface);wrap.append(lane);
  const marks=writtenPedalSpans(score),auto=automaticPedalSpans(score).flatMap(a=>t.measures.filter(z=>a.startBeat<z.end-EPS&&a.endBeat>z.start+EPS).map(z=>({start:Math.max(a.startBeat,z.start),end:Math.min(a.endBeat,z.end),automatic:true,measure:z.m.index}))),suppressed=t.measures.filter(z=>z.m.node.getAttribute('data-practica-auto-pedal-off')==='1').map(z=>({start:z.start,end:z.end,suppressed:true,measure:z.m.index})),allMarks=[...auto,...suppressed,...marks],id=a=>(a.automatic?'auto:':a.suppressed?'off:':'')+a.start+':'+a.end;
  if(selectedPedal&&!allMarks.some(a=>id(a)===id(selectedPedal)))selectedPedal=null;
  let major='',minor='';for(const span of t.measures){major+='M'+span.start*step+' 0V'+h;const q=gridQuantum(span.m.div,step,span.m.denom)/span.m.div;for(let b=span.start+q;b<span.end-EPS;b+=q)minor+='M'+b*step+' 0V'+h;}
  major+='M'+t.total*step+' 0V'+h;
  for(const [d,color,w] of [[minor,'var(--ref-roll-line,#e0e6f0)',.5],[major,'var(--ref-roll-major,#c5d0e3)',1]])surface.append(s('path',{d,fill:'none',stroke:color,'stroke-width':w,'pointer-events':'none'}));
  const bars=[];
  function drawBar(a){
   const g=s('g',{[a.automatic||a.suppressed?'data-auto-pedal-span':'data-pedal-span']:id(a),role:'button',tabindex:'0','aria-label':a.automatic?'Pedal automático · Compás '+t.measures[a.measure].m.number+' · selecciona para desactivar':a.suppressed?'Pedal automático desactivado · Compás '+t.measures[a.measure].m.number+' · selecciona para restaurar':'Pedal escrito de '+Number(a.start.toFixed(3))+' a '+Number(a.end.toFixed(3))+(a.editable?'':' · original protegido')});
   const rect=s('rect',{x:a.start*step,y:3,width:Math.max(1,(a.end-a.start)*step),height:h-6,rx:3,class:'pse-pedal-bar'});
   g.append(rect);if(a.editable){const w=Math.min(11,(a.end-a.start)*step*.28);for(const edge of ['left','right'])g.append(s('rect',{x:(edge==='left'?a.start*step:a.end*step-w),y:1,width:w,height:h-2,rx:2,class:'pse-pedal-edge','data-pedal-edge':edge}));}
   else g.classList.add(a.automatic?'pse-pedal-auto':a.suppressed?'pse-pedal-off':'pse-pedal-locked');if(a.automatic||a.suppressed)g.append(s('title',{},a.automatic?'Pedal automático · seleccionar para desactivar':'Pedal automático desactivado · seleccionar para restaurar'));surface.append(g);bars.push({g,a});
  }
  allMarks.forEach(drawBar);
  function paintSelection(){for(const {g,a} of bars){const on=selectedPedal&&id(a)===id(selectedPedal);g.classList.toggle('pse-pedal-selected',!!on);g.setAttribute('aria-pressed',String(!!on));}remove.hidden=!(selectedPedal?.editable||selectedPedal?.automatic||selectedPedal?.suppressed);remove.textContent=selectedPedal?.suppressed?'+':'×';remove.title=selectedPedal?.automatic?'Desactivar pedal automático en este compás':selectedPedal?.suppressed?'Restaurar pedal automático en este compás':'Eliminar pedal seleccionado';remove.setAttribute('aria-label',remove.title);title.hidden=!remove.hidden;}
  paintSelection();
  const rawBeat=e=>clamp((e.clientX-surface.getBoundingClientRect().left)/step,0,t.total);
  const snap=b=>{const span=t.measures.find(z=>b<z.end-EPS)||t.measures.at(-1),q=gridQuantum(span.m.div,step,span.m.denom)/span.m.div;return clamp(span.start+Math.round((b-span.start)/q)*q,span.start,span.end);};
  const nextBeat=b=>{const span=t.measures.find(z=>b<z.end-EPS)||t.measures.at(-1);return Math.min(span.end,b+gridQuantum(span.m.div,step,span.m.denom)/span.m.div);};
  const choose=a=>{if(measureRange)clearMeasureSelection();selectedPedal=a;selected=-1;selection.clear();tupletSelection.clear();retainedSelection=false;paintSelection();repaintSelection();deleteBtn.disabled=true;};
  let drag=null,ghost=null;
  function showGhost(start,end){if(!ghost){ghost=s('rect',{y:2,height:h-4,rx:3,class:'pse-pedal-ghost','pointer-events':'none'});surface.append(ghost);}ghost.setAttribute('x',start*step);ghost.setAttribute('width',Math.max(2,(end-start)*step));}
  const clear=()=>{ghost?.remove();ghost=null;drag=null;};
  function valid(p){return p.end>p.start+EPS&&!marks.some(a=>a!==drag?.a&&p.start<a.end-EPS&&p.end>a.start+EPS);}
  function plan(e){const b=snap(rawBeat(e)),g=drag,a=g.a;let start,end;
   if(!a){start=Math.min(b,g.beat);end=Math.max(b,g.beat);if(end<=start+EPS)end=nextBeat(start);}
   else if(g.edge==='left'){start=Math.min(b,a.end);end=a.end;}
   else if(g.edge==='right'){start=a.start;end=Math.max(b,a.start);}
   else{const delta=b-g.beat,start0=clamp(a.start+delta,0,t.total-(a.end-a.start));start=start0;end=start0+a.end-a.start;}
   return {start,end};
  }
  lane.addEventListener('pointerdown',e=>e.stopPropagation());
  surface.addEventListener('pointerdown',e=>{
   e.stopPropagation();if(busy||e.pointerType==='mouse'&&e.button!==0)return;if(drag){clear();return;}
   e.preventDefault();surface.focus({preventScroll:true});pauseTransport({clear:true,announce:false});
   const target=e.target.closest?.('[data-pedal-span],[data-auto-pedal-span]'),a=allMarks.find(z=>id(z)===(target?.getAttribute('data-pedal-span')||target?.getAttribute('data-auto-pedal-span')));
   if(a){choose(a);if(a.automatic||a.suppressed){const beat=snap(rawBeat(e));setStatus(a.automatic?'Pulsa × para desactivar este compás o arrastra para escribir pedal.':'Pulsa + para restaurar o arrastra para escribir pedal.');if(!marks.ambiguous&&beat<t.total-EPS){drag={id:e.pointerId,x:e.clientX,beat,a:null,autoSelection:true,moved:false};try{surface.setPointerCapture(e.pointerId)}catch{}}return;}if(!a.editable){setStatus('Pedal original protegido.');return;}}else{choose(null);}
   const beat=snap(rawBeat(e));if(!a&&marks.ambiguous){setStatus('Pedal original protegido por indicaciones ambiguas.',true);return;}if(!a&&beat>=t.total-EPS)return;
   drag={id:e.pointerId,x:e.clientX,beat,a,edge:e.target.getAttribute('data-pedal-edge'),moved:false};try{surface.setPointerCapture(e.pointerId)}catch{}
  });
  surface.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;e.preventDefault();e.stopPropagation();if(Math.abs(e.clientX-drag.x)>3)drag.moved=true;if(!drag.moved&&(drag.a||drag.autoSelection))return;const p=plan(e);showGhost(p.start,p.end);ghost.classList.toggle('pse-pedal-invalid',!valid(p));});
  surface.addEventListener('pointerup',e=>{if(!drag||drag.id!==e.pointerId)return;e.preventDefault();e.stopPropagation();const a=drag.a,moved=drag.moved,autoSelection=drag.autoSelection,p=plan(e),ok=valid(p);clear();if((a||autoSelection)&&!moved)return;if(!ok){setStatus('El pedal no puede superponerse ni quedar sin duración.',true);return;}selectedPedal={...p,editable:true};mutate(()=>setWrittenPedal(score,p.start,p.end,a||null));focusPedal();});
  for(const type of ['pointercancel','lostpointercapture'])surface.addEventListener(type,e=>{if(drag?.id===e.pointerId)clear();});
  surface.addEventListener('keydown',e=>{
   const target=e.target.closest?.('[data-pedal-span],[data-auto-pedal-span]'),a=allMarks.find(z=>id(z)===(target?.getAttribute('data-pedal-span')||target?.getAttribute('data-auto-pedal-span')))||allMarks.find(z=>selectedPedal&&id(z)===id(selectedPedal));
   if(a&&(a.automatic||a.suppressed)&&['Delete','Backspace'].includes(e.key)){e.preventDefault();e.stopPropagation();toggleSelectedPedal(a);return;}
   if(e.key==='Escape'){e.preventDefault();e.stopPropagation();clearPedalSelection();return;}
   if(['Enter',' '].includes(e.key)){e.preventDefault();e.stopPropagation();if(a){choose(a);return;}const span=t.measures[mi],start=snap(span.start+(editAnchor?.measure===mi?editAnchor.tick/span.m.div:0)),end=nextBeat(start);if(marks.ambiguous||!valid({start,end})){setStatus('No se puede añadir pedal en esta posición.',true);return;}selectedPedal={start,end,editable:true};mutate(()=>setWrittenPedal(score,start,end));focusPedal();return;}
   if(a?.editable&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();e.stopPropagation();const span=t.measures.find(z=>a.start<z.end-EPS)||t.measures.at(-1),delta=(e.key==='ArrowRight'?1:-1)*gridQuantum(span.m.div,step,span.m.denom)/span.m.div,start=e.shiftKey?a.start:clamp(a.start+delta,0,t.total-(a.end-a.start)),end=e.shiftKey?clamp(a.end+delta,a.start,t.total):start+a.end-a.start;if(!(end>start+EPS)||marks.some(z=>z!==a&&start<z.end-EPS&&end>z.start+EPS))return;selectedPedal={start,end,editable:true};mutate(()=>setWrittenPedal(score,start,end,a));focusPedal();}
  });
 }
 function drawRoll(){const t=editorTimeline(),step=pxBeat(),row=rowHeight(),appendable=!reviewMode&&(!fixedMeasureCount||!!workspace)&&score.measures.length<512,tail=appendable?Math.max(48,Math.round((Math.max(92,Math.min(140,step*1.6))+Math.max(KEY_WIDTH,overviewGutter())-KEY_WIDTH)/2)):20,width=Math.max(20,t.total*step+tail),height=rollHeight();const wrap=n('div','','pse-roll-content');wrap.style.width=((appendable?KEY_WIDTH:Math.max(KEY_WIDTH,overviewGutter()))+width)+'px';const ruler=n('div','','pse-roll-ruler'),corner=n('div','Piano','pse-roll-corner');corner.style.width=KEY_WIDTH+'px';ruler.style.height=RULER+'px';const header=s('svg',{width,height:RULER,viewBox:'0 0 '+width+' '+RULER,'aria-label':'Línea de tiempo completa',role:'group'});ruler.append(corner,header);const board=n('div','','pse-roll-board');const keyboard=s('svg',{width:KEY_WIDTH,height,viewBox:'0 0 '+KEY_WIDTH+' '+height,role:'img','aria-label':'Teclado vertical del piano',class:'pse-roll-keyboard'});const view=s('svg',{width,height,viewBox:'0 0 '+width+' '+height,role:'group','aria-label':'Partitura completa · ambas manos',class:'pse-roll-timeline'});board.append(keyboard,view);wrap.append(ruler,board);rollView=view;
  if(appendable){
   const start=KEY_WIDTH+t.total*step,tailWidth=tail;
   const head=n('div','','pse-add-tail-head'),body=n('div','','pse-add-tail-body'),menu=button('⋯',addMeasuresMenu,'pse-add-tail-menu'),plus=button('+',()=>appendTail(1),'pse-add-tail-plus');
   menu.setAttribute('aria-label','Añadir varios compases al final');menu.title='Añadir varios compases al final';plus.setAttribute('aria-label','Añadir un compás al final');plus.title='Añadir un compás al final';
   for(const el of [head,body]){el.style.left=start+'px';el.style.width=tailWidth+'px';}
   body.style.setProperty('--tail-center',Math.max(RULER+8,(grid.clientHeight+RULER-44)/2)+'px');head.append(menu);body.append(plus);ruler.append(head);board.append(body);
  }
  const mk=(parent,tag,attrs,text)=>{const e=s(tag,attrs,text);parent.append(e);return e;};
  for(let p=108;p>=21;p--){let y=pitchY(p),white=PCS.includes(p%12),c=p%12===0,caption=pitchName(spellMidi(p,0));mk(view,'rect',{x:0,y,width,height:row,fill:p===60?'var(--ref-middle-c-row,#fff1d2)':white?'var(--ref-roll-white,#fff)': 'var(--ref-roll-black,#eef2f8)','data-pitch-row':p});mk(view,'line',{x1:0,x2:width,y1:y+row,y2:y+row,stroke:c?'var(--ref-roll-major,#c5d0e3)':'var(--ref-roll-line,#e0e6f0)','stroke-width':c?1.15:.7});mk(keyboard,'rect',{x:.5,y:y+.5,width:KEY_WIDTH-1,height:row-1,rx:1.6,fill:p===60?'var(--ref-middle-c-key,#ffdf9e)':'var(--ref-key-white,#fff)',stroke:p===60?'var(--ref-middle-c-border,#b18942)':'var(--ref-key-edge,#cad4e3)','stroke-width':p===60?1.3:.8,'data-key-pitch':p,...(p===60?{'aria-label':'Do central · '+caption,role:'img'}:{})});if(!white)mk(keyboard,'rect',{x:0,y:y+.7,width:KEY_WIDTH*.71,height:Math.max(2,row-1.4),rx:2,fill:'#293850',stroke:'#172b30'});{mk(keyboard,'text',{x:white?KEY_WIDTH-3:KEY_WIDTH*.71-2,y:y+row*.68,fill:p===60?'var(--ref-middle-c-text,#593c10)':white?'var(--ref-key-text,#586985)':'#f6fbfb','font-size':Math.max(8,Math.min(11,row*.55)),'font-weight':c?740:530,'text-anchor':'end'},caption);}}
  const optionalPickup=root.PracticaScoreFiles?.hasOptionalPickup?.(score.doc)&&t.measures[0];if(optionalPickup)mk(view,'rect',{x:0,y:0,width:optionalPickup.length*step,height,fill:'#83958e','fill-opacity':.14,'pointer-events':'none','data-optional-pickup':'true'});const restY=88*row; // Rest notation is visible in Partitura, not an extra piano-roll lane.
  for(const span of t.measures){const {m,start,length}=span,x=start*step,w=length*step;mk(header,'rect',{x,y:0,width:w,height:RULER,fill:optionalPickup&&m.index===0?'#d9e3df':reviewMode&&(m.node.hasAttribute(omr.MEASURE)||m.notes.some(isReviewNote))?'#ffd9d6':m.index===mi?'var(--ref-roll-active,#e8efff)':m.index%2?'var(--ref-roll-white,#f7f9fc)':'var(--ref-roll-black,#f0f4fb)',cursor:'pointer','data-measure-jump':m.index});mk(header,'text',{x:x+6,y:13,fill:'var(--ref-roll-text,#26457b)','font-size':11,'font-weight':720,'pointer-events':'none'},optionalPickup&&m.index===0?(w>100?'Anacrusa · 0':'0'):w>110?'Compás '+m.number+' · '+m.numer+'/'+m.denom:m.number);mk(view,'line',{x1:x,x2:x,y1:0,y2:height,stroke:'var(--ref-roll-major,#b3c1d6)','stroke-width':1.5,'data-measure-line':m.index});mk(header,'line',{x1:x,x2:x,y1:0,y2:RULER,stroke:'var(--ref-roll-major,#b3c1d6)','stroke-width':1.3});mk(header,'text',{x:x+3,y:24,fill:'var(--ref-roll-text,#3c5353)','font-size':9,'pointer-events':'none'},'1');for(const g of timelineGuides(span,step,tupletRatio)){const gx=x+g.beat*step,beat=g.kind==='beat';mk(view,'line',{x1:gx,x2:gx,y1:0,y2:height,stroke:beat?'var(--ref-roll-major,#d2dbe9)':'var(--ref-roll-line,#e2e8f2)','stroke-width':beat?1:.7,'stroke-dasharray':'','data-grid-kind':g.kind});mk(header,'line',{x1:gx,x2:gx,y1:beat?19:27,y2:RULER,stroke:beat?'var(--ref-roll-major,#b3c1d6)':'var(--ref-roll-line,#dce3ee)','stroke-width':beat?1.1:.7});if(beat&&step*4/m.denom>=18)mk(header,'text',{x:gx+3,y:24,fill:'var(--ref-roll-text,#536b68)','font-size':9,'pointer-events':'none'},g.number);}}
  for(const span of t.measures){let last=-Infinity;for(const mark of tempoMap().byMeasure[span.m.index]){const x=(span.start+mark.at/span.m.div)*step;if(mark.at<0||mark.at>=span.length*span.m.div)continue;mk(view,'line',{x1:x,x2:x,y1:0,y2:height,stroke:'#b78639','stroke-width':1,'stroke-dasharray':'4 4','data-tempo-line':mark.at});const badge=mk(header,'g',{'data-measure-jump':span.m.index,'data-tempo-mark':mark.at,'aria-label':tempoMarkLabel(mark)});mk(badge,'line',{x1:x,x2:x,y1:Math.min(33,RULER-6),y2:RULER,stroke:'#a97128','stroke-width':1.4});mk(badge,'title',{},tempoMarkLabel(mark));if(RULER>40&&x>=last+75){mk(badge,'text',{x:x+3,y:44,fill:'#865817','font-size':11,'font-weight':700,'pointer-events':'none'},tempoMarkLabel(mark));last=x;}}}
  if(editAnchor){const span=t.measures[editAnchor.measure];if(span){const x=(span.start+editAnchor.tick/span.m.div)*step;mk(view,'line',{x1:x,x2:x,y1:0,y2:height,stroke:'#ec535a','stroke-width':1.5,'data-edit-point':'true','pointer-events':'none'});}}
  for(const span of t.measures){const points=new Map();for(const mark of span.m.clefMarks||[]){const entries=points.get(mark.at)||[];entries.push(mark);points.set(mark.at,entries);if(mark.at>0)mk(view,'line',{x1:(span.start+mark.at/span.m.div)*step,x2:(span.start+mark.at/span.m.div)*step,y1:0,y2:height,stroke:'#496a8b','stroke-width':1,'stroke-dasharray':'3 5','data-clef-line':mark.at});}for(const [at,marks] of points){const x=(span.start+at/span.m.div)*step,label=marks.map(mark=>(mark.code==='G2'?'𝄞':mark.code==='F4'?'𝄢':'𝄡')+(mono?'':mark.staff===1?' D':' I')).join(' · ');const badge=mk(header,'g',{'data-measure-jump':span.m.index,'data-clef-mark':at,'aria-label':'Cambio de clave · '+label});mk(badge,'line',{x1:x,x2:x,y1:Math.min(49,RULER-4),y2:RULER,stroke:'#496a8b','stroke-width':1.2});if(RULER>40)mk(badge,'text',{x:x+3,y:60,fill:'#496a8b','font-size':11,'font-weight':680},label);mk(badge,'title',{},'Clave '+label+' · tiempo '+beatLabel(at,span.m.div));}}
  const endX=t.total*step;mk(view,'line',{x1:endX,x2:endX,y1:0,y2:height,stroke:'#365a50','stroke-width':2,'data-score-end':'true'});mk(header,'line',{x1:endX,x2:endX,y1:0,y2:RULER,stroke:'#365a50','stroke-width':2});
  for(const rowRef of referenceRows()){const group=mk(view,'g',{'pointer-events':'none','data-reference-track':rowRef.id,'aria-label':rowRef.name+' · referencia'});for(const note of rowRef.notes){if(!Number.isFinite(note.beat)||!Number.isFinite(note.midi)||note.midi<21||note.midi>108||note.beat<0||note.beat>=t.total||!(note.duration>0))continue;const x=note.beat*step,y=pitchY(note.midi),w=Math.max(2,Math.min(t.total-note.beat,note.duration)*step-1.2);mk(group,'rect',{x,y:y+.2,width:w,height:row-.4,rx:Math.min(3,row/4),fill:rowRef.color,'fill-opacity':.25,stroke:rowRef.color,'stroke-width':1.2,'stroke-dasharray':'4 2','data-reference-pitch':note.midi});}}
  const {chains,covered}=editorChains(),onsets=t.measures.flatMap(({m,start})=>m.notes.filter(event=>!covered.has(event)).map(event=>({m,event,beat:start+event.at/m.div,end:chains.get(event)?.end??start+(event.at+event.duration)/m.div}))),byPitch=new Map();for(const a of onsets){const key=a.event.rest?'rest':a.event.midi;const l=byPitch.get(key)||[];l.push(a);byPitch.set(key,l);}for(const list of byPitch.values()){list.sort((a,b)=>a.beat-b.beat);let cluster=[],end=-Infinity;const lanes=()=>{const ids=[...new Set(cluster.map(a=>a.event.staff+':'+a.event.voice))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));for(const a of cluster){a.lanes=ids.length;a.lane=ids.indexOf(a.event.staff+':'+a.event.voice);}};for(const a of list){if(a.beat>=end-EPS){lanes();cluster=[];end=-Infinity;}cluster.push(a);end=Math.max(end,a.end);}lanes();}
  const monoTrackColor=mono&&workspace?activeTrackColor():null;
  const highlights=rollSelection={score,staff:addStaff,hands:handSignature(),measure:mi,keys:new Set(),paint:new Map(),timeline:t,pickup:optionalPickup};
  function bar(a){const {event,m,beat}=a,staff=barHand(event),editable=canEditNote(event),sel=editable&&(tupletPicking?tupletSelection.has(m.index+':'+event.index):multi?selection.has(m.index+':'+event.index):m.index===mi&&selected===event.index),suspect=isReviewNote(event),color=suspect?'#d54747':monoTrackColor?monoTrackColor:staff===1?'#3478ed':'#925ed7',dark=suspect?'#a62b2b':monoTrackColor?monoTrackColor:staff===1?'#285fe9':'#7449bb',x=beat*step,y0=event.rest?restY:pitchY(event.midi),lanes=event.rest?Math.max(2,a.lanes||1):a.lanes||1,lane=event.rest&&lanes===2?(staff===2?1:0):a.lane||0,h=Math.max(2,row/lanes-2),y=y0+lane*row/lanes+1,w=Math.max(3,(a.end-beat)*step-1.2),label=(suspect?'Nota por revisar · ':'')+(event.rest?'Silencio':pitchName(event.pitch))+(mono?'':' · mano '+(staff===1?'derecha':'izquierda')+' · voz '+event.voice)+' · compás '+m.number;const group=mk(view,'g',{'data-note':event.index,'data-measure':m.index,'data-hand':staff,'data-review':suspect?'pending':'','data-pitch':event.midi??'rest',role:'button',tabindex:editable?'0':'-1','aria-disabled':String(!editable),'aria-label':label,'aria-pressed':String(sel),class:'pse-roll-event'+(!editable?' pse-other-hand':'')+(sel?' pse-roll-selected':'')+(event.lock?' pse-roll-locked':'')});const rect=mk(group,'rect',{x,y,width:w,height:h,rx:Math.min(5,h/3),fill:suspect?color:event.rest?(staff===1?'#6c9e80':'#90aec8'):sel?dark:color,stroke:sel?'#192945':dark,'stroke-width':sel?2:1,'data-roll-bar':'true'});mk(group,'title',{},label);if(w>26&&h>9)mk(group,'text',{x:x+(w>56?9:4),y:y+h*.68,fill:'#fff','font-size':Math.max(7,Math.min(10,h*.58)),'pointer-events':'none','data-roll-label':'true'},event.rest?'Sil.':pitchName(event.pitch));
   if(editable&&(!event.lock||chains.has(event))&&w>=3){const handleW=Math.min(18,Math.max(1,w*.25));for(const edge of (event.lock?['right']:['left','right']))mk(group,'rect',{x:edge==='left'?x:x+w-handleW,y,width:handleW,height:h,rx:2,fill:sel?'#d0e5db':dark,opacity:sel?.88:0,class:sel?'pse-edge':'pse-edge pse-hover-edge','data-resize':edge});}
   const id=m.index+':'+event.index;
   a.group=group;if(sel)highlights.keys.add(id);
   highlights.paint.set(id,on=>{
    group.setAttribute('aria-pressed',String(on));
    group.classList.toggle('pse-roll-selected',on);
    group.classList.toggle('pse-other-hand',!editable);
    rect.setAttribute('fill',on?dark:color);rect.setAttribute('stroke',on?'#192945':dark);
    rect.setAttribute('stroke-width',on?2:1);
    for(const edge of group.querySelectorAll('[data-resize]')){
     edge.setAttribute('opacity',on?.88:0);edge.setAttribute('fill',on?'#d0e5db':dark);edge.classList.toggle('pse-hover-edge',!on);
    }
   });
   group.onkeydown=e=>{if(!editable)return;if(multi&&['Enter',' '].includes(e.key)){e.preventDefault();toggleNote(m.index,event.index);return;}if(tupletPicking&&['Enter',' '].includes(e.key)){e.preventDefault();pickTuplet(m.index,event.index);return;}if(!['Enter',' ','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();const p=e.key==='ArrowUp'?1:e.key==='ArrowDown'?-1:0,dx=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0;editRoll(m.index,event.index,event.ties.length||event.rest?0:p,event.lock?0:dx*gridQuantum(m.div,pxBeat(),m.denom)/m.div,'move');grid.querySelector('[data-measure="'+mi+'"][data-note="'+selected+'"]')?.focus({preventScroll:true});};
  }
  const pitched=onsets.filter(a=>!a.event.rest);
  let left=Infinity,right=-Infinity;
  function paintWindow(){
   const x=grid.scrollLeft,size=Math.max(grid.clientWidth,640);
   if(x>=left+size*.35&&x+size<=right-size*.35)return;
   left=x-size;right=x+size*2;
   for(const a of pitched){
    const id=a.m.index+':'+a.event.index;
    const visible=a.end*step>=left&&a.beat*step<=right;
    if((visible||a.m.index===mi&&a.event.index===selected)&&!a.group)bar(a);
    if(!visible&&a.group&&!highlights.keys.has(id)&&!a.group.contains(document.activeElement)){
     highlights.paint.delete(id);a.group.remove();a.group=null;
    }
   }
  }
  updateWindow=(pitched.length>500||pitched.length>180&&width>4*Math.max(grid.clientWidth,640))&&!reviewMode?paintWindow:null;
  if(updateWindow)paintWindow();else pitched.forEach(bar);
  paintPedalLane(wrap,t,step,width,row);
  grid.replaceChildren(wrap);queueVelocity();buildOverview(t);drawTransportCursor(false);grid.setAttribute('data-total-measures',String(t.measures.length));grid.setAttribute('data-zoom',String(zoom));grid.setAttribute('data-pitch-zoom',String(pitchZoom));
 }
 function resizeIndividualVoice(m,event,onset,duration){
  const g=event.group;if(m.mono&&!m.polyStaff||g.members.length<2||duration===event.duration)return null;
  if(g.members.filter(a=>a!==event).every(a=>a.duration===duration)&&onset===event.at)return null;
  if(event.lock||g.members.some(a=>a.lock||a.ties.length)||event.rest)throw Error('Esta figura vinculada no puede separarse.');
  if(!durationSpec(duration,m.div)||onset<0||onset+duration>(m.partial?m.total:m.expected))throw Error('La figura no cabe en este compás.');
  const used=new Set(score.measures.flatMap(mm=>mm.notes.map(a=>a.voice))),otherStaff=new Set(score.measures.flatMap(mm=>mm.notes.filter(a=>a.staff!==event.staff).map(a=>a.voice))),sameStaff=[...new Set(score.measures.flatMap(mm=>mm.notes.filter(a=>a.staff===event.staff).map(a=>a.voice)))];
  const voice=[...sameStaff.filter(v=>v!==event.voice&&!otherStaff.has(v)&&!overlap(m,{staff:event.staff,voice:v},onset,duration,new Set())),...Array.from({length:64},(_,i)=>String(i+1)).filter(v=>!used.has(v))][0];
  if(!voice)throw Error('No hay una voz independiente disponible.');
  const node=event.node;deleteNote(m,event);one(node,'chord')?.remove();put(node,'voice',voice);setDuration({node},duration,m.div);one(node,'stem')?.remove();
  const after=all(m.node,'barline').find(b=>(b.getAttribute('location')||'right')==='right')||null;tickShift(m,onset-m.cursor,after);m.node.insertBefore(node,after);tickShift(m,m.cursor-onset-duration,after);
  return kids(m.node).filter(a=>a.localName==='note'&&!one(a,'grace')).indexOf(node);
 }
 function editRoll(measureIndex,noteIndex,deltaPitch,deltaBeat,mode){mi=measureIndex;selected=noteIndex;const m=score.measure(mi),event=m.notes[selected];if(!canEditNote(event))return render();const timeline=editorTimeline(),span=timeline.measures[mi],fromBeat=span.start+event.at/m.div;let target=mi,onset=event.at,duration=event.duration;
  if(mode==='move'&&deltaBeat&&event.group.members.length>1&&!event.lock){
   editBatch({m:mi,idx:selected,mode},deltaBeat*pxBeat(),-deltaPitch*rowHeight());return;
  }
  const sustain=crossBarResizePlan(timeline,m,event,deltaBeat,mode,pxBeat(),editorChains().chains.get(event));
  if(sustain){if(sustain.error){setStatus(sustain.error,true);render();return;}
   mutate(()=>{const spelling=deltaPitch&&mode==='move'?spellMidi(event.midi+deltaPitch,score.measure(sustain.target).fifths):event.pitch;const result=replaceSustain(score,event,sustain,reparse,spelling);score=result.score;return result;});return;
  }
  const plan=rollEditPlan(timeline,m,event,deltaBeat,mode,pxBeat());
  if(!plan){setStatus('No se puede mover o redimensionar fuera del compás de destino.',true);render();return;}
  ({target,onset,duration}=plan);
  if(!deltaPitch&&target===mi&&onset===event.at&&duration===event.duration){render();return;}
  if(target!==mi){mutate((mm,a)=>{if(deltaPitch&&!a.rest)applyPitch(a,spellMidi(a.midi+deltaPitch,score.measure(target).fifths));return {measure:target,index:moveAcross(score,a,target,onset)};},{accidentals:true,otherMeasure:target,regroup:true});}
  else mutate((mm,a)=>{const split=mode!=='move'?resizeIndividualVoice(mm,a,onset,duration):null;if(split!==null)return {measure:mi,index:split};if(deltaPitch&&!a.rest)applyPitch(a,spellMidi(a.midi+deltaPitch,mm.fifths));const moved=onset!==a.at||duration!==a.duration?relocate(mm,a,onset,duration):null;return {measure:mi,index:Number.isInteger(moved)?moved:kids(mm.node).filter(x=>x.localName==='note'&&!one(x,'grace')).indexOf(a.node)};},{accidentals:!!deltaPitch||onset!==event.at,regroup:onset!==event.at||duration!==event.duration});
 }
 function editBatch(g,dx,dy){
  const events=selectedEvents(),anchor=score.measure(g.m).notes[g.idx],tl=editorTimeline(),m=score.measure(g.m);
  if(!anchor||!events.length)return;
  const mode=g.mode,q=gridQuantum(m.div,pxBeat(),m.denom)/m.div,delta=Math.round(dx/pxBeat()/q)*q,pitchDelta=mode==='move'?-Math.round(dy/rowHeight()):0,plan=mode==='move'?(()=>{const pos=timelinePosition(tl,tl.measures[g.m].start+anchor.at/m.div+delta,pxBeat());return pos&&{target:pos.measure,onset:pos.tick,duration:anchor.duration};})():mode==='right'&&delta>0&&anchor.at+anchor.duration+delta*m.div>(m.partial?m.total:m.expected)?{target:m.index,onset:anchor.at,duration:anchor.duration+delta*m.div}:rollEditPlan(tl,m,anchor,delta,mode,pxBeat());
  if(!plan){setStatus('La selección no cabe en ese compás.',true);render();return;}
  const actualShift=tl.measures[plan.target].start+plan.onset/score.measure(plan.target).div-(tl.measures[g.m].start+anchor.at/m.div),durationDelta=(plan.duration-anchor.duration)/m.div;
  const sameAttack=events.every(({m:mm,e})=>Math.abs(tl.measures[mm.index].start+e.at/mm.div-(tl.measures[g.m].start+anchor.at/m.div))<EPS);
  if(mode==='move'&&!actualShift&&!pitchDelta||mode!=='move'&&!durationDelta){render();return;}
  const before=serialize(score),markers='data-practica-temporary-selection';let nextSelection=null;
  mutate(()=>{
   // Only explicitly selected pitches move, even inside a harmonic interval.
   // Protect linked figures and refuse collisions instead of silently dropping music.
   let jobs=[],seen=new Set(),affected=new Set();
   for(const {m:mm,e} of events){
    const members=[e];for(const a of members){if(seen.has(a))continue;seen.add(a);if(!canEditNote(a)||a.lock||a.ties.length||a.rest&&fullMeasureRest(mm,a))throw Error('La selección incluye figuras protegidas.');affected.add(mm.index);a.node.setAttribute(markers,String(jobs.length));jobs.push({i:jobs.length,measure:mm.index,at:a.at,duration:a.duration,midi:a.midi,lead:a===a.group.lead,group:a.group,div:mm.div});}
   }
   const find=j=>{for(const mm of score.measures){const e=mm.notes.find(a=>a.node.getAttribute(markers)===String(j.i));if(e)return {mm,e};}throw Error('No se pudo conservar una nota seleccionada.');};
   if(mode==='move'){
    if(actualShift)for(const j of jobs){
     const {mm,e}=find(j);
     if(!e.group.members.some(n=>!n.node.hasAttribute(markers)))continue;
     const v=Array.from({length:64},(_,i)=>String(i+1)).find(v=>!mm.notes.some(a=>a.voice===v));
     if(!v)throw Error('No hay una voz libre para separar esta nota.');
     separatePitch(mm,e,v);j.lead=true;j.group={};score=reparse(serialize(score));
    }
    const leadJobs=jobs.filter(j=>j.lead).sort((a,b)=>actualShift>=0?b.measure-a.measure||b.at/b.div-a.at/a.div:a.measure-b.measure||a.at/a.div-b.at/b.div);
    for(const j of actualShift?leadJobs:[]){const {mm,e}=find(j),start=tl.measures[j.measure].start+j.at/j.div+actualShift,t=tl.measures.find(z=>start>=z.start-EPS&&start<z.end-EPS);if(!t)throw Error('La selección sale de la partitura.');
     const onset=Math.round((start-t.start)*t.m.div);if(Math.abs(onset-(start-t.start)*t.m.div)>EPS)throw Error('La selección no coincide con la resolución del compás de destino.');affected.add(t.m.index);
     const dur=e.group.lead.duration/mm.div,overflow=start+dur>t.end+EPS;
     if(overflow){const sp= crossBarResizePlan(editorTimeline(),mm,e,actualShift,'move',pxBeat(),null,true);if(!sp||sp.error)throw Error(sp?.error||'Esta figura vinculada o acorde no se puede dividir entre compases.');const result=replaceSustain(score,e,sp,reparse,pitchDelta?spellMidi(e.midi+pitchDelta,t.m.fifths):e.pitch);score=result.score;for(const k of jobs)if(k.group===j.group)k.pitchApplied=true;}
     else {if(t.m.index===mm.index)relocate(mm,e,onset,e.duration,{merge:!pitchDelta,excludeMarker:markers});else moveAcross(score,e,t.m.index,onset,{merge:!pitchDelta,excludeMarker:markers});score=reparse(serialize(score));}
    }
    if(pitchDelta)for(const j of jobs){if(j.pitchApplied)continue;const {mm,e}=find(j);if(!e.rest)applyPitch(e,spellMidi(e.midi+pitchDelta,mm.fifths));}
   }else{
    const resize=jobs.map(j=>{const old=j.duration/j.div,desired=sameAttack?plan.duration/m.div:old+durationDelta,durations=DURS.map(d=>d[2]*j.div).filter(Number.isSafeInteger),ticks=mode==='right'&&j.at+desired*j.div>score.measure(j.measure).expected?Math.round(desired*j.div):durations.sort((a,b)=>Math.abs(a-desired*j.div)-Math.abs(b-desired*j.div))[0];return {...j,ticks};});
    // Increase leaders before followers; shorten followers before leaders.
    resize.sort((a,b)=>(a.ticks>a.duration?(a.lead?0:1):(a.lead?3:2))-(b.ticks>b.duration?(b.lead?0:1):(b.lead?3:2)));
    const done=new Set();for(const j of resize){if(done.has(j.i))continue;const {mm,e}=find(j);if(mode==='right'&&j.ticks+e.at>(mm.partial?mm.total:mm.expected)){
      const members=e.group.members,whole=members.length>1&&members.every(a=>a.node.hasAttribute(markers)&&resize.some(z=>z.i===Number(a.node.getAttribute(markers))&&z.ticks===j.ticks));
      const span=crossBarResizePlan(editorTimeline(),mm,e,(j.ticks-e.duration)/mm.div,'right',pxBeat(),null,whole);
      if(!span||span.error)throw Error(span?.error||'Esta figura vinculada no se puede dividir entre compases.');
      if(whole)for(const a of members)done.add(Number(a.node.getAttribute(markers)));
      const r=replaceSustain(score,e,span,reparse);score=r.score;continue;
     }const onset=mode==='left'?(sameAttack?Math.round(plan.onset/m.div*mm.div):j.at+j.duration-j.ticks):e.at;relocate(mm,e,onset,j.ticks,{merge:false});score=reparse(serialize(score));}
   }
   score=reparse(serialize(score));if(mode!=='move'||actualShift){normalizeChordGroups(score,{includeAll:createdScore(score),marker:markers,indices:affected});score=reparse(serialize(score));}
   for(const i of affected){
    const m=score.measure(i);
    for(const staff of new Set(m.notes.filter(x=>x.node.hasAttribute(markers)).map(e=>e.staff)))assignVoices(m,staff);
    fixAccidentals(score,i);
   }
   score=reparse(serialize(score));
   nextSelection=new Set();for(const mm of score.measures)for(const e of mm.notes)if(e.node.hasAttribute(markers)){e.node.removeAttribute(markers);nextSelection.add(mm.index+':'+e.index);}
   selected=-1;
  },{});
  if(nextSelection&&serialize(score)!==before){selection=nextSelection;selected=-1;if(!multi&&selection.size===1){[mi,selected]=[...selection][0].split(':').map(Number);selection.clear();}render();}
 }
 function paintResize(group,x,w){const rect=group.querySelector('[data-roll-bar]');rect.setAttribute('x',x);rect.setAttribute('width',w);const handleW=Math.min(18,Math.max(3,w*.25));for(const edge of group.querySelectorAll('[data-resize]')){edge.setAttribute('x',edge.getAttribute('data-resize')==='left'?x:x+w-handleW);edge.setAttribute('width',handleW);}const label=group.querySelector('text');if(label)label.setAttribute('x',x+(w>56?9:4));}
 function marqueeBounds(g,p){
  const r=grid.getBoundingClientRect(),v=rollView?.getBoundingClientRect();if(!v)return null;
  const ax=clamp(g.x,KEY_WIDTH,grid.clientWidth),ay=clamp(g.y,RULER,grid.clientHeight),bx=clamp(p.x,KEY_WIDTH,grid.clientWidth),by=clamp(p.y,RULER,grid.clientHeight);
  return {x:r.left+Math.min(ax,bx)-v.left,y:r.top+Math.min(ay,by)-v.top,w:Math.abs(bx-ax),h:Math.abs(by-ay)};
 }
 function drawMarquee(g,p){const b=marqueeBounds(g,p);if(!b)return;let r=rollView.querySelector('[data-marquee]');if(!r){r=s('rect',{'data-marquee':'true',class:'pse-roll-marquee','pointer-events':'none'});rollView.append(r);}for(const [k,v] of Object.entries({x:b.x,y:b.y,width:b.w,height:b.h}))r.setAttribute(k,v);}
 function finishMarquee(g,p){selectionLoss=null;const b=marqueeBounds(g,p);if(!b)return;selection.clear();retainedSelection=false;multi=true;for(const group of rollView.querySelectorAll('[data-note][data-measure]')){const r=group.querySelector('[data-roll-bar]');if(!r||!canEditNote(score.measure(+group.dataset.measure).notes[+group.dataset.note]))continue;const x=+r.getAttribute('x'),y=+r.getAttribute('y'),w=+r.getAttribute('width'),h=+r.getAttribute('height');if(x+w>=b.x&&x<=b.x+b.w&&y+h>=b.y&&y<=b.y+b.h)selection.add(group.dataset.measure+':'+group.dataset.note);}selected=-1;render(true);}
 function paintPitchLabel(group,note,delta,fifths){
  const label=group?.querySelector('[data-roll-label]');if(!label||!note||note.rest)return;
  // Match the exact spelling used by editRoll/editBatch at the destination.
  const previewKey=delta+':'+fifths;if(label.dataset.previewPitch===previewKey)return;label.dataset.previewPitch=previewKey;
  let value=pitchName(note.pitch);if(delta&&int(note.midi+delta,21,108))value=pitchName(spellMidi(note.midi+delta,fifths));
  if(label.textContent!==value)label.textContent=value;
 }
 function resetPreview(){rollView?.querySelector('[data-draw-preview]')?.remove();rollView?.querySelector('[data-marquee]')?.remove();for(const a of gesture?.batch||[]){a.group.removeAttribute('transform');paintResize(a.group,a.x,a.w);const m=score.measure(Number(a.group.dataset.measure)),n=m.notes[Number(a.group.dataset.note)];paintPitchLabel(a.group,n,0,m.fifths);}if(gesture?.group&&!gesture.marquee&&!gesture.batch){gesture.group.removeAttribute('transform');paintResize(gesture.group,gesture.originalX,gesture.originalW);paintPitchLabel(gesture.group,gesture.note,0,score.measure(gesture.m).fifths);}}
 function localPoint(e){const rect=grid.getBoundingClientRect();return {x:e.clientX-rect.left,y:e.clientY-rect.top};}
 function clearHold(){if(holdTimer){clearTimeout(holdTimer);holdTimer=0;}}
 function positionContext(menu,x,y){
  const d=dlg.getBoundingClientRect(),g=grid.getBoundingClientRect(),vw=document.documentElement.clientWidth,vh=window.innerHeight;
  const left=Math.max(8,d.left+8),right=Math.min(vw-8,d.right-8),top=Math.max(8,d.top+8),bottom=Math.min(vh-8,d.bottom-8);
  menu.style.maxWidth=Math.max(120,right-left)+'px';menu.style.maxHeight=Math.max(80,bottom-top)+'px';
  const r=menu.getBoundingClientRect(),gap=10,preferAbove=y+gap+r.height>Math.min(bottom,g.bottom);
  let desired=preferAbove?y-gap-r.height:y+gap;
  menu.style.left=clamp(x-r.width/2,left,Math.max(left,right-r.width))+'px';
  menu.style.top=clamp(desired,top,Math.max(top,bottom-r.height))+'px';
 }
 function closeContext(restore=false){if(!contextMenu)return;contextMenu.element.remove();const {m,idx}=contextMenu;contextMenu=null;if(restore)grid.querySelector('[data-measure="'+m+'"][data-note="'+idx+'"]')?.focus({preventScroll:true});}
 function openContext(m,idx,clientX,clientY){if(multi)return;closeContext();const event=score.measure(m).notes[idx];if(!event)return;mi=m;selected=idx;addMode=false;setAddMode();render();const menu=n('div','','pse-roll-context',{role:'group','aria-label':'Opciones de nota'}),locked=event.lock||event.group.members.some(a=>a.lock),del=button(event.rest?'Eliminar silencio':'Eliminar nota',()=>{closeContext();mi=m;selected=idx;deleteSelected();},'pse-context-delete'),cancel=button('Cancelar',()=>closeContext(true));del.disabled=false;menu.append(button('Cortar',()=>{closeContext();cutNotes()}),del,cancel);if(locked)menu.append(n('small','Se comprobarán los vínculos musicales antes de eliminar.'));dlg.append(menu);contextMenu={element:menu,m,idx};positionContext(menu,clientX,clientY);cancel.focus({preventScroll:true});}
 function beginPinch(){stopRollAuto();clearHold();lastTap=null;resetPreview();gesture=null;const [p,q]=[...points.values()],cx=(p.x+q.x)/2,cy=(p.y+q.y)/2;pinch={...rollPinchStart(p,q,zoom,pitchZoom),anchor:{beat:(grid.scrollLeft+cx-KEY_WIDTH)/pxBeat(),pitch:(grid.scrollTop+cy-RULER)/rowHeight()}};}
 grid.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button===0&&!e.target.closest?.('.pse-pedal-lane,.pse-add-tail-head,.pse-add-tail-body,.pse-roll-ruler'))grid.focus({preventScroll:true});},true);
 grid.addEventListener('contextmenu',e=>{e.preventDefault();const group=e.target.closest?.('[data-note][data-measure]');if(!group||e.pointerType==='touch'||points.size||tupletPicking)return;lastTap=null;closeContext();mi=Number(group.getAttribute('data-measure'));selected=Number(group.getAttribute('data-note'));const note=score.measure(mi).notes[selected];if(!note){render();return;}deleteSelected();});
 grid.addEventListener('pointerdown',e=>{if(e.target.closest?.('.pse-pedal-lane'))return;clearPedalSelection();if(e.target.closest?.('.pse-add-tail-head,.pse-add-tail-body'))return;if(e.pointerType==='mouse'&&e.button!==0)return;if(!points.size&&transportBeat!==null&&!(multi&&selection.size&&!e.target.closest?.('[data-note]')))pauseTransport({clear:true,announce:false});const p=localPoint(e);points.set(e.pointerId,p);try{grid.setPointerCapture(e.pointerId)}catch{}if(points.size>=2){if(!pinch)beginPinch();e.preventDefault();return;}e.preventDefault();const hit=e.pointerType==='touch'?document.elementFromPoint(e.clientX,e.clientY)||e.target:e.target,group=hit.closest?.('[data-note][data-measure]'),jump=hit.closest?.('[data-measure-jump]'),base={id:e.pointerId,x:p.x,y:p.y,start:performance.now(),kind:e.pointerType,moved:false,copyDrag:e.altKey,lastPitch:0};
 if(group){
  const m=+group.dataset.measure,i=+group.dataset.note;
  listen(score.measure(m).notes[i],m);
  const pressedNote=score.measure(m).notes[i];if(e.pointerType==='mouse'&&!e.shiftKey&&!hit.closest?.('[data-resize]')&&!pressedNote?.lock&&(!multi||retainedSelection||selection.has(m+':'+i)))grid.classList.add('pse-note-grabbing');
  if(e.shiftKey&&(!multi||retainedSelection)){multi=true;retainedSelection=false;if(selected>=0)selection.add(mi+':'+selected);selected=-1;selectionButton.setAttribute('aria-pressed','true');grid.classList.add('pse-roll-select-active');}
 }
 if(jump){lastTap=null;gesture={...base,tempoJump:jump.hasAttribute('data-tempo-mark'),jump:Number(jump.getAttribute('data-measure-jump')),jumpTick:Number(jump.getAttribute('data-tempo-mark')||jump.getAttribute('data-clef-mark')||0)};return;}
 if(!group&&!multi&&selected>=0&&!addMode&&!tupletPicking&&p.x>=KEY_WIDTH&&p.y>=RULER&&hit.closest?.('.pse-roll-timeline')){
 gesture={...base,marquee:true,empty:true,clearRetained:true};return;}
 if(multi&&p.x>=KEY_WIDTH&&p.y>=RULER&&hit.closest?.('.pse-roll-timeline')){
 const m=group?Number(group.dataset.measure):null,idx=group?Number(group.dataset.note):null;
 if(retainedSelection&&!group){gesture={...base,marquee:true,empty:true,clearRetained:true};return;}
 if(retainedSelection&&group&&!selection.has(m+':'+idx)){base.lostSelection=lostSelectionBefore();multi=false;retainedSelection=false;selection.clear();selected=-1;}
 if(multi&&group&&selection.has(m+':'+idx)){
  const batch=[...rollView.querySelectorAll('[data-note][data-measure]')].filter(a=>selection.has(a.dataset.measure+':'+a.dataset.note)).map(group=>{const r=group.querySelector('[data-roll-bar]');return {group,x:+r.getAttribute('x'),w:+r.getAttribute('width')};});
  const mode=hit.getAttribute('data-resize')||'move';gesture={...base,batch,group,m,idx,mode,note:score.measure(m).notes[idx]};return;
 }
 if(multi){gesture={...base,marquee:true,group:group||null,m,idx};return;}}if(group){const rect=group.querySelector('[data-roll-bar]'),m=Number(group.getAttribute('data-measure')),idx=Number(group.getAttribute('data-note')),note=score.measure(m).notes[idx];gesture={...base,group,m,idx,mode:hit.getAttribute('data-resize')||'move',note,originalW:Number(rect.getAttribute('width')),originalX:Number(rect.getAttribute('x'))};if(e.pointerType!=='mouse'&&gesture.mode==='move'&&!tupletPicking){const g=gesture;holdTimer=setTimeout(()=>{holdTimer=0;if(gesture!==g||g.moved||points.size!==1)return;resetPreview();gesture=null;lastTap=null;const b=grid.getBoundingClientRect();openContext(g.m,g.idx,b.left+g.x,b.top+g.y);},ROLL_HOLD_MS);}}else{const empty=!!hit.closest?.('.pse-roll-timeline')&&p.x>=KEY_WIDTH&&p.y>=RULER,cell=empty&&e.pointerType==='mouse'&&addMode&&!tupletRatio&&!tupletPicking?cellAtPoint(p):null;gesture={...base,pan:!cell,draw:!!cell,cell,empty,left:grid.scrollLeft,top:grid.scrollTop};}});
 let rollAutoFrame=0;
 function stopRollAuto(){if(rollAutoFrame)cancelAnimationFrame(rollAutoFrame);rollAutoFrame=0;}
 function scrollRollDrag(){rollAutoFrame=0;const g=gesture,p=g&&points.get(g.id);if(!g||!p||pinch||!g.moved||!(g.group||g.draw)||g.pan||g.marquee)return;const d=p.x>grid.clientWidth-38?Math.ceil(Math.min(1,(p.x-grid.clientWidth+38)/38)*14):p.x<KEY_WIDTH+24?-Math.ceil(Math.min(1,(KEY_WIDTH+24-p.x)/24)*14):0;if(!d)return;const before=grid.scrollLeft;grid.scrollLeft+=d;g.x-=grid.scrollLeft-before;if(grid.scrollLeft!==before){moveRollGesture({pointerId:g.id,preventDefault(){},clientX:grid.getBoundingClientRect().left+p.x,clientY:grid.getBoundingClientRect().top+p.y},true);if(!rollAutoFrame)rollAutoFrame=requestAnimationFrame(scrollRollDrag);}}
 function moveRollGesture(e,auto=false){if(!points.has(e.pointerId))return;const p=localPoint(e);points.set(e.pointerId,p);if(pinch&&points.size>=2){e.preventDefault();const [a,b]=[...points.values()];pinch.last=rollPinchPlan(pinch,a,b);if(zoomFrame)cancelAnimationFrame(zoomFrame);zoomFrame=requestAnimationFrame(()=>{zoomFrame=0;if(!pinch)return;resizeRoll(pinch.last,pinch.last.cx,pinch.last.cy,pinch.anchor);});return;}if(!gesture||gesture.id!==e.pointerId)return;if(gesture.moved&&gesture.marquee&&!gesture.pan){const old=grid.scrollLeft;grid.scrollLeft+=p.x>grid.clientWidth-24?10:p.x<KEY_WIDTH+12?-10:0;gesture.x-=grid.scrollLeft-old;}const dx=p.x-gesture.x,dy=p.y-gesture.y;if(rollDistance(p,gesture)>ROLL_MOVE_PX){gesture.moved=true;clearHold();lastTap=null;}if(!auto&&gesture.moved&&(gesture.group||gesture.draw)&&!gesture.pan&&!gesture.marquee&&!rollAutoFrame)rollAutoFrame=requestAnimationFrame(scrollRollDrag);if(gesture.moved&&gesture.mode==='move'&&gesture.note&&!gesture.note.ties.length){
  const delta=-Math.round(dy/rowHeight());
  if(delta!==gesture.lastPitch){gesture.lastPitch=delta;listen(gesture.note,gesture.m,delta);}
 }
 if(gesture.draw){if(gesture.moved)showDraftDraw(gesture,p);e.preventDefault();return;}if(gesture.marquee){if(gesture.moved)drawMarquee(gesture,p);e.preventDefault();return;}if(gesture.batch){if(gesture.moved){const {batch,mode}=gesture,m=score.measure(gesture.m),q=gridQuantum(m.div,pxBeat(),m.denom)/m.div,shift=Math.round(dx/pxBeat()/q)*q*pxBeat(),pitch=Math.round(dy/rowHeight())*rowHeight(),tl=editorTimeline();for(const a of batch){if(mode==='move'){
    a.group.setAttribute('transform','translate('+shift+' '+pitch+')');
    const source=score.measure(Number(a.group.dataset.measure)),note=source.notes[Number(a.group.dataset.note)],at=tl.measures[source.index].start+(note?.at||0)/source.div+shift/pxBeat(),target=tl.measures.find(z=>at>=z.start-EPS&&at<z.end-EPS)?.m||source;
    if(!note?.ties?.length)paintPitchLabel(a.group,note,-Math.round(dy/rowHeight()),target.fifths);
   }else{const plan=rollEditPlan(editorTimeline(),m,gesture.note,shift/pxBeat(),mode,pxBeat()),sameAttack=batch.every(z=>Math.abs(z.x-batch[0].x)<.1);if(plan&&sameAttack){const w=Math.max(3,plan.duration/m.div*pxBeat()-1.2);paintResize(a.group,mode==='left'?a.x+(plan.onset-gesture.note.at)/m.div*pxBeat():a.x,w);}else paintResize(a.group,mode==='left'?a.x+shift:a.x,Math.max(3,a.w+(mode==='left'?-shift:shift)));}}}e.preventDefault();return;}if(tupletPicking&&gesture.group)return;if(gesture.pan){if(gesture.moved){grid.scrollLeft=gesture.left-dx;grid.scrollTop=gesture.top-dy;}e.preventDefault();}else if(gesture.group){
 const {group,note,mode}=gesture,m=score.measure(gesture.m),tl=editorTimeline(),sustain=crossBarResizePlan(tl,m,note,Math.abs(dx)>3?dx/pxBeat():0,mode,pxBeat(),editorChains().chains.get(note)),p=rollEditPlan(tl,m,note,Math.abs(dx)>3?dx/pxBeat():0,mode,pxBeat());
 if(sustain){if(mode==='move'&&!sustain.error){group.setAttribute('transform','translate('+(sustain.begin*pxBeat()-gesture.originalX)+' '+(!note.ties.length?Math.round(dy/rowHeight())*rowHeight():0)+')');if(!note.ties.length)paintPitchLabel(group,note,-Math.round(dy/rowHeight()),score.measure(sustain.target).fifths);}else paintResize(group,gesture.originalX,sustain.error?gesture.originalW:Math.max(3,sustain.duration*pxBeat()-1.2));e.preventDefault();return;}
 if(note.lock&&mode==='right'){paintResize(group,gesture.originalX,gesture.originalW);e.preventDefault();return;}

 if(p){
  const dest=score.measure(p.target),x=(tl.measures[p.target].start+p.onset/dest.div)*pxBeat(),shift=x-gesture.originalX;
  if(mode!=='move'&&!note.lock){paintResize(group,x,Math.max(3,p.duration/m.div*pxBeat()-1.2));}
  else {group.setAttribute('transform','translate('+shift+' '+(!note.rest&&!note.ties.length?Math.round(dy/rowHeight())*rowHeight():0)+')');
   if(mode==='move'&&!note.ties.length)paintPitchLabel(group,note,-Math.round(dy/rowHeight()),dest.fifths);
  }
 }
 e.preventDefault();}}
 grid.addEventListener('pointermove',moveRollGesture);
 function endGesture(e,cancel=false){stopRollAuto();if(!points.has(e.pointerId))return;points.delete(e.pointerId);clearHold();if(pinch){if(zoomFrame){cancelAnimationFrame(zoomFrame);zoomFrame=0;if(!cancel&&pinch.last)resizeRoll(pinch.last,pinch.last.cx,pinch.last.cy,pinch.anchor);}pinch=null;gesture=null;lastTap=null;return;}if(!gesture||gesture.id!==e.pointerId)return;const g=gesture,p=localPoint(e),dx=p.x-g.x,dy=p.y-g.y,tap=rollIsTap(g,p,performance.now());resetPreview();gesture=null;if(cancel){lastTap=null;return;}if(g.copyDrag&&g.group&&g.moved&&g.mode==='move'&&!tap){
  try{
   const m=score.measure(g.m),q=gridQuantum(m.div,pxBeat(),m.denom)/m.div;
   const {rows,start}=copiedEvents(g.batch?selectedEvents():[{m,e:g.note}]);
   const shift=-Math.round(dy/rowHeight());
   pasteAt(rows.map(x=>({...x,midi:x.midi+shift,spelling:shift?undefined:x.spelling})),start+Math.round(dx/pxBeat()/q)*q);
  }catch(err){setStatus(err.message,true);}
  return;
 }
 if(g.clearRetained){if(!tap){finishMarquee(g,p);return;}if(tap){const before=lostSelectionBefore();selection.clear();selected=-1;multi=false;retainedSelection=false;const cell=cellAtPoint(p);if(cell){mi=cell.measure;selectPoint(cell);}noteSelectionLoss(before);render();}return;}
 if(g.tempoJump&&tap){openTempo(g.jump,g.jumpTick);return;}if(g.draw&&!tap&&g.moved){lastTap=null;const draft=draftDraw(g,p);if(draft?.error)setStatus(draft.error,true);else if(draft)placeFromGrid(p,null,draft);else setStatus('No cabe una figura en este punto. Amplía la rejilla o selecciona otra posición.',true);return;}if(multi){if(g.batch&&!tap){editBatch(g,dx,dy);return;}if(g.marquee&&!tap){finishMarquee(g,p);return;}if(g.marquee&&tap&&!g.group){const before=lostSelectionBefore(),hadSelection=selection.size>0;selection.clear();selected=-1;if(hadSelection){lastTap=null;noteSelectionLoss(before);render(true);return;}const cell=cellAtPoint(p);if(cell){mi=cell.measure;selectPoint(cell);}render();return;}if(tap&&g.group){mi=g.m;selected=-1;if(retainedSelection)render(true);else toggleNote(g.m,g.idx);return;}if(tap&&g.jump!==undefined){const m=score.measure(g.jump);mi=g.jump;selection=new Set(m.notes.filter(a=>!a.rest&&canEditNote(a)).map(a=>mi+':'+a.index));render();return;}if(g.group||g.jump!==undefined){render();return;}}if(g.jump!==undefined&&tap){editAnchor={measure:g.jump,tick:g.jumpTick||0};selectPoint(editAnchor);goto(g.jump,false);return;}
 if(tap&&!tupletPicking&&(g.empty||g.group)){
  const cell=cellAtPoint(p),next={...p,kind:g.kind,time:performance.now(),cell:cell&&cell.measure+':'+cell.tick+':'+cell.midi};
  const twice=cell&&rollTapPair(lastTap,next)&&lastTap.cell===next.cell;
  if(cell)selectPoint(cell);
  if(cell&&(twice||addMode)&&!(g.kind==='mouse'&&g.group&&addMode)){lastTap=null;placeFromGrid(p,g.group?g.note:null);return;}
  lastTap=next;if(g.empty){const prior=score.measure(mi).notes[selected];if(prior&&!addMode&&editableHands.has(prior.staff))addStaff=prior.staff; if(cell)mi=cell.measure;selected=-1;handSelect.querySelector('select').value=String(addStaff);render();return;}
  if(g.group){mi=g.m;selected=g.idx;noteSelectionLoss(g.lostSelection);render(true);return;}
 }
 lastTap=null;if(!g.group)return;if(tupletPicking){if(tap)pickTuplet(g.m,g.idx);return;}const pitch=Math.abs(dy)>5&&!g.note.rest&&!g.note.ties.length&&g.mode==='move'?-Math.round(dy/rowHeight()):0;const delta=Math.abs(dx)>3&&(!g.note.lock||['move','right'].includes(g.mode)&&editorChains().chains.has(g.note))?dx/pxBeat():0;editRoll(g.m,g.idx,pitch,delta,g.mode);}
 // Native Safari pinch and wheel zoom share the same cursor anchor.
 const rollZoomPoint=e=>Number.isFinite(e.clientX)&&Number.isFinite(e.clientY)?localPoint(e):{x:grid.clientWidth/2,y:grid.clientHeight/2};
 const rollZoomAnchor=p=>({beat:(grid.scrollLeft+p.x-KEY_WIDTH)/pxBeat(),pitch:(grid.scrollTop+p.y-RULER)/rowHeight()});
 function zoomRollFrom(ratio,axis,p,origin=null){const a=origin||{x:zoom,y:pitchZoom,anchor:rollZoomAnchor(p)};resizeRoll({x:axis==='pitch'?a.x:a.x*ratio,y:axis==='time'?a.y:a.y*ratio},p.x,p.y,a.anchor);}
 const nativeRollPinch=editorNativePinch(grid,e=>{if(points.size||gesture||busy)return null;const p=rollZoomPoint(e);return {x:zoom,y:pitchZoom,point:p,axis:e.shiftKey?'pitch':zoomAxis.querySelector('select').value,anchor:rollZoomAnchor(p)};},(pinch,e)=>{if(!points.size&&!busy)zoomRollFrom(e.scale,pinch.axis,pinch.point,pinch);});
 grid.addEventListener('wheel',e=>{
  const explicit=e.ctrlKey||e.metaKey||e.shiftKey;
  // An ordinary wheel swipe starts a new pan even if Safari omitted the
  // previous gestureend. Never leave scrolling locked after a pinch.
  if(!explicit){nativeRollPinch.cancel();if(!gesture&&!points.size&&!busy)editorWheelPan(grid,e);return;}
  e.preventDefault();if(nativeRollPinch.active||gesture||points.size||busy)return;
  const delta=(e.deltaY||e.deltaX)*(e.deltaMode===1?16:e.deltaMode===2?100:1);if(!delta)return;zoomRollFrom(Math.exp(-clamp(delta,-200,200)*.008),e.shiftKey?'pitch':zoomAxis.querySelector('select').value,rollZoomPoint(e));
 },{passive:false});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])grid.addEventListener(type,()=>grid.classList.remove('pse-note-grabbing'),true);
 grid.addEventListener('pointerup',e=>endGesture(e));grid.addEventListener('pointercancel',e=>endGesture(e,true));grid.addEventListener('lostpointercapture',e=>endGesture(e,true));
 dlg.addEventListener('pointerdown',e=>{if(contextMenu&&!contextMenu.element.contains(e.target))closeContext();},true);
 const structure=n('details','','pse-piano-details');structure.open=false;structure.append(n('summary','Compás, tonalidad, claves y tempo'),settings);
 const prior=document.activeElement;headerText.append(n('h2',workspace?initialTitle||'Partitura':partDraft?partLabel:titleInput.value.trim()||'Partitura'),n('div','Partitura · '+(workspace?.name||partLabel||(mono?'Melodía':'Piano')),'pse-eyebrow'));head.append(editorIcon(button('Cerrar',requestClose,'pse-close'),'back','Cerrar editor',{iconOnly:true}),headerText,modeSwitch);titleInput.addEventListener('input',()=>{headerText.querySelector('h2').textContent=titleInput.value.trim()||'Partitura';});const editorMain=n('section','','pse-roll-main'),side=n('details','','pse-roll-inspector');const wideInspector=matchMedia('(min-width:1000px) and (min-height:600px)');side.open=false;const adaptInspector=()=>{};wideInspector.addEventListener?.('change',adaptInspector);side.append(n('summary','Inspector'),n('div','','pse-roll-inspector-body'));const sideBody=side.lastElementChild;const overviewHead=n('div','','pse-overview-head'),overviewTitle=n('strong','Pistas'),overview=n('div','','pse-track-timeline',{role:'region','aria-label':'Pistas continuas'}),overviewBoard=n('div','','pse-track-board'),split=n('div','','pse-track-split',{role:'separator',tabindex:'0','aria-label':'Ajustar altura de pistas','aria-orientation':'horizontal'}),grip=n('span','','pse-track-grip'),quick=n('div','','pse-quick-nav'),quickRange=n('input','','',{type:'range',min:0,max:1000,step:1,value:0,'aria-label':'Desplazamiento rápido por compases'}),quickLabel=n('output','C. '+score.measure(mi).number),lowerHead=n('div','','pse-lower-head'),activeLabel=n('strong',workspace?.name||partLabel||(mono?'Melodía':'Piano'));
  const rangeToggle=editorIcon(button('Rango',toggleMeasureRange,'pse-track-measures'),'range','Seleccionar varios compases',{caption:'Rango'}),measureTools=n('div','','pse-direct-measure-tools',{role:'toolbar','aria-label':'Acciones directas de compás'}),measureLabel=n('strong','','pse-direct-measure-label',{'aria-live':'polite'});
  const directButton=(label,icon,kind)=>editorIcon(button(label,()=>{if(measureRange)openMeasureOps([...measureRange],kind)},'pse-measure-direct-'+kind),icon,label,{iconOnly:true});
  const directCopy=directButton('Copiar compases','copy','copy'),directPaste=directButton('Pegar compases','paste','paste'),directRepeat=directButton('Repetir compases','repeat','repeat'),directClear=directButton('Vaciar notas de los compases','broom','clear'),directDelete=directButton('Eliminar compases','trash','delete'),directCancel=editorIcon(button('Deseleccionar compases',clearMeasureSelection,'pse-measure-direct-cancel'),'close','Deseleccionar compases',{iconOnly:true});
  const directSignature=editorIcon(button('Tonalidad o compás',()=>openSignatureChanges(signatureTarget()),'pse-measure-direct-signature'),'properties','Cambiar tonalidad o compás',{iconOnly:true});
  measureTools.hidden=true;measureTools.append(measureLabel,directSignature,directCopy,directPaste,directRepeat,directClear,directDelete,directCancel);if(!reviewMode)overviewHead.append(rangeToggle,measureTools);
  if(!reviewMode)advancedActions.append(button('Cambiar tonalidad o compás…',()=>{advanced.open=false;openSignatureChanges(signatureTarget());},'pse-signature-menu'));
  if(!reviewMode&&root.PracticaNavigationEdit)advancedActions.append(button('Marcas de navegación…',()=>{advanced.open=false;openNavigationMarks(mi);},'pse-navmarks-open'));
  if(workspace){advancedActions.append(button('Arcade',()=>workspace.arcade(),'pse-track-arcade'));}
  const allTracksButton=workspace?.setTracks?button('Todas',()=>{pauseTransport({announce:false});workspace.setTracks(!workspace.allTracksVisible());render();refreshTransport();},'pse-tracks-all'):null;if(allTracksButton){advancedActions.append(allTracksButton);}
  overview.setAttribute('aria-label','Pistas y compases · pellizca para ampliar o reducir');overview.append(overviewBoard);split.append(grip);quick.append(quickLabel,quickRange);lowerHead.append(activeLabel);durationSetting.after(addTools);
 // Staff identity is independent from visibility, selection and audition.
 const mixState=workspace?.trackMix||root.PracticaSongMix?.read(xml,true)||new Map();
 mixState.master??=100;
 const partKey=workspace?.id||'local';
 const mixKey=(id,staff)=>JSON.stringify([id,staff||1]);
 function mixRow(id,staff){
  const key=mixKey(id,staff);
  if(!mixState.has(key))mixState.set(key,{mute:false,volume:100,solo:false});
  return mixState.get(key);
 }
 function rowsNow(){return workspace?workspace.rows(localRows().flatMap(r=>r.notes)):localRows();}
 function rowMix(row){return mixRow(workspace?row.id:partKey,row.staff);}
 function audible(state){return !state.mute&&(state.solo||!rowsNow().some(r=>rowMix(r).solo&&!rowMix(r).mute));}
 function previewMix(row,value){
  if(row)rowMix(row).preview=value;
  else if(draftMaster)draftMaster.gain.setTargetAtTime(value/100,draftAudio.currentTime,.015);
 }
 function refreshMix(update,continuous=false){
  const resume=!continuous&&(transportPlaying||transportPending);
  if(resume)pauseTransport({announce:false});
  update();
  if(draftMaster)draftMaster.gain.setTargetAtTime(mixState.master/100,draftAudio.currentTime,.015);
  if(workspace?.saveMix)workspace.saveMix();
  else if(root.PracticaSongMix){pushHistory(history,snapshot());future=[];score=reparse(root.PracticaSongMix.write(serialize(score),mixState,true));dirty=true;lastCheckpoint=null;}
  overviewDrawKey=null;buildOverview();checkpointDraft();if(resume)playTransport();
 }
 function trackPanel(row){
  const state=rowMix(row),id=row.id,part=workspace?.partNames().find(p=>p.id===id);
  const title=part?.name||localInstrumentName();
  const panel=editorPanel(row.name),body=panel.body;
  const nameInput=n('input','','',{type:'text',maxlength:80,'aria-label':'Nombre de la pista'});nameInput.value=title;
  const label=n('label','Nombre de la pista');label.append(nameInput);body.append(label);
  const volume=n('input','','',{type:'range',min:0,max:200,'aria-label':'Volumen'}),level=n('label','Volumen · '+state.volume+' %');
  volume.value=state.volume;volume.oninput=()=>{level.textContent='Volumen · '+volume.value+' %';};body.append(level,volume);
  const check=(text,value)=>{const l=n('label'),c=n('input','','',{type:'checkbox'});c.checked=value;l.append(c,text);body.append(l);return c;};
  const silent=check('Silenciar',state.mute),solo=check('Escuchar en solitario',state.solo);silent.onchange=()=>{if(silent.checked)solo.checked=false;};solo.onchange=()=>{if(solo.checked)silent.checked=false;};
  const color=n('input','','',{type:'color','aria-label':'Color de pista'});color.value=state.color||'#528ceb';
  const swatch=n('label','Color de pista · sesión ');swatch.append(color);body.append(swatch);
  const lock=workspace&&id!==partKey?check('Bloquear como referencia · sesión',!!state.lock):null;
  const visible=workspace&&id!==partKey?check('Mostrar como referencia',workspace.isTrackVisible(id)):null;
  panel.action('Aplicar',async()=>{
   refreshMix(()=>{state.mute=silent.checked;state.color=color.value;if(lock)state.lock=lock.checked;state.volume=+volume.value;state.solo=solo.checked;if(state.solo)state.mute=false;});
   if(visible&&visible.checked!==workspace.isTrackVisible(id)){workspace.toggleTrack(id);render();}
   const label=nameInput.value.trim();if(!label||label===title)return;
   if(workspace)await workspace.rename(id,label);
   else mutate(()=>{const info=one(one(score.doc.documentElement,'part-list'),'score-part');one(info,'part-name').textContent=label;});
  });
  if(!workspace||id===partKey)panel.action('Seleccionar pista completa',()=>{if(row.staff)selectEditHand(row.staff);selectWholeTrack();});
  if(workspace?.moveTrack){
   const ids=workspace.partNames().map(r=>r.id),pos=ids.indexOf(id);
   if(pos>0)panel.action('↑ Subir instrumento',()=>workspace.moveTrack(id,-1));
   if(pos>=0&&pos<ids.length-1)panel.action('↓ Bajar instrumento',()=>workspace.moveTrack(id,1));
  }
  if(!row.percussion&&(workspace||standaloneEditInstrument))panel.action('Cambiar instrumento',()=>workspace?workspace.editInstrument(id):standaloneEditInstrument.click());
  if(workspace||standaloneDuplicateTrack)panel.action('Duplicar pista',()=>workspace?workspace.duplicateTrack(id):standaloneDuplicateTrack.click());
  if(workspace){panel.action('Eliminar pista',()=>workspace.removeTrack(id));body.lastElementChild.classList.add('pse-danger');}
  if(row.percussion)body.prepend(n('p','Percusión · Solo reproducción. Los golpes se conservan al guardar.','pse-copy'));else body.prepend(n('strong','Pista'));label.after(swatch);level.before(n('strong','Mezcla'));
  panel.show();
 }
 function editorPanel(title){
  const panel=n('dialog','','pse-local-panel',{'aria-label':title}),body=n('div');
  panel.append(n('h3',title),body);
  const action=(text,fn)=>body.append(button(text,async()=>{panel.close();try{await fn();}catch(e){setStatus(e.message,true);}}));
  const show=()=>{panel.append(button('Cerrar',()=>panel.close()));dlg.append(panel);panel.onclose=()=>panel.remove();panel.showModal();};
  return {body,action,show};
 }
 function appendTail(count){
  if(busy||reviewMode||(!workspace&&fixedMeasureCount)||!int(count,1,512-score.measures.length))return;
  clearMeasureSelection();multi=retainedSelection=false;selection.clear();selectionButton.setAttribute('aria-pressed','false');grid.classList.remove('pse-roll-select-active');
  if(workspace)return workspace.addMeasure(count);
  const old=score.measures.length;mutate(()=>({measure:appendMeasure(score,count),index:-1}));
  if(score.measures.length>old)seekRoll(old);
 }
 function addMeasuresMenu(){
  const max=512-score.measures.length;if(max<1||busy)return;
  const panel=editorPanel('Añadir compases al final'),label=n('label','Número de compases'),input=n('input','','',{type:'number',min:1,max,step:1,value:1,'aria-label':'Número de compases que añadir'});
  label.append(input);panel.body.append(label);panel.action('Añadir',()=>{const count=Number(input.value);if(!int(count,1,max))throw Error('Indica entre 1 y '+max+' compases.');return appendTail(count);});panel.show();
 }
 function decorateTrack(side,row,pick){
  const state=rowMix(row),on=audible(state);
  const dot=button('',()=>refreshMix(()=>{
   if(!on){state.mute=false;if(!audible(state))for(const x of mixState.values())x.solo=false;}
   else {state.mute=true;state.solo=false;}
  }),'pse-hear');
  dot.title=(on?'Silenciar ':'Activar ')+row.name;dot.setAttribute('aria-label',dot.title);dot.setAttribute('aria-pressed',String(on));
  const more=button('⋯',()=>trackPanel(row),'pse-row-more');more.setAttribute('aria-label','Ajustes de '+row.name);more.title='Ajustes de pista';
  if(state.color)side.style.boxShadow='inset 4px 0 '+state.color;
  if(state.lock){pick.disabled=true;pick.title='Desbloquea la referencia desde ⋯';pick.prepend('🔒 ');}
  side.replaceChildren(dot,pick,more);side.dataset.playing=String(on);
 }
 function sendNotes(copy){
  const events=selectedEvents().filter(({e})=>!e.rest);
  if(!events.length)return setStatus('Selecciona notas para transferir.',true);
  const choices=rowsNow().filter(r=>!r.guide&&!rowMix(r).lock&&(workspace&&r.id!==partKey||events.every(({e})=>e.staff!==(r.staff||1))));
  if(!choices.length)return setStatus('Añade otra pista o selecciona una sola mano.',true);
  const panel=editorPanel(copy?'Copiar a pista':'Mover a pista');
  const sound=n('input','','',{type:'checkbox'});sound.checked=true;const label=n('label');label.append(sound,'Conservar altura de concierto');panel.body.append(label);
  for(const row of choices)panel.action(row.name,async()=>{
   const same=!workspace||row.id===partKey,staff=row.staff||1;
   copiedEvents(events); // Reject linked or protected notation before any change.
   const source=serialize(score),data=events.map(({m,e})=>({m:m.index,at:e.at/m.div,d:e.duration/m.div,p:e.midi,dynamics:e.node.getAttribute('dynamics'),voice:e.voice,idx:e.index}));
   const build=target=>{
    let src=reparse(source),mode=same?{mono,polyStaff,tempoChoices}:editorMode(target);
    if(!copy){
     const affected=deleteNoteBatch(src,data.map(x=>({m:src.measure(x.m),e:src.measure(x.m).notes[x.idx]})));
     src=reparse(serialize(src));for(const i of affected)fixAccidentals(src,i);
    }
    let dest=same?src:normalizeEditingDivisions(parse(target,mode),1680);
    const delta=sound.checked?monoTranspose(score)-monoTranspose(dest):0;
    // Edits in different measures are independent. Refresh streams once per
    // pass; subsequent chord members in a measure need its updated cursor.
    const counts=new Map(),passes=[];
    for(const x of data){const pass=counts.get(x.m)||0;(passes[pass]??=[]).push(x);counts.set(x.m,pass+1);}
    for(const pass of passes){
     for(const x of pass){
     const m=dest.measure(x.m),onset=x.at*m.div,duration=x.d*m.div,midi=x.p+delta;
     if(!Number.isInteger(onset)||!Number.isInteger(duration)||midi<0||midi>127)throw Error('El destino no admite estas alturas o duraciones.');
     const voice=m.mono&&!m.polyStaff?m.monoVoice:(m.notes.find(a=>a.staff===staff&&a.rest&&a.at<=onset&&a.at+a.duration>onset)?.voice||x.voice);
     addNote(m,{midi,staff,voice,onset,duration,dynamics:x.dynamics});
     }
     dest=parse(serialize(dest),mode);
    }
    for(const i of new Set(data.map(x=>x.m)))fixAccidentals(dest,i);
    return {staff,destination:serialize(dest),source:copy?null:serialize(src)};
   };
   if(same){const result=build(source);mutate(()=>{score=reparse(result.destination);selected=-1;addStaff=staff;editableHands=new Set([staff]);});}
   else await workspace.transfer(row.id,build);
  });
  panel.show();
 }

  editorMain.append(overview,split,lowerHead,grid,staffTools,staffHost,summary);body.append(status,reviewBar,editorMain,side);
  let overviewRows=[],syncing=false,splitStart=null,splitHeight=null,quickTarget=null,rangeMode=false,rangeMultiple=false,measureRange=null,measureAnchor=null;
 // The ruler edits whole columns. A lane has its own, beat-based selection.
 const trackClip=workspace?.trackClipboard||{};
 let laneRange=null,laneDrag=null;
 function scissors(fn,cls){
  const b=editorIcon(button('Cortar',fn,cls),'copy','Cortar',{iconOnly:true});
  b.querySelector('svg')?.replaceChildren(s('path',{d:'M9 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0M9 17a3 3 0 1 1-6 0 3 3 0 0 1 6 0M8 10l12 10M8 15L20 4',fill:'none',stroke:'currentColor','stroke-width':2,'stroke-linecap':'round'}));
  return b;
 }
 function cutNotes(){
  try{
   const copy=copiedEvents(selectedEvents()).rows,old=score;
   deleteSelected();
   if(old===score)return;
   clipboard=copy;trackClip.notes=copy;trackClip.data=null;
   setStatus('Notas cortadas. Elige dónde pegarlas.');render();
  }catch(e){setStatus(e.message,true)}
 }
 function laneSource(row){
  if(row.percussion||rowMix(row).lock)throw Error('Esta pista está protegida.');
  const local=!workspace||partKey===row.id;
  const source=local?serialize(score):workspace.projectTrack(row.id);
  const mode=local?{mono,polyStaff,tempoChoices}:editorMode(source);
  return {local,mode,doc:normalizeEditingDivisions(parse(source,mode),1680)};
 }
 function laneNotes(doc,row,a,b){
  const events=[];
  for(const z of makeTimeline(doc).measures){
   if(z.end<=a+EPS||z.start>=b-EPS)continue;
   for(const e of z.m.notes){
    if(e.rest||e.staff!==(row.staff||1))continue;
    const start=z.start+e.at/z.m.div,end=start+e.duration/z.m.div;
    if(start>=b-EPS||end<=a+EPS)continue;
    if(start<a-EPS||end>b+EPS)throw Error('Hay una nota que cruza el límite. Amplía el fragmento para incluirla entera.');
    if(e.lock||e.ties.length||e.graceNodes?.length||e.node.querySelector('slur,tuplet,glissando,time-modification'))throw Error('Hay figuras vinculadas. Utiliza la selección de compases de la regla para conservarlas.');
    events.push({m:z.m,e,start});
   }
  }
  return events;
 }
 async function commitLane(row,model,at){
  const destination=serialize(model.doc),staff=row.staff||1;
  parse(destination,model.mode);
  const idx=makeTimeline(model.doc).measures.find(z=>z.end>at+EPS)?.m.index||0;
  if(model.local){
   if(mono&&model.mode.polyStaff)polyStaff=true;
   mutate(()=>{score=reparse(destination);selected=-1;selection.clear();multi=retainedSelection=false;addStaff=staff;editableHands=new Set([staff]);return {measure:idx,index:-1}});
  }else await workspace.transfer(row.id,()=>({destination,staff,at:idx}));
 }
 async function copyLane(cut=false){
  if(!laneRange)return;
  try{
   const {row,a,b}=laneRange,model=laneSource(row);
   const events=laneNotes(model.doc,row,a,b);
   if(!events.length)throw Error('No hay notas en el fragmento.');
   const data={length:b-a,shift:monoTranspose(model.doc),notes:events.map(({m,e,start})=>({
    offset:start-a,duration:e.duration/m.div,midi:e.midi,voice:e.voice,pitch:e.pitch,dynamics:e.node.getAttribute('dynamics'),
    marks:kids(e.node).filter(x=>['notations','lyric','play','listen'].includes(x.localName)).map(x=>x.cloneNode(true))
   }))};
   if(cut){
    const affected=deleteNoteBatch(model.doc,events);
    model.doc=parse(serialize(model.doc),model.mode);
    for(const i of affected)fixAccidentals(model.doc,i);
    await commitLane(row,model,a);
   }
   trackClip.armed=true;trackClip.data=data;trackClip.notes=null;clipboard=[];
   if(!closed){refreshMeasureColumns();setStatus((cut?'Cortado':'Copiado')+' · Toca el destino en una pista y pulsa Pegar.')}
  }catch(e){setStatus(e.message,true)}
 }
 async function pasteLane(range,clip,replace){
  const {row,a}=range,model=laneSource(row),staff=row.staff||1;
  let dest=model.doc;
  const tl=makeTimeline(dest),end=a+clip.length;
  if(end>tl.total+EPS)throw Error('El fragmento no cabe. Añade compases al final.');
  const delta=clip.shift-monoTranspose(dest),affected=new Set();
  if(replace){
   const removing=laneNotes(dest,row,a,end);
   for(const i of deleteNoteBatch(dest,removing))affected.add(i);
  }
  if(model.mode.mono)model.mode.polyStaff=true;
  const reread=()=>parse(serialize(dest),model.mode);
  dest=reread();
  const voiceMap=new Map(),used=new Set(dest.measures.flatMap(m=>m.notes.map(e=>e.voice)));
  // A new voice for an overlay leaves all existing durations intact.
  for(const x of clip.notes){
   const beat=a+x.offset,z=tl.measures.find(z=>beat>=z.start-EPS&&beat<z.end-EPS);
   if(!z||beat+x.duration>z.end+EPS)throw Error('Una nota cruzaría una barra. Elige otro tiempo de destino.');
   const m=dest.measure(z.m.index),onset=Math.round((beat-z.start)*m.div),duration=Math.round(x.duration*m.div),midi=x.midi+delta;
   if(Math.abs(duration/m.div-x.duration)>EPS||Math.abs(onset/m.div-(beat-z.start))>EPS||midi<21||midi>108)throw Error('La pista no admite ese registro o esa duración.');
   const overlaps=m.notes.filter(e=>!e.rest&&e.staff===staff&&e.at<onset+duration&&e.at+e.duration>onset);
   if(overlaps.some(e=>e.at===onset&&e.duration===duration&&e.midi===midi))continue;
   let voice=voiceMap.get(x.voice);
   if(!voice){
    voice=m.notes.find(e=>e.staff===staff&&e.rest&&e.at<=onset&&e.at+e.duration>onset)?.voice||String(staff);
    if([...voiceMap.values()].includes(voice)||!replace&&dest.measures.some(mm=>mm.notes.some(e=>!e.rest&&e.staff===staff&&e.voice===voice))){
     voice=Array.from({length:128},(_,i)=>String(i+1)).find(v=>!used.has(v));
     if(!voice)throw Error('No quedan voces disponibles.');
    }
    voiceMap.set(x.voice,voice);used.add(voice);
   }
   const index=addNote(m,{midi,staff,voice,onset,duration,dynamics:x.dynamics,spelling:delta?null:x.pitch});
   const node=kids(m.node).filter(n=>n.localName==='note'&&!one(n,'grace'))[index];
   for(const mark of x.marks)node.append(dest.doc.importNode(mark,true));
   affected.add(m.index);dest=reread();
  }
  for(const i of affected)fixAccidentals(dest,i);
  model.doc=dest;trackClip.armed=false;await commitLane(row,model,a);
  if(!closed){clearLane();setStatus('Fragmento pegado en '+row.name+'.')}
 }
 function askLanePaste(){
  const target=laneRange,clip=trackClip.data;
  if(!target||!clip)return;
  const panel=editorPanel('Pegar en '+target.row.name);
  panel.body.append(n('p','Desde el pulso '+(target.a+1)+' · '+clip.length+' pulsos. Solo se modifica esta pista.'));
  panel.action('Añadir sin borrar',()=>pasteLane(target,clip,false));
  panel.action('Reemplazar fragmento',()=>pasteLane(target,clip,true));panel.show();
 }
 function clearLane(){
  if(!laneRange)return;
  laneRange=null;laneDrag=null;trackClip.armed=false;refreshMeasureColumns();
 }
 function paintLane(){
  overview.querySelector('.pse-lane-selection')?.remove();
  measureTools.classList.toggle('lane-active',!!laneRange);
  if(!laneRange)return;
  const {row,a,b}=laneRange;
  const lane=[...overview.querySelectorAll('.pse-track-lane')].find(l=>l.sourceRow?.id===row.id&&l.sourceRow?.staff===row.staff);
  if(!lane)return;
  const band=n('i','','pse-lane-selection'),step=Number(overview.dataset.zoom)||overviewStep();
  band.style.left=a*step+'px';band.style.width=Math.max(2,(b-a)*step)+'px';lane.append(band);
  overviewHead.hidden=measureTools.hidden=false;overviewHead.dataset.measureSelection=lowerHead.dataset.measureSelection='true';
  measureLabel.textContent=(b-a)+' pulsos';measureLabel.title=row.name+' · '+(a+1)+'–'+(b+1);
  directPaste.disabled=!trackClip.data;
 }
 function lanePointer(e){
  const lane=e.target.closest?.('.pse-track-lane'),row=lane?.sourceRow;
  if(!row||row.guide||row.percussion||reviewMode||busy||e.button!==0||rangeMultiple)return;
  if(!(multi&&!retainedSelection)&&!trackClip.armed&&!laneRange)return;
  if(rowMix(row).lock)return;
  e.stopImmediatePropagation();e.preventDefault();
  pauseTransport({clear:true,announce:false});
  const tl=editorTimeline(),step=Number(overview.dataset.zoom)||overviewStep();
  const beat=x=>clamp((x-lane.getBoundingClientRect().left)/step,0,tl.total);
  const anchor=beat(e.clientX),start=Math.min(Math.floor(anchor+EPS),Math.max(0,tl.total-1));
  laneDrag={id:e.pointerId,x:e.clientX,beat,anchor,start,total:tl.total,row};
  rangeMode=false;measureRange=null;selected=-1;selection.clear();
  laneRange={row,a:start,b:Math.min(tl.total,start+(trackClip.data?.length||1))};
  refreshMeasureColumns();try{overview.setPointerCapture(e.pointerId)}catch{}
 }
 overview.addEventListener('pointerdown',lanePointer,true);
 overview.addEventListener('pointermove',e=>{
  const g=laneDrag;if(!g||e.pointerId!==g.id)return;e.stopImmediatePropagation();
  if(Math.abs(e.clientX-g.x)<4)return;
  const z=g.beat(e.clientX),a=Math.floor(Math.min(z,g.anchor)+EPS),b=Math.ceil(Math.max(z,g.anchor)-EPS);
  laneRange={row:g.row,a,b:Math.min(g.total,Math.max(a+1,b))};paintLane();
 },true);
 for(const type of ['pointerup','pointercancel','lostpointercapture'])overview.addEventListener(type,e=>{
  if(laneDrag?.id!==e.pointerId)return;laneDrag=null;e.stopImmediatePropagation();measureClickUntil=performance.now()+360;
  if(type==='pointercancel')clearLane();
 },true);
 dlg.addEventListener('pointerdown',e=>{
  if(laneRange&&!e.target.closest?.('.pse-track-lane,.pse-overview-head,.pse-roll-edit-actions,.pse-local-panel'))clearLane();
  if(e.target.closest?.('.pse-track-ruler,.pse-roll-ruler'))clearLane();
 },true);
 const cutButton=scissors(cutNotes,'pse-note-cut');
 const directCut=scissors(()=>laneRange?copyLane(true):measureRange&&openMeasureOps([...measureRange],'cut'),'pse-measure-direct-cut');
 directCopy.after(directCut);
 for(const [b,fn] of [[directCopy,copyLane],[directPaste,askLanePaste],[directCancel,clearLane],[copyButton,copyLane],[pasteButton,askLanePaste],[cutButton,()=>copyLane(true)]]){
  b.addEventListener('click',e=>{if(laneRange){e.preventDefault();e.stopImmediatePropagation();fn()}},true);
 }
  function clearMeasureSelection(){if(laneRange)trackClip.armed=false;laneRange=null;rangeMode=false;rangeMultiple=false;measureRange=null;measureAnchor=null;setStatus('');refreshMeasureColumns();}
  function toggleMeasureRange(){clearLane();
   if(rangeMode&&rangeMultiple){rangeMultiple=false;measureAnchor=null;measureRange=[mi,mi];setStatus('Toca otro número para seleccionar un único compás.');}
   else{const starting=rangeMode&&measureRange?measureRange[0]:null;rangeMode=true;rangeMultiple=true;measureRange=measureRange||[mi,mi];measureAnchor=starting;setStatus(starting===null?'Toca el primer y último compás para seleccionar un rango.':'Toca el último compás del rango.');}
   refreshMeasureColumns();
  }
  function selectMeasureColumn(i,direct=false,extend=false){
   if(reviewMode||(!rangeMode&&!direct))return false;
   if(!rangeMode){rangeMode=true;rangeMultiple=false;measureRange=[i,i];measureAnchor=null;}
   else if(extend){const anchor=measureAnchor??measureRange?.[0]??mi;measureRange=[Math.min(anchor,i),Math.max(anchor,i)];}
   else if(rangeMultiple){if(measureAnchor===null){measureAnchor=i;measureRange=[i,i];}else{measureRange=[Math.min(measureAnchor,i),Math.max(measureAnchor,i)];measureAnchor=null;}}
   else{measureRange=[i,i];measureAnchor=null;}
   goto(i,false);refreshMeasureColumns();return true;
  }
  function refreshMeasureColumns(){
   const current=measureRange&&rangeMode?measureRange:null;
   paintMeasureRange(current);if(viewMode==='staff'){updateStaffTools();repaintStaffSelection();}
   overviewHead.dataset.measureSelection=overview.dataset.measureSelection=lowerHead.dataset.measureSelection=String(!!current);
   rangeToggle.setAttribute('aria-pressed',String(rangeMultiple));
   measureTools.hidden=!current;overviewHead.hidden=!current;overviewTitle.hidden=!!current;
   for(const e of overview.querySelectorAll('[data-column]')){const i=Number(e.dataset.column),selected=!!current&&i>=current[0]&&i<=current[1];e.classList.toggle('pse-column-selected',selected);if(current)e.setAttribute('aria-pressed',String(selected));else if(e.classList.contains('pse-track-measure'))e.setAttribute('aria-pressed','false');else e.setAttribute('aria-pressed',e.dataset.activeCell||'false');}
   if(current){const a=score.measure(current[0]).number,b=score.measure(current[1]).number;measureLabel.textContent='C. '+(a===b?a:a+'–'+b);measureLabel.title='Compás '+(a===b?a:a+'–'+b);directPaste.disabled=!(workspace?workspace.hasMeasureClipboard?.():measureClipboard);directDelete.disabled=current[1]-current[0]+1===score.measures.length||(current[0]===0&&!!root.PracticaScoreFiles?.hasOptionalPickup?.(score.doc))||(!workspace&&(commonMeterTempo||fixedMeasureCount));directRepeat.disabled=!workspace&&(commonMeterTempo||fixedMeasureCount);}
   paintLane();
  }
  // Desktop ruler range gestures operate on the measure interval, not on
  // notes or a single track. The same interval drives both rulers and the
  // existing protected measure commands.
  const rangeDesktop=()=>matchMedia('(any-pointer:fine)').matches;
  let measureDrag=null,measureDragFrame=0,measureClickUntil=0;
  function paintMeasureRange(current){
   const parts=[[overview.querySelector('.pse-track-ruler .pse-track-lane'),overviewStep(),0],[grid.querySelector('.pse-roll-ruler'),pxBeat(),KEY_WIDTH]];
   for(const [host,scale,offset] of parts){
    if(!host)continue;let band=host.querySelector(':scope > .pse-measure-range-band');
    if(!current||!rangeDesktop()){band?.remove();continue;}
    const t=editorTimeline(),a=t.measures[current[0]],z=t.measures[current[1]];if(!a||!z)continue;
    if(!band){band=n('div','','pse-measure-range-band');for(const edge of ['left','right']){
     const b=n('button','','pse-measure-range-handle',{type:'button','data-measure-handle':edge,'aria-label':edge==='left'?'Ajustar inicio de selección':'Ajustar final de selección'});
     b.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();e.stopPropagation();if(!measureRange)return;const d=e.key==='ArrowLeft'?-1:1,[a,z]=measureRange;applyMeasuredRange(edge==='left'?Math.max(0,Math.min(z,a+d)):a,edge==='right'?Math.min(score.measures.length-1,Math.max(a,z+d)):z);});band.append(b);
    }host.append(band);}
    band.style.left=(offset+a.start*scale)+'px';band.style.width=Math.max(1,(z.end-a.start)*scale)+'px';
   }
   if(rollView){let shade=rollView.querySelector('[data-measure-range-shade]');if(!current||!rangeDesktop()){shade?.remove();return;}const t=editorTimeline(),a=t.measures[current[0]],z=t.measures[current[1]];if(!a||!z)return;
    if(!shade){shade=s('rect',{'data-measure-range-shade':'true',fill:'#4380f5','fill-opacity':'.11','pointer-events':'none'});rollView.append(shade);}
    shade.setAttribute('x',a.start*pxBeat());shade.setAttribute('y',0);shade.setAttribute('width',(z.end-a.start)*pxBeat());shade.setAttribute('height',rollHeight());
   }
  }
  function applyMeasuredRange(a,z){
   const next=[Math.min(a,z),Math.max(a,z)],same=rangeMode&&measureRange&&measureRange[0]===next[0]&&measureRange[1]===next[1];
   rangeMode=true;rangeMultiple=false;measureAnchor=null;measureRange=next;selected=-1;multi=false;retainedSelection=false;selection.clear();selectionButton.setAttribute('aria-pressed','false');grid.classList.remove('pse-roll-select-active');
   if(!same)refreshMeasureColumns();
  }
  function measuredIndex(kind,x){
   const lane=kind==='tracks'?overview.querySelector('.pse-track-ruler .pse-track-lane'):grid.querySelector('.pse-roll-ruler > svg');if(!lane)return null;
   const beat=(x-lane.getBoundingClientRect().left)/(kind==='tracks'?overviewStep():pxBeat()),tm=editorTimeline().measures;
   return (tm.find(m=>beat<m.end-EPS)||tm.at(-1))?.m.index??null;
  }
  function updateMeasureDrag(x){
   const g=measureDrag;if(!g||!g.started)return;const i=measuredIndex(g.kind,x);if(i===null)return;
   if(g.edge==='left')applyMeasuredRange(Math.min(i,g.opposite),g.opposite);
   else if(g.edge==='right')applyMeasuredRange(g.opposite,Math.max(i,g.opposite));
   else applyMeasuredRange(g.anchor,i);
  }
  function measureDragTick(){measureDragFrame=0;const g=measureDrag;if(!g?.started)return;const r=g.host.getBoundingClientRect(),gutter=g.kind==='tracks'?overviewGutter():KEY_WIDTH,x=g.lastX;let v=0;
   if(x<r.left+gutter+16)v=-Math.min(18,Math.max(3,(r.left+gutter+16-x)/3));else if(x>r.right-22)v=Math.min(18,Math.max(3,(x-r.right+22)/3));
   if(v){const before=g.host.scrollLeft;g.host.scrollLeft+=v;if(g.host.scrollLeft!==before)updateMeasureDrag(x);}
   measureDragFrame=requestAnimationFrame(measureDragTick);
  }
  function startMeasureDrag(e,kind){
   if(!rangeDesktop()||e.pointerType!=='mouse'||e.button!==0||reviewMode||busy||e.target.closest?.('[data-tempo-mark],[data-clef-mark]'))return;
   const hit=e.target,edge=hit.closest?.('[data-measure-handle]')?.dataset.measureHandle;
   const ruler=kind==='tracks'?hit.closest?.('.pse-track-ruler .pse-track-lane'):hit.closest?.('.pse-roll-ruler > svg');
   if(rangeMultiple&&!edge)return; // Two-click range mode owns the next ruler click, including with a mouse.
   const region=kind==='tracks'?hit.closest?.('.pse-track-region'):null;if(!edge&&!ruler&&!region)return;
   const i=measuredIndex(kind,e.clientX);if(i===null)return;const host=kind==='tracks'?overview:grid,prev=measureRange&&rangeMode?[...measureRange]:null;
   measureDrag={id:e.pointerId,host,kind,x:e.clientX,lastX:e.clientX,anchor:e.shiftKey&&prev?prev[0]:i,edge,opposite:edge==='left'?prev?.[1]:prev?.[0],started:!!edge||!!ruler,prev};
   if(!measureDrag.started)return;
   e.preventDefault();e.stopImmediatePropagation();pauseTransport({clear:true,announce:false});try{host.setPointerCapture(e.pointerId)}catch{}
   if(!edge)applyMeasuredRange(measureDrag.anchor,i);measureDragFrame=requestAnimationFrame(measureDragTick);
  }
  function moveMeasureDrag(e){
   const g=measureDrag;if(!g||g.id!==e.pointerId)return;g.lastX=e.clientX;
   if(!g.started){if(e.buttons===0){measureDrag=null;return;}if(Math.abs(e.clientX-g.x)<5)return;g.started=true;pauseTransport({clear:true,announce:false});try{g.host.setPointerCapture(e.pointerId)}catch{}measureDragFrame=requestAnimationFrame(measureDragTick);}
   e.preventDefault();e.stopImmediatePropagation();updateMeasureDrag(e.clientX);
  }
  function endMeasureDrag(e,cancel=false){
   const g=measureDrag;if(!g||g.id!==e.pointerId)return;measureDrag=null;if(measureDragFrame)cancelAnimationFrame(measureDragFrame);measureDragFrame=0;if(!g.started)return;
   e.preventDefault();e.stopImmediatePropagation();measureClickUntil=performance.now()+240;try{g.host.releasePointerCapture(e.pointerId)}catch{}
   if(cancel){if(g.prev)applyMeasuredRange(...g.prev);else clearMeasureSelection();return;}
   if(measureRange){mi=measureRange[0];editAnchor={measure:mi,tick:0};render();refreshMeasureColumns();}
  }
  for(const [host,kind] of [[overview,'tracks'],[grid,'roll']]){
   host.addEventListener('pointerdown',e=>startMeasureDrag(e,kind),true);host.addEventListener('pointermove',moveMeasureDrag,true);
   host.addEventListener('pointerup',e=>endMeasureDrag(e),true);host.addEventListener('pointercancel',e=>endMeasureDrag(e,true),true);
   host.addEventListener('lostpointercapture',e=>{if(e.target===host)endMeasureDrag(e,true)},true);
   host.addEventListener('click',e=>{if(performance.now()<measureClickUntil){e.preventDefault();e.stopImmediatePropagation();}},true);
  }
  function localInstrumentName(){return str(one(one(score.doc.documentElement,'part-list'),'score-part'),'part-name',partLabel||'Melodía');}
  let localCacheScore=null,localCacheRows=null;
  function localRows(){if(localCacheScore===score)return localCacheRows;const t=editorTimeline(),notes=overviewNoteSpans(t);localCacheScore=score;return localCacheRows=mono?[{id:'local',name:localInstrumentName(),notes,color:'#3478ed'}]:[{id:'right',name:'Derecha',notes:notes.filter(a=>a.staff===1),color:'#3478ed',staff:1},{id:'left',name:'Izquierda',notes:notes.filter(a=>a.staff===2),color:'#925ed7',staff:2}];}
  function referenceRows(){return workspace?.isTrackVisible?workspace.rows(localRows().flatMap(r=>r.notes)).filter(r=>r.id!==workspace.id&&!r.guide&&workspace.isTrackVisible(r.id)):[];}
  function activeTrackColor(){return workspace?.rows(localRows().flatMap(r=>r.notes)).find(r=>r.id===workspace.id)?.color||'#3478ed';}
  function overviewGutter(){return parseFloat(getComputedStyle(overview).getPropertyValue('--pse-track-gutter-px'))||112;}
  let overviewUserZoom=null;
  function overviewBounds(t=editorTimeline()){const available=Math.max(24,overview.clientWidth-overviewGutter()),lengths=t.measures.map(m=>m.length).filter(x=>x>EPS).sort((a,b)=>a-b),mid=lengths[Math.floor(lengths.length/2)]||4,regular=lengths.filter(x=>x>=mid*.5-EPS),fit=available/Math.max(1,t.total),base=Math.max(fit,44/(regular[0]||mid));return {min:Math.max(.4,fit),max:Math.max(144,base),base};}
  function overviewStep(t=editorTimeline()){const b=overviewBounds(t);return Math.max(b.min,Math.min(b.max,overviewUserZoom??b.base));}
  function overviewLabels(t,step){const out=new Set();let last=-Infinity;for(const span of t.measures){const center=(span.start+span.length*.5)*step;if(center-last>=38){out.add(span.m.index);last=center;}}return out;}
  function overviewPoint(x){return Math.max(0,Math.min(overview.clientWidth-overviewGutter(),x-overview.getBoundingClientRect().left-overviewGutter()));}
  function resizeOverview(next,beat,point,reset=false){const b=overviewBounds();overviewUserZoom=reset?null:Math.max(b.min,Math.min(b.max,next));buildOverview();setLinkedScroll(overview,Math.max(0,beat*overviewStep()-point));overview.dataset.zoom=String(overviewStep());syncQuick();}
  function zoomTracks(factor){const p=Math.max(0,(overview.clientWidth-overviewGutter())/2);resizeOverview(overviewStep()*factor,(overview.scrollLeft+p)/overviewStep(),p);}
  function resetOverview(){const p=Math.max(0,(overview.clientWidth-overviewGutter())/2);resizeOverview(overviewBounds().base,(overview.scrollLeft+p)/overviewStep(),p,true);}

  function navigationState(){try{return workspace?.navigationState?.()||root.PracticaNavigationEdit?.list(serialize(score))||{marks:[],errors:[],numbers:score.measures.map(m=>m.number)};}catch{return {marks:[],errors:[],numbers:score.measures.map(m=>m.number)};}}
  const navLabel=m=>m.kind==='repeat'?'Repetición ×'+m.times:m.kind==='repeat-start'?'Inicio sin cierre':m.kind.startsWith('volta')?'Casilla '+m.number:root.PracticaNavigationEdit?.JUMP[m.kind]?.[0]||m.kind;
  function openNavigationMarks(index,markId=null){if(reviewMode||busy||!root.PracticaNavigationEdit)return;pauseTransport({clear:true,announce:false});const state=navigationState(),numbers=state.numbers,api=root.PracticaNavigationEdit;
   const panel=n('section','','pse-navmarks-panel'),title=n('h2','Marcas de navegación'),intro=n('p','Se aplican a la partitura completa. Las notas no se modificarán.'),listBox=n('div','','pse-navmarks-list'),form=n('div','','pse-navmarks-form'),msg=n('p','','pse-navmarks-message',{role:'alert'}),actions=n('div','','pse-navmarks-actions');panel.setAttribute('aria-label','Marcas de navegación');
   let current=null,dismiss=()=>{},working=false;const close=button('Cerrar',()=>{if(!working)dismiss();},'pse-navmarks-close');
   const type=n('select','','',{ 'aria-label':'Tipo de marca'}),start=n('select','','',{'aria-label':'Compás de inicio'}),end=n('select','','',{'aria-label':'Compás de final'}),passes=n('input','','',{type:'number',min:2,max:32,step:1,value:2,'aria-label':'Número de pasadas'}),number=n('select','','',{'aria-label':'Número de casilla'}),target=n('select','','',{'aria-label':'Destino del salto'});
   const field=(label,control)=>{const e=n('label');e.append(n('span',label),control);return e;};
   for(const [value,name] of [['repeat','Repetición'],['volta','Casilla 1ª / 2ª'],...Object.entries(api.JUMP).map(([k,v])=>[k,v[0]])])type.append(n('option',name,'',{value}));
   numbers.forEach((v,i)=>{for(const el of [start,end])el.append(n('option','Compás '+v,'',{value:i}));});for(const v of ['1','2'])number.append(n('option',v==='1'?'1ª':'2ª','',{value:v}));
   start.value=end.value=String(index);const endField=field('Hasta',end),passField=field('Pasadas',passes),numField=field('Casilla',number),targetField=field('Destino',target);
   form.append(field('Tipo',type),field('Compás',start),endField,passField,numField,targetField);
   const relevant=()=>{const v=type.value,range=v==='repeat'||v==='volta';endField.hidden=!range;passField.hidden=v!=='repeat';numField.hidden=v!=='volta';targetField.hidden=!v.startsWith('ds')&&v!=='to-coda';target.replaceChildren(n('option','Automático (destino único)','',{value:''}));const tk=v.startsWith('ds')?'segno':'coda';for(const mark of state.marks.filter(m=>m.kind===tk)){const opt=n('option',navLabel(mark)+' · compás '+numbers[mark.start],'',{value:mark.arg||tk});target.append(opt);}};
   type.onchange=relevant;start.onchange=()=>{if(Number(end.value)<Number(start.value))end.value=start.value;};
   const choose=mark=>{current=mark||null;msg.textContent='';type.value=mark?.kind==='repeat-start'?'repeat':mark?.kind==='volta-start'?'volta':mark?.kind||'repeat';start.value=String(mark?.start??index);end.value=String(mark?.end??index);passes.value=String(mark?.times||2);number.value=mark?.number==='2'?'2':'1';relevant();if(mark?.arg)target.value=mark.arg;remove.hidden=!mark;remove.textContent=mark?.dependentCount?'Eliminar marca y casillas ('+mark.dependentCount+')':'Eliminar marca';if(mark?.dependentCount)msg.textContent='Si eliminas esta marca, se eliminarán también sus '+mark.dependentCount+' casillas asociadas.';apply.textContent=mark?'Guardar cambio':'Añadir marca';for(const b of listBox.querySelectorAll('button[data-nav-id]'))b.setAttribute('aria-pressed',String(b.dataset.navId===mark?.id));};
   const perform=async edit=>{if(working)return;working=true;msg.textContent='Comprobando las marcas…';try{if(workspace?.navigationEdit)await workspace.navigationEdit(edit,Number(start.value));else{const next=api.edit(serialize(score),edit),checked=reparse(next);mutate(()=>{score=checked;});}dismiss();setStatus('Marcas de navegación actualizadas.');}catch(e){msg.textContent=e.message||String(e);}finally{working=false;}};
   const apply=button('Añadir marca',()=>perform({removeId:current?.id||null,kind:type.value,start:Number(start.value),end:['repeat','volta'].includes(type.value)?Number(end.value):Number(start.value),times:Number(passes.value),number:number.value,arg:target.value||''}),'pse-primary');
   const remove=button('Eliminar marca',()=>{if(!current)return;perform({removeId:current.id});},'pse-danger');actions.append(close,remove,apply);
   const entries=state.marks.filter(m=>m.start<=index&&m.end>=index);if(entries.length){listBox.append(n('strong','Marcas del compás '+numbers[index]));for(const mark of entries){const cap=navLabel(mark)+(mark.start!==mark.end?' · '+numbers[mark.start]+'–'+numbers[mark.end]:'');const b=button(cap,()=>choose(mark));b.dataset.navId=mark.id;listBox.append(b);}}
   listBox.append(button('＋ Nueva marca',()=>choose(null)));panel.append(title,intro,listBox,form,msg,actions);if(state.errors.length)intro.textContent='Hay marcas previas que requieren revisión. No se introducirán nuevos saltos sin destino.';
   choose(entries.find(m=>m.id===markId)||null);dismiss=mountMeasurePanel(panel,dlg,()=>{if(!working)dismiss();});
  }
  function drawNavigationBand(t,step,width,makeLane){const marks=navigationState().marks;if(!marks.length)return;const lane=makeLane('Marcas');const line=lane.parentElement;line.classList.remove('pse-track-ruler');line.classList.add('pse-navmarks-row');const side=line.firstElementChild;side.replaceChildren(button('Marcas',()=>openNavigationMarks(mi),'pse-navmarks-side'));
   const byBar=new Map();for(const mark of marks){const span=t.measures[mark.start],end=t.measures[mark.end];if(!span||!end)continue;if(mark.kind==='volta'){const b=button(mark.number+'.',()=>openNavigationMarks(mark.start,mark.id),'pse-navmarks-volta');b.title=navLabel(mark)+' · '+span.m.number+'–'+end.m.number;b.setAttribute('aria-label',b.title);b.style.left=span.start*step+'px';b.style.width=Math.max(18,(end.end-span.start)*step)+'px';lane.append(b);continue;}
    const put=(i,text)=>{if(!byBar.has(i))byBar.set(i,[]);byBar.get(i).push({text,mark});};if(mark.kind==='repeat'){put(mark.start,mark.implicit?'↻':'𝄆');put(mark.end,'𝄇'+(mark.times>2?'×'+mark.times:''));}else if(mark.kind==='repeat-start')put(mark.start,'𝄆?');else if(mark.kind==='volta-start')put(mark.start,mark.number+'.?');else put(mark.start,navLabel(mark));
   }
   for(const [i,entries] of byBar){const span=t.measures[i],b=button(entries.map(a=>span.length*step<55?({'Segno':'𝄋','Coda':'𝄌','D.C. al Fine':'D.C.','D.S. al Fine':'D.S.','D.C. al Coda':'D.C.','D.S. al Coda':'D.S.','A la Coda':'→𝄌','Fine':'Fine'}[a.text]||a.text):a.text).join(' · '),()=>openNavigationMarks(i,entries.length===1?entries[0].mark.id:null),'pse-navmarks-badge');b.title=entries.map(a=>navLabel(a.mark)).join(' · ')+' · compás '+span.m.number;b.setAttribute('aria-label',b.title);b.style.left=span.start*step+'px';b.style.width=Math.max(18,span.length*step)+'px';lane.append(b);}
  }
  let overviewDrawKey=null,updateTrackWindow=null;
  function regionWindow(measures,step,renderers){
   let low=Infinity,high=-Infinity;
   function firstAfter(x){
    let a=0,b=measures.length;
    while(a<b){const m=(a+b)>>>1;if(measures[m].start*step<x)a=m+1;else b=m;}
    return a;
   }
   return ()=>{
    const x=overview.scrollLeft,w=Math.max(480,overview.clientWidth);
    if(x>=low+w*.35&&x+w<=high-w*.35)return;
    low=x-w;high=x+2*w;
    const start=Math.max(0,firstAfter(low)-1),end=firstAfter(high);
    for(const paint of renderers)paint(start,end);
   };
  }
  function buildOverview(t=editorTimeline()){
    const local=localRows(),rows=workspace?workspace.rows(local.flatMap(r=>r.notes)):local,step=overviewStep(t),g=overviewGutter(),width=t.total*step,labels=overviewLabels(t,step);overview.dataset.zoom=String(step);
    const signature=[score,step,workspace?.revision?.(),workspace?rows.map(r=>r.id+':'+(r.staff||0)+':'+workspace.isTrackVisible(r.id)).join('|'):'',addStaff,handSignature()];if(overviewDrawKey&&signature.every((v,i)=>v===overviewDrawKey[i])){for(const e of overview.querySelectorAll('[data-column]')){const active=+e.dataset.column===mi;if(e.classList.contains('pse-track-measure'))e.classList.toggle('pse-track-active',active);else e.dataset.activeCell=String(active&&e.closest('.pse-track-row')?.classList.contains('pse-track-row-active'));}updateOverviewCursor();syncQuick();refreshMeasureColumns();return;}overviewDrawKey=signature;
    overviewRows=rows;if(allTracksButton){const all=workspace.allTracksVisible();allTracksButton.textContent=all?'Solo activa':'Todas';allTracksButton.setAttribute('aria-label',all?'Ocultar otras pistas del piano roll':'Mostrar todas las pistas en el piano roll');allTracksButton.setAttribute('aria-pressed',String(all));}const old=overview.scrollLeft,oldTop=overview.scrollTop;overviewBoard.style.width=Math.max(overview.clientWidth,width+g)+'px';overviewBoard.replaceChildren();
    const makeLane=(label,row=null)=>{const line=n('div','','pse-track-row'+(row?'':' pse-track-ruler')),side=n('div','','pse-track-side'),lane=n('div','','pse-track-lane');lane.style.width=width+'px';if(row){lane.sourceRow=row;const btn=button(label,e=>{if(rangeMode)return;if(workspace&&row.id!==workspace.id){if(e.shiftKey){workspace.toggleTrack(row.id);render();}else if(row.percussion)trackPanel(row);else workspace.selectTrack(row.id,mi,row.staff);}else if(row.staff)selectEditHand(row.staff,e.shiftKey);},'pse-track-pick');line.style.setProperty('--track-color',row.color);line.classList.toggle('pse-track-row-active',(!workspace||row.id===workspace.id)&&(!row.staff||editableHands.has(row.staff)));btn.style.setProperty('--track-color',row.color);if(row.guide){btn.classList.add('pse-track-guide');btn.title='Abrir editor de Arcade';}btn.setAttribute('aria-pressed',String((!workspace||row.id===workspace.id)&&(!row.staff||editableHands.has(row.staff))));if(row.guide)side.append(btn);else decorateTrack(side,row,btn);
    }else {side.textContent=label;
     if(label==='Pistas'&&(workspace||standaloneAddTrack)){
      const add=button('＋',()=>workspace?workspace.addTrack():standaloneAddTrack.click(),'pse-row-add');
      add.title='Añadir pista';add.setAttribute('aria-label',add.title);side.append(add);
     }
    }line.append(side,lane);overviewBoard.append(line);return lane;};
    const ruler=makeLane('Pistas');for(const span of t.measures){const {m,start,length}=span,mark=n('button','','pse-track-measure',{type:'button','aria-label':'Ir al compás '+m.number});if(labels.has(m.index))mark.append(n('span',m.number,'pse-measure-number',{'aria-hidden':'true'}));mark.style.left=start*step+'px';mark.style.width=length*step+'px';if(m.index===mi)mark.classList.add('pse-track-active');if(m.number==='0')mark.classList.add('pse-track-pickup');mark.dataset.column=String(m.index);mark.title='Seleccionar compás '+m.number+' de todas las pistas';mark.onclick=e=>{if(!selectMeasureColumn(m.index,true,e.shiftKey))goto(m.index);};ruler.append(mark);}
    drawNavigationBand(t,step,width,makeLane);
    const renderers=[],virtual=t.measures.length*rows.length>180;
    for(const row of rows){const lane=makeLane(row.name,row);const clip=n('div','','pse-track-clip');lane.append(clip);
      const mounted=new Map();
      function paintRegions(first,end){
       for(const [i,node] of mounted)if((i<first||i>=end)&&node!==document.activeElement){
        node.remove();mounted.delete(i);
       }
       let next=null;
       for(let i=end-1;i>=first;i--){
        if(mounted.has(i)){next=mounted.get(i);continue;}
        const span=t.measures[i];
        const {m,start,length}=span,region=n('button','','pse-track-region',{type:'button','aria-label':row.name+', compás '+m.number,'aria-pressed':String(m.index===mi&&(!workspace||row.id===workspace.id)&&(!row.staff||editableHands.has(row.staff)))});region.style.cssText='left:'+start*step+'px;width:'+length*step+'px;--track-color:'+row.color;if(m.number==='0')region.classList.add('pse-track-pickup');region.dataset.column=String(m.index);region.dataset.activeCell=region.getAttribute('aria-pressed');region.onclick=e=>{if(selectMeasureColumn(m.index))return;if(workspace&&row.id!==workspace.id){if(e.shiftKey){workspace.toggleTrack(row.id);render();}else workspace.selectTrack(row.id,m.index,row.staff);}else{if(row.staff)selectEditHand(row.staff,e.shiftKey);seekFromOverview(m.index);}};
        if(rangeMode&&measureRange){
         const selected=i>=measureRange[0]&&i<=measureRange[1];
         region.classList.toggle('pse-column-selected',selected);
         region.setAttribute('aria-pressed',String(selected));
        }
        lane.insertBefore(region,next);mounted.set(i,region);next=region;
       }
      }
      if(virtual)renderers.push(paintRegions);else paintRegions(0,t.measures.length);

      let lo=127,hi=0;for(const a of row.notes){lo=Math.min(lo,a.midi);hi=Math.max(hi,a.midi);}if(!row.notes.length)lo=hi=60;const glyphs=[];for(const note of row.notes){if(!Number.isFinite(note.beat)||!Number.isFinite(note.midi)||note.beat<0||note.beat>=t.total)continue;const x=note.beat*step,w=Math.max(2,Math.min(t.total-note.beat,note.duration)*step-2),y=10+75*(hi-note.midi)/Math.max(1,hi-lo);if(virtual||row.notes.length>400){glyphs.push('M'+x.toFixed(2)+' '+y.toFixed(2)+'h'+w.toFixed(2)+'v8h-'+w.toFixed(2)+'z');continue;}const bar=n('i','','pse-track-mini-note');bar.style.cssText='left:'+x+'px;width:'+w+'px;top:'+y+'%;background:'+row.color;lane.append(bar);}if(glyphs.length){const image=s('svg',{viewBox:'0 0 '+width+' 100',width:'100%',height:'100%',preserveAspectRatio:'none','aria-hidden':'true'});image.style.cssText='position:absolute;inset:0;pointer-events:none;z-index:2';image.append(s('path',{d:glyphs.join(''),fill:row.color,opacity:.95}));lane.append(image);}
      const cur=n('i','','pse-track-cursor');cur.style.left=editorCursorBeat(t)*step+'px';lane.append(cur);}
    overview.scrollLeft=old;overview.scrollTop=oldTop;
    updateTrackWindow=virtual?regionWindow(t.measures,step,renderers):null;
    updateTrackWindow?.();syncQuick();refreshMeasureColumns();
  }
  function updateOverviewCursor(){
   const beat=editorCursorBeat(),step=Number(overview.dataset.zoom)||overviewStep(),x=beat*step;
   for(const cur of overview.querySelectorAll('.pse-track-cursor')){
    if(transportPlaying){if(cur.style.left!=='0px')cur.style.left='0px';cur.style.transform='translate3d('+x+'px,0,0)';}
    else{cur.style.transform='';cur.style.left=x+'px';}
   }
  }
  function syncQuick(){
   const dest=viewMode==='bars'?grid:overview,left=dest.scrollLeft,tm=editorTimeline(),measures=tm.measures;
   const beat=(left+18)/(dest===grid?pxBeat():overviewStep(tm));
   if(quickTarget&&(quickTarget.index>=measures.length||Math.abs(left-quickTarget.left)>2))quickTarget=null;
   let lo=0,hi=measures.length;
   while(lo<hi){const mid=(lo+hi)>>>1;if(measures[mid].end<=beat+EPS)lo=mid+1;else hi=mid}
   const span=measures[quickTarget?.index??lo]||measures.at(-1);
   const max=String(measures.length-1),value=String(span.m.index),disabled=measures.length<=1;
   if(quickRange.max!==max)quickRange.max=max;
   if(quickRange.value!==value)quickRange.value=value;
   if(quickRange.disabled!==disabled)quickRange.disabled=disabled;
   const label=String(span.m.number).padStart(2,'0')+'.1',description='Compás '+span.m.number+' de '+measures.at(-1).m.number;
   if(quickLabel.textContent!==label)quickLabel.textContent=label;
   if(quickRange.getAttribute('aria-valuetext')!==description)quickRange.setAttribute('aria-valuetext',description);
  }
  const expectedScroll=new Map();function setLinkedScroll(elem,left){elem.scrollLeft=left;expectedScroll.set(elem,elem.scrollLeft);}function syncOverview(from,to){if(syncing)return;const expected=expectedScroll.get(from);if(expected!==undefined){expectedScroll.delete(from);if(Math.abs(from.scrollLeft-expected)<2){syncQuick();return;}}syncing=true;if(viewMode==='bars'){const a=from===grid?pxBeat():overviewStep(),b=to===grid?pxBeat():overviewStep(),target=from.scrollLeft/a*b;if((from===grid||from.scrollWidth>from.clientWidth+1)&&Math.abs(to.scrollLeft-target)>1)setLinkedScroll(to,target);}syncQuick();syncing=false;}
 const overviewTouches=new Map();let overviewDrag=null,overviewPinch=null,overviewGesture=false,overviewClickUntil=0,overviewFrame=0,overviewPending=null;
 function overviewGeometry(){const [a,b]=overviewTouches.values();return a&&b?{x:(a.x+b.x)/2,d:Math.max(12,Math.hypot(a.x-b.x,a.y-b.y))}:null;}
 function flushOverview(){if(overviewFrame)cancelAnimationFrame(overviewFrame);overviewFrame=0;if(!overviewPending)return;const q=overviewPending;overviewPending=null;resizeOverview(q.scale,q.beat,q.point);}
 overview.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch'||!e.target.closest?.('.pse-track-lane'))return;overviewTouches.set(e.pointerId,{x:e.clientX,y:e.clientY});if(overviewTouches.size===1){overviewGesture=false;overviewDrag={x:e.clientX,y:e.clientY,left:overview.scrollLeft,top:overview.scrollTop};}else if(overviewTouches.size===2){pauseTransport({announce:false});const g=overviewGeometry(),point=overviewPoint(g.x);overviewPinch={distance:g.d,scale:overviewStep(),beat:(overview.scrollLeft+point)/overviewStep()};overviewGesture=true;e.preventDefault();e.stopImmediatePropagation();for(const id of overviewTouches.keys())try{overview.setPointerCapture(id);}catch{}}},true);
 overview.addEventListener('pointermove',e=>{if(!overviewTouches.has(e.pointerId))return;overviewTouches.set(e.pointerId,{x:e.clientX,y:e.clientY});if(overviewPinch&&overviewTouches.size>=2){const g=overviewGeometry();if(g){overviewPending={scale:overviewPinch.scale*g.d/overviewPinch.distance,beat:overviewPinch.beat,point:overviewPoint(g.x)};if(!overviewFrame)overviewFrame=requestAnimationFrame(flushOverview);}e.preventDefault();e.stopImmediatePropagation();return;}if(!overviewDrag)return;const dx=e.clientX-overviewDrag.x,dy=e.clientY-overviewDrag.y;if(overviewGesture||Math.hypot(dx,dy)>6){overviewGesture=true;try{overview.setPointerCapture(e.pointerId);}catch{}overview.scrollLeft=overviewDrag.left-dx;overview.scrollTop=overviewDrag.top-dy;e.preventDefault();e.stopImmediatePropagation();}},true);
 function overviewEnd(e){if(!overviewTouches.has(e.pointerId))return;overviewTouches.delete(e.pointerId);if(overviewPinch&&overviewTouches.size<2){flushOverview();overviewPinch=null;const remaining=[...overviewTouches.values()][0];overviewDrag=remaining?{...remaining,left:overview.scrollLeft,top:overview.scrollTop}:null;}if(overviewGesture){overviewClickUntil=performance.now()+300;e.preventDefault();e.stopImmediatePropagation();}if(!overviewTouches.size){overviewGesture=false;overviewDrag=null;}}
 for(const type of ['pointerup','pointercancel'])overview.addEventListener(type,overviewEnd,true);overview.addEventListener('lostpointercapture',e=>{if(e.target===overview)overviewEnd(e);},true);
 overview.addEventListener('click',e=>{if(performance.now()<overviewClickUntil){e.preventDefault();e.stopImmediatePropagation();}},true);
 const overviewNativePinch=editorNativePinch(overview,e=>{if(overviewTouches.size||busy)return null;const p=overviewPoint(Number.isFinite(e.clientX)?e.clientX:overview.getBoundingClientRect().left+overview.clientWidth/2);return {scale:overviewStep(),point:p,beat:(overview.scrollLeft+p)/overviewStep()};},(pinch,e)=>{if(!overviewTouches.size&&!busy)resizeOverview(pinch.scale*e.scale,pinch.beat,pinch.point);});
 overview.addEventListener('wheel',e=>{if(!(e.ctrlKey||e.metaKey)){overviewNativePinch.cancel();if(!overviewTouches.size&&!busy)editorWheelPan(overview,e);return;}e.preventDefault();if(overviewNativePinch.active||overviewTouches.size||busy)return;const p=overviewPoint(e.clientX);resizeOverview(overviewStep()*Math.exp(-e.deltaY*.008),(overview.scrollLeft+p)/overviewStep(),p);},{passive:false});
  overview.addEventListener('scroll',()=>{updateTrackWindow?.();syncOverview(overview,grid)},{passive:true});grid.addEventListener('scroll',()=>syncOverview(grid,overview),{passive:true});
  quickRange.addEventListener('input',()=>{const i=Number(quickRange.value),tm=editorTimeline(),span=tm.measures[i];if(!span)return;if(rangeMode&&!rangeMultiple)clearMeasureSelection();pauseTransport({clear:true,announce:false});mi=i;selected=-1;if(!multi)selection.clear();editAnchor={measure:i,tick:0};const selector=navigation.querySelector('select');if(selector)selector.value=String(i);updateOverviewCursor();const dest=viewMode==='bars'?grid:overview;setLinkedScroll(dest,Math.max(0,span.start*(dest===grid?pxBeat():overviewStep(tm))-18));quickTarget={index:i,left:dest.scrollLeft};if(viewMode==='bars')setLinkedScroll(overview,Math.max(0,span.start*overviewStep(tm)-18));syncQuick();});quickRange.addEventListener('change',()=>{const left=grid.scrollLeft,viewLeft=overview.scrollLeft;render();grid.scrollLeft=left;overview.scrollLeft=viewLeft;syncQuick();});
  const sizeKey=()=> 'practica.editor.split.'+(innerWidth>innerHeight?'wide':'tall')+(Math.min(innerHeight,innerWidth)<550?'.phone':'.large');
  let lastLayout='';
  function rememberHeight(){
   if(splitHeight===null)return;
   try{localStorage.setItem(sizeKey(),String(splitHeight/Math.max(1,editorMain.clientHeight)));}catch{}
  }
  function restoreHeight(){
   if(!editorMain.clientHeight||sizeKey()===lastLayout)return;
   lastLayout=sizeKey();let fraction=0;
   try{fraction=Number(localStorage.getItem(lastLayout));}catch{}
   if(fraction>0&&fraction<1)scaleSplit(fraction*editorMain.clientHeight);
   else{splitHeight=null;for(const k of ['flex','minHeight','maxHeight'])overview.style[k]='';}
  }
  function scaleSplit(h){const total=editorMain.clientHeight-split.offsetHeight-lowerHead.offsetHeight;const min=Math.min(68,Math.max(32,total*.26)),max=Math.max(min,total-Math.min(100,total*.5));splitHeight=Math.max(min,Math.min(max,h));overview.style.flex='0 0 '+splitHeight+'px';overview.style.minHeight=min+'px';overview.style.maxHeight='none';split.setAttribute('aria-valuenow',String(Math.round(splitHeight)));}
  split.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.preventDefault();splitStart={id:e.pointerId,y:e.clientY,h:overview.offsetHeight,at:performance.now()};split.setPointerCapture?.(e.pointerId)});split.addEventListener('pointermove',e=>{if(splitStart?.id===e.pointerId)scaleSplit(splitStart.h+e.clientY-splitStart.y)});for(const type of ['pointerup','pointercancel','lostpointercapture'])split.addEventListener(type,e=>{
   const drag=splitStart;splitStart=null;if(!drag)return;
   if(type==='pointerup'&&Math.abs(e.clientY-drag.y)<5&&performance.now()-drag.at<320){
    if(performance.now()-lastSplitTap<340){lastSplitTap=-Infinity;transportOptions.click();}
    else lastSplitTap=performance.now();
   }else rememberHeight();
  });
  let lastSplitTap=-Infinity;split.title='Arrastra para ajustar o pulsa dos veces para ocultar las pistas';split.addEventListener('keydown',e=>{if(!['ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();scaleSplit(overview.offsetHeight+(e.key==='ArrowDown'?20:-20));rememberHeight();});
  const overviewResize=typeof ResizeObserver==='function'?new ResizeObserver(()=>{if(closed)return;const next=compactRuler()?26:32;if(RULER!==next){const delta=next-RULER;RULER=next;const sx=grid.scrollLeft,sy=grid.scrollTop;drawRoll();grid.scrollLeft=sx;grid.scrollTop=sy+delta;}restoreHeight();if(splitHeight!==null)scaleSplit(splitHeight);buildOverview();syncQuick();}):null;overviewResize?.observe(editorMain);
 
 dlg.classList.add('pse-workspace','pse-reference-editor');
 const topbar=n('div','','pse-workspace-top'),tempoQuick=button('♩',()=>openTempo(),'pse-tempo-quick'),transportOptions=editorIcon(button('Pistas',()=>{const hide=!overview.hidden;overview.hidden=split.hidden=hide;transportOptions.setAttribute('aria-pressed',String(hide));dlg.classList.toggle('pse-folded',hide);transportOptions.title=hide?'Mostrar pistas':'Ocultar pistas';if(!hide){requestAnimationFrame(()=>{buildOverview();updateOverviewCursor();syncQuick();});}},'pse-transport-options'),'view','Mostrar u ocultar pistas',{iconOnly:true}),loopBtn=editorIcon(button('Repetir',()=>{loopPlayback=!loopPlayback;loopBtn.setAttribute('aria-pressed',String(loopPlayback));},'pse-loop-btn'),'repeat','Repetir reproducción',{iconOnly:true});transportOptions.setAttribute('aria-pressed','false');transportOptions.querySelector('svg')?.replaceChildren(s('path',{d:'M4 7h16M4 12h16M4 17h16',fill:'none',stroke:'currentColor','stroke-width':2,'stroke-linecap':'round'}));loopBtn.setAttribute('aria-pressed','false');let loopPlayback=false;const mixerBtn=editorIcon(button('Mezclador',()=>root.PracticaSongMix.show({host:dlg,rows:rowsNow(),mix:mixState,get:rowMix,preview:previewMix,update:refreshMix,play:()=>transportPlayBtn.click(),playing:()=>transportPlaying||transportPending}),'pse-open-mix'),'sliders192','Mezclador',{iconOnly:true});
 topbar.append(navGroup,quick,tempoQuick,loopBtn,mixerBtn,transportOptions);const showInspector=editorIcon(button('Editar',()=>{advanced.open=false;side.open=!side.open;},'pse-inspector-toggle'),'properties','Editar selección',{caption:'Editar'});const trackZoomTools=n('div','','pse-roll-advanced-actions');trackZoomTools.append(button('Ampliar pistas',()=>{zoomTracks(1.35);advanced.open=false;}),button('Reducir pistas',()=>{zoomTracks(1/1.35);advanced.open=false;}),button('Restablecer zoom de pistas',()=>{resetOverview();advanced.open=false;}));advancedContent.append(toolSection('Zoom de pistas',trackZoomTools));advancedActions.append(showInspector,recordButton,button('Seleccionar varios compases',()=>{advanced.open=false;toggleMeasureRange();},'pse-range-menu'));
 const toolsDock=n('div','','pse-workspace-dock');toolsDock.append(primary,advanced);
 const help=n('details','','pse-editor-help');help.append(n('summary','Cómo editar'),n('p','Desliza la vista de pistas con un dedo y pellizca para ampliar o reducir sus compases. En el piano roll, desliza con dos dedos para recorrerlo. Activa Seleccionar y arrastra un dedo para marcar varias notas. Toca un espacio vacío para deseleccionar. Arrastra las barras para cambiar su posición, los bordes para su duración y pellizca en horizontal para ampliar el tiempo, vertical para la altura o diagonal para ambos. Doble toque o doble clic en una celda añade una nota; las notas de igual ataque y duración forman un acorde y los ritmos distintos se añaden en otra voz. Usa Cambios para insertar la clave o el tempo en el punto marcado y el compás desde su comienzo; mantén pulsada una barra para abrir sus opciones, o haz clic derecho para eliminarla en ordenador. '+(mono?'Se edita la altura escrita de una sola voz. ':'Selecciona una barra y pulsa Derecha o Izquierda para cambiarla de mano. ')+'Las figuras vinculadas se conservan protegidas.','pse-copy'));sideBody.append(n('p','Instrumento: '+(workspace?.name||partLabel||(mono?'Melodía':'Piano')),'pse-copy'),inspector);advancedContent.append(toolSection('Propiedades musicales',structure),toolSection('Grupos irregulares',tupletBox),toolSection('Título',titleLabel),toolSection('Ayuda',help),toolSection('Entrada manual (opcional)',addBox));
 const footRow=n('div','','pse-footer-row'),save=button(saveLabel,async()=>{if(busy)return;try{busy=true;dlg.dataset.saving='true';save.disabled=true;const x=finalXml();if(onSave)await onSave({xml:x,title:titleInput.value.trim(),nativeCopy:originalMscz?await nativeSession?.edited(serialize(score),titleInput.value.trim()):null,measures:score.measures.length,piano:!mono,monoRoll:mono,omrReviewed:reviewMode});dirty=false;updateSaveStatus();if(keepOpenAfterSave&&!reviewMode&&(!partDraft||workspace)){await draftHandle?.saved();lastCheckpoint=null;setStatus('Guardado correctamente.');root.PracticaEditorRecovery?.savedNotice(dlg);}else{await draftHandle?.clear();dlg.close('saved')}}catch(e){setStatus(e.message,true)}finally{busy=false;delete dlg.dataset.saving;save.disabled=typeof onSave!=='function'||reviewRows().length>0;}},'pse-primary');save.disabled=typeof onSave!=='function';
 const exportBox=n('details','','pse-exports'),exportRow=n('div','','pse-export-row');exportBox.append(editorIcon(n('summary'),'export','Exportar partitura',{caption:'Exportar'}),exportRow);
 const download=(data,ext,type)=>{const u=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type})),a=n('a','','',{href:u,download:(titleInput.value.trim()||'Partitura').replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').slice(0,90)+ext});document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),20000)};
 exportRow.append(button('MusicXML',async()=>{try{if(workspace){await workspace.exportDocument('xml');return;}download(root.PracticaWrittenHarmony?.stripAutoPedal(finalXml())||finalXml(),'.musicxml','application/vnd.recordare.musicxml+xml')}catch(e){setStatus(e.message,true)}}));
 async function exportScore(type){
  if(busy)return;
  try{
   busy=true;dlg.dataset.saving='true';setStatus('Preparando la partitura…');
   if(workspace){await workspace.exportDocument(type);return;}
   const source=finalXml(),final=root.PracticaWrittenHarmony?.stripAutoPedal(source)||source,title=titleInput.value.trim();
   const data=nativeSession?await nativeSession.exportFile(type,originalMscz?serialize(score):null,title,final,onExportNative,setStatus):await onExportNative({xml:final,title});
   if(data)download(data,'.'+type,type==='pdf'?'application/pdf':'application/octet-stream');
  }catch(e){setStatus(e.message,true);}finally{busy=false;delete dlg.dataset.saving;}
 }
 if(onExportNative||workspace?.canExportNative){
  exportRow.append(button('MuseScore (.mscz)',()=>exportScore('mscz')));
  if(nativeSession&&root.PulsoEngrave?.exportDraft)exportRow.append(button('PDF',()=>exportScore('pdf')));
 }
 if(onExportHtml||workspace?.canExportHtml)exportRow.append(button('HTML',async()=>{try{if(workspace){await workspace.exportDocument('html');return;}await onExportHtml({xml:finalXml(),title:titleInput.value.trim()})}catch(e){setStatus(e.message,true)}}));
 if(!partDraft||workspace)footRow.append(exportBox);if(typeof onSaveFile==='function'){const disk=button('Guardar archivo…',async()=>{if(busy)return;try{busy=true;disk.disabled=true;const result=await onSaveFile({xml:root.PracticaWrittenHarmony?.stripAutoPedal(finalXml())||finalXml(),title:titleInput.value.trim()});if(result?.status==='cancelled')return;if(['saved','downloaded'].includes(result?.status)){dirty=false;setStatus(result.message||'Archivo guardado.');}else if(result?.status==='shared')setStatus(result.message||'Archivo compartido.');else if(result?.message)setStatus(result.message,true);}catch(e){setStatus(e.message,true)}finally{busy=false;disk.disabled=false}},'pse-save-file');editorIcon(disk,'save','Guardar archivo',{caption:'Guardar archivo…',compact:'Archivo'});footRow.append(disk);}save.setAttribute('aria-label',saveLabel);save.title=saveLabel;save.textContent=partDraft&&!workspace?'Aplicar':'Guardar';editorIcon(save,'save',saveLabel,{caption:partDraft&&!workspace?'Aplicar':'Guardar'});save.querySelector('svg')?.replaceChildren(s('path',{d:'m5 12 4 4L19 6',fill:'none',stroke:'currentColor','stroke-width':2,'stroke-linecap':'round','stroke-linejoin':'round'}));head.append(save);
 if(!reviewMode&&(!partDraft||workspace)&&typeof onSave==='function'&&(!workspace||workspace.unfoldCopy))footRow.prepend(button('Desplegar repeticiones…',openUnfoldCopy,'pse-unfold-copy'));
 if(!reviewMode&&(!partDraft||workspace)&&typeof onSave==='function'&&(!workspace||workspace.saveAs)){const saveCopy=button('Guardar como…',async()=>{if(busy)return;const supplied=root.prompt('Nombre de la nueva partitura',titleInput.value.trim()+' (copia)');if(supplied===null)return;const title=supplied.trim();if(!title){setStatus('Escribe un nombre para la copia.',true);return;}try{busy=true;dlg.dataset.saving='true';advanced.open=false;if(workspace)await workspace.saveAs(title);else{const d=parseDoc(finalXml()),r=d.documentElement,t=one(r,'movement-title')||one(one(r,'work'),'work-title');if(t)t.textContent=title;else{const name=make(r,'movement-title',title);r.insertBefore(name,kids(r).find(z=>['identification','defaults','credit','part-list','part'].includes(z.localName))||null);}const x=new XMLSerializer().serializeToString(d);await onSave({xml:x,title,nativeCopy:originalMscz?await nativeSession?.edited(serialize(score),title):null,measures:score.measures.length,piano:!mono,monoRoll:mono,saveAs:true});}setStatus('Copia guardada correctamente.');}catch(e){setStatus(e.message,true);}finally{busy=false;delete dlg.dataset.saving;}},'pse-save-copy');footRow.prepend(saveCopy);}
 const filePanel=()=>{
  const panel=editorPanel('Archivo'),titleParent=titleLabel.parentElement;
  panel.body.append(titleLabel,footRow);
  panel.body.addEventListener('click',e=>{if(e.target.closest('button'))panel.body.parentElement.close();},true);
  panel.show();panel.body.parentElement.addEventListener('close',()=>{titleParent?.append(titleLabel);},{once:true});
 };
 headerText.tabIndex=0;headerText.classList.add('pse-file-menu');headerText.setAttribute('role','button');headerText.setAttribute('aria-label','Archivo y título');
 headerText.onclick=filePanel;headerText.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();filePanel();}};
 titleLabel.parentElement.hidden=true;
 const transfers=n('div','','pse-transfer');
 if(!reviewMode&&(workspace||!mono)){
  transfers.append(button('Mover a pista…',()=>{advanced.open=false;sendNotes(false);}),button('Copiar a pista…',()=>{advanced.open=false;sendNotes(true);}));
  advancedContent.insertBefore(transfers,closeTools.nextSibling);
 }
 // Keep the command instances and their state when changing context.
 const contextRepeat=button('Repetir',repeatNotes,'pse-context-repeat');
 contextRepeat.title='Repetir nota, acorde o selección';contextRepeat.setAttribute('aria-label',contextRepeat.title);
 loopBtn.title='Bucle de reproducción';loopBtn.setAttribute('aria-label',loopBtn.title);
 transportOptions.title='Mostrar u ocultar pistas';
 advancedSummary.setAttribute('aria-label','Herramientas del editor');
 const prefs=n('div','','pse-roll-advanced-actions');
 prefs.append(help);advancedContent.append(toolSection('Preferencias',prefs));
 const groups=new Map();
 for(const section of advancedContent.querySelectorAll(':scope > .pse-tool-section')){
  const heading=section.querySelector('h3');if(!heading||section.hidden)continue;
  const label=heading.textContent;
  if(label==='Ayuda'){section.remove();continue;}
  if(label==='Selección de notas'||label==='Repetir'){section.remove();continue;}
  const name=({'Vista y zoom':'Vista','Zoom de pistas':'Vista','Entrada manual (opcional)':'Escritura','Grupos irregulares':'Escritura','Rejilla y grupos irregulares':'Escritura','Propiedades musicales':'Partitura','Arcade':'Partitura'})[label]||label;
  if(groups.has(name)){groups.get(name).append(section);heading.hidden=true;continue;}
  const details=n('details','','pse-tool-group'),summary=n('summary',name);groups.set(name,details);
  section.replaceWith(details);details.append(summary,section);heading.hidden=true;
 }
 const footToggle=button('Información inferior',()=>{
  dlg.classList.toggle('pse-hide-info');syncFootPreference();
  try{localStorage.setItem('practica.editor.hideInfo',String(dlg.classList.contains('pse-hide-info')));}catch{}
 });
 function syncFootPreference(){footToggle.setAttribute('aria-pressed',String(!dlg.classList.contains('pse-hide-info')));}
 try{dlg.classList.toggle('pse-hide-info',localStorage.getItem('practica.editor.hideInfo')==='true');}catch{}
 const listenSwitch=button('Escuchar notas al editar',()=>{preview.toggle();listenSwitch.setAttribute('aria-pressed',String(preview.enabled));});
 listenSwitch.setAttribute('aria-pressed',String(preview.enabled));
 syncFootPreference();prefs.prepend(footToggle,listenSwitch);
 groups.get('Vista').append(button('Alternar edición a pantalla completa',()=>{advanced.open=false;transportOptions.click();}));
 function excerpt(range){
  const spans=editorTimeline().measures;
  if(range){const a=spans[range[0]],b=spans[range[1]];return {start:a.start,end:b.start+b.length};}
  const keys=new Set();let start=Infinity,end=0,lo=108,hi=21;
  for(const {m,e} of selectedEvents())if(!e.rest){
   const t=spans[m.index].start+e.at/m.div;
   keys.add(m.index+':'+e.index);lo=Math.min(lo,e.midi);hi=Math.max(hi,e.midi);
   start=Math.min(start,t);end=Math.max(end,t+e.duration/m.div);
  }
  return keys.size?{start,end,keys,lo,hi}:null;
 }
 function auditionSelection(range){
  const part=excerpt(range);if(!part)return;
  advanced.open=false;pauseTransport({clear:true,announce:false});fragment=part;transportBeat=part.start;playTransport();
 }
 function fitSelection(){
  const part=excerpt();if(!part)return;
  const {start,end,lo,hi}=part,w=grid.clientWidth-KEY_WIDTH,h=grid.clientHeight-RULER;
  advanced.open=false;
  resizeRoll({x:zoom*w/pxBeat()/(end-start+.75),y:pitchZoom*h/rowHeight()/(hi-lo+4)},KEY_WIDTH+w/2,RULER+h/2,{beat:(start+end)/2,pitch:108.5-(lo+hi)/2});
 }
 function similar(){
  const first=selectedEvents().find(x=>!x.e.rest);if(!first)return;
  advanced.open=false;
  const panel=editorPanel('Seleccionar similares'),{m,e}=first;
  const [a,b]=measureRange||[0,score.measures.length-1];
  panel.body.append(n('p','Pista actual · compases '+(a+1)+'–'+(b+1)));
  function choose(label,test){panel.action(label,()=>{
   selection.clear();
   for(const bar of score.measures.slice(a,b+1))for(const note of bar.notes)if(!note.rest&&canEditNote(note)&&test(note,bar))selection.add(bar.index+':'+note.index);
   multi=true;retainedSelection=false;selected=-1;selectionButton.setAttribute('aria-pressed','true');grid.classList.add('pse-roll-select-active');render(true);
   setStatus(selection.size+' notas seleccionadas.');
  });}
  choose('Misma altura',x=>x.midi===e.midi);
  choose('Misma duración',(x,bar)=>x.duration*m.div===e.duration*bar.div);
  choose('Misma voz',x=>x.voice===e.voice&&x.staff===e.staff);
  if(!mono)choose('Misma mano',x=>x.staff===e.staff);
  panel.show();
 }
 function editExpression(){
  advanced.open=false;
  const rows=selectedEvents().filter(x=>!x.e.rest);if(!rows.length)return;
  const spans=editorTimeline().measures;
  for(const x of rows)x.t=spans[x.m.index].start+x.e.at/x.m.div;
  rows.sort((a,b)=>a.t-b.t);
  const panel=editorPanel('Intensidad y ritmo'),span=rows.at(-1).t-rows[0].t;
  function slider(text,note){
   const label=n('label'),input=n('input','','',{type:'range',min:1,max:127,'aria-label':text});
   input.value=Math.round(Number(note.node.getAttribute('dynamics'))*.9)||88;
   input.oninput=()=>label.textContent=text+' · '+input.value;input.oninput();panel.body.append(label,input);return input;
  }
  const first=slider(span?'Inicial':'Intensidad MIDI',rows[0].e),last=span?slider('Final',rows.at(-1).e):first;
  if(span)panel.body.append(n('small','Sube el valor final para un crescendo o bájalo para un diminuendo.'));
  function apply(ramp){mutate(()=>{
   for(const {e,t} of rows){
    const value=Math.round(+first.value+(ramp?(last.value-first.value)*(t-rows[0].t)/span:0));
    e.node.setAttribute('dynamics',String(Math.round(value*1000/9)/100));
   }
  },{keepSelection:true});}
  panel.action('Intensidad uniforme',()=>apply(false));
  if(span)panel.action('Aplicar gradación',()=>apply(true));
  panel.body.append(n('strong','Cuantizar inicios · conservar duración'));
  for(const [label,step] of [['Negra',1],['Corchea',.5],['Semicorchea',.25]])panel.action(label,()=>mutate(()=>{
   const seen=new Set(),bars=new Set();
   for(const {m,e} of rows){
    if(seen.has(e.group))continue;seen.add(e.group);
    const unit=m.div*step;if(!Number.isInteger(unit))throw Error('Esta subdivisión supera la resolución del compás.');
    const at=Math.round(e.at/unit)*unit;if(at===e.at)continue;
    if(e.group.members.some(x=>x.ties.length||x.lock||!rows.some(r=>r.e===x)))throw Error('Selecciona acordes completos sin ligaduras.');
    relocate(m,e,at);bars.add(m.index);
   }
   const next=reparse(serialize(score));for(const bar of bars)fixAccidentals(next,bar);
   score=next;selected=-1;
  }));
  panel.show();
 }
 const saveExercise=workspace?.exercise||(!partDraft&&onSave&&root.PracticaEditorWorkspace?.saveExercise?((title,a,b)=>root.PracticaEditorWorkspace.saveExercise(serialize(score),title,a,b,onSave)):null);
 const practiceCopy=workspace?.practice||practice;
 async function exercise(range){
  if(!saveExercise||busy)return;
  advanced.open=false;
  const [a,b]=range,t=root.prompt('Ejercicio independiente · todas las pistas, sin repeticiones',titleInput.value.trim()+' · cc. '+(a+1)+'–'+(b+1))?.trim();
  if(!t)return;
  busy=true;dlg.dataset.saving='true';pauseTransport({clear:true,announce:false});
  try{
   const piece=await saveExercise(t,a,b);
   setStatus('Ejercicio guardado en el repertorio. Se conserva la obra completa.');
   if(piece?.id&&practiceCopy&&!dirty&&!workspace?.dirty()){
    const panel=editorPanel('Ejercicio guardado');
    panel.action('Cerrar editor y practicar',()=>{practiceCopy(piece);requestClose();});panel.show();
   }
  }catch(e){setStatus(e.message,true);}finally{busy=false;delete dlg.dataset.saving;}
 }
 function exerciseSelection(){
  const indices=selectedEvents().filter(x=>!x.e.rest).map(x=>x.m.index);
  if(indices.length)exercise([Math.min(...indices),Math.max(...indices)]);
 }
 const noteActions=n('div','','pse-roll-advanced-actions pse-selected-actions');
 if(!reviewMode)noteActions.append(button('Intensidad y ritmo…',editExpression));
 noteActions.append(button('Similares…',similar),button('Encuadrar · F',fitSelection),button('Escuchar selección',()=>auditionSelection()));
 if(saveExercise&&!reviewMode){
  noteActions.append(button('Ejercicio por compases…',exerciseSelection));
  measureTools.insertBefore(button('Ejercicio…',()=>exercise(measureRange)),directCancel);
 }
 measureTools.insertBefore(button('Escuchar',()=>auditionSelection(measureRange)),directCancel);
 if(allTracksButton)groups.get('Vista')?.append(allTracksButton);
 if(!reviewMode)groups.get('Escritura')?.append(recordButton);
 // Stable tool destinations. Move the original controls, so each action keeps
 // the same validation, keyboard handling and undo history in every layout.
 dlg.classList.add('pse-192');
 function tool(icon,label,fn,caption='',cls=''){
  return editorIcon(button(label,fn,cls),icon,label,{caption,iconOnly:!caption});
 }
 const pageNames=new Map([['Partitura','Configuración de la partitura'],['Vista','Visualización'],['Preferencias','Preferencias de edición'],['Escritura','Opciones avanzadas'],['Ayuda','Ayuda y atajos']]);
 const helpGroup=n('details','','pse-tool-group');helpGroup.append(n('summary','Ayuda'),help);groups.set('Ayuda',helpGroup);
 const pages=n('div','','pse-pages'),pageHead=n('div','','pse-page-head'),pageName=n('strong','Herramientas del editor');
 const backPage=tool('back','Volver a herramientas',()=>showPage(null));
 editorIcon(closeTools,'cross192','Cerrar herramientas',{iconOnly:true});
 pageHead.append(backPage,pageName,closeTools);
 const pageIcons=['note','eye192','sliders192','grid192','help192'];
 for(const [key,label] of pageNames){
  const g=groups.get(key);if(!g)continue;
  const entry=tool(pageIcons.shift(),label,()=>showPage(key),label,'pse-page-entry');
  entry.append(n('span','›','pse-chevron',{'aria-hidden':'true'}));
  pages.append(entry);
 }
 advancedContent.replaceChildren(pageHead,pages,...[...pageNames.keys()].map(k=>groups.get(k)).filter(Boolean));
 advanced.addEventListener('click',e=>{if(e.target===advanced){e.preventDefault();advanced.open=false;}});
 advancedContent.setAttribute('role','region');advancedContent.setAttribute('aria-label','Herramientas del editor');
 let openedPage=null;
 function showPage(key){
  openedPage=key;pages.hidden=!!key;backPage.hidden=!key;
  pageName.textContent=pageNames.get(key)||'Herramientas del editor';
  for(const [k,g] of groups){g.hidden=k!==key;g.open=k===key;}
  if(key==='Ayuda')help.open=true;
  advancedContent.scrollTop=0;
  if(advanced.open)(key?backPage:pages.firstElementChild)?.focus({preventScroll:true});
 }
 function goTools(key){advanced.open=true;showPage(key);}
 showPage(null);
 advanced.addEventListener('toggle',()=>{
  if(!advanced.open)showPage(null);
  else if(!openedPage)showPage(null);
 });
 function dismissTools(e){if(advanced.open&&!advanced.contains(e.target)&&!tempoQuick.contains(e.target)){e.stopPropagation();e.preventDefault();advanced.open=false;}}
 dlg.addEventListener('pointerdown',dismissTools,true);
 tempoQuick.setAttribute('aria-haspopup','dialog');
 const arcadeButton=advancedActions.querySelector('.pse-track-arcade');
 if(arcadeButton){arcadeButton.textContent='Editar melodía Arcade…';footRow.append(arcadeButton);}
 if(guideTools.isConnected||guideTools.parentElement)footRow.append(guideTools);
 const generalView=groups.get('Vista');
 const duplicateView=[...generalView.querySelectorAll('button')].find(b=>b.textContent.includes('Alternar edición a pantalla completa'));duplicateView?.remove();
 const writing=groups.get('Escritura');
 gridValue.classList.add('pse-automatic-value');writing.append(gridValue);
 const scaleActions=n('div','','pse-roll-advanced-actions');
 for(const [label,ratio] of [['Rejilla más fina',1.8],['Rejilla más amplia',1/1.8]])scaleActions.append(button(label,()=>resizeRoll({x:zoom*ratio,y:pitchZoom},grid.clientWidth/2,grid.clientHeight/2)));
 writing.append(scaleActions);
 prefs.append(durationSetting);
 writing.append(n('p','Para cambiar la subdivisión, amplía o reduce el piano roll. La rejilla se adapta al zoom.','pse-copy'));
 help.append(n('p','Espacio · reproducir o pausar. R · repetir. F · encuadrar. Mayús + clic · ampliar selección. Ctrl o ⌘ + A · pista completa. Ctrl o ⌘ + S · guardar. Esc · volver.','pse-copy'));
 function transposePanel(){
  const p=editorPanel('Transportar'),events=selectedEvents().filter(x=>!x.e.rest);if(!events.length)return;
  const previewPitch=n('output'),amount=n('input','','',{type:'range',min:-24,max:24,step:1,value:0,'aria-label':'Semitonos'});
  const refresh=()=>{const delta=Number(amount.value);previewPitch.textContent=(delta>0?'+':'')+delta+' semitonos';};
  amount.oninput=refresh;refresh();p.body.append(previewPitch,amount);
  const audition=button('Escuchar resultado',()=>listen(events[0].e,events[0].m.index,+amount.value));
  p.body.append(audition);p.action('Transportar selección',()=>{if(+amount.value)transposeSelection(+amount.value);});
  for(const [label,d] of [['Subir un semitono',1],['Bajar un semitono',-1],['Subir una octava',12],['Bajar una octava',-12]])p.action(label,()=>transposeSelection(d));
  p.show();
 }
 function intervalPanel(){
  if(mono&&!polyStaff||!selectedEvents().some(x=>!x.e.rest))return;
  const p=editorPanel('Añadir intervalo'),dir=n('div','','pse-interval-direction',{'role':'group','aria-label':'Dirección del intervalo'}),caption=n('p','Añadir notas simultáneas sin cambiar las originales.','pse-copy'),mode=n('div','','pse-interval-direction',{'role':'group','aria-label':'Tipo de intervalo'}),wheels=n('div','','pse-interval-wheels'),semi=n('label','Número de semitonos','pse-interval-semitones'),amount=n('input','','',{type:'number',inputmode:'numeric',min:1,max:87,step:1,value:1,'aria-label':'Número de semitonos'}),preview=n('output','','pse-interval-preview',{'aria-live':'polite'}),warning=n('p','','pse-interval-warning',{'role':'status'});
  let direction=1,degree=2,quality='M',bySemitones=false;
  semi.append(amount);semi.hidden=true;
  const refresh=()=>{
   up.setAttribute('aria-pressed',String(direction===1));down.setAttribute('aria-pressed',String(direction===-1));
   named.setAttribute('aria-pressed',String(!bySemitones));chromatic.setAttribute('aria-pressed',String(bySemitones));
   wheels.hidden=bySemitones;semi.hidden=!bySemitones;
   const interval=resolveAddInterval(bySemitones?Number(amount.value):degree+quality);
   preview.textContent=interval?interval[1]+(bySemitones?'':' · '+interval[3]+' '+(interval[3]===1?'semitono':'semitonos')):'Indica entre 1 y 87 semitonos.';
   warning.textContent=interval&&!interval[3]?'La segunda disminuida equivale a un unísono; no añade otra nota.':'';
   apply.disabled=!interval||!interval[3];
  };
  const up=button('↑ Ascendente',()=>{direction=1;refresh();}),down=button('↓ Descendente',()=>{direction=-1;refresh();});dir.append(up,down);
  const named=button('Por intervalo',()=>{bySemitones=false;refresh();sizeWheel.align();qualityWheel.align();}),chromatic=button('Por semitonos',()=>{bySemitones=true;refresh();});mode.append(named,chromatic);
  // Same centered row geometry and scroll snapping as the meter wheels, with
  // mouse/touch scrolling and keyboard navigation. Each option can be clicked.
  function wheel(label,onChange){
   const col=n('div','','pse-interval-wheel-column'),heading=n('span',label),list=n('div','','pse-interval-wheel',{role:'listbox','aria-label':label,tabindex:'0'});col.append(heading,list);
   let entries=[],current=0,frame=0,programmatic=false;
   function mark(index,notify=true){
    if(index<0||index>=entries.length)return;const changed=index!==current;current=index;
    [...list.children].forEach((row,i)=>row.setAttribute('aria-selected',String(i===current)));
    list.setAttribute('aria-activedescendant',list.children[current].id);if(changed&&notify)onChange(entries[current][0]);
   }
   function align(){if(!list.clientHeight)return;programmatic=true;list.scrollTop=current*36;requestAnimationFrame(()=>{programmatic=false;});}
   function select(index){mark(Math.max(0,Math.min(entries.length-1,index)));align();}
   list.addEventListener('scroll',()=>{if(programmatic||!list.clientHeight)return;cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>mark(Math.round(list.scrollTop/36)));},{passive:true});
   list.addEventListener('keydown',e=>{const target={ArrowUp:current-1,ArrowDown:current+1,PageUp:current-3,PageDown:current+3,Home:0,End:entries.length-1}[e.key];if(target===undefined)return;e.preventDefault();e.stopPropagation();select(target);});
   function set(values,value){
    entries=values;current=Math.max(0,entries.findIndex(x=>x[0]===value));list.replaceChildren(...entries.map(([key,text],i)=>{const row=n('div',text,'pse-interval-wheel-row',{role:'option',id:'pse-interval-'+label.toLowerCase()+'-'+i});row.addEventListener('click',()=>select(i));return row;}));
    mark(current,false);align();
   }
   return {col,set,align};
  }
  function qualities(){const values=ADD_INTERVALS.filter(x=>x[2]===degree).map(x=>[x[0].slice(-1),INTERVAL_QUALITIES[x[0].slice(-1)]]);if(!values.some(v=>v[0]===quality))quality=values.some(v=>v[0]==='P')?'P':'M';qualityWheel.set(values,quality);}
  const sizeWheel=wheel('Intervalo',v=>{degree=v;qualities();refresh();}),qualityWheel=wheel('Calidad',v=>{quality=v;refresh();});
  wheels.append(sizeWheel.col,qualityWheel.col);sizeWheel.set(Array.from({length:9},(_,i)=>[i+2,INTERVAL_DEGREES[i+1]]),degree);qualities();
  amount.addEventListener('input',refresh);
  p.body.append(caption,dir,mode,wheels,semi,preview,warning);
  p.action('Añadir',()=>addSelectionInterval(direction,bySemitones?Number(amount.value):degree+quality));const apply=p.body.lastElementChild;refresh();p.show();sizeWheel.align();qualityWheel.align();
 }
 const transposeBtn=tool('transpose192','Transportar',transposePanel,'Transportar','pse-transpose'),intervalBtn=tool('interval192','Añadir intervalo',intervalPanel,'Añadir intervalo','pse-add-interval');
 const hearBtn=tool('audition192','Escuchar selección',()=>auditionSelection(),'Escuchar','pse-audition');
 const handBtn=tool('hands192','Manos y selección',()=>{
  const p=editorPanel('Manos y selección');
  if(!mono){
   p.action('Derecha',()=>selectEditHand(1));p.action('Izquierda',()=>selectEditHand(2));
   p.action('Ambas manos',()=>{if(editableHands.size!==2)selectEditHand(addStaff===1?2:1,true);});
   p.action('Seleccionar mano en este compás',()=>selectHand.click());
  }
  p.action('Seleccionar compás',()=>selectMeasure.click());p.action('Seleccionar pista completa',selectWholeTrack);p.show();
 },mono?'Selección':'Manos','pse-hands');
 const gridBtn=tool('grid192','Rejilla y escritura',()=>goTools('Escritura'),'Rejilla','pse-grid-open');
 const closeSel=tool('cross192','Deseleccionar notas',()=>{
  multi=retainedSelection=false;selection.clear();selected=-1;selectionLoss=null;side.open=false;render(true);
 },'','pse-clear-notes');
 const lastRepeat=tool('repeat192','Repetir última nota o acorde',repeatNotes,'Repetir','pse-last-repeat');
 const inspectorHead=side.querySelector('summary');inspectorHead.textContent='Inspector';inspectorHead.append(n('span','×','pse-dismiss-inspector'));
 inspectorHead.setAttribute('aria-label','Cerrar inspector');
 editorIcon(showInspector,'sliders192','Inspector de selección',{caption:'Inspector'});
 const velocityEdit=n('div','','pse-velocity-edit'),intensityLabel=n('label','Intensidad MIDI'),velocityInput=n('input','','',{type:'range',min:1,max:127,'aria-label':'Intensidad de la selección'});
 const velocityValue=e=>e.node.hasAttribute('dynamics')?clamp(Math.round(Number(e.node.getAttribute('dynamics'))*.9)||1,1,127):88;
 function velocitySet(events,value){
  if(!events.length||busy||reviewMode)return;
  mutate(()=>{for(const {e} of events)e.node.setAttribute('dynamics',String(Math.round(value*1000/9)/100));},{keepSelection:true});
 }
 velocityInput.oninput=()=>intensityLabel.textContent='Intensidad · '+velocityInput.value;
 velocityInput.onchange=()=>velocitySet(selectedEvents().filter(x=>!x.e.rest),+velocityInput.value);
 velocityEdit.append(intensityLabel,velocityInput);
 const dynamics=n('div','','pse-dynamic-row');
 for(const tone of NOTATION_DYNAMICS)dynamics.append(button(tone,()=>{
  const ev=selectedEvents().filter(x=>!x.e.rest).sort((a,b)=>a.m.index-b.m.index||a.e.at-b.e.at);
  if(ev.length)mutate(()=>applyDynamic(score,ev[0],tone),{keepSelection:true});
 }));
 dynamics.title='Matiz al inicio de la selección';
 const durationBtn=button('Duración…',()=>{
  const {m,e}=selectedEvents()[0]||{};if(!e)return;const p=editorPanel('Duración de la nota');
  for(const d of DURS){const ticks=m.div*Number(d[2]);if(!Number.isInteger(ticks)||ticks<=0||!durationSpec(ticks,m.div))continue;
   p.action(d[3],()=>mutate(()=>relocate(m,e,e.at,ticks),{keepSelection:true}));}
  p.show();
 });
 const inspectorTranspose=button('Transportar…',transposePanel),inspectorInterval=button('Añadir intervalo…',intervalPanel);
 sideBody.append(velocityEdit,dynamics,durationBtn,inspectorTranspose,inspectorInterval,noteActions,transfers);
 side.addEventListener('toggle',()=>showInspector.setAttribute('aria-pressed',String(side.open)));
 showInspector.remove();primary.insertBefore(gridBtn,editButtons);primary.insertBefore(handBtn,editButtons);primary.insertBefore(handNav,editButtons);
 const divideBtn=button('⅓',()=>{const p=editorPanel('Grupos irregulares');
 for(const [ratio,[count,normal]] of Object.entries(TUPLET_RATIOS)){
  const single=selectedEvents().length===1;
  p.action(single?'Dividir la barra en '+count+' notas iguales':'Convertir '+count+' notas en el tiempo de '+normal,()=>quickTuplet(ratio));
 }
 p.action('Elegir las notas y silencios…',()=>{goTools('Escritura');tupletBox.open=true;tupletBox.scrollIntoView({block:'nearest'});});p.show();},'pse-divide');
 divideBtn.title='Grupos irregulares';divideBtn.setAttribute('aria-label',divideBtn.title);primary.insertBefore(divideBtn,editButtons);primary.insertBefore(lastRepeat,editButtons);
 primary.insertBefore(closeSel,editButtons);
 editButtons.replaceChildren(copyButton,cutButton,pasteButton,contextRepeat,transposeBtn,intervalBtn,hearBtn,showInspector,deleteBtn,undoBtn,redoBtn);
 editorIcon(contextRepeat,'repeat192','Repetir nota, acorde o selección',{caption:'Repetir'});
 const staffInspect=tool('sliders192','Inspector de selección',()=>{side.open=!side.open;},'Inspector');
 if(!reviewMode)noteTools.append(staffInspect);
 const staffMore=tool('dots192','Herramientas de partitura',()=>{
  const panel=editorPanel('Herramientas de partitura');
  panel.action('Cambiar tonalidad o compás',()=>openSignatureChanges(signatureTarget()));
  if(root.PracticaNavigationEdit)panel.action('Marcas de navegación',()=>openNavigationMarks(signatureTarget()));
  panel.action('Escuchar selección',()=>auditionSelection(measureRange));
  if(workspace?.exercise||saveExercise)panel.action('Ejercicio por compases…',()=>exercise(measureRange||[mi,mi]));
  panel.action('Archivo',filePanel);panel.show();
 });
 if(!reviewMode)staffPrimary.append(staffMore);
 const rangeMore=tool('dots192','Más acciones de compás',()=>{
  const p=editorPanel('Compases seleccionados');
  p.action('Operaciones de compás…',()=>openMeasureOps(measureRange||[mi,mi]));
  if(root.PracticaNavigationEdit)p.action('Marcas de navegación…',()=>openNavigationMarks(measureRange?.[0]??mi));
  if(saveExercise)p.action('Crear ejercicio independiente…',()=>exercise(measureRange||[mi,mi]));
  p.show();
 });
 for(const b of [...measureTools.children])if(b.textContent==='Ejercicio…')b.remove();else if(b.textContent==='Escuchar')editorIcon(b,'audition192','Escuchar compases',{iconOnly:true});
 measureTools.insertBefore(rangeMore,directCancel);
 const userTools=n('div','','pse-user-tools');
 function userFlag(key,fallback){try{return JSON.parse(root.localStorage.getItem('practica.toolbar.'+key)??'null')??fallback;}catch{return fallback;}}
 function optional(key,label,item,defaultOn=true){
  const l=n('label'),c=n('input','','',{type:'checkbox'});c.checked=userFlag(key,defaultOn);
  const sync=()=>item.classList.toggle('pse-user-hidden',!c.checked);sync();
  c.onchange=()=>{sync();try{root.localStorage.setItem('practica.toolbar.'+key,String(c.checked));}catch{}};
  l.append(c,label);userTools.append(l);
 }
 optional('listen','Escuchar en la barra',hearBtn);optional('repeat','Repetir sin selección',lastRepeat);
 optional('hands','Manos y selección',handBtn);
 prefs.append(n('strong','Accesos de la barra'),userTools);
 // A viewport-sized velocity lane follows the same beat scale as the roll.
 // Collect an entire brush stroke before committing a single undo operation.
 const velocityLane=n('div','','pse-velocity-lane'),surface=n('canvas','','',{role:'img','aria-label':'Intensidad MIDI. Arrastra para dibujar. Para usar el teclado abre el inspector.'}),meter=n('output','MIDI');
 const laneToggle=button('Carril de intensidad MIDI',()=>{setLane(velocityLane.hidden);advanced.open=false;});
 const brushClose=tool('cross192','Ocultar carril de intensidad',()=>setLane(false));
 velocityLane.append(surface,brushClose,meter);grid.after(velocityLane);
 let brush=null,velocityFrame=0;
 function setLane(on){
  velocityLane.hidden=!on;laneToggle.setAttribute('aria-pressed',String(on));
  try{root.localStorage.setItem('practica.toolbar.velocity',String(on));}catch{}
  queueVelocity();
 }
 function queueVelocity(){
  if(velocityLane.hidden||viewMode!=='bars'||velocityFrame||closed)return;
  velocityFrame=requestAnimationFrame(()=>{velocityFrame=0;if(!closed&&!velocityLane.hidden)paintVelocity();});
 }
 function velocityPoints(){
  const step=pxBeat(),t=editorTimeline(),left=grid.scrollLeft,points=[];
  for(const span of t.measures){
   if(span.start*step>left+grid.clientWidth)break;
   if(span.end*step<left)continue;
   const m=span.m;
   for(const e of m.notes){
    if(e.rest||!canEditNote(e)||e.ties.includes('stop'))continue;
    const x=KEY_WIDTH+(span.start+e.at/m.div)*step-left;
    if(x>=KEY_WIDTH-1&&x<grid.clientWidth)points.push({x,e,m});
   }
  }
  return points;
 }
 function paintVelocity(){
  const w=surface.clientWidth,h=surface.clientHeight,dpr=Math.min(2,root.devicePixelRatio||1);if(!w||!h)return;
  const c=surface.getContext('2d');if(!c)return;
  surface.width=Math.round(w*dpr);surface.height=Math.round(h*dpr);c.scale(dpr,dpr);
  c.fillStyle='#8495ae44';c.fillRect(KEY_WIDTH,0,1,h);c.fillRect(KEY_WIDTH,h/2,w,1);
  for(const {x,e,m} of velocityPoints()){
   const value=brush?.changes.get(e)??velocityValue(e),y=h-4-(h-10)*value/127;
   c.fillStyle=(multi?selection.has(m.index+':'+e.index):m.index===mi&&selected===e.index)?'#e78026':e.staff===2?'#965bda':'#3478ed';
   c.fillRect(x+1,y,4,h-3-y);c.beginPath();c.arc(x+3,y,3,0,Math.PI*2);c.fill();
  }
 }
 function stroke(v){
  if(!brush||v.pointerId!==brush.id)return;
  const box=surface.getBoundingClientRect(),x=v.clientX-box.left,y=clamp(Math.round((box.height-4-v.clientY+box.top)*127/(box.height-10)),1,127);
  const a=brush.point||{x,y},radius=Math.min(11,pxBeat()/5);
  for(const pt of brush.points){
   if(pt.x+3<Math.min(a.x,x)-radius||pt.x+3>Math.max(a.x,x)+radius)continue;
   const f=x===a.x?1:clamp((pt.x+3-a.x)/(x-a.x),0,1);
   brush.changes.set(pt.e,Math.round(a.y+(y-a.y)*f));
  }
  meter.textContent=y;brush.point={x,y};queueVelocity();
 }
 surface.onpointerdown=v=>{
  if(brush||busy||reviewMode||v.button!==0)return;
  v.preventDefault();surface.setPointerCapture(v.pointerId);
  brush={id:v.pointerId,score,changes:new Map(),points:velocityPoints()};stroke(v);
 };
 surface.onpointermove=stroke;
 surface.onpointerup=v=>{
  if(!brush||v.pointerId!==brush.id)return;
  stroke(v);const {changes,score:base}=brush;brush=null;
  if(changes.size&&base===score&&!busy)mutate(()=>{
   for(const [e,value] of changes)e.node.setAttribute('dynamics',String(Math.round(value*1000/9)/100));
  },{keepSelection:true});
  meter.textContent='MIDI';queueVelocity();
 };
 surface.onlostpointercapture=surface.onpointercancel=v=>{if(brush?.id===v.pointerId){brush=null;meter.textContent='MIDI';queueVelocity();}};
 grid.addEventListener('scroll',queueVelocity,{passive:true});
 const velocityResize=typeof ResizeObserver==='function'?new ResizeObserver(queueVelocity):null;
 velocityResize?.observe(surface);
 dlg.addEventListener('close',()=>{velocityResize?.disconnect();cancelAnimationFrame(velocityFrame);},{once:true});
 if(!reviewMode)generalView.append(laneToggle);
 setLane(!reviewMode&&userFlag('velocity',false));
 function syncDock(hasNotes,event){
  queueVelocity();
  const picked=hasNotes&&!reviewMode;
  lowerHead.dataset.octaveSelection='false';
  lowerHead.dataset.notes=String(picked);
  closeSel.hidden=!picked;gridBtn.hidden=!!picked;handBtn.classList.toggle("pse-hand-picked",!!picked);handNav.hidden=mono||!picked||reviewMode;divideBtn.hidden=!picked||reviewMode;
  lastRepeat.hidden=!!picked||reviewMode;
  addDirect.hidden=picked;selectionButton.hidden=false;
  cutButton.hidden=copyButton.hidden=!hasNotes&&!event;deleteBtn.hidden=!event&&!hasNotes;
  pasteButton.hidden=!clipboard.length;
  transposeBtn.hidden=hearBtn.hidden=showInspector.hidden=!picked;intervalBtn.hidden=!picked||mono&&!polyStaff;
  showInspector.setAttribute('aria-pressed',String(side.open));
  if(!picked){side.open=false;return;}
  const ev=selectedEvents().filter(x=>!x.e.rest);
  if(!ev.length){side.open=false;return;}
  inspectorTranspose.hidden=viewMode==="bars";inspectorInterval.hidden=viewMode==="bars"||mono&&!polyStaff;
  const value=velocityValue(ev[0].e);
  intensityLabel.textContent='Intensidad · '+(ev.some(x=>velocityValue(x.e)!==value)?'varios valores':value);
  velocityInput.value=value;durationBtn.hidden=ev.length!==1||!!ev[0].e.lock;
  sideBody.querySelector('p').textContent=activeLabel.textContent+' · '+(workspace?.name||localInstrumentName());
 }

 function openUnfoldCopy(){
  if(busy||closed||document.querySelector('.pse-measure-overlay'))return;
  pauseTransport({clear:true,announce:false});advanced.open=false;
  const panel=n('div','','pse-dialog pse-measure-ops pse-unfold-panel',{'aria-label':'Desplegar repeticiones'}),panelHead=n('header','','pse-header'),content=n('main','','pse-body'),error=n('p','','pse-message',{role:'status','aria-live':'polite'});
  let unmount=null,operation=null;const close=()=>{if(operation&&!operation.cancel())return;unmount?.();};
  panelHead.append(n('h2','Desplegar repeticiones'),button('Cerrar',close,'pse-close'));panel.addEventListener('cancel',e=>{e.preventDefault();close();});
  const suffix=' (desplegada)',[label,title]=input('Nombre de la nueva partitura','text',(titleInput.value.trim()||'Partitura').slice(0,90-suffix.length)+suffix,{maxlength:90});
  const section=n('section','','pse-measure-section'),saveNew=button('Crear y guardar copia',()=>{const name=title.value.trim();if(!name){error.textContent='Escribe un nombre para la copia.';error.classList.add('pse-error');title.focus();return;}
   return operation.run('Desplegando repeticiones…',async progress=>{
    busy=true;try{let count;if(workspace)count=await workspace.unfoldCopy(name,progress);else{const api=root.PracticaEditorWorkspace;if(!api?.prepareUnfoldedCopy)throw Error('El editor no dispone de esta operación. Recarga Práctica.');const value=await api.prepareUnfoldedCopy(finalXml(),name,progress);progress('Guardando una copia independiente en el repertorio…');await onSave(value);count=value.measures;}
     unmount?.();setStatus('Copia desplegada guardada · '+count+' compases. Ábrela desde el repertorio. La original sigue intacta.');
    }finally{busy=false;}
   });
  },'pse-primary');
  section.append(n('h3','Una copia editable'),n('p','Se escribirán los compases en el orden de interpretación comprobado por MuseScore, incluidas las repeticiones y los saltos. Se conservarán todas las pistas; no se modificará la partitura original ni el borrador actual.','pse-copy'),label,saveNew);
  content.append(section,error);panel.append(panelHead,content);operation=measureOperationPanel(panel,content,error);unmount=mountMeasurePanel(panel,dlg,close);
 }
 footer.append(n('p',partDraft?'Guarda esta parte en el borrador común. La obra completa no se guarda en el repertorio hasta confirmarla.':'Se guarda como una edición del archivo importado. Tu original no cambia automáticamente.','pse-copy'));footer.classList.add('pse-workspace-footer');lowerHead.append(toolsDock);lowerHead.append(overviewHead);const footStatus=n('span','','pse-editor-foot-status'),footDetail=n('span','','pse-editor-foot-detail');footer.replaceChildren(footStatus,footDetail);dlg.append(head,topbar,body,footer);document.body.append(dlg);
 for(const type of ['pointerdown','click','keydown','beforeinput','input','change'])dlg.addEventListener(type,e=>{if(dlg.dataset.saving==='true'){e.preventDefault();e.stopImmediatePropagation();}},true);dlg.addEventListener('cancel',e=>{e.preventDefault();if(contextMenu)closeContext(true);else requestClose()});dlg.addEventListener('close',()=>{pauseTransport({clear:true,announce:false});document.removeEventListener('visibilitychange',hideTransport);preview.close();try{draftAudio?.close().catch(()=>{});}catch{}recordCleanup?.();overviewResize?.disconnect();wideInspector.removeEventListener?.('change',adaptInspector);closed=true;if(dlg.returnValue!=='arcade-transition')draftHandle?.detach();stopRollAuto();clearHold();if(zoomFrame)cancelAnimationFrame(zoomFrame);if(overviewFrame)cancelAnimationFrame(overviewFrame);overviewPending=null;dlg.remove();if(dlg.returnValue!=='arcade-transition'){try{prior?.focus()}catch{}onClose?.(dlg.returnValue)}});
 function requestClose(){if(!busy&&(!(dirty||workspace?.dirty())||window.confirm('¿Cerrar sin guardar los cambios?'))){draftHandle?.clear();workspace?.discardDraft?.();dlg.close('cancel');}}
 let lastCheckpoint=null;
 function updateSaveStatus(){
  const pending=dirty||workspace?.dirty?.();
  save.classList.toggle('pse-pending',!!pending);
  save.title=pending?'Guardar · cambios pendientes':'Guardar';
  save.setAttribute('aria-label',save.title);
 }
 function checkpointDraft(){updateSaveStatus();if(reviewMode||(!draftHandle&&!workspace?.checkpoint)||(!dirty&&!workspace?.dirty()))return;const title=titleInput.value.trim(),key=[score,title,dirty];if(lastCheckpoint&&key.every((v,i)=>v===lastCheckpoint[i]))return;try{const state={xml:finalXml(true),title,measure:mi,staff:addStaff,view:{zoom,pitchZoom,xBase,left:grid.scrollLeft,top:grid.scrollTop,width:grid.clientWidth}};lastCheckpoint=key;if(workspace?.checkpoint)workspace.checkpoint(state,dirty);else draftHandle.checkpoint(state,v=>{lastCheckpoint=null;setStatus(v,true)});}catch(e){lastCheckpoint=null;setStatus('No se pudo guardar el borrador automático. Exporta una copia.',true);}}
 let statusHideTimer=0;function setStatus(v,error=false){clearTimeout(statusHideTimer);status.textContent=v;status.classList.toggle('pse-error',error);if(v&&!error)statusHideTimer=setTimeout(()=>{if(status.textContent===v)status.textContent=''},2600)}
 function stripDurationMarker(x){if(!x.includes(LAST_INSERT))return x;const d=parseDoc(x);for(const node of d.querySelectorAll('['+LAST_INSERT+']'))node.removeAttribute(LAST_INSERT);return new XMLSerializer().serializeToString(d);}
 function addTrackedNote(m,opts){const i=addNote(m,opts);if(!opts.rest){listen(opts,m.index);for(const node of score.doc.querySelectorAll('['+LAST_INSERT+']'))node.removeAttribute(LAST_INSERT);const node=kids(m.node).filter(a=>a.localName==='note'&&!one(a,'grace'))[i];node?.setAttribute(LAST_INSERT,'1');lastDuration=opts.duration/m.div;}return i;}
 function updateDuration(){const marks=score.measures.flatMap(m=>m.notes.filter(a=>a.node.hasAttribute(LAST_INSERT)).map(a=>({m,a})));if(marks.length){const latest=marks.at(-1);const chain=editorChains().chains.get(latest.a);lastDuration=chain?chain.end-chain.beat:latest.a.duration/latest.m.div;for(const old of marks.slice(0,-1))old.a.node.removeAttribute(LAST_INSERT);}reuseBox.checked=reuseDuration;const figure=Number(reuseDuration&&lastDuration!==null?lastDuration:addFigure),select=figureSelect.querySelector('select');if(![...select.options].some(o=>Number(o.value)===figure)){const custom=n('option',fractionLabel(figure*score.measure(mi).div,score.measure(mi).div)+' tiempos','',{value:figure});custom.dataset.customFigure='true';select.append(custom);}select.value=String(figure);}
 function finalXml(preservePickup=false){if(reviewRows().length)throw Error('Confirma los compases y notas señalados antes de guardar.');const copy=reparse(serialize(score));if(reviewMode)omr.clear(copy.doc);const t=titleInput.value.trim();if(t&&!root.PracticaScoreMetadata?.projectXml){const r=copy.doc.documentElement,movement=one(r,'movement-title'),work=one(r,'work');if(movement)movement.textContent=t;else if(one(work,'work-title'))put(work,'work-title',t);else r.insertBefore(make(r,'movement-title',t),kids(r).find(z=>['identification','defaults','credit','part-list','part'].includes(z.localName))||null);}const raw=stripDurationMarker(serialize(copy)),result=root.PracticaScoreMetadata?.projectXml(raw,{title:t||titleInput.value.trim()||'Partitura'})||raw;return preservePickup||partDraft?result:fillScoreRests(root.PracticaScoreFiles?.finalizePickup?.(result)||result)}
 function mutate(fn,{accidentals=false,key=false,otherMeasure=null,keepSelection=false,regroup=false}={}){pauseTransport({clear:true,announce:false});const previous=serialize(score),oldIndex=selected,oldMi=mi;try{let result=fn(score.measure(mi),score.measure(mi).notes[selected]);let updated=reparse(serialize(score));
 if(regroup&&(!mono||polyStaff)){
  const measure=Number.isInteger(result?.measure)?result.measure:mi,index=Number.isInteger(result?.index)?result.index:selected,event=updated.measure(measure)?.notes[index];
  if(event&&!event.rest){event.node.setAttribute(REGROUP_MARK,'1');const changed=normalizeChordGroups(updated,{includeAll:createdScore(updated),marker:REGROUP_MARK,indices:new Set([measure])});
   if(changed){updated=reparse(serialize(updated));const chosen=updated.measure(measure).notes.find(n=>n.node.hasAttribute(REGROUP_MARK));if(chosen)result={measure,index:chosen.index};}
   for(const node of updated.part.querySelectorAll('['+REGROUP_MARK+']'))node.removeAttribute(REGROUP_MARK);
  }
 }
 if(regroup&&(!mono||polyStaff)){
  const k=result?.measure??mi,e=updated.measure(k)?.notes[result?.index??selected];
  if(e&&!e.rest){
   e.node.setAttribute(REGROUP_MARK,'1');assignVoices(updated.measure(k),e.staff);
   updated=reparse(serialize(updated));const chosen=updated.measure(k).notes.find(n=>n.node.hasAttribute(REGROUP_MARK));
   if(chosen){chosen.node.removeAttribute(REGROUP_MARK);result={measure:k,index:chosen.index};}
  }
 }
 if(accidentals||key){let end=mi;if(key){while(end+1<updated.measures.length&&!updated.measures[end+1].explicitKey)end++;}fixAccidentals(updated,mi,end);if(otherMeasure!=null&&otherMeasure!==mi)fixAccidentals(updated,otherMeasure);updated=reparse(serialize(updated));}const now=serialize(updated);if(now===previous){render();return;}selectionLoss=null;pushHistory(history,{xml:previous,mi:oldMi,selected:oldIndex});future=[];score=updated;if(result&&typeof result==='object'&&Number.isInteger(result.measure)&&Number.isInteger(result.index)){mi=result.measure;selected=result.index;}dirty=true;tupletSelection.clear();if(!keepSelection)selection.clear();setStatus('Cambios listos para guardar.');render()}catch(e){score=reparse(previous);mi=oldMi;selected=oldIndex;setStatus(e.message,true);render();}}
 function restoreEdit(p,caption){selectedPedal=null;pauseTransport({clear:true,announce:false});selection.clear();tupletSelection.clear();score=reparse(p.xml);if(!workspace&&root.PracticaSongMix){const saved=root.PracticaSongMix.read(p.xml,true);mixState.clear();mixState.master=saved.master;for(const [k,v] of saved)mixState.set(k,v)}mi=p.mi;selected=p.selected;dirty=true;setStatus(caption);render();}
 // Keep the full undo action, not one snapshot per note, and bound retained
 // XML memory for large imports (at least the most recent action always kept).
 function pushHistory(stack,value){
  // Share unchanged measure strings. Every entry remains independently
  // restorable when older entries are discarded or a redo branch is lost.
  const prev=stack.at(-1)?.chunks,parts=value.xml.split(/(?=<measure[ >])/);
  const chunks=parts.map((part,i)=>prev?.[i]?.text===part?prev[i]:{text:part});
  stack.push({mi:value.mi,selected:value.selected,chunks,get xml(){return chunks.map(c=>c.text).join('');}});
  const seen=new Set();let chars=0;
  for(let i=stack.length-1;i>=0;i--){
   for(const c of stack[i].chunks)if(!seen.has(c)){seen.add(c);chars+=c.text.length;}
   if(i<stack.length-1&&(chars>8*1024*1024||stack.length-i>60)){stack.splice(0,i+1);break;}
  }
 }
 function snapshot(){return {xml:serialize(score),mi,selected};}
 function undo(){if(restoreLostSelection())return;selectionLoss=null;const p=history.pop();if(!p){workspace?.undo();return;}pushHistory(future,snapshot());restoreEdit(p,'Último cambio deshecho.');}
 function redo(){if(restoreLostSelection(true))return;selectionLoss=null;const p=future.pop();if(!p){workspace?.redo();return;}pushHistory(history,snapshot());restoreEdit(p,'Último cambio rehecho.');}
 function deleteSelected(){const events=selectedEvents(),chains=editorChains().chains,allNotes=new Set(events.flatMap(({e})=>chains.get(e)?.events||[e]));if(!events.length)return;mutate(()=>{const affected=deleteNoteBatch(score,[...allNotes].map(e=>({m:score.measure(e.measure),e})));score=reparse(serialize(score));for(const i of affected)fixAccidentals(score,i);selected=-1;},{});}
 function editorKeys(e){
  if(e.key==='Escape'&&!dlg.querySelector('dialog[open],.pse-measure-overlay')&&(side.open||advanced.open)){
   e.preventDefault();e.stopPropagation();
   if(advanced.open){if(openedPage)showPage(null);else{advanced.open=false;advancedSummary.focus()}}
   else{side.open=false;grid.focus({preventScroll:true});}return;
  }
  if(advanced.open)return;
  if(e.defaultPrevented||busy||closed||e.isComposing||e.target.closest?.('input,textarea,select,[contenteditable=true],.pse-local-panel')||dlg.querySelector('dialog[open],.pse-measure-overlay'))return;
  const key=e.key.toLowerCase(),cmd=e.ctrlKey||e.metaKey;
  if(!cmd&&selectedPedal&&(key==='delete'||key==='backspace')){e.preventDefault();e.stopPropagation();toggleSelectedPedal(selectedPedal);return;}
  if(!cmd&&e.target.closest?.('.pse-pedal-lane'))return;

  function run(fn){e.preventDefault();e.stopPropagation();fn();}
  if(cmd&&!e.altKey&&['c','v','x'].includes(key)){
   if(laneRange)return run(()=>key==='v'?askLanePaste():copyLane(key==='x'));
   if(rangeMode&&measureRange)return run(()=>openMeasureOps([...measureRange],key==='v'?'paste':key==='c'?'copy':'cut'));
   if(key==='x'&&selectedEvents().length)return run(cutNotes);
   if(key==='c'&&selectedEvents().length)return run(copyNotes);
   if(key==='v'&&clipboard.length)return run(pasteNotes);
  }
  if(viewMode==='staff'){
   if(cmd&&key==='s')return run(()=>e.shiftKey?footRow.querySelector('.pse-save-copy')?.click():save.click());
   if(key==='escape'&&!advanced.open)return run(()=>{staffBoundary=repeatStart=null;multi=retainedSelection=false;selection.clear();selected=-1;selectionButton.setAttribute('aria-pressed','false');clearMeasureSelection();render();});
   if(!cmd&&key===' '&&!e.target.closest?.('button,summary,[role=button]'))return run(()=>transportPlayBtn.click());
   return;
  }
  if(cmd&&!e.altKey){
   if(key==='x'&&viewMode==='staff'&&!noteTools.hidden)return run(()=>stemBtn.click());
  if(key==='s')return run(()=>e.shiftKey?footRow.querySelector('.pse-save-copy')?.click():save.click());
   if(key==='a')return run(selectWholeTrack);
   if(key==='d')return run(repeatNotes);
   if(key==='c'&&selectedEvents().length)return run(copyNotes);
   if(key==='v'&&clipboard.length)return run(pasteNotes);
   return;
  }
  if(e.altKey)return;
  if(key==='f'&&!cmd)return run(fitSelection);
  if(key==='r'&&!cmd&&!e.shiftKey){if(e.repeat)return run(()=>{});return run(()=>rangeMode&&measureRange?directRepeat.click():repeatNotes());}
  if(key==='escape'&&!advanced.open&&!contextMenu&&(multi||selected>=0||addMode||measureRange))return run(()=>{
   multi=addMode=retainedSelection=false;selection.clear();selected=-1;selectionButton.setAttribute('aria-pressed','false');
   grid.classList.remove('pse-roll-select-active');clearMeasureSelection();setAddMode();render();
  });
  if(key===' '&&!e.target.closest?.('button,summary'))return run(()=>transportPlayBtn.click());
  if(key==='n')return run(()=>addDirect.click());
  if(key==='s')return run(()=>selectionButton.click());
  if(key==='l')return run(()=>loopBtn.click());
  if(!key.startsWith('arrow')||e.target.closest?.('.pse-pedal-lane,[data-measure-handle]')||!grid.contains(e.target)&&e.target!==dlg)return;
  const events=selectedEvents();if(!events.length)return;
  const {m,e:note}=events[0],pitch=(key==='arrowup'?1:key==='arrowdown'?-1:0)*(e.shiftKey?12:1),dx=key==='arrowleft'?-1:key==='arrowright'?1:0;
  run(()=>{
   if(pitch)return transposeSelection(pitch);
   const beats=dx*gridQuantum(m.div,pxBeat(),m.denom)/m.div;
   if(multi)editBatch({m:m.index,idx:note.index,mode:'move'},beats*pxBeat(),-pitch*rowHeight());
   else editRoll(m.index,note.index,pitch,beats,'move');
   grid.focus({preventScroll:true});
  });
 }
 dlg.addEventListener('keydown',editorKeys,true);
 dlg.addEventListener('keydown',e=>{if(viewMode==='staff'&&e.key==='Enter'&&staffBoundary!==null&&!e.target.matches?.('input,select,textarea,button,[contenteditable=true]')){e.preventDefault();staffSystemBreak();return;}if(e.key==='Escape'&&advanced.open){e.preventDefault();advanced.open=false;return;}if(e.target.matches?.('input,select,textarea,[contenteditable=true]'))return;if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();if(viewMode!=='staff')deleteSelected();}else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?redo():undo();}else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'){e.preventDefault();redo();}});
 // A measure selected in the upper overview must not move that overview.
 // Keep the piano roll where it is unless the chosen measure needs revealing.
 function seekFromOverview(i){
  goto(i,false);if(viewMode!=='bars')return;const span=editorTimeline().measures[mi];if(!span)return;
  const x=span.start*pxBeat(),right=span.end*pxBeat(),left=grid.scrollLeft,available=Math.max(1,grid.clientWidth-KEY_WIDTH);
  if(right<=left||x>=left+available-12)setLinkedScroll(grid,Math.max(0,x-18));
 }
 function goto(i,seek=true){pauseTransport({clear:true,announce:false});mi=Math.max(0,Math.min(score.measures.length-1,i));selected=-1;if(!editAnchor||editAnchor.measure!==mi)selectPoint({measure:mi,tick:0});render();if(seek)seekRoll(mi)}
 function seekReview(r){if(!r)return;mi=r.measureIndex;selected=r.notes[0]?.index||0;render();seekRoll(mi);const e=score.measure(mi).notes[selected];if(e&&!e.rest)grid.scrollTop=Math.max(0,pitchY(e.midi)+rowHeight()/2-grid.clientHeight/2);}
 function renderReview(m,event){reviewBar.hidden=!reviewMode;reviewBar.replaceChildren();if(!reviewMode)return;const rows=reviewRows(),local=rows.find(r=>r.measureIndex===mi);save.disabled=busy||typeof onSave!=='function'||rows.length>0;const count=rows.reduce((n,r)=>n+r.notes.length,0);reviewBar.append(n('strong',rows.length?'Revisión: '+count+' notas · '+rows.length+' compases pendientes':'Revisión de reconocimiento terminada'));if(!rows.length)return;const actions=n('div','','pse-note-actions');actions.append(button('Siguiente aviso',()=>{const r=rows.find(r=>r.measureIndex>mi)||rows[0];seekReview(r)}));if(isReviewNote(event))actions.append(button('Confirmar nota',()=>mutate((mm,a)=>omr.confirmNote(a.node))));if(local)actions.append(button('Confirmar compás',()=>mutate(mm=>omr.confirmMeasure(mm.node))));reviewBar.append(actions);if(local){for(const reason of local.reasons)reviewBar.append(n('p',reason,'pse-copy'));if(local.missing)reviewBar.append(n('p',local.missing+' evento(s) de la otra lectura no coinciden. No se han añadido automáticamente.','pse-copy'));const src=reviewPages[omr.pageIndex(score.doc,local)];if(typeof src==='string'&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(src)){const details=n('details','','pse-omr-original');details.append(n('summary','Ver página original'),n('img','','',{src,alt:'Página original'}));reviewBar.append(details);}}}
 function render(selectionOnly=false){if(closed)return;const selecting=multi&&!retainedSelection;if(selecting)addMode=false;selectionButton.setAttribute('aria-pressed',String(selecting));grid.classList.toggle('pse-roll-select-active',selecting);setAddMode();if(selected>=0||selection.size||measureRange)clearPedalSelection();activeLabel.textContent=mono?(workspace?.name||localInstrumentName()):editableHands.size===2?'Ambas manos':(addStaff===1?'Derecha':'Izquierda');headerText.querySelector('.pse-eyebrow').textContent='Partitura · '+(workspace?.name||localInstrumentName());activeLabel.style.setProperty('--track-color',mono?activeTrackColor():addStaff===1?'#3478ed':'#925ed7');updateDuration();checkpointDraft();createGuideBtn.disabled=busy||!score.measures.some(m=>m.notes.some(e=>!e.rest&&e.staff===1));createGuideBtn.title=createGuideBtn.disabled?'Añade una nota en mano derecha primero':'Genera la melodía superior de la mano derecha';transfers.hidden=!selectedEvents().some(x=>!x.e.rest);const hasNotes=selectedEvents().some(x=>!x.e.rest);
  selectionTools.hidden=!multi&&!hasNotes;noteActions.hidden=!hasNotes;
  selectMeasure.hidden=selectHand.hidden=!multi;
  quickMeasures.hidden=true;
  contextRepeat.hidden=!hasNotes||reviewMode;
  advancedSummary.title='Herramientas del editor';
  selectionCount.textContent=multi?selection.size+' seleccionadas':hasNotes?'Nota seleccionada':clipboard.length+' copiadas';cutButton.disabled=copyButton.disabled=multi?!selection.size:selected<0;pasteButton.disabled=!clipboard.length;downOct.disabled=upOct.disabled=multi?!selection.size:selected<0;const m=score.measure(mi);selected=selected<0||!m.notes.length?-1:Math.min(selected,m.notes.length-1);const event=multi?undefined:m.notes[selected];renderTuplet(m,event);renderReview(m,event);syncDock(hasNotes,event);
  for(const [staff,b] of handButtons)b.setAttribute('aria-pressed',String(multi?selection.size>0&&selectedEvents().every(({e})=>barHand(e)===staff):(event?barHand(event):addStaff)===staff));undoBtn.disabled=!canUndoSelection()&&!history.length&&!workspace?.canUndo();redoBtn.disabled=!canUndoSelection(true)&&!future.length&&!workspace?.canRedo();deleteBtn.disabled=multi?!selection.size:!event;zoomCaption();
  if(selectionOnly!==true||!navigation.firstChild){const prev=editorIcon(button('Anterior',()=>transportJump(-1)),'back','Compás anterior',{iconOnly:true}),next=editorIcon(button('Siguiente',()=>transportJump(1)),'next','Compás siguiente',{iconOnly:true});const chooser=field('Compás',score.measures.map(z=>[z.index,'Compás '+z.number]),transportMeasure(),v=>transportSeek(+v));navigation.replaceChildren(firstBeatBtn,prev,transportPlayBtn,transportStopBtn,next,chooser);chooser.classList.add('pse-transport-chooser');}refreshTransport();
  const point=editAnchor?.measure===mi?Math.min(editAnchor.tick,(m.partial?m.total:m.expected)-1):event?.at||0;selectPoint({measure:mi,tick:point});updateOverviewCursor();const ton=keys(),keyval=m.fifths+':'+m.mode;if(m.mode==='unspecified')ton.unshift([keyval,'Armadura original · '+(m.fifths===0?'sin alteraciones':Math.abs(m.fifths)+(m.fifths<0?' bemoles':' sostenidos'))]);settings.replaceChildren(field('Tonalidad del compás',ton,keyval,v=>{const [f,k]=v.split(':');if(k!=='unspecified')mutate(mm=>applyKey(mm,+f,k),{key:true})}),field(mono?'Clave':'Clave · mano derecha',mono?[['G2','𝄞 Sol'],['F4','𝄢 Fa'],['C3','Do en 3ª'],['C4','Do en 4ª']]:[['G2','𝄞 Sol'],['F4','𝄢 Fa']],clefAt(m,1,point),v=>mutate(mm=>applyClef(mm,1,v,point))),...(mono?[]:[field('Clave · mano izquierda',[['G2','𝄞 Sol'],['F4','𝄢 Fa']],clefAt(m,2,point),v=>mutate(mm=>applyClef(mm,2,v,point)))]));
  const meters=['2/4','3/4','4/4','5/4','6/4','2/2','3/2','3/8','5/8','6/8','7/8','9/8','12/8'];const meter=m.numer+'/'+m.denom;if(!meters.includes(meter))meters.unshift(meter);settings.prepend(n('p','Cambios en el compás '+m.number+' · tiempo '+beatLabel(point,m.div)+'. La clave se aplica en el punto seleccionado. El compás cambia desde el inicio del compás seleccionado.','pse-copy'));settings.append(workspace?.signatureEdit?button('Cambiar compás desde aquí…',()=>openSignatureChanges(mi)):field('Compás desde aquí',meters.map(x=>[x,x]),meter,v=>{const [nn,dd]=v.split('/').map(Number);mutate(()=>applyMeter(score,mi,nn,dd))},commonMeterTempo));
  settings.append(button('Ajustar tempo…',()=>openTempo(mi,point)));
  footStatus.textContent=multi&&selection.size?selection.size+' notas seleccionadas':event&&!event.rest?pitchName(event.pitch)+' · '+(mono?partLabel||'Melodía':event.staff===1?'Derecha':'Izquierda'):(mono?workspace?.name||partLabel||'Melodía':addStaff===1?'Derecha':'Izquierda')+' · '+score.measures.reduce((a,z)=>a+z.notes.filter(e=>!e.rest&&(mono||e.staff===addStaff)).length,0)+' notas';footDetail.textContent=m.numer+'/'+m.denom+' · '+Number(tempoAtBeat(editorTimeline().measures[mi].start+point/m.div).bpm.toFixed(2))+' bpm · '+score.measures.length+' compases';summary.textContent='Compás '+m.number+' · '+m.numer+'/'+m.denom+' · '+(m.partial?'Anacrusa · ':'')+m.notes.length+' eventos · '+(m.fifths?Math.abs(m.fifths)+(m.fifths<0?' ♭':' ♯'):'Sin armadura')+' · Clave, tonalidad, compás y tempo vigentes hasta el siguiente cambio escrito.';
  const sx=grid.scrollLeft,sy=grid.scrollTop;if(viewMode==='bars'){if(selectionOnly!==true||!repaintSelection()){drawRoll();grid.scrollLeft=sx;grid.scrollTop=sy;}}else{updateStaffTools();paintStaff();}inspector.replaceChildren();actions.replaceChildren();
  if(multi&&selection.size){inspector.append(n('strong',selection.size+' notas seleccionadas','pse-selection'));}else if(event){
   const label=event.rest?'Silencio':pitchName(event.pitch);
   inspector.append(n('strong',label,'pse-selection'),n('p','Compás '+m.number+' · tiempo '+beatLabel(event.at,m.div)+' · '+fractionLabel(event.duration,m.div)+' t.'+(mono?(polyStaff?' · voz '+event.voice:''):' · mano '+(event.staff===1?'derecha':'izquierda')+' · voz '+event.voice),'pse-copy'));
   if(event.lock)inspector.append(n('p','Ritmo protegido: se conservan ligaduras y grupos irregulares del original.','pse-copy'));
  }else inspector.append(n('p',mono?'Sin nota seleccionada.':'Nueva nota · mano '+(addStaff===1?'derecha':'izquierda'),'pse-copy'));
  const wasOpen=addBox.open;addBox.replaceChildren(n('summary','Añadir nota o silencio'));addBox.open=wasOpen;const form=n('div','','pse-fields');let hand=event?.staff||addStaff,voice=mono&&!polyStaff?score.monoVoice:event?.voice||addVoice,at=event?.at||0,dur=event?.duration||m.div,pitchValue='',isRest=false;
  if(!mono)form.append(field('Pentagrama',[['1','Derecha'],['2','Izquierda']],hand,v=>hand=+v));if(!mono||polyStaff)form.append(field('Voz',[...new Set([...m.notes.map(z=>z.voice),'1','2','3','4','5','6','7','8'])].map(v=>[v,'Voz '+v]),voice,v=>voice=v));const q=gridQuantum(m.div,Math.max(pxBeat(),88),m.denom),times=[];for(let t=0;t<m.expected;t+=q)times.push([t,String(Number((t/m.div+1).toFixed(4)))]);if(!times.some(t=>t[0]===at))times.push([at,String(at/m.div+1)]);form.append(field('Ataque',times,at,v=>at=+v));const figures=DURS.filter(d=>Number.isSafeInteger(d[2]*m.div)).map(d=>[d[2]*m.div,d[3]]);if(!figures.some(d=>d[0]===dur))dur=m.div;form.append(field('Figura',figures,dur,v=>dur=+v),field('Tipo',[['note','Nota'],['rest','Silencio']],'note',v=>isRest=v==='rest'),field('Tecla a escribir',[['','Selecciona una tecla'],...Array.from({length:88},(_,i)=>[21+i,pitchName(spellMidi(21+i,m.fifths))])],'',v=>pitchValue=v));const addBtn=button('Añadir evento',()=>{if(!isRest&&!pitchValue){setStatus('Selecciona explícitamente una tecla.',true);return;}mutate(mm=>({measure:mi,index:addTrackedNote(mm,{midi:Number(pitchValue),rest:isRest,staff:hand,voice,onset:at,duration:dur})}),{accidentals:true,regroup:true})});addBox.append(n('p',mono?'La nota ocupa únicamente el tiempo libre de la melodía.':'La nota ocupa únicamente el tiempo libre de esa voz, o se incorpora al acorde de ese ataque. El editor no inventa notas.','pse-copy'),form,addBtn);
 }
 function replaceMeasurePart(partXml,focus){
  const next=normalizeEditingDivisions(reparse(partXml),1680),old=score,prior={mi,selected,dirty,history,future,editAnchor};
  try{
   pauseTransport({clear:true,announce:false});score=next;mi=Math.max(0,Math.min(focus,next.measures.length-1));selected=-1;editAnchor={measure:mi,tick:0};dirty=false;history=[];future=[];selectionLoss=null;selection.clear();tupletSelection.clear();if(rangeMode)clearMeasureSelection();advanced.open=false;render();if(viewMode==='bars')seekRoll(mi);
  }catch(e){score=old;({mi,selected,dirty,history,future,editAnchor}=prior);try{render()}catch{};throw e;}
 }
 render();dlg.tabIndex=-1;dlg.showModal();dlg.focus({preventScroll:true});fitRoll();
 const view=recoveryRecord?.view;
 if(view&&[view.zoom,view.pitchZoom,view.xBase,view.left,view.top,view.width].every(Number.isFinite)&&view.width>0){
  zoom=clamp(view.zoom,.5,5);pitchZoom=clamp(view.pitchZoom,.65,1.7);xBase=clamp(view.xBase,10,320);
  zoomCaption();drawRoll();grid.scrollTop=view.top;
  grid.scrollLeft=Math.max(0,view.left+(view.width-grid.clientWidth)/2);
 }
 if(reviewMode)seekReview(reviewRows()[0]);return {element:dlg,close:requestClose,replaceMeasurePart,refreshMeasureSelection:refreshMeasureColumns,snapshot:()=>({xml:dirty?finalXml(true):null,dirty,measure:mi,staff:addStaff,scrollLeft:grid.scrollLeft,scrollTop:grid.scrollTop,overviewScrollLeft:overview.scrollLeft,overviewScrollTop:overview.scrollTop,zoom,pitchZoom,xBase,reuseDuration,lastDuration,addFigure}),handover:()=>dlg.close('arcade-transition'),restore:(state)=>{if(!state)return;zoom=state.zoom;xBase=state.xBase;if(state.sameTrack)pitchZoom=state.pitchZoom;if(typeof state.reuseDuration==='boolean'){reuseDuration=state.reuseDuration;lastDuration=state.lastDuration;addFigure=state.addFigure||1;updateDuration();}drawRoll();setLinkedScroll(grid,state.scrollLeft);if(state.sameTrack)grid.scrollTop=state.scrollTop;
  if(Number.isFinite(state.overviewScrollLeft))setLinkedScroll(overview,state.overviewScrollLeft);
  if(Number.isFinite(state.overviewScrollTop))overview.scrollTop=state.overviewScrollTop;
 },message:setStatus,seek:i=>goto(i,true),seekFromOverview};
}
// Four-hand scores retain the complete original part-list and each grand
// staff. Only a temporary projection is handed to the single-piano editor.
function fourProjectRaw(xml,id){
 const d=parseDoc(xml),r=d.documentElement,list=one(r,'part-list'),parts=all(r,'part');
 if(!parts.some(p=>p.getAttribute('id')===id))throw Error('No se encuentra la parte de piano.');
 parts.filter(p=>p.getAttribute('id')!==id).forEach(p=>p.remove());
 kids(list).filter(p=>p.localName==='part-group'||p.localName==='score-part'&&p.getAttribute('id')!==id).forEach(p=>p.remove());
 return new XMLSerializer().serializeToString(d);
}
function fourMeter(m){return [m.numer,m.denom,m.partial,(m.partial?m.total:m.expected)/m.div]}
function fourTempo(score){return score.measures.flatMap(m=>selectedTempoMarks(m).map(t=>[m.index,t.at/m.div,t.bpm]));}
function sameNumbers(a,b){return a.length===b.length&&a.every((x,i)=>typeof x==='number'?Math.abs(x-b[i])<=EPS:x===b[i]);}
function sameTempo(a,b){return a.length===b.length&&a.every((x,i)=>sameNumbers(x,b[i]));}
function parseFourHands(xml,{tempoChoices=[]}={}){
 const doc=parseDoc(xml),r=doc.documentElement,list=one(r,'part-list'),parts=all(r,'part'),infos=all(list,'score-part');
 if(parts.length!==2||infos.length!==2||new Set(parts.map(p=>p.getAttribute('id'))).size!==2)throw Error('Se necesitan exactamente dos partes de piano, cada una con dos pentagramas.');
 const rows=parts.map((p,i)=>{const id=p.getAttribute('id'),info=infos.find(x=>x.getAttribute('id')===id),name=str(info,'part-name');if(!info||!id)throw Error('Identificador de parte no válido.');
  const isPiano=/piano/i.test([name,...all(info,'score-instrument').map(x=>str(x,'instrument-name'))].join(' '))||all(info,'midi-instrument').some(x=>[1,2,3].includes(num(x,'midi-program',0)));
  if(!isPiano)throw Error('Solo se pueden editar dos partes de piano a cuatro manos.');
  const raw=fourProjectRaw(xml,id);if(!candidate(raw))throw Error('Cada parte necesita dos pentagramas de piano.');
  const score=parse(raw,{tempoChoices});return {id,name:name|| (i?'Secondo':'Primo'),score,raw};});
 const [a,c]=rows;if(a.score.measures.length!==c.score.measures.length||a.score.measures.some((m,i)=>!sameNumbers(fourMeter(m),fourMeter(c.score.measures[i]))))throw Error('Los compases de Primo y Secondo no coinciden. Conserva el original y unifica la métrica antes de editar.');
 const timelines=rows.map(x=>fourTempo(x.score));if(timelines.every(t=>t.length)&&!sameTempo(...timelines))throw Error('Las partes tienen tempos escritos distintos. Unifícalos antes de editarlas como una obra a cuatro manos.');
 return {kind:'four-hands',doc,rows,tempoChoices,commonIndex:timelines[0].length?0:1,commonTempo:timelines[0].length?timelines[0]:timelines[1]};
}
function fourHandsCandidate(xml){try{parseFourHands(xml);return true;}catch{return false;}}
function fourPartProjection(model,id){
 const row=model.rows.find(x=>x.id===id);if(!row)throw Error('No se encuentra esa parte.');
 if(fourTempo(row.score).length||!model.commonTempo.length)return row.raw;
 const target=parse(row.raw,{tempoChoices:model.tempoChoices}),origin=model.rows[model.commonIndex].score;
 for(const source of origin.measures)for(const mark of selectedTempoMarks(source)){
  const m=target.measure(source.index),x=make(m.node,'direction');x.setAttribute('placement','above');x.setAttribute('data-practica-tempo-projection','1');
  const metro=add(add(x,'direction-type'),'metronome');add(metro,'beat-unit',mark.unit);for(let i=0;i<mark.dots;i++)add(metro,'beat-unit-dot');add(metro,'per-minute',mark.rate);
  const offset=mark.at/source.div*m.div;if(offset){const o=add(x,'offset',offset);o.setAttribute('sound','yes');}add(x,'sound').setAttribute('tempo',String(mark.bpm));
  m.node.insertBefore(x,kids(m.node).find(z=>['note','backup','forward','barline'].includes(z.localName))||null);
 }
 return serialize(target);
}
function replaceFourPart(doc,id,source){const r=doc.documentElement,old=all(r,'part').find(p=>p.getAttribute('id')===id);if(!old||source.getAttribute('id')!==id)throw Error('La edición no pertenece a esta parte.');r.insertBefore(doc.importNode?doc.importNode(source,true):source,old);old.remove();}
function mergeFourPart(model,id,edited){
 const row=model.rows.find(x=>x.id===id),other=model.rows.find(x=>x.id!==id);if(!row||!other)throw Error('Parte no válida.');
 const working=parse(edited,{tempoChoices:model.tempoChoices});if(working.part.getAttribute('id')!==id)throw Error('La edición no pertenece a esta parte.');
 const base=row.score.measures;if(working.measures.length<base.length||base.some((m,i)=>!sameNumbers(fourMeter(m),fourMeter(working.measure(i)))))throw Error('El compás es común a las dos partes; no puede cambiarse individualmente.');
 if(!sameTempo(fourTempo(working),model.commonTempo))throw Error('El tempo escrito es común a las dos partes; no puede cambiarse individualmente.');
 // The projection's inherited marks are intentionally not part of the score.
 if(!fourTempo(row.score).length&&model.commonTempo.length)for(const m of working.measures)for(const d of all(m.node,'direction'))if(d.getAttribute('data-practica-tempo-projection')==='1')d.remove();
 const doc=parseDoc(new XMLSerializer().serializeToString(model.doc));replaceFourPart(doc,id,working.part);
 if(working.measures.length>base.length){let sibling=parse(other.raw,{tempoChoices:model.tempoChoices});while(sibling.measures.length<working.measures.length){appendMeasure(sibling);sibling=parse(serialize(sibling),{tempoChoices:model.tempoChoices});}replaceFourPart(doc,other.id,sibling.part);}
 return parseFourHands(new XMLSerializer().serializeToString(doc),{tempoChoices:model.tempoChoices});
}
function fourDocumentXML(model,title){
 const d=parseDoc(new XMLSerializer().serializeToString(model.doc)),r=d.documentElement,work=one(r,'work'),movement=one(r,'movement-title');
 if(title){if(movement)movement.textContent=title;else if(one(work,'work-title'))put(work,'work-title',title);else r.insertBefore(make(r,'movement-title',title),kids(r).find(z=>['identification','defaults','credit','part-list','part'].includes(z.localName))||null);}
 const result=new XMLSerializer().serializeToString(d);return fillScoreRests(root.PracticaScoreFiles?.finalizePickup?.(result)||result);
}
function openFourHands(options={}){
 let model=parseFourHands(options.xml,{tempoChoices:options.tempoChoices||[]}),dirty=false,busy=false,activePart=false;
 if(root.PulsoEditor?.isOpen?.()||document.querySelector('.pse-dialog[open]'))throw Error('Ya hay una partitura abierta en el editor.');
 const n=(tag,text='',cls='')=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e},button=(text,action,cls='')=>{const e=n('button',text,'pse-button '+cls);e.type='button';e.onclick=action;return e};
 const dlg=n('dialog','','pse-dialog pse-record-dialog pse-four-hands'),panel=n('div','','pse-record-panel'),heading=n('h2','Piano a cuatro manos'),title=n('input'),label=n('label','Título','pse-field'),status=n('p','','pse-message'),choices=n('div','','pse-fields'),actions=n('div','','pse-record-actions');
 dlg.setAttribute('aria-label','Editor de piano a cuatro manos');status.setAttribute('role','status');title.value=options.initialTitle||str(model.doc.documentElement,'movement-title')||str(one(model.doc.documentElement,'work'),'work-title')||'';title.maxLength=90;title.oninput=()=>{dirty=true;};label.append(title);
 const intro=n('p','Edita Primo o Secondo por separado, con sus dos manos. Guarda cada parte en el borrador; después guarda o exporta la obra completa. El compás y el tempo escrito son comunes, no se cambian por separado. Puedes grabar cada mano con MIDI o teclado táctil.','pse-copy');
 const render=()=>{choices.replaceChildren();model.rows.forEach((row,i)=>{const partLabel=i?'Secondo':'Primo',count=row.score.measures.flatMap(m=>m.notes).filter(n=>!n.rest).length,card=n('div','','pse-four-part');card.append(n('strong',partLabel),n('p',row.name+' · '+count+' notas · '+row.score.measures.length+' compases','pse-copy'),button('Editar '+partLabel,()=>edit(row.id,partLabel),'pse-primary'));choices.append(card)});};
 const requestClose=()=>{if(busy||activePart)return;if(dirty&&!root.confirm('¿Cerrar sin guardar la obra completa?'))return;dlg.close();dlg.remove();options.onClose?.('cancel');};
 function edit(id,partLabel){if(busy||activePart)return;try{const xml=fourPartProjection(model,id);activePart=true;dlg.close('edit');open({xml,initialTitle:title.value,tempoChoices:model.tempoChoices,partDraft:true,partLabel,commonMeterTempo:true,saveLabel:'Guardar parte y volver',onSave:async value=>{model=mergeFourPart(model,id,value.xml);dirty=true;status.textContent=partLabel+' guardado en el borrador. Puedes editar la otra parte.';},onClose:()=>{activePart=false;render();dlg.showModal();}});}catch(e){activePart=false;status.textContent=e.message||'No se pudo abrir la parte.';if(!dlg.open)dlg.showModal();}}
 async function saveAll(save){if(busy)return;try{busy=true;const t=title.value.trim();if(!t)throw Error('Escribe un título.');const xml=fourDocumentXML(model,t);if(save){await options.onSave({xml,title:t,piano:true,fourHands:true});dirty=false;if(options.keepOpenAfterSave!==false)status.textContent='Guardado correctamente.';else{dlg.close('saved');dlg.remove();options.onClose?.('saved');}return;}
  if(options.onSaveFile){const result=await options.onSaveFile({xml,title:t});if(['saved','downloaded'].includes(result?.status)){dirty=false;status.textContent=result.message||'Archivo guardado.';}else if(result?.message)status.textContent=result.message;}else download(xml,t,'.musicxml','application/vnd.recordare.musicxml+xml');
 }catch(e){status.textContent=e.message||'No se pudo guardar la obra.';}finally{busy=false;}}
 function download(data,t,ext,type){const u=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type})),a=n('a');a.href=u;a.download=t.replace(/[\\/:*?"<>|]/g,'_').slice(0,90)+ext;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),20000);}
 if(options.onSave)actions.append(button(options.saveLabel||'Guardar en repertorio',()=>saveAll(true),'pse-primary'));
 actions.append(button('Guardar MusicXML completo',()=>saveAll(false)));if(options.onExportNative)actions.append(button('MuseScore (.mscz)',async()=>{if(busy)return;try{busy=true;const t=title.value.trim()||'Piano a cuatro manos',data=await options.onExportNative({xml:fourDocumentXML(model,t),title:t});if(data)download(data,t,'.mscz','application/octet-stream');}catch(e){status.textContent=e.message;}finally{busy=false;}}));actions.append(button('Cerrar',requestClose));
 panel.append(heading,intro,label,choices,status,actions);dlg.append(panel);document.body.append(dlg);dlg.addEventListener('cancel',e=>{e.preventDefault();requestClose()});render();dlg.showModal();return {element:dlg,close:requestClose};
}
const api={repeatWrittenBatch,assignVoices,barHand,separatePitch,flipStems,fillScoreRests,editorMode,mountMeasurePanel,measureOperationPanel,copyMeasureRange,editMeasureRange,editorIcon,candidate,monoCandidate,fourHandsCandidate,parseFourHands,fourPartProjection,mergeFourPart,fourDocumentXML,openFourHands,parse,serialize,open,draftPlayback,automaticPedalSpans,setAutomaticPedalDisabled,hasDraftExpression,enrichDraftExpression,realizeDraftExpression,writtenPedalSpans,setWrittenPedal,midiCapture,monoAcousticCapture,monoTranspose,midiSpans,recordingPulses,quantizedTake,rollGridCell,gridVoiceChoices,crossDrawPlan,voiceCanAdd,clefAt,spellMidi,spellingOptions,midiOf,keys,altOf,accidentalPlan,fixAccidentals,applyClef,applyKey,applyTempo,createdScore,normalizeChordGroups,joinAtDestination,NOTATION_DYNAMICS,applyArticulation,applySlur,applyDynamic,applyHairpin,applyNoteHairpin,notationRemovalMarks,removeNotationMark,writtenBoundaryMarks,editWrittenBoundary,tempoMarkLabel,preferredTempoMark,applyMeter,applyPitch,duplicateOctaveBatch,addIntervalBatch,ADD_INTERVALS,relocate,addNote,deleteNote,deleteNoteBatch,appendMeasure,makeTimeline,overviewNoteSpans,timelinePosition,timelineGuides,moveAcross,gridQuantum,rollEditPlan,sustainedChains,crossBarResizePlan,replaceSustain,handTransfer,normalizeEditingDivisions,tupletSpec,addTuplet,convertTuplet,tupletGridQuantum,rollIsTap,rollTapPair,rollPinchStart,rollPinchPlan,rollAnchor};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.PulsoPianoEditor=api;
})(typeof window!=='undefined'?window:globalThis);
