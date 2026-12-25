'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const h=fs.readFileSync('dist/index.html','utf8'),read=(a,b)=>h.slice(h.indexOf(a),h.indexOf(b,h.indexOf(a))),c={};
vm.runInNewContext(read('function cursorHeadCeiling(','function show(beat'),c);
const head=(left,right,top)=>({left,right,top});
for(const scale of [.3,.7,1.4]){
 const crop={y:10},base=100*scale;
 const low={cursorHeads:[head(90,110,150)]};
 assert.equal(c.cursorHeadCeiling(low,100,crop,scale,base),Infinity);
 const normal=c.cursorAnnotationGeometry({},100*scale,base,c.cursorHeadCeiling(low,100,crop,scale,base));
 assert.equal(normal.lineTop,base);assert.equal(normal.triangleTop,-11);
 const high={cursorHeads:[head(90,110,65),head(500,510,10)],ink:[{kind:'Stem',x0:96,x1:100,y0:40,y1:69},{kind:'Lyrics',x0:90,x1:110,y0:12,y1:67}]};
 const ceiling=c.cursorHeadCeiling(high,100,crop,scale,base);
 assert.equal(ceiling,30*scale);
 const raised=c.cursorAnnotationGeometry({},100*scale,base,ceiling);
 assert.equal(raised.lineTop,base);assert(raised.lineTop+raised.triangleTop+11<=ceiling-4+1e-8);
 assert.equal(c.cursorHeadCeiling(high,300,crop,scale,base),Infinity);
}
assert.match(h,/top:Number.isFinite\(top\)\?top:v\[5\]/);
assert.match(h,/cursorHeadCeiling\(m,x,crop,cursorScale,baseTop\)/);
assert.match(h,/cursorHeadCeiling\(m,x,b,scale,top\)/);
assert.match(fs.readFileSync('dist/fingering-guide/guide.css','utf8'),/vertical-cursor::before\{left:50%;top:var\(--cursor-triangle-top,-11px\)/);
console.log('Cursor stays at normal position; native head, stem and beam clearance on raised notes, independent of lyrics, applied to all scales and systems.');
