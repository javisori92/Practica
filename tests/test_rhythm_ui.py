from pathlib import Path
from playwright.sync_api import sync_playwright
import threading,functools,http.server,os
root=Path(__file__).resolve().parents[1]
# Use only the synthetic fixture declaration, not the separate test runner.
fixture=(root/'tests/test-rhythm-preserve.py').read_text()
scope={}
exec(fixture[fixture.index("xml='''"):fixture.index("with sync_playwright")],scope)
xml=scope['xml'].replace('<part-name>Piano</part-name>','<part-name>Piano</part-name><score-instrument id="I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument>')
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
 def handle(self):
  try:super().handle()
  except (BrokenPipeError,ConnectionResetError):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=os.environ.get('PRACTICA_QA_SITE',str(root/'dist'))));threading.Thread(target=server.serve_forever,daemon=True).start()
url='http://127.0.0.1:'+str(server.server_port)+'/'
with sync_playwright() as pw:
 exe=os.environ.get('CHROMIUM_EXE')
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox'])
 for width,height,name in [(390,844,'Flauta travesera'),(820,1180,'Piano'),(1366,768,'Piano')]:
  p=b.new_page(viewport={'width':width,'height':height},has_touch=width<1000,is_mobile=width<1000,service_workers='block')
  errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  p.route('https://**',lambda route:route.abort())
  html=(root/'dist/index.html').read_text()
  start=html.index('window.PracticaAppReady=(async () => {');end=html.rfind('\n})();',start,html.index('<section class="guide-editor-score">'));assert end>start
  html=html[:end]+'\nwindow.qaEval=(expression,arg)=>eval(expression);'+html[end:]
  p.route(url,lambda route:route.fulfill(body=html,content_type='text/html'))
  p.goto(url,wait_until='domcontentloaded')
  p.wait_for_function('typeof window.qaEval === "function"')
  p.get_by_placeholder('Tu nombre').fill('QA ritmo')
  p.locator('select:visible').last.select_option(label=name)
  p.get_by_role('button',name='Crear usuario').click()
  if p.locator('#pianoSoundWelcomeKeep').is_visible():p.locator('#pianoSoundWelcomeKeep').click()
  p.wait_for_timeout(450)
  ev=lambda expression:p.evaluate("arg=>qaEval(arg)",expression)
  x=p.evaluate("""xml=>qaEval(`(async()=>{const f=new File([arg],'qa.musicxml');const x=await PulsoImport.read(f);window.qaId=x.id;await PulsoEngrave.remember(x.id,{format:'musicxml',bytes:new TextEncoder().encode(arg)});pieces.push(x);window.qaSource=x;return x.tracks.map(t=>[t.name,t.soundInstrument,t.notes.length])})()`,xml)""",xml)
  print(name,x,flush=True)
  ev("beginFlow('lesson')")
  p.locator('[data-piece="'+p.evaluate('qaId')+'"]').first.click(force=True)
  p.locator('#practiceToC').wait_for(state='visible',timeout=20000)
  print('before',ev('({part,view,notes:notes.map(n=>[n.midi,n.beat,n.duration]),title:piece.title,track:piece.tracks[part].name})'),flush=True)
  before=ev('notes.map(n=>[n.beat,n.duration])')
  p.locator('#practiceToC').check()
  after=ev('notes.map(n=>[n.beat,n.duration])')
  assert before==after,(before,after)
  result=ev("""(async()=>{const src=await PulsoEngrave.adaptationSource(piece,part);const d=new DOMParser().parseFromString(new TextDecoder().decode(src.bytes),'application/xml');return {clefs:d.querySelectorAll('clef').length,tuplet:d.querySelectorAll('tuplet').length,mod:d.querySelectorAll('time-modification').length,tie:d.querySelectorAll('tie').length,key:d.querySelector('key fifths').textContent,beats:src.notation.beats,delta:piece.practicePianoDelta}})()""")
  assert result['key']=='0' and result['tuplet']==2 and result['mod']==(4 if name=='Piano' else 3) and result['tie']==2,(name,result)
  if name=='Piano':
   assert result['clefs']==2 and result['delta']==-2,result
  else:assert result['clefs']==1
  # The real WebMscore engine renders the exact transformed source.
  p.wait_for_function("!document.querySelector('#engravedScore').hidden && !!document.querySelector('#engravedImage svg, #engravedVertical svg, #engravedFixed svg')",timeout=35000)
  bounds=p.evaluate("""()=>({w:innerWidth,scroll:document.documentElement.scrollWidth,stage:document.querySelector('.stage').getBoundingClientRect().right})""")
  assert bounds['scroll']<=width+1 and bounds['stage']<=width+1,bounds
  if name=='Piano':
   p.locator('#track').select_option(index=0)
   assert p.locator('#practiceToC').is_checked()
   assert ev('piece.practicePianoDelta')==-2
   assert ev("!!validResumeLesson({pieceId:piece.id,inst:'piano',part,track:piece.tracks[part].name,segment:'all',level:'notes',input:'touch',bpm:80,practiceToC:true,sourceFifths:2},qaSource)")
  p.locator('#practiceToC').uncheck()
  assert not ev('practiceOriginal.has(piece)')
  print('PASS',name,width,height,result,bounds,'errors',errors,flush=True)
  assert not errors,errors
  p.close()
 b.close()
