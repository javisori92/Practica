"""Exercise the actual engraved score selector and open() path with local MuseScore."""
import sys,tempfile,threading,http.server,functools,shutil,re
from pathlib import Path
from playwright.sync_api import sync_playwright
base=Path(__file__).resolve().parents[1]/'dist'; s=(base/'index.html').read_text()
i=s.index('globalThis.PulsoImport=')
parser=s[s.rfind('<script>',0,i)+8:s.index('</script>',i)]
eng=s[s.rfind('<script>',0,s.index("const tag='1.2.1'"))+8:s.index('</script>',s.index('window.PulsoEngrave={draftLayout'))]
# Preserve real markup, CSS, importer + engraving runtime; avoid loading unrelated audio resources.
html=re.sub(r'<script(?:\s[^>]*?)?>.*?</script>','',s,flags=re.S|re.I)
html=re.sub(r'<link\b[^>]*>','',html,flags=re.I)
html=re.sub(r'</body>.*$','',html,flags=re.S)
html+='''<style>#engraved{display:block!important;width:100%;height:500px}#engravedVertical{height:400px;width:100%;display:block}#engravedVertical[hidden]{display:none!important}.engraved-tools{display:flex!important}</style><script>document.body.classList.add("focus-mode");document.body.dataset.instrument="piano";document.body.dataset.flow="player";document.body.dataset.page="practice";document.querySelector('#engraved').hidden=false;</script><script>'''+parser+'</script><script src="webmscore.js"></script><script>'+eng+'</script></body>'
def score():
 attrs='<attributes><divisions>1</divisions><key><fifths>1</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>'
 notes=''.join(f'<note><pitch><step>{n}</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note>' for n in 'CADE')
 ms=''.join(f'<measure number="{i+1}">'+(attrs if i==0 else '')+('<print new-system="yes"/>' if i in (4,8) else '')+notes+'</measure>' for i in range(12))
 return '<score-partwise version="4.0"><work><work-title>Test layout</work-title></work><defaults><scaling><millimeters>7</millimeters><tenths>40</tenths></scaling><page-layout><page-height>1680</page-height><page-width>1200</page-width><page-margins type="both"><left-margin>40</left-margin><right-margin>40</right-margin><top-margin>40</top-margin><bottom-margin>40</bottom-margin></page-margins></page-layout></defaults><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">'+ms+'</part></score-partwise>'
def dense_piano():
 xml=score()
 xml=xml.replace('<clef><sign>G</sign><line>2</line></clef>','<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>')
 chords=''.join(f'<note>{"" if i==0 else "<chord/>"}<pitch><step>{n}</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>' for i,n in enumerate('CEG'))
 bass='<backup><duration>4</duration></backup><note><pitch><step>A</step><octave>2</octave></pitch><duration>4</duration><voice>2</voice><type>whole</type><staff>2</staff></note>'
 return re.sub(r'<note>.*?</measure>',lambda m:chords*4+bass+'</measure>',xml,flags=re.S)
