"""Fresh isolated browser profiles. No audio/mic requests; preserve actual settings interaction."""
import sys
from playwright.sync_api import sync_playwright
url=sys.argv[1]
with sync_playwright() as p:
    browser=p.webkit.launch()
    for w,h in [(390,844),(844,390),(768,1024),(1024,768),(1366,768)]:
        phone=w<=600 and h>w
        for instrument in ['piano','flute']:
            page=browser.new_page(viewport={'width':w,'height':h},device_scale_factor=1,is_mobile=w<1100,has_touch=w<1100)
            errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
            page.goto(url,wait_until='domcontentloaded')
            page.locator('input[name=name]').fill('QA local')
            page.locator('select[name=instrument]').select_option(instrument)
            page.get_by_role('button',name='Crear usuario').click()
            page.locator('#micSettingsOpen').click()
            assert page.locator('#micSettingsDialog').is_visible()
            assert page.locator('#settingsTab-piano').is_visible()==(instrument=='piano')
            if phone: assert not page.locator('#settingsPane-entry').is_visible()
            else: assert page.locator('#settingsPane-entry').is_visible()
            def footer():
                return page.evaluate("""()=>{const d=document.querySelector('#micSettingsDialog').getBoundingClientRect(),save=document.querySelector('#micSettingsSave').getBoundingClientRect(),cancel=document.querySelector('#micSettingsCancel').getBoundingClientRect();return save.height>=38&&cancel.height>=38&&save.top>=d.top&&save.bottom<=d.bottom+.5&&save.left>=d.left&&save.right<=d.right+.5&&Math.abs(save.top-cancel.top)<2}""")
            assert footer()
            for key,control in [('entry','#micSensitivity'),('sound','#masterVolume'),('reading','#showScoreLine'),('piano','#cascadeRight'),('sync','#micLatency'),('backup','#settingsUsers')]:
                if key=='piano' and instrument!='piano':continue
                if phone and page.locator('#settingsBack').is_visible():page.locator('#settingsBack').click()
                page.locator('#settingsTab-'+key).click()
                assert page.locator(control).is_visible(),key
                assert footer(),key
                info=page.evaluate("""()=>{const s=document.querySelector('.settings-panes'),d=document.querySelector('#micSettingsDialog');return {s:[s.clientWidth,s.scrollWidth],d:[d.clientWidth,d.scrollWidth]}}""")
                assert info['s'][1]<=info['s'][0]+2 and info['d'][1]<=info['d'][0]+2,info
                if key=='entry':
                    assert page.locator('#micTestStart').is_visible()
                    assert page.locator('#micAuto').is_visible()
                    assert page.locator('#settingsTuner').is_visible()==(instrument=='flute')
                    if instrument=='flute':
                        page.locator('#settingsTuner').click();assert page.locator('#tunerDialog').is_visible();assert page.locator('#tunerListen').inner_text()=='Activar micrófono'
                        page.locator('#tunerCancel').click();assert not page.locator('#tunerDialog').is_visible()
                if key=='sync':assert page.locator('#touchCalStart').is_visible()==(instrument=='piano')
            if phone: page.locator('#settingsBack').click()
            page.locator('#settingsTab-sound').click()
            page.locator('#masterVolume').fill('175')
            assert page.locator('#masterVolumeValue').inner_text()=='175%'
            if phone:page.locator('#settingsBack').click();page.locator('#settingsTab-sound').click()
            assert page.locator('#masterVolume').input_value()=='175'
            page.locator('#micSettingsCancel').click()
            page.locator('#micSettingsOpen').click();page.locator('#settingsTab-sound').click()
            assert page.locator('#masterVolume').input_value()=='150'
            page.locator('#masterVolume').fill('175');page.locator('#micSettingsSave').click()
            page.reload(wait_until='domcontentloaded');page.locator('#micSettingsOpen').click();page.locator('#settingsTab-sound').click()
            assert page.locator('#masterVolume').input_value()=='175'
            assert not errors,errors
            print(f'PASS {w}x{h} {instrument} categories, footer, no overflow, volume save/cancel',flush=True)
            page.close()
    browser.close()
