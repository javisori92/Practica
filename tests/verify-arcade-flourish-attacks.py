"""Actual editor, parser, compact engine, linked import and portable export using an original synthetic score."""
import sys,tempfile,threading,http.server,functools,shutil
from pathlib import Path
from playwright.sync_api import sync_playwright
base=Path(sys.argv[1]);exe=sys.argv[2];s=(base/'index.html').read_text()
def extract(start,end):
 i=s.index(start);return s[i:s.index(end,i)]
i=s.index('globalThis.PulsoImport=');parser=s[s.rfind('<script>',0,i)+8:s.index('</script>',i)]
i=s.index('function validMeter(v)');clock=s[s.rfind('(function(root)',0,i):s.index('</script>',s.index('root.PulsoTimeline=',i))]
selection=extract('async function principalImportDecision(p)','async function openEditableFile')
back=extract('function baseAccompanimentTracks(','// Temporary role is tied')
chart=extract('function arcadeSources(p)','// The catalogue shows only marks')
nav=extract('const navigationVariants=new WeakMap();','const writtenKeyLoads=')
helper=extract('const linkedArcadeSources=new WeakMap();','async function commitArcadeLink(')
files=['piano-arcade.js','ensemble-mix.js','arcade-sequencer.js','voice-track.js','arcade-link.js','arcade-parc.js','portable-books.js','score-difficulty.js','score-metadata.js','import-revisions.js','score-nav.js']
stub='''const item=(tag,text,cls)=>{let e=document.createElement(tag);e.textContent=text||"";e.className=cls||"";return e},btn=(text,fn,cls)=>{let b=item("button",text,cls);b.onclick=fn;return b};const sourcePitchTranspose=(p,t)=>t.transpose||0,adaptedKey=k=>k,scoreMetadata=PracticaScoreMetadata;const PulsoEngrave={original:async()=>null,navigationVisits:async()=>{throw Error('Fixture should not require repeat expansion')}};'''
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="arcade-sequencer.css"><script>'+parser+'</script><script>'+clock+'</script>'+''.join(f'<script src="{f}"></script>' for f in files)+'<script>'+stub+selection+back+chart+nav+helper+'</script>'
def n(pitch,duration):
 return f'<note><pitch><step>{pitch}</step><octave>4</octave></pitch><duration>{duration}</duration><type>16th</type></note>'
def part(id,pattern):
 return f'<part id="{id}"><measure number="1"><attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>'+pattern+'<note><rest/><duration>8</duration><type>half</type></note></measure></part>'
intro='<score-partwise version="4.0"><work><work-title>Test original</work-title></work><part-list><score-part id="P1"><part-name>Flute</part-name></score-part><score-part id="P2"><part-name>Piano</part-name></score-part>'
pattern=n('E',1)+n('F',1)+n('E',6)
score=intro+'</part-list>'+part('P1',pattern)+part('P2',pattern)+'</score-partwise>'
guide=intro+'<score-part id="A"><part-name>Arcade</part-name></score-part></part-list>'+part('P1',pattern)+part('P2',pattern)+part('A',n('E',8))+'</score-partwise>'
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 root=Path(tmp);(root/'index.html').write_text(html)
 for f in [*files,'arcade-sequencer.css']:shutil.copyfile(base/f,root/f)
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=tmp));threading.Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/'
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox','--mute-audio'])
 pg=b.new_page(viewport={'width':390,'height':844});errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.goto(url)
 expected=[[64,.5],[64,.5],[65,.25],[65,.25]]
 imported=pg.evaluate('''async xml=>{const p=await PulsoImport.read(new File([xml],'guide.musicxml'));p.arcadePrincipal=PracticaVoiceTrack.guideConfig(p);const c=arcadeChart(p);return {guide:c.notes.length,cuts:p.arcadePrincipal.cuts.length,back:c.backing.map(n=>[n.midi,n.beat]).sort((a,b)=>a[0]-b[0]||a[1]-b[1])}}''',guide)
 assert imported=={'guide':1,'cuts':2,'back':expected},imported
 pg.evaluate('''async xml=>{window.saved=null;const p=await PulsoImport.read(new File([xml],'original.musicxml'));await openVoiceEditor(xml,{initialTitle:p.title,startCustom:true,initialTrackId:PracticaVoiceTrack.choices(p)[0].id,onSave:v=>window.saved=v});}''',score)
 dlg=pg.locator('.as-dialog');dlg.wait_for();dlg.locator('.as-more summary').click();dlg.get_by_role('button',name='Vaciar melodía Arcade').click()
 dlg.get_by_role('button',name='Añadir nota').click()
 roll=dlg.locator('.as-roll');roll.evaluate('e=>{const k=[...e.querySelectorAll(".as-key")].find(x=>x.textContent==="Mi4");e.scrollTop=k.offsetTop-e.clientHeight/2;e.scrollLeft=0}');pg.wait_for_timeout(120)
 key=dlg.locator('.as-key').filter(has_text='Mi4').first.bounding_box();grid=dlg.locator('.as-grid-canvas').bounding_box();pg.mouse.click(grid['x']+3,key['y']+key['height']/2)
 note=dlg.locator('.as-note.as-arc[aria-label^="Mi4 · Arcade · pulso 0"]');note.wait_for();pg.wait_for_timeout(100)
 # Lengthen the single attack to cover both later flourish notes.
 h=note.locator('.as-resize').bounding_box();x=h['x']+h['width']/2;y=h['y']+h['height']/2
 pg.mouse.move(x,y);pg.mouse.down();pg.mouse.move(x+1.75*48,y,steps=4);pg.mouse.up();pg.wait_for_timeout(150)
 assert note.bounding_box()['width']>90
 dlg.get_by_role('button',name='Guardar versión Arcade').click();pg.wait_for_timeout(300);assert pg.evaluate('saved!==null'),dlg.locator('.as-status').inner_text()
 result=pg.evaluate('''async()=>{const p=await PulsoImport.read(new File([saved.xml],'final.musicxml'));p.arcadePrincipal=PracticaVoiceTrack.readMetadata(saved.xml,p);const c=arcadeChart(p);return {guide:c.notes.length,cuts:p.arcadePrincipal.cuts.length,back:c.backing.map(n=>[n.midi,n.beat]).sort((a,b)=>a[0]-b[0]||a[1]-b[1])}}''')
 assert result==imported,result
 # Reopen saved guide and check the short first-attack assignments are attached, not independent.
 pg.evaluate('''()=>openVoiceEditor(saved.xml,{initialTitle:'Test original',onSave:v=>window.saved=v})''')
 dlg=pg.locator('.as-dialog');dlg.wait_for();dlg.locator('.as-note.as-arc').first.click();dlg.get_by_role('button',name='Borrar').click()
 assert dlg.locator('.as-note.as-arc').count()==0
 assert not errors,errors;print('PASS imported and manually drawn long E reserve only first attack, later F/E sound in both backing parts')
 b.close();server.shutdown()
