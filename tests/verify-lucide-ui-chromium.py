from playwright.sync_api import sync_playwright
import sys
exe=sys.argv[2] if len(sys.argv)>2 else None
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox'])
 for w,h in [(320,568),(390,844),(568,320),(844,390),(1024,768),(1366,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1200,is_mobile=w<1200,color_scheme='dark')
  errs=[];requests=[];pg.on('pageerror',lambda e:errs.append(str(e)));pg.on('request',lambda r:requests.append(r.url))
  pg.goto(sys.argv[1],wait_until='domcontentloaded')
  pg.locator('input[name=name]').fill('QA iconos');pg.locator('select[name=instrument]').select_option('piano')
  with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
  pg.wait_for_timeout(200)
  geom=pg.evaluate("""()=>[...document.querySelectorAll('#homePage .ruta-nav-row:not([hidden])>svg[data-lucide]')].filter(e=>e.getClientRects().length).map(e=>{const b=e.parentElement.getBoundingClientRect(),r=e.getBoundingClientRect();return [e.dataset.lucide,Math.round((r.top+r.height/2)-(b.top+b.height/2)),r.width,r.height]})""")
  assert len(geom)>=8 and all(abs(x[1])<=1 and x[2]>15 and x[3]>15 for x in geom),geom
  pg.locator('#homePage [data-page="library"]').click()
  assert pg.locator('#catalogBack').get_attribute('aria-label')=='Menú principal'
  back=pg.locator('#catalogBack').evaluate("""e=>({box:e.getBoundingClientRect().toJSON(),display:getComputedStyle(e).display,align:getComputedStyle(e).alignItems,justify:getComputedStyle(e).justifyContent,transform:getComputedStyle(e,'::before').transform,mask:getComputedStyle(e,'::before').maskImage,beforeW:getComputedStyle(e,'::before').width,beforeH:getComputedStyle(e,'::before').height,txt:e.textContent})""")
  assert back['box']['height']>=44 and back['display'].endswith('flex') and back['align']=='center' and back['transform']=='none' and 'svg' in back['mask'] and back['txt']=='Menú principal',back
  assert pg.locator('#libraryListOptions svg').get_attribute('data-lucide')=='sliders-horizontal'
  assert pg.locator('#libraryListOptions').is_visible()
  pg.locator('#libraryListOptions').click();pg.locator('#libraryListOptionsDone').click()
  pg.locator('[data-library-view="list"]').click()
  assert pg.locator('#libraryListWrap').is_visible()
  pg.locator('[data-library-view="cards"]').click()
  pg.locator('#pieces [data-piece=demo]').click();pg.locator('#sheetViewer').wait_for()
  assert pg.locator('#sheetPractice svg').count()==1
  pg.locator('#sheetViewer form[method=dialog] button').click()
  pg.locator('#catalogBack').click()
  pg.locator('#micSettingsOpen').click();pg.locator('#micSettingsDialog').wait_for()
  sett=pg.evaluate("""()=>[...document.querySelectorAll('#micSettingsDialog .settings-tab:not([hidden])>svg[data-lucide]')].filter(e=>e.getClientRects().length).map(e=>{const b=e.parentElement.getBoundingClientRect(),r=e.getBoundingClientRect();return [e.dataset.lucide,Math.round((r.top+r.height/2)-(b.top+b.height/2))]})""")
  assert len(sett)>=6 and all(abs(x[1])<=1 for x in sett),sett
  pg.locator('#micSettingsCancel').click()
  assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth+2')
  assert not [u for u in requests if 'lucide.dev' in u or 'lucide-icons' in u],requests
  assert not errs,errs
  print('PASS',w,h,'main icons',len(geom),'settings icons',len(sett),'back',back['box']['width'],back['box']['height'],flush=True)
  pg.close()
 b.close()
