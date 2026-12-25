const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const h=fs.readFileSync('dist/index.html','utf8'),css=fs.readFileSync('dist/piano-focus.css','utf8');
const ctx={};vm.runInNewContext(h.slice(h.indexOf('function portraitStaffCenter('),h.indexOf('function adjustLayout(')),ctx);
const lines=Array.from({length:5},(_,i)=>({y:100+24.8*i}));
const center=ctx.portraitStaffCenter(lines,{y:30,h:300},.5,75);
for(const available of [260,390,500,630,740]){
 const content=180,pad=ctx.portraitReadingOffset(available,content,center);
 assert(Math.abs(pad+center-available/2)<.01,'center with space '+available);
}
assert.equal(ctx.portraitReadingOffset(100,180,60),0);
assert.equal(ctx.portraitStaffCenter([],{y:0,h:300},.5,75),75);
assert.match(h,/if\(h!==verticalLayoutHeight\|\|widthChanged\)\{\s*buildVertical\(\);showVertical/);
assert.match(h,/requestAnimationFrame\(refreshVerticalViewport\)/);
assert.match(css,/\.focus-mode \.engraved-score #engravedRail\{padding-top:var\(--score-pad-top,0px\)/);
console.log('Portrait centering: real staff center, recalculated for guide and keyboard height, all score modes.');
