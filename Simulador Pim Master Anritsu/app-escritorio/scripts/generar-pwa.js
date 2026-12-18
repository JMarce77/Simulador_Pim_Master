'use strict';
/**
 * Genera la versión PWA (app web instalable en tablet y móvil, funciona sin conexión) en ../app-pwa
 * a partir de los MISMOS archivos del simulador que usa la app de escritorio (src/renderer).
 * El simulador no se modifica: solo se cambia la cabecera de index.html (manifiesto, iconos y registro
 * del service worker) y se añade pimapp-web.js, que da a 14-plataforma.js (alumnos e historial) la misma
 * interfaz window.pimApp que el escritorio, con los mismos servicios y los datos en IndexedDB.
 *
 * Uso:  node scripts/generar-pwa.js
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const RAIZ = path.join(__dirname, '..');
const ORIGEN = path.join(RAIZ, 'src', 'renderer');
const PLANTILLAS = path.join(RAIZ, 'pwa');
const DESTINO = path.join(RAIZ, '..', 'app-pwa');
const MARCA = '.generado-por-generar-pwa';
const version = require(path.join(RAIZ, 'package.json')).version;

// Solo se borra la carpeta de destino si la creó este script (evita borrar algo ajeno por error).
if (fs.existsSync(DESTINO)) {
  if (!fs.existsSync(path.join(DESTINO, MARCA))) {
    console.error(`La carpeta ${DESTINO} existe y no la generó este script. No se toca.`);
    process.exit(1);
  }
  fs.rmSync(DESTINO, { recursive: true, force: true });
}
fs.mkdirSync(DESTINO, { recursive: true });

// 1. Archivos del simulador (incluidos 14-plataforma.js y plataforma.css: alumnos e historial)
const EXCLUIDOS = new Set(['index.html']);
const excluidoCarpeta = (rel) => rel.startsWith('assets/app/');
function copiarArbol(dir, rel = '') {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) { copiarArbol(path.join(dir, e.name), r); continue; }
    if (EXCLUIDOS.has(r) || excluidoCarpeta(r)) continue;
    fs.mkdirSync(path.join(DESTINO, rel), { recursive: true });
    fs.copyFileSync(path.join(dir, e.name), path.join(DESTINO, r));
  }
}
copiarArbol(ORIGEN);

// 2. Archivos propios de la PWA
fs.cpSync(path.join(PLANTILLAS, 'iconos'), path.join(DESTINO, 'iconos'), { recursive: true });
fs.copyFileSync(path.join(PLANTILLAS, 'manifest.webmanifest'), path.join(DESTINO, 'manifest.webmanifest'));
fs.copyFileSync(path.join(PLANTILLAS, 'pwa.js'), path.join(DESTINO, 'pwa.js'));
// pimapp-web.js: window.pimApp del navegador con los MISMOS servicios del escritorio (src/main/servicios)
const SERVICIOS = path.join(RAIZ, 'src', 'main', 'servicios');
const modulos = ['validacion', 'futuros', 'alumnos', 'practicas', 'copia'].map((m) => {
  const codigo = fs.readFileSync(path.join(SERVICIOS, `${m}.js`), 'utf8').replace(/\r\n/g, '\n');
  return `    './${m}': function (module, exports, require) { // src/main/servicios/${m}.js\n${codigo}\n    },`;
}).join('\n');
const adaptador = fs.readFileSync(path.join(PLANTILLAS, 'pimapp-web.plantilla.js'), 'utf8').replace(/\r\n/g, '\n');
if (!adaptador.includes('/*__SERVICIOS__*/') || !adaptador.includes('__VERSION__')) throw new Error('Plantilla pimapp-web incompleta');
fs.writeFileSync(path.join(DESTINO, 'pimapp-web.js'),
  adaptador.replace('__VERSION__', version).replace('/*__SERVICIOS__*/', () => modulos));
