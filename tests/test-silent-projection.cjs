'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const h=fs.readFileSync('dist/index.html','utf8'),read=(a,b)=>h.slice(h.indexOf(a),h.indexOf(b,h.indexOf(a)));
// Minimal DOM fixture; test the actual temporary projection without music/audio.
class Node{
 constructor(localName,text='',attrs={},children=[]){this.localName=localName;this.text=text;this.attrs=attrs;this.children=[];for(const c of children)this.append(c);}
 get textContent(){return this.text+this.children.map(c=>c.textContent).join('')}
 get attributes(){return Object.entries(this.attrs).map(([localName,value])=>({localName,value}))}
 getAttribute(k){return this.attrs[k]??null}hasAttribute(k){return k in this.attrs}
 append(c){c.parent=this;this.children.push(c)}
 insertBefore(c,b){c.parent=this;const i=this.children.indexOf(b);if(i<0)this.children.push(c);else this.children.splice(i,0,c)}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this)}
 cloneNode(deep){return new Node(this.localName,this.text,{...this.attrs},deep?this.children.map(c=>c.cloneNode(true)):[])}
 querySelectorAll(sel){const all=[];const visit=x=>{for(const c of x.children){all.push(c);visit(c)}};visit(this);
  const match=(n,k)=>{const a=k.match(/^([\w-]+)(?:\[(\w+)\])?$/);return a&&n.localName===a[1]&&(!a[2]||n.hasAttribute(a[2]))};
  return all.filter(n=>sel.split(',').some(q=>{const parts=q.trim().split(/\s*>\s*|\s+/);let x=n;for(let i=parts.length-1;i>=0;i--){if(!x||!match(x,parts[i]))return false;x=x.parent;}return true;}));}
 querySelector(s){return this.querySelectorAll(s)[0]||null}
}
const el=(n,text='',a={},...kids)=>new Node(n,text,a,kids);
const key=()=>el('key','',{},el('fifths','0')),time=()=>el('time','',{},el('beats','4'),el('beat-type','4')),bar=()=>el('barline','',{location:'right'},el('bar-style','light-heavy'));
const dir=()=>el('direction','',{},el('direction-type','',{},el('metronome')),el('sound','',{tempo:'80'}));
function fixture(conflict=false,complex=false){const quiet=el('part','',{id:'quiet'},el('measure','',{number:'1'},el('attributes','',{},key(),time()),dir(),...(complex?[el('direction','',{},el('words','x'))]:[]),el('note','',{},el('rest')),bar()));
const sounding=el('part','',{id:'piano'},el('measure','',{number:'1'},el('attributes','',{},conflict?el('key','',{},el('fifths','2')):key(),time()),el('note','',{},el('pitch')),bar()));return el('score-partwise','',{},el('part-list','',{},el('score-part','',{id:'quiet'}),el('score-part','',{id:'piano'})),quiet,sounding);}
let root;const original=new Uint8Array([5]);const env={DOMParser:class{parseFromString(){return {documentElement:root}}},XMLSerializer:class{serializeToString(doc){return JSON.stringify(doc.documentElement.children.map(x=>x.localName))}},TextDecoder,enc:new TextEncoder()};vm.createContext(env);vm.runInContext(read('function soundingScoreParts(','function sourceFor('),env);
root=fixture();assert.notEqual(env.hideSilentPianoParts(original),original);assert.equal(root.querySelectorAll('part').length,1);assert.equal(root.querySelectorAll('score-part').length,1);assert.equal(root.querySelectorAll('note').length,1);assert.equal(root.querySelectorAll('direction sound[tempo]').length,1);assert.equal(root.querySelectorAll('barline').length,1);
root=fixture(true);assert.equal(env.hideSilentPianoParts(original),original);assert.equal(root.querySelectorAll('part').length,2);
root=fixture(false,true);assert.equal(env.hideSilentPianoParts(original),original);assert.equal(root.querySelectorAll('part').length,2);
root=fixture();root.children[1].querySelector('note').append(el('notations','',{},el('fermata')));assert.equal(env.hideSilentPianoParts(original),original);
root=fixture();root.children[1].querySelector('attributes').append(el('measure-style'));assert.equal(env.hideSilentPianoParts(original),original);
root=fixture();root.children[1].querySelector('direction-type').append(el('pedal'));assert.equal(env.hideSilentPianoParts(original),original);
console.log('Silent projection: retain sounding notes, global tempo, keys/meter/barlines; conflict or uncertain directions retain original full view.');
