const assert=require('node:assert/strict'),api=require('../dist/library-folders.js'),m=new Map(),storage={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)},s=api.createStore(storage,new Set(['piano','flute']));
const id=s.add('Libro',null,'book','Autor','Descripcion'),child=s.add('Lección',id);
s.setPiece('score',{folder:child,instruments:['flute'],description:'Tema',order:1});
assert.equal(api.eligible(s.read(),'score','piano'),false);assert.equal(api.eligible(s.read(),'score','flute'),true);assert(api.descendants(s.read(),id).has(child));assert(api.descendants(s.read(),id).has(id));
assert.throws(()=>s.change(id,'Libro',child,'book'));assert.throws(()=>s.add('Libro'));
s.remove(child);assert.equal(api.entry(s.read(),'score').folder,id);s.remove(id);assert.equal(api.entry(s.read(),'score').folder,null);assert.equal(api.entry(s.read(),'score').description,'Tema');
s.restore({version:1,folders:[{id:'folder-x',name:'Libro',kind:'book',parent:''}],pieces:{}});assert.equal(s.read().folders[0].parent,null);
assert.throws(()=>api.validate({version:1,folders:[],pieces:{bad:{folder:'missing',instruments:null,order:1}}}));
console.log('PASS library model')
