"""Inject offline decoder failure and failed Salamander fetch; verify actual active-context fallback."""
from playwright.sync_api import sync_playwright
import sys
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[2],args=['--no-sandbox','--mute-audio'])
 p=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block')
 p.set_default_timeout(90000);paths=[];errors=[];p.on('request',lambda r:paths.append(r.url));p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(sys.argv[1],wait_until='domcontentloaded');p.locator('input[name=name]').fill('QA piano');p.locator('select[name=instrument]').select_option('piano');p.get_by_role('button',name='Crear usuario').click()
 p.locator('#pianoSoundWelcomeKeep').click()
 p.evaluate("""()=>{Object.defineProperty(OfflineAudioContext.prototype,'decodeAudioData',{configurable:true,value:function(){return Promise.reject(Error('QA offline decoder unavailable'))}})}""")
 p.locator('#micSettingsOpen').click();p.locator('#settingsTab-sound').click()
 p.locator('#pianoSoundBankChoice').select_option('salamander');p.locator('#pianoSoundBankApply').click();p.wait_for_function("PulsoTimbres.pianoBank==='salamander'")
 x=p.evaluate("""async()=>{const c=new AudioContext(),E=PulsoTimbres;const ok=await E.downloadPianoBank(c,'salamander');await E.preload(c,[40,78,110].map(v=>({midi:60,expression:{sampleVelocity:v},timbre:'piano'})));const nodes=[40,78,110].map(v=>E.play(c,60,c.currentTime,.2,'guide',false,{sampleVelocity:v,gain:.05},c.destination,'piano'));const out={ok,distinct:new Set(nodes.map(x=>x.o.buffer)).size,stats:E.qualityStats(c)};await c.close();return out;}""")
 assert x['ok'] and x['distinct']==3,x
 print('PASS injected OfflineAudioContext failure uses active AudioContext and all three Ligera samples',x,flush=True)
 # New browser context: deny Salamander payload to trigger MS Basic.
 q=b.new_page(service_workers='block');q.goto(sys.argv[1],wait_until='domcontentloaded')
 q.locator('input[name=name]').fill('QA fallback');q.locator('select[name=instrument]').select_option('piano');q.get_by_role('button',name='Crear usuario').click();q.locator('#pianoSoundWelcomeKeep').click()
 q.route('**/sounds/salamander-v1/piano.json',lambda r:r.abort())
 y=q.evaluate("""async()=>{const c=new OfflineAudioContext(2,32000,32000), E=PulsoTimbres;E.setPianoBank('salamander');const ok=await E.prepare(c,'piano');return {ok,family:E.pianoFallback,pref:E.pianoBank,played:!!E.play(c,60,.01,.3,'guide',false,{sampleVelocity:88,gain:.1},c.destination,'piano')}}""")
 assert y=={'ok':True,'family':'msbasic','pref':'salamander','played':True},y
 assert not errors,errors;print('PASS failed Salamander payload retains chosen preference and plays MS Basic',y,flush=True)
 b.close()
