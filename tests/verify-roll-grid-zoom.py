"""Regression: fractional zoom, measure-relative guides, exact note geometry, scroll and touch.
Uses synthetic mixed-meter scores only, with the production import parser and Arcade editor."""
import sys,tempfile,threading,http.server,functools,shutil,math
from pathlib import Path
from playwright.sync_api import sync_playwright
base=Path(__file__).resolve().parents[1]/'dist';exe=sys.argv[1];s=(base/'index.html').read_text()
i=s.index('globalThis.PulsoImport=');parser=s[s.rfind('<script>',0,i)+8:s.index('</script>',i)]
j=s.index('function validMeter(v)');clock=s[s.rfind('(function(root)',0,j):s.index('</script>',s.index('root.PulsoTimeline=',j))]
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="arcade-sequencer.css"><script>'+parser+'</script><script>'+clock+'</script><script src="piano-arcade.js"></script><script src="ensemble-mix.js"></script><script src="arcade-sequencer.js"></script><script src="voice-track.js"></script>'
def note(p,octave,dur):return f'<note><pitch><step>{p}</step><octave>{octave}</octave></pitch><duration>{dur}</duration><type>eighth</type></note>'
# Pickup of one eighth, 6/8 for 19 bars, then 3/4 then 5/8; subdivisions include triplets.
def part(id,pitches):
 out=[]
 for i in range(44):
  n,d=(6,8) if i<20 else (3,4) if i<32 else (5,8)
  attrs=f'<attributes>'+('<divisions>12</divisions><key><fifths>0</fifths></key><clef><sign>G</sign><line>2</line></clef>' if i==0 else '')+f'<time><beats>{n}</beats><beat-type>{d}</beat-type></time></attributes>' if i in (0,20,32) else ''
  count=1 if i==0 else n*8//d
  pat=''.join(note(pitches[(i+k)%len(pitches)],4,6) for k in range(count));out.append(f'<measure number="{i}"'+(' implicit="yes"' if i==0 else '')+'>'+attrs+pat+'</measure>')
 return f'<part id="{id}">'+''.join(out)+'</part>'
