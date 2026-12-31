'use strict';
const assert=require('node:assert/strict'),api=require('../dist/piano-key-staff.js'),glyphs=require('../dist/piano-key-native-glyphs.js');
assert.deepEqual(api.describe(60,['treble','bass']).map(d=>[d.clef,d.position,d.ledger]),[['treble',-2,[-2]],['bass',10,[10]]]);
assert.equal(api.describe(64)[0].position,0); // E4: treble bottom line
assert.equal(api.describe(43)[0].position,0); // G2: bass bottom line
assert.equal(api.describe(65)[0].position,1);
assert.equal(api.describe(21)[0].shift,-2); // unused guide key
assert.equal(api.describe(108)[0].shift,2); // unused guide key
assert.equal(api.describe(21,undefined,true)[0].shift,0);
assert.equal(api.describe(108,undefined,true)[0].shift,0);
assert.deepEqual(api.describe(21,undefined,true)[0].ledger,[-2,-4,-6,-8,-10,-12]);
assert.deepEqual(api.describe(108,undefined,true)[0].ledger,[10,12,14,16,18,20,22,24,26]);
assert.equal(api.describe(61).length,0);
const white=[0,2,4,5,7,9,11],pitch=m=>7*Math.floor(m/12)+white.indexOf(m%12);
// Check all 88 physical pitches. Black keys still use their original
// unlabelled treatment; the 52 labelled white pitches are exact in both clefs.
let whiteCount=0;
for(let m=21;m<=108;m++){
 if(!white.includes(m%12)){assert.deepEqual(api.describe(m),[]);continue;}
 whiteCount++;
 for(const c of ['treble','bass']){
 const d=api.describe(m,[c],true)[0],pos=pitch(m)-pitch(c==='treble'?64:43);
 assert.equal(d.position,pos);assert.equal(d.written,m);assert.equal(d.shift,0);assert.equal(d.octave,'');
 const ledger=[];for(let p=-2;p>=pos;p-=2)ledger.push(p);for(let p=10;p<=pos;p+=2)ledger.push(p);
 assert.deepEqual(d.ledger,ledger);
 const svg=api.markup(m,[c],null,true);assert.doesNotMatch(svg,/native-octave-mark|8va|8vb|15ma|15mb/);assert.ok(svg.includes(glyphs[d.clef].clefPath));assert.ok(svg.includes(glyphs[d.clef].notePath));assert.match(svg,/native-key-note/);assert.doesNotMatch(svg,/<ellipse|BarLine|TimeSig|KeySig/);const ledgerCounts=[...svg.matchAll(/<g class="native-ledger-lines"[^>]*>(.*?)<\/g>/g)].map(g=>(g[1].match(/<path /g)||[]).length);assert.deepEqual(ledgerCounts,[ledger.length]);const b=api.bounds(d);assert.ok(b.min<=4-d.position*.5-.544&&b.max>=4-d.position*.5+.537);
 }
}
assert.equal(whiteCount,52);
assert.equal(api.fits(60,110,true,true,768,1024,[60],()=>['treble','bass']),true);
assert.equal(api.fits(60,90,true,true,768,1024,[60],()=>['treble','bass']),false,'do not compress two native glyph systems below readable size');
assert.equal(api.describe(21)[0].octave,'15mb');assert.equal(api.describe(108)[0].octave,'15ma');
assert.equal(api.describe(21,undefined,true)[0].octave,'');assert.equal(api.describe(108,undefined,true)[0].octave,'');
assert.equal(api.fits(35,90,false,false,768,1024),false);
assert.equal(api.fits(60,70,true,true,768,1024,[60],()=>['treble','bass']),false);
assert.equal(api.fits(60,100,true,true,896,414),false);
const backup=require('../dist/practica-backup.js'),profile={id:'a',name:'Ana',instrument:'piano',createdAt:'2026-03-01T10:00:00Z'},data={scores:[],attempts:[],expression:[],prefs:{piano:{showKeyStaff:true,showKeyNames:true}}};
const copy=backup.make(profile,data,['piano','violin']);
assert.equal(copy.data.prefs.piano.showKeyStaff,true);
assert.deepEqual(backup.parse(JSON.stringify(copy),['piano','violin']),copy);
assert.throws(()=>backup.make(profile,{...data,prefs:{violin:{showKeyStaff:true}}},['piano','violin']));
console.log('Mini staff: native MuseScore SVG glyphs, actual diatonic positions, exact ledger lines for score pitches, compact marks only for unused extreme guides, readable adaptive space and backup.');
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

// Wide but vertically limited keyboards preserve all ledger lines at a
// proportional, common scale, rather than folding extreme pitches or clipping.
for(const ps of [[21,23,24,26,28,29,31], [88,89,91,93,95,96,98,100,101,103,105,107,108], [21,36,48,60,72,84,108]]){
 const geometry=api.layout(60,145,ps.includes(60),true,1280,1024,ps,undefined,()=>true);
 assert(geometry.fits,geometry);
 assert(geometry.staffHeight+geometry.nameSize+(ps.includes(60)?api.centerLabelHeight(60):0)<=145);
 for(const m of ps){const d=api.describe(m,undefined,true)[0],b=api.bounds(d);assert(geometry.frame.min<=b.min&&geometry.frame.max>=b.max);}
}
assert(!api.fits(24,70,true,true,390,844,[21,60,108]));
console.log('All 88 piano pitches checked: 52 natural notes with exact ledger count in both clefs; common frame contains extreme notes without octave substitution.');

// Used A0 and C8 show their original pitches while an otherwise unused
// adjacent key may show a compact octave mark without changing the guide row.
const extremes=[21,23,24,60,101,103,105,107,108],used=new Set([21,60,108]);
const mixed=api.layout(60,145,true,true,1536,1200,extremes,undefined,m=>used.has(m));assert(mixed.fits);
for(const m of extremes){const svg=api.markup(m,undefined,mixed.frame,used.has(m));
 if(used.has(m))assert.doesNotMatch(svg,/native-octave-mark/);else if(m<36||m>84)assert.match(svg,/native-octave-mark/);
 const b=api.bounds(api.describe(m,undefined,used.has(m))[0]);assert(mixed.frame.min<=b.min&&mixed.frame.max>=b.max);
}
console.log('Mixed register: used extreme pitches exact, unused extreme guide keys may compact, shared frame uncut.');
const changes=api.plan([{beat:0,midi:55,clef:'treble'},{beat:1,midi:57,clef:'bass'},{beat:2,midi:55,clef:'treble'},{beat:3,midi:57,clef:'bass'}]);
for(const beat of [0,2])for(const m of [55,57,59,60])assert.deepEqual(api.choices(api.contextAt(changes,beat),m),['treble']);
for(const beat of [1,3])for(const m of [55,57,59])assert.deepEqual(api.choices(api.contextAt(changes,beat),m),['bass']);
assert.equal(api.describe(55,['bass'],true)[0].position,7);assert.equal(api.describe(57,['bass'],true)[0].position,8);
assert.equal(api.describe(55,['treble'],true)[0].position,-5);
console.log('Passage G3 treble -> A3 bass -> G3 treble: contiguous guide changes in both directions.');
