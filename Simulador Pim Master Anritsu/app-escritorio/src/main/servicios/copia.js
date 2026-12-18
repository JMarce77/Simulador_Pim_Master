'use strict';
/**
 * Copia de seguridad del registro de alumnos e historial de prácticas (archivo JSON).
 *
 * Hoy la usa la PWA (pwa/pimapp-web.plantilla.js) para guardar los datos del dispositivo y pasarlos a otro.
 * El formato es independiente de la plataforma, para que la app de escritorio pueda usarlo en el futuro.
 *
 * Formato:
 *   { formato: 'simulador-pim-master-copia', version: 1, creadoEn, versionApp, alumnos: [...], practicas: [...] }
 *
 * Restaurar SIEMPRE combina: añade lo que falta y no borra ni modifica nada de lo existente
 * (ver ServicioAlumnos.importar y ServicioPracticas.importar).
 */
const v = require('./validacion');

const FORMATO = 'simulador-pim-master-copia';
const VERSION_FORMATO = 1;
const MAX_ALUMNOS = 5000;
const MAX_PRACTICAS = 50000;

class ServicioCopia {
  /** @param {() => object} alumnos @param {() => object} practicas @param {object} config Almacen @param {string} versionApp */
  constructor(alumnos, practicas, config, versionApp) {
    this.alumnos = alumnos;
    this.practicas = practicas;
    this.config = config;
    this.versionApp = versionApp;
  }

  /** Devuelve la copia (objeto) sin marcarla como descargada. */
  exportar() {
    const copia = {
      formato: FORMATO,
      version: VERSION_FORMATO,
      creadoEn: new Date().toISOString(),
      versionApp: this.versionApp,
      alumnos: this.alumnos().exportar(),
      practicas: this.practicas().exportar(),
    };
    this.pendiente = copia.creadoEn;
    return copia;
  }

  /** @param {string} texto contenido del archivo JSON */
  importar(texto) {
    if (typeof texto !== 'string' || !texto.trim()) throw new v.ErrorValidacion('El archivo está vacío');
    let copia;
    try { copia = JSON.parse(texto.replace(/^﻿/, '')); } catch { throw new v.ErrorValidacion('El archivo no es una copia de seguridad válida (JSON dañado)'); }
    if (!copia || copia.formato !== FORMATO) throw new v.ErrorValidacion('El archivo no es una copia de seguridad del Simulador PIM Master');
    if (copia.version !== VERSION_FORMATO) throw new v.ErrorValidacion(`Copia de una versión no compatible (formato ${copia.version})`);
    if (!Array.isArray(copia.alumnos) || !Array.isArray(copia.practicas)) throw new v.ErrorValidacion('La copia está incompleta');
    if (copia.alumnos.length > MAX_ALUMNOS || copia.practicas.length > MAX_PRACTICAS) throw new v.ErrorValidacion('La copia es demasiado grande');

    const a = this.alumnos().importar(copia.alumnos);
    const p = this.practicas().importar(copia.practicas, a.mapa);
    return {
      creadoEn: typeof copia.creadoEn === 'string' ? copia.creadoEn : null,
      alumnos: { nuevos: a.nuevos, existentes: a.existentes, fusionados: a.fusionados, descartados: a.descartados },
      practicas: p,
    };
  }

  confirmar(fecha) {
    if (!fecha || fecha !== this.pendiente) throw new v.ErrorValidacion('Descarga no reconocida');
    this.config.guardar('ultimaCopiaConfirmada', fecha);
  }

  ultimaCopia() {
    return this.config.leer('ultimaCopiaConfirmada');
  }
}

module.exports = { ServicioCopia, FORMATO };
