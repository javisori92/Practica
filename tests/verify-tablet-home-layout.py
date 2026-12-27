from pathlib import Path
import re,sys
from playwright.sync_api import sync_playwright
base = changed = Path(__file__).resolve().parents[1]/'dist'
index = (changed/'index.html').read_text()
head = index[:index.index('</head>')]
styles = []
for m in re.finditer(r'<style(?:\s[^>]*)?>.*?</style>|<link[^>]*rel="stylesheet"[^>]*>',head,re.S):
    tag=m.group()
    if tag.startswith('<style'):
        styles.append(tag)
    else:
        f=Path(re.search(r'href="([^"?]+)',tag).group(1))
        p=(changed if (changed/f).exists() else base)/f
        if p.exists(): styles.append('<style>'+p.read_text()+'</style>')
markup=index[index.index('<section id="homePage"'):index.index('<section id="instrumentsPage"')]
view = '<!doctype html><html data-appearance="dark" data-appearance-text="100"><head><meta name="viewport" content="width=device-width, initial-scale=1">'+''.join(styles)+'</head><body data-page="home"><main class="shell">'+markup+'</main></body></html>'
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox'])
    for w,h,touch,large in [(768,1024,True,False),(820,1180,True,False),(1024,768,True,False),(1180,820,True,False),(390,844,True,False),(844,390,True,False),(1366,768,False,False),(1024,768,True,True)]:
        page=browser.new_page(viewport={'width':w,'height':h},has_touch=touch,is_mobile=touch)
        page.set_content(view)
        page.evaluate('''large=>{
          if(large)document.documentElement.dataset.appearanceText="150";
          for (const id of ["recitalRecordingsOpen","pianoFreeOpen","homeArcade"])document.getElementById(id).hidden=false;
          const nav=document.getElementById("homeLibraryActions");
          const editor=nav.firstElementChild.cloneNode(true);
          editor.querySelector("strong").textContent="Editor";
          editor.querySelector("small").textContent="Crea y edita tus partituras.";
          nav.append(editor);
        }''',large)
        result=page.evaluate('''() => {
          const box=e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]};
          const groups={};
          for(const e of document.querySelectorAll(".home-menu-group")){
             groups[e.getAttribute("aria-labelledby")]=[box(e),...[...e.querySelectorAll(".ruta-nav-row:not([hidden])")].map(box)];
          }
          return {groups, w:document.documentElement.scrollWidth, grid:getComputedStyle(document.querySelector(".home-menu-grid")).gridTemplateAreas,coarse:matchMedia("(any-pointer:coarse)").matches};
        }''')
        print(w,h,large,result,flush=True)
        assert result['w']<=w+1,(w,result['w'])
        g=result['groups']
        if touch and w>=640 and h>=600 and not large:
            l,r,p,t=[g[s] for s in ['homeLibraryTitle','homeListenTitle','homeProgressTitle','homeToolsTitle']]
            assert l[0][0]==p[0][0] and r[0][0]==t[0][0] and r[0][0]>l[0][0] and r[0][1]==l[0][1] and p[0][1]==t[0][1]
            assert l[0][1]+l[0][3]<=p[0][1] and r[0][1]+r[0][3]<=t[0][1]
            player, recordings, recorder=r[1:]
            assert abs(player[1]-recorder[1])<1 and player[0]<recorder[0]
            assert abs(player[2]-recorder[2])<1 and abs(recordings[0]-player[0])<1
            assert abs(recordings[0]+recordings[2]-recorder[0]-recorder[2])<1
            assert abs(recordings[1]-l[2][1])<1 and abs(player[1]-l[1][1])<1
            for group in (l,r,p,t):
                assert all(x[3]>=64 for x in group[1:])
        assert page.locator('#pianoFreeOpen strong').inner_text()=='Grabadora'
        assert page.locator('[aria-labelledby=homeLibraryTitle] button[data-page=library]').count()>=1
        assert page.locator('[aria-labelledby=homeListenTitle] button[data-flow=player]').count()==1
        if touch and w>=640 and h>=600 and not large:
            page.evaluate("document.getElementById('pianoFreeOpen').hidden=true;document.getElementById('windFreeOpen').hidden=false")
            player=page.locator('[aria-labelledby=homeListenTitle] button[data-flow=player]').bounding_box()
            recorder=page.locator('#windFreeOpen').bounding_box()
            recordings=page.locator('#recitalRecordingsOpen').bounding_box()
            assert abs(player['y']-recorder['y'])<1 and abs(player['width']-recorder['width'])<1
            assert abs(recordings['x']+recordings['width']-recorder['x']-recorder['width'])<1
            page.evaluate("document.getElementById('windFreeOpen').hidden=true")
            player=page.locator('[aria-labelledby=homeListenTitle] button[data-flow=player]').bounding_box()
            recordings=page.locator('#recitalRecordingsOpen').bounding_box()
            assert abs(player['width']-recordings['width'])<1
        page.close()
    browser.close()
