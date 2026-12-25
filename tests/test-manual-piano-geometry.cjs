'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const h=fs.readFileSync('dist/index.html','utf8'),read=(a,b)=>h.slice(h.indexOf(a),h.indexOf(b,h.indexOf(a)));
const ctx={black:m=>[1,3,6,8,10].includes(m%12),cap:(v,l,h)=>Math.max(l,Math.min(v,h))};
vm.createContext(ctx);
vm.runInContext(read('function fitPianoRange(','function handForNote(')+read('function pianoHeightBudget(','function pianoAvailableWidth(')+read('function pianoHeightPercent(','const pianoHeightMedia='),ctx);
for(const [w,h] of [[390,844],[844,390],[768,1024],[1024,768],[1366,768]]){
 const chord=ctx.pianoChordWidthUnits([{notes:[{midi:48},{midi:72}]}]);
 assert.equal(chord,15);
 const height=ctx.manualPianoHeightBudget(h-70,50,w,chord);
 assert(height<=(h-70)*.5);
 const g=ctx.proportionalPianoGeometry(w,52,height,true);
 assert(Math.abs(g.height/g.whiteWidth-6.2)<1e-8);
 assert(g.whiteWidth*chord<=w-4+1e-8,'complete chord remains playable');
 assert(g.maxScroll===Math.max(0,g.contentWidth-w));
 const auto=ctx.proportionalPianoGeometry(w,20,h*.40,false);
 assert(auto.contentWidth<=w+.001);
 assert(Math.abs(auto.height/auto.whiteWidth-6.2)<1e-8);
 const r=ctx.touchCalibratedRange(48,72,2,w,g.whiteWidth,Math.ceil);assert(r[0]<=48&&r[1]>=72);
}
const keys=[{m:48,x:0,w:.05},{m:60,x:.4,w:.05},{m:72,x:.75,w:.05},{m:84,x:.95,w:.05}];
assert.equal(ctx.pianoScrollToPitches(keys,1000,300,350,[60]),350);
const end=ctx.pianoScrollToPitches(keys,1000,300,350,[72,84]);assert(end>=700&&end<=700);
assert.equal(ctx.pianoScrollToPitches(keys,1000,300,end,[48]),0);
assert.equal(ctx.pianoManualHeightFromDrag(36,-1000,400),50);
assert.equal(ctx.pianoManualHeightFromDrag(36,1000,400),22);
assert.match(h,/showKeys&&!calibrated&&\(manual\|\|pianoHeightMedia.matches\)/);
assert.match(fs.readFileSync('dist/studio-ux.css','utf8'),/data-piano-calibrated="true"\].*\.play-deck/);
assert.match(h,/d.axis=Math.abs\(dx\)>Math.abs\(dy\)\?'x':'y'/);
assert.match(h,/if\(d.axis==='x'\)\{setManualPianoOffset\(d.offset-dx\);return\}/);
assert.match(h,/left\+=\(\$\('keyboard'\).clientLeft\|\|0\)\+pianoViewport.center-pianoViewport.offset;width=pianoViewport.contentWidth;/);
assert.match(h,/x=g\?\(e.clientX-r.left-\(k.clientLeft\|\|0\)-g.center\+g.offset\)\/g.contentWidth/);
const backup=require('../dist/practica-backup.js'),profile={id:'a',name:'Ana',instrument:'piano',createdAt:'2026-03-01T10:00:00Z'},instruments=['piano','flauta'];
function save(prefs){return backup.make(profile,{scores:[],attempts:[],expression:[],prefs},instruments)}
assert.deepEqual(save({piano:{pianoManualHeightPercent:50,pianoManualPan:827}}).data.prefs.piano,{pianoManualHeightPercent:50,pianoManualPan:827});
assert.throws(()=>save({piano:{pianoManualHeightPercent:51}}));assert.throws(()=>save({piano:{pianoManualPan:1001}}));assert.throws(()=>save({flauta:{pianoManualHeightPercent:40}}));
console.log('Manual keyboard: physical proportions, half-screen limit, chord span, target pan, matching canvas/hit geometry, separate preferences and backup.');
