'use strict';
/**
 * Canales IPC expuestos al simulador a través del preload (window.pimApp).
 * Todas las peticiones se validan: solo se aceptan desde la página del simulador (app://simulador).
 */
const path = require('node:path');
const { ipcMain, app, dialog, BrowserWindow } = require('electron');
const { Almacen } = require('./almacen');
const { rutas } = require('./rutas');
const { ORIGEN_SIMULADOR } = require('./protocolo');
const documentacion = require('./documentacion');
const { SERVICIOS, CAPACIDADES } = require('./servicios/futuros');
const { ServicioAlumnos } = require('./servicios/alumnos');
const { ServicioPracticas } = require('./servicios/practicas');
const { ErrorValidacion } = require('./servicios/validacion');

function origenPermitido(evento) {
  const url = evento.senderFrame && evento.senderFrame.url;
  return typeof url === 'string' && url.startsWith(`${ORIGEN_SIMULADOR}/`);
}

function manejar(canal, fn) {
  ipcMain.handle(canal, async (evento, ...args) => {
    if (!origenPermitido(evento)) throw new Error('Origen no autorizado');
    try {
      return await fn(evento, ...args);
    } catch (err) {
      // Los errores de validación llegan al alumno/instructor tal cual; el resto, genéricos.
      if (err instanceof ErrorValidacion) throw new Error(err.message);
      console.error(`[ipc ${canal}]`, err);
      throw new Error('Error interno al guardar los datos');
    }
  });
}

function registrarIpc({ modoDatos, almacenConfig }) {
  const almacenUsuario = new Almacen(rutas.datos, 'datos-usuario');
  let alumnos = null;
  const practicas = new ServicioPracticas(rutas.datos, () => alumnos, app.getVersion());
  alumnos = new ServicioAlumnos(rutas.datos, almacenConfig, () => practicas);

  manejar('app:info', () => ({
    nombre: app.getName(),
    version: app.getVersion(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    modoDatos,
    capacidades: CAPACIDADES,
  }));

  // Almacenamiento local persistente genérico (clave → valor JSON)
  manejar('almacen:leer', (_e, clave) => almacenUsuario.leer(clave));
  manejar('almacen:guardar', (_e, clave, valor) => almacenUsuario.guardar(clave, valor));
  manejar('almacen:borrar', (_e, clave) => almacenUsuario.borrar(clave));
  manejar('almacen:claves', () => almacenUsuario.claves());

  // Documentación Anritsu
  manejar('docs:listar', () => documentacion.listarManuales());
  manejar('docs:abrir', (_e, archivo) => documentacion.abrirManual(archivo));

  // Registro de alumnos
  manejar('alumnos:listar', () => alumnos.listar());
  manejar('alumnos:obtener', (_e, id) => alumnos.obtener(id));
  manejar('alumnos:crear', (_e, datos) => alumnos.crear(datos));
  manejar('alumnos:actualizar', (_e, id, cambios) => alumnos.actualizar(id, cambios));
  manejar('alumnos:eliminar', (_e, id) => alumnos.eliminar(id));
  manejar('alumnos:activo', () => alumnos.activo());
  manejar('alumnos:establecerActivo', (_e, id) => alumnos.establecerActivo(id));

  // Historial de prácticas
  manejar('practicas:iniciar', (_e, datos) => practicas.iniciar(datos));
  manejar('practicas:actualizar', (_e, id, progreso) => practicas.actualizar(id, progreso));
  manejar('practicas:finalizar', (_e, id, estado, progreso, motivo) => practicas.finalizar(id, estado, progreso, motivo));
  manejar('practicas:listar', (_e, filtro) => practicas.listar(filtro));
  manejar('practicas:obtener', (_e, id) => practicas.obtener(id));
  manejar('practicas:eliminar', (_e, id) => practicas.eliminar(id));
  manejar('practicas:exportarCsv', async (evento, filtro) => {
    const ventana = BrowserWindow.fromWebContents(evento.sender);
    let sufijo = 'todos';
    if (filtro && filtro.alumnoId) {
      const a = alumnos.obtener(filtro.alumnoId);
      sufijo = `${a.apellidos}_${a.nombre}`.replace(/[^\p{L}\p{N}_-]+/gu, '_');
    }
    const fecha = new Date().toISOString().slice(0, 10);
    const { canceled, filePath } = await dialog.showSaveDialog(ventana, {
      title: 'Exportar historial de prácticas',
      defaultPath: path.join(app.getPath('documents'), `Historial_practicas_${sufijo}_${fecha}.csv`),
      filters: [{ name: 'CSV (Excel)', extensions: ['csv'] }],
    });
    if (canceled || !filePath) return { ok: false, cancelado: true };
    const { filas } = practicas.exportarCsv(filePath, filtro);
    return { ok: true, ruta: filePath, filas };
  });

  // Servicios futuros (contrato ya definido, hoy responden NO_IMPLEMENTADO)
  for (const [modulo, operaciones] of Object.entries(SERVICIOS)) {
    for (const [operacion, fn] of Object.entries(operaciones)) {
      manejar(`${modulo}:${operacion}`, (_e, ...args) => fn(...args));
    }
  }

  return { alumnos, practicas };
}

module.exports = { registrarIpc };
