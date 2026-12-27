from playwright.sync_api import sync_playwright
import json, sys
with sync_playwright() as pw:
 b=pw.webkit.launch()
 page=b.new_page(viewport={'width':390,'height':844},accept_downloads=True)
 errors=[]
 page.on('pageerror',lambda e: errors.append(str(e)))
 page.on('dialog',lambda d:d.accept())
 page.add_init_script("""if(!sessionStorage.getItem('seeded')){
 sessionStorage.setItem('seeded','yes');localStorage.setItem('pulso.users.v1', JSON.stringify({version:1,activeId:'test',profiles:[{id:'test',name:'Prueba',instrument:'piano',createdAt:1,data:{scores:[{profileId:'test',attemptId:'one',total:100,title:'Prueba'}],attempts:[],expression:[],prefs:{piano:{arcadeRecords:[{code:'AR5-x',points:10,best:1}],showNoteNames:true}}}}]})); localStorage.setItem('otherapp','safe');
 }""")
 page.goto((sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8769/'),wait_until='domcontentloaded')
 page.locator('#deviceBackupWidget').wait_for(state='attached')
 page.evaluate('''async()=>{const xml='<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>D</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note></measure></part></score-partwise>';const f=new File([xml],'original.musicxml'),p=await PulsoImport.read(f);p.id='test-piece';p.title='Fixture';p.author='Partitura importada';PracticaDifficulty.stamp(p);await PracticaCatalog.store.commit(await PracticaCatalog.store.read(),JSON.stringify([p]));await PracticaDeviceBackup.writeOriginals(indexedDB,{'test-piece':{format:'musicxml',bytes:btoa(xml),originalFile:{name:'original.musicxml',bytes:btoa(xml)}}});localStorage.setItem('pulso.v1.oldSetting','true')}''')
 page.locator('#micSettingsOpen').click()
 page.locator('#settingsTab-backup').click()
 page.get_by_text('Guardar copia total',exact=True).wait_for(state='visible')
 with page.expect_download() as e:page.get_by_text('Guardar copia total',exact=True).click()
 f=e.value.path();j=json.load(open(f));assert 'pulso.users.v1' in j['storage'];assert 'test-piece' in j['originals'];assert j['originals']['test-piece']['originalFile']['bytes']==j['originals']['test-piece']['bytes']
 page.get_by_text('Restablecer datos',exact=True).click()
 page.locator('input[placeholder="BORRAR HISTORIAL"]').fill('BORRAR HISTORIAL')
 with page.expect_navigation(wait_until='domcontentloaded'):page.get_by_role('button',name='Borrar puntuaciones e historial',exact=True).click()
 page.evaluate('window.PracticaAppReady')
 page.wait_for_function("""JSON.parse(localStorage.getItem('pulso.users.v1')).profiles[0].data.scores.length===0""")
 assert page.evaluate("localStorage.getItem('otherapp')")=='safe'
 page.locator('#micSettingsOpen').click();page.locator('#settingsTab-backup').click();
 page.locator('#deviceBackupWidget input[type=file]').set_input_files(str(f))
 page.get_by_role('button',name='Confirmar restauración').wait_for()
 with page.expect_navigation(wait_until='domcontentloaded'):page.get_by_role('button',name='Confirmar restauración').click()
 page.evaluate('window.PracticaAppReady')
 page.wait_for_function("""JSON.parse(localStorage.getItem('pulso.users.v1')).profiles[0].data.scores.length===1""")
 assert page.evaluate("localStorage.getItem('otherapp')")=='safe'
 page.locator('#micSettingsOpen').click();page.locator('#settingsTab-backup').click();page.get_by_text('Restablecer datos',exact=True).click()
 page.locator('input[placeholder="BORRAR TODO"]').fill('BORRAR TODO')
 with page.expect_navigation(wait_until='domcontentloaded'):page.get_by_role('button',name='Restablecer todo',exact=True).click()
 page.evaluate('window.PracticaAppReady')
 page.wait_for_function("localStorage.getItem('pulso.users.v1')===null")
 page.wait_for_load_state('domcontentloaded')
 assert page.evaluate("localStorage.getItem('otherapp')")=='safe'
 assert page.evaluate("localStorage.getItem('pulso.v1.oldSetting')") is None
 assert page.evaluate("PracticaCatalog.store.peek()") is None
 assert page.evaluate("async()=>Object.keys(await PracticaDeviceBackup.readOriginals(indexedDB)).length") == 0
 page.get_by_role('button',name='Restaurar copia del dispositivo',exact=True).click()
 page.locator('#deviceBackupWidget input[type=file]').set_input_files(str(f))
 page.get_by_role('button',name='Confirmar restauración').wait_for()
 with page.expect_navigation(wait_until='domcontentloaded'):page.get_by_role('button',name='Confirmar restauración').click()
 page.evaluate('window.PracticaAppReady')
 page.wait_for_function("JSON.parse(localStorage.getItem('pulso.users.v1')||'{}').profiles?.[0]?.data.scores.length===1")
 assert page.evaluate("localStorage.getItem('otherapp')")=='safe'
 assert not errors,errors
 print('PASS iPhone-sized browser original-byte export, selective reset, restore and full reset via settings; errors:',errors[:8])
 b.close()
