from playwright.sync_api import sync_playwright
from pathlib import Path
import tempfile,sys
xml='''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA detalle</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>2</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note><note><pitch><step>D</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note></measure><measure number="2"><note><pitch><step>E</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note><note><pitch><step>F</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note></measure><measure number="3"><note><pitch><step>G</step><octave>4</octave></pitch><duration>2</duration><type>half</type></note></measure></part></score-partwise>'''
score=Path(tempfile.gettempdir())/'qa-result-review.musicxml';score.write_text(xml)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[2],args=['--no-sandbox'])
 for w,h in [(390,844),(844,390),(1024,768),(1366,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1300,is_mobile=w<1300)
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.goto(sys.argv[1],wait_until='domcontentloaded')
  pg.locator('input[name=name]').fill('QA local');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  if pg.locator('#pianoSoundWelcomeKeep').is_visible():pg.locator('#pianoSoundWelcomeKeep').click()
  pg.locator('#homePage [data-page=library]').click();pg.locator('#files').set_input_files(str(score));pg.locator('#scoreMetadataDialog').wait_for(state='visible',timeout=20000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(state='visible',timeout=30000);pg.locator('#sheetViewer').evaluate('d=>d.close()')
  pg.locator('#homeBrand').click();pg.locator('#newLesson').click();pg.locator('#pieces').get_by_text('QA detalle',exact=True).click()
  pg.wait_for_function("document.body.dataset.page==='practice'",timeout=20000)
  pg.locator('[data-pract-mode="notes"]').click();pg.locator('#setupStart').click();pg.locator('#scoreIntroStart').wait_for(state='visible',timeout=30000);pg.locator('#scoreIntroStart').click()
  # Real keyboard events by targeted MIDI from visible touch canvas/keys.
  pg.wait_for_timeout(300)
  print('keyboard',pg.evaluate("()=>[...document.querySelectorAll('[data-midi]')].slice(0,5).map(x=>[x.tagName,x.className,x.dataset.midi])"),flush=True)
  def strike(m):
   loc=pg.locator(f'[data-midi="{m}"]:visible').first
   if loc.count():loc.tap() if w<1300 else loc.click()
   else:
    raise Exception('No keyboard MIDI '+str(m))
   pg.wait_for_timeout(180)
  strike(60);strike(60);strike(62);strike(64);strike(65);strike(67)
  pg.locator('#resultIntroHeading').wait_for(state='visible',timeout=15000);assert pg.locator('#resultHold').count()==0;assert pg.locator('.top').evaluate("e=>getComputedStyle(e).position==='sticky'");pg.get_by_role('button',name='Ver resultados').click()
  pg.get_by_text('Ver detalle por nota',exact=True).click()
  pg.locator('.result-score-scroll svg').first.wait_for(timeout=40000)
  pg.get_by_text('Precisión por compás',exact=True).click();pg.wait_for_function("document.querySelectorAll('.result-score-scroll svg').length===2",timeout=40000)
  assert pg.locator('.detail-list, .measure-review-list').count()==0
  assert pg.locator('.assessment-mark, [data-vertical-mark]').count()==0
  data=pg.evaluate("""()=>({verdicts:[...document.querySelectorAll('[data-result-verdict]')].map(x=>x.dataset.resultVerdict),measures:[...document.querySelectorAll('[data-result-measure]')].map(x=>[x.dataset.resultMeasure,x.dataset.precision]),width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})""")
  print(w,h,data,errors,flush=True)
  assert data['verdicts'].count('corrected')==1 and data['verdicts'].count('hit')==4,data
  assert data['measures']==[['1','50'],['2','100'],['3','100']],data
  pg.get_by_text('Mejores marcas e historial de esta pieza',exact=True).click();pg.evaluate('window.scrollTo(0, document.documentElement.scrollHeight)');pg.wait_for_timeout(100);assert abs(pg.locator('.top').bounding_box()['y'])<=1
  assert pg.locator('.result-stats table th').first.inner_text()=='Fecha y hora'
  assert pg.locator('.result-stats table th').first.evaluate('e=>getComputedStyle(e).position')=='sticky'
  assert data['scroll']<=data['width']+2 and not errors,(data,errors)
  if w==390:
   pg.get_by_role('button',name='Repetir',exact=True).click()
   if pg.locator('#scoreIntroStart').is_visible():pg.locator('#scoreIntroStart').click()
   pg.wait_for_timeout(400)
   strike(60);pg.locator('#stop').click();pg.wait_for_timeout(60);pg.locator('#sessionConfirmApply').click() if pg.locator('#sessionConfirm').is_visible() else None;pg.locator('#resultIntroHeading').wait_for(timeout=15000)
   pg.get_by_role('button',name='Ver resultados').click();pg.get_by_text('Ver detalle por nota',exact=True).click()
   pg.locator('.result-score-scroll svg').first.wait_for(timeout=40000)
   flags=pg.locator('[data-result-verdict]').evaluate_all('xs=>xs.map(x=>x.dataset.resultVerdict)')
   assert flags.count('hit')==1 and flags.count('miss')==4,flags
   print('PASS actual interrupted attempt: one green, four red',flush=True)
  pg.close()
 b.close()
