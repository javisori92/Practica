/* Práctica device backup, v1. Only app-owned keys and original score bytes.
 * No cloud uploads, other-origin app data or disposable engraving cache in backups.
 * Restore uses validated JSON, one IndexedDB transaction, and best-effort rollback
 * for the localStorage writes (browser storage systems cannot share a transaction).
 */
(function(root){
'use strict';
const FORMAT='practica-device-backup',VERSION=1,MAX_FILE=150*1024*1024,MAX_ROWS=20000,
 PROFILE='pulso.users.v1',CATALOG='pulso.v1.pieces',ORG='practica.library.organization.v1',META='pulso.v1.builtinScoreMetadata',
 HISTORY=['pulso.v1.scores','pulso.v1.attempts','pulso.v1.expression-best-v1'],
 DEVICE=['practica.appearance.v1','practica.device.audio.v1','practica.device.audio.v2','practica.audiveris.endpoint','practica.lab.profile.v1','pulso.v2.score-motion'],
 CATS={users:'Usuarios y preferencias personales',history:'Puntuaciones e historial (incluido Arcade)',repertoire:'Partituras, carpetas y libros',recordings:'Grabaciones libres e interpretaciones',settings:'Ajustes del dispositivo y digitaciones'},
 LISTS=['scores','attempts','expression'],HISTORY_PREFS=['arcadeRecords','resume','libraryRecents'];
const keys=Object.keys(CATS),emptyProfile=()=>({version:1,activeId:null,profiles:[]}),emptyOrg=()=>({version:1,folders:[],pieces:{}}),
 obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x),own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k),clone=x=>JSON.parse(JSON.stringify(x)),
 fail=m=>{throw Error(m)},check=(v,m='Formato de copia no válido.')=>{if(!v)fail(m)},
 cleanId=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(v),
 safeKey=k=>typeof k==='string'&&k.length<500&&!['__proto__','prototype','constructor'].includes(k),
 same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function category(k){
 if(k===PROFILE)return 'users';
 if(k==='pulso.v1.lastLessonRutaV1')return 'history';
 if(HISTORY.includes(k))return 'history';
 if([CATALOG,ORG,META].includes(k))return 'repertoire';
 if(/^practica\.(piano-free|wind-free)\.v1\.[a-zA-Z0-9_%.-]+$/.test(k))return 'recordings';
 if(/^pulso\.v1\.[a-zA-Z0-9_-]+$/.test(k))return 'settings'; // historical Práctica namespace
 if(DEVICE.includes(k)||/^practica\.positions\.v1:[a-zA-Z0-9_%.-]+:[a-zA-Z0-9_-]+$/.test(k))return 'settings';
 return null;
}
function jsonTree(x,depth=0){
 check(depth<=70,'Estructura de copia demasiado profunda.');
 if(x===null||typeof x==='string'||typeof x==='boolean'||typeof x==='number'&&Number.isFinite(x))return;
 if(Array.isArray(x)){check(x.length<=200000);for(const v of x)jsonTree(v,depth+1);return;}
 check(obj(x));for(const [k,v] of Object.entries(x)){check(safeKey(k));jsonTree(v,depth+1)}
}
const parseRaw=(raw,key)=>{if(raw===null||raw===undefined)return null;try{return JSON.parse(raw)}catch{fail('No se puede leer '+key+'. No se han modificado los datos.')}};
function profiles(raw,available){
 const s=raw??emptyProfile();check(obj(s)&&s.version===1&&Array.isArray(s.profiles)&&s.profiles.length<=60,'Registro de usuarios no válido.');
 const ids=new Set();
 for(const p of s.profiles){
  check(obj(p)&&cleanId(p.id)&&!ids.has(p.id)&&typeof p.name==='string'&&p.name.trim().length>0&&p.name.length<=40&&!/[<>@\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/u.test(p.name)&&typeof p.instrument==='string'&&(!available||available.has(p.instrument))&&obj(p.data)&&obj(p.data.prefs),'Usuario no válido.');
  ids.add(p.id);
  for(const [inst,prefs] of Object.entries(p.data.prefs)){check(!available||available.has(inst));check(obj(prefs));if(own(prefs,'arcadeRecords'))check(Array.isArray(prefs.arcadeRecords)&&prefs.arcadeRecords.length<=MAX_ROWS)}
  for(const k of LISTS)check(Array.isArray(p.data[k])&&p.data[k].length<=MAX_ROWS&&p.data[k].every(r=>obj(r)&&r.profileId===p.id),'Historial de usuario no válido.');
 }
 check(s.activeId===null||ids.has(s.activeId));return s;
}
function stripProfile(s,selected){
 return {...s,profiles:s.profiles.map(p=>{const data={scores:[],attempts:[],expression:[],prefs:{}};if(selected.includes('users')||selected.includes('history')){
 for(const [inst,prefs] of Object.entries(p.data.prefs)){
  const q={};for(const [k,v] of Object.entries(prefs))if((HISTORY_PREFS.includes(k)?selected.includes('history'):selected.includes('users')))q[k]=v;
  if(Object.keys(q).length)data.prefs[inst]=q;
 }
 if(selected.includes('history'))for(const k of LISTS)data[k]=p.data[k];
 }return {...p,data};})};
}
function bytesTo64(a){check(a instanceof Uint8Array&&a.byteLength<=20*1024*1024,'Archivo de partitura no válido o demasiado grande.');let s='';for(let i=0;i<a.length;i+=16384)s+=String.fromCharCode(...a.subarray(i,i+16384));return btoa(s)}
function bytesFrom64(s){check(typeof s==='string'&&s.length<=28*1024*1024&&s.length%4===0&&/^[A-Za-z0-9+/]*={0,2}$/.test(s),'Archivo de partitura dañado.');const b=atob(s);return Uint8Array.from(b,c=>c.charCodeAt(0))}
function packSource(s){check(obj(s)&&s.bytes instanceof Uint8Array);const {bytes,originalFile,...extra}=s;const r={...extra,bytes:bytesTo64(bytes)};if(originalFile)r.originalFile={...originalFile,bytes:bytesTo64(originalFile.bytes)};jsonTree(r);return r}
function unpackSource(s){check(obj(s)&&['musicxml','midi','mscz','mscx','mxl','internal'].includes(s.format),'Formato original de partitura no reconocido.');const b=bytesFrom64(s.bytes);check(b.length>0);const r={...s,bytes:b};if(s.originalFile){check(obj(s.originalFile)&&typeof s.originalFile.name==='string');r.originalFile={...s.originalFile,bytes:bytesFrom64(s.originalFile.bytes)}}return r}
function openDb(idb,name='pulso-originals'){return new Promise((resolve,reject)=>{let req;try{req=idb.open(name,1)}catch(e){reject(e);return}req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('Almacén de partituras ocupado. Cierra las otras pestañas.'));req.onupgradeneeded=()=>{if(name==='pulso-originals')req.result.createObjectStore('scores');else{req.result.createObjectStore('payload');req.result.createObjectStore('meta',{keyPath:'key'})}};req.onsuccess=()=>resolve(req.result)})}
async function readOriginals(idb){const db=await openDb(idb);try{return await new Promise((resolve,reject)=>{const tx=db.transaction('scores'),r=tx.objectStore('scores').openCursor(),out={};r.onsuccess=()=>{const c=r.result;if(c){try{check(safeKey(c.key));out[c.key]=packSource(c.value);c.continue()}catch(e){reject(e);try{tx.abort()}catch{}}}};tx.oncomplete=()=>resolve(out);tx.onerror=tx.onabort=()=>reject(tx.error||Error('No se pudieron leer los originales.'))})}finally{db.close()}}
async function writeOriginals(idb,values){const db=await openDb(idb),rows=Object.entries(values).map(([k,v])=>[k,unpackSource(v)]);try{await new Promise((res,rej)=>{const tx=db.transaction('scores','readwrite'),st=tx.objectStore('scores');st.clear();for(const [k,v] of rows)st.put(v,k);tx.oncomplete=res;tx.onerror=tx.onabort=()=>rej(tx.error||Error('No se pudieron guardar los originales.'))})}finally{db.close()}}
function rawSnapshot(storage,catalog=null){const out={};for(let i=0;i<storage.length;i++){const k=storage.key(i);if(category(k)&&(!catalog||k!==CATALOG))out[k]=storage.getItem(k)}if(catalog&&catalog.peek()!==null)out[CATALOG]=catalog.peek();return out}
async function snapshot(storage,catalog=null){if(catalog)await catalog.read();return rawSnapshot(storage,catalog)}
function verifyLocal(k,raw,available){
 check(category(k)&&typeof raw==='string'&&raw.length<=(k===CATALOG?MAX_FILE:30*1024*1024),'Clave de almacenamiento no válida.');
 if(k==='practica.audiveris.endpoint'){check(/^https?:\/\/[^\s]+$/.test(raw));return}
 if(k==='pulso.v2.score-motion'){check(['flow','systems','blocks'].includes(raw));return}
 const a=parseRaw(raw,k);jsonTree(a);
 if(k===PROFILE)profiles(a,available);
 else if(k===CATALOG){check(Array.isArray(a)&&a.length<=10000&&a.every(r=>obj(r)&&safeKey(r.id)&&typeof r.title==='string'&&Array.isArray(r.tracks)&&(!own(r,'notationStorageId')||typeof r.notationStorageId==='string'&&/^notation-[0-9a-f-]{36}$/i.test(r.notationStorageId)))&&new Set(a.map(r=>r.id)).size===a.length&&new Set(a.map(r=>r.notationStorageId||r.id)).size===a.length,'Catálogo de partituras no válido.')}
 else if(k===ORG){if(root.PracticaLibraryFolders?.validate)root.PracticaLibraryFolders.validate(a,available);else check(obj(a)&&Array.isArray(a.folders)&&obj(a.pieces))}
 else if(HISTORY.includes(k))check(Array.isArray(a)&&a.length<=MAX_ROWS&&a.every(obj));
 else if(category(k)==='recordings'){check(Array.isArray(a)&&a.length<=100&&a.every(r=>obj(r)&&safeKey(r.id)));const api=k.includes('piano-free')?root.PracticaPianoFree:root.PracticaWindFree;if(api?.validate)a.forEach(r=>api.validate(r))}
 else if(!k.startsWith('pulso.v1.'))check(obj(a));
}
function validate(b,available){
 check(obj(b)&&b.format===FORMAT&&b.version===VERSION&&Array.isArray(b.categories)&&b.categories.length>0&&new Set(b.categories).size===b.categories.length&&b.categories.every(k=>keys.includes(k))&&obj(b.storage)&&obj(b.originals));
 for(const [k,v] of Object.entries(b.storage)){check(b.categories.includes(category(k))||k===PROFILE&&['users','history','recordings','settings'].some(c=>b.categories.includes(c)));verifyLocal(k,v,available)}
 check(b.categories.includes('repertoire')||!Object.keys(b.originals).length);
 if(b.interpretations!==undefined){check(b.categories.includes('recordings')&&root.PracticaRecitalRecordings,'No se pueden leer las interpretaciones de la copia.');root.PracticaRecitalRecordings.decodeState(b.interpretations)}
 for(const [id,s] of Object.entries(b.originals)){check(safeKey(id));jsonTree(s);unpackSource(s)}
 if(b.categories.includes('repertoire')){const cat=parseRaw(b.storage[CATALOG],CATALOG)||[],missing=cat.filter(p=>!own(b.originals,p.notationStorageId||p.id)).map(p=>p.id);check(Array.isArray(b.missingOriginals||[])&&same([...missing].sort(),[...(b.missingOriginals||[])].sort()),'La lista de originales ausentes no coincide con el catálogo.');for(const p of cat.filter(p=>missing.includes(p.id)))check(p.tracks.some(t=>Array.isArray(t?.notes)&&t.notes.length),'Faltan los datos musicales de «'+p.title+'».')}
 return b;
}
async function capture(storage,idb,chosen,available,catalog=null){
 check(chosen.length&&chosen.every(k=>keys.includes(k)));const raw=await snapshot(storage,catalog),data={};
 for(const [k,v] of Object.entries(raw))if(k!==PROFILE&&chosen.includes(category(k)))data[k]=v;
 if(['users','history','recordings','settings'].some(c=>chosen.includes(c))&&raw[PROFILE])data[PROFILE]=JSON.stringify(stripProfile(profiles(parseRaw(raw[PROFILE],PROFILE),available),chosen));
 const result={format:FORMAT,version:VERSION,createdAt:new Date().toISOString(),categories:chosen,storage:data,originals:chosen.includes('repertoire')?await readOriginals(idb):{}};
 if(chosen.includes('repertoire')){
  const cat=parseRaw(data[CATALOG],CATALOG)||[],referenced=new Set(cat.map(p=>p.notationStorageId||p.id));
  // Never include a staged notation revision that the catalogue has not published.
  for(const key of Object.keys(result.originals))if(key.startsWith('notation-')&&!referenced.has(key))delete result.originals[key];
  result.missingOriginals=cat.filter(p=>!own(result.originals,p.notationStorageId||p.id)).map(p=>p.id);
  if(catalog)check(await catalog.read()===(raw[CATALOG]??null),'El repertorio cambió durante la copia. Vuelve a intentarlo.');
 }
 if(chosen.includes('recordings')&&root.PracticaRecitalRecordings)result.interpretations=await root.PracticaRecitalRecordings.exportState(idb);
 return validate(result,available);
}
function unionRows(a,b,id,kind){const out=a.slice(),by=new Map(a.map(r=>[id(r),r]));for(const r of b){const k=id(r);if(by.has(k)){if(!same(by.get(k),r))fail('Conflicto en '+kind+' ('+k+'). No se han cambiado tus datos.');continue;}by.set(k,r);out.push(r)}return out}
const rowId=r=>r.attemptId||r.id||JSON.stringify([r.when,r.pieceId,r.inst,r.part,r.mode,r.bpm,r.input,r.total,r.code,r.title]);
function mergeProfileState(current,incoming,selected,mode,available,keepUnmatched=false){
 const a=clone(profiles(current,available)), b=profiles(incoming,available), map=new Map(a.profiles.map(p=>[p.id,p]));
 // Missing identities are created to own restored history/recordings/fingerings.
 // A partial restore never deletes identities, since they may own other categories.
 if(mode==='replace'){
  for(const p of a.profiles){
   if(selected.includes('history')){for(const k of LISTS)p.data[k]=[];for(const prefs of Object.values(p.data.prefs))for(const k of HISTORY_PREFS)delete prefs[k]}
   if(selected.includes('users'))for(const prefs of Object.values(p.data.prefs))for(const k of Object.keys(prefs))if(!HISTORY_PREFS.includes(k))delete prefs[k];
  }
 }
 for(const source of b.profiles){
  let p=map.get(source.id);if(!p){p={...source,data:{scores:[],attempts:[],expression:[],prefs:{}}};a.profiles.push(p);map.set(p.id,p)}
  else if((p.name!==source.name||p.instrument!==source.instrument)&&mode==='merge')fail('El usuario '+p.name+' tiene otra identidad en la copia. No se han cambiado los datos.');
  else if(selected.includes('users')&&mode==='replace'){p.name=source.name;p.instrument=source.instrument;p.createdAt=source.createdAt}
  if(selected.includes('history'))for(const k of LISTS)p.data[k]=mode==='replace'?clone(source.data[k]):unionRows(p.data[k],source.data[k],rowId,'historial');
  for(const [inst,prefs] of Object.entries(source.data.prefs)){const dest=p.data.prefs[inst]??=( {} );for(const [k,v] of Object.entries(prefs)){
   const h=HISTORY_PREFS.includes(k);if(!(h?selected.includes('history'):selected.includes('users')))continue;
   if(k==='arcadeRecords'&&mode==='merge'){const m=new Map((dest[k]||[]).map(r=>[r.code,r]));for(const r of v){const old=m.get(r.code);if(!old||r.points>old.points||r.points===old.points&&r.best>old.best)m.set(r.code,r)}dest[k]=[...m.values()];check(dest[k].length<=1000,'Demasiados récords Arcade; no se han modificado los datos.')}
   else if(k==='libraryRecents'&&mode==='merge')dest[k]=[...new Set([...(dest[k]||[]),...v])].slice(0,500);
   else if(mode==='replace'||!own(dest,k))dest[k]=clone(v);
  }}
 }
 if(!keepUnmatched&&selected.includes('users')&&mode==='replace'&&selected.includes('history')&&selected.includes('recordings')&&selected.includes('settings'))a.profiles=a.profiles.filter(p=>b.profiles.some(q=>q.id===p.id));
 if(!a.profiles.some(p=>p.id===a.activeId)||mode==='replace'&&selected.includes('users'))a.activeId=a.profiles.some(p=>p.id===b.activeId)?b.activeId:a.profiles[0]?.id||null;
 return profiles(a,available)
}
function mergeObject(a,b,kind){const out={...a};for(const [k,v] of Object.entries(b)){if(own(out,k)&&!same(out[k],v))fail('Conflicto en '+kind+' ('+k+'). Elige sustituir esa categoría si quieres usar la copia.');out[k]=v}return out}
function plan(before,originals,b,selected,mode,available){
 validate(b,available);check(selected.length&&selected.every(k=>b.categories.includes(k))&&['merge','replace'].includes(mode));
 const next={...before};if(mode==='replace')for(const k of Object.keys(next))if(k!==PROFILE&&selected.includes(category(k)))delete next[k];
 for(const [k,raw] of Object.entries(b.storage)){
  if(k===PROFILE||!selected.includes(category(k)))continue;
  if(mode==='replace'||!own(next,k)){next[k]=raw;continue}
  if(category(k)==='settings'&&!k.startsWith('practica.positions.v1:'))continue;
  const a=parseRaw(next[k],k),v=()=>parseRaw(raw,k);
  if(k===ORG){const x=v(),y={version:1,folders:unionRows(a.folders,x.folders,r=>r.id,'carpetas'),pieces:mergeObject(a.pieces,x.pieces,'organización')};next[k]=JSON.stringify(y)}
  else if(k===CATALOG)next[k]=JSON.stringify(unionRows(a,v(),r=>r.id,'partituras'));
  else if(k===META||k.startsWith('practica.positions.v1:'))next[k]=JSON.stringify(mergeObject(a,v(),'datos personalizables'));
  else if(HISTORY.includes(k)||category(k)==='recordings')next[k]=JSON.stringify(unionRows(a,v(),rowId,'registros'));
  // Existing device settings win on merge.
 }
 if(selected.some(c=>['users','history','settings','recordings'].includes(c))&&(before[PROFILE]||b.storage[PROFILE]))next[PROFILE]=JSON.stringify(mergeProfileState(parseRaw(before[PROFILE],PROFILE),parseRaw(b.storage[PROFILE],PROFILE),selected,mode,available,!Array.isArray(b.interpretations)));
 const restored=selected.includes('repertoire')?(mode==='replace'?b.originals:mergeObject(originals,b.originals,'archivos originales')):originals;
 for(const [k,v] of Object.entries(next))verifyLocal(k,v,available);
 return {storage:next,originals:restored};
}
function clearHistory(before,available){const next={...before};HISTORY.forEach(k=>delete next[k]);delete next['pulso.v1.lastLessonRutaV1'];if(next[PROFILE])next[PROFILE]=JSON.stringify(stripProfile(profiles(parseRaw(next[PROFILE],PROFILE),available),['users']));return next}
function applyLocal(storage,before,next,catalog=null){for(const k of Object.keys(before))if((!catalog||k!==CATALOG)&&!own(next,k))storage.removeItem(k);for(const [k,v] of Object.entries(next))if((!catalog||k!==CATALOG)&&before[k]!==v)storage.setItem(k,v)}
async function commit(storage,idb,before,next,oldSources,newSources,oldTakes,newTakes,catalog=null){
 check(same(await snapshot(storage,catalog),before),'Los datos cambiaron durante la operación. Vuelve a intentarlo.');
 let originalsChanged=false,takesChanged=false,catalogChanged=false,localStarted=false;
 try{
  if(newSources){await writeOriginals(idb,newSources);originalsChanged=true}
  if(newTakes){await root.PracticaRecitalRecordings.restoreState(newTakes,idb);takesChanged=true}
  check(same(await snapshot(storage,catalog),before),'Los datos cambiaron durante la operación. Cierra las otras pestañas.');
  if(catalog&&(before[CATALOG]??null)!==(next[CATALOG]??null)){await catalog.commit(before[CATALOG]??null,next[CATALOG]??null);catalogChanged=true;}
  localStarted=true;applyLocal(storage,before,next,catalog);
 }catch(e){
  let recovered=true;
  if(localStarted)try{applyLocal(storage,rawSnapshot(storage,catalog),before,catalog)}catch{recovered=false}
  if(catalogChanged)try{await catalog.commit(next[CATALOG]??null,before[CATALOG]??null)}catch{recovered=false}
  if(originalsChanged)try{await writeOriginals(idb,oldSources)}catch{recovered=false}
  if(takesChanged)try{await root.PracticaRecitalRecordings.restoreState(oldTakes,idb)}catch{recovered=false}
  if(!recovered)fail('No se pudo completar ni revertir toda la operación. Conserva tu copia anterior y restaura con espacio libre.');
  fail((e?.message||'No se pudo completar')+' Se conservaron los datos anteriores.');
 }
}
function summary(b){
 const s=parseRaw(b.storage[PROFILE],PROFILE)||emptyProfile(),p=s.profiles,cat=parseRaw(b.storage[CATALOG],CATALOG)||[],org=parseRaw(b.storage[ORG],ORG)||emptyOrg();
 let n=HISTORY.reduce((sum,k)=>sum+(parseRaw(b.storage[k],k)||[]).length,0);
 for(const u of p){for(const k of LISTS)n+=u.data[k].length;for(const prefs of Object.values(u.data.prefs))n+=(prefs.arcadeRecords||[]).length}
 const recordings=Object.entries(b.storage).filter(([k])=>category(k)==='recordings').reduce((n,[k,v])=>n+parseRaw(v,k).length,0);
 return [b.categories.includes('users')?p.length+' usuarios':null,b.categories.includes('history')?n+' registros de puntuación/actividad':null,b.categories.includes('repertoire')?cat.length+' partituras importadas, '+org.folders.length+' carpetas/libros y '+Object.keys(b.originals).length+' originales'+(b.missingOriginals?.length?' · Aviso: '+b.missingOriginals.length+' partituras antiguas conservan los datos musicales, pero no el archivo fuente exacto':''):null,b.categories.includes('recordings')?recordings+' grabaciones libres, '+(b.interpretations?.length||0)+' interpretaciones':null,b.categories.includes('settings')?'Ajustes y digitaciones guardados':null].filter(Boolean).join(' · ');
}
function mount({pane=root.document?.getElementById('settingsPane-backup'),storage=root.localStorage,idb=root.indexedDB,available,catalog=root.PracticaCatalog?.store??null,reload=()=>root.location.reload()}={}){
 if(!pane||pane.querySelector('#deviceBackupWidget'))return;
 const doc=pane.ownerDocument,el=(tag,txt='',cls='')=>{const x=doc.createElement(tag);if(txt)x.textContent=txt;if(cls)x.className=cls;return x};
 const btn=(txt,fn,cls='secondary')=>{const b=el('button',txt,'button '+cls+' wide');b.type='button';b.onclick=fn;return b};
 const wrap=el('section','','score-reading-settings device-backup');wrap.id='deviceBackupWidget';pane.append(wrap);
 const old=pane.querySelector('section:not(.device-backup)');if(old){old.querySelector('h3').textContent='Usuarios';old.querySelector('p').textContent='Gestiona los perfiles o crea una copia individual de sus ajustes y estadísticas.';const b=old.querySelector('#settingsUsers');if(b)b.textContent='Gestionar usuarios'}
 const title=el('h3','Copias de seguridad del dispositivo','settings-section-title'),hint=el('p','Guarda tus datos en un archivo para trasladarlos a otro dispositivo. Se incluyen los originales de las partituras que importaste, no los archivos de fábrica ni la caché.','small muted');wrap.append(title,hint);
 const status=el('p','','small muted');status.setAttribute('role','status');
 function show(text,error=false){status.textContent=text;status.className='small '+(error?'error':'muted')}
 const choices=(cats,checked=true)=>{const box=el('fieldset','','device-backup-choices');box.append(el('legend','Qué datos incluir','small'));const controls=[];for(const k of cats){const l=el('label','','device-backup-option'),c=el('input');c.type='checkbox';c.checked=checked;c.value=k;l.append(c,el('span',CATS[k]));controls.push(c);box.append(l)}return {box,selected:()=>controls.filter(c=>c.checked).map(c=>c.value)}};
 let busy=false;
 async function run(fn){if(busy)return;busy=true;wrap.querySelectorAll('button,input,select').forEach(x=>x.disabled=true);try{await fn()}catch(e){show(e.message||'Operación no completada.',true)}finally{busy=false;wrap.querySelectorAll('button,input,select').forEach(x=>x.disabled=false)}}
 async function exportFile(cats){show('Preparando copia…');const b=await capture(storage,idb,cats,available,catalog),body=JSON.stringify(b);check(new Blob([body]).size<=MAX_FILE,'La copia supera 150 MB. Haz copias parciales.');const u=URL.createObjectURL(new Blob([body],{type:'application/json'})),a=el('a');a.href=u;a.download='Practica-'+new Date().toISOString().slice(0,10)+(cats.length===keys.length?'-total':'-parcial')+'.practica-backup.json';doc.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000);show('Copia preparada: '+summary(b)+'. Conserva el archivo en un lugar seguro.')}
 const exp=el('details');exp.append(el('summary','Crear copia parcial'));const ec=choices(keys);exp.append(ec.box,btn('Guardar copia parcial',()=>run(()=>exportFile(ec.selected()))));
 const restoreBox=el('div','','device-backup-restore');restoreBox.hidden=true;
 const file=el('input');file.type='file';file.accept='.json,application/json';file.hidden=true;let pending=null;
 file.onchange=()=>run(async()=>{restoreBox.hidden=true;pending=null;const f=file.files?.[0];file.value='';if(!f)return;check(f.size<=MAX_FILE,'La copia supera 150 MB.');
 let b;try{b=JSON.parse(await f.text())}catch{fail('El archivo no contiene una copia JSON válida.')}
 validate(b,available);pending=b;restoreBox.replaceChildren(el('h4','Revisar copia'),el('p',summary(b),'small'),el('p','Fecha: '+String(b.createdAt||'No indicada').slice(0,30),'small muted'));
 const rc=choices(b.categories);restoreBox.append(rc.box);
 const label=el('label','Cómo restaurar','device-backup-mode'),mode=el('select');for(const [v,t] of [['merge','Combinar con los datos actuales'],['replace','Sustituir las categorías elegidas']]){const opt=el('option',t);opt.value=v;mode.append(opt)}label.append(mode);restoreBox.append(label,el('p','Combinar conserva preferencias actuales, une registros por identificador y detiene la operación si hay conflictos. Sustituir elimina los datos de las categorías seleccionadas antes de recuperar los de la copia. Una restauración parcial conserva los usuarios necesarios para las demás categorías. Las copias anteriores a Mis interpretaciones no sustituyen esa biblioteca.','small muted'));
 restoreBox.append(btn('Confirmar restauración',()=>run(async()=>{
  check(rc.selected().length,'Elige al menos una categoría.');const b=pending,selected=rc.selected(),before=await snapshot(storage,catalog),originals=selected.includes('repertoire')?await readOriginals(idb):{},p=plan(before,originals,b,selected,mode.value,available);
  if(!root.confirm('¿'+(mode.value==='replace'?'Sustituir':'Combinar')+' '+selected.map(k=>CATS[k]).join(', ')+'? Recomendamos guardar una copia anterior.'))return;
  const restoreTakes=selected.includes('recordings')&&Array.isArray(b.interpretations)&&root.PracticaRecitalRecordings,oldTakes=restoreTakes?await root.PracticaRecitalRecordings.exportState(idb):null,newTakes=restoreTakes?(mode.value==='replace'?b.interpretations:root.PracticaRecitalRecordings.mergeState(oldTakes,b.interpretations)):null;
  await commit(storage,idb,before,p.storage,originals,selected.includes('repertoire')?p.originals:null,oldTakes,newTakes,catalog);show('Copia restaurada. Recargando…');reload();
 }),'primary'),btn('Cancelar restauración',()=>{pending=null;restoreBox.hidden=true;show('')}));restoreBox.hidden=false;show('Copia validada. Todavía no se ha modificado ningún dato.')});
 wrap.append(btn('Guardar copia total',()=>run(()=>exportFile(keys)),'primary'),exp,btn('Restaurar una copia',()=>file.click()),file,restoreBox,status);
 const reset=el('details','','device-backup-danger');reset.append(el('summary','Restablecer datos'),el('p','Antes de borrar nada, recomendamos guardar una copia total. Estas acciones no eliminan otras aplicaciones ni las partituras de fábrica.','small muted'));
 const confirmText=(placeholder)=>{const x=el('input');x.type='text';x.autocomplete='off';x.spellcheck=false;x.placeholder=placeholder;x.setAttribute('aria-label','Escribe '+placeholder+' para confirmar');return x};
 const h=confirmText('BORRAR HISTORIAL'),r=confirmText('BORRAR TODO');
 reset.append(el('h4','Borrar puntuaciones e historial'),el('p','Elimina resultados, marcas Arcade, historial de práctica y registros de versiones antiguas de todos los usuarios. Conserva los usuarios, partituras, grabaciones, favoritos y ajustes.','small'),h,btn('Borrar puntuaciones e historial',()=>run(async()=>{check(h.value==='BORRAR HISTORIAL','Escribe BORRAR HISTORIAL para confirmar.');if(!root.confirm('¿Borrar definitivamente las puntuaciones e historial de todos los usuarios?'))return;const before=await snapshot(storage,catalog);await commit(storage,idb,before,clearHistory(before,available),null,null,null,null,catalog);show('Historial eliminado. Recargando…');reload()}),'secondary'),
 el('h4','Restablecer toda la aplicación'),el('p','Elimina perfiles, puntuaciones, partituras importadas, organización, grabaciones y preferencias guardadas. Se conserva el catálogo de fábrica.','small'),r,btn('Restablecer todo',()=>run(async()=>{check(r.value==='BORRAR TODO','Escribe BORRAR TODO para confirmar.');if(!root.confirm('¿Restablecer Práctica y borrar todos tus datos locales? Esta acción no se puede deshacer sin copia.'))return;const before=await snapshot(storage,catalog),originals=await readOriginals(idb);const oldTakes=root.PracticaRecitalRecordings?await root.PracticaRecitalRecordings.exportState(idb):null;await commit(storage,idb,before,{},originals,{},oldTakes,oldTakes?[]:null,catalog);
 try{const db=await openDb(idb,'practica-engraved-cache');await new Promise((res,rej)=>{const tx=db.transaction(['meta','payload'],'readwrite');tx.objectStore('meta').clear();tx.objectStore('payload').clear();tx.oncomplete=res;tx.onerror=tx.onabort=rej});db.close()}catch{}
 show('Datos restablecidos. Recargando…');reload()}),'secondary'));
 wrap.append(reset);
}
const api={FORMAT,VERSION,CATS,category,rawSnapshot,snapshot,profiles,stripProfile,capture,validate,plan,clearHistory,commit,readOriginals,writeOriginals,summary,mount};
if(typeof module==='object'&&module.exports)module.exports=api;else{root.PracticaDeviceBackup=api;const boot=()=>mount({available:typeof namesByInstrument!=='undefined'?new Set(namesByInstrument.keys()):undefined});if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot()}
})(globalThis);
