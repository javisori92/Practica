from playwright.sync_api import sync_playwright
from pathlib import Path
import tempfile,sys
xml='''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA repetición</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'''
for i,pitch in enumerate('CDEF'):
 attrs='<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes><direction><sound tempo="240"/></direction>' if i==0 else ''
 start='<barline location="left"><repeat direction="forward"/></barline>' if i==0 else ''
 stop='<barline location="right"><repeat direction="backward"/></barline>' if i==1 else ''
 lyric='<lyric number="1"><text>la</text></lyric><lyric number="2"><text>le</text></lyric>' if i in (0,1) else ''
 xml+=f'<measure number="{i+1}">'+attrs+start+f'<note><pitch><step>{pitch}</step><octave>5</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type><staff>1</staff>{lyric}</note><backup><duration>4</duration></backup><note><pitch><step>C</step><octave>3</octave></pitch><duration>4</duration><voice>2</voice><type>whole</type><staff>2</staff></note>'+stop+'</measure>'
xml+='</part></score-partwise>'
fixture=Path(tempfile.gettempdir())/'qa-nav-repeat.musicxml';fixture.write_text(xml)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[2],args=['--no-sandbox','--mute-audio'])
 for w,h in [(390,844),(1366,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},has_touch=w<1300,is_mobile=w<1300,service_workers='block');pg.set_default_timeout(30000);errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
  def hook(route):
   r=route.fetch();html=r.text();marker='})();\n</script>\n<script src="install-app.js'
   probe="""window.__navQA=()=>({piece:piece?.id,route:piece?.navigation?.route?.visits?.map(v=>v.index),end:piece?.notation?.end,beats:notes?.map(n=>n.beat),pitches:notes?.map(n=>n.midi),lyrics:notes?.map(n=>n.lyrics?.map(l=>l.text)),beat:timeBeat,part,view,step:session?.step,actual:session?.actual?.length,flow:flowMode,page,result:recent&&{performed:recent.performed,count:recent.detailNotes.length,total:recent.result.total,complete:recent.complete},target:session?.groups?.length});"""
   assert marker in html;route.fulfill(response=r,body=html.replace(marker,probe+marker))
  pg.route(lambda url:url.rstrip('/')==sys.argv[1].rstrip('/'),hook)
  pg.goto(sys.argv[1],wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA nav');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click();pg.wait_for_function('!!window.PulsoEngrave')
  pg.locator('[data-page="library"]').click();pg.locator('#files').set_input_files(str(fixture));pg.locator('#scoreMetadataDialog').wait_for(timeout=60000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer img').first.wait_for(timeout=60000)
  pg.locator('#sheetListen').click();pg.locator('#playerPlay').wait_for(timeout=60000)
  pg.wait_for_function('__navQA().route?.length===6',timeout=60000)
  s=pg.evaluate('__navQA()');print('MODEL',w,h,s,flush=True);assert s['route']==[0,1,0,1,2,3] and s['end']==24
  # The unfolded horizontal view contains six measures; the written systems
  # show four and the cursor returns to the original first measure.
  def seek(v):
   pg.evaluate("""v=>{const e=document.getElementById('playerSeek');e.value=String(v);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));}""",v)
  pg.evaluate("""()=>{const e=document.getElementById('engravedMotion');e.value='flow';e.dispatchEvent(new Event('change'))}""")
  pg.locator('#engravedImage svg').first.wait_for(timeout=60000);seek(400);pg.wait_for_timeout(300);badge=pg.locator('#engravedMeasureBadge').inner_text();print('FLOW',badge,flush=True);assert '/ 6' in badge
  pg.evaluate("""()=>{const e=document.getElementById('engravedMotion');e.value='systems';e.dispatchEvent(new Event('change'))}""")
  pg.locator('#engravedVertical svg').first.wait_for(timeout=60000);seek(400);pg.wait_for_timeout(300)
  sy=pg.locator('#engravedVertical .engraved-vsystem');assert sy.last.get_attribute('data-last-measure')=='3'
  pg.locator('#engravedVertical .vertical-cursor').wait_for();print('SYSTEMS',pg.locator('#engravedVertical .vertical-cursor').evaluate("n=>n.parentElement.dataset.firstMeasure"),flush=True)
  stored=pg.evaluate("""async()=>{const a=JSON.parse(localStorage.getItem('pulso.v1.pieces'))[0];const o=await PulsoEngrave.original(a.id);return {end:a.notation.end,repeat:new TextDecoder().decode(o.bytes).includes('direction="backward"')}}""")
  assert stored=={'end':16,'repeat':True},stored
  assert not errs,errs;print('PASS native navigation original intact',w,h,flush=True)
  if w>1000:
   pg.evaluate("()=>document.querySelector('#navHome').click()")
   pg.locator('#newLesson').click();pg.locator('#pieces [data-piece],#libraryListRows [data-piece]').filter(has_text='QA repetición').first.click();pg.wait_for_function('__navQA().route?.length===6')
   pg.locator('#recitalInput').select_option('touch');option=next(x for x in pg.locator('#track option').all() if 'derecha' in x.inner_text().lower());pg.locator('#track').select_option(option.get_attribute('value'));pg.locator('[data-pract-mode="notes"]').click();pg.locator('[data-view="roll"]').first.click(force=True)
   if pg.locator('#accompChoice').is_visible():pg.locator('#accompChoice').set_checked(False)
   pg.locator('#setupStart').click();pg.locator('#scoreIntroStart').click();pg.wait_for_function('__navQA().actual===0');
   for i,n in enumerate([72,74,72,74,76,77]):
    pg.locator(f'#keyboard button[data-midi="{n}"]').click();pg.wait_for_function(f'__navQA().step==={i+1}||__navQA().page==="results"')
   pg.wait_for_function('__navQA().page==="results"',timeout=20000);result=pg.evaluate('__navQA().result');assert result['complete'] and result['performed']==result['count']==6,result;print('PASS repeated Solo notas scoring',result,flush=True)
   pg.evaluate("()=>document.querySelector('#navHome').click()")
   pg.locator('#homePage [data-flow="recital"]').first.click();pg.locator('#pieces [data-piece],#libraryListRows [data-piece]').filter(has_text='QA repetición').first.click();pg.wait_for_function('__navQA().route?.length===6');assert pg.evaluate('__navQA().end')==24;print('PASS recital timeline',flush=True)
   pg.evaluate("()=>document.querySelector('#navHome').click()")
   pg.locator('#homeArcade').click();pg.locator('#pieces [data-piece],#libraryListRows [data-piece]').filter(has_text='QA repetición').first.click();pg.locator('#arcadeDialog').wait_for(timeout=40000);assert '6 notas' in pg.locator('#arcadeDetails').inner_text();print('PASS Arcade chart unfolded',flush=True)
  assert not errs,errs;pg.close()
 b.close()
