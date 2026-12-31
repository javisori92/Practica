"""Synthetic polyphonic score; real file import, one-finger CDP input and tail scheduling."""
import sys,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
url,exe=sys.argv[1:3]
def note(p,d,v,t):return f'<note><pitch><step>{p}</step><octave>4</octave></pitch><duration>{d}</duration><voice>{v}</voice><type>{t}</type></note>'
def rest(d,v,t):return f'<note><rest/><duration>{d}</duration><voice>{v}</voice><type>{t}</type></note>'
xml='''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA Monofonía</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><direction><sound tempo="120"/></direction>'''+note('C',4,1,'whole')+'<backup><duration>4</duration></backup>'+rest(1,2,'quarter')+note('E',3,2,'half')+'<backup><duration>4</duration></backup>'+rest(2,3,'half')+note('G',2,3,'half')+'</measure><measure number="2">'+note('C',4,1,'whole')+'</measure></part></score-partwise>'
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 f=Path(tmp)/'exercise.musicxml';f.write_text(xml)
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox','--mute-audio'])
 for w,h in [(390,844),(1024,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},has_touch=True,is_mobile=True,service_workers='block');errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.set_default_timeout(30000)
  pg.add_init_script("""window.qa={audio:null,starts:[]};for(const name of ['createOscillator','createBufferSource']){const A=window.AudioContext||window.webkitAudioContext,old=A.prototype[name];A.prototype[name]=function(...args){qa.audio=this;const src=old.apply(this,args),start=src.start;src.start=function(...args){qa.starts.push(args[0]);return start.apply(this,args)};return src}}""")
  def hook(route):
   r=route.fetch();html=r.text();key='prepareVolume:(a,c,queue)=>{';assert key in html
   route.fulfill(response=r,body=html.replace(key,key+"window.qa.chart={code:c.code,previous:c.previousMonoCode,notes:c.notes,duration:c.duration,tails:queue.filter(e=>e.note.arcadeContinuation).map(e=>({on:e.on,end:e.end,age:e.arcadeContinuationAge}))};"))
  pg.route(lambda u:u.rstrip('/')==url.rstrip('/'),hook)
  pg.goto(url,wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA Monofonía');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  if pg.locator('#pianoSoundWelcomeKeep').is_visible():pg.locator('#pianoSoundWelcomeKeep').click()
  pg.locator('#homePage [data-page=library]').click();pg.locator('#files').set_input_files(str(f));pg.locator('#scoreMetadataDialog').wait_for();pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for();pg.locator('#sheetViewer').evaluate('d=>d.close()');pg.locator('#homeBrand').click();pg.locator('#homeArcade').click();pg.locator('#pieces [data-piece]').filter(has_text='QA Monofonía').click();pg.locator('#arcadeStart').click();pg.locator('#tuneBegin').click(timeout=45000);pg.locator('#arcadeGame').wait_for();pg.wait_for_function('qa.chart && qa.starts.length>0')
  chart=pg.evaluate('qa.chart');assert chart['code'].startswith('AR11-') and chart['previous'].startswith('AR10-')
  notes=chart['notes'];assert len(notes)==4 and len(chart['tails'])==2,chart
  assert all(n['end']<=notes[i+1]['at']+1e-8 for i,n in enumerate(notes[:-1])),chart
  assert all(t['end']>t['on'] and t['age']>0 for t in chart['tails']),chart
  anchor=pg.evaluate('qa.starts[0]+2');cdp=pg.context.new_cdp_session(pg)
  def wait(t):pg.evaluate("""t=>new Promise(r=>{const poll=()=>PracticaTiming.outputTime(qa.audio,null,performance.now(),performance.timeOrigin)>=t?r():setTimeout(poll,1);poll()})""",t)
  for n in notes:
   r=pg.locator(f'#arcadeKeyboard [data-midi="{n["midi"]}"]').bounding_box();point={'x':r['x']+r['width']/2,'y':r['y']+r['height']*.85,'id':1,'radiusX':3,'radiusY':3,'force':1}
   wait(anchor+n['at']);cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[point]})
   wait(anchor+n['at']+n['targetDuration']*.85);cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
  pg.locator('#arcadeResult').wait_for(timeout=15000)
  pg.wait_for_function("document.querySelector('#arcadeSummary').textContent.includes('notas correctas')");summary=pg.locator('#arcadeSummary').text_content();points=int(pg.locator('#arcadeFinalMeter').evaluate('e=>e.value'));assert '4 / 4 notas correctas' in summary and '0 fallos' in summary and '0 pulsaciones extra' in summary,(summary,points,chart)
  assert points>9500,(summary,points);assert not errors,errors
  print(f'PASS {w}x{h}: {summary}; {points} pts; original tails scheduled, one contact at a time',flush=True)
  pg.close()
 b.close()
