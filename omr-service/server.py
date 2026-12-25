#!/usr/bin/env python3
"""Práctica: local Audiveris bridge. No score is retained after a request."""
import argparse, io, json, os, re, secrets, shlex, shutil, subprocess, tempfile, threading, zipfile
from email import policy
from email.parser import BytesParser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
from xml.etree import ElementTree as ET
import fitz
from precision import prepared_pdf, source_previews, page_audit, compare_scores, choose_candidate, repair_piano_parts, schema_check, note_review_plan
from PIL import Image, ImageOps

MAX_BYTES = 32 * 1024 * 1024
MAX_XML = 8 * 1024 * 1024
MAX_PAGES = 12
MAX_PIXELS = 25_000_000
Image.MAX_IMAGE_PIXELS = MAX_PIXELS
DEFAULT_ORIGINS = {'https://javisori92.github.io', 'https://pulso-estudio-musical.ornateapron2.chatgpt.site','http://127.0.0.1:8780','http://localhost:8780'}

class ScanError(Exception):
    pass

def secure_xml(data):
    if len(data) > MAX_XML or re.search(br'<!ENTITY|<!DOCTYPE[^>]*\[', data, re.I):
        raise ScanError('MusicXML excesivo o con declaraciones no admitidas.')
    try:
        return ET.fromstring(data)
    except ET.ParseError as exc:
        raise ScanError('Audiveris produjo un XML que no se pudo leer.') from exc

def musicxml_from_mxl(path):
    with zipfile.ZipFile(path) as archive:
        if 'META-INF/container.xml' not in archive.namelist():
            raise ScanError('El archivo MXL no contiene el índice MusicXML.')
        info=archive.getinfo('META-INF/container.xml')
        if info.file_size>65536: raise ScanError('Índice MXL demasiado grande.')
        container=secure_xml(archive.read(info))
        files=[e.get('full-path') for e in container.iter() if e.tag.rsplit('}',1)[-1]=='rootfile']
        if len(files)!=1 or not files[0]:raise ScanError('El MXL contiene varias partituras. Procesa una obra cada vez.')
        name=files[0]
        if name.startswith('/') or '..' in Path(name).parts or '\\' in name:raise ScanError('Ruta MXL no válida.')
        info=archive.getinfo(name)
        if info.file_size>MAX_XML:raise ScanError('La partitura reconocida es demasiado grande.')
        xml=archive.read(info)
    root=secure_xml(xml)
    if root.tag!='score-partwise' or not root.findall('part') or not root.findall('.//note/pitch'):
        raise ScanError('No se encontraron notas interpretables. Mejora el escaneo y vuelve a intentarlo.')
    return xml.decode('utf-8-sig'), root

def normalize_input(files, dest):
    if not files or len(files)>MAX_PAGES:raise ScanError('Selecciona un PDF o hasta 12 fotos en orden.')
    if sum(len(x) for x in files)>MAX_BYTES:raise ScanError('Los archivos superan 32 MB en conjunto.')
    pdfs=[x for x in files if x.startswith(b'%PDF-')]
    if pdfs:
        if len(files)!=1:raise ScanError('Un PDF no se puede mezclar con fotos en la misma lectura.')
        try:
            with fitz.open(stream=pdfs[0],filetype='pdf') as p:
                if p.needs_pass:raise ScanError('El PDF está protegido con contraseña.')
                n=p.page_count
                if not 1<=n<=MAX_PAGES:raise ScanError('El PDF debe contener de una a doce páginas.')
                if any(max(page.rect.width,page.rect.height)>3000 for page in p):raise ScanError('Una página del PDF es demasiado grande.')
        except ScanError:raise
        except Exception as exc:raise ScanError('No se pudo abrir el PDF.') from exc
        dest.write_bytes(pdfs[0]);return n
    # One page per photo, in the chosen order. Respect EXIF rotation; don't invent musical symbols.
    with fitz.open() as pdf:
        for i,data in enumerate(files,1):
            try:
                with Image.open(io.BytesIO(data)) as original:
                    if original.format not in ('JPEG','PNG','WEBP','TIFF','BMP'):raise ScanError(f'Foto {i}: usa JPG, PNG, WEBP o TIFF.')
                    if getattr(original,'n_frames',1)!=1:raise ScanError(f'Foto {i}: solo se admite una página por imagen.')
                    if original.width*original.height>MAX_PIXELS:raise ScanError(f'Foto {i}: resolución demasiado grande.')
                    im=ImageOps.exif_transpose(original).convert('RGB')
                    if min(im.size)<200:raise ScanError(f'Foto {i}: resolución insuficiente.')
                    im.thumbnail((4000,4000),Image.Resampling.LANCZOS)
                    jpeg=io.BytesIO();im.save(jpeg,'JPEG',quality=97,subsampling=0)
                    w,h=im.size;page=pdf.new_page(width=w*72/250,height=h*72/250);page.insert_image(page.rect,stream=jpeg.getvalue())
            except ScanError:raise
            except Exception as exc:raise ScanError(f'Foto {i}: formato no compatible. En iPhone, exporta la foto como JPG o PNG.') from exc
        pdf.save(dest)
    return len(files)

