/* Presentation metadata is separate from the music and never changes the score id. */
((root)=>{
 'use strict';
 const clean=(value,limit=120)=>String(value??'').normalize('NFC').replace(/[\x00-\x1f\x7f]/g,' ').replace(/\s+/gu,' ').trim().slice(0,limit);
 const normalized=(value={})=>({title:clean(value.title,140),subtitle:clean(value.subtitle,140),composer:clean(value.composer,100)});
 const text=node=>clean(node?.textContent,140);
 const same=(a,b)=>clean(a).toLocaleLowerCase('es')===clean(b).toLocaleLowerCase('es');
 const descendants=(node,name)=>Array.from(node?.getElementsByTagNameNS?.('*',name)||[]);
 const children=(node,name)=>Array.from(node?.children||[]).filter(n=>!name||n.localName===name);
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
 // Display/export projections keep music and all non-heading credits intact.
 // Only typed roles and exact legacy matches on the first page are changed.
 function projectDocument(doc,value={}){
  const r=doc?.documentElement;if(!r||!['score-partwise','score-timewise'].includes(r.localName)||doc.querySelector('parsererror'))return false;
  const one=(n,k)=>children(n,k)[0],make=(n,k,v)=>{const a=doc.createElementNS(n.namespaceURI,k);if(v!==undefined)a.textContent=v;return a;};
  const actual=fromDocument(doc),meta=normalized({title:typeof value.title==='string'?value.title:actual.title,subtitle:typeof value.subtitle==='string'?value.subtitle:actual.subtitle,composer:typeof value.composer==='string'?value.composer:actual.composer});
  let changed=false;const write=(node,v)=>{if(node.textContent!==v){node.textContent=v;changed=true;}};
  const work=one(r,'work'),workTitle=one(work,'work-title'),movement=one(r,'movement-title'),ident=one(r,'identification'),creators=children(ident,'creator').filter(a=>['composer','author'].includes((a.getAttribute('type')||'').toLowerCase()));
  const roles={title:[text(workTitle),text(movement),actual.title],subtitle:[actual.subtitle],composer:[...creators.map(text),actual.composer]};
  const firstCredits=children(r,'credit').filter(c=>!c.hasAttribute('page')||c.getAttribute('page')==='1'),groups={title:[],subtitle:[],composer:[]};
  for(const c of firstCredits){const types=children(c,'credit-type').map(a=>text(a).toLowerCase()),words=children(c,'credit-words');if(!words.length||children(c,'credit-image').length)continue;const role=types.length&&types.every(t=>t===types[0])?({title:'title',subtitle:'subtitle',composer:'composer',author:'composer'})[types[0]]:!types.length?Object.keys(roles).find(k=>roles[k].some(v=>v&&same(v,words.map(text).join(' ')))):null;if(role)groups[role].push(c);}
  if(meta.title){if(workTitle)write(workTitle,meta.title);else if(work){work.append(make(work,'work-title',meta.title));changed=true;}else{const w=make(r,'work');w.append(make(w,'work-title',meta.title));r.insertBefore(w,r.firstElementChild);changed=true;}if(movement&&actual.title!==meta.title)write(movement,meta.title);}
  if(typeof value.composer==='string'||meta.composer){if(creators.length){const first=creators[0];if(meta.composer){if(actual.composer!==meta.composer){write(first,meta.composer);for(const n of creators.slice(1)){n.remove();changed=true;}}}else for(const n of creators){n.remove();changed=true;}}else if(meta.composer){let target=ident;if(!target){target=make(r,'identification');r.insertBefore(target,children(r).find(n=>['defaults','credit','part-list'].includes(n.localName))||null);}const n=make(target,'creator',meta.composer);n.setAttribute('type','composer');target.insertBefore(n,target.firstElementChild);changed=true;}}
  // Old locally-created scores had no physical page layout: use the same
  // documented A4 defaults as new drafts to center heading credits.
  if(!one(r,'defaults')&&(!firstCredits.length||r.querySelector('miscellaneous-field[name="practica-created-score-v1"]'))){const defaults=make(r,'defaults'),sc=make(r,'scaling'),page=make(r,'page-layout'),m=make(r,'page-margins');sc.append(make(r,'millimeters','7'),make(r,'tenths','40'));page.append(make(r,'page-height','1684'),make(r,'page-width','1190'));m.setAttribute('type','both');for(const side of ['left','right','top','bottom'])m.append(make(r,side+'-margin','70'));page.append(m);defaults.append(sc,page);r.insertBefore(defaults,children(r).find(n=>['credit','part-list'].includes(n.localName))||null);changed=true;}
  const layout=r.querySelector('defaults > page-layout'),number=(n,k,f)=>Number(one(n,k)?.textContent)||f,W=number(layout,'page-width',1190),H=number(layout,'page-height',1684),margins=one(layout,'page-margins'),left=number(margins,'left-margin',70),right=number(margins,'right-margin',70),top=number(margins,'top-margin',70);
  const before=one(r,'part-list')||null;
  for(const [role,v] of Object.entries(meta)){
   const rows=groups[role];if(!v){for(const c of rows){c.remove();changed=true;}continue;}
   if(rows.length){const allText=rows.map(c=>children(c,'credit-words').map(text).join(' '));if(allText.includes(v)||allText.join(' · ')===v)continue;const c=rows[0],words=children(c,'credit-words');write(words[0],v);for(const w of words.slice(1)){w.remove();changed=true;}for(const duplicate of rows.slice(1)){duplicate.remove();changed=true;}continue;}
   const c=make(r,'credit');c.setAttribute('page','1');c.append(make(c,'credit-type',role));const word=make(c,'credit-words',v);const align=role==='composer'?'right':'center';word.setAttribute('justify',align);word.setAttribute('halign',align);word.setAttribute('valign','top');word.setAttribute('default-x',String(role==='composer'?W-right:(W+left-right)/2));word.setAttribute('default-y',String(H-top-(role==='title'?0:role==='subtitle'?45:meta.subtitle?82:55)));word.setAttribute('font-size',role==='title'?'22':role==='subtitle'?'13':'12');if(role==='title')word.setAttribute('font-weight','bold');c.append(word);r.insertBefore(c,before);changed=true;
  }
  return changed;
 }
 function projectXml(xml,meta){if(typeof root.DOMParser!=='function')return xml;const doc=new root.DOMParser().parseFromString(xml,'application/xml');return projectDocument(doc,meta)?new root.XMLSerializer().serializeToString(doc):xml;}
 function projectBytes(bytes,meta){if(!bytes?.length)return bytes;const xml=new TextDecoder().decode(bytes),next=projectXml(xml,meta);return next===xml?bytes:new TextEncoder().encode(next);}
 // Native .mscz projection is re-packed by the existing archive helper, so
 // embedded assets and layout remain from the uploaded original.
 function projectNativeDocument(doc,value={}){
  const r=doc?.documentElement,score=children(r,'Score')[0],staff=children(score,'Staff')[0];if(r?.localName!=='museScore'||!staff)return false;
  const one=(n,k)=>children(n,k)[0],make=(n,k,v)=>{const a=doc.createElementNS(n.namespaceURI,k);if(v!==undefined)a.textContent=v;return a;};
  const firstMeasure=one(staff,'Measure'),frames=[];for(const e of children(staff)){if(e===firstMeasure)break;if(e.localName==='VBox')frames.push(e);}
  const map={title:['Title','workTitle'],subtitle:['Subtitle','subtitle'],composer:['Composer','composer']};let changed=false;
  function write(n,v){if(n.textContent!==v){n.textContent=v;changed=true;}}
  function writeText(n,v){if(clean(n.textContent,140)===v)return;const walker=doc.createTreeWalker(n,4),nodes=[];while(walker.nextNode())if(walker.currentNode.nodeValue.trim())nodes.push(walker.currentNode);if(nodes.length){nodes[0].nodeValue=v;for(const a of nodes.slice(1))a.nodeValue='';changed=true;}else write(n,v);}
  for(const [role,[style,key]] of Object.entries(map)){
   if(typeof value[role]!=='string')continue;const v=normalized(value)[role],tags=children(score,'metaTag').filter(n=>n.getAttribute('name')===key),rows=frames.flatMap(f=>children(f,'Text')).filter(n=>same(text(one(n,'style')),style));
   if(tags.length){write(tags[0],v);for(const a of tags.slice(1)){a.remove();changed=true;}}
   else if(v){const a=make(score,'metaTag',v);a.setAttribute('name',key);score.insertBefore(a,children(score).find(n=>['Part','Staff'].includes(n.localName))||null);changed=true;}
   if(!v){for(const row of rows){row.remove();changed=true;}continue;}
   if(rows.length){const n=one(rows[0],'text');if(n)writeText(n,v);for(const a of rows.slice(1)){a.remove();changed=true;}continue;}
   let frame=frames[0];if(!frame){frame=make(staff,'VBox');frame.append(make(frame,'height','10'));staff.insertBefore(frame,firstMeasure||null);frames.push(frame);changed=true;}
   const row=make(frame,'Text');row.append(make(row,'style',style.toLowerCase()));if(role==='composer')row.append(make(row,'align','right,top'));if(role!=='title'){const offset=make(row,'offset');offset.setAttribute('x','0');offset.setAttribute('y',role==='subtitle'?'7.875':value.subtitle?'14.35':'9.5');row.append(offset);}row.append(make(row,'text',v));frame.append(row);changed=true;
  }
  return changed;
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
  const old=loadOverrides(storage);old[id]=normalized(metadata);if(metadata?.arcadeCodeIdentity)try{old[id].arcadeCodeIdentity=root.PracticaParc.identity(metadata.arcadeCodeIdentity)}catch{}if(['Muy fácil','Fácil','Intermedia','Difícil','Experta'].includes(metadata?.difficultyOverride))old[id].difficultyOverride=metadata.difficultyOverride;
  storage.setItem(KEY,JSON.stringify(old));
 }
 const api={normalized,projectDocument,projectXml,projectBytes,projectNativeDocument,fromDocument,fromNativeDocument,fromNotation,fromSource,builtin,missing,fillMissing,loadOverrides,override,KEY};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.PracticaScoreMetadata=Object.freeze(api);
})(globalThis);
