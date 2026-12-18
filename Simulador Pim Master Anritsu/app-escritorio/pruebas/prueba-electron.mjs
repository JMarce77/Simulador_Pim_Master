// Pruebas automáticas de la app Electron vía Chrome DevTools Protocol.
// Uso: node pruebas/prueba-electron.mjs "<carpeta>\SimuladorPIMMaster.exe" <completa|persistencia> [args extra]
// En desarrollo: node pruebas/prueba-electron.mjs node_modules\electron\dist\electron.exe completa <carpeta del proyecto>
// driver_pagina.js recorre los 10 escenarios en la app real (mismo guion que la prueba del HTML original).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const [exe, fase = 'completa', ...extra] = process.argv.slice(2);
const DIR = path.dirname(fileURLToPath(import.meta.url));
const PUERTO = Number(process.env.PIM_PUERTO || 9339);
const resultados = [];
const ok = (nombre, cond, detalle = '') => { resultados.push({ nombre, ok: !!cond, detalle }); console.log(`${cond ? 'OK  ' : 'FALLO'} ${nombre}${detalle ? ' — ' + detalle : ''}`); };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

const args = ['--enable-logging', '--depuracion', ...extra, `--remote-debugging-port=${PUERTO}`];
const t0 = Date.now();
const proc = spawn(path.resolve(exe), args);
let salidaProc = '';
proc.stdout.on('data', (d) => (salidaProc += d));
proc.stderr.on('data', (d) => (salidaProc += d));
let codigoSalida = null;
proc.on('exit', (c) => (codigoSalida = c));

async function objetivos() {
  try { return await (await fetch(`http://127.0.0.1:${PUERTO}/json/list`)).json(); } catch { return []; }
}
let pagina;
for (let i = 0; i < 120 && !pagina; i++) {
  pagina = (await objetivos()).find((t) => t.type === 'page' && t.url.startsWith('app://simulador/'));
  if (!pagina) await dormir(250);
}
if (!pagina) { console.log('No se encontró la página.', exe, args, codigoSalida, 'Salida:\n' + salidaProc); proc.kill(); process.exit(2); }
ok('Apertura de la aplicación (ventana con app://simulador/index.html)', true, `${Date.now() - t0} ms`);

const ws = new WebSocket(pagina.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const pend = new Map(); const errores = []; const peticionesExternas = [];
ws.addEventListener('message', (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && pend.has(msg.id)) { pend.get(msg.id)(msg); pend.delete(msg.id); return; }
  if (msg.method === 'Runtime.exceptionThrown') errores.push('EXCEPCIÓN: ' + (msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text));
  if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(msg.params.type)) errores.push(`console.${msg.params.type}: ` + msg.params.args.map((a) => a.value ?? a.description).join(' '));
  if (msg.method === 'Log.entryAdded' && ['error', 'warning'].includes(msg.params.entry.level)) errores.push(`log.${msg.params.entry.level}: ${msg.params.entry.text} ${msg.params.entry.url || ''}`);
  if (msg.method === 'Network.requestWillBeSent' && !/^(app|data|blob):/.test(msg.params.request.url)) peticionesExternas.push(msg.params.request.url);
});
const cdp = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const evaluar = async (expr) => {
  const r = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
  return r.result?.result?.value;
};
await cdp('Runtime.enable'); await cdp('Log.enable'); await cdp('Network.enable');
// Recarga para capturar desde el principio todos los errores de carga y peticiones
await cdp('Page.enable'); await cdp('Page.reload', { ignoreCache: true });
for (let i = 0; i < 80; i++) { await dormir(150); if ((await evaluar("document.readyState==='complete' && typeof state==='object' && state.activeScenarioIdx===1").catch(() => false))) break; }
await dormir(800);

