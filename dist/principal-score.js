/* Isolate a written MusicXML voice without reconstructing its pitches/spelling. */
(function(root){
 const kids=(n,k)=>Array.from(n?.children||[]).filter(x=>!k||x.localName===k);
 const child=(n,k)=>kids(n,k)[0], val=(n,k,f)=>child(n,k)?.textContent||f;
 const gcd=(a,b)=>b?gcd(b,a%b):a;
 function extract(bytes,track,notation){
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
    if(chord&&dur>0)throw Error('La voz principal contiene acordes');
    events.push({at,node:normalize(n),dur,order:3})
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
    advance(e.at);measure.append(e.node);cursor+=e.dur;
   }
   const end=Math.round(((notation.measureStarts[i+1]??notation.end)-notation.measureStarts[i])*D);advance(end);for(const e of endings)measure.append(e);
  }
  return new TextEncoder().encode(new XMLSerializer().serializeToString(out));
 }
 // Work on a disposable, uniformly transposed melodic voice. Preserve all
 // MusicXML directions, layout, rhythms, lyrics and articulations.
 function transpose(bytes,delta,destTranspose,instrument){
  const doc=new DOMParser().parseFromString(new TextDecoder().decode(bytes),'application/xml');
  if(doc.querySelector('parsererror'))throw Error('MusicXML no válido');
  const steps=['C','D','E','F','G','A','B'],naturals=[0,2,4,5,7,9,11],degrees=[0,1,1,2,2,3,3,4,5,5,6,6];
  const dia=x=>Math.sign(x)*(Math.floor(Math.abs(x)/12)*7+degrees[Math.abs(x)%12]), mod=(a,b)=>((a%b)+b)%b;
  const el=(name,val)=>{const n=doc.createElement(name);if(val!==undefined)n.textContent=val;return n};
  let key=0,keyOld=0,spellingShift=0;
  for(const part of kids(doc.documentElement,'part')){
   let first=true;
   for(const measure of kids(part,'measure')){
    let attrs=child(measure,'attributes');
    if(first&&!attrs){attrs=el('attributes');measure.insertBefore(attrs,measure.firstChild);}
    for(const a of kids(measure,'attributes')){
     for(const k of kids(a,'key')){const f=child(k,'fifths');if(!f)continue;keyOld=Number(f.textContent);const expected=keyOld+7*delta-12*dia(delta);key=expected;while(key>6)key-=12;while(key<-6)key+=12;spellingShift=(expected-key)/12;f.textContent=key;}
     for(const old of kids(a,'transpose'))old.remove();
     for(const clef of kids(a,'clef'))clef.remove();
    }
    if(first){
     if(!child(attrs,'key')){const k=el('key'),expected=7*delta-12*dia(delta);key=expected;while(key>6)key-=12;while(key<-6)key+=12;spellingShift=(expected-key)/12;k.append(el('fifths',key));attrs.insertBefore(k,kids(attrs).find(n=>n.localName!=='divisions')||null);}
     const low=['cello','trombone','tuba'].includes(instrument),clef=el('clef');clef.append(el('sign',low?'F':'G'),el('line',low?4:2));
     const before=kids(attrs).find(n=>['staff-details','transpose','directive','measure-style'].includes(n.localName));attrs.insertBefore(clef,before||null);
     if(destTranspose){const t=el('transpose'),octave=Math.trunc(destTranspose/12),chromatic=destTranspose-octave*12;t.append(el('diatonic',dia(chromatic)),el('chromatic',chromatic));if(octave)t.append(el('octave-change',octave));attrs.insertBefore(t,kids(attrs).find(n=>['directive','measure-style'].includes(n.localName))||null);}
     first=false;
    }
    const seen=new Map(),keyAlter=step=>key>0&&'FCGDAEB'.slice(0,key).includes(step)?1:key<0&&'BEADGCF'.slice(0,-key).includes(step)?-1:0;
    for(const n of kids(measure,'note')){
     const pitch=child(n,'pitch');if(!pitch)continue;
     const old=steps.indexOf(val(pitch,'step','')),alter=Number(val(pitch,'alter',0)),octave=Number(val(pitch,'octave',0));if(old<0||!Number.isInteger(alter))throw Error('Altura no compatible');
     const midi=12*(octave+1)+naturals[old]+alter+delta,preferred=mod(old+dia(delta)+spellingShift,7);
     const options=steps.map((step,i)=>({i,alter:mod(midi-naturals[i]+6,12)-6})).filter(x=>Math.abs(x.alter)<=2);
     const best=options.find(x=>x.i===preferred)||options.sort((a,b)=>Math.abs(a.alter)-Math.abs(b.alter)||(key<0?a.alter-b.alter:b.alter-a.alter))[0];
     const newStep=steps[best.i],newOctave=(midi-naturals[best.i]-best.alter)/12-1;pitch.replaceChildren(el('step',newStep),...(best.alter?[el('alter',best.alter)]:[]),el('octave',newOctave));
     for(const acc of kids(n,'accidental'))acc.remove();
     const pitchKey=newStep+newOctave,previous=seen.get(pitchKey)??keyAlter(newStep),tied=kids(n,'tie').some(x=>x.getAttribute('type')==='stop');
     if(!tied&&previous!==best.alter){const accidental=el('accidental',({'-2':'flat-flat','-1':'flat',0:'natural',1:'sharp',2:'double-sharp'})[best.alter]);n.insertBefore(accidental,kids(n).find(x=>['time-modification','stem','notehead','notehead-text','staff','beam','notations','lyric','play','listen'].includes(x.localName))||null);}
     if(!tied)seen.set(pitchKey,best.alter);
     for(const inst of kids(n,'instrument'))inst.remove();
     for(const tech of n.querySelectorAll('technical > fingering,technical > fret,technical > string'))tech.remove();
    }
   }
  }
  const labels={clarinet:'Clarinete en Si♭','alto-sax':'Saxofón alto en Mi♭','tenor-sax':'Saxofón tenor en Si♭','french-horn':'Trompa en Fa',trumpet:'Trompeta en Si♭',flute:'Flauta travesera',guitar:'Guitarra',violin:'Violín',cello:'Violonchelo',recorder:'Flauta dulce',ocarina:'Ocarina',oboe:'Oboe',trombone:'Trombón',tuba:'Tuba',xylophone:'Xilófono',marimba:'Marimba',piano:'Piano'};
  for(const p of doc.querySelectorAll('part-list > score-part')){const title=child(p,'part-name');if(title)title.textContent=labels[instrument]||instrument;for(const old of kids(p))if(['part-abbreviation','score-instrument','midi-instrument','midi-device'].includes(old.localName))old.remove();}
  return new TextEncoder().encode(new XMLSerializer().serializeToString(doc));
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
 root.PracticaPrincipal={extract,transpose,extractPart};

})(globalThis);
