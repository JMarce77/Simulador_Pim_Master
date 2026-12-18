'use strict';
/**
 * Proceso principal de Electron — Simulador PIM Master MW82119B-0900.
 * Carga el simulador HTML existente sin modificar su lógica, con las medidas de seguridad recomendadas:
 * contextIsolation, sandbox, sin nodeIntegration, protocolo propio app://, CSP, navegación y permisos bloqueados.
 */
const { app, BrowserWindow, Menu, session, shell, screen } = require('electron');
const path = require('node:path');

// Instalador Squirrel: crear/eliminar accesos directos y salir (debe ir lo primero).
if (require('./squirrel').gestionarEventoSquirrel()) {
  return;
}

const { configurarCarpetaDatos, rutas } = require('./rutas');
const protocolo = require('./protocolo');
const { registrarIpc } = require('./ipc');
const { construirMenu } = require('./menu');
const { Almacen } = require('./almacen');
const pantallas = require('./pantallas');

app.setName('Simulador PIM Master MW82119B');
app.setAppUserModelId('com.formacion.simuladorpimmaster');
const modoDatos = configurarCarpetaDatos();
protocolo.registrarEsquemaPrivilegiado();

// Una sola instancia: si se abre otra vez, se enfoca la ventana existente.
if (!app.requestSingleInstanceLock()) {
  app.quit();
  return;
}

let ventanaPrincipal = null;
let almacenConfig = null;

// ---------------------------------------------------------------------------
// Seguridad global de todos los webContents
// ---------------------------------------------------------------------------
app.on('web-contents-created', (_e, contenidos) => {
  // Ninguna ventana nueva desde la página (enlaces externos → navegador del sistema solo si son https).
  contenidos.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  // La página del simulador no puede navegar fuera de app://
  contenidos.on('will-navigate', (evento, url) => {
    if (!url.startsWith(`${protocolo.ORIGEN_SIMULADOR}/`) && !url.startsWith(`${protocolo.ORIGEN_MANUALES}/`)) {
      evento.preventDefault();
    }
  });
  contenidos.on('will-attach-webview', (evento) => evento.preventDefault());
});

function configurarSesion() {
  const ses = session.defaultSession;
  // El simulador no necesita cámara, micrófono, geolocalización, notificaciones, etc.
  ses.setPermissionRequestHandler((_wc, _permiso, responder) => responder(false));
  ses.setPermissionCheckHandler(() => false);
  // Bloquear cualquier petición de red externa: la app funciona 100 % offline.
  // (file: lo usa solo el manejador del protocolo app:// en el proceso principal; Chromium impide
  //  que una página app:// cargue file:// por sí misma.)
  ses.webRequest.onBeforeRequest((detalles, responder) => {
    const permitido = /^(app|file|blob|data|devtools|chrome-extension|chrome):/.test(detalles.url);
    responder({ cancel: !permitido });
  });
  // Descargas (p. ej. "Exportar Reporte"): proponer la carpeta Documentos con el nombre original.
  ses.on('will-download', (_e, item) => {
    item.setSaveDialogOptions({
      title: 'Guardar reporte',
      defaultPath: path.join(app.getPath('documents'), item.getFilename()),
    });
  });
}

// ---------------------------------------------------------------------------
// Ventana principal (con posición/tamaño persistentes)
// ---------------------------------------------------------------------------
function limitesGuardadosValidos(b) {
  if (!b || typeof b.width !== 'number') return null;
  const visible = screen.getAllDisplays().some((d) => {
    const a = d.workArea;
    return b.x < a.x + a.width - 100 && b.x + b.width > a.x + 100 && b.y >= a.y - 20 && b.y < a.y + a.height - 100;
  });
  return visible ? b : null;
}

