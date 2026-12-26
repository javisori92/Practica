"""Synthetic original piano study; verify real native score columns and transport."""
from playwright.sync_api import sync_playwright
import sys
def fixture():
 x='''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA cursor estable</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'''
 def note(step,oct,dur,typ,staff):return f'<note><pitch><step>{step}</step><octave>{oct}</octave></pitch><duration>{dur}</duration><voice>{staff}</voice><type>{typ}</type><staff>{staff}</staff></note>'
 def rest(dur,typ):return f'<note><rest/><duration>{dur}</duration><voice>1</voice><type>{typ}</type><staff>1</staff></note>'
 for i in range(4):
  x+=f'<measure number="{i+1}">'
  if i==0:x+='<attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes><direction><sound tempo="120"/></direction>'
  x+=note('D',5,16,'whole',1) if i==0 else note('A',5,8,'half',1)+rest(8,'half') if i==1 else rest(16,'whole')
  x+='<backup><duration>16</duration></backup>'
  for step,dur,typ in [('B',4,'quarter'),('E',2,'eighth'),('G',2,'eighth'),('D',4,'quarter'),('F',4,'quarter')]:x+=note(step,3,dur,typ,2)
  x+='</measure>'
 return x+'</part></score-partwise>'
probe="""
window.__cursorQA=()=>state&&({motion,flow:document.body.dataset.flow,ms:state.measures.map(m=>({beat:m.beat,end:m.end,system:m.system,all:m.xAnchors.map(a=>[a.beat,a.x]),used:readingCursorNeighbors(m,true).anchors?.map(a=>[a.beat,a.x])||null})),sample:Array.from({length:1601},(_,i)=>{let b=i/100,m=state.measures[indexAt(b)];return [b,m.system,nativeX(m,b,true,readingCursorNeighbors(m,true)).x]})});
"""
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[2],args=['--no-sandbox','--mute-audio'])
 for w,h in [(390,844),(844,390),(1024,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=True,is_mobile=True)
  errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
  def hook(route):
   r=route.fetch();s=r.text();marker='window.PulsoEngrave={';assert marker in s;route.fulfill(response=r,body=s.replace(marker,probe+marker,1))
  pg.route(lambda url:url.rstrip('/')==sys.argv[1].rstrip('/'),hook)
  pg.goto(sys.argv[1],wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA cursor');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('#homePage [data-page="library"]').click();pg.locator('#files').set_input_files({'name':'QA cursor estable.musicxml','mimeType':'application/xml','buffer':fixture().encode()})
  pg.locator('#scoreMetadataDialog').wait_for(timeout=30000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(timeout=30000)
  pg.locator('#sheetListen').click();pg.locator('#playerPlay').wait_for(timeout=30000)
  if pg.locator('#engraved').evaluate('e=>e.hidden'):pg.locator('#studioView').click()
  for mode in ['flow','blocks','systems']:
   pg.locator('#engravedMotion').evaluate('(e,v)=>{e.value=v;e.dispatchEvent(new Event("change",{bubbles:true}))}',mode)
   pg.wait_for_function(f'__cursorQA()?.motion==="{mode}" && __cursorQA().ms.length===4 && __cursorQA().ms.every(m=>m.used!==null)',timeout=45000)
   a=pg.evaluate('__cursorQA()');ms=a['ms'];assert a['flow']=='player',a['flow']
   assert [p[0] for p in ms[0]['used']]==[0],ms
   assert [p[0] for p in ms[1]['used']]==[4,6,7],ms
   assert [p[0] for p in ms[2]['used']]==[8,9,9.5,10,11],ms
   for prev,nxt in zip(a['sample'],a['sample'][1:]):
    if prev[1]==nxt[1]:assert nxt[2]>=prev[2]-.01,(prev,nxt)
   if mode=='flow':
    pg.locator('#playerPlay').click();pg.wait_for_function("document.querySelector('#playerPlay').getAttribute('aria-label')==='Pausar'");pg.wait_for_timeout(900)
    pg.locator('#playerPlay').click();pg.wait_for_function("document.querySelector('#playerPlay').getAttribute('aria-label')==='Reproducir'")
   print('PASS',w,h,mode,'priority and monotonic cursor',flush=True)
  assert not errs,errs;pg.close()
 b.close()
