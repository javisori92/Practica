"""Exercise the real continuous reader with an original synthetic pickup,
repeated passage, uneven durations and rests. No external musical source."""
from playwright.sync_api import sync_playwright
import sys

attrs='<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
def note(step,octave,d,staff):
 return f'<note><pitch><step>{step}</step><octave>{octave}</octave></pitch><duration>{d}</duration><voice>{staff}</voice><type>{ {1:"16th",2:"eighth",4:"quarter",8:"half",16:"whole"}[d]}</type><staff>{staff}</staff></note>'
def fixture():
 x='<score-partwise version="4.0"><work><work-title>QA movimiento continuo</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'
 x+='<measure number="0" implicit="yes">'+attrs+'<direction><sound tempo="120"/></direction>'+note('C',5,4,1)+'<backup><duration>4</duration></backup>'+note('C',3,4,2)+'</measure>'
 for i in range(1,7):
  x+=f'<measure number="{i}">'+('<barline location="left"><repeat direction="forward"/></barline>' if i==1 else '')
  x+=note('D',5,16,1) if i%2 else note('E',5,2,1)+note('F',5,2,1)+note('A',5,4,1)+note('G',5,8,1)
  x+='<backup><duration>16</duration></backup>'+''.join(note('G',3,4,2) for _ in range(4))
  x+=('<barline location="right"><repeat direction="backward"/></barline>' if i==2 else '')+'</measure>'
 return x+'</part></score-partwise>'
