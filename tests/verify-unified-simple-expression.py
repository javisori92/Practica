"""Synthetic two-piano recording through real Reproductor simple UI and audio sink.
Usage: python verify-unified-simple-expression.py CHROMIUM DIST
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,threading,http.server,functools,tempfile
base=Path(sys.argv[2]).resolve();tmp=tempfile.TemporaryDirectory();site=Path(tmp.name)
for f in base.iterdir():
 if f.name!='index.html':(site/f.name).symlink_to(f.resolve(),target_is_directory=f.is_dir())
s=(base/'index.html').read_text();i=s.index("if(catalogError){const warning=$('catalogStorageWarning')")
hook="""window.simpleQA={seed:async xml=>{const p=await PulsoImport.read(new File([xml],'qa.musicxml'));await PulsoEngrave.remember(p.id,{format:'musicxml',bytes:new TextEncoder().encode(xml)});pieces.push(p);return p.id;}};\n"""
(site/'index.html').write_text(s[:i]+hook+s[i:]);
info=lambda i:f'<score-part id="P{i}"><part-name>Piano {i}</part-name><score-instrument id="P{i}-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P{i}-I1"><midi-channel>{i}</midi-channel><midi-program>1</midi-program></midi-instrument></score-part>'
attrs='<attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>F</sign><line>4</line></clef></attributes>'
notes=lambda oct:''.join(f'<note><pitch><step>{step}</step><octave>{oct}</octave></pitch><duration>2</duration><voice>1</voice><type>eighth</type></note>' for step in ['C','E','G','E','C','E','G','E'])
pedal=lambda type:f'<direction><direction-type><pedal type="{type}"/></direction-type></direction>'
xml='<score-partwise version="4.0"><work><work-title>QA Dos Pianos</work-title></work><part-list>'+info(1)+info(2)+'</part-list>'+''.join(f'<part id="P{i}"><measure number="1">'+attrs+(pedal('start') if i==1 else '')+notes(2+i)+(pedal('stop') if i==1 else '')+'</measure><measure number="2">'+(pedal('start') if i==1 else '')+notes(2+i)+(pedal('stop') if i==1 else '')+'</measure></part>' for i in [1,2])+'</score-partwise>'
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(site)));threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio']);pg=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block');errors=[];pg.on('pageerror',lambda e: errors.append(str(e)));pg.route('https://**',lambda route:route.abort());pg.goto(f'http://127.0.0.1:{server.server_port}/');pg.set_default_timeout(30000)
 pg.locator('input[name=name]').fill('QA expressiva');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click();pg.wait_for_function('()=>!!window.simpleQA');
 if pg.locator('#pianoSoundWelcomeKeep').is_visible():pg.locator('#pianoSoundWelcomeKeep').click()
 pg.evaluate('x=>simpleQA.seed(x)',xml)
 # Test actual offline scheduler; synthesize a neutral test oscillator into its own offline output rather than relying on sample-bank availability.
 pg.evaluate("""()=>{window.captured=[]; const Output=PracticaOutput; window.PracticaOutput={...Output,get:()=>({...Output.get(),expressive:true,pedalMode:'automatic'})};PulsoTimbres.prepareScore=async()=>true;PulsoTimbres.play=(ctx,m,at,d,kind,hold,e,out,key)=>{captured.push({m,at,d,key,group:e.note.expressionGroup,scale:e.velocityScale,gain:e.gain});const o=ctx.createOscillator(),v=ctx.createGain();v.gain.value=.02;o.connect(v);v.connect(out);o.start(at);o.stop(at+d);return {o,v};};}""")
 pg.locator('#homePage [data-flow=player]').click();pg.locator('#simpleCatalog').click();pg.locator('#simplePlayer input[type=search]').fill('QA Dos Pianos');pg.locator('.sp-song').first.click();pg.wait_for_function('captured.length>=32',timeout=20000);pg.wait_for_function('document.querySelector(".sp-time input").value>0',timeout=20000)
 result=pg.evaluate('captured');print('actual rendered events',len(result),result[0],result[1],flush=True);assert len(result)==32,result;assert len(set(e['group'] for e in result))==2,result;assert all(e.get('scale') for e in result),result;assert all(any(e['d']>.4 for e in result if e['group']==g) for g in set(e['group'] for e in result)),result
 assert not errors,errors;b.close()
server.shutdown();tmp.cleanup();print('PASS real simple player uses two independent expressive piano groups, authored and automatic pedal and full local offline transport')
