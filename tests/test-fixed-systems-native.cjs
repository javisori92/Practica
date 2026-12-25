'use strict';
// Synthetic exercises only. Test the actual responsive source transformation
// and the bundled MuseScore engraver, without downloading score material.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),Module=require('node:module'),assert=require('node:assert/strict');
const h=fs.readFileSync('dist/index.html','utf8');
const read=(a,b)=>h.slice(h.indexOf(a),h.indexOf(b,h.indexOf(a)));
class El {
 constructor(localName,text=''){this.localName=localName;this.text=text;this.children=[];this.attrs={};this.namespaceURI=null}
 get firstChild(){return this.children[0]||null}
 get textContent(){return this.text+this.children.map(c=>c.textContent).join('')}
 set textContent(v){this.text=String(v);this.children=[]}
 append(...list){for(const x of list){x.parent=this;this.children.push(x)}}
 insertBefore(x,b){x.parent=this;const i=this.children.indexOf(b);if(i<0)this.children.push(x);else this.children.splice(i,0,x)}
 replaceChildren(...list){this.children=[];this.text='';this.append(...list)}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this)}
 setAttribute(k,v){this.attrs[k]=String(v)}
 getAttribute(k){return this.attrs[k]??null}
 removeAttribute(k){delete this.attrs[k]}
 querySelectorAll(sel){
  const paths=sel.split(',').map(p=>p.trim().split(/\s*>\s*/));
  const all=[];const visit=x=>{for(const child of x.children){all.push(child);visit(child)}};visit(this);
  return all.filter(x=>paths.some(p=>{let n=x;for(let i=p.length-1;i>=0;i--){if(!n||n.localName!==p[i])return false;n=n.parent}return true}));
 }
 querySelector(sel){return this.querySelectorAll(sel)[0]||null}
}
const el=(tag,val='',...kids)=>{const e=new El(tag,val);e.append(...kids);return e};
const attrs=(e,a)=>{Object.entries(a).forEach(([k,v])=>e.setAttribute(k,v));return e};
const serialize=e=>'<'+e.localName+Object.entries(e.attrs).map(([k,v])=>' '+k+'="'+v+'"').join('')+'>'+e.text+e.children.map(serialize).join('')+'</'+e.localName+'>';
function synthetic(piano=false,originalScale=false){
 const root=attrs(el('score-partwise'),{version:'4.0'}),d=el('defaults');
 if(originalScale)d.append(el('scaling','',el('millimeters','2'),el('tenths','40')));
 d.append(el('page-layout','',el('page-width','20000'),el('page-height','2100')),el('system-layout','',el('system-margins','',el('left-margin','0'),el('right-margin','-10000'))));
 root.append(d,el('part-list','',attrs(el('score-part','',el('part-name',piano?'Piano':'Flute')),{id:'P1'})));
 const part=attrs(el('part'),{id:'P1'});root.append(part);
 const note=(staff,octave)=>el('note','',el('pitch','',el('step','D'),el('octave',octave)),el('duration','1'),el('voice',staff),el('type','quarter'),el('staff',staff));
 for(let i=0;i<24;i++){
  const m=attrs(el('measure'),{number:i+1,width:'1000'});part.append(m);
  if(i===0){m.append(el('print','',el('system-layout','',el('system-margins','',el('left-margin','0'),el('right-margin','-10000')))));
   const a=el('attributes','',el('divisions','1'),el('key','',el('fifths','0')),el('time','',el('beats','4'),el('beat-type','4')));
   if(piano){a.append(el('staves','2'),attrs(el('clef','',el('sign','G'),el('line','2')),{number:'1'}),attrs(el('clef','',el('sign','F'),el('line','4')),{number:'2'}))}m.append(a)}
  for(let j=0;j<4;j++)m.append(note('1','4'));
  if(piano){m.append(el('backup','',el('duration','4')));for(let j=0;j<4;j++)m.append(note('2','3'))}
 }
 return root;
}
if(!process.argv[2]){
 const cp=require('node:child_process');for(const fixture of [[390,'mono',4],[844,'mono',2],[1366,'mono',6],[390,'piano',3],[1024,'piano',4],[390,'scaled',4],[390,'explicit',8],[1024,'explicit',8]]){
  const json=JSON.parse(cp.execFileSync(process.execPath,[__filename,...fixture.map(String)],{encoding:'utf8'}).trim().split('\n').at(-1));
  assert.equal(json.measures,24);
  assert.deepEqual(json.groups,fixture[1]==='explicit'?[3,4,5,4,8]:Array.from({length:Math.ceil(24/fixture[2])},(_,i)=>Math.min(fixture[2],24-i*fixture[2])));
  console.log(json);
 }
 console.log('Native fixed distribution and explicit breaks pass.');process.exit(0);
}
const width=+process.argv[2],piano=process.argv[3]==='piano',originalScale=process.argv[3]==='scaled';
const count=+process.argv[4],explicit=process.argv[3]==='explicit';const root=synthetic(piano,originalScale);if(explicit){const ms=root.querySelectorAll('measure');for(const i of [3,7,12,16])ms[i].insertBefore(attrs(el('print'),{'new-system':'yes'}),ms[i].firstChild)}const doc={documentElement:root,createElementNS:(_,tag)=>el(tag)};
const c={DOMParser:class{parseFromString(){return doc}},XMLSerializer:class{serializeToString(){return serialize(root)}},TextDecoder,enc:new TextEncoder()};
vm.createContext(c);vm.runInContext(read('function soundingScoreParts(','function hideSilentPianoParts(')+read('function continuousPageBudget(','function signatureTimeline('),c);
const layout=c.nativeLayout(new TextEncoder().encode('fixture'),width,false,false,count),xml=new TextDecoder().decode(layout.bytes);
assert.match(xml,/<scaling><millimeters>7<\/millimeters><tenths>40<\/tenths><\/scaling>/);
assert.doesNotMatch(xml,/<system-layout>|width="1000"/);
assert.equal((xml.match(/<pitch>/g)||[]).length,piano?192:96);
assert.equal((xml.match(/<measure /g)||[]).length,24);
const source=path.resolve(__dirname,'../dist/engraving/v1.2.1/webmscore.js'),code=fs.readFileSync(source,'utf8');
const start=code.indexOf('    var Module$1 ='),end=code.indexOf('    /** @type {WebMscore} */\n    let score;');
global.location=new URL('file://'+source);global.fetch=undefined;const mod=new Module(source);mod.filename=source;mod.paths=Module._nodeModulePaths(path.dirname(source));mod._compile(code.slice(start,end)+'\nmodule.exports=WebMscore;',source);
(async()=>{let e=mod.exports;await e.ready;const s=await e.load('xml',layout.bytes,[],true);try{const p=await s.measurePositions(),ys=new Map();
 for(const x of p.elements){const k=x.page+':'+x.y;ys.set(k,(ys.get(k)||0)+1)}
 const svg=await s.saveSvg(0);assert.ok(svg.length>1000);
 assert.equal(p.elements.length,24);
 console.log(JSON.stringify({width,piano,originalScale,measures:p.elements.length,systems:ys.size,maxMeasures:Math.max(...ys.values()),nativeWidth:p.pageSize.width,groups:[...ys.values()],explicit:layout.sourceBreaks,requested:layout.requestedSystemCount}));}finally{s.destroy()}})().catch(e=>{console.error(e);process.exitCode=1});
