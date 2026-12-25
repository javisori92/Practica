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
assert.match(h,/cursorTravelCeiling\(m,beat,x,crop,cursorScale,baseTop,clock/);
assert.match(h,/cursorTravelCeiling\(m,beat,x,b,scale,top,clock/);
assert.match(fs.readFileSync('dist/fingering-guide/guide.css','utf8'),/vertical-cursor::before\{left:50%;top:var\(--cursor-triangle-top,-11px\)/);
console.log('Cursor stays at normal position; native head, stem and beam clearance on raised notes, independent of lyrics, applied to all scales and systems.');

// An entire interval between equal-height high notes stays raised.
const crop={y:0},base=100,anchors=[{beat:0,x:100},{beat:1,x:200},{beat:2,x:300}],m={system:0,xAnchors:anchors,cursorHeads:[head(95,105,30),head(195,205,30),head(295,305,150)]};
for(let f=0;f<=1;f+=.05)assert.equal(c.cursorTravelCeiling(m,f,100+f*100,crop,1,base,true,[m]),30);
const middle=c.cursorTravelCeiling(m,1.5,250,crop,1,base,true,[m]);assert(middle>30&&middle<104);
assert.equal(c.cursorTravelCeiling(m,2,300,crop,1,base,true,[m]),104);
assert.equal(c.cursorTravelCeiling(m,.5,150,crop,1,base,false,[m]),Infinity);
const prev={system:0,xAnchors:[anchors[0]],cursorHeads:[head(95,105,30)]},next={system:0,xAnchors:anchors.slice(1),before:anchors[0],cursorHeads:m.cursorHeads.slice(1)};
assert.equal(c.cursorTravelCeiling(next,.5,150,crop,1,base,true,[prev,next]),30);
console.log('Smooth and stable height on consecutive raised notes, including barlines.');
