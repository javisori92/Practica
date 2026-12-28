"""Selection-only undo never consumes the musical history; real pointer gestures."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys
base=Path(sys.argv[2]).resolve();backup=base.parent.parent/'practica165'/'dist'
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
 def translate_path(self,path):
  current=Path(super().translate_path(path));relative=current.relative_to(base)
  return str(current if current.exists() else backup/relative)
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
attrs='<attributes><divisions>16</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
def note(p,o=4,staff=1,voice=1):return f'<note><pitch><step>{p}</step><octave>{o}</octave></pitch><duration>16</duration><voice>{voice}</voice><type>quarter</type><staff>{staff}</staff></note>'
xml='<score-partwise version="4.0"><work><work-title>QA selection</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'+''.join(f'<measure number="{i}">'+(attrs if i==1 else '')+''.join(note(n) for n in 'CEGA')+'<backup><duration>64</duration></backup>'+''.join(note(n,3,2,5) for n in 'CEGA')+'</measure>' for i in range(1,3))+'</part></score-partwise>'
def start(p):
 p.goto(f'http://127.0.0.1:{server.server_port}/');p.set_default_timeout(12000)
 p.locator('input[name=name]').fill('QA selection');p.locator('select[name=instrument]').select_option('piano');p.get_by_role('button',name='Crear usuario').click()
 if p.locator('#pianoSoundWelcomeKeep').is_visible():p.locator('#pianoSoundWelcomeKeep').click()
 p.wait_for_function('window.PracticaEditorWorkspace&&window.PracticaVoiceTrack')
def click(p,loc,touch):
 loc.scroll_into_view_if_needed()
 if touch:loc.tap()
 else:loc.click()
def blank(p,loc,container,touch):
 loc.scroll_into_view_if_needed();box=loc.bounding_box();r=container.bounding_box()
 # x inside a note's time, y well above/below note at nearby unused pitch row.
 x=box['x']+box['width']/2;y=box['y']+box['height']*2.35
 if y>r['y']+r['height']-12:y=box['y']-box['height']*2.35
 assert r['y']+30<y<r['y']+r['height'],(box,r,y)
 if touch:p.touchscreen.tap(x,y)
 else:p.mouse.click(x,y)
def modes(p,select,add,touch,grid=None):
 def state(b):return b.get_attribute('aria-pressed')
 def bg(b):return b.evaluate('x=>[getComputedStyle(x).backgroundColor,getComputedStyle(x).color]')
 def check(selecting,adding):
  assert state(select)==str(selecting).lower() and state(add)==str(adding).lower(),(state(select),state(add))
  if grid:
   c=grid.get_attribute('class') or ''
   assert ('pse-roll-select-active' in c)==selecting and ('pse-roll-add-active' in c)==adding,c
 click(p,select,touch);check(True,False);pressed=bg(select)
 click(p,select,touch);check(False,False);assert bg(select)!=pressed,(pressed,bg(select))
 click(p,add,touch);check(False,True);pressed=bg(add)
 click(p,add,touch);check(False,False);assert bg(add)!=pressed,(pressed,bg(add))
 click(p,select,touch);check(True,False)
 click(p,add,touch);check(False,True)
 click(p,select,touch);check(True,False)
 click(p,select,touch);check(False,False)
 print('PASS mode visual/ARIA',touch,flush=True)
def normal(p,touch):
 p.evaluate('x=>PracticaEditorWorkspace.open({xml:x,onSave:async v=>{window.qaSaved=v}})',xml)
 d=p.locator('.pse-piano-dialog[open]');d.wait_for();g=d.locator('.pse-piano-grid')
 def bar(v):return g.locator(f'[data-measure="0"][data-hand="1"][data-pitch="{v}"]')
 def picked():return g.locator('[data-note][aria-pressed=true]').evaluate_all('xs=>xs.map(e=>Number(e.dataset.pitch)).sort((a,b)=>a-b)')
 u=d.get_by_role('button',name='Deshacer',exact=True);r=d.get_by_role('button',name='Rehacer',exact=True)
 toggle=d.locator('.pse-multi-toggle');modes(p,toggle,d.locator('.pse-roll-add-toggle'),touch,g);p.evaluate("()=>document.documentElement.dataset.appearance='dark'");modes(p,toggle,d.locator('.pse-roll-add-toggle'),touch,g);p.evaluate("()=>document.documentElement.dataset.appearance='light'");click(p,toggle,touch)
 for b in (bar(60),bar(64)):
  if b.get_attribute('aria-pressed')!='true':click(p,b,touch)
 assert picked()==[60,64] and not u.is_enabled(),picked()
 blank(p,bar(60),g,touch);assert picked()==[] and u.is_enabled()
 click(p,u,touch);assert picked()==[60,64] and not u.is_enabled() and r.is_enabled()
 click(p,r,touch);assert picked()==[]
 click(p,toggle,touch)
 click(p,bar(60),touch);g.focus();p.keyboard.press('ArrowUp');bar(61).wait_for()
 toggle=d.locator('.pse-multi-toggle');click(p,toggle,touch)
 for b in (bar(61),bar(64)):
  if b.get_attribute('aria-pressed')!='true':click(p,b,touch)
 assert picked()==[61,64],picked()
 click(p,toggle,touch);assert picked()==[61,64]
 blank(p,bar(61),g,touch);assert picked()==[],picked()
 assert u.is_enabled()
 click(p,u,touch);assert picked()==[61,64] and bar(61).count()==1,picked()
 assert r.is_enabled();click(p,r,touch);assert picked()==[] and bar(61).count()==1
 click(p,u,touch);assert picked()==[61,64]
 # Clicking another note when selection mode is off replaces retained set.
 click(p,bar(67),touch);assert picked()==[67],picked()
 click(p,u,touch);assert picked()==[61,64]
 # The next undo is musical and must still undo original semitone change.
 click(p,u,touch);assert bar(60).count()==1 and bar(61).count()==0
 print('PASS normal',touch,flush=True)
def arcade(p,touch):
 p.evaluate('x=>PracticaVoiceTrack.open({xml:x,startCustom:true,keepOpenAfterSave:true,onSave:async v=>{window.qaSaved=v}})',xml)
 d=p.locator('.as-dialog[open]');d.wait_for();g=d.locator('.as-roll')
 def bars():return g.locator('.as-note.as-arc')
 def ids():return bars().evaluate_all('xs=>xs.map(e=>e.dataset.uid)')
 def picked():return g.locator('.as-note.as-arc.as-picked').evaluate_all('xs=>xs.map(e=>e.dataset.uid).sort()')
 u=d.get_by_role('button',name='Deshacer',exact=True);r=d.get_by_role('button',name='Rehacer',exact=True)
 before=bars().first.inner_text()
 toggle=d.get_by_role('button',name='Seleccionar varias notas',exact=True);modes(p,toggle,d.get_by_role('button',name='Añadir nota',exact=True),touch);p.evaluate("()=>document.documentElement.dataset.appearance='dark'");modes(p,toggle,d.get_by_role('button',name='Añadir nota',exact=True),touch);p.evaluate("()=>document.documentElement.dataset.appearance='light'");click(p,toggle,touch)
 for b in (bars().nth(0),bars().nth(1)):
  if 'as-picked' not in b.get_attribute('class'):click(p,b,touch)
 original=sorted(ids()[:2]);assert picked()==original and not u.is_enabled()
 blank(p,bars().first,g,touch);assert picked()==[] and u.is_enabled()
 click(p,u,touch);assert picked()==original and not u.is_enabled() and r.is_enabled()
 click(p,r,touch);assert picked()==[]
 click(p,toggle,touch)
 click(p,bars().first,touch);g.focus();p.keyboard.press('ArrowUp');assert bars().first.inner_text()!=before
 changed=bars().first.inner_text();toggle=d.get_by_role('button',name='Seleccionar varias notas',exact=True)
 click(p,toggle,touch)
 for b in (bars().nth(0),bars().nth(1)):
  if 'as-picked' not in b.get_attribute('class'):click(p,b,touch)
 wanted=sorted(ids()[:2]);assert picked()==wanted,picked()
 click(p,toggle,touch);assert picked()==wanted
 blank(p,bars().first,g,touch);assert picked()==[],picked()
 click(p,u,touch);assert picked()==wanted and bars().first.inner_text()==changed
 click(p,r,touch);assert picked()==[] and bars().first.inner_text()==changed
 click(p,u,touch);assert picked()==wanted
 click(p,bars().nth(2),touch);assert picked()==[ids()[2]],picked()
 click(p,u,touch);assert picked()==wanted
 click(p,u,touch);assert bars().first.inner_text()==before
 print('PASS Arcade',touch,flush=True)
with sync_playwright() as pw:
 b=pw.webkit.launch() if len(sys.argv)>3 and sys.argv[3]=='webkit' else pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for touch in (False,True):
  for test in (normal,arcade):
   p=b.new_page(viewport={'width':390,'height':844} if touch else {'width':1440,'height':900},has_touch=touch,is_mobile=touch,service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
   start(p);test(p,touch);assert not errors,errors;p.close()
 b.close()
server.shutdown()
