/* Written MusicXML chord symbols only. Original generic patterns, not score inference. */
(function(root,factory){const api=factory();if(typeof module==='object')module.exports=api;else root.PracticaWrittenHarmony=api;})(typeof globalThis==='object'?globalThis:this,()=>{
'use strict';
const EPS=1e-7,steps={C:0,D:2,E:4,F:5,G:7,A:9,B:11},mods=['sustained','half','quarter','arpeggio','ballad','waltz','pop'];
const labels={sustained:'Redonda / por compás',half:'Blancas',quarter:'Negras',arpeggio:'Arpegio',ballad:'Balada',waltz:'Vals',pop:'Pop'};
const kinds={major:[0,4,7],minor:[0,3,7],augmented:[0,4,8],diminished:[0,3,6],dominant:[0,4,7,10],'major-seventh':[0,4,7,11],'minor-seventh':[0,3,7,10],'diminished-seventh':[0,3,6,9],'augmented-seventh':[0,4,8,10],'half-diminished':[0,3,6,10],'major-minor':[0,3,7,11],'major-sixth':[0,4,7,9],'minor-sixth':[0,3,7,9],'dominant-ninth':[0,4,7,10,14],'major-ninth':[0,4,7,11,14],'minor-ninth':[0,3,7,10,14],'dominant-11th':[0,4,7,10,14,17],'major-11th':[0,4,7,11,14,17],'minor-11th':[0,3,7,10,14,17],'dominant-13th':[0,4,7,10,14,17,21],'major-13th':[0,4,7,11,14,17,21],'minor-13th':[0,3,7,10,14,17,21],'suspended-second':[0,2,7],'suspended-fourth':[0,5,7],power:[0,7]};
const kids=(n,k)=>[...(n?.children||[])].filter(x=>x.localName===k),child=(n,k)=>kids(n,k)[0],text=(n,k)=>child(n,k)?.textContent?.trim()||'',num=(n,k,def=0)=>text(n,k)===''?def:Number(text(n,k)),mod=n=>((n%12)+12)%12;
// MuseScore 4.7 uses an inner harmonyInfo element. Older WebMscore may
// export it as a doubly blank root/kind of type none, not an authored N.C.
function blankPlaceholder(el){const k=child(el,'kind'),r=child(child(el,'root'),'root-step');return text(el,'kind')==='none'&&k?.getAttribute?.('text')===''&&r?.getAttribute?.('text')==='';}
function flattenNative(doc){
 let count=0;for(const info of Array.from(doc?.querySelectorAll?.('Harmony > harmonyInfo')||[])){
  const parent=info.parentElement,fields=Array.from(info.children||[]),legacyName=n=>n.localName==='bass'?'base':n.localName;
  // 4.7 calls the slash-chord bass <bass>; the embedded older MuseScore
  // reader expects <base>. Merely unwrapping harmonyInfo loses inversions.
  // Only rewrite this disposable projection, and reject conflicting fields.
  const bassFields=fields.filter(n=>legacyName(n)==='base');
  if(!fields.length||bassFields.length>1||fields.some(n=>kids(parent,n.localName).length||kids(parent,legacyName(n)).length)||bassFields.length&&kids(parent,'bass').length)continue;
  for(const field of fields){
   let copy=field.cloneNode(true);
   if(field.localName==='bass'){copy=doc.createElementNS(field.namespaceURI,'base');for(const a of Array.from(field.attributes))copy.setAttributeNS(a.namespaceURI,a.name,a.value);for(const n of Array.from(field.childNodes))copy.append(n.cloneNode(true));}
   parent.insertBefore(copy,info);
  }
  info.remove();count++;
 }
 return count;
}
// MuseScore 4.6+ writes concertKey plus actualKey when different. The
// older reader expects accidental (the actual/displayed key, not concertKey
// when a transposing staff has a separate actualKey). Never infer a key.
function flattenNativeKeys(doc){
 let count=0;for(const k of Array.from(doc?.querySelectorAll?.('KeySig')||[])){
  const cs=kids(k,'concertKey'),as=kids(k,'actualKey');if(cs.length!==1||as.length>1||child(k,'accidental')||child(k,'custom')||child(k,'CustDef'))continue;
  const parse=e=>{const t=e?.textContent?.trim();return /^-?\d+$/.test(t||'')&&Math.abs(Number(t))<=7?Number(t):null;};
  const concert=parse(cs[0]),actual=as.length?parse(as[0]):concert;if(concert===null||actual===null)continue;
  const a=doc.createElement('accidental');a.textContent=String(actual);cs[0].replaceWith(a);if(as.length)as[0].remove();count++;
 }
 return count;
}
// Merge the newly decoded key signatures and printed accidentals only
// after proving the two conversions describe the same score and pitches.
// Key changes may be shared or individual per staff. No notes are added.
function mergeNativeKeys(oldDoc,freshDoc){
 const a=kids(oldDoc?.documentElement,'part'),b=kids(freshDoc?.documentElement,'part');
 if(!a.length||a.length!==b.length)return null;
 const updates=[],noteUpdates=[];
 const stamp=e=>e?new XMLSerializer().serializeToString(e):'';
 const same=(x,y)=>x.length===y.length&&x.every((e,i)=>stamp(e)===stamp(y[i]));
 const midi=n=>{const p=child(n,'pitch'),step=text(p,'step'),alter=num(p,'alter'),oct=num(p,'octave',NaN);return p&&Object.hasOwn(steps,step)&&Number.isInteger(alter)&&Number.isInteger(oct)?12*(oct+1)+steps[step]+alter:null;};
 const timeline=m=>Array.from(m.children).filter(e=>['note','backup','forward','attributes'].includes(e.localName));
 const signature=n=>[n.localName,text(n,'duration'),text(n,'voice'),text(n,'staff'),!!child(n,'chord'),!!child(n,'grace'),!!child(n,'rest'),midi(n),stamp(child(n,'unpitched'))];
 for(let i=0;i<a.length;i++){
  if(a[i].getAttribute('id')!==b[i].getAttribute('id'))return null;
  const am=kids(a[i],'measure'),bm=kids(b[i],'measure');if(am.length!==bm.length)return null;
  for(let j=0;j<am.length;j++){
   if(am[j].getAttribute('number')!==bm[j].getAttribute('number'))return null;
   const at=timeline(am[j]),bt=timeline(bm[j]);if(at.length!==bt.length)return null;
   for(let z=0;z<at.length;z++){
    const x=at[z],y=bt[z];if(x.localName!==y.localName)return null;
    if(x.localName==='attributes'){
     if(!same(kids(x,'divisions'),kids(y,'divisions'))||!same(kids(x,'transpose'),kids(y,'transpose')))return null;
     const ak=kids(x,'key'),bk=kids(y,'key');if(!same(ak,bk))updates.push([x,ak,bk]);
    }else{
     if(JSON.stringify(signature(x))!==JSON.stringify(signature(y)))return null;
     if(x.localName==='note'&&midi(x)!==null&&midi(y)!==null)noteUpdates.push([x,y]);
    }
   }
  }
 }
 if(!updates.length)return 0;
 for(const [attrs,oldKeys,newKeys] of updates){
  // Key follows divisions; retain all other attributes.
  const before=oldKeys[0]||Array.from(attrs.children).find(e=>!['footnote','level','divisions'].includes(e.localName))||null;
  for(const k of newKeys)attrs.insertBefore(oldDoc.importNode(k,true),before);
  for(const k of oldKeys)k.remove();
 }
 for(const [old,fresh] of noteUpdates){
  const pitch=child(old,'pitch'),newPitch=child(fresh,'pitch');
  if(stamp(pitch)!==stamp(newPitch))pitch.replaceWith(oldDoc.importNode(newPitch,true));
  const olds=kids(old,'accidental'),news=kids(fresh,'accidental');if(same(olds,news))continue;
  const before=olds[0]||Array.from(old.children).find(e=>['time-modification','stem','notehead','notehead-text','staff','beam','notations','lyric','play','listen'].includes(e.localName))||null;
  for(const acc of news)old.insertBefore(oldDoc.importNode(acc,true),before);for(const acc of olds)acc.remove();
 }
 return updates.length;
}
// Keep the prior MusicXML's notes, timing, metadata and layout untouched.
// Match the same part, measure and direct-child slot before replacing a
// proven blank placeholder with the symbol independently converted from
// the supplied native score. Never guess a chord in an empty measure.
function mergeNative(oldDoc,freshDoc){
 const a=kids(oldDoc?.documentElement,'part'),b=kids(freshDoc?.documentElement,'part');if(!a.length||a.length!==b.length)return 0;
 const replacements=[],basses=[];
 // Prior compatible conversions decoded the root but dropped a nested
 // <bass>. Repair that only if the corresponding written chord's root,
 // quality, degrees, staff and exact attack agree with the original.
 const rootKey=h=>{const r=child(h,'root'),step=text(r,'root-step'),alter=num(r,'root-alter');return Object.hasOwn(steps,step)&&Number.isInteger(alter)?[step,alter]:null;};
 const kindKey=h=>[text(h,'kind'),kids(h,'degree').map(d=>[text(d,'degree-value'),num(d,'degree-alter'),text(d,'degree-type')])];
 const context=(h)=>JSON.stringify([rootKey(h),kindKey(h)]);
 const actual=(m,division)=>{
  let at=0;const rows=new Map();
  for(const n of m.children){
   if(n.localName==='attributes'){const d=num(n,'divisions',division);if(d>0)division=d;}
   else if(n.localName==='harmony')rows.set(n,[at+num(n,'offset')/division,num(n,'staff',1)]);
   else if(n.localName==='note'&&!child(n,'grace')&&!child(n,'chord')||n.localName==='forward'||n.localName==='backup')at+=(n.localName==='backup'?-1:1)*num(n,'duration')/division;
  }
  return {rows,division};
 };
 const sameAt=(x,y)=>x&&y&&Number.isFinite(x[0])&&Number.isFinite(y[0])&&Math.abs(x[0]-y[0])<EPS&&x[1]===y[1];
 for(let i=0;i<a.length;i++){
  if(a[i].getAttribute('id')!==b[i].getAttribute('id'))return 0;
  const am=kids(a[i],'measure'),bm=kids(b[i],'measure');if(am.length!==bm.length)return 0;
  let ad=1,bd=1;
  for(let j=0;j<am.length;j++){
   if(am[j].getAttribute('number')!==bm[j].getAttribute('number'))return 0;
   const ah=kids(am[j],'harmony'),bh=kids(bm[j],'harmony');
   const ax=actual(am[j],ad),bx=actual(bm[j],bd);ad=ax.division;bd=bx.division;if(ah.length!==bh.length)continue;
   const slot=(m,h)=>Array.from(m.children).indexOf(h);
   for(let k=0;k<ah.length;k++){
    const old=ah[k],fresh=bh[k];
    if(blankPlaceholder(old)){
     if(slot(am[j],old)!==slot(bm[j],fresh)||text(old,'offset')!==text(fresh,'offset')||text(old,'staff')!==text(fresh,'staff'))continue;
     if(blankPlaceholder(fresh)||chord(fresh).unsupported)continue;
     replacements.push([old,fresh]);continue;
    }
    if(child(old,'bass')||!rootKey(old)||child(old,'function')||child(old,'numeral'))continue;
    const matches=bh.filter(h=>sameAt(ax.rows.get(old),bx.rows.get(h))&&context(old)===context(h));
    if(matches.length!==1||ah.filter(h=>sameAt(ax.rows.get(old),ax.rows.get(h))&&context(old)===context(h)).length!==1)continue;
    const matching=matches[0],bass=child(matching,'bass'),step=text(bass,'bass-step'),alter=num(bass,'bass-alter');
    if(!bass||kids(matching,'bass').length!==1||!Object.hasOwn(steps,step)||!Number.isInteger(alter)||Math.abs(alter)>2||chord(matching).unsupported)continue;
    basses.push([old,bass]);
   }
  }
 }
 for(const [old,fresh] of replacements)old.replaceWith(oldDoc.importNode(fresh,true));
 for(const [old,bass] of basses){const before=Array.from(old.children).find(e=>['degree','offset','footnote','level','staff'].includes(e.localName))||null;old.insertBefore(oldDoc.importNode(bass,true),before);}
 return replacements.length+basses.length;
}
// Compatibility copy of a native MSCZ. Preserve every other compressed
// entry verbatim, including score_style.mss, manifest, and embedded assets.
// Only a single, unambiguous .mscx member is rewritten (stored, with CRC).
async function compressNativeZip(bytes,xml,member=null){
 let packed=null;
 if(xml.length>1024&&typeof CompressionStream==='function'){
  try{
   const stream=new Blob([xml]).stream().pipeThrough(new CompressionStream('deflate-raw'));
   const compressed=new Uint8Array(await new Response(stream).arrayBuffer());
   if(compressed.length<xml.length)packed=compressed;
  }catch{} // Older browsers can still write an uncompressed ZIP member.
 }
 return replaceNativeZip(bytes,xml,member,packed);
}
function replaceNativeZip(bytes,xml,member=null,packed=null){
 const src=bytes instanceof Uint8Array?new Uint8Array(bytes.buffer,bytes.byteOffset,bytes.byteLength):new Uint8Array(bytes),data=xml instanceof Uint8Array?new Uint8Array(xml.buffer,xml.byteOffset,xml.byteLength):new Uint8Array(xml),v=new DataView(src.buffer,src.byteOffset,src.byteLength),u16=i=>v.getUint16(i,true),u32=i=>v.getUint32(i,true);
 if(src.length<22||data.length>12*1024*1024)return null;
 let end=-1;for(let i=src.length-22;i>=Math.max(0,src.length-65557);i--)if(u32(i)===0x06054b50&&i+22+u16(i+20)===src.length){end=i;break;}
 if(end<0||u16(end+4)||u16(end+6))return null;
 const n=u16(end+10),off=u32(end+16),size=u32(end+12);if(!n||n!==u16(end+8)||n>1000||off+size!==end)return null;
 const rows=[];let pos=off;
 for(let i=0;i<n;i++){
  if(pos+46>end||u32(pos)!==0x02014b50)return null;
  const len=46+u16(pos+28)+u16(pos+30)+u16(pos+32),local=u32(pos+42);
  if(pos+len>end||local+30>off||u32(local)!==0x04034b50||u16(pos+34)||u32(pos+20)===0xffffffff||u32(pos+24)===0xffffffff)return null;
  const name=new TextDecoder().decode(src.slice(pos+46,pos+46+u16(pos+28)));rows.push({pos,len,local,name});pos+=len;
 }
 if(pos!==end)return null;const matches=rows.filter(r=>member?r.name===member:/\.mscx$/i.test(r.name));if(matches.length!==1)return null;
 const target=matches[0],local=target.local,headerLen=30+u16(local+26)+u16(local+28),flags=u16(local+6);if(flags&1||local+headerLen>off)return null;
 let crc=0xffffffff;for(const byte of data){crc^=byte;for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}crc=(crc^0xffffffff)>>>0;
 const payload=packed||data,method=packed?8:0;
 const set16=(b,i,q)=>new DataView(b.buffer,b.byteOffset,b.byteLength).setUint16(i,q,true),set32=(b,i,q)=>new DataView(b.buffer,b.byteOffset,b.byteLength).setUint32(i,q,true);
 const sorted=rows.slice().sort((a,b)=>a.local-b.local),chunks=[src.slice(0,sorted[0].local)];let length=chunks[0].length;
 for(let i=0;i<sorted.length;i++){const r=sorted[i],next=sorted[i+1]?.local??off;if(next<=r.local||next>off||r.local+30+u16(r.local+26)+u16(r.local+28)+u32(r.pos+20)>next)return null;r.newLocal=length;
  if(r===target){const h=src.slice(local,local+headerLen);if(packed)set16(h,4,Math.max(20,u16(local+4)));set16(h,6,flags&~8);set16(h,8,method);set32(h,14,crc);set32(h,18,payload.length);set32(h,22,data.length);chunks.push(h,payload);length+=h.length+payload.length;}
  else{const chunk=src.slice(r.local,next);chunks.push(chunk);length+=chunk.length;}
 }
 const centralOffset=length;
 for(const r of rows){const c=src.slice(r.pos,r.pos+r.len);set32(c,42,r.newLocal);if(r===target){if(packed)set16(c,6,Math.max(20,u16(r.pos+6)));set16(c,8,u16(r.pos+8)&~8);set16(c,10,method);set32(c,16,crc);set32(c,20,payload.length);set32(c,24,data.length);}chunks.push(c);length+=c.length;}
 const trailer=src.slice(end);set32(trailer,12,length-centralOffset);set32(trailer,16,centralOffset);chunks.push(trailer);length+=trailer.length;
 if(length>24*1024*1024)return null;const out=new Uint8Array(length);let i=0;for(const c of chunks){out.set(c,i);i+=c.length;}return out;
}
function chord(el,transpose=0){
 const k=text(el,'kind');if(k==='none')return {cancel:true};
 const r=child(el,'root'),step=text(r,'root-step'),alter=num(r,'root-alter');
 if(!Object.hasOwn(kinds,k)||kids(el,'root').length!==1||kids(el,'kind').length!==1||kids(el,'numeral').length||!Object.hasOwn(steps,step)||!Number.isInteger(alter)||Math.abs(alter)>2||!Number.isInteger(transpose))return {unsupported:true};
 const intervals=[...kinds[k]],base=[0,2,4,5,7,9,11];
 for(const degree of kids(el,'degree')){const v=num(degree,'degree-value'),a=num(degree,'degree-alter'),t=text(degree,'degree-type');if(!Number.isInteger(v)||v<2||v>13||!Number.isInteger(a)||Math.abs(a)>2||!['add','alter','subtract'].includes(t))return {unsupported:true};
  const natural=base[(v-1)%7]+12*Math.floor((v-1)/7),pitch=natural+a,match=intervals.findIndex(n=>Math.abs(n-natural)<=1);
  if(t==='add')intervals.push(pitch);else if(match<0)return {unsupported:true};else if(t==='alter')intervals[match]=pitch;else intervals.splice(match,1);
 }
 return {root:mod(steps[step]+alter+transpose),pcs:[...new Set(intervals.map(mod))].sort((a,b)=>a-b),kind:k};
}
const PEDAL_OFF="data-practica-auto-pedal-off";
function suppressedRanges(doc,starts,end,partId=null){
 const result=[];for(const part of kids(doc?.documentElement,"part")){if(partId!==null&&part.getAttribute("id")!==partId)continue;for(const [i,m] of kids(part,"measure").entries()){if(m.getAttribute(PEDAL_OFF)!=="1")continue;const a=starts[i],b=starts[i+1]??end;if(Number.isFinite(a)&&Number.isFinite(b)&&b>a+EPS)result.push([a,b]);}}return result;
}
function expandRanges(ranges,route){if(!route?.visits?.length)return ranges;const out=[];for(const v of route.visits)for(const [a,b] of ranges||[]){const lo=Math.max(a,v.from),hi=Math.min(b,v.to);if(hi>lo+EPS)out.push([v.at+lo-v.from,v.at+hi-v.from]);}return out;}
function stripAutoPedal(xml){return typeof xml==="string"?xml.replace(/\sdata-practica-auto-pedal-off=(?:"[^"]*"|'[^']*')/g,""):xml;}
function read(doc,starts,end,partId=null){
 if(doc?.documentElement?.localName!=='score-partwise'||!Array.isArray(starts)||!starts.length||!Number.isFinite(end))return [];
 const byTime=new Map();let total=0;
 for(const part of kids(doc.documentElement,'part')){if(partId!==null&&part.getAttribute("id")!==partId)continue;let div=1,transpose=0;const measures=kids(part,'measure');if(measures.length!==starts.length)continue;
  for(const [i,m] of measures.entries()){let at=0;
   for(const node of m.children){if(node.localName==='attributes'){const d=num(node,'divisions',div);if(d>0)div=d;const t=child(node,'transpose');if(t)transpose=num(t,'chromatic')+12*num(t,'octave-change');}
    else if(node.localName==='note'&&!child(node,'chord')&&!child(node,'grace'))at+=num(node,'duration')/div;
    else if(node.localName==='backup'||node.localName==='forward')at+=(node.localName==='backup'?-1:1)*num(node,'duration')/div;
    else if(node.localName==='harmony'){if(++total>5000)return [];const offset=num(node,'offset')/div,b=starts[i]+at+offset;if(!Number.isFinite(b)||b<starts[i]-EPS||b>(starts[i+1]??end)+EPS)continue;
      if(blankPlaceholder(node))continue;const c=chord(node,transpose),key=Math.round(b*1e7),old=byTime.get(key);if(!old)byTime.set(key,{beat:b,...c});else if(old.root!==c.root||old.cancel!==c.cancel||old.unsupported!==c.unsupported||String(old.pcs)!==String(c.pcs))byTime.set(key,{beat:b,unsupported:true});}
   }
  }
 }
 return [...byTime.values()].filter(c=>c.beat<end-EPS).sort((a,b)=>a.beat-b.beat);
}
// Use the original authored chord entering each non-adjacent visit.
// A return to a measure with no explicit chord restores its inherited written
// harmony rather than leaking the chord at the end of the prior pass.
function expand(chords,route){if(!route?.visits?.length)return chords;const out=[];for(const [i,v] of route.visits.entries()){const explicit=chords.filter(c=>c.beat>=v.from-EPS&&c.beat<v.to-EPS);if(i&&v.index!==route.visits[i-1].index+1&&!explicit.some(c=>Math.abs(c.beat-v.from)<EPS)){const inherited=chords.filter(c=>c.beat<v.from-EPS).at(-1);out.push({...inherited||{cancel:true},beat:v.at});}for(const c of explicit)out.push({...c,beat:v.at+c.beat-v.from});}return out;}
function union(notes,end){const rows=notes.filter(n=>Number.isFinite(n.beat)&&Number.isFinite(n.duration)&&n.duration>0).map(n=>[Math.max(0,n.beat),Math.min(end,n.beat+n.duration)]).filter(([a,b])=>b>a+EPS).sort((a,b)=>a[0]-b[0]),out=[];for(const p of rows){const o=out.at(-1);if(o&&p[0]<=o[1]+EPS)o[1]=Math.max(o[1],p[1]);else out.push(p);}return out;}
function voicing(c,ceiling,prev=[]){
 const hi=Math.min(67,Math.floor(ceiling)-1);let best=null;
 for(let bass=hi-2;bass>=33;bass--){if(mod(bass)!==c.root||bass>52)continue;const upper=[];for(const pc of c.pcs.filter(p=>p!==0)){let x=hi;while(x>bass&&mod(x)!==mod(c.root+pc))x--;if(x>bass)upper.push(x);}
  upper.sort((a,b)=>a-b);while(upper.length>4)upper.splice(upper.length-2,1);
  const notes=[bass,...upper],score=upper.length*35-Math.abs(bass-43)*.9-(notes.at(-1)-bass>19?5:0)-upper.reduce((s,n,i)=>s+(prev.length?Math.min(...prev.map(v=>Math.abs(n-v))):Math.abs(n-57))*.18,0);if(!best||score>best.score)best={score,notes};
 }
 return best?.notes||[];
}
function prefs(raw){const valid={};if(!raw||typeof raw!=='object'||Array.isArray(raw))return valid;for(const [id,p] of Object.entries(raw).slice(-200)){if(!id||id.length>512||['__proto__','constructor','prototype'].includes(id)||!p||!mods.includes(p.style)||!Number.isInteger(p.volume)||p.volume<0||p.volume>100||typeof p.enabled!=='boolean')continue;valid[id]={enabled:p.enabled,style:p.style,volume:p.volume};}return valid;}
function setting(raw){return {enabled:raw?.enabled===true,style:mods.includes(raw?.style)?raw.style:'sustained',volume:Number.isInteger(raw?.volume)&&raw.volume>=0&&raw.volume<=100?raw.volume:42};}
function generate({chords,starts,end,sounding,melody,meters=[],meter=[4,4],style='sustained',volume=42,offset=0,limit=Infinity}){
 if(!chords?.some(c=>Number.isInteger(c.root))||!starts?.length||!(end>0)||!mods.includes(style)||volume<=0)return [];
 const active=union(sounding,end),out=[];let ci=0,prev=[],ch=null;
 const chordAt=b=>{while(ci<chords.length&&chords[ci].beat<=b+EPS)ch=chords[ci++];return ch;};
 const notes=melody.filter(n=>Number.isInteger(n.midi)&&n.duration>0).sort((a,b)=>a.beat-b.beat);let mi=0,si=0;
 function emit(c,a,b,type,step){
  while(si<active.length&&active[si][1]<=a+EPS)si++;
  for(let j=si;j<active.length&&active[j][0]<b-EPS;j++){
   const lo=Math.max(a,active[j][0],offset),hi=Math.min(b,active[j][1],limit);if(hi<=lo+EPS)continue;
   while(mi<notes.length&&notes[mi].beat+notes[mi].duration<=lo+EPS)mi++;
   let ceiling=128;for(let i=mi;i<notes.length&&notes[i].beat<hi-EPS;i++)if(notes[i].beat+notes[i].duration>lo+EPS)ceiling=Math.min(ceiling,notes[i].midi);
   const v=voicing(c,ceiling,prev);if(!v.length)continue;prev=v;
   const selected=type==='bass'?[v[0]]:type==='arp'?[v[step%v.length]]:v;
   for(const m of selected){if(out.length>=40000)throw Error('Acompañamiento armonizado demasiado extenso.');out.push({midi:m,beat:lo-offset,duration:hi-lo,timbre:'piano',harmonized:true,ensemble:true,trackId:'written-harmony',volume,mixVolume:volume,velocity:type==='bass'?66:59,playback:{velocity:type==='bass'?66:59}});}
  }
 }
 for(const [i,start] of starts.entries()){
  const finish=starts[i+1]??end;if(finish<=offset||start>=limit){chordAt(finish-EPS);continue;}
  const m=meters.filter(x=>x.beat<=start+EPS).at(-1),den=Number(m?.denom||m?.denominator||m?.meter?.[1]||m?.value?.[1]||meter[1])||4,unit=4/den;
  const split=[start,...chords.filter(c=>c.beat>start+EPS&&c.beat<finish-EPS).map(c=>c.beat),finish];
  for(let j=0;j<split.length-1;j++){const a=split[j],b=split[j+1],c=chordAt(a);if(!Number.isInteger(c?.root))continue;
   if(style==='sustained'){emit(c,a,b,'all',0);continue;}
   const step=style==='half'?2:style==='quarter'?1:style==='arpeggio'?Math.min(.5,unit):style==='waltz'?unit:style==='ballad'?unit:Math.min(.5,unit),n=Math.ceil((b-a)/step-EPS);
   for(let k=0;k<n;k++){const x=a+k*step,y=Math.min(b,x+step),pos=Math.round((x-start)/step),kind=style==='arpeggio'?'arp':style==='waltz'?(pos%3===0?'bass':'upper'):style==='ballad'?(pos%2===0?'bass':'upper'):style==='pop'?(pos%4===0?'bass':pos%2===0?'upper':'all'):'all';emit(c,x,y,kind,k);}
  }
 }
 return out.sort((a,b)=>a.beat-b.beat||a.midi-b.midi);
}
return Object.freeze({PEDAL_OFF,suppressedRanges,expandRanges,stripAutoPedal,mods,labels,chord,blankPlaceholder,flattenNative,flattenNativeKeys,mergeNativeKeys,mergeNative,replaceNativeZip,compressNativeZip,read,expand,voicing,generate,prefs,setting});
});
