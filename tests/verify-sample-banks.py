"""Actual PWA entrypoint and local audio sample banks in Chromium.
Run on localhost or HTTPS: python tests/verify-sample-banks.py URL CHROMIUM"""
from playwright.sync_api import sync_playwright
import sys
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[2],args=['--no-sandbox'])
 for w,h in [(414,896),(1024,768)]:
  pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=True,is_mobile=True)
  errors=[];paths=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.on('request',lambda r:paths.append(r.url))
  pg.goto(sys.argv[1],wait_until='domcontentloaded')
  pg.locator('input[name=name]').fill('QA piano');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click()
  pg.locator('#pianoSoundWelcome').wait_for(timeout=30000)
  assert not any('salamander-v1/piano.json' in x for x in paths),'optional sound downloaded before consent'
  pg.locator('#pianoSoundWelcomeDownload').click()
  pg.wait_for_function("PulsoTimbres.pianoBank==='salamander'",timeout=90000)
  assert any('salamander-v1/piano.json' in x for x in paths)
  assert pg.evaluate("async()=>!!await (await caches.open('practica-sample-banks-v1')).match(new URL('./sounds/salamander-v1/piano.json',location.href))")
  pg.reload(wait_until='domcontentloaded');pg.wait_for_function("PulsoTimbres.pianoBank==='salamander'")
  assert not pg.locator('#pianoSoundWelcome').is_visible(),'choice not persisted'
  result=pg.evaluate("""async()=>{const c=new OfflineAudioContext(2,32000*2,32000);const E=PulsoTimbres;const ok=await E.downloadPianoBank(c,'salamander');const notes=[21,60,108];const a=notes.map((n,i)=>E.play(c,n,.1+i*.5,.35,'guide',false,{gain:.5,sampleVelocity:[40,78,110][i],release:.045},c.destination,'piano'));const buf=await c.startRendering();return {ok,notes:a.map(x=>!!x),rms:[0,1,2].map(i=>{let s=0;const ch=buf.getChannelData(0);for(let j=Math.round((.1+i*.5)*32000);j<Math.round((.4+i*.5)*32000);j++)s+=ch[j]*ch[j];return Math.sqrt(s/9600)})}}""")
  assert result['ok'] and all(result['notes']) and min(result['rms'])>1e-6,result
  print(f'PASS {w}×{h}: Salamander consent, actual download/cache, persisted preference, 88-key endpoints audible',flush=True)
  if w==414:
   result=pg.evaluate("""async()=>{const E=PulsoTimbres;E.setPianoBank('msbasic');const ids=['piano','flute','recorder','ocarina','clarinet','alto-sax','tenor-sax','trumpet','trombone','oboe','guitar','violin','cello','xylophone','marimba','timpani','bass','bassoon','french-horn','tuba','piccolo','organ'];const results=[];for(const id of ids){const c=new OfflineAudioContext(1,32000*.8,32000),t=performance.now();const ok=await E.prepare(c,id);const a=E.play(c,id==='ocarina'?76:60,.05,.5,'guide',false,{gain:.6,sampleVelocity:88,release:.045},c.destination,id);const buf=await c.startRendering(),d=buf.getChannelData(0);let q=0;for(let i=0;i<d.length;i++)q+=d[i]*d[i];results.push({id,ok,played:!!a,rms:Math.sqrt(q/d.length),ms:Math.round(performance.now()-t)});}return results}""")
   assert len(result)==22 and all(x['ok'] and x['played'] and x['rms']>1e-6 for x in result),result
   print('PASS 22 MS Basic instrument presets decode and produce audio: max prepare/render ms',max(x['ms'] for x in result),flush=True)
   # Explicit forced network failure for new bank, verify Fluid legacy fallback.
   pg.route('**/sounds/msbasic-v1/flute.json',lambda r:r.abort())
   pg.evaluate("async()=>{await (await caches.open('practica-sample-banks-v1')).delete(new URL('./sounds/msbasic-v1/flute.json',location.href));}")
   pg.reload(wait_until='domcontentloaded')
   x=pg.evaluate("""async()=>{const c=new OfflineAudioContext(1,22050,22050);const ok=await PulsoTimbres.prepare(c,'flute');return {ok,played:!!PulsoTimbres.play(c,60,.01,.4,'guide',false,{gain:.5,release:.045},c.destination,'flute')}}""")
   assert x['ok'] and x['played'],x
   print('PASS legacy fallback when new timbre fetch fails',flush=True)
  assert not errors,errors
  pg.close()
 # New non-piano profile: no piano-only prompt or setting, no optional fetch.
 pg=b.new_page(viewport={'width':1024,'height':768},service_workers='block')
 paths=[];pg.on('request',lambda r:paths.append(r.url))
 pg.goto(sys.argv[1],wait_until='domcontentloaded')
 pg.locator('input[name=name]').fill('QA flauta');pg.locator('select[name=instrument]').select_option('flute');pg.get_by_role('button',name='Crear usuario').click();pg.wait_for_timeout(800)
 assert not pg.locator('#pianoSoundWelcome').is_visible()
 pg.locator('#micSettingsOpen').click();pg.locator('#settingsTab-sound').click();assert not pg.locator('#pianoSoundBankPanel').is_visible()
 assert not any('salamander-v1' in x for x in paths)
 pg.close()
 # Decline first-time download, reload, choose from settings later.
 pg=b.new_page(viewport={'width':1024,'height':768},service_workers='block')
 paths=[];pg.on('request',lambda r:paths.append(r.url))
 pg.goto(sys.argv[1],wait_until='domcontentloaded')
 pg.locator('input[name=name]').fill('QA piano');pg.locator('select[name=instrument]').select_option('piano');pg.get_by_role('button',name='Crear usuario').click();pg.locator('#pianoSoundWelcomeKeep').wait_for()
 pg.locator('#pianoSoundWelcomeKeep').click();pg.reload(wait_until='domcontentloaded');pg.wait_for_timeout(700)
 assert not pg.locator('#pianoSoundWelcome').is_visible() and pg.evaluate("PulsoTimbres.pianoBank==='msbasic'")
 assert not any('salamander-v1' in x for x in paths)
 # All three generated velocities actually map to distinct buffers.
 z=pg.evaluate("""async()=>{const c=new OfflineAudioContext(1,32000,32000), E=PulsoTimbres;const ok=await E.downloadPianoBank(c,'msbasic'),a=[52,88,112].map(v=>E.play(c,60,.05,.5,'guide',false,{gain:.5,sampleVelocity:v,release:.045},c.destination,'piano'));return {ok,distinct:new Set(a.map(x=>x.o.buffer)).size}}""")
 assert z=={'ok':True,'distinct':3},z
 pg.locator('#micSettingsOpen').click();pg.locator('#settingsTab-sound').click()
 pg.locator('#pianoSoundBankChoice').select_option('salamander')
 pg.route('**/sounds/salamander-v1/piano.json',lambda r:r.abort())
 pg.locator('#pianoSoundBankApply').click()
 pg.wait_for_function("document.querySelector('#pianoSoundBankStatus').textContent.includes('No se pudo descargar')")
 assert pg.evaluate("PulsoTimbres.pianoBank==='msbasic'"),'failed optional download changed live bank'
 pg.unroute('**/sounds/salamander-v1/piano.json')
 pg.locator('#pianoSoundBankChoice').select_option('salamander');pg.locator('#pianoSoundBankApply').click()
 pg.wait_for_function("PulsoTimbres.pianoBank==='salamander'",timeout=90000)
 pg.locator('#pianoSoundBankChoice').select_option('msbasic');pg.locator('#pianoSoundBankApply').click()
 pg.wait_for_function("PulsoTimbres.pianoBank==='msbasic'")
 # Explicit forced network failure with service workers blocked, routing the
 # new bank to an error and proving that legacy payload was requested.
 pg.route('**/sounds/msbasic-v1/flute.json',lambda r:r.abort())
 x=pg.evaluate("""async()=>{const c=new OfflineAudioContext(1,22050,22050);const ok=await PulsoTimbres.prepare(c,'flute');return {ok,played:!!PulsoTimbres.play(c,60,.01,.4,'guide',false,{gain:.5,release:.045},c.destination,'flute')}}""")
 assert x['ok'] and x['played'] and any('/sounds/flute.json' in x for x in paths)
 print('PASS non-piano no prompt, keep MS Basic persists, distinct velocity buffers, failed optional download retains MS Basic, settings retry and restored preference, actual legacy fallback',flush=True)
 pg.close()
 b.close()
