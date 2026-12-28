"""Notation copy from an original synthetic user-style recording; no audio."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
base=Path(__file__).resolve().parents[1]/'dist'
js='\n'.join((base/f).read_text() for f in ('piano-score-editor.js','score-files.js','piano-free.js'))
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox','--mute-audio'])
 p=b.new_page();p.set_content('<script>'+js+'</script>')
 result=p.evaluate("""()=>{
 const record={format:PracticaPianoFree.FORMAT,version:1,id:'qa',title:'Original de QA',subtitle:'',composer:'',performer:'',input:'midi',created:Date.now(),duration:4,timing:{mode:'tempo',bpm:120,beats:4,quantize:'sixteenth'},notes:[
 {id:'a',midi:60,start:0,end:.5,hand:'right',velocity:84,channel:0},
 {id:'b',midi:64,start:0,end:.5,hand:'right',velocity:85,channel:0},
 {id:'c',midi:43,start:0,end:1,hand:'left',velocity:70,channel:1},
 {id:'d',midi:63,start:1,end:1.5,hand:'right',velocity:75,channel:0},
 {id:'e',midi:45,start:2,end:3,hand:'left',velocity:80,channel:1}
 ],pedal:[{at:0,channel:0,value:127},{at:1,channel:0,value:0}]};
 const before=JSON.stringify(record),draft=PracticaPianoFree.toEditableScore(record),parsed=PulsoPianoEditor.parse(draft.xml);
 return {same:before===JSON.stringify(record),title:draft.title,notes:parsed.measures.flatMap(m=>m.notes.filter(n=>!n.rest).map(n=>[n.midi,n.staff]))}
 }""")
 assert result['same'] and result['title']=='Original de QA',result
 assert sorted(tuple(x) for x in result['notes'])==sorted([(60,1),(64,1),(43,2),(63,1),(45,2)]),result
 print('PASS recording to editor, two hands, chord, pitch and source unchanged')
 b.close()
