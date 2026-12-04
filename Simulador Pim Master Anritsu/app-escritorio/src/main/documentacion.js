'use strict';
/**
 * Documentación Anritsu ("Manual_Pim Master Anritsu"): listado y apertura en un visor PDF interno
 * (Chromium) servido por app://manuales/. Solo se pueden abrir archivos .pdf que existan en esa carpeta.
 */
const fs = require('node:fs');
const path = require('node:path');
const { BrowserWindow, shell } = require('electron');
const { rutas } = require('./rutas');
const { ORIGEN_MANUALES } = require('./protocolo');

function listarManuales() {
  try {
    return fs
      .readdirSync(rutas.manuales, { withFileTypes: true })
      .filter((e) => e.isFile() && e.name.toLowerCase().endsWith('.pdf'))
      .map((e) => ({ archivo: e.name, titulo: e.name.replace(/\.pdf$/i, '') }))
      .sort((a, b) => a.titulo.localeCompare(b.titulo, 'es'));
  } catch {
    return [];
  }
}

function esManualValido(archivo) {
  return typeof archivo === 'string' && listarManuales().some((m) => m.archivo === archivo);
}

const ventanasAbiertas = new Map();

function abrirManual(archivo, ventanaPadre) {
  if (!esManualValido(archivo)) return false;
  const existente = ventanasAbiertas.get(archivo);
  if (existente && !existente.isDestroyed()) {
    existente.focus();
    return true;
  }
  const win = new BrowserWindow({
    width: 1100,
    height: 850,
    title: archivo.replace(/\.pdf$/i, ''),
    icon: rutas.icono,
    autoHideMenuBar: true,
    backgroundColor: '#0f172a',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      plugins: true, // visor PDF integrado de Chromium
      spellcheck: false,
    },
  });
  ventanasAbiertas.set(archivo, win);
  win.on('closed', () => ventanasAbiertas.delete(archivo));
  win.loadURL(`${ORIGEN_MANUALES}/${encodeURIComponent(archivo)}`);
  return true;
}

function abrirCarpetaManuales() {
  return shell.openPath(rutas.manuales).then((error) => !error);
}

module.exports = { listarManuales, abrirManual, abrirCarpetaManuales, esManualValido, rutaManual: (a) => path.join(rutas.manuales, a) };
