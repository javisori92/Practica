"""Desktop toolbar placement, pitch row contrast, drag label and R shortcut."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys
base=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
def note(p,d=4):return f'<note><pitch><step>{p}</step><octave>4</octave></pitch><duration>{d}</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>'
attrs='<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>'
xml='<score-partwise version="4.0"><work><work-title>QA Repeat</work-title></work><part-list><score-part id="P1"><part-name>Flute</part-name><score-instrument id="I1"><instrument-name>Flute</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>74</midi-program></midi-instrument></score-part></part-list><part id="P1">'+''.join(f'<measure number="{i}">'+(attrs if i==1 else '')+note('C')+'<forward><duration>8</duration></forward>'+note('G')+'</measure>' for i in range(1,9))+'</part></score-partwise>'
def luminance(rgb):
 import re
 a=list(map(int,re.findall(r'\d+',rgb)[:3]));return sum(x*y for x,y in zip(a,(.2126,.7152,.0722)))
def start(page):
 page.goto(f'http://127.0.0.1:{server.server_port}/');page.set_default_timeout(12000)
 page.locator('input[name=name]').fill('QA Desktop');page.locator('select[name=instrument]').select_option('piano');page.get_by_role('button',name='Crear usuario').click()
 if page.locator('#pianoSoundWelcomeKeep').is_visible():page.locator('#pianoSoundWelcomeKeep').click()
 page.wait_for_function('window.PracticaEditorWorkspace&&window.PracticaVoiceTrack')
def normal(page):
 page.evaluate('x=>PracticaEditorWorkspace.open({xml:x,onSave:async()=>{}})',xml)
 d=page.locator('.pse-piano-dialog[open]');d.wait_for();g=d.locator('.pse-piano-grid')
 # Desktop dock starts just after the active track, not at right edge.
 row=d.locator('.pse-lower-head');pos=row.evaluate("e=>{const a=e.querySelector('strong').getBoundingClientRect(),b=e.querySelector('.pse-workspace-dock').getBoundingClientRect(),r=e.getBoundingClientRect();return [a.right,b.left,b.right,r.right]}")
 assert abs(pos[0]-pos[1])<20 and pos[2]<pos[3]-100,pos
 for mode in ('light','dark'):
  page.evaluate("m=>document.documentElement.dataset.appearance=m",mode);page.wait_for_timeout(70)
  colors=g.evaluate("e=>['60','61'].map(p=>getComputedStyle(e.querySelector('[data-pitch-row=\"'+p+'\"]')).fill)")
  assert luminance(colors[0])>luminance(colors[1]),(mode,colors)
 # Existing C is a one-beat note followed by two beats of silence.
 page.evaluate("()=>document.documentElement.dataset.appearance='dark'")
 n=g.locator('[data-measure="0"][data-pitch="60"]').first;n.scroll_into_view_if_needed();n.click()
 old=n.locator('[data-roll-label]').text_content();rect=n.locator('[data-roll-bar]').bounding_box()
 x=rect['x']+rect['width']/2;y=rect['y']+rect['height']/2
 page.mouse.move(x,y);page.mouse.down();page.mouse.move(x,y-(rect['height']+2),steps=8)
 preview=n.locator('[data-roll-label]').text_content()
 assert old!=preview and preview=='Do♯4',(old,preview)
 # Cancel restores the original label and note before any XML edit.
 g.evaluate("e=>e.dispatchEvent(new PointerEvent('pointercancel',{bubbles:true,pointerId:1,pointerType:'mouse'}))");page.mouse.up()
 assert g.locator('[data-measure="0"][data-pitch="60"] [data-roll-label]').first.text_content()==old
 # Repeat the selection immediately after its release; keep the rest of the measure intact.
 n=g.locator('[data-measure="0"][data-pitch="60"]').first;n.click();page.keyboard.press('r')
 assert g.locator('[data-measure="0"][data-pitch="60"]').count()==2
 page.keyboard.press('Escape');page.keyboard.press('r')
 assert g.locator('[data-measure="0"][data-pitch="60"]').count()==3
 # Source G at pulse 4 is still there; repeat into occupied region is refused.
 page.keyboard.press('r');assert g.locator('[data-measure="0"][data-pitch="60"]').count()==3 and g.locator('[data-measure="0"][data-pitch="67"]').count()==1
 page.screenshot(path='/tmp/p176-desktop-normal.png')
 print('PASS normal desktop placement, both palettes, live drag/cancel, R selection + last inserted + collision',flush=True)
def arcade(page):
 page.evaluate('x=>PracticaVoiceTrack.open({xml:x,startCustom:true,keepOpenAfterSave:true,onSave:async()=>{}})',xml)
 d=page.locator('.as-dialog[open]');d.wait_for();roll=d.locator('.as-roll')
 pos=d.locator('.as-roll-controls').evaluate("e=>{const a=e.querySelector('.as-lower-head').getBoundingClientRect(),b=e.querySelector('.as-tools').getBoundingClientRect(),r=e.getBoundingClientRect();return [a.right,b.left,b.right,r.right]}")
 assert abs(pos[0]-pos[1])<20 and pos[2]<pos[3]-100,pos
 for mode in ('light','dark'):
  page.evaluate("m=>document.documentElement.dataset.appearance=m",mode);page.wait_for_timeout(70)
  colors=roll.evaluate("e=>[getComputedStyle(e.querySelector('.as-grid-canvas')).backgroundColor,getComputedStyle(e.querySelector('.as-roll-pitch-stripe')).backgroundColor]")
  assert luminance(colors[0])>luminance(colors[1]),(mode,colors)
 n=d.locator('.as-note.as-arc').filter(has_text='Do4').first;n.scroll_into_view_if_needed();n.click()
 uid=n.get_attribute('data-uid');old=n.inner_text();r=n.bounding_box()
 page.mouse.move(r['x']+r['width']/2,r['y']+r['height']/2);page.mouse.down();page.mouse.move(r['x']+r['width']/2,r['y']+r['height']/2-(r['height']+3),steps=8)
 selected=d.locator('.as-note[data-uid="'+uid+'"]');assert old!=selected.inner_text() and selected.inner_text()=='Do♯4',(old,selected.inner_text())
 assert selected.locator('.as-resize').count()==1
 page.mouse.move(r['x']+r['width']/2,r['y']+r['height']/2,steps=6);assert selected.inner_text()==old
 page.mouse.up()
 n=d.locator('.as-note[data-uid="'+uid+'"]');n.click();before=d.locator('.as-note.as-arc').count();page.keyboard.press('r');page.wait_for_timeout(150)
 assert d.locator('.as-note.as-arc').count()>=before+1,(before,d.locator('.as-note.as-arc').count())
 page.screenshot(path='/tmp/p176-desktop-arcade.png')
 print('PASS Arcade placement, palettes, live label including drag reversal, R',flush=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for test in (normal,arcade):
  p=b.new_page(viewport={'width':1440,'height':900},service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  start(p);test(p);assert not errors,errors;p.close()
 b.close()
server.shutdown()
