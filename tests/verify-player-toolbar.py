"""Real import and player interaction, using only two measures of isolated QA notes."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import sys,time
url=sys.argv[1]
xml='<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA Toolbar</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>D</step><octave>4</octave></pitch><duration>2</duration><type>half</type></note><note><pitch><step>G</step><octave>4</octave></pitch><duration>2</duration><type>half</type></note></measure><measure number="2"><note><pitch><step>E</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note></measure></part></score-partwise>'
path=Path('/tmp/qa-player-toolbar.musicxml')
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[2],args=['--no-sandbox'])
 for inst,w,h in [('piano',320,568),('piano',414,896),('piano',568,320),('piano',896,414),('piano',1024,768),('piano',1366,768),('flute',320,568),('flute',896,414)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1300,is_mobile=w<1300)
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  path.write_text(xml if inst=='piano' else xml.replace('Piano','Flute').replace('<midi-program>1','<midi-program>74'))
  pg.goto(url,wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA Toolbar');pg.locator('select[name=instrument]').select_option(inst);pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('#homePage [data-page="library"]').click();pg.locator('#files').set_input_files(str(path));pg.locator('#scoreMetadataDialog').wait_for(state='visible',timeout=20000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(state='visible')
  pg.locator('#sheetListen').click();pg.locator('#playerPlay').wait_for(state='visible',timeout=30000)
  pg.wait_for_timeout(250)
  ids=['exitFocus','studioMore','playerBeginning','playerBack','playerPlay','playerStop','playerForward','playerMetro','playerSpeed','playerOptions']+(['studioView','playerKeyboard'] if inst=='piano' else [])
  def layout():
   positions=[(id,pg.locator('#'+id).bounding_box()) for id in ids]
   seek=pg.locator('#playerSeekBar').bounding_box();assert seek and seek['width']>0
   for id,r in positions:
    assert r and r['x']>=-0.6 and r['y']>=-0.6 and r['x']+r['width']<=w+.6 and r['y']+r['height']<=seek['y']+.6,(w,h,id,r,seek)
    minimum=44 if w<=600 and w>h else 48
    assert r['width']>=minimum-.6 and r['height']>=minimum-.6,(id,r)
    assert pg.locator('#'+id).evaluate('(b)=>b.scrollWidth<=b.clientWidth+1'),(w,h,id,'clipped text/icon')
   for i,(id,a) in enumerate(positions):
    for other,c in positions[i+1:]:
     assert min(a['x']+a['width'],c['x']+c['width'])-max(a['x'],c['x'])<=.6 or min(a['y']+a['height'],c['y']+c['height'])-max(a['y'],c['y'])<=.6,(w,h,id,other,a,c)
   assert pg.evaluate("()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1")
   region=pg.locator('#canvasBox' if pg.locator('#canvasBox').is_visible() else '#engraved').bounding_box()
   assert region and region['height']>50 and region['y']>=seek['y']+seek['height']-.6,(w,h,region,seek)
  layout()
  def action(id):
   loc=pg.locator('#'+id)
   if w<1300:loc.tap()
   else:loc.click()
  assert pg.locator('#studioMore svg').get_attribute('data-lucide')!=pg.locator('#playerOptions svg').get_attribute('data-lucide')
  action('studioMore');pg.locator('#studioOptionsDialog').wait_for();action('studioOptionsClose')
  action('playerSpeed');pg.locator('#playerOptionsDialog').wait_for();action('playerOptionsDone')
  action('playerOptions');pg.locator('#playerOptionsDialog').wait_for();action('playerOptionsDone')
  action('playerMetro');assert pg.locator('#playerMetro').get_attribute('aria-pressed')=='true';action('playerMetro')
  if inst=='piano':
   action('playerKeyboard');assert pg.locator('#playerKeyboard').get_attribute('aria-pressed')=='false';assert not pg.locator('#keyboard').is_visible()
   action('playerKeyboard');assert pg.locator('#keyboard').is_visible()
   action('studioView');assert pg.locator('#canvasBox').is_visible();layout()
  action('playerPlay');pg.wait_for_function("()=>Number(document.querySelector('#playerSeek').value)>10",timeout=12000)
  action('playerPlay');pg.wait_for_function("()=>document.querySelector('#playerPlay').getAttribute('aria-label')==='Reproducir'")
  paused=int(pg.locator('#playerSeek').input_value());pg.wait_for_timeout(350);assert abs(int(pg.locator('#playerSeek').input_value())-paused)<=2
  action('playerForward');assert int(pg.locator('#playerSeek').input_value())>=paused
  action('playerStop');assert pg.locator('#playerSeek').input_value()=='0'
  layout()
  assert not errors,errors
  print(f'PASS {inst} {w}×{h}: no clipped or overlapping controls; playback/pause/seek, metro, distinct menus, view & keyboard (piano), touch or mouse',flush=True)
  pg.close()
 b.close()

# Safety regression: the compact landscape rail is also used in practice and recital.
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[2],args=['--no-sandbox'])
 pg=b.new_page(viewport={'width':896,'height':414},device_scale_factor=1,has_touch=True,is_mobile=True)
 errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
 path.write_text(xml)
 pg.goto(url,wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA Practice');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
 pg.locator('#homePage [data-page="library"]').click();pg.locator('#files').set_input_files(str(path));pg.locator('#scoreMetadataDialog').wait_for(state='visible',timeout=20000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(state='visible')
 pg.locator('#sheetPractice').click();pg.locator('#setupStart').wait_for()
 for mode in ['lesson','recital']:
  if mode=='recital':
   pg.locator('#homeBrand').click();pg.locator('#homePage [data-flow="recital"]').click();pg.locator('#pieces [data-piece]').filter(has_text='QA Toolbar').click();pg.locator('#setupStart').wait_for()
  pg.locator('#viewOptions [data-view="roll"]').click();pg.locator('#setupStart').tap();pg.locator('#scoreIntroStart').tap(timeout=45000);pg.wait_for_function("document.body.classList.contains('live-session')")
  rail=pg.locator('#pianoToolbar').bounding_box();assert rail['height']>=52-.6,rail
  for id in ['exitFocus','stop','restart','studioMore','studioView']:
   r=pg.locator('#'+id).bounding_box();assert r['y']>=-0.6 and r['y']+r['height']<=rail['height']+.6,(mode,id,r,rail)
  if mode=='lesson':
   pg.locator('#keyboard [data-midi="62"]').tap()
  pg.locator('#exitFocus').tap()
  pg.locator('#sessionConfirmApply').tap(timeout=5000)
  print(f'PASS {mode} landscape full-height controls, focus exit, no regression in touch flow',flush=True)
 assert not errors,errors
 b.close()
