"""Actual practice transport label controls, production style cascade."""
import re,sys
from pathlib import Path
from playwright.sync_api import sync_playwright
base=Path(__file__).resolve().parents[1]/'dist';s=(base/'index.html').read_text();exe=sys.argv[1]
styles=[]
for m in re.finditer(r'<style(?:\s[^>]*)?>.*?</style>|<link[^>]*rel="stylesheet"[^>]*>',s,re.S):
 t=m.group()
 if t.startswith('<style'):styles.append(t)
 else:
  f=re.search(r'href="([^"?]+)',t)
  if f and (base/f.group(1)).exists():styles.append('<style>'+(base/f.group(1)).read_text()+'</style>')
controls=''.join(re.search(r'<button[^>]*id="'+id+r'"[^>]*>.*?</button>',s,re.S).group(0).replace(' hidden','') for id in ['stop','restart'])
html='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">'+''.join(styles)+'<body class="focus-mode" data-instrument="piano" data-flow="lesson" data-piano-view="staff"><div class="piano-toolbar" id="pianoToolbar"><div class="transport">'+controls+'</div></div></body>'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox'])
 for w,h in [(768,1024),(820,1180),(1024,768),(1180,820),(1366,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},has_touch=True,is_mobile=True);pg.set_content(html)
  for view in ('staff','roll'):
   pg.evaluate('(v)=>document.body.dataset.pianoView=v',view)
   result=pg.locator('#stop,#restart').evaluate_all("""bs=>bs.map(b=>{const r=b.getBoundingClientRect(),c=getComputedStyle(b);return {text:b.textContent,w:r.width,client:b.clientWidth,scroll:b.scrollWidth,font:parseFloat(c.fontSize)}})""")
   assert all(x['font']>0 and x['w']>48 and x['scroll']<=x['client']+1 for x in result),(w,h,view,result)
  print(f'PASS {w}x{h}: Terminar and Reiniciar fit their labels in both views')
 b.close()
