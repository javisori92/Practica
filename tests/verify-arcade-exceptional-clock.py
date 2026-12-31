"""Integrated route QA: synthetic two-piano-and-flute score, real MS Basic compatible samples.
Usage: python verify-unified-sound.py CHROME DIST
No personal/protected score is used. A disposable HTML copy adds diagnostics only.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,threading,http.server,functools,tempfile,json,time
root=Path(sys.argv[2]).resolve()
tmp=tempfile.TemporaryDirectory(prefix='p200-unified-'); site=Path(tmp.name)
for path in root.iterdir():
 if path.name!='index.html': (site/path.name).symlink_to(path.resolve(),target_is_directory=path.is_dir())
source=(root/'index.html').read_text(); anchor="if(catalogError){const warning=$('catalogStorageWarning')"
assert anchor in source
hook='''window.p200QA={clock:()=>{const a=getAudio(false);return {lag:a.currentTime-arcadeOutputClock.time(a,null,performance.now(),performance.timeOrigin,true),healthy:arcadeOutputClock.healthy()}},seed:async xml=>{const p=await PulsoImport.read(new File([xml],'qa.musicxml'));const choices=PracticaVoiceTrack.choices(p),guide=choices.find(x=>x.t.soundInstrument==='flute')||choices[0];p.arcadePrincipal=PracticaVoiceTrack.sourceConfig(p,guide.index);await PulsoEngrave.remember(p.id,{format:'musicxml',bytes:new TextEncoder().encode(xml)});pieces.push(p);return p.id;},state:()=>({flow:flowMode,all:allPlayer(),notes:notes.length,playing:!!hearing,events:hearing?.events?.length,status:$('status')?.textContent,score:piece?.id,peak:PracticaOutput.meter().peak}),setView:next=>setView(next),backing:()=>accompanimentEvents().map(n=>({beat:n.beat,duration:n.duration,original:n.writtenDuration,pitch:n.midi,track:n.trackId,part:n.xmlPart,timbre:n.timbre,expression:n.expression,playback:n.playback})),simple:()=>openSimplePlayer(false)};\n'''
(site/'index.html').write_text(source.replace(anchor,hook+anchor,1))
def note(p,o,d=2,v=1,staff=1):return f'<note><pitch><step>{p}</step><octave>{o}</octave></pitch><duration>{d}</duration><voice>{v}</voice><type>{"eighth" if d==2 else "whole" if d==16 else "quarter"}</type><staff>{staff}</staff></note>'
parts=[('P1','Piano primero',1,1,65),('P2','Piano segundo',1,2,35),('P3','Flute',74,3,80)]
xml='<score-partwise version="4.0"><work><work-title>QA sonido integrado</work-title></work><part-list>'+''.join(f'<score-part id="{i}"><part-name>{name}</part-name><score-instrument id="{i}-I1"><instrument-name>{"Piano" if prog==1 else "Flute"}</instrument-name></score-instrument><midi-instrument id="{i}-I1"><midi-channel>{ch}</midi-channel><midi-program>{prog}</midi-program><volume>{vol}</volume></midi-instrument></score-part>' for i,name,prog,ch,vol in parts)+'</part-list>'
for i,name,prog,ch,vol in parts:
 xml+=f'<part id="{i}">'
 for bar in range(3):
  attrs='<attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time>'+('<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>' if prog==1 else '<clef><sign>G</sign><line>2</line></clef>')+'</attributes>' if bar==0 else ''
  dyn='<direction><direction-type><dynamics><p/></dynamics></direction-type><staff>1</staff></direction>' if bar==0 else '<direction><direction-type><dynamics><f/></dynamics></direction-type><staff>1</staff></direction>' if bar==1 else ''
  pedal='<direction placement="below"><direction-type><pedal type="start" line="yes"/></direction-type><staff>2</staff></direction>' if i=='P1' else ''
  endpedal='<direction placement="below"><direction-type><pedal type="stop" line="yes"/></direction-type><staff>2</staff></direction>' if i=='P1' else ''
  rh=''.join(note(n,4 if i!='P2' else 5) for n in ('C','E','G','E','D','F','A','F'))
  lh='<backup><duration>16</duration></backup>'+pedal+note('C' if i=='P1' else 'F',3,16,5,2)+endpedal if prog==1 else ''
  xml+=f'<measure number="{bar+1}">'+attrs+dyn+rh+lh+'</measure>'
 xml+='</part>'
xml+='</score-partwise>'
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
http.server.ThreadingHTTPServer.request_queue_size=64
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(site)));threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h in [(1280,800)]:
  pg=browser.new_page(viewport={'width':w,'height':h},has_touch=w<1000,is_mobile=w<1000,service_workers='block');errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.route('https://**',lambda route:route.abort());pg.goto(f'http://127.0.0.1:{server.server_port}/');pg.set_default_timeout(30000)
  pg.locator('input[name=name]').fill('QA sonido');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click();pg.wait_for_function('window.p200QA');
  if pg.locator('#pianoSoundWelcomeKeep').is_visible():pg.locator('#pianoSoundWelcomeKeep').click()
  defaults=pg.evaluate('PracticaOutput.get()');assert defaults['automatic'] and defaults['expressive'] and defaults['pedalMode']=='automatic' and defaults['rememberAnalysis'],defaults
  pg.evaluate('x=>p200QA.seed(x)',xml)
  pg.evaluate("""()=>{const out=PracticaOutput;window.qaplans=[];window.PracticaOutput={...out,preparePerformance(c,rows,args){const v=out.preparePerformance(c,rows,args);qaplans.push({plan:v,rows:rows.length,key:args.key});return v;}}}""")
  pg.locator('#homeArcade').click();pg.locator('#pieces [data-piece]').filter(has_text='QA sonido integrado').first.click();pg.wait_for_timeout(500)
  if pg.locator('.ensemble-source-dialog').is_visible():pg.locator('.ensemble-source-dialog select').select_option(index=0);pg.locator('.ensemble-source-dialog').get_by_role('button',name='Usar pista seleccionada').click()
  pg.locator('#arcadeLobby').wait_for(timeout=8000);pg.locator('#arcadeLobbyOptions > summary').click();pg.locator('#arcadeInput').select_option('touch');pg.locator('#arcadeStart').click();pg.locator('#tuneBegin').wait_for(timeout=45000);assert pg.evaluate("arcadeDialog.dataset.mode==='tuning' && qaplans.length===0 && tuneMeter.hidden");pg.wait_for_timeout(1800);pg.evaluate("()=>{window.qaFreeze=false;const proto=AudioContext.prototype;let frozen=null;proto.getOutputTimestamp=function(){if(qaFreeze&&frozen)return frozen;const t={contextTime:this.currentTime-1.3,performanceTime:performance.now()};frozen=t;return t;}}");assert pg.evaluate("arcadeDialog.dataset.mode==='tuning' && qaplans.length===0");pg.locator('#tuneBegin').click();pg.wait_for_function("arcadeDialog.dataset.mode==='playing' && qaplans.length>0");pg.wait_for_function('PracticaOutput.meter().peak>0.0001',timeout=20000);clock=pg.evaluate('p200QA.clock()');assert abs(clock['lag']-1.3)<.03 and clock['healthy'],clock;pg.evaluate('qaFreeze=true');pg.wait_for_function("arcadeDialog.dataset.mode==='lobby'",timeout=3000);assert not pg.locator('#arcadeResult').is_visible();print('verified exceptional timestamp lag:',clock)
  p=pg.evaluate('qaplans[0]');print('actual Arcade',w,p,flush=True);assert p['rows']>10 and p['plan']['targetLufs']==-16 and p['plan']['factor']>0
  assert not errors,errors
  pg.close()
 browser.close()
server.shutdown();tmp.cleanup()
