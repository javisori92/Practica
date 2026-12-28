"""Duration has its own accessible table column, still sorted/filtered as before."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys
base=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
def start(page):
 # Instrument the actual local HTML for QA only; no test hook in shipped app.
 html=(base/'index.html').read_text();marker='})();\n</script>\n<script src="install-app.js'
 hook="window.__qaLibrary={setPieces(p){pieces=p;go('library');},filters(level,duration){filter=level;libraryDuration=duration;renderLibrary();}};"
 assert marker in html
 page.route(f'http://127.0.0.1:{server.server_port}/',lambda route:route.fulfill(content_type='text/html',body=html.replace(marker,hook+marker,1)))
 page.goto(f'http://127.0.0.1:{server.server_port}/');page.set_default_timeout(12000)
 page.locator('input[name=name]').fill('QA List');page.locator('select[name=instrument]').select_option('piano');page.get_by_role('button',name='Crear usuario').click()
 if page.locator('#pianoSoundWelcomeKeep').is_visible():page.locator('#pianoSoundWelcomeKeep').click()
 page.wait_for_function('window.PracticaDifficulty&&window.PracticaLibraryFolders&&window.__qaLibrary')
def test(page,vp):
 # Only synthetic metadata and inert single pitch records; do not read repertoire content.
 page.evaluate("""()=>{const p=(id,title,diff,endBeat)=>({id,title,diff,author:'QA Autor',composer:'QA Compositor',bpm:120,meter:[4,4],tracks:[{name:'Piano',notes:[{midi:60,beat:0,duration:1}],endBeat}]});__qaLibrary.setPieces([p('qa-c','Zeta · ejemplo largo','Experta',480),p('qa-a','Alfa · ejemplo breve','Muy fácil',60),p('qa-b','Beta · ejemplo medio','Intermedia',240)]);}""")
 page.locator('[data-library-view="list"]').click()
 wrap=page.locator('#libraryListWrap');wrap.wait_for();table=wrap.locator('table')
 rows=table.locator('tbody tr')
 assert rows.count()==3
 assert rows.evaluate_all("rs=>rs.map(r=>r.dataset.rowPiece)")==['qa-a','qa-b','qa-c']
 assert table.locator('thead th').all_text_contents()==['Partitura','Autor','Carpeta / libro','Nivel','Duración','★']
 assert rows.locator('.list-level').all_text_contents()==['Muy fácil','Intermedia','Experta']
 assert rows.locator('.list-duration-column').all_text_contents()==['Corta · 0:30','Media · 2:00','Larga · 4:00']
 assert rows.locator('.list-level .list-duration').count()==0
 # Verify column widths, no clipping or horizontal overflow in all target sizes.
 dims=table.evaluate("""e=>{const t=e.getBoundingClientRect(),w=e.parentNode.getBoundingClientRect();const cells=[...e.querySelectorAll('th.list-level,th.list-duration-column,td.list-level,td.list-duration-column')].map(a=>{const r=a.getBoundingClientRect(),el=a.querySelector('span,small')||a,text=document.createRange();text.selectNodeContents(el);return [r.left,r.right,[...text.getClientRects()].filter(x=>x.width).every(x=>x.left>=r.left-.5&&x.right<=r.right+.5)];});return {table:t.width,wrap:w.width,cells,overflow:e.parentNode.scrollWidth-e.parentNode.clientWidth}}""")
 assert all(a[2] for a in dims['cells']),dims
 assert dims['overflow']<=1,dims
 print('columns',vp,dims['table'],dims['wrap'],flush=True)
 # Filtering by difficulty and duration still independently targets the metadata.
 page.evaluate("()=>{__qaLibrary.filters('Intermedia','all')}")
 assert rows.count()==1 and rows.first.get_attribute('data-row-piece')=='qa-b'
 page.evaluate("()=>{__qaLibrary.filters('all','Corta')}")
 assert rows.count()==1 and rows.first.get_attribute('data-row-piece')=='qa-a'
 page.evaluate("()=>{__qaLibrary.filters('all','all')}")
 assert rows.count()==3
 for appearance in ('light','dark'):
  page.evaluate("m=>document.documentElement.dataset.appearance=m",appearance)
  page.screenshot(path='/tmp/p178-duration-'+str(vp['width'])+'-'+appearance+'.png')
 assert wrap.locator('.list-favorite button').count()==3
 print('PASS duration separate, filter, sort, metadata, responsive',vp,flush=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for vp in ({'width':1440,'height':900},{'width':1180,'height':820},{'width':820,'height':1180},{'width':390,'height':844},{'width':320,'height':568}):
  p=b.new_page(viewport=vp,service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  start(p);test(p,vp);assert not errors,errors;p.close()
 b.close()
server.shutdown()
