'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const js=fs.readFileSync('dist/fingering-guide/guide.js','utf8'),bundle=fs.readFileSync('dist/fingering-guide/bundle.js','utf8'),css=fs.readFileSync('dist/fingering-guide/guide.css','utf8');
const read=s=>s.slice(s.indexOf('function centerGuideZoom('),s.indexOf('function guideZoomControls('));
assert.equal(read(js),read(bundle));
const c={};vm.createContext(c);vm.runInContext(read(js),c);
for(const [w,h,sw,sh] of [[320,250,320,500],[320,250,900,250],[480,300,900,600],[320,250,320,250]]){
 const d={clientWidth:w,clientHeight:h,scrollWidth:sw,scrollHeight:sh,scrollLeft:0,scrollTop:0};
 c.centerGuideZoom(d);assert.equal(d.scrollLeft,(sw-w)/2);assert.equal(d.scrollTop,(sh-h)/2);
}
assert.match(css,/guide-zoomed svg\{margin:auto/);
assert.match(css,/guide-zoomed\{scrollbar-width:none/);
console.log('Centering: vertical, horizontal, both axes overflow; unchanged center at fit. Source and bundled implementation match.');
