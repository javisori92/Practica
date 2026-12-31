"""Existing native imports and actual Reproductor/Practice views, synthetic chords only."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import tempfile, sys
url, exe = sys.argv[1:3]
xml='''<score-partwise version="4.0"><work><work-title>QA slash</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'''
for i,(root,kind,bass) in enumerate([('A','major','E'),('C','major','G'),('F','major',None),('D','minor','F')]):
 xml+=f'<measure number="{i+1}">'+('<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>' if i==0 else '')+f'<harmony><root><root-step>{root}</root-step></root><kind>{kind}</kind>'+ (f'<bass><bass-step>{bass}</bass-step></bass>' if bass else '') +'</harmony><note><pitch><step>D</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type><staff>1</staff></note><backup><duration>4</duration></backup><note><pitch><step>E</step><octave>3</octave></pitch><duration>4</duration><voice>2</voice><type>whole</type><staff>2</staff></note></measure>'
xml+='</part></score-partwise>'
def setup(p):
 p.goto(url);p.locator('input[name=name]').fill('QA');p.locator('select[name=instrument]').select_option('piano');p.get_by_role('button',name='Crear usuario').click()
 if p.locator('#pianoSoundWelcomeKeep').is_visible():p.locator('#pianoSoundWelcomeKeep').click()
def enter(p,path):
 p.locator('[data-page=library]').click();p.locator('#files').set_input_files(str(path));p.locator('#scoreMetadataDialog').wait_for(timeout=60000);p.locator('#scoreMetadataSave').click();p.locator('#sheetViewer').wait_for()
def preview(p,title):
 p.locator('[data-page=library]').click();p.locator('#pieces [data-piece],#libraryListRows [data-piece]').filter(has_text=title).first.click();p.locator('#sheetViewer').wait_for()
def render_mode(p,mode):
 old=p.evaluate('__slashHistory.length')
 p.evaluate("m=>{ const e=document.getElementById('engravedMotion');e.value=m;e.dispatchEvent(new Event('change'));}",mode)
 sel='#engravedVertical svg' if mode=='systems' else '#engravedImage svg'
 p.locator(sel).first.wait_for(timeout=60000)
 p.wait_for_function('h=>__slashHistory.some(r=>r.horizontal===h)',arg=mode!='systems',timeout=60000)
 p.wait_for_timeout(350)
 q=p.evaluate('h=>__slashHistory.findLast(r=>r.horizontal===h)',mode!='systems')
 assert q['before']==3 and q['after']==['A/E','C/G','Dm/F'],q
 assert p.locator(sel).first.locator('[class*=StaffText]').count()>0,mode
 return q
with tempfile.TemporaryDirectory() as td,sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox','--mute-audio'])
 for native in [False,True]:
  p=b.new_page(viewport={'width':1366,'height':768},service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.set_default_timeout(60000)
  def hook(route):
   r=route.fetch();html=r.text();mark='async function render(src,piece,wantHorizontal=false'
   probe="""window.__inspectSlash=(bytes)=>{const d=new DOMParser().parseFromString(new TextDecoder().decode(bytes),'application/xml');return {basses:d.querySelectorAll('harmony>bass').length,slash:[...d.querySelectorAll('direction-type>words')].map(e=>e.textContent).filter(v=>v.includes('/'))};};window.__slashHistory=[];"""
   html=html.replace(mark,probe+mark);html=html.replace('let fresh=await cachedLayout(cacheKey);','let fresh=null;');mark2="if(format==='musicxml'&&!wantHorizontal&&!videoOptions)";html=html.replace(mark2,"window.__slashHistory.push({horizontal:wantHorizontal,before:__inspectSlash(src.bytes).basses,after:__inspectSlash(bytes).slash});"+mark2,1);route.fulfill(response=r,body=html)
  p.route(url,hook);setup(p);path=Path(td)/('synthetic.mscz' if native else 'synthetic.musicxml')
  if native:
   raw=p.evaluate('''async x=>{
    if(!window.WebMscore){const el=document.createElement('script');el.src='engraving/v1.2.1/webmscore.js';await new Promise((ok,err)=>{el.onload=ok;el.onerror=err;document.head.append(el)})}
    const score=await WebMscore.load('musicxml',new TextEncoder().encode(x));let archive;try{archive=await score.saveMsc('mscz')}finally{score.destroy(false)}
    const src=new Uint8Array(archive),d=new DOMParser().parseFromString(new TextDecoder().decode(await PulsoImport.nativeScoreXml(src,'qa.mscz')),'application/xml');
    d.documentElement.setAttribute('version','4.70');
    for(const h of d.querySelectorAll('Harmony')){
     const info=d.createElement('harmonyInfo');for(const field of [...h.children].filter(e=>['root','base','name','extension','degree'].includes(e.localName))){if(field.localName==='base'){const bass=d.createElement('bass');bass.textContent=field.textContent;field.remove();info.append(bass)}else info.append(field)}h.append(info);
    }
    return [...PracticaWrittenHarmony.replaceNativeZip(src,new TextEncoder().encode(new XMLSerializer().serializeToString(d)))];
   }''',xml);path.write_bytes(bytes(raw))
  else:path.write_text(xml)
  enter(p,path)
  if native:
   # Simulate the prior importer (valid root-only chords, old repair revision).
   legacy=p.evaluate('''async()=>{const p=PracticaCatalog.store.rows().find(x=>x.author==='Partitura importada'),o=await PulsoEngrave.original(p.id),d=new DOMParser().parseFromString(new TextDecoder().decode(o.bytes),'application/xml'),notes=[...d.querySelectorAll('measure>note')].map(n=>n.outerHTML);window.__originalSource=[...o.originalFile.bytes];const basses=[...d.querySelectorAll('harmony>bass')];for(const n of basses)n.remove();o.bytes=new TextEncoder().encode(new XMLSerializer().serializeToString(d));o.harmonyRepairRevision=1;o.keyRepairRevision=1;await PulsoEngrave.remember(p.id,o);return {id:p.id,removed:basses.length,bytes:[...o.bytes],raw:[...o.originalFile.bytes],notes};}''')
   assert legacy['removed']==3,legacy['removed'];p.reload();preview(p,'QA slash')
   q=p.evaluate('''async a=>{const o=await PulsoEngrave.original(a.id),d=new DOMParser().parseFromString(new TextDecoder().decode(o.bytes),'application/xml'),bass=[...d.querySelectorAll('harmony>bass>bass-step')].map(e=>e.textContent);for(const n of d.querySelectorAll('harmony>bass'))n.remove();const plain=new TextEncoder().encode(new XMLSerializer().serializeToString(d));return {bass,revision:o.harmonyRepairRevision,raw:JSON.stringify([...o.originalFile.bytes])===JSON.stringify(a.raw),unchanged:JSON.stringify([...plain])===JSON.stringify(a.bytes),notes:JSON.stringify([...d.querySelectorAll('measure>note')].map(n=>n.outerHTML))===JSON.stringify(a.notes)};}''',legacy)
   print('legacy',q,flush=True);assert q=={'bass':['E','G','F'],'revision':2,'raw':True,'unchanged':True,'notes':True},q
  p.locator('#sheetListen').click();p.wait_for_function('__slashHistory.length>0')
  # The initial view may be flow; choose systems first, then each mode.
  for mode in ['systems','flow','blocks']:print('player',native,mode,render_mode(p,mode),flush=True)
  p.evaluate("document.querySelector('#navHome').click()");preview(p,'QA slash');p.evaluate('__slashHistory=[]');p.locator('#sheetPractice').click();p.wait_for_timeout(200)
  p.locator('#recitalInput').select_option('touch');p.locator('[data-view=staff]').first.click(force=True);p.locator('#setupStart').click();print('Practice setup',p.locator('#scoreIntroStart').is_visible(),flush=True)
  # Preparation of the staff is the real Practice rendering, before playback.
  p.wait_for_function("__slashHistory.at(-1)?.after.length===3")
  assert p.evaluate('__slashHistory.at(-1).after')==['A/E','C/G','Dm/F']
  print('Practice',native,p.evaluate('__slashHistory.at(-1)'),flush=True)
  assert not errors,errors;p.close()
 b.close()
