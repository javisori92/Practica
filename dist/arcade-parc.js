/* Portable Arcade challenge: validated musical source and exact chart identity.
 * No user profile, calibration, records, history or executable content. */
(function(root){
'use strict';
const FORMAT='practica-arcade',VERSION=1,MAX_FILE=64*1024*1024,MAX_KEYS=60000;
const B=()=>root.PracticaPortableBooks||(typeof module==='object'&&module.exports?require('./portable-books.js'):null);
const fail=m=>{throw Error(m)},obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v),code=v=>typeof v==='string'&&/^AR\d+-[a-f0-9]{16}$/.test(v),sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const plain=(v,max)=>typeof v==='string'&&v.length<=max&&!/[\x00-\x1f\x7f]/.test(v);
function identity(v){if(!obj(v)||!plain(v.title,140)||!plain(v.composer,100)||!(v.edition===null||typeof v.edition==='string'&&/^linked:[a-f0-9]{64}$/.test(v.edition)))fail('Identidad del reto Arcade no válida.');return {title:v.title,composer:v.composer,edition:v.edition};}
function selection(v){if(v===null)return null;if(!Number.isInteger(v)||v< -1||v>255)fail('Pista Arcade no válida.');return v;}
const round=v=>Number.isFinite(v)?Math.round(v*1e6):null;
const expr=n=>Object.entries(n.expr||{}).filter(([,v])=>['number','string','boolean'].includes(typeof v)).sort(([a],[b])=>a<b?-1:a>b?1:0);
function musical(n){return [n.midi,round(n.beat),round(n.duration),n.timbre??null,!!n.percussion,!!n.mixMuted,n.mixVolume??null,expr(n),n.playback?.velocity??null,round(n.playback?.sustainUntil)];}
function snapshot(c){
 if(!c||!code(c.code)||!Array.isArray(c.notes)||!c.notes.length||c.notes.length>MAX_KEYS)fail('El reto Arcade no es válido.');
 const l=c.lead||{},r=c.register||{};
 return {code:c.code,variant:c.variant||'full',lead:[round(l.duration),l.count,round(l.unit),l.meterCount],duration:round(c.duration),endBeat:round(c.endBeat),register:[r.lo,r.hi],notes:c.notes.map(n=>[n.midi,n.soundingMidi??null,round(n.at),round(n.end),round(n.targetDuration),round(n.minimum),round(n.fullRatio),round(n.window),round(n.weight),!!n.gold,!!n.long,!!n.staccato,round(n.handoffAt),(n.ornamentSources||[]).map(musical)]),targets:(c.sourceTargets||[]).map(musical),backing:(c.backing||[]).map(musical),pedals:(c.playbackPedals||[]).map(p=>[round(p.beat),p.value]),explicitPedal:!!c.explicitPedal,principalOnlySound:!!c.principalOnlySound,...(c.notes.some(n=>n.linkedSources)?{linkedSources:c.notes.map(n=>(n.linkedSources||[]).map(x=>[musical(x),x.playback?.program??null,x.playback?.bank??null,x.playback?.endVelocity??null,!!x.playback?.quickDecay,x.playback?.measuredVelocity??null]))}:{})};
}
async function chartInfo(c,compact=false){
 const s=snapshot(c),hash=await B().fingerprint(new TextEncoder().encode(JSON.stringify(s)));
 return {code:c.code,sha256:hash,...(compact?{lo:c.register.lo,hi:c.register.hi,keys:c.notes.map(n=>n.midi)}:{})};
}
function chartShape(v,compact=false){
 if(!obj(v)||!code(v.code)||!sha(v.sha256))fail('Código de reto no válido.');
 if(!compact)return {code:v.code,sha256:v.sha256};
 const white=m=>![1,3,6,8,10].includes(m%12);
 if(!Number.isInteger(v.lo)||!Number.isInteger(v.hi)||v.lo<0||v.hi>127||v.lo>v.hi||!white(v.lo)||!white(v.hi)||Array.from({length:v.hi-v.lo+1},(_,i)=>v.lo+i).filter(white).length!==12||!Array.isArray(v.keys)||!v.keys.length||v.keys.length>MAX_KEYS||v.keys.some(m=>!Number.isInteger(m)||m<v.lo||m>v.hi))fail('Mapa compacto no válido.');
 return {code:v.code,sha256:v.sha256,lo:v.lo,hi:v.hi,keys:v.keys.slice()};
}
function spec(v){if(!obj(v)||typeof v.rules!=='string'||!/^AR\d+$/.test(v.rules))fail('Las reglas del reto no son válidas.');const full=chartShape(v.full),compact=v.compact===null?null:chartShape(v.compact,true);if(!full.code.startsWith(v.rules+'-')||compact&&!compact.code.startsWith(v.rules+'-'))fail('Las reglas del reto no coinciden.');return {rules:v.rules,full,compact};}
async function pack({title,identity:who,selection:track=null,lesson,full,compact=null,rules},known){
 if(!plain(title,140)||!title.trim()||typeof rules!=='string'||!/^AR\d+$/.test(rules)||!full?.code?.startsWith(rules+'-')||compact&&!compact.code.startsWith(rules+'-'))fail('Reto Arcade no válido.');
 const payload=JSON.parse(await B().packBatch([{meta:lesson.meta,source:lesson.source}],known));
 const data={format:FORMAT,version:VERSION,rules,title,identity:identity(who),selection:selection(track),full:await chartInfo(full),compact:compact?await chartInfo(compact,true):null,payload};
 const json=JSON.stringify(data);if(new TextEncoder().encode(json).length>MAX_FILE)fail('El archivo .parc supera 64 MB.');return json;
}
async function unpack(input,known){
 if(typeof input!=='string'||input.length>MAX_FILE||new TextEncoder().encode(input).length>MAX_FILE)fail('El archivo .parc supera 64 MB.');
 let d;try{d=JSON.parse(input)}catch{fail('El archivo no contiene un reto .parc válido.');}
 if(!obj(d)||d.format!==FORMAT||d.version!==VERSION||typeof d.rules!=='string'||!/^AR\d+$/.test(d.rules)||!plain(d.title,140)||!d.title.trim())fail('Versión o formato .parc no compatible.');
 const full=chartShape(d.full),compact=d.compact===null?null:chartShape(d.compact,true);
 if(!full.code.startsWith(d.rules+'-')||compact&&!compact.code.startsWith(d.rules+'-'))fail('Las reglas del reto no coinciden.');
 const lessons=await B().unpackBatch(JSON.stringify(d.payload),known);if(lessons.length!==1||lessons[0].arcade)fail('Un .parc debe contener exactamente una fuente Arcade.');
 return {title:d.title,rules:d.rules,identity:identity(d.identity),selection:selection(d.selection),full,compact,lesson:lessons[0]};
}
async function verify(d,full,compact,rules){
 if(d.rules!==rules)fail('Este reto utiliza otra versión de las reglas Arcade. No se puede comparar con las marcas actuales.');
 const a=await chartInfo(full),b=compact?await chartInfo(compact,true):null;
 if(JSON.stringify(a)!==JSON.stringify(d.full)||JSON.stringify(b)!==JSON.stringify(d.compact))fail('El reto no coincide exactamente con la melodía, los tiempos, el acompañamiento o el mapa compacto. No se ha importado.');
 return true;
}
const api={FORMAT,VERSION,MAX_FILE,identity,selection,spec,snapshot,pack,unpack,verify};
if(typeof module==='object'&&module.exports)module.exports=api;else root.PracticaParc=Object.freeze(api);
})(globalThis);
