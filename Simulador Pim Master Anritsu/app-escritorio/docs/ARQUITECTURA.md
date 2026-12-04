# Arquitectura de la aplicación de escritorio

## 1. Principio: el simulador no se toca

```
HTML original (monolítico, 254 KB)          ← intacto, copia de seguridad en BACKUP_pre_modular_2026-12-03/
   │ separación verificada byte a byte
   ▼
Versión web modular (index.html + css/ + js/01…13 + assets/img)   ← carpeta del proyecto
   │ copia idéntica (JS, CSS e imágenes sin cambios)
   ▼
app-escritorio/src/renderer/   ← único cambio en index.html: <meta CSP> + fuentes locales en vez de Google Fonts
```

Los 13 archivos `js/` son scripts clásicos (no módulos ES) cargados en el orden original al final del
`<body>`, porque el simulador usa 64 manejadores `onclick`/`onchange` inline que llaman a funciones
globales y a `state`, y código que se ejecuta al cargar (getElementById, `TRAINING_SCENARIOS` llama a
`calImgHtml`).

## 2. Procesos y seguridad

```
┌──────────────────────── Proceso principal (Node.js) ────────────────────────┐
│ main.js  ventana, menú, sesión        protocolo.js  app://simulador, app://manuales │
│ ipc.js   canales validados            almacen.js    JSON en carpeta de datos        │
│ documentacion.js  visor PDF            servicios/ alumnos, practicas, validacion     │
└───────────────▲─────────────────────────────────────────────────────────────┘
                │ ipcRenderer.invoke (solo canales concretos)
┌───────────────┴─ preload.js (sandbox, contextIsolation) ─┐
│ contextBridge.exposeInMainWorld('pimApp', {...})         │
└───────────────▲──────────────────────────────────────────┘
                │ window.pimApp (sin Node, sin ipcRenderer, sin rutas)
┌───────────────┴─ Renderer: simulador (app://simulador/index.html) ─┐
└────────────────────────────────────────────────────────────────────┘
```

Medidas aplicadas (recomendaciones oficiales de seguridad de Electron):

| Medida | Dónde |
|---|---|
| `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true` | main.js, documentacion.js |
| Preload con `contextBridge`; nunca se expone `ipcRenderer` | preload.js |
| Protocolo propio `app://` en lugar de `file://`; bloqueo de `../` fuera de la carpeta base | protocolo.js |
| Content-Security-Policy (meta + cabecera). `script-src 'self'`; `script-src-attr 'unsafe-inline'` solo para conservar los onclick inline originales | protocolo.js, index.html |
| Toda petición que no sea `app:`/`data:`/`blob:` se cancela → offline real | main.js (`webRequest.onBeforeRequest`) |
| Ventanas nuevas denegadas; navegación fuera de `app://` bloqueada; `<webview>` prohibido | main.js |
| Permisos (cámara, micro, geolocalización, notificaciones…) denegados | main.js |
| IPC: solo se aceptan llamadas desde `app://simulador/`; claves y tamaños validados | ipc.js, almacen.js |
| Manuales: solo `.pdf` existentes en la carpeta de manuales | documentacion.js |
| Fusibles: RunAsNode, NODE_OPTIONS y --inspect desactivados; integridad ASAR; solo carga desde ASAR | forge.config.js |
| DevTools desactivadas en la app empaquetada (salvo `--depuracion`) | main.js |
| Instancia única | main.js |

## 3. Datos persistentes

