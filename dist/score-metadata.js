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
   const values=descendants(r,'credit').filter(c=>{
    const kinds=children(c,'credit-type').map(n=>text(n).toLowerCase());
    return kinds.includes(kind)&&!kinds.some(k=>k!==kind);
   }).map(c=>children(c,'credit-words').map(text).filter(Boolean).join(' ')).filter(Boolean);
   return values.filter((v,i)=>values.findIndex(w=>same(v,w))===i).join(' · ');
  }
  const workTitle=text(descendants(r,'work-title')[0]),movementTitle=text(descendants(r,'movement-title')[0]);
  const finalTitle=clean(title||workTitle||movementTitle||credit('title'),140);
  // A movement title identifies a movement, not necessarily a subtitle.
  // Never infer a subtitle from untyped credits, lyrics, or another title.
  let subtitle=credit('subtitle');
  if(same(subtitle,finalTitle))subtitle='';
  return normalized({title:finalTitle,subtitle,composer:creator||credit('composer')||credit('author')});
 }
 function fromNativeDocument(doc,title){
  const r=doc?.documentElement;
  if(r?.localName!=='museScore')return normalized({title});
  const score=children(r,'Score')[0];
  if(!score)return normalized({title});
  // Only header text frames preceding the first measure of the first staff.
  const staff=children(score,'Staff')[0],frames=[];
  for(const item of Array.from(staff?.children||[])){
   if(item.localName==='Measure')break;
   if(item.localName==='VBox')frames.push(item);
  }
  const values=frames.flatMap(frame=>children(frame,'Text'))
    .filter(n=>same(text(children(n,'style')[0]),'Subtitle'))
    .map(n=>text(children(n,'text')[0])).filter(Boolean);
  const tags=children(score,'metaTag').filter(n=>same(n.getAttribute('name'),'subtitle')).map(text).filter(Boolean);
  const distinct=v=>v.filter((x,i)=>!same(x,title)&&v.findIndex(y=>same(x,y))===i);
  return normalized({title,subtitle:distinct(values).join(' · ')||distinct(tags).join(' · ')});
 }
 function fromNotation(notation,piece){
  if(notation?.format!=='musicxml'||!notation.bytes)return normalized({title:piece.title});
  try{
   const doc=new DOMParser().parseFromString(new TextDecoder().decode(notation.bytes),'application/xml');
   return fromDocument(doc,piece.title);
  }catch{return normalized({title:piece.title});}
 }
 async function fromSource(notation,piece){
  const converted=fromNotation(notation,piece),raw=notation?.originalFile;
  if(!raw?.bytes||!/\.msc[zx]$/i.test(raw.name||'')||!root.PulsoImport?.nativeScoreXml)return converted;
  try{
   const bytes=await root.PulsoImport.nativeScoreXml(raw.bytes,raw.name);
   const doc=new DOMParser().parseFromString(new TextDecoder().decode(bytes),'application/xml');
   const native=fromNativeDocument(doc,piece.title);
   return {...converted,subtitle:native.subtitle||converted.subtitle};
  }catch{return converted;}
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
 const api={normalized,fromDocument,fromNativeDocument,fromNotation,fromSource,builtin,missing,fillMissing,loadOverrides,override,KEY};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.PracticaScoreMetadata=Object.freeze(api);
})(globalThis);
