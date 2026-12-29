/* Portable, data-only books. No profile, scores, calibration, or user settings. */
(function(root){
'use strict';
const FORMAT='practica-libro',VERSION=1,MAX_FILE=64*1024*1024,MAX_ITEM=12*1024*1024,MAX_BYTES=44*1024*1024,MAX_LESSONS=200,MAX_SECTIONS=100;
const fail=m=>{throw Error(m)};
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&[null,Object.prototype].includes(Object.getPrototypeOf(v));
const plain=(v,max,required=false,multi=false)=>{if(typeof v!=='string'||v.length>max||required&&!v.trim()||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(v)||!multi&&/[\r\n\t]/.test(v))fail('Texto no válido en el libro.');return v;};
const name=v=>plain(v,80,true);
const identifier=v=>typeof v==='string'&&/^[\w.:-]{1,180}$/.test(v)&&!['constructor','prototype','__proto__'].includes(v);
const filename=(v)=>{plain(v,240,true);if(/[\\/:*?"<>|]/.test(v)||/^\.+$/.test(v)||!(/\.(?:mscz|mscx|mxl|musicxml|xml|mid|midi)$/i.test(v)))fail('Nombre de archivo musical no válido.');return v;};
const integer=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
const number=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const codec=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true});
const b64=bytes=>{let s='';for(let i=0;i<bytes.length;i+=0x8000)s+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return root.btoa(s);};
const decode64=s=>{if(typeof s!=='string'||!s.length||s.length>Math.ceil(MAX_ITEM/3)*4||s.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(s))fail('Contenido base64 no válido.');let raw;try{raw=root.atob(s)}catch{fail('Contenido base64 no válido.')}const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));if(bytes.length>MAX_ITEM||b64(bytes)!==s)fail('Archivo musical dañado o demasiado grande.');return bytes;};
const digest=async bytes=>{if(!root.crypto?.subtle)fail('Este navegador no permite verificar la integridad del libro.');return [...new Uint8Array(await root.crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');};
const same=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
const isBytes=v=>v instanceof Uint8Array&&v.length&&v.length<=MAX_ITEM;
function sourceType(bytes,format,rawOriginal=false){
 if(!isBytes(bytes))fail('Fuente musical vacía o demasiado grande.');
 if(format==='midi'&&!(bytes[0]===77&&bytes[1]===84&&bytes[2]===104&&bytes[3]===100))fail('La fuente MIDI no es válida.');
 if(format==='musicxml'){
  if(![60,0,9,10,13,32,0xff,0xfe,0xef].includes(bytes[0]))fail('La fuente MusicXML no es válida.');
  // The canonical rendering copy comes from the existing normalized
  // MusicXML parser. Do not send untrusted external XML directives to
  // the notation engine. The byte-exact raw original stays inert.
  if(!rawOriginal){
   let text;try{text=decoder.decode(bytes)}catch{fail('La fuente de lectura MusicXML debe estar en UTF-8.');}
   if(/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet|<\s*(?:[\w.-]+:)?script\b|<\s*xi:include\b/i.test(text))fail('La fuente de lectura contiene instrucciones XML externas no admitidas.');
  }
 }
 if(format==='internal')internalModel(JSON.parse(decoder.decode(bytes)));
 if(!['midi','musicxml','internal'].includes(format))fail('Formato musical no admitido.');
}
function checkOriginal(bytes,file){
 const ext=file.split('.').pop().toLowerCase();
 if(['mid','midi'].includes(ext))sourceType(bytes,'midi');
 else if(['mscz','mxl'].includes(ext)){
  if(bytes.length<22||bytes[0]!==80||bytes[1]!==75||bytes[2]!==3||bytes[3]!==4)fail('El original comprimido no es un archivo ZIP musical válido.');
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);let end=-1;
  for(let i=bytes.length-22;i>=Math.max(0,bytes.length-22-65535);i--)if(v.getUint32(i,true)===0x06054b50&&i+22+v.getUint16(i+20,true)===bytes.length){end=i;break;}
  if(end<0||v.getUint16(end+4,true)||v.getUint16(end+6,true))fail('El original ZIP está incompleto.');
  const count=v.getUint16(end+10,true),start=v.getUint32(end+16,true),size=v.getUint32(end+12,true);
  if(!count||count>4096||count!==v.getUint16(end+8,true)||start+size>end)fail('El original ZIP no es válido.');
  let at=start,total=0;for(let i=0;i<count;i++){
   if(at+46>start+size||v.getUint32(at,true)!==0x02014b50)fail('El directorio ZIP original no es válido.');
   const flags=v.getUint16(at+8,true),length=v.getUint16(at+28,true),extra=v.getUint16(at+30,true),comment=v.getUint16(at+32,true),offset=v.getUint32(at+42,true);
   const next=at+46+length+extra+comment;if(!length||next>start+size||offset+30>start||v.getUint32(offset,true)!==0x04034b50||flags&1)fail('El original ZIP contiene entradas no admitidas.');
   const path=new TextDecoder().decode(bytes.subarray(at+46,at+46+length));if(/^[\/]|^[A-Za-z]:|\\|(?:^|\/)\.\.(?:\/|$)|[\x00-\x1f]/.test(path))fail('El original ZIP contiene una ruta no segura.');
   total+=v.getUint32(at+24,true);if(total>128*1024*1024)fail('El original ZIP declara demasiado contenido descomprimido.');at=next;
  }
 }
 else sourceType(bytes,'musicxml',true); // XML/MSCX signature, never executed or rendered raw.
}
function internalModel(v){
 if(!obj(v)||v.format!=='practica-score-internal'||v.version!==1||!number(v.bpm,15,350)||!Array.isArray(v.meter)||v.meter.length!==2||!integer(v.meter[0],1,32)||![1,2,4,8,16,32,64].includes(v.meter[1])||v.fifths!==null&&!integer(v.fifths,-7,7)||typeof v.grandStaff!=='boolean'||!Array.isArray(v.tracks)||!v.tracks.length||v.tracks.length>32)fail('La fuente musical interna no es válida.');
 let count=0;const tracks=v.tracks.map(t=>{
  if(!obj(t)||!Array.isArray(t.notes)||!t.notes.length||(count+=t.notes.length)>60000)fail('La fuente interna contiene demasiadas notas.');
  const notes=t.notes.map(n=>{
   if(!obj(n)||Object.keys(n).some(k=>!['midi','beat','duration','expr'].includes(k))||!integer(n.midi,0,127)||!number(n.beat,0,100000)||!number(n.duration,.000001,100000)||n.beat+n.duration>100000)fail('Hay una nota interna no válida o con datos que no se pueden conservar con exactitud.');
   let expr;
   if(n.expr!==undefined){
    const flags=['staccato','legato','slurStart','slurStop','accent','strongAccent','tenuto','staccatissimo','tied'];
    const dynamics=['pppp','ppp','pp','p','mp','mf','f','ff','fff','ffff','fp','sf','sfp','sfpp','sfz','sffz','rf','rfz','fz'];
    if(!obj(n.expr)||Object.keys(n.expr).some(k=>k==='dyn'?!dynamics.includes(n.expr[k]):!flags.includes(k)||typeof n.expr[k]!=='boolean'))fail('La expresión de una nota interna no es compatible.');
    expr={...n.expr};
   }
   return {midi:n.midi,beat:n.beat,duration:n.duration,...(expr?{expr}:{})};
  });
  return {name:plain(t.name,160,true),notes};
 });
 if(v.grandStaff){
  if(tracks.length!==3)fail('La fuente interna de piano debe conservar ambas manos.');
  const key=n=>[n.midi,n.beat,n.duration].join('/');
  if(tracks[0].notes.map(key).sort().join('|')!==tracks.slice(1).flatMap(t=>t.notes).map(key).sort().join('|'))fail('Las voces internas de piano no coinciden.');
 }
 return {format:v.format,version:1,bpm:v.bpm,meter:v.meter.slice(),fifths:v.fifths,grandStaff:v.grandStaff,tracks};
}
function fromInternal(p){
 const raw=internalModel({format:'practica-score-internal',version:1,bpm:p.bpm,meter:p.meter,fifths:p.fifths??null,grandStaff:p.id==='chords'||p.bookInternalKind==='grand-staff',tracks:p.tracks.map(t=>({name:t.name,notes:t.notes}))});
 return {format:'internal',bytes:codec.encode(JSON.stringify(raw))};
}
function toInternal(bytes){
 const p=internalModel(JSON.parse(decoder.decode(bytes)));
 return {id:'book-internal',bpm:p.bpm,meter:p.meter,tempi:[{beat:0,value:p.bpm}],meters:[{beat:0,value:p.meter}],tracks:p.tracks,warnings:[],...(p.fifths!==null?{fifths:p.fifths}:{}),bookInternalKind:p.grandStaff?'grand-staff':'melodic'};
}
function tempoChoices(v){
 if(v===undefined)return undefined;
 if(!Array.isArray(v)||v.length>8000||v.some(x=>!obj(x)||!number(x.beat,0,100000)||!number(x.value,0.000001,100000))||new Set(v.map(x=>x.beat)).size!==v.length)fail('Selección de tempo del libro no válida.');
 return v.map(({beat,value})=>({beat,value}));
}
// Only data, never markup or arbitrary properties; actual pitch/time
// compatibility is verified against the current challenge at playback.
function compactMeta(v,capacity=12){
 if(v===undefined)return undefined;
 const white=m=>![1,3,6,8,10].includes(m%12);
 if(!obj(v)||v.version!==1||(v.capacity??12)!==capacity||typeof v.signature!=='string'||!/^[0-9a-f]{16}$/.test(v.signature)||!integer(v.lo,0,127)||!integer(v.hi,v.lo,127)||!white(v.lo)||!white(v.hi)||Array.from({length:v.hi-v.lo+1},(_,i)=>v.lo+i).filter(white).length!==capacity||!Array.isArray(v.keys)||!v.keys.length||v.keys.length>30000||v.keys.some(m=>!integer(m,v.lo,v.hi)))fail('Adaptación compacta no válida en el libro.');
 return {version:1,...(capacity===12?{}:{capacity}),signature:v.signature,lo:v.lo,hi:v.hi,keys:v.keys.slice()};
}
function compactMaps(v){if(!obj(v)||Object.keys(v).length>63)fail('Adaptaciones no válidas.');const out={};for(const [k,map] of Object.entries(v)){const n=Number(k);if(!integer(n,13,75)||String(n)!==k)fail('Registro de teclado no válido.');out[k]=compactMeta(map,n);}return out;}
function parcIdentity(v){if(!obj(v)||typeof v.title!=='string'||typeof v.composer!=='string'||!(v.edition===null||typeof v.edition==='string'&&/^linked:[a-f0-9]{64}$/.test(v.edition)))fail('Identidad Arcade no válida.');return {title:plain(v.title,140),composer:plain(v.composer,100),edition:v.edition};}
function meta(v,known){
 if(!obj(v))fail('Faltan los datos de una lección.');
 const difficultyOverride=v.difficultyOverride==='Intermedio'?'Intermedia':v.difficultyOverride;if(difficultyOverride!==undefined&&!['Muy fácil','Fácil','Intermedia','Difícil','Experta'].includes(difficultyOverride))fail('Dificultad manual no válida.');
 const category=v.category;if(category!==undefined&&!['none','soundtrack','videogames','classical','popular','jazz','traditional','study','other','legacy'].includes(category))fail('Categoría de partitura no válida.');
 const instruments=v.instruments===null?null:v.instruments;
 if(instruments!==null&&(!Array.isArray(instruments)||!instruments.length||instruments.length>64||instruments.some(x=>!identifier(x)||known&&!known.has(x))))fail('El libro contiene un instrumento no reconocido.');
 return {...(difficultyOverride!==undefined?{difficultyOverride}:{}),...(category!==undefined?{category}:{}),title:plain(v.title,140,true),subtitle:plain(v.subtitle||'',140),composer:plain(v.composer||'',100),performer:plain(v.performer||'',100),description:plain(v.description||'',5000,false,true),style:plain(v.style||'',100),film:plain(v.film||'',100),...(v.game!==undefined?{game:plain(v.game,100)}:{}),type:plain(v.type||'',100),instruments:instruments===null?null:[...new Set(instruments)],order:v.order===null?null:integer(v.order,1,10000000)?v.order:fail('Orden de lección no válido.'),museScoreNative:v.museScoreNative===true,scanEdited:v.scanEdited===true,scanNavigation:v.scanNavigation===true,scanInst:v.scanInst&&(!known||known.has(v.scanInst))&&identifier(v.scanInst)?v.scanInst:'',...(v.tempoChoices!==undefined?{tempoChoices:tempoChoices(v.tempoChoices)}:{}),...(v.arcadeOnly===true?{arcadeOnly:true}:{}),...(v.arcadeMidiNative===true?{arcadeMidiNative:true}:{}),...(v.arcadeMidiEdits!==undefined?{arcadeMidiEdits:(root.PracticaArcade||(typeof module==='object'&&module.exports?require('./piano-arcade.js'):null)).nativeNoteEditsShape(v.arcadeMidiEdits)}:{}),...(v.arcadeMidiCustom!==undefined?{arcadeMidiCustom:(root.PracticaArcade||(typeof module==='object'&&module.exports?require('./piano-arcade.js'):null)).nativeCustomShape(v.arcadeMidiCustom)}:{}),...(v.arcadeParcSpec!==undefined?{arcadeParcSpec:(root.PracticaParc||(typeof module==='object'&&module.exports?require('./arcade-parc.js'):null)).spec(v.arcadeParcSpec)}:{}),...(v.arcadeCodeIdentity!==undefined?{arcadeCodeIdentity:parcIdentity(v.arcadeCodeIdentity)}:{}),...(v.arcadeParcSelection!==undefined?{arcadeParcSelection:integer(v.arcadeParcSelection,-1,255)?v.arcadeParcSelection:fail('Pista Arcade no válida.')}:{}) ,...(v.arcadeCompact!==undefined?{arcadeCompact:compactMeta(v.arcadeCompact)}:{}),...(v.arcadeCompactMaps!==undefined?{arcadeCompactMaps:compactMaps(v.arcadeCompactMaps)}:{}),...(v.arcadePrincipal!==undefined?{arcadePrincipal:(root.PracticaVoiceTrack||(typeof module==='object'&&module.exports?require('./voice-track.js'):null)).configShape(v.arcadePrincipal)}:{})};
}
function folder(v){
 if(!obj(v))fail('Faltan los datos del libro.');
 return {name:name(v.name),author:plain(v.author||'',100),description:plain(v.description||'',2000,false,true)};
}
function sections(v){
 if(!Array.isArray(v)||v.length>MAX_SECTIONS)fail('Demasiadas secciones en el libro.');
 const ids=new Set(),siblings=new Set();const result=v.map(s=>{
  if(!obj(s)||!identifier(s.id)||ids.has(s.id)||typeof s.parent!=='string'||s.parent&&!identifier(s.parent)||!['book','folder'].includes(s.kind))fail('Sección de libro no válida.');
  ids.add(s.id);const f=folder(s),key=s.parent+'\x00'+f.name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();if(siblings.has(key))fail('Secciones duplicadas.');siblings.add(key);
  return {...f,id:s.id,parent:s.parent,kind:s.kind};
 });
 for(const s of result){let p=s.parent,seen=new Set([s.id]);while(p){if(seen.has(p)||seen.size>20)fail('Secciones cíclicas o demasiado profundas.');seen.add(p);const parent=result.find(x=>x.id===p);if(!parent)fail('Falta una sección superior.');p=parent.parent;}}
 return result;
}
async function encodeSource(s){
 if(!obj(s))fail('Falta la fuente musical.');
 sourceType(s.bytes,s.format);
 const encoded={format:s.format,bytes:b64(s.bytes),sha256:await digest(s.bytes)};
 if(s.originalFile){
  const n=filename(s.originalFile.name),raw=s.originalFile.bytes;if(!isBytes(raw))fail('El original excede el límite.');checkOriginal(raw,n);
  encoded.original={name:n,...(same(raw,s.bytes)?{same:true}:{bytes:b64(raw),sha256:await digest(raw)})};
 }
 return encoded;
}
async function decodeSource(s,budget){
 if(!obj(s)||typeof s.sha256!=='string'||!/^[0-9a-f]{64}$/.test(s.sha256))fail('Fuente musical sin verificación de integridad.');
 const bytes=decode64(s.bytes);budget.used+=bytes.length;if(budget.used>MAX_BYTES)fail('El libro supera el límite de archivos musicales.');sourceType(bytes,s.format);
 if(await digest(bytes)!==s.sha256)fail('La fuente musical está dañada.');
 const out={format:s.format,bytes};
 if(s.original!==undefined){
  if(!obj(s.original))fail('Archivo original no válido.');
  const n=filename(s.original.name);let raw;
  if(s.original.same===true){if(s.original.bytes!==undefined||s.original.sha256!==undefined)fail('Original duplicado no válido.');raw=bytes;}
  else{raw=decode64(s.original.bytes);budget.used+=raw.length;if(budget.used>MAX_BYTES)fail('El libro supera el límite de archivos musicales.');if(await digest(raw)!==s.original.sha256)fail('El archivo original está dañado.');}
  checkOriginal(raw,n);out.originalFile={name:n,bytes:raw};
 }
 return out;
}
function linkedMeta(v,known){const m=meta(v,known);return {...m,instruments:null,order:null};}
async function pack({book,sections:groups=[],lessons},known){
 if(!Array.isArray(lessons)||!lessons.length||lessons.length>MAX_LESSONS)fail('El libro debe contener entre 1 y '+MAX_LESSONS+' lecciones.');
 const b=folder(book),g=sections(groups),ids=new Set(g.map(s=>s.id)),result=[];let used=0;
 for(const l of lessons){
  if(typeof l.section!=='string'||l.section&&!ids.has(l.section))fail('La lección no pertenece a una sección válida.');
  const m=meta(l.meta,known),s=l.source;
  if(!isBytes(s?.bytes))fail('Falta la fuente original de '+m.title+'.');
  used+=s.bytes.length;if(s.originalFile&&!same(s.originalFile.bytes,s.bytes))used+=s.originalFile.bytes.length;if(used>MAX_BYTES)fail('El libro supera el límite de archivos musicales.');
  let arcade;
  if(l.arcade!==undefined){const a=l.arcade;if(!obj(a)||!isBytes(a.source?.bytes)||!['midi','musicxml','internal'].includes(a.source.format))fail('Versión Arcade no válida.');used+=a.source.bytes.length;if(a.source.originalFile&&!same(a.source.originalFile.bytes,a.source.bytes))used+=a.source.originalFile.bytes.length;if(used>MAX_BYTES)fail('El libro supera el límite de archivos musicales.');arcade={meta:linkedMeta(a.meta,known),source:await encodeSource(a.source)};}
  result.push({section:l.section,meta:m,source:await encodeSource(s),...(arcade?{arcade}:{})});
 }
 const json=JSON.stringify({format:FORMAT,version:VERSION,book:b,sections:g,lessons:result});
 if(codec.encode(json).length>MAX_FILE)fail('El libro supera 64 MB. Divide el repertorio en dos libros.');
 return json;
}
async function unpack(input,known){
 if(typeof input!=='string'||input.length>MAX_FILE||codec.encode(input).length>MAX_FILE)fail('El libro supera 64 MB.');
 let data;try{data=JSON.parse(input)}catch{fail('El archivo no contiene un libro Práctica válido.')}
 if(!obj(data)||data.format!==FORMAT||data.version!==VERSION||!Array.isArray(data.lessons)||!data.lessons.length||data.lessons.length>MAX_LESSONS)fail('Versión o formato de libro no compatible.');
 const b=folder(data.book),g=sections(data.sections),ids=new Set(g.map(s=>s.id)),budget={used:0},lessons=[];
 for(const l of data.lessons){if(!obj(l)||typeof l.section!=='string'||l.section&&!ids.has(l.section))fail('Lección fuera de una sección válida.');let arcade;if(l.arcade!==undefined){if(!obj(l.arcade)||!['midi','musicxml','internal'].includes(l.arcade.source?.format))fail('Versión Arcade no válida.');arcade={meta:linkedMeta(l.arcade.meta,known),source:await decodeSource(l.arcade.source,budget)};}lessons.push({section:l.section,meta:meta(l.meta,known),source:await decodeSource(l.source,budget),...(arcade?{arcade}:{})});}
 return {book:b,sections:g,lessons};
}
const BATCH_FORMAT='practica-partituras';
// Reuse the validated, integrity-checked source codec. The portable batch
// intentionally has no book, folder or personal history attached.
async function packBatch(lessons,known){
 const validated=JSON.parse(await pack({book:{name:'Lote'},lessons:lessons.map(l=>({...l,section:''}))},known));
 const json=JSON.stringify({format:BATCH_FORMAT,version:VERSION,lessons:validated.lessons.map(({section,...l})=>l)});
 if(codec.encode(json).length>MAX_FILE)fail('El lote supera 64 MB. Divide la selección.');
 return json;
}
async function unpackBatch(input,known){
 if(typeof input!=='string'||input.length>MAX_FILE||codec.encode(input).length>MAX_FILE)fail('El lote supera 64 MB.');
 let data;try{data=JSON.parse(input)}catch{fail('Archivo de lote no válido.')}
 if(!obj(data)||data.format!==BATCH_FORMAT||data.version!==VERSION||!Array.isArray(data.lessons)||!data.lessons.length||data.lessons.length>MAX_LESSONS)fail('Formato o versión de lote no compatible.');
 const validated=await unpack(JSON.stringify({format:FORMAT,version:VERSION,book:{name:'Lote'},sections:[],lessons:data.lessons.map(l=>({...l,section:''}))}),known);
 return validated.lessons;
}
const api={FORMAT,VERSION,BATCH_FORMAT,MAX_FILE,MAX_LESSONS,pack,unpack,packBatch,unpackBatch,fingerprint:digest,encodeLinkedSource:async s=>{if(!['midi','musicxml','internal'].includes(s?.format))fail('Formato Arcade no válido.');return encodeSource(s);},decodeLinkedSource:async s=>{if(!['midi','musicxml','internal'].includes(s?.format))fail('Formato Arcade no válido.');return decodeSource(s,{used:0});},fromInternal,toInternal};
if(typeof module==='object'&&module.exports)module.exports=api;else root.PracticaPortableBooks=Object.freeze(api);
})(globalThis);
