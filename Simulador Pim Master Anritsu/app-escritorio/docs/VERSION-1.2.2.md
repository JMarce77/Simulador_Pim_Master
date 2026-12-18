# Simulador PIM Master MW82119B-0900 · 1.2.2

## Windows x64

El instalador SimuladorPIMMaster-Setup-1.2.2.exe y el ZIP portable están en Simulador_Pim_Master_Windows. Cierra la aplicación antes de actualizar. Conserva una copia de la carpeta de datos. Para la versión instalada se encuentra en %APPDATA%\Simulador PIM Master MW82119B. Para la portable, extrae el ZIP en una carpeta nueva y, con el simulador cerrado, copia la carpeta datos anterior junto al ejecutable si quieres conservar el historial.

## PWA y Netlify

Usa la carpeta app-pwa completa o el ZIP de la PWA con index.html en la raíz. Actualiza el mismo sitio HTTPS para conservar el acceso a la base de datos del navegador. Antes de actualizar, descarga una copia JSON desde Seleccionar alumno. Cierra las ventanas antiguas y abre el sitio con conexión una vez antes de trabajar sin red. Los PDF se incluyen en Windows.

## Cambios de la auditoría

- La certificación exige PIM vs. Time, puerto SUT, frecuencia de intermodulación en recepción y una traza con muestras. Los pasos PIM verifican el modo del analizador.
- El botón Save y el informe distinguen la espera del primer dato tanto en PIM como en Site Master. Al cambiar de puerto se descartan resultados obsoletos.
- Windows mantiene el ritmo de la simulación cuando otra ventana tapa el equipo. En la PWA conviene mantener la pestaña visible durante una medida.
- El temporizador limita el último punto a la duración seleccionada y comprueba el paso antes de apagar la medición. El paso de tres segundos se puede superar con duración de tres segundos.
- El escenario 4 solo considera registros del intento actual. Las medidas anteriores permanecen en el informe.
- El historial elimina el recorte de 40 medidas. Se mantiene el límite de 1 MiB por registro. Si se supera, se comunica un error.
- La cámara descarga la gráfica del analizador en PNG.
- La PWA usa una transacción de IndexedDB por operación y revierte los cambios en memoria si falla. La fecha de la copia solo cambia al confirmar la descarga. Las fechas antiguas sin confirmación no se presentan como verificadas.
- El historial de la PWA requiere Web Locks y HTTPS o localhost. Si otra pestaña tiene el control, se puede practicar sin registrar datos. Ciérrala y recarga para recuperar el acceso.
- La primera acción se guarda en la misma escritura que el alta de la práctica. La actividad se registra al producirse y Windows espera la cola de escritura al cerrar o reiniciar. En móviles, el sistema puede interrumpir una escritura si fuerza el cierre del navegador.

## Verificación

Ejecuta node pruebas/regresion-122.cjs desde app-escritorio. Para probar con Chromium, genera la PWA y ejecuta el archivo pruebas/pwa-122.cjs con Electron. Utiliza datos ficticios. Las fases de prueba de Windows deben ejecutarse en una carpeta de prueba sin alumnos reales.

Se verificaron los diez escenarios de la PWA sin servidor, bloqueo de una segunda pestaña, importación repetida, reversión ante un error de escritura, 41 mediciones, descarga de JSON y PNG y persistencia. En el portable se superaron 76 pruebas generales, 7 de persistencia y 36 de alumnos e historial. Los dos paquetes de Windows contienen 26 PDF y el mismo app.asar. Se probó el contenido extraído del instalador en un perfil aislado. No se actualizó la instalación del usuario ni se comprobó la creación de accesos directos. Sin pruebas en dispositivos Android físicos.
