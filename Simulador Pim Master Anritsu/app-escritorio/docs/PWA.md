# Versión PWA (tablet y móvil) — Simulador PIM Master MW82119B-0900

La PWA es el **mismo simulador** (mismos archivos `js/01…13`, CSS, fotos y fuentes) empaquetado como app web
instalable: se añade a la pantalla de inicio de Android, iPad o iPhone, se abre a pantalla completa con su icono
y **funciona sin conexión** después de la primera visita.

## 1. Generar / actualizar la PWA

```powershell
cd "app-escritorio"; node scripts/generar-pwa.js
```

Crea la carpeta **`app-pwa/`** en la raíz del proyecto (≈1 MB, 84 archivos) a partir de `src/renderer`:

| Archivo | Función |
|---|---|
| `index.html` | El del simulador, con manifiesto, iconos y metadatos de iOS/Android en la cabecera |
| `manifest.webmanifest` | Nombre, icono, colores, modo pantalla completa (`standalone`) |
| `sw.js` | Service worker: guarda todos los archivos al instalar y los sirve sin conexión |
| `pwa.js` | Registra el service worker y avisa de versiones nuevas (no interviene en el simulador) |
| `pimapp-web.js` | Alumnos e historial en el navegador: la misma interfaz `window.pimApp` que el escritorio, con los **mismos servicios** (`src/main/servicios/*.js`, copiados tal cual al generar) y los datos en IndexedDB |
| `iconos/` | 192, 512, «maskable» (Android), `apple-touch-icon` (iOS), favicon |

Desde la v1.2.1 la PWA incluye **`14-plataforma.js` y `plataforma.css`**: el mismo registro de alumnos e historial
de prácticas que el escritorio (ver §4). No tiene modo dos pantallas ni menú de manuales (dependen de Electron)
ni incluye los 26 PDF (≈230 MB).

Cada vez que cambie el simulador: ejecutar el script y volver a subir la carpeta. El service worker detecta la
versión nueva (la versión de caché cambia con el contenido) y la app muestra el aviso
«🔄 Nueva versión del simulador disponible — pulse para actualizar»; no se recarga sola para no perder el
escenario en curso.

Las fuentes de la PWA están en `app-escritorio/pwa/` (manifiesto, plantillas del service worker y de `pimapp-web.js`,
`pwa.js`, iconos). Un cambio en los servicios de alumnos/prácticas del escritorio llega a la PWA al regenerarla.
`app-pwa/` se regenera entera: no editar a mano.

## 2. Publicar (necesario para instalarla)

Una PWA solo se puede instalar desde una dirección **HTTPS**. Hay que subir el **contenido** de `app-pwa/` a un
alojamiento web. Opciones gratuitas:

- **GitHub Pages**: repositorio con el contenido de `app-pwa/` → Settings › Pages › rama `main`, carpeta raíz.
  Dirección del tipo `https://<usuario>.github.io/<repositorio>/`.
- **Netlify Drop** (app.netlify.com/drop): arrastrar la carpeta `app-pwa` al navegador.
- Un servidor propio con HTTPS (subir la carpeta tal cual; no necesita nada en el servidor).

> La dirección será **pública** (cualquiera que la conozca podrá usar el simulador). Si debe ser privada, hace
> falta un alojamiento con contraseña o una red interna con HTTPS.

## 3. Instalar en el dispositivo (una vez publicada)

- **Android (Chrome)**: abrir la dirección › menú ⋮ › **Instalar aplicación** (o el aviso «Añadir a pantalla de inicio»).
- **iPad / iPhone (Safari)**: abrir la dirección › botón **Compartir** › **Añadir a pantalla de inicio**.
- Abrirla una vez con conexión; a partir de ahí funciona en **modo avión**.

## 4. Uso en tablet y móvil

