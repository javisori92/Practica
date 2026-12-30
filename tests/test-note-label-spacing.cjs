const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../dist/index.html'),'utf8');
const read=(start,end)=>html.slice(html.indexOf(start),html.indexOf(end,html.indexOf(start)));
const context=vm.createContext({
 document:{body:{dataset:{instrument:'piano'},classList:{contains:()=>true}}},
 $:()=>({clientHeight:250}),noteNamesEnabled:true,
 mappedHeads:()=>[],TextDecoder,TextEncoder
});
vm.runInContext(read('function scoreMeasureGroups(','function explicitSystemBreaks(')+read('function labelSafeScale(','function scoreAnnotations(')+'\n'+read('function writtenPitch(','function writtenOnsets(')+'\n'+read('function spacingLyricSource(','async function render(src'),context);
const pair=(name,staff,center)=>({note:{name,staff},head:{center}});
const anchors=[
 {beat:0,x:10,pairs:[pair('Do',1,10),pair('Sol♭♭',1,11),pair('La',2,14)]},
 {beat:1,x:30,pairs:[pair('Sol♯♯',1,30),pair('Mi',2,30)]},
 {beat:2,x:100,pairs:[pair('Re',1,100),pair('Do',2,100)]}
];
context.state={measures:[{xAnchors:anchors}]};
const block={first:0,last:0,lines:[]};
const needed=context.labelSafeScale(block,.25);
assert(needed>1.8,'Dense neighboring accidental names reserve enough room instead of overlapping');
assert.equal(context.labelSafeScale(block,.25,.6),.6,'Available height bounds the reading scale');
assert.equal(context.labelSafeScale(block,3),3,'Already generous spacing is not altered');
context.noteNamesEnabled=false;assert.equal(context.labelSafeScale(block,.25),.25);
context.noteNamesEnabled=true;context.document.body.dataset.instrument='violin';assert.equal(context.labelSafeScale(block,.25),needed);context.document.body.dataset.instrument='voice';assert.equal(context.labelSafeScale(block,.25),.25);
context.document.body.dataset.instrument='piano';
context.state.measures=[{xAnchors:[{beat:0,x:10,pairs:[pair('Sol♭♭',1,10)]},{beat:1,x:200,pairs:[pair('Sol♭♭',1,200)]}]}];
assert.equal(context.labelSafeScale(block,.25),.25,'Widely spaced notes preserve baseline');
// DOM fixture: works directly with structural names, not generated music.
class E{
 constructor(name,contents='',children=[]){this.localName=name;this.textContent=contents;this.children=children;this.attrs={};this.namespaceURI=null}
 setAttribute(k,v){this.attrs[k]=v}getAttribute(k){return this.attrs[k]??null}
 append(...c){this.children.push(...c)}insertBefore(c,b){if(!b)this.append(c);else this.children.splice(this.children.indexOf(b),0,c)}
 all(name){return this.children.flatMap(n=>[...(n.localName===name?[n]:[]),...n.all(name)])}
 querySelector(name){return this.all(name)[0]??null}
 querySelectorAll(name){return name==='part > measure'?this.all('measure'):this.all(name)}
}
const make=(name,text='',children=[])=>new E(name,text,children);
function entry(chord,step,alter){return make('note','',[...(chord?[make('chord')]:[]),make('pitch','',[make('step',step),make('alter',String(alter))]),make('duration','4')])}
const first=entry(false,'C',0),second=entry(true,'G',-2),third=entry(false,'F',1);
const score=make('score-partwise','',[make('part','',[make('measure','',[first,second,third])])]);
context.DOMParser=class{parseFromString(){return {documentElement:score,querySelector:n=>score.querySelector(n),createElementNS:(_,k)=>make(k)}}};
context.XMLSerializer=class{serializeToString(){return 'fixture-copy'}};
const raw=new TextEncoder().encode('original-source');
let result=context.spacingLyricSource(raw);
assert.equal(result.added,2);
assert.notEqual(result.bytes,raw,'Interactive engraving uses a new byte array');
assert.equal(first.querySelector('lyric').querySelector('text').textContent,'MSol♭♭M');
assert.equal(second.querySelector('lyric'),null,'Chord members share a native spacing column');
assert.equal(third.querySelector('lyric').querySelector('text').textContent,'MFa♯M');
assert.equal(first.querySelector('duration').textContent,'4','Spacing never changes durations');
// A real lyric is retained verbatim; extra native spacing paths have a
// color absent from the source, and the renderer accepts only an exact
// count of marked paths before committing the copied engraving.
const real=entry(false,'D',-1),lyric=make('lyric','',[make('text','la')]);lyric.setAttribute('number','1');lyric.setAttribute('color','#00f17e');real.append(lyric);
const realScore=make('score-partwise','',[make('part','',[make('measure','',[real])])]);
context.DOMParser=class{parseFromString(){return {documentElement:realScore,querySelector:n=>realScore.querySelector(n),createElementNS:(_,k)=>make(k)}}};
const rawWithLyrics=new TextEncoder().encode('<lyric color="#00f17e">la</lyric>');
result=context.spacingLyricSource(rawWithLyrics);
assert.equal(result.added,1);
assert.equal(result.markerRows,1);
assert.equal(result.color,'#f103e7');
assert.equal(real.querySelectorAll('lyric').length,2);
assert.equal(real.querySelector('lyric').querySelector('text').textContent,'la');
assert.equal(real.querySelector('lyric').getAttribute('color'),'#00f17e');
assert.equal(real.querySelectorAll('lyric')[1].getAttribute('color'),'#f103e7');
assert.equal(real.querySelectorAll('lyric')[1].getAttribute('number'),'2');
assert.match(html,/removedMarkers!==spaced\.markerRows/);
assert.match(html,/!spaced\.color\|\|String\(e\.getAttribute\('fill'\)\|\|''\)\.toLowerCase\(\)===spaced\.color/);
assert.match(html,/if\(fallbackSpacing\)return render\([^;]*,false,adaptiveBreaks\)/);
console.log('Note-name spacing: exact accidental widths, independent staves, chord-aware native reflow, no changes to original lyrics or durations, and bounded reading scale.');
