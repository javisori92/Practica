"""Actual compatible simple-player and optional real native MIDI progress.
Usage: PRACTICA_CHROMIUM_PATH=/path/to/chrome PRACTICA_MSBASIC_SF3=/path/to/official.sf3 python tests/verify-player-loading-progress-chromium.py
Only synthetic score/MIDI events. Optional SF3 is the official bank verified by the production engine.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os,threading,http.server,functools,tempfile,struct,hashlib
base=Path(os.environ.get('PRACTICA_QA_SITE',str(Path(__file__).resolve().parents[1]/'dist'))).resolve()
font=os.environ.get('PRACTICA_MSBASIC_SF3')
if font:
 font=Path(font)
 assert hashlib.sha256(font.read_bytes()).hexdigest()=='5ea2375e8bd7d8e71def1036978c1621e85b66934169b6a2744b27b9b3c2d99c'
tmp=tempfile.TemporaryDirectory();site=Path(tmp.name)
for f in base.iterdir():
 if f.name!='index.html':(site/f.name).symlink_to(f.resolve(),target_is_directory=f.is_dir())
s=(base/'index.html').read_text();i=s.index("if(catalogError){const warning=$('catalogStorageWarning')")
hook="""window.progressQA={
 seed:async xml=>{const p=await PulsoImport.read(new File([xml],'qa.musicxml'));await PulsoEngrave.remember(p.id,{format:'musicxml',bytes:new TextEncoder().encode(xml)});pieces.push(p);return p.id;},
 midi:async data=>{const p=await PulsoImport.read(new File([Uint8Array.from(data)],'qa-midi.mid'),{nativeArcade:true});p.title='QA progreso MIDI';p.arcadeMidiNative=true;p.arcadeOnly=true;pieces.push(p);return p.id;}
};\n"""
(site/'index.html').write_text(s[:i]+hook+s[i:])
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(site)));threading.Thread(target=server.serve_forever,daemon=True).start()
attrs='<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>'
notes=''.join(f'<note><pitch><step>{n}</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type></note>' for n in ('C','G','D','F'))
xml='<score-partwise version="4.0"><work><work-title>QA progreso compatible</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'+''.join(f'<measure number="{i+1}">'+(attrs if not i else '')+notes+'</measure>' for i in range(16))+'</part></score-partwise>'
def vlq(n):
 r=[n&127];n>>=7
 while n:r.insert(0,(n&127)|128);n>>=7
 return bytes(r)
track=bytes([0,255,81,3,7,161,32,0,192,0])
for i in range(32):
 pitch=(60,67,62,65)[i%4]
 track+=bytes([0,144,pitch,76])+vlq(480)+bytes([128,pitch,0])
track+=bytes([0,255,47,0])
midi=list(b'MThd'+struct.pack('>IHHH',6,0,1,480)+b'MTrk'+struct.pack('>I',len(track))+track)
init="""const AudioNative=window.Audio;window.Audio=class extends AudioNative{constructor(...a){super(...a);window.mediaProbe=this}};
window.progressErrors=[];addEventListener('unhandledrejection',e=>progressErrors.push(String(e.reason)));
window.observeLoad=()=>{window.loadLog=[];window.progressObserver?.disconnect();const panel=document.querySelector('.sp-loading'),record=()=>{if(panel.hidden)return;const bar=panel.querySelector('progress'),rect=panel.getBoundingClientRect();loadLog.push({n:parseInt(panel.querySelector('strong').textContent),known:bar.hasAttribute('value'),phase:panel.querySelector('.sp-loading-phase').textContent,ready:mediaProbe.readyState,paused:mediaProbe.paused,visible:rect.width>0&&rect.height>0,onscreen:rect.left>=0&&rect.right<=innerWidth+1});};progressObserver=new MutationObserver(record);progressObserver.observe(panel,{subtree:true,attributes:true,childList:true,characterData:true});};
"""
def observed(pg,kind):
 log=pg.evaluate('loadLog')
 assert log and log[0]['n']==0 and log[-1]['n']==100,(kind,log)
 assert all(log[i]['n']<=log[i+1]['n'] for i in range(len(log)-1)),(kind,log)
 assert all(x['ready']>=2 for x in log if x['n']==100),(kind,log)
 assert all(x['visible'] and x['onscreen'] for x in log),(kind,log)
 assert any(not x['known'] for x in log),(kind,log)
 assert pg.locator('.sp-loading').is_hidden()
 print(kind,[(x['n'],x['phase'],x['known']) for x in log],flush=True)
 return log
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('PRACTICA_CHROMIUM_PATH'),args=['--no-sandbox','--mute-audio'])
 for width,height in [(390,844),(1366,800)]:
  pg=b.new_page(viewport={'width':width,'height':height},has_touch=width<500,is_mobile=width<500,service_workers='block');errors=[];pg.on('pageerror',lambda e: errors.append(str(e)));pg.add_init_script(init)
  pg.route('https://**',lambda route:route.abort())
  if font:pg.route('https://raw.githubusercontent.com/musescore/MuseScore/**',lambda route:route.fulfill(status=200,headers={'Access-Control-Allow-Origin':'*','Content-Type':'application/octet-stream'},path=font))
  pg.goto(f'http://127.0.0.1:{server.server_port}/');pg.set_default_timeout(30000)
  pg.locator('input[name=name]').fill('QA progreso');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click();pg.wait_for_function('!!window.progressQA')
  if pg.locator('#pianoSoundWelcomeKeep').is_visible():pg.locator('#pianoSoundWelcomeKeep').click()
  pg.evaluate('x=>progressQA.seed(x)',xml)
  if font and width==390:pg.evaluate('x=>progressQA.midi(x)',midi)
  pg.locator('#homePage [data-flow=player]').click()
  def choose(title):
   pg.locator('#simpleCatalog').click();pg.locator('#simplePlayer input[type=search]').fill(title);pg.evaluate('observeLoad()');pg.locator('.sp-song').first.click()
   pg.wait_for_function("!mediaProbe.paused&&mediaProbe.currentTime>.05&&document.querySelector('.sp-loading').hidden",timeout=120000)
  def close():pg.locator('#simplePlayer header button').first.click();pg.locator('#simplePlayer').wait_for(state='detached')
  choose('QA progreso compatible')
  log=observed(pg,f'{width} compatible')
  assert any('muestras' in x['phase'] for x in log),log
  assert any('Creando archivo' in x['phase'] for x in log),log
  pg.wait_for_function("async()=> (await (await caches.open('practica-listening-wav-v1')).keys()).length>0")
  close();choose('QA progreso compatible')
  log=observed(pg,f'{width} cache')
  assert any('Audio guardado' in x['phase'] for x in log),log
  assert not any('Generando señal' in x['phase'] for x in log),log
  close()
  if font and width==390:
   choose('QA progreso MIDI')
   log=observed(pg,'native MIDI actual MS Basic')
   assert any('Cargando MS Basic' in x['phase'] and x['n']>9 for x in log),log
   assert any('Generando audio MIDI' in x['phase'] and x['known'] for x in log),log
   assert any('Creando archivo' in x['phase'] for x in log),log
   close()
  assert not errors and not pg.evaluate('progressErrors'),(errors,pg.evaluate('progressErrors'))
  pg.close()
 b.close()
server.shutdown();tmp.cleanup()
