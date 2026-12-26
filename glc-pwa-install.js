(function () {
  var wrappers = Array.prototype.slice.call(document.querySelectorAll('[data-pwa-install-wrap]'));
  if (!wrappers.length) return;

  var ua = navigator.userAgent || '';
  var isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/i.test(ua);
  var iosSafari = isIOS && isSafari;
  var deferredPrompt = null;
  var displayMode = window.matchMedia ? window.matchMedia('(display-mode: standalone)') : null;

  function installed() {
    return (displayMode && displayMode.matches) || navigator.standalone === true;
  }
  function setVisible(visible) {
    wrappers.forEach(function (wrap) { wrap.hidden = !visible; });
    document.body.classList.toggle('has-pwa-install', visible);
  }
  function hideIfInstalled() { if (installed()) setVisible(false); }

  wrappers.forEach(function (wrap) {
    var button = wrap.querySelector('[data-pwa-install-button]');
    var hint = wrap.querySelector('[data-pwa-install-hint]');
    if (!button) return;
    button.addEventListener('click', async function () {
      if (iosSafari) {
        if (hint) hint.hidden = !hint.hidden;
        return;
      }
      if (!deferredPrompt) return;
      var promptEvent = deferredPrompt;
      deferredPrompt = null;
      try {
        await promptEvent.prompt();
        var choice = await promptEvent.userChoice;
        if (choice && (choice.outcome === 'accepted' || choice.outcome === 'dismissed')) setVisible(false);
      } catch (_) { setVisible(false); }
    });
  });

  if (installed()) { setVisible(false); return; }
  if (iosSafari) setVisible(true);

  window.addEventListener('beforeinstallprompt', function (event) {
    if (installed()) return;
    event.preventDefault();
    deferredPrompt = event;
    setVisible(true);
  });
  window.addEventListener('appinstalled', function () { setVisible(false); });
  if (displayMode && displayMode.addEventListener) displayMode.addEventListener('change', hideIfInstalled);
})();
