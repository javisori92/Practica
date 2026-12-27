"""Real score parser and editor entry from ensemble import, synthetic source fixture."""
import sys,tempfile,threading,http.server,functools,shutil,re
from pathlib import Path
from playwright.sync_api import sync_playwright
base=Path(sys.argv[1]);edited=Path(__file__).resolve().parents[1]/'dist';exe=sys.argv[2];s=(base/'index.html').read_text()
i=s.index('globalThis.PulsoImport=');parser=s[s.rfind('<script>',0,i)+8:s.index('</script>',i)]
i=s.index('async function principalImportDecision(p)');start=i
# actual selection modal and editor wrapper
selection=s[start:s.index('async function openEditableFile',i)]

j=s.index('function validMeter(v)');clock=s[s.rfind('(function(root)',0,j):s.index('</script>',s.index('root.PulsoTimeline=',j))]
back=s[s.index('function baseAccompanimentTracks('):s.index('// Temporary role is tied',s.index('function baseAccompanimentTracks('))]
chart=s[s.index('function arcadeSources(p)'):s.index('// The catalogue shows only marks',s.index('function arcadeSources(p)'))]
html=re.sub(r'<script(?:\s[^>]*?)?>.*?</script>','',s,flags=re.S|re.I)
html=re.sub(r'</body>.*$','',html,flags=re.S|re.I)
html=html.replace('<body>','<body data-page="library">')
html+='<script>if(!document.getElementById("libraryFolders")){const f=document.createElement("section");f.id="libraryFolders";document.getElementById("catalogControls").append(f)}document.getElementById("homePage").hidden=true;document.getElementById("practicePage").hidden=false;document.getElementById("libraryListWrap").hidden=false;document.getElementById("pieceCount").textContent="23";document.getElementById("libraryListRows").innerHTML="<tr><td>Partitura de prueba</td><td>Autor</td><td>Carpeta</td><td>Fácil</td><td>☆</td></tr>";</script><script src="library-ux.js"></script><script src="menu-chrome.js"></script><script src="voice-track.js"></script><script>const item=(tag,text,cls)=>{let e=document.createElement(tag);e.textContent=text||"";e.className=cls||"";return e},btn=(text,fn,cls)=>{let b=item("button",text,cls);b.onclick=fn;return b};'+selection+'</script></body></html>'

with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 root=Path(tmp);(root/'index.html').write_text(html)
 for f in set(re.findall(r'href="([^"?]+\.css)(?:\?[^"]*)?"',html)):
  src=base/f
  if not src.exists():continue
  out=root/f;out.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(src,out)
 for f in ['menu-chrome.js','library-ux.js','voice-track.js']:shutil.copyfile(base/f,root/f)
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=tmp));threading.Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/'
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox'])
 for w,h in [(320,568),(390,844),(768,1024),(820,1180),(1024,768),(1180,820),(1366,1024)]:
  pg=b.new_page(viewport={'width':w,'height':h},has_touch=True,is_mobile=True);errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.goto(url)
  pg.locator('#libraryListOptions').wait_for()
  for mode in ('light','dark'):
   pg.evaluate("(mode)=>document.documentElement.dataset.appearance=mode",mode)
   pg.evaluate("""()=>{window.result=undefined;principalImportDecision({title:'Partitura de prueba',tracks:[{name:'Oboe',xmlPart:'P1',notes:[{midi:60,beat:0,duration:1}]},{name:'Piano',xmlPart:'P2',notes:[{midi:48,beat:0,duration:1}]}]}).then(v=>window.result=v)}""")
   dlg=pg.locator('.ensemble-principal-dialog[open]');dlg.wait_for();rect=dlg.bounding_box()
   assert abs(rect['x']+rect['width']/2-w/2)<=2 and abs(rect['y']+rect['height']/2-h/2)<=2,(w,h,mode,rect)
   state=dlg.evaluate("""e=>{let s=e.querySelector('select'),bs=[...e.querySelectorAll('button')].map(b=>{let r=b.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}});let c=getComputedStyle(s);return {background:c.backgroundColor,foreground:c.color,scheme:c.colorScheme,option:getComputedStyle(s.options[0]).backgroundColor,buttons:bs}}""")
   bs=state['buttons'];assert len(bs)==3 and all(abs(x['x']-bs[0]['x'])<=1 and abs(x['w']-bs[0]['w'])<=1 for x in bs) and all(bs[i]['y']+bs[i]['h']<=bs[i+1]['y'] for i in range(2)),state
   if mode=='dark':
    assert state['scheme']=='dark' and state['background']=='rgb(17, 28, 48)' and state['foreground']=='rgb(244, 246, 251)' and state['option']==state['background'],state
    if w==820:dlg.screenshot(path='/tmp/practica136-dark-dialog.png')
   dlg.get_by_role('button',name='Cancelar',exact=True).click();pg.wait_for_function('result===null')
   if mode=='dark':
    for view in ('list','cards'):
     pg.evaluate("(v)=>{document.getElementById('libraryListWrap').hidden=v!=='list';document.getElementById('pieces').hidden=v!=='cards'}",view)
     pg.wait_for_timeout(60)
     colors=pg.evaluate("""()=>Object.fromEntries(['body','#library','.menu-library-bar','.menu-library-head','.library-title','.catalog-list-count','#catalogBack','#pieceCount','.library-search','#libraryViewSwitch','#libraryListOptions','#addScoreOpen'].map(sel=>[sel,getComputedStyle(document.querySelector(sel)).backgroundColor]))""")
     assert colors['body']==colors['#library']==colors['.menu-library-bar']=='rgb(17, 28, 48)',colors
     for name in ['.menu-library-head','.library-title','.catalog-list-count','#catalogBack','#pieceCount']:assert colors[name]=='rgba(0, 0, 0, 0)',(name,colors)
     for name in ['.library-search','#libraryViewSwitch','#libraryListOptions']:assert colors[name]=='rgb(32, 46, 69)',(name,colors)
     assert colors['#addScoreOpen'] not in [colors['body'],colors['#libraryViewSwitch'],'rgba(0, 0, 0, 0)'],colors
     if w==820 and view=='list':pg.screenshot(path='/tmp/practica136-dark-library.png')
  assert not errors,errors;print(f'PASS {w}×{h}: centered stacked dialog light/dark, readable select and both dark library layouts',flush=True);pg.close()
 b.close();server.shutdown()
