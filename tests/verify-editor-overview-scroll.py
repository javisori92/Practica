"""Preserve multi-track scroll on measure selections and normal editor track handover."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys
base=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
def note(p,o):return f'<note><pitch><step>{p}</step><octave>{o}</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>'
attrs='<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>'
parts=''.join(f'<score-part id="P{i}"><part-name>Flute {i}</part-name><score-instrument id="I{i}"><instrument-name>Flute</instrument-name></score-instrument><midi-instrument id="I{i}"><midi-channel>{i if i<10 else i+1}</midi-channel><midi-program>74</midi-program></midi-instrument></score-part>' for i in range(1,11))
xml='<score-partwise version="4.0"><part-list>'+parts+'</part-list>'+''.join(f'<part id="P{i}">'+''.join(f'<measure number="{j}">'+(attrs if j==1 else '')+note('C',4)+'<forward><duration>8</duration></forward>'+note('G',4)+'</measure>' for j in range(1,49))+'</part>' for i in range(1,11))+'</score-partwise>'
def start(page):
 page.goto(f'http://127.0.0.1:{server.server_port}/');page.set_default_timeout(12000)
 page.locator('input[name=name]').fill('QA Tracks');page.locator('select[name=instrument]').select_option('piano');page.get_by_role('button',name='Crear usuario').click()
 if page.locator('#pianoSoundWelcomeKeep').is_visible():page.locator('#pianoSoundWelcomeKeep').click()
 page.wait_for_function('window.PracticaEditorWorkspace&&window.PracticaVoiceTrack')
def position(ov):return ov.evaluate("e=>[e.scrollLeft,e.scrollTop,e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight]")
def active(d,arc):return d.locator(('.as-track-pick' if arc else '.pse-track-pick')+'[aria-pressed="true"]').first.inner_text()
def mouse_or_touch(page,x,y,touch):
 if touch:page.touchscreen.tap(x,y)
 else:page.mouse.click(x,y)
def visible_measure(ov,arc,ruler):
 return ov.evaluate("""(e,o)=>{const a=e.getBoundingClientRect(),r=e.querySelector(o.arc?'.as-ruler':'.pse-track-ruler').getBoundingClientRect(),q=o.ruler?(o.arc?'.as-ruler-lane .as-measure':'.pse-track-ruler .pse-track-measure'):(o.arc?'.as-track-row:not(.as-ruler) .as-lane[data-row] .as-measure':'.pse-track-region');const candidates=[...e.querySelectorAll(q)].map(b=>{const x=b.getBoundingClientRect(),side=b.closest(o.arc?'.as-track-row':'.pse-track-row')?.querySelector(o.arc?'.as-track-pick':'.pse-track-pick');return {x:x.x+x.width/2,y:x.y+x.height/2,top:x.top,bottom:x.bottom,label:b.getAttribute('aria-label'),row:side?.innerText||'',column:b.dataset.column};}).filter(v=>v.x>a.left+205&&v.x<a.right-35&&v.y>a.top+4&&v.y<a.bottom-5&&(o.ruler||v.y>r.bottom+6));return candidates.sort((v,w)=>o.ruler?v.x-w.x:w.y-v.y||v.x-w.x)[0];}""",{'arc':arc,'ruler':ruler})
def test(page,arc,touch):
 if arc:page.evaluate("xml=>PracticaVoiceTrack.open({xml,startCustom:true,keepOpenAfterSave:true,onSave:async()=>{}})",xml)
 else:page.evaluate("xml=>PracticaEditorWorkspace.open({xml,onSave:async()=>{}})",xml)
 d=page.locator('.as-dialog[open]' if arc else '.pse-piano-dialog[open]');d.wait_for()
 ov=d.locator('.as-timeline' if arc else '.pse-track-timeline')
 ov.evaluate("e=>{e.scrollTop=e.scrollHeight-e.clientHeight-5;e.scrollLeft=Math.min(210,e.scrollWidth-e.clientWidth)}");page.wait_for_timeout(180)
 first=position(ov);assert first[0]>100 and first[1]>40,first
 target=visible_measure(ov,arc,False);assert target,target
 mouse_or_touch(page,target['x'],target['y'],touch);page.wait_for_timeout(300)
 # Normal remount may occur asynchronously when switching source part.
 page.wait_for_function("""o=>{const d=document.querySelector(o.arc?'.as-dialog[open]':'.pse-piano-dialog[open]');return !!d&&[...d.querySelectorAll(o.arc?'.as-track-pick[aria-pressed="true"]':'.pse-track-pick[aria-pressed="true"]')].some(b=>b.innerText===o.row);}""",arg={'arc':arc,'row':target['row']})
 page.wait_for_timeout(180)
 second=position(ov);print('after region',arc,touch,target,first,second,active(d,arc),flush=True)
 if '--baseline' not in sys.argv:assert abs(second[1]-first[1])<3 and abs(second[0]-first[0])<3,(first,second)
 # Ruler directly selects the full measure, while retaining this active track.
 ov.evaluate("e=>{e.scrollTop=e.scrollHeight-e.clientHeight-5;e.scrollLeft=Math.min(210,e.scrollWidth-e.clientWidth)}");page.wait_for_timeout(180)
 before=position(ov);a=active(d,arc);target=visible_measure(ov,arc,True);assert target,target
 mouse_or_touch(page,target['x'],target['y'],touch);page.wait_for_timeout(350)
 after=position(ov);selected=d.locator(('.as-ruler-lane ' if arc else '.pse-track-ruler ')+('[aria-pressed="true"].as-measure' if arc else '[aria-pressed="true"].pse-track-measure')).all_text_contents()
 sel=d.locator(('.as-ruler-lane .as-measure[aria-pressed="true"]' if arc else '.pse-track-ruler .pse-track-measure[aria-pressed="true"]')).evaluate_all("es=>es.map(e=>e.getAttribute('aria-label'))")
 print('after ruler',arc,touch,target,before,after,sel,flush=True)
 assert target['label'] in sel and active(d,arc)==a
 if '--baseline' not in sys.argv:assert abs(after[1]-before[1])<3 and abs(after[0]-before[0])<3,(before,after)
 print('PASS overview scroll/select',arc,touch,flush=True)
with sync_playwright() as pw:
 b=pw.webkit.launch() if '--webkit' in sys.argv else pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for vp,touch in [({'width':1180,'height':820},True),({'width':1440,'height':900},False)]:
  for arc in (False,True):
   p=b.new_page(viewport=vp,has_touch=touch,is_mobile=touch,service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
   start(p);test(p,arc,touch);assert not errors,errors;p.close()
 b.close()
server.shutdown()
