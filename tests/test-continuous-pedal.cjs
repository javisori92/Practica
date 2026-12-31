'use strict';
// The two keys lift in reverse attack order. Partial damper samples must be
// looked up per key, with the original note lengths and raw CC64 intact.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const h=fs.readFileSync('dist/index.html','utf8');
vm.runInThisContext(h.slice(h.indexOf('/* Pulso: importación MusicXML/SMF'),h.indexOf('</script><script>/* Pulso: confidence-gated')));
vm.runInThisContext(h.slice(h.indexOf('/* Pulso · tiempo original'),h.indexOf('</script><script>window.PulsoBank')));
const track=[
 0,0x90,60,86,0,0x90,67,84,
 6,0xb0,64,76,54,0x80,67,0,
 6,0xb0,64,116,54,0x80,60,0,
 120,0xb0,64,0,0,0xff,0x2f,0
];
const file=new File([new Uint8Array([77,84,104,100,0,0,0,6,0,0,0,1,0,120,77,84,114,107,0,0,0,track.length,...track])],'pedal.mid');
(async()=>{
 for(const nativeArcade of [true,false]){
  const piece=await PulsoImport.read(file,{nativeArcade});
  const t=piece.tracks.find(t=>t.midiChannel===0&&!t.compositeTrack);
  assert.deepEqual(t.playbackPedals.map(c=>c.value),[76,116,0]);
  assert.deepEqual(t.notes.map(n=>[n.midi,n.duration,n.playback.pedalDepth,n.playback.sustainUntil]),[[60,1,116,2],[67,.5,76,2]]);
 }
})().catch(err=>{console.error(err);process.exitCode=1;});
