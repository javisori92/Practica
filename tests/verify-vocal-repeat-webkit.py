from playwright.sync_api import sync_playwright
from pathlib import Path
import sys
score=Path('/tmp/qa-vocal-repeat.musicxml')
score.write_text('''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA voz aislada</work-title></work><part-list><score-part id="P1"><part-name>Voice</part-name><score-instrument id="I1"><instrument-name>Voice</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>54</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>2</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><direction><sound tempo="120"/></direction><note><pitch><step>D</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type><lyric><text>la</text></lyric></note><note><rest/><duration>1</duration><type>quarter</type></note></measure></part></score-partwise>''')
url=sys.argv[1]
mode=sys.argv[2] if len(sys.argv)>2 else 'rhythm'
expected_fix=len(sys.argv)>3 and sys.argv[3]=='fixed'
with sync_playwright() as pw:
 b=pw.webkit.launch(headless=True)
 pg=b.new_page(viewport={'width':414,'height':896},device_scale_factor=2,has_touch=True,is_mobile=True)
 errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
 pg.goto(url,wait_until='domcontentloaded')
 pg.locator('input[name=name]').fill('QA voz');pg.locator('select[name=instrument]').select_option('voice');pg.get_by_role('button',name='Crear usuario').click()
 pg.locator('[data-page="library"]').click();pg.locator('#files').set_input_files(str(score));pg.locator('#scoreMetadataDialog').wait_for(state='visible',timeout=20000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(state='visible',timeout=30000)
 pg.locator('#sheetViewer').evaluate("d=>d.close()")
 pg.evaluate("""()=>{window.qaMicStarts=0;window.qaMicStops=0;window.qaFrames=0;window.qaGate=[];const create=PracticaVoice.createNoteGate;PracticaVoice.createNoteGate=(opts)=>{const g=create(opts),tick=g.tick;g.tick=(f,target)=>{const r=tick(f,target);if(qaGate.length<500)qaGate.push({t:f.t,midi:f.midi,target,phase:r.phase,progress:r.progress,drift:r.drift,advance:r.advance});return r};return g;};
 PulsoAudio.createMic=opts=>{let timer=null,begin=0,active=false,source=null,muted=null,next=0;
 return {start(){window.qaMicStarts++;begin=opts.audioContext.currentTime;next=begin;source=opts.audioContext.createOscillator();muted=opts.audioContext.createGain();muted.gain.value=0;source.connect(muted);muted.connect(opts.audioContext.destination);source.start();timer=setInterval(()=>{let current=opts.audioContext.currentTime;while(next<=current){let now=next;next+=.016;let dt=now-begin,lit=opts.onFrame?dt>=.45&&dt<1.17:dt>=1.23&&dt<1.69;
 let f={t:now,at:now,midi:lit?62:null,cents:lit?4:null,confidence:lit?.96:0,rms:lit?.03:.0002,quietThreshold:.003,level:lit?.03:.0002};
 if(opts.onFrame)opts.onFrame(f);if(lit&&!active)opts.onNoteOn?.(62,now,{freshAttack:true});if(!lit&&active)opts.onNoteOff?.(62,now,{evidence:'acoustic'});
 active=lit;opts.onReading?.(f);window.qaFrames++}},16);return Promise.resolve()},stop(){clearInterval(timer);try{source.stop();source.disconnect();muted.disconnect()}catch{}window.qaMicStops++}}}
 }""")
 pg.locator('#homeBrand').click()
 if mode=='recital':pg.locator('[data-flow="recital"]').first.click()
 else:pg.locator('#newLesson').click()
 pg.locator('#pieces').get_by_text('QA voz aislada',exact=True).click()
 pg.wait_for_function("document.body.dataset.page==='practice'",timeout=20000)
 if mode!='recital':pg.locator('[data-pract-mode="'+mode+'"]').click()
 pg.locator('#setupStart').click()
 pg.locator('#scoreIntroStart').wait_for(state='visible',timeout=15000);print('starting',mode,errors,flush=True);pg.locator('#scoreIntroStart').click(timeout=15000);print('clicked intro',flush=True)
 if mode!='notes':pg.locator('#overlay').wait_for(state='visible',timeout=5000)
 try:pg.locator('#resultIntroHeading').wait_for(state='visible',timeout=16000)
 except Exception:
  print('gate summary',pg.evaluate('()=>qaGate.filter((r,i)=>i%20===0||r.advance).slice(0,40)'),flush=True);print('initial state',pg.evaluate("""()=>({starts:qaMicStarts,stops:qaMicStops,frames:qaFrames,caption:document.getElementById('voicePitchRead').textContent,status:document.getElementById('status').textContent,scoreProgress:document.getElementById('scoreProgress').textContent,toast:document.getElementById('toast').textContent})"""),errors,flush=True);raise
 pg.get_by_role('button',name='Ver resultados').click();pg.get_by_role('button',name='Repetir',exact=True).click()
 pg.wait_for_timeout(500)
 info=pg.evaluate("""()=>({starts:qaMicStarts,stops:qaMicStops,frames:qaFrames,intro:!document.getElementById('scoreIntro').hidden,count:!document.getElementById('overlay').hidden,overlay:document.getElementById('overlayText').textContent,status:document.getElementById('status').textContent,page:document.body.dataset.page})""")
 print(mode,'after repeat',info,'errors',errors,flush=True)
 if expected_fix:
  assert info['starts']==2 and not info['intro'],info
  if mode!='notes':assert info['count'],info
  pg.locator('#resultIntroHeading').wait_for(state='visible',timeout=16000);assert not errors,errors
 else:
  if info['intro']:pg.locator('#scoreIntroStart').click()
  if mode!='notes':pg.locator('#overlay').wait_for(state='visible',timeout=5000)
  pg.locator('#resultIntroHeading').wait_for(state='visible',timeout=16000)
 print(mode,'second attempt completed',pg.evaluate('()=>({starts:qaMicStarts,stops:qaMicStops})'),flush=True)
 b.close()
