"""Synthetic two-staff score, real UI and AudioContext; emulate iOS startup faults.
No physical iPhone or Safari claim. Test engine path injectable via environment."""
from playwright.sync_api import sync_playwright
import sys,os
xml='''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA audio recovery</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'''+('<note><pitch><step>D</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>'*4)+'''<backup><duration>4</duration></backup><note><pitch><step>A</step><octave>3</octave></pitch><duration>4</duration><voice>2</voice><type>whole</type><staff>2</staff></note></measure></part></score-partwise>'''
init='''window.qa={contexts:[], errors:[], starts:0};addEventListener('unhandledrejection',e=>qa.errors.push(String(e.reason)));const C=window.AudioContext||window.webkitAudioContext;if(C){window.AudioContext=class extends C{constructor(...a){super(...a);qa.contexts.push(this)}};qa.resume=C.prototype.resume;qa.prototype=C.prototype;}const A=window.AudioParam?.prototype;if(A){const start=A.setValueAtTime;A.setValueAtTime=function(v,t){if(v===.0001)qa.starts++;return start.call(this,v,t)}}'''
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ['PRACTICA_CHROMIUM_PATH'],args=['--no-sandbox']);
 for fault in os.environ.get('PRACTICA_FAULTS','pending-resume,rejected-resume,suspended-mid-load,failed-bank,slow-bank,normalization').split(','):
  pg=b.new_page(viewport={'width':414,'height':896},has_touch=True,is_mobile=True,service_workers='block');pg.add_init_script(init);errs=[];pg.on('pageerror',lambda e:errs.append(str(e)));pg.goto(sys.argv[1]);pg.locator('input[name=name]').fill('QA local');pg.locator('select[name=instrument]').select_option('piano')
  with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
  pg.wait_for_timeout(500)
  if pg.locator('#pianoSoundWelcome').is_visible():
   pg.locator('#pianoSoundWelcomeKeep' if 'bank' in fault else '#pianoSoundWelcomeDownload').click();pg.locator('#pianoSoundWelcome').wait_for(state='hidden',timeout=90000)
  pg.locator('[data-page=library]').click();pg.locator('#files').set_input_files({'name':'test-audio.musicxml','mimeType':'application/xml','buffer':xml.encode()});pg.locator('#scoreMetadataDialog').wait_for(timeout=60000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(state='visible');pg.locator('#sheetListen').click();pg.locator('#playerPlay').wait_for(timeout=60000)
  if 'bank' in fault:
   # Simulate previously selected optional bank with no resident decoded data.
   pg.evaluate("PulsoTimbres.setPianoBank('salamander')")
   if fault=='failed-bank':pg.route('**/sounds/salamander-v1/**',lambda r:r.abort())
   else:pg.route('**/sounds/salamander-v1/**',lambda r:None)
  if fault in ('pending-resume','rejected-resume','suspended-mid-load'):
   # Explicit optional download no longer creates the live context.
   pg.locator('#playerPlay').click();pg.wait_for_function('qa.starts>0',timeout=12000);pg.locator('#playerStop').click();pg.evaluate('()=>{qa.starts=0}')
  if fault in ('pending-resume','rejected-resume'):
   pg.evaluate("async f=>{await qa.contexts[0].suspend();qa.prototype.resume=function(){return f==='pending-resume'?new Promise(()=>{}):Promise.reject(Error('synthetic denied'))}}",fault)
  if fault=='suspended-mid-load':
   pg.evaluate("()=>{qa.prepare=PulsoTimbres.prepareScore;PulsoTimbres.prepareScore=async(...a)=>{const r=await qa.prepare(...a);await a[0].suspend();qa.prototype.resume=()=>new Promise(()=>{});return r;}}")
  if fault=='normalization':pg.evaluate("window.PracticaOutput={...PracticaOutput,preparePerformance(){throw Error('synthetic estimator failure')}}")
  pg.locator('#playerPlay').click()
  if fault in ('pending-resume','rejected-resume','suspended-mid-load'):
   pg.wait_for_function("qa.starts>0 || (document.querySelector('#playerPlay').dataset.playing==='false' && document.querySelector('#status').textContent.includes('Pulsa Reproducir'))",timeout=12000)
   recovered=pg.evaluate('qa.starts>0')
   if recovered:assert pg.evaluate('qa.contexts.length')>=2,fault
   pg.evaluate("()=>{qa.prototype.resume=qa.resume}")
   if fault=='suspended-mid-load':pg.evaluate("()=>{PulsoTimbres.prepareScore=qa.prepare}")
   if not recovered:pg.locator('#playerPlay').click()
  pg.wait_for_function('qa.starts>0',timeout=12000);pg.wait_for_function("document.querySelector('#playerPlay').dataset.playing==='false'",timeout=12000)
  result=pg.evaluate("()=>({starts:qa.starts,errors:qa.errors,bank:PulsoTimbres.pianoBank,fallback:PulsoTimbres.pianoFallback,status:document.querySelector('#status').textContent,position:document.querySelector('#playerPosition').textContent})");print(fault,result,errs,flush=True)
  assert not errs and not result['errors'] and result['starts']>=4 and 'terminada' in result['status'].lower(),result
  if 'bank' in fault:assert result['bank']=='salamander' and result['fallback'] in ('basic','msbasic','fluidr3'),result
  pg.close()
 b.close()
