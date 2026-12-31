"""Check the real Arcade HUD geometry across phone and tablet sizes."""
import sys
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.webkit.launch()
 for w,h in [(320,568),(375,667),(414,896),(1180,820),(1024,768),(1366,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},has_touch=w<1300,is_mobile=w<1300)
  pg.goto(sys.argv[1],wait_until='domcontentloaded')
  pg.locator('input[name=name]').fill('QA local');pg.locator('select[name=instrument]').select_option('piano')
  with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('#homeArcade').click();pg.locator('#pieces [data-piece=demo]').click();pg.locator('#arcadeDialog').wait_for()
  pg.locator('#arcadeStart').click();pg.locator('#tuneBegin').click(timeout=45000);pg.locator('#arcadeGame').wait_for()
  state=pg.evaluate("""()=>{const q=s=>document.querySelector(s),box=e=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]};const hud=q('.arcade-hud'),rec=q('#arcadeRecordHud'),score=q('.arcade-score-hud'),streak=q('.arcade-streak-hud'),canvas=q('#arcadeCanvas'),before=box(canvas);q('#arcadeRecordLabel').textContent='¡Nuevo récord!';q('#arcadeRecordValue').textContent='10.000';q('#arcadePoints').textContent='10.000';q('#arcadeStreak').textContent='999';rec.classList.add('new-record');return {hud:box(hud),rec:box(rec),score:box(score),streak:box(streak),label:box(q('#arcadeRecordLabel')),value:box(q('#arcadeRecordValue')),before,after:box(canvas),color:getComputedStyle(q('#arcadeRecordValue')).color}}""")
  r,s,t=state['rec'],state['score'],state['streak']
  assert t[2]<=s[0]+1 and s[2]<=r[0]+1 and r[2]<=state['hud'][2]+1,state
  assert state['label'][0]>=r[0]-1 and state['value'][0]>=r[0]-1,state
  assert abs(state['before'][1]-state['after'][1])<1 and abs(state['before'][3]-state['after'][3])<1,state
  assert state['color']=='rgb(255, 220, 118)',state
  print('PASS',w,h,state,flush=True)
  pg.locator('#arcadeExit').click();pg.locator('#arcadeConfirmApply').click();pg.close()
 b.close()
