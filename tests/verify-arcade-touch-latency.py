"""Deterministic Arcade input clock integration, original isolated exercise.
Runs actual browser DOM, native TouchEvent path, PC and synthetic Web MIDI.
Usage: python verify-arcade-touch-latency.py CHROMIUM BASE_DIST OVERRIDE_DIST
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,tempfile,threading,http.server,functools,math
exe,base,candidate=sys.argv[1:4];base=Path(base);candidate=Path(candidate)
html=(base/'index.html').read_text();i=html.index('function validMeter(v)');clock=html[html.rfind('(function(root)',0,i):html.index('</script>',html.index('root.PulsoTimeline=',i))]
js=(candidate/'piano-arcade.js').read_text();marker=' function updateRecordHud(points){';assert marker in js
js=js.replace(marker," window.qa.state=()=>game?.states;window.qa.chartNow=()=>chart;window.qa.start=()=>start;window.qa.presses=()=>[...presses];window.qa.metrics=()=>game?.metrics();window.qa.map=()=>[...physicalKeys];window.qa.offset=()=>touchOffsetMs;window.qa.lags=()=>touchLatencies.slice();window.qa.result=()=>result;window.qa.audioEnded=()=>audioInputEnded;\n"+marker)
setup='''()=>{window.qa={records:[],alerts:[],sounds:[],released:[],now:100,setting:0,reads:0};const ctx={state:'running',get currentTime(){return qa.now},resume(){this.state='running';return Promise.resolve()},suspend(){this.state='suspended';return Promise.resolve()}};const prof={id:'latency',name:'QA Latency'};const piece={title:'Synthetic original QA',bpm:60,meter:[4,4],notation:{measureStarts:[0,4]}};
 const fixture=notes=>PracticaArcade.challenge(piece,notes,[],PulsoTimeline.timeline(piece));qa.chart=fixture([{midi:60,beat:0,duration:1},{midi:64,beat:1,duration:1},{midi:67,beat:2,duration:1},{midi:65,beat:3,duration:1}]);
 const api=qa.api=PracticaArcade.mount({profile:prof,profiles:()=>[prof],readRecords:()=>qa.records,writeRecord:r=>qa.records.push(r),getAudio:()=>ctx,prepare:async()=>{},sound:(m,t,d,k,id)=>{qa.sounds.push({m,t,d,k,id});return null;},release:id=>qa.released.push({id,t:qa.now}),stopSound:()=>{},plan:()=>[],outputTime:(a,e)=>Number.isFinite(e?.__rawAt)?e.__rawAt:qa.now,notify:m=>qa.alerts.push(m),readEffects:()=>true,timbreLabel:'Piano',readTouchLatency:()=>{qa.reads++;return qa.setting}});qa.open=()=>api.open(qa.chart);
 qa.touch=(type,m,id,raw,receipt=raw,stamp=(qa.start()+raw)*1000)=>{qa.now=qa.start()+receipt;const key=document.querySelector(`#arcadeKeyboard [data-midi="${m}"]`),r=key.getBoundingClientRect(),t=new Touch({identifier:id,target:key,clientX:r.x+r.width/2,clientY:r.y+r.height*.86}),e=new TouchEvent(type,{bubbles:true,cancelable:true,changedTouches:[t],touches:type==='touchend'?[]:[t],targetTouches:type==='touchend'?[]:[t]});Object.defineProperty(e,'__rawAt',{value:qa.start()+raw});Object.defineProperty(e,'timeStamp',{value:stamp});key.dispatchEvent(e);};
 qa.expected=(at,elapsed,release=false)=>{const j=PracticaArcade.judge(qa.chartNow());j.on(60,at,'x');if(release)j.off('x',at+elapsed);else j.tick(at+elapsed);return j.states[0].durationCredit;};}'''
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
with tempfile.TemporaryDirectory() as td,sync_playwright() as pw:
 tmp=Path(td);(tmp/'arcade.js').write_text(js);(tmp/'arcade.css').write_text((base/'piano-arcade.css').read_text());(tmp/'midi.js').write_text((base/'piano-midi.js').read_text());(tmp/'index.html').write_text('<!doctype html><meta charset=utf-8><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font:16px system-ui}.button{font:inherit;padding:8px;border-radius:8px}</style><link rel="stylesheet" href="arcade.css"><script>'+clock+'</script><script src="midi.js"></script><script src="arcade.js"></script>')
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=td));threading.Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/'
 browser=pw.chromium.launch(executable_path=exe,args=['--no-sandbox','--mute-audio']);page=browser.new_page(viewport={'width':414,'height':896},screen={'width':414,'height':896},has_touch=True,is_mobile=True,user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1');errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.goto(url);page.evaluate(setup)
 def start(p,offset):
  p.evaluate('(x)=>{qa.setting=x;qa.open()}',offset);p.locator('#arcadeStart').click();p.locator('#tuneBegin').click();p.wait_for_function("arcadeDialog.dataset.mode==='playing'")
 def exit(p):
  p.locator('#arcadeExit').click();p.locator('#arcadeConfirm').wait_for();p.locator('#arcadeConfirmApply').click();p.wait_for_function('!arcadeDialog.open')
 for offset in [150,-150,0,250,-250]:
  start(page,offset);assert page.evaluate('qa.offset()')==offset
  raw=offset/1000;page.evaluate('(r)=>qa.touch("touchstart",60,1,r)',raw)
  assert abs(page.evaluate('qa.state()[0].attack'))<1e-8
  assert page.locator('#arcadeKeyboard [data-midi="60"]').evaluate("e=>e.classList.contains('is-held')")
  assert page.evaluate('qa.lags().length')==1 and abs(page.evaluate('qa.lags()[0]'))<1e-8
  page.evaluate('(r)=>{qa.now=qa.start()+r+.30;qa.setting=99}',raw);page.wait_for_timeout(60)
  actual,expected=page.evaluate('[qa.state()[0].durationCredit,qa.expected(0,.30)]');assert abs(actual-expected)<1e-8,(offset,actual,expected)
  page.evaluate('(r)=>qa.touch("touchend",60,1,r+.8)',raw)
  assert abs(page.evaluate('qa.state()[0].durationCredit - qa.expected(0,.8,true)'))<1e-8
  assert page.evaluate('qa.state()[0].status')=='good' and page.evaluate('qa.presses().length')==0,page.evaluate('[qa.state()[0],qa.presses(),qa.lags(),qa.released,qa.offset()]')
  assert abs(page.evaluate('qa.sounds.findLast(s=>s.k==="key").t-qa.start()')-raw)<1e-8
  assert abs(page.evaluate('qa.released.at(-1).t-qa.start()')-(raw+.8))<1e-8
  exit(page);print('PASS offset',offset,'attack, hold clock, release, snapshot, raw audio time',flush=True)
 # Stale contact timestamp must be repaired from raw receipt and sample.
 start(page,150);page.evaluate('qa.touch("touchstart",60,1,.15,.17,1000);qa.touch("touchstart",64,2,.15,1.17,1000)')
 # First lag=20ms; second repaired at receipt 1.17-0.02 and corrected -0.15.
 assert abs(page.evaluate('qa.state()[1].attack')-1)<1e-8 and page.evaluate('qa.lags().length')==1 and abs(page.evaluate('qa.lags()[0]')-.02)<1e-8,page.evaluate('[qa.state(),qa.lags()]')
 page.evaluate('qa.touch("touchend",60,1,.15,1.02,1000);qa.touch("touchend",64,2,1.95,1.95,2000)');exit(page);print('PASS stale multi-touch repaired before calibration; samples remain uncorrected')
 # Both signs keep exact final sound release deadline and coherent held-note finish.
 for offset in [250,-250]:
  start(page,offset);r=offset/1000;page.evaluate('(r)=>qa.touch("touchstart",65,4,3+r)',r)
  page.evaluate('qa.now=qa.start()+qa.chartNow().duration+.31');page.wait_for_timeout(60)
  assert abs(page.evaluate('qa.released.at(-1).t-qa.start()-qa.chartNow().duration')-.31)<1e-8
  if offset>0:assert page.evaluate('qa.result()===null && qa.audioEnded() && qa.presses().length===1')
  else:assert page.evaluate('qa.result()!==null && qa.presses().length===0')
  page.evaluate('qa.now=qa.start()+qa.chartNow().duration+.56');page.wait_for_timeout(60)
  assert page.evaluate('qa.result().correct')==1 and page.evaluate('qa.result().missed')==3
  page.evaluate('qa.now=qa.start()+qa.chartNow().duration+5');page.locator('#arcadeResult').wait_for();assert page.evaluate('qa.records.at(-1).code===qa.chart.code')
  page.locator('#arcadeExit').click();page.wait_for_function('!arcadeDialog.open');print('PASS held ending',offset,'score frozen coherently, sound cut at raw deadline')
 assert not errors,errors;assert not page.evaluate('qa.alerts'),page.evaluate('qa.alerts');page.close()
 # Desktop PC and MIDI must never read/apply a manual touch correction.
 p=browser.new_page(viewport={'width':1440,'height':900});errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.goto(url)
 p.evaluate('''()=>{const port=Object.assign(new EventTarget(),{id:'piano',name:'Synthetic MIDI',state:'connected',connection:'closed',open(){this.connection='open';return Promise.resolve()},close(){this.connection='closed';return Promise.resolve()}});const access=Object.assign(new EventTarget(),{inputs:new Map([[port.id,port]])});Object.defineProperty(navigator,'requestMIDIAccess',{value:()=>Promise.resolve(access),configurable:true});window.qaMidi=bytes=>{const e=new Event('midimessage');Object.defineProperty(e,'data',{value:bytes});port.dispatchEvent(e)};}''');p.evaluate(setup)
 for mode in ['pc','midi']:
  p.evaluate('qa.setting=250;qa.open()');p.locator('#arcadeLobbyOptions').evaluate('d=>d.open=true');p.locator('#arcadeInput').select_option(mode)
  if mode=='midi':p.wait_for_function("document.querySelector('#arcadeMidiDevice').value==='piano'")
  p.locator('#arcadeStart').click();p.locator('#tuneBegin').click();p.wait_for_function("arcadeDialog.dataset.mode==='playing'");assert p.evaluate('qa.offset()===0&&qa.reads===0')
  p.evaluate('qa.now=qa.start()');code=p.evaluate('qa.map().find(([k,v])=>v.m===60)?.[0]')
  if mode=='pc':p.keyboard.down(code)
  else:p.evaluate('qaMidi([144,60,90])')
  assert abs(p.evaluate('qa.state()[0].attack'))<.015
  p.evaluate('qa.now=qa.start()+.8')
  if mode=='pc':p.keyboard.up(code)
  else:p.evaluate('qaMidi([128,60,0])')
  assert p.evaluate('qa.state()[0].status')=='good' and p.evaluate('qa.presses().length')==0
  exit(p);print('PASS',mode,'unchanged attack/release',flush=True)
 assert not errors,errors;assert not p.evaluate('qa.alerts'),p.evaluate('qa.alerts');p.close();browser.close();server.shutdown()
