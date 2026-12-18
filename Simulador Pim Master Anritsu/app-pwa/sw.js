/* Service worker del Simulador PIM Master (PWA).
   Generado por scripts/generar-pwa.js — no editar app-pwa/sw.js a mano.
   Estrategia: todos los archivos de la app se guardan al instalar y se sirven desde la caché
   (funciona sin conexión). Cada versión nueva usa otra caché y borra la anterior. */
'use strict';
const VERSION = '1.2.2-c7d87d19be';
const CACHE = `pim-master-${VERSION}`;
const ARCHIVOS = [
  "./",
  "./assets/img/cal_load.jpg",
  "./assets/img/cal_port.jpg",
  "./assets/img/cal_std.jpg",
  "./assets/img/cal_stdLoadOnPort.jpg",
  "./css/estilos.css",
  "./css/plataforma.css",
  "./css/tailwind.css",
  "./fonts/files/inter-cyrillic-400-normal.woff2",
  "./fonts/files/inter-cyrillic-500-normal.woff2",
  "./fonts/files/inter-cyrillic-600-normal.woff2",
  "./fonts/files/inter-cyrillic-700-normal.woff2",
  "./fonts/files/inter-cyrillic-800-normal.woff2",
  "./fonts/files/inter-cyrillic-ext-400-normal.woff2",
  "./fonts/files/inter-cyrillic-ext-500-normal.woff2",
  "./fonts/files/inter-cyrillic-ext-600-normal.woff2",
  "./fonts/files/inter-cyrillic-ext-700-normal.woff2",
  "./fonts/files/inter-cyrillic-ext-800-normal.woff2",
  "./fonts/files/inter-greek-400-normal.woff2",
  "./fonts/files/inter-greek-500-normal.woff2",
  "./fonts/files/inter-greek-600-normal.woff2",
  "./fonts/files/inter-greek-700-normal.woff2",
  "./fonts/files/inter-greek-800-normal.woff2",
  "./fonts/files/inter-greek-ext-400-normal.woff2",
  "./fonts/files/inter-greek-ext-500-normal.woff2",
  "./fonts/files/inter-greek-ext-600-normal.woff2",
  "./fonts/files/inter-greek-ext-700-normal.woff2",
  "./fonts/files/inter-greek-ext-800-normal.woff2",
  "./fonts/files/inter-latin-400-normal.woff2",
  "./fonts/files/inter-latin-500-normal.woff2",
  "./fonts/files/inter-latin-600-normal.woff2",
  "./fonts/files/inter-latin-700-normal.woff2",
  "./fonts/files/inter-latin-800-normal.woff2",
  "./fonts/files/inter-latin-ext-400-normal.woff2",
  "./fonts/files/inter-latin-ext-500-normal.woff2",
  "./fonts/files/inter-latin-ext-600-normal.woff2",
  "./fonts/files/inter-latin-ext-700-normal.woff2",
  "./fonts/files/inter-latin-ext-800-normal.woff2",
  "./fonts/files/inter-vietnamese-400-normal.woff2",
  "./fonts/files/inter-vietnamese-500-normal.woff2",
  "./fonts/files/inter-vietnamese-600-normal.woff2",
  "./fonts/files/inter-vietnamese-700-normal.woff2",
  "./fonts/files/inter-vietnamese-800-normal.woff2",
  "./fonts/files/jetbrains-mono-cyrillic-400-normal.woff2",
  "./fonts/files/jetbrains-mono-cyrillic-500-normal.woff2",
  "./fonts/files/jetbrains-mono-cyrillic-700-normal.woff2",
  "./fonts/files/jetbrains-mono-cyrillic-ext-400-normal.woff2",
  "./fonts/files/jetbrains-mono-cyrillic-ext-500-normal.woff2",
  "./fonts/files/jetbrains-mono-cyrillic-ext-700-normal.woff2",
  "./fonts/files/jetbrains-mono-greek-400-normal.woff2",
  "./fonts/files/jetbrains-mono-greek-500-normal.woff2",
  "./fonts/files/jetbrains-mono-greek-700-normal.woff2",
  "./fonts/files/jetbrains-mono-latin-400-normal.woff2",
  "./fonts/files/jetbrains-mono-latin-500-normal.woff2",
  "./fonts/files/jetbrains-mono-latin-700-normal.woff2",
  "./fonts/files/jetbrains-mono-latin-ext-400-normal.woff2",
  "./fonts/files/jetbrains-mono-latin-ext-500-normal.woff2",
  "./fonts/files/jetbrains-mono-latin-ext-700-normal.woff2",
  "./fonts/files/jetbrains-mono-vietnamese-400-normal.woff2",
  "./fonts/files/jetbrains-mono-vietnamese-500-normal.woff2",
  "./fonts/files/jetbrains-mono-vietnamese-700-normal.woff2",
  "./fonts/fuentes.css",
  "./iconos/apple-touch-icon.png",
  "./iconos/favicon-32.png",
  "./iconos/icono-192.png",
  "./iconos/icono-512.png",
  "./iconos/icono-maskable-512.png",
  "./index.html",
  "./js/01-datos-estado.js",
  "./js/02-audio.js",
  "./js/03-motor-rf.js",
  "./js/04-medicion-tiempo-real.js",
  "./js/05-grafica-canvas.js",
  "./js/06-interfaz-pantalla.js",
  "./js/07-menus-softkeys.js",
  "./js/08-acciones-medicion.js",
  "./js/09-asistente-calibracion.js",
  "./js/10-teclado-modales.js",
  "./js/11-banco-pruebas-campo.js",
  "./js/12-entrenamiento-guiado.js",
  "./js/13-guardado-reporte.js",
  "./js/14-plataforma.js",
  "./manifest.webmanifest",
  "./pimapp-web.js",
  "./pwa.js"
];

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
