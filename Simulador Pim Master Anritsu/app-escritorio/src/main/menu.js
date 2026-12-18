'use strict';
/** Menú de la aplicación (en español). */
const { Menu, app, dialog, shell } = require('electron');
const documentacion = require('./documentacion');
const { rutas } = require('./rutas');

function construirMenu(ventana, { modoDatos, pantallas }) {
  const manuales = documentacion.listarManuales();

  const plantilla = [
    {
      label: '&Archivo',
      submenu: [
        {
          label: 'Reiniciar simulador',
          accelerator: 'CmdOrCtrl+R',
          click: async () => {
            const { response } = await dialog.showMessageBox(ventana, {
              type: 'question',
              buttons: ['Reiniciar', 'Cancelar'],
              defaultId: 1,
              cancelId: 1,
              title: 'Reiniciar simulador',
              message: '¿Reiniciar el simulador?',
              detail: 'Se perderán las mediciones guardadas en memoria y el progreso del escenario actual (igual que al recargar la página original).',
            });
            if (response === 0) {
              try {
                await ventana.webContents.executeJavaScript('window.pimPlataforma?.esperarGuardado()');
                ventana.webContents.reload();
              } catch { dialog.showErrorBox('Historial', 'No se ha podido guardar. Reinicio cancelado.'); }
            }
          },
        },
        { type: 'separator' },
        { label: 'Salir', accelerator: 'Alt+F4', role: 'quit' },
      ],
    },
    {
      label: '&Ver',
      submenu: [
        { label: 'Pantalla completa', role: 'togglefullscreen' },
        {
          id: 'dosPantallas',
          label: 'Modo dos pantallas (panel LAB y banco en la otra pantalla)',
          type: 'checkbox',
          checked: false,
          accelerator: 'CmdOrCtrl+Shift+D',
          // El estado de la marca lo fija pantallas.js (puede que no se active si no hay segunda pantalla).
          click: (item) => { item.checked = pantallas.activo(); pantallas.alternar(); },
        },
        { type: 'separator' },
        { label: 'Aumentar zoom', role: 'zoomIn', accelerator: 'CmdOrCtrl+=' },
        { label: 'Reducir zoom', role: 'zoomOut' },
        { label: 'Tamaño real', role: 'resetZoom' },
        ...(app.isPackaged ? [] : [{ type: 'separator' }, { label: 'Herramientas de desarrollo', role: 'toggleDevTools' }]),
      ],
    },
    {
      label: 'A&lumnos',
      submenu: [
        { label: 'Seleccionar / gestionar alumnos…', accelerator: 'CmdOrCtrl+L', click: () => ventana.webContents.send('plataforma:abrir', 'alumnos') },
        { label: 'Historial de prácticas…', accelerator: 'CmdOrCtrl+H', click: () => ventana.webContents.send('plataforma:abrir', 'historial') },
      ],
    },
    {
      label: '&Documentación',
      submenu: [
        ...(manuales.length
          ? manuales.map((m) => ({ label: m.titulo.replace(/&/g, '&&'), click: () => documentacion.abrirManual(m.archivo) }))
          : [{ label: '(No se encontraron manuales)', enabled: false }]),
        { type: 'separator' },
        { label: 'Abrir carpeta de manuales…', click: () => documentacion.abrirCarpetaManuales() },
      ],
    },
    {
      label: 'Ay&uda',
      submenu: [
        { label: 'Abrir carpeta de datos…', click: () => shell.openPath(rutas.datos) },
        { type: 'separator' },
        {
          label: 'Acerca de…',
          click: () =>
            dialog.showMessageBox(ventana, {
              type: 'info',
              title: 'Acerca de',
              message: `${app.getName()} ${app.getVersion()}`,
              detail:
                'Simulador de entrenamiento del analizador PIM MW82119B-0900 (E-GSM 900) con Site Master Opt. 331.\n' +
                'Herramienta de formación: no sustituye al equipo real ni a su documentación oficial.\n\n' +
                `Electron ${process.versions.electron} · Chromium ${process.versions.chrome}\n` +
                `Datos: ${rutas.datos} (${modoDatos})`,
            }),
        },
      ],
    },
  ];
  return Menu.buildFromTemplate(plantilla);
}

module.exports = { construirMenu };
