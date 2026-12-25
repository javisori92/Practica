'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
// Small test-only XML DOM for the app's existing MusicXML fixture; the browser uses its native DOM.
class El {constructor(doc,tag,attributes={}){this.ownerDocument=doc;this.localName=tag;this.namespaceURI=null;this.attributes=attributes;this.children=[];this.parentNode=null;this.text='';}get textContent(){return this.text+this.children.map(n=>n.textContent).join('')}set textContent(v){this.text=String(v);this.children=[]}get nextElementSibling(){if(!this.parentNode)return null;return this.parentNode.children[this.parentNode.children.indexOf(this)+1]||null}getAttribute(k){return Object.hasOwn(this.attributes,k)?this.attributes[k]:null}setAttribute(k,v){this.attributes[k]=String(v)}hasAttribute(k){return Object.hasOwn(this.attributes,k)}removeAttribute(k){delete this.attributes[k]}appendChild(n){this.insertBefore(n,null);return n}insertBefore(n,b){if(n.parentNode)n.remove();const i=b==null?this.children.length:this.children.indexOf(b);if(i<0)throw Error('NotFound');this.children.splice(i,0,n);n.parentNode=this;return n}remove(){const p=this.parentNode;if(!p)return;p.children.splice(p.children.indexOf(this),1);this.parentNode=null}querySelector(tag){for(const c of this.children){if(c.localName===tag)return c;const q=c.querySelector(tag);if(q)return q;}return null;}}
class Doc{createElementNS(ns,k){return new El(this,k)}querySelector(k){return this.documentElement?.localName===k?this.documentElement:this.documentElement?.querySelector(k)||null;}}
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');const de=s=>s.replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&amp;/g,'&');
global.DOMParser=class{parseFromString(xml){const d=new Doc(),stack=[];for(const t of xml.match(/<[^>]*>|[^<]+/g)||[]){if(/^<\?|^<!/.test(t))continue;if(/^<\//.test(t)){stack.pop();continue}if(t[0]==='<'){const tag=t.match(/^<([\w:-]+)/)[1],a=Object.fromEntries([...t.matchAll(/([\w:-]+)="([^"]*)"/g)].map(m=>[m[1],de(m[2])]));const n=new El(d,tag,a);if(stack.length)stack.at(-1).appendChild(n);else d.documentElement=n;if(!/\/>$/.test(t))stack.push(n);}else if(stack.length)stack.at(-1).text+=de(t);}return d;}}
global.XMLSerializer=class{serializeToString(doc){const fmt=n=>'<'+n.localName+Object.entries(n.attributes).map(([k,v])=>' '+k+'="'+esc(v)+'"').join('')+'>'+esc(n.text)+n.children.map(fmt).join('')+'</'+n.localName+'>';return fmt(doc.documentElement||doc)}};
El.prototype.getElementsByTagNameNS=function(ns,tag){return this.children.flatMap(n=>[...(n.localName===tag?[n]:[]),...n.getElementsByTagNameNS(ns,tag)])};
Object.defineProperty(El.prototype,'firstElementChild',{get(){return this.children[0]}});
Doc.prototype.getElementsByTagNameNS=function(ns,tag){return this.documentElement?[...(this.documentElement.localName===tag?[this.documentElement]:[]),...this.documentElement.getElementsByTagNameNS(ns,tag)]:[]};

// Isolated synthetic material: a few pitches and timing/expressive symbols only.
const html=fs.readFileSync('dist/index.html','utf8'),scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x=>x[1]);
const code=scripts.filter(x=>x.includes('root.PulsoPlayback=Object.freeze')||x.includes('function parseMusicXML(bytes,titleHint)')||x.includes('root.PulsoExpression=Object.freeze'));
const ctx={DOMParser,XMLSerializer,TextDecoder,TextEncoder,Uint8Array,Math,PulsoExpression:{dynamics:k=>['p','f','mp','mf'].includes(k)?1:null}};
vm.createContext(ctx);for(const script of code)vm.runInContext(script,ctx);
const score=ctx.PulsoPlayback;
const eq=(a,b)=>assert(Math.abs(a-b)<.00001,`${a} vs ${b}`);
const key=(pitch,art='')=>`<note><pitch><step>${pitch}</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type><staff>1</staff>${art?'<notations><articulations>'+art+'</articulations></notations>':''}</note>`;
const dir=(inner,extra='')=>`<direction><direction-type>${inner}</direction-type><staff>1</staff>${extra}</direction>`;
const synthetic=`<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>${dir('<dynamics><p/></dynamics>')}${dir('<wedge type="crescendo" number="1"/>')}${dir('<pedal type="start"/>')}${key('C','<staccato/>')}${key('D')}${dir('<wedge type="stop" number="1"/>')}${dir('<pedal type="stop"/>')}${dir('<dynamics><f/></dynamics>')}${key('E','<tenuto/>')}${key('F','<staccatissimo/>')}
</measure><measure number="2">${key('G','<accent/>')}${dir('<dynamics><pp/></dynamics>','<sound dynamics="38"/>')}${key('A')}<note><rest/><duration>8</duration><voice>1</voice><type>half</type></note></measure></part></score-partwise>`;
const file=(bytes,name)=>({name,size:bytes.length,arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)});
(async()=>{
 const p=await ctx.PulsoImport.read(file(new TextEncoder().encode(synthetic),'fixture.musicxml')),notes=p.tracks[0].notes;
 assert.equal(notes.length,6);
 eq(notes[0].playback.velocity,49);
 eq(notes[1].playback.velocity,(49+96)/2);
 eq(notes[2].playback.velocity,96);
 eq(notes[5].playback.velocity,38*.9);
 assert.equal(notes[0].playback.sustainUntil,2);
 assert.equal(notes[1].playback.sustainUntil,2);
 assert.equal(notes[0].duration,1);
 assert.equal(notes[0].expr.staccato,true);
 assert.equal(notes[2].expr.tenuto,true);
 const events=score.plan(notes,b=>b/2,6);
 eq(events[0].on,0);eq(events[0].keyEnd,.25);eq(events[0].end,1);
 eq(events[2].end-events[2].on,.5);
 eq(events[3].end-events[3].on,.27*.5);
 assert(events[4].gain>events[2].gain);
 assert(events[5].gain<events[0].gain);
 // Alternating tempo is supplied by the existing clock and must preserve attacks.
 const variable=score.plan(notes,b=>b<=2?b*.5:1+(b-2),6);
 eq(variable[2].on,1);eq(variable[2].end,2);eq(variable[3].end,2.27);
 const loop=score.plan(notes,b=>b/2,1.5);
 eq(loop[0].end,.75);assert.equal(loop.length,2);
 const short=[{midi:60,beat:0,duration:1,expr:{staccato:true}}];
 eq(score.plan(short,b=>b/2,.7)[0].end,.25); // clip only after articulation is calculated
 eq(score.plan(short,b=>b/2,.2)[0].end,.10);
 assert(score.plan([{midi:60,beat:0,duration:1,expr:{dyn:'p'}},{midi:62,beat:1,duration:1,expr:{dyn:'f'}}],b=>b/2,2)[1].gain>1.5*score.plan([{midi:60,beat:0,duration:1,expr:{dyn:'p'}}],b=>b/2,1)[0].gain);
 // Slur continuity is distinct from ties, independent voices and repeated notes.
 const raw=[{midi:60,beat:0,duration:1,voiceKey:'right',expr:{legato:true}},{midi:62,beat:1,duration:1,voiceKey:'right',expr:{legato:true}},{midi:64,beat:2,duration:1,voiceKey:'right'},{midi:65,beat:0,duration:1,voiceKey:'left'}].sort((a,b)=>a.beat-b.beat);
 const snapshot=JSON.stringify(raw),linked=score.plan(raw,b=>b/2,4);
 assert.deepEqual(Array.from(linked.filter(e=>e.note.voiceKey==='right'),e=>[e.legatoIn,e.legatoOut]),[[false,true],[true,true],[true,false]]);
 assert.equal(JSON.stringify(raw),snapshot);eq(linked[0].keyEnd,.5);eq(linked[2].on,.5);eq(linked[3].keyEnd,1.46);
 const flute=score.connection(linked[2],'flute',true,.5),piano=score.connection(linked[2],'piano',false,.5);
 eq(flute.offset,.075);eq(flute.attack,.005);eq(flute.release,.005);eq(piano.offset,0);eq(piano.release,.008);
 eq(score.connection(linked[3],'flute',true,.46).release,.045);
 assert(!score.plan(raw,b=>b/2,1)[0].legatoOut,'No connection beyond a playback fragment');
 const first={midi:60,beat:0,duration:1,voiceKey:'x',expr:{legato:true}};
 for(const other of [{midi:60,beat:1},{midi:62,beat:1.5},{midi:62,beat:1,voiceKey:'y'},{midi:62,beat:1,expr:{staccato:true}},{midi:62,beat:1,expr:{accent:true}},{midi:62,beat:1,playback:{measuredVelocity:true}}]){
   const no=score.plan([first,{voiceKey:'x',duration:1,...other}],b=>b/2,4);
   assert(no.every(e=>!e.legatoIn&&!e.legatoOut));
 }
 const previousTie={midi:60,beat:0,duration:2,expr:{tied:true,legato:true},playback:{legatoOut:false}};
 assert(!score.plan([previousTie,{midi:62,beat:2,duration:1}],b=>b/2,4)[0].legatoOut);
 const slurXML=synthetic.replace(key('C','<staccato/>'),key('C').replace('</note>','<notations><slur type="start" number="1"/></notations></note>')).replace(key('D'),key('D').replace('</note>','<notations><slur type="stop" number="1"/></notations></note>'));
 const slurred=await ctx.PulsoImport.read(file(new TextEncoder().encode(slurXML),'slur.musicxml'));
 assert.equal(slurred.tracks[0].notes[0].playback.legatoOut,true);
 assert.equal(slurred.tracks[0].notes[1].playback.legatoOut,false);
 const slurEvents=score.plan(slurred.tracks[0].notes,b=>b/2,6);
 assert(slurEvents[0].legatoOut&&slurEvents[1].legatoIn&&!slurEvents[1].legatoOut);
 eq(slurEvents[0].keyEnd,.5);eq(slurEvents[0].end,1); // explicit pedal remains authoritative
 // Synthetic SMF: explicit note velocities and CC64. Note-off times remain
 // unchanged for scoring, while pedal controls the separate sounding end.
 const track=[0,0xb0,64,127,0,0x90,60,30, 0x60,0x80,60,0,0,0x90,62,100,0x60,0x80,62,0,0x60,0xb0,64,0,0,0xff,0x2f,0];
 const size=track.length,bytes=Uint8Array.from([77,84,104,100,0,0,0,6,0,0,0,1,0,96,77,84,114,107,0,0,0,size,...track]);
 const smf=await ctx.PulsoImport.read(file(bytes,'fixture.mid')),nn=smf.tracks[0].notes;
 assert.equal(nn[0].duration,1);assert.equal(nn[0].playback.velocity,30);assert.equal(nn[1].playback.velocity,100);
 assert.equal(nn[0].playback.sustainUntil,3);assert.equal(nn[1].playback.sustainUntil,3);
 const midiEvents=score.plan(nn,b=>b/2,3);
 eq(midiEvents[0].keyEnd,.5);eq(midiEvents[0].end,1.5);assert(midiEvents[1].gain>midiEvents[0].gain);
 console.log('Expression player: MusicXML markings, velocity contrast, hairpin endpoint, articulation ratios, explicit pedal and MIDI note-offs, variable tempo and clip boundaries.');
})().catch(err=>{console.error(err);process.exit(1)});
