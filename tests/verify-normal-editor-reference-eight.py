"""One visible normal editor, written measures, per-track switching and quick navigation."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
base=Path(__file__).resolve().parents[1]
js='\n'.join((base/'dist'/name).read_text() for name in ['piano-score-editor.js','voice-track.js','editor-workspace.js'])
css='\n'.join((base/'dist'/name).read_text() for name in ['score-editor.css','editor-workspace.css'])
def note(step,octave,duration=4):
 return f'<note><pitch><step>{step}</step><octave>{octave}</octave></pitch><duration>{duration}</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>'
def part(id,lines,octave):
 out=f'<part id="{id}">'
 for i,line in enumerate(lines):
  at='<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>' if i==0 else ''
  out+=f'<measure number="{i+1}">'+at+''.join(note(n,octave) for n in line)+'</measure>'
 return out+'</part>'
xml='<score-partwise version="4.0"><work><work-title>Test original</work-title></work><part-list><score-part id="P1"><part-name>Flauta</part-name></score-part><score-part id="P2"><part-name>Clarinete</part-name></score-part><score-part id="P3"><part-name>Oboe</part-name></score-part></part-list>'+part('P1',['ABCD','EFGA','GABC','DFCA']*2,4)+part('P2',['DCBA','CDEF','GAAC','EECC']*2,4)+part('P3',['CDEF','FEAB','ACAB','EFDE']*2,4)+'</score-partwise>'
source=(base/'dist'/'index.html').read_text();pos=source.index('globalThis.PulsoImport=');stub=source[source.rfind('<script>',0,pos)+8:source.index('</script>',pos)]+';window.saved=null;'

html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}'+css+'</style><script>'+js+'\n'+stub+'</script>'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h in [(390,844),(844,390),(820,1180),(1180,820),(1440,900)]:
  p=b.new_page(viewport={'width':w,'height':h},has_touch=w<1300,is_mobile=w<1300);errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.set_content(html)
  p.evaluate('(x)=>PracticaEditorWorkspace.open({xml:x,onSave:async(v)=>{window.saved=v.xml}})',xml)
  d=p.locator('.pse-piano-dialog[open]');d.wait_for();assert p.locator('dialog[open]').count()==1
  g=d.locator('.pse-piano-grid');tracks=d.locator('.pse-track-timeline');nav=d.locator('.pse-quick-nav input');assert d.locator('.pse-track-pick').count()==3
  boxes=[e.bounding_box() for e in [tracks,nav,g]];assert all(box and box['height']>=10 for box in boxes),(w,h,boxes);assert boxes[1]['y']<boxes[0]['y']<boxes[2]['y'],boxes; rect=d.bounding_box();assert rect['width']==w and abs(rect['height']-h)<=1,rect; p.screenshot(path=str(base/f'layout-normal-{w}x{h}.png'))
  assert tracks.locator('.pse-track-measure').count()==8
  assert tracks.locator('.pse-track-measure').first.bounding_box()['width']>=43
  # The default favours legibility; all eight remain accessible by zooming out.
  for _ in range(4):
   if tracks.evaluate('e=>e.scrollWidth<=e.clientWidth+2'):break
   d.locator('.pse-roll-advanced summary').first.click();group=d.locator('.pse-tool-group').filter(has_text='Zoom de pistas');
   if not group.evaluate('e=>e.open'):group.locator('summary').click()
   d.get_by_role('button',name='Reducir pistas',exact=True).click()
  assert tracks.evaluate('e=>e.scrollWidth<=e.clientWidth+2'),w
  tracks.evaluate('e=>e.scrollLeft=0')
  assert tracks.locator('.pse-track-measure').last.bounding_box()['x']+tracks.locator('.pse-track-measure').last.bounding_box()['width']<=w+2
  p.screenshot(path=str(base/f'layout-eight-{w}x{h}.png')); print('PASS 8 bars accessible after zoom, readable default',w,h,flush=True);p.close();continue
  nav.evaluate("(e)=>{e.value=39;e.dispatchEvent(new Event('input',{bubbles:true}))}");p.wait_for_timeout(50)
  assert nav.get_attribute('aria-valuetext')=='Compás 40 de 48',(w,h,nav.get_attribute('aria-valuetext'))
  assert g.evaluate('g=>g.scrollLeft')>0
  nav.press('ArrowRight');assert nav.get_attribute('aria-valuetext')=='Compás 41 de 48'
  nav.press('ArrowLeft');assert nav.get_attribute('aria-valuetext')=='Compás 40 de 48'; assert not errors,errors;print('PASS normal',w,h,boxes,flush=True);p.close();continue
  # Similar direct track selection, keep scroll and one editor; first edit survives switch.
  tracks.get_by_role('button',name='Clarinete, compás 40',exact=True).click();p.wait_for_function("document.querySelector('.pse-track-pick[aria-pressed=true]')?.textContent==='Clarinete'");assert p.locator('dialog[open]').count()==1
  assert d.locator('.pse-navigation select').input_value()=='39'
  # Add a new instrument immediately in the same editor.
  d.locator('.pse-track-add').click();dd=p.locator('.ew-instrument-picker');dd.wait_for();dd.get_by_role('combobox').select_option('trumpet');dd.get_by_role('button',name='Añadir pista').click();p.wait_for_function("document.querySelector('.pse-track-pick[aria-pressed=true]')?.textContent==='Trompeta en Si♭'");assert d.locator('.pse-track-pick').count()==4
  # Direct measure controls distinguish a complete ensemble change from the ordinary part edits.
  d.locator('.pse-track-measures').click();d.locator('.pse-roll-advanced').evaluate('e=>e.open=true');d.get_by_role('button',name='Copiar, pegar y eliminar compases',exact=True).click();panel=p.locator('.ew-measure-ops');panel.wait_for();panel.get_by_label('Desde',exact=True).select_option('39');panel.get_by_label('Hasta',exact=True).select_option('39');panel.get_by_role('button',name='Repetir',exact=True).click();panel.wait_for(state='detached');p.wait_for_function("document.querySelectorAll('.pse-track-measure').length===49")
  # Undo the global measure change while the new track is still selected.
  d.get_by_role('button',name='Deshacer',exact=True).click();p.wait_for_function("document.querySelectorAll('.pse-track-measure').length===48")
  # Write on blank trumpet at bar 1, then switch away; final save includes both original and new part.
  nav=d.locator('.pse-quick-nav input');nav.press('Home');g=d.locator('.pse-piano-grid');g.evaluate("g=>{const v=g.querySelector('.pse-roll-timeline'),r=+v.getAttribute('height')/89;g.scrollLeft=0;g.scrollTop=(108-60+.5)*r+64-Math.min(g.clientHeight-20,110);}")
  d.locator('.pse-roll-add-toggle').click();pos=g.evaluate("g=>{const v=g.querySelector('.pse-roll-timeline'),row=+v.getAttribute('height')/89,px=(+v.getAttribute('width')-20)/192,r=v.getBoundingClientRect();return {x:r.x+Math.max(3,px*.13),y:r.y+(108-60+.5)*row}}")
  p.mouse.click(pos['x'],pos['y']);p.wait_for_function("document.querySelector('.pse-piano-grid [data-pitch=\"60\"]')")
  d.locator('.pse-track-timeline').get_by_role('button',name='Flauta',exact=True).click();p.wait_for_function("document.querySelector('.pse-track-pick[aria-pressed=true]')?.textContent==='Flauta'")
  d.locator('.pse-header .pse-primary').click();p.wait_for_function('window.saved!==null');out=p.evaluate("""()=>{const a=PracticaEditorWorkspace,p=a.partsOf(saved),m=PulsoPianoEditor.parse(a.project(saved,p[3].id),{mono:true});return {parts:p.map(x=>[x.name,x.count,x.notes]),pitch:m.measures[0].notes.find(n=>!n.rest)?.midi}}""");assert out['parts']==[['Flauta',48,192],['Clarinete',48,192],['Oboe',48,192],['Trompeta en Si♭',48,1]] and out['pitch']==60,out
  assert not errors,errors;print('PASS continuous tracks, range C40, switch, add, measures, undo, save',w,h,flush=True);p.close()
 b.close()
