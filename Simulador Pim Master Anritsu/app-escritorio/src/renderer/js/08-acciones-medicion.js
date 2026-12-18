    // =========================================================================
    // 8. ACCIONES ESPECÍFICAS DE MEDICIÓN, OVERLAY Y CALIBRACIÓN
    // =========================================================================
    function resetMeasurementResults() {
      state.hasMeasured = false;
      state.elapsedTime = 0;
      state.timeHistory = [];
      state.peakPimDbm = -140.0;
      state.instPimDbm = -140.0;
    }

    function setPimSubMode(sub) {
      if (state.appMode !== 'PIM' || state.pimSubMode !== sub) resetMeasurementResults();
      state.appMode = 'PIM';
      state.pimSubMode = sub;
      state.isMeasuring = false;
      state.warningMessage = '';
      if (sub === 'SWEPT') generateSweptTraces();
      if (sub === 'DTP') {
        generateDtpProfile();
        moveMarkerToPeak();
      }
      if (sub === 'NOISE') generateNoiseFloorSpectrum();
      evaluateTrainingProgress();
      updateAllUI();
    }

    function setCaaSubMode(sub) {
      if (state.appMode !== 'CAA' || state.caaSubMode !== sub) resetMeasurementResults();
      state.appMode = 'CAA';
      state.caaSubMode = sub;
      generateCaaData();
      evaluateTrainingProgress();
      updateAllUI();
    }

    function switchAppMode(mode) {
      if (state.appMode !== mode) resetMeasurementResults();
      state.appMode = mode;
      state.isMeasuring = false;
      if (mode === 'CAA') generateCaaData();
      evaluateTrainingProgress();
      updateAllUI();
    }

    function cycleCableType() {
      const keys = Object.keys(CABLE_DB);
      state.cableType = keys[(keys.indexOf(state.cableType) + 1) % keys.length];
      if (state.pimSubMode === 'DTP') generateDtpProfile();
      if (state.appMode === 'CAA') generateCaaData();
    }

    function saveDtfMapForOverlay() {
      state.savedDtfTrace = generateCaaDataFor('DTF');
      playTone(1600, 0.08);
      evaluateTrainingProgress();
      updateAllUI();
    }

    function saveDtpReferenceTrace() {
      if (!state.dtpData.length) generateDtpProfile();
      state.savedDtpTrace = JSON.parse(JSON.stringify(state.dtpData));
      state.savedDtpCable = state.cableType;
      state.traceOverlayMode = 'DTP';
      playTone(1600, 0.08);
      evaluateTrainingProgress();
      updateAllUI();
    }

    function cycleTraceOverlayMode() {
      const modes = ['OFF', 'DTP', 'DTF'];
      const next = modes[(modes.indexOf(state.traceOverlayMode) + 1) % modes.length];
      if (next === 'DTP' && !state.savedDtpTrace && state.dtpData.length) {
        state.savedDtpTrace = JSON.parse(JSON.stringify(state.dtpData));
        state.savedDtpCable = state.cableType;
      }
      if (next === 'DTF' && !state.savedDtfTrace) {
        state.savedDtfTrace = generateCaaDataFor('DTF');
      }
      state.traceOverlayMode = next;
      evaluateTrainingProgress();
      updateAllUI();
    }

    function moveMarkerToPeak() {
      const m = state.markers[state.selectedMarkerIdx];
      m.active = true;
      let series = null, val = null;
      if (state.appMode === 'CAA') { series = state.caaData; val = p => (state.caaSubMode === 'VSWR' ? p.vswr : p.rl); }
      else if (state.pimSubMode === 'DTP') { series = state.dtpData; val = p => p.dbm; }
      else if (state.pimSubMode === 'NOISE') { series = state.noiseData; val = p => p.dbm; }
      else if (state.pimSubMode === 'SWEPT') { series = state.sweptData.f2Fixed; val = p => p.dbm; }
      else if (state.pimSubMode === 'TIME') { series = state.timeHistory; val = p => p.instDbm; }
      if (!series || series.length < 2) return;
      let maxIdx = 0;
      series.forEach((p, i) => { if (val(p) > val(series[maxIdx])) maxIdx = i; });
      m.xNorm = (state.appMode === 'PIM' && state.pimSubMode === 'TIME')
        ? Math.min(1, series[maxIdx].t / state.testDuration)
        : maxIdx / (series.length - 1);
    }

    // ¿Hay algún marcador activo situado a 'target' (unidades del eje X actual) con tolerancia 'tol'?
    function anyMarkerNear(target, tol) {
      return state.markers.some(m => {
        if (!m.active) return false;
        const info = getMarkerCoordinatesAndValue(m);
        return info && Math.abs(info.xVal - target) <= tol;
      });
    }

    function setMarkerToDistance(mIdx, distM) {
      const m = state.markers[mIdx];
      m.active = true;
      m.xNorm = Math.max(0, Math.min(1, distM / state.maxDistanceM));
    }

