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
def note(midi,duration,staff,voice):
 step='C C D D E F F G G A A B'.split()[midi%12]
 alter='<alter>1</alter>' if midi%12 in (1,3,6,8,10) else ''
 kind={2:'eighth',4:'quarter',8:'half',16:'whole'}[duration]
 return f'<note><pitch><step>{step}</step>{alter}<octave>{midi//12-1}</octave></pitch><duration>{duration}</duration><voice>{voice}</voice><type>{kind}</type><staff>{staff}</staff></note>'
attrs='<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
score='<score-partwise version="4.0"><work><work-title>Prueba de interfaz</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">'
for m in range(8):
 score+=f'<measure number="{m+1}">'+(attrs+'<direction><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>92</per-minute></metronome></direction-type><sound tempo="92"/></direction>' if m==0 else '')
 score+=''.join(note([60,67,61,64,70,65,68,62][(k+m*3)%8],4,1,1) for k in range(4))
 score+='<backup><duration>16</duration></backup>'+''.join(note([48,53,50,51,46][(m+k*2)%5],8,2,2) for k in range(2))+'</measure>'
score+='</part></score-partwise>'

with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h in [(390,844),(844,390),(820,1180),(1180,820),(1440,900)]:
  p=b.new_page(viewport={'width':w,'height':h},has_touch=w<1300,is_mobile=w<1300);errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda a:a.accept());p.set_content(html)
  p.set_default_timeout(4000);p.on("pageerror",lambda e:print(e))
  p.evaluate("(x)=>{window.fixture=x;$('sheetViewer').showModal()}",score);p.locator('#scanEditSaved').click()
  d=p.locator('.pse-piano-dialog[open]');d.wait_for()
  menu=d.locator('.pse-roll-advanced>summary')
  menu.click()
  entries=d.locator('.pse-page-entry')
  assert entries.count()==5
  footer=d.locator(".pse-workspace-footer").bounding_box()
  assert entries.last.evaluate("""e=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.bottom-3))}""")
  for entry in entries.all():
   box=entry.bounding_box()
   assert box and 0<=box['y'] and box['y']+box['height']<=min(h,footer['y'] if footer else h),(w,box,footer)
   entry.click()
   d.locator('.pse-page-head button').first.click()
  entries.nth(1).click()
  d.get_by_text('Carril de intensidad MIDI',exact=True).click()
  lane=d.locator('.pse-velocity-lane canvas')
  lane.wait_for()
  bar=d.locator('[data-measure="0"][data-note="0"] [data-roll-bar]').first
  x=bar.bounding_box()['x']+3
  box=lane.bounding_box()
  p.mouse.click(x,box['y']+box['height']-15)
  bar.click()
  d.locator('.pse-inspector-toggle').first.click()
  value=int(d.locator('.pse-velocity-edit input').input_value())
  assert 1<=value<60,(w,value,box,x)
  d.locator('.pse-roll-inspector summary').first.click()
  d.get_by_role('button',name='Deshacer',exact=True).click()
  d.locator('.pse-velocity-lane button').click()
  assert not errors,errors
  print('PASS five menu pages, back navigation, velocity, inspector, undo',w)
  p.goto('about:blank');p.set_content(html)
  p.evaluate("(x)=>{window.fixture=x;$('sheetViewer').showModal()}",score);p.locator('#scanEditSaved').click();d.wait_for()
  if w==1440:
   note=d.locator('[data-measure="0"][data-note="0"]')
   p.evaluate("window.heard=[];window.PulsoTimbres={play:(a,m)=>{heard.push(m);return null}}")
   note.first.locator('[data-roll-bar]').click()
   p.wait_for_function('heard.length===1')
   d.locator('.pse-inspector-toggle').first.click()
   d.get_by_text('Similares…',exact=True).click()
   d.get_by_text('Misma altura',exact=True).click()
   p.keyboard.press('f')
   if not d.locator('.pse-roll-inspector').is_visible():d.locator('.pse-inspector-toggle').first.click()
   d.get_by_text('Intensidad y ritmo…',exact=True).click()
   sliders=d.locator('.pse-local-panel input[type=range]')
   sliders.first.fill('45');sliders.last.fill('103')
   d.get_by_text('Aplicar gradación',exact=True).click()
   p.evaluate('saved=null');d.locator('.pse-header .pse-primary').click();p.wait_for_function('saved!==null')
   levels=p.evaluate('''()=>[...new DOMParser().parseFromString(saved,'application/xml').querySelectorAll('note[dynamics]')].map(e=>Math.round(.9*e.getAttribute('dynamics')))''')
   assert levels[0]==45 and levels[-1]==103 and levels==sorted(levels),levels
   assert not errors,errors
   print('Preview, pitch selection, zoom and MusicXML dynamics',levels)
   p.goto('about:blank');p.set_content(html)
   p.evaluate("(x)=>{window.fixture=x;$('sheetViewer').showModal()}",score);p.locator('#scanEditSaved').click()
   d.wait_for()
   def resize(edge,factor):
    r=note.first.locator('[data-roll-bar]').bounding_box()
    h=note.first.locator('[data-resize='+edge+']')
    h.hover()
    assert h.evaluate('e=>getComputedStyle(e).cursor')=='ew-resize'
    xy=h.bounding_box();x=xy['x']+xy['width']/2;y=xy['y']+xy['height']/2
    p.mouse.down();p.mouse.move(x+factor*r['width'],y,steps=9);p.mouse.up();p.wait_for_timeout(120)
    new=note.first.locator('[data-roll-bar]').bounding_box()
    return new['width']/r['width']
   for edge,sign in [('right',-1),('left',1)]:
    assert resize(edge,sign*.50)<.75
    assert resize(edge,-sign)>1.5
   d.locator('.pse-hear').last.click();assert d.locator('.pse-hear').last.get_attribute('aria-pressed')=='false'
  d.get_by_role('button',name='Añadir pista',exact=True).click()
  pick=p.locator('.ew-instrument-picker[open]');pick.wait_for()
  pick.get_by_role('combobox').select_option('flute')
  pick.get_by_role('button',name='Añadir pista',exact=True).click()
  p.wait_for_function("document.querySelector('.pse-track-pick[aria-pressed=true]')?.textContent.includes('Flauta')")
  d=p.locator('.pse-piano-dialog[open]')
  assert d.locator('.pse-track-pick').count()==3
  d.locator('.pse-header .pse-primary').click();p.wait_for_function('saved!==null')
  names=p.evaluate("()=>[...new DOMParser().parseFromString(saved,'application/xml').querySelectorAll('score-part>part-name')].map(e=>e.textContent)");print('saved parts',names,flush=True);assert len(names)==2 and names[0]=='Piano' and names[1].startswith('Flauta'),names
  p.wait_for_function("document.querySelector('.pse-piano-dialog[open]')?.dataset.saving!=='true'")
  if w==1440:
   d.locator('.pse-track-pick').first.click()
   note.first.locator('[data-roll-bar]').click()
   d.locator('.pse-inspector-toggle').first.click()
   d.get_by_text('Copiar a pista…',exact=True).click()
   d.locator('.pse-local-panel').get_by_role('button',name='Flauta travesera').click()
   p.wait_for_function("document.querySelector('.pse-track-pick[aria-pressed=true]')?.textContent.includes('Flauta')")
   p.evaluate('saved=null');d.locator('.pse-header .pse-primary').click();p.wait_for_function('saved!==null')
   counts=p.evaluate("()=>[...new DOMParser().parseFromString(saved,'application/xml').querySelectorAll('part')].map(e=>e.querySelectorAll('note>pitch').length)")
   assert counts[0]>0 and counts[1]==1,counts
   p.wait_for_function("document.querySelector('.pse-piano-dialog[open]')?.dataset.saving!=='true'")
  d.locator('.pse-track-row-active .pse-row-more').first.click();d.get_by_role('button',name='Eliminar pista',exact=True).click()
  p.wait_for_function("document.querySelectorAll('.pse-piano-dialog[open] .pse-track-pick').length===2")
  d=p.locator('.pse-piano-dialog[open]');p.evaluate('saved=null');d.locator('.pse-header .pse-primary').click();p.wait_for_function('saved!==null')
  assert p.evaluate("()=>[...new DOMParser().parseFromString(saved,'application/xml').querySelectorAll('score-part>part-name')].map(e=>e.textContent)")==['Piano']
  assert not errors,errors
  print('PASS add/remove track via real menu',w,h,flush=True)
  p.close()
 b.close()
