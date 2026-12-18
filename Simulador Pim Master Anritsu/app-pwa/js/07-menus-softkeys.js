    // =========================================================================
    // 7. MENÚS INFERIORES Y DERECHOS (SOFTKEYS)
    // =========================================================================
    function updateMainMenuKeys() {
      const container = document.getElementById('mainMenuKeysContainer');
      const keys = state.appMode === 'PIM'
        ? [
            { id: 'FREQ', label: state.pimSubMode === 'DTP' ? 'Distance' : 'Freq' },
            { id: 'AMP', label: 'Amplitude' },
            { id: 'SETUP', label: 'Setup' },
            { id: 'MEAS', label: 'Measurements' },
            { id: 'MARKER', label: 'Marker' }
          ]
        : [
            { id: 'FREQ', label: 'Freq/Dist' },
            { id: 'AMP', label: 'Amplitude' },
            { id: 'SETUP', label: 'Sweep/Setup' },
            { id: 'MEAS', label: 'Measurements' },
            { id: 'MARKER', label: 'Marker' }
          ];

      const html = keys.map(k => `
        <button onclick="selectMainMenu('${k.id}')" class="anritsu-mainkey-bottom ${state.activeMainMenu === k.id ? 'selected' : ''}">
          ${k.label}
        </button>
      `).join('');
      if (container._lastHtml !== html) {
        container.innerHTML = html;
        container._lastHtml = html;
      }
    }

    function selectMainMenu(id) {
      playTone(1300, 0.04);
      state.activeMainMenu = id;
      updateAllUI();
    }

    function updateSubmenuSoftkeys() {
      const titleEl = document.getElementById('submenuHeaderTitle');
      const container = document.getElementById('submenuKeysContainer');

      let title = '';
      let buttons = [];

      if (state.appMode === 'CAA' && state.activeMainMenu === 'FREQ') {
        // Freq/Dist del Site Master: barrido, distancia DTF y kit de calibración OSL
        title = 'Freq/Dist';
        buttons = [
          { label: 'Start Freq', sub: `${state.caaStartMhz.toFixed(1)} MHz`, action: () => openNumericPrompt('Start Freq (2–2999 MHz)', state.caaStartMhz, VNA_SPEC_MIN_MHZ, VNA_SPEC_MAX_MHZ - 1, v => setCaaFrequencyRange(v, Math.max(state.caaStopMhz, v + 1))) },
          { label: 'Stop Freq', sub: `${state.caaStopMhz.toFixed(1)} MHz`, action: () => openNumericPrompt('Stop Freq (3–3000 MHz)', state.caaStopMhz, VNA_SPEC_MIN_MHZ + 1, VNA_SPEC_MAX_MHZ, v => setCaaFrequencyRange(Math.min(state.caaStartMhz, v - 1), v)) },
          { label: 'Preset E-GSM', sub: '880–960 MHz', action: () => setCaaFrequencyRange(880.0, 960.0) },
          { label: 'Stop Distance', sub: `${state.maxDistanceM.toFixed(1)} m`, action: () => openNumericPrompt('Stop Distance (10–150 m)', state.maxDistanceM, 10, 150, v => { state.maxDistanceM = v; generateCaaData(); }) },
          { label: 'Cable Type', sub: state.cableType, action: () => cycleCableType() },
          { label: 'Cal Kit', sub: `${state.vnaKit}`, action: () => setVnaKit(state.vnaKit === 'OSLN50A-8' ? 'OSLNF50A-8' : 'OSLN50A-8') },
          { label: 'Start Cal', sub: 'OSL • Shift+Cal', action: () => openVnaCalibrationModal() },
          { label: 'Back', sub: 'Site Master', action: () => selectMainMenu('MEAS') }
        ];
      } else if (state.appMode === 'CAA' && state.activeMainMenu !== 'MARKER') {
        title = 'Site Master 331';
        buttons = [
          { label: 'Measure Sweep', sub: state.isMeasuring ? '<u>Run</u> / Stop' : 'Start', isMeasureBtn: true, action: () => toggleMeasurement() },
          { label: 'Distance-to-Fault', sub: state.caaSubMode === 'DTF' ? '🔴 DTF' : '○', action: () => setCaaSubMode('DTF') },
          { label: 'Return Loss', sub: state.caaSubMode === 'RL' ? '🔴 dB' : '○', action: () => setCaaSubMode('RL') },
          { label: 'VSWR', sub: state.caaSubMode === 'VSWR' ? '🔴 Ratio' : '○', action: () => setCaaSubMode('VSWR') },
          { label: 'Smith Chart', sub: state.caaSubMode === 'SMITH' ? '🔴 Z / Γ' : '○', action: () => setCaaSubMode('SMITH') },
          { label: 'Guardar DTF', sub: state.savedDtfTrace ? '✓ En Memoria' : 'Save Map', action: () => saveDtfMapForOverlay() },
          { label: 'Calibrate OSL', sub: state.vnaCalOn ? '<u>CAL ON</u> • 2 Cal' : '<u>CAL OFF</u> • 2 Cal', action: () => openVnaCalibrationModal() },
          { label: 'PIM Analyzer', sub: '← Volver', action: () => switchAppMode('PIM') }
        ];
      } else {
        switch (state.activeMainMenu) {
          case 'MEAS':
            title = 'Measurements';
            buttons = [
              { label: 'Test', sub: state.isMeasuring ? '<u>Measure</u> / Off' : 'Measure / <u>Off</u>', isMeasureBtn: true, action: () => toggleMeasurement() },
              { label: 'PIM vs. Time', sub: state.pimSubMode === 'TIME' ? '🔴 Active' : '○', action: () => setPimSubMode('TIME') },
              { label: 'Noise Floor', sub: state.pimSubMode === 'NOISE' ? '🔴 Tx Off' : '→', action: () => setPimSubMode('NOISE') },
              { label: 'Distance-to-PIM', sub: state.pimSubMode === 'DTP' ? '🔴 DTP™' : '○', action: () => setPimSubMode('DTP') },
              { label: 'Swept PIM', sub: state.pimSubMode === 'SWEPT' ? '🔴 Dual' : '○', action: () => setPimSubMode('SWEPT') },
              { label: 'Guardar Traza', sub: 'Save DTP Ref', action: () => saveDtpReferenceTrace() },
              { label: 'Trace Overlay', sub: `<u>${state.traceOverlayMode}</u> (Off/DTP/DTF)`, action: () => cycleTraceOverlayMode() },
              { label: 'Site Master 331', sub: 'Line Sweep →', action: () => switchAppMode('CAA') }
            ];
            break;

          case 'FREQ':
            title = state.pimSubMode === 'DTP' ? 'Distance' : 'Freq';
            if (state.pimSubMode === 'DTP') {
              buttons = [
                { label: 'Stop Distance', sub: `${state.maxDistanceM.toFixed(1)} m`, action: () => openNumericPrompt('Stop Distance (10–150 m)', state.maxDistanceM, 10, 150, v => { state.maxDistanceM = v; generateDtpProfile(); }) },
                { label: 'Cable Type', sub: state.cableType, action: () => cycleCableType() },
                { label: 'Prop Velocity', sub: `vp = ${CABLE_DB[state.cableType].vp.toFixed(3)}`, action: () => cycleCableType() },
                { label: 'vp = 1.000 (Aire)', sub: 'PIM Externo', action: () => { state.cableType = 'AIRE'; generateDtpProfile(); } },
                { label: 'vp = 0.880 (LDF4)', sub: 'Feeder 1/2"', action: () => { state.cableType = 'LDF4-50A'; generateDtpProfile(); } },
                { label: 'Guardar Traza', sub: 'Save DTP Ref', action: () => saveDtpReferenceTrace() },
                { label: 'Trace Overlay', sub: `<u>${state.traceOverlayMode}</u>`, action: () => cycleTraceOverlayMode() },
                { label: 'DTP Aid', sub: 'Wizard', action: () => openDtpAidModal() }
              ];
            } else {
              buttons = [
                { label: 'Carrier F1', sub: `${state.f1.toFixed(1)} MHz`, action: () => openNumericPrompt('Carrier F1 (925.0–937.5 MHz)', state.f1, 925.0, 937.5, v => { state.f1 = v; }) },
                { label: 'Carrier F2', sub: `${state.f2.toFixed(1)} MHz`, action: () => openNumericPrompt('Carrier F2 (951.5–960.0 MHz)', state.f2, 951.5, 960.0, v => { state.f2 = v; }) },
                { label: 'Intermod Order', sub: `<u>${state.imdOrder}${state.imdOrder === 3 ? 'rd' : 'th'}</u> (3/5/7)`, action: () => { state.imdOrder = state.imdOrder === 3 ? 5 : (state.imdOrder === 5 ? 7 : 3); } },
                { label: `IM${state.imdOrder} Freq`, sub: `${computeImFrequency().toFixed(1)} MHz`, action: () => {} },
                { label: 'Rx Band', sub: '880–915 MHz', action: () => {} },
                { label: 'Option', sub: '0900 E-GSM', action: () => {} },
                { label: 'Preset E-GSM', sub: '935 / 960 MHz', action: () => { state.f1 = 935.0; state.f2 = 960.0; state.imdOrder = 3; } },
                { label: 'Back', sub: 'Measurements', action: () => selectMainMenu('MEAS') }
              ];
            }
            break;

          case 'AMP':
            title = 'Amplitude';
            buttons = [
              { label: 'Ref Level', sub: `${state.refLevelDbm.toFixed(0)} dBm`, action: () => openNumericPrompt('Ref Level (-110 to -50 dBm)', state.refLevelDbm, -110, -50, v => { state.refLevelDbm = v; }) },
              { label: 'Scale', sub: `${state.scaleDbPerDiv.toFixed(0)} dB/div`, action: () => { state.scaleDbPerDiv = state.scaleDbPerDiv === 8 ? 10 : 8; } },
              { label: 'Units', sub: state.units === 'dBm' ? '<u>dBm</u> / dBc' : 'dBm / <u>dBc</u>', action: () => { state.units = state.units === 'dBm' ? 'dBc' : 'dBm'; } },
              { label: 'Limit Line', sub: state.limitOn ? '<u>On</u> / Off' : 'On / <u>Off</u>', action: () => { state.limitOn = !state.limitOn; } },
              { label: 'Limit Level', sub: `${state.limitLineDbm.toFixed(0)} dBm`, action: () => openNumericPrompt('Limit Line (-130 to -70 dBm)', state.limitLineDbm, -130, -70, v => { state.limitLineDbm = v; }) },
              { label: 'Limit -100 dBm', sub: '-143 dBc', action: () => { state.limitLineDbm = -100.0; state.limitOn = true; } },
              { label: 'Limit Alarm', sub: state.limitAlarm ? '<u>On</u> / Off' : 'On / <u>Off</u>', action: () => { state.limitAlarm = !state.limitAlarm; } },
              { label: 'Back', sub: 'Measurements', action: () => selectMainMenu('MEAS') }
            ];
            break;

          case 'SETUP':
            title = 'Setup';
            buttons = [
              { label: 'Output Power', sub: `${state.outputPowerDbm.toFixed(1)} dBm`, action: () => openNumericPrompt('Power (20.0–46.0 dBm)', state.outputPowerDbm, 20.0, 46.0, v => { state.outputPowerDbm = v; }) },
              { label: '20 W (43 dBm)', sub: 'Macro Std', action: () => { state.outputPowerDbm = 43.0; } },
              { label: '40 W (46 dBm)', sub: 'High Power', action: () => { state.outputPowerDbm = 46.0; } },
              { label: 'Test Duration', sub: `${state.testDuration} s`, action: () => openNumericPrompt('Test Duration (1–1200 s)', state.testDuration, 1, 1200, v => { state.testDuration = Math.max(1, Math.round(v)); }) },
              { label: 'Calibrate PIM', sub: '1-Port Wizard', action: () => openCalibrationModal() },
              { label: 'Calibration', sub: state.calibrated ? '<u>On</u> / Off' : 'On / <u>Off</u>', action: () => {
                if (state.calibrated) { state.calibrated = false; return; }
                if (!state.calCoefficientsValid) {
                  showToast(state.calExpiry ? 'La calibración ha caducado: ejecuta de nuevo el asistente (Shift + Cal).' : 'No hay calibración válida guardada: ejecuta el asistente (Shift + Cal).', { kind: 'warn', title: 'No se puede activar' });
                  return;
                }
                state.calibrated = true;
              } },
              { label: 'Trace Mode', sub: state.traceMode === 'FAST' ? '<u>Fast</u> / Low Noise' : 'Fast / <u>Low Noise</u>', action: () => { state.traceMode = state.traceMode === 'FAST' ? 'LOW_NOISE' : 'FAST'; state.lowNoiseBuffer = []; } },
              { label: 'Back', sub: 'Measurements', action: () => selectMainMenu('MEAS') }
            ];
            break;

          case 'MARKER':
            title = 'Marker';
            buttons = [
              { label: 'Select Marker', sub: `M${state.selectedMarkerIdx + 1}`, action: () => { state.selectedMarkerIdx = (state.selectedMarkerIdx + 1) % 3; state.markers[state.selectedMarkerIdx].active = true; } },
              { label: 'Marker On/Off', sub: state.markers[state.selectedMarkerIdx].active ? '<u>On</u> / Off' : 'On / <u>Off</u>', action: () => { state.markers[state.selectedMarkerIdx].active = !state.markers[state.selectedMarkerIdx].active; } },
              { label: 'Marker to Peak', sub: 'Max Search', action: () => moveMarkerToPeak() },
              { label: 'Delta (M2-M1)', sub: state.deltaMode ? '<u>On</u> / Off' : 'On / <u>Off</u>', action: () => { state.deltaMode = !state.deltaMode; if (state.deltaMode) { state.markers[0].active = true; state.markers[1].active = true; } } },
              { label: 'M1 @ 23.5 m', sub: 'Jumper Sup.', action: () => setMarkerToDistance(0, 23.5) },
              { label: 'M1 @ 25.0 m', sub: 'Radomo Ant.', action: () => setMarkerToDistance(0, 25.0) },
              { label: 'All Off', sub: 'Clear', action: () => { state.markers.forEach(m => m.active = false); state.deltaMode = false; } },
              { label: 'Back', sub: 'Measurements', action: () => selectMainMenu('MEAS') }
            ];
            break;
        }
      }

      titleEl.textContent = title;
      const html = buttons.map((b, idx) => `
        <button onclick="triggerSubmenuAction(${idx})" class="anritsu-softkey-right ${b.isMeasureBtn && state.isMeasuring ? 'active-measure' : ''}">
          <span>${b.label}</span>
          ${b.sub ? `<span class="text-[8.5px] font-normal opacity-90">${b.sub}</span>` : ''}
        </button>
      `).join('');
      if (container._lastHtml !== html) {
        container.innerHTML = html;
        container._lastHtml = html;
      }

      window._currentSubmenuActions = buttons.map(b => b.action);
    }

    function triggerSubmenuAction(idx) {
      playTone(1350, 0.04);
      if (window._currentSubmenuActions && window._currentSubmenuActions[idx]) {
        window._currentSubmenuActions[idx]();
        evaluateTrainingProgress();
        updateAllUI();
      }
    }

