"""Cold startup, concurrent requests, exact styles and offline-ready session."""
import sys,threading,http.server,functools
from pathlib import Path
from playwright.sync_api import sync_playwright
site=Path(sys.argv[2])
http.server.ThreadingHTTPServer.request_queue_size=100
s=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(site)))
threading.Thread(target=s.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 p=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block')
 errors=[]
 p.on('pageerror',lambda e: errors.append(str(e)))
 p.goto('http://127.0.0.1:'+str(s.server_port))
 p.locator('input[name=name]').wait_for()
 before=p.evaluate('''()=>{let a=[...performance.getEntriesByType("navigation"),...performance.getEntriesByType("resource")];return [a.length,a.reduce((x,y)=>x+y.decodedBodySize,0),!!window.PulsoPianoEditor]}''')
 print(before)
 assert not before[2]
 p.evaluate('Promise.all([PracticaEditorReady(),PracticaEditorReady()])')
 assert p.evaluate('!!window.PulsoPianoEditor&&document.querySelectorAll("script[src*=piano-score-editor]").length===1&&[...document.querySelectorAll("[data-editor-href]")].every(e=>e.nextElementSibling.sheet)')
 p.context.set_offline(True)
 p.evaluate('PracticaEditorReady()')
 assert not errors,errors

 # No speculative editor download on low-memory devices. The entry button
 # must still start loading while the user chooses what to edit.
 q=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block')
 q.add_init_script("Object.defineProperty(navigator,'deviceMemory',{value:2})")
 q.on('pageerror',lambda e: errors.append(str(e)))
 q.goto('http://127.0.0.1:'+str(s.server_port))
 q.locator('input[name=name]').fill('QA memoria')
 q.locator('select[name=instrument]').select_option('piano')
 with q.expect_navigation():q.get_by_role('button',name='Crear usuario').click()
 q.locator('#pianoSoundWelcomeKeep').click()
 q.locator('#scoreFilesOpen').wait_for()
 q.wait_for_timeout(4700)
 assert not q.locator('script[src*="piano-score-editor"]').count()
 q.locator('#scoreFilesOpen').click()
 q.wait_for_function('!!window.PulsoPianoEditor',timeout=7000)
 assert q.locator('script[src*="piano-score-editor"]').count()==1
 assert not errors,errors
