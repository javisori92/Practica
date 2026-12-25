'use strict';
const assert=require('node:assert/strict'),api=require('../dist/piano-key-staff.js'),glyphs=require('../dist/piano-key-native-glyphs.js');
assert.deepEqual(api.describe(60).map(d=>[d.clef,d.position,d.ledger]),[['treble',-2,[-2]],['bass',10,[10]]]);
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
assert.equal(api.fits(60,110,true,true,768,1024),true);
assert.equal(api.fits(60,90,true,true,768,1024),false,'do not compress two native glyph systems below readable size');
assert.equal(api.describe(21)[0].octave,'15mb');assert.equal(api.describe(108)[0].octave,'15ma');
assert.equal(api.fits(35,90,false,false,768,1024),false);
assert.equal(api.fits(60,70,true,true,768,1024),false);
assert.equal(api.fits(60,100,true,true,896,414),false);
const backup=require('../dist/practica-backup.js'),profile={id:'a',name:'Ana',instrument:'piano',createdAt:'2026-03-01T10:00:00Z'},data={scores:[],attempts:[],expression:[],prefs:{piano:{showKeyStaff:true,showKeyNames:true}}};
const copy=backup.make(profile,data,['piano','violin']);
assert.equal(copy.data.prefs.piano.showKeyStaff,true);
assert.deepEqual(backup.parse(JSON.stringify(copy),['piano','violin']),copy);
assert.throws(()=>backup.make(profile,{...data,prefs:{violin:{showKeyStaff:true}}},['piano','violin']));
console.log('Mini staff: native MuseScore SVG glyphs, actual diatonic positions, ledger lines, octave indications, readable adaptive space and backup.');
