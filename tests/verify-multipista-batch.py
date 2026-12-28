"""Visual smoke test with real app stylesheet order, real editor entry points,
and a synthetic authored 8-bar MusicXML fixture. Optional reference prototype
for geometry comparison; no audio played. Pass Chromium executable,
optionally reference dist and screenshot directory."""
from pathlib import Path
from html.parser import HTMLParser
from playwright.sync_api import sync_playwright
import re,sys,json
base=Path(__file__).resolve().parents[1]/'dist'
reference=None
screens=None
if screens:screens.mkdir(parents=True,exist_ok=True)
source=(base/'index.html').read_text()
class Styles(HTMLParser):
 def __init__(self):super().__init__();self.styles=[];self.instyle=False
 def handle_starttag(self,tag,attrs):
  if tag=='style':self.instyle=True
  if tag=='link' and dict(attrs).get('rel')=='stylesheet':
   name=dict(attrs)['href'].split('?')[0];p=base/name
   if not p.exists():p=base.parent/name
   if p.exists():self.styles.append(p.read_text())
   else:print('Optional stylesheet not present:',name)
 def handle_data(self,d):
  if self.instyle:self.styles.append(d)
 def handle_endtag(self,tag):
  if tag=='style':self.instyle=False
styles=Styles();styles.feed(source);css='\n'.join(styles.styles)
js='\n'.join((base/f).read_text() for f in ('piano-score-editor.js','piano-arcade.js','ensemble-mix.js','voice-track.js','arcade-sequencer.js','editor-workspace.js','score-files.js'))
idx=source.index('globalThis.PulsoImport=')
parser=source[source.rfind('<script>',0,idx)+8:source.index('</script>',idx)]
j=source.index('function validMeter(v)')
clock=source[source.rfind('(function(root)',0,j):source.index('</script>',source.index('root.PulsoTimeline=',j))]
scan=(base/'scan-flow.js').read_text()
routing=scan[scan.index(' async function editor('):scan.index(" $('scanScore').onclick=open;")]+scan[scan.index(" let openingSaved=false;"):scan.index('\n}\n const startWhenReady')]
stub="""const $=id=>document.getElementById(id);let editorReturn=false,dialog=$('scan'),saved=null,errors=[],legacy=0;
const bridge={original:async()=>({xml:window.fixture,initialTitle:'Prueba de interfaz',pieceId:'qa'}),saveEdited:async x=>{saved=x},tell:s=>errors.push(s),reopenSheet:()=>{$('sheetViewer').showModal()}};
const reset=()=>{},exportAs=()=>{};window.PulsoEditor={open:()=>{legacy++;throw Error('Legacy editor called')}};
"""
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>'+css+'</style><dialog id="scan"></dialog><dialog id="sheetViewer"><button id="scanEditSaved">Editar partitura</button></dialog><script>'+js+'\n'+parser+'\n'+clock+'\n'+stub+routing+'</script>'

def note(p='C',duration=4,voice=1,chord=False,extra=''):
 return f'<note>{"<chord/>" if chord else ""}<pitch><step>{p}</step><octave>4</octave></pitch><duration>{duration}</duration><voice>{voice}</voice><type>{"whole" if duration==16 else "half" if duration==8 else "quarter"}</type>{extra}</note>'
attrs='<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>'
def score(parts=18,bars=207):
 ids=[f'P{i+1}' for i in range(parts)]
 body=''
 for j,p in enumerate(ids):
  body+=f'<part id="{p}">'
  for i in range(bars):
   # Original synthetic held quarter-note exercise, with a second voice on P1.
   first=note('C')+note('E',4,chord=True)+note('C')+note('C')+note('C')
   if j==0:first+='<backup><duration>16</duration></backup>'+note('G',16,voice=2)
   body+=f'<measure number="{i+1}">'+(attrs if i==0 else '')+first+'</measure>'
  body+='</part>'
 return '<score-partwise version="4.0"><work><work-title>QA multipista</work-title></work><part-list>'+''.join(f'<score-part id="{p}"><part-name>Instrumento {i+1}</part-name></score-part>' for i,p in enumerate(ids))+'</part-list>'+body+'</score-partwise>'
