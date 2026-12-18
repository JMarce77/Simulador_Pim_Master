    // =========================================================================
    // 14. PLATAFORMA DE ESCRITORIO: REGISTRO DE ALUMNOS E HISTORIAL DE PRÁCTICAS
    // =========================================================================
    // Solo se activa si existe window.pimApp: app de escritorio (preload de Electron) o PWA (pimapp-web.js,
    // datos en IndexedDB). En la versión web normal no hace nada.
    // NO modifica los archivos 01–13 ni la lógica del simulador:
    //  - Envuelve selectTrainingScenario y resetCurrentScenario para cerrar la práctica en curso ANTES
    //    de que el simulador cambie de escenario (las funciones originales se llaman sin cambios).
    //  - Cada segundo lee (sin escribir) state.completedSteps, state.score, state.safetyViolations y
    //    state.savedMeasurements para registrar el progreso del alumno activo.
    // Un registro solo se crea cuando hay actividad real (paso superado, medición guardada o violación).
    (function () {
      'use strict';
      const api = window.pimApp;
      if (!api || !(api.esEscritorio || api.esWeb)) return;

      // ---------------------------------------------------------------- utilidades
      function h(tag, props, ...hijos) {
        const el = document.createElement(tag);
        for (const [k, v] of Object.entries(props || {})) {
          if (v === null || v === undefined || v === false) continue;
          if (k === 'class') el.className = v;
          else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
          else if (k === 'value') el.value = v;
          else el.setAttribute(k, v === true ? '' : v);
        }
        for (const c of hijos.flat(Infinity)) {
          if (c === null || c === undefined || c === false) continue;
          el.append(c instanceof Node ? c : document.createTextNode(String(c))); // siempre texto: sin inyección HTML
        }
        return el;
      }
      const msgError = (e) => String((e && e.message) || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
      const fmtFecha = (iso) => (iso ? new Date(iso).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' }) : '—');
      const fmtDur = (s) => (s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`);
      const nombreCompleto = (a) => (a ? `${a.nombre} ${a.apellidos}` : '');
      const ESTADOS = {
        en_curso: ['En curso', 'plt-chip-curso'],
        completada: ['Completada', 'plt-chip-ok'],
        abandonada: ['Incompleta', 'plt-chip-warn'],
        interrumpida: ['Interrumpida', 'plt-chip-err'],
      };
      const chipEstado = (e) => h('span', { class: `plt-chip ${(ESTADOS[e] || ['', ''])[1]}` }, (ESTADOS[e] || [e])[0]);
      const escCorto = (id) => `E${id}`;

      // ---------------------------------------------------------------- estado del módulo
      let alumnoActivo = null;
      let intento = null;        // práctica en curso (en memoria)
      let errorGuardado = null;  // último error al guardar (se muestra en la cabecera)
      let colaGlobal = Promise.resolve(); // última operación de guardado (de cualquier práctica)

      // ---------------------------------------------------------------- seguimiento de prácticas
      const pasosHechos = (sc) => sc.steps.map((_, i) => !!state.completedSteps[`${sc.id}_${i}`]);

      // Claves de pasos que el simulador dio por superados él solo al cargar un escenario (p. ej. E1 paso 1,
      // porque setupFn deja ya el SUT conectado). No cuentan como trabajo del alumno.
      const clavesAuto = new Set();

      /** Estado del simulador ANTES de seleccionar/reiniciar un escenario (línea base del intento). */
      const lineaBase = () => ({
        hechos: new Set(Object.keys(state.completedSteps).filter((k) => state.completedSteps[k])),
        score0: state.score,
        viol0: state.safetyViolations,
        med0: state.savedMeasurements.length,
      });

      function nuevoIntento(base) {
        const sc = TRAINING_SCENARIOS[state.activeScenarioIdx];
        if (!sc) { intento = null; actualizarCabecera(); return; }
        const previos = sc.steps.map((_, i) => base.hechos.has(`${sc.id}_${i}`));
        // Pasos superados durante la propia carga del escenario → "auto" (0 s)
        const pasos = [];
        pasosHechos(sc).forEach((ok, i) => {
          if (ok && !previos[i]) {
            pasos.push({ indice: i, titulo: sc.steps[i].title, segundos: 0, auto: true });
            clavesAuto.add(`${sc.id}_${i}`);
          }
        });
        intento = {
          sc,
          inicio: new Date(),
          score0: base.score0,
          viol0: base.viol0,
          med0: base.med0,
          previos,
          pasos,
          alumnoId: alumnoActivo ? alumnoActivo.id : null,
          idRegistro: null,
          cola: Promise.resolve(),
          ultimaFirma: '',
          cerrado: false,
        };
        actualizarCabecera();
      }

      function instantanea(i) {
        const hechos = pasosHechos(i.sc);
        const seg = Math.round((Date.now() - i.inicio.getTime()) / 1000);
        hechos.forEach((ok, idx) => {
          if (ok && !i.previos[idx] && !i.pasos.some((p) => p.indice === idx)) {
            i.pasos.push({ indice: idx, titulo: i.sc.steps[idx].title, segundos: seg });
          }
        });
        return {
          pasos: i.pasos.map((p) => ({ ...p })),
          pasosCompletados: hechos.filter(Boolean).length,
          puntos: state.score - i.score0,
          violacionesSeguridad: Math.max(0, state.safetyViolations - i.viol0),
          mediciones: state.savedMeasurements.slice(i.med0).map((m) => ({ ...m })),
        };
      }
      // Solo cuenta como actividad lo que hace el alumno (no los pasos superados al cargar el escenario).
      const pasosReales = (s) => s.pasos.filter((p) => !p.auto).length;
      const hayActividad = (s) => pasosReales(s) > 0 || s.violacionesSeguridad > 0 || s.mediciones.length > 0;
      const estaCompleta = (i, s) => s.pasosCompletados === i.sc.steps.length && pasosReales(s) > 0;

      // Las operaciones de cada práctica se encadenan para que lleguen en orden (crear → actualizar → cerrar).
      function encolar(i, tarea) {
        i.cola = colaGlobal.then(tarea).then(() => { errorGuardado = null; }, (e) => {
          errorGuardado = msgError(e);
          console.error('[Historial] No se pudo guardar la práctica:', errorGuardado);
        }).finally(actualizarCabecera);
        colaGlobal = i.cola;
        return i.cola;
      }
      async function asegurarRegistro(i, progresoInicial) {
        if (i.idRegistro) return i.idRegistro;
        const p = await api.practicas.iniciar({
          progresoInicial,
          alumnoId: i.alumnoId,
          escenarioId: i.sc.id,
          escenarioTitulo: i.sc.title,
          pasosTotales: i.sc.steps.length,
          pasosPrevios: i.previos.filter(Boolean).length,
          inicio: i.inicio.toISOString(),
        });
        i.idRegistro = p.id;
        return p.id;
      }

      function cerrarIntento(i, estado, motivo) {
        if (!i || i.cerrado) return Promise.resolve();
        const s = instantanea(i); // se captura YA, antes de que el simulador cambie el estado
        i.cerrado = true;
        if (estaCompleta(i, s)) { estado = 'completada'; motivo = ''; }
        if (!i.alumnoId || !hayActividad(s)) return i.cola;
        return encolar(i, async () => {
          const id = await asegurarRegistro(i, s);
          await api.practicas.finalizar(id, estado, s, motivo);
        });
      }

      function finalizarActual(estado, motivo) {
        const i = intento;
        intento = null;
        return cerrarIntento(i, estado, motivo);
      }

      function sincronizar() {
        const i = intento;
        if (!i || i.cerrado || !i.alumnoId) return;
        const s = instantanea(i);
        if (!hayActividad(s)) return;
        if (estaCompleta(i, s)) { // escenario terminado: se cierra y no se abre otro hasta cambiar/reiniciar
          intento = null;
          cerrarIntento(i, 'completada', '');
          return;
        }
        const firma = JSON.stringify(s);
        if (firma === i.ultimaFirma) return;
        i.ultimaFirma = firma;
        encolar(i, async () => {
          const id = await asegurarRegistro(i, s);
          try { await api.practicas.actualizar(id, s); }
          catch (e) { i.ultimaFirma = ''; throw e; }
        });
      }

      // Envolturas: misma firma y mismo resultado que las funciones originales del simulador.
      const selectOriginal = window.selectTrainingScenario;
      window.selectTrainingScenario = function () {
        finalizarActual('abandonada', 'Cambio de escenario');
        const base = lineaBase();
        const r = selectOriginal.apply(this, arguments);
        nuevoIntento(base);
        return r;
      };
      const resetOriginal = window.resetCurrentScenario;
      window.resetCurrentScenario = function () {
        finalizarActual('abandonada', 'Escenario reiniciado');
        return resetOriginal.apply(this, arguments);
      };

      // Registrar la acción en el mismo turno y vaciar la cola antes del cierre.
      for (const nombre of ['evaluateTrainingProgress', 'saveCurrentMeasurement', 'blockIfRfOn']) {
        const original = window[nombre];
        window[nombre] = function (...args) {
          const resultado = original.apply(this, args);
          if (nombre !== 'blockIfRfOn' || resultado) sincronizar();
          return resultado;
        };
      }
      async function guardarPendientes() {
        sincronizar();
        await colaGlobal;
        if (errorGuardado) throw new Error(errorGuardado);
      }
      // window.close() puede iniciar la descarga de la página antes del evento nativo de Windows.
      if (api.esEscritorio) {
        const cerrarVentana = window.close.bind(window);
        window.close = () => {
          guardarPendientes().then(cerrarVentana, () =>
            showToast('No se pudo guardar el historial. Revisa el almacenamiento antes de cerrar.', { kind: 'warn' }));
        };
      }
      document.addEventListener('visibilitychange', () => { if (document.hidden) sincronizar(); });
      window.addEventListener('pagehide', sincronizar);
      setInterval(sincronizar, 1000);

      // ---------------------------------------------------------------- cabecera
      const btnAlumno = h('button', { id: 'pltBtnAlumno', class: 'plt-hbtn', type: 'button', onclick: () => abrirAlumnos() });
      const btnHistorial = h('button', { id: 'pltBtnHistorial', class: 'plt-hbtn', type: 'button', onclick: () => abrirHistorial() }, '📋 Historial');
      const anclaCabecera = document.getElementById('toggleTrainingBtn');
      if (anclaCabecera) anclaCabecera.parentElement.insertBefore(btnHistorial, anclaCabecera);
      if (anclaCabecera) anclaCabecera.parentElement.insertBefore(btnAlumno, btnHistorial);

      function actualizarCabecera() {
        const registrando = !!(intento && intento.alumnoId && intento.idRegistro && !intento.cerrado);
        const punto = h('span', { class: `plt-punto${errorGuardado ? ' plt-err' : registrando ? ' plt-rec' : ''}` });
        btnAlumno.replaceChildren(punto, h('span', { class: 'plt-nombre' }, alumnoActivo ? `👤 ${nombreCompleto(alumnoActivo)}` : '👤 Seleccionar alumno'));
        btnAlumno.classList.toggle('plt-hbtn-aviso', !alumnoActivo);
        btnAlumno.title = errorGuardado
          ? `Error al guardar en el historial: ${errorGuardado}`
          : alumnoActivo
            ? `Las prácticas se registran en el historial de ${nombreCompleto(alumnoActivo)}${registrando ? ' (registrando ahora)' : ''}. Pulse para cambiar de alumno.`
            : 'Sin alumno seleccionado: las prácticas NO se registran. Pulse para elegir o dar de alta un alumno.';
      }

      // ---------------------------------------------------------------- ventanas modales
      let modalAbierto = null;
      function abrirModal(titulo, contenido, { pequeno = false, pie = null } = {}) {
        cerrarModal();
        const cuerpo = h('div', { class: 'plt-cuerpo' }, contenido);
        const modal = h('div', { class: `plt-modal plt${pequeno ? ' plt-modal-sm' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': titulo },
          h('div', { class: 'plt-cab' }, h('h2', {}, titulo), h('button', { class: 'plt-x', type: 'button', title: 'Cerrar (Esc)', onclick: cerrarModal }, '×')),
          cuerpo, pie ? h('div', { class: 'plt-pie' }, pie) : null);
        const overlay = h('div', { class: 'plt-overlay', onmousedown: (e) => { if (e.target === overlay) cerrarModal(); } }, modal);
        overlay.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); cerrarModal(); } });
        document.body.append(overlay);
        modalAbierto = overlay;
        const foco = modal.querySelector('input, select, .plt-btn-pri');
        (foco || modal.querySelector('.plt-x')).focus();
        return { overlay, cuerpo };
      }
      function cerrarModal() {
        if (modalAbierto) { modalAbierto.remove(); modalAbierto = null; }
      }
      /** Confirmación propia (no bloquea el simulador). Resuelve true/false. */
      function confirmar(titulo, texto, { ok = 'Aceptar', peligro = false } = {}) {
        return new Promise((resolver) => {
          const capa = h('div', { class: 'plt-overlay', style: 'z-index:70; align-items:center' });
          const fin = (r) => { capa.remove(); resolver(r); };
          const bOk = h('button', { class: `plt-btn ${peligro ? 'plt-btn-peligro' : 'plt-btn-pri'}`, type: 'button', onclick: () => fin(true) }, ok);
          capa.append(h('div', { class: 'plt-modal plt-modal-sm plt', role: 'alertdialog' },
            h('div', { class: 'plt-cab' }, h('h2', {}, titulo)),
            h('div', { class: 'plt-cuerpo' }, texto),
            h('div', { class: 'plt-pie' }, h('button', { class: 'plt-btn', type: 'button', onclick: () => fin(false) }, 'Cancelar'), bOk)));
          capa.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); fin(false); } });
          document.body.append(capa);
          bOk.focus();
        });
      }
      const hayProgresoSinGuardar = () =>
        Object.keys(state.completedSteps).some((k) => state.completedSteps[k] && !clavesAuto.has(k)) ||
        state.safetyViolations > 0 || state.savedMeasurements.length > 0;

      // ---------------------------------------------------------------- cambio de alumno
      async function cambiarAlumno(nuevo) {
        const nuevoId = nuevo ? nuevo.id : null;
        if ((alumnoActivo ? alumnoActivo.id : null) === nuevoId) { cerrarModal(); return; }
        if (hayProgresoSinGuardar()) {
          const destino = nuevo ? nombreCompleto(nuevo) : 'práctica libre (sin alumno)';
          const acepta = await confirmar('Cambiar de alumno',
            h('div', {}, h('p', {}, `Se cambiará a: ${destino}.`),
              h('p', { class: 'plt-nota' }, 'El simulador se reiniciará para empezar con los pasos y la puntuación a cero. ' +
                (intento && intento.alumnoId ? 'La práctica en curso se guardará en el historial como incompleta.' : ''))),
            { ok: 'Cambiar y reiniciar' });
          if (!acepta) return;
        }
        await finalizarActual('abandonada', 'Cambio de alumno');
        await api.alumnos.establecerActivo(nuevoId);
        location.reload(); // simulador limpio para el nuevo alumno (equivale a recargar la página original)
      }

      // ---------------------------------------------------------------- panel de alumnos
      async function abrirAlumnos(mensaje = null) {
        let lista;
        try { lista = await api.alumnos.listar(); } catch (e) { lista = []; mensaje = { error: msgError(e) }; }
        const buscador = h('input', { type: 'search', placeholder: 'Buscar por nombre, empresa o identificador…', style: 'flex:1; min-width:220px', 'aria-label': 'Buscar alumno' });
        const tbody = h('tbody');
        const nTotal = TRAINING_SCENARIOS.length;

        const pintar = () => {
          const q = buscador.value.trim().toLocaleLowerCase('es').normalize('NFD').replace(/\p{M}/gu, '');
          const filtrados = lista.filter((a) => !q || `${a.nombre} ${a.apellidos} ${a.empresa} ${a.identificador}`
            .toLocaleLowerCase('es').normalize('NFD').replace(/\p{M}/gu, '').includes(q));
          tbody.replaceChildren(...(filtrados.length ? filtrados.map((a) => {
            const esActivo = alumnoActivo && alumnoActivo.id === a.id;
            return h('tr', { class: esActivo ? 'plt-fila-activa' : null, 'data-alumno': a.id },
              h('td', {}, h('b', {}, `${a.apellidos}, ${a.nombre}`), esActivo ? h('span', { class: 'plt-chip plt-chip-ok', style: 'margin-left:6px' }, 'Activo') : null),
              h('td', {}, a.empresa || '—'),
              h('td', {}, a.identificador || '—'),
              h('td', { class: 'plt-num' }, a.resumen.practicas),
              h('td', { class: 'plt-num' }, `${a.resumen.escenariosCompletados.length}/${nTotal}`),
              h('td', {}, fmtFecha(a.resumen.ultimaPractica)),
              h('td', {}, h('div', { class: 'plt-acciones' },
                h('button', { class: 'plt-btn plt-btn-sm plt-btn-pri', type: 'button', disabled: esActivo, onclick: () => cambiarAlumno(a) }, esActivo ? 'En uso' : 'Usar'),
                h('button', { class: 'plt-btn plt-btn-sm', type: 'button', onclick: () => abrirFormulario(a) }, 'Editar'),
                h('button', { class: 'plt-btn plt-btn-sm', type: 'button', onclick: () => abrirHistorial({ alumnoId: a.id }) }, 'Historial'),
                h('button', { class: 'plt-btn plt-btn-sm plt-btn-peligro', type: 'button', onclick: () => eliminarAlumno(a) }, 'Eliminar'))));
          }) : [h('tr', {}, h('td', { colspan: 7, class: 'plt-vacio' }, lista.length ? 'Ningún alumno coincide con la búsqueda.' : 'Todavía no hay alumnos. Pulse «Nuevo alumno» para dar de alta el primero.'))]));
        };
        buscador.addEventListener('input', pintar);
        pintar();

        const activo = alumnoActivo
          ? h('div', { class: 'plt-activo' }, '✔ Alumno activo: ', h('b', {}, nombreCompleto(alumnoActivo)), ' — sus prácticas se guardan automáticamente en el historial.')
          : h('div', { class: 'plt-activo plt-ninguno' }, '⚠ No hay alumno activo: las prácticas no se están registrando. Elija un alumno con «Usar».');

        abrirModal('👤 Alumnos', [
          activo,
          h('div', { class: 'plt-barra' }, buscador,
            alumnoActivo ? h('button', { class: 'plt-btn', type: 'button', onclick: () => cambiarAlumno(null) }, 'Practicar sin alumno') : null,
            api.copia ? h('button', { class: 'plt-btn', type: 'button', id: 'pltCopia', onclick: () => abrirCopia() }, '💾 Copia de seguridad') : null,
            h('button', { class: 'plt-btn plt-btn-pri', type: 'button', id: 'pltNuevoAlumno', onclick: () => abrirFormulario(null) }, '➕ Nuevo alumno')),
          h('div', { class: 'plt-tabla-cont' }, h('table', { class: 'plt-tabla' },
            h('thead', {}, h('tr', {}, ['Alumno', 'Empresa', 'DNI / Nº empleado', 'Prácticas', 'Escenarios completados', 'Última práctica', ''].map((t) => h('th', {}, t)))),
            tbody)),
          mensaje ? h('div', { class: mensaje.error ? 'plt-error' : 'plt-ok' }, mensaje.error || mensaje.ok) : null,
        ]);
        buscador.focus();
      }

      function abrirFormulario(alumno) {
        const campos = {
          nombre: h('input', { name: 'nombre', maxlength: 60, required: true, value: alumno ? alumno.nombre : '' }),
          apellidos: h('input', { name: 'apellidos', maxlength: 80, required: true, value: alumno ? alumno.apellidos : '' }),
          empresa: h('input', { name: 'empresa', maxlength: 80, value: alumno ? alumno.empresa : '' }),
          identificador: h('input', { name: 'identificador', maxlength: 30, value: alumno ? alumno.identificador : '' }),
        };
        const zonaError = h('div');
        const guardar = async (usar) => {
          const datos = Object.fromEntries(Object.entries(campos).map(([k, el]) => [k, el.value]));
          try {
            const guardado = alumno ? await api.alumnos.actualizar(alumno.id, datos) : await api.alumnos.crear(datos);
            if (alumno && alumnoActivo && alumnoActivo.id === alumno.id) { alumnoActivo = guardado; actualizarCabecera(); }
            if (usar) return cambiarAlumno(guardado);
            abrirAlumnos({ ok: alumno ? `Datos de ${nombreCompleto(guardado)} actualizados.` : `Alumno ${nombreCompleto(guardado)} dado de alta.` });
          } catch (e) {
            zonaError.replaceChildren(h('div', { class: 'plt-error' }, msgError(e)));
          }
        };
        const form = h('form', { class: 'plt-form', onsubmit: (e) => { e.preventDefault(); guardar(!alumno); } },
          h('label', {}, 'Nombre *', campos.nombre),
          h('label', {}, 'Apellidos *', campos.apellidos),
          h('label', {}, 'Empresa', campos.empresa),
          h('label', {}, 'DNI / Nº empleado', campos.identificador),
          h('button', { type: 'submit', style: 'display:none' }));
        abrirModal(alumno ? '✏️ Editar alumno' : '➕ Nuevo alumno', [form, zonaError,
          h('p', { class: 'plt-nota', style: 'margin-top:12px' }, '* Obligatorio. El identificador es opcional pero, si se indica, no puede repetirse.')], {
          pequeno: true,
          pie: [
            h('button', { class: 'plt-btn', type: 'button', onclick: () => abrirAlumnos() }, 'Volver'),
            h('button', { class: 'plt-btn', type: 'button', id: 'pltGuardarAlumno', onclick: () => guardar(false) }, 'Guardar'),
            !alumno || !(alumnoActivo && alumnoActivo.id === alumno.id)
              ? h('button', { class: 'plt-btn plt-btn-pri', type: 'button', id: 'pltGuardarUsar', onclick: () => guardar(true) }, 'Guardar y usar') : null,
          ],
        });
      }

      async function eliminarAlumno(a) {
        const ok = await confirmar('Eliminar alumno', h('div', {},
          h('p', {}, `¿Eliminar a ${nombreCompleto(a)}?`),
          h('p', { class: 'plt-nota' }, a.resumen.practicas
            ? `También se eliminarán sus ${a.resumen.practicas} prácticas del historial. Esta acción no se puede deshacer.`
            : 'Esta acción no se puede deshacer.')), { ok: 'Eliminar', peligro: true });
        if (!ok) return;
        const eraActivo = alumnoActivo && alumnoActivo.id === a.id;
        try {
          if (eraActivo) await finalizarActual('abandonada', 'Alumno eliminado');
          await api.alumnos.eliminar(a.id);
          if (eraActivo) { alumnoActivo = null; nuevoIntento(lineaBase()); }
          abrirAlumnos({ ok: `${nombreCompleto(a)} eliminado.` });
        } catch (e) { abrirAlumnos({ error: msgError(e) }); }
      }

      // ---------------------------------------------------------------- copia de seguridad (PWA: api.copia)
      async function abrirCopia(mensaje = null) {
        let ultima = null;
        let lista = [];
        try { [ultima, lista] = await Promise.all([api.copia.ultima(), api.alumnos.listar()]); } catch (e) { mensaje = { error: msgError(e) }; }
        const nPracticas = lista.reduce((s, a) => s + a.resumen.practicas, 0);
        const zonaMsg = h('div', {}, mensaje ? h('div', { class: mensaje.error ? 'plt-error' : 'plt-ok' }, mensaje.error || mensaje.ok) : null);
        const archivo = h('input', { type: 'file', accept: '.json,application/json', style: 'display:none', id: 'pltArchivoCopia' });

        const exportar = async () => {
          try {
            await guardarPendientes();
            const r = await api.copia.exportar();
            const verificada = await confirmar('Comprobar descarga',
              '¿Has comprobado que se guardó ' + r.ruta + ' con ' + r.alumnos + ' alumnos y ' + r.practicas + ' prácticas?',
              { ok: 'Sí, archivo guardado' });
            if (verificada) await api.copia.confirmar(r.creadoEn);
            abrirCopia({ ok: verificada ? 'Copia confirmada.' : 'Descarga sin confirmar. Comprueba tus archivos.' });
          } catch (e) { zonaMsg.replaceChildren(h('div', { class: 'plt-error' }, msgError(e))); }
        };
        archivo.addEventListener('change', async () => {
          const f = archivo.files && archivo.files[0];
          archivo.value = '';
          if (!f) return;
          if (f.size > 50 * 1024 * 1024) { zonaMsg.replaceChildren(h('div', { class: 'plt-error' }, 'El archivo es demasiado grande (máx. 50 MB).')); return; }
          const acepta = await confirmar('Restaurar copia de seguridad', h('div', {},
            h('p', {}, `Archivo: ${f.name}`),
            h('p', { class: 'plt-nota' }, 'Se añadirán los alumnos y prácticas de la copia que no estén ya en este dispositivo. ' +
              'No se borra ni se modifica nada de lo que ya hay. Un alumno que ya exista (mismo DNI / nº de empleado, o mismo ' +
              'nombre, apellidos y empresa) se combina con el de aquí.')), { ok: 'Restaurar' });
          if (!acepta) return;
          try {
            const r = await api.copia.importar(await f.text());
            const a = r.alumnos;
            const p = r.practicas;
            const partes = [`${a.nuevos} alumnos nuevos`, a.fusionados ? `${a.fusionados} combinados con alumnos existentes` : null,
              a.existentes ? `${a.existentes} ya estaban` : null, `${p.nuevas} prácticas añadidas`, p.existentes ? `${p.existentes} ya estaban` : null,
              a.descartados + p.descartadas ? `${a.descartados + p.descartadas} registros no válidos descartados` : null].filter(Boolean);
            abrirCopia({ ok: `Copia ${r.creadoEn ? `del ${fmtFecha(r.creadoEn)} ` : ''}restaurada: ${partes.join(', ')}.` });
          } catch (e) { zonaMsg.replaceChildren(h('div', { class: 'plt-error' }, msgError(e))); }
        });

        abrirModal('💾 Copia de seguridad', [
          h('p', {}, 'Los alumnos y el historial se guardan en este dispositivo (en el navegador). Se pierden si se desinstala la app ' +
            'o se borran los datos del navegador. Haga una copia con regularidad y guárdela fuera del dispositivo (correo, nube, PC).'),
          h('div', { class: 'plt-det', style: 'grid-template-columns:repeat(3,minmax(0,1fr)); margin-top:12px' },
            h('div', {}, h('b', {}, 'Alumnos'), lista.length),
            h('div', {}, h('b', {}, 'Prácticas'), nPracticas),
            h('div', {}, h('b', {}, 'Última copia confirmada'), ultima ? fmtFecha(ultima) : 'Nunca')),
          h('div', { class: 'plt-barra' },
            h('button', { class: 'plt-btn plt-btn-pri', type: 'button', id: 'pltDescargarCopia', onclick: exportar }, '⬇ Descargar copia'),
            h('button', { class: 'plt-btn', type: 'button', id: 'pltRestaurarCopia', onclick: () => archivo.click() }, '⬆ Restaurar desde archivo…'),
            archivo),
          h('p', { class: 'plt-nota' }, 'La copia se descarga como archivo .json en la carpeta Descargas. Restaurar sirve también para pasar ' +
            'los datos a otra tablet o móvil, o para juntar en un dispositivo los registros de varios.'),
          zonaMsg,
        ], { pie: [h('button', { class: 'plt-btn', type: 'button', onclick: () => abrirAlumnos() }, 'Volver a alumnos')] });
      }

      // ---------------------------------------------------------------- historial
      async function abrirHistorial(filtro = null) {
        if (!filtro) filtro = { alumnoId: alumnoActivo ? alumnoActivo.id : null };
        let alumnos = [];
        let practicas = [];
        let error = null;
        try {
          [alumnos, practicas] = await Promise.all([api.alumnos.listar(), api.practicas.listar(filtro.alumnoId ? { alumnoId: filtro.alumnoId } : {})]);
        } catch (e) { error = msgError(e); }

        const selector = h('select', { 'aria-label': 'Filtrar por alumno', onchange: (e) => abrirHistorial({ alumnoId: e.target.value || null }) },
          h('option', { value: '' }, 'Todos los alumnos'),
          alumnos.map((a) => { const o = h('option', { value: a.id }, `${a.apellidos}, ${a.nombre}`); o.selected = a.id === filtro.alumnoId; return o; }));
        const zonaMsg = h('div');
        const exportar = async () => {
          try {
            const r = await api.practicas.exportarCsv(filtro.alumnoId ? { alumnoId: filtro.alumnoId } : {});
            if (r && r.ok) zonaMsg.replaceChildren(h('div', { class: 'plt-ok' }, `Exportadas ${r.filas} prácticas a ${r.ruta}`));
          } catch (e) { zonaMsg.replaceChildren(h('div', { class: 'plt-error' }, msgError(e))); }
        };

        // Resumen del alumno: mapa de escenarios
        let resumen = null;
        if (filtro.alumnoId) {
          const completados = new Set(practicas.filter((p) => p.estado === 'completada').map((p) => p.escenarioId));
          const intentados = new Set(practicas.map((p) => p.escenarioId));
          resumen = [
            h('div', { class: 'plt-nota' }, `${practicas.length} prácticas · ${completados.size} de ${TRAINING_SCENARIOS.length} escenarios completados`),
            h('div', { class: 'plt-mapa' }, TRAINING_SCENARIOS.map((sc) => h('span', {
              class: `plt-esc${completados.has(sc.id) ? ' plt-esc-ok' : intentados.has(sc.id) ? ' plt-esc-int' : ''}`,
              title: `${sc.title} — ${completados.has(sc.id) ? 'completado' : intentados.has(sc.id) ? 'intentado, sin completar' : 'sin intentar'}`,
            }, escCorto(sc.id)))),
          ];
        }

        const filas = practicas.map((p) => h('tr', { 'data-practica': p.id },
          h('td', {}, fmtFecha(p.inicio)),
          filtro.alumnoId ? null : h('td', {}, p.alumnoNombre),
          h('td', { title: p.escenarioTitulo }, `${escCorto(p.escenarioId)} · ${p.escenarioTitulo.replace(/^Escenario \d+:\s*/, '')}`),
          h('td', {}, chipEstado(p.estado)),
          h('td', { class: 'plt-num' }, `${p.pasosCompletados}/${p.pasosTotales}`),
          h('td', { class: 'plt-num' }, p.puntos),
          h('td', { class: 'plt-num' }, p.violacionesSeguridad ? `⚠ ${p.violacionesSeguridad}` : '0'),
          h('td', { class: 'plt-num' }, fmtDur(p.duracionSeg)),
          h('td', {}, h('div', { class: 'plt-acciones' }, h('button', { class: 'plt-btn plt-btn-sm', type: 'button', onclick: () => abrirDetalle(p.id, filtro) }, 'Ver')))));
        const cabeceras = ['Fecha', filtro.alumnoId ? null : 'Alumno', 'Escenario', 'Estado', 'Pasos', 'Puntos', 'Seguridad RF', 'Duración', ''].filter((x) => x !== null);

        abrirModal('📋 Historial de prácticas', [
          h('div', { class: 'plt-barra' }, h('span', { class: 'plt-nota' }, 'Alumno:'), selector, h('span', { class: 'plt-esp' }),
            h('button', { class: 'plt-btn', type: 'button', onclick: () => abrirAlumnos() }, '👤 Alumnos'),
            h('button', { class: 'plt-btn plt-btn-pri', type: 'button', id: 'pltExportarCsv', disabled: !practicas.length, onclick: exportar }, '⬇ Exportar CSV (Excel)')),
          resumen,
          h('div', { class: 'plt-tabla-cont' }, h('table', { class: 'plt-tabla' },
            h('thead', {}, h('tr', {}, cabeceras.map((t) => h('th', {}, t)))),
            h('tbody', {}, filas.length ? filas : h('tr', {}, h('td', { colspan: cabeceras.length, class: 'plt-vacio' },
              alumnos.length ? 'No hay prácticas registradas.' : 'No hay alumnos. Dé de alta un alumno para empezar a registrar prácticas.'))))),
          h('p', { class: 'plt-nota', style: 'margin-top:8px' }, 'Pasos = superados / totales del escenario. Puntos = variación de la puntuación del simulador durante la práctica (+100 por paso, −50 por violación de seguridad RF).'),
          error ? h('div', { class: 'plt-error' }, error) : null,
          zonaMsg,
        ]);
      }

      async function abrirDetalle(id, filtroVuelta) {
        let p;
        try { p = await api.practicas.obtener(id); } catch (e) { return abrirHistorial(filtroVuelta); }
        const eliminar = async () => {
          if (!(await confirmar('Eliminar práctica', 'Se eliminará este registro del historial. Esta acción no se puede deshacer.', { ok: 'Eliminar', peligro: true }))) return;
          try { await api.practicas.eliminar(p.id); } catch (e) { /* ya no existe */ }
          abrirHistorial(filtroVuelta);
        };
        const dato = (t, v) => h('div', {}, h('b', {}, t), v);
        const campos = p.mediciones.length ? [...new Set(p.mediciones.flatMap((m) => Object.keys(m)))] : [];
        abrirModal(`Práctica · ${escCorto(p.escenarioId)}`, [
          h('div', { class: 'plt-det' },
            dato('Alumno', p.alumnoNombre),
            dato('Escenario', p.escenarioTitulo),
            dato('Estado', [chipEstado(p.estado), p.motivo ? h('div', { class: 'plt-nota' }, p.motivo) : null]),
            dato('Inicio / fin', `${fmtFecha(p.inicio)} → ${fmtFecha(p.fin)}`),
            dato('Duración', fmtDur(p.duracionSeg)),
            dato('Pasos completados', `${p.pasosCompletados} de ${p.pasosTotales}${p.pasosPrevios ? ` (${p.pasosPrevios} ya superados antes)` : ''}`),
            dato('Puntos', p.puntos),
            dato('Violaciones de seguridad RF', p.violacionesSeguridad)),
          h('div', { class: 'plt-h3' }, 'Pasos superados en esta práctica'),
          p.pasos.length
            ? h('ol', { class: 'plt-lista' }, p.pasos.map((s) => h('li', {}, `${/^Paso \d/.test(s.titulo) ? '' : `Paso ${s.indice + 1}: `}${s.titulo} —${s.auto ? 'superado al cargar el escenario' : `a los ${fmtDur(s.segundos)}`}`)))
            : h('p', { class: 'plt-nota' }, 'Ningún paso superado.'),
          h('div', { class: 'plt-h3' }, `Mediciones guardadas (${p.mediciones.length})`),
          p.mediciones.length
            ? h('div', { class: 'plt-tabla-cont' }, h('table', { class: 'plt-tabla' },
              h('thead', {}, h('tr', {}, campos.map((c) => h('th', {}, c)))),
              h('tbody', {}, p.mediciones.map((m) => h('tr', {}, campos.map((c) => h('td', {}, m[c] ?? '')))))))
            : h('p', { class: 'plt-nota' }, 'No se guardaron mediciones (botón Save) durante la práctica.'),
        ], {
          pie: [
            h('button', { class: 'plt-btn plt-btn-peligro', type: 'button', onclick: eliminar }, 'Eliminar registro'),
            h('span', { style: 'flex:1' }),
            h('button', { class: 'plt-btn', type: 'button', onclick: () => abrirHistorial(filtroVuelta) }, 'Volver al historial'),
          ],
        });
      }

      // ---------------------------------------------------------------- modo dos pantallas
      // Solo cambia la colocación (CSS en plataforma.css): los elementos siguen en el mismo documento, así que
      // getElementById, los onclick inline y todo el simulador funcionan exactamente igual.
      const bancoPruebas = document.querySelector('main > section > div:nth-of-type(2)');
      if (bancoPruebas) bancoPruebas.classList.add('plt-banco');
      let modoPantallas = { dos: false };
      function aplicarPantallas(m) {
        modoPantallas = m;
        const b = document.body;
        b.classList.toggle('plt-dos', m.dos);
        b.classList.toggle('plt-dos-izq', m.dos && m.analizador === 'izq');
        b.classList.toggle('plt-dos-der', m.dos && m.analizador === 'der');
        if (m.dos) b.style.setProperty('--plt-f', String(m.fraccion));
        else b.style.removeProperty('--plt-f');
        // El simulador redibuja la gráfica al redimensionar (13-guardado-reporte.js)
        requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
      }
      if (api.alCambiarPantallas) api.alCambiarPantallas(aplicarPantallas);

      // ---------------------------------------------------------------- arranque
      api.alAbrirPanel((panel) => (panel === 'historial' ? abrirHistorial() : abrirAlumnos()));
      actualizarCabecera();
      api.alumnos.activo().then((a) => {
        alumnoActivo = a;
        // La práctica inicial (window.onload → escenario 1) se asigna al alumno activo si aún no tenía actividad.
        if (intento && !intento.alumnoId && !intento.idRegistro) intento.alumnoId = a ? a.id : null;
        actualizarCabecera();
      }).catch((e) => { errorGuardado = msgError(e); actualizarCabecera(); });

      // Acceso para pruebas automáticas y futuras ampliaciones (solo lectura + abrir paneles).
      window.pimPlataforma = Object.freeze({
        abrirAlumnos: () => abrirAlumnos(),
        abrirHistorial: (alumnoId) => abrirHistorial(alumnoId ? { alumnoId } : null),
        estado: () => ({
          alumnoActivo: alumnoActivo ? { ...alumnoActivo } : null,
          practicaEnCurso: intento ? { escenarioId: intento.sc.id, registrada: !!intento.idRegistro, alumnoId: intento.alumnoId } : null,
          errorGuardado,
          pantallas: { ...modoPantallas },
        }),
        esperarGuardado: guardarPendientes,
      });
    })();
