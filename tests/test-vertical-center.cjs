'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const h=fs.readFileSync('dist/index.html','utf8'),read=(a,b)=>h.slice(h.indexOf(a),h.indexOf(b,h.indexOf(a)));
const ctx={};vm.createContext(ctx);
vm.runInContext(read('function verticalCenteredFit(','function sharedVerticalZoomBounds(')+'\n'+read('function portraitStaffCenter(','function portraitReadingOffset(')+'\n'+read('function verticalScrollTarget(','function centerVertical('),ctx);
const crop={x:0,y:20,w:400,h:280},lines=Array.from({length:10},(_,i)=>({y:80+i*20}));
const center=ctx.portraitStaffCenter(lines,crop,1,crop.h/2);
for(const height of [150,200,390,500,700,1100]){
 const scale=ctx.verticalCenteredFit(crop,lines,1.8,height,()=>19);
 assert(scale>0&&scale<=1.8);
 assert(center*scale<=(height-12)/2+.5);
 assert((crop.h-center)*scale+19<=(height-12)/2+.5);
}
assert.equal(ctx.verticalCenteredFit(crop,lines,.3,800,()=>19),.3,'do not enlarge or alter ordinary fit width');
const node={getBoundingClientRect:()=>({top:340})};
const outer={getBoundingClientRect:()=>({top:100}),scrollTop:300,scrollHeight:1000,clientHeight:250,clientTop:0};
assert.equal(ctx.verticalScrollTarget(outer,node,100),515);
assert.equal(ctx.verticalScrollTarget({...outer,clientHeight:500},node,100),390,'larger gap moves target center up');
assert.equal(ctx.verticalScrollTarget({...outer,scrollHeight:520},node,100),270,'clamp within content');
assert.equal(ctx.verticalScrollTarget({...outer,scrollTop:0}, {getBoundingClientRect:()=>({top:100})},30),0);
assert.match(h,/if\(h!==verticalLayoutHeight\|\|widthChanged\)\{\s*buildVertical\(\);showVertical/);
assert.match(h,/ResizeObserver\(\(\)=>\{if\(!verticalResizeFrame\)verticalResizeFrame=requestAnimationFrame\(refreshVerticalViewport\)\}\)/);
assert.match(h,/Math.abs\(verticalScrollTarget\(outer,node,verticalStaffCenter\(state.systems\[i\],node\)\)-outer.scrollTop\)>2/);
console.log('Vertical center: fit height about actual staff midpoint with annotation lane, exact scroll geometry, keyboard resize and following recovery.');
