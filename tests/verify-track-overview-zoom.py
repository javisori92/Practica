"""Both production editors: long original synthetic exercise, horizontal track
zoom via real multi-touch, scroll, no event selection, accessible labels and play
button geometry in phone, tablet and desktop views. No music is played."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
base=Path(__file__).resolve().parents[1]/'dist'
s=(base/'index.html').read_text();i=s.index('globalThis.PulsoImport=')
parser=s[s.rfind('<script>',0,i)+8:s.index('</script>',i)]
i=s.index('function validMeter(v)')
clock=s[s.rfind('(function(root)',0,i):s.index('</script>',s.index('root.PulsoTimeline=',i))]
js='\n'.join((base/f).read_text() for f in ('piano-score-editor.js','piano-arcade.js','ensemble-mix.js','voice-track.js','arcade-sequencer.js','editor-workspace.js','score-files.js'))
css='\n'.join((base/f).read_text() for f in ('score-editor.css','editor-workspace.css','arcade-sequencer.css'))
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>*{box-sizing:border-box}'+css+'</style><script>'+parser+'\n'+clock+'\n'+js+'</script>'
def score(parts=2,bars=96):
 ids=[f'P{i+1}' for i in range(parts)]
 body=''
 for j,p in enumerate(ids):
  body+=f'<part id="{p}">'
  for i in range(bars):
   attrs='<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>' if i==0 else ''
   body+=f'<measure number="{i+1}">{attrs}<note><pitch><step>{"C" if j==0 else "G"}</step><octave>4</octave></pitch><duration>16</duration><voice>1</voice><type>whole</type></note></measure>'
  body+='</part>'
 return '<score-partwise version="4.0"><work><work-title>QA zoom de pistas</work-title></work><part-list>'+''.join(f'<score-part id="{p}"><part-name>{"Flauta" if i==0 else "Clarinete"}</part-name></score-part>' for i,p in enumerate(ids))+'</part-list>'+body+'</score-partwise>'
def bounds(p,sel):
 r=p.locator(sel).first.bounding_box();assert r
 return r
def labels(p,selector,view):
 return p.evaluate("""([selector,view])=>{const r=document.querySelector(view).getBoundingClientRect(),labels=[...document.querySelectorAll(selector)].map(e=>{const b=e.getBoundingClientRect();return {text:e.textContent,x:b.left,right:b.right,width:b.width};}).filter(e=>e.right>r.left&&e.x<r.right).sort((a,b)=>a.x-b.x);return {count:labels.length,pairs:labels.slice(1).map((a,i)=>a.x-labels[i].right),all:labels.map(a=>a.text)};}""",[selector,view])
def touch(c,event,points):
 c.send('Input.dispatchTouchEvent',{'type':event,'touchPoints':[{'x':x,'y':y,'id':i} for i,x,y in points]})
def zoom_touch(p,c,cx,cy,from_d,to_d):
 touch(c,'touchStart',[(0,cx-from_d,cy),(1,cx+from_d,cy)])
 for i in range(1,6):
  d=from_d+(to_d-from_d)*i/5
  touch(c,'touchMove',[(0,cx-d,cy),(1,cx+d,cy)]);p.wait_for_timeout(32)
 touch(c,'touchEnd',[]);p.wait_for_timeout(380)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for arcade in (True,False):
  for w,h in [(320,568),(390,844),(844,390),(820,1180),(1180,820),(1440,900)]:
   p=b.new_page(viewport={'width':w,'height':h},has_touch=True,is_mobile=w<1300);errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.set_content(html)
   if arcade:
    p.evaluate("""async x=>{await PracticaVoiceTrack.open({xml:x,initialTitle:'QA zoom de pistas',startCustom:true,onSave:async()=>{}})}""",score())
    view='.as-timeline';ruler='.as-ruler-lane';label='.as-measure-number';bar='.as-ruler-lane .as-measure';play='.as-play-toggle';position='.as-position'
   else:
    p.evaluate("""async x=>{await PracticaEditorWorkspace.open({xml:x,onSave:async()=>{}})}""",score())
    view='.pse-track-timeline';ruler='.pse-track-ruler .pse-track-lane';label='.pse-measure-number';bar='.pse-track-ruler .pse-track-measure';play='.pse-transport-play';position='.pse-quick-nav output'
   timeline=p.locator(view);timeline.wait_for();p.wait_for_function("(v)=>Number(document.querySelector(v)?.dataset.zoom)>0",arg=view)
   p.wait_for_timeout(100)
   # Playback control is a true circle, not an ellipse at narrow breakpoints.
   button=bounds(p,play);assert abs(button['width']-button['height'])<=.5,(arcade,w,h,button)
   # Long score starts at readable measure width, instead of squeezing all numbers.
   assert bounds(p,bar)['width']>=43,(arcade,w,h,bounds(p,bar))
   first=labels(p,label,view);assert first['count']>=2 and all(x>=-0.1 for x in first['pairs']),first
   lane=bounds(p,ruler);rect=bounds(p,view);left=max(lane['x'],rect['x']);right=rect['x']+rect['width'];cx=(left+right)/2;cy=lane['y']+lane['height']/2
   # Start several measures into the song so the anchored zoom can be verified.
   timeline.evaluate("e=>e.scrollLeft=220");p.wait_for_timeout(130)
   lane=bounds(p,ruler);left=rect['x']+float(timeline.evaluate("e=>parseFloat(getComputedStyle(e).getPropertyValue('--as-gutter'))||parseFloat(getComputedStyle(e).getPropertyValue('--pse-track-gutter-px'))||128"));cx=(left+right)/2
   # CSS variable on Arcade timeline is inherited; record visual anchor independently.
   anchor_x=cx-left
   state=lambda:timeline.evaluate("(e,x)=>({z:+e.dataset.zoom,scroll:e.scrollLeft,anchor:(e.scrollLeft+x)/+e.dataset.zoom})",anchor_x)
   old=state();cursor=lambda:timeline.evaluate("e=>parseFloat(e.querySelector('.as-track-cursor,.pse-track-cursor').style.left)/+e.dataset.zoom");beforePos=cursor();cdp=p.context.new_cdp_session(p);cdp.send('Emulation.setTouchEmulationEnabled',{'enabled':True,'maxTouchPoints':2})
   zoom_touch(p,cdp,cx,cy,22,44);large=state()
   assert large['z']>=old['z']*1.6,(arcade,w,h,old,large)
   assert abs(large['anchor']-old['anchor'])<.7,(arcade,w,h,old,large)
   assert abs(cursor()-beforePos)<.01,(arcade,w,h,beforePos,cursor())
   zoom_touch(p,cdp,cx,cy,44,12);small=state()
   assert small['z']<=large['z']*.5,(arcade,w,h,large,small)
   shrunk=labels(p,label,view);assert all(x>=-0.1 for x in shrunk['pairs']),(arcade,w,h,shrunk)
   # A single finger pans the independent overview without selecting measures.
   initial=state();touch(cdp,'touchStart',[(0,cx+25,cy)]);touch(cdp,'touchMove',[(0,cx-35,cy)]);touch(cdp,'touchEnd',[]);p.wait_for_timeout(380)
   assert state()['scroll']>initial['scroll']+20,(arcade,w,h,initial,state())
   assert not errors,errors
   print('PASS', 'Arcade' if arcade else 'Normal',w,h,'circle',button['width'],'zoom',round(old['z'],2),round(large['z'],2),round(small['z'],2),'labels',shrunk['count'],flush=True)
   p.close()
 b.close()
