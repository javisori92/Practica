// Notation interchange for Práctica. Preserve native objects unless a whole
// measure can be mapped to its MusicXML timeline without rounding.
(function(root){
'use strict';
const parse=s=>new DOMParser().parseFromString(s,'application/xml'),xml=d=>new XMLSerializer().serializeToString(d);
const all=(x,k)=>Array.from(x?.children||[]).filter(n=>n.localName===k),one=(x,k)=>all(x,k)[0],text=(x,k)=>one(x,k)?.textContent.trim()||'';
function put(x,k,v){const n=x.ownerDocument.createElementNS(x.namespaceURI,k);if(v!=null)n.textContent=v;x.append(n);return n;}
const types={'':'major',m:'minor',m7:'minor-seventh',7:'dominant',maj7:'major-seventh',dim:'diminished',dim7:'diminished-seventh',aug:'augmented','+':'augmented',sus:'suspended-fourth',sus4:'suspended-fourth',sus2:'suspended-second',6:'major-sixth',m6:'minor-sixth',9:'dominant-ninth',m9:'minor-ninth',maj9:'major-ninth',m7b5:'half-diminished',5:'power'};
function parseChord(s){
 s=s.trim().replaceAll('♯','#').replaceAll('♭','b');if(!s)return null;
 const match=/^([A-Ga-g])([b#]?)([^/]*)(?:\/([A-Ga-g])([b#]?))?$/.exec(s);
 if(!match||!Object.hasOwn(types,match[3]))throw Error('Usa un cifrado como C, Em, G7, Dsus4 o F/A.');
 const name=(a,b)=>a&&a.toUpperCase()+b;
 return {root:name(match[1],match[2]),kind:match[3],bass:name(match[4],match[5])};
}
function writeSymbol(m,at,c){
 const n=m.ownerDocument.createElementNS(m.namespaceURI,'harmony');
 const pitch=(k,s)=>{if(!s)return;const x=put(n,k);put(x,k+'-step',s[0]);if(s[1])put(x,k+'-alter',s[1]==='#'?1:-1);};
 pitch('root',c.root);const kind=put(n,'kind',types[c.kind]);if(c.kind)kind.setAttribute('text',c.kind);pitch('bass',c.bass);
 if(at)put(n,'offset',at);
 const ref=[...m.children].find(x=>['note','backup','forward','barline'].includes(x.localName)&&x.getAttribute('location')!=='left');
 m.insertBefore(n,ref||null);
}
function chordAt(m,at){
 let pos=0;for(const x of m.node.children){
  if(x.localName==='harmony'&&pos+Number(text(x,'offset'))===at)return x;
  if(['forward','backup','note'].includes(x.localName)&&!one(x,'chord')&&!one(x,'grace'))pos+=(x.localName==='backup'?-1:1)*Number(text(x,'duration'));
 }
}
function readChord(m,at){
 const h=chordAt(m,at);if(!h)return '';
 const name=k=>text(one(h,k),k+'-step')+({'-1':'b','1':'#'}[text(one(h,k),k+'-alter')]||'');
 return name('root')+(Object.keys(types).find(k=>types[k]===text(h,'kind'))??one(h,'kind')?.getAttribute('text')??'')+(one(h,'bass')?'/'+name('bass'):'');
}
function setChord(m,at,c){chordAt(m,at)?.remove();if(c)writeSymbol(m.node,at,c);}
function tpc(x){
 const i=Number(x);if(x===''||!Number.isInteger(i)||i<6||i>26)return null;
 return 'FCGDAEB'[(i+1)%7]+(i<13?'b':i>=20?'#':'');
}
function restoreChords(raw,source){
 const doc=parse(source),native=parse(new TextDecoder().decode(raw)),staves=all(one(native.documentElement,'Score'),'Staff'),parts=all(doc.documentElement,'part');
 if(parts.length!==1||!staves.length||staves.slice(1).some(x=>x.querySelector('Harmony'))||!native.querySelector('Harmony > harmonyInfo'))return source;
 const measures=all(parts[0],'measure'),originals=all(staves[0],'Measure');if(measures.length!==originals.length)return source;
 const breaks=readBreaks(staves[0]);
 if(breaks.length)applyBreaks(doc,breaks);
 let div=1,span=4;
 const lengths={long:16,breve:8,whole:4,half:2,quarter:1,eighth:.5,'16th':.25,'32nd':.125,'64th':.0625};
 for(const [i,m] of measures.entries()){
  const attr=one(m,'attributes'),time=one(attr,'time');div=Number(text(attr,'divisions'))||div;
  if(time)span=4*Number(text(time,'beats'))/Number(text(time,'beat-type'));
  const original=originals[i],events=[];
  if(!original.querySelector('Harmony'))continue;
  let ok=true;
  for(const voice of all(original,'voice')){
   if(!one(voice,'Harmony'))continue;
   let t=0,ratio=1;
   for(const x of voice.children){
    if(x.localName==='location'){
     const [a,b]=text(x,'fractions').split('/').map(Number);if(!b||one(x,'measures')){ok=false;break;}t+=4*a/b;
    }else if(x.localName==='Tuplet')ratio=Number(text(x,'normalNotes'))/Number(text(x,'actualNotes'));
    else if(x.localName==='endTuplet')ratio=1;
    else if(x.localName==='Chord'||x.localName==='Rest'){
     if(x.querySelector('grace,acciaccatura,appoggiatura'))continue;
     const len=text(x,'durationType'),dots=Number(text(x,'dots'))||0;
     t+=(len==='measure'?span:lengths[len])*ratio*(2-2**(-dots));
    }else if(x.localName==='Harmony'){
     const info=one(x,'harmonyInfo'),kind=text(info,'name'),name=tpc(text(info,'root')),bass=tpc(text(info,'bass')),at=Math.round(t*div);
     if(!name||one(info,'bass')&&!bass||!Object.hasOwn(types,kind)||!(t>=-1e-6&&t<span-1e-6&&Math.abs(t*div-at)<1e-5)){ok=false;break;}
     events.push({at,c:{root:name,kind,bass}});
    }
   }
  }
  if(!ok||events.length!==original.querySelectorAll('Harmony').length||!events.length)continue;
  for(const h of all(m,'harmony'))h.remove();
  for(const e of events.sort((a,b)=>a.at-b.at))writeSymbol(m,e.at,e.c);
 }
 return xml(doc);
}
function readBreaks(staff){
 const rows=[];
 for(const [i,m] of all(staff,'Measure').entries())for(const br of all(m,'LayoutBreak')){
  const type=text(br,'subtype');if(type==='line'||type==='page')rows.push([i+1,type]);
 }
 return rows;
}
function applyBreaks(doc,breaks,offset=0){
 for(const part of all(doc.documentElement,'part')){
  const bars=all(part,'measure');
  for(const [i,bar] of bars.entries()){
   const type=breaks.find(([k])=>k===i-offset)?.[1];let mark=one(bar,'print');
   if(mark){mark.removeAttribute('new-system');mark.removeAttribute('new-page');}
   if(!type)continue;
   if(!mark){mark=put(bar,'print');bar.insertBefore(mark,bar.firstChild);}
   mark.setAttribute(type==='page'?'new-page':'new-system','yes');
  }
 }
}
const metrics={spatium:1.75,enableVerticalSpread:1,minSystemDistance:8.5,maxSystemDistance:15,titleFontSize:22,subTitleFontSize:14,pageWidth:8.19882,pageHeight:11.6024,pagePrintableWidth:7.23425,pageEvenLeftMargin:.482283,pageOddLeftMargin:.482283,pageEvenTopMargin:.482283,pageEvenBottomMargin:.482283,pageOddTopMargin:.482283,pageOddBottomMargin:.482283,pageTwosided:0,staffDistance:6.5,akkoladeDistance:6.5,alignSystemToMargin:1,composerFontSize:10};
async function template(file){
 if(!file?.size||file.size>12*1024*1024)throw Error('Selecciona una plantilla MSCZ de hasta 12 MB.');
 const b=new Uint8Array(await file.arrayBuffer()),raw=await root.PulsoImport.nativeStyle(b);
 if(!raw)throw Error('Elige un MSCZ con estilo de MuseScore 4.');
 const style=parse(new TextDecoder().decode(raw)).querySelector('Style');
 const staff=parse(new TextDecoder().decode(await root.PulsoImport.nativeScoreXml(b,'template.mscz'))).querySelector('Score > Staff');
 if(!style||!staff)throw Error('No se pudo leer la plantilla.');
 const values={};
 for(const k of Object.keys(metrics)){const val=text(style,k);if(val!==''&&Number.isFinite(+val)&&+val>=0&&+val<200)values[k]=+val;}
 return {values,breaks:readBreaks(staff),measures:all(staff,'Measure').length};
}
function fromTemplate(source,plan){
 if(!plan)return source;
 const doc=parse(source),field=put(doc.querySelector('identification > miscellaneous'),'miscellaneous-field',JSON.stringify(plan.values));
 field.setAttribute('name','practica-page-metrics-v1');
 applyBreaks(doc,plan.breaks,doc.querySelector('measure')?.getAttribute('number')==='0'?1:0);
 const m={...metrics,...plan.values},box=doc.querySelector('defaults > page-layout');
 const unit=254/m.spatium;
 for(const [key,value] of Object.entries({'page-width':m.pageWidth,'page-height':m.pageHeight,'left-margin':m.pageOddLeftMargin,'right-margin':m.pageWidth-m.pagePrintableWidth-m.pageOddLeftMargin,'top-margin':m.pageOddTopMargin,'bottom-margin':m.pageOddBottomMargin})){
  const node=box?.querySelector(key);if(node&&value>=0&&Number.isFinite(unit))node.textContent=String(Math.round(unit*value*1000)/1000);
 }
 return xml(doc);
}
// Fetch the notation-free default only for new scores. The service worker
// stores it with the release. Custom MSCZ dimensions take precedence.
let defaultStyle;
async function loadDefaultStyle(){
 if(!defaultStyle)defaultStyle=fetch('score-default.mss?v=1.1.246').then(async response=>{
  if(!response.ok)throw Error('Estilo no disponible.');
  const raw=new Uint8Array(await response.arrayBuffer());
  if(!parse(new TextDecoder().decode(raw)).querySelector('museScore > Style > spatium'))throw Error('Estilo no válido.');
  return raw;
 }).catch(()=>{defaultStyle=null;return null;});
 return defaultStyle;
}
async function formatArchive(data,source){
 if(!source.includes('practica-created-score-v1'))return data;
 const api=root.PracticaWrittenHarmony,base=await loadDefaultStyle();
 if(base&&api&&!source.includes('practica-page-metrics-v1'))return await api.compressNativeZip(data,base,'score_style.mss')||data;
 const raw=base||await root.PulsoImport.nativeStyle(data);
 if(!raw||!api)return data;
 const doc=parse(new TextDecoder().decode(raw)),style=one(doc.documentElement,'Style');
 if(!style)throw Error('El archivo nativo no contiene un estilo válido.');
 let pref={};try{pref=JSON.parse(parse(source).querySelector('[name="practica-page-metrics-v1"]')?.textContent||'{}')||{};}catch{}
 for(const [key,value] of Object.entries(metrics)){
  const input=pref[key];(one(style,key)||put(style,key)).textContent=key!=='composerFontSize'&&Number.isFinite(input)&&input>=0&&input<200?input:value;
 }
 const out=await api.compressNativeZip(data,new TextEncoder().encode(xml(doc)),'score_style.mss');
 if(!out)throw Error('No se pudo guardar la maquetación de la partitura.');
 return out;
}
root.PracticaEngraving=Object.freeze({template,fromTemplate,restoreChords,parseChord,readChord,setChord,formatArchive});
})(window);
