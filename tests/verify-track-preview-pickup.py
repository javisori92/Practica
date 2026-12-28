"""Real MuseScore preview drops only an empty optional bar and engraves exact chords."""
import sys,tempfile,threading,http.server,functools,shutil,re
from pathlib import Path
from playwright.sync_api import sync_playwright
base=Path(__file__).resolve().parents[1]/'dist';s=(base/'index.html').read_text();i=s.index('globalThis.PulsoImport=')
parser=s[s.rfind('<script>',0,i)+8:s.index('</script>',i)]
engEnd=s.index('window.PulsoEngrave={draftLayout');eng=s[s.rfind('<script>',0,s.index("const tag='1.2.1'"))+8:s.index('</script>',engEnd)]
files=['score-editor.css','editor-workspace.css','voice-track.js','piano-score-editor.js','editor-workspace.js','score-files.js']
shell=re.sub(r'<script(?:\s[^>]*?)?>.*?</script>','',s,flags=re.S|re.I);shell=re.sub(r'<link\b[^>]*>','',shell,flags=re.I);shell=re.sub(r'</body>.*$','',shell,flags=re.S)
html=shell+''.join(f'<link rel="stylesheet" href="{f}">' for f in files if f.endswith('.css'))+'<script>document.body.dataset.instrument="piano";</script><script>'+parser+'</script><script src="webmscore.js"></script><script>'+eng+'</script>'+''.join(f'<script src="{f}"></script>' for f in files if f.endswith('.js'))+'</body>'
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 root=Path(tmp);(root/'index.html').write_text(html)
 for f in files:shutil.copyfile(base/f,root/f)
 for f in ['webmscore.js','webmscore.lib.data','webmscore.lib.wasm','webmscore.lib.mem.wasm']:shutil.copyfile(Path(sys.argv[2])/f,root/f)
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=tmp));threading.Thread(target=server.serve_forever,daemon=True).start()
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox']);p=b.new_page(viewport={'width':1180,'height':820});errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.goto(f'http://127.0.0.1:{server.server_port}/')
 model=p.evaluate("""()=>{const E=PulsoPianoEditor,F=PracticaScoreFiles;let x=F.blankPiano({measures:2,pickup:true});const write=(pitch,voice,dur,staff=1,measure=1)=>{const s=E.parse(x),m=s.measure(measure);E.addNote(m,{midi:pitch,staff,voice,onset:0,duration:m.div*dur});x=E.serialize(s)};write(60,'1',1);write(64,'1',1);write(67,'3',2);write(48,'2',2,2);const m=E.parse(x).measure(1);const shape=m.notes.filter(a=>!a.rest).map(a=>[a.midi,a.staff,a.voice,a.duration/m.div,a.group.lead.midi,!!a.node.querySelector('chord')]);window.fixture=x;return shape;}""")
 print('Model',model,flush=True);assert sorted(model)==[[48,2,'2',2,48,False],[60,1,'1',1,60,False],[64,1,'1',1,60,True],[67,1,'3',2,67,False]],model
 p.evaluate("""()=>{window.saved=null;const original=PulsoEngrave.draftLayout;PulsoEngrave.draftLayout=(x,...args)=>{window.previewXml=x;return original(x,...args)};PulsoPianoEditor.open({xml:fixture,initialTitle:'Acordes originales',onSave:async(v)=>{window.saved=v.xml}})}""")
 d=p.locator('.pse-piano-dialog[open]');assert d.locator('[data-optional-pickup]').count()==1;d.get_by_role('button',name='Partitura',exact=True).click();d.locator('.pse-native-staff svg .editor-native-hit').first.wait_for(timeout=30000)
 assert d.locator('.pse-native-staff').get_attribute('data-preview-pickup-omitted')=='true';assert p.evaluate("Array.from(new DOMParser().parseFromString(previewXml,'application/xml').querySelectorAll('measure')).map(m=>m.getAttribute('number'))")==['1','2']
 metrics=p.evaluate("""()=>{let e=document.querySelector('.pse-native-staff');return {stems:[...e.querySelectorAll('[class]')].filter(n=>/Stem/.test(n.getAttribute('class'))).map(n=>n.getAttribute('class')),hits:e.querySelectorAll('.editor-native-hit').length}}""");print('SVG metrics',metrics,flush=True)
 assert metrics['hits']==4,metrics
 d.locator('.pse-native-staff svg .editor-native-hit').first.click();d.locator('.pse-roll-inspector[open]').wait_for();assert d.locator('.pse-roll-inspector').inner_text().find('Compás 1')>=0
 d.get_by_role('button',name='Barras',exact=True).click();assert d.locator('[data-optional-pickup]').count()==1;d.locator('.pse-header .pse-primary').click();p.wait_for_function('saved!==null');assert p.evaluate("PulsoPianoEditor.parse(saved).measures.map(m=>m.number)")==['1','2']
 assert not errors,errors;print('PASS real MuseScore, four note heads, shared chord/independent voice, empty pickup omitted only in preview; hit mapped to bar1',flush=True)
 p.close();b.close();server.shutdown()
