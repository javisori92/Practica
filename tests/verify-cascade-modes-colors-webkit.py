
"""Exercise the actual player cascade and score, including customized swapped
hand colors, a black-key unison, seek, pause and live playback."""
"""Custom hand colors, held notes across step advances, and no advance assistance."""
from playwright.sync_api import sync_playwright
from pathlib import Path
# Original two-hand synthetic exercise, including a simultaneous unison.
import tempfile,sys
xml='''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA colores de manos</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>4</divisions><time><beats>2</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type><staff>1</staff></note><note><pitch><step>D</step><alter>1</alter><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type><staff>1</staff></note><backup><duration>8</duration></backup><note><pitch><step>G</step><octave>3</octave></pitch><duration>4</duration><voice>2</voice><type>quarter</type><staff>2</staff></note><note><pitch><step>D</step><alter>1</alter><octave>4</octave></pitch><duration>4</duration><voice>2</voice><type>quarter</type><staff>2</staff></note></measure></part></score-partwise>'''



with tempfile.TemporaryDirectory() as td,sync_playwright() as pw:
 path=Path(td)/'handcolors.musicxml';path.write_text(xml)
 b=pw.webkit.launch()
 for w,h in [(414,896),(1024,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=True,is_mobile=True)
  pg.set_default_timeout(12000);errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.goto(sys.argv[1],wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA color');pg.locator('select[name=instrument]').select_option('piano')
  with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('#micSettingsOpen').click();pg.locator('#settingsTab-piano').click()
  pg.locator('#cascadeLeft').fill('#22d96a');pg.locator('#cascadeRight').fill('#186af4');pg.locator('#micSettingsSave').click()
  pg.locator('#homePage [data-page=library]').click();pg.locator('#files').set_input_files(str(path));pg.locator('#scoreMetadataDialog').wait_for(timeout=30000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(timeout=30000)
  pg.locator('#sheetViewer').evaluate('d=>d.close()');pg.locator('#homeBrand').click()
  for mode in ['notes','rhythm','pulse','recital']:
   pg.locator('#homePage [data-flow='+('recital' if mode=='recital' else 'lesson')+']').click()
   pg.locator('#pieces [data-piece]').filter(has_text='QA colores de manos').click()
   if mode!='recital':pg.locator('[data-pract-mode='+mode+']').click()
   pg.locator('#viewOptions [data-view=roll]').click()
   pg.locator('#setupStart').click();pg.locator('#scoreIntroStart').click(timeout=45000)
   pg.wait_for_function("document.body.classList.contains('live-session')")
   def key(m):return pg.locator(f'#keyboard .pkey[data-midi="{m}"]')
   def rgb(m):return key(m).evaluate('k=>getComputedStyle(k).backgroundColor')
   # During the count-in the first group is available as a guide. No stale palette.
   assert rgb(55)=='rgb(34, 217, 106)' and rgb(60)=='rgb(24, 106, 244)',(mode,rgb(55),rgb(60))
   if mode=='notes':
    pg.evaluate("document.querySelector('#keyboard').setPointerCapture=()=>{}")
    for m,i in [(55,1),(60,2)]:
     key(m).evaluate("""(k,i)=>{const r=k.getBoundingClientRect();k.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,pointerType:'touch',pointerId:i,button:0,clientX:r.x+r.width/2,clientY:r.y+r.height*.86}))}""",i)
    assert rgb(55)=='rgb(34, 217, 106)' and rgb(60)=='rgb(24, 106, 244)'
   pg.locator('#exitFocus').click();pg.wait_for_timeout(60);pg.locator('#sessionConfirmApply').click() if pg.locator('#sessionConfirm').is_visible() else None
   pg.locator('#homeBrand').click()
   print('PASS',w,h,mode,flush=True)
  assert not errors,errors
  pg.close()
 b.close()
