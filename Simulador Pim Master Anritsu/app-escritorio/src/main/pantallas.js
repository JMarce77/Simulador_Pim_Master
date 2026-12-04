'use strict';
/**
 * Modo dos pantallas: la ventana del simulador se extiende sobre dos monitores colocados lado a lado.
 * El analizador se queda en la pantalla donde estaba la ventana y el panel LAB (Entrenamiento Guiado) y el
 * Banco de Pruebas pasan a la otra. Es solo una distribución distinta de la MISMA página: el simulador
 * no cambia. Al desactivarlo la ventana recupera su tamaño y posición anteriores.
 */
const { screen, dialog } = require('electron');

let ventana = null;
let almacenConfig = null;
let alCambiar = () => {};
let limitesNormales = () => ventana.getNormalBounds();
const estado = { dos: false, analizador: 'izq', fraccion: 0.5, limitesNormales: null, maximizadaNormal: false, aplicando: false };

const solape = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));

/** Pantalla de la ventana + pantalla vecina a izquierda o derecha (o null si no hay). */
function buscarPareja() {
  const todas = screen.getAllDisplays();
  if (todas.length < 2 || !ventana) return null;
  const base = screen.getDisplayMatching(ventana.getNormalBounds());
  const a = base.bounds;
  const candidatas = todas
    .filter((d) => d.id !== base.id)
    .map((d) => {
      const b = d.bounds;
      const lado = Math.abs(b.x - (a.x + a.width)) <= 2 ? 'der' : Math.abs(b.x + b.width - a.x) <= 2 ? 'izq' : null;
      return { d, lado, vertical: solape(a.y, a.y + a.height, b.y, b.y + b.height) };
    })
    .filter((c) => c.lado && c.vertical > 200)
    .sort((x, y) => y.vertical - x.vertical);
  if (!candidatas.length) return null;
  return { base, otra: candidatas[0].d, ladoOtra: candidatas[0].lado };
}

function calcular(pareja) {
  const { base, otra, ladoOtra } = pareja;
  const izq = ladoOtra === 'der' ? base : otra;
  const der = ladoOtra === 'der' ? otra : base;
  const y = Math.max(izq.workArea.y, der.workArea.y);
  const abajo = Math.min(izq.workArea.y + izq.workArea.height, der.workArea.y + der.workArea.height);
  const x = izq.workArea.x;
  const ancho = der.workArea.x + der.workArea.width - x;
  return {
    limites: { x, y, width: ancho, height: abajo - y },
    analizador: ladoOtra === 'der' ? 'izq' : 'der',
    fraccion: izq.workArea.width / ancho, // parte de la ventana que ocupa la pantalla izquierda
  };
}

function notificar() {
  if (ventana && !ventana.isDestroyed()) {
    ventana.webContents.send('plataforma:pantallas', estado.dos
      ? { dos: true, analizador: estado.analizador, fraccion: estado.fraccion }
      : { dos: false });
  }
  alCambiar(estado.dos);
}

function aplicarLimites(c) {
  estado.aplicando = true;
  if (ventana.isFullScreen()) ventana.setFullScreen(false);
  if (ventana.isMaximized()) ventana.unmaximize();
  ventana.setBounds(c.limites);
  estado.analizador = c.analizador;
  estado.fraccion = c.fraccion;
  setTimeout(() => { estado.aplicando = false; }, 800);
}

/** Activa el modo. silencioso = al arrancar (sin avisos; si no es posible se queda en una pantalla). */
async function activar({ silencioso = false } = {}) {
  if (estado.dos) return true;
  const pareja = buscarPareja();
  if (!pareja) {
    if (!silencioso) {
      await dialog.showMessageBox(ventana, {
        type: 'info', title: 'Modo dos pantallas', message: 'No se ha encontrado una segunda pantalla al lado.',
        detail: 'Conecte un segundo monitor y colóquelo a la izquierda o a la derecha del actual ' +
          '(Configuración › Sistema › Pantalla). Si están uno encima del otro, este modo no está disponible.',
      });
    }
    return false;
  }
  if (!silencioso && pareja.base.scaleFactor !== pareja.otra.scaleFactor) {
    const { response } = await dialog.showMessageBox(ventana, {
      type: 'warning', buttons: ['Activar igualmente', 'Cancelar'], defaultId: 0, cancelId: 1,
      title: 'Modo dos pantallas', message: 'Las dos pantallas tienen distinto escalado.',
      detail: `Escalado: ${Math.round(pareja.base.scaleFactor * 100)} % y ${Math.round(pareja.otra.scaleFactor * 100)} %. ` +
        'La ventana puede verse algo más grande o más pequeña en una de ellas. Para un resultado óptimo, ' +
        'ponga el mismo escalado en Configuración › Sistema › Pantalla.',
    });
    if (response !== 0) return false;
  }
  estado.limitesNormales = limitesNormales();
  estado.maximizadaNormal = ventana.isMaximized();
  aplicarLimites(calcular(pareja));
  estado.dos = true;
  notificar();
  guardar();
  return true;
}

function desactivar() {
  if (!estado.dos) return;
  estado.dos = false;
  estado.aplicando = true;
  if (estado.limitesNormales) ventana.setBounds(estado.limitesNormales);
  if (estado.maximizadaNormal) ventana.maximize();
  setTimeout(() => { estado.aplicando = false; }, 800);
  notificar();
  guardar();
}

function alternar() { return estado.dos ? desactivar() : activar(); }

/** Si cambian los monitores (se desconecta uno, cambia la resolución…) se recoloca o se vuelve a una pantalla. */
function revisarPantallas() {
  if (!estado.dos || !ventana || ventana.isDestroyed()) return;
  const pareja = buscarPareja();
  if (!pareja) { desactivar(); return; }
  aplicarLimites(calcular(pareja));
  notificar();
}

function guardar() {
  if (!almacenConfig) return;
  try {
    const previo = almacenConfig.leer('ventana', {}) || {};
    almacenConfig.guardar('ventana', estado.dos
      ? { ...previo, limites: estado.limitesNormales || previo.limites, maximizada: estado.maximizadaNormal, dosPantallas: true }
      : { ...previo, dosPantallas: false });
  } catch { /* no crítico */ }
}

function iniciar(v, { almacen, alCambiarModo, limitesNormales: fnLimites }) {
  ventana = v;
  almacenConfig = almacen;
  if (fnLimites) limitesNormales = fnLimites;
  if (alCambiarModo) alCambiar = alCambiarModo;
  // La página (también tras recargarla) recibe el modo actual al terminar de cargar.
  ventana.webContents.on('did-finish-load', notificar);
  screen.on('display-removed', revisarPantallas);
  screen.on('display-added', revisarPantallas);
  const metricas = () => setTimeout(revisarPantallas, 300);
  screen.on('display-metrics-changed', metricas);
  ventana.once('closed', () => {
    screen.removeListener('display-removed', revisarPantallas);
    screen.removeListener('display-added', revisarPantallas);
    screen.removeListener('display-metrics-changed', metricas);
    ventana = null;
  });
}

module.exports = {
  iniciar,
  activar,
  desactivar,
  alternar,
  activo: () => estado.dos,
  /** true mientras el propio modo mueve la ventana (no hay que guardar esos límites como "normales"). */
  ocupado: () => estado.aplicando,
};