def localized():
 attrs='<attributes><divisions>4</divisions><key><fifths>1</fifths></key><time><beats>3</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'
 def note(step,alter,octave,dur,kind,staff=1,chord=False):
  return f'<note>{"<chord/>" if chord else ""}<pitch><step>{step}</step><alter>{alter}</alter><octave>{octave}</octave></pitch><duration>{dur}</duration><voice>{staff}</voice><type>{kind}</type><staff>{staff}</staff></note>'
 normal=note('C',0,4,4,'quarter')+note('D',0,4,4,'quarter')+note('G',0,4,4,'quarter')
 fast=''.join(note(n,al,4,1,'16th') for n,al in [('F',1),('G',0),('A',1),('B',0),('C',1),('D',0),('E',0),('F',1),('G',0),('A',1),('B',0),('C',1)])
 bass='<backup><duration>12</duration></backup>'+note('A',0,2,12,'half',2)
 bars=''.join(f'<measure number="{i+1}">'+(attrs if not i else '')+('<print new-system="yes"/>' if i==4 else '')+(fast if i==1 else normal)+bass+'</measure>' for i in range(8))
 return '<score-partwise version="4.0"><defaults><scaling><millimeters>7</millimeters><tenths>40</tenths></scaling><page-layout><page-height>1680</page-height><page-width>1200</page-width><page-margins type="both"><left-margin>40</left-margin><right-margin>40</right-margin><top-margin>40</top-margin><bottom-margin>40</bottom-margin></page-margins></page-layout></defaults><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">'+bars+'</part></score-partwise>'
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 root=Path(tmp);(root/'index.html').write_text(html)
 for f in ['webmscore.js','webmscore.lib.data','webmscore.lib.wasm','webmscore.lib.mem.wasm']:shutil.copyfile(Path(sys.argv[2])/f,root/f)
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=tmp));threading.Thread(target=server.serve_forever,daemon=True).start()
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox'])
 pg=b.new_page(viewport={'width':390,'height':844});errors=[]
 pg.on('pageerror',lambda e:errors.append(str(e)))
 pg.on('console',lambda m:print(m.type,m.text,flush=True) if m.type=='warning' else None)
 pg.goto(f'http://127.0.0.1:{server.server_port}/')
 pg.evaluate('''async xml=>{const parsed=await PulsoImport.read(new File([xml],'original.musicxml'));window.p={...parsed,id:'xml-test',title:'Test layout',author:'Test'};await PulsoEngrave.remember(p.id,{format:'musicxml',bytes:new TextEncoder().encode(xml)});await PulsoEngrave.initRespectLayout(null,v=>window.saved=v);const sel=document.getElementById('engravedMotion');sel.value='systems';sel.onchange();await PulsoEngrave.open(p,0,true)}''',score())
 ctl=pg.locator('#scoreRespectLayout')
 def systems():
  pg.wait_for_function("document.querySelectorAll('.engraved-vsystem').length>0",timeout=60000)
  return pg.locator('.engraved-vsystem').evaluate_all("es=>es.map(e=>Number(e.dataset.firstMeasure))")
 def names_keep_size():
  glyph=pg.locator('.engraved-vsystem svg .Note').first
  if not glyph.count(): glyph=pg.locator('.engraved-vsystem svg [data-practica-head]').first
  before=glyph.bounding_box();assert before and before['height']>0,before
  pg.evaluate('PulsoEngrave.setNoteNames(true)')
  pg.locator('.engraved-vsystem svg .note-name').first.wait_for(timeout=10000)
  after=glyph.bounding_box(); assert abs(before['height']-after['height'])<.1,(before,after)
  assert abs(before['width']-after['width'])<.1,(before,after)
  count=pg.locator('.engraved-vsystem svg .note-name').count()
  assert count==48,count
  assert not pg.locator('#engravedStatus').is_visible(),pg.locator('#engravedStatus').text_content()
  pg.evaluate('PulsoEngrave.setNoteNames(false)');pg.wait_for_function("PulsoEngrave.readiness(p,0)==='ready'",timeout=60000)
  assert not pg.locator('.engraved-vsystem svg .note-name').count()
  print('PASS names retain notehead geometry',before['width'],before['height'],count,flush=True)

 written=systems(); print('written',written,flush=True)
 assert written==[0,4,8] and ctl.is_checked();names_keep_size()
 assert pg.locator('#scoreRespectLayoutControl').is_visible()
 assert not pg.locator('#scoreSystemCountControl').is_visible()
 pg.set_viewport_size({'width':844,'height':390});pg.wait_for_timeout(600);assert systems()==written
 ctl.uncheck();pg.wait_for_function("window.saved===false");adaptive=systems();print('adaptive wide',adaptive,flush=True)
 pg.set_viewport_size({'width':390,'height':844});pg.wait_for_timeout(1200);adaptive_small=systems();print('adaptive narrow',adaptive_small,flush=True)
 assert adaptive_small!=written and adaptive_small!=adaptive;names_keep_size()
 assert pg.locator('#scoreSystemCountControl').is_visible()
 ctl.check();pg.wait_for_function("window.saved===true");assert systems()==written
 pg.evaluate('PulsoEngrave.setNoteNames(true)');pg.wait_for_function("PulsoEngrave.readiness(p,0)==='ready'",timeout=60000);systems()
 assert not pg.locator('#engravedStatus').is_visible(),pg.locator('#engravedStatus').text_content()
 pg.locator('#engravedMotion').select_option('flow');pg.wait_for_timeout(300)
 assert not pg.locator('#scoreRespectLayoutControl').is_visible();assert not errors,errors
 print('PASS source layout, adaptive reflow, resize, persistence callback, note-name overlay, scope')
 # Exercise a denser piano score in compact landscape, using original layout.
 pg.evaluate('PulsoEngrave.setNoteNames(false)');pg.wait_for_function("PulsoEngrave.readiness(p,0)==='ready'",timeout=60000)
 pg.set_viewport_size({'width':844,'height':390})
 pg.evaluate('''async xml=>{const parsed=await PulsoImport.read(new File([xml],'original.musicxml'));window.p={...parsed,id:'xml-dense',title:'Dense piano',author:'Test'};await PulsoEngrave.remember(p.id,{format:'musicxml',bytes:new TextEncoder().encode(xml)});const sel=document.getElementById('engravedMotion');sel.value='systems';sel.onchange();await PulsoEngrave.open(p,0,true)}''',dense_piano())
 pg.wait_for_function("PulsoEngrave.readiness(p,0)==='ready'&&document.querySelector('.engraved-vsystem svg .Note')",timeout=60000)
 glyph=pg.locator('.engraved-vsystem svg .Note').first
 glyph.wait_for(timeout=10000);before=glyph.bounding_box();pg.evaluate('PulsoEngrave.setNoteNames(true)');pg.wait_for_function("PulsoEngrave.readiness(p,0)==='ready'",timeout=60000)
 after=glyph.bounding_box();assert before and after and abs(before['height']-after['height'])<.1,(before,after)
 count=pg.locator('.engraved-vsystem svg .note-name').count()
 assert count==156,count
 print('PASS 2-staff chord labels; same geometry',count,before['height'],after['height'],flush=True)
 pg.evaluate('PulsoEngrave.setNoteNames(false)');pg.wait_for_function("PulsoEngrave.readiness(p,0)==='ready'",timeout=60000)
 pg.set_viewport_size({'width':1024,'height':768});pg.wait_for_timeout(600);systems()
 before=glyph.bounding_box();pg.evaluate('PulsoEngrave.setNoteNames(true)');pg.wait_for_function("PulsoEngrave.readiness(p,0)==='ready'",timeout=60000)
 after=glyph.bounding_box();assert before and after and abs(before['height']-after['height'])<.1,(before,after)
 count=pg.locator('.engraved-vsystem svg .note-name').count();assert count==156,count
 overlaps=pg.locator('.engraved-vsystem svg').evaluate_all("""svgs=>svgs.flatMap(svg=>{const boxes=[...svg.querySelectorAll('.Note')].map(e=>e.getBoundingClientRect());return [...svg.querySelectorAll('.note-name')].filter(e=>{const a=e.getBoundingClientRect();return boxes.some(b=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)}).map(e=>e.textContent)})""")
 assert not overlaps,overlaps
 collisions=pg.locator('.engraved-vsystem svg').evaluate_all("""svgs=>svgs.flatMap(svg=>{const es=[...svg.querySelectorAll('.note-name')],bs=es.map(e=>e.getBoundingClientRect());return es.flatMap((e,i)=>es.slice(i+1).filter((f,k)=>{const a=bs[i],b=bs[i+1+k];return Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1}).map(f=>[e.textContent,f.textContent,e.getBoundingClientRect().toJSON(),f.getBoundingClientRect().toJSON(),e.getAttribute('font-size'),f.getAttribute('font-size')]))})""")
 assert not collisions,collisions[:20]
 assert not pg.locator('.engraved-vsystem svg text').filter(has_text='Mano derecha').count()
 print('PASS iPad 1024x768: grand staff/chords, all 156 labels, no head overlaps, unchanged scale',flush=True)
 # Mixed dense/sparse 3/4, one difficult bar with semiquavers and sharps.
 pg.evaluate('PulsoEngrave.setNoteNames(false)');pg.wait_for_function("PulsoEngrave.readiness(p,0)==='ready'",timeout=60000)
 pg.evaluate("""async xml=>{const parsed=await PulsoImport.read(new File([xml],'original.musicxml'));window.p={...parsed,id:'xml-local',title:'Local spacing',author:'Test'};await PulsoEngrave.remember(p.id,{format:'musicxml',bytes:new TextEncoder().encode(xml)});await PulsoEngrave.open(p,0,true)}""",localized())
 original_breaks=systems();assert original_breaks==[0,4],original_breaks
 original=pg.locator('.engraved-vsystem svg .Note').first.bounding_box()
 def clean_geometry():
  return pg.locator('.engraved-vsystem').nth(1).evaluate("""e=>{const r=e.querySelector('svg').getBoundingClientRect();return [...e.querySelectorAll('svg .Note')].map(n=>{const b=n.getBoundingClientRect();return [Math.round((b.x-r.x)*100)/100,Math.round(b.width*100)/100]})}""")
 untouched=clean_geometry()
 pg.evaluate('PulsoEngrave.setNoteNames(true)');pg.wait_for_function("PulsoEngrave.readiness(p,0)==='ready'",timeout=60000)
 assert systems()==original_breaks
 assert clean_geometry()==untouched,(untouched,clean_geometry())
 changed=pg.locator('.engraved-vsystem svg .Note').first.bounding_box()
 assert abs(original['height']-changed['height'])<.1,(original,changed)
 assert pg.locator('.engraved-vsystem svg .note-name').count()==41,pg.locator('.engraved-vsystem svg .note-name').count()
 assert not pg.locator('.engraved-vsystem svg text').filter(has_text='Mano derecha').count()
 collision=pg.locator('.engraved-vsystem svg').evaluate_all("""svgs=>svgs.flatMap(svg=>{const es=[...svg.querySelectorAll('.note-name')],bs=es.map(e=>e.getBoundingClientRect());return es.flatMap((e,i)=>es.slice(i+1).filter((f,k)=>{const a=bs[i],b=bs[i+1+k];return Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1}).map(f=>[e.textContent,f.textContent]))})""")
 assert not collision,collision
 print('PASS 3/4 mixed density/sharps, all 41 labels, unchanged original breaks and scale, no label overlap')
 b.close();server.shutdown()
