'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const ctx={window:{}};vm.createContext(ctx);vm.runInContext(fs.readFileSync('dist/score-nav.js','utf8'),ctx);
const n=ctx.window.PulsoScoreNav,m={measureStarts:[0,4,8,12],end:16};
const make=indices=>({elements:m.measureStarts.map((_,id)=>({id})),events:indices.map((elid,i)=>({elid,position:i*2000}))});
let route=n.visitsFromNative(make([0,1,0,1,2,3]),m);assert(route.changed);assert.equal(route.end,24);assert.equal(n.writtenBeat(route,9),1);assert.equal(n.playbackBeat(route,1,9),9);assert.equal(n.playbackBeat(route,13,9),21);assert.deepEqual([...route.visits.map(v=>v.pass)],[1,1,2,2,1,1]);
route=n.visitsFromNative(make([0,1,2,3]),m);assert(!route.changed);assert.throws(()=>n.visitsFromNative(make([0,8]),m));assert.throws(()=>n.visitsFromNative(make([0,1,0]),m,{maxVisits:2}));assert.throws(()=>n.visitsFromNative(make([1,0]),m));
console.log('PASS native itinerary, monotonic bounds, repeat visits and cursor mapping');
