'use strict';
/**
 * Eventos del instalador Squirrel.Windows (sustituye al paquete obsoleto electron-squirrel-startup).
 * Durante la instalación/actualización/desinstalación Squirrel lanza la app con --squirrel-*;
 * hay que crear o eliminar los accesos directos (Escritorio y Menú Inicio) y salir enseguida.
 * Devuelve true si la app debe cerrarse sin abrir ventanas.
 */
const path = require('node:path');
const { spawn } = require('node:child_process');
const { app } = require('electron');

function gestionarEventoSquirrel() {
  if (process.platform !== 'win32') return false;
  const evento = process.argv[1];
  if (!evento || !evento.startsWith('--squirrel-')) return false;

  const updateExe = path.resolve(path.dirname(process.execPath), '..', 'Update.exe');
  const exe = path.basename(process.execPath);
  const ejecutarUpdate = (args) => {
    try {
      spawn(updateExe, args, { detached: true }).on('close', () => app.quit());
    } catch {
      app.quit();
    }
  };

  switch (evento) {
    case '--squirrel-install':
    case '--squirrel-updated':
      ejecutarUpdate(['--createShortcut', exe]);
      return true;
    case '--squirrel-uninstall':
      ejecutarUpdate(['--removeShortcut', exe]);
      return true;
    case '--squirrel-obsolete':
      app.quit();
      return true;
    default:
      return false; // --squirrel-firstrun: abrir la app normalmente
  }
}

module.exports = { gestionarEventoSquirrel };
