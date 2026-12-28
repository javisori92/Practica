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
xml='<score-partwise version="4.0"><work><work-title>Test original</work-title></work><part-list><score-part id="P1"><part-name>Flauta</part-name></score-part><score-part id="P2"><part-name>Clarinete</part-name></score-part><score-part id="P3"><part-name>Oboe</part-name></score-part></part-list>'+part('P1',['ABCD','EFGA','GABC','DFCA']*12,4)+part('P2',['DCBA','CDEF','GAAC','EECC']*12,4)+part('P3',['CDEF','FEAB','ACAB','EFDE']*12,4)+'</score-partwise>'
source=(base/'dist'/'index.html').read_text();pos=source.index('globalThis.PulsoImport=');stub=source[source.rfind('<script>',0,pos)+8:source.index('</script>',pos)]+';window.saved=null;'

html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}'+css+'</style><script>'+js+'\n'+stub+'</script>'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h in [(320,568),(390,844),(844,390),(820,1180),(1180,820),(1440,900)]:
  p=b.new_page(viewport={'width':w,'height':h},has_touch=w<1300,is_mobile=w<1300);errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.set_content(html)
  p.evaluate('(x)=>PracticaEditorWorkspace.open({xml:x,onSave:async(v)=>{window.saved=v.xml}})',xml)
  d=p.locator('.pse-piano-dialog[open]');d.wait_for();assert p.locator('dialog[open]').count()==1
  g=d.locator('.pse-piano-grid');tracks=d.locator('.pse-track-timeline');nav=d.locator('.pse-quick-nav input');assert d.locator('.pse-track-pick').count()==3
  boxes=[e.bounding_box() for e in [tracks,nav,g]];assert all(box and box['height']>=10 for box in boxes),(w,h,boxes);assert boxes[0]['y']<boxes[1]['y']<boxes[2]['y'],boxes
  assert tracks.locator('.pse-track-measure').count()==48
  nav.evaluate("(e)=>{e.value=39;e.dispatchEvent(new Event('input',{bubbles:true}))}");p.wait_for_timeout(50)
  assert nav.get_attribute('aria-valuetext')=='Compás 40 de 48',(w,h,nav.get_attribute('aria-valuetext'))
  assert abs(g.evaluate('g=>g.scrollLeft')-tracks.evaluate('g=>g.scrollLeft'))<=1
  nav.press('ArrowRight');assert nav.get_attribute('aria-valuetext')=='Compás 41 de 48'
  nav.press('ArrowLeft');assert nav.get_attribute('aria-valuetext')=='Compás 40 de 48'
  # Carry edits from an inactive instrument and the still-unsaved current
  # instrument through the structural operation and every undo/redo.
  nav.press('Home');tracks.get_by_role('button',name='Clarinete',exact=True).click();p.wait_for_function("document.querySelector('.pse-track-pick[aria-pressed=true]')?.textContent==='Clarinete'")
  g.locator('[data-note="0"][data-measure="0"]').press('ArrowUp')
  tracks.get_by_role('button',name='Flauta',exact=True).click();p.wait_for_function("document.querySelector('.pse-track-pick[aria-pressed=true]')?.textContent==='Flauta'")
  g.locator('[data-note="0"][data-measure="0"]').press('ArrowUp')
  # Select full vertical columns across every instrument, not just active track.
  d.locator('.pse-track-measures').click();assert d.locator('.pse-track-measures').get_attribute('aria-pressed')=='true';assert d.locator('.pse-measure-overlay').count()==0
  # Select through a ruler and an unrelated instrument lane (still no active-track swap).
  nav.press('Home');tracks.get_by_role('button',name='Ir al compás 2',exact=True).click();tracks.get_by_role('button',name='Clarinete, compás 3',exact=True).click()
  cols=tracks.locator('.pse-column-selected').evaluate_all('xs=>xs.map(e=>Number(e.dataset.column))');assert cols.count(1)==4 and cols.count(2)==4,(w,h,cols)
  assert tracks.locator('.pse-track-pick[aria-pressed=true]').inner_text()=='Flauta'
  d.locator('.pse-roll-advanced').evaluate('e=>e.open=true');d.get_by_role('button',name='Copiar, pegar y eliminar compases',exact=True).click();panel=p.locator('.ew-measure-ops[open]');panel.wait_for();assert p.locator('dialog[open]').count()==1
  assert panel.get_by_label('Desde',exact=True).input_value()=='1' and panel.get_by_label('Hasta',exact=True).input_value()=='2'
  br=panel.bounding_box();assert br['x']>=-1 and br['y']>=-1 and br['x']+br['width']<=w+1 and br['y']+br['height']<=h+1,(w,h,br)
  close=panel.get_by_role('button',name='Cerrar',exact=True);assert close.is_visible();close.click();assert d.locator('.pse-measure-overlay').count()==0
  assert d.locator('.pse-topbar[inert]').count()==0 and d.locator('.pse-measure-direct-copy').is_enabled()
  # Confirmation cannot accidentally invoke background keyboard shortcuts.
  d.locator('.pse-roll-advanced').evaluate('e=>e.open=true');d.get_by_role('button',name='Copiar, pegar y eliminar compases',exact=True).click();panel.wait_for();panel.get_by_role('button',name='Eliminar compases',exact=True).click()
  decision=panel.locator('.pse-measure-decision');assert decision.is_visible() and p.locator('dialog[open]').count()==1
  assert 'todos los instrumentos' in decision.inner_text()
  assert not panel.locator('.pse-body').is_visible()
  p.keyboard.press('Escape');assert panel.is_visible() and not decision.is_visible()
  # Cancel confirmation leaves all tracks untouched.
  assert tracks.locator('.pse-track-measure').count()==48
  panel.get_by_role('button',name='Eliminar compases',exact=True).click()
  decision.get_by_role('button',name='Cancelar',exact=True).click()
  assert panel.is_visible() and tracks.locator('.pse-track-measure').count()==48
  # The same editor DOM node survives deletion; no top-layer reopen.
  d.evaluate("e=>window.activeBeforeDelete=e")
  panel.get_by_role('button',name='Eliminar compases',exact=True).click()
  decision.get_by_role('button',name='Eliminar compases',exact=True).click()
  panel.wait_for(state='detached')
  p.wait_for_function("document.querySelectorAll('.pse-track-measure').length===46")
  assert d.evaluate("e=>e===window.activeBeforeDelete")
  assert not d.locator('[inert]').count() and p.locator('dialog[open]').count()==1
  assert d.get_by_role('button',name='Deshacer',exact=True).is_enabled()
  # Deshacer restores all original measures and the active dialog responds.
  d.get_by_role('button',name='Deshacer',exact=True).click();p.wait_for_function("document.querySelectorAll('.pse-track-measure').length===48")
  d.get_by_role('button',name='Rehacer',exact=True).click();p.wait_for_function("document.querySelectorAll('.pse-track-measure').length===46")
  assert d.evaluate("e=>e===window.activeBeforeDelete")
  d.get_by_role('button',name='Deshacer',exact=True).click();p.wait_for_function("document.querySelectorAll('.pse-track-measure').length===48")
  # Explicit partial clear leaves the timeline intact, removes selected notes only.
  d.locator('.pse-track-measures').click();nav.press('Home');tracks.get_by_role('button',name='Ir al compás 2',exact=True).click();d.locator('.pse-roll-advanced').evaluate('e=>e.open=true');d.get_by_role('button',name='Copiar, pegar y eliminar compases',exact=True).click();panel.wait_for()
  panel.get_by_label('Clarinete',exact=True).uncheck();panel.get_by_label('Oboe',exact=True).uncheck()
  assert panel.get_by_role('button',name='Eliminar compases',exact=True).is_disabled()
  panel.get_by_role('button',name='Vaciar notas',exact=True).click();decision.get_by_role('button',name='Vaciar notas',exact=True).click()
  panel.wait_for(state='detached');assert tracks.locator('.pse-track-measure').count()==48
  d.locator('.pse-header .pse-primary').click();p.wait_for_function('saved!==null')
  notes=p.evaluate("""()=>{const W=PracticaEditorWorkspace,E=PulsoPianoEditor;return W.partsOf(saved).map(row=>({id:row.id,count:row.count,n:E.parse(W.project(saved,row.id),{mono:true}).measure(1).notes.filter(n=>!n.rest).length,pitch:E.parse(W.project(saved,row.id),{mono:true}).measure(0).notes.find(n=>!n.rest).midi}))}""")
  assert notes==[{'id':'P1','count':48,'n':0,'pitch':70},{'id':'P2','count':48,'n':4,'pitch':63},{'id':'P3','count':48,'n':4,'pitch':60}],notes
  assert not errors,errors;print('PASS confirm/cancel, in-place delete/undo/redo, partial clear',w,h,flush=True);p.close()
 b.close()
