'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const h=fs.readFileSync('dist/index.html','utf8'),read=(a,b)=>h.slice(h.indexOf(a),h.indexOf(b,h.indexOf(a)));
const ctx={};vm.createContext(ctx);vm.runInContext(read('function verticalHeadingMetrics(','function buildVertical('),ctx);
const lines=(x,z)=>[100,125,150,175,200,300,325,350,375,400].map(y=>({x,y,z}));
const first={crop:{x:10,y:30,w:1070,h:450},lines:lines(220,1000),measures:[{x:220,sx:780,y:100,sy:300}],y:100};
const next={crop:{...first.crop},lines:lines(100,1000),measures:[{x:100,sx:900,y:100,sy:300}],y:100};
const short={crop:{x:10,y:30,w:400,h:450},lines:lines(100,330),measures:[{x:100,sx:230,y:100,sy:300}],y:100};
const el=(points,width)=>({getAttribute:k=>k==='points'?points:String(width)});
const page={querySelectorAll:()=>[el('980,100 980,400',2),el('997,100 997,400',6),el('1005,500 1005,800',2),el('1000,25 1000,32',8)]};
const before=JSON.stringify([first,next,short]);
let small;
for(const width of [390,844,1024,1366]){
 const scale=width/1070*.94,got=ctx.verticalHeadingMetrics(first,[first,next,short],page,scale,width,400);
 assert(Math.abs(got.insetRight-80*scale)<1e-8,'outer edge of final bar at x=1000');
 assert(Math.abs(got.insetLeft-90*scale)<1e-8,'first system indent retained; common title alignment');
 assert(Math.abs(got.titleSize-22*.352778/1.75*25*scale)<1e-8);if(small)assert(got.titleSize>=small);small=got.titleSize;
}
assert.equal(JSON.stringify([first,next,short]),before,'layout is read only, including the short ending');
const fallback=ctx.verticalHeadingMetrics(first,[first,next,short],{querySelectorAll:()=>[]},.3,390,400);
assert(Math.abs(fallback.insetRight-24)<1e-8);
const css=fs.readFileSync('dist/fingering-guide/guide.css','utf8');
assert.match(css,/#engravedVertical \.engraved-vheading h2\{[^}]*font-family:"Arial Black",Arial,Helvetica,sans-serif;[^}]*font-weight:900/);
console.log('Title scale, outer final-bar edge, common native margins, fallback and read-only short ending.');
