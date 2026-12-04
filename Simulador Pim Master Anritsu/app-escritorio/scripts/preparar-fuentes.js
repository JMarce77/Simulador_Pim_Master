'use strict';
/**
 * Copia las fuentes Inter y JetBrains Mono (paquetes @fontsource, licencia SIL OFL 1.1) a
 * src/renderer/fonts para que la app no dependa de Google Fonts y funcione sin conexión.
 * Pesos usados por el simulador: Inter 400–800, JetBrains Mono 400/500/700.
 * Uso: npm run fuentes   (tras npm install)
 */
const fs = require('node:fs');
const path = require('node:path');

const DESTINO = path.join(__dirname, '..', 'src', 'renderer', 'fonts');
const FAMILIAS = [
  { paquete: '@fontsource/inter', pesos: [400, 500, 600, 700, 800] },
  { paquete: '@fontsource/jetbrains-mono', pesos: [400, 500, 700] },
];

fs.rmSync(DESTINO, { recursive: true, force: true });
fs.mkdirSync(path.join(DESTINO, 'files'), { recursive: true });

let css = '/* Fuentes locales (offline). Generado por scripts/preparar-fuentes.js — SIL Open Font License 1.1 */\n';
for (const { paquete, pesos } of FAMILIAS) {
  const base = path.dirname(require.resolve(`${paquete}/package.json`));
  for (const peso of pesos) {
    const hoja = fs.readFileSync(path.join(base, `${peso}.css`), 'utf8');
    // Solo woff2 (Chromium lo soporta); se copian los archivos referenciados.
    const limpia = hoja.replace(/,\s*url\(\.\/files\/[^)]+\.woff\)\s*format\('woff'\)/g, '');
    for (const [, archivo] of limpia.matchAll(/url\(\.\/files\/([^)]+\.woff2)\)/g)) {
      fs.copyFileSync(path.join(base, 'files', archivo), path.join(DESTINO, 'files', archivo));
    }
    css += `\n/* ${paquete} ${peso} */\n${limpia}\n`;
  }
  const licencia = ['LICENSE', 'LICENSE.md', 'OFL.txt'].map((n) => path.join(base, n)).find((p) => fs.existsSync(p));
  if (licencia) fs.copyFileSync(licencia, path.join(DESTINO, `LICENCIA-${path.basename(base)}.txt`));
}
fs.writeFileSync(path.join(DESTINO, 'fuentes.css'), css);
console.log('Fuentes copiadas en', DESTINO, '—', fs.readdirSync(path.join(DESTINO, 'files')).length, 'archivos woff2');
