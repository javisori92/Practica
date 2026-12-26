"""Real practice flow with a silent, synthetic microphone and original score."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,tempfile
score=Path(tempfile.gettempdir())/'qa-preview-vocal.musicxml'
score.write_text('''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA anticipación</work-title></work><part-list><score-part id="P1"><part-name>Voice</part-name><score-instrument id="I1"><instrument-name>Voice</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>54</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>2</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><direction><sound tempo="120"/></direction><note><rest measure="yes"/><duration>2</duration></note></measure><measure number="2"><note><pitch><step>D</step><octave>4</octave></pitch><duration>2</duration><type>half</type><lyric><text>Lu</text></lyric></note></measure><measure number="3"><note><rest measure="yes"/><duration>2</duration></note></measure><measure number="4"><note><pitch><step>E</step><octave>4</octave></pitch><duration>2</duration><type>half</type><lyric><text>Na</text></lyric></note></measure><measure number="5"><note><rest measure="yes"/><duration>2</duration></note></measure></part></score-partwise>''')
with sync_playwright() as pw:
 b=pw.webkit.launch()
 for w,h in [(390,844),(844,390)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=True,is_mobile=True)
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.goto(sys.argv[1],wait_until='domcontentloaded')
  pg.locator('input[name=name]').fill('QA voz');pg.locator('select[name=instrument]').select_option('voice')
  with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('[data-page=library]').click();pg.locator('#files').set_input_files(str(score));pg.locator('#scoreMetadataDialog').wait_for(state='visible',timeout=20000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(state='visible',timeout=30000);pg.locator('#sheetViewer').evaluate('d=>d.close()')
  pg.evaluate("""()=>{PulsoAudio.createMic=opts=>{let timer=null,osc=null,muted=null;return {start(){osc=opts.audioContext.createOscillator();muted=opts.audioContext.createGain();muted.gain.value=0;osc.connect(muted);muted.connect(opts.audioContext.destination);osc.start();timer=setInterval(()=>{let t=opts.audioContext.currentTime;opts.onReading?.({at:t,t,midi:null,cents:null,confidence:0,level:0,rms:0,quietThreshold:.003});},16);return Promise.resolve()},stop(){clearInterval(timer);try{osc.stop();osc.disconnect();muted.disconnect()}catch{}}}}}""")
  pg.locator('#homeBrand').click();pg.locator('#newLesson').click();pg.locator('#pieces').get_by_text('QA anticipación',exact=True).click();pg.wait_for_function("document.body.dataset.page==='practice'")
  pg.locator('[data-pract-mode=pulse]').click();pg.locator('#setupStart').click();pg.locator('#scoreIntroStart').wait_for(state='visible',timeout=20000);pg.locator('#scoreIntroStart').click()
  # Watch the DOM rather than seek or inject any lyric state.
  for text,waiting in [('Lu',True),('Lu',False),('Na',True),('Na',False)]:
   pg.wait_for_function("""({text,waiting})=>{const el=document.querySelector('#voiceLyricLine');return el.textContent.trim()===text&&el.classList.contains('waiting')===waiting&&(waiting?!el.querySelector('.current'):!!el.querySelector('.current'))}""",arg={'text':text,'waiting':waiting},timeout=12000)
   if waiting:assert pg.locator('#voiceLyricNext').inner_text()=='Próxima entrada'
   print(w,h,text,'preview' if waiting else 'active',flush=True)
  assert not errors,errors
  pg.close()
 b.close()
