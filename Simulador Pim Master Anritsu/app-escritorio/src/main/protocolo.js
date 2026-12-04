'use strict';
/**
 * Protocolo propio "app://" para servir los recursos locales de forma segura (recomendación de Electron
 * frente a file://):
 *   app://simulador/...  → src/renderer (HTML, CSS, JS, imágenes, fuentes)
 *   app://manuales/...   → PDF de la carpeta "Manual_Pim Master Anritsu"
 * Cualquier otra ruta o intento de salir de la carpeta base (../) se rechaza.
 */
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { protocol, net } = require('electron');
const { rutas } = require('./rutas');

const ESQUEMA = 'app';
const ORIGEN_SIMULADOR = `${ESQUEMA}://simulador`;
const ORIGEN_MANUALES = `${ESQUEMA}://manuales`;

// Política de seguridad de contenido. 'script-src-attr unsafe-inline' es imprescindible para conservar
// los onclick/onchange inline del simulador original; los <script> inline siguen bloqueados.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "script-src-attr 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "media-src 'self' blob: data:",
  "object-src 'none'",
  "frame-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

/** Debe llamarse antes de app.whenReady(). */
function registrarEsquemaPrivilegiado() {
  protocol.registerSchemesAsPrivileged([
    { scheme: ESQUEMA, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
  ]);
}

function resolverDentroDe(base, pathname) {
  let relativo;
  try {
    relativo = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (relativo === '/' || relativo === '') relativo = '/index.html';
  const destino = path.resolve(base, '.' + relativo);
  const baseNormal = path.resolve(base) + path.sep;
  return destino.startsWith(baseNormal) ? destino : null;
}

function registrarManejador() {
  protocol.handle(ESQUEMA, async (peticion) => {
    const url = new URL(peticion.url);
    const base = url.host === 'simulador' ? rutas.renderer : url.host === 'manuales' ? rutas.manuales : null;
    if (!base) return new Response('No encontrado', { status: 404 });

    const destino = resolverDentroDe(base, url.pathname);
    if (!destino) return new Response('Acceso denegado', { status: 403 });

    let respuesta;
    try {
      respuesta = await net.fetch(pathToFileURL(destino).toString());
    } catch {
      return new Response('No encontrado', { status: 404 });
    }
    const cabeceras = new Headers(respuesta.headers);
    cabeceras.set('X-Content-Type-Options', 'nosniff');
    // Archivos locales: sin caché, para que tras actualizar la app nunca se use una versión anterior.
    cabeceras.set('Cache-Control', 'no-cache');
    if (url.host === 'simulador') cabeceras.set('Content-Security-Policy', CSP);
    return new Response(respuesta.body, { status: respuesta.status, headers: cabeceras });
  });
}

module.exports = { registrarEsquemaPrivilegiado, registrarManejador, ORIGEN_SIMULADOR, ORIGEN_MANUALES, CSP };
