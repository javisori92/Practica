"""Synthetic isolated piano notes and explicit pedagogy pedals; exercise native source and all viewer modes."""
from playwright.sync_api import sync_playwright
from pathlib import Path
from zipfile import ZipFile
from io import BytesIO
from xml.etree import ElementTree as ET
import tempfile,sys
xml='''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA pedal</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'''
def note(staff,octave):
 return f'<note><pitch><step>C</step><octave>{octave}</octave></pitch><duration>4</duration><voice>{staff}</voice><type>whole</type><staff>{staff}</staff></note>'
def pedal(type):
 return f'<direction placement="below"><direction-type><pedal line="yes" type="{type}"/></direction-type><staff>2</staff></direction>'
for i in range(8):
 attrs='<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>' if i==0 else ''
 use=i in (0,1,3)
 xml+=f'<measure number="{i+1}">'+attrs+note(1,5)+'<backup><duration>4</duration></backup>'+(pedal('start') if use else '')+note(2,3)+(pedal('stop') if use else '')+'</measure>'
xml+='</part></score-partwise>'
def get_stats(pg,selector):
 return pg.evaluate("""sel=>{const polylines=[...document.querySelectorAll(sel+' polyline.PedalSegment')];return {n:polylines.length,missing:polylines.filter(p=>getComputedStyle(p).fill!=='none').length,changed:polylines.filter(p=>p.hasAttribute('data-practica-pedal-hook')).length}}""",selector)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[2],args=['--no-sandbox','--mute-audio'])
 for w,h in [(390,844),(1366,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},has_touch=w<1300,is_mobile=w<1300,service_workers='block')
  pg.set_default_timeout(30000);errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
  pg.goto(sys.argv[1],wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA pedal');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  pg.wait_for_function('!!window.PulsoEngrave')
  # Generate isolated educational native score through the same engine.
  data=bytes(pg.evaluate("""async xml=>Array.from(new Uint8Array(await (await PulsoEngrave.exportDraft(xml,'mscz')).arrayBuffer()))""",xml))
  fixture=Path(tempfile.gettempdir())/'qa-native-pedal.mscz'
  with ZipFile(BytesIO(data)) as original,ZipFile(fixture,'w') as new:
   for item in original.infolist():
    v=original.read(item.filename)
    if item.filename.endswith('.mscx'):
     root=ET.fromstring(v);pedals=list(root.iter('Pedal'));assert len(pedals)==3,len(pedals)
     for el,(beg,end) in zip(pedals,[(1,2),(2,1),(1,1)]):
      for tag,value in [('beginHookType',beg),('endHookType',end)]:
       node=el.find(tag)
       if node is None:node=ET.SubElement(el,tag)
       node.text=str(value)
     v=ET.tostring(root,encoding='utf-8',xml_declaration=True)
    new.writestr(item,v)
  pg.locator('[data-page="library"]').click();pg.locator('#files').set_input_files(str(fixture));pg.locator('#scoreMetadataDialog').wait_for(timeout=60000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer img').first.wait_for(timeout=60000)
  preview=pg.evaluate(r"""async()=>{const imgs=[...document.querySelectorAll('#sheetViewer img')];let count=0,diag=0,missing=0;for(const img of imgs){const d=new DOMParser().parseFromString(await (await fetch(img.src)).text(),'image/svg+xml');for(const e of d.querySelectorAll('polyline.PedalSegment')){count++;if(e.getAttribute('fill')!=='none')missing++;const p=e.getAttribute('points').split(/\s+/).map(v=>v.split(',').map(Number));if(p.length===4&&(Math.abs(p[0][0]-p[1][0])>1||Math.abs(p[2][0]-p[3][0])>1))diag++;}}return {count,diag,missing}}""")
  assert preview=={'count':3,'diag':2,'missing':0},preview
  pg.locator('#sheetListen').click();pg.locator('#playerPlay').wait_for(timeout=60000)
  for mode in ['flow','blocks','systems']:
   pg.evaluate("""m=>{const e=document.getElementById('engravedMotion');e.value=m;e.dispatchEvent(new Event('change'))}""",mode)
   sel='#engravedVertical svg' if mode=='systems' else '#engravedImage svg'
   pg.locator(sel+' polyline.PedalSegment').first.wait_for(timeout=60000)
   stats=get_stats(pg,sel);assert stats['missing']==0 and stats['n']>0 and stats['changed']>0 and stats['changed']<stats['n'],(mode,stats)
   print('PASS',w,h,mode,stats,flush=True)
  stored=pg.evaluate("""async()=>{const p=JSON.parse(localStorage.getItem('pulso.v1.pieces')).find(p=>p.title==='QA pedal'),s=await PulsoEngrave.original(p.id);const doc=new DOMParser().parseFromString(new TextDecoder().decode(s.bytes),'application/xml');return {bytes:Array.from(s.originalFile.bytes),types:[...doc.querySelectorAll('pedal')].map(e=>e.getAttribute('type'))}}""")
  assert bytes(stored['bytes'])==fixture.read_bytes() and 'change' not in stored['types'],stored['types']
  assert not errs,errs;print('PASS native preview and stored original unchanged',w,h,preview,flush=True);pg.close()
 b.close()
