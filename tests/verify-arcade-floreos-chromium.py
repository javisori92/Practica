"""Real import and CDP touch: assisted ornament is gated by held key, not backing."""
import sys,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
url,exe=sys.argv[1:3]
def note(p,d,t):return f'<note><pitch><step>{p}</step><octave>4</octave></pitch><duration>{d}</duration><type>{t}</type></note>'
def turn(a,b):return note(a,1,'16th')+note(b,1,'16th')+note(a,6,'quarter')
m1=turn('C','D')+turn('E','F')
m2=turn('G','A')+note('D',4,'quarter')+note('E',4,'quarter')
xml='''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA floreos reales</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><direction><sound tempo="150"/></direction>'''+m1+'</measure><measure number="2">'+m2+'</measure></part></score-partwise>'
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 f=Path(tmp)/'ornament.musicxml';f.write_text(xml)
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox','--mute-audio'])
 for w,h in [(390,844),(1024,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},has_touch=True,is_mobile=True,service_workers='block');errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.set_default_timeout(30000)
  pg.add_init_script("""window.qa={audio:null,starts:[],ornaments:[],cancel:[]};for(const name of ['createOscillator','createBufferSource']){const A=window.AudioContext||window.webkitAudioContext,old=A.prototype[name];A.prototype[name]=function(...args){qa.audio=this;const src=old.apply(this,args),start=src.start;src.start=function(...args){qa.starts.push(args[0]);return start.apply(this,args)};return src}}""")
  def hook(route):
   r=route.fetch();html=r.text();key='prepareVolume:(a,c,queue)=>{';assert key in html
   sound="sound:(m,t,d,k,id,e)=>{const n=e?.note;"
   release="release:releaseTone,stopSound:silence,plan:PulsoPlayback.plan,outputTime:"
   assert sound in html and release in html
   html=html.replace(key,key+"window.qa.chart={notes:c.notes,duration:c.duration,count:c.ornamentCount,queue:queue.length};")
   html=html.replace(sound,"sound:(m,t,d,k,id,e)=>{if(k==='key'&&id===null&&e)window.qa.ornaments.push({m,t,d,on:e.on,legatoIn:e.legatoIn,legatoOut:e.legatoOut,autoLegato:e.autoLegato});const n=e?.note;")
   html=html.replace(release,"release:releaseTone,stopSound:nodes=>{if(nodes?.length)window.qa.cancel.push({length:nodes.length,time:window.qa.audio.currentTime});silence(nodes)},plan:PulsoPlayback.plan,outputTime:")
   route.fulfill(response=r,body=html)
  pg.route(lambda u:u.rstrip('/')==url.rstrip('/'),hook)
  pg.goto(url,wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA floreos');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  if pg.locator('#pianoSoundWelcomeKeep').is_visible():pg.locator('#pianoSoundWelcomeKeep').click()
  pg.locator('#homePage [data-page=library]').click();pg.locator('#files').set_input_files(str(f));pg.locator('#scoreMetadataDialog').wait_for();pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for();pg.locator('#sheetViewer').evaluate('d=>d.close()');pg.locator('#homeBrand').click();pg.locator('#homeArcade').click();pg.locator('#pieces [data-piece]').filter(has_text='QA floreos reales').click();pg.locator('#arcadeStart').click();pg.locator('#tuneBegin').click(timeout=45000);pg.locator('#arcadeGame').wait_for();pg.wait_for_function('qa.chart && qa.starts.length>0')
  chart=pg.evaluate('qa.chart');assert chart['count']==3 and chart['queue']==0 and len(chart['notes'])==5,chart
  assert pg.evaluate('qa.ornaments.length')==0
  anchor=pg.evaluate('qa.starts[0]+1.6');cdp=pg.context.new_cdp_session(pg)
  def wait(t):pg.evaluate("""t=>new Promise(r=>{const poll=()=>PracticaTiming.outputTime(qa.audio,null,performance.now(),performance.timeOrigin)>=t?r():setTimeout(poll,1);poll()})""",t)
  def play(n,hold,lead=0):
   r=pg.locator(f'#arcadeKeyboard [data-midi="{n["midi"]}"]').bounding_box();point={'x':r['x']+r['width']/2,'y':r['y']+r['height']*.85,'id':1,'radiusX':3,'radiusY':3,'force':1}
   wait(anchor+n['at']-lead);cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[point]})
   wait(anchor+n['at']+hold);cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
  play(chart['notes'][0],chart['notes'][0]['targetDuration']*.90)
  assert len(pg.evaluate('qa.ornaments'))==3,(pg.evaluate('qa.ornaments'),chart,pg.evaluate('qa.starts.slice(0,8)'),pg.locator('#arcadeFeedback').text_content(),errors)
  joined=pg.evaluate('qa.ornaments')
  assert all(e['autoLegato'] for e in joined),joined
  assert [e['legatoOut'] for e in joined]==[True,True,False],joined
  assert [e['legatoIn'] for e in joined]==[False,True,True],joined
  assert all(joined[i]['t']+joined[i]['d']>=joined[i+1]['t']-.001 for i in [0,1]),joined
  # Skip the second ornament. No automatic start despite the score reaching it.
  wait(anchor+chart['notes'][2]['at']-.06);assert len(pg.evaluate('qa.ornaments'))==3,(pg.evaluate('qa.ornaments'),chart,pg.evaluate('qa.starts.slice(0,8)'),pg.locator('#arcadeFeedback').text_content(),errors)
  play(chart['notes'][2],.025,.045)
  data=pg.evaluate('({events:qa.ornaments,canceled:qa.cancel})');assert len(data['events'])==6,data
  assert data['canceled'][-1]['length']==3 and data['canceled'][-1]['time']<data['events'][4]['t'],data
  for n in chart['notes'][3:]:play(n,n['targetDuration']*.85)
  pg.locator('#arcadeResult').wait_for(timeout=15000);pg.wait_for_function("document.querySelector('#arcadeSummary').textContent.includes('notas correctas')")
  summary=pg.locator('#arcadeSummary').text_content();assert '3 / 5 notas correctas' in summary and '2 fallos' in summary,summary
  assert not errors,errors
  print(f'PASS {w}x{h}: grouped three original attacks, missed ornament silent, release cancels remaining scheduled sound, {summary}',flush=True)
  pg.close()
 b.close()
