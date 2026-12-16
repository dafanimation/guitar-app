// ============================================================================
// GuitarAPP · Ventana de afinador (autónoma + selector de afinación)
// Ubicación: src/features/tuner/components/TunerWindow.tsx
// v2.2.0
// Cambios:
//   · Selector de afinación desde SettingsContext (persistido).
//   · Cuerdas y tonos de referencia leídos de `tunings.ts`.
//   · Leyenda con la descripción de la afinación activa.
// ============================================================================
import { useCallback, useEffect, useRef, useState } from 'react';
import { usePitchDetector } from '@/features/tuner/hooks/usePitchDetector';
import { TunerDisplay } from '@/features/tuner/components/TunerDisplay';
import { useSettings } from '@/features/settings/SettingsContext';
import { TUNINGS, TUNING_ORDER, getTuning, type TunerId } from '@/features/tuner/tunings';

interface TunerWindowProps {
  analyser: AnalyserNode | null;
  isCapturing: boolean;
  error?: string | null;
  onStart: () => void;
  onStop: () => void;
}

export function TunerWindow({ analyser, isCapturing, error, onStart, onStop }: TunerWindowProps) {
  const { tunerTuning, setTunerTuning } = useSettings();
  const tuning = getTuning(tunerTuning);

  const [paused, setPaused] = useState(false);
  const detection = usePitchDetector(analyser, isCapturing && !paused);
  const contextRef = useRef<AudioContext | null>(null);
  const [playingNote, setPlayingNote] = useState<string | null>(null);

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

      {/* Selector de afinación */}
      <div className="tuner-tuning-row">
        <label>
          <span>Afinación</span>
          <select
            value={tunerTuning}
            onChange={(event) => setTunerTuning(event.target.value as TunerId)}
          >
            {TUNING_ORDER.map((id) => (
              <option key={id} value={id}>{TUNINGS[id].label}</option>
            ))}
          </select>
        </label>
        <p className="tuner-tuning-desc">{tuning.description}</p>
      </div>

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

      <TunerDisplay detection={detection} tuning={tuning} />

      <div className="tuner-reference">
        <span>Tono de referencia</span>
        <div className="tuner-reference-buttons">
          {tuning.strings.map((s) => (
            <button
              key={`${s.midi}-${s.label}`}
              type="button"
              className={playingNote === s.label ? 'active' : ''}
              onClick={() => playReference(s.label, s.freq)}
              title={`${s.position} cuerda · ${s.freq.toFixed(2)} Hz`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}