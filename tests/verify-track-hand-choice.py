"""Direct active hand above the lower roll; no inspector required on compact mobiles."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
base=Path(__file__).resolve().parents[1]/'dist'
js='\n'.join((base/f).read_text() for f in ('voice-track.js','score-files.js','piano-score-editor.js'))
css='\n'.join((base/f).read_text() for f in ('score-editor.css','editor-workspace.css'))
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}'+css+'</style><script>'+js+'</script>'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h in [(320,568),(390,844),(844,390),(820,1180),(1180,820),(1440,900)]:
  p=b.new_page(viewport={'width':w,'height':h},has_touch=w<1300,is_mobile=w<1300);errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.set_content(html)
  p.evaluate("""()=>{window.saved=null;PulsoPianoEditor.open({xml:PracticaScoreFiles.blankPiano({measures:2,pickup:true}),onSave:async(x)=>window.saved=x.xml});}""")
  g=p.locator('.pse-piano-grid');g.wait_for();lower=p.locator('.pse-lower-head');tracks=p.locator('.pse-track-timeline');assert tracks.locator('.pse-track-pick').count()==2
  right=lower.get_by_role('button',name='Asignar mano derecha');left=lower.get_by_role('button',name='Asignar mano izquierda')
  for button in (right,left):
   box=button.bounding_box();assert box and box['x']>=0 and box['y']>=0 and box['x']+box['width']<=w+1 and box['y']+box['height']<=h+1,(w,h,box)
  def place(midi,beat):
   p.locator('.pse-roll-add-toggle').click() if p.locator('.pse-roll-add-toggle').get_attribute('aria-pressed')!='true' else None
   pos=g.evaluate("""(g,[midi,beat])=>{const v=g.querySelector('.pse-roll-timeline'),row=+v.getAttribute('height')/89,px=(+v.getAttribute('width')-20)/12,rh=g.querySelector('.pse-roll-ruler').clientHeight;g.scrollLeft=Math.max(0,beat*px-30);g.scrollTop=(108-midi+.5)*row+rh-Math.min(g.clientHeight-15,rh+32);const r=v.getBoundingClientRect();return {x:r.x+beat*px+Math.max(3,px*.12),y:r.y+(108-midi+.5)*row}}""",[midi,beat])
   if w<1300:p.touchscreen.tap(pos['x'],pos['y'])
   else:p.mouse.click(pos['x'],pos['y'])
  right.tap() if w<1300 else right.click();assert right.get_attribute('aria-pressed')=='true';place(60,4);assert g.locator('[data-pitch="60"][data-hand="1"]').count()==1,(w,h,p.locator('.pse-message').inner_text())
  # Blank tap deselects or choose the visible left track without moving existing note.
  tracks.get_by_role('button',name='Mano izquierda',exact=True).click();assert left.get_attribute('aria-pressed')=='true';place(48,4);assert g.locator('[data-pitch="48"][data-hand="2"]').count()==1,(w,h,p.locator('.pse-message').inner_text())
  assert g.locator('[data-pitch="60"][data-hand="1"]').count()==1
  p.locator('.pse-inspector-toggle').click();assert p.locator('.pse-roll-inspector').locator('input,select,button').count()==0
  p.locator('.pse-inspector-toggle').click();assert not p.locator('.pse-roll-inspector').evaluate('e=>e.open')
  if w in (320,390,844):p.screenshot(path=str(base.parent/f'hand-choice-{w}x{h}.png'))
  p.locator('.pse-header .pse-primary').click();p.wait_for_function('saved!==null');out=p.evaluate("""()=>PulsoPianoEditor.parse(saved).measures[0].notes.filter(n=>!n.rest).map(n=>[n.midi,n.staff]).sort((a,b)=>a[0]-b[0])""")
  assert out==[[48,2],[60,1]] and not errors,(w,h,out,errors)
  print('PASS direct visible hand choice, exact independent notes, info-only inspector',w,h,flush=True);p.close()
 b.close()
