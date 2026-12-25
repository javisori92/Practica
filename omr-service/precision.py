"""Práctica's independent quality-control layer over the installed OMR engine.
It does not infer missing notes, copy phrases or combine recognizers' guesses.
Original MusicXML remains untouched; uncertainty is surfaced to the reviewer.
"""
import base64, io, re, zipfile
from fractions import Fraction
from pathlib import Path
from xml.etree import ElementTree as ET
import fitz
from PIL import Image, ImageOps


def prepared_pdf(source, target, dpi=300):
    """An alternate optical input with original geometry, no cropping or hard threshold."""
    with fitz.open(source) as src, fitz.open() as out:
        for page in src:
            # Cap raster area, independent of the source's physical paper dimensions.
            scale=min(dpi/72,(18_000_000/max(1,page.rect.width*page.rect.height))**.5)
            pix=page.get_pixmap(matrix=fitz.Matrix(scale,scale), colorspace=fitz.csGRAY, alpha=False)
            im=Image.frombytes('L',(pix.width,pix.height),pix.samples)
            # Linear contrast stretch only: do not erase faint marks or binarize glyphs.
            im=ImageOps.autocontrast(im,cutoff=0)
            buf=io.BytesIO();im.save(buf,'PNG',optimize=True)
            dest=out.new_page(width=page.rect.width,height=page.rect.height)
            dest.insert_image(dest.rect,stream=buf.getvalue())
        out.save(target,garbage=4,deflate=True)


def source_previews(source):
    """Private compact original previews; never written into the score or repository."""
    with fitz.open(source) as src:
        images=[]
        for index,page in enumerate(src,1):
            scale=min(1.7,1000/max(page.rect.width,page.rect.height))
            pix=page.get_pixmap(matrix=fitz.Matrix(scale,scale),colorspace=fitz.csGRAY,alpha=False)
            im=Image.frombytes('L',(pix.width,pix.height),pix.samples)
            b=io.BytesIO();im.save(b,'JPEG',quality=84,optimize=True)
            images.append({'page':index,'jpeg':base64.b64encode(b.getvalue()).decode('ascii')})
        return images


def page_audit(out, input_pages):
    rows=[{'page':i,'recognized':False,'measures':None} for i in range(1,input_pages+1)]
    archives=list(Path(out).glob('*.omr'))
    if len(archives)!=1:return rows
    try:
        with zipfile.ZipFile(archives[0]) as z:
            for name in z.namelist():
                match=re.fullmatch(r'sheet#(\d+)/sheet#\d+\.xml',name)
                if not match or z.getinfo(name).file_size>8*1024*1024:continue
                index=int(match.group(1))-1
                if not 0<=index<input_pages:continue
                data=z.read(name)
                if b'<!ENTITY' in data.upper():continue
                root=ET.fromstring(data);pages=root.findall('page')
                count=sum(int(p.get('measure-count','0')) for p in pages)
                if count>0:rows[index].update(recognized=True,measures=count)
    except (OSError,ValueError,ET.ParseError,zipfile.BadZipFile):pass
    return rows


def canonical(node):
    """Compare semantic content, excluding engraving coordinates and cosmetic attributes."""
    if node is None:return ()
    exclude={'default-x','default-y','relative-x','relative-y','color','font-size','font-family','font-style','font-weight','placement','print-object','print-spacing','position'}
    return (node.tag,(node.text or '').strip(),tuple(sorted((k,v) for k,v in node.attrib.items() if k not in exclude)),tuple(canonical(c) for c in node))


def _int(node,path,default):
    try:return int(node.findtext(path,str(default)))
    except (ValueError,TypeError):return default


