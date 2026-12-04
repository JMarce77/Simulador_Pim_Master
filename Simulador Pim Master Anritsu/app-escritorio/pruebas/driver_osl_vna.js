// Pruebas del puerto VNA RF OUT (Opt. 331) con los kits OSL de Anritsu OSLN50A-8 / OSLNF50A-8:
// banco 1B, tecla 2 Cal, asistente OSL, física CAL OFF/ON, carta de Smith y escenarios 0 y 8.
// Se evalúa dentro de la página (igual que driver_pagina.js). Devuelve [{ nombre, ok, detalle }].
(async()=>{
state.audioBeep=false;
const R=[]; const ok=(nombre,cond,detalle='')=>R.push({nombre,ok:!!cond,detalle:String(detalle)});
const run=s=>new Promise(r=>setTimeout(r,s*1000+150));
const clic=id=>document.getElementById(id).click();
const tecla2=()=>[...document.querySelectorAll('button')].find(b=>b.getAttribute('onclick')==="handleNumKey('2', 'Cal')").click();
const teclaShift=()=>clic('hwShiftBtn');
const modal=()=>document.getElementById('touchscreenModal');
const modalTxt=()=>document.getElementById('touchscreenModalContent').textContent.replace(/\s+/g,' ');
const gammaA=f=>{const p=state.caaData.reduce((a,q)=>Math.abs(q.x-f)<Math.abs(a.x-f)?q:a);return {mag:Math.hypot(p.gRe,p.gIm),deg:Math.atan2(p.gIm,p.gRe)*180/Math.PI,rl:p.rl};};
const resolver=()=>['OPEN','SHORT','LOAD'].forEach(s=>{setVnaAttachment(s);measureVnaStandard(s);});
const sel=document.getElementById('trainingScenarioSelect');

// 1. Banco de pruebas 1B
selectTrainingScenario(1);
const bancoTxt=document.body.textContent.replace(/\s+/g,' ');
ok('Banco 1B: subsección bajo «1. Conexión Física en Puerto 7/16 DIN:»', bancoTxt.indexOf('1. Conexión Física en Puerto 7/16 DIN:')>=0 && bancoTxt.indexOf('1B. Conexión Física en Puerto VNA RF OUT (Type N - Opt. 331):')>bancoTxt.indexOf('1. Conexión Física en Puerto 7/16 DIN:'));
const opts=[...document.getElementById('vnaKitSelect').options].map(o=>o.textContent);
ok('Banco 1B: selector Anritsu OSLN50A-8 / OSLNF50A-8 (sin kits de otros fabricantes)', opts.length===2 && opts[0].includes('Anritsu OSLN50A-8') && opts[1].includes('Anritsu OSLNF50A-8') && !document.body.textContent.includes('R&S'), opts.join(' | '));
const etiquetas={OPEN:'🟢 OSLN50A-8: Puerto OPEN',SHORT:'🔴 OSLN50A-8: Puerto SHORT',LOAD:'🔵 OSLN50A-8: Puerto LOAD (50 Ω)',SUT:'📡 Cable / Línea de Transmisión (SUT VNA)'};
ok('Banco 1B: 4 botones con el kit Anritsu', Object.keys(etiquetas).every(k=>document.getElementById('vatt_'+k).textContent.replace(/\s+/g,' ').trim()===etiquetas[k]));
clic('vatt_OPEN');
ok('Indicador del chasis en tiempo real: «Conectado: Anritsu OSLN50A-8 [OPEN]»', document.getElementById('vnaPortAttachmentBadge').textContent==='Conectado: Anritsu OSLN50A-8 [OPEN]', document.getElementById('vnaPortAttachmentBadge').textContent);
clic('vatt_SHORT'); const b2=document.getElementById('vnaPortAttachmentBadge').textContent;
clic('vatt_SUT'); const b3=document.getElementById('vnaPortAttachmentBadge').textContent;
ok('Indicador del chasis: SHORT y vuelta a la línea', b2==='Conectado: Anritsu OSLN50A-8 [SHORT]' && b3==='Conectado: Cable / Línea (SUT VNA)', b2+' / '+b3);
ok('Botón activo resaltado (estilo att-btn seleccionado)', document.getElementById('vatt_SUT').className.includes('bg-blue-900/70') && !document.getElementById('vatt_OPEN').className.includes('bg-blue-900/70'));

// 2. Tecla 2 Cal
setPimSubMode('TIME'); teclaShift(); tecla2();
ok('PIM Analyzer: Shift → 2 Cal sigue abriendo la calibración PIM', state.calWizardStep===1 && !state.vnaCalWizardOpen && modalTxt().includes('1-Port PIM Calibration'));
handleEscKey();
switchAppMode('CAA'); setCaaSubMode('RL'); tecla2();
ok('Site Master: la tecla 2 Cal abre el asistente OSL', state.vnaCalWizardOpen && !modal().classList.contains('hidden') && modalTxt().includes('Start Cal — OSL, Standard'));
handleEscKey();
['VSWR','DTF','SMITH'].forEach(m=>{setCaaSubMode(m); teclaShift(); tecla2(); ok('Site Master '+m+': Shift → Cal abre el asistente OSL', state.vnaCalWizardOpen && state.calWizardStep===0); handleEscKey();});
ok('Esc cierra el asistente', !state.vnaCalWizardOpen && modal().classList.contains('hidden'));

// 3. Avisos del asistente
setCaaSubMode('RL'); setVnaKit('OSLN50A-8'); tecla2(); clic('vatt_SHORT');
measureVnaStandard('OPEN');
const msgOpen='Error: Conecte el estándar OPEN del OSLN50A-8 al puerto VNA RF OUT (Type N)';
ok('Measure Open sin el OPEN roscado → aviso en el asistente', modalTxt().includes(msgOpen) && !state.vnaCalMeasured.OPEN, state.vnaCalError);
ok('… y en la pantalla del equipo (banner)', !document.getElementById('instrumentWarningBanner').classList.contains('hidden') && document.getElementById('instrumentWarningBanner').textContent===msgOpen);
measureVnaStandard('LOAD');
ok('Measure Load sin la LOAD → aviso LOAD', state.vnaCalError==='Error: Conecte el estándar LOAD del OSLN50A-8 al puerto VNA RF OUT (Type N)');
clic('vatt_SUT'); vnaCalEnter();
ok('Enter con la línea conectada → aviso del siguiente estándar pendiente (OPEN)', state.vnaCalError===msgOpen, state.vnaCalError);
clic('vatt_OPEN');
ok('Roscar el estándar correcto borra el aviso del banner', document.getElementById('instrumentWarningBanner').classList.contains('hidden'));
handleEscKey();

// 4. OSLNF50A-8 (N hembra) no rosca en VNA RF OUT (N hembra); rango del Site Master 2 MHz – 3 GHz
const kitSel=document.getElementById('vnaKitSelect'); kitSel.value='OSLNF50A-8'; kitSel.dispatchEvent(new Event('change'));
ok('OSLNF50A-8: los botones del banco muestran el kit elegido', document.getElementById('vatt_OPEN').textContent.includes('OSLNF50A-8: Puerto OPEN'));
tecla2();
ok('OSLNF50A-8: el asistente avisa de conector incompatible', modalTxt().includes('no rosca en VNA RF OUT'), modalTxt().slice(0,200));
clic('vatt_OPEN');
ok('OSLNF50A-8: no se puede roscar el OPEN en el puerto', state.vnaAttachment==='SUT' && state.warningMessage.includes('OSLNF50A-8'), state.warningMessage);
measureVnaStandard('OPEN');
ok('OSLNF50A-8: no deja medir', !state.vnaCalMeasured.OPEN);
setVnaKit('OSLN50A-8');
ok('Volver al OSLN50A-8 quita el aviso y el kit rosca', !modalTxt().includes('no rosca') && (clic('vatt_OPEN'), state.vnaAttachment==='OPEN') && document.getElementById('instrumentWarningBanner').classList.contains('hidden'));
handleEscKey(); clic('vatt_SUT');
setCaaFrequencyRange(880, 5000);
ok('Stop Freq limitado a 3 GHz (spec Opt. 331)', state.caaStopMhz===3000, state.caaStopMhz);
setCaaFrequencyRange(880, 960);

// 5. Física: CAL OFF (errores sistemáticos) y estándares
state.vnaCalOn=false; setCaaSubMode('SMITH'); setVnaAttachment('LOAD'); generateCaaData();
const loadOff=caaWorstRlDb();
setVnaAttachment('OPEN'); const openOff=gammaA(920);
ok('CAL OFF: la LOAD parece mala (directividad sin corregir, RL < 30 dB)', loadOff>-30, loadOff.toFixed(1)+' dB');
ok('CAL OFF: el OPEN sale girado y fuera de 1∠0°', Math.abs(openOff.deg)>30 || Math.abs(openOff.mag-1)>0.05, `|Γ|=${openOff.mag.toFixed(3)} ∠${openOff.deg.toFixed(1)}°`);
setVnaAttachment('SUT'); state.activeFaultType='NONE'; generateCaaData();
const sutOffRl=state.caaData.map(p=>p.rl); state.vnaCalOn=true; generateCaaData(); const sutOnRl=state.caaData.map(p=>p.rl);
const dif=sutOffRl.reduce((a,v,i)=>a+Math.abs(v-sutOnRl[i]),0)/sutOnRl.length;
ok('CAL OFF distorsiona la traza del SUT (diferencia media > 1 dB respecto a CAL ON)', dif>1, dif.toFixed(2)+' dB');
state.vnaCalOn=false;
tecla2(); resolver();
ok('Al medir los 3 estándares se activa CAL ON (Cal Status ON, Standard)', state.vnaCalOn && state.vnaCalKit==='OSLN50A-8' && modalTxt().includes('ON, Standard'));
vnaCalEnter();
ok('Enter (Finalizar) cierra el asistente', !state.vnaCalWizardOpen && modal().classList.contains('hidden'));
ok('Indicador CAL ON en el chasis', document.getElementById('vnaCalBadge').textContent==='CAL ON');
setVnaAttachment('OPEN'); generateCaaData(); const gO=gammaA(920); const rlO=caaWorstRlDb();
ok('OPEN calibrado: 0 dB de RL y Γ≈1∠0° con ligero giro capacitivo', rlO>-0.1 && Math.abs(gO.mag-1)<0.01 && gO.deg<0 && gO.deg>-20, `RL ${rlO.toFixed(2)} dB |Γ|=${gO.mag.toFixed(3)} ∠${gO.deg.toFixed(1)}°`);
setVnaAttachment('SHORT'); generateCaaData(); const gS=gammaA(920);
ok('SHORT calibrado: 0 dB de RL y Γ≈1∠180°', caaWorstRlDb()>-0.1 && Math.abs(gS.mag-1)<0.01 && Math.abs(gS.deg)>160, `|Γ|=${gS.mag.toFixed(3)} ∠${gS.deg.toFixed(1)}°`);
setVnaAttachment('LOAD'); generateCaaData(); const gL=gammaA(920);
ok('LOAD calibrada: RL > 38 dB y centro de la carta de Smith', caaWorstRlDb()< -38 && gL.mag<0.0126, `peor RL ${caaWorstRlDb().toFixed(1)} dB |Γ|=${gL.mag.toFixed(4)}`);
state.activeMainMenu='MARKER'; moveMarkerToPeak(); const mk=getMarkerCoordinatesAndValue(state.markers[0]);
ok('Carta de Smith: el marcador lee Z, Γ y RL', mk && mk.yText.includes('Z =') && mk.yText.includes('Γ'), mk && mk.yText);
setCaaSubMode('DTF'); setVnaAttachment('SHORT'); generateCaaData();
ok('DTF con SHORT: reflexión total en 0 m', state.caaData[0].rl>-1 && state.caaData[state.caaData.length-1].rl< -30, `${state.caaData[0].rl.toFixed(1)} dB en 0 m`);
setVnaAttachment('SUT'); setCaaSubMode('RL'); generateCaaData();
ok('CAL ON corrige la traza del SUT (línea sana PASS)', !caaLineFails(), caaWorstRlDb().toFixed(1)+' dB');
setCaaFrequencyRange(700, 960);
ok('Barrido fuera del rango calibrado → CAL OFF', !state.vnaCalOn);
setCaaFrequencyRange(880, 960);

// 6. Escenario 0 con eventos reales (clics en el banco y en el teclado)
sel.value='0'; sel.dispatchEvent(new Event('change'));
ok('E0: arranca con el Site Master en CAL OFF', state.activeScenarioIdx===0 && !state.vnaCalOn);
teclaShift(); tecla2(); clic('att_STD_LOAD'); handleDpad('ENTER'); clic('att_LOW_PIM_LOAD'); handleDpad('ENTER'); clic('att_OPEN'); handleDpad('ENTER');
ok('E0: pasos 1-4 (calibración PIM) siguen igual', state.currentStepIdx===4, 'paso actual '+(state.currentStepIdx+1));
switchAppMode('CAA'); setCaaSubMode('RL'); tecla2();
ok('E0 paso 5: 2 Cal en Site Master', state.completedSteps['0_4'] && state.currentStepIdx===5);
clic('vatt_OPEN'); handleDpad('ENTER'); clic('vatt_SHORT'); handleDpad('ENTER'); clic('vatt_LOAD'); handleDpad('ENTER');
ok('E0 paso 6: OPEN/SHORT/LOAD con Enter → CAL ON', state.completedSteps['0_5'] && state.vnaCalOn);
handleDpad('ENTER'); toggleMeasurement(); await run(0.3);
ok('E0 paso 7: LOAD con RL > 38 dB en Measure Sweep', state.completedSteps['0_6'], 'RL peor '+caaWorstRlDb().toFixed(1)+' dB');
toggleMeasurement();
const sc0=TRAINING_SCENARIOS[0]; ok('E0 completo 7/7', sc0.steps.length===7 && sc0.steps.every((_,i)=>state.completedSteps['0_'+i]));

// 7. Escenario 8: la calibración OSL es el primer paso y los barridos RL exigen CAL ON y la línea conectada
sel.value='8'; sel.dispatchEvent(new Event('change'));
switchAppMode('CAA'); setCaaSubMode('RL'); toggleMeasurement(); await run(0.3);
ok('E8: medir sin calibrar no supera ningún paso', !state.completedSteps['8_0'] && !state.completedSteps['8_1'] && state.warningMessage.startsWith('CAL OFF'), state.warningMessage);
toggleMeasurement(); tecla2(); clic('vatt_OPEN'); handleDpad('ENTER'); clic('vatt_SHORT'); handleDpad('ENTER'); clic('vatt_LOAD'); handleDpad('ENTER'); handleDpad('ENTER');
ok('E8 paso 1 pendiente hasta reconectar la línea', state.vnaCalOn && !state.completedSteps['8_0']);
clic('vatt_SUT');
ok('E8 paso 1: OSL + línea reconectada', state.completedSteps['8_0'] && state.currentStepIdx===1);
toggleMeasurement(); await run(0.3);
ok('E8 paso 2: RL en FAIL con CAL ON', state.completedSteps['8_1'], caaWorstRlDb().toFixed(1)+' dB');
toggleMeasurement();
ok('Sin violaciones de seguridad RF al cambiar estándares en VNA RF OUT', state.safetyViolations===0, state.safetyViolations);
sel.value='1'; sel.dispatchEvent(new Event('change'));
ok('Otros escenarios arrancan con línea y CAL ON (sin cambios)', state.vnaCalOn && state.vnaAttachment==='SUT' && state.caaStartMhz===880 && state.caaStopMhz===960);
return R;
})()
