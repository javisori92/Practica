"""Practice/Recital result metric surfaces, using actual stylesheet cascade."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re,sys
base=Path(__file__).resolve().parents[1]/'dist'
s=(base/'index.html').read_text();styles=[]
for m in re.finditer(r'<style(?:\s[^>]*)?>.*?</style>|<link[^>]*rel="stylesheet"[^>]*>',s,re.S):
 t=m.group()
 if t.startswith('<style'):styles.append(t)
 else:
  f=re.search(r'href="([^"?]+)',t)
  if f and (base/f.group(1)).exists():styles.append('<style>'+(base/f.group(1)).read_text()+'</style>')
markup='<section id="result" class="result"><div class="result-detail"><h2>Resultado de la práctica</h2><div class="metrics">'+''.join(f'<div class="metric"><strong>{v}</strong><small>{k}</small>'+('<div class="result-metric-track"><div class="result-metric-fill" style="width:60%"></div></div>' if i<2 else '')+'</div>' for i,(k,v) in enumerate([('Total','60 pts'),('Notas','6%'),('Ritmo','—'),('Pulso','—')]))+'</div><details class="result-disclosure" open><summary>Mejores marcas e historial de esta pieza</summary><div class="result-stats"><section class="result-brief"><h3>Cinco mejores</h3><ol><li>1000 pts</li></ol></section><section class="result-brief"><h3>Cinco últimas</h3><ol><li>60 pts</li></ol></section></div></details></div></section>'
html='<!doctype html><html data-appearance="dark" data-appearance-text="100"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+''.join(styles)+'<body data-page="results" data-flow="lesson" data-instrument="piano">'+markup+'</body></html>'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox'])
 for w,h in [(390,844),(844,390),(768,1024),(1024,768),(1366,768)]:
  pg=b.new_page(viewport={'width':w,'height':h});pg.set_content(html)
  for appearance in ['dark','light']:
   pg.evaluate('(a)=>document.documentElement.dataset.appearance=a',appearance)
   vals=pg.locator('#result .metric,#result .result-brief').evaluate_all(r"""es=>{const rgb=v=>v.match(/[\d.]+/g).slice(0,3).map(Number);const lum=v=>rgb(v).map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((a,n,i)=>a+n*[.2126,.7152,.0722][i],0);const ratio=(a,b)=>(Math.max(a,b)+.05)/(Math.min(a,b)+.05);return es.map(e=>{const bg=getComputedStyle(e).backgroundColor,l=lum(bg);return {bg,l,contrast:[...e.querySelectorAll('strong,small,h3,li')].map(t=>ratio(l,lum(getComputedStyle(t).color)))}})}""")
   assert len(vals)==6
   if appearance=='dark':
    assert all(v['l']<.18 and min(v['contrast'])>=4.5 for v in vals),vals
   else:
    assert all(v['l']>.65 and min(v['contrast'])>=4.5 for v in vals),vals
   print(f'PASS {w}x{h} {appearance}: cards {len(vals)}, contrast {min(min(v["contrast"]) for v in vals):.2f}',flush=True)
  pg.close()
 b.close()
