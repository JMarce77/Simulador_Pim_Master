# Simulador PIM Master MW82119B-0900 — Aplicación de escritorio para Windows

Versión 1.2.2. Consulte también [los cambios y las pruebas](docs/VERSION-1.2.2.md).

Versión de escritorio (Electron) del simulador de entrenamiento HTML existente. El simulador
(cálculos, procedimientos, textos, 10 escenarios guiados, asistente de calibración, banco de pruebas
de campo y reporte) es **exactamente el mismo código** que la versión web: no se ha reconstruido.

- Funciona **100 % sin conexión** (fuentes, estilos, imágenes y manuales incluidos).
- Incluye los **26 manuales PDF** de "Manual_Pim Master Anritsu" en el menú **Documentación**.
- **Registro de alumnos e historial de prácticas** (v1.1.0): cada práctica del alumno activo se guarda sola
  (pasos con tiempos, puntos, violaciones de seguridad RF, mediciones) y se puede exportar a CSV/Excel.
- **Modo dos pantallas** (v1.2.0): analizador en un monitor; panel LAB y Banco de Pruebas en el otro.
- Guarda la posición y tamaño de la ventana; los datos se guardan en local (no salen del PC).

---

## 1. Instalación (usuario final)

Los archivos están en la carpeta `Simulador_Pim_Master_Windows/` del proyecto.

### Opción A — Instalador (recomendada)
1. Ejecute **`SimuladorPIMMaster-Setup-1.2.2.exe`** (doble clic). No pide permisos de administrador.
   Si ya está instalada una versión anterior, la actualiza y conserva los datos.
2. Se instala en `%LOCALAPPDATA%\SimuladorPIMMaster` en unos segundos y se abre solo.
3. Crea accesos directos en el **Escritorio** y en **Menú Inicio › Formación RF › Simulador PIM Master MW82119B**.

> **Aviso de Windows SmartScreen**: el instalador no está firmado digitalmente. Si se copia a otro PC
> (descarga, correo, USB), Windows puede mostrar "Windows protegió su PC". Pulse **Más información ›
> Ejecutar de todas formas**. Para evitarlo en una distribución amplia hace falta un certificado de
> firma de código (ver §5).

**Desinstalar**: Configuración › Aplicaciones › Aplicaciones instaladas › *Simulador PIM Master MW82119B* › Desinstalar.
Los datos del usuario (`%APPDATA%\Simulador PIM Master MW82119B`) se conservan; bórrelos a mano si no los necesita.

