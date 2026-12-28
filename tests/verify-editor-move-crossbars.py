"""Cross-measure movement through native mouse input and synthetic original score."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys
base=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
attrs='<attributes><divisions>16</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
def note(p,o,d,v,s,typ='quarter'):
 return f'<note><pitch><step>{p}</step><octave>{o}</octave></pitch><duration>{d}</duration><voice>{v}</voice><type>{typ}</type><staff>{s}</staff></note>'
def fwd(t):return f'<forward><duration>{t}</duration></forward>' if t else ''
def backup(t):return f'<backup><duration>{t}</duration></backup>'
xml='<score-partwise version="4.0"><work><work-title>QA ties</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'+''.join([
 '<measure number="1">'+attrs+fwd(16)+note('C',4,32,1,1,'half')+note('E',4,16,1,1)+backup(64)+note('G',3,64,5,2,'whole')+'</measure>',
 '<measure number="2"><note><rest measure="yes"/><duration>64</duration><voice>1</voice><type>whole</type><staff>1</staff></note>'+backup(64)+note('A',3,64,5,2,'whole')+'</measure>',
 '<measure number="3">'+fwd(32)+note('D',4,16,1,1)+fwd(16)+'</measure>',
 '<measure number="4">'+fwd(64)+'</measure>'])+'</part></score-partwise>'
with sync_playwright() as pw:
 b=pw.webkit.launch() if sys.argv[1]=='webkit' else pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 p=b.new_page(viewport={'width':1440,'height':900},service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(f'http://127.0.0.1:{server.server_port}/');p.set_default_timeout(12000)
 p.locator('input[name=name]').fill('QA Ties');p.locator('select[name=instrument]').select_option('piano');p.get_by_role('button',name='Crear usuario').click()
 if p.locator('#pianoSoundWelcomeKeep').is_visible():p.locator('#pianoSoundWelcomeKeep').click()
 p.wait_for_function('window.PracticaEditorWorkspace&&window.PulsoPianoEditor')

 p.evaluate('x=>PracticaEditorWorkspace.open({xml:x,onSave:async v=>{window.qaSaved=v}})',xml)
 d=p.locator('.pse-piano-dialog[open]');d.wait_for();g=d.locator('.pse-piano-grid')
 def drag(bar,beats):
  bar.scroll_into_view_if_needed();box=bar.locator('[data-roll-bar]').bounding_box();w=float(bar.locator('[data-roll-bar]').get_attribute('width'));px=(w+1.2)/(2 if bar.get_attribute('data-pitch')=='60' else 1);x=box['x']+box['width']/2;y=box['y']+box['height']/2
  p.mouse.move(x,y);p.mouse.down();p.mouse.move(x+px*beats,y,steps=14);p.mouse.up()
 def inspect():
  p.evaluate('window.qaSaved=null')
  d.locator('.pse-header > .pse-primary').click();p.wait_for_function('window.qaSaved?.xml')
  return p.evaluate("""()=>{const a=PulsoPianoEditor,s=a.parse(window.qaSaved.xml);return {events:s.measures.flatMap(m=>m.notes.filter(n=>!n.rest).map(n=>[m.index,n.midi,n.at/m.div,n.duration/m.div,n.ties.sort()])),play:a.draftPlayback(s).notes.filter(n=>n.midi===60).map(n=>[n.beat,n.end])}}""")
 c=g.locator('[data-measure="0"][data-pitch="60"]');c.click()
 # The next measure contains a written full-measure rest, formerly made moving impossible.
 drag(c,3)
 r=inspect();assert [1,60,0,2,[]] in r['events'] and r['play']==[[4,6]],r
 d.get_by_role('button',name='Deshacer',exact=True).click()
 # Move a two-beat note onto the last beat, spans one quarter in each measure.
 # Its original end-adjacent E occupies that beat; remove it from this fixture first.
 e=g.locator('[data-measure="0"][data-pitch="64"]');e.click();p.keyboard.press('Delete')
 c=g.locator('[data-measure="0"][data-pitch="60"]');c.click();drag(c,2)
 r=inspect();assert [0,60,3,1,['start']] in r['events'] and [1,60,0,1,['stop']] in r['events'] and r['play']==[[3,5]],r
 print('PASS mouse move into written whole rest, and across barline creates a tie with one playback attack',flush=True)
 # Undo restores original C only; previous deletion separate transaction.
 d.get_by_role('button',name='Deshacer',exact=True).click();r=inspect();assert r['play']==[[1,3]],r
 d.get_by_role('button',name='Deshacer',exact=True).click()
 # Two selected notes move to next measure: one shares newly consumed rest.
 d.locator('.pse-multi-toggle').click()
 c=g.locator('[data-measure="0"][data-pitch="60"]');e=g.locator('[data-measure="0"][data-pitch="64"]');
 for picked in (c,e):
  if picked.get_attribute('aria-pressed')!='true':picked.click()
 assert g.locator('[data-note][aria-pressed=true]').count()==2
 drag(c,3)
 r=inspect();assert [1,60,0,2,[]] in r['events'] and [1,64,2,1,[]] in r['events'],r
 assert [0,55,0,4,[]] in r['events'] and [1,57,0,4,[]] in r['events'],r
 print('PASS selected group cross-measure movement, other voices unchanged',flush=True)
 # After group move the two bars remain selected; shift both three more
 # beats: the C spans a barline, E remains at the correct offset.
 c=g.locator('[data-measure="1"][data-pitch="60"]');e=g.locator('[data-measure="1"][data-pitch="64"]')
 assert c.get_attribute('aria-pressed')=='true' and e.get_attribute('aria-pressed')=='true'
 drag(c,3)
 r=inspect();assert [1,60,3,1,['start']] in r['events'] and [2,60,0,1,['stop']] in r['events'] and [2,64,1,1,[]] in r['events'] and r['play']==[[7,9]],r
 print('PASS selected group displacement through barline, split tied C and retain E offset',flush=True)
 assert not errors,errors
 # At 390 px the next measure is partly invisible. Keep actual mouse
 # stationary at edge and verify scrolling continues without mousemove.
 q=b.new_page(viewport={'width':390,'height':844},service_workers='block');q.set_default_timeout(12000)
 q.goto(f'http://127.0.0.1:{server.server_port}/')
 q.locator('input[name=name]').fill('QA edge');q.locator('select[name=instrument]').select_option('piano');q.get_by_role('button',name='Crear usuario').click()
 if q.locator('#pianoSoundWelcomeKeep').is_visible():q.locator('#pianoSoundWelcomeKeep').click()
 q.wait_for_function('window.PracticaEditorWorkspace&&window.PulsoPianoEditor')
 # Four empty measures after the first guarantee enough room.
 tail=''.join(f'<measure number="{i}">'+fwd(64)+'</measure>' for i in range(2,13))
 clean=xml[:xml.index('<measure number="1">')]+'<measure number="1">'+attrs+note('C',4,16,1,1)+fwd(48)+'</measure>'+tail+'</part></score-partwise>'
 q.evaluate('x=>PracticaEditorWorkspace.open({xml:x,onSave:async v=>{window.qaSaved=v}})',clean)
 nd=q.locator('.pse-piano-dialog[open]');ng=nd.locator('.pse-piano-grid')
 nc=ng.locator('[data-measure="0"][data-pitch="60"]');nc.scroll_into_view_if_needed();nc.click()
 rb=ng.bounding_box();nb=nc.locator('[data-roll-bar]').bounding_box()
 x=nb['x']+nb['width']/2;y=nb['y']+nb['height']/2
 before=ng.evaluate('e=>e.scrollLeft')
 q.mouse.move(x,y);q.mouse.down();q.mouse.move(rb['x']+rb['width']-8,y,steps=6)
 q.wait_for_timeout(650);after=ng.evaluate('e=>e.scrollLeft')
 assert after>before+120,(before,after)
 q.mouse.up();assert ng.locator('[data-note][data-pitch="60"]').count()==1
 nd.locator('.pse-header > .pse-primary').click();q.wait_for_function('window.qaSaved?.xml')
 actual=q.evaluate("""()=>{const a=PulsoPianoEditor;return a.draftPlayback(a.parse(window.qaSaved.xml)).notes.find(n=>n.midi===60).beat}""")
 assert actual>=4,actual
 print('PASS 390 px sustained edge drag autoscroll, note lands beyond initial viewport',flush=True)
 b.close()
server.shutdown()
