'use strict';
/**
 * Preload (sandbox + contextIsolation): única puerta entre el simulador y el sistema.
 * No se expone Node.js, ni ipcRenderer, ni rutas del disco: solo funciones concretas con argumentos simples.
 *
 * NOTA: los preload en sandbox no pueden hacer require() de archivos locales; por eso la lista de
 * operaciones futuras se repite aquí (debe coincidir con src/main/servicios/futuros.js).
 */
const { contextBridge, ipcRenderer } = require('electron');

const invocar = (canal) => (...args) => ipcRenderer.invoke(canal, ...args);

const OPERACIONES = {
  alumnos: ['listar', 'obtener', 'crear', 'actualizar', 'eliminar', 'activo', 'establecerActivo'],
  practicas: ['iniciar', 'actualizar', 'finalizar', 'listar', 'obtener', 'eliminar', 'exportarCsv'],
  // Futuras (hoy responden NO_IMPLEMENTADO)
  evaluaciones: ['registrar', 'listar'],
  progreso: ['guardar', 'cargar'],
  informes: ['generarPdf'],
};

const PANELES = ['alumnos', 'historial'];

const api = {
  esEscritorio: true,
  info: invocar('app:info'),
  almacen: {
    leer: invocar('almacen:leer'),
    guardar: invocar('almacen:guardar'),
    borrar: invocar('almacen:borrar'),
    claves: invocar('almacen:claves'),
  },
  documentacion: {
    listar: invocar('docs:listar'),
    abrir: invocar('docs:abrir'),
  },
  /** El menú de la aplicación pide abrir un panel ('alumnos' | 'historial'). */
  alAbrirPanel: (callback) => {
    if (typeof callback !== 'function') return;
    ipcRenderer.on('plataforma:abrir', (_evento, panel) => {
      if (PANELES.includes(panel)) callback(panel);
    });
  },
  /** Cambio de modo de pantallas: { dos:false } o { dos:true, analizador:'izq'|'der', fraccion:0–1 }. */
  alCambiarPantallas: (callback) => {
    if (typeof callback !== 'function') return;
    ipcRenderer.on('plataforma:pantallas', (_evento, m) => {
      if (!m || m.dos !== true) { callback({ dos: false }); return; }
      const fraccion = Number(m.fraccion);
      callback({
        dos: true,
        analizador: m.analizador === 'der' ? 'der' : 'izq',
        fraccion: Number.isFinite(fraccion) ? Math.min(0.9, Math.max(0.1, fraccion)) : 0.5,
      });
    });
  },
};

for (const [modulo, ops] of Object.entries(OPERACIONES)) {
  api[modulo] = Object.fromEntries(ops.map((op) => [op, invocar(`${modulo}:${op}`)]));
}

contextBridge.exposeInMainWorld('pimApp', api);
