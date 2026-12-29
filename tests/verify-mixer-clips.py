"""Mix and clip QA. Synthetic MusicXML."""
from pathlib import Path
import functools,http.server,threading,sys,xml.etree.ElementTree as ET
from playwright.sync_api import sync_playwright
base=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
http.server.ThreadingHTTPServer.request_queue_size=64;server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
def note(p,o,staff,voice,type='eighth',dur=2,tie=''):
 return f'<note><pitch><step>{p}</step><octave>{o}</octave></pitch><duration>{dur}</duration>'+ (f'<tie type="{tie}"/>' if tie else '')+f'<voice>{voice}</voice><type>{type}</type><staff>{staff}</staff>'+ (f'<notations><tied type="{tie}"/></notations>' if tie else '')+'</note>'
def paper(piano,count):
 attrs='<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time>'+('<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>' if piano else '<clef><sign>G</sign><line>2</line></clef>')+'</attributes>'
 bars=[]
 for i in range(count):
  rh=''.join(note('C' if (i,j) in ((0,7),(1,0)) else 'CDEFGABG'[j],4,1,1,tie='start' if (i,j)==(0,7) else 'stop' if (i,j)==(1,0) else '') for j in range(8)) if piano else note('C',4,1,1,'quarter',4)+note('E',4,1,1,'quarter',4)+note('G',4,1,1,'half',8)
  lh='<backup><duration>16</duration></backup>'+''.join(note('CEGCDEGE'[j],3,2,2) for j in range(8)) if piano else ''
  bars.append(f'<measure number="{i+1}">'+(attrs if i==0 else '')+rh+lh+'</measure>')
 instr='Piano' if piano else 'Flute';program=1 if piano else 74
 return '<score-partwise version="4.0"><work><work-title>QA whole track</work-title></work><part-list><score-part id="P1"><part-name>'+instr+'</part-name><score-instrument id="I1"><instrument-name>'+instr+'</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>'+str(program)+'</midi-program></midi-instrument></score-part></part-list><part id="P1">'+''.join(bars)+'</part></score-partwise>'
def start(page):
 page.goto(f'http://127.0.0.1:{server.server_port}/');page.set_default_timeout(12000)
 page.locator('input[name=name]').fill('QA Desktop');page.locator('select[name=instrument]').select_option('piano');page.get_by_role('button',name='Crear usuario').click()
 if page.locator('#pianoSoundWelcomeKeep').is_visible():page.locator('#pianoSoundWelcomeKeep').click()
 page.wait_for_function('window.PracticaEditorWorkspace&&window.PracticaVoiceTrack')
def duo():
 d=ET.fromstring(paper(False,6));p=d.find('part');info=d.find('part-list/score-part')
 for node,parent in [(info,d.find('part-list')),(p,d)]:
  clone=ET.fromstring(ET.tostring(node).replace(b'P1',b'P2').replace(b'I1',b'I2').replace(b'Flute',b'Violin').replace(b'<step>C',b'<step>G'))
  parent.append(clone)
 p.find('measure/note').set('dynamics','41.11')
 p.find('measure/note').set('id','test-source')
 ET.SubElement(info.find('midi-instrument'),'volume').text='64'
 return ET.tostring(d,encoding='unicode')
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 for w,h in [(1280,800),(390,844),(844,390),(768,1024)]:
  p=b.new_page(viewport={'width':w,'height':h},service_workers='block',has_touch=True)
  errors=[];p.on("pageerror",lambda e:errors.append(str(e)))
  start(p)
  p.evaluate('async x=>{window.ed=await PracticaEditorWorkspace.open({xml:x,onSave:async v=>{window.saved=v}})}',duo())
  p.wait_for_timeout(300)
  print(w,p.locator('.pse-open-mix').count(),p.locator('.pse-open-mix').is_visible(),p.locator('.pse-track-pick').all_text_contents())
  p.locator('.pse-open-mix').click()
  assert p.locator('.sm-strip input').evaluate_all("a=>a.map(e=>e.value)")==["64","100","100"]
  p.locator('.sm-strip input').first.fill('42')
  p.locator('.sm-master input').fill('73')
  if w==768:
   p.get_by_role("button",name="Solo Flute").click()
   assert p.get_by_role("button",name="Solo Flute").get_attribute("aria-pressed")=="true"
  p.locator('.song-mixer header button').last.click()
  p.set_default_timeout(9000)
  p.locator('.pse-multi-toggle').first.click()
  lanes=p.locator('.pse-track-lane')
  def point(i):
   a=lanes.nth(i).bounding_box()
   return a['x']+2,a['y']+12
  x,y=point(1)
  p.mouse.move(x,y);p.mouse.down();p.mouse.move(x+7,y,steps=6);p.mouse.up()
  print(p.locator('.pse-lane-selection').count(),p.locator('.pse-measure-direct-copy').is_visible())
  p.locator(".pse-measure-direct-cut" if w==844 else ".pse-measure-direct-copy").click()
  p.touchscreen.tap(*point(2))
  p.locator('.pse-measure-direct-paste').click()
  p.get_by_text("Añadir sin borrar" if w==1280 else "Reemplazar fragmento",exact=True).click()
  p.wait_for_timeout(500)
  p.keyboard.press('Control+s')
  p.wait_for_timeout(300)
  p.wait_for_function('window.saved?.xml')
  saved=p.evaluate('saved.xml')
  parts=ET.fromstring(saved).findall('part')
  assert [len(t.findall('.//pitch')) for t in parts]==[17 if w==844 else 18,19 if w==1280 else 18]
  assert 'C' in [t.text for t in parts[1].findall('measure[1]/note/pitch/step')]
  inserted=next(n for n in parts[1].findall('measure[1]/note') if n.findtext('pitch/step')=='C')
  assert inserted.get('dynamics')=='41.11' and inserted.get('id')!='test-source'
  levels=p.evaluate("""async x=>{
   const parse=async xml=>{const p=await PulsoImport.read(new File([xml],"a.musicxml"));return [p.songMix?.master,p.tracks[0].notes[0].playback.songGain]};
   const xml=PracticaSongMix.importMuse(x,new TextEncoder().encode('<museScore><Score><Part id="5"/><Part id="6"/></Score></museScore>'),{master:{volumeDb:-6},tracks:[{partId:"5",out:{volumeDb:-6}}]});
   return [await parse(x),await parse(xml)]
  }""",saved)
  print(levels)
  assert levels==[[73,.3066],[50,.25]]
  midi=p.evaluate("""async bytes=>{const p=await PulsoImport.read(new File([new Uint8Array(bytes)],'q.mid'));return p.tracks[0].channelLevel}""",list(bytes.fromhex('4d546864000000060000000101e04d54726b00000011 00b00740 00903c50 8360803c00 00ff2f00')))
  assert midi==50,midi
  if w==768:
   assert p.evaluate("""async x=>{const p=await PulsoImport.read(new File([x],"a.musicxml"));return p.tracks.filter(t=>t.xmlPart==="P2").map(t=>t.notes[0].playback.songGain)}""",saved)==[0]
  assert not errors,errors
  p.close()
