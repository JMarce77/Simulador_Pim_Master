    // =========================================================================
    // 3. MOTOR FÍSICO RF (CÁLCULOS E-GSM 900, DTP, SWEPT PIM Y SITE MASTER 331)
    // =========================================================================
    function computeImFrequency() {
      const n = (state.imdOrder - 1) / 2;
      return Number(((n + 1) * state.f1 - n * state.f2).toFixed(3));
    }

    function isImInRxBand(freq) {
      return freq >= state.rxMin && freq <= state.rxMax;
    }

    function dbmToDbc(pimDbm) {
      return pimDbm - state.outputPowerDbm;
    }

    function formatAmplitude(dbmVal) {
      return state.units === 'dBc'
        ? `${dbmToDbc(dbmVal).toFixed(1)} dBc`
        : `${dbmVal.toFixed(1)} dBm`;
    }

    function getResidualFloorDbm() {
      const pDelta = state.outputPowerDbm - 43.0;
      return Math.max(-141.0, Math.min(-115.0, -126.8 + pDelta * 0.65));
    }

    // Interferencia externa en banda Rx (terminales uplink cercanos): canal de 5 MHz centrado en 910 MHz
    const RX_INTF_CENTER = 910.0;
    const RX_INTF_HALF_BW = 2.5;
    function imHitsInterference(freq) {
      return Math.abs(freq - RX_INTF_CENTER) <= RX_INTF_HALF_BW;
    }
    function interferenceLevelDbm(freq, tSec) {
      if (!state.rxInterference || state.portAttachment !== 'SUT') return -200;
      const excess = Math.max(0, Math.abs(freq - RX_INTF_CENTER) - (RX_INTF_HALF_BW - 0.5));
      return -96.0 - excess * 22 + Math.sin(tSec * 0.9) * 1.8 + (Math.random() - 0.5) * 1.2;
    }
    function powerSumDbm(a, b) {
      return 10 * Math.log10(Math.pow(10, a / 10) + Math.pow(10, b / 10));
    }

    // Dos fuentes de PIM en la misma línea (Surge a 3.5 m y jumper a 23.5 m): suma vectorial dependiente de la frecuencia.
    // A 910 MHz están en oposición de fase y se cancelan (falso PASS); Swept PIM revela las crestas.
    function multiSourcePimDbm(imFreqMhz, pDelta, orderPenalty) {
      const tau = 2 * (23.5 - 3.5) / (0.88 * 3e8);              // retardo diferencial ida y vuelta (s)
      const phi = 2 * Math.PI * (imFreqMhz - 910.0) * 1e6 * tau + Math.PI;
      const a1 = state.multiSurgeActive ? Math.pow(10, (-92.0 + pDelta * 2.7 + orderPenalty) / 20) : 0;
      const a2 = state.multiJumperActive ? Math.pow(10, (-94.5 + pDelta * 2.7 + orderPenalty + state.tapSpikeEnergy * 12) / 20) : 0;
      const re = a1 + a2 * Math.cos(phi);
      const im = a2 * Math.sin(phi);
      return 10 * Math.log10(re * re + im * im + Math.pow(10, getResidualFloorDbm() / 10));
    }

    // Cálculo instantáneo de PIM según conexión física, falla activa e interferencia externa
    function simulateInstantPimDbm(imFreqMhz, tSec) {
      const val = simulateSourcePimDbm(imFreqMhz, tSec);
      if (!isImInRxBand(imFreqMhz)) return val;
      const intf = interferenceLevelDbm(imFreqMhz, tSec);
      return intf > -150 ? powerSumDbm(val, intf) : val;
    }

    function simulateSourcePimDbm(imFreqMhz, tSec) {
      const floor = getResidualFloorDbm();
      const jitter = (Math.random() - 0.5) * 0.8;
      const pDelta = state.outputPowerDbm - 43.0;
      const orderPenalty = state.imdOrder === 3 ? 0 : (state.imdOrder === 5 ? -14 : -26);

      if (!isImInRxBand(imFreqMhz)) return -138.0 + jitter;

      // 1. Accesorios de calibración conectados directamente al puerto
      if (state.portAttachment === 'OPEN') {
        return -71.5; // Reflexión total / circuito abierto
      }
      if (state.portAttachment === 'LOW_PIM_LOAD') {
        return floor + jitter * 0.6; // ~ -126.8 dBm
      }
      if (state.portAttachment === 'STD_LOAD') {
        // Estándar Anritsu PN: 1091-403-R: -80.0 dBm @ 910 MHz con 2x43 dBm
        const slope = -Math.abs(imFreqMhz - 910.0) * 0.08;
        return -80.0 + pDelta * 2.8 + orderPenalty + slope + jitter * 0.25;
      }

      // 2. Sistema Radiante (SUT) conectado
      if (state.steelWoolOnRadome) {
        // La bolsa con lana de acero pegada en el radomo genera un foco fuerte de referencia (-78.5 dBm)
        return -78.5 + pDelta * 2.7 + orderPenalty + jitter * 0.4;
      }

      if (state.activeFaultType === 'NONE') {
        return floor + jitter;
      }

      if (state.activeFaultType === 'JUMPER_23_5M') {
        // Conector de jumper superior flojo a 23.5m: -92 dBm basal, pero salta a -76 dBm al golpear (Tap Test)
        const tapJump = state.tapSpikeEnergy * 16.5;
        const microSway = Math.sin(tSec * 2.1) * 1.1;
        return -91.5 + pDelta * 2.7 + orderPenalty + microSway + tapJump + jitter;
      }

      if (state.activeFaultType === 'STRUCTURAL_25M') {
        // PIM estructural en abrazaderas/mástil a 25.0 m: errático por viento/vibración estructural
        const windErratic = Math.sin(tSec * 3.7) * 3.8 + Math.cos(tSec * 1.4) * 2.4;
        return -86.5 + pDelta * 2.7 + orderPenalty + windErratic + state.tapSpikeEnergy * 6.0 + jitter;
      }

      if (state.activeFaultType === 'ANTENNA_INTERNAL') {
        // PIM interno en la red de alimentación de la antena (soldadura fría / RET): estable, casi no reacciona al golpeo
        return -88.5 + pDelta * 2.7 + orderPenalty + state.tapSpikeEnergy * 1.0 + jitter * 0.5;
      }

      if (state.activeFaultType === 'MULTI_SURGE_JUMPER') {
        return multiSourcePimDbm(imFreqMhz, pDelta, orderPenalty) + jitter * 0.5;
      }

      if (state.activeFaultType === 'DAMAGED_CABLE_14M') {
        // Feeder aplastado / con humedad a 14 m (sin conector): estático ~−102 dBm, sube al flexionar el cable
        return -102.0 + pDelta * 2.7 + orderPenalty + state.flexSpikeEnergy * 15.0 + state.tapSpikeEnergy * 1.5 + jitter * 0.6;
      }

      if (state.activeFaultType === 'EXTERNAL_HVAC_28_2M') {
        // PIM externo en conducto metálico HVAC a 28.2 m (3.2 m delante de antena):
        // Muy estable en el tiempo y NO cambia al golpear cables/conectores
        return -84.0 + pDelta * 2.6 + orderPenalty + jitter * 0.45;
      }

      return floor + jitter;
    }

    // Genera trazas de Swept PIM (Sweep #1 F1 fijo, Sweep #2 F2 fijo)
    function generateSweptTraces() {
      const steps = 65;
      const f1FixedArr = [];
      const f2FixedArr = [];
      for (let i = 0; i <= steps; i++) {
        const fRx = 890.0 + (i / steps) * (915.0 - 890.0);
        // Modulación suave por interacción de fase entre el conector de entrada y la falla remota
        const ripple = state.activeFaultType !== 'NONE' && state.activeFaultType !== 'MULTI_SURGE_JUMPER' && state.portAttachment === 'SUT'
          ? Math.sin((fRx - 890.0) * 0.65) * 3.2
          : 0;
        if (fRx >= 910.0) {
          f1FixedArr.push({ freq: fRx, dbm: simulateInstantPimDbm(fRx, i * 0.1) + ripple });
        }
        f2FixedArr.push({ freq: fRx, dbm: simulateInstantPimDbm(fRx, i * 0.1 + 0.5) - ripple * 0.8 });
      }
      state.sweptData = { f1Fixed: f1FixedArr, f2Fixed: f2FixedArr };
    }

    // Genera perfil espacial Distance-to-PIM™ (DTP) teniendo en cuenta vp configurado
    function generateDtpProfile() {
      const pts = state.dataPoints;
      const maxD = state.maxDistanceM;
      const vpCurrent = CABLE_DB[state.cableType].vp;
      const lossPerM = CABLE_DB[state.cableType].lossDbPerM;
      const pDelta = state.outputPowerDbm - 43.0;
      const floor = getResidualFloorDbm();
      const arr = [];

      // Físicamente el tiempo de ida y vuelta corresponde a una distancia eléctrica d_ref (calibrada a vp=0.880 en feeder)
      // Si el técnico cambia vp (por ejemplo a 1.000 para espacio libre), la escala espacial se ajusta proporcionalmente a vp/0.880
      const vpScale = vpCurrent / 0.880;

      let sources = [];
      if (state.portAttachment === 'LOW_PIM_LOAD') {
        sources = [{ dist: 1.5 * vpScale, dbm: floor + 1.5 }];
      } else if (state.portAttachment === 'STD_LOAD') {
        sources = [{ dist: 1.5 * vpScale, dbm: -80.0 + pDelta * 2.8 }];
      } else if (state.portAttachment === 'OPEN') {
        sources = [{ dist: 1.5 * vpScale, dbm: -71.5 }];
      } else {
        // Sistema Radiante (SUT):
        // Conector jumper inferior a 2.0 m, Surge Arrestor a 3.5 m, Jumper superior a 23.5 m, Antena/Radomo a 25.0 m
        sources.push({ dist: 2.0 * vpScale, dbm: -118.0 });
        sources.push({ dist: 3.5 * vpScale, dbm: -116.5 });

        if (state.steelWoolOnRadome) {
          // Lana de acero pegada exactamente en el radomo de la antena (25.0 m con vp=0.880)
          sources.push({ dist: 25.0 * vpScale, dbm: -78.5 + pDelta * 2.7 });
        }

        if (state.activeFaultType === 'JUMPER_23_5M') {
          sources.push({ dist: 23.5 * vpScale, dbm: -89.5 + pDelta * 2.7 + state.tapSpikeEnergy * 12 });
        } else if (state.activeFaultType === 'STRUCTURAL_25M') {
          // Falla justo en soporte/abrazadera detrás del radomo (25.0 m -> ΔX ≈ 0.0 m respecto al radomo)
          sources.push({ dist: 25.0 * vpScale, dbm: -85.5 + pDelta * 2.7 });
        } else if (state.activeFaultType === 'ANTENNA_INTERNAL') {
          // Fuente dentro de la antena: 1.0 m (eléctrico) antes del plano del radomo
          sources.push({ dist: 24.0 * vpScale, dbm: -87.5 + pDelta * 2.7 });
        } else if (state.activeFaultType === 'DAMAGED_CABLE_14M') {
          sources.push({ dist: 14.0 * vpScale, dbm: -100.5 + pDelta * 2.7 + state.flexSpikeEnergy * 14.0, width: 1.6 });
          sources.push({ dist: 25.0 * vpScale, dbm: -116.0 });
        } else if (state.activeFaultType === 'MULTI_SURGE_JUMPER') {
          if (state.multiSurgeActive) sources.push({ dist: 3.5 * vpScale, dbm: -92.0 + pDelta * 2.7 });
          if (state.multiJumperActive) sources.push({ dist: 23.5 * vpScale, dbm: -94.5 + pDelta * 2.7 + state.tapSpikeEnergy * 12 });
          sources.push({ dist: 25.0 * vpScale, dbm: -116.0 });
        } else if (state.activeFaultType === 'EXTERNAL_HVAC_28_2M') {
          // Antena en 25.0 m (lineal, -114 dBm) + Conducto HVAC externo 3.2 m por delante en el aire
          sources.push({ dist: 25.0 * vpScale, dbm: -114.0 });
          const externalAirDist = (25.0 * vpScale) + 3.2 * (vpCurrent / 1.000);
          sources.push({ dist: externalAirDist, dbm: -83.5 + pDelta * 2.6 });
        } else {
          sources.push({ dist: 25.0 * vpScale, dbm: -116.0 });
        }
      }

      for (let i = 0; i < pts; i++) {
        const d = (i / (pts - 1)) * maxD;
        let valLinear = Math.pow(10, (floor + (Math.random() - 0.5) * 1.8) / 10);

        sources.forEach(src => {
          const deltaD = Math.abs(d - src.dist);
          const width = src.width || 0.85;
          const mainLobe = Math.exp(-(deltaD * deltaD) / (2 * width * width));
          const sideLobe = 0.045 * Math.abs(Math.sin(deltaD * 2.8)) * Math.exp(-deltaD * 0.28);
          const atten = Math.min(d, 25.0) * lossPerM * 0.35;
          const peakLin = Math.pow(10, (src.dbm - atten) / 10);
          valLinear += peakLin * (mainLobe + sideLobe);
        });

        const dbm = Math.max(-138.0, Math.min(-70.0, 10 * Math.log10(valLinear)));
        arr.push({ dist: d, dbm });
      }
      state.dtpData = arr;
    }

    // Genera espectro Noise Floor (880–915 MHz) con Tx OFF
    function generateNoiseFloorSpectrum() {
      const pts = 140;
      const arr = [];
      for (let i = 0; i <= pts; i++) {
        const f = state.rxMin + (i / pts) * (state.rxMax - state.rxMin);
        let noise = -132.5 + (Math.random() - 0.5) * 2.4;
        const intf = interferenceLevelDbm(f, state.elapsedTime);
        if (intf > -150) noise = powerSumDbm(noise, intf);
        arr.push({ freq: f, dbm: noise });
      }
      state.noiseData = arr;
    }

    // Genera barrido Site Master™ Option 331 (DTF, Return Loss, VSWR)
    function generateCaaData() {
      state.caaData = generateCaaDataFor(state.caaSubMode);
    }

    function generateCaaDataFor(mode) {
      const pts = 160;
      const arr = [];
      const cableDamaged = state.activeFaultType === 'DAMAGED_CABLE_14M';
      const onLine = state.vnaAttachment === 'SUT';
      for (let i = 0; i <= pts; i++) {
        const ratio = i / pts;
        if (mode === 'DTF') {
          const d = ratio * state.maxDistanceM;
          let rl = -38.0 + (Math.random() - 0.5) * 1.5;
          // Mapa físico real de conectores de la estación base:
          // Jumper inferior (2.0 m), Surge Arrestor (3.5 m), Jumper superior (23.5 m), Antena (25.0 m)
          rl = Math.max(rl, -24.5 * Math.exp(-Math.pow(d - 2.0, 2) / 0.35) - 38 * (1 - Math.exp(-Math.pow(d - 2.0, 2) / 0.35)));
          rl = Math.max(rl, -22.0 * Math.exp(-Math.pow(d - 3.5, 2) / 0.35) - 38 * (1 - Math.exp(-Math.pow(d - 3.5, 2) / 0.35)));
          rl = Math.max(rl, -23.0 * Math.exp(-Math.pow(d - 23.5, 2) / 0.40) - 38 * (1 - Math.exp(-Math.pow(d - 23.5, 2) / 0.40)));
          rl = Math.max(rl, -16.5 * Math.exp(-Math.pow(d - 25.0, 2) / 0.55) - 38 * (1 - Math.exp(-Math.pow(d - 25.0, 2) / 0.55)));
          if (cableDamaged) {
            // Aplastamiento / humedad a 14 m: reflexión ancha sin conector asociado
            rl = Math.max(rl, -13.0 * Math.exp(-Math.pow(d - 14.0, 2) / 0.9) - 38 * (1 - Math.exp(-Math.pow(d - 14.0, 2) / 0.9)));
          }
          if (!onLine || !state.vnaCalOn) rl = vnaDtfPointDb(d, rl);
          arr.push({ x: d, rl: Math.min(0, rl), vswr: rlToVswr(rl) });
        } else {
          const f = state.caaStartMhz + ratio * (state.caaStopMhz - state.caaStartMhz);
          const rlLine = cableDamaged
            ? -12.5 + Math.sin(f * 0.9) * 2.0 + (Math.random() - 0.5) * 0.6
            : -23.5 + Math.sin(f * 0.28) * 2.0 + (Math.random() - 0.5) * 0.6;
          // Línea con CAL ON: modelo original (ya corregido). Estándares o CAL OFF: modelo vectorial del puerto.
          const g = onLine && state.vnaCalOn
            ? vnaPortGamma(f, rlLine)
            : vnaApplyPortErrors(vnaPortGamma(f, rlLine), f);
          const rl = onLine && state.vnaCalOn ? rlLine : 20 * Math.log10(Math.max(1e-6, cplxAbs(g)));
          arr.push({ x: f, rl: Math.min(0, rl), vswr: rlToVswr(Math.min(0, rl)), gRe: g.re, gIm: g.im });
        }
      }
      return arr;
    }

    // =========================================================================
    // 3B. MODELO VECTORIAL DEL PUERTO VNA RF OUT (OPT. 331) Y KITS OSL ANRITSU (OSLN50A-8 / OSLNF50A-8)
    // =========================================================================
    const cplx = (re, im = 0) => ({ re, im });
    const cplxPolar = (mag, ang) => ({ re: mag * Math.cos(ang), im: mag * Math.sin(ang) });
    const cplxAdd = (a, b) => ({ re: a.re + b.re, im: a.im + b.im });
    const cplxSub = (a, b) => ({ re: a.re - b.re, im: a.im - b.im });
    const cplxMul = (a, b) => ({ re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re });
    const cplxDiv = (a, b) => { const d = b.re * b.re + b.im * b.im; return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d }; };
    const cplxAbs = (a) => Math.hypot(a.re, a.im);
    const cplxArgDeg = (a) => Math.atan2(a.im, a.re) * 180 / Math.PI;
    const SPEED_OF_LIGHT = 299792458;

    // Γ real de cada extremo del kit combinado en el plano de referencia (Type N)
    function vnaStandardGamma(std, fMhz) {
      const kit = VNA_CAL_KITS[state.vnaKit];
      const w = 2 * Math.PI * fMhz * 1e6;
      // Ida y vuelta por el offset de Open y Short: giro horario (capacitivo en el Open)
      const thetaOffset = 2 * w * (kit.offsetMm / 1000) / SPEED_OF_LIGHT;
      if (std === 'OPEN') {
        const x = w * kit.openFringeFf * 1e-15 * 50; // ωC·Z0 de la capacidad de borde del Open
        return cplxMul(cplxDiv(cplx(1, -x), cplx(1, x)), cplxPolar(0.998, -thetaOffset));
      }
      if (std === 'SHORT') return cplxPolar(0.998, Math.PI - thetaOffset);
      // LOAD 50 Ω: RL ≈ 46 dB en baja frecuencia, empeora suavemente hacia el límite del kit
      const rlLoad = 46.0 - 6.0 * Math.min(1.5, fMhz / kit.maxMhz);
      return cplxPolar(Math.pow(10, -rlLoad / 20), 0.9 + fMhz * 0.0021);
    }

    // Γ real en el plano del puerto: estándar del kit o línea (SUT) de ~25 m (vp 0.88) hasta la antena
    function vnaPortGamma(fMhz, rlLineDb) {
      if (state.vnaAttachment === 'SUT') {
        const lineM = 25.0 / 0.88;
        return cplxPolar(Math.pow(10, rlLineDb / 20), -4 * Math.PI * fMhz * 1e6 * lineM / SPEED_OF_LIGHT);
      }
      return vnaStandardGamma(state.vnaAttachment, fMhz);
    }

    // Errores sistemáticos del puerto sin corregir (modelo de 3 términos de 1 puerto)
    function vnaRawErrorTerms(fMhz) {
      const fG = fMhz / 1000;
      return {
        e00: cplxPolar(0.050 + 0.012 * fG, 1.1 + 2.4 * fG),          // directividad ≈ −25 dB
        e11: cplxPolar(0.11 + 0.02 * fG, -0.7 - 3.1 * fG),           // adaptación de fuente ≈ −19 dB
        e10e01: cplxPolar(0.92 - 0.03 * fG + 0.02 * Math.sin(fMhz * 0.021),
          -4 * Math.PI * fMhz * 1e6 * 0.21 / SPEED_OF_LIGHT)          // seguimiento: 21 cm eléctricos internos
      };
    }

    // Γ medido: CAL OFF → Γm = e00 + e10e01·Γ / (1 − e11·Γ); CAL ON → Γ + residuo (> 42 dB, Data Sheet)
    function vnaApplyPortErrors(g, fMhz) {
      if (state.vnaCalOn) return cplxAdd(g, cplxPolar(0.004, 0.4 + fMhz * 0.013));
      const t = vnaRawErrorTerms(fMhz);
      return cplxAdd(t.e00, cplxDiv(cplxMul(t.e10e01, g), cplxSub(cplx(1), cplxMul(t.e11, g))));
    }

    // DTF con un estándar conectado o con CAL OFF
    function vnaDtfPointDb(d, rlLineDb) {
      const cal = state.vnaCalOn;
      const ripple = 0.6 + 0.4 * Math.sin(d * 2.7 + 0.5);
      if (state.vnaAttachment === 'SUT') {
        // Sin corrección: la directividad levanta el suelo, el desajuste del puerto deja un eco a ~0.1 m
        // y el seguimiento distorsiona la altura de las reflexiones
        const lin = Math.pow(10, rlLineDb / 20) * (0.9 + 0.08 * Math.sin(d * 1.9)) + 0.045 * ripple +
          0.08 * Math.exp(-Math.pow(d - 0.12, 2) / 0.08);
        return 20 * Math.log10(lin);
      }
      // Estándar en el puerto: toda la reflexión está en el plano de referencia (0 m), nada más allá
      const peakPos = cal ? 0.0 : 0.12;
      const peakMag = state.vnaAttachment === 'LOAD' ? (cal ? 0.005 : 0.05) : (cal ? 0.998 : 0.93);
      const lobe = Math.exp(-Math.pow(d - peakPos, 2) / (2 * 0.35 * 0.35));
      const side = 0.012 * peakMag * Math.abs(Math.sin(d * 4.1)) * Math.exp(-d * 0.3);
      const floor = (cal ? 0.004 : 0.045 * ripple) * (1 + (Math.random() - 0.5) * 0.3);
      return 20 * Math.log10(floor + peakMag * lobe + side);
    }

    // Criterio de aceptación de línea (Guía Técnica de Campo): RL mejor que −18 dB / VSWR < 1.30
    const RL_LIMIT_DB = -18.0;
    function caaWorstRlDb() {
      return state.caaData.reduce((a, p) => p.rl > a ? p.rl : a, -60);
    }
    function caaLineFails() {
      return caaWorstRlDb() > RL_LIMIT_DB;
    }

    function rlToVswr(rlDb) {
      const gamma = Math.pow(10, -Math.max(0.1, Math.abs(rlDb)) / 20);
      return (1 + gamma) / Math.max(0.01, (1 - gamma));
    }

    // Validez de la calibración (Guía Técnica de Campo 5.D): máx. 12 h y |T − Tcal| ≤ 20 °C
    const CAL_MAX_HOURS = 12;
    const CAL_MAX_DELTA_T = 20;
    function checkCalibrationValidity() {
      if (!state.calibrated || state.calExpiry) return;
      let reason = null;
      if (state.hoursSinceCal >= CAL_MAX_HOURS) reason = 'TIME';
      else if (Math.abs(state.currentTemp - state.calTemp) > CAL_MAX_DELTA_T) reason = 'TEMP';
      if (!reason) return;
      state.calibrated = false;
      state.calCoefficientsValid = false;
      state.calExpiry = reason;
      state.warningMessage = reason === 'TIME'
        ? 'Calibration Expired (> 12 h) — stop RF and recalibrate (Shift + Cal)'
        : `Calibration Expired (ΔT = ${(state.currentTemp - state.calTemp).toFixed(1)} °C > ±20 °C) — stop RF and recalibrate`;
      playTone(520, 0.25, 'sawtooth', 0.08);
      showToast(reason === 'TIME' ? 'Han pasado 12 h desde la calibración: ya no es válida.' : 'La temperatura interna ha variado más de ±20 °C respecto a la de calibración.', { kind: 'warn', title: 'Calibración caducada' });
      evaluateTrainingProgress();
    }

    function markCalibrationDone() {
      state.calibrated = true;
      state.calCoefficientsValid = true;
      state.calExpiry = null;
      state.hoursSinceCal = 0;
      state.calTemp = state.currentTemp;
      if (state.warningMessage.startsWith('Calibration')) state.warningMessage = '';
    }

    function calibrationStatusText() {
      if (state.calibrated) return 'On';
      if (state.calExpiry === 'TIME') return 'Expired (12 h)';
      if (state.calExpiry === 'TEMP') return 'Expired (ΔT)';
      return 'Off';
    }

