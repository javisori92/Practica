"""Fresh browser data only: real UI navigation; synthetic result records, no playing."""
import sys
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    browser=p.webkit.launch()
    for w,h in [(390,844),(844,390),(1024,768),(1366,768)]:
        page=browser.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1300,is_mobile=w<1300,timezone_id='Europe/Madrid')
        errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
        page.goto(sys.argv[1],wait_until='domcontentloaded')
        page.locator('input[name=name]').fill('QA local');page.locator('select[name=instrument]').select_option('piano')
        with page.expect_navigation(wait_until='domcontentloaded'):
            page.get_by_role('button',name='Crear usuario').click()
        page.locator('#usersTrigger').filter(has_text='QA local').wait_for()
        # Seed the same store API used by real practice sessions, with no
        # actual playing or microphone permission. Keep the active profile.
        page.evaluate("""()=>{const store=window.PracticaProfileStore.createStore(localStorage,['piano','flute']);const p=store.current(),now=new Date(),start=new Date(now.getFullYear(),now.getMonth(),now.getDate()).getTime();const common={profileId:p.id,alias:p.name,pieceId:'demo',title:'Primeros pasos',part:'Melodía',inst:'piano',mode:'pulse',input:'touch',segment:'all',recital:false,bpm:90,evaluationVersion:7,timingDifficulty:'balanced',complete:true};
          const normal=[{...common,attemptId:'qa-fresh',total:20,when:start+3000},{...common,attemptId:'qa-tie-a',total:70,when:start+2000},{...common,attemptId:'qa-tie-b',total:70,when:start+2000,complete:false},{...common,attemptId:'qa-first',total:90,when:start},{...common,attemptId:'qa-old-best',total:100,when:start-1},{...common,attemptId:'qa-notes',mode:'notes',total:85,when:start+4000},{...common,attemptId:'qa-flute',inst:'flute',input:'mic',total:51,when:start+5000},{...common,attemptId:'qa-chords-old',pieceId:'chords',title:'Dos manos',total:68,when:start-86400000}];
          store.setList(p.id,'attempts',normal);store.setList(p.id,'scores',[normal[4],normal[5],normal[6],normal[7]]);
          const b=store.add({name:'QA otro',instrument:'flute'});store.setList(b.id,'attempts',[{...common,attemptId:'qa-other',profileId:b.id,alias:b.name,inst:'flute',input:'mic',total:61,when:start+6000}]);store.select(p.id);
        }""")
        page.reload(wait_until='domcontentloaded');page.locator('[data-page=ranking]').click()
        panel=page.locator('#rankFilterPanel');assert panel.get_attribute('open') is None
        assert page.locator('#rankSummaryPanel').is_visible();assert not page.locator('#rankMarksPanel').is_visible()
        assert 'Actividad de hoy' in page.locator('#rankActivityTitle').inner_text()
        assert page.locator('#rankTopList tbody tr').count()==5
        points=lambda target:page.locator(target+' tbody .rank-points').all_inner_texts()
        assert points('#rankTopList')==['850 pts','200 pts','700 pts','700 pts','900 pts'],points('#rankTopList')
        assert 'Interrumpido' in page.locator('#rankTopList').inner_text()
        page.locator('#rankTabMarks').click();assert len(points('#rankList'))==3
        assert points('#rankList')[0].startswith('1000 pts'),points('#rankList')
        assert page.locator('#rankList th').first.inner_text()=='Fecha y hora'
        sticky=page.locator('#rankList .marks-table-scroll').evaluate("""e=>{const cell=e.querySelector('tbody td'),th=e.querySelector('thead th'),last=e.querySelector('thead th:last-child'),x=cell.getBoundingClientRect().left;e.scrollLeft=160;return {before:x,after:cell.getBoundingClientRect().left,scroll:e.scrollLeft,first:getComputedStyle(cell).position,head:getComputedStyle(th).position,last:getComputedStyle(last).position}}""")
        assert sticky['first']==sticky['head']==sticky['last']=='sticky' and abs(sticky['before']-sticky['after'])<2,sticky
        page.locator('#rankTabSummary').click();assert points('#rankTopList')[1]=='200 pts'
        assert not page.locator('#rankMode').is_visible()
        panel.locator('summary').first.click();page.locator('#rankMode').select_option('notes')
        assert points('#rankTopList')==['850 pts'];assert 'Solo notas' in page.locator('#rankActiveFilters').inner_text()
        page.locator('#rankFilterDone').click();assert panel.get_attribute('open') is None
        page.locator('#rankTabMarks').click();assert len(points('#rankList'))==1
        page.locator('#rankTabSummary').click();assert points('#rankTopList')==['850 pts']
        panel.locator('summary').first.click();assert page.locator('#rankMode').input_value()=='notes'
        page.locator('#rankMode').select_option('all');page.locator('#rankPiece').select_option('chords')
        assert 'Hoy no hay' in page.locator('#rankSummaryFairness').inner_text();assert 'Últimos intentos'==page.locator('#rankActivityTitle').inner_text()
        assert points('#rankTopList')==['680 pts'];assert page.locator('#rankSummary .rank-piece-stats').get_attribute('open') is None
        page.locator('#rankPiece').select_option('all');page.locator('#rankScope').select_option('all');page.locator('#rankInstrument').select_option('flute')
        assert points('#rankTopList')==['610 pts','510 pts'];assert 'Flauta' in page.locator('#rankActiveFilters').inner_text()
        page.locator('#rankFilterDone').click();page.locator('#rankTabHistory').click();assert page.locator('#rankGraph').is_visible() and page.locator('#rankSeries option').count()==2
        page.locator('#rankTabSummary').click();assert points('#rankTopList')==['610 pts','510 pts']
        data=page.evaluate("""()=>({w:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,rank:document.querySelector('#rankingPage').clientWidth,rankScroll:document.querySelector('#rankingPage').scrollWidth})""")
        assert data['scroll']<=data['w']+2 and data['rankScroll']<=data['rank']+2,data
        assert not errors,errors
        print(f'PASS {w}x{h}: local activity, marks, non-records, filters closed/reopen, prior-day fallback, instruments, history, no overflow',flush=True)
        page.close()
    browser.close()
