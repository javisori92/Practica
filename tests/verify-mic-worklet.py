"""Feed a synthetic tone through a real AudioWorklet. No microphone permission."""
import sys,threading,http.server,functools,re
from pathlib import Path
from playwright.sync_api import sync_playwright
base=Path(sys.argv[2])
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(base)))
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio','--autoplay-policy=no-user-gesture-required'])
 p=b.new_page(has_touch=True,is_mobile=True)
 p.goto('http://127.0.0.1:'+str(server.server_port)+'/simple-player.css')
 p.set_content('<!doctype html><body></body>')
 p.add_script_tag(content=next(s for s in re.findall(r'<script>(.*?)</script>',(base/'index.html').read_text(),re.S) if 'function detectPitch(samples' in s))
 p.evaluate("""async()=>{
  const a=new AudioContext(),o=a.createOscillator(),stream=a.createMediaStreamDestination();
  o.frequency.value=440;o.connect(stream);o.start();
  navigator.mediaDevices.getUserMedia=async()=>stream.stream;
  window.requestAnimationFrame=()=>0;
  window.notes=[];window.errors=[];
  window.mic=PulsoAudio.createMic({audioContext:a,onNoteOn:m=>notes.push(m),onError:e=>errors.push(String(e))});
  await mic.start();
 }""")
 p.wait_for_function('notes.length||errors.length',polling=50,timeout=5000)
 print(p.evaluate('({notes,errors})'))
 assert p.evaluate('notes[0]===69&&!errors.length')
 p.evaluate('mic.stop()')
