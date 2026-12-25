const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const h=fs.readFileSync('dist/index.html','utf8'),css=fs.readFileSync('dist/fingering-guide/guide.css','utf8');
const ctx={};vm.runInNewContext(h.slice(h.indexOf('function portraitStaffFloor('),h.indexOf('function adjustLayout(')),ctx);
const lines=Array.from({length:5},(_,i)=>({y:i*24.8}));
for(const w of [320,375,390,414,430]){
 const fit=(w-20)/1700;
 const next=ctx.verticalReadingLayout({w:1700},lines,w,true,false,1700);
 assert.equal(next.scale,fit);assert(next.sectionWidth<=w+1e-8);
 assert(Math.abs(next.sectionWidth-next.inkWidth-20)<1e-8);
 const piano=ctx.verticalReadingLayout({w:1700},lines,w,true,true,1700);assert.equal(piano.scale,fit);
 const short=ctx.verticalReadingLayout({w:600},lines,w,true,false,1700);assert.equal(short.scale,fit);assert(short.sectionWidth<w);
 // The continuous view still preserves its independent minimum legibility.
 assert(ctx.portraitStaffFloor(lines,false)*24.8>=8.99);
 assert(ctx.portraitStaffFloor(lines,true)*24.8>=9.99);
}
const desktop=ctx.verticalReadingLayout({w:1700},lines,970,false,false);assert.equal(desktop.scale,950/1700);
assert.match(css,/\.focus-mode \.engraved-score:not\(\[hidden\]\).*flex:1 1 0/);
console.log('Mobile staff readability: continuous floor preserved; 320–430px page systems fit width and short final system retains shared size.');
