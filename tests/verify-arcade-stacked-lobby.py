"""Actual Arcade dialog: centered cards and independently scrolling leaderboard."""
import sys,tempfile,threading,http.server,functools
from pathlib import Path
from playwright.sync_api import sync_playwright
base=Path(__file__).resolve().parents[1]/'dist'
s=(base/'index.html').read_text();i=s.index('function validMeter(v)')
clock=s[s.rfind('(function(root)',0,i):s.index('</script>',s.index('root.PulsoTimeline=',i))]
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 root=Path(tmp)
 for name in ['piano-arcade.js','piano-arcade.css']:(root/name).write_bytes((base/name).read_bytes())
 (root/'index.html').write_text('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font:16px system-ui}.button{font:inherit;padding:8px;border-radius:8px}.secondary{background:#fff;color:#172641}.primary{background:#ff8267;border:0}</style><link rel="stylesheet" href="piano-arcade.css"><script>'+clock+'</script><script src="piano-arcade.js"></script><body></body>')
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=tmp))
 threading.Thread(target=server.serve_forever,daemon=True).start()
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h,touch in [(320,568,True),(390,844,True),(768,1024,True),(1024,768,True),(1180,820,True),(1366,768,False),(800,480,False)]:
  pg=b.new_page(viewport={'width':w,'height':h},screen={'width':w,'height':h},has_touch=touch,is_mobile=touch)
  errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.goto(f'http://127.0.0.1:{server.server_port}/')
  pg.evaluate("""()=>{const prof={id:'qa',name:'QA'},profiles=[prof,...Array.from({length:19},(_,i)=>({id:'u'+i,name:'Alumno '+(i+1)}))];window.clockContext={state:'running',currentTime:0,resume(){return Promise.resolve()}};const piece={title:'Prueba de interfaz',bpm:120,meter:[4,4],notation:{measureStarts:[0,4]}};const notes=[{midi:60,beat:0,duration:1},{midi:64,beat:1,duration:1}];const c=PracticaArcade.challenge(piece,notes,[],PulsoTimeline.timeline(piece));const selected=PracticaArcade.deviceChart(c,PracticaArcade.deviceCapacity());const code=selected.code;const records=new Map(profiles.map((p,i)=>[p.id,[{code,points:9000-i*250,best:2,when:i}]]));window.api=PracticaArcade.mount({profile:prof,profiles:()=>profiles,readRecords:id=>records.get(id)||[],writeRecord:r=>records.set(prof.id,[r]),getAudio:()=>clockContext,prepare:async()=>{},sound:()=>null,release:()=>{},stopSound:()=>{},plan:()=>[],outputTime:a=>a.currentTime,notify:()=>{},readEffects:()=>false,timbreLabel:'Piano'});api.open(c)}""")
  for view in ['arcadeLobby','arcadeResult']:
   if view=='arcadeResult':
    pg.locator('#arcadeStart').click();pg.locator('#tuneBegin').click(timeout=45000)
    pg.locator('#arcadeGame').wait_for()
    pg.evaluate('clockContext.currentTime=100')
    pg.locator('#arcadeResult').wait_for()
   if w==1024:pg.screenshot(path='/tmp/practica139-'+view+'.png')
   vals=pg.locator('#'+view).evaluate("""e=>{const a=e.querySelector('.arcade-intro'),r=e.querySelector('.arcade-ranks'),head=r.querySelector('.arcade-ranks-heading'),list=r.querySelector('.arcade-ranks-scroll');r.scrollIntoView({block:'end'});const box=x=>{const z=x.getBoundingClientRect();return {x:z.x,y:z.y,w:z.width,h:z.height,b:z.bottom}};list.scrollTop=0;const before=box(head),parentBefore=e.scrollTop;list.scrollTop=list.scrollHeight;return {a:box(a),r:box(r),headBefore:before,headAfter:box(head),parentBefore,parentAfter:e.scrollTop,listH:list.clientHeight,listScroll:list.scrollTop,rows:list.querySelectorAll('ol:first-child>li').length,w:e.clientWidth,scrollWidth:e.scrollWidth,d:box(e)}}""")
   assert vals['a']['b']<=vals['r']['y']+1,vals
   assert abs(vals['a']['x']-vals['r']['x'])<1 and abs(vals['a']['w']-vals['r']['w'])<1,vals
   assert abs(vals['a']['x']+vals['a']['w']/2-(vals['d']['x']+vals['d']['w']/2))<8,vals
   assert vals['rows']==20 and vals['listScroll']>0,vals
   assert vals['headBefore']==vals['headAfter'] and vals['parentBefore']==vals['parentAfter'],vals
   assert vals['scrollWidth']<=vals['w']+1,vals
   if w>=768:assert vals['r']['w']>=min(680,w-70),vals
   print(f'PASS {w}x{h} {view}: {vals["r"]["w"]:.0f}px card, {vals["rows"]} ranks, fixed heading',flush=True)
  assert not errors,errors
  pg.close()
 b.close();server.shutdown()
