/* One document workspace; edit existing source parts or the independent Arcade melody. */
(function(root){
'use strict';
const doc=()=>root.document,parse=xml=>root.PracticaVoiceTrack.parseDoc(xml),serialize=d=>new root.XMLSerializer().serializeToString(d),kids=(x,k)=>Array.from(x?.children||[]).filter(n=>!k||n.localName===k),child=(x,k)=>kids(x,k)[0];
const txt=(x,k)=>child(x,k)?.textContent?.trim()||'';
function partsOf(xml){
 const d=parse(xml),r=d.documentElement,infos=kids(child(r,'part-list'),'score-part');
 return kids(r,'part').map((p,i)=>{const id=p.getAttribute('id'),info=infos.find(x=>x.getAttribute('id')===id);return {id,name:txt(info,'part-name')||'Pista '+(i+1),count:kids(p,'measure').length,notes:[...p.querySelectorAll('note')].filter(n=>!child(n,'rest')&&!child(n,'grace')).length}});
}
function hasParts(xml){try{return partsOf(xml).length>1;}catch{return false;}}
function project(xml,id){return root.PracticaVoiceTrack.project({doc:parse(xml),id});}
function partMeter(xml){const d=parse(xml),p=kids(d.documentElement,'part')[0];if(!p)throw Error('No hay parte editable.');let meter=[4,4],div=1;return kids(p,'measure').map(m=>{let pos=0,extent=0,last=0;
 for(const n of kids(m)){if(n.localName==='attributes'){if(txt(n,'divisions'))div=Number(txt(n,'divisions'));const t=child(n,'time');if(t)meter=[Number(txt(t,'beats')),Number(txt(t,'beat-type'))];}
 else if(n.localName==='note'&&!child(n,'grace')){const dur=Number(txt(n,'duration'))/div;if(!child(n,'chord')){last=pos;pos+=dur;}extent=Math.max(extent,child(n,'chord')?last+dur:pos);}
 else if(['backup','forward'].includes(n.localName)){pos+=(n.localName==='backup'?-1:1)*Number(txt(n,'duration'))/div;extent=Math.max(extent,pos);}}
 return [m.getAttribute('number')||'',meter.join('/'),m.getAttribute('implicit')==='yes'||m.getAttribute('data-pulso-partial')==='yes',extent];});}
function merge(xml,id,edited){
 const original=project(xml,id),before=partMeter(original),after=partMeter(edited);
 if(before.length!==after.length||before.some((m,i)=>m[0]!==after[i][0]||m[1]!==after[i][1]||m[2]!==after[i][2]||Math.abs(m[3]-after[i][3])>1e-5))throw Error('El compás y duración de cada pista deben seguir sincronizados. No se aplicó ningún cambio.');
 const model={doc:parse(xml),id},p=kids(parse(edited).documentElement,'part')[0];root.PracticaVoiceTrack.replaceVoice(model,p);return serialize(model.doc);
}
function setTitle(xml,title){const d=parse(xml),r=d.documentElement,t=child(r,'movement-title')||child(child(r,'work'),'work-title');if(t)t.textContent=title;else{const n=d.createElementNS(r.namespaceURI,'movement-title');n.textContent=title;r.insertBefore(n,[...r.children].find(x=>['identification','defaults','credit','part-list','part'].includes(x.localName))||null);}return serialize(d);}
function el(tag,cls='',text=''){const e=doc().createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e;}
function button(text,action,cls=''){const b=el('button','ew-button '+cls,text);b.type='button';b.onclick=action;return b;}
function ico(b,kind,label){b.setAttribute('aria-label',label);b.title=label;return root.PulsoPianoEditor?.editorIcon?.(b,kind,label,{caption:label})||b;}
async function open(options={}){
 if(!hasParts(options.xml)||options.pages?.length||options.forceReview)return root.PulsoEditor.open(options);
 if(doc().querySelector('.ew-dialog[open]'))throw Error('Ya tienes un documento abierto.');
 let xml=options.xml,parsed=await root.PulsoImport.read(new File([xml],'editor.musicxml')),selection=partsOf(xml)[0].id,measure=Math.max(0,Number(options.initialMeasure)||0),page=Math.floor(measure/8),dirty=!!options.initialDirty,busy=false,childOpen=false,view='tracks',closing=false,undo=[],redo=[],previewCtx=null,previewTimer=null;
 const dlg=el('dialog','ew-dialog'),head=el('header','ew-head'),title=el('div','ew-heading'),h=el('h2','',options.initialTitle||parsed.title||'Partitura'),eyebrow=el('small','','EDITOR · DOCUMENTO'),close=button('Cerrar',cancel,'ew-link'),save=button('Guardar copia',persist,'ew-primary');
 dlg.setAttribute('aria-label','Editor musical');title.append(eyebrow,h);head.append(close,title,save);
 const tabs=el('nav','ew-tabs'),tabTracks=button('Pistas',()=>{view='tracks';draw()}),tabArcade=button('Arcade',()=>{view='arcade';draw()});tabs.setAttribute('aria-label','Espacio de trabajo');tabs.append(tabTracks,tabArcade);
 const body=el('main','ew-body'),status=el('p','ew-status');status.setAttribute('role','status');
 const info=el('aside','ew-inspector'),timeline=el('section','ew-timeline'),board=el('div','ew-board'),bottom=el('footer','ew-dock'),pageNav=el('div','ew-page-nav');
 const prev=button('‹',()=>{page=Math.max(0,page-1);draw()}),next=button('›',()=>{page++;draw()}),paging=el('span');prev.setAttribute('aria-label','Compases anteriores');next.setAttribute('aria-label','Compases siguientes');pageNav.append(prev,paging,next);timeline.append(pageNav,board);
 const edit=ico(button('Editar',editPart),'note','Editar pista'),listen=ico(button('Escuchar',preview),'play','Escuchar pista'),editArcade=button('Melodía Arcade',arcade,'ew-primary'),und=ico(button('Deshacer',()=>swap(undo,redo)),'undo','Deshacer'),red=ico(button('Rehacer',()=>swap(redo,undo)),'redo','Rehacer'),settings=el('details','ew-settings'),summary=el('summary','','Más opciones'),fields=el('div','ew-settings-body'),name=el('input');name.value=h.textContent;name.maxLength=90;name.setAttribute('aria-label','Título del documento');name.onchange=()=>{const v=name.value.trim();if(v&&v!==h.textContent){remember();xml=setTitle(xml,v);h.textContent=v;dirty=true;draw()}};const nameLabel=el('label','','Título');nameLabel.append(name);fields.append(nameLabel);
 const exportBtn=button('Guardar MusicXML…',async()=>{try{if(options.onSaveFile)await options.onSaveFile({xml,title:name.value});else await root.PracticaScoreFiles.saveAs(xml,{title:name.value})}catch(e){message(e.message)}});fields.append(exportBtn);
 if(options.onExportNative)fields.append(button('Exportar MuseScore',async()=>{try{const blob=await options.onExportNative({xml,title:name.value});if(blob){const url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download=(name.value||'Partitura')+'.mscz';a.click();setTimeout(()=>URL.revokeObjectURL(url),20000)}}catch(e){message(e.message)}}));
 if(options.onExportHtml)fields.append(button('Exportar HTML',async()=>{try{await options.onExportHtml({xml,title:name.value})}catch(e){message(e.message)}}));
 settings.append(summary,fields);bottom.append(edit,listen,und,red,settings);
 body.append(timeline,info);dlg.append(head,tabs,status,body,bottom);doc().body.append(dlg);
 function message(t=''){status.textContent=t;}
 function remember(){undo.push(xml);if(undo.length>24)undo.shift();redo=[];}
 async function swap(from,to){if(!from.length||busy)return;stopPreview();to.push(xml);xml=from.pop();parsed=await root.PulsoImport.read(new File([xml],'editor.musicxml'));dirty=true;draw();}
 function listenText(text){listen.setAttribute('aria-label',text);listen.title=text;const caption=listen.querySelector('.pse-icon-caption');if(caption)caption.textContent=text==='Detener'?'Detener':'Escuchar';else listen.textContent=text;}
 function stopPreview(){if(previewTimer)clearTimeout(previewTimer);previewTimer=null;if(previewCtx){previewCtx.close().catch(()=>{});previewCtx=null;}listenText('Escuchar pista');}
 async function preview(){if(previewCtx){stopPreview();return;}try{
   const C=root.AudioContext||root.webkitAudioContext;if(!C)throw Error('No hay reproducción de audio disponible.');
   const context=previewCtx=new C();listenText('Detener');root.PulsoTimbres?.setContextPianoBank?.(context,'msbasic');await context.resume();
   if(previewCtx!==context)return;
   const start=parsed.notation?.measureStarts?.[measure]||0,end=parsed.notation?.measureStarts?.[Math.min(measure+4,(parsed.notation?.measureStarts?.length||1)-1)]||parsed.notation?.end||start+4,notes=parsed.tracks.filter(t=>t.xmlPart===selection&&!t.compositeTrack&&!t.pianoHand&&!t.reduction).flatMap(t=>(t.notes||[]).map(n=>({...n,midi:n.midi+(root.PulsoScanBridge?.sourceTranspose?.(parsed,t)||t.transpose||0),timbre:t.soundInstrument||'piano'}))).filter(n=>n.beat<end&&n.beat+n.duration>start).slice(0,300);
   if(!notes.length){stopPreview();message('No hay notas en este fragmento.');return;}
   const timbres=[...new Set(notes.map(n=>n.timbre))];if(root.PulsoTimbres?.prepare){message('Preparando sonidos MS Basic…');await Promise.race([Promise.allSettled(timbres.map(t=>root.PulsoTimbres.prepare(context,t))),new Promise(r=>setTimeout(r,8000))]);}if(previewCtx!==context)return;const fallback=timbres.some(t=>root.PulsoTimbres?.activeBank&&root.PulsoTimbres.activeBank(context,t)!=='msbasic');message(fallback?'Sonido de respaldo temporal.':'');const q=60/(parsed.bpm||90),at=context.currentTime+.06;for(const n of notes){const startAt=at+Math.max(0,n.beat-start)*q,duration=Math.max(.035,(Math.min(end,n.beat+n.duration)-Math.max(start,n.beat))*q);try{const sampled=root.PulsoTimbres?.play(context,n.midi,startAt,duration,'guide',false,null,context.destination,n.timbre);if(sampled)continue;}catch{}const o=context.createOscillator(),g=context.createGain(),a=at+Math.max(0,n.beat-start)*q,d=Math.max(.035,(Math.min(end,n.beat+n.duration)-Math.max(start,n.beat))*q);o.type='triangle';o.frequency.value=440*2**((n.midi-69)/12);g.gain.setValueAtTime(0,a);g.gain.linearRampToValueAtTime(.035,a+.015);g.gain.setValueAtTime(.035,Math.max(a+.016,a+d-.025));g.gain.linearRampToValueAtTime(0,a+d+.035);o.connect(g);g.connect(context.destination);o.start(a);o.stop(a+d+.04);}
   listenText('Detener');previewTimer=setTimeout(stopPreview,Math.max(1000,(end-start)*q*1000+120));
  }catch(e){stopPreview();message(e.message)}}
 function draw(){
  if(!dlg.isConnected)return;const rows=partsOf(xml),starts=parsed.notation?.measureStarts||[],edges=[...starts,parsed.notation?.end],count=Math.max(...rows.map(p=>p.count),1),from=Math.min(page*8,Math.floor((count-1)/8)*8),to=Math.min(count,from+8);page=Math.floor(from/8);if(!rows.some(p=>p.id===selection))selection=rows[0].id;
  tabTracks.setAttribute('aria-pressed',String(view==='tracks'));tabArcade.setAttribute('aria-pressed',String(view==='arcade'));paging.textContent='Compases '+(from+1)+'–'+to+' / '+count;prev.disabled=from===0;next.disabled=to>=count;
  board.replaceChildren();board.style.setProperty('--ew-columns',String(to-from));
  const ruler=el('div','ew-track-row ew-ruler');ruler.append(el('div','ew-track-name','Pistas'));for(let i=from;i<to;i++)ruler.append(el('span','ew-measure-label',String(i+1)));board.append(ruler);
  let principal=null;try{const cfg=root.PracticaVoiceTrack.readMetadata(xml,parsed);if(cfg)parsed.arcadePrincipal=cfg;principal=parsed.tracks[root.PracticaVoiceTrack.principalIndex(parsed)]?.xmlPart||null}catch{message('Los cambios afectan a la configuración Arcade. Revísala antes de guardar.');}
  for(const [index,p] of rows.entries()){
   const row=el('div','ew-track-row');row.dataset.selected=String(selection===p.id);const active=el('span','ew-track-dot');active.style.background=['#347950','#447fbd','#a86b32','#8c59ac'][index%4];const label=button(p.name,()=>{stopPreview();selection=p.id;draw()},'ew-track-name');label.prepend(active);label.setAttribute('aria-pressed',String(selection===p.id));row.append(label);
   const notes=parsed.tracks.filter(t=>t.xmlPart===p.id&&!t.compositeTrack&&!t.pianoHand&&!t.reduction).flatMap(t=>t.notes||[]);
   for(let i=from;i<to;i++){const a=edges[i],z=edges[i+1],inBar=notes.filter(n=>Number.isFinite(a)&&Number.isFinite(z)&&n.beat<z&&n.beat+n.duration>a),b=button('',()=>{stopPreview();selection=p.id;measure=i;draw()},'ew-region');b.setAttribute('aria-label',p.name+', compás '+(i+1)+', '+inBar.length+' notas');b.setAttribute('aria-pressed',String(selection===p.id&&measure===i));if(inBar.length){b.classList.add('filled');b.style.setProperty('--track-color',['#347950','#447fbd','#a86b32','#8c59ac'][index%4]);const roll=el('span','ew-mini-roll');const lo=Math.min(...inBar.map(n=>n.midi)),hi=Math.max(...inBar.map(n=>n.midi));for(const n of inBar.slice(0,80)){const line=el('i');line.style.left=(100*Math.max(0,n.beat-a)/(z-a))+'%';line.style.width=Math.max(4,100*(Math.min(z,n.beat+n.duration)-Math.max(a,n.beat))/(z-a))+'%';line.style.top=(10+80*(hi-n.midi)/Math.max(1,hi-lo))+'%';roll.append(line);}b.append(roll)}else b.textContent='–';row.append(b);}board.append(row);
  }
  info.replaceChildren(el('small','ew-kicker',view==='arcade'?'RETO ARCADE':'PISTA SELECCIONADA'),el('h3','',rows.find(p=>p.id===selection)?.name||'Pista'));
  if(view==='arcade'){info.append(el('p','','Melodía principal sugerida: '+(rows.find(p=>p.id===principal)?.name||'Por seleccionar')+'. Las notas asignadas se reservan al jugador y no alteran la partitura original.'),editArcade);edit.hidden=true;}
  else{info.append(el('p','','Compás '+(measure+1)+' · '+(rows.find(p=>p.id===selection)?.notes||0)+' notas en la pista'),el('p','ew-hint','Selecciona una pista y un compás. Edita sus notas sin modificar las demás.' ));edit.hidden=false;}
  tabArcade.hidden=!root.PracticaVoiceTrack.candidate(xml);
  und.disabled=!undo.length;red.disabled=!redo.length;save.disabled=busy||typeof options.onSave!=='function';save.setAttribute('aria-label',options.saveLabel||'Guardar copia');save.title=options.saveLabel||'Guardar copia';save.textContent='Guardar';
 }
 async function refresh(next){const p=await root.PulsoImport.read(new File([next],'editor.musicxml'));remember();xml=next;parsed=p;dirty=true;message('Cambios en el borrador. Guarda la obra completa cuando termines.');}
 function reopen(){childOpen=false;if(!closing&&!dlg.open){draw();dlg.showModal()}}
 async function editPart(){if(busy)return;stopPreview();try{let cfg=null;try{cfg=root.PracticaVoiceTrack.readMetadata(xml,parsed)}catch{}const guide=cfg&&cfg.kind!=='source'&&root.PracticaVoiceTrack.choices(parsed).find(r=>r.id===cfg.trackId);if(guide?.t.xmlPart===selection)return arcade();const part=project(xml,selection),id=selection;
  if(!root.PulsoPianoEditor.candidate(part)&&!root.PulsoPianoEditor.monoCandidate(part))throw Error('Esta pista tiene una estructura que el editor no puede modificar con seguridad. Se conserva intacta.');
  childOpen=true;dlg.close('edit');root.PulsoPianoEditor.open({xml:part,mono:!root.PulsoPianoEditor.candidate(part),partDraft:true,partLabel:partsOf(xml).find(p=>p.id===id)?.name,initialMeasure:measure,initialTitle:name.value,commonMeterTempo:true,fixedMeasureCount:true,saveLabel:'Aplicar',onSave:async v=>refresh(merge(xml,id,v.xml)),onClose:reopen});
 }catch(e){reopen();message(e.message)}}
 async function arcade(){if(busy)return;stopPreview();try{let draft=xml;try{root.PracticaVoiceTrack.readMetadata(xml,parsed)}catch{if(!root.confirm('La edición cambió notas asignadas a Arcade. ¿Volver a elegir la melodía sin conservar las asignaciones antiguas?'))return;const d=parse(xml);for(const n of d.querySelectorAll('miscellaneous-field[name="practica-arcade-principal-v1"]'))n.remove();draft=serialize(d);}
 childOpen=true;dlg.close('edit');await root.PulsoScanBridge.openVoiceEditor(draft,{initialTitle:name.value,saveLabel:'Aplicar configuración Arcade',onSave:async v=>refresh(v.xml),onClose:reopen});}catch(e){reopen();message(e.message)}}
 async function persist(){if(busy||!options.onSave)return;try{busy=true;save.disabled=true;const final=setTitle(xml,name.value.trim()||'Partitura');try{root.PracticaVoiceTrack.readMetadata(final,parsed)}catch{throw Error('Revisa la configuración Arcade antes de guardar: se han editado notas asignadas.');}await options.onSave({xml:final,title:name.value.trim(),piano:true});dirty=false;closing=true;dlg.close('saved');}catch(e){message(e.message)}finally{busy=false;save.disabled=false}}
 function cancel(){if(busy)return;if(dirty&&!root.confirm('¿Cerrar sin guardar los cambios del documento?'))return;closing=true;dlg.close('cancel');}
 dlg.addEventListener('cancel',e=>{e.preventDefault();cancel()});dlg.addEventListener('close',()=>{if(childOpen||dlg.open)return;stopPreview();dlg.remove();options.onClose?.(dlg.returnValue)});
 draw();dlg.showModal();return {element:dlg,close:cancel};
}
root.PracticaEditorWorkspace=Object.freeze({open,hasParts,partsOf,project,merge,partMeter});
})(globalThis);
