/* PWA: window.pimApp para el navegador (tablet, móvil, PC) — alumnos e historial de prácticas.
   Generado por scripts/generar-pwa.js — no editar app-pwa/pimapp-web.js a mano.

   Ofrece la MISMA interfaz que el preload de la app de escritorio, así que 14-plataforma.js funciona igual.
   Y ejecuta los MISMOS servicios que el escritorio (src/main/servicios/validacion.js, alumnos.js, practicas.js,
   futuros.js, incluidos más abajo sin cambios). Solo cambia el almacenamiento: en lugar de archivos JSON se usa
   IndexedDB del navegador, y la exportación CSV se descarga en lugar de abrir un diálogo de "Guardar como".
   No interviene en el simulador (archivos 01–13). */
(() => {
  'use strict';
  const VERSION_APP = '1.2.2';
  const NOMBRE_BD = 'simulador-pim-master';
  const TABLA = 'datos'; // clave "<colección>/<clave>" → valor JSON

  // ---------------------------------------------------------------- IndexedDB
  let bd = null;
  const precargado = {}; // colección → { clave: valor }
  let cadenaEscritura = Promise.resolve();
  let lote;
  // Una pestaña controla el historial. Las demás conservan la práctica libre.
  async function reservar() {
    if (!navigator.locks) throw new Error('Para usar alumnos abre la aplicación en un navegador con Web Locks y HTTPS.');
    await new Promise((ok, mal) => {
      navigator.locks.request(NOMBRE_BD, { ifAvailable: true }, lock => {
        if (!lock) return mal(new Error('Historial abierto en otra pestaña. Ciérrala y vuelve a cargar esta página.'));
        ok();
        return new Promise(() => {}); // el navegador libera el bloqueo al cerrar la página
      }).catch(mal);
    });
  }

  const promesa = (peticion) => new Promise((ok, mal) => {
    peticion.onsuccess = () => ok(peticion.result);
    peticion.onerror = () => mal(peticion.error);
  });

  async function abrirBd() {
    if (!('indexedDB' in window)) throw new Error('Este navegador no permite guardar datos (IndexedDB no disponible)');
    const peticion = indexedDB.open(NOMBRE_BD, 1);
    peticion.onupgradeneeded = () => { if (!peticion.result.objectStoreNames.contains(TABLA)) peticion.result.createObjectStore(TABLA); };
    bd = await promesa(peticion);
    const tx = bd.transaction(TABLA, 'readonly').objectStore(TABLA);
    const [claves, valores] = await Promise.all([promesa(tx.getAllKeys()), promesa(tx.getAll())]);
    claves.forEach((k, i) => {
      const corte = String(k).indexOf('/');
      if (corte < 1) return;
      (precargado[k.slice(0, corte)] ||= {})[k.slice(corte + 1)] = valores[i];
    });
    // Pide al navegador que no borre los datos si falta espacio (Android/Chrome lo concede a las apps instaladas).
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  }

  // Las operaciones del servicio son síncronas. Una llamada completa, incluida
  // una restauración, se confirma en una única transacción o se revierte.
  async function transaccion(fn) {
    lote = [];
    try {
      const resultado = fn();
      if (lote.length) await new Promise((ok, mal) => {
        const tx = bd.transaction(TABLA, 'readwrite');
        tx.oncomplete = ok;
        tx.onabort = () => mal(tx.error || new Error('Transacción cancelada'));
        try {
          const t = tx.objectStore(TABLA);
          for (const cambio of lote) cambio.escribir(t);
        } catch (e) { tx.abort(); mal(e); }
      });
      return resultado;
    } catch (e) {
      for (const cambio of lote.reverse()) cambio.deshacer();
      throw e;
    } finally { lote = null; }
  }
  function registrar(datos, clave, escribir) {
    const anterior = datos[clave];
    const existe = Object.hasOwn(datos, clave);
    lote.push({ escribir, deshacer() {
      if (existe) datos[clave] = anterior;
      else delete datos[clave];
    } });
  }

  const CLAVE_VALIDA = /^[a-zA-Z0-9._-]{1,64}$/;
  const MAX_BYTES_VALOR = 1024 * 1024;

  /** Misma interfaz síncrona que src/main/almacen.js (memoria + copia en IndexedDB). */
  class Almacen {
    constructor(_carpeta, coleccion) {
      if (!CLAVE_VALIDA.test(coleccion)) throw new Error('Nombre de colección no válido');
      this.coleccion = coleccion;
      this.datos = precargado[coleccion] || {};
    }
    static validarClave(clave) {
      if (typeof clave !== 'string' || !CLAVE_VALIDA.test(clave)) {
        throw new Error('Clave no válida (use letras, números, ".", "_" o "-", máx. 64)');
      }
    }
    leer(clave, porDefecto = null) {
      Almacen.validarClave(clave);
      return Object.prototype.hasOwnProperty.call(this.datos, clave) ? this.datos[clave] : porDefecto;
    }
    guardar(clave, valor) {
      Almacen.validarClave(clave);
      const json = JSON.stringify(valor);
      if (json === undefined) throw new Error('Valor no serializable');
      if (new Blob([json]).size > MAX_BYTES_VALOR) throw new Error('Valor demasiado grande (máx. 1 MB)');
      const copia = JSON.parse(json);
      registrar(this.datos, clave, t => t.put(copia, this.coleccion + '/' + clave));
      this.datos[clave] = copia;
      return true;
    }
    borrar(clave) {
      Almacen.validarClave(clave);
      const existia = Object.prototype.hasOwnProperty.call(this.datos, clave);
      if (existia) registrar(this.datos, clave, t => t.delete(this.coleccion + '/' + clave));
      delete this.datos[clave];
      return existia;
    }
    claves() { return Object.keys(this.datos); }
  }

  // ---------------------------------------------------------------- servicios del escritorio (sin cambios)
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID()
    : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)));
  const externos = {
    'node:crypto': { randomUUID: uuid },
    'node:fs': {}, // solo lo usa exportarCsv(ruta) del escritorio; aquí el CSV se descarga
    '../almacen': { Almacen },
  };
  const fuentes = {
    './validacion': function (module, exports, require) { // src/main/servicios/validacion.js
'use strict';
/** Validación y saneado de datos recibidos desde la página (nunca se confía en el renderer). */

class ErrorValidacion extends Error {}

function texto(valor, { campo, max, requerido = false }) {
  if (valor === undefined || valor === null) valor = '';
  if (typeof valor !== 'string') throw new ErrorValidacion(`${campo}: debe ser texto`);
  // Quita caracteres de control y espacios sobrantes
  const limpio = valor.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (requerido && !limpio) throw new ErrorValidacion(`${campo} es obligatorio`);
  if (limpio.length > max) throw new ErrorValidacion(`${campo}: máximo ${max} caracteres`);
  return limpio;
}

function entero(valor, { campo, min = 0, max = 1e9 }) {
  const n = Number(valor);
  if (!Number.isFinite(n) || Math.round(n) !== n || n < min || n > max) {
    throw new ErrorValidacion(`${campo}: número entero entre ${min} y ${max}`);
  }
  return n;
}

function numero(valor, { campo, min = -1e9, max = 1e9 }) {
  const n = Number(valor);
  if (!Number.isFinite(n) || n < min || n > max) throw new ErrorValidacion(`${campo}: número no válido`);
  return n;
}

function id(valor, campo = 'id') {
  if (typeof valor !== 'string' || !/^[a-zA-Z0-9_-]{8,64}$/.test(valor)) throw new ErrorValidacion(`${campo} no válido`);
  return valor;
}

function objeto(valor, campo) {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) throw new ErrorValidacion(`${campo}: datos no válidos`);
  return valor;
}

module.exports = { ErrorValidacion, texto, entero, numero, id, objeto };

    },
    './futuros': function (module, exports, require) { // src/main/servicios/futuros.js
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

    },
    './alumnos': function (module, exports, require) { // src/main/servicios/alumnos.js
'use strict';
/**
 * Registro de alumnos (alumnos.json en la carpeta de datos).
 * Registro: { id, nombre, apellidos, empresa, identificador, creadoEn, actualizadoEn }
 * El alumno activo (a quien se asignan las prácticas) se guarda en config.json.
 */
const { randomUUID } = require('node:crypto');
const { Almacen } = require('../almacen');
const v = require('./validacion');

class ServicioAlumnos {
  /** @param {string} carpetaDatos @param {Almacen} config @param {() => import('./practicas').ServicioPracticas} practicas */
  constructor(carpetaDatos, config, practicas) {
    this.almacen = new Almacen(carpetaDatos, 'alumnos');
    this.config = config;
    this.practicas = practicas;
  }

  #todos() {
    return this.almacen.claves().map((k) => this.almacen.leer(k));
  }

  #sanear(datos) {
    v.objeto(datos, 'Alumno');
    return {
      nombre: v.texto(datos.nombre, { campo: 'Nombre', max: 60, requerido: true }),
      apellidos: v.texto(datos.apellidos, { campo: 'Apellidos', max: 80, requerido: true }),
      empresa: v.texto(datos.empresa, { campo: 'Empresa', max: 80 }),
      identificador: v.texto(datos.identificador, { campo: 'DNI / Nº empleado', max: 30 }),
    };
  }

  #comprobarDuplicado(datos, idExcluido = null) {
    const norm = (s) => s.toLocaleLowerCase('es').normalize('NFD').replace(/\p{M}/gu, '');
    for (const a of this.#todos()) {
      if (a.id === idExcluido) continue;
      if (datos.identificador && a.identificador && norm(a.identificador) === norm(datos.identificador)) {
        throw new v.ErrorValidacion(`Ya existe un alumno con el identificador "${a.identificador}" (${a.nombre} ${a.apellidos})`);
      }
      if (!datos.identificador && !a.identificador && norm(a.nombre) === norm(datos.nombre) &&
          norm(a.apellidos) === norm(datos.apellidos) && norm(a.empresa) === norm(datos.empresa)) {
        throw new v.ErrorValidacion(`Ya existe el alumno ${a.nombre} ${a.apellidos}${a.empresa ? ' (' + a.empresa + ')' : ''}`);
      }
    }
  }

  listar() {
    const resumen = this.practicas().resumenPorAlumno();
    return this.#todos()
      .map((a) => ({ ...a, resumen: resumen[a.id] || { practicas: 0, escenariosCompletados: [], ultimaPractica: null } }))
      .sort((x, y) => `${x.apellidos} ${x.nombre}`.localeCompare(`${y.apellidos} ${y.nombre}`, 'es'));
  }

  obtener(id) {
    v.id(id);
    const a = this.almacen.leer(id);
    if (!a) throw new v.ErrorValidacion('El alumno no existe');
    return a;
  }

  crear(datos) {
    const limpio = this.#sanear(datos);
    this.#comprobarDuplicado(limpio);
    const ahora = new Date().toISOString();
    const alumno = { id: randomUUID(), ...limpio, creadoEn: ahora, actualizadoEn: ahora };
    this.almacen.guardar(alumno.id, alumno);
    return alumno;
  }

  actualizar(id, cambios) {
    const actual = this.obtener(id);
    const limpio = this.#sanear({ ...actual, ...v.objeto(cambios, 'Cambios') });
    this.#comprobarDuplicado(limpio, id);
    const alumno = { ...actual, ...limpio, actualizadoEn: new Date().toISOString() };
    this.almacen.guardar(id, alumno);
    this.practicas().renombrarAlumno(id, `${alumno.nombre} ${alumno.apellidos}`);
    return alumno;
  }

  /** Elimina el alumno y TODAS sus prácticas. Devuelve cuántas prácticas se borraron. */
  eliminar(id) {
    this.obtener(id);
    const borradas = this.practicas().eliminarDeAlumno(id);
    this.almacen.borrar(id);
    if (this.config.leer('alumnoActivo') === id) this.config.borrar('alumnoActivo');
    return { practicasEliminadas: borradas };
  }

  // ---------------------------------------------------------------- copia de seguridad (servicios/copia.js)
  /** Todos los alumnos tal como están guardados. */
  exportar() {
    return this.#todos();
  }

  /**
   * Incorpora alumnos de una copia SIN borrar ni modificar los existentes.
   * Devuelve el mapa id-de-la-copia → id-local para reasignar sus prácticas:
   *  - mismo id ya presente → se conserva el local;
   *  - otro id pero el mismo alumno (identificador, o nombre+apellidos+empresa sin identificador) → se fusiona con el local;
   *  - si no, se da de alta con su id original.
   */
  importar(registros) {
    const mapa = {};
    const r = { nuevos: 0, existentes: 0, fusionados: 0, descartados: 0, mapa };
    for (const bruto of registros) {
      let id;
      let limpio;
      try {
        id = v.id(bruto && bruto.id);
        limpio = this.#sanear(bruto);
      } catch { r.descartados++; continue; }
      if (this.almacen.leer(id)) { mapa[id] = id; r.existentes++; continue; }
      try {
        this.#comprobarDuplicado(limpio);
      } catch {
        const norm = (s) => s.toLocaleLowerCase('es').normalize('NFD').replace(/\p{M}/gu, '');
        const igual = this.#todos().find((a) => (limpio.identificador && a.identificador
          ? norm(a.identificador) === norm(limpio.identificador)
          : !limpio.identificador && !a.identificador && norm(a.nombre) === norm(limpio.nombre) &&
            norm(a.apellidos) === norm(limpio.apellidos) && norm(a.empresa) === norm(limpio.empresa)));
        if (igual) { mapa[id] = igual.id; r.fusionados++; continue; }
        r.descartados++; continue;
      }
      const fecha = (x) => (typeof x === 'string' && !Number.isNaN(Date.parse(x)) ? new Date(x).toISOString() : new Date().toISOString());
      this.almacen.guardar(id, { id, ...limpio, creadoEn: fecha(bruto.creadoEn), actualizadoEn: fecha(bruto.actualizadoEn) });
      mapa[id] = id;
      r.nuevos++;
    }
    return r;
  }

  activo() {
    const id = this.config.leer('alumnoActivo');
    if (!id) return null;
    const a = this.almacen.leer(id);
    if (!a) { this.config.borrar('alumnoActivo'); return null; }
    return a;
  }

  establecerActivo(id) {
    if (id === null) { this.config.borrar('alumnoActivo'); return null; }
    const a = this.obtener(id);
    this.config.guardar('alumnoActivo', a.id);
    return a;
  }
}

