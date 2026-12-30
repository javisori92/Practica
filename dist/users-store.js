/* Local profile registry; one write commits a complete operation or none. */
((root)=>{
 'use strict';
 const KEY='pulso.users.v1', lists=['scores','attempts','expression'], MAX_USERS=60, MAX_ROWS=20000;
 const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
 const require_= (v,msg)=>{if(!v)throw Error(msg);};
 function createStore(storage,ids,key=KEY,makeId=()=>root.crypto.randomUUID()){
  const instruments=new Set(ids);
  const empty=()=>({version:1,activeId:null,profiles:[]});
  const base=(name,instrument)=>{
   const clean=typeof name==='string'?name.trim().replace(/\s+/gu,' '):'';
   require_(clean.length>0&&clean.length<=40&&!/[<>@\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/u.test(clean),'Escribe un nombre de entre 1 y 40 caracteres.');
   require_(instruments.has(instrument),'Elige un instrumento disponible.');
   return {name:clean,instrument};
  };
  const blank=()=>({scores:[],attempts:[],expression:[],prefs:{}});
  function readAll(raw=storage?.getItem(key)){
   if(!storage)return empty();
   if(!raw)return empty();
   const parsed=JSON.parse(raw);
   require_(object(parsed)&&parsed.version===1&&Array.isArray(parsed.profiles),'Los usuarios del dispositivo no se pueden leer. No se sobrescribirán.');
   const seen=new Set(),profiles=parsed.profiles.map(p=>{
    require_(object(p)&&typeof p.id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(p.id)&&!seen.has(p.id)&&object(p.data),'Los usuarios del dispositivo no se pueden leer. No se sobrescribirán.');
    seen.add(p.id);const fields=base(p.name,p.instrument);
    const data={...blank(),prefs:object(p.data.prefs)?p.data.prefs:{}};
    for(const k of lists)data[k]=Array.isArray(p.data[k])?p.data[k].filter(row=>object(row)&&row.profileId===p.id):[];
    return {...fields,id:p.id,createdAt:Number.isFinite(p.createdAt)?p.createdAt:Date.now(),data};
   });
   return {version:1,activeId:profiles.some(p=>p.id===parsed.activeId)?parsed.activeId:profiles[0]?.id||null,profiles};
  }
  // Only retain preferences, never the parsed history. A changed storage
  // value (including a write in another tab) invalidates the snapshot.
  let previous,preferences;
  function profilePreferences(id){
   const raw=storage?.getItem(key);
   if(!preferences||raw!==previous){
    preferences=new Map(readAll(raw).profiles.map(p=>[p.id,p.data.prefs]));
    previous=raw;
   }
   require_(preferences.has(id),'Ese usuario ya no está disponible.');
   return preferences.get(id);
  }
  function resumeLessons(id,preferred){
   // One snapshot for all instruments. Do not copy history or Arcade records here.
   const data=profilePreferences(id),recent=[];
   for(const inst of [preferred,...[...instruments].filter(i=>i!==preferred)]){
    const value=data[inst]?.resume;
    if(object(value)&&value.inst===inst)recent.push(value);
   }
   const stamp=v=>Number.isSafeInteger(v.savedAt)?v.savedAt:0;
   recent.sort((a,b)=>stamp(b)-stamp(a));
   return typeof structuredClone==='function'?structuredClone(recent):JSON.parse(JSON.stringify(recent));
  }
  function preferenceSnapshot(id,inst){
   require_(instruments.has(inst),'Instrumento no válido.');
   const value=profilePreferences(id)[inst];
   return object(value)?value:{};
  }
  function change(fn){
   let st;try{st=readAll();}catch(e){throw Error('No se pudieron leer los usuarios. No se han cambiado tus datos.');}
   const value=fn(st);
   try{require_(storage,'Sin almacenamiento');storage.setItem(key,JSON.stringify(st));preferences=previous=undefined;}catch(e){throw Error('No se pudo guardar en este dispositivo. Comprueba el espacio disponible.');}
   return value;
  }
  const find=(s,id)=>s.profiles.find(p=>p.id===id);
  const required=(s,id)=>{const p=find(s,id);require_(p,'Ese usuario ya no está disponible.');return p};
  const publicInfo=({data,...p})=>p;
  const read=()=>{const s=readAll();return {activeId:s.activeId,profiles:s.profiles.map(publicInfo)}};
  const current=()=>{const s=readAll(),p=find(s,s.activeId);return p?publicInfo(p):null};
  function insert(info,data,cloning=false){
   const fields=base(info?.name,info?.instrument);
   return change(s=>{
    require_(s.profiles.length<MAX_USERS,'Has alcanzado el límite de usuarios en este dispositivo.');
    const id=makeId();require_(/^[a-zA-Z0-9_-]{1,100}$/.test(id)&&!find(s,id),'No se pudo crear un identificador de usuario.');
    const own=blank(),p={...fields,id,createdAt:Date.now(),data:own};
    if(cloning&&object(data)){
     for(const k of lists){const rows=Array.isArray(data[k])?data[k].filter(object):[];require_(rows.length<=MAX_ROWS,'La copia supera el límite de resultados. No se ha modificado ningún dato.');own[k]=rows.map(a=>({...a,profileId:id,alias:p.name}));}
     own.prefs=object(data.prefs)?data.prefs:{};
    }
    s.profiles.push(p);s.activeId=id;return publicInfo(p);
   });
  }
  function select(id){return change(s=>{required(s,id);s.activeId=id;return id;});}
  function update(id,info){const input=base(info?.name,info?.instrument);return change(s=>Object.assign(required(s,id),input)&&id);}
  function remove(id){return change(s=>{required(s,id);s.profiles=s.profiles.filter(p=>p.id!==id);if(s.activeId===id)s.activeId=s.profiles[0]?.id||null;return s.activeId;});}
  function retrieve(id){return required(readAll(),id);}
  function list(id,list){if(!lists.includes(list))return [];return retrieve(id).data[list].map(x=>({...x}));}
  function setList(id,list,rows){require_(lists.includes(list)&&Array.isArray(rows),'Estadísticas no válidas.');return change(s=>{const p=required(s,id);require_(rows.length<=MAX_ROWS,'Límite de historial alcanzado. Exporta una copia antes de continuar.');p.data[list]=rows.filter(object).map(x=>({...x,profileId:id}));});}
  function appendChecked(rows,row){require_(rows.length<MAX_ROWS,'Límite de historial alcanzado. Exporta una copia antes de continuar.');return [row,...rows];}
  function recordAttempt(id,row,eligible,similar){
   require_(object(row)&&typeof similar==='function','Resultado no válido.');
   return change(s=>{
    const p=required(s,id),d=p.data,entry={...row,profileId:id,alias:p.name};
    const duplicate=d.attempts.some(r=>entry.attemptId?r.attemptId===entry.attemptId:r.when===entry.when&&r.pieceId===entry.pieceId&&r.inst===entry.inst&&r.part===entry.part&&r.mode===entry.mode&&r.bpm===entry.bpm&&r.input===entry.input&&r.total===entry.total);
    if(!duplicate)d.attempts=appendChecked(d.attempts,entry);
    if(eligible&&!d.scores.some(r=>similar(r,entry)&&r.total>entry.total))d.scores=appendChecked(d.scores.filter(r=>!similar(r,entry)),entry);
    return {attempts:d.attempts,scores:d.scores};
   });
  }
  function recordBest(id,kind,row,similar){
   require_(lists.includes(kind)&&object(row)&&typeof similar==='function','Resultado no válido.');
   return change(s=>{
    const p=required(s,id),rows=p.data[kind];
    if(rows.some(r=>similar(r,row)&&r.total>=row.total))return false;
    p.data[kind]=appendChecked(rows.filter(r=>!similar(r,row)),{...row,profileId:id,alias:p.name});return true;
   });
  }
  function allResults(){
   const out={scores:[],attempts:[],expression:[]};
   for(const p of readAll().profiles)for(const k of lists)for(const row of p.data[k])out[k].push({...row,alias:p.name});
   return out;
  }
  function prefs(id,inst){
   const value=preferenceSnapshot(id,inst);
   return typeof structuredClone==='function'?structuredClone(value):JSON.parse(JSON.stringify(value));
  }
  function setPrefs(id,inst,next){require_(instruments.has(inst)&&object(next),'Ajustes no válidos.');return change(s=>{const p=required(s,id);p.data.prefs[inst]={...next};});}
  return Object.freeze({read,current,select,update,remove,retrieve,list,setList,prefs,setPrefs,resumeLessons,recordAttempt,recordBest,allResults,
   add:info=>insert(info,null),restore:(info,data)=>insert(info,data,true) });
 }
 const api=Object.freeze({KEY,createStore});
 if(typeof module==='object'&&module.exports)module.exports=api;else root.PracticaProfileStore=api;
})(globalThis);
