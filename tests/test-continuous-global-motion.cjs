'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const ctx=vm.createContext({});
vm.runInContext(fs.readFileSync('dist/music-tools.js','utf8'),ctx);
const m=(beat,end,x,sx,anchors)=>({beat,end,x,sx,xAnchors:anchors.map(([beat,x])=>({beat,x}))});
// A one-beat pickup, uneven durations, sustained upper voices, a silent
// measure between attacks, and a final long note are ordinary musical input.
const system=[m(0,1,0,92,[[0,18],[.5,52]]),m(1,5,92,300,[[1,104],[1.25,145],[4,350]]),m(5,9,392,220,[]),m(9,13,612,360,[[9,640],[10,760],[10.5,814],[11.5,912]])];
const at=(beat,player=false)=>{const a=system.find(m=>beat<m.end)||system.at(-1);return ctx.PracticaMusic.smoothX(a,beat,{systemMeasures:system,player},NaN)};
for(const measure of system)for(const col of measure.xAnchors)assert.equal(at(col.beat),col.x);
let last=at(0);for(let b=0;b<=13;b+=.002){const x=at(b);assert(x>=last-1e-8,`nonmonotone ${b}: ${x}<${last}`);last=x;}
for(const b of [1,5,9,...system.flatMap(m=>m.xAnchors.map(a=>a.beat)).filter(b=>b>0)]){
 const h=.00001,dl=(at(b)-at(b-h))/h,dr=(at(b+h)-at(b))/h;
 assert(Math.abs(dl-dr)<.04,`discontinuous speed at ${b}: ${dl}, ${dr}`);
}
assert(at(6)<at(7)&&at(7)<at(8),'continuous through full rest');
assert(at(12)<at(12.5)&&at(12.5)<at(13),'continuous through final sustained note');
// Independent reading voice: ignored lower attacks do not become anchors.
for(const row of system)row.playerCursor={anchors:[row.xAnchors[0]].filter(Boolean)};
assert.equal(at(1,true),104);assert.notEqual(at(1.25,true),145);assert(at(4,true)<at(5,true));
// Both a native scroll on seek and periodic rebase keep the rendered paper
// on precisely the same subpixel coordinate as the musical transport.
const h=fs.readFileSync('dist/index.html','utf8'),part=h.slice(h.indexOf('function scrollPaper('),h.indexOf('function followContinuous('));vm.runInContext(part,ctx);
const paper={style:{}},outer={pos:0,writes:0,get scrollLeft(){return this.pos},set scrollLeft(v){this.writes++;this.pos=Math.round(v)}};
for(let x=0;x<300;x+=.333){ctx.scrollPaper(outer,paper,x,48);const shift=parseFloat(paper.style.transform.split('(')[1]||0);assert(Math.abs(outer.scrollLeft-shift-x)<1e-9);}
assert(outer.writes<10,outer.writes);ctx.scrollPaper(outer,paper,3.55,0);assert.equal(outer.scrollLeft,4);assert(!h.includes("c.style.translate=cursorScale"));
console.log('PASS exact anchor geometry, C1 measure seams, long/silent durations, separate reading voice and stable subpixel compositor rebasing');
