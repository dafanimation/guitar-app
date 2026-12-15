// ============================================================================
// GuitarAPP · Detector de acordes (guitarra, ukelele, piano, flauta)
// Ubicación: src/features/player/hooks/useChordDetector.ts
// v1.2.1
// Cambios:
//   · Overrides del perfil viven en un ref → los sliders del Modo Play
//     aplican en tiempo real sin re-montar el bucle de análisis.
//   · Elimina useMemo que generaba warning de exhaustive-deps.
//   · Exporta INSTRUMENT_PROFILES e InstrumentId.
// ============================================================================
import { useEffect, useRef, useState } from 'react';

export type InstrumentId = 'guitar' | 'ukulele' | 'piano' | 'flute';

export interface InstrumentProfile {
  id: InstrumentId; label: string;
  minMidi: number; maxMidi: number;
  fundamentalMaxMidi: number;
  fundamentalWeight: number; harmonicWeight: number;
  polyphonic: boolean; referenceA4: number;
  minConfidence: number; minEnergy: number;
}

export interface ChordDetection {
  detectedChord: string; confidence: number;
  chroma: number[]; energy: number; isListening: boolean;
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const TRIADS = NOTE_NAMES.flatMap((root, i) => [
  { chord: root, intervals: [i, (i + 4) % 12, (i + 7) % 12] },
  { chord: `${root}m`, intervals: [i, (i + 3) % 12, (i + 7) % 12] },
]);

export const INSTRUMENT_PROFILES: Record<InstrumentId, InstrumentProfile> = {
  guitar: { id: 'guitar', label: 'Guitarra', minMidi: 40, maxMidi: 84,
    fundamentalMaxMidi: 64, fundamentalWeight: 1.0, harmonicWeight: 0.42,
    polyphonic: true, referenceA4: 440, minConfidence: 0.22, minEnergy: 0.015 },
  ukulele: { id: 'ukulele', label: 'Ukelele', minMidi: 57, maxMidi: 88,
    fundamentalMaxMidi: 76, fundamentalWeight: 1.0, harmonicWeight: 0.38,
    polyphonic: true, referenceA4: 440, minConfidence: 0.25, minEnergy: 0.015 },
  piano: { id: 'piano', label: 'Piano', minMidi: 28, maxMidi: 88,
    fundamentalMaxMidi: 71, fundamentalWeight: 1.0, harmonicWeight: 0.48,
    polyphonic: true, referenceA4: 440, minConfidence: 0.22, minEnergy: 0.012 },
  flute: { id: 'flute', label: 'Flauta travesera', minMidi: 59, maxMidi: 96,
    fundamentalMaxMidi: 96, fundamentalWeight: 1.0, harmonicWeight: 0.15,
    polyphonic: false, referenceA4: 440, minConfidence: 0.32, minEnergy: 0.015 },
};

interface NoteTable { midi: number; noteClass: number; cos: Float32Array; sin: Float32Array; }

function buildNoteTables(sampleRate: number, size: number, a4: number): NoteTable[] {
  const tables: NoteTable[] = [];
  for (let midi = 0; midi <= 127; midi += 1) {
    const freq = a4 * Math.pow(2, (midi - 69) / 12);
    const cos = new Float32Array(size);
    const sin = new Float32Array(size);
    const w = (2 * Math.PI * freq) / sampleRate;
    for (let i = 0; i < size; i += 1) { cos[i] = Math.cos(w * i); sin[i] = Math.sin(w * i); }
    tables.push({ midi, noteClass: ((midi % 12) + 12) % 12, cos, sin });
  }
  return tables;
}

type ProfileOverrides = Partial<Pick<InstrumentProfile, 'minConfidence' | 'fundamentalMaxMidi' | 'harmonicWeight'>>;

export function useChordDetector(
  analyser: AnalyserNode | null,
  enabled: boolean,
  instrument: InstrumentId = 'guitar',
  overrides?: ProfileOverrides,
): ChordDetection {
  const [detectedChord, setDetectedChord] = useState('');
  const [confidence, setConfidence] = useState(0);
  const [chroma, setChroma] = useState<number[]>(() => new Array(12).fill(0));
  const [energy, setEnergy] = useState(0);
  const [isListening, setIsListening] = useState(false);

  const baseProfile = INSTRUMENT_PROFILES[instrument];
  // Overrides viven en ref para que los sliders surtan efecto sin re-montar
  const overridesRef = useRef<ProfileOverrides | undefined>(overrides);
  useEffect(() => { overridesRef.current = overrides; }, [overrides]);

  useEffect(() => {
    if (!analyser || !enabled) {
      setDetectedChord(''); setConfidence(0);
      setChroma(new Array(12).fill(0)); setEnergy(0); setIsListening(false);
      return;
    }
    setIsListening(true);

    const sampleRate = analyser.context.sampleRate;
    const bufferSize = analyser.fftSize;
    const windowSize = Math.min(2048, bufferSize);
    const timeData = new Float32Array(bufferSize);
    const hann = new Float32Array(windowSize);
    for (let i = 0; i < windowSize; i += 1) {
      hann[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (windowSize - 1));
    }

    const tables = buildNoteTables(sampleRate, windowSize, baseProfile.referenceA4);
    const smoothedChroma = new Array<number>(12).fill(0);
    let smoothedEnergy = 0;
    let animationFrame = 0;
    let lastDetection = 0;

    const detect = (timestamp = 0) => {
      if (timestamp - lastDetection < 90) {
        animationFrame = requestAnimationFrame(detect); return;
      }
      lastDetection = timestamp;

      // Perfil efectivo en cada frame (sliders dinámicos)
      const ov = overridesRef.current;
      const effective: InstrumentProfile = {
        ...baseProfile,
        ...(ov ?? {}),
      };

      analyser.getFloatTimeDomainData(timeData);
      let sumSq = 0;
      for (let i = 0; i < windowSize; i += 1) {
        const s = timeData[i] * hann[i]; sumSq += s * s;
      }
      const rms = Math.sqrt(sumSq / windowSize);
      const normEnergy = Math.min(1, rms * 5);
      smoothedEnergy = smoothedEnergy * 0.7 + normEnergy * 0.3;

      const rawChroma = new Array<number>(12).fill(0);
      if (smoothedEnergy >= effective.minEnergy) {
        for (let midi = effective.minMidi; midi <= effective.maxMidi; midi += 1) {
          const t = tables[midi];
          let re = 0; let im = 0;
          for (let i = 0; i < windowSize; i += 1) {
            const s = timeData[i] * hann[i];
            re += s * t.cos[i]; im -= s * t.sin[i];
          }
          const mag = Math.sqrt(re * re + im * im) / windowSize;
          const w = midi <= effective.fundamentalMaxMidi
            ? effective.fundamentalWeight : effective.harmonicWeight;
          rawChroma[t.noteClass] += mag * w;
        }
      }

      const maxRaw = Math.max(...rawChroma, 1e-12);
      const normChroma = maxRaw > 1e-9 ? rawChroma.map((v) => v / maxRaw) : new Array<number>(12).fill(0);
      for (let i = 0; i < 12; i += 1) {
        smoothedChroma[i] = smoothedChroma[i] * 0.65 + normChroma[i] * 0.35;
      }
      const maxSm = Math.max(...smoothedChroma, 1e-12);
      const displayChroma = smoothedChroma.map((v) => v / maxSm);

      let bestChord = ''; let bestScore = 0; let secondScore = 0;
      for (const triad of TRIADS) {
        let te = 0; let oe = 0;
        for (let i = 0; i < 12; i += 1) {
          if (triad.intervals.includes(i)) te += displayChroma[i]; else oe += displayChroma[i];
        }
        const score = te / (te + oe * 0.55 + 0.0001);
        if (score > bestScore) { secondScore = bestScore; bestScore = score; bestChord = triad.chord; }
        else if (score > secondScore) { secondScore = score; }
      }

      const highest = Math.max(...displayChroma, 0);
      const dominant = displayChroma.filter((v) => v >= highest * 0.55).length;
      const sep = Math.max(0, bestScore - secondScore);
      const detConf = smoothedEnergy >= effective.minEnergy
        ? Math.max(0, Math.min(1, bestScore * 0.72 + sep * 0.28)) : 0;

      const rootName = bestChord.match(/^([A-G](?:#)?)/)?.[1] ?? '';
      const rootIdx = NOTE_NAMES.indexOf(rootName);
      const rootEnergy = rootIdx >= 0 ? displayChroma[rootIdx] : 0;
      const avg = displayChroma.reduce((s, v) => s + v, 0) / 12;
      const rootAbove = rootEnergy > avg;
      const minConf = rootAbove ? effective.minConfidence : effective.minConfidence + 0.12;

      setChroma(displayChroma);
      setEnergy(smoothedEnergy);

      if (smoothedEnergy >= effective.minEnergy && dominant >= 1 && detConf >= minConf) {
        setDetectedChord(bestChord); setConfidence(detConf);
      } else {
        setDetectedChord(''); setConfidence(0);
      }
      animationFrame = requestAnimationFrame(detect);
    };

    animationFrame = requestAnimationFrame(detect);
    return () => cancelAnimationFrame(animationFrame);
  }, [analyser, enabled, baseProfile]);

  return { detectedChord, confidence, chroma, energy, isListening };
}