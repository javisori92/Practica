"""Actual Arcade entry, user score import, touch hit, accompaniment, replay and local ranking."""
import sys,tempfile,base64
from pathlib import Path
from playwright.sync_api import sync_playwright
xml='''<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA Arcade melodía</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>2</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes><direction><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>90</per-minute></metronome></direction-type><sound tempo="90"/></direction>
<note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>
<note><chord/><pitch><step>E</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>
<note><pitch><step>F</step><alter>1</alter><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type><staff>1</staff><notations><articulations><staccato/></articulations></notations></note>
<backup><duration>8</duration></backup><note><pitch><step>C</step><octave>3</octave></pitch><duration>8</duration><voice>2</voice><type>half</type><staff>2</staff></note></measure>
<measure number="2"><note><pitch><step>G</step><octave>4</octave></pitch><duration>8</duration><voice>1</voice><type>half</type><staff>1</staff></note><backup><duration>8</duration></backup><note><pitch><step>G</step><octave>3</octave></pitch><duration>8</duration><voice>2</voice><type>half</type><staff>2</staff></note></measure></part></score-partwise>'''
init="""
window.qaArcade={audio:null,starts:[],presses:[]};
for(const type of ['pointerdown','pointerup'])document.addEventListener(type,e=>{if(e.target.closest?.('#arcadeKeyboard')&&qaArcade.audio)qaArcade.presses.push({type,m:document.elementFromPoint(e.clientX,e.clientY)?.dataset.midi,time:PracticaTiming.outputTime(qaArcade.audio,e.timeStamp,performance.now(),performance.timeOrigin)})},true);
for(const name of ['createOscillator','createBufferSource']){
 const C=window.AudioContext||window.webkitAudioContext,old=C.prototype[name];
 C.prototype[name]=function(...args){qaArcade.audio=this;const src=old.apply(this,args),start=src.start;src.start=function(...args){qaArcade.starts.push({at:args[0],type:name,hz:src.frequency?.value||0});return start.apply(this,args)};return src}
}
"""
def create(pg,name='QA local',instrument='piano'):
    pg.locator('input[name=name]').fill(name);pg.locator('select[name=instrument]').select_option(instrument)
    with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