xml='<score-partwise version="4.0"><work><work-title>Test original</work-title></work><part-list><score-part id="P1"><part-name>Flute</part-name></score-part><score-part id="P2"><part-name>Trumpet</part-name></score-part></part-list>'+part('P1','CDEFG')+part('P2','ABCDE')+'</score-partwise>'
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 root=Path(tmp);(root/'index.html').write_text(html)
 for f in ['piano-arcade.js','ensemble-mix.js','voice-track.js','arcade-sequencer.js','arcade-sequencer.css']:shutil.copyfile(base/f,root/f)
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=tmp));threading.Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/'
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox','--mute-audio'])
 for w,h in [(390,844),(844,390),(820,1180),(1180,820),(1440,900)]:
  pg=b.new_page(viewport={'width':w,'height':h},has_touch=w<1300,is_mobile=w<1300);errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.goto(url)
  pg.evaluate('''async x=>{window.saved=null;const p=await PulsoImport.read(new File([x],'test.musicxml'));window.piece=p;await PracticaVoiceTrack.open({xml:x,startCustom:true,initialTrackId:PracticaVoiceTrack.choices(p)[0].id,onSave:v=>window.saved=v})}''',xml)
  dlg=pg.locator('.as-dialog');dlg.wait_for();roll=dlg.locator('.as-roll');original=pg.evaluate('''()=>piece.tracks[0].notes.map(n=>[n.beat,n.midi,n.duration])''')
  assert dlg.locator('.as-status').is_hidden();
  width=roll.evaluate('''r=>{const k=r.querySelector('.as-keys'),rows=[...k.querySelectorAll('.as-key')],ctx=document.createElement('canvas').getContext('2d');const style=getComputedStyle(rows[0]);ctx.font=style.font;return {key:k.getBoundingClientRect().width,track:document.querySelector('.as-side').getBoundingClientRect().width,maxLabel:Math.max(...['Sol♯9','Do♯0','Re♯9','Fa♯9',...rows.map(x=>x.textContent)].map(x=>ctx.measureText(x).width)),padding:parseFloat(style.paddingLeft)+parseFloat(style.paddingRight)+parseFloat(style.borderRightWidth)}}''');assert width['key']<=50 and width['key']>=width['maxLabel']+width['padding'] and width['track']>=82,width;print('PASS compact readable labels',w,h,width,flush=True); assert 'Toca el nombre de una pista' not in dlg.inner_text()
  def check():
   pg.wait_for_timeout(100)
   res=roll.evaluate('''r=>{const g=r.querySelector('.as-grid-canvas'),gr=g.getBoundingClientRect(),px=parseFloat(g.style.getPropertyValue('--as-beat')),row=parseFloat(g.style.getPropertyValue('--as-row')),keys=[...r.querySelectorAll('.as-key')],nr=r.querySelector('.as-roll-numbers').getBoundingClientRect(),errs=[];let count=0;
    function close(got,want,label){if(Math.abs(got-want)>.12)errs.push([label,got,want]);count++;}
    for(const l of g.querySelectorAll('[data-beat]'))close(l.getBoundingClientRect().left-gr.left,+l.dataset.beat*px,'grid time');
    for(const l of g.querySelectorAll('[data-row]'))close(l.getBoundingClientRect().top-gr.top,+l.dataset.row*row,'grid row');
    keys.forEach((k,i)=>close(k.getBoundingClientRect().top-gr.top,i*row,'key row'));
    for(const n of g.querySelectorAll('.as-note')){const a=n.getAttribute('aria-label'),k=keys.find(k=>k.textContent===n.textContent),beat=+a.match(/pulso (.+)$/)[1];close(n.getBoundingClientRect().left-gr.left,beat*px,'note time');if(k)close(n.getBoundingClientRect().top,k.getBoundingClientRect().top,'note pitch');}
    for(const l of r.querySelectorAll('.as-roll-numbers [data-beat]')){const actual=l.getBoundingClientRect().left;const line=[...g.querySelectorAll('[data-beat]')].find(x=>x.dataset.beat===l.dataset.beat);if(line)close(actual,line.getBoundingClientRect().left+4,'ruler');}
    const tl=document.querySelector('.as-timeline');close(tl.scrollLeft,r.scrollLeft,'scroll sync');return {errs,count,px,row,x:r.scrollLeft,y:r.scrollTop};}''')
   assert res['count']>20 and not res['errs'],(w,h,res);return res
  check();dlg.get_by_role('combobox',name='Resolución de la cuadrícula').select_option('0.3333333333333333')
  for axis in ['time','pitch','both']:
   dlg.get_by_role('combobox',name='Eje de zoom').select_option(axis)
   for _ in range(3):dlg.get_by_role('button',name='Ampliar zoom').click();check()
   for _ in range(2):dlg.get_by_role('button',name='Reducir zoom').click();check()
  for beat in [15.5,58,82,110,999]:
   roll.evaluate('''(r,b)=>{r.scrollLeft=b*parseFloat(r.querySelector('.as-grid-canvas').style.getPropertyValue('--as-beat'));r.scrollTop=117}''',beat);check()
  # Pinch, including fractional axes, via CDP on mobile and tablet.
  if w<1300:
   r=roll.bounding_box();x=r['x']+r['width']*.65;y=r['y']+r['height']*.58;c=pg.context.new_cdp_session(pg)
   def touch(t,pts):c.send('Input.dispatchTouchEvent',{'type':t,'touchPoints':[{'id':i,'x':a,'y':b} for i,a,b in pts]});pg.wait_for_timeout(70)
   old=check();touch('touchStart',[(0,x-30,y)]);touch('touchStart',[(0,x-30,y),(1,x+30,y)]);touch('touchMove',[(0,x-53,y),(1,x+49,y)]);touch('touchEnd',[]);new=check();assert new['px']>old['px']
  dlg.get_by_role('button',name='Guardar versión Arcade').click();pg.wait_for_function('saved!==null')
  result=pg.evaluate('''async()=>{const p=await PulsoImport.read(new File([saved.xml],'final.musicxml'));const c=PracticaVoiceTrack.readMetadata(saved.xml,p);return PracticaVoiceTrack.choices(p).find(r=>r.id===c.trackId).t.notes.map(n=>[n.beat,n.midi,n.duration]);}''')
  assert result==original,(w,h,result[:8],original[:8]);assert not errors,errors;print(f'PASS {w}×{h}: grid, keys, notes and ruler aligned; exact saved beat/pitch/duration',flush=True);pg.close()
 b.close();server.shutdown()
