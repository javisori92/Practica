"""Only current-rule marks in card/list catalogue, including unfolded repeats."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import tempfile,sys
url,exe=sys.argv[1:3]
with tempfile.TemporaryDirectory() as temp,sync_playwright() as pw:
 f=Path(temp)/'qa-repeat.musicxml'
 h='<score-partwise version="4.0"><work><work-title>QA repetida</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">'
 measures=[]
 for i,step in enumerate(['C','D','E','F'],1):
  a='<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>' if i==1 else ''
  l='<barline location="left"><repeat direction="forward"/></barline>' if i==1 else ''
  r='<barline location="right"><repeat direction="backward"/></barline>' if i==2 else ''
  measures.append(f'<measure number="{i}">{a}{l}<note><pitch><step>{step}</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>{r}</measure>')
 f.write_text(h+''.join(measures)+'</part></score-partwise>')
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox'])
 for width,height in [(390,844),(1024,768)]:
  pg=b.new_page(viewport={'width':width,'height':height},has_touch=width<1100,is_mobile=width<1000,service_workers='block');errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
  def hook(route):
   r=route.fetch();html=r.text();marker='})();\n</script>\n<script src="install-app.js'
   probe="""window.__qaSaveMarks=async()=>{const p=pieces.find(p=>p.title==='QA repetida'),v=await playbackNavigation(p);if(!v.navigation)throw Error('Missing repeat');const repeat=arcadeChart(v),raw=arcadeChart(p);if(raw.code===repeat.code)throw Error('Same code');const both=arcadeChart(pieces.find(x=>x.id==='qa-both')),old=arcadeChart(pieces.find(x=>x.id==='qa-old')),unrelated=arcadeChart(pieces.find(x=>x.id==='qa-other'));const rec=(c,title,points)=>({code:c,title,points,best:10,when:Date.now()});const rows=[rec(both.code,'QA actual',8000),rec(both.previousLockCode,'QA actual',9100),rec(old.previousLockCode,'QA antigua',7600),rec(repeat.code,'QA repetida',8800),rec(unrelated.code,'QA sin marca',9900)];const prefs=instrumentPrefs('piano');prefs.arcadeRecords=rows;userStore.setPrefs(currentUser.id,'piano',prefs);return rows;};"""
   assert marker in html;route.fulfill(response=r,body=html.replace(marker,probe+marker))
  pg.route(lambda s:s.rstrip('/')==url.rstrip('/'),hook)
  pg.goto(url,wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA marcas');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click();pg.wait_for_function("typeof __qaSaveMarks==='function'")
  if pg.locator('#pianoSoundWelcomeKeep').is_visible():pg.locator('#pianoSoundWelcomeKeep').click()
  pg.evaluate("""()=>{const rows=[['qa-both','QA actual',60],['qa-old','QA antigua',63],['qa-other','QA diferente',65],['qa-empty','QA sin marca',67]].map(([id,title,midi])=>({id,title,author:'QA',diff:'Fácil',bpm:120,meter:[4,4],tracks:[{name:'Melodía',notes:[{midi,beat:0,duration:1},{midi:midi+2,beat:1,duration:1}]}]}));localStorage.setItem('pulso.v1.pieces',JSON.stringify(rows));}""")
  pg.reload(wait_until='domcontentloaded');pg.wait_for_function("typeof __qaSaveMarks==='function'")
  pg.locator('#homePage [data-page=library]').click();pg.locator('#files').set_input_files(str(f));pg.locator('#scoreMetadataDialog').wait_for(timeout=30000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(timeout=60000)
  pg.locator('#sheetViewer').evaluate('d=>d.close()')
  records=pg.evaluate('__qaSaveMarks()');assert len(records)==5
  pg.reload(wait_until='domcontentloaded');pg.wait_for_function("typeof __qaSaveMarks==='function'");pg.locator('#homePage [data-flow=arcade]').click();pg.wait_for_function("document.body.dataset.page==='catalog'")
  def check(mode):
   pg.locator(f'[data-library-view={mode}]').click()
   sel='#pieces' if mode=='cards' else '#libraryListRows'
   button=lambda title:pg.locator(sel+' [data-piece]').filter(has_text=title).first
   a=button('QA actual');old=button('QA antigua');repeat=button('QA repetida');empty=button('QA sin marca')
   pg.wait_for_function("""([sel])=>[...document.querySelectorAll(sel+' [data-piece]')].some(e=>e.textContent.includes('QA repetida')&&e.textContent.includes('8800')||e.textContent.includes('QA repetida')&&e.textContent.includes('8.800'))""",arg=[sel],timeout=60000)
   def normalized(locator):return locator.inner_text().replace('.','')
   assert '8000' in normalized(a) and '9100' not in normalized(a) and 'Anterior' not in normalized(a),normalized(a)
   assert not old.locator('.personal-best,.list-best').count(),normalized(old)
   assert '8800' in normalized(repeat) and 'Anterior' not in normalized(repeat),normalized(repeat)
   assert not empty.locator('.personal-best,.list-best').count(),normalized(empty)
   print('PASS',width,height,mode,'current only, historical hidden, repeated current, incompatible title excluded',flush=True)
  check('cards');check('list')
  assert not errors,errors;pg.close()
 b.close()
