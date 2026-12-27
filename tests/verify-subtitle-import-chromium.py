"""Actual file input with synthetic native MuseScore and MusicXML headings."""
from playwright.sync_api import sync_playwright
from pathlib import Path
from zipfile import ZipFile
from io import BytesIO
from xml.etree import ElementTree as ET
import tempfile,sys
xml='''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA title</work-title></work><identification><creator type="composer">QA composer</creator></identification><credit page="1"><credit-type>title</credit-type><credit-words default-x="500" default-y="1200" justify="center" valign="top">QA title</credit-words></credit><credit page="1"><credit-type>subtitle</credit-type><credit-words default-x="500" default-y="1160" justify="center" valign="top">QA explicit subtitle</credit-words></credit><credit page="1"><credit-type>composer</credit-type><credit-words default-x="900" default-y="1100" justify="right" valign="top">QA composer</credit-words></credit><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><note><pitch><step>D</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note></measure></part></score-partwise>'''
with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
 b=pw.chromium.launch(executable_path=sys.argv[2],args=['--no-sandbox','--mute-audio'])
 p=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block')
 p.set_default_timeout(60000);errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(sys.argv[1],wait_until='domcontentloaded');p.locator('input[name=name]').fill('QA subtitles');p.locator('select[name=instrument]').select_option('piano');p.get_by_role('button',name='Crear usuario').click()
 p.wait_for_function('!!window.PulsoEngrave')
 data=bytes(p.evaluate("""async x=>Array.from(new Uint8Array(await (await PulsoEngrave.exportDraft(x,'mscz')).arrayBuffer()))""",xml))
 archive=ZipFile(BytesIO(data));entry=next(i for i in archive.namelist() if i.endswith('.mscx'));root=ET.fromstring(archive.read(entry))
 print('Native title frame:',ET.tostring(root.find('.//Staff/VBox'),encoding='unicode')[:1000],flush=True)
 box=root.find('.//Staff/VBox');assert box is not None
 subtitles=[t for t in box.findall('Text') if (t.findtext('style') or '').lower()=='subtitle']
 if not subtitles:
  sub=ET.SubElement(box,'Text');ET.SubElement(sub,'style').text='Subtitle';ET.SubElement(sub,'text').text='QA explicit subtitle'
 else:
  assert subtitles[0].findtext('text')=='QA explicit subtitle'
 # Native source explicitly defines a subtitle while untyped text elsewhere is ignored.
 native=ET.tostring(root,encoding='utf-8',xml_declaration=True)
 mscx=Path(tmp)/'QA-native.mscx';mscx.write_bytes(native)
 mscz=Path(tmp)/'QA-native.mscz'
 with ZipFile(mscz,'w') as new:
  for item in archive.infolist():new.writestr(item,native if item.filename==entry else archive.read(item.filename))
 music=Path(tmp)/'QA-explicit.musicxml';music.write_text(xml)
 no=Path(tmp)/'QA-no-subtitle.musicxml';no.write_text(xml.replace('<work-title>QA title</work-title>','<work-title>QA different title</work-title>').replace('<credit-type>subtitle</credit-type>','<credit-type>lyricist</credit-type>').replace('<identification>','<movement-title>QA movement, not subtitle</movement-title><identification>'))
 for f,expected in [(music,'QA explicit subtitle'),(mscx,'QA explicit subtitle'),(mscz,'QA explicit subtitle'),(no,'')]:
  if p.locator('#sheetViewer').is_visible():p.get_by_role('button',name='Cerrar partitura').click()
  if not p.locator('#files').count() or not p.locator('#libraryListOptions').is_visible():p.locator('[data-page="library"]').click()
  p.locator('#files').set_input_files(str(f))
  # Identical editions might trigger duplicate choice; keep as independent test.
  dialog=p.locator('#scoreMetadataDialog');d=p.locator('#duplicateScoreDialog')
  p.wait_for_function("document.querySelector('#scoreMetadataDialog').open || [...document.querySelectorAll('dialog[open]')].some(d=>d.id.toLowerCase().includes('duplicate'))")
  if not dialog.is_visible():
   print('Duplicate dialog:',p.locator('dialog[open]').inner_text(),flush=True)
   p.locator('dialog[open]').get_by_role('button',name='Conservar ambas',exact=False).click()
  dialog.wait_for()
  assert dialog.locator('#scoreMetadataSubtitle').input_value()==expected,(f,dialog.locator('#scoreMetadataSubtitle').input_value())
  assert dialog.locator('#scoreMetadataComposer').input_value()=='QA composer'
  dialog.locator('#scoreMetadataSave').click();p.locator('#sheetViewer').wait_for()
  assert p.locator('#sheetSubtitle').inner_text()==expected
  print('PASS',f.suffix,expected or 'no subtitle',flush=True)
  if f==mscx:
   p.locator('#sheetEditMenu').click();p.locator('#sheetEditMetadata').click();dialog.wait_for();dialog.locator('#scoreMetadataSubtitle').fill('QA user edited');dialog.locator('#scoreMetadataSave').click();dialog.wait_for(state='hidden')
   p.wait_for_function("document.querySelector('#sheetSubtitle').textContent==='QA user edited'")
   item=p.evaluate("JSON.parse(PracticaCatalog.store.peek()).find(p=>p.subtitle==='QA user edited')")
   p.reload();p.evaluate('window.PracticaAppReady');p.locator('[data-page="library"]').click()
   p.wait_for_timeout(500);assert p.evaluate("id=>JSON.parse(PracticaCatalog.store.peek()).find(p=>p.id===id).subtitle",item['id'])=='QA user edited'
 # Reimport same native file and replace the specifically edited edition.
 p.get_by_role('button',name='Cerrar partitura').click()
 p.locator('#files').set_input_files(str(mscx));d=p.locator('#duplicateScoreDialog');d.wait_for()
 d.locator('#duplicateScoreSelect').select_option(item['id'])
 d.get_by_role('button',name='Reemplazar y borrar resultados').click()
 dialog=p.locator('#scoreMetadataDialog');dialog.wait_for()
 assert dialog.locator('#scoreMetadataSubtitle').input_value()=='QA user edited'
 dialog.locator('#scoreMetadataSave').click();p.locator('#sheetViewer').wait_for()
 assert p.locator('#sheetSubtitle').inner_text()=='QA user edited'
 print('PASS explicit edit preserved when replacing native score',flush=True)
 assert not errors,errors
 b.close()
