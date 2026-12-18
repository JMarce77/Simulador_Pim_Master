    // =========================================================================
    // 11. BANCO DE PRUEBAS DE CAMPO (ACCESORIOS Y ACTUACIONES FÍSICAS)
    // =========================================================================
    // Seguridad RF (Guía Técnica de Campo 1): nunca desconectar coaxiales ni trabajar frente al radomo con RF ON
    const SAFETY_PENALTY = 50;
    function isRfOn() {
      return state.poweredOn && state.isMeasuring && (state.appMode === 'CAA' || state.pimSubMode !== 'NOISE');
    }
    function blockIfRfOn(what) {
      if (!isRfOn()) return false;
      state.safetyViolations++;
      state.score = Math.max(0, state.score - SAFETY_PENALTY);
      updateScoreBadge();
      playTone(300, 0.35, 'sawtooth', 0.1);
      showToast(`${what} con <strong>RF ON</strong>. Detén la medición (Test → Off) antes de desconectar o trabajar frente a la antena. −${SAFETY_PENALTY} pts`, { kind: 'danger', title: '⚠ Violación de seguridad RF', html: true });
      updateAllUI();
      return true;
    }

    function setPortAttachment(att) {
      if (att !== state.portAttachment && blockIfRfOn('Intento de cambiar el accesorio del puerto PIM')) return;
      if (att !== state.portAttachment && state.appMode === 'PIM') resetMeasurementResults();
      state.portAttachment = att;
      state.warningMessage = '';
      const labels = {
        STD_LOAD: 'Estándar PIM + Carga (-80 dBm)',
        LOW_PIM_LOAD: 'Solo Carga Bajo PIM (-127 dBm)',
        OPEN: 'Puerto Abierto (Open)',
        SUT: 'Sistema Radiante (SUT)'
      };
      document.getElementById('chassisPortAttachmentBadge').textContent = labels[att];

      ['STD_LOAD', 'LOW_PIM_LOAD', 'OPEN', 'SUT'].forEach(k => {
        const btn = document.getElementById('att_' + k);
        if (!btn) return;
        btn.className = k === att
          ? 'att-btn px-2 py-1.5 rounded-lg border text-left font-bold transition flex items-center gap-1.5 bg-blue-900/70 border-blue-400 text-white shadow'
          : 'att-btn px-2 py-1.5 rounded-lg border text-left font-semibold transition flex items-center gap-1.5 bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700';
      });

      if (state.calWizardStep > 0) renderCalibrationStepModal();
      if (state.pimSubMode === 'DTP') generateDtpProfile();
      if (state.pimSubMode === 'SWEPT') generateSweptTraces();
      evaluateTrainingProgress();
      updateAllUI();
    }

    // 1B. Puerto VNA RF OUT (Type N hembra, Opt. 331): extremo del kit OSL Anritsu o la línea (SUT VNA).
    // La salida del Site Master es de baja potencia: cambiar el extremo no es una violación de seguridad RF.
    const VNA_ATT_KEYS = ['OPEN', 'SHORT', 'LOAD', 'SUT'];
    function setVnaAttachment(att) {
      if (!VNA_ATT_KEYS.includes(att)) return;
      if (att !== 'SUT' && vnaKitBlocked()) {
        // Hembra con hembra: el estándar no se puede roscar en el puerto
        playTone(400, 0.2, 'sawtooth');
        state.warningMessage = vnaKitBlockedText();
        if (state.vnaCalWizardOpen) { state.vnaCalError = vnaKitBlockedText(); renderVnaCalModal(); }
        showToast(vnaKitBlockedText().replace('Error: ', ''), { kind: 'warn', title: '⚠ Conector incompatible' });
        updateAllUI();
        return;
      }
      if (state.warningMessage === vnaKitBlockedTextFor('OSLNF50A-8')) state.warningMessage = '';
      if (att !== state.vnaAttachment) playTone(1150, 0.05);
      if (att !== state.vnaAttachment && state.appMode === 'CAA') resetMeasurementResults();
      state.vnaAttachment = att;
      // Conectar el estándar pedido resuelve el aviso «Conecte el estándar …»
      if (state.warningMessage.startsWith('Error: Conecte') && state.vnaCalWizardOpen && !state.vnaCalMeasured[att]) state.warningMessage = '';
      if (state.vnaCalWizardOpen && state.vnaCalError.startsWith('Error: Conecte')) state.vnaCalError = '';
      refreshVnaBenchUI();
      if (state.vnaCalWizardOpen) renderVnaCalModal();
      if (state.appMode === 'CAA') generateCaaData();
      evaluateTrainingProgress();
      updateAllUI();
    }

    function setVnaKit(kit) {
      if (!VNA_CAL_KITS[kit]) return;
      state.vnaKit = kit;
      if (vnaKitBlocked()) {
        // El nuevo kit no rosca en el puerto: si había un estándar puesto, se retira y se vuelve a la línea
        if (state.vnaAttachment !== 'SUT') state.vnaAttachment = 'SUT';
        playTone(420, 0.25, 'sawtooth', 0.08);
        showToast(vnaKitBlockedText().replace('Error: ', ''), { kind: 'warn', title: '⚠ Conector incompatible' });
      } else if (state.warningMessage.startsWith('Error: el ')) {
        state.warningMessage = '';
      }
      if (state.vnaCalWizardOpen) {
        // Otro kit = otras definiciones de estándares: el asistente vuelve a empezar
        state.vnaCalMeasured = { OPEN: false, SHORT: false, LOAD: false };
        state.vnaCalError = vnaKitBlocked() ? vnaKitBlockedText() : '';
      }
      refreshVnaBenchUI();
      if (state.vnaCalWizardOpen) renderVnaCalModal();
      if (state.appMode === 'CAA') generateCaaData();
      evaluateTrainingProgress();
      updateAllUI();
    }

    // Indicador del chasis junto a VNA RF OUT + botones y selector del banco 1B
    function refreshVnaBenchUI() {
      const badge = document.getElementById('vnaPortAttachmentBadge');
      if (badge) badge.textContent = `Conectado: ${vnaAttachmentLabel()}`;
      const calBadge = document.getElementById('vnaCalBadge');
      if (calBadge) {
        calBadge.textContent = state.vnaCalOn ? 'CAL ON' : 'CAL OFF';
        calBadge.className = state.vnaCalOn ? 'text-[10px] font-extrabold text-emerald-400' : 'text-[10px] font-extrabold text-red-400';
      }
      const sel = document.getElementById('vnaKitSelect');
      if (sel && sel.value !== state.vnaKit) sel.value = state.vnaKit;
      const stdIcons = { OPEN: '🟢', SHORT: '🔴', LOAD: '🔵' };
      const stdNames = { OPEN: 'Puerto OPEN', SHORT: 'Puerto SHORT', LOAD: 'Puerto LOAD (50 Ω)' };
      VNA_ATT_KEYS.forEach(k => {
        const btn = document.getElementById('vatt_' + k);
        if (!btn) return;
        if (stdNames[k]) {
          const html = `<span>${stdIcons[k]}</span> ${state.vnaKit}: ${stdNames[k]}`;
          if (btn._lastHtml !== html) { btn.innerHTML = html; btn._lastHtml = html; }
        }
        btn.className = k === state.vnaAttachment
          ? 'att-btn px-2 py-1.5 rounded-lg border text-left font-bold transition flex items-center gap-1.5 bg-blue-900/70 border-blue-400 text-white shadow'
          : 'att-btn px-2 py-1.5 rounded-lg border text-left font-semibold transition flex items-center gap-1.5 bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700';
      });
    }

    const RF_OFF_ACTIONS = {
      TORQUE_JUMPER: 'Intento de desconectar/limpiar el jumper',
      ATTACH_STEEL_WOOL: 'Intento de trabajar frente al radomo',
      REMOVE_STEEL_WOOL: 'Intento de trabajar frente al radomo',
      BYPASS_SURGE: 'Intento de desconectar el protector Surge',
      REPLACE_ANTENNA: 'Intento de desconectar la antena',
      REPLACE_CABLE_SECTION: 'Intento de cortar/sustituir un tramo de cable',
      CLEAN_CONNECTORS: 'Intento de desconectar y limpiar conectores'
    };

    function performFieldAction(action) {
      if (RF_OFF_ACTIONS[action] && blockIfRfOn(RF_OFF_ACTIONS[action])) return;
      playTone(1150, 0.06);
      if (action === 'TAP_TEST') {
        state.tapSpikeEnergy = 1.0;
        state.tapTestPerformed = true;
        if (!state.isMeasuring && state.poweredOn && state.pimSubMode === 'TIME') {
          toggleMeasurement();
        }
        if (state.isMeasuring) state.tapsDuringRun++;
      } else if (action === 'TORQUE_JUMPER') {
        if (state.activeFaultType === 'JUMPER_23_5M') {
          state.activeFaultType = 'NONE';
        } else if (state.activeFaultType === 'MULTI_SURGE_JUMPER') {
          state.multiJumperActive = false;
        } else if (state.activeFaultType === 'DAMAGED_CABLE_14M') {
          showToast('El apriete no cambia nada: a 14 m no hay conector, el defecto está en el propio cable.', { kind: 'warn', title: 'Sin efecto' });
        }
      } else if (action === 'FLEX_CABLE') {
        state.flexSpikeEnergy = 1.0;
        if (state.isMeasuring) state.flexDuringRun++;
      } else if (action === 'REPLACE_CABLE_SECTION') {
        if (state.activeFaultType === 'DAMAGED_CABLE_14M') {
          state.activeFaultType = 'NONE';
        }
      } else if (action === 'BYPASS_SURGE') {
        if (state.activeFaultType === 'MULTI_SURGE_JUMPER') {
          state.multiSurgeActive = false;
        }
      } else if (action === 'REPLACE_ANTENNA') {
        if (state.activeFaultType === 'ANTENNA_INTERNAL') {
          state.activeFaultType = 'NONE';
        }
      } else if (action === 'SUN_TOGGLE') {
        state.ambientOffset = state.ambientOffset > 0 ? 0 : 24;
        showToast(state.ambientOffset > 0 ? 'El instrumento queda expuesto al sol en la azotea: su temperatura interna sube.' : 'Instrumento a la sombra: la temperatura vuelve a la normalidad.', { kind: 'info', title: state.ambientOffset > 0 ? '☀️ Equipo al sol' : '🌥️ Equipo a la sombra' });
      } else if (action === 'ADVANCE_TIME') {
        state.hoursSinceCal += 4;
        showToast(`Han pasado 4 h de trabajo en sitio (${state.hoursSinceCal} h desde la calibración).`, { kind: 'info', title: '⏩ Tiempo avanzado' });
        checkCalibrationValidity();
      } else if (action === 'CLEAN_CONNECTORS') {
        state.connectorsCleaned = true;
        showToast('Conectores del equipo, latiguillo, estándar y carga limpiados (alcohol isopropílico).', { kind: 'info', title: '🧽 Limpieza completada' });
      } else if (action === 'ATTACH_STEEL_WOOL') {
        state.steelWoolOnRadome = true;
      } else if (action === 'REMOVE_STEEL_WOOL') {
        state.steelWoolOnRadome = false;
      } else if (action === 'TIGHTEN_CLAMPS') {
        if (state.activeFaultType === 'STRUCTURAL_25M') {
          state.activeFaultType = 'NONE';
        }
      } else if (action === 'INSTALL_PIM_BLANKET') {
        if (state.activeFaultType === 'EXTERNAL_HVAC_28_2M') {
          state.activeFaultType = 'NONE';
        }
      }

      if (state.activeFaultType === 'MULTI_SURGE_JUMPER' && !state.multiSurgeActive && !state.multiJumperActive) {
        state.activeFaultType = 'NONE';
      }

      if (state.pimSubMode === 'DTP') {
        generateDtpProfile();
        moveMarkerToPeak();
      }
      if (state.pimSubMode === 'SWEPT') generateSweptTraces();
      if (state.appMode === 'CAA') generateCaaData();
      evaluateTrainingProgress();
      updateAllUI();
    }

    function updateSiteTopologyStrip() {
      const strip = document.getElementById('siteTopologyStrip');
      const condBadge = document.getElementById('siteConditionBadge');

      const faultDescriptions = {
        NONE: { text: 'Sistema Radiante Lineal (Sin Fallas)', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
        JUMPER_23_5M: { text: 'Falla Activa: Conector Jumper Superior (23.5 m)', cls: 'bg-red-500/20 text-red-300 border-red-500/40' },
        STRUCTURAL_25M: { text: 'Falla Activa: PIM Estructural Abrazaderas (25.0 m)', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40' },
        EXTERNAL_HVAC_28_2M: { text: 'Falla Activa: PIM Externo Conducto HVAC (+3.2 m)', cls: 'bg-purple-500/20 text-purple-300 border-purple-500/40' },
        DAMAGED_CABLE_14M: { text: 'Falla Activa: Feeder Dañado a 14.0 m (aplastamiento / humedad)', cls: 'bg-lime-500/20 text-lime-300 border-lime-500/40' },
        ANTENNA_INTERNAL: { text: 'Falla Activa: PIM Interno en Antena (red de alimentación)', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40' },
        MULTI_SURGE_JUMPER: { text: `Falla Activa: Varias fuentes (${[state.multiSurgeActive ? 'Surge 3.5 m' : '', state.multiJumperActive ? 'Jumper 23.5 m' : ''].filter(Boolean).join(' + ')})`, cls: 'bg-orange-500/20 text-orange-300 border-orange-500/40' }
      };
      const fInfo = faultDescriptions[state.activeFaultType];
      condBadge.textContent = fInfo.text + (state.rxInterference ? ' • Interferencia externa en Rx (~910 MHz)' : '');
      condBadge.className = `text-[10px] font-bold px-2.5 py-1 rounded-full border ${fInfo.cls}`;

      const nodes = [
        { label: 'MW82119B (0 m)', ok: true },
        { label: 'Jumper Inf. (2.0 m)', ok: true },
        { label: 'Surge (3.5 m)', warn: state.activeFaultType === 'MULTI_SURGE_JUMPER' && state.multiSurgeActive },
        { label: 'Feeder (14.0 m)', warn: state.activeFaultType === 'DAMAGED_CABLE_14M' },
        { label: 'Jumper Sup. (23.5 m)', warn: state.activeFaultType === 'JUMPER_23_5M' || (state.activeFaultType === 'MULTI_SURGE_JUMPER' && state.multiJumperActive) },
        { label: state.steelWoolOnRadome ? 'Antena + 🧶 Lana Acero (25.0 m)' : 'Antena (25.0 m)', warn: state.activeFaultType === 'STRUCTURAL_25M' || state.activeFaultType === 'ANTENNA_INTERNAL' || state.steelWoolOnRadome },
        { label: 'HVAC Azotea (28.2 m)', warn: state.activeFaultType === 'EXTERNAL_HVAC_28_2M' }
      ];

      strip.innerHTML = nodes.map((n, i) => `
        ${i > 0 ? '<span class="text-slate-600">→</span>' : ''}
        <span class="px-2 py-0.5 rounded border font-mono ${n.warn ? 'bg-red-950/80 border-red-500 text-red-200 font-bold' : 'bg-slate-900 border-slate-700 text-slate-300'}">
          ${n.label}
        </span>
      `).join('');
    }

