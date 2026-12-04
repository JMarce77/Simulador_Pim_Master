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
