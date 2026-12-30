/* Pulso: editor monofónico de revisión. No sube imágenes ni partituras. */
(function(){
'use strict';
const STEPS=['C','D','E','F','G','A','B'], ES=['Do','Re','Mi','Fa','Sol','La','Si'];
const DURS=[
 ['whole',0,4,'Redonda'],['half',1,3,'Blanca con puntillo'],['half',0,2,'Blanca'],
 ['quarter',1,1.5,'Negra con puntillo'],['quarter',0,1,'Negra'],
 ['eighth',1,.75,'Corchea con puntillo'],['eighth',0,.5,'Corchea'],
 ['16th',1,.375,'Semicorchea con puntillo'],['16th',0,.25,'Semicorchea'],
 ['32nd',1,.1875,'Fusa con puntillo'],['32nd',0,.125,'Fusa'],['64th',0,.0625,'Semifusa']
];
const ART=[['','Sin marca'],['staccato','Picado · staccato'],['tenuto','Tenuto'],['accent','Acento'],['strong-accent','Marcato']];
const DYN=['','pp','p','mp','mf','f','ff'];
const ACCS=['𝄫','♭','♮','♯','𝄪'], ACC_XML=['flat-flat','flat','natural','sharp','double-sharp'];
const NOTE_ORDER='grace cue chord pitch unpitched rest duration tie instrument footnote level voice type dot accidental time-modification stem notehead notehead-text staff beam notations lyric play listen'.split(' ');
const SVG='http://www.w3.org/2000/svg';
const EPS=1e-5;
const elem=(n,tag)=>[...n?.children||[]].find(c=>c.localName===tag);
const elems=(n,tag)=>[...n?.children||[]].filter(c=>c.localName===tag);
const str=(n,k,fb='')=>elem(n,k)?.textContent?.trim()||fb;
const num=(n,k,fb=0)=>Number(str(n,k,fb));
const wrap=(n,o)=>((n%o)+o)%o;
const eq=(a,b)=>Math.abs(a-b)<EPS;
const keyAlter=(fifths,s)=>fifths>0?( ['F','C','G','D','A','E','B'].slice(0,fifths).includes(s)?1:0 ):fifths<0?( ['B','E','A','D','G','C','F'].slice(0,-fifths).includes(s)?-1:0 ):0;
function make(n,k,text){
 const a=n.ownerDocument.createElementNS(n.namespaceURI,k);
 if(text!=null)a.textContent=String(text);return a;
}
function add(n,k,text){
 const a=make(n,k,text);
 if(n.localName==='note'){
  const i=NOTE_ORDER.indexOf(k);
  if(i>=0){n.insertBefore(a,[...n.children].find(c=>NOTE_ORDER.indexOf(c.localName)>i)||null);return a}
 }
 n.appendChild(a);return a;
}
function put(n,k,v){const el=elem(n,k);if(el){el.textContent=String(v);return el}return add(n,k,v)}
function parse(xml){
 if(typeof xml!=='string'||!xml.length||xml.length>12*1024*1024)throw Error('El archivo MusicXML está vacío o supera 12 MB.');
 if(/<!ENTITY\s/i.test(xml))throw Error('El archivo MusicXML contiene entidades no admitidas.');
 const doc=new DOMParser().parseFromString(xml,'application/xml'), r=doc.documentElement;
 if(r?.localName!=='score-partwise'||doc.querySelector('parsererror'))throw Error('El editor necesita MusicXML válido, en formato score-partwise.');
 const parts=elems(r,'part'), ms=elems(parts[0],'measure');
 if(parts.length!==1||!ms.length)throw Error('El editor necesita una partitura con un solo instrumento.');
 if(ms.length>160)throw Error('El editor admite hasta 160 compases; importa un fragmento.');
 const p=parts[0], voices=new Set(), staffs=new Set();
 for(const m of ms){
  if(elems(m,'backup').length||m.querySelector('note > chord, note > unpitched'))
   throw Error('Este editor es para una voz sin acordes ni alturas indeterminadas.');
  if(elems(m,'attributes').some(a=>num(a,'staves',1)>1))throw Error('El editor monofónico solo admite un pentagrama por sistema.');
  for(const n of elems(m,'note')){
   voices.add(str(n,'voice','1'));staffs.add(str(n,'staff','1'));
  }
 }
 if(voices.size>1||staffs.size>1)throw Error('El editor monofónico solo admite una voz. Se conserva el original.');
 // Expand exact time units if needed: ordinary imports often have divisions=1,
 // which still have to support changing a quarter to an eighth in the editor.
 const first=ms[0], attr=elems(first,'attributes')[0];
 const explicit=attr&&elem(attr,'divisions');
 if(!explicit){
  const init=attr||make(first,'attributes');
  if(!attr)first.insertBefore(init,first.firstElementChild);
  const el=make(init,'divisions',1);
  init.insertBefore(el,[...init.children].find(x=>!['footnote','level'].includes(x.localName))||null);
 }
 const ds=ms.flatMap(x=>elems(x,'attributes').flatMap(a=>elems(a,'divisions').map(z=>Number(z.textContent)))).filter(d=>Number.isSafeInteger(d)&&d>0);
 let factor=1;while(ds.some(d=>(d*factor)%16!==0))factor*=2;
 const scale=x=>{const v=Number(x.textContent);if(Number.isFinite(v)&&factor!==1)x.textContent=String(v*factor)};
 for(const m of ms)for(const child of m.children){
  if(child.localName==='attributes')elems(child,'divisions').forEach(scale);
  if(['note','forward','backup','figured-bass'].includes(child.localName))elems(child,'duration').forEach(scale);
  if(['direction','harmony','listening','sound'].includes(child.localName))elems(child,'offset').forEach(scale);
  if(child.localName==='note')for(const k of ['attack','release']){
   const v=child.getAttribute(k);if(v!=null&&v.trim()&&Number.isFinite(Number(v)))child.setAttribute(k,String(Number(v)*factor));
  }
 }
 const cache=new Map();
 return {doc,part:p,measures:ms,measure(i){if(!cache.has(i))cache.set(i,inspect(ms,i));return cache.get(i)},clear(){cache.clear()}};
}
function inspect(ms,index){
 let div=1,numer=4,denom=4,fifths=0,sign='G',line=2;
 let mixed=false,unsupportedTime=false,free=false;
 let ticks=0, notes=[], err=[], marks=[], seen=new Map(), gap=false;
 for(let i=0;i<=index;i++){
  const m=ms[i];
  ticks=0;notes=[];err=[];marks=[];seen=new Map();gap=false;mixed=false;
  for(const c of m.children){
   if(c.localName==='attributes'){
    const d=num(c,'divisions',div);
    if(!(Number.isInteger(d)&&d>0)){err.push('Divisiones MusicXML inválidas.');continue}
    const time=elem(c,'time'),clef=elem(c,'clef'),key=elem(c,'key');
    if(time){free=!!elem(time,'senza-misura');unsupportedTime=elems(time,'beat-type').length!==1&&!free}
    const getNumer=x=>String(x).split('+').reduce((s,b)=>s+Number(b),0);
    const n=getNumer(str(time,'beats',numer)), de=num(time,'beat-type',denom), f=num(key,'fifths',fifths);
    const s=str(clef,'sign',sign), l=num(clef,'line',line);
    if(ticks>0&&(d!==div||n!==numer||de!==denom||s!==sign||l!==line||f!==fifths))mixed=true;
    div=d;
    if(!free&&(!(n>0)||!(de>0)))err.push('Indicación de compás no válida.');else{numer=n;denom=de}
    fifths=Math.max(-7,Math.min(7,Number.isFinite(f)?f:0));sign=s;line=l;
   }
   if(c.localName==='forward'){ticks+=Math.max(0,num(c,'duration',0)); gap=true}
   if(c.localName==='direction'){
    const dt=elems(c,'direction-type');
    for(const z of dt){
     const y=elem(z,'dynamics');
     if(y?.children.length)marks.push({node:c, holder:z, at:ticks+num(c,'offset',0), dynamic:y.children[0].localName});
     const w=elem(z,'wedge');
     if(w)marks.push({node:c, holder:z, at:ticks+num(c,'offset',0), wedge:w.getAttribute('type')});
    }
   }
   if(c.localName!=='note')continue;
   const pc=elem(c,'pitch'),rest=!!elem(c,'rest'),s=str(pc,'step'),oct=num(pc,'octave',4);
   const grace=!!elem(c,'grace')||!!elem(c,'cue'), ticksForNote=num(c,'duration',0), type=str(c,'type'),dots=elems(c,'dot').length;
   if(!grace&&(!(ticksForNote>0)||!Number.isInteger(ticksForNote)))err.push('Hay una nota o un silencio sin duración válida.');
   if(!rest&&(!STEPS.includes(s)||!Number.isInteger(oct)||oct<0||oct>9||!Number.isFinite(num(pc,'alter',0))))err.push('Hay una altura no válida.');
   const exp=str(c,'accidental'),alter=num(pc,'alter',0),di=STEPS.indexOf(s)+oct*7,prevAlt=seen.get(di)??keyAlter(fifths,s);
   if(!rest)seen.set(di,alter);
   const notation=elems(c,'notations'),tie=!!elem(c,'tie')||notation.some(x=>elem(x,'tied')),tuplet=!!elem(c,'time-modification')||notation.some(x=>elem(x,'tuplet'));
   const known=DURS.find(q=>q[0]===type&&q[1]===dots);
   notes.push({node:c,at:ticks,ticks:ticksForNote,di,alter,accidental:exp||(!rest&&alter!==prevAlt?ACC_XML[alter+2]||'other':''),rest,grace,tie,tuplet,type,dots,known,arts:notation.flatMap(x=>elems(x,'articulations').flatMap(y=>[...y.children].map(z=>z.localName))),slurs:notation.flatMap(x=>elems(x,'slur').map(y=>({type:y.getAttribute('type'),id:y.getAttribute('number')||'1'})))});
   if(!grace)ticks+=Number.isFinite(ticksForNote)?Math.max(0,ticksForNote):0;
  }
 }
 const m=ms[index], expected=numer*4*div/denom, total=ticks;
 const partial=index===0&&(m.getAttribute('implicit')==='yes'||m.getAttribute('data-pulso-partial')==='yes');
 if(!['G','F','C'].includes(sign)||!Number.isInteger(line)||line<1||line>5)err.push('La clave no se puede editar en esta vista.');
 if(mixed)err.push('Hay un cambio interno de clave, compás, armadura o divisiones. Corrígelo en MuseScore.');
 if(free||unsupportedTime)err.push('El compás libre o combinado necesita revisión en MuseScore.');
 if(!notes.length)err.push('No hay notas ni silencios en este compás.');
 if(!free&&!unsupportedTime&&!mixed){
  if(total>expected+EPS)err.push('Sobran '+formatCount((total-expected)/div)+' tiempos de negra.');
  if(total<expected-EPS&&!partial)err.push('Faltan '+formatCount((expected-total)/div)+' tiempos de negra.');
 }
 return {node:m,index,number:m.getAttribute('number')||String(index+1),div,numer,denom,fifths,sign,line,total,expected,partial,notes,errors:[...new Set(err)],marks,gap,break:elems(m,'print').some(x=>x.getAttribute('new-page')==='yes')};
}
function effectivePitch(di,fifths){
 return keyAlter(fifths,STEPS[wrap(di,7)]);
}
function pitch(n,di,alter,{explicit=false}={}){
 if(!n||!Number.isInteger(di)||di<0||di>69||!Number.isInteger(alter)||alter< -2||alter>2)throw Error('Altura no válida.');
 const pc=elem(n,'pitch')||add(n,'pitch');
 elem(n,'rest')?.remove();
 const step=elem(pc,'step')||add(pc,'step'),oct=elem(pc,'octave')||add(pc,'octave');
 step.textContent=STEPS[wrap(di,7)];oct.textContent=Math.floor(di/7);
 let a=elem(pc,'alter');
 if(alter){if(!a){a=make(pc,'alter');pc.insertBefore(a,oct)} a.textContent=alter}else a?.remove();
 if(explicit)put(n,'accidental',ACC_XML[alter+2]);else elem(n,'accidental')?.remove();
 return n;
}
function makeRest(n){
 for(const k of ['pitch','accidental','stem','notehead','notehead-text','beam'])elems(n,k).forEach(x=>x.remove());
 for(const z of elems(n,'notations')){for(const k of ['articulations','slur'])elems(z,k).forEach(x=>x.remove()); prune(z)}
 add(n,'rest');return n;
}
function prune(el){if(el&&!el.children.length&&!el.textContent.trim())el.remove()}
function newDuration(el,id,div){
 const f=DURS[Number(id)],ticks=f&&f[2]*div;
 if(!f||!Number.isInteger(ticks)||ticks<1)throw Error('Esta figura no encaja en la resolución del archivo.');
 put(el,'duration',ticks);put(el,'type',f[0]);
 elems(el,'dot').forEach(x=>x.remove());if(f[1])add(el,'dot');
 elem(el,'rest')?.removeAttribute('measure');
 elems(el,'beam').forEach(x=>x.remove());return el;
}
function setArt(note,k){
 const ns=elem(note,'notations');
 for(const n of elems(note,'notations')){
  for(const a of elems(n,'articulations')){
   for(const c of [...a.children])if(ART.slice(1).some(x=>x[0]===c.localName))c.remove();
   prune(a);
  }
  if(n!==ns)prune(n);
 }
 if(k){const n=ns||add(note,'notations');add(elem(n,'articulations')||add(n,'articulations'),k)}
 else prune(ns);
}
function setDynamic(m,index,k){
 const n=m.notes[index], existing=m.marks.find(x=>x.dynamic&&eq(x.at,n.at));
 if(existing){
  const el=elem(existing.holder,'dynamics');el?.remove();elem(existing.node,'sound')?.removeAttribute('dynamics');
  if(k)add(add(existing.holder,'dynamics'),k);
  else{prune(existing.holder);if(!elems(existing.node,'direction-type').length){if(existing.node.children.length===0||[...existing.node.children].every(c=>['offset','voice','staff'].includes(c.localName)||(c.localName==='sound'&&!c.attributes.length&&!c.children.length)))existing.node.remove();else {for(const q of elems(existing.node,'sound'))existing.node.parentNode.insertBefore(q,existing.node);existing.node.remove()}}}
 }else if(k){
  const dir=make(m.node,'direction');dir.setAttribute('placement','below');
  add(add(add(dir,'direction-type'),'dynamics'),k);
  m.node.insertBefore(dir,n.node);
 }
}
const formatCount=n=>new Intl.NumberFormat('es-ES',{maximumFractionDigits:3}).format(n);
function serialize(s){
 const doc=s.doc.cloneNode(true),part=elem(doc.documentElement,'part');
 for(const m of elems(part,'measure')){
  if(m.getAttribute('data-pulso-partial')==='yes'){m.setAttribute('implicit','yes');m.removeAttribute('data-pulso-partial')}
  else if(m.getAttribute('data-pulso-partial')==='no'){m.removeAttribute('implicit');m.removeAttribute('data-pulso-partial')}
 }
 const out=new XMLSerializer().serializeToString(doc);
 return out.startsWith('<?xml')?out:'<?xml version="1.0" encoding="UTF-8"?>\n'+out;
}
function node(tag,cls,text,attrs){
 const out=document.createElement(tag);if(cls)out.className=cls;if(text!=null)out.textContent=text;
 for(const [k,v] of Object.entries(attrs||{}))out.setAttribute(k,String(v));return out;
}
function svg(tag,attrs={},text){
 const x=document.createElementNS(SVG,tag);
 for(const [k,v] of Object.entries(attrs))x.setAttribute(k,String(v));if(text!=null)x.textContent=text;return x;
}
function button(label,fn,cls=''){
 const e=node('button','pse-button '+cls,label,{type:'button'});e.onclick=fn;return e;
}
function newSelect(label,opts,val,fn){
 const l=node('label','pse-field'), title=node('span','',label), s=node('select');
 for(let o of opts){const v=node('option','',o[1],{value:o[0]});v.disabled=!!o[2];s.append(v)}
 s.value=val;s.onchange=()=>fn(s.value);l.append(title,s);return l;
}
function safeStem(s){return String(s||'Partitura').replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').trim().slice(0,90)||'Partitura'}
function download(data,name,type){
 const url=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type})),a=node('a');
 a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),20000);
}
function noteName(n){
 if(!n||n.rest)return 'Silencio';const pos=wrap(n.di,7);
 return (ES[pos]||'Nota')+({[-2]:' doble bemol',[-1]:' bemol',1:' sostenido',2:' doble sostenido'}[n.alter]||'')+' '+(globalThis.PracticaPitchLabels?.written(Math.floor(n.di/7))??Math.floor(n.di/7)-1);
}
function staffModel(m){
 const base={G:32,F:24,C:28}[m.sign]||32;
 const low=base-2*(m.line-1), diYs=m.notes.filter(n=>!n.rest).map(n=>n.di);
 const pmin=Math.max(0,Math.min(low,...diYs)-2),pmax=Math.min(69,Math.max(low+8,...diYs)+2);
 const staffStep=5, top=18, staffY=di=>top+(pmax-di)*staffStep;
 const keyWidth=Math.abs(m.fifths)*12+3;
 const b=95+keyWidth,w=Math.max(350,b+Math.max(1,m.notes.length)*46+30),h=Math.max(137,staffY(pmin)+39);
 const scale=(w-b-24)/Math.max(1,m.notes.length);
 return {low,staffStep,staffY,b,w,h,scale,keyWidth,min:pmin,max:pmax};
}
function draw(m,opts={}){
 const {low,staffStep,staffY,b,w,h,scale,keyWidth}=staffModel(m);
 const s=svg('svg',{viewBox:'0 0 '+w+' '+h,xmlns:SVG,role:opts.onSelect?'group':'img','aria-label':'Compás '+m.number,style:'width:'+w+'px;max-width:none;display:block'});
 const scoreInk='#251f32',font='Bravura, Noto Music, Apple Symbols, Segoe UI Symbol, serif';
 s.append(svg('rect',{x:0,y:0,width:w,height:h,fill:'#fff',rx:9}));
 for(let i=0;i<5;i++){const y=staffY(low+i*2);s.append(svg('line',{x1:14,x2:w-12,y1:y,y2:y,stroke:'#6f667c','stroke-width':.85}))}
 const end=staffY(low),start=staffY(low+8);
 const last=opts.last;
 s.append(svg('line',{x1:w-12,x2:w-12,y1:start,y2:end,stroke:scoreInk,'stroke-width':last?4:1.3}));
 if(last)s.append(svg('line',{x1:w-18,x2:w-18,y1:start,y2:end,stroke:scoreInk,'stroke-width':1.2}));
 const clef={G:'𝄞',F:'𝄢',C:'𝄡'}[m.sign]||'';
 s.append(svg('text',{x:20,y:staffY(low+(m.line-1)*2)+(m.sign==='G'?14:m.sign==='F'?13:11),'font-family':font,'font-size':46,fill:scoreInk},clef));
 const nominalPos=m.fifths<0?[4,7,3,6,2,5,1]:[8,5,9,6,3,7,4];
 const clefOffset=m.sign==='F'?-2:m.sign==='C'?1:0;
 for(let i=0;i<Math.abs(m.fifths);i++)s.append(svg('text',{x:57+12*i,y:staffY(low+nominalPos[i]+clefOffset)+5,'font-size':17,fill:scoreInk},m.fifths>0?'♯':'♭'));
 s.append(svg('text',{x:53+keyWidth,y:start+17,'font-size':16,'font-weight':700,'font-family':'Georgia, serif',fill:scoreInk},m.numer));
 s.append(svg('text',{x:53+keyWidth,y:start+36,'font-size':16,'font-weight':700,'font-family':'Georgia, serif',fill:scoreInk},m.denom));
 const xs=[],ys=[];
 m.notes.forEach((n,i)=>{
  const x=b+(i+.5)*scale,y=staffY(n.rest?low+4:n.di), trans=n.di<low+4;
  xs.push(x);ys.push(y);
  const selected=i===opts.selected, c=selected?'#6042be':scoreInk;
  const g=svg('g',{'data-note':i,fill:c,'aria-label':noteName(n)});
  if(opts.onSelect){
   g.style.touchAction='none';g.style.cursor=n.rest?'pointer':'ns-resize';
   g.setAttribute('tabindex','0');g.setAttribute('role','button');g.setAttribute('aria-pressed',selected?'true':'false');
   g.append(svg('rect',{x:x-scale/2+1,y:Math.max(13,y-22),width:Math.max(28,scale-2),height:44,rx:9,fill:selected?'#eee8ff':'transparent'}));
  }
  if(n.rest){
   const glyph={whole:'𝄻',half:'𝄼',quarter:'𝄽',eighth:'𝄾','16th':'𝄿','32nd':'𝅀','64th':'𝅁'}[n.type]||'𝄽';
   if(n.type==='whole'||n.type==='half')g.append(svg('rect',{x:x-5,y:n.type==='whole'?y-10:y-4,width:10,height:4,fill:c}));
   else g.append(svg('text',{x:x-7,y:y+8,'font-family':font,'font-size':23},glyph));
  } else {
   const shape=svg('g',{'data-pitch-shape':1});g.append(shape);
   for(let p=low-2;p>=n.di;p-=2)shape.append(svg('line',{x1:x-10,x2:x+10,y1:staffY(p),y2:staffY(p),stroke:c,'stroke-width':.9}));
   for(let p=low+10;p<=n.di;p+=2)shape.append(svg('line',{x1:x-10,x2:x+10,y1:staffY(p),y2:staffY(p),stroke:c,'stroke-width':.9}));
   const a=ACC_XML.indexOf(n.accidental);
   if(a>=0)shape.append(svg('text',{x:x-19,y:y+4,'font-size':15},ACCS[a]));
   const open=n.type==='whole'||n.type==='half';
   shape.append(svg('ellipse',{cx:x,cy:y,rx:n.type==='whole'?7:5.7,ry:3.7,transform:'rotate(-19 '+x+' '+y+')',fill:open?'white':c,stroke:c,'stroke-width':open?1.7:1}));
   if(n.type!=='whole'){
    const xx=x+(trans?5:-5), yy=y+(trans?-25:25);
    shape.append(svg('line',{x1:xx,x2:xx,y1:y,y2:yy,stroke:c,'stroke-width':1.25}));
    const flag={'eighth':1,'16th':2,'32nd':3,'64th':4}[n.type]||0;
    for(let i=0;i<flag;i++){const fy=yy+i*(trans?5:-5);shape.append(svg('path',{d:trans?'M'+xx+' '+fy+'q10 6 8 13q0 -5 -8 -9':'M'+xx+' '+fy+'q-10 -6 -8 -13q0 5 8 9'}))}
   }
  }
  for(let j=0;j<n.dots;j++)g.append(svg('circle',{cx:x+10+j*5,cy:y-2,r:1.5}));
  if(n.arts.includes('staccato'))g.append(svg('circle',{cx:x,cy:y+(trans?12:-12),r:1.65}));
  if(n.arts.includes('tenuto'))g.append(svg('line',{x1:x-5,x2:x+5,y1:y+11,y2:y+11,stroke:c}));
  if(n.arts.some(k=>k==='accent'||k==='strong-accent'))g.append(svg('text',{x:x-4,y:y+(trans?18:-12),'font-size':15},n.arts.includes('strong-accent')?'^':'>'));
  s.append(g);
 });
 const group=svg('g',{'pointer-events':'none',fill:'none',stroke:'#493c5c','stroke-width':1.25});
 const slurs=new Map();let tiePrev=null;
 m.notes.forEach((n,i)=>{
  if(tiePrev!=null&&i===tiePrev+1&&!n.rest&&m.notes[tiePrev].di===n.di){
   const x0=xs[tiePrev],y0=ys[tiePrev]+7,x1=xs[i],y1=ys[i]+7;
   group.append(svg('path',{d:'M'+x0+' '+y0+'Q'+(x0+x1)/2+' '+(Math.max(y0,y1)+12)+' '+x1+' '+y1}));
  }
  tiePrev=elems(n.node,'tie').some(x=>x.getAttribute('type')==='start')?i:null;
  for(const k of n.slurs){if(k.type==='stop'&&slurs.has(k.id)){
   const j=slurs.get(k.id),x0=xs[j],y0=ys[j]-10,x1=xs[i],y1=ys[i]-10;
   group.append(svg('path',{d:'M'+x0+' '+y0+'Q'+(x0+x1)/2+' '+(Math.min(y0,y1)-14)+' '+x1+' '+y1}));
   slurs.delete(k.id)
  } if(k.type==='start')slurs.set(k.id,i)}
 });
 let wedge=null;
 for(const mark of m.marks){
  const nearest=m.notes.reduce((p,n,i)=>Math.abs(n.at-mark.at)<p.delta?{i,delta:Math.abs(n.at-mark.at)}:p,{i:0,delta:Infinity});
  const x=xs[nearest.i]||b,y=h-10;
  if(mark.dynamic)group.append(svg('text',{x:x-7,y,'font-style':'italic','font-weight':700,'font-size':16,fill:scoreInk,stroke:'none'},mark.dynamic));
  if(mark.wedge==='crescendo'||mark.wedge==='diminuendo')wedge={x,kind:mark.wedge};
  if(mark.wedge==='stop'&&wedge){const up=wedge.kind==='crescendo'?x:wedge.x,tip=wedge.kind==='crescendo'?wedge.x:x;if(up!==tip)group.append(svg('path',{d:'M'+up+' '+(y-12)+'L'+tip+' '+(y-7)+'L'+up+' '+(y-2)}));wedge=null}
 }
 s.append(group);
 if(opts.onSelect){
  const state={id:null,idx:-1,delta:0,y:0,shape:null};
  s.onpointerdown=e=>{
    const g=e.target.closest('[data-note]');
    if(!g||(!e.isPrimary&&e.pointerType!=='mouse'))return;
    if(e.button>0)return;
    const i=Number(g.dataset.note);
    e.preventDefault();state.id=e.pointerId;state.idx=i;state.y=e.clientY;state.delta=0;state.shape=g.querySelector('[data-pitch-shape]');
    try{s.setPointerCapture(e.pointerId)}catch{}
  };
  s.onpointermove=e=>{
   if(state.id!==e.pointerId||!state.shape||m.notes[state.idx].tie)return;
   const scaleY=s.getBoundingClientRect().height/h||1;
   state.delta=Math.max(-14,Math.min(14,Math.round((state.y-e.clientY)/(staffStep*scaleY))));
   state.shape.setAttribute('transform','translate(0 '+(-state.delta*staffStep)+')');
  };
  const finish=(e,cancel)=>{
   if(state.id!==e.pointerId)return;
   const i=state.idx,d=state.delta;state.shape?.removeAttribute('transform');state.id=null;
   if(!cancel)opts.onSelect(i,d);
  };
  s.onpointerup=e=>finish(e,false);s.onpointercancel=e=>finish(e,true);s.onlostpointercapture=e=>finish(e,true);
  s.onkeydown=e=>{
   const g=e.target.closest('[data-note]'); if(!g)return;
   if(['Enter',' ','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();opts.onSelect(+g.dataset.note,e.key==='ArrowUp'?1:e.key==='ArrowDown'?-1:0,true)}
  };
 }
 return s;
}
function plainHtml(s,title){
 const container=document.createElement('main'),css='body{margin:0;background:#f7f5fb;color:#251f32;font:16px system-ui}main{max-width:980px;margin:auto;padding:clamp(12px,4vw,36px)}h1{font-size:clamp(24px,5vw,36px)}article{background:white;border:1px solid #e8e2f1;border-radius:12px;padding:12px;margin:12px 0;overflow:auto;break-inside:avoid}h2{font-size:14px;margin:0 0 3px;color:#56436e}@media print{body{background:white}article{border:0}svg{max-width:100%!important;height:auto!important}}';
 container.append(node('h1','',title));
 s.measures.forEach((_,i)=>{const m=s.measure(i), a=node('article');a.append(node('h2','','Compás '+m.number),draw(m,{last:i===s.measures.length-1}));container.append(a)});
 return '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+node('span','',title).innerHTML+'</title><style>'+css+'</style>'+container.outerHTML+'</html>';
}
function readWarnings(raw,score){
 const by=new Map(), general=[];
 for(const a of Array.isArray(raw)?raw:[]){
  const msg=typeof a==='string'?a:(a?.message||a?.reason||a?.text||a?.detail);
  if(!msg)continue;
  const n=typeof a==='object'?(a.measureIndex??(a.measureNumber!=null?score.measures.findIndex(m=>m.getAttribute('number')===String(a.measureNumber)):null)):null;
  if(Number.isInteger(n)&&n>=0&&n<score.measures.length)by.set(n,[...by.get(n)||[],String(msg)]);
  else general.push(String(msg));
 }
 return {by,general};
}
let active;
function drawRoll(m,selected,onEdit){
 const pitched=m.notes.filter(a=>!a.rest&&!a.grace).map(a=>a.di);
 const low=Math.max(0,Math.min(28,...pitched)-1),high=Math.min(69,Math.max(34,...pitched)+1);
 const lane=22,top=24,left=64,span=Math.max(m.total,m.expected,m.div)/m.div;
 const width=Math.max(340,left+span*90+24),dist=(width-left-20)/span,height=top+(high-low+2)*lane+18;
 const r=svg('svg',{viewBox:'0 0 '+width+' '+height,role:'group','aria-label':'Editor de barras, compás '+m.number,style:'width:'+width+'px;max-width:none;display:block'});
 const mk=(tag,attrs,text)=>{const a=svg(tag,attrs,text);r.append(a);return a};
 mk('rect',{width,height,fill:'#fff'});
 for(let di=high;di>=low;di--){
  const y=top+(high-di)*lane;
  mk('rect',{x:0,y,width,height:lane,fill:di%7===0?'#e7efe8':(di%2?'#f8faf8':'#fff')});
  mk('text',{x:8,y:y+15,fill:'#3c6950','font-size':11},ES[wrap(di,7)]+' '+(globalThis.PracticaPitchLabels?.written(Math.floor(di/7))??Math.floor(di/7)-1));
  mk('line',{x1:0,x2:width,y1:y+lane,y2:y+lane,stroke:'#e1e9e2'});
 }
 const restY=top+(high-low+1)*lane;
 mk('text',{x:8,y:restY+15,fill:'#64776c','font-size':10},'Silencio');
 for(let i=0;i<=Math.ceil(span);i++){
  const x=left+i*dist;mk('line',{x1:x,x2:x,y1:top-3,y2:height-10,stroke:'#a8bca9','stroke-dasharray':'3 4'});
  mk('text',{x:x+2,y:15,fill:'#54715c','font-size':11},String(i+1));
 }
 m.notes.forEach((n,i)=>{
  const x=left+n.at/m.div*dist,y=n.rest?restY+3:top+(high-n.di)*lane+3,w=Math.max(14,n.ticks/m.div*dist-2);
  const g=mk('g',{'data-note':i,role:'button',tabindex:'0','aria-label':noteName(n)+', '+(n.known?.[3]||'figura original'),'aria-pressed':String(i===selected)});
  const rect=svg('rect',{x,y,width:w,height:lane-6,rx:4,fill:n.rest?'#8a958d':(i===selected?'#286344':'#5e9677'),stroke:i===selected?'#153b28':'#426e54','stroke-width':i===selected?2:1,opacity:n.grace?.7:1});
  g.append(rect);
  if(w>38)g.append(svg('text',{x:x+5,y:y+12,fill:'#fff','font-size':10,'pointer-events':'none'},n.rest?'Sil.':ES[wrap(n.di,7)]));
  const lock=n.grace||n.tuplet||n.tie;
  if(!lock)g.append(svg('rect',{x:x+w-9,y,width:9,height:lane-6,rx:2,fill:'#1b4e34','data-resize':'true'}));
  g.style.touchAction='none';g.style.cursor=lock?'pointer':'grab';
  let drag=null;
  g.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();g.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,resize:e.target.hasAttribute('data-resize')}};
  g.onpointermove=e=>{if(!drag||lock)return;if(drag.resize)rect.setAttribute('width',Math.max(14,w+(e.clientX-drag.x)));else if(!n.rest)g.setAttribute('transform','translate(0 '+(Math.round((e.clientY-drag.y)/lane)*lane)+')')};
  g.onpointercancel=()=>{drag=null;rect.setAttribute('width',w);g.removeAttribute('transform')};
  g.onpointerup=e=>{
   if(!drag)return;const d=drag;drag=null;const dx=e.clientX-d.x,dy=e.clientY-d.y;
   let duration=null,pitchDelta=0;
   if(!lock&&d.resize&&Math.abs(dx)>5){
    const target=Math.max(.0625,n.ticks/m.div+dx/dist);
    const valid=DURS.map((a,j)=>[j,a[2]]).filter(a=>Number.isInteger(a[1]*m.div));
    duration=valid.sort((a,b)=>Math.abs(a[1]-target)-Math.abs(b[1]-target))[0]?.[0]??null;
   }else if(!lock&&!n.rest&&!d.resize){pitchDelta=-Math.round(dy/lane)}
   onEdit(i,pitchDelta,duration);
  };
  g.onkeydown=e=>{
   if(!['Enter',' ','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();
   const delta=lock||n.rest?0:e.key==='ArrowUp'?1:e.key==='ArrowDown'?-1:0;
   onEdit(i,delta,null,true);
  };
 });
 return r;
}
function open({xml,pages=[],warnings=[],onSave,onSaveFile,onClose,onExportNative,onExportHtml,initialMeasure=0,forceReview=false,initialTitle,keepOpenAfterSave=true,initialDirty=false,draftHandle=null}={}){
 const s=parse(xml), w=readWarnings(warnings,s);
 if(active?.open)throw Error('Ya hay una partitura abierta en el editor.');
 let mi=Math.max(0,Math.min(s.measures.length-1,Number(initialMeasure)||0)), ni=0,dirty=!!initialDirty,closable=false,busy=false,confirmed=false;
 const reviewed=new Set(), inferred=[...s.measures.keys()].filter(i=>w.by.has(i));
 const history=[], filePages=Array.from(pages).slice(0,2).map((page,i)=>{
  const file=page instanceof Blob?page:page?.file instanceof Blob?page.file:page?.blob instanceof Blob?page.blob:null;
  const uri=typeof page==='string'?page:page?.url;
  const isLocal=typeof uri==='string'&&/^(blob:|data:image\/(?:png|jpeg|webp);base64,)/i.test(uri);
  return file?{url:URL.createObjectURL(file),revoke:true,label:'Página '+(i+1)}:isLocal?{url:uri,label:'Página '+(i+1)}:null;
 }).filter(Boolean);
 const isPhoto=filePages.length>0||forceReview;
 let pageIndex=0;
 const hasPitched=()=>s.measures.some((_,i)=>s.measure(i).notes.some(n=>!n.rest&&!n.grace));
 const prior=document.activeElement, dlg=node('dialog','pse-dialog',null,{'aria-label':'Editor de partitura'})
 const icon=(b,name,label,opts)=>window.PulsoPianoEditor?.editorIcon?.(b,name,label,opts)||b;
 const header=node('header','pse-header'), titleBlock=node('div',''), head=node('h2','','Revisar partitura'), close=icon(button('Cerrar',()=>requestClose(),'pse-close'),'close','Cerrar editor',{caption:'Cerrar'});
 titleBlock.append(node('div','pse-eyebrow','PARTITURAS / EDITOR'),head);header.append(titleBlock,close);
 const body=node('main','pse-body'), footer=node('footer','pse-footer'), message=node('p','pse-message','',{role:'status','aria-live':'polite'});
 const title=node('input','pse-title',null,{type:'text','aria-label':'Título de la partitura',maxlength:90});
 const root=s.doc.documentElement, work=elem(root,'work'), titleOrig=str(root,'movement-title')||str(work,'work-title')||'';
 title.value=String(initialTitle||titleOrig||'').slice(0,90);
 title.oninput=()=>{dirty=true;checkpointDraft()};
 const label=node('label','pse-field'), t=node('span','','Título');label.append(t,title);
 const summary=node('p','pse-copy',''), alert=node('ul','pse-global'), content=node('div','pse-content'), edit=node('section','pse-edit'), photos=node('aside','pse-photos');
 const move=node('div','pse-navigation'), reviewBar=node('div','pse-review'), roll=node('div','pse-staff'), toolbar=node('div','pse-fields'), tools=node('div','pse-note-actions');
 roll.setAttribute('role','region');roll.setAttribute('aria-label','Pentagrama editable');
 let restoreX=0, editorView='staff';
 const viewPicker=node('div','pse-view-picker');
 const staffChoice=button('Pentagrama',()=>{editorView='staff';restoreX=0;roll.scrollLeft=0;render()});
 const barChoice=button('Barras',()=>{editorView='bars';restoreX=0;roll.scrollLeft=0;render()});
 viewPicker.append(staffChoice,barChoice);
 const checks=node('div','pse-review-controls'), exports=node('details','pse-exports'), exportRow=node('div','pse-export-row');
 exports.append(icon(node('summary','','Exportar partitura'),'export','Exportar partitura',{caption:'Exportar'}),exportRow);
 const aside=node('p','pse-copy','Toca una nota para editarla. Mantén el dedo sobre ella y arrástrala arriba o abajo para cambiar su altura.');
 if(filePages.length)content.append(photos);
 else content.classList.add('pse-single');
 content.append(edit);edit.append(move,viewPicker,aside,roll,toolbar,tools,reviewBar,checks);
 if(w.general.length){for(const x of w.general.slice(0,8))alert.append(node('li','',x));body.append(label,summary,alert,content,message)}
 else body.append(label,summary,content,message);
 const confirmation=node('input','',null,{type:'checkbox'}), confirmationText=node('label','pse-confirm');
 confirmationText.append(confirmation,node('span','','He comparado la lectura y confirmo que la partitura es correcta.'));
 if(isPhoto)footer.append(confirmationText);
 const footerRow=node('div','pse-footer-row');
 const save=button('Guardar en Partituras',async()=>{
   try{guard();syncTitle();busy=true;dlg.dataset.saving="true";renderState();setMessage('Guardando…');
    if(onSave)await onSave({xml:serialize(s),title:displayTitle(),measures:s.measures.length,pages:filePages.length});
    dirty=false;if(keepOpenAfterSave&&!isPhoto){await draftHandle?.saved();setMessage('Guardado correctamente.');window.PracticaEditorRecovery?.savedNotice(dlg);}else{await draftHandle?.clear();closable=true;dlg.close('saved');}
   }catch(e){setMessage(String(e?.message||e),true)}finally{busy=false;delete dlg.dataset.saving;if(dlg.open)renderState()}
 },'pse-primary');
 confirmation.onchange=()=>{confirmed=confirmation.checked;renderState()};
 const saveFile=onSaveFile?button('Guardar archivo…',async()=>{try{guard();syncTitle();busy=true;renderState();const result=await onSaveFile({xml:serialize(s),title:displayTitle()});setMessage(result?.message||'Archivo guardado.');if(result?.status==='saved'||result?.status==='downloaded')dirty=false;}catch(e){setMessage(e.message,true)}finally{busy=false;renderState()}}):null;
 dlg.classList.add('pse-workspace','pse-notation-workspace');
 const controls=node('div','pse-workspace-top');controls.append(move,viewPicker);
 const editDetails=node('details','pse-notation-inspector'),editSummary=node('summary','','Editar selección');editDetails.append(editSummary,label,toolbar,reviewBar,checks,aside);
 if(isPhoto)editDetails.open=true;
 edit.append(editDetails);
 const more=node('details','pse-notation-more'),moreMenu=node('div','pse-notation-menu');moreMenu.append(exports);if(saveFile)moreMenu.append(saveFile);more.append(node('summary','','Más opciones'),moreMenu);
 const editToggle=icon(button('Editar',()=>{editDetails.open=!editDetails.open;},'pse-small'),'properties','Editar selección',{caption:'Editar'});footerRow.append(editToggle,tools,more);
 footer.classList.add('pse-workspace-footer');footer.append(footerRow);
 save.title='Guardar en Partituras';save.setAttribute('aria-label','Guardar en Partituras');save.textContent='Guardar';header.replaceChildren(close,titleBlock,save);
 dlg.append(header,controls,body,footer);document.body.appendChild(dlg);active=dlg;
 for(const type of ['pointerdown','click','keydown','beforeinput','input','change'])dlg.addEventListener(type,e=>{if(dlg.dataset.saving==='true'){e.preventDefault();e.stopImmediatePropagation();}},true);dlg.addEventListener('cancel',e=>{e.preventDefault();requestClose()});
 dlg.addEventListener('close',()=>{draftHandle?.detach();for(const f of filePages)if(f.revoke)URL.revokeObjectURL(f.url);dlg.remove();if(active===dlg)active=null;try{prior?.focus()}catch{}onClose?.(dlg.returnValue)});
 function requestClose(){
  if(busy)return;
  if(!closable&&dirty&&!window.confirm('¿Cerrar sin guardar los cambios de esta partitura?'))return;
  draftHandle?.clear();dlg.close('cancel');
 }
 function checkpointDraft(){if(!dirty||isPhoto||!draftHandle)return;try{draftHandle.checkpoint({xml:serialize(s),title:displayTitle(),measure:mi},v=>setMessage(v,true));}catch(e){setMessage('No se pudo guardar el borrador automático. Exporta una copia.',true);}}
 function displayTitle(){return title.value.trim()||'Partitura sin título'}
 function syncTitle(){
  const movement=elem(root,'movement-title');
  if(movement){movement.textContent=displayTitle();return}
  if(work&&elem(work,'work-title')){put(work,'work-title',displayTitle());return}
  if(!title.value.trim())return;
  const n=make(root,'movement-title',displayTitle());root.insertBefore(n,[...root.children].find(x=>['identification','defaults','credit','part-list','part'].includes(x.localName))||null);
 }
 const fileName=()=>safeStem(displayTitle());
 const fromXml=()=>{
  const text=serialize(s);if(onExportHtml)return onExportHtml({xml:text,title:displayTitle()});download(plainHtml(s,displayTitle()),fileName()+'.html','text/html;charset=utf-8');
 };
 const xbtn=button('MusicXML',()=>{try{guard();syncTitle();download(serialize(s),fileName()+'.musicxml','application/vnd.recordare.musicxml+xml')}catch(e){setMessage(e.message,true)}});
 const hbtn=button('HTML',async()=>{try{guard();syncTitle();await fromXml()}catch(e){setMessage(e.message,true)}});
 exportRow.append(xbtn,hbtn);
 const nbtn=onExportNative?button('MuseScore (.mscz)',async()=>{
  try{
   guard();syncTitle();const out=await onExportNative({xml:serialize(s),title:displayTitle()});
   if(out instanceof Blob||out instanceof Uint8Array||out instanceof ArrayBuffer)download(out,fileName()+'.mscz','application/octet-stream');
  }catch(e){setMessage(e.message,true)}
 }):null;
 if(nbtn)exportRow.append(nbtn);
 const detectNav=()=>window.PulsoScoreNav?.analyze(s.doc)||{found:[],errors:[],playbackNeedsExpansion:false};
 function issues(){const checks=detectNav();return s.measures.map((_,i)=>{const m=s.measure(i);return {...m,errors:[...m.errors,...checks.errors.filter(a=>a.i===i).map(a=>a.text)]};}).filter(m=>m.errors.length)}
 function guard(){
  const errors=issues();if(errors.length){goto(errors[0].index);throw Error('Revisa el compás '+errors[0].number+' antes de guardar o exportar.')}
  if(!hasPitched())throw Error('La partitura necesita al menos una nota para poder practicar.');
  if(inferred.some(i=>!reviewed.has(i))){goto(inferred.find(i=>!reviewed.has(i)));throw Error('Confirma los compases marcados por el escáner.')}
  if(isPhoto&&!confirmed)throw Error('Confirma que has comparado la partitura con la foto.');
 }
 function setMessage(t,error=false){message.textContent=t;message.classList.toggle('pse-error',error)}
 function goto(i){
  roll.scrollLeft=0;
  mi=Math.max(0,Math.min(s.measures.length-1,i));ni=0;restoreX=0;setMessage('');render();
 }
 function getM(){return s.measure(mi)}
 function checkReset(){
  reviewed.delete(mi);confirmed=false;confirmation.checked=false;dirty=true;
 }
 function mutate(fn){
  const m=getM(), clone=m.node.cloneNode(true);
  try{
   fn(m,m.notes[ni]);s.clear();history.push({i:mi,el:clone,ni});if(history.length>60)history.shift();
   checkReset();setMessage('');render();
  }catch(e){m.node.replaceWith(clone);s.measures[mi]=clone;s.clear();setMessage(e?.message||String(e),true);render()}
 }
 function undo(){
  const h=history.pop();if(!h)return;roll.scrollLeft=0;
  s.measures[h.i].replaceWith(h.el);s.measures[h.i]=h.el;s.clear();mi=h.i;ni=h.ni;checkReset();restoreX=0;setMessage('Último cambio deshecho.');render();
 }
 function pageRender(){
  if(!filePages.length)return;
  photos.replaceChildren(node('h3','','Foto original'));
  const toggles=node('div','pse-photo-select');
  filePages.forEach((p,i)=>{const e=button(p.label,()=>{pageIndex=i;pageRender()});e.setAttribute('aria-pressed',i===pageIndex?'true':'false');toggles.append(e)});
  const orig=filePages[pageIndex], img=node('img','',null,{alt:'Foto de la '+orig.label.toLowerCase(),src:orig.url});
  const a=node('a','pse-button','Ver a tamaño completo',{href:orig.url,target:'_blank',rel:'noopener noreferrer'});
  photos.append(toggles,img,a);
 }
 function renderState(){
  const bad=issues().length,pending=inferred.filter(i=>!reviewed.has(i)).length,empty=!hasPitched();
  summary.textContent=s.measures.length+' '+(s.measures.length===1?'compás':'compases')+
   (bad?' · '+bad+(bad===1?' con error':' con errores'):' · Duraciones comprobadas')+(pending?' · '+pending+' por confirmar':'')+(empty?' · No hay notas para practicar':'');
  if(busy){save.textContent='Guardando…';close.disabled=true}else{save.textContent='Guardar';close.disabled=false}
  const unavailable=!!(busy||bad||pending||empty||isPhoto&&!confirmed);
  save.disabled=unavailable||typeof onSave!=='function';
  if(saveFile)saveFile.disabled=unavailable; xbtn.disabled=unavailable;hbtn.disabled=unavailable;if(nbtn)nbtn.disabled=unavailable;
 }
 function render(){
  checkpointDraft();const m=getM();
  ni=Math.max(0,Math.min(m.notes.length-1,ni));const n=m.notes[ni];
  const old=roll.querySelector('[data-note]:focus')?.getAttribute('data-note');
  const prev=icon(button('Anterior',()=>goto(mi-1)),'back','Compás anterior',{iconOnly:true});prev.disabled=mi===0;
  const next=icon(button('Siguiente',()=>goto(mi+1)),'next','Compás siguiente',{iconOnly:true});next.disabled=mi===s.measures.length-1;
  const chooser=node('select','',null,{'aria-label':'Ir a compás'});
  s.measures.forEach((z,i)=>chooser.append(node('option','','Compás '+(z.getAttribute('number')||i+1)+(w.by.has(i)&&!reviewed.has(i)?' · Revisar':''),{value:i})));
  chooser.value=String(mi);chooser.onchange=()=>goto(+chooser.value);
  const nextBad=button('Ir al siguiente aviso',()=>{
    const set=[...new Set([...issues().map(q=>q.index),...inferred.filter(i=>!reviewed.has(i))])].sort((a,b)=>a-b);
    const i=set.find(j=>j>mi)??set[0];if(i!=null)goto(i);
  },'pse-small');
  nextBad.hidden=!issues().length&&inferred.every(i=>reviewed.has(i));
  move.replaceChildren(prev,chooser,next,nextBad);
  restoreX=roll.scrollLeft;
  if(filePages.length){
   const detected=s.measures.slice(0,mi+1).filter(z=>elems(z,'print').some(p=>p.getAttribute('new-page')==='yes')).length;
   const autoPage=Math.min(filePages.length-1,detected);
   if(!photos.children.length){pageIndex=autoPage;pageRender()}
   else if(photos.dataset.measure!==String(mi)){pageIndex=autoPage;pageRender()}
   photos.dataset.measure=String(mi);
  }
  staffChoice.setAttribute('aria-pressed',String(editorView==='staff'));
  barChoice.setAttribute('aria-pressed',String(editorView==='bars'));
  aside.textContent=editorView==='bars'?'Arrastra arriba o abajo para cambiar la altura. Desliza el extremo derecho de la barra para cambiar su figura. Comprueba los tiempos del compás.':'Toca una nota para editarla. Arrástrala arriba o abajo para cambiar su altura.';
  roll.setAttribute('aria-label',editorView==='bars'?'Barras editables':'Pentagrama editable');
  const score=editorView==='bars'?drawRoll(m,ni,(i,d,duration,keys)=>{
    ni=i;const n=m.notes[i];
    if(n&&(d||duration!=null))mutate((mm,a)=>{
      if(d&&!a.rest) {const di=Math.max(0,Math.min(69,a.di+d));pitch(a.node,di,effectivePitch(di,mm.fifths))}
      if(duration!=null)newDuration(a.node,duration,mm.div);
    });else render();
    if(keys)roll.querySelector('[data-note="'+ni+'"]')?.focus({preventScroll:true});
  }):draw(m,{selected:ni,last:mi===s.measures.length-1,onSelect:(i,d,keys)=>{
    ni=i;
    const nt=m.notes[i];
    if(d&&nt&&!nt.rest&&!nt.tie&&!nt.grace){
     const step=Math.max(0,Math.min(69,nt.di+d));
     mutate((mm,a)=>pitch(a.node,step,effectivePitch(step,mm.fifths)));
    }else{if(d&&(nt?.tie||nt?.grace))setMessage('Para no romper una ligadura de prolongación o un adorno, cambia esta nota en MuseScore.');render()}
    if(keys)roll.querySelector('[data-note="'+ni+'"]')?.focus({preventScroll:true});
  }});
  roll.replaceChildren(score);
  roll.scrollLeft=restoreX;
  if(old!=null)roll.querySelector('[data-note="'+ni+'"]')?.focus({preventScroll:true});
  toolbar.replaceChildren();tools.replaceChildren();reviewBar.replaceChildren();checks.replaceChildren();
  if(n){
   const inspector=node('div','pse-selection',noteName(n));
   toolbar.append(inspector);
   if(!n.rest){
    const tones=STEPS.map((v,i)=>[i,ES[i]]);
    const octs=Array.from({length:10},(_,i)=>[i,String(i)]);
    const dis=n.tie||n.grace;
    const a=ACC_XML.map((x,i)=>[i-2,['Doble bemol','Bemol','Natural','Sostenido','Doble sostenido'][i]]);
    if(!Number.isInteger(n.alter)||n.alter< -2||n.alter>2)a.unshift([n.alter,'Otra alteración',true]);
    const pitchFields=[
       newSelect('Nota',tones,wrap(n.di,7),v=>mutate((m,r)=>pitch(r.node,Math.floor(r.di/7)*7+ +v,Number.isInteger(r.alter)?r.alter:0,{explicit:true}))),
       newSelect('Octava',octs,Math.floor(n.di/7),v=>mutate((m,r)=>pitch(r.node,+v*7+wrap(r.di,7),Number.isInteger(r.alter)?r.alter:0,{explicit:true}))),
       newSelect('Alteración',a,n.alter,v=>mutate((m,r)=>pitch(r.node,r.di,+v,{explicit:true})))
    ];
    pitchFields.forEach(f=>{f.querySelector('select').disabled=dis;toolbar.append(f)});
   }
   const id=n.known?DURS.indexOf(n.known):-1, opts=DURS.map((f,i)=>[i,f[3],!Number.isInteger(f[2]*m.div)]);
   if(id<0)opts.unshift([-1,n.grace?'Adorno':n.tuplet?'Grupo irregular':'Figura original',true]);
   const d=newSelect('Figura',opts,id,v=>mutate((m,r)=>newDuration(r.node,v,m.div)));
   d.querySelector('select').disabled=n.grace||n.tuplet||n.tie;toolbar.append(d);
   if(!n.rest){
    const ar=newSelect('Articulación',ART,ART.find(x=>x[0]&&n.arts.includes(x[0]))?.[0]||'',v=>mutate((m,r)=>setArt(r.node,v)));
    toolbar.append(ar);
    const mDyn=m.marks.find(x=>x.dynamic&&eq(x.at,n.at))?.dynamic||'';
    const ds=DYN.includes(mDyn)?DYN:[...DYN,mDyn];
    toolbar.append(newSelect('Matiz aquí',ds.map(x=>[x,x||'Sin marca']),mDyn,v=>mutate(m=>setDynamic(m,ni,v))));
   }
   const selectOffset=(d)=>{
     ni=Math.max(0,Math.min(m.notes.length-1,ni+d));render();
     const g=roll.querySelector('[data-note="'+ni+'"]');if(g){
      const gr=g.getBoundingClientRect(),rr=roll.getBoundingClientRect();
      if(gr.left<rr.left||gr.right>rr.right)roll.scrollLeft+=(gr.left+gr.width/2)-(rr.left+rr.width/2);
     }
   };
   const prevNote=button('‹ Nota',()=>selectOffset(-1),'pse-small');prevNote.disabled=ni===0;
   const nextNote=button('Nota ›',()=>selectOffset(1),'pse-small');nextNote.disabled=ni===m.notes.length-1;
   const del=icon(button('Borrar',()=>mutate((mm,a)=>a.node.remove()),'pse-small'),'trash','Borrar nota seleccionada',{caption:'Borrar'});del.disabled=n.tie||n.grace||n.tuplet||n.slurs.length>0;
   const toggle=button(n.rest?'Convertir en nota':'Convertir en silencio',()=>mutate((mm,a)=>a.rest?pitch(a.node,28,keyAlter(mm.fifths,'C')):makeRest(a.node)),'pse-small');
   toggle.disabled=n.tie||n.grace||n.tuplet||n.slurs.length>0;tools.append(prevNote,nextNote,toggle,del);
   const following=m.notes[ni+1];
   const slurNodes=(nt,type)=>elems(nt.node,'notations').flatMap(x=>elems(x,'slur')).filter(x=>x.getAttribute('type')===type);
   const initial=following&&!n.rest&&!following.rest?slurNodes(n,'start'):[], closing=following&&!n.rest&&!following.rest?slurNodes(following,'stop'):[];
   const existing=initial.find(a=>closing.some(b=>(b.getAttribute('number')||'1')===(a.getAttribute('number')||'1')));
   const available=following&&!n.rest&&!following.rest&&!n.grace&&!following.grace&&!n.tie&&!following.tie&&(!n.slurs.length&&!following.slurs.length||existing);
   if(available){
    tools.append(button(existing?'Quitar ligadura de fraseo':'Ligar con la siguiente',()=>mutate((mm,cur)=>{
     const next=mm.notes[ni+1];
     if(existing){
      const number=existing.getAttribute('number')||'1';
      for(const x of [cur,next])for(const y of elems(x.node,'notations')){
       elems(y,'slur').filter(z=>(z.getAttribute('number')||'1')===number&&z.getAttribute('type')===(x===cur?'start':'stop')).forEach(z=>z.remove());prune(y);
      }
     }else{
      const used=new Set([...s.doc.querySelectorAll('slur')].map(e=>Number(e.getAttribute('number')||'1')));
      const number=Array.from({length:16},(_,i)=>i+1).find(i=>!used.has(i))||16;
      for(const x of [cur,next]){
       const z=add(elem(x.node,'notations')||add(x.node,'notations'),'slur');
       z.setAttribute('number',String(number));z.setAttribute('type',x===cur?'start':'stop');
      }
     }
    }),'pse-small'));
   }
  }else toolbar.append(node('p','pse-copy','Compás vacío. Añade una nota o un silencio.'));
  const insert=(rest)=>mutate((mm,a)=>{
   const q=make(mm.node,'note'),voice=str(a?.node,'voice','1');
   const after=a?.node?.nextElementSibling??elems(mm.node,'barline')[0]??null;
   mm.node.insertBefore(q,after);
   if(rest)add(q,'rest');else pitch(q,a&&!a.rest?a.di:28,a&&!a.rest&&Number.isInteger(a.alter)?a.alter:keyAlter(mm.fifths,'C'));
   add(q,'voice',voice);newDuration(q,4,mm.div);
   if(a)ni++;
  });
  const und=icon(button('Deshacer',undo,'pse-small'),'undo','Deshacer',{caption:'Deshacer'});und.disabled=!history.length;
  tools.append(icon(button('Añadir nota',()=>insert(false),'pse-small'),'note','Añadir nota',{caption:'Nota'}),icon(button('Añadir silencio',()=>insert(true),'pse-small'),'rest','Añadir silencio',{caption:'Silencio'}),und);
  const status=node('p','pse-copy'+(m.errors.length?' pse-error':''),formatCount(m.total/m.div)+' de '+formatCount(m.expected/m.div)+' tiempos de negra'+(m.partial?' · compás incompleto intencionado':''));
  reviewBar.append(status);
  const nav=detectNav(), similar=window.PulsoScoreNav?.rhythmMatches(s,mi)||[];
  for(const a of [...m.errors,...nav.errors.filter(x=>x.i===mi).map(x=>x.text),...(w.by.get(mi)||[])])reviewBar.append(node('p','pse-warning',a));
  const signals=nav.found.filter(x=>x.i===mi);
  if(signals.length)reviewBar.append(node('p','pse-copy','Signos: '+signals.map(x=>x.text).join(' · ')));
  if(nav.playbackNeedsExpansion)reviewBar.append(node('p','pse-copy','Los signos se guardan y exportan. Para puntuar, hace falta una copia desplegada en orden de interpretación.'));
  if(similar.length)reviewBar.append(node('p','pse-copy','Mismo patrón rítmico que en '+(similar.length===1?'el compás ':'los compases ')+similar.slice(0,6).join(', ')+(similar.length>6?' y '+(similar.length-6)+' más':'')+'. Comprueba la foto antes de copiar o cambiar notas.'));
  const repControls=node('div','pse-note-actions');
  for(const [location,direction,label] of [['left','forward','Inicio de repetición'],['right','backward','Fin de repetición']]){
   const at=mm=>elems(mm.node,'barline').find(b=>(b.getAttribute('location')||'right')===location);
   const get=b=>elems(b,'repeat').find(r=>r.getAttribute('direction')===direction);
   const active=get(at(m));
   repControls.append(button((active?'Quitar: ':'Añadir: ')+label,()=>mutate(mm=>{
    let b=at(mm),r=get(b);
    if(r){r.remove();prune(b);return;}
    if(!b){b=make(mm.node,'barline');b.setAttribute('location',location);if(location==='left')mm.node.prepend(b);else mm.node.append(b);}
    r=add(b,'repeat');r.setAttribute('direction',direction);
   }),'pse-small'));
  }
  const navigation=node('details','pse-exports');navigation.append(node('summary','','Barras de repetición'),repControls);reviewBar.append(navigation);
  if(m.gap)reviewBar.append(node('p','pse-copy','Se han conservado los huecos del MusicXML original.'));
  if(mi===0&&m.total<m.expected-EPS&&m.total>0){
   const control=node('input','',null,{type:'checkbox'}),l=node('label','pse-confirm');
   control.checked=m.partial;control.onchange=()=>mutate(mm=>{const v=control.checked;
    if(v)mm.node.setAttribute('data-pulso-partial','yes');
    else {mm.node.removeAttribute('data-pulso-partial');mm.node.removeAttribute('implicit')}
   });
   l.append(control,node('span','','Confirmar que el primer compás es una anacrusa.'));checks.append(l);
  }
  if(w.by.has(mi)){
   const control=node('input','',null,{type:'checkbox'}),l=node('label','pse-confirm');
   control.checked=reviewed.has(mi);control.disabled=!!m.errors.length;
   control.onchange=()=>{if(control.checked)reviewed.add(mi);else reviewed.delete(mi);confirmed=false;confirmation.checked=false;render()};
   l.append(control,node('span','','He comprobado este compás con el original.'));checks.append(l);
  }
  renderState();
 }
 render();
 dlg.showModal();
 return {close:requestClose,element:dlg};
}
// Preserve the established single-voice editor; route only genuine two-staff originals.
window.PulsoEditor={async open(options={}){if(window.PracticaEditorReady)await window.PracticaEditorReady();if(options.preferBars&&!options.forceReview&&!options.pages?.length&&window.PracticaEditorWorkspace?.open)return window.PracticaEditorWorkspace.open(options);return window.PulsoPianoEditor?.fourHandsCandidate(options.xml)?window.PulsoPianoEditor.openFourHands(options):window.PulsoPianoEditor?.candidate(options.xml)?window.PulsoPianoEditor.open(options):options.preferBars&&window.PulsoPianoEditor?.monoCandidate(options.xml)?window.PulsoPianoEditor.open({...options,mono:true}):open(options)},parse(xml){return window.PulsoPianoEditor?.fourHandsCandidate(xml)?window.PulsoPianoEditor.parseFourHands(xml):window.PulsoPianoEditor?.candidate(xml)?window.PulsoPianoEditor.parse(xml):parse(xml)},serialize(s){return ['piano','mono-roll','four-hands'].includes(s?.kind)?window.PulsoPianoEditor.serialize(s):serialize(s)},html:plainHtml,isOpen:()=>!!active?.open};
})();
