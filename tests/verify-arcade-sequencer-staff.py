"""Actual editor entry, note tools, workspace parts, draft save and five viewport sizes."""
import sys,tempfile,threading,http.server,functools,shutil,re
from pathlib import Path
from playwright.sync_api import sync_playwright
s=Path('dist/index.html').read_text();i=s.index('globalThis.PulsoImport=')
parser=s[s.rfind('<script>',0,i)+8:s.index('</script>',i)]
styles=''.join(re.findall(r'<style[^>]*>(.*?)</style>',s,flags=re.S))
files=['arcade-sequencer.css','arcade-sequencer.js','voice-track.js','piano-arcade.js']
engEnd=s.index('window.PulsoEngrave={draftLayout')
eng=s[s.rfind('<script>',0,s.index("const tag='1.2.1'"))+8:s.index('</script>',engEnd)]
base=re.sub(r'<script(?:\s[^>]*?)?>.*?</script>','',s,flags=re.S|re.I)
base=re.sub(r'<link\b[^>]*>','',base,flags=re.I)
base=re.sub(r'</body>.*$','',base,flags=re.S)
html=base+''.join(f'<link rel="stylesheet" href="{f}">' for f in files if f.endswith('.css'))+'<script>document.body.dataset.instrument="piano";</script><script>'+parser+'</script><script src="webmscore.js"></script><script>'+eng+'</script><script>window.saved=null;window.PulsoScanBridge={selectedInstrument:()=>"piano",instruments:()=>[],saveEdited:async(x,t)=>{saved=x},saveImportedDraft:async(x,t)=>{saved=x},openEditable:async f=>({xml:await f.text(),initialTitle:"Prueba"}),tell:t=>{window.msg=t}};</script>'+''.join(f'<script src="{f}"></script>' for f in files if f.endswith('.js'))+'</body></html>'
def note(step,octave,dur=1,staff=1):
 return f'<note><pitch><step>{step}</step><octave>{octave}</octave></pitch><duration>{dur}</duration><voice>{staff}</voice><staff>{staff}</staff><type>{"whole" if dur==4 else "quarter"}</type></note>'
def part(id,pattern,staves=1):
 attrs='<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time>'+('<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>' if staves==2 else '<clef><sign>G</sign><line>2</line></clef>')+'</attributes>'
 return f'<part id="{id}">'+''.join(f'<measure number="{i+1}">'+(attrs if not i else '')+pattern+'</measure>' for i in range(4))+'</part>'
def score(two=False):
 a=part('P1',note('C',4)+note('D',4)+note('E',4)+note('F',4)+'<backup><duration>4</duration></backup>'+note('G',3,4,2),2)
 b=part('P2',note('G',4)+note('A',4)+note('B',4)+note('C',5))
 return '<score-partwise version="4.0"><work><work-title>Test original</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name></score-part>'+('<score-part id="P2"><part-name>Flute</part-name></score-part>' if two else '')+'</part-list>'+a+(b if two else '')+'</score-partwise>'
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 root=Path(tmp);(root/'index.html').write_text(html);(root/'piano.musicxml').write_text(score())
 for f in files:shutil.copyfile(Path('dist')/f,root/f)
 for f in ['webmscore.js','webmscore.lib.data','webmscore.lib.wasm','webmscore.lib.mem.wasm']:shutil.copyfile(Path(sys.argv[2])/f,root/f)
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=tmp));threading.Thread(target=server.serve_forever,daemon=True).start()
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox'])
 for w,h in [(390,844),(1024,768),(1440,900)]:
  pg=b.new_page(viewport={'width':w,'height':h});errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.goto(f'http://127.0.0.1:{server.server_port}/')
  assert pg.evaluate('typeof PulsoEngrave.draftLayout')=='function',errors
  pg.evaluate("""xml=>PracticaVoiceTrack.open({xml,initialTitle:'Prueba de notación Arcade',onSave:async v=>{window.saved=v.xml}})""",score())
  d=pg.locator('.as-dialog[open]');d.wait_for(timeout=5000)
  d.get_by_role('button',name='Partitura',exact=True).click()
  d.locator('.as-score-pane svg').wait_for(timeout=30000)
  d.locator('.as-score-pane svg').evaluate('e=>e.dataset.sameStrip="yes"')
  assert d.locator('.as-score-pane svg path.Note').count()>=16
  first=d.locator('[data-editor-cursor]').get_attribute('x1')
  d.get_by_role('button',name='Compás siguiente').click()
  d.locator('.as-score-pane svg').wait_for(timeout=30000)
  assert d.locator('.as-position').inner_text().startswith('C. 2')
  assert d.locator('.as-score-pane svg').get_attribute('data-same-strip')=='yes'
  assert float(d.locator('[data-editor-cursor]').get_attribute('x1'))>float(first)
  d.get_by_role('button',name='Barras',exact=True).click()
  assert d.locator('.as-roll').is_visible()
  d.get_by_role('button',name='Guardar versión Arcade').click();pg.wait_for_function('saved!==null')
  result=pg.evaluate("""async()=>{const p=await PulsoImport.read(new File([saved],'saved.musicxml'));const c=PracticaVoiceTrack.readMetadata(saved,p);const rows=PracticaVoiceTrack.choices(p);return {parts:new Set(rows.map(r=>r.t.xmlPart)).size,guide:rows.find(r=>r.id===c.trackId).t.notes.length,cutCount:c.cuts.length,sources:rows.filter(r=>r.id!==c.trackId).map(r=>r.t.notes.length)}}""")
  assert result=={'parts':2,'guide':16,'cutCount':16,'sources':[16,4]},result
  print('PASS native staff real MuseScore, solo piano guide and preserved two original staves',w,h,flush=True)
  assert not errors,errors;pg.close()
 b.close();server.shutdown()
