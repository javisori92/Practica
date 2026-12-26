/* Local user manager UI. All storage and backup validation stay in the application. */
(function(root){
'use strict';
function mount(app){
 if(document.getElementById('usersDialog'))throw Error('Usuarios ya está disponible.');
 const D=document, e=(tag,cls='',str='')=>{const el=D.createElement(tag);el.className=cls;el.textContent=str;return el};
 const instruments=new Map(app.instruments.map(i=>[i.id,i.name]));
 const get=()=>{const r=app.read()||{};return {activeId:r.activeId||'',profiles:Array.isArray(r.profiles)?r.profiles:[]}};
 const gate=()=>{const r=get();return !r.profiles.some(p=>p.id===r.activeId)};
 const d=e('dialog','users-dialog'),h=e('header','users-head'),heading=e('div'), title=e('h2','', 'Usuarios'), scroll=e('div','users-scroll'),body=e('div','users-body'),footer=e('footer','users-footer'),msg=e('p','users-status');
 d.id='usersDialog';title.id='usersTitle';title.tabIndex=-1;d.setAttribute('aria-labelledby',title.id);msg.setAttribute('role','status');
 const btn=(s,run,cls='users-button')=>{const b=e('button',cls,s);b.type='button';b.onclick=run;return b};
 const userButton=btn('Usuarios',()=>open(),'users-trigger');userButton.id='usersTrigger';userButton.setAttribute('aria-haspopup','dialog');
 const top=D.querySelector('#homeBrand')?.parentElement;
 if(top){top.classList.add('users-top');top.insertBefore(userButton,top.querySelector('#help')||null)}else D.body.prepend(userButton);
 const close=btn('Cerrar',()=>{if(!busy&&!gate())d.close();},'users-close');
 heading.append(e('div','users-kicker','ESTE DISPOSITIVO'),title);h.append(heading,close);scroll.append(body,msg);d.append(h,scroll,footer);D.body.append(d);
 let busy=false, state='list', target='', lastFocus=null, focusNext=null, backupUrl='';
 // A definite block size prevents WebKit from resolving the flex/grid body
 // to zero when its modal's intrinsic height and scrolling child depend on
 // each other. Measure un-clipped content, never the scrolling viewport.
 let sizeFrame=0;
 function resizeSheet(){
  if(!d.open)return;
  const extent=el=>{const style=getComputedStyle(el);return el.getBoundingClientRect().height+parseFloat(style.marginTop||0)+parseFloat(style.marginBottom||0);};
  const style=getComputedStyle(d),borders=(parseFloat(style.borderTopWidth)||0)+(parseFloat(style.borderBottomWidth)||0);
  const height=Math.ceil(extent(h)+Math.max(body.scrollHeight,extent(body))+(msg.hidden?0:extent(msg))+extent(footer)+borders);
  if(height>0&&Number.isFinite(height)&&d.style.getPropertyValue('--users-dialog-height')!==height+'px')d.style.setProperty('--users-dialog-height',height+'px');
 }
 function scheduleSize(){if(!d.open||sizeFrame)return;sizeFrame=requestAnimationFrame(()=>{sizeFrame=0;resizeSheet();});}
 // Observe actual content and controls: changing profile, export status,
 // orientation or dynamic text reflows the sheet without scrolling the page.
 const observer=new MutationObserver(scheduleSize);
 for(const el of [h,body,msg,footer])observer.observe(el,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['hidden','open']});
 D.fonts?.ready?.then(scheduleSize).catch(()=>{});
 root.addEventListener('resize',scheduleSize,{passive:true});root.visualViewport?.addEventListener('resize',scheduleSize,{passive:true});

 const error=(s='')=>{if(backupUrl){URL.revokeObjectURL(backupUrl);backupUrl='';}msg.textContent=s;msg.hidden=!s;scheduleSize();};
 const actives=()=>{const r=get();return r.profiles.find(p=>p.id===r.activeId)};
 function closeOnSuccess(){if(!gate()&&d.open)d.close();}
 async function run(task,after){
  if(busy)return;
  busy=true;error();
  const selectors='button,input,select';
  const disabled=[...d.querySelectorAll(selectors)].map(el=>[el,el.disabled]);disabled.forEach(([el])=>el.disabled=true);
  try{await task();busy=false;disabled.forEach(([el,v])=>el.disabled=v);refreshTrigger();after?.();}
  catch(err){busy=false;disabled.forEach(([el,v])=>el.disabled=v);error(err?.message||'No se pudo completar la acción.');}
 }
 function jump(next,p){state=next;target=p?.id||'';error();render();resizeSheet();scroll.scrollTop=0;if(focusNext)focusNext.focus({preventScroll:true});}
 function makeFilePicker(){
  const input=e('input');input.type='file';input.accept='.json,application/json';input.hidden=true;
  const choose=btn('Restaurar copia de usuario',()=>input.click(),'users-button users-secondary');
  input.onchange=()=>{const file=input.files?.[0];input.value='';if(!file)return;
    const wasSetup=gate();run(()=>app.onImport(file),()=>{if(wasSetup&&!gate())closeOnSuccess();else jump('list')});
  };
  return [choose,input];
 }
 function exportProfile(id){
  return async()=>{
   const out=await app.onExport(id);
   const asset=out instanceof Blob?{blob:out}:out;
   if(!asset||!(asset.blob instanceof Blob))return;
   const a=e('a','users-backup-download','Descargar copia JSON');backupUrl=URL.createObjectURL(asset.blob);a.href=backupUrl;a.download=asset.filename||'practica-usuario.json';
   msg.textContent='Copia lista. Incluye ajustes y estadísticas, no partituras. ';msg.append(a);msg.hidden=false;scheduleSize();a.focus({preventScroll:true});msg.scrollIntoView({block:'nearest'});
  };
 }
 function fillForm(profile,required){
  const form=e('form','users-form'),name=e('input'),select=e('select');form.id='usersProfileForm';name.name='name';name.type='text';name.autocomplete='off';name.maxLength=40;
  name.required=true;name.value=profile?.name||'';name.placeholder='Tu nombre';
  select.required=true;select.name='instrument';select.setAttribute('aria-label','Instrumento habitual');
  const empty=e('option','','Elige tu instrumento');empty.value='';empty.disabled=true;select.append(empty);
  for(const [id,n] of instruments){const opt=e('option','',n);opt.value=id;select.append(opt)}
  select.value=instruments.has(profile?.instrument)?profile.instrument:'';
  const label=(title,control)=>{const a=e('label','users-label',title);a.append(control);return a};
  const action=e('button','users-button users-primary',profile?'Guardar cambios':'Crear usuario');action.type='submit';
  action.setAttribute('form',form.id);form.append(label('Nombre',name),label('Instrumento habitual',select));
  form.onsubmit=evt=>{evt.preventDefault();const n=name.value.trim(), instrument=select.value;
   if(!n){error('Escribe un nombre.');name.focus();return;}
   if(!instruments.has(instrument)){error('Elige un instrumento.');select.focus();return;}
   run(()=>profile?app.onEdit(profile.id,{name:n,instrument}):app.onCreate({name:n,instrument}),()=>{if(required&&!gate())closeOnSuccess();else jump('list');});
  };
  return {form,name,action};
 }
 function render(){
  const r=get(), mandatory=gate(), p=r.profiles.find(o=>o.id===target);
  close.hidden=mandatory;
  d.dataset.mandatory=String(mandatory);
  d.classList.toggle('confirmation-dialog',state==='delete'&&!!p);if(state==='delete'&&p)d.setAttribute('role','alertdialog');else d.removeAttribute('role');
  d.dataset.screen=state;body.replaceChildren();footer.replaceChildren();focusNext=title;
  function section(label,cls=''){
   const sec=e('section','users-section '+cls),head=e('h3','users-section-title',label);sec.append(head);return sec;
  }
  function identity(user){
   const info=e('div','users-info');
   info.append(e('strong','',user.name),e('small','',instruments.get(user.instrument)||'Instrumento no disponible'));
   return info;
  }
  function manage(user,active=false){
   const edit=btn(active?'Editar y gestionar perfil':'Editar perfil',()=>jump('edit',user),'users-button users-secondary');
   edit.setAttribute('aria-label','Editar y gestionar a '+user.name);return edit;
  }
  if(state==='delete'&&p){
   title.textContent='Eliminar usuario';
   const last=r.profiles.length===1;
   body.append(e('p','users-message','Vas a eliminar a '+p.name+'. Se borrarán sus puntuaciones, historial y ajustes de este dispositivo. Esta acción no se puede deshacer.'),e('p','users-hint',last?'Al eliminar el último usuario tendrás que crear otro o restaurar una copia. Las partituras compartidas se conservan.':'Las partituras compartidas y los demás usuarios se conservan.'));
   body.append(btn('Exportar copia',()=>run(exportProfile(p.id)),'users-button users-secondary'));
   const back=btn('Cancelar',()=>jump('edit',p),'users-button users-secondary');
   footer.append(back,btn('Eliminar definitivamente',()=>run(()=>app.onDelete(p.id),()=>jump(gate()?'setup':'list')),'users-button users-danger'));
   focusNext=back;return;
  }
  if(state==='edit'&&p){
   title.textContent='Editar usuario';
   const form=fillForm(p,false),profile=section('Datos del perfil');
   profile.append(e('p','users-hint','Puedes cambiar el instrumento sin perder tus marcas.'),form.form);
   const backups=section('Copias y datos');
   backups.append(e('p','users-hint','Exporta los ajustes y estadísticas de este usuario. No incluye las partituras.'));
   const exportButton=btn('Exportar copia',()=>run(exportProfile(p.id)),'users-button users-secondary');exportButton.setAttribute('aria-label','Exportar copia de '+p.name);backups.append(exportButton);
   const danger=section('Eliminar usuario','users-danger-zone');
   danger.append(e('p','users-hint','Borra este perfil y sus resultados. Las demás cuentas y partituras se conservan.'));
   const remove=btn('Eliminar usuario…',()=>jump('delete',p),'users-button users-remove');remove.setAttribute('aria-label','Eliminar a '+p.name);danger.append(remove);
   body.append(profile,backups,danger);
   footer.append(btn('Volver a Usuarios',()=>jump('list'),'users-button users-secondary'),form.action);return;
  }
  if(state==='setup'&&mandatory&&!r.profiles.length||state==='add'){
   title.textContent=mandatory?'Crea tu usuario':'Añadir usuario';
   const form=fillForm(null,mandatory);
   body.append(e('p','users-hint','Tus marcas y ajustes se quedan en este dispositivo.'),form.form);
   if(mandatory){const copies=section('¿Ya tienes una copia?');copies.append(...makeFilePicker());if(app.onDeviceBackup)copies.append(btn('Restaurar copia del dispositivo',()=>app.onDeviceBackup(),'users-button users-secondary'));body.append(copies);}else footer.append(btn('Volver a Usuarios',()=>jump('list'),'users-button users-secondary'));
   footer.append(form.action);return;
  }
  title.textContent='Usuarios';
  if(mandatory)body.append(e('p','users-hint','Selecciona un usuario para continuar.'));
  const active=actives();
  if(active){
   const current=section('Usuario en uso','users-current-section'),card=e('div','users-current-card');
   const info=identity(active);info.append(e('span','users-active','En uso'));
   card.append(info,manage(active,true));current.append(card);body.append(current);
  }
  const others=r.profiles.filter(user=>user.id!==r.activeId),list=e('ul','users-list');
  const switchSection=section(active?'Cambiar de usuario':'Seleccionar usuario');
  if(others.length){
   for(const user of others){
    const li=e('li','users-row'),controls=e('div','users-row-actions');
    const activate=btn('Usar',()=>run(()=>app.onActivate(user.id),()=>{if(!gate())closeOnSuccess();else jump('list');}),'users-button users-primary');activate.setAttribute('aria-label','Usar a '+user.name);
    controls.append(activate,manage(user));li.append(identity(user),controls);list.append(li);
   }
   switchSection.append(list,e('p','users-hint users-manage-hint','Desde Editar perfil también puedes exportar o eliminar ese usuario.'));
  }else if(active)switchSection.append(e('p','users-hint','No hay otros usuarios. Puedes añadir otro sin perder tu progreso.'));
  body.append(switchSection);
  const copies=section('Copias de seguridad');
  copies.append(e('p','users-hint','Restaura una copia de usuario. Para copias completas del dispositivo, usa Ajustes.'),...makeFilePicker());body.append(copies);
  const add=btn('Añadir usuario',()=>jump('add'),'users-button users-primary');footer.append(add);
  if(mandatory)focusNext=list.querySelector('button')||add;
 }
 function refreshTrigger(){
  const active=actives();userButton.textContent=active?'Usuarios · '+active.name:'Usuarios';
  userButton.title=active?'Usuario en uso: '+active.name:'Configurar un usuario';
 }
 function open(){
  refreshTrigger();if(d.open)return;
  lastFocus=D.activeElement;state=gate()&&!get().profiles.length?'setup':'list';target='';error();render();
  d.showModal();resizeSheet();scroll.scrollTop=0;if(focusNext)focusNext.focus({preventScroll:true});
 }
 function refresh(){refreshTrigger();if(gate()&&!d.open)open();else if(d.open&&!busy){state=gate()&&!get().profiles.length?'setup':state;render();resizeSheet();}}
 d.addEventListener('cancel',evt=>{evt.preventDefault();if(!busy&&!gate())d.close();});
 d.addEventListener('close',()=>{if(sizeFrame){cancelAnimationFrame(sizeFrame);sizeFrame=0;}error();if(gate())open();else (lastFocus&&lastFocus!==D.body?lastFocus:userButton)?.focus({preventScroll:true});});
 refresh();
 return Object.freeze({refresh,open});
}
root.PracticaUsersUI=Object.freeze({mount});
})(window);
