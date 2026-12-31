"""Actual Arcade mount, canvas and scoring clock; no audio hardware."""
import sys,tempfile,threading,http.server,functools
from pathlib import Path
from playwright.sync_api import sync_playwright
exe=sys.argv[1]
html=Path('dist/index.html').read_text();i=html.index('function validMeter(v)');clock=html[html.rfind('(function(root)',0,i):html.index('</script>',html.index('root.PulsoTimeline=',i))]
js=Path('dist/piano-arcade.js').read_text()
js=js.replace('function drawArcadeTrails(ctx,trails,sprites,economy){','function drawArcadeTrails(ctx,trails,sprites,economy){window.qa.trails=JSON.parse(JSON.stringify(trails));if(window.qa.noTrails)return;')
js=js.replace("if(!chart||!ctx||mode!=='playing')return;if(intense","if(!chart||!ctx||mode!=='playing')return;if(qa.freeze!==null){t=qa.freeze;lastDraw=slowUntil=-Infinity}if(intense")
marker=' function updateRecordHud(points){'
assert marker in js
js=js.replace(marker," window.qa.render=(t)=>{qa.freeze=t;qa.trails=[];lastDraw=slowUntil=-Infinity;draw(t)};window.qa.notes=()=>game?.states;window.qa.chartPlayed=()=>chart;window.qa.score=()=>game.metrics();\n"+marker)
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 root=Path(tmp);(root/'arcade.js').write_text(js);(root/'arcade.css').write_text(Path('dist/piano-arcade.css').read_text())
 (root/'index.html').write_text('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font:16px system-ui}.button{font:inherit;padding:8px;border-radius:8px}.secondary{background:#fff;color:#172641}.primary{background:#ff8267;border:0}button[hidden]{display:none!important}</style><link rel="stylesheet" href="arcade.css"><script>'+clock+'</script><script src="arcade.js"></script><body></body>')
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=tmp));threading.Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/'
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox','--mute-audio'])
 for w,h,touch,reduced in [(390,844,True,False),(768,1024,True,False),(1366,768,False,False),(390,844,True,True)]:
  pg=b.new_page(viewport={'width':w,'height':h},screen={'width':w,'height':h},has_touch=touch,is_mobile=touch,device_scale_factor=2 if touch else 1,reduced_motion='reduce' if reduced else 'no-preference')
  errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.goto(url)
  pg.evaluate('''()=>{window.qa={records:[],alerts:[],freeze:null,noTrails:false,trails:[]};let context={state:'running',currentTime:0,resume(){return Promise.resolve()},suspend(){return Promise.resolve()}};const prof={id:'qa',name:'QA'};const piece={title:'Synthetic burn QA',bpm:120,meter:[4,4],notation:{measureStarts:[0,4,8,12]}};const notes=[{midi:60,beat:0,duration:4},{midi:64,beat:4,duration:1},{midi:67,beat:8,duration:2}];qa.chart=PracticaArcade.challenge(piece,notes,[],PulsoTimeline.timeline(piece));qa.api=PracticaArcade.mount({profile:prof,profiles:()=>[prof],readRecords:()=>qa.records,writeRecord:r=>qa.records.push(r),getAudio:()=>context,prepare:async()=>{},sound:()=>null,release:()=>{},stopSound:()=>{},plan:()=>[],outputTime:a=>a.currentTime,notify:m=>qa.alerts.push(m),readEffects:()=>true,timbreLabel:'Piano'});qa.api.open(qa.chart)}''')
  pg.locator('#arcadeStart').click();pg.locator('#tuneBegin').click(timeout=45000);pg.locator('#arcadeGame').wait_for()
  if reduced:
   assert pg.locator('#arcadeEffects').get_attribute('aria-pressed')=='false'
   assert pg.evaluate('qa.render(.4);qa.trails.length')==0
  else:
   assert pg.locator('#arcadeEffects').get_attribute('aria-pressed')=='true'
   vals=pg.evaluate('''()=>{const n=qa.notes()[0];const c=qa.chartPlayed(),k=c.register.keys.find(k=>k.m===n.midi),w=document.querySelector('#arcadeCanvas').clientWidth,expected=Math.max(3,k.w*w-Math.min(3,k.w*w*.08)*2),x=k.x*w+Math.min(3,k.w*w*.08);const pick=t=>{qa.render(t);return qa.trails.find(r=>Math.abs(r.x-x)<.01)};return {expected,pre:pick(-.1),after:pick(.1),nearEnd:pick(n.end-.01),burn:pick(n.end+.08),fade:pick(n.end+.19),gone:!!pick(n.end+.29),end:n.end}}''')
   for stage in ['pre','after','nearEnd','burn','fade']:
    assert abs(vals[stage]['w']-vals['expected'])<.01 and vals[stage]['alpha']>0,vals
   assert not vals['gone'] and vals['fade']['alpha']<vals['burn']['alpha'],vals
   pixels=pg.evaluate('''()=>{const n=qa.notes()[0],t=n.end+.10,c=document.querySelector('#arcadeCanvas'),ctx=c.getContext('2d');qa.noTrails=false;qa.render(t);const a=ctx.getImageData(0,0,c.width,c.height).data;qa.noTrails=true;qa.render(t);const b=ctx.getImageData(0,0,c.width,c.height).data;let changed=0,near=0;for(let i=0;i<a.length;i+=4){if(a[i]!=b[i]||a[i+1]!=b[i+1]||a[i+2]!=b[i+2]||a[i+3]!=b[i+3]){changed++;if(Math.floor(i/4/c.width)>c.height-40*devicePixelRatio)near++}}qa.noTrails=false;qa.render(t);return {changed,near}}''')
   assert pixels['changed']>100 and pixels['near']>10,pixels
   if w==390:
    for label,t in [('before',-.1),('held',.9),('burn',vals['end']+.09)]:
     pg.evaluate('(t)=>qa.render(t)',t);pg.locator('#arcadeCanvas').screenshot(path='/tmp/arcade130-'+label+'.png')
   print(f'PASS {w}x{h}: equal width throughout note, fade near key, {pixels} pixel differences',flush=True)
  assert not errors,errors;assert pg.evaluate('qa.alerts.length')==0
  pg.close()
 b.close();server.shutdown()
