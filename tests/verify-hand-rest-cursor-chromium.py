"""One-hand staff exercise from synthetic isolated notes, not a protected work."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import tempfile,sys
xml='''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA silencios manos</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'''
def note(pitch,staff):
 step,octave=pitch
 return f'<note><pitch><step>{step}</step><octave>{octave}</octave></pitch><duration>4</duration><voice>{staff}</voice><type>whole</type><staff>{staff}</staff></note>'
def rest(staff):return f'<note><rest measure="yes"/><duration>4</duration><voice>{staff}</voice><staff>{staff}</staff></note>'
# Right: leading rest, attack at 4, rest at 8, attack at 12, 4-measure coda.
# Left: notes in 0, 8, 16,20,24,28; rest in 4,12. Separate pitches.
for i in range(8):
 attrs='<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes><direction><sound tempo="120"/></direction>' if i==0 else ''
 if i==4:attrs+='<direction><sound tempo="150"/></direction>'
 xml+=f'<measure number="{i+1}">'+attrs+(note(('C' if i==1 else 'D',5),1) if i in (1,3) else rest(1))+'<backup><duration>4</duration></backup>'+(note(('C',3),2) if i in (0,2,4,5,6,7) else rest(2))+'</measure>'
fixture=Path(tempfile.gettempdir())/'qa-hand-rest.musicxml';fixture.write_text(xml+'</part></score-partwise>')
def test_page(b,w,h):
 pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1300,is_mobile=w<1300,service_workers='block')
 pg.set_default_timeout(12000);errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
 def hook(route):
  r=route.fetch();html=r.text();marker='})();\n</script>\n<script src="install-app.js'
  probe="""window.__restQA=()=>({page,view,beat:timeBeat,flow:flowMode,step:session?.step,actual:session?.actual.map(n=>n.midi),pending:session?.pending,hand:session?.handStaff,tail:session?.staffTail,end:session?.end,moving:session?.staffRestMoving,badge:document.querySelector('#engravedMeasureBadge').innerText,notes:notes.map(n=>[n.midi,n.beat,n.duration]),dt:session?audibleNow()-session.start:null,result:recent&&{performed:recent.performed,complete:recent.complete,total:recent.result.total,count:recent.detailNotes.length}});"""
  assert marker in html
  route.fulfill(response=r,body=html.replace(marker,probe+marker))
 pg.route(lambda u:u.rstrip('/')==sys.argv[1].rstrip('/'),hook)
 pg.goto(sys.argv[1],wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA manos');pg.locator('select[name=instrument]').select_option('piano')
 with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
 pg.locator('[data-page="library"]').click();pg.locator('#files').set_input_files(str(fixture));pg.locator('#scoreMetadataDialog').wait_for(state='visible',timeout=20000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(state='visible')
 pg.evaluate("()=>document.querySelector('#sheetViewer').close()");pg.evaluate("()=>document.querySelector('#navHome').click()")
 return pg,errors
def open_mode(pg,flow,mode,hand,view='staff',acc=False):
 if flow=='lesson':pg.locator('#newLesson').click()
 else:pg.locator('#homePage [data-flow="recital"]').first.click()
 pg.locator('#pieces [data-piece],#libraryListRows [data-piece]').filter(has_text='QA silencios manos').first.click()
 pg.locator('#recitalInput').select_option('touch')
 options=pg.locator('#track option').all()
 option=next(x for x in options if ('derecha' if hand=='right' else 'izquierda') in x.inner_text().lower())
 pg.locator('#track').select_option(option.get_attribute('value'))
 if flow=='lesson':pg.locator(f'[data-pract-mode="{mode}"]').click()
 pg.locator(f'[data-view="{view}"]').first.click(force=True)
 if pg.locator('#accompChoice').is_visible():pg.locator('#accompChoice').set_checked(acc)
 if view=='staff':pg.locator('#engravedImage svg,#engravedVertical svg').first.wait_for(timeout=40000)
 pg.locator('#setupStart').click();pg.locator('#scoreIntroStart').click();pg.wait_for_function('__restQA().actual&&!__restQA().pending')
 print('START',flow,mode,hand,acc,pg.evaluate('__restQA()'),flush=True)
def tap(pg,m):pg.locator(f'#keyboard button[data-midi="{m}"]').click()
def leave(pg):
 if pg.locator('#exitFocus').is_visible():
  pg.locator('#exitFocus').click()
  if pg.locator('#sessionConfirm').count() and pg.locator('#sessionConfirm').is_visible():pg.locator('#sessionConfirmApply').click()
 pg.evaluate("()=>document.querySelector('#navHome').click()")
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[2],args=['--no-sandbox','--mute-audio'])
 for w,h in [(390,844),(1366,768)]:
  pg,errs=test_page(b,w,h)
  open_mode(pg,'lesson','notes','right')
  s=pg.evaluate('__restQA()');assert s['hand']['end']==32 and s['moving'] and s['step']==0,s
  pg.wait_for_function('__restQA().beat>1&&__restQA().beat<4')
  tap(pg,72);assert pg.evaluate('__restQA().actual.length')==0
  pg.wait_for_function('__restQA().beat>=4&&!__restQA().moving')
  tap(pg,72);pg.wait_for_function('__restQA().step===1')
  pg.wait_for_function('__restQA().beat>7&&__restQA().beat<10')
  pg.locator('#studioView').click();pg.wait_for_function('__restQA().view==="roll"');assert pg.evaluate('__restQA().step')==1
  pg.locator('#studioView').click();pg.wait_for_function('__restQA().view==="staff"');assert pg.evaluate('__restQA().step')==1
  tap(pg,74);assert pg.evaluate('__restQA().actual.length')==1
  pg.wait_for_function('__restQA().beat>=12&&!__restQA().moving')
  tap(pg,74);pg.wait_for_function('__restQA().step===2&&!!__restQA().tail')
  pg.wait_for_function('__restQA().beat>20&&!!__restQA().tail')
  assert pg.evaluate('__restQA().actual')==[72,74]
  badge=pg.evaluate('__restQA().badge');assert 'Compás 6' in badge or 'Compás 7' in badge or 'Compás 8' in badge,badge;print('TAIL SCORE',badge,flush=True)
  pg.wait_for_function('__restQA().page==="results"',timeout=15000)
  r=pg.evaluate('__restQA().result');assert r['complete'] and r['performed']==r['count']==2 and r['total']==100,r
  print('PASS right notes leading/internal/4 measure tail',w,h,r,flush=True)
  leave(pg)
  # Left-hand internal silence with optional accompaniment: only selected
  # hand may advance the detector; the cursor traverses the actual gap.
  open_mode(pg,'lesson','notes','left',acc=True)
  tap(pg,48);pg.wait_for_function('__restQA().step===1')
  pg.wait_for_function('__restQA().beat>5&&__restQA().beat<8');assert pg.evaluate('__restQA().actual')==[48]
  pg.wait_for_function('__restQA().beat>=8&&!__restQA().moving')
  tap(pg,48);pg.wait_for_function('__restQA().step===2')
  print('PASS left notes accompanying hand + internal gap',w,h,flush=True)
  leave(pg)
  # Existing timed scoring uses selected notes only, score cursor follows
  # original/chosen clock through both silent intervals and full coda.
  for flow,mode in [('lesson','rhythm'),('lesson','pulse'),('recital','pulse')]:
   open_mode(pg,flow,mode,'right')
   pg.wait_for_function('__restQA().beat>2&&__restQA().beat<4',timeout=12000)
   pg.wait_for_function('__restQA().beat>=4');tap(pg,72)
   pg.wait_for_function('__restQA().beat>=12');tap(pg,74)
   pg.wait_for_function('__restQA().beat>20&&__restQA().beat<32')
   s=pg.evaluate('__restQA()');assert s['actual']==[72,74] and s['hand']['end']==32,s
   pg.wait_for_function('__restQA().page==="results"',timeout=15000)
   r=pg.evaluate('__restQA().result');assert r['complete'] and r['performed']==r['count']==2,r
   print('PASS timed full staff',w,h,flow,mode,r,flush=True);leave(pg)
  open_mode(pg,'lesson','notes','right',view='roll')
  s=pg.evaluate('__restQA()');assert s['hand'] is None and s['beat']>=4,s
  tap(pg,72);pg.wait_for_function('__restQA().step===1')
  tap(pg,74);pg.wait_for_function('__restQA().step===2')
  pg.wait_for_function('__restQA().page==="results"',timeout=10000)
  r=pg.evaluate('__restQA().result');assert r['complete'] and r['performed']==r['count']==2
  print('PASS Barras existing immediate note flow',w,h,r,flush=True)
  assert not errs,errs;pg.close()
 b.close()
