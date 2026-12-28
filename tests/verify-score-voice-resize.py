"""Resizing an individual chord member into a different rhythm creates its own voice."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
base=Path(__file__).resolve().parents[1]/'dist';js=(base/'piano-score-editor.js').read_text();css=(base/'score-editor.css').read_text()+(base/'editor-workspace.css').read_text()
xml='''<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type><staff>1</staff></note><note><chord/><pitch><step>E</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type><staff>1</staff></note><forward><duration>12</duration></forward><backup><duration>16</duration></backup><note><rest measure="yes"/><duration>16</duration><voice>2</voice><type>whole</type><staff>2</staff></note></measure></part></score-partwise>'''
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}'+css+'</style><script>'+js+'\nwindow.saved=null;</script>'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h in [(820,1180),(1180,820),(1440,900)]:
  p=b.new_page(viewport={'width':w,'height':h},has_touch=True,is_mobile=True);errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.set_content(html);p.evaluate('(xml)=>PulsoPianoEditor.open({xml,onSave:async(x)=>{saved=x}})',xml)
  group=p.locator('[data-pitch="64"]');bar=group.locator('[data-roll-bar]');bar.tap();rr=group.locator('[data-resize="right"]').bounding_box();step=float(bar.get_attribute('width'))+1.2;x=rr['x']+rr['width']/2;y=rr['y']+rr['height']/2
  c=p.context.new_cdp_session(p);c.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y,'id':1}]})
  for i in range(1,8):c.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x+step*i/7,'y':y,'id':1}]});p.wait_for_timeout(15)
  c.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});p.wait_for_timeout(80)
  p.locator('.pse-piano-dialog .pse-header .pse-primary').click();p.wait_for_function('saved!==null')
  vals=p.evaluate("""()=>{const m=PulsoPianoEditor.parse(saved.xml).measures[0];return m.notes.filter(n=>!n.rest).map(n=>({pitch:n.midi,beat:n.at/m.div,dur:n.duration/m.div,staff:n.staff,voice:n.voice}))}""")
  d={a['pitch']:a for a in vals};assert d[60]['dur']==1 and d[64]['dur']==2 and d[60]['voice']!=d[64]['voice'] and all(a["staff"]==1 and a["beat"]==0 for a in vals),vals
  assert not errors,errors;print('PASS individual chord resize creates independent voice',w,h,vals,flush=True);p.close()
 b.close()
