(function () {
  'use strict';

  const { STANDARD_STRINGS, detectPitch, freqToNoteInfo } = window.GuitarTunerYIN;

  const BUFFER_SIZE = 4096;
  const IN_TUNE_CENTS = 5;
  const HOLD_MS = 1100;

  const tunerCard = document.querySelector('.tuner-card');
  const modeBadge = document.getElementById('modeBadge');
  const noteNameEl = document.getElementById('noteName');
  const noteOctaveEl = document.getElementById('noteOctave');
  const statusTextEl = document.getElementById('statusText');
  const meterNeedle = document.getElementById('meterNeedle');
  const freqTextEl = document.getElementById('freqText');
  const centsTextEl = document.getElementById('centsText');
  const stringsGrid = document.getElementById('stringsGrid');
  const errorBox = document.getElementById('errorBox');
  const toggleBtn = document.getElementById('toggleBtn');

  const stringButtons = Array.from(stringsGrid.querySelectorAll('.string-btn'));

  let isListening = false;
  let audioContext = null;
  let mediaStream = null;
  let analyser = null;
  let timeBuffer = null;
  let rafId = null;
  let wakeLock = null;

  let lockedString = null;
  let smoothedFreq = null;
  let lastDetectedAt = 0;

  function showError(message) {
    errorBox.textContent = message;
    errorBox.hidden = false;
  }

  function clearError() {
    errorBox.hidden = true;
    errorBox.textContent = '';
  }

  function updateStringButtons(detectedMidi) {
    stringButtons.forEach((btn) => {
      const midi = Number(btn.dataset.midi);
      const isLocked = lockedString && lockedString.midi === midi;
      const isDetected = !lockedString && detectedMidi === midi;
      btn.classList.toggle('locked', Boolean(isLocked));
      btn.classList.toggle('detected', Boolean(isDetected));
    });
  }

  function resetDisplay(message) {
    tunerCard.classList.remove('in-tune', 'stale');
    noteNameEl.textContent = '—';
    noteOctaveEl.textContent = '';
    statusTextEl.textContent = message;
    statusTextEl.className = 'status-text';
    meterNeedle.classList.remove('visible', 'in-tune', 'off-tune');
    meterNeedle.style.left = '50%';
    freqTextEl.textContent = '— Hz';
    centsTextEl.textContent = '— ct';
    updateStringButtons(null);
  }

  function renderPitch(freq) {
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
    const percent = 50 + clampedCents; // -50..+50 -> 0%..100%

    noteNameEl.textContent = info.name;
    noteOctaveEl.textContent = String(info.octave);
    freqTextEl.textContent = freq.toFixed(1) + ' Hz';
    centsTextEl.textContent = (roundedCents > 0 ? '+' : '') + roundedCents + ' ct';

    meterNeedle.style.left = percent.toFixed(1) + '%';
    meterNeedle.classList.add('visible');
    tunerCard.classList.remove('stale');

    if (Math.abs(info.cents) <= IN_TUNE_CENTS) {
      tunerCard.classList.add('in-tune');
      statusTextEl.textContent = 'Zuiver!';
      statusTextEl.className = 'status-text in-tune';
      meterNeedle.classList.add('in-tune');
      meterNeedle.classList.remove('off-tune');
    } else if (info.cents < 0) {
      tunerCard.classList.remove('in-tune');
      statusTextEl.textContent = info.cents < -25 ? 'Veel te laag — draai strakker' : 'Te laag — draai strakker';
      statusTextEl.className = 'status-text flat';
      meterNeedle.classList.add('off-tune');
      meterNeedle.classList.remove('in-tune');
    } else {
      tunerCard.classList.remove('in-tune');
      statusTextEl.textContent = info.cents > 25 ? 'Veel te hoog — draai losser' : 'Te hoog — draai losser';
      statusTextEl.className = 'status-text sharp';
      meterNeedle.classList.add('off-tune');
      meterNeedle.classList.remove('in-tune');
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
      // Reset smoothing on large jumps (e.g. switching strings)
      if (smoothedFreq === null || Math.abs(Math.log2(result.freq / smoothedFreq)) > 0.06) {
        smoothedFreq = result.freq;
      } else {
        smoothedFreq = smoothedFreq * 0.72 + result.freq * 0.28;
      }
      lastDetectedAt = now;
      renderPitch(smoothedFreq);
    } else if (smoothedFreq !== null) {
      const elapsed = now - lastDetectedAt;
      if (elapsed > HOLD_MS) {
        smoothedFreq = null;
        resetDisplay('Sla een snaar aan...');
      } else if (elapsed > 350) {
        tunerCard.classList.add('stale');
      }
    }

    rafId = requestAnimationFrame(tick);
  }

  async function requestWakeLock() {
    if (!('wakeLock' in navigator)) return;
    try {
      wakeLock = await navigator.wakeLock.request('screen');
    } catch (_) {
      // Ignore if unsupported or battery-saver blocks wake lock
    }
  }

  async function releaseWakeLock() {
    if (!wakeLock) return;
    try {
      await wakeLock.release();
    } catch (_) {
      // Ignore release errors
    }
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
      resetDisplay('Sla een snaar aan...');
      requestWakeLock();
      tick();
    } catch (err) {
      stopTuning();
      if (err && err.message === 'NO_MEDIA_DEVICES') {
        showError('Microfoon niet beschikbaar. Open deze pagina via HTTPS (bijv. GitHub Pages).');
      } else if (err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')) {
        showError('Microfoontoegang is geweigerd. Sta microfoon toe in Safari / iOS-instellingen en probeer opnieuw.');
      } else {
        showError('Kon de microfoon niet starten: ' + (err && err.message ? err.message : 'onbekende fout'));
      }
    }
  }

  function stopTuning() {
    isListening = false;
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
    resetDisplay('Tik op Start om te stemmen');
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
      if (lockedString && lockedString.midi === midi) {
        lockedString = null;
        modeBadge.textContent = 'Automatisch';
        modeBadge.classList.remove('locked');
      } else {
        lockedString = STANDARD_STRINGS.find((s) => s.midi === midi) || null;
        if (lockedString) {
          modeBadge.textContent = 'Doel: ' + lockedString.label;
          modeBadge.classList.add('locked');
        }
      }
      updateStringButtons(null);
    });
  });

  document.addEventListener('visibilitychange', async () => {
    if (!isListening) return;
    if (document.visibilityState === 'visible') {
      if (audioContext && audioContext.state === 'suspended') {
        try {
          await audioContext.resume();
        } catch (_) {
          // Ignore resume errors
        }
      }
      requestWakeLock();
    } else {
      releaseWakeLock();
    }
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
})();
