/* One original repertoire row owns a separate, optional Arcade edition.
 * The linked source stays in IndexedDB with the parent and is never listed
 * as a practice score. A stable content token keeps challenge marks distinct. */
(function(root){
'use strict';
const cache=new WeakMap(),obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
function valid(v){
 return obj(v)&&v.version===1&&obj(v.piece)&&typeof v.piece.title==='string'&&
  Array.isArray(v.piece.tracks)&&v.piece.tracks.some(t=>Array.isArray(t?.notes)&&t.notes.length)&&
  !v.piece.arcadeVersion&&!v.piece.arcadeLinkedSource&&obj(v.source)&&['musicxml','midi','internal'].includes(v.source.format)&&
  typeof v.source.sha256==='string'&&/^[a-f0-9]{64}$/.test(v.source.sha256)&&typeof v.source.bytes==='string'&&v.source.bytes.length>0;
}
function make(piece,source){
 if(!obj(piece))throw Error('La versión Arcade no contiene música.');
 const {arcadeVersion,arcadeLinkedSource,arcadeEdition,navigation,...clean}=piece;
 const v={version:1,piece:clean,source};
 if(!valid(v))throw Error('La versión Arcade no es válida.');
 return v;
}
function playable(parent){
 if(!parent?.arcadeVersion)return parent;
 const v=parent.arcadeVersion;if(!valid(v))throw Error('La versión de Arcade vinculada no es válida.');
 if(!cache.has(v))cache.set(v,{...v.piece,id:'arcade-version-'+v.source.sha256.slice(0,40),arcadeEdition:v.piece.arcadeCodeIdentity?v.piece.arcadeCodeIdentity.edition:'linked:'+v.source.sha256,arcadeLinkedSource:v.source});
 return cache.get(v);
}
function display(chart,parent){
 return parent?.arcadeVersion?{...chart,title:parent.title,linkedArcade:true}:chart;
}
function replace(rows,id,version){
 if(!Array.isArray(rows)||!rows.some(p=>p.id===id))throw Error('La partitura original ya no está en el repertorio.');
 if(version!=null&&!valid(version))throw Error('La versión Arcade no es válida.');
 return rows.map(p=>{if(p.id!==id)return p;const {arcadeVersion,...original}=p;return version?{...original,arcadeVersion:version}:original});
}
const api={valid,make,playable,display,replace};
if(typeof module==='object'&&module.exports)module.exports=api;else root.PracticaArcadeLink=Object.freeze(api);
})(globalThis);
