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
