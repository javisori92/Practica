"""Actual Arcade lobby launches its editor callback without beginning a game."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
base=Path(__file__).resolve().parents[1]/'dist'
app=(base/'index.html').read_text();i=app.index('function validMeter(v)')
clock=app[app.rfind('(function(root)',0,i):app.index('</script>',app.index('root.PulsoTimeline=',i))]
script=(base/'piano-arcade.js').read_text()
css=(base/'piano-arcade.css').read_text()
html='<meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font:16px system-ui}.button{font:inherit;padding:8px}button[hidden]{display:none!important}'+css+'</style><script>'+clock+script+'</script>'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h in [(414,896),(1180,820),(1440,900)]:
  pg=b.new_page(viewport={'width':w,'height':h},screen={'width':w,'height':h},has_touch=w<1300,is_mobile=w<1300);err=[];pg.on('pageerror',lambda e:err.append(str(e)));pg.set_content(html)
  pg.evaluate("""()=>{window.qa={events:[],records:[]};let context={state:'running',currentTime:0,resume(){return Promise.resolve()}};const prof={id:'qa',name:'QA'};const piece={title:'Synthetic original QA',bpm:120,meter:[4,4],notation:{measureStarts:[0,4,8,12]}};const notes=[{midi:60,beat:0,duration:4},{midi:64,beat:4,duration:1},{midi:67,beat:8,duration:2}];qa.chart=PracticaArcade.challenge(piece,notes,[],PulsoTimeline.timeline(piece));qa.api=PracticaArcade.mount({profile:prof,profiles:()=>[prof],readRecords:()=>qa.records,writeRecord:r=>qa.records.push(r),getAudio:()=>context,prepare:async()=>{},sound:()=>null,release:()=>{},stopSound:()=>{},plan:()=>[],outputTime:a=>a.currentTime,notify:m=>qa.events.push(m),readEffects:()=>true,timbreLabel:'Piano',canEdit:id=>id==='qa',onClose:target=>qa.events.push('close:'+target),onEdit:id=>qa.events.push('edit:'+id)});qa.api.open(qa.chart,'qa')}""")
  d=pg.locator('#arcadeDialog');d.wait_for();pg.locator('#arcadeEditMelody').click()
  pg.wait_for_function("qa.events.includes('edit:qa')")
  assert pg.evaluate('qa.events')==['close:catalog','edit:qa'] and not d.is_visible() and pg.evaluate('qa.records.length===0')
  pg.evaluate("qa.api.open(qa.chart,'locked')")
  assert not pg.locator('#arcadeEditMelody').is_visible()
  assert not err,err
  print('PASS Arcade lobby direct edit, no score or game, locked challenge hidden',w,h,flush=True)
  pg.close()
 b.close()
