// Piano reductions use only the supplied melody and written chord symbols.
// Keep all time positions in exact ticks of a shared resolution.
(function(root){
'use strict';
const kids=(n,k)=>[...(n?.children||[])].filter(x=>x.localName===k),child=(n,k)=>kids(n,k)[0],text=(n,k)=>child(n,k)?.textContent.trim()||'';
const parse=s=>new DOMParser().parseFromString(s,'application/xml'),serialize=x=>new XMLSerializer().serializeToString(x);
const mod=n=>((n%12)+12)%12,pcs={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
function add(parent,k,t){const n=parent.ownerDocument.createElementNS(parent.namespaceURI,k);if(t!=null)n.textContent=String(t);parent.append(n);return n;}
function put(n,k,v){(child(n,k)||add(n,k)).textContent=String(v);}
function inspect(doc){
 const parts=kids(doc.documentElement,'part'),list=kids(doc.querySelector('part-list'),'score-part');
 const rows=parts.map(part=>{
  const info=list.find(x=>x.getAttribute('id')===part.getAttribute('id')),label=text(info,'part-name')+' '+info?.querySelector('instrument-name')?.textContent;
  const prog=Number(info?.querySelector('midi-program')?.textContent),grand=Number(part.querySelector('staves')?.textContent)===2||[...part.querySelectorAll('note > staff')].some(s=>s.textContent==='2');
  const piano=grand||/piano|teclado/i.test(label)||prog>=1&&prog<=8;
  const voice=!grand&&(!piano||parts.length>1)&&(/voz|canto|singer|vocal|voice|soprano|tenor|contralto/i.test(label)||!!part.querySelector('lyric')||[53,54,55].includes(prog));
  return {part,info,piano,voice,grand};
 });
 const keyboard=rows.find(x=>x.grand)||rows.find(x=>x.piano),vocal=rows.find(x=>x.voice&&x!==keyboard);
 if(!doc.querySelector('harmony > root')||!keyboard||rows.some(x=>x!==keyboard&&x!==vocal))return null;
 return {keyboard,vocal,rows};
}
function gcd(a,b){while(b)[a,b]=[b,a%b];return a;}
function resolution(doc){
 let d=96;
 for(const x of doc.querySelectorAll('attributes > divisions')){
  const v=Number(x.textContent);
  d=d*v/gcd(d,v);
  if(!Number.isSafeInteger(d)||d<1||d>1e6)throw Error('La resolución rítmica no admite una reducción exacta.');
 }
 return d;
}
function timeline(part,D){
 let div=1,num=4,den=4,fifths=0;
 return kids(part,'measure').map((m,index)=>{
  let pos=0,previous=0,end=0;
  const pitches=[],symbols=[],directions=[],ticks=(node,k='duration')=>Math.round(Number(text(node,k))*D/div);
  for(const n of m.children){
   switch(n.localName){
    case 'attributes':{
     div=Number(text(n,'divisions'))||div;
     const t=child(n,'time');if(t){num=Number(text(t,'beats'));den=Number(text(t,'beat-type'));}
     const key=child(n,'key');if(key)fifths=Number(text(key,'fifths'));
     break;
    }
    case 'harmony':symbols.push({at:pos+ticks(n,'offset'),node:n});break;
    case 'direction':
     // The piano's written pedal, including changes below staff 2, takes
     // priority over the shared automatic interpretation.
     if(!n.querySelector('octave-shift')&&(n.querySelector('pedal,sound[damper-pedal]')||!child(n,'staff')||text(n,'staff')==='1'))directions.push({at:pos+ticks(n,'offset'),node:n});
     break;
    case 'forward':pos+=ticks(n);break;
    case 'backup':pos-=ticks(n);break;
    case 'note':{
     if(child(n,'grace'))break;
     const chord=child(n,'chord'),p=child(n,'pitch'),dur=ticks(n),at=chord?previous:pos;
     if(!chord){previous=pos;pos+=dur;}
     if(p&&dur>0&&n.getAttribute('print-object')!=='no'){
      const midi=12*(Number(text(p,'octave'))+1)+pcs[text(p,'step')]+Number(text(p,'alter'));
      pitches.push({node:n,midi,at,end:at+dur,dur,staff:Number(text(n,'staff'))||1,voice:Number(text(n,'voice'))||1});
     }
     break;
    }
   }
   end=Math.max(end,pos);
  }
  const span=end||num*4*D/den;
  if(!Number.isSafeInteger(span)||span<=0||span>D*128||div<=0||!(num>0&&den>0))throw Error('Compás '+(index+1)+' con duración no válida.');
  return {m,pitches,symbols,directions,span,num,den,fifths};
 });
}
function intervals(notes){
 const out=[];
 for(const n of [...notes].sort((a,b)=>a.at-b.at)){
  if(out.length&&out.at(-1)[1]>=n.at)out.at(-1)[1]=Math.max(n.end,out.at(-1)[1]);
  else out.push([n.at,n.end]);
 }
 return out;
}
function harmony(x){
 const c=root.PracticaWrittenHarmony.chord(x);
 if(c.cancel)return null;
 if(c.unsupported)throw Error('Hay un cifrado sin equivalencia. Revísalo en el editor antes de adaptar.');
 const bass=child(x,'bass'),pc=bass?mod(pcs[text(bass,'bass-step')]+Number(text(bass,'bass-alter'))):c.root;
 const third=[3,4,2,5].find(x=>c.pcs.includes(x)),fifth=[7,6,8].find(x=>c.pcs.includes(x));
 const tones=[0,third,fifth].filter(x=>x!=null).map(i=>mod(c.root+i));
 return {root:c.root,bass:pc,slash:!!bass,tones,fifth:mod(c.root+(fifth??7))};
}
// Select compact inversions by retaining common tones and minimizing motion.
// A written slash bass takes priority over an optional inversion.
function positions(c,prev,ceiling,level,pattern){
 const single=level===1,arp=level>=3&&pattern==='octave';
 const allowed=single||arp||c.slash?[c.bass]:c.tones;
 let best=null,loss=Infinity;
 for(let low=21;low<=Math.min(ceiling,57);low++){
  if(!allowed.includes(mod(low)))continue;
  const upper=c.tones.map(x=>low+mod(x-low)).filter(x=>x>low).sort((a,b)=>a-b);
  const mid=low+mod(c.fifth-low);
  const notes=single?[low]:arp?[low,mid===low?upper.at(-1)||low+7:mid,low+12]:[low,...upper.slice(0,2)];
  if(notes.at(-1)>ceiling||notes.at(-1)-notes[0]>12)continue;
  const prior=prev?.length?prev:[single?43:arp?41:46];
  let cost=Math.abs(low-prior[0])*.65+Math.abs(low-(single?43:arp?41:46))*.35;
  if(low<34&&!single)cost+=(34-low)*2;
  if(!prev&&mod(low)!==c.root)cost+=2;
  if(prev)for(const [i,p] of notes.entries()){
   cost+=Math.abs(p-(prev[i]??prev.at(-1)));
   if(prev.includes(p))cost-=3;
  }
  if(cost<loss){loss=cost;best=notes;}
 }
 if(!best&&arp)return positions(c,prev,ceiling,2,'block');
 if(!best&&level>1)return positions(c,prev,ceiling,1,'bass');
 if(!best)throw Error('No hay espacio suficiente entre ambas manos en el registro del piano.');
 return best;
}
function melody(input,level,voices){
 const notes=input.pitches.filter(e=>e.staff===1).sort((a,b)=>a.at-b.at||b.midi-a.midi);
 const first=voices.includes(1)?1:voices[0],second=voices.find(v=>v!==first);
 const selected=[];
 for(const v of (level===4?[first,second]:[first])){
  if(v==null)continue;
  const events=notes.filter(x=>x.voice===v);
  for(let i=0;i<events.length;){
   const lead=events[i],stack=[];while(i<events.length&&events[i].at===lead.at)stack.push(events[i++]);
   for(const e of (level===4?stack:[lead])){
    if(e.dur!==lead.dur)continue;
    const concurrent=selected.filter(n=>n.at<e.end&&n.end>e.at);
    if(concurrent.some(n=>Math.abs(n.midi-e.midi)>12||n.midi===e.midi))continue;
    selected.push({...e,v:v===first?1:2});
   }
  }
 }
 return selected;
}
function shift(m,delta){if(delta)add(add(m,delta>0?'forward':'backup'),'duration',Math.abs(delta));}
function insertRight(m,notes,span,octaves){
 let pos=0;
 for(const v of [1,2]){
  let last=-1;
  for(const e of notes.filter(e=>e.v===v)){
   const x=e.node.cloneNode(true),chord=last===e.at;
   for(const k of ['id','data-practica-hand','data-practica-voice','default-x','default-y','relative-x','relative-y'])x.removeAttribute(k);
   for(const z of x.querySelectorAll('instrument,stem,chord,beam,slur,technical > fingering'))z.remove();
   if(chord)x.insertBefore(x.ownerDocument.createElement('chord'),x.firstChild);
   else{shift(m,e.at-pos);pos=e.end;last=e.at;}
   put(x,'duration',e.dur);put(x,'voice',v);
   if(!child(x,'staff')){const st=add(x,'staff',1);x.insertBefore(st,x.querySelector('notations,lyric')||null);}else put(x,'staff',1);
   if(octaves){const p=child(x,'pitch');put(p,'octave',Number(text(p,'octave'))+octaves);}
   m.append(x);
  }
 }
 shift(m,span-pos);
}
function figures(duration,D){
 const out=[];let left=duration;
 const options=['whole','half','quarter','eighth','16th','32nd','64th','128th'].flatMap((name,i)=>[false,true].map(dot=>({name,dot,len:D*4/(2**i)*(dot?1.5:1)}))).filter(x=>Number.isInteger(x.len)).sort((a,b)=>b.len-a.len);
 while(left){
  const q=options.find(o=>o.len<=left);
  if(!q||left%options.at(-1).len!==0){
   const n=options.findLast(o=>!o.dot&&o.len>=left)||options[0],g=gcd(left,n.len);
   out.push({name:n.name,len:left,ratio:[n.len/g,left/g]});break;
  }
  out.push(q);left-=q.len;
 }
 return out;
}
function playLeft(m,pitches,duration,D,fifths){
 const fragments=figures(duration,D);
 for(const [i,f] of fragments.entries())for(const [j,midi] of pitches.entries()){
  const x=add(m,'note');if(j)add(x,'chord');
  const p=add(x,'pitch'),sp=root.PulsoPianoEditor.spellMidi(midi,fifths);
  add(p,'step',sp.step);if(sp.alter)add(p,'alter',sp.alter);add(p,'octave',sp.octave);
  add(x,'duration',f.len);const ties=[...(i?['stop']:[]),...(i<fragments.length-1?['start']:[])];
  for(const t of ties)add(x,'tie').setAttribute('type',t);
  add(x,'voice',5);add(x,'type',f.name);if(f.dot)add(x,'dot');
  if(f.ratio){const q=add(x,'time-modification');add(q,'actual-notes',f.ratio[0]);add(q,'normal-notes',f.ratio[1]);}
  add(x,'staff',2);
  if(ties.length){const nt=add(x,'notations');for(const t of ties)add(nt,'tied').setAttribute('type',t);}
 }
}
function build(source,{level=1,pattern='octave',title='Partitura',singer=true}={}){
 level=Number(level);
 if(![1,2,3,4].includes(level))throw Error('Selecciona uno de los cuatro niveles.');
 const original=parse(source),plan=inspect(original);
 if(!plan)throw Error('Elige una partitura para piano o voz y piano con cifrado de acordes.');
 const {keyboard,vocal}=plan,D=resolution(original);
 const base=timeline(keyboard.part,D),voice=vocal?timeline(vocal.part,D):null,upper=singer&&voice?voice:base;
 if(voice&&(voice.length!==base.length||voice.some((v,i)=>v.span!==base[i].span)))throw Error('Los compases de piano y voz no coinciden.');
 const voices=[...new Set(upper.flatMap(x=>x.pitches.filter(e=>e.staff===1).map(e=>e.voice)))].sort((a,b)=>a-b);
 const lines=upper.map(x=>melody(x,level,voices));
 const range=lines.flat().reduce(([lo,hi],x)=>[Math.min(lo,x.midi),Math.max(hi,x.midi)],[Infinity,-Infinity]);
 if(!Number.isFinite(range[0]))throw Error('La voz superior no contiene notas.');
 const octaves=Math.max(0,Math.min(Math.floor((108-range[1])/12),Math.ceil((46-range[0])/12)));
 const name=(title.slice(0,69)+' · Nivel '+level).trim();
 const doc=parse(root.PracticaScoreFiles.blankPiano({measures:1,title:name,author:original.querySelector('creator[type="composer"]')?.textContent?.trim().slice(0,80)||''}));
 const part=doc.querySelector('part');part.replaceChildren();
 let current=null,prev=null,oldTime='',oldFifths=null,count=0;
 const chordTrack=base.some(m=>m.symbols.length)?base:voice;
 if(!chordTrack)throw Error('No hay símbolos de acordes en la partitura.');
 for(const [i,p] of base.entries()){
  const m=add(part,'measure'),right=lines[i],span=p.span;
  m.setAttribute('number',p.m.getAttribute('number')||String(i+1));
  if(p.m.getAttribute('data-practica-auto-pedal-off')==='1')m.setAttribute('data-practica-auto-pedal-off','1');
  if(span<p.num*4*D/p.den||p.m.getAttribute('implicit')==='yes')m.setAttribute('implicit','yes');
  const print=child(p.m,'print');if(print)for(const k of ['new-page','new-system'])if(print.getAttribute(k)==='yes')(child(m,'print')||add(m,'print')).setAttribute(k,'yes');
  const meter=p.num+'/'+p.den;
  if(!i||oldTime!==meter||oldFifths!==p.fifths){
   const attrs=add(m,'attributes');if(!i)add(attrs,'divisions',D);
   if(oldFifths!==p.fifths){const key=add(attrs,'key');add(key,'fifths',p.fifths);}
   if(oldTime!==meter){const time=add(attrs,'time');add(time,'beats',p.num);add(time,'beat-type',p.den);}
   if(!i){add(attrs,'staves',2);for(const [staff,sign,line] of [[1,'G',2],[2,'F',4]]){
    const c=add(attrs,'clef');c.setAttribute('number',staff);add(c,'sign',sign);add(c,'line',line);
   }}
   oldTime=meter;oldFifths=p.fifths;
  }
  for(const n of kids(p.m,'barline'))if(n.getAttribute('location')==='left')m.append(n.cloneNode(true));
  const dirs=[...p.directions];
  if(voice)for(const v of voice[i].directions){
   if(v.node.querySelector('sound[tempo],metronome')&&!dirs.some(x=>x.at===v.at&&x.node.querySelector('sound[tempo],metronome')))dirs.push(v);
  }
  for(const {node,at} of dirs){
   const n=node.cloneNode(true);child(n,'offset')?.remove();
   if(at){const o=add(n,'offset',at);n.insertBefore(o,n.querySelector('staff,sound,voice')||null);}
   if(child(n,'staff'))put(n,'staff',n.querySelector('pedal,sound[damper-pedal]')?2:1);m.append(n);
  }
  const symbols=new Map();
  for(const s of chordTrack[i].symbols){
   if(s.at<0||s.at>=span)throw Error('Revisa la posición del cifrado en el compás '+(i+1)+'.');
   symbols.set(s.at,s.node);
  }
  const times=[...new Set([0,...symbols.keys(),span])].sort((a,b)=>a-b);
  const sounding=intervals([...p.pitches,...(voice?.[i].pitches||[])]);
  const events=[];
  for(let j=0;j<times.length-1;j++){
   const start=times[j],stop=times[j+1],symbol=symbols.get(start);
   if(symbol){
    current=harmony(symbol);
    const n=symbol.cloneNode(true);child(n,'offset')?.remove();child(n,'staff')?.remove();
    if(start)add(n,'offset',start);m.append(n);
   }
   if(!current)continue;
   for(const [a,b] of sounding){
    const lo=Math.max(a,start),hi=Math.min(b,stop);
    if(lo>=hi)continue;
    const ceiling=right.reduce((v,n)=>n.at<hi&&n.end>lo?Math.min(v,n.midi+12*octaves-1):v,64);
    const position=positions(current,prev,ceiling,level,pattern);prev=position;
    const step=p.den>8?4*D/p.den:D/2;
    if(!Number.isSafeInteger(step)||step<=0)throw Error('El compás no permite un arpegio exacto.');
    if(level<3||position.length<2)events.push({at:lo,end:hi,notes:position});
    else{
     const indices=pattern==='alberti'?[0,2,1,2]:pattern==='broken'?[0,1,2,1]:[0,1,2,1,2,1,2,1];
     for(let q=lo,k=0;q<hi;q+=step,k++){
      const index=indices[k%indices.length];events.push({at:q,end:Math.min(q+step,hi),notes:[position[Math.min(index,position.length-1)]]});
     }
    }
   }
  }
  insertRight(m,right,span,octaves);
  let pos=span;
  for(const x of events){shift(m,x.at-pos);playLeft(m,x.notes,x.end-x.at,D,p.fifths);pos=x.end;count++;}
  shift(m,span-pos);
  for(const n of kids(p.m,'barline'))if(n.getAttribute('location')!=='left')m.append(n.cloneNode(true));
 }
 if(!count)throw Error('Los cifrados no coinciden con ningún fragmento con sonido.');
 // Selection can remove one side of a tie. Never write an orphan endpoint.
 const active=new Map(),api=root.PulsoPianoEditor,score=api.parse(serialize(doc));
 let start=0;
 const removeTie=(e,type)=>{for(const t of e.node.querySelectorAll('tie,tied'))if(t.getAttribute('type')===type)t.remove();};
 for(const m of score.measures){
  for(const e of m.notes.filter(n=>!n.rest).sort((a,b)=>a.at-b.at)){
   const key=e.voice+'/'+e.midi,old=active.get(key);
   if(e.ties.includes('stop')){
    if(old&&old.end===start+e.at)active.delete(key);else removeTie(e,'stop');
   }
   if(e.ties.includes('start')){
    if(active.has(key))removeTie(active.get(key).e,'start');
    active.set(key,{e,end:start+e.at+e.duration});
   }
  }
  for(const staff of [1,2]){
   const line=m.notes.filter(e=>!e.rest&&e.staff===staff).sort((a,b)=>a.at-b.at);let on=[];
   for(const e of line){
    on=on.filter(n=>n.at+n.duration>e.at);
    if(e.midi<21||e.midi>108||on.some(n=>Math.abs(n.midi-e.midi)>12))throw Error('Revisa la extensión de la mano en el compás '+m.number+'.');
    on.push(e);
   }
  }
  start+=m.partial?m.total:m.expected;
 }
 for(const v of active.values())removeTie(v.e,'start');
 return {xml:api.fillScoreRests(api.serialize(score)),title:name,measures:base.length,attacks:count};
}
root.PracticaArrange=Object.freeze({inspect,build});
})(window);
