"""Use the published editor entry flow; MIDI transport is a synthetic Web MIDI port."""
from playwright.sync_api import sync_playwright
import sys,zipfile,xml.etree.ElementTree as ET
url=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8799/'
init="""window.qaPort=new EventTarget();Object.assign(qaPort,{id:'qa',name:'QA MIDI',state:'connected',connection:'closed',open:async()=>{qaPort.connection='open'},close:async()=>{qaPort.connection='closed'}});window.qaAccess=new EventTarget();qaAccess.inputs=new Map([['qa',qaPort]]);Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>qaAccess,configurable:true});window.qaMidi=(status,pitch,vel)=>{const e=new Event('midimessage');Object.defineProperty(e,'data',{value:[status,pitch,vel]});Object.defineProperty(e,'receivedTime',{value:performance.now()});qaPort.dispatchEvent(e)};"""
with sync_playwright() as p:
 b=p.webkit.launch(headless=True)
 for w,h in [(1366,768),(1024,768),(414,896),(896,414)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1300,is_mobile=w<1300)
  pg.add_init_script(init);errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.goto(url,wait_until='domcontentloaded')
  pg.locator('input[name=name]').fill('QA recorder');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('#scoreFilesOpen').click();pg.locator('#scoreFilesNew').click();pg.locator('#scoreFilesName').fill('QA grabación aislada');pg.locator('#scoreFilesMeter').select_option('2/4');pg.locator('#scoreFilesBpm').fill('95');pg.locator('#scoreFilesMeasures').fill('2');pg.get_by_role('button',name='Crear y editar').click()
  editor=pg.locator('.pse-piano-dialog[open]');editor.wait_for()
  rec=pg.locator('.pse-record-dialog[open]')
  def open_rec(source='midi',hand=1,bpm=50):
   editor.get_by_role('button',name='● Grabar').click();rec.wait_for()
   rec.get_by_label('Entrada').select_option(source);rec.get_by_label('Mano a grabar').select_option(str(hand));rec.get_by_label('Tempo de grabación · negra/min').fill(str(bpm));rec.get_by_label('Cuantizar a').select_option('sixteenth')
   if source=='midi':
    rec.get_by_role('button',name='Conectar MIDI').click();pg.wait_for_function("document.querySelector('.pse-record-dialog .pse-message').textContent.includes('QA MIDI')")
   rec.get_by_role('button',name='● Comenzar grabación').click()
   pg.wait_for_function("document.querySelector('.pse-record-pulse').textContent.startsWith('Entrada')")
  def wait_record():pg.wait_for_function("document.querySelector('.pse-record-pulse').textContent.startsWith('● Grabando')")
  def finish():
   rec.get_by_role('button',name='■ Terminar toma').click();rec.get_by_role('button',name='Incorporar toma').click();rec.wait_for(state='hidden')
  bars=lambda:pg.evaluate("""()=>[...document.querySelectorAll('.pse-piano-dialog [data-note][data-pitch]:not([data-pitch="rest"])')].map(e=>[+e.dataset.pitch,+e.dataset.hand,+e.dataset.measure,e.classList.contains('pse-roll-locked')]).sort((a,b)=>a[1]-b[1]||a[2]-b[2]||a[0]-b[0])""")
  if w==1366:
   open_rec();pg.evaluate("qaMidi(144,59,80);qaMidi(128,59,0)");wait_record()
   pg.evaluate("qaMidi(144,60,90)");pg.wait_for_timeout(590);pg.evaluate("qaMidi(128,60,0)");pg.wait_for_timeout(30);pg.evaluate("qaMidi(144,64,80)");pg.wait_for_timeout(560);pg.evaluate("qaMidi(128,64,0)");finish()
   assert bars()==[[60,1,0,False],[64,1,0,False]],bars()
   assert pg.evaluate("qaPort.connection")=='closed'
   # The second hand is recorded independently from the selected second bar.
   editor.get_by_label('Compás',exact=True).select_option('1')
   open_rec(hand=2,bpm=100);assert float(rec.get_by_label('Inicio de grabación').input_value())==2
   wait_record();pg.evaluate("qaMidi(144,48,70)");pg.wait_for_timeout(320);pg.evaluate("qaMidi(128,48,0)");finish()
   assert bars()==[[60,1,0,False],[64,1,0,False],[48,2,1,False]],bars()
   editor.get_by_role('button',name='Deshacer',exact=True).first.click();assert bars()==[[60,1,0,False],[64,1,0,False]]
   editor.get_by_role('button',name='Rehacer',exact=True).first.click();assert len(bars())==3
   assert editor.get_by_label('Tempo · pulsos/min').input_value()=='95'
   editor.locator('[data-note][data-pitch="48"]').press('ArrowUp');assert [49,2,1,False] in bars()
   # Disconnection discards incomplete recording and closes the input.
   open_rec(hand=2,bpm=120);wait_record();pg.evaluate("qaMidi(144,48,70);qaPort.state='disconnected';qaAccess.dispatchEvent(new Event('statechange'))")
   pg.wait_for_function("document.querySelector('.pse-record-dialog .pse-message').textContent.includes('desconectado')")
   rec.get_by_role('button',name='Cerrar',exact=True).click();assert len(bars())==3
   editor.get_by_text('Exportar partitura',exact=True).click()
   with pg.expect_download(timeout=60000) as dl:
    editor.get_by_role('button',name='MuseScore (.mscz)').click()
   download=dl.value
   with zipfile.ZipFile(download.path()) as archive:
    scorefile=next(n for n in archive.namelist() if n.endswith('.mscx'))
    parsed=ET.fromstring(archive.read(scorefile));pitches=[int(n.text) for n in parsed.findall('.//Note/pitch')]
    assert sorted(pitches)==[49,60,64],pitches
   print('Native MSCZ export validated: 3 exact pitches, ZIP .mscx',flush=True)
   editor.get_by_role('button',name='Guardar en repertorio').click();pg.locator('#scoreMetadataDialog').wait_for(state='visible',timeout=20000);pg.locator('#scoreMetadataSave').click();editor.wait_for(state='hidden',timeout=20000);pg.locator('#sheetViewer').wait_for(state='visible')
   assert 'QA grabación aislada' in pg.locator('#sheetTitle').inner_text()
   pg.locator('#sheetListen').click();pg.locator('#playerPlay').wait_for(timeout=20000);assert '95' in pg.locator('#playerTempo').inner_text()
   print('Saved MusicXML reopened in real player at 95 BPM',flush=True)
  else:
   open_rec('touch',1,120);wait_record()
   key=rec.locator('[data-midi="60"]');box=key.bounding_box();assert box and box['width']>=30,box
   geometry=pg.evaluate('''()=>{let r=document.querySelector('.pse-record-dialog'),k=r.querySelector('.pse-record-keyboard').getBoundingClientRect(),v=r.getBoundingClientRect();return {width:r.clientWidth,scroll:r.scrollWidth,key:[k.top,k.bottom],dialog:[v.top,v.bottom]}}''')
   assert geometry['scroll']<=geometry['width']+1 and geometry['dialog'][0]<=geometry['key'][0] and geometry['dialog'][1]+1>=geometry['key'][1],geometry
   pg.evaluate('''()=>{const k=document.querySelector('.pse-record-dialog [data-midi="60"]');k.dispatchEvent(new PointerEvent('pointerdown',{pointerId:45,pointerType:'touch',bubbles:true}));}''');pg.wait_for_timeout(240);pg.evaluate('''()=>{const k=document.querySelector('.pse-record-dialog [data-midi="60"]');k.dispatchEvent(new PointerEvent('pointerup',{pointerId:45,pointerType:'touch',bubbles:true}));}''');finish()
   assert bars()==[[60,1,0,False]],bars()
   open_rec('touch',2,120);wait_record();rec.get_by_role('button',name='Cancelar grabación').click();assert bars()==[[60,1,0,False]]
  assert not errors,errors
  print(w,h,'UI takes',bars(),'errors',errors,flush=True)
  pg.close()
 b.close()
