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
 const tmp=path.join(require('os').tmpdir(),'practica-reduction-'+process.pid+'.xml');
 require('child_process').execFileSync(process.execPath,[path.join(__dirname,'test-piano-reduction.cjs')],{env:{...process.env,QA_REDUCTION_XML:tmp},stdio:'pipe'});
 const data=fs.readFileSync(tmp);fs.unlinkSync(tmp);
 const score=await engine.load('xml',new Uint8Array(data),[],true);
 try{
 const svg=await score.saveSvg(0);assert(svg.length>1000);
 const positioned=await score.measurePositions();assert.equal(positioned.elements.length,3);
 const out=await score.saveXml();const xml=typeof out==='string'?out:Buffer.from(out).toString('utf8');
 console.log('Native rendering OK; roundtrip note data:',[...xml.matchAll(/<note[ >][\s\S]*?<\/note>/g)].map(n=>n[0].match(/<pitch>[\s\S]*?<\/pitch>/)?.[0]?.replace(/\s+/g,'')+' '+n[0].match(/<duration>(.*?)<\/duration>/)?.[1]).join(' | '));
 assert.equal((xml.match(/<pitch>/g)||[]).length,3);
 assert.match(xml,/<beats>3<\/beats>/);assert.match(xml,/<actual-notes>3<\/actual-notes>/);
 assert.match(xml,/<sound tempo="96"/);
 }finally{score.destroy()}
})().catch(err=>{console.error(err);process.exitCode=1;});
