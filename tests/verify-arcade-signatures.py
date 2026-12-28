"""Synthetic multi-part Arcade guide: save, real native rendering, old guide repair."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools,http.server,threading,sys
base=Path(sys.argv[2]).resolve()
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(base)));threading.Thread(target=server.serve_forever,daemon=True).start()
def score_part(id,name,program):return f'<score-part id="{id}"><part-name>{name}</part-name><score-instrument id="{id}I1"><instrument-name>{name}</instrument-name></score-instrument><midi-instrument id="{id}I1"><midi-channel>{1 if id=="P1" else 2}</midi-channel><midi-program>{program}</midi-program></midi-instrument></score-part>'
def attrs(first,clef):
 return '<attributes>'+('<divisions>4</divisions>' if first else '')+f'<key><fifths>{2 if first else 1}</fifths></key><time><beats>{4 if first else 3}</beats><beat-type>4</beat-type></time>'+f'<clef><sign>{clef}</sign><line>{2 if clef=="G" else 4}</line></clef></attributes>'
def bar(i,midi,step,clef):
 n=f'<note><pitch><step>{step}</step><octave>{midi}</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>'
 start=attrs(True,clef) if i==1 else attrs(False,'G') if i==3 else ''
 repeat='<barline location="left"><bar-style>heavy-light</bar-style><repeat direction="forward"/></barline>' if i==1 else ''
 ending='<barline location="right"><bar-style>light-heavy</bar-style><repeat direction="backward"/></barline>' if i==2 else ''
 return f'<measure number="{i}">'+start+repeat+n+f'<forward><duration>{12 if i<3 else 8}</duration></forward>'+ending+'</measure>'
xml='<score-partwise version="4.0"><work><work-title>QA Arcade signatures</work-title></work><part-list>'+score_part('P1','Flute',74)+score_part('P2','Cello',43)+'</part-list><part id="P1">'+''.join(bar(i,4,step,'G') for i,step in enumerate(['D','E','G','A'],1))+'</part><part id="P2">'+''.join(bar(i,3 if i<3 else 4,step,'F') for i,step in enumerate(['D','E','G','A'],1))+'</part></score-partwise>'
CHECK=r'''async ({source,saved})=>{const V=PracticaVoiceTrack,doc=V.parseDoc(saved),r=doc.documentElement,part=[...r.querySelectorAll(':scope > part')].find(p=>p.id.startsWith('PraticaArcadeMelody')),original=V.parseDoc(source);if(!part)throw Error('guide missing');
 const sigs=p=>[...p.querySelectorAll(':scope > measure')].map(m=>Array.from(m.querySelectorAll(':scope > attributes > :not(divisions)')).map(n=>n.localName+':'+n.textContent).join(','));
 const expected=['key:2,time:44,clef:G2','','key:1,time:34',''];const found=sigs(part);if(JSON.stringify(found)!==JSON.stringify(expected))throw Error('unexpected signatures '+JSON.stringify(found));
 const ser=new XMLSerializer();for(const id of ['P1','P2']){const a=original.querySelector('part[id="'+id+'"]'),b=doc.querySelector('part[id="'+id+'"]');if(ser.serializeToString(a)!==ser.serializeToString(b))throw Error('source part changed '+id);}
 const project=V.project({doc,id:part.id}),layout=await PulsoEngrave.draftLayout(project,true),svg=PulsoEngrave.draftContinuous(layout).svg,count=s=>['Clef','KeySig','TimeSig'].map(k=>s.querySelectorAll('path.'+k).length),clean=count(svg);
 if(clean[0]!==1||clean[1]<2||clean[2]<4)throw Error('native glyphs '+clean);if(layout.measures.length!==4)throw Error('native measure count');
 // Deliberately reconstruct the old redundant *attribute pattern* using this
 // synthetic score only, without modifying original source. Both renderings
 // must have identical real glyph counts, and old input remains byte-exact.
 for(const [i,m] of [...part.querySelectorAll(':scope > measure')].entries())if(i>0){const prev=part.querySelector(':scope > measure > attributes'),active=i<2?prev:part.querySelector(':scope > measure:nth-child(3) > attributes');let a=m.querySelector(':scope > attributes');if(!a){a=doc.createElement('attributes');m.prepend(a);}if(!a.querySelector('divisions'))a.prepend(prev.querySelector('divisions').cloneNode(true));for(const kind of ['key','time','clef'])if(!a.querySelector(kind))a.append((kind==='clef'?prev:active).querySelector(kind).cloneNode(true));}
 const legacy=V.project({doc,id:part.id}),oldBytes=new TextEncoder().encode(legacy),repair=V.normalizedEngraving(oldBytes),repairedDoc=V.parseDoc(new TextDecoder().decode(repair)),repaired=sigs(repairedDoc.querySelector('part'));if(JSON.stringify(repaired)!==JSON.stringify(expected))throw Error('legacy cleanup '+JSON.stringify(repaired));if(new TextDecoder().decode(oldBytes)!==legacy)throw Error('input mutated');
 const nativeLegacy=await PulsoEngrave.draftLayout(legacy,true),legacyCount=count(PulsoEngrave.draftContinuous(nativeLegacy).svg);if(JSON.stringify(legacyCount)!==JSON.stringify(clean))throw Error('native legacy '+legacyCount+' != '+clean);
 const fullClean=await PulsoEngrave.draftLayout(saved,true),fullLegacy=await PulsoEngrave.draftLayout(ser.serializeToString(doc),true),fullCounts=[count(PulsoEngrave.draftContinuous(fullClean).svg),count(PulsoEngrave.draftContinuous(fullLegacy).svg)];if(JSON.stringify(fullCounts[0])!==JSON.stringify(fullCounts[1]))throw Error('full ensemble glyph mismatch '+fullCounts);
 // No legacy repair touches written original instruments or intentional
 // changed signatures, nor explicit print-object attributes.
 const originalBytes=new TextEncoder().encode(source);if(V.normalizedEngraving(originalBytes)!==originalBytes)throw Error('original changed');
 const extra=V.parseDoc(legacy),m=extra.querySelector('part > measure:nth-child(2)'),c=m.querySelector('clef');c.setAttribute('print-object','yes');const e=V.parseDoc(new TextDecoder().decode(V.normalizedEngraving(new TextEncoder().encode(ser.serializeToString(extra)))));if(!e.querySelector('part > measure:nth-child(2) clef[print-object="yes"]'))throw Error('explicit display hint removed');
 return {found,clean,legacyCount,fullCounts,measures:layout.measures.length};}'''
def run(page):
 page.goto(f'http://127.0.0.1:{server.server_port}/');page.set_default_timeout(12000)
 page.locator('input[name=name]').fill('QA Arcade');page.locator('select[name=instrument]').select_option('piano');page.get_by_role('button',name='Crear usuario').click()
 if page.locator('#pianoSoundWelcomeKeep').is_visible():page.locator('#pianoSoundWelcomeKeep').click()
 page.wait_for_function('window.PracticaEditorEntry&&window.PracticaVoiceTrack')
 page.evaluate("xml=>{window.initialSession={};window.result=PulsoScanBridge.saveEdited(xml,'QA Arcade signatures',initialSession);}",xml)
 choice=page.locator('.ensemble-principal-dialog[open]');choice.wait_for(timeout=40000);choice.get_by_role('combobox').select_option('0');choice.get_by_role('button',name='Usar pista seleccionada').click()
 meta=page.locator('#scoreMetadataDialog[open]');meta.wait_for(timeout=40000);meta.locator('#scoreMetadataSave').click();page.evaluate('()=>window.result')
 id=page.evaluate('()=>PracticaCatalog.store.rows()[0].id');page.evaluate('id=>PulsoScanBridge.reopenSheet(id)',id)
 page.evaluate("()=>[...document.querySelectorAll('#sheetVoiceNotice button')].find(b=>b.textContent==='Editar melodía Arcade').click()")
 d=page.locator('.as-dialog[open]');d.wait_for(timeout=40000);page.wait_for_timeout(300);n=d.locator('.as-note.as-arc').first;n.evaluate('e=>e.scrollIntoView({block:"nearest",inline:"nearest"})');page.wait_for_timeout(180);box=n.bounding_box();assert box;page.mouse.click(box['x']+box['width']/2,box['y']+box['height']/2);d.get_by_role('button',name='Subir selección una octava',exact=True).click()
 d.get_by_role('button',name='Guardar versión Arcade',exact=True).click();page.wait_for_function('PracticaCatalog.store.rows()[0]?.arcadeVersion',timeout=40000)
 saved=page.evaluate('async ()=>new TextDecoder().decode((await PracticaPortableBooks.decodeLinkedSource(PracticaCatalog.store.rows()[0].arcadeVersion.source)).bytes)')
 # Original import received configuration metadata only; compare its actual source parts.
 source=page.evaluate('async id=>new TextDecoder().decode((await PulsoEngrave.original(id)).bytes)',id)
 print('PASS linked custom Arcade source and signatures',page.evaluate(CHECK,{'source':source,'saved':saved}),flush=True)
 page.reload();page.wait_for_function('window.PracticaVoiceTrack&&PracticaCatalog.store.rows()[0]?.arcadeVersion');assert page.evaluate('async ()=>new TextDecoder().decode((await PracticaPortableBooks.decodeLinkedSource(PracticaCatalog.store.rows()[0].arcadeVersion.source)).bytes)')==saved
 print('PASS reload persisted guide and original source untouched',flush=True)
with sync_playwright() as pw:
 b=pw.webkit.launch() if sys.argv[1]=='webkit' else pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio']);p=b.new_page(viewport={'width':1440,'height':900},service_workers='block');errors=[];p.on('pageerror',lambda e:errors.append(str(e)));run(p);warnings=[e for e in errors if e=='ResizeObserver loop completed with undelivered notifications.'];assert not [e for e in errors if e not in warnings],errors;
 if warnings:print('WebKit observed a ResizeObserver delivery warning; all signature assertions passed.',flush=True)
 b.close()
server.shutdown()
