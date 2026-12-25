"""Real WebKit browser, original synthetic exercise only. Run against dist."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import tempfile,time,sys
url=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8797/'
fixture=Path(tempfile.gettempdir())/'practica-cache-synthetic.musicxml'
title='QA cache de prueba'
xml=f'<score-partwise version="4.0"><work><work-title>{title}</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">'
for i in range(1,9):
    attrs='<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>' if i==1 else ''
    upper=''.join(f'<note><pitch><step>{n}</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>' for n in ('D','F','E','A'))
    lower='<note><pitch><step>A</step><octave>3</octave></pitch><duration>4</duration><voice>2</voice><type>whole</type><staff>2</staff></note>'
    xml+=f'<measure number="{i}">'+attrs+upper+'<backup><duration>4</duration></backup>'+lower+'</measure>'
fixture.write_text(xml+'</part></score-partwise>')
meta_js="""async()=>{const d=await new Promise((r,j)=>{const a=indexedDB.open('practica-engraved-cache',1);a.onsuccess=()=>r(a.result);a.onerror=()=>j(a.error)});try{return await new Promise((r,j)=>{const a=d.transaction('meta').objectStore('meta').getAll();a.onsuccess=()=>r(a.result);a.onerror=()=>j(a.error)})}finally{d.close()}}"""
geometry_js="""()=>[...document.querySelectorAll('#engravedImage svg path.Note')].map(e=>[e.getAttribute('transform'),e.getAttribute('d')])"""
def open_imported(pg):
    pg.locator('[data-page="library"]').click()
    pg.locator('button[data-piece]').filter(has_text=title).click()
    pg.locator('#sheetViewer').wait_for(state='visible')
def wait_cache(pg,id,count):
    for _ in range(100):
        if len([m for m in pg.evaluate(meta_js) if m['pieceId']==id])>=count:return
        pg.wait_for_timeout(100)
    raise AssertionError('Cache not written')
with sync_playwright() as p:
    browser=p.webkit.launch(headless=True)
    for w,h in [(414,896),(1024,768)]:
        context=browser.new_context(viewport={'width':w,'height':h},device_scale_factor=2,has_touch=True,is_mobile=True,service_workers='block')
        pg=context.new_page();errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
        pg.goto(url,wait_until='domcontentloaded')
        pg.locator('input[name=name]').fill('QA Cache');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
        pg.locator('[data-page="library"]').click();pg.locator('#files').set_input_files(str(fixture))
        pg.locator('#scoreMetadataDialog').wait_for(state='visible',timeout=20000);pg.locator('#scoreMetadataSave').click()
        pg.locator('#sheetViewer').wait_for(state='visible');pg.locator('#sheetPages img').first.wait_for(timeout=45000)
        piece_id=pg.locator('button[data-piece]').filter(has_text=title).get_attribute('data-piece')
        wait_cache(pg,piece_id,1)
        pg.locator('#sheetListen').click();pg.locator('#playerPlay').wait_for(state='visible',timeout=30000)
        pg.locator('#engravedImage svg path.Note').first.wait_for(timeout=45000);old=pg.evaluate(geometry_js);assert old
        wait_cache(pg,piece_id,2)
        assert pg.evaluate("()=>!!document.querySelector('script[src*=\"/engraving/\"]')")
        # New document; no engine initialization allowed on a cache hit.
        pg.reload(wait_until='domcontentloaded')
        start=time.monotonic();open_imported(pg);pg.locator('#sheetPages img').first.wait_for(timeout=15000);preview_ms=round((time.monotonic()-start)*1000)
        start=time.monotonic();pg.locator('#sheetListen').click();pg.locator('#engravedImage svg path.Note').first.wait_for(timeout=15000);practice_ms=round((time.monotonic()-start)*1000)
        assert pg.evaluate(geometry_js)==old
        assert not pg.evaluate("()=>!!document.querySelector('script[src*=\"/engraving/\"]')"),'Cache hit should not initialize engine'
        print(w,h,'reopen preview',preview_ms,'ms; player',practice_ms,'ms; identical geometry',len(old),'noteheads',flush=True)
        assert not errors,errors
        # Real IndexedDB expiry and deletion: age the derived entries only.
        pg.evaluate("""async id=>{const d=await new Promise(r=>{const q=indexedDB.open('practica-engraved-cache',1);q.onsuccess=()=>r(q.result)});await new Promise((r,j)=>{const t=d.transaction('meta','readwrite'),s=t.objectStore('meta'),q=s.getAll();q.onsuccess=()=>q.result.filter(m=>m.pieceId===id).forEach(m=>s.put({...m,lastUsed:Date.now()-8*86400000}));t.oncomplete=r;t.onerror=j});d.close()}""",piece_id)
        pg.reload(wait_until='domcontentloaded')
        for _ in range(50):
            if not any(m['pieceId']==piece_id for m in pg.evaluate(meta_js)):break
            pg.wait_for_timeout(100)
        assert not any(m['pieceId']==piece_id for m in pg.evaluate(meta_js))
        assert pg.evaluate("async id=>!!(await PulsoEngrave.original(id))?.bytes",piece_id)
        open_imported(pg);pg.locator('#sheetPages img').first.wait_for(timeout=45000);wait_cache(pg,piece_id,1)
        assert pg.evaluate("()=>!!document.querySelector('script[src*=\"/engraving/\"]')")
        assert not errors,errors
        context.close()
    browser.close()
