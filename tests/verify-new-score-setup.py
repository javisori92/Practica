"""Actual new-score dialog through the user entry, synthetic empty drafts only."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys,xml.etree.ElementTree as ET
base=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
def parsed(x):return ET.fromstring(x)
def check_xml(xml,expected,beats,den,fifths,bpm):
 root=parsed(xml);parts=root.findall('part');info=root.findall('part-list/score-part')
 assert len(parts)==len(info)==len(expected)
 assert [p.findtext('part-name') for p in info]==expected
 assert len(set(p.get('id') for p in parts))==len(parts)
 assert [p.get('id') for p in parts]==[v.get('id') for v in info]
 assert len(set(i.findtext('midi-instrument/midi-channel') for i in info))==len(info)
 for p,f in zip(parts,fifths):
  m=p.findall('measure');assert [b.get('number') for b in m]==['0','1','2','3','4']
  a=m[0].find('attributes');assert a.findtext('time/beats')==str(beats) and a.findtext('time/beat-type')==str(den)
  assert a.findtext('key/fifths')==str(f) and a.find('key/mode') is None
  assert not p.findall('.//pitch')
  assert all(int(b.findtext('forward/duration'))==beats*4*480//den for b in m)
  assert m[0].find('.//sound').get('tempo')==str(bpm)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h,mob,profile in [(390,844,True,'piano'),(844,390,True,'piano'),(1180,820,True,'piano'),(1440,900,False,'voice'),(320,568,True,'piano')]:
  page=b.new_page(viewport={'width':w,'height':h},has_touch=mob,is_mobile=mob,service_workers='block');errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(f'http://127.0.0.1:{server.server_port}/');page.set_default_timeout(12000)
  page.locator('input[name=name]').fill('QA Nueva');page.locator('select[name=instrument]').select_option(profile);page.get_by_role('button',name='Crear usuario').click()
  if page.locator('#pianoSoundWelcomeKeep').is_visible():page.locator('#pianoSoundWelcomeKeep').click()
  page.wait_for_function('window.PracticaScoreFiles && document.querySelector("#scoreFilesNew") && window.PracticaEditorWorkspace')
  page.evaluate("()=>{const real=window.PracticaEditorWorkspace;window.PracticaEditorWorkspace={...real,open:o=>{window.captured=o.xml;return real.open({...o,onSave:async v=>{window.qaSaved=v}})}};document.getElementById('scoreFilesOpen').click()}")
  page.locator('#scoreFilesNew').click()
  if w==320:page.evaluate("()=>document.documentElement.dataset.appearance='dark'")
  dlg=page.locator('#scoreFilesDialog')
  assert dlg.is_visible()
  assert page.locator('#scoreFilesLayout').input_value()==('solo' if profile=='piano' else 'voice')
  page.locator('#scoreFilesLayout').select_option('solo')
  page.locator('#scoreFilesAddInstrument').click()
  row=page.locator('#scoreFilesFormation select')
  assert row.count()==2
  row.nth(1).select_option('voice')
  assert page.locator('#scoreFilesKeyContext').is_visible()
  # Add/remove a temporary extra instrument; piano+voice remain.
  page.locator('#scoreFilesAddInstrument').click();row.nth(2).select_option('trumpet')
  page.get_by_role('button',name='Quitar instrumento 3').click();assert row.count()==2
  # The wheels use scroll snap and keyboard navigation. Explicit limits.
  num=page.locator('#scoreFilesNumerator');den=page.locator('#scoreFilesDenominator')
  assert num.get_attribute('aria-valuenow')=='4' and den.get_attribute('aria-valuenow')=='4'
  num.focus();num.press('Home');assert num.get_attribute('aria-valuenow')=='1';num.press('End');assert num.get_attribute('aria-valuenow')=='12'
  den.focus();den.press('End');assert den.get_attribute('aria-valuenow')=='16'
  page.wait_for_timeout(150)
  assert page.locator('#scoreFilesMeter').input_value()=='12/16'
  # Scroll itself changes the value, not just keyboard shortcuts.
  num.evaluate('e=>e.scrollTop=6*36');page.wait_for_timeout(200)
  assert num.get_attribute('aria-valuenow')=='7'
  num.press('End');page.wait_for_timeout(130)
  plus=page.locator('#scoreFilesKeyPlus');minus=page.locator('#scoreFilesKeyMinus')
  for _ in range(7):plus.click()
  assert plus.is_disabled() and page.locator('#scoreFilesKeyNames').inner_text()=='Do♯ mayor / La♯ menor'
  for _ in range(14):minus.click()
  assert minus.is_disabled() and page.locator('#scoreFilesKeyNames').inner_text()=='Do♭ mayor / La♭ menor'
  for _ in range(5):plus.click()
  assert page.locator('#scoreFilesKeyCount').inner_text()=='2 ♭' and page.locator('#scoreFilesKeyNames').inner_text()=='Si♭ mayor / Sol menor'
  # Controlled timestamps press the real Tap button; 500ms = 120 BPM.
  page.evaluate("()=>{let t=1000;Object.defineProperty(performance,'now',{configurable:true,value:()=>t});window.advanceTap=()=>{t+=500}}")
  for _ in range(4):page.locator('#scoreFilesTap').click();page.evaluate('advanceTap()')
  assert page.locator('#scoreFilesBpm').input_value()=='120'
  page.evaluate("()=>{delete performance.now}")
  # Dialog fits viewport (vertical scroll is intentional when short).
  bounds=dlg.bounding_box();assert bounds['x']>=-1 and bounds['x']+bounds['width']<=w+1 and bounds['y']>=-1 and bounds['y']+bounds['height']<=h+1,bounds
  page.screenshot(path=f'/tmp/p176-setup-{w}.png')
  page.get_by_role('button',name='Crear y editar').click()
  page.locator('.pse-piano-dialog[open]').wait_for(timeout=40000)
  xml=page.evaluate('window.captured');check_xml(xml,['Piano','Voz'],12,16,[-2,-2],120)
  # Both parts are genuine editable tracks with a shared meter/tempo.
  assert page.locator('.pse-piano-grid').count()>0
  active=page.locator('.pse-piano-dialog[open] .pse-track-pick[aria-pressed=true]')
  assert active.inner_text().startswith('Piano')
  page.locator('.pse-piano-dialog[open] .pse-track-pick').filter(has_text='Voz').click()
  page.wait_for_function("document.querySelector('.pse-piano-dialog[open] .pse-track-pick[aria-pressed=true]')?.textContent==='Voz'")
  assert page.locator('.pse-piano-dialog[open] .pse-piano-grid').count()==1
  if not mob:
   def insert():
    d=page.locator('.pse-piano-dialog[open]');g=d.locator('.pse-piano-grid')
    d.get_by_role('button',name='Añadir nota',exact=True).click()
    pos=g.evaluate("""g=>{const s=g.querySelector('.pse-roll-timeline'),r=g.getBoundingClientRect(),a=s.querySelector('[data-measure-line="1"]'),m=s.querySelector('[data-measure-line="2"]'),v=s.getBoundingClientRect();return {x:v.x+Number(a.getAttribute('x1'))+(Number(m.getAttribute('x1'))-Number(a.getAttribute('x1')))/5,y:r.y+r.height*.66}}""")
    page.mouse.click(pos['x'],pos['y']);page.wait_for_timeout(160)
    assert g.locator('[data-note][data-measure="1"]').count()>=1,(pos,g.locator('[data-note]').count())
   insert()
   page.locator('.pse-piano-dialog[open] .pse-track-pick').filter(has_text='Piano · D').click()
   page.wait_for_function("document.querySelector('.pse-piano-dialog[open] .pse-track-pick[aria-pressed=true]')?.textContent.startsWith('Piano')")
   insert()
   page.locator('.pse-piano-dialog[open] .pse-primary[aria-label^="Guardar"]').click()
   page.wait_for_function('window.qaSaved?.xml')
   saved=parsed(page.evaluate('window.qaSaved.xml'))
   assert [len(p.findall('.//pitch')) for p in saved.findall('part')]==[1,1]
   assert [p.find('measure').get('number') for p in saved.findall('part')]==['1','1']
   print('PASS actual notes inserted into both tracks and saved without empty pickup',flush=True)
   before=page.locator('.pse-piano-dialog[open] .pse-piano-grid').get_attribute('data-total-measures')
   grid=page.locator('.pse-piano-dialog[open] .pse-piano-grid')
   grid.evaluate('e=>e.scrollLeft=e.scrollWidth-e.clientWidth');page.wait_for_timeout(120)
   grid.get_by_role('button',name='Añadir varios compases al final').click()
   panel=page.get_by_role('dialog',name='Añadir compases al final')
   panel.get_by_role('spinbutton',name='Número de compases que añadir').fill('2')
   panel.get_by_role('button',name='Añadir',exact=True).click()
   page.wait_for_function("(n)=>document.querySelector('.pse-piano-dialog[open] .pse-piano-grid')?.dataset.totalMeasures===String(n)",arg=int(before)+2)
   page.evaluate('window.qaSaved=null')
   page.locator('.pse-piano-dialog[open] .pse-primary[aria-label^="Guardar"]').click()
   page.wait_for_function('window.qaSaved?.xml')
   expanded=parsed(page.evaluate('window.qaSaved.xml'))
   assert [len(p.findall('measure')) for p in expanded.findall('part')]==[6,6]
   print('PASS adding two bars at the end of both tracks, saved synchronously',flush=True)
  print('PASS',w,h,profile,'formation Piano + Voz, meter 12/16, 2 flats, BPM 120',flush=True)
  assert not errors,errors
  page.close()
 b.close()
server.shutdown()
