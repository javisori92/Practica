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
 for w,h in [(390,844),(1024,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=True,is_mobile=True)
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.goto(sys.argv[1],wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA local');pg.locator('select[name=instrument]').select_option('trumpet')
  with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('#homePage [data-page=library]').click()
  pg.locator('#files').set_input_files(file);dialog=pg.locator('.ensemble-source-dialog');dialog.wait_for();dialog.get_by_role('button',name='Descartar importación').click()
  assert not pg.locator('#scoreMetadataDialog').is_visible()
  dialog.wait_for(state='detached');pg.wait_for_timeout(150)
  pg.locator('#files').set_input_files(file);dialog.wait_for();dialog.get_by_role('button',name='Crear Voice en el editor').click()
  editor=pg.get_by_role('dialog',name='Editor multiinstrumental');editor.wait_for()
  editor.get_by_label('Pista de origen').select_option(label='Trumpet')
  editor.get_by_role('button',name='Copiar pista completa a Voice').click()
  assert '9 notas' in editor.inner_text(),editor.inner_text()
  # Copy one complete measure from the other instrument at the same position.
  pg.once('dialog',lambda msg: msg.accept())
  editor.get_by_label('Pista de origen').select_option(label='Flute')
  editor.get_by_label('Desde').select_option('2');editor.get_by_label('Hasta').select_option('2')
  editor.get_by_role('button',name='Copiar compases a Voice').click()
  assert 'Compases copiados a Voice' in editor.inner_text(),editor.inner_text()
  editor.get_by_role('button',name='Editar notas de Voice').click()
  pg.get_by_role('button',name='Guardar Voice y volver').wait_for()
  pg.get_by_role('button',name='Guardar Voice y volver').click()
  editor.wait_for()
  editor.get_by_role('button',name='Guardar en repertorio').click()
  pg.locator('#scoreMetadataDialog').wait_for(timeout=15000);pg.locator('#scoreMetadataSave').click()
  pg.locator('#sheetViewer').wait_for(timeout=15000)
  pg.locator('#sheetViewer').evaluate('d=>d.close()')
  pg.locator('#homeBrand').click()
  # Independent fixture verification from source parser + editor pure functions.
  result=pg.evaluate("""async text=>{
    const f=new File([text],'test.musicxml'),original=await PulsoImport.read(f),V=PracticaVoiceTrack,m=V.createDraft(text,original,[]);let notes=V.copyRange([],original.tracks[0].notes,0,9,-2);notes=V.copyRange(notes,original.tracks[1].notes,5,9,0);V.replaceVoice(m,V.generatedPart(m.doc,original,notes,m.id));const saved=await PulsoImport.read(new File([new XMLSerializer().serializeToString(m.doc)],'test.musicxml'));
    return {required:V.requiresVoice(original),voice:V.voiceIndex(saved),oldVoice:V.voiceIndex(original),original:original.tracks.slice(0,2).map(t=>t.notes.map(x=>[x.midi,x.beat,x.duration])),copied:saved.tracks.slice(0,2).map(t=>t.notes.map(x=>[x.midi,x.beat,x.duration])),reference:saved.tracks[V.voiceIndex(saved)].notes.map(n=>[n.midi,n.beat,n.duration]),starts:saved.notation.measureStarts,end:saved.notation.end};
  }""",xml)
  assert result['required'] and result['oldVoice']==-1 and result['voice']>=0,result
  assert result['original']==result['copied'],result
  assert [n[0] for n in result['reference']]==[58]*5+[67]*4,result
  assert result['starts']==[0,1,5] and result['end']==9,result
  print('voice draft exact timing and concert pitch',w,h,flush=True)
  pg.locator('#homePage [data-flow=lesson]').click()
  pg.locator('#pieces [data-piece]').filter(has_text='QA conjunto Voice').click();dialog.wait_for();dialog.get_by_role('button',name='Tocar con Trompeta').click()
  pg.locator('#track').wait_for();opts=pg.locator('#track option').all_text_contents();print('trumpet options',opts,flush=True)
  assert pg.locator('#track option:checked').inner_text()=='Trumpet',opts
  assert any('Flute' in t for t in opts),opts
  pg.locator('#lessonAdvanced > summary').click();pg.locator('#ensembleMixPanel summary').click()
  rows=pg.locator('#ensembleMixRows .ensemble-row').all_inner_texts()
  assert any('Flute' in r for r in rows) and not any('Voice' in r for r in rows),rows
  pg.locator('#backToCatalog').click();pg.locator('#pieces [data-piece]').filter(has_text='QA conjunto Voice').click();dialog.wait_for();dialog.get_by_role('button',name='Tocar con piano').click()
  pg.locator('#track').wait_for();opts=pg.locator('#track option').all_text_contents();assert any('Trumpet · Piano (tono real)'==o for o in opts),opts
  pg.locator('#homeBrand').click();pg.locator('#homePage [data-flow=recital]').click()
  pg.locator('#pieces [data-piece]').filter(has_text='QA conjunto Voice').click();dialog.wait_for();dialog.get_by_role('button',name='Tocar con piano').click()
  pg.locator('#recitalInput').wait_for();assert set(pg.locator('#recitalInput option').evaluate_all('(rows)=>rows.map(r=>r.value)'))>={'touch','mic','midi'}
  pg.locator('#homeBrand').click();pg.locator('#homeArcade').click();pg.locator('#pieces [data-piece]').filter(has_text='QA conjunto Voice').click();pg.locator('#arcadeIntroTitle').wait_for(timeout=15000)
  assert not dialog.is_visible()
  assert '9 notas' in pg.locator('#arcadeDetails').inner_text() and 'La3–Sol4' in pg.locator('#arcadeDetails').inner_text(),pg.locator('#arcadeDetails').inner_text()
  assert not errors,errors;print('PASS public import, edit, trumpet, piano and Arcade',w,h,flush=True);pg.close()
 b.close()
