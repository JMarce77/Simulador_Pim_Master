'use strict';
/**
 * PUNTOS DE EXTENSIÓN PARA FUTURAS VERSIONES (NO IMPLEMENTADOS TODAVÍA)
 * ======================================================================
 * Implementados en v1.1.0: alumnos (servicios/alumnos.js) y prácticas (servicios/practicas.js).
 *
 * Los servicios de esta lista definen el contrato de las ampliaciones pendientes. Hoy responden
 * { ok: false, codigo: 'NO_IMPLEMENTADO' } y el simulador no los usa.
 *
 * Para implementar uno:
 *   1. Crear servicios/<modulo>.js (ver alumnos.js / practicas.js como modelo, con Almacen y validacion.js).
 *   2. Registrar sus canales en ipc.js y quitarlo de SERVICIOS.
 *   3. Cambiar `implementado: true` en CAPACIDADES y exponer las operaciones en preload.js.
 *
 * Modelo de datos previsto:
 *   evaluaciones.json { id, alumnoId, practicaId, nota, aprobado, criterios[], evaluador, fecha }
 *   progreso.json     guardar/restaurar el estado del simulador (state) a mitad de un escenario
 *   Informes PDF      webContents.printToPDF() a partir de una plantilla HTML local
 *                     (p. ej. ficha del alumno con su historial de prácticas)
 */

const NO_IMPLEMENTADO = Object.freeze({
  ok: false,
  codigo: 'NO_IMPLEMENTADO',
  mensaje: 'Funcionalidad preparada para una versión futura.',
});

const noImplementado = async () => NO_IMPLEMENTADO;

const SERVICIOS = {
  evaluaciones: {
    registrar: noImplementado, // ({ alumnoId, practicaId, nota, ... })
    listar: noImplementado, // ({ alumnoId? })
  },
  progreso: {
    guardar: noImplementado, // ({ alumnoId, escenarioId, estado })
    cargar: noImplementado, // (alumnoId)
  },
  informes: {
    generarPdf: noImplementado, // ({ tipo: 'practica'|'alumno'|'evaluacion', id }) → { ruta }
  },
};

const CAPACIDADES = Object.freeze({
  almacenamientoLocal: { implementado: true },
  documentacion: { implementado: true },
  alumnos: { implementado: true },
  practicas: { implementado: true },
  evaluaciones: { implementado: false },
  progreso: { implementado: false },
  informes: { implementado: false },
});

module.exports = { SERVICIOS, CAPACIDADES, NO_IMPLEMENTADO };