def recognized_pages(out):
    omrs=list(out.glob('*.omr'))
    if len(omrs)!=1:return None
    try:
        with zipfile.ZipFile(omrs[0]) as z:
            count=0;total=0
            for name in z.namelist():
                if not re.fullmatch(r'sheet#\d+/sheet#\d+\.xml',name):continue
                if z.getinfo(name).file_size>MAX_XML:continue
                root=secure_xml(z.read(name));p=root.find('page')
                if p is not None and int(p.get('measure-count','0'))>0:
                    count+=1;total+=int(p.get('measure-count','0'))
            return count,total
    except Exception:return None

def audit_score(root):
    warnings=[]
    parts=root.findall('part'); notes=len(root.findall('.//note/pitch')); measures=max(len(p.findall('measure')) for p in parts)
    systems=1+sum(1 for q in parts[0].findall('measure/print') if q.get('new-system')=='yes' or q.get('new-page')=='yes')
    if len(parts)>1:warnings.append('El reconocimiento produjo varias partes. Comprueba que correspondan a los instrumentos verdaderos; en piano pueden ser falsas separaciones de pentagramas.')
    for p in parts:
        div=1;beats=4;unit=4
        for m in p.findall('measure'):
            a=m.find('attributes')
            if a is not None:
                try:
                    div=int(a.findtext('divisions',str(div)));beats=int(a.findtext('time/beats',str(beats)));unit=int(a.findtext('time/beat-type',str(unit)))
                except ValueError:continue
            if min(div,beats,unit)<=0:continue
            target=div*beats*4/unit;pos=0;last=0;end={}
            for n in m:
                if n.tag in ('backup','forward'):
                    try:pos+=int(n.findtext('duration','0'))*(-1 if n.tag=='backup' else 1)
                    except ValueError:pass
                elif n.tag=='note' and n.find('grace') is None:
                    try:d=int(n.findtext('duration','0'))
                    except ValueError:continue
                    at=last if n.find('chord') is not None else pos
                    if n.find('chord') is None:last=pos;pos+=d
                    key=(n.findtext('staff','1'),n.findtext('voice','1'));end[key]=max(end.get(key,0),at+d)
            if m.get('implicit')!='yes' and any(v>target+0.001 or (v<target-0.001 and m.get('number') not in ('0','1')) for v in end.values()):
                warnings.append(f"Compás {m.get('number','?')}: comprueba los valores rítmicos y los silencios de las voces.")
    return {'parts':len(parts),'measures':measures,'notes':notes,'systems':systems},list(dict.fromkeys(warnings))[:60]

