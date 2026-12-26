"""Real UI; deterministic simulated acoustic frames, no real microphone."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
score=Path('/tmp/qa-wind-bars.musicxml')
score.write_text('''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA clarinete</work-title></work><part-list><score-part id="P1"><part-name>Clarinete</part-name><score-instrument id="I1"><instrument-name>Clarinet</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>72</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef><transpose><diatonic>-1</diatonic><chromatic>-2</chromatic></transpose></attributes><direction><sound tempo="120"/></direction><note><pitch><step>D</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note><note><pitch><step>D</step><octave>4</octave></pitch><duration>2</duration><type>half</type></note><note><rest/><duration>1</duration><type>quarter</type></note></measure></part></score-partwise>''')
with sync_playwright() as pw:
 b=pw.webkit.launch()
 for w,h in [(414,896),(896,414),(1024,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1200,is_mobile=w<1200)
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.goto(sys.argv[1],wait_until='domcontentloaded')
  pg.locator('input[name=name]').fill('QA clarinete');pg.locator('select[name=instrument]').select_option('clarinet')
  with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('#homePage [data-page=library]').click();pg.locator('#files').set_input_files(str(score));pg.locator('#scoreMetadataDialog').wait_for(timeout=30000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(timeout=30000);pg.get_by_role('button',name='Cerrar partitura').click();pg.locator('#catalogBack').click()
  pg.locator('#newLesson').click();pg.locator('#pieces [data-piece]').filter(has_text='QA clarinete').click()

  pg.locator('[data-view=windmix]').click();pg.locator('#engravedImage svg').wait_for(timeout=45000)
  pg.locator('#instrumentPositionsToggle').click()
  pg.locator('[data-pract-mode="rhythm"]').click()
  pg.evaluate("""()=>{PulsoAudio.createMic=opts=>{let timer,begin,next,active=false,osc,muted;return {start(){begin=opts.audioContext.currentTime;next=begin;osc=opts.audioContext.createOscillator();muted=opts.audioContext.createGain();muted.gain.value=0;osc.connect(muted);muted.connect(opts.audioContext.destination);osc.start();timer=setInterval(()=>{let now=opts.audioContext.currentTime;while(next<=now){let t=next;next+=.016;let d=t-begin,lit=d>2.25&&d<2.68||d>2.77&&d<3.66;let cents=d<2.49?5:d<2.68?44:23*Math.sin(2*Math.PI*5*d);let f={t,at:t,midi:lit?60:null,cents:lit?cents:null,confidence:lit?.98:0,rms:lit?.04:.0001,level:lit?.04:.0001,quietThreshold:.003};opts.onFrame?.(f);if(lit&&!active)opts.onNoteOn?.(60,t,{freshAttack:true});if(!lit&&active)opts.onNoteOff?.(60,t,{evidence:'acoustic'});active=lit;opts.onReading?.(f)}},16);return Promise.resolve()},stop(){clearInterval(timer);try{osc.stop();osc.disconnect();muted.disconnect()}catch{}}}}}""")
  pg.locator('#setupStart').click()
  if pg.locator('#tunerDialog').is_visible():pg.locator('#tunerSkip').click()
  pg.locator('#scoreIntroStart').wait_for(timeout=30000);pg.locator('#scoreIntroStart').click()
  pg.wait_for_function("document.body.classList.contains('live-session')",timeout=12000)
  pg.wait_for_timeout(300)
  geom=pg.evaluate("""()=>{let b=id=>{let r=document.getElementById(id).getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}};return {score:b('engravedScore'),bars:b('canvasBox'),guide:b('instrumentGuide'),width:document.documentElement.scrollWidth,height:window.innerHeight}}""")
  print('focus mixed',w,h,geom,flush=True)
  assert geom['score']['y']+geom['score']['h']<=geom['bars']['y']+2 and geom['bars']['h']>=65 and geom['bars']['y']+geom['bars']['h']<=h+2 and geom['width']<=w+2,geom
  pg.locator('#resultIntroHeading').wait_for(timeout=18000)
  pg.evaluate("""()=>{const review=window.PracticaVoiceReview;window.PracticaVoiceReview={...review,open:model=>{window.qaReviewModel=model;review.open(model)}}}""")
  pg.get_by_role('button',name='Revisar interpretación',exact=True).click()
  dlg=pg.locator('#voiceReviewDialog');dlg.wait_for()
  model=pg.evaluate("""()=>({kind:qaReviewModel.kind,notes:qaReviewModel.reference,points:qaReviewModel.points.length,valid:qaReviewModel.points.filter(p=>p.raw!==null).length,missing:qaReviewModel.points.filter(p=>p.raw===null).length,vibrato:qaReviewModel.points.filter(p=>Number.isFinite(p.vibratoCenter)).length})""")
  assert model['kind']=='wind' and model['valid']>0 and model['missing']>0 and model['notes'][0]['midi']==62,model
  assert model['vibrato']>0,model
  dlg.get_by_role('button',name='Ampliar').click();assert not dlg.locator('input[type=range]').is_disabled()
  assert not errors,errors
  print('PASS timed review',w,h,model,flush=True);pg.close()
 b.close()
