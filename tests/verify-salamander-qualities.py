"""Actual PWA entrypoint, explicit tier consent, incremental reuse, offline and bounded PCM."""
from playwright.sync_api import sync_playwright
import sys
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[2],args=['--no-sandbox','--mute-audio'])
 p=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block')
 p.set_default_timeout(90000);paths=[];errors=[];p.on('request',lambda r:paths.append(r.url));p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(sys.argv[1],wait_until='domcontentloaded');p.locator('input[name=name]').fill('QA piano');p.locator('select[name=instrument]').select_option('piano');p.get_by_role('button',name='Crear usuario').click()
 p.locator('#pianoSoundWelcome').wait_for()
 assert not any('salamander-v1/' in x for x in paths)
 p.locator('#pianoSoundWelcomeQuality').select_option('salamander')
 p.locator('#pianoSoundWelcomeDownload').click();p.wait_for_function("PulsoTimbres.pianoBank==='salamander'")
 assert sum('salamander-v1/piano.json' in x for x in paths)==1
 assert not any('salamander-v1/alta.json' in x or 'salamander-v1/completa.json' in x for x in paths)
 p.locator('#micSettingsOpen').click();p.locator('#settingsTab-sound').click()
 choice=p.locator('#pianoSoundBankChoice')
 def choose(name):
  choice.select_option(name);p.locator('#pianoSoundBankApply').click();p.wait_for_function('v=>PulsoTimbres.pianoBank===v',arg=name)
 choose('salamander-alta')
 assert sum('salamander-v1/piano.json' in x for x in paths)==1
 assert sum('salamander-v1/alta.json' in x for x in paths)==1 and not any('salamander-v1/completa.json' in x for x in paths)
 def buffers(family,velocities):
  return p.evaluate("""async ({family,velocities})=>{
   const E=PulsoTimbres,c=new OfflineAudioContext(2,32000,32000);
   const ok=await E.downloadPianoBank(c,family);
   const initial=E.qualityStats(c).find(v=>v.family===family);
   await E.preload(c,velocities.map(v=>({midi:60,timbre:'piano',expression:{sampleVelocity:v,gain:.5}})));
   const values=velocities.map(v=>E.play(c,60,.01,.3,'guide',false,{sampleVelocity:v,gain:.5,release:.04},c.destination,'piano'));
   const min=E.play(c,21,.02,.28,'guide',false,{sampleVelocity:88,gain:.5},c.destination,'piano'),max=E.play(c,108,.5,.28,'guide',false,{sampleVelocity:88,gain:.5},c.destination,'piano');
   const out=await c.startRendering(),d=out.getChannelData(0);let q=0;for(let i=0;i<d.length;i++)q+=d[i]*d[i];
   return {ok,initial,distinct:new Set(values.map(x=>x.o.buffer)).size,ends:!!min&&!!max,rms:Math.sqrt(q/d.length),final:E.qualityStats(c)};
  }""",{'family':family,'velocities':velocities})
 high=buffers('salamander-alta',[14,40,49,61,78,93,110,124]);assert high['ok'] and high['distinct']==8 and high['initial']['decoded']==16 and high['ends'] and high['rms']>1e-6,high
 print('PASS Alta eight real velocity samples + bounded initial decode + endpoints + no extra network',high,flush=True)
 if '--alta-only' in sys.argv:b.close();sys.exit(0)
 # Failed complete opt-in must not change preference or erase the already-owned Alta bank.
 p.route('**/sounds/salamander-v1/completa.json',lambda route:route.abort())
 choice.select_option('salamander-completa');p.locator('#pianoSoundBankApply').click();p.wait_for_function("document.querySelector('#pianoSoundBankStatus').textContent.includes('No se pudo descargar')")
 assert p.evaluate("PulsoTimbres.pianoBank")== 'salamander-alta'
 p.unroute('**/sounds/salamander-v1/completa.json');choose('salamander-completa')
 assert sum('salamander-v1/piano.json' in x for x in paths)==1 and sum('salamander-v1/alta.json' in x for x in paths)==1 and sum('salamander-v1/completa.json' in x for x in paths)==2
 full=buffers('salamander-completa',[14,30,35,40,45,49,54,61,69,78,85,93,101,110,117,124]);assert full['ok'] and full['distinct']==16 and full['initial']['decoded']==16 and full['ends'] and full['rms']>1e-6,full
 print('PASS Completa sixteen real velocity samples + endpoints + failed upgrade retains Alta',full,flush=True)
 # Repeated wide-register/dynamic changes must not grow decoded memory without bound.
 stress=p.evaluate("""async()=>{const c=new OfflineAudioContext(2,32000,32000), E=PulsoTimbres;await E.downloadPianoBank(c,'salamander-completa');for(const v of [14,30,35,40,45,49,54,61,69,78,85,93,101,110,117,124])await E.preload(c,Array.from({length:88},(_,i)=>({midi:21+i,expression:{sampleVelocity:v},timbre:'piano'})));return E.qualityStats(c)}""")
 assert sum(x['bytes'] for x in stress)<=80*1024*1024,stress
 print('PASS bounded PCM across 88 notes × 16 velocities',stress,flush=True)
 p.reload(wait_until='domcontentloaded');p.wait_for_function("PulsoTimbres.pianoBank==='salamander-completa'")
 assert not p.locator('#pianoSoundWelcome').is_visible()
 before=len(paths);p.context.set_offline(True)
 offline=buffers('salamander-completa',[14,40,78,110,124]);assert offline['ok'] and offline['distinct']==5 and offline['rms']>1e-6,offline
 assert not any('salamander-v1/' in x for x in paths[before:]),paths[before:]
 p.context.set_offline(False);p.locator('#micSettingsOpen').click();p.locator('#settingsTab-sound').click();choose('salamander')
 assert sum('salamander-v1/alta.json' in x for x in paths)==1 and sum('salamander-v1/completa.json' in x for x in paths)==2
 assert not errors,errors
 print('PASS reload persists full, verified offline playback and downgrade does not fetch extra layers',flush=True)
 b.close()
