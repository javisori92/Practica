/* Menu-only navigation and accessible mouse/keyboard explanations.
   No performance surfaces or score-reader controls are changed. */
(function(){
'use strict';
const D=document,by=id=>D.getElementById(id);
const pages=new Set(['home','library','catalog','ranking','instruments']);
const activePage=()=>pages.has(D.body.dataset.page)&&!D.body.classList.contains('focus-mode');
// A definite modal height avoids the intrinsic max-content / scrolling
// child cycle in WebKit. Only these explicitly structured sheets use it.
function sizeScrollableSheet(dialog,head,scroll,footer){
 if(!dialog||!head||!scroll||!footer)return;
 let frame=0;const px=v=>parseFloat(v)||0;
 function measure(){if(!dialog.open)return;const rect=scroll.getBoundingClientRect(),scrollStyle=getComputedStyle(scroll),style=getComputedStyle(dialog),h=head.getBoundingClientRect().height,f=footer.getBoundingClientRect().height;
  const intrinsic=Math.max(px(scrollStyle.paddingTop),...[...scroll.children].filter(e=>!e.hidden&&e.getClientRects().length).map(e=>{const r=e.getBoundingClientRect(),cs=getComputedStyle(e);return r.bottom-rect.top+scroll.scrollTop+px(cs.marginBottom);}))+px(scrollStyle.paddingBottom);
  const height=Math.ceil(h+intrinsic+f+px(style.borderTopWidth)+px(style.borderBottomWidth));if(height>0&&Number.isFinite(height)&&dialog.style.getPropertyValue('--sheet-content-height')!==height+'px')dialog.style.setProperty('--sheet-content-height',height+'px');
 }
 function schedule(){if(!dialog.open||frame)return;frame=requestAnimationFrame(()=>{frame=0;measure();});}
 const observer=new MutationObserver(schedule);for(const el of [head,scroll,footer])observer.observe(el,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['hidden','open','class']});
 scroll.addEventListener('change',schedule);scroll.addEventListener('pointerup',schedule);D.fonts?.ready?.then(schedule).catch(()=>{});
 new MutationObserver(schedule).observe(dialog,{attributes:true,attributeFilter:['open']});dialog.addEventListener('close',()=>{if(frame){cancelAnimationFrame(frame);frame=0;}});
 window.addEventListener('resize',schedule,{passive:true});window.visualViewport?.addEventListener('resize',schedule,{passive:true});
 schedule();
}
function boot(){
 const meta=by('scoreMetadataDialog');sizeScrollableSheet(meta,meta?.querySelector('.score-meta-head'),meta?.querySelector('.score-meta-scroll'),meta?.querySelector('.score-meta-footer'));
 const top=D.querySelector('.top'),inner=top?.querySelector('.top-inner'),library=by('library'),rank=by('rankingPage');
 const flow=library?.querySelector('.flow-library'),catalog=by('catalogControls');
 const list=by('libraryListWrap'),title=catalog?.querySelector('.library-title');
 if(flow&&catalog&&list&&title&&!flow.querySelector('.menu-library-head')){
   const head=D.createElement('div');head.className='menu-library-head';
   const heading=flow.querySelector('.library-heading-row'),back=by('catalogBack'),step=by('catalogStep'),search=catalog.querySelector('.library-search'),instrument=by('catalogInstrument'),mic=by('catalogMic');
   // One header, regardless of browsing as cards or rows. The live search,
   // collection filters and all original event handlers are never duplicated.
   const searchRow=D.createElement('div');searchRow.className='menu-library-search-row';searchRow.append(search);const addActions=heading.querySelector('.catalog-import-actions');if(addActions)searchRow.append(addActions);head.append(back,heading,searchRow,instrument);if(step)head.append(step);flow.prepend(head);flow.append(title);flow.classList.add('menu-library-bar');
   if(mic)catalog.prepend(mic);back.setAttribute('aria-label','Menú principal');
   const tools=D.createElement('div');tools.className='library-header-actions';tools.append(by('libraryViewSwitch'));
   const options=D.createElement('button');options.type='button';options.id='libraryListOptions';options.className='button secondary';
   options.innerHTML='<svg data-lucide="sliders-horizontal" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M10 5H3" /><path d="M12 19H3" /><path d="M14 3v4" /><path d="M16 17v4" /><path d="M21 12h-9" /><path d="M21 19h-5" /><path d="M21 5h-7" /><path d="M8 10v4" /><path d="M8 12H3" /></svg>';
   const baseLabel='Filtros, carpetas y opciones de partituras';options.setAttribute('aria-label',baseLabel);options.title=baseLabel;options.setAttribute('aria-haspopup','dialog');options.setAttribute('aria-expanded','false');
   const panel=D.createElement('dialog');panel.id='libraryListOptionsDialog';panel.setAttribute('aria-labelledby','libraryListOptionsTitle');options.setAttribute('aria-controls',panel.id);
   panel.innerHTML='<header><div><h2 id="libraryListOptionsTitle" tabindex="-1">Filtros y ordenación</h2><p id="libraryOptionsCount" role="status" aria-live="polite"></p></div></header><div class="library-options-scroll" tabindex="-1"></div><footer><button class="button primary" id="libraryListOptionsDone" type="button">Listo</button></footer>';
   const scroll=panel.querySelector('.library-options-scroll'),footer=panel.querySelector('footer');
   tools.append(options);title.append(tools);library.append(panel);scroll.append(catalog);
   footer.prepend(by('libraryResetFilters'));
   // Native single-select rows expose the current value without rows of chips.
   // Preserve the original events and selected state as the sole source of truth.
   function nativeChoice(group,attribute,name,id){
     const label=D.createElement('label');label.className='library-option-row';
     const caption=D.createElement('span');caption.textContent=name;
     const select=D.createElement('select');select.id=id;
     const buttons=[...group.querySelectorAll('button['+attribute+']')];
     for(const button of buttons){const option=D.createElement('option');option.value=button.getAttribute(attribute);option.textContent=button.textContent.trim();select.append(option);}
     label.append(caption,select);group.hidden=true;
     select.addEventListener('change',()=>buttons.find(b=>b.getAttribute(attribute)===select.value)?.click());
     return {label,select,sync(){const selected=buttons.find(b=>b.getAttribute('aria-pressed')==='true');if(selected)select.value=selected.getAttribute(attribute);}};
   }
   function section(name){
     const el=D.createElement('section');el.className='library-options-section';
     const h=D.createElement('h3');h.textContent=name;el.append(h);return el;
   }
   const collection=nativeChoice(catalog.querySelector('.catalog-scope'),'data-collection','Colección','libraryCollectionSelect');
   const difficulty=nativeChoice(by('filters'),'data-filter','Dificultad','libraryDifficultySelect');
   const duration=nativeChoice(by('durationFilters'),'data-duration-filter','Duración','libraryDurationSelect');
   const browse=section('Mostrar'),filterSection=section('Filtrar'),compatibilitySection=section('Compatibilidad'),orderSection=section('Ordenar'),manageSection=section('Gestionar');
   const location=D.createElement('details');location.className='library-option-location';location.id='libraryOptionsLocation';
   location.innerHTML='<summary><span>Ubicación</span><strong id="libraryOptionsLocationName">Todas</strong></summary>';location.append(by('libraryFolders'));
   browse.append(collection.label,location);
   const detail=by('libraryDifficultyRow'),length=by('libraryDurationRow');
   detail.querySelector('.small')?.remove();detail.append(difficulty.label);
   length.querySelector('.small')?.remove();length.append(duration.label);
   filterSection.append(detail,length);
   const arcadeHint=D.createElement('p');arcadeHint.className='library-options-note';arcadeHint.textContent='En Arcade, la dificultad corresponde a la melodía que tocas.';filterSection.append(arcadeHint);
   // Existing ordering and compatibility controls are built by library-folders.
   const sortControls=by('librarySortControls');orderSection.append(sortControls);
   const compatibilityControls=D.createElement('div');compatibilityControls.id='libraryCompatibilityControls';
   const previousScope=sortControls.querySelector('label:has(input[type="checkbox"])');if(previousScope)compatibilityControls.append(previousScope);
   compatibilitySection.append(compatibilityControls);
   const onlyCompatible=D.createElement('p');onlyCompatible.id='libraryOptionsCompatible';onlyCompatible.className='library-options-note';
   compatibilitySection.append(onlyCompatible);
   const batch=D.createElement('details');batch.className='library-disclosure library-options-batch';
   batch.innerHTML='<summary>Selección e importación por lotes</summary>';batch.append(by('libraryBatchActions'));
   manageSection.append(by('libraryManagement'),batch);
   by('libraryFilterPanel').hidden=true;
   catalog.append(browse,filterSection,compatibilitySection,orderSection,manageSection);
   sizeScrollableSheet(panel,panel.querySelector('header'),scroll,footer);
   collection.select.addEventListener('change',()=>{if(['folders','books'].includes(collection.select.value))location.open=true;});
   function syncOptions(){
     collection.sync();difficulty.sync();duration.sync();
     const path=window.PracticaLibraryFolders?.path(window.PracticaLibraryFolders.state(),window.PracticaLibraryFolders.current())||[];
     const inFolder=['folders','books'].includes(collection.select.value);
     location.hidden=!inFolder;const pathName=inFolder?(path.map(f=>f.name).join(' / ')||'Elegir '+(collection.select.value==='books'?'libro':'carpeta')):'Todas';
     if(by('libraryOptionsLocationName').textContent!==pathName)by('libraryOptionsLocationName').textContent=pathName;
     const management=by('libraryManagement'),batchActions=by('libraryBatchActions');
     batch.hidden=batchActions.hidden;manageSection.hidden=management.hidden&&batchActions.hidden;
     onlyCompatible.hidden=D.body.dataset.page!=='catalog';
     const compatibility=instrument?.textContent?.trim()||'el instrumento elegido';
     const hint=D.body.dataset.flow==='arcade'?'Arcade: solo melodías que se pueden tocar con el piano táctil.':'Solo se muestran partituras compatibles con '+compatibility+'.';
     if(onlyCompatible.textContent!==hint)onlyCompatible.textContent=hint;
     arcadeHint.hidden=D.body.dataset.flow!=='arcade';filterSection.hidden=detail.hidden&&length.hidden;compatibilitySection.hidden=onlyCompatible.hidden&&!compatibilityControls.children.length;
     const count=by('pieceCount').textContent.trim(),caption=count?count+' piezas':'';
     if(by('libraryOptionsCount').textContent!==caption)by('libraryOptionsCount').textContent=caption;
   }
   by('libraryListOptionsDone').onclick=()=>panel.close();
   options.onclick=()=>{if(!panel.open){
     syncOptions();location.open=!location.hidden&&!window.PracticaLibraryFolders?.current();
     if(!batch.hidden)batch.open=by('libraryBatchToggle')?.getAttribute('aria-pressed')==='true';
     by('libraryManagement').open=false;
     panel.showModal();scroll.scrollTop=0;options.setAttribute('aria-expanded','true');
     // Keep the first field available to keyboard users without opening the picker.
     by('libraryListOptionsTitle').focus({preventScroll:true});
   }};
   panel.addEventListener('close',()=>{options.setAttribute('aria-expanded','false');if(options.getClientRects().length)options.focus({preventScroll:true});});
   by('libraryResetFilters').addEventListener('click',()=>{syncOptions();scroll.scrollTop=0;});
   by('libraryBatchToggle')?.addEventListener('click',()=>{if(!batch.hidden&&by('libraryBatchToggle').getAttribute('aria-pressed')==='true')batch.open=true;});
   new MutationObserver(syncOptions).observe(by('pieceCount'),{childList:true,characterData:true,subtree:true});
   new MutationObserver(syncOptions).observe(instrument,{childList:true,characterData:true,subtree:true});
   function indicator(){
      const labels=[],collection=catalog.querySelector('[data-collection][aria-pressed="true"]'),difficulty=catalog.querySelector('[data-filter][aria-pressed="true"]'),sort=catalog.querySelector('#librarySortControls select');
      if(collection&&collection.dataset.collection!=='all')labels.push(collection.textContent.trim());
      if(difficulty&&difficulty.dataset.filter!=='all')labels.push(difficulty.textContent.trim());
      const duration=catalog.querySelector('[data-duration-filter][aria-pressed="true"]');if(duration&&duration.dataset.durationFilter!=='all')labels.push(duration.textContent.trim());
      if(sort&&sort.value!==(D.body.dataset.flow==='arcade'?'recent':'default'))labels.push('Orden: '+sort.selectedOptions[0]?.textContent.trim());
      if(catalog.querySelector('#libraryCompatibilityControls input:checked'))labels.push('Solo mi instrumento');
      if(by('libraryBatchToggle')?.getAttribute('aria-pressed')==='true')labels.push('Selección de lote');
      options.classList.toggle('has-library-options',labels.length>0);const caption=labels.length?baseLabel+' · '+labels.join(', '):baseLabel;options.setAttribute('aria-label',caption);options.title=caption;
   }
   const visible=()=>['library','catalog'].includes(D.body.dataset.page)&&!list.hidden&&!D.body.classList.contains('focus-mode');
   let active=false;
   function syncListViewport(){
     const next=visible(),within=['library','catalog'].includes(D.body.dataset.page);
     if(!within&&panel.open)panel.close();
     if(next!==active){active=next;D.body.classList.toggle('library-list-viewport',active);if(active)window.scrollTo(0,0);}
     indicator();syncOptions();
   }
   new MutationObserver(syncListViewport).observe(list,{attributes:true,attributeFilter:['hidden']});
   new MutationObserver(syncListViewport).observe(D.body,{attributes:true,attributeFilter:['data-page','class']});
   const observeOptions=()=>{indicator();syncOptions();};
   const observer=new MutationObserver(observeOptions);
   for(const node of [catalog.querySelector('.catalog-scope'),by('filters'),by('durationFilters'),by('libraryFolders'),by('librarySortControls'),compatibilityControls,by('libraryManagement'),by('libraryBatchActions'),detail,length])observer.observe(node,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-pressed','hidden']});
   catalog.addEventListener('change',observeOptions);
   // Selecting a batch is performed on the visible cards or rows, not inside
   // the options dialog. Reopen this same panel to export or clear it.
   by('libraryBatchToggle')?.addEventListener('click',()=>{if(panel.open&&by('libraryBatchToggle').getAttribute('aria-pressed')==='true')panel.close();});
   syncListViewport();
 }
 const rankTabs=rank?.querySelector('.rank-tabs');
 let rankBar=rank?.querySelector('.menu-rank-bar');
 if(rank&&rankTabs&&!rankBar){
   rankBar=D.createElement('div');rankBar.className='menu-rank-bar';
   const header=D.createElement('div');header.className='menu-rank-head';
   const back=rank.querySelector('[data-back="home"]'),title=rank.querySelector('h1'),overline=rank.querySelector('.overline');
   rank.prepend(rankBar);header.append(back,title);if(overline)header.append(overline);
   back.setAttribute('aria-label','Menú principal');rankBar.append(header,rankTabs);
 }
 function measure(){
   if(!top||!inner||D.body.classList.contains('focus-mode')||!top.getClientRects().length)return;
   const h=Math.ceil(top.getBoundingClientRect().height);
   D.documentElement.style.setProperty('--menu-top-height',h+'px');
   const local=D.body.dataset.page==='ranking'?rankBar:['library','catalog'].includes(D.body.dataset.page)?flow:null;
   D.documentElement.style.setProperty('--menu-scroll-clearance',Math.ceil(h+(local?.getBoundingClientRect().height||0)+8)+'px');
   if(!activePage())return;
   const account=by('usersTrigger');if(!account)return;
   // Measure the full label independently of the current icon/text state,
   // so resizing cannot repeatedly alternate between those states.
   const c=D.createElement('canvas').getContext('2d');if(!c)return;
   const px=parseFloat(getComputedStyle(D.documentElement).fontSize)||16;
   c.font='700 '+px*.86+'px '+getComputedStyle(account).fontFamily;
   const needed=Math.ceil(c.measureText(account.textContent||'Usuarios').width)+24;
   const nav=by('navHome'),help=by('help'),brand=by('homeBrand'),style=getComputedStyle(inner);
   const gap=parseFloat(style.columnGap)||0,padding=(parseFloat(style.paddingLeft)||0)+(parseFloat(style.paddingRight)||0);
   const navWidth=nav&&nav.getClientRects().length?Math.max(48,nav.offsetWidth):0;
   // Preserve the logo and app name, even in a narrow menu.
   const brandMin=inner.clientWidth>800?190:Math.max(99,Math.ceil(px*5.8));
   const available=inner.clientWidth-padding-brandMin-(help?.offsetWidth||48)-navWidth-gap*(navWidth?3:2);
   inner.classList.toggle('menu-profile-icon',needed>available);
 }
 if(typeof ResizeObserver==='function'){const ro=new ResizeObserver(measure);for(const n of [top,inner,flow,rankBar])if(n)ro.observe(n);}
 window.addEventListener('resize',measure);
 new MutationObserver(measure).observe(D.body,{attributes:true,attributeFilter:['data-page','class']});
 if(inner)new MutationObserver(measure).observe(inner,{childList:true,subtree:true,characterData:true});
 measure();

 const fine=window.matchMedia('(hover: hover) and (pointer: fine)');
 const definitions=[
  ['#homeBrand','Volver al inicio de Práctica.'],['#navHome,#catalogBack,#rankingPage [data-back="home"],#instrumentsPage [data-back="home"]','Volver al menú principal.'],
  ['#usersTrigger','Elegir, crear o gestionar perfiles y sus copias de seguridad.'],['#help','Consultar la ayuda y el funcionamiento de Práctica.'],
  ['#newLesson','Elegir una partitura para practicar notas, ritmo o interpretación completa.'],['#resumeLesson','Continuar la última práctica con sus ajustes.'],['#homePage [data-flow="recital"]','Interpretar una pieza completa a su tempo original.'],
  ['#homeArcade','Jugar al reto de precisión y superar tus récords.'],['#homePage [data-flow="player"]','Escuchar una partitura siguiendo su representación musical.'],
  ['#homePage [data-page="library"]','Abrir la biblioteca de partituras, libros y carpetas.'],['#homePage [data-page="ranking"]','Consultar resultados, récords e historial.'],
  ['#scoreFilesOpen','Crear una partitura, importar para editar o abrir el editor.'],['#micSettingsOpen','Configurar sonido, micrófono, lectura y preferencias.'],
  ['#recitalRecordingsOpen','Revisar las interpretaciones guardadas.'],['#pianoFreeOpen,#windFreeOpen','Tocar libremente y registrar una interpretación.'],['#installPractice','Instalar Práctica en este dispositivo.'],
  ['#addScoreOpen','Añadir archivos, escanear partituras o crearlas en el editor.'],['#search','Buscar por título, autor, carpeta u otros datos del repertorio.'],
  ['#library [data-collection="all"]','Mostrar todo el repertorio disponible.'],['#library [data-collection="folders"]','Explorar las carpetas del repertorio.'],['#library [data-collection="books"]','Explorar los libros de lecciones.'],['#library [data-collection="favorites"]','Ver las partituras marcadas como favoritas.'],['#library [data-collection="recent"]','Volver a las partituras abiertas recientemente.'],
  ['#libraryFilterSummary','Abrir los filtros de dificultad y las opciones de ordenación.'],['#libraryManagement>summary','Crear, renombrar o gestionar carpetas y libros.'],
  ['#libraryViewSwitch [data-library-view="cards"]','Mostrar las partituras como tarjetas.'],['#libraryViewSwitch [data-library-view="list"]','Mostrar las partituras en una lista con columnas.'],
  ['#libraryBatchToggle','Seleccionar varias partituras para trabajar con ellas juntas.'],['#libraryBatchImport','Importar un lote de partituras.'],['#libraryBatchExport','Exportar las partituras seleccionadas.'],['#libraryBatchAll','Seleccionar todos los resultados visibles.'],['#libraryBatchClear','Quitar la selección del lote.'],
  ['#rankTabSummary','Ver los últimos intentos y la actividad de hoy.'],['#rankTabMarks','Comparar mejores puntuaciones con criterios equivalentes.'],['#rankTabHistory','Revisar intentos y evolución de una partitura.'],['#rankFilterPanel>summary','Elegir usuario, instrumento, partitura y criterios del ranking.'],['#rankFilterDone','Cerrar los filtros manteniendo la selección.'],['#rankSeries','Elegir la serie de intentos que se muestra en el gráfico.'],
  ['#settingsBack','Volver a las categorías de ajustes.'],['#micSettingsSave','Guardar los ajustes elegidos.'],['#micSettingsCancel','Descartar los cambios de esta pantalla.'],['#micSettingsClose','Cerrar el menú de ajustes.'],
  ['#settingsTab-entry','Configurar la entrada de micrófono, sensibilidad y afinación.'],['#settingsTab-sound','Configurar la salida de audio y el volumen.'],['#settingsTab-reading','Configurar el aspecto de las partituras y las ayudas de lectura.'],['#settingsTab-piano','Configurar el teclado y ayudas para piano.'],['#settingsTab-sync','Calibrar la sincronización de pulsaciones y sonido.'],['#settingsTab-backup','Gestionar perfiles, estadísticas y copias de seguridad.']
 ];
 const allowedScope=e=>!!e.closest('#usersDialog,#micSettingsDialog')||activePage()&&!!e.closest('.top,#homePage,#library,#rankingPage,#instrumentsPage');
 const targetOf=n=>n instanceof Element?n.closest('button,summary,select,input[type="search"],a'):null;
 function textFor(e){
   if(!e||!allowedScope(e)||e.disabled)return '';
   for(const [selector,txt] of definitions)if(e.matches(selector))return e.id==='usersTrigger'&&e.title?e.title+' · '+txt:txt;
   if(e.matches('#library [data-favorite],#usersDialog button[aria-label],#micSettingsDialog button[aria-label]'))return e.getAttribute('aria-label')||e.title||'';
   // An existing explanatory title is reused, not duplicated.
   return e.getAttribute('title')||'';
 }
 let timer=0,tip=null,current=null,planned=null,priorTitle=null,priorDesc=null;
 function hide(){
   clearTimeout(timer);timer=0;planned=null;
   if(current){if(priorTitle!==null&&!current.hasAttribute('title'))current.setAttribute('title',priorTitle);
     if(priorDesc!==null)current.setAttribute('aria-describedby',priorDesc);else current.removeAttribute('aria-describedby');}
   tip?.remove();current=tip=null;priorTitle=priorDesc=null;
 }
 function show(e){
   if(!fine.matches||!e.isConnected||!e.getClientRects().length)return;
   const text=textFor(e);if(!text)return;
   hide();current=e;priorTitle=e.getAttribute('title');priorDesc=e.getAttribute('aria-describedby');
   if(priorTitle!==null)e.removeAttribute('title');
   tip=D.createElement('div');tip.id='menuHoverTooltip';tip.className='menu-hover-tooltip';tip.setAttribute('role','tooltip');tip.textContent=text;
   const modal=e.closest('dialog[open]');(modal||D.body).append(tip);
   e.setAttribute('aria-describedby',[priorDesc,tip.id].filter(Boolean).join(' '));
   const r=e.getBoundingClientRect(),m=modal?.getBoundingClientRect(),left=Math.max(8,(m?.left||0)+8),right=Math.min(innerWidth-8,(m?.right||innerWidth)-8);
   tip.style.maxWidth=Math.max(100,Math.min(300,right-left))+'px';
   const t=tip.getBoundingClientRect(),topLimit=Math.max(8,(m?.top||0)+8),bottomLimit=Math.min(innerHeight-8,(m?.bottom||innerHeight)-8);
   let y=r.bottom+8;if(y+t.height>bottomLimit)y=Math.max(topLimit,r.top-t.height-8);
   tip.style.left=Math.max(left,Math.min(right-t.width,r.left+(r.width-t.width)/2))+'px';tip.style.top=y+'px';
 }
 D.addEventListener('pointerover',e=>{if(!fine.matches||e.pointerType!=='mouse')return;const el=targetOf(e.target);if(!textFor(el)||el===current||el===planned)return;hide();planned=el;timer=setTimeout(()=>show(el),380);});
 D.addEventListener('pointerout',e=>{const el=targetOf(e.target);if((el===current||el===planned)&&!el?.contains(e.relatedTarget))hide();});
 D.addEventListener('focusin',e=>{const el=targetOf(e.target);if(fine.matches&&el?.matches(':focus-visible')&&textFor(el))show(el);});
 D.addEventListener('focusout',e=>{if(e.target===current)hide();});
 D.addEventListener('pointerdown',hide,true);
 D.addEventListener('keydown',e=>{if(e.key==='Escape')hide();},true);
 D.addEventListener('scroll',hide,true);window.addEventListener('resize',hide);
 fine.addEventListener?.('change',hide);
}
const startWhenReady=()=>Promise.resolve(window.PracticaAppReady).then(boot);if(D.readyState==='loading')D.addEventListener('DOMContentLoaded',startWhenReady,{once:true});else startWhenReady();
})();
