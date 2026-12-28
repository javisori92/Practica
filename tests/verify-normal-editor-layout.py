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
 for w,h in [(390,844),(844,390),(820,1180),(1180,820),(1440,900)]:
  p=b.new_page(viewport={'width':w,'height':h},has_touch=w<1300,is_mobile=w<1300);errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.set_content(html)
  p.evaluate('(x)=>PracticaEditorWorkspace.open({xml:x,onSave:async(v)=>{window.saved=v.xml}})',xml)
  d=p.locator('.pse-piano-dialog[open]');d.wait_for();assert p.locator('dialog[open]').count()==1
  g=d.locator('.pse-piano-grid');tracks=d.locator('.pse-track-timeline');nav=d.locator('.pse-quick-nav input');assert d.locator('.pse-track-pick').count()==3
  boxes=[e.bounding_box() for e in [tracks,nav,g]];assert all(box and box['height']>=10 for box in boxes),(w,h,boxes);assert boxes[1]['y']<boxes[0]['y']<boxes[2]['y'],boxes; rect=d.bounding_box();assert rect['width']==w and abs(rect['height']-h)<=1,rect
  assert tracks.locator('.pse-track-measure').count()==48
  nav.evaluate("(e)=>{e.value=39;e.dispatchEvent(new Event('input',{bubbles:true}))}");p.wait_for_timeout(50)
  assert nav.get_attribute('aria-valuetext')=='Compás 40 de 48',(w,h,nav.get_attribute('aria-valuetext'))
  assert abs(g.evaluate('g=>g.scrollLeft')-tracks.evaluate('g=>g.scrollLeft'))<=1
  nav.press('ArrowRight');assert nav.get_attribute('aria-valuetext')=='Compás 41 de 48'
  nav.press('ArrowLeft');assert nav.get_attribute('aria-valuetext')=='Compás 40 de 48'; assert not errors,errors;print('PASS normal',w,h,boxes,flush=True);p.close()
 b.close()
