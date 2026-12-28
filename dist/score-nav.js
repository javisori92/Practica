/* Pulso: validates written navigation and compares rhythm, without inventing notes or playback jumps. */
(() => {
 'use strict';
 const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
 const by=(e,n)=>Array.from(e?.getElementsByTagNameNS('*',n)||[]);
 function analyze(doc){
  const found=[], errors=[], starts=[], targets={segno:[],coda:[]},commands=[];
  function rec(i,kind,text,arg=''){return {i,kind,text,arg};}
  const scan=(i,m)=>{
   for(const b of by(m,'barline')){
    const repeat=by(b,'repeat')[0],dir=repeat?.getAttribute('direction');
    if(dir==='forward'){starts.push(i);found.push(rec(i,'repeat-start','Inicio de repetición'));}
    if(dir==='backward'){
     found.push(rec(i,'repeat-end','Fin de repetición'));
     if(starts.length)starts.pop();
     const times=repeat.getAttribute('times');
     if(times!==null&&!/^\d+$/.test(times))errors.push(rec(i,'repeat-error','El número de pasadas de la repetición no es válido.'));
    }
    const e=by(b,'ending')[0];
    if(e)found.push(rec(i,'ending','Casilla de repetición'+(e.getAttribute('number')?' '+e.getAttribute('number'):'')));
   }
   const seen=new Set(), mark=(kind,text,arg='')=>{
    const key=[kind,arg].join(':');if(seen.has(key))return;seen.add(key);const r=rec(i,kind,text,arg);
    found.push(r);if(['segno','coda'].includes(kind))targets[kind].push(r);
    else if(['ds','dc','to-coda','fine'].includes(kind))commands.push(r);
   };
   const voiced=by(m,'sound');
   for(const s of voiced){
    for(const [a,kind,text] of [['segno','segno','Segno'],['coda','coda','Coda'],['dalsegno','ds','Salto al Segno (D. S.)'],['dacapo','dc','Vuelta al principio (D. C.)'],['tocoda','to-coda','Salto a la Coda'],['fine','fine','Fine']]){
     const v=s.getAttribute(a);if(v&&v!=='no')mark(kind,text,kind==='fine'||kind==='dc'?'':v);
    }
   }
   if(by(m,'segno').length&&!targets.segno.some(a=>a.i===i))mark('segno','Segno');
   if(by(m,'coda').length&&!targets.coda.some(a=>a.i===i))mark('coda','Coda');
   for(const w of by(m,'words')){
    const value=norm(w.textContent);
    const ds=/\b(?:dal\s+segno|d\s*\.?\s*s\s*\.?(?=\s|$))/.test(value);
    const dc=/\b(?:da\s+capo|d\s*\.?\s*c\s*\.?(?=\s|$))/.test(value);
    if(ds&&!commands.some(c=>c.i===i&&c.kind==='ds'))mark('ds','Salto al Segno (D. S.)');
    if(dc&&!commands.some(c=>c.i===i&&c.kind==='dc'))mark('dc','Vuelta al principio (D. C.)');
    if(/\b(?:a\s+(?:la\s+)?coda|to\s+coda)\b/.test(value)&&!commands.some(c=>c.i===i&&c.kind==='to-coda'))mark('to-coda','Salto a la Coda');
    if(/^(?:fine|fin)\.?$/.test(value)&&!commands.some(c=>c.i===i&&c.kind==='fine'))mark('fine','Fine');
    if(/^(?:segno|coda)\.?$/.test(value)){const key=value.replace(/\.$/,'');if(!targets[key].some(c=>c.i===i))mark(key,key==='coda'?'Coda':'Segno');}
   }
   // “Al Coda” asks for a destination as well as a jump marker, even if it is only typography.
   const alCoda=by(m,'words').some(x=>/\b(?:al\s+coda|al\s+la\s+coda)\b/.test(norm(x.textContent)));
   if(alCoda&&(dsOrDcAt(i)))commands.push(rec(i,'needs-coda','Final en la Coda'));
  };
  function dsOrDcAt(i){return commands.some(c=>c.i===i&&['ds','dc'].includes(c.kind));}
  const parts=by(doc.documentElement,'part');
  const first=parts[0];
  if(first)by(first,'measure').forEach((m,i)=>scan(i,m));
  starts.forEach(i=>errors.push(rec(i,'repeat-error','Este inicio de repetición no tiene un cierre identificado.')));
  for(const cmd of commands){
   const key=cmd.kind==='ds'?'segno':cmd.kind==='to-coda'||cmd.kind==='needs-coda'?'coda':'';
   if(!key)continue;
   const dest=targets[key];
   const candidates=cmd.arg?dest.filter(t=>t.arg===cmd.arg||!t.arg):dest;
   const directional=candidates.filter(t=>cmd.kind==='ds'?t.i<=cmd.i:cmd.kind==='to-coda'?t.i>=cmd.i:true);
   if(!directional.length)errors.push(rec(cmd.i,'jump-error',key==='segno'?'El salto D. S. no tiene un Segno de destino anterior.':'El salto a la Coda no tiene un destino posterior identificado.'));
   else if(directional.length>1)errors.push(rec(cmd.i,'jump-error',key==='segno'?'Hay varios Segnos posibles para este salto.':'Hay varias Codas posibles para este salto.'));
  }
  return {found,errors,playbackNeedsExpansion:found.some(x=>['repeat-start','repeat-end','ending','ds','dc','to-coda'].includes(x.kind))};
 }
 function rhythmMatches(model,i){
  const rhythm=m=>{
   if(m.errors.length||m.gap||m.partial)return '';
   const events=m.notes.filter(n=>!n.grace);
   if(events.length<2||events.every(n=>n.rest))return '';
   const snap=x=>Math.round(x*1e6)/1e6;
   return JSON.stringify([m.numer,m.denom,events.map(n=>[snap(n.at/m.div),snap(n.ticks/m.div),!!n.rest])]);
  };
  const id=rhythm(model.measure(i));
  if(!id)return [];
  return model.measures.flatMap((_,j)=>i!==j&&rhythm(model.measure(j))===id?[model.measure(j).number]:[]);
 }

 // WebMscore's native playback itinerary is the authoritative interpretation
 // of repeat, volta, D.C./D.S., Fine and Coda labels. Validate it against the
 // written measure map before using it. No guessed jump targets.
 function visitsFromNative(data,notation,{maxVisits=1600}={}){
  const starts=notation?.measureStarts,end=notation?.end,elements=[...(data?.elements||[])].sort((a,b)=>a.id-b.id),events=data?.events;
  if(!Array.isArray(starts)||!starts.length||elements.length!==starts.length||!Number.isFinite(end)||!Array.isArray(events)||!events.length||events.length>maxVisits)throw Error('MuseScore no devolvió un recorrido verificable por compases.');
  if(starts.some((b,i)=>!Number.isFinite(b)||b<0||(i&&b<=starts[i-1]))||end<=starts.at(-1))throw Error('Mapa de compases inválido.');
  const ids=new Map(elements.map((m,i)=>[m.id,i]));if(ids.size!==starts.length)throw Error('Identificadores de compás ambiguos.');
  const visits=[],counts=new Map();let at=0,ms=-Infinity;
  for(const e of events){
   const index=ids.get(e.elid);if(!Number.isInteger(index)||!Number.isFinite(e.position)||e.position<0||e.position<=ms)throw Error('Recorrido nativo no monotónico o incompleto.');
   ms=e.position;const from=starts[index],to=starts[index+1]??end,count=(counts.get(index)||0)+1;counts.set(index,count);
   if(count>32)throw Error('Demasiadas repeticiones del mismo compás.');
   visits.push({index,from,to,at,end:at+to-from,pass:count,ms:e.position});at+=to-from;
   if(at>50000)throw Error('La interpretación supera el límite de duración.');
  }
  if(visits[0].index!==0)throw Error('El recorrido no comienza en el primer compás.');
  return {visits,end:at,changed:visits.length!==starts.length||visits.some((v,i)=>v.index!==i)};
 }
 const kids=(n,k)=>[...(n?.children||[])].filter(x=>x.localName===k),child=(n,k)=>kids(n,k)[0],text=(n,k)=>child(n,k)?.textContent?.trim()||'';
 const navAttrs=['segno','coda','dalsegno','dacapo','tocoda','fine','forward-repeat'];

 function prepareOracleXml(bytes){
  const doc=new DOMParser().parseFromString(new TextDecoder().decode(bytes),'application/xml'),root=doc.documentElement;
  if(doc.querySelector('parsererror'))throw Error('MusicXML no válido.');
  const repeats=[...root.querySelectorAll('repeat[direction="backward"]')].filter(e=>!e.parentElement.querySelector('ending'));
  const allAfter=repeats.length>0&&repeats.every(e=>e.getAttribute('after-jump')==='yes'),anyAfter=repeats.some(e=>e.getAttribute('after-jump')==='yes');
  if(anyAfter&&!allAfter)throw Error('Hay repeticiones con distintas reglas después del salto. Este motor no permite verificarlas juntas.');
  for(const a of root.querySelectorAll('sound[time-only]')){
   const v=a.getAttribute('time-only').trim(),defaultPass=a.hasAttribute('tocoda')?'2':a.hasAttribute('dacapo')||a.hasAttribute('dalsegno')?'1':null;
   if(defaultPass&&v!==defaultPass)throw Error('El salto tiene pasadas personalizadas (time-only) que el motor no puede verificar.');
  }
  for(const a of root.querySelectorAll('sound[fine]'))if(a.getAttribute('fine')!=='yes')throw Error('El Fine modifica la duración final y el recorrido no se puede verificar por compases.');
  // A text-only fallback is permitted only for standard exact words and
  // unique destinations. Structured labels always take precedence.
  const directions=[...root.querySelectorAll('direction')],find=(kind)=>[...root.querySelectorAll('sound['+kind+']')];
  let changed=false;
  const rows=directions.map(d=>({d,words:[...d.querySelectorAll('direction-type > words')].map(e=>norm(e.textContent)).join(' ').trim(),segno:!!d.querySelector('direction-type > segno'),coda:!!d.querySelector('direction-type > coda')}));
  const marker=(name,symbol)=>{
   const explicit=find(name),textRows=rows.filter(x=>x[symbol]||new RegExp('^'+name+'\\.?$').test(x.words)).filter(x=>!x.d.querySelector('sound['+name+']'));
   if(!textRows.length)return explicit.length===1?explicit[0].getAttribute(name):null;
   if(explicit.length||textRows.length!==1)return null;
   const node=textRows[0].d,anchor=child(node,'sound')||doc.createElementNS(root.namespaceURI,'sound');if(!anchor.parentElement)node.append(anchor);anchor.setAttribute(name,name);changed=true;return name;
  };
  const needsText=rows.some(x=>/^(?:d\.?\s*[cs]\.?|da\s+capo|dal\s+segno)(?:\s+al\s+(?:fine|(?:la\s+)?coda))?\.?$/.test(x.words)&&!x.d.querySelector('sound[dacapo],sound[dalsegno]'));
  if(needsText){
   const segno=marker('segno','segno'),coda=marker('coda','coda');
   for(const {d,words} of rows){
    let kind=null,val=null;
    const jump=/^(d\.?\s*[cs]\.?|da\s+capo|dal\s+segno)(?:\s+al\s+(fine|(?:la\s+)?coda))?\.?$/.exec(words);
    if(jump&&!d.querySelector('sound[dacapo],sound[dalsegno]')){
     const isDS=/s\.?$|segno$/.test(jump[1].trim());kind=isDS?'dalsegno':'dacapo';val=isDS?segno:'yes';
     if(jump[2]?.includes('fine')&&!rows.some(x=>/^fine\.?$/.test(x.words)||x.d.querySelector('sound[fine]')))throw Error('Falta el Fine de destino.');
     if(jump[2]?.includes('coda')&&(!coda||!rows.some(x=>/^(?:to\s+coda|a\s+(?:la\s+)?coda)\.?$/.test(x.words)||x.d.querySelector('sound[tocoda]'))))throw Error('Falta un salto a Coda verificable.');
    }else if(/^fine\.?$/.test(words)&&!d.querySelector('sound[fine]')){kind='fine';val='yes';}
    else if(/^(?:to\s+coda|a\s+(?:la\s+)?coda)\.?$/.test(words)&&!d.querySelector('sound[tocoda]')){kind='tocoda';val=coda;}
    if(kind){if(!val)throw Error('El salto de texto no tiene un destino único.');const sound=child(d,'sound')||doc.createElementNS(root.namespaceURI,'sound');if(!sound.parentElement)d.append(sound);sound.setAttribute(kind,val);changed=true;}
   }
  }
  // The native oracle operates by whole written measures, not fractions.
  // Refuse ambiguous mid-measure playback instructions rather than invent a
  // whole-measure jump. Offsets and divisions are MusicXML duration units.
  for(const part of kids(root,'part')){let div=1;for(const m of kids(part,'measure')){
   let at=0,extent=0,last=0;const marks=[];
   for(const node of m.children){
    if(node.localName==='attributes'&&text(node,'divisions'))div=Number(text(node,'divisions'))||div;
    if(node.localName==='note'&&!child(node,'grace')){if(!child(node,'chord')){last=at;at+=Number(text(node,'duration')||0)/div;}extent=Math.max(extent,child(node,'chord')?last+Number(text(node,'duration')||0)/div:at);}
    else if(['backup','forward'].includes(node.localName)){at+=(node.localName==='backup'?-1:1)*Number(text(node,'duration')||0)/div;extent=Math.max(extent,at);}
    else if(['direction','sound'].includes(node.localName))for(const sound of (node.localName==='sound'?[node]:kids(node,'sound'))){const offset=Number(text(sound,'offset')||text(node,'offset')||0)/div;marks.push({sound,at:at+offset});}
   }
   for(const {sound,at} of marks){
    if(['segno','coda'].some(k=>sound.hasAttribute(k))&&Math.abs(at)>1e-6||['dacapo','dalsegno','tocoda','fine'].some(k=>sound.hasAttribute(k))&&Math.abs(at-extent)>1e-6)throw Error('El salto o marcador está dentro del compás y no se puede desplegar con seguridad.');
   }
  }}
  return {bytes:changed?new TextEncoder().encode(new XMLSerializer().serializeToString(root)):bytes,allAfter};
 }
 // Unfold only explicitly supplied measures; no new attacks or lyrics.
 // Each independent part receives the same verified itinerary.
 function unfold(doc,route,notation,tempi=[]){
  if(doc.documentElement.localName!=='score-partwise')throw Error('El recorrido desplegado necesita MusicXML por partes.');
  const root=doc.documentElement.cloneNode(true),parts=kids(root,'part'),visits=route.visits;
  if(!parts.length||parts.some(p=>kids(p,'measure').length!==notation.measureStarts.length))throw Error('Las partes no comparten los mismos compases.');
  const create=(parent,name,value)=>{const n=doc.createElementNS(parent.namespaceURI,name);if(value!==undefined)n.textContent=String(value);return n};
  const knownWords=s=>/^(?:d\.?\s*[cs]\.?|da\s+capo|dal\s+segno)(?:\s+al\s+(?:fine|(?:la\s+)?coda))?\.?$|^(?:fine|segno|coda|to\s+coda|a\s+(?:la\s+)?coda)\.?$/i.test(norm(s));
  // Clefs are effective per staff, not per written measure.  A jump can
  // restore an earlier clef, but an unchanged clef must not be reprinted.
  const staffKey=n=>String(Number(n.getAttribute('number'))||1);
  const primaryClef=n=>n.getAttribute('additional')!=='yes';
  const attrKey=n=>n.localName+':'+(n.localName==='clef'?staffKey(n):(n.getAttribute('number')||''));
  const clefIdentity=n=>[text(n,'sign'),text(n,'line'),text(n,'clef-octave-change')||'0'].join(':');
  // Record repeat boundaries before stripping navigation. Other parts may
  // omit the repeat glyph even though it applies to the whole score.
  const repeatLeft=new Set(),repeatRight=new Set();
  for(const part of parts)for(const [i,m] of kids(part,'measure').entries())for(const b of kids(m,'barline')){
   const r=child(b,'repeat');if(!r)continue;
   const location=b.getAttribute('location')||(r.getAttribute('direction')==='forward'?'left':'right');
   if(location==='left')repeatLeft.add(i);else if(location==='right')repeatRight.add(i);
  }
  function markDouble(m){
   // Emit exactly one ordinary double bar at each inter-measure boundary,
   // using the outgoing measure. Never create a playback repeat.
   let b=kids(m,'barline').find(e=>!e.hasAttribute('location')||e.getAttribute('location')==='right');
   if(!b){b=create(m,'barline');b.setAttribute('location','right');m.append(b)}
   let style=child(b,'bar-style');if(!style){style=create(b,'bar-style');b.insertBefore(style,b.firstChild)}
   style.textContent='light-light';
  }
  const inheritable=new Set(['divisions','key','time','staves','clef','transpose','staff-details','instruments']);
  const attrOrder=['divisions','key','time','staves','part-symbol','instruments','clef','staff-details','transpose'];
  function removeNavigation(m){
   for(const b of kids(m,'barline')){
    const repeat=child(b,'repeat');if(repeat){repeat.remove();child(b,'bar-style')?.remove();if(b.getAttribute('location')==='middle')b.insertBefore(create(b,'bar-style','light-light'),b.firstChild);}
    for(const n of kids(b,'ending'))n.remove();if(!b.children.length)b.remove();
   }
   for(const d of [...m.querySelectorAll('direction')]){
    let structured=false;
    for(const s of d.querySelectorAll('sound'))for(const k of navAttrs)if(s.hasAttribute(k)){structured=true;s.removeAttribute(k)}
    for(const dt of kids(d,'direction-type')){
     for(const e of [...dt.children])if(['segno','coda'].includes(e.localName)||e.localName==='words'&&(structured||knownWords(e.textContent)))e.remove();
     if(!dt.children.length)dt.remove();
    }
    for(const s of kids(d,'sound'))if(!s.attributes.length&&!s.children.length)s.remove();
    if(!kids(d,'direction-type').length&&!kids(d,'sound').length)d.remove();
    else if(!kids(d,'direction-type').length){for(const sound of kids(d,'sound')){if(!child(sound,'offset')&&child(d,'offset'))sound.append(child(d,'offset').cloneNode(true));m.insertBefore(sound,d);}d.remove();}
   }
   for(const sound of m.querySelectorAll('sound'))for(const k of navAttrs)sound.removeAttribute(k);
   // Remove cloned element ids, preserving MIDI instrument references.
   for(const e of m.querySelectorAll('[id]'))if(!['instrument','midi-instrument','instrument-change','play'].includes(e.localName))e.removeAttribute('id');
   for(const print of kids(m,'print')){print.removeAttribute('new-system');print.removeAttribute('new-page');}
  }
  function edgeTies(m,limit,divisions,side){
   let pos=0,previous=0;
   for(const n of m.children){
    if(n.localName==='attributes'&&text(n,'divisions'))divisions=Number(text(n,'divisions'))||divisions;
    if(['backup','forward'].includes(n.localName)){pos+=(n.localName==='backup'?-1:1)*Number(text(n,'duration')||0)/divisions;continue;}
    if(n.localName!=='note'||child(n,'grace'))continue;
    const d=Number(text(n,'duration')||0)/divisions,chord=!!child(n,'chord'),on=chord?previous:pos;
    if(!chord){previous=pos;pos+=d;}
    if(side==='start'?Math.abs(on)<1e-6:Math.abs(on+d-limit)<1e-6){
     const type=side==='start'?'stop':'start';
     for(const t of [...kids(n,'tie'),...n.querySelectorAll('notations > tied')])if(t.getAttribute('type')===type)t.remove();
    }
   }
  }
  for(const part of parts){
   const measures=kids(part,'measure'),before=[],beforePedal=[],state=new Map(),effectiveClefs=new Map();let ending=null,heldPedal=0,pedalUsed=false;
   const endings=[];
   for(const m of measures){
    before.push(new Map(state));beforePedal.push(heldPedal);
    for(const node of m.children){for(const p of node.querySelectorAll('pedal')){const t=p.getAttribute('type');if(['start','change','resume','stop','discontinue'].includes(t)){pedalUsed=true;heldPedal=['start','change','resume'].includes(t)?100:0;}}for(const sound of [node,...node.querySelectorAll('sound')].filter(e=>e.localName==='sound'&&e.hasAttribute('damper-pedal'))){const v=sound.getAttribute('damper-pedal');pedalUsed=true;heldPedal=v==='yes'?100:v==='no'?0:Number(v)||0;}}
    for(const a of kids(m,'attributes'))for(const e of a.children)if(inheritable.has(e.localName)&&(e.localName!=='clef'||primaryClef(e)))state.set(attrKey(e),e);
    for(const b of kids(m,'barline'))for(const e of kids(b,'ending'))if(e.getAttribute('type')==='start'){
      const list=(e.getAttribute('number')||'').split(/[ ,]+/).map(Number).filter(x=>Number.isInteger(x)&&x>0);ending=list.length?list:null;
    }
    endings.push(ending);
    for(const b of kids(m,'barline'))for(const e of kids(b,'ending'))if(['stop','discontinue'].includes(e.getAttribute('type')))ending=null;
   }
   const verses=new Map();
   for(const m of measures)for(const n of kids(m,'note')){
    const key=(text(n,'staff')||'1')+':'+(text(n,'voice')||'1');if(!verses.has(key))verses.set(key,new Set());
    for(const l of kids(n,'lyric')){const number=Number(l.getAttribute('number')||l.getAttribute('name')||'1');if(Number.isInteger(number)&&number>0)verses.get(key).add(number);}
   }
   part.replaceChildren();
   for(const [j,v] of visits.entries()){
    if(!measures[v.index])throw Error('Compás de destino ausente.');
    const m=measures[v.index].cloneNode(true),prior=visits[j-1],next=visits[j+1],jumpBefore=prior?v.index!==prior.index+1:v.index>0,jumpAfter=!!next&&next.index!==v.index+1;
    removeNavigation(m);m.setAttribute('number',String(j+1));
    if(repeatRight.has(v.index)||next&&repeatLeft.has(next.index))markDouble(m);
    const visitPass=endings[v.index]?.length?endings[v.index][Math.min(v.pass-1,endings[v.index].length-1)]:v.pass;
    for(const sound of m.querySelectorAll('sound[time-only]')){const passes=sound.getAttribute('time-only').split(/[ ,]+/).map(Number);if(passes.every(Number.isInteger)&&!passes.includes(visitPass))sound.remove();else sound.removeAttribute('time-only');}
    const firstAttrs=kids(m,'attributes').find(a=>[...m.children].slice(0,[...m.children].indexOf(a)).every(e=>!['note','backup','forward'].includes(e.localName)));
    if(jumpBefore){
     const a=firstAttrs||create(m,'attributes'),present=new Set([...a.children].filter(e=>e.localName!=='clef'||primaryClef(e)).map(attrKey));
     if(!firstAttrs)m.insertBefore(a,[...m.children].find(e=>!['print','barline'].includes(e.localName))||null);
     for(const [k,e] of before[v.index])if(!present.has(k)){
      const clone=e.cloneNode(true),rank=attrOrder.indexOf(e.localName),target=[...a.children].find(x=>attrOrder.indexOf(x.localName)>rank);a.insertBefore(clone,target||null);
     }
     if(pedalUsed){
      const reset=create(m,'sound');reset.setAttribute('damper-pedal','no');const insert=[...m.children].find(e=>['note','forward','backup','direction','sound'].includes(e.localName));m.insertBefore(reset,insert||null);
      if(beforePedal[v.index]>0){const pedal=create(m,'sound');pedal.setAttribute('damper-pedal',String(beforePedal[v.index]));m.insertBefore(pedal,insert||null);}
     }
     if(part===parts[0]){
      const mark=tempi.filter(t=>t.beat<=v.from+1e-8).at(-1);
      const hasBeginningTempo=tempi.some(t=>Math.abs(t.beat-v.from)<1e-8);
      if(mark&&Number.isFinite(mark.value)&&!hasBeginningTempo){
       const sound=create(m,'sound');sound.setAttribute('tempo',String(mark.value));m.insertBefore(sound,[...m.children].find(e=>['note','forward','backup','direction'].includes(e.localName))||null);
      }
     }
    }
    for(const a of kids(m,'attributes')){
     for(const c of kids(a,'clef')){
      if(!primaryClef(c))continue;
      const staff=staffKey(c),previous=effectiveClefs.get(staff),same=previous&&clefIdentity(previous)===clefIdentity(c);
      if(j>0&&same&&!(previous.getAttribute('print-object')==='no'&&c.getAttribute('print-object')!=='no'))c.remove();
      else effectiveClefs.set(staff,c);
     }
     if(!a.children.length)a.remove();
    }
    const divisions=Number(before[v.index].get('divisions:')?.textContent)||1;
    if(jumpBefore)edgeTies(m,v.to-v.from,divisions,'start');
    if(jumpAfter||!next)edgeTies(m,v.to-v.from,divisions,'end');
    for(const n of kids(m,'note')){
     const key=(text(n,'staff')||'1')+':'+(text(n,'voice')||'1'),ls=kids(n,'lyric'),nums=verses.get(key)||new Set();
     const pass=visitPass;
     if(nums.size>1||[...nums].some(k=>k!==1))for(const l of ls){
      const number=Number(l.getAttribute('number')||l.getAttribute('name')||'1');
      if(Number.isInteger(number)&&number>0){
       // A separate volta has its own text: engravers commonly restart its
       // sole lyric at verse 1 even if the ending belongs to pass 2. Keep
       // that explicit line; a genuinely missing alternate verse in a
       // repeated shared measure must remain silent.
       const explicitEnding=endings[v.index]?.length&&ls.length===1;
       if(number!==pass&&!explicitEnding)l.remove();else l.setAttribute('number','1');
      }
     }
    }
    part.append(m);
   }
  }
  return new TextEncoder().encode(new XMLSerializer().serializeToString(root));
 }
 function visitAt(route,beat){
  if(!route?.visits?.length)return null;const t=Math.max(0,Number(beat)||0);let l=0,r=route.visits.length;
  while(l<r){const i=(l+r)>>1;if(route.visits[i].at<=t+1e-7)l=i+1;else r=i;}return route.visits[Math.max(0,l-1)];
 }
 function writtenBeat(route,beat){const v=visitAt(route,beat);return v?v.from+Math.max(0,Math.min(v.to-v.from,beat-v.at)):beat;}
 function playbackBeat(route,written,near=0){const v=visitAt(route,near);if(v&&written>=v.from-1e-7&&written<v.to-1e-7)return v.at+written-v.from;const hit=route?.visits?.find(x=>written>=x.from-1e-7&&written<x.to-1e-7);return hit?hit.at+written-hit.from:written;}
 // Audition a written editor draft on the authoritative native route without
 // expanding its visible notation. Consecutive written visits preserve tied
 // notes; only a genuine navigation discontinuity cuts a sustained event.
 function projectAudition(route,rows,clock){
  const visits=route.visits,runs=[],timing=[];let sec=0;
  for(const v of visits){const duration=clock.secAt(v.to)-clock.secAt(v.from);if(!Number.isFinite(duration)||duration<0)throw Error('Tempo de reproducción no válido.');timing.push({...v,sec,duration});sec+=duration;
   const last=runs.at(-1);if(last&&Math.abs(last.to-v.from)<1e-6&&Math.abs(last.end-v.at)<1e-6){last.to=v.to;last.end=v.end;}else runs.push({...v});}
  const out=[],sorted=rows.slice().sort((a,b)=>a.beat-b.beat),prefix=[];let maxEnd=-Infinity;
  for(const n of sorted){maxEnd=Math.max(maxEnd,n.end??n.beat+n.duration);prefix.push(maxEnd);}
  for(const [runIndex,run] of runs.entries()){let lo=0,hi=prefix.length;while(lo<hi){const i=(lo+hi)>>1;if(prefix[i]<=run.from+1e-6)lo=i+1;else hi=i;}
   for(let j=lo;j<sorted.length&&sorted[j].beat<run.to-1e-6;j++){const n=sorted[j],a=Math.max(run.from,n.beat),z=Math.min(run.to,n.end??n.beat+n.duration);if(z<=a+1e-6)continue;const at=run.at+a-run.from,end=run.at+z-run.from,delta=run.at-run.from,note={...n,beat:at,duration:end-at,end};if(Number.isFinite(n.writtenEnd)){note.writtenEnd=Math.max(at,Math.min(run.to,n.writtenEnd)+delta);note.expressionRun=runIndex;}
   if(n.playback){note.playback={...n.playback};if(Number.isFinite(n.playback.sustainUntil))note.playback.sustainUntil=Math.min(run.to,n.playback.sustainUntil)+delta;}
   out.push(note);if(out.length>180000)throw Error('El recorrido de reproducción del editor es demasiado extenso.');}}
  const lookup=(t,key)=>{let l=0,r=timing.length;while(l<r){const i=(l+r)>>1;if(timing[i][key]<=t+1e-7)l=i+1;else r=i;}return timing[Math.max(0,l-1)];};
  const secAt=beat=>{const b=Math.max(0,Math.min(route.end,beat)),v=lookup(b,'at');return v.sec+clock.secAt(v.from+b-v.at)-clock.secAt(v.from);};
  const beatAt=seconds=>{const t=Math.max(0,Math.min(sec,seconds)),v=lookup(t,'sec'),w=clock.beatAt(clock.secAt(v.from)+t-v.sec);return Math.max(v.at,Math.min(v.end,v.at+w-v.from));};
  return {route,end:route.end,rows:out.sort((a,b)=>a.beat-b.beat||a.midi-b.midi),secAt,beatAt,written:b=>writtenBeat(route,b),seek:(b,near)=>{if(!route.visits.some(v=>b>=v.from-1e-7&&b<v.to-1e-7))throw Error('El compás seleccionado no se interpreta en este recorrido.');return playbackBeat(route,b,near);}};
 }
 // Use MuseScore's existing measure-position oracle for repeats and jumps.
 // A failed/unchanged itinerary is not presented as a correct interpretation.
 let auditionOracleCache=null;
 async function editorAudition(xml,edges,rows,clock){
  const doc=new DOMParser().parseFromString(xml,'application/xml');
  if(doc.querySelector('parsererror'))throw Error('No se pudo comprobar el borrador.');
  const parts=kids(doc.documentElement,'part');let needed=false;
  for(let i=0;i<parts.length;i++){
   const part=parts[i];if(!part.querySelector('repeat,ending,segno,coda,sound[dacapo],sound[dalsegno],sound[tocoda],words'))continue;
   const copy=doc.cloneNode(true),ps=kids(copy.documentElement,'part');for(let j=ps.length-1;j>=0;j--)if(j!==i)ps[j].remove();
   const marks=analyze(copy);if(!marks.playbackNeedsExpansion)continue;needed=true;if(marks.errors.length)throw Error('Repeticiones no verificadas: '+marks.errors[0].text);
  }
  if(!needed)return null;
  if(!window.PulsoEngrave?.navigationVisits)throw Error('No está disponible el motor de repeticiones del editor.');
  const notation={measureStarts:edges.slice(0,-1),end:edges.at(-1)},key=edges.join(',');
  if(auditionOracleCache?.xml!==xml||auditionOracleCache.key!==key){const request=window.PulsoEngrave.navigationVisits({bytes:new TextEncoder().encode(xml),format:'musicxml'},{notation});auditionOracleCache={xml,key,request};request.catch(()=>{if(auditionOracleCache?.request===request)auditionOracleCache=null;});}
  const route=await auditionOracleCache.request;
  if(!route?.changed||!route.visits?.length)throw Error('MuseScore no devolvió un recorrido verificable para las repeticiones escritas.');
  let at=0;for(const v of route.visits){const from=edges[v.index],to=edges[v.index+1];if(!Number.isFinite(from)||!Number.isFinite(to)||Math.abs(v.from-from)>1e-5||Math.abs(v.to-to)>1e-5||Math.abs(v.at-at)>1e-5||Math.abs(v.end-at-to+from)>1e-5)throw Error('El recorrido no coincide con los compases escritos.');at+=to-from;}if(Math.abs(at-route.end)>1e-5)throw Error('Duración del recorrido no válida.');
  return projectAudition(route,rows,clock);
 }
 window.PulsoScoreNav=Object.freeze({analyze,rhythmMatches,visitsFromNative,unfold,visitAt,writtenBeat,playbackBeat,prepareOracleXml,projectAudition,editorAudition});

})();

