from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image,ImageChops
src=Path('dist/piano-arcade.js').read_text();i=src.index('function roundedBar(');j=src.index('function drawArcadeGlow(',i)
js='const EPS=1e-8,clamp=(v,a,b)=>Math.max(a,Math.min(v,b));const FX_PALETTES={foil:[],gold:[]};'+src[i:j]+'''
const ctx=document.querySelector('canvas').getContext('2d'),sprites=glowSprites();
function render(trail,pulse=0){const w=ctx.canvas.width,h=ctx.canvas.height;ctx.clearRect(0,0,w,h);let s=w/414;const bar=(x,y,bw,bh,gold)=>neonBar(ctx,x*s,y,bw*s,bh,'waiting',false,gold);bar(82,265,36,72,false);bar(82,150,36,32,false);bar(235,330,32,55,true);bar(314,205,32,40,false);
 if(trail){const rows=[[82,265,36,337,false],[82,150,36,182,false],[235,330,32,385,true],[314,205,32,245,false]].map(([x,y,w,b,gold])=>({...trailBounds(x*s,y,w*s,b,h/3),gold,alpha:1}));drawArcadeTrails(ctx,rows,sprites,false);}
 if(pulse)drawWaitPulse(ctx,w,h,[{at:0,length:.29,strong:true}],.065,sprites.waitPulse,false);}
'''
import sys
exe=sys.argv[1];out=Path(sys.argv[2]);out.mkdir(exist_ok=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox']);
 for w,h in [(414,580),(1024,520)]:
  p=b.new_page(viewport={'width':w,'height':h});p.set_content(f'<body style="margin:0;background:#101b30"><canvas width="{w}" height="{h}"></canvas></body>');p.add_script_tag(content=js)
  for name,tail,pulse in [('baseline',False,0),('streak',True,0),('heartbeat',True,1)]:
   p.evaluate(f'render({str(tail).lower()},{pulse})');p.screenshot(path=str(out/f'{w}-{name}.png'))
  base=Image.open(out/f'{w}-baseline.png').convert('RGB');tail=Image.open(out/f'{w}-streak.png').convert('RGB');pulse=Image.open(out/f'{w}-heartbeat.png').convert('RGB');c=ImageChops.difference(base,tail);assert sum(px!=(0,0,0) for px in c.getdata())>1500
  s=w/414;assert base.getpixel((round(100*s),160))==tail.getpixel((round(100*s),160));assert base.getpixel((round(100*s),290))==tail.getpixel((round(100*s),290))
  assert tail.getpixel((4,400))[2]+30<pulse.getpixel((4,400))[2] and tail.getpixel((w-5,400))[2]+30<pulse.getpixel((w-5,400))[2]
  print('PASS',w,h,'trailing pixels',sum(px!=(0,0,0) for px in c.getdata()),'both edges brighter, notes unchanged');p.close()
 b.close()
