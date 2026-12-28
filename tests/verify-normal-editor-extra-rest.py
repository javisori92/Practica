from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
base=Path(__file__).resolve().parents[1]/'dist'
js='\n'.join((base/f).read_text() for f in ('piano-score-editor.js','voice-track.js','editor-workspace.js','score-files.js'))
css='\n'.join((base/f).read_text() for f in ('score-editor.css','editor-workspace.css'))
source=(base/'index.html').read_text();i=source.index('globalThis.PulsoImport=')
parser=source[source.rfind('<script>',0,i)+8:source.index('</script>',i)]
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}'+css+'</style><script>'+js+'\n'+parser+';window.saves=[];</script>'
def note(step,octave=4):
 return f'<note><pitch><step>{step}</step><octave>{octave}</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>'
def part(id):
 return '<part id="'+id+'">'+''.join('<measure number="'+str(i)+'">'+('<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>' if i==1 else '')+note('C')+note('E')+'<note><rest/><duration>8</duration><voice>1</voice><type>half</type><staff>1</staff></note></measure>' for i in [1,2])+'</part>'
xml='<score-partwise version="4.0"><work><work-title>Test original</work-title></work><part-list><score-part id="P1"><part-name>Flauta</part-name><score-instrument id="P1-I1"><instrument-name>Flute</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>74</midi-program></midi-instrument></score-part><score-part id="P2"><part-name>Oboe</part-name></score-part></part-list>'+part('P1')+part('P2')+'</score-partwise>'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h in [(390,844),(1180,820)]:
  pg=b.new_page(viewport={'width':w,'height':h},has_touch=True,is_mobile=True);errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.set_content(html)
  pg.evaluate('(x)=>PracticaEditorWorkspace.open({xml:x,onSave:async(v)=>{saves.push(v)}})',xml)
  d=pg.locator('.pse-piano-dialog[open]');d.wait_for();g=d.locator('.pse-piano-grid')
  # select last note in first bar, repeat in free beat
  g.locator('[data-measure="0"][data-pitch="64"] [data-roll-bar]').click()
  d.locator('.pse-roll-advanced').evaluate('e=>e.open=true');d.locator('.pse-repeat-notes').click()
  assert g.locator('[data-measure="0"][data-pitch="64"]').count()==2,pg.locator('.pse-message').inner_text()
  # duplicate actual track, with original edited note
  d.locator('.pse-roll-advanced').evaluate('e=>e.open=true');d.locator('.pse-track-duplicate').click()
  pg.wait_for_function("document.querySelectorAll('.pse-track-pick').length===3")
  assert d.locator('.pse-track-pick[aria-pressed=true]').inner_text()=='Flauta (copia)'
  # Change duplicate instrument, retain actual written pitches.
  d.locator('.pse-roll-advanced').evaluate('e=>e.open=true');d.locator('.pse-track-instrument').click()
  pick=pg.locator('.ew-instrument-picker');pick.wait_for();pick.get_by_role('combobox').select_option('trumpet');pick.get_by_role('button',name='Cambiar instrumento').click()
  pg.wait_for_function("document.querySelector('.pse-track-pick[aria-pressed=true]')?.textContent==='Trompeta en Si♭'")
  # Save a separate copy; title and flag distinct.
  pg.once('dialog',lambda a:a.accept('Copia de pruebas'));d.locator('.pse-roll-advanced').evaluate('e=>e.open=true');d.locator('.pse-save-copy').click();pg.wait_for_function('saves.length===1')
  result=pg.evaluate('''()=>{const v=saves[0],W=PracticaEditorWorkspace,E=PulsoPianoEditor,ids=W.partsOf(v.xml),x=W.project(v.xml,ids[2].id),p=E.parse(x,{mono:true}),doc=new DOMParser().parseFromString(v.xml,'application/xml');return {title:v.title,saveAs:v.saveAs,ids:ids.map(p=>p.id),notes:p.measures[0].notes.filter(e=>!e.rest).map(e=>[e.midi,e.at/p.measures[0].div,e.duration/p.measures[0].div]),program:[...doc.querySelectorAll('score-part')].at(-1).querySelector('midi-program').textContent,transpose:p.doc.querySelector('transpose > chromatic').textContent,oldProgram:doc.querySelector('midi-program').textContent,work:doc.querySelector('work-title').textContent}}''')
  assert result=={'title':'Copia de pruebas','saveAs':True,'ids':['P1','P2','P3'],'notes':[[60,0,1],[64,1,1],[64,2,1]],'program':'57','transpose':'-2','oldProgram':'74','work':'Copia de pruebas'},result
  d.locator('.pse-header .pse-primary').click();pg.wait_for_function('saves.length===2')
  normal=pg.evaluate('saves[1]');assert normal['title']!='Copia de pruebas' and not normal.get('saveAs'),normal
  assert not errors,errors;print('PASS repeat/duplicate/instrument/save as/save distinct',w,h,result,flush=True);pg.close()
 b.close()
