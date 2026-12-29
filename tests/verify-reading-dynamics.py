"""Synthetic piano score: written dynamics yield only to overlapping note names."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys,tempfile
base=Path(sys.argv[2]).resolve();site=Path(tempfile.mkdtemp(prefix='qa-reading-dynamics-'))
for f in base.iterdir():
 if f.name!='index.html':(site/f.name).symlink_to(f.resolve(),target_is_directory=f.is_dir())
source=(base/'index.html').read_text();prefix="window.PulsoEngrave={";source=source.replace(prefix,prefix+"qaDyn:()=>({mode:motion,lanes:state?.blocks?.[selectedSystem]?.lanes,vertical:state?.systems?.map(s=>s.verticalLanes),geom:state?.systems?.map(s=>({lines:s.lines.map(x=>x.y),measure:s.measures.map(m=>[m.x,m.sx]),crop:s.crop}))}),",1)
at=source.index("if(catalogError){const warning=$('catalogStorageWarning')")
hook="window.playerQA={seed:async xml=>{const p=await PulsoImport.read(new File([xml],'qa.musicxml'));p.arcadePrincipal=PracticaVoiceTrack.sourceConfig(p,PracticaVoiceTrack.choices(p)[0].index);await PulsoEngrave.remember(p.id,{format:'musicxml',bytes:new TextEncoder().encode(xml)});pieces.push(p);return p.id;},setView:next=>setView(next),engraving:()=>PulsoEngrave.readiness(piece,part)};\n"; (site/'index.html').write_text(source[:at]+hook+source[at:])
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(site)));threading.Thread(target=server.serve_forever,daemon=True).start()
attrs='<attributes><divisions>4</divisions><fifths>0</fifths><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'.replace('<fifths>0</fifths>','<key><fifths>0</fifths></key>')
partlist='<part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list>'
def note(step,octave,staff):return f'<note><pitch><step>{step}</step><octave>{octave}</octave></pitch><duration>16</duration><voice>{staff}</voice><type>whole</type><staff>{staff}</staff></note>'
def dyn(name,staff,place='below',offset=None):return f'<direction placement="{place}"><direction-type><dynamics><{name}/></dynamics></direction-type>'+ (f'<offset>{offset}</offset>' if offset is not None else '')+f'<staff>{staff}</staff></direction>'
xml='<score-partwise version="4.0"><work><work-title>QA Dynamics</work-title></work>'+partlist+'<part id="P1">'+''.join(f'<measure number="{i+1}">'+(attrs if i==0 else '')+(dyn('mf',1) if i==0 else dyn('p',1,'above') if i==1 else '')+note('G',4,1)+(dyn('ff',1,'below',-8) if i==2 else '')+'<backup><duration>16</duration></backup>'+(dyn('pp',2) if i==0 else '')+note('G',3,2)+'</measure>' for i in range(4))+'</part></score-partwise>'
OBSERVE=r'''()=>{const qa=PulsoEngrave.qaDyn(),systems=qa.mode==='systems',host=document.getElementById(systems?'engravedVertical':'engravedImage'),labels=[...document.querySelectorAll(systems?'#engravedVertical .note-name':'#engravedStaffAnnotations .note-name')],marks=[...host.querySelectorAll('path.Dynamic')],box=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom}};return {qa,marks:marks.map(e=>({id:e.dataset.practicaDynamic,staff:e.dataset.practicaReadingDynamic||null,transform:e.getAttribute('transform'),path:e.getAttribute('d'),box:box(e)})),labels:labels.map(e=>({staff:e.dataset.staff,box:box(e)}))}}'''
def ready(p):p.wait_for_function('playerQA.engraving()==="ready"',timeout=90000)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio']);pg=b.new_page(viewport={'width':1440,'height':900},service_workers='block');errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.goto(f'http://127.0.0.1:{server.server_port}/');pg.set_default_timeout(12000)
 pg.locator('input[name=name]').fill('QA Dynamics');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click();pg.wait_for_function('window.playerQA',timeout=20000)
 if pg.locator('#pianoSoundWelcomeKeep').is_visible():pg.locator('#pianoSoundWelcomeKeep').click()
 pid=pg.evaluate('x=>playerQA.seed(x)',xml);pg.locator('#homePage [data-flow=player]').click();pg.locator('#pieces [data-piece]').filter(has_text='QA Dynamics').click();pg.evaluate('playerQA.setView("staff")')
 for mode in ['flow','systems']:
  pg.evaluate("m=>{const e=document.getElementById('engravedMotion');e.value=m;e.dispatchEvent(new Event('change'));}",mode);ready(pg)
  pg.evaluate('PulsoEngrave.setNoteNames(false)');ready(pg);before=pg.evaluate(OBSERVE)
  assert all(m['staff'] is None for m in before['marks']) and len(before['marks'])==4,before['marks']
  pg.evaluate('PulsoEngrave.setNoteNames(true)');ready(pg);after=pg.evaluate(OBSERVE)
  assert before['qa']['geom']==after['qa']['geom'],(mode,before['qa']['geom'],after['qa']['geom'])
  moved=[m for m in after['marks'] if m['staff']];assert sorted(m['staff'] for m in moved)==['1','2'],after['marks']
  unchanged=[m for m in after['marks'] if not m['staff']];assert len(unchanged)==2 and all(m['transform'] is None for m in unchanged),unchanged
  assert [m['path'] for m in before['marks']]==[m['path'] for m in after['marks']]
  for m in moved:
   a=m['box'];labels=[x['box'] for x in after['labels'] if x['staff']==m['staff'] and x['box']['left']<a['right'] and x['box']['right']>a['left']]
   assert labels and a['top']>=max(l['bottom'] for l in labels)-.1,(mode,m,labels)
  assert len(after['labels'])==8
  pg.screenshot(path='/tmp/p184-dynamics-'+mode+'.png')
  pg.evaluate('PulsoEngrave.setNoteNames(false)');ready(pg);restored=pg.evaluate(OBSERVE);assert all(m['transform'] is None for m in restored['marks'])
  assert pg.evaluate('async id=>new TextDecoder().decode((await PulsoEngrave.original(id)).bytes)',pid)==xml
  print('PASS',mode,'both staff dynamics move below labels; distant and above dynamics fixed; labels, geometry, paths and source unchanged; toggle back restores native positions',flush=True)
 assert not errors,errors;b.close()
server.shutdown()
