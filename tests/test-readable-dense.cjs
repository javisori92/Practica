'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('dist/index.html','utf8'),read=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const c={};vm.createContext(c);vm.runInContext(read('function portraitStaffFloor(','function verticalReadingLayout(')+read('function readableStaffScale(','function makeBlocks(')+read('function continuousPageBudget(','function nativeLayout(')+read('function nativeReflowWidth(','function responsiveScoreWidth('),c);
const lines=[0,24.8,49.6,74.4,99.2].map(y=>({y})),crop={h:280};
const sizes=[390,844,1024,1366];
const bars=[240,300,800,230,260,210,1000,300].map((w,i,a)=>({x:a.slice(0,i).reduce((s,w)=>s+w,0),sx:w}));
function groups(width,zoom,height){const out=[];for(let i=0;i<bars.length;){const scale=c.readableStaffScale(lines,crop,width,height,zoom,false),end=c.fittingMeasureEnd(bars,i,bars[i].x,width-50,scale,j=>bars[j].x+bars[j].sx);out.push(end-i);i=end;}return out;}
for(const w of sizes){const normal=groups(w,0,500),large=groups(w,100,500);assert(normal.every(v=>v>=1&&v<=4));assert(large.every(v=>v>=1&&v<=4));assert.equal(normal.reduce((a,b)=>a+b),bars.length);assert.equal(large.reduce((a,b)=>a+b),bars.length);assert(large.length>=normal.length);assert(c.nativeReflowWidth(w,80)<w);console.log({w,normal,large});}
assert.equal(c.fittingMeasureEnd(bars,6,bars[6].x,200,.5,j=>bars[j].x+bars[j].sx),7,'oversized first bar remains whole');
assert(c.continuousPageBudget([150,200,600,100],4)<c.continuousPageBudget([150,200,1000,100],4));
assert(c.continuousPageBudget([150,200,600,100],4)<c.continuousPageBudget([150,200,600,100],4,false,true));
// Auto layout reflows at the chosen zoom; a fixed or written system map
// must instead keep its grouping and apply zoom in the viewport.
assert.match(html,/fresh\.layoutZoom=respect\|\|fresh\.requestedSystemCount\|\|fresh\.sourceBreaks\?0:layoutZoom/);
assert.match(html,/nativeReflowWidth\(layoutWidth,layoutZoom\)/);
assert.match(html,/!state\.requestedSystemCount&&!state\.sourceBreaks&&state\.layoutZoom!==scoreZoomValue/);
assert(html.includes('sy.zoomBounds={minimum:base/baseZoom,maximum:base/baseZoom*1.8}'));
assert(html.includes("if(motion==='systems'&&!respect&&!fits(fresh))"));
console.log('Adaptive groups, single oversized bar, local width budget and native zoom reflow.');
