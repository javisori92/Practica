'use strict';
const assert=require('node:assert/strict'),A=require('../dist/piano-arcade.js'),B=require('../dist/practica-backup.js');
let k=0;const fx=A.arcadeEffects(()=>((++k*137)%1000)/1000);
let s=fx.step(0,[],0,400);assert.equal(s.particles.length,0);assert.equal(s.rings.length,0);
fx.attack(.5,true);assert.equal(fx.particles.length,34);assert.equal(fx.rings.length,1);
assert.equal(fx.award(1,.5),true);assert.equal(fx.award(1,.5),false);assert.equal(fx.particles.length,76);
fx.seed([{i:7,status:'good'}]);assert.equal(fx.award(7,.5),false);
s=fx.step(.016,[{x:.5,width:.18}],5,400);assert.equal(s.combo,5);assert.ok(s.rings.length>=5);assert.ok(s.particles.some(p=>['#ffd674','#ffad49'].includes(p.color)));
s=fx.step(.032,[],10,400,600);assert.ok(s.celebrations.length>0&&s.celebrations.some(p=>p.x<0)&&s.celebrations.some(p=>p.x>1));
s=fx.step(.048,[],30,400,600);assert.ok(s.celebrations.some(p=>p.golden&&p.y<=-580));assert.ok(s.celebrations.length<=64);
for(let i=0;i<1000;i++){fx.attack(.5,true);s=fx.step(.02+i*.016,[{x:.5,width:.2}],5,400);assert.ok(s.particles.length<=A.FX_LIMIT&&s.rings.length<=A.FX_RINGS);}
assert.ok(s.particles.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.life>0));
for(let i=0;i<100;i++)s=fx.step(17+i*.045,[],0,400);
assert.equal(s.particles.length,0);assert.equal(s.rings.length,0);assert.equal(s.combo,0);assert.equal(s.celebrations.length,0);
fx.reset();assert.equal(fx.award(1,.5),true);fx.reset();assert.equal(fx.particles.length,0);
const p={id:'a',name:'Ana',instrument:'piano',createdAt:'2026-03-01T10:00:00Z'},data={scores:[],attempts:[],expression:[],prefs:{piano:{arcadeEffects:false}}};const b=B.make(p,data,['piano']);assert.equal(b.data.prefs.piano.arcadeEffects,false);assert.deepEqual(B.parse(JSON.stringify(b),['piano']),b);assert.throws(()=>B.make(p,{...data,prefs:{piano:{arcadeEffects:'on'}}},['piano']));
console.log('Arcade FX: no idle bursts, unique awards, persistent preference, bounded particles and rings, contact, streak, expiration, reset.');
