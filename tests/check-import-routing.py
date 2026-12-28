"""Synthetic original 1-measure exercise, no user score reproduction."""
from pathlib import Path
import tempfile,threading,http.server,functools,shutil,sys
from playwright.sync_api import sync_playwright
base=Path(__file__).resolve().parents[1]/'dist'
s=(base/'index.html').read_text();i=s.index('globalThis.PulsoImport=');parser=s[s.rfind('<script>',0,i)+8:s.index('</script>',i)]
html='<!doctype html><meta charset="utf-8"><script>'+parser+'</script><script src="ensemble-mix.js"></script>'
programs=[65,66,67,56,59,57,26,0,32,85,43,44,36,37,1]
parts='';names=''
for i,p in enumerate(programs):
 ident=f'P{i}'; iid=f'{ident}-I1'
 names+=f'<score-part id="{ident}"><part-name>Test {p}</part-name><score-instrument id="{iid}"><instrument-name>Instrument {p}</instrument-name></score-instrument><midi-instrument id="{iid}"><midi-channel>1</midi-channel><midi-program>{p+1}</midi-program></midi-instrument></score-part>'
 parts+=f'<part id="{ident}"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><instrument id="{iid}"/><type>quarter</type></note><note><rest/><duration>3</duration><type>half</type></note></measure></part>'
names+='<score-part id="D"><part-name>Kit</part-name><score-instrument id="D1"><instrument-name>Drum</instrument-name></score-instrument><midi-instrument id="D1"><midi-channel>10</midi-channel><midi-bank>129</midi-bank><midi-program>1</midi-program><midi-unpitched>37</midi-unpitched></midi-instrument></score-part>'
parts+='<part id="D"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><unpitched><display-step>F</display-step><display-octave>4</display-octave></unpitched><duration>1</duration><instrument id="D1"/><type>quarter</type></note><note><rest/><duration>3</duration><type>half</type></note></measure></part>'
xml=f'<?xml version="1.0"?><score-partwise version="4.0"><work><work-title>Test original</work-title></work><part-list>{names}</part-list>{parts}</score-partwise>'
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 root=Path(tmp);(root/'index.html').write_text(html);shutil.copyfile(base/'ensemble-mix.js',root/'ensemble-mix.js')
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=tmp));threading.Thread(target=server.serve_forever,daemon=True).start()
 b=pw.chromium.launch(executable_path=sys.argv[1],args=['--no-sandbox']);pg=b.new_page();pg.goto(f'http://127.0.0.1:{server.server_port}/')
 got=pg.evaluate('''async x=>{const p=await PulsoImport.read(new File([x],'test.musicxml'));return {rev:p.playbackRevision,rows:p.tracks.map(t=>[t.soundInstrument,t.notes[0].playback.program,PracticaEnsemble.noteTimbre(t.notes[0],t)]),drums:p.playbackOnlyTracks.map(t=>[t.notes[0].midi,t.notes[0].playback.bank,PracticaEnsemble.noteTimbre(t.notes[0],t)])}}''',xml)
 assert got['rev']==3 and [x[1] for x in got['rows']]==programs,got
 assert all(x[0]==x[2] for x in got['rows']),got
 assert got['rows'][2][0]=='baritone-sax' and got['rows'][4][0]=='muted-trumpet' and got['rows'][6][0]=='electric-guitar' and got['rows'][9][0]=='voice-lead' and got['rows'][-1][0]=='gm-1'
 assert got['drums']==[[36,128,'drums']],got
 print('PASS synthetic XML exact part/channel GM mapping and drum kit')
 b.close();server.shutdown()
