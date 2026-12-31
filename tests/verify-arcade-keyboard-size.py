"""Arcade keyboard geometry via the actual lobby and tuning/start controls.
Original synthetic pitch sequences and an inert audio clock; no song downloads.
Usage: python verify-arcade-keyboard-size.py CHROMIUM SITE_DIST [OVERRIDE_DIST]
"""
import sys,tempfile,threading,http.server,functools
from pathlib import Path
from playwright.sync_api import sync_playwright
exe=sys.argv[1];base=Path(sys.argv[2]);candidate=Path(sys.argv[3]) if len(sys.argv)>3 else base
html=(base/'index.html').read_text();i=html.index('function validMeter(v)');clock=html[html.rfind('(function(root)',0,i):html.index('</script>',html.index('root.PulsoTimeline=',i))]
js=(candidate/'piano-arcade.js').read_text();css=(candidate/'piano-arcade.css').read_text()
setup='''()=>{window.qa={records:[],alerts:[],now:0};const ctx={state:'running',get currentTime(){return qa.now},resume(){this.state='running';return Promise.resolve()},suspend(){this.state='suspended';return Promise.resolve()}};const prof={id:'geometry',name:'QA Geometry'};const piece={title:'Synthetic original QA',bpm:92,meter:[4,4],notation:{measureStarts:[0,4,8]}};
 const fixture=pitches=>PracticaArcade.challenge(piece,pitches.map((midi,beat)=>({midi,beat,duration:.85})),[],PulsoTimeline.timeline(piece));qa.charts={narrow:fixture([60,64,67]),single:fixture([72,72,72]),wide:fixture([48,60,67,84]),native:{...fixture([60,64,67]),nativeMidi:{lyrics:[]}}};
 qa.api=PracticaArcade.mount({profile:prof,profiles:()=>[prof],readRecords:()=>qa.records,writeRecord:r=>qa.records.push(r),getAudio:()=>ctx,prepare:async(a,c,progress)=>{progress?.(40);return {start(){return {stop(){}}}}},sound:()=>null,release:()=>{},stopSound:()=>{},plan:()=>[],outputTime:a=>a.currentTime,notify:m=>qa.alerts.push(m),readEffects:()=>true,timbreLabel:'Piano'});qa.open=kind=>qa.api.open(qa.charts[kind]);}'''
