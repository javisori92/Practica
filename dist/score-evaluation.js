/* Pulso: evaluación local de alturas, figuras y pulso. Todas las horas van en segundos. */
(function (root) {
  'use strict';
  const EPS = 1e-8;
  const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
  const pct = v => Math.round(clamp(v) * 100);
  const number = (v, fallback) => typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  const midiOK = v => Number.isInteger(v) && v >= 0 && v <= 127;
  const order = (a, b) => a.time - b.time || a.midi - b.midi || a.index - b.index;
  const sortedNotes = (notes, shift) => (Array.isArray(notes) ? notes : [])
    .map((n, index) => n && ({
      index, midi: n.midi, group: n.group, expr:n.expr, voiceKey:n.voiceKey,durationEvidence:n.durationEvidence, cents:n.cents,voiceAttemptMiss:n.voiceAttemptMiss===true,touchLong:n.touchLong===true,notesChordAccepted:n.notesChordAccepted===true,notesChordReleased:n.notesChordReleased===true,
      time: number(n.time, NaN) - shift,
      duration: typeof n.duration === 'number' && Number.isFinite(n.duration) && n.duration >= 0 ? n.duration : null
    }))
    .filter(n => n && midiOK(n.midi) && Number.isFinite(n.time))
    .sort(order);
  const groupsByMidi = notes => {
    const groups = new Map();
    for (const note of notes) {
      if (!groups.has(note.midi)) groups.set(note.midi, []);
      groups.get(note.midi).push(note);
    }
    return groups;
  };
  function lowerBound(list, value) {
    let lo = 0, hi = list.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (list[mid].time < value) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }
  function gradedError(error, tolerance, cutoff) {
    return 1 - clamp((Math.abs(error) - tolerance) / Math.max(0.001, cutoff - tolerance));
  }
  // Written context comes from the score, not from guessed acoustic phrasing.
  // Match consecutive attacks in the same written voice; never infer a slur
  // between unrelated voices in a chord. Repeated pitches still need reattack.
  function followingNotes(notes){
    const nextPitch=new Map(),nextVoice=new Map(),byIndex=new Map();
    const groups=groupNotes(notes,0);
    for(let i=groups.length-1;i>=0;i--){
      const g=groups[i],nextGroup=groups[i+1];
      for(const e of g.notes){
        const repeated=nextPitch.get(e.midi);
        const following=e.voiceKey!==undefined?nextVoice.get(e.voiceKey):
          g.notes.length===1&&nextGroup?.notes.length===1?nextGroup.notes[0]:null;
        const contiguous=n=>n&&e.duration>EPS&&Math.abs(n.time-e.time-e.duration)<.012;
        byIndex.set(e.index,{repeated:contiguous(repeated)?repeated:null,legato:contiguous(following)?following:null});
      }
      const voices=new Map();
      for(const e of g.notes){nextPitch.set(e.midi,e);if(e.voiceKey!==undefined){const a=voices.get(e.voiceKey)||[];a.push(e);voices.set(e.voiceKey,a)}}
      for(const [key,a] of voices)nextVoice.set(key,a.length===1?a[0]:null);
    }
    return byIndex;
  }
  function lengthFit(e,a,beatSeconds,{following,repeated,match,mode,detail,difficulty='balanced',strictDuration=false}={}){
    if(!(e.duration>EPS)||a.duration===null||mode==='mic'&&a.durationEvidence==='unknown'){
      if(detail&&mode==='mic'&&e.duration>EPS)detail.durationUnavailable=true;
      return null;
    }
    if(detail&&mode==='mic')detail.durationEstimated=true;
    if(detail&&a.durationEvidence==='held-at-end')detail.durationLowerBound=true;
    const ex=e.expr||{},mic=mode==='mic',piano=mic&&a.durationEvidence==='acoustic-piano',scale=timingScale(difficulty),slack=difficulty==='flexible'?.055:difficulty==='expert'?-.035:0;
    const f=following&&match?.get(following.index),r=repeated&&match?.get(repeated.index);
    const gapTo=x=>x?x.time-a.time-a.duration:null;
    const gap=gapTo(f),repGap=gapTo(r);
    const range=(value,lo,hi,soft)=>1-clamp(Math.max(0,lo-value,value-hi)/soft);
    const keyboardPractice=!strictDuration&&(mode==='touch'||mode==='midi'),arcade=keyboardPractice&&mode==='touch';
    let kind=null,fit;
    // A real key attack/release is sufficient for a short staccato in the
    // piano practice modes. Keep the written upper bound and never waive
    // timing errors. Acoustic wind/expression retain the original ranges.
    if(ex.staccato&&!ex.tied){
      kind=ex.staccatissimo?'staccatissimo':'staccato';
      const ratio=a.duration/e.duration,upper=(ex.staccatissimo?.43:.70)+slack;
      fit=range(ratio,keyboardPractice?0:(ex.staccatissimo?.10:.23)-slack,upper,.30);
      if(keyboardPractice&&ratio>upper+EPS)fit=Math.min(.74,fit);
    }else if(ex.legato&&!ex.tied&&f&&gap!==null){
      kind='legato';const same=following.midi===e.midi;
      // Allow the small natural gap of a finger repositioning on a touch
      // surface or a physical MIDI keyboard, scaled for tempo and difficulty.
      const tolerance=arcade?(difficulty==='flexible'?null:Math.min(difficulty==='expert'?.060:.100,e.duration*(difficulty==='expert'?.25:.48))):(keyboardPractice?Math.min(.025,e.duration*.30):same?(mic?.052:.025):Math.max(mic?.052:.035,Math.min(.06,e.duration*.12)))*scale;
      const overlap=same?-.005:-Math.max(.055,e.duration*.18);
      if(arcade&&tolerance===null){
        // Easy touch: reward the attack and normal duration floor, not the
        // physical finger transition. The following attack is still graded.
        const ratio=a.duration/e.duration;
        fit=ratio+EPS>=.25?gradedError(Math.max(0,a.duration-e.duration),.09,Math.max(.15,e.duration*.73)):Math.min(.74,Math.max(0,ratio/.25*.74));
        if(detail){detail.durationMinimumPercent=25;detail.durationMinimumMet=ratio+EPS>=.25;}
      }else{
        fit=range(gap,overlap,tolerance,Math.max(.10,e.duration*.32));
        if(keyboardPractice&&(gap<overlap-EPS||gap>tolerance+EPS))fit=Math.min(.74,fit);
        if(arcade){const minimum=difficulty==='expert'?.75:.50,ratio=a.duration/e.duration; if(ratio+EPS<minimum)fit=Math.min(fit,.74,ratio/minimum*.74);if(detail){detail.durationMinimumPercent=minimum*100;detail.durationMinimumMet=ratio+EPS>=minimum;}}
      }
      if(detail){detail.connectionMs=Math.round(gap*1000);if(keyboardPractice&&tolerance!==null)detail.connectionToleranceMs=Math.round(tolerance*1000);if(same)detail.repeated=true}

    }else if(ex.tenuto&&!ex.tied){
      kind='tenuto';fit=range(a.duration/e.duration,.85-slack,1.15+slack,.38);
    }else{
      // A repeated key/pitch is a distinct onset, not a tie: allow 25 ms
      // for release and reattack. This never changes the onset/pulse score.
      const grace=r&&repeated?.midi===e.midi ? .025 : 0;
      // Acoustic offset is not the physical piano-key release. Use wider
      // tolerances for measured sound duration; a censored offset is omitted.
      const good=(mic?Math.max(piano?.080:.050,Math.min(piano?.22:.14,e.duration*(piano?.28:.20))):Math.max(.027,Math.min(.09,e.duration*.16)))*scale;
      const cutoff=Math.max(good+.04,e.duration*.73,beatSeconds*.19);
      const shortfall=e.duration-a.duration;
      const lenError=shortfall>0?Math.max(0,shortfall-grace):shortfall;
      // Ordinary piano notes: the full-credit duration floor is one
      // quarter, half or three quarters, independently of attack accuracy.
      // An early release below the selected floor is never green.
      // Ties, unresolved legato, strict expression and microphone keep the
      // earlier stricter duration requirement.
      if(keyboardPractice&&!ex.tied&&(!ex.legato||arcade)){
        const ratio=a.duration/e.duration,minimum=difficulty==='flexible'?.25:difficulty==='expert'?.75:.50;
        const margin=arcade&&e.touchLong&&a.durationEvidence!=='held-at-end'?Math.min(.04,.10*e.duration):0,minimumMet=a.duration+margin+EPS>=e.duration*minimum;
        fit=!minimumMet?Math.min(.74,Math.max(0,ratio/minimum*.74)):shortfall>0?1:gradedError(lenError,good,cutoff);
        if(detail){detail.durationMinimumPercent=Math.round(minimum*100);detail.durationMinimumMet=minimumMet;if(margin)detail.durationReleaseMarginMs=Math.round(margin*1000);}
      }else fit=gradedError(lenError,good,cutoff);
      if(a.durationEvidence==='held-at-end'&&detail)detail.durationLowerBound=true;
      if(repGap!==null&&detail){detail.connectionMs=Math.round(repGap*1000);detail.repeated=true}
    }
    if(kind&&detail){detail.articulation=kind;detail.articulationScore=Math.round(fit*100)}
    return fit;
  }
  function articulationScore(details){
    const xs=details.filter(d=>Number.isFinite(d.articulationScore));
    return xs.length?Math.round(xs.reduce((n,d)=>n+d.articulationScore,0)/xs.length):null;
  }
  // Weighted monotone sequence alignment per pitch. Track sequences with a
  // Fenwick maximum, without a quadratic matrix. Each performance note and
  // score note can be used once; different pitches can be reordered in chords.
  function alignPitch(written, played, limits, beatSeconds, matches, used) {
    if (!written.length || !played.length) return;
    const max = Array(played.length + 1).fill(null);
    // Every candidate is already inside an accepted local timing window.
    // Maximize one-to-one valid attacks first, then prefer precise timing;
    // otherwise a central attack can incorrectly outweigh two accepted ones.
    const better = (x,y) => x&&(!y||x.count>y.count||x.count===y.count&&x.weight>y.weight+EPS);
    function bestBefore(index) {
      let best = null;
      for (let j = index; j > 0; j -= j & -j) if (better(max[j], best)) best = max[j];
      return best;
    }
    function update(index, node) {
      for (let j = index; j < max.length; j += j & -j) if (better(node, max[j])) max[j] = node;
    }
    for (let i = 0; i < written.length; i++) {
      const e = written[i],{good,window}=limits.get(e.index);
      const first = lowerBound(played, e.time - window);
      const last = lowerBound(played, e.time + window + EPS);
      // A low floor gives honest amateur performances partial credit. At
      // very high density, keep nearby candidates while bounding work.
      const centre = lowerBound(played, e.time);
      const stride = 24;
      const staged = [];
      for (let j = Math.max(first, centre - stride); j < Math.min(last, centre + stride); j++) {
        const a = played[j], prev = bestBefore(j);
        const timing = gradedError(a.time - e.time, good, window);
        const len = lengthFit(e, a, beatSeconds,{strictDuration:true}) ?? 0.5;
        staged.push([j + 1, {
          e, a, prev,
          count: (prev ? prev.count : 0) + 1,
          weight: (prev ? prev.weight : 0) + 0.46 + 0.50 * timing + 0.04 * len
        }]);
      }
      // Delay updates until every candidate for this score note is compared.
      for (const [j, node] of staged) update(j, node);
    }
    for (let node = bestBefore(played.length); node; node = node.prev) {
      matches.set(node.e.index, node.a);
      used.add(node.a.index);
    }
  }
  function nearestWrongs(eNotes, aNotes, matches, used, limits) {
    const wrong = new Map(), remaining = aNotes.filter(a => !used.has(a.index));
    const known=groupsByMidi(eNotes.filter(e=>matches.has(e.index)));
    // A repeat of an already matched pitch near its written attack is an
    // extra; do not mislabel an independent missing chord tone as wrong.
    const eligible=remaining.filter(a=>{
      const list=known.get(a.midi)||[],maxWindow=.65;
      const lo=lowerBound(list,a.time-maxWindow),hi=lowerBound(list,a.time+maxWindow+EPS);
      for(let j=lo;j<hi;j++){const e=list[j],limit=limits.get(e.index);if(Math.abs(a.time-e.time)<=Math.min(limit.window,limit.good*1.8))return false}
      return true;
    });
    const pairs = [];
    for (const e of eNotes) {
      if (matches.has(e.index)) continue;
      const {good,window:outer}=limits.get(e.index),window=Math.min(outer,good*1.8);
      const first = lowerBound(eligible, e.time - window);
      const last = lowerBound(eligible, e.time + window + EPS);
      const centre = lowerBound(eligible, e.time);
      for (let j = Math.max(first, centre - 16); j < Math.min(last, centre + 16); j++) {
        const a = eligible[j];
        if (e.midi !== a.midi) pairs.push({e, a, delta: Math.abs(e.time - a.time)});
      }
    }
    pairs.sort((a, b) => a.delta - b.delta || a.e.index - b.e.index || a.a.index - b.a.index);
    const wrongUsed = new Set();
    for (const p of pairs) {
      if (wrong.has(p.e.index) || wrongUsed.has(p.a.index)) continue;
      wrong.set(p.e.index, p.a);
      wrongUsed.add(p.a.index);
    }
    return wrong;
  }
  function median(xs) {
    xs.sort((a, b) => a - b);
    const middle = Math.floor(xs.length / 2);
    return xs.length % 2 ? xs[middle] : (xs[middle - 1] + xs[middle]) / 2;
  }
  function groupNotes(notes, tolerance) {
    const groups = [];
    for (const n of notes) {
      let g = groups.at(-1);
      if (!g || n.time - g.time > tolerance + EPS || g.notes.some(e => e.midi === n.midi)) {
        groups.push(g = {time:n.time, notes:[]});
      }
      g.notes.push(n);
    }
    return groups;
  }
  function countCommon(w, p) {
    let count = 0;
    for (const n of w.notes) if (p.notes.some(a => a.midi === n.midi)) count++;
    return count;
  }
  // Weighted LCS of onset groups: a chord may be played in any key order,
  // but pitches cannot be taken from reversed melodic onsets.
  function sequenceGroups(expected, actual) {
    const n = expected.length, m = actual.length;
    const matches = [];
    if (!n || !m) return matches;
    if (n * m > 4_000_000) {
      // Large scores: small forward look-ahead limits memory while respecting
      // onset order. Normal educational excerpts use the exact alignment.
      let j = 0;
      for (let i = 0; i < n && j < m; i++) {
        const end = Math.min(m, j + 32);
        let k = j;
        while (k < end && !countCommon(expected[i], actual[k])) k++;
        if (k < end) { matches.push([i,k]); j = k + 1; }
      }
      return matches;
    }
    const trace = new Uint8Array((n + 1) * (m + 1));
    let before = new Float64Array(m + 1), row = new Float64Array(m + 1);
    for (let i = 1; i <= n; i++) {
      row[0] = 0;
      for (let j = 1; j <= m; j++) {
        const common = countCommon(expected[i-1], actual[j-1]);
        // Low fractional penalty favors direct alignment for repeated notes.
        const cost = Math.abs(i / n - j / m) * 0.00001;
        const diag = before[j-1] + common - cost;
        const k = i * (m + 1) + j;
        if (common && diag >= before[j] - EPS && diag >= row[j-1] - EPS) {
          row[j] = diag; trace[k] = 3;
        } else if (before[j] >= row[j-1]) { row[j] = before[j]; trace[k] = 1; }
        else { row[j] = row[j-1]; trace[k] = 2; }
      }
      [before, row] = [row, before];
    }
    let i = n, j = m;
    while (i > 0 && j > 0) {
      const t = trace[i * (m + 1) + j];
      if (t === 3) { matches.push([--i,--j]); }
      else if (t === 1) i--;
      else j--;
    }
    return matches.reverse();
  }
  function gradeFree(eNotes, aNotes, details, beat, level, mic, tactile=false,fixedTempo=false,difficulty='balanced',strictDuration=false,intonation=false,recoverLate=false) {
    const eGroups = groupNotes(eNotes, 0), eCount = eNotes.length, aCount = aNotes.length;
    const byIndex = new Map(details.map(d => [d.index, d]));
    const tagged = aCount > 0 && aNotes.some(a => Number.isInteger(a.group) && a.group >= 0);
    const mode=mic?'mic':tactile?'touch':'midi',limits=level==='rhythm'&&fixedTempo&&!tagged?localTimingLimits(eNotes,mode,beat,difficulty):null;
    let aligned,timedAlignment=null,recovered=new Map();
    if (tagged) {
      const aGroups = new Map();
      for (const a of aNotes) {
        if (!Number.isInteger(a.group) || a.group < 0 || a.group >= eGroups.length) continue;
        if (!aGroups.has(a.group)) aGroups.set(a.group, {time:a.time,notes:[]});
        aGroups.get(a.group).notes.push(a);
      }
      aligned = eGroups.map((e, i) => [e, aGroups.get(i) ?? {notes:[]}]);
    } else if(limits){
      // The fixed-tempo exercise has a real score clock. An unconstrained
      // sequence/LCS would accept a correct melody minutes out of place,
      // or fuse two adjacent written attacks into one player's chord.
      timedAlignment=alignTimed(eNotes,aNotes,mode,beat,limits);
      if(recoverLate&&!strictDuration)recovered=recoverLateDurations(eNotes,aNotes,timedAlignment,mode);
      const {matches,wrong}=timedAlignment;
      aligned=eGroups.map(e=>[e,{notes:e.notes.flatMap(n=>{
        const a=matches.get(n.index)||wrong.get(n.index);return a?[a]:[];
      })}]);
    } else {
      const hasChords = eGroups.some(e => e.notes.length > 1);
      const aGroups = groupNotes(aNotes, hasChords ? (mic ? 0.075 : 0.060) : 0);
      const matchedGroups = sequenceGroups(eGroups, aGroups);
      aligned = [];
      let ei = 0, ai = 0;
      // Preserve label granularity: unmatched runs between valid alignments
      // distinguish wrong attempts from silent omissions where possible.
      for (const [i,j] of [...matchedGroups, [eGroups.length, aGroups.length]]) {
        while (ei < i) aligned.push([eGroups[ei++], ai < j ? aGroups[ai++] : {notes:[]}]);
        if (i < eGroups.length) aligned.push([eGroups[i], aGroups[j]]);
        ei = i + 1; ai = j + 1;
      }
    }
    let matched = 0;
    const groupResults = [];
    for (const [e, a] of aligned) {
      const used = new Set(), pairs = [];
      for (const note of e.notes) {
        const input = timedAlignment?timedAlignment.matches.get(note.index):a.notes.find(p => p.midi === note.midi && !used.has(p.index));
        if (input) {
          used.add(input.index); pairs.push([note,input]); matched++;
          byIndex.get(note.index).status = 'hit';
          if(intonation&&Number.isFinite(input.cents))byIndex.get(note.index).cents=input.cents;
        }
      }
      // A repeated correct key after an already-matched chord tone is an extra,
      // not a failure of another expected note unless the pitch is actually wrong.
      const wrongs = a.notes.filter(p => !used.has(p.index) && !e.notes.some(n => n.midi === p.midi));
      for (const n of e.notes) if (!pairs.some(([w]) => w.index === n.index) && (timedAlignment?timedAlignment.wrong.has(n.index):wrongs.length)) {
        byIndex.get(n.index).status = 'wrong';
        wrongs.shift();
      }
      if (pairs.length) groupResults.push({time:e.time, actual:median(pairs.map(([,p])=>p.time)), pairs});
    }
    const missed = eCount - matched, extra = aCount - matched - recovered.size;
    const p = eCount + aCount ? 2 * matched / (eCount + aCount) : 0;
    let r = null;
    if (level === 'rhythm') {
      let prev = null;
      const ratios = [];
      for (const g of groupResults) {
        if (prev) {
          const refGap = g.time - prev.time, actualGap = g.actual - prev.actual;
          if (refGap > EPS && actualGap > EPS) ratios.push(actualGap / refGap);
        }
        prev = g;
      }
      if (ratios.length||fixedTempo&&(matched||recovered.size)) {
        const following=followingNotes(eNotes),match=new Map(groupResults.flatMap(g=>g.pairs.map(([e,a])=>[e.index,a])));
        const speed = fixedTempo?1:clamp(median(ratios), 0.2, 5);
        let points = 0,unmeasurable=0;
        for(const e of eNotes){const r=recovered.get(e.index);if(r){recoveryDetail(byIndex.get(e.index),e,r,mode,false);points+=.62*r.fit;}}
        prev = null;
        for (const g of groupResults) {
          const gap = prev ? (g.time - prev.time) * speed : null;
          const relative = prev ? (g.actual - prev.actual) - gap : null;
          const good = gap === null ? 0 : rhythmGood(mic?'mic':tactile?'touch':'midi',gap,difficulty);
          const intervalFit = relative === null ? null : gradedError(relative, good, Math.max(good+0.03,gap*0.52));
          for (const [e,a] of g.pairs) {
            const d = byIndex.get(e.index);
            const refDuration = e.duration === null ? null : e.duration * speed;
            const cx=following.get(e.index)||{};
            const len=lengthFit({...e,duration:refDuration},a,beat*speed,{following:cx.legato,repeated:cx.repeated,match,mode:mic?'mic':tactile?'touch':'midi',detail:d,difficulty,strictDuration});
            if(len!==null)d.durationScore=Math.round(len*100);
            if (refDuration > EPS && len!==null) d.durationPercent = Math.round(a.duration / refDuration * 100);
            if (relative !== null) {
              if(limits)d.toleranceMs=Math.round(good*1000);
              d.elapsedMs = Math.round(relative * 1000);
              if (relative < -good) d.status = 'early';
              if (relative > good) d.status = 'late';
            }
            let effective=intervalFit,firstCoord=1;
            if(limits&&g.pairs.length>1){
              const delta=a.time-g.actual,coord=chordTiming(mode,limits.get(e.index),delta,difficulty);
              d.coordinationMs=Math.round(delta*1000);d.chordTimingScore=Math.round(coord.fit*100);
              if(Math.abs(delta)>coord.good+EPS&&d.status==='hit')d.status=delta<0?'early':'late';
              if(effective===null)firstCoord=coord.fit;else effective=Math.min(effective,coord.fit);
            }
            if(mic&&len===null){
              if(effective===null){unmeasurable++;continue}
              points+=effective*firstCoord;
            }else points += (len === null ? (effective ?? 0) * 0.70 :
              effective === null ? len : 0.62*len + 0.38*effective)*firstCoord;
          }
          prev = g;
        }
        r = eCount>unmeasurable?(points / (eCount-unmeasurable)) * (eCount / (eCount + 0.25*extra)):null;
      } else if (!matched) r = 0;
      // A single detected onset cannot establish the reference tempo.
    }
    // A correction is a visual annotation independent of the rhythm score.
    // Tagged attacks identify the same written target that waited for the player.
    if(level==='rhythm'&&tagged){
      const retries=details.map(d=>({index:d.index,status:'miss'}));
      gradeFirstTry(eNotes,aNotes,retries);
      for(const d of retries)if(d.corrected)byIndex.get(d.index).corrected=true;
    }
    return {total:pct(r === null ? p : 0.57 * p + 0.43 * r),
      pitch:pct(p), rhythm:r === null ? null : pct(r), pulse:null,
      matched, missed, extra, details,articulation:articulationScore(details)};
  }
  // Note-only chords are accepted on concurrent physical/model-held pitches
  // of the current written onset, not a list of attacks accumulated over time.
  function heldChord(notes,held,group){
    const expected=new Set(notes.map(n=>n.midi)),pitches=new Set(),events=[];
    for(const ev of held.values())if(ev.group===group&&expected.has(ev.midi)){pitches.add(ev.midi);events.push(ev);}
    return {pitches,events,complete:expected.size>0&&pitches.size===expected.size};
  }
  function gradeFirstTry(eNotes, aNotes, details, polyphonic=false, simultaneous=false) {
    const expected=groupNotes(eNotes,0), played=Array.from({length:expected.length},()=>[]);
    for (const a of aNotes) if(Number.isInteger(a.group)&&played[a.group])played[a.group].push(a);
    const byIndex=new Map(details.map(d=>[d.index,d]));
    let correct=0, wrong=0, omitted=0, extra=0;
    for(const [i,g] of expected.entries()){
      const accepted=new Set(), failed=new Set(), written=new Map(g.notes.map(e=>[e.midi,e]));const chord=simultaneous&&written.size>1;
      const attacks=played[i].sort((a,b)=>a.time-b.time||a.index-b.index);
      for(const a of attacks){
        if(accepted.size===written.size&&!polyphonic)break;
        if(a.voiceAttemptMiss){const target=g.notes.find(n=>!accepted.has(n.midi));if(target)failed.add(target.midi);if(!written.has(a.midi))extra++;continue;}
        if(written.has(a.midi)){if(chord&&a.notesChordReleased)failed.add(a.midi);if(!chord||a.notesChordAccepted)accepted.add(a.midi);continue;}
        extra++;
        // In a chord, assign a foreign pitch to the closest still-pending tone.
        // Repeated slips on the same target do not add another scored error.
        let target=null;
        for(const n of g.notes)if(!accepted.has(n.midi)&&
          (target===null||Math.abs(n.midi-a.midi)<Math.abs(target.midi-a.midi)))target=n;
        if(!target&&polyphonic)for(const n of g.notes)if(!target||Math.abs(n.midi-a.midi)<Math.abs(target.midi-a.midi))target=n;
        if(target)failed.add(target.midi);
      }
      for(const e of g.notes){
        const d=byIndex.get(e.index);
        if(failed.has(e.midi)){
          d.status='wrong'; d.corrected=accepted.has(e.midi); wrong++;
        }else if(accepted.has(e.midi)){d.status='hit';correct++;}
        else omitted++;
      }
    }
    const total=eNotes.length?Math.min(wrong+omitted?99:100,pct(correct/eNotes.length)):0;
    return {total,pitch:total,rhythm:null,pulse:null,matched:correct,missed:wrong+omitted,
      extra,notesResult:{correct,wrong,omitted},details};
  }
  // Shared pulse/rhythm tolerances: the provisional markers use the same
  // criteria as the finished score. All timestamps are in the audible clock.
  function timingScale(difficulty){return difficulty==='flexible'?1.30:difficulty==='expert'?.72:1}
  function timingSpacing(difficulty){return difficulty==='flexible'?.36:difficulty==='expert'?.24:.30}
  function pulseWindows(mode,beat,difficulty='balanced'){
    const mic=mode==='mic';
    const good=(Math.max(mic?0.078:0.048,Math.min(0.12,beat*(mic?0.15:0.105)))+(mode==='touch'?.020:0))*timingScale(difficulty);
    return {good,window:Math.max(good+0.07,Math.min(0.65,beat*(mic?0.62:0.58)))};
  }
  function inputResolution(mode){return mode==='mic'?.052:mode==='touch'?.035:.024}
  function localTimingLimits(notes,mode,beat,difficulty='balanced'){
    const base=pulseWindows(mode,beat,difficulty),groups=groupNotes(notes,0),floor=inputResolution(mode)*timingScale(difficulty),map=new Map();
    for(let i=0;i<groups.length;i++){
      const g=groups[i],previous=i?g.time-groups[i-1].time:Infinity,next=i+1<groups.length?groups[i+1].time-g.time:Infinity;
      const gap=Math.min(previous,next),good=Math.min(base.good,Math.max(floor,gap*timingSpacing(difficulty)));
      const window=Math.min(base.window,Math.max(good+floor,gap*.65));
      for(const e of g.notes)map.set(e.index,{good,window});
    }
    return map;
  }
  function alignTimed(eNotes,aNotes,mode,beat,limits=localTimingLimits(eNotes,mode,beat)){
    const matches=new Map(),used=new Set(),inputByPitch=groupsByMidi(aNotes);
    for(const [midi,written] of groupsByMidi(eNotes))alignPitch(written,inputByPitch.get(midi)||[],limits,beat,matches,used);
    return {matches,used,wrong:nearestWrongs(eNotes,aNotes,matches,used,limits),limits};
  }
  // A missed attack can earn ONLY the sustained fraction inside its own
  // written interval. Timely attacks are assigned first, so repeated notes
  // and chords never steal an upcoming valid attack. No inferred mic length.
  function recoverable(e,a,limit,mode,next=Infinity){
    if(!(e.duration>EPS)||e.expr?.staccato&&!e.expr?.tied||e.expr?.staccatissimo&&!e.expr?.tied||
       a.time<=e.time+limit.window+EPS||a.time>=Math.min(e.time+e.duration,next)-EPS)return 0;
    if(!(a.duration>EPS)||mode==='mic'&&a.durationEvidence==='unknown')return 0;
    return clamp((Math.min(a.time+a.duration,e.time+e.duration,next)-a.time)/e.duration);
  }
  function recoverLateDurations(eNotes,aNotes,alignment,mode){
    const {matches,used,limits,wrong}=alignment,byPitch=groupsByMidi(eNotes),recovered=new Map();
    for(const a of aNotes){
      if(used.has(a.index))continue;
      const list=byPitch.get(a.midi)||[],end=lowerBound(list,a.time+EPS);
      // Only the latest written onset of this pitch can still own the
      // physical key. Earlier onsets end at that next attack.
      const j=end-1,e=list[j];if(!e||matches.has(e.index)||recovered.has(e.index))continue;
      const next=list[j+1]?.time??Infinity,fit=recoverable(e,a,limits.get(e.index),mode,next);
      if(fit<=EPS)continue;
      recovered.set(e.index,{a,fit});used.add(a.index);wrong.delete(e.index);
    }
    const recoveredInput=new Set([...recovered.values()].map(r=>r.a.index));
    for(const [index,w] of wrong)if(recoveredInput.has(w.index))wrong.delete(index);
    return recovered;
  }
  function recoveryDetail(d,e,r,mode,detailAlignment){
    d.status='late';d.recovered=true;d.elapsedMs=Math.round((r.a.time-e.time)*1000);
    d.durationScore=d.durationPercent=Math.round(r.fit*100);
    if(detailAlignment)d.actualIndex=r.a.index;
    if(mode==='mic')d.durationEstimated=true;
    if(Number.isFinite(r.a.cents))d.cents=r.a.cents;
  }
  function rhythmGood(mode,gap,difficulty='balanced'){const scale=timingScale(difficulty),base=(Math.max(mode==='mic'?.052:.036,Math.min(.13,gap*.14))+(mode==='touch'?.020:0))*scale;return Math.min(base,Math.max(inputResolution(mode)*scale,gap*timingSpacing(difficulty)))}
  function chordTiming(mode,limit,offset,difficulty='balanced'){
    // Relative to the median attack: honest simultaneity independent of an
    // overall lead/lag. Very small differences remain within device tolerance.
    const good=Math.min(limit.good,(mode==='mic'?.040:mode==='touch'?.033:.025)*timingScale(difficulty));
    const cutoff=Math.max(good+.025,Math.min(.12,limit.window));
    return {good,fit:gradedError(offset,good,cutoff)};
  }
  // Incremental live advice, not a second definitive scoring system. The
  // whole performance is still aligned by grade() after the last note.
  function createLive(expected,{level='pulse',mode='touch',beatSeconds=.6,timingDifficulty='balanced',strictDuration=false,recoverLate=false}={}){
    const beat=clamp(number(beatSeconds,.6),.12,4),{window}=pulseWindows(mode,beat,timingDifficulty);
    const eNotes=sortedNotes(expected,0),byPitch=groupsByMidi(eNotes),gs=groupNotes(eNotes,0),limits=localTimingLimits(eNotes,mode,beat,timingDifficulty);
    const deadlines=eNotes.map(e=>({e,at:e.time+limits.get(e.index).window})).sort((a,b)=>a.at-b.at);
    const groupOf=new Map(),states=new Map(),matches=new Map(),ownership=new Map(),released=new Set(),lateOwnership=new Map(),lateTargets=new Set();
    const changes=new Map(),following=followingNotes(eNotes),previousOf=new Map(),lastPitch=new Map();
    let expireIndex=0,notice=null,maxMatchedGroup=-1;
    for(const [i,g] of gs.entries())for(const e of g.notes)groupOf.set(e.index,i);
    for(const e of eNotes){
      const cx=following.get(e.index)||{};
      for(const n of [cx.legato,cx.repeated].filter(Boolean)){
        if(!previousOf.has(n.index))previousOf.set(n.index,new Set());
        previousOf.get(n.index).add(e.index);
      }
    }
    const update=(e,value,caption)=>{
      const old=states.get(e.index);
      if(!old||old.value!==value||old.caption!==caption){
        const v={index:e.index,value,caption};states.set(e.index,v);changes.set(e.index,v);notice=v;
      }
    };
    const byIndex=new Map(eNotes.map(e=>[e.index,e]));
    const onset=i=>{const a=gs[i]?.notes.flatMap(e=>matches.has(e.index)?[matches.get(e.index).time]:[])||[];return a.length?median(a):null};
    const previousGroup=i=>{for(let j=i-1;j>=0;j--)if(onset(j)!=null)return j;return -1};
    function assess(e){
      const a=matches.get(e.index);if(!a)return;
      let delta=a.time-e.time,tolerance=limits.get(e.index).good;
      if(level==='rhythm'){
        const i=groupOf.get(e.index),j=previousGroup(i);
        if(j<0)delta=0;
        else{const gap=gs[i].time-gs[j].time;delta=onset(i)-onset(j)-gap;tolerance=rhythmGood(mode,gap,timingDifficulty)}
      }
      const i=groupOf.get(e.index),chord=gs[i],spread=chord.notes.filter(n=>matches.has(n.index)).length>1?a.time-onset(i):0;
      const withinChord=Math.abs(spread)<=chordTiming(mode,limits.get(e.index),spread,timingDifficulty).good+EPS;
      const onTime=Math.abs(delta)<=tolerance+EPS&&withinChord;
      const ms=Math.round(Math.abs(delta)*1000),timing=delta<0?'Adelantada':'Retrasada';
      let value=onTime?'hit':'timing',caption=onTime?'✓ Entrada correcta':!withinChord?'≈ Desfase en acorde · '+Math.round(Math.abs(spread)*1000)+' ms':'≈ '+(level==='rhythm'?'Intervalo '+(delta<0?'corto':'largo'):timing)+' · '+ms+' ms';
      // A held note has not finished: never infer a duration from an empty
      // or zero-length placeholder left by captureOn.
      if(released.has(a)){
        const cx=following.get(e.index)||{},detail={};
        if(e.expr?.legato&&!e.expr?.tied&&cx.legato&&!matches.has(cx.legato.index)&&states.get(cx.legato.index)?.value!=='miss'&&!(mode==='touch'&&!strictDuration&&timingDifficulty==='flexible')){
          if(onTime)caption='✓ Entrada correcta · enlace pendiente';update(e,value,caption);return;
        }
        const fit=lengthFit(e,a,beat,{following:cx.legato,repeated:cx.repeated,match:matches,mode,detail,difficulty:timingDifficulty,strictDuration});
        if(fit!=null&&fit<.75){
          value='timing';const ratio=Math.round(100*a.duration/e.duration);
          caption='≈ '+(detail.articulation?'Articulación '+detail.articulation:ratio<100?'Duración corta':'Duración larga')+' · '+(detail.durationMinimumMet===false&&ratio>=detail.durationMinimumPercent?'menos del '+detail.durationMinimumPercent+'%':ratio+'%');
          if(!onTime)caption+=' · '+ms+' ms';
        }else if(onTime)caption=fit==null?'✓ Entrada correcta · final no medible':mode==='mic'?'✓ Entrada y duración acústica correctas':'✓ Nota y duración correctas';
      }
      update(e,value,caption);
    }
    function nextMatchedGroup(i){for(let j=i+1;j<=maxMatchedGroup;j++)if(onset(j)!=null)return j;return -1}
    function reassessGroup(i){if(i>=0)for(const e of gs[i].notes)assess(e)}
    function attack(a){
      if(!a||!midiOK(a.midi)||!Number.isFinite(a.time)||ownership.has(a))return;
      const list=byPitch.get(a.midi)||[],first=lowerBound(list,a.time-window),last=lowerBound(list,a.time+window+EPS);
      let e=null,dist=Infinity;
      for(let j=first;j<last;j++){
        const n=list[j],d=Math.abs(a.time-n.time);
        // Monotone same-pitch ownership: a repeated attack cannot retroactively
        // claim a previous written note after a later note has been played.
        if(n.time+EPS<(lastPitch.get(a.midi)??-Infinity)||matches.has(n.index)||d>limits.get(n.index).window+EPS||d>=dist)continue;
        e=n;dist=d;
      }
      // A late first attack may have been closer to the next repetition.
      // Reassign only if the final scorer can keep every attack in order.
      for(let j=last-1;j>=first;j--){
        const target=list[j],prior=matches.get(target.index);
        if(!prior||prior.time>a.time||target.time!==lastPitch.get(a.midi)||
           Math.abs(target.time-a.time)>limits.get(target.index).window+EPS)continue;
        if(e&&e.time>=target.time&&dist<=Math.abs(target.time-a.time))break;
        let k=j;
        while(k>0&&j-k<8&&matches.has(list[k].index))k--;
        if(matches.has(list[k].index)||lateTargets.has(list[k].index))break;
        const span=list.slice(k,j+1),played=span.slice(1).map(n=>matches.get(n.index));
        if(!played.length)break;
        const revised=new Map();
        alignPitch(span,[...played,a],limits,beat,revised,new Set());
        if(revised.size!==span.length)break;
        for(const n of span){const hit=revised.get(n.index);matches.set(n.index,hit);ownership.set(hit,n);}
        for(const n of span){
          reassessGroup(groupOf.get(n.index));
          for(const idx of previousOf.get(n.index)||[])assess(byIndex.get(idx));
        }
        e=target;break;
      }
      if(e){
        matches.set(e.index,a);ownership.set(a,e);lastPitch.set(a.midi,e.time);
        const i=groupOf.get(e.index);maxMatchedGroup=Math.max(maxMatchedGroup,i);reassessGroup(i);
        if(level==='rhythm')reassessGroup(nextMatchedGroup(i));
        for(const idx of previousOf.get(e.index)||[])assess(byIndex.get(idx));
        // Prior reassessments are useful colours, but describe the latest attack.
        notice=states.get(e.index);return;
      }
      // The note has already missed its attack window; it may still be
      // visibly corrected for its remaining duration, never marked as a hit.
      if(recoverLate&&!strictDuration){
        const end=lowerBound(list,a.time+EPS);
        const j=end-1,n=list[j],next=list[j+1]?.time??Infinity;
        if(n&&!matches.has(n.index)&&!lateTargets.has(n.index)&&n.time+EPS>=(lastPitch.get(a.midi)??-Infinity)&&recoverable(n,{...a,duration:Math.min(n.duration,1)},limits.get(n.index),mode,next)>EPS){
          ownership.set(a,n);lateOwnership.set(a,{n,next});lateTargets.add(n.index);lastPitch.set(a.midi,n.time);
          update(n,'timing','≈ Ataque tardío · recuperando duración');return;
        }
      }
      ownership.set(a,null);
      const start=lowerBound(eNotes,a.time-window),end=lowerBound(eNotes,a.time+window+EPS);
      let wrong=null,delta=Infinity;
      for(let j=start;j<end;j++){
        const n=eNotes[j],d=Math.abs(n.time-a.time);
        // A duplicate key in a chord is an extra, not a wrong pitch elsewhere.
        const limit=limits.get(n.index),radius=Math.min(limit.window,limit.good*1.8);
        if(n.midi===a.midi||matches.has(n.index)||states.get(n.index)?.value==='miss'||d>radius+EPS||d>delta)continue;
        if(!wrong||d<delta-EPS||Math.abs(n.midi-a.midi)<Math.abs(wrong.midi-a.midi)){wrong=n;delta=d}
      }
      if(wrong&&!list.some(n=>matches.has(n.index)&&Math.abs(n.time-a.time)<=Math.min(limits.get(n.index).window,limits.get(n.index).good*1.8)))update(wrong,'miss','× Nota distinta');
      else notice={index:null,value:'miss',caption:'× Nota extra'};
    }
    function release(a){
      if(!a||!(Number.isFinite(a.duration)&&a.duration>=0||mode==='mic'&&a.durationEvidence==='unknown')||released.has(a))return;
      released.add(a);const late=lateOwnership.get(a);if(late){const fit=recoverable(late.n,a,limits.get(late.n.index),mode,late.next);update(late.n,fit>EPS?'timing':'miss',fit>EPS?'≈ Duración recuperada · '+Math.round(fit*100)+'%':'× Duración no medible');return;}const e=ownership.get(a);if(e)assess(e);
    }
    function tick(time){
      if(!(time>=0))return;
      // Reserve a small delivery allowance for batched browser input and for
      // the monophonic detector. Use timestamps, not callback arrival times.
      const grace=mode==='mic'?.10:.04;
      while(expireIndex<deadlines.length&&time>deadlines[expireIndex].at+grace){
        const e=deadlines[expireIndex++].e;
        if(!matches.has(e.index)&&!states.has(e.index)){update(e,'miss','× Nota omitida');const omitted=states.get(e.index);for(const idx of previousOf.get(e.index)||[])assess(byIndex.get(idx));notice=omitted;}
      }
    }
    function drain(time){
      if(!(time>=0)||!changes.size&&!notice)return null; // suppress count-in feedback
      const batch={updates:[...changes.values()],notice};changes.clear();notice=null;return batch;
    }
    return {attack,release,tick,drain,state:index=>states.get(index)||null};
  }
  function grade(expected, actual, opts = {}) {
    opts = opts || {};
    const level = ['notes','rhythm','pulse'].includes(opts.level) ? opts.level : 'pulse';
    const mic = opts.mode === 'mic';
    const beat = clamp(number(opts.beatSeconds, 0.6), 0.12, 4);
    const shift = clamp(number(opts.latencyMs, 0), -500, 500) / 1000;
    const eNotes = sortedNotes(expected, 0), aNotes = sortedNotes(actual, shift);
    const details = eNotes.map(e => ({index:e.index, status:'miss'})).sort((a,b)=>a.index-b.index);
    const expectedCount = eNotes.length, playedCount = aNotes.length;
    if (level==='notes'&&opts.firstAttempt===true) return gradeFirstTry(eNotes,aNotes,details,opts.polyphonic===true,opts.simultaneousNotes===true);
    if (level !== 'pulse') return gradeFree(eNotes, aNotes, details, beat, level, mic, opts.mode==='touch',opts.fixedRhythm===true,opts.timingDifficulty,opts.strictDuration===true,opts.evaluateIntonation===true,opts.recoverLate===true);
    if (!expectedCount || !playedCount) {
      return {total:0, pitch:0, rhythm:0, pulse:0, matched:0, missed:expectedCount, extra:playedCount, details};
    }

    const difficulty=opts.timingDifficulty,scale=timingScale(difficulty);
    const {good}=pulseWindows(opts.mode,beat,difficulty);
    const alignment=alignTimed(eNotes,aNotes,opts.mode,beat,localTimingLimits(eNotes,opts.mode,beat,difficulty));
    const {matches,used,wrong,limits}=alignment,recovered=opts.recoverLate&&!opts.strictDuration?recoverLateDurations(eNotes,aNotes,alignment,opts.mode):new Map();

    // The median attack gives one reference onset per expected chord. Relative
    // intervals describe rhythm independently of overall lead/lag. Absolute
    // deviation from the metronome timeline is reported separately as pulse.
    const onsets = [];
    for (const e of eNotes) {
      let last = onsets.at(-1);
      if (!last || e.time - last.time > EPS) onsets.push(last = {time:e.time, notes:[], played:[]});
      last.notes.push(e);
      if (matches.has(e.index)) last.played.push(matches.get(e.index).time);
    }
    let rhythmPoints = 0, pulsePoints = 0;
    const following=followingNotes(eNotes);
    const byIndex = new Map(details.map(d => [d.index, d]));
    let prev = null;
    for (const g of onsets) {
      const actualTime = g.played.length ? median(g.played) : null;
      let intervalFit = null;
      if (prev && prev.actualTime !== null && actualTime !== null) {
        const gap = g.time - prev.time;
        const t=Math.min((Math.max(mic?0.046:0.032,Math.min(0.14,gap*.12))+(opts.mode==='touch'?.020:0))*scale,Math.max(inputResolution(opts.mode)*scale,gap*timingSpacing(difficulty)));
        intervalFit = gradedError((actualTime - prev.actualTime) - gap, t,
          Math.max(t + 0.03, Math.min(0.55, gap * 0.58 + 0.04)));
        if (actualTime < prev.actualTime - 0.012) intervalFit = 0;
      }
      for (const e of g.notes) {
        const d = byIndex.get(e.index), a = matches.get(e.index);
        if (!a) {
          const recovery=recovered.get(e.index);if(recovery){recoveryDetail(d,e,recovery,opts.mode,opts.detailAlignment);rhythmPoints+=.64*recovery.fit;continue;}
          const w = wrong.get(e.index);
          if (w) {
            d.status = 'wrong';
            d.elapsedMs = Math.round((w.time - e.time) * 1000);
          }
          continue;
        }
        const offset = a.time - e.time,{good,window}=limits.get(e.index);
        d.toleranceMs=Math.round(good*1000);
        if(opts.detailAlignment)d.actualIndex=a.index;
        d.elapsedMs = Math.round(offset * 1000);
        if(opts.evaluateIntonation&&Number.isFinite(a.cents))d.cents=a.cents;
        d.status = offset < -good - EPS ? 'early' : offset > good + EPS ? 'late' : 'hit';
        const cx=following.get(e.index)||{};
        const len=lengthFit(e,a,beat,{following:cx.legato,repeated:cx.repeated,match:matches,mode:opts.mode,detail:d,difficulty,strictDuration:opts.strictDuration===true});
        if(len!==null)d.durationScore=Math.round(len*100);
        if (e.duration > EPS && len!==null) d.durationPercent = Math.round(100 * a.duration / e.duration);
        const timing = gradedError(offset, good, window);
        pulsePoints += timing;
        // With only one onset, duration still has meaning. If note-off was
        // unavailable, retain timing evidence but do not grant full length credit.
        let effective=intervalFit,firstCoord=1;
        if(g.played.length>1){
          const delta=a.time-actualTime,coord=chordTiming(opts.mode,limits.get(e.index),delta,difficulty);
          d.coordinationMs=Math.round(delta*1000);d.chordTimingScore=Math.round(coord.fit*100);
          if(Math.abs(delta)>coord.good+EPS&&d.status==='hit')d.status=delta<0?'early':'late';
          if(effective===null)firstCoord=coord.fit;else effective=Math.min(effective,coord.fit);
        }
        rhythmPoints += (len === null ? (mic?1:0.70) * (effective ?? timing) :
          effective === null ? len : 0.64 * len + 0.36 * effective)*firstCoord;
      }
      if(actualTime!==null)prev = {time:g.time, actualTime};
    }

    const matched = matches.size, missed = expectedCount - matched;
    // A wrong pitch consumes one missing expected note and is also an input
    // that did not match; the F1 numerator counts only verified pitches.
    const extra = playedCount - matched - recovered.size;
    const pitch = (2 * matched) / (expectedCount + playedCount);
    const penalty = expectedCount / (expectedCount + 0.25 * extra);
    const rhythm = (rhythmPoints / expectedCount) * penalty;
    const pulse = (pulsePoints / expectedCount) * penalty;
    return {
      total:pct(0.45 * pitch + 0.35 * rhythm + 0.20 * pulse),
      pitch:pct(pitch), rhythm:pct(rhythm), pulse:pct(pulse),
      matched, missed, extra, details,articulation:articulationScore(details),pulseToleranceMs:Math.round(good*1000)
    };
  }
  function gradeWithIntonation(expected,actual,opts={}){
    const r=grade(expected,actual,opts);
    if(!opts.evaluateIntonation||opts.mode!=='mic'||opts.level==='notes')return r;
    const played=r.details.filter(d=>['hit','early','late'].includes(d.status));
    const measured=played.filter(d=>Number.isFinite(d.cents));
    const score=measured.length?Math.round(measured.reduce((sum,d)=>sum+100*(1-clamp((Math.abs(d.cents)-8)/32)),0)/measured.length):null;
    r.intonation={score,measured:measured.length,unavailable:played.length-measured.length};
    // Preserve all notes/rhythm/pulse penalties; the tuning component can
    // only reduce points for measured deviations, never reward omissions.
    if(score!==null)r.total=Math.round(r.total*(.90+.10*score/100));
    return r;
  }
  root.PulsoScore = Object.freeze({grade:gradeWithIntonation,createLive,heldChord});
})(typeof window === 'object' ? window : globalThis);
