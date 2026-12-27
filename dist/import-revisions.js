/* Identify imported editions, without conflating their rankings. */
((root)=>{
 'use strict';
 const PREFIX='pulso.v1.', PROFILE_KEY='pulso.users.v1';
 const RECORDS=['scores','attempts','expression-best-v1'], PROFILE_RECORDS=['scores','attempts','expression'];
 const norm=s=>typeof s==='string'?s.normalize('NFKC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('es'):'';
 const stem=s=>norm(String(s||'').split(/[\\/]/).pop().replace(/\.(mscz|mscx|mxl|musicxml|xml|mid|midi)$/i,''));
 const generic=s=>!s||/^(?:partitura(?: importada| escaneada)?|sin t[ií]tulo|untitled(?: score)?|new score|score)(?: \d+)?$/i.test(s);
 const source=(p,filename)=>({id:p.id,filename:String(filename||'').slice(0,240),title:p.title});
 const logicalTitle=p=>p.importSource?.title||p.title;
 function matches(p,imported) {
  const candidate=p.importSource||source(p,''), name=stem(candidate.filename), title=norm(candidate.title);
  return imported.filter(x=>x&&x.author==='Partitura importada').map(x=>{
   const old=x.importSource, sameContent=x.id===candidate.id||old?.id===candidate.id;
   const sameName=!generic(name)&&stem(old?.filename)===name;
   const sameTitle=!generic(title)&&(norm(logicalTitle(x))===title||norm(x.title)===title);
   return {piece:x,reason:sameContent?'Mismo contenido':sameName?'Mismo archivo':sameTitle?'Mismo título':''};
  }).filter(x=>x.reason).sort((a,b)=>['Mismo contenido','Mismo archivo','Mismo título'].indexOf(a.reason)-['Mismo contenido','Mismo archivo','Mismo título'].indexOf(b.reason));
 }
 function newId(raw,occupied,random=()=>root.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,12)){
  let id;
  do{id=raw+'-r-'+random();}while(occupied.has(id));
  return id;
 }
 function uniqueTitle(title,existing){
  const names=new Set(existing.map(p=>norm(p.title)));
  if(!names.has(norm(title)))return title;
  let i=2;
  while(names.has(norm(title+' ('+i+')')))i++;
  return title+' ('+i+')';
 }
 function read(storage,key,defaultValue){
  const raw=storage.getItem(key);
  if(raw==null)return {raw:null,value:defaultValue};
  const value=JSON.parse(raw);
  return {raw,value};
 }
 function plan(storage,id){
  const entries=[],counts={scores:0,attempts:0,expression:0,resume:0};
  if(!id)return {entries,counts};
  const filter=(rows,k)=>{
   if(!Array.isArray(rows))throw Error('No se pudieron leer las puntuaciones. No se realizará el reemplazo.');
   const next=rows.filter(r=>r?.pieceId!==id);
   counts[k]+=rows.length-next.length;
   return next;
  };
  const profile=read(storage,PROFILE_KEY,null);
  if(profile.value!==null){
   const data=profile.value;
   if(data.version!==1||!Array.isArray(data.profiles)||data.profiles.some(p=>!p?.data||typeof p.data!=='object'))throw Error('No se pudieron leer los usuarios. No se realizará el reemplazo.');
   for(const p of data.profiles){
    for(const k of PROFILE_RECORDS) if(p.data[k]!==undefined)p.data[k]=filter(p.data[k],k);
    if(p.data.prefs&&typeof p.data.prefs==='object'){
     for(const prefs of Object.values(p.data.prefs)){
      if(prefs?.resume?.pieceId===id){delete prefs.resume;counts.resume++;}
     }
    }
   }
   entries.push({key:PROFILE_KEY,raw:profile.raw,next:JSON.stringify(data)});
  }
  for(const k of RECORDS){
   const old=read(storage,PREFIX+k,null);if(old.value===null)continue;
   const next=filter(old.value,k==='expression-best-v1'?'expression':k);
   entries.push({key:PREFIX+k,raw:old.raw,next:JSON.stringify(next)});
  }
  const legacy=read(storage,PREFIX+'lastLessonRutaV1',null);
  if(legacy.value?.pieceId===id){counts.resume++;entries.push({key:PREFIX+'lastLessonRutaV1',raw:legacy.raw,next:null});}
  return {entries,counts};
 }
 function commit(storage,expectedRaw,nextPieces,replacedId){
  // The catalog and old records are persisted together, or reverted on failure.
  // Never reuse an edition id for new content.
  if(storage.getItem(PREFIX+'pieces')!==expectedRaw)throw Error('El repertorio cambió en otra ventana. Recarga antes de importar.');
  const updates=[{key:PREFIX+'pieces',raw:expectedRaw,next:JSON.stringify(nextPieces)},...plan(storage,replacedId).entries];
  const changed=[];
  try{
   for(const e of updates){
    if(e.raw===e.next)continue;
    if(storage.getItem(e.key)!==e.raw)throw Error('Los datos cambiaron en otra ventana.');
    if(e.next===null)storage.removeItem(e.key);else storage.setItem(e.key,e.next);
    changed.push(e);
   }
  }catch(error){
   for(const e of changed){
    try{if(e.raw===null)storage.removeItem(e.key);else storage.setItem(e.key,e.raw)}catch(_){}
   }
   throw Error('No se pudo guardar la nueva edición. Comprueba el espacio disponible y vuelve a intentarlo.');
  }
 }
 // The catalog now lives in IndexedDB. Do not delete any old score
 // records until the new catalog is durably committed. Roll back on failure.
 async function commitCatalog(catalog,storage,expectedRaw,nextPieces,replacedId){
  const next=JSON.stringify(nextPieces),updates=plan(storage,replacedId).entries,changed=[];
  if(await catalog.read()!==expectedRaw)throw Error('El repertorio cambió en otra ventana. Recarga antes de importar.');
  await catalog.commit(expectedRaw,next);
  try{
   for(const e of updates){
    if(e.raw===e.next)continue;
    if(storage.getItem(e.key)!==e.raw)throw Error('Los datos cambiaron en otra ventana.');
    if(e.next===null)storage.removeItem(e.key);else storage.setItem(e.key,e.next);
    changed.push(e);
   }
  }catch(error){
   let recovered=true;
   for(const e of changed.reverse())try{if(e.raw===null)storage.removeItem(e.key);else storage.setItem(e.key,e.raw)}catch{recovered=false}
   try{await catalog.commit(next,expectedRaw)}catch{recovered=false}
   if(!recovered)throw Error('No se pudo revertir toda la operación. Conserva una copia de seguridad y vuelve a abrir Práctica.');
   throw Error('No se pudo actualizar el historial. No se ha reemplazado la edición anterior.');
  }
 }
 const api={PREFIX,PROFILE_KEY,source,matches,newId,uniqueTitle,plan,commit,commitCatalog};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.PracticaImports=Object.freeze(api);
})(globalThis);
