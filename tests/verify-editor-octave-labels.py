"""One device preference controls visual octave names; never transposes notes."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys
base=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
attrs='<attributes><divisions>16</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
xml='<score-partwise version="4.0"><work><work-title>Test octave labels</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1">'+attrs+'<note><pitch><step>C</step><octave>4</octave></pitch><duration>16</duration><voice>1</voice><type>quarter</type><staff>1</staff></note><forward><duration>48</duration></forward></measure></part></score-partwise>'
def boot(p):
 p.goto(f'http://127.0.0.1:{server.server_port}/');p.set_default_timeout(12000)
 if p.locator('input[name=name]').is_visible():
  p.locator('input[name=name]').fill('QA Octaves');p.locator('select[name=instrument]').select_option('piano');p.get_by_role('button',name='Crear usuario').click()
 if p.locator('#pianoSoundWelcomeKeep').is_visible():p.locator('#pianoSoundWelcomeKeep').click()
 p.wait_for_function('window.PracticaEditorWorkspace&&window.PracticaVoiceTrack')
def settings(p,expected,new,cancel=False):
 p.locator('#micSettingsOpen').click();p.locator('#settingsTab-reading').click()
 select=p.locator('#settingsOctaveNotation');assert select.input_value()==expected
 select.select_option(new)
 p.locator('#micSettingsClose' if cancel else '#micSettingsSave').click()
 p.wait_for_function("!document.getElementById('micSettingsDialog').open")
def normal(p,label):
 p.evaluate('x=>PracticaEditorWorkspace.open({xml:x,onSave:async v=>{window.qaSaved=v}})',xml)
 d=p.locator('.pse-piano-dialog[open]');d.wait_for();g=d.locator('.pse-piano-grid')
 bar=g.locator('[data-measure="0"][data-pitch="60"]');bar.scroll_into_view_if_needed()
 assert label in bar.get_attribute('aria-label')
 assert g.locator('[data-key-pitch="60"]').get_attribute('aria-label')=='Do central · '+label
 for theme in ['light','dark']:
  p.evaluate("t=>document.documentElement.dataset.appearance=t",theme)
  colors=g.evaluate("""e=>[60,72,61].map(n=>getComputedStyle(e.querySelector('[data-pitch-row="'+n+'"]')).fill)""")
  keys=g.evaluate("""e=>[60,72].map(n=>getComputedStyle(e.querySelector('[data-key-pitch="'+n+'"]')).fill)""")
  assert len(set(colors))==3 and keys[0]!=keys[1],(theme,colors,keys)
 d.locator('.pse-primary[aria-label^="Guardar"]').click();p.wait_for_function("window.qaSaved?.xml")
 saved=p.evaluate('()=>window.qaSaved.xml')
 assert '<octave>4</octave>' in saved and '<octave>3</octave>' not in saved
 assert p.evaluate("x=>PulsoPianoEditor.draftPlayback(PulsoPianoEditor.parse(x)).notes[0].midi",saved)==60
def arcade(p,label):
 p.evaluate('x=>PracticaVoiceTrack.open({xml:x,startCustom:true,keepOpenAfterSave:true,onSave:async()=>{}})',xml)
 d=p.locator('.as-dialog[open]');d.wait_for();roll=d.locator('.as-roll')
 key=d.locator('.as-middle-c');assert key.count()==1 and key.inner_text()==label
 assert d.locator('.as-note.as-arc').first.inner_text()==label
 assert key.get_attribute('aria-label')=='Do central · '+label
 for theme in ['light','dark']:
  p.evaluate("t=>document.documentElement.dataset.appearance=t",theme)
  colors=roll.evaluate("""e=>[getComputedStyle(e.querySelector('.as-grid-canvas')).backgroundColor,getComputedStyle(e.querySelector('.as-middle-c-row')).backgroundColor,getComputedStyle(e.querySelector('.as-roll-pitch-stripe:not(.as-middle-c-row)')).backgroundColor]""")
  assert len(set(colors))==3,(theme,colors)
  assert key.evaluate("e=>getComputedStyle(e).backgroundColor")!=d.locator('.as-key:not(.black):not(.as-middle-c)').first.evaluate("e=>getComputedStyle(e).backgroundColor")
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 c=b.new_context(viewport={'width':1440,'height':900},service_workers='block')
 p=c.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 boot(p)
 assert p.evaluate("()=>[PracticaPitchLabels.mode(),PulsoImport.midiName(60),PracticaPitchLabels.written(4),PracticaPitchLabels.name(69)]")==['franco-belgian','Do3',3,'La3']
 normal(p,'Do3');boot(p);arcade(p,'Do3');boot(p)
 settings(p,'franco-belgian','scientific',True);assert p.evaluate('PracticaPitchLabels.mode()')=='franco-belgian'
 settings(p,'franco-belgian','scientific');assert p.evaluate("()=>PulsoImport.midiName(60)")=='Do4'
 boot(p);assert p.evaluate('PracticaPitchLabels.mode()')=='scientific'
 normal(p,'Do4');boot(p);arcade(p,'Do4');boot(p)
 settings(p,'scientific','franco-belgian');assert p.evaluate("()=>PulsoImport.midiName(60)")=='Do3'
 assert not errors,errors
 print('PASS default Franco-Belgian, cancel, save/persistence, normal + Arcade labels and both themes, MIDI 60 preserved and MusicXML octave 4 unchanged')
 c.close();b.close()
server.shutdown()
