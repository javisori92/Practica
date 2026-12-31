'use strict';
const assert=require('node:assert/strict'),B=require('../dist/practica-backup.js');
const raw={format:'practica-profile',version:1,profile:{id:'qa',name:'QA',instrument:'piano',createdAt:1700000000000},data:{scores:[],attempts:[],expression:[],prefs:{piano:{resume:{pieceId:'qa-score',inst:'piano',part:1,track:'Ambas manos',segment:'all',level:'notes',input:'touch',bpm:80,practiceToC:true,sourceFifths:2}}}}};
const imported=B.parse(JSON.stringify(raw),new Set(['piano']));assert.deepEqual(imported.data.prefs.piano.resume,raw.data.prefs.piano.resume);console.log('PASS piano transport survives profile backup and restore');
