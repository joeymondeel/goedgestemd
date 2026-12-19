(function () {
  'use strict';

  const { STANDARD_STRINGS, detectPitch, freqToNoteInfo } = window.GuitarTunerYIN;
  const themeApi = window.GoedGestemdThemes;

  const BUFFER_SIZE = 4096;
  const IN_TUNE_CENTS = 5;
  const HOLD_MS = 1100;
  const TUNE_HOLD_MS = 300;
  const CHIME_COOLDOWN_MS = 1200;
  const ADVANCE_DELAY_MS = 650;

  const tunerEl = document.querySelector('.tuner');
  const noteNameEl = document.getElementById('noteName');
  const noteOctaveEl = document.getElementById('noteOctave');
  const dirFlat = document.getElementById('dirFlat');
  const dirSharp = document.getElementById('dirSharp');
  const meterNeedle = document.getElementById('meterNeedle');
  const freqTextEl = document.getElementById('freqText');
  const centsTextEl = document.getElementById('centsText');
  const stringsGrid = document.getElementById('stringsGrid');
  const themeSwitcher = document.getElementById('themeSwitcher');
  const errorBox = document.getElementById('errorBox');
  const toggleBtn = document.getElementById('toggleBtn');

  const stringButtons = Array.from(stringsGrid.querySelectorAll('.string-btn'));
  const tunedStrings = new Set();

  let isListening = false;
  let audioContext = null;
  let mediaStream = null;
  let analyser = null;
  let timeBuffer = null;
  let rafId = null;
  let wakeLock = null;

  let lockedString = null;
  let lastTunedMidi = null;
  let smoothedFreq = null;
  let lastDetectedAt = 0;

  let inTuneSince = 0;
  let chimePlayedForMidi = null;
  let lastChimeAt = 0;
  let advanceTimer = null;

  function initThemeSwitcher() {
    if (!themeApi || !themeSwitcher) return;

    function syncPressed(activeId) {
      themeSwitcher.querySelectorAll('.theme-dot').forEach((dot) => {
        dot.setAttribute('aria-pressed', String(dot.dataset.theme === activeId));
      });
    }

    themeApi.themes.forEach((theme) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'theme-dot';
      btn.dataset.theme = theme.id;
      btn.title = theme.label;
      btn.setAttribute('aria-label', 'Stijl: ' + theme.label);
      btn.style.backgroundColor = theme.swatch;
      btn.addEventListener('click', () => {
        const previousId = themeApi.getActiveId();
        const applied = themeApi.apply(theme.id);
        syncPressed(applied);
        // Reload when switching themes while idle so iOS Safari repaints top/bottom chrome
        if (!isListening && applied !== previousId) {
          window.location.reload();
        }
      });
      themeSwitcher.appendChild(btn);
    });

    syncPressed(themeApi.getActiveId());
  }

  function showError(message) {
    errorBox.textContent = message;
    errorBox.hidden = false;
  }

  function clearError() {
    errorBox.hidden = true;
    errorBox.textContent = '';
  }

  function playToneSequence(freqs, stepSeconds, peakGain) {
    if (!audioContext || audioContext.state !== 'running') return;
    const now = audioContext.currentTime;

    freqs.forEach((freq, idx) => {
      const osc = audioContext.createOscillator();
      const gain = audioContext.createGain();
      const start = now + idx * stepSeconds;

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peakGain * (idx === 0 ? 1 : 0.78), start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.4);

      osc.connect(gain);
      gain.connect(audioContext.destination);
      osc.start(start);
      osc.stop(start + 0.42);
    });
  }

  function playInTuneChime() {
    // High harmonic tones stay above guitar range (maxFreq 880 Hz) so detection is unaffected
    playToneSequence([1046.5, 1568.0], 0.055, 0.1);
  }

  function playAllTunedChime() {
    playToneSequence([1046.5, 1318.5, 1568.0, 2093.0], 0.075, 0.1);
  }

  function getNextUntunedString(fromMidi) {
    const startIdx = STANDARD_STRINGS.findIndex((s) => s.midi === fromMidi);
    const offset = startIdx >= 0 ? startIdx + 1 : 0;
    for (let i = 0; i < STANDARD_STRINGS.length; i++) {
      const candidate = STANDARD_STRINGS[(offset + i) % STANDARD_STRINGS.length];
      if (!tunedStrings.has(candidate.midi)) {
        return candidate;
      }
    }
    return null;
  }

  function updateStringButtons(detectedMidi) {
    // Suggest starting on the 6th string (E2) once listening begins, then advance after each tuned string
    let nextSuggested = null;
    if (isListening && !lockedString) {
      nextSuggested = lastTunedMidi === null
        ? (tunedStrings.has(STANDARD_STRINGS[0].midi) ? getNextUntunedString(STANDARD_STRINGS[0].midi) : STANDARD_STRINGS[0])
        : getNextUntunedString(lastTunedMidi);
    }

    stringButtons.forEach((btn) => {
      const midi = Number(btn.dataset.midi);
      const isLocked = Boolean(lockedString && lockedString.midi === midi);
      const isDetected = Boolean(!lockedString && detectedMidi === midi);
      const isTuned = tunedStrings.has(midi);
      const isUpNext = Boolean(
        isListening && !isLocked && !isDetected && !isTuned && nextSuggested && nextSuggested.midi === midi
      );

      btn.classList.toggle('locked', isLocked);
      btn.classList.toggle('detected', isDetected);
      btn.classList.toggle('tuned', isTuned);
      btn.classList.toggle('up-next', isUpNext);
      btn.setAttribute('aria-pressed', String(isLocked));
    });
  }

  function resetDisplay() {
    document.body.classList.remove('in-tune');
    tunerEl.classList.remove('stale');
    noteNameEl.textContent = '—';
    noteOctaveEl.textContent = '';
    dirFlat.classList.remove('active');
    dirSharp.classList.remove('active');
    meterNeedle.classList.remove('visible', 'in-tune');
    meterNeedle.style.left = '50%';
    freqTextEl.textContent = '— Hz';
    centsTextEl.textContent = '— ct';
    inTuneSince = 0;
    chimePlayedForMidi = null;
    updateStringButtons(null);
  }

  function handleStringInTune(midi) {
    const isStandardString = STANDARD_STRINGS.some((s) => s.midi === midi);
    const isNewlyTuned = isStandardString && !tunedStrings.has(midi);

    if (isNewlyTuned) {
      tunedStrings.add(midi);
      lastTunedMidi = midi;

      if (tunedStrings.size === STANDARD_STRINGS.length) {
        document.body.classList.add('all-tuned');
        playAllTunedChime();
      } else {
        playInTuneChime();
      }

      if (lockedString && lockedString.midi === midi) {
        if (advanceTimer) clearTimeout(advanceTimer);
        advanceTimer = setTimeout(() => {
          advanceTimer = null;
          if (!isListening || !lockedString || lockedString.midi !== midi) return;
          lockedString = getNextUntunedString(midi);
          smoothedFreq = null;
          inTuneSince = 0;
          chimePlayedForMidi = null;
          updateStringButtons(null);
        }, ADVANCE_DELAY_MS);
      }
    } else {
      playInTuneChime();
    }

    chimePlayedForMidi = midi;
    lastChimeAt = performance.now();
  }

  function renderPitch(freq, now) {
    const info = lockedString
      ? {
          name: lockedString.name,
          octave: lockedString.octave,
          midi: lockedString.midi,
          cents: 1200 * Math.log2(freq / lockedString.freq)
        }
      : freqToNoteInfo(freq);

    const roundedCents = Math.round(info.cents);
    const clampedCents = Math.max(-50, Math.min(50, info.cents));
    const percent = 50 + clampedCents;
    const isInTune = Math.abs(info.cents) <= IN_TUNE_CENTS;

    noteNameEl.textContent = info.name;
    noteOctaveEl.textContent = String(info.octave);
    dirFlat.classList.toggle('active', !isInTune && info.cents < 0);
    dirSharp.classList.toggle('active', !isInTune && info.cents > 0);
    freqTextEl.textContent = freq.toFixed(1) + ' Hz';
    centsTextEl.textContent = (roundedCents > 0 ? '+' : '') + roundedCents + ' ct';

    meterNeedle.style.left = percent.toFixed(1) + '%';
    meterNeedle.classList.add('visible');
    meterNeedle.classList.toggle('in-tune', isInTune);
    tunerEl.classList.remove('stale');
    document.body.classList.toggle('in-tune', isInTune);

    if (isInTune) {
      if (!inTuneSince) {
        inTuneSince = now;
      }
      if (
        chimePlayedForMidi !== info.midi &&
        now - inTuneSince >= TUNE_HOLD_MS &&
        now - lastChimeAt >= CHIME_COOLDOWN_MS
      ) {
        handleStringInTune(info.midi);
      }
    } else {
      inTuneSince = 0;
      if (Math.abs(info.cents) > IN_TUNE_CENTS + 4) {
        chimePlayedForMidi = null;
      }
    }

    updateStringButtons(info.midi);
  }

  function tick() {
    if (!isListening || !analyser || !audioContext) return;

    analyser.getFloatTimeDomainData(timeBuffer);
    const result = detectPitch(timeBuffer, audioContext.sampleRate, {
      threshold: 0.15,
      minFreq: 65,
      maxFreq: 880,
      minRms: 0.008
    });

    const now = performance.now();

    if (result && result.freq) {
      if (smoothedFreq === null || Math.abs(Math.log2(result.freq / smoothedFreq)) > 0.06) {
        smoothedFreq = result.freq;
        inTuneSince = 0;
      } else {
        smoothedFreq = smoothedFreq * 0.72 + result.freq * 0.28;
      }
      lastDetectedAt = now;
      renderPitch(smoothedFreq, now);
    } else if (smoothedFreq !== null) {
      const elapsed = now - lastDetectedAt;
      if (elapsed > HOLD_MS) {
        smoothedFreq = null;
        resetDisplay();
      } else if (elapsed > 350) {
        tunerEl.classList.add('stale');
      }
    }

    rafId = requestAnimationFrame(tick);
  }

  async function requestWakeLock() {
    if (!('wakeLock' in navigator)) return;
    try {
      wakeLock = await navigator.wakeLock.request('screen');
    } catch (_) {}
  }

  async function releaseWakeLock() {
    if (!wakeLock) return;
    try {
      await wakeLock.release();
    } catch (_) {}
    wakeLock = null;
  }

  async function getMicrophoneStream() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('NO_MEDIA_DEVICES');
    }

    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false
        }
      });
    } catch (err) {
      if (err && (err.name === 'OverconstrainedError' || err.name === 'TypeError')) {
        return navigator.mediaDevices.getUserMedia({ audio: true });
      }
      throw err;
    }
  }

  async function startTuning() {
    clearError();
    tunedStrings.clear();
    lastTunedMidi = null;
    document.body.classList.remove('all-tuned');
    if (advanceTimer) {
      clearTimeout(advanceTimer);
      advanceTimer = null;
    }

    try {
      mediaStream = await getMicrophoneStream();
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      audioContext = new AudioCtx();
      if (audioContext.state === 'suspended') {
        await audioContext.resume();
      }

      const source = audioContext.createMediaStreamSource(mediaStream);
      analyser = audioContext.createAnalyser();
      analyser.fftSize = BUFFER_SIZE;
      analyser.smoothingTimeConstant = 0;
      source.connect(analyser);

      timeBuffer = new Float32Array(BUFFER_SIZE);
      smoothedFreq = null;
      isListening = true;

      toggleBtn.textContent = 'Stoppen';
      toggleBtn.classList.add('listening');
      resetDisplay();
      requestWakeLock();
      tick();
    } catch (err) {
      stopTuning();
      if (err && err.message === 'NO_MEDIA_DEVICES') {
        showError('Microfoon niet beschikbaar. Open via HTTPS (bijv. GitHub Pages).');
      } else if (err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')) {
        showError('Microfoontoegang geweigerd. Sta toegang toe in Safari-instellingen.');
      } else {
        showError('Kon microfoon niet starten: ' + (err && err.message ? err.message : 'onbekende fout'));
      }
    }
  }

  function stopTuning() {
    isListening = false;
    if (advanceTimer) {
      clearTimeout(advanceTimer);
      advanceTimer = null;
    }
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (mediaStream) {
      mediaStream.getTracks().forEach((track) => track.stop());
      mediaStream = null;
    }
    if (audioContext) {
      audioContext.close().catch(() => {});
      audioContext = null;
    }
    analyser = null;
    timeBuffer = null;
    smoothedFreq = null;

    releaseWakeLock();
    toggleBtn.textContent = 'Start stemmen';
    toggleBtn.classList.remove('listening');
    resetDisplay();
  }

  toggleBtn.addEventListener('click', () => {
    if (isListening) {
      stopTuning();
    } else {
      startTuning();
    }
  });

  stringButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const midi = Number(btn.dataset.midi);
      if (advanceTimer) {
        clearTimeout(advanceTimer);
        advanceTimer = null;
      }
      if (lockedString && lockedString.midi === midi) {
        lockedString = null;
      } else {
        lockedString = STANDARD_STRINGS.find((s) => s.midi === midi) || null;
      }
      inTuneSince = 0;
      chimePlayedForMidi = null;
      updateStringButtons(null);
    });
  });

  document.addEventListener('visibilitychange', async () => {
    if (!isListening) return;
    if (document.visibilityState === 'visible') {
      if (audioContext && audioContext.state === 'suspended') {
        try {
          await audioContext.resume();
        } catch (_) {}
      }
      requestWakeLock();
    } else {
      releaseWakeLock();
    }
  });

  initThemeSwitcher();

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
})();
