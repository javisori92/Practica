"""Shared written tempo, track changes and responsive editor panels."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys
site=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
http.server.ThreadingHTTPServer.request_queue_size=64
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(site)));threading.Thread(target=server.serve_forever,daemon=True).start()
attrs='<attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>'
lead='<note><pitch><step>C</step><octave>4</octave></pitch><duration>16</duration><voice>1</voice><type>whole</type></note>'
def part(i,tempo):
 return f'<part id="{i}"><measure number="1">{attrs}{tempo}{lead}</measure><measure number="2">{lead}</measure></part>'
mark='<direction><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>87</per-minute></metronome></direction-type><sound tempo="87"/></direction>'
xml='<score-partwise version="4.0"><part-list><score-part id="A"><part-name>Flauta</part-name></score-part><score-part id="B"><part-name>Oboe</part-name></score-part></part-list>'+part('A',mark)+part('B','')+'</score-partwise>'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio','--autoplay-policy=no-user-gesture-required'])
 for w,h in [(390,750),(844,390),(320,568),(568,320),(1440,900)]:
  p=b.new_page(viewport={'width':w,'height':h},has_touch=w<500,is_mobile=w<500,service_workers='block')
  p.set_default_timeout(12000)
  errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  p.goto(f'http://127.0.0.1:{server.server_port}/')
  p.locator('input[name=name]').fill('QA Tempo');p.locator('select[name=instrument]').select_option('piano');p.get_by_role('button',name='Crear usuario').click()
  if p.locator('#pianoSoundWelcomeKeep').is_visible():p.locator('#pianoSoundWelcomeKeep').click()
  p.wait_for_function('window.PracticaEditorWorkspace&&window.PulsoPianoEditor')
  p.evaluate("x=>PracticaEditorWorkspace.open({xml:x,onSave:async v=>{window.saved=v.xml}})",xml)
  d=p.locator('.pse-piano-dialog[open]');d.wait_for()
  quick=d.locator('.pse-tempo-quick')
  def switch(name,tempo):
   d.locator('.pse-track-pick').filter(has_text=name).click()
   d.locator('.pse-track-pick[aria-pressed=true]').filter(has_text=name).wait_for()
   assert quick.inner_text()==str(tempo)+' ♩',(quick.inner_text(),errors)
  switch('Oboe',87)
  quick.click()
  panel=d.locator('.pse-tempo-panel[open]');panel.wait_for()
  assert not d.locator('.pse-roll-advanced[open]').count()
  p.screenshot(path='/tmp/tempo'+str(w)+'.png')
  for target in ['Cerrar metrónomo','Aplicar tempo']:
   box=panel.get_by_role('button',name=target).bounding_box()
   assert box['y']>=0 and box['y']+box['height']<=h,(w,box)
  panel.get_by_role('button',name='Cerrar metrónomo').click()
  quick.click()
  rate=panel.get_by_label('Pulsos por minuto',exact=True);assert rate.input_value()=='87'
  rate.fill('95')
  panel.get_by_label('Subir un pulso').click()
  panel.get_by_role('button',name='Aplicar tempo').click()
  p.wait_for_timeout(350)
  if panel.is_visible():print(panel.inner_text(),errors)
  panel.wait_for(state='hidden')
  assert quick.inner_text()=='96 ♩',quick.inner_text()
  switch('Flauta',96);switch('Oboe',96)
  d.locator('.pse-header .pse-primary').click();p.wait_for_function('!!window.saved')
  assert p.evaluate("Array.from(new DOMParser().parseFromString(saved,'application/xml').querySelectorAll('sound[tempo]'),n=>n.getAttribute('tempo'))")==['96']
  # Scroll the full settings page. Its close button must stay reachable.
  d.locator('.pse-roll-advanced>summary').click()
  d.locator('.pse-page-entry').first.click()
  d.locator('.pse-piano-details').first.evaluate('e=>e.open=true')
  box=d.locator('.pse-roll-advanced-content')
  box.evaluate('e=>e.scrollTop=e.scrollHeight')
  close=d.locator('.pse-close-tools')
  assert close.evaluate("e=>{const r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight&&e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}"),(w,close.bounding_box())
  close.click()
  if w==1440:
   p.evaluate("""()=>{window.attacks=[];const bank=PulsoTimbres,play=bank.play;bank.play=(...args)=>{attacks.push(args[2]);return play(...args)}}""")
   d.locator('.pse-transport-play').click()
   p.wait_for_function('attacks.length>=4')
   times=p.evaluate('attacks');assert abs(times[2]-times[0]-2.5)<.03,times
   d.get_by_role('button',name='Detener reproducción',exact=True).click()
   quick.click()
   panel.get_by_label('Aplicar en').select_option(label='C. 1 · tiempo 2')
   panel.get_by_label('Figura del pulso').select_option('eighth')
   panel.get_by_label('Puntillo',exact=True).select_option('1')
   rate.fill('120');panel.get_by_role('button',name='Aplicar tempo').click()
   panel.wait_for(state='hidden')
   p.evaluate('window.saved=null')
   d.locator('.pse-header .pse-primary').click();p.wait_for_function('!!window.saved')
   timeline=p.evaluate('async()=> (await PracticaEditorWorkspace.readDraft(saved)).tempi')
   assert [(t['beat'],t['value']) for t in timeline]==[(0,96),(1,90)],timeline
  assert not errors,errors
  print('PASS',w,h);p.close()
 b.close()
server.shutdown()