| Modo | Carpeta de datos |
|---|---|
| Instalada (Squirrel) | `%APPDATA%\Simulador PIM Master MW82119B\` |
| Portable (ZIP) | `<carpeta del .exe>\datos\` (o `%APPDATA%` si no se puede escribir) |
| Desarrollo | `%APPDATA%\Simulador PIM Master MW82119B\` |

Archivos: `config.json` (ventana y alumno activo), `datos-usuario.json` (almacén genérico `pimApp.almacen`),
`alumnos.json` y `practicas.json` (clave = UUID de cada registro). Escritura
atómica; un archivo dañado se aparta como `*.danado-<fecha>` y se empieza de cero.

## 4. API para el simulador (`window.pimApp`)

```js
await pimApp.info();                       // { nombre, version, modoDatos, capacidades, ... }
await pimApp.almacen.guardar('clave', valor); await pimApp.almacen.leer('clave');
await pimApp.almacen.borrar('clave');      await pimApp.almacen.claves();
await pimApp.documentacion.listar();       await pimApp.documentacion.abrir('Archivo.pdf');
// Implementados en 1.1.0 (validación en el proceso principal; errores en español):
pimApp.alumnos.{listar, obtener, crear, actualizar, eliminar, activo, establecerActivo}
pimApp.practicas.{iniciar, actualizar, finalizar, listar, obtener, eliminar, exportarCsv}
pimApp.alAbrirPanel(cb)                    // el menú Alumnos pide abrir 'alumnos' | 'historial'
// Preparados (hoy devuelven { ok:false, codigo:'NO_IMPLEMENTADO' }):
pimApp.evaluaciones.{registrar, listar}
pimApp.progreso.{guardar, cargar}
pimApp.informes.{generarPdf}
```

Los archivos 01–13 del simulador **no llaman** a ninguna de estas funciones; solo lo hace `14-plataforma.js`.
En el navegador `window.pimApp` no existe, así que cualquier ampliación debe comprobar `if (window.pimApp?.esEscritorio)` para que la versión web
siga funcionando.

## 5. Registro de alumnos e historial de prácticas (v1.1.0)

**Proceso principal** — `servicios/alumnos.js` (`ServicioAlumnos`) y `servicios/practicas.js` (`ServicioPracticas`),
con `servicios/validacion.js` (`ErrorValidacion`, texto saneado sin caracteres de control, longitudes máximas,
ids `[a-zA-Z0-9_-]{8,64}`). Un alumno: `nombre` (≤60), `apellidos` (≤80), `empresa` (≤80), `identificador` (≤30,
único sin distinguir mayúsculas/acentos). Eliminar un alumno borra sus prácticas. Una práctica: alumno, escenario,
estado (`en_curso` → `completada` | `abandonada` | `interrumpida`), inicio/fin/duración, `pasos[{indice, titulo,
segundos, auto}]`, `pasosPrevios`, `pasosCompletados`, `puntos`, `violacionesSeguridad`, `mediciones` (≤40) y
versión de la app. Al arrancar, las prácticas que quedaron `en_curso` pasan a `interrumpida`. El CSV usa `;`,
BOM UTF-8, fechas en español y protección contra fórmulas (`=`, `+`, `-`, `@`).

**Renderer** — `js/14-plataforma.js` (solo si `window.pimApp?.esEscritorio`):
- Envuelve `selectTrainingScenario` y `resetCurrentScenario` (mismas firmas y resultado). Antes de llamar a la
  original toma la línea base (pasos hechos, `state.score`, `state.safetyViolations`, nº de mediciones); los pasos
  que el propio `setupFn` deja superados al cargar el escenario se marcan `auto` y no cuentan como actividad.
- Cada segundo compara el estado con la línea base: el registro se crea en la primera actividad real (paso,
  violación o medición) y se actualiza si cambia; al completar todos los pasos se cierra como `completada`.
  Las operaciones de cada práctica se encolan en orden (crear → actualizar → cerrar).
- Interfaz con DOM construido por código (`textContent`, nunca `innerHTML`) → nombres con HTML se muestran como
  texto. Estilos propios con prefijo `plt-` en `css/plataforma.css`.

## 6. Modo dos pantallas (v1.2.0)

`src/main/pantallas.js` busca la pantalla de la ventana y una vecina **a izquierda o derecha** (bordes contiguos,
solape vertical > 200 px), extiende la ventana sobre la unión de sus áreas de trabajo y envía al renderer
`plataforma:pantallas` → `{ dos, analizador: 'izq'|'der', fraccion }` (fracción de la ventana que ocupa la pantalla
izquierda). Guarda los límites "normales" (con la misma tolerancia de ±2 px que la ventana) y `dosPantallas` en
`config.json`; reacciona a `display-removed/added/metrics-changed`. Se reenvía el modo en cada `did-finish-load`
(recargas incluidas).

En el renderer, `14-plataforma.js` solo añade clases al `<body>` (`plt-dos`, `plt-dos-izq|der`) y la variable
`--plt-f`; `plataforma.css` convierte el `<body>` en una rejilla de 3 columnas y pone `main` y `section` en
`display: contents`, de modo que cabecera, chasis, panel LAB y banco se colocan en columnas distintas **sin
moverlos del documento**: `getElementById`, los `onclick` inline y la lógica del simulador no cambian. Tras el
cambio se lanza un evento `resize` para que la gráfica se redibuje.

Además, el protocolo `app://` envía `Cache-Control: no-cache` para que tras una actualización nunca se use un
CSS/JS antiguo de la caché.

## 7. Cómo implementar las ampliaciones pendientes

1. **Evaluaciones / progreso**: seguir el modelo de `servicios/practicas.js` (clase con `Almacen` propio,
   validación con `validacion.js`), registrarlo en `ipc.js` y marcar `implementado: true` en `CAPACIDADES`
   de `futuros.js`. Los datos de prácticas ya contienen lo necesario (pasos, tiempos, puntos, seguridad).
2. **Enganche con el simulador**: ampliar `js/14-plataforma.js`; no modificar los archivos 01–13.
3. **Informes PDF**: plantilla HTML local + `webContents.printToPDF()` en el proceso principal, guardado
   con `dialog.showSaveDialog`.
4. Si se añaden operaciones nuevas, actualizar también `OPERACIONES` en `preload.js` (los preload
   en sandbox no pueden importar archivos locales).
