"""Fresh profiles and actual resume flow; no external music."""
from playwright.sync_api import sync_playwright
import sys
with sync_playwright() as pw:
 b=pw.webkit.launch()
 sizes=[(int(sys.argv[2]),int(sys.argv[3]))] if len(sys.argv)>3 else [(320,568),(390,844),(414,896),(844,390),(896,414),(768,1024),(1024,768),(1366,768),(1920,1080)]
 for w,h in sizes:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1300,is_mobile=w<1300)
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.goto(sys.argv[1],wait_until='domcontentloaded')
  pg.locator('input[name=name]').fill('QA local');pg.locator('select[name=instrument]').select_option('piano')
  with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('#scoreFilesOpen').wait_for()
  assert pg.locator('#homeSpaceTitle').inner_text()=='Tu espacio'
  assert pg.locator('#homePracticeHeading').inner_text()=='Modo Práctica'
  assert pg.locator('#newLesson').get_by_text('Modo Práctica').is_visible()
  assert not pg.locator('#resumeLesson').is_visible()
  assert pg.locator('#scoreFilesOpen').evaluate("n=>n.parentElement.id")=='homeLibraryActions'
  assert pg.locator('#homePage [data-flow=recital] strong').inner_text()=='Modo Recital'
  assert pg.locator('#homePage [data-flow=recital]').evaluate("n=>!!n.closest('.ruta-lane')")
  assert pg.locator('#homePage [data-flow=player]').evaluate("n=>!!n.closest('.home-menu-group')")
  assert pg.locator('#homePage .ruta-nav-row:visible').count()>=5
  dims=pg.evaluate("""()=>{const q=s=>document.querySelector(s),box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}},r=[...document.querySelectorAll('#homePage button')].filter(e=>e.getBoundingClientRect().width>0).map(box);return {viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,lane:box(q('.ruta-lane')),space:box(q('.ruta-utility')),buttons:r,groups:[...document.querySelectorAll('.home-menu-group')].map(box)}}""")
  assert dims['scroll']<=dims['viewport']+1,dims
  assert all(r['h']>=44 and r['w']>=44 and r['x']>=-1 and r['right']<=dims['viewport']+1 for r in dims['buttons']),dims
  if w<=600:
   assert dims['lane']['bottom']<=dims['space']['y']+1,dims
   assert all(abs(g['x']-dims['groups'][0]['x'])<=1 for g in dims['groups']),dims
  else:
   assert dims['lane']['bottom']<=dims['space']['y']+1 and abs(dims['lane']['x']-dims['space']['x'])<=1,dims
  if w in [390,1366]:
   pg.screenshot(path=f'/tmp/practica151-home-{w}.png',full_page=True)
   pg.locator('#scoreFilesOpen').click();pg.locator('#scoreFilesDialog').wait_for();pg.locator('#scoreFilesLibrary').click();assert pg.locator('#libraryTitleText').inner_text()=='Partituras';pg.locator('#catalogBack').click()
   pg.locator('#newLesson').click();pg.locator('#pieces [data-piece=demo]').click()
   if w==1366:
    pg.locator('[data-pract-mode=rhythm]').click();pg.locator('#bpm').fill('96');pg.locator('#bpm').dispatch_event('change')
   pg.locator('#setupStart').click()
   pg.locator('#scoreIntroStart').click();pg.wait_for_function("document.body.classList.contains('live-session')")
   pg.locator('#exitFocus').click();pg.wait_for_timeout(60);pg.locator('#sessionConfirmApply').click() if pg.locator('#sessionConfirm').is_visible() else None
   pg.locator('#navHome').click()
   assert pg.locator('#homePracticeHeading').inner_text()=='Modo Práctica'
   assert pg.locator('#homeResumeInfo h2').inner_text()=='Seguir practicando'
   assert pg.locator('#homeResumeInfo').evaluate("n=>n.nextElementSibling.id")=='newLesson'
   assert pg.locator('#resumeLessonTitle').inner_text()=='Primeros pasos'
   assert 'Piano' in pg.locator('#resumeLessonMeta').inner_text()
   if w==1366:assert 'Ritmo' in pg.locator('#resumeLessonMeta').inner_text()
   assert pg.locator('#newLesson').get_by_text('Modo Práctica').is_visible()
   pg.screenshot(path=f'/tmp/practica151-resume-{w}.png',full_page=True)
   pg.locator('#resumeLesson').click();pg.locator('#scoreIntroStart').wait_for(state='visible',timeout=20000);assert 'Primeros pasos' in pg.locator('#pieceTitle').inner_text()
   if w==1366:assert pg.locator('#bpm').input_value()=='96' and pg.locator('[data-pract-mode=rhythm]').get_attribute('aria-pressed')=='true'
   pg.locator('#scoreIntroCancel').click()
   if pg.locator('#exitFocus').is_visible():pg.locator('#exitFocus').click();pg.wait_for_timeout(60);pg.locator('#sessionConfirmApply').click() if pg.locator('#sessionConfirm').is_visible() else None
   pg.locator('#navHome').click();pg.locator('#homePage [data-flow=recital]').click();assert pg.locator('#libraryTitleText').inner_text()=='Elegir partitura'
   pg.locator('#catalogBack').click();pg.locator('#homePage [data-flow=player]').click();assert pg.locator('#libraryTitleText').inner_text()=='Elegir partitura'
  if w==1366:
   pg.locator('#catalogBack').click()
   pg.locator('#homePage [data-page=ranking]').click();assert pg.locator('#rankingPage').is_visible();pg.locator('#rankingPage [data-back=home]').click()
   pg.locator('#micSettingsOpen').click();pg.locator('#micSettingsDialog').wait_for();pg.locator('#micSettingsClose').click()
   pg.locator('#usersTrigger').click();pg.get_by_role('button',name='Añadir usuario').click();pg.locator('input[name=name]').fill('QA segundo');pg.locator('select[name=instrument]').select_option('flute')
   with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
   pg.locator('#rutaProfile').wait_for()
   if 'QA segundo' not in pg.locator('#rutaProfile').inner_text():
    pg.locator('#usersTrigger').click()
    row=pg.locator('#usersDialog li').filter(has_text='QA segundo')
    with pg.expect_navigation(wait_until='domcontentloaded'):row.get_by_role('button',name='Usar').click()
   assert 'Flauta' in pg.locator('#rutaProfile').inner_text()
   assert not pg.locator('#homeResumeInfo').is_visible()
   assert pg.locator('#windFreeOpen').is_visible()
   pg.locator('#windFreeOpen').click();pg.locator('.wf-dialog').wait_for();pg.locator('.wf-dialog').get_by_role('button',name='Cerrar').click()
   pg.locator('#usersTrigger').click();row=pg.locator('#usersDialog li').filter(has_text='QA local')
   with pg.expect_navigation(wait_until='domcontentloaded'):row.get_by_role('button',name='Usar').click()
   pg.locator('#homeResumeInfo').wait_for();assert pg.locator('#resumeLessonTitle').inner_text()=='Primeros pasos'
   assert not pg.locator('#windFreeOpen').is_visible()
   print('PASS profile-specific continuation, ranking, settings and wind tool',flush=True)
  assert not errors,errors
  print(f'PASS {w}x{h}: study, grouped tools, touch targets, responsive layout and no overflow',flush=True)
  pg.close()
 b.close()
