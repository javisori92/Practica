'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('dist/index.html','utf8'),context=vm.createContext({});
for(const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g))if(m[1].includes('root.PulsoPlayback=Object.freeze'))vm.runInContext(m[1],context);
const engine=context.PulsoPlayback,base={attack:.012,offset:0,release:.045};
const tone=(key,d=2,x={},m=65)=>engine.articulate(base,{note:{expr:x}},key,m,d);
for(const key of ['alto-sax','tenor-sax','violin','cello','flute','trumpet']){
 const v=tone(key);assert.ok(v.curve&&v.delay>=.2&&v.delay+v.span<=2);
 assert.equal(v.curve[0],0);assert.equal(v.curve.at(-1),0);
 assert.ok(Math.max(...v.curve)<=8&&Math.abs(v.curve.reduce((a,b)=>a+b,0)/v.curve.length)<.1);
 assert.ok(!tone(key,.34).curve&&!tone(key,2,{staccato:true}).curve);
 assert.ok(tone(key,2,{strongAccent:true}).attack<v.attack);
 assert.equal(engine.articulate(base,{note:{playback:{measuredVelocity:true}}},key,65,2),base);
}
assert.ok(tone('clarinet',1,{},80).attack>tone('clarinet',1,{},56).attack);
assert.ok(tone('guitar',1,{},80).pluck<tone('guitar',1,{},45).pluck);
assert.equal(tone('piano'),base);assert.equal(tone('drums'),base);
context.PracticaOutput={get:()=>({expressive:false})};assert.equal(tone('violin'),base);
