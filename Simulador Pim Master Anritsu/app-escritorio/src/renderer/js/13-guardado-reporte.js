    // =========================================================================
    // 13. GUARDADO DE MEDICIONES Y EXPORTACIÓN DE REPORTE
    // =========================================================================
    function getCaaMaxReflection() {
      return state.caaData.reduce((a, p) => p.rl > a ? p.rl : a, -40);
    }

    function saveCurrentMeasurement() {
      if (!state.poweredOn) return;
      playTone(1600, 0.07);
      if (!state.hasMeasured) {
        showToast('Pulsa Test y espera al primer resultado antes de guardar.', { kind: 'warn', title: 'Nada que guardar' });
        return;
      }
      const time = new Date().toLocaleTimeString();
      if (state.appMode === 'CAA') {
        const rl = getCaaMaxReflection();
        state.savedMeasurements.push({ time, mode: `CAA-${state.caaSubMode}`, maxRlDb: rl.toFixed(1), vswr: rlToVswr(rl).toFixed(2),
          vnaCal: state.vnaCalOn ? `CAL ON (${state.vnaCalKit})` : 'CAL OFF', vnaPort: vnaAttachmentLabel() });
        showToast(`Traza guardada (Max Reflection ${rl.toFixed(1)} dB • VSWR ${rlToVswr(rl).toFixed(2)}:1)`, { kind: 'info', title: '💾 Medición guardada' });
        return;
      }
      const status = state.pimSubMode === 'NOISE' ? 'N/A' : (state.peakPimDbm > state.limitLineDbm ? 'FAIL' : 'PASS');
      const portNames = { STD_LOAD: 'Estándar PIM + Carga', LOW_PIM_LOAD: 'Carga Bajo PIM', OPEN: 'Abierto', SUT: 'SUT' };
      state.savedMeasurements.push({
        time,
        mode: state.pimSubMode,
        port: state.portAttachment,
        portName: portNames[state.portAttachment],
        peakDbm: state.peakPimDbm.toFixed(1),
        peakDbc: dbmToDbc(state.peakPimDbm).toFixed(1),
        powerDbm: state.outputPowerDbm,
        imdOrder: state.imdOrder,
        limitDbm: state.limitLineDbm,
        taps: state.tapsDuringRun,
        elapsed: state.elapsedTime,
        status
      });
      showToast(`${portNames[state.portAttachment]} • ${state.peakPimDbm.toFixed(1)} dBm • ${status}`, { kind: 'info', title: '💾 Medición guardada' });
      evaluateTrainingProgress();
    }

    function captureScreenSnapshot() {
      const canvas = document.getElementById('rfGraphCanvas');
      renderGraphCanvas();
      canvas.toBlob(blob => {
        if (!blob) return showToast('Error al crear el PNG.', { kind: 'warn' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'Traza_PIM_' + Date.now() + '.png';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
        showToast('Descarga de la gráfica PNG iniciada.', { kind: 'info', title: 'Captura' });
      }, 'image/png');
    }

    function exportFieldReport() {
      const imFreq = computeImFrequency();
      const subNames = { TIME: 'PIM vs. Time', SWEPT: 'Swept PIM', DTP: 'Distance-to-PIM', NOISE: 'Noise Floor' };
      let resultLine;
      if (state.appMode === 'CAA' && !state.hasMeasured) {
        resultLine = 'Site Master · sin medición en este modo';
      } else if (state.appMode === 'CAA') {
        const rl = getCaaMaxReflection();
        resultLine = `Modo: Site Master Opt. 331 (${state.caaSubMode}) ${state.caaStartMhz.toFixed(1)}–${state.caaStopMhz.toFixed(1)} MHz
Calibración OSL: ${state.vnaCalOn ? `CAL ON (kit ${VNA_CAL_KITS[state.vnaCalKit].name})` : 'CAL OFF (sin corregir)'} • VNA RF OUT: ${vnaAttachmentLabel()}
Resultado Actual: Max Reflection ${rl.toFixed(1)} dB (VSWR ${rlToVswr(rl).toFixed(2)}:1)`;
      } else if (!state.hasMeasured) {
        resultLine = `Modo: ${subNames[state.pimSubMode]}
Resultado Actual: sin medición en este modo`;
      } else if (state.pimSubMode === 'NOISE') {
        resultLine = `Modo: Noise Floor (Tx OFF)
Resultado Actual: ruido máximo ${state.peakPimDbm.toFixed(1)} dBm`;
      } else {
        const status = state.peakPimDbm > state.limitLineDbm ? 'FAIL' : 'PASS';
        resultLine = `Modo: ${subNames[state.pimSubMode]}
Resultado Actual: ${state.peakPimDbm.toFixed(1)} dBm (${dbmToDbc(state.peakPimDbm).toFixed(1)} dBc) -> ${status}`;
      }
      const savedLines = state.savedMeasurements.length
        ? state.savedMeasurements.map((m, i) => m.maxRlDb !== undefined
            ? `  ${i + 1}. ${m.time}  ${m.mode}  Max RL ${m.maxRlDb} dB  VSWR ${m.vswr}:1${m.vnaCal ? `  [${m.vnaCal} • ${m.vnaPort}]` : ''}`
            : `  ${i + 1}. ${m.time}  ${m.mode}  [${m.portName}]  ${m.peakDbm} dBm (${m.peakDbc} dBc)  ${m.status}`).join('\n')
        : '  (ninguna)';
      const report = `=================================================================
REPORTE DE CERTIFICACIÓN RF — ANRITSU PIM MASTER™ MW82119B-0900
=================================================================
Fecha/Hora: ${new Date().toLocaleString()}
Banda: E-GSM 900 MHz (F1=${state.f1} MHz, F2=${state.f2} MHz, IM${state.imdOrder}=${imFreq} MHz)
Potencia de Prueba: 2 x ${state.outputPowerDbm} dBm
Línea Límite: ${state.limitLineDbm} dBm (${dbmToDbc(state.limitLineDbm).toFixed(1)} dBc)
Calibración: ${calibrationStatusText()} (${state.hoursSinceCal} h desde la calibración, Tcal ${state.calTemp.toFixed(1)} °C, T actual ${state.currentTemp.toFixed(1)} °C)
Incidencias de seguridad RF (desconexión con RF ON): ${state.safetyViolations}
${resultLine}
Mediciones guardadas:
${savedLines}
Puntuación Entrenamiento Guiado: ${state.score} pts
=================================================================`;
      const blob = new Blob([report], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Reporte_MW82119B_${Date.now()}.txt`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    // =========================================================================
    // INICIALIZACIÓN
    // =========================================================================
    window.addEventListener('resize', renderGraphCanvas);
    window.onload = () => {
      generateSweptTraces();
      generateDtpProfile();
      generateNoiseFloorSpectrum();
      generateCaaData();
      selectTrainingScenario(1);
    };
