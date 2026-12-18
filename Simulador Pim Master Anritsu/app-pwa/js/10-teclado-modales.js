    // =========================================================================
    // 10. TECLADO FÍSICO Y MODALES PANTALLA TÁCTIL
    // =========================================================================
    function toggleInstrumentPower() {
      const overlay = document.getElementById('powerOverlay');
      const bootContent = document.getElementById('bootContent');
      const offContent = document.getElementById('offContent');
      const pwrLed = document.getElementById('pwrLed');

      if (state.poweredOn) {
        state.poweredOn = false;
        state.isMeasuring = false;
        pwrLed.className = 'led-dot';
        overlay.classList.remove('hidden');
        bootContent.classList.add('hidden');
        offContent.classList.remove('hidden');
        updatePassFailAndWarnings();
      } else {
        overlay.classList.remove('hidden');
        offContent.classList.add('hidden');
        bootContent.classList.remove('hidden');
        const bar = document.getElementById('bootProgressBar');
        bar.style.width = '20%';
        setTimeout(() => { bar.style.width = '75%'; }, 400);
        setTimeout(() => {
          state.poweredOn = true;
          pwrLed.className = 'led-dot led-green-on';
          overlay.classList.add('hidden');
          playTone(1500, 0.08);
          updateAllUI();
        }, 900);
      }
    }

    function toggleShiftKey() {
      playTone(1100, 0.03);
      state.shiftActive = !state.shiftActive;
      const btn = document.getElementById('hwShiftBtn');
      btn.classList.toggle('ring-2', state.shiftActive);
      btn.classList.toggle('ring-yellow-300', state.shiftActive);
    }

    function handleEscKey() {
      playTone(1000, 0.04);
      closeTouchscreenModal();
      state.shiftActive = false;
      document.getElementById('hwShiftBtn').classList.remove('ring-2', 'ring-yellow-300');
    }

    function handleDpad(dir) {
      if (!state.poweredOn) return;
      playTone(1250, 0.03);
      if (dir === 'ENTER') {
        if (state.vnaCalWizardOpen) return vnaCalEnter();
        if (state.calWizardStep > 0) return advanceCalibrationStep();
        if (window._activeNumericConfirm) return window._activeNumericConfirm();
        return;
      }
      const m = state.markers[state.selectedMarkerIdx];
      if (dir === 'LEFT') { m.active = true; m.xNorm = Math.max(0, m.xNorm - 0.02); }
      if (dir === 'RIGHT') { m.active = true; m.xNorm = Math.min(1, m.xNorm + 0.02); }
      if (dir === 'UP') state.refLevelDbm = Math.min(-50, state.refLevelDbm + 5);
      if (dir === 'DOWN') state.refLevelDbm = Math.max(-110, state.refLevelDbm - 5);
      evaluateTrainingProgress();
      updateAllUI();
    }

    function handleNumKey(digit, shiftFunc) {
      if (!state.poweredOn) return;
      playTone(1300, 0.03);
      const numInput = document.getElementById('modalNumericInput');
      if (numInput) {
        if (digit === '+/-') numInput.value = numInput.value.startsWith('-') ? numInput.value.slice(1) : '-' + numInput.value;
        else numInput.value += digit;
        return;
      }

      if (state.shiftActive) {
        state.shiftActive = false;
        document.getElementById('hwShiftBtn').classList.remove('ring-2', 'ring-yellow-300');
        if (shiftFunc === 'Preset') { state.f1 = 935.0; state.f2 = 960.0; state.outputPowerDbm = 43.0; }
        // Shift → Cal: en Site Master abre la calibración OSL del VNA RF OUT; en PIM Analyzer, la calibración PIM
        if (shiftFunc === 'Cal') (state.appMode === 'CAA' ? openVnaCalibrationModal() : openCalibrationModal());
        if (shiftFunc === 'Sweep') setPimSubMode('SWEPT');
        if (shiftFunc === 'Meas') selectMainMenu('MEAS');
        if (shiftFunc === 'Trace') cycleTraceOverlayMode();
        if (shiftFunc === 'Limit') selectMainMenu('AMP');
        if (shiftFunc === 'File') saveCurrentMeasurement();
        if (shiftFunc === 'Mode') openModeSelectorModal();
        evaluateTrainingProgress();
        updateAllUI();
      } else if (shiftFunc === 'Cal' && state.appMode === 'CAA') {
        // En Site Master (Return Loss, VSWR, DTF, Smith Chart) la tecla 2 Cal abre directamente el asistente OSL
        openVnaCalibrationModal();
      }
    }

    function openTouchscreenModal(html) {
      document.getElementById('touchscreenModalContent').innerHTML = html;
      document.getElementById('touchscreenModal').classList.remove('hidden');
    }

    function closeTouchscreenModal() {
      document.getElementById('touchscreenModal').classList.add('hidden');
      state.calWizardStep = 0;
      state.vnaCalWizardOpen = false;
      window._activeNumericConfirm = null;
    }

    function openNumericPrompt(title, currentVal, minVal, maxVal, onConfirm) {
      openTouchscreenModal(`
        <div class="bg-[#004c97] text-white px-3 py-1.5 text-xs font-bold flex justify-between items-center">
          <span>${title}</span>
          <button onclick="closeTouchscreenModal()">✕</button>
        </div>
        <div class="p-3 space-y-2">
          <div class="text-[11px] text-slate-700">Rango permitido: <strong>${minVal}</strong> a <strong>${maxVal}</strong></div>
          <input id="modalNumericInput" type="text" value="${currentVal}" class="w-full bg-white border-2 border-blue-600 rounded px-2 py-1 font-mono text-base font-bold text-slate-900 text-right" />
          <div class="grid grid-cols-4 gap-1 text-xs font-bold">
            ${['7','8','9','⌫','4','5','6','Clr','1','2','3','-','0','.','Enter','Esc'].map(k => `
              <button onclick="modalKeypadPress('${k}')" class="py-1.5 rounded border border-slate-400 ${k === 'Enter' ? 'bg-emerald-600 text-white' : 'bg-slate-100 hover:bg-white text-slate-900'}">
                ${k}
              </button>
            `).join('')}
          </div>
        </div>
      `);
      window._activeNumericConfirm = () => {
        const raw = parseFloat(document.getElementById('modalNumericInput').value);
        if (!isNaN(raw)) onConfirm(Math.max(minVal, Math.min(maxVal, raw)));
        closeTouchscreenModal();
        evaluateTrainingProgress();
        updateAllUI();
      };
    }

    function modalKeypadPress(key) {
      const inp = document.getElementById('modalNumericInput');
      if (!inp) return;
      if (key === 'Esc') return closeTouchscreenModal();
      if (key === 'Enter') return window._activeNumericConfirm && window._activeNumericConfirm();
      if (key === 'Clr') { inp.value = ''; return; }
      if (key === '⌫') { inp.value = inp.value.slice(0, -1); return; }
      if (key === '-') { inp.value = inp.value.startsWith('-') ? inp.value.slice(1) : '-' + inp.value; return; }
      inp.value += key;
    }

    function openModeSelectorModal() {
      openTouchscreenModal(`
        <div class="bg-[#004c97] text-white px-3 py-1.5 text-xs font-bold flex justify-between items-center">
          <span>Mode Selector — Anritsu MW82119B</span>
          <button onclick="closeTouchscreenModal()">✕</button>
        </div>
        <div class="p-3 grid grid-cols-2 gap-2.5">
          <button onclick="switchAppMode('PIM'); closeTouchscreenModal();" class="p-3 rounded-lg border-2 ${state.appMode === 'PIM' ? 'border-blue-600 bg-blue-50' : 'border-slate-400 bg-white'} flex flex-col items-center text-center hover:bg-blue-50">
            <span class="text-2xl mb-1">📊</span>
            <span class="text-xs font-extrabold text-slate-900">PIM Analyzer</span>
            <span class="text-[10px] text-slate-600">Option 0900 E-GSM 900</span>
          </button>
          <button onclick="switchAppMode('CAA'); closeTouchscreenModal();" class="p-3 rounded-lg border-2 ${state.appMode === 'CAA' ? 'border-blue-600 bg-blue-50' : 'border-slate-400 bg-white'} flex flex-col items-center text-center hover:bg-blue-50">
            <span class="text-2xl mb-1">📈</span>
            <span class="text-xs font-extrabold text-slate-900">Site Master</span>
            <span class="text-[10px] text-slate-600">Option 331 Line Sweep</span>
          </button>
          <button onclick="openCalibrationModal()" class="col-span-2 p-2 rounded-lg border border-slate-400 bg-white hover:bg-slate-100 text-xs font-bold text-slate-800">
            🎯 Start 1-Port PIM Calibration
          </button>
          <button onclick="openVnaCalibrationModal()" class="col-span-2 p-2 rounded-lg border border-slate-400 bg-white hover:bg-slate-100 text-xs font-bold text-slate-800">
            🎯 Start 1-Port OSL Calibration (Site Master, VNA RF OUT)
          </button>
        </div>
      `);
    }

    function openDtpAidModal() {
      openTouchscreenModal(`
        <div class="bg-[#004c97] text-white px-3 py-1.5 text-xs font-bold flex justify-between items-center">
          <span>DTP Parameters — Distance-to-PIM™ Aid</span>
          <button onclick="closeTouchscreenModal()">✕</button>
        </div>
        <div class="p-3 space-y-2 text-xs">
          <div class="flex items-center justify-between">
            <span class="font-bold">Cable / Medio:</span>
            <select onchange="state.cableType = this.value; generateDtpProfile(); evaluateTrainingProgress(); updateAllUI();" class="bg-white border border-slate-500 rounded px-2 py-1 font-mono">
              ${Object.keys(CABLE_DB).map(c => `<option value="${c}" ${state.cableType === c ? 'selected' : ''}>${CABLE_DB[c].name} (vp=${CABLE_DB[c].vp.toFixed(3)})</option>`).join('')}
            </select>
          </div>
          <div class="flex items-center justify-between">
            <span class="font-bold">Stop Distance (m):</span>
            <input type="number" value="${state.maxDistanceM}" min="10" max="150" onchange="state.maxDistanceM = Number(this.value) || 35; generateDtpProfile(); updateAllUI();" class="w-24 bg-white border border-slate-500 rounded px-2 py-1 font-mono text-right" />
          </div>
          <div class="text-right pt-1">
            <button onclick="setPimSubMode('DTP'); closeTouchscreenModal();" class="px-4 py-1.5 bg-blue-600 text-white rounded font-bold">Continue</button>
          </div>
        </div>
      `);
    }

