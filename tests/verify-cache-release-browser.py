"""Real Chromium ServiceWorker lifecycle and CacheStorage with synthetic assets."""
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import re, threading, sys, subprocess
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[1]
old = Path(sys.argv[2]).read_text() if len(sys.argv)>2 else subprocess.check_output(['git','show','fa6939d3a7719840a2e86f17a0d745db6211bfa0:dist/sw.js'],cwd=ROOT,text=True)
patched = (ROOT / 'dist/sw.js').read_text()
state = {'version':'1.1.152','sw_version':'1.1.152','source':old,'bad':False}
js = 'editor-workspace.js'
css = 'editor-workspace.css'
class Server(BaseHTTPRequestHandler):
    def log_message(self, *_): pass
    def do_GET(self):
        path = self.path.split('?')[0]
        if not path.startswith('/Practica/'):
            self.send_response(200);self.send_header('Content-Type','text/html');self.end_headers();self.wfile.write(b'<title>Outside application</title>');return
        f = path.removeprefix('/Practica/')
        v = state['version']
        if f == 'sw.js':
            body=re.sub(r'practica-static-v[0-9.]+', 'practica-static-v'+state['sw_version'],state['source'],count=1); typ='text/javascript'
        elif f in ('', 'index.html'):
            body=f'''<!doctype html><meta name="application-version" content="{v}"><title>{v}</title><link rel="stylesheet" href="{css}?v={v}"><script src="{js}?v={v}"></script><script>window.registrationReady = navigator.serviceWorker.register('./sw.js', {{scope:'./', updateViaCache:'none'}});</script><div id="editor">Synthetic editor</div>'''
            typ='text/html'
        elif f == js:
            if state['bad']:
                self.connection.shutdown(2);self.connection.close();return
            body=f'window.jsRelease="{v}"';typ='text/javascript'
        elif f == css:
            body=f'#editor{{--release:"{v}"}}';typ='text/css'
        elif f.endswith('.js') or f.endswith('.mjs'):
            body='/* synthetic fixture */';typ='text/javascript'
        elif f.startswith('sounds/'): body='{"synthetic":true}';typ='application/json'
        else:body='synthetic';typ='application/octet-stream'
        self.send_response(200);self.send_header('Content-Type',typ);self.send_header('Cache-Control','no-store');self.end_headers();self.wfile.write(body.encode())
server=ThreadingHTTPServer(('127.0.0.1',0),Server);threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/Practica/'
def release(page):
    return page.evaluate('''() => [document.querySelector('meta[name=application-version]').content, window.jsRelease, getComputedStyle(document.getElementById('editor')).getPropertyValue('--release').replaceAll('"','')]''')
def ready(page):
    page.evaluate('navigator.serviceWorker.ready')
    page.reload()
    page.wait_for_function('navigator.serviceWorker.controller !== null')
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox'])
    ctx=browser.new_context()
    page=ctx.new_page();page.goto(url);ready(page)
    state.update(version='1.1.153',bad=True)
    page.goto(url+'?v=1.1.153')
    assert release(page)==['1.1.153','1.1.152','1.1.153'],release(page)
    print('PASS baseline reproduces mixed HTML/JS/CSS',release(page))
    ctx.close()
    state.update(version='1.1.153',sw_version='1.1.153',source=patched,bad=False)
    ctx=browser.new_context()
    page=ctx.new_page();page.goto(url);ready(page)
    page.evaluate('''() => localStorage.setItem('test-draft','keep')''')
    page.evaluate('''() => new Promise(resolve=>{let r=indexedDB.open('synthetic-drafts',1);r.onupgradeneeded=()=>r.result.createObjectStore('draft');r.onsuccess=()=>{let tx=r.result.transaction('draft','readwrite');tx.objectStore('draft').put('keep','name');tx.oncomplete=()=>{r.result.close();resolve()}}})''')
    assert release(page)==['1.1.153']*3,release(page)
    page.evaluate("fetch('sounds/msbasic-v1/piano.json')") # synthetic bank
    state.update(version='1.1.154',sw_version='1.1.154',bad=True)
    page.goto(url+'?v=1.1.154')
    assert release(page)==['1.1.153']*3,release(page)
    print('PASS active shell remains coherent under deployment/failing network')
    state['bad']=False
    page.evaluate("(async()=>{let reg=await navigator.serviceWorker.getRegistration();await reg.update()})()")
    page.wait_for_function("navigator.serviceWorker.getRegistration().then(r=>Boolean(r.waiting))",timeout=30000)
    assert release(page)==['1.1.153']*3
    assert page.evaluate("localStorage.getItem('test-draft')")=='keep'
    print('PASS complete new release waits; open editor unaffected')
    page.close()
    page=ctx.new_page();page.goto(url.replace('/Practica/','/outside'))
    page.wait_for_function("async()=>{let r=await navigator.serviceWorker.getRegistration('/Practica/');return r && r.active && r.active.state==='activated' && !r.waiting && !(await caches.keys()).includes('practica-static-v1.1.153')}")
    page.goto(url)
    # Chromium may hand the first navigation to the retiring coherent worker
    # while the replacement completes activation. Wait for the new version
    # without accepting any mixed HTML/JS/CSS, and close that old client.
    for _ in range(6):
        observed=release(page)
        if observed==['1.1.154']*3:break
        assert observed==['1.1.153']*3,observed
        page.close()
        page=ctx.new_page();page.goto(url.replace('/Practica/','/outside'))
        page.wait_for_timeout(350)
        page.goto(url)
    print('reopened', page.url, release(page), page.evaluate('caches.keys()'), flush=True)
    assert release(page)==['1.1.154']*3,release(page)
    assert page.evaluate("localStorage.getItem('test-draft')")=='keep'
    assert page.evaluate('''() => new Promise(resolve=>{let r=indexedDB.open('synthetic-drafts',1);r.onsuccess=()=>{let req=r.result.transaction('draft').objectStore('draft').get('name');req.onsuccess=()=>resolve(req.result)}})''')=='keep'
    print('PASS reopening activates coherent new release, localStorage and IndexedDB preserved')
    ctx.set_offline(True)
    page.reload()
    assert release(page)==['1.1.154']*3,release(page)
    assert page.evaluate("fetch('sounds/msbasic-v1/piano.json').then(r=>r.json()).then(j=>j.synthetic)")
    print('PASS offline shell and bank remain available across update')
    ctx.set_offline(False)
    state['sw_version']='1.1.155' # CDN still serving 154 HTML
    page.evaluate('''async()=>{let r=await navigator.serviceWorker.getRegistration();window.badInstall=new Promise(resolve=>{
      r.addEventListener('updatefound',()=>{let w=r.installing;if(w) w.addEventListener('statechange',()=>{if(w.state==='redundant'||w.state==='installed')resolve(w.state)})},{once:true});
    });await r.update()}''')
    assert page.evaluate('window.badInstall')=='redundant'
    assert release(page)==['1.1.154']*3
    assert 'practica-static-v1.1.155' not in page.evaluate('caches.keys()')
    print('PASS wrong-version deployment rejected without replacing active release')
    ctx.close();browser.close()
server.shutdown()
