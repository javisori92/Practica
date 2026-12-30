'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
// Small test-only XML DOM for the app's existing MusicXML fixture; the browser uses its native DOM.
class El {constructor(doc,tag,attributes={}){this.ownerDocument=doc;this.localName=tag;this.namespaceURI=null;this.attributes=attributes;this.children=[];this.parentNode=null;this.text='';}get textContent(){return this.text+this.children.map(n=>n.textContent).join('')}set textContent(v){this.text=String(v);this.children=[]}get nextElementSibling(){if(!this.parentNode)return null;return this.parentNode.children[this.parentNode.children.indexOf(this)+1]||null}getAttribute(k){return Object.hasOwn(this.attributes,k)?this.attributes[k]:null}setAttribute(k,v){this.attributes[k]=String(v)}hasAttribute(k){return Object.hasOwn(this.attributes,k)}removeAttribute(k){delete this.attributes[k]}appendChild(n){this.insertBefore(n,null);return n}insertBefore(n,b){if(n.parentNode)n.remove();const i=b==null?this.children.length:this.children.indexOf(b);if(i<0)throw Error('NotFound');this.children.splice(i,0,n);n.parentNode=this;return n}remove(){const p=this.parentNode;if(!p)return;p.children.splice(p.children.indexOf(this),1);this.parentNode=null}querySelector(tag){for(const c of this.children){if(c.localName===tag)return c;const q=c.querySelector(tag);if(q)return q;}return null;}}
class Doc{createElementNS(ns,k){return new El(this,k)}querySelector(k){return this.documentElement?.localName===k?this.documentElement:this.documentElement?.querySelector(k)||null;}}
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');const de=s=>s.replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&amp;/g,'&');
global.DOMParser=class{parseFromString(xml){const d=new Doc(),stack=[];for(const t of xml.match(/<[^>]*>|[^<]+/g)||[]){if(/^<\?|^<!/.test(t))continue;if(/^<\//.test(t)){stack.pop();continue}if(t[0]==='<'){const tag=t.match(/^<([\w:-]+)/)[1],a=Object.fromEntries([...t.matchAll(/([\w:-]+)="([^"]*)"/g)].map(m=>[m[1],de(m[2])]));const n=new El(d,tag,a);if(stack.length)stack.at(-1).appendChild(n);else d.documentElement=n;if(!/\/>$/.test(t))stack.push(n);}else if(stack.length)stack.at(-1).text+=de(t);}return d;}}
global.XMLSerializer=class{serializeToString(doc){const fmt=n=>'<'+n.localName+Object.entries(n.attributes).map(([k,v])=>' '+k+'="'+esc(v)+'"').join('')+'>'+esc(n.text)+n.children.map(fmt).join('')+'</'+n.localName+'>';return fmt(doc.documentElement||doc)}};
El.prototype.getElementsByTagNameNS=function(ns,tag){return this.children.flatMap(n=>[...(n.localName===tag?[n]:[]),...n.getElementsByTagNameNS(ns,tag)])};
Object.defineProperty(El.prototype,'firstElementChild',{get(){return this.children[0]}});
Doc.prototype.getElementsByTagNameNS=function(ns,tag){return this.documentElement?[...(this.documentElement.localName===tag?[this.documentElement]:[]),...this.documentElement.getElementsByTagNameNS(ns,tag)]:[]};
const api=require('../dist/piano-score-editor.js'),html=fs.readFileSync('dist/index.html','utf8');
const read=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x=>x[1]);
const timeSrc=scripts.find(x=>x.includes('function pulseFor(meter)')),importSrc=scripts.find(x=>x.includes('function parseMusicXML(bytes,titleHint)'));
const ctx={DOMParser,XMLSerializer,TextDecoder,TextEncoder,Uint8Array,Math,PulsoExpression:{dynamics:()=>null}};
vm.createContext(ctx);vm.runInContext(timeSrc+importSrc+read('function lessonClock(','function indication('),ctx);
// Independent synthetic notes/rests solely for tempo testing.
const xml='<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Flute</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><direction><direction-type><words>Keep this text</words></direction-type><sound dynamics="72"/></direction><note><pitch><step>D</step><octave>4</octave></pitch><duration>16</duration><voice>1</voice><type>whole</type></note></measure><measure number="2"><note><rest/><duration>16</duration><voice>1</voice><type>whole</type></note></measure></part></score-partwise>';
let score=api.normalizeEditingDivisions(api.parse(xml,{mono:true}),1680),m=score.measure(0),d=m.div;
const snapshot=api.serialize(score);
api.applyTempo(m,120,0,'quarter',0);score=api.parse(api.serialize(score),{mono:true});m=score.measure(0);
api.applyTempo(m,60,d*1.5,'quarter',1);
score=api.parse(api.serialize(score),{mono:true});
assert.deepEqual(score.measure(0).tempoMarks.map(x=>[x.at,x.bpm,x.unit,x.dots,x.rate]),[[0,120,'quarter',0,120],[d*1.5,90,'quarter',1,60]]);
assert.equal(score.measure(1).tempo,90,'chronologically last tempo is inherited');
assert.match(api.serialize(score),/<beat-unit>quarter<\/beat-unit><beat-unit-dot><\/beat-unit-dot><per-minute>60<\/per-minute>/);
assert.match(api.serialize(score),/<offset sound="yes">2520<\/offset><sound tempo="90">/);
assert.match(api.serialize(score),/Keep this text/);assert.match(api.serialize(score),/dynamics="72"/);
let edited=api.serialize(score);api.applyTempo(score.measure(0),80,d*1.5,'eighth',1);score=api.parse(api.serialize(score),{mono:true});
assert.equal(score.measure(0).tempoMarks.length,2,'edit existing marker, no duplicate');assert.equal(score.measure(1).tempo,60);
assert.equal(score.measure(0).notes[0].duration,d*4);assert.equal(score.measure(0).notes[0].midi,62);
assert.throws(()=>api.applyTempo(score.measure(0),120,d*4,'quarter',0));assert.throws(()=>api.applyTempo(score.measure(0),1,d,'quarter',0));
const undo=api.parse(edited,{mono:true}),redo=api.parse(api.serialize(score),{mono:true});assert.equal(undo.measure(1).tempo,90);assert.equal(redo.measure(1).tempo,60);assert.equal(api.parse(snapshot,{mono:true}).measure(0).tempoMarks.length,0);
(async()=>{
 const text='<direction><direction-type><words>Moderate</words></direction-type><sound tempo="114"/></direction>', met='<direction><direction-type><metronome><beat-unit>half</beat-unit><per-minute>80</per-minute></metronome></direction-type><sound tempo="160"/></direction>';
 for(const marks of [text+met,met+text]){
  const data=xml.replace('</attributes>','</attributes>'+marks).replace('<beats>4</beats><beat-type>4</beat-type>','<beats>2</beats><beat-type>2</beat-type>').replace('<measure number="2">','<measure number="2"><direction><sound tempo="90"/></direction>');
  const b=new TextEncoder().encode(data),p=await ctx.PulsoImport.read({name:'simultaneous.musicxml',size:b.length,arrayBuffer:async()=>b.buffer});
  assert.equal(p.tempoConflicts.length,1);assert.equal(p.tempoConflicts[0].candidates.length,2);assert.throws(()=>ctx.PulsoImport.applyTempoChoices(p,[]));assert.throws(()=>ctx.PulsoImport.applyTempoChoices(p,[{beat:0,value:999}]));
  for(const value of [114,160]){
   ctx.PulsoImport.applyTempoChoices(p,[{beat:0,value}]);assert.equal(p.bpm,value);assert.deepEqual(JSON.parse(JSON.stringify(p.tempi)),[{beat:0,value},{beat:4,value:90}]);
   const clock=ctx.PulsoTimeline.timeline(p);assert.equal(clock.leadBeats,2);assert.equal(clock.tempoMarkAt(0).unit,value===114?'quarter':'half');assert.equal(clock.tempoMarkAt(0).rate,value===114?114:80);
   const ed=api.normalizeEditingDivisions(api.parse(data,{mono:true,tempoChoices:p.tempoChoices}),1680),m=ed.measure(0),mark=api.preferredTempoMark(m.tempoMarks);assert.equal(mark.unit,value===114?'quarter':'half');assert.equal(mark.rate,value===114?114:80);assert.equal(m.tempo,value);assert.equal(m.tempoMarks.length,2);assert.throws(()=>api.applyTempo(m,80,0,'half',0),/varias indicaciones/);assert.match(api.serialize(ed),/Moderate/);
  }
 }
 const innerData=xml.replace('</attributes>','</attributes>'+met.replace('tempo="160"','tempo="114"')),ib=new TextEncoder().encode(innerData),inner=await ctx.PulsoImport.read({name:'inner.musicxml',size:ib.length,arrayBuffer:async()=>ib.buffer});
 assert.deepEqual(JSON.parse(JSON.stringify(inner.tempoConflicts[0].candidates.map(c=>[c.value,c.unit,c.rate]))),[[114,'quarter',114],[160,'half',80]]);
 for(const val of [114,160]){ctx.PulsoImport.applyTempoChoices(inner,[{beat:0,value:val}]);const im=api.parse(innerData,{mono:true,tempoChoices:inner.tempoChoices}).measure(0);assert.equal(im.tempo,val);assert.equal(api.preferredTempoMark(im.tempoMarks).rate,val===114?114:80);assert.equal(im.tempoMarks.length,2);}
 const highData=xml.replace('</attributes>','</attributes>'+met.replace('>80<','>120.25<').replace('tempo="160"','tempo="240.5"')),hb=new TextEncoder().encode(highData),high=await ctx.PulsoImport.read({name:'high.musicxml',size:hb.length,arrayBuffer:async()=>hb.buffer});assert.equal(high.bpm,240.5);assert.equal(ctx.PulsoTimeline.timeline(high).bpm,240.5);
 const bpmNode={value:240.5};Object.assign(ctx,{$:()=>bpmNode,cap:(x,a,b)=>Math.max(a,Math.min(x,b)),piece:high,part:0,segment:'all'});vm.runInContext(read('function originalImportedBpm(){','function chooseBase('),ctx);assert.equal(ctx.currentBpm(),240.5);assert.equal(ctx.adjustBpm(-5),235.5);assert.equal(ctx.lessonClock(ctx.currentBpm()).bpm,240.5);assert.equal(ctx.PulsoTimeline.timeline(high).secAt(4),4*60/240.5);
 const equalData=xml.replace('</attributes>','</attributes>'+met+text.replace('114','160')),e=new TextEncoder().encode(equalData),equal=await ctx.PulsoImport.read({name:'equal.musicxml',size:e.length,arrayBuffer:async()=>e.buffer});assert.equal(equal.tempoConflicts,undefined);assert.equal(equal.tempi.length,1);
 const bytes=new TextEncoder().encode(edited),piece=await ctx.PulsoImport.read({name:'tempo.musicxml',size:bytes.length,arrayBuffer:async()=>bytes.buffer});
 assert.deepEqual(JSON.parse(JSON.stringify(piece.tempi)),[{beat:0,value:120},{beat:1.5,value:90}]);
 const original=ctx.PulsoTimeline.timeline(piece);
 assert.equal(original.secAt(1.5),.75);assert(Math.abs(original.secAt(4)-(0.75+2.5/1.5))<1e-9);assert(Math.abs(original.beatAt(original.secAt(4))-4)<1e-9);
 Object.assign(ctx,{piece,part:0,segment:'all',writtenBounds:()=>[4,8]});
 const scaled=ctx.lessonClock(60);assert.equal(scaled.bpmAt(0),60);assert.equal(scaled.bpmAt(2),45);assert(Math.abs(scaled.secAt(4)-2*original.secAt(4))<1e-9);
 assert.equal(ctx.lessonClock(60,false).bpmAt(2),60,'adaptive notes mode intentionally remains constant');
 ctx.segment='1';const fragment=ctx.lessonClock(60);assert.equal(fragment.bpm,45);assert(Math.abs(fragment.secAt(1)-60/45)<1e-9);
 assert.match(html,/s\.clock\?s\.clock\.beatAt\(dt\)/);assert.match(html,/s\.musicEnd=clock\?clock\.secAt\(endBeat\)/);assert.match(html,/const clock=originalClock\(\),scale=clock.bpm\/currentBpm\(\)/);
 // Validate actual bundled MuseScore import and export, without audio.
 const path=require('node:path'),Module=require('node:module'),source=path.resolve('dist/engraving/v1.2.1/webmscore.js'),code=fs.readFileSync(source,'utf8');
 global.location=new URL('file://'+source);global.fetch=undefined;
 const mod=new Module(source);mod.filename=source;mod.paths=Module._nodeModulePaths(path.dirname(source));
 const start=code.indexOf('    var Module$1 ='),end=code.indexOf('    /** @type {WebMscore} */\n    let score;');
 assert(start>=0&&end>start);mod._compile(code.slice(start,end)+'\nmodule.exports=WebMscore;',source);
 const engine=mod.exports;await engine.ready;const native=await engine.load('xml',bytes,[],true);
 try{const svg=await native.saveSvg(0),msc=await native.saveMsc('mscx'),mscx=typeof msc==='string'?msc:Buffer.from(msc).toString('utf8');assert(svg.length>1000);assert.match(mscx,/<tempo>2<\/tempo>/);assert.match(mscx,/<tempo>1.5<\/tempo>/);assert.match(mscx,/metAugmentationDot.*= 60/);
 const exported=await native.saveXml();const xmlOut=typeof exported==='string'?exported:Buffer.from(exported).toString('utf8'),outBytes=new TextEncoder().encode(xmlOut);
 const reread=await ctx.PulsoImport.read({name:'roundtrip.musicxml',size:outBytes.length,arrayBuffer:async()=>outBytes.buffer});assert.deepEqual(JSON.parse(JSON.stringify(reread.tempi)),[{beat:0,value:120},{beat:2,value:90}],'document current WebMscore round-trip quantization of internal note offset; canonical MusicXML stays exact');}finally{native.destroy();}
 console.log('Tempo changes: exact offset, dotted unit, inheritance, update, independent text and dynamics, snapshot rollback, import, recital/player clock and scaled rhythm practice verified.');
})().catch(e=>{console.error(e);process.exitCode=1;});