def linked():
 return '<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>QA</part-name></score-part></part-list><part id="P1"><measure number="1">'+attrs+note('C',4,extra='<tie type="start"/><notations><tied type="start"/><slur number="1" type="start"/></notations>')+note('C',4,extra='<tie type="stop"/><notations><tied type="stop"/></notations>')+note('E',4,extra='<notations><slur number="1" type="stop"/></notations>')+note('F',4)+'</measure></part></score-partwise>'

with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 p=b.new_page();p.set_content(html)
 # This tests 800 notes at once, checking exact surviving voice and timestamps.
 result=p.evaluate("""xml=>{const A=PulsoPianoEditor,X=PracticaEditorWorkspace;const s=A.parse(PracticaVoiceTrack.project({doc:PracticaVoiceTrack.parseDoc(xml),id:'P1'}),{mono:true,polyStaff:true}),before=s.measures.map(m=>m.notes.filter(n=>n.voice==='2').map(n=>[n.at,n.duration,n.midi]));const selected=s.measures.flatMap(m=>m.notes.filter(e=>e.voice==='1').map(e=>({m,e})));const start=performance.now();A.deleteNoteBatch(s,selected);const out=A.parse(A.serialize(s),{mono:true,polyStaff:true});return {count:selected.length,ms:performance.now()-start,remaining:out.measures.reduce((n,m)=>n+m.notes.filter(e=>!e.rest).length,0),same:JSON.stringify(before)===JSON.stringify(out.measures.map(m=>m.notes.filter(n=>n.voice==='2').map(n=>[n.at,n.duration,n.midi]))),timing:out.measures.every(m=>m.total===m.expected)};}""",score(2,160))
 assert result['count']==800 and result['remaining']==160 and result['same'] and result['timing'],result
 print('PASS batch delete 800 notes, preserve another voice:',result,flush=True)
 result=p.evaluate("""xml=>{const A=PulsoPianoEditor,s=A.parse(xml,{mono:true,polyStaff:true}),m=s.measures[0];A.deleteNoteBatch(s,[{m,e:m.notes[0]}]);const res=A.parse(A.serialize(s),{mono:true,polyStaff:true});return {notes:res.measures[0].notes.map(n=>[n.at,n.duration,n.midi]),ties:res.doc.querySelectorAll('tie,tied,slur').length,total:res.measures[0].total};}""",linked())
 assert result=={'notes':[[4,4,60],[8,4,64],[12,4,65]],'ties':0,'total':16},result
 print('PASS linked-note deletion, retain later repeated attack and exact timing',result,flush=True)
 # A tuplet middle note becomes a timed rest rather than corrupting the group.
 triplet='<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>'
 tripattrs=attrs.replace('<divisions>4</divisions>','<divisions>6</divisions>')
 def trip(p,nt=''):
  return f'<note><pitch><step>{p}</step><octave>4</octave></pitch><duration>2</duration><voice>1</voice><type>eighth</type>{triplet}{nt}</note>'
 tripxml='<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>QA</part-name></score-part></part-list><part id="P1"><measure number="1">'+tripattrs+trip('C','<notations><tuplet type="start" number="1"/></notations>')+trip('D')+trip('E','<notations><tuplet type="stop" number="1"/></notations>')+'<forward><duration>18</duration></forward></measure></part></score-partwise>'
 r=p.evaluate("""xml=>{const A=PulsoPianoEditor,s=A.parse(xml,{mono:true,polyStaff:true}),m=s.measures[0];A.deleteNoteBatch(s,[{m,e:m.notes[1]}]);const res=A.parse(A.serialize(s),{mono:true,polyStaff:true});return {events:res.measures[0].notes.map(n=>[n.at,n.duration,n.rest]),marks:res.doc.querySelectorAll('tuplet').length,ratios:res.doc.querySelectorAll('time-modification').length,total:res.measures[0].total};}""",tripxml)
 assert r=={'events':[[0,2,False],[2,2,True],[4,2,False]],'marks':2,'ratios':3,'total':24},r
 print('PASS partial tuplet deletion preserves exact timing and marks',r,flush=True)
 # An unmarked shorter opening measure is a pickup, not a corrupt file.
 pickup=linked().replace('<duration>4</duration>','<duration>2</duration>').replace('<type>quarter</type>','<type>eighth</type>')
 r=p.evaluate("""xml=>{const A=PulsoPianoEditor,s=A.parse(xml,{mono:true,polyStaff:true});return {partial:s.measures[0].partial,total:s.measures[0].total,beats:A.makeTimeline(s).total};}""",pickup)
 assert r=={'partial':True,'total':8,'beats':2},r
 print('PASS unmarked pickup',r,flush=True)
 # A grace note remains attached to its original anchor. Indices of ordinary
 # notes still reference the exact timed notes, even following the ornament.
 grace='<note><grace/><pitch><step>D</step><octave>4</octave></pitch><voice>1</voice><type>eighth</type></note>'
 grxml=linked().replace(attrs,attrs+grace).replace('<tie type="start"/>','').replace('<tie type="stop"/>','').replace('<tied type="start"/>','').replace('<tied type="stop"/>','')
 r=p.evaluate("""xml=>{const A=PulsoPianoEditor,s=A.parse(xml,{mono:true,polyStaff:true}),m=s.measures[0];if(!m.notes[0].lock)throw Error('Missing ornament protection');A.deleteNoteBatch(s,[{m,e:m.notes[1]}]);const res=A.parse(A.serialize(s),{mono:true,polyStaff:true});return {grace:res.doc.querySelectorAll('grace').length,notes:res.measures[0].notes.length,onsets:res.measures[0].notes.map(n=>n.at)};}""",grxml)
 assert r=={'grace':1,'notes':3,'onsets':[0,8,12]},r
 print('PASS grace anchor protected, other notes editable',r,flush=True)
 p.close()
 for w,h in [(390,844),(820,1180),(1440,900)]:
  p=b.new_page(viewport={'width':w,'height':h},has_touch=w<1300,is_mobile=w<1300);p.set_default_timeout(120000);errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda a:a.accept());p.set_content(html)
  p.evaluate("(x)=>{window.fixture=x;$('sheetViewer').showModal()}",score());p.locator('#scanEditSaved').click()
  d=p.locator('.pse-piano-dialog[open]');d.wait_for();p.wait_for_function("document.querySelectorAll('.pse-track-pick').length===18")
  d.locator('.pse-roll-advanced summary').first.click();d.get_by_role('button',name='Duplicar pista',exact=True).click()
  p.wait_for_function("document.querySelectorAll('.pse-track-pick').length===19 && document.querySelector('.pse-track-pick[aria-pressed=true]')?.textContent.includes('(copia)')")
  d=p.locator('.pse-piano-dialog[open]');d.get_by_role('button',name='Instrumento 1',exact=True).click()
  p.wait_for_function("document.querySelector('.pse-track-pick[aria-pressed=true]')?.textContent==='Instrumento 1'")
  d=p.locator('.pse-piano-dialog[open]');g=d.locator('.pse-piano-grid')
  # select three different chord/voice notes in the same bar using the real mode.
  d.get_by_role('button',name='Seleccionar varias notas').click()
  for pitch in [60,64,67]:
   bar=g.locator(f'[data-measure="0"][data-pitch="{pitch}"] [data-roll-bar]').first
   bar.scroll_into_view_if_needed();bar.tap() if w<1300 else bar.click()
  count=g.locator('[data-note][aria-pressed=true]').count()
  assert count==3,(w,h,count,d.locator('.pse-message').inner_text())
  d.get_by_role('button',name='Borrar nota seleccionada').click()
  assert g.locator('[data-note][data-measure="0"]').count()==3
  d.get_by_role('button',name='Deshacer',exact=True).click()
  assert g.locator('[data-note][data-measure="0"]').count()==6
  d.get_by_role('button',name='Rehacer',exact=True).click()
  assert g.locator('[data-note][data-measure="0"]').count()==3
  d.locator('.pse-header .pse-primary').click();p.wait_for_function('saved!==null')
  stats=p.evaluate("""()=>{const doc=new DOMParser().parseFromString(saved,'application/xml'),parts=[...doc.querySelectorAll('score-partwise > part')],n=p=>p.querySelectorAll('note > pitch').length;return {p1:n(parts[0]),copy:n(parts.at(-1)),others:parts.slice(1,-1).every(p=>n(p)===1035),partCount:parts.length};}""")
  assert stats=={'p1':1239,'copy':1242,'others':True,'partCount':19},stats
  assert not errors,errors
  print('PASS 18-track 207-measure imported score, duplicate -> original -> multi-delete -> undo/redo -> save',w,h,stats,flush=True)
  p.close()
 b.close()
