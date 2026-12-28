// Network-first for the public app; never intercept requests outside this app.
const CACHE = 'practica-static-v1.1.151';
const ENGINE_CACHE = 'practica-engine-v1.2.1';
const BASE = new URL(self.registration.scope);
const SHELL = [
  'index.html','lucide-ui.css','lucide-LICENSE.txt','score-evaluation.js','lab/score-bench.html','lab/score-bench.mjs','lab/score-bench-core.mjs','lab/score-bench.css','appearance.js','appearance.css','design-audit.css','manifest.webmanifest','practica.svg','icon-192.png','icon-512.png','icon-maskable-512.png','icon-180.png',
  'audio-output.js','adaptive-mic.js','portable-books.js','arcade-link.js','arcade-parc.js','arcade-compact-editor.js','arcade-compact-editor.css','video-export.js','video-export.css','vocal-mode.js','vocal-review.js','vocal-review.css','vocal-mode.css','voice-track.js','arcade-sequencer.js','arcade-sequencer.css','ensemble-mix.js','ensemble-mix.css','pianist-role.js','wind-free.js','wind-free.css','wind-bars.js','wind-bars.css','piano-free.js','piano-free.css','piano-arcade.js','piano-arcade.css','navigation-ux.css','menu-chrome.js','menu-chrome.css','library-ux.css','library-list.css','library-ux.js','library-folders.js','library-folders.css','studio-ux.css','adaptive-toolbar.js','lab/wizard.mjs','fingering-guide/guide.css','fingering-guide/bundle.js','fingering-guide/guide.js','fingering-guide/data.js','fingering-guide/vendor/src/render.js','fingering-guide/vendor/src/layout.js','fingering-guide/vendor/src/keys.js','install-app.js','score-editor.css','editor-workspace.css','editor-tracks.css','editor-workspace.js','ruta-theme.css','result-summary.css','users-ui.css','piano-landscape.css',
  'staff-landscape.css','piano-focus.css','piano-key-native-glyphs.js','piano-key-staff.js','piano-polyphonic.js','piano-accompaniment.js','written-harmony.js','principal-score.js',
  'piano-timing.js','piano-midi.js','midi-output.js','score-nav.js','omr-review.js','editor-recovery.js','piano-score-editor.js','score-editor.js','score-files.js','photo-omr.js','scan-flow.js','audiveris-scan.js','users-store.js',
  'practica-backup.js','device-backup.js','device-backup.css','recital-recordings.js','recital-recordings.css','users-ui.js','import-revisions.js','catalog-store.js','score-metadata.js','score-difficulty.js','score-cache.js','score-intro.css','Pulso-demo.mid'
];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL.map(file => new Request(new URL(file,BASE),{cache:'reload'})))));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => (key.startsWith('practica-static-') && key !== CACHE)||(key.startsWith('practica-engine-')&&key!==ENGINE_CACHE)).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== BASE.origin || !url.pathname.startsWith(BASE.pathname) || request.headers.has('range')) return;
  const relative = url.pathname.slice(BASE.pathname.length);
  // Large versioned instrument banks are fetched only on first use and
  // remain available offline across ordinary app upgrades.
  if (/^sounds\/(?:msbasic-v1|salamander-v1)\/[a-z-]+\.json$/.test(relative)) {
    event.respondWith((async()=>{
      const key=new URL(relative,BASE).href;let cache;
      try{cache=await caches.open('practica-sample-banks-v1');const saved=await cache.match(key);if(saved)return saved}catch{}
      const response=await fetch(request);
      if(cache&&response.ok&&response.type==='basic')try{await cache.put(key,response.clone())}catch{}
      return response;
    })());return;
  }
  // The bundled engine is immutable under its versioned URL. Retain the
  // downloaded engine across app updates, and use it offline without fetch.
  if (/^engraving\/v1\.2\.1\/webmscore(?:\.js|\.lib(?:\.mem)?\.(?:wasm|data))$/.test(relative)) {
    event.respondWith((async()=>{
      const key=new URL(relative,BASE).href;let cache;
      try{cache=await caches.open(ENGINE_CACHE);const saved=await cache.match(key);if(saved)return saved}catch{}
      const response=await fetch(request);
      if(cache&&response.ok&&response.type==='basic')try{await cache.put(key,response.clone())}catch{}
      return response;
    })());return;
  }

  const navigation = request.mode === 'navigate' && (relative === '' || relative === 'index.html');
  const labNavigation = request.mode === 'navigate' && (relative === 'lab/' || relative === 'lab/index.html');
  if (!navigation && !labNavigation && !SHELL.includes(relative) && !/^(?:sounds|engraving|piano-model|lab)\/[\w./-]+$/.test(relative)) return;
  const key = new URL(navigation ? 'index.html' : labNavigation ? 'lab/index.html' : relative, BASE).href;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(request);
      if (response.ok && response.type === 'basic') {
        try { await cache.put(key,response.clone()); } catch (_) { /* storage may be full */ }
      }
      return response;
    } catch (error) {
      const saved = await cache.match(key);
      if (saved) return saved;
      throw error;
    }
  })());
});