geom='''()=>{const dialog=document.querySelector('#arcadeDialog'),k=document.querySelector('#arcadeKeyboard'),r=k.getBoundingClientRect(),c=document.querySelector('#arcadeCanvas').getBoundingClientRect(),white=[...k.querySelectorAll('.white')],black=[...k.querySelectorAll('.black')];return {dialogW:dialog.clientWidth,dialogH:dialog.clientHeight,width:r.width,height:r.height,white: white[0].getBoundingClientRect().width,whiteHeight:white[0].getBoundingClientRect().height,blackHeight:black[0].getBoundingClientRect().height,whites:white.length,flanks:document.querySelectorAll('.arcade-inactive-key').length,stageWidth:c.width,stageHeight:c.height,margin:r.left-c.left}}'''
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 root=Path(tmp);(root/'arcade.js').write_text(js);(root/'arcade.css').write_text(css);(root/'index.html').write_text('<!doctype html><meta charset=utf-8><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font:16px system-ui}.button{font:inherit;padding:8px;border-radius:8px}.secondary{background:#fff;color:#172641}.primary{background:#ff8267;border:0}button[hidden]{display:none!important}</style><link rel="stylesheet" href="arcade.css"><script>'+clock+'</script><script src="arcade.js"></script>')
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=tmp));threading.Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/'
 browser=pw.chromium.launch(executable_path=exe,args=['--no-sandbox','--mute-audio'])
 for w,h,kind in [(414,896,'phone'),(390,844,'phone'),(768,1024,'tablet'),(1180,820,'tablet'),(1440,900,'desktop'),(640,720,'desktop')]:
  ua=None if kind=='desktop' else 'Mozilla/5.0 ('+('iPhone; CPU iPhone OS' if kind=='phone' else 'iPad; CPU OS')+' 18_7 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'
  page=browser.new_page(viewport={'width':w,'height':h},screen={'width':w,'height':h},has_touch=kind!='desktop',is_mobile=kind!='desktop',device_scale_factor=2 if kind=='phone' else 1,user_agent=ua);errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.goto(url);page.evaluate(setup)
  heights=[];widths=[]
  for song in ['narrow','single','wide','native']:
   page.evaluate('(song)=>qa.open(song)',song);page.locator('#arcadeStart').click()
   if song=='native':
    page.locator('#tuneBegin').wait_for();tuned=page.evaluate(geom);heights.append(tuned['height'])
   page.locator('#tuneBegin').click()
   page.wait_for_function("arcadeDialog.dataset.mode==='playing'");v=page.evaluate(geom);heights.append(v['height']);widths.append(v['white']);assert abs(v['stageWidth']-v['dialogW'])<1,v
   assert abs(v['blackHeight']/v['whiteHeight']-.62)<.015,v
   assert v['stageHeight']>v['height'],v
   if kind=='phone':
    assert v['whites']==12 and v['flanks']==0,v
    assert abs(v['white']-w/12)<1 and abs(v['height']-w/12*4.3)<1,v
   if song=='native':assert abs(tuned['height']-v['height'])<1 and abs(tuned['white']-v['white'])<1,(tuned,v)
   page.locator('#arcadeExit').click();page.locator('#arcadeConfirm').wait_for();# pause window, confirm exit
   # current dialog may have multiple pause actions; use the actual exit confirmation.
   if page.locator('#arcadeConfirmApply').is_visible():page.locator('#arcadeConfirmApply').click()
   else:raise AssertionError('No exit confirmation')
   page.wait_for_function("!arcadeDialog.open");
  assert max(heights)-min(heights)<1,(kind,w,heights);print('PASS',kind,w,h,'heights',heights,'whiteWidths',widths,flush=True)
  # Reproduce a provisional inflated width measurement on native loading.
  # This is a deterministic stress case, not a claim about a real iPhone driver.
  if kind=='phone':
   page.evaluate("qa.open('native');Object.defineProperty(arcadeKeyboard,'clientWidth',{configurable:true,get:()=>innerWidth*2})")
   page.locator('#arcadeStart').click();page.locator('#tuneBegin').wait_for();before=page.evaluate(geom)
   page.evaluate("delete arcadeKeyboard.clientWidth")
   page.locator('#tuneBegin').click();page.wait_for_function("arcadeDialog.dataset.mode==='playing'");after=page.evaluate(geom)
   assert abs(before['height']-w/12*4.3)<1 and abs(after['height']-w/12*4.3)<1,(before,after)
   print('PASS provisional width stress',before['height'],after['height'],flush=True)
   page.locator('#arcadeExit').click();page.locator('#arcadeConfirmApply').click();page.wait_for_function('!arcadeDialog.open')
   # Phone rotation is intentionally blocked, not a second geometry profile.
   page.set_viewport_size({'width':h,'height':w});page.evaluate("qa.open('narrow')");assert page.locator('#arcadeRotate').is_visible() and not page.locator('#arcadeGame').is_visible()
   page.set_viewport_size({'width':w,'height':h});page.locator('#arcadeStart').click();page.locator('#tuneBegin').click();page.wait_for_function("arcadeDialog.dataset.mode==='playing'");rot=page.evaluate(geom);assert abs(rot['height']-w/12*4.3)<1,rot;print('PASS phone rotation returns correct height',rot['height'],flush=True)
  assert not errors,errors;assert not page.evaluate('qa.alerts'),page.evaluate('qa.alerts');page.close()
 browser.close();server.shutdown()
