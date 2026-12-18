/* PWA: registra el service worker (modo sin conexión) y avisa cuando hay una versión nueva.
   No interviene en el simulador. */
(() => {
  'use strict';
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;

  const habiaControlador = !!navigator.serviceWorker.controller;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('[PWA] Sin modo offline:', e.message));
  });

  // Versión nueva instalada mientras la app estaba abierta → aviso para recargar (no se recarga sola
  // para no perder el progreso del escenario en curso).
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!habiaControlador || document.getElementById('pwaAviso')) return;
    const aviso = document.createElement('button');
    aviso.id = 'pwaAviso';
    aviso.type = 'button';
    aviso.textContent = '🔄 Nueva versión del simulador disponible — pulse para actualizar';
    aviso.style.cssText = 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:80;' +
      'background:#0c4a6e;color:#e0f2fe;border:1px solid #38bdf8;border-radius:10px;padding:10px 16px;' +
      'font:600 13px Inter,system-ui,sans-serif;box-shadow:0 10px 25px rgb(0 0 0 / .5);cursor:pointer';
    aviso.addEventListener('click', () => location.reload());
    document.body.append(aviso);
  });
})();
