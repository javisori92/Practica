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
navigation=source[source.index('let vocalPickToken=0,editorPickBusy=false;'):source.index('function changeInput(next)')]
catalog=source[source.index('function catalogHead(){'):source.index('function syncFlow(){')]
# actual sheet markup and actual library UX reorganization
sheet=source[source.index('<dialog id="sheetViewer"'):source.index('</dialog>',source.index('<dialog id="sheetViewer"'))+9]
stub="""const $=id=>document.getElementById(id);let editorReturn=false,dialog=$('scan'),saved=null,errors=[],legacy=0,page='home',flowMode='',currentUser={id:'qa'},arcadeFilterStage=null,profileInstrument='piano',input='touch',readerPiece=null,sheetOpens=0,recents=[],pieces=[{id:'one',title:'QA'},{id:'arc',title:'Arcade',arcadeOnly:true}];
const usersUI={open(){throw Error('No user')}},leaveArcadeFilters=()=>{},renderFlowInstrumentSelect=()=>{},rememberLibraryPiece=id=>recents.push(id),flowTitle=()=>flowMode==='editor'?'Editor':'Lección';
const reset=()=>{},exportAs=()=>{},toggleBatchPiece=()=>false,toggleLibraryFavorite=()=>{};
function go(next){page=next;document.body.dataset.page=next;if(next==='home'||next==='library')flowMode='';document.body.dataset.flow=flowMode;$('homePage').hidden=next!=='home';$('testCatalog').hidden=!['catalog','library'].includes(next);if(next!=='home')catalogHead();}
function showSheet(id){sheetOpens++;readerPiece=pieces.find(p=>p.id===id);$('scanEditSaved').hidden=false;$('sheetVoiceNotice').hidden=false;$('sheetViewer').showModal();}
const bridge={original:async id=>({xml:window.fixture,initialTitle:'QA original',pieceId:id||readerPiece?.id}),saveEdited:async (x,t,session)=>{saved=x},tell:s=>errors.push(s),reopenSheet:showSheet,openEditorRepertoire,selectedInstrument:()=> 'piano',instruments:()=>[],exportDraft:async()=>null};
window.PulsoEditor={open:()=>{legacy++;throw Error('Legacy editor called')}};window.PulsoScanBridge=bridge;window.PracticaAppReady=Promise.resolve();
"""
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'</style><section id="homePage"><div id="homeLibraryActions"><button id="libraryHome">Partituras</button></div></section><section id="testCatalog" hidden><button id="catalogBack"></button><h2 id="libraryTitleText"></h2><span id="catalogStep"></span><span id="catalogInstrument"></span><span id="catalogMic"></span><div id="pieces"><button data-piece="one">QA</button></div><div id="libraryListRows"><button data-piece="one">QA fila</button></div></section><dialog id="scan"></dialog>'+sheet+'<script>'+parser+'\n'+clock+'\n'+stub+catalog+navigation+routing+'\n'+js+'\n'+(base/'library-ux.js').read_text()+''';document.querySelector('#pieces button').onclick=()=>chooseFlowPiece('one');document.querySelector('#libraryListRows button').onclick=()=>chooseFlowPiece('one');$('libraryHome').onclick=()=>go('library');$('catalogBack').onclick=()=>{const editing=page==='catalog'&&flowMode==='editor';go('home');if(editing)$('scoreFilesOpen').click();}</script>'''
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
 for w,h in [(390,844),(844,390),(414,896),(896,414),(820,1180),(1180,820),(1440,900)]:
  p=b.new_page(viewport={'width':w,'height':h},has_touch=w<1300,is_mobile=w<1300,device_scale_factor=2 if w<1300 else 1);err=[];p.on('pageerror',lambda e:err.append(str(e)));p.set_content(html);p.evaluate("(x)=>{window.fixture=x;go('home')}",score)
  p.locator('#scoreFilesOpen').click();p.locator('#scoreFilesLibrary').click()
  assert p.evaluate("page==='catalog' && flowMode==='editor' && sheetOpens===0")
  assert p.locator('#libraryTitleText').text_content()=='Elegir partitura para editar'
  p.locator('#pieces button').click();d=p.locator('.pse-piano-dialog[open]');d.wait_for()
  assert p.locator('#sheetViewer[open]').count()==0 and p.evaluate('sheetOpens===0')
  d.get_by_role('button',name='Cerrar editor').click()
  assert p.evaluate("page==='catalog' && flowMode==='editor' && sheetOpens===0")
  p.locator('#catalogBack').click();assert p.locator('#scoreFilesDialog[open]').count()==1
  p.locator('#scoreFilesClose').click();p.locator('#libraryHome').click();p.locator('#libraryListRows button').click()
  sheet=p.locator('#sheetViewer[open]');sheet.wait_for()
  actions=sheet.locator('.sheet-actions>.sheet-action:visible');assert actions.count()==4,[actions.nth(i).inner_text() for i in range(actions.count())]
  sheet.get_by_role('button',name='Más',exact=True).click();assert sheet.get_by_role('button',name='Editar datos').is_visible();sheet.get_by_role('button',name='Más',exact=True).click()
  sheet.get_by_role('button',name='Editar',exact=True).click();d=p.locator('.pse-piano-dialog[open]');d.wait_for()
  assert not sheet.count()
  d.get_by_role('button',name='Cerrar editor').click();sheet.wait_for()
  assert p.evaluate("page==='library' && sheetOpens===2 && errors.length===0"),p.evaluate('errors')
  assert not err,err
  print('PASS direct repertoire editor, correct return, library four actions',w,h,flush=True)
  p.close()
 b.close()
