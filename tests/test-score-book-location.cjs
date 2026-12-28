const assert=require('node:assert/strict'),api=require('../dist/library-folders.js');
let raw=null;
const storage={getItem:()=>raw,setItem:(key,v)=>{raw=v}},db=api.createStore(storage,new Set(['piano']));
const parent=db.add('Método',null,'folder');
const original=db.read();
const choice={folder:null,pendingBook:{name:' Álbum ',parent},order:0};
assert.deepEqual(api.resolveNewBook(original,choice.pendingBook),{name:'Álbum',parent,existing:null});
assert.deepEqual(db.read(),original); // pure draft validation
db.setPiece('score-one',choice);
let s=db.read(),book=s.folders.find(f=>f.kind==='book');
assert.equal(book.name,'Álbum');assert.equal(book.parent,parent);assert.equal(s.pieces['score-one'].folder,book.id);assert.equal(s.pieces['score-one'].pendingBook,undefined);
db.setPiece('score-two',{folder:null,pendingBook:{name:'album',parent},order:0});s=db.read();
assert.equal(s.folders.length,2);assert.equal(s.pieces['score-two'].folder,book.id);assert.equal(s.pieces['score-two'].order,2);
db.add('Sección',parent,'folder');const before=db.read();
assert.throws(()=>db.setPiece('score-three',{folder:null,pendingBook:{name:'seccion',parent}}),/Ya hay una carpeta/);
assert.throws(()=>db.setPiece('score-three',{folder:null,pendingBook:{name:'Otra',parent:'missing'}}),/ya no existe/);
assert.deepEqual(db.read(),before);
db.restore(original);assert.deepEqual(db.read(),original); // import rollback restores both hierarchy and assignments
console.log('PASS pending book validation, one write/assignment, duplicate reuse, sibling folder collision, missing parent, rollback');
