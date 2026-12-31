"""Run the actual Arcade module and real Canvas in a synthetic browser harness."""
import sys,tempfile,threading,http.server,functools
from pathlib import Path
from playwright.sync_api import sync_playwright
exe=sys.argv[1];html=Path('dist/index.html').read_text();i=html.index('function validMeter(v)');clock=html[html.rfind('(function(root)',0,i):html.index('</script>',html.index('root.PulsoTimeline=',i))]
start=html.index('function arcadeDebugEnabled()');end=html.index('function micSettingsSnapshot()',start);prefs=html[start:end]
js=Path('dist/piano-arcade.js').read_text();marker=' function updateRecordHud(points){';assert marker in js;js=js.replace(marker," window.qa.render=(t)=>{lastDraw=slowUntil=-Infinity;draw(t)};window.qa.finale=()=>waitFinale;window.qa.pulses=()=>waitPulses;window.qa.notes=()=>game?.states;\n"+marker)
with tempfile.TemporaryDirectory() as tmp:
 root=Path(tmp);(root/'arcade.js').write_text(js);(root/'arcade.css').write_text(Path('dist/piano-arcade.css').read_text());(root/'index.html').write_text('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font:16px system-ui}.button{font:inherit;padding:8px;border-radius:8px}.secondary{background:#fff;color:#172641}.primary{background:#ff8267;border:0}button[hidden]{display:none!important}</style><link rel="stylesheet" href="arcade.css"><script>'+clock+'</script><script>'+prefs+'</script><script src="arcade.js"></script><body></body>')
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=tmp));threading.Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/'
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox','--mute-audio'])
  for w,h,is_phone in [(414,896,True),(1024,768,False)]:
   p=b.new_page(viewport={'width':w,'height':h},screen={'width':w,'height':h},has_touch=True,is_mobile=True,user_agent='Mozilla/5.0 ('+('iPhone; CPU iPhone OS' if is_phone else 'iPad; CPU OS')+' 18_7 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1');errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.goto(url)
   p.evaluate('''()=>{window.qa={closes:[],records:[],alerts:[]};let context={state:'running',origin:performance.now(),paused:null,get currentTime(){return (this.paused??performance.now())/1000-this.origin/1000},resume(){if(this.paused){this.origin+=performance.now()-this.paused;this.paused=null}this.state='running';return Promise.resolve()},suspend(){this.paused=performance.now();this.state='suspended';return Promise.resolve()}};const prof={id:'qa',name:'QA'};const piece={title:'Synthetic Arcade QA',bpm:240,meter:[4,4],notation:{measureStarts:[0,4,8,12]}};const notes=[{midi:60,beat:0,duration:1},{midi:84,beat:1,duration:1},{midi:64,beat:8,duration:4}];qa.chart=PracticaArcade.challenge(piece,notes,[],PulsoTimeline.timeline(piece));qa.api=PracticaArcade.mount({profile:prof,profiles:()=>[prof],readRecords:()=>qa.records,writeRecord:r=>qa.records.push(r),getAudio:()=>context,prepare:async()=>{},sound:()=>null,release:()=>{},stopSound:()=>{},plan:()=>[],outputTime:a=>a.currentTime,notify:m=>qa.alerts.push(m),onClose:t=>qa.closes.push(t),readEffects:()=>true,readDebug:arcadeDebugEnabled,timbreLabel:'Piano'});qa.open=()=>qa.api.open(qa.chart);qa.open()}''')
   d=p.locator('#arcadeDialog');d.wait_for();assert p.locator('#arcadeRegisterMode').count()==0
   assert p.locator('#arcadeCompactChoice').is_visible()==is_phone
   assert p.locator('#arcadeDebugOption').is_hidden() and p.evaluate('arcadeDebugEnabled()')==False
   assert p.locator('#arcadeLibraryBack').is_visible();p.locator('#arcadeLibraryBack').click();d.wait_for(state='hidden');p.wait_for_function("qa.closes.at(-1)==='catalog'")
   p.evaluate('saveArcadeDebug(true);qa.open()');d.wait_for();assert p.locator('#arcadeDebugOption').is_visible()
   p.locator('#arcadeExit').click();d.wait_for(state='hidden');p.wait_for_function("qa.closes.at(-1)==='home'")
   p.evaluate('saveArcadeDebug(false);qa.open()');p.locator('#arcadeStart').click();p.locator('#tuneBegin').click(timeout=45000);p.locator('#arcadeGame').wait_for();assert p.locator('#arcadeLibraryBack').is_hidden()
   assert p.locator('#arcadeKeyboard .white').count()==(12 if is_phone else 15)
   p.locator('#arcadeExit').click();p.locator('#arcadeConfirm').wait_for();p.locator('#arcadeConfirmCancel').click();p.locator('#arcadeConfirm').wait_for(state='hidden')
   assert p.evaluate('qa.finale().at===2 && qa.finale().end===3')
   p.locator('#arcadeResult').wait_for(timeout=10000);assert p.locator('#arcadeDiagnosticPanel').is_hidden();assert p.locator('#arcadeLibraryBack').is_visible();p.locator('#arcadeBack').click();d.wait_for(state='hidden');p.wait_for_function("qa.closes.at(-1)==='catalog'")
   assert p.evaluate('qa.records.length')==1
   p.evaluate('qa.open()');p.locator('#arcadeStart').click();p.locator('#tuneBegin').click(timeout=45000);p.locator('#arcadeGame').wait_for();p.locator('#arcadeExit').click();p.locator('#arcadeConfirm').wait_for();p.locator('#arcadeConfirmApply').click();d.wait_for(state='hidden');p.wait_for_function("qa.closes.at(-1)==='home'");assert p.evaluate('qa.records.length')==1
   assert not errors,errors;assert p.evaluate('qa.alerts.length')==0
   print(f'PASS {w}x{h}: auto register, debug opt-in/off, direct back/home, active confirmation, result saved once, finale supported',flush=True);p.close()
  b.close()
 server.shutdown()
