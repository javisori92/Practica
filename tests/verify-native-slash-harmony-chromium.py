"""Synthetic MuseScore 4.7 slash-chord preview (no imported/user music)."""
import sys
from playwright.sync_api import sync_playwright
url,exe=sys.argv[1:3]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=exe,args=['--no-sandbox']);page=browser.new_page(service_workers='block');errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.goto(url,wait_until='domcontentloaded');page.wait_for_function('!!window.PulsoEngrave')
    report=page.evaluate('''async()=>{
      const xml=`<score-partwise version="4.0"><work><work-title>QA slash</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${[['C','major','G'],['G','dominant','B'],['F','major',null]].map(([root,kind,bass],i)=>`<measure number="${i+1}">${i===0?'<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>':''}<harmony><root><root-step>${root}</root-step></root><kind>${kind}</kind>${bass?'<bass><bass-step>'+bass+'</bass-step></bass>':''}</harmony><note><pitch><step>D</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note></measure>`).join('')}</part></score-partwise>`;
      if(!window.WebMscore){const el=document.createElement('script');el.src='engraving/v1.2.1/webmscore.js';await new Promise((ok,err)=>{el.onload=ok;el.onerror=err;document.head.append(el)});}
      const enc=new TextEncoder(),serial=new XMLSerializer(),H=PracticaWrittenHarmony,parse=x=>new DOMParser().parseFromString(x,'application/xml'),sig=s=>[...parse(s).querySelectorAll('[class~="Harmony"]')].map(e=>[e.getAttribute('d'),e.getAttribute('transform')]);
      const score=await WebMscore.load('musicxml',enc.encode(xml));let raw;try{raw=await score.saveMsc('mscx')}finally{score.destroy(false)};
      const flat=parse(typeof raw==='string'?raw:new TextDecoder().decode(raw));flat.documentElement.setAttribute('version','4.70');
      const oracle=await WebMscore.load('mscx',enc.encode(serial.serializeToString(flat)));let expected;try{expected=await oracle.saveSvg(0,true)}finally{oracle.destroy(false)};
      const source=flat.cloneNode(true);
      for(const h of source.querySelectorAll('Harmony')){
        const info=source.createElement('harmonyInfo');for(const field of [...h.children].filter(e=>['root','base','name','extension','degree'].includes(e.localName))){if(field.localName==='base'){const bass=source.createElement('bass');bass.textContent=field.textContent;field.remove();info.append(bass)}else info.append(field)}h.append(info);
      }
      const sourceText=serial.serializeToString(source),bytes=enc.encode(sourceText),file=new File([bytes],'synthetic-slash.mscx');
      const converted=await PulsoEngrave.convertMuseScore(file),piece=await PulsoImport.read(converted),before=JSON.stringify(piece.tracks),d=parse(await converted.text()),basses=[...d.querySelectorAll('harmony> bass> bass-step')].map(e=>e.textContent);
      await PulsoEngrave.remember(piece.id,{format:'musicxml',bytes:enc.encode(await converted.text()),originalFile:{name:file.name,bytes:bytes.slice()},notation:piece.notation});
      const container=document.createElement('div'),ok=await PulsoEngrave.preview(piece,null,container),img=container.querySelector('img');if(!ok||!img)throw Error('Native preview failed');
      const actual=await(await fetch(img.src)).text();
      const stored=await PulsoEngrave.original(piece.id),sameStored=new TextDecoder().decode(stored.originalFile.bytes)===sourceText,after=JSON.stringify((await PulsoImport.read(new File([stored.bytes],'same.musicxml'))).tracks);
      const copy=source.cloneNode(true),changed=H.flattenNative(copy);const conflict=parse('<Score><Harmony><base>15</base><harmonyInfo><root>14</root><bass>16</bass></harmonyInfo></Harmony></Score>'),conflictBefore=serial.serializeToString(conflict),conflictChanged=H.flattenNative(conflict);
      return {basses,changed,base:copy.querySelectorAll('Harmony > base').length,sourceRetained:source.querySelectorAll('Harmony harmonyInfo > bass').length,sameStored,sameNotes:before===after,native:container.dataset.pageSourceKind,actualGlyphs:sig(actual).length,expectedGlyphs:sig(expected).length,sameGlyphs:JSON.stringify(sig(actual))===JSON.stringify(sig(expected)),conflictUntouched:!conflictChanged&&serial.serializeToString(conflict)===conflictBefore};
    }''')
    print(report,flush=True)
    assert report['basses']==['G','B'] and report['changed']==3 and report['base']==report['sourceRetained']==2,report
    assert report['native']=='native' and report['sameStored'] and report['sameNotes'] and report['actualGlyphs']>0 and report['actualGlyphs']==report['expectedGlyphs'] and report['sameGlyphs'] and report['conflictUntouched'],report
    assert not errors,errors
    browser.close()
