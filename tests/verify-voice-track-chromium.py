"""Synthetic original ensemble: exact principal provenance, direct and custom, portable reimport."""
import os,sys,json
from pathlib import Path
from playwright.sync_api import sync_playwright
from xml.etree import ElementTree as ET
xml='''<score-partwise version="4.0"><work><work-title>QA principal conjunto</work-title></work><part-list><score-part id="A"><part-name>Trumpet</part-name><score-instrument id="A1"><instrument-name>Trumpet</instrument-name></score-instrument><midi-instrument id="A1"><midi-channel>1</midi-channel><midi-program>57</midi-program></midi-instrument></score-part><score-part id="B"><part-name>Flute</part-name><score-instrument id="B1"><instrument-name>Flute</instrument-name></score-instrument><midi-instrument id="B1"><midi-channel>2</midi-channel><midi-program>74</midi-program></midi-instrument></score-part></part-list>'''
def attrs(trans=''):return '<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef>'+trans+'</attributes>'
def note(step,chord=False,tie=''):
 return '<note>'+('<chord/>' if chord else '')+f'<pitch><step>{step}</step><octave>4</octave></pitch><duration>16</duration>'+ (f'<tie type="{tie}"/>' if tie else '')+'<voice>1</voice><type>whole</type>'+ (f'<notations><tied type="{tie}"/></notations>' if tie else '')+'</note>'
