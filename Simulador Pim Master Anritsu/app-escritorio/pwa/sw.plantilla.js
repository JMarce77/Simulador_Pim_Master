/* Service worker del Simulador PIM Master (PWA).
   Generado por scripts/generar-pwa.js — no editar app-pwa/sw.js a mano.
   Estrategia: todos los archivos de la app se guardan al instalar y se sirven desde la caché
   (funciona sin conexión). Cada versión nueva usa otra caché y borra la anterior. */
'use strict';
const VERSION = '__VERSION__';
const CACHE = `pim-master-${VERSION}`;
const ARCHIVOS = __ARCHIVOS__;

self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(ARCHIVOS.map((a) => new Request(a, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(claves.filter((k) => k.startsWith('pim-master-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (evento) => {
  const peticion = evento.request;
  if (peticion.method !== 'GET' || new URL(peticion.url).origin !== self.location.origin) return;
  evento.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // La página se busca sin parámetros (?source=pwa, etc.) para que abra también sin conexión.
    const enCache = await cache.match(peticion, { ignoreSearch: peticion.mode === 'navigate' });
    if (enCache) return enCache;
    if (peticion.mode === 'navigate') {
      const inicio = await cache.match('./index.html');
      if (inicio) return inicio;
    }
    return fetch(peticion);
  })());
});
