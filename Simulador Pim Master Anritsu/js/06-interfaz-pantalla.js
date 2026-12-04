    // =========================================================================
    // 6. ACTUALIZACIÓN DE INTERFAZ DE PANTALLA ANRITSU
    // =========================================================================
    function updateAllUI() {
      updateLeftSummaryColumn();
      updateBlueSummaryBox();
      updateSubmenuSoftkeys();
      updateMainMenuKeys();
      updatePassFailAndWarnings();
      updateMarkerHeader();
      updateSiteTopologyStrip();
      refreshVnaBenchUI();
      renderGraphCanvas();
    }

    function computeDeltaDtpAuto() {
      if (state.pimSubMode !== 'DTP' || !state.dtpData.length) return null;
      const peakActive = state.dtpData.reduce((a, p) => p.dbm > a.dbm ? p : a, { dist: 0, dbm: -140 });
      if (state.traceOverlayMode === 'DTP' && state.savedDtpTrace && state.savedDtpTrace.length) {
        const peakRef = state.savedDtpTrace.reduce((a, p) => p.dbm > a.dbm ? p : a, { dist: 0, dbm: -140 });
        return {
          refDist: peakRef.dist,
          actDist: peakActive.dist,
          deltaX: peakActive.dist - peakRef.dist
        };
      }
      return { refDist: null, actDist: peakActive.dist, deltaX: null };
    }

    function updateMarkerHeader() {
      const el = document.getElementById('activeMarkerReadout');
      if (state.pimSubMode === 'DTP' && state.traceOverlayMode === 'DTP' && state.savedDtpTrace) {
        const dInfo = computeDeltaDtpAuto();
        if (dInfo && dInfo.deltaX !== null) {
          const sign = dInfo.deltaX >= 0 ? '+' : '';
          const vpWarn = state.savedDtpCable && state.savedDtpCable !== state.cableType
            ? ` ⚠ Ref guardada con vp=${CABLE_DB[state.savedDtpCable].vp.toFixed(3)}: ΔX no válido`
            : '';
          el.textContent = `Δ1 (Active - Ref): ΔX = ${sign}${dInfo.deltaX.toFixed(1)} m (Pico @ ${dInfo.actDist.toFixed(1)} m)${vpWarn}`;
          return;
        }
      }

      const m1 = state.markers[0];
      const info1 = getMarkerCoordinatesAndValue(m1);
      if (!info1) { el.textContent = 'M1: --'; return; }

      if (state.deltaMode && state.markers[1].active) {
        const info2 = getMarkerCoordinatesAndValue(state.markers[1]);
        if (info2) {
          const dx = (info2.xVal - info1.xVal).toFixed(1);
          const dy = (info2.rawY - info1.rawY).toFixed(1);
          const unit = state.appMode === 'CAA'
            ? (state.caaSubMode === 'DTF' ? 'm' : 'MHz')
            : ({ TIME: 's', DTP: 'm', SWEPT: 'MHz', NOISE: 'MHz' }[state.pimSubMode]);
          el.textContent = `ΔM2-M1: ΔX=${dx} ${unit} | ΔY=${dy} dB`;
          return;
        }
      }
      el.textContent = `M1 ${info1.yText} @ ${info1.xText}`;
    }

    function updateLeftSummaryColumn() {
      const col = document.getElementById('leftSummaryCol');
      const imFreq = computeImFrequency();
      const cable = CABLE_DB[state.cableType];

      if (state.appMode === 'CAA') {
        col.innerHTML = `
          <div class="space-y-1.5 text-slate-200">
            <div class="border-b border-slate-800 pb-1">
              <div class="text-slate-400">Option 331</div>
              <div class="font-bold text-sky-400">Site Master™</div>
            </div>
            <div class="border-b border-slate-800 pb-1">
              <div class="text-slate-400">Data Points</div>
              <div class="font-bold text-white">161</div>
            </div>
            <div class="border-b border-slate-800 pb-1">
              <div class="text-slate-400">Start / Stop</div>
              <div class="font-bold text-white">${state.caaStartMhz.toFixed(1)} / ${state.caaStopMhz.toFixed(1)} MHz</div>
            </div>
            <div class="border-b border-slate-800 pb-1">
              <div class="text-slate-400">Cable</div>
              <div class="font-bold text-amber-300">${state.cableType}</div>
            </div>
            <div class="border-b border-slate-800 pb-1">
              <div class="text-slate-400">Prop Velocity</div>
              <div class="font-bold text-white">${cable.vp.toFixed(3)}</div>
            </div>
            <div class="border-b border-slate-800 pb-1">
              <div class="text-slate-400">Cable Loss</div>
              <div class="font-bold text-white">${cable.lossDbPerM.toFixed(3)} dB/m</div>
            </div>
            <div class="border-b border-slate-800 pb-1">
              <div class="text-slate-400">Calibration</div>
              <div class="font-bold ${state.vnaCalOn ? 'text-emerald-400' : 'text-red-400'}">${state.vnaCalOn ? 'ON, Standard' : 'Off (sin corregir)'}</div>
            </div>
            <div class="border-b border-slate-800 pb-1">
              <div class="text-slate-400">Cal Kit</div>
              <div class="font-bold ${vnaKitBlocked() ? 'text-red-400' : 'text-white'}">${state.vnaKit} (${VNA_CAL_KITS[state.vnaKit].connector})</div>
            </div>
            <div>
              <div class="text-slate-400">VNA RF OUT</div>
              <div class="font-bold text-amber-300">${state.vnaAttachment === 'SUT' ? 'Línea (SUT)' : state.vnaAttachment}</div>
            </div>
          </div>
        `;
        return;
      }

      col.innerHTML = `
        <div class="space-y-1 text-slate-200">
          <div class="border-b border-slate-800 pb-0.5">
            <div class="text-slate-400">Data Points</div>
            <div class="font-bold text-white">${state.dataPoints}</div>
          </div>
          <div class="border-b border-slate-800 pb-0.5">
            <div class="text-slate-400">Cable / vp</div>
            <div class="font-bold text-amber-300">${state.cableType} (${cable.vp.toFixed(3)})</div>
          </div>
          <div class="border-b border-slate-800 pb-0.5">
            <div class="text-slate-400">Cable Loss</div>
            <div class="font-bold text-white">${cable.lossDbPerM.toFixed(3)} dB/m</div>
          </div>
          <div class="border-b border-slate-800 pb-0.5">
            <div class="text-slate-400">IM${state.imdOrder} Freq</div>
            <div class="font-bold text-emerald-400">${imFreq.toFixed(2)} MHz</div>
          </div>
          <div class="border-b border-slate-800 pb-0.5">
            <div class="text-slate-400">Test Duration</div>
            <div class="font-bold text-white">${state.testDuration} s</div>
          </div>
          <div class="border-b border-slate-800 pb-0.5">
            <div class="text-slate-400">Trace Mode</div>
            <div class="font-bold text-white">${state.traceMode === 'FAST' ? 'Fast' : 'Low Noise'}</div>
          </div>
          <div class="border-b border-slate-800 pb-0.5">
            <div class="text-slate-400">Temp (now/cal)</div>
            <div class="font-bold text-white">${state.currentTemp.toFixed(1)}° / ${state.calTemp.toFixed(1)}°C</div>
          </div>
          <div>
            <div class="text-slate-400">Calibration</div>
            <div class="font-bold ${state.calibrated ? 'text-emerald-400' : 'text-red-400'}">${calibrationStatusText()}</div>
          </div>
          <div class="border-t border-slate-800 pt-0.5">
            <div class="text-slate-400">Cal Age</div>
            <div class="font-bold ${state.hoursSinceCal >= CAL_MAX_HOURS - 4 ? 'text-amber-300' : 'text-white'}">${state.hoursSinceCal} h / ${CAL_MAX_HOURS} h</div>
          </div>
        </div>
      `;
    }

    function updateBlueSummaryBox() {
      const box = document.getElementById('anritsuBlueBox');
      const imFreq = computeImFrequency();
      const watts = (Math.pow(10, (state.outputPowerDbm - 30) / 10)).toFixed(1);
      const isFail = state.hasMeasured && state.limitOn && state.peakPimDbm > state.limitLineDbm;
      const fmtDbm = v => state.hasMeasured ? v.toFixed(1) : '---.-';
      const fmtDbc = v => state.hasMeasured ? dbmToDbc(v).toFixed(1) : '---.-';
      const numColor = isFail ? 'text-[#ff3b3b]' : 'text-[#4ade80]';

      if (state.appMode === 'CAA') {
        const peakRl = caaWorstRlDb();
        const lineVerdict = state.caaSubMode === 'DTF'
          ? 'DTF'
          : state.caaSubMode === 'SMITH'
          ? 'Smith Chart (Z₀ = 50 Ω)'
          : (state.hasMeasured ? (caaLineFails() ? 'FAIL (lím. −18 dB)' : 'PASS (lím. −18 dB)') : 'Lím. RL −18 dB');
        box.innerHTML = `
          <div class="flex items-center justify-between">
            <div>
              <div class="text-[10px] text-blue-200 font-semibold">Site Master™ Option 331 — ${state.caaSubMode}</div>
              <div class="text-base sm:text-lg font-extrabold mono text-yellow-300">
                Max Reflection: ${peakRl.toFixed(1)} dB &nbsp;|&nbsp; VSWR ${rlToVswr(peakRl).toFixed(2)}:1
              </div>
            </div>
            <div class="text-right text-[9.5px] font-mono text-blue-100">
              <div>${state.caaStartMhz.toFixed(0)} – ${state.caaStopMhz.toFixed(0)} MHz • ${lineVerdict}</div>
              <div>${state.savedDtfTrace ? 'DTF Saved ✓' : 'DTF Not Saved'}</div>
              <div class="${state.vnaCalOn ? 'text-emerald-300' : 'text-red-300'} font-bold">${state.vnaCalOn ? 'CAL ON' : 'CAL OFF'} • ${vnaAttachmentLabel()}</div>
            </div>
          </div>
        `;
        return;
      }

      if (state.pimSubMode === 'NOISE') {
        box.innerHTML = `
          <div class="flex flex-col gap-0.5">
            <div class="text-center text-[10.5px] font-bold text-sky-200">
              Rx Noise Floor (880.00 – 915.00 MHz) • <span class="text-emerald-300">RF TX OFF</span>
            </div>
            ${state.hasMeasured && state.peakPimDbm > -115 ? `<div class="text-center text-[10px] font-bold text-amber-300">⚠ Interferencia externa en banda Rx: usa Marker to Peak y desplaza F1/F2 para que IM${state.imdOrder} caiga en un canal libre</div>` : ''}
            <div class="flex items-baseline justify-center gap-3 mono">
              <span class="text-xs font-bold">MAX NOISE:</span>
              <span class="text-lg sm:text-xl font-extrabold text-[#4ade80]">${fmtDbm(state.peakPimDbm)} dBm</span>
            </div>
          </div>
        `;
        return;
      }

      if (state.pimSubMode === 'SWEPT') {
        box.innerHTML = `
          <div class="flex flex-col gap-0.5">
            <div class="flex items-baseline justify-between">
              <span class="text-xs font-bold">PIM PEAK:</span>
              <span class="mono text-base sm:text-xl font-extrabold ${numColor}">
                ${fmtDbc(state.peakPimDbm)} dBc, &nbsp; ${fmtDbm(state.peakPimDbm)} dBm
              </span>
              <span class="text-[9.5px] font-bold ${state.isMeasuring ? 'text-red-400 animate-pulse' : 'text-slate-300'}">
                ${state.isMeasuring ? '● RF ON' : 'RF OFF'}
              </span>
            </div>
            <div class="grid grid-cols-2 gap-2 border-t border-dashed border-blue-400/50 pt-0.5 text-[9.5px] mono">
              <div class="text-yellow-300">Sweep #1 (Yellow): Fixed F1 ${state.f1.toFixed(1)} MHz</div>
              <div class="text-emerald-300">Sweep #2 (Green): Fixed F2 ${state.f2.toFixed(1)} MHz</div>
            </div>
          </div>
        `;
        return;
      }

      box.innerHTML = `
        <div class="flex flex-col gap-0.5">
          <div class="flex items-baseline justify-between px-1">
            <span class="text-xs font-bold tracking-wide">PIM (IM${state.imdOrder} @ ${imFreq.toFixed(1)} MHz)</span>
            <div class="mono text-lg sm:text-xl font-extrabold ${numColor} tracking-tight">
              ${fmtDbc(state.instPimDbm)} dBc, &nbsp; ${fmtDbm(state.instPimDbm)} dBm
            </div>
          </div>
          <div class="flex items-baseline justify-between px-1 border-b border-dashed border-blue-300/60 pb-0.5">
            <span class="text-[10px] font-bold text-blue-100">PEAK VALUE</span>
            <div class="mono text-xs sm:text-sm font-bold ${numColor}">
              ${fmtDbc(state.peakPimDbm)} dBc, &nbsp; ${fmtDbm(state.peakPimDbm)} dBm
            </div>
          </div>
          <div class="flex flex-wrap items-center justify-between text-[9.5px] mono pt-0.5 text-white">
            <span>F1: ${state.f1.toFixed(1)} MHz | F2: ${state.f2.toFixed(1)} MHz</span>
            <span>2 × ${state.outputPowerDbm.toFixed(1)} dBm (${watts} W)</span>
            <span class="font-bold ${state.isMeasuring ? 'text-red-400 animate-pulse' : 'text-blue-200'}">
              ${state.isMeasuring ? '● RF ON' : 'RF OFF'}
            </span>
          </div>
        </div>
      `;
    }

    function updatePassFailAndWarnings() {
      const pfEl = document.getElementById('passFailOverlay');
      const warnEl = document.getElementById('instrumentWarningBanner');
      const rfLed = document.getElementById('rfOnLed');
      const rfLabel = document.getElementById('rfOnLabel');

      const txActive = state.isMeasuring && (state.appMode === 'CAA' || state.pimSubMode !== 'NOISE');
      rfLed.className = txActive ? 'led-dot led-red-rf' : 'led-dot';
      rfLabel.textContent = txActive ? 'RF ON' : 'RF OFF';
      rfLabel.className = txActive ? 'text-[10px] font-extrabold text-red-400' : 'text-[10px] font-bold text-slate-400';

      if (state.warningMessage) {
        warnEl.textContent = state.warningMessage;
        warnEl.classList.remove('hidden');
      } else {
        warnEl.classList.add('hidden');
      }

      const caaVerdict = state.appMode === 'CAA' && (state.caaSubMode === 'RL' || state.caaSubMode === 'VSWR') && state.hasMeasured && state.caaData.length;
      if (caaVerdict || (state.appMode === 'PIM' && state.pimSubMode !== 'NOISE' && state.limitOn && state.hasMeasured)) {
        const fail = caaVerdict ? caaLineFails() : state.peakPimDbm > state.limitLineDbm;
        pfEl.textContent = fail ? 'FAIL' : 'PASS';
        pfEl.className = `pointer-events-none absolute bottom-3 left-1/3 -translate-x-1/2 text-3xl sm:text-4xl font-extrabold tracking-widest drop-shadow-[0_2px_4px_rgba(0,0,0,1)] ${fail ? 'text-[#ff2a2a]' : 'text-[#22c55e]'}`;
      } else {
        pfEl.textContent = '';
      }

      document.getElementById('modeHeaderMain').textContent = state.appMode === 'PIM' ? 'PIM Analyzer' : 'Site Master (Opt 331)';
      const subNames = { TIME: 'PIM vs. Time', SWEPT: 'Swept PIM', DTP: 'Distance-to-PIM™', NOISE: 'Noise Floor' };
      const caaNames = { DTF: 'DTF', RL: 'RL', VSWR: 'VSWR', SMITH: 'Smith Chart' };
      document.getElementById('modeHeaderSub').textContent = state.appMode === 'PIM' ? subNames[state.pimSubMode] : (state.vnaCalOn ? '' : 'CAL OFF • ') + caaNames[state.caaSubMode];
    }

