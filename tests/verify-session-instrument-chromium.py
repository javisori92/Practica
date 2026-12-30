"""Instrument selection in Practice, Recital and Player; profile and settings remain distinct."""
import sys
from playwright.sync_api import sync_playwright
url,exe=sys.argv[1:3]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox'])
 for width,height,main in [(390,844,'piano'),(844,390,'alto-sax'),(1024,768,'voice'),(1366,768,'piano')]:
  pg=b.new_page(viewport={'width':width,'height':height},has_touch=width<1100,is_mobile=width<1000,service_workers='block',color_scheme='dark' if width==390 else 'light');errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
  def hook(route):
   r=route.fetch();html=r.text();marker='})();\n</script>\n<script src="install-app.js'
   assert marker in html
   probe="""window.__qaSession=()=>({profile:currentUser.instrument,pref:preferenceInstrument,inst:instrumentId,flow:flowMode,page,input,view,transpose:Number($('transpose').value),bank:PulsoTimbres.pianoBank,prefs:currentUser?Object.fromEntries([...namesByInstrument.keys()].map(id=>[id,userStore.prefs(currentUser.id,id)])):{},voice:!!piece?.voiceReduction,recital:flowMode==='recital',notes:notes.length});window.__qaPref=(k,v)=>safeSet(k,v);window.__qaResume=()=>storeResumeLesson({input,level,bpm:120,transpose:0});"""
   route.fulfill(response=r,body=html.replace(marker,probe+marker))
  # Force deferred users-ui to finish after the local catalogue is already ready.
  if width==1366:
   import time
   def delayed_users(route):
    time.sleep(.5)
    route.continue_()
   pg.route('**/users-ui.js*',delayed_users)
  pg.route(lambda s:s.rstrip('/')==url.rstrip('/'),hook)
  pg.goto(url,wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA instrumental');pg.locator('select[name=instrument]').select_option(main);pg.get_by_role('button',name='Crear usuario').click()
  pg.wait_for_function("typeof __qaSession==='function'&&!!document.querySelector('#usersTrigger')")
  if pg.locator('#pianoSoundWelcomeKeep').is_visible():pg.locator('#pianoSoundWelcomeKeep').click()
  # A deliberately generic original exercise, no protected material.
  pg.evaluate("""()=>{const notes=[{midi:60,beat:0,duration:1},{midi:64,beat:1,duration:1}];localStorage.setItem('pulso.v1.pieces',JSON.stringify([{id:'qa-instruments',title:'Ejercicio QA',author:'QA',diff:'Fácil',bpm:120,meter:[4,4],tracks:[{name:'Melodía',notes}]}]));__qaPref('micSensitivity',27)}""")
  pg.reload(wait_until='domcontentloaded');pg.wait_for_function("typeof __qaSession==='function'")
  pg.locator('#newLesson').click()
  sel=pg.locator('#flowInstrumentSelect')
  assert sel.is_visible() and sel.input_value()==main
  for chosen in ['voice','trumpet','piano']:
   sel.select_option(chosen)
   v=pg.evaluate('__qaSession()');assert v['profile']==main and v['pref']==chosen and v['inst']==chosen and v['input']==('touch' if chosen=='piano' else 'mic'),v
   assert v['view']==('roll' if chosen=='voice' else 'staff'),v
   assert sel.locator('option[value="'+chosen+'"]').count()==1
   geom=sel.evaluate("""el=>{const r=el.getBoundingClientRect(),label=document.querySelector('#catalogInstrumentLabel').getBoundingClientRect(),chip=el.parentElement.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return {h:r.height,w:r.width,inside:chip.left>=0&&chip.right<=innerWidth+1,label:label.left>=chip.left&&label.right<=chip.right,hit:hit===el}} """)
   assert geom['h']>=43 and geom['w']>=44 and geom['inside'] and geom['label'] and geom['hit'],geom
   # Each instrument's setting is stored independently.
   pg.evaluate("()=>__qaPref('micSensitivity',73)")
   state=pg.evaluate('__qaSession()');assert state['prefs'][chosen]['micSensitivity']==73,state
   if chosen!=main and main not in ['voice','trumpet']:assert state['prefs'][main]['micSensitivity']==27,state
  sel.select_option('voice')
  # In actual catalogue, can open the same score using voice mode.
  pg.locator('#pieces [data-piece="qa-instruments"],#libraryListRows [data-piece="qa-instruments"]').first.click()
  pg.wait_for_function("document.body.dataset.page==='practice'")
  state=pg.evaluate('__qaSession()');assert state['inst']=='voice' and state['pref']=='voice' and state['input']=='mic' and state['view']=='roll' and state['voice'] and state['notes']>0,state
  assert pg.locator('#flowInstrument').inner_text()=='Voz'
  pg.evaluate('__qaResume()')
  pg.locator('#backToCatalog').click();assert sel.input_value()=='voice'
  sel.select_option('trumpet')
  pg.locator('#pieces [data-piece="qa-instruments"],#libraryListRows [data-piece="qa-instruments"]').first.click();pg.wait_for_function("document.body.dataset.page==='practice'")
  state=pg.evaluate('__qaSession()');assert state['inst']=='trumpet' and state['input']=='mic' and state['transpose']==-2,state
  pg.locator('#backToCatalog').click();pg.locator('#catalogBack').click()
  pg.wait_for_function("document.body.dataset.page==='home'")
  state=pg.evaluate('__qaSession()');assert state['profile']==main and state['pref']==main and state['inst']==main,state
  assert 'Voz' in pg.locator('#resumeLessonMeta').inner_text(),pg.locator('#resumeLessonMeta').inner_text()
  for mode in ['recital','player','arcade']:
   pg.locator('#homePage [data-flow="'+mode+'"]').click();pg.wait_for_function("document.body.dataset.page==='catalog'")
   if mode=='arcade':
    assert not sel.is_visible() and pg.locator('#catalogInstrumentLabel').inner_text()=='Piano'
    state=pg.evaluate('__qaSession()');assert state['profile']==main and state['pref']==main and state['inst']=='piano' and state['input']=='touch',state
   else:
    assert sel.is_visible() and sel.input_value()==main,(mode,sel.input_value(),main)
    sel.select_option('voice' if main!='voice' else 'piano')
    state=pg.evaluate('__qaSession()');assert state['inst']==('voice' if main!='voice' else 'piano') and state['profile']==main,state
   pg.locator('#catalogBack').click()
  assert not [e for e in errors if e!='ResizeObserver loop completed with undelivered notifications.'],errors
  print(f'PASS {width}x{height}, habitual {main}: selector, voz, trompeta transpositora, prefs, vuelta, último estudio, recital/reproductor y Arcade intacto.',flush=True)
  pg.close()
 b.close()
