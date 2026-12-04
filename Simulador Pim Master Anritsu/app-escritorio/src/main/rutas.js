'use strict';
/**
 * Resolución centralizada de rutas (desarrollo, instalado con Squirrel y modo portable).
 *
 *  - renderer : HTML/CSS/JS del simulador (dentro de app.asar cuando está empaquetado).
 *  - manuales : PDF de "Manual_Pim Master Anritsu" (resources/manuales cuando está empaquetado).
 *  - datos    : datos persistentes del usuario (configuración, ventana y, en el futuro, alumnos/prácticas).
 *
 * Modo portable: si la app empaquetada NO se ha instalado con Squirrel (no existe ..\Update.exe junto al
 * ejecutable), los datos se guardan en la carpeta "datos" al lado del .exe, para poder llevarla en un USB.
 * Si esa carpeta no se puede escribir, se usa la carpeta estándar de Windows (%APPDATA%).
 */
const path = require('node:path');
const fs = require('node:fs');
const { app } = require('electron');

const RAIZ_APP = path.join(__dirname, '..', '..'); // carpeta que contiene package.json (o app.asar)

function esInstalacionSquirrel() {
  return fs.existsSync(path.join(path.dirname(process.execPath), '..', 'Update.exe'));
}

function carpetaEscribible(dir) {
  try {
    fs.mkdirSync(dir, { recursive: true });
    const prueba = path.join(dir, '.prueba_escritura');
    fs.writeFileSync(prueba, 'ok');
    fs.unlinkSync(prueba);
    return true;
  } catch {
    return false;
  }
}

/** Debe llamarse ANTES de app.whenReady(): fija userData en modo portable. Devuelve el modo usado. */
function configurarCarpetaDatos() {
  if (!app.isPackaged) return 'desarrollo';
  if (esInstalacionSquirrel()) return 'instalada';
  const datosPortables = path.join(path.dirname(process.execPath), 'datos');
  if (carpetaEscribible(datosPortables)) {
    app.setPath('userData', datosPortables);
    app.setPath('sessionData', path.join(datosPortables, 'sesion'));
    return 'portable';
  }
  return 'portable-sin-escritura';
}

const rutas = {
  get renderer() {
    return path.join(RAIZ_APP, 'src', 'renderer');
  },
  get preload() {
    return path.join(RAIZ_APP, 'src', 'preload', 'preload.js');
  },
  get icono() {
    return path.join(RAIZ_APP, 'src', 'renderer', 'assets', 'app', 'icono.png');
  },
  get manuales() {
    // Empaquetada: resources/manuales (extraResource). Desarrollo: recursos/manuales del proyecto.
    return app.isPackaged
      ? path.join(process.resourcesPath, 'manuales')
      : path.join(RAIZ_APP, 'recursos', 'manuales');
  },
  get datos() {
    return app.getPath('userData');
  },
};

module.exports = { rutas, configurarCarpetaDatos, esInstalacionSquirrel };
