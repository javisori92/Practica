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
hook='''window.p200QA={seed:async xml=>{const p=await PulsoImport.read(new File([xml],'qa.musicxml'));await PulsoEngrave.remember(p.id,{format:'musicxml',bytes:new TextEncoder().encode(xml)});pieces.push(p);return p.id;},state:()=>({flow:flowMode,all:allPlayer(),notes:notes.length,playing:!!hearing,events:hearing?.events?.length,status:$('status')?.textContent,score:piece?.id,peak:PracticaOutput.meter().peak}),setView:next=>setView(next),backing:()=>accompanimentEvents().map(n=>({beat:n.beat,duration:n.duration,original:n.writtenDuration,pitch:n.midi,track:n.trackId,part:n.xmlPart,timbre:n.timbre,expression:n.expression,playback:n.playback})),simple:()=>openSimplePlayer(false)};\n'''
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
  pg=browser.new_page(viewport={'width':w,'height':h},has_touch=w<500,is_mobile=w<500,service_workers='block');errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.route('https://**',lambda route:route.abort());pg.goto(f'http://127.0.0.1:{server.server_port}/');pg.set_default_timeout(30000)
  pg.locator('input[name=name]').fill('QA sonido');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click();pg.wait_for_function('window.p200QA');
  if pg.locator('#pianoSoundWelcomeKeep').is_visible():pg.locator('#pianoSoundWelcomeKeep').click()
  defaults=pg.evaluate('PracticaOutput.get()');assert defaults['automatic'] and defaults['expressive'] and defaults['pedalMode']=='automatic' and defaults['rememberAnalysis'],defaults
  pg.evaluate('x=>p200QA.seed(x)',xml)
  pg.locator('#homePage [data-flow=player]').click();pg.locator('#pieces [data-piece]').filter(has_text='QA sonido integrado').first.click();pg.wait_for_function('p200QA.state().flow==="player" && p200QA.state().all');pg.evaluate('p200QA.setView("roll")')
  automatic=pg.evaluate('p200QA.backing()'); assert automatic
  # Every mode must preserve the authored mix and use immutable note data.
  def set_prefs(expr,mode):
   pg.evaluate('([expr,mode])=>PracticaOutput.commit({...PracticaOutput.get(),expressive:expr,pedalMode:mode})',[expr,mode])
  set_prefs(False,'written');written=pg.evaluate('p200QA.backing()');set_prefs(False,'off');off=pg.evaluate('p200QA.backing()');set_prefs(True,'automatic');again=pg.evaluate('p200QA.backing()')
  print('plans',w,len(automatic),len(written),len(off),flush=True)
  assert [(n['beat'],n['pitch'],n.get('track')) for n in automatic]==[(n['beat'],n['pitch'],n.get('track')) for n in off], 'written beats and instrument ownership cannot change'
  assert len(automatic)==len(written)==len(off)==len(again)
  assert automatic==again,'settings changes may not mutate the source score'
  pg.evaluate('''()=>{window.capture=[];window.captureRate=48000;const op=AudioNode.prototype.connect;AudioNode.prototype.connect=function(dest,...args){const result=op.call(this,dest,...args);if(dest===this.context.destination&&this.constructor.name==='WaveShaperNode'&&typeof this.context.createScriptProcessor==='function'){const ctx=this.context,proc=ctx.createScriptProcessor(2048,2,2),mute=ctx.createGain();mute.gain.value=0;window.captureRate=ctx.sampleRate;proc.onaudioprocess=e=>{window.capture.push([new Float32Array(e.inputBuffer.getChannelData(0)),new Float32Array(e.inputBuffer.getChannelData(1))]);};op.call(this,proc);op.call(proc,mute);op.call(mute,ctx.destination);window.captureNode=proc;}return result;};const out=PracticaOutput;window.plans=[];window.PracticaOutput={...out,preparePerformance(c,rows,args){const v=out.preparePerformance(c,rows,args);plans.push(v);return v;},prepareMeasuredPerformance(c,x,args){const v=out.prepareMeasuredPerformance(c,x,args);plans.push(v);return v;}}}''')
  pg.locator('#playerPlay').click();pg.wait_for_function('p200QA.state().playing');pg.wait_for_function('p200QA.state().peak>0.0001',timeout=20000);print('actual score sound',pg.evaluate('p200QA.state()'),flush=True)
  pg.wait_for_function('!p200QA.state().playing',timeout=20000);pg.wait_for_timeout(200)
  live=pg.evaluate('''()=>{const n=capture.length*2048,data=[new Float32Array(n),new Float32Array(n)];capture.forEach((v,i)=>{for(let c=0;c<2;c++)data[c].set(v[c],i*2048)});return {blocks:capture.length,plans,analysis:n?PracticaOutput.analyzePCM({numberOfChannels:2,sampleRate:captureRate,getChannelData:i=>data[i]}):null}}''');print('live capture',live,flush=True);assert live['analysis'] and live['plans'][0]['method']=='preflight' and live['analysis']['truePeakDb']<=-1+0.15,live
  # Simple player uses real Audio element backed by an offline-rendered WAV.
  pg.evaluate("""()=>{const Native=window.Audio;window.Audio=function(...args){const el=new Native(...args);window.p200SimpleAudio=el;return el;};window.Audio.prototype=Native.prototype;}""");pg.evaluate('p200QA.simple()');pg.locator('#simplePlayer input[type=search]').fill('QA sonido');pg.locator('.sp-song').first.click()
  pg.wait_for_function('document.querySelector(".sp-time input")?.value>0',timeout=45000)
  before=pg.evaluate('p200SimpleAudio.currentTime');pg.wait_for_timeout(450);assert pg.evaluate('p200SimpleAudio.currentTime')>before+.2; print('actual simple sound',w,pg.locator('.sp-status').text_content(),pg.locator('.sp-time').text_content(),flush=True)
  measured=pg.evaluate('''async()=>{const bytes=await(await fetch(p200SimpleAudio.src)).arrayBuffer(),c=new OfflineAudioContext(1,1,24000),buf=await c.decodeAudioData(bytes);return PracticaOutput.analyzePCM(buf)}''');print('simple WAV loudness',measured,flush=True);assert measured['truePeakDb']<=-1+0.15 and measured['peak']>0;assert abs(measured['loudness']-live['analysis']['loudness'])<1.0,(measured,live)
  assert not errors,errors
  pg.close()
 browser.close()
server.shutdown();tmp.cleanup()
