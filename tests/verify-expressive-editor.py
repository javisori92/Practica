"""Integration: original synthetic two-staff piano, exact shared playback clock."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,threading,http.server,functools,tempfile,subprocess
site=Path(tempfile.mkdtemp(prefix='practica203-'))
subprocess.run([sys.executable,str(Path(__file__).with_name('prepare-player-qa.py')),sys.argv[2],str(site)],check=True)
index=site/'index.html';source=index.read_text()
anchor="if(catalogError){const warning=$('catalogStorageWarning')"
hook="""window.p203QA={live:()=>{const h=hearing;if(!h?.events?.length)return null;const clock=playerClock(),base=makePlayerBaseClock(),events=h.events.map(e=>({m:e.note.midi,beat:e.backing?.beat??e.note.beat,on:e.on,g:e.backing?.playback?.songGain??e.songGain??1}));return {rubato:h.tempoMap?.rubato||null,duration:h.end,baseEnd:base.secAt(playerEnd()),beat:timeBeat,delta:clock.secAt(4)-base.secAt(4),inverse:Math.abs(clock.beatAt(clock.secAt(4))-4),attacks:Math.max(...events.map(e=>Math.abs(e.on-clock.secAt(e.beat)))),lead:events.filter(e=>e.m>=60).map(e=>e.g),bass:events.filter(e=>e.m<60).map(e=>e.g),events:events.length};},setExpression:enabled=>PracticaOutput.commit({...PracticaOutput.get(),expressive:enabled}),simple:()=>openSimplePlayer(false)};\n"""
assert anchor in source;index.write_text(source.replace(anchor,hook+anchor,1))
def note(m,d,staff):
 steps=['C','C','D','D','E','F','F','G','G','A','A','B'];step=steps[m%12];alter='<alter>1</alter>' if m%12 in [1,3,6,8,10] else ''
 return f'<note><pitch><step>{step}</step>{alter}<octave>{m//12-1}</octave></pitch><duration>{d}</duration><voice>{staff}</voice><type>{ {1:"eighth",2:"quarter",4:"half",8:"whole"}[d]}</type><staff>{staff}</staff></note>'
head='<score-partwise version="4.0"><work><work-title>QA voz y rubato</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'
attrs='<attributes><divisions>2</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
melody=[[60,62,64,65],[67,69,71,72],[74,72,71,69],[67,65,64,62],[64,65,67,69],[71,74,76,77],[76,74,72,71],[60]]
xml=head+''.join(f'<measure number="{i+1}">'+(attrs if i==0 else '')+(''.join(note(n,2 if len(row)>1 else 8,1) for n in row))+'<backup><duration>8</duration></backup>'+''.join(note(n,1,2) for n in [48,55,52,55,48,55,52,55])+'</measure>' for i,row in enumerate(melody))+'</part></score-partwise>'
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(site)));threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 pg=b.new_page(viewport={'width':1440,'height':900},service_workers='block');errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.route('https://**',lambda route:route.abort());pg.goto(f'http://127.0.0.1:{server.server_port}/');pg.set_default_timeout(30000)
 pg.locator('input[name=name]').fill('QA editor');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click();pg.wait_for_function('window.PracticaEditorWorkspace&&window.PracticaRubato')
 if pg.locator('#pianoSoundWelcomeKeep').is_visible():pg.locator('#pianoSoundWelcomeKeep').click()
 pg.evaluate('x=>PracticaEditorWorkspace.open({xml:x,onSave:async()=>{}})',xml);pg.locator('.pse-piano-dialog[open]').wait_for()
 pg.evaluate('''()=>{const R=PracticaRubato;window.rubatoCalls=[];window.PracticaRubato={...R,build(...args){const c=R.build(...args);rubatoCalls.push(c.rubato||null);return c;}};const play=PulsoTimbres.play;window.qaSounds=[];PulsoTimbres.play=function(ctx,m,at,d,kind,hold,e,...rest){if(kind==='guide'&&e?.note)qaSounds.push({m,at,d,level:e.nativeVolume,beat:e.note.beat});return play.call(this,ctx,m,at,d,kind,hold,e,...rest);};}''')
 pg.locator('.pse-transport-play').click();pg.wait_for_function('qaSounds.length>4',timeout=30000)
 result=pg.evaluate('()=>({rubato:rubatoCalls,notes:qaSounds})')
 print('EDITOR',result,flush=True)
 assert any(x is not None for x in result['rubato'])
 assert max(n['level'] for n in result['notes'] if n['m']>=60)>1 and min(n['level'] for n in result['notes'] if n['m']<60)<.9
 assert not errors,errors;pg.close();b.close()
server.shutdown()
