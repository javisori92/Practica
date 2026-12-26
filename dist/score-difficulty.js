/* One automatic repertoire classification rule for all score imports.
 * Version 1 intentionally retains the historical, two-label rule:
 * Intermedio when any track has more than 90 notes or a duration below
 * half a quarter-note beat; Fácil otherwise. This is not a grading engine.
 * Versioned migration changes only this derived label and its marker.
 */
(function(root){
'use strict';
const VERSION=1,KEY='pulso.v1.pieces';
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
function classify(p){
 if(!object(p)||!Array.isArray(p.tracks)||!p.tracks.length||!p.tracks.every(t=>object(t)&&Array.isArray(t.notes)&&t.notes.every(n=>object(n)&&typeof n.duration==='number'&&Number.isFinite(n.duration)&&n.duration>0))||!p.tracks.some(t=>t.notes.length))return null;
 return p.tracks.some(t=>t.notes.length>90||t.notes.some(n=>n.duration<.5))?'Intermedio':'Fácil';
}
// There is currently no manual difficulty editor in Práctica. Respect
// explicit provenance if a future/older file declares a manual override.
function manual(p){return p?.difficultyMode==='manual'||p?.difficultySource==='manual'||p?.difficultyManual===true||p?.manualDifficulty===true||typeof p?.difficultyOverride==='string'||typeof p?.diffOverride==='string'}
function fields(p){
 const diff=classify(p);
 if(diff===null||manual(p)||Number.isSafeInteger(p.difficultyRuleVersion)&&p.difficultyRuleVersion>VERSION)return {};
 return {diff,difficultyRuleVersion:VERSION};
}
function stamp(p){return Object.assign(p,fields(p))}
function migrateCatalog(catalog){
 if(!Array.isArray(catalog))throw Error('El catálogo local no tiene un formato válido.');
 let migrated=0,labelsChanged=0,skipped=0;
 const next=catalog.map(p=>{
  if(!object(p)||manual(p)||Number.isSafeInteger(p.difficultyRuleVersion)&&p.difficultyRuleVersion>=VERSION){skipped++;return p}
  const update=fields(p);if(!Object.hasOwn(update,'diff')){skipped++;return p;}
  migrated++;if(p.diff!==update.diff)labelsChanged++;return {...p,...update};
 });
 return {catalog:migrated?next:catalog,migrated,labelsChanged,skipped};
}
function migrateStorage(storage,key=KEY){
 let raw=null,catalog=null;
 try{
  if(!storage)return {catalog:null,migrated:0,labelsChanged:0,error:'No hay almacenamiento local disponible.'};
  raw=storage.getItem(key);if(raw===null)return {catalog:null,migrated:0,labelsChanged:0};
  catalog=JSON.parse(raw);const result=migrateCatalog(catalog);
  if(!result.migrated)return result;
  // No metadata write until every row and the complete replacement payload
  // have been built. A single setItem encodes the label and revision together.
  const next=JSON.stringify(result.catalog);
  if(storage.getItem(key)!==raw)throw Error('El catálogo cambió durante la actualización. Se volverá a intentar al abrir la aplicación.');
  storage.setItem(key,next);return result;
 }catch(e){return {catalog:Array.isArray(catalog)?catalog:null,migrated:0,labelsChanged:0,error:e?.message||'No se pudo actualizar la dificultad del catálogo.'}}
}
const api=Object.freeze({VERSION,KEY,classify,fields,stamp,migrateCatalog,migrateStorage});
if(typeof module==='object'&&module.exports)module.exports=api;else root.PracticaDifficulty=api;
})(globalThis);
