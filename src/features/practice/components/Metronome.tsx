// Description: Componente que representa un metrónomo con corrección de deriva utilizando la API Web Audio. El componente muestra un indicador visual de cuatro tiempos y reproduce un sonido de clic en cada tiempo, con un tono más alto para el primer tiempo del compás. El componente permite ajustar el tempo (BPM), iniciar y detener la reproducción, y silenciar el sonido.
// Dependencias: React, useEffect, useRef, useState, AudioContext
// Props: bpm (number) - Tempo en BPM; isPlaying (boolean) - Indica si el metrónomo está reproduciendo; muted (boolean, opcional) - Indica si el sonido está silenciado.
// Ubicación: src/features/practice/components/Metronome.tsx
// Versión: 1.0.0

/** Drift-corrected Web Audio metronome with a four-beat visual indicator. */

import { useEffect, useRef, useState } from 'react';

interface MetronomeProps {
  bpm: number;
  isPlaying: boolean;
  muted?: boolean;
}

export function Metronome({ bpm, isPlaying, muted = false }: MetronomeProps) {
  const [beat, setBeat] = useState(0);
  const contextRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    if (!isPlaying) {
      setBeat(0);
      return;
    }

    const context = contextRef.current ?? new AudioContext();
    contextRef.current = context;
    void context.resume();

    let timeoutId = 0;
    let currentBeat = 0;
    let nextTime = performance.now();
    const safeBpm = Math.min(240, Math.max(40, bpm));

    const scheduleClick = (firstBeat: boolean) => {
      if (muted) return;

      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = firstBeat ? 1200 : 760;
      gain.gain.setValueAtTime(0.0001, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.24, context.currentTime + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.055);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.06);
    };

    const schedule = () => {
      const interval = 60000 / safeBpm;
      const now = performance.now();

      while (nextTime < now + 100) {
        const delay = Math.max(0, nextTime - now);
        const scheduledBeat = currentBeat;
        const firstBeat = scheduledBeat === 0;

        window.setTimeout(() => {
          if (context.state === 'running' && !muted) scheduleClick(firstBeat);
          setBeat(scheduledBeat + 1);
        }, delay);

        currentBeat = (currentBeat + 1) % 4;
        nextTime += interval;
      }

      timeoutId = window.setTimeout(schedule, 25);
    };

    schedule();

    return () => {
      window.clearTimeout(timeoutId);
      setBeat(0);
    };
  }, [bpm, isPlaying, muted]);

  useEffect(() => () => {
    if (contextRef.current) void contextRef.current.close();
  }, []);

  return (
    <div className="metronome" aria-label="Metrónomo, tiempo actual">
      {[1, 2, 3, 4].map((time) => (
        <span className={beat === time ? `beat beat-active${time === 1 ? ' beat-downbeat' : ''}` : 'beat'} key={time}>
          {time}
        </span>
      ))}
    </div>
  );
}
