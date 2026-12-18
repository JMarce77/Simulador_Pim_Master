'use strict';
/**
 * Almacenamiento local persistente (archivo JSON en la carpeta de datos del usuario).
 *
 * - Escritura atómica (archivo temporal + rename) para no corromper datos si se cierra la app.
 * - Claves validadas: solo [a-zA-Z0-9._-], máx. 64 caracteres.
 * - Tamaño máximo por valor: 1 MB serializado.
 * - Cada "colección" es un archivo independiente: config.json, y en el futuro alumnos.json, practicas.json...
 */
const fs = require('node:fs');
const path = require('node:path');

const CLAVE_VALIDA = /^[a-zA-Z0-9._-]{1,64}$/;
const MAX_BYTES_VALOR = 1024 * 1024;

class Almacen {
  /** @param {string} carpeta  @param {string} coleccion nombre del archivo sin extensión */
  constructor(carpeta, coleccion) {
    if (!CLAVE_VALIDA.test(coleccion)) throw new Error('Nombre de colección no válido');
    this.archivo = path.join(carpeta, `${coleccion}.json`);
    this.datos = this.#cargar();
  }

  #cargar() {
    try {
      const obj = JSON.parse(fs.readFileSync(this.archivo, 'utf8'));
      return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {};
    } catch (err) {
      if (err.code !== 'ENOENT') {
        // Archivo dañado: se conserva una copia para diagnóstico y se empieza de cero.
        try { fs.copyFileSync(this.archivo, `${this.archivo}.danado-${Date.now()}`); } catch { /* sin copia */ }
      }
      return {};
    }
  }

  #persistir() {
    fs.mkdirSync(path.dirname(this.archivo), { recursive: true });
    const tmp = `${this.archivo}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.datos, null, 2), 'utf8');
    fs.renameSync(tmp, this.archivo);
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
    if (Buffer.byteLength(json, 'utf8') > MAX_BYTES_VALOR) throw new Error('Valor demasiado grande (máx. 1 MB)');
    const anterior = this.datos;
    this.datos = { ...anterior, [clave]: JSON.parse(json) };
    try { this.#persistir(); } catch (e) { this.datos = anterior; throw e; }
    return true;
  }

  borrar(clave) {
    Almacen.validarClave(clave);
    const existia = Object.prototype.hasOwnProperty.call(this.datos, clave);
    const anterior = this.datos[clave];
    delete this.datos[clave];
    if (existia) {
      try { this.#persistir(); } catch (e) { this.datos[clave] = anterior; throw e; }
    }
    return existia;
  }

  claves() {
    return Object.keys(this.datos);
  }
}

module.exports = { Almacen };
