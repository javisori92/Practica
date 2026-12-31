'use strict';
const assert=require('node:assert/strict'),api=require('../dist/piano-key-staff.js'),glyphs=require('../dist/piano-key-native-glyphs.js');
assert.deepEqual(api.describe(60,['treble','bass']).map(d=>[d.clef,d.position,d.ledger]),[['treble',-2,[-2]],['bass',10,[10]]]);
assert.equal(api.describe(64)[0].position,0); // E4: treble bottom line
assert.equal(api.describe(43)[0].position,0); // G2: bass bottom line
assert.equal(api.describe(65)[0].position,1);
assert.equal(api.describe(21)[0].shift,-2);
assert.equal(api.describe(108)[0].shift,2);
assert.equal(api.describe(61).length,0);
for(let m=21;m<=108;m++)for(const d of api.describe(m)){
 assert.equal(d.written+d.shift*12,m);
 assert.ok(d.ledger.length<=2);
 const svg=api.markup(m);assert.ok(svg.includes(glyphs[d.clef].clefPath));assert.ok(svg.includes(glyphs[d.clef].notePath));assert.match(svg,/native-key-note/);assert.doesNotMatch(svg,/<ellipse|BarLine|TimeSig|KeySig/);const ledgerCounts=[...svg.matchAll(/<g class="native-ledger-lines"[^>]*>(.*?)<\/g>/g)].map(g=>(g[1].match(/<path /g)||[]).length);assert.deepEqual(ledgerCounts,api.describe(m).map(x=>x.ledger.length));const b=api.bounds(d);assert.ok(b.min<=4-d.position*.5-.544&&b.max>=4-d.position*.5+.537);
}
assert.equal(api.fits(60,110,true,true,768,1024,[60],()=>['treble','bass']),true);
assert.equal(api.fits(60,90,true,true,768,1024,[60],()=>['treble','bass']),false,'do not compress two native glyph systems below readable size');
assert.equal(api.describe(21)[0].octave,'15mb');assert.equal(api.describe(108)[0].octave,'15ma');
assert.equal(api.fits(35,90,false,false,768,1024),false);
assert.equal(api.fits(60,70,true,true,768,1024,[60],()=>['treble','bass']),false);
assert.equal(api.fits(60,100,true,true,896,414),false);
const backup=require('../dist/practica-backup.js'),profile={id:'a',name:'Ana',instrument:'piano',createdAt:'2026-03-01T10:00:00Z'},data={scores:[],attempts:[],expression:[],prefs:{piano:{showKeyStaff:true,showKeyNames:true}}};
const copy=backup.make(profile,data,['piano','violin']);
assert.equal(copy.data.prefs.piano.showKeyStaff,true);
assert.deepEqual(backup.parse(JSON.stringify(copy),['piano','violin']),copy);
assert.throws(()=>backup.make(profile,{...data,prefs:{violin:{showKeyStaff:true}}},['piano','violin']));
console.log('Mini staff: native MuseScore SVG glyphs, actual diatonic positions, ledger lines, octave indications, readable adaptive space and backup.');
// Contextual clefs: a low right-hand G remains written in treble; a higher
// left-hand B moves the boundary only when required. Repeated notes do not flicker.
const rows=[{beat:0,midi:55,clef:'treble'},{beat:1,midi:57,clef:'treble'},{beat:2,midi:59,clef:'bass'},{beat:3,midi:57,clef:'bass'},{beat:4,midi:55,clef:'treble'},{beat:5,midi:60,clef:'treble'}];
const contexts=api.plan(rows);
assert.deepEqual(contexts.map(x=>x.beat),[0,2,4]);
assert.deepEqual(api.choices(api.contextAt(contexts,0),55),['treble']);
assert.deepEqual(api.choices(api.contextAt(contexts,2),59),['bass']);
assert.deepEqual(api.choices(api.contextAt(contexts,4),55),['treble']);
assert.equal(api.describe(55,['treble'])[0].position,-5);
assert.deepEqual(api.describe(60,['treble']).map(x=>x.clef),['treble']);
assert.deepEqual(api.describe(60,['bass']).map(x=>x.clef),['bass']);
const oneHand=api.plan([{beat:0,midi:48,clef:'bass'},{beat:1,midi:60,clef:'bass'},{beat:2,midi:55,clef:'treble'}],{single:true});
assert.deepEqual(api.choices(oneHand[0],60),['bass']);
assert.deepEqual(api.choices(oneHand[0],55),['bass']);
assert.deepEqual(api.choices(api.contextAt(oneHand,2),55),['treble']);
assert.deepEqual(oneHand.map(x=>x.beat),[0,2]);
const unison=api.plan([{beat:0,midi:60,clef:'bass'},{beat:0,midi:60,clef:'treble'},{beat:1,midi:60,clef:'treble'}]);
assert.deepEqual(api.choices(unison[0],60),['treble','bass']);
assert.deepEqual(api.choices(unison[1],60),['treble']);
const crossing=api.plan([{beat:0,midi:64,clef:'bass'},{beat:0,midi:55,clef:'treble'},{beat:1,midi:64,clef:'bass'},{beat:1,midi:55,clef:'treble'}]);
assert.equal(crossing.length,1);for(const m of [55,57,59,60,62,64])assert.deepEqual(api.choices(crossing[0],m),['treble','bass']);assert.deepEqual(api.choices(crossing[0],53),['bass']);assert.deepEqual(api.choices(crossing[0],65),['treble']);
console.log('Context clefs: stable precomputed boundary, real lower treble notes, single-hand clef changes, crossing and unison.');
const normal=api.plan([{beat:0,midi:48,clef:'bass'},{beat:0,midi:64,clef:'treble'},{beat:1,midi:60,clef:'bass'}]);
assert.deepEqual(api.choices(normal[0],64),['treble']);
assert.deepEqual(api.choices(normal[0],60),['bass']);

