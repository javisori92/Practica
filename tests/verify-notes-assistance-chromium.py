"""Existing timed assistance off, Solo notas enabled by default and independently editable."""
import sys
from playwright.sync_api import sync_playwright
url,exe=sys.argv[1:3]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox'])
 pg=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block');errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
 def hook(route):
  r=route.fetch();html=r.text();marker='})();\n</script>\n<script src="install-app.js'
  assert marker in html
  probe="window.__qaOff=()=>safeSet('keyboardAssistance',false);window.__qaAssist=()=>({pref:keyboardAssistanceEnabled(),level,target:[...document.querySelectorAll('#keyboard .target')].map(e=>Number(e.dataset.midi)),timed:safeGet('keyboardAssistance',true),solo:safeGet('keyboardAssistanceNotes',true)});"
  route.fulfill(response=r,body=html.replace(marker,probe+marker))
 pg.route(lambda s:s.rstrip('/')==url.rstrip('/'),hook)
 pg.goto(url,wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA asistencia');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
 if pg.locator('#pianoSoundWelcomeKeep').is_visible():pg.locator('#pianoSoundWelcomeKeep').click()
 pg.wait_for_function("typeof __qaOff==='function'");pg.evaluate("""()=>{__qaOff();const notes=[{midi:60,beat:0,duration:1},{midi:64,beat:1,duration:1}];localStorage.setItem('pulso.v1.pieces',JSON.stringify([{id:'qa-assistance',title:'Ejercicio QA',author:'QA',diff:'Fácil',bpm:120,meter:[4,4],tracks:[{name:'Piano',notes}]}]));}""")
 pg.reload(wait_until='domcontentloaded');pg.locator('#newLesson').click();pg.locator('#pieces [data-piece="qa-assistance"],#libraryListRows [data-piece="qa-assistance"]').first.click();pg.wait_for_function("document.body.dataset.page==='practice'")
 pg.locator('#recitalInput').select_option('touch');pg.locator('[data-pract-mode=notes]').click()
 state=pg.evaluate('__qaAssist()');assert state['solo'] and not state['timed'] and state['pref'] and state['target']==[60],state
 pg.locator('[data-pract-mode=pulse]').click();state=pg.evaluate('__qaAssist()');assert not state['pref'] and not state['target'],state
 pg.locator('[data-pract-mode=notes]').click();assert pg.evaluate('__qaAssist().target')==[60]
 pg.locator('input#pianoKeyboardAssistance').evaluate("e=>{e.checked=false;e.dispatchEvent(new Event('change',{bubbles:true}))}")
 state=pg.evaluate('__qaAssist()');assert not state['solo'] and not state['timed'] and not state['target'],state
 pg.locator('input#pianoKeyboardAssistance').evaluate("e=>{e.checked=true;e.dispatchEvent(new Event('change',{bubbles:true}))}")
 state=pg.evaluate('__qaAssist()');assert state['solo'] and not state['timed'] and state['target']==[60],state
 assert not errors,errors;print('PASS independent Solo notas assistance; existing timed assistance remains off.')
 pg.close();b.close()
