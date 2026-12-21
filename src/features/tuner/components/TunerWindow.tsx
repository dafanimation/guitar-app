// ============================================================================
// GuitarAPP · Ventana de afinador (autónoma + selector afinación + auto-pausa)
// Ubicación: src/features/tuner/components/TunerWindow.tsx
// v3.0.0
// Cambios v3:
//   · paused arranca en true → el afinador entra inactivo por defecto.
//   · Transición micro off→on reanuda automáticamente (si el usuario acaba
//     de activar el micrófono, empieza a escuchar).
//   · Auto-pausa tras 30 s sin señal (frequency === null).
//   · Al pulsar en zona neutral de la ventana se reanuda y reinicia el
//     contador de inactividad.
//   · Luz de estado: verde pulsante cuando escuchando, roja cuando inactivo.
//   · Prompt visible "Micrófono inactivo · Toca para reanudar" cuando está
//     pausado con micrófono activo.
// ============================================================================
import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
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

const INACTIVITY_MS = 30000;
const TICK_MS = 1000;

export function TunerWindow({ analyser, isCapturing, error, onStart, onStop }: TunerWindowProps) {
  const { tunerTuning, setTunerTuning } = useSettings();
  const tuning = getTuning(tunerTuning);

  // Pausa local del detector. Arranca en true (inactivo por defecto).
  const [paused, setPaused] = useState(true);
  const isListening = isCapturing && !paused;

  const detection = usePitchDetector(analyser, isListening);
  const contextRef = useRef<AudioContext | null>(null);
  const [playingNote, setPlayingNote] = useState<string | null>(null);

  // ── Transición isCapturing: arranca/para la escucha ──────────────────
  // Solo reanudamos en una transición REAL false→true (el usuario acaba
  // de activar el micro). Si el micro ya estaba activo al montar, paused
  // sigue true (afinador entra inactivo por defecto).
  const prevCapturingRef = useRef(isCapturing);
  useEffect(() => {
    const prev = prevCapturingRef.current;
    prevCapturingRef.current = isCapturing;

    if (!isCapturing) {
      // Micro apagado → el afinador queda pausado
      setPaused(true);
      return;
    }
    if (!prev && isCapturing) {
      // Transición off→on → empezar a escuchar
      setPaused(false);
    }
  }, [isCapturing]);

  // ── Auto-pausa tras INACTIVITY_MS sin señal ──────────────────────────
  const lastSignalRef = useRef<number>(0);

  // Actualizar el timestamp de última señal cuando el pitch detector devuelve algo
  useEffect(() => {
    if (detection.frequency !== null) {
      lastSignalRef.current = Date.now();
    }
  }, [detection.frequency]);

  // Arrancar/parar el watchdog
  useEffect(() => {
    if (!isListening) {
      // En pausa: reset del timestamp
      lastSignalRef.current = 0;
      return;
    }
    // Al empezar a escuchar, inicializar el contador
    lastSignalRef.current = Date.now();
    const interval = window.setInterval(() => {
      if (lastSignalRef.current > 0 && Date.now() - lastSignalRef.current >= INACTIVITY_MS) {
        setPaused(true);
      }
    }, TICK_MS);
    return () => window.clearInterval(interval);
  }, [isListening]);

  // ── Click en zona neutral de la ventana → reanudar si estaba pausado ─
  const handleWindowClick = (e: MouseEvent<HTMLDivElement>) => {
    if (!isCapturing || !paused) return;
    const target = e.target as HTMLElement;
    // No reanudar si el click viene de un control interactivo
    if (target.closest('button, select, input, option, label, a, textarea')) return;
    setPaused(false);
  };

  // ── Tono de referencia ───────────────────────────────────────────────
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
    <div className="tuner-window" onClick={handleWindowClick}>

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

      {/* Toolbar con estado + botones */}
      <div className="tuner-toolbar">
        {!isCapturing ? (
          <button type="button" className="practice-primary" onClick={onStart}>
            🎤 Activar micrófono
          </button>
        ) : (
          <>
            <span className={isListening ? 'tuner-status-on' : 'tuner-status-off'}>
              <span className={isListening ? 'tuner-dot' : 'tuner-dot-off'} aria-hidden="true" />
              {isListening ? 'Escuchando' : 'Detector en pausa'}
            </span>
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

      {/* Prompt grande de reanudación cuando está pausado con micro activo */}
      {paused && isCapturing && (
        <div
          className="tuner-resume-prompt"
          role="button"
          tabIndex={0}
          onClick={() => setPaused(false)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setPaused(false);
            }
          }}
        >
          <span className="tuner-dot-off" aria-hidden="true" />
          <strong>Micrófono inactivo</strong>
          <span>Toca para reanudar</span>
        </div>
      )}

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