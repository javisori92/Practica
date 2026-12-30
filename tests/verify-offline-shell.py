"""Install and cold reload before first editor use, fully offline."""
import sys,threading,http.server,functools
from pathlib import Path
from playwright.sync_api import sync_playwright
site=Path(sys.argv[2])
http.server.ThreadingHTTPServer.request_queue_size=100
s=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(site)))
threading.Thread(target=s.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 p=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='allow')
 errors=[]
 p.on('pageerror',lambda e: errors.append(str(e)))
 p.goto('http://127.0.0.1:'+str(s.server_port))
 p.locator('input[name=name]').wait_for()
 p.evaluate("""Promise.race([navigator.serviceWorker.ready.then(()=>true),
 new Promise((_,fail)=>setTimeout(()=>fail(Error('Installation timeout')),30000))])""")
 version=p.locator('meta[name=application-version]').get_attribute('content')
 p.context.set_offline(True)
 assert p.reload().ok
 p.wait_for_selector('input[name=name]',timeout=5000)
 assert p.evaluate('!!navigator.serviceWorker.controller')
 assert p.locator('meta[name=application-version]').get_attribute('content')==version
 p.evaluate('PracticaEditorReady()')
 assert p.evaluate("""async()=>!!window.PulsoPianoEditor&&
 [...document.querySelectorAll('[data-editor-href]')].every(e=>e.nextElementSibling.sheet)&&
 (await fetch('mic-capture.js')).ok""")
 assert not errors,errors
 print('PASS offline',version)
