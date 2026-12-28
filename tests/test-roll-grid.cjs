const assert=require('node:assert/strict');const S=require('../dist/arcade-sequencer.js');
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
const edges=[0,.5,3.5,6.5,9.5,12];
near(S.snapInBar(.55,edges,1/3),.5); near(S.snapInBar(.85,edges,1/3),.5+1/3); near(S.snapInBar(3.49,edges,1/3),3.5); near(S.snapInBar(12,edges,1/3),12);
for(const zoom of [16,38.4,48,75.31,256]){const g=S.rollGuides(.5,3.5,.5,1/3,zoom);assert.deepEqual(g.filter(x=>x.kind==='beat').map(x=>[x.beat,x.number]),[[1,2],[1.5,3],[2,4],[2.5,5],[3,6]]);assert.ok(g.every((x,i)=>x.beat>.5&&x.beat<3.5&&(!i||x.beat>g[i-1].beat)));for(const x of g.filter(x=>x.kind==='sub'))near((x.beat-.5)*3,Math.round((x.beat-.5)*3));}
console.log('PASS measure-relative subdivision, pickup, meter changes, triplets at fractional zoom');
