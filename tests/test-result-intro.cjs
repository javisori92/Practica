'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('dist/index.html','utf8');
const program=html.slice(html.indexOf('const savedResults=new WeakMap()'),html.indexOf('function instrumentalForRank(')>0?html.indexOf('function instrumentalForRank('):html.indexOf('function instrumentForRank('));
assert.ok(program.includes('function showResult(r)'));
class Element{
 constructor(tag,text,cls){this.tagName=tag;this.textContent=text??'';this.className=cls??'';this.children=[];this.hidden=false;this.style={setProperty:(name,value)=>this[name]=value};this.classList={add:cls=>this.className+=' '+cls};}
 append(...nodes){this.children.push(...nodes)}
 replaceChildren(...nodes){this.children=nodes}
 setAttribute(name,value){this[name]=value}
 getBoundingClientRect(){return {top:0}}
 scrollIntoView(){}
 focus(){focused=this.id}
}
const result=new Element('section');
function byId(el,id){if(el.id===id)return el;for(const child of el.children){if(!(child instanceof Element))continue;const found=byId(child,id);if(found)return found}return null}
let saves=0,expressions=0,reports=0,focused=null,pages=[];
const ctx={
 item:(...args)=>new Element(...args),btn:(text,run,cls)=>Object.assign(new Element('button',text,cls),{onclick:run}),
 logAttempt(){saves++},expressionSave(){expressions++;return true},expressionResult(el,r,newMark){reports++;el.newMark=newMark},
 $:id=>id==='result'?result:byId(result,id),instrumentName:()=> 'Piano',instrumentId:'piano',
 piece:{id:'lesson',parts:[]},part:null,pianoHands:()=>[null,null],barLength:()=>4,
 go:p=>pages.push(p), phone:{matches:true},innerHeight:812,records:[],attempts:[],summaryList(){},name:()=> 'Do',notesBreakdown:()=>'',signedMs:String,scorePoints:v=>Math.round(v*10)+' pts'
};
vm.createContext(ctx);vm.runInContext(program+';this.api={persistResult,resultIntroCopy,renderResultIntro,showResult}',ctx);
const api=ctx.api;
function record(total,extra={}){return {title:'Lección',pieceId:'lesson',part:'Piano',mode:'pulse',input:'touch',segment:'all',recital:false,when:1,bpm:100,performed:1,result:{total,pitch:total,rhythm:total,pulse:total,matched:8,missed:2,extra:0,details:[]},detailNotes:[],...extra};}
for(const [percent,points,headline] of [[100,1000,'¡Impecable!'],[95,950,'¡Excelente trabajo!'],[80,800,'¡Muy bien!'],[50,500,'¡Buen esfuerzo!'],[0,0,'¡Sigue practicando!'],[79.36,794,'¡Muy bien!']]){
 const value=api.resultIntroCopy(record(percent));assert.equal(value.points,points);assert.equal(value.title,headline);
}
const ordinary=record(86);
api.showResult(ordinary);
let [intro,report]=result.children;
assert.equal(pages.at(-1),'results');assert.equal(saves,1);assert.equal(intro.hidden,false);assert.equal(report.hidden,true);
assert.equal(intro.children.find(el=>el.className==='result-intro-score')['aria-label'],'860 de 1000 puntos');
intro.children.find(el=>el.tagName==='button').onclick();
assert.equal(intro.hidden,true);assert.equal(report.hidden,false);assert.equal(focused,'resultHeading');
const primary=report.children.find(el=>el.className.includes('result-actions-primary'));
assert.ok(primary,'primary actions visible at top');
assert.ok(report.children.indexOf(primary)<=2);
assert.deepEqual(primary.children.map(b=>b.textContent),['Repetir','Salir']);
const metrics=report.children.find(el=>el.className==='metrics');
assert.equal(metrics.children[0].children[0].textContent,'860 pts');
assert.equal(metrics.children[0].children[2].children[0].style.width,'86%');
assert.ok(report.children.some(el=>el.tagName==='details'&&el.children[0].textContent==='Mejores marcas e historial de esta pieza'));

api.showResult(ordinary);assert.equal(saves,1,'reopening report must not log again');
api.showResult(record(73,{recital:true}));assert.equal(saves,2);assert.equal(result.children[0].children[0].textContent,'RECITAL FINALIZADO');
const invalid=record(100,{expr:{score:null,captureInterrupted:true}});
api.showResult(invalid);assert.equal(expressions,0);
assert.equal(api.resultIntroCopy(invalid).points,null);
assert.match(api.resultIntroCopy(invalid).message,/intermitente/);
result.children[0].children.find(el=>el.tagName==='button').onclick();assert.equal(result.children[1].hidden,false);assert.equal(reports,1);
const exp=record(100,{expr:{score:82,captureInterrupted:false}});
api.showResult(exp);assert.equal(expressions,1);assert.equal(result.children[1].newMark,true);assert.equal(api.resultIntroCopy(exp).points,820);
api.showResult(exp);assert.equal(expressions,1);assert.equal(result.children[1].newMark,true);
assert.match(html,/focusResultHeading\('resultIntroHeading'\)/);
const css=fs.readFileSync('dist/result-summary.css','utf8');assert.match(css,/\.result-intro\[hidden\],\.result-detail\[hidden\]/);assert.match(css,/orientation:landscape/);
console.log('Result intro: exact 0–1000 display, supportive levels, recital, invalid expression, single save plus first-view record flag, reveal and focus, landscape styles.');