def measure_signatures(root):
    """Normalize divisions and musical onset; compare attacks, pitches, rhythms and symbols."""
    result=[]
    for p_index,part in enumerate(root.findall('part'),1):
        div=1; key=(); meter=(); clefs=()
        for index,m in enumerate(part.findall('measure'),1):
            cursor=Fraction(0);last=cursor;notes=[];attrs=[];marks=[]
            for x in m:
                if x.tag=='attributes':
                    div=max(1,_int(x,'divisions',div))
                    if x.find('key') is not None:key=canonical(x.find('key'))
                    if x.find('time') is not None:meter=canonical(x.find('time'))
                    if x.findall('clef'):clefs=tuple((a.get('number','1'),canonical(a)) for a in x.findall('clef'))
                    attrs.append((cursor,key,meter,clefs))
                    continue
                if x.tag in ('backup','forward'):
                    cursor+=Fraction(_int(x,'duration',0),div)*(-1 if x.tag=='backup' else 1);continue
                if x.tag=='note':
                    duration=Fraction(_int(x,'duration',0),div);chord=x.find('chord') is not None;at=last if chord else cursor
                    note=(at,duration,x.findtext('staff','1'),x.findtext('voice','1'),canonical(x.find('pitch')),canonical(x.find('rest')),canonical(x.find('grace')),canonical(x.find('type')),canonical(x.find('accidental')),tuple(canonical(q) for q in x if q.tag in ('dot','tie','notations','time-modification','lyric')))
                    notes.append(note)
                    if not chord:
                        last=cursor
                        if x.find('grace') is None:cursor+=duration
                    continue
                if x.tag in ('direction','barline','harmony','sound'):
                    at=cursor+Fraction(_int(x,'offset',0),div)
                    marks.append((at,canonical(x)))
            result.append({'part':p_index,'index':index,'number':m.get('number',str(index)),'notes':tuple(sorted(notes,key=repr)),'events':tuple(notes),'attrs':tuple(attrs),'marks':tuple(marks)})
    return result


def compare_scores(left,right):
    a=measure_signatures(left);b=measure_signatures(right)
    # Never align or fill gaps by repeating motives. Structural mismatch is surfaced instead.
    if [(m['part'],m['number']) for m in a]!=[(m['part'],m['number']) for m in b]:
        return {'comparable':False,'agree':0,'measures':max(len(a),len(b)),'differences':[], 'reason':'Las lecturas no coinciden en partes, numeración o cantidad de compases.'}
    diff=[]
    for x,y in zip(a,b):
        fields=[]
        event=lambda m: sorted((n[:3]+n[4:7] for n in m['notes']),key=repr)
        if event(x)!=event(y):fields.append('notas y ritmos')
        elif x['notes']!=y['notes']:fields.append('voces, articulaciones o ligaduras')
        if x['attrs']!=y['attrs']:fields.append('clave, armadura o compás')
        if x['marks']!=y['marks']:fields.append('matices, tempos o barras')
        if fields:diff.append({'part':x['part'],'measure':x['number'],'fields':fields})
    diff.sort(key=lambda d: ('notas y ritmos' not in d['fields'], 'clave, armadura o compás' not in d['fields'], int(d['part']),str(d['measure'])))
    return {'comparable':True,'agree':len(a)-len(diff),'measures':len(a),'differences':diff[:150],'differenceCount':len(diff),'noteDifferenceCount':sum('notas y ritmos' in d['fields'] for d in diff)}


def note_review_plan(selected,other=None,rhythm_warnings=()):
    """Point to actual XML note indices in the retained reading, never guessed pitches.
    If another pass finds something absent, mark the measure instead of inserting a note.
    Equal-event multisets handle chords and repeated unisons deterministically.
    """
    from collections import Counter
    a=measure_signatures(selected);b=measure_signatures(other) if other is not None else []
    aligned=bool(b) and [(m['part'],m['number']) for m in a]==[(m['part'],m['number']) for m in b]
    result=[]
    rhythm_numbers={m.group(1) for w in rhythm_warnings if (m:=re.match(r'^Compás (.*?):',w))}
    core=lambda n:n[:3]+n[4:7]
    for i,x in enumerate(a):
        indices=[];missing=0;reasons=[]
        if aligned:
            y=b[i];remaining=Counter(core(n) for n in y['events'])
            for j,n in enumerate(x['events']):
                k=core(n)
                if remaining[k]>0:remaining[k]-=1
                else:indices.append(j)
            missing=sum(remaining.values())
            if indices or missing:reasons.append('Notas o ritmos discrepantes entre lecturas.')
            if x['attrs']!=y['attrs']:reasons.append('Comprueba clave, armadura o compás.')
        if x['number'] in rhythm_numbers:reasons.append('Los tiempos o silencios del compás requieren revisión.')
        if reasons:result.append({'partIndex':x['part']-1,'measureIndex':x['index']-1,'measure':x['number'],'noteIndices':indices,'missingCount':missing,'reasons':reasons})
    return {'aligned':aligned,'measures':result,'noteCount':sum(len(r['noteIndices']) for r in result),'missingCount':sum(r['missingCount'] for r in result)}

