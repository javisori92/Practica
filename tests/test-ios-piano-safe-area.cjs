'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const h=fs.readFileSync('dist/index.html','utf8'),css=fs.readFileSync('dist/piano-focus.css','utf8');
const x=h.match(/function isAppleTouchDevice\(nav\)\{[^\n]+?\}/)[0],c={};vm.runInNewContext(x+';this.check=isAppleTouchDevice',c);
assert.equal(c.check({userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',platform:'iPhone',maxTouchPoints:5}),true);
assert.equal(c.check({userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)',platform:'MacIntel',maxTouchPoints:5}),true,'iPad desktop identity');
assert.equal(c.check({userAgent:'Mozilla/5.0 (Macintosh)',platform:'MacIntel',maxTouchPoints:0}),false);
assert.equal(c.check({userAgent:'Mozilla/5.0 Android',platform:'Linux',maxTouchPoints:5}),false);
const sel='body.focus-mode[data-ios-touch-device="true"][data-instrument="piano"][data-input="touch"][data-piano-keyboard="true"]:not([data-flow="player"]) #keyboard';
assert(css.includes(sel+'{'));assert(css.includes('margin-bottom:max(18px,calc(env(safe-area-inset-bottom,0px) + 8px))'));
console.log('iOS safe area: iPhone/iPad only, touchscreen practice/recital, player/MIDI/mic unaffected.');

const ui=fs.readFileSync('dist/users-ui.js','utf8');const edit=ui.slice(ui.indexOf("if(state==='edit'"),ui.indexOf("if(state==='setup'"));const render=ui.slice(ui.indexOf('function render(){'),ui.indexOf("if(state==='edit'"));assert(render.includes('focusNext=title'));assert(!/focusNext\s*=\s*(?!title\b)[^;]+/.test(edit));assert(ui.includes('title.tabIndex=-1'));console.log('Editar usuario: foco inicial accesible en el título, no en el campo del nombre.');
