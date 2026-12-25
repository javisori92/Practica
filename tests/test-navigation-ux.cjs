'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const h=fs.readFileSync(require.resolve('../dist/index.html'),'utf8'),css=fs.readFileSync(require.resolve('../dist/navigation-ux.css'),'utf8');
const clip=(first,last)=>h.slice(h.indexOf(first),h.indexOf(last,h.indexOf(first)));
assert.ok(h.indexOf('id="catalogControls"')<h.indexOf('id="import"'));
assert.ok(h.indexOf('id="import"')<h.indexOf('id="pieces"'));
for(const id of ['sheetPractice','sheetListen','setupStart','lessonAdvanced','rutaProfile'])assert.equal((h.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
assert.ok(css.includes('body.live-session .setup-quick-start'));
assert.ok(css.includes('min-height:44px'));
const el=(tag,text='',cls='')=>({tag,textContent:text,cls,dataset:{},attrs:{},children:[],append(...x){this.children.push(...x)},replaceChildren(...x){this.children=x},setAttribute(k,v){this.attrs[k]=v},querySelectorAll(){return this.children.flatMap(x=>x.children?.filter(c=>c.dataset.favorite)||[])},focus(){this.focused=true}});
const els={pieces:el('ul'),pieceCount:el('span'),search:{value:''}};
const profiles={piano:{},flute:{}};let who='piano';
const folders=require('../dist/library-folders.js'),organization=folders.empty();
const folderAdapter={entry:folders.entry,scope:()=>false,state:()=>organization,draw(){},filterFolder:folders.filterFolder,current:()=>null,idMeta:id=>folders.entry(organization,id),sortPieces:folders.sortPieces};
const context=vm.createContext({window:{PracticaLibraryFolders:{init:()=>folderAdapter}},localStorage:{},namesByInstrument:new Map(),$:id=>els[id],item:el,
  safeGet:(k,f)=>profiles[who][k]??f,safeSet:(k,v)=>(profiles[who][k]=v,true),catalogBestRecord:()=>null,
  page:'library',instrumentId:'piano',filter:'all',pieces:[{id:'one',title:'Àlpha',diff:'Fácil'},{id:'two',title:'Beta',diff:'Intermedio'}],piece:{id:'one'},catalogueIssue:p=>p.id==='two'?'No compatible':''});
vm.runInContext(clip("let libraryCollection='all';","function selectPiece(id)"),context);
const run=x=>vm.runInContext(x,context), rows=()=>els.pieces.children.map(x=>x.children[0]?.dataset.piece).filter(Boolean);
run('renderLibrary()');assert.deepEqual(rows(),['one','two']);
run("toggleLibraryFavorite('two');libraryCollection='favorites';renderLibrary()");assert.deepEqual(rows(),['two']);assert.equal(profiles.piano.libraryFavorites[0],'two');
run("rememberLibraryPiece('one');rememberLibraryPiece('two');rememberLibraryPiece('one');libraryCollection='recent';renderLibrary()");assert.deepEqual(rows(),['one','two']);
who='flute';run("libraryCollection='favorites';renderLibrary()");assert.deepEqual(rows(),[]);
who='piano';run("libraryCollection='all';renderLibrary()");els.search.value='alpha';run('renderLibrary()');assert.deepEqual(rows(),['one']);
els.search.value='';run("page='catalog';renderLibrary()");assert.deepEqual(rows(),['one']);
console.log('Navigation UX: relocated imports, accessible CTA, per-instrument favorites and recents, accented search, compatibility filtering OK.');
