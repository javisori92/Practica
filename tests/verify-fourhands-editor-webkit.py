"""Synthetic MIDI events through actual four-hand editor UI; no input from a physical keyboard."""
import sys
from playwright.sync_api import sync_playwright
url=sys.argv[1]
with sync_playwright() as pw:
 b=pw.webkit.launch()
 for w,h in [(390,844),(1024,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1300,is_mobile=w<600)
  pg.set_default_timeout(22000);errors=[];pg.on('pageerror',lambda e: errors.append(str(e)));pg.on('dialog',lambda d:d.accept())
  pg.goto(url,wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA cuatro manos');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click();pg.locator('#scoreFilesOpen').wait_for()
  pg.evaluate("""()=>{window.qaMIDI=null;window.qaStops=0;window.PianoMIDI={...window.PianoMIDI,supported:()=>true,listInputs:async()=>[{id:'fake',name:'Teclado de pruebas'}],createInput:options=>{qaMIDI=options;return {start:async()=>true,stop:()=>{qaStops++}}}}}""")
  pg.locator('#scoreFilesOpen').click();pg.locator('#scoreFilesNew').click();pg.locator('#scoreFilesLayout').select_option('four');pg.locator('#scoreFilesName').fill('Dúo QA');pg.locator('#scoreFilesBpm').fill('95');pg.locator('#scoreFilesMeter').select_option('3/4');pg.locator('#scoreFilesMeasures').fill('2');pg.get_by_role('button',name='Crear y editar').click();wrapper=pg.locator('.pse-four-hands[open]');wrapper.wait_for()
  def record(hand,midi):
   pg.get_by_role('button',name='● Grabar',exact=True).click();r=pg.locator('.pse-record-dialog[open]');r.wait_for();r.get_by_role('combobox',name='Mano a grabar').select_option(str(hand));r.get_by_role('spinbutton',name='Tempo de grabación · negra/min').fill('240');r.get_by_role('button',name='Conectar MIDI').click();pg.wait_for_function("!document.querySelector('.pse-record-dialog button.pse-primary').disabled");r.get_by_role('button',name='● Comenzar grabación').click();pg.wait_for_function("document.querySelector('.pse-record-pulse')?.textContent.includes('Grabando')")
   pg.evaluate("""async m=>{const q=qaMIDI,t=q.audioContext.currentTime;q.onNoteOn(m,t,'fake:'+m,90);await new Promise(r=>setTimeout(r,200));q.onNoteOff(m,t+.20,'fake:'+m);await new Promise(r=>setTimeout(r,50));}""",midi)
   r.get_by_role('button',name='■ Terminar toma').click();assert '1 notas registradas' in r.locator('.pse-message').inner_text();r.get_by_role('button',name='Incorporar toma').click();r.wait_for(state='detached')
  for label,notes in [('Primo',[60,45]),('Secondo',[72,36])]:
   wrapper.get_by_role('button',name='Editar '+label,exact=True).click();ed=pg.locator('.pse-piano-dialog[open]');ed.wait_for();assert label in ed.get_by_role('heading',level=2).inner_text();pg.locator('.pse-roll-advanced').evaluate('d=>d.open=true');pg.locator('.pse-roll-more',has_text='Cambios').click();assert ed.get_by_role('combobox',name='Compás desde aquí').is_disabled();assert ed.get_by_role('spinbutton',name='Tempo · pulsos/min').is_disabled();assert ed.get_by_role('spinbutton',name='Tempo · pulsos/min').input_value()=='95'
   record(1,notes[0]);record(2,notes[1]);ed.get_by_role('button',name='Guardar parte y volver').click();wrapper.wait_for();assert 'guardado en el borrador' in wrapper.locator('.pse-message').inner_text();assert pg.evaluate("localStorage.getItem('pulso.v1.pieces')") in (None,'[]')
  wrapper.get_by_role('button',name='Guardar en repertorio').click();pg.locator('#scoreMetadataSave').wait_for();pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(state='visible',timeout=45000)
  stored=pg.evaluate("JSON.parse(localStorage.getItem('pulso.v1.pieces'))[0]");assert stored['bpm']==95
  result=pg.evaluate("""async id=>{const d=await PulsoEngrave.original(id),xml=new TextDecoder().decode(d.bytes),m=PulsoPianoEditor.parseFourHands(xml);return {rows:m.rows.map(r=>({id:r.id,notes:r.score.measures.flatMap(m=>m.notes.filter(n=>!n.rest).map(n=>[n.staff,n.midi]))})),tempo:m.commonTempo}}""",stored['id']);assert result['rows']==[{'id':'P1','notes':[[1,60],[2,45]]},{'id':'P2','notes':[[1,72],[2,36]]}],result;assert result['tempo']==[[0,0,95]]
  pg.locator('#scanEditSaved').wait_for(state='visible');pg.locator('#scanEditSaved').click();wrapper.wait_for();wrapper.get_by_role('button',name='Editar Secondo',exact=True).click();pg.locator('.pse-piano-dialog[open]').wait_for();pg.locator('.pse-piano-dialog[open] .pse-close').click();wrapper.wait_for();wrapper.get_by_role('button',name='Cerrar',exact=True).click();assert pg.evaluate('qaStops')>=4
  assert not errors,errors;print('PASS',w,h,'two grand staves, four separate simulated MIDI takes, independent parts, common meter/tempo, complete save/reopen',flush=True);pg.close()
 b.close()
