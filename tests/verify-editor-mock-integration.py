"""Visual smoke test with real app stylesheet order, real editor entry points,
and a synthetic authored 8-bar MusicXML fixture. Optional reference prototype
for geometry comparison; no audio played. Pass Chromium executable,
optionally reference dist and screenshot directory."""
from pathlib import Path
from html.parser import HTMLParser
from playwright.sync_api import sync_playwright
import re,sys,json
base=Path(__file__).resolve().parents[1]/'dist'
reference=Path(sys.argv[2]) if len(sys.argv)>2 else None
screens=Path(sys.argv[3]) if len(sys.argv)>3 else None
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
def bounds(d,selectors):
 return {name:d.locator(selector).first.bounding_box() for name,selector in selectors.items() if d.locator(selector).first.is_visible()}
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h in [(390,844),(844,390),(414,896),(896,414),(820,1180),(1180,820),(1440,900)]:
  if reference:
   mock=b.new_page(viewport={'width':w,'height':h},has_touch=w<1300,is_mobile=w<1300,device_scale_factor=2 if w<1300 else 1)
   mock.set_content((reference/'index.html').read_text().replace('<script src="app.js"></script>','<script>'+(reference/'app.js').read_text()+'</script>'))
   mock.locator('#full').click();mock.wait_for_timeout(80)
   ref=bounds(mock,dict(header='#app header',transport='#app section',tracks='#tracks',tools='#bar',roll='#roll',footer='#app footer'))
   print('REFERENCE',w,h,json.dumps(ref),flush=True)
   if screens:mock.screenshot(path=str(screens/f'mock-{w}x{h}.png'))
   mock.close()
  for dark in (False,True):
   for kind in ('normal','arcade'):
    p=b.new_page(viewport={'width':w,'height':h},has_touch=w<1300,is_mobile=w<1300,device_scale_factor=2 if w<1300 else 1)
    errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_content(html)
    if dark:p.emulate_media(color_scheme='dark');p.evaluate("document.documentElement.dataset.appearance='dark';document.body.classList.add('dark-mode')")
    if kind=='normal':
     p.evaluate("(x)=>{window.fixture=x;$('sheetViewer').showModal()}",score);p.locator('#scanEditSaved').click()
     d=p.locator('.pse-piano-dialog[open]');selectors=dict(header='.pse-header',transport='.pse-workspace-top',tracks='.pse-track-timeline',tools='.pse-lower-head',roll='.pse-piano-grid')
    else:
     p.evaluate("(x)=>PracticaVoiceTrack.open({xml:x,initialTitle:'Prueba de interfaz',onSave:async v=>{saved=v.xml}})",score)
     d=p.locator('.as-dialog[open]');selectors=dict(header='.as-header',transport='.as-top-controls',tracks='.as-timeline',tools='.as-roll-controls',roll='.as-roll',footer='.as-footer')
    d.wait_for(timeout=7000);p.wait_for_timeout(140)
    dom=d.bounding_box();assert abs(dom['width']-w)<2 and abs(dom['height']-h)<=2,(kind,w,h,dom)
    assert p.locator('dialog[open]').count()==1
    assert not errors,errors
    result=bounds(d,selectors)
    print('ACTUAL',kind,'dark' if dark else 'light',w,h,json.dumps(result),flush=True)
    for k in ('header','tracks','roll'):
     assert result[k]['height']>=10,(kind,w,h,result)
     assert result[k]['x']>=-2 and result[k]['x']+result[k]['width']<=w+2,(kind,k,w,h,result)
    assert result['roll']['height']>=50,(kind,w,h,result)
    # The approved mock has identical primary geometry at each breakpoint.
    # A thin music-aware ruler inside the actual roll consumes up to 22px;
    # dynamic safe-area padding/footers remain allowed.
    if reference:
     for k in ('header','transport','tracks','tools'):
      assert abs(result[k]['y']-ref[k]['y'])<=3 and abs(result[k]['height']-ref[k]['height'])<=3,(kind,k,w,h,result[k],ref[k])
     assert abs(result['roll']['y']-ref['roll']['y'])<=3,(kind,w,h,result['roll'],ref['roll'])
    if screens:p.screenshot(path=str(screens/f'{kind}-{"dark" if dark else "light"}-{w}x{h}.png'))
    p.close()
 b.close()
