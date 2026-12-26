"""Simulated reliable/uncertain detector events, actual editor UI and local storage. No microphone audio is recorded."""
import sys
from playwright.sync_api import sync_playwright
url=sys.argv[1]
with sync_playwright() as pw:
 b=pw.webkit.launch()
 for w,h in [(390,844),(1024,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1300,is_mobile=w<600)
  pg.set_default_timeout(16000);errors=[];pg.on('pageerror',lambda e: errors.append(str(e)));pg.on('dialog',lambda d:d.accept())
  pg.goto(url,wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA acústica');pg.locator('select[name=instrument]').select_option('clarinet');pg.get_by_role('button',name='Crear usuario').click();pg.locator('#scoreFilesOpen').wait_for()
  pg.evaluate("""()=>{window.qaMic=null;window.qaStops=0;window.PulsoAudio={...window.PulsoAudio,createMic:options=>{qaMic=options;return {start:async()=>true,stop:()=>{qaStops++}}}}}""")
  pg.locator('#scoreFilesOpen').click();pg.locator('#scoreFilesNew').click();pg.locator('#scoreFilesName').fill('Melodía QA');pg.locator('#scoreFilesBpm').fill('95');pg.locator('#scoreFilesMeasures').fill('2');pg.get_by_role('button',name='Crear y editar').click();pg.locator('.pse-piano-dialog[open]').wait_for()
  pg.get_by_role('button',name='● Grabar',exact=True).click();r=pg.locator('.pse-record-dialog[open]');r.wait_for();assert r.get_by_role('combobox',name='Entrada').input_value()=='mic';assert r.get_by_role('combobox',name='Mano a grabar').count()==0
  r.get_by_role('spinbutton',name='Tempo de grabación · negra/min').fill('240');r.get_by_role('button',name='● Comenzar grabación').click();pg.wait_for_function("qaMic!==null")
  # The detector receives a pre-count-in attack that must be ignored.
  pg.evaluate("()=>{const t=qaMic.audioContext.currentTime;qaMic.onNoteOn(58,t,{freshAttack:true});qaMic.onNoteOff(58,t+.02,{evidence:'acoustic'})}")
  pg.wait_for_function("document.querySelector('.pse-record-pulse')?.textContent.includes('Grabando')")
  pg.evaluate("""async()=>{const q=qaMic,t=q.audioContext.currentTime; q.onNoteOn(60,t,{freshAttack:true});await new Promise(r=>setTimeout(r,190));q.onNoteOff(60,t+.19,{evidence:'acoustic'});await new Promise(r=>setTimeout(r,60));q.onNoteOn(62,t+.25,{changedPitch:true});await new Promise(r=>setTimeout(r,175));q.onNoteOff(62,t+.425,{evidence:'acoustic'});await new Promise(r=>setTimeout(r,80));q.onNoteOn(64,t+.505,{freshAttack:true});q.onNoteOff(64,t+.55,{evidence:'unknown'});await new Promise(r=>setTimeout(r,60));}""")
  r.get_by_role('button',name='■ Terminar toma').click();assert '2 notas registradas' in r.locator('.pse-message').inner_text();assert '1 con final incierto' in r.locator('.pse-message').inner_text();r.get_by_role('button',name='Incorporar toma').click();r.wait_for(state='detached');assert pg.evaluate('qaStops')>=1
  assert '2 notas' in pg.locator('.pse-piano-dialog[open] .pse-message').inner_text()
  pg.locator('.pse-piano-dialog[open] .pse-primary').click();pg.locator('#scoreMetadataSave').wait_for();pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(state='visible',timeout=45000)
  data=pg.evaluate("JSON.parse(localStorage.getItem('pulso.v1.pieces'))[0]");assert data['bpm']==95,data['bpm'];track=data['tracks'][0];assert [n['midi'] for n in track['notes']]==[62,64],[n['midi'] for n in track['notes']];assert track['transpose']==-2;assert len(data['tracks'])==1
  assert not errors,errors;print('PASS',w,h,'simulated mic, count-in excluded, two observed notes, uncertain omitted, transposition, saved written tempo',flush=True);pg.close()
 b.close()
