"""Real file parser, portable codec, Arcade chart, linked-sheet actions and IndexedDB."""
import sys,tempfile,threading,http.server,functools,shutil
from pathlib import Path
from playwright.sync_api import sync_playwright
exe=sys.argv[1];s=Path('dist/index.html').read_text()
def extract(start,end):
 i=s.index(start);return s[i:s.index(end,i)]
i=s.index('globalThis.PulsoImport=');parser=s[s.rfind('<script>',0,i)+8:s.index('</script>',i)]
i=s.index('function validMeter(v)');clock=s[s.rfind('(function(root)',0,i):s.index('</script>',s.index('root.PulsoTimeline=',i))]
helper=extract('const linkedArcadeSources=new WeakMap();','async function deleteImportedScore()')
chart=extract('function arcadeChart(p,selection=null)','// The catalogue shows only marks')
nav=extract('const navigationVariants=new WeakMap();','const writtenKeyLoads=')
# Real modules; only audio/large score renderer not needed in this link test.
files=['arcade-link.js','arcade-parc.js','portable-books.js','piano-arcade.js','catalog-store.js','score-difficulty.js','score-metadata.js','import-revisions.js','score-nav.js']
stub='''const $=id=>document.getElementById(id),item=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e},btn=(text,fn,cls)=>{const b=item('button',text,cls);b.onclick=fn;return b};
let importingScore=false,session=null,hearing=false,readerPiece=null,imported=[],pieces=[],messages=[],refreshes=0;const PulsoBank={songs:[]},catalogStore=PracticaCatalog.store,scoreMetadata=PracticaScoreMetadata,arcadeClassCache=new WeakMap(),arcadeCatalogRoutes=new WeakMap();const tell=m=>messages.push(m),renderLibrary=()=>refreshes++,pianoHands=()=>[];const originals=new Map(),namesByInstrument=new Map([['piano','Piano']]);let page='library',flowMode='';const go=v=>{page=v},chooseLibraryCollection=()=>{},showSheet=id=>{readerPiece=pieces.find(p=>p.id===id);syncArcadeLinkSheet(readerPiece)},hydrateSourceMetadata=async p=>p;const PulsoEngrave={original:async id=>originals.get(id)||null,remember:async(id,s)=>{originals.set(id,s);return true},forget:async id=>originals.delete(id),clear(){},navigationVisits:async()=>{throw Error('Fixture should not require repeat expansion')}};'''
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>button{padding:10px;margin:6px}dialog{max-width:90%;width:360px}button[hidden],p[hidden]{display:none}</style><button id="sheetLinkArcade">Vincular</button><button id="sheetPractice">Practicar</button><button id="sheetListen">Escuchar</button><button id="sheetPlayArcade" hidden>Jugar</button><button id="sheetExportParc">Exportar .parc</button><button id="arcadeImportParc">Importar .parc</button><button id="sheetEditCompact">Editor</button><p id="sheetArcadeLinkNotice" hidden></p><script>'+parser+'</script><script>'+clock+'</script>'+''.join(f'<script src="{f}"></script>' for f in files)+'<script>'+stub+'\n'+chart+'\n'+nav+'\n'+helper+'</script>'
def score(title,pitches):
 return f'''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>{title}</work-title></work><identification><creator type="composer">QA</creator></identification><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>'''+''.join(f'<note><pitch><step>{step}</step><octave>{octave}</octave></pitch><duration>1</duration><type>quarter</type></note>' for step,octave in pitches)+'</measure></part></score-partwise>'
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 root=Path(tmp);(root/'index.html').write_text(html);(root/'arcade.musicxml').write_text(score('Alternativa QA',[('C',4),('E',4),('G',5),('C',6)]));(root/'invalid.musicxml').write_text('<not-music/>')
 for f in files:shutil.copyfile(Path('dist')/f,root/f)
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=tmp));threading.Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/'
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox']);
 for w,h in [(390,844),(1024,768)]:
  p=b.new_page(viewport={'width':w,'height':h});errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.goto(url)
  p.evaluate('''async xml=>{await catalogStore.ready();const file=new File([xml],'original.musicxml'),p=await PulsoImport.read(file),source=await PulsoImport.notationSource(file);source.originalFile={name:file.name,bytes:new Uint8Array(await file.arrayBuffer())};p.id='original-qa';p.author='Partitura importada';p.diff='Difícil';p.title='Original QA';await PulsoEngrave.remember(p.id,source);await catalogStore.commit(catalogStore.peek(),JSON.stringify([p]));imported=[p];pieces=[p];readerPiece=p;syncArcadeLinkSheet(p);window.before=JSON.stringify(p);window.baseChart=arcadeChart(p).code}''',score('Original QA',[('C',4),('G',5),('E',5),('C',6)]))
  with p.expect_download(timeout=10000) as dl:p.locator('#sheetExportParc').click()
  direct=root/'direct.parc';dl.value.save_as(str(direct));assert p.evaluate('baseChart===arcadeChart(pieces[0]).code')
  import json
  raw=json.loads(direct.read_text());assert raw['full']['code']==p.evaluate('baseChart') and raw['compact'] is not None
  with p.expect_file_chooser() as fc:p.locator('#sheetLinkArcade').click()
  fc.value.set_files(str(root/'arcade.musicxml'));p.wait_for_function("!!pieces[0].arcadeVersion&&!importingScore",timeout=5000);assert p.evaluate("!!pieces[0].arcadeVersion"),p.evaluate("messages")
  result=p.evaluate('''async()=>{const p=pieces[0],stored=catalogStore.rows();const {arcadeVersion,...original}=p,child=arcadePlayable(p),c=arcadeChart(child),source=await originalForScore(child);return {same:JSON.stringify(original)===before,rows:stored.length,id:stored[0].id,level:original.diff,originalCode:arcadeChart(original).code,linkedCode:c.code,originalText:source.originalFile.name,notes:c.notes.length,title:PracticaArcadeLink.display(c,p).title,sourceText:new TextDecoder().decode(source.originalFile.bytes)}}''')
  assert result['same'] and result['rows']==1 and result['id']=='original-qa' and result['level']=='Difícil',result
  assert result['originalCode']!=result['linkedCode'] and result['title']=='Original QA' and result['originalText']=='arcade.musicxml' and result['notes']==4,result
  assert result['sourceText']==(root/'arcade.musicxml').read_text()
  assert p.evaluate("""async()=>{const child=arcadePlayable(pieces[0]),source=await originalForScore(child),meta={title:child.title,composer:child.composer||'',subtitle:child.subtitle||'',instruments:null,order:null};const json=await PracticaPortableBooks.packBatch([{meta,source,arcade:{meta,source}}]),rows=await PracticaPortableBooks.unpackBatch(json),restored=await buildLinkedArcade(rows[0].arcade.source,rows[0].arcade.meta);return arcadeChart(arcadePlayable({arcadeVersion:restored})).code===arcadeChart(child).code}""")
  assert p.locator('#sheetArcadeLinkNotice').is_visible() and p.locator('#sheetEditCompact').is_visible()
  # Export the actual linked challenge using the production button and
  # then import it as an independent Arcade-only library entry.
  with p.expect_download(timeout=10000) as dl:p.locator('#sheetExportParc').click()
  file=root/'shared.parc';dl.value.save_as(str(file));assert dl.value.suggested_filename.endswith('.parc');assert json.loads(file.read_text())['compact'] is not None
  with p.expect_file_chooser() as fc:p.locator('#arcadeImportParc').click()
  fc.value.set_files(str(file));p.wait_for_function("pieces.length===2&&!importingScore",timeout=5000)
  assert p.evaluate("pieces[0].arcadeOnly && pieces[0].arcadeParcSpec.compact.keys.length===4 && arcadeChart(pieces[0]).code===arcadeChart(arcadePlayable(pieces[1])).code")
  assert p.locator('#sheetPlayArcade').is_visible() and p.locator('#sheetPractice').is_hidden() and p.locator('#sheetListen').is_hidden()
  assert p.evaluate("catalogStore.rows().filter(p=>p.arcadeOnly).length") == 1
  with p.expect_file_chooser() as fc:p.locator('#arcadeImportParc').click()
  fc.value.set_files(str(file));p.wait_for_function("messages.at(-1)?.includes('ya está en tu biblioteca')&&!importingScore",timeout=5000);assert p.evaluate('pieces.length')==2
  p.evaluate("showSheet('original-qa')");p.locator('#sheetLinkArcade').click()
  with p.expect_file_chooser() as fc:p.get_by_role('button',name='Sustituir archivo').click()
  fc.value.set_files(str(file));p.wait_for_function("messages.at(-1)?.startsWith('Reto .parc vinculado')&&!importingScore",timeout=5000)
  assert p.evaluate("arcadeChart(arcadePlayable(pieces.find(p=>p.id==='original-qa'))).code===arcadeChart(pieces.find(p=>p.arcadeOnly)).code")
  assert not errors,errors;print(f'PASS {w}x{h}: .parc download, standalone import, no duplicate, exclusive Arcade, linked reimport exact challenge identity',flush=True);p.close()
 b.close();server.shutdown()
