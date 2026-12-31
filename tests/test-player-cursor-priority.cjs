'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const h=fs.readFileSync('dist/index.html','utf8'),read=(a,b)=>h.slice(h.indexOf(a),h.indexOf(b,h.indexOf(a))),ctx={close:(a,b)=>Math.abs(a-b)<.001,document:{body:{dataset:{flow:'player',instrument:'piano'}}},lastOpen:[{tracks:[{name:'Ambas manos'},{name:'Mano izquierda'}]},0]};
vm.createContext(ctx);vm.runInContext(read('function buildPianoCursorTimeline(','let noteNamesEnabled'),ctx);
const m=(beat,anchors)=>({beat,end:beat+4,x:beat*100,sx:400,xAnchors:anchors.map(([beat,x])=>({beat,x}))}),ms=[m(0,[[0,20],[.5,50],[1,200],[2,310],[3,370]]),m(4,[[4,430],[5,540],[6,620],[7,720]]),m(8,[[8,820],[9,880],[10,990],[11,1160]]),m(12,[])];
const written=new Map([['0.00000',[{staff:1,duration:4},{staff:2,duration:.5}]],['0.50000',[{staff:2,duration:.5}]],['1.00000',[{staff:2,duration:1}]],['2.00000',[{staff:2,duration:1}]],['3.00000',[{staff:2,duration:1}]],['4.00000',[{staff:1,duration:2},{staff:2,duration:1}]],['5.00000',[{staff:2,duration:1}]],['6.00000',[{staff:2,duration:1}]],['7.00000',[{staff:2,duration:1}]],...Array.from({length:4},(_,i)=>[(i+8).toFixed(5),[{staff:2,duration:1}]])]);
ctx.buildPianoCursorTimeline([{measures:ms,lines:Array(10).fill({})}],written);
const list=m=>Array.from(m.playerCursor.anchors,a=>a.beat);
assert.deepEqual(list(ms[0]),[0]);assert.deepEqual(list(ms[1]),[4,6,7]);assert.deepEqual(list(ms[2]),[8,9,10,11]);
const x=b=>{const m=ms[Math.min(3,Math.floor(b/4))];return ctx.nativeX(m,b,true,ctx.readingCursorNeighbors(m,true)).x;};
assert.equal(x(.5),71.25);assert.equal(x(1),122.5);assert.equal(x(2),225);assert.equal(x(4),430);assert.equal(x(6),620);assert.equal(x(7),720);assert(Math.abs(x(15.999)-1597.9124)<1e-8);
let prev=0;for(let b=0;b<16;b+=.01){const now=x(b);assert(now>=prev-1e-6,'cursor regressed at '+b);prev=now;}
assert(Math.abs(x(4-1e-5)-x(4))<.01);assert(Math.abs(x(12-1e-5)-x(12))<.01);
ctx.lastOpen[1]=1;assert.equal(x(1),200,'explicit left selection retains existing cursor behavior');ctx.lastOpen[1]=0;
ctx.document.body.dataset.flow='lesson';assert.equal(x(1),122.5,'practice follows the same upper staff');
console.log('Player cursor: sustained upper notes ignore accompaniment attacks, real rests follow left hand, tail and seams continuous, practice aligned.');
