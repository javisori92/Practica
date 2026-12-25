"""Real WebKit OfflineAudioContext with synthetic single-frequency signals."""
from playwright.sync_api import sync_playwright
import sys
url=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8797/'
with sync_playwright() as p:
    browser=p.webkit.launch()
    for w,h in [(414,896),(896,414),(1024,768)]:
        context=browser.new_context(viewport={'width':w,'height':h},device_scale_factor=2,has_touch=True,is_mobile=True)
        page=context.new_page();errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
        # Simulated supported OS audio-session setter; actual hardware mute
        # is deliberately not claimed by a desktop browser test.
        page.add_init_script("Object.defineProperty(navigator,'audioSession',{value:{type:'auto'},configurable:true})")
        page.goto(url,wait_until='domcontentloaded')
        page.locator('input[name=name]').fill('QA Audio');page.locator('select[name=instrument]').select_option('piano');page.get_by_role('button',name='Crear usuario').click()
        page.locator('#micSettingsOpen').click();page.locator('#settingsTab-sound').click();page.locator('#masterVolume').wait_for()
        assert page.locator('#masterVolume').input_value()=='150'
        page.locator('#masterVolume').evaluate("(el)=>{el.value=185;el.dispatchEvent(new Event('input',{bubbles:true}))}")
        page.locator('#ignoreSilent').check()
        assert page.evaluate('navigator.audioSession.type')=='playback'
        page.locator('#micSettingsCancel').click();page.locator('#micSettingsDialog').wait_for(state='hidden')
        page.wait_for_function("navigator.audioSession.type==='auto'")
        page.locator('#micSettingsOpen').click();page.locator('#settingsTab-sound').click()
        assert page.locator('#masterVolume').input_value()=='150';assert not page.locator('#ignoreSilent').is_checked()
        page.locator('#masterVolume').evaluate("(el)=>{el.value=180;el.dispatchEvent(new Event('input',{bubbles:true}))}")
        page.locator('#ignoreSilent').check();page.locator('#micSettingsSave').click();page.locator('#micSettingsDialog').wait_for(state='hidden')
        assert page.evaluate('PracticaOutput.get()')=={'volume':180,'ignoreSilent':True}
        page.reload(wait_until='domcontentloaded');page.locator('#micSettingsOpen').click();page.locator('#settingsTab-sound').click()
        assert page.locator('#masterVolume').input_value()=='180' and page.locator('#ignoreSilent').is_checked()
        # Real oscillator + wave shaper rendering, no copyrighted material.
        audio=page.evaluate("""async()=>{const out=[];for(const [volume,amplitude] of [[100,.1],[150,.1],[200,.1],[200,3],[0,3]]){const ctx=new OfflineAudioContext(1,4800,48000);const storage={getItem:()=>JSON.stringify({volume,ignoreSilent:false})};const mixer=PracticaOutput.create({storage,navigator:{}}),osc=ctx.createOscillator(),gain=ctx.createGain();osc.frequency.value=440;gain.gain.value=amplitude;osc.connect(gain);gain.connect(mixer.output(ctx));osc.start(0);osc.stop(.1);const buffer=await ctx.startRendering();let peak=0;for(const x of buffer.getChannelData(0))peak=Math.max(peak,Math.abs(x));out.push(peak)}return out}""")
        print(w,h,'real peaks',audio, 'saved',page.evaluate('PracticaOutput.get()'),flush=True)
        assert abs(audio[0]-.1)<.002 and abs(audio[1]-.15)<.002 and abs(audio[2]-.2)<.002
        assert .89<=audio[3]<=.901 and audio[4]==0
        # Verify the active session returns to playback after recording ends.
        assert page.evaluate("""()=>{const done=PracticaOutput.beginCapture();const a=navigator.audioSession.type;done();return [a,navigator.audioSession.type]}""")==['play-and-record','playback']
        size=page.evaluate("""()=>{const d=document.getElementById('micSettingsDialog'),s=document.getElementById('settingsPane-sound');return [d.clientWidth,d.scrollWidth,s.clientWidth,s.scrollWidth]}""")
        assert size[1]<=size[0]+1 and size[3]<=size[2]+1,size
        if w==414:
            page.locator('#micSettingsCancel').click();page.locator('[data-page="library"]').click()
            page.locator('button[data-piece="demo"]').click();page.locator('#sheetViewer').wait_for()
            page.locator('#sheetListen').click();page.locator('#playerPlay').wait_for(timeout=30000)
            page.locator('#studioMore').click();page.locator('#studioVolume').wait_for()
            assert page.locator('#studioVolume').input_value()=='180'
            page.locator('#studioVolume').evaluate("(el)=>{el.value=120;el.dispatchEvent(new Event('input',{bubbles:true}))}")
            assert page.evaluate('PracticaOutput.get().volume')==120
            page.locator('#studioVolumeReset').click();assert page.evaluate('PracticaOutput.get().volume')==150
            page.locator('#studioOptionsDone').click()
        assert not errors,errors
        context.close()
    browser.close()