def choose_candidate(original,alternate):
    """Prefer the original unless the alternate has better page coverage or demonstrably fewer structural rhythm warnings with comparable inventory.
    More notes alone is not evidence that a read is more accurate.
    """
    if original is None:return alternate
    if alternate is None:return original
    def coverage(c):
        s=c['stats'];r=s.get('recognizedPages');return r if isinstance(r,int) else -1
    if coverage(alternate)>coverage(original):return alternate
    a,b=original['stats'],alternate['stats']
    # With equal complete coverage, prefer the prepared reading only when structural
    # checks strongly favor it and the inventory is broadly comparable. Never choose
    # a reading merely because it has more notes or fewer notes.
    consistent=coverage(original)==coverage(alternate)==a.get('inputPages')==b.get('inputPages') and all(a.get(k)==b.get(k) and a.get(k) is not None for k in ('parts','measures','systems','detectedMeasures'))
    an,bn=a.get('notes',0),b.get('notes',0);aw,bw=a.get('rhythmWarnings'),b.get('rhythmWarnings')
    if consistent and an>0 and abs(an-bn)<=max(2,an*.02) and isinstance(aw,int) and isinstance(bw,int) and aw-bw>=2 and bw<=aw/2:return alternate
    return original


def repair_piano_parts(root):
    """Repair one narrow, demonstrable OMR segmentation error on explicit piano input.
    Exactly one established 2-staff piano plus two generic one-staff fragments, treble/bass,
    with identical active measures; the established piano has only full-measure rests in
    both staves there. Never infer any note, pitch, duration, key or missing passage.
    Refuse ambiguous arrangements, extra instruments or any overlap.
    """
    from copy import deepcopy
    import unicodedata
    parts=root.findall('part');pl=root.find('part-list')
    if len(parts)!=3 or pl is None or any(x.tag!='score-part' for x in pl):return None,[]
    names={x.get('id'):unicodedata.normalize('NFKD',x.findtext('part-name','')).casefold() for x in pl}
    main=[p for p in parts if any(x.text=='2' for x in p.findall('measure/attributes/staves')) and 'piano' in names.get(p.get('id'),'')]
    if len(main)!=1:return None,[]
    main=main[0];extras=[p for p in parts if p is not main]
    def active(p):return {i for i,m in enumerate(p.findall('measure')) if m.find('note/pitch') is not None}
    def meta(p):
        rows=[];div=1;clef=None;time=None
        for m in p.findall('measure'):
            div=_int(m,'attributes/divisions',div)
            if m.find('attributes/clef/sign') is not None:clef=m.findtext('attributes/clef/sign')
            if m.find('attributes/time') is not None:time=canonical(m.find('attributes/time'))
            rows.append((div,clef,time))
        return rows
    mains=main.findall('measure');nums=[m.get('number') for m in mains];ma=active(main)
    if len(ma)<3:return None,[]
    mids=meta(main);fragments=[]
    for p in extras:
        if names.get(p.get('id')) not in ('voice','voz','instrument','instrumento',''):return None,[]
        if any(x.text not in ('1',None) for x in p.findall('measure/attributes/staves')):return None,[]
        rows=p.findall('measure');pm=meta(p);act=active(p)
        if [m.get('number') for m in rows]!=nums or not act or act & ma or len(act)>max(1,len(ma)//3):return None,[]
        signs={pm[i][1] for i in act}
        if len(signs)!=1 or next(iter(signs)) not in ('G','F'):return None,[]
        staff=1 if next(iter(signs))=='G' else 2
        for i,m in enumerate(rows):
            if i not in act and any(c.tag not in ('note','print','attributes') for c in m):return None,[]
            if i in act:
                if pm[i][0]!=mids[i][0] or pm[i][2]!=mids[i][2]:return None,[]
                if any(c.tag not in ('note','print','attributes','backup','forward','direction','barline','sound') for c in m):return None,[]
                if any(n.findtext('staff','1')!='1' or n.findtext('voice','1')!='1' for n in m.findall('note')):return None,[]
        fragments.append((staff,rows,act))
    if {a[0] for a in fragments}!={1,2} or fragments[0][2]!=fragments[1][2]:return None,[]
    indices=sorted(fragments[0][2]);fragments.sort(key=lambda t:t[0]);
    # Full silent target is mandatory; preserve any real score notes in case of ambiguity.
    for i in indices:
        rests=mains[i].findall('note')
        if len(rests)!=2 or {n.findtext('staff','1') for n in rests}!={'1','2'} or any(n.find('rest') is None or n.find('rest').get('measure')!='yes' for n in rests):return None,[]
        if any(n.tag not in ('print','attributes','note','backup','forward','barline') for n in mains[i]):return None,[]
        if any(b.get('location','right')!='right' for b in mains[i].findall('barline')):return None,[]
        if any(b.get('location','right')!='right' for _,rows,_ in fragments for b in rows[i].findall('barline')):return None,[]
        # Key alterations in either fragment, when explicitly present, must agree with the main part.
        for staff,rows,_ in fragments:
            for k in rows[i].findall('attributes/key'):
                if not any(k.findtext('fifths')==q.findtext('fifths') for q in mains[i].findall('attributes/key')):return None,[]
            for a in rows[i].findall('attributes'):
                if any(n.tag not in ('divisions','key','time','clef','staff-details','staves') for n in a):return None,[]
                if a.find('time') is not None and canonical(a.find('time'))!=canonical(mains[i].find('attributes/time')):return None,[]
                if a.find('clef') is not None:return None,[]
        bars=[canonical(b) for b in mains[i].findall('barline')]
        for _,rows,_ in fragments:
            for b in rows[i].findall('barline'):
                if bars and canonical(b) not in bars:return None,[]
                if not bars:bars.append(canonical(b))
    # Work on a copy and verify exact pitch/duration inventory before returning.
    out=deepcopy(root);op=out.find('part-list');target=next(x for x in out.findall('part') if x.get('id')==main.get('id'));tm=target.findall('measure')
    for i in indices:
        m=tm[i];tail=[]
        for c in list(m):
            if c.tag in ('note','backup','forward'):m.remove(c)
            elif c.tag=='barline':tail.append(c);m.remove(c)
        pos=0
        for staff,rows,_ in fragments:
            if pos<0:return None,[]
            if pos:
                b=ET.SubElement(m,'backup');ET.SubElement(b,'duration').text=str(pos);pos=0
            for c in rows[i]:
                if c.tag=='barline':
                    if not any(canonical(x)==canonical(c) for x in tail):tail.append(deepcopy(c))
                    continue
                if c.tag in ('print','attributes'):continue
                x=deepcopy(c)
                if x.tag=='note':
                    v=x.find('voice');
                    if v is None:
                        v=ET.Element('voice');at=list(x).index(x.find('type')) if x.find('type') is not None else len(x);x.insert(at,v)
                    v.text='1' if staff==1 else '5'
                    sf=x.find('staff')
                    if sf is None:
                        sf=ET.Element('staff');at=next((j for j,n in enumerate(x) if n.tag in ('beam','notations','lyric','play','listen')),len(x));x.insert(at,sf)
                    sf.text=str(staff)
                    if x.find('chord') is None and x.find('grace') is None:pos+=_int(x,'duration',0)
                elif x.tag in ('backup','forward'):pos+=_int(x,'duration',0)*(-1 if x.tag=='backup' else 1)
                elif x.tag=='direction':
                    sf=x.find('staff')
                    if sf is None:
                        sf=ET.Element('staff');at=next((j for j,n in enumerate(x) if n.tag in ('sound','listening')),len(x));x.insert(at,sf)
                    sf.text=str(staff)
                if pos<0:return None,[]
                m.append(x)
        for x in tail:m.append(x)
    for p in list(out.findall('part')):
        if p.get('id')!=main.get('id'):out.remove(p)
    for p in list(op):
        if p.get('id')!=main.get('id'):op.remove(p)
    def inventory(r):
        from collections import Counter
        return Counter((canonical(n.find('pitch')),n.findtext('duration')) for n in r.findall('.//note') if n.find('pitch') is not None)
    if inventory(out)!=inventory(root):return None,[]
    return out,[nums[i] for i in indices]


def schema_check(xml):
    """Offline MusicXML 4.0 validation; no network or external entity resolution."""
    try:
        from lxml import etree
        parser=etree.XMLParser(resolve_entities=False,no_network=True,load_dtd=False)
        schema=etree.XMLSchema(etree.parse(str(Path(__file__).with_name('schema')/'musicxml.xsd'),parser))
        data=xml.encode('utf-8') if isinstance(xml,str) else xml
        node=etree.fromstring(data,parser)
        valid=schema.validate(node)
        return {'valid':valid,'errors':[str(e.message)[:250] for e in list(schema.error_log)[:8]]}
    except (ImportError,OSError):return {'valid':None,'errors':['No está disponible la validación XSD local. Actualiza el motor y sus dependencias.']}
    except Exception:return {'valid':False,'errors':['No se pudo validar MusicXML con el esquema local.']}
