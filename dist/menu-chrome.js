/* Menu-only navigation and accessible mouse/keyboard explanations.
   No performance surfaces or score-reader controls are changed. */
(function(){
'use strict';
const D=document,by=id=>D.getElementById(id);
const pages=new Set(['home','library','catalog','ranking','instruments']);
const activePage=()=>pages.has(D.body.dataset.page)&&!D.body.classList.contains('focus-mode');
function boot(){
 const top=D.querySelector('.top'),inner=top?.querySelector('.top-inner'),library=by('library'),rank=by('rankingPage');
 const flow=library?.querySelector('.flow-library'),catalog=by('catalogControls');
 if(flow&&catalog&&!flow.querySelector('.menu-library-head')){
   const head=D.createElement('div');head.className='menu-library-head';
   const heading=flow.querySelector('.library-heading-row'),back=by('catalogBack'),step=by('catalogStep');
   head.append(back,heading);flow.prepend(head);if(step)head.append(step);
   const tools=D.createElement('div');tools.className='menu-library-tools';
   for(const node of [catalog.querySelector('.library-search'),catalog.querySelector('.catalog-scope')])if(node)tools.append(node);
   flow.append(tools);flow.classList.add('menu-library-bar');
   // The explanatory paragraph is content, never part of a sticky toolbar.
   for(const id of ['catalogMic','catalogInstrument']){const node=by(id);if(node)catalog.prepend(node);}
   back.setAttribute('aria-label','Menú principal');
 }
 // In list view the repertoire is one viewport, not a document with a nested
 // scrolling table. Keep the existing controls (and their handlers) in a
 // modal options panel so filters/folders never steal the list's height.
 const list=by('libraryListWrap'),title=catalog?.querySelector('.library-title');
 if(library&&catalog&&list&&title){
   const titlePlace=D.createComment('library title position');
   const catalogPlace=D.createComment('catalog controls position');
   title.before(titlePlace);catalog.before(catalogPlace);
   const options=D.createElement('button');options.type='button';options.id='libraryListOptions';options.className='button secondary';options.hidden=true;
   options.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="2" fill="currentColor"/><circle cx="16" cy="12" r="2" fill="currentColor"/><circle cx="10" cy="18" r="2" fill="currentColor"/></svg><span>Opciones</span>';
   options.setAttribute('aria-label','Filtros, carpetas y opciones de partituras');options.title='Filtros, carpetas y opciones';options.setAttribute('aria-haspopup','dialog');
   const panel=D.createElement('dialog');panel.id='libraryListOptionsDialog';panel.setAttribute('aria-labelledby','libraryListOptionsTitle');options.setAttribute('aria-controls',panel.id);
   panel.innerHTML='<header><h2 id="libraryListOptionsTitle">Opciones de partituras</h2><button class="button secondary" id="libraryListOptionsDone" type="button">Listo</button></header>';
   library.append(panel);title.append(options);
   panel.querySelector('button').onclick=()=>panel.close();
   options.onclick=()=>{if(!panel.open){panel.showModal();panel.scrollTop=0;}};
   const visible=()=>['library','catalog'].includes(D.body.dataset.page)&&!list.hidden&&!D.body.classList.contains('focus-mode');
   let active=false;
   function syncListViewport(){
     const next=visible();if(next===active)return;active=next;
     if(active){
       catalogPlace.after(title);panel.append(catalog);options.hidden=false;D.body.classList.add('library-list-viewport');
       window.scrollTo(0,0);
     }else{
       if(panel.open)panel.close();
       catalogPlace.after(catalog);titlePlace.after(title);options.hidden=true;D.body.classList.remove('library-list-viewport');
     }
   }
   new MutationObserver(syncListViewport).observe(list,{attributes:true,attributeFilter:['hidden']});
   new MutationObserver(syncListViewport).observe(D.body,{attributes:true,attributeFilter:['data-page','class']});
   flow?.addEventListener('click',e=>{
     if(!active)return;
     const scope=e.target.closest('[data-collection]');
     if(scope&&['folders','books'].includes(scope.dataset.collection))options.click();
   });
   // The user selects rows in the table, not in the options dialog. Reopen
   // the same panel to export/clear the selection at any moment.
   by('libraryBatchToggle')?.addEventListener('click',()=>{if(active&&panel.open&&by('libraryBatchToggle').getAttribute('aria-pressed')==='true')panel.close();});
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
if(D.readyState==='loading')D.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
