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
 '<measure number="1">'+attrs+fwd(16)+note('C',4,32,1,1,'half')+note('E',4,32,1,1,'half').replace('<note>','<note><chord/>')+fwd(16)+backup(64)+note('G',3,64,5,2,'whole')+'</measure>',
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

 # A same-pitch unrelated note in the destination is protected: independent
 # voice must never silently double the written attack.
 conflict=p.evaluate("""x=>{const a=PulsoPianoEditor,s=a.parse(x),m=s.measure(1);m.node.innerHTML='<note><pitch><step>C</step><octave>4</octave></pitch><duration>16</duration><voice>1</voice><type>quarter</type><staff>1</staff></note><forward><duration>48</duration></forward>';const s2=a.parse(a.serialize(s)),start=s2.measure(0),n=start.notes.find(n=>n.midi===60);return a.crossBarResizePlan(a.makeTimeline(s2),start,n,2,'right',176)?.error;}""",xml)
 assert conflict and 'altura' in conflict,conflict
 print('PASS chord tone collision with unrelated same pitch refused',flush=True)
 p.evaluate('x=>PracticaEditorWorkspace.open({xml:x,onSave:async v=>{window.qaSaved=v}})',xml)
 d=p.locator('.pse-piano-dialog[open]');d.wait_for();g=d.locator('.pse-piano-grid')
 def drag(bar,beats,edge=False):
  bar.scroll_into_view_if_needed();box=bar.locator('[data-resize="right"]' if edge else '[data-roll-bar]').bounding_box();w=float(bar.locator('[data-roll-bar]').get_attribute('width'));px=(w+1.2)/2;x=box['x']+box['width']/2;y=box['y']+box['height']/2
  p.mouse.move(x,y);p.mouse.down();p.mouse.move(x+px*beats,y,steps=14);p.mouse.up()
 def inspect():
  p.evaluate('window.qaSaved=null')
  d.locator('.pse-header > .pse-primary').click();p.wait_for_function('window.qaSaved?.xml')
  return p.evaluate("""()=>{const a=PulsoPianoEditor,s=a.parse(window.qaSaved.xml);return {events:s.measures.flatMap(m=>m.notes.filter(n=>!n.rest).map(n=>[m.index,n.midi,n.at/m.div,n.duration/m.div,n.ties.sort(),n.voice,n.group.members.length])),play:a.draftPlayback(s).notes.filter(n=>[60,64].includes(n.midi)).map(n=>[n.midi,n.beat,n.end])}}""")
 c=g.locator('[data-measure="0"][data-pitch="60"]');c.click();drag(c,2,True)
 r=inspect();assert [60,1,5] in r['play'] and [64,1,3] in r['play'],r
 c1=next(n for n in r['events'] if n[0]==0 and n[1]==60);e1=next(n for n in r['events'] if n[0]==0 and n[1]==64)
 assert c1[5]!=e1[5] and c1[4]==['start'] and e1[4]==[],r
 print('PASS native single chord tone right-edge extension: independent voice, original other pitch unchanged, one attack',flush=True)
 d.get_by_role('button',name='Deshacer',exact=True).click()
 # A single tone crossing a barline when moved should not relocate siblings.
 c=g.locator('[data-measure="0"][data-pitch="60"]');c.click();drag(c,2)
 r=inspect();assert [60,3,5] in r['play'] and [64,1,3] in r['play'],r
 print('PASS native single tone move across barline, preserved other chord member',flush=True)
 d.get_by_role('button',name='Deshacer',exact=True).click()
 d.locator('.pse-multi-toggle').click()
 c=g.locator('[data-measure="0"][data-pitch="60"]');e=g.locator('[data-measure="0"][data-pitch="64"]')
 for picked in (c,e):
  if picked.get_attribute('aria-pressed')!='true':picked.click()
 assert g.locator('[data-note][aria-pressed=true]').count()==2
 drag(c,2,True)
 r=inspect();assert [60,1,5] in r['play'] and [64,1,5] in r['play'],r
 assert len([n for n in r['events'] if n[1] in (60,64) and n[6]==2 and n[4]])>=4,r
 assert g.locator('[data-note][data-pitch="60"]').count()==1 and g.locator('[data-note][data-pitch="64"]').count()==1
 print('PASS selected full chord right-edge extension with shared voice/stem group and one attack per pitch',flush=True)
 d.get_by_role('button',name='Deshacer',exact=True).click()
 # Undo clears previous selection only if the editor restores a single note.
 if d.locator('.pse-multi-toggle').get_attribute('aria-pressed')!='true':d.locator('.pse-multi-toggle').click()
 c=g.locator('[data-measure="0"][data-pitch="60"]');e=g.locator('[data-measure="0"][data-pitch="64"]')
 for picked in (c,e):
  if picked.get_attribute('aria-pressed')!='true':picked.click()
 drag(c,2)
 r=inspect();assert [60,3,5] in r['play'] and [64,3,5] in r['play'],r
 assert len([n for n in r['events'] if n[1] in (60,64) and n[6]==2 and n[4]])==4,r
 print('PASS selected full chord movement across barline maintains simultaneous voices and ties',flush=True)
 assert not errors,errors
 b.close()
server.shutdown()
