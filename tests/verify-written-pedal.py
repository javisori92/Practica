"""Written sustain lane: actual MusicXML, pedal audition, gesture/undo/resize."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys,xml.etree.ElementTree as ET
base=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
def note(p,o,staff):return f'<note><pitch><step>{p}</step><octave>{o}</octave></pitch><duration>4</duration><voice>{staff}</voice><type>quarter</type><staff>{staff}</staff></note>'
attrs='<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
xml='<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'+''.join(f'<measure number="{i}">'+(attrs if i==1 else '')+note('C',4,1)+'<forward><duration>12</duration></forward><backup><duration>16</duration></backup>'+note('G',3,2)+'<forward><duration>12</duration></forward></measure>' for i in range(1,5))+'</part></score-partwise>'
def init(page):
 page.goto(f'http://127.0.0.1:{server.server_port}/');page.set_default_timeout(12000)
 page.locator('input[name=name]').fill('QA Pedal');page.locator('select[name=instrument]').select_option('piano');page.get_by_role('button',name='Crear usuario').click()
 if page.locator('#pianoSoundWelcomeKeep').is_visible():page.locator('#pianoSoundWelcomeKeep').click()
 page.wait_for_function('window.PracticaEditorWorkspace&&window.PulsoPianoEditor')
def core(page):
 result=page.evaluate("""xml=>{const a=PulsoPianoEditor,s=a.parse(xml),n=s.measures.flatMap(m=>m.notes.map(z=>[z.at,z.duration,z.midi,z.staff]));a.setWrittenPedal(s,.5,5);const x=a.parse(a.serialize(s)),p=a.writtenPedalSpans(x);if(p.length!==1||p[0].start!==.5||p[0].end!==5)throw Error('round trip');if(JSON.stringify(n)!==JSON.stringify(x.measures.flatMap(m=>m.notes.map(z=>[z.at,z.duration,z.midi,z.staff]))))throw Error('notes changed');const audio=a.draftPlayback(x);if(audio.notes.filter(n=>n.beat===0).some(n=>n.end!==5))throw Error('pedal not heard on both hands');let refused=false;try{a.setWrittenPedal(x,3,7)}catch{refused=true;}if(!refused)throw Error('overlap');a.setWrittenPedal(x,.5,6,p[0]);const y=a.parse(a.serialize(x)),q=a.writtenPedalSpans(y);if(q[0].end!==6)throw Error('resize');a.setWrittenPedal(y,0,null,q[0]);if(a.writtenPedalSpans(y).length)throw Error('delete');return a.serialize(x);}""",xml)
 assert len(ET.fromstring(result).findall('.//pedal'))==2
 adj=page.evaluate("""async xml=>{const a=PulsoPianoEditor,s=a.parse(xml);a.setWrittenPedal(s,2,4);a.setWrittenPedal(s,.5,2);const text=a.serialize(s),fresh=a.parse(text),spans=a.writtenPedalSpans(fresh);if(spans.length!==2||spans.some(z=>!z.editable))throw Error('adjacent pedal pair');const directions=[...fresh.doc.querySelectorAll('measure:first-child > direction')].map(e=>[e.querySelector('pedal').getAttribute('type'),Number(e.querySelector('offset')?.textContent||0)]);const duplicate=directions.filter(e=>e[1]===8).map(e=>e[0]).join();if(duplicate!=='stop,start')throw Error('release before press: '+duplicate);const imported=await PulsoImport.read(new File([text],'pedal.musicxml'));return {directions,keys:Object.keys(imported),imported};}""",xml)
 attacks=[n for t in adj['imported']['tracks'] for n in t.get('notes',[]) if n.get('beat')==0]
 assert len({n['sourceEventId'] for n in attacks})==2 and all(n.get('playback',{}).get('sustainUntil')==2 for n in attacks),attacks
 print('Adjacent pair release before press; app import sustains both hands to beat 2',flush=True)

 print('PASS MusicXML and both-hand release, cross-measure resizing, overlap rejected',flush=True)
def gui(page,viewport):
 page.evaluate("x=>{window.qa=PulsoPianoEditor.open({xml:x,onSave:async()=>{}})}",xml)
 d=page.locator('.pse-piano-dialog[open]');d.wait_for();grid=d.locator('.pse-piano-grid')
 lane=d.locator('.pse-pedal-lane');surface=lane.locator('.pse-pedal-surface');lane.wait_for()
 page.wait_for_timeout(300)
 # Lane visible at bottom even with high notes visible. Grid scroll not disturbed.
 info=grid.evaluate("e=>{const a=e.getBoundingClientRect(),b=e.querySelector('.pse-pedal-lane').getBoundingClientRect();return [a.bottom,b.bottom,b.height,e.scrollTop]}")
 print('lane geometry',viewport,info,flush=True)
 assert abs(info[0]-info[1])<20 and 20<=info[2]<=32,info
 grid.evaluate('e=>e.scrollLeft=0');page.wait_for_timeout(100)
 # Create one bar by drag, then resize and remove it.
 r=surface.bounding_box();y=r['y']+r['height']/2
 step=surface.evaluate("e=>+e.getAttribute('width')") # use exact ruler coordinate
 step=d.locator('.pse-roll-ruler [data-measure-jump="0"]').first.evaluate("e=>+e.getAttribute('width')")/4
 x=r['x']+step*.5
 if viewport['width']<600:
  cdp=page.context.new_cdp_session(page)
  cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
  for i in range(1,7):cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x+step*1.5*i/6,'y':y}]})
  cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
 else:
  page.mouse.move(x,y);page.mouse.down();page.mouse.move(x+step*1.5,y,steps=6);page.mouse.up()

 bar=lane.locator('[data-pedal-span]');assert bar.count()==1
 span=bar.get_attribute('data-pedal-span');print('span',span,flush=True);assert span=='0.5:2',span
 # Resize right edge by a fraction.
 b=bar.locator('[data-pedal-edge="right"]').bounding_box();page.mouse.move(b['x']+b['width']/2,b['y']+b['height']/2);page.mouse.down();page.mouse.move(b['x']+b['width']/2+step*.5,y,steps=8);page.mouse.up()
 span=bar.get_attribute('data-pedal-span');assert span=='0.5:2.5',span
 page.get_by_role('button',name='Eliminar pedal seleccionado').click();assert bar.count()==0
 page.get_by_role('button',name='Deshacer',exact=True).click();assert bar.count()==1
 # XML snapshot contains the authored start and stop.
 snap=page.evaluate("qa.snapshot().xml");assert len(ET.fromstring(snap).findall('.//pedal'))==2
 page.screenshot(path='/tmp/p177-pedal-'+str(viewport['width'])+'.png')
 print('PASS graphical pedal create, resize, delete and undo',viewport,flush=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for vp in ({'width':1440,'height':900},{'width':390,'height':844}):
  p=b.new_page(viewport=vp,service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  init(p)
  if vp['width']>1000:core(p)
  gui(p,vp);assert not errors,errors;p.close()
 b.close()
server.shutdown()
