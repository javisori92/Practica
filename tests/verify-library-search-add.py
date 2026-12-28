"""The library's Add action shares the search row, with its dialog intact."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys
base=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
 def translate_path(self,path):
  p=Path(super().translate_path(path))
  if p.exists():return str(p)
  # The local QA checkout omits some unchanged public shell assets.
  fallback=base.parent.parent/'practica165'/'dist'/p.relative_to(base)
  return str(fallback if fallback.is_file() else p)
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
html=(base/'index.html').read_text();marker='})();\n</script>\n<script src="install-app.js';assert marker in html
hook="window.__qaLibrary={open(){go('library');},catalog(){go('catalog');}};"
with sync_playwright() as pw:
 b=pw.webkit.launch() if sys.argv[1]=='webkit' else pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h in [(320,568),(390,844),(844,390),(820,1180),(1180,820),(1440,900)]:
  p=b.new_page(viewport={'width':w,'height':h},service_workers='block');p.set_default_timeout(12000)
  p.route(f'http://127.0.0.1:{server.server_port}/',lambda route:route.fulfill(content_type='text/html',body=html.replace(marker,hook+marker,1)))
  p.goto(f'http://127.0.0.1:{server.server_port}/');p.locator('input[name=name]').fill('QA Layout');p.locator('select[name=instrument]').select_option('piano');p.get_by_role('button',name='Crear usuario').click()
  if p.locator('#pianoSoundWelcomeKeep').is_visible():p.locator('#pianoSoundWelcomeKeep').click()
  p.wait_for_function('window.__qaLibrary');p.evaluate('()=>__qaLibrary.open()');p.wait_for_selector('#addScoreOpen')
  def bounds():return p.evaluate('''()=>{const s=document.querySelector('#search'),a=document.querySelector('#addScoreOpen'),r=s.closest('.menu-library-search-row'),b=e=>{const x=e.getBoundingClientRect();return {x:x.x,y:x.y,w:x.width,h:x.height,right:x.right,bottom:x.bottom}};return {search:b(s),add:b(a),row:b(r),same:r.contains(a),visible:getComputedStyle(a).display!=='none'}}''')
  for theme in ['light','dark']:
   p.evaluate('t=>document.documentElement.dataset.appearance=t',theme);p.wait_for_timeout(80);q=bounds();s,a,r=q['search'],q['add'],q['row'];assert q['same'] and q['visible'] and a['x']>=s['right']+4 and abs(a['y']+a['h']/2-s['y']-s['h']/2)<2 and abs(a['right']-r['right'])<2 and a['w']>=44 and s['w']>=110,q
  p.locator('#search').fill('QA búsqueda');assert p.locator('#search').input_value()=='QA búsqueda'
  p.locator('#addScoreOpen').click();assert p.locator('#addScoreDialog').is_visible();p.locator('#addScoreDialog').get_by_role('button',name='Cerrar').click();assert p.locator('#search').input_value()=='QA búsqueda'
  p.locator('[data-library-view="list"]').click();q=bounds();assert q['same'] and q['visible'];p.screenshot(path=f'/tmp/p180-search-{w}.png')
  p.evaluate('()=>__qaLibrary.catalog()');p.wait_for_timeout(100);assert not p.locator('#addScoreOpen').is_visible()
  print('PASS search + add aligned; dialog, list, selection catalogue',w,h,flush=True);p.close()
 b.close()
server.shutdown()
