const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const self={registration:{scope:'https://example.test/Practica/'},addEventListener(){}};
const script=fs.readFileSync(__dirname+'/../dist/sw.js','utf8');
const {verifyRelease,primeShell,versionMarker}=vm.runInNewContext(script+'\n;({verifyRelease,primeShell,versionMarker})',{
 self,URL,Request,TextDecoder,fetch:async()=>new Response(++requests===1?versionMarker:'wrong release'),
 caches:{open:async()=>({addAll:async()=>{},match:async()=>new Response(versionMarker)}),delete:async()=>{removed=true}}
});
let requests=0,removed=false;
(async()=>{
 let cancelled=false;
 const encoder=new TextEncoder();
 const response=new Response(new ReadableStream({
  start(c){for(const char of versionMarker)c.enqueue(encoder.encode(char))},
  cancel(){cancelled=true}
 }));
 await verifyRelease(response);
 assert(cancelled);
 await verifyRelease({ok:true,text:async()=>versionMarker});
 await assert.rejects(verifyRelease(new Response('wrong release')),/release not ready/);
 await assert.rejects(verifyRelease(new Response(versionMarker,{status:503})),/release not ready/);
 await assert.rejects(primeShell(),/release not ready/);
 assert.equal(requests,2);
 assert(removed,'Remove the mixed installation when the final probe changes');
 console.log('PASS shell release checks');
})().catch(err=>{console.error(err);process.exitCode=1});
