/** Real-time chromagram-based chord detector for microphone guitar audio. */
import { useEffect, useState } from 'react';

export interface ChordDetection {
  detectedChord: string;
  confidence: number;
  chroma: number[];
  energy: number;
  isListening: boolean;
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

const TRIADS = NOTE_NAMES.flatMap((root, rootIndex) => [
  { chord: root, intervals: [rootIndex, (rootIndex + 4) % 12, (rootIndex + 7) % 12] },
  { chord: `${root}m`, intervals: [rootIndex, (rootIndex + 3) % 12, (rootIndex + 7) % 12] },
]);

export function useChordDetector(analyser: AnalyserNode | null, enabled: boolean): ChordDetection {
  const [detectedChord, setDetectedChord] = useState('');
  const [confidence, setConfidence] = useState(0);
  const [chroma, setChroma] = useState<number[]>(new Array(12).fill(0));
  const [energy, setEnergy] = useState(0);
  const [isListening, setIsListening] = useState(false);

  useEffect(() => {
    if (!analyser || !enabled) {
      setDetectedChord('');
      setConfidence(0);
      setChroma(new Array(12).fill(0));
      setEnergy(0);
      setIsListening(false);
      return;
    }

    setIsListening(true);
    const samples = new Float32Array(analyser.fftSize);
    const smoothedChroma = new Array<number>(12).fill(0);
    let animationFrame = 0;
    let lastDetection = 0;

    const detect = (timestamp = 0) => {
      if (timestamp - lastDetection < 80) {
        animationFrame = requestAnimationFrame(detect);
        return;
      }
      lastDetection = timestamp;

      analyser.getFloatTimeDomainData(samples);

      let sumSquares = 0;
      const windowedSamples = new Float64Array(samples.length);
      for (let index = 0; index < samples.length; index += 1) {
        const window = 0.5 - 0.5 * Math.cos((2 * Math.PI * index) / (samples.length - 1));
        const windowed = samples[index] * window;
        windowedSamples[index] = windowed;
        sumSquares += windowed * windowed;
      }

      const rms = Math.sqrt(sumSquares / samples.length);
      const normalizedEnergy = Math.min(1, rms * 7);
      const nextChroma = new Array<number>(12).fill(0);

      if (normalizedEnergy > 0.025) {
        const sampleRate = analyser.context.sampleRate;
        for (let midi = 30; midi <= 72; midi += 1) {
          const frequency = 440 * Math.pow(2, (midi - 69) / 12);
          if (frequency < 80 || frequency > 1200) continue;

          let real = 0;
          let imaginary = 0;
          const angularStep = (2 * Math.PI * frequency) / sampleRate;

          for (let index = 0; index < windowedSamples.length; index += 1) {
            const angle = angularStep * index;
            real += windowedSamples[index] * Math.cos(angle);
            imaginary -= windowedSamples[index] * Math.sin(angle);
          }

          const magnitude = Math.sqrt(real * real + imaginary * imaginary) / windowedSamples.length;
          const noteClass = ((midi % 12) + 12) % 12;
          nextChroma[noteClass] += magnitude;
        }
      }

      const maxChroma = Math.max(...nextChroma, 0.000001);
      for (let index = 0; index < nextChroma.length; index += 1) {
        nextChroma[index] /= maxChroma;
        smoothedChroma[index] = smoothedChroma[index] * 0.72 + nextChroma[index] * 0.28;
      }

      let bestChord = '';
      let bestScore = 0;
      let secondBestScore = 0;

      for (const triad of TRIADS) {
        let triadEnergy = 0;
        let otherEnergy = 0;
        for (let index = 0; index < 12; index += 1) {
          if (triad.intervals.includes(index)) triadEnergy += smoothedChroma[index];
          else otherEnergy += smoothedChroma[index];
        }

        const score = triadEnergy / (triadEnergy + otherEnergy * 0.55 + 0.0001);
        if (score > bestScore) {
          secondBestScore = bestScore;
          bestScore = score;
          bestChord = triad.chord;
        } else if (score > secondBestScore) {
          secondBestScore = score;
        }
      }

      const highestChroma = Math.max(...smoothedChroma);
      const dominantNotes = smoothedChroma.filter((value) => value >= highestChroma * 0.58).length;
      const separation = bestScore - secondBestScore;
      const detectionConfidence = normalizedEnergy > 0.025
        ? Math.max(0, Math.min(1, bestScore * 0.72 + separation * 0.28))
        : 0;

      const parsedRoot = bestChord.match(/^([A-G](?:#)?)/)?.[1] ?? '';
      const rootIndex = parsedRoot ? NOTE_NAMES.indexOf(parsedRoot) : -1;
      const rootEnergy = rootIndex >= 0 ? smoothedChroma[rootIndex] : 0;
      const averageChroma = smoothedChroma.reduce((sum, value) => sum + value, 0) / 12;
      const rootAboveAverage = rootEnergy > averageChroma;
      const minimumConfidence = rootAboveAverage ? 0.25 : 0.42;

      if (normalizedEnergy > 0.025 && dominantNotes >= 1 && detectionConfidence >= minimumConfidence) {
        setDetectedChord(bestChord);
        setConfidence(detectionConfidence);
      } else {
        setDetectedChord('');
        setConfidence(0);
      }

      animationFrame = requestAnimationFrame(detect);
    };

    detect();
    return () => cancelAnimationFrame(animationFrame);
  }, [analyser, enabled]);

  return { detectedChord, confidence, chroma, energy, isListening };
}
