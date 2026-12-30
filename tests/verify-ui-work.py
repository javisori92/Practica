"""Measure catalogue redraws and avoid unchanged UI writes during practice."""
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
 for width,height,main in [(390,844,"piano")]:
  pg=b.new_page(viewport={'width':width,'height':height},has_touch=width<1100,is_mobile=width<1000,service_workers='block',color_scheme='dark' if width==390 else 'light');errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
  def hook(route):
   r=route.fetch();html=r.text();marker='})();\n</script>\n<script src="install-app.js'
   assert marker in html
   probe="""window.state=()=>{let start=performance.now();renderLibrary();return [pieces.length,performance.now()-start]};window.refreshTarget=()=>showTarget();"""
   route.fulfill(response=r,body=html.replace(marker,probe+marker))
  pg.route(lambda s:s.rstrip('/')==url.rstrip('/'),hook)
  pg.goto(url,wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA instrumental');pg.locator('select[name=instrument]').select_option(main);pg.get_by_role('button',name='Crear usuario').click()
  pg.wait_for_function("typeof state==='function'&&!!document.querySelector('#usersTrigger')")
  pg.locator('#pianoSoundWelcomeKeep').click(timeout=5000)
  pg.evaluate("""()=>{const pieces=Array.from({length:750},(_,i)=>({id:'qa-menu-'+i,title:'Ejercicio '+(i*137%750),author:'Prueba',diff:'Fácil',bpm:80,meter:[4,4],tracks:[{name:'Melodía',notes:[{midi:60,beat:0,duration:4}]}]}));localStorage.setItem('pulso.v1.pieces',JSON.stringify(pieces))}""")
  pg.reload()
  pg.set_default_timeout(20000)
  pg.locator('#newLesson').click()
  print('catalogue ms',pg.evaluate('Array.from({length:5},state)'))
  pg.evaluate("""()=>{window.redraws=0;new MutationObserver(rs=>redraws+=rs.length).observe(document.querySelector('#pieces'),{childList:true})}""")
  pg.locator('#pieces [data-piece^="qa-menu-"]').first.click()
  pg.wait_for_function("document.body.dataset.page==='practice'")
  pg.wait_for_timeout(400)
  counts=pg.evaluate("""async()=>{
    let writes=0;
    const obs=new MutationObserver(rs=>writes+=rs.length);
    for(const id of ['guitarTabToggle','compactScoreChoice','keyboard']){const el=document.getElementById(id);if(el)obs.observe(el,{attributes:true,subtree:true,childList:true})}
    for(let i=0;i<30;i++){await new Promise(requestAnimationFrame);refreshTarget()}
    await new Promise(requestAnimationFrame);obs.disconnect();
    return {redraws,writes,width:document.documentElement.scrollWidth};
  }""")
  print(counts)
  assert not errors,errors
  assert counts['redraws']==0 and counts['writes']==0 and counts['width']<=width+1
