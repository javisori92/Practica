/* Presentation metadata is separate from the music and never changes the score id. */
((root)=>{
 'use strict';
 const clean=(value,limit=120)=>String(value??'').normalize('NFC').replace(/[\x00-\x1f\x7f]/g,' ').replace(/\s+/gu,' ').trim().slice(0,limit);
 const normalized=(value={})=>({title:clean(value.title,140),subtitle:clean(value.subtitle,140),composer:clean(value.composer,100)});
 const text=node=>clean(node?.textContent,140);
 const same=(a,b)=>clean(a).toLocaleLowerCase('es')===clean(b).toLocaleLowerCase('es');
 const descendants=(node,name)=>Array.from(node?.getElementsByTagNameNS?.('*',name)||[]);
 const children=(node,name)=>Array.from(node?.children||[]).filter(n=>n.localName===name);
 function fromDocument(doc,title){
  const r=doc?.documentElement;
  if(!r||!['score-partwise','score-timewise'].includes(r.localName))return normalized({title});
  const creators=descendants(r,'creator');
  const creator=creators.filter(n=>['composer','author'].includes((n.getAttribute('type')||'').toLowerCase())).map(text).filter(Boolean).join(' · ');
  function credit(kind){
   return descendants(r,'credit').filter(c=>children(c,'credit-type').some(n=>text(n).toLowerCase()===kind))
    .flatMap(c=>children(c,'credit-words').map(text)).filter(Boolean).join(' · ');
  }
  const workTitle=text(descendants(r,'work-title')[0]),movementTitle=text(descendants(r,'movement-title')[0]);
  const finalTitle=clean(title||workTitle||movementTitle||credit('title'),140);
  let subtitle=credit('subtitle');
  if(!subtitle&&movementTitle&&!same(movementTitle,finalTitle))subtitle=movementTitle;
  if(!subtitle&&workTitle&&movementTitle&&!same(workTitle,finalTitle))subtitle=workTitle;
  if(same(subtitle,finalTitle))subtitle='';
  return normalized({title:finalTitle,subtitle,composer:creator||credit('composer')||credit('author')});
 }
 function fromNotation(notation,piece){
  if(notation?.format!=='musicxml'||!notation.bytes)return normalized({title:piece.title});
  try{
   const doc=new DOMParser().parseFromString(new TextDecoder().decode(notation.bytes),'application/xml');
   return fromDocument(doc,piece.title);
  }catch{return normalized({title:piece.title});}
 }
 function builtin(piece){
  const original=String(piece.author||''), split=original.split(' · '), label=split.shift()||'';
  const descriptor=split.join(' · ');
  return normalized({title:piece.title,subtitle:descriptor?descriptor[0].toLocaleUpperCase('es')+descriptor.slice(1):'',
   composer:label==='Ejercicio original'?'Práctica':label==='Melodía tradicional'?'Tradicional':label});
 }
 function missing(piece){return typeof piece.subtitle!=='string'||typeof piece.composer!=='string';}
 function fillMissing(piece,data){
  if(typeof piece.subtitle!=='string')piece.subtitle=data.subtitle||'';
  if(typeof piece.composer!=='string')piece.composer=data.composer||'';
  return piece;
 }
 const KEY='pulso.v1.builtinScoreMetadata';
 function loadOverrides(storage){
  try{const parsed=JSON.parse(storage.getItem(KEY)||'{}');return parsed&&typeof parsed==='object'&&!Array.isArray(parsed)?parsed:{};}catch{return {};}
 }
 function override(storage,id,metadata){
  const old=loadOverrides(storage);old[id]=normalized(metadata);if(['Muy fácil','Fácil','Intermedia','Difícil','Experta'].includes(metadata?.difficultyOverride))old[id].difficultyOverride=metadata.difficultyOverride;
  storage.setItem(KEY,JSON.stringify(old));
 }
 const api={normalized,fromDocument,fromNotation,builtin,missing,fillMissing,loadOverrides,override,KEY};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.PracticaScoreMetadata=Object.freeze(api);
})(globalThis);
