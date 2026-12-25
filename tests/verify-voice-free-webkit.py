"""Actual Práctica voice profile UI with explicitly simulated microphone callback times."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import tempfile,sys,json
url=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8801/'
mock="""()=>{window.qaVoice={stops:0,denied:false};const original=globalThis.PulsoAudio;original.createMic=function(config){qaVoice.config=config;return {start:async()=>{if(qaVoice.denied){qaVoice.denied=false;throw new Error('Permiso de micrófono denegado (QA)')};await config.audioContext.resume();qaVoice.started=config.audioContext.currentTime},stop:()=>qaVoice.stops++}};}"""
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as p:
 b=p.webkit.launch(headless=True)
 for w,h in [(414,896),(896,414),(1024,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=2,has_touch=True,is_mobile=True)
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.goto(url,wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA docente');pg.locator('select[name=instrument]').select_option('voice');pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('#windFreeOpen').wait_for(state='visible');pg.wait_for_function("typeof globalThis.PulsoAudio?.createMic==='function'");pg.evaluate(mock);pg.locator('#windFreeOpen').click();d=pg.locator('.wf-dialog[open]');d.wait_for()
  assert pg.locator('#pianoFreeOpen').is_hidden()
  assert 'canta' in pg.locator('#windFreeOpen').inner_text().lower()
  # Permission denial must leave the modal usable.
  pg.evaluate('qaVoice.denied=true');d.get_by_role('button',name='● Grabar nueva').click();pg.wait_for_function("document.querySelector('.wf-status').textContent.includes('denegado')",timeout=5000)
  d.get_by_role('button',name='● Grabar nueva').click();pg.wait_for_function("document.querySelector('.wf-status').textContent.includes('Grabando')")
  active=pg.evaluate("""()=>{const d=document.querySelector('.wf-dialog'),c=d.querySelector('.wf-canvas-wrap'),a=c.getBoundingClientRect(),r=d.getBoundingClientRect();return [a.top,a.bottom,r.top,r.bottom,d.clientWidth,d.scrollWidth]}""")
  assert active[0]>=active[2]-1 and active[1]<=active[3]+1 and active[5]<=active[4]+1,active
  pg.evaluate("""()=>{const c=qaVoice.config,t=c.audioContext.currentTime;c.onNoteOn(60,t);c.onReading({midi:60,cents:9,confidence:.95,at:t+.04});c.onReading({midi:60,cents:-8,confidence:.96,at:t+.12});c.onNoteOff(60,t+.23,{evidence:'acoustic',reason:'silence'});c.onNoteOn(64,t+.39);c.onReading({midi:64,cents:11,confidence:.95,at:t+.43});c.onReading({midi:64,cents:10,confidence:.95,at:t+.55});}""")
  pg.wait_for_timeout(740);d.get_by_role('button',name='■ Detener').click()
  d.get_by_label('Título de la grabación').fill('QA voz aislada');d.get_by_label('Subtítulo',exact=True).fill('Ejercicio de oído');d.get_by_label('Autor o compositor',exact=True).fill('QA autor');d.get_by_label('Intérprete',exact=True).fill('QA docente');d.get_by_role('button',name='Guardar',exact=True).click()
  size=pg.evaluate("""()=>{const d=document.querySelector('.wf-dialog'),c=d.querySelector('canvas'),r=c.getBoundingClientRect();return [d.clientWidth,d.scrollWidth,r.width,r.height]}""")
  assert size[1]<=size[0]+1 and size[2]>200,size
  with pg.expect_download(timeout=10000) as dl:d.get_by_role('button',name='Exportar archivo').click()
  download=dl.value;assert download.suggested_filename.endswith('.record')
  record=json.loads(Path(download.path()).read_text())
  assert record['instrument']=='voice' and record['transpose']==0 and record['subtitle']=='Ejercicio de oído' and record['author']=='QA autor' and record['performer']=='QA docente',record
  assert [n['midi'] for n in record['notes']]==[60,64] and record['notes'][1]['evidence']=='unknown' and len(record['trace'])==4 and 'audio' not in record,record
  assert record['notes'][1]['start']-record['notes'][0]['end']>.15
  assert record['timeUnit']=='seconds' and record['durationMs']==record['duration']*1000 and all(n['startMs']==n['start']*1000 and n['endMs']==n['end']*1000 for n in record['notes']) and all(f['tMs']==f['t']*1000 for f in record['trace'])
  # The student may sing the same melodic class in a different octave.
  assert not d.get_by_label('Octava exacta').is_checked()
  d.get_by_role('button',name='Practicar imitación').click()
  pg.wait_for_function("document.querySelector('.wf-status').textContent.includes('Prepárate')")
  pg.evaluate("""r=>{const c=qaVoice.config,base=qaVoice.started+3;for(const n of r.notes){const on=base+n.start,end=base+n.end,m=n.midi+12;
  setTimeout(()=>c.onNoteOn(m,on),Math.max(0,(on-c.audioContext.currentTime)*1000));
  for(const f of r.trace.filter(x=>x.t>=n.start&&x.t<=n.end)){const t=base+f.t;setTimeout(()=>c.onReading({midi:m,cents:3,confidence:.95,at:t}),Math.max(0,(t-c.audioContext.currentTime)*1000));}
  setTimeout(()=>c.onNoteOff(m,end,{evidence:'acoustic',reason:'silence'}),Math.max(0,(end-c.audioContext.currentTime)*1000));}}""",record)
  pg.wait_for_function("document.querySelector('.wf-result').textContent.includes('1000 / 1000')",timeout=12000)
  assert 'Afinación: 100%' in d.locator('.wf-result').inner_text()
  # Teacher corrections are saved through the existing note editor.
  pick=d.get_by_label('Seleccionar nota registrada');pick.select_option('n2');d.get_by_label('Nota escrita').select_option('65');d.get_by_role('button',name='Aplicar corrección').click();d.get_by_role('button',name='Guardar',exact=True).click()
  assert 'Fa4' in pick.locator('option[value="n2"]').inner_text()
  assert 'final no fiable' in pick.locator('option[value="n2"]').inner_text()
  d.get_by_label('Confirmar también el final detectado').check();d.get_by_role('button',name='Aplicar corrección').click();d.get_by_role('button',name='Guardar',exact=True).click()
  assert 'final no fiable' not in pick.locator('option[value="n2"]').inner_text()
  assert pg.evaluate('qaVoice.stops')>=3
  print(w,h,'layout',size,'voice trace',len(record['trace']),'result perfect', 'no audio',flush=True)
  if w==414:
   dest=Path(tmp)/'teacher.record';dest.write_text(json.dumps(record))
   pupil=b.new_page(viewport={'width':414,'height':896},device_scale_factor=2,has_touch=True,is_mobile=True)
   pupil.goto(url,wait_until='domcontentloaded');pupil.locator('input[name=name]').fill('QA alumno');pupil.locator('select[name=instrument]').select_option('voice');pupil.get_by_role('button',name='Crear usuario').click();pupil.locator('#windFreeOpen').click()
   pupil.locator('.wf-dialog input[type=file]').set_input_files(dest);pupil.wait_for_function("document.querySelector('.wf-status').textContent.includes('Archivo importado')")
   assert pupil.locator('.wf-dialog').get_by_label('Intérprete',exact=True).input_value()=='QA docente'
   pupil.locator('.wf-dialog').get_by_role('button',name='Guardar',exact=True).click()
   pupil.reload(wait_until='domcontentloaded');pupil.locator('#windFreeOpen').click();pupil.locator('.wf-dialog').get_by_label('Grabaciones guardadas').select_option(record['id'])
   assert pupil.locator('.wf-dialog').get_by_label('Título de la grabación').input_value()=='QA voz aislada'
   pupil.close()
  assert not errors,errors
  pg.close()
 b.close()