xml+='<part id="A"><measure number="1">'+attrs('<transpose><diatonic>-1</diatonic><chromatic>-2</chromatic></transpose>')+note('C',tie='start')+note('E',True,'start')+'</measure><measure number="2">'+note('C',tie='stop')+note('E',True,'stop')+'</measure></part>'
xml+='<part id="B"><measure number="1">'+attrs()+note('D')+'</measure><measure number="2">'+note('G')+'</measure></part></score-partwise>'
def f(name,body):return {'name':name,'mimeType':'application/xml','buffer':body}
instrumentation="""Object.defineProperty(window,'PracticaArcade',{configurable:true,get(){return this.__arcadeApi},set(v){if(v?.mount){const mount=v.mount;v.mount=function(options){const api=mount({...options,getAudio:(...args)=>{const a=options.getAudio(...args);window.__arcadeAudio=a;return a;},sound:(...args)=>{(window.__sounds??=[]).push({m:args[0],at:args[1],kind:args[3],strict:args[6]?.principalOnlySound});return options.sound(...args)}});const open=api.open;api.open=(chart,id)=>{window.__lastChart=chart;return open(chart,id)};return api}}this.__arcadeApi=v}});"""
def profile(browser,w,h,inst):
 pg=browser.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=True,is_mobile=True,accept_downloads=True)
 pg.add_init_script(instrumentation)
 pg.goto(sys.argv[1],wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA local');pg.locator('select[name=instrument]').select_option(inst)
 with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
 pg.wait_for_timeout(300)
 if pg.locator('#pianoSoundWelcome').is_visible():pg.locator('#pianoSoundWelcomeKeep').click()
 return pg
def sheet_save(pg):
 pg.locator('#scoreMetadataDialog').wait_for(timeout=15000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(timeout=15000)
def leave_sheet(pg):
 pg.locator('#sheetViewer').evaluate('d=>d.close()');pg.locator('#catalogBack').click()
def chart(pg,title):
 pg.locator('#homeArcade').click();pg.locator('#pieces [data-piece]').filter(has_text=title).click()
 pg.locator('#arcadeIntroTitle').wait_for(timeout=15000);assert not pg.locator('.ensemble-source-dialog').is_visible()
 assert 'Piano' in pg.locator('#arcadeTimbre').inner_text()
 return pg.evaluate("""()=>{const c=window.__lastChart;return {code:c.code,strict:c.principalOnlySound,notes:c.sourceTargets.map(n=>[n.midi,n.beat,n.duration]),backing:c.backing.map(n=>[n.midi,n.beat,n.duration,n.timbre]).sort((a,b)=>a[1]-b[1]||a[0]-b[0]),continuations:c.continuations}}""")
with sync_playwright() as pw:
 path=sys.argv[2] if len(sys.argv)>2 else os.environ.get('CHROMIUM_EXECUTABLE')
 b=pw.chromium.launch(executable_path=path if path and Path(path).exists() else None,args=['--no-sandbox'])
 for w,h in [(390,844),(1024,768)]:
  pg=profile(b,w,h,'trumpet');errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
  pg.locator('#homePage [data-page=library]').click()
  pg.locator('#files').set_input_files(f('ensemble.musicxml',xml.encode()))
  dlg=pg.locator('.ensemble-source-dialog');dlg.wait_for();assert 'Melodía principal de Arcade' in dlg.inner_text()
  assert 'Flute' in dlg.locator('option:checked').inner_text()
  dlg.locator('select').select_option(label='Trumpet');dlg.get_by_role('button',name='Usar pista seleccionada').click()
  sheet_save(pg)
  if w==390:
   pg.locator('#sheetShareMenu').click()
   with pg.expect_download(timeout=10000) as raw:
    pg.locator('#librarySheetActions').get_by_role('button',name='Exportar original').click()
   assert Path(raw.value.path()).read_bytes()==xml.encode()
  leave_sheet(pg)
  c=chart(pg,'QA principal conjunto')
  assert c['strict'] and c['notes']==[[62,0,8]],c
  assert [n[:3] for n in c['backing']]==[[58,0,8],[62,0,4],[67,4,4]],c
  assert not c['continuations'],c
  print('direct chart verified',w,h,flush=True)
  if w==390:
   pg.locator('#arcadeStart').click();pg.locator('#tuneBegin').click(timeout=45000);pg.locator('#arcadeGame').wait_for(timeout=15000)
   pg.locator('#arcadeKeyboard button[data-midi="60"]').tap()
   assert pg.evaluate("()=>!(window.__sounds||[]).some(e=>e.kind==='key')"),'unmatched key sounded'
   pg.wait_for_function("()=>{const clicks=window.__sounds.filter(x=>x.kind==='click');const last=Math.max(...clicks.map(x=>x.at));return clicks.length&&window.__arcadeAudio.currentTime>=last+window.__lastChart.lead.unit-.02}",timeout=10000)
   pg.locator('#arcadeKeyboard button[data-midi="62"]').tap()
   pg.wait_for_function("()=>window.__sounds.some(e=>e.kind==='key'&&e.m===62&&e.strict)",timeout=3000)
   print('strict correct-note audio gate verified',flush=True)
  # The identical flute concert unison is retained intentionally: only the selected source's top note is assigned.
  pg.locator('#arcadeDialog').evaluate('d=>d.close()') if pg.locator('#arcadeDialog').count() else pg.locator('#arcadeLobby').evaluate('e=>e.closest("dialog").close()')
  pg.locator('#catalogBack').click()
  pg.locator('#homePage [data-page=library]').click()
  # Import same arrangement with a distinct title and choose custom.
  changed=xml.replace('QA principal conjunto','QA personalizada')
  pg.locator('#files').set_input_files(f('custom.musicxml',changed.encode()));dlg.wait_for()
  dlg.locator('select').select_option(label='Trumpet');dlg.get_by_role('button',name='Personalizar melodía').click()
  ed=pg.get_by_role('dialog',name='Editor multiinstrumental');ed.wait_for()
  ed.get_by_label('Pista de origen').select_option(label='Trumpet');ed.get_by_label('Desde').select_option('0');ed.get_by_label('Hasta').select_option('0')
  ed.get_by_role('button',name='Copiar compases a la melodía').click()
  assert '1 notas' in ed.inner_text(),ed.inner_text()
  pg.once('dialog',lambda msg:msg.accept());ed.get_by_label('Pista de origen').select_option(label='Flute');ed.get_by_label('Desde').select_option('1');ed.get_by_label('Hasta').select_option('1');ed.get_by_role('button',name='Copiar compases a la melodía').click()
  assert '2 notas' in ed.inner_text() and '2 fragmentos' in ed.inner_text(),ed.inner_text()
  pg.evaluate("()=>{window.showSaveFilePicker=undefined}")
  with pg.expect_download(timeout=10000) as dl:ed.get_by_role('button',name='Guardar o compartir MusicXML completo…').click()
  music=Path(dl.value.path()).read_bytes();doc=ET.fromstring(music)
  assert [x.findtext('part-name') for x in doc.findall('part-list/score-part')]==['Trumpet','Flute','Melodía Arcade']
  conf=json.loads(doc.find(".//miscellaneous-field[@name='practica-arcade-principal-v1']").text);assert conf['kind']=='custom' and len(conf['cuts'])==2,conf
  assert [[x['midi'],x['lo'],x['hi']] for x in conf['cuts']]==[[64,0,4],[67,4,8]],conf
  # Original tied parts untouched in exported MusicXML.
  original=ET.fromstring(changed)
  assert all(ET.tostring(doc.find("part[@id='"+i+"']"))==ET.tostring(original.find("part[@id='"+i+"']")) for i in ['A','B'])
  ed.get_by_role('button',name='Guardar en repertorio').click()
  # The same notes/import fingerprint can trigger duplicate choice; preserve both editions.
  if pg.locator('#duplicateScoreDialog').is_visible():pg.locator('#duplicateScoreDialog').evaluate('d=>d.close("keep")')
  sheet_save(pg)
  # Export full portable score. Some sheet toolbars move this action into overflow; invoke its public button.
  pg.locator('#sheetShareMenu').click()
  with pg.expect_download(timeout=10000) as lesson:
   pg.locator('#librarySheetActions').get_by_role('button',name='Exportar lección').click()
  portable=Path(lesson.value.path()).read_bytes()
  leave_sheet(pg);custom=chart(pg,'QA personalizada')
  assert custom['strict'] and custom['notes']==[[62,0,4],[67,4,4]],custom
  assert [n[:3] for n in custom['backing']]==[[58,0,8],[62,0,4],[62,4,4]],custom
  assert not custom['continuations'],custom
  assert not errs,errs
  rg=profile(b,w,h,'flute');rg.locator('#homePage [data-page=library]').click();rg.locator('#files').set_input_files({'name':'test.practica-libro','mimeType':'application/json','buffer':portable})
  rg.locator('#pieces').get_by_text('QA personalizada').wait_for(timeout=20000)
  assert not rg.locator('.ensemble-source-dialog').is_visible()
  rg.locator('#catalogBack').click();reopened=chart(rg,'QA personalizada');assert reopened==custom,(reopened,custom)
  # Direct MusicXML reimport also restores the recorded arrangement exactly.
  mg=profile(b,w,h,'voice');mg.locator('#homePage [data-page=library]').click();mg.locator('#files').set_input_files(f('shared.musicxml',music));sheet_save(mg);assert not mg.locator('.ensemble-source-dialog').is_visible()
  leave_sheet(mg);shared=chart(mg,'QA personalizada');assert shared==custom,(shared,custom)
  print('PASS direct principal, custom tied fragments, retained unison, portable/MusicXML identical key chart',w,h,flush=True)
  rg.close();mg.close();pg.close()
 b.close()
