"""Multi-track practice, cursor containment, key, accompaniment and register."""
import sys
from playwright.sync_api import sync_playwright
import functools,threading,http.server
exe=sys.argv[1]
http.server.ThreadingHTTPServer.request_queue_size=100
s=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=sys.argv[2]))
threading.Thread(target=s.serve_forever,daemon=True).start()
url="http://127.0.0.1:"+str(s.server_port)+"/"
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox'])
 for width,height,main in [(390,844,'alto-sax'),(844,390,'trumpet'),(768,1024,'flute'),(1366,768,'tuba')]:
  pg=b.new_page(viewport={'width':width,'height':height},has_touch=width<1100,is_mobile=width<1000,service_workers='block',color_scheme='dark' if width==390 else 'light');errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
  def hook(route):
   r=route.fetch();html=r.text();marker='})();\n</script>\n<script src="install-app.js'
   assert marker in html
   probe="""window.state=()=>({part,notes:notes.map(n=>n.midi),key:notes[0].keyFifths,backing:baseAccompanimentTracks(piece,part,instrumentId).map(t=>t.transpose),shift:piece.tracks[part].adaptShift,range:reductionRanges[instrumentId]});window.xml=async()=>new TextDecoder().decode((await PulsoEngrave.adaptationSource(piece,part)).bytes);"""
   route.fulfill(response=r,body=html.replace(marker,probe+marker))
  pg.route(lambda s:s.rstrip('/')==url.rstrip('/'),hook)
  pg.goto(url,wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA instrumental');pg.locator('select[name=instrument]').select_option(main);pg.get_by_role('button',name='Crear usuario').click()
  pg.wait_for_function("typeof state==='function'&&!!document.querySelector('#usersTrigger')")
  if pg.locator('#pianoSoundWelcomeKeep').is_visible():pg.locator('#pianoSoundWelcomeKeep').click()
  pg.on("dialog",lambda d:d.accept())
  pg.evaluate("""()=>{const tracks=Array.from({length:6},(_,i)=>({name:'Instrumento '+i+' '+ 'Viento madera '.repeat(5),midiTrack:i,midiChannel:i,soundInstrument:'flute',notes:Array.from({length:16},(_,j)=>({beat:j,duration:1,midi:(i===1?[30,62,69,102]:[62,66,69,74])[j%4],keyFifths:i===2?undefined:2}))}));localStorage.setItem('pulso.v1.pieces',JSON.stringify([{id:'qa-mono',title:'Ensayo',author:'QA',diff:'Fácil',bpm:120,meter:[4,4],tracks}]))}""")
  pg.reload()
  pg.set_default_timeout(4500)
  pg.locator('#newLesson').click()
  pg.locator('#pieces [data-piece="qa-mono"],#libraryListRows [data-piece="qa-mono"]').first.click()
  pg.locator(".ensemble-source-dialog .primary").click()
  pg.wait_for_function("document.body.dataset.page==='practice'")
  def layout():
   pg.locator('#engravedCursor').wait_for(state='visible',timeout=16000)
   bounds=pg.evaluate("""()=>[innerWidth,document.documentElement.scrollWidth,...['.stage','#track','#engravedCursor'].map(id=>{const r=document.querySelector(id).getBoundingClientRect();return [r.left,r.right]})]""")
   assert bounds[0]==width and bounds[1]<=width+1 and all(0<=a<b<=width+1 for a,b in bounds[2:]),bounds
   print(main,bounds)
  layout()
  before=pg.evaluate('state()')
  pg.locator('#practiceToC').check()
  after=pg.evaluate('state()')
  assert after['key']==0 and [n%12 for n in after['notes'][:4]]==[0,4,7,0],after
  assert after['backing']==[after['shift']]*5,after
  assert '<fifths>0</fifths>' in pg.evaluate('xml()')
  layout()
  pg.locator('#practiceToC').uncheck()
  assert pg.evaluate('state()')==before
  pg.locator('#track').select_option(index=1)
  for enabled in (False,True):
   pg.locator('#practiceToC').set_checked(enabled)
   new=pg.evaluate('state()')
   lo,hi=new['range']
   assert len(new['notes'])==16 and all(lo<=n<=hi for n in new['notes']),new
   layout()
  if width==390:
   pg.locator('#track').select_option(index=2)
   assert not pg.locator('#practiceToC').is_checked()
   pg.locator('#practiceToC').check()
   pg.locator('#sourceKey').select_option('2')
   assert [n%12 for n in pg.evaluate('state().notes')[:4]]==[0,4,7,0]
   assert '<fifths>0</fifths>' in pg.evaluate('xml()')
   layout()
  assert not errors,errors
  pg.close()
