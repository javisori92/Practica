from playwright.sync_api import sync_playwright
import sys
import json
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[2],args=['--no-sandbox'])
 for w,h in [(320,568),(390,844),(568,320),(844,390),(1024,768),(1366,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1200,is_mobile=w<1200)
  errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
  pg.goto(sys.argv[1],wait_until='domcontentloaded')
  pg.locator('input[name=name]').fill('QA biblioteca');pg.locator('select[name=instrument]').select_option('piano')
  with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
  pg.evaluate("""()=>{const pieces=Array.from({length:45},(_,i)=>({id:'qa-menu-'+i,title:'Ejercicio local '+(i+1),author:'Prueba',diff:'Fácil',difficultyOverride:'Fácil',bpm:80,meter:[4,4],tracks:[{name:'Melodía',notes:[{midi:60,beat:0,duration:1}]}]}));localStorage.setItem('pulso.v1.pieces',JSON.stringify(pieces))}""")
  pg.reload(wait_until='domcontentloaded')
  pg.locator('#homePage [data-page="library"]').click(timeout=10000)
  pg.locator('[data-library-view="list"]').click()
  pg.wait_for_timeout(200)
  def geom():
   return pg.evaluate("""()=>{const r=s=>{let e=document.querySelector(s),b=e.getBoundingClientRect();return [Math.round(b.x),Math.round(b.y),Math.round(b.width),Math.round(b.height),Math.round(b.bottom)]};return {title:r('#libraryTitleText'),search:r('#search'),count:r('.catalog-list-count'),cards:r('[data-library-view=cards]'),listBtn:r('[data-library-view=list]'),opts:r('#libraryListOptions'),header:r('.menu-library-bar'),list:r('#libraryListWrap'),instr:r('#catalogInstrument'),head:r('#libraryList th'),scroll:document.querySelector('#libraryListWrap').scrollTop,width:document.documentElement.scrollWidth,winY:scrollY}}""")
  before=geom();print(w,h,'library',before,flush=True)
  assert before['list'][3]>=65 and before['list'][4]<=h+1 and before['width']<=w+2,before
  assert abs(before['count'][1]+before['count'][3]/2-before['cards'][1]-before['cards'][3]/2)<3,before
  pg.locator('#libraryListWrap').evaluate('e=>e.scrollTop=e.scrollHeight');pg.wait_for_timeout(100)
  after=geom();assert after['scroll']>0 and after['winY']==0 and abs(after['head'][1]-after['list'][1])<=2,after
  pg.locator('#libraryListOptions').click()
  assert pg.locator('#libraryCollectionSelect').is_visible();assert {o.get_attribute('value') for o in pg.locator('#libraryCollectionSelect option').all()}=={'all','folders','books','favorites','recent'}
  pg.locator('.library-options-batch summary').click();assert pg.locator('#libraryBatchToggle').is_visible()
  pg.locator('#libraryCollectionSelect').select_option('folders')
  assert pg.locator('#libraryFolders').is_visible()
  pg.locator('#libraryCollectionSelect').select_option('all')
  pg.locator('#libraryDifficultySelect').select_option('Fácil')
  pg.locator('#librarySortControls select').select_option('composer')
  pg.locator('#libraryCompatibilityControls input').check()
  pg.locator('#libraryListOptionsDone').click()
  pg.locator('#search').fill('Ejercicio local 45')
  pg.wait_for_function("document.querySelectorAll('#libraryListRows tr').length===1",timeout=4000)
  assert 'Ejercicio local 45' in pg.locator('#libraryListRows tr').inner_text()
  pg.locator('#catalogBack').click()
  pg.locator('#homePage [data-page="library"]').click()
  assert pg.locator('#search').input_value()=='Ejercicio local 45'
  pg.reload(wait_until='domcontentloaded')
  pg.locator('#homePage [data-page="library"]').click()
  assert pg.locator('#search').input_value()==''
  pg.locator('#libraryListOptions').click()
  assert pg.locator('[data-filter="Fácil"]').get_attribute('aria-pressed')=='true'
  assert pg.locator('#librarySortControls select').input_value()=='composer'
  assert pg.locator('#libraryCompatibilityControls input').is_checked()
  pg.locator('#libraryResetFilters').click()
  assert pg.locator('[data-filter="all"]').get_attribute('aria-pressed')=='true'
  assert pg.locator('#librarySortControls select').input_value()=='default'
  pg.locator('#libraryListOptionsDone').click()
  pg.locator('[data-library-view=cards]').click()
  assert pg.locator('#pieces').is_visible()
  assert not pg.locator('body').evaluate("e=>e.classList.contains('library-list-viewport')")
  pg.locator('[data-library-view=list]').click()
  pg.locator('#catalogBack').click()
  pg.locator('#newLesson').click()
  pg.wait_for_timeout(200)
  cat=geom();print(w,h,'catalog',cat,flush=True)
  assert pg.locator('#catalogInstrument').is_visible() and cat['instr'][0]>cat['title'][0]
  assert cat['list'][3]>=65 and cat['list'][4]<=h+1,cat
  pg.locator('#libraryListRows [data-piece]').first.click()
  pg.wait_for_function("document.body.dataset.page==='practice'")
  assert not errs,errs
  pg.close()
 b.close()
