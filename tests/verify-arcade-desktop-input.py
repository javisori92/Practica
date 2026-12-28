"""Original synthetic fixtures: actual Arcade canvas, physical input and responsive keyboard geometry."""
import sys,tempfile,threading,http.server,functools,shutil
from pathlib import Path
from playwright.sync_api import sync_playwright
base=Path(sys.argv[2] if len(sys.argv)>2 else 'dist')
html=(base/'index.html').read_text();i=html.index('function validMeter(v)');clock=html[html.rfind('(function(root)',0,i):html.index('</script>',html.index('root.PulsoTimeline=',i))]
js=(base/'piano-arcade.js').read_text();marker=' function updateRecordHud(points){';assert marker in js
js=js.replace(marker," window.qa.render=(t)=>{lastDraw=slowUntil=-Infinity;draw(t)};window.qa.register=()=>displayRegister;window.qa.map=()=>[...physicalKeys];window.qa.chartNow=()=>chart;window.qa.start=()=>start;window.qa.presses=()=>[...presses];window.qa.metrics=()=>game?.metrics();window.qa.geom=()=>laneGeometry();\n"+marker)
setup='''()=>{window.qa={records:[],alerts:[],sounds:[],released:[],now:0};const context={state:'running',get currentTime(){return qa.now},resume(){this.state='running';return Promise.resolve()},suspend(){this.state='suspended';return Promise.resolve()}};const prof={id:'qa',name:'QA'};const piece={title:'Synthetic Arcade QA',bpm:120,meter:[4,4],notation:{measureStarts:[0,4,8]}};
 const fixture=pitches=>PracticaArcade.challenge(piece,pitches.map((midi,beat)=>({midi,beat,duration:.85})),[],PulsoTimeline.timeline(piece));qa.narrow=fixture([60,62,64,65,67]);qa.wide=fixture([60,84,64]);qa.records.push({code:qa.narrow.code,title:qa.narrow.title,points:777,best:3,when:1});
 const api=qa.api=PracticaArcade.mount({profile:prof,profiles:()=>[prof],readRecords:()=>qa.records,writeRecord:r=>qa.records.push(r),getAudio:()=>context,prepare:async()=>{},sound:(m,t,d,k,id)=>{qa.sounds.push({m,t,d,k,id});return null;},release:id=>qa.released.push(id),stopSound:()=>{},plan:()=>[],outputTime:a=>a.currentTime,notify:m=>qa.alerts.push(m),readEffects:()=>true,timbreLabel:'Piano'});qa.open=(kind='narrow')=>api.open(qa[kind]);qa.open();}'''
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a): pass
with tempfile.TemporaryDirectory() as tmp:
 root=Path(tmp);(root/'arcade.js').write_text(js);(root/'arcade.css').write_text((base/'piano-arcade.css').read_text());midi_path=base/'piano-midi.js'
 if not midi_path.exists(): midi_path=Path('../../practica177/dist/piano-midi.js')
 if not midi_path.exists(): midi_path=Path('../practica177/dist/piano-midi.js')
 (root/'midi.js').write_text(midi_path.read_text())
 (root/'index.html').write_text('''<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font:16px system-ui}.button{font:inherit;padding:8px;border-radius:8px}.secondary{background:#fff;color:#172641}.primary{background:#ff8267;border:0}button[hidden]{display:none!important}</style><link rel="stylesheet" href="arcade.css"><script>'''+clock+'''</script><script src="midi.js"></script><script src="arcade.js"></script>''')
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=tmp));threading.Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/'
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
  p=b.new_page(viewport={'width':1440,'height':900});errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.goto(url)
  # Simulated provider, actual PianoMIDI adapter (no physical MIDI claim).
  p.evaluate('''()=>{const port=Object.assign(new EventTarget(),{id:'piano',name:'Synthetic MIDI',state:'connected',connection:'closed',open(){this.connection='open';return Promise.resolve()},close(){this.connection='closed';return Promise.resolve()}});const access=Object.assign(new EventTarget(),{inputs:new Map([[port.id,port]])});Object.defineProperty(navigator,'requestMIDIAccess',{value:()=>Promise.resolve(access),configurable:true});window.qaPort=port;window.qaMidi=(bytes)=>{const e=new Event('midimessage');Object.defineProperty(e,'data',{value:bytes});port.dispatchEvent(e);};}''')
  p.evaluate(setup);d=p.locator('#arcadeDialog');d.wait_for();assert d.get_attribute('data-input')=='pc';assert p.locator('#arcadeInput').input_value()=='pc';assert 'Teclado del ordenador' in p.locator('#arcadeRankHeading').inner_text();assert '777' not in p.locator('#arcadeRanks').inner_text()
  p.locator('#arcadeInput').select_option('touch');assert '777' in p.locator('#arcadeRanks').inner_text();assert p.evaluate('qa.chartNow().code===qa.narrow.code')
  p.locator('#arcadeInput').select_option('pc');p.locator('#arcadeStart').click();p.locator('#arcadeGame').wait_for();assert p.locator('#arcadeKeyboard .white').count()==12;assert p.locator('.arcade-inactive-key.white').count()>=4;assert p.locator('.arcade-inactive-key[data-midi]').count()==0
  assert p.evaluate('qa.chartNow().code===qa.narrow.code && JSON.stringify(qa.chartNow().register)===JSON.stringify(qa.narrow.register)');layout=p.evaluate('''()=>{const r=qa.register(),g=qa.geom(),c=document.querySelector('#arcadeCanvas').getBoundingClientRect();return {width:g.width,left:g.left,total:c.width,white:g.width/r.whites,delta:Math.max(...r.keys.map(k=>Math.abs(document.querySelector(`#arcadeKeyboard [data-midi="${k.m}"]`).getBoundingClientRect().left-c.left-g.x(k.x))))}}''');assert layout['white']<=56.1 and layout['delta']<1 and abs(layout['left']-(layout['total']-layout['width'])/2)<1,layout
  p.evaluate('qa.now=qa.start()+.001;qa.render(.001);document.querySelector("#arcadeCount").hidden=true');p.screenshot(path='/tmp/p178-arcade-pc-desktop.png');print('PC geometry',layout)
  # Resizing a live desktop window changes presentation only, not the chart or mapped register.
  initialMap=p.evaluate('qa.map()');p.set_viewport_size({'width':640,'height':720});p.wait_for_function('document.querySelector("#arcadeKeyboard").clientWidth<=640');assert p.evaluate('qa.map()')==initialMap and p.evaluate('qa.chartNow().code===qa.narrow.code');assert abs(p.locator('#arcadeKeyboard').bounding_box()['width']-640)<1
  p.set_viewport_size({'width':1440,'height':900});p.wait_for_function('document.querySelector("#arcadeKeyboard").clientWidth===672');assert p.evaluate('qa.map()')==initialMap
  # Correct attack/release using the physical label, repeated keydown ignored.
  code=p.evaluate('qa.map().find(([k,v])=>v.m===60)[0]');p.evaluate('qa.now=qa.start()+.01');p.keyboard.down(code);assert p.locator('[data-midi="60"]').evaluate("e=>e.classList.contains('is-held')");p.keyboard.down(code);assert p.evaluate('qa.presses().length')==1
  p.evaluate('qa.now=qa.start()+.44');p.keyboard.up(code);assert p.evaluate('qa.presses().length')==0;assert p.evaluate('qa.metrics().correct')==1
  # No mixed input in PC mode. A click on a mapped key is not a PC attack.
  p.locator('[data-midi="62"]').click();assert p.evaluate('qa.presses().length')==0
  p.evaluate('qa.now=qa.start()+.51');second=p.evaluate('qa.map().find(([k,v])=>v.m===62)[0]');p.keyboard.down(second);p.evaluate('window.dispatchEvent(new Event("blur"))');assert p.evaluate('qa.presses().length')==0;p.keyboard.up(second)
  # Result stored independently; legacy tactile row remains present.
  p.evaluate('qa.now=qa.start()+qa.chartNow().duration+1');p.locator('#arcadeResult').wait_for();assert p.evaluate('qa.records.some(r=>r.input==="pc")&&qa.records.some(r=>!r.input&&r.points===777)')
  p.locator('#arcadeBack').click();d.wait_for(state='hidden');p.evaluate('qa.open("wide")');assert p.evaluate('qa.chartNow().variant==="compact"&&qa.chartNow().register.whites===12&&qa.chartNow().code===PracticaArcade.compactChart(qa.wide,12).code');p.locator('#arcadeInput').select_option('touch');assert p.evaluate('qa.chartNow().code===qa.wide.code');p.locator('#arcadeStart').click();p.locator('#arcadeGame').wait_for();assert p.locator('#arcadeKeyboard .white').count()==p.evaluate('qa.wide.register.whites');
  p.evaluate('qa.render(-.2)');p.screenshot(path='/tmp/p178-arcade-touch-wide.png');p.locator('#arcadeExit').click();p.locator('#arcadeConfirmApply').click();d.wait_for(state='hidden')
  # On a narrow tactile desktop chart, the decorative flanks complete the piano without stealing input.
  p.evaluate('qa.open()');p.locator('#arcadeStart').click();p.locator('#arcadeGame').wait_for();assert p.locator('#arcadeKeyboard .white').count()==5;assert p.locator('.arcade-inactive-key.white').count()>=7
  p.evaluate('qa.now=qa.start()+.001;qa.render(.001);document.querySelector("#arcadeCount").hidden=true');p.screenshot(path='/tmp/p178-arcade-touch-desktop.png');p.locator('#arcadeExit').click();p.locator('#arcadeConfirmApply').click();d.wait_for(state='hidden')
  # MIDI input: the actual adapter reads the simulated device, preserves full chart, and releases on off.
  p.evaluate('qa.open()');p.locator('#arcadeInput').select_option('midi');p.wait_for_function("document.querySelector('#arcadeMidiDevice').value==='piano'");p.locator('#arcadeStart').click();p.locator('#arcadeGame').wait_for();p.evaluate('qa.now=qa.start()+.01;qaMidi([0x90,60,90])');assert p.locator('[data-midi="60"]').evaluate("e=>e.classList.contains('is-held')");p.evaluate('qa.now=qa.start()+.44;qaMidi([0x80,60,0])');assert p.evaluate('qa.presses().length')==0 and p.evaluate('qa.metrics().correct')==1;p.evaluate('qa.now=qa.start()+qa.chartNow().duration+1');p.locator('#arcadeResult').wait_for();assert p.evaluate('qa.records.some(r=>r.input==="midi")');assert not errors,errors;print('PASS desktop touch/PC/MIDI input, physical attack/release, separate marks and centered geometry');p.close()
  # Existing mobile and tablet presentation remains unchanged.
  for w,h,is_phone in [(390,844,True),(1180,820,False)]:
   p=b.new_page(viewport={'width':w,'height':h},screen={'width':w,'height':h},has_touch=True,is_mobile=True,user_agent='Mozilla/5.0 ('+('iPhone; CPU iPhone OS' if is_phone else 'iPad; CPU OS')+' 18_7 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1');errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.goto(url);p.evaluate(setup);assert p.locator('#arcadeInput').input_value()=='touch';p.locator('#arcadeStart').click();p.locator('#arcadeGame').wait_for();assert p.locator('#arcadeKeyboard .white').count()==5;assert p.evaluate('qa.chartNow().code===qa.narrow.code');width=p.locator('#arcadeKeyboard').bounding_box()['width'];assert abs(width-(w if is_phone else 5*56))<1,(w,width);assert not errors,errors;print('PASS',w,h,'unchanged touch geometry',width);p.close()
  b.close()
 server.shutdown()
