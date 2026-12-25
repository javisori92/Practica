import io, tempfile, unittest, zipfile
from pathlib import Path
from xml.etree import ElementTree as ET
import fitz
from precision import prepared_pdf, source_previews, compare_scores, choose_candidate, page_audit, repair_piano_parts, schema_check, note_review_plan
from server import Scanner

# Isolated test tones/rests for XML validation; no song or user file is stored.
def score(div=4,step='C',duration=None,number='1',direction=''):
    return ET.fromstring(f'<score-partwise version="4.0"><part id="P1"><measure number="{number}"><attributes><divisions>{div}</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>{direction}<note><pitch><step>{step}</step><octave>4</octave></pitch><duration>{div*4 if duration is None else duration}</duration><voice>1</voice><type>whole</type></note></measure></part></score-partwise>')

class PrecisionTests(unittest.TestCase):
    def test_compare_without_rewriting(self):
        a=score(4);b=score(8)
        before=ET.tostring(a);c=compare_scores(a,b);self.assertTrue(c['comparable']);self.assertEqual(c['agree'],1)
        self.assertEqual(ET.tostring(a),before)
        c=compare_scores(a,score(step='D'));self.assertEqual(c['differenceCount'],1);self.assertIn('notas',c['differences'][0]['fields'][0]);self.assertEqual(c['differences'][0]['measure'],'1')
        self.assertEqual(compare_scores(a,score(duration=8))['differenceCount'],1)
        self.assertFalse(compare_scores(a,score(number='2'))['comparable'])
        self.assertEqual(compare_scores(a,score(direction='<direction><sound tempo="90"/></direction>'))['differenceCount'],1)
    def test_preprocessing_and_preview(self):
        with tempfile.TemporaryDirectory() as tmp:
            src=Path(tmp)/'source.pdf';dst=Path(tmp)/'prepared.pdf'
            with fitz.open() as doc:
                x=doc.new_page(width=400,height=600);x.draw_line((50,50),(350,50));doc.new_page(width=600,height=400);doc.save(src)
            before=src.read_bytes();prepared_pdf(src,dst)
            with fitz.open(dst) as d:self.assertEqual([(p.rect.width,p.rect.height) for p in d],[(400,600),(600,400)])
            self.assertEqual(before,src.read_bytes());p=source_previews(src);self.assertEqual([x['page'] for x in p],[1,2]);self.assertTrue(all(x['jpeg'].startswith('/9j/') for x in p))
    def test_page_and_choice(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'score.omr'
            with zipfile.ZipFile(p,'w') as z:
                z.writestr('sheet#1/sheet#1.xml','<sheet><page measure-count="18"/></sheet>')
                z.writestr('sheet#3/sheet#3.xml','<sheet><page measure-count="20"/></sheet>')
            rows=page_audit(Path(tmp),3);self.assertEqual([x['recognized'] for x in rows],[True,False,True]);self.assertEqual(rows[0]['measures'],18)
        orig={'stats':{'recognizedPages':3,'notes':4}};alt={'stats':{'recognizedPages':3,'notes':100}};self.assertIs(choose_candidate(orig,alt),orig)
        alt['stats']['recognizedPages']=4;self.assertIs(choose_candidate(orig,alt),alt)
        self.assertIs(choose_candidate(None,alt),alt);self.assertIs(choose_candidate(orig,None),orig)
    def test_repair_piano_requires_disjoint_silent_staves(self):
        def note(pitch,staff=1,voice=1):return f'<note><pitch><step>{pitch}</step><octave>4</octave></pitch><duration>4</duration><voice>{voice}</voice><type>whole</type><staff>{staff}</staff></note>'
        def rest(staff=1,voice=1):return f'<note><rest measure="yes"/><duration>4</duration><voice>{voice}</voice><type>whole</type><staff>{staff}</staff></note>'
        def wrap(pid,name,clef,staff,active):
            seq=[]
            for i in range(1,5):
                attrs=f'<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time>{"<staves>2</staves>" if staff==2 else ""}<clef><sign>{clef}</sign><line>{2 if clef=="G" else 4}</line></clef></attributes>' if i==1 else ''
                if staff==2:nodes=(note('C') if i in active else rest())+'<backup><duration>4</duration></backup>'+(note('D',2,5) if i in active else rest(2,5))
                else:nodes=note('E' if clef=='G' else 'F') if i in active else rest()
                seq.append(f'<measure number="{i}">'+attrs+nodes+'</measure>')
            return f'<score-part id="{pid}"><part-name>{name}</part-name></score-part>',f'<part id="{pid}">'+''.join(seq)+'</part>'
        pairs=[wrap('P1','Voice','G',1,{2}),wrap('P2','Voice','F',1,{2}),wrap('P3','Piano','G',2,{1,3,4})];xml='<score-partwise><part-list>'+''.join(a for a,b in pairs)+'</part-list>'+''.join(b for a,b in pairs)+'</score-partwise>'
        root=ET.fromstring(xml);out,ms=repair_piano_parts(root);self.assertEqual(ms,['2']);self.assertEqual(len(root.findall('part')),3);self.assertEqual(len(out.findall('part')),1);m=out.findall('part/measure')[1];self.assertEqual([(n.findtext('pitch/step'),n.findtext('staff')) for n in m.findall('note')],[('E','1'),('F','2')]);self.assertEqual(m.findtext('backup/duration'),'4')
        # Never repair named additional instruments or overwrite existing pitches.
        self.assertIsNone(repair_piano_parts(ET.fromstring(xml.replace('<part-name>Voice</part-name>','<part-name>Violin</part-name>',1)))[0])
        root.find("part[@id='P3']/measure[@number='2']/note/rest").tag='pitch';self.assertIsNone(repair_piano_parts(root)[0])
    def test_schema_offline(self):
        good='<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Test</part-name></score-part></part-list><part id="P1"><measure number="1"><note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration></note></measure></part></score-partwise>'
        self.assertTrue(schema_check(good)['valid']);self.assertFalse(schema_check(good.replace('<step>C</step>','<step>Z</step>'))['valid'])
    def test_note_review_points_to_retained_xml_indices(self):
        a=score(step='C');b=score(step='D');plan=note_review_plan(a,b);self.assertEqual(plan['noteCount'],1);self.assertEqual(plan['missingCount'],1);self.assertEqual(plan['measures'][0]['noteIndices'],[0]);self.assertEqual(plan['measures'][0]['measureIndex'],0)
        plan=note_review_plan(a,score(div=8,step='C'));self.assertEqual(plan['noteCount'],0)
        b=score(step='C');m=b.find('part/measure');extra=ET.fromstring('<note><chord/><pitch><step>E</step><octave>4</octave></pitch><duration>16</duration><voice>1</voice></note>');m.append(extra)
        plan=note_review_plan(a,b);self.assertEqual(plan['noteCount'],0);self.assertEqual(plan['missingCount'],1);self.assertEqual(plan['measures'][0]['noteIndices'],[])
        plan=note_review_plan(a,score(step='D',number='2'));self.assertFalse(plan['aligned']);self.assertEqual(plan['noteCount'],0)
        plan=note_review_plan(a,None,['Compás 1: comprobar ritmo']);self.assertEqual(len(plan['measures']),1);self.assertEqual(plan['noteCount'],0)
    def test_select_by_strong_structural_evidence(self):
        a={'stats':{'recognizedPages':6,'inputPages':6,'parts':1,'measures':113,'systems':36,'detectedMeasures':113,'notes':2625,'rhythmWarnings':15}};b={'stats':{**a['stats'],'notes':2630,'rhythmWarnings':3}};self.assertIs(choose_candidate(a,b),b)
        b['stats']['notes']=2800;self.assertIs(choose_candidate(a,b),a)
    def test_pipeline_and_private_cleanup(self):
        with fitz.open() as d:d.new_page();source=d.tobytes()
        class Mock(Scanner):
            def _read(self,pdf,out,n,variant):
                self.rootdir=out.parent;root=score(step='C' if variant=='original' else 'D')
                return {'engine':'Audiveris','xml':ET.tostring(root,encoding='unicode'),'root':root,'stats':{'inputPages':n,'recognizedPages':n,'detectedMeasures':1,'measures':1},'warnings':[],'variant':variant,'pages':[{'page':1,'recognized':True,'measures':1}]}
        m=Mock([]);r=m.recognize([source],precise=True);self.assertEqual(r['review']['passes'],2);self.assertEqual(r['review']['selected'],'original');self.assertEqual(r['review']['comparison']['differenceCount'],1);self.assertIn('<step>C</step>',r['xml']);self.assertNotIn('<step>D</step>',r['xml']);self.assertFalse(m.rootdir.exists());self.assertNotIn('root',r)
if __name__=='__main__':unittest.main()
