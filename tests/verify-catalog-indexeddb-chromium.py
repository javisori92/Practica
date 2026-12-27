"""Upgrade an actual old library on the same origin with nearly full localStorage."""
from pathlib import Path
import tempfile,sys
from playwright.sync_api import sync_playwright
old,new,exe=sys.argv[1:4] # serve both app versions from the same origin
def xml(title,count):
 notes=''.join(f'<note><pitch><step>{"CDEFGAB"[i%7]}</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note>' for i in range(4))
 attr='<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>'
 return '<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>'+title+'</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">'+''.join(f'<measure number="{i+1}">'+(attr if i==0 else '')+notes+'</measure>' for i in range(count))+'</part></score-partwise>'
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 path=Path(tmp);a=path/'old.musicxml';a.write_text(xml('QA repertorio anterior',16));b=path/'new.musicxml';b.write_text(xml('QA repertorio nuevo',40))
 browser=pw.chromium.launch(executable_path=exe,args=['--no-sandbox','--mute-audio'])
 page=browser.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block',accept_downloads=True);errors=[]
 page.on('pageerror',lambda e:errors.append(e.stack));page.set_default_timeout(60000)
 page.goto(old,wait_until='domcontentloaded');page.locator('input[name=name]').fill('QA migración');page.locator('select[name=instrument]').select_option('piano');page.get_by_role('button',name='Crear usuario').click()
 if page.locator('#pianoSoundWelcomeKeep').is_visible():page.locator('#pianoSoundWelcomeKeep').click()
 def add(file):
  page.locator('#homePage [data-page=library]').click();page.locator('#files').set_input_files(str(file));page.locator('#scoreMetadataDialog').wait_for();page.locator('#scoreMetadataSave').click();page.locator('#sheetViewer').wait_for();page.locator('#sheetViewer').evaluate('d=>d.close()');page.locator('#homeBrand').click()
 add(a)
 state=page.evaluate("""()=>{const catalog=JSON.parse(localStorage.getItem('pulso.v1.pieces')),users=PracticaProfileStore.createStore(localStorage,['piano']),id=users.current().id;users.setPrefs(id,'piano',{...users.prefs(id,'piano'),arcadeRecords:[{code:'QA',title:catalog[0].title,points:7654,best:9,when:1}]});return {catalog:localStorage.getItem('pulso.v1.pieces'),users:localStorage.getItem('pulso.users.v1'),org:localStorage.getItem('practica.library.organization.v1'),id:catalog[0].id};}""")
 before=page.evaluate("""async id=>{const s=await PulsoEngrave.original(id);return Array.from(s.originalFile.bytes)}""",state['id'])
 # Fill the obsolete quota, but leave enough for normal small preferences.
 fill=page.evaluate("""()=>{let lo=0,hi=8*1024*1024;while(hi-lo>1024){const mid=Math.floor((lo+hi)/2);try{localStorage.setItem('qa-filler','x'.repeat(mid));lo=mid}catch{hi=mid}}localStorage.setItem('qa-filler','x'.repeat(lo-4096));return lo;}""")
 page.goto(new,wait_until='domcontentloaded');page.wait_for_function("PracticaCatalog.store.rows().some(p=>p.title==='QA repertorio anterior') && localStorage.getItem('pulso.v1.pieces')===null")
 page.locator('#homePage').wait_for()
 assert page.evaluate('PracticaCatalog.store.peek()')==state['catalog']
 assert page.evaluate("localStorage.getItem('pulso.users.v1')")==state['users']
 assert page.evaluate("localStorage.getItem('practica.library.organization.v1')")==state['org']
 assert page.evaluate("async id=>Array.from((await PulsoEngrave.original(id)).originalFile.bytes)",state['id'])==before
 add(b)
 page.wait_for_function('PracticaCatalog.store.rows().length===2')
 assert page.evaluate("localStorage.getItem('pulso.v1.pieces')") is None
 # Confirm persistence and old-format backup compatibility.
 page.reload(wait_until='domcontentloaded');page.wait_for_function('PracticaCatalog.store.rows().length===2')
 page.locator('#homePage').wait_for()
 data=page.evaluate("""async()=>{const c=PracticaCatalog.store,B=PracticaDeviceBackup,b=await B.capture(localStorage,indexedDB,['repertoire','history','users'],new Set(['piano']),c);return {count:JSON.parse(b.storage['pulso.v1.pieces']).length,originals:Object.keys(b.originals).length,points:JSON.parse(b.storage['pulso.users.v1']).profiles[0].data.prefs.piano.arcadeRecords[0].points}}""")
 assert data=={'count':2,'originals':2,'points':7654},data
 # Prove a stale concurrent writer cannot overwrite the migrated catalog.
 stale=page.evaluate("""async()=>{const a=PracticaCatalog.store,b=PracticaCatalog.create({storage:localStorage,indexedDB}),raw=await a.read();await b.ready();await a.commit(raw,raw+' ');let rejected=false;try{await b.commit(raw,'[]')}catch{rejected=true}await a.commit(raw+' ',raw);return rejected;}""")
 assert stale
 # Reset/restore catalog through the same backup engine, without using the
 # full localStorage quota and without affecting the unrelated filler.
 restore=page.evaluate("""async()=>{const c=PracticaCatalog.store,B=PracticaDeviceBackup,available=new Set(['piano']),b=await B.capture(localStorage,indexedDB,['repertoire'],available,c),before=await B.snapshot(localStorage,c),sources=await B.readOriginals(indexedDB);await B.commit(localStorage,indexedDB,before,{...before,'pulso.v1.pieces':'[]'},sources,{},null,null,c);const empty=c.rows().length===0;const now=await B.snapshot(localStorage,c),p=B.plan(now,{},b,['repertoire'],'replace',available);await B.commit(localStorage,indexedDB,now,p.storage,{},p.originals,null,null,c);return {empty,restored:c.rows().length,legacy:localStorage.getItem('pulso.v1.pieces'),sources:Object.keys(await B.readOriginals(indexedDB)).length};}""")
 assert restore=={'empty':True,'restored':2,'legacy':None,'sources':2},restore
 assert not errors,errors
 print(f'PASS legacy migration, almost full localStorage ({fill} chars), new file import, reload, old-format backup, restore, stale writer protection; original bytes and record preserved.')
 browser.close()
