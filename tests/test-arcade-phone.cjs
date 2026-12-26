const assert=require('node:assert/strict'),A=require('../dist/piano-arcade.js'),fs=require('node:fs');
for(const [ua,mobile,touch,w,h,isPhone] of [
 ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',false,true,896,414,true],
 ['Mozilla/5.0 (Linux; Android 15; Pixel 8) Mobile Safari',true,true,900,400,true],
 ['Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) Mobile Safari',false,true,1180,820,false],
 ['Mozilla/5.0 (Macintosh; Intel Mac OS X) AppleWebKit Mobile Safari',false,true,1024,768,false],
 ['Mozilla/5.0 (Linux; Android 15; Tablet) Safari',false,true,1280,800,false],
 ['Mozilla/5.0 (Linux; Android 15) Safari',false,true,900,400,true],
 ['Mozilla/5.0 (Windows NT 10.0) Chrome',false,false,896,414,false],
 ['Mozilla/5.0 (Windows NT 10.0) Chrome',false,true,1366,768,false],
])assert.equal(A.arcadePhone({ua,mobile,touch,screenWidth:w,screenHeight:h}),isPhone,ua);
assert.equal(A.RULES,'AR10');
const html=fs.readFileSync('dist/index.html','utf8');
assert.doesNotMatch(html,/id="downloadMidi"|\$\('downloadMidi'\)/);
assert.match(html,/id="files"[^>]+\.mid,\.midi/);assert.match(html,/Primeros pasos/);
console.log('Arcade phone classification: iOS/Android phones, tablets/desktop, reduced catalog, unchanged device behavior.');
