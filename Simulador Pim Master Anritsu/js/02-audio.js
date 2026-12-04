    // =========================================================================
    // 2. AUDIO SINTÉTICO (FEEDBACK TECLAS Y VERIFICACIÓN DE PASOS)
    // =========================================================================
    let audioCtx = null;
    function playTone(freq = 1200, duration = 0.04, type = 'sine', gainVal = 0.05) {
      if (!state.audioBeep || !state.poweredOn) return;
      try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = type;
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(gainVal, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + duration);
      } catch (e) {}
    }

    function playStepSuccessSound() {
      playTone(1046.5, 0.08, 'sine', 0.07);
      setTimeout(() => playTone(1318.5, 0.12, 'sine', 0.07), 85);
    }

