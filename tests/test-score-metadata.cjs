const assert=require('node:assert/strict');
const fs=require('node:fs');
const M=require('../dist/score-metadata.js');
const E=(name,txt='',attrs={},children=[])=>({localName:name,textContent:txt,children,getAttribute:k=>attrs[k]||null,getElementsByTagNameNS(ns,tag){return this.children.flatMap(n=>[...(n.localName===tag?[n]:[]),...n.getElementsByTagNameNS(ns,tag)]);}});
const doc={documentElement:E('score-partwise','',{},[
 E('work','',{},[E('work-title','Sonatina')]),E('movement-title','Andante'),
 E('identification','',{},[E('creator','J. S. Bach',{type:'composer'}),E('creator','Otra persona',{type:'lyricist'})]),
 E('credit','',{},[E('credit-type','subtitle'),E('credit-words','Op. 12 n.º 2')])
])};
assert.deepEqual(M.fromDocument(doc,'Sonatina'),{title:'Sonatina',subtitle:'Op. 12 n.º 2',composer:'J. S. Bach'});
doc.documentElement.children.pop();
assert.equal(M.fromDocument(doc,'Sonatina').subtitle,''); // Movimiento ≠ subtítulo explícito.
const native={documentElement:E('museScore','',{},[E('Score','',{},[E('metaTag','Incorrecto',{name:'composer'}),E('Staff','',{},[E('VBox','',{},[E('Text','',{},[E('style','Subtitle'),E('text','Subtítulo nativo')]),E('Text','',{},[E('style','Composer'),E('text','No usar como subtítulo')])]),E('Measure'),E('VBox','',{},[E('Text','',{},[E('style','Subtitle'),E('text','No es cabecera')])])])])])};
assert.equal(M.fromNativeDocument(native,'Obra').subtitle,'Subtítulo nativo');
doc.documentElement.children.push(E('credit','',{},[E('credit-type','composer'),E('credit-words','No extraer')]),E('credit','',{},[E('credit-words','Sin tipo')]),E('credit','',{},[E('credit-type','subtitle'),E('credit-words','Línea uno'),E('credit-words','línea dos')]),E('credit','',{},[E('credit-type','subtitle'),E('credit-words','Línea uno línea dos')]));
assert.equal(M.fromDocument(doc,'Sonatina').subtitle,'Línea uno línea dos');
assert.equal(M.fromDocument(doc,'Sonatina').composer,'J. S. Bach');
assert.deepEqual(M.builtin({title:'Estrellita',author:'Melodía tradicional · fragmento'}),{title:'Estrellita',subtitle:'Fragmento',composer:'Tradicional'});
assert.deepEqual(M.builtin({title:'Primeros pasos',author:'Ejercicio original · MIDI de prueba'}),{title:'Primeros pasos',subtitle:'MIDI de prueba',composer:'Práctica'});
assert.deepEqual(M.normalized({title:'  Mi título\n ',composer:'  Ana  García ',subtitle:'  '}),{title:'Mi título',subtitle:'',composer:'Ana García'});
let p={id:'xml-1',title:'Mi partitura',subtitle:'',tracks:[1]};
assert(M.missing(p));M.fillMissing(p,{subtitle:'No sustituir vacío',composer:'Compositor'});
assert.deepEqual(p,{id:'xml-1',title:'Mi partitura',subtitle:'',composer:'Compositor',tracks:[1]});
assert(!M.missing(p));
const map=new Map(),storage={getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,v)};
M.override(storage,'demo',{title:'Lección inicial',subtitle:'Andante',composer:'Práctica'});
M.override(storage,'twinkle',{title:'Estrella',subtitle:'',composer:'Tradicional'});
assert.equal(M.loadOverrides(storage).demo.title,'Lección inicial');assert.equal(M.loadOverrides(storage).twinkle.composer,'Tradicional');
const html=fs.readFileSync('dist/index.html','utf8');
assert.match(html,/id="scoreMetadataTitle" required/);
assert.match(html,/id="scoreMetadataSubtitle"/);assert.match(html,/id="scoreMetadataComposer"/);
assert.match(html,/id="sheetEditMetadata"/);
assert.match(html,/scoreMetadata\.override\(localStorage,p\.id,\{\.\.\.updated,\.\.\.\(difficultySelection!=='auto'\?\{difficultyOverride:difficultySelection\}:\{\}\)\}\)/);
assert.match(html,/PracticaImports\.commitCatalog\(catalogStore,localStorage,raw,list\.map\(q=>q\.id===p\.id\?revised:q\),null\)/);
assert.match(html,/await metadataDecision\(\{\.\.\.p,\.\.\.detectedMetadata,title:defaultTitle\}/);
assert.match(html,/if\(!metadata\)/);
console.log('Datos de partitura: título, subtítulo, autor XML, catálogo integrado y ajustes de edición verificados.');
