'use strict';
(function(root){
  const FORMAT='practica-profile', VERSION=1, MAX_BYTES=12*1024*1024, ROW_LIMIT=20000;
  const modes=['notes','rhythm','pulse','expression'], inputs=['touch','mic','midi'];
  const has=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  const object=o=>!!o&&typeof o==='object'&&[null,Object.prototype].includes(Object.getPrototypeOf(o));
  const fail=(m='Formato de copia no válido.')=>{throw new TypeError(m)};
  const id=v=>typeof v==='string'&&/^[\p{L}\d][\p{L}\d_.:-]{0,159}$/u.test(v)&&!['constructor','prototype'].includes(v);
  // Only strings safe to display as text; rendering must still use textContent.
  const text=(v,max)=>typeof v==='string'&&v.length<=max&&!/[<>\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(v)&&v.trim().length>0;
  const privateText=(v,max)=>text(v,max)&&!/@/.test(v);
  const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000||typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?(?:Z|[+-]\d\d:\d\d)$/.test(v)&&Number.isFinite(Date.parse(v));
  const bpm=v=>typeof v==='number'&&Number.isFinite(v)&&v>=15&&v<=500;
  const segment=v=>v==='all'||typeof v==='string'&&/^\d{1,8}$/.test(v);
  const num=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
  function allowInstruments(instruments,required) {
    if(instruments==null) return required?fail('Falta el catálogo de instrumentos.'):id;
    let values;
    if(instruments instanceof Map) values=[...instruments.keys()];
    else if(instruments instanceof Set||Array.isArray(instruments)) values=[...instruments];
    else if(object(instruments)) values=Object.keys(instruments);
    else fail('Catálogo de instrumentos no válido.');
    const known=new Set(values.filter(id));
    return v=>id(v)&&known.has(v);
  }
  function cleanProfile(p,allowed) {
    if(!object(p)||!id(p.id)||!privateText(p.name,50)||!allowed(p.instrument)||!time(p.createdAt)) fail('Perfil no válido.');
    return {id:p.id,name:p.name.trim(),instrument:p.instrument,createdAt:p.createdAt};
  }
  function cleanRow(r,kind,owner,allowed) {
    if(!object(r)||!has(r,'profileId')||r.profileId!==owner) fail('La fila no pertenece al perfil de la copia.');
    if(!id(r.pieceId)||!text(r.title,300)||!text(r.part,160)||!allowed(r.inst)||!num(r.total,0,100)||!bpm(r.bpm)||!time(r.when))
      fail('Hay un resultado no válido en la copia.');
    const alias=r.alias==null?'Alumno':privateText(r.alias,50)?r.alias.trim():null;
    if(alias===null) fail('El nombre del ranking no es válido.');
    const row={profileId:owner,pieceId:r.pieceId,title:r.title,part:r.part,inst:r.inst,total:r.total,bpm:r.bpm,when:typeof r.when==='string'?Date.parse(r.when):r.when,alias};
    if(kind==='expression'){
      if(!['articulation','dynamic','complete'].includes(r.profile)) fail('Tipo de expresión no válido.');
      row.profile=r.profile;
    }else{
      if(!modes.includes(r.mode)||!inputs.includes(r.input)||(r.input==='midi'&&(r.inst!=='piano'||r.mode==='expression'))||!segment(r.segment)||typeof r.recital!=='boolean') fail('Modo, entrada o tramo no válidos.');
      Object.assign(row,{mode:r.mode,input:r.input,segment:r.segment,recital:r.recital});
      if(has(r,'attemptId')){if(!id(r.attemptId))fail('Identificador de intento no válido.');row.attemptId=r.attemptId;}
      if(has(r,'evaluationVersion')){if(!Number.isSafeInteger(r.evaluationVersion)||!num(r.evaluationVersion,1,1000))fail('Criterio de evaluación no válido.');row.evaluationVersion=r.evaluationVersion;}
      if(has(r,'complete')){if(typeof r.complete!=='boolean'||kind==='scores'&&r.complete===false)fail('Estado de intento no válido.');row.complete=r.complete;}
      if(has(r,'micTiming')){const t=r.micTiming;if(r.mode==='notes'||r.input!=='mic'||!object(t)||!Number.isInteger(t.correctionMs)||!num(t.correctionMs,-250,250))fail('Información de corrección de micrófono no válida.');row.micTiming={correctionMs:t.correctionMs};}
      if(has(r,'timingDifficulty')){if(!['rhythm','pulse'].includes(r.mode)||!['flexible','balanced','expert'].includes(r.timingDifficulty))fail('Exigencia rítmica no válida.');row.timingDifficulty=r.timingDifficulty;}
      if(has(r,'intonation')){const t=r.intonation,count=v=>Number.isSafeInteger(v)&&num(v,0,1000000);if(r.input!=='mic'||r.mode==='notes'||!object(t)||!count(t.measured)||!count(t.unavailable)||!(t.score===null||num(t.score,0,100))||kind==='scores'&&t.unavailable>0)fail('Medición de afinación no válida.');row.intonation={measured:t.measured,unavailable:t.unavailable,score:t.score};}
      if(has(r,'micDuration')){const t=r.micDuration, count=v=>Number.isSafeInteger(v)&&num(v,0,1000000);if(r.mode==='notes'||r.input!=='mic'||!object(t)||!count(t.measured)||!count(t.unavailable)||kind==='scores'&&t.unavailable>0)fail('Medición de duración no válida.');row.micDuration={measured:t.measured,unavailable:t.unavailable};}
      if(has(r,'pulseTiming')){const t=r.pulseTiming;if(r.mode!=='pulse'||r.input!=='touch'||r.inst!=='piano'||!object(t)||!Number.isInteger(t.correctionMs)||!num(t.correctionMs,-250,250)||!Number.isInteger(t.toleranceMs)||!num(t.toleranceMs,20,200))fail('Información de pulso no válida.');row.pulseTiming={correctionMs:t.correctionMs,toleranceMs:t.toleranceMs};}
      if(has(r,'voice')){const v=r.voice;if(r.inst!=='voice'||r.input!=='mic'||!object(v)||!['easy','medium','advanced'].includes(v.difficulty)||typeof v.exact!=='boolean')fail('Criterio vocal no válido.');row.voice={difficulty:v.difficulty,exact:v.exact};}
      if(has(r,'voiceTuning')){const v=r.voiceTuning,count=n=>Number.isSafeInteger(n)&&num(n,0,1000000);if(!row.voice||!object(v)||v.difficulty!==row.voice.difficulty||!count(v.measured)||!count(v.unavailable)||!(v.score===null||num(v.score,0,100))||kind==='scores'&&v.unavailable>0)fail('Afinación vocal no válida.');row.voiceTuning={score:v.score,measured:v.measured,unavailable:v.unavailable,difficulty:v.difficulty};}
      if(has(r,'notesResult')){
        const n=r.notesResult, count=v=>Number.isSafeInteger(v)&&v>=0&&v<=1000000;
        if(r.mode!=='notes'||r.recital||!object(n)||![n.correct,n.wrong,n.omitted].every(count)||
            n.correct+n.wrong+n.omitted===0)fail('Recuento de notas no válido.');
        row.notesResult={correct:n.correct,wrong:n.wrong,omitted:n.omitted};
      }
    }
    return row;
  }
  function cleanPrefs(prefs,allowed) {
    if(!object(prefs)||Object.keys(prefs).length>64) fail('Preferencias no válidas.');
    const out={};
    for(const inst of Object.keys(prefs)){
      const p=prefs[inst];
      if(!allowed(inst)||!object(p)) fail('Preferencias para un instrumento desconocido.');
      const c={};
      for(const field of ['voiceExactOctave','voiceLabels'])if(has(p,field)){if(inst!=='voice'||typeof p[field]!=='boolean')fail('Ajuste vocal no válido.');c[field]=p[field];}
      if(has(p,'voiceDisplay')){if(inst!=='voice'||!['bars','curve'].includes(p.voiceDisplay))fail('Vista vocal no válida.');c.voiceDisplay=p.voiceDisplay;}
      if(has(p,'voiceDifficulty')){if(inst!=='voice'||!['easy','medium','advanced'].includes(p.voiceDifficulty))fail('Nivel vocal no válido.');c.voiceDifficulty=p.voiceDifficulty;}
      for(const [field,min,max] of [['voiceZoom',70,150],['voiceThreshold',0,40]])if(has(p,field)){if(inst!=='voice'||!Number.isInteger(p[field])||!num(p[field],min,max))fail('Ajuste vocal no válido.');c[field]=p[field];}
      if(has(p,'voiceVerse')){if(inst!=='voice'||!text(p.voiceVerse,64))fail('Estrofa no válida.');c.voiceVerse=p.voiceVerse;}
      if(has(p,'generalFingerings')){
        const map=p.generalFingerings, strings=['guitar','violin','cello'].includes(inst), winds=['flute','recorder','ocarina','clarinet','alto-sax','tenor-sax','oboe','trumpet','trombone','french-horn','tuba'].includes(inst);
        if(!object(map)||Object.keys(map).length>128||!strings&&!winds) fail('Digitaciones habituales no válidas.');
        c.generalFingerings={};
        const key=v=>typeof v==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_:.()-]{0,80}$/.test(v)&&!['constructor','prototype'].includes(v);
        const states=['open','closed','half','quarter','three-q','ring','optional','alt','trill','na','highlight'];
        for(const [pitch,value] of Object.entries(map)){
          if(!/^(0|[1-9]\d{0,2})$/.test(pitch)||Number(pitch)>127||!object(value)) fail('Digitación habitual no válida.');
          if(strings){if(!Number.isInteger(value.string)||!num(value.string,1,inst==='guitar'?6:4)||!Number.isInteger(value.fret)||!num(value.fret,0,24))fail('Posición de cuerda no válida.');c.generalFingerings[pitch]={string:value.string,fret:value.fret};continue;}
          const clean={};
          for(const field of ['down','half','quarter','threeQuarter','ring','optional','trill','absent','highlight'])if(has(value,field)){
            if(!Array.isArray(value[field])||value[field].length>128||!value[field].every(key))fail('Llaves de digitación no válidas.');clean[field]=[...new Set(value[field])];
          }
          if(!has(clean,'down'))fail('Digitación habitual incompleta.');
          if(has(value,'states')){if(!object(value.states)||Object.keys(value.states).length>128)fail('Estados de digitación no válidos.');clean.states={};for(const [id,state] of Object.entries(value.states)){if(!key(id)||!states.includes(state))fail('Estado de digitación no válido.');clean.states[id]=state;}}
          c.generalFingerings[pitch]=clean;
        }
      }
      if(p.tuning!=null){
        const t=p.tuning;
        if(!object(t)) fail('Afinación no válida.');
        const o={};
        if(has(t,'ref')) {if(![440,442].includes(t.ref)) fail('Referencia de afinación no válida.');o.ref=t.ref;}
        if(has(t,'warm')) {if(typeof t.warm!=='boolean') fail('Calentamiento no válido.');o.warm=t.warm;}
        if(has(t,'octaves')) {if(![1,2].includes(t.octaves)) fail('Octavas no válidas.');o.octaves=t.octaves;}
        c.tuning=o;
      }
      if(p.metro!=null){
        if(!object(p.metro)) fail('Metrónomo no válido.');
        c.metro={};
        for(const mode of modes) if(has(p.metro,mode)){
          if(typeof p.metro[mode]!=='boolean') fail('Metrónomo no válido.');
          c.metro[mode]=p.metro[mode];
        }
      }
      if(p.resume!=null){
        const r=p.resume;
        if(!object(r)||r.inst!==inst||!id(r.pieceId)||!Number.isSafeInteger(r.part)||r.part<0||r.part>512||!text(r.track,160)||!segment(r.segment)||!modes.includes(r.level)||!inputs.includes(r.input)||(r.inst!=='piano'||r.level==='expression')&&r.input!=='mic'||!num(r.bpm,5,1000)||r.transpose!==undefined&&(!Number.isInteger(r.transpose)||!num(r.transpose,-127,127))) fail('Lección reciente no válida.');
        c.resume={pieceId:r.pieceId,inst,part:r.part,track:r.track,segment:r.segment,level:r.level,input:r.input,bpm:r.bpm};
        if(r.transpose!==undefined) c.resume.transpose=r.transpose;
        if(r.practiceToC!=null){
          if(r.practiceToC!==true||inst==='piano'||inst==='voice'||!Number.isInteger(r.sourceFifths)||Math.abs(r.sourceFifths)>7)fail('Tonalidad de la lección no válida.');
          c.resume.practiceToC=true;c.resume.sourceFifths=r.sourceFifths;
        }
        if(Number.isSafeInteger(r.savedAt)&&r.savedAt>=0)c.resume.savedAt=r.savedAt;
      }
      for(const field of ['showScoreLine','showBlueNote','showFingerings','showNoteNames'])if(has(p,field)){if(typeof p[field]!=='boolean')fail('Ajustes de partitura no válidos.');c[field]=p[field];}
      if(has(p,'scoreLineMode')){if(!['auto','always','never'].includes(p.scoreLineMode))fail('Modo de línea no válido.');c.scoreLineMode=p.scoreLineMode;}
      for(const field of ['showScoreLyrics','showKeyNames','showKeyStaff','showKeyboardGuide','keyboardAssistance','keyboardAssistanceNotes','touchChordReduction','arcadeEffects','showCascadeMicGuide','showCascadeMidiGuide','cascadeVerticalGuides','cascadeHorizontalGuides','cascadeDimUnused','cascadeShowFingerings','cascadeEffects'])if(has(p,field)){if(inst!=='piano'||typeof p[field]!=='boolean')fail('Ayudas de piano no válidas.');c[field]=p[field];}
      if(has(p,'arcadeRecords')){if(inst!=='piano'||!Array.isArray(p.arcadeRecords)||p.arcadeRecords.length>1000)fail('Récords Arcade no válidos.');const seen=new Set();c.arcadeRecords=p.arcadeRecords.map(r=>{if(!object(r)||typeof r.code!=='string'||!/^AR[0-9]+-[a-f0-9]{16}$/.test(r.code)||seen.has(r.code)||!text(r.title,140)||!Number.isInteger(r.points)||!num(r.points,0,10000)||!Number.isInteger(r.best)||!num(r.best,0,30000)||!Number.isFinite(r.when)||r.when<0||(r.whiteCapacity!==undefined&&(!Number.isInteger(r.whiteCapacity)||r.whiteCapacity<13||r.whiteCapacity>75)))fail('Récord Arcade no válido.');seen.add(r.code);return {code:r.code,...(r.whiteCapacity!==undefined?{whiteCapacity:r.whiteCapacity}:{}),title:r.title,points:r.points,best:r.best,when:r.when};});}
      const validColor=value=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value);
      if(has(p,'nextNoteColor')){if(!validColor(p.nextNoteColor))fail('Color de nota no válido.');c.nextNoteColor=p.nextNoteColor.toLowerCase();}
      if(has(p,'cascadeColors')){const v=p.cascadeColors;if(inst!=='piano'||!object(v)||!['left','right','other'].every(k=>validColor(v[k])))fail('Colores de barras no válidos.');c.cascadeColors={left:v.left.toLowerCase(),right:v.right.toLowerCase(),other:v.other.toLowerCase()};}
      if(has(p,'touchLatencyManual')){if(inst!=='piano'||typeof p.touchLatencyManual!=='boolean')fail('Modo de sincronización táctil no válido.');c.touchLatencyManual=p.touchLatencyManual;}
      if(has(p,'touchLatencyMs')){if(inst!=='piano'||!Number.isInteger(p.touchLatencyMs)||!num(p.touchLatencyMs,-250,250))fail('Corrección táctil no válida.');c.touchLatencyMs=p.touchLatencyMs;}
      if(has(p,'writtenHarmony')){const v=p.writtenHarmony;if(!object(v)||Object.keys(v).length>200)fail('Acompañamiento armonizado no válido.');c.writtenHarmony={};for(const [id,x] of Object.entries(v)){if(!text(id,512)||['__proto__','constructor','prototype'].includes(id)||!object(x)||typeof x.enabled!=='boolean'||!['sustained','half','quarter','arpeggio','ballad','waltz','pop'].includes(x.style)||!Number.isInteger(x.volume)||!num(x.volume,0,100))fail('Ajustes de acompañamiento armonizado no válidos.');c.writtenHarmony[id]={enabled:x.enabled,style:x.style,volume:x.volume};}}
      for(const k of ['listenAwake','listenBackground'])if(has(p,k)){if(typeof p[k]!=='boolean')fail('Ajuste de reproducción no válido.');c[k]=p[k];}
      if(has(p,'playerView')){if(!['staff','roll'].includes(p.playerView))fail('Vista de reproducción no válida.');c.playerView=p.playerView;}
      for(const field of ['ensembleMix','playerMix'])if(has(p,field)){
        const v=p[field],validKey=k=>typeof k==='string'&&k.length>0&&k.length<=512&&!['__proto__','constructor','prototype'].includes(k);
        if(!object(v)||Object.keys(v).length>100)fail('Mezcla de conjunto no válida.');c[field]={};
        for(const [id,rows] of Object.entries(v)){if(!validKey(id)||!object(rows)||Object.keys(rows).length>128)fail('Mezcla de conjunto no válida.');c[field][id]={};
          for(const [track,x] of Object.entries(rows)){if(!validKey(track)||!object(x)||!Number.isInteger(x.volume)||!num(x.volume,0,100)||typeof x.mute!=='boolean'||typeof x.solo!=='boolean')fail('Pista de mezcla no válida.');c[field][id][track]={volume:x.volume,mute:x.mute,solo:x.solo};}}
      }
      if(has(p,'accompaniment')) {if(typeof p.accompaniment!=='boolean')fail('Acompañamiento no válido.');c.accompaniment=p.accompaniment;}
      if(has(p,'expressiveAccompaniment')){if(typeof p.expressiveAccompaniment!=='boolean')fail('Acompañamiento expresivo no válido.');c.expressiveAccompaniment=p.expressiveAccompaniment;}
      if(has(p,'pianoSoundBank')){if(inst!=='piano'||!['msbasic','salamander','salamander-alta','salamander-completa','fluidr3'].includes(p.pianoSoundBank))fail('Banco de piano no válido.');c.pianoSoundBank=p.pianoSoundBank;}
      if(has(p,'playerExpressive')){if(typeof p.playerExpressive!=='boolean')fail('Interpretación expresiva no válida.');c.playerExpressive=p.playerExpressive;}
      if(has(p,'cascadeVerticalZoom')){if(inst!=='piano'||!Number.isInteger(p.cascadeVerticalZoom)||!num(p.cascadeVerticalZoom,60,150))fail('Zoom de barras no válido.');c.cascadeVerticalZoom=p.cascadeVerticalZoom;}
      if(has(p,'scoreRespectLayout')){if(typeof p.scoreRespectLayout!=='boolean')fail('Maquetación de partitura no válida.');c.scoreRespectLayout=p.scoreRespectLayout;}
      if(has(p,'scoreSystemCount')){if(!Number.isInteger(p.scoreSystemCount)||!num(p.scoreSystemCount,0,8))fail('Distribución de sistemas no válida.');c.scoreSystemCount=p.scoreSystemCount;}
      if(has(p,'scoreZoom')){if(!Number.isInteger(p.scoreZoom)||!num(p.scoreZoom,0,100))fail('Zoom de partitura no válido.');c.scoreZoom=p.scoreZoom;}
      if(has(p,'touchKeyCalibration')){if(inst!=='piano'||!Number.isInteger(p.touchKeyCalibration)||!(p.touchKeyCalibration===0||num(p.touchKeyCalibration,40,180)))fail('Calibración táctil no válida.');c.touchKeyCalibration=p.touchKeyCalibration;}
      if(has(p,'pianoHeightPercent')){if(inst!=='piano'||!Number.isInteger(p.pianoHeightPercent)||!num(p.pianoHeightPercent,22,56))fail('Altura de teclado no válida.');c.pianoHeightPercent=p.pianoHeightPercent;}
      if(has(p,'pianoManualHeightPercent')){if(inst!=='piano'||!Number.isInteger(p.pianoManualHeightPercent)||!num(p.pianoManualHeightPercent,22,66))fail('Altura manual no válida.');c.pianoManualHeightPercent=p.pianoManualHeightPercent;}
      if(has(p,'pianoManualPan')){if(inst!=='piano'||!Number.isInteger(p.pianoManualPan)||!num(p.pianoManualPan,0,1000))fail('Posición manual no válida.');c.pianoManualPan=p.pianoManualPan;}
      if(has(p,'pianoRange')) {const r=p.pianoRange;if(inst!=='piano'||!object(r)||typeof r.auto!=='boolean'||!Number.isInteger(r.octaves)||!num(r.octaves,1,7)) fail('Registro de piano no válido.');c.pianoRange={auto:r.auto,octaves:r.octaves};}
      if(has(p,'timingDifficulty')){if(!['flexible','balanced','expert'].includes(p.timingDifficulty))fail('Exigencia rítmica no válida.');c.timingDifficulty=p.timingDifficulty;}
      if(has(p,'micAdaptive')) {if(typeof p.micAdaptive!=='boolean')fail('Ajuste automático de micrófono no válido.');c.micAdaptive=p.micAdaptive;}
      if(has(p,'micSensitivity')) {if(!Number.isInteger(p.micSensitivity)||!num(p.micSensitivity,0,150)) fail('Sensibilidad de micrófono no válida.');c.micSensitivity=p.micSensitivity;}
      if(has(p,'micLatencyMs')){if(!Number.isInteger(p.micLatencyMs)||!num(p.micLatencyMs,-250,250))fail('Corrección de desfase del micrófono no válida.');c.micLatencyMs=p.micLatencyMs;}
      if(has(p,'pianoMicMode')){if(inst!=='piano'||!['auto','normal'].includes(p.pianoMicMode))fail('Modo de micrófono no válido.');c.pianoMicMode=p.pianoMicMode;}
      if(has(p,'libraryView')){if(!['cards','list'].includes(p.libraryView))fail('Vista de repertorio no válida.');c.libraryView=p.libraryView;}
      for(const field of ['libraryFilters','arcadeLibraryFilters'])if(has(p,field)){
        const f=p[field];
        if(!object(f)||!['all','folders','books','favorites','recent'].includes(f.collection)||!(f.folder===null||(['folders','books'].includes(f.collection)&&id(f.folder)))||!['all','Muy fácil','Fácil','Intermedio','Intermedia','Difícil','Experta'].includes(f.difficulty)||f.duration!==undefined&&!['all','Corta','Media','Larga'].includes(f.duration)||!['default','title','composer','style','film','game','type',...(field==='arcadeLibraryFilters'?['recent']:[])].includes(f.sort)||typeof f.scope!=='boolean')fail('Filtros de repertorio no válidos.');
        c[field]={collection:f.collection,folder:f.folder,difficulty:f.difficulty==='Intermedio'?'Intermedia':f.difficulty,...(f.duration!==undefined?{duration:f.duration}:{}),sort:f.sort,scope:f.scope};
      }
      for(const field of ['libraryFavorites','libraryRecents','arcadeRecents'])if(has(p,field)){
        if(!Array.isArray(p[field])||p[field].length>500||!p[field].every(id))fail('Selección de repertorio no válida.');
        c[field]=[...new Set(p[field])].slice(0,field==='libraryFavorites'?500:30);
      }
      if(has(p,'windView')){if(!['flute','recorder','ocarina','clarinet','alto-sax','tenor-sax','oboe','trumpet','trombone','french-horn','tuba'].includes(inst)||!['staff','windbars','windmix'].includes(p.windView))fail('Vista de viento no válida.');c.windView=p.windView;}
      if(has(p,'view')) {if(!['staff','roll'].includes(p.view)) fail('Vista no válida.');c.view=p.view;}
      if(has(p,'input')) {if(!inputs.includes(p.input)||(inst!=='piano'&&p.input==='midi')) fail('Entrada no válida.');c.input=p.input;}
      out[inst]=c;
    }
    return out;
  }
  function sanitize(profile,data,instruments,importing){
    const allowed=allowInstruments(instruments,importing), p=cleanProfile(profile,allowed);
    if(!object(data)) fail('Datos del perfil no válidos.');
    const d={};
    for(const kind of ['scores','attempts','expression']){
      if(!Array.isArray(data[kind])) fail('Falta una lista de resultados.');
      if(data[kind].length>ROW_LIMIT) throw new RangeError('Demasiados resultados.');
      d[kind]=[];
      for(const row of data[kind]){
        if(!importing&&(!object(row)||!has(row,'profileId')||row.profileId!==p.id)) continue;
        d[kind].push(cleanRow(row,kind,p.id,allowed));
      }
    }
    if(has(data,'prefs')) d.prefs=cleanPrefs(data.prefs,allowed);
    return {format:FORMAT,version:VERSION,profile:p,data:d};
  }
  function checkSize(json){
    if(json.length>MAX_BYTES||new TextEncoder().encode(json).length>MAX_BYTES) throw new RangeError('La copia supera 12 MiB.');
  }
  function make(profile,data,instruments){
    const v=sanitize(profile,data,instruments,false);
    checkSize(JSON.stringify(v));
    return v;
  }
  function parse(json,instruments){
    if(typeof json!=='string') fail('La copia debe ser texto JSON.');
    checkSize(json);
    let depth=0,quoted=false,escaped=false;
    for(const c of json){
      if(quoted){
        if(escaped) escaped=false;
        else if(c==='\\') escaped=true;
        else if(c==='"') quoted=false;
      }else if(c==='"') quoted=true;
      else if(c==='{'||c==='['){if(++depth>8) fail('La copia contiene datos demasiado anidados.');}
      else if(c==='}'||c===']') depth--;
    }
    let raw;
    try{raw=JSON.parse(json,(k,v)=>{if(['__proto__','constructor','prototype'].includes(k)) fail();return v;});}catch{fail();}
    if(!object(raw)||raw.format!==FORMAT||raw.version!==VERSION) fail('Tipo o versión de copia no compatible.');
    return sanitize(raw.profile,raw.data,instruments,true);
  }
  const api=Object.freeze({make,parse,MAX_BYTES,ROW_LIMIT});
  if(root) root.PracticaBackup=api;
  if(typeof module==='object'&&module.exports) module.exports=api;
})(typeof window==='object'?window:null);
