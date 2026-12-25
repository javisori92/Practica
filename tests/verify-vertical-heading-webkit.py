from playwright.sync_api import sync_playwright
from pathlib import Path
import tempfile,sys
# Existing exercise style: repeated single D4/A3 notes, no copyrighted material.
fixture=Path(tempfile.gettempdir())/'qa-heading-alignment.musicxml'
title='Título largo de prueba para una partitura con varias líneas y una cabecera que se adapta al dispositivo'
subtitle='Lección de lectura y coordinación'
author='Autor de prueba con nombre y apellidos'
xml='<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1">'
for i in range(1,14):
    attrs='<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>' if i==1 else ''
    br='<print new-system="yes"/>' if i in (5,9,13) else ''
    upper='<note><pitch><step>D</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>'*4
    lower='<note><pitch><step>A</step><octave>3</octave></pitch><duration>1</duration><voice>2</voice><type>quarter</type><staff>2</staff></note>'*4
    bar='<barline location="right"><bar-style>light-heavy</bar-style></barline>' if i==13 else ''
    xml+=f'<measure number="{i}">'+br+attrs+upper+'<backup><duration>4</duration></backup>'+lower+bar+'</measure>'
fixture.write_text(xml+'</part></score-partwise>')
with sync_playwright() as p:
    browser=p.webkit.launch()
    for w,h in [(390,844),(844,390),(1024,768),(1366,768)]:
        pg=browser.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=w<1300,is_mobile=w<1300)
        errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
        pg.goto(sys.argv[1],wait_until='domcontentloaded')
        pg.locator('input[name=name]').fill('QA local');pg.locator('select[name=instrument]').select_option('piano')
        with pg.expect_navigation(wait_until='domcontentloaded'):pg.get_by_role('button',name='Crear usuario').click()
        pg.locator('[data-page=library]').click();pg.locator('#files').set_input_files(str(fixture))
        pg.locator('#scoreMetadataDialog').wait_for(state='visible',timeout=30000)
        pg.locator('#scoreMetadataTitle').fill(title);pg.locator('#scoreMetadataSubtitle').fill(subtitle);pg.locator('#scoreMetadataComposer').fill(author);pg.locator('#scoreMetadataSave').click()
        pg.locator('#sheetViewer').wait_for(state='visible');pg.locator('#sheetListen').click()
        pg.locator('#playerPlay').wait_for(state='visible',timeout=30000);pg.locator('#engravedImage svg').wait_for(timeout=60000)
        pg.locator('#studioMore').click();pg.locator('#engravedMotion').select_option('systems')
        pg.wait_for_function("document.querySelectorAll('#engravedVertical .engraved-vsystem').length===4",timeout=60000)
        assert not pg.locator('#scoreSystemCountControl').is_visible()
        pg.locator('#studioOptionsDone').click()
        result=pg.evaluate("""()=>{const outer=document.querySelector('#engravedVertical'),headers=outer.querySelectorAll('.engraved-vheading'),header=headers[0],title=header.querySelector('h2'),sub=header.querySelector('p:not(.engraved-vcomposer)'),author=header.querySelector('.engraved-vcomposer'),svg=header.parentElement.querySelector('svg'),v=svg.viewBox.baseVal;
          const range=document.createRange();range.selectNodeContents(author);const authorRight=range.getBoundingClientRect().right;
          const spans=[...svg.querySelectorAll('polyline.StaffLines')].map(e=>e.getAttribute('points').split(/[ ,]+/).map(Number)).filter(([x,y,z])=>y>=v.y&&y<=v.y+v.height&&z> x&&x>=v.x-1&&z<=v.x+v.width+2);
          const endpoint=Math.max(...spans.map(l=>l[2])), top=Math.min(...spans.map(l=>l[1])), bottom=Math.max(...spans.map(l=>l[1]));
          const bars=[...svg.querySelectorAll('polyline.BarLine')].map(e=>({p:e.getAttribute('points').split(/[ ,]+/).map(Number),stroke:Number(e.getAttribute('stroke-width'))||0})).filter(({p:[x,y,z,w]})=>Math.abs(x-z)<.1&&Math.min(y,w)>=top-8&&Math.max(y,w)<=bottom+8&&Math.abs(w-y)>50&&Math.abs(x-endpoint)<40);
          const nativeRight=bars.length?Math.max(...bars.map(({p,stroke})=>p[0]+stroke/2)):endpoint,point=svg.createSVGPoint();point.x=nativeRight;point.y=top;const right=point.matrixTransform(svg.getScreenCTM()).x;
          const intervals=[title,sub,author,svg].map(e=>{const r=e.getBoundingClientRect();return [r.top,r.bottom]});
          const styles=getComputedStyle(title);
          const nativeWidths=[...outer.querySelectorAll('.engraved-vsystem>svg')].map(s=>s.viewBox.baseVal.width);
          return {headerCount:headers.length,copy:[title.textContent,sub.textContent,author.textContent],font:styles.fontFamily,weight:styles.fontWeight,size:parseFloat(styles.fontSize),right,authorRight,gap:Math.abs(right-authorRight),intervals,nativeWidths,outerWidth:outer.clientWidth,scrollWidth:outer.scrollWidth};
        }""")
        print(w,h,result,errors,flush=True)
        assert result['headerCount']==1 and result['copy']==[title,subtitle,author],result
        assert 'Arial Black' in result['font'] and result['weight']=='900' and 18<=result['size']<=34
        assert result['gap']<=1.5,result
        assert all(result['intervals'][i][1]<=result['intervals'][i+1][0]+0.5 for i in range(3)),result
        assert result['nativeWidths'][-1]<result['nativeWidths'][0],result
        assert not errors,errors
        pg.close()
    browser.close()
