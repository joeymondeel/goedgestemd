(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.GuitarTunerYIN = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

  const STANDARD_STRINGS = [
    { stringNumber: 6, label: 'E2', name: 'E', octave: 2, midi: 40, freq: 82.4068892282175 },
    { stringNumber: 5, label: 'A2', name: 'A', octave: 2, midi: 45, freq: 110.0 },
    { stringNumber: 4, label: 'D3', name: 'D', octave: 3, midi: 50, freq: 146.8323839587038 },
    { stringNumber: 3, label: 'G3', name: 'G', octave: 3, midi: 55, freq: 195.99771799087463 },
    { stringNumber: 2, label: 'B3', name: 'B', octave: 3, midi: 59, freq: 246.94165062806206 },
    { stringNumber: 1, label: 'E4', name: 'E', octave: 4, midi: 64, freq: 329.6275569128699 }
  ];

  /**
   * Detect fundamental frequency using the YIN algorithm with parabolic interpolation.
   * @param {Float32Array} buffer - Time-domain audio samples.
   * @param {number} sampleRate - AudioContext sample rate in Hz.
   * @param {object} [options]
   * @returns {{ freq: number, probability: number, rms: number } | null}
   */
  function detectPitch(buffer, sampleRate, options) {
    const opts = options || {};
    const threshold = typeof opts.threshold === 'number' ? opts.threshold : 0.15;
    const minFreq = typeof opts.minFreq === 'number' ? opts.minFreq : 65;
    const maxFreq = typeof opts.maxFreq === 'number' ? opts.maxFreq : 900;
    const minRms = typeof opts.minRms === 'number' ? opts.minRms : 0.008;

    const len = buffer.length;
    if (!len || !sampleRate) return null;

    let sumSq = 0;
    for (let i = 0; i < len; i++) {
      const s = buffer[i];
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / len);
    if (rms < minRms) return null;

    const halfLen = Math.floor(len / 2);
    const minTau = Math.max(2, Math.floor(sampleRate / maxFreq));
    const maxTau = Math.min(halfLen - 1, Math.ceil(sampleRate / minFreq));
    if (maxTau <= minTau) return null;

    const cmndf = new Float32Array(maxTau + 1);
    cmndf[0] = 1;

    let runningSum = 0;
    for (let tau = 1; tau <= maxTau; tau++) {
      let diff = 0;
      for (let j = 0; j < halfLen; j++) {
        const d = buffer[j] - buffer[j + tau];
        diff += d * d;
      }
      runningSum += diff;
      cmndf[tau] = runningSum > 0 ? (diff * tau) / runningSum : 1;
    }

    let tauEstimate = -1;
    for (let tau = minTau; tau <= maxTau; tau++) {
      if (cmndf[tau] < threshold) {
        while (tau + 1 <= maxTau && cmndf[tau + 1] < cmndf[tau]) {
          tau++;
        }
        tauEstimate = tau;
        break;
      }
    }

    // Fallback to global minimum if slightly above threshold during string decay
    if (tauEstimate === -1) {
      let bestTau = -1;
      let bestVal = 0.24;
      for (let tau = minTau; tau <= maxTau; tau++) {
        if (cmndf[tau] < bestVal) {
          bestVal = cmndf[tau];
          bestTau = tau;
        }
      }
      if (bestTau === -1) return null;
      tauEstimate = bestTau;
    }

    let betterTau = tauEstimate;
    if (tauEstimate > minTau && tauEstimate < maxTau) {
      const s0 = cmndf[tauEstimate - 1];
      const s1 = cmndf[tauEstimate];
      const s2 = cmndf[tauEstimate + 1];
      const denom = 2 * (s0 - 2 * s1 + s2);
      if (Math.abs(denom) > 1e-12) {
        const shift = (s0 - s2) / denom;
        if (shift > -0.5 && shift < 0.5) {
          betterTau += shift;
        }
      }
    }

    const freq = sampleRate / betterTau;
    if (!Number.isFinite(freq) || freq < minFreq || freq > maxFreq) {
      return null;
    }

    return {
      freq,
      probability: Math.max(0, Math.min(1, 1 - cmndf[tauEstimate])),
      rms
    };
  }

  /**
   * Convert a frequency in Hz to nearest chromatic note and cents offset.
   * @param {number} freq
   * @param {number} [a4=440]
   */
  function freqToNoteInfo(freq, a4) {
    const refA4 = a4 || 440;
    const midiFloat = 69 + 12 * Math.log2(freq / refA4);
    const midi = Math.round(midiFloat);
    const cents = (midiFloat - midi) * 100;
    const noteIndex = ((midi % 12) + 12) % 12;
    const octave = Math.floor(midi / 12) - 1;
    const name = NOTE_NAMES[noteIndex];
    const targetFreq = refA4 * Math.pow(2, (midi - 69) / 12);

    return {
      freq,
      targetFreq,
      midi,
      name,
      octave,
      label: name + octave,
      cents
    };
  }

  return {
    NOTE_NAMES,
    STANDARD_STRINGS,
    detectPitch,
    freqToNoteInfo
  };
}));
