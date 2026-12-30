'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('dist/index.html','utf8');
const bank=JSON.parse(html.match(/window\.PulsoBank = (\{.*?\});?\s*<\/script>/s)[1]);
const generated=html.slice(html.indexOf("const durations=[[4,'whole'"),html.indexOf('function sourceFor'));
const helper=html.slice(html.indexOf('function pianoHands('),html.indexOf('function catalogueIssue('));
const xml=v=>String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;');
const ctx={nativeArcadeEditable:()=>false,enc:new TextEncoder(),xml,sort:(a,b)=>a-b};
const source=html.slice(html.indexOf('function sourceFor('),html.indexOf('const box='));
const guide=html.slice(html.indexOf('function handForNote('),html.indexOf('function pieceRegister('));
vm.runInNewContext(generated+'\n'+helper+'\n'+source+'\n'+guide+'\nthis.generated=generated;this.pianoHands=pianoHands;',ctx);
const built=bank.songs.find(s=>s.id==='chords');
assert.deepEqual(Array.from(ctx.pianoHands(built)),[1,2,0]);
assert.equal(built.tracks[0].notes.length,14);
assert.equal(built.tracks[1].notes.length,9);
assert.equal(built.tracks[2].notes.length,5);
const scores=[0,1,2].map(n=>new TextDecoder().decode(ctx.generated(built,n).bytes));
assert.equal(new Set(scores).size,1,'All three selections retain the grand staff');
const out=scores[0];
assert.equal((out.match(/<part id=/g)||[]).length,1);
assert.ok(out.includes('<staves>2</staves>'));
assert.ok(out.includes('<clef number="1"><sign>G</sign><line>2</line></clef>'));
assert.ok(out.includes('<clef number="2"><sign>F</sign><line>4</line></clef>'));
assert.equal((out.match(/<backup><duration>1920<\/duration><\/backup>/g)||[]).length,3);
assert.equal((out.match(/<staff>1<\/staff>/g)||[]).length,10);
assert.equal((out.match(/<staff>2<\/staff>/g)||[]).length,6);
const note=(midi,beat)=>({midi,beat,duration:1});
const imported={id:'xml-hands',layoutInfo:[{piano:true,staves:['1','2'],clefs:{1:'G2',2:'F4'}}],tracks:[
 {name:'Piano · pentagrama 1 / voz 1',notes:[note(60,0)]},
 {name:'Piano · pentagrama 1 / voz 2',notes:[note(64,0),note(65,1)]},
 {name:'Piano · pentagrama 2 / voz 3',notes:[note(48,0)]},
 {name:'Piano · todas las voces',notes:[note(60,0),note(64,0),note(65,1),note(48,0)]}
]};
assert.deepEqual(Array.from(ctx.pianoHands(imported)),[4,5,6]);
assert.deepEqual(Array.from(imported.tracks[4].notes,n=>n.midi),[60,64,65]);
assert.deepEqual(Array.from(imported.tracks[5].notes,n=>n.midi),[48]);
assert.deepEqual(Array.from(imported.tracks[6].notes,n=>n.midi),[48,60,64,65]);
assert.deepEqual(Array.from(ctx.pianoHands(imported)),[4,5,6]);
assert.equal(imported.tracks.length,7);
assert.equal(ctx.pianoHands(bank.songs[0]).length,0);
// This is the actual shape produced by the XML parser for a grand staff
// where one staff has only rests: one sounding voice, no suffix in its label,
// written staff identity retained as xmlStaff. An explicit empty track must
// have the same behavior and never become another selectable hand.
const layout=[{piano:true,staves:['1','2'],clefs:{1:'G2',2:'F4'}}];
function single(staff,empty=false){
 const other=staff==='1'?'2':'1';
 return {id:'xml-'+staff,layoutInfo:layout,notation:{measureStarts:[0],end:4},
  tracks:[{name:'Piano',xmlPart:'P1',xmlStaff:staff,xmlVoice:'1',notes:[note(staff==='1'?72:43,0)]},
   ...(empty?[{name:'Piano · pentagrama '+other+' / voz 1',xmlPart:'P1',xmlStaff:other,xmlVoice:'1',notes:[]}]:[])]};
}
for(const staff of ['1','2']){
 const p=single(staff,true),hand=staff==='1'?'Mano derecha':'Mano izquierda',role=Number(staff)-1;
 const roles=Array.from(ctx.pianoHands(p)),choices=Array.from(ctx.practiceTracks(p,'piano'));
 assert.equal(choices.length,1);assert.equal(choices[0],roles[role]);assert.equal(roles[1-role],undefined);assert.equal(roles[2],undefined);
 assert.equal(p.tracks[choices[0]].name,hand);assert.equal(p.tracks[choices[0]].notes.length,1);
 assert.equal(p.tracks.filter(t=>t.pianoHand).length,1);
 assert.deepEqual(Array.from(ctx.practiceTracks(p,'piano')),choices);assert.equal(p.tracks.length,3);
 assert.equal(ctx.accompanimentTracks(p,choices[0],'piano').length,0);
 const original={format:'musicxml',bytes:new TextEncoder().encode('<score-partwise><part id="P1"><measure><attributes><staves>2</staves></attributes></measure></part></score-partwise>')};
 assert.equal(ctx.sourceFor(p,choices[0],original).bytes,original.bytes,'Keep the original grand staff, including the silent staff');
 ctx.piece=p;ctx.part=choices[0];ctx.instrumentId='piano';ctx.notes=p.tracks[choices[0]].notes;ctx.updateGuideHands(0);
 assert.equal(ctx.handForNote(ctx.notes[0]),staff==='1'?'right':'left');
}
// The written staff, not the current clef, determines which hand is practiced.
for(const clefs of [{1:'G2',2:'G2'},{1:'F4',2:'F4'},{1:'F4',2:'G2'}]){const p={...single('1',true),layoutInfo:[{piano:true,staves:['1','2'],clefs}]};assert.equal(ctx.practiceTracks(p,'piano').length,1);const both={...imported,layoutInfo:[{piano:true,staves:['1','2'],clefs}],tracks:imported.tracks.filter(t=>!t.pianoHand).map(x=>({...x}))};assert.equal(ctx.pianoHands(both).filter(Number.isInteger).length,3);}
const noStaff=single('1');noStaff.layoutInfo=undefined;
assert.deepEqual(Array.from(ctx.pianoHands(noStaff)),[]);
assert.deepEqual(Array.from(ctx.practiceTracks(noStaff,'piano')),[0],'Never infer a written hand from MIDI range');
const singleLeft=single('2');
assert.equal(singleLeft.tracks[0].name,'Piano');
assert.equal(singleLeft.tracks[ctx.practiceTracks(singleLeft,'piano')[0]].name,'Mano izquierda');
assert.deepEqual(Array.from(ctx.practiceTracks(imported,'piano')),[4,5,6]);
assert.equal(ctx.accompanimentTracks(imported,4,'piano')[0].name,'Mano izquierda');
assert.equal(ctx.accompanimentTracks(imported,5,'piano')[0].name,'Mano derecha');
// Exercise the real menus with minimal DOM stubs, and verify old one-voice
// resume/rank logic continues to distinguish the canonical active hand.
const nodes=new Map();
ctx.$=id=>{if(!nodes.has(id))nodes.set(id,{label:{},append(...args){this.children.push(...args)},replaceChildren(...args){this.children=args},querySelector(){return this.label},showModal(){this.open=true}});return nodes.get(id)};
ctx.item=(tag,text)=>({tag,text});
ctx.PracticaDifficulty=require('../dist/score-difficulty.js');ctx.pieceClassification=p=>({durationText:'Corta'});
ctx.ensureScoreMetadata=p=>Promise.resolve(p);
const folders=require("../dist/library-folders.js");ctx.libraryFolders={originSubtitle:folders.originSubtitle,idMeta:()=>({}),sheet:()=>{}};
ctx.PulsoEngrave={original:()=>Promise.resolve(null)};
for(const callback of ['cancelSession','stopGuide','renderLibrary','resetPracticeKey','prepNotes','renderSheet','rememberLibraryPiece'])ctx[callback]=()=>{};
ctx.namesByInstrument=new Map([['piano',['piano','Piano']]]);
ctx.profileInstrument=ctx.instrumentId='piano';
ctx.catalogueIssue=()=>false;
ctx.labels={notes:'Solo notas'};
ctx.page='catalog'; ctx.flowMode='lesson';ctx.scoringRevision=()=>2;ctx.evaluationRevision=r=>r.evaluationVersion||1;
const ui=html.slice(html.indexOf('function selectPiece('),html.indexOf('const offersMetro='))+'\n'+html.slice(html.indexOf('function sheetMetadata('),html.indexOf('function metadataDecision('))+'\n'+html.slice(html.indexOf('function showSheet('),html.indexOf('const notesBreakdown='))+'\n'+html.slice(html.indexOf('function validResumeLesson('),html.indexOf('function lastLesson('))+'\n'+html.slice(html.indexOf('function catalogBest('),html.indexOf('function rankPredicate('));
const tempoHelpers=html.slice(html.indexOf('function originalImportedBpm('),html.indexOf('function chooseBase('));
ctx.syncArcadeLinkSheet=()=>{};
ctx.arcadePlayable=p=>p;ctx.btn=ctx.item;ctx.editArcadeMelody=()=>{};
vm.runInNewContext(tempoHelpers+'\n'+ui,ctx);
for (const staff of ['1','2']){
 const p={...single(staff),title:'Ejercicio',author:'Partitura importada',meter:[4,4],diff:'Fácil',bpm:80};
 ctx.pieces=[p];ctx.selectPiece(p.id);
 const [active]=Array.from(ctx.practiceTracks(p,'piano'));
 assert.equal(ctx.part,active);assert.equal(ctx.$('track').children.length,1);assert.equal(ctx.$('trackRow').hidden,true);
 assert.match(ctx.$('pieceMeta').textContent,staff==='1'?/Mano derecha/:/Mano izquierda/);
 ctx.showSheet(p.id);assert.equal(ctx.$('sheetPart').value,String(active));assert.equal(ctx.$('sheetPartRow').hidden,true);
 const migrated=ctx.validResumeLesson({pieceId:p.id,inst:'piano',part:0,track:'Piano',level:'notes',input:'touch',bpm:80,segment:'all'});
 assert.equal(migrated.value.part,active);assert.equal(migrated.value.track,p.tracks[active].name);
 ctx.records=[{pieceId:p.id,inst:'piano',part:'Piano',total:90},{pieceId:p.id,inst:'piano',part:p.tracks[active].name,total:93},{pieceId:p.id,inst:'piano',part:'Ambas manos',total:100}];
 assert.equal(ctx.catalogBest(p.id),93);
}
// Multiple voices on the same hand must not conflate per-voice scores or
// resumed partial-voice lessons with the whole active hand.
const multi={...single('1'),title:'Polifonía',meter:[4,4],diff:'Fácil',bpm:80};
multi.tracks=[
 {name:'Piano · pentagrama 1 / voz 1',xmlStaff:'1',notes:[note(72,0)]},
 {name:'Piano · pentagrama 1 / voz 2',xmlStaff:'1',notes:[note(76,0)]},
 {name:'Piano · todas las voces',compositeTrack:true,notes:[note(72,0),note(76,0)]}
];
ctx.pieces=[multi];const whole=ctx.practiceTracks(multi,'piano')[0];assert.equal(multi.tracks[whole].notes.length,2);
const resumeBase={pieceId:multi.id,inst:'piano',level:'notes',input:'touch',bpm:80,segment:'all'};
assert.equal(ctx.validResumeLesson({...resumeBase,part:0,track:multi.tracks[0].name}),null);
assert.equal(ctx.validResumeLesson({...resumeBase,part:2,track:multi.tracks[2].name}).value.part,whole);
ctx.records=[{pieceId:multi.id,inst:'piano',part:multi.tracks[0].name,total:100},{pieceId:multi.id,inst:'piano',part:'Mano derecha',total:70}];
assert.equal(ctx.catalogBest(multi.id),70);
assert.equal(ctx.samePlayedNotes([note(72,0)],[note(76,0)]),false);
assert.equal(ctx.samePlayedNotes([note(72,0),note(76,0)],[note(76,0),note(72,0)]),true);
console.log('Piano: grand staff preserved, right-only & left-only including silent staves, correct guide color, no accompaniment or both-hands choice for one hand, full two-hand behavior and MIDI fallback unchanged.');
