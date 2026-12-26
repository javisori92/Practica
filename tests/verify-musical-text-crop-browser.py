"""Synthetic two-staff score, verify native musical text remains inside reader crops.
No external repertoire, audio or copyrighted score content used."""
from playwright.sync_api import sync_playwright
import os,sys
from pathlib import Path

def note(step,octave,voice,staff):
 return f'<note><pitch><step>{step}</step><octave>{octave}</octave></pitch><duration>4</duration><voice>{voice}</voice><type>whole</type><staff>{staff}</staff></note>'
xml='<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>Test title</work-title></work><identification><creator type="composer">Test author</creator></identification><credit page="1"><credit-type>title</credit-type><credit-words default-x="590" default-y="1500" font-size="24">Test title</credit-words></credit><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">'
for i in range(1,9):
 attrs='<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>' if i==1 else ''
 if i in (1,5):
  attrs+='<direction placement="above"><direction-type><words font-size="18" default-y="115">Testing section</words></direction-type><staff>1</staff></direction><direction placement="above"><direction-type><words font-size="12" default-y="65">Moderate</words></direction-type><staff>1</staff></direction><direction placement="below"><direction-type><words font-size="14" default-y="-80">Expression</words></direction-type><staff>2</staff></direction>'
 if i==5:attrs='<print new-system="yes"/>'+attrs
 xml+=f'<measure number="{i}">'+attrs+note('D',4,1,1)+'<backup><duration>4</duration></backup>'+note('A',3,2,2)+'</measure>'
xml+='</part></score-partwise>'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ['PRACTICA_CHROMIUM_PATH'],args=['--no-sandbox'])
 for w,h in [(390,844),(1024,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},has_touch=True,is_mobile=True);errors=[];pg.on('pageerror',lambda e: errors.append(str(e)));pg.goto(sys.argv[1]);pg.locator('input[name=name]').fill('QA local');pg.locator('select[name=instrument]').select_option('piano')
  with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('[data-page=library]').click();pg.locator('#files').set_input_files({'name':'test-crop.musicxml','mimeType':'application/xml','buffer':xml.encode()});pg.locator('#scoreMetadataDialog').wait_for(state='visible',timeout=30000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(state='visible');pg.locator('#sheetListen').click();pg.locator('#playerPlay').wait_for(state='visible',timeout=30000)
  for motion in ['flow','blocks','systems']:
   pg.locator('#studioMore').click();pg.locator('#engravedMotion').select_option(motion);pg.locator('#studioOptionsDone').click();pg.wait_for_function("(motion)=>{const s=document.querySelector('#engravedMotion');return s.value===motion&&document.querySelector(motion==='systems'?'#engravedVertical .engraved-vsystem svg':'#engravedImage svg')}",arg=motion,timeout=60000);pg.wait_for_timeout(800)
   res=pg.evaluate('''motion=>{const svgs=[...document.querySelectorAll(motion==='systems'?'#engravedVertical .engraved-vsystem svg':'#engravedImage svg')];return svgs.map(svg=>{const v=svg.viewBox.baseVal,m=svg.getCTM().inverse(),items=[];for(const e of svg.querySelectorAll('[class*="StaffText"],[class*="SystemText"],[class*="TempoText"]')){const a=e.getBBox(),t=m.multiply(e.getCTM()),pts=[[a.x,a.y],[a.x+a.width,a.y],[a.x,a.y+a.height],[a.x+a.width,a.y+a.height]].map(([x,y])=>({x:t.a*x+t.c*y+t.e,y:t.b*x+t.d*y+t.f}));const x0=Math.min(...pts.map(p=>p.x)),x1=Math.max(...pts.map(p=>p.x)),y0=Math.min(...pts.map(p=>p.y)),y1=Math.max(...pts.map(p=>p.y));if(x0>=v.x-1&&x0<v.x+v.width&&((y0+y1)/2>=v.y-50)&&((y0+y1)/2<v.y+v.height+50))items.push({y0,y1,inside:y0>=v.y-1&&y1<=v.y+v.height+1});}return {items,heading:svg.querySelectorAll('[data-practica-page-heading]').length};})}''',motion)
   print(w,h,motion,res,flush=True);assert sum(len(x['items']) for x in res)>=3,res;assert all(i['inside'] for x in res for i in x['items']),res;assert all(x['heading']==0 for x in res),res
   if motion=='systems': assert pg.locator('#engravedVertical .engraved-vheading').count()==1
  assert not errors,errors;pg.close()
 b.close()
