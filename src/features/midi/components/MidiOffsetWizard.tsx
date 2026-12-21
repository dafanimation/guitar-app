// ============================================================================
// GuitarAPP · Wizard de calibración de offset de latencia
// Ubicación: src/features/midi/components/MidiOffsetWizard.tsx
// v1.0.0
//
// Modal con 3 métodos de calibración:
//   1) Latencia del sistema (AudioContext.baseLatency + outputLatency)
//   2) Medición con micrófono (5 clicks + detección de onset RMS)
//   3) Ajuste manual (slider + input numérico)
//
// El valor final se aplica vía onApply(ms). ±2000 ms.
// ============================================================================
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import * as Tone from 'tone';

interface MidiOffsetWizardProps {
  currentOffsetMs: number;
  onApply: (ms: number) => void;
  onClose: () => void;
  micAnalyser: AnalyserNode | null;
  micCapturing: boolean;
  onRequestMic: () => Promise<void> | void;
  isPlaying?: boolean;
  onPause?: () => void;
}

type Phase = 'idle' | 'measuring' | 'done';

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function fmtOffset(ms: number): string {
  const n = Math.round(ms);
  if (Math.abs(n) < 1) return '0 ms';
  return `${n > 0 ? '+' : ''}${n} ms`;
}

export function MidiOffsetWizard({
  currentOffsetMs,
  onApply,
  onClose,
  micAnalyser,
  micCapturing,
  onRequestMic,
  isPlaying,
  onPause,
}: MidiOffsetWizardProps) {
  const [hardwareMs, setHardwareMs] = useState<number | null>(null);
  const [measuredMs, setMeasuredMs] = useState<number | null>(null);
  const [value, setValue] = useState<number>(currentOffsetMs);
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const cancelRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; cancelRef.current = true; };
  }, []);

  // Latencia del sistema (una vez)
  useEffect(() => {
    try {
      const ctx = Tone.getContext();
      const raw = (ctx as unknown as { rawContext?: AudioContext }).rawContext;
      const base = (raw as (AudioContext & { baseLatency?: number }) | undefined)?.baseLatency ?? 0;
      const output = (raw as (AudioContext & { outputLatency?: number }) | undefined)?.outputLatency ?? 0;
      const total = (base + output) * 1000;
      if (Number.isFinite(total) && total > 0) {
        setHardwareMs(Math.round(total));
      }
    } catch { /* ignore */ }
  }, []);

  // ESC
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const applyHardware = useCallback(() => {
    if (hardwareMs !== null) setValue(hardwareMs);
  }, [hardwareMs]);

  const measureWithMic = useCallback(async () => {
    if (!micAnalyser) {
      setError('Micrófono no disponible');
      return;
    }
    setError(null);
    cancelRef.current = false;

    if (isPlaying && onPause) {
      try { onPause(); } catch { /* ignore */ }
      await new Promise((r) => setTimeout(r, 200));
    }

    if (!micCapturing) {
      try {
        await Promise.resolve(onRequestMic());
        await new Promise((r) => setTimeout(r, 400));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'No se pudo activar el micrófono');
        return;
      }
    }

    setPhase('measuring');
    setProgress(0);

    try {
      const result = await measureRoundTrip(
        micAnalyser,
        5,
        (done) => { if (mountedRef.current) setProgress(done); },
        () => cancelRef.current,
      );
      if (!mountedRef.current) return;

      if (result === null) {
        setPhase('idle');
        setError('No se detectaron los pulsos. Sube el volumen o acerca el micrófono al altavoz.');
        return;
      }
      setMeasuredMs(result);
      setValue(result);
      setPhase('done');
    } catch (err) {
      if (!mountedRef.current) return;
      setPhase('idle');
      setError(err instanceof Error ? err.message : 'Error durante la medición');
    }
  }, [micAnalyser, micCapturing, onRequestMic, isPlaying, onPause]);

  const handleCancelMeasurement = useCallback(() => { cancelRef.current = true; }, []);

  const handleApply = useCallback(() => {
    const safe = clamp(Math.round(value), -2000, 2000);
    onApply(safe);
    onClose();
  }, [value, onApply, onClose]);

  const content = (
    <div
      className="offset-wizard-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="offset-wizard-title"
    >
      <div className="offset-wizard" onClick={(e) => e.stopPropagation()}>
        <header className="offset-wizard-header">
          <h3 id="offset-wizard-title">Calibrar offset de latencia</h3>
          <button type="button" className="offset-wizard-close" onClick={onClose} aria-label="Cerrar">
            ✕
          </button>
        </header>

        <p className="offset-wizard-desc">
          El offset compensa la latencia del audio: cuántos milisegundos
          se adelantan (o retrasan) las señales visuales respecto a lo que
          suena por los altavoces. Positivo = adelanta visuales.
        </p>

        <section className="offset-wizard-section">
          <h4>Latencia del sistema</h4>
          {hardwareMs !== null ? (
            <div className="offset-wizard-row">
              <span>Detectada: <strong>{hardwareMs} ms</strong></span>
              <button type="button" onClick={applyHardware}>Usar este valor</button>
            </div>
          ) : (
            <p className="offset-wizard-muted">
              El navegador no expone la latencia de salida de audio. Usa la
              medición con micrófono o el ajuste manual.
            </p>
          )}
        </section>

        <section className="offset-wizard-section">
          <h4>Medir con micrófono</h4>
          {phase === 'measuring' ? (
            <div className="offset-wizard-measuring">
              <p className="offset-wizard-muted">
                Escuchando… {progress}/5 pulsos detectados
              </p>
              <div className="offset-wizard-progress">
                <span style={{ width: `${(progress / 5) * 100}%` }} />
              </div>
              <button type="button" onClick={handleCancelMeasurement}>
                Cancelar medición
              </button>
            </div>
          ) : (
            <>
              <p className="offset-wizard-muted">
                Se reproducen 5 pulsos breves. El micrófono detecta cuándo
                llegan. Usa altavoces (no auriculares) y acerca el micro.
              </p>
              <div className="offset-wizard-row">
                <button
                  type="button"
                  className="primary"
                  onClick={() => void measureWithMic()}
                  disabled={!micAnalyser && !onRequestMic}
                >
                  🎤 Medir
                </button>
                {measuredMs !== null && (
                  <span>
                    Resultado: <strong>{fmtOffset(measuredMs)}</strong>
                  </span>
                )}
              </div>
            </>
          )}
        </section>

        {error && <p className="offset-wizard-error">{error}</p>}

        <section className="offset-wizard-section">
          <h4>Ajuste manual</h4>
          <div className="offset-wizard-slider-row">
            <input
              type="range"
              min={-2000}
              max={2000}
              step={5}
              value={clamp(value, -2000, 2000)}
              onChange={(e) => setValue(Number(e.target.value))}
              aria-label="Offset en milisegundos"
            />
            <input
              type="number"
              min={-2000}
              max={2000}
              value={value}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (Number.isFinite(n)) setValue(clamp(n, -2000, 2000));
              }}
              aria-label="Offset en milisegundos (numérico)"
            />
            <span>ms</span>
          </div>
        </section>

        <footer className="offset-wizard-footer">
          <button type="button" onClick={onClose}>Cancelar</button>
          <button type="button" className="primary" onClick={handleApply}>
            Aplicar {fmtOffset(value)}
          </button>
        </footer>
      </div>
    </div>
  );

  return createPortal(content, document.body);
}