fs.writeFileSync(path.join(DESTINO, '.nojekyll'), ''); // GitHub Pages: servir tal cual
fs.writeFileSync(path.join(DESTINO, MARCA), `Carpeta generada por app-escritorio/scripts/generar-pwa.js (v${version}). Se regenera entera.\n`);

// 3. index.html: mismo cuerpo; cabecera adaptada a PWA
function reemplazar(texto, buscado, nuevo) {
  if (!texto.includes(buscado)) throw new Error(`No se encontró en index.html: ${buscado.slice(0, 70)}`);
  return texto.replace(buscado, nuevo);
}
const htmlOriginal = fs.readFileSync(path.join(ORIGEN, 'index.html'), 'utf8');
const finDeLinea = htmlOriginal.includes('\r\n') ? '\r\n' : '\n';
let html = htmlOriginal.replace(/\r\n/g, '\n');
html = reemplazar(html,
  '<!-- Versión escritorio (Electron): política de seguridad y fuentes locales en lugar de Google Fonts (funciona sin conexión). -->',
  '<!-- Versión PWA (tablet/móvil, instalable, sin conexión): política de seguridad y fuentes locales. -->');
html = reemplazar(html, "connect-src 'self';", "connect-src 'self'; worker-src 'self'; manifest-src 'self';");
html = reemplazar(html, '  <script src="js/14-plataforma.js"></script><!-- escritorio: alumnos e historial (no modifica 01-13) -->\n',
  '  <script src="pimapp-web.js"></script><!-- PWA: alumnos e historial guardados en el navegador (IndexedDB) -->\n' +
  '  <script src="js/14-plataforma.js"></script><!-- alumnos e historial (no modifica 01-13) -->\n' +
  '  <script src="pwa.js"></script><!-- PWA: modo sin conexión (no interviene en el simulador) -->\n');
html = reemplazar(html, '</title>\n', `</title>
  <meta name="description" content="Simulador de entrenamiento del analizador PIM Anritsu MW82119B-0900 con Site Master. Funciona sin conexión.">
  <meta name="theme-color" content="#0b1220">
  <link rel="manifest" href="manifest.webmanifest">
  <link rel="icon" type="image/png" sizes="32x32" href="iconos/favicon-32.png">
  <link rel="apple-touch-icon" href="iconos/apple-touch-icon.png">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-title" content="PIM Master">
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
`);
if (html.indexOf('pimapp-web.js') > html.indexOf('js/14-plataforma.js')) throw new Error('pimapp-web.js debe cargarse antes que 14-plataforma.js');
fs.writeFileSync(path.join(DESTINO, 'index.html'), html.replace(/\n/g, finDeLinea));

// 4. Service worker con la lista completa de archivos y una versión que cambia con el contenido
const archivos = [];
(function listar(dir, rel = '') {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) listar(path.join(dir, e.name), r);
    else if (!e.name.startsWith('.') && !/^LICENCIA/.test(e.name)) archivos.push(r);
  }
})(DESTINO);
archivos.sort();
const huella = crypto.createHash('sha256');
for (const a of archivos) huella.update(a).update(fs.readFileSync(path.join(DESTINO, a)));
const versionCache = `${version}-${huella.digest('hex').slice(0, 10)}`;
const lista = ['./', ...archivos.map((a) => `./${a}`)];
const sw = fs.readFileSync(path.join(PLANTILLAS, 'sw.plantilla.js'), 'utf8')
  .replace('__VERSION__', versionCache)
  .replace('__ARCHIVOS__', JSON.stringify(lista, null, 2));
fs.writeFileSync(path.join(DESTINO, 'sw.js'), sw);

const total = archivos.reduce((s, a) => s + fs.statSync(path.join(DESTINO, a)).size, 0);
console.log(`PWA generada en ${DESTINO}`);
console.log(`  versión de caché: ${versionCache}`);
console.log(`  ${archivos.length} archivos en caché sin conexión, ${(total / 1024 / 1024).toFixed(2)} MB`);
