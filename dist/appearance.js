/* Device-level presentation preferences. Music notation and score data are not changed. */
(()=>{'use strict';
const key='practica.appearance.v1', root=document.documentElement;
const defaults={theme:'auto',text:'100',contrast:'auto',transparency:'auto',motion:'auto'};
const choices={theme:['auto','light','dark'],text:['100','115','130','150','200'],contrast:['auto','high'],transparency:['auto','reduce'],motion:['auto','reduce']};
function read(){try{const raw=JSON.parse(localStorage.getItem(key)||'{}');return Object.fromEntries(Object.entries(defaults).map(([k,v])=>[k,choices[k].includes(raw?.[k])?raw[k]:v]));}catch{return {...defaults};}}
let prefs=read();
const media={dark:matchMedia('(prefers-color-scheme: dark)'),contrast:matchMedia('(prefers-contrast: more)'),transparency:matchMedia('(prefers-reduced-transparency: reduce)'),motion:matchMedia('(prefers-reduced-motion: reduce)'),forced:matchMedia('(forced-colors: active)')};
function apply(){
 const dark=prefs.theme==='dark'||prefs.theme==='auto'&&media.dark.matches;
 root.dataset.appearance=dark?'dark':'light';
 root.dataset.appearanceContrast=prefs.contrast==='high'||media.contrast.matches||media.forced.matches?'high':'normal';
 root.dataset.appearanceTransparency=prefs.transparency==='reduce'||media.transparency.matches?'reduce':'normal';
 root.dataset.appearanceMotion=prefs.motion==='reduce'||media.motion.matches?'reduce':'normal';
 root.dataset.appearanceText=prefs.text;
 root.style.setProperty('--appearance-font',prefs.text+'%');
 root.style.colorScheme=dark?'dark':'light';
 document.dispatchEvent(new CustomEvent('practicaappearancechange',{detail:{...prefs}}));
}
for(const mq of Object.values(media)){if(mq.addEventListener)mq.addEventListener('change',apply);else mq.addListener?.(apply);}
apply();
function mount(){
 const d=document.getElementById('micSettingsDialog');if(!d||d.querySelector('#settingsTab-appearance'))return;
 const tab=document.createElement('button');tab.type='button';tab.className='settings-tab';tab.id='settingsTab-appearance';tab.dataset.settingsTab='appearance';tab.setAttribute('aria-controls','settingsPane-appearance');tab.setAttribute('aria-pressed','false');
 tab.innerHTML='<svg class="settings-tab-icon" data-lucide="sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="4" /><path d="M12 2v2" /><path d="M12 20v2" /><path d="m4.93 4.93 1.41 1.41" /><path d="m17.66 17.66 1.41 1.41" /><path d="M2 12h2" /><path d="M20 12h2" /><path d="m6.34 17.66-1.41 1.41" /><path d="m19.07 4.93-1.41 1.41" /></svg><span class="settings-tab-copy"><strong>Aspecto y accesibilidad</strong><small>Tema, texto y efectos visuales</small></span><span class="settings-tab-chevron" aria-hidden="true"><svg data-lucide="chevron-right" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="m9 18 6-6-6-6" /></svg></span>';
 d.querySelector('.settings-tabs').insertBefore(tab,d.querySelector('#settingsTab-backup'));
 const pane=document.createElement('div');pane.id='settingsPane-appearance';pane.className='settings-pane';pane.dataset.settingsPane='appearance';pane.setAttribute('role','region');pane.setAttribute('aria-labelledby',tab.id);pane.hidden=true;
 pane.innerHTML='<header class="settings-pane-header"><h3>Aspecto y accesibilidad</h3><p>Personaliza la interfaz sin cambiar la partitura ni la puntuación.</p><span class="settings-scope">En este dispositivo</span></header><section class="settings-card"><h4>Aspecto</h4><label class="appearance-field" for="appearanceTheme">Tema<select id="appearanceTheme"><option value="auto">Automático (sistema)</option><option value="light">Claro</option><option value="dark">Oscuro</option></select></label><p class="small muted">La partitura conserva el fondo blanco y el teclado mantiene sus colores musicales.</p><label class="appearance-field" for="appearanceText">Tamaño de texto<select id="appearanceText"><option value="100">Normal · 100 %</option><option value="115">115 %</option><option value="130">130 %</option><option value="150">150 %</option><option value="200">200 %</option></select></label></section><section class="settings-card"><h4>Ayudas visuales</h4><label class="appearance-field" for="appearanceContrast">Contraste<select id="appearanceContrast"><option value="auto">Según el sistema</option><option value="high">Alto contraste</option></select></label><label class="appearance-field" for="appearanceTransparency">Transparencias<select id="appearanceTransparency"><option value="auto">Según el sistema</option><option value="reduce">Reducir transparencias</option></select></label><label class="appearance-field" for="appearanceMotion">Movimiento<select id="appearanceMotion"><option value="auto">Según el sistema</option><option value="reduce">Reducir efectos</option></select></label><p class="small muted">Se reducen animaciones decorativas; el desplazamiento necesario para seguir la música se conserva.</p></section><p id="appearanceStatus" class="small muted" role="status">Los cambios se aplican al guardar.</p>';
 d.querySelector('.settings-panes').append(pane);
 const fields=Object.fromEntries(Object.keys(defaults).map(k=>[k,document.getElementById('appearance'+k[0].toUpperCase()+k.slice(1))]));
 const draft=()=>Object.fromEntries(Object.keys(fields).map(k=>[k,fields[k].value]));
 const restore=()=>{prefs=read();for(const k in fields)fields[k].value=prefs[k];};
 restore();
 // Let the existing reading-tab handler stop input tests/calibration and reset the scroll position.
 tab.addEventListener('click',()=>{d.querySelector('#settingsTab-reading').click();for(const b of d.querySelectorAll('[data-settings-tab]'))b.setAttribute('aria-pressed',String(b===tab));for(const p of d.querySelectorAll('[data-settings-pane]'))p.hidden=p!==pane;d.dataset.settingsScreen='detail';d.querySelector('.settings-panes').scrollTop=0;});
 document.getElementById('micSettingsOpen').addEventListener('click',restore,true);
 // The original settings handler closes its dialog only after a successful save.
 document.getElementById('micSettingsSave').addEventListener('click',()=>{if(d.open)return;const next=draft();try{localStorage.setItem(key,JSON.stringify(next));prefs=next;apply();}catch{restore();apply();}});
 d.addEventListener('close',restore);
}
window.PracticaAppearance={get:()=>({...prefs}),reduceMotion:()=>root.dataset.appearanceMotion==='reduce'};
const startWhenReady=()=>Promise.resolve(window.PracticaAppReady).then(mount);if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',startWhenReady,{once:true});else startWhenReady();
})();
