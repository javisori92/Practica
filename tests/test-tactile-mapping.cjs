const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('dist/index.html','utf8');const black=m=>[1,3,6,8,10].includes(m%12);
let hit;const k={contains:n=>buttons.has(n),getBoundingClientRect:()=>({left:10,top:50,width:350,height:180})};const buttons=new Set();const ctx={black,cap:(v,l,h)=>Math.max(l,Math.min(v,h)),$:()=>k,document:{elementFromPoint:()=>hit},layout:[],input:'touch',pointers:new Map(),physical:new Map(),visibleKeys:new Map(),releaseTone:()=>{},captureOff:()=>{},touchScoreTime:()=>0};vm.createContext(ctx);
for(const [a,b] of [['function fitPianoRange(','function handForNote('],['function pianoHeightBudget(','function pianoAvailableWidth('],['function pointerKey(','$(\'keyboard\').addEventListener(\'pointerdown\''],['function touchUp(','function tactilePerformance(']])vm.runInContext(html.slice(html.indexOf(a),html.indexOf(b)),ctx);
for(const [w,h] of [[360,800],[390,844],[800,360],[844,390],[768,1024],[1024,768]]){
 const budget=ctx.pianoHeightBudget(w,h);for(const [lo,hi] of [[60,72],[60,84],[48,84],[21,108]]){
  const r=ctx.pianoAdaptiveRegister(lo,hi,1,w,budget,true,true);assert(r[0]<=lo&&r[1]>=hi);const count=Array.from({length:r[1]-r[0]+1},(_,i)=>r[0]+i).filter(m=>!black(m)).length;const min=ctx.fitPianoRange(lo,hi,Math.max(1,Math.ceil((hi-lo)/12)));const minCount=Array.from({length:min[1]-min[0]+1},(_,i)=>min[0]+i).filter(m=>!black(m)).length;if(w/minCount>=25)assert(w/count>=25);
 }
}
const white={dataset:{midi:'60'},closest:()=>white},sharp={dataset:{midi:'61'},closest:()=>sharp};buttons.add(white);buttons.add(sharp);ctx.layout=[{m:60,x:0,w:.5,dark:false},{m:61,x:.345,w:.31,dark:true},{m:62,x:.5,w:.5,dark:false}];
hit=sharp;assert.equal(ctx.pointerKey({clientX:184,clientY:100}),61);hit=white;assert.equal(ctx.pointerKey({clientX:184,clientY:200}),60);hit=k;k.closest=()=>null;assert.equal(ctx.pointerKey({clientX:186,clientY:229}),62);assert.equal(ctx.pointerKey({clientX:360,clientY:100}),null);hit={closest:()=>null};assert.equal(ctx.pointerKey({clientX:184,clientY:100}),null);
let unpressed=0;ctx.visibleKeys.set(60,{classList:{remove:()=>unpressed++}});ctx.pointers.set(2,60);ctx.touchUp(60,'p1');assert.equal(unpressed,0);ctx.pointers.delete(2);ctx.physical.set('a',60);ctx.touchUp(60,'p2');assert.equal(unpressed,0);ctx.physical.clear();ctx.touchUp(60,'ka');assert.equal(unpressed,1);
console.log('Touch geometry and overlapping black/white hits, edge fallback, concurrent holds and release: PASS');
