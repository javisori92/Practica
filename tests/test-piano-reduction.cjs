'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('dist/index.html','utf8');
const read=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const ctx={namesByInstrument:new Map([['flute',['flute','Flauta',null,null,0]],['alto-sax',['alto-sax','Saxofón',null,null,-9]],['ocarina',['ocarina','Ocarina',null,null,12]]]),enc:new TextEncoder(),xml:s=>s,sort:(a,b)=>a-b};
vm.createContext(ctx);
vm.runInContext(read('  function overlappingNotes(', '  function parseMusicXML(')+'\nthis.PulsoImport={compatibility,primaryTracks};\n'+read('function pianoHands(','let libraryCollection=')+'\n'+read('const durations=','function generated(')+'\n'+read('function reducedScoreSource(','// A silent extra part'),ctx);
const n=(midi,beat,duration=1)=>({midi,beat,duration,writtenLabel:['Do','Do♯','Re','Mi♭','Mi','Fa','Fa♯','Sol','La♭','La','Si♭','Si'][midi%12]});
const score={id:'xml-qa',title:'Ejercicio',meter:[4,4],meters:[{beat:0,value:[4,4]},{beat:1,value:[3,4]}],tempi:[{beat:0,value:80},{beat:2,value:96}],notation:{measureStarts:[0,1,4],end:7},layoutInfo:[{voices:2,piano:true,staves:['1','2'],clefs:{1:'G2',2:'F4'},instrumentTag:'piano'}],tracks:[{name:'Piano',xmlStaff:'1',xmlPart:'P1',notes:[n(84,0),n(88,0),n(86,1,1/3),n(90,4,2)]},{name:'Piano bass',xmlStaff:'2',xmlPart:'P1',notes:[n(48,0,4)]}]};
const before=JSON.stringify(score);
const reduced=ctx.practicePiece(score,'alto-sax');
assert.ok(reduced.reduction);
assert.equal(JSON.stringify(score),before);
assert.equal(reduced.tracks.at(-1).transpose,-9);
assert.deepEqual(Array.from(reduced.tracks.at(-1).notes,x=>x.midi%12),[(88+9)%12,(86+9)%12,(90+9)%12]);
assert.deepEqual(Array.from(reduced.tracks.at(-1).notes,x=>x.beat),[0,1,4]);
assert.equal(reduced.tracks.at(-1).notes[1].duration,1/3);
assert.equal(ctx.catalogueIssue(score,'alto-sax'),'');
assert.equal(ctx.practiceTracks(reduced,'alto-sax')[0],2);
assert.match(ctx.reductionNotice(reduced),/Partitura de piano reducida/);
assert.equal(ctx.practicePiece(score,'piano'),score);
const xml=new TextDecoder().decode(ctx.reducedScoreSource(reduced,2,null).bytes);
assert.equal((xml.match(/<measure /g)||[]).length,3);
assert.match(xml,/implicit="yes"/);
assert.match(xml,/<beats>3<\/beats>/);
assert.match(xml,/<time-modification>/);
assert.match(xml,/<per-minute>96<\/per-minute>/);
assert.equal((xml.match(/<pitch>/g)||[]).length,3);
assert.doesNotMatch(xml,/<chord\/>/);
const wide=ctx.reducePianoMelody([n(24,0),n(108,1),n(60,2)],[57,77]);
assert.equal(wide,null);
const overlap=ctx.reducePianoMelody([n(72,0,2),n(67,1),n(76,1.5,1)],[60,84]);
assert.equal(overlap.notes.length,2);assert.equal(overlap.notes[0].duration,1.5);
const left={...score,tracks:[score.tracks[1]]};
assert.equal(ctx.practicePiece(left,'flute').reduction.right,false);
const notPiano={...score,layoutInfo:[{voices:2,piano:false,instrumentTag:'violin'}]};
assert.ok(ctx.practicePiece(notPiano,'flute').reduction);
console.log('Piano reduction: source unchanged, upper melody, octaves, transposition, monophony, pickup, meter/tempo and tuplets verified.');
if(process.env.QA_REDUCTION_XML)fs.writeFileSync(process.env.QA_REDUCTION_XML,xml);
const midi={id:'midi-qa',midiFormat:1,tracks:[{name:'Piano RH',midiTrack:1,notes:[n(72,0),n(76,0)]},{name:'Piano LH',midiTrack:2,notes:[n(40,0)]}]};
assert.equal(ctx.practicePiece(midi,'flute').tracks.at(-1).notes[0].midi%12,76%12);
assert.equal(ctx.practicePiece({...midi,tracks:[{name:'Pista 1',midiTrack:1,notes:[n(60,0),n(64,0)]}]},'flute').reduction,undefined);
// Actual concert note (C4) reads D4 on Bb, A4 on Eb, G4 on F horn.
for(const [dest,written] of [[-2,62],[-9,69],[-14,74],[-7,67],[12,48]]){
 const t=ctx.fitInstrumentMelody([n(60,0)],[36,96],0,dest);assert.equal(t.notes[0].midi,written);assert.equal(t.notes[0].midi+dest,60);assert.equal(t.shift,0);
}
const ab=ctx.fitInstrumentMelody([n(62,0),n(67,1)],[58,90],-2,-9);assert.deepEqual(Array.from(ab.notes,x=>x.midi-9),[60,65]);assert.equal(ab.shift,0);
const octave=ctx.fitInstrumentMelody([n(57,0),n(72,1)],[58,90],0,0);assert.equal(octave.shift,12);assert.deepEqual(Array.from(octave.notes,x=>x.midi),[69,84]);
const lower=ctx.fitInstrumentMelody([n(57,0),n(88,1)],[58,90],0,0);assert.equal(lower.shift,1);assert.deepEqual(Array.from(lower.notes,x=>x.midi),[58,89]);assert.equal(ctx.fitInstrumentMelody([n(57,0),n(91,1)],[58,90],0,0),null);
assert.equal(ctx.adaptedKey(0,2),2);assert.equal(ctx.adaptedKey(0,9),3);assert.equal(ctx.adaptedKey(1,7),2);
console.log('Concert pitch, destination transposition, octave priority, uniform nearest tonal shift, incompatible ambitus, transposed key all verified.');
// The default strict routine remains available. Practice may fold octaves.
for(const fifths of [-7,-3,0,2,6,7])for(const dest of [0,-2,-9,-14,12]){
 const tonic=(7*fifths+60)%12;
 const source=[24,60,96].map((x,i)=>({...n(x+tonic,i),keyFifths:fifths}));
 const adapted=ctx.fitInstrumentMelody(source,[58,90],0,dest,fifths,true,true);
 assert.equal(adapted.key,0);
 assert(adapted.folded>0);
 assert(adapted.notes.every((v,i)=>v.beat===i&&v.midi>=58&&v.midi<=90&&v.midi%12===0&&v.writtenLabel==='Do'));
 assert.equal(source[0].midi,24+tonic);
}
