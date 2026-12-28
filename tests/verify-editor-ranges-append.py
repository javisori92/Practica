"""Desktop measure range handles, drag selection, retained note selection and append controls."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys,xml.etree.ElementTree as ET
base=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
def note(p,d=4):return f'<note><pitch><step>{p}</step><octave>4</octave></pitch><duration>{d}</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>'
attrs='<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>'
xml='<score-partwise version="4.0"><work><work-title>QA Range</work-title></work><part-list><score-part id="P1"><part-name>Flute</part-name><score-instrument id="I1"><instrument-name>Flute</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>74</midi-program></midi-instrument></score-part></part-list><part id="P1">'+''.join(f'<measure number="{i}">'+(attrs if i==1 else '')+note('C')+'<forward><duration>8</duration></forward>'+note('G')+'</measure>' for i in range(1,9))+'</part></score-partwise>'
def center(loc):
 r=loc.bounding_box();assert r,loc;return r['x']+r['width']/2,r['y']+r['height']/2
def drag(page,a,z):
 x,y=center(a);x2,y2=center(z)
 page.mouse.move(x,y);page.mouse.down();page.mouse.move(x2,y,steps=12);page.mouse.up();page.wait_for_timeout(300)
def start(page):
 page.goto(f'http://127.0.0.1:{server.server_port}/');page.set_default_timeout(12000)
 page.locator('input[name=name]').fill('QA Desktop');page.locator('select[name=instrument]').select_option('piano');page.get_by_role('button',name='Crear usuario').click()
 if page.locator('#pianoSoundWelcomeKeep').is_visible():page.locator('#pianoSoundWelcomeKeep').click()
 page.wait_for_function('window.PracticaEditorWorkspace&&window.PracticaVoiceTrack')
def normal(page):
 page.evaluate('x=>PracticaEditorWorkspace.open({xml:x,onSave:async v=>{window.qaSaved=v}})',xml)
 d=page.locator('.pse-piano-dialog[open]');d.wait_for();g=d.locator('.pse-piano-grid')
 top=lambda i:d.locator('.pse-track-ruler [data-column="'+str(i)+'"]')
 low=lambda i:g.locator('.pse-roll-ruler [data-measure-jump="'+str(i)+'"]')
 label=lambda:d.locator('.pse-direct-measure-label').inner_text()
 low(2).click();page.wait_for_timeout(300);assert label()=='C. 3',label()
 assert d.locator('.pse-measure-range-band').count()==2
 drag(page,g.locator('.pse-roll-ruler [data-measure-handle="right"]'),low(4))
 assert label()=='C. 3–5',label()
 drag(page,d.locator('.pse-track-ruler [data-measure-handle="left"]'),top(1))
 assert label()=='C. 2–5',label()
 drag(page,top(0),top(3));assert label()=='C. 1–4',label()
 # The upper row drag selects a full range rather than changing the current track.
 reg=lambda i:d.locator('.pse-track-region[data-column="'+str(i)+'"]').first
 drag(page,reg(2),reg(5));assert label()=='C. 3–6',label()
 assert g.locator('[data-measure-range-shade]').count()==1
 page.screenshot(path='/tmp/p176-range-normal.png')
 d.get_by_role('button',name='Deseleccionar compases',exact=True).click()
 # Retain two selected notes when the selection tool is turned off.
 sel=d.get_by_role('button',name='Seleccionar varias notas')
 sel.click()
 a=g.locator('[data-measure="0"][data-pitch="60"]').first;z=g.locator('[data-measure="0"][data-pitch="67"]').first
 a.scroll_into_view_if_needed();a.click();z.click()
 assert g.locator('[data-note][aria-pressed=true]').count()==2
 sel.click();assert sel.get_attribute('aria-pressed')=='false'
 assert g.locator('[data-note][aria-pressed=true]').count()==2
 # Blank, visible row/timing cell deselects.
 r=g.bounding_box();page.mouse.click(r['x']+r['width']*.52,r['y']+r['height']*.75)
 assert g.locator('[data-note][aria-pressed=true]').count()==0
 # Native cursor hands and edges.
 a=g.locator('[data-measure="0"][data-pitch="60"]').first;a.scroll_into_view_if_needed()
 rect=a.locator('[data-roll-bar]');x,y=center(rect);page.mouse.move(x,y)
 assert rect.evaluate('e=>getComputedStyle(e).cursor')=='grab'
 page.mouse.down();assert rect.evaluate('e=>getComputedStyle(e).cursor')=='grabbing'
 page.mouse.up();assert not g.evaluate("e=>e.classList.contains('pse-note-grabbing')")
 assert a.locator('[data-resize]').first.evaluate('e=>getComputedStyle(e).cursor')=='ew-resize'
 # Append panel at end, plus one then three.
 g.evaluate('e=>e.scrollLeft=e.scrollWidth-e.clientWidth');page.wait_for_timeout(150)
 plus=g.get_by_role('button',name='Añadir un compás al final')
 plus.click();page.wait_for_function("document.querySelector('.pse-piano-grid').dataset.totalMeasures==='9'")
 g.evaluate('e=>e.scrollLeft=e.scrollWidth-e.clientWidth');page.wait_for_timeout(150)
 g.get_by_role('button',name='Añadir varios compases al final').click()
 panel=page.get_by_role('dialog',name='Añadir compases al final')
 panel.get_by_role('spinbutton',name='Número de compases que añadir').fill('3')
 panel.get_by_role('button',name='Añadir',exact=True).click()
 page.wait_for_function("document.querySelector('.pse-piano-grid').dataset.totalMeasures==='12'")
 d.locator('.pse-primary[aria-label^="Guardar"]').click();page.wait_for_function("window.qaSaved?.xml")
 assert len(ET.fromstring(page.evaluate('window.qaSaved.xml')).findall('part/measure'))==12
 print('PASS normal four range gestures, retained selection, cursors, append 1+3',flush=True)
def arcade(page):
 page.evaluate('x=>PracticaVoiceTrack.open({xml:x,startCustom:true,keepOpenAfterSave:true,onSave:async()=>{}})',xml)
 d=page.locator('.as-dialog[open]');d.wait_for();roll=d.locator('.as-roll')
 top=lambda i:d.locator('.as-ruler-lane').get_by_role('button',name='Compás '+str(i+1),exact=True)
 # measure ruler has a persistent selected band with visible handles.
 top(2).click();page.wait_for_timeout(300)
 assert d.locator('.as-measure-range-band').count()==2
 drag(page,d.locator('.as-ruler-lane [data-measure-handle="right"]'),top(4))
 selected=d.locator('.as-ruler-lane .as-measure.as-selected');assert selected.count()==3,selected.count()
 # Lower ruler uses the same range; left handle extends it backwards.
 low=roll.locator('.as-roll-measure-number').nth(1)
 drag(page,roll.locator('.as-roll-numbers [data-measure-handle="left"]'),low)
 assert d.locator('.as-ruler-lane .as-measure.as-selected').count()==4
 drag(page,top(0),top(3));assert d.locator('.as-ruler-lane .as-measure.as-selected').count()==4
 page.screenshot(path='/tmp/p176-range-arcade.png')
 # Clear range and use explicit multi-select.
 sel=d.get_by_role('button',name='Seleccionar varias notas')
 sel.click()
 n=d.locator('.as-note.as-arc').first;z=d.locator('.as-note.as-arc').nth(1)
 n.click();z.click()
 assert d.locator('.as-note.as-picked').count()==2
 sel.click();assert sel.get_attribute('aria-pressed')=='false' and d.locator('.as-note.as-picked').count()==2
 r=roll.bounding_box();page.mouse.click(r['x']+r['width']*.62,r['y']+r['height']*.70)
 assert d.locator('.as-note.as-picked').count()==0
 n=d.locator('.as-note.as-arc').first;n.scroll_into_view_if_needed();x,y=center(n);page.mouse.move(x,y)
 assert n.evaluate('e=>getComputedStyle(e).cursor')=='grab'
 page.mouse.down();assert n.evaluate('e=>getComputedStyle(e).cursor')=='grabbing';page.mouse.up()
 assert not roll.evaluate("e=>e.classList.contains('as-note-grabbing')")
 print('PASS Arcade shared range and handles, retained notes, grab cursor',flush=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for test in (normal,arcade):
  p=b.new_page(viewport={'width':1440,'height':900},service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  start(p);test(p);assert not errors,errors;p.close()
 b.close()
server.shutdown()