if (fase === 'persistencia') {
  const v = await evaluar("window.pimApp.almacen.leer('prueba_persistencia')");
  ok('Persistencia: valor guardado en la sesión anterior se recupera tras cerrar y reabrir', v && v.marca === 'PIM-1', JSON.stringify(v));
  const info = await evaluar('window.pimApp.info()');
  ok('Modo de datos', true, `${info.modoDatos}`);
  const tam = await evaluar('({w: window.outerWidth, h: window.outerHeight, x: window.screenX, y: window.screenY})');
  ok('Persistencia: la ventana se reabre con el tamaño y posición de la sesión anterior', Math.abs(tam.w - 1300) <= 16 && Math.abs(tam.h - 860) <= 16 && Math.abs(tam.x - 70) <= 8 && Math.abs(tam.y - 50) <= 8, JSON.stringify(tam) + ' (config.json previo: 1300×860 en 70,50)');
  await evaluar("window.pimApp.almacen.borrar('prueba_persistencia')");
} else if (fase === 'alumnos' || fase === 'alumnos2') {
  await fasesAlumnos(fase);
} else {
  // 1. Carga de recursos
  const rec = await evaluar(`(async()=>{ await document.fonts.ready;
    const imgs = await Promise.all(['std','load','stdLoadOnPort','port'].map(k=>new Promise(r=>{const i=new Image(); i.onload=()=>r(i.naturalWidth>0); i.onerror=()=>r(false); i.src=CAL_IMG[k];})));
    return { hojas: document.styleSheets.length, reglasTw: [...document.styleSheets].find(s=>s.href&&s.href.includes('tailwind'))?.cssRules.length||0,
      inter: document.fonts.check('700 12px Inter'), mono: document.fonts.check('400 12px "JetBrains Mono"'),
      fuenteBody: getComputedStyle(document.body).fontFamily.split(',')[0], imgs, escenarios: TRAINING_SCENARIOS.length,
      opciones: document.querySelectorAll('select option').length, titulo: document.title }; })()`);
  ok('CSS cargado (estilos + Tailwind offline)', rec.hojas >= 3 && rec.reglasTw > 100, `${rec.hojas} hojas, ${rec.reglasTw} reglas Tailwind`);
  ok('Fuentes locales Inter y JetBrains Mono (sin Google Fonts)', rec.inter && rec.mono, rec.fuenteBody);
  ok('Fotos de calibración (4)', rec.imgs.every(Boolean), JSON.stringify(rec.imgs));
  ok('10 escenarios de entrenamiento', rec.escenarios === 10, rec.titulo);

  // 2. Seguridad
  const seg = await evaluar(`(async()=>{ let red='bloqueada'; try { await fetch('https://www.google.com/'); red='PERMITIDA'; } catch { }
    let file='bloqueado'; try { await fetch('file:///C:/Windows/win.ini'); file='PERMITIDO'; } catch { }
    return { require: typeof require, process: typeof process, module: typeof module, ipc: typeof ipcRenderer, pimApp: typeof window.pimApp,
      claves: Object.keys(window.pimApp), red, file, esEscritorio: window.pimApp.esEscritorio }; })()`);
  ok('Node.js NO expuesto a la página (require/process/module)', seg.require === 'undefined' && seg.process === 'undefined' && seg.module === 'undefined' && seg.ipc === 'undefined');
  ok('API segura window.pimApp (contextBridge)', seg.pimApp === 'object', seg.claves.join(','));
  ok('Red externa bloqueada (offline)', seg.red === 'bloqueada');
  ok('Acceso file:// desde la página bloqueado', seg.file === 'bloqueado');
  const fuera = await evaluar(`fetch('app://simulador/../../package.json').then(r=>r.status).catch(()=> 'error')`);
  ok('Recorrido de rutas (../) fuera del simulador rechazado', fuera !== 200, String(fuera));

  // 3. API: información, almacenamiento, documentación, servicios futuros
  const info = await evaluar('window.pimApp.info()');
  ok('Información de la app', info.version === (process.env.PIM_VERSION || '1.2.2'), `${info.nombre} ${info.version} · Electron ${info.electron} · datos: ${info.modoDatos}`);
  await evaluar("window.pimApp.almacen.guardar('prueba_persistencia', {marca:'PIM-1', n:[1,2,3]})");
  ok('Almacenamiento: guardar/leer', JSON.stringify(await evaluar("window.pimApp.almacen.leer('prueba_persistencia')")) === '{"marca":"PIM-1","n":[1,2,3]}');
  const claveMala = await evaluar("window.pimApp.almacen.guardar('../x', 1).then(()=> 'aceptada').catch(()=> 'rechazada')");
  ok('Almacenamiento: clave no válida rechazada', claveMala === 'rechazada');
  const docs = await evaluar('window.pimApp.documentacion.listar()');
  ok('Documentación Anritsu disponible', docs.length === 26, `${docs.length} PDF`);
  const fut = await evaluar(`(async()=>{ const r={}; for (const m of ['evaluaciones','progreso','informes']) { const op=Object.keys(window.pimApp[m])[0]; r[m]=(await window.pimApp[m][op]()).codigo; } return r; })()`);
  ok('Servicios futuros preparados (responden NO_IMPLEMENTADO)', Object.values(fut).every((c) => c === 'NO_IMPLEMENTADO'), JSON.stringify(fut));
  const manualAbierto = await evaluar(`window.pimApp.documentacion.abrir(${JSON.stringify(docs.find((d) => d.archivo.startsWith('PIM Master MW82119B Measurement'))?.archivo)})`);
  let visor = null;
  for (let i = 0; i < 40 && !visor; i++) { await dormir(250); visor = (await objetivos()).find((t) => t.url.startsWith('app://manuales/')); }
  ok('Apertura de manual PDF en visor interno', manualAbierto && visor, visor ? decodeURIComponent(visor.url) : 'sin ventana');
  if (visor) {
    await dormir(2500);
    const wv = new WebSocket(visor.webSocketDebuggerUrl); await new Promise((r) => wv.addEventListener('open', r));
    const cap = await new Promise((r) => { wv.addEventListener('message', (m) => { const x = JSON.parse(m.data); if (x.id === 1) r(x); }); wv.send(JSON.stringify({ id: 1, method: 'Page.captureScreenshot', params: { format: 'png' } })); });
    if (cap.result?.data) fs.writeFileSync(path.join(DIR, `visor-pdf-${path.basename(path.dirname(exe))}.png`), Buffer.from(cap.result.data, 'base64'));
    wv.close();
  }
  const malManual = await evaluar(`window.pimApp.documentacion.abrir('../../package.json')`);
  ok('Apertura de archivo fuera de la carpeta de manuales rechazada', malManual === false);

  // 4. Controles reales (clics en el DOM con los onclick/onchange inline originales)
  const ctrl = await evaluar(`(async()=>{ const s=ms=>new Promise(r=>setTimeout(r,ms)); const r={};
    document.querySelector('[onclick*="setPortAttachment(\\'LOW_PIM_LOAD"]').click(); r.puerto1=state.portAttachment;
    document.querySelector('[onclick*="setPortAttachment(\\'SUT"]').click(); r.puerto2=state.portAttachment;
    const sel=document.querySelector('select[onchange*="selectTrainingScenario"]'); sel.value='3'; sel.dispatchEvent(new Event('change')); r.esc=state.activeScenarioIdx;
    sel.value='1'; sel.dispatchEvent(new Event('change'));
    document.querySelector('[onclick="selectMainMenu(\\'SETUP\\')"], [onclick*="selectMainMenu(\\'SETUP"]').click(); r.menu=state.activeMainMenu;
    const tm=[...document.querySelectorAll('[onclick^="triggerSubmenuAction"]')].find(b=>b.textContent.includes('Trace Mode')); tm.click(); r.trace=state.traceMode; tm && [...document.querySelectorAll('[onclick^="triggerSubmenuAction"]')].find(b=>b.textContent.includes('Trace Mode')).click(); r.trace2=state.traceMode;
    document.querySelector('[onclick*="selectMainMenu(\\'MEAS"]').click();
    const test=[...document.querySelectorAll('[onclick^="triggerSubmenuAction"]')].find(b=>b.textContent.includes('Test')); test.click(); await s(2600);
    r.midiendo=state.isMeasuring; r.puntos=state.timeHistory.length; r.pim=state.instPimDbm.toFixed(1); r.rf=document.body.innerText.includes('RF ON');
    test.click(); r.parado=!state.isMeasuring;
    document.querySelector('[onclick="handleNumKey(\\'1\\')"], [onclick*="handleNumKey("]').click();
    document.querySelector('[onclick="toggleTrainingPanel()"]').click(); await s(100); document.querySelector('[onclick="toggleTrainingPanel()"]').click();
    return r; })()`);
  ok('Controles: conectores del banco de pruebas', ctrl.puerto1 === 'LOW_PIM_LOAD' && ctrl.puerto2 === 'SUT');
  ok('Controles: selector de escenario', ctrl.esc === 3);
  ok('Controles: menú Setup → Trace Mode', ctrl.menu === 'SETUP' && ctrl.trace === 'LOW_NOISE' && ctrl.trace2 === 'FAST');
  ok('Controles: Test (medida PIM vs. Time con RF ON)', ctrl.midiendo && ctrl.puntos > 15 && ctrl.rf && ctrl.parado, `${ctrl.puntos} puntos, PIM ${ctrl.pim} dBm`);

  // 5. Cálculos y procedimientos: los 10 escenarios completos (mismo guion que la prueba del original)
  const driver = fs.readFileSync(path.join(DIR, 'driver_pagina.js'), 'utf8');
  const tEsc = Date.now();
  const log = await evaluar(driver);
  log.forEach((l) => console.log('      ' + l));
  const lineas = log.filter((l) => /^E\d /.test(l));
  const completos = lineas.filter((l) => { const m = l.match(/^E\d (\d+)\/(\d+)/); return m && m[1] === m[2]; });
  ok('Cálculos y procedimientos: 10/10 escenarios completados', completos.length === 10, `${completos.length}/10 en ${((Date.now() - tEsc) / 1000).toFixed(0)} s`);
  ok('Seguridad RF: 0 violaciones en E0–E8', log.some((l) => l.includes('violaciones de seguridad en E0-E8: 0')));
  ok('Reglas de seguridad E9 (2 violaciones intencionadas detectadas)', log.some((l) => /^E9 6\/6 .*violaciones=2/.test(l)));

  // 5B. Puerto VNA RF OUT (Opt. 331): kits Anritsu OSLN50A-8/OSLNF50A-8, Shift + Cal, OSL, carta de Smith, E0 y E8
  // Necesita un simulador recién abierto (E0/E8 sin completar y 0 violaciones): se recarga la página.
  await cdp('Page.reload', { ignoreCache: true });
  for (let i = 0; i < 80; i++) { await dormir(150); if ((await evaluar("document.readyState==='complete' && typeof state==='object' && state.activeScenarioIdx===1 && state.safetyViolations===0").catch(() => false))) break; }
  await dormir(800);
  const driverOsl = fs.readFileSync(path.join(DIR, 'driver_osl_vna.js'), 'utf8');
  const osl = await evaluar(driverOsl);
  osl.forEach((r) => ok('OSL VNA: ' + r.nombre, r.ok, r.detalle));

  // 6. Exportar reporte (descarga) → se guarda sin diálogo usando CDP
  const carpetaDescarga = path.join(DIR, 'descargas'); fs.rmSync(carpetaDescarga, { recursive: true, force: true }); fs.mkdirSync(carpetaDescarga);
  await cdp('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: carpetaDescarga });
  await evaluar("document.querySelector('[onclick=\"exportFieldReport()\"]').click()");
  let rep = [];
  for (let i = 0; i < 30 && !rep.length; i++) { await dormir(300); rep = fs.readdirSync(carpetaDescarga).filter((f) => f.endsWith('.txt')); }
  ok('Exportar Reporte genera el .txt', rep.length === 1, rep[0] ? `${rep[0]} (${fs.statSync(path.join(carpetaDescarga, rep[0])).size} bytes)` : 'sin archivo (posible diálogo Guardar como)');
}

{ const c = await cdp('Page.captureScreenshot', { format: 'png' }); if (c.result?.data) fs.writeFileSync(path.join(DIR, `ventana-${fase}-${path.basename(path.dirname(exe))}.png`), Buffer.from(c.result.data, 'base64')); }
ok('Sin peticiones de red externas', peticionesExternas.length === 0, peticionesExternas.slice(0, 3).join(' '));
// Se excluyen solo los bloqueos provocados a propósito por las sondas de seguridad (google.com, win.ini y ../package.json).
const sondas = errores.filter((e) => e.includes('www.google.com') || e.includes('win.ini') || e.includes('app://simulador/package.json'));
const erroresReales = errores.filter((e) => !sondas.includes(e));
console.log(`      (bloqueos esperados de las sondas de seguridad: ${sondas.length}; otros mensajes: ${erroresReales.length})`);
ok('Consola sin errores ni avisos', erroresReales.length === 0, erroresReales.slice(0, 5).join(' | '));

// Cierre: cerrar la ventana como el usuario → la app debe terminar sola
const tc = Date.now();
await evaluar('window.close()').catch(() => {});
for (let i = 0; i < 60 && codigoSalida === null; i++) await dormir(200);
ok('Cierre de la aplicación al cerrar la ventana', codigoSalida !== null, `código ${codigoSalida}, ${Date.now() - tc} ms`);
if (codigoSalida === null) proc.kill();

const fallos = resultados.filter((r) => !r.ok).length;
console.log(`\nRESUMEN ${fase}: ${resultados.length - fallos}/${resultados.length} pruebas superadas`);
fs.writeFileSync(path.join(DIR, `resultado-${fase}-${path.basename(path.dirname(exe))}.json`), JSON.stringify(resultados, null, 2));
process.exit(fallos ? 1 : 0);

// ============================================================================
// Registro de alumnos e historial de prácticas (requiere carpeta de datos vacía en la fase "alumnos")
// ============================================================================
async function esperarListo() {
  for (let i = 0; i < 100; i++) {
    await dormir(150);
    if (await evaluar("document.readyState==='complete' && typeof state==='object' && !!window.pimPlataforma && document.getElementById('pltBtnAlumno')?.textContent.length>0").catch(() => false)) break;
  }
  await dormir(600);
}
async function capturar(nombre) {
  const c = await cdp('Page.captureScreenshot', { format: 'png' });
  if (c.result?.data) fs.writeFileSync(path.join(DIR, `${nombre}.png`), Buffer.from(c.result.data, 'base64'));
}
function esperarGuardado() { return evaluar('window.pimPlataforma.esperarGuardado().then(()=>true)'); }

async function fasesAlumnos(f) {
  if (f === 'alumnos') {
    const ini = await evaluar(`({ alumnos: null, btn: document.getElementById('pltBtnAlumno').textContent, hist: !!document.getElementById('pltBtnHistorial'), activo: window.pimPlataforma.estado().alumnoActivo })`);
    ini.alumnos = await evaluar('window.pimApp.alumnos.listar().then(l=>l.length)');
    ok('Cabecera: botones Alumno e Historial; sin alumno activo al empezar', ini.hist && /Seleccionar alumno/.test(ini.btn) && ini.activo === null && ini.alumnos === 0, ini.btn);

    // Alta por la interfaz real: botón → Nuevo alumno → formulario → Guardar y usar (recarga)
    await evaluar(`(async()=>{ const s=ms=>new Promise(r=>setTimeout(r,ms));
      document.getElementById('pltBtnAlumno').click(); await s(400);
      document.getElementById('pltNuevoAlumno').click(); await s(200);
      const f=(n,v)=>{ const i=document.querySelector('.plt-modal input[name="'+n+'"]'); i.value=v; i.dispatchEvent(new Event('input')); };
      f('nombre','  Lucía '); f('apellidos','Martínez   Gómez'); f('empresa','Telecom Norte'); f('identificador','EMP-001');
      document.getElementById('pltGuardarUsar').click(); return true; })()`);
    await dormir(800);
    await esperarListo();
    const act = await evaluar('window.pimPlataforma.estado().alumnoActivo');
    ok('Alta de alumno desde la interfaz + «Guardar y usar» (texto saneado)', act && act.nombre === 'Lucía' && act.apellidos === 'Martínez Gómez' && act.identificador === 'EMP-001', act && `${act.nombre} ${act.apellidos} · ${act.empresa}`);
    ok('Cabecera muestra el alumno activo', (await evaluar("document.getElementById('pltBtnAlumno').textContent")).includes('Lucía Martínez Gómez'));
    await dormir(1300);
    ok('Abrir el simulador sin actuar no crea prácticas (paso superado al cargar E1 ignorado)', (await evaluar('pimApp.practicas.listar().then(l=>l.length)')) === 0);

    // Validaciones (en el proceso principal)
    const val = await evaluar(`(async()=>{ const e=async p=>{ try { await p; return 'aceptado'; } catch(x){ return x.message.replace(/^Error invoking remote method '[^']+': (Error: )?/,''); } };
      return { sinNombre: await e(pimApp.alumnos.crear({nombre:'', apellidos:'X'})),
               dupId: await e(pimApp.alumnos.crear({nombre:'Otro', apellidos:'Alumno', identificador:'emp-001'})),
               largo: await e(pimApp.alumnos.crear({nombre:'x'.repeat(61), apellidos:'Y'})),
               tipo: await e(pimApp.alumnos.crear({nombre:{}, apellidos:'Y'})),
               idMalo: await e(pimApp.alumnos.obtener('../../config')),
               practicaAjena: await e(pimApp.practicas.iniciar({alumnoId:'00000000-0000-0000-0000-000000000000', escenarioId:1, escenarioTitulo:'x', pasosTotales:3})) }; })()`);
    ok('Validación: nombre obligatorio', /obligatorio/.test(val.sinNombre), val.sinNombre);
    ok('Validación: identificador duplicado (sin distinguir mayúsculas)', /Ya existe/.test(val.dupId), val.dupId);
    ok('Validación: longitud máxima y tipo de dato', /máximo 60/.test(val.largo) && /debe ser texto/.test(val.tipo), `${val.largo} | ${val.tipo}`);
    ok('Validación: id con ../ rechazado; práctica de alumno inexistente rechazada', /no válido/.test(val.idMalo) && /no existe/.test(val.practicaAjena), `${val.idMalo} | ${val.practicaAjena}`);

    // Nombre con HTML: debe mostrarse como texto, nunca ejecutarse
    const xss = await evaluar(`(async()=>{ const s=ms=>new Promise(r=>setTimeout(r,ms));
      await pimApp.alumnos.crear({nombre:'<img src=x onerror="window.__xss=1">', apellidos:'<b>Prueba</b>'});
      window.pimPlataforma.abrirAlumnos(); await s(500);
      const m=document.querySelector('.plt-modal'); const r={ imgs: m.querySelectorAll('img').length, negritas: m.querySelectorAll('td b b').length, texto: m.textContent.includes('<img src=x'), xss: window.__xss||0, filas: m.querySelectorAll('tr[data-alumno]').length };
      return r; })()`);
    ok('Seguridad: nombres con HTML se muestran como texto (sin inyección)', xss.imgs === 0 && xss.negritas === 0 && xss.texto && xss.xss === 0, JSON.stringify(xss));
    await capturar('alumnos-panel');
    await evaluar("document.querySelector('.plt-x').click()");

    // 10 escenarios con el alumno activo → 10 prácticas completadas
    const driver = fs.readFileSync(path.join(DIR, 'driver_pagina.js'), 'utf8');
    const log = await evaluar(driver);
    const completos = log.filter((l) => { const m = l.match(/^E\d (\d+)\/(\d+)/); return m && m[1] === m[2]; }).length;
    ok('Simulador intacto con el registro activo: 10/10 escenarios completados', completos === 10, `${completos}/10`);
    ok('Seguridad RF E0–E8 sin cambios (0 violaciones)', log.some((l) => l.includes('violaciones de seguridad en E0-E8: 0')));
    await dormir(1600); await esperarGuardado();
    const hist = await evaluar('pimApp.practicas.listar()');
    const comp = hist.filter((p) => p.estado === 'completada');
    const porEsc = Object.fromEntries(comp.map((p) => [p.escenarioId, p]));
    ok('Historial: 10 prácticas completadas (una por escenario)', comp.length === 10 && Object.keys(porEsc).length === 10, `${hist.length} registros, ${comp.length} completadas`);
    ok('Historial: pasos completos y con tiempos', comp.every((p) => p.pasosCompletados === p.pasosTotales && p.pasos.length + p.pasosPrevios === p.pasosTotales && p.pasos.some((s) => !s.auto) && p.pasos.every((s) => s.segundos >= 0 && s.titulo)),
      comp.map((p) => `E${p.escenarioId}:${p.pasos.length}+${p.pasosPrevios}/${p.pasosTotales}${p.pasos.some((s) => s.auto) ? '(auto)' : ''}`).join(' '));
    ok('Historial: E4 registra las mediciones guardadas (residual y estándar)', porEsc[4] && porEsc[4].mediciones.length >= 2, porEsc[4] && porEsc[4].mediciones.map((m) => `${m.port}:${m.peakDbm}`).join(', '));
    ok('Historial: E9 registra 2 violaciones de seguridad y puntos netos (600 − 100)', porEsc[9] && porEsc[9].violacionesSeguridad === 2 && porEsc[9].puntos === 500, porEsc[9] && `viol=${porEsc[9].violacionesSeguridad} puntos=${porEsc[9].puntos}`);
    ok('Historial: puntos = 100 × pasos en E0–E8', [0, 1, 2, 3, 4, 5, 6, 7, 8].every((i) => porEsc[i] && porEsc[i].puntos === 100 * porEsc[i].pasos.length));

    // Práctica incompleta: reiniciar E1, superar 1 paso, cambiar de escenario
    await evaluar("selectTrainingScenario(1); resetCurrentScenario(); switchAppMode('CAA'); toggleMeasurement(); saveDtfMapForOverlay(); toggleMeasurement(); evaluateTrainingProgress(); true");
    await dormir(1600); await esperarGuardado();
    const enCurso = (await evaluar('pimApp.practicas.listar()')).find((p) => p.estado === 'en_curso');
    ok('Práctica en curso registrada automáticamente al superar un paso', enCurso && enCurso.escenarioId === 1 && enCurso.pasos.filter((s) => !s.auto).length >= 1, enCurso && `${enCurso.escenarioTitulo}: ${enCurso.pasos.map((s) => s.titulo + (s.auto ? ' [auto]' : '')).join(', ')}`);
    await evaluar("const s=document.getElementById('trainingScenarioSelect'); s.value='2'; s.dispatchEvent(new Event('change')); true");
    await dormir(300); await esperarGuardado();
    const aband = await evaluar(`pimApp.practicas.obtener(${JSON.stringify(enCurso?.id)})`).catch(() => null);
    ok('Al cambiar de escenario la práctica queda «Incompleta» con su motivo', aband && aband.estado === 'abandonada' && aband.motivo === 'Cambio de escenario' && aband.fin, aband && `${aband.estado} · ${aband.motivo}`);

    // Navegar sin hacer nada no crea registros
    const antes = (await evaluar('pimApp.practicas.listar()')).length;
    await evaluar('selectTrainingScenario(3); selectTrainingScenario(5); selectTrainingScenario(2); true');
    await dormir(1300); await esperarGuardado();
    ok('Cambiar de escenario sin actividad no genera registros vacíos', (await evaluar('pimApp.practicas.listar()')).length === antes);

    // Interfaz del historial y detalle
    const ui = await evaluar(`(async()=>{ const s=ms=>new Promise(r=>setTimeout(r,ms));
      document.getElementById('pltBtnHistorial').click(); await s(600);
      const m=document.querySelector('.plt-modal'); const filas=m.querySelectorAll('tr[data-practica]').length; const mapa=m.querySelectorAll('.plt-esc-ok').length;
      const exp=!document.getElementById('pltExportarCsv').disabled;
      m.querySelector('tr[data-practica] button').click(); await s(500);
      const d=document.querySelector('.plt-modal'); return { filas, mapa, exp, detalle: d.querySelector('h2').textContent, pasos: d.querySelectorAll('.plt-lista li').length }; })()`);
    ok('Interfaz del historial: tabla, mapa de escenarios del alumno y detalle', ui.filas === antes && ui.mapa === 10 && ui.exp && ui.pasos >= 1, JSON.stringify(ui));
    await capturar('historial-detalle');
    await evaluar(`(async()=>{ [...document.querySelectorAll('.plt-modal .plt-btn')].find(b=>b.textContent.includes('Volver')).click(); await new Promise(r=>setTimeout(r,500)); return true; })()`);
    await capturar('historial-lista');
    await evaluar("document.querySelector('.plt-x').click()");

    // Práctica que se queda abierta al cerrar la app (violación de seguridad en E2)
    await evaluar("resetCurrentScenario(); toggleMeasurement(); setPortAttachment('LOW_PIM_LOAD'); true");
    await dormir(1600); await esperarGuardado();
    const abierta = (await evaluar('pimApp.practicas.listar()')).find((p) => p.estado === 'en_curso');
    ok('Violación de seguridad RF registrada en la práctica en curso', abierta && abierta.escenarioId === 2 && abierta.violacionesSeguridad === 1, abierta && `E${abierta.escenarioId} viol=${abierta.violacionesSeguridad}`);
  } else {
    // ---- tras reiniciar la aplicación
    const act = await evaluar('window.pimPlataforma.estado().alumnoActivo');
    ok('Persistencia: el alumno activo se recuerda al reabrir', act && act.nombre === 'Lucía', act && `${act.nombre} ${act.apellidos}`);
    const hist = await evaluar('pimApp.practicas.listar()');
    const inte = hist.filter((p) => p.estado === 'interrumpida');
    ok('Persistencia: historial completo tras reabrir (10 completadas + 1 incompleta + 1 interrumpida)', hist.length === 12 && inte.length === 1 && hist.filter((p) => p.estado === 'completada').length === 10, `${hist.length} registros`);
    ok('La práctica abierta al cerrar se marca «Interrumpida»', inte[0] && inte[0].escenarioId === 2 && /cerró/.test(inte[0].motivo) && inte[0].fin, inte[0] && inte[0].motivo);
    const lista = await evaluar('pimApp.alumnos.listar()');
    const lucia = lista.find((a) => a.nombre === 'Lucía');
    ok('Resumen del alumno: 12 prácticas, 10/10 escenarios completados', lucia && lucia.resumen.practicas === 12 && lucia.resumen.escenariosCompletados.length === 10);
    // Editar alumno → el nombre se actualiza en su historial
    await evaluar(`pimApp.alumnos.actualizar(${JSON.stringify(lucia.id)}, { apellidos: 'Martínez Gil' })`);
    const ren = (await evaluar('pimApp.practicas.listar()')).every((p) => p.alumnoNombre === 'Lucía Martínez Gil');
    ok('Editar alumno actualiza el nombre en todas sus prácticas', ren);
    // Eliminar alumno activo → borra en cascada sus prácticas y deja sin alumno activo
    const r = await evaluar(`pimApp.alumnos.eliminar(${JSON.stringify(lucia.id)})`);
    const quedan = await evaluar('pimApp.practicas.listar()');
    const activo = await evaluar('pimApp.alumnos.activo()');
    ok('Eliminar alumno: borra sus 12 prácticas y deja sin alumno activo', r.practicasEliminadas === 12 && quedan.length === 0 && activo === null, JSON.stringify(r));
    const otros = await evaluar('pimApp.alumnos.listar()');
    for (const a of otros) await evaluar(`pimApp.alumnos.eliminar(${JSON.stringify(a.id)})`);
    ok('Limpieza de los alumnos de prueba', (await evaluar('pimApp.alumnos.listar()')).length === 0);
  }
}