// ── Helpers de medición ─────────────────────────────────────────────
function readRMS(
  analyser: AnalyserNode,
  bufF: Float32Array<ArrayBuffer>,
  bufB: Uint8Array<ArrayBuffer>,
): number {
  try {
    analyser.getFloatTimeDomainData(bufF);
    let sum = 0;
    for (let i = 0; i < bufF.length; i++) sum += bufF[i] * bufF[i];
    return Math.sqrt(sum / bufF.length);
  } catch {
    try {
      analyser.getByteTimeDomainData(bufB);
      let sum = 0;
      for (let i = 0; i < bufB.length; i++) {
        const v = (bufB[i] - 128) / 128;
        sum += v * v;
      }
      return Math.sqrt(sum / bufB.length);
    } catch {
      return 0;
    }
  }
}

function measureAvgRMS(analyser: AnalyserNode, samples: number): number {
  const bufF = new Float32Array(analyser.fftSize);
  const bufB = new Uint8Array(analyser.fftSize);
  let sum = 0;
  for (let i = 0; i < samples; i++) sum += readRMS(analyser, bufF, bufB);
  return sum / Math.max(1, samples);
}

async function measureRoundTrip(
  analyser: AnalyserNode,
  numClicks: number,
  onProgress: (done: number) => void,
  isCancelled: () => boolean,
): Promise<number | null> {
  await Tone.start();

  const synth = new Tone.Synth({
    oscillator: { type: 'sine' },
    envelope: { attack: 0.002, decay: 0.02, sustain: 0, release: 0.01 },
  }).toDestination();
  synth.volume.value = -6;

  try {
    await new Promise((r) => setTimeout(r, 200));
    const baseline = measureAvgRMS(analyser, 15);
    const threshold = Math.max(baseline * 3, 0.05);

    const spacing = 0.8;
    const firstDelay = 0.5;
    const spacingMs = spacing * 1000;

    const startWall = performance.now();
    const startCtx = Tone.now();

    const expectedTimes: number[] = [];
    for (let i = 0; i < numClicks; i++) {
      const offset = firstDelay + i * spacing;
      expectedTimes.push(startWall + offset * 1000);
      synth.triggerAttackRelease('C6', 0.05, startCtx + offset);
    }

    const onsets: number[] = [];
    const bufF = new Float32Array(analyser.fftSize);
    const bufB = new Uint8Array(analyser.fftSize);
    let prevRms = baseline;
    const maxDuration = (firstDelay + numClicks * spacing + 1.5) * 1000;

    return await new Promise<number | null>((resolve) => {
      const check = () => {
        if (isCancelled()) { resolve(null); return; }

        const rms = readRMS(analyser, bufF, bufB);
        const rising = rms > threshold && prevRms <= threshold;
        if (rising) {
          onsets.push(performance.now());
          onProgress(onsets.length);
        }
        prevRms = rms;

        const elapsed = performance.now() - startWall;
        if (onsets.length >= numClicks || elapsed > maxDuration) {
          if (onsets.length === 0) { resolve(null); return; }

          const deltas: number[] = [];
          for (const onset of onsets) {
            let nearestIdx = 0;
            let nearestDiff = Infinity;
            for (let i = 0; i < expectedTimes.length; i++) {
              const d = Math.abs(onset - expectedTimes[i]);
              if (d < nearestDiff) { nearestDiff = d; nearestIdx = i; }
            }
            if (nearestDiff < spacingMs * 0.45) {
              deltas.push(onset - expectedTimes[nearestIdx]);
            }
          }
          if (deltas.length === 0) { resolve(null); return; }

          const sorted = [...deltas].sort((a, b) => a - b);
          const median = sorted[Math.floor(sorted.length / 2)];
          const valid = sorted.filter((d) => Math.abs(d - median) < 200);
          if (valid.length === 0) { resolve(null); return; }

          const avg = valid.reduce((s, d) => s + d, 0) / valid.length;
          resolve(Math.round(avg));
          return;
        }
        requestAnimationFrame(check);
      };
      requestAnimationFrame(check);
    });
  } finally {
    try { synth.dispose(); } catch { /* ignore */ }
  }
}