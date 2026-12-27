'use strict';
const assert=require('node:assert/strict'),C=require('../dist/catalog-store.js'),I=require('../dist/import-revisions.js'),B=require('../dist/device-backup.js');
const old=JSON.stringify([{id:'old',title:'QA',tracks:[{notes:[{midi:60,beat:0,duration:1}]}]}]);
const next=JSON.stringify([{id:'new',title:'QA 2',tracks:[]}]);
const make=()=>{const m=new Map([[C.KEY,old]]);return {m,getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k),get length(){return m.size},key:i=>[...m.keys()][i]}};
function fakeCatalog(raw){return {peek:()=>raw,read:async()=>raw,commit:async(expected,next)=>{assert.equal(raw,expected);raw=next;return raw;}}}
(async()=>{
 // Failure to open or validate a DB never discards the old repertory.
 const s=make(),c=C.create({storage:s,indexedDB:{open(){throw Error('quota')}}});
 await assert.rejects(c.ready());assert.equal(s.getItem(C.KEY),old);assert.equal(c.peek(),old);
 assert.throws(()=>C.validate('{broken'));assert.throws(()=>C.validate('[{"id":"a"},{"id":"a"}]'));
 // Migration-aware import/replacement does not write the catalog back to
 // localStorage, and a failed profile write restores the previous catalog.
 s.removeItem(C.KEY);let db=fakeCatalog(old);
 const user={version:1,profiles:[{data:{scores:[{pieceId:'old'}],attempts:[],expression:[],prefs:{}}}]};
 s.setItem(I.PROFILE_KEY,JSON.stringify(user));
 const write=s.setItem;s.setItem=(k,v)=>{if(k===I.PROFILE_KEY)throw Error('quota');write(k,v)};
 await assert.rejects(I.commitCatalog(db,s,old,JSON.parse(next),'old'),/No se ha reemplazado/);
 assert.equal(db.peek(),old);assert.equal(s.getItem(I.PROFILE_KEY),JSON.stringify(user));assert.equal(s.getItem(C.KEY),null);
 s.setItem=write;await I.commitCatalog(db,s,old,JSON.parse(next),'old');
 assert.equal(db.peek(),next);assert.equal(JSON.parse(s.getItem(I.PROFILE_KEY)).profiles[0].data.scores.length,0);assert.equal(s.getItem(C.KEY),null);
 // Existing backup format still transports the full JSON catalogue, but
 // restores it through IndexedDB, not localStorage.
 const raw=await B.snapshot(s,db);assert.equal(raw[C.KEY],next);
 await B.commit(s,null,raw,{...raw,[C.KEY]:old},null,null,null,null,db);
 assert.equal(db.peek(),old);assert.equal(s.getItem(C.KEY),null);
 const before=await B.snapshot(s,db);s.setItem=(k,v)=>{if(k===I.PROFILE_KEY)throw Error('quota');write(k,v)};
 await assert.rejects(B.commit(s,null,before,{...before,[C.KEY]:next,[I.PROFILE_KEY]:'{}'},null,null,null,null,db));
 assert.equal(db.peek(),old);assert.equal(s.getItem(C.KEY),null);
 console.log('PASS safe failure before migration, import rollback, backup restore and no legacy catalog writes');
})().catch(e=>{console.error(e);process.exit(1)});
