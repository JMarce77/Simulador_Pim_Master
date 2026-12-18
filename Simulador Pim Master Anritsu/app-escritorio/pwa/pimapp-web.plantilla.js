/* PWA: window.pimApp para el navegador (tablet, móvil, PC) — alumnos e historial de prácticas.
   Generado por scripts/generar-pwa.js — no editar app-pwa/pimapp-web.js a mano.

   Ofrece la MISMA interfaz que el preload de la app de escritorio, así que 14-plataforma.js funciona igual.
   Y ejecuta los MISMOS servicios que el escritorio (src/main/servicios/validacion.js, alumnos.js, practicas.js,
   futuros.js, incluidos más abajo sin cambios). Solo cambia el almacenamiento: en lugar de archivos JSON se usa
   IndexedDB del navegador, y la exportación CSV se descarga en lugar de abrir un diálogo de "Guardar como".
   No interviene en el simulador (archivos 01–13). */
(() => {
  'use strict';
  const VERSION_APP = '__VERSION__';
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
/*__SERVICIOS__*/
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