class Scanner:
    def __init__(self,command,timeout=420):
        self.command=command;self.timeout=timeout;self.lock=threading.BoundedSemaphore(1)
    def _read(self,pdf,out,n,variant):
        out.mkdir()
        try:
            result=subprocess.run([*self.command,'-batch','-transcribe','-export','-save','-output',str(out),'--',str(pdf)],cwd=out.parent,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=self.timeout,check=False)
        except subprocess.TimeoutExpired as exc:raise ScanError('Se ha agotado el tiempo del motor. Prueba con menos páginas o una imagen más clara.') from exc
        except OSError as exc:raise ScanError('No se pudo iniciar Audiveris. Comprueba su instalación.') from exc
        mxls=list(out.glob('*.mxl'))
        if len(mxls)!=1:raise ScanError('Audiveris no devolvió una única partitura. Repite con una foto más clara o divide la obra.')
        xml,root=musicxml_from_mxl(mxls[0]);stats,warnings=audit_score(root);stats['rhythmWarnings']=sum(w.startswith('Compás ') for w in warnings)
        raw=recognized_pages(out);count,total=raw if raw else (None,None);stats.update({'inputPages':n,'recognizedPages':count,'detectedMeasures':total})
        warnings.insert(0,'Resultado automático, no revisado nota por nota. Compara los acordes, ritmos, matices, ligaduras, pedal, alteraciones y saltos con el original antes de guardar.')
        if count is None or count!=n:warnings.insert(0,'No se ha podido confirmar que se hayan leído todas las páginas. No importes si falta música.')
        if total is not None and total!=stats['measures']:warnings.insert(0,f'El análisis óptico detectó {total} compases y el MusicXML contiene {stats["measures"]}. Revisa la estructura antes de importar.')
        if result.returncode:warnings.insert(0,'Audiveris señaló una incidencia durante la lectura. Revisa antes de guardar.')
        log=result.stdout.decode('utf-8','replace')
        if 'Could not initialize TessBaseAPI' in log:warnings.append('El OCR de textos no se inicializó. Comprueba tempo, título, digitaciones y los textos de expresión.')
        return {'engine':'Audiveris','xml':xml,'root':root,'stats':stats,'warnings':warnings,'variant':variant,'pages':page_audit(out,n)}
    def recognize(self,files,precise=False,piano=False):
        if not self.lock.acquire(False):raise ScanError('El motor está leyendo otra partitura. Espera a que termine.')
        try:
            with tempfile.TemporaryDirectory(prefix='practica-omr-') as name:
                work=Path(name);pdf=work/'score.pdf';n=normalize_input(files,pdf)
                original=None;alternate=None;errors=[]
                try:original=self._read(pdf,work/'original',n,'original')
                except ScanError as exc:
                    if not precise:raise
                    errors.append('Original: '+str(exc))
                if precise:
                    try:
                        prepared=work/'prepared.pdf';prepared_pdf(pdf,prepared)
                        alternate=self._read(prepared,work/'prepared',n,'prepared')
                    except Exception as exc:
                        # Stay usable if preprocessing or the second engine pass fails.
                        errors.append('Lectura alternativa: '+(str(exc) if isinstance(exc,ScanError) else 'no se pudo preparar la imagen.'))
                if piano:
                    for candidate in (original,alternate):
                        if candidate is None:continue
                        repaired,measures=repair_piano_parts(candidate['root'])
                        if repaired is not None:
                            candidate['rawXml']=candidate['xml'];candidate['repairedMeasures']=measures
                            candidate['root']=repaired;candidate['xml']=ET.tostring(repaired,encoding='unicode')
                            candidate['stats'],new_warnings=audit_score(repaired);candidate['stats']['rhythmWarnings']=sum(w.startswith('Compás ') for w in new_warnings)
                            raw=recognized_pages(work/('original' if candidate['variant']=='original' else 'prepared'))
                            count,total=raw if raw else (None,None);candidate['stats'].update({'inputPages':n,'recognizedPages':count,'detectedMeasures':total})
                            candidate['warnings']=list(dict.fromkeys([w for w in candidate['warnings'] if not w.startswith(('El reconocimiento produjo varias partes.','Compás '))]+new_warnings))
                            candidate['warnings'].insert(0,'Separación de pentagramas corregida en los compases '+', '.join(measures)+': se han reunido las notas reconocidas sin inventar ninguna. Revisa estos compases y sus ritmos.')
                for candidate in (original,alternate):
                    if candidate is not None:
                        candidate['validation']=schema_check(candidate['xml']);candidate['stats']['schemaValid']=candidate['validation']['valid']
                selected=choose_candidate(original,alternate)
                if selected is not None and selected['stats']['schemaValid'] is False:
                    other=alternate if selected is original else original
                    if other is not None and other['stats']['schemaValid'] is True and other['stats'].get('recognizedPages')==selected['stats'].get('recognizedPages'):selected=other
                if selected is None:raise ScanError('Ninguna lectura devolvió una partitura utilizable. '+('; '.join(errors))[:300])
                response={k:v for k,v in selected.items() if k not in ('root','variant','pages','rawXml','repairedMeasures','validation')}
                schema=selected['validation'];response['stats']['schemaValid']=schema['valid']
                if schema['valid'] is not True:response['warnings'].insert(0,'La validación de MusicXML no está confirmada. Revisa antes de importar. '+(' '.join(schema['errors']))[:350])
                if precise or selected.get('rawXml'):
                    comparison=compare_scores(original['root'],alternate['root']) if original and alternate else None
                    other=alternate if selected is original else original
                    plan=note_review_plan(selected['root'],other['root'] if other else None,selected['warnings'])
                    review={'noteReview':plan,'mode':'precise' if precise else 'quick','repairedMeasures':selected.get('repairedMeasures',[]),'rawXml':selected.get('rawXml'), 'selected':selected['variant'],'passes':int(original is not None)+int(alternate is not None),'pages':selected['pages'],'comparison':comparison,'errors':errors,'candidates':[{'variant':c['variant'],'stats':c['stats']} for c in (original,alternate) if c is not None]}
                    try:review['sourcePreviews']=source_previews(pdf)
                    except Exception:errors.append('No se pudieron crear las miniaturas del original.')
                    response['review']=review
                    response['warnings']=[*selected['warnings']]
                    if comparison is None and precise:response['warnings'].insert(0,'Solo se obtuvo una lectura válida; no se pudo contrastar con una segunda.')
                    elif comparison is None:pass
                    elif not comparison['comparable']:response['warnings'].insert(0,comparison['reason']+' Revisa la estructura completa.')
                    elif comparison['differenceCount']:response['warnings'].insert(0,f"Las dos lecturas difieren en {comparison['differenceCount']} compases. Revisa los señalados; no se han mezclado notas.")
                    else:response['warnings'].insert(0,'Las dos lecturas coinciden en los elementos comparados. Esto no garantiza fidelidad al original.')
                return response
        finally:self.lock.release()

