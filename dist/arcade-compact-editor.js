/* Arcade compact adaptation editor: the played keys are a separate layer,
   never a rewrite of the source notes. */
(function(root,factory){const v=factory(root);if(typeof module==='object'&&module.exports)module.exports=v;else root.PracticaCompactEditor=v})(typeof globalThis==='object'?globalThis:this,function(root){
'use strict';
const names=['Do','Do♯','Re','Re♯','Mi','Fa','Fa♯','Sol','Sol♯','La','La♯','Si'];
const label=m=>names[m%12]+(root.PracticaPitchLabels?.octave(m)??Math.floor(m/12)-2);
const copy=m=>({...m,keys:m.keys.slice()});
function createModel(engine,full,capacity=12){
 const automatic=engine.compactAutomatic(full,capacity);if(!automatic)throw Error('Esta partitura no permite una adaptación compacta.');
 const saved=full.arcadeCompactMaps?.[capacity]??(capacity===12?full.arcadeCompact:null),valid=engine.validCompactMap(full,saved,automatic,capacity),initial=copy(valid?saved:automatic),windows=engine.compactWindows(capacity);
 let draft=copy(initial),history=[];
 function change(next){if(engine.sameCompactMap(next,draft))return false;history.push(draft);if(history.length>25)history.shift();draft=next;return true;}
 function shift(indices,delta){
  if(delta!==12&&delta!==-12)throw Error('Solo se puede cambiar de octava.');
  const keys=draft.keys.slice();for(const i of new Set(indices)){if(!Number.isInteger(i)||i<0||i>=keys.length)throw Error('Selección no válida.');const m=keys[i]+delta;if(m<0||m>127)throw Error('Esa octava queda fuera del teclado MIDI.');keys[i]=m;}
  const recentered=keys.every(m=>m>=draft.lo&&m<=draft.hi)?draft:engine.compactWindowFor(keys,draft,capacity);
  return change({...draft,keys,...(recentered?{lo:recentered.lo,hi:recentered.hi}:{})});
 }
 function moveBand(delta){const i=windows.findIndex(r=>r.lo===draft.lo),r=windows[i+delta];return r?change({...draft,lo:r.lo,hi:r.hi}):false;}
 function fit(){const r=engine.compactWindowFor(draft.keys,draft,capacity);return r?change({...draft,lo:r.lo,hi:r.hi}):false;}
 return {automatic,initial,validSaved:valid,hasStale:!!saved&&!valid,get draft(){return draft;},get changed(){return !engine.sameCompactMap(initial,draft)||!!saved&&!valid;},get manual(){return !engine.sameCompactMap(automatic,draft);},get outside(){return draft.keys.reduce((n,m)=>n+(m<draft.lo||m>draft.hi),0);},get valid(){return engine.validCompactMap(full,draft,automatic,capacity);},get canUndo(){return history.length>0;},get canMoveDown(){return windows[0].lo<draft.lo;},get canMoveUp(){return windows.at(-1).lo>draft.lo;},shift,moveBand,fit,reset:()=>change(copy(automatic)),undo:()=>{if(!history.length)return false;draft=history.pop();return true;},value:()=>{if(!engine.validCompactMap(full,draft,automatic,capacity))throw Error('Todas las notas deben quedar dentro de las teclas blancas del registro.');return engine.sameCompactMap(automatic,draft)?null:copy(draft);}};
}
function open(full,{onSave,capacity=root.PracticaArcade.deviceCapacity?.()||12}={}){
 const doc=root.document,engine=root.PracticaArcade,model=createModel(engine,full,capacity),notes=full.notes,targets=full.sourceTargets;
 const make=(tag,text,cls)=>{const e=doc.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
 const button=(text,action,cls='button secondary')=>{const b=make('button',text,cls);b.type='button';b.onclick=action;return b};
 const d=make('dialog',null,'compact-editor-dialog');d.setAttribute('aria-labelledby','compactEditorTitle');
 const h=make('h2','Adaptación compacta');h.id='compactEditorTitle';const header=make('header',null,'compact-editor-head'),heading=make('div');heading.append(make('p','EDITAR ARCADE','overline'),h,make('p',full.title||'Partitura','small muted'));const close=button('Cerrar',()=>exit(),'button plain');header.append(heading,close);
 const body=make('div',null,'compact-editor-body'),foot=make('footer',null,'compact-editor-foot'),workspace=make('div',null,'compact-editor-workspace'),inspector=make('details',null,'compact-editor-inspector'),inspectorBody=make('div',null,'compact-inspector-body');
 inspector.append(make('summary','Ajustes de adaptación'),inspectorBody);body.append(workspace,inspector);
 inspectorBody.append(make('p','La franja azul tiene '+capacity+' teclas blancas. Desplaza las barras por octavas para adaptar las teclas que tocarás. Las notas originales sonarán a su altura y duración reales.','small muted'));
 const status=make('p',null,'compact-editor-status small');status.setAttribute('role','status');workspace.append(status);
 const controls=make('div',null,'compact-editor-controls'),band=make('strong'),bandBack=button('↓ Franja',()=>run(()=>model.moveBand(-1))),bandNext=button('↑ Franja',()=>run(()=>model.moveBand(1))),bandFit=button('Centrar franja',()=>run(()=>model.fit()));controls.append(band,bandBack,bandNext,bandFit);inspectorBody.append(controls);
 const measureCount=Math.max(1,notes.at(-1).measure+1),edges=engine.arcadeMeasures(full.clock,full.endBeat),measureLabel=m=>'Compás '+(m+1);
 let selected=new Set([0]),mode='note',from=notes[0].measure,to=from,page=0,busy=false;
 // Paginate the piano roll: long scores do not create an oversized DOM.
 // A page is limited to 4 measures and 96 target attacks, including dense passages.
 const pages=[];for(let i=0;i<notes.length;){const start=i,m=notes[i].measure;while(i<notes.length&&notes[i].measure<m+4&&i-start<96)i++;pages.push({start,end:i,from:m,to:notes[i-1].measure});}
 const toolbar=make('section',null,'compact-editor-toolbar'),selector=make('select');selector.setAttribute('aria-label','Selección de adaptación');
 for(const [v,t] of [['note','Nota individual'],['measure','Compás'],['phrase','Frase / varios compases']]){const o=make('option',t);o.value=v;selector.append(o)}
 const first=make('input'),last=make('input');for(const n of [first,last]){n.type='number';n.min='1';n.max=String(measureCount);n.step='1';n.inputMode='numeric';}
 const firstLabel=make('label','Desde'),lastLabel=make('label','Hasta');firstLabel.append(first);lastLabel.append(last);firstLabel.hidden=lastLabel.hidden=true;
 const modeLabel=make('label','Seleccionar');modeLabel.append(selector);toolbar.append(modeLabel,firstLabel,lastLabel);
 const modes=make('div',null,'compact-mode-buttons');modes.setAttribute('role','group');modes.setAttribute('aria-label','Alcance de selección');const modeButtons=[];for(const [v,t] of [['note','Nota'],['measure','Compás'],['phrase','Frase']]){const b=button(t,()=>{selector.value=v;selector.onchange()},'compact-mode-button');b.dataset.mode=v;modeButtons.push(b);modes.append(b)}toolbar.append(modes);
 const selectCount=make('span',null,'small muted');toolbar.append(selectCount);
 const down=button('↓ Octava',()=>run(()=>model.shift([...selected],-12))),up=button('↑ Octava',()=>run(()=>model.shift([...selected],12))),undo=button('Deshacer',()=>run(()=>model.undo())),reset=button('Restablecer automática',()=>run(()=>model.reset()));const actions=make('div',null,'compact-editor-actions');actions.append(down,up,undo);workspace.append(toolbar);inspectorBody.append(reset);
 const info=make('p','Toca una barra para seleccionarla.','small muted');inspectorBody.append(info);
 const nav=make('div',null,'compact-editor-controls'),prev=button('‹ Anterior',()=>{page--;render()}),next=button('Siguiente ›',()=>{page++;render()}),where=make('strong');nav.append(prev,where,next);workspace.append(nav);
 const scroll=make('div',null,'compact-roll-scroll'),roll=make('div',null,'compact-roll');scroll.append(roll);workspace.append(scroll);
 const legend=make('div',null,'compact-roll-legend');for(const [c,t] of [['normal','Original'],['shift','Octava adaptada'],['invalid','Fuera de rango']])legend.append(make('span',t,'legend-'+c));workspace.append(legend);
 const detail=make('div',null,'compact-editor-detail small');detail.setAttribute('aria-live','polite');inspectorBody.append(detail);
 const save=button('Guardar adaptación',async()=>{if(busy)return;try{const value=model.value();busy=true;render();await onSave?.(value);d.close('saved');}catch(e){busy=false;render(e.message||'No se pudo guardar la adaptación.');}},'button primary');
 inspectorBody.append(make('p','Solo afecta a Arcade compacto. Un mapa distinto tiene un récord independiente.','small muted'));foot.append(actions,save);
 d.append(header,body,foot);doc.body.append(d);
 const wide=root.matchMedia?.('(min-width:1000px), (min-width:700px) and (max-height:550px)');const short=root.matchMedia?.('(min-width:700px) and (max-height:550px)');
 const syncInspector=()=>{inspector.open=!!wide?.matches;if(short?.matches){inspectorBody.prepend(status,toolbar,nav);}else{workspace.prepend(status,toolbar,nav);}};syncInspector();wide?.addEventListener?.('change',syncInspector);short?.addEventListener?.('change',syncInspector);
 function exit(){if(busy)return;if(model.changed&&!root.confirm('¿Cerrar sin guardar los cambios de adaptación?'))return;d.close();}
 d.addEventListener('cancel',e=>{e.preventDefault();exit()});d.addEventListener('close',()=>{wide?.removeEventListener?.('change',syncInspector);short?.removeEventListener?.('change',syncInspector);d.remove()},{once:true});
 function run(fn){if(busy)return;try{fn();render()}catch(e){render(e.message||'No se pudo cambiar la octava.');}}
 function rangeSelect(){selected=new Set();for(let i=0;i<notes.length;i++)if(notes[i].measure>=from&&notes[i].measure<=to)selected.add(i);}
 function setRange(a,b){from=Math.max(0,Math.min(measureCount-1,a));to=Math.max(from,Math.min(measureCount-1,b));rangeSelect();}
 selector.onchange=()=>{mode=selector.value;const i=selected.values().next().value??pages[page].start;const m=notes[i].measure;if(mode==='note')selected=new Set([i]);else if(mode==='measure')setRange(m,m);else setRange(m,Math.min(m+3,measureCount-1));render();};
 first.onchange=last.onchange=()=>{const a=Math.round(Number(first.value))-1,b=Math.round(Number(last.value))-1;if(mode==='phrase'&&Number.isFinite(a)&&Number.isFinite(b)){setRange(a,b);const q=pages.findIndex(p=>p.from<=from&&p.to>=from);if(q>=0)page=q;}render();};
 function choose(i){const m=notes[i].measure;if(mode==='note')selected=new Set([i]);else if(mode==='measure')setRange(m,m);else setRange(m,Math.min(m+Math.max(1,to-from+1)-1,measureCount-1));render();}
 function render(error=''){
  const p=pages[page],draft=model.draft,keys=draft.keys;
  band.textContent=label(draft.lo)+' – '+label(draft.hi)+' · '+capacity+' blancas';bandBack.disabled=busy||!model.canMoveDown;bandNext.disabled=busy||!model.canMoveUp;bandFit.disabled=busy||!model.outside||!engine.compactWindowFor(keys,draft,capacity);
  const displaced=keys.reduce((n,m,i)=>n+(m!==notes[i].midi),0);
  status.textContent=error||(model.outside?model.outside+' notas quedan fuera de la franja. Corrige las barras rojas o desplaza la franja.':'Todas las notas caben en la franja · '+displaced+' desplazadas por octava · '+(model.manual?'Personalizada':'Automática')+(model.hasStale?' · La adaptación anterior no coincide con esta melodía.':''));
  status.classList.toggle('outside',!!error||model.outside>0);firstLabel.hidden=lastLabel.hidden=mode!=='phrase';first.value=String(from+1);last.value=String(to+1);
  for(const b of modeButtons)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
  selectCount.textContent=selected.size+' '+(selected.size===1?'nota seleccionada':'notas seleccionadas');
  down.disabled=busy||!selected.size||[...selected].some(i=>keys[i]<12);up.disabled=busy||!selected.size||[...selected].some(i=>keys[i]>115);
  undo.disabled=busy||!model.canUndo;reset.disabled=busy||!model.manual;save.disabled=busy||!model.valid||!model.changed;
  prev.disabled=page===0;next.disabled=page===pages.length-1;where.textContent=(p.from===p.to?measureLabel(p.from):measureLabel(p.from)+'–'+(p.to+1))+' · '+(page+1)+'/'+pages.length;
  const priorTop=scroll.scrollTop,priorLeft=scroll.scrollLeft,focused=doc.activeElement?.dataset?.noteIndex;
  roll.replaceChildren();
  const shown=keys.slice(p.start,p.end),lo=Math.min(draft.lo,...shown),hi=Math.max(draft.hi,...shown),rows=hi-lo+1,unit=24;
  const durationStart=targets[p.start]?.beat??full.clock.beatAt(notes[p.start].at),firstBeat=Math.max(edges[p.from]??durationStart,p.start>0&&notes[p.start-1].measure===p.from?durationStart:0);
  const endBeat=Math.max(firstBeat+.25,p.end<notes.length&&notes[p.end].measure===p.to?targets[p.end].beat:edges[p.to+1]??full.clock.beatAt(notes[p.end-1].end));
  const span=endBeat-firstBeat,px=Math.max(560,Math.min(1900,span*76)),left=60;
  roll.style.width=(px+left)+'px';roll.style.height=(rows*unit+30)+'px';
  const layers=make('div',null,'compact-roll-background');
  for(let m=hi;m>=lo;m--){const y=(hi-m)*unit+30,r=make('div',null,'compact-roll-row');r.style.top=y+'px';r.style.height=unit+'px';r.classList.toggle('in-band',m>=draft.lo&&m<=draft.hi);r.classList.toggle('black-key',[1,3,6,8,10].includes(m%12));r.append(make('span',label(m)));layers.append(r);}
  roll.append(layers);
  for(let m=p.from;m<=p.to+1;m++){const beat=edges[m];if(!Number.isFinite(beat)||beat<firstBeat||beat>=endBeat)continue;const line=make('div',null,'compact-roll-measure');line.style.left=(left+(beat-firstBeat)/span*px)+'px';line.append(make('span',String(m+1)));roll.append(line);}
  for(let i=p.start;i<p.end;i++){
   const n=notes[i],m=keys[i],start=targets[i]?.beat??full.clock.beatAt(n.at),end=full.clock.beatAt(n.end),delta=(m-n.midi)/12,shift=delta===0?'':(delta>0?'↑':'↓')+Math.abs(delta)+' ';const bar=button(shift+label(m),()=>choose(i),'compact-roll-note');
   bar.style.top=((hi-m)*unit+30)+'px';bar.style.left=(left+(start-firstBeat)/span*px)+'px';bar.style.width=Math.max(36,Math.min(end,endBeat)-start>0?(Math.min(end,endBeat)-start)/span*px-2:36)+'px';bar.classList.toggle('outside',m<draft.lo||m>draft.hi);bar.classList.toggle('shifted',!!delta);bar.setAttribute('aria-pressed',String(selected.has(i)));
   bar.title='Nota '+(i+1)+' · original '+label(n.midi)+' → tecla '+label(m)+(delta?' · '+(delta>0?'sube ':'baja ')+Math.abs(delta)+' octava(s)':'');bar.setAttribute('aria-label',bar.title);bar.dataset.noteIndex=String(i);roll.append(bar);
  }
  scroll.scrollTop=priorTop;scroll.scrollLeft=priorLeft;
  if(focused!=null)roll.querySelector('[data-note-index="'+focused+'"]')?.focus({preventScroll:true});
  const indices=[...selected];detail.replaceChildren();if(indices.length){const i=indices[0],n=notes[i],m=keys[i],delta=(m-n.midi)/12;detail.append(make('strong',indices.length===1?'Original: '+label(n.midi)+' · Tecla: '+label(m)+(delta?' ('+(delta>0?'↑':'↓')+Math.abs(delta)+' oct.)':''):'Selección: '+indices.length+' notas · '+measureLabel(notes[indices[0]].measure)+'–'+(notes[indices.at(-1)].measure+1)));detail.append(make('p',indices.length===1?'La altura que sonará seguirá siendo '+label(n.midi)+'.':'El cambio de octava se aplica a todas las notas seleccionadas. No se modificará su sonido.'));}
 }
 render();d.showModal();root.requestAnimationFrame?.(()=>{const b=roll.querySelector('[data-note-index="0"]');if(b){const y=b.offsetTop;scroll.scrollTop=Math.max(0,y-scroll.clientHeight/2);}});return d;
}
return {createModel,open};
});
