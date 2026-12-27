"""Decode a tiny synthetic test tone through the production bank loader; no external samples."""
import sys,tempfile,threading,http.server,functools,shutil,io,wave,base64,json,struct,math
from pathlib import Path
from playwright.sync_api import sync_playwright
base=Path(sys.argv[1]);exe=sys.argv[2];s=(base/'index.html').read_text();i=s.index('/* Local sample playback.');sample_script=s[i:s.index('</script>',i)]
i=s.index('globalThis.PulsoImport=');parser=s[s.rfind('<script>',0,i)+8:s.index('</script>',i)]
i=s.index('function validMeter(v)');clock=s[s.rfind('(function(root)',0,i):s.index('</script>',s.index('root.PulsoTimeline=',i))]
buf=io.BytesIO()
with wave.open(buf,'wb') as f:
 f.setnchannels(1);f.setsampwidth(2);f.setframerate(32000);f.writeframes(b''.join(struct.pack('<h',int(2000*math.sin(2*math.pi*440*i/32000))) for i in range(3200)))
sample=base64.b64encode(buf.getvalue()).decode();bank=json.dumps({'format':'practica-samples-v1','layers':[88],'samples':{'69':[sample]},'sampleRate':32000})
fixture='<score-partwise version="4.0"><work><work-title>Test original</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name></score-part><score-part id="P2"><part-name>Flute</part-name></score-part></part-list>'+''.join(f'<part id="{id}"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><note><pitch><step>A</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note></measure></part>' for id in ['P1','P2'])+'</score-partwise>'
files=['piano-arcade.js','voice-track.js','arcade-sequencer.js','arcade-sequencer.css','editor-workspace.js','editor-workspace.css','editor-tracks.css']
html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script>'+parser+'</script><script>'+clock+'</script><script>window.PulsoPlayback={connection:()=>({attack:.003,release:.045,offset:0}),velocity:()=>88};</script><script>'+sample_script+'</script>'+''.join(f'<script src="{x}"></script>' if x.endswith('.js') else f'<link rel="stylesheet" href="{x}">' for x in files)
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 root=Path(tmp);(root/'index.html').write_text(html)
 for f in files:shutil.copyfile(base/f,root/f)
 for family in ['msbasic-v1','salamander-v1']:
  folder=root/'sounds'/family;folder.mkdir(parents=True)
  for inst in ['piano','flute']:(folder/(inst+'.json')).write_text(bank)
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=tmp));threading.Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}/'
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox','--mute-audio'])
 pg=b.new_page(viewport={'width':390,'height':844});errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.goto(url)
 info=pg.evaluate('''async()=>{const t=PulsoTimbres;t.setPianoBank('salamander');const a=new AudioContext(),e=new AudioContext();t.setContextPianoBank(e,'msbasic');
    const [normal,editor]=await Promise.all([t.prepare(a,'piano'),t.prepare(e,'piano')]);const result=[normal,editor,t.activeBank(a,'piano'),t.activeBank(e,'piano'),t.pianoBank];await a.close();await e.close();return result;}''')
 assert info==[True,True,'salamander','msbasic','salamander'],info
 pg.evaluate('''xml=>{window.score=xml;window.calls=[];const bank=PulsoTimbres,old=bank.setContextPianoBank,play=bank.play;bank.setContextPianoBank=(c,f)=>{const r=old(c,f);calls.push(['bank',f]);return r};bank.play=(...args)=>{const result=play(...args);calls.push(['play',args[8],bank.activeBank(args[0],args[8]),!!result]);return result};PracticaVoiceTrack.open({xml,initialTitle:'QA',startCustom:true,onSave:()=>{}})}''',fixture)
 dlg=pg.locator('.as-dialog');dlg.wait_for();dlg.get_by_role('button',name='Reproducir').click()
 pg.wait_for_function("calls.some(c=>c[0]==='play'&&c[1]==='piano'&&c[2]==='msbasic'&&c[3])")
 dlg.get_by_role('button',name='Pausar').click();dlg.get_by_role('button',name='Cerrar').click()
 pg.evaluate('''async()=>{calls=[];await PracticaEditorWorkspace.open({xml:score,initialTitle:'QA',onSave:()=>{}})}''')
 ew=pg.locator('.ew-dialog');ew.wait_for();ew.get_by_role('button',name='Escuchar pista').click()
 pg.wait_for_function("calls.some(c=>c[0]==='play'&&c[1]==='piano'&&c[2]==='msbasic'&&c[3])")
 assert pg.evaluate("PulsoTimbres.pianoBank")== 'salamander'
 assert not errors,errors;print('PASS actual bank decoder and both editor players use MS Basic, global Salamander unchanged')
 b.close();server.shutdown()
