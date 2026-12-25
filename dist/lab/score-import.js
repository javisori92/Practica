/* Pulso: importación MusicXML/SMF, sin dependencias ni envíos de archivos. */
(() => {
  'use strict';
  const MAX_BYTES = 12 * 1024 * 1024, MAX_NOTES = 50000, MAX_BEAT = 100000;
  const midiName = n => Number.isInteger(n) && n>=0 && n<=127 ? ['Do','Do♯','Re','Re♯','Mi','Fa','Fa♯','Sol','Sol♯','La','La♯','Si'][n % 12] + (Math.floor(n / 12) - 1) : '—';
  const fail = msg => { throw new Error(msg); };
  const clean = (s, limit = 100) => String(s || '').replace(/[\x00-\x1f\x7f]/g, ' ').replace(/\s+/gu, ' ').trim().slice(0, limit);
  const addWarn = (warnings, msg) => { if (!warnings.includes(msg)) warnings.push(msg); };
  const sortNotes = notes => notes.sort((a,b) => a.beat - b.beat || a.midi - b.midi || a.duration - b.duration);
  function idFor(bytes, suffix) {
    // Etiqueta estable de contenido para separar los récords de cada partitura.
    let a = 0x9e3779b9, b = 0x85ebca6b;
    for (let i=0; i<bytes.length; i++) {
      a = Math.imul(a ^ bytes[i], 0x1b873593);
      b = Math.imul(b ^ bytes[i], 0x5bd1e995);
    }
    return suffix + '-' + bytes.length.toString(36) + '-' + (a >>> 0).toString(36) + (b >>> 0).toString(36);
  }
  function decode(bytes) {
    let enc = 'utf-8';
    if ((bytes[0]===0xff && bytes[1]===0xfe) || (bytes[0]===60 && bytes[1]===0)) enc='utf-16le';
    else if ((bytes[0]===0xfe && bytes[1]===0xff) || (bytes[0]===0 && bytes[1]===60)) enc='utf-16be';
    else {
      const prefix = new TextDecoder().decode(bytes.subarray(0,256));
      const match = /^\s*<\?xml\s+[^?]*?\bencoding\s*=\s*["']([a-z0-9._-]+)["']/i.exec(prefix);
      if (match) enc=match[1];
    }
    try { return new TextDecoder(enc,{fatal:true}).decode(bytes); }
    catch { fail('No se puede leer la codificación de este archivo XML. Guarda una copia en UTF‑8.'); }
  }
  function xmlDocument(bytes) {
    let xml=decode(bytes);
    // MusicXML 3 y 4 suelen incluir PUBLIC/SYSTEM. Retiramos solo la declaración
    // estándar, sin expandir entidades propias ni permitir un subconjunto DTD.
    xml=xml.replace(/<!DOCTYPE\s+[\w.:-]+(?:\s+(?:PUBLIC\s+(?:"[^"]*"|'[^']*')\s+(?:"[^"]*"|'[^']*')|SYSTEM\s+(?:"[^"]*"|'[^']*')))?\s*>/g, '');
    if (/<!DOCTYPE|<!ENTITY/i.test(xml)) fail('Este XML declara entidades propias. Exporta una copia estándar de MusicXML.');
    const d = new DOMParser().parseFromString(xml,'application/xml');
    if (!d.documentElement || d.getElementsByTagNameNS('*','parsererror').length) fail('El archivo XML está incompleto o tiene un formato no válido.');
    return d;
  }
  const children = (n,k) => n ? Array.from(n.children).filter(x=>x.localName===k) : [];
  const child = (n,k) => n ? Array.from(n.children).find(x=>x.localName===k) : undefined;
  const txt = (n,k) => child(n,k)?.textContent?.trim() || '';
  const nsAll = (n,k) => Array.from(n.getElementsByTagNameNS('*',k));
  const measuredTempo = d => {
    const raw = Number(d.getAttribute('tempo') || child(d,'sound')?.getAttribute('tempo'));
    if (Number.isFinite(raw) && raw > 0) return raw;
    const m=child(child(d,'direction-type'),'metronome'), n=Number(txt(m,'per-minute'));
    const unit={whole:4,half:2,quarter:1,eighth:.5,'16th':.25,'32nd':.125}[txt(m,'beat-unit')];
    const dots=children(m,'beat-unit-dot').length;
    return unit && n>0 && Number.isFinite(n) ? n*unit*(2-Math.pow(.5,dots)) : 0;
  };
  function catalogInstrumentTag(labels,programs){
    const patterns={
      piano:/^(?:acoustic |grand |upright )?(?:piano|pianoforte)$|^keyboard\.piano(?:\.|$)/,
      flute:/^(?:flute|flauta travesera|flauta transversal)$|^wind\.flutes\.flute(?:\.|$)/,
      ocarina:/^(?:ocarina(?: (?:alto|tenor))?(?: (?:en |in )?(?:do|c))?)$|^wind\.flutes\.ocarina(?:\.|$)/,
      recorder:/^(?:recorder|flauta dulce)(?: (?:soprano|alto|tenor))?$|^wind\.flutes\.recorder(?:\.|$)/,
      clarinet:/^(?:b[♭b] |bb )?(?:clarinete?|clarinet)(?: (?:en |in )?(?:si[♭b]|sib|bb|b♭))?$|^wind\.reeds\.clarinet\.bflat(?:\.|$)/,
      'alto-sax':/^(?:alto sax(?:ophone)?|sax(?:ofon|ophone)? alto)(?: en mi[♭b])?$|^wind\.reeds\.saxophone\.alto(?:\.|$)/,
      'tenor-sax':/^(?:tenor sax(?:ophone)?|sax(?:ofon|ophone)? tenor)(?: en si[♭b])?$|^wind\.reeds\.saxophone\.tenor(?:\.|$)/,
      oboe:/^oboe$|^wind\.reeds\.oboe(?:\.|$)/,
      trumpet:/^(?:trumpet|trompeta)(?: (?:en |in )?(?:si[♭b]|sib|bb|b♭))?$|^brass\.trumpet\.bflat(?:\.|$)/,
      trombone:/^(?:trombone|trombon)$|^brass\.trombone(?:\.|$)/,
      'french-horn':/^(?:french horn|horn|trompa|corno(?: frances)?)(?: (?:en |in )?(?:fa|f))?(?: · 3 cilindros)?$|^brass\.(?:french-horn|horn)(?:\.|$)/,
      tuba:/^tuba(?: (?:en |in )?(?:si[♭b]|sib|bb|b♭)(?: · 4 valvulas)?)?$|^brass\.tuba(?:\.|$)/,
      guitar:/^(?:(?:acoustic|classical) guitar|guitar|guitarra(?: clasica| acustica)?)$|^pluck\.guitar(?:\.|$)/,
      violin:/^violin$|^strings\.violin(?:\.|$)/,
      cello:/^(?:cello|violoncello|violonchelo)$|^strings\.cello(?:\.|$)/,
      xylophone:/^(?:xylophone|xilofono)$|^pitched\.xylophone(?:\.|$)/,
      marimba:/^marimba$|^pitched\.marimba(?:\.|$)/
    };
    const byProgram={1:'piano',2:'piano',3:'piano',25:'guitar',26:'guitar',41:'violin',43:'cello',57:'trumpet',58:'trombone',59:'tuba',61:'french-horn',66:'alto-sax',67:'tenor-sax',69:'oboe',72:'clarinet',74:'flute',75:'recorder',80:'ocarina',13:'marimba',14:'xylophone'};
    const tags=new Set();
    for(const raw of labels){
      const label=String(raw).normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
      for(const [id,re] of Object.entries(patterns))if(re.test(label))tags.add(id);
    }
    // A playback patch alone is not a declaration of the written instrument.
    if(tags.size!==1)return '';
    const candidate=[...tags][0];
    return programs.some(p=>byProgram[p]&&byProgram[p]!==candidate)?'':candidate;
  }
  function layoutInspection(root) {
    const ids=new Map();
    function part(id){if(!ids.has(id))ids.set(id,{voices:new Set(),staves:new Set(),clefs:new Map(),chords:false,name:'',labels:[],programs:[],multiple:false});return ids.get(id)}
    for(const node of children(child(root,'part-list'),'score-part')){
      const p=part(node.getAttribute('id'));
      p.name=txt(node,'part-name');
      const inst=children(node,'score-instrument');
      p.multiple=inst.length>1;
      p.labels=inst.flatMap(i=>[txt(i,'instrument-name'),txt(i,'instrument-sound')]).filter(Boolean);
      p.programs=children(node,'midi-instrument').map(i=>Number(txt(i,'midi-program'))).filter(i=>Number.isInteger(i)&&i>=1&&i<=128);
    }
    function visit(id,container) {
      const p=part(id);
      for(const row of Array.from(container.children)){
        if(row.localName==='attributes'){
          const staves=Number(txt(row,'staves'));
          for(let n=1;n<=Math.min(staves,32);n++)p.staves.add(String(n));
          for(const clef of children(row,'clef')){
            const staff=clef.getAttribute('number')||'1';
            p.staves.add(staff);
            if(!p.clefs.has(staff))p.clefs.set(staff,txt(clef,'sign')+txt(clef,'line'));
          }
        }
        if(row.localName==='note'&&!child(row,'rest')){
          const staff=txt(row,'staff')||'1',voice=txt(row,'voice')||'1';
          p.staves.add(staff);p.voices.add(staff+'/'+voice);
          if(child(row,'chord'))p.chords=true;
        }
      }
    }
    if(root.localName==='score-partwise') for(const node of children(root,'part')) for(const m of children(node,'measure'))visit(node.getAttribute('id'),m);
    else for(const m of children(root,'measure')) for(const node of children(m,'part'))visit(node.getAttribute('id'),node);
    return [...ids.values()].map(({voices,staves,clefs,chords,name,labels,programs,multiple})=>{
      const named=[name,...labels].join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
      const piano=/\bpiano\b|\bpianoforte\b|keyboard\.piano/.test(named)||programs.length>0&&programs.every(p=>p<=6);
      const other=programs.some(p=>p>6)||/\b(violin|flute|flauta|saxophone|saxofon|clarinet|clarinete|trombone|trumpet|trompa|horn|tuba|guitar|guitarra|oboe|cello|marimba|xylophone|recorder|ocarina|fagot|bassoon|harp|arpa)\b/.test(named);
      return {voices:voices.size,staves:[...staves].sort((a,b)=>a-b),clefs:Object.fromEntries(clefs),chords,multiple,piano,other,instrumentTag:catalogInstrumentTag([name,...labels],programs)};
    });
  }
  function overlappingNotes(notes){
    let end=-Infinity;
    for(const n of notes){if(n.beat<end-1e-5)return true;end=Math.max(end,n.beat+n.duration)}
    return false;
  }
  function primaryTracks(piece){
    const ts=piece?.tracks||[];
    return ts.map((t,i)=>({t,i})).filter(({t})=>Array.isArray(t.notes)&&t.notes.length&&!t.compositeTrack&&!t.pianoHand&&!overlappingNotes([...t.notes].sort((a,b)=>a.beat-b.beat||a.midi-b.midi))&&
      (ts.length===1||!!t.xmlPart||Number.isInteger(t.midiTrack)&&piece.midiFormat!==2)).map(({i})=>i);
  }
  function compatibility(piece,instrumentId){
    const l=piece?.layoutInfo;
    if(instrumentId==='piano'){
      if(!Array.isArray(l)||!l.length)return '';
      if(l.length!==1||l[0].multiple)return 'Para piano, importa una única parte de piano con pentagramas de sol y fa.';
      const p=l[0];
      if(p.other||piece.museScoreNative&&(!p.piano||p.staves.length!==2||p.clefs['1']!=='G2'||p.clefs['2']!=='F4'))return 'Para piano, importa una única parte de piano con pentagrama superior en clave de sol e inferior en clave de fa.';
      return '';
    }
    const choices=primaryTracks(piece);
    if(!choices.length)return 'Selecciona un pentagrama o voz melódica sin acordes ni notas superpuestas. Si es un archivo antiguo con varias voces, vuelve a importarlo.';
    return '';
  }
  function parseMusicXML(bytes,titleHint) {
    const root=xmlDocument(bytes).documentElement;
    if (!['score-partwise','score-timewise'].includes(root.localName)) fail('Este XML no es una partitura MusicXML. Exporta el archivo en formato MusicXML.');
    const warnings=[], states=new Map(), partNames=new Map();
    const instruments = new Map(), partSound=new Map(), pos = {noteCount:0,skippedMicro:false,skippedPercussion:false,skippedGrace:false,changesTranspose:false};
    const meters=[], tempi=[];
    for (const p of children(child(root,'part-list'),'score-part')) {
      const id=p.getAttribute('id');
      partNames.set(id, clean(txt(p,'part-name')) || id);
      instruments.set(id,children(p,'midi-instrument').some(i=>Number(txt(i,'midi-channel'))===10));
      const labels=[txt(p,'part-name'),...children(p,'score-instrument').flatMap(i=>[txt(i,'instrument-name'),txt(i,'instrument-sound')])].filter(Boolean);
      const programs=children(p,'midi-instrument').map(i=>Number(txt(i,'midi-program'))).filter(i=>Number.isInteger(i)&&i>=1&&i<=128);
      partSound.set(id,catalogInstrumentTag(labels,programs)||'piano');
    }
    const init = (id) => {
      if (!states.has(id)) states.set(id,{id,divisions:1, meter:[4,4], parts:new Map(), transposeSeen:false, transpose:0});
      return states.get(id);
    };
    const byMeasure=[];
    if(root.localName==='score-partwise') {
      children(root,'part').forEach((part,i)=>{
        const id=part.getAttribute('id')||'P'+(i+1); init(id);
        children(part,'measure').forEach((measure,j)=>{
          if (!byMeasure[j]) byMeasure[j]=[];
          byMeasure[j].push({id,measure});
        });
      });
    } else {
      children(root,'measure').forEach((measure,j)=>{
        byMeasure[j]=children(measure,'part').map((part,i)=>{
          const id=part.getAttribute('id')||'P'+(i+1); init(id);
          return {id,measure:part};
        });
      });
    }
    if (!byMeasure.length || !states.size) fail('La partitura MusicXML no contiene compases ni partes.');
    if (states.size>128 || byMeasure.length>8000) fail('La partitura tiene demasiadas partes o compases. Importa una sección más corta.');
    let start=0, repeat=false;
    const measureStarts=[], notationBeats=new Set();
    const pmap={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
    const getLen=(value,divisions)=> {
      const n=Number(value)/divisions;
      if (!Number.isFinite(n)||n<0 || n>MAX_BEAT) fail('La partitura contiene una duración no válida.');
      return n;
    };
    for (const measures of byMeasure) {
      measureStarts.push(start);
      let measureSpan=0, defaultSpan=0;
      for (const {id,measure} of measures) {
        const state=init(id);
        state.exprDirections??=[];
        if (!measure) continue;
        let here=0, far=0, previousOnset=0, hasPrevious=false;
        for (const n of Array.from(measure.children)) {
          switch (n.localName) {
            case 'attributes': {
              const d=txt(n,'divisions');
              if (d) {
                const div=Number(d);
                if (!Number.isSafeInteger(div) || div<=0) fail('MusicXML contiene un valor de divisiones no válido.');
                state.divisions=div;
              }
              for(const time of children(n,'time')) {
                const top=txt(time,'beats').split('+').map(Number).reduce((a,b)=>a+b,0), bottom=Number(txt(time,'beat-type'));
                if (top>0 && top<=64 && Number.isInteger(top) && [1,2,4,8,16,32,64].includes(bottom)) {
                  state.meter=[top,bottom]; meters.push({beat:start+here,value:state.meter});
                }
              }
              for(const trans of children(n,'transpose')) {
                if(trans.hasAttribute('number')) {pos.changesTranspose=true; continue;}
                const s=Number(txt(trans,'chromatic'))+12*Number(txt(trans,'octave-change'));
                if (Number.isInteger(s) && Math.abs(s)<=48) {
                  if (!state.transposeSeen && here+start<1e-8) {state.transpose=s; state.transposeSeen=true;}
                  else if (s!==state.transpose) pos.changesTranspose=true;
                }
              }
              break;
            }
            case 'backup':
              here-=getLen(txt(n,'duration'),state.divisions);
              if(here<-.00001) fail('Un compás MusicXML retrocede antes de su inicio.');
              if(here<0) here=0;
              hasPrevious=false;
              break;
            case 'forward':
              here+=getLen(txt(n,'duration'),state.divisions);
              far=Math.max(here,far); hasPrevious=false; break;
            case 'direction':
            case 'sound': {
              const tempo=measuredTempo(n);
              if(tempo>0) {
                const offset=Number(txt(n,'offset'))/state.divisions;
                tempi.push({beat:Math.max(0,start+here+(Number.isFinite(offset)?offset:0)),value:tempo});
              }
              if(n.localName==='direction'){
                const at=start+here+(Number(txt(n,'offset'))/state.divisions||0), staff=clean(txt(n,'staff'),12)||'1';
                const voice=clean(txt(n,'voice'),20)||'';
                for(const d of children(n,'direction-type')){
                  const tone=child(d,'dynamics')?.firstElementChild?.localName;
                  if(PulsoExpression.dynamics(tone)!=null)state.exprDirections.push({at,staff,voice,tone});
                  for(const w of children(d,'wedge')){
                    const type=w.getAttribute('type');
                    if(['crescendo','diminuendo','stop'].includes(type))state.exprDirections.push({at,staff,voice,type,num:w.getAttribute('number')||'1'});
                  }
                }
              }
              break;
            }
            case 'barline':
              if (child(n,'repeat') || child(n,'ending')) repeat=true;
              break;
            case 'note': {
              const duration = getLen(txt(n,'duration'),state.divisions);
              const chord = !!child(n,'chord') && hasPrevious, onset=chord ? previousOnset : here;
              if (!chord && !child(n,'grace')) {here+=duration; previousOnset=onset; hasPrevious=true;}
              far=Math.max(far,here,onset+duration);
              if(child(n,'grace')) { pos.skippedGrace=true; break; }
              if (child(n,'rest') || duration<=0) break;
              if(n.getAttribute('print-object')!=='no')notationBeats.add(start+onset);
              if (n.getAttribute('print-object')==='no' && !child(n,'pitch')) break;
              const p=child(n,'pitch'), step=pmap[txt(p,'step')], alter=Number(txt(p,'alter')), octave=Number(txt(p,'octave'));
              if(!p||instruments.get(id)) {pos.skippedPercussion=true; break;}
              if(!Number.isInteger(alter)) {pos.skippedMicro=true; break;}
              const midi=(octave+1)*12+step+alter;
              if(!txt(p,'octave') || !Number.isInteger(octave) || !Number.isInteger(midi) || midi<0 || midi>127) {pos.skippedMicro=true; break;}
              const staff=clean(txt(n,'staff'),12)||'1', voice=clean(txt(n,'voice'),20)||'1';
              const key=staff+'\u0000'+voice;
              if(!state.parts.has(key)) state.parts.set(key,{staff,voice,notes:[],ties:new Map()});
              const track=state.parts.get(key), beat=start+onset;
              const types=new Set([...children(n,'tie'),...children(child(n,'notations'),'tied')].map(t=>t.getAttribute('type')));
              const previous=types.has('stop') && track.ties.get(midi);
              if(previous && Math.abs(previous.beat+previous.duration-beat)<.00001) {
                previous.duration=beat+duration-previous.beat;
                for(const nt of children(n,'notations'))for(const l of children(nt,'slur')){
                  track.slurs??=new Set();const k=l.getAttribute('number')||'1';
                  if(l.getAttribute('type')==='start')track.slurs.add(k);
                  else if(l.getAttribute('type')==='stop')track.slurs.delete(k);
                }
                if(!types.has('start')) track.ties.delete(midi);
              } else {
                const notations=children(n,'notations'), arts=new Set(notations.flatMap(z=>children(z,'articulations').flatMap(x=>[...x.children].map(c=>c.localName))));
                track.slurs??=new Set();
                const slurs=notations.flatMap(z=>children(z,'slur')), overlapping=track.slurs.size>0;
                for(const l of slurs){
                  const key=l.getAttribute('number')||'1',type=l.getAttribute('type');
                  if(type==='start')track.slurs.add(key);
                  if(type==='stop')track.slurs.delete(key);
                }
                const entry={midi,beat,duration,voiceKey:id+':'+staff+':'+voice};
                if(arts.size||track.slurs.size||types.size)entry.expr={staccato:arts.has('staccato')||arts.has('staccatissimo'),staccatissimo:arts.has('staccatissimo'),tenuto:arts.has('tenuto'),legato:track.slurs.size>0&&(overlapping||slurs.some(x=>x.getAttribute('type')==='start')),accent:arts.has('accent')||arts.has('strong-accent'),tied:types.size>0};
                track.notes.push(entry);
                if(types.has('start')) track.ties.set(midi,entry);
                else track.ties.delete(midi);
                if(++pos.noteCount>MAX_NOTES) fail('Hay demasiadas notas para el modo de práctica. Importa un fragmento.');
              }
              break;
            }
          }
        }
        measureSpan=Math.max(measureSpan,far);
        defaultSpan=Math.max(defaultSpan,state.meter[0]*4/state.meter[1]);
      }
      start+=measureSpan||defaultSpan||4;
      if(start>MAX_BEAT) fail('La partitura dura demasiado para el modo de práctica.');
    }
    const tracks=[];
    for (const [id,state] of states) {
      const name=clean(partNames.get(id))||'Parte '+id;
      const voices=Array.from(state.parts.values()).filter(v=>v.notes.length);
      voices.forEach(v=>{
        const directions=(state.exprDirections||[]).filter(d=>d.staff===v.staff&&(!d.voice||d.voice===v.voice)).sort((a,b)=>a.at-b.at);
        if(directions.length){
          const tones=directions.filter(d=>d.tone), wedges=new Map(), spans=[];
          for(const d of directions){
            if(d.tone)continue;
            if(d.type==='stop'){
              const w=wedges.get(d.num);
              if(w&&d.at>w.at)spans.push({id:spans.length+1,start:w.at,end:d.at,type:w.type});
              wedges.delete(d.num);
            }else wedges.set(d.num,d);
          }
          spans.sort((a,b)=>a.start-b.start);
          const overlaps=spans.some((w,j)=>j>0&&spans[j-1].end>w.start+.00001);
          if(overlaps)spans.length=0; // overlapping hairpins are not automatically evaluated
          let k=0,tone=null, j=0;
          for(const note of sortNotes(v.notes)){
            while(k<tones.length&&tones[k].at<=note.beat+.00001)tone=tones[k++].tone;
            while(j<spans.length&&spans[j].end<=note.beat+.00001)j++;
            const w=spans[j];
            if(tone){note.expr??={};note.expr.dyn=tone;}
            if(w&&w.start<=note.beat+.00001&&w.end>note.beat+.00001){
              note.expr??={};note.expr.wedge={id:w.id,f:(note.beat-w.start)/(w.end-w.start),type:w.type,full:true};
            }
          }
        }
        const suffix=voices.length>1 ? ' · pentagrama '+v.staff+' / voz '+v.voice : '';
        tracks.push({name:name+suffix,notes:sortNotes(v.notes),xmlPart:id,xmlStaff:v.staff,xmlVoice:v.voice,soundInstrument:partSound.get(id)||'piano',...(state.transposeSeen ? {transpose:state.transpose}: {})});
      });
      if(voices.length>1) tracks.push({name:name+' · todas las voces',notes:sortNotes(voices.flatMap(v=>v.notes)),xmlPart:id,compositeTrack:true,soundInstrument:partSound.get(id)||'piano',...(state.transposeSeen ? {transpose:state.transpose}: {})});
      if(state.transpose) addWarn(warnings,'Hay un instrumento transpositor. La partitura conserva las notas escritas; usa la transposición indicada para escuchar o evaluar la afinación real.');
    }
    if(repeat) addWarn(warnings,'Las repeticiones y casillas se leen en orden escrito, sin volver atrás.');
    if(pos.skippedGrace) addWarn(warnings,'Se han omitido las notas de adorno sin duración medida.');
    if(pos.skippedPercussion) addWarn(warnings,'Se han omitido las notas no afinadas o de percusión.');
    if(pos.skippedMicro) addWarn(warnings,'Se han omitido alturas microtonales o fuera del rango MIDI.');
    if(pos.changesTranspose) addWarn(warnings,'No se aplican transposiciones que cambian dentro de la pieza o entre pentagramas.');
    const imported=result({
      id:idFor(bytes,'xml'), title:clean(txt(child(root,'work'),'work-title')||txt(root,'movement-title')||nsAll(root,'credit-words')[0]?.textContent)||titleHint,
      tracks,warnings,tempi,meters,notation:{measureStarts,end:start,beats:[...notationBeats].sort((a,b)=>a-b),approximate:pos.skippedGrace}
    });
    imported.layoutInfo=layoutInspection(root);
    return imported;
  }
  function result({id,title,tracks,warnings,tempi,meters,notation}) {
    if(!tracks.length) fail('No se encontraron notas afinadas que puedan practicarse en este archivo.');
    const ordered=(a)=>a.sort((x,y)=>x.beat-y.beat);
    ordered(tempi); ordered(meters);
    if(tempi.some(v=>Math.abs(v.value-tempi[0].value)>.1)) {
      addWarn(warnings,'La pieza tiene cambios de tempo. Recital sigue el tempo original; la lección usa el tempo elegido.');
    }
    if(meters.some(v=>v.value.join('/')!==meters[0].value.join('/'))) {
      addWarn(warnings,'Hay cambios de compás. Recital los sigue; el metrónomo de lección usa el compás inicial.');
    }
    const first=tempi[0]?.value || 120;
    const bpm=Math.min(300,Math.max(20,Math.round(first*10)/10));
    if(first<20 || first>300) addWarn(warnings,'El tempo inicial se ha ajustado al rango de 20 a 300 BPM.');
    return {id,title,bpm,meter:meters[0]?.value||[4,4],tempi,meters,tracks,warnings,...(notation?{notation}:{})};
  }
  function parseMIDI(bytes,titleHint) {
    const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    const txtAt=i=>String.fromCharCode(bytes[i],bytes[i+1],bytes[i+2],bytes[i+3]);
    const bad=()=>fail('El archivo MIDI está incompleto o tiene un formato no válido.');
    if(bytes.length<14 || txtAt(0)!=='MThd') bad();
    const headerLen=v.getUint32(4), format=v.getUint16(8), count=v.getUint16(10), division=v.getUint16(12);
    if(headerLen<6 || headerLen>bytes.length-8 || format>2 || !division || !count || count>128 || (format===0 && count!==1)) bad();
    if(division&0x8000) fail('Este MIDI usa reloj SMPTE. Exporta un MIDI con resolución en pulsos por negra (PPQ).');
    const warnings=[],tracks=[],tempi=[],meters=[], allMidi=[];
    const decoder=new TextDecoder();
    let at=8+headerLen, completed=0, total=0, started=0, title='', percussion=false, closed=false;
    while(at+8<=bytes.length && completed<count) {
      const tag=txtAt(at), len=v.getUint32(at+4);
      const end=at+8+len;
      at+=8;
      if(end>bytes.length) bad();
      if(tag!=='MTrk') {at=end; continue;}
      completed++;
      let tick=0,last=0,trackName='',running=0;
      const notesByChan = new Map(), held=new Map(), trackTempi=[], trackMeters=[];
      function read() {if (at>=end) bad(); return bytes[at++];}
      function data() {const n=read(); if(n>127) bad(); return n;}
      function varlen() {
        let n=0;
        for(let i=0;i<4;i++){const c=read(); n=n*128+(c&127); if(!(c&128))return n;}
        bad();
      }
      function close(chan,note,start,stop){
        if(stop<=start) return;
        if(!notesByChan.has(chan)) notesByChan.set(chan,[]);
        notesByChan.get(chan).push({midi:note,beat:start/division,duration:(stop-start)/division});
        if(++total>MAX_NOTES) fail('El MIDI contiene demasiadas notas. Importa un fragmento.');
      }
      while(at<end) {
        tick+=varlen(); last=tick;
        if(!Number.isSafeInteger(tick) || tick/division>MAX_BEAT) fail('El MIDI dura demasiado para el modo de práctica.');
        let status=bytes[at];
        if(status>=128) {read(); if (status<240) running=status; else running=0;}
        else if(running) status=running;
        else bad();
        if(status===0xff) {
          const type=read(), l=varlen(), p=at;
          if(at+l>end) bad(); at+=l;
          if(type===0x2f) { if(l!==0) bad(); break; }
          if(type===0x03 && l) trackName=clean(decoder.decode(bytes.subarray(p,p+Math.min(l,1000))));
          if(type===0x51 && l===3) {
            const micro=bytes[p]*65536+bytes[p+1]*256+bytes[p+2];
            if(micro>0) (format===2?trackTempi:tempi).push({beat:tick/division,value:60000000/micro});
          }
          if(type===0x58 && l===4 && bytes[p]>0 && bytes[p]<=64 && bytes[p+1]<=6)
            (format===2?trackMeters:meters).push({beat:tick/division,value:[bytes[p],Math.pow(2,bytes[p+1])]});
        } else if (status===0xf0 || status===0xf7) {
          const l=varlen(); if(at+l>end) bad(); at+=l;
        } else if(status<0xf0) {
          const ty=status&0xf0,chan=status&15,a=data(),b=(ty===0xc0||ty===0xd0)?0:data();
          if(ty!==0x80 && ty!==0x90) continue;
          if(chan===9) {percussion=true; continue;}
          const key=chan*128+a;
          if(ty===0x90 && b>0) {
            if(++started>MAX_NOTES) fail('El MIDI contiene demasiadas notas. Importa un fragmento.');
            if(!held.has(key)) held.set(key,{q:[],head:0});
            held.get(key).q.push(tick);
            if(held.get(key).q.length>MAX_NOTES) fail('El MIDI contiene demasiadas notas simultáneas.');
          } else if(held.has(key)){
            const x=held.get(key);
            close(chan,a,x.q[x.head++],tick);
            if(x.head===x.q.length) held.delete(key);
          }
        } else bad();
      }
      for(const [key,x] of held){
        for(let i=x.head;i<x.q.length;i++) if(last>x.q[i]) {close(key>>7,key&127,x.q[i],last); closed=true;}
      }
      if(completed===1 && trackName) title=trackName;
      const base=trackName||'Pista '+completed, timing={endBeat:last/division,...(format===2?{tempi:trackTempi,meters:trackMeters,bpm:trackTempi[0]?.value??120,meter:trackMeters[0]?.value??[4,4]}:{})};
      for(const [channel,notes] of notesByChan) {
        tracks.push({name:base+(notesByChan.size>1 ? ' · canal '+(channel+1):''),notes:sortNotes(notes),midiTrack:completed,midiChannel:channel,soundInstrument:catalogInstrumentTag([base],[])||'piano',...timing});
        allMidi.push({track:completed,notes,endBeat:last/division});
      }
      if(notesByChan.size>1) tracks.push({name:base+' · todos los canales',notes:sortNotes(Array.from(notesByChan.values()).flat()),compositeTrack:true,...timing});
      at=end;
    }
    if(completed!==count) bad();
    if(format!==2 && new Set(allMidi.map(x=>x.track)).size>1) tracks.push({name:'Todas las pistas MIDI',compositeTrack:true,notes:sortNotes(allMidi.flatMap(x=>x.notes)),endBeat:allMidi.reduce((n,x)=>Math.max(n,x.endBeat),0)});
    if(percussion) addWarn(warnings,'Se ha omitido la percusión del canal 10.');
    if(closed) addWarn(warnings,'Se han cerrado al final de la pista algunas notas MIDI sin evento de final.');
    if(format===2) addWarn(warnings,'Este MIDI contiene secuencias independientes. Cada una conserva su tempo en Recital.');
    const imported=result({id:idFor(bytes,'midi'),title:title||titleHint,tracks,warnings,tempi,meters});imported.midiFormat=format;return imported;
  }
  async function unwrapMXL(bytes) {
    const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    const invalid=()=>fail('El archivo MXL está incompleto o no es un ZIP MusicXML compatible.');
    let e=-1;
    for(let i=bytes.length-22;i>=Math.max(0,bytes.length-22-65535);i--) {
      if(v.getUint32(i,true)===0x06054b50 && i+22+v.getUint16(i+20,true)===bytes.length) {e=i; break;}
    }
    if(e<0 || v.getUint16(e+4,true) || v.getUint16(e+6,true)) invalid();
    const count=v.getUint16(e+10,true), size=v.getUint32(e+12,true), start=v.getUint32(e+16,true);
    if(!count || count>4096 || start+size>e || count!==v.getUint16(e+8,true)) invalid();
    const entries=new Map();
    let x=start;
    for(let i=0;i<count;i++){
      if(x+46>start+size||v.getUint32(x,true)!==0x02014b50) invalid();
      const f=v.getUint16(x+8,true),method=v.getUint16(x+10,true),compressed=v.getUint32(x+20,true),uncompressed=v.getUint32(x+24,true);
      const nl=v.getUint16(x+28,true),extra=v.getUint16(x+30,true),comment=v.getUint16(x+32,true),offset=v.getUint32(x+42,true);
      if(x+46+nl+extra+comment>start+size) invalid();
      const name=new TextDecoder().decode(bytes.subarray(x+46,x+46+nl));
      if(entries.has(name)) invalid();
      entries.set(name,{f,method,compressed,uncompressed,offset}); x+=46+nl+extra+comment;
    }
    async function entry(name){
      const o=entries.get(name); if (!o) invalid();
      const {f,method,compressed,uncompressed,offset}=o;
      if((f&1)||uncompressed>MAX_BYTES||compressed>MAX_BYTES || offset+30>start || v.getUint32(offset,true)!==0x04034b50) invalid();
      const p=offset+30+v.getUint16(offset+26,true)+v.getUint16(offset+28,true);
      if(p+compressed>start) invalid();
      const body=bytes.subarray(p,p+compressed);
      if(method===0 && compressed===uncompressed) return body;
      if(method!==8) fail('Este archivo MXL usa una compresión no admitida. Exporta una copia .musicxml.');
      let ds;
      try{ds=new DecompressionStream('deflate-raw');}
      catch{fail('Este navegador no puede abrir MusicXML comprimido. Exporta una copia .musicxml.');}
      const reader=new Blob([body]).stream().pipeThrough(ds).getReader();
      const out=new Uint8Array(uncompressed); let i=0;
      try{
        while(true){
          const {value,done}=await reader.read();
          if(done) break;
          if(i+value.length>out.length){await reader.cancel(); invalid();}
          out.set(value,i); i+=value.length;
        }
      } catch {invalid();}
      if(i!==out.length) invalid();
      return out;
    }
    const manifest=xmlDocument(await entry('META-INF/container.xml'));
    const roots=nsAll(manifest,'rootfile');
    const r=roots.find(n=>n.getAttribute('media-type')==='application/vnd.recordare.musicxml+xml')||roots[0];
    const name=r?.getAttribute('full-path');
    if(!name || !entries.has(name)) invalid();
    return entry(name);
  }
  async function read(file) {
    if(!file || typeof file.arrayBuffer!=='function') fail('Selecciona un archivo MIDI o MusicXML.');
    if(file.size===0) fail('El archivo está vacío.');
    if(file.size>MAX_BYTES) fail('El archivo supera 12 MB. Importa una partitura o pista más pequeña.');
    const bytes=new Uint8Array(await file.arrayBuffer());
    if(!bytes.length || bytes.length>MAX_BYTES) fail('El archivo está vacío o supera 12 MB.');
    const name=String(file.name||''), ext=name.split('.').pop().toLowerCase();
    const titleHint=clean(name.replace(/\.[^.]*$/,'')) || 'Partitura importada';
    if ((bytes[0]===77 && bytes[1]===84 && bytes[2]===104 && bytes[3]===100) || ext==='mid' || ext==='midi') return parseMIDI(bytes,titleHint);
    if ((bytes[0]===80 && bytes[1]===75) || ext==='mxl') return parseMusicXML(await unwrapMXL(bytes),titleHint);
    if (['xml','musicxml'].includes(ext) || [60,0,0xff,0xfe,0xef].includes(bytes[0])) return parseMusicXML(bytes,titleHint);
    fail('Formato no admitido. Selecciona un archivo .xml, .musicxml, .mxl, .mid o .midi.');
  }
  async function notationSource(file){
    const b=new Uint8Array(await file.arrayBuffer());
    if(b.length>MAX_BYTES)fail('Archivo demasiado grande.');
    if(b[0]===77 && b[1]===84 && b[2]===104 && b[3]===100)return {format:'midi',bytes:b};
    const bytes=b[0]===80&&b[1]===75?await unwrapMXL(b):b;
    const d=xmlDocument(bytes);
    return {format:'musicxml',bytes:new TextEncoder().encode(new XMLSerializer().serializeToString(d.documentElement))};
  }
  globalThis.PulsoImport=Object.freeze({read,midiName,notationSource,compatibility,primaryTracks});
})();

