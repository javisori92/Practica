"""Actual practice and recital UI, native contact streams plus WebKit timestamp reuse."""
import sys
from playwright.sync_api import sync_playwright
url,exe=sys.argv[1:3]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox'])
 for flow,manual in [('lesson',False),('recital',False),('lesson',True),('recital',True)]:
  pg=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block')
  errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
  def hook(route):
   response=route.fetch();html=response.text()
   marker="})();\n</script>\n<script src=\"install-app.js"
   probe="""window.__qaSetOffset=manual=>userStore.setPrefs(currentUser.id,'piano',{...instrumentPrefs('piano'),touchLatencyMs:65,...(manual?{touchLatencyManual:true}:{})});window.__qaTouch=()=>({start:session?.start,pending:session?.pending,level,offset:session?.touchOffsetMs,actual:session?.actual.map(x=>({midi:x.midi,time:x.time,duration:x.duration})),held:session?.held.size,contacts:nativeContacts.size,now:audibleNow()});
"""
   assert marker in html
   route.fulfill(response=response,body=html.replace(marker,probe+marker))
  pg.route(lambda s:s.rstrip('/')==url.rstrip('/'),hook)
  pg.goto(url,wait_until='domcontentloaded')
  pg.locator('input[name=name]').fill('QA táctil');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  if pg.locator('#pianoSoundWelcomeKeep').is_visible():pg.locator('#pianoSoundWelcomeKeep').click()
  pg.evaluate("""()=>{const notes=[{midi:60,beat:0,duration:1},{midi:64,beat:1,duration:1},{midi:62,beat:2,duration:1},{midi:65,beat:3,duration:1}];
    localStorage.setItem('pulso.v1.pieces',JSON.stringify([{id:'qa-touch-repair',title:'Ejercicio táctil QA',author:'QA',diff:'Fácil',bpm:120,meter:[4,4],tracks:[{name:'Piano',notes}]}]));}""")
  pg.reload(wait_until='domcontentloaded')
  pg.locator('[data-flow="'+flow+'"]').first.click()
  pg.locator('#pieces [data-piece="qa-touch-repair"],#libraryListRows [data-piece="qa-touch-repair"]').first.click()
  pg.wait_for_function("document.body.dataset.page==='practice'")
  pg.locator('#recitalInput').select_option('touch')
  if flow=='lesson':
   opt=pg.locator('[data-pract-mode=pulse], [data-level=pulse]').filter(visible=True)
   if opt.count():opt.first.click()
  pg.evaluate('__qaSetOffset',manual)
  pg.locator('#setupStart').click()
  pg.locator('#scoreIntroStart').click()
  pg.wait_for_function("window.__qaTouch().start && !window.__qaTouch().pending")
  initial=pg.evaluate('window.__qaTouch()')
  assert initial['level']=='pulse' and initial['offset']==(65 if manual else 0),initial
  pg.evaluate("""()=>{window.tt={active:new Map(),stamps:new Map()};window.waitAt=async t=>await new Promise(r=>{const f=()=>__qaTouch().now>=t?r():setTimeout(f,1);f()});
  window.contact=(type,id,m,reuse)=>{const k=document.querySelector('#keyboard [data-midi="'+m+'"]'),r=k.getBoundingClientRect(),t=new Touch({identifier:id,target:k,clientX:r.x+r.width/2,clientY:r.y+r.height*.85});
   if(type==='touchend'||type==='touchcancel')tt.active.delete(id);else tt.active.set(id,t);
   const e=new TouchEvent(type,{bubbles:true,cancelable:true,touches:[...tt.active.values()],targetTouches:[...tt.active.values()],changedTouches:[t]});
   if(reuse!==null)Object.defineProperty(e,'timeStamp',{value:tt.stamps.get(reuse)});if(type==='touchstart')tt.stamps.set(id,e.timeStamp);k.dispatchEvent(e);};
  }""")
  start=initial['start']+(.065 if manual else 0)
  for i,m in enumerate([60,64,62,65]):
   finger=1+i%2;prior=1+(i-1)%2
   pg.evaluate("async ([at,finger,m,reuse])=>{await waitAt(at);contact('touchstart',finger,m,reuse)}",[start+i*.5,finger,m,prior if i%2 else None])
   snap=pg.evaluate('__qaTouch()')
   assert snap['actual'] and snap['actual'][-1]['midi']==m,(flow,snap)
   assert abs(snap['actual'][-1]['time']-i*.5)<.09,(flow,snap)
   if i:
    other=65 if m!=65 and [60,64,62,65][i-1]!=65 else 60 if m!=60 and [60,64,62,65][i-1]!=60 else 62
    pg.evaluate("async ([at,id,m])=>{await waitAt(at+.12);contact('touchmove',id,m,null);await waitAt(at+.20)}",[start+i*.5,prior,other])
    assert len(pg.evaluate('__qaTouch().actual'))==i+1
    pg.evaluate("([id,m])=>contact('touchend',id,m,null)",[prior,other])
    assert pg.evaluate('__qaTouch().held')==1
  pg.evaluate("async ([at,m])=>{await waitAt(at);contact('touchend',2,m,null)}",[start+1.9,65])
  snap=pg.evaluate('__qaTouch()')
  assert snap['contacts']==0 and snap['held']==0 and len(snap['actual'])==4,(flow,snap)
  assert not errors,errors
  print(f'PASS {flow}: four correctly timed individual contacts, stale timestamps repaired, independent releases; effective calibration {initial["offset"]} ms',flush=True)
  pg.close()
 b.close()
