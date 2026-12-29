'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
// Small test-only XML DOM for the app's existing MusicXML fixture; the browser uses its native DOM.
class El {cloneNode(deep){const copy=new El(this.ownerDocument,this.localName,{...this.attributes});copy.text=this.text;if(deep)for(const child of this.children)copy.appendChild(child.cloneNode(true));return copy}constructor(doc,tag,attributes={}){this.ownerDocument=doc;this.localName=tag;this.namespaceURI=null;this.attributes=attributes;this.children=[];this.parentNode=null;this.text='';}get textContent(){return this.text+this.children.map(n=>n.textContent).join('')}set textContent(v){this.text=String(v);this.children=[]}get nextElementSibling(){if(!this.parentNode)return null;return this.parentNode.children[this.parentNode.children.indexOf(this)+1]||null}getAttribute(k){return Object.hasOwn(this.attributes,k)?this.attributes[k]:null}setAttribute(k,v){this.attributes[k]=String(v)}hasAttribute(k){return Object.hasOwn(this.attributes,k)}removeAttribute(k){delete this.attributes[k]}replaceChild(n,b){this.insertBefore(n,b);b.remove();return b}appendChild(n){this.insertBefore(n,null);return n}insertBefore(n,b){if(n.parentNode)n.remove();const i=b==null?this.children.length:this.children.indexOf(b);if(i<0)throw Error('NotFound');this.children.splice(i,0,n);n.parentNode=this;return n}remove(){const p=this.parentNode;if(!p)return;p.children.splice(p.children.indexOf(this),1);this.parentNode=null}querySelector(tag){for(const c of this.children){if(c.localName===tag)return c;const q=c.querySelector(tag);if(q)return q;}return null;}}
class Doc{importNode(node,deep){const el=node.cloneNode(deep);const own=n=>{n.ownerDocument=this;n.children.forEach(own)};own(el);return el}createElementNS(ns,k){return new El(this,k)}querySelector(k){return this.documentElement?.localName===k?this.documentElement:this.documentElement?.querySelector(k)||null;}}
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');const de=s=>s.replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&amp;/g,'&');
global.DOMParser=class{parseFromString(xml){const d=new Doc(),stack=[];for(const t of xml.match(/<[^>]*>|[^<]+/g)||[]){if(/^<\?|^<!/.test(t))continue;if(/^<\//.test(t)){stack.pop();continue}if(t[0]==='<'){const tag=t.match(/^<([\w:-]+)/)[1],a=Object.fromEntries([...t.matchAll(/([\w:-]+)="([^"]*)"/g)].map(m=>[m[1],de(m[2])]));const n=new El(d,tag,a);if(stack.length)stack.at(-1).appendChild(n);else d.documentElement=n;if(!/\/>$/.test(t))stack.push(n);}else if(stack.length)stack.at(-1).text+=de(t);}return d;}}
global.XMLSerializer=class{serializeToString(doc){const fmt=n=>'<'+n.localName+Object.entries(n.attributes).map(([k,v])=>' '+k+'="'+esc(v)+'"').join('')+'>'+esc(n.text)+n.children.map(fmt).join('')+'</'+n.localName+'>';return fmt(doc.documentElement||doc)}};
const api=require('../dist/piano-score-editor.js'),html=fs.readFileSync('dist/index.html','utf8');
const bank=JSON.parse(html.match(/window\.PulsoBank = (\{.*?\});?\s*<\/script>/s)[1]);
const generated=html.slice(html.indexOf("const durations=[[4,'whole'"),html.indexOf('function sourceFor'));
const ctx={enc:new TextEncoder(),xml:esc,sort:(a,b)=>a-b};vm.runInNewContext(generated+'\nthis.generated=generated;',ctx);
const fixture=new TextDecoder().decode(ctx.generated(bank.songs.find(s=>s.id==='chords'),0).bytes),read=()=>api.parse(fixture),reread=x=>api.parse(api.serialize(x));
assert(api.candidate(fixture));const initial=read();assert.equal(initial.measures.length,3);assert.equal(initial.measures.flatMap(m=>m.notes).filter(n=>!n.rest).length,14);
const notes=s=>s.measures.flatMap(m=>m.notes.filter(n=>!n.rest).map(n=>[n.measure,n.staff,n.voice,n.at,n.duration,n.midi]));const before=notes(initial);
for(const [right,left] of [['G2','G2'],['F4','F4'],['F4','G2']]){let x=read();api.applyClef(x.measure(0),1,right);api.applyClef(x.measure(0),2,left);x=reread(x);assert.deepEqual(x.measure(0).clefs,[right,left]);assert.deepEqual(x.measure(1).clefs,[right,left]);assert.deepEqual(notes(x),before);}
let score=read();api.applyClef(score.measure(1),2,'G2');score=reread(score);assert.deepEqual(score.measure(0).clefs,['G2','F4']);assert.deepEqual(score.measure(1).clefs,['G2','G2']);assert.deepEqual(notes(score),before);
api.applyKey(score.measure(1),-3,'major');score=reread(score);api.fixAccidentals(score,1,2);score=reread(score);assert.equal(score.measure(0).fifths,0);assert.equal(score.measure(1).fifths,-3);assert.equal(score.measure(2).fifths,-3);assert.equal(score.measure(1).mode,'major');assert.deepEqual(notes(score),before);
score=read();api.applyTempo(score.measure(0),100);score=reread(score);assert.equal(score.measure(0).tempo,100);assert.equal(score.measure(1).tempo,100);api.applyTempo(score.measure(1),72);score=reread(score);assert.equal(score.measure(0).tempo,100);assert.equal(score.measure(1).tempo,72);assert.equal(score.measure(2).tempo,72);api.applyTempo(score.measure(1),84);score=reread(score);assert.equal(score.measure(1).tempo,84);assert.deepEqual(notes(score),before);
score=read();api.applyMeter(score,1,2,2);score=reread(score);assert.equal(score.measure(1).numer,2);assert.equal(score.measure(1).denom,2);assert.equal(score.measure(2).denom,2);assert.deepEqual(notes(score),before);assert.throws(()=>api.applyMeter(score,1,1,4));api.applyMeter(score,1,5,4);score=reread(score);assert.equal(score.measure(1).expected,score.measure(1).div*5);assert.equal(score.measure(2).total,score.measure(2).expected);assert.deepEqual(notes(score),before);
assert.equal(api.spellMidi(61,-3).step,'D');assert.equal(api.spellMidi(61,-3).alter,-1);assert.equal(api.spellMidi(61,0).step,'C');assert.equal(api.spellMidi(61,0).alter,1);assert.equal(api.spellMidi(61,2).alter,1);assert.equal(api.keys().length,30);
for(let f=-7;f<=7;f++)for(let m=21;m<=108;m++)assert.equal(api.midiOf(api.spellMidi(m,f)),m);
score=read();let m=score.measure(0),n=m.notes.find(a=>!a.rest&&!a.lock&&a.group.members.length===1&&a.duration===m.div);assert(n);const from=n.at,dur=n.duration,staff=n.staff,voice=n.voice;
api.relocate(m,n,n.at,n.duration/2);score=reread(score);m=score.measure(0);assert.equal(m.cursor,initial.measure(0).cursor);assert.equal(m.notes.find(q=>q.staff===staff&&q.voice===voice&&q.at===from).duration,dur/2);
assert.deepEqual(notes(score).filter(q=>!(q[0]===0&&q[1]===staff&&q[2]===voice&&q[3]===from)),before.filter(q=>!(q[0]===0&&q[1]===staff&&q[2]===voice&&q[3]===from)));
n=m.notes.find(q=>q.staff===staff&&q.voice===voice&&q.at===from);api.relocate(m,n,from+dur/2);score=reread(score);assert(score.measure(0).notes.some(q=>q.staff===staff&&q.voice===voice&&q.at===from+dur/2));
score=read();m=score.measure(0);n=m.notes.find(a=>!a.rest&&!a.lock&&a.duration===m.div);const midi=n.midi;api.applyPitch(n,api.spellMidi(midi+1,m.fifths));score=reread(score);assert.equal(score.measure(0).notes[n.index].midi,midi+1);
// Reuse a pitch in the existing fixture as an additional independent voice in the edit test.
score=read();m=score.measure(0);n=m.notes.find(a=>!a.rest);api.addNote(m,{midi:n.midi,staff:n.staff,voice:'9',onset:n.at,duration:n.duration});score=reread(score);m=score.measure(0);assert(m.notes.some(a=>a.voice==='9'&&a.midi===n.midi&&a.at===n.at));assert.deepEqual(notes(score).filter(q=>q[2]!=='9'),before);api.deleteNote(m,m.notes.find(a=>a.voice==='9'));score=reread(score);assert.deepEqual(notes(score),before);
const p=(staff,at,step,octave,alter,ties=[])=>({rest:false,index:at,staff,at,pitch:{step,octave,alter},ties});
const cases=[p(1,0,'F',4,0),p(1,1,'F',4,0),p(2,1,'F',4,0),p(1,2,'F',5,0),p(1,3,'F',4,1),p(1,4,'F',4,1),p(1,5,'C',4,1,['stop']),p(1,6,'C',4,1)];
assert.deepEqual(api.accidentalPlan({fifths:1,notes:cases}).map(x=>x.acc),['natural',null,'natural','natural','sharp',null,null,'sharp']);
assert.throws(()=>api.parse(fixture.replace('<staves>2</staves>','<staves>3</staves>')));assert.throws(()=>api.parse(fixture.replace('<sign>G</sign>','<sign>C</sign>')));assert.throws(()=>api.parse(fixture.replace('<duration>480</duration>','<duration>999999</duration>')));
assert(html.includes('editedCopy:true')&&html.includes('if(editedCopy)'));assert(fs.readFileSync('dist/sw.js','utf8').includes("'piano-score-editor.js'"));
console.log('Piano editor: existing score fixture, independent clefs and key inheritance, accidental scopes, chord-safe timing, new independent voice, deletion and copy routing passed.');
// Continuous editor uses the actual complete score, with no reset at each bar.
const tl=api.makeTimeline(initial);assert.equal(tl.total,12);assert.deepEqual(tl.measures.map(x=>x.start),[0,4,8]);assert.deepEqual(api.timelinePosition(tl,4),{measure:1,tick:0});assert.equal(api.timelinePosition(tl,12),null);assert.deepEqual(api.timelinePosition(tl,4.52),{measure:1,tick:initial.measure(1).div/2});assert.equal(api.timelineGuides(tl.measures[0]).filter(x=>x.kind==='beat').length,3);assert.equal(api.timelineGuides(tl.measures[0]).filter(x=>x.kind==='sub').length,4);
// Reuse existing fixture event, transferring the XML node to an appended empty bar.
score=read();m=score.measure(0);n=m.notes.find(a=>!a.rest&&!a.lock&&a.group.members.length===1);const originalNote=[n.staff,n.voice,n.duration,n.midi],sourceIndex=n.index,srcAt=n.at;const newIndex=api.appendMeasure(score);score=reread(score);assert.equal(score.measures.length,4);assert.equal(score.measure(newIndex).notes.length,0);const movedIndex=api.moveAcross(score,score.measure(0).notes[sourceIndex],newIndex,0);score=reread(score);const moved=score.measure(newIndex).notes[movedIndex];assert.deepEqual([moved.staff,moved.voice,moved.duration,moved.midi],originalNote);assert.equal(moved.at,0);assert.deepEqual(notes(score).filter(q=>q[0]!==newIndex),before.filter(q=>!(q[0]===0&&q[1]===n.staff&&q[2]===n.voice&&q[3]===srcAt&&q[5]===n.midi)));assert.throws(()=>api.moveAcross(score,moved,0,initial.measure(0).notes.find(a=>a.staff===moved.staff&&a.voice===moved.voice&&a.at!==srcAt).at,{merge:false}));
// The blank draft contains no pitches. A simulated manual entry reuses one
// note of the existing fixture, ensuring the editor never inserts music on open.
const empty='<score-partwise><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>480</divisions><key><fifths>0</fifths><mode>major</mode></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes><forward><duration>1920</duration></forward></measure></part></score-partwise>';
score=api.parse(empty);assert(api.candidate(empty));assert.equal(score.measure(0).notes.length,0);const ref=initial.measure(0).notes.find(a=>!a.rest);const index=api.addNote(score.measure(0),{midi:ref.midi,staff:1,voice:'1',onset:0,duration:480});score=reread(score);assert.equal(score.measure(0).notes[index].midi,ref.midi);assert.equal(score.measure(0).total,1920);assert.equal(api.appendMeasure(score),1);score=reread(score);assert.equal(score.measure(1).notes.length,0);
score=api.parse(empty.replace('<forward><duration>1920</duration></forward>','<note><rest measure="yes"/><duration>1920</duration><voice>1</voice><type>whole</type><staff>1</staff></note>'));api.addNote(score.measure(0),{midi:ref.midi,staff:1,voice:'1',onset:480,duration:480});score=reread(score);assert.equal(score.measure(0).notes.filter(e=>!e.rest).length,1);assert.equal(score.measure(0).notes.find(e=>!e.rest).at,480);assert.equal(score.measure(0).total,1920);
console.log('Continuous roll: complete shared timeline, beat subdivisions, safe transfer, blank draft and explicit note entry passed.');
assert.equal(api.gridQuantum(480,44,4),240);assert.equal(api.gridQuantum(480,88,4),120);assert.equal(api.gridQuantum(480,176,4),60);assert.equal(api.gridQuantum(480,352,4),30);
const guides=api.timelineGuides(tl.measures[0],176);assert(guides.some(x=>x.kind==='sub'&&x.beat===.125));assert.equal(guides.filter(x=>x.kind==='beat').length,3);
assert.deepEqual(api.timelinePosition(tl,3.98,176),{measure:1,tick:0});
assert.deepEqual(api.timelinePosition(tl,4.14,176),{measure:1,tick:initial.measure(1).div/8});
score=read();m=score.measure(0);n=m.notes.find(a=>!a.rest&&!a.lock&&a.group.members.length===1&&a.duration===m.div);
let plan=api.rollEditPlan(api.makeTimeline(score),m,n,-.49,'right',88);assert.equal(plan.duration,m.div/2);plan=api.rollEditPlan(api.makeTimeline(score),m,n,-.74,'right',88);assert.equal(plan.duration,m.div/4);
const exactPitch=n.midi,exactTime=n.at,exactDur=n.duration,targetHand=n.staff===1?2:1,allBefore=notes(score).map(a=>[a[0],a[3],a[4],a[5]].join(':')).sort();
let movedHand=api.handTransfer(score,n,targetHand);score=reread(score);let switched=score.measure(0).notes[movedHand];assert.equal(switched.staff,targetHand);assert.equal(switched.midi,exactPitch);assert.equal(switched.at,exactTime);assert.equal(switched.duration,exactDur);assert.deepEqual(notes(score).map(a=>[a[0],a[3],a[4],a[5]].join(':')).sort(),allBefore);
movedHand=api.handTransfer(score,switched,targetHand===1?2:1);score=reread(score);assert.equal(score.measure(0).notes[movedHand].staff,n.staff);assert.deepEqual(notes(score).map(a=>[a[0],a[3],a[4],a[5]].join(':')).sort(),allBefore);
// Each chord tone can change hand without moving the other pitches or attacks.
score=api.parse(empty);m=score.measure(0);const fixturePitches=[...new Set(initial.measure(0).notes.filter(a=>!a.rest).map(a=>a.midi))];api.addNote(m,{midi:fixturePitches[0],staff:1,voice:'1',onset:0,duration:480});score=reread(score);api.addNote(score.measure(0),{midi:fixturePitches[1],staff:1,voice:'1',onset:0,duration:480});score=reread(score);m=score.measure(0);n=m.notes.find(a=>!a.rest&&!a.lock&&a.group.members.length>1&&a.group.members.every(a=>!a.lock));assert(n);
const expectedChord=notes(score).map(a=>[a[0],a[3],a[4],a[5]].join(':')).sort(),dest=n.staff===1?2:1;const changedIndex=api.handTransfer(score,n,dest);score=reread(score);assert.equal(score.measure(0).notes[changedIndex].staff,dest);assert.deepEqual(notes(score).map(a=>[a[0],a[3],a[4],a[5]].join(':')).sort(),expectedChord);
console.log('Precise zoom grid, snapped measure boundary, figure resize, selected hand transfer and chord preservation verified.');
const lowResolution=api.parse(empty.replace('<divisions>480</divisions>','<divisions>1</divisions>').replace('<duration>1920</duration>','<duration>4</duration>'));
const precise=api.normalizeEditingDivisions(lowResolution);assert.equal(precise.measure(0).div,16);assert.equal(precise.measure(0).expected,64);assert.equal(api.makeTimeline(precise).total,4);assert.equal(api.makeTimeline(lowResolution).total,4);
const baseWithBeam=fixture.replace(/(<type>[^<]+<\/type>)/,'$1<beam number="1">begin</beam>');score=api.parse(baseWithBeam);m=score.measure(0);n=m.notes.find(a=>!a.rest&&!a.lock&&a.node.querySelector('beam'));if(n){api.relocate(m,n,n.at,n.duration/2);const again=api.parse(api.serialize(score));assert(!again.measure(0).notes[n.index].node.querySelector('beam'));}
const monoBlank=require('../dist/score-files.js').blankMono;
for(const [instrument,clef,chromatic,octave] of [['cello','F4',null,null],['clarinet','G2',-2,null],['alto-sax','G2',-9,null],['tenor-sax','G2',-2,-1],['guitar','G2',0,-1],['ocarina','G2',0,1]]){
 let mx=monoBlank({instrument,name:instrument,measures:2});assert(api.monoCandidate(mx));assert(!api.candidate(mx));let s=api.parse(mx,{mono:true});assert.equal(s.kind,'mono-roll');assert.deepEqual(s.measure(0).clefs,[clef]);assert.equal(s.measure(0).notes.length,0);
 if(chromatic!==null)assert(mx.includes('<chromatic>'+chromatic+'</chromatic>'));
 if(octave!==null)assert(mx.includes('<octave-change>'+octave+'</octave-change>'));
 let m=s.measure(0);api.addNote(m,{midi:60,staff:1,voice:'1',onset:0,duration:m.div/2});s=api.parse(api.serialize(s),{mono:true});m=s.measure(0);
 assert.equal(m.notes[0].midi,60);assert.throws(()=>api.addNote(m,{midi:64,staff:1,voice:'1',onset:0,duration:m.div/2}));assert.throws(()=>api.addNote(m,{midi:64,staff:2,voice:'1',onset:m.div,duration:m.div/2}));assert.throws(()=>api.addNote(m,{midi:64,staff:1,voice:'2',onset:m.div,duration:m.div/2}));
 api.relocate(m,m.notes[0],m.div/2,m.div/4);s=api.parse(api.serialize(s),{mono:true});assert.equal(s.measure(0).notes[0].at,s.measure(0).div/2);api.moveAcross(s,s.measure(0).notes[0],1,0);s=api.parse(api.serialize(s),{mono:true});assert.equal(s.measure(0).notes.length,0);assert.equal(s.measure(1).notes[0].duration,s.measure(1).div/4);assert(!api.monoCandidate(api.serialize(s).replace('<voice>1</voice>','<staff>2</staff><voice>1</voice>')));api.deleteNote(s.measure(1),s.measure(1).notes[0]);s=api.parse(api.serialize(s),{mono:true});assert.equal(s.measure(1).notes.length,0);
 if(chromatic!==null)assert(api.serialize(s).includes('<chromatic>'+chromatic+'</chromatic>'));
}
assert(!api.monoCandidate(fixture));
console.log('Monophonic editor: blank scores, written pitch, instrument clefs, transposition, move/resize/delete, rejection of chords, other staves or voice.');

// Tuplet groups: synthetic isolated pitch/rest events (no composed excerpt).
for(const [ratio,actual,normal] of [['3:2',3,2],['5:4',5,4],['7:4',7,4]]){
 let tscore=api.normalizeEditingDivisions(api.parse(empty),1680), tm=tscore.measure(0),d=tm.div;
 assert.equal(d%actual,0);
 const written=d/2, spec=api.tupletSpec(tm,ratio,written),slots=Array(actual).fill(60);slots[1]=null;
 assert.equal(spec.ticks*actual,written*normal);
 api.addTuplet(tm,{staff:1,voice:'1',onset:0,ratio,written,slots});
 tscore=reread(tscore);tm=tscore.measure(0);
 assert.equal(tm.notes.length,actual);assert.equal(tm.total,tm.expected);
 assert.equal(tm.notes[1].rest,true);assert(tm.notes.every((e,i)=>e.at===i*spec.ticks&&e.duration===spec.ticks&&e.lock));
 let out=api.serialize(tscore);assert.equal((out.match(/<time-modification>/g)||[]).length,actual);
 assert(out.includes('<actual-notes>'+actual+'</actual-notes>'));assert(out.includes('<normal-notes>'+normal+'</normal-notes>'));
 assert(out.includes('<normal-type>eighth</normal-type>'));assert(out.includes('type="start"'));assert(out.includes('type="stop"'));
 assert.throws(()=>api.relocate(tm,tm.notes[0],0,d));assert.throws(()=>api.deleteNote(tm,tm.notes[0]));
 assert.throws(()=>api.addTuplet(tm,{staff:1,voice:'1',onset:0,ratio,written,slots}));
 assert.throws(()=>api.addTuplet(tm,{staff:2,voice:'2',onset:d*4-1,ratio,written,slots}));
 assert.throws(()=>api.addTuplet(tm,{staff:2,voice:'2',onset:0,ratio,written,slots:slots.slice(1)}));
 assert.equal(api.serialize(reread(tscore)),out);
 assert(Number.isSafeInteger(api.tupletGridQuantum(tm,ratio,200)));
}
let ts=api.normalizeEditingDivisions(api.parse(empty),1680), tm=ts.measure(0);
for(let i=0;i<3;i++){api.addNote(tm,{staff:1,voice:'1',onset:i*tm.div/2,duration:tm.div/2,midi:60});ts=reread(ts);tm=ts.measure(0);}
const original=tm.notes.map(n=>[n.at,n.duration,n.midi]);api.convertTuplet(tm,[0,1,2],'3:2');ts=reread(ts);tm=ts.measure(0);
assert.deepEqual(tm.notes.map(n=>[n.at,n.duration,n.midi]),original);
assert(api.serialize(ts).includes('<normal-dot/>')||api.serialize(ts).includes('<normal-dot></normal-dot>'));
assert.throws(()=>api.convertTuplet(tm,[0,1,2],'3:2'));
assert.throws(()=>api.tupletSpec(api.parse(empty).measure(0),'7:4',240));
console.log('Exact 3:2/5:4/7:4 notes, rests, notation, full measures, locked import, overlap/out-of-range rejections, no-rounding and safe conversion passed.');
// Additional mono route verifies the very same exact group notation.
const monoTupletBlank=empty.replace('<part-name>Piano</part-name>','<part-name>Flauta</part-name>').replace('<staves>2</staves>','<staves>1</staves>').replace('<clef number="2"><sign>F</sign><line>4</line></clef>','');
let mt=api.normalizeEditingDivisions(api.parse(monoTupletBlank,{mono:true}),1680),mm=mt.measure(0);
api.addTuplet(mm,{staff:1,voice:mt.monoVoice,onset:0,ratio:'5:4',written:mm.div/4,slots:[60,null,60,60,60]});
mt=api.parse(api.serialize(mt),{mono:true});assert.equal(mt.measure(0).notes.length,5);assert.equal(mt.measure(0).notes.reduce((a,n)=>a+n.duration,0),mt.measure(0).div);
assert.throws(()=>api.addTuplet(mt.measure(0),{staff:2,voice:mt.monoVoice,onset:mt.measure(0).div,ratio:'3:2',written:mt.measure(0).div/2,slots:[60,60,60]}));
if(process.env.PRACTICA_WRITE_TUPLET_FIXTURE){
 let data=api.normalizeEditingDivisions(api.parse(empty),1680);
 for(let i=0;i<2;i++){api.appendMeasure(data);data=reread(data);}
 for(let i=0;i<3;i++){let m=data.measure(i),ratio=['3:2','5:4','7:4'][i],count=[3,5,7][i],written=m.div/[2,4,4][i];api.addTuplet(m,{staff:1,voice:'1',onset:0,ratio,written,slots:Array(count).fill(60)});data=reread(data);api.addNote(data.measure(i),{staff:1,voice:'1',onset:m.div,duration:3*m.div,rest:true});data=reread(data);api.addNote(data.measure(i),{staff:2,voice:'2',onset:0,duration:4*m.div,rest:true});data=reread(data);}
 fs.writeFileSync(process.env.PRACTICA_WRITE_TUPLET_FIXTURE,api.serialize(data).replace('<score-partwise>','<score-partwise version="4.0">'));
}
// Actual grid cells: later half belongs to its cell, not nearest next tick.
let blank=api.normalizeEditingDivisions(api.parse(empty),1680),timeline=api.makeTimeline(blank),div=blank.measure(0).div;const row=23,px=88,q=api.gridQuantum(div,px,4);
assert.deepEqual(api.rollGridCell(timeline,q/div*px*.78,(108-60+.5)*row,px,row),{measure:0,tick:0,midi:60});
assert.deepEqual(api.rollGridCell(timeline,q/div*px*1.78,(108-61+.5)*row,px,row),{measure:0,tick:q,midi:61});
assert.equal(api.rollGridCell(timeline,4*px,(108-60+.5)*row,px,row),null);assert.equal(api.rollGridCell(timeline,15,-.1,px,row),null);
api.addNote(blank.measure(0),{staff:1,voice:'1',onset:0,duration:div,midi:60});blank=reread(blank);
api.addNote(blank.measure(0),{staff:2,voice:'2',onset:div,duration:div,midi:48});blank=reread(blank);
let choice=api.gridVoiceChoices(blank,blank.measure(0),1,'1',0,div,64);assert.equal(choice.occupied,true);assert.equal(choice.same,true);assert.equal(choice.secondary,'3');assert.equal(choice.independent,true);
api.addNote(blank.measure(0),{staff:1,voice:choice.primary,onset:0,duration:div,midi:64});blank=reread(blank);
choice=api.gridVoiceChoices(blank,blank.measure(0),1,'1',0,div,60);assert.equal(choice.same,false);assert.equal(choice.independent,true);
api.addNote(blank.measure(0),{staff:1,voice:choice.secondary,onset:0,duration:div,midi:60});blank=reread(blank);
assert.equal(blank.measure(0).notes.filter(n=>n.midi===60&&n.at===0).length,2,'two independent voices at same pitch and attack retained');assert.equal(blank.measure(0).notes.find(n=>n.midi===60&&n.voice==='3').voice,'3');assert.equal(blank.measure(0).notes.find(n=>n.midi===64).chord,true);assert.equal(blank.measure(0).notes.find(n=>n.midi===48).staff,2);
assert.equal(api.appendMeasure(blank),1);blank=reread(blank);assert.equal(api.appendMeasure(blank),2);blank=reread(blank);
const oldNotes=notes(blank);api.applyClef(blank.measure(1),1,'F4',div*2);blank=reread(blank);assert.equal(api.clefAt(blank.measure(1),1,0),'G2');assert.equal(api.clefAt(blank.measure(1),1,div*2),'F4');assert.equal(blank.measure(2).clefs[0],'F4');assert.equal(blank.measure(1).clefMarks[0].at,div*2);
api.applyTempo(blank.measure(1),112,div*2,'quarter',0);blank=reread(blank);api.applyMeter(blank,1,3,4);blank=reread(blank);assert.equal(blank.measure(1).expected,div*3);assert.equal(blank.measure(2).expected,div*3);assert.equal(blank.measure(1).tempoMarks[0].at,div*2);assert.equal(blank.measure(1).tempoMarks[0].bpm,112);assert.deepEqual(notes(blank),oldNotes);assert.throws(()=>api.applyClef(blank.measure(0),1,'F4',div/2));
if(process.env.QA_EDITOR_XML)fs.writeFileSync(process.env.QA_EDITOR_XML,api.serialize(blank));
console.log('Cell-floor coordinates, disjoint RH/LH voice identifiers, chord / independent voice, same pitch same attack, internal clef and tempo, shorter empty measures all verified.');
const takeEmpty=api.parse(empty),beforeEmpty=api.serialize(takeEmpty);
const cap=api.midiCapture({start:10,bpm:50});
cap.on(59,9,'count',80);cap.off(59,9.5,'count');
cap.on(60,10.03,'n1',90);cap.off(60,11.19,'n1');cap.on(64,11.21,'n2',70);cap.off(64,11.81,'n2');
const take=cap.stop(12);assert.equal(take.length,2);
let result=api.quantizedTake(takeEmpty,take,{startBeat:0,grid:'sixteenth',staff:1});assert.equal(result.notes,2);assert.equal(api.serialize(takeEmpty),beforeEmpty);
let recording=result.score;assert.deepEqual(recording.measure(0).notes.filter(n=>!n.rest).map(n=>[n.midi,n.at/480,n.duration/480,n.lock]),[[60,0,1,false],[64,1,.5,false]]);
const orig=api.serialize(recording),left=api.quantizedTake(recording,[{midi:45,start:0,end:2}],{startBeat:0,grid:'eighth',staff:2});assert.equal(api.serialize(recording),orig);assert.deepEqual(left.score.measure(0).notes.filter(n=>!n.rest&&n.staff===1).map(n=>[n.midi,n.at,n.duration]),[[60,0,480],[64,480,240]]);
assert(api.quantizedTake(recording,take,{startBeat:0,grid:'eighth',staff:1}).needsMix);
assert(api.quantizedTake(recording,take,{startBeat:0,grid:'eighth',staff:1,allowMix:true}).score);
const chordTake=api.quantizedTake(takeEmpty,[{midi:60,start:0,end:1},{midi:64,start:0,end:.5}],{startBeat:0,grid:'eighth',staff:1});
assert.deepEqual(chordTake.score.measure(0).notes.filter(n=>!n.rest).map(n=>[n.midi,n.duration/480,n.lock]),[[60,1,false],[64,.5,false]]);
const across=api.quantizedTake(takeEmpty,[{midi:62,start:0,end:2}],{startBeat:3,grid:'eighth',staff:1});assert.equal(across.score.measures.length,2);assert(across.score.measure(0).notes.find(n=>n.midi===62).ties.includes('start'));assert(across.score.measure(1).notes.find(n=>n.midi===62).ties.includes('stop'));
const trip=api.quantizedTake(takeEmpty,[{midi:62,start:0,end:.31},{midi:65,start:.34,end:.66},{midi:67,start:.68,end:1}],{startBeat:0,grid:'triplet',staff:1});
assert.deepEqual(trip.score.measure(0).notes.filter(n=>!n.rest).map(n=>[n.midi,n.duration]),[[62,160],[65,160],[67,160]]);assert(trip.score.measure(0).notes.filter(n=>!n.rest).every(n=>n.node.querySelector('time-modification')));
const meter6=api.parse(empty.replace('<beats>4</beats><beat-type>4</beat-type>','<beats>6</beats><beat-type>8</beat-type>').replace('<duration>1920</duration>','<duration>1440</duration>'));
assert.equal(api.recordingPulses(api.midiSpans(meter6),0,60).count,6);assert.equal(api.recordingPulses(api.midiSpans(meter6),0,60).leadSeconds,3);
api.applyTempo(left.score.measure(0),95);const tempo95=api.parse(api.serialize(left.score));assert.equal(tempo95.measure(0).tempo,95);assert.deepEqual(tempo95.measure(0).notes.filter(n=>!n.rest).map(n=>[n.midi,n.duration]),left.score.measure(0).notes.filter(n=>!n.rest).map(n=>[n.midi,n.duration]));
console.log('Quantized MIDI: input count-in excluded, 50 BPM capture, editable chord, two hands, confirmation, tied bar crossing, triplets and 6/8 count-in, independent 95 BPM tempo.');
const human=api.midiCapture({start:0,bpm:50});
human.on(60,.025,'a',90);human.off(60,2.24,'a');human.on(62,2.42,'b',85);human.off(62,3.44,'b');human.on(64,3.60,'c',85);human.off(64,4.62,'c');
const humanTake=api.quantizedTake(takeEmpty,human.stop(4.8),{startBeat:0,grid:'sixteenth',staff:1});
assert.deepEqual(humanTake.score.measure(0).notes.filter(n=>!n.rest).map(n=>[n.midi,n.at/480,n.duration/480]),[[60,0,2],[62,2,1],[64,3,1]]);
api.applyTempo(humanTake.score.measure(0),95);assert.deepEqual(api.parse(api.serialize(humanTake.score)).measure(0).notes.filter(n=>!n.rest).map(n=>[n.at/480,n.duration/480]),[[0,2],[2,1],[3,1]]);
const rested=api.quantizedTake(takeEmpty,[{midi:60,start:.01,end:.48},{midi:62,start:1,end:1.55}],{startBeat:0,grid:'sixteenth',staff:1});
assert.deepEqual(rested.score.measure(0).notes.filter(n=>!n.rest).map(n=>[n.at/480,n.duration/480]),[[0,.5],[1,.5]]);
const cohort=api.quantizedTake(takeEmpty,[{midi:60,start:.11,end:.76},{midi:64,start:.15,end:.77}],{startBeat:0,grid:'sixteenth',staff:1});
assert.equal(cohort.score.measure(0).notes.filter(n=>!n.rest)[0].at,cohort.score.measure(0).notes.filter(n=>!n.rest)[1].at);
const compound=api.quantizedTake(meter6,[{midi:60,start:0,end:1.43},{midi:62,start:1.51,end:2.99}],{startBeat:0,grid:'eighth',staff:1});
assert.deepEqual(compound.score.measure(0).notes.filter(n=>!n.rest).map(n=>[n.at/480,n.duration/480]),[[0,1.5],[1.5,1.5]]);
console.log('Human rhythmic proportions: 2:1:1 jitter at 50 BPM -> half + quarter + quarter at 95 BPM; genuine rests, chord cohorts, compound meter preserved.');
const fine=api.quantizedTake(takeEmpty,[{midi:60,start:0,end:.91},{midi:62,start:1,end:1.92},{midi:64,start:2,end:2.99}],{startBeat:0,grid:'thirtysecond',staff:1});
assert.deepEqual(fine.score.measure(0).notes.filter(n=>!n.rest).map(n=>[n.at/480,n.duration/480]),[[0,1],[1,1],[2,1]]);
// .125-beat gap at exact grid points is a real fusa rest, not an accidental release gap.
const exactRest=api.quantizedTake(takeEmpty,[{midi:60,start:0,end:.875},{midi:62,start:1,end:2}],{startBeat:0,grid:'thirtysecond',staff:1});
assert.deepEqual(exactRest.score.measure(0).notes.filter(n=>!n.rest).map(n=>[n.at/480,n.duration/480]),[[0,.75],[.75,.125],[1,1]]);
assert(exactRest.score.measure(0).notes.some(n=>n.rest&&n.at===420&&n.duration===60));
for(const div of [1,2]){
 const low=api.parse(empty.replace('<divisions>480</divisions>','<divisions>'+div+'</divisions>').replace('<duration>1920</duration>','<duration>'+4*div+'</duration>')),original=api.serialize(low);
 const q=api.quantizedTake(low,[{midi:60,start:0,end:.25}],{startBeat:0,grid:'sixteenth',staff:1}),qm=q.score.measure(0);
 assert.equal(qm.notes.find(n=>n.midi===60).duration/qm.div,.25);assert.equal(api.serialize(low),original);
 const t=api.quantizedTake(low,[{midi:60,start:0,end:1/3}],{startBeat:0,grid:'triplet',staff:1}),tm=t.score.measure(0);
 assert.equal(tm.notes.find(n=>n.midi===60).duration/tm.div,1/3);assert.equal(api.serialize(low),original);
}

// Synthetic detector events, no generated or recorded audio content.
{
const wind=require('../dist/wind-free.js'),monoDraft=api.parse(monoBlank({instrument:'clarinet',title:'QA mic',meter:'4/4',bpm:95,measures:2}),{mono:true});
assert.equal(api.monoTranspose(monoDraft),-2);
const ac=api.monoAcousticCapture({start:10,bpm:50,transpose:-2,captureAPI:wind});
ac.on(60,9,{freshAttack:true});ac.off(60,9.5,{evidence:'acoustic'}); // count-in ignored
ac.on(60,10.025,{freshAttack:true});ac.off(60,12.24,{evidence:'acoustic'});
ac.on(62,12.42,{changedPitch:true});ac.off(62,13.44,{evidence:'acoustic'});
ac.on(64,13.60,{changedPitch:true});ac.off(64,14.62,{evidence:'acoustic'});
ac.on(66,14.85,{freshAttack:true}); // no confirmed release; must not invent duration
const measured=ac.stop(15);assert.equal(measured.length,3);assert.equal(ac.discarded,1);assert.deepEqual(measured.map(n=>n.midi),[62,64,66]);
const originalMono=api.serialize(monoDraft),monoTake=api.quantizedTake(monoDraft,measured,{startBeat:0,grid:'sixteenth',staff:1});
let mm=monoTake.score.measure(0);assert.deepEqual(mm.notes.filter(n=>!n.rest).map(n=>[n.midi,n.at/mm.div,n.duration/mm.div]),[[62,0,2],[64,2,1],[66,3,1]]);assert.equal(monoTake.score.kind,'mono-roll');assert.equal(mm.tempo,95);assert.equal(api.serialize(monoDraft),originalMono);
assert.throws(()=>api.quantizedTake(monoTake.score,measured,{startBeat:0,grid:'sixteenth',staff:1,allowMix:true}),/Ya hay notas/);
const atBar2=api.quantizedTake(monoTake.score,[{midi:60,start:0,end:1}],{startBeat:4,grid:'eighth',staff:1});assert.equal(atBar2.score.measure(1).notes.find(n=>n.midi===60).at,0);assert.deepEqual(atBar2.score.measure(0).notes.filter(n=>!n.rest).map(n=>n.midi),[62,64,66]);
assert.throws(()=>api.quantizedTake(monoDraft,[{midi:60,start:0,end:.1},{midi:62,start:.12,end:.23}],{startBeat:0,grid:'quarter',staff:1}),/subdivisión más fina/);
const rest=api.quantizedTake(monoDraft,[{midi:60,start:0,end:.5},{midi:62,start:1,end:1.5}],{startBeat:0,grid:'eighth',staff:1});assert(rest.score.measure(0).notes.some(n=>n.rest&&n.at===rest.score.measure(0).div*.5&&n.duration===rest.score.measure(0).div*.5));
assert.equal(api.monoTranspose(api.parse(monoBlank({instrument:'voice',title:'QA',measures:1}),{mono:true})),0);
console.log('Mono microphone: count-in, calibrated acoustic event times, written transposition, unknown endpoint omitted, one voice, human 2:1:1, real rest, later position, no destructive overwrite, voice blank.');
}

// Independent synthetic grand staves, no user musical content.
{
 const files=require('../dist/score-files.js'),raw=files.blankFourHands({title:'QA cuatro manos',bpm:95,meter:'3/4',key:'0:major',measures:2});
 let four=api.parseFourHands(raw);assert(api.fourHandsCandidate(raw));assert.deepEqual(four.rows.map(r=>r.id),['P1','P2']);assert.deepEqual(four.rows.map(r=>r.score.measures.length),[2,2]);assert.equal(four.rows[1].score.measure(0).tempoMarks.length,0);assert.equal(api.parse(api.fourPartProjection(four,'P2')).measure(0).tempo,95);
 const original=api.fourDocumentXML(four),right=api.quantizedTake(api.parse(api.fourPartProjection(four,'P1')),[{midi:60,start:0,end:1}],{startBeat:0,grid:'eighth',staff:1});
 const left=api.quantizedTake(right.score,[{midi:45,start:0,end:2}],{startBeat:0,grid:'eighth',staff:2});
 four=api.mergeFourPart(four,'P1',api.serialize(left.score));assert(four.rows[0].score.measure(0).notes.some(n=>n.staff===1&&n.midi===60));assert(four.rows[0].score.measure(0).notes.some(n=>n.staff===2&&n.midi===45));assert(four.rows[1].score.measures.every(m=>m.notes.every(n=>n.rest)));assert(api.parseFourHands(original).rows.every(r=>r.score.measures.every(m=>m.notes.every(n=>n.rest))));
 const primo=api.serialize(four.rows[0].score);let second=api.parse(api.fourPartProjection(four,'P2'));
 second=api.quantizedTake(second,[{midi:72,start:0,end:1}],{startBeat:0,grid:'eighth',staff:1}).score;
 second=api.quantizedTake(second,[{midi:36,start:0,end:1}],{startBeat:5,grid:'eighth',staff:2}).score;
 four=api.mergeFourPart(four,'P2',api.serialize(second));assert.equal(api.serialize(four.rows[0].score),primo);assert.equal(four.rows[1].score.measure(0).tempoMarks.length,0);assert(four.rows[1].score.measures[0].notes.some(n=>n.staff===1&&n.midi===72));assert(four.rows[1].score.measures[1].notes.some(n=>n.staff===2&&n.midi===36));
 const saved=api.fourDocumentXML(four,'Título QA definitivo');assert(saved.includes('Título QA definitivo'));const reopened=api.parseFourHands(saved);assert.equal(api.parse(api.fourPartProjection(reopened,'P2')).measure(0).tempo,95);assert.deepEqual(reopened.rows.map(r=>r.score.measures.flatMap(m=>m.notes.filter(n=>!n.rest).map(n=>n.midi)).sort((a,b)=>a-b)),[[45,60],[36,72]]);
 let extended=api.parse(api.fourPartProjection(reopened,'P1'));api.appendMeasure(extended);extended=api.parse(api.serialize(extended));const aligned=api.mergeFourPart(reopened,'P1',api.serialize(extended));assert.deepEqual(aligned.rows.map(r=>r.score.measures.length),[3,3]);assert.equal(aligned.rows[1].score.measure(2).notes.length,0);
 const changed=api.parse(api.fourPartProjection(reopened,'P1'));api.applyTempo(changed.measure(0),100);assert.throws(()=>api.mergeFourPart(reopened,'P1',api.serialize(changed)),/tempo escrito es común/);
 assert.throws(()=>api.mergeFourPart(reopened,'P2',api.serialize(changed)),/no pertenece/);
 const mismatch=raw.replace(/<part id="P2">[\s\S]*?<\/part>/,p=>p.replace('<beats>3</beats>','<beats>4</beats>').replaceAll('<duration>1440</duration>','<duration>1920</duration>'));assert(api.candidate(api.fourPartProjection(api.parseFourHands(raw),'P2')));assert(!api.fourHandsCandidate(mismatch));assert(!saved.includes('data-practica-tempo-projection'));
 console.log('Four hands: two independent grand staves, four hands quantized separately, exact other-part preservation, inherited common tempo projection, common meter safeguard, aligned extension, reopen full MusicXML.');
}
