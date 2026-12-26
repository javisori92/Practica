"""Actual MuseScore native layouts using new, synthetic practice exercises."""
import os,sys
from playwright.sync_api import sync_playwright
base=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8782/index.html'
def xml(title,count=13,breaks=(),dense_last=False,step='D'):
 out=f'<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>{title}</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'
 for i in range(1,count+1):
  out+=f'<measure number="{i}">'
  if i in breaks:out+='<print new-system="yes"/>'
  if i==1:out+='<attributes><divisions>8</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>'
  n=32 if dense_last and i==count else 4;dur=1 if n==32 else 8;kind='32nd' if n==32 else 'quarter'
  out+=''.join(f'<note><pitch><step>{step if j%2==0 else "E"}</step><octave>4</octave></pitch><duration>{dur}</duration><type>{kind}</type></note>' for j in range(n))
  out+='</measure>'
 return out+'</part></score-partwise>'
def get_layout(pg):
 return pg.evaluate("""()=>[...document.querySelectorAll('#engravedVertical .engraved-vsystem')].map(w=>{const svg=w.querySelector('svg'),b=svg.viewBox.baseVal,r=svg.getBoundingClientRect();return {first:Number(w.dataset.firstMeasure),last:Number(w.dataset.lastMeasure),scale:r.width/b.width,width:r.width,viewWidth:b.width}})""")
def assert_layout(data,count):
 assert data and data[0]['first']==0 and data[-1]['last']==count-1,data
 assert all(a['last']+1==b['first'] for a,b in zip(data,data[1:])),data
 assert max(d['scale'] for d in data)-min(d['scale'] for d in data)<.004,data
def load(pg,title,count=13,breaks=(),dense=False,step='D'):
 pg.locator('#homePage [data-page=library]').click()
 pg.locator('#files').set_input_files({'name':title+'.musicxml','mimeType':'application/xml','buffer':xml(title,count,breaks,dense,step).encode()})
 try:
  pg.locator('#duplicateScoreDialog button[value=keep]').wait_for(state='visible',timeout=2000);pg.locator('#duplicateScoreDialog button[value=keep]').click()
 except:pass
 pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(state='visible')
 pg.locator('#sheetListen').click();pg.locator('#playerPlay').wait_for(state='visible')
 pg.locator('#studioMore').click();pg.locator('#engravedMotion').select_option('systems')
 pg.wait_for_function("document.querySelectorAll('#engravedVertical .engraved-vsystem[data-first-measure]').length>0",timeout=60000)
 pg.locator('#studioOptionsDone').click();pg.wait_for_timeout(300)
 data=get_layout(pg);assert_layout(data,count)
 return data
def home(pg):
 # player is still in practice setup; navigation asks to stop only if active.
 if pg.locator('#exitFocus').is_visible():pg.locator('#exitFocus').click()
 if pg.locator('#sessionConfirmApply').is_visible():pg.locator('#sessionConfirmApply').click()
 if pg.locator('#catalogBack').is_visible():pg.locator('#catalogBack').click()
 else:pg.locator('#homeBrand').click()
 pg.locator('#homePage').wait_for(state='visible')
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ['PRACTICA_CHROMIUM_PATH'],args=['--no-sandbox'])
 for w,h,count in [(1024,768,10),(1366,768,11)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1300,is_mobile=w<1300)
  pg.set_default_timeout(25000);errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.goto(base,wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA '+str(w));pg.locator('select[name=instrument]').select_option('piano')
  with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
  data=load(pg,'AutoOrphan'+str(w),count)
  print('TARGET',w,count,[(x['first'],x['last'],round(x['scale'],3)) for x in data],flush=True)
  assert len(data)==2 and data[-1]['last']>data[-1]['first'] and not errors,(data,errors)
  pg.close()
 b.close()
 print('PASS targeted automatic native orphan redistribution')
