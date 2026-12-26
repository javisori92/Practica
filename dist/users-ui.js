/* Local user manager UI. All storage and backup validation stay in the application. */
(function(root){
'use strict';
function mount(app){
 if(document.getElementById('usersDialog'))throw Error('Usuarios ya está disponible.');
 const D=document, e=(tag,cls='',str='')=>{const el=D.createElement(tag);el.className=cls;el.textContent=str;return el};
 const instruments=new Map(app.instruments.map(i=>[i.id,i.name]));
 const get=()=>{const r=app.read()||{};return {activeId:r.activeId||'',profiles:Array.isArray(r.profiles)?r.profiles:[]}};
 const gate=()=>{const r=get();return !r.profiles.some(p=>p.id===r.activeId)};
 const d=e('dialog','users-dialog'),h=e('header','users-head'),heading=e('div'), title=e('h2','', 'Usuarios'), body=e('div','users-body'), msg=e('p','users-status');
 d.id='usersDialog';title.id='usersTitle';title.tabIndex=-1;d.setAttribute('aria-labelledby',title.id);msg.setAttribute('role','status');
 const btn=(s,run,cls='users-button')=>{const b=e('button',cls,s);b.type='button';b.onclick=run;return b};
 const userButton=btn('Usuarios',()=>open(),'users-trigger');userButton.id='usersTrigger';userButton.setAttribute('aria-haspopup','dialog');
 const top=D.querySelector('#homeBrand')?.parentElement;
 if(top){top.classList.add('users-top');top.insertBefore(userButton,top.querySelector('#help')||null)}else D.body.prepend(userButton);
 const close=btn('Cerrar',()=>{if(!busy&&!gate())d.close();},'users-close');
 heading.append(e('div','users-kicker','ESTE DISPOSITIVO'),title);h.append(heading,close);d.append(h,body,msg);D.body.append(d);
 let busy=false, state='list', target='', lastFocus=null, focusNext=null, backupUrl='';
 const error=(s='')=>{if(backupUrl){URL.revokeObjectURL(backupUrl);backupUrl='';}msg.textContent=s;msg.hidden=!s;};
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
 function jump(next,p){state=next;target=p?.id||'';error();render();if(focusNext)focusNext.focus({preventScroll:true});}
 function makeFilePicker(){
  const input=e('input');input.type='file';input.accept='.json,application/json';input.hidden=true;
  const choose=btn('Restaurar una copia',()=>input.click(),'users-button users-secondary');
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
   msg.textContent='Copia lista. Incluye ajustes y estadísticas, no partituras. ';msg.append(a);msg.hidden=false;a.focus();
  };
 }
 function fillForm(profile,required){
  const form=e('form','users-form'),name=e('input'),select=e('select');name.name='name';name.type='text';name.autocomplete='off';name.maxLength=40;
  name.required=true;name.value=profile?.name||'';name.placeholder='Tu nombre';
  select.required=true;select.name='instrument';select.setAttribute('aria-label','Instrumento habitual');
  const empty=e('option','','Elige tu instrumento');empty.value='';empty.disabled=true;select.append(empty);
  for(const [id,n] of instruments){const opt=e('option','',n);opt.value=id;select.append(opt)}
  select.value=instruments.has(profile?.instrument)?profile.instrument:'';
  const label=(title,control)=>{const a=e('label','users-label',title);a.append(control);return a};
  const action=e('button','users-button users-primary',profile?'Guardar cambios':'Crear usuario');action.type='submit';
  form.append(label('Nombre',name),label('Instrumento habitual',select),action);
  form.onsubmit=evt=>{evt.preventDefault();const n=name.value.trim(), instrument=select.value;
   if(!n){error('Escribe un nombre.');name.focus();return;}
   if(!instruments.has(instrument)){error('Elige un instrumento.');select.focus();return;}
   run(()=>profile?app.onEdit(profile.id,{name:n,instrument}):app.onCreate({name:n,instrument}),()=>{if(required&&!gate())closeOnSuccess();else jump('list');});
  };
  return {form,name};
 }
 function render(){
  const r=get(), mandatory=gate(), p=r.profiles.find(o=>o.id===target);
  close.hidden=mandatory;
  d.dataset.mandatory=String(mandatory);
  d.classList.toggle('confirmation-dialog',state==='delete'&&!!p);if(state==='delete'&&p)d.setAttribute('role','alertdialog');else d.removeAttribute('role');
  body.replaceChildren();focusNext=close;
  if(state==='delete'&&p){
   title.textContent='Eliminar usuario';
   const last=r.profiles.length===1;
   body.append(e('p','users-message','Vas a eliminar a '+p.name+'. Se borrarán sus puntuaciones, historial y ajustes de este dispositivo. Esta acción no se puede deshacer.'),e('p','users-hint',last?'Al eliminar el último usuario tendrás que crear otro o restaurar una copia. Las partituras compartidas se conservan.':'Las partituras compartidas y los demás usuarios se conservan.'));
   const box=e('div','users-actions'), back=btn('Cancelar',()=>jump('list'),'users-button users-secondary');
   box.append(back,btn('Exportar copia',()=>run(exportProfile(p.id)),'users-button users-secondary'),
    btn('Eliminar definitivamente',()=>run(()=>app.onDelete(p.id),()=>jump(gate()?'setup':'list')),'users-button users-danger'));
   body.append(box);focusNext=back;return;
  }
  if(state==='edit'&&p){
   title.textContent='Editar usuario';
   const form=fillForm(p,false);body.append(e('p','users-hint','Puedes cambiar el instrumento sin perder tus marcas.'),form.form,btn('Volver a Usuarios',()=>jump('list'),'users-button users-secondary'));focusNext=title;return;
  }
  if(state==='setup'&&mandatory&&!r.profiles.length||state==='add'){
   title.textContent=mandatory?'Crea tu usuario':'Añadir usuario';
   const form=fillForm(null,mandatory);
   body.append(e('p','users-hint','Tus marcas y ajustes se quedan en este dispositivo.'),form.form);
   if(mandatory){body.append(...makeFilePicker());if(app.onDeviceBackup)body.append(btn('Restaurar copia del dispositivo',()=>app.onDeviceBackup(),'users-button users-secondary'));}else body.append(btn('Volver a Usuarios',()=>jump('list'),'users-button users-secondary'));
   focusNext=form.name;return;
  }
  title.textContent='Usuarios';
  if(mandatory)body.append(e('p','users-hint','Selecciona un usuario para continuar.'));
  const list=e('ul','users-list');
  for(const user of r.profiles){
   const li=e('li','users-row'), info=e('div','users-info'), name=e('strong','',user.name), active=user.id===r.activeId;
   info.append(name,e('small','',instruments.get(user.instrument)||'Instrumento no disponible'));
   if(active)info.append(e('span','users-active','En uso'));
   const controls=e('div','users-row-actions');
   if(!active)controls.append(btn('Usar',()=>run(()=>app.onActivate(user.id),()=>{if(!gate())closeOnSuccess();else jump('list');}),'users-button users-primary'));
   if(active)controls.append(btn('Editar',()=>jump('edit',user)));
   const menu=e('details','users-more'), toggle=e('summary','users-more-toggle','⋯');
   toggle.setAttribute('aria-label','Más acciones de '+user.name);
   menu.append(toggle);
   const options=e('div','users-more-options');
   if(!active)options.append(btn('Editar',()=>jump('edit',user)));
   const backup=btn('Exportar copia',()=>{menu.open=false;run(exportProfile(user.id));});
   backup.setAttribute('aria-label','Exportar copia de '+user.name);
   const remove=btn('Eliminar',()=>jump('delete',user),'users-button users-remove');
   remove.setAttribute('aria-label','Eliminar a '+user.name);
   options.append(backup,remove);menu.append(options);controls.append(menu);
   menu.addEventListener('toggle',()=>{if(menu.open)for(const other of list.querySelectorAll('.users-more[open]'))if(other!==menu)other.open=false});
   li.append(info,controls);list.append(li);
  }
  const actions=e('div','users-actions');
  const add=btn('Añadir usuario',()=>jump('add'),'users-button users-primary');
  actions.append(add,...makeFilePicker());body.append(list,actions);
  if(mandatory)focusNext=list.querySelector('button')||add;
 }
 function refreshTrigger(){
  const active=actives();userButton.textContent=active?'Usuarios · '+active.name:'Usuarios';
  userButton.title=active?'Usuario en uso: '+active.name:'Configurar un usuario';
 }
 function open(){
  refreshTrigger();if(d.open)return;
  lastFocus=D.activeElement;state=gate()&&!get().profiles.length?'setup':'list';target='';error();render();
  d.showModal();if(focusNext)focusNext.focus({preventScroll:true});
 }
 function refresh(){refreshTrigger();if(gate()&&!d.open)open();else if(d.open&&!busy){state=gate()&&!get().profiles.length?'setup':state;render();}}
 d.addEventListener('cancel',evt=>{evt.preventDefault();if(!busy&&!gate())d.close();});
 d.addEventListener('close',()=>{error();if(gate())open();else (lastFocus&&lastFocus!==D.body?lastFocus:userButton)?.focus({preventScroll:true});});
 refresh();
 return Object.freeze({refresh,open});
}
root.PracticaUsersUI=Object.freeze({mount});
})(window);
