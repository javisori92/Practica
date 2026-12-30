/* Disposable, device-local MuseScore render cache. Originals are in a different DB. */
(function(root){
'use strict';
const WEEK=7*24*60*60*1000, LIMIT=24*1024*1024, COUNT=32;
function create({indexedDB=root.indexedDB,crypto=root.crypto,now=()=>Date.now(),version='1',limit=LIMIT,count=COUNT,ttl=WEEK,dbName='practica-engraved-cache'}={}){
 let connection;
 const encoder=new TextEncoder();
 function db(){
  if(!connection)connection=new Promise(resolve=>{
   let settled=false;const finish=v=>{if(settled){v?.close();return}settled=true;clearTimeout(timer);resolve(v)};
   const timer=setTimeout(()=>finish(null),1500);
   try{
    const req=indexedDB.open(dbName,1);
    req.onupgradeneeded=()=>{req.result.createObjectStore('payload');req.result.createObjectStore('meta',{keyPath:'key'})};
    req.onsuccess=()=>{const d=req.result;d.onversionchange=()=>{d.close();connection=null};finish(d)};
    req.onerror=req.onblocked=()=>finish(null);
   }catch{finish(null)}
  });
  return connection;
 }
 async function fingerprint(source,options){
  try{
   if(!crypto?.subtle||!source?.bytes)return null;
   const digest=async v=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',v)),n=>n.toString(16).padStart(2,'0')).join('');
   return version+':'+await digest(encoder.encode(JSON.stringify([await digest(source.bytes),source.format,source.notation,source.reconstructed,source.sourceHasBreaks,options])));
  }catch{return null}
 }
 const remove=(tx,k)=>{tx.objectStore('meta').delete(k);tx.objectStore('payload').delete(k)};
 async function transact(action,fallback=null){
  const d=await db();if(!d)return fallback;
  return new Promise(resolve=>{
   let tx,result=fallback,settled=false;
   const finish=v=>{if(!settled){settled=true;clearTimeout(timer);resolve(v)}};
   const timer=setTimeout(()=>{try{tx?.abort()}catch{}finish(fallback)},1800);
   try{
    tx=d.transaction(['meta','payload'],'readwrite');
    tx.oncomplete=()=>finish(result);tx.onerror=tx.onabort=()=>finish(fallback);
    action(tx,v=>{result=v});
   }catch{try{tx?.abort()}catch{}finish(fallback)}
  });
 }
 // Expire and evict only derived entries; metadata stays small, even for long works.
 function tidy(tx,all,keep=null){
  const valid=all.filter(m=>{if(m.version!==version||now()-m.lastUsed>=ttl){remove(tx,m.key);return false}return true});
  valid.sort((a,b)=>(a.key===keep?-1:b.key===keep?1:b.lastUsed-a.lastUsed));
  let used=0,n=0;
  for(const entry of valid){if(n>=count||used+entry.size>limit)remove(tx,entry.key);else{used+=entry.size;n++}}
 }
 async function prune(){return transact((tx,done)=>{const req=tx.objectStore('meta').getAll();req.onsuccess=()=>{tidy(tx,req.result);done(true)}})}
 async function read(key){
  if(!key)return null;
  return transact((tx,done)=>{
   const meta=tx.objectStore('meta'),req=meta.getAll();
   req.onsuccess=()=>{
    const all=req.result,m=all.find(x=>x.key===key);
    if(!m||m.version!==version||now()-m.lastUsed>=ttl){tidy(tx,all);return}
    const data=tx.objectStore('payload').get(key);
    data.onsuccess=()=>{
     if(data.result===undefined){remove(tx,key);tidy(tx,all.filter(x=>x.key!==key));return}
     m.lastUsed=now();meta.put(m);tidy(tx,all,key);done(data.result);
    };
   };
  });
 }
 async function write(key,pieceId,value){
  if(!key)return false;
  let size;
  try{
   // Estimate UTF-8 bytes conservatively (shared measure references may be
   // counted twice). Include overhead and reserve headroom for mobile storage.
   const json=JSON.stringify(value);size=Math.max(encoder.encode(json).byteLength,json.length*2)+1024;
  }catch{return false}
  if(size>limit)return false;
  return transact((tx,done)=>{
   const meta=tx.objectStore('meta'),req=meta.getAll();
   req.onsuccess=()=>{
    const m={key,pieceId,version,lastUsed:now(),size};
    tidy(tx,[...req.result.filter(x=>x.key!==key),m],key);
    tx.objectStore('payload').put(value,key);meta.put(m);done(true);
   };
  },false);
 }
 async function forget(pieceId){return transact((tx,done)=>{const q=tx.objectStore('meta').getAll();q.onsuccess=()=>{for(const m of q.result)if(m.pieceId===pieceId)remove(tx,m.key);done(true)}})}
 async function discard(key){if(key)return transact((tx,done)=>{remove(tx,key);done(true)})}
 async function storage(clear=false){
  return transact((tx,done)=>{
   const meta=tx.objectStore('meta');
   if(clear){meta.clear();tx.objectStore('payload').clear();done({count:0,bytes:0});return}
   const req=meta.getAll();
   req.onsuccess=()=>done({count:req.result.length,bytes:req.result.reduce((sum,m)=>sum+m.size,0)});
  });
 }
 return Object.freeze({fingerprint,read,write,forget,discard,prune,storage});
}
root.PracticaScoreCache=Object.freeze({create,WEEK,LIMIT,COUNT});
})(typeof window==='object'?window:globalThis);