module.exports = { ServicioAlumnos };

    },
    './practicas': function (module, exports, require) { // src/main/servicios/practicas.js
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
    const mediciones = Array.isArray(d.mediciones) ? d.mediciones.map((m) => {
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
      // Persistir la primera acción en la misma escritura que el alta.
      ...(datos.progresoInicial ? this.#sanearProgreso(datos.progresoInicial) : {}),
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

  // ---------------------------------------------------------------- copia de seguridad (servicios/copia.js)
  /** Todas las prácticas tal como están guardadas. */
  exportar() {
    return this.#todas();
  }

  /**
   * Incorpora prácticas de una copia SIN borrar ni modificar las existentes (mismo id → se conserva la local).
   * mapaAlumnos: id de alumno en la copia → id local (de ServicioAlumnos.importar). Las de alumnos desconocidos
   * se descartan. Una práctica "en curso" en otro dispositivo se importa como "interrumpida".
   */
  importar(registros, mapaAlumnos) {
    const r = { nuevas: 0, existentes: 0, descartadas: 0 };
    const fecha = (x, campo) => {
      if (typeof x !== 'string' || Number.isNaN(Date.parse(x))) throw new v.ErrorValidacion(`${campo} no válida`);
      return new Date(x).toISOString();
    };
    for (const p of registros) {
      try {
        v.objeto(p, 'Práctica');
        const id = v.id(p.id);
        if (this.almacen.leer(id)) { r.existentes++; continue; }
        const alumnoId = mapaAlumnos[v.id(p.alumnoId, 'alumnoId')];
        if (!alumnoId) throw new v.ErrorValidacion('Alumno desconocido');
        const alumno = this.alumnos().obtener(alumnoId);
        const inicio = fecha(p.inicio, 'Fecha de inicio');
        const enCurso = p.estado === 'en_curso';
        if (!enCurso && !ESTADOS_FINALES.includes(p.estado)) throw new v.ErrorValidacion('Estado no válido');
        const ultima = p.ultimaActividad ? fecha(p.ultimaActividad, 'Última actividad') : inicio;
        const fin = enCurso ? ultima : (p.fin ? fecha(p.fin, 'Fecha de fin') : ultima);
        this.almacen.guardar(id, {
          id,
          alumnoId,
          alumnoNombre: `${alumno.nombre} ${alumno.apellidos}`,
          escenarioId: v.entero(p.escenarioId, { campo: 'Escenario', max: 99 }),
          escenarioTitulo: v.texto(p.escenarioTitulo, { campo: 'Título del escenario', max: 200, requerido: true }),
          estado: enCurso ? 'interrumpida' : p.estado,
          motivo: enCurso ? 'Quedó en curso en el dispositivo de origen de la copia' : v.texto(p.motivo, { campo: 'Motivo', max: 120 }),
          inicio,
          ultimaActividad: ultima,
          fin,
          duracionSeg: Math.max(0, Math.round((Date.parse(fin) - Date.parse(inicio)) / 1000)),
          pasosTotales: v.entero(p.pasosTotales, { campo: 'Pasos totales', min: 1, max: 100 }),
          pasosPrevios: v.entero(p.pasosPrevios ?? 0, { campo: 'Pasos previos', max: 100 }),
          ...this.#sanearProgreso(p),
          versionApp: v.texto(p.versionApp, { campo: 'Versión', max: 20 }),
        });
        r.nuevas++;
      } catch { r.descartadas++; }
    }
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

    },
    './copia': function (module, exports, require) { // src/main/servicios/copia.js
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

    },
  };
  const cacheModulos = {};
  function requerir(nombre) {
    if (externos[nombre]) return externos[nombre];
    if (!fuentes[nombre]) throw new Error(`Módulo no disponible en la PWA: ${nombre}`);
    if (!cacheModulos[nombre]) {
      const modulo = { exports: {} };
      cacheModulos[nombre] = modulo;
      fuentes[nombre](modulo, modulo.exports, requerir);
    }
    return cacheModulos[nombre].exports;
  }

  // ---------------------------------------------------------------- arranque
  let alumnos = null;
  let practicas = null;
  let almacenUsuario = null;
  let copia = null;
  const listo = reservar().then(abrirBd).then(() => transaccion(() => {
    const { ServicioAlumnos } = requerir('./alumnos');
    const { ServicioPracticas } = requerir('./practicas');
    const config = new Almacen(null, 'config');
    almacenUsuario = new Almacen(null, 'datos-usuario');
    practicas = new ServicioPracticas(null, () => alumnos, VERSION_APP); // marca como "interrumpida" lo que quedó en curso
    alumnos = new ServicioAlumnos(null, config, () => practicas);
    const { ServicioCopia } = requerir('./copia');
    copia = new ServicioCopia(() => alumnos, () => practicas, config, VERSION_APP);
  }));
  listo.catch((e) => console.info('[PWA]', e.message));

  /** Igual que ipc.js: errores de validación tal cual; el resto, genéricos. Devuelve copias (como el IPC). */
  const llamar = (fn) => async (...args) => {
    try { await listo; } catch (e) { throw new Error(e && e.message ? e.message : 'No se pueden guardar datos en este navegador'); }
    let r;
    try {
      const actual = cadenaEscritura.then(() => transaccion(() => fn(...args)));
      cadenaEscritura = actual.catch(() => {});
      r = await actual;
    } catch (err) {
      if (err instanceof requerir('./validacion').ErrorValidacion) throw new Error(err.message);
      console.error('[PWA]', err);
      throw new Error('No se guardaron los cambios. Comprueba el espacio disponible y vuelve a intentarlo.');
    }
    return r === undefined ? r : JSON.parse(JSON.stringify(r));
  };

  function descargar(nombre, contenido, tipo) {
    const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
    const enlace = Object.assign(document.createElement('a'), { href: url, download: nombre });
    document.body.append(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  function descargarCopia() {
    const datos = copia.exportar();
    const marca = new Date().toLocaleString('sv-SE').slice(0, 16).replace(' ', '_').replace(':', 'h');
    const nombre = `Copia_SimuladorPIM_${marca}.json`;
    descargar(nombre, JSON.stringify(datos, null, 1), 'application/json');
    return { ok: true, creadoEn: datos.creadoEn, ruta: nombre, alumnos: datos.alumnos.length, practicas: datos.practicas.length };
  }

  function descargarCsv(filtro) {
    let sufijo = 'todos';
    if (filtro && filtro.alumnoId) {
      const a = alumnos.obtener(filtro.alumnoId);
      sufijo = `${a.apellidos}_${a.nombre}`.replace(/[^\p{L}\p{N}_-]+/gu, '_');
    }
    const nombre = `Historial_practicas_${sufijo}_${new Date().toISOString().slice(0, 10)}.csv`;
    const csv = practicas.generarCsv(filtro || {});
    descargar(nombre, csv, 'text/csv;charset=utf-8');
    return { ok: true, ruta: `${nombre} (carpeta Descargas)`, filas: csv.split('\r\n').length - 2 };
  }

  const futuros = () => requerir('./futuros');
  const api = {
    esEscritorio: false,
    esWeb: true,
    info: llamar(() => ({
      nombre: 'Simulador PIM Master MW82119B', version: VERSION_APP, modoDatos: 'navegador',
      capacidades: { ...futuros().CAPACIDADES, documentacion: { implementado: false } },
    })),
    almacen: {
      leer: llamar((clave) => almacenUsuario.leer(clave)),
      guardar: llamar((clave, valor) => almacenUsuario.guardar(clave, valor)),
      borrar: llamar((clave) => almacenUsuario.borrar(clave)),
      claves: llamar(() => almacenUsuario.claves()),
    },
    documentacion: {
      listar: async () => [],
      abrir: async () => { throw new Error('Los manuales solo están en la versión de escritorio'); },
    },
    alumnos: {
      listar: llamar(() => alumnos.listar()),
      obtener: llamar((id) => alumnos.obtener(id)),
      crear: llamar((datos) => alumnos.crear(datos)),
      actualizar: llamar((id, cambios) => alumnos.actualizar(id, cambios)),
      eliminar: llamar((id) => alumnos.eliminar(id)),
      activo: llamar(() => alumnos.activo()),
      establecerActivo: llamar((id) => alumnos.establecerActivo(id)),
    },
    practicas: {
      iniciar: llamar((datos) => practicas.iniciar(datos)),
      actualizar: llamar((id, progreso) => practicas.actualizar(id, progreso)),
      finalizar: llamar((id, estado, progreso, motivo) => practicas.finalizar(id, estado, progreso, motivo)),
      listar: llamar((filtro) => practicas.listar(filtro)),
      obtener: llamar((id) => practicas.obtener(id)),
      eliminar: llamar((id) => practicas.eliminar(id)),
      exportarCsv: llamar((filtro) => descargarCsv(filtro)),
    },
    // Copia de seguridad (solo PWA): descargar todo en un JSON y restaurar/combinar desde un JSON.
    copia: {
      exportar: llamar(() => descargarCopia()),
      importar: llamar((texto) => copia.importar(texto)),
      ultima: llamar(() => copia.ultimaCopia()),
      confirmar: llamar(fecha => copia.confirmar(fecha)),
    },
    // En el navegador no hay menú de aplicación ni modo dos pantallas.
    alAbrirPanel: () => {},
  };
  for (const modulo of ['evaluaciones', 'progreso', 'informes']) {
    api[modulo] = new Proxy({}, { get: (_o, op) => llamar((...a) => futuros().SERVICIOS[modulo][op](...a)) });
  }

  Object.defineProperty(window, 'pimApp', { value: Object.freeze(api), writable: false, configurable: false });
})();
