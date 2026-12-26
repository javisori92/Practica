'use strict';
const assert=require('node:assert/strict'),A=require('../dist/piano-arcade.js');
const seeded=()=>{let seed=12345678;return ()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296)};
const f=A.arcadeEffects(seeded());
const none=f.step(0,[],0,400,600);assert.equal(none.celebrations.length,0);
const first=f.step(.016,[],10,400,600),foil=first.celebrations.filter(p=>!p.golden);
assert.ok(foil.length>=36&&foil.every(p=>p.vy<0&&(p.x<0&&p.vx>0||p.x>1&&p.vx<0)),'two upward, inward cones');
const pos=foil[0],rx=pos.x,ry=pos.y,rot=pos.rotation;
f.step(.216,[],10,400,600);assert.notEqual(pos.rotation,rot);assert.ok(pos.x>rx&&pos.y<ry,'motion over real elapsed time');
const thirty=f.step(.232,[],30,400,600,{gold:true});assert.ok(thirty.gold&&thirty.goldGlow>.9);
assert.ok(thirty.celebrations.some(p=>p.golden&&p.y<-590));assert.ok(thirty.celebrations.length<=A.FX_CELEBRATIONS);
const record=f.step(.25,[],31,400,600,{record:true});const count=record.celebrations.length;
f.step(.266,[],32,400,600,{record:true});assert.ok(f.celebrations.length<=count,'record fires once');
f.step(2.5,[],32,400,600);assert.equal(f.celebrations.length,0);assert.equal(f.particles.length,0);assert.equal(f.rings.length,0);
f.reset();f.seed([{i:1,status:'good'}],30,{gold:true,record:true});assert.equal(f.award(1,.5),false);assert.equal(f.step(0,[],30,400,600,{gold:true,record:true}).celebrations.length,0);
const compare=(hz)=>{
 const x=A.arcadeEffects(seeded());x.step(0,[],10,400,600);const p=x.celebrations[0];
 for(let i=1;i<=hz/2;i++)x.step(i/hz,[],10,400,600);
 return {x:p.x,y:p.y,life:p.life,rotation:p.rotation};
};
const a=compare(60),b=compare(30);assert.ok(Math.abs(a.x-b.x)<.035&&Math.abs(a.y-b.y)<3&&Math.abs(a.life-b.life)<1e-8&&Math.abs(a.rotation-b.rotation)<1e-8,{a,b});
const economy=A.arcadeEffects(seeded());economy.step(0,[],0,400,600,{},.55);economy.attack(.5,true);assert.ok(economy.particles.length<34);
for(let i=1;i<2000;i++){
 economy.attack(.4,true,i%2===0);const s=economy.step(i/60,[{x:.4,width:.1,gold:i%2===0}],i,400,600,{},.55);
 assert.ok(s.particles.length<=A.FX_LIMIT&&s.rings.length<=A.FX_RINGS&&s.celebrations.length<=A.FX_CELEBRATIONS);
 assert.ok([...s.particles,...s.celebrations].every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.life>0));
}
economy.reset();assert.equal(economy.particles.length+economy.rings.length+economy.celebrations.length,0);
// Same synthetic Arcade events with and without visual effects: identical full score.
const chart={notes:Array.from({length:40},(_,i)=>({i,midi:60+i%3,at:i*.3,end:i*.3+.25,length:.25,targetDuration:.25,minimum:.125,weight:1,window:.1,staccato:false})),duration:12};
const run=fx=>{const j=A.judge(chart);for(const n of chart.notes){const matched=j.on(n.midi,n.at,'n'+n.i);assert.ok(matched);if(fx){fx.attack(.5,true);fx.step(n.at,[{x:.5,width:.2}],j.metrics().streak,400,600)}j.off('n'+n.i,n.at+.25);if(fx){fx.award(n.i,.5);fx.step(n.at+.25,[],j.metrics().streak,400,600)}}return j.finish(12)};
assert.deepEqual(run(A.arcadeEffects(seeded())),run(null));assert.equal(run(null).points,10000);
console.log('Arcade effects: launch geometry, foil motion, golden/record milestones, time-based 30/60 convergence, quality cap, long-stall expiry, seed/reset, scoring independent of effects.');
