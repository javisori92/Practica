'use strict';
// Exercise the real stream reader and offline worker protocol with synthetic bytes.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync('dist/msbasic-engine.js','utf8');
const sandbox={BYTES:6,document:{baseURI:'https://example.test/'},URL,setTimeout,clearTimeout,
 root:{},offlineMidi:new WeakMap(),ready:()=>true};
sandbox.root.Worker=sandbox.Worker=class {
 terminate(){}
 postMessage(){
  for(const offset of [0,2])this.onmessage({data:{type:'chunk',offset,total:4,sampleRate:8000,left:new Float32Array(2),right:new Float32Array(2)}});
  this.onmessage({data:{type:'done',peak:.3,total:4}});
 }
};
const read=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
vm.runInNewContext(read('async function readBank','async function validated')+
 read('function cancelOfflineMidi','// The simple player needs'),sandbox);
const stream=()=>new Response(new ReadableStream({start(c){
 c.enqueue(new Uint8Array(2));c.enqueue(new Uint8Array(4));c.close();
}}));
(async()=>{
 const values=[];
 sandbox.bank=report=>sandbox.readBank(stream(),report);
 const ctx={createBuffer:(_,length)=>({length,copyToChannel(){}})};
 const prepared=await sandbox.prepareOfflineMidi(ctx,{events:[]},1,'test',null,0,[],x=>values.push(Math.round(100*x)));
 assert.deepEqual(values,[15,45,45,73,100]);
 prepared.discard();
 await assert.rejects(sandbox.readBank(new Response(new Uint8Array(3)),()=>{}),/incompleta/);
})().catch(err=>{console.error(err);process.exitCode=1;});
