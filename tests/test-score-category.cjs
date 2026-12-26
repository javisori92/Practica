'use strict';
const assert=require('node:assert/strict'),org=require('../dist/library-folders.js'),portable=require('../dist/portable-books.js');
globalThis.PracticaLibraryFolders=org;
const backup=require('../dist/device-backup.js'),known=new Set(['piano']);
const previous={folder:null,instruments:null,type:'Vals de salón',style:'Romántico',film:'Película QA',description:'Objetivo QA',order:1};
const state=org.validate({version:1,folders:[],pieces:{demo:previous}},known);
assert.deepEqual(state.pieces.demo,previous);assert.equal(org.effectiveCategory(previous),'legacy');
assert.equal(org.effectiveCategory({...previous,type:'Banda sonora'}),'soundtrack');
assert.equal(org.effectiveCategory({...previous,type:''}),'soundtrack');
assert.equal(org.effectiveCategory({...previous,type:'Música clásica'}),'classical');
assert.equal(org.filmSubtitle({...previous,category:'classical'}),'');
assert.equal(org.filmSubtitle({...previous,category:'soundtrack'}),'De la película Película QA');
assert.equal(org.categoryLabel({...previous,category:'classical'}),'Música clásica');
const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)},store=org.createStore(storage,known);store.restore(state);
store.setPiece('demo',{category:'soundtrack'});
assert.deepEqual(store.read().pieces.demo,{...previous,category:'soundtrack'});
store.setPiece('demo',{category:'classical'});
assert.deepEqual(store.read().pieces.demo,{...previous,category:'classical'});
assert.throws(()=>store.setPiece('demo',{category:'inventada'}));
const final=store.read(),snapshot={[org.KEY]:JSON.stringify(final)};
const device={format:backup.FORMAT,version:backup.VERSION,categories:['repertoire'],storage:snapshot,originals:{}};
assert.deepEqual(JSON.parse(backup.plan({}, {},device,['repertoire'],'replace',known).storage[org.KEY]),final);
assert.throws(()=>backup.validate({...device,storage:{[org.KEY]:JSON.stringify({version:1,folders:[],pieces:{demo:{...previous,category:'maliciosa'}}})}},known));
const notes=portable.fromInternal({id:'qa-category',bpm:80,meter:[4,4],fifths:0,tracks:[{name:'Melodía',notes:[{midi:60,beat:0,duration:1}]}]});
const meta={title:'QA categoría',subtitle:'Subtítulo verdadero',composer:'QA',category:'soundtrack',...previous};
delete meta.folder;
(async()=>{
 const lesson={section:'',meta,source:notes},book={name:'Libro QA',author:'QA',description:''};
 const packed=await portable.pack({book,lessons:[lesson]},known),unpacked=(await portable.unpack(packed,known)).lessons[0];
 const batch=await portable.packBatch([lesson],known),unbatched=(await portable.unpackBatch(batch,known))[0];
 for(const item of [unpacked,unbatched]){
  for(const key of ['category','type','style','film','subtitle','description'])assert.equal(item.meta[key],meta[key]);
  assert.deepEqual(item.source.bytes,notes.bytes);
 }
 const old={...meta};delete old.category;assert(!('category' in (await portable.unpackBatch(await portable.packBatch([{meta:old,source:notes}],known),known))[0].meta));
 await assert.rejects(portable.packBatch([{meta:{...meta,category:'inventada'},source:notes}],known));
 console.log('PASS categories: legacy metadata, contextual film, device backup, portable book and batch roundtrip, invalid category rejected');
})().catch(err=>{console.error(err);process.exitCode=1});
