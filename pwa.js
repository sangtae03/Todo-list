(function () {
  'use strict';

  if (!('serviceWorker' in navigator)) return;

  // Service Worker requires secure context (https or localhost).
  window.addEventListener('load', function () {
    navigator.serviceWorker
      .register('./sw.js', { scope: './' })
      .catch(function () {
        // ignore registration failures (e.g., file://, insecure origin)
      });
  });
})();

