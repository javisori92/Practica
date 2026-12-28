from playwright.sync_api import sync_playwright
from pathlib import Path
import sys
base=Path(__file__).resolve().parents[1]/'dist'
js='\n'.join((base/f).read_text() for f in ('piano-score-editor.js','voice-track.js','editor-workspace.js','score-files.js','score-nav.js'))
css='\n'.join((base/f).read_text() for f in ('score-editor.css','editor-workspace.css'))
source=(base/'index.html').read_text();i=source.index('globalThis.PulsoImport=')
parser=source[source.rfind('<script>',0,i)+8:source.index('</script>',i)]
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}'+css+'</style><script>'+js+'\n'+parser+';window.saves=[];</script>'
def part(id,marks=False):
 def m(i):
  attrs='<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>' if i==1 else ''
  start='<barline location="left"><repeat direction="forward"/></barline>' if marks and i==1 else ''
  start+='<barline location="left"><ending number="1" type="start">1.</ending></barline>' if marks and i==3 else ''
  start+='<barline location="left"><ending number="2" type="start">2.</ending></barline>' if marks and i==4 else ''
  end='<barline location="right"><ending number="1" type="stop"/><repeat direction="backward" times="2"/></barline>' if marks and i==3 else ''
  end+='<barline location="right"><ending number="2" type="stop"/></barline>' if marks and i==4 else ''
  return '<measure number="'+str(i)+'">'+attrs+start+'<note><pitch><step>'+['C','E','D','F'][i%4]+'</step><octave>4</octave></pitch><duration>16</duration><voice>1</voice><type>whole</type><staff>1</staff></note>'+end+'</measure>'
 return '<part id="'+id+'">'+''.join(m(i) for i in range(1,7))+'</part>'
def fixture(multi):
 return '<score-partwise version="4.0"><work><work-title>Test original</work-title></work><part-list><score-part id="P1"><part-name>Flauta</part-name></score-part>'+('<score-part id="P2"><part-name>Oboe</part-name></score-part>' if multi else '')+'</part-list>'+part('P1',not multi)+(part('P2',True) if multi else '')+'</score-partwise>'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h in [(390,844),(844,390),(820,1180),(1180,820),(1440,900)]:
  for multi in [False,True]:
   p=b.new_page(viewport={'width':w,'height':h},has_touch=w<1300,is_mobile=w<1300);errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.set_content(html)
   x=fixture(multi);p.evaluate('(x)=>PracticaEditorWorkspace.open({xml:x,onSave:async(v)=>{saves.push(v)}})',x)
   d=p.locator('.pse-piano-dialog[open]');d.wait_for()
   # all marks visible even when only in inactive second part
   assert d.locator('.pse-navmarks-volta').count()==2
   assert d.locator('.pse-navmarks-badge').count()==2
   d.locator('.pse-navmarks-badge').first.click();panel=d.locator('.pse-navmarks-panel');panel.wait_for()
   panel.get_by_role('spinbutton',name='Número de pasadas').fill('3')
   panel.get_by_role('button',name='Guardar cambio').click();panel.wait_for(state='hidden')
   d.locator('.pse-header .pse-primary').click();p.wait_for_function('saves.length===1')
   post=p.evaluate('''()=>{let x=saves[0].xml;return {marks:PracticaNavigationEdit.list(x),notes:[...new DOMParser().parseFromString(x,'application/xml').querySelectorAll('note > pitch')].map(a=>a.textContent)}}''')
   assert post['marks']['marks'][0]['times']==3 and not post['marks']['errors'],post
   assert len(post['notes'])==6*(2 if multi else 1)
   # Remove complete repeat, and verify paired start/end gone. Existing volta retained.
   d.locator('.pse-navmarks-badge').first.click();panel.get_by_role('button',name='Eliminar marca y casillas (2)').click();panel.wait_for(state='hidden')
   assert d.locator('.pse-navmarks-badge').count()==0 and d.locator('.pse-navmarks-volta').count()==0
   d.get_by_role('button',name='Deshacer',exact=True).click();p.wait_for_function("document.querySelectorAll('.pse-navmarks-badge').length===2")
   # Add a new Segno and protect unresolved D.S.
   d.locator('.pse-roll-advanced').evaluate('e=>e.open=true');d.locator('.pse-navmarks-open').click()
   panel.get_by_role('combobox',name='Tipo de marca').select_option('ds')
   panel.get_by_role('button',name='Añadir marca').click()
   assert panel.is_visible() and 'Segno' in panel.locator('.pse-navmarks-message').inner_text()
   panel.get_by_role('combobox',name='Tipo de marca').select_option('segno')
   panel.get_by_role('combobox',name='Compás de inicio').select_option('0')
   panel.get_by_role('button',name='Añadir marca').click();panel.wait_for(state='hidden')
   assert d.locator('.pse-navmarks-badge').count()==2
   assert 'Segno' in d.locator('.pse-navmarks-badge').first.get_attribute('aria-label')
   assert not errors,errors
   p.screenshot(path=str(base.parent/f'nav-{w}x{h}-{multi}.png'))
   print('PASS marks repeat/volta/cross-track/remove/undo/jump validation',w,h,multi,flush=True)
   p.close()
 b.close()
