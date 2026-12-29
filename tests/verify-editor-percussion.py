"""Actual editor transport and percussion renderer, with muted browser output."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys
site=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(site)));threading.Thread(target=server.serve_forever,daemon=True).start()
attrs='<attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>'
kit=''.join(f'<score-instrument id="D{i}"><instrument-name>Kit</instrument-name></score-instrument>' for i in [37,39])+''.join(f'<midi-instrument id="D{i}"><midi-channel>10</midi-channel><midi-program>1</midi-program><midi-unpitched>{i}</midi-unpitched></midi-instrument>' for i in [37,39])
hits=''.join(f'<note><unpitched><display-step>C</display-step><display-octave>5</display-octave></unpitched><duration>4</duration><instrument id="D{i}"/><voice>1</voice><type>quarter</type></note>' for i in [37,39,37,39])
lead='<note><pitch><step>C</step><octave>4</octave></pitch><duration>16</duration><voice>1</voice><type>whole</type></note>'
xml=f'<score-partwise version="4.0"><part-list><score-part id="D"><part-name>Batería</part-name>{kit}</score-part><score-part id="P"><part-name>Flauta</part-name></score-part></part-list><part id="D"><measure number="1">{attrs}{hits}</measure></part><part id="P"><measure number="1">{attrs}{lead}</measure></part></score-partwise>'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio','--autoplay-policy=no-user-gesture-required'])
 for w,h in [(390,844),(1440,900)]:
  p=b.new_page(viewport={'width':w,'height':h},has_touch=w<500,is_mobile=w<500,service_workers='block')
  p.set_default_timeout(12000)
  errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  p.goto(f'http://127.0.0.1:{server.server_port}/')
  p.locator('input[name=name]').fill('QA Percusión');p.locator('select[name=instrument]').select_option('piano');p.get_by_role('button',name='Crear usuario').click()
  if p.locator('#pianoSoundWelcomeKeep').is_visible():p.locator('#pianoSoundWelcomeKeep').click()
  p.evaluate("""async x=>{
   const mix=PracticaEnsemble;window.hits=[];
   window.PracticaEnsemble={...mix,drum(...args){const result=mix.drum(...args);hits.push([args[1],args[6],!!result]);return result}};
   await PracticaEditorWorkspace.open({xml:x,onSave:async v=>{window.saved=v.xml}});
  }""",xml)
  d=p.locator('.pse-piano-dialog[open]');d.wait_for()
  d.locator('.pse-track-pick').filter(has_text='Batería').click()
  panel=d.locator('.pse-local-panel[open]')
  assert 'Solo reproducción' in panel.inner_text()
  assert panel.get_by_label('Escuchar en solitario').is_visible()
  panel.get_by_role('button',name='Cerrar',exact=True).click()
  play=d.locator('.pse-transport-play')
  play.click()
  try:p.wait_for_function('hits.length>=4')
  finally:print(w,p.evaluate('hits'),d.locator('.pse-message').text_content(),errors)
  assert p.evaluate('hits')==[[n,'drums',True] for n in (36,38,36,38)]
  d.get_by_role('button',name='Detener reproducción',exact=True).click()
  d.get_by_role('button',name='Silenciar Batería',exact=True).click()
  play.click();p.wait_for_timeout(900)
  assert p.evaluate('hits.length')==4 and not errors
  d.get_by_role('button',name='Detener reproducción',exact=True).click()
  d.locator('.pse-header .pse-primary').click();p.wait_for_function('!!window.saved')
  assert p.evaluate("new DOMParser().parseFromString(saved,'application/xml').querySelectorAll('unpitched').length")==4
  print('PASS percussion playback, mute, save',w);p.close()
 b.close()
server.shutdown()
