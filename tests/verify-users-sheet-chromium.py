"""Usuarios: scoped sheet, real profile actions, no physical input. Synthetic users only."""
from pathlib import Path
import json,sys
from playwright.sync_api import sync_playwright
URL,EXE=sys.argv[1:3]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=EXE,args=['--no-sandbox'])
 for i,(w,h) in enumerate([(320,568),(390,844),(568,320),(844,390),(1024,768),(1366,768)]):
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1300,is_mobile=w<1300,accept_downloads=True,color_scheme='dark' if i%2 else 'light')
  pg.set_default_timeout(12000);errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
  pg.goto(URL,wait_until='domcontentloaded');dlg=pg.locator('#usersDialog');dlg.wait_for()
  assert dlg.get_attribute('data-mandatory')=='true' and not dlg.locator('.users-close').is_visible()
  assert pg.evaluate("document.activeElement.id")== 'usersTitle'
  def create(name,inst):
   dlg.locator('input[name=name]').fill(name);dlg.locator('select[name=instrument]').select_option(inst)
   with pg.expect_navigation(wait_until='domcontentloaded'):dlg.get_by_role('button',name='Crear usuario').click()
  def state():return pg.evaluate("JSON.parse(localStorage.getItem('pulso.users.v1'))")
  def open_users():pg.locator('#usersTrigger').click();dlg.wait_for()
  def geometry():
   return dlg.evaluate("""d=>{const box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,b:r.bottom}};const s=d.querySelector('.users-scroll'),f=d.querySelector('footer');return {dialog:box(d),header:box(d.querySelector('header')),scroll:box(s),footer:box(f),max:s.scrollHeight-s.clientHeight,pageY:scrollY,pageW:document.documentElement.scrollWidth,targets:[...d.querySelectorAll('button,input,select')].filter(e=>e.getClientRects().length&&!e.closest('[hidden]')).map(e=>({label:e.getAttribute('aria-label')||e.name||e.textContent.trim(),...box(e)}))}}""")
  create('QA perfil principal','piano')
  active_id=state()['activeId']
  open_users();assert dlg.locator('.users-current-card').get_by_text('QA perfil principal',exact=True).is_visible()
  assert not dlg.locator('.users-more').count()
  dlg.get_by_role('button',name='Añadir usuario').click();assert pg.evaluate('document.activeElement.id')=='usersTitle'
  create('QA perfil secundario','flute')
  sid=state()['activeId'];assert sid!=active_id
  open_users();assert dlg.locator('.users-current-card').get_by_text('QA perfil secundario',exact=True).is_visible()
  with pg.expect_navigation(wait_until='domcontentloaded'):dlg.get_by_role('button',name='Usar a QA perfil principal').click()
  assert state()['activeId']==active_id
  # Inactive profile editing does not reload, and never opens keyboard automatically.
  open_users();dlg.get_by_role('button',name='Editar y gestionar a QA perfil secundario').click()
  assert pg.evaluate('document.activeElement.id')=='usersTitle'
  dlg.locator('input[name=name]').fill('QA perfil revisado');dlg.locator('select[name=instrument]').select_option('clarinet')
  dlg.get_by_role('button',name='Guardar cambios').click()
  dlg.get_by_role('button',name='Editar y gestionar a QA perfil revisado').wait_for()
  assert state()['activeId']==active_id and any(p['id']==sid and p['name']=='QA perfil revisado' and p['instrument']=='clarinet' for p in state()['profiles'])
  dlg.get_by_role('button',name='Editar y gestionar a QA perfil revisado').click()
  # Export is explicit, a real downloadable JSON backup scoped to the chosen profile.
  dlg.get_by_role('button',name='Exportar copia de QA perfil revisado').click()
  link=dlg.get_by_role('link',name='Descargar copia JSON');link.wait_for()
  with pg.expect_download() as downloaded:link.click()
  backup=json.loads(Path(downloaded.value.path()).read_text())
  assert backup['profile']['name']=='QA perfil revisado' and backup['profile']['id']==sid
  assert backup['profile']['instrument']=='clarinet' and 'data' in backup
  # Cancel confirmation then really delete only the synthetic secondary profile.
  dlg.get_by_role('button',name='Eliminar a QA perfil revisado').click()
  assert dlg.get_attribute('role')=='alertdialog'
  confirmation=geometry()['dialog'];assert confirmation['h']<=h-30 and confirmation['w']<=min(390,w-32)+1 and abs(confirmation['y']+confirmation['h']/2-h/2)<2,confirmation
  dlg.get_by_role('button',name='Cancelar').click()
  assert dlg.locator('input[name=name]').input_value()=='QA perfil revisado' and any(p['id']==sid for p in state()['profiles'])
  dlg.get_by_role('button',name='Eliminar a QA perfil revisado').click()
  dlg.get_by_role('button',name='Eliminar definitivamente').click()
  dlg.get_by_role('button',name='Añadir usuario').wait_for()
  assert state()['activeId']==active_id and not any(p['id']==sid for p in state()['profiles'])
  # Import the exported user, with only synthetic profile details; prior profile remains.
  if w==390:
   copy=Path('/tmp/qa-users-sheet-backup.json');copy.write_text(json.dumps(backup))
   with pg.expect_navigation(wait_until='domcontentloaded'):dlg.locator('input[type=file]').set_input_files(str(copy))
   assert len(state()['profiles'])==2 and any(p['name']=='QA perfil revisado' for p in state()['profiles'])
   open_users();dlg.locator('.users-close').click()
  else:dlg.locator('.users-close').click()
  # Many profiles stress scrolling; header and footer must stay visible and document locked.
  pg.evaluate("""()=>{const k='pulso.users.v1',s=JSON.parse(localStorage.getItem(k)),p=s.profiles[0];for(let i=0;i<12;i++)s.profiles.push({...p,id:'qa-usuario-'+i,name:'Alumno de prueba '+i+' con nombre largo',data:{scores:[],attempts:[],expression:[],prefs:{}}});localStorage.setItem(k,JSON.stringify(s))}""")
  pg.reload(wait_until='domcontentloaded');open_users()
  before=geometry();dlg.locator('.users-scroll').evaluate('e=>e.scrollTop=e.scrollHeight');after=geometry()
  assert before['dialog']['x']>=-1 and before['dialog']['b']<=h+1 and before['pageW']<=w+2,before
  assert before['scroll']['h']>=60 and before['max']>0,before
  assert before['header']==after['header'] and before['footer']==after['footer'] and before['pageY']==after['pageY'],(before,after)
  assert all(t['w']>=47.5 and t['h']>=47.5 for t in before['targets']),before
  assert dlg.get_by_role('button',name='Añadir usuario').is_visible()
  assert not errors,errors
  print('PASS',w,h,'real create/activate/edit/export/delete, scroll internal + fixed controls, no autofocus; setup',flush=True)
  pg.close()
 b.close()
