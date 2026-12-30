"""Compare worker output against the synchronous encoder, including device gain."""
import sys,threading,http.server,functools
from pathlib import Path
from playwright.sync_api import sync_playwright
base=Path(sys.argv[2])
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(base)))
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 p=b.new_page(has_touch=True,is_mobile=True)
 p.goto('http://127.0.0.1:'+str(server.server_port)+'/simple-player.css')
 p.set_content('<!doctype html><body></body>')
 p.add_script_tag(url='audio-output.js')
 src=(base/'simple-player.js').read_text()
 p.add_script_tag(content='(function(){'+src[src.index('function wav('):src.index('// Render one score')].replace('document.currentScript?.src',"'simple-player.js'")+';Object.assign(window,{wav,encodeAudio})})();')
 result=p.evaluate("""async()=>{
 let frames=0;const timer=setInterval(()=>frames++,10);
 const data=Float32Array.from({length:32000*20},(_,i)=>Math.sin(i*.17)*.09);
 const pcm={length:data.length,numberOfChannels:1,getChannelData:()=>data};
 const reference=wav(pcm,32000,null);
 const result=await encodeAudio(pcm,32000,null,()=>true);
 clearInterval(timer);
 const a=new Uint8Array(await reference.arrayBuffer()),b=new Uint8Array(await result.arrayBuffer());
 return [a.length===b.length&&a.every((x,i)=>x===b[i]),frames,data.byteLength]
 }""")
 print(result)
 assert result[0] and result[1]>0 and result[2]==0
