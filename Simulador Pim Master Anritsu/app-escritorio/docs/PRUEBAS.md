# Cambios sin versión — Calibración OSL del Site Master con kits Anritsu en VNA RF OUT (04/12/2026)

Nuevo: banco **1B** (puerto VNA RF OUT, Type N hembra, Opt. 331) con selector de kit Anritsu **OSLN50A-8**
(Type N macho, rosca en el puerto) / **OSLNF50A-8** (Type N hembra: no rosca, se avisa) y extremos OPEN, SHORT, LOAD
y línea (SUT VNA); asistente *Start Cal* OSL Standard con **Shift + Cal (2)** (o 2 Cal en Site Master), según la
Cable & Antenna Analyzer Measurement Guide 3-6; modelo vectorial del puerto (CAL OFF con errores de directividad,
adaptación y seguimiento; CAL ON con residuo > 42 dB); modo **Smith Chart**; Start/Stop Freq 2 MHz – 3 GHz;
E0 pasa a 7 pasos (OSL + verificación de la carga) y E8 a 7 pasos (OSL antes del barrido de línea).
Sustituye a una primera versión con kits R&S FSH-Z28/Z29, retirada por no ser accesorios de Anritsu.

| Prueba | Resultado |
|---|---|
| `driver_pagina.js` (10 escenarios) en la versión web (`index.html` servida en 127.0.0.1) | ✅ 10/10, E0 7/7, E8 7/7, 0 violaciones en E0–E8, E9 con 2 |
| `driver_osl_vna.js` (nuevo: banco 1B, Shift + Cal, avisos, conector OSLNF50A-8, física, Smith, E0/E8 con clics reales) | ✅ 48/48 |
| Consola del navegador | ✅ sin errores |

No ejecutado: `prueba-electron.mjs` sobre la app de escritorio (no hay `node_modules` en esta carpeta; hace falta
`npm install`). El script ya incluye la fase 5B con `driver_osl_vna.js`. Los instaladores de `entrega/` siguen
siendo la 1.2.0 sin estos cambios.

---|---|
| `driver_pagina.js` (10 escenarios) en la versión web (`index.html` servida en 127.0.0.1) | ✅ 10/10, E0 7/7, E8 7/7, 0 violaciones en E0–E8, E9 con 2 |
| `driver_osl_vna.js` (nuevo: banco 1B, 2 Cal, avisos, límite FSH-Z29, física, Smith, E0/E8 con clics reales) | ✅ 46/46 |
| Consola del navegador | ✅ sin errores |

No ejecutado: `prueba-electron.mjs` sobre la app de escritorio (no hay `node_modules` en esta carpeta; hace falta
`npm install`). El script ya incluye la fase 5B con `driver_osl_vna.js`. Los instaladores de `entrega/` siguen
siendo la 1.2.0 sin estos cambios.

---

# Informe de pruebas — v1.2.0 (03/12/2026)

## Versión 1.2.0 — Modo dos pantallas

Equipo de prueba: dos monitores 1920×1080 lado a lado, escalado 120 % (1600×860 puntos cada uno).

| Prueba | Resultado |
|---|---|
| Ver › Modo dos pantallas: ventana sobre los dos monitores; analizador en la pantalla de origen; LAB y banco en la otra | ✅ (desarrollo e instalada) |
| Ventana en el monitor derecho → analizador a la derecha, paneles a la izquierda | ✅ |
| El instrumento cabe entero en el alto de la pantalla (sin barra de desplazamiento) | ✅ |
| **10/10 escenarios completados con el modo activo**; 0 violaciones RF en E0–E8 | ✅ |
| Panel LAB oculto → el banco ocupa toda la otra pantalla | ✅ |
| Ventana de Alumnos centrada en la pantalla de los paneles | ✅ |
| Ctrl+Mayús+D activa/desactiva; al desactivar vuelve al tamaño/posición anteriores sin reiniciar el simulador | ✅ |
| Modo recordado al cerrar y reabrir; tamaño estable (sin crecer 1 px por el redondeo del 120 %) | ✅ |
| Recargar la página (Ctrl+R) mantiene el modo | ✅ |
| Regresión: completa 28/28 · persistencia 7/7 · alumnos 25/25 · alumnos2 11/11 | ✅ desarrollo, portable e instalada (persistencia: portable) |
| Actualización real 1.1.0 → 1.2.0 con doble clic en el Explorador; `app.asar` instalado = compilado | ✅ |

No probado: monitores con **distinto escalado** (aquí ambos al 120 %; la app avisa antes de activar),
monitores **uno encima de otro** (el modo indica que no está disponible) y **desconectar un monitor** con el modo
activo (la lógica vuelve a una pantalla, pero no se ha desenchufado físicamente).

---

# Informe de pruebas — v1.1.0 (03/12/2026)

## 0. Versión 1.1.0 — Registro de alumnos e historial de prácticas

