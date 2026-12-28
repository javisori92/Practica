import data from './data.js';
import {renderFingering} from './vendor/src/render.js';
const $=id=>document.getElementById(id);
const letters={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
export const pitch=f=>12*(Number(f.octave)+1)+letters[f.note[0]]+(f.note.includes('#')?1:f.note.includes('b')?-1:0);
const names=['Do','Do♯','Re','Mi♭','Mi','Fa','Fa♯','Sol','La♭','La','Si♭','Si'];
const label=n=>n.writtenLabel||names[n.midi%12];
const windMap={'alto-sax':'saxophone','tenor-sax':'saxophone',flute:'flute',clarinet:'clarinet',recorder:'recorder',trumpet:'trumpet',trombone:'trombone',oboe:'oboe',ocarina:'ocarina','french-horn':'french-horn',tuba:'tuba'};
const key=(id,x,y,hand,txt=id)=>({id,label:txt,x,y,hand,shape:'circle',r:6});
const oboeKeys=[...['lh1','lh2','lh3','rh1','rh2','rh3'].map((id,i)=>key(id,35,32+i*21,i<3?'L':'R',id.slice(2))),key('oct1',10,16,'L','Oct 1'),key('oct2',59,16,'L','Oct 2'),...['lh-bb','lh-b','lh-eb','lh-f','lh-gs'].map((id,i)=>key(id,12,56+i*21,'L',id.slice(3))),...['rh-c','rh-cs','rh-eb','rh-f'].map((id,i)=>key(id,59,94+i*21,'R',id.slice(3)))];
const oboeLayout={id:'oboe',name:'Oboe',viewBox:[0,0,72,178],panels:[{id:'front'}],keys:oboeKeys};
const all='lh1 lh2 lh3 rh1 rh2 rh3',left='lh1 lh2 lh3';
const oboeNotes=['Bb3:'+all+' lh-bb rh-c','B3:'+all+' lh-b rh-c','C4:'+all+' rh-c','C#4:'+all+' rh-cs','D4:'+all,'Eb4:'+all+' rh-eb','E4:'+left+' rh1 rh2','F4:'+left+' rh1 rh2 rh-f','F#4:'+left+' rh1','G4:'+left,'G#4:'+left+' lh-gs','A4:lh1 lh2','Bb4:lh1 lh2 rh1','B4:lh1','C5:lh1 rh1','C#5:lh2 lh3 rh1 rh2 rh3 rh-cs|lh1','D5:lh2 lh3 rh1 rh2 rh3|lh1','Eb5:lh2 lh3 rh1 rh2 rh3 rh-eb|lh1','E5:'+left+' rh1 rh2 oct1','F5:'+left+' rh1 rh2 rh-f oct1','F#5:'+left+' rh1 oct1','G5:'+left+' oct1','G#5:'+left+' lh-gs oct1','A5:lh1 lh2 oct2','Bb5:lh1 lh2 rh1 oct2','B5:lh1 oct2','C6:lh1 rh1 oct2','C#6:lh2 lh3 rh1 rh-c','D6:lh2 lh3 rh-c|lh1','Eb6:lh2 lh3 lh-b rh2 rh3|lh1','E6:oct1 lh2 lh3 lh-gs lh-eb rh2 rh3|lh1','F6:oct1 lh2 lh-gs lh-eb rh2 rh3|lh1'].map(s=>{const [n,body]=s.split(':'),[down,half]=body.split('|');return {note:n.slice(0,-1),octave:Number(n.slice(-1)),down:down.split(' '),half:half?[half]:[]}});
// Ocarina alto en Do de 12 agujeros (también llamada tenor por STL).
// Digitaciones verificadas individualmente con la tabla oficial de STL:
// https://cdn.shopify.com/s/files/1/0103/7756/0119/files/12tenorC.pdf?6821=
// Gráfico propio en vista del intérprete; alturas escritas una octava por debajo.
const ocKey=(id,x,y,hand,label,panel='front',r=6.7)=>({id,x,y,hand,label,panel,r,shape:'circle',hole:true});
const ocarinaLayout={id:'ocarina',name:'Ocarina alto en Do (12 agujeros)',family:'flute',transpose:12,viewBox:[0,0,126,109],
 panels:[{id:'front'},{id:'rear',label:'Pulgares',box:[19,76,88,31]}],
 keys:[ocKey('l4',12,53,'L','Izquierda · meñique'),ocKey('l3',28,48,'L','Izquierda · anular'),ocKey('l2',38,35,'L','Izquierda · medio'),ocKey('l1',47,20,'L','Izquierda · índice'),
 ocKey('ls',43,62,'L','Izquierda · orificio auxiliar','front',4.6),
 ocKey('r1',78,50,'R','Derecha · índice'),ocKey('r2',89,35,'R','Derecha · medio'),ocKey('r3',101,23,'R','Derecha · anular'),ocKey('r4',114,12,'R','Derecha · meñique'),
 ocKey('rs',75,18,'R','Derecha · orificio auxiliar','front',4.6),ocKey('lt',41,92,'L','Pulgar izquierdo','rear'),ocKey('rt',85,92,'R','Pulgar derecho','rear')]};
const ocLeft='l1 l2 l3 l4',ocRight='r1 r2 r3 r4',ocThumbs='lt rt';
const ocMain=ocLeft+' '+ocRight+' '+ocThumbs;
const ocarinaNotes=[
 ['A3',ocMain+' ls rs'],
 ['Bb3',ocMain+' ls'],
 ['B3',ocMain+' rs'],
 ['C4',ocMain],
 ['C#4',ocLeft+' r1 r2 r3 rs '+ocThumbs],
 ['D4',ocLeft+' r1 r2 r3 '+ocThumbs],
 ['Eb4',ocLeft+' r1 r2 rs '+ocThumbs],
 ['E4',ocLeft+' r1 r2 '+ocThumbs],
 ['F4',ocLeft+' r1 '+ocThumbs],
 ['F#4',ocLeft+' r3 '+ocThumbs],
 ['G4',ocLeft+' '+ocThumbs],
 ['Ab4','l1 l3 l4 r3 '+ocThumbs],
 ['A4','l1 l3 l4 '+ocThumbs],
 ['Bb4','l1 l4 r3 '+ocThumbs],
 ['B4','l1 l4 '+ocThumbs],
 ['C5','l1 '+ocThumbs],
 ['C#5','l1 r3 rt'],
 ['D5','l1 rt'],
 ['Eb5','l1 r3'],
 ['E5','l1'],
 ['F5','']
].map(([n,holes])=>({note:n.slice(0,-1),octave:Number(n.slice(-1)),down:holes?holes.split(' '):[]}));

// Original valve diagrams; data transcribed from Yamaha's official charts.
// Horn: three-valve F single, written pitch. Tuba: four-valve BBb (non-compensating), concert bass clef.
const brassLayout=(id,name,count,hand)=>({id,name,viewBox:[0,0,count*26+16,50],panels:[{id:'front'}],
 keys:Array.from({length:count},(_,i)=>({...key('v'+(i+1),21+i*26,25,hand,'Válvula '+(i+1)),r:10,tag:String(i+1),tagAt:[0,17],tagSize:8}))});
const hornLayout=brassLayout('french-horn','Trompa simple en Fa · 3 cilindros',3,'L');
const tubaLayout=brassLayout('tuba','Tuba en Si♭ · 4 válvulas · no compensada',4,'R');
const valveNotes=(start,rows)=>rows.map((entry,i)=>{if(entry==null)return null;const m=start+i,n=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'][m%12],alts=entry.split('/'),down=x=>[...x].filter(c=>c!=='0').map(c=>'v'+c);return {note:n,octave:Math.floor(m/12)-1,down:down(alts[0]),alternates:alts.slice(1).map(a=>({down:down(a)}))}}).filter(Boolean);
const hornNotes=valveNotes(36,[
 // C2–G2: Yamaha leaves C♯2–F2 without standard F-single fingerings.
 '0',null,null,null,null,null,'123','13',
 // A♭2–E♭3
 '23','12/3','1','2','0','123','13','23',
 // E3–B3
 '12/3','1','2','0','23','12/3','1','2',
 // C4–F♯4
 '0','12','1','2','0','1','2',
 // G4–D5
 '0','23','12/3','1','2','0','2/12','0/1',
 // E♭5–B♭5 then B5–C6
 '2','0/12','1','2','0','23/1','12/2','1/0','2','0'
]);
const tubaNotes=valveNotes(22,[
 // B♭0–A1: Yamaha notes variation in this low register; first two sections use 8vb.
 '0','1234','1234','134','234','14/124','24','4','23','12/3','1','2',
 // B♭1–A2
 '0','24/123','4/13','23','12/3','1','2','0','23','12/3','1','2',
 // B♭2–B♭3
 '0','12/3','1','2/23','0/12/3','1','2','0','23','12/3','1','2','0'
]);
const canonicalWindPitch=(inst,midi,transpose)=>inst==='ocarina'?midi+(Number.isInteger(transpose)?transpose:12)-12:inst==='french-horn'?midi+(Number.isInteger(transpose)?transpose:-7)+7:inst==='tuba'?midi+(Number.isInteger(transpose)?transpose:0):midi;
export function windPosition(inst,midi,transpose){
 const id=windMap[inst];if(!id)return null;
 const layout=id==='oboe'?oboeLayout:id==='ocarina'?ocarinaLayout:id==='french-horn'?hornLayout:id==='tuba'?tubaLayout:data['instruments_'+id],chart=id==='oboe'?oboeNotes:id==='ocarina'?ocarinaNotes:id==='french-horn'?hornNotes:id==='tuba'?tubaNotes:data['fingerings_'+id].fingerings;
 const f=chart.find(f=>pitch(f)===canonicalWindPitch(inst,midi,transpose));
 return {layout,f,alternates:f?[f,...(f.alternates||[]).map(a=>({...f,...a,alternates:undefined}))]:[]};
}
const strings={guitar:[64,59,55,50,45,40],violin:[76,69,62,55],cello:[57,50,43,36]};
export function stringPositions(inst,midi,transpose=0,n={}){
 const tuning=strings[inst];if(!tuning)return [];
 const sounding=midi+transpose;
 let out=tuning.map((p,i)=>({string:i+1,fret:sounding-p})).filter(x=>x.fret>=0&&x.fret<=(inst==='guitar'?19:inst==='violin'?7:5));
 if(inst==='cello')out=out.filter(x=>[0,2,3,4,5].includes(x.fret));
 out.sort((a,b)=>a.fret-b.fret||a.string-b.string);
 if(Number.isInteger(n.string)&&Number.isInteger(n.fret)&&n.string>=1&&n.string<=tuning.length&&n.fret>=0&&n.fret<=24&&tuning[n.string-1]+n.fret===sounding){out=[{string:n.string,fret:n.fret},...out.filter(x=>x.string!==n.string||x.fret!==n.fret)]}
 return out;
}
const finger=(inst,f)=>inst==='guitar'?f:inst==='cello'?({0:0,2:1,3:2,4:3,5:4})[f]:f===0?0:Math.min(4,Math.ceil(f/2));
function stringsSvg(inst,pos){
 const count=strings[inst].length, w=160,h=126, fret=pos.fret, start=inst==='guitar'?Math.max(0,fret-3):0, num=inst==='guitar'?5:8;
 let inner='<rect x="17" y="12" width="126" height="102" rx="8" fill="#e9e3da"/>';
 for(let i=0;i<=num;i++){const y=12+i*102/num;inner+='<path d="M17 '+y+'H143" stroke="#998d7c" stroke-width="'+(i===0?2:1)+'"/>'}
 for(let i=0;i<count;i++){const x=23+i*114/(count-1);inner+='<path d="M'+x+' 12V114" stroke="#596578" stroke-width="'+(1+i*.25)+'"/>'}
 const x=23+(pos.string-1)*114/(count-1),y=fret===0?9:12+(fret-start-.5)*102/num;
 inner+='<circle cx="'+x+'" cy="'+y+'" r="7" fill="#286ab0" stroke="white" stroke-width="1.5"/><text x="'+x+'" y="'+(y+3)+'" font-size="8" text-anchor="middle" fill="white">'+(finger(inst,fret)??'')+'</text>';
 return '<svg viewBox="0 0 '+w+' '+h+'" xmlns="http://www.w3.org/2000/svg">'+inner+'</svg>';
}
function malletSvg(midi){
 const base=Math.floor(midi/12)*12,white=[0,2,4,5,7,9,11,12],black=[1,3,6,8,10];
 return '<svg viewBox="0 0 168 80">'+white.map((p,i)=>'<rect x="'+(i*21+1)+'" y="31" width="19" height="47" rx="3" fill="'+(base+p===midi?'#24875c':'#d9b887')+'" stroke="#8c7049"/>').join('')+black.map((p,i)=>'<rect x="'+([0,1,3,4,5][i]*21+13)+'" y="2" width="16" height="39" rx="3" fill="'+(base+p===midi?'#24875c':'#91765b')+'" stroke="#66513d"/>').join('')+'</svg>';
}
const storageKey=s=>'practica.positions.v1:'+encodeURIComponent(s.profileId||'local')+':'+s.instrument;
function read(s){try{const v=JSON.parse(localStorage.getItem(storageKey(s))||'{}');return v&&typeof v==='object'&&!Array.isArray(v)?v:{}}catch{return {}}}
function write(s,obj){try{localStorage.setItem(storageKey(s),JSON.stringify(obj));return true}catch{return false}}
const noteKey=(s,n)=>[s.pieceId,s.part,Math.round((n.beat+s.offset)*10000),n.midi].join(':');
export const supportsDefaults=inst=>Object.hasOwn(windMap,inst)||Object.hasOwn(strings,inst);
const windStates=new Set(['open','closed','half','quarter','three-q','ring','optional','alt','trill','na','highlight']);
function generalRead(s){try{return window.PracticaFingeringBridge?.readGeneral?.(s.instrument,s.profileId)||{}}catch{return {}}}
function generalWrite(s,value){try{return window.PracticaFingeringBridge?.writeGeneral?.(s.instrument,s.profileId,value)===true}catch{return false}}
export function generalNotes(s){
 return Array.from({length:128},(_,midi)=>({midi,beat:0})).filter(n=>windPosition(s.instrument,n.midi,s.transpose)?.f||stringPositions(s.instrument,n.midi,s.transpose||0).length);
}
export function editGeneralPosition(saved,n,value,reset=false){const next={...saved};if(reset)delete next[n.midi];else next[n.midi]=value;return next}
export function cleanWindPosition(layout,value){
 if(!Array.isArray(value?.down))return null;
 const keys=new Set(layout.keys.map(k=>k.id)),copy={};
 for(const field of stateFields){if(value[field]==null)continue;if(!Array.isArray(value[field])||!value[field].every(id=>keys.has(id)))return null;copy[field]=[...new Set(value[field])];}
 copy.down??=[];copy.states={};
 if(value.states!=null){if(typeof value.states!=='object'||Array.isArray(value.states))return null;for(const [id,state] of Object.entries(value.states)){if(!keys.has(id)||!windStates.has(state))return null;copy.states[id]=state;}}
 return copy;
}
export function position(s,n,stored,general=generalRead(s)){
 const w=windPosition(s.instrument,n.midi,s.transpose),local=s.general?null:stored[noteKey(s,n)],habitual=general[canonicalWindPitch(s.instrument,n.midi,s.transpose)];
 if(w){
  const custom=cleanWindPosition(w.layout,local);if(custom)return {kind:'wind',...w,f:custom,custom:true,source:'piece'};
  const pref=cleanWindPosition(w.layout,habitual);if(pref)return {kind:'wind',...w,f:pref,custom:true,source:'general'};
  return {kind:'wind',...w,source:'standard'};
 }
 const a=stringPositions(s.instrument,n.midi,s.transpose,n),from=value=>a.find(x=>x.string===value?.string&&x.fret===value?.fret);
 if(strings[s.instrument]){
  const own=from(local),written=from(n),pref=from(habitual),p=own||written||pref||a[0];
  return {kind:'strings',a,p,source:own||written?'piece':pref?'general':'standard'};
 }
 return {kind:'mallet'};
}
let current=null,last='',visible=false;
function refresh(s){
 if(!s)return;current=s;
 const active=s.page==='practice'&&s.instrument!=='piano'&&s.view==='staff';
 const saved=read(s);visible=!!saved.visible&&active;
 $('instrumentPositionsToggle').hidden=!active;$('instrumentPositionsToggle').setAttribute('aria-pressed',String(visible));
 $('instrumentGuide').hidden=!visible;
 document.body.classList.toggle('instrument-guide-visible',visible);
 document.body.classList.toggle('instrument-guide-editable',visible&&!s.editingLocked&&!['xylophone','marimba','piano'].includes(s.instrument));
 const stamp=[visible,s.editingLocked,s.instrument,s.profileId,s.pieceId,s.part,s.offset,s.notes.map(n=>n.beat+':'+n.midi).join(','),s.transpose].join('|');
 if(stamp===last)return;last=stamp;
 if(!visible)return;
 const target=s.notes[0];$('guideEdit').disabled=!(s.allNotes||[]).length||s.editingLocked||['xylophone','marimba'].includes(s.instrument);
 $('guidePitch').textContent=target?label(target)+' '+(globalThis.PracticaPitchLabels?.octave(target.midi)??Math.floor(target.midi/12)-2):'Silencio';
 const diagram=$('guideDiagram');diagram.replaceChildren();$('guideHint').textContent='';
 if(!target)return;
 try{
 const p=position(s,target,saved);
 if(p.kind==='wind'){
  if(!p.f){$('guideHint').textContent='Sin posición confirmada para esta nota.';return}
  diagram.innerHTML=renderFingering(p.layout,p.f,{title:false,twoTone:'hand',hints:true});
  $('guideHint').textContent=p.source==='general'?'Digitación habitual':p.custom?'Posición de esta partitura':s.instrument==='recorder'?'Flauta dulce soprano · barroca':s.instrument==='oboe'?'Oboe · sistema conservatorio':s.instrument==='ocarina'?'Ocarina alto Do · 12 agujeros · referencia STL':s.instrument==='french-horn'?'Trompa simple en Fa · Yamaha':s.instrument==='tuba'?'Tuba Si♭ · cuatro válvulas no compensada · Yamaha':'Digitación de referencia';
 }else if(p.kind==='strings'){
  if(!p.p){$('guideHint').textContent='Fuera de las posiciones básicas.';return}
  diagram.innerHTML=stringsSvg(s.instrument,p.p);
  $('guideHint').textContent='Cuerda '+p.p.string+' · '+(s.instrument==='guitar'?'traste '+p.p.fret:'dedo '+finger(s.instrument,p.p.fret))+(p.source==='general'?' · Habitual':'');
 }else{diagram.innerHTML=malletSvg(target.midi);$('guideHint').textContent='Lámina de referencia'}
 }catch(e){$('guideHint').textContent='Posición no disponible';console.warn(e)}
}
// Work with the written notes of the selected part (including notes outside
// a practice segment). Keep the established storage keys so earlier edits
// remain available and no score bytes or assessment data are changed.
export function editorNotes(s){
 const notes=typeof s.editorNotes==='function'?s.editorNotes():s.editorNotes||s.allNotes||[],seen=new Set();
 return notes.filter(n=>Number.isFinite(n.beat)&&Number.isInteger(n.midi)&&n.midi>=0&&n.midi<128)
  .sort((a,b)=>a.beat-b.beat||a.midi-b.midi).filter(n=>{const k=noteKey(s,n);if(seen.has(k))return false;seen.add(k);return true});
}
export function scopedPositions(s,n,saved,value,all=false,reset=false){
 const next={...saved};
 for(const note of all?editorNotes(s).filter(q=>q.midi===n.midi):[n]){
  const k=noteKey(s,note);if(reset)delete next[k];else next[k]=value;
 }
 return next;
}
const stateFields=['down','half','quarter','threeQuarter','ring','optional','trill','absent','highlight'];
function copyFingering(f){
 const copy={...(f||{})};for(const field of stateFields)copy[field]=Array.isArray(f?.[field])?[...f[field]]:[];
 copy.states=f?.states&&typeof f.states==='object'?{...f.states}:{};delete copy.alternates;return copy;
}
export function toggleWindKey(layout,f,id,{slide=false}={}){
 const key=layout.keys.find(k=>k.id===id);if(!key||key.hint||key.group==='body'||key.group==='mech')return copyFingering(f);
 const next=copyFingering(f);
 const ids=slide?layout.keys.filter(k=>/^pos\d+$/.test(k.id)).map(k=>k.id):[id];
 const old=next.states[id]||([...stateFields].reverse().find(field=>next[field].includes(id))==='down'?'closed':'open');
 for(const k of ids){for(const field of stateFields)next[field]=next[field].filter(x=>x!==k);delete next.states[k]}
 if(slide||old!=='closed'){next.down.push(id);next.states[id]='closed'}
 else next.states[id]='open';
 return next;
}
function control(tag,text,cls=''){
 const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;
 if(tag==='button')e.type='button';return e;
}
const keyLabel=k=>(k.label||k.id).replace(/Register key/g,'Llave de registro').replace(/Thumb hole/g,'Orificio del pulgar').replace(/thumb/g,'pulgar').replace(/Left/g,'Izquierda').replace(/Right/g,'Derecha').replace(/LH/g,'MI').replace(/RH/g,'MD').replace(/Trill/g,'Trino').replace(/Valve/g,'Pistón').replace(/key/g,'llave').replace(/Slide position/g,'Posición de vara');
let editSession=null;
function initialGuideZoom(instrument){
 // Preserve a whole-diagram view on tablets and for string instruments.
 // In the short phone layout the drawing starts larger, with separate pan.
 if(!windMap[instrument]||instrument==='trombone')return 100;
 return matchMedia('(orientation:landscape) and (max-height:540px)').matches?150:100;
}
function centerGuideZoom(diagram){
 // Positive overflow is scrollable on both sides of the initial centre.
 // When one axis fits, auto margins in CSS keep that axis centered.
 diagram.scrollLeft=Math.max(0,(diagram.scrollWidth-diagram.clientWidth)/2);
 diagram.scrollTop=Math.max(0,(diagram.scrollHeight-diagram.clientHeight)/2);
}
function guideZoomControls(diagram){
 const row=control('div','','guide-editor-zoom'), caption=control('span','Zoom'),minus=control('button','−','button plain'),plus=control('button','+','button plain'),slider=control('input'),fit=control('button','Ajustar','button plain'),out=control('output');
 minus.setAttribute('aria-label','Reducir diagrama');plus.setAttribute('aria-label','Ampliar diagrama');fit.setAttribute('aria-label','Restablecer zoom del diagrama');slider.type='range';slider.min='100';slider.max='300';slider.step='10';slider.setAttribute('aria-label','Zoom del diagrama');
 function set(value){const v=Math.round(Math.max(100,Math.min(300,Number(value)||100))/10)*10;editSession.zoom=v;slider.value=String(v);out.textContent=v+'%';diagram.style.setProperty('--guide-zoom',v+'%');diagram.classList.toggle('guide-zoomed',v>100);minus.disabled=v===100;plus.disabled=v===300;centerGuideZoom(diagram);if(!diagram.isConnected||!diagram.querySelector('svg'))requestAnimationFrame(()=>{if(diagram.isConnected)centerGuideZoom(diagram)});}
 row.append(caption,minus,slider,plus,out,fit);minus.onclick=()=>set(editSession.zoom-20);plus.onclick=()=>set(editSession.zoom+20);slider.oninput=()=>set(slider.value);fit.onclick=()=>set(100);set(editSession.zoom||100);
 let pinch=null;const distance=t=>Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY);
 diagram.addEventListener('touchstart',e=>{if(e.touches.length!==2)return;pinch={d:distance(e.touches),zoom:editSession.zoom};if(e.cancelable)e.preventDefault()},{passive:false});
 diagram.addEventListener('touchmove',e=>{if(!pinch||e.touches.length!==2)return;if(e.cancelable)e.preventDefault();set(pinch.zoom*distance(e.touches)/Math.max(1,pinch.d));},{passive:false});
 for(const type of ['touchend','touchcancel'])diagram.addEventListener(type,()=>{pinch=null});
 return row;
}
function noteDescription(s,n){
 const abs=n.beat+s.offset,starts=s.measureStarts||[];
 let measure=null;for(let i=0;i<starts.length;i++){if(starts[i]<=abs+1e-5)measure=i+1;else break}
 if(measure===null&&s.measureLength>0)measure=Math.floor(Math.max(0,abs)/s.measureLength)+1;
 const pitch=label(n)+' '+(globalThis.PracticaPitchLabels?.octave(n.midi)??Math.floor(n.midi/12)-2);
 return {pitch,measure,text:measure?pitch+' · Compás '+measure:pitch+' · Pulso '+(abs+1).toFixed(2)};
}
export function isolatedNoteSvg(instrument,midi){
 // Represent an isolated written pitch, not a composed musical example.
 const pc=midi%12,steps=[0,0,1,2,2,3,3,4,5,5,6,6],octave=Math.floor(midi/12)-1,step=octave*7+steps[pc],bass=['cello','trombone','tuba'].includes(instrument),bottom=bass?2*7+4:4*7+2;
 const delta=step-bottom,space=7,top=40,bottomY=top+4*space*2,y=bottomY-delta*space,lo=Math.min(0,y-18),hi=Math.max(120,y+18),accidental=[1,6].includes(pc)?'♯':[3,8,10].includes(pc)?'♭':'';
 let inner='';for(let i=0;i<5;i++){const sy=top+i*space*2;inner+='<path d="M16 '+sy+'H164" stroke="#344357" stroke-width="1"/>'}
 for(let led=delta<0?-2:10;delta<0?led>=delta:led<=delta;led+=delta<0?-2:2){const ly=bottomY-led*space;inner+='<path d="M99 '+ly+'H127" stroke="#344357" stroke-width="1.3"/>'}
 inner+='<text x="24" y="'+(bass?top+33:bottomY-5)+'" font-family="Noto Music,Apple Symbols,serif" font-size="42" fill="#344357">'+(bass?'𝄢':'𝄞')+'</text>'+(accidental?'<text x="87" y="'+(y+6)+'" font-size="20" fill="#344357">'+accidental+'</text>':'')+'<ellipse cx="113" cy="'+y+'" rx="8" ry="5" transform="rotate(-20 113 '+y+')" fill="#286ab0"/>';
 const stemUp=delta<4;inner+='<path d="M'+(stemUp?120:106)+' '+y+'V'+(y+(stemUp?-25:25))+'" stroke="#286ab0" stroke-width="1.5"/>';
 return '<svg viewBox="0 '+lo+' 180 '+(hi-lo)+'" role="img" aria-label="'+label({midi})+' '+(globalThis.PracticaPitchLabels?.written(octave)??octave-1)+', '+(bass?'clave de fa':'clave de sol')+'">'+inner+'</svg>';
}
function editPreview(){
 if(!editSession)return;
 const {s,notes,index}=editSession,n=notes[index],host=$('guideEditScore'),info=noteDescription(s,n);
 host.replaceChildren();
 if(s.general){host.innerHTML=isolatedNoteSvg(s.instrument,n.midi);$('guideEditNoteInfo').textContent=info.pitch+' · '+(Object.hasOwn(editSession.general,n.midi)?'Habitual personalizada':'Referencia');return}
 const result=window.PracticaFingeringBridge?.fragment?.(host,n.beat+s.offset,n.midi,notes.map((q,i)=>({beat:q.beat+s.offset,midi:q.midi,index:i})),i=>selectEditorNote(i));
 $('guideEditNoteInfo').textContent=info.pitch+' · '+(result?.measure?'Compás '+result.measure:info.measure?'Compás '+info.measure:'Pulso '+(n.beat+s.offset+1).toFixed(2));
 if(!result?.rendered)host.textContent='Vista de partitura no disponible para esta nota. Usa las flechas o el selector.';
}
function selectEditorNote(index){
 if(!editSession||!Number.isInteger(index)||index<0||index>=editSession.notes.length)return;
 if(editSession.dirty&&index!==editSession.index){$('guideEditMessage').textContent='Guarda o descarta los cambios antes de seleccionar otra nota.';return}
 editSession.index=index;editSession.saved=read(editSession.s);editSession.general=generalRead(editSession.s);editSession.draft=null;editSession.dirty=false;renderEditor();
}
function renderEditor(){
 const {s,notes,index,saved,general}=editSession,n=notes[index],p=position(s,n,saved,general),field=$('guideEditFields');field.replaceChildren();
 const dialog=$('guideEditDialog');dialog.classList.toggle('guide-default-editor',!!s.general);
 $('guideEditTitle').textContent=s.general?'Digitaciones del instrumento':'Editar digitación';
 $('guideEditOverline').textContent=s.general?(s.instrumentName||'INSTRUMENTO')+' · POSICIÓN HABITUAL':'POSICIONES · PARTITURA';
 $('guideEditScope').hidden=!!s.general;$('guideEditNote').textContent=s.general?'Esta posición se usa en todas las partituras de tu instrumento. Las excepciones de cada partitura conservan prioridad.':'Afecta únicamente a las posiciones de esta partitura, sin cambiar sus notas ni el archivo original.';
 $('guideEditReset').textContent=s.general?'Restaurar posición estándar':Object.hasOwn(general,canonicalWindPitch(s.instrument,n.midi,s.transpose))?'Usar posición habitual':'Restablecer referencia';
 $('guideEditSave').textContent=s.general?'Guardar posición habitual':'Guardar digitación';
 $('guideEditMessage').textContent='';
 $('guideEditPrev').disabled=index===0;$('guideEditNext').disabled=index===notes.length-1;
 const occurrence=$('guideEditOccurrence');occurrence.replaceChildren();
 occurrence.setAttribute('aria-label',s.general?'Nota del instrumento':'Nota de la partitura');
 notes.forEach((v,i)=>occurrence.add(new Option(s.general?noteDescription(s,v).pitch+(Object.hasOwn(general,v.midi)?' · Personalizada':''):(i+1)+' · '+noteDescription(s,v).text,String(i),false,i===index)));
 occurrence.onchange=()=>{const wanted=Number(occurrence.value);selectEditorNote(wanted);occurrence.value=String(editSession.index)};
 $('guideEditPrev').onclick=()=>selectEditorNote(index-1);$('guideEditNext').onclick=()=>selectEditorNote(index+1);
 $('guideEditCount').textContent=(index+1)+' de '+notes.length;
 const same=notes.filter(v=>v.midi===n.midi).length;
 $('guideEditAllLabel').textContent='Todas las notas iguales de esta partitura ('+same+')';
 $('guideEditAll').disabled=same===1;if(same===1)$('guideEditOne').checked=true;
 $('guideEditReset').disabled=!!s.general&&!Object.hasOwn(general,canonicalWindPitch(s.instrument,n.midi,s.transpose))&&!editSession.dirty;
 editPreview();
 const diagram=control('div','','guide-editor-diagram');diagram.setAttribute('aria-label','Gráfico interactivo de digitación');
 const zoom=guideZoomControls(diagram);
 const message=$('guideEditMessage'),variant=control('select');variant.setAttribute('aria-label','Digitación de referencia o alternativa');
 const updateDirty=()=>{editSession.dirty=true;$('guideEditDiscard').hidden=false;if(s.general)$('guideEditReset').disabled=false;message.textContent='Cambios sin guardar.'};
 $('guideEditDiscard').hidden=true;$('guideEditDiscard').onclick=()=>{editSession.dirty=false;editSession.draft=null;renderEditor()};
 function finish(value,reset){
  if(s.general){
   const context=window.PracticaFingeringBridge?.generalContext?.();
   if(!context||context.profileId!==s.profileId||context.instrument!==s.instrument||context.editingLocked){message.textContent='El usuario o instrumento ya no está disponible.';return}
   const clean=reset?null:p.kind==='wind'?cleanWindPosition(p.layout,value):p.a.find(x=>x.string===value?.string&&x.fret===value?.fret);
   if(!reset&&!clean){message.textContent='No se pudo validar la posición.';return}
   const next=editGeneralPosition(generalRead(s),{...n,midi:canonicalWindPitch(s.instrument,n.midi,s.transpose)},clean,reset);
   if(!generalWrite(s,next)){message.textContent='No se pudo guardar en el dispositivo.';return}
   editSession.general=next;editSession.dirty=false;editSession.draft=null;last='';refresh(current);renderEditor();
   message.textContent=reset?'Posición estándar restaurada.':'Posición habitual guardada.';return;
  }
  if(current?.editingLocked||current?.pieceId!==s.pieceId||current?.part!==s.part){message.textContent='Detén la práctica antes de guardar.';return}
  // Read again to avoid overwriting visibility or edits from another session.
  const next=scopedPositions(s,n,read(s),value,$('guideEditAll').checked,reset);
  if(!write(s,next)){message.textContent='No se pudo guardar en el dispositivo.';return}
  editSession.saved=next;editSession.general=generalRead(s);editSession.dirty=false;editSession.draft=null;last='';refresh(current);renderEditor();
  message.textContent=reset?'Se vuelve a usar la digitación habitual o de referencia.':'Digitación guardada.';
 }
 $('guideEditReset').onclick=()=>finish(null,true);$('guideEditSave').disabled=false;
 if(p.kind==='wind'){
  const variants=p.alternates||[];
  variants.forEach((v,i)=>variant.add(new Option(i?'Alternativa '+i:'Referencia',String(i))));
  const customOption=new Option('Personalizada','custom');variant.add(customOption);
  variant.value=p.custom||!variants.length?'custom':'0';
  if(!editSession.draft)editSession.draft=copyFingering(p.f);
  const hint=control('p',s.instrument==='trombone'?'Toca una posición de la vara.':!variants.length?'Sin referencia confirmada. Puedes elegir una digitación propia.':'Toca las llaves o agujeros para marcar y desmarcar.', 'guide-editor-instruction');
  const legend=control('p','Azul: mano izquierda · Verde: mano derecha','guide-editor-legend');
  field.append(variant,hint,zoom,diagram);if(s.instrument!=='trombone')field.append(legend);
  const slides=control('div','','guide-editor-slides');if(s.instrument==='trombone')field.append(slides);
  const keyList=control('details','','guide-key-list'), keyListGrid=control('div','','guide-key-list-grid');
  keyList.append(control('summary','Llaves y agujeros · botones grandes'),keyListGrid);
  keyList.open=!!editSession.listOpen;keyList.ontoggle=()=>{if(editSession)editSession.listOpen=keyList.open};
  if(s.instrument!=='trombone')field.append(keyList);
  function paintWind(focusId){
   const f=editSession.draft,slide=s.instrument==='trombone';
   keyListGrid.replaceChildren();
   // Show all slide positions while editing, even if the original renderer
   // draws absent positions only faintly. A single slide position is active.
   const layout=p.layout;
   diagram.innerHTML=renderFingering(layout,f,{title:false,twoTone:'hand',hints:true});
   const svg=diagram.querySelector('svg');svg.setAttribute('role','group');svg.setAttribute('aria-label','Llaves y agujeros');
   // The vendor's data-key is the source of truth; no hard-coded geometry.
   for(const g of svg.querySelectorAll('.fc-key[data-key]')){
    const k=layout.keys.find(k=>k.id===g.dataset.key);if(!k||k.hint||k.group==='body'||k.group==='mech'||g.dataset.state==='na'||slide)continue;
    g.classList.add('guide-editable-key');g.setAttribute('role','button');g.setAttribute('tabindex','0');
    // Safari doesn't implement SVG pointer-events:bounding-box reliably.
    // A transparent rect lets the user tap the centre of uncovered holes.
    try{const b=g.getBBox();if(b.width>0&&b.height>0){const box=document.createElementNS('http://www.w3.org/2000/svg','rect');box.setAttribute('x',String(b.x));box.setAttribute('y',String(b.y));box.setAttribute('width',String(b.width));box.setAttribute('height',String(b.height));box.setAttribute('fill','transparent');box.setAttribute('pointer-events','all');box.setAttribute('aria-hidden','true');g.append(box)}}catch{}
    g.setAttribute('aria-label',keyLabel(k));g.setAttribute('aria-pressed',String(g.dataset.state==='closed'||g.dataset.state==='highlight'));
    const touch=()=>{editSession.draft=toggleWindKey(layout,f,k.id,{slide});variant.value='custom';updateDirty();paintWind(k.id)};
    g.addEventListener('click',touch);
    const listButton=control('button',keyLabel(k),'button plain');listButton.dataset.key=k.id;
    listButton.setAttribute('aria-pressed',g.getAttribute('aria-pressed'));
    listButton.onclick=()=>{editSession.draft=toggleWindKey(layout,f,k.id,{slide});variant.value='custom';updateDirty();paintWind();[...keyListGrid.querySelectorAll('button')].find(x=>x.dataset.key===k.id)?.focus({preventScroll:true})};
    keyListGrid.append(listButton);
    g.addEventListener('keydown',e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();touch();diagram.querySelectorAll('.guide-editable-key').forEach(x=>{if(x.dataset.key===k.id)x.focus({preventScroll:true})})}});
   }
   if(slide){
    slides.replaceChildren();for(const k of layout.keys.filter(k=>/^pos\d+$/.test(k.id))){
     const btn=control('button',String(k.id.slice(3)),'button');btn.setAttribute('aria-label',keyLabel(k));
     const on=editSession.draft.down.includes(k.id);btn.classList.toggle('primary',on);btn.classList.toggle('plain',!on);btn.setAttribute('aria-pressed',String(on));
     btn.onclick=()=>{editSession.draft=toggleWindKey(layout,f,k.id,{slide:true});variant.value='custom';updateDirty();paintWind();slides.querySelectorAll('button')[Number(k.id.slice(3))-1]?.focus({preventScroll:true})};
     slides.append(btn);
    }
   }
   if(focusId&&document.activeElement?.closest?.('#guideEditDialog')&&document.activeElement!==variant)svg.querySelectorAll('.guide-editable-key').forEach(e=>{if(e.dataset.key===focusId)e.focus({preventScroll:true})});
  }
  variant.onchange=()=>{if(variant.value==='custom')return;editSession.draft=copyFingering(variants[Number(variant.value)]);updateDirty();paintWind()};
  paintWind();
  $('guideEditSave').onclick=()=>finish(editSession.draft,false);
 }else if(p.kind==='strings'){
  const options=p.a;
  const select=control('select');select.setAttribute('aria-label','Cuerda y posición');
  if(!editSession.draft)editSession.draft=p.p;
  options.forEach((v,i)=>select.add(new Option('Cuerda '+v.string+' · '+(s.instrument==='guitar'?'traste '+v.fret:'dedo '+finger(s.instrument,v.fret))+' · '+(v.fret===0?'al aire':'posición '+v.fret),String(i),false,v.string===p.p?.string&&v.fret===p.p?.fret)));
  field.append(control('p','Selecciona una de las posiciones posibles para esta altura.','guide-editor-instruction'),select,zoom,diagram);
  function paintStrings(){
   const selected=editSession.draft;
   if(!selected){diagram.textContent='No hay posiciones de referencia para esta nota.';$('guideEditSave').disabled=true;return}
   // All available string/fret alternatives are clickable. The SVG uses a
   // fixed register covering every option and avoids drawing impossible notes.
   diagram.classList.add('guide-editor-strings');diagram.innerHTML=interactiveStringsSvg(s.instrument,options,selected);
   requestAnimationFrame(()=>{const active=diagram.querySelector('[aria-pressed="true"]');if(active?.isConnected){const r=active.getBoundingClientRect(),host=diagram.getBoundingClientRect();diagram.scrollTop+=r.top+r.height/2-host.top-host.height/2}});
   for(const g of diagram.querySelectorAll('[data-position]')){
    const i=Number(g.dataset.position);const choose=()=>{editSession.draft=options[i];select.value=String(i);updateDirty();paintStrings()};
    g.addEventListener('click',choose);g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose()}});
   }
  }
  select.onchange=()=>{editSession.draft=options[Number(select.value)];updateDirty();paintStrings()};paintStrings();
  $('guideEditSave').onclick=()=>{if(editSession.draft)finish(editSession.draft,false)};
 }else{return}
}
function interactiveStringsSvg(inst,options,chosen){
 const count=strings[inst].length,w=250,max=Math.max(5,...options.map(v=>v.fret)),row=26,h=36+row*max;
 let inner='<rect x="22" y="24" width="206" height="'+(row*max)+'" rx="8" fill="#e9e3da"/>';
 for(let i=0;i<=max;i++){const y=24+i*row;inner+='<path d="M22 '+y+'H228" stroke="#998d7c" stroke-width="'+(i===0?2.5:1)+'"/>';if(i>0)inner+='<text x="12" y="'+(y-row/2+4)+'" font-size="9" text-anchor="middle" fill="#46546a">'+i+'</text>'}
 for(let i=0;i<count;i++){const x=28+i*194/(count-1);inner+='<path d="M'+x+' 24V'+(24+row*max)+'" stroke="#596578" stroke-width="'+(1+i*.25)+'"/><text x="'+x+'" y="8" text-anchor="middle" fill="#46546a" font-size="10">'+(i+1)+'</text>'}
 for(const [i,p] of options.entries()){
  const x=28+(p.string-1)*194/(count-1),y=p.fret===0?17:24+(p.fret-.5)*row,on=chosen.string===p.string&&chosen.fret===p.fret;
  inner+='<g class="guide-editable-key" data-position="'+i+'" role="button" tabindex="0" aria-label="Cuerda '+p.string+', '+(inst==='guitar'?'traste ':'posición ')+p.fret+'" aria-pressed="'+on+'"><circle cx="'+x+'" cy="'+y+'" r="11" fill="'+(on?'#286ab0':'white')+'" stroke="#286ab0" stroke-width="1.5"/><text x="'+x+'" y="'+(y+3.4)+'" font-size="10" text-anchor="middle" fill="'+(on?'white':'#286ab0')+'">'+(inst==='guitar'?p.fret:finger(inst,p.fret)??'')+'</text></g>';
 }
 return '<svg viewBox="0 0 '+w+' '+h+'" xmlns="http://www.w3.org/2000/svg" role="group" aria-label="Cuerdas y posiciones">'+inner+'</svg>';
}
function edit(choice){
 const s=current;if(!s||s.editingLocked||!s.pieceId||['xylophone','marimba','piano'].includes(s.instrument))return;
 const notes=editorNotes(s),n=choice?.midi!=null?choice:s.notes[0]||notes[0];if(!n||!notes.length)return;
 const index=notes.findIndex(v=>Math.abs(v.beat-n.beat)<1e-5&&v.midi===n.midi);
 editSession={s,notes,index:Math.max(0,index),saved:read(s),general:generalRead(s),draft:null,dirty:false,zoom:initialGuideZoom(s.instrument)};
 $('guideEditOne').checked=true;
 renderEditor();if(!$('guideEditDialog').open)$('guideEditDialog').showModal();
 requestAnimationFrame(editPreview);
}
function openDefaults(){
 const context=window.PracticaFingeringBridge?.generalContext?.();if(!context||!context.profileId||context.editingLocked||!supportsDefaults(context.instrument))return;
 const s={...context,general:true,offset:0},notes=generalNotes(s);if(!notes.length)return;
 const target=notes.findIndex(n=>n.midi===60);
 editSession={s,notes,index:Math.max(0,target),saved:{},general:generalRead(s),draft:null,dirty:false,zoom:initialGuideZoom(s.instrument)};
 renderEditor();if(!$('guideEditDialog').open)$('guideEditDialog').showModal();
}
function syncGeneralSettings(){const s=window.PracticaFingeringBridge?.generalContext?.();$('settingsGeneralPositions').hidden=!s?.profileId||!supportsDefaults(s.instrument);}
function mount(){
 $('settingsGeneralPositionsOpen').onclick=openDefaults;
 $('micSettingsOpen').addEventListener('click',syncGeneralSettings);syncGeneralSettings();
 $('instrumentPositionsToggle').onclick=()=>{if(!current)return;const s=read(current);s.visible=!visible;write(current,s);last='';refresh(current);requestAnimationFrame(()=>dispatchEvent(new Event('resize')))};
 $('guideEdit').onclick=edit;
 const dialog=$('guideEditDialog');
 dialog.addEventListener('close',()=>{editSession=null});
 dialog.addEventListener('cancel',e=>{if(editSession?.dirty){e.preventDefault();$('guideEditMessage').textContent='Guarda o descarta los cambios antes de cerrar.'}});
 $('guideEditCancel').onclick=()=>{if(editSession?.dirty){$('guideEditMessage').textContent='Guarda o descarta los cambios antes de cerrar.';return}dialog.close()};
 // An actual notehead may also be selected directly from the stopped score.
 for(const id of ['engravedImage','engravedVertical'])$(id).addEventListener('click',e=>{
  if(!visible||!current||current.editingLocked||e.defaultPrevented)return;
  const hit=window.PracticaFingeringBridge?.hit?.(e.target);
  if(!hit)return;const n=editorNotes(current).find(n=>Math.abs(n.beat+current.offset-hit.beat)<1e-5&&n.midi===hit.midi);
  if(n)edit(n);
 });
 $('guideClose').onclick=()=>$('instrumentPositionsToggle').click();
 refresh(window.PracticaFingeringBridge?.state());
}
window.PracticaFingeringGuide={update:refresh,position,stringPositions,refreshPreview:editPreview,openDefaults,syncGeneralSettings};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else mount();
let tabSignature='';
function drawTab(s){
 const el=$('guitarTab'),on=s?.page==='practice'&&s.instrument==='guitar'&&s.tab;
 el.hidden=!on;document.body.classList.toggle('guitar-tab-visible',!!on);
 if(!on)return;
 const w=el.clientWidth||320,h=el.clientHeight||156,head=Math.min(66,w*.19),spacing=Math.max(16,Math.min(25,(h-18)/6)),top=(h-spacing*5)/2,scale=Math.max(45,Math.min(105,w/5));
 const cursor=head,beat=s.beat,stored=read(s),general=generalRead(s);
 const noteMarkup=[];
 for(const n of s.allNotes){
  if(n.beat<beat-.30||n.beat>beat+(w-head)/scale+1)continue;
  const p=position(s,n,stored,general).p;if(!p)continue;
  const x=cursor+(n.beat-beat)*scale,y=top+(p.string-1)*spacing;
  if(x<30||x>w-12)continue;const assessment=s.assessmentAt?.(n.beat),color=({hit:'#077b55',miss:'#bb2c42',corrected:'#b6500a',timing:'#965500'})[assessment]||(Math.abs(n.beat-beat)<.035?'#2369b2':'#172435');
  noteMarkup.push('<rect x="'+(x-10)+'" y="'+(y-10)+'" width="20" height="20" rx="4" fill="white"/><text x="'+x+'" y="'+(y+5)+'" text-anchor="middle" fill="'+color+'" font-size="16" font-weight="650">'+p.fret+'</text>');
 }
 const svg='<svg viewBox="0 0 '+w+' '+h+'" width="'+w+'" height="'+h+'" role="img" aria-label="Tablatura de guitarra">'+['Mi','Si','Sol','Re','La','Mi'].map((name,i)=>'<path d="M22 '+(top+i*spacing)+'H'+w+'" stroke="#8e98a3"/><text x="3" y="'+(top+i*spacing+4)+'" fill="#4a586d" font-size="10">'+name+'</text>').join('')+'<path d="M'+cursor+' '+(top-12)+'V'+(top+5*spacing+12)+'" stroke="#286ab0" stroke-width="2"/>'+noteMarkup.join('')+'</svg>';
 if(svg!==tabSignature){tabSignature=svg;el.innerHTML=svg}
}
const oldRefresh=window.PracticaFingeringGuide.update;
window.PracticaFingeringGuide.update=s=>{oldRefresh(s);drawTab(s)};

if(typeof ResizeObserver==='function'){const observer=new ResizeObserver(()=>window.PracticaFingeringGuide.update(window.PracticaFingeringBridge?.state()));observer.observe($('guitarTab'));}
