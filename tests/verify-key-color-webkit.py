"""Custom hand colors, held notes across step advances, and no advance assistance."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import tempfile,sys
xml='''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA colores de manos</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>4</divisions><time><beats>2</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type><staff>1</staff></note><note><pitch><step>D</step><alter>1</alter><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type><staff>1</staff></note><backup><duration>8</duration></backup><note><pitch><step>G</step><octave>3</octave></pitch><duration>4</duration><voice>2</voice><type>quarter</type><staff>2</staff></note><note><pitch><step>D</step><alter>1</alter><octave>4</octave></pitch><duration>4</duration><voice>2</voice><type>quarter</type><staff>2</staff></note></measure></part></score-partwise>'''
colors={'right':'#df246e','left':'#1278e3','other':'#b8ab32'}
with tempfile.TemporaryDirectory() as td,sync_playwright() as pw:
 path=Path(td)/'handcolors.musicxml';path.write_text(xml)
 b=pw.webkit.launch()
 for w,h in [(414,896),(1024,768),(896,414)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=True,is_mobile=True)
  pg.set_default_timeout(12000)
  pg.goto(sys.argv[1],wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA color');pg.locator('select[name=instrument]').select_option('piano')
  with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('#micSettingsOpen').click();pg.locator('#settingsTab-piano').click()
  for k,v in colors.items():pg.locator('#cascade'+k.capitalize()).fill(v)
  pg.locator('#settingsKeyboardAssistance').uncheck();pg.locator('#micSettingsSave').click()
  pg.locator('#homePage [data-page=library]').click();pg.locator('#files').set_input_files(str(path));pg.locator('#scoreMetadataDialog').wait_for(timeout=30000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(timeout=30000);pg.locator('#sheetPractice').click();pg.locator('#setupStart').wait_for()
  pg.locator('#viewOptions [data-view=roll]').click();pg.locator('#setupStart').click();pg.locator('#scoreIntroStart').click(timeout=45000);pg.wait_for_function("document.body.classList.contains('live-session')")
  pg.evaluate("document.querySelector('#keyboard').setPointerCapture=()=>{}")
  def key(m):return pg.locator(f'#keyboard .pkey[data-midi="{m}"]')
  def press(m,typ,i):
   key(m).evaluate("""(k,{typ,i})=>{const r=k.getBoundingClientRect();k.dispatchEvent(new PointerEvent(typ,{bubbles:true,cancelable:true,pointerType:'touch',pointerId:i,button:0,clientX:r.x+r.width/2,clientY:r.y+r.height*.86}));}""",{'typ':typ,'i':i})
  def rgb(m):return key(m).evaluate("e=>getComputedStyle(e).backgroundColor")
  def check(m,hand,color):
   assert key(m).get_attribute('data-pressed-hand')==hand,(m,key(m).get_attribute('data-pressed-hand'))
   assert rgb(m)==color,(m,rgb(m),color)
  assert pg.locator('#keyboard .target').count()==0
  press(60,'pointerdown',10);check(60,'right','rgb(223, 36, 110)')
  press(55,'pointerdown',11);check(55,'left','rgb(18, 120, 227)')
  # The accepted chord has advanced but both previously held colors remain.
  check(60,'right','rgb(223, 36, 110)');check(55,'left','rgb(18, 120, 227)')
  press(60,'pointerup',10);press(55,'pointerup',11)
  assert key(60).get_attribute('data-pressed-hand') is None
  press(63,'pointerdown',12)
  assert key(63).get_attribute('data-pressed-hand')=='both',key(63).get_attribute('data-pressed-hand')
  bg=key(63).evaluate('e=>getComputedStyle(e).backgroundImage');assert 'rgb(18, 120, 227)' in bg and 'rgb(223, 36, 110)' in bg,bg
  press(63,'pointerup',12)
  pg.locator('#exitFocus').click();pg.wait_for_timeout(60);pg.locator('#sessionConfirmApply').click() if pg.locator('#sessionConfirm').is_visible() else None;pg.locator('#homeBrand').click();pg.locator('#newLesson').click();pg.locator('#pieces [data-piece=demo]').click();pg.locator('#viewOptions [data-view=roll]').click();pg.locator('#setupStart').click();pg.locator('#scoreIntroStart').click(timeout=45000);pg.wait_for_function("document.body.classList.contains('live-session')")
  press(60,'pointerdown',13);check(60,'other','rgb(184, 171, 50)');press(60,'pointerup',13)
  print('PASS',w,h,'custom right, left, simultaneous hand split and melody, no predictive highlight',flush=True)
  pg.close()
 b.close()
