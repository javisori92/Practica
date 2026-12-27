/* Durable repertory. Keep the old localStorage value until IndexedDB has
   committed and returned the identical data. Never expire authored scores. */
(function(root){
'use strict';
const KEY='pulso.v1.pieces',DB='practica-catalog',STORE='catalog',ROW='pieces';
const conflict=()=>Error('El repertorio cambió en otra ventana. Cierra las demás pestañas y vuelve a abrir Práctica.');
function validate(raw){
 if(raw===null)return null;
 if(typeof raw!=='string')throw Error('El repertorio no tiene un formato válido.');
 const rows=JSON.parse(raw);
 if(!Array.isArray(rows)||rows.some(p=>!p||typeof p.id!=='string')||new Set(rows.map(p=>p.id)).size!==rows.length)throw Error('El repertorio no tiene un formato válido. No se modificarán tus partituras.');
 return raw;
}
function create({storage,indexedDB,dbName=DB}={}){
 let dbPromise,initial,cached=null;
 const legacy=()=>storage.getItem(KEY);
 function db(){
  if(!dbPromise)dbPromise=new Promise((res,rej)=>{
   const r=indexedDB.open(dbName,1);
   r.onupgradeneeded=()=>r.result.createObjectStore(STORE);
   r.onerror=()=>rej(r.error||Error('No se pudo abrir la base de datos.'));
   r.onblocked=()=>rej(Error('Cierra las otras pestañas de Práctica.'));
   r.onsuccess=()=>{const d=r.result;d.onversionchange=()=>d.close();res(d);};
  });
  return dbPromise;
 }
 async function transaction(mode,action){
  const d=await db();
  return new Promise((res,rej)=>{
   let tx,r,value,reason;
   try{tx=d.transaction(STORE,mode);const st=tx.objectStore(STORE);r=st.get(ROW);
    tx.oncomplete=()=>res(value);
    tx.onabort=tx.onerror=()=>{const error=reason||tx.error;if(error?.name==='QuotaExceededError')rej(Error('No hay espacio para guardar el repertorio local. Conserva tus archivos y vuelve a intentarlo.'));else rej(error||Error('No se pudo guardar el repertorio.'));};
    r.onsuccess=()=>{try{value=action(st,r.result)}catch(e){reason=e;try{tx.abort()}catch{rej(e)}}};
   }catch(e){rej(e)}
  });
 }
 function ready(){
  if(!initial)initial=(async()=>{
   const old=validate(legacy());cached=old;
   const migrated=await transaction('readwrite',(st,row)=>{
    if(row===undefined||row.raw===null&&old!==null){st.put({raw:old},ROW);return old;}
    const raw=validate(row.raw);cached=raw;
    if(old!==null&&raw!==old)throw conflict();
    return raw;
   });
   // Verify the persisted copy independently, not merely the put request.
   const verified=await transaction('readonly',(_st,row)=>validate(row?.raw??null));
   cached=verified;
   if(old!==null){
    if(verified!==migrated||legacy()!==old)throw conflict();
    storage.removeItem(KEY);
   }
   return verified;
  })();
  return initial;
 }
 async function read(){
  await ready();
  const raw=await transaction('readonly',(_st,row)=>validate(row?.raw??null));
  cached=raw;
  // A pre-upgrade tab must not silently overwrite an already migrated catalog.
  if(legacy()!==null)throw conflict();
  return raw;
 }
 async function commit(expected,next){
  await ready();validate(next);
  const raw=await transaction('readwrite',(st,row)=>{
   if(legacy()!==null||(row?.raw??null)!==expected)throw conflict();
   if(next!==expected)st.put({raw:next},ROW);
   return next;
  });
  cached=raw;return raw;
 }
 return Object.freeze({ready,read,commit,peek:()=>cached,rows:()=>JSON.parse(cached??'[]')});
}
const api={KEY,DB,STORE,ROW,create,validate};
if(typeof module==='object'&&module.exports)module.exports=api;
else{let storage,idb;try{storage=root.localStorage;idb=root.indexedDB}catch{}root.PracticaCatalog=Object.freeze({...api,store:create({storage,indexedDB:idb})});}
})(globalThis);
