"""Generated reading labels omit tie continuations but preserve fresh attacks in mixed chords."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,threading,http.server,functools,tempfile,subprocess
site=Path(tempfile.mkdtemp(prefix='practica-tied-names-'))
subprocess.run([sys.executable,str(Path(__file__).with_name('prepare-player-qa.py')),sys.argv[2],str(site)],check=True)
index=site/'index.html';source=index.read_text()
hook='''window.PulsoEngrave={qaTies:()=>({pairs:state.measures.flatMap(m=>m.xAnchors.flatMap(a=>a.pairs.map(p=>({head:String(p.head.uid),beat:a.beat,name:p.note.name,attack:p.note.attack,staff:p.note.staff})))),mode:motion,labels:[...document.querySelectorAll(motion==='systems'?'#engravedVertical .note-name':'#engravedStaffAnnotations .note-name')].map(e=>({head:e.dataset.head,text:e.textContent,staff:Number(e.dataset.staff)}))}),qaVideoNames:x=>new TextDecoder().decode(videoAnnotateSource(new TextEncoder().encode(x),{names:true,fingerings:true}).bytes),qaSpacingNames:x=>spacingLyricSource(new TextEncoder().encode(x)).added,'''
assert 'window.PulsoEngrave={' in source;index.write_text(source.replace('window.PulsoEngrave={',hook,1))
attrs='<attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
def note(step,octave,staff,chord=False,ties=()):
 return '<note>'+('<chord/>' if chord else '')+f'<pitch><step>{step}</step><octave>{octave}</octave></pitch><duration>16</duration>'+''.join(f'<tie type="{t}"/>' for t in ties)+f'<voice>{1 if staff==1 else 5}</voice><type>whole</type><staff>{staff}</staff>'+('<notations>'+''.join(f'<tied type="{t}"/>' for t in ties)+'</notations>' if ties else '')+'</note>'
upper=[note('C',4,1,ties=('start',))+note('E',4,1,True,ties=('start',)),note('C',4,1,ties=('stop','start'))+note('E',4,1,True,ties=('stop',))+note('G',4,1,True),note('C',4,1,ties=('stop',))+note('G',4,1,True),note('C',4,1)]
xml='<score-partwise version="4.0"><work><work-title>QA tie reading</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'+''.join(f'<measure number="{i+1}">'+(attrs if i==0 else '')+up+'<backup><duration>16</duration></backup>'+note('A',3,2)+'</measure>' for i,up in enumerate(upper))+'</part></score-partwise>'
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(site)));threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h,mob in [(390,844,True),(1440,900,False)]:
  p=b.new_page(viewport={'width':w,'height':h},has_touch=mob,is_mobile=mob,service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.goto(f'http://127.0.0.1:{server.server_port}/');p.set_default_timeout(40000)
  p.locator('input[name=name]').fill('QA Tied Names');p.locator('select[name=instrument]').select_option('piano');p.get_by_role('button',name='Crear usuario').click();p.wait_for_function('window.playerQA',timeout=20000)
  if p.locator('#pianoSoundWelcomeKeep').is_visible():p.locator('#pianoSoundWelcomeKeep').click()
  vid=p.evaluate('''x=>{const out=PulsoEngrave.qaVideoNames(x),doc=new DOMParser().parseFromString(out,'application/xml');return [...doc.querySelectorAll('measure')].map(m=>[...m.querySelectorAll('lyric text')].map(a=>a.textContent))}''',xml);assert vid==[['Do·Mi','La'],['Sol','La'],['Sol','La'],['Do','La']],vid
  assert p.evaluate('x=>PulsoEngrave.qaSpacingNames(x)',xml)==8
  p.evaluate('x=>playerQA.seed(x)',xml);p.locator('#homePage [data-flow=player]').click();p.locator('#pieces [data-piece]').filter(has_text='QA tie reading').click();p.evaluate('playerQA.setView("staff")');p.evaluate('PulsoEngrave.setNoteNames(true)')
  for motion in ['flow','systems']:
   p.evaluate('''v=>{const e=document.getElementById('engravedMotion');e.value=v;e.dispatchEvent(new Event('change'))}''',motion)
   p.wait_for_function('playerQA.engraving()==="ready" && '+('!document.getElementById("engravedScore").hidden' if motion=='flow' else '!document.getElementById("engravedVertical").hidden'),timeout=90000)
   p.wait_for_function('PulsoEngrave.qaTies().labels.length>0');r=p.evaluate('PulsoEngrave.qaTies()');by={a['head']:a for a in r['pairs']};attacks=[a for a in r['pairs'] if a['attack']];cont=[a for a in r['pairs'] if not a['attack']];assert len(attacks)==9 and len(cont)==3,r
   assert all(by[e['head']]['attack'] and by[e['head']]['name']==e['text'] for e in r['labels']),r
   assert any(e['text']=='Sol' for e in r['labels']),r
   if motion=='systems':assert len(r['labels'])==9,r
   print('PASS',motion,w,h,'attack names only; fresh chord and repeated pitches retained',len(r['labels']),flush=True)
  assert not errors,errors;p.close()
 b.close()
server.shutdown()
