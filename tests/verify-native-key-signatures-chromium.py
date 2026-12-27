"""Restoration of authored key signatures in native 4.7 files, no note reconstruction."""
from playwright.sync_api import sync_playwright
import sys
url,exe=sys.argv[1:3]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=exe,args=['--no-sandbox']);pg=b.new_page(service_workers='block');pg.goto(url,wait_until='domcontentloaded');pg.wait_for_function('!!window.PulsoEngrave')
 out=pg.evaluate("""async()=>{if(!window.WebMscore){const el=document.createElement('script');el.src='engraving/v1.2.1/webmscore.js';await new Promise((ok,err)=>{el.onload=ok;el.onerror=err;document.head.append(el)})}const out=[];for(const transpose of [0,-2]){
 const h='<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>'+(transpose?'Clarinet':'Piano')+'</part-name><score-instrument id="I1"><instrument-name>'+(transpose?'Clarinet':'Piano')+'</instrument-name></score-instrument><midi-instrument id="I1"><midi-channel>1</midi-channel><midi-program>'+(transpose?'72':'1')+'</midi-program></midi-instrument></score-part></part-list><part id="P1">';
 const note='<note><pitch><step>F</step><alter>1</alter><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>';
 const keys=[2,-3,0,4],xml=h+keys.map((k,i)=>'<measure number="'+(i+1)+'"><attributes>'+(i===0?'<divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef>':'')+'<key><fifths>'+k+'</fifths><mode>major</mode></key>'+(i===0&&transpose?'<transpose><diatonic>-1</diatonic><chromatic>-2</chromatic></transpose>':'')+'</attributes>'+note+'</measure>').join('')+'</part></score-partwise>';
 let s=await WebMscore.load('musicxml',new TextEncoder().encode(xml));const raw=await s.saveMsc('mscx');s.destroy(false);
 const d=new DOMParser().parseFromString(typeof raw==='string'?raw:new TextDecoder().decode(raw),'application/xml');d.documentElement.setAttribute('version','4.70');
 for(const k of d.querySelectorAll('KeySig>accidental')){const concert=d.createElement('concertKey');concert.textContent=String(Number(k.textContent)+(transpose?-2:0));if(transpose){const actual=d.createElement('actualKey');actual.textContent=k.textContent;k.after(actual)}k.replaceWith(concert)}
 const bytes=new TextEncoder().encode(new XMLSerializer().serializeToString(d)),file=new File([bytes],'qa-keys-47.mscx');
 s=await WebMscore.load('mscx',bytes.slice());const bad=await s.saveXml();s.destroy(false);
 const badText=typeof bad==='string'?bad:new TextDecoder().decode(bad),fixed=await PulsoEngrave.convertMuseScore(file),fixedText=await fixed.text();
 const extract=x=>[...new DOMParser().parseFromString(x,'application/xml').querySelectorAll('attributes>key>fifths')].map(e=>Number(e.textContent));
 const old=await PulsoImport.read(new File([badText],'old.musicxml')),fresh=await PulsoImport.read(fixed);
 const noteIdentity=p=>p.tracks.map(t=>t.notes.map(n=>[n.midi,n.beat,n.duration]));
 await PulsoEngrave.remember('qa-old-key-'+transpose,{format:'musicxml',bytes:new TextEncoder().encode(badText),originalFile:{name:file.name,bytes}});
 const repaired=await PulsoEngrave.original('qa-old-key-'+transpose),again=await PulsoEngrave.original('qa-old-key-'+transpose);
 const badDoc=new DOMParser().parseFromString(badText,'application/xml'),fixedDoc=new DOMParser().parseFromString(fixedText,'application/xml');
 out.push({transpose,bad:extract(badText),fixed:extract(fixedText),migrated:extract(new TextDecoder().decode(repaired.bytes)),metadata:fresh.tracks[0].notes.map(n=>n.keyFifths),sameNotes:JSON.stringify(noteIdentity(old))===JSON.stringify(noteIdentity(fresh)),originalPreserved:again.originalFile.bytes.every((v,i)=>v===bytes[i]),checked:again.keyRepairRevision,changed:again.keyRepairChanged,oldAccidentals:badDoc.querySelectorAll('note>accidental').length,newAccidentals:fixedDoc.querySelectorAll('note>accidental').length});
 }return out;}""")
 for r in out:
  print(r,flush=True)
  assert r['bad']==[0,0,0,0] and r['fixed']==[2,-3,0,4] and r['migrated']==r['fixed'],r
  assert r['metadata']==r['fixed'] and r['sameNotes'] and r['originalPreserved'] and r['checked']==1 and r['changed'],r
  assert r['newAccidentals']<r['oldAccidentals'],r
 b.close()
