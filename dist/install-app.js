(() => {
  const button = document.getElementById('installPractice');
  if (!button) return;
  const standalone = window.matchMedia('(display-mode: standalone)');
  const installed = () => standalone.matches || navigator.standalone === true;
  let invitation = null;
  const android = /Android/i.test(navigator.userAgent);
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (apple) {
    const title = button.querySelector('strong'), subtitle = button.querySelector('small');
    if(title)title.textContent = 'Añadir a pantalla de inicio';
    if(subtitle)subtitle.textContent = 'Instalar como app web en iPhone o iPad.';
  }
  function paint() {
    button.hidden = installed() || !(invitation || android || apple);
  }
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    invitation = event;
    paint();
  });
  window.addEventListener('appinstalled', () => { invitation = null; button.hidden = true; });
  if (standalone.addEventListener) standalone.addEventListener('change', paint);
  else if (standalone.addListener) standalone.addListener(paint);
  button.addEventListener('click', async () => {
    if (installed()) return;
    if (invitation) {
      const current = invitation;
      invitation = null;
      try {
        await current.prompt();
        if ((await current.userChoice).outcome === 'accepted') {
          button.hidden = true;
          return;
        }
      } catch (_) { /* the browser menu is still available */ }
      paint();
    } else {
      const dialog = document.getElementById('installPracticeHelp');
      const instructions = document.getElementById('installPracticeInstructions');
      instructions.textContent = apple
        ? 'En Safari, pulsa Compartir (el icono de cuadrado con flecha hacia arriba). Elige Añadir a pantalla de inicio; si no aparece, busca la acción en Editar acciones. Activa Abrir como app web si aparece y confirma con Añadir. Si utilizas otro navegador y no ves esta opción, abre Práctica en Safari.'
        : 'Abre Práctica en Chrome, pulsa el menú de tres puntos (⋮) y elige Instalar aplicación o Añadir a pantalla de inicio.';
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else window.alert(instructions.textContent);
    }
  });
  paint();
  // Cache only unauthenticated public app assets; a private deployment must
  // keep its access checks on each navigation. The manifest works on both.
  if ('serviceWorker' in navigator && window.isSecureContext &&
      (location.hostname === 'javisori92.github.io' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('./sw.js', {scope:'./', updateViaCache:'none'}).catch(() => {});
  }
})();
