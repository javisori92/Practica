"""Original synthetic ensemble through the real import, Voice editor and practice/Arcade flows."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
xml='''<score-partwise version="4.0"><work><work-title>QA conjunto Voice</work-title></work><part-list><score-part id="A"><part-name>Trumpet</part-name><score-instrument id="A1"><instrument-name>Trumpet</instrument-name></score-instrument><midi-instrument id="A1"><midi-channel>1</midi-channel><midi-program>57</midi-program></midi-instrument></score-part><score-part id="B"><part-name>Flute</part-name><score-instrument id="B1"><instrument-name>Flute</instrument-name></score-instrument><midi-instrument id="B1"><midi-channel>2</midi-channel><midi-program>74</midi-program></midi-instrument></score-part></part-list>'''
for id,step,trans in [('A','C','<transpose><diatonic>-1</diatonic><chromatic>-2</chromatic></transpose>'),('B','G','')]:
 xml+=f'<part id="{id}"><measure number="0" implicit="yes"><attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef>{trans}</attributes><note><pitch><step>{step}</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type></note></measure>'
 for m in range(1,3):
  xml+=f'<measure number="{m}">'+f'<note><pitch><step>{step}</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type></note>'*4+'</measure>'
 xml+='</part>'
xml+='</score-partwise>'
file={'name':'qa-voice.musicxml','mimeType':'application/vnd.recordare.musicxml+xml','buffer':xml.encode()}
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[2] if len(sys.argv)>2 else None,args=['--no-sandbox'])
 pg=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,accept_downloads=True)
 errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
 pg.goto(sys.argv[1],wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA local');pg.locator('select[name=instrument]').select_option('piano')
 with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
 batch=pg.evaluate("""async text=>PracticaPortableBooks.packBatch([{meta:{title:'QA lote Voice',instruments:null,order:null},source:{format:'musicxml',bytes:new TextEncoder().encode(text)}}],new Set(['piano','voice','trumpet','flute']))""",xml)
 pg.locator('#homePage [data-page=library]').click()
 pg.locator('#files').set_input_files({'name':'test.practica-partituras','mimeType':'application/json','buffer':batch.encode()})
 dlg=pg.locator('.ensemble-source-dialog');dlg.wait_for();dlg.get_by_role('button',name='Personalizar melodía').click()
 ed=pg.get_by_role('dialog',name='Editor multiinstrumental');ed.wait_for();ed.get_by_label('Pista de origen').select_option(label='Trumpet')
 ed.get_by_role('button',name='Copiar pista completa a la melodía').click()
 pg.evaluate("()=>{window.showSaveFilePicker=undefined}")
 with pg.expect_download(timeout=10000) as downloaded:ed.get_by_role('button',name='Guardar o compartir MusicXML completo…').click()
 d=downloaded.value
 path=d.path();import xml.etree.ElementTree as ET
 r=ET.parse(path).getroot();assert [x.findtext('part-name') for x in r.findall('part-list/score-part')]==['Trumpet','Flute','Melodía Arcade']
 assert len(r.findall('part'))==3
 assert len(r.findall("part[@id='PraticaArcadeMelody']/measure/note/pitch"))==9
 print('PASS exported complete MusicXML (original tracks + custom principal)',flush=True)
 ed.get_by_role('button',name='Guardar melodía y continuar importación').click()
 pg.locator('#batchScoreDialog').wait_for(timeout=15000);pg.locator('#batchScoreAccept').click()
 pg.locator('#pieces [data-piece]').filter(has_text='QA lote Voice').wait_for(timeout=15000)
 assert not errors,errors;print('PASS transactional batch import with custom principal editor',flush=True)
 pg.locator('#pieces [data-piece]').filter(has_text='QA lote Voice').click();pg.locator('#sheetViewer').wait_for(timeout=15000)
 pg.locator('#sheetVoiceNotice').get_by_role('button',name='Editar melodía Arcade').click()
 ed.wait_for();ed.get_by_label('Título').fill('QA cambio a flauta');ed.get_by_label('Melodía principal').select_option(label='Flute')
 with pg.expect_download(timeout=10000) as originalChoice:ed.get_by_role('button',name='Guardar o compartir MusicXML completo…').click()
 changed=ET.parse(originalChoice.value.path()).getroot()
 assert [x.findtext('part-name') for x in changed.findall('part-list/score-part')]==['Trumpet','Flute']
 assert len(changed.findall('part'))==2
 import json
 config=json.loads(changed.find(".//miscellaneous-field[@name='practica-arcade-principal-v1']").text)
 assert config['kind']=='source' and 'B' in config['trackId'] and not config['cuts']
 ed.get_by_role('button',name='Guardar como nueva edición').click()
 pg.locator('#scoreMetadataDialog').wait_for(timeout=10000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(timeout=15000)
 pg.locator('#sheetViewer').evaluate('d=>d.close()')
 assert pg.locator('#pieces [data-piece]').filter(has_text='QA lote Voice').count()==1
 assert pg.locator('#pieces [data-piece]').filter(has_text='QA cambio a flauta').count()==1
 print('PASS change existing arranged score to natural source as new edition without synthetic part; old ed retained',flush=True)

 # Case-insensitive valid marker and a tie through a measure boundary.
 valid=pg.evaluate("""async text=>{const parsed=await PulsoImport.read(new File([text],'x.musicxml')),V=PracticaVoiceTrack,m=V.createDraft(text,parsed,[{midi:60,beat:0,duration:3,keyFifths:0},{midi:62,beat:4,duration:2,keyFifths:0}]);m.doc.querySelector('score-part[id=PraticaArcadeMelody] part-name').textContent='vOiCe';const xml=new XMLSerializer().serializeToString(m.doc);const checked=await PulsoImport.read(new File([xml],'x.musicxml'));return {id:V.voiceIndex(checked),notes:checked.tracks[V.voiceIndex(checked)].notes.map(n=>[n.midi,n.beat,n.duration]),starts:checked.notation.measureStarts,xml}}""",xml)
 assert valid['notes']==[[60,0,3],[62,4,2]] and valid['starts']==[0,1,5],valid
 pg.locator('#files').set_input_files({'name':'valid.musicxml','mimeType':'application/xml','buffer':valid['xml'].replace('QA conjunto Voice','QA direct valid Voice').encode()})
 dlg.wait_for(timeout=10000);assert 'vOiCe' in dlg.locator('option:checked').inner_text();dlg.get_by_role('button',name='Usar pista seleccionada').click()
 pg.locator('#scoreMetadataDialog').wait_for(timeout=10000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(timeout=10000)
 print('PASS existing mixed-case Voice suggested correctly, tied notes preserved',flush=True)
 b.close()