Fases nuevas de `prueba-electron.mjs`: `alumnos` (carpeta de datos vacía) y `alumnos2` (tras reabrir).
Las fases `completa` y `persistencia` se repitieron para comprobar que el simulador sigue intacto.

| Fase | Desarrollo | Portable (ZIP) | Instalada (Setup.exe) |
|---|---|---|---|
| completa (simulador, seguridad, manuales, 10/10 escenarios) | ✅ 28/28 | ✅ 28/28 | ✅ 28/28 |
| persistencia | — | ✅ 7/7 | (1.0.0: 7/7; código sin cambios) |
| alumnos | ✅ 25/25 | ✅ 25/25 | ✅ 25/25 |
| alumnos2 | ✅ 11/11 | ✅ 11/11 | ✅ 11/11 |

Qué cubren `alumnos` + `alumnos2`: alta por la interfaz real (formulario › «Guardar y usar», texto saneado);
abrir el simulador sin actuar no crea prácticas; validaciones (obligatorio, identificador duplicado, longitud,
tipo, id con `../`, práctica de alumno inexistente); nombres con HTML mostrados como texto (sin inyección);
**10/10 escenarios completados con el registro activo y 0 violaciones RF en E0–E8**; 10 prácticas
«Completada» con pasos, tiempos y puntos coherentes; E4 registra las mediciones (−126.6 / −79.9 dBm); E9
registra 2 violaciones y 500 puntos; práctica en curso creada al superar un paso y cerrada como «Incompleta»
al cambiar de escenario; cambiar de escenario sin actividad no crea registros; interfaz del historial (tabla,
mapa E0–E9, detalle); práctica abierta al cerrar la app → «Interrumpida» al reabrir; alumno activo recordado;
editar alumno renombra su historial; eliminar alumno borra sus 12 prácticas; consola sin errores; 0 peticiones
externas.

Pruebas manuales en el escritorio real (doble clic en el Explorador):
- **Actualización 1.0.0 → 1.1.0**: instalada la 1.0.0 y, encima, la 1.1.0 → se abre la 1.1.0 con el menú
  Alumnos y los botones de cabecera; el `app.asar` instalado coincide con el compilado.
- Alta de un alumno escribiendo en el formulario, «Guardar y usar» (sin diálogos intermedios), Test + Save →
  la práctica aparece «En curso» en el Historial (punto rojo de grabación en la cabecera).
- **Exportar CSV** con el diálogo real de Windows → `Documentos\Historial_practicas_<alumno>_<fecha>.csv`
  (BOM UTF-8, separador `;`, se abre en Excel con acentos correctos).
- Eliminación del alumno de prueba desde la interfaz (con confirmación). Se borró también el CSV de prueba.

Problemas encontrados y corregidos en 1.1.0:
1. Algunos escenarios superan el paso 1 al cargarse (p. ej. E1: `setupFn` conecta el SUT y el simulador
   evalúa el paso). Eso hacía que el cambio de alumno pidiera confirmación siempre y descuadraba el recuento
   de pasos. → Línea base tomada antes de seleccionar el escenario y pasos marcados `auto`.
2. Los títulos de los pasos ya empiezan por «Paso N:» → se mostraba «Paso 1: Paso 1: …». Corregido.
3. La duración de las prácticas en curso salía 0 en el CSV. → Se actualiza en cada guardado.

---

# Informe de pruebas — v1.0.0 (03/12/2026)

Entorno: Windows 11 Home 10.0.26300, Electron 45.6.0 (Chromium incluido), Electron Forge 8.0.1.
Pruebas automáticas: `pruebas/prueba-electron.mjs` controla la **app empaquetada real** mediante el
protocolo DevTools (CDP): clics en el DOM con los manejadores inline originales y el mismo guion de
los 10 escenarios usado para validar el HTML original.

## 1. Resultados

