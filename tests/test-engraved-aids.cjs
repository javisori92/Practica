const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../dist/index.html'),'utf8');
const read=(start,end)=>html.slice(html.indexOf(start),html.indexOf(end,html.indexOf(start)));
const context=vm.createContext({document:{body:{dataset:{instrument:'piano'}}}});
vm.runInContext(read('function writtenPitch(','function writtenOnsets(')+'\n'+read('function scoreNameFontSize(','function paintMarks(')+'\n'+read('function cursorAnnotationGeometry(','function show(beat'),context);
for (const [step,alter,name] of [['C',0,'Do'],['D',-1,'Re♭'],['F',1,'Fa♯'],['G',-2,'Sol♭♭'],['B',2,'Si♯♯']]) assert.equal(context.writtenPitch(step,alter),name);
assert.equal(context.writtenPitch('A',.5),null);
const G={sign:'G',line:2,octaveChange:0},F={sign:'F',line:4,octaveChange:0};
const pair=(name,staff,uid,x,y,fingers=[])=>({note:{name,staff,fingerings:fingers,clef:staff===1?G:F},head:{uid,center:x,x:x-5,y}});
const c=pair('Do',1,1,25,150,['1']),e=pair('Mi',1,2,25,140,['3']),bass=pair('Si',2,3,33,325,['5']);
const d=pair('Re♭',1,4,43,145,['2']);
const low=pair('Sol',2,5,43,305,['1']);
const anchors=[{x:25,beat:0,pairs:[c,e,bass]},{x:43,beat:1,pairs:[d,low]}];
const ink=[{x0:10,x1:38,y0:145,y1:164},{x0:17,x1:49,y0:250,y1:265}];
const measures=[{index:0,x:0,sx:100,ink,xAnchors:anchors},{index:1,x:100,sx:100,xAnchors:[]}];
context.state={measures};context.noteNamesEnabled=true;context.fingeringsEnabled=true;
const lines=[100,110,120,130,140,380,390,400,410,420].map(y=>({y}));
const block={first:0,last:1,lines,crop:{x:0,y:0,w:200,h:510}};
const overlap=(v,w)=>v.x+v.half>w.x-w.half&&v.x-v.half<w.x+w.half&&v.y-v.size<w.y+2&&v.y+2>w.y-w.size;
for(const scale of [1,.75,.50]){
 const a=context.scoreAnnotations(block,scale);
 assert(a.nameSize>=11&&a.nameSize<=context.scoreNameFontSize(lines,scale));
 assert(a.labels.every(x=>x.size===a.nameSize)&&a.fingers.every(x=>x.size===a.fingerSize));
 assert.equal(a.labels.length,5,'All written noteheads receive separate names');
 assert.equal(a.fingers.length,5,'Only real written fingerings appear');
 assert.equal(a.omitted,0);
 for(const l of [...a.labels,...a.fingers]){
  const original=[c,e,bass,d,low].find(p=>p.head.uid===l.uid);
  assert.equal(l.x,original.head.center*scale,'exact individual head centre');
 }
 const top=a.labels.filter(n=>n.staff===1),bottom=a.labels.filter(n=>n.staff===2);
 assert(top.every(n=>n.y>140*scale));assert(bottom.every(n=>n.y>420*scale));
 assert(a.fingers.filter(n=>n.staff===1).every(n=>n.y<100*scale));assert(a.fingers.filter(n=>n.staff===2).every(n=>n.y<380*scale));
 assert.notEqual(a.labels.find(n=>n.uid===1).y,a.labels.find(n=>n.uid===2).y,'chord labels stagger vertically only');
 for(const [i,l] of [...a.labels,...a.fingers].entries())for(const w of [...a.labels,...a.fingers].slice(i+1))assert(!overlap(l,w),'aid lanes must not collide');
 for(const l of [...a.labels,...a.fingers])for(const box of ink)assert(!(l.x+l.half>box.x0*scale&&l.x-l.half<box.x1*scale&&l.y-l.size-2<box.y1*scale&&l.y+3>box.y0*scale),'must not cover real notation or dynamics');
 assert.equal(a.marks.length,3);
 if(a.marks[1].x-a.marks[0].x<a.marks[0].half+a.marks[1].half+2)assert.notEqual(a.marks[0].row,a.marks[1].row);
 assert(a.fingers.find(n=>n.uid===1).y>a.fingers.find(n=>n.uid===2).y,'Lower chord pitch nearest own staff');
 assert(a.labels.find(n=>n.uid===1).y>a.labels.find(n=>n.uid===2).y,'Lower chord names farther below the staff');
 const marker=context.cursorAnnotationGeometry(a,25*scale,95*scale);
 const nearby=a.fingers.filter(n=>n.staff===1&&Math.abs(n.x-25*scale)<=n.half+9);
 assert(nearby.every(n=>marker.lineTop+marker.triangleTop+11<=n.y-n.size-4),'Cursor triangle clears all nearby top digitations');
 assert(nearby.every(n=>marker.lineTop>=n.y+4),'Optional line begins below digitations');
 assert(a.height>=6+19,'evaluation marks reserve their own external band');
}
// Displaced seconds and mixed-width accidental names remain one vertical
// column per staff and onset, even when a neighbouring annotation uses a row.
const displaced=[pair('Do♯',1,11,45,150,['1']),pair('Re',1,12,71,145,['2']),pair('Mi',1,13,45,140,['3']),pair('Sol',2,14,54,390,['5']),pair('Si',2,15,54,380,['3'])];
context.state={measures:[{index:0,x:0,sx:200,ink:[],xAnchors:[{x:45,beat:0,pairs:displaced}]}]};
const dBlock={first:0,last:0,lines,crop:{x:0,y:0,w:200,h:510}};
for(const scale of [1,.75,.5]){
 const a=context.scoreAnnotations(dBlock,scale);
 assert.equal(a.labels.length,5);assert.equal(a.fingers.length,5);
 for(const type of [a.labels,a.fingers]){
   const top=type.filter(n=>n.staff===1),bottom=type.filter(n=>n.staff===2);
   assert(top.every(n=>n.x===45*scale),'one shared column for displaced treble heads');
   assert(bottom.every(n=>n.x===54*scale),'independent bass chord column');
   assert.equal(new Set(top.map(n=>n.y)).size,3);
   assert.equal(new Set(bottom.map(n=>n.y)).size,2);
 }
 assert(a.labels.find(n=>n.uid===13).y<a.labels.find(n=>n.uid===12).y);
 assert(a.labels.find(n=>n.uid===12).y<a.labels.find(n=>n.uid===11).y);
 assert(a.fingers.find(n=>n.uid===13).y<a.fingers.find(n=>n.uid===12).y);
 assert(a.fingers.find(n=>n.uid===12).y<a.fingers.find(n=>n.uid===11).y);
}
context.state={measures};
assert.equal(context.scoreNameFontSize(lines,1),20);assert.equal(context.scoreNameFontSize(lines,.75),15);assert.equal(context.scoreNameFontSize(lines,.5),12);
// In strongly compressed notation, omit an unsafe aid instead of painting on the score.
const dense=context.scoreAnnotations({...block,lines:[100,110,120,130,140,260,270,280,290,300].map(y=>({y})),crop:{...block.crop,h:430}},.5);
assert(dense.omitted>0);
for(const l of [...dense.labels,...dense.fingers])for(const box of ink)assert(!(l.x+l.half>box.x0*.5&&l.x-l.half<box.x1*.5&&l.y-l.size-2<box.y1*.5&&l.y+3>box.y0*.5));
context.noteNamesEnabled=false;let b=context.scoreAnnotations(block,1);
assert.equal(b.labels.length,0);assert.equal(b.fingers.length,5);
context.fingeringsEnabled=false;b=context.scoreAnnotations(block,1);assert.equal(b.fingers.length,0);assert.equal(b.labels.length,0);
assert.deepEqual(Array.from(b.marks,m=>m.key),['0.00000','1.00000','m1']);
context.noteNamesEnabled=true;context.fingeringsEnabled=true;context.document.body.dataset.instrument='violin';
assert.equal(context.scoreAnnotations(block,1).labels.length,5,'Opt-in note names support instrumental staves');
assert.equal(context.scoreAnnotations(block,1).fingers.length,5,'Written fingering remains available for other instruments');
assert(html.includes('annotation.style.top=inkHeight'));assert(html.includes('setNoteNames,remember'));
assert.match(html,/const digits=\[\.\.\.root.querySelectorAll\('notations technical fingering'\)\]/);
assert.match(html,/const notationBytes=bytes,annotated=/);assert.match(html,/writtenOnsets\(notationBytes,rawStarts\)/);
assert.match(html,/if\(k==='showFingerings'\)return p.showFingerings!==false/);
const backup=require('../dist/practica-backup.js'),profile={id:'a',name:'Ana',instrument:'piano',createdAt:1660000000000};
const data={scores:[],attempts:[],expression:[],prefs:{piano:{showFingerings:false},violin:{showFingerings:true}}};
const copy=backup.make(profile,data,['piano','violin']);
assert.deepEqual(backup.parse(JSON.stringify(copy),['piano','violin']),copy);
assert.equal(copy.data.prefs.piano.showFingerings,false);
assert.throws(()=>backup.make(profile,{...data,prefs:{piano:{showFingerings:'yes'}}},['piano','violin']));
console.log('Nombres y digitaciones por pentagrama: centros nativos exactos, acordes escalonados, sin solapes con tinta, escalas móviles, marcas independientes, preferencias y copia.');
