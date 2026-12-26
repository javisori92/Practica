'use strict';
const assert=require('node:assert/strict');
const api=require('../dist/portable-books.js');
const enc=new TextEncoder(),known=new Set(['piano','flute']);
const xml=enc.encode('<?xml version="1.0"?>\n<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Test</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>1</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>D</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note></measure></part></score-partwise>');
const midi=Uint8Array.from([77,84,104,100,0,0,0,6,0,0,0,1,1,224,77,84,114,107,0,0,0,13,0,144,61,64,131,96,128,61,0,0,255,47,0]);
const internal=api.fromInternal({id:'qa',bpm:80,meter:[3,4],fifths:-1,tracks:[{name:'Melodía',notes:[{midi:63,beat:0,duration:1.5}]}]});
const base={title:'Prueba',subtitle:'Estudio',composer:'QA',performer:'Intérprete',description:'Objetivo\nRespirar',style:'Estudio',film:'',type:'Ejercicio',instruments:['piano'],order:1};
const inputs={book:{name:'Libro de prueba',author:'QA',description:'Dos secciones'},sections:[{id:'a',parent:'',name:'Parte 1',kind:'folder',author:'',description:'inicio'},{id:'b',parent:'a',name:'Parte 2',kind:'book',author:'',description:'final'}],lessons:[
 {section:'',meta:{...base,order:1,tempoChoices:[{beat:0,value:160}]},source:{format:'musicxml',bytes:xml,originalFile:{name:'original.musicxml',bytes:xml}}},
 {section:'a',meta:{...base,order:3,instruments:null},source:{format:'midi',bytes:midi,originalFile:{name:'original.mid',bytes:midi}}},
 {section:'b',meta:{...base,title:'Ejercicio interno',order:2},source:internal}]};
(async()=>{
 const text=await api.pack(inputs,known),raw=JSON.parse(text);
 assert.equal(raw.format,'practica-libro');assert.equal(raw.version,1);assert.equal(raw.lessons[0].source.original.same,true);
 assert(!text.includes('scores')&&!text.includes('attempts')&&!text.includes('profileId'));
 const back=await api.unpack(text,known);
 assert.deepEqual(back.lessons[0].meta.tempoChoices,[{beat:0,value:160}]);assert.deepEqual(back.book,inputs.book);assert.deepEqual(back.sections,inputs.sections);
 for(let i=0;i<3;i++){assert.deepEqual(back.lessons[i].source.bytes,inputs.lessons[i].source.bytes);assert.equal(back.lessons[i].meta.order,inputs.lessons[i].meta.order);}
 assert.equal(back.lessons[0].meta.description,'Objetivo\nRespirar');assert.deepEqual(back.lessons[0].source.originalFile.bytes,xml);assert.equal(back.lessons[1].source.originalFile.name,'original.mid');
 assert.deepEqual(api.toInternal(internal.bytes).tracks[0].notes,[{midi:63,beat:0,duration:1.5}]);
 // All package corruption/metadata attempts are rejected before repository persistence.
 const reject=async mutate=>{const o=JSON.parse(text);mutate(o);await assert.rejects(api.unpack(JSON.stringify(o),known));};
 await reject(o=>o.lessons[0].meta.tempoChoices=[{beat:-1,value:160}]);await reject(o=>o.lessons[0].meta.tempoChoices=[{beat:0,value:160},{beat:0,value:114}]);await reject(o=>o.version=2);await reject(o=>o.lessons[0].source.bytes='AAAA===');await reject(o=>o.lessons[0].source.sha256='0'.repeat(64));
 await reject(o=>o.sections[0].parent='b');await reject(o=>o.lessons[0].meta.instruments=['unknown']);await reject(o=>o.lessons[0].source.original.name='../unsafe.mid');
 await reject(o=>o.lessons[0].meta.order=-1);await reject(o=>o.lessons[0].meta.title='bad\u0000');
 await reject(o=>o.lessons[0].source.original={name:'a.mid',same:true,bytes:'AAAA'});
 const withExtra=JSON.parse(text);withExtra.profile={name:'private'};withExtra.lessons[0].results=[{total:999}];const scrubbed=await api.unpack(JSON.stringify(withExtra),known);assert(!('profile'in scrubbed)&&!('results'in scrubbed.lessons[0]));
 // Separate raw original bytes survive even when canonical XML is different.
 const rawFile=enc.encode('  <?xml version="1.0"?>\n<score-partwise version="4.0"/>');
 const extra=await api.pack({book:inputs.book,lessons:[{...inputs.lessons[0],source:{format:'musicxml',bytes:xml,originalFile:{name:'raw.xml',bytes:rawFile}}}]},known);
 assert.deepEqual((await api.unpack(extra,known)).lessons[0].source.originalFile.bytes,rawFile);
 console.log('Portable books: XML/MIDI/internal byte-for-byte, source integrity, nested ordered lessons, safe metadata, no results, corruption rejected.');
})().catch(e=>{console.error(e);process.exitCode=1});
