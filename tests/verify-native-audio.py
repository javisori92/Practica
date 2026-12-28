"""Generate audio only in memory from isolated original synthetic notes, never user score."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,tempfile,threading,http.server,functools,shutil,time
engine=Path(sys.argv[2]);font=Path(sys.argv[3])
base=Path(__file__).resolve().parents[1]/'dist'
s=(base/'index.html').read_text();i=s.index('globalThis.PulsoImport=')
parser=s[s.rfind('<script>',0,i)+8:s.index('</script>',i)]
i=s.index('async function renderNativeMSBasic(source,piece)');oracle=s[i:s.index('async function navigationVisits(',i)]
j=s.index('function timeout(p,ms)');timeout=s[j:s.index('function getEngine()',j)]
nav=(base/'score-nav.js').read_text()
html='<script>'+parser+'</script><script src="webmscore.js"></script><script>'+timeout+'const getEngine=async()=>WebMscore;'+nav+'window.PracticaMSBasic={bank:async()=>await (await fetch("bank.sf3")).arrayBuffer()};'+oracle+'</script>'
def note(step):return f'<note><pitch><step>{step}</step><octave>4</octave></pitch><duration>2</duration><type>half</type></note>'
def part(id,step):
 return f'<part id="{id}"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>{note(step)}{note("F")}</measure></part>'
score='<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Flute</part-name><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>74</midi-program></midi-instrument></score-part><score-part id="P2"><part-name>Trumpet</part-name><midi-instrument id="I2"><midi-channel>2</midi-channel><midi-program>57</midi-program></midi-instrument></score-part></part-list>'+part('P1','C')+part('P2','E')+'</score-partwise>'
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 path=Path(tmp);(path/'index.html').write_text(html);(path/'bank.sf3').symlink_to(font)
 for f in ['webmscore.js','webmscore.lib.data','webmscore.lib.wasm','webmscore.lib.mem.wasm']:(path/f).symlink_to(engine/f)
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=tmp));threading.Thread(target=server.serve_forever,daemon=True).start()
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio','--autoplay-policy=no-user-gesture-required'])
 p=b.new_page();p.on('pageerror',lambda e:print('PAGE ERROR',e,flush=True));p.on('console',lambda e:print(e.type,e.text[:170],flush=True) if e.type in ('warning','error') else None);p.goto(f'http://127.0.0.1:{server.server_port}/')
 result=p.evaluate("""async x=>{const parsed=await PulsoImport.read(new File([x],'test.musicxml'));const {wav,route}=await renderNativeMSBasic({bytes:new TextEncoder().encode(x),format:'musicxml'},parsed);const a=new AudioContext(),buf=await a.decodeAudioData(wav.buffer.slice(wav.byteOffset,wav.byteOffset+wav.byteLength));let peak=0;for(let i=0;i<buf.length;++i)peak=Math.max(peak,Math.abs(buf.getChannelData(0)[i]));await a.close();return {size:wav.byteLength,peak,duration:buf.duration,count:route.visits.length};}""",score)
 print(result,flush=True);assert result['peak']>.0001
 b.close();server.shutdown()
