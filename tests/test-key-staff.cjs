'use strict';
const assert=require('node:assert/strict'),api=require('../dist/piano-key-staff.js');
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
 assert.match(api.markup(m),/<ellipse/);
}
assert.equal(api.fits(60,90,true,true,768,1024),true);
assert.equal(api.fits(35,90,false,false,768,1024),false);
assert.equal(api.fits(60,70,true,true,768,1024),false);
assert.equal(api.fits(60,100,true,true,896,414),false);
const backup=require('../dist/practica-backup.js'),profile={id:'a',name:'Ana',instrument:'piano',createdAt:'2026-03-01T10:00:00Z'},data={scores:[],attempts:[],expression:[],prefs:{piano:{showKeyStaff:true,showKeyNames:true}}};
const copy=backup.make(profile,data,['piano','violin']);
assert.equal(copy.data.prefs.piano.showKeyStaff,true);
assert.deepEqual(backup.parse(JSON.stringify(copy),['piano','violin']),copy);
assert.throws(()=>backup.make(profile,{...data,prefs:{violin:{showKeyStaff:true}}},['piano','violin']));
console.log('Mini staff: exact diatonic positions, ledger lines, octaves, adaptive space and backup.');
