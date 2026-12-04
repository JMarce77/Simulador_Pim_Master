
    // =========================================================================
    // 1. BASE DE DATOS DE CABLES Y ESTADO GLOBAL DEL SIMULADOR
    // =========================================================================
    const CABLE_DB = {
      'LDF4-50A': { name: 'LDF4-50A (1/2")', vp: 0.880, lossDbPerM: 0.073 },
      'FSJ2-50':  { name: 'FSJ2-50 (3/8")',  vp: 0.830, lossDbPerM: 0.133 },
      'AIRE':     { name: 'Aire / Espacio Libre', vp: 1.000, lossDbPerM: 0.000 }
    };

    // Fotos de los elementos de calibración (extraídas de los PDF de Anritsu incluidos en "Manual_Pim Master Anritsu")
    const CAL_IMG = {
      std: 'assets/img/cal_std.jpg',
      load: 'assets/img/cal_load.jpg',
      stdLoadOnPort: 'assets/img/cal_stdLoadOnPort.jpg',
      port: 'assets/img/cal_port.jpg',
    };
    const CAL_IMG_INFO = {
      std: 'Estándar PIM 7/16 DIN (−80 dBm). Foto de ejemplo: la etiqueta indica frecuencia y nivel de cada modelo.',
      load: 'Carga de Bajo PIM 2000-1749-R (≤ −160 dBc con 2 × 20 W).',
      stdLoadOnPort: 'Estándar PIM + Carga montados en el PIM Test Port (apretar a 25 N·m).',
      port: 'PIM Test Port 7/16 DIN (f) sin nada conectado.'
    };
    const CAL_IMG_LABEL = {
      std: 'Estándar PIM −80 dBm',
      load: 'Carga Bajo PIM 2000-1749-R',
      stdLoadOnPort: 'Estándar + Carga en el puerto',
      port: 'PIM Test Port abierto'
    };
    // Componentes de calibración Anritsu de 50 Ω para la Opt. 331 (MW82119B Technical Data Sheet, «Calibration Components»):
    // Open/Short/Load en una pieza (tee OSL). No soportan la potencia del test PIM: solo para barrido de cable y antena.
    // El puerto VNA RF OUT es Type N hembra: rosca directamente el OSLN50A-8 (N macho); el OSLNF50A-8 (N hembra) es
    // para el extremo N macho de un cable de extensión de puerto. Offset y capacidad de borde: valores aproximados
    // del simulador (las definiciones reales de cada componente están en el firmware del equipo).
    const VNA_CAL_KITS = {
      'OSLN50A-8':  { name: 'Anritsu OSLN50A-8',  desc: 'High Performance', maxMhz: 8000, rangeText: 'DC–8 GHz', connector: 'Type N (m)', matesRfOut: true,  offsetMm: 5.0, openFringeFf: 9.0 },
      'OSLNF50A-8': { name: 'Anritsu OSLNF50A-8', desc: 'High Performance', maxMhz: 8000, rangeText: 'DC–8 GHz', connector: 'Type N (f)', matesRfOut: false, offsetMm: 5.0, openFringeFf: 9.0 }
    };
    // Site Master Opt. 331 del MW82119B: 2 MHz – 3 GHz (Technical Data Sheet)
    const VNA_SPEC_MIN_MHZ = 2.0;
    const VNA_SPEC_MAX_MHZ = 3000.0;

    function calImgHtml(keys, heightClass = 'h-16') {
      return `<div class="flex flex-wrap items-end gap-2">` + keys.map(k => `
        <figure class="flex flex-col items-center bg-white rounded border border-slate-400 p-1 max-w-[140px]">
          <img src="${CAL_IMG[k]}" alt="${CAL_IMG_INFO[k]}" title="${CAL_IMG_INFO[k]}" class="${heightClass} w-auto object-contain" draggable="false" />
          <figcaption class="text-[9px] leading-tight text-slate-700 text-center mt-0.5">${CAL_IMG_LABEL[k]}</figcaption>
        </figure>`).join('') + `</div>`;
    }

    const state = {
      poweredOn: true,
      shiftActive: false,
      audioBeep: true,

      // Modos del equipo
      appMode: 'PIM',        // 'PIM' | 'CAA'
      pimSubMode: 'TIME',    // 'TIME' | 'SWEPT' | 'DTP' | 'NOISE'
      caaSubMode: 'DTF',     // 'VSWR' | 'RL' | 'DTF' | 'SMITH'
      noiseView: 'SPECTRUM', // 'SPECTRUM' | 'TIME'
      activeMainMenu: 'MEAS',// 'FREQ' | 'AMP' | 'SETUP' | 'MEAS' | 'MARKER'

      // Parámetros RF E-GSM 900 MHz (Option 0900)
      f1: 935.0,
      f2: 960.0,
      rxMin: 880.0,
      rxMax: 915.0,
      imdOrder: 3,
      outputPowerDbm: 43.0, // 20 W
      traceMode: 'FAST',    // Setup > Trace Mode: 'FAST' | 'LOW_NOISE' (Measurement Guide 3-2)
      lowNoiseBuffer: [],   // muestras acumuladas para el siguiente punto en Low Noise
      testDuration: 30,     // Setup > Test Duration: 1–1200 s (Measurement Guide, cap. 3)
      elapsedTime: 0,
      isMeasuring: false,

      // Amplitud y Límites
      units: 'dBm',
      refLevelDbm: -70.0,
      scaleDbPerDiv: 8.0,
      limitOn: true,
      limitLineDbm: -100.0, // -100 dBm / -143 dBc
      limitAlarm: true,

      // Calibración
      calibrated: true,
      calWizardStep: 0, // 0=inactivo, 1=Std+Load, 2=Load, 3=Open
      calTemp: 39.5,
      currentTemp: 41.2,
      calCoefficientsValid: true, // Hay coeficientes de calibración válidos almacenados
      calExpiry: null,            // null | 'TIME' (> 12 h) | 'TEMP' (|ΔT| > 20 °C)
      hoursSinceCal: 0,           // Horas simuladas desde la última calibración
      ambientOffset: 0,           // Calentamiento extra por sol en azotea (°C)
      safetyViolations: 0,        // Intentos de desconexión con RF ON

      // DTP y Site Master Option 331
      cableType: 'LDF4-50A',
      maxDistanceM: 35.0,
      dataPoints: 256,
      savedDtfTrace: null,        // Trazado DTF guardado desde Option 331
      savedDtpTrace: null,        // Trazado DTP guardado (ej. con lana de acero)
      savedDtpCable: null,        // Cable/vp con el que se guardó la traza de referencia
      traceOverlayMode: 'OFF',    // 'OFF' | 'DTP' | 'DTF'

      // Puerto vectorial VNA RF OUT (Opt. 331, Type N hembra) y calibración OSL de 1 puerto
      caaStartMhz: 880.0,         // Site Master: Start Freq del barrido RL / VSWR / Smith
      caaStopMhz: 960.0,          // Site Master: Stop Freq
      vnaKit: 'OSLN50A-8',        // Kit OSL Anritsu en el banco: 'OSLN50A-8' | 'OSLNF50A-8'
      vnaAttachment: 'SUT',       // Extremo roscado en VNA RF OUT: 'OPEN' | 'SHORT' | 'LOAD' | 'SUT'
      vnaCalOn: true,             // CAL ON/OFF (corrección OSL de 1 puerto)
      vnaCalKit: 'OSLN50A-8',     // Kit con el que se hizo la última calibración OSL
      vnaCalRange: { start: 880.0, stop: 960.0 }, // Rango de frecuencias calibrado
      vnaCalWizardOpen: false,    // Asistente OSL (tecla 2 Cal) abierto
      vnaCalMeasured: { OPEN: false, SHORT: false, LOAD: false },
      vnaCalError: '',            // Último aviso del asistente OSL

      // Marcadores (M1, M2, M3)
      markers: [
        { id: 1, active: true, xNorm: 0.67, label: 'M1' },
        { id: 2, active: false, xNorm: 0.71, label: 'M2' },
        { id: 3, active: false, xNorm: 0.20, label: 'M3' }
      ],
      selectedMarkerIdx: 0,
      deltaMode: false,

      // Datos de gráficas
      timeHistory: [],
      instPimDbm: -127.0,
      peakPimDbm: -126.5,
      hasMeasured: false,   // true cuando hay una medición en el modo actual
      sweptData: { f1Fixed: [], f2Fixed: [] },
      dtpData: [],
      noiseData: [],
      caaData: [],

      // Estado físico del sitio (SUT) y accesorios conectados al puerto
      portAttachment: 'SUT', // 'STD_LOAD' | 'LOW_PIM_LOAD' | 'OPEN' | 'SUT'
      activeFaultType: 'JUMPER_23_5M', // 'NONE' | 'JUMPER_23_5M' | 'STRUCTURAL_25M' | 'EXTERNAL_HVAC_28_2M'
      steelWoolOnRadome: false,
      rxInterference: false,      // Interferencia externa (terminal uplink) en banda Rx
      multiSurgeActive: false,    // Escenario multi-fuente: protector Surge con PIM
      multiJumperActive: false,   // Escenario multi-fuente: jumper superior con PIM
      connectorsCleaned: false,   // Verificación diaria: conectores limpiados
      tapsDuringRun: 0,           // Golpeos realizados durante la medición en curso
      flexSpikeEnergy: 0,         // Energía del último flexionado de cable (decae con el tiempo)
      flexDuringRun: 0,           // Flexiones realizadas durante la medición en curso
      tapSpikeEnergy: 0,
      tapTestPerformed: false,
      warningMessage: '',

      // Historial
      savedMeasurements: [],

      // Motor de Entrenamiento Guiado
      trainingPanelVisible: true,
      activeScenarioIdx: 1,
      currentStepIdx: 0,
      completedSteps: {}, // { '1_0': true, ... }
      score: 0
    };

