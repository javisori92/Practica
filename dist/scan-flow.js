(() => {
 'use strict';
 function boot(){
 const $=id=>document.getElementById(id);
 const bridge=window.PulsoScanBridge;
 if(!bridge||!$('scanScore')||$('scanDialog'))return;
 const dialog=document.createElement('dialog');
 dialog.id='scanDialog';
 dialog.setAttribute('aria-labelledby','scanTitle');
 dialog.innerHTML=`
 <div class="scan-panel">
  <header class="scan-header"><div><div class="overline">PARTITURAS · BETA</div><h2 id="scanTitle">Escanear partitura</h2></div><button class="icon" id="scanClose" type="button" aria-label="Cerrar escáner">×</button></header>
  <div class="scan-main">
   <p>Haz una foto por página. También vale media página: deja visibles la clave, la armadura y los compases completos.</p>
   <div class="scan-pick"><button id="scanCameraBtn" class="button secondary" type="button">Hacer foto</button><button id="scanAlbumBtn" class="button secondary" type="button">Elegir fotos</button></div>
   <input id="scanCameraInput" type="file" accept="image/*" capture="environment" hidden>
   <input id="scanAlbumInput" type="file" accept="image/*" multiple hidden>
   <ol id="scanPages"></ol>
   <label for="scanName">Título<input id="scanName" type="text" maxlength="100" placeholder="Partitura escaneada"></label>
   <label for="scanInstrument">Instrumento<select id="scanInstrument"></select></label>
   <div class="scan-notation"><label for="scanMeter">Compás<select id="scanMeter"><option>4/4</option><option>2/4</option><option>3/4</option><option>2/2</option><option>3/8</option><option>6/8</option></select></label><label for="scanKey">Armadura<select id="scanKey"><option value="0">Sin alteraciones</option></select></label></div>
   <p class="scan-hint">Para partituras impresas sencillas, de una voz en clave de sol. Indica el compás y la armadura que ves en el papel. Las fotos se procesan en este dispositivo. Para PDF, acordes o partituras complejas, usa Audiveris desde Partituras. Comprueba también los símbolos que la app no haya detectado.</p>
   <p id="scanStatus" role="status" aria-live="polite"></p>
   <button id="scanRun" class="button primary wide" type="button">Leer fotos y revisar</button>
   <div class="scan-fallback">
    <button id="scanXmlBtn" class="text-button" type="button">Abrir MusicXML en el editor</button>
    <input id="scanXmlInput" type="file" accept=".xml,.musicxml" hidden>
   </div>
  </div>
 </div>`;
 document.body.append(dialog);
 const css=document.createElement('style');css.textContent=`
 #scanScore{margin-top:.55rem}
 #scanDialog{width:min(calc(100vw - 1rem),33rem);padding:0;max-height:calc(100dvh - 1rem);color:var(--ink,#192523);background:var(--paper,#fff);border:1px solid rgba(99,125,120,.2);border-radius:1.15rem;box-shadow:0 12px 50px #12232345;overflow:auto;overscroll-behavior:contain}
 #scanDialog::backdrop{background:#1223237a}
 .scan-header{display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:1.05rem 1rem .75rem;position:sticky;top:0;background:inherit;z-index:1;border-bottom:1px solid #c9d6d355}
 .scan-header h2{margin:.25rem 0 0;font-size:1.4rem}
 .scan-main{padding:0 1rem 1rem}
 .scan-main p,.scan-main label{font-size:.875rem;line-height:1.45}
 .scan-main label{display:grid;gap:.3rem;margin:.75rem 0;font-weight:650}
 .scan-main input:not([hidden]),.scan-main select{width:100%;min-height:44px;font:inherit;color:inherit;background:transparent;border:1px solid #83999172;border-radius:.55rem;padding:.45rem .6rem;font-size:16px}
 .scan-notation,.scan-pick{display:grid;grid-template-columns:1fr 1fr;gap:.55rem}
 #scanPages{list-style:none;padding:0;display:grid;gap:.5rem}
 #scanPages li{display:flex;align-items:center;gap:.45rem;border:1px solid #91a8a17a;border-radius:.65rem;padding:.35rem}
 #scanPages li img{width:48px;height:53px;object-fit:contain;background:#fff;border-radius:.3rem}
 #scanPages li strong{font-size:.82rem;flex:1}
 #scanPages li button{min-width:40px;height:42px}
 .scan-hint{color:#576963}
 #scanStatus:empty{display:none}
 #scanStatus:not(:empty){border-radius:.5rem;padding:.55rem;background:#fff2da;color:#473b27}
 .scan-fallback{margin-top:.6rem;text-align:center}`;document.head.append(css);
 let pages=[],busy=false;
 let editorReturn=false;
 const status=msg=>{$('scanStatus').textContent=msg||'';};
 for(const sign of [1,-1])for(let n=1;n<=7;n++)$('scanKey').add(new Option(n+' '+(sign===1?(n===1?'sostenido':'sostenidos'):(n===1?'bemol':'bemoles')),n*sign));
 const scannedInstrument=()=>bridge.instruments().find(i=>i.id===$('scanInstrument').value)||bridge.instruments()[0];
 const setBusy=on=>{busy=on;for(const id of ['scanCameraBtn','scanAlbumBtn','scanXmlBtn','scanName','scanInstrument','scanMeter','scanKey'])$(id).disabled=on; $('scanDialog').setAttribute('aria-busy',String(on)); redraw();};
 function redraw(){
  $('scanRun').disabled=busy||!pages.length;
  const list=$('scanPages');
  list.replaceChildren(...pages.map(({url},i)=>{
   const li=document.createElement('li'), im=document.createElement('img'), title=document.createElement('strong');
   im.src=url;im.alt='';title.textContent='Página '+(i+1);
   const button=(label,text,run,disabled=false)=>{
    const b=document.createElement('button');b.type='button';b.className='icon';b.textContent=text;b.setAttribute('aria-label',label);b.disabled=busy||disabled;b.onclick=run;return b;
   };
   li.append(im,title,button('Subir página '+(i+1),'↑',()=>{[pages[i-1],pages[i]]=[pages[i],pages[i-1]];redraw()},!i),button('Bajar página '+(i+1),'↓',()=>{[pages[i],pages[i+1]]=[pages[i+1],pages[i]];redraw()},i===pages.length-1),button('Eliminar página '+(i+1),'×',()=>{URL.revokeObjectURL(pages[i].url);pages.splice(i,1);redraw()}));
   return li;
  }));
 }
 function reset(){
  pages.forEach(({url})=>URL.revokeObjectURL(url));pages=[];
  $('scanName').value='';$('scanMeter').value='4/4';$('scanKey').value='0';status();busy=false;
  const select=$('scanInstrument');select.replaceChildren(...bridge.instruments().map(i=>new Option(i.name,i.id)));
  const instrument=bridge.selectedInstrument();
  select.value=bridge.instruments().some(i=>i.id===instrument)?instrument:'flute';
  if(!select.value)select.selectedIndex=0;
  setBusy(false);
 }
 function open(){editorReturn=false;reset();dialog.showModal();}
 function add(files){
  let limit=false;
  for(const file of files){
   if(pages.length===2||file.size>18*1024*1024){limit=true;continue;}
   if(file.size===0)continue;
   pages.push({file,url:URL.createObjectURL(file)});
  }
  status(limit?'Admite hasta dos fotos de 18 MB cada una.':'');redraw();
 }
 function download(blob,name){
  const u=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(u),12000);
 }
 function filename(xmlText){
  const d=new DOMParser().parseFromString(xmlText,'application/xml');
  return (d.querySelector('work-title,movement-title')?.textContent||'Partitura').replace(/[\\/:*?"<>|\u0000-\u001f]/g,'-').trim().slice(0,100)||'Partitura';
 }
 async function exportAs(xmlText,format){
  const blob=await bridge.exportDraft(xmlText,format);download(blob,filename(xmlText)+'.'+format);return blob;
 }
 function prepareMetadata(xmlText,title,inst){
  const doc=new DOMParser().parseFromString(xmlText,'application/xml'),root=doc.documentElement;
  if(doc.querySelector('parsererror')||root.localName!=='score-partwise')throw Error('La lectura no produjo un MusicXML que Práctica pueda editar.');
  if(doc.querySelectorAll('part').length!==1)throw Error('El editor táctil solo admite una parte monofónica.');
  const make=(tag,value)=>{const el=doc.createElement(tag);if(value!==undefined)el.textContent=String(value);return el};
  let work=root.querySelector('work');
  if(!work){work=make('work');root.prepend(work);}
  let wt=work.querySelector('work-title');if(!wt){wt=make('work-title');work.append(wt);} wt.textContent=title;
  const pn=root.querySelector('part-list part-name');if(pn)pn.textContent=inst.name;
  const sn=root.querySelector('part-list instrument-name');if(sn)sn.textContent=inst.name;
  const attrs=root.querySelector('part measure attributes');
  if(attrs&&inst.transpose){
   const [dia,chr,oct]=({'-2':[-1,-2,0],'-9':[-5,-9,0],'-12':[0,0,-1],'-14':[-1,-2,-1],'-7':[-4,-7,0],'12':[0,0,1]})[inst.transpose]||[0,inst.transpose,0];
   let tr=attrs.querySelector('transpose');
   if(!tr){tr=make('transpose');attrs.append(tr);}
   tr.replaceChildren(make('diatonic',dia),make('chromatic',chr));if(oct)tr.append(make('octave-change',oct));
  }
  return new XMLSerializer().serializeToString(root);
 }
 async function editor({xml,originalMscz=null,warnings=[],files=[],allowReturn=false,scanInst='',initialTitle,preferBars=false,tempoChoices=[],edited=false,pieceId=null,returnTo=null,editorSession:linkedSession=null}){
  if(edited?!window.PracticaEditorWorkspace?.open:!window.PulsoEditor?.open)throw Error('No se pudo cargar el editor actual. Recarga Práctica.');
  editorReturn=allowReturn;
  let saved=false,nextPractice=null;const editorSession=edited?(linkedSession||{}):null;
  const onSave=async (value)=>{
   let result;const content=typeof value==='string'?value:value?.xml;
   if(!content)throw Error('No se recibió la partitura revisada.');
   if(edited||value?.piano||value?.monoRoll){if(!bridge.saveEdited)throw Error('No se puede guardar una edición en esta versión.');result=await bridge.saveEdited(content,value.title,value.saveAs?{}:editorSession,value.nativeCopy);}else await bridge.save(content,scanInst);saved=true;editorReturn=false;reset();return result;
  };
  await (edited?window.PracticaEditorWorkspace:(window.PracticaEditorWorkspace||window.PulsoEditor)).open({xml,originalMscz,practice:bridge.practiceEdited?p=>{nextPractice=p}:null,pages:files,warnings,forceReview:files.length>0,initialTitle,preferBars,tempoChoices,keepOpenAfterSave:edited,recoveryContext:edited?{editorSession}:undefined,onSave,onSaveFile:({xml,title})=>window.PracticaScoreFiles.saveAs(xml,{title}),onExportNative:({xml})=>bridge.exportDraft(xml,'mscz'),onExportHtml:({xml})=>exportAs(xml,'html'),
   onClose:()=>{if(nextPractice){bridge.practiceEdited(nextPractice);return;}if(edited&&typeof returnTo==='function'){returnTo();return;}if(edited&&pieceId){bridge.reopenSheet?.(pieceId);return;}if(editorReturn&&!saved&&!dialog.open)dialog.showModal();else if(!saved)reset();}
  });
  if(dialog.open)dialog.close();
 }
 $('scanScore').onclick=open;
 $('scanClose').onclick=()=>{if(!busy){editorReturn=false;reset();dialog.close();}};
 dialog.addEventListener('cancel',e=>{if(busy){e.preventDefault();return;}editorReturn=false;reset();});
 $('scanCameraBtn').onclick=()=>$('scanCameraInput').click();
 $('scanAlbumBtn').onclick=()=>$('scanAlbumInput').click();
 for(const id of ['scanCameraInput','scanAlbumInput'])$(id).onchange=e=>{add(e.target.files);e.target.value='';};
 $('scanRun').onclick=async()=>{
  if(!pages.length||busy)return;
  const files=pages.map(p=>p.file),inst=scannedInstrument(),title=$('scanName').value.trim()||'Partitura escaneada';
  setBusy(true);status('Leyendo la notación de las fotos…');
  try {
   if(!window.PulsoOMR?.scan)throw Error('El lector de fotos no está disponible.');
   const meter=$('scanMeter').value.split('/').map(Number),fifths=Number($('scanKey').value);
   const result=await window.PulsoOMR.scan(files,{title,instrument:inst.name,transpose:inst.transpose,beats:meter[0],beatType:meter[1],fifths});
   const xml=prepareMetadata(result.xml,title,inst);
   status();setBusy(false);await editor({xml,warnings:[...new Set(['Revisa todos los compases. La foto no confirma matices, ligaduras, Segno ni Coda. En el editor puedes añadir matices, picado y ligaduras de fraseo sencillas.',...(result.warnings||[])])].map(w=>{const m=/^Compás (\d+):/.exec(w);return m?{measureIndex:Number(m[1])-1,message:w}:w;}),files,allowReturn:true,scanInst:inst.id});
  }catch(e){status((e?.message||'No se pudo leer la foto.')+' Puedes repetirla o abrir un MusicXML exportado desde Clave.');setBusy(false);}
 };
 $('scanXmlBtn').onclick=()=>$('scanXmlInput').click();
 $('scanXmlInput').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;
  try {
   if(file.size>2e6)throw Error('El MusicXML editable no puede superar 2 MB.');
   const xml=await file.text();
   await editor({xml,warnings:[],files:pages.map(p=>p.file),allowReturn:true});
  }catch(error){status(error?.message||'No se pudo editar este archivo.');}
 };
 let openingSaved=false;
 async function openSaved(id=null,{fromSheet=false,returnTo=null,stillValid=null}={}){
  if(openingSaved)return false;openingSaved=true;let draft=null,closedSheet=false;
  try{
   draft=await bridge.original(id);
   if(stillValid&&!stillValid())return false;
   if(fromSheet&&$('sheetViewer').open){$('sheetViewer').close();closedSheet=true;}
   await editor({...draft,preferBars:true,edited:true,returnTo});
   if(draft.reconstructed){const host=document.querySelector('.pse-piano-dialog[open] .pse-message');if(host)host.textContent='MIDI reconstruido: revisa las figuras, voces y compases antes de guardar. El archivo externo no cambia.';}
   return true;
  }catch(error){bridge.tell(error?.message||'No se pudo abrir la partitura en el editor.');if(closedSheet&&draft?.pieceId&&!$('sheetViewer').open)bridge.reopenSheet?.(draft.pieceId);return false;}
  finally{openingSaved=false;}
 }
 window.PracticaEditorEntry=Object.freeze({openSaved});
 $('scanEditSaved').onclick=async()=>{
  const action=$('scanEditSaved');if(action.disabled)return;action.disabled=true;
  try{await openSaved(null,{fromSheet:true});}finally{action.disabled=false;}
 };
}
 const startWhenReady=()=>Promise.resolve(window.PracticaAppReady).then(boot);
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',startWhenReady,{once:true});else startWhenReady();
})();
