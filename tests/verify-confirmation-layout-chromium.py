from playwright.sync_api import sync_playwright
import sys
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[2],args=['--no-sandbox'])
 for w,h in [(320,568),(390,844),(844,390),(1024,768),(1366,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},has_touch=w<1200,is_mobile=w<1200,color_scheme='dark' if w==390 else 'light')
  pg.goto(sys.argv[1],wait_until='domcontentloaded')
  pg.locator('input[name=name]').fill('QA aviso');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  def check(id):
   loc=pg.locator(id);loc.wait_for();r=loc.bounding_box()
   assert r['height']<=h-30 and r['width']<=min(390,w-32)+1,(w,h,id,r)
   assert abs(r['x']+r['width']/2-w/2)<2 and abs(r['y']+r['height']/2-h/2)<2,(w,h,id,r)
   print(w,h,id,r,flush=True)
  for id in ['#deleteScoreDialog','#duplicateScoreDialog','#tempoConflictDialog','#sessionConfirm']:
   pg.locator(id).evaluate("d=>d.showModal()");check(id);pg.locator(id).evaluate("d=>d.close('cancel')")
  pg.locator('#usersTrigger').click()
  pg.locator('#usersDialog').get_by_role('button',name='Editar y gestionar a QA aviso').click()
  pg.locator('#usersDialog').get_by_role('button',name='Eliminar a QA aviso').click()
  check('#usersDialog');pg.locator('#usersDialog').get_by_role('button',name='Cancelar').click()
  assert pg.locator('#usersDialog input[name=name]').input_value()=='QA aviso'
  pg.close()
 b.close()
