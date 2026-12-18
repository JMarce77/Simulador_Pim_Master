    // =========================================================================
    // 4. CONTROL DE MEDICIÓN EN TIEMPO REAL
    // =========================================================================
    function toggleMeasurement() {
      if (!state.poweredOn) return;
      playTone(1400, 0.05);

      if (state.isMeasuring) {
        state.isMeasuring = false;
        updateAllUI();
        return;
      }

      // Protección Alta Reflexión si puerto está en OPEN
      if (state.appMode === 'PIM' && state.pimSubMode !== 'NOISE' && state.portAttachment === 'OPEN') {
        state.warningMessage = 'Warning! High Reflection (Open Port, RL > -6 dB) — RF Output Aborted';
        playTone(440, 0.3, 'sawtooth', 0.1);
        updateAllUI();
        return;
      }

      const imFreq = computeImFrequency();
      if (state.appMode === 'PIM' && state.pimSubMode !== 'NOISE' && !isImInRxBand(imFreq)) {
        state.warningMessage = `Warning! IM${state.imdOrder} (${imFreq} MHz) is outside Rx Band (880–915 MHz)`;
      } else if (state.appMode === 'PIM' && state.pimSubMode !== 'NOISE' && !state.calibrated) {
        state.warningMessage = state.calExpiry
          ? `Calibration Expired (${state.calExpiry === 'TIME' ? '> 12 h' : 'ΔT > ±20 °C'}) — recalibrate (Shift + Cal) before certifying`
          : 'Calibration Off — run 1-Port PIM Calibration (Shift + Cal) before certifying';
      } else if (state.appMode === 'CAA' && !state.vnaCalOn) {
        state.warningMessage = 'CAL OFF — errores sistemáticos del puerto sin corregir: calibra OSL (Shift + Cal)';
      } else {
        state.warningMessage = '';
      }

      state.isMeasuring = true;
      state.hasMeasured = false;
      state.lowNoiseBuffer = [];
      state.tapsDuringRun = 0;
      state.flexDuringRun = 0;
      state.elapsedTime = 0;
      state.timeHistory = [];
      state.peakPimDbm = -140.0;

      if (state.pimSubMode === 'SWEPT') generateSweptTraces();
      if (state.pimSubMode === 'DTP') generateDtpProfile();
      if (state.pimSubMode === 'NOISE') generateNoiseFloorSpectrum();
      if (state.appMode === 'CAA') generateCaaData();

      evaluateTrainingProgress();
      updateAllUI();
    }

    setInterval(() => {
      const now = new Date();
      const clockEl = document.getElementById('topClock');
      if (clockEl) {
        clockEl.textContent = now.toLocaleDateString('en-US') + ' ' + now.toLocaleTimeString('en-US', { hour12: true }).toLowerCase();
      }

      if (!state.poweredOn) return;

      if (state.tapSpikeEnergy > 0.005) {
        state.tapSpikeEnergy *= 0.85;
      } else {
        state.tapSpikeEnergy = 0;
      }
      if (state.flexSpikeEnergy > 0.005) {
        state.flexSpikeEnergy *= 0.93;
      } else {
        state.flexSpikeEnergy = 0;
      }

      const targetTemp = (state.isMeasuring && state.pimSubMode !== 'NOISE' ? 43.8 : 40.5) + state.ambientOffset;
      state.currentTemp += (targetTemp - state.currentTemp) * (state.ambientOffset > 0 ? 0.05 : 0.02);
      checkCalibrationValidity();

      if (state.isMeasuring) {
        const siguiente = Math.round((state.elapsedTime + 0.12) * 100) / 100;
        state.elapsedTime = state.appMode === 'PIM' ? Math.min(siguiente, state.testDuration) : siguiente;

        if (state.appMode === 'PIM') {
          if (state.pimSubMode === 'TIME') {
            const sample = simulateInstantPimDbm(computeImFrequency(), state.elapsedTime);
            let val = sample;
            let reportPoint = true;
            if (state.traceMode === 'LOW_NOISE') {
              // Low Noise: 5 muestras por punto, promediadas en potencia → menos variación pico a pico, ~1.6 puntos/s
              state.lowNoiseBuffer.push(Math.pow(10, sample / 10));
              if (state.lowNoiseBuffer.length < 5) {
                reportPoint = false;
              } else {
                const meanMw = state.lowNoiseBuffer.reduce((a, b) => a + b, 0) / state.lowNoiseBuffer.length;
                state.lowNoiseBuffer = [];
                val = 10 * Math.log10(meanMw);
              }
            }
            if (reportPoint) {
              state.instPimDbm = val;
              if (val > state.peakPimDbm) {
                state.peakPimDbm = val;
                if (state.limitOn && state.limitAlarm && val > state.limitLineDbm) {
                  playTone(880, 0.04, 'square', 0.035);
                }
              }
              state.timeHistory.push({
                t: state.elapsedTime,
                instDbm: state.instPimDbm,
                peakDbm: state.peakPimDbm
              });
              if (state.timeHistory.length > 12000) state.timeHistory.shift();
            }
          } else if (state.pimSubMode === 'SWEPT') {
            generateSweptTraces();
            const all = [...state.sweptData.f1Fixed, ...state.sweptData.f2Fixed];
            const maxPt = all.reduce((a, p) => p.dbm > a.dbm ? p : a, { dbm: -140 });
            state.instPimDbm = maxPt.dbm;
            if (maxPt.dbm > state.peakPimDbm) state.peakPimDbm = maxPt.dbm;
          } else if (state.pimSubMode === 'DTP') {
            generateDtpProfile();
            const maxPt = state.dtpData.reduce((a, p) => p.dbm > a.dbm ? p : a, { dbm: -140 });
            state.instPimDbm = maxPt.dbm;
            if (maxPt.dbm > state.peakPimDbm) state.peakPimDbm = maxPt.dbm;
          } else if (state.pimSubMode === 'NOISE') {
            generateNoiseFloorSpectrum();
            const maxPt = state.noiseData.reduce((a, p) => p.dbm > a.dbm ? p : a, { dbm: -140 });
            state.instPimDbm = maxPt.dbm;
            if (maxPt.dbm > state.peakPimDbm) state.peakPimDbm = maxPt.dbm;
          }
        } else if (state.appMode === 'CAA') {
          generateCaaData();
        }

        // Solo una muestra publicada habilita los resultados. Evaluar antes de apagar RF.
        state.hasMeasured = state.appMode === 'CAA' ? state.caaData.length > 0 :
          state.pimSubMode !== 'TIME' || state.timeHistory.length > 0;
        evaluateTrainingProgress();
        if (state.appMode === 'PIM' && state.elapsedTime >= state.testDuration) {
          state.elapsedTime = state.testDuration;
          state.isMeasuring = false;   // Test vuelve a "Off" al completar Setup > Test Duration
          playTone(1550, 0.1);
        }

        updateAllUI();
      }
    }, 120);

