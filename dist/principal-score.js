/* Isolate a written MusicXML voice without reconstructing its pitches/spelling. */
(function(root){
 const kids=(n,k)=>Array.from(n?.children||[]).filter(x=>!k||x.localName===k);
 const child=(n,k)=>kids(n,k)[0], val=(n,k,f)=>child(n,k)?.textContent||f;
 const gcd=(a,b)=>b?gcd(b,a%b):a;
 const pitchMidi=n=>{const p=child(n,'pitch'),step='CDEFGAB'.indexOf(val(p,'step','')),oct=Number(val(p,'octave',NaN)),alter=Number(val(p,'alter',0));return p&&step>=0&&Number.isInteger(oct)&&Number.isInteger(alter)?12*(oct+1)+[0,2,4,5,7,9,11][step]+alter:null};
 // Match the exact written heads to source attacks. A tied performance event
 // may own several written figures; every figure keeps its own duration.
 function melodyMatcher(melody){
  const byPitch=new Map(),covered=new Map(),EPS=1e-5;
  for(const n of melody){const midi=n.adaptOriginalMidi??n.midi;const a=byPitch.get(midi)||[];a.push(n);byPitch.set(midi,a);covered.set(n,0);}
  for(const a of byPitch.values())a.sort((x,y)=>x.beat-y.beat);
  return {find(midi,at,dur){const a=byPitch.get(midi)||[];let lo=0,hi=a.length;while(lo<hi){const mid=(lo+hi)>>1;if(a[mid].beat<=at+EPS)lo=mid+1;else hi=mid;}const n=a[lo-1];return n&&at>=n.beat-EPS&&at+dur<=n.beat+n.duration+EPS?n:null;},
   cover(n,dur){covered.set(n,covered.get(n)+dur);},verify(){for(const [n,d] of covered)if(Math.abs(n.duration-d)>EPS)throw Error('La reducción no coincide con las figuras escritas.');}};
 }
 function extract(bytes,track,notation,options={}){
  const doc=new DOMParser().parseFromString(new TextDecoder().decode(bytes),'application/xml'), r=doc.documentElement;
  if(doc.querySelector('parsererror')||!['score-timewise','score-partwise'].includes(r.localName))throw Error('MusicXML no válido');
  const id=String(track.xmlPart),staff=String(track.xmlStaff||1),voice=String(track.xmlVoice||1);
  const out=doc.implementation.createDocument(null,'score-partwise',null),dest=out.documentElement;
  dest.setAttribute('version',r.getAttribute('version')||'3.1');
  const clone=n=>out.importNode(n,true), elem=(n,t)=>{const a=out.createElement(n);if(t!==undefined)a.textContent=t;return a};
  const sourcePart=kids(r,'part').find(x=>x.getAttribute('id')===id);
  const bars=r.localName==='score-partwise'?kids(sourcePart,'measure').map(m=>[m,m]):kids(r,'measure').map(m=>[m,kids(m,'part').find(p=>p.getAttribute('id')===id)]);
  if(!bars.length||bars.length!==notation?.measureStarts?.length)throw Error('No se pudo aislar la voz manteniendo los compases');
  for(const n of kids(r)){
   if(['part','measure'].includes(n.localName))continue;
   const c=clone(n);
   if(n.localName==='part-list')for(const p of kids(c))if(p.localName!=='score-part'||p.getAttribute('id')!==id)p.remove();
   dest.append(c);
  }
  const part=elem('part');part.setAttribute('id',id);dest.append(part);
  let D=1,div=1;for(const [,m] of bars)for(const a of kids(m,'attributes')){
   const n=Number(val(a,'divisions',0));if(Number.isInteger(n)&&n>0){D=D*n/gcd(D,n);if(D>1000000)throw Error('Divisiones musicales demasiado complejas')}
  }
  const ticks=n=>Math.round(Number(n)*D/div);
  const matcher=options.melody?melodyMatcher(options.melody):null;
  const matching=(n)=>val(n,'staff',staff)===staff&&val(n,'voice',voice)===voice;
  function normalize(n){const c=clone(n);for(const v of kids(c,'voice'))v.textContent='1';for(const st of kids(c,'staff'))st.textContent='1';const duration=child(c,'duration');if(duration)duration.textContent=ticks(duration.textContent);const offset=child(c,'offset');if(offset)offset.textContent=ticks(offset.textContent);return c}
  function attrs(n){
   const c=clone(n);
   for(const a of kids(c)){
    if(['divisions','staves','part-symbol','instruments'].includes(a.localName)){a.remove();continue}
    const num=a.getAttribute('number');
    if(num&&['clef','key','time','transpose','staff-details','measure-style'].includes(a.localName)){if(num!==staff){a.remove();continue}a.removeAttribute('number')}
   }
   c.insertBefore(elem('divisions',D),c.firstChild);
   return c
  }
  for(const [i,[outer,m]] of bars.entries()){
   const measure=elem('measure');for(const a of outer.attributes)measure.setAttribute(a.name,a.value);part.append(measure);
   let pos=0,last=0, events=[], endings=[];
   for(const n of kids(m)){
    const kind=n.localName;
    if(kind==='attributes'){const d=Number(val(n,'divisions',0));if(d>0)div=d;events.push({at:pos,node:attrs(n),dur:0,order:0});continue}
    if(kind==='print'){events.push({at:0,node:clone(n),dur:0,order:-1});continue}
    if(kind==='barline'){if(n.getAttribute('location')==='left')events.push({at:0,node:clone(n),dur:0,order:1});else endings.push(clone(n));continue}
    if(kind==='backup'||kind==='forward'){pos+=(kind==='backup'?-1:1)*ticks(val(n,'duration',0));continue}
    if(kind==='direction'){if(matching(n))events.push({at:pos,node:normalize(n),dur:0,order:2});continue}
    if(kind!=='note')continue;
    const chord=!!child(n,'chord'),dur=ticks(val(n,'duration',0)),at=chord?last:pos;
    if(!chord){last=pos;pos+=dur}
    if(val(n,'staff','1')!==staff||val(n,'voice','1')!==voice)continue;
    if(!matcher&&chord&&dur>0)throw Error('La voz principal contiene acordes');
    const target=matcher&&dur>0&&!child(n,'rest')?matcher.find(pitchMidi(n),notation.measureStarts[i]+at/D,dur/D):null;
    events.push({at,node:normalize(n),dur,order:3,chord,source:n,target})
   }
   if(matcher){
    // Within a written voice, retain the rhythmic anchors of each chord.
    // The chosen upper head can be a MusicXML <chord/> member, while beam
    // and tuplet marks are frequently written only on the first head.
    const groups=[];let group=null;
    for(const e of events.filter(e=>e.order===3)){
     if(e.chord&&group&&group[0].at===e.at)group.push(e);
     else{group=[e];groups.push(group);}
    }
    const kept=new Set();
    for(const g of groups){
     const first=g[0];if(child(first.node,'rest')||!first.dur){kept.add(first);continue;}
     const selected=g.find(e=>e.target);if(!selected)throw Error('No se pudo conservar una figura de la voz original.');
     if(selected.dur!==first.dur)throw Error('El acorde tiene duraciones independientes.');
     if(selected!==first){
      child(selected.node,'chord')?.remove();
      for(const field of ['type','dot','time-modification','beam']){
       const original=kids(first.node,field),current=kids(selected.node,field);
       if(original.length&&!current.length){const following={type:['dot','accidental','time-modification','stem','notehead','staff','beam','notations','lyric'],dot:['accidental','time-modification','stem','notehead','staff','beam','notations','lyric'],'time-modification':['stem','notehead','staff','beam','notations','lyric'],beam:['notations','lyric']}[field];const anchor=kids(selected.node).find(n=>following.includes(n.localName));for(const n of original)selected.node.insertBefore(clone(n),anchor||null);}
      }
      const tuplets=kids(child(first.node,'notations'),'tuplet');
      if(tuplets.length&&!kids(child(selected.node,'notations'),'tuplet').length){let nt=child(selected.node,'notations');if(!nt){nt=elem('notations');selected.node.insertBefore(nt,child(selected.node,'lyric')||null);}for(const n of tuplets)nt.append(clone(n));}
     }
     matcher.cover(selected.target,selected.dur/D);kept.add(selected);
    }
    events=events.filter(e=>e.order!==3||kept.has(e));
   }
   if(i===0&&!events.some(e=>e.node.localName==='attributes'&&e.at===0)){const a=elem('attributes');a.append(elem('divisions',D));events.push({at:0,node:a,dur:0,order:0})}
   events.sort((a,b)=>a.at-b.at||a.order-b.order);
   let cursor=0;
   const advance=at=>{if(at>cursor){const f=elem('forward');f.append(elem('duration',at-cursor));measure.append(f);cursor=at}};
   for(const e of events){
    if(e.at<cursor){
     if(e.node.localName==='direction'){let off=child(e.node,'offset');if(!off){off=elem('offset',0);const anchor=child(e.node,'voice')||child(e.node,'staff')||child(e.node,'sound');e.node.insertBefore(off,anchor||null)}off.textContent=Number(off.textContent)+e.at-cursor;measure.append(e.node);continue}
     if(e.dur>0||e.node.localName==='attributes')throw Error('La voz contiene eventos superpuestos');continue
    }
    advance(e.at);measure.append(e.node);if(options.targets&&child(e.node,'pitch'))options.targets.push(e.target||null);cursor+=e.dur;
   }
   const end=Math.round(((notation.measureStarts[i+1]??notation.end)-notation.measureStarts[i])*D);advance(end);for(const e of endings)measure.append(e);
  }
  matcher?.verify();
  return new TextEncoder().encode(new XMLSerializer().serializeToString(out));
 }
 // Work on a disposable, uniformly transposed melodic voice. Preserve all
 // MusicXML directions, layout, rhythms, lyrics and articulations.
 function transpose(bytes,delta,destTranspose,instrument,options={}){
  const doc=new DOMParser().parseFromString(new TextDecoder().decode(bytes),'application/xml');
  if(doc.querySelector('parsererror'))throw Error('MusicXML no válido');
  if(doc.documentElement.localName==='score-timewise'){
   const r=doc.documentElement,out=doc.createElement('score-partwise');for(const a of r.attributes)out.setAttribute(a.name,a.value);
   for(const n of kids(r).filter(n=>n.localName!=='measure'))out.append(n.cloneNode(true));
   for(const entry of kids(child(r,'part-list'),'score-part')){const id=entry.getAttribute('id'),p=doc.createElement('part');p.setAttribute('id',id);for(const m of kids(r,'measure')){const from=kids(m,'part').find(n=>n.getAttribute('id')===id);if(!from)throw Error('Falta una parte');const bar=doc.createElement('measure');for(const a of m.attributes)bar.setAttribute(a.name,a.value);for(const n of kids(from))bar.append(n.cloneNode(true));p.append(bar);}out.append(p);}r.replaceWith(out);
  }
  const steps=['C','D','E','F','G','A','B'],naturals=[0,2,4,5,7,9,11],degrees=[0,1,1,2,2,3,3,4,5,5,6,6];
  const dia=x=>Math.sign(x)*(Math.floor(Math.abs(x)/12)*7+degrees[Math.abs(x)%12]), mod=(a,b)=>((a%b)+b)%b;
  const el=(name,val)=>{const n=doc.createElement(name);if(val!==undefined)n.textContent=val;return n};
  let targetIndex=0;
  for(const part of kids(doc.documentElement,'part')){
   let key=0,keyOld=0,spellingShift=0,keySeen=false;
   let first=true;
   for(const measure of kids(part,'measure')){
    let attrs=child(measure,'attributes');
    if(first&&!attrs){attrs=el('attributes');measure.insertBefore(attrs,measure.firstChild);}
    for(const a of kids(measure,'attributes')){
     for(const k of kids(a,'key')){const f=child(k,'fifths');if(!f)continue;keyOld=first&&!keySeen&&Number.isInteger(options.sourceFifths)?options.sourceFifths:Number(f.textContent);keySeen=true;const expected=keyOld+7*delta-12*dia(delta);key=expected;while(key>6)key-=12;while(key<-6)key+=12;spellingShift=(expected-key)/12;f.textContent=key;}
     if(!options.preserveStaff){for(const old of kids(a,'transpose'))old.remove();
     for(const clef of kids(a,'clef'))clef.remove();}
    }
    if(first){
     if(!child(attrs,'key')){const k=el('key'),expected=(options.sourceFifths??0)+7*delta-12*dia(delta);key=expected;while(key>6)key-=12;while(key<-6)key+=12;spellingShift=(expected-key)/12;k.append(el('fifths',key));attrs.insertBefore(k,kids(attrs).find(n=>n.localName!=='divisions')||null);}
     if(!options.preserveStaff){const low=['cello','trombone','tuba'].includes(instrument),clef=el('clef');clef.append(el('sign',low?'F':'G'),el('line',low?4:2));
     const before=kids(attrs).find(n=>['staff-details','transpose','directive','measure-style'].includes(n.localName));attrs.insertBefore(clef,before||null);
     if(destTranspose){const t=el('transpose'),octave=Math.trunc(destTranspose/12),chromatic=destTranspose-octave*12;t.append(el('diatonic',dia(chromatic)),el('chromatic',chromatic));if(octave)t.append(el('octave-change',octave));attrs.insertBefore(t,kids(attrs).find(n=>['directive','measure-style'].includes(n.localName))||null);}
     }first=false;
    }
    for(const harmony of kids(measure,'harmony'))for(const field of ['root','bass']){
     const h=child(harmony,field),st=child(h,field+'-step'),al=child(h,field+'-alter');if(!st)continue;
     const old=steps.indexOf(st.textContent),a=Number(al?.textContent||0);if(old<0||!Number.isInteger(a))continue;
     const midi=naturals[old]+a+delta,preferred=mod(old+dia(delta)+spellingShift,7),choices=steps.map((_,i)=>({i,alter:mod(midi-naturals[i]+6,12)-6})).filter(x=>Math.abs(x.alter)<=2);
     const best=choices.find(x=>x.i===preferred)||choices.sort((a,b)=>Math.abs(a.alter)-Math.abs(b.alter))[0];st.textContent=steps[best.i];if(best.alter){if(al)al.textContent=best.alter;else h.append(el(field+'-alter',best.alter));}else al?.remove();
    }
    const seen=new Map(),keyAlter=step=>key>0&&'FCGDAEB'.slice(0,key).includes(step)?1:key<0&&'BEADGCF'.slice(0,-key).includes(step)?-1:0;
    for(const n of kids(measure,'note')){
     const pitch=child(n,'pitch');if(!pitch)continue;
     const old=steps.indexOf(val(pitch,'step','')),alter=Number(val(pitch,'alter',0)),octave=Number(val(pitch,'octave',0));if(old<0||!Number.isInteger(alter))throw Error('Altura no compatible');
     const target=options.targets?.[targetIndex++],midi=target?.midi??(12*(octave+1)+naturals[old]+alter+delta);
     const solfege=/^(Do|Re|Mi|Fa|Sol|La|Si)([♯♭]*)$/.exec(target?.writtenLabel||'');
     const preferred=solfege?['Do','Re','Mi','Fa','Sol','La','Si'].indexOf(solfege[1]):mod(old+dia(delta)+spellingShift,7);
     const spellings=steps.map((step,i)=>({i,alter:mod(midi-naturals[i]+6,12)-6})).filter(x=>Math.abs(x.alter)<=2);
     const best=spellings.find(x=>x.i===preferred)||spellings.sort((a,b)=>Math.abs(a.alter)-Math.abs(b.alter)||(key<0?a.alter-b.alter:b.alter-a.alter))[0];
     const newStep=steps[best.i],newOctave=(midi-naturals[best.i]-best.alter)/12-1;pitch.replaceChildren(el('step',newStep),...(best.alter?[el('alter',best.alter)]:[]),el('octave',newOctave));
     for(const acc of kids(n,'accidental'))acc.remove();
     const pitchKey=val(n,'staff','1')+':'+newStep+newOctave,previous=seen.get(pitchKey)??keyAlter(newStep),tied=kids(n,'tie').some(x=>x.getAttribute('type')==='stop');
     if(!tied&&previous!==best.alter){const accidental=el('accidental',({'-2':'flat-flat','-1':'flat',0:'natural',1:'sharp',2:'double-sharp'})[best.alter]);n.insertBefore(accidental,kids(n).find(x=>['time-modification','stem','notehead','notehead-text','staff','beam','notations','lyric','play','listen'].includes(x.localName))||null);}
     if(!tied)seen.set(pitchKey,best.alter);
     if(!options.preserveStaff){for(const inst of kids(n,'instrument'))inst.remove();
     for(const tech of n.querySelectorAll('technical > fingering,technical > fret,technical > string'))tech.remove();}
    }
   }
  }
  const labels={clarinet:'Clarinete en Si♭','alto-sax':'Saxofón alto en Mi♭','tenor-sax':'Saxofón tenor en Si♭','french-horn':'Trompa en Fa',trumpet:'Trompeta en Si♭',flute:'Flauta travesera',guitar:'Guitarra',violin:'Violín',cello:'Violonchelo',recorder:'Flauta dulce',ocarina:'Ocarina',oboe:'Oboe',trombone:'Trombón',tuba:'Tuba',xylophone:'Xilófono',marimba:'Marimba',piano:'Piano'};
  if(!options.preserveStaff)for(const p of doc.querySelectorAll('part-list > score-part')){const title=child(p,'part-name');if(title)title.textContent=labels[instrument]||instrument;for(const old of kids(p))if(['part-abbreviation','score-instrument','midi-instrument','midi-device'].includes(old.localName))old.remove();}
  return new TextEncoder().encode(new XMLSerializer().serializeToString(doc));
 }
 // SMF has durations and attack ticks but not the original engraved
 // figures. Shift only pitch bytes and key signatures; retain delta-times,
 // event ordering, controllers, tracks, and manufacturer data verbatim.
 function transposeMidi(input,delta,sourceFifths){
  const bytes=new Uint8Array(input),v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const label=p=>String.fromCharCode(...bytes.slice(p,p+4));if(label(0)!=='MThd'||bytes.length<14)throw Error('MIDI no válido');
  const wrap=f=>{while(f>6)f-=12;while(f<-6)f+=12;return f;},degrees=[0,1,1,2,2,3,3,4,5,5,6,6];
  const dia=x=>Math.sign(x)*(Math.floor(Math.abs(x)/12)*7+degrees[Math.abs(x)%12]),keyDelta=7*delta-12*dia(delta);
  let p=8+v.getUint32(4),keySeen=false,firstTrack=-1;
  while(p+8<=bytes.length){const start=p,tag=label(p),end=p+8+v.getUint32(p+4);p+=8;if(end>bytes.length)throw Error('Pista MIDI incompleta');if(tag!=='MTrk'){p=end;continue;}if(firstTrack<0)firstTrack=start;
   let running=0;const vlq=()=>{let x=0,b,count=0;do{if(p>=end||++count>4)throw Error('Evento MIDI incompleto');b=bytes[p++];x=x*128+(b&127);}while(b&128);return x;};
   while(p<end){vlq();let status=bytes[p];if(status&128){p++;if(status<240)running=status;}else if(running)status=running;else throw Error('Estado MIDI no válido');
    if(status===255){if(p>=end)throw Error('Metaevento MIDI incompleto');const type=bytes[p++],len=vlq();if(p+len>end)throw Error('Metaevento MIDI incompleto');if(type===0x59&&len===2){const current=bytes[p]>127?bytes[p]-256:bytes[p],f=Number.isInteger(sourceFifths)&&!keySeen?sourceFifths:current;bytes[p]=wrap(f+keyDelta)&255;keySeen=true;}p+=len;continue;}
    if(status===240||status===247){const len=vlq();if(p+len>end)throw Error('SysEx incompleto');p+=len;continue;}
    const kind=status&240,channel=status&15,len=kind===192||kind===208?1:status>=128&&status<240?2:0;if(!len||p+len>end)throw Error('Evento MIDI no compatible');
    if(channel!==9&&[128,144,160].includes(kind)){const pitch=bytes[p]+delta;if(pitch<0||pitch>127)throw Error('El transporte sale del registro MIDI');bytes[p]=pitch;}p+=len;
   }
  }
  if(!keySeen&&Number.isInteger(sourceFifths)&&firstTrack>=0){
   const at=firstTrack+8,meta=new Uint8Array([0,255,89,2,wrap(sourceFifths+keyDelta)&255,0]),out=new Uint8Array(bytes.length+meta.length);
   out.set(bytes.slice(0,at));out.set(meta,at);out.set(bytes.slice(at),at+meta.length);new DataView(out.buffer).setUint32(firstTrack+4,v.getUint32(firstTrack+4)+meta.length);return out;
  }
  return bytes;
 }
 function extractPart(bytes,id){
  const doc=new DOMParser().parseFromString(new TextDecoder().decode(bytes),'application/xml'),root=doc.documentElement;
  if(doc.querySelector('parsererror')||!['score-partwise','score-timewise'].includes(root.localName))throw Error('MusicXML no válido');
  const list=child(root,'part-list'),entry=kids(list,'score-part').find(n=>n.getAttribute('id')===id);if(!entry)throw Error('La parte de piano no está disponible.');
  if(root.localName==='score-partwise'){const keep=kids(root,'part').find(n=>n.getAttribute('id')===id);if(!keep)throw Error('La parte de piano no tiene pentagramas.');
   for(const p of kids(root,'part'))if(p!==keep)p.remove();
  }else for(const measure of kids(root,'measure')){const keep=kids(measure,'part').find(n=>n.getAttribute('id')===id);if(!keep)throw Error('Falta la parte de piano en un compás.');for(const p of kids(measure,'part'))if(p!==keep)p.remove();}
  for(const n of kids(list))if(n!==entry)n.remove();
  // This is a disposable view only. Original global tempo/time map is kept
  // by Práctica; do not fabricate markings in a part that did not contain them.
  return new TextEncoder().encode(new XMLSerializer().serializeToString(doc));
 }
 root.PracticaPrincipal={extract,transpose,extractPart,transposeMidi};

})(globalThis);
