"""Atomic grouped resizing/moving for original synthetic notes."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
base=Path(__file__).resolve().parents[1]/'dist'
js=(base/'piano-score-editor.js').read_text();css=(base/'score-editor.css').read_text()+(base/'editor-workspace.css').read_text()
def note(p,o,d,v,s):
 return f'<note><pitch><step>{p}</step><octave>{o}</octave></pitch><duration>{d}</duration><voice>{v}</voice><staff>{s}</staff><type>{"whole" if d==16 else "half" if d==8 else "quarter"}</type></note>'
attrs='<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
body='<measure number="1">'+attrs+note('C',4,4,1,1)+'<backup><duration>4</duration></backup>'+note('G',4,8,2,1)+'<backup><duration>8</duration></backup>'+note('E',4,4,3,2)+'<forward><duration>12</duration></forward></measure>'
xml='<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">'+body+'</part></score-partwise>'
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}'+css+'</style><script>'+js+'\nwindow.saved=null;</script>'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h in [(820,1180),(1180,820),(1440,900)]:
  p=b.new_page(viewport={'width':w,'height':h},has_touch=True,is_mobile=True);errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.set_content(html)
  p.evaluate('(xml)=>PulsoPianoEditor.open({xml,onSave:async(x)=>{saved=x}})',xml);g=p.locator('.pse-piano-grid')
  p.get_by_role('button',name='Seleccionar varias notas').click()
  for pitch in [60,64,67]:
   n=g.locator(f'[data-pitch="{pitch}"]');n.locator('[data-roll-bar]').tap()
  assert g.locator('[data-note][aria-pressed=true]').count()==3
  note=g.locator('[data-pitch="60"]');bar=note.locator('[data-roll-bar]');r=bar.bounding_box();x=r['x']+r['width']/2;y=r['y']+r['height']/2;step=float(bar.get_attribute('width'))+1.2
  # Body moves all three one beat; moving it back preserves their original lengths.
  def touch_drag(x,y,xx,yy):
   c=p.context.new_cdp_session(p);c.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y,'id':1}]})
   for i in range(1,8):c.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x+(xx-x)*i/7,'y':y+(yy-y)*i/7,'id':1}]});p.wait_for_timeout(15)
   c.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});p.wait_for_timeout(80)
  touch_drag(x,y,x+step,y)
  xs=g.locator('[data-note][aria-pressed=true] [data-roll-bar]').evaluate_all('(rs)=>rs.map(r=>+r.getAttribute("x"))')
  assert len(xs)==3 and max(xs)-min(xs)<.1 and min(xs)>step*.99,(w,h,xs,p.locator('.pse-message').inner_text())
  r=bar.bounding_box();x=r['x']+r['width']/2;y=r['y']+r['height']/2;g.evaluate('e=>e.scrollLeft=0');r=bar.bounding_box();x=r['x']+r['width']/2;y=r['y']+r['height']/2;touch_drag(x,y,x-step,y)
  xs=g.locator('[data-note][aria-pressed=true] [data-roll-bar]').evaluate_all('(rs)=>rs.map(r=>+r.getAttribute("x"))');assert len(xs)==3 and max(xs)<.1,xs
  # Resize the shortest to a full measure, aligning all three's ends.
  rr=note.locator('[data-resize="right"]').bounding_box();x=rr['x']+rr['width']/2;y=rr['y']+rr['height']/2
  touch_drag(x,y,x+3*step,y)
  widths=g.locator('[data-note][aria-pressed=true] [data-roll-bar]').evaluate_all('(rs)=>rs.map(r=>+r.getAttribute("width"))');assert len(widths)==3 and all(abs(v-(step*4-1.2))<.2 for v in widths),(w,h,widths,p.locator('.pse-message').inner_text())
  p.locator('.pse-piano-dialog .pse-header .pse-primary').click();p.wait_for_function('saved!==null')
  vals=p.evaluate("""()=>{const m=PulsoPianoEditor.parse(saved.xml).measures[0];return m.notes.filter(n=>!n.rest).map(n=>({pitch:n.midi,beat:n.at/m.div,dur:n.duration/m.div,staff:n.staff,voice:n.voice}))}""")
  assert len(vals)==3 and all(a['beat']==0 and a['dur']==4 for a in vals),vals
  assert [a['pitch'] for a in sorted(vals,key=lambda a:a['pitch'])]==[60,64,67] and sorted(a['staff'] for a in vals)==[1,1,2],vals
  assert not errors,errors;print('PASS grouped move, align durations, save',w,h,vals,flush=True);p.close()
 b.close()
