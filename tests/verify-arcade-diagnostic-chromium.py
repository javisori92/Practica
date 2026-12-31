"""Actual Chromium/CDP multi-contact input, not synthetic PointerEvents.
Two fingers alternate notes with overlap and independent release."""
import sys,tempfile,json
from pathlib import Path
from playwright.sync_api import sync_playwright
url,exe=sys.argv[1:3]
pitches=['C','E','D','F','C','E','D','F']
measures=[''.join(f'<note><pitch><step>{s}</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note>' for s in pitches[i:i+4]) for i in [0,4]]
xml='''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA Dos dedos</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><direction><sound tempo="120"/></direction>'''+measures[0]+'</measure><measure number="2">'+measures[1]+'</measure></part></score-partwise>'
with tempfile.TemporaryDirectory() as d,sync_playwright() as pw:
 f=Path(d)/'exercise.musicxml';f.write_text(xml)
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox'])
 for w,h in [(390,844)]:
  pg=b.new_page(viewport={'width':w,'height':h},has_touch=True,is_mobile=True,service_workers='block');errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
  pg.add_init_script("""window.qa={audio:null,starts:[],contacts:[]};
   for(const name of ['createOscillator','createBufferSource']){const A=window.AudioContext||window.webkitAudioContext,old=A.prototype[name];A.prototype[name]=function(...args){qa.audio=this;const src=old.apply(this,args),start=src.start;src.start=function(...args){qa.starts.push(args[0]);return start.apply(this,args)};return src}}
   for(const type of ['touchstart','touchend','touchcancel'])document.addEventListener(type,e=>{if(e.target.closest?.('#arcadeKeyboard'))qa.contacts.push({type,ids:Array.from(e.changedTouches,t=>t.identifier),total:e.touches.length})},{capture:true,passive:true});
  """)
  pg.goto(url,wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA Dos dedos');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  if pg.locator('#pianoSoundWelcomeKeep').is_visible():pg.locator('#pianoSoundWelcomeKeep').click()
  pg.locator('#homePage [data-page=library]').click();pg.locator('#files').set_input_files(str(f));pg.locator('#scoreMetadataDialog').wait_for(timeout=20000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for();pg.locator('#sheetViewer').evaluate('d=>d.close()');pg.locator('#homeBrand').click();pg.locator('#homeArcade').click();pg.locator('#pieces [data-piece]').filter(has_text='QA Dos dedos').click();pg.locator('#arcadeDiagnosticEnabled').check();pg.locator('#arcadeStart').click();pg.locator('#tuneBegin').click(timeout=45000);pg.locator('#arcadeGame').wait_for();pg.wait_for_function('qa.starts.length>0')
  for attempt in range(3):
   anchor=pg.evaluate('qa.starts[0]+2')
   assert pg.evaluate("'ontouchstart' in window && navigator.maxTouchPoints>0")
   cdp=pg.context.new_cdp_session(pg)
   positions={}
   for m in [60,62,64,65]:
    r=pg.locator(f'#arcadeKeyboard [data-midi="{m}"]').bounding_box();positions[m]={'x':r['x']+r['width']/2,'y':r['y']+r['height']*.85}
   keys=[60,64,62,65,60,64,62,65]
   active={}
   def wait(t):
    pg.evaluate("""t=>new Promise(r=>{const poll=()=>PracticaTiming.outputTime(qa.audio,null,performance.now(),performance.timeOrigin)>=t?r():setTimeout(poll,1);poll()})""",t)
   def dispatch(kind):
    cdp.send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':list(active.values())})
   for i,m in enumerate(keys):
    at=anchor+i*.5; finger=1+i%2
    wait(at);active[finger]={**positions[m],'id':finger,'radiusX':3,'radiusY':3,'force':1}
    dispatch('touchStart')
    assert pg.locator(f'#arcadeKeyboard [data-midi="{m}"]').evaluate("e=>e.classList.contains('is-held')"),(i,m,pg.evaluate('qa.contacts'))
    if i:
     prev=keys[i-1]
     assert pg.locator(f'#arcadeKeyboard [data-midi="{prev}"]').evaluate("e=>e.classList.contains('is-held')"),('first finger released unexpectedly',i)
     wait(at+.055);ended=active.pop(1+(i-1)%2);cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[ended]})
     assert pg.locator(f'#arcadeKeyboard [data-midi="{m}"]').evaluate("e=>e.classList.contains('is-held')"),('second finger lost on first release',i,pg.evaluate('qa.contacts'))
     assert not pg.locator(f'#arcadeKeyboard [data-midi="{prev}"]').evaluate("e=>e.classList.contains('is-held')"),('first key stuck',i,pg.evaluate('qa.contacts'))
   wait(anchor+3.9);active.clear();dispatch('touchEnd')
   pg.locator('#arcadeResult').wait_for(timeout=12000)
   summary=pg.locator('#arcadeSummary').text_content();detail=pg.locator('#arcadePointsBreakdown').text_content();points=int(pg.locator('#arcadeFinalMeter').evaluate('e=>e.value'));contacts=pg.evaluate('qa.contacts')
   assert '8 / 8 notas correctas' in summary and '0 fallos' in summary and '0 pulsaciones extra' in summary and 'Racha 8' in summary,(summary,detail,contacts)
   assert points>9500,(points,summary,detail,contacts)
   assert any(c['type']=='touchstart' and c['total']==2 for c in contacts),contacts
   assert any(c['type']=='touchend' and c['total']==1 for c in contacts),contacts
   assert not errors,errors
   assert pg.locator('#arcadeDiagnosticProgress').text_content().startswith(f'Diagnóstico temporal: {attempt+1}/3')
   assert pg.locator('#arcadeDiagnosticExport').is_enabled()==(attempt==2)
   if attempt<2:
    pg.evaluate('qa.starts=[];qa.contacts=[]')
    pg.locator('#arcadeRetry').click();pg.locator('#tuneBegin').click(timeout=45000);pg.locator('#arcadeGame').wait_for();pg.wait_for_function('qa.starts.length>0')
  with pg.expect_download() as dl:
   pg.locator('#arcadeDiagnosticExport').click()
  data=json.loads(Path(dl.value.path()).read_text())
  assert data['version']==pg.locator('meta[name=application-version]').get_attribute('content') and len(data['attempts'])==3 and len(data['chart']['notes'])==8,data
  assert 'profile' not in data and not data['interrupted']
  for a in data['attempts']:
   assert a['completed'] and a['dropped']==0 and len(a['notes'])==8 and a['result']['correct']==8,a
   assert len([e for e in a['events'] if e['type']=='down' and e['matched'] is not None])==8,a
   assert any(e['type']=='raw' and e['event']=='touchstart' and len(e['active'])==2 for e in a['events']),a
   assert len([e for e in a['events'] if e['type']=='up'])==8,a
   assert a['device']['nativeTouch']
  print('PASS 3/3 true multi-touch attempts exported, eight matches each, raw contact timing and individual releases; no page errors')
  pg.close()
 b.close()
