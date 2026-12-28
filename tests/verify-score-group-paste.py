"""Copy a hand's chord, paste next measure and shift the whole group four semitones."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
base=Path(__file__).resolve().parents[1]/'dist'
js=(base/'piano-score-editor.js').read_text();css=(base/'score-editor.css').read_text()+(base/'editor-workspace.css').read_text()
def note(p,o,d,v,s,ch=False):
 return f'<note>{"<chord/>" if ch else ""}<pitch><step>{p}</step><octave>{o}</octave></pitch><duration>{d}</duration><voice>{v}</voice><staff>{s}</staff><type>{"whole" if d==16 else "half" if d==8 else "quarter"}</type></note>'
attrs='<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
body='<measure number="1">'+attrs+note('C',4,16,1,1)+'<backup><duration>16</duration></backup>'+note('C',3,8,2,2)+note('E',3,8,2,2,True)+note('G',3,8,2,2,True)+'<forward><duration>8</duration></forward></measure><measure number="2"><note><rest measure="yes"/><duration>16</duration><voice>1</voice><staff>1</staff><type>whole</type></note><backup><duration>16</duration></backup><note><rest measure="yes"/><duration>16</duration><voice>2</voice><staff>2</staff><type>whole</type></note></measure>'
xml='<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">'+body+'</part></score-partwise>'
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}'+css+'</style><script>'+js+'\nwindow.saved=null;</script>'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h in [(820,1180),(1180,820),(1440,900)]:
  p=b.new_page(viewport={'width':w,'height':h},has_touch=True,is_mobile=True);errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.set_content(html)
  p.evaluate('(xml)=>PulsoPianoEditor.open({xml,onSave:async(x)=>{saved=x}})',xml);g=p.locator('.pse-piano-grid')
  p.get_by_role('button',name='Seleccionar varias notas').click()
  for pitch in [48,52,55]:g.locator(f'[data-measure="0"][data-pitch="{pitch}"] [data-roll-bar]').tap()
  p.get_by_role('button',name='Copiar',exact=True).click()
  p.locator('.pse-navigation select').select_option('1');p.get_by_role('button',name='Pegar',exact=True).click()
  assert g.locator('[data-measure="1"][data-note][aria-pressed=true]').count()==3
  note=g.locator('[data-measure="1"][data-pitch="52"] [data-roll-bar]');note.scroll_into_view_if_needed();rect=note.bounding_box();x=rect['x']+rect['width']/2;y=rect['y']+rect['height']/2
  row=g.locator('.pse-roll-timeline').evaluate("e=>+e.getAttribute('height')/89")
  # Ensure room below; vertical scrolling does not affect the note's original position.
  g.evaluate('(e,d)=>e.scrollTop+=d',max(0,4*row+15-(g.bounding_box()['y']+g.bounding_box()['height']-y)));p.wait_for_timeout(40);rect=note.bounding_box();x=rect['x']+rect['width']/2;y=rect['y']+rect['height']/2
  c=p.context.new_cdp_session(p);c.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y,'id':1}]})
  for i in range(1,8):c.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x,'y':y+4*row*i/7,'id':1}]});p.wait_for_timeout(15)
  c.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});p.wait_for_timeout(80)
  p.locator('.pse-piano-dialog .pse-header .pse-primary').click();p.wait_for_function('saved!==null')
  vals=p.evaluate("""()=>PulsoPianoEditor.parse(saved.xml).measures.map(m=>m.notes.filter(n=>!n.rest).map(n=>({pitch:n.midi,beat:n.at/m.div,dur:n.duration/m.div,staff:n.staff})))""")
  assert sorted(a['pitch'] for a in vals[0])==[48,52,55,60],vals
  assert sorted(a['pitch'] for a in vals[1])==[44,48,51] and all(a['beat']==0 and a['dur']==2 and a['staff']==2 for a in vals[1]),vals
  assert not errors,errors;print('PASS copied chord remains selected and transposes together',w,h,vals,flush=True);p.close()
 b.close()
