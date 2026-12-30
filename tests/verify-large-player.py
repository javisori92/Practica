"""Exercise large queues, responsive layout and keyboard navigation without rendering audio."""
import sys
from playwright.sync_api import sync_playwright
import functools,threading,http.server
exe=sys.argv[1]
http.server.ThreadingHTTPServer.request_queue_size=100
s=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=sys.argv[2]))
threading.Thread(target=s.serve_forever,daemon=True).start()
url="http://127.0.0.1:"+str(s.server_port)+"/"
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox'])
 for width,height in [(390,844),(568,320),(1024,768)]:
  pg=b.new_page(viewport={'width':width,'height':height},has_touch=True,is_mobile=True,service_workers='block')
  pg.set_default_timeout(6500)
  pg.goto(url)
  pg.locator('input[name=name]').fill('QA biblioteca')
  pg.locator('select[name=instrument]').select_option('piano')
  pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('#pianoSoundWelcomeKeep').click()
  pg.locator('#homePage [data-flow=player]').click()
  pg.wait_for_timeout(150)
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  metrics=pg.evaluate("""()=>{
    let calls=0;
    const songs=Array.from({length:750},(_,i)=>({id:'piece-'+i,title:'Estudio largo para dos instrumentos '+(i*137%750),composer:'Intérprete '+(i%8)}));
    const a=performance.now();
    PracticaSimple.open({list:songs,user:'test',duration:()=>{calls++;return 67},favorites:()=>['piece-0'],close(){},favorite(){},remember(){},prepare:()=>new Promise(()=>{})});
    const list=document.querySelector('.sp-list'),h=list.scrollHeight;
    return {durationCalls:calls,ms:performance.now()-a,h,rows:list.children.length,nodes:list.querySelectorAll('*').length};
  }""")
  print(width,metrics)
  assert metrics['durationCalls']<=32 and metrics['nodes']<450 and metrics['h']==750*(60 if width<=740 else 72)
  songs=pg.locator('.sp-song')
  search=pg.locator('.sp-library input')
  tabs=pg.locator('.sp-library nav button')
  counter=pg.locator('.sp-counter')
  assert counter.inner_text()=='1/750'
  assert songs.first.get_attribute('aria-current')=='true'
  assert pg.locator('.sp-list').evaluate('(l)=>l.scrollWidth<=l.clientWidth+1')
  songs.first.press('End')
  assert pg.evaluate("document.activeElement.parentNode.getAttribute('aria-posinset')")=='750'
  pg.keyboard.press('ArrowUp')
  assert pg.evaluate("document.activeElement.parentNode.getAttribute('aria-posinset')")=='749'
  pg.keyboard.press('Enter')
  assert counter.inner_text()=='749/750' and pg.locator('.sp-info strong').text_content().endswith(' 748')
  tabs.nth(1).click()
  assert songs.count()==1
  tabs.nth(2).click()
  pg.locator('.sp-song[aria-current]').wait_for()
  def visible():
   return pg.evaluate("""()=>{const l=document.querySelector('.sp-list'),row=l.querySelector('.chosen');
    if(!row)return false;const a=l.getBoundingClientRect(),r=row.getBoundingClientRect();
    return r.top>=a.top-1&&r.bottom<=a.bottom+1}""")
  assert visible()
  assert pg.locator('.chosen button').last.is_disabled()
  pg.locator('.sp-row[aria-posinset="748"] button').last.click()
  assert counter.inner_text()=='748/749' and visible()
  pg.locator('.sp-list').evaluate('(l)=>l.scrollTop=0')
  pg.locator('.sp-row[aria-posinset="1"]').wait_for()
  tabs.nth(2).click()
  assert visible()
  pg.set_viewport_size({'width':844 if width<740 else 390,'height':390 if width<740 else 844})
  pg.wait_for_function("""()=>{const l=document.querySelector('.sp-list');return l.scrollHeight===749*(innerWidth<=740?60:72)}""")
  tabs.nth(2).click()
  assert visible()
  tabs.first.click()
  search.fill('interprete 0 estudio')
  assert songs.count()>0 and songs.first.locator('strong').inner_text().endswith(' 0')
  search.fill('zzz inexistente')
  assert songs.count()==0
  pg.get_by_role('button',name='Limpiar búsqueda').click()
  assert 0<songs.count()<32 and search.input_value()==''
  pg.locator('.sp-list').evaluate('(l)=>l.scrollTop=l.scrollHeight/2')
  pg.locator('.sp-row[aria-posinset="376"]').wait_for()
  pg.locator('.sp-row[aria-posinset="376"] button').last.click()
  tabs.nth(2).click()
  assert counter.inner_text()=='748/750'
  assert pg.locator('.sp-row[aria-posinset="749"] strong').inner_text().endswith(' 375')
  pg.get_by_role('button',name='Volver',exact=True).and_(pg.locator('#simplePlayer button')).click()
  pg.locator('#simplePlayer').wait_for(state='detached')
  assert not errors,errors
  pg.close()
