/* Private, local, per-profile working copies. The repertoire is never written here. */
(function(root){
'use strict';
const DB='practica-editor-recovery-v1', STORE='drafts', LIMIT=32*1024*1024;
let connection, queue=Promise.resolve();
const profile=()=>String(root.PulsoScanBridge?.editorRecoveryProfile?.()||'');
const open=()=>connection||(connection=new Promise((resolve,reject)=>{
 const req=root.indexedDB.open(DB,1);
 req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains(STORE)){const store=db.createObjectStore(STORE,{keyPath:'id'});store.createIndex('profile','profile',{unique:false});}};
 req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>{db.close();connection=null};resolve(db)};
 req.onerror=()=>{connection=null;reject(req.error||Error('No se pudo abrir el almacenamiento de borradores.'))};
 req.onblocked=()=>{connection=null;reject(Error('Cierra otras ventanas de Práctica para recuperar el borrador.'))};
}));
async function tx(mode,fn){const db=await open();return new Promise((resolve,reject)=>{const t=db.transaction(STORE,mode),r=fn(t.objectStore(STORE));t.oncomplete=()=>resolve(r.result);t.onerror=t.onabort=()=>reject(t.error||r.error||Error('No se pudo guardar el borrador.'));});}
const enqueue=fn=>{const p=queue.catch(()=>{}).then(fn);queue=p;return p;};
const valid=r=>r&&r.schema===1&&typeof r.id==='string'&&r.profile===profile()&&['score','arcade'].includes(r.kind)&&typeof r.xml==='string'&&r.xml.length<=LIMIT&&typeof r.title==='string';
async function list(){const owner=profile();if(!owner)return [];await queue.catch(()=>{});const rows=await tx('readonly',s=>s.index('profile').getAll(owner));return rows.filter(valid).sort((a,b)=>b.updated-a.updated);}
function drop(r){if(!valid(r))return Promise.reject(Error('El borrador no pertenece a este usuario.'));return enqueue(()=>tx('readwrite',s=>s.delete(r.id)));}
function start(kind,context={},resume=null){
 const owner=profile();if(!owner)return null;if(!root.indexedDB)return {checkpoint(_state,report){report?.('Este navegador no permite guardar borradores automáticos. Guarda o exporta tu edición.');},clear(){},saved(){},detach(){},updateContext(){}};
 if(resume&&(!valid(resume)||resume.kind!==kind))throw Error('El borrador ya no está disponible para este usuario.');
 const id=resume?.id||owner+':'+(root.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2));
 let closed=false,last=null,latest=null,scheduled=false,writing=0,failed=false,onFailure=null;
 const write=(force=false)=>{scheduled=false;if(closed||writing&&!force||!latest)return;const value=latest;latest=null;writing++;
  enqueue(()=>tx('readwrite',s=>s.put(value))).then(()=>{failed=false;},e=>{failed=true;last=null;onFailure?.('No se pudo guardar el borrador automático. Guarda o exporta tu edición para no perderla.');}).finally(()=>{writing--;if(!writing&&latest&&!closed)write();});
 };
 const checkpoint=(state,report)=>{
  if(closed||owner!==profile()||!state?.xml)return;onFailure=report||onFailure;
  const {xml,title='',...details}=state;let signature;
  try{signature=JSON.stringify([title,details]);if(xml.length+signature.length>LIMIT)throw Error('Borrador demasiado grande.');}catch{onFailure?.('El borrador es demasiado grande para guardarlo automáticamente. Exporta una copia.');return;}
  if(last?.xml===xml&&last?.details===signature&&!failed)return;last={xml,details:signature};
  latest={schema:1,id,profile:owner,kind,context,xml,title:String(title||'Partitura').slice(0,90),...details,updated:Date.now()};
  // Multiple changes in one event are coalesced, but each completed editing
  // event starts a durable transaction; never depend on beforeunload.
  if(!scheduled&&!writing){scheduled=true;queueMicrotask(write);}
 };
 const flush=()=>{if(latest)write(true);};
 root.addEventListener?.('pagehide',flush);root.document?.addEventListener('visibilitychange',flush);
 const saved=()=>{latest=null;last=null;failed=false;return enqueue(()=>tx('readwrite',s=>s.delete(id))).catch(()=>{});};
 const clear=()=>{closed=true;root.removeEventListener?.('pagehide',flush);root.document?.removeEventListener('visibilitychange',flush);return saved();};
 const updateContext=patch=>Object.assign(context,patch);
 const detach=()=>{flush();root.removeEventListener?.('pagehide',flush);root.document?.removeEventListener('visibilitychange',flush);};
 return {id,checkpoint,clear,saved,updateContext,detach,flush};
}
function savedNotice(dialog){
 if(!dialog?.open)return;
 dialog.querySelector('.editor-saved-notice')?.remove();
 const msg=root.document.createElement('div');msg.className='editor-saved-notice';msg.setAttribute('aria-hidden','true');msg.textContent='✓ Guardado correctamente';dialog.append(msg);
 root.setTimeout(()=>msg.remove(),2600);
}
root.PracticaEditorRecovery=Object.freeze({list,drop,start,savedNotice});
})(globalThis);