function crearVentanaPrincipal() {
  const guardado = almacenConfig.leer('ventana', null);
  const limites = limitesGuardadosValidos(guardado && guardado.limites);

  ventanaPrincipal = new BrowserWindow({
    width: 1480,
    height: 940,
    minWidth: 1024,
    minHeight: 680,
    title: 'Simulador PIM Master MW82119B-0900',
    icon: rutas.icono,
    backgroundColor: '#0b1220',
    show: false,
    webPreferences: {
      preload: rutas.preload,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      spellcheck: false,
      // Las medidas y la caducidad de calibración deben avanzar aunque otra ventana tape el equipo.
      backgroundThrottling: false,
      devTools: !app.isPackaged || process.argv.includes('--depuracion'),
    },
  });

  // setBounds() tras crear la ventana (y no width/height en el constructor): en Windows el constructor
  // añade el marco invisible y la ventana crecería unos píxeles en cada arranque.
  if (limites) ventanaPrincipal.setBounds(limites);
  if (guardado && guardado.maximizada) ventanaPrincipal.maximize();
  // Con escalado de pantalla (125 %, 150 %…) Windows redondea ±1–2 px: si el usuario no ha cambiado
  // realmente la ventana se conservan los límites aplicados, para que no "crezca" en cada arranque.
  const limitesActuales = () => {
    const actuales = ventanaPrincipal.getNormalBounds();
    return limites && ['x', 'y', 'width', 'height'].every((k) => Math.abs(actuales[k] - limites[k]) <= 2) ? limites : actuales;
  };

  Menu.setApplicationMenu(construirMenu(ventanaPrincipal, { modoDatos, pantallas }));
  pantallas.iniciar(ventanaPrincipal, {
    almacen: almacenConfig,
    limitesNormales: limitesActuales,
    alCambiarModo: (dos) => {
      const item = Menu.getApplicationMenu()?.getMenuItemById('dosPantallas');
      if (item) item.checked = dos;
    },
  });

  ventanaPrincipal.once('ready-to-show', () => {
    ventanaPrincipal.show();
    // Se recuerda el último modo; si ya no hay segunda pantalla se queda en una (sin avisos).
    if (guardado && guardado.dosPantallas) pantallas.activar({ silencioso: true });
  });

  const guardarEstado = () => {
    if (!ventanaPrincipal || ventanaPrincipal.isDestroyed()) return;
    // En modo dos pantallas se conservan los límites "normales" (los guarda pantallas.js).
    if (pantallas.activo() || pantallas.ocupado()) return;
    try {
      almacenConfig.guardar('ventana', {
        limites: limitesActuales(),
        maximizada: ventanaPrincipal.isMaximized(),
      });
    } catch { /* no crítico */ }
  };
  // Se guarda al mover/redimensionar (con retardo) y al cerrar: así se conserva aunque Windows cierre la app.
  let temporizador = null;
  const guardarConRetardo = () => { clearTimeout(temporizador); temporizador = setTimeout(guardarEstado, 600); };
  for (const ev of ['resize', 'move', 'maximize', 'unmaximize']) ventanaPrincipal.on(ev, guardarConRetardo);
  let permitirCierre = false;
  let guardando = false;
  ventanaPrincipal.on('close', async ev => {
    clearTimeout(temporizador);
    guardarEstado();
    const v = ventanaPrincipal;
    if (permitirCierre || v.webContents.isCrashed()) return;
    ev.preventDefault();
    if (guardando) return;
    guardando = true;
    try {
      await v.webContents.executeJavaScript('window.pimPlataforma?.esperarGuardado()');
      permitirCierre = true;
    } catch {
      const { response } = await require('electron').dialog.showMessageBox(v, {
        type: 'warning', message: 'No se pudo guardar el historial. ¿Cerrar y perder los cambios pendientes?',
        buttons: ['Volver al simulador', 'Cerrar sin guardar'], defaultId: 0, cancelId: 0
      });
      permitirCierre = response === 1;
    } finally { guardando = false; }
    if (permitirCierre && !v.isDestroyed()) v.close();
  });
  // Al cerrar el simulador se cierra toda la app (también los visores de manuales abiertos).
  ventanaPrincipal.on('closed', () => { ventanaPrincipal = null; app.quit(); });

  ventanaPrincipal.loadURL(`${protocolo.ORIGEN_SIMULADOR}/index.html`);
}

app.on('second-instance', () => {
  if (!ventanaPrincipal) return;
  if (ventanaPrincipal.isMinimized()) ventanaPrincipal.restore();
  ventanaPrincipal.focus();
});

app.whenReady().then(() => {
  almacenConfig = new Almacen(rutas.datos, 'config');
  protocolo.registrarManejador();
  configurarSesion();
  registrarIpc({ modoDatos, almacenConfig });
  crearVentanaPrincipal();
});

app.on('window-all-closed', () => app.quit());
