'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {webcrypto}=require('node:crypto');
// Small asynchronous IDB test double: requests clone values on write/read,
// queue follow-up requests before transaction completion, and isolate DBs.
function memoryDB(){
 const dbs=new Map();
 return {open(name){
  const r={};queueMicrotask(()=>{
   if(!dbs.has(name)){
    const stores=new Map(),d={createObjectStore(k){stores.set(k,new Map())},close(){},transaction(){
     let pending=0,ended=false;
     const tx={abort(){ended=true;tx.onabort?.()},objectStore(k){
      const st=stores.get(k);
      function request(fn){const q={};pending++;queueMicrotask(()=>{if(ended)return;try{q.result=fn();q.onsuccess?.()}catch{ended=true;tx.onerror?.()}finally{if(--pending===0&&!ended){queueMicrotask(()=>{if(!pending&&!ended){ended=true;tx.oncomplete?.()}})}}});return q}
      return {getAll:()=>request(()=>structuredClone([...st.values()])),get:key=>request(()=>structuredClone(st.get(key))),put:(v,key)=>{const copy=structuredClone(v);return request(()=>st.set(key??copy.key,copy))},delete:key=>request(()=>st.delete(key))};
     }};return tx;
    }};
    dbs.set(name,d);r.result=d;r.onupgradeneeded?.();
   }else r.result=dbs.get(name);
   r.onsuccess?.();
  });return r;
 }};
}
const ctx={TextEncoder,Uint8Array,setTimeout,clearTimeout,console};
vm.runInNewContext(fs.readFileSync('dist/score-cache.js','utf8'),ctx);
const {create,WEEK,LIMIT,COUNT}=ctx.PracticaScoreCache;
(async()=>{
 assert.equal(WEEK,604800000);assert.equal(LIMIT,24*1024*1024);assert.equal(COUNT,32);
 let t=1000;const indexedDB=memoryDB(),config={indexedDB,crypto:webcrypto,now:()=>t,version:'a',count:3,limit:8500};
 const cache=create(config),source={format:'musicxml',bytes:new TextEncoder().encode('<qa/>'),notation:{beats:[0,1]}};
 const k=await cache.fingerprint(source,['flow',400,false]),k2=await cache.fingerprint(source,['flow',400,true]);
 assert.notEqual(k,k2);assert.notEqual(k,await cache.fingerprint({...source,bytes:new TextEncoder().encode('<edited/>')},['flow',400,false]));
 assert.equal(k,await cache.fingerprint(source,['flow',400,false]));
 const measure={index:0,x:20};const geometry={kind:'layout',data:{measures:[measure],systems:[{measures:[measure]}]},pages:['<svg xmlns="http://www.w3.org/2000/svg"/>']};
 assert.equal(await cache.read(k),null);assert.equal(await cache.write(k,'original-1',geometry),true);
 // Reload a new cache instance, preserving shared references and avoiding
 // mutations of the stored copy when the active screen changes.
 const reopened=create(config),read=await reopened.read(k);
 assert.equal(read.data.measures[0],read.data.systems[0].measures[0]);read.data.measures[0].x=77;
 assert.equal((await reopened.read(k)).data.measures[0].x,20);
 t+=WEEK-1;assert.ok(await reopened.read(k));t+=WEEK-1;assert.ok(await reopened.read(k));
 t+=WEEK;assert.equal(await reopened.read(k),null,'expire seven days after last access');
 const a='a',b='b',c='c',d='d';t++;
 for(const x of [a,b,c]){assert.ok(await cache.write(x,x,{kind:'preview',pages:['<svg/>']}));t++}
 assert.ok(await cache.read(a));t++;assert.ok(await cache.write(d,d,{kind:'preview',pages:['<svg/>']}));
 assert.equal(await cache.read(b),null,'least recently opened evicted');
 assert.ok(await cache.read(a));
 assert.equal(await cache.write('huge','x',{pages:['x'.repeat(5000)]}),false,'oversize result not cached');
 t++;await cache.write('old1','deleted',{pages:['<svg/>']});t++;await cache.write('old2','deleted',{pages:['<svg/>']});
 await cache.forget('deleted');assert.equal(await cache.read('old1'),null);assert.equal(await cache.read('old2'),null);
 // Migration/version invalidation without accessing originals or rankings.
 await cache.write('legacy','p',{pages:['<svg/>']});const next=create({...config,version:'b'});await next.prune();assert.equal(await next.read('legacy'),null);
 const unavailable=create({indexedDB:{open(){throw Error('disabled')}},crypto:webcrypto});
 assert.equal(await unavailable.read('x'),null);assert.equal(await unavailable.write('x','p',{}),false);
 const noCrypto=create({indexedDB,crypto:null});assert.equal(await noCrypto.fingerprint(source,[]),null);
 // Verify the live path checks cache before loading the native engine, and
 // preview and practice use distinct content+layout keys.
 const html=fs.readFileSync('dist/index.html','utf8');
 const open=html.slice(html.indexOf('async function open(piece,part'),html.indexOf("for(const id of ['engravedScore'"));
 assert.ok(open.indexOf('await cachedLayout(cacheKey)')<open.indexOf('await render(src,piece'));
 assert.match(open,/if\(!fallback&&fits\(fresh\)\)saveCachedLayout/);
 const preview=html.slice(html.indexOf('async function preview('),html.indexOf('let motion='));
 assert.ok(preview.indexOf('await scoreCache?.read(cacheKey)')<preview.indexOf('await getEngine()'));
 assert.match(preview,/\['written-pages-v4-balanced',src\.pageSourceKind\]/);
 const sw=fs.readFileSync('dist/sw.js','utf8');assert.match(sw,/ENGINE_CACHE/);assert.match(sw,/'score-cache.js'/);
 console.log('Score cache: content keys, persistent clone, seven-day sliding expiry, LRU count/size, deletion, old versions, unavailable storage, cache-before-engine integration passed.');
})().catch(err=>{console.error(err);process.exitCode=1});
