// ============================================================================
// GuitarAPP · Detección de pitch (afinador)
// Ubicación: src/features/tuner/hooks/usePitchDetector.ts
// Algoritmo: autocorrelación + interpolación parabólica + suavizado EMA + hold
// ============================================================================
import { useEffect, useState } from 'react';

export interface PitchDetection {
  frequency: number | null;
  note: string | null;
  noteIndex: number | null;
  cents: number | null;
  clarity: number;
  isListening: boolean;
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const REFERENCE_A4 = 440;
const MIN_FREQ = 70;
const MAX_FREQ = 1400;
const SILENCE_RMS = 0.008;
const HOLD_MS = 400;

function freqToMidi(freq: number): number {
  return 69 + 12 * Math.log2(freq / REFERENCE_A4);
}

function midiToNote(midi: number): string {
  const rounded = Math.round(midi);
  const name = NOTE_NAMES[((rounded % 12) + 12) % 12];
  const octave = Math.floor(rounded / 12) - 1;
  return `${name}${octave}`;
}

function autocorrelate(buffer: Float32Array, sampleRate: number): number | null {
  const SIZE = buffer.length;
  let rms = 0;
  for (let i = 0; i < SIZE; i += 1) rms += buffer[i] * buffer[i];
  rms = Math.sqrt(rms / SIZE);
  if (rms < SILENCE_RMS) return null;

  const minLag = Math.floor(sampleRate / MAX_FREQ);
  const maxLag = Math.min(Math.ceil(sampleRate / MIN_FREQ), Math.floor(SIZE / 2));
  const LAG_SIZE = maxLag - minLag;
  if (LAG_SIZE <= 4) return null;

  const c = new Float32Array(LAG_SIZE);
  for (let i = 0; i < LAG_SIZE; i += 1) {
    const lag = minLag + i;
    let sum = 0;
    const limit = SIZE - lag;
    for (let j = 0; j < limit; j += 1) sum += buffer[j] * buffer[j + lag];
    c[i] = sum;
  }

  let d = 0;
  while (d < LAG_SIZE - 1 && c[d] > c[d + 1]) d += 1;

  let maxVal = -1;
  let maxPos = -1;
  for (let i = d; i < LAG_SIZE; i += 1) {
    if (c[i] > maxVal) { maxVal = c[i]; maxPos = i; }
  }
  if (maxPos < 0) return null;

  let T0 = maxPos;
  if (T0 > 0 && T0 < LAG_SIZE - 1) {
    const x1 = c[T0 - 1]; const x2 = c[T0]; const x3 = c[T0 + 1];
    const a = (x1 + x3 - 2 * x2) / 2;
    const b = (x3 - x1) / 2;
    if (a !== 0) T0 = T0 - b / (2 * a);
  }

  const freq = sampleRate / (minLag + T0);
  if (!Number.isFinite(freq) || freq < MIN_FREQ || freq > MAX_FREQ) return null;
  return freq;
}

const EMPTY: PitchDetection = {
  frequency: null, note: null, noteIndex: null, cents: null, clarity: 0, isListening: false,
};

export function usePitchDetector(analyser: AnalyserNode | null, enabled: boolean): PitchDetection {
  const [state, setState] = useState<PitchDetection>(EMPTY);

  useEffect(() => {
    if (!analyser || !enabled) { setState(EMPTY); return; }

    const buffer = new Float32Array(analyser.fftSize);
    const sampleRate = analyser.context.sampleRate;
    let raf = 0;
    let lastAt = 0;
    let lastDetectedAt = 0;
    let smoothedFreq = 0;

    const tick = (ts = 0) => {
      if (ts - lastAt < 80) { raf = requestAnimationFrame(tick); return; }
      lastAt = ts;
      analyser.getFloatTimeDomainData(buffer);
      const freq = autocorrelate(buffer, sampleRate);

      if (freq && freq > 0) {
        smoothedFreq = smoothedFreq === 0 ? freq : smoothedFreq * 0.65 + freq * 0.35;
        const midi = freqToMidi(smoothedFreq);
        const rounded = Math.round(midi);
        const cents = Math.round((midi - rounded) * 100);
        lastDetectedAt = ts;
        setState({
          frequency: smoothedFreq,
          note: midiToNote(midi),
          noteIndex: rounded,
          cents,
          clarity: 1,
          isListening: true,
        });
      } else if (ts - lastDetectedAt > HOLD_MS) {
        smoothedFreq = 0;
        setState({ ...EMPTY, isListening: true });
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [analyser, enabled]);

  return state;
}