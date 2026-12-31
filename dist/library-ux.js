/* Library reading and unified import actions. Existing import handlers stay in charge. */
(function(){
'use strict';
const by=id=>document.getElementById(id);
function boot(){
 const viewer=by('sheetViewer'), pages=by('sheetPages'), choices=viewer?.querySelector('.sheet-choices'), primary=by('import');
 if(viewer&&pages&&choices){
   // Move the existing live controls, rather than duplicating their handlers.
   // Their hidden state remains owned by the score/library/export modules.
   const head=viewer.querySelector('.sheet-head'),parts=by('sheetPartRow'),originalActions=by('librarySheetActions');
   const sheetShell=document.createElement('div');sheetShell.className='sheet-toolbar-shell';head.before(sheetShell);sheetShell.append(head,choices);
   const actions=document.createElement('div');actions.className='sheet-actions';choices.append(actions);
   // Lucide SVG geometry. See lucide-LICENSE.txt.
   const path={"play":"<path d=\"M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z\" />","listen":"<path d=\"M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3\" />","edit":"<path d=\"M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z\" /><path d=\"m15 5 4 4\" />","share":"<circle cx=\"18\" cy=\"5\" r=\"3\" /><circle cx=\"6\" cy=\"12\" r=\"3\" /><circle cx=\"18\" cy=\"19\" r=\"3\" /><line x1=\"8.59\" x2=\"15.42\" y1=\"13.51\" y2=\"17.49\" /><line x1=\"15.41\" x2=\"8.59\" y1=\"6.51\" y2=\"10.49\" />","more":"<circle cx=\"12\" cy=\"12\" r=\"1\" /><circle cx=\"19\" cy=\"12\" r=\"1\" /><circle cx=\"5\" cy=\"12\" r=\"1\" />","print":"<path d=\"M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2\" /><path d=\"M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6\" /><rect x=\"6\" y=\"14\" width=\"12\" height=\"8\" rx=\"1\" />","minus":"<path d=\"M5 12h14\" />","plus":"<path d=\"M5 12h14\" /><path d=\"M12 5v14\" />","fit":"<path d=\"m18 8 4 4-4 4\" /><path d=\"M2 12h20\" /><path d=\"m6 8-4 4 4 4\" />","full":"<path d=\"M8 3H5a2 2 0 0 0-2 2v3\" /><path d=\"M21 8V5a2 2 0 0 0-2-2h-3\" /><path d=\"M3 16v3a2 2 0 0 0 2 2h3\" /><path d=\"M16 21h3a2 2 0 0 0 2-2v-3\" />","reading":"<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\" /><path d=\"M14 2v5a1 1 0 0 0 1 1h5\" /><path d=\"M10 9H8\" /><path d=\"M16 13H8\" /><path d=\"M16 17H8\" />","tools":"<path d=\"M10 5H3\" /><path d=\"M12 19H3\" /><path d=\"M14 3v4\" /><path d=\"M16 17v4\" /><path d=\"M21 12h-9\" /><path d=\"M21 19h-5\" /><path d=\"M21 5h-7\" /><path d=\"M8 10v4\" /><path d=\"M8 12H3\" />","close":"<path d=\"M18 6 6 18\" /><path d=\"m6 6 12 12\" />"};
   const icon=name=>'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+path[name]+'</svg>';
   function decorate(b,label,name){b.classList.add('sheet-action');b.replaceChildren();if(name)b.insertAdjacentHTML('beforeend',icon(name));const text=document.createElement('span');text.textContent=label;b.append(text);b.setAttribute('aria-label',label);b.title=label;return b;}
   const create=(id,label,name,fn,cls='button secondary')=>{const b=document.createElement('button');b.type='button';b.id=id;b.className=cls;decorate(b,label,name);if(fn)b.onclick=fn;return b;};
   const practice=decorate(by('sheetPractice'),'Practicar','play'),listen=decorate(by('sheetListen'),'Escuchar','listen'),print=decorate(by('sheetPrint'),'Imprimir','print');
   const closeButton=head.querySelector('form button');closeButton?.classList.add('sheet-close');if(closeButton){closeButton.innerHTML=icon('close');closeButton.title='Cerrar partitura';}
   const headButtons=document.createElement('div');headButtons.className='sheet-head-buttons';head.append(headButtons);if(closeButton?.form)headButtons.append(closeButton.form);
   // Edit opens the musical editor directly. Keep secondary actions inside
   // one panel and leave the actual live button's visibility/handler intact.
   const edit=decorate(by('scanEditSaved'),'Editar','edit'),more=create('sheetMoreMenu','Más','more');
   const arcade=decorate(by('sheetPlayArcade'),'Arcade','play'),nativeEdit=decorate(by('sheetEditMidi'),'Editar MIDI','edit'),nativeData=decorate(by('sheetNativeMetadata'),'Datos','tools');nativeData.setAttribute('aria-label','Editar datos MIDI');nativeData.title='Editar datos MIDI';actions.append(practice,listen,arcade,edit,nativeEdit,nativeData,more);
   const menus=document.createElement('div');menus.className='sheet-popovers';sheetShell.append(menus);
   const panels=new Map();
   function panel(b,id,title){
     const x=document.createElement('section');x.className='sheet-popover';x.id=id;x.hidden=true;x.setAttribute('aria-label',title);
     b.setAttribute('aria-expanded','false');b.setAttribute('aria-controls',id);
     const heading=document.createElement('h3');heading.textContent=title;x.append(heading);menus.append(x);panels.set(b,x);return x;
   }
   const morePanel=panel(more,'sheetMoreActions','Más opciones');
   const editData=by('sheetEditMetadata'),deleteScore=by('sheetDeleteScore');
   const addHeading=text=>{const h=document.createElement('h3');h.textContent=text;morePanel.append(h);};
   if(by('sheetArrange'))morePanel.append(by('sheetArrange'));
   morePanel.append(editData);
   if(by('sheetVoiceNotice'))morePanel.append(by('sheetVoiceNotice'));
   if(by('sheetEditCompact'))morePanel.append(by('sheetEditCompact'));
   if(by('sheetLinkArcade'))morePanel.append(by('sheetLinkArcade'));
   addHeading('Compartir y exportar');
   for(const id of ['sheetCRow','sheetLyricsRow'])if(by(id))morePanel.append(by(id));
   morePanel.append(print);
   if(by('sheetPdf'))morePanel.append(by('sheetPdf'));if(by('sheetExportParc'))morePanel.append(by('sheetExportParc'));if(originalActions)morePanel.append(originalActions);
   const partTools=document.createElement('div');partTools.className='sheet-part-tools';if(parts)partTools.append(parts);morePanel.append(partTools);
   const nav=document.createElement('div');nav.className='reading-tools';nav.setAttribute('aria-label','Vista de lectura');
   const zoomGroup=document.createElement('div');zoomGroup.className='sheet-zoom-group';zoomGroup.setAttribute('aria-label','Zoom de partitura');nav.append(zoomGroup);
   const wideNav=document.createElement('div');wideNav.className='sheet-wide-tools';
   const sharePrintSlot=document.createElement('div');sharePrintSlot.className='sheet-print-slot';morePanel.insertBefore(sharePrintSlot,print);sharePrintSlot.append(print);
   let zoom=100,full=false,reading=false,opened=null,wide=false;
   const out=document.createElement('output');out.setAttribute('aria-live','polite');out.className='reading-scale';
   function currentPage(){const y=sheetShell.getBoundingClientRect().bottom;return [...pages.children].find(n=>n.getBoundingClientRect().bottom>y+1)||pages.lastElementChild;}
   // Preserve the currently visible page and its vertical offset while
   // switching toolbar modes. No tap/drag handlers on the score itself.
   function keepPosition(fn){const page=currentPage(),before=page?.getBoundingClientRect().top,top=sheetShell.getBoundingClientRect().bottom;fn();if(page&&page.isConnected&&Number.isFinite(before)&&viewer.open){viewer.scrollTop+=page.getBoundingClientRect().top-before-(sheetShell.getBoundingClientRect().bottom-top);}}
   const closeMenus=(focus=false)=>{const prev=opened;if(prev){panels.get(prev).hidden=true;prev.setAttribute('aria-expanded','false');opened=null;if(focus&&viewer.open&&!prev.hidden&&!reading)prev.focus({preventScroll:true});}};
   function fitMenu(){if(!opened)return;const x=panels.get(opened),vr=viewer.getBoundingClientRect(),ar=actions.getBoundingClientRect();x.style.maxHeight=Math.max(90,Math.min(vr.bottom-ar.bottom-8,window.innerHeight-ar.bottom-10,440))+'px';}
   function openMenu(b){if(opened===b){closeMenus(true);return;}closeMenus();opened=b;const x=panels.get(b);x.hidden=false;b.setAttribute('aria-expanded','true');fitMenu();const first=[...x.querySelectorAll('button,select,input')].find(e=>!e.disabled&&e.getClientRects().length);first?.focus({preventScroll:true});}
   for(const b of panels.keys())b.onclick=()=>openMenu(b);
   const minus=create('sheetZoomMinus','Reducir partitura','minus',()=>{zoom=Math.max(75,zoom-25);update()},'button secondary sheet-zoom');
   const plus=create('sheetZoomPlus','Ampliar partitura','plus',()=>{zoom=Math.min(250,zoom+25);update()},'button secondary sheet-zoom');zoomGroup.append(minus,out,plus);
   const fit=create('sheetZoomFit','Ajustar ancho','fit',()=>{zoom=100;update();pages.scrollLeft=0});
   const screen=create('sheetFullScreen','Pantalla completa','full',()=>{closeMenus();keepPosition(()=>{full=!full;reading=full;update()});(reading?restore:more).focus({preventScroll:true});});
   const read=create('sheetReadMode','Modo lectura','reading',()=>{closeMenus();keepPosition(()=>{reading=true;update()});restore.focus({preventScroll:true});});
   const restore=create('sheetReadingToggle','Herramientas','tools',()=>{keepPosition(()=>{reading=false;update()});more.focus({preventScroll:true});});
   restore.hidden=true;headButtons.prepend(restore);nav.append(fit,screen,read);morePanel.append(nav);
   const danger=document.createElement('div');danger.className='sheet-danger-actions';danger.append(deleteScore);morePanel.append(danger);
   function update(){
     pages.style.setProperty('--reading-scale',zoom/100);out.value=zoom+' %';out.textContent=zoom+' %';viewer.classList.toggle('reading-full',full);viewer.classList.toggle('sheet-reading-only',reading);restore.hidden=!reading;restore.setAttribute('aria-label','Mostrar herramientas');
     const label=full?'Salir de pantalla completa':'Pantalla completa';screen.querySelector('span').textContent=label;screen.setAttribute('aria-label',label);screen.title=label;screen.setAttribute('aria-pressed',String(full));minus.disabled=zoom<=75;plus.disabled=zoom>=250;
     adaptive();fitMenu();
   }
   function adaptive(){
     const next=viewer.clientWidth>=840;if(next!==wide){wide=next;viewer.classList.toggle('sheet-wide-layout',wide);
       sharePrintSlot.append(print);nav.prepend(zoomGroup);
     }
   }
   // The video module creates its actual button after this module runs.
   // Move that exact node into the Share panel as soon as it exists.
   function collectVideo(){const v=by('sheetExportVideo');if(v&&v.parentNode!==morePanel)morePanel.insertBefore(v,originalActions||null);}
   const observer=new MutationObserver(collectVideo);observer.observe(choices,{childList:true,subtree:true});collectVideo();
   const resize=()=>{adaptive();fitMenu();};if(typeof ResizeObserver==='function')new ResizeObserver(resize).observe(viewer);else window.addEventListener('resize',resize);
   // Close expandable panels before invoking their original action handler.
   // Restoring focus here makes nested dialogs return to the visible opener.
   for(const x of [morePanel])x.addEventListener('click',e=>{const a=e.target.closest('button');if(a&&a!==minus&&a!==plus&&a!==fit&&a!==screen&&a!==read)closeMenus(true);},true);
   viewer.addEventListener('click',e=>{if(opened&&!menus.contains(e.target)&&!panels.has(e.target.closest('button')))closeMenus();});
   viewer.addEventListener('keydown',e=>{if(e.key==='Escape'&&opened){e.preventDefault();e.stopPropagation();closeMenus(true);}});
   viewer.addEventListener('cancel',e=>{if(opened){e.preventDefault();closeMenus(true);}});
   viewer.addEventListener('close',()=>{closeMenus();zoom=100;full=false;reading=false;update();pages.scrollLeft=0;viewer.scrollTop=0;});
   update();
 }
 if(primary){
   const old=[primary,by('scanScore'),by('audiverisScan')].filter(Boolean);
   const b=document.createElement('button');b.id='addScoreOpen';b.type='button';b.className='button primary library-heading-action';b.setAttribute('aria-label','Añadir partitura');b.title='Añadir partitura';b.innerHTML='<svg data-lucide="plus" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 12h14" /><path d="M12 5v14" /></svg><span>Añadir</span>';primary.before(b);
   old.forEach(x=>{x.hidden=true;x.classList.add('library-hidden-source')});
   const dialog=document.createElement('dialog');dialog.id='addScoreDialog';dialog.setAttribute('aria-labelledby','addScoreTitle');dialog.innerHTML='<header><h2 id="addScoreTitle">Añadir partitura</h2><form method="dialog"><button class="icon" aria-label="Cerrar">×</button></form></header><p>Elige cómo quieres incorporar la partitura a tu repertorio.</p><div class="add-score-methods"></div>';
   const methods=dialog.querySelector('.add-score-methods');document.body.append(dialog);
   const options=[['Importar archivo','MuseScore, MusicXML o MIDI. También PDF o foto como referencia.',primary],['Importar MIDI original','Conserva las pistas y controles del archivo MIDI para Arcade, edición MIDI y reproductor simple.',by('arcadeImportMidi')],['Escanear una foto','Reconocimiento local de una melodía. Revisa las notas antes de guardarlas.',by('scanScore')],['Audiveris · PDF y fotos','Reconocimiento musical avanzado mediante el servicio Audiveris configurado.',by('audiverisScan')]];
   options.forEach(([title,desc,action])=>{if(!action)return;const m=document.createElement('button');m.className='add-score-method';m.type='button';const t=document.createElement('strong');t.textContent=title;const sub=document.createElement('small');sub.textContent=desc;m.append(t,sub);m.onclick=()=>{dialog.close();action.click()};methods.append(m)});
   // Existing editor workflow creates a blank piano score, with no notes.
   // Resolve the controls on click because score-files sets them up dynamically.
   const create=document.createElement('button');create.type='button';create.className='add-score-method';create.id='addScoreCreate';
   const title=document.createElement('strong'),desc=document.createElement('small');title.textContent='Crear en el editor';desc.textContent='Nueva partitura desde cero para tu instrumento: compás, tonalidad, tempo y notas.';create.append(title,desc);
   create.onclick=()=>{const editor=by('scoreFilesOpen'),newScore=by('scoreFilesNew');if(!editor||!newScore)return;dialog.close();editor.click();newScore.click();};
   methods.prepend(create);
   b.onclick=()=>dialog.showModal();
 }
}
const startWhenReady=()=>Promise.resolve(window.PracticaAppReady).then(boot);if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',startWhenReady,{once:true});else startWhenReady();
})();
