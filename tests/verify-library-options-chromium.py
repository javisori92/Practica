"""Native filter sheet, independent Arcade preferences and responsive geometry; no physical input/audio."""
from playwright.sync_api import sync_playwright
import sys
URL=sys.argv[1]
EXE=sys.argv[2]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=EXE,args=['--no-sandbox'])
 for i,(w,h) in enumerate([(320,568),(390,844),(568,320),(844,390),(1024,768),(1366,768)]):
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1300,is_mobile=w<1300,color_scheme='dark' if i%2 else 'light')
  pg.set_default_timeout(12000);errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
  pg.goto(URL,wait_until='domcontentloaded')
  pg.locator('input[name=name]').fill('QA filtros');pg.locator('select[name=instrument]').select_option('piano')
  with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
  pg.evaluate("""()=>{const p={id:'qa-arcade-recents',title:'ZZZ ejercicio sintético',author:'QA',diff:'Fácil',bpm:80,meter:[4,4],tracks:[{name:'Melodía',notes:[{midi:60,beat:0,duration:1},{midi:64,beat:2,duration:1},{midi:62,beat:4,duration:2},{midi:65,beat:7,duration:1}]}]};localStorage.setItem('pulso.v1.pieces',JSON.stringify([p]))}""")
  pg.reload(wait_until='domcontentloaded')
  pg.locator('#homePage [data-page=library]').click()
  pg.locator('#libraryListOptions').click()
  panel=pg.locator('#libraryListOptionsDialog');panel.wait_for()
  def geometry():
   return panel.evaluate("""d=>{const box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,b:r.bottom}};const s=d.querySelector('.library-options-scroll'),f=d.querySelector('footer'),controls=[...d.querySelectorAll('select,summary,footer button')].filter(e=>e.getClientRects().length&&!e.closest('[hidden]')&&(!e.closest('details:not([open])')||e.closest('summary')));return {d:box(d),header:box(d.querySelector('header')),scroll:box(s),footer:box(f),max:s.scrollHeight-s.clientHeight,scrollY:scrollY,pageW:document.documentElement.scrollWidth,targets:controls.map(e=>({label:e.getAttribute('aria-label')||e.id||e.textContent.trim(),...box(e)}))}}""")
  before=geometry();print('layout',w,h,before['d'],before['scroll'],before['max'],flush=True)
  assert before['d']['x']>=-1 and before['d']['y']>=-1 and before['d']['b']<=h+1 and before['pageW']<=w+2,before
  assert before['scroll']['h']>=66 and before['footer']['b']<=h+1 and before['footer']['y']>=before['scroll']['b']-1,before
  assert all(t['w']>=44 and t['h']>=47.5 for t in before['targets']),before
  for s in ['#libraryCollectionSelect','#libraryDifficultySelect','#libraryDurationSelect','#librarySortControls select','#libraryCompatibilityControls input']:
   assert panel.locator(s).is_visible(),s
  assert not panel.locator('#filters').is_visible() and not panel.locator('#durationFilters').is_visible()
  assert not panel.locator('#libraryManagement').get_attribute('open')
  panel.locator('.library-options-scroll').evaluate('e=>e.scrollTop=e.scrollHeight')
  after=geometry();assert after['footer']==before['footer'] and after['header']==before['header'] and after['scrollY']==before['scrollY'],(before,after)
  panel.locator('#libraryDifficultySelect').select_option('Fácil')
  panel.locator('#libraryDurationSelect').select_option('Media')
  panel.locator('#librarySortControls select').select_option('composer')
  panel.locator('#libraryCompatibilityControls input').check()
  panel.locator('#libraryListOptionsDone').click()
  pg.locator('[data-library-view=list]').click()
  assert pg.locator('#libraryListWrap').is_visible()
  pg.locator('#libraryListOptions').click()
  assert panel.locator('#libraryDifficultySelect').input_value()=='Fácil' and panel.locator('#libraryDurationSelect').input_value()=='Media'
  assert panel.locator('#librarySortControls select').input_value()=='composer' and panel.locator('#libraryCompatibilityControls input').is_checked()
  panel.locator('#libraryListOptionsDone').click()
  pg.reload(wait_until='domcontentloaded')
  pg.locator('#homePage [data-page=library]').click();pg.locator('#libraryListOptions').click()
  assert panel.locator('#libraryDifficultySelect').input_value()=='Fácil' and panel.locator('#libraryDurationSelect').input_value()=='Media' and panel.locator('#librarySortControls select').input_value()=='composer'
  # Arcade opens immediately regardless of existing practice/library filters.
  panel.locator('#libraryListOptionsDone').click();pg.locator('#catalogBack').click();pg.locator('#homeArcade').click()
  assert not pg.locator('#arcadeFilterGate').is_visible() and not pg.locator('#arcadeFilterSummary').is_visible()
  assert pg.locator('#libraryListRows [data-piece]').count()>0
  ids=pg.locator('#libraryListRows [data-piece]').evaluate_all('xs=>xs.map(e=>e.dataset.piece)')
  pg.locator('#libraryListOptions').click()
  assert panel.locator('#libraryDifficultySelect').input_value()=='all' and panel.locator('#libraryDurationSelect').input_value()=='all'
  assert panel.locator('#librarySortControls select').input_value()=='recent'
  assert not panel.locator('#libraryManagement').is_visible() and panel.locator('#libraryOptionsCompatible').is_visible()
  panel.locator('#libraryDifficultySelect').select_option('Muy fácil');panel.locator('#libraryDurationSelect').select_option('Corta')
  panel.locator('#libraryListOptionsDone').click()
  pg.locator('#libraryListOptions').click();assert panel.locator('#libraryDifficultySelect').input_value()=='Muy fácil' and panel.locator('#libraryDurationSelect').input_value()=='Corta'
  panel.locator('#libraryResetFilters').click()
  assert panel.locator('#libraryDifficultySelect').input_value()=='all' and panel.locator('#libraryDurationSelect').input_value()=='all' and panel.locator('#librarySortControls select').input_value()=='recent'
  panel.locator('#libraryListOptionsDone').click()
  assert pg.locator('#libraryListRows [data-piece]').count()==len(ids)
  # Opening/cancelling the lobby is not play history; a real start does
  # record the synthetic exercise even when exiting during count-in.
  chosen='qa-arcade-recents'
  assert chosen in ids
  pg.locator('#libraryListRows [data-piece="'+chosen+'"]').click();pg.locator('#arcadeDialog').wait_for()
  pg.locator('#arcadeExit').click();pg.locator('#arcadeConfirmApply').click()
  pg.locator('#arcadeDialog').wait_for(state='hidden')
  assert pg.locator('#libraryListRows [data-piece]').first.get_attribute('data-piece')==ids[0]
  assert not pg.evaluate("()=>JSON.parse(localStorage.getItem('pulso.users.v1')).profiles[0].data.prefs.piano.arcadeRecents?.includes('qa-arcade-recents')")
  if w<h or w>=1024:
   pg.locator('#libraryListRows [data-piece="'+chosen+'"]').click();pg.locator('#arcadeDialog').wait_for()
   pg.locator('#arcadeStart').click();pg.locator('#tuneBegin').click(timeout=45000);pg.locator('#arcadeGame').wait_for(timeout=20000)
   pg.locator('#arcadeExit').click();pg.locator('#arcadeConfirmApply').click();pg.locator('#arcadeDialog').wait_for(state='hidden')
   assert pg.locator('#libraryListRows [data-piece]').first.get_attribute('data-piece')==chosen
   assert pg.evaluate("()=>JSON.parse(localStorage.getItem('pulso.users.v1')).profiles[0].data.prefs.piano.arcadeRecents[0]")==chosen
  pg.locator('#libraryListOptions').click();panel.locator('#libraryDifficultySelect').select_option('Fácil')
  panel.locator('#librarySortControls select').select_option('title');panel.locator('#libraryListOptionsDone').click()
  pg.locator('#catalogBack').click();pg.locator('#homePage [data-page=library]').click();pg.locator('#libraryListOptions').click()
  assert panel.locator('#libraryDifficultySelect').input_value()=='Fácil' and panel.locator('#libraryDurationSelect').input_value()=='Media' and panel.locator('#librarySortControls select').input_value()=='composer'
  panel.locator('#libraryResetFilters').click()
  assert panel.locator('#libraryDifficultySelect').input_value()=='all' and panel.locator('#libraryDurationSelect').input_value()=='all' and panel.locator('#librarySortControls select').input_value()=='default'
  panel.locator('#libraryListOptionsDone').click()
  pg.reload(wait_until='domcontentloaded');pg.locator('#homeArcade').click();pg.locator('#libraryListOptions').click()
  assert panel.locator('#libraryDifficultySelect').input_value()=='Fácil' and panel.locator('#librarySortControls select').input_value()=='title'
  panel.locator('#libraryResetFilters').click();panel.locator('#libraryListOptionsDone').click()
  pg.locator('#catalogBack').click()
  for flow in ['lesson','recital','player']:
   pg.locator('#newLesson' if flow=='lesson' else '#homePage [data-flow="'+flow+'"]').first.click()
   pg.locator('#libraryListOptions').click()
   assert panel.locator('#libraryCollectionSelect').is_visible() and not panel.locator('#libraryManagement').is_visible()
   panel.locator('#libraryListOptionsDone').click();pg.locator('#catalogBack').click()
  assert not errors,errors
  print('PASS',w,h,'sheet, fixed footer, persisted normal/Arcade, direct Arcade, recent order, reset, all catalog modes',flush=True)
  pg.close()
 b.close()
