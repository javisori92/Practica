"""Sound controls and actual mixer output on synthetic fixtures. Chromium viewports."""
from pathlib import Path
import functools,http.server,threading,sys,tempfile
from playwright.sync_api import sync_playwright
dist=Path(sys.argv[2]).resolve(); temp=tempfile.TemporaryDirectory(prefix='practica-sound-qa-');base=Path(temp.name)
for f in dist.iterdir():
 if f.name!='index.html':(base/f.name).symlink_to(f.resolve(),target_is_directory=f.is_dir())
source=(dist/'index.html').read_text();i=source.index("if(catalogError){const warning=$('catalogStorageWarning')")
(base/'index.html').write_text(source[:i]+"window.qaSound={get:safeGet,set:safeSet};\n"+source[i:])
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
http.server.ThreadingHTTPServer.request_queue_size=64
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)))
threading.Thread(target=server.serve_forever,daemon=True).start()
xml='''<score-partwise version="4.0"><work><work-title>Sound QA original exercise</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part><score-part id="P2"><part-name>Flute</part-name><score-instrument id="I2"><instrument-name>Flute</instrument-name></score-instrument><midi-instrument id="I2"><midi-channel>2</midi-channel><midi-program>74</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><note><pitch><step>D</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note></measure></part><part id="P2"><measure number="1"><attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><note><pitch><step>G</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note></measure></part></score-partwise>'''
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio','--autoplay-policy=no-user-gesture-required'])
 for w,h in [(390,844),(844,390),(768,1024),(1280,800)]:
  p=browser.new_page(viewport={'width':w,'height':h},service_workers='block',has_touch=w<1100,color_scheme='dark' if w in (390,768) else 'light')
  errs=[];p.on('pageerror',lambda e:errs.append(str(e)))
  p.set_default_timeout(10000);p.goto(f'http://127.0.0.1:{server.server_port}/');p.locator('input[name=name]').fill('QA Sound');p.locator('select[name=instrument]').select_option('piano');p.get_by_role('button',name='Crear usuario').click()
  if p.locator('#pianoSoundWelcomeKeep').is_visible():p.locator('#pianoSoundWelcomeKeep').click()
  p.wait_for_function('window.PracticaEditorWorkspace&&window.PracticaVoiceTrack')
  def open_sound():
   p.locator('#micSettingsOpen').click();p.locator('#settingsTab-sound').click();p.locator('#soundNormalizationIntensity').scroll_into_view_if_needed()
  def fit():
   info=p.evaluate("""()=>{const s=document.querySelector('.settings-panes'),d=document.querySelector('#micSettingsDialog'),save=document.querySelector('#micSettingsSave').getBoundingClientRect(),r=d.getBoundingClientRect();return [s.scrollWidth<=s.clientWidth+2,d.scrollWidth<=d.clientWidth+2,save.top>=r.top&&save.bottom<=r.bottom+1]}""")
   assert all(info),info
  open_sound();fit()
  assert p.locator('#masterVolumeAuto').is_checked();assert p.locator('#soundRememberAnalysis').is_checked();assert p.locator('#toneNatural').is_checked();assert p.locator('#soundNormalizationIntensity').input_value()=='balanced';assert p.locator('#soundPedalMode').input_value()=='automatic'
  p.locator('#masterVolumeAuto').uncheck();assert p.locator('#soundNormalizationIntensity').is_disabled();p.locator('#masterVolumeAuto').check();p.locator('#soundNormalizationIntensity').select_option('high');p.locator('#soundRememberAnalysis').uncheck();p.locator('#toneFaithful').check();p.locator('#soundPedalMode').select_option('written');fit()
  p.locator('#micSettingsCancel').click();open_sound();assert p.locator('#soundNormalizationIntensity').input_value()=='balanced';assert p.locator('#toneNatural').is_checked()
  p.locator('#soundNormalizationIntensity').select_option('soft');p.locator('#soundRememberAnalysis').uncheck();p.locator('#toneFaithful').check();p.locator('#soundPedalMode').select_option('off');p.locator('#micSettingsSave').click();p.wait_for_function("!document.querySelector('#micSettingsDialog').open")
  p.reload(wait_until='domcontentloaded');open_sound();assert p.locator('#soundNormalizationIntensity').input_value()=='soft';assert not p.locator('#soundRememberAnalysis').is_checked();assert not p.locator('#toneNatural').is_checked();assert p.locator('#soundPedalMode').input_value()=='off';p.locator('#micSettingsCancel').click()
  assert p.evaluate("[qaSound.get('expressiveAccompaniment',true),qaSound.get('playerExpressive',true)]")==[False,False];assert p.evaluate("qaSound.set('playerExpressive',true)");assert p.evaluate("qaSound.get('expressiveAccompaniment',false)")
  open_sound()
  p.locator('#toneConcert').check();p.locator('#toneDetails summary').click()
  assert int(p.locator('#phraseAmount').input_value())>100
  p.locator('#rubatoAmount').press('Home');assert p.locator('#rubatoAmountValue').inner_text()=='0 %'
  p.locator('#toneReset').click();assert int(p.locator('#rubatoAmount').input_value())>=100
  p.locator('#rubatoAmount').press('Home');fit()
  p.locator('#micSettingsSave').click();p.wait_for_function("!document.querySelector('#micSettingsDialog').open")
  p.reload(wait_until='domcontentloaded');open_sound()
  assert p.locator('#toneConcert').is_checked() and p.locator('#rubatoAmount').input_value()=='0'
  p.locator('#micSettingsCancel').click();p.evaluate('window.PracticaEditorReady?.()')
  # The editor is opened with a complete original one-bar two-track exercise.
  p.evaluate('async x=>{window.ed=await PracticaEditorWorkspace.open({xml:x,onSave:async v=>{window.saved=v}})}',xml)
  p.locator('.pse-open-mix').click();p.locator('.sm-output-level').wait_for();meter=p.get_by_role('meter',name='Pico de salida general');assert meter.is_visible();assert meter.get_attribute('aria-valuetext')=='Sin señal'
  # Exercise the actual output analyser with a bounded isolated non-musical sine wave.
  p.evaluate("""async()=>{const a=new AudioContext(),osc=a.createOscillator(),gain=a.createGain();window.qaAudio={a,osc,gain};osc.frequency.value=240;gain.gain.value=.18;osc.connect(gain);gain.connect(PracticaOutput.output(a));await a.resume();osc.start();}""")
  p.wait_for_function("document.querySelector('.sm-meter')?.getAttribute('aria-valuetext')?.includes('dBFS')")
  val=float(meter.get_attribute('aria-valuenow'));assert -55<val<0,val
  info=p.evaluate("""()=>{const d=document.querySelector('.song-mixer').getBoundingClientRect(),r=document.querySelector('.sm-master').getBoundingClientRect(),m=document.querySelector('.sm-output-level').getBoundingClientRect();return [d.x>=0,d.right<=innerWidth+.5,d.y>=0,d.bottom<=innerHeight+.5,m.left>=r.left,m.right<=r.right+.5,m.bottom<=d.bottom+.5]}""")
  assert all(info),info
  contrasts=p.evaluate("""()=>{const l=document.querySelector('.sm-output-value'),panel=document.querySelector('.sm-master');const rgb=s=>s.match(/[0-9.]+/g).slice(0,3).map(Number),lum=c=>c.map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);const a=lum(rgb(getComputedStyle(l).color)),b=lum(rgb(getComputedStyle(panel).backgroundColor));return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)}""")
  assert contrasts>=4.5,contrasts
  p.evaluate('qaAudio.gain.gain.value=1.5')
  p.wait_for_function("document.querySelector('.sm-output-level')?.dataset.limiting==='true'")
  assert 'protección activa' in meter.get_attribute('aria-valuetext')
  p.evaluate("qaAudio.osc.stop();qaAudio.a.close()")
  p.locator('.song-mixer header button').last.click();assert not p.locator('.song-mixer').count()
  assert not errs,errs
  print(f'PASS {w}x{h}: default, draft cancel, saved fields after reload, global aliases; actual output peak {val:.1f} dBFS, mixer within viewport, no page errors',flush=True)
  p.close()
 browser.close()
