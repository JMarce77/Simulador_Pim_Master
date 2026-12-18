    // =========================================================================
    // 5. RENDERIZADO DE GRÁFICA EN CANVAS
    // =========================================================================
    function renderGraphCanvas() {
      const canvas = document.getElementById('rfGraphCanvas');
      if (!canvas) return;
      const rect = canvas.parentElement.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      if (canvas.width !== Math.floor(rect.width * dpr) || canvas.height !== Math.floor(rect.height * dpr)) {
        canvas.width = Math.floor(rect.width * dpr);
        canvas.height = Math.floor(rect.height * dpr);
      }

      const ctx = canvas.getContext('2d');
      ctx.save();
      ctx.scale(dpr, dpr);

      const W = rect.width;
      const H = rect.height;

      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, W, H);

      // Site Master: carta de Smith (Z₀ = 50 Ω) en lugar de la rejilla cartesiana
      if (state.appMode === 'CAA' && state.caaSubMode === 'SMITH') {
        renderSmithChart(ctx, W, H);
        ctx.restore();
        return;
      }

      const padLeft = 48;
      const padRight = 10;
      const padTop = 10;
      const padBottom = 20;
      const plotW = Math.max(50, W - padLeft - padRight);
      const plotH = Math.max(50, H - padTop - padBottom);

      const numDivsY = 7;
      let yMax, yMin, yStep;
      if (state.appMode === 'CAA') {
        if (state.caaSubMode === 'VSWR') {
          yMax = 2.4; yMin = 1.0; yStep = (yMax - yMin) / numDivsY;
        } else {
          yMax = 0.0; yMin = -42.0; yStep = 6.0;
        }
      } else {
        yMax = state.refLevelDbm;
        yStep = state.scaleDbPerDiv;
        yMin = yMax - numDivsY * yStep;
      }

      const valToY = (val) => {
        const norm = (yMax - val) / (yMax - yMin);
        return padTop + Math.max(0, Math.min(1, norm)) * plotH;
      };

      // Rejilla estándar Anritsu
      ctx.strokeStyle = '#333b48';
      ctx.lineWidth = 1;
      ctx.font = '9.5px "JetBrains Mono", Consolas, Menlo, monospace';
      ctx.fillStyle = '#cbd5e1';
      ctx.textAlign = 'right';

      for (let i = 0; i <= numDivsY; i++) {
        const y = padTop + (i / numDivsY) * plotH;
        ctx.beginPath();
        ctx.moveTo(padLeft, y);
        ctx.lineTo(padLeft + plotW, y);
        ctx.stroke();

        const val = yMax - i * yStep;
        let label = '';
        if (state.appMode === 'CAA') {
          label = state.caaSubMode === 'VSWR' ? val.toFixed(2) : `${val.toFixed(0)} dB`;
        } else {
          const disp = state.units === 'dBc' ? (val - state.outputPowerDbm) : val;
          label = i === 0 ? `${disp.toFixed(0)} ${state.units}` : disp.toFixed(1);
        }
        ctx.fillText(label, padLeft - 4, y + 3.5);
      }

      for (let j = 0; j <= 10; j++) {
        const x = padLeft + (j / 10) * plotW;
        ctx.beginPath();
        ctx.moveTo(x, padTop);
        ctx.lineTo(x, padTop + plotH);
        ctx.stroke();
      }

      // Etiquetas eje X
      ctx.textAlign = 'left';
      ctx.fillStyle = '#e2e8f0';
      let startX = '', stopX = '';
      if (state.appMode === 'CAA') {
        if (state.caaSubMode === 'DTF') {
          startX = 'Start 0.0 m'; stopX = `Stop ${state.maxDistanceM.toFixed(1)} m (DTF)`;
        } else {
          startX = `Start ${state.caaStartMhz.toFixed(1)} MHz`; stopX = `Stop ${state.caaStopMhz.toFixed(1)} MHz${state.vnaCalOn ? '' : ' • CAL OFF'}`;
        }
      } else if (state.pimSubMode === 'TIME') {
        startX = 'Start Time 0 s'; stopX = `Stop Time ${state.testDuration} s`;
      } else if (state.pimSubMode === 'SWEPT' || state.pimSubMode === 'NOISE') {
        startX = `Start ${state.rxMin.toFixed(1)} MHz`; stopX = `Stop ${state.rxMax.toFixed(1)} MHz`;
      } else if (state.pimSubMode === 'DTP') {
        startX = 'Start 0.0 m'; stopX = `Stop ${state.maxDistanceM.toFixed(1)} m (vp=${CABLE_DB[state.cableType].vp.toFixed(3)})`;
      }
      ctx.fillText(startX, padLeft, H - 5);
      ctx.textAlign = 'right';
      ctx.fillText(stopX, padLeft + plotW, H - 5);

      // Línea límite de adaptación en Site Master (Return Loss −18 dB / VSWR 1.30)
      if (state.appMode === 'CAA' && state.caaSubMode !== 'DTF') {
        const limVal = state.caaSubMode === 'VSWR' ? rlToVswr(RL_LIMIT_DB) : RL_LIMIT_DB;
        const cy = valToY(limVal);
        ctx.strokeStyle = '#22c55e';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(padLeft, cy);
        ctx.lineTo(padLeft + plotW, cy);
        ctx.stroke();
      }

      // Línea límite verde en modos PIM
      if (state.appMode === 'PIM' && state.limitOn) {
        const limY = valToY(state.limitLineDbm);
        ctx.strokeStyle = '#22c55e';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(padLeft, limY);
        ctx.lineTo(padLeft + plotW, limY);
        ctx.stroke();

        ctx.fillStyle = '#22c55e';
        ctx.beginPath();
        ctx.arc(padLeft, limY, 2.5, 0, Math.PI * 2);
        ctx.arc(padLeft + plotW, limY, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Barra de PIM instantáneo (Measurement Guide 3-3 "Bar Graph of Instantaneous PIM"):
      // barra roja desde abajo hasta el nivel instantáneo; el resto, verde
      if (state.appMode === 'PIM' && state.pimSubMode === 'TIME') {
        const barW = 7;
        const levelY = state.hasMeasured ? valToY(state.instPimDbm) : padTop + plotH;
        ctx.fillStyle = '#16a34a';
        ctx.fillRect(padLeft, padTop, barW, Math.max(0, levelY - padTop));
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(padLeft, levelY, barW, Math.max(0, padTop + plotH - levelY));
      }

      // Dibujo de Trazas
      if (state.appMode === 'PIM') {
        if (state.pimSubMode === 'TIME' && state.timeHistory.length > 1) {
          // Traza Instantánea (Amarilla)
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          state.timeHistory.forEach((pt, idx) => {
            const x = padLeft + Math.min(1, pt.t / state.testDuration) * plotW;
            const y = valToY(pt.instDbm);
            idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
          });
          ctx.stroke();
        }

        if (state.pimSubMode === 'SWEPT' && state.sweptData.f2Fixed.length > 1) {
          ctx.strokeStyle = '#22c55e';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          state.sweptData.f2Fixed.forEach((pt, idx) => {
            const x = padLeft + ((pt.freq - state.rxMin) / (state.rxMax - state.rxMin)) * plotW;
            const y = valToY(pt.dbm);
            idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
          });
          ctx.stroke();

          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          state.sweptData.f1Fixed.forEach((pt, idx) => {
            const x = padLeft + ((pt.freq - state.rxMin) / (state.rxMax - state.rxMin)) * plotW;
            const y = valToY(pt.dbm);
            idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
          });
          ctx.stroke();
        }

        if (state.pimSubMode === 'DTP' && state.dtpData.length > 1) {
          // Trace Overlay DTP (Blanca punteada)
          if (state.traceOverlayMode === 'DTP' && state.savedDtpTrace) {
            ctx.strokeStyle = '#ffffff';
            ctx.setLineDash([4, 3]);
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            state.savedDtpTrace.forEach((pt, idx) => {
              const x = padLeft + (pt.dist / state.maxDistanceM) * plotW;
              const y = valToY(pt.dbm);
              idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
            });
            ctx.stroke();
            ctx.setLineDash([]);
          }

          // Trace Overlay DTF (Cyan punteada mapeada desde Return Loss)
          if (state.traceOverlayMode === 'DTF' && state.savedDtfTrace) {
            ctx.strokeStyle = '#22d3ee';
            ctx.setLineDash([3, 3]);
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            state.savedDtfTrace.forEach((pt, idx) => {
              const x = padLeft + (pt.x / state.maxDistanceM) * plotW;
              // Escalar RL (-42..0 dB) al cuadro vertical PIM (-126..-70 dBm)
              const mappedDbm = -126.0 + ((pt.rl + 42.0) / 42.0) * 50.0;
              const y = valToY(mappedDbm);
              idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
            });
            ctx.stroke();
            ctx.setLineDash([]);
          }

          // Traza DTP Activa (Amarilla)
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          state.dtpData.forEach((pt, idx) => {
            const x = padLeft + (pt.dist / state.maxDistanceM) * plotW;
            const y = valToY(pt.dbm);
            idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
          });
          ctx.stroke();
        }

        if (state.pimSubMode === 'NOISE' && state.noiseData.length > 1) {
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          state.noiseData.forEach((pt, idx) => {
            const x = padLeft + ((pt.freq - state.rxMin) / (state.rxMax - state.rxMin)) * plotW;
            const y = valToY(pt.dbm);
            idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
          });
          ctx.stroke();
        }
      } else if (state.appMode === 'CAA' && state.caaData.length > 1) {
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        state.caaData.forEach((pt, idx) => {
          const x = padLeft + (idx / (state.caaData.length - 1)) * plotW;
          const val = state.caaSubMode === 'VSWR' ? pt.vswr : pt.rl;
          const y = valToY(val);
          idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        });
        ctx.stroke();
      }

      // Marcadores (M1, M2, M3)
      state.markers.forEach((m, idx) => {
        if (!m.active) return;
        const info = getMarkerCoordinatesAndValue(m);
        if (!info) return;

        const mx = padLeft + (info.xNormDraw !== undefined ? info.xNormDraw : m.xNorm) * plotW;
        const my = valToY(info.rawY);
        const isSel = idx === state.selectedMarkerIdx;

        ctx.strokeStyle = isSel ? '#4ade80' : '#facc15';
        ctx.fillStyle = isSel ? '#4ade80' : '#facc15';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(mx, my - 5);
        ctx.lineTo(mx + 4, my);
        ctx.lineTo(mx, my + 5);
        ctx.lineTo(mx - 4, my);
        ctx.closePath();
        ctx.stroke();

        ctx.strokeRect(mx - 7, my - 21, 14, 13);
        ctx.font = 'bold 9.5px "JetBrains Mono", Consolas, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(String(m.id), mx, my - 11);
      });

      ctx.restore();
    }

    // Carta de Smith del Site Master (Opt. 331): Γ medido en el plano del puerto VNA RF OUT
    function renderSmithChart(ctx, W, H) {
      const R = Math.max(30, Math.min(W - 24, H - 34) / 2);
      const cx0 = W / 2;
      const cy0 = 14 + R;
      const toXY = (re, im) => [cx0 + re * R, cy0 - im * R];

      ctx.lineWidth = 1;
      ctx.strokeStyle = '#333b48';
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx0, cy0, R, 0, Math.PI * 2);
      ctx.clip();
      // Círculos de resistencia constante
      [0.2, 0.5, 1, 2, 5].forEach(r => {
        const [x, y] = toXY(r / (1 + r), 0);
        ctx.beginPath();
        ctx.arc(x, y, R / (1 + r), 0, Math.PI * 2);
        ctx.stroke();
      });
      // Arcos de reactancia constante (+jX arriba, −jX abajo)
      [0.2, 0.5, 1, 2, 5].forEach(xv => {
        [1, -1].forEach(sg => {
          const [x, y] = toXY(1, sg / xv);
          ctx.beginPath();
          ctx.arc(x, y, R / xv, 0, Math.PI * 2);
          ctx.stroke();
        });
      });
      ctx.restore();
      ctx.strokeStyle = '#64748b';
      ctx.beginPath();
      ctx.arc(cx0, cy0, R, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx0 - R, cy0);
      ctx.lineTo(cx0 + R, cy0);
      ctx.stroke();

      ctx.font = '9px "JetBrains Mono", Consolas, Menlo, monospace';
      ctx.fillStyle = '#94a3b8';
      ctx.textAlign = 'center';
      [0.2, 0.5, 1, 2, 5].forEach(r => {
        const [x] = toXY((r - 1) / (r + 1), 0);
        ctx.fillText(String(r), x, cy0 + 10);
      });
      ctx.fillText('+j1', cx0, cy0 - R - 3 < 9 ? cy0 - R + 10 : cy0 - R - 3);
      ctx.fillText('−j1', cx0, cy0 + R + 10);
      ctx.textAlign = 'left';
      ctx.fillText('Short', cx0 - R + 3, cy0 - 4);
      ctx.textAlign = 'right';
      ctx.fillText('Open', cx0 + R - 3, cy0 - 4);

      ctx.font = '9.5px "JetBrains Mono", Consolas, Menlo, monospace';
      ctx.fillStyle = '#e2e8f0';
      ctx.textAlign = 'left';
      ctx.fillText('Smith Chart • Z₀ 50 Ω', 6, 12);
      ctx.fillText(`Start ${state.caaStartMhz.toFixed(1)} MHz`, 6, H - 5);
      ctx.textAlign = 'right';
      ctx.fillStyle = state.vnaCalOn ? '#4ade80' : '#f87171';
      ctx.fillText(state.vnaCalOn ? `CAL ON (OSL ${state.vnaCalKit})` : 'CAL OFF', W - 6, 12);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(`Stop ${state.caaStopMhz.toFixed(1)} MHz`, W - 6, H - 5);

      const pts = state.caaData.filter(p => p.gRe !== undefined);
      if (pts.length > 1) {
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        pts.forEach((p, idx) => {
          const [x, y] = toXY(p.gRe, p.gIm);
          idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        });
        ctx.stroke();
      }

      state.markers.forEach((m, idx) => {
        if (!m.active || pts.length < 2) return;
        const p = pts[Math.min(pts.length - 1, Math.floor(Math.max(0, Math.min(1, m.xNorm)) * (pts.length - 1)))];
        const [mx, my] = toXY(p.gRe, p.gIm);
        const isSel = idx === state.selectedMarkerIdx;
        ctx.strokeStyle = isSel ? '#4ade80' : '#facc15';
        ctx.fillStyle = isSel ? '#4ade80' : '#facc15';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(mx, my - 5);
        ctx.lineTo(mx + 4, my);
        ctx.lineTo(mx, my + 5);
        ctx.lineTo(mx - 4, my);
        ctx.closePath();
        ctx.stroke();
        ctx.font = 'bold 9.5px "JetBrains Mono", Consolas, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(String(m.id), mx, my - 8);
      });
    }

    function getMarkerCoordinatesAndValue(marker) {
      const r = Math.max(0, Math.min(1, marker.xNorm));
      if (state.appMode === 'PIM') {
        if (state.pimSubMode === 'TIME') {
          if (!state.timeHistory.length) return null;
          const targetT = r * state.testDuration;
          let pt = state.timeHistory[0];
          for (const q of state.timeHistory) { if (q.t <= targetT) pt = q; else break; }
          return { xText: `${pt.t.toFixed(2)} s`, yText: formatAmplitude(pt.instDbm), rawY: pt.instDbm, xVal: pt.t, xNormDraw: Math.min(1, pt.t / state.testDuration) };
        }
        if (state.pimSubMode === 'SWEPT' && state.sweptData.f2Fixed.length) {
          const idx = Math.min(state.sweptData.f2Fixed.length - 1, Math.floor(r * (state.sweptData.f2Fixed.length - 1)));
          const pt = state.sweptData.f2Fixed[idx];
          return { xText: `${pt.freq.toFixed(2)} MHz`, yText: formatAmplitude(pt.dbm), rawY: pt.dbm, xVal: pt.freq };
        }
        if (state.pimSubMode === 'DTP' && state.dtpData.length) {
          const idx = Math.min(state.dtpData.length - 1, Math.floor(r * (state.dtpData.length - 1)));
          const pt = state.dtpData[idx];
          return { xText: `${pt.dist.toFixed(1)} m`, yText: formatAmplitude(pt.dbm), rawY: pt.dbm, xVal: pt.dist };
        }
        if (state.pimSubMode === 'NOISE' && state.noiseData.length) {
          const idx = Math.min(state.noiseData.length - 1, Math.floor(r * (state.noiseData.length - 1)));
          const pt = state.noiseData[idx];
          return { xText: `${pt.freq.toFixed(2)} MHz`, yText: `${pt.dbm.toFixed(1)} dBm`, rawY: pt.dbm, xVal: pt.freq };
        }
      } else if (state.appMode === 'CAA' && state.caaData.length) {
        const idx = Math.min(state.caaData.length - 1, Math.floor(r * (state.caaData.length - 1)));
        const pt = state.caaData[idx];
        if (state.caaSubMode === 'SMITH' && pt.gRe !== undefined) {
          const g = cplx(pt.gRe, pt.gIm);
          const z = cplxDiv(cplxAdd(cplx(1), g), cplxSub(cplx(1), g)); // Z / Z₀
          const rOhm = z.re * 50, xOhm = z.im * 50;
          const zText = Math.abs(rOhm) > 9999 || Math.abs(xOhm) > 9999 ? 'Z ≈ ∞' : `Z = ${rOhm.toFixed(1)} ${xOhm >= 0 ? '+' : '−'} j${Math.abs(xOhm).toFixed(1)} Ω`;
          return { xText: `${pt.x.toFixed(1)} MHz`, yText: `${zText} | Γ ${cplxAbs(g).toFixed(3)}∠${cplxArgDeg(g).toFixed(1)}° | RL ${(-pt.rl).toFixed(1)} dB`, rawY: pt.rl, xVal: pt.x };
        }
        return state.caaSubMode === 'VSWR'
          ? { xText: `${pt.x.toFixed(1)} MHz`, yText: `${pt.vswr.toFixed(2)}:1`, rawY: pt.vswr, xVal: pt.x }
          : { xText: `${pt.x.toFixed(1)} ${state.caaSubMode === 'DTF' ? 'm' : 'MHz'}`, yText: `${pt.rl.toFixed(1)} dB`, rawY: pt.rl, xVal: pt.x };
      }
      return null;
    }

    // Interacción táctil / ratón sobre el Canvas para arrastrar marcadores
    const rfCanvas = document.getElementById('rfGraphCanvas');
    let isDraggingMarker = false;
    function updateMarkerFromPointer(clientX) {
      const rect = rfCanvas.getBoundingClientRect();
      const padLeft = 48;
      const padRight = 10;
      const plotW = Math.max(50, rect.width - padLeft - padRight);
      const norm = Math.max(0, Math.min(1, (clientX - rect.left - padLeft) / plotW));
      const m = state.markers[state.selectedMarkerIdx];
      if (m) {
        m.active = true;
        m.xNorm = norm;
        evaluateTrainingProgress();
        updateAllUI();
      }
    }
    rfCanvas.addEventListener('mousedown', (e) => { isDraggingMarker = true; updateMarkerFromPointer(e.clientX); });
    window.addEventListener('mousemove', (e) => { if (isDraggingMarker) updateMarkerFromPointer(e.clientX); });
    window.addEventListener('mouseup', () => { isDraggingMarker = false; });
    rfCanvas.addEventListener('touchstart', (e) => { isDraggingMarker = true; updateMarkerFromPointer(e.touches[0].clientX); }, { passive: true });
    rfCanvas.addEventListener('touchmove', (e) => { if (isDraggingMarker) updateMarkerFromPointer(e.touches[0].clientX); }, { passive: true });
    rfCanvas.addEventListener('touchend', () => { isDraggingMarker = false; });

