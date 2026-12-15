// ============================================================================
// GuitarAPP · Ventana de afinador (autónoma: activa el micrófono)
// Ubicación: src/features/tuner/components/TunerWindow.tsx
// v2.1.0
// Cambios:
//   · Acepta isCapturing/error/onStart/onStop → botón "Activar micrófono"
//     dentro del propio afinador. Ya no depende de Audio y grabación.
//   · Luz verde "Escuchando" pulsante + pausa local del detector.
//   · Botones de referencia sonora EADGBE.
// ============================================================================
import { useCallback, useEffect, useRef, useState } from 'react';
import { usePitchDetector } from '@/features/tuner/hooks/usePitchDetector';
import { TunerDisplay } from '@/features/tuner/components/TunerDisplay';

const GUITAR_STRINGS = [
  { label: 'E2', freq: 82.41 },
  { label: 'A2', freq: 110.00 },
  { label: 'D3', freq: 146.83 },
  { label: 'G3', freq: 196.00 },
  { label: 'B3', freq: 246.94 },
  { label: 'E4', freq: 329.63 },
];

interface TunerWindowProps {
  analyser: AnalyserNode | null;
  isCapturing: boolean;
  error?: string | null;
  onStart: () => void;
  onStop: () => void;
}

export function TunerWindow({ analyser, isCapturing, error, onStart, onStop }: TunerWindowProps) {
  const [paused, setPaused] = useState(false);
  const detection = usePitchDetector(analyser, isCapturing && !paused);
  const contextRef = useRef<AudioContext | null>(null);
  const [playingNote, setPlayingNote] = useState<string | null>(null);

  // Al detener el micrófono, quitamos la pausa local.
  useEffect(() => {
    if (!isCapturing) setPaused(false);
  }, [isCapturing]);

  const playReference = useCallback((label: string, freq: number) => {
    try {
      const ctx = contextRef.current ?? new AudioContext();
      contextRef.current = ctx;
      void ctx.resume();

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 1.2);

      setPlayingNote(label);
      window.setTimeout(() => setPlayingNote((p) => (p === label ? null : p)), 1200);
    } catch { /* AudioContext bloqueado sin gesto */ }
  }, []);

  return (
    <div className="tuner-window">
      <div className="tuner-toolbar">
        {!isCapturing ? (
          <button type="button" className="practice-primary" onClick={onStart}>
            🎤 Activar micrófono
          </button>
        ) : (
          <>
            {paused ? (
              <span className="tuner-status-off">⏸ Detector en pausa</span>
            ) : (
              <span className="tuner-status-on">
                <span className="tuner-dot" aria-hidden="true" />
                Escuchando
              </span>
            )}
            <button type="button" onClick={() => setPaused((p) => !p)}>
              {paused ? '▶ Reanudar afinador' : '⏸ Pausar afinador'}
            </button>
            <button type="button" onClick={onStop}>⏹ Detener micrófono</button>
          </>
        )}
        <span className="practice-muted" style={{ fontSize: '0.75rem' }}>
          {!analyser ? 'Sin señal' : paused ? 'Detector en pausa' : 'Detectando pitch…'}
        </span>
      </div>

      {error && <p className="practice-error">{error}</p>}

      <TunerDisplay detection={detection} />

      <div className="tuner-reference">
        <span>Tono de referencia</span>
        <div className="tuner-reference-buttons">
          {GUITAR_STRINGS.map((s) => (
            <button
              key={s.label}
              type="button"
              className={playingNote === s.label ? 'active' : ''}
              onClick={() => playReference(s.label, s.freq)}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}