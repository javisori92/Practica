"""Synthetic original notes only. Verify explicit editor save transaction via real UI."""
from pathlib import Path
import tempfile,sys,struct,base64
from playwright.sync_api import sync_playwright
xml='''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA borrador local</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>2</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note><note><pitch><step>G</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note></measure></part></score-partwise>'''
score=Path(tempfile.gettempdir())/'qa-draft-import.musicxml'
score.write_text(xml)
with sync_playwright() as pw:
 b=pw.webkit.launch()
 for w,h in [(390,844),(1366,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1300,is_mobile=w<1300)
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.on('dialog',lambda dialog:dialog.accept())
  pg.goto(sys.argv[1],wait_until='domcontentloaded')
  pg.locator('input[name=name]').fill('QA local');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('#scoreFilesOpen').wait_for()
  snapshot=lambda:pg.evaluate("()=>({pieces:localStorage.getItem('pulso.v1.pieces'),users:localStorage.getItem('pulso.users.v1'),org:Object.fromEntries(Object.entries(localStorage).filter(([k])=>/folder|organization/i.test(k)))})")
  original=snapshot()
  def open_file(path):
   if not pg.locator('#scoreFilesOpen').is_visible():pg.locator('#homeBrand').click()
   pg.locator('#scoreFilesOpen').click()
   pg.locator('#scoreFilesChoose').wait_for()
   pg.locator('#scoreFilesInput').set_input_files(str(path))
   pg.locator('.pse-dialog[open]').wait_for(timeout=45000)
  open_file(score)
  assert snapshot()==original and not pg.locator('#duplicateScoreDialog').is_visible()
  pg.locator('.pse-dialog[open]').get_by_role('textbox',name='Título').fill('QA edición descartada')
  pg.locator('.pse-dialog[open] .pse-close').click()
  pg.locator('.pse-dialog[open]').wait_for(state='detached')
  assert snapshot()==original
  open_file(score)
  pg.locator('.pse-dialog[open]').get_by_role('textbox',name='Título').fill('QA edición guardada')
  pg.locator('.pse-dialog[open] .pse-primary').click()
  pg.locator('#scoreMetadataDialog').wait_for(state='visible',timeout=20000)
  assert snapshot()==original
  pg.locator('#scoreMetadataSave').click()
  pg.locator('.pse-dialog[open]').wait_for(state='detached',timeout=30000)
  pg.locator('#sheetViewer').wait_for(state='visible',timeout=30000)
  pg.locator('#sheetViewer').evaluate('d=>d.close()')
  saved=snapshot();assert saved['pieces'] and saved!=original
  stored=pg.evaluate("()=>JSON.parse(localStorage.getItem('pulso.v1.pieces'))")
  assert len(stored)==1 and stored[0]['title']=='QA edición guardada',stored
  # The same original is identified despite title edits, but only on Save.
  open_file(score)
  pg.locator('.pse-dialog[open]').get_by_role('textbox',name='Título').fill('QA segunda edición')
  assert snapshot()==saved and not pg.locator('#duplicateScoreDialog').is_visible()
  pg.locator('.pse-dialog[open] .pse-primary').click()
  pg.locator('#duplicateScoreDialog').wait_for(state='visible')
  assert snapshot()==saved
  pg.locator('#duplicateScoreDialog [value=cancel]').click()
  pg.locator('#duplicateScoreDialog').wait_for(state='hidden')
  assert pg.locator('.pse-dialog[open]').is_visible() and snapshot()==saved
  pg.locator('.pse-dialog[open] .pse-primary').click()
  pg.locator('#duplicateScoreDialog').wait_for(state='visible')
  pg.locator('#duplicateScoreDialog [value=keep]').click()
  pg.locator('#scoreMetadataDialog').wait_for(state='visible')
  pg.locator('#scoreMetadataDialog [value=cancel]').click()
  pg.locator('#scoreMetadataDialog').wait_for(state='hidden')
  assert pg.locator('.pse-dialog[open]').is_visible() and snapshot()==saved
  pg.locator('.pse-dialog[open] .pse-primary').click()
  pg.locator('#duplicateScoreDialog').wait_for(state='visible')
  pg.locator('#duplicateScoreDialog [value=keep]').click()
  pg.locator('#scoreMetadataDialog').wait_for(state='visible')
  pg.locator('#scoreMetadataSave').click()
  pg.locator('.pse-dialog[open]').wait_for(state='detached',timeout=30000)
  pg.locator('#sheetViewer').wait_for(state='visible',timeout=30000)
  pg.locator('#sheetViewer').evaluate('d=>d.close()')
  stored=pg.evaluate("()=>JSON.parse(localStorage.getItem('pulso.v1.pieces'))")
  assert len(stored)==2 and len({p['id'] for p in stored})==2 and {p['title'] for p in stored}=={'QA edición guardada','QA segunda edición'},stored
  # MuseScore and MIDI conversions also remain drafts and are cancelled safely.
  # Build a tiny original MIDI exercise with note-on/off, tempo and meter.
  if w==1366:
   before_conversion=snapshot()
   native=Path(tempfile.gettempdir())/'qa-draft-native.mscz'
   payload=pg.evaluate("""async xml=>Array.from(new Uint8Array(await (await PulsoEngrave.exportDraft(xml,'mscz')).arrayBuffer()))""",xml)
   native.write_bytes(bytes(payload))
   open_file(native);assert snapshot()==before_conversion
   pg.locator('.pse-dialog[open] .pse-close').click();pg.locator('.pse-dialog[open]').wait_for(state='detached')
   assert snapshot()==before_conversion
   midi=Path(tempfile.gettempdir())/'qa-draft-midi.mid'
   track=bytes.fromhex('00 FF 51 03 07 A1 20 00 FF 58 04 02 02 18 08 00 C0 00 00 90 3C 64 83 60 80 3C 00 00 90 43 64 83 60 80 43 00 00 FF 2F 00')
   midi.write_bytes(b'MThd'+struct.pack('>IHHH',6,0,1,480)+b'MTrk'+struct.pack('>I',len(track))+track)
   open_file(midi);assert snapshot()==before_conversion
   assert pg.locator('.pse-dialog[open]').get_by_text('MIDI reconstruido:',exact=False).is_visible()
   pg.locator('.pse-dialog[open] .pse-close').click();pg.locator('.pse-dialog[open]').wait_for(state='detached')
   assert snapshot()==before_conversion
  assert not errors,errors
  print(f'PASS {w}x{h}: import draft, no library changes opening/cancel, explicit save, duplicate only on saving, cancel duplicate/metadata preserves draft, keep separate edition.',flush=True)
  pg.close()
 b.close()
