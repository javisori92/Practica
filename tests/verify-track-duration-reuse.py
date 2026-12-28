"""Optional inherited manual note length (including resized dotted half), no internal data in save."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
base=Path(__file__).resolve().parents[1]/'dist'
js='\n'.join((base/f).read_text() for f in ('voice-track.js','score-files.js','piano-score-editor.js'))
css='\n'.join((base/f).read_text() for f in ('score-editor.css','editor-workspace.css'))
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}'+css+'</style><script>'+js+'</script>'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h in [(820,1180),(1180,820),(1440,900)]:
  p=b.new_page(viewport={'width':w,'height':h},has_touch=w<1300,is_mobile=w<1300);errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.set_content(html)
  p.evaluate("""()=>{window.saved=null;PulsoPianoEditor.open({xml:PracticaScoreFiles.blankPiano({measures:3,pickup:true}),onSave:async(x)=>window.saved=x.xml});}""")
  g=p.locator('.pse-piano-grid');g.wait_for();summary=p.locator('.pse-roll-advanced>summary');summary.click();setting=p.get_by_role('checkbox',name='Reutilizar última duración');assert not setting.is_checked();setting.check();summary.click()
  def place(midi,bar):
   p.locator('.pse-roll-add-toggle').click() if p.locator('.pse-roll-add-toggle').get_attribute('aria-pressed')!='true' else None
   pos=g.evaluate("""(g,[midi,bar])=>{const v=g.querySelector('.pse-roll-timeline'),row=+v.getAttribute('height')/89,px=(+v.getAttribute('width')-20)/16,rh=g.querySelector('.pse-roll-ruler').clientHeight;g.scrollLeft=Math.max(0,bar*4*px-30);g.scrollTop=(108-midi+.5)*row+rh-Math.min(g.clientHeight-15,rh+32);const r=v.getBoundingClientRect();return {x:r.x+bar*4*px+Math.max(3,px*.13),y:r.y+(108-midi+.5)*row}}""",[midi,bar]);p.mouse.click(pos['x'],pos['y'])
  place(60,1);note=g.locator('[data-pitch="60"]');note.wait_for();width=float(note.locator('[data-roll-bar]').get_attribute('width'));step=width+1.2
  p.locator('.pse-roll-add-toggle').click();note.locator('[data-roll-bar]').click();handle=note.locator('[data-resize="right"]');r=handle.bounding_box();x=r['x']+r['width']/2;y=r['y']+r['height']/2;g.evaluate('g=>g.scrollLeft=Math.max(0,g.scrollLeft)');p.mouse.move(x,y);p.mouse.down();p.mouse.move(x+2*step,y,steps=12);p.mouse.up();assert abs(float(note.locator('[data-roll-bar]').get_attribute('width'))-(3*step-1.2))<.2
  place(62,2);new=g.locator('[data-pitch="62"]');new.wait_for();assert abs(float(new.locator('[data-roll-bar]').get_attribute('width'))-(3*step-1.2))<.2
  p.get_by_role('combobox',name='Figura a añadir').select_option('0.5');place(64,3);last=g.locator('[data-pitch="64"]');last.wait_for();assert abs(float(last.locator('[data-roll-bar]').get_attribute('width'))-(.5*step-1.2))<.2
  p.locator('.pse-header .pse-primary').click();p.wait_for_function('saved!==null');out=p.evaluate("""()=>({notes:PulsoPianoEditor.parse(saved).measures.map(m=>m.notes.filter(n=>!n.rest).map(n=>[n.midi,n.duration/m.div])),meta:saved.includes('data-practica-last-insert')})""");assert out=={'notes':[[[60,3]],[[62,3]],[[64,.5]]],'meta':False},out
  assert not errors,errors;print('PASS duration reuse, resized dotted half, explicit override, no metadata',w,h,flush=True);p.close()
 b.close()
