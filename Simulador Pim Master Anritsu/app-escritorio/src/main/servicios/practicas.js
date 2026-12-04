'use strict';
/**
 * Historial de prácticas (practicas.json en la carpeta de datos).
 *
 * Una práctica es un intento de un escenario de entrenamiento por el alumno activo:
 * {
 *   id, alumnoId, alumnoNombre, escenarioId, escenarioTitulo,
 *   estado: 'en_curso' | 'completada' | 'abandonada' | 'interrumpida', motivo,
 *   inicio, ultimaActividad, fin, duracionSeg,
 *   pasosTotales, pasosPrevios,                // pasos ya superados antes de empezar el intento
 *   pasos: [{ indice, titulo, segundos, auto }], // pasos superados durante el intento (s desde el inicio;
 *                                              //  auto = superado al cargar el escenario)
 *   pasosCompletados,                          // total de pasos superados al terminar
 *   puntos, violacionesSeguridad,              // variación durante el intento
 *   mediciones: [{ ... }],                     // mediciones guardadas (Save) durante el intento
 *   versionApp
 * }
 * Las prácticas que quedan "en_curso" al cerrar la app se marcan como "interrumpida" en el siguiente arranque.
 */
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const { Almacen } = require('../almacen');
const v = require('./validacion');

const ESTADOS_FINALES = ['completada', 'abandonada', 'interrumpida'];
const MAX_PASOS = 30;
const MAX_MEDICIONES = 40;

class ServicioPracticas {
  constructor(carpetaDatos, alumnos, versionApp) {
    this.almacen = new Almacen(carpetaDatos, 'practicas');
    this.alumnos = alumnos; // () => ServicioAlumnos
    this.versionApp = versionApp;
    this.#cerrarInterrumpidas();
  }

