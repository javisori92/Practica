"""Direct ruler selection and exact score-number structural operations.
Synthetic original MusicXML only, real importer and editor, saved output checked.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
base=Path(__file__).resolve().parents[1]/'dist'
js='\n'.join((base/f).read_text() for f in ('piano-score-editor.js','voice-track.js','editor-workspace.js','score-files.js'))
css='\n'.join((base/f).read_text() for f in ('score-editor.css','editor-workspace.css'))
source=(base/'index.html').read_text();i=source.index('globalThis.PulsoImport=')
parser=source[source.rfind('<script>',0,i)+8:source.index('</script>',i)]
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}'+css+'</style><script>'+js+'\n'+parser+';window.saved=null;window.saves=0;</script>'
def note(midi,duration,staff=1,voice=1):
 names=['C','C','D','D','E','F','F','G','G','A','A','B'];alter='1' if midi%12 in [1,3,6,8,10] else ''
 return f'<note><pitch><step>{names[midi%12]}</step>'+('<alter>1</alter>' if alter else '')+f'<octave>{midi//12-1}</octave></pitch><duration>{duration}</duration><voice>{voice}</voice><type>{"whole" if duration==16 else "quarter"}</type><staff>{staff}</staff></note>'
def part(id,first,piano=False,offset=0):
 attrs='<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time>'+('<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>' if piano else '<clef><sign>G</sign><line>2</line></clef>')+'</attributes>'
 out=f'<part id="{id}">'
 for k in range(13):
  n=first+k;duration=4 if first==0 and k==0 else 16
  out+=f'<measure number="{n}"'+(' implicit="yes"' if first==0 and k==0 else '')+'>'+ (attrs if k==0 else '')+note(60+k+offset,duration)
  if piano:out+=f'<backup><duration>{duration}</duration></backup>'+note(43+k,duration,2,2)
  out+='</measure>'
 return out+'</part>'
def fixture(first=0,piano=False):
 return '<score-partwise version="4.0"><work><work-title>Test original</work-title></work><part-list><score-part id="P1"><part-name>'+('Piano' if piano else 'Flauta')+'</part-name></score-part>'+('' if piano else '<score-part id="P2"><part-name>Clarinete</part-name></score-part>')+'</part-list>'+part('P1',first,piano)+('' if piano else part('P2',first,False,12))+'</score-partwise>'
def shape(p,x,piano):
 return p.evaluate("""([x,piano])=>{const W=PracticaEditorWorkspace,E=PulsoPianoEditor;return W.partsOf(x).map(a=>E.parse(W.project(x,a.id),{mono:!piano}).measures.map(m=>[m.number,m.notes.filter(n=>!n.rest).map(n=>n.midi)]));}""",[x,piano])
def mark(d,number):
 m=d.locator('.pse-track-measure').filter(has_text=__import__('re').compile('^'+str(number)+'$'))
 m.scroll_into_view_if_needed();m.click()
def toolbar(d):return d.locator('.pse-direct-measure-tools')
def check_toolbar(p,d,w,number,ncols=1):
 t=toolbar(d);assert t.is_visible()
 assert 'C. '+str(number)==t.locator('.pse-direct-measure-label').inner_text()
 assert d.locator('.pse-column-selected').count()==ncols*3
 assert d.locator('.pse-track-range-actions').count()==0
 # All the primary actions are visible together, no horizontal strip clipping.
 head=d.locator('.pse-overview-head').bounding_box();assert head
 for action in ['Copiar compases','Pegar compases','Repetir compases','Vaciar notas de los compases','Eliminar compases','Deseleccionar compases']:
  b=t.get_by_role('button',name=action,exact=True);box=b.bounding_box();assert box and box['x']>=head['x']-1 and box['x']+box['width']<=head['x']+head['width']+1,(w,action,box,head)
  assert b.evaluate('e=>{const r=e.getBoundingClientRect(),at=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return at===e||e.contains(at)}'),(w,action,box)
 assert d.locator('.pse-track-measures').evaluate('e=>{const r=e.getBoundingClientRect(),at=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return at===e||e.contains(at)}'),w
def save(p,d,piano):
 prev=p.evaluate('saves');d.locator('.pse-header .pse-primary').click();p.wait_for_function('(n)=>saves>n',arg=prev);p.wait_for_function("document.querySelector('.pse-piano-dialog[open]')?.dataset.saving!=='true'")
 return shape(p,p.evaluate('saved'),piano)
def direct(d,label):toolbar(d).get_by_role('button',name=label,exact=True).click()
def confirm(p,kind,number):
 panel=p.locator('.pse-direct-measure[open]');panel.wait_for()
 assert panel.locator('.pse-measure-decision h3').inner_text()==f'¿{kind} compás {number}?' or panel.locator('.pse-measure-decision h3').inner_text()==f'¿{kind} el compás {number}?'
 return panel
def wait_done(p):p.locator('.pse-direct-measure[open]').wait_for(state='detached')
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h in [(320,568),(390,844),(844,390),(820,1180),(1180,820),(1440,900)]:
  for piano,first in [(False,0),(True,0),(False,5)]:
   p=b.new_page(viewport={'width':w,'height':h},has_touch=w<1300,is_mobile=w<1300);errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.set_content(html)
   x=fixture(first,piano);original=shape(p,x,piano)
   if piano:p.evaluate('(x)=>PulsoPianoEditor.open({xml:x,onSave:async(v)=>{window.saved=v.xml;saves++}})',x)
   else:p.evaluate('(x)=>PracticaEditorWorkspace.open({xml:x,onSave:async(v)=>{window.saved=v.xml;saves++}})',x)
   d=p.locator('.pse-piano-dialog[open]');d.wait_for()
   mark(d,8);check_toolbar(p,d,w,8)
   # Rango begins at the already selected column; return to one with X.
   d.locator('.pse-track-measures').click();mark(d,9);check_toolbar(p,d,w,'8–9',2)
   direct(d,'Deseleccionar compases');assert not toolbar(d).is_visible()
   mark(d,8);check_toolbar(p,d,w,8)
   # Copy exactly the selected column, no intermediate actions panel.
   direct(d,'Copiar compases');wait_done(p);assert toolbar(d).get_by_role('button',name='Pegar compases').is_enabled()
   mark(d,10);check_toolbar(p,d,w,10);direct(d,'Pegar compases')
   panel=p.locator('.pse-direct-measure[open]');panel.wait_for();assert panel.locator('h2').inner_text()=='Pegar en compás 10';assert panel.locator('select').count()==0
   panel.get_by_role('button',name='Pegar y reemplazar',exact=True).click();wait_done(p)
   paste=save(p,d,piano)
   i8=8-first;i10=10-first
   assert all(a[i10][1]==o[i8][1] and a[i10-1]==o[i10-1] and len(a)==len(o) for a,o in zip(paste,original)),(w,h,piano,first,paste)
   # The requested compás 8 is not compás 9, even with pickup.
   mark(d,8);direct(d,'Eliminar compases');panel=confirm(p,'Eliminar',8)
   panel.get_by_role('button',name='Cancelar',exact=True).click();wait_done(p);check_toolbar(p,d,w,8)
   direct(d,'Eliminar compases');panel=confirm(p,'Eliminar',8);panel.locator('.pse-measure-decision').get_by_role('button',name='Eliminar compases',exact=True).click();wait_done(p)
   deleted=save(p,d,piano)
   assert all(len(a)==len(o)-1 and a[i8][0]=='8' and a[i8][1]==o[i8+1][1] and a[i8-1]==o[i8-1] for a,o in zip(deleted,paste)),(w,h,piano,first,deleted)
   d.get_by_role('button',name='Deshacer',exact=True).click();p.wait_for_function('document.querySelectorAll(".pse-track-measure").length===13');restored=save(p,d,piano);assert restored==paste
   # Direct multiple selection: select the range then clear all lanes without shifting.
   d.locator('.pse-roll-advanced').evaluate('e=>e.open=true');d.locator('.pse-range-menu').click();mark(d,8);mark(d,9);check_toolbar(p,d,w,'8–9',2)
   direct(d,'Vaciar notas de los compases');panel=p.locator('.pse-direct-measure[open]');panel.wait_for();assert '8' in panel.locator('.pse-measure-decision h3').inner_text() and '9' in panel.locator('.pse-measure-decision h3').inner_text()
   panel.locator('.pse-measure-decision').get_by_role('button',name='Vaciar notas',exact=True).click();wait_done(p)
   cleared=save(p,d,piano);assert all(len(a)==len(o) and a[i8][1]==[] and a[i8+1][1]==[] and a[i8-1]==o[i8-1] and a[i8+2]==o[i8+2] for a,o in zip(cleared,paste)),cleared
   mark(d,6);direct(d,'Copiar compases');wait_done(p);mark(d,8);direct(d,'Pegar compases');panel=p.locator('.pse-direct-measure[open]');panel.wait_for();panel.get_by_role('button',name='Pegar e insertar',exact=True).click();wait_done(p)
   inserted=save(p,d,piano);i6=6-first
   assert all(len(a)==len(o)+1 and a[i8][0]=='8' and a[i8][1]==o[i6][1] and a[i8+1][1]==o[i8][1] for a,o in zip(inserted,cleared)),inserted
   mark(d,6);direct(d,'Repetir compases');wait_done(p)
   repeated=save(p,d,piano);assert all(len(a)==len(o)+1 and a[i6+1][1]==o[i6][1] for a,o in zip(repeated,inserted)),repeated
   assert not errors,errors;print('PASS direct copy, exact target/delete, cancel, undo, multi-clear, insert and repeat',w,h,'piano' if piano else 'ensemble','first',first,flush=True)
   p.close()
 b.close()