UI=Path(__file__).with_name('index.html')
class Handler(BaseHTTPRequestHandler):
    server_version='PracticaOMR/1.0'
    def log_message(self,fmt,*args):pass # no filenames, tokens or source content in logs
    def _origin(self):return self.headers.get('Origin')
    def _same(self,origin):
        if not origin:return True
        try:return urlsplit(origin).netloc==self.headers.get('Host') and urlsplit(origin).scheme in ('http','https')
        except ValueError:return False
    def _allow(self):return self._same(self._origin()) or self._origin() in self.server.origins
    def _cors(self):
        origin=self._origin()
        if origin and self._allow():
            self.send_header('Access-Control-Allow-Origin',origin);self.send_header('Vary','Origin');self.send_header('Access-Control-Allow-Methods','GET,POST,OPTIONS');self.send_header('Access-Control-Allow-Headers','Authorization,Content-Type');self.send_header('Access-Control-Allow-Private-Network','true')
    def _send(self,code,payload,kind='application/json; charset=utf-8'):
        data=json.dumps(payload,ensure_ascii=False).encode() if kind.startswith('application/json') else payload
        self.send_response(code);self._cors();self.send_header('Content-Type',kind);self.send_header('Content-Length',str(len(data)));self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff');self.end_headers()
        try:self.wfile.write(data)
        except (BrokenPipeError,ConnectionResetError):pass
    def _authorized(self):
        if not self._allow():self._send(403,{'error':'Origen no autorizado.'});return False
        auth=self.headers.get('Authorization','')
        if not secrets.compare_digest(auth.encode('utf-8'),('Bearer '+self.server.token).encode('utf-8')):self._send(401,{'error':'Código de acceso incorrecto.'});return False
        return True
    def do_OPTIONS(self):
        if not self._allow():self._send(403,{'error':'Origen no autorizado.'});return
        self.send_response(204);self._cors();self.send_header('Content-Length','0');self.end_headers()
    def do_GET(self):
        if self.path=='/':return self._send(200,UI.read_bytes(),'text/html; charset=utf-8')
        if self.path=='/v1/health':
            if self._authorized():return self._send(200,{'ok':True,'engine':'Audiveris','api':1,'maxPages':MAX_PAGES,'maxBytes':MAX_BYTES,'precision':True})
            return
        self._send(404,{'error':'Ruta no encontrada.'})
    def do_POST(self):
        if self.path!='/v1/recognize':return self._send(404,{'error':'Ruta no encontrada.'})
        if not self._authorized():return
        try:
            length=int(self.headers.get('Content-Length','0'));type_=self.headers.get('Content-Type','')
            if not 0<length<=MAX_BYTES+65536:raise ScanError('La carga supera 32 MB o no es válida.')
            if not type_.startswith('multipart/form-data;'):raise ScanError('Envía un formulario con los archivos.')
            self.connection.settimeout(30);body=self.rfile.read(length);self.connection.settimeout(None)
            if len(body)!=length:raise ScanError('La carga quedó incompleta.')
            message=BytesParser(policy=policy.default).parsebytes(b'Content-Type: '+type_.encode('ascii')+b'\r\nMIME-Version: 1.0\r\n\r\n'+body)
            files=[p.get_payload(decode=True) for p in message.iter_parts() if p.get_param('name',header='content-disposition')=='files' and p.get_filename()]
            precise=any(p.get_param('name',header='content-disposition')=='mode' and p.get_content().strip()=='precise' for p in message.iter_parts() if not p.get_filename())
            piano=any(p.get_param('name',header='content-disposition')=='instrument' and p.get_content().strip()=='piano' for p in message.iter_parts() if not p.get_filename())
            self._send(200,self.server.scanner.recognize(files,precise=precise,piano=piano))
        except (ScanError,ValueError,TypeError) as exc:self._send(422,{'error':str(exc) or 'Archivo no admitido.'})
        except Exception:self._send(500,{'error':'No se pudo completar el reconocimiento. Vuelve a intentarlo con un archivo más pequeño.'})