  #todas() {
    return this.almacen.claves().map((k) => this.almacen.leer(k));
  }

  #cerrarInterrumpidas() {
    for (const p of this.#todas()) {
      if (p.estado === 'en_curso') {
        const fin = p.ultimaActividad || p.inicio;
        this.almacen.guardar(p.id, {
          ...p, estado: 'interrumpida', motivo: 'La aplicación se cerró durante la práctica', fin,
          duracionSeg: Math.max(0, Math.round((Date.parse(fin) - Date.parse(p.inicio)) / 1000)),
        });
      }
    }
  }

  #sanearProgreso(d) {
    v.objeto(d, 'Progreso');
    const pasos = Array.isArray(d.pasos) ? d.pasos.slice(0, MAX_PASOS).map((p) => ({
      indice: v.entero(p.indice, { campo: 'Paso', max: 100 }),
      titulo: v.texto(p.titulo, { campo: 'Título del paso', max: 200 }),
      segundos: v.entero(p.segundos, { campo: 'Tiempo del paso', max: 7 * 24 * 3600 }),
      // true = el simulador lo dio por superado al cargar el escenario (estado inicial ya correcto)
      auto: p.auto === true,
    })) : [];
    const mediciones = Array.isArray(d.mediciones) ? d.mediciones.slice(0, MAX_MEDICIONES).map((m) => {
      v.objeto(m, 'Medición');
      // Solo campos simples (texto/número), máx. 12 por medición
      return Object.fromEntries(Object.entries(m).slice(0, 12)
        .filter(([k, val]) => /^[a-zA-Z0-9_]{1,24}$/.test(k) && ['string', 'number', 'boolean'].includes(typeof val))
        .map(([k, val]) => [k, typeof val === 'string' ? val.slice(0, 60) : val]));
    }) : [];
    return {
      pasos,
      pasosCompletados: v.entero(d.pasosCompletados, { campo: 'Pasos completados', max: 100 }),
      puntos: v.entero(d.puntos, { campo: 'Puntos', min: -100000, max: 100000 }),
      violacionesSeguridad: v.entero(d.violacionesSeguridad, { campo: 'Violaciones', max: 10000 }),
      mediciones,
    };
  }

  iniciar(datos) {
    v.objeto(datos, 'Práctica');
    const alumno = this.alumnos().obtener(datos.alumnoId);
    const ahora = new Date().toISOString();
    const practica = {
      id: randomUUID(),
      alumnoId: alumno.id,
      alumnoNombre: `${alumno.nombre} ${alumno.apellidos}`,
      escenarioId: v.entero(datos.escenarioId, { campo: 'Escenario', max: 99 }),
      escenarioTitulo: v.texto(datos.escenarioTitulo, { campo: 'Título del escenario', max: 200, requerido: true }),
      estado: 'en_curso',
      motivo: '',
      inicio: datos.inicio && !Number.isNaN(Date.parse(datos.inicio)) && Date.parse(datos.inicio) <= Date.now() + 60000
        ? new Date(datos.inicio).toISOString() : ahora,
      ultimaActividad: ahora,
      fin: null,
      duracionSeg: 0,
      pasosTotales: v.entero(datos.pasosTotales, { campo: 'Pasos totales', min: 1, max: 100 }),
      pasosPrevios: v.entero(datos.pasosPrevios ?? 0, { campo: 'Pasos previos', max: 100 }),
      pasos: [], pasosCompletados: 0, puntos: 0, violacionesSeguridad: 0, mediciones: [],
      versionApp: this.versionApp,
    };
    this.almacen.guardar(practica.id, practica);
    return practica;
  }

  #enCurso(id) {
    v.id(id);
    const p = this.almacen.leer(id);
    if (!p) throw new v.ErrorValidacion('La práctica no existe');
    if (p.estado !== 'en_curso') throw new v.ErrorValidacion('La práctica ya está cerrada');
    return p;
  }

  actualizar(id, progreso) {
    const p = this.#enCurso(id);
    const ahora = new Date().toISOString();
    const nueva = {
      ...p, ...this.#sanearProgreso(progreso), ultimaActividad: ahora,
      // duración provisional (hasta la última actividad) para el historial y el CSV de prácticas en curso
      duracionSeg: Math.max(0, Math.round((Date.parse(ahora) - Date.parse(p.inicio)) / 1000)),
    };
    this.almacen.guardar(id, nueva);
    return nueva;
  }

  finalizar(id, estado, progreso, motivo = '') {
    const p = this.#enCurso(id);
    if (!ESTADOS_FINALES.includes(estado)) throw new v.ErrorValidacion('Estado no válido');
    const fin = new Date().toISOString();
    const nueva = {
      ...p, ...(progreso ? this.#sanearProgreso(progreso) : {}),
      estado, motivo: v.texto(motivo, { campo: 'Motivo', max: 120 }),
      ultimaActividad: fin, fin,
      duracionSeg: Math.max(0, Math.round((Date.parse(fin) - Date.parse(p.inicio)) / 1000)),
    };
    this.almacen.guardar(id, nueva);
    return nueva;
  }

  listar(filtro = {}) {
    const alumnoId = filtro && filtro.alumnoId ? v.id(filtro.alumnoId, 'alumnoId') : null;
    return this.#todas()
      .filter((p) => !alumnoId || p.alumnoId === alumnoId)
      .sort((a, b) => b.inicio.localeCompare(a.inicio));
  }

  obtener(id) {
    v.id(id);
    const p = this.almacen.leer(id);
    if (!p) throw new v.ErrorValidacion('La práctica no existe');
    return p;
  }

  eliminar(id) {
    this.obtener(id);
    return this.almacen.borrar(id);
  }

  eliminarDeAlumno(alumnoId) {
    let n = 0;
    for (const p of this.#todas()) if (p.alumnoId === alumnoId) { this.almacen.borrar(p.id); n++; }
    return n;
  }

  renombrarAlumno(alumnoId, nombre) {
    for (const p of this.#todas()) if (p.alumnoId === alumnoId && p.alumnoNombre !== nombre) this.almacen.guardar(p.id, { ...p, alumnoNombre: nombre });
  }

  resumenPorAlumno() {
    const r = {};
    for (const p of this.#todas()) {
      const x = (r[p.alumnoId] ||= { practicas: 0, escenariosCompletados: [], ultimaPractica: null });
      x.practicas++;
      if (p.estado === 'completada' && !x.escenariosCompletados.includes(p.escenarioId)) x.escenariosCompletados.push(p.escenarioId);
      if (!x.ultimaPractica || p.inicio > x.ultimaPractica) x.ultimaPractica = p.inicio;
    }
    for (const x of Object.values(r)) x.escenariosCompletados.sort((a, b) => a - b);
    return r;
  }

  /** CSV (separador ";" y BOM UTF-8 para que Excel en español lo abra directamente). */
  generarCsv(filtro = {}) {
    const alumnos = Object.fromEntries(this.alumnos().listar().map((a) => [a.id, a]));
    const cab = ['Fecha inicio', 'Fecha fin', 'Alumno', 'Apellidos', 'Nombre', 'Empresa', 'DNI / Nº empleado', 'Escenario',
      'Título del escenario', 'Estado', 'Motivo', 'Pasos superados en la práctica', 'Pasos completados', 'Pasos totales',
      'Puntos', 'Violaciones de seguridad RF', 'Mediciones guardadas', 'Duración (min)', 'Detalle de pasos (s desde el inicio)'];
    const fecha = (iso) => (iso ? new Date(iso).toLocaleString('es-ES') : '');
    const celda = (x) => {
      let s = String(x ?? '');
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // evita inyección de fórmulas en Excel
      return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const filas = this.listar(filtro).map((p) => {
      const a = alumnos[p.alumnoId] || {};
      return [fecha(p.inicio), fecha(p.fin), p.alumnoNombre, a.apellidos, a.nombre, a.empresa, a.identificador,
        p.escenarioId, p.escenarioTitulo, p.estado, p.motivo, p.pasos.length, p.pasosCompletados, p.pasosTotales,
        p.puntos, p.violacionesSeguridad, p.mediciones.length, (p.duracionSeg / 60).toFixed(1).replace('.', ','),
        p.pasos.map((s) => `${/^Paso \d/.test(s.titulo) ? '' : `${s.indice + 1}. `}${s.titulo} (${s.auto ? 'al cargar el escenario' : `${s.segundos} s`})`).join(' | ')];
    });
    return '﻿' + [cab, ...filas].map((f) => f.map(celda).join(';')).join('\r\n') + '\r\n';
  }

  exportarCsv(rutaDestino, filtro = {}) {
    const csv = this.generarCsv(filtro);
    fs.writeFileSync(rutaDestino, csv, 'utf8');
    return { filas: csv.split('\r\n').length - 2 };
  }
}

module.exports = { ServicioPracticas, ESTADOS_FINALES };