// Actual ledger lines in the written clef; don't use 8vb for E3 or 8va
// for a crossed bass pitch. All unused white keys lie in the same range.
const lower=api.plan([{beat:0,midi:45,clef:'bass'},{beat:1,midi:52,clef:'treble'},{beat:2,midi:64,clef:'treble'}])[0];
for(const m of [52,53,55,57,59,60])assert.deepEqual(api.choices(lower,m),['treble']);
assert.deepEqual(api.choices(lower,50),['bass']);
assert.deepEqual(api.describe(52,['treble'])[0],{clef:'treble',written:52,shift:0,position:-7,ledger:[-2,-4,-6],octave:''});
assert.doesNotMatch(api.markup(52,['treble']),/native-octave-mark/);
const upper=api.plan([{beat:0,midi:69,clef:'treble'},{beat:1,midi:64,clef:'bass'},{beat:2,midi:50,clef:'bass'}])[0];
for(const m of [60,62,64])assert.deepEqual(api.choices(upper,m),['bass']);
assert.deepEqual(api.choices(upper,65),['treble']);
assert.deepEqual(api.describe(64,['bass'])[0],{clef:'bass',written:64,shift:0,position:12,ledger:[10,12],octave:''});
for(const n of rows)assert.ok(api.choices(api.contextAt(contexts,n.beat),n.midi).includes(n.clef));
console.log('Contiguous written clef extensions, exact crossing ledger positions, simultaneous overlapping ranges, central C aligned footer.');
// Contiguity invariant for written notes that revisit and cross one another.
let seed=1234567;const rand=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)/4294967296};
for(let r=0;r<1000;r++){
 const synthetic=Array.from({length:30},()=>({beat:Math.floor(rand()*20)*.25,midi:Math.floor(rand()*88)+21,clef:rand()<.5?'treble':'bass'})),states=api.plan(synthetic);
 for(const n of synthetic)assert(api.choices(api.contextAt(states,n.beat),n.midi).includes(n.clef));
 for(const state of states)for(const clef of ['treble','bass']){let seen=false,gap=false;for(let m=0;m<128;m++){const ok=api.choices(state,m).includes(clef);if(ok){assert(!gap);seen=true;}else if(seen)gap=true;}}
}
console.log('1,000 randomized scores: every written onset uses its exact clef; each clef occupies a contiguous range in every context.');
