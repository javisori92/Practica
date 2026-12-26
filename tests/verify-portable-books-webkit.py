from playwright.sync_api import sync_playwright
from pathlib import Path
import json,base64,hashlib
import sys,subprocess
# Generate only original synthetic isolated notes, never user score files.
subprocess.run(["node",str(Path(__file__).with_name("make-portable-book-fixture.cjs"))],check=True)
fixture=Path('/tmp/qa-portable-book.practica-libro')
manifest=json.loads(fixture.read_text())
with sync_playwright() as pw:
 b=pw.webkit.launch(headless=True)
 pg=b.new_page(viewport={'width':414,'height':896},device_scale_factor=2,has_touch=True,is_mobile=True,accept_downloads=True)
 errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
 pg.goto(sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8793/',wait_until='domcontentloaded')
 pg.locator('input[name=name]').fill('QA Libros');pg.locator('select[name=instrument]').select_option('flute');pg.get_by_role('button',name='Crear usuario').click()
 pg.locator('[data-page="library"]').click()
 pg.locator('#libraryListOptions').click()
 pg.locator('#libraryManagement summary').click()
 pg.get_by_role('button',name='Importar libro').wait_for(timeout=10000)
 pg.evaluate("""()=>localStorage.setItem('pulso.v1.scores',JSON.stringify([{pieceId:'old',title:'Keep',total:42}]))""")
 before=pg.evaluate("()=>localStorage.getItem('pulso.v1.scores')")
 picker=pg.locator('input[aria-label="Importar libro Práctica"]')
 assert picker.get_attribute('accept') is None
 picker.set_input_files(str(fixture))
 pg.wait_for_function("()=>PracticaLibraryFolders.state().folders.some(f=>f.name==='Libro QA portable')",timeout=30000)
 def inspect(): return pg.evaluate("""()=>({state:PracticaLibraryFolders.state(),catalog:JSON.parse(localStorage.getItem('pulso.v1.pieces')),selected:PracticaLibraryFolders.current(),scores:localStorage.getItem('pulso.v1.scores')})""")
 d=inspect();assert len(d['catalog'])==2 and len(d['state']['folders'])==2 and d['scores']==before,d
 assert d['state']['folders'][0]['description']==manifest['book']['description'],d
 ids=[p['id'] for p in d['catalog']]
 source=pg.evaluate("""async id=>{const p=await PulsoEngrave.original(id); const bytes=b=>Array.from(b);return {bytes:bytes(p.bytes),original:bytes(p.originalFile.bytes),name:p.originalFile.name};}""",ids[0])
 assert bytes(source['bytes'])==base64.b64decode(manifest['lessons'][0]['source']['bytes']) and bytes(source['original'])==bytes(source['bytes'])
 assert source['name']=='flute-raw.musicxml'
 # The real book action must download a manifest containing both original lessons.
 with pg.expect_download(timeout=20000) as event:pg.get_by_role('button',name='Exportar libro').click()
 export=event.value;out=json.loads(Path(export.path()).read_text())
 assert len(out['lessons'])==2 and out['book']['author']=='Autor QA' and out['lessons'][0]['meta']['description']=='Revisar respiración.' and out['lessons'][0]['source']['bytes']==manifest['lessons'][0]['source']['bytes']
 # Duplicate book import adds independent ids and keeps old rankings.
 picker.set_input_files(str(fixture));pg.wait_for_function("()=>PracticaLibraryFolders.state().folders.some(f=>f.name==='Libro QA portable (2)')",timeout=30000)
 d2=inspect();assert len(d2['catalog'])==4 and len(set(p['id'] for p in d2['catalog']))==4 and d2['scores']==before
 # Reject corrupted manifest without any writes.
 picker.set_input_files('/tmp/qa-portable-bad.practica-libro')
 pg.wait_for_timeout(1200)
 assert inspect()==d2
 # Force organization failure after catalog commit and verify rollback.
 pg.evaluate("""()=>{const old=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key===PracticaLibraryFolders.KEY)throw new DOMException('QA quota','QuotaExceededError');return old.call(this,key,value)}}""")
 picker.set_input_files(str(fixture));pg.wait_for_timeout(2000)
 assert inspect()==d2,inspect()
 count=pg.evaluate("""async()=>await new Promise((ok,no)=>{const r=indexedDB.open('pulso-originals',1);r.onsuccess=()=>{const q=r.result.transaction('scores').objectStore('scores').count();q.onsuccess=()=>{ok(q.result);r.result.close()};q.onerror=no};r.onerror=no})""")
 assert count==4,count
 assert not errors,errors
 print('WebKit 414×896 portable UI: 2 score lessons incl nested section, exact original and manifest export, duplicate copy with fresh IDs, invalid manifest no writes, quota rollback incl IndexedDB, old scores unchanged.',flush=True)
 b.close()