/* Written navigation editor. Kept independent of the playback route resolver:
   only barline/ending and exact navigation directions are touched. */
(function(root){
'use strict';
const kids=(n,k)=>Array.from(n?.children||[]).filter(e=>!k||e.localName===k);
const child=(n,k)=>kids(n,k)[0],text=(n,k)=>child(n,k)?.textContent?.trim()||'';
const parse=x=>{const d=typeof x==='string'?new DOMParser().parseFromString(x,'application/xml'):x.cloneNode(true);if(d.querySelector('parsererror')||d.documentElement.localName!=='score-partwise')throw Error('MusicXML no compatible.');return d;};
const serialize=d=>new XMLSerializer().serializeToString(d);
const norm=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/\s+/g,' ');
const JUMP={segno:['Segno','segno'],coda:['Coda','coda'],dc:['D.C.','dacapo'],ds:['D.S.','dalsegno'],'dc-fine':['D.C. al Fine','dacapo'],'ds-fine':['D.S. al Fine','dalsegno'],'dc-coda':['D.C. al Coda','dacapo'],'ds-coda':['D.S. al Coda','dalsegno'],'to-coda':['A la Coda','tocoda'],fine:['Fine','fine']};
function wordKind(value){const s=norm(value).replace(/\.$/,'');if(['segno','coda','fine','fin'].includes(s))return s==='fin'?'fine':s;if(/^(?:to\s+coda|a\s+(?:la\s+)?coda)$/.test(s))return 'to-coda';const a=/^(d\s*\.?\s*[cs]\.?|da\s+capo|dal\s+segno)(?:\s+al\s+(fine|(?:la\s+)?coda))?$/.exec(s);if(!a)return null;return (/s\.?$|segno$/.test(a[1].trim())?'ds':'dc')+(a[2]?(a[2].includes('fine')?'-fine':'-coda'):'');}
const make=(p,k,v)=>{const a=p.ownerDocument.createElementNS(p.namespaceURI,k);if(v!==undefined)a.textContent=String(v);return a;};
const add=(p,k,v)=>{const a=make(p,k,v);p.append(a);return a;};
const keyOf=m=>[m.kind,m.start,m.end,m.number||'',m.times||'',m.arg||''].join('|');
const isFirst=m=>m.kind==='volta'&&String(m.number).split(',').includes('1');
function relatedVoltas(marks,repeat){let result=marks.filter(m=>isFirst(m)&&repeat.start<=m.start&&m.start<=repeat.end&&m.end===repeat.end);for(let i=0;i<result.length;i++){const end=result[i].end;for(const m of marks)if(m.kind==='volta'&&!isFirst(m)&&m.start===end+1&&!result.includes(m))result.push(m);}return result;}
function dependentVoltas(marks,mark){if(mark.kind==='repeat')return relatedVoltas(marks,mark);if(isFirst(mark)){const repeat=marks.find(r=>r.kind==='repeat'&&relatedVoltas(marks,r).includes(mark));return repeat?relatedVoltas(marks,repeat).filter(m=>m.id!==mark.id):[];}return [];}
function inventory(d){
 const parts=kids(d.documentElement,'part'),count=kids(parts[0],'measure').length,numbers=kids(parts[0],'measure').map((m,i)=>m.getAttribute('number')||String(i+1));
 const all=new Map(),errors=new Set(),ends=new Map();
 const push=(mark,ref)=>{const key=keyOf(mark),existing=all.get(key);if(!existing)all.set(key,{...mark,id:key,refs:ref?[ref]:[]});else if(ref&&!existing.refs.some(r=>r.node===ref.node))existing.refs.push(ref);};
 // Gather events by exact written boundary, independently of duplicated parts.
 const events=new Map(),event=(k,i,v,b,node)=>{const key=[k,i,v].join('|');if(!events.has(key))events.set(key,{k,i,v,refs:[]});events.get(key).refs.push({node,bar:b});};
 for(const part of parts){const measures=kids(part,'measure');if(measures.length!==count)errors.add('Las pistas no tienen los mismos compases.');
  for(const [i,m] of measures.entries()){
   for(const b of kids(m,'barline')){const loc=b.getAttribute('location')||'right';for(const r of kids(b,'repeat')){const dir=r.getAttribute('direction'),start=dir==='forward',index=i+(start&&loc==='right'?1:!start&&loc==='left'?-1:0),times=start?'':(r.getAttribute('times')||'2');if(dir!=='forward'&&dir!=='backward'||loc==='middle'||index<0||index>=count){errors.add('Barra de repetición interna o inválida en compás '+numbers[i]);continue;}event(start?'repeat-start':'repeat-end',index,times,b,r);}
    for(const e of kids(b,'ending')){const type=e.getAttribute('type'),num=e.getAttribute('number')||'',start=type==='start',index=i+(start&&loc==='right'?1:!start&&loc==='left'?-1:0);if(!['start','stop','discontinue'].includes(type)||!/^\d+(?:\s*,\s*\d+)*$/.test(num)||index<0||index>=count){errors.add('Casilla no compatible en compás '+numbers[i]);continue;}event(start?'volta-start':'volta-end',index,num.replace(/\s/g,''),b,e);}
   }
   for(const direction of kids(m,'direction')){const words=[...direction.querySelectorAll('direction-type > words')],symbols=[...direction.querySelectorAll('direction-type > segno,direction-type > coda')],sounds=kids(direction,'sound');const kinds=new Map();for(const w of words){const k=wordKind(w.textContent);if(k)kinds.set(k,{node:w});}
    for(const sy of symbols)if(!kinds.has(sy.localName))kinds.set(sy.localName,{node:sy});
    for(const so of sounds)for(const [kind,[,attr]] of Object.entries(JUMP)){if(kind.includes('-fine')||kind.endsWith('-coda')&&kind!=='to-coda')continue;const val=so.getAttribute(attr);if(!val||val==='no')continue;const word=[...kinds.keys()].find(k=>JUMP[k]?.[1]===attr)||kind;push({kind:word,start:i,end:i,arg:['segno','coda','ds','ds-fine','ds-coda','to-coda'].includes(word)?val:''},{node:so,attr,direction});}
    for(const [kind,{node}] of kinds){const existing=[...all.values()].find(x=>x.kind===kind&&x.start===i&&x.refs.some(r=>r.direction===direction&&r.attr));if(existing)existing.refs.push({node,direction});else push({kind,start:i,end:i,arg:''},{node,direction});}
   }
   for(const so of kids(m,'sound'))for(const [kind,[,attr]] of Object.entries(JUMP)){if(!['segno','coda','dc','ds','to-coda','fine'].includes(kind))continue;const val=so.getAttribute(attr);if(val&&val!=='no')push({kind,start:i,end:i,arg:['segno','coda','ds','to-coda'].includes(kind)?val:''},{node:so,attr});}
  }
 }
 for(const a of events.values())if(a.k==='repeat-end'&&[...events.values()].some(b=>b!==a&&b.k===a.k&&b.i===a.i&&b.v!==a.v))errors.add('Las pistas discrepan en las pasadas de repetición del compás '+numbers[a.i]);
 const list=[...events.values()].sort((a,b)=>a.i-b.i||Number(a.k.endsWith('end'))-Number(b.k.endsWith('end'))),rs=[],vs=new Map();
 for(const ev of list){
  if(ev.k==='repeat-start')rs.push(ev);
  else if(ev.k==='repeat-end'){const start=rs.pop();const times=Number(ev.v);if(!Number.isInteger(times)||times<2||times>32)errors.add('Número de repeticiones inválido en compás '+numbers[ev.i]);const mark={kind:'repeat',start:start?.i??0,end:ev.i,times,implicit:!start},key=keyOf(mark);all.set(key,{...mark,id:key,refs:[...(start?.refs||[]),...ev.refs]});}
  else if(ev.k==='volta-start'){if(vs.has(ev.v))errors.add('Casilla '+ev.v+' iniciada dos veces.');vs.set(ev.v,ev);}
  else if(ev.k==='volta-end'){const start=vs.get(ev.v);if(!start){errors.add('Casilla '+ev.v+' sin inicio en compás '+numbers[ev.i]);continue;}vs.delete(ev.v);const mark={kind:'volta',start:start.i,end:ev.i,number:ev.v,discontinue:ev.refs.some(r=>r.node.getAttribute('type')==='discontinue')},key=keyOf(mark);all.set(key,{...mark,id:key,refs:[...start.refs,...ev.refs]});}
 }
 for(const v of rs){errors.add('Inicio de repetición sin cierre en compás '+numbers[v.i]);const mark={kind:'repeat-start',start:v.i,end:v.i};all.set(keyOf(mark),{...mark,id:keyOf(mark),refs:v.refs});}
 for(const v of vs.values()){errors.add('Casilla '+v.v+' sin cierre en compás '+numbers[v.i]);const mark={kind:'volta-start',number:v.v,start:v.i,end:v.i};all.set(keyOf(mark),{...mark,id:keyOf(mark),refs:v.refs});}
 // Merge visual duplicate without playback attr into its structured equivalent.
 for(const mark of [...all.values()])if(!mark.arg&&JUMP[mark.kind]){const matching=[...all.values()].filter(x=>x.kind===mark.kind&&x.start===mark.start&&x.arg);if(matching.length===1){matching[0].refs.push(...mark.refs);all.delete(mark.id);}}
 const marks=[...all.values()].sort((a,b)=>a.start-b.start||a.end-b.end||a.kind.localeCompare(b.kind));
 const owned=new Set(marks.filter(m=>m.kind==='repeat').flatMap(r=>relatedVoltas(marks,r).map(v=>v.id)));
 for(const mark of marks.filter(m=>m.kind==='volta'))if(!owned.has(mark.id))errors.add('La casilla '+mark.number+' del compás '+numbers[mark.start]+' no pertenece a una repetición válida.');
 const targets=(kind,mark,reverse)=>marks.filter(m=>m.kind===kind&&(!mark.arg||!m.arg||mark.arg===m.arg)&&(reverse?m.start<=mark.start:m.start>mark.start));
 for(const mark of marks){if(mark.kind.startsWith('ds')&&targets('segno',mark,true).length!==1)errors.add('D.S. del compás '+numbers[mark.start]+' necesita un único Segno anterior.');
  if(mark.kind==='to-coda'&&targets('coda',mark,false).length!==1)errors.add('Salto a Coda del compás '+numbers[mark.start]+' necesita una Coda posterior.');
  if(mark.kind.endsWith('-fine')&&!marks.some(m=>m.kind==='fine'&&m.start<mark.start))errors.add('El salto del compás '+numbers[mark.start]+' necesita un Fine anterior.');
  if(mark.kind.endsWith('-coda')&&mark.kind!=='to-coda'&&!marks.some(m=>m.kind==='to-coda'&&m.start<mark.start&&targets('coda',m,false).some(x=>x.start>mark.start)))errors.add('El salto del compás '+numbers[mark.start]+' necesita un salto a Coda anterior y una Coda posterior.');
 }
 return {parts,count,numbers,marks,errors:[...errors]};
}
function list(x){const inv=inventory(parse(x));return {count:inv.count,numbers:inv.numbers,marks:inv.marks.map(({refs,...m})=>({...m,dependentCount:dependentVoltas(inv.marks,m).length})),errors:inv.errors};}
function cleanup(ref){const {node,attr,direction,bar}=ref;if(!node?.parentNode)return;if(attr){node.removeAttribute(attr);if(!node.attributes.length&&!node.children.length)node.remove();}else node.remove();if(bar){if(node.localName==='repeat'&&!bar.querySelector('repeat,ending')&&kids(bar).every(n=>n.localName==='bar-style')&&['light-heavy','heavy-light'].includes(text(bar,'bar-style'))){child(bar,'bar-style')?.remove();}if(!kids(bar).length)bar.remove();}if(direction){for(const x of kids(direction,'direction-type'))if(!kids(x).length)x.remove();if(!kids(direction).some(x=>x.localName==='direction-type'||x.localName==='sound'||x.localName==='listening'))direction.remove();}}
function boundary(m,location){let b=kids(m,'barline').find(e=>(e.getAttribute('location')||'right')===location);if(!b){b=make(m,'barline');b.setAttribute('location',location);if(location==='left')m.insertBefore(b,kids(m).find(e=>!['print','attributes','grouping','link','bookmark'].includes(e.localName))||null);else m.append(b);}return b;}
function insertRepeat(m,location,dir,times){const b=boundary(m,location);if(child(b,'repeat'))throw Error('Ya hay una repetición en esa barra.');const r=add(b,'repeat');r.setAttribute('direction',dir);if(dir==='backward')r.setAttribute('times',String(times));if(!child(b,'bar-style')){const style=make(b,'bar-style',dir==='forward'?'heavy-light':'light-heavy');b.insertBefore(style,b.firstChild);}}
function insertVolta(m,location,type,number){const b=boundary(m,location);if(child(b,'ending'))throw Error('Ya hay una casilla en esa barra.');const e=make(b,'ending',type==='start'?number+'.':undefined);e.setAttribute('number',number);e.setAttribute('type',type);b.insertBefore(e,child(b,'repeat')||null);}
function durationAt(part,index){let div=1,pos=0,extent=0;for(const m of kids(part,'measure').slice(0,index+1)){pos=extent=0;let last=0;for(const node of kids(m)){if(node.localName==='attributes')div=Number(text(node,'divisions'))||div;else if(node.localName==='note'&&!child(node,'grace')){let duration=Number(text(node,'duration'))||0;if(!child(node,'chord')){last=pos;pos+=duration;}extent=Math.max(extent,last+duration,pos);}else if(['forward','backup'].includes(node.localName)){pos+=(node.localName==='forward'?1:-1)*Number(text(node,'duration'));extent=Math.max(extent,pos);}}}return {pos,extent,div};}
function ensureTargetSound(inv,kind,arg){const matches=inv.marks.filter(m=>m.kind===kind&&(!m.arg||m.arg===arg));if(matches.length!==1)return;const m=matches[0];if(m.arg)return;const ref=m.refs.find(r=>r.direction);if(!ref)return;const so=child(ref.direction,'sound')||add(ref.direction,'sound');so.setAttribute(kind,arg);}
function insertJump(inv,kind,index,arg){const [label,attr]=JUMP[kind]||[];if(!attr)throw Error('Marca no compatible.');const part=inv.parts[0],m=kids(part,'measure')[index],early=['segno','coda'].includes(kind),d=make(m,'direction');d.setAttribute('placement','above');const dt=add(d,'direction-type');if(early)add(dt,kind);else add(dt,'words',label);
 if(early){m.insertBefore(d,kids(m).find(x=>['note','backup','forward','direction','sound','barline'].includes(x.localName)&&!(x.localName==='barline'&&x.getAttribute('location')==='left'))||null);}else{const {pos,extent}=durationAt(part,index),delta=extent-pos;if(delta){const off=add(d,'offset',delta);off.setAttribute('sound','yes');}m.insertBefore(d,kids(m,'barline').find(b=>(b.getAttribute('location')||'right')==='right')||null);}
 if(kind.startsWith('ds'))ensureTargetSound(inv,'segno',arg||'segno');if(kind==='to-coda')ensureTargetSound(inv,'coda',arg||'coda');const value=kind==='segno'||kind==='coda'?(arg||kind):kind.startsWith('ds')?(arg||'segno'):kind==='to-coda'?(arg||'coda'):'yes';add(d,'sound').setAttribute(attr,value);
}
function edit(x,{removeId=null,kind=null,start=0,end=start,times=2,number='1',arg=''}={}){
 const d=parse(x),before=inventory(d);if(!before.count)throw Error('No hay compases.');if(before.parts.some(p=>kids(p,'measure').length!==before.count))throw Error('Las pistas no tienen compases sincronizados.');
 if(removeId){const old=before.marks.find(m=>m.id===removeId);if(!old)throw Error('La marca ya no existe.');for(const ref of old.refs)cleanup(ref);if(!kind)for(const m of dependentVoltas(before.marks,old))for(const ref of m.refs)cleanup(ref);}
 if(kind){if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end<start||end>=before.count)throw Error('Selecciona compases válidos.');
  if(kind==='repeat'){if(!Number.isInteger(times)||times<2||times>32)throw Error('Selecciona entre 2 y 32 pasadas.');const others=inventory(d).marks.filter(m=>m.kind==='repeat');if(others.some(m=>m.start===start||m.end===end||(m.start<start&&start<=m.end&&m.end<end)||(start<m.start&&m.start<=end&&end<m.end)))throw Error('La repetición cruza o comparte una barra con otra repetición.');for(const p of before.parts){const ms=kids(p,'measure');insertRepeat(ms[start],'left','forward');insertRepeat(ms[end],'right','backward',times);}}
  else if(kind==='volta'){number=String(number);if(!['1','2'].includes(number))throw Error('Elige primera o segunda casilla.');if(inventory(d).marks.some(m=>m.kind==='volta'&&start<=m.end&&m.start<=end))throw Error('La casilla se superpone a otra casilla.');for(const p of before.parts){const ms=kids(p,'measure');insertVolta(ms[start],'left','start',number);insertVolta(ms[end],'right','stop',number);}}
  else if(JUMP[kind]){const inv=inventory(d);if(inv.marks.some(m=>m.kind===kind&&m.start===start))throw Error('Ya existe esa indicación en el compás.');if(kind.startsWith('ds')&&!arg){const dest=inv.marks.filter(m=>m.kind==='segno'&&m.start<=start);if(dest.length===1)arg=dest[0].arg||'segno';}if(kind==='to-coda'&&!arg){const dest=inv.marks.filter(m=>m.kind==='coda'&&m.start>start);if(dest.length===1)arg=dest[0].arg||'coda';}insertJump(inv,kind,start,arg);}
  else throw Error('Marca no compatible.');
 }
 const after=inventory(d),fresh=after.errors.filter(x=>!before.errors.includes(x));if(fresh.length)throw Error(fresh[0]);return serialize(d);
}
root.PracticaNavigationEdit=Object.freeze({list,edit,JUMP});
})(globalThis);
