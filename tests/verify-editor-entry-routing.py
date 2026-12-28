"""Saved-library entry uses the current editor on all screens. Original synthetic MusicXML."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
base=Path(__file__).resolve().parents[1]/'dist'
js='\n'.join((base/f).read_text() for f in ('piano-score-editor.js','voice-track.js','arcade-sequencer.js','editor-workspace.js','score-files.js'))
css='\n'.join((base/f).read_text() for f in ('score-editor.css','editor-workspace.css','arcade-sequencer.css'))
source=(base/'index.html').read_text();i=source.index('globalThis.PulsoImport=')
parser=source[source.rfind('<script>',0,i)+8:source.index('</script>',i)]
scan=(base/'scan-flow.js').read_text()
routing=scan[scan.index(' async function editor('):scan.index(" $('scanScore').onclick=open;")]+scan[scan.index(" $('scanEditSaved').onclick="):scan.index('\n}\n const startWhenReady')]
stub="""const $=id=>document.getElementById(id);let editorReturn=false,dialog=$('scan'),saved=null,errors=[],legacy=0;
const bridge={original:async()=>({xml:window.fixture,initialTitle:'QA original',pieceId:'qa'}),saveEdited:async x=>{saved=x},tell:s=>errors.push(s),reopenSheet:()=>{$('sheetViewer').showModal()}};
const reset=()=>{},exportAs=()=>{};window.PulsoEditor={open:()=>{legacy++;throw Error('Legacy editor called')}};
"""
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}'+css+'</style><dialog id="scan"></dialog><dialog id="sheetViewer"><button id="scanEditSaved">Editar partitura</button></dialog><script>'+js+'\n'+parser+'\n'+stub+routing+'</script>'
def note(n,d=4,voice=1,chord=False,staff=1):
 return '<note>'+('<chord/>' if chord else '')+f'<pitch><step>{n}</step><octave>{4 if staff==1 else 3}</octave></pitch><duration>{d}</duration><voice>{voice}</voice><staff>{staff}</staff></note>'
def part(id,kind):
 attrs='<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time>'+('<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>' if kind=='piano' else '<clef><sign>G</sign><line>2</line></clef>')+'</attributes>'
 m=note('C',16)+note('E',16,chord=True) if kind=='poly' else note('D',16)
 if kind=='poly':m+='<backup><duration>16</duration></backup>'+note('G',8,2)+note('A',8,2)
 if kind=='piano':m+='<backup><duration>16</duration></backup>'+note('C',16,2,staff=2)
 if kind=='protected':m='<note><grace/><pitch><step>C</step><octave>4</octave></pitch><voice>1</voice><type>eighth</type></note>'+m
 return f'<part id="{id}"><measure number="1">{attrs}{m}</measure></part>'
def xml(rows):
 return '<score-partwise version="4.0"><part-list>'+''.join(f'<score-part id="{id}"><part-name>{name}</part-name></score-part>' for id,name,k in rows)+'</part-list>'+''.join(part(id,k) for id,name,k in rows)+'</score-partwise>'
cases=[
 ('piano', [('P1','Piano','piano')],False,1),
 ('mono',[('P1','Flauta','mono')],False,1),
 ('poly',[('P1','Violin','poly')],False,1),
 ('ensemble',[('P1','Oboe','protected'),('P2','Violin','poly'),('PraticaArcadeMelody','Melodía Arcade','mono')],False,2),
 ('protected',[('P1','Flauta','protected')],True,1),
]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h in [(390,844),(844,390),(820,1180),(1180,820),(1440,900)]:
  for name,rows,protected,count in cases:
   p=b.new_page(viewport={'width':w,'height':h},has_touch=w<1300,is_mobile=w<1300);err=[];p.on('pageerror',lambda e:err.append(str(e)));p.set_content(html)
   x=xml(rows);p.evaluate('(x)=>{window.fixture=x;$(\'sheetViewer\').showModal()}',x)
   p.locator('#scanEditSaved').click()
   sel='.as-dialog[data-source-only=true][open]' if protected else '.pse-piano-dialog[open]'
   d=p.locator(sel);d.wait_for(timeout=5000)
   assert p.locator('dialog[open]').count()==1,(name,w,h)
   assert p.evaluate('legacy===0 && errors.length===0'),p.evaluate('errors')
   box=d.bounding_box();assert abs(box['width']-w)<1 and abs(box['height']-h)<=1,(box,w,h)
   if name=='ensemble':
    assert d.locator('.pse-track-pick').count()==count
    assert 'Violin' in d.locator('.pse-track-pick[aria-pressed=true]').text_content()
    assert 'Melodía Arcade' not in d.locator('.pse-track-timeline').text_content()
   if name=='poly':
    assert p.evaluate('(x)=>PulsoPianoEditor.editorMode(x).polyStaff',x)
    assert d.locator('.pse-roll-timeline').count()==1
    d.get_by_role('button',name='Guardar copia').click()
    p.wait_for_function('saved!==null')
    assert p.evaluate("()=>{const doc=new DOMParser().parseFromString(saved,'application/xml');return doc.querySelectorAll('note chord').length===1 && [...doc.querySelectorAll('note voice')].some(n=>n.textContent==='2')}")
   if protected:
    assert not d.get_by_role('button',name='Guardar versión Arcade').is_visible()
    assert d.locator('.as-track-pick').count()==count
    assert p.evaluate('saved===null')
   assert not err,err
   p.close();print('PASS',name,w,h,flush=True)
 b.close()
