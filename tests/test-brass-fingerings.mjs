import assert from 'node:assert/strict';
globalThis.window={};globalThis.document={readyState:'loading',addEventListener(){}};
const {windPosition,position,generalNotes,cleanWindPosition,supportsDefaults}=await import('../dist/fingering-guide/guide.js');
const {renderFingering}=await import('../dist/fingering-guide/vendor/src/render.js');
// Yamaha published examples: written C4, G4; concert Bb1, C2, Bb2
for(const [id,n,expected] of [
 ['french-horn',60,[]],['french-horn',61,['v1','v2']],['french-horn',67,[]],['french-horn',68,['v2','v3']],
 ['tuba',34,[]],['tuba',35,['v2','v4']],['tuba',36,['v4']],['tuba',46,[]]
]) assert.deepEqual(windPosition(id,n).f.down,expected);
assert.equal(windPosition('french-horn',37).f,undefined);
for(const [id,keys,transpose] of [['french-horn',3,-7],['tuba',4,0]]){
 assert(supportsDefaults(id));const s={instrument:id,transpose};
 const notes=generalNotes(s);assert(notes.length>30);
 for(const n of notes){const p=windPosition(id,n.midi,transpose);assert.equal(p.layout.keys.length,keys);for(const f of p.alternates){assert(cleanWindPosition(p.layout,f));assert.match(renderFingering(p.layout,f,{title:false,twoTone:'hand'}),/^<svg/);}
 assert.equal(position(s,n,{}, {[n.midi]:{down:['v1']}}).source,'general');}
}
console.log('Trompa y tuba: referencias Yamaha, registros/valvulas, todas las alternativas SVG y preferencias generales verificadas.');
assert.deepEqual(windPosition('french-horn',53,0).f.down,[]); // concert F3 = horn written C4
assert.deepEqual(windPosition('tuba',48,-12).f.down,['v4']); // concert C2
const {default: files}=await import('../dist/score-files.js');
const horn=files.blankMono({instrument:'french-horn',name:'Trompa en Fa',title:'Ejercicio',meter:'4/4'});
const tuba=files.blankMono({instrument:'tuba',name:'Tuba',title:'Ejercicio',meter:'4/4'});
assert.match(horn,/<chromatic>-7<\/chromatic>/);assert.match(horn,/<midi-program>61<\/midi-program>/);
assert.match(tuba,/<sign>F<\/sign><line>4<\/line>/);assert.match(tuba,/<midi-program>59<\/midi-program>/);assert(!tuba.includes('<transpose>'));
