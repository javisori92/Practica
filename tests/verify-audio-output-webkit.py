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
        assert page.locator('#masterVolume').input_value()=='75'
        page.locator('#masterVolume').evaluate("(el)=>{el.value=93;el.dispatchEvent(new Event('input',{bubbles:true}))}")
        page.locator('#masterVolumeAuto').uncheck()
        page.locator('#ignoreSilent').check()
        assert page.evaluate('navigator.audioSession.type')=='playback'
        page.locator('#micSettingsCancel').click();page.locator('#micSettingsDialog').wait_for(state='hidden')
        page.wait_for_function("navigator.audioSession.type==='auto'")
        page.locator('#micSettingsOpen').click();page.locator('#settingsTab-sound').click()
        assert page.locator('#masterVolume').input_value()=='75';assert not page.locator('#ignoreSilent').is_checked();assert page.locator('#masterVolumeAuto').is_checked()
        page.locator('#masterVolume').evaluate("(el)=>{el.value=90;el.dispatchEvent(new Event('input',{bubbles:true}))}")
        page.locator('#ignoreSilent').check();page.locator('#micSettingsSave').click();page.locator('#micSettingsDialog').wait_for(state='hidden')
        assert page.evaluate('PracticaOutput.get()')=={'volume':90,'automatic':True,'ignoreSilent':True}
        page.reload(wait_until='domcontentloaded');page.locator('#micSettingsOpen').click();page.locator('#settingsTab-sound').click()
        assert page.locator('#masterVolume').input_value()=='90' and page.locator('#ignoreSilent').is_checked()
        page.locator('#masterVolumeTest').click()
        page.wait_for_function("document.getElementById('masterOutputLevel').textContent!=='Sin señal'",timeout=5000)
        meter=page.evaluate('PracticaOutput.meter()')
        assert meter['available'] and 0<meter['peak']<=.99901,meter
        print('Live output meter',meter,flush=True)
        page.wait_for_timeout(500)
        assert page.locator('#masterOutputLevel').inner_text()=='Sin señal'
        # Real oscillator + wave shaper rendering, no copyrighted material.
        audio=page.evaluate("""async()=>{const out=[];for(const [volume,amplitude] of [[50,.1],[75,.1],[100,.1],[100,3],[0,3]]){const ctx=new OfflineAudioContext(1,4800,48000);const storage={getItem:()=>JSON.stringify({volume,ignoreSilent:false})};const mixer=PracticaOutput.create({storage,navigator:{}}),osc=ctx.createOscillator(),gain=ctx.createGain();osc.frequency.value=440;gain.gain.value=amplitude;osc.connect(gain);gain.connect(mixer.output(ctx));osc.start(0);osc.stop(.1);const buffer=await ctx.startRendering();let peak=0;for(const x of buffer.getChannelData(0))peak=Math.max(peak,Math.abs(x));out.push(peak)}return out}""")
        print(w,h,'real peaks',audio, 'saved',page.evaluate('PracticaOutput.get()'),flush=True)
        assert abs(audio[0]-.1*.85)<.002 and abs(audio[1]-.15*.85)<.002 and abs(audio[2]-.2*.85)<.002
        assert .996<=audio[3]<=.99901 and audio[4]==0
        live=page.evaluate("""async()=>{const ctx=new AudioContext(),m=PracticaOutput.create({storage:{getItem:k=>k===PracticaOutput.KEY?JSON.stringify({volume:100,automatic:true}):null},navigator:{}}),osc=ctx.createOscillator(),g=ctx.createGain();await ctx.resume();osc.frequency.value=440;g.gain.value=1.3;osc.connect(g);g.connect(m.output(ctx));m.preparePerformance(ctx,[{on:0,end:2,peak:1.3}],{key:'static'});await new Promise(r=>setTimeout(r,100));osc.start();await new Promise(r=>setTimeout(r,450));const loud=m.meter();g.gain.value=0;await new Promise(r=>setTimeout(r,500));const silence=m.meter();await ctx.close();m.sample();return [loud,silence]}""")
        assert live[0]['available'] and live[0]['reducing'] and live[0]['peak']<=.99901 and live[0]['reduction']>4 and abs(live[0]['db']+5)<.5,live
        assert live[1]['peak']==0 and abs(live[1]['reduction']-live[0]['reduction'])<.3,live
        print('Fixed preflight real context',live,flush=True)
        if w==414:
            # Opposite-phase stereo peaks must not cancel in the level meter.
            stereo=page.evaluate("""async()=>{const ctx=new AudioContext(),m=PracticaOutput.create({storage:{getItem:k=>k===PracticaOutput.KEY?JSON.stringify({volume:100,automatic:false}):null},navigator:{}}),osc=ctx.createOscillator(),pos=ctx.createGain(),neg=ctx.createGain(),merge=ctx.createChannelMerger(2);await ctx.resume();pos.gain.value=1.3;neg.gain.value=-1.3;osc.connect(pos);osc.connect(neg);pos.connect(merge,0,0);neg.connect(merge,0,1);merge.connect(m.output(ctx));osc.start();await new Promise(r=>setTimeout(r,300));const peak=m.meter();await ctx.close();m.sample();return peak}""")
            assert stereo['available'] and stereo['peak']>.98 and stereo['peak']<=.99901 and stereo['preDb']>7 and stereo['reduction']==0,stereo
            print('Stereo manual',stereo,flush=True)
        # Verify the active session returns to playback after recording ends.
        assert page.evaluate("""()=>{const done=PracticaOutput.beginCapture();const a=navigator.audioSession.type;done();return [a,navigator.audioSession.type]}""")==['play-and-record','playback']
        size=page.evaluate("""()=>{const d=document.getElementById('micSettingsDialog'),s=document.getElementById('settingsPane-sound');return [d.clientWidth,d.scrollWidth,s.clientWidth,s.scrollWidth]}""")
        assert size[1]<=size[0]+1 and size[3]<=size[2]+1,size
        if w==414:
            page.locator('#micSettingsCancel').click();page.locator('[data-page="library"]').click()
            page.locator('button[data-piece="demo"]').click();page.locator('#sheetViewer').wait_for()
            page.locator('#sheetListen').click();page.locator('#playerPlay').wait_for(timeout=30000)
            page.locator('#studioMore').click();page.locator('#studioVolume').wait_for()
            assert page.locator('#studioVolume').input_value()=='90'
            page.locator('#studioVolume').evaluate("(el)=>{el.value=60;el.dispatchEvent(new Event('input',{bubbles:true}))}")
            assert page.evaluate('PracticaOutput.get().volume')==60
            page.locator('#studioVolumeReset').click();assert page.evaluate('PracticaOutput.get().volume')==75
            page.locator('#studioVolumeAuto').uncheck();assert page.evaluate('PracticaOutput.get().automatic')==False
            page.locator('#studioVolumeAuto').check();assert page.evaluate('PracticaOutput.get().automatic')==True
            page.locator('#studioOptionsDone').click()
        assert not errors,errors
        context.close()
    browser.close()
