"""Touch ownership: actual CDP multi-touch + adversarial duplicate native pointer events."""
import sys,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
url,exe=sys.argv[1:3]
notes=''.join(f'<note><pitch><step>{s}</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note>' for s in ['C','E','G','D'])
xml='''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA Bloqueo táctil</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><direction><sound tempo="120"/></direction>'''+notes+'</measure></part></score-partwise>'
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 f=Path(tmp)/'touch.musicxml';f.write_text(xml)
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox','--mute-audio'])
 for w,h in [(414,896),(1024,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},screen={'width':w,'height':h},has_touch=True,is_mobile=True,user_agent='Mozilla/5.0 ('+('iPhone; CPU iPhone OS' if w<500 else 'iPad; CPU OS')+' 18_7 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',service_workers='block');errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.set_default_timeout(30000)
  def hook(route):
   r=route.fetch();js=r.text();key=' function updateRecordHud(points){';assert key in js
   js=js.replace(key," window.qa=()=>({t:current(),notes:game?.states,held:[...presses.entries()].map(([id,p])=>({id,m:p.m})),metrics:game?.metrics()});\n"+key)
   route.fulfill(response=r,body=js)
  pg.route('**/piano-arcade.js*',hook)
  pg.goto(url,wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA Toque');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  if pg.locator('#pianoSoundWelcomeKeep').is_visible():pg.locator('#pianoSoundWelcomeKeep').click()
  pg.locator('#homePage [data-page=library]').click();pg.locator('#files').set_input_files(str(f));pg.locator('#scoreMetadataDialog').wait_for();pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for();pg.locator('#sheetViewer').evaluate('d=>d.close()')
  pg.locator('#homeBrand').click();pg.locator('#homeArcade').click();pg.locator('#pieces [data-piece]').filter(has_text='QA Bloqueo táctil').click();pg.locator('#arcadeDialog').wait_for();pg.locator('#arcadeStart').click();pg.locator('#tuneBegin').click(timeout=45000);pg.locator('#arcadeGame').wait_for();pg.wait_for_function('qa()?.notes?.length===4')
  cdp=pg.context.new_cdp_session(pg)
  def key(m,id):
   r=pg.locator(f'#arcadeKeyboard [data-midi="{m}"]').bounding_box();return {'x':r['x']+r['width']/2,'y':r['y']+r['height']*.85,'id':id,'radiusX':3,'radiusY':3,'force':1}
  def event(t,points):cdp.send('Input.dispatchTouchEvent',{'type':t,'touchPoints':points})
  def wait(t):pg.evaluate('t=>new Promise(r=>{const poll=()=>qa().t>=t?r():setTimeout(poll,1);poll()})',t)
  n=pg.evaluate('qa().notes');first=key(n[0]['midi'],1);second=key(n[1]['midi'],2);neighbor=key(n[2]['midi'],1)
  wait(n[0]['at']);event('touchStart',[first]);wait(n[0]['at']+.11);event('touchMove',[neighbor]);
  assert pg.evaluate('qa().held.map(p=>p.m)')==[n[0]['midi']],pg.evaluate('qa()')
  # A second native pointer event at the displaced
  # coordinates must not add an attack nor affect the held original key.
  pg.evaluate('''p=>{const target=document.elementFromPoint(p.x,p.y);target.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,pointerType:'touch',pointerId:91,button:0,buttons:1,clientX:p.x,clientY:p.y}));target.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerType:'touch',pointerId:91,button:0,clientX:p.x,clientY:p.y}));}''',neighbor)
  assert pg.evaluate('qa().held.map(p=>p.m)')==[n[0]['midi']],pg.evaluate('qa()')
  assert pg.evaluate('qa().metrics.extra')==0
  wait(n[1]['at']);event('touchStart',[neighbor,second]);assert sorted(pg.evaluate('qa().held.map(p=>p.m)'))==sorted([n[0]['midi'],n[1]['midi']]),pg.evaluate('qa()')
  wait(n[1]['at']+.06);event('touchEnd',[neighbor]);assert pg.evaluate('qa().held.map(p=>p.m)')==[n[1]['midi']],pg.evaluate('qa()')
  wait(n[2]['at']-.06);event('touchEnd',[])
  for i in [2,3]:
   p=key(n[i]['midi'],i+1);wait(n[i]['at']);event('touchStart',[p]);wait(n[i]['at']+.42);event('touchEnd',[])
  pg.locator('#arcadeResult').wait_for(timeout=10000);pg.wait_for_function("document.querySelector('#arcadeSummary').textContent.includes('notas correctas')");summary=pg.locator('#arcadeSummary').text_content();points=pg.locator('#arcadeFinalMeter').evaluate('e=>e.value')
  assert '4 / 4 notas correctas' in summary and '0 fallos' in summary and '0 pulsaciones extra' in summary and 'Racha 4' in summary,(summary,points)
  assert points>9500 and not errors,(points,errors)
  print(f'PASS {w}x{h}: {summary}; {points} pts; original key held across slide, overlapping second touch and duplicate native pointer',flush=True)
  pg.close()
 b.close()
