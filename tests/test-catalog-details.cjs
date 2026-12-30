'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('dist/index.html','utf8');
const start=html.indexOf('const detailQueue=');
const timers=[],items=Array.from({length:47},(_,id)=>({id,notation:true}));
let loads=0,live=0,peak=0,redraws=0,lyrics=0;
const ctx={
 imported:items,profileInstrument:'voice',instrumentId:'voice',session:null,hearing:null,page:'catalog',
 document:{hidden:false,querySelector:()=>null},
 scoreMetadata:{missing:p=>p.composer===undefined},
 setTimeout(fn,delay){timers.push({fn,delay});return 1},
 async ensureScoreMetadata(p){
  loads++;live++;peak=Math.max(peak,live);
  await Promise.resolve();
  live--;p.composer='QA';p.subtitle='';
 },
 async hydrateVocalLyrics(p){lyrics++;p.lyricRevision=2},
 renderLibrary(){redraws++}
};
vm.runInNewContext(html.slice(start,html.indexOf("if(document.readyState",start)),ctx);
(async()=>{
 ctx.scheduleCatalogDetails(true);
 assert.equal(timers.length,1);
 ctx.page='practice';
 await timers.shift().fn();
 assert.equal(loads,0);
 ctx.page='catalog';
 while(timers.some(t=>t.fn===ctx.loadCatalogDetails)){
  await timers.splice(timers.findIndex(t=>t.fn===ctx.loadCatalogDetails),1)[0].fn();
 }
 assert.equal(loads,items.length);
 assert.equal(peak,4);
 assert.equal(lyrics,items.length);
 assert.equal(timers.length,1);
 timers.shift().fn();
 assert.equal(redraws,1);
 ctx.scheduleCatalogDetails();
 assert.equal(timers.length,0);
 console.log('PASS bounded metadata migration, deduplication and repaint');
})().catch(err=>{console.error(err);process.exitCode=1});
