"""Verify synthetic MusicXML repeats, clef state, visual-only double bar and playback invariants."""
import sys,tempfile,threading,http.server,functools,shutil
from pathlib import Path
from playwright.sync_api import sync_playwright
s=Path('dist/index.html').read_text()
i=s.index('globalThis.PulsoImport=')
parser=s[s.rfind('<script>',0,i)+8:s.index('</script>',i)]
engine_dir=Path(sys.argv[2]) if len(sys.argv)>2 else None
layout=s[s.index('function continuousPageBudget('):s.index('// Reuse the engraved grand-staff symbol')]
parts=s[s.index('function soundingScoreParts('):s.index('function hideSilentPianoParts(')]
html='<!doctype html><meta charset="utf-8"><script>'+parser+'</script><script src="score-nav.js"></script><script>const enc=new TextEncoder();'+parts+layout+'</script>'
if engine_dir:html+='<script src="webmscore.js"></script>'
def clef(sign,line,num=None,extra=''):
 return f'<clef{f" number={chr(34)}{num}{chr(34)}" if num is not None else ""}{extra}><sign>{sign}</sign><line>{line}</line></clef>'
def note(step='C',octave=4,staff=1):
 return f'<note><pitch><step>{step}</step><octave>{octave}</octave></pitch><duration>4</duration><voice>{staff}</voice><type>whole</type><staff>{staff}</staff></note>'
def plan(changing=False,two=True):
 staves='<staves>2</staves>' if two else ''
 start=f'<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time>{staves}'+clef('G',2,1 if two else None)+(clef('F',4,2) if two else '')+'</attributes>'
 attrs=lambda i: start if i==0 else ('<attributes>'+clef('F',4,1)+ '</attributes>') if i==2 and changing else ''
 notes=lambda i: note('CDEG'[i],4)+(f'<backup><duration>4</duration></backup>'+note('G',3,2) if two else '')
 ms=[]
 for i in range(4):
  lb='<barline location="left"><bar-style>heavy-light</bar-style><repeat direction="forward"/></barline>' if i==1 else ''
  rb='<barline location="right"><bar-style>light-heavy</bar-style><repeat direction="backward"/></barline>' if i==2 else ('<barline location="right"><bar-style>light-heavy</bar-style></barline>' if i==3 else '')
  ms.append(f'<measure number="{i+1}">{lb}{attrs(i)}{notes(i)}{rb}</measure>')
 return '<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">'+''.join(ms)+'</part></score-partwise>'
def full_repeat():
 # Repeat starts at score start, so the first measure is cloned with its explicit G and F.
 xml=plan().replace('<barline location="left"><bar-style>heavy-light</bar-style><repeat direction="forward"/></barline>','')
 return xml.replace('<measure number="1">','<measure number="1"><barline location="left"><repeat direction="forward"/></barline>')
