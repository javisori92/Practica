'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const h=fs.readFileSync('dist/index.html','utf8');vm.runInThisContext(h.slice(h.indexOf('/* Pulso: importación MusicXML/SMF'),h.indexOf('</script><script>/* Pulso: confidence-gated')));vm.runInThisContext(h.slice(h.indexOf('/* Pulso · tiempo original'),h.indexOf('</script><script>window.PulsoBank')));
const chunk=(tag,body)=>{
 const head=Buffer.alloc(8);head.write(tag);head.writeUInt32BE(body.length,4);
 return Buffer.concat([head,Buffer.from(body)]);
};
async function read(signature){
 const end=[0,255,47,0];
 const file=new File([Buffer.concat([chunk('MThd',[0,1,0,2,1,224]),
  chunk('MTrk',[...signature,...end]),chunk('MTrk',[0,144,60,90,131,96,128,60,0,...end])])],'qa.mid');
 return PulsoImport.read(file);
}
(async()=>{
 for(const fifths of [-7,-2,0,3,7,9,null]){
  const p=await read(fifths===null?[]:[0,255,89,2,fifths&255,0]);
  const expected=fifths===null||fifths>7?undefined:fifths;
  assert.equal(p.fifths,expected);
  assert.equal(p.tracks[0].fifths,expected);
 }
 console.log('PASS MIDI signed key signatures, missing and malformed events');
})().catch(err=>{console.error(err);process.exitCode=1});