def main():
    p=argparse.ArgumentParser(description='Motor Audiveris privado de Práctica');p.add_argument('--audiveris',default=os.getenv('PRACTICA_AUDIVERIS','audiveris'),help='Ruta al ejecutable de Audiveris o comando fijo.');p.add_argument('--host',default='127.0.0.1');p.add_argument('--port',type=int,default=8765);p.add_argument('--allow-origin',action='append',default=[]);p.add_argument('--timeout',type=int,default=420);a=p.parse_args()
    cmd=[a.audiveris] if Path(a.audiveris).is_file() else shlex.split(a.audiveris)
    if not cmd or not(Path(cmd[0]).is_file() or shutil.which(cmd[0])):p.error('No se encontró Audiveris; indica su ejecutable con --audiveris.')
    token=os.getenv('PRACTICA_OMR_TOKEN') or secrets.token_urlsafe(24)
    if a.host not in ('127.0.0.1','localhost','::1') and not os.getenv('PRACTICA_OMR_TOKEN'):p.error('Para exponer el servicio necesitas PRACTICA_OMR_TOKEN y HTTPS mediante un proxy privado.')
    if len(token)<16:p.error('PRACTICA_OMR_TOKEN debe tener al menos 16 caracteres.')
    server=ThreadingHTTPServer((a.host,a.port),Handler);server.scanner=Scanner(cmd,a.timeout);server.token=token;server.origins=DEFAULT_ORIGINS|set(a.allow_origin)
    print(f'Práctica · Audiveris: http://{a.host}:{a.port}\nCódigo de acceso: {token}\nLa aplicación nunca conserva las partituras procesadas.',flush=True)
    try:server.serve_forever()
    except KeyboardInterrupt:pass
    finally:server.server_close()
if __name__=='__main__':main()
