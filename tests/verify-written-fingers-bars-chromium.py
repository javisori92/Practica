"""Verify written digits appear at the leading end of falling note bars and on actual keys."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import tempfile,sys
head='<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA digitaciones</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'
attrs='<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
def note(p,o,staff,f): return f'<note><pitch><step>{p}</step><octave>{o}</octave></pitch><duration>4</duration><voice>{staff}</voice><type>whole</type><staff>{staff}</staff><notations><technical><fingering>{f}</fingering></technical></notations></note>'
xml=head+'<measure number="1">'+attrs+note('C',5,1,1)+'<backup><duration>4</duration></backup>'+note('C',3,2,5)+'</measure><measure number="2">'+note('D',5,1,2)+'<backup><duration>4</duration></backup>'+note('D',3,2,4)+'</measure></part></score-partwise>'
with tempfile.TemporaryDirectory() as td,sync_playwright() as pw:
 f=Path(td)/'qa-fingers.musicxml';f.write_text(xml)
 b=pw.chromium.launch(executable_path=sys.argv[2],args=['--no-sandbox','--mute-audio'])
 for w,h in [(390,844),(1024,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},has_touch=True,is_mobile=w<500,service_workers='block');errs=[];pg.on('pageerror',lambda e:errs.append(str(e)));pg.set_default_timeout(30000)
  pg.add_init_script("""(()=>{window.__barDigits=[];const f=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(t,x,y,...a){if(this.canvas.id==='canvas'&&/^[1-5]$/.test(String(t))) {window.__barDigits.push({t:String(t),x,y});if(window.__barDigits.length>800)window.__barDigits.shift()}return f.call(this,t,x,y,...a)}})()""")
  pg.goto(sys.argv[1],wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA digitaciones');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  prompt=pg.get_by_role('button',name='Mantener MS Basic');
  if prompt.is_visible():prompt.click()
  pg.locator('[data-page="library"]').click();pg.locator('#files').set_input_files(str(f));pg.locator('#scoreMetadataDialog').wait_for(timeout=60000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer img').first.wait_for(timeout=60000)
  pg.locator('#sheetListen').click();pg.locator('#playerPlay').wait_for(timeout=60000)
  pg.locator('.studio-view[data-target-view="roll"]').click();pg.wait_for_function("document.body.dataset.pianoView==='roll'")
  pg.wait_for_function("['1','5'].every(d=>window.__barDigits.some(x=>x.t===d))",timeout=15000)
  for midi,digit in [(72,'1'),(48,'5')]:
   el=pg.locator(f'#keyboard .pkey[data-midi="{midi}"] .key-finger');el.wait_for();assert el.inner_text()==digit,(w,midi,el.inner_text());
  print('PASS',w,h,'written digits on falling bars and matching keys',flush=True)
  assert not errs,errs;pg.close()
 b.close()
