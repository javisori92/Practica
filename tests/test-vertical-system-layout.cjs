'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const h=fs.readFileSync('dist/index.html','utf8'),read=(a,b)=>h.slice(h.indexOf(a),h.indexOf(b,h.indexOf(a)));
class El {
 constructor(localName){this.localName=localName;this.children=[];this.attributes={};this.dataset={};}
 setAttribute(k,v){this.attributes[k]=String(v)}
 append(...xs){for(const x of xs){if(x.parent){x.parent.children=x.parent.children.filter(c=>c!==x)}x.parent=this;this.children.push(x)}}
}
const ctx={svgNode:k=>new El(k),engravingNamespace:0,scoreStaffSpan:(_,crop)=>crop.cap,scoreZoomBounds:(base,height,span)=>({minimum:base,maximum:span})};
vm.createContext(ctx);
vm.runInContext(read('function verticalReadingLayout(', 'function portraitStaffCenter(')+'\n'+read('function clipVerticalSystemInk(','function buildVertical('),ctx);
for(const width of [320,390,844,768,1024,1366,1920]){
 const reference=1700,long=ctx.verticalReadingLayout({w:reference},[],width,true,true,reference),short=ctx.verticalReadingLayout({w:250},[],width,true,true,reference);
 assert.equal(long.scale,short.scale);
 assert(Math.abs(long.sectionWidth-width)<1e-7);
 assert(short.sectionWidth<width);
 assert(Math.abs(short.sectionWidth-(250*(width-20)/reference+20))<1e-7);
}
const systems=values=>values.map(w=>({crop:{w}}));
assert.equal(ctx.verticalReferenceWidth(systems([1500,1500,1450,300,3700])),1500);
assert.equal(ctx.verticalReferenceWidth(systems([1500,300])),1500);
assert.equal(ctx.verticalReferenceWidth(systems([300])),300);
assert.equal(ctx.verticalReadingLayout({w:3700},[],390,true,true,1500).sectionWidth,390);
const shared=ctx.sharedVerticalZoomBounds([{crop:{cap:.5}},{crop:{cap:.3}}],[.2,.2],{});
assert.equal(shared.minimum,1);assert(Math.abs(shared.maximum-1.5)<1e-8);
assert.deepEqual(JSON.parse(JSON.stringify(ctx.sharedVerticalZoomBounds([{crop:{cap:.1}}],[.2],{}))),{minimum:1,maximum:1});
const root=new El('svg'),sourceDefs=new El('defs'),path=new El('path'),staff=new El('polyline'),label=new El('text');
root.append(sourceDefs,path,staff);ctx.clipVerticalSystemInk(root,{x:10,y:20,w:100,h:200});root.append(label);
const [retained,defs,ink,aids]=root.children;
assert.equal(retained,sourceDefs);assert.equal(aids,label,'new annotation lanes remain outside original crop clip');
assert.equal(ink.dataset.systemInk,'true');assert.deepEqual(ink.children,[path,staff]);
const clip=defs.children[0],rect=clip.children[0];
assert.equal(clip.attributes.clipPathUnits,'userSpaceOnUse');assert.equal(ink.attributes['clip-path'],'url(#'+clip.attributes.id+')');
assert.deepEqual(rect.attributes,{x:'10',y:'20',width:'100',height:'200'});
const next=new El('svg');ctx.clipVerticalSystemInk(next,{x:0,y:0,w:1,h:2});assert.notEqual(next.children[0].children[0].attributes.id,clip.attributes.id);
assert.match(h,/clipVerticalSystemInk\(node,b\);[\s\S]*?node.append\(t\)/);
assert.match(h,/const bounds=sharedVerticalZoomBounds\(blocks,blocks\.map\(\(\)=>base\),outer\)/);assert.match(h,/\(1\+\.8\*scoreZoomValue\/100\)\/\(1\+\.8\*\(f.layoutZoom\|\|0\)\/100\)/);
assert.match(h,/const sectionWidth=b\.w\*scale\+20/);assert.match(h,/outer.style.overflowX='auto'/);
console.log('Vertical layout: common scale, fit width by default, short last system stays small, shared manual zoom bounds, original ink clipped separately from added lanes.');
