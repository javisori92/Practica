"""Actual menu scroll, profile overflow and mouse/focus tooltips. Local fixtures only."""
from playwright.sync_api import sync_playwright
import sys
exe=sys.argv[2] if len(sys.argv)>2 else '/tmp/pw-review/chromium/chrome-linux/headless_shell'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox'])
 for w,h in [(320,568),(390,844),(414,896),(568,320),(844,390),(768,1024),(1024,768),(1366,768)]:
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

  keep=pg.locator('#pianoSoundWelcomeKeep')
  keep.wait_for(state='visible',timeout=4000)
  assert pg.locator('#pianoSoundWelcome').evaluate("d=>d.getBoundingClientRect().top>=0&&d.getBoundingClientRect().bottom<=innerHeight+1&&d.scrollWidth<=d.clientWidth+1")
  keep.click()
  pg.locator('#homePage [data-page="library"]').click()
  pg.locator('[data-library-view="list"]').click()
  pg.wait_for_timeout(150)
  def geometry():
   return pg.evaluate("""()=>{const r=e=>{const b=e.getBoundingClientRect();return [Math.round(b.top),Math.round(b.bottom),Math.round(b.height)]};const list=document.querySelector('#libraryListWrap');return {top:r(document.querySelector('.top')),lib:r(document.querySelector('#library')),bar:r(document.querySelector('.menu-library-bar')),title:r(document.querySelector('#library .menu-library-bar .library-title')),list:r(list),head:r(list.querySelector('th')),last:r(list.querySelector('tbody tr:last-child')),scroll:list.scrollTop,max:list.scrollHeight-list.clientHeight,doc:document.documentElement.scrollHeight,w:document.documentElement.scrollWidth,win:innerHeight,y:scrollY}}""")
  before=geometry();print('list',w,h,before,flush=True)
  assert before['list'][1]<=h+1 and before['list'][2]>=66 and before['y']==0,before
  # The first 48 rows trigger another batch on approach to the end.
  pg.locator('#libraryListWrap').evaluate('e=>e.scrollTop=e.scrollHeight')
  pg.locator('#libraryListRows tr').nth(48).wait_for(state='attached',timeout=4000)
  pg.locator('#libraryListWrap').evaluate('e=>e.scrollTop=e.scrollHeight')
  pg.wait_for_timeout(100)
  after=geometry();print('last',w,h,after,flush=True)
  assert after['scroll']>0 and after['last'][1]<=after['list'][1]+2 and after['last'][0]>=after['head'][1]-2,after
  assert abs(after['head'][0]-after['list'][0])<=2 and after['y']==0 and after['w']<=w+2,after
  pg.locator('#libraryListOptions').click()
  pg.locator('#libraryListOptionsDialog').wait_for()
  assert pg.locator('#libraryDifficultySelect').is_visible()
  pg.locator('#libraryCollectionSelect').select_option('folders')
  assert pg.locator('#libraryListOptionsDialog').is_visible() and pg.locator('#libraryFolders').is_visible()
  pg.locator('#libraryCollectionSelect').select_option('all')
  pg.locator('#libraryListOptionsDone').click()
  pg.locator('#search').fill('Ejercicio local 45')
  pg.wait_for_function("document.querySelectorAll('#libraryListRows tr').length===1",timeout=4000)
  pg.locator('#search').fill('')
  pg.locator('[data-library-view="cards"]').click()
  assert not pg.locator('body').evaluate("e=>e.classList.contains('library-list-viewport')")
  assert pg.locator('#pieces').is_visible()
  pg.locator('[data-library-view="list"]').click()
  pg.locator('#catalogBack').click()
  pg.locator('#newLesson').click()
  pg.wait_for_timeout(100)
  assert pg.locator('body').evaluate("e=>e.classList.contains('library-list-viewport')")
  cat=geometry();print('catalog',w,h,cat,flush=True)
  assert cat['list'][1]<=h+1 and cat['list'][2]>=66 and cat['y']==0
  pg.locator('#libraryListRows [data-piece]').first.click()
  pg.wait_for_function("document.body.dataset.page==='practice'")
  assert not pg.locator('body').evaluate("e=>e.classList.contains('library-list-viewport')")
  for id in ['pianoKeyboardAssistance','rangeKeyboardAssistance','settingsKeyboardAssistance']:
   help=pg.locator('#'+id+'Help')
   assert 'Solo' in help.text_content() or 'solo' in help.text_content()
   assert pg.locator('#'+id).get_attribute('aria-describedby')==id+'Help'
  assert not errors,errors
  pg.close()
 b.close()
