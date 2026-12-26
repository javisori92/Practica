"""Original synthetic score, first-system title position and exact author projection."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import sys
title='Ejercicio de lectura'
author='Autor de prueba'
subtitle='Lección de coordinación'
xml='<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>'+title+'</work-title></work><identification><creator type="composer">'+author+'</creator><creator type="arranger">Arreglista de prueba</creator></identification><credit page="1"><credit-type>title</credit-type><credit-words default-x="600" default-y="1550" justify="center">'+title+'</credit-words></credit><credit page="1"><credit-type>composer</credit-type><credit-words default-x="1100" default-y="1450" justify="right" font-family="Times New Roman" font-style="italic" font-size="12">'+author+'</credit-words></credit><credit page="1"><credit-type>arranger</credit-type><credit-words default-x="1100" default-y="1430" justify="right">Arreglista de prueba</credit-words></credit><credit page="2"><credit-type>composer</credit-type><credit-words>'+author+'</credit-words></credit><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'
for i in range(1,14):
 attrs='<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes><direction><direction-type><words>Test musical</words></direction-type><staff>1</staff></direction>' if i==1 else ''
 br='<print new-system="yes"/>' if i in (5,9,13) else ''
 upper='<note><pitch><step>D</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>'*4
 lower='<note><pitch><step>A</step><octave>3</octave></pitch><duration>1</duration><voice>2</voice><type>quarter</type><staff>2</staff></note>'*4
 xml+=f'<measure number="{i}">'+br+attrs+upper+'<backup><duration>4</duration></backup>'+lower+'</measure>'
xml+='</part></score-partwise>'
source=Path('dist/index.html').read_text();helper=source[source.index('function verticalAuthorProjection('):source.index('function writtenHeadingStyle(')]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[2],args=['--no-sandbox'])
 for w,h in [(390,844),(844,390),(1024,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=True,is_mobile=True)
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.goto(sys.argv[1],wait_until='domcontentloaded')
  projection=pg.evaluate("""({helper,xml,author})=>{const enc=new TextEncoder(),f=new Function('enc',helper+';return verticalAuthorProjection')(enc),bytes=enc.encode(xml),out=f(bytes,author,true),parse=b=>new DOMParser().parseFromString(new TextDecoder().decode(b),'application/xml'),d=parse(out),original=parse(bytes);return {firstComposer:[...d.querySelectorAll('credit[page="1"]')].filter(e=>e.querySelector('credit-type')?.textContent==='composer').length,firstArranger:[...d.querySelectorAll('credit[page="1"]')].filter(e=>e.querySelector('credit-type')?.textContent==='arranger').length,pageTwo:d.querySelector('credit[page="2"] credit-words')?.textContent,creator:d.querySelector('creator[type="composer"]')?.textContent||null,arranger:d.querySelector('creator[type="arranger"]')?.textContent,words:d.querySelector('direction-type words')?.textContent,originalComposer:original.querySelector('creator[type="composer"]')?.textContent,different:f(bytes,'Otro autor',true)===bytes,withoutTitle:f(bytes,author,false)===bytes,notes:d.querySelectorAll('note').length===original.querySelectorAll('note').length};}""",{'helper':helper,'xml':xml,'author':author})
  assert projection=={'firstComposer':0,'firstArranger':1,'pageTwo':author,'creator':None,'arranger':'Arreglista de prueba','words':'Test musical','originalComposer':author,'different':True,'withoutTitle':True,'notes':True},projection
  pg.locator('input[name=name]').fill('QA partitura');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('#pianoSoundWelcomeKeep').wait_for(timeout=15000);pg.locator('#pianoSoundWelcomeKeep').click()
  pg.locator('#homePage [data-page="library"]').click();pg.locator('#files').set_input_files({'name':'QA-heading.musicxml','mimeType':'application/xml','buffer':xml.encode()})
  pg.locator('#scoreMetadataDialog').wait_for(timeout=30000)
  pg.locator('#scoreMetadataTitle').fill(title);pg.locator('#scoreMetadataSubtitle').fill(subtitle);pg.locator('#scoreMetadataComposer').fill(author);pg.locator('#scoreMetadataSave').click()
  pg.locator('#sheetViewer').wait_for(timeout=30000);pg.locator('#sheetListen').click();pg.locator('#playerPlay').wait_for(timeout=30000)
  pg.locator('#studioMore').click();pg.locator('#engravedMotion').select_option('systems')
  pg.wait_for_function("document.querySelectorAll('#engravedVertical .engraved-vsystem').length>=3",timeout=60000)
  pg.locator('#studioOptionsDone').click()
  def metrics():
   return pg.evaluate("""()=>{const outer=document.querySelector('#engravedVertical'),o=outer.getBoundingClientRect(),system=outer.querySelector('.vertical-cursor')?.parentElement||outer.firstElementChild,svg=system.querySelector('svg'),v=svg.viewBox.baseVal;
    const spans=[...svg.querySelectorAll('polyline.StaffLines')].map(e=>e.getAttribute('points').split(/[ ,]+/).map(Number)).filter(([x,y,z])=>y>=v.y&&y<=v.y+v.height&&z>x&&x>=v.x-1&&z<=v.x+v.width+2);
    const top=Math.min(...spans.map(l=>l[1])),bottom=Math.max(...spans.map(l=>l[1])),p=svg.createSVGPoint();p.x=v.x;p.y=(top+bottom)/2;const center=p.matrixTransform(svg.getScreenCTM()).y,header=outer.querySelector('.engraved-vheading'),composer=header.querySelector('.engraved-vcomposer');return {index:[...outer.children].indexOf(system),systems:outer.children.length,top:o.top,bottom:o.bottom,mid:(o.top+o.bottom)/2,heading:header.getBoundingClientRect().top,headingGap:header.getBoundingClientRect().top-o.top,scroll:outer.scrollTop,staffCenter:center,author:composer.textContent,font:getComputedStyle(composer).fontStyle,headerCount:outer.querySelectorAll('.engraved-vcomposer').length,pad:parseFloat(outer.style.paddingTop),height:outer.clientHeight};}""")
  before=metrics();assert before['index']==0 and abs(before['scroll'])<=2 and 10<=before['headingGap']<=40 and before['author']==author and before['headerCount']==1,before
  if h>w: assert before['staffCenter']<=before['mid']+8,before
  pg.locator('#playerPlay').click();pg.wait_for_timeout(350);pg.locator('#playerPlay').click()
  paused=metrics();assert paused['index']==0 and paused['scroll']<=2,paused
  def seek(v):
   pg.locator('#playerSeek').evaluate("(e,v)=>{e.value=String(v);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));}",v)
   pg.wait_for_timeout(850);return metrics()
  middle=seek(500);end=seek(1000)
  assert middle['index']>=1 and abs(middle['staffCenter']-middle['mid'])<18,middle
  assert end['index']==end['systems']-1 and abs(end['staffCenter']-end['mid'])<18,end
  again=seek(0);assert again['index']==0 and again['scroll']<=2 and again['headingGap']<=40,again
  print(f'PASS {w}×{h}: heading gap {before["headingGap"]:.1f}px, first centre {before["staffCenter"]:.1f} (viewport midpoint {before["mid"]:.1f}), mid/end centering errors {abs(middle["staffCenter"]-middle["mid"]):.1f}/{abs(end["staffCenter"]-end["mid"]):.1f}px, pause and seek reset. Author projection exact, other credits and markings retained.',flush=True)
  assert not errors,errors
  pg.close()
 b.close()
