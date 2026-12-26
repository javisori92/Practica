const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const D=require('../dist/score-difficulty.js');
const N=(n,d=1)=>Array.from({length:n},(_,i)=>({midi:60+i%5,beat:i,duration:d,expr:{legato:false}}));
const P=(id,n,d,extra={})=>({id,title:'Fixture '+id,subtitle:'Subtitulo',composer:'Autor',author:'Partitura importada',tracks:[{name:'Melodía',notes:N(n,d)}],diff:'Avanzado',importSource:{id:'orig-'+id,filename:id+'.musicxml'},...extra});
assert.equal(D.classify(P('a',90,.5)),'Fácil');assert.equal(D.classify(P('a',91,.5)),'Intermedio');assert.equal(D.classify(P('a',3,.4999)),'Intermedio');
const newPiece=P('single',20,.5);assert.equal(D.stamp(newPiece).diff,'Fácil');assert.equal(newPiece.difficultyRuleVersion,D.VERSION);
const batch=[P('a',91,1),P('b',1,.25),P('c',1,.5)];batch.forEach(D.stamp);assert.deepEqual(batch.map(x=>x.diff),['Intermedio','Intermedio','Fácil']);
const old=[P('long',91,.5),P('short',5,1),P('small',2,.25),P('manual',1,1,{difficultyMode:'manual',diff:'Experto'}),P('future',1,1,{difficultyRuleVersion:VERSION_HIGH(),diff:'Difícil'}),{id:'malformed',tracks:[{}],diff:'Anterior'}];
function VERSION_HIGH(){return D.VERSION+1}
let raw=JSON.stringify(old),writes=0;const storage={getItem:k=>k===D.KEY?raw:k==='pulso.users.v1'?'unchanged':null,setItem:(k,v)=>{assert.equal(k,D.KEY);writes++;raw=v}};
const r=D.migrateStorage(storage);assert.equal(r.migrated,3);assert.equal(r.labelsChanged,3);assert.equal(writes,1);
assert.deepEqual(r.catalog.map(p=>p.diff),['Intermedio','Fácil','Intermedio','Experto','Difícil','Anterior']);
for(let i=0;i<old.length;i++){const {diff,difficultyRuleVersion,...a}=old[i],{diff:_,difficultyRuleVersion:__,...b}=r.catalog[i];assert.deepEqual(a,b)}
assert.equal(D.migrateStorage(storage).migrated,0);assert.equal(writes,1);
const quotaRaw=JSON.stringify(old),f=D.migrateStorage({getItem:()=>quotaRaw,setItem:()=>{throw Error('Cuota agotada')}});assert(f.error);assert.deepEqual(f.catalog,old);assert.equal(f.migrated,0);
const malformed=D.migrateStorage({getItem:()=>'{invalid',setItem:()=>{throw Error('No debe escribir')}});assert(malformed.error);assert.equal(malformed.catalog,null);
const invalidRow=D.migrateCatalog([{id:'bad-note',tracks:[{notes:[null]}],diff:'Anterior'}]);assert.equal(invalidRow.migrated,0);
const source=fs.readFileSync(path.join(__dirname,'../dist/index.html'),'utf8');assert.equal((source.match(/PracticaDifficulty\.stamp\(p\)/g)||[]).length,2);assert.equal((source.match(/PracticaDifficulty\.migrateStorage/g)||[]).length,1);assert(!source.includes("p.diff=p.tracks.some(t=>t.notes.length>90"));
console.log('PASS histórico 2 niveles, importación única/lote mismo criterio, migración versionada idempotente, campos musicales/ID/metadatos intactos, manual/futuro/malformado respetados, cuota sin pérdida');
