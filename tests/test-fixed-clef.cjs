const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const repo=path.resolve(__dirname,'..'),dist=fs.existsSync(path.join(repo,'dist/index.html'))?path.join(repo,'dist'):__dirname;
const src=fs.readFileSync(path.join(dist,'index.html'),'utf8'),css=fs.readFileSync(path.join(dist,'piano-focus.css'),'utf8');
const read=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
const probe={style:{},replaceChildren(){},remove(){}};
const ctx=vm.createContext({svgNode:()=>probe,document:{body:{append(){}}}});
vm.runInContext(read('function nativeGrandStaff(','function drawFixed('),ctx);
const nodes=[];
function el(attrs){return {getAttribute(k){return attrs[k]||null}}}
for(const y of [100,120,140,160,180,300,320,340,360,380])nodes.push(el({points:'50,'+y+' 900,'+y}));
function glyph(type,x,y){return el({class:type,transform:'matrix(1,0,0,1,'+x+','+y+')',d:'M0 0 L1 1'})}
const glyphs=[glyph('Clef',85,140),glyph('Clef',87,340),glyph('TimeSig',151,140),glyph('TimeSig',151,340),glyph('Clef',505,140),glyph('Clef',507,340)];
const signatures=ctx.signatureTimeline({pages:[{querySelectorAll:s=>s.includes('StaffLines')?nodes:s==='path.Bracket,path.Brace'||s==='polyline.BarLine'?[]:glyphs}],measures:[{index:0,x:50,sx:400},{index:1,x:450,sx:450}]},{staffCount:2,grandPiano:true,reliable:true,keysByMeasure:new Map()});
assert.equal(signatures.left,20);
assert.equal(signatures.options[0].cols.find(x=>x.type==='Clef').v[4],65);
assert.equal(signatures.options[0].cols.find(x=>x.type==='TimeSig').v[4],131);
assert.deepEqual(Array.from(signatures.options[1].cols.filter(x=>x.type==='Clef'),x=>x.v[4]),[65,67]);
// A native brace shape can exceed the old fixed 30-unit left reserve.
 const nativePath={class:'Bracket',d:'M -1 -100 C 1 -50 2 -25 4 0',transform:'matrix(2.8,0,0,2.8,15,380)'};
 const attrs=o=>Object.entries(o).map(([name,value])=>({name,value}));
 const brace={...el(nativePath),attributes:attrs(nativePath),cloneNode(){return {getBBox(){return {x:-1,y:-100,width:5,height:100}}}}};
 const nativeBar={class:'BarLine',points:'50,100 50,380','stroke-width':'2.73'};
 const bar={...el(nativeBar),attributes:attrs(nativeBar)};
 const native=ctx.signatureTimeline({pages:[{querySelectorAll:s=>s.includes('StaffLines')?nodes:s==='path.Bracket,path.Brace'?[brace]:s==='polyline.BarLine'?[bar]:glyphs}],measures:[{index:0,x:50,sx:400},{index:1,x:450,sx:450}]},{staffCount:2,grandPiano:true,reliable:true,keysByMeasure:new Map()});
 assert(Math.abs(native.left-10.2)<1e-8);
 assert(Math.abs(native.grandStaff.staffX-39.8)<1e-8);
 assert.equal(native.grandStaff.brace.attrs.d,nativePath.d);
 assert.equal(native.grandStaff.bar.points,nativeBar.points);
 assert.equal(JSON.parse(JSON.stringify(native)).grandStaff.brace.attrs.d,nativePath.d);
 const nativeStart=(points,width='2.73')=>{const a={class:'BarLine',points,'stroke-width':width};return {...el(a),attributes:attrs(a)}};
 const startUpper=nativeStart('51,99 51,301'),startLower=nativeStart('51,299 51,381');
 const partial=(lower)=>ctx.signatureTimeline({pages:[{querySelectorAll:s=>s.includes('StaffLines')?nodes:s==='path.Bracket,path.Brace'?[brace]:s==='polyline.BarLine'?[startUpper,lower]:glyphs}],measures:[{index:0,x:50,sx:400},{index:1,x:450,sx:450}]},{staffCount:2,grandPiano:true,reliable:true,keysByMeasure:new Map()});
 assert.equal(partial(startLower).grandStaff.bar.points,'51,99 51,381');
 assert.equal(partial(nativeStart('51,310 51,381')).grandStaff.bar,null,'do not construct a non-native gap bridge');
 assert.equal(partial(nativeStart('51,299 51,381','9')).grandStaff.bar,null,'do not merge different styles');

 assert(!src.includes("C 4,'+top+' 18,"));
 assert(src.includes('edge=(header?.width||0)*scale+margin'));
assert(src.includes("svg.style.left=margin+'px'"));
assert(css.includes('#engravedFixed.flow-signature:not([hidden])::before'));
assert(css.includes('width:var(--fixed-width,0px);height:var(--fixed-height,0px);background:#fff'));
assert(css.includes('#engravedFixed.flow-signature svg.staff-bridge'));
console.log('Clef initial exact coordinates, recurring fixed clef, paper margin, opaque full-height guard and staff-only fade verified.');
