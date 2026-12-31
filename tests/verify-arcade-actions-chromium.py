"""Arcade destructive controls, real Web Audio clock and safe cancellation (simulated browser)."""
import sys
from playwright.sync_api import sync_playwright
url=sys.argv[1];exe=sys.argv[2]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox'])
 for w,h in [(320,568),(414,896),(1024,768),(1366,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},has_touch=w<1200,is_mobile=w<1200)
  errs=[];pg.on('pageerror',lambda e:errs.append(str(e)));pg.add_init_script("""(()=>{const A=window.AudioContext||window.webkitAudioContext,o=A.prototype.createOscillator;A.prototype.createOscillator=function(...a){window.qaArcAudio=this;return o.apply(this,a)};const s=A.prototype.createBufferSource;A.prototype.createBufferSource=function(...a){window.qaArcAudio=this;return s.apply(this,a)}})()""")
  pg.goto(url,wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA Acción');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click();pg.locator('#homeArcade').click();pg.locator('#pieces [data-piece=demo]').click();pg.wait_for_selector('#arcadeLobby');assert not pg.locator('#arcadeRestart').is_visible();pg.locator('#arcadeStart').click();pg.locator('#tuneBegin').click(timeout=45000);pg.wait_for_selector('#arcadeGame');pg.wait_for_function('window.qaArcAudio&&qaArcAudio.state==="running"');
  before=pg.evaluate("localStorage.getItem('pulso.users.v1')");
  # Compact controls stay inside header; buttons have accessible names.
  for id in ['arcadeExit','arcadeEffects']:
   x=pg.locator('#'+id);r=x.bounding_box();assert r['width']>=44 and r['height']>=44 and r['x']>=0 and r['x']+r['width']<=w+1,(w,h,id,r);assert x.get_attribute('aria-label')
  pg.locator('#arcadeExit').click();pg.wait_for_selector('#arcadeConfirm[open]');r=pg.locator('#arcadeConfirm').bounding_box();assert r['height']<h-28 and r['width']<=min(360,w-32)+1 and abs(r['x']+r['width']/2-w/2)<2 and abs(r['y']+r['height']/2-h/2)<2,(w,h,r);assert 'pausa' in pg.locator('#arcadeConfirmTitle').inner_text();pg.wait_for_function('qaArcAudio.state==="suspended"');t=pg.evaluate('qaArcAudio.currentTime');prog=pg.locator('#arcadeProgress').get_attribute('value');pg.wait_for_timeout(600);assert abs(pg.evaluate('qaArcAudio.currentTime')-t)<.02;assert pg.locator('#arcadeProgress').get_attribute('value')==prog
  pg.locator('#arcadeConfirmCancel').click();pg.wait_for_function('qaArcAudio.state==="running"');assert pg.locator('#arcadeGame').is_visible();assert not pg.locator('#arcadeConfirm').is_visible();assert pg.evaluate("localStorage.getItem('pulso.users.v1')")==before
  # Confirmed restart: return to new count-in, reset score. No partial result.
  pg.locator('#arcadeExit').click();pg.locator('#arcadeRestart').click();pg.locator('#tuneBegin').click(timeout=45000);pg.wait_for_selector('#arcadeGame');pg.wait_for_function('qaArcAudio.state==="running"');assert pg.locator('#arcadePoints').inner_text()=='0';assert pg.locator('#arcadeCount').is_visible();assert not pg.locator('#arcadeResult').is_visible();assert pg.evaluate("localStorage.getItem('pulso.users.v1')")==before
  # Escape also asks rather than destroying the attempt. Escape from the
  # nested dialog cancels exactly once and restores the musical clock.
  pg.keyboard.press('Escape');pg.wait_for_selector('#arcadeConfirm[open]');assert 'pausa' in pg.locator('#arcadeConfirmTitle').inner_text();pg.keyboard.press('Escape');pg.wait_for_function('qaArcAudio.state==="running"');assert not pg.locator('#arcadeConfirm').is_visible() and pg.locator('#arcadeGame').is_visible()
  pg.locator('#arcadeExit').click();pg.locator('#arcadeConfirmApply').click();pg.locator('#arcadeDialog').wait_for(state='hidden');assert pg.evaluate("localStorage.getItem('pulso.users.v1')")==before;assert not errs,errs
  pg.close();print(f'PASS icons, frozen audio, cancel, restart, Escape and confirmed exit {w}×{h}',flush=True)
 b.close()
