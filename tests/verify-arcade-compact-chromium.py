"""Actual file import and Arcade mode selection, separate records, 12 white keys."""
import sys,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
url,exe=sys.argv[1:3]
pitches=[('C',4),('E',4),('G',4),('C',5),('F',5),('A',5),('C',6),('C',5)]
measures=[''.join(f'<note><pitch><step>{s}</step><octave>{o}</octave></pitch><duration>1</duration><type>quarter</type></note>' for s,o in pitches[i:i+4]) for i in [0,4]]
xml='''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA Compacto real</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><direction><sound tempo="120"/></direction>'''+measures[0]+'</measure><measure number="2">'+measures[1]+'</measure></part></score-partwise>'
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 f=Path(tmp)/'compact.musicxml';f.write_text(xml)
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox','--mute-audio'])
 for w,h,is_phone in [(414,848,True),(390,844,True),(1024,768,False)]:
  ua='Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1' if is_phone else 'Mozilla/5.0 (iPad; CPU OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'
  pg=b.new_page(viewport={'width':w,'height':h},screen={'width':w,'height':h},has_touch=True,is_mobile=True,user_agent=ua,service_workers='block');errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.set_default_timeout(30000)
  pg.add_init_script("""window.qa={audio:null,starts:[],keyPitches:[]};for(const name of ['createOscillator','createBufferSource']){const A=window.AudioContext||window.webkitAudioContext,old=A.prototype[name];A.prototype[name]=function(...args){qa.audio=this;const src=old.apply(this,args),start=src.start;src.start=function(...args){qa.starts.push(args[0]);return start.apply(this,args)};return src}}""")
  def hook(route):
   r=route.fetch();html=r.text();key='prepareVolume:(a,c,queue)=>{';assert key in html
   marker='})();\n</script>\n<script src="install-app.js'
   probe="""window.qaSeed=()=>{const p=pieces.find(p=>p.title==='QA Compacto real'),full=arcadeChart(p),compact=PracticaArcade.compactChart(full);const prefs=instrumentPrefs('piano');prefs.arcadeRecords=[{code:full.code,title:p.title,points:7654,best:4,when:1},{code:compact.code,title:p.title,points:4321,best:3,when:2}];userStore.setPrefs(currentUser.id,'piano',prefs);return {full:full.code,compact:compact.code};};"""
   route.fulfill(response=r,body=html.replace(marker,probe+marker).replace('sound:(m,t,d,k,id,e)=>{const n=e?.note;',"sound:(m,t,d,k,id,e)=>{if(k==='key'&&id!=null)window.qa.keyPitches.push(m);const n=e?.note;").replace(key,key+"window.qa.chart={code:c.code,variant:c.variant,notes:c.notes,duration:c.duration,auto:c.autoMelody?.length||0,folded:c.foldedCount||0,register:c.register,queue:queue.map(e=>({on:e.on,midi:e.note.midi}))};"))
  pg.route(lambda u:u.rstrip('/')==url.rstrip('/'),hook)
  pg.goto(url,wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA Compacto');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  if pg.locator('#pianoSoundWelcomeKeep').is_visible():pg.locator('#pianoSoundWelcomeKeep').click()
  pg.locator('#homePage [data-page=library]').click();pg.locator('#files').set_input_files(str(f));pg.locator('#scoreMetadataDialog').wait_for();pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for();pg.locator('#sheetViewer').evaluate('d=>d.close()')
  codes=pg.evaluate('qaSeed()');pg.locator('#homeBrand').click();pg.locator('#homeArcade').click()
  card=pg.locator('#pieces [data-piece]').filter(has_text='QA Compacto real');card.wait_for()
  cardtext=card.inner_text().replace('.','')
  assert '7654' in cardtext,cardtext
  assert ('4321' in cardtext)==is_phone,cardtext
  card.click();pg.locator('#arcadeDialog').wait_for();choice=pg.locator('#arcadeRegisterMode');ranks=pg.locator('#arcadeRanks')
  if is_phone:
   assert choice.is_visible() and choice.input_value()=='compact';assert '8 notas para tocar · 2 recolocadas' in pg.locator('#arcadeCompactHint').inner_text()
   assert '4321' in ranks.inner_text().replace('.','') and '7654' not in ranks.inner_text().replace('.','')
   choice.select_option('full');assert '7654' in ranks.inner_text().replace('.','') and '4321' not in ranks.inner_text().replace('.','')
   if w==390:assert pg.locator('#arcadeStart').is_disabled()
   choice.select_option('compact');assert pg.locator('#arcadeStart').is_enabled()
  else:
   assert choice.is_hidden() and '7654' in ranks.inner_text().replace('.','')
  pg.locator('#arcadeStart').click();pg.locator('#arcadeGame').wait_for();pg.wait_for_function('qa.chart && qa.starts.length>0')
  chart=pg.evaluate('qa.chart')
  assert chart['code']==codes['compact' if is_phone else 'full'],chart
  assert pg.locator('#arcadeKeyboard .white').count()==(12 if is_phone else 15)
  assert len(chart['notes'])==8 and chart['auto']==0 and chart['folded']==(2 if is_phone else 0),chart
  assert len(chart['queue'])==0,chart
  anchor=pg.evaluate('qa.starts[0]+2');cdp=pg.context.new_cdp_session(pg)
  def wait(t):pg.evaluate("""t=>new Promise(r=>{const poll=()=>PracticaTiming.outputTime(qa.audio,null,performance.now(),performance.timeOrigin)>=t?r():setTimeout(poll,1);poll()})""",t)
  for n in chart['notes']:
   r=pg.locator(f'#arcadeKeyboard [data-midi="{n["midi"]}"]').bounding_box();point={'x':r['x']+r['width']/2,'y':r['y']+r['height']*.85,'id':1,'radiusX':3,'radiusY':3,'force':1}
   wait(anchor+n['at']);cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[point]})
   wait(anchor+n['at']+n['targetDuration']*.85);cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
  pg.locator('#arcadeResult').wait_for(timeout=15000);pg.wait_for_function("document.querySelector('#arcadeSummary').textContent.includes('notas correctas')")
  summary=pg.locator('#arcadeSummary').text_content();points=int(pg.locator('#arcadeFinalMeter').evaluate('e=>e.value'));count=len(chart['notes'])
  assert f'{count} / {count} notas correctas' in summary and '0 fallos' in summary and '0 pulsaciones extra' in summary,(summary,points,chart)
  assert points>9500,(summary,points)
  assert pg.evaluate('qa.keyPitches')==[n.get('soundingMidi',n['midi']) for n in chart['notes']],(pg.evaluate('qa.keyPitches'),chart)
  records=pg.evaluate("""()=>{const state=JSON.parse(localStorage.getItem('pulso.users.v1'));return state.profiles[0].data.prefs.piano.arcadeRecords}""")
  assert next(x for x in records if x['code']==codes['full'])['points']==(7654 if is_phone else points),records
  assert next(x for x in records if x['code']==codes['compact'])['points']==(points if is_phone else 4321),records
  assert not errors,errors
  print(f'PASS {w}x{h}: {"compact" if is_phone else "full"}, {summary}; {points} pts, original sounding pitches, independent ranks',flush=True)
  pg.close()
 b.close()
