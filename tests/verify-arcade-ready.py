"""Run the actual Arcade module and real Canvas in a synthetic browser harness."""
import sys,tempfile,threading,http.server,functools
from pathlib import Path
from playwright.sync_api import sync_playwright
exe=sys.argv[1];html=Path('dist/index.html').read_text();i=html.index('function validMeter(v)');clock=html[html.rfind('(function(root)',0,i):html.index('</script>',html.index('root.PulsoTimeline=',i))]
start=html.index('function arcadeDebugEnabled()');end=html.index('function micSettingsSnapshot()',start);prefs=html[start:end]
js=Path('dist/piano-arcade.js').read_text();marker=' function updateRecordHud(points){';assert marker in js;js=js.replace(marker," window.qa.render=(t)=>{lastDraw=slowUntil=-Infinity;draw(t)};window.qa.finale=()=>waitFinale;window.qa.pulses=()=>waitPulses;window.qa.notes=()=>game?.states;\n"+marker)
with tempfile.TemporaryDirectory() as tmp:
 root=Path(tmp);(root/'arcade.js').write_text(js);(root/'arcade.css').write_text(Path('dist/piano-arcade.css').read_text());(root/'index.html').write_text('<!doctype html><meta charset=utf-8><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font:16px system-ui}.button{font:inherit;padding:8px;border-radius:8px}.secondary{background:#fff;color:#172641}.primary{background:#ff8267;border:0}button[hidden]{display:none!important}</style><link rel="stylesheet" href="arcade.css"><script>'+clock+'</script><script>'+prefs+'</script><script src="arcade.js"></script><body></body>')
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=tmp));threading.Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/'
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox','--mute-audio'])
  for w,h,is_phone in [(390,844,True),(1024,768,False),(1366,800,False)]:
   p=b.new_page(viewport={'width':w,'height':h},screen={'width':w,'height':h},has_touch=w<1300,is_mobile=w<1300,user_agent=None if w>1300 else 'Mozilla/5.0 ('+('iPhone; CPU iPhone OS' if is_phone else 'iPad; CPU OS')+' 18_7 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1');errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.goto(url)
   p.evaluate('''()=>{window.qa={closes:[],records:[],alerts:[]};let context={state:'running',origin:performance.now(),paused:null,get currentTime(){return (this.paused??performance.now())/1000-this.origin/1000},resume(){if(this.paused){this.origin+=performance.now()-this.paused;this.paused=null}this.state='running';return Promise.resolve()},suspend(){this.paused=performance.now();this.state='suspended';return Promise.resolve()}};const prof={id:'qa',name:'QA'};const piece={title:'Synthetic Arcade QA',bpm:240,meter:[4,4],notation:{measureStarts:[0,4,8,12]}};const notes=[{midi:60,beat:0,duration:1},{midi:65,beat:1,duration:1},{midi:64,beat:8,duration:4}];qa.chart=PracticaArcade.challenge(piece,notes,[],PulsoTimeline.timeline(piece));qa.starts=0;qa.hits=0;qa.fast=false;qa.api=PracticaArcade.mount({profile:prof,profiles:()=>[prof],readRecords:()=>qa.records,writeRecord:r=>qa.records.push(r),getAudio:()=>context,prepare:async(a,c,progress)=>{qa.starts++;if(!qa.fast)await new Promise(r=>qa.finish=r)},sound:()=>{qa.hits++;return null},release:()=>{},stopSound:()=>{},plan:()=>[],outputTime:a=>a.currentTime,notify:m=>qa.alerts.push(m),onClose:t=>qa.closes.push(t),readEffects:()=>true,readDebug:arcadeDebugEnabled,timbreLabel:'Piano'});qa.open=()=>qa.api.open(qa.chart);qa.open()}''')
   p.set_default_timeout(4000)
   p.locator('#arcadeStart').click()
   p.locator('#arcadeTune').wait_for()
   assert p.locator('#arcadeKeyboard button').first.is_visible()
   assert p.locator('#tuneMeter').is_hidden()
   assert p.locator('#tuneBegin').is_hidden()
   assert p.evaluate('qa.hits===0')
   # Cancel a slow preparation, then ensure its stale callback cannot begin.
   p.evaluate('qa.stale=qa.finish')
   p.locator('#arcadeExit').click();p.locator('#arcadeDialog').wait_for(state='hidden')
   p.evaluate('qa.stale();qa.fast=true;qa.open()')
   p.locator('#arcadeStart').click()
   p.locator('#tuneBegin').wait_for()
   assert p.locator('#tuneTitle').inner_text()=='Todo preparado'
   p.wait_for_timeout(500);assert p.evaluate('qa.hits===0 && arcadeDialog.dataset.mode==="tuning"')
   p.evaluate("qa.hits=0")
   p.locator('#tuneBegin').click()
   p.wait_for_function("qa.hits>0 && arcadeDialog.dataset.mode==='playing'")
   # Complete short synthetic chart and retry: cached route must gate again.
   p.locator('#arcadeRetry').wait_for(timeout=18000)
   p.locator('#arcadeRetry').click();p.locator('#tuneBegin').wait_for()
   count=p.evaluate('qa.hits');p.wait_for_timeout(300)
   assert p.evaluate('qa.hits')==count and p.locator('#arcadeDialog').get_attribute('data-mode')=='tuning'
   p.locator('#tuneBegin').click();p.wait_for_function("arcadeDialog.dataset.mode==='playing'")
   assert not errors,errors
   p.close()
   print(w,h,'OK')
