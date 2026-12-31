"""Same-staff exact chords: native engraving, post-resize regroup, protected imported voices."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys
base=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.webkit.launch() if sys.argv[1]=='webkit' else pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 p=b.new_page(viewport={'width':1440,'height':900},service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(f'http://127.0.0.1:{server.server_port}/');p.set_default_timeout(12000)
 p.locator('input[name=name]').fill('QA Chords');p.locator('select[name=instrument]').select_option('piano');p.get_by_role('button',name='Crear usuario').click()
 if p.locator('#pianoSoundWelcomeKeep').is_visible():p.locator('#pianoSoundWelcomeKeep').click()
 p.wait_for_function("typeof window.PracticaEditorReady==='function'")
 p.evaluate("window.PracticaEditorReady()")
 p.wait_for_function('window.PracticaEditorWorkspace&&window.PulsoPianoEditor')
 p.evaluate("""async ()=>{
 const a=PulsoPianoEditor;
 let s=a.parse(PracticaScoreFiles.blankPiano({measures:5,title:'Prueba'}));
 for(const [m,midi,dur,v] of [[0,60,1,'1'],[0,67,1,'1'],[1,64,2,'1'],[1,72,1,'2'],[2,62,1,'1']]){
  a.addNote(s.measure(m),{staff:1,voice:v,midi,duration:dur*s.measure(m).div,onset:0});s=a.parse(a.serialize(s));
 }
 a.assignVoices(s.measure(1),1);
 const ss=a.parse(a.serialize(s));if(ss.measure(1).notes.find(x=>x.midi===72).voice!=='1')throw Error('voice');
 a.flipStems(s,[s.measure(0).notes[0]]);
 if(s.measure(0).notes.some(x=>!x.node.querySelector('stem')))throw Error('stem');
 window.qa=await PracticaEditorWorkspace.open({xml:a.serialize(ss),initialStaff:1,onSave:async v=>{window.qaSaved=v}});
 }""")
 d=p.locator('.pse-piano-dialog[open]');d.wait_for()
 def bar(m,n):return d.locator(f'.pse-piano-grid [data-measure="{m}"][data-pitch="{n}"]')
 def read(m):
  return p.evaluate("""m=>PulsoPianoEditor.parse(qa.snapshot().xml).measure(m).notes.filter(e=>!e.rest).map(e=>[e.midi,e.staff,PulsoPianoEditor.barHand(e),e.at,e.voice,!!e.node.querySelector('time-modification')])""",m)
 bar(0,60).click()
 d.locator('.pse-left-hand').click()
 assert read(0)[0][:3]==[60,1,2],read(0)
 r=bar(0,60).locator('[data-roll-bar]').bounding_box()
 x=r['x']+r['width']/2;y=r['y']+r['height']/2
 p.mouse.move(x,y);p.mouse.down();p.mouse.move(x+r['width']+1.2,y,steps=10);p.mouse.up()
 print('moved',read(0),errors)
 assert all((k[3]>0)==(k[0]==60) for k in read(0)),read(0)
 bar(2,62).scroll_into_view_if_needed();bar(2,62).click();d.locator('.pse-divide').click()
 p.get_by_text('Dividir la barra en 3 notas iguales',exact=True).click()
 print('tuplets',read(2),errors)
 assert len(read(2))==3 and all(k[5] for k in read(2)) and not errors
 b.close()
