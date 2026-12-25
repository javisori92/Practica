// Exercise the installed WebMscore WASM engine directly in Node; no music
// retrieval, browser dependency or change to the bundled engine is needed.
const fs=require('fs'), Module=require('module'), path=require('path'), assert=require('assert/strict');
const base=path.resolve(__dirname,'..'),source=path.join(base,'dist/engraving/v1.2.1/webmscore.js'),code=fs.readFileSync(source,'utf8');
const start=code.indexOf('    var Module$1 ='),end=code.indexOf('    /** @type {WebMscore} */\n    let score;');
assert(start>=0&&end>start,'WebMscore worker boundary changed; update the test harness instead of altering the vendor engine.');
global.location=new URL('file://'+source);global.fetch=undefined;
const mod=new Module(source);mod.filename=source;mod.paths=Module._nodeModulePaths(path.dirname(source));
mod._compile(code.slice(start,end)+'\nmodule.exports=WebMscore;',source);
(async()=>{
 const engine=mod.exports;await engine.ready;
 const data=fs.readFileSync(path.join(__dirname,'fixtures/tuplet-groups.musicxml'));
 const score=await engine.load('xml',new Uint8Array(data),[],true);
 try{
  const svg=await score.saveSvg(0);assert(svg.length>1000);
  const native=await score.saveMsc('mscx'),mscx=typeof native==='string'?native:Buffer.from(native).toString('utf8');
  const groups=[...mscx.matchAll(/<Tuplet\b[^>]*>([\s\S]*?)<\/Tuplet>/g)].map(g=>['actualNotes','normalNotes','baseNote'].map(tag=>g[1].match(new RegExp('<'+tag+'>([^<]*)<\\/'+tag+'>'))?.[1]));
  assert.deepEqual(groups,[['3','2','eighth'],['5','4','16th'],['7','4','16th']]);
  const mscz=await score.saveMsc('mscz');assert(mscz.length>100);
  const roundTrip=await score.saveXml(),xml=typeof roundTrip==='string'?roundTrip:Buffer.from(roundTrip).toString('utf8');
  assert.equal((xml.match(/<time-modification>/g)||[]).length,15);
  assert.equal((xml.match(/<tuplet\b[^>]*type="start"/g)||[]).length,3);
  assert.equal((xml.match(/<tuplet\b[^>]*type="stop"/g)||[]).length,3);
  console.log('Bundled WebMscore: actual MusicXML import, SVG layout, native MSCX/MSCZ and all 3 exact native tuplet ratios passed. XML re-export by engine may quantize septuplets; source MusicXML remains canonical.');
 } finally {score.destroy();}
})().catch(err=>{console.error(err);process.exitCode=1;});
