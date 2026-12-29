"""MuseScore default title/line-space proportion in the actual editor score view."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys
base=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h,mob in [(390,844,True),(1180,820,True),(1440,900,False)]:
  p=b.new_page(viewport={'width':w,'height':h},has_touch=mob,is_mobile=mob,service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.goto(f'http://127.0.0.1:{server.server_port}/');p.set_default_timeout(40000)
  p.locator('input[name=name]').fill('QA Ratio');p.locator('select[name=instrument]').select_option('piano');p.get_by_role('button',name='Crear usuario').click()
  if p.locator('#pianoSoundWelcomeKeep').is_visible():p.locator('#pianoSoundWelcomeKeep').click()
  p.wait_for_function('window.PracticaEditorWorkspace&&window.PulsoPianoEditor&&window.PracticaScoreFiles')
  p.evaluate('''()=>{const a=PulsoPianoEditor,s=a.parse(PracticaScoreFiles.blankPiano({title:'Título de prueba',author:'Autor QA',measures:2})),m=s.measure(0);a.addNote(m,{midi:60,staff:1,voice:'1',onset:0,duration:m.div});return PracticaEditorWorkspace.open({xml:a.serialize(s),onSave:async()=>{}})}''')
  d=p.locator('.pse-piano-dialog[open]');d.wait_for();d.get_by_role('button',name='Partitura',exact=True).click();head=d.locator('.pse-native-heading');head.wait_for();r=d.locator('.pse-native-staff').evaluate('''e=>{const svg=e.querySelector('svg'),s=svg.getScreenCTM(),ys=[...new Set([...svg.querySelectorAll('polyline.StaffLines')].map(a=>Math.round(Number(a.getAttribute('points').split(/[ ,]+/)[1])*100)/100))].sort((a,b)=>a-b),gap=(ys[1]-ys[0])*s.d,size=parseFloat(getComputedStyle(e.querySelector('h2')).fontSize);return {gap,size,ratio:size/gap}}''');assert abs(r['ratio']-22*.352778/1.75)<.05,r;assert not errors,errors;print('PASS native title/line-space ratio',w,h,r,flush=True);p.close()
 b.close()
server.shutdown()
