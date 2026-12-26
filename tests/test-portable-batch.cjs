'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),api=require('../dist/portable-books.js');
const xml=key=>new TextEncoder().encode('<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>Test '+key+'</work-title></work><part-list><score-part id="P1"><part-name>Flauta</part-name><score-instrument id="I1"><instrument-name>Flute</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>74</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>1</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>'+key+'</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note></measure></part></score-partwise>');
const m={title:'Prueba lote A',subtitle:'Una nota',composer:'QA',performer:'Intérprete QA',description:'Revisar respiración.',style:'Ejercicio',film:'',type:'Lección',instruments:['flute'],order:null};
(async()=>{
 const known=new Set(['flute']),lessons=[{meta:m,source:{format:'musicxml',bytes:xml('F'),originalFile:{name:'flute-raw.musicxml',bytes:xml('F')}}},{meta:{...m,title:'Prueba lote B',order:2},source:{format:'musicxml',bytes:xml('G')}}];
 const text=await api.packBatch(lessons,known),raw=JSON.parse(text);
 assert.equal(raw.format,'practica-partituras');assert(!('book'in raw)&&!('sections'in raw));assert(raw.lessons.every(l=>!('section'in l)));
 const decoded=await api.unpackBatch(text,known);assert.deepEqual(decoded.map(l=>l.source.bytes),lessons.map(l=>l.source.bytes));assert.deepEqual(decoded[0].source.originalFile.bytes,xml('F'));assert.equal(decoded[0].meta.performer,m.performer);
 const internal=api.fromInternal({id:'express-demo',bpm:72,meter:[4,4],tracks:[{name:'Melodía',notes:[{midi:60,beat:0,duration:1,expr:{dyn:'p',staccato:false,legato:true,slurStart:true,slurStop:false}}]}]});
 assert.deepEqual(api.toInternal(internal.bytes).tracks[0].notes[0].expr,{dyn:'p',staccato:false,legato:true,slurStart:true,slurStop:false});
 const tempo=await api.packBatch([{...lessons[0],meta:{...m,tempoChoices:[{beat:0,value:96}]},profileId:'PRIVATE',scores:[{total:42}]}],known);
 assert(!tempo.includes('PRIVATE')&&!tempo.includes('scores'));assert.deepEqual((await api.unpackBatch(tempo,known))[0].meta.tempoChoices,[{beat:0,value:96}]);
 const bad=JSON.parse(text);bad.lessons[1].source.sha256='0'.repeat(64);await assert.rejects(api.unpackBatch(JSON.stringify(bad),known));
 if(process.argv[2]){fs.writeFileSync(process.argv[2],text);fs.writeFileSync(process.argv[2]+'.bad',JSON.stringify(bad))}
 console.log('Portable batch: exact musical sources, raw original, metadata, tempo choices, no personal data, no book/folder, corrupted package rejected.');
})().catch(e=>{console.error(e);process.exit(1)});
