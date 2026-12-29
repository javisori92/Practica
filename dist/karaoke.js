/* Timed lyrics from local, user-imported MIDI only. One clock, two lines,
   no transcription, synthetic text, network requests or audio changes. */
(function(root,factory){const v=factory();if(typeof module==='object'&&module.exports)module.exports=v;else root.PracticaKaraoke=v})(globalThis,function(){
'use strict';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
function phrases(rows){
 const out=[];let line=[];const flush=()=>{if(line.some(t=>t.text.trim()))out.push(line);line=[];};
 for(const row of rows||[]){const at=Number(row?.[0]),raw=String(row?.[1]??'').replace(/\0/g,'');if(!Number.isFinite(at)||at<0||!raw||raw.trimStart().startsWith('@'))continue;
  const parts=raw.split(/[\\/\r\n]/);for(let i=0;i<parts.length;i++){if(i)flush();if(parts[i])line.push({at,text:parts[i]});}
 }
 flush();const flat=out.flat();for(let i=0;i<flat.length;){let j=i+1;while(j<flat.length&&flat[j].at<=flat[i].at)j++;const next=flat[j]?.at??flat[i].at+.6;for(let k=i;k<j;k++)flat[k].end=Math.max(flat[k].at+.025,Math.min(next,flat[k].at+1.6));i=j;}return out;
}
// Prefer real lyric line markers and word boundaries. At phone widths long
// lines are split into additional timed lines; no ellipsis or lost syllables.
function layout(rows,maxWidth,measure){
 const result=[];for(const phrase of phrases(rows)){
  const words=[];let word=[];for(const token of phrase){let position=0;const len=Math.max(1,Array.from(token.text).length),part=(text)=>{const a=position;position+=Array.from(text).length;return {...token,text,at:token.at+(token.end-token.at)*a/len,end:token.at+(token.end-token.at)*position/len};};for(const text of token.text.match(/\s+|\S+/gu)||[]){const piece=part(text);if(/^\s+$/u.test(text)){if(word.length)words.push(word);word=[];words.push([piece]);}else word.push(piece);}}if(word.length)words.push(word);
  let line=[],width=0;const flush=()=>{while(line.length&&!line.at(-1).text.trim())line.pop();if(line.length)result.push({at:line[0].at,tokens:line});line=[];width=0;};
  for(const w of words){const whitespace=w.every(t=>!t.text.trim()),text=w.map(t=>t.text).join(''),size=measure(text);if(whitespace&&!line.length)continue;if(!whitespace&&width+size>maxWidth&&line.length)flush();
   if(size>maxWidth&&!whitespace){for(const t of w){const tw=measure(t.text);if(width+tw>maxWidth&&line.length)flush();if(tw>maxWidth){const chars=Array.from(t.text);for(let i=0;i<chars.length;i++){const c=chars[i],cw=measure(c);if(width+cw>maxWidth&&line.length)flush();line.push({...t,text:c,at:t.at+(t.end-t.at)*i/chars.length,end:t.at+(t.end-t.at)*(i+1)/chars.length});width+=cw;}}else{line.push(t);width+=tw;}}}
   else{line.push(...w);width+=size;}
  }flush();
 }return result;
}
function lineAt(lines,t){let lo=0,hi=lines.length;while(lo<hi){const m=(lo+hi)>>1;if(lines[m].at<=t+1e-6)lo=m+1;else hi=m;}return Math.max(0,lo-1);}
function mount(element){
 const doc=element.ownerDocument,first=doc.createElement('div'),second=doc.createElement('div');first.className='pr-karaoke-row current';second.className='pr-karaoke-row next';element.replaceChildren(first,second);
 const canvas=doc.createElement('canvas'),ctx=canvas.getContext('2d');let raw=[],lines=[],current=-1,spans=[],time=0,width=0,font='',enabled=false;
 function put(row,line,active){row.replaceChildren();if(!line)return;for(const token of line.tokens){const s=doc.createElement('span');s.textContent=token.text;row.append(s);if(active)spans.push({el:s,token,p:-1});}}
 function paint(){if(!enabled||!lines.length)return;const next=lineAt(lines,time);if(next!==current){current=next;spans=[];put(first,lines[next],true);put(second,lines[next+1],false);}
  for(const s of spans){const p=Math.round(100*clamp((time-s.token.at)/(s.token.end-s.token.at),0,1));if(p!==s.p){s.el.style.setProperty('--sung',p+'%');s.p=p;}}
 }
 function reflow(force=false){if(!enabled)return;const w=Math.floor(first.clientWidth),style=getComputedStyle(first),f=style.font;if(w<10||!ctx)return;if(!force&&w===width&&font===f)return;width=w;font=f;ctx.font=f||`${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;lines=layout(raw,Math.max(10,w-6),s=>ctx.measureText(s).width);current=-1;paint();}
 function set(rows){raw=Array.isArray(rows)?rows:[];lines=[];current=-1;width=0;time=0;spans=[];first.replaceChildren();second.replaceChildren();if(enabled)reflow(true);}
 function show(on){const next=!!on&&raw.length>0,changed=next!==enabled;enabled=next;element.hidden=!enabled;if(changed&&enabled)reflow(true);return enabled;}
 function update(t){time=Number.isFinite(t)?t:0;if(enabled){if(!lines.length)reflow();paint();}}
 const observer=typeof ResizeObserver==='function'?new ResizeObserver(()=>reflow()):null;observer?.observe(first);
 function destroy(){observer?.disconnect();}
 return {set,show,update,destroy,reflow};
}
return {phrases,layout,lineAt,mount};
});
