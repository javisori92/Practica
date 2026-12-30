(function(root){
'use strict';
const KEY='practica.library.organization.v1', copy=x=>JSON.parse(JSON.stringify(x)), norm=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase(), empty=()=>({version:1,folders:[],pieces:{}}), clean=(v,n=100)=>String(v??'').trim().slice(0,n), validId=v=>typeof v==='string'&&/^[\p{L}\d][\p{L}\d_.:-]{0,159}$/u.test(v)&&!['constructor','prototype'].includes(v), own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k), record=v=>v&&typeof v==='object'&&!Array.isArray(v), entry=(s,id)=>own(s.pieces,id)?s.pieces[id]:{folder:null,instruments:null,style:'',film:'',type:'',description:'',order:0};
// A category is a presentation/organization choice, not a musical type.
// The old free-text type/style/film fields are retained even when a new
// category hides them. Missing category is accepted for all earlier files.
const CATEGORY_OPTIONS=[['none','Sin categoría'],['soundtrack','Banda sonora'],['videogames','Videojuegos'],['classical','Música clásica'],['popular','Música popular'],['jazz','Jazz'],['traditional','Música tradicional'],['study','Didáctica / estudio'],['other','Otra categoría']];
const CATEGORY_LABELS=new Map(CATEGORY_OPTIONS),CATEGORY_IDS=new Set([...CATEGORY_LABELS.keys(),'legacy']);
const CATEGORY_ALIASES={
 soundtrack:['banda sonora','bandas sonoras','bso','ost','cine','pelicula','soundtrack','film'],
 videogames:['videojuego','videojuegos','video game','video games','videogames','gaming'],
 classical:['musica clasica','clasica','classical','classic'],
 popular:['musica popular','popular','pop'],jazz:['jazz'],
 traditional:['musica tradicional','tradicional','folklore','folclore'],
 study:['didactica / estudio','didactica','estudio','ejercicio','metodo','leccion','educativa'],
 other:['otra categoria','otra','otro'],none:['sin categoria']
};
function legacyCategory(value){const n=norm(value);return Object.keys(CATEGORY_ALIASES).find(k=>CATEGORY_ALIASES[k].includes(n))||null;}
function effectiveCategory(m={}){
 if(CATEGORY_IDS.has(m.category))return m.category;
 const old=legacyCategory(m.type);if(old)return old;
 if(clean(m.type))return 'legacy';
 return clean(m.game)?'videogames':clean(m.film)?'soundtrack':'none';
}
function categoryLabel(m={}){const c=effectiveCategory(m);return c==='legacy'?clean(m.type):CATEGORY_LABELS.get(c)||'';}
function filmSubtitle(m={}){return effectiveCategory(m)==='soundtrack'&&clean(m.film)?'De la película '+clean(m.film):'';}
function originSubtitle(m={}){return effectiveCategory(m)==='videogames'&&clean(m.game)?'Del videojuego '+clean(m.game):filmSubtitle(m);}
function validate(s,known){
 if(!record(s)||s.version!==1||!Array.isArray(s.folders)||s.folders.length>5000||!record(s.pieces)||Object.keys(s.pieces).length>20000)throw Error('Organización no válida.');
 const ids=new Set(), folders=s.folders.map(f=>{if(!record(f)||!validId(f.id)||ids.has(f.id)||!clean(f.name)||!['book','folder'].includes(f.kind)||f.parent!==null&&f.parent!==''&&!validId(f.parent))throw Error('Carpeta no válida.');ids.add(f.id);return {id:f.id,parent:f.parent||null,name:clean(f.name,140),kind:f.kind,author:clean(f.author,100),description:clean(f.description,5000)}});
 const by=new Map(folders.map(f=>[f.id,f])), names=new Set();
 for(const f of folders){let cursor=f.parent,seen=new Set([f.id]);while(cursor!==null){if(!by.has(cursor)||seen.has(cursor))throw Error('Jerarquía no válida.');seen.add(cursor);cursor=by.get(cursor).parent}const k=(f.parent||'')+'\0'+norm(f.name);if(names.has(k))throw Error('Ya hay una carpeta con ese nombre.');names.add(k)}
 const pieces={};for(const [id,m] of Object.entries(s.pieces)){if(!validId(id)||!record(m)||m.folder!==null&&!by.has(m.folder)||m.instruments!==null&&(!Array.isArray(m.instruments)||!m.instruments.length||m.instruments.some(x=>!validId(x)||known&&!known.has(x)))||!Number.isSafeInteger(m.order)||m.order<0||m.order>10000000)throw Error('Organización de pieza no válida.');if(m.category!==undefined&&!CATEGORY_IDS.has(m.category))throw Error('Categoría de partitura no válida.');pieces[id]={folder:m.folder,instruments:m.instruments===null?null:[...new Set(m.instruments)],...(m.category!==undefined?{category:m.category}:{}),style:clean(m.style),film:clean(m.film),...(m.game!==undefined?{game:clean(m.game)}:{}),type:clean(m.type),description:clean(m.description,5000),order:m.order}}
 return {version:1,folders,pieces}
}
// A book chosen in a score form is only a pending location until the
// score's organization is committed. Reuse an existing sibling book with
// the same normalized name; do not silently repurpose an existing folder.
function resolveNewBook(s,draft){
 const name=clean(draft?.name,140),parent=draft?.parent||null;
 if(!name)throw Error('Escribe el nombre del nuevo libro.');
 if(parent&&!s.folders.some(f=>f.id===parent))throw Error('La carpeta del nuevo libro ya no existe.');
 const existing=s.folders.find(f=>f.parent===parent&&norm(f.name)===norm(name));
 if(existing&&existing.kind!=='book')throw Error('Ya hay una carpeta con ese nombre. Elige otro nombre para el libro.');
 return {name,parent,existing:existing?.id||null};
}
function createStore(storage,known){
 let lastRaw, cached;const read=()=>{const raw=storage.getItem(KEY);if(raw!==lastRaw||!cached){cached=raw===null?empty():validate(JSON.parse(raw),known);lastRaw=raw}return copy(cached)};
 const write=s=>{const v=validate(s,known),raw=JSON.stringify(v);if(raw.length>20*1024*1024)throw Error('La organización supera el límite.');storage.setItem(KEY,raw);return copy(v)};
 const nextId=()=> 'folder-'+(root.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2));
 return {read,restore:write,add(name,parent=null,kind='folder',author='',description=''){const s=read(),id=nextId();s.folders.push({id,parent,name,kind,author,description});write(s);return id},change(id,name,parent=null,kind='folder',author='',description=''){const s=read(),f=s.folders.find(x=>x.id===id);if(!f)throw Error('Carpeta no encontrada');Object.assign(f,{name,parent,kind,author,description});return write(s)},remove(id){const s=read(),f=s.folders.find(x=>x.id===id);if(!f)throw Error('Carpeta no encontrada');s.folders=s.folders.filter(x=>x.id!==id);for(const x of s.folders)if(x.parent===id)x.parent=f.parent;for(const m of Object.values(s.pieces))if(m.folder===id)m.folder=f.parent;return write(s)},setPiece(id,m,oldId){const s=read(),prev=entry(s,oldId||id),{pendingBook,...meta}=m;
 if(pendingBook){const book=resolveNewBook(s,pendingBook);if(book.existing)meta.folder=book.existing;else{const id=nextId();s.folders.push({id,parent:book.parent,name:book.name,kind:'book',author:'',description:''});meta.folder=id;}}
 const next={...prev,...meta};if(!next.order||next.folder!==prev.folder&&!m.order)next.order=Math.max(0,...Object.entries(s.pieces).filter(([k,v])=>k!==id&&k!==oldId&&v.folder===next.folder).map(([,v])=>v.order))+1;for(const [k,v] of Object.entries(s.pieces))if(k!==id&&k!==oldId&&v.folder===next.folder&&v.order>=next.order&&next.order!==prev.order)v.order++;if(oldId&&oldId!==id)delete s.pieces[oldId];s.pieces[id]=next;return write(s)},clearPiece(id){const s=read();delete s.pieces[id];return write(s)}}
}
// Avoid constructing a collator on each comparison during search and sorting.
const labels=new Intl.Collator('es',{numeric:true,sensitivity:'base'}),titles=new Intl.Collator('es',{numeric:true});
const eligible=(s,id,instrument)=>{const a=entry(s,typeof id==='string'?id:id.id).instruments;return a===null||a.includes(instrument)}, path=(s,id)=>{let r=[];while(id){const f=s.folders.find(x=>x.id===id);if(!f)break;r.unshift(f);id=f.parent}return r}, descendants=(s,id)=>new Set(s.folders.filter(f=>path(s,f.id).some(x=>x.id===id)).map(f=>f.id)), visibleFolders=(s,id)=>s.folders.filter(f=>f.parent===id), filterFolder=(s,p,id)=>entry(s,p.id).folder===id,sortPieces=(s,p,mode=sortMode)=>[...p].sort((a,b)=>{if(mode==='default')return (entry(s,a.id).order||1e9)-(entry(s,b.id).order||1e9);const key=x=>mode==='composer'?(x.composer||x.author||''):mode==='title'?x.title:mode==='type'?categoryLabel(entry(s,x.id)):mode==='film'?effectiveCategory(entry(s,x.id))==='soundtrack'?entry(s,x.id).film:'':mode==='game'?effectiveCategory(entry(s,x.id))==='videogames'?entry(s,x.id).game:'':entry(s,x.id)[mode];const av=String(key(a)||''),bv=String(key(b)||'');return Number(!av)-Number(!bv)||labels.compare(av,bv)||titles.compare(a.title,b.title)});
function matchesCollection(s,p,collection,current,search=false,paths=null){
 if(!['folders','books'].includes(collection))return true;
 const f=entry(s,p.id).folder;
 if(!search)return collection==='books'&&!current?false:f===current;
 if(!current&&collection==='folders')return true;
 if(paths&&!paths.has(f))paths.set(f,path(s,f));
 const trail=paths?paths.get(f):path(s,f);
 return current?trail.some(x=>x.id===current):trail.some(x=>x.kind==='book');
}
let db, current=null, actions={}, scope=false, sortMode='default', known, rerender=()=>{}, navigate=()=>{}, instrument=()=>'', isLibrary=()=>true,isArcade=()=>false,preferencesChanged=()=>{};
const state=()=>db.read(), idMeta=id=>entry(state(),id), setFolder=id=>{current=id||null}, allowed=(p,id)=>eligible(state(),p,id), setBookActions=x=>Object.assign(actions,x);
function init(opts){
 known=opts.instruments;db=createStore(opts.storage||root.localStorage,new Set(known.keys()));rerender=opts.render;navigate=opts.navigate||((_,id)=>{current=id||null;rerender()});instrument=opts.instrument;isLibrary=opts.isLibrary;isArcade=opts.isArcade||(()=>false);preferencesChanged=opts.changed||(()=>{});
 const anchor=document.getElementById('libraryFilterPanel'),panel=document.createElement('section');panel.id='libraryFolders';anchor.before(panel);return api
}
const el=(tag,text,cls)=>{let e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e}, button=(text,fn)=>{const b=el('button',text,'button secondary');b.type='button';b.onclick=fn;return b}, option=(v,t)=>{const e=el('option',t);e.value=v??'';return e};
function options(select,s,exclude){select.replaceChildren(option('','Sin carpeta'));for(const f of s.folders.filter(f=>!exclude?.has(f.id)))select.append(option(f.id,path(s,f.id).map(x=>x.name).join(' / ')))}
// A reusable native location picker for both creating and saving scores.
const NEW_BOOK='__new_book__';
function locationFields(host,initial={}){
 const s=state(),group=el('div',null,'score-location-picker'),select=el('select'),label=el('label','Carpeta / libro','score-meta-field');select.setAttribute('aria-label','Carpeta o libro');label.append(select);group.append(label);
 options(select,s);select.append(option(NEW_BOOK,'＋ Nuevo libro…'));
 if(initial.folder&&!s.folders.some(f=>f.id===initial.folder))select.append(option(initial.folder,'Destino eliminado · elige otro'));
 select.value=initial.pendingBook?NEW_BOOK:(initial.folder||'');
 if(!select.value)select.value='';
 const details=el('div',null,'score-new-book-fields'),name=el('input');name.maxLength=140;name.autocomplete='off';name.placeholder='Nombre del libro';name.value=initial.pendingBook?.name||'';
 const nameLabel=el('label','Nombre del nuevo libro','score-meta-field');nameLabel.append(name);
 const parent=el('select'),parentLabel=el('label','Dentro de (opcional)','score-meta-field');parent.setAttribute('aria-label','Carpeta del nuevo libro');options(parent,s);parent.options[0].textContent='Sin carpeta (nivel principal)';
 const location=s.folders.find(f=>f.id===initial.folder),wantedParent=(initial.pendingBook?.parent??(location?.kind==='folder'?location.id:location?.parent))||'';
 if(wantedParent&&!s.folders.some(f=>f.id===wantedParent))parent.append(option(wantedParent,'Carpeta eliminada · elige otra'));
 parent.value=wantedParent;
 parentLabel.append(parent);const hint=el('p','El libro se creará al guardar la partitura.','small muted score-new-book-hint');
 details.append(nameLabel,parentLabel,hint);group.append(details);host.append(group);
 const sync=()=>{details.hidden=select.value!==NEW_BOOK;};select.addEventListener('change',()=>{sync();if(!details.hidden&&root.matchMedia?.('(pointer:fine)').matches)name.focus({preventScroll:true});});sync();
 return {select,read(){
  if(select.value===NEW_BOOK){
   const book=resolveNewBook(state(),{name:name.value,parent:parent.value||null});
   if(book.existing)return {folder:book.existing};
   return {folder:null,pendingBook:{name:book.name,parent:book.parent}};
  }
  const folder=select.value||null;if(folder&&!state().folders.some(f=>f.id===folder))throw Error('La carpeta o el libro ya no existen. Elige otro destino.');
  return {folder};
 }};
}
function editFolder(f,kind='folder'){
 const s=state(),d=el('dialog'),form=el('form');form.method='dialog';const title=el('h2',f?'Editar carpeta':kind==='book'?'Nuevo libro':'Nueva carpeta');const field=(label,control)=>{const l=el('label',label);l.append(control);form.append(l)};form.append(title);const name=el('input');name.required=true;name.maxLength=140;name.value=f?.name||'';field('Nombre',name);const parent=el('select');options(parent,s,f?descendants(s,f.id):null);parent.value=f?.parent||current||'';field('Dentro de',parent);const author=el('input');author.value=f?.author||'';field('Autor (opcional)',author);const desc=el('textarea');desc.value=f?.description||'';desc.maxLength=5000;field('Descripción',desc);const error=el('p',null,'small error');form.append(error);const save=button('Guardar',()=>{});save.type='submit';save.onclick=null;form.append(save,button('Cancelar',()=>d.close()));form.onsubmit=e=>{e.preventDefault();try{if(!name.value.trim())throw Error('Escribe un nombre');if(f)db.change(f.id,name.value,parent.value||null,f.kind,author.value,desc.value);else{current=db.add(name.value,parent.value||null,kind,author.value,desc.value);d.close();navigate(path(state(),current).some(x=>x.kind==='book')?'books':'folders',current);return}d.close();rerender()}catch(err){error.textContent=err.message}};d.append(form);d.className='library-folder-dialog';document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal()
}
function folderCounts(s,pieces){
 const parents=new Map(s.folders.map(f=>[f.id,f.parent])),direct=new Map(),totals=new Map();
 for(const p of pieces){
  const folder=entry(s,p.id).folder;
  if(folder)direct.set(folder,(direct.get(folder)||0)+1);
 }
 for(const [folder,n] of direct){
  for(let id=folder;id;id=parents.get(id))totals.set(id,(totals.get(id)||0)+n);
 }
 return totals;
}
function draw(pieces,search,collection){
 const panel=document.getElementById('libraryFolders');if(!panel)return;
 const s=state();if(current&&!s.folders.some(f=>f.id===current))current=null;
 const folderMode=collection==='folders'||collection==='books',f=folderMode?s.folders.find(x=>x.id===current):null,manage=isLibrary();
 panel.replaceChildren();panel.hidden=!folderMode;
 if(folderMode){
  const crumb=el('nav',null,'folder-breadcrumb');crumb.setAttribute('aria-label','Ubicación de repertorio');
  crumb.append(button(collection==='books'?'Libros':'Carpetas',()=>navigate(collection,null)));
  let trail=path(s,current);
  if(collection==='books'){const first=trail.findIndex(x=>x.kind==='book');if(first>=0)trail=trail.slice(first)}
  for(const node of trail)crumb.append(button(node.name,()=>navigate(collection,node.id)));
  panel.append(crumb);
  if(f?.author)panel.append(el('p',f.author,'small muted'));
  if(f?.description)panel.append(el('p',f.description,'small muted'));
  const all=collection==='books'&&!current?s.folders.filter(x=>x.kind==='book'):visibleFolders(s,current);
  const terms=search?.split(/\s+/);
  const items=all.filter(x=>{
   if(!search)return true;
   const text=norm([x.name,x.author,x.description].join(' '));
   return terms.every(term=>text.includes(term));
  }).sort((a,b)=>Number(a.kind!=='book')-Number(b.kind!=='book')||labels.compare(a.name,b.name));
  const list=el('div',null,'folder-grid'),counts=folderCounts(s,pieces);
  for(const child of items){
   const count=counts.get(child.id)||0;
   const b=button(null,()=>navigate(collection,child.id));b.classList.add('folder-card');b.dataset.containerKind=child.kind;
   const mark=el('span',null,'folder-card-mark');mark.setAttribute('aria-hidden','true');
   const icon=document.createElementNS('http://www.w3.org/2000/svg','svg'),line=document.createElementNS('http://www.w3.org/2000/svg','path');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('width','19');icon.setAttribute('height','19');icon.setAttribute('fill','none');icon.setAttribute('stroke','currentColor');icon.setAttribute('stroke-width','1.7');icon.setAttribute('stroke-linecap','round');icon.setAttribute('stroke-linejoin','round');line.setAttribute('d',child.kind==='book'?'M12 5c-3-2-6-2-9-1v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 1zm0 0v15':'M3 6h7l2 3h9v11H3z');icon.append(line);mark.append(icon);
   const label=el('span',null,'folder-card-text');label.append(el('strong',child.name),el('small',(child.kind==='book'?'Libro':'Carpeta')+' · '+count+' '+(count===1?'partitura':'partituras')));
   b.append(mark,label,el('span','›','folder-card-chevron'));list.append(b)
  }
  if(items.length)panel.append(list);
  else if(!current&&!search)panel.append(el('p',collection==='books'?'Aún no hay libros.':'Aún no hay carpetas.','small muted'));
 }
 // Browsing, filtering and management are different tasks. Keep the
 // filter controls available in all selection flows; editing only in library.
 const sorts=document.getElementById('librarySortControls'),compatibility=document.getElementById('libraryCompatibilityControls')||sorts;sorts.replaceChildren();if(compatibility!==sorts)compatibility.replaceChildren();
 const sortLabel=el('label','Ordenar por '),sortSelect=el('select');sortSelect.setAttribute('aria-label','Ordenar partituras');
 for(const [v,t] of [...(isArcade()?[['recent','Recientes primero']]:[]),['default',current?'Orden de lecciones':'Título (automático)'],['title','Título'],['composer','Compositor'],['style','Estilo'],['film','Película'],['game','Videojuego'],['type','Categoría']])sortSelect.append(option(v,t));
 sortSelect.value=sortMode;sortSelect.onchange=()=>{sortMode=sortSelect.value;preferencesChanged();rerender()};sortLabel.append(sortSelect);sorts.append(sortLabel);
 if(manage){const l=el('label','Solo mi instrumento');const check=el('input');check.type='checkbox';check.checked=scope;check.onchange=()=>{scope=check.checked;preferencesChanged();rerender()};l.prepend(check);compatibility.append(l)}
 const management=document.getElementById('libraryManagement'),tools=document.getElementById('libraryManageControls');management.hidden=!manage;tools.replaceChildren();
 if(manage){
  const create=el('div',null,'folder-actions');create.append(button('+ Carpeta',()=>editFolder(null)),button('+ Libro',()=>editFolder(null,'book')));
  if(actions.importBook)create.append(button('Importar libro',()=>actions.importBook()));tools.append(create);
  if(f){
   const caption=el('p',(f.kind==='book'?'Libro: ':'Carpeta: ')+f.name,'small muted');tools.append(caption);
   const actionsHere=el('div',null,'folder-actions');actionsHere.append(button('Editar',()=>editFolder(f)),button('Eliminar',()=>{if(confirm('Eliminar esta carpeta o libro, conservando todas las partituras y subcarpetas?')){try{db.remove(f.id);current=f.parent;const next=collection==='books'&&!path(state(),current).some(x=>x.kind==='book')?null:current;navigate(collection,next)}catch(e){alert(e.message)}}}));
   if(f.kind==='book'&&actions.exportBook)actionsHere.append(button('Exportar libro',()=>actions.exportBook(f.id)));tools.append(actionsHere)
  }
 }
}
function metadataFields(p,editing,organizationId,draftLocation=null){
 const s=state(),m=idMeta(organizationId||p.id||''),box=document.getElementById('libraryMetaFields');box.replaceChildren();
 function section(title){const sec=el('section',null,'score-meta-section');sec.append(el('h3',title,'score-meta-section-title'));box.append(sec);return sec;}
 function field(host,text,control){const label=el('label',text,'score-meta-field');label.append(control);host.append(label);return {label,control};}
 const classify=section('Clasificación musical'),category=field(classify,'Categoría',el('select')).control;category.id='scoreMetadataCategory';
 category.append(...CATEGORY_OPTIONS.map(([id,text])=>option(id,text)));
 if(clean(m.type)&&!legacyCategory(m.type)||effectiveCategory(m)==='legacy')category.append(option('legacy','Conservar clasificación anterior'));
 category.value=effectiveCategory(m);
 const legacy=field(classify,'Clasificación anterior',el('input'));legacy.control.maxLength=100;legacy.control.value=m.type||'';legacy.control.id='scoreMetadataLegacyType';
 const film=field(classify,'Película',el('input'));film.control.id='scoreMetadataFilm';film.control.maxLength=100;film.control.value=m.film||'';film.control.placeholder='Título de la película';
 const game=field(classify,'Videojuego',el('input'));game.control.id='scoreMetadataGame';game.control.maxLength=100;game.control.value=m.game||'';game.control.placeholder='Título del videojuego';
 const style=field(classify,'Estilo',el('input'));style.control.id='scoreMetadataStyle';style.control.maxLength=100;style.control.value=m.style||'';
 const styleName=style.label.firstChild,datalist=el('datalist');datalist.id='scoreMetadataStyleChoices';style.control.setAttribute('list',datalist.id);style.label.append(datalist);
 const note=el('p',null,'small muted score-meta-explanation');classify.append(note);
 const styleChoices={classical:['Periodo / estilo (opcional)',['Renacimiento','Barroco','Clasicismo','Romanticismo','Impresionismo','Siglo XX','Contemporánea']],popular:['Género / estilo (opcional)',['Pop','Rock','Balada','Canción']],jazz:['Estilo de jazz (opcional)',['Swing','Bebop','Blues','Jazz latino','Bossa nova']],traditional:['Tradición / estilo (opcional)',['Folclore','Tradicional','Navideña']],study:['Tipo de ejercicio (opcional)',['Lectura','Escalas','Arpegios','Técnica','Solfeo']],other:['Estilo (opcional)',[]],legacy:['Estilo anterior (opcional)',[]]};
 function syncCategory(){
  const c=category.value,choice=styleChoices[c];film.label.hidden=c!=='soundtrack';game.label.hidden=c!=='videogames';legacy.label.hidden=c!=='legacy';style.label.hidden=!choice;
  if(choice){styleName.nodeValue=choice[0];style.control.placeholder=choice[1].length?'Ej. '+choice[1][0]:'Escribe el estilo';datalist.replaceChildren(...choice[1].map(v=>option(v,v)));}
  if(c==='soundtrack')note.textContent='La película se mostrará debajo del título sin modificar el subtítulo original.';
  else if(c==='videogames')note.textContent='El videojuego se mostrará debajo del título sin modificar el subtítulo original.';
  else if(c==='legacy')note.textContent='Puedes conservar o editar la clasificación previa. Para editar una película, elige Banda sonora.';
  else note.textContent='La categoría ayuda a ordenar y buscar el repertorio.';
  if(c!=='soundtrack'&&film.control.value.trim())note.textContent+=' Se conserva la película anterior aunque no se muestre.';
  if(c!=='videogames'&&game.control.value.trim())note.textContent+=' Se conserva el videojuego anterior aunque no se muestre.';
  if(!choice&&style.control.value.trim())note.textContent+=' Se conserva el estilo anterior.';
  if(c!=='legacy'&&legacy.control.value.trim()&&!legacyCategory(legacy.control.value))note.textContent+=' También se conserva la clasificación anterior.';
 }
 category.onchange=syncCategory;syncCategory();
 const organize=section('Carpeta, libro y lección'),location=locationFields(organize,draftLocation??{folder:m.folder||(editing||organizationId?'':current)||null}),folder=location.select;
 const order=field(organize,'Número de lección (0: automático)',el('input'));order.control.type='number';order.control.min=0;order.control.max=10000000;order.control.value=m.order||0;
 const syncFolder=()=>{order.label.hidden=!folder.value;};folder.addEventListener('change',syncFolder);syncFolder();
 const description=field(organize,'Descripción / objetivos de la lección',el('textarea')).control;description.maxLength=5000;description.value=m.description||'';description.placeholder='Qué se trabaja, indicaciones o anotaciones';
 const practice=section('Instrumentos'),available=field(practice,'Disponibilidad',el('select')).control;available.append(option('all','Todos los instrumentos compatibles'),option('only','Solo instrumentos elegidos'));available.value=m.instruments?'only':'all';
 const inst=el('fieldset',null,'score-meta-instruments');inst.append(el('legend','Instrumentos elegidos'));
 for(const [id,info] of known){const l=el('label',info[1]||id),c=el('input');c.type='checkbox';c.value=id;c.checked=m.instruments?.includes(id)||false;l.prepend(c);inst.append(l);}
 practice.append(inst);inst.hidden=available.value==='all';available.onchange=()=>inst.hidden=available.value==='all';
 return ()=>{const instruments=available.value==='all'?null:[...inst.querySelectorAll('input:checked')].map(e=>e.value);if(instruments&&!instruments.length)throw Error('Elige al menos un instrumento.');if(!CATEGORY_IDS.has(category.value))throw Error('Elige una categoría válida.');return {category:category.value,...location.read(),order:Number(order.control.value)||0,instruments,style:style.control.value,film:film.control.value,...(game.control.value.trim()||m.game!==undefined?{game:game.control.value}:{}),type:legacy.control.value,description:description.value};};
}
function sheet(p){const m=idMeta(p.id),d=document.getElementById('sheetDescription');d.textContent=m.description;d.hidden=!m.description;const row=document.getElementById('librarySheetActions');row.replaceChildren();if(actions.exportPiece)row.append(button('Exportar lección',()=>actions.exportPiece(p.id)));if(actions.exportOriginal)row.append(button('Exportar original',()=>actions.exportOriginal(p.id)))}
function mergeBackup(raw){const incoming=validate(raw,new Set(known.keys())),s=state(),idmap=new Map(),used=new Set(s.folders.map(f=>f.id));for(const f of incoming.folders){if(used.has(f.id))idmap.set(f.id,f.id);else{idmap.set(f.id,f.id);used.add(f.id)}}for(const f of incoming.folders){if(s.folders.some(x=>x.id===f.id))continue;const parent=f.parent?idmap.get(f.parent):null;let name=f.name,n=2;while(s.folders.some(x=>x.parent===parent&&norm(x.name)===norm(name)))name=f.name.slice(0,125)+' ('+n+++')';s.folders.push({...f,parent,name})}for(const [id,m] of Object.entries(incoming.pieces))if(!own(s.pieces,id))s.pieces[id]={...m,folder:m.folder?idmap.get(m.folder):null};return db.restore(s)}
const api={locationFields,resolveNewBook,effectiveCategory,categoryLabel,filmSubtitle,originSubtitle,mergeBackup,importBookFile:file=>actions.importBookFile?.(file),KEY,empty,validate,createStore,entry,eligible,path,descendants,filterFolder,visibleFolders,sortPieces,sortChoice:()=>sortMode,setViewPrefs:p=>{sortMode=['default','title','composer','style','film','game','type','recent'].includes(p?.sort)?p.sort:'default';scope=p?.scope===true},matchesCollection,norm,init,store:()=>db,state,idMeta,setFolder,current:()=>current,allowed,setBookActions,draw,metadataFields,sheet,scope:()=>scope};
if(typeof module!=='undefined')module.exports=api;else root.PracticaLibraryFolders=api;
})(globalThis);
