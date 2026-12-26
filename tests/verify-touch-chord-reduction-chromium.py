from playwright.sync_api import sync_playwright
import sys
exe=sys.argv[2] if len(sys.argv)>2 else '/tmp/pw-review/chromium/chrome-linux/headless_shell'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox'])
 for w,h in [(390,844),(844,390),(1024,768),(1366,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1200,is_mobile=w<1200,service_workers='block')
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  def hook(route):
   response=route.fetch();html=response.text()
   marker="})();\n</script>\n<script src=\"install-app.js"
   probe="window.__qaReduction=()=>({notes:notes.map(n=>n.midi),back:touchReductionBacking.map(n=>n.midi),range:pieceRegister(),accomp:accompanimentTracks(piece,part,instrumentId).map(t=>t.name),pref:safeGet('touchChordReduction',false),enabled:document.querySelector('#accompChoice').checked,expr:document.querySelector('#accompExpressive').checked,events:accompanimentEvents().map(n=>({midi:n.midi,beat:n.beat,duration:n.duration,expression:n.expression??null}))});\n"
   assert marker in html
   route.fulfill(response=response,body=html.replace(marker,probe+marker))
  pg.route(lambda url:url.rstrip('/')==sys.argv[1].rstrip('/'),hook)
  pg.goto(sys.argv[1],wait_until='domcontentloaded')
  pg.locator('input[name=name]').fill('QA acordes');pg.locator('select[name=instrument]').select_option('piano')
  with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
  pg.evaluate("""()=>{const left=[{midi:40,beat:0,duration:2},{midi:47,beat:0,duration:2},{midi:42,beat:2,duration:2},{midi:49,beat:2,duration:2}],right=[{midi:60,beat:0,duration:1},{midi:64,beat:0,duration:1},{midi:67,beat:0,duration:1},{midi:65,beat:1,duration:1},{midi:69,beat:1,duration:1},{midi:62,beat:2,duration:2},{midi:71,beat:2,duration:2}];const p={id:'qa-reduce',title:'Ejercicio acordes QA',author:'QA',diff:'Fácil',bpm:80,meter:[4,4],bookInternalKind:'grand-staff',tracks:[{name:'Ambas manos',notes:[...left,...right]},{name:'Mano derecha',notes:right},{name:'Mano izquierda',notes:left}]};localStorage.setItem('pulso.v1.pieces',JSON.stringify([p]));}""")
  pg.reload(wait_until='domcontentloaded')
  for flow in ['lesson','recital']:
   if flow=='lesson':pg.locator('#newLesson').click()
   else:pg.locator('#homePage [data-flow="recital"]').first.click()
   pg.locator('#pieces [data-piece="qa-reduce"],#libraryListRows [data-piece="qa-reduce"]').first.click()
   pg.wait_for_function("document.body.dataset.page==='practice'")
   pg.locator('#recitalInput').select_option('touch')
   pg.locator('#track').select_option('0')
   pg.locator('#touchChordReduction').check()
   state=pg.evaluate('window.__qaReduction()')
   assert state['notes']==[40,67,69,42,71],state
   assert state['range']==[40,71] and state['pref'] and state['enabled'] and state['expr'],state
   assert len(state['back'])==6 and 'Notas de los acordes reducidos' in state['accomp']
   assert len(state['events'])==6 and all(n['expression'] and n['expression']['gain']>0 for n in state['events']),state
   pg.locator('#lessonAdvanced > summary').click()
   pg.locator('#accompExpressive').uncheck()
   assert all(n['expression'] is None for n in pg.evaluate('window.__qaReduction().events'))
   pg.locator('#accompExpressive').check()
   pg.locator('#lessonAdvanced > summary').click()
   pg.locator('#track').select_option('1');assert pg.evaluate('window.__qaReduction().notes')==[67,69,71]
   pg.locator('#track').select_option('2');assert pg.evaluate('window.__qaReduction().notes')==[40,42]
   pg.locator('#recitalInput').select_option('midi');assert not pg.locator('#touchChordReductionPanel').is_visible();assert pg.evaluate('window.__qaReduction().notes')==[40,47,42,49]
   pg.locator('#recitalInput').select_option('mic');assert pg.evaluate('window.__qaReduction().notes')==[40,47,42,49]
   pg.locator('#recitalInput').select_option('touch');assert pg.evaluate('window.__qaReduction().notes')==[40,42]
   pg.locator('#touchChordReduction').uncheck();assert pg.evaluate('window.__qaReduction().notes')==[40,47,42,49]
   pg.locator('#navHome').click()
   print(w,h,flow,state,flush=True)
  assert not errors,errors
  pg.close()
 b.close()
