"""Selective storage cleanup on a mobile viewport."""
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
 p.set_default_timeout(5000)
 p.locator('input[name=name]').fill('QA')
 p.locator('select[name=instrument]').select_option('piano')
 p.get_by_role('button',name='Crear usuario').click()
 assert p.evaluate("""async()=>{
  localStorage.setItem('test-original','intact');
  await (await caches.open('other')).put('/original',new Response('original'));
  await (await caches.open('practica-listening-wav-v1')).put('/sample',new Response('test',{headers:{'X-Wav-Bytes':'4'}}));
  return PracticaScoreCache.create({version:'test'}).write('sample','piece',{drawing:'fake'});
 }""")
 p.evaluate("document.getElementById('micSettingsOpen').click()")
 p.locator('#settingsTab-storage').tap()
 p.locator('#clearWav').tap()
 p.wait_for_function("wavSize.textContent.startsWith('0 ')")
 assert p.locator('#scoreSize').inner_text().startswith('1 ')
 p.locator('#clearScores').tap()
 p.wait_for_function("scoreSize.textContent.startsWith('0 ')")
 p.locator('#clearLevels').tap()
 assert p.evaluate("""async()=>localStorage.getItem('test-original')==='intact'&&!!await caches.match('/original')&&!await caches.match('/sample')&&!(await PracticaEngravedStorage()).count""")
 assert not errors,errors
 print('PASS')