### Opción B — Versión portable (sin instalar)
1. Descomprima **`SimuladorPIMMaster-Portable-1.2.2.zip`** en **una carpeta propia** (p. ej. `D:\SimuladorPIM\`)
   — el ZIP contiene los archivos en la raíz, no en una subcarpeta.
2. Ejecute **`SimuladorPIMMaster.exe`**.
3. Los datos se guardan en la subcarpeta `datos\` junto al ejecutable (se puede llevar en un USB).
   Si la carpeta no permite escritura, se usa `%APPDATA%` automáticamente.

> Evite rutas muy largas al descomprimir (Windows limita las rutas a 260 caracteres y algunos manuales
> tienen nombres largos). Una carpeta como `C:\SimuladorPIM` o `D:\Formacion\SimuladorPIM` es segura.

Requisitos: Windows 10/11 de 64 bits, ~500 MB libres.

## 2. Uso

La ventana contiene el simulador tal cual. Menús añadidos por la versión de escritorio:

| Menú | Opción | Función |
|---|---|---|
| Archivo | Reiniciar simulador (Ctrl+R) | Pide confirmación y recarga (equivale a recargar la página original) |
| Archivo | Salir (Alt+F4) | Cierra la app (también los visores de manuales abiertos) |
| Ver | Pantalla completa (F11), zoom (Ctrl+= / Ctrl+- / Ctrl+0) | Ajuste a pantallas pequeñas o proyector |
| Ver | Modo dos pantallas (Ctrl+Mayús+D) | Analizador en una pantalla; panel LAB y banco en la otra |
| Documentación | 26 manuales Anritsu | Abre el PDF en un visor interno (buscar, imprimir, zoom) |
| Documentación | Abrir carpeta de manuales… | Abre la carpeta en el Explorador |
| Alumnos | Seleccionar / gestionar alumnos… (Ctrl+L) | Alta, edición, búsqueda, baja y alumno activo |
| Alumnos | Historial de prácticas… (Ctrl+H) | Prácticas por alumno, detalle y exportación CSV |
| Ayuda | Abrir carpeta de datos… / Acerca de… | Ubicación de datos, versión |

### Modo dos pantallas

Con dos monitores **colocados uno al lado del otro**, menú **Ver › Modo dos pantallas** (o **Ctrl+Mayús+D**):
la ventana se extiende sobre los dos. El **analizador** se queda en la pantalla donde estaba la ventana y el panel
**LAB Modo Entrenamiento Guiado** y el **Banco de Pruebas de Campo** pasan a la otra, cada uno con su propia barra
de desplazamiento. Si se oculta el panel LAB (botón *Entrenamiento Guiado*), el banco ocupa toda esa pantalla.
Las ventanas de Alumnos e Historial aparecen en la pantalla de los paneles.

- Se desactiva igual (misma opción o Ctrl+Mayús+D) y la ventana vuelve a su tamaño y posición anteriores.
  El simulador no se reinicia: se conservan escenario, pasos y mediciones.
- Se recuerda al cerrar. Si al abrir solo hay una pantalla, arranca en modo normal.
- Si se desconecta un monitor con el modo activo, vuelve solo al modo de una pantalla.
- Funciona mejor con el **mismo escalado** en las dos pantallas (Configuración › Sistema › Pantalla); si es
  distinto, la app avisa antes de activarlo. Con monitores uno encima del otro no está disponible.

### Alumnos e historial de prácticas

1. Pulse **👤 Seleccionar alumno** (cabecera) › **Nuevo alumno**: nombre y apellidos (obligatorios), empresa y
   DNI / nº de empleado (opcional, no se puede repetir) › **Guardar y usar**.
2. A partir de ahí, cada escenario que el alumno trabaje se registra **automáticamente** (el punto rojo junto al
   nombre indica que se está grabando). No hace falta pulsar nada para guardar.
   - **Completada**: se superan todos los pasos del escenario.
   - **Incompleta**: el alumno cambia de escenario, lo reinicia o se cambia de alumno antes de terminar.
   - **Interrumpida**: la aplicación se cerró con la práctica a medias.
   - Navegar por escenarios sin hacer nada no crea registros. Los pasos que el simulador da por superados al
     cargar un escenario (p. ej. E1 paso 1) aparecen como «superado al cargar el escenario».
3. **📋 Historial**: prácticas del alumno (o de todos), mapa de escenarios completados E0–E9, detalle de cada
   práctica (pasos con tiempos y mediciones guardadas) y **Exportar CSV (Excel)** a la carpeta Documentos.
4. Al cambiar de alumno el simulador se reinicia para empezar con pasos y puntuación a cero.
   **Practicar sin alumno** desactiva el registro. Eliminar un alumno borra también su historial.

Los datos están en `alumnos.json` y `practicas.json` de la carpeta de datos (menú Ayuda › Abrir carpeta de datos).
Para copias de seguridad basta con copiar esa carpeta.

**Exportar Reporte** abre el diálogo *Guardar reporte* en la carpeta **Documentos** con el nombre original
(`Reporte_MW82119B_<fecha>.txt`).

## 3. Estructura del proyecto

```
app-escritorio/
├─ package.json / package-lock.json   dependencias (solo de desarrollo: Electron, Forge, fuentes)
├─ forge.config.js                    empaquetado, instalador Squirrel, ZIP portable, fusibles de seguridad
├─ construir.ps1                      script de compilación completo → ..\Simulador_Pim_Master_Windows
├─ build/icono.ico|png                icono propio de la aplicación
├─ src/
│  ├─ main/                           proceso principal (Node.js) — NO accesible desde la página
│  │  ├─ main.js                      ventana, seguridad, sesión, ciclo de vida
│  │  ├─ protocolo.js                 protocolo seguro app:// + CSP
│  │  ├─ rutas.js                     rutas (desarrollo / instalada / portable)
│  │  ├─ almacen.js                   almacenamiento JSON persistente
│  │  ├─ ipc.js                       canales IPC validados
│  │  ├─ menu.js, documentacion.js    menú en español y visor de manuales
│  │  ├─ pantallas.js                 modo dos pantallas
│  │  ├─ squirrel.js                  accesos directos del instalador
│  │  └─ servicios/                   alumnos.js, practicas.js, validacion.js (implementados; también los usa la PWA);
│  │                                   futuros.js (evaluaciones, progreso, informes PDF: pendientes)
│  ├─ preload/preload.js              puente seguro (contextBridge → window.pimApp)
│  └─ renderer/                       EL SIMULADOR (index.html, css/, js/01…13, assets/, fonts/)
│                                     + js/14-plataforma.js y css/plataforma.css (alumnos/historial)
├─ pruebas/                           pruebas automáticas (CDP) de la app empaquetada
├─ pwa/ + scripts/generar-pwa.js      versión PWA para tablet/móvil → ../app-pwa (ver docs/PWA.md)
└─ docs/                              ARQUITECTURA.md, PRUEBAS.md, PWA.md
```

## 4. Desarrollo y compilación

Requisitos: Node.js ≥ 22.13 (probado con 26.14), npm, PowerShell, conexión a Internet **solo para compilar**.

```powershell
powershell -ExecutionPolicy Bypass -File .\construir.ps1
```

El script copia el código a `%USERPROFILE%\pim-build` (fuera de OneDrive y con ruta corta), copia los
manuales, instala dependencias, prepara las fuentes, empaqueta y genera en `..\Simulador_Pim_Master_Windows`:
`SimuladorPIMMaster-Setup-1.2.2.exe`, `SimuladorPIMMaster-Portable-1.2.2.zip` y `SHA256.txt`.

Ejecutar en modo desarrollo (con herramientas de desarrollo en el menú Ver):

```powershell
cd $env:USERPROFILE\pim-build; npx electron-forge start
```

**Modificar el simulador**: edite los archivos de `src/renderer/` (son los mismos que la versión web
modular de la carpeta del proyecto; mantenga ambas copias iguales). `14-plataforma.js` es exclusivo de
escritorio: solo se activa si existe `window.pimApp`, y envuelve `selectTrainingScenario`/`resetCurrentScenario`
sin modificar los archivos 01–13. Si añade clases de Tailwind nuevas,
regenere `css/tailwind.css`. Para una nueva versión, cambie `version` en `package.json` y `setupExe` en
`forge.config.js`.

## 5. Versión para tablet y móvil (PWA)

`node scripts/generar-pwa.js` genera `../app-pwa`: el mismo simulador como app web instalable que funciona sin
conexión, **con alumnos e historial** (mismos `14-plataforma.js` y servicios; datos en IndexedDB del dispositivo),
sin manuales ni modo dos pantallas. Publicación e instalación: [docs/PWA.md](docs/PWA.md).

## 6. Notas y limitaciones

- **Sin firma de código**: ver aviso de SmartScreen en §1. Con un certificado, añada `certificateFile` y
  `certificatePassword` al maker Squirrel en `forge.config.js`.
- **Actualizaciones automáticas**: no configuradas (requieren un servidor). Para actualizar, ejecute el
  instalador de la nueva versión: Squirrel sustituye la anterior y conserva los datos.
- La versión web (`index.html` de la carpeta del proyecto) y el HTML original siguen funcionando igual.
- Fuentes Inter y JetBrains Mono: licencia SIL OFL 1.1 (incluida en `src/renderer/fonts`).
