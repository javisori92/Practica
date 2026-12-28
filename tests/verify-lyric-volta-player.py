from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,threading,http.server,functools,tempfile,subprocess,xml.etree.ElementTree as ET
site=Path(tempfile.mkdtemp(prefix="practica-lyric-volta-"))
subprocess.run([sys.executable,str(Path(__file__).with_name("prepare-player-qa.py")),sys.argv[2],str(site)],check=True)
index=site/"index.html";s=index.read_text()
s=s.replace('window.PulsoEngrave={','window.PulsoEngrave={qaProjection:async(p,part,written)=>new TextDecoder().decode(sourceFor(p,part,await original(p.id),false,true,written).bytes),qaSvg:()=>({pages:state?.pages?.map(p=>p.outerHTML),route:state?.navigation?.visits?.map(v=>v.index),count:state?.measures?.length,horizontal:state?.horizontal,systems:state?.systems?.map(s=>s.crop)}),').replace('sourceParts:async()=>','projection:w=>PulsoEngrave.qaProjection(piece,part,w),sourceParts:async()=>')
index.write_text(s)
class Handler(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(site)));threading.Thread(target=server.serve_forever,daemon=True).start()
def score():
 s='<score-partwise version="4.0"><work><work-title>QA Words</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'
 attrs='<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>'
 for i in range(1,6):
  s+=f'<measure number="{i}">'+(attrs if i==1 else '')
  if i==1:s+='<barline location="left"><bar-style>heavy-light</bar-style><repeat direction="forward"/></barline>'
  if i in (3,4):s+=f'<barline location="left"><ending number="{i-2}" type="start"/></barline>'
  for n,step in enumerate('CDEF'):
   w=['short','longer','a','word'][n]
   s+=f'<note><pitch><step>{step}</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><lyric number="1" default-x="40" justify="left"><syllabic>single</syllabic><text>{w}</text></lyric>'
   if i<3:s+=f'<lyric number="2"><syllabic>single</syllabic><text>verse two</text></lyric>'
   s+='</note>'
  if i==3:s+='<barline location="right"><bar-style>light-heavy</bar-style><ending number="1" type="stop"/><repeat direction="backward"/></barline>'
  if i==4:s+='<barline location="right"><ending number="2" type="stop"/></barline>'
  s+='</measure>'
 return s+'</part></score-partwise>'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 pg=b.new_page(viewport={'width':1440,'height':900},service_workers='block');errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.on('console',lambda e:print(e.type,e.text[:1400],flush=True) if e.type in ('warning','error') and '404' not in e.text else None)
 pg.goto(f'http://127.0.0.1:{server.server_port}/');pg.set_default_timeout(12000)
 pg.locator('input[name=name]').fill('QA Words');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click();pg.wait_for_function('window.playerQA',timeout=20000)
 if pg.locator('#pianoSoundWelcomeKeep').is_visible():pg.locator('#pianoSoundWelcomeKeep').click()
 pid=pg.evaluate('x=>playerQA.seed(x)',score())
 pg.locator('#homePage [data-flow=player]').click()
 pg.locator('#pieces [data-piece]').filter(has_text='QA Words').click()
 pg.wait_for_function("document.body.dataset.page==='practice'",timeout=90000);pg.wait_for_timeout(500)
 pg.evaluate('playerQA.setView("staff")')
 for mode,respect in [('flow',False),('systems',False),('systems',True)]:
  pg.evaluate("(m)=>{const e=document.getElementById('engravedMotion');e.value=m;e.dispatchEvent(new Event('change'));}",mode)
  pg.wait_for_function('playerQA.engraving()==="ready" && !document.getElementById("'+('engravedScore' if mode=='flow' else 'engravedVertical')+'").hidden',timeout=90000)
  if mode=='systems':
   pg.evaluate("(v)=>{const e=document.getElementById('scoreRespectLayout');e.checked=v;e.dispatchEvent(new Event('change'));}",respect)
   pg.wait_for_function('playerQA.engraving()==="ready" && !document.getElementById("engravedVertical").hidden',timeout=90000)
  r=pg.evaluate('PulsoEngrave.qaSvg()');print(mode, r['route'],r['count'],r['horizontal'],r['systems'],flush=True)
  classes=[e.get('class') for s in r['pages'] for e in ET.fromstring(s).iter()]
  xml=ET.fromstring(pg.evaluate('w=>playerQA.projection(w)',mode=='systems'))
  if mode=='flow':
   assert r['count']==7 and r['horizontal'] and classes.count('VoltaSegment')==0
   assert not xml.findall('.//repeat') and len(xml.findall('.//bar-style[.="light-light"]'))>=1
   assert [len(m.findall('.//lyric')) for m in xml.findall('.//measure')]==[4]*7
   assert classes.count('Lyrics')==28
   assert [x.text for x in xml.findall('.//measure')[3].findall('.//lyric/text')]==['verse two']*4
  else:
   assert r['count']==5 and r['route']==[0,1,2,0,1,3,4],r
   assert classes.count('VoltaSegment')>=4 and len(xml.findall('.//repeat'))==2 and len(xml.findall('.//ending'))==4
   assert classes.count('Lyrics')==28
  # Each distinct native lyric path should be centred beneath an engraved
  # notehead. Preserve left/right original verse mapping and horizontal scale.
  if mode=='flow':
   distance=pg.evaluate("""()=>{const sel='#engravedImage',rect=e=>e.getBoundingClientRect(),notes=[...document.querySelectorAll(sel+' path.Note')].map(e=>{const r=rect(e);return r.x+r.width/2});return Math.max(...[...document.querySelectorAll(sel+' path.Lyrics')].map(e=>{const r=rect(e);return Math.min(...notes.map(n=>Math.abs(n-r.x-r.width/2)))}));}""")
   print('Maximum lyric centre deviation CSS pixels',distance,flush=True)
   assert distance<8,distance
  print('PASS',mode,respect,'repeat marks / verse order / lyrics',flush=True)
 assert not errors,errors
 b.close()
server.shutdown()
