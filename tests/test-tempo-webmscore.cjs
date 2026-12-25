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
 const data=Buffer.from(`<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Flute</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>480</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>120</per-minute></metronome></direction-type><sound tempo="120"/></direction><direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><beat-unit-dot/><per-minute>60</per-minute></metronome></direction-type><offset sound="yes">720</offset><sound tempo="90"/></direction><note><rest/><duration>480</duration><voice>1</voice><type>quarter</type></note><note><rest/><duration>240</duration><voice>1</voice><type>eighth</type></note><note><pitch><step>D</step><octave>4</octave></pitch><duration>240</duration><voice>1</voice><type>eighth</type></note><note><rest/><duration>960</duration><voice>1</voice><type>half</type></note></measure></part></score-partwise>`);
 const score=await engine.load('xml',new Uint8Array(data),[],true);
 try{const svg=await score.saveSvg(0);assert(svg.length>1000); const native=await score.saveMsc('mscx'),mscx=typeof native==='string'?native:Buffer.from(native).toString('utf8');const out=await score.saveXml(); const roundtrip=typeof out==='string'?out:Buffer.from(out).toString('utf8'); assert.match(roundtrip,/<beat-unit-dot\s*\/>[\s\S]*?<per-minute>60<\/per-minute>[\s\S]*?<sound tempo="90"/);
 assert.match(mscx,/<tempo>2<\/tempo>/);assert.match(mscx,/<tempo>1.5<\/tempo>/); assert.match(mscx,/<durationType>quarter<\/durationType>[\s\S]*?<durationType>eighth<\/durationType>[\s\S]*?<Tempo>[\s\S]*?<tempo>1.5<\/tempo>/); assert.match(mscx,/<sym>metAugmentationDot<\/sym> = 60/); console.log('Bundled MuseScore native render accepted both tempo marks at correct native musical position.');}finally{score.destroy();}
})().catch(err=>{console.error(err);process.exitCode=1;});
