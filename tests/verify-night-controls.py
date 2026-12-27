"""Audit actual production HTML/CSS and runtime-created user form, on each compact and full size."""
import re,sys,tempfile,shutil,functools,http.server,threading,json
from pathlib import Path
from playwright.sync_api import sync_playwright
base=Path(sys.argv[1]).resolve();exe=sys.argv[2];s=(base/'index.html').read_text()
html=re.sub(r'<script(?:\s[^>]*?)?>.*?</script>','',s,flags=re.S|re.I).replace('<body>','<body data-page="library">').replace('<html lang="es">','<html lang="es" data-appearance="dark">')
html=html.replace('</body>', '<script src="users-ui.js"></script><script>window.users=PracticaUsersUI.mount({instruments:[{id:"piano",name:"Piano"},{id:"voice",name:"Voz"}],read:()=>({activeId:"1",profiles:[{id:"1",name:"Prueba",instrument:"piano"}]})})</script></body>')
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 root=Path(tmp);(root/'index.html').write_text(html)
 for f in set(re.findall(r'href="([^"?]+\.css)(?:\?[^"]*)?"',html)):
  src=base/f
  if src.exists():
   out=root/f;out.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(src,out)
 shutil.copyfile(base/'users-ui.js',root/'users-ui.js')
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=tmp));threading.Thread(target=server.serve_forever,daemon=True).start()
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox'])
 for w,h in [(320,568),(390,844),(844,390),(768,1024),(820,1180),(1024,768),(1180,820),(1366,1024)]:
  pg=b.new_page(viewport={'width':w,'height':h},has_touch=True,is_mobile=True);pg.goto(f'http://127.0.0.1:{server.server_port}/');pg.evaluate("()=>document.documentElement.dataset.appearance='dark'");pg.wait_for_timeout(150)
  res=pg.evaluate("""()=>{
 const lum=c=>{let v=c.match(/\\d+(?:\\.\\d+)?/g)?.slice(0,3).map(Number);if(!v)return 0;return v.reduce((s,n,i)=>s+[.2126,.7152,.0722][i]*(n/255<=.04045?n/255/12.92:((n/255+.055)/1.055)**2.4),0)}
 const parentBG=e=>{for(let p=e;p;p=p.parentElement){let c=getComputedStyle(p).backgroundColor;if(c!=='rgba(0, 0, 0, 0)'&&c!=='transparent')return c}return 'rgb(255,255,255)'};
 const label=e=>[e.id||e.className||e.tagName,e.closest('dialog')?.id||e.closest('section[id],aside[id]')?.id||''].join(' / ');
 const rows=[...document.querySelectorAll('select,input:not([type=color],[type=range],[type=checkbox],[type=radio],[type=file]),textarea,dialog,summary,button,.card,.settings-card,.score-reading-settings,fieldset,.work-head,.stage-top,.transport,.score-zoom-controls,.player-loop-options,.rank-trend,.rank-table,.score-meta-section')].map(e=>{
 let c=getComputedStyle(e),bg=parentBG(e),fg=c.color,contrast=(Math.max(lum(fg),lum(bg))+.05)/(Math.min(lum(fg),lum(bg))+.05);
 return {tag:e.tagName,id:label(e),bg:c.backgroundColor,effective:bg,fg,scheme:c.colorScheme,contrast:+contrast.toFixed(2),text:e.textContent.trim().slice(0,35)}
 });
 return {select:rows.filter(r=>r.tag==='SELECT'),dialog:rows.filter(r=>r.tag==='DIALOG'),light:rows.filter(r=>!['SELECT','DIALOG'].includes(r.tag)&&lum(r.effective)>.45&&(r.contrast<4.5||r.tag!=='BUTTON')),bad:rows.filter(r=>r.contrast<4.5)}
 }""")
  assert len(res['select'])>=36 and all(r['scheme']=='dark' and r['contrast']>=4.5 for r in res['select']),res['select']
  assert len(res['dialog'])>=18 and all(r['scheme']=='dark' for r in res['dialog']),res['dialog']
  assert not res['bad'],res['bad']
  pg.locator('#usersTrigger').click(force=True)
  pg.locator('#usersDialog[open]').get_by_role('button',name='Añadir usuario').click()
  select=pg.locator('#usersDialog select')
  state=select.evaluate("""e=>({scheme:getComputedStyle(e).colorScheme,background:getComputedStyle(e).backgroundColor,color:getComputedStyle(e).color,options:[...e.options].map(o=>getComputedStyle(o).backgroundColor)})""")
  assert state['scheme']=='dark' and state['background']=='rgb(32, 46, 69)' and state['color']=='rgb(244, 246, 251)' and all(c!='rgb(255, 255, 255)' for c in state['options']),state
  # The same control in light mode remains light - not permanently themed.
  pg.evaluate("()=>document.documentElement.dataset.appearance='light'")
  assert select.evaluate("e=>getComputedStyle(e).colorScheme")=='light'
  print(f'PASS {w}×{h}: {len(res["select"])} selects, {len(res["dialog"])} dialogs, contrast and runtime user picker',flush=True)
  pg.close()
 b.close();server.shutdown()
