"""Original synthetic repeat/volta fixtures with genuine WebMscore itinerary, normal editor UI and save-as boundary."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,tempfile,threading,http.server,functools,shutil
base=Path(__file__).resolve().parents[1]/'dist'
engine=Path(sys.argv[2])
source=(base/'index.html').read_text()
i=source.index('globalThis.PulsoImport=')
parser=source[source.rfind('<script>',0,i)+8:source.index('</script>',i)]
i=source.index('async function navigationVisits(source,piece)')
oracle=source[i:source.index('// MuseScore\'s converter omits invisible native Tempo',i)]
j=source.index('function timeout(p,ms)')
timeout=source[j:source.index('function getEngine()',j)]
js='\n'.join((base/f).read_text() for f in ('score-nav.js','voice-track.js','ensemble-mix.js','piano-arcade.js','arcade-sequencer.js','piano-score-editor.js','editor-workspace.js','score-files.js'))
css='\n'.join((base/f).read_text() for f in ('score-editor.css','editor-workspace.css','arcade-sequencer.css'))
stubs="""window.PulsoEngrave={navigationVisits:async(...a)=>{const route=await navigationVisits(...a);window.lastRoute=route;return route}};window.saved=[];window.PracticaAppReady=Promise.resolve();window.fakeTime=0;window.attacks=[];window.AudioContext=class{get currentTime(){return fakeTime}state='running';destination={};resume(){return Promise.resolve()}close(){return Promise.resolve()}createGain(){return {gain:{value:1},connect(){}}}};window.PulsoTimbres={prepareScore:async()=>{},play:(c,m,t,d,k,h,e,out,timbre)=>{attacks.push({m,t,d,timbre});return {o:{stop(){},disconnect(){}},v:{disconnect(){}}}}};"""
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}'+css+'</style><script>'+parser+'</script><script src="webmscore.js"></script><script>'+timeout+'const getEngine=async()=>WebMscore;const enc=new TextEncoder();'+oracle+js+stubs+'</script>'
def note(step,octave=4):
 return f'<note><pitch><step>{step}</step><octave>{octave}</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type></note>'
def part(pid,steps,octave=4,repeat=True,volta=True):
 attrs='<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>'
 bars=[]
 for i,step in enumerate(steps):
  left='<barline location="left"><bar-style>heavy-light</bar-style><repeat direction="forward"/></barline>' if repeat and i==0 else ''
  if volta and i in (2,3):left+=f'<barline location="left"><ending number="{i-1}" type="start"/></barline>'
  right='<barline location="right"><ending number="1" type="stop"/><bar-style>light-heavy</bar-style><repeat direction="backward"/></barline>' if volta and i==2 else '<barline location="right"><ending number="2" type="stop"/></barline>' if volta and i==3 else '<barline location="right"><repeat direction="backward"/></barline>' if repeat and not volta and i==len(steps)-1 else ''
  bars.append(f'<measure number="{i+1}">{left}{attrs if i==0 else ""}{note(step,octave)}{right}</measure>')
 return f'<part id="{pid}">'+''.join(bars)+'</part>'
def score(two=False,repeat=True,volta=True,count=5):
 ids=['P1','P2'] if two else ['P1']
 return '<score-partwise version="4.0"><work><work-title>QA original</work-title></work><identification><creator type="composer">Autor de prueba</creator><rights>Prueba original</rights></identification><part-list>'+''.join(f'<score-part id="{q}"><part-name>{["Flauta","Clarinete"][i]}</part-name></score-part>' for i,q in enumerate(ids))+'</part-list>'+''.join(part(q,['CDEFGAB'[j%7] for j in range(count)],4+i,repeat,volta) for i,q in enumerate(ids))+'</score-partwise>'

with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 path=Path(tmp);(path/'index.html').write_text(html)
 for f in ['webmscore.js','webmscore.lib.data','webmscore.lib.wasm','webmscore.lib.mem.wasm']:shutil.copyfile(engine/f,path/f)
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=tmp));threading.Thread(target=server.serve_forever,daemon=True).start()
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for arcade in (False,True):
  p=b.new_page(viewport={'width':1180,'height':820});errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.goto(f'http://127.0.0.1:{server.server_port}/')
  original=score(True)
  if arcade:
   p.evaluate('''async x=>{await PracticaVoiceTrack.open({xml:x,startCustom:true,keepOpenAfterSave:true,onSave:async v=>saved.push(v)});}''',original)
   d=p.locator('.as-dialog[open]');d.wait_for()
   n=d.locator('.as-note.as-arc').first;n.click()
   d.locator('details.as-more').evaluate('e=>e.open=true');d.get_by_role('button',name='Bajar selección una octava',exact=True).evaluate('e=>e.click()');d.locator('details.as-more').evaluate('e=>e.open=false')
   play=d.locator('.as-play-toggle')
  else:
   p.evaluate('''x=>PracticaEditorWorkspace.open({xml:x,initialTitle:'QA original',onSave:async v=>saved.push(v)})''',original)
   d=p.locator('.pse-piano-dialog[open]');d.wait_for()
   play=d.locator('.pse-transport-play')
  play.click()
  p.wait_for_function('window.lastRoute?.visits.length===7',timeout=90000)
  p.wait_for_function('window.attacks.length>=2',timeout=8000)
  assert p.evaluate('lastRoute.visits.map(v=>v.index)')==[0,1,2,0,1,3,4]
  pitches=[]
  for i,expected in enumerate([1,2,3,1,2,4,5]):
   p.evaluate('t=>fakeTime=t',2*i+.08);p.wait_for_timeout(100)
   if arcade: assert d.locator('.as-position').inner_text().startswith(f'{expected:02d}.'),d.locator('.as-position').inner_text()
   else:
    assert str(expected).zfill(2)+'.1' in d.locator('output').all_text_contents(),d.locator('output').all_text_contents()
    x=float(d.locator('[data-transport-cursor]').get_attribute('x1'))
    if i==0: first=x
    elif i==1: spacing=x-first
    else: assert abs(x-(first+(expected-1)*spacing))<2,(expected,x,first,spacing)
   pitches.append(p.evaluate('attacks.filter(n=>n.m<72).at(-1).m'))
  assert pitches==[60,62,64,60,62,65,67],pitches
  assert p.evaluate('attacks.filter(n=>n.m<72).map(n=>n.m)')==pitches
  # Seek back to first measure, play through to pass two, then pause
  # and resume without resetting to pass one.
  p.evaluate('fakeTime=14.2');p.wait_for_timeout(120)
  if arcade:d.get_by_role('button',name='Compás anterior').click();d.get_by_role('button',name='Compás anterior').click();d.get_by_role('button',name='Compás anterior').click();d.get_by_role('button',name='Compás anterior').click()
  else:d.locator('button[aria-label="Ir al principio"]').evaluate('e=>e.click()')
  p.evaluate('attacks=[];fakeTime=20');play.click();p.wait_for_function('attacks.length>=2',timeout=8000)
  p.evaluate('fakeTime=26.10');p.wait_for_timeout(130);play.click();p.evaluate('attacks=[]')
  play.click();p.wait_for_function('attacks.length>=2',timeout=8000)
  p.evaluate('fakeTime=28.18');p.wait_for_timeout(100)
  p.evaluate('fakeTime=30.18');p.wait_for_timeout(100)
  assert p.evaluate('attacks.filter(n=>n.m<72).map(n=>n.m)')==[60,62,65],p.evaluate('attacks')
  assert not errors,errors
  print('PASS native repeated audition, skipped first ending, original pitches',('Arcade' if arcade else 'normal'),flush=True)
  p.close()
 b.close();server.shutdown()
