'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('dist/index.html','utf8');
const read=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const ctx={namesByInstrument:new Map([['piano',['piano','Piano']],['flute',['flute','Flauta']]])};
vm.createContext(ctx);
vm.runInContext(read('  function overlappingNotes(', '  function parseMusicXML(')+'\nthis.PulsoImport={compatibility,primaryTracks};\n'+read('function pianoHands(','let libraryCollection='),ctx);
const n=(midi,beat)=>({midi,beat,duration:1});
const silent={voices:0,staves:['1'],clefs:{1:'G2'},piano:false,other:true,instrumentTag:'flute'};
const piano={voices:2,staves:['1','2'],clefs:{1:'G2',2:'F4'},piano:true,other:false,instrumentTag:'piano'};
const piece=(layout)=>({id:'xml-qa',museScoreNative:true,layoutInfo:layout,tracks:[
 {name:'Piano · pentagrama 1 / voz 1',xmlPart:'P2',xmlStaff:'1',notes:[n(65,0)]},
 {name:'Piano · pentagrama 2 / voz 2',xmlPart:'P2',xmlStaff:'2',notes:[n(48,0)]}
]});
for(const layout of [[silent,piano],[piano,silent],[silent,piano,silent]]){
 const p=piece(layout);
 assert.equal(ctx.compatibility(p,'piano'),'','Silent template part cannot veto a real piano');
 assert.equal(ctx.catalogueIssue(p,'piano'),'');
 const roles=Array.from(ctx.pianoHands(p));
 assert.deepEqual(roles,[2,3,4]);
 assert.deepEqual(Array.from(ctx.practiceTracks(p,'piano')),roles);
 assert.equal(p.tracks[2].name,'Mano derecha');assert.equal(p.tracks[3].name,'Mano izquierda');assert.equal(p.tracks[4].notes.length,2);
 assert.equal(ctx.accompanimentTracks(p,2,'piano')[0].name,'Mano izquierda');
}
const oneHand=piece([silent,piano]);oneHand.tracks.pop();
assert.equal(ctx.compatibility(oneHand,'piano'),'');
assert.deepEqual(Array.from(ctx.practiceTracks(oneHand,'piano')),[1]);
assert.equal(oneHand.tracks[1].name,'Mano derecha');
for(const extra of [{...silent,voices:1},{...silent,voices:undefined},{...piano,voices:1}]){
 const p=piece([extra,piano]);assert.notEqual(ctx.compatibility(p,'piano'),'','Other active/unknown instruments remain incompatible');
 assert.equal(ctx.pianoHands(p).length,0);
}
assert.notEqual(ctx.compatibility(piece([silent,{...piano,multiple:true}]),'piano'),'');
assert.notEqual(ctx.compatibility(piece([silent,{...piano,staves:['1']}]),'piano'),'');
assert.equal(ctx.compatibility(piece([piano]),'piano'),'');
// Rendering must not rewrite the saved notation or remove tempo instructions
// on a silent part, and the original library preview has no practice-only
// projection. The WebKit UI regression exercises these paths on a real file.
assert.match(html,/practicePiano&&o\.format==='musicxml'&&track\?\.pianoHand/);
const preview=read('async function preview(', 'let motion=');
assert.match(preview,/writtenPageSource\(piece,part,o\)/);
assert.match(preview,/rawNative=src\.pageSourceKind==='native'/);
assert.match(preview,/E\.load\(src\.format,\(src\.format==='musicxml'\?hiddenTempoReadingSource\(src\.bytes\):src\.bytes\)\.slice\(\)\)/);
assert.match(html,/function soundingScoreParts\(root\)/);
console.log('Piano: silent parts ignored only when provably empty, hands and accompaniment retained, active/unknown additional instruments rejected; practice-only notation projection.');
