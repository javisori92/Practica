"""Actual piano key badges; verify centres against rendered white/black boundaries."""
import sys
from playwright.sync_api import sync_playwright
url,exe=sys.argv[1:3]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox'])
 for width,height in [(320,568),(390,844),(844,390),(768,1024),(1024,768),(1366,768)]:
  pg=b.new_page(viewport={'width':width,'height':height},has_touch=width<1100,is_mobile=width<1000,service_workers='block',color_scheme='dark' if width==390 else 'light');errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
  def hook(route):
   r=route.fetch();html=r.text();marker='})();\n</script>\n<script src="install-app.js'
   assert marker in html
   probe="""window.__qaFocus=()=>setFocus(true);window.__qaView=v=>setView(v);window.__qaNames=v=>{toggleKeyNames(v);showTarget()};window.__qaStaff=v=>{safeSet('showKeyStaff',v);syncPianoReading();showTarget()};window.__qaTarget=(midi)=>{groups=[{beat:0,notes:[{midi,duration:1,beat:0,fingerings:['2']}]}];showTarget()};"""
   route.fulfill(response=r,body=html.replace(marker,probe+marker))
  pg.route(lambda s:s.rstrip('/')==url.rstrip('/'),hook)
  pg.goto(url,wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA digitación');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  pg.wait_for_function("typeof __qaNames==='function'")
  if pg.locator('#pianoSoundWelcomeKeep').is_visible():pg.locator('#pianoSoundWelcomeKeep').click()
  pg.evaluate("""()=>{const notes=[{midi:60,beat:0,duration:1,fingerings:['2']},{midi:61,beat:1,duration:1,fingerings:['3']},{midi:64,beat:2,duration:1,fingerings:['4']}];localStorage.setItem('pulso.v1.pieces',JSON.stringify([{id:'qa-fingers',title:'Ejercicio QA',author:'QA',diff:'Fácil',bpm:120,meter:[4,4],tracks:[{name:'Melodía',notes}]}]));}""")
  if width==320:
   pg.evaluate("""()=>{const p=JSON.parse(localStorage.getItem('pulso.v1.pieces'));p[0].tracks[0].notes.push({midi:96,beat:3,duration:1});localStorage.setItem('pulso.v1.pieces',JSON.stringify(p))}""")
  pg.reload(wait_until='domcontentloaded');pg.wait_for_function("typeof __qaNames==='function'")
  pg.locator('#newLesson').click();pg.locator('#pieces [data-piece="qa-fingers"],#libraryListRows [data-piece="qa-fingers"]').first.click();pg.wait_for_function("document.body.dataset.page==='practice'")
  pg.locator('#recitalInput').select_option('touch');pg.locator('[data-pract-mode=notes]').click()
  pg.evaluate('__qaFocus();__qaTarget(60)');pg.locator('#keyboard .white .key-finger').wait_for()
  def check(show_names):
   pg.evaluate(f'__qaNames({str(show_names).lower()})');pg.wait_for_timeout(120)
   g=pg.evaluate("""()=>{const f=document.querySelector('#keyboard .white .key-finger'),key=f.closest('.pkey'),black=document.querySelector('#keyboard .black'),n=key.querySelector('.key-name'),k=key.getBoundingClientRect(),b=black.getBoundingClientRect(),fr=f.getBoundingClientRect(),nr=n.getBoundingClientRect(),show=getComputedStyle(n).display!=='none';return {key:[k.top,k.bottom,k.width],black:b.bottom,f:[fr.top,fr.bottom,fr.width,fr.height],name:[nr.top,nr.bottom,nr.width,nr.height],shown:show,xc:Math.abs((k.left+k.right-fr.left-fr.right)/2),yc:Math.abs((b.bottom+k.bottom-fr.top-(show?nr.bottom:fr.bottom))/2),groupH:(show?nr.bottom:fr.bottom)-fr.top}}""")
   assert show_names==g['shown'],g
   assert g['f'][0]>=g['black']-1.6 and g['f'][1]<=g['key'][1]+.5 and g['xc']<=1.5 and g['yc']<=2.1,g
   assert abs(g['f'][2]-g['f'][3])<=1.1,g
   if show_names: assert 0<=g['name'][0]-g['f'][1]<=3.1 and g['name'][1]<=g['key'][1]+.5,g
   print(width,height,show_names,'center error',round(g['yc'],2),'circle',g['f'][2:],'groupH',round(g['groupH'],1),flush=True)
  check(False);check(True)
  pg.evaluate("__qaView('roll')");pg.wait_for_timeout(120);check(True)
  pg.evaluate('__qaStaff(true)');pg.wait_for_timeout(120);check(True)
  pg.evaluate('__qaStaff(false)')
  pg.evaluate('__qaTarget(61)');pg.wait_for_function("!!document.querySelector('#keyboard .black .key-finger')")
  assert not pg.locator('#keyboard .white.has-key-finger').count()
  assert not [e for e in errors if e!='ResizeObserver loop completed with undelivered notifications.'],errors
  pg.close()
 b.close()
