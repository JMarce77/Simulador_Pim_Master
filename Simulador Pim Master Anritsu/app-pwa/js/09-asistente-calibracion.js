    // =========================================================================
    // 9. ASISTENTE DE CALIBRACIÓN 1-PUERTO (PASO A PASO REAL)
    // =========================================================================
    function openCalibrationModal() {
      if (state.isMeasuring) state.isMeasuring = false; // el asistente detiene la RF antes de cambiar accesorios
      state.calWizardStep = 1;
      renderCalibrationStepModal();
      evaluateTrainingProgress();
    }

    function renderCalibrationStepModal() {
      const step = state.calWizardStep;
      let bodyHtml = '';

      if (step === 1) {
        bodyHtml = `
          <div class="text-xs font-bold text-slate-900">Paso 1 de 3: Estándar PIM + Carga de Bajo PIM</div>
          <p class="text-[11px] text-slate-700 leading-snug">
            En el banco inferior (<strong>Conexión Física en Puerto 7/16 DIN</strong>), selecciona <strong>"Estándar PIM + Carga"</strong> (PN: 1091-403-R @ 25 N·m) y luego pulsa <strong>Enter</strong>.
          </p>
          ${calImgHtml(['std', 'load', 'stdLoadOnPort'])}
          <div class="text-[11px] font-mono px-2 py-1 rounded ${state.portAttachment === 'STD_LOAD' ? 'bg-emerald-200 text-emerald-900 font-bold' : 'bg-amber-200 text-amber-900'}">
            Estado Puerto: ${state.portAttachment === 'STD_LOAD' ? '✓ Estándar PIM + Carga Conectado' : '⚠️ Conecta Estándar PIM + Carga'}
          </div>
          <div class="flex justify-end gap-2 pt-1">
            <button onclick="closeTouchscreenModal()" class="px-3 py-1 bg-slate-400 text-white rounded text-xs font-bold">Esc</button>
            <button onclick="advanceCalibrationStep()" class="px-3 py-1 bg-blue-700 text-white rounded text-xs font-bold">Enter →</button>
          </div>
        `;
      } else if (step === 2) {
        bodyHtml = `
          <div class="text-xs font-bold text-slate-900">Paso 2 de 3: Solo Carga de Bajo PIM (2000-1749-R)</div>
          <p class="text-[11px] text-slate-700 leading-snug">
            Retira el Estándar PIM y selecciona <strong>"Solo Carga Bajo PIM"</strong> en el puerto 7/16 DIN (≤ −160 dBc con 2 × 20 W ≈ −117 dBm). Pulsa <strong>Enter</strong>.
          </p>
          ${calImgHtml(['load'])}
          <div class="text-[11px] font-mono px-2 py-1 rounded ${state.portAttachment === 'LOW_PIM_LOAD' ? 'bg-emerald-200 text-emerald-900 font-bold' : 'bg-amber-200 text-amber-900'}">
            Estado Puerto: ${state.portAttachment === 'LOW_PIM_LOAD' ? '✓ Solo Carga Bajo PIM Conectada' : '⚠️ Conecta Solo Carga Bajo PIM'}
          </div>
          <div class="flex justify-end gap-2 pt-1">
            <button onclick="closeTouchscreenModal()" class="px-3 py-1 bg-slate-400 text-white rounded text-xs font-bold">Esc</button>
            <button onclick="advanceCalibrationStep()" class="px-3 py-1 bg-blue-700 text-white rounded text-xs font-bold">Enter →</button>
          </div>
        `;
      } else if (step === 3) {
        bodyHtml = `
          <div class="text-xs font-bold text-slate-900">Paso 3 de 3: Circuito Abierto (Open Port)</div>
          <p class="text-[11px] text-slate-700 leading-snug">
            Retira la Carga de Bajo PIM seleccionando <strong>"Puerto Abierto (Open)"</strong> sin tocar el conector y pulsa <strong>Enter</strong> para finalizar.
          </p>
          ${calImgHtml(['port'])}
          <div class="text-[11px] font-mono px-2 py-1 rounded ${state.portAttachment === 'OPEN' ? 'bg-emerald-200 text-emerald-900 font-bold' : 'bg-amber-200 text-amber-900'}">
            Estado Puerto: ${state.portAttachment === 'OPEN' ? '✓ Puerto Abierto (Open)' : '⚠️ Selecciona Puerto Abierto (Open)'}
          </div>
          <div class="flex justify-end gap-2 pt-1">
            <button onclick="closeTouchscreenModal()" class="px-3 py-1 bg-slate-400 text-white rounded text-xs font-bold">Esc</button>
            <button onclick="advanceCalibrationStep()" class="px-3 py-1 bg-emerald-700 text-white rounded text-xs font-bold">Enter (Finalizar) ✓</button>
          </div>
        `;
      }

      openTouchscreenModal(`
        <div class="bg-[#008542] text-white px-3 py-1.5 text-xs font-bold flex justify-between items-center">
          <span>1-Port PIM Calibration Wizard (Option 0900)</span>
          <button onclick="closeTouchscreenModal()">✕</button>
        </div>
        <div class="p-3 space-y-2.5">${bodyHtml}</div>
      `);
    }

    function advanceCalibrationStep() {
      if (state.calWizardStep === 1) {
        if (state.portAttachment !== 'STD_LOAD') {
          playTone(400, 0.2, 'sawtooth');
          renderCalibrationStepModal();
          return;
        }
        playTone(1300, 0.08);
        state.calWizardStep = 2;
        evaluateTrainingProgress();
        renderCalibrationStepModal();
      } else if (state.calWizardStep === 2) {
        if (state.portAttachment !== 'LOW_PIM_LOAD') {
          playTone(400, 0.2, 'sawtooth');
          renderCalibrationStepModal();
          return;
        }
        playTone(1400, 0.08);
        state.calWizardStep = 3;
        evaluateTrainingProgress();
        renderCalibrationStepModal();
      } else if (state.calWizardStep === 3) {
        if (state.portAttachment !== 'OPEN') {
          playTone(400, 0.2, 'sawtooth');
          renderCalibrationStepModal();
          return;
        }
        markCalibrationDone();
        state.calWizardStep = 0;
        playTone(1650, 0.14);
        closeTouchscreenModal();
        evaluateTrainingProgress();
        updateAllUI();
      }
    }

    // =========================================================================
    // 9B. ASISTENTE DE CALIBRACIÓN OSL 1-PUERTO DEL SITE MASTER (VNA RF OUT, OPT. 331)
    //     Cable & Antenna Analyzer Measurement Guide (10580-00241), 3-6: Freq/Dist → Shift + Cal (2) → Start Cal →
    //     Open (Enter) → Short (Enter) → Load (Enter) → Cal Status «ON, Standard». Kits Anritsu OSLN50A-8 / OSLNF50A-8.
    // =========================================================================
    const VNA_STD_ORDER = ['OPEN', 'SHORT', 'LOAD'];
    const VNA_STD_INFO = {
      OPEN: { icon: '🟢', label: 'Open', expected: '0 dB RL • Γ ≈ 1∠0° (ligero giro capacitivo por el offset del conector)' },
      SHORT: { icon: '🔴', label: 'Short', expected: '0 dB RL • Γ ≈ 1∠180°' },
      LOAD: { icon: '🔵', label: 'Load (50 Ω)', expected: 'RL > 38 dB • centro de la carta de Smith' }
    };

    // El kit elegido no rosca en VNA RF OUT (hembra con hembra)
    function vnaKitBlocked() {
      return !VNA_CAL_KITS[state.vnaKit].matesRfOut;
    }

    function vnaKitBlockedText() {
      return vnaKitBlockedTextFor(state.vnaKit);
    }

    function vnaKitBlockedTextFor(kitId) {
      const kit = VNA_CAL_KITS[kitId];
      return `Error: el ${kit.name} es ${kit.connector} y no rosca en VNA RF OUT Type N (f). Usa el Anritsu OSLN50A-8 (N macho) o calibra al final de un cable de extensión con N macho.`;
    }

    function vnaAttachmentLabel() {
      if (state.vnaAttachment === 'SUT') return 'Cable / Línea (SUT VNA)';
      return `${VNA_CAL_KITS[state.vnaKit].name} [${state.vnaAttachment}]`;
    }

    // Cambia el barrido del Site Master (2 MHz – 3 GHz). Cal Type «Standard»: deja de valer si cambia la frecuencia
    function setCaaFrequencyRange(startMhz, stopMhz) {
      const start = Math.max(VNA_SPEC_MIN_MHZ, Math.min(VNA_SPEC_MAX_MHZ - 1, startMhz));
      const stop = Math.max(start + 1, Math.min(VNA_SPEC_MAX_MHZ, stopMhz));
      state.caaStartMhz = start;
      state.caaStopMhz = stop;
      if (state.vnaCalOn && (start < state.vnaCalRange.start - 0.01 || stop > state.vnaCalRange.stop + 0.01)) {
        state.vnaCalOn = false;
        showToast(`El barrido (${start.toFixed(1)}–${stop.toFixed(1)} MHz) sale del rango calibrado (${state.vnaCalRange.start.toFixed(1)}–${state.vnaCalRange.stop.toFixed(1)} MHz): CAL OFF. Repite la calibración OSL (Shift + Cal).`, { kind: 'warn', title: 'Calibración OSL no válida' });
      }
      if (state.vnaCalWizardOpen) renderVnaCalModal();
      generateCaaData();
    }

    function openVnaCalibrationModal() {
      if (state.isMeasuring) state.isMeasuring = false; // el asistente detiene el barrido antes de cambiar estándares
      if (state.appMode !== 'CAA') switchAppMode('CAA');
      state.calWizardStep = 0;
      state.vnaCalWizardOpen = true;
      state.vnaCalMeasured = { OPEN: false, SHORT: false, LOAD: false };
      state.vnaCalError = vnaKitBlocked() ? vnaKitBlockedText() : '';
      renderVnaCalModal();
      evaluateTrainingProgress();
      updateAllUI();
    }

    function renderVnaCalModal() {
      if (!state.vnaCalWizardOpen) return;
      const kit = VNA_CAL_KITS[state.vnaKit];
      const allDone = VNA_STD_ORDER.every(s => state.vnaCalMeasured[s]);
      const blocked = vnaKitBlocked();
      const next = VNA_STD_ORDER.find(s => !state.vnaCalMeasured[s]);
      const portOk = next && state.vnaAttachment === next;
      const rows = VNA_STD_ORDER.map(std => {
        const done = state.vnaCalMeasured[std];
        const info = VNA_STD_INFO[std];
        return `
          <div class="flex items-center justify-between gap-2 bg-white rounded border border-slate-400 px-2 py-1">
            <div class="min-w-0">
              <div class="text-[11px] font-bold text-slate-900">${info.icon} ${info.label}</div>
              <div class="text-[9.5px] text-slate-600 leading-tight">${info.expected}</div>
            </div>
            <button onclick="measureVnaStandard('${std}')" class="shrink-0 px-2 py-1 rounded text-[10.5px] font-bold ${done ? 'bg-emerald-600 text-white' : 'bg-blue-700 text-white'}">
              ${done ? '✓ Done' : 'Measure ' + info.label.split(' ')[0]}
            </button>
          </div>`;
      }).join('');

      openTouchscreenModal(`
        <div class="bg-[#004c97] text-white px-3 py-1.5 text-xs font-bold flex justify-between items-center">
          <span>Start Cal — OSL, Standard — VNA RF OUT (Opt. 331)</span>
          <button onclick="closeTouchscreenModal()">✕</button>
        </div>
        <div class="p-3 space-y-2">
          <div class="flex items-center justify-between gap-2 text-[11px]">
            <span class="font-bold text-slate-900">Cal Kit:</span>
            <select onchange="setVnaKit(this.value)" class="bg-white border border-slate-500 rounded px-2 py-1 font-mono text-[11px]">
              ${Object.keys(VNA_CAL_KITS).map(k => `<option value="${k}" ${state.vnaKit === k ? 'selected' : ''}>${VNA_CAL_KITS[k].name} — ${VNA_CAL_KITS[k].connector}</option>`).join('')}
            </select>
          </div>
          <div class="text-[10.5px] text-slate-700 leading-snug">
            Barrido <strong>${state.caaStartMhz.toFixed(1)} – ${state.caaStopMhz.toFixed(1)} MHz</strong> • ${kit.desc} ${kit.connector}, ${kit.rangeText}, 50 Ω.
            ${next ? `<strong>Connect ${next} to RF Out</strong> en el banco inferior (<strong>1B</strong>) y pulsa <strong>Enter</strong> (o su <em>Measure</em>).` : ''}
          </div>
          <div class="text-[11px] font-mono px-2 py-1 rounded ${portOk || allDone ? 'bg-emerald-200 text-emerald-900 font-bold' : 'bg-amber-200 text-amber-900'}">
            Puerto VNA: ${portOk || allDone ? '✓ ' : '⚠ '}Conectado: ${vnaAttachmentLabel()}
          </div>
          <div class="space-y-1">${rows}</div>
          ${state.vnaCalError || blocked ? `<div class="text-[10.5px] font-bold px-2 py-1 rounded bg-red-700/95 text-white">${blocked ? vnaKitBlockedText() : state.vnaCalError}</div>` : ''}
          ${allDone ? `<div class="text-[11px] font-bold px-2 py-1 rounded bg-emerald-200 text-emerald-900">✓ Cal Status: ON, Standard (${kit.name}). Conecta el Cable / Línea (SUT VNA) para medir.</div>` : ''}
          <div class="flex justify-end gap-2 pt-1">
            <button onclick="closeTouchscreenModal()" class="px-3 py-1 bg-slate-400 text-white rounded text-xs font-bold">Esc</button>
            <button onclick="vnaCalEnter()" class="px-3 py-1 ${allDone ? 'bg-emerald-700' : 'bg-blue-700'} text-white rounded text-xs font-bold">${allDone ? 'Enter (Finalizar) ✓' : 'Enter →'}</button>
          </div>
        </div>
      `);
    }

    function measureVnaStandard(std) {
      if (!state.vnaCalWizardOpen) return;
      if (vnaKitBlocked()) {
        state.vnaCalError = vnaKitBlockedText();
        state.warningMessage = vnaKitBlockedText();
        playTone(400, 0.25, 'sawtooth');
        renderVnaCalModal();
        updateAllUI();
        return;
      }
      if (state.vnaAttachment !== std) {
        state.vnaCalError = `Error: Conecte el estándar ${std} del ${state.vnaKit} al puerto VNA RF OUT (Type N)`;
        state.warningMessage = state.vnaCalError;
        playTone(400, 0.2, 'sawtooth');
        renderVnaCalModal();
        updateAllUI();
        return;
      }
      state.vnaCalMeasured[std] = true;
      state.vnaCalError = '';
      if (state.warningMessage.startsWith('Error:')) state.warningMessage = '';
      playTone(1300 + VNA_STD_ORDER.indexOf(std) * 100, 0.08);
      if (VNA_STD_ORDER.every(s => state.vnaCalMeasured[s])) {
        state.vnaCalOn = true;
        state.vnaCalKit = state.vnaKit;
        state.vnaCalRange = { start: state.caaStartMhz, stop: state.caaStopMhz };
        if (state.warningMessage.startsWith('CAL OFF')) state.warningMessage = '';
        playTone(1650, 0.14);
        showToast(`Open, Short y Load medidos con el ${VNA_CAL_KITS[state.vnaKit].name}: Cal Status ON, Standard (${state.caaStartMhz.toFixed(1)}–${state.caaStopMhz.toFixed(1)} MHz).`, { kind: 'success', title: '🎯 Calibración OSL completada' });
      }
      generateCaaData();
      evaluateTrainingProgress();
      renderVnaCalModal();
      updateAllUI();
    }

    // Enter: mide el siguiente estándar pendiente (en el orden Open → Short → Load) o cierra al terminar
    function vnaCalEnter() {
      const next = VNA_STD_ORDER.find(s => !state.vnaCalMeasured[s]);
      if (!next) {
        closeTouchscreenModal();
        evaluateTrainingProgress();
        updateAllUI();
        return;
      }
      measureVnaStandard(state.vnaCalMeasured[state.vnaAttachment] === false ? state.vnaAttachment : next);
    }
