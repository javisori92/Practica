"""Exercise the full player UI with a synthetic two-part score and MS Basic compatible.
Usage: python verify-expressive-player.py CHROMIUM COMPLETE_DIST
The supplied local dist must include the piano/flute compatible instrument samples.
All temporary instrumentation stays outside the production checkout.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,threading,http.server,functools,json
import tempfile
dist=Path(sys.argv[2]).resolve();temp=tempfile.TemporaryDirectory(prefix='practica-expressive-qa-');site=Path(temp.name)
for f in dist.iterdir():
 if f.name!='index.html':(site/f.name).symlink_to(f.resolve(),target_is_directory=f.is_dir())
s=(dist/'index.html').read_text();i=s.index("if(catalogError){const warning=$('catalogStorageWarning')")
hook='''window.exprQA={seed:async xml=>{const p=await PulsoImport.read(new File([xml],'qa.musicxml'));await PulsoEngrave.remember(p.id,{format:'musicxml',bytes:new TextEncoder().encode(xml)});pieces.push(p);return p.id;},state:()=>({flow:flowMode,all:allPlayer(),notes:notes.length,playing:!!hearing,events:hearing?.events?.length,scaled:hearing?.events?.filter(e=>e.backing?.expression?.velocityScale!==undefined).length,legato:hearing?.events?.filter(e=>e.backing?.expression?.autoLegato).length,status:$('status')?.textContent,automatic:playerExpressiveState(notes).eligible,visible:!$('playerExpressivePanel').hidden,checked:$('playerExpressiveChoice').checked,bank:audio?PulsoTimbres.activeBank(audio,'piano'):null,peak:PracticaOutput.meter().peak}),setView:next=>setView(next),backing:()=>{const es=accompanimentEvents();return {size:es.length,scaled:es.filter(e=>e.expression?.velocityScale!==undefined).length,legato:es.filter(e=>e.expression?.autoLegato).length,scaleSummary:es.filter(n=>n.beat<1e-8).map(n=>({timbre:n.timbre,voice:n.voiceKey?.split(':').at(-1),scale:n.expression?.velocityScale}))}}};\n'''
(site/'index.html').write_text(s[:i]+hook+s[i:]);
def note(step,oct,staff,voice,duration=4):return f'<note><pitch><step>{step}</step><octave>{oct}</octave></pitch><duration>{duration}</duration><voice>{voice}</voice><staff>{staff}</staff></note>'
attrs='<attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
back='<backup><duration>16</duration></backup>'
xml='<score-partwise version="4.0"><work><work-title>QA expresión conjunto</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part><score-part id="P2"><part-name>Flauta</part-name><score-instrument id="P2-I1"><instrument-name>Flute</instrument-name></score-instrument><midi-instrument id="P2-I1"><midi-channel>2</midi-channel><midi-program>74</midi-program></midi-instrument></score-part></part-list><part id="P1">'
for j in range(3):xml+=f'<measure number="{j+1}">'+(attrs if j==0 else '')+''.join(note(x,4,1,1) for x in ('C','E','G','E'))+back+''.join(note(x,5,1,2) for x in ('C','E','G','E'))+back+note('C',3,2,5,16)+'</measure>'
xml+='</part><part id="P2">'
for j in range(3):xml+=f'<measure number="{j+1}">'+('<attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>' if j==0 else '')+''.join(note(x,5,1,1) for x in ('C','E','G','E'))+'</measure>'
xml+='</part></score-partwise>'
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(site)));threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio']);pg=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block');errors=[];pg.on('pageerror',lambda e: errors.append(str(e)));pg.route('https://**',lambda route:route.abort());pg.goto(f'http://127.0.0.1:{server.server_port}/');pg.set_default_timeout(30000)
 pg.locator('input[name=name]').fill('QA expressiva');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click();pg.wait_for_function('()=>!!window.exprQA');
 if pg.locator('#pianoSoundWelcomeKeep').is_visible():pg.locator('#pianoSoundWelcomeKeep').click()
 pg.evaluate('x=>exprQA.seed(x)',xml);pg.locator('#homePage [data-flow=player]').click();pg.locator('#pieces [data-piece]').filter(has_text='QA expresión conjunto').first.click();pg.wait_for_function('exprQA.state().flow==="player" && exprQA.state().all');pg.evaluate('exprQA.setView("roll")');pg.locator('#playerOptions').click();assert pg.locator('#playerExpressiveChoice').is_checked();stats=pg.evaluate('exprQA.backing()');print('on plans',stats,flush=True);assert stats['scaled']==stats['size'] and stats['legato']>0;primary=next(x for x in stats['scaleSummary'] if x['timbre']=='piano' and x['voice']=='1');secondary=next(x for x in stats['scaleSummary'] if x['timbre']=='piano' and x['voice']=='2');assert primary['scale']>secondary['scale'];pg.locator('#playerOptionsDone').click();pg.locator('#playerPlay').click();pg.wait_for_function('exprQA.state().playing',timeout=45000);pg.wait_for_function('exprQA.state().peak>0.0001',timeout=15000);st=pg.evaluate('exprQA.state()');print('active',st,'errors',errors,flush=True);assert st['scaled']==st['events'] and st['bank']=="msbasic";pg.locator('#playerPlay').click();pg.wait_for_function('!exprQA.state().playing');pg.locator('#playerOptions').click();pg.locator('#playerExpressiveChoice').uncheck();stats=pg.evaluate('exprQA.backing()');print('off plans',stats,flush=True);assert stats['scaled']==0;pg.locator('#playerOptionsDone').click();pg.locator('#playerPlay').click();pg.wait_for_function('exprQA.state().playing',timeout=45000);assert pg.evaluate('exprQA.state().scaled')==0;pg.locator('#playerPlay').click();assert not errors,errors;b.close()
server.shutdown();temp.cleanup()
