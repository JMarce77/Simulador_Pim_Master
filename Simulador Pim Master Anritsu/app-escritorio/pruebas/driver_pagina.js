(async()=>{
state.audioBeep=false;
const run=s=>new Promise(r=>setTimeout(r,s*1000+150));
const prog=n=>{const sc=TRAINING_SCENARIOS[n];return sc.steps.filter((_,i)=>state.completedSteps[sc.id+'_'+i]).length+'/'+sc.steps.length+' (paso actual '+(state.currentStepIdx+1)+')';};
const log=[];
// E0
selectTrainingScenario(0); openCalibrationModal(); setPortAttachment('STD_LOAD'); advanceCalibrationStep(); setPortAttachment('LOW_PIM_LOAD'); advanceCalibrationStep(); setPortAttachment('OPEN'); advanceCalibrationStep();
// E0 (pasos 5-7): calibración OSL del VNA RF OUT con el kit Anritsu OSLN50A-8 (Shift + Cal) y verificación con la carga
switchAppMode('CAA'); setCaaSubMode('RL'); handleNumKey('2', 'Cal');
setVnaAttachment('OPEN'); measureVnaStandard('OPEN'); setVnaAttachment('SHORT'); measureVnaStandard('SHORT'); setVnaAttachment('LOAD'); measureVnaStandard('LOAD'); vnaCalEnter();
toggleMeasurement(); await run(0.3); log.push('  E0 LOAD con CAL ON: RL peor='+caaWorstRlDb().toFixed(1)+' dB'); toggleMeasurement();
log.push('E0 '+prog(0));
// E1
selectTrainingScenario(1); evaluateTrainingProgress(); switchAppMode('CAA'); toggleMeasurement(); saveDtfMapForOverlay(); toggleMeasurement();
setPimSubMode('NOISE'); toggleMeasurement(); toggleMeasurement(); setPimSubMode('TIME'); toggleMeasurement(); performFieldAction('TAP_TEST'); await run(1);
setPimSubMode('DTP'); cycleTraceOverlayMode(); cycleTraceOverlayMode(); performFieldAction('TORQUE_JUMPER'); setPimSubMode('TIME'); toggleMeasurement(); await run(3.2);
log.push('E1 '+prog(1));
// E2
selectTrainingScenario(2); toggleMeasurement(); await run(2); toggleMeasurement(); setPimSubMode('DTP'); state.cableType='AIRE'; generateDtpProfile(); evaluateTrainingProgress();
performFieldAction('ATTACH_STEEL_WOOL'); saveDtpReferenceTrace(); performFieldAction('REMOVE_STEEL_WOOL'); performFieldAction('TIGHTEN_CLAMPS'); setPimSubMode('TIME'); toggleMeasurement(); await run(3.2);
log.push('E2 '+prog(2));
// E3
selectTrainingScenario(3); toggleMeasurement(); performFieldAction('TAP_TEST'); await run(0.5); toggleMeasurement(); setPimSubMode('DTP'); state.cableType='AIRE'; generateDtpProfile(); evaluateTrainingProgress();
performFieldAction('ATTACH_STEEL_WOOL'); saveDtpReferenceTrace(); performFieldAction('REMOVE_STEEL_WOOL'); toggleMeasurement(); await run(0.3); toggleMeasurement();
performFieldAction('INSTALL_PIM_BLANKET'); setPimSubMode('TIME'); toggleMeasurement(); await run(3.2);
log.push('E3 '+prog(3));
// E4 Verificación diaria
selectTrainingScenario(4); performFieldAction('CLEAN_CONNECTORS');
openCalibrationModal(); setPortAttachment('STD_LOAD'); advanceCalibrationStep(); setPortAttachment('LOW_PIM_LOAD'); advanceCalibrationStep(); setPortAttachment('OPEN'); advanceCalibrationStep();
setPortAttachment('LOW_PIM_LOAD'); toggleMeasurement(); performFieldAction('TAP_TEST'); await run(3.2);
log.push('  E4 residual pico='+state.peakPimDbm.toFixed(1)+' golpes='+state.tapsDuringRun);
saveCurrentMeasurement(); toggleMeasurement();
setPortAttachment('STD_LOAD'); toggleMeasurement(); await run(3.2); log.push('  E4 estándar pico='+state.peakPimDbm.toFixed(1)); saveCurrentMeasurement();
log.push('E4 '+prog(4));
// E5 Interferencia
selectTrainingScenario(5); toggleMeasurement(); await run(2.2); log.push('  E5 PIM vs Time pico='+state.peakPimDbm.toFixed(1)); toggleMeasurement();
setPimSubMode('NOISE'); toggleMeasurement(); await run(0.5); log.push('  E5 Noise pico='+state.peakPimDbm.toFixed(1));
moveMarkerToPeak(); evaluateTrainingProgress(); log.push('  E5 marcador @ '+getMarkerCoordinatesAndValue(state.markers[0]).xText);
toggleMeasurement(); state.f1=930; evaluateTrainingProgress(); log.push('  E5 IM3='+computeImFrequency());
setPimSubMode('TIME'); toggleMeasurement(); await run(3.2); log.push('  E5 PIM final='+state.peakPimDbm.toFixed(1));
log.push('E5 '+prog(5));
// E6 Antena interna
selectTrainingScenario(6); performFieldAction('TAP_TEST'); await run(2.2); log.push('  E6 pico con golpe='+state.peakPimDbm.toFixed(1)); toggleMeasurement();
setPimSubMode('DTP'); state.cableType='AIRE'; generateDtpProfile(); evaluateTrainingProgress();
performFieldAction('ATTACH_STEEL_WOOL'); saveDtpReferenceTrace(); performFieldAction('REMOVE_STEEL_WOOL');
log.push('  E6 deltaX='+computeDeltaDtpAuto().deltaX.toFixed(2));
performFieldAction('REPLACE_ANTENNA'); setPimSubMode('TIME'); toggleMeasurement(); await run(3.2);
log.push('E6 '+prog(6));
// E7 Dos fuentes
selectTrainingScenario(7); toggleMeasurement(); await run(3.2); log.push('  E7 PIM@910 pico='+state.peakPimDbm.toFixed(1)); toggleMeasurement();
setPimSubMode('SWEPT'); toggleMeasurement(); await run(0.5); log.push('  E7 Swept pico='+state.peakPimDbm.toFixed(1)); toggleMeasurement();
setPimSubMode('DTP'); log.push('  E7 DTP marcador @ '+getMarkerCoordinatesAndValue(state.markers[0]).xText);
performFieldAction('BYPASS_SURGE'); log.push('  E7 tras puentear marcador @ '+getMarkerCoordinatesAndValue(state.markers[0]).xText);
setPimSubMode('TIME'); toggleMeasurement(); await run(2); log.push('  E7 solo jumper a 910 pico='+state.peakPimDbm.toFixed(1)+' (antes enmascarado)'); toggleMeasurement();
performFieldAction('TORQUE_JUMPER'); setPimSubMode('SWEPT'); toggleMeasurement(); await run(2); log.push('  E7 Swept final='+state.peakPimDbm.toFixed(1));
log.push('E7 '+prog(7)+'  puntuación total='+state.score);
// E8 Feeder dañado
selectTrainingScenario(8); switchAppMode('CAA'); setCaaSubMode('RL');
handleNumKey('2', 'Cal'); setVnaAttachment('OPEN'); vnaCalEnter(); setVnaAttachment('SHORT'); vnaCalEnter(); setVnaAttachment('LOAD'); vnaCalEnter(); vnaCalEnter(); setVnaAttachment('SUT');
log.push('  E8 OSL: '+(state.vnaCalOn?'CAL ON':'CAL OFF')+' puerto VNA='+state.vnaAttachment);
toggleMeasurement(); await run(0.3); log.push('  E8 RL peor='+caaWorstRlDb().toFixed(1)+' dB');
setCaaSubMode('DTF'); await run(0.3); state.activeMainMenu='MARKER'; moveMarkerToPeak(); log.push('  E8 DTF marcador @ '+getMarkerCoordinatesAndValue(state.markers[0]).xText); saveDtfMapForOverlay();
switchAppMode('PIM'); setPimSubMode('TIME'); toggleMeasurement(); await run(1.5); log.push('  E8 PIM estático='+state.peakPimDbm.toFixed(1)); performFieldAction('FLEX_CABLE'); await run(0.5); log.push('  E8 PIM con flexión='+state.peakPimDbm.toFixed(1)); toggleMeasurement();
await run(5); setPimSubMode('DTP'); cycleTraceOverlayMode(); cycleTraceOverlayMode(); log.push('  E8 DTP marcador @ '+getMarkerCoordinatesAndValue(state.markers[0]).xText+' overlay='+state.traceOverlayMode);
performFieldAction('TORQUE_JUMPER'); performFieldAction('REPLACE_CABLE_SECTION'); switchAppMode('CAA'); setCaaSubMode('RL'); toggleMeasurement(); await run(0.3); log.push('  E8 RL tras reparar='+caaWorstRlDb().toFixed(1)+' dB'); toggleMeasurement();
switchAppMode('PIM'); setPimSubMode('TIME'); toggleMeasurement(); performFieldAction('FLEX_CABLE'); await run(3.2); log.push('  E8 PIM final='+state.peakPimDbm.toFixed(1));
log.push('E8 '+prog(8)+'  puntuación total='+state.score);
log.push('  violaciones de seguridad en E0-E8: '+state.safetyViolations);
// E9 Calibración caducada y seguridad RF
selectTrainingScenario(9); toggleMeasurement(); await run(3.2); log.push('  E9 PIM='+state.peakPimDbm.toFixed(1)+' cal='+calibrationStatusText());
const sc0=state.score; setPortAttachment('LOW_PIM_LOAD'); log.push('  E9 cambiar puerto con RF ON -> puerto='+state.portAttachment+' violaciones='+state.safetyViolations+' puntos '+sc0+'->'+state.score);
performFieldAction('ATTACH_STEEL_WOOL'); log.push('  E9 lana con RF ON -> lana='+state.steelWoolOnRadome+' violaciones='+state.safetyViolations);
performFieldAction('SUN_TOGGLE'); let t=0; while(!state.calExpiry && t<400){await new Promise(r=>setTimeout(r,120));t++;} log.push('  E9 caduca tras '+(t*0.12).toFixed(1)+' s: '+calibrationStatusText()+' T='+state.currentTemp.toFixed(1)+' Tcal='+state.calTemp.toFixed(1));
const tg=TRAINING_SCENARIOS[2].steps[0]; // nada
triggerSubmenuAction; state.activeMainMenu='SETUP'; updateSubmenuSoftkeys(); const calIdx=5; window._currentSubmenuActions[calIdx](); log.push('  E9 activar "Calibration On" sin recalibrar -> '+calibrationStatusText());
toggleMeasurement(); log.push('  E9 RF tras Test Off: '+(isRfOn()?'ON':'OFF'));
openCalibrationModal(); setPortAttachment('STD_LOAD'); advanceCalibrationStep(); setPortAttachment('LOW_PIM_LOAD'); advanceCalibrationStep(); setPortAttachment('OPEN'); advanceCalibrationStep(); await run(1); log.push('  E9 recalibrado: '+calibrationStatusText()+' Tcal='+state.calTemp.toFixed(1));
performFieldAction('ADVANCE_TIME'); performFieldAction('ADVANCE_TIME'); performFieldAction('ADVANCE_TIME'); log.push('  E9 tras 12 h: '+calibrationStatusText());
openCalibrationModal(); setPortAttachment('STD_LOAD'); advanceCalibrationStep(); setPortAttachment('LOW_PIM_LOAD'); advanceCalibrationStep(); setPortAttachment('OPEN'); advanceCalibrationStep();
setPortAttachment('SUT'); toggleMeasurement(); await run(3.2); log.push('  E9 PIM final='+state.peakPimDbm.toFixed(1)+' cal='+calibrationStatusText());
log.push('E9 '+prog(9)+'  puntuación='+state.score+' violaciones='+state.safetyViolations);
return log;
})()