with tempfile.TemporaryDirectory() as temp,sync_playwright() as p:
    path=Path(temp)/'arcade.musicxml';path.write_text(xml)
    browser=p.webkit.launch()
    for w,h in [(414,896),(1180,820),(1024,768),(1366,768)]:
        pg=browser.new_page(viewport={'width':w,'height':h},device_scale_factor=2 if w<1300 and w!=1180 else 1,has_touch=w<1300,is_mobile=w<1300)
        pg.set_default_timeout(12000);errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
        pg.add_init_script(init);pg.goto(sys.argv[1],wait_until='domcontentloaded');create(pg)
        assert pg.locator('#homeArcade').is_visible()
        pg.evaluate("()=>{const c=PracticaArcade.challenge;PracticaArcade.challenge=(...a)=>{const x=c(...a);qaArcade.chart=x;return x}}")
        # Full-width one-column on phones, aligned three-card row on spacious layouts.
        if w>=640:
            b=[pg.locator(x).bounding_box() for x in ['#newLesson','.home-study-recital button','#homeArcade']]
            assert max(x['y'] for x in b)-min(x['y'] for x in b)<2,b
            assert max(x['height'] for x in b)-min(x['height'] for x in b)<2,b
        pg.locator('#homePage [data-page=library]').click();pg.locator('#files').set_input_files(str(path));pg.locator('#scoreMetadataDialog').wait_for(timeout=30000);pg.locator('#scoreMetadataSave').click();pg.locator('#sheetViewer').wait_for(timeout=30000)
        pg.locator('#sheetViewer').evaluate('d=>d.close()');pg.locator('#homeBrand').click();pg.locator('#homeArcade').click()
        pg.locator('#pieces [data-piece]').filter(has_text='QA Arcade melodía').click()
        pg.locator('#arcadeDialog').wait_for();assert '3 notas' in pg.locator('#arcadeDetails').inner_text(),pg.locator('#arcadeDetails').inner_text()
        rules=pg.locator('#arcadeLobbyRules')
        assert not rules.evaluate('e=>e.open') and not rules.locator('p').is_visible()
        rules.locator('summary').click();assert rules.evaluate('e=>e.open') and rules.locator('p').is_visible()
        rules.locator('summary').click();assert not rules.evaluate('e=>e.open')
        assert pg.locator('#arcadeStart').is_enabled();assert 'AR6-' not in pg.locator('#arcadeLobby').inner_text() and pg.locator('#arcadeCode').count()==0
        # The default spectacular mode is reversible. Classic uses exactly the same chart.
        fx=pg.locator('#arcadeEffects');assert fx.get_attribute('aria-pressed')=='true'
        fx.click();assert fx.get_attribute('aria-pressed')=='false'
        if w!=1180:fx.click();assert fx.get_attribute('aria-pressed')=='true'
        expected_fx='false' if w==1180 else 'true'
        # no look-ahead illumination and a real hit on a black key
        pg.evaluate('qaArcade.starts=[]');pg.locator('#arcadeStart').click();pg.locator('#tuneBegin').click(timeout=45000)
        pg.locator('#arcadeGame').wait_for(timeout=15000)
        assert pg.locator('#arcadeRecordLabel').inner_text()=='Récord:' and pg.locator('#arcadeRecordValue').inner_text()=='—'
        hud=pg.locator('#arcadeRecordHud').bounding_box();score=pg.locator('.arcade-score-hud').bounding_box();stage=pg.locator('#arcadeCanvas').bounding_box()
        assert hud['x']>=score['x']+score['width']-1 and hud['x']+hud['width']<=w+1,(hud,score,w)
        pg.wait_for_function("qaArcade.starts.length>0")
        first=pg.evaluate("qaArcade.starts[0].at")
        assert pg.evaluate('qaArcade.starts[0].hz')==2900,pg.evaluate('qaArcade.starts[:2]')
        beat=60/90;start=first+2*beat
        assert pg.locator('#arcadeKeyboard .is-held').count()==0
        # only E4, F#4 and G4 are playable targets; accompaniment includes C4 and low C3/G3
        assert pg.locator('#arcadeKeyboard [data-midi="48"]').count()==0
        # Schedule input in-page on the output clock with timestamped synthetic
        # physical events: a delayed headless timer must not alter their score.
        events=pg.evaluate("""async anchor=>{const held=[],times=[];const wait=t=>new Promise(resolve=>{const poll=()=>{if(PracticaTiming.outputTime(qaArcade.audio,null,performance.now(),performance.timeOrigin)>=t)resolve();else setTimeout(poll,3)};poll()});
          for(const [m,on,hold] of [[64,0,.40],[66,2/3,.075],[67,4/3,1.15]]){const k=document.querySelector('#arcadeKeyboard [data-midi="'+m+'"]'),r=k.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height*.86;
            const fire=(type,target)=>{const e=new PointerEvent(type,{bubbles:true,cancelable:true,pointerId:10,button:0,pointerType:'mouse',clientX:x,clientY:y});const now=performance.now(),at=PracticaTiming.outputTime(qaArcade.audio,null,now,performance.timeOrigin);Object.defineProperty(e,'timeStamp',{value:now+(target-at)*1000});k.dispatchEvent(e)};
            await wait(anchor+on);fire('pointerdown',anchor+on);held.push(k.classList.contains('is-held'));held.push(k.classList.contains('is-gold-held')===!!qaArcade.chart.notes.find(n=>n.midi===m)?.gold);const pressedAt=qaArcade.presses.at(-1).time;
            if(m===64){const pts=Number(document.querySelector('#arcadePoints').textContent.replaceAll('.',''));held.push(pts>0);held.push(document.querySelector('#arcadeRecordHud').classList.contains('new-record'));held.push(document.querySelector('#arcadeRecordLabel').textContent==='¡Nuevo récord!');held.push(document.querySelector('#arcadeRecordValue').textContent===document.querySelector('#arcadePoints').textContent);await wait(pressedAt+.20);held.push(Number(document.querySelector('#arcadePoints').textContent.replaceAll('.',''))>=pts);}
            await wait(pressedAt+hold);fire('pointerup',pressedAt+hold);held.push(!k.classList.contains('is-held'));held.push(!k.classList.contains('is-gold-held'));
          }return held}""",start)
        assert all(events),(events,pg.evaluate('qaArcade.presses'),start)
        pg.locator('#arcadeResult').wait_for(timeout=10000)
        assert 'AR6-' not in pg.locator('#arcadeResult').inner_text() and not pg.locator('#arcadeShareStatus').is_visible()
        details=pg.locator('#arcadeResultDetails')
        assert not details.evaluate('e=>e.open') and not pg.locator('#arcadeSummary').is_visible()
        assert pg.locator('#arcadeResultLabel').is_visible() and pg.locator('#arcadeRecordBadge').is_visible()
        details.locator('summary').click();assert details.evaluate('e=>e.open') and pg.locator('#arcadeSummary').is_visible()
        summary=pg.locator('#arcadeSummary').inner_text();points=pg.locator('#arcadeFinalPoints').inner_text();print('result',w,h,summary,points,'anchor',start,'presses',pg.evaluate('qaArcade.presses'),flush=True)
        assert '3 / 3 notas correctas' in summary,summary
        # Verify the exact fixed scoring formula against the measured event
        # timestamps, not the scheduler's requested targets. The headless
        # Retina render can occasionally delay a scheduled synthetic tap.
        measured=[x['time']-start for x in pg.evaluate('qaArcade.presses') if x['type']=='pointerdown']
        values=[]
        for actual,expected,length in zip(measured,[0,beat,2*beat],[beat,beat,2*beat]):
            error=abs(actual-expected);window=max(.085,min(.18,length*.33))
            values.append(1-.4*max(0,min(1,(error-.045)/(window-.045))))
        weights=pg.evaluate('qaArcade.chart.notes.map(n=>n.weight)')
        releases=[x['time']-start for x in pg.evaluate('qaArcade.presses') if x['type']=='pointerup']
        holds=[min(1,max(0,(releases[0]-measured[0])/beat)),1,min(1,max(0,(releases[2]-measured[2])/(2*beat)))]
        expected_points=round(sum(v*w for v,w in zip(values,weights))*5100/sum(weights))+round(sum(v*w for v,w in zip(holds,weights))*3400/sum(weights))+1500
        actual_points=int(points.split(' / ')[0].replace('.',''))
        assert abs(actual_points-expected_points)<=100,(actual_points,expected_points,measured)
        assert pg.locator('#arcadeFinalMeter').evaluate('e=>e.value')==actual_points
        assert pg.locator('#arcadeResultLabel').inner_text()==pg.evaluate('p=>PracticaArcade.performanceRating(p).label',actual_points)
        assert 'QA local' in pg.locator('#arcadeResultRanks').inner_text();breakdown=pg.locator('#arcadePointsBreakdown').inner_text();assert 'Racha: 1.500 / 1.500' in breakdown,breakdown;assert 'ataques' in breakdown and 'duración' in breakdown,breakdown;gold_count=pg.evaluate('qaArcade.chart.goldMeasures.length');assert (f'Dorados sin fallos: {gold_count}/{gold_count}' in breakdown) if gold_count else ('Dorados sin fallos' not in breakdown),breakdown
        details.locator('summary').click();assert not details.evaluate('e=>e.open') and not pg.locator('#arcadeSummary').is_visible()
        pg.screenshot(path=f'/tmp/arcade-169-result-{w}-{h}.png')
        # two keys in the initial accompaniment plus click and player presses must produce queued audio
        starts=pg.evaluate('qaArcade.starts')
        assert len(starts)>=8,starts
        pg.locator('#arcadeBack').click();pg.locator('#arcadeConfirmApply').click();pg.locator('#arcadeDialog').wait_for(state='hidden')
        pg.locator('#homeBrand').click();pg.reload(wait_until='domcontentloaded');pg.locator('#homeArcade').click()
        pg.locator('#pieces [data-piece]').filter(has_text='QA Arcade melodía').click();assert 'QA local' in pg.locator('#arcadeRanks').inner_text();assert pg.locator('#arcadeEffects').get_attribute('aria-pressed')==expected_fx
        if w==414:
            pg.screenshot(path='/tmp/arcade-lobby-414.png')
            pg.evaluate('qaArcade.starts=[];qaArcade.presses=[]');pg.locator('#arcadeStart').click();pg.locator('#tuneBegin').click(timeout=45000);pg.locator('#arcadeGame').wait_for();assert pg.locator('#arcadeRecordValue').inner_text()==points.split(' / ')[0];assert pg.locator('#arcadeRecordLabel').inner_text()=='Récord:';pg.screenshot(path='/tmp/arcade-game-414.png')
            pg.locator('#arcadeResult').wait_for(timeout=10000)
            assert pg.locator('#arcadeFinalPoints').inner_text()=='0 / 10.000'
            assert pg.locator('#arcadeResultLabel').inner_text()=='¡A seguir practicando!'
            assert not pg.locator('#arcadeRecordBadge').is_visible() and not pg.locator('#arcadeResultDetails').evaluate('e=>e.open')
            assert len(pg.evaluate('qaArcade.starts'))>=5,'count-in and automatic accompaniment even if player misses every note'
            assert points.split(' / ')[0]+' pts' in pg.locator('#arcadeResultRanks').inner_text()
            pg.locator('#arcadeBack').click();pg.locator('#arcadeConfirmApply').click();pg.locator('#arcadeDialog').wait_for(state='hidden')
            pg.locator('#pieces [data-piece]').filter(has_text='QA Arcade melodía').click()
            pg.evaluate('qaArcade.starts=[];qaArcade.presses=[]')
            pg.locator('#arcadeStart').click();pg.locator('#tuneBegin').click(timeout=45000)
            pg.locator('#arcadeGame').wait_for()
            pg.wait_for_function("qaArcade.starts.length>0")
            wrong=pg.evaluate("""async ()=>{const anchor=qaArcade.starts[0].at+4/3,wait=t=>new Promise(resolve=>{const poll=()=>{if(PracticaTiming.outputTime(qaArcade.audio,null,performance.now(),performance.timeOrigin)>=t)resolve();else setTimeout(poll,3)};poll()});
             const fire=(m,type,target)=>{const k=document.querySelector('#arcadeKeyboard [data-midi="'+m+'"]'),r=k.getBoundingClientRect(),e=new PointerEvent(type,{bubbles:true,cancelable:true,pointerId:10,button:0,pointerType:'mouse',clientX:r.x+r.width/2,clientY:r.y+r.height*.86});const now=performance.now(),at=PracticaTiming.outputTime(qaArcade.audio,null,now,performance.timeOrigin);Object.defineProperty(e,'timeStamp',{value:now+(target-at)*1000});k.dispatchEvent(e);};
             await wait(anchor);fire(64,'pointerdown',anchor);await wait(anchor+.40);fire(64,'pointerup',anchor+.40);
             const before=document.querySelector('#arcadePoints').textContent,streakBefore=document.querySelector('#arcadeStreak').textContent;
             await wait(anchor+.46);fire(65,'pointerdown',anchor+.46);const after=document.querySelector('#arcadePoints').textContent,streakAfter=document.querySelector('#arcadeStreak').textContent;fire(65,'pointerup',anchor+.51);return {before,after,streakBefore,streakAfter}}""")
            assert wrong['before']==wrong['after'] and wrong['streakBefore']=='1' and wrong['streakAfter']=='0',wrong
            print('PASS wrong key does not subtract earned points, breaks streak',wrong,flush=True)
            pg.locator('#arcadeExit').click();pg.locator('#arcadeConfirmApply').click();pg.locator('#arcadeDialog').wait_for(state='hidden')
            pg.locator('#pieces [data-piece]').filter(has_text='QA Arcade melodía').click()
        pg.locator('#arcadeStart').click();pg.locator('#tuneBegin').click(timeout=45000);pg.locator('#arcadeGame').wait_for();assert pg.locator('#arcadeRecordValue').inner_text()==points.split(' / ')[0];pg.locator('#arcadeExit').click();pg.locator('#arcadeConfirmApply').click();pg.locator('#arcadeDialog').wait_for(state='hidden')
        assert not errors,errors
        print('PASS',w,h,'catalog / chord reduction / timing / accompaniment / ranking / abort',flush=True)
        pg.close()
    pg=browser.new_page(viewport={'width':414,'height':896},has_touch=True,is_mobile=True)
    pg.add_init_script("navigator.mediaDevices.getUserMedia=()=>{window.qaMicRequested=true;return Promise.reject(new Error('QA mic must not be used by Arcade'))}")
    pg.goto(sys.argv[1],wait_until='domcontentloaded');create(pg,'QA viento','flute');assert pg.locator('#homeArcade').is_visible()
    pg.locator('#homeArcade').click();pg.locator('#pieces [data-piece=demo]').click();pg.locator('#arcadeDialog').wait_for()
    assert 'Flauta' in pg.locator('#arcadeTimbre').inner_text()
    fx=pg.locator('#arcadeEffects')
    assert fx.get_attribute('aria-pressed')=='true'
    # A reduced-motion preference temporarily supersedes persisted FX and restores it afterwards.
    pg.evaluate("()=>{window.PracticaAppearance={reduceMotion:()=>true};document.dispatchEvent(new CustomEvent('practicaappearancechange'))}")
    assert fx.is_disabled() and fx.get_attribute('aria-pressed')=='false'
    pg.evaluate("()=>{window.PracticaAppearance={reduceMotion:()=>false};document.dispatchEvent(new CustomEvent('practicaappearancechange'))}")
    assert fx.is_enabled() and fx.get_attribute('aria-pressed')=='true'
    pg.evaluate("()=>{window.qaTimbres=[];const old=PulsoTimbres.play;PulsoTimbres.play=function(...a){qaTimbres.push({instrument:a[8]||PulsoTimbres.current,kind:a[4]});return old.apply(this,a)}}")
    pg.locator('#arcadeStart').click();pg.locator('#tuneBegin').click(timeout=45000);pg.locator('#arcadeGame').wait_for(timeout=15000)
    assert pg.locator('#arcadeKeyboard .arcade-key').count()>0 and not pg.evaluate('!!window.qaMicRequested')
    key=pg.locator('#arcadeKeyboard .arcade-key.white').first
    rect=key.bounding_box();x=rect['x']+rect['width']/2;y=rect['y']+rect['height']*.85
    pg.mouse.move(x,y);pg.mouse.down();pg.mouse.up()
    assert pg.evaluate("qaTimbres.some(t=>t.instrument==='flute'&&t.kind==='key')"),pg.evaluate('qaTimbres')
    pg.locator('#arcadeExit').click();pg.locator('#arcadeConfirmApply').click();pg.locator('#arcadeDialog').wait_for(state='hidden')
    pg.locator('#homeBrand').click()
    assert 'Flauta' in pg.locator('#rutaProfile').inner_text()
    print('PASS flute profile plays same tactile piano Arcade without microphone, reduced motion overrides/restores FX',flush=True);browser.close()
