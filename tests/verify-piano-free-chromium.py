"""Fresh-profile recorder via real home entry. Isolated pitches only; mock USB MIDI transport."""
import sys,json
from pathlib import Path
from playwright.sync_api import sync_playwright
MIDI_MOCK="""()=>{const port=new EventTarget();Object.assign(port,{id:'qa-midi',name:'QA teclado',state:'connected',connection:'closed',open:async()=>{port.connection='open'},close:async()=>{port.connection='closed'}});const access=new EventTarget();access.inputs=new Map([['qa-midi',port]]);Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>access});window.qaMidi=(d)=>{const e=new Event('midimessage');Object.defineProperties(e,{data:{value:new Uint8Array(d)},receivedTime:{value:performance.now()}});port.dispatchEvent(e)}}"""
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=sys.argv[2],args=['--no-sandbox'])
 for w,h in [(414,896),(1024,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1300,is_mobile=w<1300,accept_downloads=True)
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)));pg.on('dialog',lambda d:d.accept())
  pg.add_init_script('('+MIDI_MOCK+')()')
  pg.goto(sys.argv[1],wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA local');pg.locator('select[name=instrument]').select_option('piano')
  with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('#micSettingsOpen').click();pg.locator('#settingsTab-piano').click()
  pg.locator('#cascadeLeft').fill('#22d96a');pg.locator('#cascadeRight').fill('#186af4');pg.locator('#micSettingsSave').click()
  pg.locator('#pianoFreeOpen').click();pg.locator('#pianoFreeDialog').wait_for()
  def key_rgb(m):return pg.locator(f'#pfKeyboard [data-midi="{m}"]').evaluate('k=>getComputedStyle(k).backgroundColor')
  for m,color in [(55,'rgb(34, 217, 106)'),(60,'rgb(24, 106, 244)')]:
   k=pg.locator(f'#pfKeyboard [data-midi="{m}"]');r=k.bounding_box();pg.mouse.move(r['x']+r['width']/2,r['y']+r['height']*.85);pg.mouse.down()
   assert key_rgb(m)==color,(m,key_rgb(m),color)
   pg.wait_for_timeout(120)
   # Ascending-bar pixel (near the left edge, away from the glass reflection).
   pix=k.evaluate('''k=>{const c=document.querySelector('#pfCanvas'),r=c.getBoundingClientRect(),q=k.getBoundingClientRect();return [...c.getContext('2d').getImageData(Math.round((q.x-r.x+q.width*.15)*c.width/r.width),c.height-5,1,1).data]}''')
   assert pix[:3].index(max(pix[:3]))==(1 if m==55 else 2),pix
   pg.mouse.up()

  assert pg.locator('#homeListenTitle').text_content()=='Escuchar y tocar'
  assert not pg.locator('#pfVelocity').is_enabled() and not pg.locator('#pfPedal').is_enabled()
  gg=pg.evaluate("""()=>{const b=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}},q=s=>document.querySelector(s),d=q('#pianoFreeDialog');return {card:b(d),canvas:b(q('#pfCanvas')),keyboard:b(q('#pfKeyboard')),actions:b(q('.pf-actions')),width:innerWidth,height:innerHeight,scroll:d.scrollWidth,client:d.clientWidth}}""")
  print(w,h,'geom',gg,flush=True)
  assert gg['canvas']['h']>=50 and gg['keyboard']['h']>=60 and gg['keyboard']['bottom']<=h+1 and gg['canvas']['bottom']<=gg['keyboard']['y']+1 and gg['scroll']<=gg['client']+1,gg
  pg.locator('#pfRecord').click();pg.wait_for_function("document.querySelector('#pfStatus').textContent.startsWith('Grabando')")
  active_height=pg.locator('#pfCanvas').bounding_box()['height'];assert active_height>=gg['canvas']['h']+20,(active_height,gg) 
  pg.wait_for_timeout(137)
  for m,d in [(60,185),(64,111)]:
   r=pg.locator('#pfKeyboard [data-midi="'+str(m)+'"]').bounding_box();pg.mouse.move(r['x']+r['width']/2,r['y']+r['height']*.85);pg.mouse.down();neighbor=pg.locator('#pfKeyboard [data-midi="'+str(m+2)+'"]').bounding_box();pg.mouse.move(neighbor['x']+neighbor['width']/2,neighbor['y']+neighbor['height']*.85);pg.wait_for_timeout(d);pg.mouse.up();pg.wait_for_timeout(180)
  pg.locator('#pfStop').click();assert pg.locator('#pfSave').is_enabled()
  pg.locator('#pfDetails summary').click();pg.locator('#pfTitle').fill('QA libre');pg.locator('#pfSubtitle').fill('Rubato');pg.locator('#pfComposer').fill('QA autor');pg.locator('#pfPerformer').fill('QA intérprete')
  pg.locator('#pfNote').select_option(index=1);pg.locator('#pfNoteHand').select_option('left')
  pg.locator('#pfClose').click();pg.locator('#pianoFreeOpen').click();assert pg.locator('#pfTitle').input_value()=='QA libre' and pg.locator('#pfSave').is_enabled()
  pg.locator('#pfSave').click()
  saved=pg.evaluate("""()=>Object.keys(localStorage).filter(k=>k.startsWith('practica.piano-free.v1.')).flatMap(k=>JSON.parse(localStorage[k]))""")
  assert len(saved)==1,saved;r=saved[0]
  assert r['title']=='QA libre' and r['subtitle']=='Rubato' and r['composer']=='QA autor' and r['performer']=='QA intérprete'
  assert [n['midi'] for n in r['notes']]==[60,64],r
  assert r['notes'][0]['hand']=='left' and r['notes'][0]['start']>0.08 and r['notes'][1]['start']>r['notes'][0]['end']
  assert r['notes'][0]['startMs']==r['notes'][0]['start']*1000 and r['notes'][0]['velocity'] is None
  with pg.expect_download() as e:pg.locator('#pfExport').click()
  f=e.value;assert f.suggested_filename.endswith('.record');contents=Path(f.path()).read_text()
  assert json.loads(contents)==r
  pg.locator('#pfDetails summary').click();pg.locator('#pfPlay').click();pg.wait_for_function("document.querySelector('#pfKeyboard [data-midi=\"60\"]').classList.contains('lit')");assert key_rgb(60)=='rgb(34, 217, 106)'
  assert pg.locator('#pfStop').is_enabled();pg.wait_for_timeout(int((r['duration']+0.3)*1000));assert pg.locator('#pfPlay').is_enabled()
  pg.locator('#pfPractice').click();pg.wait_for_timeout(int((r['duration']+2.6)*1000));assert '1000 puntos' in pg.locator('#pfStatus').inner_text()
  pg.locator('#pfClose').click();pg.reload(wait_until='domcontentloaded');pg.locator('#pianoFreeOpen').click();pg.locator('#pfLibrary').select_option(r['id'])
  assert pg.locator('#pfPlay').is_enabled()
  if w==1024:
   pg.locator('#pfFile').set_input_files({'name':'QA.record','mimeType':'application/json','buffer':contents.encode()})
   pg.wait_for_function("!document.querySelector('#pfSave').disabled")
   pg.locator('#pfSave').click()
   assert len(pg.evaluate("""()=>Object.keys(localStorage).filter(k=>k.startsWith('practica.piano-free.v1.')).flatMap(k=>JSON.parse(localStorage[k]))"""))==2
   pg.locator('#pfInput').select_option('midi');pg.locator('#pfMidiConnect').click()
   pg.wait_for_function("!document.querySelector('#pfRecord').disabled")
   pg.locator('#pfRecord').click();pg.wait_for_function("document.querySelector('#pfStatus').textContent.startsWith('Grabando')")
   pg.evaluate("()=>{qaMidi([0x90,43,82]);qaMidi([0x90,76,108]);qaMidi([0xb0,64,127])}");pg.wait_for_timeout(160)
   pg.evaluate("()=>{qaMidi([0x80,43,30]);qaMidi([0x80,76,12]);qaMidi([0xb0,64,0]);qaMidi([0x90,77,64])}");pg.wait_for_timeout(230)
   pg.locator('#pfStop').click();pg.locator('#pfSave').click()
   rr=pg.evaluate("""()=>Object.keys(localStorage).filter(k=>k.startsWith('practica.piano-free.v1.')).flatMap(k=>JSON.parse(localStorage[k])).find(r=>r.input==='midi')""")
   assert [n['midi'] for n in rr['notes']]==[43,76,77] and rr['notes'][0]['hand']=='left' and rr['notes'][1]['hand']=='right',rr
   assert rr['notes'][0]['velocity']==82 and rr['notes'][0]['releaseVelocity']==30 and rr['notes'][2]['releaseVelocity'] is None and [e['value'] for e in rr['pedal']]==[127,0],rr
   assert pg.locator('#pfVelocity').is_enabled() and pg.locator('#pfPedal').is_enabled()
   pg.locator('#pfInput').select_option('touch');assert not pg.locator('#pfVelocity').is_enabled() and not pg.locator('#pfPedal').is_enabled()
  assert not errors,errors;pg.locator('#pfClose').click();print('PASS',w,h,flush=True);pg.close()
 b.close()
