"""Synthetic two-staff score, real UI and AudioContext; emulate iOS startup faults.
No physical iPhone or Safari claim. Test engine path injectable via environment."""
from playwright.sync_api import sync_playwright
import sys,os
xml='''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA lock clock</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'''+('<note><pitch><step>D</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>'*4)+'''<backup><duration>4</duration></backup><note><pitch><step>A</step><octave>3</octave></pitch><duration>4</duration><voice>2</voice><type>whole</type><staff>2</staff></note></measure></part></score-partwise>'''
init='''window.qa={contexts:[], errors:[], starts:0};addEventListener('unhandledrejection',e=>qa.errors.push(String(e.reason)));const C=window.AudioContext||window.webkitAudioContext;if(C){window.AudioContext=class extends C{constructor(...a){super(...a);qa.contexts.push(this)}};qa.resume=C.prototype.resume;qa.prototype=C.prototype;}const A=window.AudioParam?.prototype;if(A){const start=A.setValueAtTime;A.setValueAtTime=function(v,t){if(v===.0001)qa.starts++;return start.call(this,v,t)}}'''

import re,threading,http.server,functools
from pathlib import Path
score=re.search(r'<measure number="1">(.*?)</measure>',xml).group(1)
body=re.sub(r'<attributes>.*?</attributes>','',score)
xml=xml.replace('</part></score-partwise>',''.join(f'<measure number="{i}">{body}</measure>' for i in range(2,9))+'</part></score-partwise>')
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=os.environ.get('PRACTICA_QA_SITE',str(Path(__file__).resolve().parents[1]/'dist'))))
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('PRACTICA_CHROMIUM_PATH'),args=['--no-sandbox'])
 for fault in ('stuck-running-immediate','stuck-running','suspended','background-healthy','visible-stall','paused-stuck-no-activation'):
  pg=b.new_page(viewport={'width':414,'height':896},has_touch=True,is_mobile=True,service_workers='block',user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1');pg.add_init_script(init);errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
  pg.goto(f'http://127.0.0.1:{server.server_port}/');pg.locator('input[name=name]').fill('QA local');pg.locator('select[name=instrument]').select_option('piano')
  with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
  pg.wait_for_timeout(500)
  if pg.locator('#pianoSoundWelcome').is_visible():
   pg.locator('#pianoSoundWelcomeKeep').click();pg.locator('#pianoSoundWelcome').wait_for(state='hidden',timeout=90000)
  pg.locator('[data-page=library]').click();pg.locator('#files').set_input_files({'name':'test-audio.musicxml','mimeType':'application/xml','buffer':xml.encode()});pg.locator('#scoreMetadataDialog').wait_for(timeout=60000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(state='visible');pg.locator('#sheetListen').click();pg.locator('#playerPlay').wait_for(timeout=60000)
  if fault=='background-healthy':pg.evaluate("document.getElementById('listenBackground').checked=true")
  pg.locator('#playerPlay').click();pg.wait_for_function('qa.starts>0',timeout=20000);pg.wait_for_function("document.querySelector('#playerPosition').textContent.startsWith('0:01')")
  snapshot="()=>({n:qa.contexts.length,state:qa.contexts.at(-1).state,currentTime:qa.contexts.at(-1).currentTime,status:document.querySelector('#status').textContent,play:document.querySelector('#playerPlay').dataset.playing,position:document.querySelector('#playerPosition').textContent,seek:Number(document.querySelector('#playerSeek').value)})"
  before=pg.evaluate(snapshot)
  if fault=='paused-stuck-no-activation':
   pg.locator('#playerPlay').click()
   pg.evaluate("async()=>{await qa.contexts[0].suspend();Object.defineProperty(qa.contexts[0],'state',{configurable:true,value:'running'});Object.defineProperty(navigator,'userActivation',{configurable:true,value:{isActive:false}})}")
  if fault not in ('visible-stall','paused-stuck-no-activation'):
   pg.evaluate("()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'))}")
  if fault in ('stuck-running-immediate','stuck-running'):pg.evaluate("async()=>{await qa.contexts[0].suspend();Object.defineProperty(qa.contexts[0],'state',{configurable:true,value:'running'})}")
  if fault=='suspended':pg.evaluate("async()=>{await qa.contexts[0].suspend()}")
  if fault=='visible-stall':pg.evaluate("async()=>{Object.defineProperty(qa.contexts[0],'state',{configurable:true,value:'running'});await qa.contexts[0].suspend()}")
  pg.wait_for_timeout(1900 if fault=='visible-stall' else 500)
  if fault not in ('visible-stall','paused-stuck-no-activation'):
   pg.evaluate("()=>{Object.defineProperty(document,'hidden',{configurable:true,value:false});document.dispatchEvent(new Event('visibilitychange'))}")
   if fault!='stuck-running-immediate':pg.wait_for_timeout(220)
  paused=pg.evaluate(snapshot)
  if fault!='background-healthy':
   assert paused['play']=='false',(fault,paused)
   assert abs(paused['seek']-before['seek'])<=20,(fault,before,paused)
   count=pg.evaluate('qa.starts');pg.locator('#playerPlay').click()
   if fault=='paused-stuck-no-activation':
    pg.wait_for_function("document.querySelector('#playerPlay').dataset.playing==='false' && document.querySelector('#status').textContent.includes('Pulsa Reproducir')")
    assert pg.evaluate('qa.starts')==count
    pg.locator('#playerPlay').click()
   pg.wait_for_function('qa.starts>'+str(count),timeout=10000)
   initial=pg.evaluate(snapshot);assert abs(initial['seek']-paused['seek'])<=10,(fault,paused,initial)
  pg.wait_for_function("document.querySelector('#playerPlay').dataset.playing==='true'",timeout=12000)
  pg.wait_for_timeout(2600)
  after=pg.evaluate(snapshot)
  assert after['play']=='true' and after['seek']>paused['seek']+20,(fault,paused,after)
  assert after['n']==(2 if fault in ('stuck-running-immediate','stuck-running','visible-stall','paused-stuck-no-activation') else 1),(fault,after)
  assert not errs,errs
  print(fault,before,paused,after,'PASS',flush=True)
  pg.close()
 b.close()