- **Tablet en horizontal** (recomendado): el instrumento ocupa el ancho de la pantalla; el panel de
  Entrenamiento Guiado y el banco de pruebas quedan debajo (desplazar hacia abajo).
- **Móvil**: funciona, pero en vertical todo queda en una columna y pequeño; mejor en horizontal. Se puede
  ampliar con los dedos.
- Todos los botones funcionan con toque (son los mismos `onclick` del simulador).
- **Alumnos e historial**: botones **👤 Seleccionar alumno** y **📋 Historial** de la cabecera, igual que en el
  escritorio (alta, prácticas registradas solas, detalle, exportar CSV). Diferencias:
  - Los datos se guardan **en el navegador del dispositivo** (IndexedDB), no en archivos: cada tablet tiene su propio
    registro y no se comparte con otros equipos ni con la app de Windows.
  - **Se pierden** si se desinstala la app, se borran los datos del sitio en el navegador o se usa modo incógnito.
    Descargue la copia JSON desde Seleccionar alumno y confirme que aparece en Descargas. El CSV sirve para consultar el historial. Al instalarla, Android suele marcar el almacenamiento como persistente
    (el navegador no lo borra por falta de espacio).
  - **Exportar CSV** descarga el archivo en la carpeta **Descargas** (mismo mecanismo que «Exportar Reporte»).
  - Si la app se cierra (o el sistema la cierra en segundo plano) con una práctica a medias, al volver a abrirla
    queda como «Interrumpida», igual que en el escritorio. En la 1.2.2 solo la primera pestaña puede escribir en el historial. Cierre esa pestaña y recargue la segunda para tomar el control.
- **Exportar Reporte**: en Android descarga el `.txt`; en iPhone/iPad, desde la app instalada, iOS puede abrir
  el texto en una vista previa en lugar de guardarlo (limitación de iOS).

## 5. Pruebas realizadas (04/12/2026)

| Prueba | Resultado |
|---|---|
| Service worker activo; 82 entradas en caché; manifiesto válido | ✅ |
| **Sin conexión** (servidor detenido): la app carga completa (estilos, fuentes, 10 escenarios) | ✅ |
| **10/10 escenarios completados sin conexión**; solo las 2 violaciones de seguridad intencionadas de E9 | ✅ |
| Consola sin errores | ✅ |
| Vista tablet 1180×820 y móvil 375×812: sin desbordamiento horizontal | ✅ |
| Archivos del simulador idénticos a `src/renderer` (solo cambia la cabecera de `index.html`) | ✅ |

### Alumnos e historial en la PWA (05/12/2026, mismas comprobaciones que la suite de escritorio)

| Prueba | Resultado |
|---|---|
| Alta por la interfaz + «Guardar y usar» (texto saneado), cabecera con el alumno activo | ✅ |
| Validaciones (obligatorio, identificador duplicado, longitud, tipo, id con `../`, alumno inexistente) | ✅ mismos mensajes que el escritorio |
| 10/10 escenarios con alumno activo → 10 prácticas completadas; E4 con 2 mediciones; E9 con 2 violaciones y 500 puntos | ✅ |
| Incompleta al cambiar de escenario; navegar sin actuar no crea registros; tabla, mapa E0–E9 y detalle | ✅ |
| CSV: nombre, BOM UTF-8, separador «;», 12 filas | ✅ |
| Recarga: alumno activo recordado, 12 registros, práctica abierta → «Interrumpida»; editar renombra el historial | ✅ |
| **Sin conexión**: registra prácticas y guarda en IndexedDB | ✅ |
| Móvil 375 px: paneles sin desbordamiento (las tablas se desplazan en horizontal) | ✅ |
| Eliminar alumno borra sus prácticas en cascada (datos de prueba eliminados) | ✅ |

No probado: instalación real en un Android o iPad (requiere publicarla en HTTPS), la descarga real del CSV en el
dispositivo y el comportamiento de «Exportar Reporte» / «Exportar CSV» en iOS.
