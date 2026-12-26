from playwright.sync_api import sync_playwright
from pathlib import Path
import sys
score=Path('/tmp/qa-vocal-repeat.musicxml')
score.write_text('''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA voz aislada</work-title></work><part-list><score-part id="P1"><part-name>Voice</part-name><score-instrument id="I1"><instrument-name>Voice</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>54</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>2</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><direction><sound tempo="120"/></direction><note><pitch><step>D</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type><lyric><text>la</text></lyric></note><note><rest/><duration>1</duration><type>quarter</type></note></measure></part></score-partwise>''')
url=sys.argv[1]
mode=sys.argv[2] if len(sys.argv)>2 else 'rhythm'
width=int(sys.argv[3]) if len(sys.argv)>3 else 414;height=int(sys.argv[4]) if len(sys.argv)>4 else 896
expected_fix=True
with sync_playwright() as pw:
 b=pw.webkit.launch(headless=True)
 pg=b.new_page(viewport={'width':width,'height':height},device_scale_factor=2,has_touch=width<1200,is_mobile=width<1200)
 errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
 pg.goto(url,wait_until='domcontentloaded')
 pg.locator('input[name=name]').fill('QA voz');pg.locator('select[name=instrument]').select_option('voice');pg.get_by_role('button',name='Crear usuario').click()
 pg.locator('[data-page="library"]').click();pg.locator('#files').set_input_files(str(score));pg.locator('#scoreMetadataDialog').wait_for(state='visible',timeout=20000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(state='visible',timeout=30000)
 pg.locator('#sheetViewer').evaluate("d=>d.close()")
 pg.evaluate("""()=>{window.qaMicStarts=0;window.qaMicStops=0;window.qaFrames=0;window.qaGate=[];const create=PracticaVoice.createNoteGate;PracticaVoice.createNoteGate=(opts)=>{const g=create(opts),tick=g.tick;g.tick=(f,target)=>{const r=tick(f,target);if(qaGate.length<500)qaGate.push({t:f.t,midi:f.midi,target,phase:r.phase,progress:r.progress,drift:r.drift,advance:r.advance});return r};return g;};
 PulsoAudio.createMic=opts=>{let timer=null,begin=0,active=false,source=null,muted=null,next=0;
 return {start(){window.qaMicStarts++;begin=opts.audioContext.currentTime;next=begin;source=opts.audioContext.createOscillator();muted=opts.audioContext.createGain();muted.gain.value=0;source.connect(muted);muted.connect(opts.audioContext.destination);source.start();timer=setInterval(()=>{let current=opts.audioContext.currentTime;while(next<=current){let now=next;next+=.016;let dt=now-begin,lit=opts.onFrame?dt>=.45&&dt<1.17:dt>=1.23&&dt<1.69;
 let measured=opts.onFrame||dt<1.38?62:dt<1.49?63:dt<1.60?64:62,cents=measured===63?-25:4;let f={t:now,at:now,midi:lit?measured:null,cents:lit?cents:null,confidence:lit?.96:0,rms:lit?.03:.0002,quietThreshold:.003,level:lit?.03:.0002};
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
 pg.evaluate("""()=>{const review=window.PracticaVoiceReview;window.PracticaVoiceReview={...review,open:model=>{window.qaReviewModel=model;review.open(model)}}}""")
 dlg=pg.locator('#voiceReviewDialog')
 pg.get_by_role('button',name='Revisar interpretación',exact=True).click();dlg.wait_for(state='visible')
 canvas=dlg.locator('canvas');canvas.wait_for(state='visible')
 pg.wait_for_timeout(250)
 bounds=pg.evaluate("""()=>{const d=document.getElementById('voiceReviewDialog'),c=d.querySelector('canvas'),r=c.getBoundingClientRect(),x=d.getBoundingClientRect();return {w:r.width,h:r.height,rect:[r.top,r.bottom],viewport:[x.top,x.bottom],scroll:[d.scrollHeight,d.clientHeight],canvasPixels:[c.width,c.height]}}""")
 assert bounds['w']>150 and bounds['h']>70 and bounds['rect'][0]>=bounds['viewport'][0]-1 and bounds['rect'][1]<=bounds['viewport'][1]+1,bounds
 assert bounds['scroll'][0]<=bounds['scroll'][1]+2,bounds
 initial_color=pg.evaluate("""()=>{const c=document.querySelector('#voiceReviewDialog canvas'),a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let good=0,near=0,far=0;for(let i=0;i<a.length;i+=4){if(a[i]<130&&a[i+1]>175&&a[i+2]>110)good++;if(a[i]>210&&a[i+1]>160&&a[i+2]<150)near++;if(a[i]>210&&a[i+1]<155&&a[i+2]>75)far++;}return {good,near,far}}""")
 model=pg.evaluate("""()=>({count:qaReviewModel.points.length,valid:qaReviewModel.points.filter(p=>p.raw!==null).length,cents:[...new Set(qaReviewModel.points.filter(p=>p.cents!==null).map(p=>Math.round(p.cents)))],reference:qaReviewModel.reference,mode:qaReviewModel.mode})""")
 print('review model',model,flush=True);assert model['valid']>0 and model['reference'],model
 print('initial trace pixels',mode,initial_color,flush=True)
 assert initial_color['good']>0,initial_color
 if mode!='notes':assert initial_color['near']>0 and initial_color['far']>0,initial_color
 slider=dlg.locator('.voice-review-progress');assert slider.is_disabled()
 dlg.get_by_role('button',name='Ampliar').click();assert not slider.is_disabled()
 slider.press('End');assert int(slider.input_value())>900
 dlg.get_by_role('button',name='Restablecer').click();assert slider.is_disabled()
 if width>=1200:
  canvas.hover();pg.mouse.wheel(0,-130);pg.wait_for_timeout(100);assert not slider.is_disabled()
  r=canvas.bounding_box();cx=r['x']+r['width']*.60;cy=r['y']+r['height']*.5;previous=int(slider.input_value())
  pg.mouse.move(cx,cy);pg.mouse.down();pg.mouse.move(cx-120,cy,steps=6);pg.mouse.up()
  assert int(slider.input_value())>=previous
  dlg.get_by_role('button',name='Restablecer').click();assert slider.is_disabled()
 assert not pg.evaluate("""()=>Object.values(localStorage).some(x=>typeof x==='string'&&x.includes('"voiceReview"'))""")
 rect=canvas.bounding_box();x=rect['x']+rect['width']*.45;y=rect['y']+rect['height']*.5
 # pinch using two touch pointers, then drag; test the actual canvas handlers
 def ev(kind,id,x,y): canvas.dispatch_event(kind,{'pointerId':id,'pointerType':'touch','button':0,'clientX':x,'clientY':y,'bubbles':True,'cancelable':True})
 ev('pointerdown',10,x-20,y);ev('pointerdown',11,x+20,y);ev('pointermove',11,x+95,y);ev('pointerup',11,x+95,y);ev('pointerup',10,x-20,y)
 assert not slider.is_disabled(),slider.input_value()
 before=int(slider.input_value());ev('pointerdown',12,x+20,y);ev('pointermove',12,x-60,y);ev('pointerup',12,x-60,y)
 assert int(slider.input_value())>=before,(before,slider.input_value())
 dlg.get_by_text('Lecturas aisladas',exact=True).click();dlg.get_by_text('Registro real',exact=True).click()
 pg.wait_for_timeout(100)
 # real render includes measured trace pixels, not just a static reference
 color=pg.evaluate("""()=>{const c=document.querySelector('#voiceReviewDialog canvas'),a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let good=0,near=0,far=0;for(let i=0;i<a.length;i+=4){if(a[i]<130&&a[i+1]>175&&a[i+2]>110)good++;if(a[i]>210&&a[i+1]>160&&a[i+2]<150)near++;if(a[i]>210&&a[i+1]<155&&a[i+2]>75)far++;}return {good,near,far}}""")
 print(mode,width,height,bounds,'colors',color,'errors',errors,flush=True)
 assert not errors,errors
 dlg.get_by_role('button',name='Cerrar').click();assert not dlg.count()
 pg.get_by_role('button',name='Ver resultados').click();pg.get_by_role('button',name='Revisar interpretación',exact=True).click();pg.locator('#voiceReviewDialog').wait_for(state='visible');pg.locator('#voiceReviewDialog').get_by_role('button',name='Cerrar').click()
 b.close()
