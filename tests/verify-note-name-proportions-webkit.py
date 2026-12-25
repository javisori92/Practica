"""Original isolated/chord exercise only. Never starts playback or microphone."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import tempfile,sys
xml='<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA nombres escritos</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'
def note(step,alter,octave,staff,chord=False,lyric=False,finger=1):
 return '<note>'+('<chord/>' if chord else '')+f'<pitch><step>{step}</step>'+ (f'<alter>{alter}</alter>' if alter else '')+f'<octave>{octave}</octave></pitch><duration>1</duration><voice>{staff}</voice><type>quarter</type><staff>{staff}</staff><notations><technical><fingering>{finger}</fingering></technical></notations>'+('<lyric number="1"><syllabic>single</syllabic><text>la</text></lyric>' if lyric else '')+'</note>'
expected=0
for i in range(1,7):
 attrs='<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>' if i==1 else ''
 upper='';lower=''
 for j in range(4):
  upper+=note('D',-1,4,1,lyric=True)
  if j==1: upper+=note('F',1,4,1,chord=True,finger=3);expected+=1
  lower+=note('A',0,3,2,finger=5);expected+=2
 xml+=f'<measure number="{i}">'+attrs+upper+'<backup><duration>4</duration></backup>'+lower+'</measure>'
fixture=Path(tempfile.gettempdir())/'qa-note-name-proportions.musicxml';fixture.write_text(xml+'</part></score-partwise>')
def scoreinfo(pg,systems=False):
 return pg.evaluate("""systems=>{const sel=systems?'#engravedVertical .engraved-vsystem>svg text.note-name':'#engravedStaffAnnotations text.note-name',names=[...document.querySelectorAll(sel)],fingers=[...document.querySelectorAll(systems?'#engravedVertical .engraved-vsystem>svg text.fingering-number':'#engravedStaffAnnotations text.fingering-number')],svg=systems?document.querySelector('#engravedVertical .engraved-vsystem>svg'):document.querySelector('#engravedImage svg'),nativeLines=[...svg.querySelectorAll('polyline.StaffLines')].map(e=>e.getAttribute('points').split(/[ ,]+/).map(Number)),v=svg.viewBox.baseVal,ys=[...new Set(nativeLines.filter(([x,y,z])=>y>=v.y&&y<=v.y+v.height&&z>=v.x&&x<=v.x+v.width).map(n=>n[1]))].sort((a,b)=>a-b),gap=(ys[4]-ys[0])/4*svg.getScreenCTM().d;
 const labels=names.map(e=>({text:e.textContent,x:+e.getAttribute('x'),y:+e.getAttribute('y'),staff:e.dataset.staff,head:e.dataset.head,svg:[...document.querySelectorAll('#engravedVertical .engraved-vsystem>svg')].indexOf(e.ownerSVGElement),size:parseFloat(getComputedStyle(e).fontSize)*e.getScreenCTM().d})),lyric=[...svg.querySelectorAll('[class*="Lyrics"]')].map(e=>e.getBoundingClientRect().height).filter(h=>h>0).sort((a,b)=>a-b);
 const intersects=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>.8&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>.8;
 const aidOverlap=names.reduce((n,e,i)=>n+names.slice(i+1).filter(f=>e.ownerSVGElement===f.ownerSVGElement&&intersects(e.getBoundingClientRect(),f.getBoundingClientRect())).length,0);
 const nativeOverlap=names.reduce((n,e)=>{const rendered=systems?e.ownerSVGElement:svg,r=e.getBoundingClientRect();return n+[...rendered.querySelectorAll('path.Note,[class*="Lyrics"]')].filter(f=>intersects(r,f.getBoundingClientRect())).length},0);
 const markerCount=[...document.querySelectorAll(systems?'#engravedVertical [class*="Lyrics"]':'#engravedImage [class*="Lyrics"]')].filter(e=>['#00f17e','#f103e7','#04d9ff','#eb8403'].includes(String(e.getAttribute('fill')||'').toLowerCase())).length;
 return {count:names.length,fingers:fingers.length,labels,gap,lyricGlyph:lyric[Math.floor(lyric.length/2)]||0,lyrics:svg.querySelectorAll('[class*="Lyrics"]').length,headCount:svg.querySelectorAll('path.Note').length,aidOverlap,nativeOverlap,markerCount};
 }""",systems)
with sync_playwright() as p:
 b=p.webkit.launch()
 for w,h in ([(844,390)] if '--landscape' in sys.argv else [(1024,768)] if '--zoom' in sys.argv else [(390,844),(844,390),(1024,768),(1366,768)]):
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1300,is_mobile=w<1300)
  errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
  pg.goto(sys.argv[1],wait_until='domcontentloaded');pg.locator('input[name=name]').fill('QA local');pg.locator('select[name=instrument]').select_option('piano')
  with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('[data-page=library]').click();pg.locator('#files').set_input_files(str(fixture));pg.locator('#scoreMetadataDialog').wait_for(state='visible',timeout=30000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(state='visible');pg.locator('#sheetListen').click()
  pg.locator('#playerPlay').wait_for(state='visible',timeout=30000);pg.locator('#engravedImage svg').wait_for(timeout=60000)
  if not pg.locator('#noteNamesToggle').is_visible():pg.locator('#studioMore').click()
  pg.locator('#noteNamesToggle').click()
  pg.wait_for_function("document.querySelector('#engravedStaffAnnotations text.note-name')",timeout=60000)
  if pg.locator('#studioOptionsDialog').is_visible():pg.locator('#studioOptionsDone').click()
  cont=scoreinfo(pg)
  print('CONT',w,h,{k:v for k,v in cont.items() if k!='labels'},'sizes',sorted(set(round(x['size'],1) for x in cont['labels'])),'staff', {st:len([x for x in cont['labels'] if x['staff']==st]) for st in ['1','2']},flush=True)
  assert cont['count']==expected and cont['fingers']==expected,(cont['count'],cont['fingers'])
  assert cont['lyrics']==24 and cont['markerCount']==0 and cont['aidOverlap']==0 and cont['nativeOverlap']==0,cont
  assert any(x['text']=='Re♭' for x in cont['labels']) and any(x['text']=='Fa♯' for x in cont['labels'])
  assert any(a['staff']==b['staff'] and a['x']==b['x'] and a['y']!=b['y'] for a in cont['labels'] for b in cont['labels'])
  assert min(x['size'] for x in cont['labels'])>=10.8
  pg.locator('#studioMore').click();pg.locator('#engravedMotion').select_option('blocks')
  pg.wait_for_function("document.querySelector('#engravedStaffAnnotations text.note-name')",timeout=60000);pg.locator('#studioOptionsDone').click()
  block=scoreinfo(pg);print('BLOCK',w,h,block['count'],flush=True);assert block['count']>0 and block['count']==block['fingers'] and block['count']%9==0 and block['markerCount']==0 and block['aidOverlap']==0 and block['nativeOverlap']==0,block
  pg.locator('#studioMore').click();pg.locator('#engravedMotion').select_option('systems')
  pg.wait_for_function("document.querySelector('#engravedVertical text.note-name')",timeout=60000);pg.locator('#studioOptionsDone').click()
  systems=scoreinfo(pg,True);print('SYSTEM',w,h,{k:v for k,v in systems.items() if k!='labels'},'sizes',sorted(set(round(x['size'],1) for x in systems['labels'])),flush=True)
  assert systems['count']==expected and systems['fingers']==expected and systems['markerCount']==0 and systems['aidOverlap']==0 and systems['nativeOverlap']==0,systems
  pg.locator('#studioMore').click();pg.locator('#scoreLyricsToggle').click()
  pg.wait_for_function("document.querySelector('#engravedVertical text.note-name') && !document.querySelector('#engravedVertical [class*=\"Lyrics\"]')",timeout=60000)
  pg.locator('#studioOptionsDone').click();hidden=scoreinfo(pg,True)
  assert hidden['count']==expected and hidden['fingers']==expected and hidden['lyrics']==0 and hidden['markerCount']==0 and hidden['aidOverlap']==0 and hidden['nativeOverlap']==0,hidden;assert not errors,errors
  print('HIDDEN',w,h,hidden['count'],'sizes',sorted(set(round(x['size'],1) for x in hidden['labels'])),flush=True)
  if '--zoom' in sys.argv:
   pg.locator('#studioMore').click();pg.locator('#scoreZoomRange').fill('70');pg.locator('#studioOptionsDone').click()
   pg.wait_for_function("document.querySelector('#engravedVertical text.note-name') && document.querySelectorAll('#engravedVertical text.note-name').length===54",timeout=60000)
   pg.wait_for_timeout(800);zoomed=scoreinfo(pg,True);assert zoomed['count']==expected and zoomed['fingers']==expected
   print('ZOOM',w,h,'staff gap',hidden['gap'],'->',zoomed['gap'],'font',sorted(set(round(x['size'],1) for x in hidden['labels'])),'->',sorted(set(round(x['size'],1) for x in zoomed['labels'])),flush=True)
   if zoomed['gap']>hidden['gap']+.5:assert max(x['size'] for x in zoomed['labels'])>=max(x['size'] for x in hidden['labels'])-.5
  pg.close()
 b.close()
