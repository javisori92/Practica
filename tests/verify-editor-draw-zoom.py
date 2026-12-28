"""Mouse pencil drag, wheel/trackpad zoom and touch note-insertion regression.
Usage: python verify-editor-draw-zoom.py CHROMIUM COMPLETE_DIST
Safari gesture events are simulated; no physical trackpad claims.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,math,sys
base=Path(sys.argv[2]).resolve()
class Handler(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
s=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(base)));threading.Thread(target=s.serve_forever,daemon=True).start()
def note(p,d=4):return f'<note><pitch><step>{p}</step><octave>4</octave></pitch><duration>{d}</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>'
attrs='<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>'
score='<score-partwise version="4.0"><work><work-title>Draw QA original</work-title></work><part-list><score-part id="P1"><part-name>Flute</part-name><score-instrument id="I1"><instrument-name>Flute</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>74</midi-program></midi-instrument></score-part></part-list><part id="P1">'+''.join(f'<measure number="{i}">'+(attrs if i==1 else '')+note('C')+'<forward><duration>8</duration></forward>'+note('G')+'</measure>' for i in range(1,9))+'</part></score-partwise>'
def mouse_draw(page,a,z,y):
 page.mouse.move(a,y);page.mouse.down();page.mouse.move(z,y,steps=8)
def gesture(page,selector,x,y,scale):
 page.locator(selector).evaluate("""(el,o)=>{for(const [type,scale] of [['gesturestart',1],['gesturechange',o.scale],['gestureend',o.scale]]){let e=new Event(type,{bubbles:true,cancelable:true});Object.defineProperties(e,{scale:{value:scale},clientX:{value:o.x},clientY:{value:o.y}});el.dispatchEvent(e)}}""",{'x':x,'y':y,'scale':scale})
def start(page):
 page.goto(f'http://127.0.0.1:{s.server_port}/');page.set_default_timeout(12000)
 page.locator('input[name=name]').fill('QA Layout');page.locator('select[name=instrument]').select_option('piano');page.get_by_role('button',name='Crear usuario').click();page.wait_for_timeout(500)
 if page.locator('#pianoSoundWelcomeKeep').is_visible():page.locator('#pianoSoundWelcomeKeep').click()
 page.wait_for_function('window.PracticaEditorWorkspace&&window.PracticaVoiceTrack')
def normal(page,mobile):
 page.evaluate('''x=>{window.saved=null;PracticaEditorWorkspace.open({xml:x,onSave:async v=>{window.saved=v}})}''',score)
 d=page.locator('.pse-piano-dialog[open]');d.wait_for();g=d.locator('.pse-piano-grid')
 d.get_by_role('button',name='Añadir nota',exact=True).click()
 first=g.locator('[data-measure="0"][data-pitch="60"] [data-roll-bar]').first;first.scroll_into_view_if_needed();page.wait_for_timeout(200)
 pos=lambda:g.evaluate("""e=>{let v=e.querySelector('.pse-roll-timeline'),r=v.getBoundingClientRect(),a=v.querySelector('[data-measure-line="0"]'),z=v.querySelector('[data-measure-line="1"]'),k=v.querySelector('[data-pitch="60"] [data-roll-bar]'),n=k.getBoundingClientRect();return {x:r.x+Number(a.getAttribute('x1')),step:(Number(z.getAttribute('x1'))-Number(a.getAttribute('x1')))/4,y:n.y+n.height/2,scroll:e.scrollLeft,top:e.scrollTop,row:n.height}}""")
 a=pos();count=lambda:g.locator('[data-note][data-measure="0"]').count()
 before=count();print('normal start',mobile,a,before,flush=True)
 x=a['x']+1.05*a['step'];z=a['x']+2.99*a['step'];y=a['y']
 if mobile:
  page.touchscreen.tap(x,y);assert count()==before+1,(before,count())
 else:
  mouse_draw(page,x,z,y);assert g.locator('[data-draw-preview]').count()==1
  ghost=g.locator('[data-draw-preview]').get_attribute('width');assert float(ghost)>a['step']*1.4
  page.mouse.up();assert count()==before+1,(count(),before,d.locator('.pse-message').inner_text())
  notes=g.locator('[data-note][data-measure="0"] [data-roll-bar]').evaluate_all('es=>es.map(e=>[+e.getAttribute("x"),+e.getAttribute("width")])');print('normal inserted',notes,flush=True)
  assert any(abs(v[1]-2*a['step'])<3 for v in notes),notes
 d.get_by_role('button',name='Deshacer',exact=True).click();assert count()==before
 if not mobile:
  page.mouse.click(x,y);assert count()==before+1
  d.get_by_role('button',name='Deshacer',exact=True).click();assert count()==before
  mouse_draw(page,x,z,y);assert g.locator('[data-draw-preview]').count()==1
  g.evaluate("e=>e.dispatchEvent(new PointerEvent('pointercancel',{bubbles:true,pointerId:1,pointerType:'mouse'}))")
  page.mouse.up();assert count()==before and g.locator('[data-draw-preview]').count()==0
  # reverse drag, same duration, then undo
  mouse_draw(page,a['x']+2.75*a['step'],a['x']+1.01*a['step'],y);page.mouse.up();assert count()==before+1
  d.get_by_role('button',name='Deshacer',exact=True).click();assert count()==before
  # Draw across the occupied end note; it must stay untouched and clip.
  mouse_draw(page,a['x']+1.05*a['step'],a['x']+3.75*a['step'],y);page.mouse.up()
  assert count()==before+1
  ns=g.locator('[data-note][data-measure="0"] [data-roll-bar]').evaluate_all('es=>es.map(e=>[+e.getAttribute("x"),+e.getAttribute("width")])')
  assert any(abs(v[0]-3*a['step'])<1 and abs(v[1]-a['step'])<3 for v in ns),ns
  d.get_by_role('button',name='Deshacer',exact=True).click();assert count()==before
  a=pos();x=a['x']+1.25*a['step'];d.locator('.pse-zoom-axis select').evaluate("e=>{e.value='time';e.dispatchEvent(new Event('change'))}");page.mouse.move(x,y);page.keyboard.down('Control');page.mouse.wheel(0,-100);page.keyboard.up('Control');page.wait_for_timeout(200);b=pos();assert b['step']>a['step'],(a,b)
  page.keyboard.down('Shift');page.mouse.wheel(0,-100);page.keyboard.up('Shift');page.wait_for_timeout(150);c=pos();assert c['row']>b['row'] and abs(c['step']-b['step'])<1,(b,c)
  gesture(page,'.pse-piano-grid',x,y,.78);page.wait_for_timeout(120);dpos=pos();assert dpos['step']<c['step'],(c,dpos);print('normal wheel/gesture',a,b,c,dpos,flush=True)
def arcade(page,mobile):
 page.evaluate('''x=>{window.saved=null;PracticaVoiceTrack.open({xml:x,startCustom:true,keepOpenAfterSave:true,onSave:async v=>{window.saved=v}})}''',score)
 d=page.locator('.as-dialog');d.wait_for();roll=d.locator('.as-roll')
 d.get_by_role('button',name='Añadir nota').click()
 # New custom melody may initially be empty. Use blank grid pitch approximately middle.
 roll.evaluate('e=>{e.scrollLeft=0;e.scrollTop=0;}');page.wait_for_timeout(150)
 def pos():return roll.evaluate("""e=>{let g=e.querySelector('.as-grid-canvas'),r=g.getBoundingClientRect(),v=e.getBoundingClientRect();return {x:r.x,step:parseFloat(g.style.getPropertyValue('--as-beat')),row:parseFloat(g.style.getPropertyValue('--as-row')),y:Math.max(v.y+80,r.y+80),scroll:e.scrollLeft,top:e.scrollTop}}""")
 a=pos();count=lambda:d.locator('.as-note.as-arc').count();before=count();print('arcade start',mobile,a,before,flush=True)
 x=a['x']+1.05*a['step'];z=a['x']+2.75*a['step'];y=a['y']
 if mobile:
  page.touchscreen.tap(x,y);assert count()==before+1,(count(),before)
 else:
  mouse_draw(page,x,z,y);assert not d.locator('.as-draw-preview').evaluate('e=>e.hidden')
  page.mouse.up();assert count()==before+1,(count(),before,d.locator('.as-status').inner_text())
  notes=d.locator('.as-note.as-arc').evaluate_all('es=>es.map(e=>[e.style.left,e.style.width,e.getAttribute("aria-label")])');print('arcade inserted',notes,flush=True)
  assert any(abs(float(v[1][:-2])-1.75*a['step'])<3 for v in notes),notes
 d.get_by_role('button',name='Deshacer',exact=True).click();assert count()==before
 if not mobile:
  page.mouse.click(x,y);assert count()==before+1
  d.get_by_role('button',name='Deshacer',exact=True).click();assert count()==before
  mouse_draw(page,x,z,y);assert not d.locator('.as-draw-preview').evaluate('e=>e.hidden')
  roll.evaluate("e=>e.dispatchEvent(new PointerEvent('pointercancel',{bubbles:true,pointerId:1,pointerType:'mouse'}))")
  page.mouse.up();assert count()==before and d.locator('.as-draw-preview').evaluate('e=>e.hidden')
  mouse_draw(page,a['x']+2.75*a['step'],a['x']+1.05*a['step'],y);page.mouse.up();assert count()==before+1
  d.get_by_role('button',name='Deshacer',exact=True).click();assert count()==before
  # Draw across the next occupied note; monophonic melody protects it.
  mouse_draw(page,a['x']+1.05*a['step'],a['x']+3.75*a['step'],y);page.mouse.up();assert count()==before+1
  ns=d.locator('.as-note.as-arc').evaluate_all('es=>es.map(e=>[parseFloat(e.style.left),parseFloat(e.style.width)])')
  assert any(abs(v[0]-3*a['step'])<1 and abs(v[1]-a['step'])<3 for v in ns),ns
  assert any(abs(v[0]-a['step'])<1 and abs(v[1]-2*a['step'])<3 for v in ns),ns
  d.get_by_role('button',name='Deshacer',exact=True).click();assert count()==before
  a=pos();page.mouse.move(a['x']+a['step']*1.25,y);page.keyboard.down('Control');page.mouse.wheel(0,-100);page.keyboard.up('Control');page.wait_for_timeout(160);b=pos();assert b['step']>a['step'],(a,b)
  page.keyboard.down('Shift');page.mouse.wheel(0,-100);page.keyboard.up('Shift');page.wait_for_timeout(150);c=pos();assert c['row']>b['row'] and abs(c['step']-b['step'])<1,(b,c)
  gesture(page,'.as-roll',x,y,.78);page.wait_for_timeout(120);dd=pos();assert dd['step']<c['step'],(c,dd);print('arcade wheel/gesture',a,b,c,dd,flush=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for name,test in [('normal',normal),('arcade',arcade)]:
  for mobile in [False,True]:
   page=b.new_page(viewport={'width':390 if mobile else 1440,'height':844 if mobile else 900},has_touch=mobile,is_mobile=mobile,service_workers='block');errors=[];page.on('pageerror',lambda e:errors.append(str(e)));start(page);test(page,mobile);assert not errors,errors;print('PASS',name,mobile,flush=True);page.close()
 b.close()