def check(page,xml,indices):
 return page.evaluate('''async ({xml,indices})=>{
  const doc=new DOMParser().parseFromString(xml,'application/xml'), written=await PulsoImport.read(new File([xml],'original.musicxml')), starts=written.notation.measureStarts,end=written.notation.end;
  const counts={},route={visits:indices.map((index,j)=>({index,from:starts[index],to:starts[index+1]??end,at:j*4,end:(j+1)*4,pass:counts[index]=(counts[index]||0)+1})),end:indices.length*4,changed:true};
  const bytes=PulsoScoreNav.unfold(doc,route,written.notation,written.tempi||[]);
  const out=new DOMParser().parseFromString(new TextDecoder().decode(bytes),'application/xml'),parsed=await PulsoImport.read(new File([bytes],'expanded.musicxml'));
  const measures=[...out.querySelectorAll('part > measure')];
  const clefs=measures.map(m=>[...m.querySelectorAll('attributes > clef')].map(c=>[(c.getAttribute('number')||'1'),c.querySelector('sign').textContent]));
  const right=measures.map(m=>m.querySelector('barline[location=right] > bar-style')?.textContent||'');
  // Compare exact played pitches, starts, and durations for each expanded visit.
  const source=written.tracks.filter(t=>!t.pianoHand&&!t.compositeTrack&&!t.reduction), dest=parsed.tracks.filter(t=>!t.pianoHand&&!t.compositeTrack&&!t.reduction);
  const same=source.length===dest.length&&source.every((t,k)=>{
   const expected=route.visits.flatMap(v=>t.notes.filter(n=>n.beat>=v.from&&n.beat<v.to).map(n=>[n.midi,n.beat-v.from+v.at,n.duration]));
   return JSON.stringify(expected)===JSON.stringify(dest[k].notes.map(n=>[n.midi,n.beat,n.duration]));
  });
  return {clefs,right,repeatCount:out.querySelectorAll('repeat,ending').length,notes:out.querySelectorAll('note').length,same,starts:parsed.notation.measureStarts,original:doc.querySelectorAll('repeat').length};
 }''',{'xml':xml,'indices':indices})
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 root=Path(tmp);(root/'index.html').write_text(html);shutil.copyfile(Path('dist/score-nav.js'),root/'score-nav.js')
 if engine_dir:
  for name in ['webmscore.js','webmscore.lib.data','webmscore.lib.wasm','webmscore.lib.mem.wasm']:shutil.copyfile(engine_dir/name,root/name)
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=tmp));threading.Thread(target=server.serve_forever,daemon=True).start()
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox'])
 page=b.new_page(viewport={'width':390,'height':844});page.goto(f'http://127.0.0.1:{server.server_port}/')
 indices=[0,1,2,1,2,3]
 result=check(page,plan(),indices);assert result['clefs']==[[['1','G'],['2','F']],[],[],[],[],[]],result
 assert result['right']==['light-light','','light-light','','light-light','light-heavy'],result
 assert result['repeatCount']==0 and result['notes']==12 and result['same'] and result['starts']==[0,4,8,12,16,20] and result['original']==2,result
 print('PASS piano: no redundant treble/bass clefs, repeat boundaries double, no jumps added, identical notes',flush=True)
 result=check(page,plan(changing=True),indices)
 assert result['clefs']==[[['1','G'],['2','F']],[],[['1','F']],[['1','G']],[['1','F']],[]],result
 assert result['same'],result
 print('PASS genuine clef change and restoration per staff',flush=True)
 result=check(page,full_repeat(),[0,1,2,0,1,2,3])
 assert result['clefs']==[[['1','G'],['2','F']],[],[],[],[],[],[]] and result['right']==['','','light-light','','','light-light','light-heavy'],result
 assert result['same'] and result['original']==2,result
 print('PASS first measure repeated with explicit clefs, no redundant signatures',flush=True)
 if engine_dir:
  engraved=page.evaluate('''async xml=>{
   const original=await PulsoImport.read(new File([xml],'original.musicxml')), bytes=new TextEncoder().encode(xml), oracle=await WebMscore.load('musicxml',bytes.slice());let route;
   try{route=PulsoScoreNav.visitsFromNative(await oracle.measurePositions(),original.notation)}finally{oracle.destroy(false)}
   const out=PulsoScoreNav.unfold(new DOMParser().parseFromString(xml,'application/xml'),route,original.notation,original.tempi||[]);
   const layout=nativeLayout(out),score=await WebMscore.load('musicxml',layout.bytes.slice());
   try{
    const positions=await score.measurePositions(),pages=await score.npages(),svg=await score.saveSvg(0,true);
    const doc=new DOMParser().parseFromString(typeof svg==='string'?svg:new TextDecoder().decode(svg),'image/svg+xml');
    const clefs=[...doc.querySelectorAll('.Clef')].length;
    const columns=[...new Set([...doc.querySelectorAll('polyline.BarLine')].map(e=>Number(e.getAttribute('points').trim().split(/[ ,]+/)[0])))].sort((a,b)=>a-b);
    const pairs=columns.slice(0,-1).filter((x,i)=>columns[i+1]-x>1&&columns[i+1]-x<20).length;
    return {visits:route.visits.map(v=>v.index),pages,measures:positions.elements.length,clefs,columns,pairs};
   }finally{score.destroy(false)}
  }''',plan())
  print('Native SVG',engraved,flush=True)
  assert engraved['visits']==indices and engraved['measures']==6 and engraved['pages']==1 and engraved['clefs']==2 and engraved['pairs']>=3,engraved
  print('PASS native MuseScore continuous SVG: one treble and one bass clef only, double-bar pairs',flush=True)
 b.close();server.shutdown()
