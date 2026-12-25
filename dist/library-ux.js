/* Library reading and unified import actions. Existing import handlers stay in charge. */
(function(){
'use strict';
const by=id=>document.getElementById(id);
function boot(){
 const viewer=by('sheetViewer'), pages=by('sheetPages'), choices=viewer?.querySelector('.sheet-choices'), primary=by('import');
 if(viewer&&pages&&choices){
   let zoom=100, full=false;
   const nav=document.createElement('div');nav.className='reading-tools';nav.setAttribute('aria-label','Vista de lectura');
   const btn=(label,fn,accessible=label)=>{const b=document.createElement('button');b.type='button';b.className='button secondary';b.textContent=label;b.setAttribute('aria-label',accessible);b.onclick=fn;nav.append(b);return b};
   const out=document.createElement('output');out.setAttribute('aria-live','polite');out.className='reading-scale';
   const update=()=>{pages.style.setProperty('--reading-scale',zoom/100);out.value=zoom+' %';out.textContent=zoom+' %';viewer.classList.toggle('reading-full',full);screen.textContent=full?'Salir de pantalla completa':'Pantalla completa';screen.setAttribute('aria-pressed',String(full));minus.disabled=zoom<=75;plus.disabled=zoom>=250};
   const minus=btn('−',()=>{zoom=Math.max(75,zoom-25);update()},'Reducir partitura');
   nav.append(out);
   const plus=btn('+',()=>{zoom=Math.min(250,zoom+25);update()},'Ampliar partitura');
   btn('Ajustar ancho',()=>{zoom=100;update();pages.scrollLeft=0});
   const screen=btn('Pantalla completa',()=>{full=!full;update()});
   choices.after(nav);update();
   viewer.addEventListener('close',()=>{zoom=100;full=false;update();pages.scrollLeft=0;viewer.scrollTop=0});
 }
 if(primary){
   const old=[primary,by('scanScore'),by('audiverisScan')].filter(Boolean);
   const b=document.createElement('button');b.id='addScoreOpen';b.type='button';b.className='button primary library-heading-action';b.setAttribute('aria-label','Añadir partitura');b.title='Añadir partitura';b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg><span>Añadir</span>';primary.before(b);
   old.forEach(x=>{x.hidden=true;x.classList.add('library-hidden-source')});
   const dialog=document.createElement('dialog');dialog.id='addScoreDialog';dialog.setAttribute('aria-labelledby','addScoreTitle');dialog.innerHTML='<header><h2 id="addScoreTitle">Añadir partitura</h2><form method="dialog"><button class="icon" aria-label="Cerrar">×</button></form></header><p>Elige cómo quieres incorporar la partitura a tu repertorio.</p><div class="add-score-methods"></div>';
   const methods=dialog.querySelector('.add-score-methods');document.body.append(dialog);
   const options=[['Importar archivo','MuseScore, MusicXML o MIDI. También PDF o foto como referencia.',primary],['Escanear una foto','Reconocimiento local de una melodía. Revisa las notas antes de guardarlas.',by('scanScore')],['Audiveris · PDF y fotos','Reconocimiento musical avanzado mediante el servicio Audiveris configurado.',by('audiverisScan')]];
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
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