| Prueba | Portable (ZIP) | Instalada (Setup.exe) |
|---|---|---|
| Apertura de la ventana (app://simulador) | ✅ 432 ms | ✅ 293 ms |
| CSS (estilos + Tailwind offline, 442 reglas) | ✅ | ✅ |
| Fuentes locales Inter / JetBrains Mono | ✅ | ✅ |
| 4 fotos de calibración | ✅ | ✅ |
| 10 escenarios cargados | ✅ | ✅ |
| Node.js no expuesto (require/process/module/ipcRenderer) | ✅ | ✅ |
| API `window.pimApp` vía contextBridge | ✅ | ✅ |
| Red externa bloqueada (fetch a Internet) | ✅ | ✅ |
| `file://` bloqueado desde la página | ✅ | ✅ |
| Rutas `../` fuera del simulador rechazadas | ✅ | ✅ |
| Almacenamiento guardar/leer; clave inválida rechazada | ✅ | ✅ |
| 26 manuales listados; PDF abierto en visor interno | ✅ | ✅ |
| Archivo fuera de la carpeta de manuales rechazado | ✅ | ✅ |
| Servicios futuros → NO_IMPLEMENTADO | ✅ | ✅ |
| Controles: conectores, selector de escenario, Setup › Trace Mode, Test con RF ON | ✅ | ✅ |
| **Cálculos y procedimientos: 10/10 escenarios completos** | ✅ (65 s) | ✅ (65 s) |
| Seguridad RF: 0 violaciones E0–E8; 2 intencionadas en E9 detectadas | ✅ | ✅ |
| Exportar Reporte genera el .txt | ✅ | ✅ |
| 0 peticiones de red externas durante toda la sesión | ✅ | ✅ |
| Consola sin errores ni avisos (*) | ✅ | ✅ |
| Cierre de la app al cerrar la ventana (código 0) | ✅ | ✅ |
| **Persistencia tras cerrar y reabrir**: dato guardado + tamaño/posición de ventana | ✅ 7/7 | ✅ 7/7 |
| **Total** | **28/28 + 7/7** | **28/28 + 7/7** |

(*) Solo aparecen los bloqueos provocados a propósito por las sondas de seguridad (CSP bloqueando
google.com y win.ini, 404 del intento `../package.json`); se excluyen del recuento.

Valores clave obtenidos en la app (idénticos a los de la validación del HTML original): E4 residual
−126.6 dBm y estándar −79.9 dBm; E6 ΔX −1.10 m; E7 fuentes en 3.4 m y 23.6 m; E8 RL −10.2 dB → −21.2 dB
tras reparar, falla DTF/DTP en 14.0/13.7 m; E9 caducidad por ΔT a los 2.6 s y por 12 h.

## 2. Pruebas manuales en el escritorio real (fuera de cualquier entorno de pruebas)

| Prueba | Resultado |
|---|---|
| Doble clic en `SimuladorPIMMaster-Setup-1.0.0.exe` desde el Explorador | ✅ Instala en `%LOCALAPPDATA%\SimuladorPIMMaster` y abre la app |
| Accesos directos Escritorio y Menú Inicio (Formación RF) | ✅ Creados; el del Escritorio abre la app |
| Icono propio en barra de título y barra de tareas; menú en español | ✅ |
| Menú Documentación: 26 manuales; "Guía Técnica de Campo" (nombre con acentos) se abre | ✅ |
| Exportar Reporte → diálogo "Guardar reporte" en Documentos con el nombre original | ✅ (cancelado) |
| Cerrar con la X: se cierran también los visores de manuales; no quedan procesos | ✅ |
| Posición de ventana recordada entre arranques | ✅ |
| Desinstalación (`Update.exe --uninstall`): elimina accesos directos | ✅ |
| Integridad de los paquetes: ZIP y nupkg contienen los 26 PDF, `testzip` sin errores | ✅ |

## 3. Problemas encontrados y corregidos durante las pruebas

1. **ZIP portable incompleto (7 de 26 PDF)**: rutas > 260 caracteres en la carpeta de compilación y
   makers en paralelo. → Compilación en ruta corta (`%USERPROFILE%\pim-build`) y makers secuenciales.
2. **La ventana crecía ~7 px en cada arranque** (marco invisible de Windows) y luego 1 px (redondeo de
   escalado). → `setBounds()` tras crear la ventana y tolerancia de ±2 px al guardar.
3. **La posición no se guardaba si la app se cerraba sin evento `close`**. → Guardado también al
   mover/redimensionar (con retardo).
4. **Paquete `electron-squirrel-startup` obsoleto**. → Sustituido por `src/main/squirrel.js` propio.

## 4. Pruebas que NO se han podido realizar

- **Desconexión física de la red**: el modo offline se ha verificado bloqueando y registrando todas las
  peticiones (0 externas, Internet inaccesible desde la app), no desenchufando el equipo.
- **Audio**: se comprueba que el código de sonido se ejecuta sin errores, pero no se puede verificar
  de forma automática que los pitidos se oigan.
- **Otros PC / Windows 10 / cuentas sin privilegios**: solo se ha probado en este equipo (Windows 11).
- **Aviso SmartScreen** en otro PC tras descargar el instalador (sin firma): no reproducible aquí porque
  el archivo se generó localmente.
- **Ejecución completa de `construir.ps1`**: todos sus pasos se ejecutaron uno a uno (copiar, npm,
  fuentes, package, ZIP, Squirrel), pero no el script de principio a fin, para no sustituir los
  instaladores ya probados. Su sintaxis se ha validado.
- **Pantallas con escalado distinto (125 %/150 %) y multimonitor**: no probados explícitamente.
- (1.1.0) **Persistencia de ventana en la instalada**: no repetida (ese código no cambia respecto a la 1.0.0,
  donde pasó 7/7). En la instalada las fases `alumnos` se ejecutaron con una carpeta de datos de prueba
  (`--user-data-dir`) para no tocar los datos reales; en los datos reales se probó a mano.
- (1.1.0) **Muchos alumnos/prácticas**: no se ha probado el rendimiento con miles de registros (los datos se
  guardan en JSON; para un aula es suficiente).
