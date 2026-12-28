/* Private, transient vocal interpretation review. Measured pitches only;
   no audio, no results DB writes, no changes to scoring. */
(function(root){
'use strict';
const maxPoints=18000,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),finite=Number.isFinite;
const noteNames=['Do','Do♯','Re','Re♯','Mi','Fa','Fa♯','Sol','Sol♯','La','La♯','Si'];
const noteName=m=>{const n=Math.round(m);return noteNames[((n%12)+12)%12]+(root.PracticaPitchLabels?.octave(n)??Math.floor(n/12)-2)};
const tolerance=d=>typeof d==='number'?clamp(d,10,50):({easy:50,medium:35,advanced:20})[d]||35;
const relativePitch=(raw,target,exact)=>exact||!finite(target)?raw:raw+12*Math.round((target-raw)/12);
const quality=(cents,d)=>!finite(cents)?'unknown':Math.abs(cents)<=tolerance(d)?'good':Math.abs(cents)<=100?'near':'far';
const colors={good:'#64e6ac',near:'#ffd369',far:'#ff7384',unknown:'#b9cadb'};
function createTrace({difficulty='medium',exact=false,mode='pulse',kind='voice'}={}){
 let points=[],step=.02,last=null,decimated=false;
 function add(frame){
  if(!finite(frame?.time)||frame.time<0||!finite(frame.x)||frame.x<0||frame.x>100000||last&&frame.time<last.time-.08)return;
  const raw=finite(frame.raw)&&frame.raw>=0&&frame.raw<=127?frame.raw:null;
  const target=finite(frame.target)?frame.target:null,reference=finite(frame.reference)?frame.reference:null;
  const corrected=raw===null?null:relativePitch(raw,target,exact),cents=raw!==null&&target!==null?(corrected-target)*100:null;
  const row={time:frame.time,x:frame.x,raw,corrected,target,reference,cents,confidence:finite(frame.confidence)?clamp(frame.confidence,0,1):null,bridgeable:raw===null&&frame.bridgeable===true,...(kind==='wind'&&raw!==null&&finite(frame.vibrato?.center)?{vibratoCenter:frame.vibrato.center,vibratoRate:frame.vibrato.rate}: {})};
  // Keep note/silence transitions even if the frame sampler is decimated.
  if(last&&row.time-last.time<step&&row.reference===last.reference&&(row.raw===null)===(last.raw===null)&&row.bridgeable===last.bridgeable&&(!finite(row.raw)||Math.abs(row.raw-last.raw)<2))return;
  points.push(row);last=row;
  if(points.length>=maxPoints){
   const kept=[];let crossedSilence=false;
   for(let i=0;i<points.length;i++){
    const p=points[i];if(p.breakLine||p.raw===null&&!p.bridgeable)crossedSilence=true;
    if(i%2!==0&&i!==points.length-1)continue;
    kept.push(crossedSilence&&finite(p.raw)?{...p,breakLine:true}:crossedSilence?{...p,bridgeable:false}:p);
    crossedSilence=false;
   }
   points=kept;step*=2;decimated=true
  }
 }
 function finish(notes,elapsed){
  const valid=Array.isArray(notes)?notes.filter(n=>finite(n.midi)&&finite(n.beat)&&finite(n.duration)&&n.duration>0):[];
  let reference=[];
  if(mode==='notes'){
   // Solo notas does not score rhythm. Show the real interval occupied by
   // every attempted note; unattempted notes have no invented time axis.
   const byStep=new Map();
   for(const p of points){if(p.reference===null)continue;const key=p.reference,old=byStep.get(key);if(!old)byStep.set(key,{start:p.x,end:p.x,target:p.target});else old.end=Math.max(old.end,p.x)}
   for(const [index,r] of byStep){const next=byStep.get(index+1);reference.push({start:r.start,end:Math.max(r.start+.04,next?Math.min(next.start,r.end+.04):r.end+.04),midi:r.target,label:valid[index]?.writtenLabel||noteName(r.target??60)});}
  }else reference=valid.map(n=>({start:n.beat,end:n.beat+n.duration,midi:n.midi,label:n.writtenLabel||noteName(n.midi)}));
  const order=points.slice().sort((a,b)=>a.x-b.x||a.time-b.time),end=Math.max(.5,mode==='notes'?Number(elapsed)||0:0,...order.map(p=>p.x),...reference.map(n=>n.end));
  // Preserve all accepted detector readings; the display may hide isolated
  // spikes, and the user can explicitly show them. Never invent samples.
  return {version:1,difficulty,exact,mode,...(kind==='wind'?{kind}:{}),decimated,points:order,reference,end,attempted:reference.length,totalNotes:valid.length};
 }
 return {add,finish};
}
function visualPoints(model,all,real=false){
 if(all||model.kind==='wind')return model.points.map(p=>({...p,midi:real?p.raw:p.corrected}));
 const f=root.PracticaVoice?.createVisualPitchFilter?.();
 if(!f)return model.points.map(p=>({...p,midi:real?p.raw:p.corrected}));
 const result=[],lookup=new Map();
 for(const p of model.points){
  lookup.set(p.time+'|'+p.x,p);
  const out=f.push({raw:p.raw,target:p.target,time:p.time,beat:p.x,exact:model.exact,bridgeable:p.bridgeable});
  for(const frame of out.frames){
   const measured=lookup.get(frame.time+'|'+frame.beat);
   if(measured)result.push({...measured,midi:frame.midi===null?null:real?measured.raw:measured.corrected,breakLine:frame.breakLine===true||measured.breakLine===true});
  }
 }
 return result;
}
function fixedRange(model,real=false){
 const written=model.reference.map(n=>n.midi).filter(finite),lo=written.length?Math.min(...written):60,hi=written.length?Math.max(...written):60;
 let a=lo,b=hi;
 // If actual register is selected, include a robust central sung register,
 // never the extreme isolated detector peaks. The range is fixed for the
 // whole review, independent of scrolling/pinch or the current sample.
 if(real&&!model.exact){
  const actual=model.points.map(p=>p.raw).filter(finite).sort((x,y)=>x-y);
  if(actual.length>=4){a=Math.min(a,actual[Math.floor(actual.length*.10)]);b=Math.max(b,actual[Math.floor(actual.length*.90)]);}
 }
 return {center:(a+b)/2,span:Math.max(12,b-a+6)};
}
function draw(ctx,w,h,state){
 const {model,points,range,pan,span,selected}=state;
 const left=44,right=12,top=18,bottom=Math.max(top+45,h-30),width=Math.max(1,w-left-right),unit=(bottom-top)/range.span;
 const xx=x=>left+(x-pan)*width/span,yy=m=>(top+bottom)/2-(m-range.center)*unit;
 ctx.fillStyle='#111f32';ctx.fillRect(0,0,w,h);
 ctx.save();ctx.beginPath();ctx.rect(left,top,width,bottom-top);ctx.clip();
 for(let n=Math.floor(range.center-range.span/2);n<=Math.ceil(range.center+range.span/2);n++){
   const y=yy(n);ctx.strokeStyle=n%12===0?'#344d65':'#23364b';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(w-right,y);ctx.stroke();
 }
 const tick=span>40?Math.ceil(span/10):span>12?2:span>4?1:.5;
 for(let t=Math.floor(pan/tick)*tick;t<=pan+span;t+=tick){
   ctx.strokeStyle='#2e4960';ctx.beginPath();ctx.moveTo(xx(t),top);ctx.lineTo(xx(t),bottom);ctx.stroke();
 }
 for(const n of model.reference){
  if(n.end<pan||n.start>pan+span||!finite(n.midi))continue;
  const x=xx(n.start),end=xx(n.end),y=yy(n.midi),height=Math.max(6,unit*.68),rw=Math.max(2,end-x-1);
  ctx.fillStyle='#456b9f';ctx.fillRect(x,y-height/2,rw,height);
  ctx.strokeStyle='#8ca9d0';ctx.lineWidth=.8;ctx.strokeRect(x,y-height/2,rw,height);
  if(rw>36&&height>=9){ctx.font='600 11px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#f0f5ff';ctx.fillText(n.label,x+rw/2,y,Math.max(1,rw-5));}
 }
 let previous=null;ctx.lineWidth=2.6;ctx.lineCap='round';
 for(const p of points){
  if(!finite(p.midi)){if(!p.bridgeable)previous=null;continue}
  if(p.x<pan-.1||p.x>pan+span+.1){previous=null;continue}
  const x=xx(p.x),rawY=yy(p.midi),y=clamp(rawY,top+2,bottom-2),q=quality(p.vibratoCenter??p.cents,model.difficulty),color=colors[q],inside=rawY>=top&&rawY<=bottom;
  ctx.strokeStyle=color;ctx.fillStyle=color;
  if(previous&&(root.PracticaVoice?.canJoinTrace?.(previous,p)??(!p.breakLine&&p.time-previous.time>=0&&p.time-previous.time<=.18))&&inside&&previous.inside&&Math.abs(p.midi-previous.midi)<7){
   ctx.beginPath();ctx.moveTo(previous.x,previous.y);ctx.lineTo(x,y);ctx.stroke();
  }else{ctx.beginPath();ctx.arc(x,y,2,0,Math.PI*2);ctx.fill();}
  previous={x,y,inside,time:p.time,midi:p.midi};
 }
 if(selected&&finite(selected.x)&&selected.x>=pan&&selected.x<=pan+span){
  ctx.strokeStyle='#eef7ff';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(xx(selected.x),top);ctx.lineTo(xx(selected.x),bottom);ctx.stroke();
  const pitch=state.real?selected.raw:selected.corrected;if(finite(pitch)){ctx.fillStyle=colors[quality(selected.vibratoCenter??selected.cents,model.difficulty)];ctx.beginPath();ctx.arc(xx(selected.x),clamp(yy(pitch),top+5,bottom-5),5,0,Math.PI*2);ctx.fill();}
 }
 ctx.restore();
 ctx.font='600 10px system-ui';ctx.fillStyle='#aec4d9';ctx.textAlign='right';ctx.textBaseline='middle';
 for(let n=Math.ceil((range.center-range.span/2)/3)*3;n<=range.center+range.span/2;n+=3)ctx.fillText(noteName(n),left-6,yy(n));
 ctx.textAlign='center';ctx.textBaseline='top';
 for(let t=Math.ceil(pan/tick)*tick;t<=pan+span;t+=tick)ctx.fillText(model.mode==='notes'?t.toFixed(tick<1?1:0)+' s':String(Math.round(t*10)/10+1),xx(t),bottom+6);
 return {left,width};
}
function open(model){
 if(!model||!root.document)return;
 const D=root.document,el=(tag,cls,text)=>{const a=D.createElement(tag);if(cls)a.className=cls;if(text!==undefined)a.textContent=text;return a;};
 const old=D.getElementById('voiceReviewDialog');if(old)old.remove();
 const d=el('dialog','voice-review-dialog');d.id='voiceReviewDialog';d.setAttribute('aria-labelledby','voiceReviewTitle');
 const header=el('header','voice-review-header'),title=el('div'),h=el('h2','', 'Revisar interpretación');h.id='voiceReviewTitle';
 title.append(h,el('p','small muted',model.mode==='notes'?'Solo notas · tiempo real de cada intento, sin evaluar el ritmo · '+model.attempted+'/'+model.totalNotes+' notas visitadas.':'Tiempo musical de la partitura · desde el inicio de la interpretación.'));
 const button=(label,fn)=>{const b=el('button','button secondary',label);b.type='button';b.onclick=fn;return b;}
 header.append(title,button('Cerrar',()=>d.close()));d.append(header);
 const legend=el('div','voice-review-legend'),written=el('span','');written.append(el('i','voice-review-dot'),D.createTextNode('Partitura'));written.firstChild.style.background='#456b9f';legend.append(written);for(const [q,caption] of [['good','Afinada · ±'+tolerance(model.difficulty)+' cents'],['near','Cerca · hasta 100 cents'],['far','Fuera · más de 100 cents'],['unknown','Sin referencia']]){const a=el('span','');a.append(el('i','voice-review-dot'),D.createTextNode(caption));a.firstChild.style.background=colors[q];legend.append(a)}d.append(legend);
 const tools=el('div','voice-review-tools'),prev=button('‹',()=>move(-span*.65)),next=button('›',()=>move(span*.65)),plus=button('+',()=>zoom(.75,.5)),minus=button('−',()=>zoom(1.33,.5)),reset=button('Restablecer',()=>{pan=0;span=defaultSpan;redraw()});
 prev.setAttribute('aria-label','Retroceder');next.setAttribute('aria-label','Avanzar');plus.setAttribute('aria-label','Ampliar');minus.setAttribute('aria-label','Reducir');tools.append(prev,next,minus,plus,reset);
 const checkbox=(caption,change)=>{const label=el('label','voice-review-check'),input=el('input');input.type='checkbox';input.onchange=()=>change(input.checked);label.append(input,D.createTextNode(caption));tools.append(label);};
 if(model.kind!=='wind')checkbox('Lecturas aisladas',v=>{all=v;points=visualPoints(model,all,real);redraw()});
 if(!model.exact)checkbox('Registro real',v=>{real=v;range=fixedRange(model,real);points=visualPoints(model,all,real);redraw();});
 d.append(tools);
 const canvas=el('canvas','voice-review-canvas');canvas.tabIndex=0;canvas.setAttribute('aria-label','Gráfico desplazable de afinación de la interpretación. Usa las flechas y más o menos para explorar.');d.append(canvas);
 const slider=el('input','voice-review-progress');slider.type='range';slider.min='0';slider.max='1000';slider.value='0';slider.setAttribute('aria-label','Desplazar interpretación');d.append(slider);
 const status=el('p','voice-review-status small muted'),privacy=el('p','voice-review-privacy small muted','Lecturas de altura del intento actual; no se graba audio ni se guarda esta traza en el ranking.');
 if(model.kind==='wind')privacy.textContent+=' Las alturas se muestran en notación escrita, con transposición aplicada. Los huecos indican ausencia de una lectura fiable; la curva conserva la altura real. Si se detecta un vibrato regular, el color refleja su centro estimado; no altera la puntuación.';
 if(!model.exact)privacy.textContent+=' Octava libre: por defecto se compara en la octava de referencia; activa Registro real para ver la altura escuchada.';
 if(model.decimated)privacy.textContent+=' En interpretaciones largas se reduce el muestreo visual para limitar memoria.';
 d.append(status,privacy);D.body.append(d);
 let pan=0,all=false,real=false,range=fixedRange(model),points=visualPoints(model,false),selected=null,defaultSpan=Math.min(model.end,model.mode==='notes'?7:9),span=defaultSpan,geometry=null;
 const minSpan=Math.min(model.end,.6),ctx=canvas.getContext('2d');
 function redraw(){
  if(!d.open)return;const rect=canvas.getBoundingClientRect();if(rect.width<2||rect.height<2)return;
  span=clamp(span,minSpan,model.end);pan=clamp(pan,0,Math.max(0,model.end-span));
  const ratio=clamp(root.devicePixelRatio||1,1,2),w=rect.width,h=rect.height;
  if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);}
  ctx.setTransform(ratio,0,0,ratio,0,0);geometry=draw(ctx,w,h,{model,points,range,pan,span,selected,real});
  slider.disabled=span>=model.end-.0001;slider.value=slider.disabled?'0':String(Math.round(pan/(model.end-span)*1000));
  if(selected&&finite(selected.raw))status.textContent=(model.kind==='wind'?'Altura escrita detectada: ':'Altura real: ')+noteName(selected.raw)+(finite(selected.cents)?' · '+(selected.cents>=0?'+':'')+Math.round(selected.cents)+' cents respecto de la nota escrita':' · sin referencia')+(finite(selected.vibratoCenter)?' · Vibrato regular: centro '+(selected.vibratoCenter>=0?'+':'')+Math.round(selected.vibratoCenter)+' cents · '+selected.vibratoRate.toFixed(1)+' Hz':'');
  else status.textContent=model.points.some(p=>finite(p.raw))?'Desliza para recorrer la interpretación. Pellizca o usa +/− para ampliar.':model.kind==='wind'?'No se registraron lecturas de afinación fiables en este intento.':'No se registraron lecturas de voz fiables en este intento.';
 }
 function move(step){selected=null;pan+=step;redraw();}
 function zoom(factor,anchor){const center=pan+span*anchor;span=clamp(span*factor,minSpan,model.end);pan=center-span*anchor;selected=null;redraw();}
 slider.oninput=()=>{selected=null;pan=(model.end-span)*Number(slider.value)/1000;redraw()};
 const pointers=new Map();let pinch=null,drag=null;
 const position=e=>{const r=canvas.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}};
 const fraction=x=>clamp((x-(geometry?.left||44))/(geometry?.width||1),0,1);
 canvas.onpointerdown=e=>{if(e.button!==0&&e.pointerType==='mouse')return;e.preventDefault();try{canvas.setPointerCapture?.(e.pointerId)}catch{}const pos=position(e);pointers.set(e.pointerId,pos);
  if(pointers.size===1){drag={start:pos.x,pan,moved:false};pinch=null;}
  else if(pointers.size===2){const [a,b]=pointers.values(),dist=Math.max(8,Math.hypot(a.x-b.x,a.y-b.y)),anchor=fraction((a.x+b.x)/2);pinch={dist,span,center:pan+span*anchor};drag=null;}
 };
 canvas.onpointermove=e=>{if(!pointers.has(e.pointerId))return;const pos=position(e);pointers.set(e.pointerId,pos);
  if(pinch&&pointers.size===2){const [a,b]=pointers.values(),dist=Math.max(8,Math.hypot(a.x-b.x,a.y-b.y));span=clamp(pinch.span*pinch.dist/dist,minSpan,model.end);pan=pinch.center-span*fraction((a.x+b.x)/2);selected=null;redraw();}
  else if(drag&&pointers.size===1){if(Math.abs(pos.x-drag.start)>5)drag.moved=true;if(drag.moved){pan=drag.pan-(pos.x-drag.start)*span/(geometry?.width||1);selected=null;redraw()}}
 };
 const release=e=>{if(!pointers.has(e.pointerId))return;const pos=position(e),wasDrag=drag;pointers.delete(e.pointerId);
  if(pointers.size===0&&wasDrag&&!wasDrag.moved&&e.type==='pointerup'){
   const at=pan+span*fraction(pos.x);let best=null;for(const p of points){if(!finite(p.raw))continue;if(!best||Math.abs(p.x-at)<Math.abs(best.x-at))best=p;}selected=best;redraw();}
  pinch=null;drag=null;if(pointers.size===1){const remaining=[...pointers.values()][0];drag={start:remaining.x,pan,moved:true};}
 };
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=release;
 canvas.addEventListener('wheel',e=>{e.preventDefault();if(e.shiftKey||Math.abs(e.deltaX)>Math.abs(e.deltaY))move((e.deltaX||e.deltaY)*span/(geometry?.width||1));else zoom(Math.exp(clamp(e.deltaY,-150,150)*.004),fraction(position(e).x));},{passive:false});
 canvas.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','+','-','=','Home','End'].includes(e.key))return;e.preventDefault();if(e.key==='ArrowLeft')move(-span*.25);else if(e.key==='ArrowRight')move(span*.25);else if(e.key==='Home'){pan=0;redraw()}else if(e.key==='End'){pan=model.end-span;redraw()}else zoom(e.key==='-'?1.33:.75,.5)};
 const resize=typeof ResizeObserver==='function'?new ResizeObserver(redraw):null;resize?.observe(canvas);
 d.addEventListener('close',()=>{resize?.disconnect();d.remove()},{once:true});d.showModal();requestAnimationFrame(redraw);
}
const api={createTrace,visualPoints,fixedRange,quality,draw,open};
if(typeof module==='object'&&module.exports)module.exports=api;else root.PracticaVoiceReview=Object.freeze(api);
})(globalThis);
