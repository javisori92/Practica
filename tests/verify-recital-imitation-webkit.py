import sys, os
from playwright.sync_api import sync_playwright
import json
with sync_playwright() as pw:
 b=pw.webkit.launch(**({'executable_path':os.environ['PRACTICA_WEBKIT_PATH']} if os.environ.get('PRACTICA_WEBKIT_PATH') else {}))
 pg=b.new_page(viewport={'width':390,'height':844},device_scale_factor=1,has_touch=True,is_mobile=True,accept_downloads=True)
 pg.set_default_timeout(20000)
 errors=[];pg.on('pageerror',lambda e: errors.append(str(e)));pg.on('dialog',lambda d:d.accept())
 pg.goto(sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8772/index.html',wait_until='domcontentloaded')
 pg.locator('input[name=name]').fill('QA local');pg.locator('select[name=instrument]').select_option('piano')
 with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
 pg.locator('#homePage [data-flow=recital]').click();pg.locator('#pieces [data-piece=demo]').click()
 pg.locator('#recitalRecordChoice').check()
 pg.locator('#setupStart').click();pg.locator('#scoreIntroStart').click()
 pg.wait_for_function("document.body.classList.contains('live-session')")
 pg.wait_for_timeout(4200)
 pg.keyboard.down('a');pg.wait_for_timeout(200);pg.keyboard.up('a')
 pg.wait_for_timeout(200)
 pg.wait_for_timeout(8000)
 pg.wait_for_function("async()=> (await PracticaRecitalRecordings.list()).length===1")
 r=pg.evaluate("async()=> (await PracticaRecitalRecordings.exportState())[0]")
 assert r['input']=='touch' and r['notes'] and r['notes'][0]['endMs']>=r['notes'][0]['startMs']
 assert r['notes'][0]['velocity'] is None
 pg.wait_for_timeout(3000)
 # Open home and library via actual application flow
 pg.locator('#navHome').click()
 pg.locator('#recitalRecordingsOpen').click()
 pg.locator('#rrList button').first.click()
 assert pg.locator('#rrCanvas').is_visible()
 pg.locator('#rrScoreChoice').check()
 pg.wait_for_function("document.querySelector('#rrScoreHost svg') || (!document.querySelector('#rrScoreChoice').checked && !document.querySelector('#rrScoreStatus').hidden)")
 status=pg.locator('#rrScoreStatus').inner_text();print('Reference:',status,flush=True)
 assert pg.locator('#rrScoreHost svg').count()==1,status
 line=pg.locator('#rrScoreHost svg line[vector-effect=non-scaling-stroke]').last;assert line.count()>=1;before=line.get_attribute('x1')
 pg.locator('#rrProgress').evaluate("n=>{n.value=1200;n.dispatchEvent(new Event('input',{bubbles:true}))}")
 assert line.get_attribute('x1')!=before
 pg.locator('#rrScoreChoice').uncheck()
 with pg.expect_download() as e:pg.locator('#rrImitateExport').click()
 exported=json.load(open(e.value.path()));assert exported['format']=='practica-piano-libre';assert exported['notes'];assert exported['notes'][0]['startMs']==r['notes'][0]['startMs'];assert exported['notes'][0]['endMs']==r['notes'][0]['endMs']

 pg.locator('#rrQuantize').click()
 pg.wait_for_function("async()=> (await PracticaRecitalRecordings.list()).length===2")
 pg.locator('#rrPlay').click();pg.wait_for_timeout(450)
 with pg.expect_download() as e:pg.locator('#rrDownload').click()
 exported=e.value.path();original=json.load(open(exported))
 pg.locator('#rrImportFile').set_input_files(str(exported))
 pg.wait_for_function("async()=> (await PracticaRecitalRecordings.list()).length===3")
 assert pg.evaluate("async()=>new Set((await PracticaRecitalRecordings.list()).map(r=>r.id)).size") == 3
 pg.locator('#rrImitateSave').click();pg.locator('#pianoFreeDialog').wait_for(state='visible');assert pg.locator('#pfLibrary option').count()>=1;pg.locator('#pfClose').click()
 # Store a tiny synthetic byte payload to exercise audio-BLOB persistence;
 # this is not a recorded or playable audio sample.
 pg.evaluate('''async()=>{const r=(await PracticaRecitalRecordings.list())[0];await PracticaRecitalRecordings.save({...r,id:'fixture-audio',input:'mic',notes:[],pedal:[],detected:[],audio:{mime:'audio/webm',startMs:-123.5,blob:new Blob([new Uint8Array([0,31,255,42])],{type:'audio/webm'})}})}''')
 pg.locator('#micSettingsOpen').click();pg.locator('#settingsTab-backup').click()
 with pg.expect_download() as e:pg.get_by_text('Guardar copia total',exact=True).click()
 f=e.value.path();j=json.load(open(f));assert len(j['interpretations'])==4; assert next(x for x in j['interpretations'] if x['id']=='fixture-audio')['audio']['base64']=='AB//Kg=='
 pg.evaluate('PracticaRecitalRecordings.restoreState([])')
 pg.locator('#deviceBackupWidget input[type=file]').set_input_files(str(f))
 with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Confirmar restauración').click()
 pg.wait_for_function("async()=> (await PracticaRecitalRecordings.list()).some(r=>r.id==='fixture-audio')")
 audio=pg.evaluate("async()=>{const r=(await PracticaRecitalRecordings.list()).find(r=>r.id==='fixture-audio');return {bytes:Array.from(new Uint8Array(await r.audio.blob.arrayBuffer())),offset:r.audio.startMs}}");assert audio=={'bytes':[0,31,255,42],'offset':-123.5}
 pg.evaluate("async()=>{const r=(await PracticaRecitalRecordings.list()).find(r=>r.input==='touch');await PracticaRecitalRecordings.save({...r,id:'orphaned-fixture',pieceId:'absent-score',title:'Original ausente'})}")
 pg.locator('#recitalRecordingsOpen').click();pg.get_by_role('button',name='Original ausente',exact=False).click()
 pg.locator('#rrScoreChoice').click();pg.wait_for_function("!document.querySelector('#rrScoreChoice').checked && !document.querySelector('#rrScoreStatus').hidden")
 assert 'ya no está' in pg.locator('#rrScoreStatus').inner_text();assert pg.locator('#rrCanvas').is_visible()
 assert not errors,errors
 print('PASS WebKit recital opt-in keyboard capture, library, quantization copy, playback and backup through settings')
 b.close()
