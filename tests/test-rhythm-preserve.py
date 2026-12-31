"""Synthetic original theory exercises: no external repertoire."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
src=(ROOT/'dist/index.html').read_text()
principal=(ROOT/'dist/principal-score.js').read_text()
def fn(name):
 i=src.index('function '+name+'(')
 # function ends at beginning of line } (these functions are formatted)
 e=src.index('\n}',i)+2
 return src[i:e]
# Preserve exact rhythm in a chorded triplet, rest triplet, dotted rhythm, ties, grace and two staves.
xml='''<?xml version="1.0"?><score-partwise version="3.1"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">
<measure number="1"><attributes><divisions>12</divisions><key><fifths>2</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>
<note><pitch><step>D</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>eighth</type><time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification><staff>1</staff><beam number="1">begin</beam><notations><tuplet type="start" number="1"/></notations></note>
<note><chord/><pitch><step>F</step><alter>1</alter><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>eighth</type><time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification><staff>1</staff></note>
<note><rest/><duration>4</duration><voice>1</voice><type>eighth</type><time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification><staff>1</staff></note>
<note><pitch><step>A</step><octave>5</octave></pitch><duration>4</duration><voice>1</voice><type>eighth</type><time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification><staff>1</staff><beam number="1">end</beam><notations><tuplet type="stop" number="1"/></notations></note>
<note><pitch><step>D</step><octave>4</octave></pitch><duration>18</duration><voice>1</voice><type>quarter</type><dot/><staff>1</staff></note>
<note><pitch><step>E</step><octave>4</octave></pitch><duration>18</duration><tie type="start"/><voice>1</voice><type>quarter</type><dot/><staff>1</staff><notations><tied type="start"/></notations></note>
<backup><duration>48</duration></backup><note><pitch><step>D</step><octave>3</octave></pitch><duration>48</duration><voice>2</voice><type>whole</type><staff>2</staff></note></measure>
<measure number="2"><note><pitch><step>E</step><octave>4</octave></pitch><duration>12</duration><tie type="stop"/><voice>1</voice><type>quarter</type><staff>1</staff><notations><tied type="stop"/></notations></note><note><rest/><duration>36</duration><voice>1</voice><type>half</type><dot/><staff>1</staff></note><backup><duration>48</duration></backup><note><rest measure="yes"/><duration>48</duration><voice>2</voice><type>whole</type><staff>2</staff></note></measure>
</part></score-partwise>'''
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXE'),args=['--no-sandbox'])
 page=b.new_page()
 page.add_script_tag(content=principal)
 # Include actual model helpers from index, not a second implementation.
 decl='''const namesByInstrument=new Map([['piano',['piano','Piano','','',0]],['flute',['flute','Flauta','','',0]]]);const transpositionSteps={0:0,1:1,2:1,3:2,4:2,5:3,6:3,7:4,8:5,9:5,10:6,11:6};const pianoHands=()=>[0,1,2];'''
 page.add_script_tag(content=decl+'\n'+ '\n'.join(fn(n) for n in ['transpositionDiatonic','sourcePitchTranspose','adaptedKey','adaptedPitchLabel','fitInstrumentMelody','reducePianoMelody','transposePianoPractice']))
 result=page.evaluate('''xml=>{
 const api=PracticaPrincipal,encoder=new TextEncoder(),decoder=new TextDecoder(),bytes=encoder.encode(xml),parse=v=>new DOMParser().parseFromString(typeof v==='string'?v:decoder.decode(v),'application/xml'),sig=d=>[...d.querySelectorAll('measure > note')].map(n=>['type','duration','dot','time-modification','tie','notations','rest','beam','chord','voice','staff'].map(k=>[...n.children].filter(x=>x.localName===k).map(x=>new XMLSerializer().serializeToString(x)).join('|'))),midi=n=>{const p=n.querySelector('pitch');return p?12*(Number(p.querySelector('octave').textContent)+1)+({C:0,D:2,E:4,F:5,G:7,A:9,B:11}[p.querySelector('step').textContent])+Number(p.querySelector('alter')?.textContent||0):null;};
 const voice=[{midi:62,beat:0,duration:1/3,keyFifths:2,writtenLabel:'Re'},{midi:66,beat:0,duration:1/3,keyFifths:2,writtenLabel:'Fa♯'},{midi:81,beat:2/3,duration:1/3,keyFifths:2,writtenLabel:'La'},{midi:62,beat:1,duration:1.5,keyFifths:2,writtenLabel:'Re'},{midi:64,beat:2.5,duration:2.5,keyFifths:2,writtenLabel:'Mi'}];
 const fit=reducePianoMelody(voice,[60,72],0,0,2,true,true),targets=[];
 const ext=api.extract(bytes,{xmlPart:'P1',xmlStaff:'1',xmlVoice:'1'},{measureStarts:[0,4],end:8},{melody:fit.notes,targets});
 const adapted=api.transpose(ext,fit.delta,0,'flute',{targets,sourceFifths:2});
 const ed=parse(ext),ad=parse(adapted),original=parse(xml);
 if(JSON.stringify(sig(ed))!==JSON.stringify(sig(ad)))throw Error('Transposition modified rhythms');
 const notes=[...ad.querySelectorAll('measure > note')],duration=notes.map(n=>Number(n.querySelector('duration').textContent));
 if(duration.join(',')!=='4,4,4,18,18,12,36')throw Error('Changed note/rest durations: '+duration);
 if(ad.querySelectorAll('time-modification').length!==3||ad.querySelectorAll('tuplet').length!==2||ad.querySelectorAll('tie').length!==2||ad.querySelectorAll('dot').length!==3)throw Error('Lost original rhythmic marks');
 if(ad.querySelectorAll('chord').length||ad.querySelectorAll('clef').length!==1||ad.querySelector('key fifths').textContent!=='0')throw Error('Reduction/tonality wrong');
 if(targets.filter(Boolean).length!==5||notes[4].querySelector('pitch').textContent!==notes[5].querySelector('pitch').textContent)throw Error('Tie pitches differ');
 if(midi(notes[0])!==fit.notes[0].midi||midi(notes[2])!==fit.notes[1].midi)throw Error('Folded target mismatch');
 const piano=api.transpose(bytes,-2,0,'piano',{preserveStaff:true}),pd=parse(piano);
 if(JSON.stringify(sig(original))!==JSON.stringify(sig(pd)))throw Error('Piano rhythm changed');
 if(pd.querySelectorAll('clef').length!==2||pd.querySelectorAll('backup').length!==2||pd.querySelectorAll('chord').length!==1||pd.querySelector('key fifths').textContent!=='0')throw Error('Piano structure changed');
 const origHands=[{notes:voice,soundInstrument:'piano'},{notes:[{midi:50,beat:0,duration:4,keyFifths:2}],soundInstrument:'piano'},{notes:[...voice,{midi:50,beat:0,duration:4,keyFifths:2}],soundInstrument:'piano'}];
 const model={tracks:origHands,fifths:2},shifted=transposePianoPractice(model,2,2);
 if(shifted.practicePianoDelta!==-2||shifted.tracks[2].notes.length!==6||shifted.tracks[2].notes.some((n,i)=>n.beat!==model.tracks[2].notes[i].beat||n.duration!==model.tracks[2].notes[i].duration||n.midi!==model.tracks[2].notes[i].midi-2)||model.tracks[2].notes[0].midi!==62)throw Error('Piano pitch/timing model wrong');
 // MIDI, including running status and percussion, must retain every event byte except intended pitch/key data.
 const data=[0,255,89,2,2,0,0,144,62,80,12,62,0,0,153,36,100,12,137,36,0,0,255,47,0];
 const midiBytes=new Uint8Array([77,84,104,100,0,0,0,6,0,0,0,1,0,12,77,84,114,107,0,0,0,data.length,...data]),midiOut=api.transposeMidi(midiBytes,-2);
 const differences=[...midiBytes].map((x,i)=>midiOut[i]!==x?[i,x,midiOut[i]]:null).filter(Boolean);
 if(differences.length!==3||differences.some(a=>![2,62].includes(a[1]))||midiOut[22+15]!==36)throw Error('MIDI event mutation'); 
 return {folded:fit.folded,delta:fit.delta,duration,tuplets:ad.querySelectorAll('tuplet').length,tieHeads:ad.querySelectorAll('tie').length,pianoClefs:pd.querySelectorAll('clef').length,midiDifferences:differences};
 }''',xml)
 print(result)
 b.close()
