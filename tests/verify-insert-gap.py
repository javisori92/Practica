"""Reproduce the invisible MusicXML rests bug through the actual editor."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
base=Path(__file__).resolve().parents[1]/'dist'
js='\n'.join((base/f).read_text() for f in ('piano-score-editor.js','voice-track.js','editor-workspace.js','score-files.js'))
css='\n'.join((base/f).read_text() for f in ('score-editor.css','editor-workspace.css'))
source=(base/'index.html').read_text();i=source.index('globalThis.PulsoImport=')
parser=source[source.rfind('<script>',0,i)+8:source.index('</script>',i)]
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}'+css+'</style><script>'+js+'\n'+parser+';window.saves=[];</script>'
def note(step,d,staff=1,voice=1):
 return f'<note><pitch><step>{step}</step><octave>4</octave></pitch><duration>{d}</duration><voice>{voice}</voice><staff>{staff}</staff></note>'
def rest(d,staff=1,voice=1,tag='<rest/>',extra=''):
 return f'<note>{tag}<duration>{d}</duration><voice>{voice}</voice><staff>{staff}</staff>{extra}</note>'
def xml(body,piano=False):
 return '<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>'+('Piano' if piano else 'Flauta')+'</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>16</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time>'+('<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>' if piano else '<clef><sign>G</sign><line>2</line></clef>')+'</attributes>'+body+'</measure></part></score-partwise>'
mono=xml(note('C',16)+rest(24)+note('E',24))
piano=xml(note('C',16)+rest(24)+note('E',24)+'<backup><duration>64</duration></backup>'+note('G',64,2,2),True)
cases=[
 ('exact rest',xml(note('C',16)+rest(16)+note('E',32)),16,16,[[60,0,16],[62,16,16],[64,32,32]],[]),
 ('split rest',mono,24,8,[[60,0,16],[62,24,8],[64,40,24]],[[16,8],[32,8]]),
 ('two rests',xml(note('C',16)+rest(8)+rest(16)+note('E',24)),20,16,[[60,0,16],[62,20,16],[64,40,24]],[[16,4],[36,4]]),
 ('whole rest',xml(rest(64,tag='<rest measure="yes"/>')),16,16,[[62,16,16]],[[0,16],[32,32]]),
 ('forward',xml(note('C',16)+'<forward><duration>24</duration></forward>'+note('E',24)),24,8,[[60,0,16],[62,24,8],[64,40,24]],[]),
]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 p=b.new_page();p.set_content(html)
 for desc,x,onset,dur,expected,rests in cases:
  result=p.evaluate('''([x,onset,duration])=>{let E=PulsoPianoEditor,s=E.parse(x,{mono:true}),m=s.measures[0];if(!E.voiceCanAdd(m,1,'1',onset,duration,62))throw Error('voice rejected');E.addNote(m,{midi:62,staff:1,voice:'1',onset,duration});s=E.parse(E.serialize(s),{mono:true});m=s.measures[0];return {notes:m.notes.filter(n=>!n.rest).map(n=>[n.midi,n.at,n.duration]).sort((a,b)=>a[1]-b[1]),rests:m.notes.filter(n=>n.rest).map(n=>[n.at,n.duration]).sort((a,b)=>a[0]-b[0]),total:m.total}}''',[x,onset,dur])
  assert result=={'notes':expected,'rests':rests,'total':64},(desc,result)
  print('PASS',desc,result,flush=True)
 for bad,o,d in [(mono,32,16),(xml(note('C',16)+rest(16,extra='<notations><fermata/></notations>')+note('E',32)),16,16)]:
  assert p.evaluate('''([x,onset,duration])=>{const E=PulsoPianoEditor,s=E.parse(x,{mono:true}),m=s.measures[0],before=E.serialize(s);try{E.addNote(m,{midi:62,staff:1,voice:'1',onset,duration});return false}catch{return before===E.serialize(s)&&!E.voiceCanAdd(m,1,'1',onset,duration,62)}}''',[bad,o,d])
 print('PASS collision and protected rest retained',flush=True)
 p.close()
 for w,h in [(390,844),(844,390),(820,1180),(1180,820),(1440,900)]:
  for source in [mono,piano]:
   p=b.new_page(viewport={'width':w,'height':h},has_touch=True,is_mobile=True);errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.set_content(html);p.evaluate('(x)=>PracticaEditorWorkspace.open({xml:x,onSave:async(v)=>{saves.push(v)}})',source)
   d=p.locator('.pse-piano-dialog[open]');d.wait_for();g=d.locator('.pse-piano-grid')
   # First set a preferred whole-note figure, then touch the gap at beat 2.
   d.locator('.pse-roll-add-toggle').tap()
   # The duration selector may be tucked away inside the inspector; setting via its actual change handler is equivalent to selection.
   figures=d.locator('.pse-roll-add-tools select').first
   figures.select_option('4',force=True) if figures.is_visible() else figures.evaluate("(s)=>{s.value='4';s.dispatchEvent(new Event('change',{bubbles:true}))}")
   bar=g.locator('[data-pitch="60"] [data-roll-bar]').first
   # Target one full beat after first attack; keep tap safely inside snapped cell.
   v=bar.evaluate('''r=>{const s=r.ownerSVGElement,box=s.getBoundingClientRect(),x=+r.getAttribute('x'),step=+r.getAttribute('width')+1.2,y=+r.getAttribute('y'),h=+r.getAttribute('height'),row=+s.getAttribute('height')/89;return {x:box.left+x+step*1.12,y:box.top+y-2*row+h/2}}''')
   p.touchscreen.tap(v['x'],v['y']);p.wait_for_timeout(120)
   assert g.locator('[data-pitch="62"]').count()==1,(w,h,source==piano,p.locator('.pse-message').inner_text(),v)
   # Undo and redo, then save actual editor XML.
   d.locator('.pse-edit-undo').tap();assert g.locator('[data-pitch="62"]').count()==0
   d.locator('.pse-edit-redo').tap();assert g.locator('[data-pitch="62"]').count()==1
   d.locator('.pse-header .pse-primary').tap();p.wait_for_function('saves.length===1')
   result=p.evaluate('''piano=>{const E=PulsoPianoEditor,m=E.parse(saves[0].xml,{mono:!piano}).measures[0];return m.notes.filter(n=>!n.rest).map(n=>[n.midi,n.at/m.div,n.duration/m.div,n.staff,n.voice]).sort((a,b)=>a[0]-b[0])}''',source==piano)
   assert result[:3]==[[60,0,1,1,'1'],[62,1,1.5,1,'1'],[64,2.5,1.5,1,'1']],(w,h,result)
   if source==piano:assert result[3]==[67,0,4,2,'2'],result
   assert not errors,errors;print('PASS touch gap, fit, undo, redo & save',w,h,'piano' if source==piano else 'mono',result,flush=True);p.close()
 b.close()
