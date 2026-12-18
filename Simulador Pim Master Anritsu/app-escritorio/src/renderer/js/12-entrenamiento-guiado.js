    // =========================================================================
    // 12. MOTOR DE ENTRENAMIENTO GUIADO CON VERIFICACIÓN AUTOMÁTICA DE CADA PASO
    // =========================================================================
    const TRAINING_SCENARIOS = [
      {
        id: 0,
        title: 'Escenario 0: Calibración 1-Puerto (PIM + OSL Site Master) y Verificación Residual',
        briefing: 'Practica la secuencia oficial de calibración de 1-puerto en el MW82119B-0900 usando el Estándar PIM (PN: 1091-403-R), la Carga de Bajo PIM y Circuito Abierto antes de medir una estación base. Después calibra el puerto VNA RF OUT del Site Master (Opt. 331) con el kit OSL de Anritsu (OSLN50A-8: Open, Short y Load en una sola pieza, Type N macho) y verifica la carga.',
        setupFn: () => {
          state.calibrated = false;
          state.calCoefficientsValid = false;
          state.calWizardStep = 0;
          state.activeFaultType = 'NONE';
          state.steelWoolOnRadome = false;
          state.vnaCalOn = false;
          setVnaAttachment('SUT');
          setPortAttachment('SUT');
          setPimSubMode('TIME');
        },
        steps: [
          {
            title: 'Paso 1: Abrir Asistente de Calibración',
            desc: 'Pulsa <strong>Shift</strong> + <strong>Cal (2)</strong> en el teclado físico (o <em>Setup → Calibrate PIM</em>) para iniciar la calibración.',
            hint: 'Haz clic en la tecla azul "Shift" del panel derecho y luego en la tecla "2 (Cal)".',
            check: () => state.calWizardStep >= 1
          },
          {
            title: 'Paso 2: Conectar Estándar PIM + Carga y pulsar Enter',
            desc: 'En el panel inferior conecta <strong>Estándar PIM + Carga</strong> y pulsa <strong>Enter</strong> en el equipo.' + calImgHtml(['std', 'load', 'stdLoadOnPort'], 'h-20'),
            hint: 'Selecciona "Estándar PIM + Carga" en el banco de conexiones y pulsa "Enter".',
            check: () => state.calWizardStep >= 2
          },
          {
            title: 'Paso 3: Conectar Solo Carga de Bajo PIM y pulsar Enter',
            desc: 'Retira el estándar conectando <strong>Solo Carga Bajo PIM</strong> (≤ −160 dBc ≈ −117 dBm con 2 × 20 W) y pulsa <strong>Enter</strong>.' + calImgHtml(['load'], 'h-20'),
            hint: 'Selecciona "Solo Carga Bajo PIM" y pulsa "Enter".',
            check: () => state.calWizardStep >= 3
          },
          {
            title: 'Paso 4: Dejar Puerto Abierto (Open) y finalizar con Enter',
            desc: 'Selecciona <strong>Puerto Abierto (Open)</strong> y pulsa <strong>Enter</strong> hasta ver <em>Calibration On</em>.' + calImgHtml(['port'], 'h-20'),
            hint: 'Selecciona "Puerto Abierto (Open)" y pulsa "Enter".',
            check: () => state.calibrated === true && state.calWizardStep === 0
          },
          {
            title: 'Paso 5: Site Master — abrir la calibración OSL con la tecla 2 Cal',
            desc: 'Pasa a <strong>Site Master 331</strong> (Return Loss, VSWR, DTF o Smith Chart) y pulsa <strong>Shift → Cal (2)</strong> —o directamente <strong>2 (Cal)</strong>— para abrir <em>Start Cal</em> (OSL, Standard) del <strong>VNA RF OUT</strong>. La traza sin calibrar (<em>CAL OFF</em>) arrastra los errores de directividad, adaptación y seguimiento del puerto.',
            hint: 'Measurements → "Site Master 331" y pulsa la tecla "2 (Cal)" del teclado físico.',
            check: () => state.appMode === 'CAA' && state.vnaCalWizardOpen
          },
          {
            title: 'Paso 6: Medir OPEN, SHORT y LOAD del kit Anritsu hasta CAL ON',
            desc: 'En el banco <strong>1B (VNA RF OUT)</strong> rosca cada extremo del <strong>OSLN50A-8</strong> y pulsa <strong>Enter</strong>: <strong>🟢 OPEN</strong> → <strong>🔴 SHORT</strong> → <strong>🔵 LOAD</strong>. Con los tres, el equipo pasa a <strong>CAL ON</strong> (<em>ON, Standard</em>). <em>El OSLNF50A-8 es N hembra y no rosca en el puerto: se usa al final de un cable de extensión.</em>',
            hint: 'Pulsa "🟢 OSLN50A-8: Puerto OPEN" y Enter; repite con SHORT y LOAD.',
            check: () => state.vnaCalOn && VNA_STD_ORDER.every(s => state.vnaCalMeasured[s])
          },
          {
            title: 'Paso 7: Verificar la calibración con la carga — Return Loss > 38 dB',
            desc: 'Deja roscada la <strong>LOAD (50 Ω)</strong>, cierra el asistente y pulsa <strong>Measure Sweep</strong> en <strong>Return Loss</strong> (o VSWR / Smith Chart): con <strong>CAL ON</strong> la carga queda por debajo de <strong>−38 dB</strong> (centro de la carta de Smith).',
            hint: 'Con "🔵 Puerto LOAD" conectado: "Return Loss" → "Measure Sweep".',
            check: () => state.appMode === 'CAA' && state.caaSubMode !== 'DTF' && state.isMeasuring && state.vnaCalOn &&
              state.vnaAttachment === 'LOAD' && state.caaData.length > 0 && caaWorstRlDb() < -38
          }
        ]
      },
      {
        id: 1,
        title: 'Escenario 1: PIM en Conector de Jumper Superior (23.5 m)',
        briefing: 'Un sector E-GSM 900 presenta degradación de uplink. Sigue el protocolo completo: barrido previo de línea (DTF), verificación de Noise Floor, detección dinámica con Tap Test, localización en DTP a 23.5 m y reparación con torque a 25 N·m.',
        setupFn: () => {
          state.calibrated = true;
          state.activeFaultType = 'JUMPER_23_5M';
          state.steelWoolOnRadome = false;
          state.tapTestPerformed = false;
          state.savedDtfTrace = null;
          state.traceOverlayMode = 'OFF';
          state.cableType = 'LDF4-50A';
          setPortAttachment('SUT');
          setPimSubMode('TIME');
        },
        steps: [
          {
            title: 'Paso 1: Verificar Calibration On y Sistema Radiante (SUT)',
            desc: 'Asegúrate de tener <strong>Calibration On</strong> y conectado el <strong>Sistema Radiante (SUT)</strong> en el puerto 7/16 DIN.',
            hint: 'Comprueba en la barra superior del chasis que dice "Conectado: Sistema Radiante (SUT)".',
            check: () => state.calibrated && state.portAttachment === 'SUT'
          },
          {
            title: 'Paso 2: Barrido previo Site Master (Option 331) y Guardar DTF',
            desc: 'Ve a <strong>Menu → Site Master → Distance-to-Fault</strong> (o tecla lateral <em>Site Master 331</em>), mide y pulsa <strong>Guardar DTF</strong>.',
            hint: 'Pulsa "Site Master 331" en el submenú derecho y luego pulsa "Guardar DTF" para almacenar el mapa de conectores.',
            check: () => state.savedDtfTrace !== null
          },
          {
            title: 'Paso 3: Verificar Noise Floor en Banda Rx (Tx OFF)',
            desc: 'Vuelve a <strong>PIM Analyzer → Measurements → Noise Floor</strong> y pulsa <strong>Test (Measure)</strong> para confirmar ausencia de interferencia externa.',
            hint: 'Regresa a PIM Analyzer, selecciona "Noise Floor" y activa "Test (Measure)".',
            check: () => state.appMode === 'PIM' && state.pimSubMode === 'NOISE' && state.isMeasuring
          },
          {
            title: 'Paso 4: PIM vs. Time + Golpear Conector (Tap Test)',
            desc: 'Selecciona <strong>PIM vs. Time</strong>, activa <strong>Test (Measure)</strong> y pulsa <strong>Golpear Conector (Tap Test)</strong> detectando el fallo (FAIL).',
            hint: 'Cambia a "PIM vs. Time", pulsa "Test" y haz clic en "🔨 Golpear Conector (Tap Test)".',
            check: () => state.appMode === 'PIM' && state.pimSubMode === 'TIME' && state.isMeasuring && state.tapTestPerformed && state.activeFaultType === 'JUMPER_23_5M'
          },
          {
            title: 'Paso 5: Localizar a 23.5 m en Distance-to-PIM + Overlay DTF',
            desc: 'Ve a <strong>Distance-to-PIM</strong> con cable <strong>LDF4-50A (vp=0.880)</strong> y activa <strong>Trace Overlay → DTF</strong> para comprobar la coincidencia a 23.5 m.',
            hint: 'Selecciona "Distance-to-PIM" y pulsa "Trace Overlay" hasta que muestre DTF en cyan.',
            check: () => state.appMode === 'PIM' && state.pimSubMode === 'DTP' && state.cableType === 'LDF4-50A' && state.traceOverlayMode === 'DTF'
          },
          {
            title: 'Paso 6: Limpiar/Torquear Jumper (25 N·m) y Certificar PASS',
            desc: 'Pulsa <strong>🔧 Limpiar/Torquear Jumper (25 N·m)</strong> y ejecuta <strong>PIM vs. Time</strong> confirmando resultado <strong>PASS</strong> (&lt; −100 dBm).',
            hint: 'Aplica "Limpiar/Torquear Jumper (25 N·m)" y mide en "PIM vs. Time" hasta ver PASS en verde. Si ya estabas midiendo, pulsa "Test" para detener y otra vez para reiniciar el Peak Hold.',
            check: () => isPassCertified()
          }
        ]
      },
      {
        id: 2,
        title: 'Escenario 2: PIM Estructural en Mástil / Abrazaderas (25.0 m)',
        briefing: 'El sitio presenta PIM errático provocado por abrazaderas flojas y herrajes oxidados detrás de la antena. Usa el método de referencia con Lana de Acero en el radomo para confirmar ΔX ≈ 0.0 m y corrige los herrajes. La lana de acero se coloca y se retira con la RF apagada (Test → Off).',
        setupFn: () => {
          state.calibrated = true;
          state.activeFaultType = 'STRUCTURAL_25M';
          state.steelWoolOnRadome = false;
          state.savedDtpTrace = null;
          state.savedDtpCable = null;
          state.traceOverlayMode = 'OFF';
          state.cableType = 'LDF4-50A';
          setPortAttachment('SUT');
          setPimSubMode('TIME');
        },
        steps: [
          {
            title: 'Paso 1: Detectar PIM Errático / FAIL en PIM vs. Time',
            desc: 'Con el SUT conectado, ejecuta <strong>Test (Measure)</strong> en <strong>PIM vs. Time</strong> y observa la inestabilidad de nivel (&gt; −100 dBm).',
            hint: 'Pulsa el botón superior derecho "Test (Measure / Off)" en PIM vs. Time.',
            check: () => state.appMode === 'PIM' && state.pimSubMode === 'TIME' && state.isMeasuring && state.peakPimDbm > state.limitLineDbm
          },
          {
            title: 'Paso 2: Ir a Distance-to-PIM y fijar vp = 1.000 (Aire)',
            desc: 'Cambia a <strong>Distance-to-PIM (DTP)</strong> y, en el menú inferior <em>Distance</em>, selecciona <strong>vp = 1.000 (Aire)</strong>. La referencia y la medición deben hacerse con el <strong>mismo vp</strong>.',
            hint: 'Entra en "Distance-to-PIM", abre el menú inferior "Distance" y pulsa "vp = 1.000 (Aire)".',
            check: () => state.appMode === 'PIM' && state.pimSubMode === 'DTP' && state.cableType === 'AIRE'
          },
          {
            title: 'Paso 3: Pegar Lana de Acero en Radomo y Guardar Traza de Referencia',
            desc: 'Pulsa <strong>🧶 Pegar Lana de Acero en Radomo</strong>, mide y pulsa <strong>Guardar Traza</strong> (activa <em>Trace Overlay → DTP</em>) con vp = 1.000.',
            hint: 'Con vp = 1.000, coloca la lana de acero y pulsa "Guardar Traza" en el submenú derecho.',
            check: () => state.appMode === 'PIM' && state.pimSubMode === 'DTP' && state.steelWoolOnRadome && state.traceOverlayMode === 'DTP' && state.savedDtpTrace !== null && state.savedDtpCable === 'AIRE'
          },
          {
            title: 'Paso 4: Retirar Lana de Acero y verificar ΔX ≈ 0 m',
            desc: 'Pulsa <strong>📤 Retirar Lana de Acero</strong> manteniendo vp = 1.000 y comprueba en la cabecera que <strong>ΔX ≈ 0.0 m</strong>: la fuente está en el plano de la antena (herrajes/abrazaderas).',
            hint: 'Retira la lana de acero sin cambiar el vp y mira la lectura Δ1 de la cabecera superior.',
            check: () => {
              const d = computeDeltaDtpAuto();
              return state.appMode === 'PIM' && state.pimSubMode === 'DTP' && !state.steelWoolOnRadome && state.cableType === 'AIRE' && state.savedDtpCable === 'AIRE' && d && d.deltaX !== null && Math.abs(d.deltaX) < 0.6;
            }
          },
          {
            title: 'Paso 5: Reapretar Abrazaderas Estructurales y Confirmar PASS',
            desc: 'Pulsa <strong>🔩 Reapretar Abrazaderas Mástil</strong> y mide en <strong>PIM vs. Time</strong> para certificar <strong>PASS</strong>.',
            hint: 'Aplica "Reapretar Abrazaderas Mástil" y ejecuta "PIM vs. Time". Si ya estabas midiendo, pulsa "Test" para detener y otra vez para reiniciar el Peak Hold.',
            check: () => isPassCertified()
          }
        ]
      },
      {
        id: 3,
        title: 'Escenario 3: PIM Externo en Azotea (Conducto HVAC) con Lana de Acero',
        briefing: 'El enlace coaxial está perfecto, pero un conducto metálico de aire acondicionado (HVAC) situado a 3.2 m frente a la antena re-irradia IM3. Aísla la distancia externa con lana de acero + vp=1.000 y mitígalo con manta absorbente RF. La lana de acero se coloca y se retira con la RF apagada (Test → Off).',
        setupFn: () => {
          state.calibrated = true;
          state.activeFaultType = 'EXTERNAL_HVAC_28_2M';
          state.steelWoolOnRadome = false;
          state.tapTestPerformed = false;
          state.savedDtpTrace = null;
          state.savedDtpCable = null;
          state.traceOverlayMode = 'OFF';
          state.cableType = 'LDF4-50A';
          setPortAttachment('SUT');
          setPimSubMode('TIME');
        },
        steps: [
          {
            title: 'Paso 1: Confirmar PIM Constante (Estático + Tap Test) en PIM vs. Time',
            desc: 'Ejecuta <strong>PIM vs. Time</strong> y aplica <strong>Tap Test</strong>: notarás un FAIL constante (~−84 dBm) que no cambia al golpear cables.',
            hint: 'Inicia "Test (Measure)" en PIM vs. Time y pulsa "🔨 Golpear Conector (Tap Test)".',
            check: () => state.appMode === 'PIM' && state.pimSubMode === 'TIME' && state.isMeasuring && state.tapTestPerformed
          },
          {
            title: 'Paso 2: Ir a Distance-to-PIM y fijar Prop Velocity vp = 1.000',
            desc: 'Cambia a <strong>Distance-to-PIM</strong> y configura <strong>vp = 1.000 (Aire)</strong> en el menú <em>Distance</em>: la distancia más allá de la antena se recorre por el aire, y la referencia y la medición deben usar el mismo vp.',
            hint: 'Entra en "Distance-to-PIM", abre el menú inferior "Distance" y pulsa "vp = 1.000 (Aire)".',
            check: () => state.appMode === 'PIM' && state.pimSubMode === 'DTP' && state.cableType === 'AIRE'
          },
          {
            title: 'Paso 3: Marcar Radomo con Lana de Acero y Guardar Traza DTP',
            desc: 'Con vp = 1.000, pulsa <strong>🧶 Pegar Lana de Acero en Radomo</strong> y guarda la traza con <strong>Guardar Traza</strong>.',
            hint: 'Coloca la lana de acero y pulsa "Guardar Traza" en el submenú derecho.',
            check: () => state.appMode === 'PIM' && state.pimSubMode === 'DTP' && state.steelWoolOnRadome && state.traceOverlayMode === 'DTP' && state.savedDtpTrace !== null && state.savedDtpCable === 'AIRE'
          },
          {
            title: 'Paso 4: Retirar Lana de Acero y verificar ΔX = +3.2 m delante de la Antena',
            desc: 'Pulsa <strong>📤 Retirar Lana de Acero</strong>, ejecuta <strong>Test (Measure)</strong> en DTP y comprueba en la cabecera superior que <strong>Δ1 muestra ΔX ≈ +3.2 m</strong> (conducto HVAC).',
            hint: 'Retira la lana de acero sin cambiar el vp y pulsa "Test (Measure)" para comparar la traza activa con la referencia blanca.',
            check: () => {
              const d = computeDeltaDtpAuto();
              return state.appMode === 'PIM' && state.pimSubMode === 'DTP' && state.isMeasuring && !state.steelWoolOnRadome && state.cableType === 'AIRE' && state.savedDtpCable === 'AIRE' && d && d.deltaX !== null && Math.abs(d.deltaX - 3.2) < 0.6;
            }
          },
          {
            title: 'Paso 5: Instalar Manta Absorbente RF (PIM Blanket) y Certificar PASS',
            desc: 'Pulsa <strong>🛡️ Manta RF en Conducto HVAC</strong> y mide en <strong>PIM vs. Time</strong> confirmando <strong>PASS</strong> (&lt; −100 dBm).',
            hint: 'Haz clic en "Manta RF en Conducto HVAC" y luego mide en "PIM vs. Time". Si ya estabas midiendo, pulsa "Test" para detener y otra vez para reiniciar el Peak Hold.',
            check: () => isPassCertified()
          }
        ]
      },
      {
        id: 4,
        title: 'Escenario 4: Verificación Diaria del Equipo (Anritsu Equipment Verification)',
        briefing: 'Antes de salir a sitio, verifica que el instrumento y el latiguillo están en buen estado siguiendo el proceso de Anritsu: 1) limpiar, 2) calibrar, 3) verificar el PIM residual (pico ≥ 10 dB por debajo del límite con golpeo/flexión) y 4) verificar el Estándar PIM (±3 dB del valor esperado). Guarda cada resultado para el informe.',
        setupFn: () => {
          state.calibrated = false;
          state.calCoefficientsValid = false;
          state.calWizardStep = 0;
          setPortAttachment('SUT');
          setPimSubMode('TIME');
        },
        steps: [
          {
            title: 'Paso 1: Limpiar todos los conectores RF',
            desc: 'Pulsa <strong>🧽 Limpiar conectores</strong>: puerto del equipo, latiguillo, Estándar PIM y Carga (aire comprimido o alcohol, sin rayar las superficies).',
            hint: 'El botón "🧽 Limpiar conectores" está en el banco de pruebas, bajo el instrumento.',
            check: () => state.connectorsCleaned
          },
          {
            title: 'Paso 2: Calibrar el instrumento (Shift + Cal)',
            desc: 'Tras 10 min de calentamiento, ejecuta la calibración completa de 1 puerto (Estándar + Carga → Solo Carga → Abierto) hasta ver <em>Calibration On</em>.' + calImgHtml(['std', 'load', 'port'], 'h-16'),
            hint: 'Pulsa Shift y luego 2 (Cal), y sigue los tres pasos del asistente.',
            check: () => state.calibrated && state.calWizardStep === 0
          },
          {
            title: 'Paso 3: Verificar PIM Residual con Carga de Bajo PIM y golpeo',
            desc: 'Con <strong>2 × 43 dBm</strong> e <strong>IM3</strong>, conecta <strong>Solo Carga Bajo PIM</strong>, inicia <strong>PIM vs. Time</strong> y pulsa <strong>🔨 Golpear Conector</strong> durante la prueba. El pico debe quedar <strong>≥ 10 dB por debajo del límite</strong> (≤ −110 dBm con límite −100 dBm).' + calImgHtml(['load'], 'h-16'),
            hint: 'Conecta "Solo Carga Bajo PIM", pulsa "Test" y golpea al menos una vez mientras mide. Espera 3 s.',
            check: () => state.portAttachment === 'LOW_PIM_LOAD' && state.appMode === 'PIM' && state.pimSubMode === 'TIME' && state.isMeasuring &&
              state.elapsedTime >= 3 && state.tapsDuringRun >= 1 && state.outputPowerDbm === 43 && state.imdOrder === 3 &&
              state.peakPimDbm <= state.limitLineDbm - 10
          },
          {
            title: 'Paso 4: Guardar el resultado del PIM Residual',
            desc: 'Pulsa <strong>💾 Save</strong> en la barra superior de la pantalla para incluir el PIM residual en el informe.',
            hint: 'El botón "💾 Save" está arriba a la derecha de la pantalla del equipo.',
            check: () => state.savedMeasurements.slice(state.attemptStart).some(m => m.elapsed >= 3 && m.powerDbm === 43 && m.imdOrder === 3 && m.port === 'LOW_PIM_LOAD' && m.mode === 'TIME' && m.taps >= 1 && Number(m.peakDbm) <= m.limitDbm - 10)
          },
          {
            title: 'Paso 5: Verificar el Estándar PIM (±3 dB del valor esperado)',
            desc: 'Conecta <strong>Estándar PIM + Carga</strong> y mide en <strong>PIM vs. Time</strong>. El 1091-403-R debe leer <strong>−80 dBm ±3 dB</strong> a 910 MHz con 2 × 43 dBm. <em>Es normal que marque FAIL: el estándar genera PIM a propósito.</em>' + calImgHtml(['std', 'load'], 'h-16'),
            hint: 'Conecta "Estándar PIM + Carga", pulsa "Test" y espera 3 s.',
            check: () => state.portAttachment === 'STD_LOAD' && state.appMode === 'PIM' && state.pimSubMode === 'TIME' && state.isMeasuring && state.elapsedTime >= 3 &&
              state.outputPowerDbm === 43 && state.imdOrder === 3 && Math.abs(state.peakPimDbm - (-80.0)) <= 3.0
          },
          {
            title: 'Paso 6: Guardar el resultado del Estándar PIM',
            desc: 'Pulsa <strong>💾 Save</strong>. Anota el valor en el registro del equipo: una deriva respecto a días anteriores avisa de un problema en el receptor o en los accesorios.',
            hint: 'Pulsa "💾 Save" con el Estándar PIM todavía midiendo.',
            check: () => state.savedMeasurements.slice(state.attemptStart).some(m => m.elapsed >= 3 && m.powerDbm === 43 && m.imdOrder === 3 && m.port === 'STD_LOAD' && m.mode === 'TIME' && Math.abs(Number(m.peakDbm) + 80) <= 3)
          }
        ]
      },
      {
        id: 5,
        title: 'Escenario 5: Interferencia Externa en Banda Rx (Falso FAIL)',
        briefing: 'El sistema radiante está bien, pero un terminal móvil cercano transmite en el canal uplink de 910 MHz, justo donde cae el IM3 (2F1 − F2). El PIM Master suma esa señal a la medida y da un FAIL falso. Confírmalo con Noise Floor (Tx OFF), localiza la interferencia y desplaza F1/F2 para que el IM3 caiga en un canal libre.',
        setupFn: () => {
          state.calibrated = true;
          state.rxInterference = true;
          setPortAttachment('SUT');
          setPimSubMode('TIME');
        },
        steps: [
          {
            title: 'Paso 1: PIM vs. Time muestra FAIL',
            desc: 'Ejecuta <strong>Test (Measure)</strong> en <strong>PIM vs. Time</strong>: el nivel supera el límite (~−96 dBm) y no reacciona al golpeo.',
            hint: 'Pulsa "Test" en el submenú derecho y espera 2 s.',
            check: () => state.appMode === 'PIM' && state.pimSubMode === 'TIME' && state.isMeasuring && state.elapsedTime >= 2 && state.peakPimDbm > state.limitLineDbm
          },
          {
            title: 'Paso 2: Medir Noise Floor con Tx OFF',
            desc: 'Cambia a <strong>Noise Floor</strong> y pulsa <strong>Test (Measure)</strong>. Sin portadoras, el equipo solo escucha la banda Rx: si aparece señal, es interferencia externa, no PIM.',
            hint: 'Measurements → Noise Floor → Test.',
            check: () => state.appMode === 'PIM' && state.pimSubMode === 'NOISE' && state.isMeasuring && state.peakPimDbm > -115
          },
          {
            title: 'Paso 3: Localizar la frecuencia de la interferencia',
            desc: 'En el menú <strong>Marker</strong> pulsa <strong>Marker to Peak</strong> y lee la frecuencia del pico en la cabecera (~910 MHz, la misma del IM3).',
            hint: 'Menú inferior "Marker" → "Marker to Peak" con el Noise Floor midiendo.',
            check: () => state.appMode === 'PIM' && state.pimSubMode === 'NOISE' && anyMarkerNear(RX_INTF_CENTER, RX_INTF_HALF_BW)
          },
          {
            title: 'Paso 4: Desplazar F1/F2 para mover el IM3 a un canal libre',
            desc: 'En <strong>Freq</strong> cambia <strong>Carrier F1</strong> (por ejemplo a <strong>930 MHz → IM3 = 900 MHz</strong>) o F2, de forma que el IM3 quede dentro de 880–915 MHz y fuera del canal interferido (907.5–912.5 MHz).',
            hint: 'Menú inferior "Freq" → "Carrier F1" → escribe 930 y pulsa Enter.',
            check: () => { const f = computeImFrequency(); return isImInRxBand(f) && !imHitsInterference(f); }
          },
          {
            title: 'Paso 5: Repetir PIM vs. Time y certificar PASS',
            desc: 'Vuelve a <strong>PIM vs. Time</strong> y mide al menos 3 s: el sistema es lineal y da <strong>PASS</strong>. Anota en el informe las frecuencias usadas y la interferencia encontrada.',
            hint: 'Measurements → PIM vs. Time → Test y espera 3 s.',
            check: () => isPassCertified() && !imHitsInterference(computeImFrequency())
          }
        ]
      },
      {
        id: 6,
        title: 'Escenario 6: PIM Interno en la Antena (ΔX < 0)',
        briefing: 'El sector falla en PIM, pero el golpeo de conectores apenas cambia la lectura. DTP muestra el pico muy cerca de la antena. Usa la referencia de lana de acero (con vp = 1.000) para decidir si el defecto está dentro de la antena (ΔX < 0) o fuera. Una antena con PIM interno se sustituye. La lana de acero se coloca y se retira con la RF apagada (Test → Off).',
        setupFn: () => {
          state.calibrated = true;
          state.activeFaultType = 'ANTENNA_INTERNAL';
          setPortAttachment('SUT');
          setPimSubMode('TIME');
        },
        steps: [
          {
            title: 'Paso 1: FAIL estable en PIM vs. Time con Tap Test',
            desc: 'Ejecuta <strong>PIM vs. Time</strong> y pulsa <strong>🔨 Golpear Conector</strong>: el nivel (~−88 dBm) apenas varía, lo que descarta un conector flojo.',
            hint: 'Pulsa "Test" y golpea un conector mientras mides. Espera 2 s.',
            check: () => state.appMode === 'PIM' && state.pimSubMode === 'TIME' && state.isMeasuring && state.elapsedTime >= 2 && state.tapsDuringRun >= 1 && state.peakPimDbm > state.limitLineDbm
          },
          {
            title: 'Paso 2: Ir a Distance-to-PIM y fijar vp = 1.000 (Aire)',
            desc: 'En <strong>Distance-to-PIM</strong> observa el pico junto a la antena y, en el menú <em>Distance</em>, selecciona <strong>vp = 1.000 (Aire)</strong> para la comparación con lana de acero.',
            hint: 'Measurements → Distance-to-PIM; menú inferior "Distance" → "vp = 1.000 (Aire)".',
            check: () => state.appMode === 'PIM' && state.pimSubMode === 'DTP' && state.cableType === 'AIRE'
          },
          {
            title: 'Paso 3: Lana de acero en el radomo y Guardar Traza',
            desc: 'Pulsa <strong>🧶 Pegar Lana de Acero en Radomo</strong> y luego <strong>Guardar Traza</strong> (Trace Overlay → DTP) con vp = 1.000.',
            hint: 'Coloca la lana de acero y pulsa "Guardar Traza".',
            check: () => state.appMode === 'PIM' && state.pimSubMode === 'DTP' && state.steelWoolOnRadome && state.traceOverlayMode === 'DTP' && state.savedDtpTrace !== null && state.savedDtpCable === 'AIRE'
          },
          {
            title: 'Paso 4: Retirar la lana de acero y comprobar ΔX < 0',
            desc: 'Pulsa <strong>📤 Retirar Lana de Acero</strong> sin cambiar el vp. La cabecera muestra <strong>ΔX negativo</strong> (≈ −1 m): la fuente está <strong>dentro de la antena</strong> o en su conector de entrada.',
            hint: 'Retira la lana de acero y lee la lectura Δ1 de la cabecera.',
            check: () => {
              const d = computeDeltaDtpAuto();
              return state.appMode === 'PIM' && state.pimSubMode === 'DTP' && !state.steelWoolOnRadome && state.cableType === 'AIRE' && state.savedDtpCable === 'AIRE' &&
                d && d.deltaX !== null && d.deltaX <= -0.3 && d.deltaX >= -2.0;
            }
          },
          {
            title: 'Paso 5: Sustituir la antena y certificar PASS',
            desc: 'Pulsa <strong>📡 Sustituir Antena</strong> y mide <strong>PIM vs. Time</strong> al menos 3 s hasta ver <strong>PASS</strong>.',
            hint: 'Aplica "Sustituir Antena" y mide en PIM vs. Time. Si ya estabas midiendo, pulsa "Test" para detener y otra vez para reiniciar el Peak Hold.',
            check: () => isPassCertified()
          }
        ]
      },
      {
        id: 7,
        title: 'Escenario 7: Dos Fuentes de PIM que se Cancelan (Swept PIM + Surge)',
        briefing: 'Hay dos defectos en la línea: el protector contra descargas (Surge, 3.5 m) y el conector del jumper superior (23.5 m). A 910 MHz sus señales llegan en oposición de fase y se cancelan: PIM vs. Time da un PASS falso. Swept PIM revela las crestas; DTP localiza la fuente dominante. Repara primero la mayor y vuelve a medir.',
        setupFn: () => {
          state.calibrated = true;
          state.activeFaultType = 'MULTI_SURGE_JUMPER';
          state.multiSurgeActive = true;
          state.multiJumperActive = true;
          setPortAttachment('SUT');
          setPimSubMode('TIME');
        },
        steps: [
          {
            title: 'Paso 1: PIM vs. Time a frecuencia fija da PASS (¿fiable?)',
            desc: 'Ejecuta <strong>PIM vs. Time</strong> 3 s: marca <strong>PASS</strong> (~−104 dBm) a 910 MHz.',
            hint: 'Pulsa "Test" y espera 3 s.',
            check: () => state.activeFaultType === 'MULTI_SURGE_JUMPER' && state.multiSurgeActive && state.multiJumperActive &&
              state.appMode === 'PIM' && state.pimSubMode === 'TIME' && state.isMeasuring && state.elapsedTime >= 3 && state.peakPimDbm <= state.limitLineDbm
          },
          {
            title: 'Paso 2: Swept PIM revela crestas por encima del límite',
            desc: 'Cambia a <strong>Swept PIM</strong> y pulsa <strong>Test (Measure)</strong>: las trazas (F1 fijo / F2 fijo) muestran crestas de ~−87 dBm que cruzan el límite. El PASS anterior era una cancelación de fase.',
            hint: 'Measurements → Swept PIM → Test.',
            check: () => state.appMode === 'PIM' && state.pimSubMode === 'SWEPT' && state.isMeasuring && state.peakPimDbm > state.limitLineDbm
          },
          {
            title: 'Paso 3: Localizar la fuente dominante en DTP (3.5 m)',
            desc: 'Ve a <strong>Distance-to-PIM</strong> con <strong>LDF4-50A (vp = 0.880)</strong>, usa <strong>Marker to Peak</strong> y comprueba que el pico mayor está a <strong>3.5 m</strong> (protector Surge). Hay un segundo pico menor a 23.5 m.',
            hint: 'Measurements → Distance-to-PIM; menú "Marker" → "Marker to Peak".',
            check: () => state.appMode === 'PIM' && state.pimSubMode === 'DTP' && state.cableType === 'LDF4-50A' && state.multiSurgeActive && anyMarkerNear(3.5, 0.6)
          },
          {
            title: 'Paso 4: Puentear el Surge y repetir DTP',
            desc: 'Pulsa <strong>🔀 Puentear Surge (latiguillo bajo PIM)</strong> para confirmar el aislamiento (después se sustituye). Repite DTP: ahora la fuente dominante es el <strong>jumper superior a 23.5 m</strong>.',
            hint: 'Aplica "Puentear Surge" estando en Distance-to-PIM y usa "Marker to Peak".',
            check: () => state.appMode === 'PIM' && state.pimSubMode === 'DTP' && state.cableType === 'LDF4-50A' && !state.multiSurgeActive && state.multiJumperActive && anyMarkerNear(23.5, 0.7)
          },
          {
            title: 'Paso 5: Torquear el jumper y certificar con Swept PIM',
            desc: 'Pulsa <strong>🔧 Limpiar/Torquear Jumper (25 N·m)</strong> y certifica con <strong>Swept PIM</strong> (no solo a frecuencia fija): ambas trazas por debajo del límite.',
            hint: 'Aplica el torque, ve a Swept PIM y pulsa "Test". Si ya estabas midiendo, detén y reinicia para limpiar el pico.',
            check: () => state.activeFaultType === 'NONE' && state.appMode === 'PIM' && state.pimSubMode === 'SWEPT' && state.isMeasuring && state.elapsedTime >= 1.5 && state.peakPimDbm <= state.limitLineDbm
          }
        ]
      },
      {
        id: 8,
        title: 'Escenario 8: Feeder Dañado — Return Loss / VSWR deficiente',
        briefing: 'Tras una obra en la torre, el sector degrada. Sigue el orden de la guía: primero el barrido de línea (nunca midas PIM sin comprobar la adaptación). El defecto es un tramo de feeder aplastado y con humedad a 14 m, donde no hay ningún conector: apretar conectores no sirve, hay que sustituir el tramo.',
        setupFn: () => {
          state.calibrated = true;
          state.activeFaultType = 'DAMAGED_CABLE_14M';
          state.vnaCalOn = false;
          setVnaAttachment('SUT');
          setPortAttachment('SUT');
          setPimSubMode('TIME');
        },
        steps: [
          {
            title: 'Paso 1: Calibrar OSL el puerto VNA RF OUT con el kit Anritsu OSLN50A-8',
            desc: 'El Site Master está en <strong>CAL OFF</strong>: sin corregir, los errores del puerto falsean el Return Loss. Ve a <strong>Site Master 331</strong>, pulsa <strong>Shift → Cal (2)</strong> y mide <strong>Open, Short y Load</strong> del OSLN50A-8 en el banco <strong>1B</strong>. Después vuelve a roscar el <strong>📡 Cable / Línea (SUT VNA)</strong>.',
            hint: 'Site Master 331 → tecla "2 (Cal)"; OPEN/SHORT/LOAD con su "Measure"; por último "📡 Cable / Línea de Transmisión (SUT VNA)".',
            check: () => state.vnaCalOn && state.vnaAttachment === 'SUT'
          },
          {
            title: 'Paso 2: Barrido de línea — Return Loss / VSWR en FAIL',
            desc: 'Ve a <strong>Site Master 331</strong>, elige <strong>Return Loss</strong> (o <strong>VSWR</strong>) y pulsa <strong>Measure Sweep</strong>. Criterio: <strong>RL mejor que −18 dB / VSWR &lt; 1.30</strong>. La línea no lo cumple.',
            hint: 'Measurements → "Site Master 331" → "Return Loss" → "Measure Sweep".',
            check: () => state.appMode === 'CAA' && (state.caaSubMode === 'RL' || state.caaSubMode === 'VSWR') && state.isMeasuring &&
              state.vnaCalOn && state.vnaAttachment === 'SUT' && state.caaData.length > 0 && caaLineFails()
          },
          {
            title: 'Paso 3: Localizar la reflexión con Distance-to-Fault (14 m)',
            desc: 'Cambia a <strong>Distance-to-Fault</strong>, usa <strong>Marker to Peak</strong> y comprueba que la mayor reflexión está a <strong>~14 m</strong>, en mitad del feeder, donde no hay conector. Pulsa <strong>Guardar DTF</strong>.',
            hint: '"Distance-to-Fault" en el submenú; menú inferior "Marker" → "Marker to Peak"; después "Guardar DTF".',
            check: () => state.appMode === 'CAA' && state.caaSubMode === 'DTF' && state.vnaAttachment === 'SUT' && anyMarkerNear(14.0, 1.0) && state.savedDtfTrace !== null
          },
          {
            title: 'Paso 4: PIM vs. Time estático y prueba de flexión',
            desc: 'Vuelve a <strong>PIM vs. Time</strong> y mide: en estático parece <strong>PASS</strong> (~−102 dBm). Pulsa <strong>〰️ Flexionar Cable / Jumper</strong> durante la prueba: el PIM se dispara a <strong>FAIL</strong>. Un cable dañado empeora al flexionarlo.',
            hint: 'PIM Analyzer → PIM vs. Time → "Test"; mientras mide, pulsa "Flexionar Cable / Jumper".',
            check: () => state.appMode === 'PIM' && state.pimSubMode === 'TIME' && state.isMeasuring && state.flexDuringRun >= 1 && state.peakPimDbm > state.limitLineDbm
          },
          {
            title: 'Paso 5: Confirmar en DTP con Overlay DTF (pico ancho a 14 m)',
            desc: 'En <strong>Distance-to-PIM</strong> (LDF4-50A) activa <strong>Trace Overlay → DTF</strong>: el PIM forma un pico <strong>ancho</strong> a 14 m que coincide con la reflexión del DTF y no con un conector.',
            hint: 'Measurements → Distance-to-PIM; pulsa "Trace Overlay" hasta DTF. El marcador se coloca solo en el pico.',
            check: () => state.appMode === 'PIM' && state.pimSubMode === 'DTP' && state.cableType === 'LDF4-50A' && state.traceOverlayMode === 'DTF' && anyMarkerNear(14.0, 1.2)
          },
          {
            title: 'Paso 6: Sustituir el tramo dañado y repetir el barrido de línea',
            desc: 'No intentes compensar apretando conectores. Pulsa <strong>✂️ Sustituir Tramo de Cable Dañado</strong> y repite <strong>Return Loss / VSWR</strong> en Site Master hasta ver <strong>PASS</strong>.',
            hint: 'Aplica "Sustituir Tramo de Cable Dañado", ve a Site Master 331 → Return Loss → Measure Sweep.',
            check: () => state.activeFaultType === 'NONE' && state.appMode === 'CAA' && (state.caaSubMode === 'RL' || state.caaSubMode === 'VSWR') && state.isMeasuring &&
              state.vnaCalOn && state.vnaAttachment === 'SUT' && state.caaData.length > 0 && !caaLineFails()
          },
          {
            title: 'Paso 7: Certificar PIM vs. Time con flexión (PASS)',
            desc: 'Mide <strong>PIM vs. Time</strong> al menos 3 s flexionando el cable durante la prueba: debe mantenerse en <strong>PASS</strong>.',
            hint: 'PIM Analyzer → PIM vs. Time → "Test", pulsa "Flexionar Cable / Jumper" y espera 3 s.',
            check: () => isPassCertified() && state.flexDuringRun >= 1
          }
        ]
      },
      {
        id: 9,
        title: 'Escenario 9: Calibración Caducada y Seguridad RF',
        briefing: 'Jornada larga en una azotea. Practica dos reglas de la guía: (1) la calibración solo es válida 12 h y mientras la temperatura interna no varíe más de ±20 °C respecto a la de calibración; (2) nunca se cambia nada en el puerto ni se trabaja frente a la antena con el indicador RF ON encendido. Cada violación de seguridad resta 50 pts.',
        setupFn: () => {
          state.calibrated = true;
          setPortAttachment('SUT');
          setPimSubMode('TIME');
        },
        steps: [
          {
            title: 'Paso 1: Medir PIM vs. Time con calibración válida',
            desc: 'Mide <strong>PIM vs. Time</strong> al menos 3 s: el sitio está sano y da <strong>PASS</strong>. Fíjate en <em>Temp (now/cal)</em> y <em>Cal Age</em> en la columna izquierda.',
            hint: 'Pulsa "Test" y espera 3 s.',
            check: () => isPassCertified()
          },
          {
            title: 'Paso 2: El equipo al sol — la calibración caduca por temperatura',
            desc: 'Pulsa <strong>☀️ Equipo al Sol / Sombra</strong> y observa cómo sube la temperatura interna. Cuando difiera más de <strong>20 °C</strong> de la de calibración aparece <strong>Calibration Expired (ΔT)</strong>.',
            hint: 'Pulsa "Equipo al Sol / Sombra" y espera unos segundos.',
            check: () => state.calExpiry === 'TEMP'
          },
          {
            title: 'Paso 3: Detener la RF antes de tocar nada',
            desc: 'Pulsa <strong>Test → Off</strong> hasta que el indicador del puerto muestre <strong>RF OFF</strong>. Solo entonces se pueden cambiar accesorios.',
            hint: 'Pulsa la tecla "Test" del submenú derecho para detener la medición.',
            check: () => state.calExpiry === 'TEMP' && !isRfOn()
          },
          {
            title: 'Paso 4: Recalibrar a la temperatura de trabajo',
            desc: 'Ejecuta el asistente (<strong>Shift + Cal</strong>) con RF OFF: Estándar + Carga → Solo Carga → Abierto. <em>Si luego pasas el equipo a la sombra, la temperatura bajará más de 20 °C y la calibración volverá a caducar.</em>' + calImgHtml(['std', 'load', 'port'], 'h-16'),
            hint: 'Shift → 2 (Cal) y sigue los tres pasos del asistente.',
            check: () => state.calibrated && state.calExpiry === null
          },
          {
            title: 'Paso 5: Jornada larga — la calibración caduca a las 12 h',
            desc: 'Pulsa <strong>⏩ Avanzar Tiempo +4 h</strong> hasta superar <strong>12 h</strong> desde la calibración: aparece <strong>Calibration Expired (12 h)</strong>.',
            hint: 'Pulsa "Avanzar Tiempo +4 h" tres veces.',
            check: () => state.calExpiry === 'TIME'
          },
          {
            title: 'Paso 6: Recalibrar, reconectar el SUT con RF OFF y certificar PASS',
            desc: 'Recalibra, vuelve a conectar el <strong>Sistema Radiante (SUT)</strong> con la RF apagada y certifica <strong>PIM vs. Time</strong> (≥ 3 s) con <strong>Calibration On</strong>.',
            hint: 'Shift + Cal; después "Sistema Radiante (SUT)" sin medir; por último "Test" y espera 3 s.',
            check: () => state.portAttachment === 'SUT' && state.hoursSinceCal < CAL_MAX_HOURS && isPassCertified()
          }
        ]
      }
    ];

    // PASS certificado: PIM vs. Time midiendo ≥ 3 s con el pico por debajo del límite
    const MIN_CERT_SECONDS = 3.0;
    function isPassCertified() {
      return state.hasMeasured && state.timeHistory.length > 0 && state.portAttachment === 'SUT' &&
        isImInRxBand(computeImFrequency()) && state.calibrated && state.activeFaultType === 'NONE' && state.appMode === 'PIM' && state.pimSubMode === 'TIME' && state.isMeasuring &&
        state.elapsedTime >= MIN_CERT_SECONDS && state.peakPimDbm <= state.limitLineDbm;
    }

    // Deja el sitio y el instrumento en un estado neutro antes de preparar cada escenario
    function resetSiteState() {
      state.isMeasuring = false;
      state.activeFaultType = 'NONE';
      state.steelWoolOnRadome = false;
      state.rxInterference = false;
      state.multiSurgeActive = false;
      state.multiJumperActive = false;
      state.connectorsCleaned = false;
      state.tapSpikeEnergy = 0;
      state.tapTestPerformed = false;
      state.tapsDuringRun = 0;
      state.flexSpikeEnergy = 0;
      state.flexDuringRun = 0;
      state.savedDtfTrace = null;
      state.savedDtpTrace = null;
      state.savedDtpCable = null;
      state.traceOverlayMode = 'OFF';
      state.cableType = 'LDF4-50A';
      state.f1 = 935.0;
      state.f2 = 960.0;
      state.imdOrder = 3;
      state.outputPowerDbm = 43.0;
      state.deltaMode = false;
      state.warningMessage = '';
      state.ambientOffset = 0;
      state.traceMode = 'FAST';
      state.lowNoiseBuffer = [];
      state.currentTemp = 41.2;
      state.calTemp = 39.5;
      state.hoursSinceCal = 0;
      state.calExpiry = null;
      state.calibrated = true;
      state.calCoefficientsValid = true;
      if (state.vnaCalWizardOpen) closeTouchscreenModal();
      // Site Master / VNA RF OUT: línea conectada, CAL ON (calibración OSL previa válida) y barrido E-GSM
      state.vnaAttachment = 'SUT';
      state.vnaCalOn = true;
      state.vnaCalKit = state.vnaKit;
      state.caaStartMhz = 880.0;
      state.caaStopMhz = 960.0;
      state.vnaCalRange = { start: 880.0, stop: 960.0 };
      state.vnaCalWizardOpen = false;
      state.vnaCalMeasured = { OPEN: false, SHORT: false, LOAD: false };
      state.vnaCalError = '';
      resetMeasurementResults();
    }

    function selectTrainingScenario(idx) {
      state.attemptStart = state.savedMeasurements.length;
      state.activeScenarioIdx = idx;
      const sc = TRAINING_SCENARIOS[idx];
      if (sc) {
        const firstPending = sc.steps.findIndex((_, i) => !state.completedSteps[`${sc.id}_${i}`]);
        state.currentStepIdx = firstPending === -1 ? sc.steps.length - 1 : firstPending;
      } else {
        state.currentStepIdx = 0;
      }
      resetSiteState();
      if (sc && sc.setupFn) sc.setupFn();
      renderTrainingPanel();
      updateAllUI();
    }

    function resetCurrentScenario() {
      const idx = state.activeScenarioIdx;
      Object.keys(state.completedSteps).forEach(k => {
        if (k.startsWith(idx + '_')) delete state.completedSteps[k];
      });
      selectTrainingScenario(idx);
    }

    function nextTrainingScenario() {
      const nextIdx = (state.activeScenarioIdx + 1) % TRAINING_SCENARIOS.length;
      document.getElementById('trainingScenarioSelect').value = String(nextIdx);
      selectTrainingScenario(nextIdx);
    }

    function toggleTrainingPanel() {
      state.trainingPanelVisible = !state.trainingPanelVisible;
      const sidebar = document.getElementById('trainingSidebar');
      const btn = document.getElementById('toggleTrainingBtn');
      sidebar.classList.toggle('hidden', !state.trainingPanelVisible);
      btn.textContent = state.trainingPanelVisible ? '🎓 Entrenamiento Guiado (ON)' : '🎓 Entrenamiento Guiado (OFF)';
      setTimeout(renderGraphCanvas, 50);
    }

    function evaluateTrainingProgress() {
      const sc = TRAINING_SCENARIOS[state.activeScenarioIdx];
      if (!sc) return;

      const stepObj = sc.steps[state.currentStepIdx];
      if (stepObj && stepObj.check()) {
        const key = `${sc.id}_${state.currentStepIdx}`;
        if (!state.completedSteps[key]) {
          state.completedSteps[key] = true;
          state.score += 100;
          updateScoreBadge();
          playStepSuccessSound();
          showStepToast(stepObj.title);
        }
        if (state.currentStepIdx < sc.steps.length - 1) {
          state.currentStepIdx++;
        }
        renderTrainingPanel();
      }
    }

    const TOAST_STYLES = {
      success: { box: 'bg-emerald-900/95 border-emerald-400', title: 'text-emerald-300', icon: '✅', defTitle: '¡Paso Verificado Automáticamente!' },
      info:    { box: 'bg-slate-800/95 border-sky-400', title: 'text-sky-300', icon: 'ℹ️', defTitle: 'Información' },
      warn:    { box: 'bg-amber-900/95 border-amber-400', title: 'text-amber-300', icon: '⚠️', defTitle: 'Atención' },
      danger:  { box: 'bg-red-900/95 border-red-400', title: 'text-red-300', icon: '⛔', defTitle: 'Peligro' }
    };
    function showToast(text, opts = {}) {
      const st = TOAST_STYLES[opts.kind || 'info'];
      const toast = document.getElementById('stepToast');
      toast.className = `fixed bottom-5 right-5 z-50 border-2 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-3 max-w-sm transition-all ${st.box}`;
      document.getElementById('stepToastIcon').textContent = st.icon;
      const titleEl = document.getElementById('stepToastTitle');
      titleEl.textContent = opts.title || st.defTitle;
      titleEl.className = `text-xs font-extrabold ${st.title}`;
      const textEl = document.getElementById('stepToastText');
      if (opts.html) textEl.innerHTML = text; else textEl.textContent = text;
      clearTimeout(window._toastTimer);
      window._toastTimer = setTimeout(() => toast.classList.add('hidden'), opts.kind === 'danger' ? 5000 : 3200);
    }

    function updateScoreBadge() {
      document.getElementById('trainingScoreBadge').textContent = state.safetyViolations
        ? `${state.score} pts • ⚠ ${state.safetyViolations}`
        : `${state.score} pts`;
    }

    function showStepToast(text) {
      return showToast(text, { kind: 'success' });
    }

    function renderTrainingPanel() {
      const sc = TRAINING_SCENARIOS[state.activeScenarioIdx];
      if (!sc) return;

      const doneCount = sc.steps.filter((_, i) => state.completedSteps[`${sc.id}_${i}`]).length;
      const total = sc.steps.length;
      const pct = Math.round((doneCount / total) * 100);

      document.getElementById('scenarioProgressLabel').textContent = doneCount === total
        ? `¡Completado (${total}/${total} pasos)!`
        : `Paso ${state.currentStepIdx + 1} de ${total}`;
      document.getElementById('scenarioPercentLabel').textContent = `${pct}% Completado`;
      document.getElementById('scenarioProgressBar').style.width = `${pct}%`;
      document.getElementById('scenarioBriefingText').textContent = sc.briefing;

      const container = document.getElementById('trainingStepsContainer');
      container.innerHTML = sc.steps.map((s, idx) => {
        const isDone = !!state.completedSteps[`${sc.id}_${idx}`];
        const isCurrent = idx === state.currentStepIdx && !isDone;
        return `
          <div class="p-2.5 rounded-xl border transition ${isDone ? 'bg-emerald-950/40 border-emerald-500/50' : (isCurrent ? 'bg-amber-950/35 border-amber-400 shadow-md' : 'bg-slate-950/60 border-slate-800 opacity-65')}">
            <div class="flex items-start gap-2">
              <span class="mt-0.5 text-sm">${isDone ? '✅' : (isCurrent ? '👉' : '⬜')}</span>
              <div class="flex-1">
                <div class="text-xs font-bold ${isDone ? 'text-emerald-300' : (isCurrent ? 'text-amber-300' : 'text-slate-300')}">
                  ${s.title}
                </div>
                <p class="text-[11px] text-slate-300 mt-0.5 leading-snug">${s.desc}</p>
                ${isCurrent ? `<div class="mt-1.5 text-[10.5px] bg-slate-900/90 border border-amber-500/30 text-amber-200 px-2 py-1 rounded">💡 <strong>Pista:</strong> ${s.hint}</div>` : ''}
              </div>
            </div>
          </div>
        `;
      }).join('');

      const banner = document.getElementById('scenarioCompletedBanner');
      if (doneCount === total) {
        banner.classList.remove('hidden');
        document.getElementById('scenarioCompletedSummary').textContent = `Has superado todos los pasos del "${sc.title}". Puntuación acumulada: ${state.score} puntos.`;
      } else {
        banner.classList.add('hidden');
      }
    }

