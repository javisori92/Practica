"""Simulate visibility on synthetic isolated notes; verify in-memory progress, frozen audio and explicit continuation."""
import sys
from playwright.sync_api import sync_playwright
url=sys.argv[1];exe=sys.argv[2] if len(sys.argv)>2 else '/usr/bin/chromium'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox','--mute-audio'])
 for w,h in [(390,844),(844,390),(1024,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},has_touch=w<1200,is_mobile=w<1200,service_workers='block')
  pg.set_default_timeout(12000);errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
  def hook(route):
   r=route.fetch();html=r.text();marker='})();\n</script>\n<script src="install-app.js'
   probe="""window.__pauseQA=()=>({step:session?.step,actual:session?.actual.length,pause:!!performancePause,clock:audio?.currentTime,beat:timeBeat,state:audio?.state,hearing:!!hearing,playerBeat,session:!!session,pending:session?.pending});
window.__visibility=(hidden)=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>hidden});document.dispatchEvent(new Event('visibilitychange'));};
"""
   assert marker in html
   route.fulfill(response=r,body=html.replace(marker,probe+marker))
  pg.route(lambda u:u.rstrip('/')==url.rstrip('/'),hook)
  pg.goto(url,wait_until='domcontentloaded')
  pg.locator('input[name=name]').fill('QA pausa');pg.locator('select[name=instrument]').select_option('piano')
  with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
  pg.evaluate("""()=>{localStorage.setItem('pulso.v1.pieces',JSON.stringify([{id:'qa-pause',title:'Ejercicio aislado QA',author:'QA',diff:'Fácil',bpm:60,meter:[4,4],tracks:[{name:'Melodía',notes:[60,64,62,65,67,69,71,72].map((midi,beat)=>({midi,beat,duration:1}))}]}]))}""")
  pg.reload(wait_until='domcontentloaded')
  for flow in ['lesson','recital']:
   if flow=='lesson':pg.locator('#newLesson').click()
   else:pg.locator('#homePage [data-flow="recital"]').first.click()
   pg.locator('#pieces [data-piece="qa-pause"],#libraryListRows [data-piece="qa-pause"]').first.click()
   pg.locator('#recitalInput').select_option('touch')
   pg.locator('[data-view="roll"]').first.click(force=True)
   pg.locator('#setupStart').click()
   pg.locator('#scoreIntroStart').click()
   pg.wait_for_function('__pauseQA().session&&!__pauseQA().pending')
   # First note in the free mode; other timed modes preserve count-in.
   if flow=='lesson':
    pg.locator('#keyboard button[data-midi="60"]').click()
    pg.wait_for_function('__pauseQA().step>=1')
   pg.evaluate('__visibility(true)')
   pg.wait_for_function('__pauseQA().state==="suspended"')
   snapshot=pg.evaluate('__pauseQA()')
   pg.wait_for_timeout(500)
   now=pg.evaluate('__pauseQA()')
   assert now['step']==snapshot['step'] and now['actual']==snapshot['actual'] and abs(now['clock']-snapshot['clock'])<.02,(now,snapshot)
   pg.evaluate('__visibility(false)')
   pg.locator('#performancePauseDialog[open]').wait_for()
   # A mistaken Terminar action presents a second confirmation; cancel leaves
   # the existing pause intact rather than resuming audio behind the modal.
   pg.locator('#performancePauseExit').click();pg.locator('#sessionConfirm[open]').wait_for()
   pg.locator('#sessionConfirm button[value=cancel]').click()
   assert pg.locator('#performancePauseDialog').is_visible() and pg.evaluate('__pauseQA().state')=='suspended'
   pg.locator('#performancePauseContinue').click()
   pg.wait_for_function('__pauseQA().state==="running"&&!__pauseQA().pause')
   assert pg.evaluate('__pauseQA().session')
   pg.locator('#exitFocus').click()
   pg.locator('#sessionConfirm[open]').wait_for();pg.locator('#sessionConfirmApply').click()
   # Baseline exit returns directly or has confirmation.
   if pg.locator('#performancePauseDialog').is_visible():pg.locator('#performancePauseExit').click();pg.locator('#sessionConfirmApply').click()
   pg.evaluate("()=>{document.querySelector('#navHome').click()}")
   print('PASS',w,h,flow,snapshot,flush=True)
  pg.locator('#homePage [data-flow="player"]').click()
  pg.locator('#pieces [data-piece="qa-pause"],#libraryListRows [data-piece="qa-pause"]').first.click()
  pg.locator('#playerPlay').click()
  pg.wait_for_function('__pauseQA().hearing')
  pg.wait_for_timeout(600)
  pg.evaluate('__visibility(true)')
  pg.wait_for_function('!__pauseQA().hearing')
  p0=pg.evaluate('__pauseQA().playerBeat');pg.wait_for_timeout(400)
  assert abs(pg.evaluate('__pauseQA().playerBeat')-p0)<.01
  pg.evaluate('__visibility(false)')
  assert not pg.evaluate('__pauseQA().hearing')
  pg.locator('#playerPlay').click();pg.wait_for_function('__pauseQA().hearing')
  pg.locator('#exitFocus').click()
  pg.locator('#sessionConfirm[open]').wait_for();pg.locator('#sessionConfirmApply').click()
  pg.evaluate("()=>document.querySelector('#navHome').click()")
  print('PASS player resume',w,h,p0,flush=True)
  if w<h or w>=650 and h>=550:
   pg.locator('#homeArcade').click()
   pg.locator('#pieces [data-piece="qa-pause"],#libraryListRows [data-piece="qa-pause"]').first.click()
   pg.locator('#arcadeStart').click();pg.locator('#tuneBegin').click(timeout=45000)
   pg.locator('#arcadeGame').wait_for()
   pg.wait_for_function('__pauseQA().state==="running"')
   pg.evaluate('__visibility(true)')
   pg.wait_for_function('__pauseQA().state==="suspended"')
   t=pg.evaluate('__pauseQA().clock');prog=pg.locator('#arcadeProgress').evaluate('n=>n.value');points=pg.locator('#arcadePoints').inner_text()
   pg.wait_for_timeout(500)
   assert abs(pg.evaluate('__pauseQA().clock')-t)<.02
   assert pg.locator('#arcadeProgress').evaluate('n=>n.value')==prog and pg.locator('#arcadePoints').inner_text()==points
   pg.evaluate('__visibility(false)');pg.locator('#arcadeInterrupted[open]').wait_for()
   pg.locator('#arcadeInterruptedExit').click();pg.locator('#arcadeConfirm[open]').wait_for()
   pg.locator('#arcadeConfirmCancel').click();assert pg.locator('#arcadeInterrupted[open]').is_visible() and pg.evaluate('__pauseQA().state')=='suspended'
   pg.locator('#arcadeInterruptedContinue').click();pg.wait_for_function('__pauseQA().state==="running"')
   assert pg.locator('#arcadeGame').is_visible()
   pg.locator('#arcadeCount').wait_for(state='hidden',timeout=15000)
   key=pg.locator('#arcadeKeyboard button[data-midi="60"]');box=key.bounding_box();assert box
   pg.mouse.move(box['x']+box['width']/2,box['y']+box['height']*.8);pg.mouse.down()
   pg.wait_for_timeout(120)
   pg.evaluate('__visibility(true)');pg.wait_for_function('__pauseQA().state==="suspended"')
   t=pg.evaluate('__pauseQA().clock');points=pg.locator('#arcadePoints').inner_text();pg.mouse.up()
   pg.wait_for_timeout(650)
   assert abs(pg.evaluate('__pauseQA().clock')-t)<.02 and pg.locator('#arcadePoints').inner_text()==points
   pg.evaluate('__visibility(false)');pg.locator('#arcadeInterruptedContinue').click();pg.wait_for_function('__pauseQA().state==="running"')
   assert pg.locator('#arcadeGame').is_visible()
   print('PASS Arcade pause/countdown/held note',w,h,flush=True)
  assert not errors,errors
  pg.close()
 b.close()
