"""Synthetic isolated chord symbols, compatible native 4.7 imports, no false N.C."""
import sys
from playwright.sync_api import sync_playwright
url,exe=sys.argv[1:3]
head='<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>QA armonía 4.7</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">'
attrs='<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>'
note='<note><pitch><step>C</step><octave>5</octave></pitch><duration>4</duration><type>whole</type></note>'
h=lambda root,kind:'<harmony><root><root-step>'+root+'</root-step></root><kind>'+kind+'</kind></harmony>'
xml=head+''.join('<measure number="'+str(i+1)+'">'+(attrs if i==0 else '')+symbol+note+'</measure>' for i,symbol in enumerate([h('C','major'),'',h('G','dominant'),'',h('C','none'),'']))+'</part></score-partwise>'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox']);pg=b.new_page(service_workers='block');pg.goto(url,wait_until='domcontentloaded');pg.wait_for_function('!!window.PulsoEngrave')
 data=pg.evaluate("""async xml=>{
  // Load the bundled engine via the actual import entry point.
  const xmlBytes=new TextEncoder().encode(xml),source=new File([xmlBytes],'synthetic.musicxml');
  await PulsoEngrave.preview(await PulsoImport.read(source),0,document.createElement('div')).catch(()=>{});
  if(!window.WebMscore){const el=document.createElement('script');el.src='engraving/v1.2.1/webmscore.js';await new Promise((ok,err)=>{el.onload=ok;el.onerror=err;document.head.append(el)});}
  let s=await WebMscore.load('musicxml',xmlBytes);const raw=await s.saveMsc('mscx');s.destroy(false);
  const doc=new DOMParser().parseFromString(typeof raw==='string'?raw:new TextDecoder().decode(raw),'application/xml');doc.documentElement.setAttribute('version','4.70');
  const native=[...doc.querySelectorAll('Harmony')];if(native.length!==3)throw Error('Missing fixture chords');
  // Write the current MuseScore harmonyInfo shape, including explicit NC.
  for(const [i,h] of native.entries()){const info=doc.createElement('harmonyInfo');for(const tag of ['root','base','name','extension','degree'])for(const x of [...h.children].filter(e=>e.localName===tag))info.append(x);if(i===2){info.replaceChildren();const name=doc.createElement('name');name.textContent='N.C.';info.append(name);}h.append(info);}
  const bytes=new TextEncoder().encode(new XMLSerializer().serializeToString(doc)),file=new File([bytes],'synthetic-47.mscx');
  s=await WebMscore.load('mscx',bytes.slice());const naked=await s.saveXml();s.destroy(false);const legacy=typeof naked==='string'?naked:new TextDecoder().decode(naked);
  const restored=await PulsoEngrave.convertMuseScore(file),fixed=await restored.text(),parsed=await PulsoImport.read(restored),oldParsed=await PulsoImport.read(new File([legacy],'synthetic.musicxml'));
  const read=x=>PracticaWrittenHarmony.read(new DOMParser().parseFromString(x,'application/xml'),parsed.notation.measureStarts,parsed.notation.end);
  const compact=x=>x.map(c=>c.cancel?{beat:c.beat,cancel:true}:{beat:c.beat,root:c.root,kind:c.kind});
  const fixedChords=read(fixed);
  const sounding=[{beat:0,duration:24,midi:72}],events=PracticaWrittenHarmony.generate({chords:fixedChords,starts:[0,4,8,12,16,20],end:24,sounding,melody:sounding});
  const oldBytes=new TextEncoder().encode(legacy);await PulsoEngrave.remember('qa-old-47',{format:'musicxml',bytes:oldBytes,originalFile:{name:'synthetic-47.mscx',bytes}});
  const repaired=await PulsoEngrave.original('qa-old-47'),again=await PulsoEngrave.original('qa-old-47');
  return {legacy:compact(read(legacy)),fixed:compact(fixedChords),generated:[...new Set(events.map(e=>e.beat))],migrated:compact(read(new TextDecoder().decode(repaired.bytes))),retained:repaired.originalFile.bytes.length===bytes.length,sameNotes:JSON.stringify(parsed.tracks.map(t=>t.notes))===JSON.stringify(oldParsed.tracks.map(t=>t.notes)),sameSaved:again.harmonyRepairRevision===1};
 }""",xml)
 print(data,flush=True)
 assert data['fixed']==[{'beat':0,'root':0,'kind':'major'},{'beat':8,'root':7,'kind':'dominant'},{'beat':16,'cancel':True}],data
 assert data['generated']==[0,4,8,12],data
 assert data['migrated']==data['fixed'] and data['retained'] and data['sameNotes'] and data['sameSaved'],data
 b.close()
