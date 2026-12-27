'use strict';
const assert=require('node:assert/strict'),v=require('../dist/voice-track.js');
const t=(id,name,notes,transpose=0)=>({sourceTrackId:id,xmlPart:id,name,notes:notes.map(([midi,beat,duration],i)=>({sourceEventId:id+'-'+i,midi,beat,duration})),transpose});
const p={tracks:[t('P','Piano',[[60,0,2],[64,0,2],[67,0,2],[60,2,2]]),t('T','Trompeta',[[62,1,1]],-2),t('A','Arcade',[[60,0,2],[64,2,2]])],layoutInfo:[{xmlPart:'A',name:'Arcade'}]};
const c=v.guideConfig(p);assert.equal(c.trackId,'A');assert.equal(c.kind,'custom');assert.equal(c.cuts.length,2);
const parts=v.cutTracks(p,p.tracks.slice(0,2),c);assert.deepEqual(parts[0].notes.map(n=>n.midi),[64,67,60]);assert.equal(parts[1].notes.length,0);
assert.equal(p.tracks[0].notes.length,4);assert.equal(p.tracks[1].notes.length,1);
assert.equal(v.guideConfig({...p,layoutInfo:[],tracks:p.tracks.map(t=>({...t,name:'Pista'}))}),null);
console.log('PASS explicit Arcade guide: remove matching sounding pitch/time only, preserve other chord notes and original tracks.');