probe='''window.__smoothBeat=()=>latest.beat;window.__smoothQA=()=>{if(!state||!isFlow())return null;const p=$('engravedPaper'),c=$('engravedCursor'),o=$('engravedScore'),end=state.measures.at(-1).end,columns=state.measures.flatMap(m=>(readingCursorNeighbors(m,true).anchors||m.xAnchors).map(a=>[a.beat,a.x]));const x=b=>{const m=state.measures[indexAt(b)];return nativeX(m,b,true,readingCursorNeighbors(m,true)).x};return {beat:latest.beat,clock:latest.clock,starts:state.starts,end,columns:columns.every(a=>Math.abs(x(a[0])-a[1])<.001),samples:Array.from({length:Math.floor(end*100)+1},(_,i)=>x(i/100)),native:o.scrollLeft,physical:p.getBoundingClientRect().left,cursor:c.getBoundingClientRect().left,tracked:typeof trackedPaperScroll!=='undefined'?trackedPaperScroll:null,manual:manualScoreBrowse,marker:state.blocks[0].readingMarker,scale:state.blocks[0].displayScale,outer:o.getBoundingClientRect().left};};'''
frames="""async(ms)=>{let rows=[],start=performance.now();return await new Promise(resolve=>{function tick(t){let p=document.getElementById('engravedPaper'),c=document.getElementById('engravedCursor'),o=document.getElementById('engravedScore');const style=getComputedStyle(p),matrix=new DOMMatrixReadOnly(style.transform);rows.push([t,__smoothBeat(),o.scrollLeft,p.getBoundingClientRect().left,c.getBoundingClientRect().left,matrix.m41]);if(t-start<ms)requestAnimationFrame(tick);else resolve(rows)}requestAnimationFrame(tick)})}"""
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[2],args=['--no-sandbox','--mute-audio'])
 for w,h in [(390,844),(1280,800)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<500,is_mobile=w<500,service_workers='block');errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.set_default_timeout(30000)
  def hook(route):
   r=route.fetch();s=r.text();marker='window.PulsoEngrave={';assert marker in s;route.fulfill(response=r,body=s.replace(marker,probe+marker,1))
  pg.route(lambda a:a.rstrip('/')==sys.argv[1].rstrip('/'),hook)
  pg.goto(sys.argv[1],wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA movimiento');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click();pg.wait_for_load_state('load');pg.wait_for_function("typeof window.PracticaEditorReady==='function'")
  if pg.locator('#pianoSoundWelcomeKeep').is_visible():pg.locator('#pianoSoundWelcomeKeep').click()
  pg.locator('#homePage [data-page="library"]').click();pg.locator('#files').set_input_files({'name':'QA movimiento continuo.musicxml','mimeType':'application/xml','buffer':fixture().encode()});pg.locator('#scoreMetadataDialog').wait_for(timeout=45000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for();pg.locator('#sheetListen').click();pg.locator('#playerPlay').wait_for()
  if pg.locator('#engraved').evaluate('e=>e.hidden'):pg.locator('#studioView').click()
  pg.locator('#engravedMotion').evaluate('(e)=>{e.value="flow";e.dispatchEvent(new Event("change",{bubbles:true}))}')
  pg.wait_for_function('__smoothQA()!==null',timeout=65000);a=pg.evaluate('__smoothQA()');print('GEOMETRY',w,h,a['starts'],a['end'],flush=True)
  assert a['columns'] and all(y>=x-1e-4 for x,y in zip(a['samples'],a['samples'][1:])),a['starts']
  assert len(a['starts'])==9 and a['starts'][1]==1 and a['end']==33,a['starts']
  pg.locator('#playerPlay').click();pg.wait_for_function("document.querySelector('#playerPlay').getAttribute('aria-label')==='Pausar'")
  pg.wait_for_function('__smoothQA().beat>1')
  f=pg.evaluate(frames,2800);adv=[(q[1]-p[1],q[2]-p[2],q[3]-p[3],q[4]-p[4]) for p,q in zip(f,f[1:])];assert len(f)>80 and sum(d[0]>1e-6 for d in adv)>len(f)*.7,adv
  assert sum(abs(d[2])>.01 for d in adv)>20
  assert sum(abs(d[1])>1e-6 for d in adv)<sum(abs(d[2])>.01 for d in adv)/2
  # In the middle of continuous playback, the cursor must stay on the same
  # reading line. Native-scroll rebases may not move the cursor with the paper.
  assert all(abs(q[4]-p[4])<2 for p,q in zip(f,f[1:]) if p[2]>1 and q[2]>1)
  pg.locator('#playerPlay').click();pg.wait_for_function("document.querySelector('#playerPlay').getAttribute('aria-label')==='Reproducir'");before=pg.evaluate('__smoothQA()');pg.wait_for_timeout(350);after=pg.evaluate('__smoothQA()');assert abs(after['beat']-before['beat'])<.001
  pg.locator('#engravedScore').dispatch_event('pointerdown');after=pg.evaluate('__smoothQA()');assert after['tracked'] is None and abs(after['physical']-before['physical'])<=1.1
  # Real Practice Solo notas: pickup remains stopped until a correct tap.
  pg.evaluate("()=>document.querySelector('#navHome').click()");pg.locator('#homePage [data-flow="lesson"]').first.click();pg.locator('#pieces [data-piece],#libraryListRows [data-piece]').filter(has_text='QA movimiento continuo').first.click();pg.locator('#recitalInput').select_option('touch')
  option=next(x for x in pg.locator('#track option').all() if 'derecha' in x.inner_text().lower());pg.locator('#track').select_option(option.get_attribute('value'));pg.locator('[data-pract-mode="notes"]').click();pg.locator('[data-view="staff"]').first.click(force=True)
  pg.locator('#engravedMotion').evaluate('(e)=>{e.value="flow";e.dispatchEvent(new Event("change",{bubbles:true}))}');pg.wait_for_function('__smoothQA()!==null',timeout=65000);pg.locator('#setupStart').click();pg.locator('#scoreIntroStart').click();pg.wait_for_timeout(800)
  a=pg.evaluate('__smoothQA()');pg.wait_for_timeout(450);b_=pg.evaluate('__smoothQA()');assert abs(a['beat']-b_['beat'])<.001,(a['beat'],b_['beat'])
  pg.locator('#keyboard button[data-midi="72"]').click();pg.wait_for_timeout(1200);c=pg.evaluate('__smoothQA()');assert c['beat']>=1-.001,c['beat'];pg.wait_for_timeout(450);d=pg.evaluate('__smoothQA()');assert abs(c['beat']-d['beat'])<.001,(c['beat'],d['beat'])
  assert not errors,errors;print('PASS',w,h,'continuous playback, exact anchors, native rebase, pause and manual scroll, Solo notas waits',flush=True);pg.close()
 b.close()
