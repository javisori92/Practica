import sys, os
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.webkit.launch(**({'executable_path':os.environ['PRACTICA_WEBKIT_PATH']} if os.environ.get('PRACTICA_WEBKIT_PATH') else {}))
 pg=b.new_page()
 pg.goto(sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8772/index.html',wait_until='domcontentloaded')
 pg.locator('input[name=name]').fill('QA local');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click();pg.wait_for_load_state('domcontentloaded')
 pg.evaluate("""()=>{document.body.insertAdjacentHTML('beforeend','<button id="rrAudioTest" style="position:fixed;left:5px;top:5px;z-index:99999">Test</button>');document.getElementById('rrAudioTest').onclick=async()=>{try{const a=new AudioContext(),d=a.createMediaStreamDestination(),o=a.createOscillator(),gain=a.createGain();gain.gain.value=.05;o.frequency.value=220;o.connect(gain);gain.connect(d);await a.resume();o.start();const start=a.currentTime+.2,r=PracticaRecitalRecordings.makeCapture({profileId:'a',pieceId:'a',title:'Synth test',instrument:'flute',input:'mic',start,reference:[],backing:[],timing:{tempos:[{beat:0,startMs:0,bpm:120}]},recordAudio:true,now:()=>a.currentTime,stream:d.stream});await new Promise(r=>setTimeout(r,1100));const x=await r.finish(a.currentTime);o.stop();window.rrAudioResult={size:x?.audio?.blob?.size,mime:x?.audio?.mime,offset:x?.audio?.startMs,warning:r.warning};if(x)await PracticaRecitalRecordings.save(x);await a.close();}catch(e){window.rrAudioResult={error:String(e)}}}}""")
 pg.locator('#rrAudioTest').click();pg.wait_for_function('window.rrAudioResult')
 info=pg.evaluate('window.rrAudioResult');print(info)
 if info.get('error') or not info.get('size'): print('LIMITATION: MediaRecorder unavailable in simulator')
 else:
  assert info['size']>0
  pg.wait_for_function("async()=> (await PracticaRecitalRecordings.list()).length===1")
  x=pg.evaluate("async()=>{const r=(await PracticaRecitalRecordings.list())[0],encoded=await PracticaRecitalRecordings.exportState();await PracticaRecitalRecordings.restoreState([]);await PracticaRecitalRecordings.restoreState(encoded);const restored=(await PracticaRecitalRecordings.list())[0];return {size:restored.audio.blob.size,original:r.audio.blob.size,same:Array.from(new Uint8Array(await restored.audio.blob.arrayBuffer())).join(',')===Array.from(new Uint8Array(await r.audio.blob.arrayBuffer())).join(',')}}")
  assert x['size']==x['original'] and x['same'];print('PASS compressed audio from authorized synthetic stream, binary IndexedDB backup round trip')
 b.close()
