'use strict';
const A=require('../dist/piano-arcade.js'),assert=require('node:assert/strict');
const n={i:3,at:1,end:3,status:'waiting'},visual={end:3},f=(t,status='waiting',gold=false)=>A.arcadeTrail({...n,status,gold},visual,t,80,28,150,500);
for(const t of [.5,.99,1,1.1,2.4,2.999,3,3.04,3.14,3.26]){
 const r=f(t,t>=1?'held':'waiting');assert.ok(r,{t});assert.equal(r.x,80);assert.equal(r.w,28);assert.ok(r.alpha>0);
 if(t<3)assert.equal(r.burn,undefined);else{assert.ok(r.burn>=0&&r.burn<1);assert.equal(r.y+r.h,500)}
}
assert.equal(f(3.29),null);assert.ok(f(3.14).alpha<f(3.04).alpha);assert.ok(f(3.14).h<f(3.04).h);assert.equal(f(2,'good').kind,'trailGood');assert.equal(f(2,'held',true).kind,'trailGold');assert.equal(f(2,'miss').kind,'trailMiss');
assert.equal(A.arcadeTrail(n,visual,-5,80,28,150,500),null,'nothing offscreen');
const shorter=A.arcadeTrail(n,{end:2.9},2.91,80,28,150,500);assert.ok(shorter.burn>0,'repeat gap remains governed by visual tail');
let arcs=0,images=0;
const ctx={save(){},restore(){},drawImage(s,x,y,w,h){images++;assert.equal(this.globalCompositeOperation,'destination-over');assert.equal(w,28)},beginPath(){},moveTo(){},arc(x,y,r){arcs++;assert.ok(y<=500&&y>=465);assert.ok(r>0)},fill(){}};
A.drawArcadeTrails(ctx,[f(3.10)],{trail:{}},false);assert.equal(images,1);assert.equal(arcs,8);
arcs=images=0;A.drawArcadeTrails(ctx,Array(100).fill(f(3.10)),{trail:{}},true);assert.equal(images,24);assert.equal(arcs,96);
console.log('PASS exact bar-width trail, approach and hold, timed fade and embers, clipping, repeat gaps, status colors and bounded economy budget.');
