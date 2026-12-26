"""Synthetic independent notes; real import, native round trip, choice and editor persistence."""
import sys,io,zipfile
from playwright.sync_api import sync_playwright
url=sys.argv[1]
text='<direction><direction-type><words>Moderate</words></direction-type><sound tempo="114"/></direction>'
metro='<direction><direction-type><metronome><beat-unit>half</beat-unit><per-minute>80</per-minute></metronome></direction-type><sound tempo="160"/></direction>'
xml=f'''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA tempo</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time symbol="cut"><beats>2</beats><beat-type>2</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>{text}{metro}<note><pitch><step>D</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type></note></measure></part></score-partwise>'''
with sync_playwright() as pw:
 b=pw.webkit.launch()
 for w,h in [(390,844),(1366,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1300,is_mobile=w<1300)
  pg.set_default_timeout(22000);errors=[];pg.on('pageerror',lambda e: errors.append(str(e)));pg.on('dialog',lambda d:d.accept())
  pg.goto(url,wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA tempo');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click();pg.locator('#scoreFilesOpen').wait_for()
  pg.locator('#homePage [data-page="library"]').click()
  file={'name':'qa-tempo.musicxml','mimeType':'application/xml','buffer':xml.encode()}
  if w==1366:
   data=pg.evaluate("""async xml=>Array.from(new Uint8Array(await (await PulsoEngrave.exportDraft(xml,'mscz')).arrayBuffer()))""",xml)
   # The bundled exporter collapses simultaneous marks on MusicXML -> native.
   # Build a synthetic native conflict directly by adding a second Tempo to
   # the freshly generated score; no material from the supplied score is used.
   bio=io.BytesIO()
   with zipfile.ZipFile(io.BytesIO(bytes(data))) as orig,zipfile.ZipFile(bio,'w',zipfile.ZIP_DEFLATED) as out:
    for name in orig.namelist():
     raw=orig.read(name)
     if name.endswith('.mscx'):
      assert b'</Tempo>' in raw
      raw=raw.replace(b'</Tempo>',b'</Tempo><Tempo><tempo>2.666667</tempo><followText>1</followText><text><sym>metNoteHalfUp</sym> = 80</text></Tempo>',1)
     out.writestr(name,raw)
   file={'name':'qa-tempo.mscz','mimeType':'application/octet-stream','buffer':bio.getvalue()}
  def prompt():
   pg.locator('#files').set_input_files(file);pg.locator('#tempoConflictDialog').wait_for(state='visible',timeout=45000)
   opts=pg.locator('#tempoConflictChoices option').all_text_contents();assert any('Negra = 114' in x for x in opts),opts;assert any('Blanca = 80' in x for x in opts),opts
   return opts
  raw=pg.evaluate("localStorage.getItem('pulso.v1.pieces')")
  opts=prompt();pg.locator('#tempoConflictConfirm').click();assert pg.locator('#tempoConflictDialog').is_visible();pg.locator('#tempoConflictDialog [value=cancel]').click();pg.locator('#tempoConflictDialog').wait_for(state='hidden');assert pg.evaluate("localStorage.getItem('pulso.v1.pieces')")==raw
  pg.wait_for_timeout(100);opts=prompt();expected=114 if w<1300 else 160;index=next(i-1 for i,x in enumerate(opts) if ('Negra = 114' if expected==114 else 'Blanca = 80') in x)
  pg.locator('#tempoConflictChoices select').select_option(str(index));pg.locator('#tempoConflictConfirm').click();pg.locator('#scoreMetadataDialog').wait_for(state='visible');assert pg.evaluate("localStorage.getItem('pulso.v1.pieces')")==raw
  pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(state='visible',timeout=45000)
  stored=pg.evaluate("JSON.parse(localStorage.getItem('pulso.v1.pieces'))[0]");assert stored['bpm']==expected,stored['bpm'];assert stored['tempoChoices']==[{'beat':0,'value':expected}],stored['tempoChoices'];assert stored['tempi']==[{'beat':0,'value':expected}],stored['tempi']
  source=pg.evaluate("""async id=>{const s=await PulsoEngrave.original(id);return {xml:new TextDecoder().decode(s.bytes),raw:Array.from(s.originalFile.bytes)}}""",stored['id']);assert 'Moderate' in source['xml'] and '<per-minute>80' in source['xml'];assert bytes(source['raw'])==file['buffer']
  pg.locator('#scanEditSaved').wait_for(state='visible');pg.locator('#scanEditSaved').click();pg.locator('.pse-dialog[open]').wait_for();pg.locator('.pse-roll-advanced').evaluate('d=>d.open=true');pg.locator('.pse-roll-more',has_text='Cambios').click();assert pg.locator('.pse-dialog[open] [aria-label="Tempo · pulsos/min"]').input_value()==('114' if expected==114 else '80');assert pg.locator('.pse-dialog[open] [aria-label="Figura del pulso"]').input_value()==('quarter' if expected==114 else 'half')
  pg.locator('.pse-dialog[open] .pse-close').click();pg.locator('.pse-dialog[open]').wait_for(state='detached');pg.reload(wait_until='domcontentloaded');assert pg.evaluate("JSON.parse(localStorage.getItem('pulso.v1.pieces'))[0].bpm")==expected
  assert not errors,errors;print('PASS',w,h,file['name'],expected,'original unchanged, editor preserves choice after normalization, reload',flush=True);pg.close()
 b.close()
