"""Actual menu scroll, profile overflow and mouse/focus tooltips. Local fixtures only."""
from playwright.sync_api import sync_playwright
import sys
exe=sys.argv[2] if len(sys.argv)>2 else '/tmp/pw-review/chromium/chrome-linux/headless_shell'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox'])
 for w,h in [(320,568),(390,844),(844,390),(1024,768),(1366,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1200,is_mobile=w<1200)
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.goto(sys.argv[1],wait_until='domcontentloaded')
  pg.locator('input[name=name]').fill('Usuario de prueba con nombre muy largo');pg.locator('select[name=instrument]').select_option('piano')
  with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
  pg.evaluate("""()=>{const key='pulso.users.v1',s=JSON.parse(localStorage.getItem(key)),p=s.profiles[0],now=Date.now();
  const pieces=Array.from({length:45},(_,i)=>({id:'qa-menu-'+i,title:'Ejercicio local '+(i+1),author:'Partitura importada',diff:'Fácil',bpm:80,meter:[4,4],tracks:[{name:'Melodía',notes:[{midi:60,beat:0,duration:1}]}]}));
  localStorage.setItem('pulso.v1.pieces',JSON.stringify(pieces));
  const attempts=pieces.map((n,i)=>({profileId:p.id,pieceId:n.id,title:n.title,part:'Melodía',inst:'piano',mode:'notes',input:'touch',segment:'all',recital:false,total:60+i%40,bpm:80,when:now-i*1000,complete:true,alias:p.name,notesResult:{correct:1,wrong:0,omitted:0}}));
  p.data.scores=attempts;p.data.attempts=attempts;
  for(let i=0;i<18;i++)s.profiles.push({...p,id:'qa-profile-'+i,name:'Alumno '+(i+1),data:{scores:[],attempts:[],expression:[],prefs:{}}});
  localStorage.setItem(key,JSON.stringify(s));}""")
  pg.reload(wait_until='domcontentloaded');pg.wait_for_timeout(250)
  assert pg.locator('.top').evaluate("e=>getComputedStyle(e).position")=='sticky'
  def geometry():
   return pg.evaluate("""()=>{const t=document.querySelector('.top'),r=t.getBoundingClientRect(),inner=t.querySelector('.top-inner');return {top:r.top,bottom:r.bottom,scroll:window.scrollY,doc:document.documentElement.scrollWidth,inner:inner.clientWidth,innerScroll:inner.scrollWidth,icon:inner.classList.contains('menu-profile-icon')}}""")
  pg.evaluate('window.scrollTo(0,250)');pg.wait_for_timeout(100)
  g=geometry();assert abs(g['top'])<1 and g['doc']<=w+2 and g['innerScroll']<=g['inner']+2,g
  if w<=600:assert g['icon'],g
  if w>=1200:assert not g['icon'],g
  pg.evaluate('window.scrollTo(0,0)')
  # tooltip on actual fine-pointer desktop; coarse-pointer gets none.
  pg.locator('#help').hover();pg.wait_for_timeout(550)
  if w>=1200:
   tip=pg.locator('#menuHoverTooltip');assert tip.is_visible() and 'ayuda' in tip.inner_text().lower()
   assert pg.locator('#help').get_attribute('aria-describedby')=='menuHoverTooltip'
   box=tip.bounding_box();assert box['x']>=0 and box['x']+box['width']<=w+1
   pg.screenshot(path='/tmp/menu-tooltip-'+str(w)+'x'+str(h)+'.png')
   pg.mouse.move(w-2,h-2);assert not tip.count()
   pg.keyboard.press('Tab');pg.locator('#help').focus()
   assert pg.locator('#menuHoverTooltip').is_visible()
  else:assert not pg.locator('#menuHoverTooltip').count()
  pg.locator('#homePage [data-page="library"]').click()
  pg.evaluate("""()=>window.scrollTo(0,Math.min(500,document.documentElement.scrollHeight-innerHeight-10))""")
  pg.wait_for_timeout(100)
  lib=pg.evaluate("""()=>{const v=document.querySelector('.menu-library-bar').getBoundingClientRect(),t=document.querySelector('.top').getBoundingClientRect();return {bar:v.top,bottom:v.bottom,top:t.bottom,scroll:scrollY,doc:document.documentElement.scrollWidth,w:innerWidth}}""")
  print('library',w,h,lib,flush=True)
  pg.screenshot(path='/tmp/menu-library-'+str(w)+'x'+str(h)+'.png')
  assert lib['scroll']>10 and abs(lib['bar']-lib['top'])<=2 and lib['doc']<=w+2 and lib['bottom']<h*.72,lib
  assert pg.locator('#search').is_visible();pg.locator('#libraryListOptions').click();assert pg.locator('#libraryCollectionSelect').is_visible()
  pg.locator('#libraryCollectionSelect').select_option('recent');assert pg.locator('[data-collection="recent"]').get_attribute('aria-pressed')=='true'
  pg.locator('#libraryCollectionSelect').select_option('all');pg.locator('#libraryListOptionsDone').click()
  pg.locator('[data-library-view="list"]').click()
  pg.locator('#libraryListWrap').evaluate('e=>e.scrollTop=500')
  table=pg.locator('#libraryListWrap').evaluate("e=>({scroll:e.scrollTop,top:e.getBoundingClientRect().top,head:e.querySelector('thead th').getBoundingClientRect().top})")
  assert table['scroll']>0 and abs(table['head']-table['top'])<=2,table
  pg.locator('#catalogBack').click()
  pg.locator('#homePage [data-page="ranking"]').click();pg.locator('#rankTabMarks').click()
  pg.evaluate('window.scrollTo(0,500)');pg.wait_for_timeout(100)
  rk=pg.evaluate("""()=>{const r=document.querySelector('.menu-rank-bar').getBoundingClientRect(),t=document.querySelector('.top').getBoundingClientRect();return {row:r.top,bottom:r.bottom,top:t.bottom,scroll:scrollY,doc:document.documentElement.scrollWidth}}""")
  print('ranking',w,h,rk,flush=True)
  pg.screenshot(path='/tmp/menu-ranking-'+str(w)+'x'+str(h)+'.png')
  assert rk['scroll']>10 and abs(rk['row']-rk['top'])<=2 and rk['doc']<=w+2,rk
  pg.locator('#rankTabHistory').click();assert pg.locator('#rankTabHistory').get_attribute('aria-selected')=='true'
  pg.locator('#rankingPage [data-back="home"]').click()
  pg.locator('#usersTrigger').click();dlg=pg.locator('#usersDialog');dlg.wait_for()
  vals=dlg.evaluate("""e=>{const before=e.querySelector('.users-head').getBoundingClientRect().top;const pane=e.querySelector('.users-scroll');pane.scrollTop=500;return {before,after:e.querySelector('.users-head').getBoundingClientRect().top,scroll:pane.scrollTop}}""")
  assert vals['scroll']>0 and abs(vals['before']-vals['after'])<=2,vals
  dlg.get_by_role('button',name='Cerrar',exact=True).click()
  pg.locator('#micSettingsOpen').click();settings=pg.locator('#micSettingsDialog');settings.wait_for()
  pg.locator('#settingsTab-sound').click();sp=settings.locator('.settings-panes')
  vals=settings.evaluate("""e=>{const y=e.querySelector('.tuner-head').getBoundingClientRect().top,p=e.querySelector('.settings-panes');p.scrollTop=500;return {head:y,after:e.querySelector('.tuner-head').getBoundingClientRect().top,scroll:p.scrollTop,back:p.querySelector('#settingsBack').getBoundingClientRect().top,pane:p.getBoundingClientRect().top}}""")
  assert abs(vals['head']-vals['after'])<=2,vals
  if w<=600:assert abs(vals['back']-vals['pane'])<20,vals
  pg.locator('#micSettingsClose').click()
  print('profile/settings',w,h,vals,'errors',errors,flush=True)
  if w==1366:
   pg.locator('#newLesson').click();pg.locator('#pieces [data-piece],#libraryListRows [data-piece]').filter(has_text='Ejercicio local').first.click()
   pg.wait_for_function("document.body.dataset.page==='practice'")
   assert pg.locator('.top').evaluate("e=>!e.getClientRects().length || getComputedStyle(e).position==='sticky'")
  assert not errors,errors
  pg.screenshot(path='/tmp/menu-chrome-'+str(w)+'x'+str(h)+'.png')
  pg.close()
 b.close()
