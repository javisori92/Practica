"""Actual recorder UI, native touch CDP slide remains assigned to original key."""
import sys
from playwright.sync_api import sync_playwright
url,exe=sys.argv[1:3]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox'])
 pg=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block')
 errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
 pg.goto(url,wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA tecla fija');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
 if pg.locator('#pianoSoundWelcomeKeep').is_visible():pg.locator('#pianoSoundWelcomeKeep').click()
 pg.locator('#pianoFreeOpen').click();pg.locator('#pianoFreeDialog').wait_for()
 pg.locator('#pfRecord').click();pg.wait_for_function("document.querySelector('#pfStatus').textContent.startsWith('Grabando')")
 cdp=pg.context.new_cdp_session(pg)
 def pt(m,id):
  r=pg.locator(f'#pfKeyboard [data-midi="{m}"]').bounding_box()
  return {'x':r['x']+r['width']/2,'y':r['y']+r['height']*.85,'id':id,'radiusX':3,'radiusY':3,'force':1}
 def fire(kind,points):cdp.send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':points})
 fire('touchStart',[pt(60,1)]);pg.wait_for_timeout(60)
 fire('touchMove',[pt(64,1)]);pg.wait_for_timeout(150)
 assert pg.locator('#pfKeyboard [data-midi="60"]').evaluate('e=>e.classList.contains("down")')
 assert not pg.locator('#pfKeyboard [data-midi="64"]').evaluate('e=>e.classList.contains("down")')
 fire('touchEnd',[pt(64,1)]);pg.wait_for_timeout(40)
 assert not pg.locator('#pfKeyboard [data-midi="60"]').evaluate('e=>e.classList.contains("down")')
 fire('touchStart',[pt(64,2)]);pg.wait_for_timeout(80);fire('touchEnd',[pt(64,2)])
 pg.locator('#pfStop').click();pg.locator('#pfSave').click()
 saved=pg.evaluate("()=>Object.keys(localStorage).filter(k=>k.startsWith('practica.piano-free.v1.')).flatMap(k=>JSON.parse(localStorage[k]))")
 assert len(saved)==1 and [n['midi'] for n in saved[0]['notes']]==[60,64],saved
 assert not errors,errors
 print('PASS native recorder: sustained slide did not create an extra recorded note; separate attack recognised.')
 pg.close();b.close()
